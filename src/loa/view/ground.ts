/**
 * The ground of the wide land: one height field in slices, the grass and small stones that stand on it round the camera,
 * the ways people wear into it, and the marks of the hand while something is being placed.
 *
 * What a pixel is made of is decided in the shader (LAND and TUFT in render/uber.ts) from four small maps made here:
 * two of what grows where, one of what people have done to it, one of the cells under the hand.
 *
 * The country is far too large to be there all at once. What is there is a window of eight by eight pieces round the point
 * the camera looks at. The maps go round and round: a piece always lies on the same spot of them as the pieces 256 units
 * from it, so that walking on only replaces the row that was left behind by the row that comes in sight, one piece a frame.
 */
import * as THREE from 'three'
import { LITE, U, uber, type UberMaterial } from '../../render/uber.ts'
import { Sight } from '../../render/sight.ts'
import { Rng, TAU, clamp, damp, hash1, lerp, smooth } from '../../core/math.ts'
import { BIOMES, CELL, HALF, N, SIZE, WATER, type Biome, type Land, type Plan, type Work } from '../core/types.ts'
import { WORK } from '../core/data.ts'

/** cells along one side of a slice */
const CUT = 16, SLICES = N / CUT
/** texels along one side of the map of wear, one to a unit */
const W = 256
/** how many units a piece is wide; how far the camera may get from the middle of the window, in pieces */
const PIECE = CUT * CELL, LOOSE = 0.8
/** the bed goes on beyond the world and sinks out of sight */
const APRON = 64, FLOOR = -26
/** one texel of the map of the shore to a unit, and what full white stands for: farther than that nobody asks */
const SHORE = SIZE, FAR = 20
/** seconds until a scorch has grown over, and until a new way has been worn in */
const HEAL = 55, WEAR = 1.6

/** sand, growth, litter of bamboo, forest; hill, marsh, shade of trees. See GROWTH in uber.ts */
const MATTER: Record<Biome, [number, number, number, number, number, number, number]> = {
  nuoc: [0.8, 0, 0, 0, 0, 0, 0], bai: [1, 0.18, 0, 0, 0, 0, 0], dong: [0, 0.8, 0, 0, 0, 0, 0], tre: [0, 0.76, 1, 0, 0, 0, 0.55],
  rung: [0, 0.78, 0, 1, 0, 0, 0.9], doi: [0, 0.62, 0, 0, 1, 0, 0], dam: [0, 0.75, 0, 0, 0, 1, 0],
}

const map = (data: Uint8Array | Uint16Array, side: number, format: THREE.PixelFormat, type: THREE.TextureDataType = THREE.UnsignedByteType, soft = true) => {
  const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, side, side, format, type)
  t.minFilter = t.magFilter = soft ? THREE.LinearFilter : THREE.NearestFilter
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.unpackAlignment = 1; t.needsUpdate = true
  return t
}

interface Slice { m: THREE.Mesh; x0: number; z0: number; x1: number; z1: number; lo: number; hi: number; /** squares of it, 16 units wide, that hold water: a bit each */ wet: number }
/** Grass or stones: `reach` the side of the square that repeats, `n` how many stand in it */
interface Patch { m: THREE.Mesh; geo: THREE.InstancedBufferGeometry; at: THREE.Vector4; n: number }

export class Ground {
  readonly mesh = new THREE.Group()
  readonly shoreTex = map(new Uint8Array(SHORE * SHORE * 2), SHORE, THREE.RGFormat)
  readonly shoreSide = SHORE
  readonly shoreMax = FAR
  /** is any water in the picture? Found out by `see`; for `stage.mirror` */
  water = true
  private land!: Land
  private mat: UberMaterial
  private slices: Slice[] = []
  /** which piece of the country lies in each of the 64 places of the window, by a number; the piece in the corner of the window */
  private lies = new Float64Array(SLICES * SLICES).fill(NaN)
  private wi = -SLICES / 2
  private wj = -SLICES / 2
  private queue: number[] = []
  /** the bed of the sea beyond the window, for the title */
  private beyond: Slice[] = []
  readonly mid = new THREE.Vector2()
  private near_: Patch
  private wide: Patch
  private stones: Patch
  private lush = 1
  private tBio = map(new Uint8Array(N * N * 4), N, THREE.RGBAFormat)
  private tBio2 = map(new Uint8Array(N * N * 4), N, THREE.RGBAFormat)
  private tHigh = map(new Uint16Array(N * N), N, THREE.RedFormat, THREE.HalfFloatType)

  /** worn, tilled, burnt, spare: what the card sees; then what it is on the way to */
  private done = new Uint8Array(W * W * 4)
  private tWorn: THREE.DataTexture
  private cur = new Float32Array(W * W)
  private goal = new Float32Array(W * W)
  private till = new Float32Array(W * W)
  private tillGoal = new Float32Array(W * W)
  private trod = new Float32Array(W * W)
  private burn = new Float32Array(W * W)
  private easing = 0
  private burning = false
  private stale = false
  private wait = 0

  private cells = new Uint8Array(N * N)
  private tCells: THREE.DataTexture
  private marked: number[] = []
  private hand = new THREE.Vector4(0, 0, 15, 0)
  private planning = false
  private time = -1

  constructor(land: Land) {
    this.tWorn = map(this.done, W, THREE.RGBAFormat)
    this.tCells = map(this.cells, N, THREE.RedFormat, THREE.UnsignedByteType, false)
    const maps = { tBio: { value: this.tBio }, tBio2: { value: this.tBio2 }, tWorn: { value: this.tWorn }, uSide: { value: SIZE }, tCells: { value: this.tCells }, uHand: { value: this.hand }, uMid: { value: this.mid } }
    this.mat = uber({ land: maps, id: 0, side: THREE.FrontSide, fade: false })
    const patch = (geo: THREE.BufferGeometry, side: number, n: number, stone: boolean): Patch => {
      const at = new THREE.Vector4(0, 0, side, 1), g = new THREE.InstancedBufferGeometry(), p = new Float32Array(n * 4), rng = new Rng(side * 7 + n)
      // evenly spread: each has a square of its own to stand in. Mixed, so that any first part of them is evenly spread too
      const k = Math.ceil(Math.sqrt(n)), order = Array.from({ length: k * k }, (_, i) => i)
      for (let i = order.length - 1; i > 0; i--) { const j = rng.int(0, i), t = order[i]; order[i] = order[j]; order[j] = t }
      for (let i = 0; i < n; i++) p.set([((order[i] % k) + rng.next()) * (side / k), (Math.floor(order[i] / k) + rng.next()) * (side / k), rng.next(), rng.range(0, TAU)], i * 4)
      for (const q in geo.attributes) g.setAttribute(q, geo.attributes[q])
      g.setIndex(geo.index); g.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4)); g.instanceCount = n
      const m = new THREE.Mesh(g, uber({ tuft: { ...maps, tHigh: { value: this.tHigh }, uPatch: { value: at } }, stone, id: 0, side: stone ? THREE.FrontSide : THREE.DoubleSide, fade: false }))
      m.frustumCulled = false; m.matrixAutoUpdate = false
      // so small that nobody misses their shadow or their mirror image
      m.userData.noShade = m.userData.noMirror = true
      this.mesh.add(m)
      return { m, geo: g, at, n }
    }
    this.near_ = patch(tuft(7, true), 42, LITE ? 1100 : 5200, false)
    this.wide = patch(tuft(6, false), 104, LITE ? 1700 : 11500, false)
    this.stones = patch(pebble(), 84, LITE ? 300 : 1500, true)
    this.load(land)
  }

  /** Another land for the same ground: the shaders and the textures stay, so a new game begins without a pause. Forgets all wear and burns. */
  load(land: Land, x = 0, z = 0) {
    if (this.land === land) { this.go(x, z, true); return }
    this.land = land
    if (!this.slices.length) this.cut()
    for (const s of this.beyond) { this.mesh.remove(s.m); s.m.geometry.dispose() }
    this.beyond.length = 0
    this.apron()
    for (const a of [this.cur, this.goal, this.till, this.tillGoal, this.trod, this.burn]) a.fill(0)
    this.lies.fill(NaN)
    this.go(x, z, true)
    this.easing = 0; this.burning = false; this.write(0)
  }

  /** The window goes along with the camera. `now`: all that is missing at once, as after a jump; else a piece a frame. */
  go(x: number, z: number, now = false) {
    const half = SLICES / 2, i = x / PIECE - half, j = z / PIECE - half
    if (now || Math.abs(i - this.wi) > LOOSE || Math.abs(j - this.wj) > LOOSE) {
      this.wi = Math.round(i); this.wj = Math.round(j)
      this.mid.set((this.wi + half) * PIECE, (this.wj + half) * PIECE)
      this.queue.length = 0
      for (let b = 0; b < SLICES; b++) for (let a = 0; a < SLICES; a++) { const p = this.wi + a, q = this.wj + b; if (this.lies[spot(p, q)] !== num(p, q)) this.queue.push(p, q) }
      // the nearest first; the queue is emptied from its end
      const all: [number, number][] = []
      for (let k = 0; k < this.queue.length; k += 2) all.push([this.queue[k], this.queue[k + 1]])
      all.sort((p, q) => Math.hypot(q[0] + 0.5 - x / PIECE, q[1] + 0.5 - z / PIECE) - Math.hypot(p[0] + 0.5 - x / PIECE, p[1] + 0.5 - z / PIECE))
      this.queue = all.flat()
    }
    if (!this.queue.length) return
    // a jump: there is hardly anything left to look at meanwhile
    if (this.queue.length > SLICES * SLICES) now = true
    do { const q = this.queue.pop()!, p = this.queue.pop()!; this.dress(p, q) } while (now && this.queue.length)
    this.tBio.needsUpdate = this.tBio2.needsUpdate = this.tHigh.needsUpdate = this.shoreTex.needsUpdate = true
    this.stale = true; this.wait = 0
  }
  /** pieces still on their way, for the tools */
  get owing() { return this.queue.length / 2 }

  /** How much grass, 0..1: for machines that are short of breath */
  get grass() { return this.lush }
  set grass(v: number) {
    this.lush = clamp(v)
    for (const p of [this.near_, this.wide, this.stones]) p.geo.instanceCount = Math.round(p.n * this.lush)
  }

  dispose() {
    this.mesh.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const k = m.material as UberMaterial; k.userData.depth.dispose(); k.dispose() } })
    for (const t of [this.shoreTex, this.tWorn, this.tCells, this.tBio, this.tBio2, this.tHigh]) t.dispose()
  }

  // ------------------------------------------------------------------ made once

  /** Puts a piece of the country into its place: shape, growth, shore. */
  private dress(pi: number, pj: number) {
    const { land } = this, k = spot(pi, pj), x0 = pi * PIECE, z0 = pj * PIECE, tx = wrap(pi * CUT, N), tz = wrap(pj * CUT, N)
    this.lies[k] = num(pi, pj)
    // ---- heights, with one more to every side for the slopes
    const R = CUT + 3, h = HIGH
    for (let b = 0; b < R; b++) for (let a = 0; a < R; a++) h[b * R + a] = land.y(x0 + (a - 1) * CELL, z0 + (b - 1) * CELL)
    const s = this.slices[k], P = s.m.geometry.attributes.position.array as Float32Array, V = s.m.geometry.attributes.normal.array as Float32Array, Q = CUT + 1, mid = !LITE, th = this.tHigh.image.data as unknown as Uint16Array
    let lo = 1e9, hi = -1e9
    s.wet = 0
    for (let z = 0; z < Q; z++) for (let x = 0; x < Q; x++) {
      const c = (z + 1) * R + x + 1, i = (z * Q + x) * 3, y = h[c]
      P[i] = x0 + x * CELL; P[i + 1] = y; P[i + 2] = z0 + z * CELL
      const nx = h[c - 1] - h[c + 1], nz = h[c - R] - h[c + R], l = 1 / Math.hypot(nx, 2 * CELL, nz)
      V[i] = nx * l; V[i + 1] = 2 * CELL * l; V[i + 2] = nz * l
      if (y < lo) lo = y; if (y > hi) hi = y
      if (y < WATER) s.wet |= (x <= 8 ? (z <= 8 ? 1 : 0) | (z >= 8 ? 4 : 0) : 0) | (x >= 8 ? (z <= 8 ? 2 : 0) | (z >= 8 ? 8 : 0) : 0)
      if (x < CUT && z < CUT) th[(tz + z) * N + tx + x] = THREE.DataUtils.toHalfFloat(y)
    }
    if (mid) for (let z = 0; z < CUT; z++) for (let x = 0; x < CUT; x++) {
      const i = (Q * Q + z * CUT + x) * 3, a = (z * Q + x) * 3, b = a + 3, c = a + Q * 3, d = c + 3
      P[i] = x0 + (x + 0.5) * CELL; P[i + 1] = (P[a + 1] + P[b + 1] + P[c + 1] + P[d + 1]) / 4; P[i + 2] = z0 + (z + 0.5) * CELL
      const nx = V[a] + V[b] + V[c] + V[d], ny = V[a + 1] + V[b + 1] + V[c + 1] + V[d + 1], nz = V[a + 2] + V[b + 2] + V[c + 2] + V[d + 2], l = 1 / Math.hypot(nx, ny, nz)
      V[i] = nx * l; V[i + 1] = ny * l; V[i + 2] = nz * l
    }
    s.m.geometry.attributes.position.needsUpdate = s.m.geometry.attributes.normal.needsUpdate = true
    s.x0 = x0; s.z0 = z0; s.x1 = x0 + PIECE; s.z1 = z0 + PIECE; s.lo = lo; s.hi = hi
    this.matter(x0, z0, tx, tz); this.shore(x0, z0, tx * CELL, tz * CELL, lo)
  }

  /** The two maps of what grows where: a cell to a texel, softened, so that the shader has something to fray. */
  private matter(x0: number, z0: number, tx: number, tz: number) {
    const { land } = this, K = 7, E = 3, S = CUT + E * 2
    let f = SOFT[0], g = SOFT[1]
    for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) f.set(MATTER[land.biomeAt(x0 + (a - E) * CELL + 1, z0 + (b - E) * CELL + 1)], (b * S + a) * K)
    for (let pass = 0; pass < 3; pass++) for (const step of [1, S]) {
      for (let i = 0; i < S * S; i++) {
        const c = step === 1 ? i % S : (i / S) | 0, l = c > 0 ? i - step : i, r = c < S - 1 ? i + step : i
        for (let k = 0; k < K; k++) g[i * K + k] = f[i * K + k] * 0.5 + (f[l * K + k] + f[r * K + k]) * 0.25
      }
      [f, g] = [g, f]
    }
    const A = this.tBio.image.data as unknown as Uint8Array, B = this.tBio2.image.data as unknown as Uint8Array
    for (let b = 0; b < CUT; b++) for (let a = 0; a < CUT; a++) { const i = ((b + E) * S + a + E) * K, o = ((tz + b) * N + tx + a) * 4; for (let k = 0; k < K; k++) (k < 4 ? A : B)[o + (k & 3)] = Math.round(f[i + k] * 255) }
  }

  /** How far from dry land every place of the water is, in units: to a part of a unit at the very edge, where foam draws it. And where water stands still: the pools of the marsh. */
  private shore(x0: number, z0: number, tx: number, tz: number, lo: number) {
    const { land } = this, out = this.shoreTex.image.data as unknown as Uint8Array, E = FAR, S = PIECE + E * 2, D = Math.SQRT2
    if (lo >= WATER + 0.02) { for (let b = 0; b < PIECE; b++) out.fill(0, ((tz + b) * SHORE + tx) * 2, ((tz + b) * SHORE + tx + PIECE) * 2); return }
    const d = DIST, h = BED
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { h[j * S + i] = land.y(x0 + i - E + 0.5, z0 + j - E + 0.5) - WATER; d[j * S + i] = 99 }
    for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) {
      const k = j * S + i, y = h[k]
      if (y >= 0) { d[k] = 0; continue }
      if (h[k - 1] >= 0) d[k] = Math.min(d[k], y / (y - h[k - 1] - 1e-6))
      if (h[k + 1] >= 0) d[k] = Math.min(d[k], y / (y - h[k + 1] - 1e-6))
      if (h[k - S] >= 0) d[k] = Math.min(d[k], y / (y - h[k - S] - 1e-6))
      if (h[k + S] >= 0) d[k] = Math.min(d[k], y / (y - h[k + S] - 1e-6))
    }
    for (let j = 1; j < S; j++) for (let i = 1; i < S - 1; i++) { const k = j * S + i; d[k] = Math.min(d[k], d[k - 1] + 1, d[k - S] + 1, d[k - S - 1] + D, d[k - S + 1] + D) }
    for (let j = S - 2; j >= 0; j--) for (let i = S - 2; i > 0; i--) { const k = j * S + i; d[k] = Math.min(d[k], d[k + 1] + 1, d[k + S] + 1, d[k + S + 1] + D, d[k + S - 1] + D) }
    // reeds: counted once a cell
    const still = STILL
    for (let b = 0; b < CUT; b++) for (let a = 0; a < CUT; a++) {
      let n = 0
      for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) if (land.biomeAt(x0 + (a + p) * CELL + 1, z0 + (b + q) * CELL + 1) === 'dam') n++
      still[b * CUT + a] = 255 * smooth(4, 13, n)
    }
    for (let b = 0; b < PIECE; b++) for (let a = 0; a < PIECE; a++) { const o = ((tz + b) * SHORE + tx + a) * 2; out[o] = Math.min(255, (d[(b + E) * S + a + E] / FAR) * 255); out[o + 1] = still[(b >> 1) * CUT + (a >> 1)] }
  }

  /** the ground, and beyond the edge of the square of Cổ Loa the bed of a sea going down: only the title sees that far */
  private deep(x: number, z: number) {
    // faster here and slower there, or the edge would show as a straight line in the water
    const o = (Math.max(Math.abs(x), Math.abs(z)) - HALF) * (0.8 + 0.4 * Math.sin(x * 0.083 + z * 0.057) + 0.3 * Math.sin(x * 0.031 - z * 0.044 + 2))
    return o <= 0 ? this.land.y(x, z) : lerp(this.land.y(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF)), FLOOR, smooth(0, APRON, o) ** 1.6)
  }

  private add(g: THREE.BufferGeometry): Slice {
    const m = new THREE.Mesh(g, this.mat)
    m.matrixAutoUpdate = false; m.frustumCulled = false
    // after everything that stands on it: what they hide need not be painted
    m.renderOrder = 1
    this.mesh.add(m)
    return { m, x0: 0, z0: 0, x1: 0, z1: 0, lo: 0, hi: 0, wet: 0 }
  }
  /** the 64 sheets, once and for all */
  private cut() {
    // a point in the middle of every cell, or a slope would show which way its cells are halved. Telephones do without
    const Q = CUT + 1, mid = !LITE, idx: number[] = []
    for (let z = 0; z < CUT; z++) for (let x = 0; x < CUT; x++) {
      const a = z * Q + x, b = a + 1, c = a + Q, d = c + 1, m = Q * Q + z * CUT + x
      if (mid) idx.push(a, m, b, b, m, d, d, m, c, c, m, a); else idx.push(a, c, b, b, c, d)
    }
    const index = new THREE.Uint16BufferAttribute(idx, 1), n = Q * Q + (mid ? CUT * CUT : 0)
    for (let k = 0; k < SLICES * SLICES; k++) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(index)
      this.slices.push(this.add(g))
    }
  }
  /** the bed beyond the square of Cổ Loa, one band to each side; bands meet along the diagonals */
  private apron() {
    const out = [0, 5, 12, 20, 30, 44, APRON], along = N / 4
    for (let s = 0; s < 4; s++) {
      const P: number[] = [], R: number[] = [], I: number[] = [], c = [1, 0, -1, 0][s], d = [0, 1, 0, -1][s]
      out.forEach((o, r) => {
        for (let i = 0; i <= along; i++) {
          const a = HALF + o, t = ((i / along) * 2 - 1) * a, x = c * a - d * t, z = d * a + c * t
          P.push(x, this.deep(x, z), z); R.push(0, 1, 0)
          if (r && i) { const k = r * (along + 1) + i, p = k - along - 1; I.push(p - 1, p, k, p - 1, k, k - 1) }
        }
      })
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(R, 3)); g.setIndex(I)
      g.computeBoundingBox()
      const b = g.boundingBox!, q = this.add(g)
      Object.assign(q, { x0: b.min.x, z0: b.min.z, x1: b.max.x, z1: b.max.z, lo: b.min.y, hi: b.max.y })
      this.beyond.push(q)
    }
  }

  // ------------------------------------------------------------------ every frame

  /** Leaves out the slices nobody sees and whose shadow nobody sees. Also finds out whether any water is in the picture. `far`: the title, which looks out over the sea. Call after `Sight.look`. */
  see(far = false) {
    const sun = U.uSun.value, lo = WATER - 0.6, hi = WATER + 0.3
    let any = far
    for (const s of this.slices) {
      // a hill stands in the light of what lies behind it, as far as it is high
      const x = (-sun.x / sun.y) * Math.max(0, s.hi), z = (-sun.z / sun.y) * Math.max(0, s.hi)
      s.m.visible = Sight.box(s.x0 + Math.min(0, x), s.lo - 0.5, s.z0 + Math.min(0, z), s.x1 + Math.max(0, x), s.hi + 0.5, s.z1 + Math.max(0, z))
      if (!any && s.wet && s.m.visible) for (let k = 0; k < 4 && !any; k++) if (s.wet & (1 << k)) { const a = s.x0 + (k & 1) * 16, b = s.z0 + (k >> 1) * 16; any = Sight.box(a, lo, b, a + 16, hi, b + 16) }
    }
    for (const s of this.beyond) s.m.visible = far && this.mid.x === 0 && this.mid.y === 0
    this.water = any
  }

  /** Call every frame with the point the camera looks at. `zoom`: 1 is the usual distance of 62, 0.45 close, 1.9 far. */
  near(x: number, z: number, zoom: number, time: number, far = false) {
    const dt = this.time < 0 ? 0 : clamp(time - this.time, 0, 0.1)
    this.time = time
    if (far) this.go(0, 0); else this.go(x, z)
    // the camera looks from the south: there is more to see behind the point than before it
    const back = z - 5 * zoom
    this.near_.at.set(x, z - 1.5, 42, smooth(0.92, 0.62, zoom))
    this.wide.at.set(x, back, 104, smooth(2.1, 1.3, zoom))
    this.stones.at.set(x, back, 84, smooth(1.9, 1.3, zoom))
    for (const p of [this.near_, this.wide, this.stones]) p.m.visible = this.lush > 0 && p.at.w > 0.03
    this.hand.w = damp(this.hand.w, this.planning ? 1 : 0, 12, dt)
    if (this.hand.w < 0.004) this.hand.w = 0
    // wear, tilling and burns change slowly: a few times a second is enough
    if ((this.wait -= dt) > 0 || !(this.easing > 0 || this.burning || this.stale)) return
    this.wait = this.easing > 0 ? 0.05 : 0.25
    this.write(this.easing > 0 ? 0.05 : 0.25)
  }

  private write(dt: number) {
    const { cur, goal, till, tillGoal, trod, burn, done } = this
    if (this.easing > 0) {
      this.easing -= dt
      const k = this.easing <= 0 ? 1 : 1 - Math.exp((-4 / WEAR) * dt)
      for (let i = 0; i < cur.length; i++) { cur[i] += (goal[i] - cur[i]) * k; till[i] += (tillGoal[i] - till[i]) * k }
    }
    let hot = false
    if (this.burning) for (let i = 0; i < burn.length; i++) if (burn[i] > 0) { burn[i] = Math.max(0, burn[i] - dt / HEAL); hot = true }
    this.burning = hot; this.stale = false
    // what people have done is known for the square of Cổ Loa alone; where another piece lies in the window the ground is untouched
    for (let b = 0; b < SLICES; b++) for (let a = 0; a < SLICES; a++) {
      const home = this.lies[b * SLICES + a] === num(a - SLICES / 2, b - SLICES / 2)
      for (let z = b * PIECE; z < (b + 1) * PIECE; z++) for (let x = a * PIECE, i = z * W + x, j = i * 4; x < (a + 1) * PIECE; x++, i++, j += 4) {
        if (!home) { done[j] = done[j + 1] = done[j + 2] = 0; continue }
        const w = Math.max(cur[i], trod[i]); done[j] = w * 255; done[j + 1] = till[i] * 255; done[j + 2] = burn[i] * 255
      }
    }
    this.tWorn.needsUpdate = true
  }

  // ------------------------------------------------------------------ what people do to it

  /** Lays something soft on a map: `d(x, z)` is the distance from its middle part, `soft` how far it runs out. */
  private lay(to: Float32Array, x0: number, z0: number, x1: number, z1: number, soft: number, k: number, d: (x: number, z: number) => number) {
    const i0 = Math.max(0, Math.floor(x0 - soft + HALF)), i1 = Math.min(W - 1, Math.ceil(x1 + soft + HALF)), j0 = Math.max(0, Math.floor(z0 - soft + HALF)), j1 = Math.min(W - 1, Math.ceil(z1 + soft + HALF))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const v = k * smooth(soft, 0, d(i + 0.5 - HALF, j + 0.5 - HALF)), q = j * W + i
      if (v > to[q]) to[q] = v
    }
  }
  /** A way from one place to another: never quite straight, and always bent the same way between the same two. */
  private way(ax: number, az: number, bx: number, bz: number, wide: number, k: number) {
    const l = Math.hypot(bx - ax, bz - az)
    if (l < 1) return
    const n = Math.max(1, Math.round(l / 3)), nx = -(bz - az) / l, nz = (bx - ax) / l, s = hash1(ax * 3.1 + az * 7.7 + bx * 1.3 + bz * 2.9) * 2 - 1, bend = Math.min(3.2, l * 0.1) * s
    let px = ax, pz = az
    for (let i = 1; i <= n; i++) {
      const t = i / n, o = bend * Math.sin(Math.PI * t) + 0.5 * Math.sin(t * l * 0.35 + s * 9) * Math.sin(Math.PI * t), x = lerp(ax, bx, t) + nx * o, z = lerp(az, bz, t) + nz * o
      const ex = x - px, ez = z - pz, ee = ex * ex + ez * ez || 1, x0 = px, z0 = pz
      this.lay(this.goal, Math.min(px, x) - wide, Math.min(pz, z) - wide, Math.max(px, x) + wide, Math.max(pz, z) + wide, 1.6, k, (qx, qz) => {
        const u = clamp(((qx - x0) * ex + (qz - z0) * ez) / ee)
        return Math.hypot(qx - x0 - ex * u, qz - z0 - ez * u) - wide
      })
      px = x; pz = z
    }
  }

  /** Worn earth round everything that is lived in, ways between them, tilled earth under the fields. Call when buildings come or go; `snap` for a game just loaded. */
  works(list: Work[], snap = false) {
    this.goal.fill(0); this.tillGoal.fill(0)
    const homes: { x: number; z: number; r: number }[] = []
    let heart = false
    for (const b of list) {
      // what stands in the country is no part of this map
      if (b.kind === 'don') continue
      const info = WORK[b.kind], side = b.turn & 1, hw = (side ? info.d : info.w) * CELL / 2, hd = (side ? info.w : info.d) * CELL / 2
      const box = (to: Float32Array, grow: number, soft: number, k: number) => this.lay(to, b.x - hw - grow, b.z - hd - grow, b.x + hw + grow, b.z + hd + grow, soft, k, (x, z) => {
        const qx = Math.abs(x - b.x) - hw - grow + 0.9, qz = Math.abs(z - b.z) - hd - grow + 0.9
        return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - 0.9
      })
      if (b.kind === 'loi') {
        const r = 4 + b.level * 1.4; heart = true
        this.lay(this.goal, b.x - r, b.z - r, b.x + r, b.z + r, 5, 1, (x, z) => Math.hypot(x - b.x, z - b.z) - r + 1)
      } else if (b.kind === 'ruong') { box(this.tillGoal, 0.1, 0.9, 1); box(this.goal, 0.8, 1.2, 0.5) }
      else if (b.kind === 'luy') box(this.goal, 0.1, 1.5, b.level === 1 ? 0.62 : 0.8)
      else if (b.kind === 'chong' || b.kind === 'hoDau') box(this.goal, 0.2, 1.4, 0.75)
      else if (b.kind === 'cong') {
        const dx = side ? 1 : 0, dz = side ? 0 : 1
        box(this.goal, 0.4, 1.5, 0.95); this.way(b.x - dx * 6, b.z - dz * 6, b.x + dx * 6, b.z + dz * 6, 1.3, 0.9)
        homes.push({ x: b.x, z: b.z, r: 1 })
      } else { box(this.goal, 0.3, 2.2, 0.9); homes.push({ x: b.x, z: b.z, r: Math.min(hw, hd) }) }
    }
    // before it is lit the place for the fire is trodden bare already, and shows from afar
    if (!heart) this.lay(this.goal, -5, -5, 5, 5, 2.6, 0.7, (x, z) => Math.hypot(x, z) - 2.6)
    // each place is joined to the nearest that is already joined, and rather to one that lies toward the heart
    if (heart) {
      const net = [{ x: 0, z: 0, r: 4 }]
      while (homes.length) {
        let best = 1e9, a = 0, b = 0
        for (let i = 0; i < homes.length; i++) for (let j = 0; j < net.length; j++) {
          const d = Math.hypot(homes[i].x - net[j].x, homes[i].z - net[j].z) + 0.45 * Math.hypot(net[j].x, net[j].z)
          if (d < best) { best = d; a = i; b = j }
        }
        const h = homes.splice(a, 1)[0], t = net[b], l = Math.hypot(h.x - t.x, h.z - t.z)
        if (l < 46) this.way(h.x, h.z, t.x, t.z, t === net[0] ? 0.95 : 0.7, 0.9)
        net.push(h)
      }
    }
    // no way lies under water
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) if (this.goal[j * W + i] > 0) this.goal[j * W + i] *= smooth(-0.1, 0.35, this.land.y(i + 0.5 - HALF, j + 0.5 - HALF) - WATER)
    if (snap) { this.cur.set(this.goal); this.till.set(this.tillGoal); this.easing = 0; this.write(0) } else this.easing = WEAR * 1.6
  }

  /** Feet wear a way where nobody planned one: `k` is what one passing takes, about 0.01. Never quite bare. */
  tread(x: number, z: number, k: number) {
    const i0 = Math.floor(x + HALF - 0.5), j0 = Math.floor(z + HALF - 0.5)
    for (let j = j0; j < j0 + 2; j++) for (let i = i0; i < i0 + 2; i++) {
      if (i < 0 || j < 0 || i >= W || j >= W) continue
      const q = j * W + i, was = this.trod[q]
      this.trod[q] = Math.min(0.72, was + k * (1 - Math.abs(x + HALF - 0.5 - i)) * (1 - Math.abs(z + HALF - 0.5 - j)))
      if (((was * 24) | 0) !== ((this.trod[q] * 24) | 0)) this.stale = true
    }
  }

  /** Fire was here: black, with embers while it is fresh when `k` is near 1, grown over within a minute. */
  scorch(x: number, z: number, r: number, k: number) {
    this.lay(this.burn, x - r, z - r, x + r, z + r, r * 0.7 + 0.5, clamp(k), (px, pz) => Math.hypot(px - x, pz - z) - r * 0.55)
    this.burning = true
  }

  /** What the hand is about to put down: null when it is empty. `cells` are the cells it would cover, numbered cz*N+cx. */
  plan(p: Plan | null, cells: number[] | null) {
    this.planning = !!p
    if (!p) return                                             // the marks stay where they were and fade
    this.hand.x = p.x; this.hand.y = p.z; this.hand.z = 15
    const v = p.ok ? 1 : 2, was = this.marked, now = cells ?? NONE
    let same = was.length === now.length
    for (let i = 0; i < now.length && same; i++) same = was[i] === now[i] && this.cells[now[i]] === v
    if (same) return
    for (let i = 0; i < was.length; i++) this.cells[was[i]] = 0
    was.length = 0
    for (let i = 0; i < now.length; i++) if (now[i] >= 0 && now[i] < N * N) { this.cells[now[i]] = v; was.push(now[i]) }
    this.tCells.needsUpdate = true
  }
}
const NONE: number[] = []
const wrap = (v: number, n: number) => (((v + n / 2) % n) + n) % n
/** the place of a piece in the window, and a number of its own */
const spot = (i: number, j: number) => (((j + SLICES / 2) % SLICES + SLICES) % SLICES) * SLICES + (((i + SLICES / 2) % SLICES + SLICES) % SLICES)
const num = (i: number, j: number) => i * 4096 + j
// room to work in, so that nothing is made while the game runs
const HIGH = new Float32Array((CUT + 3) ** 2), SOFT = [0, 1].map(() => new Float32Array((CUT + 6) ** 2 * 7)), DIST = new Float32Array((PIECE + FAR * 2) ** 2), BED = new Float32Array((PIECE + FAR * 2) ** 2), STILL = new Uint8Array(CUT * CUT)

/** A tuft one unit high: blades leaning out from the middle, and a flower that most of them hide. `fine`: blades that bend. */
function tuft(blades: number, fine: boolean) {
  const P: number[] = [], R: number[] = [], B: number[] = [], I: number[] = [], rng = new Rng(fine ? 11 : 23)
  const v = (x: number, y: number, z: number, nx: number, nz: number, part: number, own: number) => { P.push(x, y, z); R.push(nx, 0, nz); B.push(part, own); return P.length / 3 - 1 }
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * TAU + rng.range(-0.4, 0.4), c = Math.cos(a), s = Math.sin(a), r = rng.range(0.03, fine ? 0.24 : 0.36), out = rng.range(0.12, 0.42), h = rng.range(0.62, 1), w = fine ? rng.range(0.034, 0.05) : rng.range(0.06, 0.085), own = rng.next()
    // the flat of the blade is turned a little, no two alike
    const t = a + Math.PI / 2 + rng.range(-0.7, 0.7), wx = Math.cos(t) * w, wz = Math.sin(t) * w
    const at = (k: number, y: number) => [c * (r + out * k), y * h, s * (r + out * k)] as const
    const [x0, y0, z0] = at(0, 0), [x2, y2, z2] = at(1, 1)
    const p = v(x0 - wx, y0, z0 - wz, c, s, 0, own), q = v(x0 + wx, y0, z0 + wz, c, s, 0, own)
    if (fine) {
      const [x1, y1, z1] = at(0.32, 0.58), m = v(x1 - wx * 0.8, y1, z1 - wz * 0.8, c, s, 0, own), n = v(x1 + wx * 0.8, y1, z1 + wz * 0.8, c, s, 0, own)
      I.push(p, q, m, q, n, m, m, n, v(x2, y2, z2, c, s, 0, own))
    } else I.push(p, q, v(x2, y2, z2, c, s, 0, own))
  }
  for (let i = 0; i < 2; i++) {
    const a = i * 1.6 + 0.4, w = fine ? 0.075 : 0.1, x = Math.cos(a) * w, z = Math.sin(a) * w, y = 1.05
    const p = v(-x, y, -z, 0, 0, 1, 0.5), q = v(0, y - 0.13, 0, 0, 0, 1, 0.5), r = v(x, y, z, 0, 0, 1, 0.5), t = v(0, y + 0.06, 0, 0, 0, 1, 0.5)
    I.push(p, q, t, q, r, t)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(R, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 2)); g.setIndex(I)
  return g
}

/** A stone with broken faces, one unit in radius */
function pebble() {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const k = 0.78 + 0.34 * hash1(Math.round(p.getX(i) * 50) + Math.round(p.getY(i) * 50) * 7.3 + Math.round(p.getZ(i) * 50) * 3.1)
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.72, p.getZ(i) * k)
  }
  g.deleteAttribute('uv'); g.computeVertexNormals()
  return g
}

/** For whoever sets up the light: how wide the sun's square should be at this distance of the camera. */
export const sunSpan = (dist: number) => clamp(dist * 0.72, 30, 80)
