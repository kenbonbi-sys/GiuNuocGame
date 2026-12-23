/**
 * The envoy of Lạc Long Quân: a dragon of the Lý dynasty. No horns, no bulk: a golden serpent whose body runs in
 * perfectly even curves that grow smaller toward the tail, a long flame rising from its snout, a mane that streams
 * back in parallel waves, the old S of thunder and rain on its brow, three claws on each foot, a pearl in its jaws.
 *
 * The body is a chain laid along a curve in space. Its bends always lie flat to the play camera, the way a carver lays
 * them on the stone, and the chain keeps its true length, so when the bends deepen the tail is drawn in.
 */
import * as THREE from 'three'
import { Geo } from '../../render/geo.ts'
import type { PalName } from '../../render/palette.ts'
import { addInstanceAttr, uber } from '../../render/uber.ts'
import type { DragonPuppet } from '../types.ts'
import { SPELL_T } from '../../core/data.ts'
import { TAU, clamp, lerp, smooth } from '../../core/math.ts'
import { add, band, blade, key, lock, loft, skin, stroke, swirl, type Surf, type Track, type V3 } from './kit.ts'

const SEGS = 256
const LENGTH = 158                 // along the bends
/** toward the play camera (pitch 0.92), and the way its back leans: up, and a little into the picture */
const VIEW = new THREE.Vector3(0, Math.sin(0.92), Math.cos(0.92))
const BACK = new THREE.Vector3(0, 0.92, -0.39).normalize()
/** sea height the flight path was drawn for */
const SEA = 2.4

// ---------------------------------------------------------------- the flight
/** Out of the sea on the right, up and round behind the island, down the left side, across the front to the water, a swoop, and away over the village. */
const FLIGHT: V3[] = [
  [41, -4, 25], [38.8, 5, 21.5], [33.5, 14, 12.5], [26, 19.5, 0.5], [16, 21.5, -11.5], [1, 21.6, -18.5], [-13, 20.2, -14], [-19.8, 18.4, -1.5],
  [-16.2, 16.8, 11.5], [-6.5, 15.4, 20], [4, 13, 26], [11, 9.6, 30.6], [13.5, 7.3, 32.8], [17, 5.9, 36], [21.6, 8.2, 36.4], [22.8, 15, 32],
  [16.5, 22, 25], [4.5, 26.8, 16], [-11, 30, 5.5], [-32, 36, -8], [-62, 47, -26], [-100, 62, -48], [-150, 84, -76],
]
const STEP = 0.5
/** Points of the path every STEP units, with the direction its bends swing in. Straight on beyond both ends. */
class Flight {
  readonly n: number
  readonly drink: [number, number]
  private p: Float32Array
  private b: Float32Array
  private t0 = new THREE.Vector3()
  private t1 = new THREE.Vector3()
  constructor() {
    const c = new THREE.CatmullRomCurve3(FLIGHT.map(q => new THREE.Vector3(...q)), false, 'centripetal')
    c.arcLengthDivisions = 1200
    const L = c.getLength(), n = (this.n = Math.floor(L / STEP)), T = new THREE.Vector3(), q = new THREE.Vector3()
    this.p = new Float32Array((n + 1) * 3); this.b = new Float32Array((n + 1) * 3)
    const best = [9e9, 9e9], at = [0, 0]
    for (let i = 0; i <= n; i++) {
      c.getPointAt(i / n, q); c.getTangentAt(i / n, T)
      q.toArray(this.p, i * 3)
      if (!i) this.t0.copy(T)
      if (i === n) this.t1.copy(T)
      for (const [k, w] of [FLIGHT[11], FLIGHT[12]].entries()) { const d = (q.x - w[0]) ** 2 + (q.y - w[1]) ** 2 + (q.z - w[2]) ** 2; if (d < best[k]) { best[k] = d; at[k] = i } }
      T.cross(VIEW).normalize().toArray(this.b, i * 3)
    }
    this.drink = [at[0] * STEP, at[1] * STEP]
  }
  get length() { return this.n * STEP }
  at(u: number, out: THREE.Vector3, side: THREE.Vector3) {
    const x = clamp(u / STEP, 0, this.n), i = Math.min(this.n - 1, Math.floor(x)), f = x - i, k = i * 3, P = this.p, B = this.b
    out.set(lerp(P[k], P[k + 3], f), lerp(P[k + 1], P[k + 4], f), lerp(P[k + 2], P[k + 5], f))
    side.set(lerp(B[k], B[k + 3], f), lerp(B[k + 1], B[k + 4], f), lerp(B[k + 2], B[k + 5], f))
    if (u < 0) out.addScaledVector(this.t0, u)
    else if (u > this.length) out.addScaledVector(this.t1, u - this.length)
  }
}
/** Hermite track: [time, value, speed] */
function glide(t: number, k: readonly (readonly [number, number, number])[]) {
  let i = 1
  while (i < k.length - 1 && t > k[i][0]) i++
  const [a, va, sa] = k[i - 1], [b, vb, sb] = k[i], h = b - a, x = clamp((t - a) / h), y = 1 - x
  return va * (1 + 2 * x) * y * y + sa * h * x * y * y + vb * x * x * (3 - 2 * x) - sb * h * x * x * y
}

// ---------------------------------------------------------------- body
/** thickness along the body: a slim neck, full chest, then an even taper to a thread */
const GIRTH: Track = [[0, 0.86], [4, 0.84], [22, 1.16], [60, 1.1], [120, 0.66], [150, 0.3], [LENGTH, 0.16]]
/** One ring of the body, one unit long. Scaled by the girth. */
function ring(g: Geo, mark: boolean) {
  const S: Surf = (u, v) => [Math.sin(v * TAU), Math.cos(v * TAU), u - 0.5]
  skin(g, S, 1, 10, (_u, v) => (v > 0.4 && v < 0.6 ? 'son' : 'vang'), {})
  if (mark) band(g, S, [[0.12, -0.36], [0.12, 0], [0.12, 0.36]], [[0.62, -0.36], [0.62, 0], [0.62, 0.36]], 'dong', { seg: 8, lift: 0.03, line: 0.6 })
  // the ridge: one low flame on every ring
  g.tris([0, 0.9, 0.62, 0, 1.62, -0.62, 0, 0.9, -0.5], 'son', { line: 0.8 })
}
function tailTip(g: Geo) {
  for (const [y, z, w] of [[0.9, -3.4, 0.5], [-0.7, -2.6, 0.38], [0.1, -4.4, 0.5]]) blade(g, [[0, 0, 0.3], [0, y * 0.35, z * 0.4], [0, y * 1.1, z * 0.75], [0, y * 0.7, z]], lock(w, 0.35, 0.4), 0.08, [0, 1, 0], 'son', { seg: 6, anim: (_x, _y, q) => [0, 0.05 * -q, 0, q * 1.3] })
}

// ---------------------------------------------------------------- legs
/** Thin leg folded back in flight, a tuft at the elbow, three claws. Body frame: +z is forward, +y its back. */
function leg(g: Geo, s: number, hind: boolean) {
  const k = hind ? -0.5 : 0.35
  g.tube([[0, 0.1, 0.35], [s * 0.45, -0.35, -0.35], [s * 0.72, -0.85, -1.25]], t => 0.56 - 0.24 * t, 'vang', { seg: 6, rad: 7 })
  g.tube([[s * 0.72, -0.85, -1.25], [s * 0.95, -1.6, -0.7 + k * 0.6], [s * 1.05, -2.45, k]], t => 0.33 - 0.12 * t, 'vang', { seg: 5, rad: 6 })
  g.sphere(0.36, 7, 5, 'vang', { p: [s * 1.06, -2.62, k + 0.12], s: [0.9, 0.7, 1.15] })
  for (const [x, z] of [[-0.42, 0.75], [0, 1.0], [0.42, 0.75]])
    blade(g, [[s * 1.06 + x * 0.4, -2.6, k + 0.3], [s * 1.06 + x, -2.55, k + 0.25 + z * 0.7], [s * 1.06 + x * 1.25, -3.05, k + 0.25 + z * 1.15]], t => 0.17 * (1 - t * 0.85), t => 0.15 * (1 - t * 0.85), [1, 0, 0], t => (t > 0.45 ? 'trang' : 'vang'), { seg: 4 })
  for (const [y, z] of [[0.5, -1.9], [-0.15, -2.2]])
    blade(g, [[s * 0.72, -0.8, -1.2], [s * 0.8, -0.75 + y * 0.5, -1.4 + z * 0.4], [s * 0.85, -0.85 + y, -1.3 + z]], lock(0.2, 0.3, 0.5), 0.05, [0, 1, 0], 'son', { seg: 5, anim: (_x, _y, q) => { const d = clamp(-1.2 - q); return [0, 0.12 * d, 0, q * 2.2] } })
}

// ---------------------------------------------------------------- head: +z forward, +y up, the neck joins at the origin
const SKULL = loft([
  { p: [0, 0, -0.7], w: 0.82, h: 0.84, d: 0.84 }, { p: [0, 0.12, 0.25], w: 1.04, h: 1.0, d: 0.66 }, { p: [0, 0.16, 1.15], w: 1.04, h: 0.94, d: 0.34 },
  { p: [0, 0.1, 2.05], w: 0.74, h: 0.66, d: 0.2 }, { p: [0, 0.18, 2.95], w: 0.54, h: 0.48, d: 0.18 }, { p: [0, 0.52, 3.7], w: 0.44, h: 0.4, d: 0.24 }, { p: [0, 1.12, 4.1], w: 0.26, h: 0.26, d: 0.22 },
])
const JAW = loft([
  { p: [0, -0.05, -0.2], w: 0.78, h: 0.1, d: 0.42 }, { p: [0, -0.1, 0.9], w: 0.64, h: 0.05, d: 0.4 }, { p: [0, -0.06, 1.9], w: 0.46, h: 0.05, d: 0.3 },
  { p: [0, 0.18, 2.75], w: 0.33, h: 0.05, d: 0.22 }, { p: [0, 0.62, 3.15], w: 0.16, h: 0.05, d: 0.12 },
])
const PEARL: V3 = [0, -0.62, 2.35]
/** A tongue of flame with a gold heart. Lies in the plane x = 0. */
function flame(g: Geo, pts: V3[], w: number, c: PalName, heart: PalName | null, seg = 8) {
  const y0 = pts[0][1], z0 = pts[0][2]
  const an = (_x: number, y: number, z: number): [number, number, number, number] => { const d = Math.hypot(y - y0, z - z0); return [0.02 * d, 0.012 * d, 0.055 * d, -d * 0.9] }
  blade(g, pts, lock(w, 0.4, 0.55), 0.1, [0, 0, 1], c, { seg, anim: an })
  if (heart) blade(g, pts.map((p, i) => (i === pts.length - 1 ? add(p, [0, -0.7, 0]) : p)), lock(w * 0.42, 0.4, 0.5), 0.17, [0, 0, 1], heart, { seg, anim: an, line: 0.6 })
}
function skull(g: Geo) {
  skin(g, SKULL, 12, 14, (u, v) => (v > 0.36 && v < 0.64 && u > 0.3 ? 'sonSam' : 'vang'), { cap1: 0.12, capSeg: 1 })
  // the crest: one long flame off the curled lip, swaying back over the brow, with smaller tongues along it
  flame(g, [[0, 0.9, 3.95], [0, 1.9, 4.75], [0, 3.1, 4.45], [0, 4.3, 4.75], [0, 5.9, 3.9]], 0.72, 'son', 'vang', 10)
  flame(g, [[0, 1.5, 4.35], [0, 2.3, 3.75], [0, 3.1, 3.5], [0, 3.9, 2.8]], 0.4, 'son', 'dong', 6)
  flame(g, [[0, 1.0, 3.3], [0, 1.6, 2.95], [0, 2.1, 2.5], [0, 2.7, 1.8]], 0.34, 'son', null, 5)
  flame(g, [[0, 2.6, 4.6], [0, 3.2, 5.2], [0, 4.0, 5.35], [0, 4.7, 5.8]], 0.3, 'son', null, 5)
  // thunder and rain: the double curl on the brow
  swirl(g, SKULL, [0.27, 0.052], 0.3, 1.1, 0.1, 'son', { from: 3.0, line: 0.6, lift: 0.03 })
  swirl(g, SKULL, [0.37, -0.052], 0.3, 1.1, 0.1, 'son', { from: 0, line: 0.6, lift: 0.03 })
  for (const s of [1, -1]) {
    // big round eye, rimmed in red, under a brow of two flames
    g.sphere(0.4, 10, 7, 'trang', { p: [s * 0.78, 0.72, 1.4], s: [0.8, 1, 1] })
    g.sphere(0.22, 8, 5, 'muc', { p: [s * 1.02, 0.72, 1.48], s: [0.55, 1, 1], line: 0.5 })
    g.torus(0.41, 0.09, 12, 4, 'son', { p: [s * 0.86, 0.72, 1.4], r: [0, s * 1.4, 0], flat: false })
    blade(g, [[s * 0.7, 1.0, 1.95], [s * 0.92, 1.3, 1.45], [s * 1.02, 1.36, 0.75], [s * 1.12, 1.75, 0.05]], lock(0.22, 0.35, 0.5), 0.09, [0, 1, 0.2], 'dong', { seg: 6 })
    blade(g, [[s * 0.85, 1.05, 1.0], [s * 1.12, 1.2, 0.4], [s * 1.25, 1.35, -0.5]], lock(0.17, 0.35, 0.5), 0.08, [0, 1, 0.2], 'son', { seg: 5 })
    // small leaf ears
    blade(g, [[s * 0.86, 0.55, 0.35], [s * 1.5, 0.75, -0.1], [s * 1.95, 1.05, -0.85]], lock(0.32, 0.4, 0.5), 0.07, [0, 1, 0.3], 'vang', { seg: 5 })
    // nostril curl, lip line, teeth, and the long tusk that bends back along the lip
    swirl(g, SKULL, [0.78, 0.13 * s], 0.22, 0.9, 0.08, 'son', { from: s > 0 ? 0.6 : 3.7, hand: s as 1 | -1, line: 0.5, lift: 0.03 })
    stroke(g, SKULL, [[0.96, 0.3 * s], [0.78, 0.335 * s], [0.55, 0.34 * s], [0.3, 0.33 * s]], 0.13, 'son', { seg: 9, lift: 0.03, line: 0.6 })
    for (const [u, h] of [[0.86, 0.26], [0.7, 0.3], [0.62, 0.26], [0.54, 0.3], [0.46, 0.24]] as const) { const p = SKULL(u, 0.36 * s); g.cone(0.085, h, 4, 'trang', { p: [p[0], p[1] + 0.03, p[2]], r: [Math.PI, 0, 0], line: 0.4 }) }
    g.tube([[s * 0.36, 0.1, 3.05], [s * 0.6, -0.5, 3.25], [s * 0.78, -0.55, 2.6], [s * 1.0, 0.1, 2.0], [s * 1.25, 0.35, 1.2]], t => 0.12 * (1 - t * 0.85), 'trang', { seg: 9, rad: 5 })
    // flames at the corner of the mouth
    for (const [y, z, l] of [[-0.25, 0.75, 1.9], [-0.55, 0.45, 1.6], [0.1, 0.55, 1.5]]) blade(g, [[s * 0.85, y, z], [s * 1.2, y - 0.12, z - l * 0.4], [s * 1.18, y + 0.12, z - l * 0.75], [s * 1.35, y + 0.02, z - l]], lock(0.2, 0.3, 0.5), 0.07, [0, 1, 0], 'dong', { seg: 5, line: 0.8 })
  }
}
function jaw(g: Geo) {
  skin(g, JAW, 8, 10, (_u, v) => (v < 0.24 || v > 0.76 ? 'sonSam' : 'vang'), { cap1: 0.06, capSeg: 1 })
  for (const s of [1, -1]) {
    stroke(g, JAW, [[0.97, 0.27 * s], [0.7, 0.28 * s], [0.4, 0.28 * s], [0.1, 0.28 * s]], 0.11, 'son', { seg: 7, lift: 0.025, line: 0.6 })
    for (const [u, h] of [[0.84, 0.3], [0.68, 0.5], [0.52, 0.24], [0.38, 0.24]] as const) { const p = JAW(u, 0.22 * s); g.cone(0.085, h, 4, 'trang', { p: [p[0] * 0.95, p[1] - 0.02, p[2]], line: 0.4 }) }
  }
  // the tongue curls up round the pearl
  blade(g, [[0, 0.05, 0.4], [0, 0.16, 1.3], [0, 0.1, 2.2], [0, 0.55, 2.95], [0, 1.1, 2.9]], lock(0.3, 0.35, 0.8), 0.07, [1, 0, 0], 'son', { seg: 8, line: 0.7 })
}
function pearl(g: Geo) {
  g.sphere(0.6, 14, 9, 'linh', {})
  for (let i = 0; i < 3; i++) { const a = -0.6 + i * 0.6, c = Math.sin(a), s = Math.cos(a); blade(g, [[0, s * 0.5, c * 0.5], [0, s * 0.95, c * 0.95 - 0.05], [0, s * 1.35, c * 1.1 - 0.35]], lock(0.2, 0.3, 0.6), 0.04, [0, -c, s], 'linh', { seg: 4, anim: (_x, y, z) => [0.06, 0, 0.1 * Math.hypot(y, z), y * 3 + i] }) }
}
/** One piece of a lock of the mane, one unit long along +z, flat across x. */
function strand(g: Geo, c: PalName) { blade(g, [[0, 0, 0.62], [0, 0, 0], [0, 0, -0.62]], 1, 0.42, [0, 1, 0], c, { seg: 1, line: 0.8 }) }

/** locks of the mane: angle round the neck from the crown, where they start, length, width, height they stream at */
const MANE = [
  [0, 0.0, 12.5, 0.44, 1.5], [0.5, 0.3, 11.5, 0.4, 1.15], [-0.5, 0.3, 11.5, 0.4, 1.15], [1.0, 0.7, 10, 0.36, 0.95], [-1.0, 0.7, 10, 0.36, 0.95],
  [1.5, 1.0, 8, 0.3, 0.75], [-1.5, 1.0, 8, 0.3, 0.75], [2.7, 0.2, 6, 0.26, 0.8], [-2.7, 0.2, 6, 0.26, 0.8], [3.14, 0, 7.5, 0.3, 1.0],
] as const
const LINKS = 11

export function makeDragon(): DragonPuppet {
  const group = new THREE.Group(), mat = uber(), matI = uber({ id: mat.uniforms.uId.value })
  const mesh = (f: (g: Geo) => void, parent: THREE.Object3D, p?: V3) => {
    const g = new Geo(); f(g)
    const m = new THREE.Mesh(g.build(), mat)
    if (p) m.position.set(...p)
    m.frustumCulled = false
    parent.add(m)
    return m
  }
  const many = (f: (g: Geo) => void, n: number) => {
    const g = new Geo(); f(g)
    const m = new THREE.InstancedMesh(g.build(), matI, n)
    m.frustumCulled = false
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    const ctl = addInstanceAttr(m)
    group.add(m)
    return { m, ctl }
  }
  const EVERY = 6, marked = Math.floor((SEGS - 1) / EVERY) + 1
  const plain = many(g => ring(g, false), SEGS - marked), striped = many(g => ring(g, true), marked)
  const red = many(g => strand(g, 'son'), LINKS * MANE.filter((_, i) => i % 2 === 0).length), gold = many(g => strand(g, 'dong'), LINKS * MANE.filter((_, i) => i % 2 === 1).length)
  const head = new THREE.Group(), jawG = new THREE.Group()
  group.add(head); head.add(jawG); jawG.position.set(0, -0.32, 0.42)
  mesh(skull, head); mesh(jaw, jawG)
  const mPearl = mesh(pearl, head, PEARL), mTip = mesh(tailTip, group)
  const legs = ([[15, 1, 0], [18, -1, 0], [50, 1, 1], [53, -1, 1]] as const).map(([at, s, hind]) => ({ at, s, m: mesh(g => leg(g, s, !!hind), group) }))

  // ---- constant along the body: distance from the head, thickness, phase of the bends
  const fly = new Flight(), at = new Float32Array(SEGS + 1), rad = new Float32Array(SEGS + 1), ph = new Float32Array(SEGS + 1)
  let sum = 0
  for (let j = 0; j <= SEGS; j++) { at[j] = sum; sum += 0.34 + 0.42 * (key((j / SEGS) * LENGTH, GIRTH) / 1.16) }
  const wave = (s: number) => lerp(17, 7.5, smooth(0, 1, s / LENGTH))
  for (let j = 0; j <= SEGS; j++) { at[j] *= LENGTH / sum; rad[j] = key(at[j], GIRTH); if (j) ph[j] = ph[j - 1] + (TAU * (at[j] - at[j - 1])) / wave(at[j]) }
  const [D0, D1] = fly.drink, DRINK_T = 1.7
  const when = [[0, -5, 62], [0.75, D0 * 0.52, 98], [1.3, D0 * 0.92, 46], [DRINK_T, D0, 2.2], [5.25, D1, 1.4], [SPELL_T.rong.end, fly.length, 190]] as const

  const P = Array.from({ length: SEGS + 2 }, () => new THREE.Vector3()), F = Array.from({ length: SEGS + 1 }, () => new THREE.Vector3()), D = Array.from({ length: SEGS + 1 }, () => new THREE.Vector3())
  const c = new THREE.Vector3(), b = new THREE.Vector3(), x = new THREE.Vector3(), q = new THREE.Vector3(), q2 = new THREE.Vector3(), M = new THREE.Matrix4(), sc = new THREE.Vector3()
  let clock = 0

  const puppet: DragonPuppet = {
    group, mouth: new THREE.Vector3(), drink: 0,
    update(dt, k, waterY) {
      clock += dt
      const t = k * SPELL_T.rong.end, h = glide(t, when)
      const drink = (puppet.drink = key(k, [[0.17, 0], [0.26, 1], [0.745, 1], [0.79, 0]]))
      // ---- lay the chain: the heading swings evenly to both sides of the path, so every bend is the same curve
      const flow = (h / 0.76) * (TAU / wave(0)) + t * 1.5, deep = 0.28 * smooth(0.3, 0.72, k) * (1 - smooth(0.78, 0.86, k))
      let u = h, v = 0
      for (let j = 0; j <= SEGS + 1; j++) {
        const i = Math.min(j, SEGS), s = at[i], w = smooth(D0 - 24, D0 - 5, u) * (1 - smooth(D1 + 6, D1 + 22, u))
        fly.at(u, c, b)
        P[j].copy(c).addScaledVector(b, v)
        P[j].y += (waterY - SEA) * w
        const ds = i < SEGS ? at[i + 1] - at[i] : 0.3
        const swing = (0.98 + deep * smooth(8, 26, s) * (1 - smooth(60, 100, s))) * smooth(1.5, 13, s), a = swing * Math.sin(ph[i] - flow)
        u -= Math.cos(a) * ds
        v = (v + Math.sin(a) * ds) * (1 - 0.012 * ds)
      }
      for (let j = 0; j <= SEGS; j++) {
        F[j].subVectors(P[j], P[j + 1]).normalize()
        D[j].copy(BACK).addScaledVector(F[j], -BACK.dot(F[j])).normalize()
      }
      // ---- dress it: gulps of water run down the throat, and at the very end it burns away from the tail
      const out = smooth(0.9, 1, k)
      let np = 0, ns = 0
      for (let j = 0; j < SEGS; j++) {
        const s = at[j], gulp = Math.max(0, Math.cos((TAU * (s - t * 15)) / 9)) ** 5 * drink * smooth(1, 4, s) * (1 - smooth(20, 44, s))
        const r = lerp(rad[j], rad[j + 1], 0.5) * (1 + 0.42 * gulp), len = at[j + 1] - at[j]
        x.crossVectors(D[j], F[j])
        M.makeBasis(x, D[j], F[j]).scale(sc.set(r, r, len + r * 0.34)).setPosition(q.addVectors(P[j], P[j + 1]).multiplyScalar(0.5))
        const o = j % EVERY ? plain : striped, i = j % EVERY ? np++ : ns++
        o.m.setMatrixAt(i, M)
        o.ctl.setXYZW(i, 0, j * 0.7, 0, clamp(out * 1.7 - (1 - s / LENGTH) * 0.7))
      }
      const frame = (o: THREE.Object3D, s: number, r: number) => {
        let j = 0
        while (j < SEGS - 1 && at[j + 1] < s) j++
        x.crossVectors(D[j], F[j])
        o.quaternion.setFromRotationMatrix(M.makeBasis(x, D[j], F[j]))
        o.position.copy(P[j]); o.scale.setScalar(r)
        return j
      }
      for (const L of legs) {
        const j = frame(L.m, L.at, 1.12)
        x.crossVectors(D[j], F[j])
        L.m.position.addScaledVector(x, L.s * rad[j] * 0.62).addScaledVector(D[j], -rad[j] * 0.45)
        L.m.rotateX(0.22 * Math.sin(clock * 2.6 + L.at))
      }
      frame(mTip, LENGTH, 0.9)

      // ---- head: steady while the body swings, it looks where the path goes
      q.subVectors(P[0], P[5]).normalize()
      fly.at(h + 2.2, c, b); q2.copy(c); fly.at(h, c, b); q2.sub(c).normalize()
      q.lerp(q2, 0.7).normalize()
      q2.copy(BACK).addScaledVector(q, -BACK.dot(q)).normalize()
      x.crossVectors(q2, q)
      head.quaternion.setFromRotationMatrix(M.makeBasis(x, q2, q))
      head.position.copy(P[0])
      const sip = drink * Math.sin(t * 10.5)
      head.rotateX(-0.12 * drink + 0.035 * sip); head.rotateZ(0.06 * Math.sin(clock * 1.3))
      jawG.rotation.x = lerp(0.42 + 0.05 * Math.sin(clock * 2), 0.78 + 0.07 * sip, drink)
      mPearl.scale.setScalar(1 + 0.16 * drink + 0.1 * sip)
      mPearl.rotation.x = -0.25 * drink
      mat.uniforms.uA.value.set(0, (clock * 5.5) % TAU, 1e-6, clamp(out * 1.7 - 0.7))

      // ---- mane: every lock follows the neck and streams above it, all of them in the same slow wave
      let nr = 0, ng = 0
      MANE.forEach(([a, s0, L, w, high], i) => {
        const o = i % 2 ? gold : red, sa = Math.sin(a), ca = Math.cos(a)
        let j = 0
        for (let e = 0; e <= LINKS; e++) {
          const f = e / LINKS, s = s0 + f * L
          while (j < SEGS - 1 && at[j + 1] < s) j++
          const m = (s - at[j]) / (at[j + 1] - at[j]), lift = rad[j] * 0.8 + high * smooth(0, 0.55, f) + 0.55 * f * Math.sin(f * 9.5 - clock * 5 + i * 0.35)
          x.crossVectors(D[j], F[j])
          c.lerpVectors(P[j], P[j + 1], m).addScaledVector(D[j], ca * lift).addScaledVector(x, sa * lift * 0.85)
          if (e) {
            q.subVectors(q2, c)
            const len = q.length(); q.divideScalar(len)
            b.copy(D[j]).multiplyScalar(ca).addScaledVector(x, sa)
            x.crossVectors(b, q).normalize(); b.crossVectors(q, x)
            const g = w * Math.max(0.05, Math.sin(Math.PI * clamp(0.18 + f * 0.8)) ** 0.8)
            M.makeBasis(x, b, q).scale(sc.set(g * 0.5, g, len)).setPosition(q2.lerp(c, 0.5))
            const n = i % 2 ? ng++ : nr++
            o.m.setMatrixAt(n, M)
            o.ctl.setXYZW(n, 0, 0, 0, clamp(out * 1.7 - 0.65))
          }
          q2.copy(c)
        }
      })
      for (const o of [plain, striped, red, gold]) { o.m.instanceMatrix.needsUpdate = true; o.ctl.needsUpdate = true }

      head.updateMatrix()
      puppet.mouth.set(0, -0.75, 3.0).applyMatrix4(head.matrix)
    },
  }
  return puppet
}
