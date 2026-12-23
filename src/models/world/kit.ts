/**
 * Joinery for the village: timber, bamboo, leaves, tiled and thatched roofs, drum ornament.
 * Everything here adds parts to a Geo. Lengths are world units, angles radians, angle 0 looks to +z.
 */
import * as THREE from 'three'
import { Geo, type PartOpts } from '../../render/geo.ts'
import type { PalName } from '../../render/palette.ts'
import { Rng, TAU, lerp } from '../../core/math.ts'
import type { V3 } from '../types.ts'

export { Geo, Rng, TAU, lerp }
export type { PalName, PartOpts, V3 }
export type Sway = NonNullable<PartOpts['anim']>
type Num = number | ((t: number) => number)
const val = (f: Num, t: number) => (typeof f === 'number' ? f : f(t))

// ---- vectors
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mix = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/** Point on a circle seen from above. */
export const polar = (r: number, a: number, y = 0): V3 => [Math.sin(a) * r, y, Math.cos(a) * r]
const UP: V3 = [0, 1, 0]

/** Repeat `f` n times round the y axis. */
export function around(g: Geo, n: number, f: (g: Geo, i: number) => void, a0 = 0) {
  for (let i = 0; i < n; i++) g.at([0, 0, 0], () => f(g, i), [0, a0 + (i / n) * TAU, 0])
}
/** Run `f` as it is and once more mirrored left to right. */
export function both(g: Geo, f: (g: Geo, s: number) => void) {
  g.at([0, 0, 0], () => f(g, 1)).at([0, 0, 0], () => f(g, -1), [0, 0, 0], [-1, 1, 1])
}
/** Wind for tall things: grows with the square of height. */
export const wind = (k: number, h: number, ph = 0): Sway => (_x, y) => {
  const t = Math.max(0, y / h)
  return [k * t * t, 0, k * 0.5 * t * t, ph]
}

// ---- solids
/** Straight round member from a to b. */
export function rod(g: Geo, a: V3, b: V3, r0: number, r1: number, seg: number, c: PalName, o: PartOpts & { cap?: boolean } = {}) {
  const d = new THREE.Vector3(...sub(b, a)), l = d.length()
  const c3 = new THREE.CylinderGeometry(r1, r0, l, seg, 1, !o.cap)
  c3.translate(0, l / 2, 0)
  c3.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  c3.translate(...a)
  return g.add(c3, c, { flat: false, ...o })
}

/** Skin over closed loops of equal length. Winding is fixed from the volume, so loops may run either way. */
export function loft(g: Geo, rings: V3[][], c: PalName, o: PartOpts & { open?: boolean } = {}) {
  const n = rings[0].length, P: V3[] = rings.flat(), idx: number[] = []
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n)
    idx.push(a, b, a + n, b, b + n, a + n)
  }
  if (!o.open) for (const e of [0, rings.length - 1]) {
    const R = rings[e], m = P.push([0, 1, 2].map(k => R.reduce((s, p) => s + p[k], 0) / n) as V3) - 1
    for (let j = 0; j < n; j++) { const a = e * n + j, b = e * n + ((j + 1) % n); e ? idx.push(a, b, m) : idx.push(b, a, m) }
  }
  const q = P[0]
  let vol = 0
  for (let i = 0; i < idx.length; i += 3) {
    const a = sub(P[idx[i]], q), b = sub(P[idx[i + 1]], q), d = sub(P[idx[i + 2]], q), k = cross(a, b)
    vol += k[0] * d[0] + k[1] * d[1] + k[2] * d[2]
  }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return g.add(geo, c, { flat: false, ...o })
}

/** Rings for an animal body: ellipses strung along z. Each is [z, y, rx, ry]. */
export const hull = (secs: [number, number, number, number][], seg: number): V3[][] =>
  secs.map(([z, y, rx, ry]) => Array.from({ length: seg }, (_, j): V3 => {
    const a = ((j + 0.5) / seg) * TAU
    return [Math.cos(a) * rx, y + Math.sin(a) * ry, z]
  }))

/** Square-cut timber bent along a path; the path runs along the middle of its underside. */
export function beam(g: Geo, path: V3[], w: Num, h: Num, c: PalName, o: PartOpts & { up?: V3 } = {}) {
  const n = path.length - 1
  return loft(g, path.map((p, i) => {
    const t = i / n, d = unit(sub(path[Math.min(i + 1, n)], path[Math.max(i - 1, 0)]))
    const s = unit(cross(d, o.up ?? UP)), u = cross(s, d), W = val(w, t) / 2, H = val(h, t)
    return [add(p, s, -W), add(p, s, W), add(add(p, s, W), u, H), add(add(p, s, -W), u, H)]
  }), c, { flat: true, ...o })
}

/** Quads over a grid of points: columns run right, rows run up, front toward the viewer. */
export function sheet(g: Geo, grid: V3[][], c: PalName, o: PartOpts = {}) {
  const w = grid[0].length, idx: number[] = []
  for (let i = 0; i + 1 < grid.length; i++) for (let j = 0; j + 1 < w; j++) {
    const a = i * w + j
    idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(grid.flat(2), 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return g.add(geo, c, o)
}

/** Outline in x,y filled as one flat face looking to +z (no thickness). */
export function flat(g: Geo, outline: [number, number][], c: PalName, o?: PartOpts) {
  return g.add(new THREE.ShapeGeometry(new THREE.Shape(outline.map(p => new THREE.Vector2(...p)))), c, o)
}

/** Pyramid of `n` sides from `p` along `dir`: thorns, beaks, stamens. Costs n triangles. */
export function spike(g: Geo, p: V3, dir: V3, r: number, len: number, n: number, c: PalName, o?: PartOpts) {
  const d = unit(dir), s = Math.abs(d[1]) > 0.97 ? [1, 0, 0] as V3 : unit(cross(d, UP)), u = cross(s, d), t: number[] = [], tip = add(p, d, len)
  const at = (i: number): V3 => { const a = (i / n) * TAU; return add(add(p, s, Math.cos(a) * r), u, Math.sin(a) * r) }
  for (let i = 0; i < n; i++) t.push(...at(i), ...at(i + 1), ...tip)
  g.tris(t, c, o)
}

const round8 = (r: number) => { const o = new THREE.OctahedronGeometry(r, 0); o.setAttribute('normal', o.attributes.position.clone()); return o }
/** The smallest thing that still looks round: eight triangles. Eyes, topknots, pebbles, lamps far off. */
export const bead = (g: Geo, p: V3, r: number, c: PalName, o?: PartOpts) => g.add(round8(r), c, { p, flat: false, ...o })

/**
 * Strip along a path, creased down the middle: feathers, banana leaves, streamers. `cup` lowers the edges by that part
 * of the half width. The right half may take a second colour, so the ink finds the rib by itself.
 */
export function blade(g: Geo, path: V3[], w: Num, c: PalName, o: PartOpts & { c2?: PalName; up?: V3; cup?: number } = {}) {
  const n = path.length - 1, cup = o.cup ?? 0.35, left: number[] = [], right: number[] = []
  const e = path.map((p, i) => {
    const d = unit(sub(path[Math.min(i + 1, n)], path[Math.max(i - 1, 0)])), s = unit(cross(d, o.up ?? UP)), u = cross(s, d), W = val(w, i / n) / 2
    return { p, W, r: add(add(p, s, W), u, -cup * W), l: add(add(p, s, -W), u, -cup * W) }
  })
  for (let i = 0; i < n; i++) {
    const a = e[i], b = e[i + 1]
    if (a.W > 0) { right.push(...a.p, ...a.r, ...b.r); left.push(...a.p, ...b.l, ...a.l) }
    if (b.W > 0) { right.push(...a.p, ...b.r, ...b.p); left.push(...a.p, ...b.p, ...b.l) }
  }
  if (o.c2) g.tris(left, c, o).tris(right, o.c2, o)
  else g.tris([...left, ...right], c, o)
}

/** Flat outline stood at `p`, looking along `n`, turned by `spin`. Sways without a nested transform. */
export function badge(g: Geo, outline: [number, number][], p: V3, n: V3, spin: number, k: number, c: PalName, o?: PartOpts) {
  const z = unit(n), x = Math.abs(z[1]) > 0.97 ? [1, 0, 0] as V3 : unit(cross(UP, z)), y = cross(z, x)
  const geo = new THREE.ShapeGeometry(new THREE.Shape(outline.map(q => new THREE.Vector2(...q))))
  geo.rotateZ(spin).scale(k, k, k)
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)).setPosition(...p))
  return g.add(geo, c, o)
}

// ---- bamboo and leaves
/** Heart-shaped leaf of betel, gourd and bodhi, tip up. */
export const HEART: [number, number][] = [[0, -0.3], [0.2, -0.36], [0.33, -0.12], [0.2, 0.16], [0, 0.34], [-0.2, 0.16], [-0.33, -0.12], [-0.2, -0.36]]
/** Bamboo pole: a slim taper with proud joints. */
export function bamboo(g: Geo, a: V3, b: V3, r: number, joints: number, c: PalName = 'tre', o: PartOpts & { ring?: PalName; seg?: number; cap?: boolean } = {}) {
  const seg = o.seg ?? 6
  rod(g, a, b, r, r * 0.86, seg, c, o)
  for (let i = 1; i <= joints; i++) {
    const p = mix(a, b, (i - 0.35) / joints), q = mix(p, b, 0.09 / Math.hypot(...sub(b, p)))
    rod(g, p, q, r * 1.28, r * 1.28, seg, o.ring ?? 'treNon', { ...o, cap: false })
  }
}

/** A folded leaf: base, two shoulders, tip, creased along the rib. Two triangles, or four with `full`. */
export function leaf(g: Geo, p: V3, dir: V3, len: number, w: number, c: PalName, o: PartOpts & { droop?: number; fold?: number; full?: boolean; at?: number } = {}) {
  const d = unit(dir), s = Math.abs(d[1]) > 0.97 ? [1, 0, 0] as V3 : unit(cross(d, UP)), u = cross(s, d)
  const k = o.at ?? 0.38, fold = (o.fold ?? 0.35) * w, droop = (o.droop ?? 0.2) * len
  const m = add(add(p, d, len * k), UP, -droop * k * 0.4), t = add(add(p, d, len), UP, -droop)
  const A = add(add(m, s, w / 2), u, -fold), C = add(add(m, s, -w / 2), u, -fold)
  g.tris(o.full ? [...p, ...A, ...m, ...p, ...m, ...C, ...A, ...t, ...m, ...m, ...t, ...C] : [...p, ...A, ...t, ...p, ...t, ...C], c, o)
}

/** A hand of leaves from one point, spread round `dir`, tips hanging: the "个" stroke of bamboo painters. */
export function spray(g: Geo, p: V3, dir: V3, n: number, len: number, w: number, c: PalName, o: PartOpts & { spread?: number; droop?: number } = {}) {
  const a0 = Math.atan2(dir[0], dir[2]), h = Math.hypot(dir[0], dir[2]), sp = o.spread ?? 1.9
  for (let i = 0; i < n; i++) {
    const f = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, a = a0 + f * sp * 0.5
    leaf(g, p, [Math.sin(a) * h, dir[1] - Math.abs(f) * 0.12, Math.cos(a) * h], len * (1 - 0.22 * f * f), w, c, { droop: 0.3, ...o })
  }
}

// ---- roofs
/** s 0..1 along the eave (left to right seen from outside), v 0 at the eave .. 1 at the ridge. */
export type Slope = (s: number, v: number) => V3
export const turned = (f: Slope): Slope => (s, v) => { const p = f(s, v); return [-p[0], p[1], -p[2]] }

export interface Skin {
  rows: number
  /** teeth along the eave; higher courses get fewer as `taper` shrinks */
  n: number
  top: PalName
  under: PalName
  /** a few odd teeth in another colour */
  alt?: PalName
  lift?: number
  /** depth of the notches, 0..1 of a course */
  bite?: number
  /** 0 neat tile .. 1 ragged thatch */
  jag?: number
  line?: number
  taper?: (v: number) => number
  /** columns of the sheet under the courses */
  cols?: number
  rng?: Rng
  anim?: Sway
}
const normalAt = (S: Slope, s: number, v: number): V3 => {
  const e = 0.02, a = S(Math.max(0, s - e), v), b = S(Math.min(1, s + e), v), c = S(s, Math.max(0, v - e)), d = S(s, Math.min(1, v + e))
  return unit(cross(sub(b, a), sub(d, c)))
}
/**
 * Tile or thatch: courses with a toothed lower edge over a dark sheet. The notches show the sheet, so a
 * roof reads as rows of saw teeth, the oldest ornament on the drums.
 */
export function clad(g: Geo, S: Slope, k: Skin) {
  const line = k.line ?? 0.35, jag = k.jag ?? 0, bite = k.bite ?? 0.42, lift = k.lift ?? 0.07, rng = k.rng ?? new Rng(3)
  const cols = k.cols ?? 8, base: V3[][] = []
  for (let i = 0; i <= k.rows; i++) base.push(Array.from({ length: cols + 1 }, (_, j) => S(j / cols, i / k.rows)))
  sheet(g, base, k.under, { line, anim: k.anim })
  for (let i = k.rows - 1; i >= 0; i--) {
    const v0 = i / k.rows, dv = 1 / k.rows, v1 = v0 + dv
    const n = Math.max(1, Math.round(k.n * (k.taper?.(v0 + dv / 2) ?? 1)))
    const main: number[] = [], odd: number[] = []
    let L = 0, vl = v0 + bite * dv
    for (let j = 0; j < n; j++) {
      const s1 = j === n - 1 ? 1 : (j + 1 + (rng.next() - 0.5) * jag * 0.6) / n
      const vr = v0 + bite * dv * (1 + (rng.next() - 0.5) * jag)
      const sm = lerp(L, s1, 0.5 + (rng.next() - 0.5) * jag * 0.5), vt = v0 - dv * (0.02 + rng.next() * jag * 0.35)
      const at = (s: number, v: number, h: number) => add(S(s, v), normalAt(S, s, v), h)
      const tl = at(L, v1, 0.02), tr = at(s1, v1, 0.02), l = at(L, vl, lift), r = at(s1, vr, lift), t = at(sm, vt, lift * 1.15)
      ;(k.alt && rng.chance(0.13) ? odd : main).push(...tl, ...l, ...t, ...tl, ...t, ...r, ...tl, ...r, ...tr)
      L = s1; vl = vr
    }
    g.tris(main, k.top, { line, anim: k.anim })
    if (odd.length) g.tris(odd, k.alt!, { line, anim: k.anim })
  }
}

export interface Hip {
  /** half width and half depth at the eave */
  w: number; d: number
  /** height of the eave, rise to the ridge */
  y: number; h: number
  /** half length of the ridge */
  ridge: number
  /** where the little gable starts, 0..1 of the rise (1 = plain hip) */
  gab?: number
  /** how far the corners sweep up and out */
  lift: number; out: number
  /** stop the slopes here (a skirt roof round a wall) */
  cut?: number
}
/** Slopes of a Vietnamese hip roof: nearly straight, heavy, with only the corners swept like a prow. */
export function hipRoof(R: Hip) {
  const gab = R.gab ?? 1, cut = R.cut ?? 1, gc = Math.min(gab, cut)
  const half = (v: number) => (v < gab ? lerp(R.w, R.ridge, v / gab) : R.ridge)
  const hgt = (v: number) => R.y + R.h * (v * 0.86 + 0.14 * v * v)
  const sweep = (u: number, v: number) => {
    const e = Math.max(0, (Math.abs(u) - 0.42) / 0.58), f = Math.max(0, 1 - v / gab)
    return e * e * f * f
  }
  const front: Slope = (s, v0) => {
    const v = v0 * cut, u = s * 2 - 1, k = sweep(u, v)
    return [u * half(v) + Math.sign(u) * R.out * k, hgt(v) + R.lift * k, R.d * (1 - v) + R.out * k]
  }
  const right: Slope = (s, v0) => {
    const v = v0 * gc, u = 1 - s * 2, k = sweep(u, v)
    return [half(v) + R.out * k, hgt(v) + R.lift * k, u * R.d * (1 - v) + Math.sign(u) * R.out * k]
  }
  return {
    front, right, back: turned(front), left: turned(right),
    taperF: (v: number) => half(v * cut) / R.w, taperS: (v: number) => 1 - v * gc,
    /** hip line at the front right corner, from the eave upward */
    hip: (v: number) => right(0, v), gc,
    ridgeY: hgt(1), gableY: hgt(gab), gableZ: R.d * (1 - gab),
  }
}

/** Teeth hanging from the eave of a slope, `drop` below the tiles. */
export function eaveTeeth(g: Geo, S: Slope, n: number, drop: number, h: number, c: PalName, o?: PartOpts) {
  const t: number[] = [], at = (s: number, k: number) => add(S(s, 0), UP, -drop - k)
  for (let i = 0; i < n; i++) t.push(...at((i + 0.04) / n, 0), ...at((i + 0.5) / n, h), ...at((i + 0.96) / n, 0))
  g.tris(t, c, o)
}
/** Fascia hanging below the eave of a slope. */
export function fascia(g: Geo, S: Slope, cols: number, drop: number, c: PalName, o?: PartOpts) {
  const top = Array.from({ length: cols + 1 }, (_, j) => S(j / cols, 0))
  sheet(g, [top.map(p => add(p, UP, -drop)), top], c, o)
}

// ---- Đông Sơn ornament (all of it faces up, at the current origin)
/** Star in relief: every ray is a little ridge, one side lit and one in shade. */
export function sun(g: Geo, r0: number, r1: number, rays: number, h: number, c: PalName, o?: PartOpts) {
  const t: number[] = []
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * TAU, d = Math.PI / rays
    const L = polar(r0, a - d), R = polar(r0, a + d), T = polar(r1, a)
    t.push(0, h, 0, ...L, ...T, 0, h, 0, ...T, ...R)
  }
  g.tris(t, c, o)
}
/** Flat ring. */
export function annulus(g: Geo, r0: number, r1: number, seg: number, c: PalName, o?: PartOpts) {
  const t: number[] = []
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU, b = ((i + 1) / seg) * TAU
    const A = polar(r0, a), B = polar(r1, a), C = polar(r1, b), D = polar(r0, b)
    t.push(...A, ...B, ...C)
    if (r0 > 0) t.push(...A, ...C, ...D)
  }
  g.tris(t, c, o)
}
/** Ring of saw teeth standing on radius r0 and pointing to r1. */
export function sawRing(g: Geo, r0: number, r1: number, n: number, c: PalName, o?: PartOpts) {
  const t: number[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, d = (Math.PI / n) * 0.86
    const L = polar(r0, a - d), R = polar(r0, a + d), T = polar(r1, a)
    r1 > r0 ? t.push(...L, ...T, ...R) : t.push(...L, ...R, ...T)
  }
  g.tris(t, c, o)
}
/** Saw teeth along a straight edge from a to b; `tip` is the vector from the edge to each point. */
export function saw(g: Geo, a: V3, b: V3, tip: V3, n: number, c: PalName, o?: PartOpts) {
  const t: number[] = []
  for (let i = 0; i < n; i++) t.push(...mix(a, b, (i + 0.06) / n), ...mix(a, b, (i + 0.94) / n), ...add(mix(a, b, (i + 0.5) / n), tip))
  g.tris(t, c, o)
}
/** Teeth round an upright drum of radius r at height y; `rt` is the radius at their tips when the wall flares. */
export function sawBelt(g: Geo, r: number, y: number, h: number, n: number, c: PalName, o: PartOpts & { rt?: number } = {}) {
  const t: number[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, d = (Math.PI / n) * 0.9
    const L = polar(r, a - d, y), R = polar(r, a + d, y), T = polar(o.rt ?? r, a, y + h)
    h > 0 ? t.push(...L, ...R, ...T) : t.push(...R, ...L, ...T)
  }
  g.tris(t, c, o)
}

/** Chim Lạc in flight seen from above: long beak to +x, crest, blade wings, fan tail. About 1 unit long. */
export const LAC: [number, number][] = [
  [0.52, 0.0], [0.27, 0.075], [0.2, 0.15], [0.02, 0.22], [0.12, 0.08], [-0.02, 0.09], [-0.12, 0.42], [-0.33, 0.47], [-0.25, 0.1],
  [-0.5, 0.17], [-0.42, 0.02], [-0.5, -0.13], [-0.24, -0.06], [-0.28, -0.4], [-0.08, -0.36], [0.02, -0.06], [0.24, -0.07],
]

/** Lotus petals round a rim: broad cupped blades with a painted tip. Points are [radius, height]. */
export function petals(g: Geo, n: number, foot: [number, number], belly: [number, number], tip: [number, number], c: PalName, tipC: PalName, o: PartOpts & { a0?: number; fill?: number } = {}) {
  const half = (Math.PI / n) * (o.fill ?? 1.05), body: number[] = [], end: number[] = []
  const sr = lerp(belly[0], tip[0], 0.62), sy = lerp(belly[1], tip[1], 0.62)
  for (let i = 0; i < n; i++) {
    const a = (o.a0 ?? 0) + (i / n) * TAU
    const F0 = polar(foot[0], a - half * 0.75, foot[1]), F1 = polar(foot[0], a + half * 0.75, foot[1])
    const B0 = polar(belly[0], a - half, belly[1]), B1 = polar(belly[0], a + half, belly[1]), M = polar(belly[0] * 1.07, a, belly[1])
    const S0 = polar(sr, a - half * 0.72, sy), S1 = polar(sr, a + half * 0.72, sy), T = polar(tip[0], a, tip[1])
    body.push(...F0, ...M, ...B0, ...F0, ...F1, ...M, ...F1, ...B1, ...M, ...B0, ...M, ...S0, ...M, ...B1, ...S1, ...S0, ...M, ...S1)
    end.push(...S0, ...S1, ...T)
  }
  g.tris(body, c, o).tris(end, tipC, o)
}

// ---- things that turn up everywhere
/** Cờ hội: the square festival flag, five colours one inside the other, flames along the edge. Hangs from its left edge, faces +z. */
export function festivalFlag(g: Geo, size: number, ph: number, o: { colours?: PalName[] } = {}) {
  const cols = o.colours ?? ['son', 'vang', 'la', 'giay', 'son'], n = cols.length
  const anim: Sway = x => { const k = Math.max(0, x / size); return [0, 0.03 * k, 0.17 * size * k, ph - k * 3.2] }
  const sq = (h: number): V3[] => [[size / 2 - h, -h, 0], [size / 2 + h, -h, 0], [size / 2 + h, h, 0], [size / 2 - h, h, 0]]
  for (let i = 0; i < n; i++) {
    const a = sq((size / 2) * (1 - i / n)), t: number[] = []
    if (i === n - 1) t.push(...a[0], ...a[1], ...a[2], ...a[0], ...a[2], ...a[3])
    else {
      const b = sq((size / 2) * (1 - (i + 1) / n))
      for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; t.push(...a[k], ...a[m], ...b[m], ...a[k], ...b[m], ...b[k]) }
    }
    g.tris(t, cols[i], { line: 0.5, anim })
  }
  const S = size / 2, e = size * 0.15, t = 4
  saw(g, [0, S, 0], [size, S, 0], [e * 0.8, e, 0], t, cols[0], { line: 0.5, anim })
  saw(g, [size, S, 0], [size, -S, 0], [e, 0, 0], t, cols[0], { line: 0.5, anim })
  saw(g, [size, -S, 0], [0, -S, 0], [e * 0.8, -e, 0], t, cols[0], { line: 0.5, anim })
}

/** Glazed jar, belly out, cloth over the mouth. Height h. */
export function jar(g: Geo, h: number, c: PalName, lid: PalName | null, o: PartOpts = {}) {
  const r = h * 0.42
  g.lathe([[r * 0.55, 0], [r * 0.95, h * 0.28], [r, h * 0.52], [r * 0.72, h * 0.8], [r * 0.5, h * 0.88], [r * 0.6, h * 0.95]], 9, c, o)
  if (lid) g.lathe([[r * 0.66, h * 0.9], [r * 0.6, h * 0.98], [0, h * 1.03]], 9, lid, o)
  else annulusAt(g, r * 0.56, h * 0.93, 'muc', o)
}
export function annulusAt(g: Geo, r: number, y: number, c: PalName, o?: PartOpts, seg = 9) {
  g.at([0, y, 0], () => annulus(g, 0, r, seg, c, o))
}

/** Nón lá: the leaf hat, rings of stitching, brim at y = 0. */
export function nonLa(g: Geo, r: number, h: number, o: PartOpts = {}, seg = 10) {
  const at = (k: number): [number, number] => [r * k, h * (1 - k)]
  g.lathe([at(1), at(0.72)], seg, 'rom', o)
  g.lathe([at(0.72), at(0.62)], seg, 'romSam', o)
  g.add(new THREE.ConeGeometry(r * 0.62, h * 0.62, seg, 1, true).translate(0, h * 0.69, 0), 'rom', { flat: false, ...o })
}
