/**
 * The two soft things the chieftain is known by: the cloak and the fan of feathers. Both are sheets whose vertices
 * are written anew every frame, so that they bend, trail and settle instead of swinging like boards.
 */
import * as THREE from 'three'
import { pal, type PalName } from '../../render/palette.ts'
import { TAU, clamp, lerp } from '../../core/math.ts'
import { key } from '../boss/kit.ts'
import { BAND } from './figure.ts'

/** Indexed geometry with moving vertices. Colour is flat per face, so every patch of colour has vertices of its own. */
class Live {
  private pal: number[] = []
  private lin: number[] = []
  private idx: number[] = []
  geo!: THREE.BufferGeometry
  pos!: Float32Array
  nor!: Float32Array
  get count() { return this.pal.length }
  get corners() { return this.idx.length }
  vert(c: PalName, line: number) { this.pal.push(pal[c]); this.lin.push(line); return this.pal.length - 1 }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c) }
  build() {
    const n = this.count, g = (this.geo = new THREE.BufferGeometry())
    const moving = (k: number) => new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage)
    const p = moving(3), q = moving(3)
    g.setAttribute('position', p); g.setAttribute('normal', q)
    g.setAttribute('aPal', new THREE.Float32BufferAttribute(this.pal, 1))
    g.setAttribute('aLine', new THREE.Float32BufferAttribute(this.lin, 1))
    g.setAttribute('aAnim', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4))
    g.setIndex(this.idx)
    this.pos = p.array as Float32Array; this.nor = q.array as Float32Array
    this.idx = []
  }
  touch() { this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true }
}

// ---------------------------------------------------------------- the cloak

const NU = 11, NV = 7, KNOTS = NU * NV
/** Lie of the cloak on someone standing: length, radius at the shoulders, slope outward, half angle at top and hem. */
const LEN = 1.8, R0 = 0.47, OUT = 0.36, WRAP_TOP = 1.85, WRAP = 1.3
const LINK = LEN / (NV - 1)

/** How the cloak should fall this frame, in the space of the hero's group. */
export interface Fall {
  torso: THREE.Matrix4
  hips: THREE.Vector3
  /** half angle it covers at the hem, radians from the middle of the back */
  wrap: number
  /** outward slope, 0 hangs straight */
  out: number
  /** height it cannot sink below: the ground, or the sea it floats on */
  floor: number
  /** units per second of wind along it */
  gust: number
}

/** Cubic B-spline over n weights, pinned at the ends and straight beyond them: up to four [index, weight, slope]. */
function basis(x01: number, n: number) {
  const x = x01 * (n - 1), c = clamp(x, 0, n - 1), i = Math.min(n - 2, Math.floor(c)), f = c - i, over = x - c
  const b = [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6]
  const d = [-((1 - f) ** 2) / 2, 1.5 * f * f - 2 * f, -1.5 * f * f + f + 0.5, (f * f) / 2]
  const out = new Map<number, [number, number]>()
  const put = (k: number, w: number, s: number) => { const o = out.get(k) ?? [0, 0]; out.set(k, [o[0] + w, o[1] + s]) }
  for (let k = 0; k < 4; k++) {
    const j = i - 1 + k, w = b[k] + over * d[k], s = d[k]
    if (j < 0) { put(0, 2 * w, 2 * s); put(1, -w, -s) } else if (j > n - 1) { put(n - 1, 2 * w, 2 * s); put(n - 2, -w, -s) } else put(j, w, s)
  }
  return [...out].map(([k, [w, s]]) => [k, w, s] as const)
}

export class Cloak {
  readonly live = new Live()
  /** weights of the cloth in the world: where they are, how fast they move, where they want to be now and wanted a moment ago */
  private p = new Float32Array(KNOTS * 3)
  private v = new Float32Array(KNOTS * 3)
  private to = new Float32Array(KNOTS * 3)
  private from = new Float32Array(KNOTS * 3)
  /** the same points as seen by the hero */
  private near = new Float32Array(KNOTS * 3)
  private uv: [number, number, number][] = []
  private ki!: Uint8Array
  private kw!: Float32Array
  private fresh = true
  private last = new THREE.Vector3()
  private time = 0
  /** a place on the back where things are slung: position, then outward and downward directions */
  private seatAt = 0
  /** corners of the cloth without the star on its back, which was sewn on last */
  plain = 0
  readonly seat = { p: new THREE.Vector3(), out: new THREE.Vector3(), down: new THREE.Vector3() }

  constructor() {
    // lining first: it lies a little inside, dark, so that the figure stands out against it from the front
    this.patch('sonSam', 0, 1, 0, 1, 10, 6, -0.035)
    this.patch('son', 0.035, 0.965, 0, 0.85, 12, 8)
    this.patch('vang', 0, 0.035, 0, 0.85, 1, 7); this.patch('vang', 0.965, 1, 0, 0.85, 1, 7)
    this.patch('vang', 0, 1, 0.85, 0.915, 12, 1)
    this.patch('sonSam', 0, 1, 0.915, 1, 12, 1)
    // saw teeth cut into the hem
    const n = 13
    for (let i = 0; i < n; i++) this.shape('vang', [[i / n, 1], [(i + 0.5) / n, 1.13], [(i + 1) / n, 1]], 0)
    this.plain = this.live.corners
    this.sun()
    this.seatAt = this.spot(0.5, 0.2, 0.17)
    this.live.build()
    this.bake()
  }

  // ---- drawing on cloth

  private spot(u: number, v: number, lift: number) { this.uv.push([u, v, lift]); return this.uv.length - 1 }
  private vert(c: PalName, u: number, v: number, lift: number, line: number) { this.spot(u, v, lift); return this.live.vert(c, line) }
  private patch(c: PalName, u0: number, u1: number, v0: number, v1: number, nu: number, nv: number, lift = 0, line = 0.35) {
    const id = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => this.vert(c, lerp(u0, u1, i / nu), lerp(v0, v1, j / nv), lift, line)))
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      this.live.tri(id[j][i], id[j][i + 1], id[j + 1][i])
      this.live.tri(id[j][i + 1], id[j + 1][i + 1], id[j + 1][i])
    }
  }
  private shape(c: PalName, pts: [number, number][], lift: number, line = 0.35) {
    const id = pts.map(([u, v]) => this.vert(c, u, v, lift, line))
    for (let i = 1; i + 1 < id.length; i++) this.live.tri(id[0], id[i], id[i + 1])
  }
  /** The star of the Ngọc Lũ drum: fourteen rays from a disc, inside a ring. */
  private sun() {
    const V = 0.5, n = 14, lift = 0.022
    // x to the hero's left and y up, world units on the cloth, into uv; the cloth is wider lower down
    const at = (x: number, y: number): [number, number] => {
      const v = V - y / LEN, w = 2 * lerp(WRAP_TOP, WRAP, v) * (R0 + v * LEN * OUT)
      return [0.5 + x / w, v]
    }
    const pol = (r: number, a: number) => at(Math.sin(a) * r, Math.cos(a) * r)
    const disc: [number, number][] = Array.from({ length: n }, (_, i) => pol(0.2, -(i / n) * TAU))
    this.shape('vang', disc, lift, 0.2)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, h = (0.94 * Math.PI) / n
      this.shape('vang', [pol(0.19, a + h), pol(0.35, a + h * 0.3), pol(0.52, a), pol(0.35, a - h * 0.3), pol(0.19, a - h)], lift, 0.2)
      for (const k of [0, 1]) {
        const b = a + (k / 2) * (TAU / n), c = b + TAU / n / 2
        this.shape('vang', [pol(0.58, c), pol(0.645, c), pol(0.645, b), pol(0.58, b)], lift, 0.2)
      }
    }
  }

  /** For every vertex the sixteen weights it hangs from, with their share in its place and in its two slopes. */
  private bake() {
    const n = this.uv.length
    this.ki = new Uint8Array(n * 16); this.kw = new Float32Array(n * 48)
    this.uv.forEach(([u, v], i) => {
      let k = i * 16
      for (const [a, wa, sa] of basis(v, NV)) for (const [b, wb, sb] of basis(u, NU)) {
        this.ki[k] = a * NU + b
        this.kw.set([wa * wb, wa * sb, sa * wb], k * 3)
        k++
      }
    })
  }

  // ---- falling

  /** Moves the cloth on by dt. `at` and `yaw` place the hero in the world. */
  step(dt: number, at: THREE.Vector3, yaw: number, f: Fall) {
    const { p, v, to, from } = this
    this.time += dt
    this.aim(at, yaw, f)
    if (this.fresh || at.distanceToSquared(this.last) > 9) { p.set(to); from.set(to); v.fill(0); this.fresh = false }
    this.last.copy(at)
    const n = clamp(Math.ceil(dt / 0.012), 1, 6), h = dt / n, floor = at.y + f.floor
    if (dt > 0) for (let s = 1; s <= n; s++) for (let r = 0; r < NV; r++) {
      const w = (r / (NV - 1)) ** 0.7, K = lerp(460, 70, w), C = lerp(34, 9.6, w)
      for (let j = 0; j < NU; j++) {
        const o = (r * NU + j) * 3, q = s / n
        const gx = lerp(from[o], to[o], q), gy = lerp(from[o + 1], to[o + 1], q), gz = lerp(from[o + 2], to[o + 2], q)
        if (!r) { p[o] = gx; p[o + 1] = gy; p[o + 2] = gz; continue }
        const x0 = p[o], y0 = p[o + 1], z0 = p[o + 2], u = o - NU * 3
        // drawn to its place by a spring, held back by the air
        let x = x0 + (v[o] + ((gx - x0) * K - v[o] * C) * h) * h
        let y = y0 + (v[o + 1] + ((gy - y0) * K - v[o + 1] * C) * h) * h
        let z = z0 + (v[o + 2] + ((gz - z0) * K - v[o + 2] * C) * h) * h
        // cloth does not stretch: hang from the row above, and do not part from the neighbour
        let dx = x - p[u], dy = y - p[u + 1], dz = z - p[u + 2], d = Math.hypot(dx, dy, dz)
        const L = LINK * 1.03
        if (d > L) { d = L / d; x = p[u] + dx * d; y = p[u + 1] + dy * d; z = p[u + 2] + dz * d }
        if (j) {
          dx = x - p[o - 3]; dy = y - p[o - 2]; dz = z - p[o - 1]; d = Math.hypot(dx, dy, dz)
          const W = (2 * lerp(WRAP_TOP, f.wrap, r / (NV - 1)) * (R0 + r * LINK * OUT) * 1.25) / (NU - 1)
          if (d > W) { d = W / d; x = p[o - 3] + dx * d; y = p[o - 2] + dy * d; z = p[o - 1] + dz * d }
        }
        if (y < floor) y = lerp(y, floor, Math.min(1, h * 40))
        v[o] = (x - x0) / h; v[o + 1] = (y - y0) / h; v[o + 2] = (z - z0) / h
        p[o] = x; p[o + 1] = y; p[o + 2] = z
      }
    }
    from.set(to)
    this.write(at, yaw, f)
  }

  /** Where every weight would hang if there were no wind and no hurry. */
  private aim(at: THREE.Vector3, yaw: number, f: Fall) {
    const c = Math.cos(yaw), s = Math.sin(yaw), m = f.torso.elements, to = this.to
    const cx = m[4] * 0.9 + m[12], cz = m[6] * 0.9 + m[14] // the neck
    for (let j = 0; j < NU; j++) {
      const e = (j / (NU - 1)) * 2 - 1, a0 = e * WRAP_TOP
      // over the shoulders, higher at the nape
      const lx = Math.sin(a0) * 0.5, lz = -Math.cos(a0) * (Math.cos(a0) > 0 ? 0.3 : 0.26), ly = 0.85 + 0.1 * Math.max(0, Math.cos(a0))
      const x0 = m[0] * lx + m[4] * ly + m[8] * lz + m[12], y0 = m[1] * lx + m[5] * ly + m[9] * lz + m[13], z0 = m[2] * lx + m[6] * ly + m[10] * lz + m[14]
      let y = y0, R = R0
      for (let r = 0; r < NV; r++) {
        const w = r / (NV - 1), o = (r * NU + j) * 3
        let x = x0, z = z0
        if (r) {
          let ny = y - LINK * Math.sqrt(1 - f.out * f.out), step = LINK * f.out
          if (ny < f.floor) { const drop = Math.max(0, y - f.floor); ny = Math.max(f.floor, y - LINK); step = Math.sqrt(Math.max(0, LINK * LINK - drop * drop)) * 0.96 }
          y = ny; R += step
          const a = e * lerp(WRAP_TOP, f.wrap, w), k = Math.min(1, r / 1.5)
          x = lerp(x0, lerp(cx, f.hips.x, w * 0.7) + Math.sin(a) * R * 1.04, k); z = lerp(z0, lerp(cz, f.hips.z, w * 0.7) - Math.cos(a) * R, k)
        }
        to[o] = at.x + x * c + z * s; to[o + 1] = at.y + y; to[o + 2] = at.z - x * s + z * c
      }
    }
  }

  /** From the world back to the hero, with the flutter put on top, and out to the vertices. */
  private write(at: THREE.Vector3, yaw: number, f: Fall) {
    const c = Math.cos(yaw), s = Math.sin(yaw), { p, near, ki, kw } = this, { pos, nor } = this.live, t = this.time
    for (let r = 0; r < NV; r++) for (let j = 0; j < NU; j++) {
      const o = (r * NU + j) * 3, w = r / (NV - 1), e = (j / (NU - 1)) * 2 - 1, a = e * f.wrap
      const x = p[o] - at.x, z = p[o + 2] - at.z
      const beat = Math.min(f.gust, 9), wave = Math.sin(t * (2 + beat * 1.5) - w * 4.4 + Math.abs(e) * 1.8) * (0.03 + 0.012 * beat) + Math.sin(t * 1.3 + j * 1.9) * 0.02
      const fold = (j % 2 ? 1 : -1) * 0.045, k = w * (wave * w + fold)
      near[o] = x * c - z * s + Math.sin(a) * k; near[o + 1] = p[o + 1] - at.y + wave * w * w * 0.5; near[o + 2] = x * s + z * c - Math.cos(a) * k
    }
    const n = this.uv.length
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, z = 0, ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0
      for (let k = i * 16, e = k + 16; k < e; k++) {
        const o = ki[k] * 3, w = kw[k * 3], du = kw[k * 3 + 1], dv = kw[k * 3 + 2], X = near[o], Y = near[o + 1], Z = near[o + 2]
        x += X * w; y += Y * w; z += Z * w
        ax += X * du; ay += Y * du; az += Z * du
        bx += X * dv; by += Y * dv; bz += Z * dv
      }
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
      const l = 1 / (Math.hypot(nx, ny, nz) || 1), lift = this.uv[i][2]
      nx *= l; ny *= l; nz *= l
      x += nx * lift; y += ny * lift; z += nz * lift
      if (i === this.seatAt) { this.seat.p.set(x, y, z); this.seat.out.set(nx, ny, nz); this.seat.down.set(bx, by, bz).normalize(); continue }
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z
      nor[i * 3] = nx; nor[i * 3 + 1] = ny; nor[i * 3 + 2] = nz
    }
    this.live.touch()
  }
}

// ---------------------------------------------------------------- the feathers

interface Plume {
  /** place on the band, radians from the nape; lean outward; length; half width */
  a: number; lean: number; len: number; w: number
  t: number[]
  paint: PalName[]
  first: number
}
const OUTLINE = [[0, 0.3], [0.3, 0.62], [0.62, 1], [0.8, 0.94], [0.92, 0.6], [1, 0]] as const
const FOLD = 0.26

export class Feathers {
  readonly live = new Live()
  private plumes: Plume[] = []
  private time = 0
  private sway = new THREE.Vector2()
  private speed = new THREE.Vector2()

  constructor() {
    // nine great ones, each gold with a red bar and a red tip, and a short red row that closes the gaps at their feet
    for (let i = 0; i < 9; i++) {
      const e = (i - 4) / 4
      this.plume({ a: e * 1.72, lean: 0.36 + 0.34 * Math.abs(e), len: 1.62 - 0.42 * e * e, w: 0.165, t: [0, 0.32, 0.6, 0.69, 0.79, 0.92, 1], paint: ['vang', 'vang', 'son', 'vang', 'son', 'son'], first: 0 })
    }
    for (let i = 0; i < 8; i++) {
      const e = (i - 3.5) / 3.5
      this.plume({ a: e * 1.5, lean: 0.42 + 0.3 * Math.abs(e), len: 0.72, w: 0.12, t: [0, 0.45, 0.85, 1], paint: ['son', 'son', 'son'], first: 0 })
    }
    this.live.build()
  }
  /** So many of the great ones, from the middle outward, and the short row or not. What is not worn has no width and hides in the hair. */
  wear(great: number, low: boolean) {
    this.worn ??= this.plumes.map(q => [q.len, q.w])
    this.plumes.forEach((q, i) => { const on = i < 9 ? Math.abs(i - 4) * 2 < great : low; q.len = on ? this.worn![i][0] : 0.02; q.w = on ? this.worn![i][1] : 0 })
  }
  private worn: number[][] | null = null
  private plume(p: Plume) {
    p.first = this.live.count
    p.paint.forEach(c => {
      const v = Array.from({ length: 6 }, () => this.live.vert(c, 0.6)), [l0, m0, r0, l1, m1, r1] = v
      this.live.tri(l0, l1, m0); this.live.tri(m0, l1, m1); this.live.tri(m0, m1, r0); this.live.tri(r0, m1, r1)
    })
    this.plumes.push(p)
  }

  /**
   * `head` places the head in the hero's group, which stands turned by `yaw`. `vx, vz` is how the hero moves, in the
   * world. `open` spreads the fan (1 = proud).
   *
   * The reader always looks from +z and from above, and a feather leaning toward that eye shrinks to a dot. So the
   * whole fan leans away from it, more when the hero turns the back, and wind from ahead may not blow it over.
   */
  step(dt: number, head: THREE.Matrix4, yaw: number, vx: number, vz: number, open: number) {
    this.time += dt
    const s0 = this.sway, v = this.speed, n = Math.max(1, Math.ceil(dt / 0.016)), h = dt / n
    const wx = -vx * 0.05, wz = vz < 0 ? -vz * 0.012 : -vz * 0.05
    for (let i = 0; i < n; i++) {
      v.x += ((wx - s0.x) * 130 - v.x * 13) * h; v.y += ((wz - s0.y) * 130 - v.y * 13) * h
      s0.x += v.x * h; s0.y += v.y * h
    }
    const cy = Math.cos(yaw), sy = Math.sin(yaw), away = -0.3 - 0.8 * Math.max(0, -cy)
    const b = { x: s0.x * cy - s0.y * sy, y: s0.x * sy + s0.y * cy }, tilt = { x: -away * sy, y: away * cy }
    const m = head.elements, { pos, nor } = this.live, t = this.time, wind = Math.hypot(vx, vz)
    const row = ROW
    this.plumes.forEach((q, i) => {
      const sa = Math.sin(q.a), ca = Math.cos(q.a), lean = q.lean * open
      const R: V = [sa * BAND.r, BAND.y - 0.02, -ca * BAND.r * 0.94], D: V = [sa * Math.sin(lean), Math.cos(lean), -ca * Math.sin(lean)]
      const turn = (x: number, y: number, z: number): V => [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]
      const r = turn(...R), d = turn(...D), s = turn(ca, 0, sa), o = turn(sa, 0, -ca)
      d[0] += tilt.x; d[2] += tilt.y
      let l = 1 / Math.hypot(...d)
      const L = q.len, dx = d[0] * l * L, dy = d[1] * l * L, dz = d[2] * l * L
      const stir = 0.035 * Math.sin(t * 1.9 + i * 1.35) + Math.min(wind, 9) * 0.007 * Math.sin(t * 19 + i * 2.1)
      // bending grows with the square of the length: the wind, a droop outward, a shiver
      const bx = (b.x + o[0] * (0.1 + stir)) * L, by = (o[1] * 0.1 - 0.04 - 0.35 * Math.hypot(b.x, b.y)) * L, bz = (b.y + o[2] * (0.1 + stir)) * L
      q.t.forEach((k, e) => {
        const x = m[12] + r[0] + dx * k + bx * k * k, y = m[13] + r[1] + dy * k + by * k * k, z = m[14] + r[2] + dz * k + bz * k * k
        let tx = dx + 2 * bx * k, ty = dy + 2 * by * k, tz = dz + 2 * bz * k
        l = 1 / Math.hypot(tx, ty, tz); tx *= l; ty *= l; tz *= l
        const j = s[0] * tx + s[1] * ty + s[2] * tz
        let ux = s[0] - tx * j, uy = s[1] - ty * j, uz = s[2] - tz * j
        l = 1 / Math.hypot(ux, uy, uz); ux *= l; uy *= l; uz *= l
        const nx = ty * uz - tz * uy, ny = tz * ux - tx * uz, nz = tx * uy - ty * ux, w = key(k, OUTLINE) * q.w, f = FOLD * w
        row.set([x - ux * w, y - uy * w, z - uz * w, x + nx * f, y + ny * f, z + nz * f, x + ux * w, y + uy * w, z + uz * w,
          nx - ux * FOLD, ny - uy * FOLD, nz - uz * FOLD, nx, ny, nz, nx + ux * FOLD, ny + uy * FOLD, nz + uz * FOLD], e * 18)
      })
      for (let e = 0; e + 1 < q.t.length; e++) for (let k = 0; k < 2; k++) {
        const to = (q.first + e * 6 + k * 3) * 3, at = (e + k) * 18
        for (let a = 0; a < 9; a++) { pos[to + a] = row[at + a]; nor[to + a] = row[at + 9 + a] }
      }
    })
    this.live.touch()
  }
}
type V = [number, number, number]
const ROW = new Float32Array(18 * 8)
