/**
 * The three generals of the invasion.
 *   Toa Đô       an old marshal on foot, fur and blue cloth over steel, a heavy sabre in both hands
 *   Ô Mã Nhi     the admiral, tall, in a long coat of mail and a turban, with a hammer made for ships' timbers
 *   Thoát Hoan   the prince who leads them all, on a black war horse in armour, white horsetails behind the saddle
 *
 * One skeleton, `Man`, serves all three; the prince's sits on a `Steed`. A move is a `Film`: a few drawings with the
 * second at which each is reached, so a blow lands exactly when the rules say it does. Between two moves the gap melts
 * away (`Pose` in models/boss/kit.ts). Fists are placed in the space of the chest and the weapon sits in the right one,
 * so whoever turns the shoulders turns the blow with them.
 */
import * as THREE from 'three'
import { Geo, type PartOpts } from '../../render/geo.ts'
import { pal, type PalName } from '../../render/palette.ts'
import { TAU, clamp, damp, lerp, smooth, wrapAngle } from '../../core/math.ts'
import {
  Hide, Pose, add, aim, along, band, blade, elbow, flashOf, key, lock, loft, normalAt, skin, spot, stroke,
  type Surf, type Track, type V2, type V3,
} from '../../models/boss/kit.ts'
import { BOSS_ACT } from '../core/data.ts'
import type { BossKind } from '../core/types.ts'
import type { BossFigure, BossPose, MakeBoss } from './types.ts'

const FRONT: V3 = [0, 0, 1]
const frac = (v: number) => v - Math.floor(v)

// ---------------------------------------------------------------- shapes everybody wears

/** Surface round a spine that climbs along y: height, how far forward, half width, half depth in front and behind. v = 0 is the front, .25 his right. */
const pillar = (rows: [y: number, z: number, w: number, h: number, d?: number][]) => loft(rows.map(([y, z, w, h, d]) => ({ p: [0, y, z] as V3, w, h, d })), FRONT)
/** A limb that hangs from its joint, given its thickness at four places. v = 0 is the front, .25 is +x. */
const bone = (L: number, r: [number, number, number, number]) => loft([
  { p: [0, 0.03, 0], w: r[0], h: r[0] }, { p: [0, -L * 0.34, 0], w: r[1], h: r[1] }, { p: [0, -L * 0.7, 0], w: r[2], h: r[2] }, { p: [0, -L, 0], w: r[3], h: r[3] },
], FRONT)

interface Mail {
  /** the surface from the top row to the bottom one, and round it */
  top: number; low: number; v0?: number; v1?: number
  rows: number; cols: number
  c: PalName | ((row: number, col: number) => PalName)
  /** how far the lower edge stands off; 1 = square plates, up to 1.6 = tongues */
  lift?: number; tongue?: number
  /** every other row half a plate aside: scales and mail */
  brick?: boolean
  hole?: (u: number, v: number) => boolean
  line?: number
}
/** Armour of small plates, each row lapping over the one below it, every plate with a ridge that catches the light. */
function plates(g: Geo, s: Surf, o: Mail) {
  const v0 = o.v0 ?? 0, v1 = o.v1 ?? 1, lift = o.lift ?? 0.045, by = new Map<PalName, number[]>()
  for (let i = o.rows - 1; i >= 0; i--) for (let j = 0; j < o.cols; j++) {
    const half = o.brick && i % 2 ? 0.5 : 0, w = (v1 - v0) / o.cols, a = v0 + (j + half) * w, m = a + w / 2, t0 = i / o.rows, t1 = (i + 1.16) / o.rows, tip = t0 + (t1 - t0) * (o.tongue ?? 1.12)
    if (o.brick && half && v1 - v0 < 0.99 && j === o.cols - 1) continue
    const u = (t: number) => lerp(o.top, o.low, t)
    if (o.hole?.(u((t0 + t1) / 2), m)) continue
    const n = normalAt(s, clamp(u(t0 + 0.4 / o.rows)), m), q = (t: number, v: number, l: number) => add(s(clamp(u(t)), v), n, l), e = w * 0.46
    const A = q(t0, m - e, 0.012), B = q(t0, m, 0.03), C = q(t0, m + e, 0.012), D = q(t1, m - e, lift), E = q(tip, m, lift + 0.022), F = q(t1, m + e, lift), G = q(t1, m, 0)
    const c = typeof o.c === 'string' ? o.c : o.c(i, j), l = by.get(c) ?? []
    by.set(c, l)
    // the order of corners decides which side is out
    const out = (a0: V3, b0: V3, c0: V3) => {
      const x = (b0[1] - a0[1]) * (c0[2] - a0[2]) - (b0[2] - a0[2]) * (c0[1] - a0[1]), y = (b0[2] - a0[2]) * (c0[0] - a0[0]) - (b0[0] - a0[0]) * (c0[2] - a0[2]), z = (b0[0] - a0[0]) * (c0[1] - a0[1]) - (b0[1] - a0[1]) * (c0[0] - a0[0])
      if (x * n[0] + y * n[1] + z * n[2] < 0) l.push(...a0, ...c0, ...b0); else l.push(...a0, ...b0, ...c0)
    }
    out(A, B, D); out(B, E, D); out(B, C, E); out(C, F, E)
    l.push(...D, ...G, ...E, ...E, ...G, ...F)
  }
  for (const [c, l] of by) g.tris(l, c, { line: o.line ?? 0.5 })
}

/** Fur: locks set along a line, each at `p` and lying toward `d`. */
function fur(g: Geo, n: number, f: (t: number, i: number) => { p: V3; d: V3; w?: number }, c: PalName | ((i: number) => PalName)) {
  for (let i = 0; i < n; i++) {
    const { p, d, w = 0.075 } = f(i / n, i), L = Math.hypot(...d), side: V3 = Math.abs(d[1]) > L * 0.8 ? [d[2] + 0.01, 0, -d[0]] : [-d[2], 0, d[0]]
    blade(g, [p, add(p, d, 0.55), add(add(p, d), [0, -0.12 * L, 0])], t => w * (1 - t) ** 0.7 + 0.004, t => w * 0.55 * (1 - t) + 0.003, side, typeof c === 'string' ? c : c(i), { seg: 2, line: 0.4 })
  }
}
const grey = (i: number): PalName => (i % 3 === 1 ? 'romSam' : 'caoLong')

/** A hoop round something that hangs or stands along y. */
const hoop = (g: Geo, y: number, r: number, h: number, c: PalName, o: PartOpts = {}, seg = 14) =>
  g.lathe([[r - 0.02, y - h / 2], [r + 0.03, y - h / 2 + 0.015], [r + 0.03, y + h / 2 - 0.015], [r - 0.02, y + h / 2]], seg, c, o)

/** Horsehair: locks that fall from one place and stir. `fall` is where the ends hang. */
function hair(g: Geo, at: V3, fall: V3, spread: number, n: number, w: number, c: PalName | ((i: number) => PalName), stir = 0.05) {
  const L = Math.hypot(...fall)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, k = i % 2 ? 0.86 : 1, o: V3 = [Math.sin(a) * spread, 0, Math.cos(a) * spread]
    const anim = (x: number, y: number, z: number): [number, number, number, number] => { const q = clamp(Math.hypot(x - at[0], y - at[1], z - at[2]) / L); return [stir * q * q * 1.4, 0, stir * q * q, i * 0.9 - q * 2.4] }
    blade(g, [at, add(add(at, fall, 0.22), o, 0.75), add(add(at, fall, 0.62 * k), o), add(add(at, fall, k), o, 0.45)], lock(w, 0.35, 0.45), lock(w * 0.6, 0.35, 0.5), [o[2] + 0.01, 0, -o[0]], typeof c === 'string' ? c : c(i), { seg: 5, line: 0.4, anim })
  }
}

// ---------------------------------------------------------------- heads

/** Joint at the neck, .86 from chin to crown. v = 0 is the face. */
const SKULL = pillar([
  [0, 0.02, 0.2, 0.2, 0.15], [0.12, 0.02, 0.335, 0.335, 0.27], [0.25, 0.01, 0.4, 0.39, 0.35], [0.37, 0, 0.425, 0.4, 0.38],
  [0.5, 0, 0.42, 0.395, 0.39], [0.62, 0, 0.38, 0.365, 0.37], [0.74, 0, 0.29, 0.28, 0.29], [0.86, 0, 0.05, 0.05],
])
const sk = (y: number) => [0, 0.12, 0.25, 0.37, 0.5, 0.62, 0.74, 0.86].findIndex(h => h > y - 1e-6) / 7

/** Plain, weathered, unsmiling: small eyes under heavy brows. */
function face(g: Geo, o: { hair: PalName; stern: number; old?: boolean }) {
  skin(g, SKULL, 7, 16, 'daNguoi', { line: 0.8 })
  g.sphere(0.062, 7, 5, 'daNguoi', { p: [0, 0.3, 0.415], s: [0.95, 1.35, 0.95], line: 0.5 })
  g.sphere(0.036, 6, 4, 'daNguoi', { p: [0.045, 0.265, 0.41], line: 0.3 }); g.sphere(0.036, 6, 4, 'daNguoi', { p: [-0.045, 0.265, 0.41], line: 0.3 })
  for (const s of [1, -1]) {
    spot(g, SKULL, [0.46, 0.063 * s], a => 1 / Math.hypot(Math.cos(a) / 0.05, Math.sin(a) / 0.078), 'trang', { seg: 10, lift: 0.01, line: 0.3 })
    spot(g, SKULL, [0.462, 0.061 * s], a => 1 / Math.hypot(Math.cos(a) / 0.05, Math.sin(a) / 0.047), 'muc', { seg: 9, lift: 0.016, line: 0.2 })
    // brows: a wedge that runs down to the root of the nose
    blade(g, [[0.045, 0.405 - 0.03 * o.stern, 0.415], [0.14, 0.452, 0.405], [0.255, 0.425 + 0.02 * o.stern, 0.345]].map(([x, y, z]) => [x * s, y, z] as V3), t => 0.034 * (1 - t * 0.55), 0.03, [0, 1, 0.2], o.hair, { seg: 4, line: 0.4 })
    // years: a fold under the eye
    if (o.old) stroke(g, SKULL, [[0.405, 0.04 * s], [0.385, 0.066 * s], [0.4, 0.094 * s]], 0.013, 'dai', { seg: 5, lift: 0.004, line: 0 })
    g.sphere(0.075, 6, 5, 'daNguoi', { p: [s * 0.42, 0.33, -0.03], s: [0.5, 1.2, 0.9], line: 0.5 })
  }
}
/** The open mouth of a shout; the puppet squeezes it shut. */
const mouth = (g: Geo) => { g.sphere(0.1, 10, 6, 'sonSam', { s: [1.05, 1, 0.45], line: 0.4 }); g.box(0.13, 0.025, 0.03, 'trang', { p: [0, 0.055, 0.035], line: 0.2 }) }
/** A moustache whose ends hang to `y`, `x` apart. */
function whiskers(g: Geo, c: PalName, x: number, y: number, w = 0.045) {
  for (const s of [1, -1]) blade(g, [[s * 0.012, 0.225, 0.42], [s * 0.11, 0.205, 0.415], [s * (x * 0.8), lerp(0.2, y, 0.45), 0.37], [s * x, y, 0.37]], lock(w, 0.3, 0.6), 0.03, [0, 1, 0.1], c, { seg: 6, line: 0.4 })
}
/** A beard of `n` locks, longest in the middle, fanned over the chest. */
function beard(g: Geo, c: PalName, n: number, L: number, w: number, from = 0.5) {
  for (let i = 0; i < n; i++) {
    const e = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, a = e * from * Math.PI, k = L * (1 - 0.45 * e * e), x = Math.sin(a) * 0.3, z = Math.cos(a) * 0.3 + 0.02, y = 0.1 + 0.13 * e * e
    blade(g, [[x, y, z], [x * 1.08, y - k * 0.3, z + 0.1], [x * 0.86, y - k * 0.72, z + 0.11], [x * 0.5, y - k, z + 0.05]], lock(w, 0.3, 0.8), w * 0.55, [Math.cos(a), 0, -Math.sin(a)], c, { seg: 5, line: 0.4 })
  }
}

// ---------------------------------------------------------------- a cloak that falls by itself

/** half widths at the shoulders and at the hem, bands of colour from the top, and how broad the border is */
interface Hang { len: number; top: number; low: number; rim: number; rows: [upTo: number, c: PalName][]; edge: PalName; lining: PalName; sign?: PalName }
const NC = 9, NR = 9

/**
 * A line of weights hangs from the nape in the world, and the cloth is spread to both sides of it. It is cheap, it
 * trails, it swings out on a turn, and it never passes through his back.
 */
class Cape {
  readonly geo = new THREE.BufferGeometry()
  private pos: Float32Array
  private nor: Float32Array
  /** grid knot of every vertex, and its side of the cloth */
  private knot: number[] = []
  private side: number[] = []
  private p = new Float32Array(NR * 3)
  private q = new Float32Array(NR * 3)
  private grid = new Float32Array(NR * NC * 3)
  private gn = new Float32Array(NR * NC * 3)
  /** places of the rows and columns of the cloth: the border is a row of its own */
  private rowAt: number[]
  private colAt: number[]
  private fresh = true
  private time = 0
  private o: Hang

  constructor(o: Hang) {
    this.o = o
    const hem = 1 - o.rim / o.len, side = 1 - (o.rim * 2) / (o.top + o.low)
    this.rowAt = Array.from({ length: NR }, (_, i) => (i === NR - 1 ? 1 : (i / (NR - 2)) * hem))
    this.colAt = Array.from({ length: NC }, (_, j) => (j === 0 ? -1 : j === NC - 1 ? 1 : ((j - 1) / (NC - 3)) * 2 * side - side))
    const pals: number[] = [], idx: number[] = []
    for (const f of [1, -1]) for (let r = 0; r + 1 < NR; r++) for (let c = 0; c + 1 < NC; c++) {
      const rim = c === 0 || c === NC - 2 || r === NR - 2, t = (this.rowAt[r] + this.rowAt[r + 1]) / 2
      const col = rim ? o.edge : f < 0 ? o.lining : o.sign && r > 1 && r < 5 && (c === 3 || c === 4) ? o.sign : o.rows.find(x => t <= x[0])![1], at = this.knot.length
      for (const [a, b] of [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]]) { this.knot.push(a * NC + b); this.side.push(f); pals.push(pal[col]) }
      if (f < 0) idx.push(at, at + 1, at + 2, at + 1, at + 3, at + 2); else idx.push(at, at + 2, at + 1, at + 1, at + 2, at + 3)
    }
    const n = this.knot.length, moving = () => new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)
    const P = moving(), N = moving()
    this.pos = P.array as Float32Array; this.nor = N.array as Float32Array
    this.geo.setAttribute('position', P); this.geo.setAttribute('normal', N)
    this.geo.setAttribute('aPal', new THREE.Float32BufferAttribute(pals, 1))
    this.geo.setAttribute('aAnim', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4))
    this.geo.setAttribute('aLine', new THREE.Float32BufferAttribute(new Float32Array(n).fill(0.35), 1))
    this.geo.setIndex(idx)
  }
  /** let it hang anew, after a leap in place */
  loose() { this.fresh = true }

  /**
   * `nape`, `hip` and `right` are in the space of the figure's group, which stands at `at` turned by `yaw`. `back` is how thick he is
   * between the shoulders; the skirt of the coat stands off further down. The cloth stays above `floor`.
   */
  step(dt: number, at: THREE.Vector3, yaw: number, nape: THREE.Vector3, hip: THREE.Vector3, right: THREE.Vector3, back: number, floor: number, gust: number) {
    const { p, q, o } = this, link = o.len / (NR - 1), c = Math.cos(yaw), s = Math.sin(yaw)
    this.time += dt
    // which way is behind him, seen from above
    const rl = Math.hypot(right.x, right.z) || 1, rx = right.x / rl, rz = right.z / rl, bx = -rz, bz = rx
    const tx = at.x + nape.x * c + nape.z * s, ty = at.y + nape.y, tz = at.z - nape.x * s + nape.z * c
    if (this.fresh || (tx - p[0]) ** 2 + (tz - p[2]) ** 2 > 16) {
      for (let i = 0; i < NR; i++) { const k = i * 3; q[k] = p[k] = tx + (bx * c + bz * s) * (0.1 + i * link * 0.2); q[k + 1] = p[k + 1] = ty - i * link * 0.97; q[k + 2] = p[k + 2] = tz + (-bx * s + bz * c) * (0.1 + i * link * 0.2) }
      this.fresh = false
    }
    const n = dt > 0 ? clamp(Math.ceil(dt * 75), 1, 6) : 0, h = n ? dt / n : 0, keep = Math.exp(-3.4 * h), top = 13 * h
    // bent forward, his back lies further behind the line from the nape to the hips
    const lean = Math.min(1.6, Math.hypot(nape.x - hip.x, nape.y - hip.y, nape.z - hip.z) / Math.max(nape.y - hip.y, 0.3))
    for (let e = 0; e < n; e++) {
      p[0] = tx; p[1] = ty; p[2] = tz
      for (let i = 1; i < NR; i++) {
        const k = i * 3
        let vx = (p[k] - q[k]) * keep, vy = (p[k + 1] - q[k + 1]) * keep, vz = (p[k + 2] - q[k + 2]) * keep
        const v = Math.hypot(vx, vy, vz)
        if (v > top) { const f = top / v; vx *= f; vy *= f; vz *= f }
        q[k] = p[k]; q[k + 1] = p[k + 1]; q[k + 2] = p[k + 2]
        const w = Math.sin(this.time * 1.7 + i * 0.5) * 0.7
        p[k] += vx + (bx * c + bz * s) * (1.6 + w) * h * h; p[k + 1] += vy - 26 * h * h; p[k + 2] += vz + (-bx * s + bz * c) * (1.6 + w) * h * h
      }
      for (let it = 0; it < 3; it++) for (let i = 1; i < NR; i++) {
        const k = i * 3
        let dx = p[k] - p[k - 3], dy = p[k + 1] - p[k - 2], dz = p[k + 2] - p[k - 1]
        // heavy cloth: it streams behind him, it never stands up
        const flat = Math.hypot(dx, dz)
        if (dy > -0.22 * flat) dy = -0.22 * flat - 0.01
        const d = Math.hypot(dx, dy, dz) || 1, f = link / d
        dx *= f; dy *= f; dz *= f
        p[k] = p[k - 3] + dx; p[k + 1] = p[k - 2] + dy; p[k + 2] = p[k - 1] + dz
        // keep it behind the line from the nape to the hips, and off the ground
        const lx = p[k] - at.x, lz = p[k + 2] - at.z, gx = lx * c - lz * s, gz = lx * s + lz * c, y = p[k + 1] - at.y
        const deep = clamp((nape.y - y) / Math.max(nape.y - hip.y, 0.2), 0, 2), t = Math.min(1, deep), mx = lerp(nape.x, hip.x, t), mz = lerp(nape.z, hip.z, t)
        const out = (gx - mx) * bx + (gz - mz) * bz, need = back * Math.min(1, i / 3) * (0.78 + 0.42 * deep) * lean, off = (gx - mx) * rx + (gz - mz) * rz
        const push = Math.max(0, need - out), pull = -off * 0.12
        p[k] += (bx * c + bz * s) * push + (rx * c + rz * s) * pull; p[k + 2] += (-bx * s + bz * c) * push + (-rx * s + rz * c) * pull
        if (y < floor) p[k + 1] = at.y + floor + (i % 2) * 0.02
      }
    }
    // ---- spread the cloth
    const { grid, gn, pos, nor } = this, tm = this.time
    for (let i = 0; i < NR; i++) {
      const t = this.rowAt[i], u = t * (NR - 1), i0 = Math.min(NR - 2, Math.floor(u)), f = u - i0, k = i0 * 3, a = Math.max(0, i0 - 1) * 3, b = Math.min(NR - 1, i0 + 2) * 3
      const lx = lerp(p[k], p[k + 3], f) - at.x, lz = lerp(p[k + 2], p[k + 5], f) - at.z, gx = lx * c - lz * s, gz = lx * s + lz * c, gy = lerp(p[k + 1], p[k + 4], f) - at.y
      // its slope there, eased from one link to the next
      const wx = lerp(p[k + 3] - p[a], p[b] - p[k], f), wy = lerp(p[k + 4] - p[a + 1], p[b + 1] - p[k + 1], f), wz = lerp(p[k + 5] - p[a + 2], p[b + 2] - p[k + 2], f)
      const ux = wx * c - wz * s, uz = wx * s + wz * c
      // sideways: from the shoulders at the top, square to where the cloth has swung lower down
      let ox = gx - hip.x, oz = gz - hip.z
      const ol = Math.hypot(ox, oz) || 1
      ox = lerp(bx, ox / ol, t * 0.8); oz = lerp(bz, oz / ol, t * 0.8)
      let sx = -oz, sz = ox
      const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl
      if (sx * rx + sz * rz < 0) { sx = -sx; sz = -sz }
      const W = lerp(o.top, o.low, t ** 0.8), curl = lerp(0.34, 0.16, t) * (1 + 0.6 * back)
      // outward: square to both
      let nx = -(wy * sz), ny = ux * sz - uz * sx, nz = wy * sx
      const sg = nx * ox + nz * oz < 0 ? -1 : 1, nl = sg / (Math.hypot(nx, ny, nz) || 1)
      nx *= nl; ny *= nl; nz *= nl
      for (let j = 0; j < NC; j++) {
        const e = this.colAt[j], o3 = (i * NC + j) * 3
        const fold = (Math.cos(e * 9.4) * 0.035 + Math.sin(tm * (2.2 + gust * 0.9) - t * 6 + e * 2) * (0.014 + 0.012 * gust)) * t
        const df = -Math.sin(e * 9.4) * 9.4 * 0.035 * t
        grid[o3] = gx + sx * e * W - ox * e * e * curl + nx * fold; grid[o3 + 1] = Math.max(gy + ny * fold - 0.1 * e * e * (1 - t), floor); grid[o3 + 2] = gz + sz * e * W - oz * e * e * curl + nz * fold
        const tilt = (2 * e * curl - df) / W
        let ax = nx + sx * tilt, ay = ny, az = nz + sz * tilt
        const al = 1 / (Math.hypot(ax, ay, az) || 1); ax *= al; ay *= al; az *= al
        gn[o3] = ax; gn[o3 + 1] = ay; gn[o3 + 2] = az
      }
    }
    for (let i = 0; i < this.knot.length; i++) {
      const g3 = this.knot[i] * 3, f = this.side[i], l = f > 0 ? 0.022 : -0.022, k = i * 3
      for (let a = 0; a < 3; a++) { pos[k + a] = grid[g3 + a] + gn[g3 + a] * l; nor[k + a] = gn[g3 + a] * f }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true
  }
}

// ---------------------------------------------------------------- joints and moves

const JOINTS = [
  'hx', 'hy', 'hz', 'hp', 'hw', 'hr', // hips: place, then pitch, yaw, roll
  'tp', 'tw', 'tr', 'np', 'nw', 'nr', // chest and head
  'lx', 'ly', 'lz', 'lp', 'lw', 'rx', 'ry', 'rz', 'rp', 'rw', 'knee', // feet (left, right) and their yaw; knees outward
  'bx', 'by', 'bz', 'wa', 'we', 'wr', // right fist, then where the weapon points: round (0 ahead, + to his left), up, and how it is rolled
  'ax', 'ay', 'az', 'both', 'lo', 'eb', // left fist when it is free; 1 = it holds the weapon too, `lo` along the shaft; elbows outward
  'gs', // 1 = fists and weapon are placed on the ground and not from the chest
  'roar', 'spin', 'run', // open mouth; the whole figure turned; 1 = the feet do as the speed says
  'lay', 'lr', 'ry0', // the whole man tipped over (forward +), rolled over, raised
  'qy', 'qz', 'qp', 'qr', 'qn', 'qh', 'qw', 'qt', 'qf', 'qg', // horse: place, pitch (+ = nose down), roll, neck and head down, neck aside, fore feet tucked, right fore foot ahead and up
  'mx', 'my', 'mz', 'off', // the man away from the saddle: where to, and 1 = he has left it
  'helm', 'drop', // the helmet and the weapon let go
] as const
type J = (typeof JOINTS)[number]
type Joints = Record<J, number>
type P = Partial<Joints>
type Cel = readonly [t: number, p: P, ease?: 'in' | 'out' | 'lin']

/** A move as a few drawings. Each one keeps whatever it does not mention from the one before. */
class Film {
  private keys: J[]
  private t: number[] = []
  private ease: (string | undefined)[] = []
  private val: number[][] = []
  constructor(from: P, cels: readonly Cel[]) {
    this.keys = [...new Set(cels.flatMap(c => Object.keys(c[1]) as J[]))]
    const now: P = { ...from }
    for (const [t, p, e] of cels) { Object.assign(now, p); this.t.push(t); this.ease.push(e); this.val.push(this.keys.map(k => now[k] ?? 0)) }
  }
  at(t: number, g: Joints) {
    const n = this.t.length
    let i = 0
    while (i < n && this.t[i] < t) i++
    const b = this.val[Math.min(i, n - 1)], a = this.val[Math.max(0, i - 1)]
    let x = i <= 0 || i >= n ? 1 : (t - this.t[i - 1]) / Math.max(this.t[i] - this.t[i - 1], 1e-6)
    const e = this.ease[Math.min(i, n - 1)]
    x = e === 'in' ? x * x * x : e === 'out' ? 1 - (1 - x) ** 3 : e === 'lin' ? x : x * x * (3 - 2 * x)
    for (let k = 0; k < this.keys.length; k++) g[this.keys[k]] = a[k] + (b[k] - a[k]) * x
  }
}

// ---------------------------------------------------------------- the man

interface Frame { waist: number; hip: V3; shoulder: V3; neck: V3; thigh: number; shin: number; sole: number; upper: number; fore: number }
type Draw = (g: Geo) => void
interface Flap { draw: Draw; leg: 0 | 1; back: boolean }
interface Dress {
  f: Frame
  hips: Draw; chest: Draw; head: Draw; helm: Draw
  thigh: (g: Geo, s: number) => void; shin: (g: Geo, s: number) => void; foot: (g: Geo, s: number) => void
  upper: (g: Geo, s: number) => void; fore: (g: Geo, s: number) => void
  flaps: Flap[]
  tool: Draw
  cape: Hang
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), R = new THREE.Vector3(), HAND = new THREE.Vector3(), LEFT = new THREE.Vector3()
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), M = new THREE.Matrix4()
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1)

/** Height of the swinging foot, and its tilt on the ground and in the air. */
const STEP = {
  y: [[0, 0], [0.3, 1], [0.7, 0.6], [1, 0]],
  roll: [[0, -0.26], [0.2, 0], [0.55, 0], [1, 0.7]],
  kick: [[0, 0.7], [0.26, 1.0], [0.66, 0.15], [0.88, -0.35], [1, -0.26]],
} satisfies Record<string, Track>

class Man {
  /** his own space: feet at 0 when he stands, the saddle at 0 when he rides */
  readonly root = new THREE.Group()
  readonly f: Frame
  readonly hips: THREE.Mesh
  readonly chest: THREE.Mesh
  readonly head: THREE.Mesh
  readonly helm: THREE.Mesh
  readonly tool: THREE.Mesh
  readonly cape: Cape
  private mouth: THREE.Mesh
  private legs: { s: number; a: THREE.Mesh; b: THREE.Mesh; c: THREE.Mesh }[]
  private arms: { s: number; a: THREE.Mesh; b: THREE.Mesh }[]
  private flaps: { m: THREE.Mesh; leg: number; back: boolean }[]

  constructor(hide: Hide, d: Dress, group: THREE.Group) {
    this.f = d.f
    const make = (f: Draw, to: THREE.Object3D = this.root) => { const g = new Geo(); f(g); const m = hide.mesh(g, to); m.rotation.order = 'YXZ'; return m }
    this.root.rotation.order = 'YXZ'
    this.hips = make(d.hips); this.chest = make(d.chest); this.head = make(d.head); this.helm = make(d.helm); this.tool = make(d.tool)
    this.mouth = make(mouth, this.head); this.mouth.position.set(0, 0.155, 0.36)
    this.legs = [1, -1].map(s => ({ s, a: make(g => d.thigh(g, s)), b: make(g => d.shin(g, s)), c: make(g => d.foot(g, s)) }))
    this.arms = [1, -1].map(s => ({ s, a: make(g => d.upper(g, s)), b: make(g => d.fore(g, s)) }))
    this.flaps = d.flaps.map(f => ({ m: make(f.draw, this.hips), leg: f.leg, back: f.back }))
    this.cape = new Cape(d.cape)
    const cloth = new THREE.Mesh(this.cape.geo, hide.mat)
    cloth.frustumCulled = false
    group.add(cloth)
  }

  /** Feet and hips by the speed: a heavy walk, a run when he storms. `gait` counts double steps. */
  travel(g: Joints, gait: number, pace: number, t: number, wide: number, lead: number) {
    const F = this.f, go = smooth(0.15, 1.1, pace), run = smooth(4, 9, pace), duty = lerp(0.62, 0.34, run), half = stride(pace) * duty * 0.5 * go, twist = Math.cos(gait * TAU) * go
    for (let i = 0; i < 2; i++) {
      const k = i ? -1 : 1, f = frac(gait + i * 0.5), down = f < duty, q = down ? f / duty : (f - duty) / (1 - duty)
      const x = k * lerp(wide, lerp(0.24, 0.17, run), go), z = (down ? half * (1 - 2 * q) : half * (-1 + 2 * smooth(0, 1, q)) + run * 0.16 * Math.sin(q * Math.PI)) + k * lead * (1 - go)
      const y = down ? 0 : key(q, STEP.y) * lerp(0.26, 0.72, run) * go, p = (down ? key(q, STEP.roll) : key(q, STEP.kick)) * lerp(0.6, 1, run) * go
      if (i) { g.rx = x; g.ry = y; g.rz = z; g.rp = p } else { g.lx = x; g.ly = y; g.lz = z; g.lp = p }
    }
    const beat = Math.cos((gait - duty / 2) * TAU * 2) * go
    g.lw = 0.3 * (1 - go * 0.6); g.rw = -0.34 * (1 - go * 0.6); g.knee = 0.3
    g.hx = -0.05 * Math.sin(gait * TAU + 0.5) * go * (1 - run); g.hz = 0
    g.hy = F.waist - lerp(0.05, 0.03, go) - 0.1 * run * go - beat * lerp(-0.045, 0.14, run) + (1 - go) * 0.012 * Math.sin(t * 1.7)
    g.hp = 0.12 * run * go; g.hw = -twist * lerp(0.14, 0.22, run); g.hr = Math.sin(gait * TAU) * go * 0.05
    g.tp = lerp(0.02, 0.42, run) * go + 0.04 + 0.03 * beat; g.tw = twist * lerp(0.13, 0.2, run); g.tr = -Math.sin(gait * TAU) * go * 0.045
    g.np = lerp(0.04, -0.12, run * go) - 0.03 * beat; g.nw = 0; g.nr = 0
    return twist
  }

  place(p: Joints) {
    const F = this.f, { hips, chest, head } = this
    hips.position.set(p.hx, p.hy, p.hz); hips.rotation.set(p.hp, p.hw, p.hr); hips.updateMatrix()
    chest.position.copy(hips.position); chest.rotation.set(p.tp, p.tw, p.tr); chest.updateMatrix()
    head.position.set(...F.neck).applyMatrix4(chest.matrix); head.rotation.set(p.np, p.nw, p.nr); head.updateMatrix()
    this.mouth.scale.set(1 + p.roar * 0.15, 0.12 + p.roar * 0.95, 1)
    this.mouth.visible = p.roar > 0.03
    // ---- legs
    for (let i = 0; i < 2; i++) {
      const L = this.legs[i]
      A.set(F.hip[0] * L.s, F.hip[1], F.hip[2]).applyMatrix4(hips.matrix)
      const x = i ? p.rx : p.lx, y = i ? p.ry : p.ly, z = i ? p.rz : p.lz, tip = i ? p.rp : p.lp, yaw = i ? p.rw : p.lw
      const ball = tip > 0 ? 0.26 : -0.14, dz = ball - ball * Math.cos(tip) + F.sole * Math.sin(tip)
      B.set(x + Math.sin(yaw) * dz, y + F.sole * Math.cos(tip) + Math.sin(tip) * ball, z + Math.cos(yaw) * dz)
      const k = elbow(A, B, F.thigh, F.shin, C.set(L.s * p.knee + Math.sin(yaw) * 0.6, 0.12, 1), E)
      L.a.position.copy(A); aim(L.a, D.subVectors(A, E), FWD); L.b.position.copy(E); aim(L.b, D.subVectors(E, B), FWD)
      L.a.scale.y = L.b.scale.y = clamp(k, 1, 1.15)
      L.c.position.copy(B); L.c.rotation.set(tip, yaw, 0)
      // the skirt of the coat gives way to the thigh in front and trails behind
      const swing = Math.atan2(E.z - A.z, Math.max(A.y - E.y, -0.2)) + p.hp
      for (const f of this.flaps) if (f.leg === i) {
        f.m.rotation.x = f.back ? Math.min(0.04, 0.85 * swing) * -1 : -Math.max(-0.04, swing * 0.98)
        f.m.rotation.z = L.s * clamp(p.knee - 0.3, 0, 1.2) * 0.3
      }
    }
    // ---- weapon: from the chest, or from the ground
    const own = p.gs
    HAND.set(p.bx, p.by, p.bz)
    if (own < 1) { A.copy(HAND).applyMatrix4(chest.matrix); HAND.lerpVectors(A, HAND, own) }
    QA.setFromAxisAngle(AY, p.wa); QB.setFromAxisAngle(AX, Math.PI / 2 - p.we); QA.multiply(QB); QB.setFromAxisAngle(AY, p.wr); QA.multiply(QB)
    Q.copy(chest.quaternion).multiply(QA); if (own > 0) Q.slerp(QA, own)
    // neither arm may be asked to be longer than it is: the weapon comes nearer instead
    const long = (F.upper + F.fore) * 1.03
    for (let n = 0; n < 2; n++) {
      A.set(-F.shoulder[0], F.shoulder[1], F.shoulder[2]).applyMatrix4(chest.matrix); pullIn(HAND, HAND, A, long)
      if (p.both > 0.5) { A.set(F.shoulder[0], F.shoulder[1], F.shoulder[2]).applyMatrix4(chest.matrix); LEFT.set(0, p.lo, 0).applyQuaternion(Q).add(HAND); pullIn(HAND, LEFT, A, long) }
    }
    if (p.drop < 1) { this.tool.position.copy(HAND); this.tool.quaternion.copy(Q) }
    this.reach(1, HAND, p.eb)
    LEFT.set(0, p.lo, 0).applyQuaternion(Q).add(HAND)
    B.set(p.ax, p.ay, p.az); if (own < 1) { A.copy(B).applyMatrix4(chest.matrix); B.lerpVectors(A, B, own) }
    LEFT.lerpVectors(B, LEFT, clamp(p.both))
    this.reach(0, LEFT, p.eb)
    if (p.helm < 0.001) { this.helm.position.copy(head.position); this.helm.quaternion.copy(head.quaternion) }
  }
  private reach(i: number, to: THREE.Vector3, out: number) {
    const L = this.arms[i], F = this.f
    A.set(F.shoulder[0] * L.s, F.shoulder[1], F.shoulder[2]).applyMatrix4(this.chest.matrix)
    C.set(L.s * out, -0.6, -0.55).applyQuaternion(this.chest.quaternion)
    const k = elbow(A, to, F.upper, F.fore, C, E)
    L.a.position.copy(A); aim(L.a, D.subVectors(A, E), FWD); L.b.position.copy(E); aim(L.b, D.subVectors(E, to), FWD)
    L.a.scale.y = L.b.scale.y = clamp(k, 1, 1.12)
  }
  /** After everything is in place: the cloak, in the space of `group`. */
  drape(dt: number, group: THREE.Group, yaw: number, back: number, floor: number, gust: number) {
    group.updateMatrixWorld(true)
    M.copy(group.matrixWorld).invert()
    const F = this.f
    A.set(0, F.neck[1] - 0.1, -0.16).applyMatrix4(this.chest.matrixWorld).applyMatrix4(M)
    B.set(0, 0, 0).applyMatrix4(this.hips.matrixWorld).applyMatrix4(M)
    R.set(-1, F.neck[1] - 0.1, -0.16).applyMatrix4(this.chest.matrixWorld).applyMatrix4(M).sub(A)
    // the cloak thinks in the measures of the drawing
    this.cape.step(dt, C.copy(group.position).divideScalar(group.scale.x || 1), yaw, A, B, R, back, floor, gust)
  }
}
/** Moves `what` so that `end`, which goes with it, comes within `long` of `from`. */
function pullIn(what: THREE.Vector3, end: THREE.Vector3, from: THREE.Vector3, long: number) {
  D.subVectors(end, from)
  const d = D.length()
  if (d > long) what.addScaledVector(D, (long - d) / d)
}
/** Length of two steps at a speed. */
const stride = (v: number) => clamp(1.5 + v * 0.42, 1.9, 6.4)

// ---------------------------------------------------------------- pieces of dress shared by the men

/** One quarter of the skirt of a coat. It hangs from the belt; `a0..a1` is the part of the circle, from the front (0) to his left (+) or right (-). */
const skirt = (L: number, r0: number, r1: number, a0: number, a1: number, k = 0.82): Surf => (u, v) => {
  const a = lerp(a0, a1, v), r = lerp(r0, r1, u ** 0.8) + Math.sin(v * Math.PI * 5) * 0.018 * u
  return [Math.sin(a) * r, 0.06 - L * u, Math.cos(a) * r * k]
}
/** Four quarters, the front ones over the back ones. `trim` paints on one of them. */
function coat(L: number, r0: number, r1: number, draw: (g: Geo, s: Surf, front: boolean, side: number) => void): Flap[] {
  const out: Flap[] = []
  for (const [leg, side] of [[0, 1], [1, -1]] as const) {
    // the angle always grows with v, or the right side would be inside out
    const half = (a: number, b: number, k: number) => (side > 0 ? skirt(L, r0 + k, r1 + k, a, b) : skirt(L, r0 + k, r1 + k, -b, -a))
    out.push({ leg, back: true, draw: g => draw(g, half(1.25, Math.PI * 1.02, 0), false, side) })
    out.push({ leg, back: false, draw: g => draw(g, half(0.04, 1.75, 0.02), true, side) })
  }
  return out
}
/** Long riding boot with a turned-up toe; the joint is the ankle, `y` above the ground. */
function boot(g: Geo, y: number, c: PalName, trim: PalName) {
  skin(g, loft([
    { p: [0, 0, -0.17], w: 0.13, h: 0.12, d: y - 0.04 }, { p: [0, 0.01, 0.0], w: 0.175, h: 0.15, d: y - 0.02, e: 2.6 }, { p: [0, -0.02, 0.24], w: 0.185, h: 0.09, d: y - 0.03, e: 2.8 },
    { p: [0, 0.0, 0.44], w: 0.13, h: 0.05, d: 0.08, e: 2.4 }, { p: [0, 0.09, 0.56], w: 0.03, h: 0.02, d: 0.03 },
  ]), 5, 10, c, { cap0: 0.06, capSeg: 1 })
  g.box(0.37, 0.045, 0.66, trim, { p: [0, -y + 0.022, 0.1], line: 0.6 })
}
/** A gloved fist round the shaft, thumb on the inside. */
function fist(g: Geo, L: number, s: number, c: PalName) {
  g.sphere(0.19, 9, 7, c, { p: [0, -L, 0.01], s: [0.92, 1, 1.08] })
  g.sphere(0.082, 6, 5, c, { p: [-s * 0.11, -L + 0.06, 0.15], s: [1, 1.3, 1], line: 0.6 })
  for (let i = 0; i < 4; i++) g.sphere(0.062, 6, 4, c, { p: [s * (0.02 + 0.015 * i), -L + 0.1 - i * 0.068, 0.17], s: [1.5, 0.75, 1], line: 0.4 })
}
/** A shell over the shoulder, hanging from the joint of the arm; +x * s is outward. */
const shell = (r0: number, r1: number, L: number): Surf => loft([{ p: [0, 0.2, 0], w: r0 * 0.45, h: r0 * 0.5 }, { p: [0, 0.14, 0], w: r0 * 0.92, h: r0 * 0.95 }, { p: [0, -L * 0.35, 0], w: lerp(r0, r1, 0.6), h: lerp(r0, r1, 0.5) }, { p: [0, -L, 0], w: r1 * 1.05, h: r1 }], FRONT)

// ---------------------------------------------------------------- Toa Đô

const FT: Frame = { waist: 1.36, hip: [0.25, -0.06, 0], shoulder: [0.62, 0.96, -0.02], neck: [0, 1.2, 0.05], thigh: 0.63, shin: 0.6, sole: 0.14, upper: 0.58, fore: 0.66 }
const CHEST_T = pillar([[-0.1, 0, 0.42, 0.33, 0.31], [0.18, 0, 0.46, 0.38, 0.34], [0.46, 0.02, 0.55, 0.44, 0.38], [0.74, 0.01, 0.61, 0.43, 0.4], [0.98, 0, 0.5, 0.35, 0.35], [1.18, 0, 0.24, 0.22, 0.22]])

const toaDoDress: Dress = {
  f: FT,
  hips(g) {
    skin(g, pillar([[-0.34, 0, 0.33, 0.27], [-0.15, 0, 0.42, 0.34], [0.04, 0, 0.43, 0.35], [0.16, 0, 0.41, 0.33]]), 4, 14, 'lamSam', { cap0: 0.08, capSeg: 1 })
    // the belt, its plates and buckle, and the knot of a blue sash
    g.lathe([[0.42, -0.02], [0.475, 0], [0.475, 0.13], [0.42, 0.15]], 18, 'dai', { s: [1, 1, 0.82] })
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.35; g.box(0.13, 0.11, 0.05, 'dong', { p: [Math.sin(a) * 0.485, 0.065, Math.cos(a) * 0.4], r: [0, Math.atan2(Math.sin(a), Math.cos(a) * 0.82), 0], line: 0.6 }) }
    g.cyl(0.15, 0.17, 0.06, 12, 'vang', { p: [0, 0.065, 0.375], r: [Math.PI / 2, 0, 0], line: 0.7 })
    g.cyl(0.08, 0.1, 0.04, 9, 'sat', { p: [0, 0.065, 0.43], r: [Math.PI / 2, 0, 0], line: 0.5 })
  },
  chest(g) {
    skin(g, CHEST_T, 6, 16, 'lamSam', { cap1: 0.05, capSeg: 1 })
    plates(g, CHEST_T, { top: 0.8, low: 0.1, rows: 8, cols: 26, c: i => (i === 0 ? 'dong' : i % 4 === 3 ? 'sat' : 'thep'), hole: (u, v) => u > 0.62 && Math.abs(Math.min(v, 1 - v) - 0.25) < 0.05 })
    // straps, and a polished mirror on the breast
    for (const s of [1, -1]) stroke(g, CHEST_T, [[0.5, 0.075 * s], [0.7, 0.085 * s], [0.9, 0.12 * s]], 0.09, 'dai', { seg: 4, lift: 0.075, line: 0.6 })
    g.at([0, 0.5, 0.5], q => {
      q.cyl(0.2, 0.215, 0.05, 18, 'dong', { r: [Math.PI / 2, 0, 0], line: 0.8 }); q.cyl(0.155, 0.165, 0.04, 16, 'thep', { p: [0, 0, 0.04], r: [Math.PI / 2, 0, 0], line: 0.5 }); q.sphere(0.055, 8, 5, 'vang', { p: [0, 0, 0.09], line: 0.4 })
    }, [-0.1, 0, 0])
    // wolf's fur round the neck and over the shoulders
    for (const [n, r, y, L, w] of [[22, 0.36, 1.0, 0.3, 0.1], [18, 0.27, 1.1, 0.26, 0.1]] as const)
      fur(g, n, t => { const a = t * TAU, x = Math.sin(a), z = Math.cos(a), k = r * (1 + 0.35 * x * x); return { p: [x * k * 0.85, y + 0.05 - 0.05 * x * x, z * r * 0.8 - 0.02], d: [x * L, -0.42 * L, z * L * 0.9], w } }, grey)
  },
  head(g) {
    face(g, { hair: 'trang', stern: 1, old: true })
    whiskers(g, 'trang', 0.27, -0.1); beard(g, 'trang', 7, 0.5, 0.085, 0.36)
  },
  helm(g) {
    // iron bowl with brass ribs, a spike, and a blue horsetail that falls behind
    g.lathe([[0.45, 0.5], [0.47, 0.54], [0.455, 0.68], [0.38, 0.86], [0.24, 1.0], [0.1, 1.08], [0.055, 1.16], [0.03, 1.3], [0.001, 1.42]], 18, 'thep', { s: [1, 1, 0.97] })
    hoop(g, 0.55, 0.465, 0.11, 'dong', { s: [1, 1, 0.97] }, 18)
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, x = Math.sin(a), z = Math.cos(a); blade(g, [[x * 0.475, 0.58, z * 0.46], [x * 0.45, 0.76, z * 0.435], [x * 0.3, 0.96, z * 0.29], [x * 0.08, 1.1, z * 0.08]], t => 0.035 * (1 - 0.5 * t), 0.02, [z, 0, -x], 'dong', { seg: 4, line: 0.4 }) }
    blade(g, [[0, 0.6, 0.47], [0, 0.7, 0.5], [0, 0.82, 0.44]], lock(0.09, 0.4, 0.5), 0.03, [1, 0, 0], 'vang', { seg: 4, line: 0.5 })
    g.sphere(0.075, 9, 6, 'dong', { p: [0, 1.13, 0], s: [1, 0.7, 1], line: 0.5 })
    hair(g, [0, 1.2, -0.02], [0, -0.62, -0.62], 0.13, 9, 0.07, i => (i % 3 ? 'lam' : 'lamSam'), 0.07)
    // flaps of plates over the ears and the neck, edged with fur
    const cloth = pillar([[-0.04, -0.03, 0.55, 0.5, 0.52], [0.28, -0.02, 0.485, 0.44, 0.47], [0.54, 0, 0.455, 0.42, 0.44]])
    skin(g, cloth, 3, 12, 'lamSam', { v0: 0.18, v1: 0.82, line: 0.5 })
    plates(g, cloth, { top: 1, low: 0.02, v0: 0.18, v1: 0.82, rows: 5, cols: 17, c: 'thep', lift: 0.035 })
    fur(g, 17, t => { const p = cloth(0.03, 0.19 + t * 0.66), n = normalAt(cloth, 0.05, 0.19 + t * 0.66); return { p: add(p, n, 0.02), d: [n[0] * 0.12, -0.17, n[2] * 0.12], w: 0.065 } }, grey)
    fur(g, 15, t => { const a = (t + 1 / 30) * 2.0 - 1.0; return { p: [Math.sin(a) * 0.44, 0.51, Math.cos(a) * 0.43], d: [Math.sin(a) * 0.08, 0.09, Math.cos(a) * 0.08], w: 0.055 } }, grey)
  },
  thigh(g) { skin(g, bone(FT.thigh, [0.26, 0.27, 0.23, 0.2]), 3, 10, 'lamSam', { cap0: 0.14, cap1: 0.1, capSeg: 1 }) },
  shin(g) {
    const s = bone(FT.shin, [0.19, 0.215, 0.185, 0.165])
    skin(g, s, 4, 10, 'dai', { cap0: 0.1, capSeg: 1 })
    plates(g, s, { top: 0.16, low: 0.94, v0: -0.27, v1: 0.27, rows: 4, cols: 5, c: 'thep', lift: 0.035 })
    fur(g, 12, t => { const a = t * TAU; return { p: [Math.sin(a) * 0.2, -0.05, Math.cos(a) * 0.2], d: [Math.sin(a) * 0.09, -0.15, Math.cos(a) * 0.09], w: 0.07 } }, grey)
  },
  foot(g) { boot(g, FT.sole, 'dai', 'goSam') },
  upper(g, s) {
    skin(g, bone(FT.upper, [0.215, 0.215, 0.185, 0.165]), 3, 10, 'lam', { cap0: 0.14, cap1: 0.08, capSeg: 1 })
    const w = shell(0.32, 0.31, 0.44), v = 0.25 * s
    skin(g, w, 4, 12, 'lamSam', { v0: v - 0.41, v1: v + 0.41, line: 0.5 })
    plates(g, w, { top: 0.2, low: 0.98, v0: v - 0.41, v1: v + 0.41, rows: 5, cols: 14, c: i => (i === 4 ? 'dong' : 'thep') })
    g.sphere(0.16, 10, 5, 'dong', { p: [s * 0.03, 0.17, 0], s: [1.15, 0.5, 1.15], line: 0.6 })
  },
  fore(g, s) {
    const L = FT.fore, b = bone(L - 0.17, [0.165, 0.175, 0.15, 0.125])
    skin(g, b, 4, 10, 'lam', { cap0: 0.1, capSeg: 1, line: 0.8 })
    skin(g, bone(L - 0.17, [0.18, 0.195, 0.17, 0.15]), 3, 10, 'thep', { u0: 0.32, u1: 0.98, line: 0.8 })
    for (const y of [0.17, L - 0.21]) hoop(g, -y, y < 0.3 ? 0.195 : 0.155, 0.055, 'dong', { line: 0.6 }, 10)
    fur(g, 11, t => { const a = t * TAU; return { p: [Math.sin(a) * 0.12, -L + 0.2, Math.cos(a) * 0.12], d: [Math.sin(a) * 0.09, -0.06, Math.cos(a) * 0.09], w: 0.055 } }, grey)
    fist(g, L, s, 'dai')
  },
  flaps: coat(0.98, 0.44, 0.66, (g, s, front, side) => {
    skin(g, s, 6, 6, u => (u > 0.86 ? 'caoLong' : u > 0.78 ? 'dong' : 'lam'), { line: 0.6 })
    if (front) {
      // the open edge is lined with fur; plates cover the thigh
      const e = (v: number) => (side > 0 ? v : 1 - v)
      stroke(g, s, [[0.02, e(0.04)], [0.5, e(0.045)], [0.98, e(0.05)]], 0.09, 'caoLong', { seg: 6, lift: 0.02, line: 0.4 })
      const over: Surf = (u, v) => add(s(u * 0.62, side > 0 ? lerp(0.26, 0.98, v) : lerp(0.02, 0.74, v)), [Math.sin(side * 1.2) * 0.05, 0, 0.05])
      skin(g, over, 2, 5, 'dai', { line: 0.4 })
      plates(g, over, { top: 0, low: 0.97, rows: 5, cols: 6, c: i => (i === 4 ? 'dong' : 'thep') })
    }
    fur(g, 8, t => { const v = (t + 0.0625), p = s(0.97, v), n = normalAt(s, 0.95, v), o = n[0] * p[0] + n[2] * p[2] < 0 ? -1 : 1; return { p, d: [n[0] * 0.07 * o, -0.15, n[2] * 0.07 * o], w: 0.08 } }, grey)
  }),
  // a heavy sabre: +y from the fist to the point, the edge toward +z
  tool(g) {
    const steel = (t: number) => key(t, [[0, 0.075], [0.55, 0.1], [0.8, 0.125], [0.93, 0.08], [1, 0.005]])
    blade(g, [[0, -0.5, 0], [0, -0.1, 0.015], [0, 0.26, 0]], 0.045, 0.042, FRONT, 'lamSam', { seg: 4 })
    for (const y of [-0.42, -0.3, -0.18, -0.06, 0.06, 0.18]) g.torus(0.047, 0.014, 8, 4, 'dong', { p: [0, y, 0.008], r: [Math.PI / 2 + 0.35, 0, 0], line: 0.2 })
    g.lathe([[0.001, -0.62], [0.07, -0.6], [0.075, -0.54], [0.045, -0.48]], 9, 'vang', { line: 0.7 })
    g.lathe([[0.05, 0.24], [0.16, 0.26], [0.17, 0.3], [0.06, 0.34]], 12, 'vang', { s: [0.75, 1, 1.15], line: 0.8 })
    const spine: V3[] = [[0, 0.3, 0], [0, 0.85, -0.05], [0, 1.4, -0.02], [0, 1.86, 0.12], [0, 2.12, 0.28]]
    blade(g, spine, steel, t => 0.032 * (1 - t * 0.55), FRONT, 'thep', { seg: 12 })
    // the ground edge, and a fuller of brass along the back
    blade(g, spine.map(([x, y, z], i) => [x, y, z + [0.062, 0.084, 0.1, 0.07, 0.0][i]] as V3), t => 0.03 * (1 - t) + 0.004, 0.011, FRONT, 'trang', { seg: 12, line: 0.2 })
    blade(g, [[0, 0.32, -0.035], [0, 0.7, -0.08], [0, 1.1, -0.085]], 0.018, 0.038, FRONT, 'dong', { seg: 5, line: 0.3 })
    hair(g, [0, -0.6, 0], [0, -0.36, -0.1], 0.045, 5, 0.035, 'lam', 0.05)
  },
  cape: { len: 1.92, top: 0.62, low: 0.9, rim: 0.2, rows: [[1, 'lam']], edge: 'caoLong', lining: 'lamSam' },
}

// ---------------------------------------------------------------- Ô Mã Nhi

const FO: Frame = { waist: 1.52, hip: [0.23, -0.06, 0], shoulder: [0.6, 1.02, -0.02], neck: [0, 1.27, 0.05], thigh: 0.71, shin: 0.68, sole: 0.14, upper: 0.64, fore: 0.74 }
const CHEST_O = pillar([[-0.1, 0, 0.37, 0.3, 0.28], [0.2, 0, 0.41, 0.34, 0.31], [0.5, 0.02, 0.52, 0.41, 0.36], [0.8, 0.01, 0.58, 0.41, 0.38], [1.04, 0, 0.47, 0.33, 0.34], [1.25, 0, 0.22, 0.2, 0.2]])
/** links of mail: small, in brickwork, dark and bright by turns */
const links = (i: number, j: number): PalName => ((i + j) % 3 ? 'sat' : 'thep')

const oMaNhiDress: Dress = {
  f: FO,
  hips(g) {
    skin(g, pillar([[-0.34, 0, 0.3, 0.25], [-0.15, 0, 0.38, 0.31], [0.04, 0, 0.38, 0.31], [0.16, 0, 0.365, 0.295]]), 4, 14, 'cham', { cap0: 0.08, capSeg: 1 })
    // a broad sash wound twice, a brass belt over it, the ends of the sash at his left
    g.lathe([[0.37, -0.09], [0.44, -0.06], [0.43, 0.05], [0.45, 0.09], [0.435, 0.2], [0.37, 0.23]], 18, 'chamNhat', { s: [1, 1, 0.84] })
    hoop(g, 0.06, 0.445, 0.09, 'vang', { s: [1, 1, 0.85] }, 18)
    g.cyl(0.15, 0.17, 0.05, 6, 'vang', { p: [0, 0.06, 0.375], r: [Math.PI / 2, 0, 0], line: 0.7 }); g.sphere(0.07, 8, 5, 'matXanh', { p: [0, 0.06, 0.435], s: [1, 1, 0.5], line: 0.4 })
    for (const [x, L] of [[0.2, 0.62], [0.3, 0.5]]) blade(g, [[x, 0.05, 0.37], [x + 0.03, -L * 0.5, 0.52], [x + 0.02, -L, 0.55]], t => 0.075 + 0.03 * t, 0.012, [1, 0, -0.3], t => (t > 0.8 ? 'vang' : 'chamNhat'), { seg: 5, line: 0.5, anim: (_x, y) => { const k = clamp(-y / 0.6); return [0.02 * k, 0, 0.04 * k, y * 3] } })
  },
  chest(g) {
    skin(g, CHEST_O, 6, 16, 'sat', { cap1: 0.05, capSeg: 1 })
    plates(g, CHEST_O, { top: 0.93, low: 0.04, rows: 13, cols: 26, c: links, lift: 0.028, tongue: 1.3, brick: true, line: 0.25 })
    // the four mirrors: a round one before and behind, a small one under each arm, with their straps
    for (const s of [1, -1]) { stroke(g, CHEST_O, [[0.46, 0.06 * s], [0.66, 0.085 * s], [0.9, 0.13 * s]], 0.085, 'dai', { seg: 4, lift: 0.05, line: 0.6 }); stroke(g, CHEST_O, [[0.42, 0.06 * s], [0.4, 0.16 * s], [0.4, 0.27 * s], [0.42, 0.42 * s]], 0.085, 'dai', { seg: 7, lift: 0.05, line: 0.6 }) }
    for (const [z, r] of [[0.455, 0], [-0.4, Math.PI]] as const) g.at([0, 0.56, z], q => {
      const face: PartOpts = { r: [Math.PI / 2, 0, 0] }
      q.cyl(0.29, 0.31, 0.05, 20, 'vang', face); q.cyl(0.235, 0.25, 0.04, 20, 'thep', { ...face, p: [0, 0, 0.035], line: 0.6 }); q.cyl(0.1, 0.12, 0.04, 14, 'vang', { ...face, p: [0, 0, 0.065], line: 0.5 })
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; q.sphere(0.026, 5, 4, 'vang', { p: [Math.sin(a) * 0.19, Math.cos(a) * 0.19, 0.075], line: 0.2 }) }
      q.sphere(0.06, 9, 5, 'matXanh', { p: [0, 0, 0.1], s: [1, 1, 0.55], line: 0.3 })
    }, [r ? 0.02 : -0.06, r, 0])
    // a scarf in the collar of the mail
    g.torus(0.25, 0.085, 16, 6, 'chamNhat', { p: [0, 1.15, 0.01], r: [Math.PI / 2 + 0.12, 0, 0], s: [1.1, 1, 1], flat: false, line: 0.7 })
    g.torus(0.21, 0.065, 14, 6, 'trang', { p: [0, 1.24, 0.03], r: [Math.PI / 2 + 0.2, 0, 0], s: [1.08, 1, 1], flat: false, line: 0.6 })
  },
  head(g) {
    face(g, { hair: 'toc', stern: 0.7 })
    // a full black beard, trimmed square, and a moustache that turns up
    beard(g, 'toc', 9, 0.4, 0.105, 0.5)
    for (const s of [1, -1]) blade(g, [[s * 0.012, 0.215, 0.425], [s * 0.12, 0.19, 0.42], [s * 0.23, 0.21, 0.37], [s * 0.27, 0.28, 0.35]], lock(0.042, 0.3, 0.7), 0.03, [0, 1, 0.1], 'toc', { seg: 6, line: 0.4 })
    skin(g, SKULL, 2, 5, 'toc', { u0: 0.1, u1: 0.42, v0: 0.12, v1: 0.26, line: 0.3 }); skin(g, SKULL, 2, 5, 'toc', { u0: 0.1, u1: 0.42, v0: 0.74, v1: 0.88, line: 0.3 })
  },
  helm(g) {
    // a tall fluted helmet that rises out of the folds of a turban
    g.lathe([[0.4, 0.6], [0.4, 0.74], [0.345, 0.92], [0.23, 1.08], [0.1, 1.2], [0.05, 1.29], [0.022, 1.5], [0.001, 1.6]], 16, 'thep')
    for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * TAU, x = Math.sin(a), z = Math.cos(a); blade(g, [[x * 0.4, 0.74, z * 0.4], [x * 0.35, 0.92, z * 0.35], [x * 0.22, 1.1, z * 0.22], [x * 0.06, 1.25, z * 0.06]], t => 0.03 * (1 - 0.6 * t), 0.018, [z, 0, -x], 'vang', { seg: 4, line: 0.3 }) }
    g.sphere(0.07, 9, 6, 'vang', { p: [0, 1.27, 0], s: [1, 0.8, 1], line: 0.5 })
    // rolls of cloth, each laid a little askew over the other
    const roll = (y: number, r: number, w: number, c: PalName, rx: number, rz: number) => g.torus(r, w, 20, 7, c, { p: [0, y, 0], r: [Math.PI / 2 + rx, rz, 0], s: [1, 0.98, 1.1], flat: false, line: 0.6 })
    roll(0.56, 0.42, 0.1, 'trang', 0.05, 0.1); roll(0.66, 0.43, 0.095, 'chamNhat', -0.04, -0.16); roll(0.74, 0.4, 0.09, 'trang', 0.12, 0.17); roll(0.83, 0.34, 0.075, 'trang', -0.05, -0.1)
    g.sphere(0.085, 9, 6, 'vang', { p: [0, 0.69, 0.5], s: [1, 1.25, 0.6], line: 0.6 }); g.sphere(0.045, 7, 5, 'matXanh', { p: [0, 0.69, 0.56], s: [1, 1.2, 0.6], line: 0.3 })
    // an egret plume over the brow, and the long end of the turban down his back
    for (const s of [-1, 0, 1]) blade(g, [[s * 0.02, 0.76, 0.5], [s * 0.09, 1.02, 0.5], [s * 0.18, 1.28 - Math.abs(s) * 0.08, 0.36]], lock(0.055, 0.5, 0.3), 0.012, [1, 0, 0], 'bot', { seg: 5, line: 0.4, anim: (_x, y) => { const k = clamp((y - 0.8) * 2); return [0.02 * k, 0, 0.03 * k, y * 2] } })
    blade(g, [[0.12, 0.66, -0.44], [0.17, 0.35, -0.6], [0.14, -0.1, -0.66], [0.12, -0.5, -0.62]], t => 0.1 + 0.035 * t, 0.014, [1, 0, 0], t => (t > 0.82 ? 'vang' : t > 0.7 ? 'chamNhat' : 'trang'), { seg: 9, line: 0.5, anim: (_x, y) => { const k = clamp((0.5 - y) / 1.0); return [0.05 * k, 0, 0.05 * k, y * 3] } })
    // mail over the neck
    const veil = pillar([[-0.1, -0.02, 0.56, 0.5, 0.54], [0.22, -0.01, 0.48, 0.45, 0.47], [0.54, 0, 0.44, 0.42, 0.43]])
    skin(g, veil, 3, 12, 'sat', { v0: 0.2, v1: 0.8, line: 0.4 })
    plates(g, veil, { top: 1, low: 0, v0: 0.2, v1: 0.8, rows: 8, cols: 18, c: links, lift: 0.026, tongue: 1.3, brick: true, line: 0.25 })
  },
  thigh(g) { skin(g, bone(FO.thigh, [0.24, 0.25, 0.22, 0.19]), 3, 10, 'cham', { cap0: 0.14, cap1: 0.1, capSeg: 1 }) },
  shin(g) {
    const s = bone(FO.shin, [0.175, 0.195, 0.165, 0.15])
    skin(g, s, 4, 10, 'dai', { cap0: 0.1, capSeg: 1 })
    skin(g, bone(FO.shin, [0.2, 0.225, 0.19, 0.17]), 4, 6, 'thep', { u0: 0.06, u1: 0.95, v0: -0.26, v1: 0.26, line: 0.8 })
    stroke(g, bone(FO.shin, [0.2, 0.225, 0.19, 0.17]), [[0.08, 0], [0.9, 0]], 0.05, 'vang', { seg: 4, lift: 0.015, line: 0.5 })
    for (const u of [0.07, 0.93]) stroke(g, bone(FO.shin, [0.2, 0.225, 0.19, 0.17]), [[u, -0.26], [u, 0], [u, 0.26]], 0.05, 'vang', { seg: 6, lift: 0.012, line: 0.5 })
    g.sphere(0.15, 9, 6, 'vang', { p: [0, 0.0, 0.14], s: [1, 1.1, 0.6], line: 0.6 })
  },
  foot(g) { boot(g, FO.sole, 'dai', 'goSam') },
  upper(g, s) {
    const a = bone(FO.upper, [0.2, 0.2, 0.18, 0.165]), w = shell(0.3, 0.27, 0.36), v = 0.25 * s
    skin(g, a, 3, 10, 'sat', { cap0: 0.13, cap1: 0.08, capSeg: 1 })
    plates(g, a, { top: 0.1, low: 1, rows: 8, cols: 13, c: links, lift: 0.026, tongue: 1.3, brick: true, line: 0.25 })
    // brass over the shoulder, in three shells
    for (const [u0, u1, k, c] of [[0.02, 0.45, 1, 'vang'], [0.4, 0.72, 1.06, 'dong'], [0.68, 1, 1.12, 'vang']] as const) skin(g, (u, q) => { const p = w(u, q); return [p[0] * k, p[1], p[2] * k] }, 2, 10, c, { u0, u1, v0: v - 0.38, v1: v + 0.38, line: 0.8 })
    g.sphere(0.075, 8, 5, 'matXanh', { p: [s * 0.3, 0.02, 0], s: [0.6, 1, 1], line: 0.5 })
  },
  fore(g, s) {
    const L = FO.fore, w = L - 0.17
    skin(g, bone(w, [0.16, 0.17, 0.14, 0.12]), 4, 10, 'cham', { cap0: 0.1, capSeg: 1, line: 0.8 })
    skin(g, bone(w, [0.175, 0.19, 0.16, 0.145]), 3, 10, 'vang', { u0: 0.36, u1: 0.98, line: 0.8 })
    for (const y of [0.22, 0.4, w - 0.03]) hoop(g, -y, y < 0.3 ? 0.19 : y < 0.45 ? 0.172 : 0.15, 0.045, 'dong', { line: 0.6 }, 10)
    fist(g, L, s, 'daNguoi')
  },
  // the coat of mail falls to the knee, a sea-blue robe below it
  flaps: coat(1.26, 0.4, 0.66, (g, s, front, side) => {
    skin(g, s, 7, 6, u => (u > 0.95 ? 'vang' : u > 0.9 ? 'cham' : u > 0.86 ? 'vang' : 'chamNhat'), { line: 0.6 })
    const mail: Surf = (u, v) => { const p = s(u * 0.66, v), k = 1 + 0.035 / Math.hypot(p[0], p[2]); return [p[0] * k, p[1], p[2] * k] }
    skin(g, mail, 3, 6, 'sat', { line: 0.4 })
    plates(g, mail, { top: 0, low: 1, rows: 10, cols: front ? 8 : 9, v0: 0.01, v1: 0.99, c: links, lift: 0.026, tongue: 1.3, brick: true, line: 0.25 })
    // brass dags along the hem
    for (let i = 0; i < 6; i++) { const v = (i + 0.5) / 6, a = mail(0.98, v - 0.07), b = mail(0.98, v + 0.07), m = mail(1, v); g.tris([...a, ...b, ...add(m, [m[0] * 0.05, -0.13, m[2] * 0.05])], 'vang', { line: 0.5 }) }
    if (front) { const e = (v: number) => (side > 0 ? v : 1 - v); stroke(g, s, [[0.03, e(0.04)], [0.5, e(0.045)], [0.95, e(0.05)]], 0.06, 'vang', { seg: 6, lift: side > 0 ? 0.07 : 0.06, line: 0.4 }) }
  }),
  // a hammer for ships' timbers: the shaft along +y, the face toward +z
  tool(g) {
    blade(g, [[0, -1.0, 0], [0, 0.3, 0], [0, 1.72, 0]], 0.055, 0.055, FRONT, 'goSam', { seg: 5 })
    g.lathe([[0.001, -1.16], [0.05, -1.12], [0.085, -1.02], [0.06, -0.92]], 9, 'vang', { line: 0.7 })
    for (const y of [-0.62, -0.28, 0.32, 0.66, 1.1]) hoop(g, y, 0.065, 0.075, 'vang', { line: 0.5 }, 9)
    for (let i = 0; i < 7; i++) g.torus(0.064, 0.02, 8, 4, 'chamNhat', { p: [0, -0.2 + i * 0.068, 0], r: [Math.PI / 2 + 0.2, 0, 0], line: 0.2 })
    // the head: a barrel of iron hooped with brass, flat faces, a spike on top
    g.at([0, 1.62, 0], q => {
      q.lathe([[0.001, -0.56], [0.3, -0.56], [0.335, -0.5], [0.335, -0.36], [0.27, -0.28], [0.25, 0], [0.27, 0.28], [0.335, 0.36], [0.335, 0.5], [0.3, 0.56], [0.001, 0.56]], 12, 'sat', { flat: true })
      for (const y of [-0.33, 0.33, -0.12, 0.12]) hoop(q, y, Math.abs(y) > 0.2 ? 0.305 : 0.262, 0.075, 'vang', { line: 0.7 }, 12)
      for (const y of [-0.565, 0.565]) q.cyl(0.21, 0.21, 0.03, 12, 'thep', { p: [0, y - 0.015, 0], line: 0.6 })
      for (const y of [-0.43, 0.43]) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; q.sphere(0.035, 5, 4, 'vang', { p: [Math.sin(a) * 0.335, y, Math.cos(a) * 0.335], line: 0.3 }) }
    }, [Math.PI / 2, 0, 0])
    g.lathe([[0.12, 1.86], [0.1, 1.93], [0.055, 1.98], [0.001, 2.26]], 8, 'vang', { line: 0.7 })
    hair(g, [0, 1.28, 0], [0, -0.42, -0.06], 0.085, 6, 0.045, i => (i % 2 ? 'chamNhat' : 'trang'), 0.06)
  },
  cape: { len: 2.2, top: 0.56, low: 0.86, rim: 0.075, rows: [[0.76, 'cham'], [0.88, 'chamNhat'], [1, 'cham']], edge: 'vang', lining: 'chamNhat' },
}

// ---------------------------------------------------------------- Thoát Hoan

const FH: Frame = { waist: 1.36, hip: [0.25, -0.06, 0], shoulder: [0.6, 0.98, -0.02], neck: [0, 1.22, 0.05], thigh: 0.63, shin: 0.62, sole: 0.14, upper: 0.59, fore: 0.68 }
const CHEST_H = pillar([[-0.1, 0, 0.4, 0.32, 0.3], [0.18, 0, 0.44, 0.36, 0.33], [0.47, 0.02, 0.54, 0.43, 0.37], [0.76, 0.01, 0.6, 0.42, 0.39], [1.0, 0, 0.49, 0.34, 0.34], [1.2, 0, 0.23, 0.21, 0.21]])
/** black lacquer, every third row gilded */
const court = (i: number): PalName => (i % 3 === 2 ? 'vang' : 'muc')

const thoatHoanDress: Dress = {
  f: FH,
  hips(g) {
    skin(g, pillar([[-0.34, 0, 0.33, 0.27], [-0.15, 0, 0.41, 0.33], [0.04, 0, 0.41, 0.33], [0.16, 0, 0.395, 0.315]]), 4, 14, 'tham', { cap0: 0.08, capSeg: 1 })
    g.lathe([[0.4, -0.03], [0.465, -0.01], [0.465, 0.14], [0.4, 0.16]], 18, 'sonSam', { s: [1, 1, 0.83] })
    for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * TAU; g.box(0.15, 0.12, 0.05, 'vang', { p: [Math.sin(a) * 0.475, 0.065, Math.cos(a) * 0.395], r: [0, Math.atan2(Math.sin(a), Math.cos(a) * 0.83), 0], line: 0.6 }) }
    g.cyl(0.16, 0.18, 0.06, 14, 'vang', { p: [0, 0.065, 0.36], r: [Math.PI / 2, 0, 0], line: 0.7 }); g.sphere(0.075, 8, 5, 'son', { p: [0, 0.065, 0.43], s: [1, 1, 0.5], line: 0.4 })
  },
  chest(g) {
    skin(g, CHEST_H, 6, 16, 'sonSam', { cap1: 0.05, capSeg: 1 })
    plates(g, CHEST_H, { top: 0.82, low: 0.08, rows: 9, cols: 26, c: court })
    // two gilded breast plates and a chain between them
    for (const s of [1, -1]) {
      g.at([s * 0.21, 0.62, 0.45], q => { q.cyl(0.165, 0.185, 0.045, 16, 'vang', { r: [Math.PI / 2, 0, 0], line: 0.8 }); q.cyl(0.12, 0.13, 0.035, 14, 'sonSam', { p: [0, 0, 0.035], r: [Math.PI / 2, 0, 0], line: 0.4 }); q.sphere(0.065, 9, 5, 'vang', { p: [0, 0, 0.07], s: [1, 1, 0.7], line: 0.4 }) }, [-0.1, s * 0.34, 0])
      stroke(g, CHEST_H, [[0.68, 0.07 * s], [0.82, 0.09 * s], [0.94, 0.13 * s]], 0.085, 'vang', { seg: 4, lift: 0.06, line: 0.6 })
    }
    // ermine round the neck
    for (const [n, r, y, L, w] of [[22, 0.35, 1.03, 0.29, 0.1], [18, 0.26, 1.13, 0.25, 0.1]] as const)
      fur(g, n, t => { const a = t * TAU, x = Math.sin(a), z = Math.cos(a), k = r * (1 + 0.35 * x * x); return { p: [x * k * 0.85, y + 0.05 - 0.05 * x * x, z * r * 0.8 - 0.02], d: [x * L, -0.42 * L, z * L * 0.9], w } }, i => (i % 5 === 2 ? 'muc' : 'bot'))
    g.torus(0.245, 0.04, 16, 5, 'vang', { p: [0, 1.2, 0.02], r: [Math.PI / 2 + 0.15, 0, 0], s: [1.08, 1, 1], flat: false, line: 0.6 })
  },
  head(g) {
    face(g, { hair: 'toc', stern: 0.55 })
    // clipped beard on the chin, thin moustache; under the helmet the hair is parted into looped braids
    whiskers(g, 'toc', 0.23, 0.04, 0.034); beard(g, 'toc', 3, 0.3, 0.06, 0.12)
    const crown = pillar([[0.42, -0.03, 0.44, 0.33, 0.42], [0.56, -0.01, 0.435, 0.4, 0.42], [0.7, 0, 0.35, 0.34, 0.35], [0.88, 0, 0.05, 0.05]])
    skin(g, crown, 4, 14, 'toc', { hole: (u, v) => u < 0.42 && Math.min(v, 1 - v) < 0.17, line: 0.6 })
    for (const s of [1, -1]) {
      g.tube([[s * 0.4, 0.42, -0.08], [s * 0.5, 0.2, -0.06], [s * 0.47, 0.0, 0.0], [s * 0.4, 0.1, 0.06]], 0.055, 'toc', { seg: 10, rad: 6, line: 0.4 })
      g.sphere(0.05, 6, 5, 'vang', { p: [s * 0.4, 0.13, 0.06], line: 0.4 })
    }
    g.sphere(0.11, 8, 6, 'toc', { p: [0, 0.9, -0.06], line: 0.5 }); g.torus(0.075, 0.024, 10, 4, 'vang', { p: [0, 0.84, -0.05], r: [Math.PI / 2, 0, 0], line: 0.4 })
  },
  helm(g) {
    g.lathe([[0.46, 0.5], [0.485, 0.54], [0.475, 0.7], [0.41, 0.88], [0.27, 1.02], [0.12, 1.1], [0.07, 1.18]], 18, 'muc', { s: [1, 1, 0.98] })
    // a crown of gold flames stands on the brow band
    hoop(g, 0.56, 0.485, 0.13, 'vang', { s: [1, 1, 0.98] }, 20)
    for (let i = 0; i < 11; i++) {
      const a = ((i - 5) / 5) * 1.95, x = Math.sin(a), z = Math.cos(a), k = 1 - 0.09 * Math.abs(i - 5)
      blade(g, [[x * 0.5, 0.58, z * 0.49], [x * 0.53, 0.58 + 0.17 * k, z * 0.52], [x * 0.5, 0.58 + 0.36 * k, z * 0.49]], lock(0.085, 0.35, 0.7), 0.025, [z, 0, -x], 'vang', { seg: 4, line: 0.5 })
    }
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU, x = Math.sin(a), z = Math.cos(a); blade(g, [[x * 0.485, 0.66, z * 0.475], [x * 0.43, 0.86, z * 0.42], [x * 0.28, 1.03, z * 0.27], [x * 0.09, 1.15, z * 0.09]], t => 0.03 * (1 - 0.5 * t), 0.02, [z, 0, -x], 'vang', { seg: 4, line: 0.4 }) }
    g.sphere(0.07, 8, 5, 'son', { p: [0, 0.68, 0.5], s: [1, 1.2, 0.6], line: 0.4 })
    // white horsetail from a gilded socket
    g.lathe([[0.11, 1.12], [0.14, 1.16], [0.07, 1.24], [0.055, 1.36], [0.1, 1.42], [0.06, 1.5], [0.001, 1.62]], 10, 'vang', { line: 0.7 })
    hair(g, [0, 1.42, 0], [0, -0.52, -0.5], 0.17, 12, 0.085, i => (i % 4 === 1 ? 'vai' : 'bot'), 0.07)
    const flap = pillar([[-0.08, -0.03, 0.57, 0.52, 0.55], [0.26, -0.02, 0.495, 0.45, 0.48], [0.56, 0, 0.47, 0.44, 0.45]])
    skin(g, flap, 3, 12, 'sonSam', { v0: 0.18, v1: 0.82, line: 0.5 })
    plates(g, flap, { top: 1, low: 0.02, v0: 0.18, v1: 0.82, rows: 6, cols: 17, c: court, lift: 0.035 })
  },
  thigh(g) { skin(g, bone(FH.thigh, [0.26, 0.27, 0.23, 0.2]), 3, 10, 'tham', { cap0: 0.14, cap1: 0.1, capSeg: 1 }) },
  shin(g) {
    const s = bone(FH.shin, [0.19, 0.21, 0.18, 0.16])
    skin(g, s, 4, 10, 'muc', { cap0: 0.1, capSeg: 1 })
    plates(g, s, { top: 0.05, low: 0.94, v0: -0.27, v1: 0.27, rows: 5, cols: 5, c: court, lift: 0.035 })
    g.sphere(0.155, 9, 6, 'vang', { p: [0, 0.0, 0.14], s: [1, 1.1, 0.6], line: 0.6 })
  },
  foot(g) { boot(g, FH.sole, 'muc', 'vang') },
  upper(g, s) {
    skin(g, bone(FH.upper, [0.215, 0.215, 0.185, 0.165]), 3, 10, 'tham', { cap0: 0.14, cap1: 0.08, capSeg: 1 })
    const w = shell(0.33, 0.33, 0.46), v = 0.25 * s
    skin(g, w, 4, 12, 'sonSam', { v0: v - 0.41, v1: v + 0.41, line: 0.5 })
    plates(g, w, { top: 0.24, low: 0.98, v0: v - 0.41, v1: v + 0.41, rows: 5, cols: 14, c: i => (i === 4 || i === 1 ? 'vang' : 'muc') })
    // a gilded beast's brow over the joint
    g.sphere(0.21, 11, 6, 'vang', { p: [s * 0.03, 0.13, 0], s: [1.2, 0.62, 1.15], line: 0.7 })
    for (const e of [1, -1]) { blade(g, [[s * 0.14, 0.2, e * 0.12], [s * 0.26, 0.32, e * 0.17], [s * 0.3, 0.44, e * 0.12]], lock(0.055, 0.2, 0.8), 0.035, [0, 0, 1], 'vang', { seg: 4, line: 0.4 }); g.sphere(0.034, 6, 4, 'son', { p: [s * 0.24, 0.17, e * 0.09], line: 0.3 }) }
  },
  fore(g, s) {
    const L = FH.fore, w = L - 0.17
    skin(g, bone(w, [0.165, 0.175, 0.15, 0.125]), 4, 10, 'tham', { cap0: 0.1, capSeg: 1, line: 0.8 })
    skin(g, bone(w, [0.18, 0.195, 0.17, 0.15]), 3, 10, 'muc', { u0: 0.32, u1: 0.98, line: 0.8 })
    for (const y of [0.17, 0.33, w - 0.03]) hoop(g, -y, y < 0.3 ? 0.195 : y < 0.4 ? 0.182 : 0.153, 0.05, 'vang', { line: 0.6 }, 10)
    fist(g, L, s, 'dai')
  },
  flaps: coat(0.92, 0.42, 0.66, (g, s, front) => {
    skin(g, s, 6, 6, u => (u > 0.9 ? 'vang' : u > 0.82 ? 'son' : 'tham'), { line: 0.6 })
    const over: Surf = (u, v) => { const p = s(u * 0.8, v), k = 1 + 0.04 / Math.hypot(p[0], p[2]); return [p[0] * k, p[1], p[2] * k] }
    skin(g, over, 2, 5, 'sonSam', { line: 0.4 })
    plates(g, over, { top: 0, low: 0.98, v0: 0.02, v1: 0.98, rows: 6, cols: front ? 8 : 9, c: court })
  }),
  // a prince's glaive: the shaft along +y, the edge toward +z
  tool(g) {
    blade(g, [[0, -1.55, 0], [0, 0, 0], [0, 1.62, 0]], 0.05, 0.05, FRONT, 'son', { seg: 6 })
    g.lathe([[0.001, -1.8], [0.05, -1.68], [0.07, -1.55], [0.055, -1.48]], 9, 'vang', { line: 0.7 })
    for (const y of [-1.0, -0.42, 0.42, 1.0]) hoop(g, y, 0.06, 0.08, 'vang', { line: 0.5 }, 9)
    g.lathe([[0.055, 1.42], [0.12, 1.48], [0.09, 1.58], [0.13, 1.66], [0.06, 1.74]], 11, 'vang', { line: 0.7 })
    const wide = (t: number) => key(t, [[0, 0.09], [0.3, 0.14], [0.62, 0.2], [0.84, 0.15], [1, 0.005]]), spine: V3[] = [[0, 1.7, 0], [0, 2.1, -0.03], [0, 2.5, 0.02], [0, 2.78, 0.14], [0, 2.98, 0.3]]
    blade(g, spine, wide, t => 0.036 * (1 - t * 0.55), FRONT, 'thep', { seg: 12 })
    blade(g, spine.map(([x, y, z], i) => [x, y, z + [0.075, 0.12, 0.165, 0.11, 0.0][i]] as V3), t => 0.034 * (1 - t) + 0.004, 0.012, FRONT, 'trang', { seg: 12, line: 0.2 })
    // gold cloud on the back of the blade, a hook behind it
    blade(g, [[0, 1.72, -0.05], [0, 1.98, -0.13], [0, 2.14, -0.3], [0, 2.32, -0.33]], lock(0.075, 0.3, 0.8), 0.035, [0, 0.3, 1], 'vang', { seg: 6, line: 0.5 })
    blade(g, [[0, 1.74, 0.02], [0, 2.1, -0.01], [0, 2.42, 0.03]], 0.03, 0.044, FRONT, 'vang', { seg: 5, line: 0.3 })
    hair(g, [0, 1.46, 0], [0, -0.5, -0.05], 0.12, 9, 0.055, i => (i % 3 ? 'son' : 'sonSam'), 0.07)
  },
  cape: { len: 1.75, top: 0.62, low: 0.95, rim: 0.14, rows: [[1, 'tham']], edge: 'bot', lining: 'son' },
}

// ---------------------------------------------------------------- the black horse

/** Middle of the barrel over the ground, and the saddle over the middle. */
const BACK = 1.78, SEAT: V3 = [0, 0.56, -0.14]
const HORSE = { up: 0.86, low: 0.9 } as const
const BARREL = loft([
  { p: [0, 0.08, -1.32], w: 0.26, h: 0.28, d: 0.36 }, { p: [0, 0.08, -0.92], w: 0.57, h: 0.52, d: 0.54 }, { p: [0, 0.03, -0.44], w: 0.62, h: 0.5, d: 0.58 }, { p: [0, 0, 0.04], w: 0.6, h: 0.44, d: 0.6 },
  { p: [0, 0.02, 0.5], w: 0.6, h: 0.5, d: 0.62 }, { p: [0, 0.1, 0.92], w: 0.55, h: 0.6, d: 0.62 }, { p: [0, 0.16, 1.28], w: 0.32, h: 0.4, d: 0.44 },
])
/** Neck from its own joint in the chest; v = 0 is the crest. */
const NECK = loft([
  { p: [0, -0.12, -0.12], w: 0.36, h: 0.4, d: 0.5 }, { p: [0, 0.38, 0.24], w: 0.3, h: 0.36, d: 0.42 }, { p: [0, 0.82, 0.5], w: 0.24, h: 0.29, d: 0.31 }, { p: [0, 1.12, 0.68], w: 0.2, h: 0.22, d: 0.23 },
], [0, 0.45, -1])
const FACE = loft([
  { p: [0, 0.08, -0.18], w: 0.2, h: 0.19, d: 0.24, e: 2.6 }, { p: [0, 0.03, 0.14], w: 0.27, h: 0.23, d: 0.26, e: 2.8 }, { p: [0, -0.13, 0.52], w: 0.2, h: 0.18, d: 0.16, e: 2.8 }, { p: [0, -0.26, 0.86], w: 0.17, h: 0.15, d: 0.12, e: 2.8 }, { p: [0, -0.31, 1.0], w: 0.15, h: 0.12, d: 0.1, e: 2.6 },
], [0, 1, 0.4])
/** The housing hangs round the horse like a bell; u runs down. */
const BELL: Surf = (u, v) => {
  const a = v * TAU, sx = Math.sin(a), cz = Math.cos(a), p = 2 / 2.7, k = along([[0.7], [0.98], [1.08], [1.2]], u)[0]
  return [Math.sign(sx) * Math.abs(sx) ** p * 0.68 * k, lerp(0.5, -0.56 - 0.2 * cz * cz, u) + (cz > 0 ? 0.12 * cz * (1 - u) : 0) + 0.02 * Math.sin(a * 14) * u, Math.sign(cz) * Math.abs(cz) ** p * lerp(1.18, 1.52, along([[0.3], [0.86], [0.96], [1]], u)[0]) - 0.02]
}

const horseDraw = {
  barrel(g: Geo) {
    skin(g, BARREL, 8, 14, 'toc', { cap0: 0.14, cap1: 0.12, capSeg: 1 })
    skin(g, BELL, 5, 40, u => (u > 0.93 ? 'vang' : u > 0.82 ? 'son' : 'sonSam'), { line: 0.4 })
    plates(g, BELL, { top: 0.02, low: 0.84, rows: 7, cols: 46, c: i => (i === 6 || i === 2 ? 'vang' : i % 2 ? 'sat' : 'muc'), lift: 0.05 })
    // round bosses on shoulder and haunch
    for (const v of [0.085, 0.915, 0.4, 0.6]) spot(g, BELL, [0.5, v], 0.24, 'vang', { seg: 14, lift: 0.09, from: 0.66, line: 0.6 }), spot(g, BELL, [0.5, v], 0.15, 'son', { seg: 12, lift: 0.085, line: 0.4 })
    // tassels at the breast
    for (const v of [0, 0.045, 0.955]) { const p = BELL(0.62, v); hair(g, add(p, [0, 0, 0.09]), [0, -0.42, 0.05], 0.07, 6, 0.05, i => (i % 2 ? 'bot' : 'vai'), 0.05); g.sphere(0.07, 7, 5, 'vang', { p: add(p, [0, 0.02, 0.1]), line: 0.5 }) }
    // saddle: cloth, seat, high gilded bows before and behind
    const cloth = (c: PalName, k: number, lift: number) => band(g, BARREL, [[0.47 - 0.17 * k, -0.2 * k], [0.47 - 0.17 * k, 0], [0.47 - 0.17 * k, 0.2 * k]], [[0.47 + 0.17 * k, -0.2 * k], [0.47 + 0.17 * k, 0], [0.47 + 0.17 * k, 0.2 * k]], c, { seg: 8, across: 3, lift, line: 0.7 })
    cloth('vang', 1, 0.08); cloth('son', 0.88, 0.1)
    g.sphere(0.36, 12, 6, 'dai', { p: [0, 0.46, -0.13], s: [0.95, 0.34, 1.05] })
    for (const [z, h, r] of [[0.3, 0.3, 0.28], [-0.58, 0.34, -0.3]] as const) { const arc: V3[] = [[-0.34, 0.36, z], [-0.27, 0.5 + h * 0.5, z + r * 0.12], [0, 0.48 + h, z + r * 0.2], [0.27, 0.5 + h * 0.5, z + r * 0.12], [0.34, 0.36, z]]; blade(g, arc, 0.05, 0.075, FRONT, 'vang', { seg: 10, line: 0.7 }) }
    // sockets of the standards
    for (const s of [1, -1]) g.cyl(0.075, 0.085, 0.4, 9, 'vang', { p: [s * 0.4, 0.3, -0.86], line: 0.7 })
  },
  neck(g: Geo) {
    skin(g, NECK, 5, 12, 'toc', { cap0: 0.12, capSeg: 1 })
    skin(g, (u, v) => { const p = NECK(u, v), n = normalAt(NECK, u, v); return add(p, n, 0.02) }, 4, 9, 'sonSam', { u0: 0.12, u1: 0.96, v0: -0.31, v1: 0.31, line: 0.4 })
    plates(g, NECK, { top: 0.98, low: 0.06, v0: -0.31, v1: 0.31, rows: 7, cols: 11, c: i => (i % 3 === 1 ? 'vang' : i % 2 ? 'sat' : 'muc'), lift: 0.06 })
    // mane between the plates, blown over to the left
    for (let i = 0; i < 9; i++) {
      const u = 0.97 - i * 0.1, p = NECK(u, 0), n = normalAt(NECK, u, 0), k = 1 - 0.05 * i
      blade(g, [add(p, n, 0.03), [p[0] + 0.08, p[1] + 0.2 * k, p[2] - 0.12], [p[0] + 0.26, p[1] + 0.14 * k, p[2] - 0.26], [p[0] + 0.36, p[1] - 0.16, p[2] - 0.26]], lock(0.12, 0.35, 0.7), 0.05, [0.3, 0.6, 0.7], 'toc', { seg: 5, line: 0.4, anim: (x, y) => { const q = clamp((x - 0.05) * 3); return [0.05 * q, 0.03 * q, 0.03 * q, y * 2.5] } })
    }
  },
  face(g: Geo) {
    skin(g, FACE, 7, 12, 'toc', { cap0: 0.07, cap1: 0.05, capSeg: 1, line: 0.8 })
    // mask of steel and gold down to the nostrils, with a disc on the brow
    const over: Surf = (u, v) => add(FACE(u, v), normalAt(FACE, u, v), 0.035)
    skin(g, over, 6, 8, (u, v) => (Math.abs(v) > 0.17 || u > 0.78 ? 'vang' : 'sat'), { u0: 0.08, u1: 0.84, v0: -0.23, v1: 0.23, hole: (u, v) => u > 0.2 && u < 0.36 && Math.abs(Math.abs(v) - 0.17) < 0.05, line: 0.7 })
    stroke(g, over, [[0.12, 0], [0.45, 0], [0.8, 0]], t => 0.05 + 0.05 * Math.sin(t * Math.PI), 'vang', { seg: 6, lift: 0.02, line: 0.5 })
    g.cyl(0.1, 0.12, 0.05, 12, 'vang', { p: [0, 0.245, 0.2], r: [0.45, 0, 0], line: 0.6 }); g.sphere(0.06, 8, 5, 'son', { p: [0, 0.3, 0.22], line: 0.4 })
    for (const s of [1, -1]) {
      g.sphere(0.06, 8, 5, 'muc', { p: [s * 0.245, 0.09, 0.17], s: [0.6, 1, 1.2], line: 0.4 }); g.sphere(0.022, 5, 4, 'trang', { p: [s * 0.275, 0.11, 0.19], line: 0 })
      blade(g, [[s * 0.13, 0.2, -0.1], [s * 0.18, 0.42, -0.12], [s * 0.14, 0.58, -0.04]], lock(0.075, 0.35, 0.8), 0.04, [1, 0, 0.5], 'toc', { seg: 4, line: 0.5 })
      g.sphere(0.045, 6, 4, 'muc', { p: [s * 0.1, -0.2, 0.98], line: 0.3 })
      // bridle and bit
      stroke(g, FACE, [[0.62, 0.16 * s], [0.6, 0.32 * s], [0.6, 0.49 * s]], 0.05, 'son', { seg: 5, lift: 0.02, line: 0.4 }); g.torus(0.065, 0.02, 9, 4, 'vang', { p: [s * 0.21, -0.22, 0.58], r: [0, Math.PI / 2, 0], line: 0.4 })
      stroke(g, FACE, [[0.62, 0.3 * s], [0.35, 0.33 * s], [0.12, 0.27 * s]], 0.045, 'son', { seg: 5, lift: 0.02, line: 0.4 })
    }
    // white plume between the ears
    g.lathe([[0.05, 0.2], [0.075, 0.26], [0.035, 0.33]], 8, 'vang', { p: [0, 0.02, -0.03], line: 0.6 })
    hair(g, [0, 0.34, -0.03], [0, 0.34, -0.3], 0.1, 8, 0.07, i => (i % 4 === 1 ? 'son' : 'bot'), 0.05)
  },
  tail(g: Geo) {
    hoop(g, -0.12, 0.1, 0.12, 'vang', { r: [0.5, 0, 0], p: [0, 0, -0.03], line: 0.6 }, 9)
    hair(g, [0, 0, 0], [0, -1.25, -0.42], 0.17, 11, 0.13, 'toc', 0.12)
  },
  upper(g: Geo, hind: boolean) {
    const L = HORSE.up, r = hind ? [0.3, 0.29, 0.2, 0.14] : [0.24, 0.22, 0.16, 0.13]
    skin(g, bone(L, r as [number, number, number, number]), 4, 9, 'toc', { cap0: 0.16, cap1: 0.1, capSeg: 1 })
  },
  lower(g: Geo) {
    const L = HORSE.low - 0.2
    skin(g, bone(L, [0.135, 0.125, 0.095, 0.105]), 3, 9, 'toc', { cap0: 0.1, capSeg: 1 })
    skin(g, bone(L, [0.155, 0.145, 0.115, 0.125]), 3, 5, 'sat', { u0: 0.12, u1: 0.82, v0: -0.25, v1: 0.25, line: 0.7 })
    for (const u of [0.14, 0.8]) hoop(g, -L * u, u < 0.5 ? 0.145 : 0.115, 0.05, 'vang', { line: 0.5 }, 9)
    g.lathe([[0.105, 0], [0.125, -0.03], [0.17, -0.19], [0.001, -0.2]], 10, 'sat', { p: [0, -L, 0.01], line: 0.8 })
    fur(g, 9, t => { const a = t * TAU; return { p: [Math.sin(a) * 0.09, -L + 0.07, Math.cos(a) * 0.09], d: [Math.sin(a) * 0.09, -0.15, Math.cos(a) * 0.09 - 0.03], w: 0.05 } }, 'toc')
  },
  /** A pole with a gilded trident and nine white tails, planted at its foot. */
  standard(g: Geo) {
    const H = 3.1
    blade(g, [[0, 0, 0], [0, H * 0.5, 0], [0, H, 0]], 0.04, 0.04, FRONT, 'son', { seg: 4 })
    for (const y of [0.9, 1.7]) hoop(g, y, 0.05, 0.07, 'vang', { line: 0.4 }, 8)
    g.cyl(0.3, 0.3, 0.05, 16, 'vang', { p: [0, H - 0.05, 0], line: 0.7 }); g.sphere(0.13, 9, 6, 'vang', { p: [0, H + 0.09, 0], s: [1, 0.8, 1], line: 0.5 })
    blade(g, [[0, H + 0.1, 0], [0, H + 0.42, 0], [0, H + 0.74, 0]], lock(0.075, 0.45, 0.4), 0.03, [1, 0, 0], 'vang', { seg: 5, line: 0.5 })
    for (const s of [1, -1]) blade(g, [[s * 0.03, H + 0.14, 0], [s * 0.2, H + 0.24, 0], [s * 0.21, H + 0.42, 0], [s * 0.15, H + 0.58, 0]], lock(0.055, 0.3, 0.7), 0.026, [1, 0, 0], 'vang', { seg: 6, line: 0.5 })
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU, x = Math.sin(a) * 0.27, z = Math.cos(a) * 0.27
      hair(g, [x, H - 0.04, z], [x * 0.35, -1.0 - 0.14 * (i % 3), z * 0.35], 0.06, 3, 0.085, i % 4 === 2 ? 'vai' : 'bot', 0.1)
    }
  },
}

/** Where each foot is in the stride, walking and at a gallop: left fore, right fore, left hind, right hind. */
const GAIT = [[0.25, 0.5], [0.75, 0.62], [0, 0], [0.5, 0.1]] as const

class Steed {
  /** carries the man too */
  readonly root = new THREE.Group()
  readonly barrel: THREE.Mesh
  private neck: THREE.Mesh
  private face: THREE.Mesh
  private tail: THREE.Mesh
  private poles: THREE.Mesh[]
  private legs: { s: number; hind: boolean; a: THREE.Mesh; b: THREE.Mesh }[] = []

  constructor(hide: Hide) {
    const make = (f: Draw, to: THREE.Object3D, p?: V3) => { const g = new Geo(); f(g); const m = hide.mesh(g, to, p); m.rotation.order = 'YXZ'; return m }
    this.barrel = make(horseDraw.barrel, this.root)
    this.neck = make(horseDraw.neck, this.barrel, [0, 0.26, 0.94]); this.face = make(horseDraw.face, this.neck, [0, 1.1, 0.68]); this.tail = make(horseDraw.tail, this.barrel, [0, 0.3, -1.36])
    this.poles = [1, -1].map(s => make(horseDraw.standard, this.barrel, [s * 0.4, 0.36, -0.86]))
    for (const [s, hind] of [[1, false], [-1, false], [1, true], [-1, true]] as const) this.legs.push({ s, hind, a: make(g => horseDraw.upper(g, hind), this.root), b: make(horseDraw.lower, this.root) })
  }

  /** The horse by its speed: how it bobs, for the rider too. */
  travel(g: Joints, gait: number, pace: number, t: number) {
    const go = smooth(0.15, 1.1, pace), run = smooth(4, 9, pace), a = gait * TAU
    g.qy = go * lerp(0.035 * Math.cos(a * 2 + 0.6), 0.2 * Math.sin(a + 1.9), run); g.qz = 0
    g.qp = go * lerp(0.018 * Math.sin(a * 2), 0.13 * Math.sin(a + 0.4), run); g.qr = go * (1 - run) * 0.03 * Math.sin(a)
    g.qn = go * lerp(0.07 * Math.sin(a * 2 + 0.9), 0.4 + 0.12 * Math.sin(a + 2.6), run) + (1 - go) * 0.04 * Math.sin(t * 0.9)
    // standing it nods, looks aside, and now and then shakes its head
    const n = t * 0.17, hold = (1 - go) * smooth(0.1, 0.18, n % 1) * (1 - smooth(0.55, 0.7, n % 1)), odd = Math.floor(n) % 3
    g.qh = lerp(0.05, -0.16, run * go) - 0.4 * (g.qn - 0.4 * run * go) + (odd === 1 ? hold * 0.35 : 0); g.qw = odd === 0 ? hold * 0.3 : odd === 2 ? -hold * 0.24 : 0
    g.qt = 0; g.qf = odd === 2 ? hold * 0.18 : 0; g.qg = odd === 2 ? hold * 0.34 * Math.abs(Math.sin(t * 5)) : 0
  }

  place(p: Joints, gait: number, pace: number, clock: number, sway: number) {
    const go = smooth(0.15, 1.1, pace) * p.run, run = smooth(4, 9, pace), duty = lerp(0.66, 0.3, run), half = strideH(pace) * duty * 0.5 * go, { barrel } = this
    this.root.rotation.y = p.spin
    // it rears about its haunches, not about its middle
    const up = Math.max(0, -p.qp), hz = -0.92, hy = -0.12, c = Math.cos(p.qp), s = Math.sin(p.qp), k = smooth(0.12, 0.5, up)
    barrel.position.set(0, BACK + p.qy + k * (hy - (hy * c - hz * s)), p.qz + k * (hz - (hy * s + hz * c)) - up * 0.12)
    barrel.rotation.set(p.qp, 0, p.qr); barrel.updateMatrix()
    this.neck.rotation.set(p.qn + up * 0.25, p.qw * 0.6, 0); this.face.rotation.set(0.42 + p.qh + up * 0.3, p.qw * 0.7, 0)
    this.tail.rotation.set(-0.25 - run * go * 0.75 - up * 0.5, Math.sin(clock * 0.5) * 0.12, Math.sin(clock * 0.37) * 0.1)
    for (let i = 0; i < 2; i++) this.poles[i].rotation.set(-0.14 - p.qp * 0.35 - run * go * 0.12 + Math.sin(clock * 0.8 + i) * 0.012 * (1 + pace), 0, (i ? 1 : -1) * (0.13 + 0.02 * Math.sin(clock * 0.6 + i * 2)) + sway * 0.05)
    this.legs.forEach((L, i) => {
      A.set(L.s * (L.hind ? 0.34 : 0.32), L.hind ? -0.16 : -0.24, L.hind ? -0.9 : 0.84).applyMatrix4(barrel.matrix)
      const f = frac(gait + lerp(GAIT[i][0], GAIT[i][1], run)), down = f < duty, q = down ? f / duty : (f - duty) / (1 - duty), air = down ? 0 : Math.sin(q * Math.PI)
      const w = down ? 1 - 2 * q : -1 + 2 * smooth(0, 1, q)
      B.set(L.s * lerp(0.36, 0.28, go), 0.04 + air * lerp(0.3, 0.62, run) * go, (L.hind ? -0.94 : 0.92) + w * half + (L.hind ? 0.1 : 0.16) * air * go)
      if (i === 1) { B.z += p.qf; B.y += p.qg }
      if (!L.hind && p.qt > 0) {
        // paws at the air
        const b = Math.sin(clock * 3.1 + i * 2.2)
        D.set(L.s * 0.3, -0.86 + b * 0.16, 1.36 + b * 0.14).applyMatrix4(barrel.matrix); B.lerp(D, p.qt)
      }
      C.set(L.s * 0.12, 0, L.hind ? -1 : 1)
      const k = elbow(A, B, HORSE.up, HORSE.low, C, E)
      L.a.position.copy(A); aim(L.a, D.subVectors(A, E), FWD); L.b.position.copy(E); aim(L.b, D.subVectors(E, B), FWD)
      L.a.scale.y = L.b.scale.y = clamp(k, 1, 1.1)
    })
  }
}
const strideH = (v: number) => clamp(1.9 + v * 0.42, 2.2, 7)

// ---------------------------------------------------------------- how each of them moves

interface Way {
  /** the figure as a whole against the measures of its drawing; height of the crown */
  size: number; height: number
  dress: Dress
  horse?: boolean
  wide: number; lead: number
  /** how he carries his weapon: walking, standing at ease; the arms swing by themselves on top */
  walk: P; rest: P
  /** two ordinary blows that lead into each other; the first drawing is the last one again */
  blows: [Film, Film]
  acts: Record<string, Film>
  fall: Film
}
/** seconds a charge takes him from one end of its line to the other (sim/army.ts) */
const RUSH = 0.32
const T = BOSS_ACT.toaDo, O = BOSS_ACT.oMaNhi, H = BOSS_ACT.thoatHoan

function toaDo(): Way {
  const stance: P = { lx: 0.4, ly: 0, lz: 0.3, lp: 0, lw: 0.2, rx: -0.42, ry: 0, rz: -0.32, rp: 0, rw: -0.7, knee: 0.45, hx: 0, hz: 0, hp: 0, hr: 0, both: 1, lo: -0.36, eb: 0.9, gs: 0 }
  // over the right shoulder; in both hands on its point; raised for the next blow; low on the left
  const walk: P = { bx: -0.56, by: 0.62, bz: 0.46, wa: 0.12, we: 2.28, wr: 0, both: 0, lo: -0.3, ax: 0.78, ay: 0.02, az: 0.16, eb: 0.75 }
  const rest: P = { gs: 1, bx: 0, by: 1.98, bz: 0.72, wa: 0, we: -1.53, wr: 0, both: 1, lo: -0.3, eb: 1.3 }
  const high: P = { ...stance, hy: 1.27, tp: 0.02, tw: -0.5, tr: 0, np: 0.1, nw: 0, bx: -0.42, by: 1.16, bz: 0.4, wa: -0.35, we: 2.15, wr: 0.35 }
  const left: P = { ...stance, hy: 1.2, tp: 0.12, tw: 0.62, tr: 0, np: 0.08, nw: 0, bx: 0.28, by: 0.72, bz: 0.56, wa: 1.75, we: 0.75, wr: -1.45 }
  return {
    size: 1.2, height: 3.7, dress: toaDoDress, wide: 0.36, lead: 0.1, walk, rest,
    blows: [
      new Film(high, [
        [0, high], [0.11, { tw: 0.35, tp: 0.3, hy: 1.14, hz: 0.18, bx: -0.02, by: 0.5, bz: 0.86, wa: 0.35, we: -0.1, wr: 0.7, lz: 0.62 }, 'in'],
        [0.24, { tw: 0.72, tp: 0.34, bx: 0.3, by: 0.3, bz: 0.6, wa: 1.15, we: -0.5, wr: 0.9 }, 'out'], [0.6, { hy: 1.18 }], [1.15, left], [1.9, { by: 0.76 }],
      ]),
      new Film(left, [
        [0, left], [0.11, { tw: -0.1, tp: 0.22, hy: 1.15, hz: 0.16, bx: -0.05, by: 0.58, bz: 0.88, wa: 0.05, we: 0.02, wr: -1.5, lz: 0.6 }, 'in'],
        [0.25, { tw: -0.75, bx: -0.5, by: 0.6, bz: 0.62, wa: -1.2, we: 0.1 }, 'out'], [0.6, { hy: 1.2 }], [1.15, high], [1.9, { by: 1.12 }],
      ]),
    ],
    acts: {
      // coil, then once round with the blade at arm's length
      quay: new Film(stance, [
        [0, { ...stance, hy: 1.26, tw: -0.3, tp: 0.1, bx: -0.35, by: 0.7, bz: 0.55, wa: -1, we: 0.3, wr: 1.5, spin: 0 }],
        [T.quay.hit * 0.62, { hy: 0.98, tw: -1.0, tp: 0.26, np: 0.05, nw: 0.45, bx: -0.5, by: 0.6, bz: 0.35, wa: -1.75, we: 0.34, spin: -0.62, lx: 0.5, lz: 0.42, rx: -0.5, rz: -0.36, knee: 0.7 }],
        [T.quay.hit * 0.74, { hy: 0.94 }],
        [T.quay.hit, { hy: 1.12, tw: 0.15, tp: 0.12, nw: 0, bx: -0.12, by: 0.66, bz: 0.92, wa: 0.1, we: 0.02, spin: 2.6 }, 'in'],
        [T.quay.hit + 0.24, { spin: TAU, tw: 0.75, bx: 0.3, wa: 1.0, hy: 1.06 }, 'out'], [T.quay.dur - 0.22, { hy: 1.14, bx: 0.3, by: 0.55, we: -0.25 }], [T.quay.dur, { ...left, spin: TAU }],
      ]),
      // blade drawn back at the hip with the point ahead, one hand feeling forward; then he is there
      lao: new Film(stance, [
        [0, { ...stance, hy: 1.25, tw: -0.3, bx: -0.4, by: 0.6, bz: 0.4, wa: 0.1, we: 0.3, wr: 0, run: 0 }],
        [T.lao.hit * 0.6, { hy: 0.96, hz: -0.26, tw: -0.95, tp: 0.4, np: -0.02, nw: 0.1, bx: -0.52, by: 0.42, bz: -0.12, wa: 0.98, we: 0.08, wr: -0.2, both: 0, ax: 0.42, ay: 0.78, az: 1.05, lz: 0.62, rz: -0.66, rp: 0.3, knee: 0.55, eb: 0.7 }],
        [T.lao.hit * 0.86, { hy: 0.9, hz: -0.34, bz: -0.2 }],
        [T.lao.hit, { hy: 1.08, hz: 0.3, tw: 0.35, tp: 0.62, np: -0.35, nw: 0, bx: -0.12, by: 0.98, bz: 0.92, wa: -0.3, we: 0.66, both: 0.9, ax: 0.2, ay: 0.6, az: 0.8, lz: 0.85, rz: -0.75, rp: 0.7, run: 0.6 }, 'in'],
        [T.lao.hit + 0.08, { hz: 0, run: 1, hy: 1.16 }], [T.lao.hit + RUSH, { bz: 0.9 }],
        [T.lao.hit + RUSH + 0.14, { run: 0, hy: 0.98, hz: -0.1, tp: 0.12, np: -0.02, by: 0.8, bz: 0.96, we: 0.16, tw: 0.4, lz: 0.86, lp: -0.2, rz: -0.52, rp: 0.3 }, 'out'], [T.lao.dur - 0.26, { hy: 1.02, lp: 0 }], [T.lao.dur, { ...high, run: 0 }],
      ]),
      // he draws breath over the blade, then gives his men their voice back
      thet: new Film(stance, [
        [0, { ...stance, hy: 1.27, tp: 0.05, tw: 0, bx: -0.2, by: 0.7, bz: 0.6, wa: 0, we: 1.3, wr: 0, both: 1 }],
        [T.thet.hit * 0.62, { hy: 1.12, tp: 0.5, np: 0.55, bx: -0.12, by: 0.56, bz: 0.6, we: 1.5, eb: 1.3 }], [T.thet.hit * 0.8, { hy: 1.08, tp: 0.54 }],
        [T.thet.hit, { hy: 1.34, tp: -0.28, np: -0.5, both: 0, bx: -0.72, by: 1.62, bz: 0.28, wa: 0.25, we: 1.45, ax: 1.12, ay: 1.04, az: 0.34, eb: 0.6, roar: 1 }, 'in'],
        [T.thet.hit + 0.18, { tp: -0.32, by: 1.72 }, 'out'], [T.thet.dur - 0.55, { np: -0.42, roar: 0.9 }], [T.thet.dur - 0.25, { roar: 0, np: 0 }], [T.thet.dur, high],
      ]),
    },
    // the sabre goes into the ground, he sinks behind it, and lies down on his side
    fall: new Film(stance, [
      [0, { ...stance, hy: 1.26, tp: -0.22, np: -0.2, bx: -0.3, by: 0.7, bz: 0.62, wa: 0.2, we: 1.2, lay: 0, lr: 0, ry0: 0 }],
      [0.12, { hy: 1.12, hz: -0.2, tp: 0.35, np: 0.35, gs: 0, by: 0.6, we: 0.4 }],
      [0.26, { gs: 1, bx: 0, by: 1.72, bz: 0.95, wa: 0, we: -1.42, both: 1, lo: -0.28, hy: 1.0, hz: 0, tp: 0.5, np: 0.5, tw: 0, eb: 1.0 }],
      [0.44, { hy: 0.78, hz: 0.08, tp: 0.42, np: 0.62, lx: 0.36, lz: 0.62, rx: -0.32, rz: -0.72, rp: 1.35, ry: 0.02, knee: 0.4 }],
      [0.6, { hy: 0.72, tp: 0.52, np: 0.86 }],
      [0.74, { hy: 0.6, hz: 0.02, tp: 0.66, np: 0.9, lx: 0.34, lz: -0.5, lp: 1.3, both: 0.2, ax: 0.5, ay: 0.6, az: 0.4, lr: 0.1 }],
      [0.9, { gs: 0, hy: 0.62, tp: 0.35, np: 0.5, tw: -0.2, lr: 1.42, ry0: 0.3, bx: -0.5, by: 0.5, bz: 0.8, wa: 0.4, we: 0.1, wr: 1.5, both: 0, ax: 0.55, ay: 0.3, az: 0.7, lz: -0.3, rz: -0.72, lp: 1.1, rp: 1.2, knee: 0.1 }, 'in'],
      [0.95, { lr: 1.36 }], [1, { lr: 1.42 }],
    ]),
  }
}

function oMaNhi(): Way {
  const stance: P = { lx: 0.38, ly: 0, lz: 0.34, lp: 0, lw: 0.2, rx: -0.4, ry: 0, rz: -0.34, rp: 0, rw: -0.7, knee: 0.4, hx: 0, hz: 0, hp: 0, hr: 0, both: 1, lo: -0.62, eb: 0.9, gs: 0 }
  const walk: P = { bx: -0.52, by: 0.5, bz: 0.5, wa: 0.16, we: 2.2, wr: 0, both: 0, lo: -0.5, ax: 0.72, ay: -0.02, az: 0.16, eb: 0.75 }
  // the hammer stands on its head beside him, one hand on the butt, the other at his belt
  const rest: P = { gs: 1, bx: -0.78, by: 2.22, bz: 0.52, wa: 0.0, we: -1.55, wr: 1.57, both: 0, lo: 0.4, ax: 0.5, ay: 1.66, az: 0.46, eb: 1.15 }
  const back: P = { ...stance, hy: 1.42, tp: 0.02, tw: -0.72, tr: 0, np: 0.1, nw: 0.1, bx: -0.52, by: 0.86, bz: 0.3, wa: -1.35, we: 0.85, wr: 1.4 }
  const left: P = { ...stance, hy: 1.36, tp: 0.1, tw: 0.78, tr: 0, np: 0.08, nw: 0, bx: 0.22, by: 0.8, bz: 0.52, wa: 1.5, we: 0.9, wr: -1.4 }
  return {
    size: 1.26, height: 4.05, dress: oMaNhiDress, wide: 0.34, lead: 0.1, walk, rest,
    blows: [
      new Film(back, [
        [0, back], [0.12, { tw: 0.05, tp: 0.2, hy: 1.3, hz: 0.14, bx: -0.1, by: 0.52, bz: 0.82, wa: 0.05, we: 0.0, wr: 1.5, lz: 0.62 }, 'in'],
        [0.28, { tw: 0.85, bx: 0.26, by: 0.6, bz: 0.58, wa: 1.2, we: 0.15 }, 'out'], [0.62, { hy: 1.33 }], [1.1, left], [1.9, { by: 0.84 }],
      ]),
      new Film(left, [
        [0, left], [0.12, { tw: -0.05, tp: 0.2, hy: 1.3, hz: 0.14, bx: -0.16, by: 0.52, bz: 0.82, wa: 0.0, we: 0.0, wr: -1.5, lz: 0.62 }, 'in'],
        [0.28, { tw: -0.85, bx: -0.52, by: 0.62, bz: 0.54, wa: -1.2, we: 0.15 }, 'out'], [0.62, { hy: 1.33 }], [1.1, back], [1.9, { by: 0.9 }],
      ]),
    ],
    acts: {
      // up on his toes with the hammer behind his back, and down through the ground
      bua: new Film(stance, [
        [0, { ...stance, hy: 1.4, tw: -0.2, tp: 0.1, bx: -0.3, by: 0.7, bz: 0.55, wa: 0, we: 1, wr: 0 }],
        [O.bua.hit * 0.3, { hy: 1.24, tp: 0.3, bx: -0.35, by: 0.5, we: 0.6, tw: -0.45 }],
        [O.bua.hit * 0.66, { hy: 1.5, hz: -0.1, tp: -0.4, tw: -0.12, np: 0.15, bx: -0.16, by: 1.66, bz: 0.02, wa: 0, we: 2.62, lz: 0.2, lp: 0.35, rp: 0.5, eb: 0.6, roar: 0.4 }],
        [O.bua.hit * 0.8, { we: 2.78, tp: -0.46, by: 1.7 }],
        [O.bua.hit, { hy: 1.02, hz: 0.24, tp: 0.86, tw: 0, np: -0.15, bx: -0.05, by: 0.5, bz: 0.92, we: 0.26, lz: 0.86, lp: 0, rz: -0.5, rp: 0.55, knee: 0.6, eb: 0.8, roar: 1 }, 'in'],
        [O.bua.hit + 0.07, { hy: 0.98, tp: 0.9 }], [O.bua.hit + 0.3, { hy: 1.0, roar: 0.1 }], [O.bua.dur - 0.12, { ...left, roar: 0 }], [O.bua.dur, left],
      ]),
      // low behind his shoulder; at the mark he breaks through, the hammer sweeping ahead of him
      lao: new Film(stance, [
        [0, { ...stance, hy: 1.4, tw: -0.4, bx: -0.45, by: 0.6, bz: 0.4, wa: -0.8, we: 0.4, wr: 1.4, run: 0 }],
        [O.lao.hit * 0.62, { hy: 1.02, hz: -0.24, tw: -1.05, tp: 0.46, np: -0.1, nw: 0.3, bx: -0.5, by: 0.42, bz: 0.16, wa: -1.55, we: -0.1, lz: 0.66, rz: -0.7, rp: 0.35, knee: 0.6, eb: 1 }],
        [O.lao.hit * 0.86, { hy: 0.98, hz: -0.32 }],
        [O.lao.hit, { hy: 1.22, hz: 0.24, tw: 0.2, tp: 0.6, np: -0.35, nw: 0, bx: -0.12, by: 0.85, bz: 0.8, wa: 0.0, we: 0.55, lz: 0.9, rz: -0.8, rp: 0.7, run: 0.6, roar: 0.8 }, 'in'],
        [O.lao.hit + 0.08, { run: 1, hz: 0, hy: 1.3 }], [O.lao.hit + RUSH - 0.04, { tw: 0.8, bx: 0.24, by: 0.8, wa: 1.1, we: 0.45, roar: 0.4 }],
        [O.lao.hit + RUSH + 0.14, { run: 0, hy: 1.1, hz: -0.12, tp: 0.1, np: 0.05, we: 0.2, lz: 0.86, lp: -0.2, rz: -0.52, rp: 0.3, roar: 0 }, 'out'], [O.lao.dur - 0.24, { hy: 1.14, lp: 0 }], [O.lao.dur, { ...left, run: 0 }],
      ]),
      // the hammer stands on the ground; his free arm goes up for the fleet to see, and falls: loose
      muaTen: new Film(stance, [
        [0, { ...stance, hy: 1.44, tw: 0, tp: 0.05, gs: 1, bx: -0.74, by: 1.62, bz: 0.5, wa: 0, we: -1.5, wr: 1.57, both: 0, ax: 0.6, ay: 1.5, az: 0.5, eb: 0.9 }],
        [O.muaTen.hit * 0.42, { hy: 1.47, tw: -0.3, tp: -0.14, np: -0.24, nw: 0.1, bx: -0.84, by: 2.2, bz: 0.36, ax: 0.8, ay: 3.92, az: 0.1, eb: 0.5 }],
        [O.muaTen.hit * 0.8, { hy: 1.5, tp: -0.22, np: -0.34, ay: 4.02, az: -0.05, lp: 0.25, rp: 0.25, roar: 0.3 }],
        [O.muaTen.hit, { hy: 1.3, hz: 0.18, tw: -0.62, tp: 0.2, np: 0, ax: 0.42, ay: 2.36, az: 1.72, lz: 0.78, lp: 0, rp: 0.3, knee: 0.5, roar: 1 }, 'in'],
        [O.muaTen.hit + 0.1, { hy: 1.26, ay: 2.28 }], [O.muaTen.dur - 0.7, { hy: 1.3, roar: 0.2 }], [O.muaTen.dur - 0.3, { ...rest, ...{ hy: 1.46, hz: 0, tw: 0, tp: 0.04, lz: 0.2, rz: -0.1, rp: 0, lp: 0, knee: 0.3, roar: 0 } }], [O.muaTen.dur, {}],
      ]),
    },
    // struck, he goes back a step and another, the hammer slips, and he falls like a mast
    fall: new Film(stance, [
      [0, { ...stance, hy: 1.42, tp: -0.2, np: -0.2, bx: -0.4, by: 0.6, bz: 0.5, wa: -0.3, we: 0.6, wr: 0, lay: 0, lr: 0, ry0: 0 }],
      [0.12, { hy: 1.34, hz: -0.22, tp: -0.3, np: -0.15, rz: -0.78, lz: 0.3, tw: 0.3, both: 0.3, ax: 0.7, ay: 0.7, az: 0.5, roar: 0.5 }],
      [0.27, { hy: 1.4, hz: -0.42, tp: 0.12, np: 0.3, tw: -0.2, lz: -0.6, rz: -0.72, bx: -0.68, by: 0.2, bz: 0.35, wa: -0.5, we: -0.4, both: 0, ax: 0.34, ay: 0.55, az: 0.42, roar: 0.2 }],
      [0.42, { hy: 1.44, hz: -0.5, tp: 0.02, np: 0.05, tw: 0, lz: -0.52, by: 0.05, bz: 0.2, we: -0.75, roar: 0, lay: -0.06 }],
      [0.5, { drop: 1, lay: -0.12, np: -0.2, bx: -0.8, by: 0.1, bz: 0.3 }],
      [0.76, { lay: -1.54, ry0: 0.36, tp: -0.02, np: 0.12, ax: 1.2, ay: 0.6, az: 0.1, bx: -1.2, by: 0.7, bz: 0.1, lx: 0.34, rx: -0.38, lz: -0.4, rz: -0.44, lp: -0.3, rp: -0.3, knee: 0.7 }, 'in'],
      [0.82, { lay: -1.46, np: 0.25 }], [0.88, { lay: -1.54, np: 0.1 }], [1, { lp: 0.3, rp: 0.2 }],
    ]),
  }
}

/** The rider's space is the saddle: hips just over it, feet in the stirrups. */
function thoatHoan(): Way {
  const seat: P = { hx: 0, hy: 0.16, hz: 0, hp: 0, hw: 0, hr: 0, lx: 0.86, ly: -0.98, lz: 0.2, lp: -0.12, lw: 0.35, rx: -0.86, ry: -0.98, rz: 0.2, rp: -0.12, rw: -0.35, knee: 1.35, both: 0, lo: 0.6, eb: 0.75, gs: 0, ax: 0.24, ay: 0.12, az: 0.72, run: 1 }
  // upright from the stirrup like a banner
  const walk: P = { ...seat, tp: 0.03, bx: -0.82, by: 0.42, bz: 0.4, wa: 0.0, we: 1.5, wr: 1.0 }
  const right: P = { ...seat, hy: 0.22, tw: -0.8, tp: 0.05, np: 0.1, nw: -0.1, both: 1, lo: -0.62, bx: -0.55, by: 0.95, bz: 0.35, wa: -0.9, we: 1.15, wr: 1.35 }
  const left: P = { ...seat, hy: 0.22, tw: 0.8, tp: 0.05, np: 0.1, nw: 0.1, both: 1, lo: -0.62, bx: 0.3, by: 0.95, bz: 0.45, wa: 1.15, we: 1.1, wr: -1.35 }
  const calm: P = { qp: 0, qy: 0, qz: 0, qn: 0, qh: 0, qw: 0, qt: 0, qf: 0, qg: 0, qr: 0 }
  return {
    size: 1.2, height: 5.1, dress: thoatHoanDress, horse: true, wide: 0.86, lead: 0, walk, rest: walk,
    blows: [
      new Film(right, [
        [0, right], [0.12, { tw: 0.0, tp: 0.4, tr: 0.22, hy: 0.16, bx: -0.22, by: 0.4, bz: 0.86, wa: -0.1, we: -0.42, wr: 1.1 }, 'in'],
        [0.28, { tw: 0.8, tr: -0.1, bx: 0.3, by: 0.5, bz: 0.7, wa: 1.0, we: -0.3 }, 'out'], [0.6, { tp: 0.25 }], [1.2, left], [2, { by: 1 }],
      ]),
      new Film(left, [
        [0, left], [0.12, { tw: -0.05, tp: 0.4, tr: -0.2, hy: 0.16, bx: -0.2, by: 0.4, bz: 0.86, wa: 0.1, we: -0.42, wr: -1.1 }, 'in'],
        [0.28, { tw: -0.8, tr: 0.1, bx: -0.55, by: 0.5, bz: 0.65, wa: -1.0, we: -0.3 }, 'out'], [0.6, { tp: 0.25 }], [1.2, right], [2, { by: 1 }],
      ]),
    ],
    acts: {
      // the horse goes up, man and blade with it, and all of it comes down at once
      bua: new Film({ ...seat, ...calm }, [
        [0, { ...seat, ...calm, hy: 0.18, tp: 0.05, bx: -0.5, by: 0.8, bz: 0.5, wa: 0, we: 1.3, wr: 0, both: 1, lo: -0.62 }],
        [H.bua.hit * 0.22, { qp: 0.07, qy: -0.12, qn: 0.25, qz: -0.08, tp: 0.2 }],
        [H.bua.hit * 0.66, { qp: -0.82, qy: 0.02, qz: -0.1, qn: -0.12, qh: 0.35, qt: 1, tp: 0.42, np: 0.2, hy: 0.24, hz: 0.12, bx: -0.2, by: 1.6, bz: 0.12, we: 2.2, ax: 0.2, roar: 0.5, eb: 0.6 }],
        [H.bua.hit * 0.84, { qp: -0.88, tp: 0.4, we: 2.45, bz: 0.05 }],
        [H.bua.hit, { qp: 0.17, qy: -0.2, qz: 0.24, qn: 0.5, qh: -0.1, qt: 0, tp: 0.72, np: -0.12, hy: 0.14, hz: 0.05, bx: -0.36, by: 0.32, bz: 0.92, wa: -0.2, we: -0.22, roar: 1 }, 'in'],
        [H.bua.hit + 0.08, { qy: -0.24, qp: 0.2 }], [H.bua.hit + 0.34, { qp: 0.03, qy: 0, qz: 0.05, qn: 0.2, qh: 0, roar: 0.1 }], [H.bua.dur, { ...right, ...calm, roar: 0 }],
      ]),
      // the blade to the sky; the horse answers him
      thet: new Film({ ...seat, ...calm }, [
        [0, { ...seat, ...calm, tp: 0.03, bx: -0.72, by: 0.5, bz: 0.5, wa: 0, we: 1.45, wr: 1 }],
        [H.thet.hit * 0.6, { tp: 0.34, np: 0.45, bx: -0.6, by: 0.3, bz: 0.55, we: 1.3, qn: 0.42, qh: 0.2, qp: 0.06, qy: -0.06, qf: 0.2, qg: 0.4 }], [H.thet.hit * 0.82, { tp: 0.38, qg: 0 }],
        [H.thet.hit, { hy: 0.36, tp: -0.22, np: -0.42, bx: -0.72, by: 1.72, bz: 0.2, wa: 0, we: 1.56, ax: 1.05, ay: 1.0, az: 0.5, roar: 1, qn: -0.42, qh: 0.72, qp: -0.2, qy: 0.05, qf: 0.1, qg: 0.5 }, 'in'],
        [H.thet.hit + 0.2, { tp: -0.28, by: 1.8, qp: -0.24, qg: 0.3 }, 'out'], [H.thet.dur - 0.6, { roar: 0.9, np: -0.36, qg: 0.45 }], [H.thet.dur - 0.25, { roar: 0, ...calm }], [H.thet.dur, walk],
      ]),
      // once round on the haunches with the glaive at full reach
      quay: new Film({ ...seat, ...calm }, [
        [0, { ...seat, ...calm, both: 1, lo: -0.62, tw: -0.4, bx: -0.5, by: 0.75, bz: 0.4, wa: -0.8, we: 0.6, wr: 1.5, spin: 0 }],
        [H.quay.hit * 0.66, { tw: -1.0, tp: 0.14, nw: 0.3, bx: -0.58, by: 0.72, bz: 0.2, wa: -1.6, we: 0.35, spin: -0.5, qp: -0.14, qy: -0.12, qz: -0.12, qw: -0.5, qn: -0.1, qh: 0.4 }], [H.quay.hit * 0.78, { spin: -0.56 }],
        [H.quay.hit, { tw: 0.1, tp: 0.26, nw: 0, bx: -0.2, by: 0.5, bz: 0.9, wa: 0.1, we: -0.24, spin: 2.7, qp: -0.3, qy: 0, qw: 0.5, qt: 0.8, roar: 0.8 }, 'in'],
        [H.quay.hit + 0.32, { spin: TAU, tw: 0.8, bx: 0.3, wa: 0.95, qp: 0.05, qy: -0.12, qt: 0, qw: 0.1, qn: 0.2, qh: 0 }, 'out'], [H.quay.dur - 0.25, { ...calm, roar: 0 }], [H.quay.dur, { ...left, ...calm, spin: TAU }],
      ]),
      // it paws the ground, he lowers the point; then a gallop straight through
      lao: new Film({ ...seat, ...calm }, [
        [0, { ...seat, ...calm, tp: 0.08, bx: -0.7, by: 0.55, bz: 0.4, wa: 0, we: 1.1, wr: 0, run: 0 }],
        [H.lao.hit * 0.3, { qn: 0.5, qh: 0.1, qp: 0.05, qz: -0.12, qf: 0.42, qg: 0.36, tp: 0.25, bx: -0.72, by: 0.42, bz: 0.3, we: 0.45 }], [H.lao.hit * 0.45, { qf: -0.3, qg: 0.02, qz: -0.18, we: 0.1 }],
        [H.lao.hit * 0.6, { qf: 0.42, qg: 0.36, tp: 0.4 }], [H.lao.hit * 0.76, { qf: -0.3, qg: 0.02, qz: -0.34, qy: -0.16, qp: -0.06, tp: 0.5, np: -0.2, bz: 0.12, we: 0.0 }],
        [H.lao.hit, { qf: 0, qz: 0.4, qy: 0.06, qp: -0.12, qn: 0.55, qh: -0.2, tp: 0.66, np: -0.4, bx: -0.6, by: 0.62, bz: 0.66, wa: 0.05, we: 0.52, run: 1, roar: 0.8 }, 'in'],
        [H.lao.hit + 0.1, { qz: 0, qp: 0, qy: 0 }], [H.lao.hit + RUSH, { roar: 0.3 }],
        [H.lao.hit + RUSH + 0.2, { run: 0.1, qp: -0.3, qy: -0.16, qz: -0.16, qn: -0.2, qh: 0.55, tp: -0.02, np: 0.05, we: 0.5, roar: 0, qf: 0.3, qg: 0.1 }, 'out'], [H.lao.dur - 0.3, { ...calm, run: 0.4 }], [H.lao.dur, { ...walk, ...calm }],
      ]),
    },
    /**
     * He is not killed: he breaks. The horse goes up under him, the glaive flies, he comes off sideways, loses his helmet,
     * and at the end sits on the ground bareheaded with an arm before his face, while the horse walks away from him.
     */
    fall: new Film({ ...seat, ...calm }, [
      [0, { ...seat, ...calm, tp: -0.1, bx: -0.7, by: 0.7, bz: 0.4, wa: 0, we: 1.2, wr: 0.6, off: 0, mx: 0, my: 0, mz: 0, lay: 0, lr: 0, drop: 0, helm: 0 }],
      [0.13, { qp: -0.7, qt: 1, qn: -0.35, qh: 0.7, qw: 0.3, tp: -0.1, np: -0.1, bx: -0.95, by: 1.2, bz: 0.1, we: 1.7, ax: 0.5, ay: 0.7, az: 0.6, roar: 0.7 }],
      [0.2, { qp: -0.82, drop: 0.01, tp: -0.35, np: -0.3, bx: -1.1, by: 1.0, ax: 0.8, ay: 1.2, az: 0.5 }],
      [0.24, { drop: 1, off: 0.02, helm: 0.01 }],
      [0.42, { off: 1, mx: 2.0, my: 0.42, mz: -0.2, lr: -1.2, lay: -0.35, qp: -0.35, tp: 0.4, np: 0.4, hy: 0.1, lx: 0.5, ly: -0.9, lz: 0.5, rx: -0.4, ry: -0.9, rz: 0.2, knee: 0.4, ax: 0.6, ay: 1.4, az: 0.3, bx: -0.5, by: 1.3, bz: 0.4 }, 'in'],
      [0.5, { helm: 1, qp: 0.05, qt: 0, qn: 0.2, qh: 0.1, qw: -0.4, mx: 2.3, my: 0.36, mz: 0.1, lr: -1.35 }],
      [0.68, { roar: 0, lr: -0.12, lay: 0, mx: 2.4, my: 0.3, mz: 0.2, hy: 0, tp: 0.42, np: 0.5, tw: 0.3, lx: 0.4, ly: -0.3, lz: 1.02, lp: -0.5, lw: 0.3, rx: -0.42, ry: -0.3, rz: 0.72, rp: -0.1, rw: -0.4, knee: 0.35, ax: 0.75, ay: 0.02, az: -0.15, bx: -0.3, by: 0.7, bz: 0.6, eb: 0.5, qw: -0.2 }],
      [0.86, { tp: 0.3, np: 0.35, nw: -0.35, tw: -0.1, bx: -0.12, by: 1.12, bz: 0.62, qw: 0, qn: 0.35 }],
      [1, { tp: 0.5, np: 0.75, nw: -0.1, by: 0.98, bz: 0.58, qn: 0.6 }],
    ]),
  }
}

// ---------------------------------------------------------------- puppets

/** how long an ordinary blow keeps him in the fight before he shoulders his weapon again */
const FIGHT = 1.9

function puppet(way: Way): BossFigure {
  const group = new THREE.Group(), hide = new Hide(), man = new Man(hide, way.dress, group), horse = way.horse ? new Steed(hide) : null, frame = new THREE.Group()
  group.scale.setScalar(way.size)
  if (horse) { horse.root.add(man.root); group.add(horse.root) } else { frame.add(man.root); group.add(frame) }
  const pose = new Pose<J>(JOINTS), g = pose.goal, was = {} as Record<string, number>
  const feet = ['lx', 'ly', 'lz', 'lp', 'rx', 'ry', 'rz', 'rp'] as const
  let mode = '', fresh = true, gait = 0, pace = 0, clock = 0, t = 0, still = 0, lastHit = 99, which = 0
  let x = 0, y = 0, z = 0, yaw = 0, turn = 0, rate = 10, thrown = false, bare = false

  /** out of his hands and into the space of the group, or back again */
  const loose = (m: THREE.Mesh, off: boolean) => { if (off) { group.updateMatrixWorld(true); (group as THREE.Object3D).attach(m) } else { man.root.add(m); m.scale.setScalar(1) } return off }
  /** Everything from joint values to the last lock of hair. */
  const show = (dt: number, flash: number, gone: number, gust: number) => {
    const p = pose.now
    // a hand is open or shut: this is never on the way from one move to the next
    p.drop = g.drop; p.helm = g.helm
    if (horse) {
      horse.place(p, gait, pace, clock, turn)
      // in the saddle he goes with its back, though he keeps himself more upright than the horse
      const m = man.root
      A.set(...SEAT).applyMatrix4(horse.barrel.matrix); QA.setFromAxisAngle(AX, p.qp * 0.55)
      B.set(p.mx, p.my, p.mz); QB.setFromEuler(EU.set(p.lay, 0, p.lr, 'YXZ'))
      const k = clamp(p.off)
      m.position.lerpVectors(A, B, k); m.position.y += Math.sin(k * Math.PI) * 0.35
      m.quaternion.slerpQuaternions(QA, QB, k)
    } else {
      // tipped over about the heels, rolled over about the knee
      frame.rotation.y = p.spin
      man.root.rotation.set(p.lay, 0, p.lr); man.root.position.set(0, p.ry0, 0)
    }
    man.place(p)
    // ---- what he lets go of falls by itself
    if (p.drop > 0 !== thrown) thrown = loose(man.tool, !thrown)
    if (p.helm > 0 !== bare) bare = loose(man.helm, !bare)
    // in the saddle it lies on the back of the horse
    man.drape(dt, group, yaw, 0.4, way.horse ? lerp(BACK + 0.62, 0.06, clamp(p.off * 2)) : 0.06, gust)
    hide.set(flash, gone, clock * 2)
  }

  const go = (b: BossPose, dt: number) => {
    // where he is, how fast he really goes: the rules may throw him forward faster than he walks
    if (fresh) { x = b.x; y = b.y; z = b.z; yaw = b.face }
    const far = Math.hypot(b.x - x, b.z - z)
    if (far > 6) { yaw = b.face; y = b.y; man.cape.loose() }
    const v = dt > 0 && far <= 6 ? far / dt : 0
    x = b.x; z = b.z; y = damp(y, b.y, 12, dt)
    const d = wrapAngle(b.face - yaw) * (1 - Math.exp(-10 * dt))
    yaw = wrapAngle(yaw + d); if (dt > 0) turn = damp(turn, clamp(d / dt, -4, 4), 6, dt)
    group.position.set(x, y, z); group.rotation.y = yaw
    pace = damp(pace, clamp(Math.max(b.speed, v * 0.98), 0, 24), 11, dt)
    gait = frac(gait + (Math.max(b.speed, pace * 0.6) * dt) / ((way.horse ? strideH : stride)(pace) * group.scale.x))
  }

  return {
    group, height: way.height * way.size,
    update(dt, b, _night) {
      t += dt; clock += dt * (2.4 + Math.min(pace, 12) * 0.35)
      const up = mode === 'nga'
      if (up) { fresh = true; man.cape.loose() }
      go(b, dt)
      if (b.hitT < lastHit - 0.05 && b.hitT < 0.4) which = b.act ? which : 1 - which
      lastHit = b.hitT
      still = pace < 0.4 ? still + dt : 0
      const act = way.acts[b.act], fight = !act && b.hitT < FIGHT, now = act ? b.act : fight ? 'don' + which : still > 0.6 ? 'nghi' : 'di'
      const changed = now !== mode
      // moves and blows must be on their marks at once; at ease he takes his time
      if (changed) { rate = act ? 13 : fight ? 34 : 6; mode = now }

      for (const k of JOINTS) g[k] = 0
      const hurt = 1 - smooth(0.25, 0.6, b.hp / Math.max(b.maxHp, 1)), breath = Math.sin(t * lerp(1.7, 2.9, hurt))
      let twist = 0
      if (horse) { horse.travel(g, gait, pace, t); g.run = 1 } else { twist = man.travel(g, gait, pace, t, way.wide, way.lead); g.run = 1 }
      for (const k of feet) was[k] = g[k]
      const hy = g.hy, tp = g.tp, np = g.np
      if (act) {
        act.at(b.actT, g)
        // while he storms ahead the feet do as the speed says
        if (!horse) { for (const k of feet) g[k] = lerp(g[k], was[k], g.run); g.hy = lerp(g.hy, hy, g.run * 0.8) }
      } else {
        const hold = now === 'nghi' ? way.rest : way.walk
        for (const k in hold) g[k as J] = hold[k as J]!
        if (fight) {
          way.blows[which].at(b.hitT, g)
          const m = smooth(0.4, 1.4, pace)
          if (!horse) { for (const k of feet) g[k] = lerp(g[k], was[k], m); g.hy = lerp(g.hy, hy, m) }
        } else if (horse) {
          // he sits the horse: the back gives with every step, the head stays level
          g.tp += tp - g.qp * 0.6 + 0.02 * breath; g.hy += g.qy * 0.2; g.bz += 0.03 * Math.sin(gait * TAU * 2); g.we += 0.03 * Math.sin(gait * TAU * 2 + 1)
          const n = t * 0.13, k = smooth(0.1, 0.2, n % 1) * (1 - smooth(0.7, 0.82, n % 1)) * (1 - smooth(0.4, 1.4, pace)); g.nw = k * [0.5, -0.45, 0.2, -0.6][Math.floor(n) % 4]
        } else {
          g.tp = tp + 0.025 * breath + hurt * 0.12; g.np = np
          if (now === 'di') { g.az -= twist * 0.34; g.ay += Math.abs(twist) * 0.08; g.bz += twist * 0.05; g.by += 0.025 * Math.cos(gait * TAU * 2) }
          else { const n = t * 0.15, k = smooth(0.08, 0.18, n % 1) * (1 - smooth(0.68, 0.8, n % 1)); g.nw = k * [0.55, -0.35, 0.15, -0.6][Math.floor(n) % 4]; g.nr = g.nw * 0.08 }
        }
      }
      // a turned film ends a whole turn on: that is where it began
      if (changed && Math.abs(pose.now.spin) > 3) pose.now.spin -= TAU * Math.round(pose.now.spin / TAU)
      if (up) pose.step(9, true, 99); else pose.step(dt, changed, rate)
      const p = pose.now, ouch = Math.exp(-b.hurtT * 9) * (act ? 0.03 : 0.09)
      p.tp -= ouch; p.np -= ouch * 0.7; p.tw += ouch * 0.5
      show(dt, flashOf(b.hurtT), 0, clamp(pace * 0.3, 0, 3))
      fresh = false
    },
    /** 0..1 he falls and then lies there; 1..2, if anybody asks, he fades away. */
    die(dt, k) {
      t += dt; clock += dt * 2.4
      const first = mode !== 'nga'
      if (first) { mode = 'nga'; lastHit = 99; still = 0; if (Math.abs(pose.now.spin) > 3) pose.now.spin -= TAU * Math.round(pose.now.spin / TAU); }
      for (const j of JOINTS) g[j] = 0
      pace = damp(pace, 0, 8, dt); g.run = 1
      way.fall.at(clamp(k), g)
      pose.step(dt, first, 9)
      show(dt, 0, k > 1 ? clamp(k - 1) : 0, 0)
      if (thrown) letGo(man.tool, way.horse ? [-2.1, 0.12, 1.1] : [-1.5, 0.32, -0.5], way.horse ? [Math.PI / 2, 0.9, 0] : [Math.PI / 2, -0.5, 0], clamp((k - (way.horse ? 0.2 : 0.42)) / 0.3), dt)
      if (bare) letGo(man.helm, [3.5, 0.02, 1.5], [1.5, 0.6, 1.1], clamp((k - 0.24) / 0.36), dt)
    },
  }
}
const EU = new THREE.Euler()
/** Something thrown: from wherever it is now to a place on the ground, in a bow. `u` runs 0..1. */
function letGo(m: THREE.Object3D, to: V3, turn: V3, u: number, dt: number) {
  const f = 1 - Math.exp(-dt * (2 + 26 * u * u))
  A.set(...to); QA.setFromEuler(EU.set(turn[0], turn[1], turn[2], 'YXZ'))
  m.position.lerp(A, f); m.position.y += dt * 2.2 * Math.max(0, 0.45 - u) * 3
  m.quaternion.slerp(QA, f)
}

export const makeBoss: MakeBoss = (k: BossKind) => puppet(k === 'toaDo' ? toaDo() : k === 'oMaNhi' ? oMaNhi() : thoatHoan())
