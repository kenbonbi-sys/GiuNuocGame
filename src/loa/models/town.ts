/**
 * The citadel of Loa Thành: everything the player can put up, from a ring of stones round a fire to the palace of An Dương
 * Vương; the ramparts, cut into pieces that fit each other; and what is left of it all after a bad day.
 *
 * Footprints are WORK[kind].w by .d cells of 2 units. Every building stands on a pad that goes on below the ground, so
 * nothing hovers where the land falls away. `lamps[0]` of the heart is its fire, at every level.
 */
import * as THREE from 'three'
import type { BufferGeometry } from 'three'
import type { Level, WorkKind } from '../core/types.ts'
import type { BuildingModel, Part, V3 } from './types.ts'
import type { BuildKind } from '../../core/types.ts'
import { WORK } from '../core/data.ts'
import { buildingModel, ruinModel } from '../../models/world.ts'
import { tiled } from '../../models/world/houses.ts'
import { crane, horns, lac, turtle } from '../../models/world/beasts.ts'
import { leafHat, person } from '../../models/world/people.ts'
import {
  Geo, Rng, TAU, add, annulus, annulusAt, bamboo, beam, both, clad, fascia, festivalFlag, flat, jar, leaf, lerp, loft, mix, polar, rod, saw, sawBelt, sawRing,
  sheet, spike, sun, turned, type PalName, type Skin, type Slope, type Sway,
} from '../../models/world/kit.ts'

type L3 = 1 | 2 | 3
const three = (l: Level) => Math.min(3, l) as L3
/** how far foundations reach below the ground */
const DEEP = 0.8

// ------------------------------------------------------------------ joinery

const four = (f: (sx: number, sz: number) => void) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) f(sx, sz) }
/** Pushes a finished shape about; it is changed in place. */
function moved(geo: BufferGeometry, p: V3, yaw = 0, s: V3 | number = 1) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s))
  geo.applyMatrix4(m)
  const f = geo.userData.fires as number[] | undefined
  if (f) geo.userData.fires = f.flatMap((_, i) => { if (i % 4) return []; const q = new THREE.Vector3(f[i], f[i + 1], f[i + 2]).applyMatrix4(m); return [q.x, q.y, q.z, f[i + 3] * m.getMaxScaleOnAxis()] })
  const a = geo.attributes.aAnim, l = new THREE.Matrix3().setFromMatrix4(m), v = new THREE.Vector3()
  for (let i = 0; i < a.count; i++) { v.set(a.getX(i), a.getY(i), a.getZ(i)).applyMatrix3(l); a.setXYZ(i, v.x, v.y, v.z) }
  return geo
}
function join(...all: BufferGeometry[]): BufferGeometry {
  const out = new THREE.BufferGeometry()
  for (const k of ['position', 'normal', 'aPal', 'aAnim', 'aLine']) {
    const size = all[0].attributes[k].itemSize, a = new Float32Array(all.reduce((n, g) => n + g.attributes[k].count, 0) * size)
    let o = 0
    for (const g of all) { a.set(g.attributes[k].array as Float32Array, o); o += g.attributes[k].array.length }
    out.setAttribute(k, new THREE.BufferAttribute(a, size))
  }
  const f = all.flatMap(g => (g.userData.fires as number[] | undefined) ?? [])
  if (f.length) out.userData.fires = f
  for (const g of all) g.dispose()
  out.computeBoundingSphere()
  return out
}
/** A building of the island in the size of a lot here, set back by `z`, with more round it. */
function again(kind: BuildKind, l: L3, s: number, o: { z?: number; y?: number; d?: number; more?: (g: Geo, lamps: V3[]) => void } = {}): BuildingModel {
  const m = buildingModel(kind, l), k: V3 = [s, s, s * (o.d ?? 1)], y = o.y ?? 0, z = o.z ?? 0, put = (p: V3): V3 => [p[0] * k[0], p[1] * k[1] + y, p[2] * k[2] + z]
  const g = new Geo(), lamps = m.lamps.map(put), base = moved(m.base, [0, y, z], 0, k)
  o.more?.(g, lamps)
  return {
    base: g.empty ? base : join(base, g.build()), height: m.height * s + y, lamps,
    head: m.head && { geo: moved(m.head.geo, [0, 0, 0], 0, s), pivot: put(m.head.pivot) },
    muzzle: m.muzzle?.map(p => p.map(v => v * s) as V3),
  }
}

/** Earth or stone the house stands on: level on top, spreading downward. */
function pad(g: Geo, w: number, d: number, c: PalName, top = 0.1, z = 0, spread = 0.14) {
  if (!c.startsWith('da') || c.startsWith('dat')) {
    // trodden earth has no corners: an outline like a pebble's, never twice the same
    const n = 22, q = new Rng(Math.round(w * 13 + d * 7 + top * 100)), R = Array.from({ length: n }, () => q.range(0.955, 1.02))
    const ring_ = (k: number, y: number): V3[] => R.map((r, i) => { const a = ((i + 0.5) / n) * TAU, s = Math.sin(a), o = Math.cos(a), m = r / (Math.abs(s) ** 4.5 + Math.abs(o) ** 4.5) ** (1 / 4.5); return [s * m * (w / 2 + k), y, z + o * m * (d / 2 + k)] })
    loft(g, [ring_(spread + 0.12, -DEEP), ring_(spread + 0.06, -0.04), ring_(-0.4, top)], c)
    return
  }
  const at = (k: number, y: number): V3[] => [[-w / 2 - k, y, z - d / 2 - k], [w / 2 + k, y, z - d / 2 - k], [w / 2 + k, y, z + d / 2 + k], [-w / 2 - k, y, z + d / 2 + k]]
  loft(g, [at(spread + 0.1, -DEEP), at(spread, 0), at(0, top)], c, { flat: true })
}
/** Dressed stone step or terrace with a paler lip. */
function terrace(g: Geo, w: number, d: number, y0: number, y1: number, z: number, c: PalName, lip: PalName) {
  g.box(w, y1 - y0 - 0.12, d, c, { p: [0, (y0 + y1 - 0.12) / 2, z] })
  g.box(w + 0.16, 0.12, d + 0.16, lip, { p: [0, y1 - 0.06, z] })
}
function steps(g: Geo, x: number, z: number, w: number, n: number, y1: number, run: number, c: PalName, c2: PalName, y0 = 0) {
  for (let i = 0; i < n; i++) { const h = lerp(y0, y1, (n - i) / (n + 1)); g.box(w, h + 0.3, run, i % 2 ? c2 : c, { p: [x, h / 2 - 0.15, z + (i + 0.5) * run] }) }
}
/** A fire at p, k tall: the fire itself is drawn by fx/blaze.ts, here lie only the coals it feeds on. */
export function flame(g: Geo, p: V3, k: number, n = 5, ph = 0) {
  g.fire(p, k)
  for (let i = 0; i < n; i++) g.ball(k * (0.07 + (i % 3) * 0.02), 0, i % 2 ? 'lua' : 'muc', { p: add(p, polar(i ? 0.2 * k : 0, i * 2.4 + ph, 0.02)), r: [i, i * 2, 0], line: 0 })
}
/** What is seen of the first fire before it is lit: the ring of stones, the logs, and flames as one would draw them. */
export function hearthDream(): BufferGeometry {
  const g = new Geo()
  g.at([0, 0.04, 0.9], () => {
    ring(g, [0, 0, 0], 1.25, 11, 0.34, ['da', 'da', 'da'])
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; rod(g, polar(0.95, a, 0.1), polar(0.12, a + 0.5, 0.66), 0.14, 0.11, 6, 'go') }
    for (const [x, z, h, w] of [[0, 0, 1.9, 0.36], [-0.3, 0.12, 1.25, 0.26], [0.3, 0.05, 1.4, 0.27]]) g.lathe([[w * 0.5, 0.25], [w, h * 0.36], [w * 0.55, h * 0.68], [0.001, h]], 7, 'giay', { p: [x, 0, z] })
  })
  return g.build()
}
/** Torch on a pole, its light noted down. */
function torch(g: Geo, lamps: V3[] | null, p: V3, h: number, c: PalName = 'goSam', bowl: PalName = 'dong') {
  rod(g, add(p, [0, -0.4, 0]), add(p, [0, h, 0]), 0.075, 0.06, 5, c, { cap: false })
  g.lathe([[0.07, h - 0.12], [0.2, h + 0.1], [0.17, h + 0.12], [0.001, h + 0.06]], 6, bowl, { p })
  flame(g, add(p, [0, h + 0.08, 0]), 0.42, 3, p[0] + p[2])
  lamps?.push(add(p, [0, h + 0.4, 0]))
}
/** Six-sided paper lantern hanging from p. */
function lantern(g: Geo, lamps: V3[] | null, p: V3, k = 0.7) {
  const anim: Sway = (_x, y) => [0.1 * (p[1] - y), 0, 0.07 * (p[1] - y), p[0]]
  rod(g, p, add(p, [0, -0.4 * k, 0]), 0.03, 0.03, 4, 'muc', { cap: false, anim })
  g.lathe([[0.02, -0.36 * k], [0.34 * k, -0.48 * k], [0.3 * k, -0.58 * k]], 6, 'son', { p, anim, flat: true })
  g.lathe([[0.26 * k, -1.04 * k], [0.34 * k, -0.8 * k], [0.29 * k, -0.57 * k]], 6, 'den', { p, anim, flat: true })
  g.lathe([[0.02, -1.2 * k], [0.29 * k, -1.12 * k], [0.26 * k, -1.02 * k]], 6, 'son', { p, anim, flat: true })
  lamps?.push(add(p, [0, -0.8 * k, 0.1]))
}
/** Turned post on a stone, with a collar under the beam. */
function pillar(g: Geo, x: number, z: number, y: number, h: number, r: number, c: PalName, ring: PalName | null, foot: PalName | null = 'da', seg = 7) {
  if (foot) g.lathe([[r * 1.7, 0], [r * 1.7, 0.1], [r * 1.1, 0.2]], 6, foot, { p: [x, y, z] })
  rod(g, [x, y + (foot ? 0.1 : -0.4), z], [x, y + h, z], r * 1.06, r, seg, c, { cap: false })
  if (ring) rod(g, [x, y + h - 0.34, z], [x, y + h - 0.2, z], r * 1.25, r * 1.25, seg, ring, { cap: false })
}
/** Flagpole with the square festival flag, or a long pennant when `long`. */
function pole(g: Geo, p: V3, h: number, o: { long?: PalName; trim?: PalName; size?: number; colours?: PalName[]; top?: PalName } = {}) {
  g.lathe([[0.24, -0.3], [0.2, 0.22], [0.1, 0.26]], 6, 'da', { p })
  rod(g, p, add(p, [0, h, 0]), 0.075, 0.05, 5, 'goSam', { cap: false })
  g.sphere(0.12, 6, 4, o.top ?? 'dong', { p: add(p, [0, h + 0.08, 0]) })
  const s = o.size ?? 0.95
  if (!o.long) { g.at(add(p, [0.06, h - s * 0.75, 0]), () => festivalFlag(g, s, p[0] + p[2], { colours: o.colours ?? ['son', 'luaChin', 'xanhLa', 'giay', 'son'] })); return }
  // hung from a short yard so that it falls straight and swings
  rod(g, add(p, [-0.08, h - 0.22, 0.02]), add(p, [0.62, h - 0.12, 0.02]), 0.035, 0.03, 4, 'goSam', { cap: false })
  const L = h * 0.56, N = 5, y1 = h - 0.2, anim: Sway = (_x, y) => { const k = Math.max(0, (p[1] + y1 - y) / L); return [0.12 * k, 0, 0.2 * k, p[0] - k * 2.6] }
  const strip = (a: number, b: number, z: number, c: PalName) => sheet(g, Array.from({ length: N + 1 }, (_, i) => { const y = p[1] + y1 - L * (1 - i / N); return [[p[0] + a, y, p[2] + z], [p[0] + b, y, p[2] + z]] as V3[] }), c, { anim })
  strip(0.08, 0.6, 0.02, o.long); if (o.trim) { strip(0.26, 0.42, 0.05, o.trim); strip(0.26, 0.42, -0.01, o.trim) }
  const y0 = p[1] + y1 - L
  g.tris([p[0] + 0.08, y0, p[2] + 0.02, p[0] + 0.34, y0 - 0.34, p[2] + 0.02, p[0] + 0.34, y0, p[2] + 0.02, p[0] + 0.34, y0, p[2] + 0.02, p[0] + 0.34, y0 - 0.34, p[2] + 0.02, p[0] + 0.6, y0, p[2] + 0.02], o.long, { anim })
}

/** Ridged roof along x. Straw or tile, with closed gables; `rise` lifts the ends of the ridge, `sag` lets the middle hang. */
interface Ridge { w: number; d: number; y: number; h: number; rw?: number; rise?: number; up?: number; n: number; rows?: number; kind: 'rom' | 'phuSa' | 'ngoi' | 'dongRi'; seed?: number; gable?: PalName; floor?: number; cap?: PalName; trim?: PalName }
function ridgeRoof(g: Geo, o: Ridge): Slope {
  const rw = o.rw ?? o.w * 0.86, straw = o.kind === 'rom'
  const S: Slope = (s, v) => { const u = s * 2 - 1; return [u * lerp(o.w, rw, v), lerp(o.y + (o.up ?? 0) * u * u, o.y + o.h + (o.rise ?? 0.15) * u * u, v), o.d * (1 - v)] }
  const skin: Skin = straw
    ? { rows: o.rows ?? 4, n: o.n, top: 'rom', under: 'romSam', jag: 0.8, lift: 0.13, bite: 0.72, cols: 6 }
    : { rows: o.rows ?? 4, n: o.n, top: o.kind as PalName, under: o.kind === 'dongRi' ? 'laSam' : 'ngoiSam', lift: 0.08, cols: 7 }
  for (const [T, k] of [[S, 1], [turned(S), 7]] as [Slope, number][]) { clad(g, T, { ...skin, rng: new Rng((o.seed ?? 3) + k) }); if (!straw) fascia(g, T, 7, 0.16, o.trim ?? 'goSam') }
  const f = o.floor ?? o.y
  for (const s of [-1, 1]) { const a = S(s > 0 ? 0.93 : 0.07, 0.03), b = S(s > 0 ? 0.93 : 0.07, 0.98); g.tris([a[0], a[1], a[2], a[0], a[1], -a[2], b[0], b[1], 0, a[0], f, a[2], a[0], f, -a[2], a[0], a[1], a[2], a[0], a[1], a[2], a[0], f, -a[2], a[0], a[1], -a[2]], o.gable ?? (straw ? 'romSam' : 'go')) }
  beam(g, [0, 0.25, 0.5, 0.75, 1].map(s => add(S(s, 1), [0, -0.07, 0])), straw ? 0.46 : 0.32, straw ? 0.24 : 0.26, o.cap ?? (straw ? 'romSam' : 'goSam'))
  // straw is pinned with crossed sticks
  if (straw) for (const s of [0.12, 0.37, 0.63, 0.88]) { const p = S(s, 1); for (const k of [1, -1]) rod(g, add(p, [0, -0.2, 0.38 * k]), add(p, [0, 0.38, -0.18 * k]), 0.05, 0.045, 4, 'goSam', { cap: false }) }
  return S
}
/** Boarded door of two leaves in the x,y plane, foot at y = 0. */
function door(g: Geo, w: number, h: number, c: PalName = 'goSam', stud: PalName = 'dong') {
  g.box(w + 0.2, h + 0.12, 0.08, 'muc', { p: [0, h / 2 + 0.03, 0] })
  for (const s of [-1, 1]) g.box(w / 2 - 0.03, h, 0.1, c, { p: [(s * w) / 4, h / 2, 0.03] })
  for (const s of [-1, 1]) g.sphere(0.055, 5, 4, stud, { p: [s * 0.1, h * 0.52, 0.1] })
}
/** Window or panel of turned bars. */
function lattice(g: Geo, w: number, h: number, bar: PalName, back: PalName = 'muc', n = 4) {
  const quad = (x: number, hw: number, z: number, c: PalName) => g.tris([x - hw, -h / 2, z, x + hw, -h / 2, z, x + hw, h / 2, z, x - hw, -h / 2, z, x + hw, h / 2, z, x - hw, h / 2, z], c)
  quad(0, w / 2, 0.02, back)
  for (let i = 0; i < n; i++) quad(w * ((i + 0.5) / n - 0.5), w * 0.05, 0.05, bar)
  for (const y of [1, -1]) g.box(w + 0.1, 0.09, 0.14, bar, { p: [0, (y * h) / 2, 0.02] })
}
function logs(g: Geo, n: number, len: number, r: number, c: PalName = 'go', end: PalName = 'rom') {
  let i = 0
  for (let row = 0; i < n; row++) for (let k = 0; k < 3 - row && i < n; k++, i++) {
    const x = (k - (2 - row) / 2) * r * 2.05, y = r + row * r * 1.75, z = ((i * 7) % 3 - 1) * 0.07
    rod(g, [x, y, z - len / 2], [x, y, z + len / 2], r, r * 0.94, 7, c, { cap: false })
    for (const s of [-1, 1]) g.add(new THREE.CircleGeometry(r * 0.95, 7), end, { p: [x, y, z + (s * len) / 2], r: [0, s > 0 ? 0 : Math.PI, 0] })
  }
}
const sack = (g: Geo, p: V3, k: number, c: PalName = 'romSam') => { g.lathe([[0.3 * k, 0], [0.4 * k, 0.12 * k], [0.37 * k, 0.32 * k], [0.12 * k, 0.5 * k], [0.09 * k, 0.55 * k], [0.19 * k, 0.68 * k]], 7, c, { p, flat: true }); rod(g, add(p, [0, 0.51 * k, 0]), add(p, [0, 0.58 * k, 0]), 0.125 * k, 0.125 * k, 6, 'giay', { cap: false }) }
function crate(g: Geo, p: V3, k: number, yaw = 0) { g.at(p, () => { g.box(k, k * 0.8, k * 0.8, 'go', { p: [0, k * 0.4, 0] }); for (const x of [-0.42, 0.42]) g.box(k * 0.14, k * 0.86, k * 0.86, 'goSam', { p: [k * x, k * 0.41, 0] }) }, [0, yaw, 0]) }
/** Basket heaped with something round. */
function basket(g: Geo, p: V3, k: number, c: PalName, c2: PalName = c) {
  g.lathe([[0.24 * k, 0], [0.34 * k, 0.3 * k], [0.38 * k, 0.32 * k], [0.32 * k, 0.34 * k]], 8, 'romSam', { p })
  g.lathe([[0.33 * k, 0.32 * k], [0.2 * k, 0.44 * k], [0.001, 0.48 * k]], 7, c, { p })
  for (let i = 0; i < 5; i++) g.ball(0.09 * k, 0, i % 2 ? c2 : c, { p: add(p, polar(0.18 * k * (i ? 1 : 0), i * 1.57, 0.44 * k)), flat: false })
}
/** Small bronze drum of Đông Sơn, r wide at the shoulder. */
function drum(g: Geo, p: V3, r: number, face: PalName = 'vang') {
  g.at(p, () => {
    g.lathe([[0.92, 0], [0.76, 0.36], [0.7, 0.62], [0.95, 0.86], [1, 1.02], [0.9, 1.16]], 12, 'dong')
    annulusAt(g, 0.94, 1.16, 'dongRi', {}, 12); g.at([0, 1.18, 0], () => { sun(g, 0.2, 0.52, 8, 0.07, face); annulus(g, 0.6, 0.7, 12, face) })
    sawBelt(g, 0.78, 0.36, 0.24, 9, 'dongRi', { rt: 0.75 })
  }, [0, 0, 0], r)
}
/** Ring of field stones. */
function ring(g: Geo, p: V3, r: number, n: number, k: number, c: PalName[], seed = 5, a0 = 0, a1 = TAU) {
  const q = new Rng(seed)
  for (let i = 0; i < n; i++) { const a = lerp(a0, a1, i / n), s = k * q.range(0.85, 1.2); g.ball(s, 0, c[i % c.length], { p: add(p, polar(r, a, s * 0.35)), s: [1, 0.72, 0.85], r: [0, a + q.range(-0.4, 0.4), 0] }) }
}
/** Bed of ash, crossed logs, embers, fire: the sacred one is always built like this, only larger. */
function hearth(g: Geo, lamps: V3[], p: V3, r: number, k: number, stones: PalName[] | null, n = 11) {
  if (stones) ring(g, p, r, n, r * 0.26, stones)
  annulusAt(g, r * 0.86, 0.05, 'muc', { p }, 10); annulusAt(g, r * 0.5, 0.08, 'daSam', { p }, 8)
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; rod(g, add(p, polar(r * 0.7, a, 0.1)), add(p, polar(r * 0.1, a + 0.5, 0.18 + k * 0.32)), r * 0.1, r * 0.08, 5, i % 2 ? 'goSam' : 'muc') }
  for (let i = 0; i < 5; i++) g.ball(r * 0.11, 0, 'lua', { p: add(p, polar(r * 0.42, i * 1.26, 0.12)), line: 0 })
  flame(g, add(p, [0, 0.1, 0]), k, 7)
  lamps.push(add(p, [0, k * 0.75, 0]))
}

// ------------------------------------------------------------------ the rampart

type Cut = [number, number, PalName][]
/** Right half of the section of a wall: x, y, and what the stretch leading up to that point is made of. */
const SECTION: Record<L3, Cut> = {
  1: [[0.66, -DEEP, 'datSam'], [0.52, 0.08, 'datSam'], [0.3, 0.28, 'dat'], [0, 0.32, 'dat']],
  // rammed in lifts, each a little narrower than the one below
  2: [[0.84, -DEEP, 'da'], [0.84, 0.3, 'daSam'], [0.72, 0.36, 'da'], [0.7, 0.8, 'datNen'], [0.67, 0.83, 'datSam'], [0.65, 1.26, 'datNen'], [0.62, 1.29, 'datSam'], [0.6, 1.7, 'datNen'], [0.57, 1.73, 'datSam'], [0.56, 2.42, 'datNen'], [0.4, 2.42, 'dat'], [0.4, 2.12, 'dat'], [0, 2.12, 'san']],
  3: [[0.94, -DEEP, 'da'], [0.94, 0.26, 'daSam'], [0.8, 0.34, 'da'], [0.68, 2.02, 'ngoiSam'], [0.77, 2.02, 'da'], [0.77, 2.14, 'da'], [0.68, 2.14, 'da'], [0.68, 2.44, 'daOng'], [0.46, 2.44, 'da'], [0.46, 2.12, 'daOng'], [0, 2.12, 'da']],
}
/** A section drawn along z. Runs up the right side and down the left. */
function run(g: Geo, half: Cut, z0: number, z1: number, close = true) {
  const P: [number, number][] = half.map(p => [p[0], p[1]]), c = half.slice(1).map(p => p[2])
  P.push(...P.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y])); c.push(...[...c].reverse())
  const by = new Map<PalName, number[]>()
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, ay] = P[i], [bx, by_] = P[i + 1]
    let t = by.get(c[i]); if (!t) by.set(c[i], (t = []))
    t.push(ax, ay, z1, ax, ay, z0, bx, by_, z0, ax, ay, z1, bx, by_, z0, bx, by_, z1)
  }
  for (const [k, t] of by) g.tris(t, k)
  if (close) { const e: number[] = [], m = half.findIndex(p => p[0] < 0.7 && p[1] > 1.6), w = m > 0 ? half[m][0] : half[1][0], h = half[half.length - 1][1]; e.push(-half[1][0], half[1][1], z1, half[1][0], half[1][1], z1, w, h, z1, -half[1][0], half[1][1], z1, w, h, z1, -w, h, z1); g.tris(e, half[3][2]) }
}
/** Blocks on a leaning face: courses of laterite, joints staggered, each block tipped a little so that light tells them apart. `at(u, k)` is a point of the face. */
function blocks(g: Geo, at: (u: number, k: number, out: number) => V3, u0: number, u1: number, courses: number, len: number, seed: number) {
  const q = new Rng(seed), by: Partial<Record<PalName, number[]>> = {}
  for (let c = 0; c < courses; c++) {
    const k0 = (c + 0.05) / courses, k1 = (c + 0.95) / courses
    for (let u = u0 - (c % 2 ? len / 2 : 0); u < u1 - 0.01; u += len) {
      const a = Math.max(u0, u + (u > u0 ? 0.022 : 0)), b = Math.min(u1, u + len - (u + len < u1 - 0.01 ? 0.022 : 0)); if (b - a < 0.05) continue
      const col: PalName = q.chance(0.56) ? 'daOng' : q.chance(0.5) ? 'datSam' : 'phuSa', o0 = q.range(0.012, 0.03), o1 = q.range(0.03, 0.055)
      const A = at(a, k0, o0), B = at(b, k0, o0), C = at(b, k1, o1), D = at(a, k1, o1), E = at(b, k1, 0), F = at(a, k1, 0)
      ;(by[col] ??= []).push(...A, ...B, ...C, ...A, ...C, ...D, ...D, ...C, ...E, ...D, ...E, ...F)
    }
  }
  for (const k in by) g.tris(by[k as PalName]!, k as PalName)
}
const stake = (g: Geo, x: number, z: number, h: number, r: number, lean: number, c: PalName) => {
  const at = (y: number): V3 => [x + lean * y, y, z]
  rod(g, at(-0.4), at(h - 0.42), r, r * 0.95, 6, c, { cap: false })
  rod(g, at(h * 0.5), at(h * 0.5 + 0.07), r * 1.16, r * 1.16, 6, 'treNon', { cap: false })
  // cut to a point, the pale inside showing
  spike(g, at(h - 0.43), [lean, 1, 0], r * 1.02, 0.44, 6, 'rom')
}
/** The rampart from z0 to z1 along +z. Its end at z1 = 1 is a mirror of itself, so any two of one level meet without a seam. */
function length(g: Geo, l: L3, z0: number, z1: number) {
  run(g, SECTION[l], z0, z1, l > 1)
  if (l === 1) {
    let i = 0
    for (let z = z1 - 0.2; z > z0 + 0.12; z -= 0.4, i++) stake(g, 0, z, i % 2 ? 2.5 : 2.34, 0.19, i % 2 ? 0.02 : -0.02, i % 2 ? 'tre' : 'luaChin')
    for (const y of [0.85, 1.72]) for (const x of [-0.24, 0.24]) rod(g, [x, y, z0], [x, y, z1], 0.065, 0.065, 5, 'romSam', { cap: false })
  }
  if (l === 2) {
    for (const s of [-1, 1]) g.box(0.24, 0.1, z1 - z0, 'goSam', { p: [s * 0.48, 2.46, (z0 + z1) / 2] })
    // ends of the timbers that hold the earth together
    for (const y of [0.98, 1.88]) rod(g, [-0.76, y, z1 - 0.34], [0.76, y, z1 - 0.34], 0.07, 0.07, 5, 'lim')
  }
  if (l === 3) for (const s of [1, -1]) blocks(g, (u, k, o) => [s * (lerp(0.8, 0.68, k) + o), lerp(0.34, 2.02, k), u], z0, z1, 4, 0.5, 11 + s)
}
function post(g: Geo, l: L3) {
  const col = (h0: number, h1: number, y0: number, y1: number, c: PalName) => { const q = (h: number, y: number): V3[] => [[-h, y, -h], [h, y, -h], [h, y, h], [-h, y, h]]; loft(g, [q(h0, y0), q(h1, y1)], c, { flat: true }) }
  if (l === 1) {
    g.lathe([[0.7, -DEEP], [0.56, 0.08], [0.34, 0.3], [0, 0.34]], 8, 'datSam', { flat: true })
    stake(g, 0, 0, 2.78, 0.24, 0, 'tre')
    for (const y of [0.78, 1.65]) rod(g, [0, y, 0], [0, y + 0.15, 0], 0.32, 0.32, 7, 'rom', { cap: false })
  } else if (l === 2) {
    col(0.9, 0.9, -DEEP, 0.36, 'daSam'); col(0.8, 0.66, 0.36, 2.13, 'datNen')
    for (const y of [0.81, 1.27, 1.71]) { const h = lerp(0.8, 0.66, (y - 0.36) / 1.77) + 0.012; col(h, h, y, y + 0.045, 'datSam') }
    // the walk goes on across; what shields it stands on the corners, so that every way is open to the next cell
    four((x, z) => {
      g.box(0.3, 0.34, 0.3, 'datNen', { p: [x * 0.52, 2.27, z * 0.52] }); g.box(0.36, 0.08, 0.36, 'goSam', { p: [x * 0.52, 2.47, z * 0.52] })
    })
    // uprights a unit apart all along the wall; those that fall inside an arm are swallowed by it
    for (let i = 0; i < 4; i++) g.at([0, 0, 0], () => { for (const x of [-0.5, 0.5]) { rod(g, [x, 0.1, 0.87], [x, 2.5, 0.71], 0.095, 0.08, 5, 'lim', { cap: false }); spike(g, [x, 2.49, 0.71], [0, 1, 0], 0.08, 0.18, 5, 'rom') } }, [0, (i * Math.PI) / 2, 0])
    for (const [x, z] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) g.box(x ? 0.1 : 1.5, 0.12, x ? 1.5 : 0.1, 'goSam', { p: [x * 0.76, 1.5, z * 0.76] })
  } else {
    col(1.0, 1.0, -DEEP, 0.34, 'daSam'); col(0.88, 0.76, 0.34, 2.02, 'ngoiSam'); col(0.84, 0.84, 2.02, 2.14, 'da')
    for (let i = 0; i < 4; i++) g.at([0, 0, 0], () => blocks(g, (u, k, o) => { const h = lerp(0.88, 0.76, k); return [u * h, lerp(0.34, 2.02, k), h + o] }, -1, 1, 4, 0.62, 20 + i), [0, (i * Math.PI) / 2, 0])
    four((x, z) => { g.box(0.44, 0.52, 0.44, 'daOng', { p: [x * 0.57, 2.38, z * 0.57] }); g.box(0.5, 0.09, 0.5, 'da', { p: [x * 0.57, 2.68, z * 0.57] }) })
  }
}
const walls = new Map<number, { post: BufferGeometry; arm: BufferGeometry; top: number }>()
/**
 * A cell of rampart: `post` in the middle, and one `arm`, a unit long toward +z, turned to every neighbour that is wall or gate.
 * `top` is where somebody would stand on it.
 */
export function wall(level: 1 | 2 | 3): { post: BufferGeometry; arm: BufferGeometry; top: number } {
  let w = walls.get(level)
  if (!w) { const p = new Geo(), a = new Geo(); post(p, level); length(a, level, [0.1, 0.4, 0.4][level - 1], 1); walls.set(level, (w = { post: p.build(), arm: a.build(), top: [2.5, 2.12, 2.12][level - 1] })) }
  return w
}

// ------------------------------------------------------------------ the gate

/** half the width of the way through */
const WAY = 1.7
const LEAF_H = [2.5, 2.75, 2.9]

function cong(l: L3): BuildingModel {
  const g = new Geo(), lamps: V3[] = []
  // the rampart runs on to the gateposts
  for (const s of [1, -1]) g.at([0, 0, 0], () => length(g, l, WAY + 0.1, 3), [0, (s * Math.PI) / 2, 0])
  if (l === 1) {
    pad(g, 3.3, 1.7, 'san', 0.06)
    for (const s of [-1, 1]) for (const z of [-0.62, 0.62]) { bamboo(g, [s * 1.9, -0.4, z], [s * 1.82, 3.75, z * 0.86], 0.19, 4); g.cyl(0.26, 0.36, 0.2, 6, 'datDam', { p: [s * 1.9, 0, z] }) }
    for (const z of [-0.56, 0.56]) rod(g, [-2.35, 3.16, z], [2.35, 3.16, z], 0.14, 0.14, 6, 'tre')
    for (const x of [-1.84, -0.6, 0.6, 1.84]) rod(g, [x, 3.3, -0.85], [x, 3.3, 0.85], 0.09, 0.09, 5, 'treNon')
    ridgeRoof(g, { w: 2.65, d: 1.15, y: 3.35, h: 0.95, rise: 0.28, n: 9, rows: 3, kind: 'rom', seed: 21 })
    // horns of a buffalo over the way in, a shield of woven straw on each side
    g.at([0, 2.98, 1.2], () => horns(g, 1.0, 'toc', 'giay')); g.sphere(0.15, 6, 5, 'giay', { p: [0, 2.96, 1.2], s: [0.9, 1.3, 0.8] })
    for (const s of [-1, 1]) g.at([s * 2.35, 1.5, 0.42], () => { g.lathe([[0.44, 0], [0.4, 0.09], [0.001, 0.17]], 9, 'rom'); g.at([0, 0.13, 0], () => sawRing(g, 0.14, 0.36, 9, 'son')) }, [Math.PI / 2, 0, 0])
    for (const s of [-1, 1]) torch(g, lamps, [s * 2.05, 0, 1.15], 1.9, 'tre', 'datDam')
    return { base: g.build(), height: 4.6, lamps }
  }
  if (l === 2) {
    pad(g, 3.2, 1.9, 'daSam', 0.08)
    for (const s of [-1, 1]) {
      for (const z of [-0.78, 0.78]) { g.box(0.6, 0.5, 0.6, 'da', { p: [s * 1.98, 0.05, z] }); rod(g, [s * 1.98, 0.2, z], [s * 1.98, 5.0, z], 0.21, 0.17, 7, 'lim', { cap: false }); rod(g, [s * 1.98, 2.72, z], [s * 1.98, 2.86, z], 0.25, 0.25, 7, 'dong', { cap: false }) }
      g.box(0.24, 2.6, 1.4, 'lim', { p: [s * 1.98, 1.5, 0] })
      beam(g, [[s * 1.86, 2.1, 0.84], [s * 1.1, 3.0, 0.84]], 0.16, 0.16, 'goSam', { up: [0, 0, 1] })
      torch(g, lamps, [s * 2.45, 0, 1.2], 2.1)
    }
    // gallery over the way
    for (const z of [-0.78, 0.78]) g.box(4.9, 0.28, 0.26, 'lim', { p: [0, 3.06, z] })
    g.box(4.7, 0.12, 2.1, 'go', { p: [0, 3.26, 0] })
    for (const z of [-0.98, 0.98]) { g.box(4.7, 0.52, 0.1, 'goSam', { p: [0, 3.6, z] }); g.box(4.86, 0.12, 0.2, 'go', { p: [0, 3.9, z] }); saw(g, [-2.2, 3.36, z + Math.sign(z) * 0.06], [2.2, 3.36, z + Math.sign(z) * 0.06], [0, 0.4, 0], 9, 'rom') }
    both(g, () => g.box(0.1, 0.52, 1.9, 'goSam', { p: [2.32, 3.6, 0] }))
    const R = tiled(g, { w: 2.75, d: 1.5, y: 4.72, h: 1.25, ridge: 1.75, gab: 0.6, lift: 0.4, out: 0.24 }, { rows: 3, n: 11, top: 'ngoi', under: 'ngoiSam', ridge: 'da', trim: 'goSam', soffit: 'goSam', cols: 8, thick: 0.18, curl: 0.7 })
    for (const x of [-1.2, 0, 1.2]) g.at([x, 3.62, 1.06], () => { g.lathe([[0.3, 0], [0.32, 0.06], [0.2, 0.12]], 9, 'dong'); annulusAt(g, 0.2, 0.12, 'vang', {}, 9) }, [Math.PI / 2, 0, 0])
    // the drum that gives the alarm
    g.at([0, 3.32, -0.2], () => { for (const s of [-1, 1]) rod(g, [s * 0.5, 0, 0], [s * 0.42, 1.0, 0], 0.06, 0.06, 5, 'goSam'); g.cyl(0.3, 0.3, 0.62, 9, 'son', { p: [0, 0.72, -0.31], r: [Math.PI / 2, 0, 0] }); for (const z of [-0.32, 0.32]) g.add(new THREE.CircleGeometry(0.27, 9), 'giay', { p: [0, 0.72, z], r: [0, z > 0 ? 0 : Math.PI, 0] }) })
    for (const s of [-1, 1]) pole(g, [s * 2.78, 2.1, -0.4], 3.3, { long: 'son', trim: 'luaChin' })
    return { base: g.build(), height: R.ridgeY + 0.5, lamps }
  }
  // laterite gate towers, an arch between, a watch pavilion on top
  pad(g, 3.2, 2.2, 'da', 0.08)
  const TOP = 3.72, D = 1.12, arch = (a: number, r: number): [number, number] => [Math.cos(a) * r, 2.02 + Math.sin(a) * r * 0.72]
  for (const s of [-1, 1]) g.at([0, 0, 0], () => {
    const x0 = WAY, x1 = 2.78
    loft(g, [[-DEEP, 0.12], [0.36, 0.08], [TOP, 0]].map(([y, o]) => [[x0, y, -D - o], [x1 + o, y, -D - o], [x1 + o, y, D + o], [x0, y, D + o]] as V3[]), 'ngoiSam', { flat: true })
    for (const z of [1, -1]) blocks(g, (u, k, o) => [u, lerp(0.36, TOP, k), z * (D + 0.08 * (1 - k) + o)], x0, x1 + 0.04, 8, 0.56, 31 + z)
    blocks(g, (u, k, o) => [x1 + 0.08 * (1 - k) + o, lerp(0.36, TOP, k), u], -D, D, 8, 0.58, 41)
    blocks(g, (u, k, o) => [x0 - o * 0.4, lerp(0.1, 2.0, k), u], -D, D, 5, 0.58, 43)
  }, [0, 0, 0], [s, 1, 1])
  // the arch: filled spandrels, then a ring of dressed stone
  const N = 12
  for (const z of [D, -D]) {
    const t: number[] = []
    for (let i = 0; i < N; i++) { const a = arch((i / N) * Math.PI, WAY), b = arch(((i + 1) / N) * Math.PI, WAY); t.push(a[0], a[1], z, a[0], TOP, z, b[0], b[1], z, b[0], b[1], z, a[0], TOP, z, b[0], TOP, z) }
    g.tris(t, 'daOng')
    for (let i = 0; i < 11; i++) { const a = ((i + 0.5) / 11) * Math.PI, p = arch(a, WAY + 0.17); g.box(0.44, 0.4, 0.16, i === 5 ? 'da' : i % 2 ? 'da' : 'daSam', { p: [p[0], p[1], z + Math.sign(z) * 0.05], r: [0, 0, a - Math.PI / 2] }) }
  }
  sheet(g, [-D, D].map(z => Array.from({ length: N + 1 }, (_, i): V3 => { const p = arch((i / N) * Math.PI, WAY); return [p[0], p[1], z] })), 'ngoiSam')
  // a face of bronze over the keystone
  g.at([0, 3.42, D + 0.13], () => { annulus(g, 0, 0.26, 12, 'dongRi'); g.at([0, 0.02, 0], () => { sun(g, 0.09, 0.22, 8, 0.05, 'vang'); annulus(g, 0.23, 0.29, 12, 'vang') }) }, [Math.PI / 2, 0, 0])
  g.box(5.9, 0.16, D * 2 + 0.34, 'da', { p: [0, TOP + 0.06, 0] }); g.box(5.5, 0.06, D * 2, 'san', { p: [0, TOP + 0.16, 0] })
  for (const z of [-1, 1]) for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 1.05; g.box(0.62, 0.46, 0.26, 'daOng', { p: [x, TOP + 0.36, z * (D + 0.02)] }); g.box(0.68, 0.08, 0.32, 'da', { p: [x, TOP + 0.62, z * (D + 0.02)] }) }
  both(g, () => { g.box(0.26, 0.46, 0.7, 'daOng', { p: [2.74, TOP + 0.36, 0] }) })
  const Y = TOP + 0.16
  for (const x of [-1.55, -0.55, 0.55, 1.55]) for (const z of [-0.62, 0.62]) pillar(g, x, z, Y, 1.5, 0.11, 'son', 'vang', null, 6)
  g.box(3.1, 1.35, 0.08, 'sonSam', { p: [0, Y + 0.72, -0.5] })
  for (const s of [-1, 1]) g.at([s * 1.05, Y + 0.75, -0.42], () => lattice(g, 0.6, 0.7, 'vang', 'muc', 3))
  drum(g, [0, Y + 0.02, 0.05], 0.42)
  const R = tiled(g, { w: 2.3, d: 1.42, y: Y + 1.5, h: 1.25, ridge: 1.35, gab: 0.58, lift: 0.52, out: 0.28 }, { rows: 3, n: 10, top: 'ngoi', under: 'ngoiSam', ridge: 'vang', trim: 'son', soffit: 'goSam', cols: 8, thick: 0.18, curl: 0.85, gable: 'son' })
  for (const s of [-1, 1]) { pole(g, [s * 2.42, Y, 0], 3.1, { size: 0.9, top: 'vang' }); torch(g, lamps, [s * 2.05, 0, 1.62], 2.0, 'lim'); lantern(g, null, [s * 1.0, Y + 1.42, 0.72], 0.5) }
  lamps.push([0, Y + 1, 0.7])
  return { base: g.build(), height: R.ridgeY + 0.5, lamps }
}
const doors = new Map<number, { leaf: BufferGeometry; span: number; height: number }>()
/**
 * One leaf of the gate, hinged at the origin and reaching `span` toward +x, foot on the ground, both faces alike. Shut: one at
 * x = -span with yaw 0, one at x = +span with yaw PI. Open by q (0 .. about 1.45), away from the enemy: yaw q and PI - q.
 */
export function gateDoor(level: 1 | 2 | 3): { leaf: BufferGeometry; span: number; height: number } {
  let d = doors.get(level)
  if (d) return d
  const g = new Geo(), w = WAY - 0.02, h = LEAF_H[level - 1], y0 = 0.12
  if (level === 1) {
    rod(g, [0.12, 0, 0], [0.12, h + 0.15, 0], 0.11, 0.11, 6, 'tre')
    for (let i = 0; i < 5; i++) { const x = 0.4 + i * 0.28; rod(g, [x, y0, 0], [x, h - 0.2, 0], 0.115, 0.11, 6, i % 2 ? 'luaChin' : 'tre', { cap: false }); spike(g, [x, h - 0.21, 0], [0, 1, 0], 0.115, 0.3, 5, 'rom') }
    for (const z of [-0.14, 0.14]) { for (const y of [0.55, 1.75]) rod(g, [0.05, y, z], [w - 0.02, y, z], 0.075, 0.07, 5, 'goSam'); rod(g, [0.2, 0.6, z], [w - 0.15, 1.7, z], 0.06, 0.06, 5, 'romSam') }
  } else {
    const iron = level === 3, wood: PalName = 'lim', band: PalName = iron ? 'sat' : 'dong'
    for (let i = 0; i < 4; i++) g.box(w / 4 - 0.025, h - y0, 0.17, i % 2 && !iron ? 'goSam' : wood, { p: [(i + 0.5) * (w / 4), (h + y0) / 2, 0] })
    rod(g, [0.04, 0, 0], [0.04, h + 0.1, 0], 0.12, 0.12, 6, band)
    for (const y of iron ? [0.4, 1.15, 1.9, 2.6] : [0.55, 2.15]) g.box(w - 0.04, iron ? 0.2 : 0.17, 0.25, band, { p: [w / 2, y, 0] })
    for (const s of [1, -1]) {
      for (const y of iron ? [0.4, 1.15, 1.9, 2.6] : [0.55, 2.15]) for (let i = 0; i < 4; i++) g.cone(0.075, 0.12, 5, iron ? 'thep' : 'vang', { p: [0.24 + i * 0.4, y, s * 0.12], r: [(s * Math.PI) / 2, 0, 0] })
      // a ring held by a boss
      g.at([w - 0.34, 1.5, s * 0.1], () => { g.sphere(0.13, 7, 5, 'dong'); g.torus(0.18, 0.035, 10, 4, 'vang', { p: [0, -0.16, s * 0.08] }) })
    }
    if (!iron) for (const s of [1, -1]) g.at([w / 2, 1.35, s * 0.1], () => flat(g, [[0, -0.5], [0.42, 0], [0, 0.5], [-0.42, 0]], 'son', { r: [0, s > 0 ? 0 : Math.PI, 0] }))
  }
  doors.set(level, (d = { leaf: g.build(), span: WAY, height: h }))
  return d
}

// ------------------------------------------------------------------ traps

function chong(l: L3): BuildingModel {
  const g = new Geo(), q = new Rng(70 + l)
  for (let i = 0; i < 9; i++) {
    // set in a loose square, each biting another way, so that a row has no front and no back
    const x = ((i % 3) - 1) * 0.64 + q.range(-0.08, 0.08), z = (((i / 3) | 0) - 1) * 0.64 + q.range(-0.08, 0.08), a = (i % 2 ? 0 : Math.PI) + q.range(-0.7, 0.7)
    const d: V3 = [Math.sin(a) * 0.55, 1, Math.cos(a) * 0.55], h = q.range(0.5, 0.64), at = (k: number): V3 => add([x - d[0] * 0.2, 0, z - d[2] * 0.2], d, h * k)
    g.cyl(0.12, 0.2, 0.1, 5, 'datDam', { p: at(0) })
    rod(g, at(-0.4), at(l === 1 ? 0.62 : 0.6), 0.085, 0.08, 5, l === 3 ? 'lim' : i % 3 ? 'tre' : 'treNon', { cap: false })
    if (l === 1) spike(g, at(0.61), d, 0.085, h * 0.6, 5, 'vai')
    else { const c: PalName = l === 2 ? 'vang' : 'thep'; rod(g, at(0.55), at(0.72), 0.09, 0.13, 4, c, { cap: false, flat: true }); spike(g, at(0.72), d, 0.13, h * 0.55, 4, c) }
    // two barbs under every iron head
    if (l === 3) for (const s of [1, -1]) spike(g, at(0.68), [s * d[2] * 1.4, -0.35, -s * d[0] * 1.4 + s * 0.2], 0.05, 0.2, 3, 'sat')
  }
  // crow's feet strewn between
  if (l === 3) for (let i = 0; i < 4; i++) { const p: V3 = [(i % 2 ? 0.32 : -0.32), 0.1, i < 2 ? 0.32 : -0.32]; for (let k = 0; k < 4; k++) spike(g, p, k ? polar(1, k * 2.09 + i, -0.3) : [0, 1, 0], 0.04, 0.2, 3, 'thep') }
  return { base: g.build(), height: 0.65, lamps: [] }
}
function hoDau(l: L3): BuildingModel {
  const g = new Geo(), R = [1.4, 1.52, 1.68][l - 1], q = new Rng(80 + l)
  g.lathe([[R + 0.3, -0.5], [R + 0.24, 0.1], [R + 0.05, 0.22], [R - 0.14, 0.06]], 14, 'datDam', { flat: true })
  // straw soaked black with oil, puddles of it standing between
  annulusAt(g, R - 0.08, 0.09, 'toc', {}, 14)
  for (let i = 0; i < 3; i++) {
    const n = 9, m = polar(R * (0.35 + 0.15 * i), i * 2.3 + 0.5, 0.1), t: number[] = [], e = (j: number): V3 => { const a = (j / n) * TAU, r = (0.17 - 0.03 * i) * (1 + 0.35 * Math.sin(a * 2 + i) + 0.15 * Math.sin(a * 3 + i * 2)); return [m[0] + Math.sin(a) * r * 1.6, m[1], m[2] + Math.cos(a) * r] }
    for (let j = 0; j < n; j++) t.push(...m, ...e(j), ...e((j + 1) % n))
    g.tris(t, 'muc')
  }
  if (l === 1) {
    ring(g, [0, 0.06, 0], R + 0.12, 13, 0.24, ['da', 'daSam', 'da'], 8)
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3; leaf(g, polar(R + 0.1, a, 0.3), [-Math.sin(a) + 0.3, 0.05, -Math.cos(a)], 0.95, 0.24, i % 2 ? 'rom' : 'romSam', { droop: 0.18, full: true }) }
  } else {
    const n = 16, metal: PalName = l === 2 ? 'dong' : 'sat'
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.box(0.56, 0.36, 0.42, i % 2 ? 'da' : 'daSam', { p: polar(R + 0.14, a, 0.12), r: [0, a, 0] }) }
    g.lathe([[R - 0.02, 0.22], [R + 0.02, 0.34], [R + 0.16, 0.35]], 16, metal)
    // channels carry the fire outward, further with every level
    for (let i = 0; i < (l === 2 ? 4 : 8); i++) { const a = (i / (l === 2 ? 4 : 8)) * TAU + TAU / 8, e = l === 2 || i % 2 === 0 ? 2.35 : 1.98; g.at([0, 0, 0], () => { g.box(0.44, 0.22, e - R, 'daSam', { p: [0, 0.03, (e + R) / 2 + 0.1] }); g.box(0.24, 0.04, e - R, 'muc', { p: [0, 0.15, (e + R) / 2 + 0.1] }) }, [0, a, 0]) }
  }
  if (l === 3) { for (const x of [-0.8, 0, 0.8]) { const z = Math.sqrt(R * R - x * x); g.box(0.12, 0.1, z * 2, 'sat', { p: [x, 0.36, 0] }); g.box(z * 2, 0.1, 0.12, 'sat', { p: [0, 0.4, x] }) } for (let i = 0; i < 8; i++) spike(g, polar(R + 0.16, (i / 8) * TAU, 0.32), [0, 1, 0], 0.08, 0.26, 4, 'thep') }
  // jars waiting to be poured
  for (let i = 0; i < l; i++) g.at([[1.68, 0, 1.6], [-1.7, 0, 1.55], [1.7, 0, -1.6]][i] as V3, () => jar(g, 0.5 + q.next() * 0.1, i % 2 ? 'phuSa' : 'datDam', i ? 'vai' : null))
  return { base: g.build(), height: 0.5, lamps: [] }
}

// ------------------------------------------------------------------ engines

interface Bow { span: number; z: number; sag: number; f: number; bow: PalName; tip: PalName }
/** The two arms and the string of a great bow lying level, drawn back to `nut`. */
function bowArms(g: Geo, o: Bow, nut: V3) {
  const f = o.f, at = (t: number): V3 => [(t * o.span) / 2, 0.02, o.z - o.sag * t * t + (0.26 * Math.max(0, Math.abs(t) - 0.74)) / 0.26]
  beam(g, [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map(at), t => (0.36 - 0.18 * Math.abs(t * 2 - 1) ** 1.5) * f, 0.22 * f, o.bow)
  both(g, () => {
    const e = at(1)
    g.box(0.24 * f, 0.3 * f, 0.26 * f, o.tip, { p: [e[0], e[1] + 0.1 * f, e[2]], r: [0, 0.6, 0] })
    for (const t of [0.22, 0.5]) beam(g, [at(t), at(t + 0.1)].map(p => add(p, [0, -0.03, 0])), 0.38 * f, 0.28 * f, o.tip)
    rod(g, add(e, [0, 0.14 * f, -0.05]), nut, 0.045, 0.045, 4, 'giay', { cap: false })
  })
}
/** A bolt as long as a man, bronze-headed, its flights painted. */
function dart(g: Geo, x: number, y: number, z0: number, z1: number, k: number, c: PalName = 'dong') {
  rod(g, [x, y, z0], [x, y, z1], 0.07 * k, 0.07 * k, 5, 'rom', { cap: false })
  g.cone(0.18 * k, 0.36 * k, 3, c, { p: [x, y, z1 + 0.18 * k], r: [-Math.PI / 2, 0, 0] })
  g.cone(0.18 * k, 0.62 * k, 3, c, { p: [x, y, z1 + 0.17 * k], r: [Math.PI / 2, 0, 0] })
  for (let i = 0; i < 3; i++) { const a = i * 2.09; leaf(g, [x, y, z0 + 0.5], [Math.sin(a) * 0.55, Math.cos(a) * 0.55, -1], 0.6 * k, 0.24, i ? 'giay' : 'son', { droop: 0 }) }
}
/** The claw of Kim Quy that Cao Lỗ made into a trigger. */
const claw = (g: Geo, p: V3, k: number) => beam(g, [p, add(p, [0, 0.34 * k, -0.2 * k]), add(p, [0, 0.66 * k, -0.08 * k]), add(p, [0, 0.8 * k, 0.22 * k])], t => 0.24 * k * (1 - 0.85 * t), t => 0.2 * k * (1 - 0.8 * t), 'linh')
const crew = (g: Geo, p: V3, shirt: PalName, yaw = 0, hands?: [V3 | null, V3 | null]) => g.at(p, () => { person(g, { shirt, low: 'goSam', sash: 'vang', hands }); leafHat(g) }, [0, yaw, 0])

function noThan(l: L3): BuildingModel {
  const g = new Geo(), h = new Geo(), lamps: V3[] = [], Y = [1.55, 1.75, 2.05][l - 1]
  // the mount
  pad(g, 5.2, 5.2, l === 1 ? 'datNen' : 'daSam', 0.12)
  if (l === 1) {
    g.lathe([[2.3, 0.05], [2.25, 0.4], [1.9, 0.46]], 12, 'da', { flat: true }); annulusAt(g, 2.0, 0.45, 'san', {}, 12)
    for (let k = 0; k < 4; k++) g.at([0, 0, 0], () => beam(g, [[0, 0.4, 2.05], [0, 0.55, 1.5], [0, 1.2, 0.5]], 0.34, 0.32, 'lim'), [0, (k * Math.PI) / 2 + Math.PI / 4, 0])
    g.cyl(0.62, 0.78, 0.9, 10, 'lim', { p: [0, 0.4, 0] })
  } else if (l === 2) {
    g.lathe([[2.5, 0.05], [2.45, 0.5], [2.1, 0.56]], 16, 'da', { flat: true }); annulusAt(g, 2.2, 0.55, 'san', {}, 16); g.at([0, 0.58, 0], () => sawRing(g, 2.05, 1.6, 20, 'dong'))
    g.lathe([[1.2, 0.5], [1.05, 0.95], [1.25, 1.3], [1.25, 1.42]], 12, 'lim'); g.lathe([[1.28, 1.2], [1.34, 1.3], [1.28, 1.42]], 12, 'dong')
  } else {
    // three rings of laterite, as the citadel itself, and the drum on top
    for (const [r, y0, y1] of [[2.6, 0.05, 0.42], [2.15, 0.4, 0.78], [1.72, 0.76, 1.1]]) { g.lathe([[r + 0.06, y0], [r, y1 - 0.1]], 18, 'daOng', { flat: true }); g.lathe([[r + 0.07, y1 - 0.1], [r + 0.07, y1], [r - 0.6, y1]], 18, 'da', { flat: true }) }
    g.at([0, 1.05, 0], () => drum(g, [0, 0, 0], 0.98))
    for (let i = 0; i < 4; i++) { const p = polar(2.32, i * (TAU / 4) + TAU / 8, 0.42); g.lathe([[0.16, 0], [0.1, 0.2], [0.24, 0.42], [0.2, 0.46]], 7, 'dong', { p }); flame(g, add(p, [0, 0.42, 0]), 0.36, 3, i); if (i % 3 === 0) lamps.push(add(p, [0, 0.7, 0])) }
  }
  if (l === 2) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.at(polar(1.12, a, 1.0), () => { g.lathe([[0.24, 0], [0.25, 0.05], [0.14, 0.1]], 8, 'dong'); annulusAt(g, 0.14, 0.1, 'vang', {}, 8) }, [Math.PI / 2, 0, 0]) }
  if (l < 3) { for (const s of [-1, 1]) torch(g, lamps, [s * 2.25, 0.1, -2.1], 1.7, 'lim'); g.at([2.05, 0.1, 1.85], () => { for (let i = 0; i < 3; i++) rod(g, [i * 0.2 - 0.2, 0.1, 0.25], [i * 0.2 - 0.25, 1.5, -0.3], 0.05, 0.05, 5, 'rom'); for (let i = 0; i < 3; i++) spike(g, [i * 0.2 - 0.25, 1.48, -0.29], [0, 1, -0.3], 0.1, 0.36, 4, 'dong') }, [0, 0.8, 0]) }
  else for (const s of [-1, 1]) pole(g, [s * 2.45, 0.05, -2.3], 4.2, { long: 'son', trim: 'luaChin', top: 'vang' })

  // the bow: head built round the pin it turns on
  const f = [1.35, 1.5, 1.6][l - 1], trim: PalName = l === 3 ? 'vang' : 'dong', stock: PalName = l === 3 ? 'son' : 'lim'
  h.cyl(0.55, 0.5, 0.22, 10, trim, { p: [0, -0.02, 0] })
  beam(h, [[0, 0.18, -2.5], [0, 0.22, 0], [0, 0.22, 2.35]], t => 0.42 + 0.14 * t, 0.36, stock)
  for (const z of [-1.7, -0.4, 0.9, 2.05]) h.box(0.66, 0.46, 0.16, trim, { p: [0, 0.4, z] })
  both(h, () => beam(h, [[0.2, 0.34, 2.0], [0.62, 0.34, 1.1], [0.24, 0.34, 0]], 0.16, 0.2, stock))
  const nut: V3 = [0, 0.78, -0.95]
  h.at([0, 0.36, 0], () => bowArms(h, { span: [5.4, 5.8, 6.2][l - 1], z: 1.55, sag: 1.05, f, bow: l === 3 ? 'son' : 'sonSam', tip: trim }, add(nut, [0, -0.36, 0])))
  if (l > 1) h.at([0, 0.62, 0], () => bowArms(h, { span: l === 3 ? 4.7 : 4.2, z: 0.95, sag: 0.8, f: f * 0.8, bow: 'son', tip: trim }, add(nut, [0, -0.62, 0])))
  for (const x of l === 3 ? [-0.24, 0, 0.24] : [0]) dart(h, x, x || l < 3 ? 0.76 : 0.92, -1.0, 2.7, l === 3 ? 1.05 : 1.3, l === 3 ? 'vang' : 'dong')
  claw(h, [0, 0.6, -1.02], [0.85, 0.95, 1.1][l - 1])
  // windlass at the tail
  for (const s of [-1, 1]) h.at([s * 0.42, 0.46, -2.05], () => { h.torus(0.42, 0.06, 10, 4, 'goSam', { r: [0, Math.PI / 2, 0] }); for (let i = 0; i < 3; i++) h.box(0.08, 1.05, 0.09, 'go', { r: [(i * Math.PI) / 3, 0, 0] }) })
  rod(h, [-0.55, 0.46, -2.05], [0.55, 0.46, -2.05], 0.12, 0.12, 6, 'go')
  if (l > 1) h.at([0, 0.3, 2.42], () => { h.lathe([[0.5, -0.08], [0.52, 0.04], [0.4, 0.1]], 11, trim); annulusAt(h, 0.4, 0.1, 'dongRi', {}, 11); h.at([0, 0.11, 0], () => sun(h, 0.12, 0.36, 8, 0.12, 'vang')) }, [Math.PI / 2 - 0.25, 0, 0])
  if (l === 3) h.at([0, 0.32, -2.55], () => leaf(h, [0, 0, 0], [0, 0.8, -1], 0.9, 0.5, 'vang', { droop: -0.2, full: true }))
  // he who aims stands on a step that turns with it
  h.box(1.0, 0.1, 0.8, 'go', { p: [0.95, -0.12, -1.35] }); rod(h, [0.4, 0.1, -1.35], [0.95, -0.1, -1.35], 0.09, 0.09, 5, stock)
  crew(h, [0.95, -0.08, -1.35], l === 3 ? 'son' : 'cham', -0.35, [[0.18, 0.95, 0.32], [-0.34, 0.86, 0.36]])
  return { base: g.build(), head: { geo: h.build(), pivot: [0, Y - 0.25, 0] }, height: Y + 1.9, lamps, muzzle: l === 3 ? [[0, 0.92, 3.2], [-0.24, 0.76, 3.2], [0.24, 0.76, 3.2]] : [[0, 0.76, 3.2]] }
}

/** Height of the axle, length of the long and of the short end of the beam. */
const AXLE = [2.95, 3.15, 3.35], LONG = 3.35, SHORT = 1.3
/** the way the long end points when it is drawn down */
const COCKED: V3 = [0, -0.7, -0.714]
function throwBeam(g: Geo, l: L3) {
  const u = COCKED, wood: PalName = l === 3 ? 'lim' : 'go', band: PalName = ['goSam', 'dong', 'sat'][l - 1] as PalName, at = (k: number): V3 => [0, u[1] * k, u[2] * k]
  loft(g, [-SHORT, 0, LONG].map(k => { const p = at(k), w = lerp(0.24, 0.11, (k + SHORT) / (LONG + SHORT)), n: V3 = [0, -u[2] * w, u[1] * w]; return [add([-w, p[1], p[2]], n, -1), add([w, p[1], p[2]], n, -1), add([w, p[1], p[2]], n), add([-w, p[1], p[2]], n)] as V3[] }), wood, { flat: true })
  for (const k of [-0.95, -0.3, 0.3, 1.2, 2.1]) rod(g, at(k), at(k + 0.12), 0.25 - 0.03 * k, 0.25 - 0.03 * k, 6, band)
  // basket of stones that pulls the short end down
  g.at(at(-SHORT), () => {
    g.box(1.0, 0.75, 0.8, 'goSam', { p: [0, -0.15, 0] }); for (const x of [-0.42, 0.42]) g.box(0.12, 0.85, 0.88, band, { p: [x, -0.15, 0] })
    for (let i = 0; i < 5; i++) g.ball(0.24, 0, i % 2 ? 'da' : 'daSam', { p: [(i % 3 - 1) * 0.28, 0.24, i < 3 ? 0.16 : -0.18], r: [i, i, 0] })
  })
  // the cup and its stone
  g.at(at(LONG), () => { g.lathe([[0.1, -0.12], [0.34, 0.02], [0.42, 0.2], [0.34, 0.2]], 8, 'romSam'); if (l === 3) { g.ball(0.36, 1, 'muc', { p: [0, 0.3, 0] }); for (let i = 0; i < 6; i++) g.ball(0.13, 0, 'lua', { p: add([0, 0.32, 0], polar(0.27, i * 1.05, 0.08 * (i % 3))) }) } else g.ball(l === 2 ? 0.38 : 0.32, 1, 'da', { p: [0, 0.3, 0] }) })
}
function mayDa(l: L3, whole = true): BuildingModel {
  const g = new Geo(), h = new Geo(), lamps: V3[] = [], A = AXLE[l - 1], wood: PalName = l === 3 ? 'lim' : 'go', band: PalName = ['romSam', 'dong', 'sat'][l - 1] as PalName
  pad(g, 5.3, 5.3, l === 1 ? 'datNen' : 'daSam', 0.1)
  g.lathe([[2.45, 0], [2.4, 0.26], [0.001, 0.28]], 14, l === 1 ? 'san' : 'da', { flat: true })
  g.at([0, 0.3, 0], () => sawRing(g, 2.3, 1.95, 18, l === 1 ? 'datSam' : 'daSam'))
  // stones ready to hand
  g.at([2.15, 0.1, 2.0], () => { for (const [x, y, z] of [[-0.35, 0.28, 0], [0.32, 0.28, 0.05], [0, 0.28, -0.5], [0, 0.75, -0.12]]) { g.ball(l === 1 ? 0.3 : 0.36, 1, l === 3 ? 'muc' : 'da', { p: [x, y, z], r: [x * 4, z * 5, 0] }); if (l === 3) g.ball(0.14, 0, 'lua', { p: [x + 0.1, y + 0.3, z + 0.12] }) } })
  if (l > 1) for (const s of [-1, 1]) torch(g, lamps, [s * 2.3, 0.05, -2.3], 1.8, 'lim')
  if (l === 3) { g.lathe([[0.3, 0], [0.2, 0.3], [0.46, 0.6], [0.42, 0.66]], 8, 'sat', { p: [-2.1, 0.1, 2.05] }); flame(g, [-2.1, 0.7, 2.05], 0.7, 5); lamps.push([-2.1, 1.3, 2.05]) }

  h.lathe([[1.95, 0], [1.95, 0.2], [0.001, 0.22]], 14, 'goSam', { flat: true })
  both(h, () => {
    beam(h, [[0.95, 0.18, -2.1], [0.95, 0.18, 1.9]], 0.3, 0.28, wood)
    for (const z of [-1.35, 1.35]) beam(h, [[1.0, 0.4, z], [0.72, A, 0.05 * z]], t => 0.3 - 0.06 * t, 0.26, wood, { up: [1, 0, 0] })
    rod(h, [0.88, 1.25, -0.95], [0.88, 1.25, 0.95], 0.1, 0.1, 5, 'goSam')
    h.cyl(0.24, 0.24, 0.16, 8, band, { p: [0.92, A, 0], r: [0, 0, -Math.PI / 2] })
    if (l > 1) h.box(0.4, 0.2, 0.34, band, { p: [0.95, 0.46, -1.35] })
  })
  rod(h, [-1.12, A, 0], [1.12, A, 0], 0.13, 0.13, 7, 'lim')
  for (const z of [-1.9, 1.7]) h.box(2.3, 0.24, 0.28, wood, { p: [0, 0.32, z] })
  // drum that hauls the beam down
  rod(h, [-0.85, 0.72, -1.75], [0.85, 0.72, -1.75], 0.17, 0.17, 7, 'go'); both(h, () => { for (let i = 0; i < 2; i++) h.box(0.08, 0.9, 0.09, 'goSam', { p: [0.92, 0.72, -1.75], r: [i * 1.57 + 0.4, 0, 0] }) })
  for (const s of [-1, 1]) rod(h, [s * 0.12, 0.8, -1.75], [s * 0.08, A + COCKED[1] * 2.7, COCKED[2] * 2.7], 0.03, 0.03, 4, 'giay', { cap: false })
  if (l === 3) {
    // a mantlet of hides and iron before the crew
    h.at([0, 0.5, 2.0], () => { h.box(2.7, 1.2, 0.12, 'goSam', { p: [0, 0.6, 0] }); for (const x of [-0.9, 0, 0.9]) h.at([x, 0.62, 0.08], () => { h.lathe([[0.36, 0], [0.36, 0.05], [0.12, 0.12]], 9, 'sat'); h.sphere(0.1, 6, 4, 'dong', { p: [0, 0.14, 0] }) }, [Math.PI / 2, 0, 0]) }, [-0.2, 0, 0])
  } else crew(h, [-1.45, 0.2, -1.55], l === 1 ? 'datDam' : 'cham', 0.9, [[0.16, 0.86, 0.36], [-0.16, 0.86, 0.4]])
  if (whole) h.at([0, A, 0], () => throwBeam(h, l))
  return { base: g.build(), head: { geo: h.build(), pivot: [0, 0.28, 0] }, height: A + 1.8, lamps, muzzle: [[0, A + 2.9, 0.9]] }
}
const beams = new Map<number, { frame: Part; beam: Part; thrown: number }>()
/**
 * The stone thrower in two pieces, for a view that wants to see it throw: `frame` in place of the head, and `beam` with its
 * axle in the space of the frame. The beam turns about x from 0 (drawn down) to `thrown`.
 */
export function mayDaParts(level: 1 | 2 | 3): { frame: Part; beam: Part; thrown: number } {
  let b = beams.get(level)
  if (!b) { const g = new Geo(); throwBeam(g, level); beams.set(level, (b = { frame: mayDa(level, false).head!, beam: { geo: g.build(), pivot: [0, AXLE[level - 1], 0] }, thrown: 2.55 })) }
  return b
}

// ------------------------------------------------------------------ where people live and work

const choppingBlock = (g: Geo, p: V3, head: PalName) => g.at(p, () => { g.cyl(0.32, 0.36, 0.5, 8, 'go'); annulusAt(g, 0.31, 0.51, 'rom', {}, 8); rod(g, [0.05, 0.6, 0], [0.62, 1.05, 0.1], 0.045, 0.045, 5, 'goSam'); g.box(0.1, 0.34, 0.2, head, { p: [0.03, 0.58, 0], r: [0, 0, 0.7] }) })
/** Rack with tools leaning on it. */
function rack(g: Geo, w: number, head: PalName, n = 4) {
  for (const s of [-1, 1]) rod(g, [(s * w) / 2, -0.3, 0], [(s * w) / 2, 1.15, 0], 0.07, 0.065, 5, 'goSam')
  rod(g, [-w / 2 - 0.15, 1.0, 0], [w / 2 + 0.15, 1.0, 0], 0.06, 0.06, 5, 'go')
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * w * 0.9; rod(g, [x, 0.02, 0.34], [x + 0.04, 1.42, -0.04], 0.04, 0.04, 4, 'rom', { cap: false }); if (i % 2) g.box(0.32, 0.18, 0.07, head, { p: [x + 0.12, 1.32, 0] }); else spike(g, [x + 0.04, 1.4, -0.04], [0, 1, -0.2], 0.09, 0.32, 4, head) }
}

function lan(l: L3): BuildingModel {
  if (l > 1) return again('nhaSan', (l - 1) as L3, l === 2 ? 1.12 : 1.0, { z: -0.35, y: 0.1, more: (g, lamps) => {
    pad(g, 5.5, 5.5, l === 2 ? 'datNen' : 'daSam', 0.1)
    if (l === 2) { g.at([2.35, 0.1, -1.1], () => logs(g, 5, 1.7, 0.18)); choppingBlock(g, [2.0, 0.1, 2.1], 'da'); g.at([-2.2, 0.1, 1.9], () => rack(g, 1.2, 'dong'), [0, 0.5, 0]); torch(g, lamps, [-0.9, 0.1, 2.5], 1.4, 'tre', 'datDam') }
    else { g.at([-2.3, 0.1, 2.1], () => rack(g, 1.3, 'thep', 5), [0, 0.35, 0]); basket(g, [1.5, 0.1, 2.35], 0.9, 'luaChin'); basket(g, [2.1, 0.1, 2.0], 0.8, 'sen', 'hoa'); g.at([-2.55, 0.1, -1.6], () => logs(g, 6, 1.6, 0.17)); lantern(g, null, [-1.45, 2.2, 1.55], 0.6); lantern(g, null, [0.95, 2.2, 1.55], 0.6) }
  } })
  const g = new Geo(), lamps: V3[] = []
  pad(g, 5.4, 5.4, 'dat', 0.07)
  g.at([-0.35, 0.05, -0.7], () => {
    for (const x of [-1.6, 0, 1.6]) { rod(g, [x, -0.3, 1.15], [x, 1.75, 1.05], 0.11, 0.1, 6, 'tre', { cap: false }); rod(g, [x, -0.3, -1.15], [x, 1.6, -1.05], 0.11, 0.1, 6, 'tre', { cap: false }) }
    g.box(3.2, 1.35, 0.08, 'romSam', { p: [0, 0.75, -1.02] }); both(g, () => g.box(0.08, 1.35, 1.9, 'rom', { p: [1.6, 0.75, -0.1] }))
    g.box(1.5, 1.3, 0.08, 'rom', { p: [-0.85, 0.72, 1.0] }); g.box(1.6, 0.12, 1.5, 'rom', { p: [0.75, 0.2, -0.2] })
    ridgeRoof(g, { w: 2.25, d: 1.85, y: 1.45, h: 1.7, n: 9, kind: 'rom', seed: 5, rise: 0.12 })
  })
  g.at([2.2, 0.06, -0.9], () => logs(g, 5, 1.8, 0.19)); choppingBlock(g, [1.75, 0.06, 1.75], 'da')
  g.at([-2.05, 0.06, 1.7], () => rack(g, 1.1, 'da', 3), [0, 0.45, 0])
  for (let i = 0; i < 4; i++) g.box(0.24, 0.05, 0.14, 'rom', { p: [1.1 + i * 0.24, 0.1, 2.2 - (i % 2) * 0.4], r: [0, i, 0] })
  ring(g, [0.1, 0.05, 1.9], 0.42, 7, 0.13, ['da', 'daSam'], 4); flame(g, [0.1, 0.1, 1.9], 0.4, 4); lamps.push([0.1, 0.6, 1.9])
  return { base: g.build(), height: 3.4, lamps }
}

function kho(l: L3): BuildingModel {
  const g = new Geo(), lamps: V3[] = []
  if (l === 1) {
    pad(g, 5.4, 5.4, 'dat', 0.07)
    // rice store of the highlands: round, on legs, with discs that no rat can climb
    g.at([-0.45, 0.05, -0.55], () => {
      for (let i = 0; i < 6; i++) { const p = polar(1.3, (i / 6) * TAU); rod(g, add(p, [0, -0.3, 0]), add(p, [0, 1.0, 0]), 0.14, 0.12, 6, 'go', { cap: false }); g.cyl(0.3, 0.34, 0.07, 8, 'da', { p: add(p, [0, 0.72, 0]) }) }
      g.cyl(1.7, 1.7, 0.16, 12, 'goSam', { p: [0, 0.96, 0] })
      g.lathe([[1.42, 1.1], [1.62, 1.8], [1.55, 2.5]], 14, 'rom')
      for (const y of [1.3, 1.8, 2.3]) g.lathe([[1.5 + (y === 1.8 ? 0.13 : 0.04), y - 0.05], [1.56 + (y === 1.8 ? 0.13 : 0.04), y], [1.5 + (y === 1.8 ? 0.13 : 0.04), y + 0.05]], 14, 'romSam')
      sawBelt(g, 1.6, 1.36, 0.36, 14, 'romSam', { rt: 1.66 })
      for (const [r0, r1, y0, y1] of [[1.0, 2.2, 3.2, 2.2], [0.05, 1.35, 4.05, 2.95]]) { g.lathe([[r1, y0 - (y0 - y1)], [lerp(r0, r1, 0.5), lerp(y0, y1, 0.5) + 0.06], [r0, y0]], 14, 'rom'); sawBelt(g, r1, y1 + 0.01, -0.26, 14, 'rom', { rt: r1 + 0.08 }) }
      g.lathe([[0.3, 3.9], [0.2, 4.2], [0.001, 4.35]], 7, 'romSam')
      g.at([0, 1.2, 1.56], () => door(g, 0.75, 1.0, 'go'), [-0.05, 0, 0])
      both(g, () => rod(g, [0.3, 0, 2.5], [0.28, 1.25, 1.72], 0.07, 0.07, 5, 'goSam')); for (let i = 0; i < 4; i++) rod(g, [-0.3, 0.2 + i * 0.27, 2.38 - i * 0.17], [0.3, 0.2 + i * 0.27, 2.38 - i * 0.17], 0.055, 0.055, 4, 'go', { cap: false })
    })
    g.at([2.15, 0.06, -0.8], () => logs(g, 6, 2.0, 0.2)); g.at([1.9, 0.06, 1.2], () => jar(g, 0.9, 'datDam', 'vai')); g.at([2.4, 0.06, 1.9], () => jar(g, 0.7, 'phuSa', null)); sack(g, [1.35, 0.06, 2.15], 0.95); sack(g, [-2.2, 0.06, 2.0], 1.0, 'rom')
    return { base: g.build(), height: 4.4, lamps: [[-0.4, 1.6, 2.0]] }
  }
  const big = l === 3, w = big ? 4.6 : 4.1, d = big ? 3.2 : 2.8, fl = big ? 0.75 : 0.85, h = big ? 1.9 : 1.65, z0 = -0.75
  pad(g, 5.6, 5.6, big ? 'da' : 'daSam', 0.1)
  if (big) terrace(g, 5.2, 3.8, 0, fl, z0, 'daSam', 'da')
  else { for (const x of [-1.7, 0, 1.7]) for (const s of [-1, 1]) { g.cyl(0.24, 0.3, 0.2, 6, 'da', { p: [x, 0.05, z0 + s] }); rod(g, [x, 0.2, z0 + s], [x, fl, z0 + s], 0.16, 0.16, 6, 'go', { cap: false }) } g.box(w + 0.5, 0.18, d + 0.6, 'goSam', { p: [0, fl, z0] }) }
  g.box(w, h, d, big ? 'vai' : 'go', { p: [0, fl + h / 2 + 0.05, z0] })
  // frame, boards
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const x = (i / 4 - 0.5) * w; g.box(0.18, h, 0.14, big ? 'lim' : 'goSam', { p: [x, fl + h / 2 + 0.05, z0 + (s * d) / 2] }) }
  for (const s of [-1, 1]) for (const z of [-0.33, 0, 0.33]) g.box(0.14, h, 0.18, big ? 'lim' : 'goSam', { p: [(s * w) / 2, fl + h / 2 + 0.05, z0 + z * d] })
  g.box(w + 0.1, 0.16, d + 0.12, big ? 'lim' : 'goSam', { p: [0, fl + 0.55, z0] })
  g.at([0, fl + 0.08, z0 + d / 2 + 0.06], () => door(g, 1.2, 1.35, big ? 'son' : 'goSam', 'vang'))
  if (big) both(g, () => g.at([1.55, fl + 1.2, z0 + d / 2 + 0.06], () => lattice(g, 0.7, 0.6, 'lim')))
  steps(g, 0, z0 + d / 2 + 0.3, 1.5, 3, fl, 0.3, 'da', 'daSam')
  if (!big) {
    ridgeRoof(g, { w: 2.75, d: 2.15, y: 2.3, h: 1.6, n: 11, kind: 'phuSa', gable: 'go', rise: 0.12, floor: 2.3, up: 0.06 })
    lamps.push([0.9, 2.0, 1.2]); lantern(g, null, [1.0, 2.25, 1.2], 0.55)
  } else {
    tiled(g, { w: 3.0, d: 2.25, y: 2.55, h: 1.9, ridge: 1.3, gab: 1, lift: 0.34, out: 0.2, cut: 0.42 }, { rows: 2, n: 12, top: 'ngoi', under: 'ngoiSam', ridge: 'da', trim: 'goSam', soffit: 'goSam', cols: 8, thick: 0.17, curl: 0.6 })
    // loft with vents, and the beam sacks are hauled up by
    g.at([0, 0, 0], () => { g.box(4.5, 0.08, 2.6, 'goSam', { p: [0, 3.25, 0] }); g.box(3.0, 0.6, 1.9, 'lim', { p: [0, 3.55, 0] }); for (const x of [-0.95, 0, 0.95]) g.at([x, 3.55, 0.98], () => lattice(g, 0.6, 0.4, 'rom', 'muc', 4)) })
    ridgeRoof(g, { w: 2.0, d: 1.4, y: 3.8, h: 0.95, n: 9, rows: 3, kind: 'ngoi', gable: 'lim', cap: 'da', rise: 0.16 })
    for (const s of [-1, 1]) lantern(g, lamps, [s * 1.35, 2.5, 1.75], 0.6)
  }
  g.at([2.2, 0.1, 1.75], () => logs(g, big ? 6 : 4, 1.5, 0.19)); crate(g, [-1.6, 0.1, 1.95], 0.8, 0.3); crate(g, [-2.3, 0.1, 1.5], 0.7, -0.2); crate(g, [-1.75, 0.74, 1.9], 0.6, 0.7)
  sack(g, [-2.45, 0.1, 2.35], 0.9); sack(g, [1.35, 0.1, 2.35], 0.95)
  // ingots stacked crosswise
  if (big) for (let y = 0; y < 3; y++) for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.24; g.box(y % 2 ? 0.7 : 0.2, 0.12, y % 2 ? 0.2 : 0.7, y === 1 ? 'thep' : 'dong', { p: [-0.95 + (y % 2 ? 0 : a), 0.17 + y * 0.13, 2.35 + (y % 2 ? a : 0)] }) }
  return { base: g.build(), height: big ? 5.0 : 4.2, lamps }
}

/** The carpenters: an open roof, a bench, something half made. */
function xuong(l: L3): BuildingModel {
  const g = new Geo(), lamps: V3[] = [], rich = l > 1, metal: PalName = rich ? 'dong' : 'da'
  pad(g, 5.6, 5.6, rich ? 'daSam' : 'dat', 0.09)
  if (rich) g.box(5.2, 0.12, 3.7, 'da', { p: [0, 0.12, -0.75] })
  for (const x of [-2.05, 0, 2.05]) for (const z of [-2.1, 0.55]) { if (rich) pillar(g, x, z, 0.12, 2.25, 0.15, 'lim', 'dong'); else rod(g, [x, -0.3, z], [x, 2.25, z], 0.14, 0.12, 6, 'go', { cap: false }) }
  for (const z of [-2.1, 0.55]) g.box(4.7, 0.18, 0.18, rich ? 'lim' : 'goSam', { p: [0, 2.25, z] })
  g.at([0, 0, -0.78], () => ridgeRoof(g, { w: 2.75, d: 2.0, y: 2.2, h: 1.6, n: 11, kind: rich ? 'ngoi' : 'rom', seed: 8, cap: rich ? 'da' : undefined, rise: 0.16, up: rich ? 0.08 : 0 }))
  g.box(4.0, 1.3, 0.1, rich ? 'go' : 'romSam', { p: [0, 0.8, -2.1] })
  // tools on the back wall
  for (let i = 0; i < 6; i++) { const x = -1.5 + i * 0.6; rod(g, [x, 0.75, -2.0], [x, 1.65, -2.0], 0.04, 0.04, 4, 'rom', { cap: false }); if (i % 3 === 0) g.box(0.34, 0.2, 0.08, metal, { p: [x + 0.1, 1.55, -1.98] }); else if (i % 3 === 1) g.box(0.2, 0.2, 0.2, 'goSam', { p: [x, 1.58, -1.98] }); else flat(g, [[-0.1, -0.5], [0.12, -0.45], [0.16, 0.1], [-0.08, 0.1]], metal, { p: [x, 1.15, -1.94] }) }
  // bench with a plank on it, shavings under
  g.at([-0.9, 0.12, -0.55], () => {
    g.box(1.9, 0.16, 0.8, 'go', { p: [0, 0.82, 0] }); four((x, z) => g.box(0.14, 0.8, 0.14, 'goSam', { p: [x * 0.78, 0.4, z * 0.28] }))
    g.box(1.6, 0.07, 0.34, 'rom', { p: [0.1, 0.94, 0.05], r: [0, 0.06, 0] }); g.box(0.3, 0.16, 0.13, 'goSam', { p: [0.45, 1.04, 0.05] })
    for (let i = 0; i < 6; i++) g.torus(0.07, 0.025, 6, 3, 'rom', { p: [-0.7 + i * 0.28, 0.06, 0.5 + (i % 2) * 0.14], r: [1.2, i, 0] })
  })
  // a wheel on the trestle
  g.at([1.35, 0.12, -0.4], () => { g.torus(0.62, 0.09, 14, 4, 'goSam', { p: [0, 0.82, 0], r: [0, 0.4, 0] }); for (let i = 0; i < 4; i++) g.box(0.09, 1.2, 0.09, 'go', { p: [0, 0.82, 0], r: [0, 0.4, (i * Math.PI) / 4] }); g.cyl(0.15, 0.15, 0.3, 7, metal, { p: [-0.06, 0.82, -0.14], r: [Math.PI / 2, 0, 0.4] }) }, [0, 0.2, 0])
  // the log being hewn in the yard, square already at one end
  g.at([0.2, 0.1, 1.95], () => { for (const x of [-1.1, 0.9]) both(g, (_, s) => rod(g, [x * s + 0.25, 0, -0.32], [x * s - 0.15, 0.55, 0.2], 0.07, 0.07, 5, 'goSam')); rod(g, [-1.7, 0.62, 0], [0.1, 0.62, 0], 0.27, 0.26, 8, 'go'); g.box(1.6, 0.42, 0.42, 'rom', { p: [0.85, 0.62, 0] }); for (const x of [-0.5, -0.1]) g.box(0.1, 0.12, 0.36, 'rom', { p: [x, 0.86, 0] }); g.box(0.3, 0.2, 0.08, metal, { p: [-1.1, 0.98, 0], r: [0, 0, 0.5] }); rod(g, [-1.14, 1.0, 0], [-0.6, 1.5, 0.12], 0.045, 0.045, 5, 'goSam') }, [0, 0.12, 0])
  g.at([2.4, 0.1, 1.5], () => logs(g, rich ? 6 : 4, 1.5, 0.18)); choppingBlock(g, [-2.35, 0.1, 1.6], metal)
  if (rich) {
    // grindstone in its trough, water below; axes of bronze and iron on the rack
    g.at([-2.2, 0.1, 0.4], () => { g.box(0.5, 0.4, 1.0, 'daSam', { p: [0, 0.2, 0] }); g.cyl(0.42, 0.42, 0.16, 12, 'da', { p: [0.08, 0.62, 0], r: [0, 0, Math.PI / 2] }); rod(g, [-0.32, 0.62, 0], [0.3, 0.62, 0], 0.05, 0.05, 5, 'dong') })
    g.at([1.7, 0.1, 2.45], () => rack(g, 1.3, 'thep', 5), [0, -0.2, 0]); for (const s of [-1, 1]) lantern(g, lamps, [s * 1.1, 2.18, 0.7], 0.6)
  } else lamps.push([0, 1.6, 0.9])
  return { base: g.build(), height: 4.0, lamps }
}

const FORGE = (l: L3) => again('loDuc', l, [1.1, 1.06, 1.04][l - 1], { y: 0.08, more: g => {
  pad(g, 5.5, 5.5, l === 1 ? 'dat' : 'daSam', 0.1)
  // what has been made so far
  g.at([[-1.9, 0.1, 2.15], [-2.0, 0.1, 2.0], [-2.1, 0.1, 2.15]][l - 1] as V3, () => rack(g, 1.1, l === 3 ? 'thep' : 'dong', l + 2), [0, 0.5, 0])
} })

// ------------------------------------------------------------------ the pyre

/** Height of the bed the dead are laid on. */
export const PYRE = [1.1, 1.5, 1.85]
/** The fires of the pyre, standing on the bed. The view lets them grow with what has been brought. */
export const PYRE_FIRE: readonly (readonly [number, number, number])[] = [[0, 0, 1.7], [-0.62, 0.2, 1.15], [0.6, -0.15, 1.2]]
/** Plain, clean and square: they were enemies, and they are sent off as the dead should be. */
function thieu(l: L3): BuildingModel {
  const g = new Geo(), lamps: V3[] = [], top = PYRE[l - 1], y0 = [0.22, 0.5, 0.85][l - 1]
  pad(g, 5.3, 5.3, ['dat', 'daSam', 'daSam'][l - 1] as PalName, 0.08)
  if (l === 1) { g.lathe([[2.15, 0], [2.0, 0.2], [0.001, 0.22]], 12, 'datDam', { flat: true }); ring(g, [0, 0.05, 0], 2.12, 16, 0.26, ['da', 'daSam', 'da'], 14) }
  else if (l === 2) { terrace(g, 4.4, 4.2, 0, y0, 0, 'daSam', 'da'); steps(g, 0, 2.1, 1.6, 2, y0, 0.3, 'da', 'daSam') }
  else { terrace(g, 5.0, 4.6, 0, 0.45, -0.1, 'daSam', 'da'); terrace(g, 3.9, 3.6, 0.45, y0, -0.1, 'daSam', 'da'); steps(g, 0, 2.2, 1.8, 2, 0.45, 0.28, 'da', 'daSam'); steps(g, 0, 1.7, 1.5, 1, y0, 0.36, 'da', 'da', 0.45); for (const z of [1.76, -1.96]) saw(g, [-1.8, 0.5, z], [1.8, 0.5, z], [0, 0.2, 0], 12, 'dongRi') }
  // wood laid crosswise, glowing at the heart
  const n = 4, r = (top - y0) / (n * 2) * 1.02
  annulusAt(g, 1.35, y0 + 0.02, 'muc', {}, 10)
  for (let i = 0; i < 7; i++) g.ball(0.2, 0, i % 3 ? 'lua' : 'muc', { p: polar(i ? 0.55 : 0, i * 1.05, y0 + 0.16), r: [i, i, 0], line: 0 })
  g.box(1.1, (top - y0) * 0.6, 0.8, 'lua', { p: [0, y0 + (top - y0) * 0.36, 0], line: 0 })
  for (let k = 0; k < n; k++) for (let i = 0; i < 4; i++) {
    const o = (i / 3 - 0.5) * (k % 2 ? 2.1 : 1.35), y = y0 + r + k * r * 2, e = k % 2 ? 0.95 : 1.3, c: PalName = (i + k) % 3 === 0 ? 'goSam' : l === 3 ? 'lim' : 'go'
    const a: V3 = k % 2 ? [o, y, -e] : [-e, y, o], b: V3 = k % 2 ? [o, y, e] : [e, y, o]
    rod(g, a, b, r * 0.98, r * 0.94, 6, c, { cap: false })
    for (const [p, s] of [[a, -1], [b, 1]] as [V3, number][]) g.add(new THREE.CircleGeometry(r * 0.92, 6), 'rom', { p, r: k % 2 ? [0, s > 0 ? 0 : Math.PI, 0] : [0, (s * Math.PI) / 2, 0] })
  }
  for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1; leaf(g, [-1.0 + i * 0.25, top + 0.02, 0], [0.1 * s, 0.03, s], 0.85, 0.36, i % 3 ? 'rom' : 'romSam', { droop: 0.2, full: true }) }
  for (const [x, z] of [[-0.75, 0.86], [0.7, 0.86], [1.28, -0.2], [-1.28, 0.1], [0, -0.9]]) flame(g, [x, y0 + 0.12, z], 0.5, 3, x * 5)
  lamps.push([0, top + 0.35, 0.4])
  if (l === 1) for (const s of [-1, 1]) pole(g, [s * 2.2, 0.05, -2.0], 2.9, { long: 'giay' })
  if (l === 2) { four((x, z) => { g.box(0.42, 0.62, 0.42, 'da', { p: [x * 1.92, y0 + 0.3, z * 1.82] }); g.box(0.52, 0.1, 0.52, 'daSam', { p: [x * 1.92, y0 + 0.64, z * 1.82] }) }); for (const s of [-1, 1]) { g.lathe([[0.1, 0], [0.24, 0.16], [0.2, 0.18]], 7, 'dong', { p: [s * 1.92, y0 + 0.68, 1.82] }); flame(g, [s * 1.92, y0 + 0.82, 1.82], 0.36, 3, s); pole(g, [s * 2.42, 0.05, -2.2], 3.5, { long: 'giay', trim: 'luaChin' }) } }
  if (l === 3) {
    four((x, z) => { const p: V3 = [x * 2.15, 0.45, z * 1.95 - 0.1]; rod(g, p, add(p, [0, 1.7, 0]), 0.17, 0.15, 7, 'lim', { cap: false }); for (const y of [0.4, 1.35]) rod(g, add(p, [0, y, 0]), add(p, [0, y + 0.12, 0]), 0.2, 0.2, 7, 'dong', { cap: false }); g.lathe([[0.16, 1.7], [0.34, 1.95], [0.3, 2.0], [0.001, 1.92]], 8, 'dong', { p }); flame(g, add(p, [0, 1.94, 0]), 0.42, 3, x + z) })
    for (const s of [-1, 1]) { pole(g, [s * 2.5, 0.05, -2.45], 4.3, { long: 'giay', trim: 'luaChin', top: 'vang' }); lamps.push([s * 2.15, 2.6, 1.85]) }
    // two cranes to carry the souls
    both(g, () => g.at([1.55, y0, 1.35], () => crane(g, 1.5, 'dong', 'vang'), [0, -0.3, 0]))
  }
  return { base: g.build(), height: top + 0.7, lamps }
}

// ------------------------------------------------------------------ market, guests

/** Striped cloth on four sticks, a counter under it. */
function stall(g: Geo, p: V3, yaw: number, w: number, a: PalName, b: PalName, goods: (g: Geo) => void, k = 1.24) {
  g.at(p, () => {
    const d = 1.5, n = 6
    for (const s of [-1, 1]) { rod(g, [(s * w) / 2, -0.3, 0.62], [(s * w) / 2, 1.72, 0.66], 0.065, 0.06, 5, 'tre', { cap: false }); rod(g, [(s * w) / 2, -0.3, -0.7], [(s * w) / 2, 2.35, -0.7], 0.065, 0.06, 5, 'tre', { cap: false }) }
    const at = (x: number, k: number): V3 => { const u = (x / w) * 2 - 1; return [(x - w / 2) * 1.12, lerp(2.36, 1.74, k) - 0.12 * Math.sin(k * Math.PI) - 0.07 * (1 - u * u), lerp(-0.82, d * 0.62, k)] }
    for (let i = 0; i < n; i++) {
      const x0 = (i / n) * w, x1 = ((i + 1) / n) * w, c = i % 2 ? b : a, sway: Sway = (_x, y, z) => (z > 0.9 ? [0.02, 0, 0.09 * Math.max(0, 1.75 - y) / 0.3, x0 * 2] : [0, 0, 0, 0])
      sheet(g, [1, 0.5, 0].map(k => [at(x0, k), at(x1, k)]), c)
      const A = at(x0, 1), B = at(x1, 1), m = mix(A, B, 0.5)
      g.tris([...A, ...add(A, [0, -0.16, 0.02]), ...B, ...B, ...add(A, [0, -0.16, 0.02]), ...add(B, [0, -0.16, 0.02]), ...add(A, [0, -0.16, 0.02]), ...add(m, [0, -0.32, 0.02]), ...add(B, [0, -0.16, 0.02])], c, { anim: sway })
    }
    g.box(w * 0.94, 0.1, 0.9, 'go', { p: [0, 0.72, 0.02] }); g.box(w * 0.9, 0.55, 0.06, 'romSam', { p: [0, 0.42, 0.4] })
    for (const s of [-1, 1]) g.box(0.1, 0.7, 0.8, 'goSam', { p: [s * w * 0.44, 0.35, 0] })
    g.at([0, 0.77, 0.05], () => goods(g))
  }, [0, yaw, 0], k)
}
const FRUIT = (g: Geo) => { basket(g, [-0.55, 0, 0], 0.85, 'luaChin', 'vang'); basket(g, [0.08, 0, 0.05], 0.85, 'hoa', 'sen'); basket(g, [0.66, 0, 0], 0.8, 'la', 'treNon') }
const CLOTH = (g: Geo) => { (['cham', 'son', 'vai', 'luaChin', 'xanhLa'] as PalName[]).forEach((c, i) => rod(g, [-0.6 + i * 0.3, 0.12 + (i % 2) * 0.03, -0.32], [-0.6 + i * 0.3, 0.12 + (i % 2) * 0.03, 0.36], 0.13, 0.13, 7, c)) }
const POTS = (g: Geo) => { for (const [x, z, h, c] of [[-0.6, 0, 0.5, 'datDam'], [-0.2, 0.12, 0.38, 'dongRi'], [0.18, -0.05, 0.55, 'phuSa'], [0.6, 0.06, 0.44, 'cham']] as [number, number, number, PalName][]) g.at([x, 0, z], () => jar(g, h, c, null)) }
const BRONZE = (g: Geo) => { drum(g, [-0.5, 0, 0], 0.27); for (let i = 0; i < 3; i++) { g.lathe([[0.1, 0], [0.2, 0.14], [0.18, 0.16]], 7, 'dong', { p: [0.1 + i * 0.3, 0, 0.12 - (i % 2) * 0.24] }) } }
const FISH = (g: Geo) => { for (let i = 0; i < 5; i++) { const x = -0.6 + i * 0.3; leaf(g, [x, 0.06, -0.3], [0.05, 0, 1], 0.6, 0.2, i % 2 ? 'ca' : 'caBung', { droop: 0, fold: -0.3, full: true }); g.tris([x, 0.08, -0.26, x - 0.1, 0.1, -0.42, x + 0.1, 0.1, -0.42], 'ca') } }

function cho(l: L3): BuildingModel {
  const g = new Geo(), lamps: V3[] = [], rich = l > 1
  pad(g, 7.5, 5.5, rich ? 'daSam' : 'san', 0.09)
  if (rich) g.box(7.2, 0.06, 5.2, 'da', { p: [0, 0.11, 0] })
  const y = rich ? 0.13 : 0.09
  stall(g, [-2.5, y, -0.9], 0.2, 1.9, 'son', 'giay', FRUIT)
  if (rich) stall(g, [2.5, y, -0.9], -0.2, 1.9, 'cham', 'giay', BRONZE); else stall(g, [2.45, y, -0.9], -0.2, 1.9, 'cham', 'giay', CLOTH)
  if (rich) {
    // the hall in the middle: scales, the keeper's table, the drum that opens the market
    for (const x of [-1.05, 1.05]) for (const z of [-2.1, -0.35]) pillar(g, x, z, y, 2.6, 0.14, 'son', 'vang')
    g.at([0, 0, -1.22], () => { tiled(g, { w: 1.75, d: 1.5, y: 2.72, h: 1.5, ridge: 0.7, gab: 0.55, lift: 0.46, out: 0.26 }, { rows: 3, n: 8, top: 'ngoi', under: 'ngoiSam', ridge: 'giay', trim: 'son', soffit: 'goSam', cols: 8, thick: 0.17, curl: 0.8 }) })
    g.box(1.5, 0.8, 0.7, 'lim', { p: [0, y + 0.4, -0.7] }); rod(g, [0, y + 0.8, -0.7], [0, y + 1.6, -0.7], 0.04, 0.04, 5, 'vang'); rod(g, [-0.42, y + 1.52, -0.7], [0.42, y + 1.58, -0.7], 0.03, 0.03, 4, 'vang'); for (const s of [-1, 1]) g.lathe([[0.02, 0], [0.18, 0.06], [0.18, 0.08]], 8, 'dong', { p: [s * 0.4, y + 1.12, -0.7] })
    drum(g, [0, y, -1.7], 0.5)
    stall(g, [-2.55, y, 1.45], 0.5, 1.6, 'luaChin', 'son', CLOTH, 1.05); stall(g, [2.55, y, 1.45], -0.5, 1.6, 'xanhLa', 'giay', POTS, 1.05)
    // lights strung from the hall to the stalls
    for (const s of [-1, 1]) { g.tube([[s * 1.1, 2.6, -0.2], [s * 1.9, 2.2, 0.3], [s * 2.9, 2.35, 0.8]], 0.02, 'muc', { seg: 5, rad: 3 }); lantern(g, lamps, [s * 1.75, 2.26, 0.22], 0.5); lantern(g, null, [s * 1.0, 2.6, 0.1], 0.6) }
  } else {
    stall(g, [0, y, -1.45], 0, 1.75, 'luaChin', 'son', POTS)
    pole(g, [-3.5, 0.05, 1.2], 3.4, { size: 0.9 }); lamps.push([0, 1.9, -0.4])
  }
  // mats on the ground: greens, fish, a pair of jars
  g.at([-0.75, y + 0.01, 1.75], () => { g.box(1.3, 0.04, 0.95, 'rom'); g.at([0, 0.02, 0], () => FISH(g)) }, [0, 0.15, 0])
  g.at([0.95, y + 0.01, 1.95], () => { g.box(1.2, 0.04, 0.9, 'romSam'); for (let i = 0; i < 6; i++) for (const a of [0, 2.1, 4.2]) leaf(g, [-0.4 + (i % 3) * 0.4, 0.04, i < 3 ? -0.2 : 0.22], [Math.sin(a), 0.7, Math.cos(a)], 0.3, 0.2, i % 2 ? 'treNon' : 'la', { droop: 0.2 }) }, [0, -0.2, 0])
  for (const x of rich ? [3.45] : [-2.7, 2.9]) { g.at([x, y, 2.05], () => jar(g, 0.75, 'datDam', 'vai')); sack(g, [x - 0.55, y, 2.3], 0.8, 'rom') }
  return { base: g.build(), height: rich ? 4.8 : 3.4, lamps }
}

/** The guest house: hosts keep the best roof they have for those who come from far away. */
function khach(l: L3): BuildingModel {
  if (l === 3) return again('nhaSan', 3, 1.06, { z: -0.35, y: 0.14, more: (g, lamps) => {
    pad(g, 7.5, 5.5, 'daSam', 0.12); g.box(7.0, 0.08, 5.0, 'da', { p: [0, 0.12, 0] })
    for (const s of [-1, 1]) { pole(g, [s * 3.45, 0.12, 1.5], 4.8, { size: 1.05, top: 'vang' }); pole(g, [s * 3.45, 0.12, -1.6], 4.4, { long: 'son', trim: 'luaChin', top: 'vang' }); torch(g, lamps, [s * 1.35, 0.12, 2.35], 1.5, 'lim'); lantern(g, null, [s * 1.6, 2.55, 1.35], 0.65); g.at([s * 2.45, 0.14, 2.05], () => drum(g, [0, 0, 0], 0.42)) }
  } })
  const g = new Geo(), lamps: V3[] = []
  if (l === 1) {
    pad(g, 7.4, 5.4, 'datNen', 0.12)
    for (const x of [-2.9, -1.0, 1.0, 2.9]) { rod(g, [x, -0.2, 0.95], [x, 2.0, 0.95], 0.14, 0.12, 6, 'tre', { cap: false }); rod(g, [x, -0.2, -2.05], [x, 2.0, -2.05], 0.14, 0.12, 6, 'tre', { cap: false }) }
    g.box(5.8, 1.7, 0.1, 'rom', { p: [0, 0.95, 0.05] }); g.box(5.8, 1.7, 0.1, 'romSam', { p: [0, 0.95, -2.0] }); both(g, () => g.box(0.1, 1.7, 2.0, 'romSam', { p: [2.85, 0.95, -1.0] }))
    g.at([0, 0.12, 0.12], () => door(g, 1.0, 1.5, 'go')); both(g, () => g.at([1.9, 1.1, 0.12], () => lattice(g, 0.85, 0.65, 'tre', 'muc', 5)))
    g.at([0, 0, -0.55], () => ridgeRoof(g, { w: 3.6, d: 2.15, y: 1.95, h: 1.85, n: 14, rows: 4, kind: 'rom', seed: 14, rise: 0.22 }))
    // bench on the veranda, the wine jar with its straws, a place to tie horses
    g.box(1.6, 0.1, 0.42, 'go', { p: [2.0, 0.56, 0.62] }); for (const x of [1.35, 2.65]) g.box(0.1, 0.5, 0.36, 'goSam', { p: [x, 0.3, 0.62] })
    g.at([-1.7, 0.12, 1.65], () => { jar(g, 0.9, 'datDam', 'la'); for (const a of [0.4, 2.3, 4.3]) g.tube([[0, 0.8, 0], polar(0.16, a, 1.25), polar(0.45, a, 1.3), polar(0.58, a, 1.05)], 0.04, 'treNon', { seg: 4, rad: 4 }) })
    for (const x of [1.5, 3.1]) rod(g, [x, -0.3, 2.2], [x, 1.0, 2.2], 0.09, 0.09, 5, 'go'); rod(g, [1.3, 0.85, 2.2], [3.3, 0.85, 2.2], 0.075, 0.075, 5, 'tre')
    pole(g, [-3.35, 0.1, 1.9], 4.2, { size: 1.05 }); torch(g, lamps, [0.95, 0.12, 1.75], 1.4, 'tre', 'datDam')
    return { base: g.build(), height: 4.2, lamps }
  }
  terrace(g, 7.3, 5.0, -DEEP, 0.4, -0.35, 'daSam', 'da'); steps(g, 0, 2.15, 2.0, 2, 0.4, 0.3, 'da', 'daSam')
  for (const x of [-3.1, -1.85, -0.75, 0.75, 1.85, 3.1]) pillar(g, x, 1.35, 0.4, 2.1, 0.14, 'son', 'vang')
  g.box(6.4, 1.95, 2.7, 'vai', { p: [0, 1.38, -0.95] })
  for (const x of [-3.2, -1.85, -0.75, 0.75, 1.85, 3.2]) for (const z of [0.42, -2.32]) g.box(0.18, 1.95, 0.14, 'lim', { p: [x, 1.38, z] })
  for (const z of [0.42, -2.32]) g.box(6.5, 0.16, 0.12, 'lim', { p: [0, 0.6, z] })
  g.at([0, 0.42, 0.46], () => door(g, 1.15, 1.6, 'son', 'vang')); both(g, () => { g.at([1.3, 1.45, 0.45], () => lattice(g, 0.8, 0.8, 'lim', 'muc', 4)); g.at([2.52, 1.45, 0.45], () => lattice(g, 0.95, 0.8, 'lim', 'muc', 5)) })
  g.box(6.6, 0.22, 0.22, 'lim', { p: [0, 2.46, 1.35] })
  g.at([0, 0, -0.5], () => tiled(g, { w: 3.75, d: 2.45, y: 2.5, h: 1.85, ridge: 2.3, gab: 0.6, lift: 0.44, out: 0.26 }, { rows: 4, n: 15, top: 'phuSa', under: 'ngoiSam', alt: 'ngoi', ridge: 'giay', trim: 'goSam', soffit: 'goSam', cols: 10, thick: 0.2, curl: 0.85 }))
  for (const s of [-1, 1]) { lantern(g, lamps, [s * 1.3, 2.3, 1.62], 0.75); lantern(g, null, [s * 2.45, 2.3, 1.62], 0.65); pole(g, [s * 3.55, 0.05, 2.3], 4.4, { size: 1.05 }) }
  g.at([2.4, 0.4, 0.95], () => { g.box(0.8, 0.36, 0.5, 'lim', { p: [0, 0.2, 0] }); g.at([-0.15, 0.38, 0], () => jar(g, 0.3, 'dongRi', null)); g.at([0.18, 0.38, 0.08], () => jar(g, 0.18, 'giay', null)) })
  return { base: g.build(), height: 4.9, lamps }
}

// ------------------------------------------------------------------ rice

/** Terraces no higher than a shin, since everybody walks across them, heavy with ripe rice. */
function ruong3(): BuildingModel {
  const g = new Geo(), q = new Rng(63), S = 0.17, N = 10
  const Z = [3.75, 1.9, 0, -1.9, -3.75], line = (k: number, y: number, inn = 0): V3[] => Array.from({ length: N + 1 }, (_, i): V3 => { const u = (i / N) * 2 - 1, w = [3.35, 3.75, 3.8, 3.7, 3.2][k] - inn; return [u * w, y, Z[k] + (k && k < 4 ? 0.3 * Math.sin(u * 2.6 + k * 1.7) : -0.45 * Math.abs(u) ** 3 * Math.sign(Z[k]))] })
  for (let k = 0; k < 4; k++) {
    const y = 0.1 + k * S, lo = line(k, y), hi = line(k + 1, y)
    sheet(g, [lo, hi], 'phuSa'); sheet(g, [line(k, -0.5), line(k, y + 0.1)], 'datSam', { flat: false })
    beam(g, lo.map(p => add(p, [0, -0.02, 0])), 0.34, 0.15, k % 2 ? 'co' : 'coSam')
    for (const s of [0, N]) beam(g, [lo[s], hi[s]].map(p => add(p, [0, -0.3, 0])), 0.32, 0.44, 'coSam')
    for (let r = 0; r < 4; r++) for (let i = 0; i < 15; i++) {
      const f = (r + 0.75) / 4.4, u = ((i + 0.5 + (r % 2) * 0.4) / 15.4) * N, a = Math.min(N - 1, Math.floor(u)), t = u - a, L = mix(lo[a], lo[a + 1], t), H = mix(hi[a], hi[a + 1], t), p = mix(L, H, f)
      if (Math.abs(p[0]) > 3.3) continue
      const h = q.range(0.44, 0.56), anim: Sway = (_x, yy) => { const m = Math.max(0, yy - y); return [0.16 * m, 0, 0.12 * m, p[0] * 1.1 + p[2] * 0.7] }
      // stalks green below, ears hanging gold
      for (let j = 0; j < 3; j++) { const b = j * 2.09 + i * 0.7 + r, d: V3 = [Math.sin(b), 0, Math.cos(b)]; if (!j) leaf(g, p, [d[0] * 0.3, 1, d[2] * 0.3], h, 0.26, 'luaNon', { droop: 0, anim }); leaf(g, add(p, [0, h * 0.7, 0]), [d[0], 0.6, d[2]], 0.5, 0.26, (i * 3 + j + r) % 5 ? 'luaChin' : 'treNon', { droop: 0.8, fold: 0.5, anim }) }
    }
  }
  beam(g, line(4, 0.1 + 3 * S), 0.34, 0.2, 'coSam')
  return { base: g.build(), height: 1.1, lamps: [] }
}

// ------------------------------------------------------------------ the heart

function loi1(): BuildingModel {
  const g = new Geo(), lamps: V3[] = []
  // trodden earth, no pad: it is only a camp
  g.lathe([[4.6, -0.3], [4.4, 0.02], [0.001, 0.05]], 16, 'dat')
  hearth(g, lamps, [0, 0.04, 0.9], 1.25, 1.35, ['da', 'daSam', 'da'], 11)
  // logs to sit on, and the pot that hangs over the fire's edge
  for (const [x, z, a] of [[-2.35, 1.5, 1.25], [2.3, 1.3, -1.2]]) g.at([x, 0.04, z], () => { rod(g, [-0.8, 0.22, 0], [0.8, 0.22, 0], 0.24, 0.22, 7, 'go', { cap: false }); for (const s of [-1, 1]) g.add(new THREE.CircleGeometry(0.22, 7), 'rom', { p: [s * 0.8, 0.22, 0], r: [0, (s * Math.PI) / 2, 0] }) }, [0, a, 0])
  // a tent of branches and straw, open to the fire: the king sleeps here
  g.at([-0.15, 0.04, -2.35], () => {
    const T = (m: number): Slope => (s, v) => [m * 1.65 * (1 - v), lerp(0.02, 2.1, v) - 0.12 * Math.sin(v * Math.PI), m * lerp(1.45, -1.4, s) * (1 + 0.06 * v)]
    for (const m of [1, -1]) clad(g, T(m), { rows: 4, n: 7, top: 'rom', under: 'romSam', jag: 0.8, lift: 0.13, bite: 0.7, cols: 5, rng: new Rng(4 + m) })
    for (const z of [-1.3, 1.35]) for (const m of [1, -1]) rod(g, [m * 1.6, 0, z], [-m * 0.28, 2.45, z], 0.07, 0.055, 5, 'go', { cap: false })
    rod(g, [0, 2.12, -1.75], [0, 2.12, 1.8], 0.08, 0.07, 5, 'goSam'); g.tris([-1.5, 0, -1.25, 1.5, 0, -1.25, 0, 2.0, -1.25], 'romSam')
    g.box(1.5, 0.12, 2.0, 'rom', { p: [0, 0.07, 0.1] }); rod(g, [-0.5, 0.22, -0.4], [0.5, 0.22, -0.4], 0.14, 0.14, 6, 'cham')
  })
  // the banner he carried here, set in a heap of stones
  ring(g, [2.55, 0.04, -1.15], 0.26, 5, 0.2, ['da', 'daSam'], 9); rod(g, [2.55, 0, -1.15], [2.6, 3.6, -1.15], 0.06, 0.05, 5, 'goSam'); spike(g, [2.6, 3.58, -1.15], [0, 1, 0], 0.12, 0.42, 4, 'dong')
  g.at([2.64, 2.95, -1.15], () => festivalFlag(g, 1.0, 0.3, { colours: ['son', 'sonSam', 'luaChin'] }))
  for (let i = 0; i < 6; i++) rod(g, [-2.6 + i * 0.14, 0.1 + (i % 2) * 0.12, -1.6], [-2.3 + i * 0.1, 0.12 + (i % 3) * 0.1, -0.35], 0.07, 0.05, 5, i % 2 ? 'go' : 'goSam')
  g.at([-1.75, 0.04, -0.6], () => jar(g, 0.55, 'datDam', null))
  return { base: g.build(), height: 3.0, lamps }
}

/** The long house of the drums: on stilts, straw to the ground nearly, the ridge ending in crossed horns. */
function loi2(): BuildingModel {
  const g = new Geo(), lamps: V3[] = [], fl = 1.3, Z = -1.75
  pad(g, 9.3, 9.3, 'dat', 0.1, 0, 0.2)
  hearth(g, lamps, [0, 0.1, 3.15], 1.25, 1.5, ['da', 'daSam', 'da'], 12)
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) rod(g, [-3.6 + i * 1.44, 0, Z + s * 1.45], [-3.6 + i * 1.44, fl, Z + s * 1.4], 0.18, 0.16, 6, 'go', { cap: false })
  g.box(8.2, 0.2, 3.7, 'goSam', { p: [0, fl, Z + 0.15] }); for (const z of [1.35, 1.65]) g.box(8.2, 0.08, 0.26, 'go', { p: [0, fl + 0.12, Z + z] })
  g.box(7.5, 1.35, 2.5, 'rom', { p: [0, fl + 0.75, Z - 0.15] })
  // woven walls: lozenges between the posts
  const t: number[] = [], zf = Z + 1.115
  for (let i = 0; i < 10; i++) { const x = -3.4 + i * 0.755; if (Math.abs(x) < 0.7) continue; for (const y of [fl + 0.5, fl + 1.0]) t.push(x - 0.32, y, zf, x, y - 0.22, zf, x + 0.32, y, zf, x - 0.32, y, zf, x + 0.32, y, zf, x, y + 0.22, zf) }
  g.tris(t, 'romSam')
  for (let i = 0; i < 6; i++) rod(g, [-3.6 + i * 1.44, fl, zf + 0.05], [-3.6 + i * 1.44, fl + 1.5, zf + 0.05], 0.1, 0.1, 5, 'go', { cap: false })
  g.at([0, fl + 0.1, zf + 0.06], () => door(g, 1.1, 1.3, 'goSam'))
  g.at([0, 0, Z], () => {
    const S = ridgeRoof(g, { w: 4.45, d: 2.45, y: 2.3, h: 2.3, rw: 4.5, rise: 0.75, up: 0.12, n: 17, rows: 5, kind: 'rom', seed: 31, gable: 'romSam', floor: 2.4 })
    both(g, () => { const e = S(1, 1); for (const s of [-1, 1]) beam(g, [S(1, -0.05).map((v, i) => (i === 2 ? v * s : v)) as V3, add(e, [0.06, 0.05, 0]), add(e, [0.16, 0.7, -0.42 * s])], 0.2, 0.18, 'goSam', { up: [1, 0, 0] }) })
    // birds on the ridge, as on the drums
    for (const [x, a] of [[-1.5, 0.5], [1.5, -0.5]]) g.at([x, S(0.5 + x / 9, 1)[1] + 0.32, 0], () => lac(g, 0.8, 'go', 'son'), [0, a, 0])
  })
  both(g, () => rod(g, [0.42, 0, 1.5], [0.4, fl + 0.6, Z + 1.95], 0.09, 0.09, 5, 'goSam'))
  for (let i = 0; i < 5; i++) { const p = mix([0, 0, 1.5], [0, fl, Z + 2.1], (i + 0.75) / 5); g.box(0.82, 0.09, 0.2, 'go', { p }) }
  // yard: seats, jars, racks, flags
  for (const [x, z, a] of [[-2.4, 3.4, 1.3], [2.4, 3.4, -1.3]]) g.at([x, 0.1, z], () => rod(g, [-0.85, 0.22, 0], [0.85, 0.22, 0], 0.24, 0.22, 7, 'go'), [0, a, 0])
  g.at([-3.3, 0.1, 1.25], () => jar(g, 1.0, 'datDam', 'la')); g.at([-2.5, 0.1, 1.05], () => jar(g, 0.75, 'phuSa', 'vai')); g.at([3.2, 0.1, 1.1], () => rack(g, 1.5, 'da', 5), [0, -0.3, 0])
  for (const s of [-1, 1]) pole(g, [s * 4.2, 0.1, 2.6], 4.7, { size: 1.15, colours: s > 0 ? undefined : ['son', 'luaChin', 'giay', 'son'] })
  both(g, () => { for (const y of [0.9, 1.35]) rod(g, [4.05, fl + y - 0.4, Z + 1.75], [0.75, fl + y - 0.4, Z + 1.75], 0.06, 0.06, 5, 'tre') })
  torch(g, lamps, [-1.15, 0.1, 1.45], 1.6, 'tre', 'datDam'); torch(g, null, [1.15, 0.1, 1.45], 1.6, 'tre', 'datDam')
  return { base: g.build(), height: 5.6, lamps }
}

/** Village hall: one great sweeping roof, twice as tall as the walls it covers. */
function loi3(): BuildingModel {
  const g = new Geo(), lamps: V3[] = [], F = 0.62, Z = -1.5
  pad(g, 9.4, 9.4, 'san', 0.1, 0, 0.2)
  terrace(g, 8.8, 5.6, 0, F, Z, 'daSam', 'da'); steps(g, 0, Z + 2.8, 2.6, 3, F, 0.32, 'da', 'daSam')
  hearth(g, lamps, [0, 0.42, 3.55], 1.02, 1.5, null)
  g.lathe([[1.4, 0], [1.34, 0.36], [1.12, 0.42], [1.02, 0.3]], 12, 'da', { p: [0, 0.08, 3.55], flat: true }); g.at([0, 0.52, 3.55], () => sawRing(g, 1.1, 1.3, 14, 'daSam'))
  const BAY = [0.95, 2.35, 3.7]
  for (const z of [Z + 1.95, Z - 1.75]) for (const b of BAY) for (const s of [1, -1]) pillar(g, s * b, z, F, 2.2, 0.185, 'son', 'vang', 'da', 7)
  g.box(8.0, 0.26, 0.28, 'son', { p: [0, F + 2.2, Z + 1.95] }); saw(g, [-3.6, F + 2.08, Z + 2.1], [3.6, F + 2.08, Z + 2.1], [0, -0.24, 0], 22, 'vang')
  g.box(7.4, 2.1, 0.12, 'go', { p: [0, F + 1.05, Z - 1.7] }); both(g, () => {
    g.box(0.12, 2.1, 3.0, 'go', { p: [3.7, F + 1.05, Z - 0.2] })
    for (const x of [1.4, 1.95, 2.75, 3.3]) g.at([x, F, Z + 1.3], () => { g.box(0.52, 1.85, 0.1, 'go', { p: [0, 0.93, 0] }); g.box(0.38, 0.55, 0.06, 'sonSam', { p: [0, 0.42, 0.05] }); g.at([0, 1.25, 0.05], () => lattice(g, 0.38, 0.8, 'rom', 'muc', 3)) })
  })
  // the open bay: altar and sun
  g.box(1.9, 2.0, 0.1, 'sonSam', { p: [0, F + 1.0, Z + 0.3] }); g.box(1.4, 0.7, 0.5, 'son', { p: [0, F + 0.35, Z + 0.7] }); saw(g, [-0.65, F + 0.66, Z + 0.96], [0.65, F + 0.66, Z + 0.96], [0, -0.34, 0], 5, 'vang')
  g.at([0, F + 1.4, Z + 0.38], () => { annulus(g, 0, 0.5, 14, 'dongRi'); g.at([0, 0.02, 0], () => { sun(g, 0.17, 0.44, 10, 0.08, 'vang'); annulus(g, 0.45, 0.54, 14, 'vang') }) }, [Math.PI / 2, 0, 0]); lamps.push([0, F + 1.5, Z + 1.2])
  g.at([0, 0, Z], () => {
    const R = tiled(g, { w: 4.45, d: 2.9, y: F + 2.25, h: 2.75, ridge: 2.75, gab: 0.6, lift: 0.85, out: 0.36 }, { rows: 6, n: 18, top: 'ngoi', under: 'ngoiSam', ridge: 'giay', trim: 'son', soffit: 'goSam', gable: 'son', cols: 12, thick: 0.26, curl: 1.15 })
    both(g, () => { const x = -2.75; leaf(g, [x, R.ridgeY + 0.2, 0], [-0.4, 1, 0], 0.95, 0.5, 'vang', { droop: -0.1, full: true }); leaf(g, [x + 0.35, R.ridgeY + 0.15, 0], [0.5, 0.7, 0], 0.7, 0.4, 'son', { droop: -0.1, full: true }) })
    g.at([0, R.ridgeY + 0.62, 0], () => { for (const s of [1, -1]) g.at([0, 0, 0], () => { annulus(g, 0, 0.34, 12, 'giay'); sawRing(g, 0.34, 0.58, 10, 'son') }, [(s * Math.PI) / 2, 0, 0]) })
  })
  for (const s of [-1, 1]) { lantern(g, lamps, [s * 1.65, F + 1.95, Z + 2.45], 0.9); lantern(g, null, [s * 3.05, F + 1.95, Z + 2.45], 0.8); pole(g, [s * 4.4, 0.08, 2.9], 5.4, { size: 1.2, top: 'vang' }); g.at([s * 2.6, 0.1, 2.6], () => drum(g, [0, 0, 0], 0.55)) }
  return { base: g.build(), height: 6.6, lamps }
}

/** Upper storey between two roofs: a band of lacquer with gilded windows. */
const storey = (g: Geo, w: number, d: number, y: number, h: number, n: number, wall_: PalName, bar: PalName) => {
  g.box(w * 2, h, d * 2, wall_, { p: [0, y + h / 2, 0] }); g.box(w * 2 + 0.4, 0.06, d * 2 + 0.24, 'goSam', { p: [0, y + 0.05, 0] })
  for (const s of [1, -1]) for (let i = 0; i < n; i++) g.at([((i + 0.5) / n - 0.5) * w * 1.8, y + h * 0.5, s * (d + 0.02)], () => lattice(g, (w * 1.8) / n - 0.26, h * 0.55, bar, 'muc', 3), [0, s > 0 ? 0 : Math.PI, 0])
}
/** Windows in both end walls and along the back of a hall, half as wide as `w` and half as deep as `d`. */
const sides = (g: Geo, w: number, d: number, y: number, z: number, h: number, n: number, bar: PalName) => {
  for (const s of [1, -1]) for (let i = 0; i < n; i++) g.at([s * (w + 0.02), y, z + ((i + 0.5) / n - 0.5) * d * 1.8], () => lattice(g, (d * 1.8) / n - 0.3, h, bar, 'muc', 3), [0, (s * Math.PI) / 2, 0])
  for (const x of [-0.66, 0, 0.66]) g.at([x * w, y, z - d - 0.02], () => lattice(g, w * 0.46, h, bar, 'muc', 4), [0, Math.PI, 0])
}
/** Great hall of the capital: two roofs of bronze-green glaze over a terrace of stone, drums and cranes at the stair. */
function loi4(): BuildingModel {
  const g = new Geo(), lamps: V3[] = [], Z = -1.4, F = 1.15
  pad(g, 9.6, 9.6, 'da', 0.12, 0, 0.16)
  terrace(g, 9.2, 6.6, 0, 0.6, Z, 'daSam', 'da'); terrace(g, 8.3, 5.7, 0.6, F, Z, 'daSam', 'da')
  for (const [a, b] of [[-4.3, -1.7], [1.7, 4.3]]) saw(g, [a, 0.14, Z + 3.32], [b, 0.14, Z + 3.32], [0, 0.32, 0], 8, 'dongRi')
  steps(g, 0, Z + 2.85, 2.8, 5, F, 0.29, 'da', 'daSam')
  both(g, () => beam(g, [[1.6, F, Z + 2.7], [1.6, 0.5, Z + 4.1], [1.6, 0.35, Z + 4.5]], 0.32, 0.36, 'da'))
  // bronze cauldron for the fire
  g.at([0, 0.12, 4.05], () => { g.lathe([[1.15, 0], [1.1, 0.16], [0.001, 0.18]], 14, 'da', { flat: true }); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; beam(g, [polar(0.72, a, 0.12), polar(0.78, a, 0.32), polar(0.58, a, 0.6)], 0.2, 0.16, 'dong') } g.lathe([[0.3, 0.46], [0.74, 0.62], [0.86, 0.9], [0.92, 0.98], [0.76, 0.98]], 12, 'dong'); g.lathe([[0.86, 0.76], [0.92, 0.82], [0.88, 0.9]], 12, 'vang') })
  hearth(g, lamps, [0, 0.98, 4.05], 0.76, 1.5, null)
  const X = [0.95, 2.2, 3.45]
  for (const z of [Z + 2.2, Z - 2.1]) for (const x of X) for (const s of [1, -1]) pillar(g, s * x, z, F, 2.2, 0.18, 'son', 'dong', 'da', 7)
  g.box(7.3, 0.26, 0.28, 'son', { p: [0, F + 2.2, Z + 2.2] }); saw(g, [-3.3, F + 2.08, Z + 2.35], [3.3, F + 2.08, Z + 2.35], [0, -0.24, 0], 20, 'dong')
  g.box(6.8, 2.15, 3.3, 'sonSam', { p: [0, F + 1.08, Z - 0.2] }); sides(g, 3.4, 1.65, F + 1.05, Z - 0.2, 1.2, 2, 'dong')
  g.at([0, F, Z + 1.5], () => { door(g, 1.5, 1.8, 'lim', 'vang'); both(g, () => { for (const x of [1.55, 2.75]) { g.at([x, 1.05, 0], () => lattice(g, 0.95, 1.2, 'dong', 'muc', 4)) } }) }); lamps.push([0, F + 1.4, Z + 2.0])
  g.at([0, 0, Z], () => {
    tiled(g, { w: 4.2, d: 3.05, y: F + 2.25, h: 2.6, ridge: 1.6, gab: 1, lift: 0.7, out: 0.34, cut: 0.4 }, { rows: 2, n: 15, top: 'dongRi', under: 'laSam', ridge: 'dong', trim: 'son', soffit: 'goSam', cols: 10, thick: 0.24, curl: 1.0 })
    storey(g, 2.85, 1.7, F + 3.1, 1.0, 5, 'son', 'vang')
    const R = tiled(g, { w: 3.35, d: 2.25, y: F + 4.0, h: 2.0, ridge: 1.9, gab: 0.58, lift: 0.72, out: 0.36 }, { rows: 4, n: 14, top: 'dongRi', under: 'laSam', ridge: 'dong', trim: 'son', soffit: 'goSam', gable: 'son', cols: 10, thick: 0.25, curl: 1.15 })
    // a drum's star on the ridge between two birds
    g.at([0, R.ridgeY + 0.62, 0], () => { for (const s of [1, -1]) g.at([0, 0, 0], () => { annulus(g, 0, 0.4, 14, 'dong'); g.at([0, 0.02, 0], () => sun(g, 0.14, 0.36, 8, 0.08, 'vang')); sawRing(g, 0.4, 0.62, 12, 'vang') }, [(s * Math.PI) / 2, 0, 0]) })
    both(g, () => g.at([1.85, R.ridgeY + 0.42, 0], () => lac(g, 0.95, 'dong', 'vang'), [0, -Math.PI / 2, 0]))
  })
  for (const s of [-1, 1]) {
    g.at([s * 2.55, 0.12, 2.75], () => { g.box(1.2, 0.3, 1.2, 'da', { p: [0, 0.15, 0] }); drum(g, [0, 0.3, 0], 0.62) })
    lantern(g, null, [s * 1.6, F + 2.0, Z + 2.75], 0.9); lantern(g, null, [s * 2.85, F + 2.0, Z + 2.75], 0.8)
    torch(g, lamps, [s * 1.65, 0.12, 3.75], 1.5, 'lim'); pole(g, [s * 4.45, 0.1, 2.6], 6.0, { long: 'son', trim: 'luaChin', top: 'vang' })
  }
  both(g, () => g.at([3.7, 0.1, 3.7], () => crane(g, 2.1, 'dong', 'vang'), [0, -0.35, 0]))
  return { base: g.build(), height: 8.4, lamps }
}

/**
 * The palace of An Dương Vương. It stands on three rings of laterite, as Cổ Loa did; three roofs under gilded ridges; before the
 * stair the golden turtle Kim Quy, and before her the fire that was once a heap of branches.
 */
function loi5(): BuildingModel {
  const g = new Geo(), lamps: V3[] = [], Z = -0.95
  const RING: [number, number, number][] = [[4.95, 0, 0.5], [4.4, 0.5, 1.0], [3.85, 1.0, 1.5]], F = 1.5
  g.lathe([[5.05, -DEEP], [4.98, 0.02]], 24, 'daSam', { flat: true })
  for (const [r, y0, y1] of RING) {
    g.lathe([[r + 0.03, y0], [r - 0.04, y1 - 0.13]], 24, 'daOng', { flat: true }); g.lathe([[r + 0.05, y1 - 0.13], [r + 0.05, y1], [r - 0.75, y1]], 24, 'da', { flat: true })
    // wall blocks picked out, a low parapet round the ring
    for (let i = 0; i < 18; i++) { const a = 0.62 + (i / 17) * (TAU - 1.24), p = (k: number, y: number) => polar(r + 0.02 + 0.02 * (y1 - y), a + k, y), q = [p(0, y0 + 0.06), p(0.1, y0 + 0.06), p(0.1, y1 - 0.18), p(0, y1 - 0.18)]; g.tris([...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]], i % 3 ? 'ngoi' : 'datSam') }
  }
  annulusAt(g, 3.4, F - 0.01, 'da', {}, 24)
  for (let i = 0; i < 14; i++) { const a = 0.85 + (i / 13) * (TAU - 1.7); g.box(0.62, 0.3, 0.2, 'daOng', { p: polar(4.78, a, 0.64), r: [0, a, 0] }); g.box(0.68, 0.07, 0.26, 'da', { p: polar(4.78, a, 0.82), r: [0, a, 0] }) }
  // two flights, the turtle on the ramp between
  for (const s of [-1, 1]) for (const [r, y0, y1] of RING) for (let i = 0; i < 2; i++) { const y = lerp(y1, y0, (i + 1) / 3); g.box(1.15, y - y0 + 0.2, 0.34, i ? 'daSam' : 'da', { p: [s * 1.6, (y + y0 - 0.2) / 2, Math.sqrt(r * r - 2.56) + i * 0.18] }) }
  g.box(1.8, 1.75, 2.0, 'daOng', { p: [0, 0.88, 2.85] }); g.box(1.96, 0.16, 2.16, 'da', { p: [0, 1.8, 2.85] })
  saw(g, [-0.8, 0.75, 3.87], [0.8, 0.75, 3.87], [0, 0.55, 0], 5, 'vang')
  g.at([0, 1.88, 2.6], () => turtle(g, 0.84, { plate: 'vang', shell: 'dong', rim: 'vang', skin: 'vang' }))
  // the fire in the jaws of the first ring
  g.at([0, 0.5, 4.42], () => { g.lathe([[0.28, 0], [0.24, 0.14], [0.58, 0.36], [0.64, 0.44], [0.5, 0.44]], 12, 'dong'); g.lathe([[0.6, 0.32], [0.67, 0.38], [0.62, 0.44]], 12, 'vang') })
  hearth(g, lamps, [0, 0.92, 4.42], 0.56, 1.3, null)
  // ground floor
  const X = [0.85, 1.95, 3.0]
  for (const x of X) for (const s of [1, -1]) { pillar(g, s * x, Z + 2.15, F, 2.1, 0.17, 'son', 'vang', 'da', 7); pillar(g, s * x, Z - 2.0, F, 2.1, 0.17, 'son', null, null, 6) }
  g.box(6.4, 0.26, 0.28, 'son', { p: [0, F + 2.1, Z + 2.15] }); saw(g, [-2.9, F + 1.98, Z + 2.3], [2.9, F + 1.98, Z + 2.3], [0, -0.26, 0], 18, 'vang')
  g.box(5.8, 2.05, 3.0, 'sonSam', { p: [0, F + 1.03, Z] }); sides(g, 2.9, 1.5, F + 1.05, Z, 1.2, 2, 'vang')
  g.at([0, F, Z + 1.55], () => { door(g, 1.35, 1.75, 'son', 'vang'); both(g, () => { for (const x of [1.4, 2.4]) g.at([x, 1.05, 0], () => lattice(g, 0.82, 1.2, 'vang', 'muc', 3)) }) }); lamps.push([0, F + 1.5, Z + 2.1])
  g.at([0, 0, Z], () => {
    const K = { top: 'ngoi', under: 'ngoiSam', ridge: 'vang', trim: 'son', soffit: 'goSam' } as const
    tiled(g, { w: 3.75, d: 2.95, y: F + 2.15, h: 2.7, ridge: 1.2, gab: 1, lift: 0.72, out: 0.32, cut: 0.38 }, { rows: 2, n: 14, ...K, cols: 8, thick: 0.23, curl: 1.0 })
    storey(g, 2.6, 1.85, F + 3.05, 0.95, 4, 'son', 'vang')
    tiled(g, { w: 3.05, d: 2.3, y: F + 3.95, h: 2.3, ridge: 0.9, gab: 1, lift: 0.68, out: 0.32, cut: 0.4 }, { rows: 2, n: 11, ...K, cols: 8, thick: 0.22, curl: 0.95 })
    storey(g, 1.9, 1.25, F + 4.8, 0.95, 3, 'son', 'vang')
    const R = tiled(g, { w: 2.4, d: 1.75, y: F + 5.7, h: 1.75, ridge: 1.15, gab: 0.56, lift: 0.7, out: 0.34 }, { rows: 3, n: 10, ...K, cols: 8, thick: 0.23, curl: 1.05, gable: 'son' })
    // the lạc bird over the drum's sun
    g.lathe([[0.34, 0], [0.2, 0.14], [0.32, 0.36], [0.12, 0.52]], 9, 'vang', { p: [0, R.ridgeY + 0.12, 0] })
    g.at([0, R.ridgeY + 0.78, 0], () => lac(g, 1.5, 'vang', 'son'), [-0.12, 0, 0])
    both(g, () => leaf(g, [1.12, R.ridgeY + 0.2, 0], [0.45, 1, 0], 0.9, 0.46, 'vang', { droop: -0.1, full: true }))
  })
  for (const s of [-1, 1]) {
    for (const x of [1.4, 2.45]) lantern(g, null, [s * x, F + 1.95, Z + 2.7], 0.8)
    g.at([s * 2.62, F, 2.05], () => drum(g, [0, 0, 0], 0.42))
    torch(g, lamps, [s * 2.55, 0.5, 3.85], 1.5, 'lim', 'vang')
    pole(g, [s * 4.05, 0.5, 2.1], 6.6, { long: 'son', trim: 'luaChin', top: 'vang' }); pole(g, [s * 4.35, 0.5, -1.4], 5.8, { size: 1.15, top: 'vang' })
  }
  return { base: g.build(), height: 10.6, lamps }
}

/** An outpost: a yard ten paces square behind sharpened stakes, a gate to the south, the crossbow tower in the middle, a hut, a fire, two who keep watch. Higher levels stand on earth and stone and fly more colours. */
function outpost(l: L3): BuildingModel {
  const s = [1.02, 0.98, 0.98][l - 1], H = 4.7, top = [2.0, 2.3, 2.5][l - 1]
  return again('choiNo', l, s, { y: [0.1, 0.32, 0.46][l - 1], z: -0.7, more: (g, lamps) => {
    pad(g, 10.6, 10.6, (['dat', 'datNen', 'datNen'] as PalName[])[l - 1], 0.08)
    if (l > 1) pad(g, 5.6, 5.6, l > 2 ? 'da' : 'daSam', [0, 0.3, 0.44][l - 1], -0.7)
    const q = new Rng(61), wood: PalName[] = l > 2 ? ['lim', 'goSam'] : ['go', 'goSam', 'go']
    // stakes on all four sides, open before the gate
    for (const [ax, az, bx, bz] of [[-H, -H, H, -H], [H, -H, H, H], [-H, H, -H, -H], [H, H, 1.35, H], [-1.35, H, -H, H]]) {
      const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 0.44), dx = (bx - ax) / len, dz = (bz - az) / len
      for (let i = 0; i < n; i++) { const x = lerp(ax, bx, (i + 0.5) / n) + q.range(-0.03, 0.03), z = lerp(az, bz, (i + 0.5) / n) + q.range(-0.03, 0.03), h = top + q.range(-0.14, 0.16); rod(g, [x, -0.4, z], [x, h, z], 0.2, 0.18, 5, wood[i % wood.length], { cap: false }); spike(g, [x, h - 0.02, z], [0, 1, 0], 0.185, 0.36, 5, 'rom') }
      for (const y of [0.55, top - 0.45]) for (const o of [0.2]) rod(g, [ax - dz * o, y, az + dx * o], [bx - dz * o, y, bz + dx * o], 0.075, 0.075, 5, 'tre', { cap: false })
      // the foot of the wall: earth, later stone
      const w = l > 2 ? 0.5 : 0.42; loft(g, [[-0.4, w + 0.25], [l > 1 ? 0.62 : 0.3, w]].map(([y, k]) => [[ax - dz * -k, y, az + dx * -k], [bx - dz * -k, y, bz + dx * -k], [bx - dz * k * 0.6, y, bz + dx * k * 0.6], [ax - dz * k * 0.6, y, az + dx * k * 0.6]] as V3[]), l > 2 ? 'da' : l > 1 ? 'datNen' : 'datSam', { flat: true })
    }
    four((sx, sz) => { rod(g, [sx * H, -0.4, sz * H], [sx * H, top + 0.7, sz * H], 0.3, 0.26, 7, 'goSam'); spike(g, [sx * H, top + 0.68, sz * H], [0, 1, 0], 0.28, 0.5, 7, l > 1 ? 'dong' : 'rom') })
    // the gate: two posts, a lintel with horns, the leaves thrown open
    for (const o of [-1, 1]) { rod(g, [o * 1.35, -0.4, H], [o * 1.35, top + 1.1, H], 0.26, 0.23, 7, l > 1 ? 'son' : 'goSam'); g.at([o * 1.35, 0, H + 0.1], () => { for (let i = 0; i < 3; i++) g.box(0.4, top - 0.35, 0.12, i % 2 ? 'goSam' : 'go', { p: [-o * -0.22, (top - 0.35) / 2 + 0.12, 0.24 + i * 0.42], r: [0, Math.PI / 2, 0] }) }) }
    beam(g, [[-2.1, top + 1.3, H], [-1.3, top + 0.98, H], [0, top + 0.92, H], [1.3, top + 0.98, H], [2.1, top + 1.3, H]], 0.3, 0.34, l > 1 ? 'son' : 'go'); g.box(1.5, 0.52, 0.1, 'sonSam', { p: [0, top + 0.44, H + 0.12] }); for (let i = 0; i < 2; i++) g.box(0.3, 0.3, 0.04, 'vang', { p: [i * 0.6 - 0.3, top + 0.44, H + 0.19] })
    // colours on the corners, a fire, a hut of thatch, stores
    pole(g, [-H + 0.1, 0.1, H - 0.7], 6.2 + l * 0.4, { long: 'son', trim: 'vang', top: 'vang' }); pole(g, [H - 0.1, 0.1, H - 0.7], 5.6 + l * 0.4, { size: 1.05, top: 'vang' }); if (l > 1) pole(g, [H - 0.3, 0.1, -H + 0.6], 6.4, { long: 'cham', trim: 'vang' }); if (l > 2) pole(g, [-H + 0.3, 0.1, -H + 0.6], 6.8, { long: 'son', trim: 'luaChin', top: 'vang' })
    torch(g, lamps, [-2.0, 0.1, H + 0.35], 1.7); torch(g, lamps, [2.0, 0.1, H + 0.35], 1.7)
    g.at([3.1, 0.1, 2.3], () => { flame(g, [0, 0.16, 0], 0.4, 3, 2); ring(g, [0, 0, 0], 0.55, 7, 0.16, ['da', 'daSam']) })
    g.at([-3.0, 0.1, 2.0], () => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(g, [sx * 0.95, 0, sz * 0.8], [sx * 0.95, 1.25, sz * 0.8], 0.08, 0.07, 5, 'tre', { cap: false }); const S: Slope = (u, v) => [lerp(-1.3, 1.3, u), lerp(1.1, 2.1, v), lerp(1.25, 0, v)]; for (const o of [S, turned(S)]) clad(g, o, { rows: 3, n: 7, top: 'rom', under: 'romSam', jag: 0.8, lift: 0.1, bite: 0.7, cols: 4, rng: new Rng(5) }) }, [0, 0.12, 0])
    crate(g, [3.4, 0.1, -2.9], 0.75, 0.3); crate(g, [3.5, 0.68, -2.95], 0.55, -0.2); g.at([-3.3, 0.1, -2.9], () => logs(g, 6, 1.7, 0.2), [0, 0.5, 0])
    // two of the garrison before the gate, spear in hand
    for (const o of [-1, 1]) g.at([o * 2.55, 0.08, H + 0.75], () => { person(g, { shirt: o > 0 ? 'cham' : 'phuSa', low: 'goSam', sash: 'son', hands: [null, [0.42, 0.95, 0.2]] }); leafHat(g); rod(g, [0.42, 0, 0.2], [0.42, 2.3, 0.2], 0.035, 0.03, 5, 'goSam'); spike(g, [0.42, 2.28, 0.2], [0, 1, 0], 0.075, 0.36, 4, 'dong') }, [0, o * 0.25, 0])
  } })
}

/** A post with a cross-piece, wrapped in straw and tied: for those who learn. */
function dummy(g: Geo, p: V3, yaw: number, shield: PalName | null) {
  g.at(p, () => {
    rod(g, [0, -0.3, 0], [0, 1.1, 0], 0.09, 0.08, 5, 'goSam', { cap: false }); rod(g, [-0.62, 1.28, 0], [0.62, 1.28, 0], 0.07, 0.07, 5, 'go')
    g.lathe([[0.26, 0.62], [0.33, 0.8], [0.34, 1.25], [0.2, 1.5]], 9, 'rom'); g.ball(0.25, 1, 'rom', { p: [0, 1.72, 0] })
    for (const y of [0.82, 1.18]) g.torus(0.345, 0.03, 10, 4, 'son', { p: [0, y, 0], r: [Math.PI / 2, 0, 0] })
    g.torus(0.19, 0.03, 9, 4, 'romSam', { p: [0, 1.53, 0], r: [Math.PI / 2, 0, 0] })
    for (const s of [-1, 1]) g.cone(0.13, 0.3, 6, 'rom', { p: [s * 0.62, 1.28, 0], r: [0, 0, s * -1.57] })
    if (shield) { g.at([0.5, 1.05, 0.2], () => { g.lathe([[0.34, 0], [0.3, 0.07], [0.08, 0.13], [0.001, 0.14]], 10, shield, { r: [Math.PI / 2, 0, 0] }) }, [0, 0.2, 0]) }
  }, [0, yaw, 0])
}
/** Where the one who is being trained stands, and the post he strikes at. */
export const YARD = { x: 1.15, z: 1.25, yaw: 0.6 }
/** The camp: a long house at the back, the trodden yard before it with straw men, a butt for the archers, racks of arms and a drum. */
function camp(l: L3): BuildingModel {
  const g = new Geo(), lamps: V3[] = [], post: PalName = l > 2 ? 'son' : l > 1 ? 'lim' : 'go', X = 4.7, Z = 3.7
  pad(g, 9.8, 7.8, l > 2 ? 'san' : 'datNen', 0.08)
  // a fence on three sides, open to the front
  const fence = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 1.15)
    for (let i = 0; i <= n; i++) { const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n), h = 1.25 + (i % 2) * 0.1; rod(g, [x, -0.4, z], [x, h, z], 0.11, 0.1, 6, l > 1 ? 'goSam' : 'tre', { cap: false }); spike(g, [x, h - 0.02, z], [0, 1, 0], 0.105, 0.24, 6, l > 2 ? 'dong' : 'rom') }
    for (const y of [0.45, 0.95]) rod(g, [ax, y, az], [bx, y, bz], 0.06, 0.06, 5, 'tre', { cap: false })
  }
  fence(-X, 2.6, -X, -Z); fence(-X, -Z, X, -Z); fence(X, -Z, X, 2.6)
  // the long house: thatch, later tiles on a floor of stone
  const F = l > 1 ? 0.34 : 0.1
  if (l > 1) terrace(g, 6.8, 3.1, 0, F, -2.0, 'daSam', 'da')
  g.at([-0.6, 0, -2.0], () => {
    for (const x of [-2.9, -1.0, 1.0, 2.9]) for (const z of [-1.15, 1.2]) { if (l > 1) pillar(g, x, z, F, 1.75, 0.13, post, l > 2 ? 'vang' : 'dong'); else rod(g, [x, -0.3, z], [x, F + 1.75, z], 0.12, 0.11, 6, post, { cap: false }) }
    for (const z of [-1.15, 1.2]) g.box(6.1, 0.16, 0.16, l > 1 ? post : 'goSam', { p: [0, F + 1.75, z] })
    g.box(5.9, 1.55, 0.1, l > 1 ? 'go' : 'romSam', { p: [0, F + 0.8, -1.12] })
    ridgeRoof(g, { w: 3.5, d: 1.95, y: F + 1.72, h: 1.45, n: 14, kind: l > 1 ? 'ngoi' : 'rom', seed: 5, cap: l > 2 ? 'giay' : l > 1 ? 'da' : undefined, rise: 0.16, up: l > 2 ? 0.14 : l > 1 ? 0.06 : 0 })
    // bunks with rolled mats
    for (const x of [-2.0, 0, 2.0]) { g.box(1.5, 0.12, 1.5, 'go', { p: [x, F + 0.42, -0.3] }); for (const s of [-0.62, 0.62]) g.box(0.1, 0.4, 1.4, 'goSam', { p: [x + s, F + 0.2, -0.3] }); rod(g, [x - 0.55, F + 0.6, -0.85], [x + 0.55, F + 0.6, -0.85], 0.15, 0.15, 7, x ? 'rom' : 'son') }
  })
  // the yard
  dummy(g, [2.05, 0.06, 2.35], -2.5, l > 1 ? 'son' : null); dummy(g, [3.75, 0.06, 1.35], -2.0, l > 2 ? 'cham' : null)
  g.at([-3.75, 0.08, 1.55], () => {
    // the butt: straw wound into a wheel, on three legs, arrows in it
    for (const [x, z] of [[-0.42, -0.1], [0.42, -0.1], [0, -0.75]]) rod(g, [x, -0.2, z], [x * 0.35, 1.75, -0.22], 0.07, 0.06, 5, 'goSam', { cap: false })
    g.at([0, 1.05, 0], () => { g.lathe([[0.72, -0.14], [0.74, 0.02], [0.68, 0.1], [0.001, 0.12]], 16, 'rom', { r: [Math.PI / 2, 0, 0] }); for (const [r, c] of [[0.5, 'giay'], [0.32, 'son'], [0.13, 'vang']] as [number, PalName][]) g.lathe([[r, 0.1], [0.001, 0.135 + (0.5 - r) * 0.04]], 14, c, { r: [Math.PI / 2, 0, 0] }) }, [-0.12, 0, 0])
    for (const [x, y] of [[0.1, 1.12], [-0.22, 0.9], [0.05, 1.35]]) { rod(g, [x, y, 0.1], [x + 0.06, y + 0.08, 0.78], 0.02, 0.02, 4, 'rom', { cap: false }); flat(g, [[-0.07, -0.1], [0.07, -0.1], [0.05, 0.12], [-0.05, 0.12]], 'trang', { p: [x + 0.06, y + 0.08, 0.74], r: [1.4, 0, 0] } as never) }
  }, [0, 0.75, 0])
  g.at([-2.0, 0.08, 0.35], () => rack(g, 1.7, l > 1 ? 'thep' : 'dong', 4 + l), [0, 0.1, 0]); if (l > 1) g.at([4.0, 0.08, -0.6], () => rack(g, 1.4, 'thep', 5), [0, -1.4, 0])
  g.at([-4.0, 0.08, -0.4], () => drum(g, [0, 0, 0], l > 1 ? 0.62 : 0.5), [0, 0.9, 0])
  if (l > 1) crate(g, [3.9, 0.08, -2.7], 0.75, 0.3)
  // colours at the way in, and light
  pole(g, [-X, 0.06, 3.1], 4.4 + l * 0.7, { long: 'son', trim: 'vang', top: l > 1 ? 'vang' : 'dong' }); pole(g, [X, 0.06, 3.1], 4.0 + l * 0.7, { size: 1.05, top: l > 1 ? 'vang' : 'dong' })
  if (l > 2) { pole(g, [-X, 0.06, -Z], 6.6, { long: 'cham', trim: 'vang' }); pole(g, [X, 0.06, -Z], 6.6, { long: 'son', trim: 'luaChin' }) }
  torch(g, lamps, [-3.0, 0.08, 3.2], 1.6); torch(g, lamps, [3.4, 0.08, 3.3], 1.6)
  g.at([-0.7, 0.08, 1.75], () => { flame(g, [0, 0.16, 0], 0.5, 4, 1); ring(g, [0, 0, 0], 0.6, 8, 0.17, ['da', 'daSam']) }); lamps.push([-0.7, 1.1, 1.75])
  return { base: g.build(), height: 4.6 + l * 0.2, lamps }
}

// ------------------------------------------------------------------ all of them

type Kind = Exclude<WorkKind, 'luy'>
const disc = (c: PalName, w: number, d = w, top = 0.08) => (g: Geo) => pad(g, w, d, c, top)
const BUILD: Record<Kind, (l: Level) => BuildingModel> = {
  loi: l => [loi1, loi2, loi3, loi4, loi5][l - 1](),
  cong: l => cong(three(l)), chong: l => chong(three(l)), hoDau: l => hoDau(three(l)), noThan: l => noThan(three(l)), mayDa: l => mayDa(three(l)),
  lan: l => lan(three(l)), kho: l => kho(three(l)), xuong: l => xuong(three(l)), thieu: l => thieu(three(l)), cho: l => cho(three(l)), khach: l => khach(three(l)),
  choiNo: l => again('choiNo', three(l), [1.12, 1.02, 1.0][l - 1] ?? 1, { y: 0.06, more: disc((['dat', 'daSam', 'da'] as PalName[])[three(l) - 1], 5.2) }),
  thanCo: l => again('thanCo', three(l), [1.02, 0.86, 1.02][l - 1] ?? 1, { y: 0.06, more: disc((['datSam', 'daSam', 'da'] as PalName[])[three(l) - 1], 5.3) }),
  chieng: l => again('chieng', three(l), 1.04, { y: 0.06, d: 0.8, more: disc((['dat', 'daSam', 'da'] as PalName[])[three(l) - 1], 5.4, 3.5, 0.05) }),
  loRen: l => FORGE(three(l)),
  mieu: l => again('mieu', three(l), [1.12, 1.02, 0.98][l - 1] ?? 1, { y: 0.06, more: disc((['datNen', 'daSam', 'da'] as PalName[])[three(l) - 1], 5.3) }),
  binh: l => camp(three(l)), don: l => outpost(three(l)),
  ruong: l => (l >= 3 ? ruong3() : again('ruong', three(l), 1.18, { more: disc('datSam', 7.5, 7.5, 0.03) })),
}
const made = new Map<string, BuildingModel>()
/** A building of a level; beyond what the kind can reach, its highest. Made once and kept. */
export function workModel(kind: Kind, level: Level): BuildingModel {
  const l = Math.max(1, Math.min(WORK[kind].cost.length, level)) as Level, k = kind + l
  let m = made.get(k)
  if (!m) made.set(k, (m = BUILD[kind](l)))
  return m
}

// ------------------------------------------------------------------ what is left

function stain(g: Geo, w: number, d: number, seed: number) {
  const q = new Rng(seed), n = 14, R = Array.from({ length: n }, () => q.range(0.84, 1.06)), t: number[] = [], a: number[] = []
  const at = (i: number, k: number, y: number): V3 => { const p = polar(R[i % n] * k, (i / n) * TAU, y); return [(p[0] * w) / 2, y, (p[2] * d) / 2] }
  for (let i = 0; i < n; i++) { t.push(0, 0.06, 0, ...at(i, 1, 0.03), ...at(i + 1, 1, 0.03)); a.push(0, 0.08, 0, ...at(i, 0.5, 0.07), ...at(i + 1, 0.5, 0.07)) }
  g.tris(t, 'datDam').tris(a, 'daSam')
}
/** Post snapped at h: sound below, char above. */
function burnt(g: Geo, x: number, z: number, h: number, r: number, lean: [number, number], c: PalName) {
  const at = (k: number): V3 => add([x, 0, z], [lean[0], 1, lean[1]], h * k)
  rod(g, at(-0.2), at(0.6), r * 1.05, r, 6, c, { cap: false }); rod(g, at(0.58), at(1), r * 1.05, r * 0.9, 6, 'muc', { cap: false })
  for (const [a, k] of [[0.4, 1.5], [2.5, 0.9], [4.4, 1.2]]) spike(g, add(at(0.98), polar(r * 0.4, a)), [lean[0] + Math.sin(a) * 0.2, 1, lean[1] + Math.cos(a) * 0.2], r * 0.6, r * 2.2 * k, 4, 'muc')
}
const fallen = (g: Geo, a: V3, b: V3, r: number, c: PalName) => { rod(g, a, mix(a, b, 0.7), r, r, 6, c); rod(g, mix(a, b, 0.68), b, r * 1.05, r * 0.5, 6, 'muc') }
/** Part of a roof come down in one piece. */
function slab(g: Geo, p: V3, r: V3, w: number, d: number, top: PalName, under: PalName) {
  const S: Slope = (s, v) => { const u = s * 2 - 1; return [u * w * (1 - 0.12 * v), 0.1 * Math.sin(v * Math.PI), d * (0.5 - v) + (v > 0.9 ? Math.sin(s * 23) * 0.1 * d : 0)] }
  g.at(p, () => { clad(g, S, { rows: 3, n: Math.round(w * 4.4), top, under, cols: 6, jag: top === 'rom' ? 0.9 : 0.4, bite: 0.6, lift: 0.1, rng: new Rng(Math.round(w * 31 + d * 7)) }); beam(g, [[-w * 0.9, 0, -d * 0.5], [w * 0.55, 0.05, -d * 0.52]], 0.24, 0.2, 'goSam') }, r)
}
function rubble(g: Geo, seed: number, n: number, w: number, d: number, c: PalName[], k = 1) {
  const q = new Rng(seed)
  for (let i = 0; i < n; i++) { const s = q.range(0.2, 0.42) * k, p = polar(q.range(0.45, 1), i * 2.4 + 0.5); g.box(s * 1.5, s, s * 1.1, c[i % c.length], { p: [(p[0] * w) / 2, s * 0.4, (p[2] * d) / 2], r: [q.range(-0.4, 0.4), q.range(0, 3), q.range(-0.4, 0.4)] }) }
}
const embers = (g: Geo, seed: number, n: number, w: number, d: number) => { const q = new Rng(seed); for (let i = 0; i < n; i++) { const p = polar(q.range(0.2, 0.9), i * 2.4); g.ball(q.range(0.08, 0.13), 0, i % 2 ? 'lua' : 'muc', { p: [(p[0] * w) / 2, 0.11, (p[2] * d) / 2], line: 0 }) } }

const OLD: Partial<Record<WorkKind, [BuildKind, number]>> = { choiNo: ['choiNo', 1.05], thanCo: ['thanCo', 1.0], chieng: ['chieng', 1.0], loRen: ['loDuc', 1.06], mieu: ['mieu', 1.05], don: ['choiNo', 1.3], ruong: ['ruong', 1.25] }
const WRECK: Partial<Record<WorkKind, (g: Geo) => void>> = {
  // cold stones and one ember: the fire can be lit again
  loi(g) {
    stain(g, 9, 9, 3)
    ring(g, [0, 0.04, 2.6], 1.25, 9, 0.32, ['da', 'daSam', 'da']); annulusAt(g, 1.05, 0.12, 'muc', { p: [0, 0, 2.6] }, 10); for (let i = 0; i < 4; i++) rod(g, add([0, 0.16, 2.6], polar(0.8, i * 1.6)), add([0, 0.3, 2.6], polar(0.15, i * 1.6 + 0.4)), 0.12, 0.09, 5, 'muc'); g.ball(0.12, 0, 'lua', { p: [0.1, 0.24, 2.7], line: 0 })
    for (const [x, z, h, a, b] of [[-3.4, -2.9, 2.3, 0.05, 0.02], [-1.2, -3.0, 1.3, 0.1, 0.05], [1.3, -2.9, 2.6, -0.05, 0.06], [3.4, -2.8, 1.5, -0.12, 0], [-3.4, 0, 0.9, 0.1, -0.1], [3.4, 0.1, 1.9, 0.03, 0.05], [1.2, 0.2, 0.8, 0.12, 0.1]]) burnt(g, x, z, h, 0.21, [a, b], 'son')
    slab(g, [-1.6, 1.0, -1.7], [0.4, 0.25, 0.14], 2.3, 2.9, 'ngoi', 'ngoiSam'); slab(g, [2.3, 0.6, -0.9], [0.25, -0.6, -0.34], 1.5, 2.2, 'ngoi', 'ngoiSam')
    fallen(g, [-3.8, 0.3, 0.9], [-0.6, 0.25, 1.2], 0.2, 'son'); g.at([3.0, 0.25, 2.0], () => drum(g, [0, 0, 0], 0.6), [1.2, 0.5, 0])
    rubble(g, 5, 14, 8.6, 8.2, ['da', 'daSam', 'giay'], 1.2); embers(g, 6, 9, 6, 6)
  },
  luy(g) {
    g.lathe([[1.0, -DEEP], [0.92, 0.1], [0.5, 0.34], [0, 0.4]], 9, 'datSam', { flat: true })
    for (const [x, z, h, a, b] of [[-0.5, 0.2, 0.8, 0.12, 0.1], [0.1, -0.35, 0.55, -0.1, 0.2], [0.52, 0.3, 0.95, 0.2, -0.05]]) burnt(g, x, z, h, 0.15, [a, b], 'tre')
    rubble(g, 8, 6, 1.7, 1.7, ['daSam', 'datNen', 'da'], 0.8); rod(g, [-0.8, 0.35, -0.5], [0.7, 0.4, 0.75], 0.13, 0.1, 6, 'tre')
  },
  cong(g) {
    stain(g, 5.8, 2.6, 9)
    for (const s of [-1, 1]) { g.at([s * 2.4, 0, 0], () => loft(g, [[-0.4, 0.75, 0.95], [0.5, 0.68, 0.88], [s > 0 ? 1.3 : 0.95, 0.45, 0.6]].map(([y, w, d]) => [[-w, y, -d], [w, y * (y > 0.6 ? 0.8 : 1), -d], [w, y, d], [-w, y * (y > 0.6 ? 0.72 : 1), d]] as V3[]), 'datSam', { flat: true })); burnt(g, s * 1.8, -0.4, s > 0 ? 2.1 : 1.2, 0.2, [-s * 0.08, 0.05], 'go') }
    // one leaf lies in the way
    g.at([0.2, 0.18, 0.4], () => { for (let i = 0; i < 4; i++) g.box(0.4, 0.14, 2.3, i % 2 ? 'goSam' : 'go', { p: [(i - 1.5) * 0.42, 0, 0] }); for (const z of [-0.8, 0.8]) g.box(1.7, 0.2, 0.18, 'dong', { p: [0, 0.02, z] }) }, [0.05, 0.5, 0.06])
    fallen(g, [-2.3, 0.9, 0.2], [1.2, 0.3, -0.7], 0.16, 'go'); rubble(g, 10, 9, 5.4, 2.0, ['da', 'daSam', 'datNen']); embers(g, 3, 4, 4, 1.6)
  },
  chong(g) {
    const q = new Rng(17)
    for (let i = 0; i < 7; i++) { const x = q.range(-0.8, 0.8), z = q.range(-0.8, 0.8), a = q.range(0, TAU); if (i % 2) { const e = add([x, 0.09, z], polar(0.5, a)); rod(g, [x, 0.09, z], e, 0.08, 0.07, 5, 'tre'); spike(g, e, polar(1, a), 0.075, 0.24, 5, 'vai') } else { rod(g, [x, -0.2, z], [x + 0.08, 0.24, z], 0.09, 0.085, 5, 'tre', { cap: false }); spike(g, [x + 0.08, 0.22, z], [0.4, 1, 0], 0.07, 0.14, 3, 'rom') } }
  },
  hoDau(g) {
    stain(g, 3.9, 3.9, 19); annulusAt(g, 1.3, 0.1, 'muc', {}, 12); ring(g, [0, 0.05, 0], 1.55, 8, 0.26, ['daSam', 'da'], 12, 0.6, 5.2)
    rubble(g, 20, 6, 3.6, 3.6, ['daSam', 'da']); g.at([1.2, 0.2, 1.3], () => jar(g, 0.55, 'datDam', null), [1.4, 0.6, 0]); embers(g, 21, 5, 2.4, 2.4)
  },
  noThan(g) {
    stain(g, 5.2, 5.2, 23); g.lathe([[2.2, -0.4], [2.1, 0.36], [1.8, 0.42]], 11, 'da', { flat: true }); annulusAt(g, 1.9, 0.4, 'daSam', {}, 11)
    g.cyl(0.6, 0.72, 0.6, 9, 'lim', { p: [0.2, 0.35, -0.2], r: [0.1, 0, 0.12] })
    g.at([0.1, 1.05, 0.1], () => { beam(g, [[0, 0, -2.3], [0, 0, 1.6]], 0.44, 0.34, 'lim'); for (const z of [-1.2, 0.3]) g.box(0.6, 0.44, 0.16, 'dong', { p: [0, 0.17, z] }); claw(g, [0, 0.3, -1.3], 0.9) }, [0.3, 0.5, 0.2])
    beam(g, [[0.8, 0.5, 1.6], [1.7, 0.42, 1.9], [2.5, 0.12, 1.4]], t => 0.42 - 0.2 * t, 0.26, 'sonSam'); beam(g, [[-0.5, 0.5, 1.9], [-1.5, 0.42, 1.7], [-2.3, 0.1, 0.9]], t => 0.42 - 0.2 * t, 0.26, 'sonSam')
    rubble(g, 24, 7, 5, 5, ['da', 'daSam']); embers(g, 25, 4, 3.6, 3.6)
  },
  mayDa(g) {
    stain(g, 5.2, 5.2, 27); g.lathe([[2.2, -0.3], [2.1, 0.24], [0.001, 0.26]], 12, 'san', { flat: true })
    beam(g, [[-0.95, 0.24, -1.9], [-0.95, 0.24, 1.7]], 0.3, 0.28, 'go'); burnt(g, -0.95, -1.2, 1.9, 0.17, [0.1, 0.35], 'go'); burnt(g, 0.95, 1.1, 1.0, 0.17, [-0.1, -0.35], 'go')
    fallen(g, [2.3, 0.3, -1.6], [-1.9, 0.95, 1.3], 0.18, 'go'); g.box(1.0, 0.7, 0.8, 'goSam', { p: [1.8, 0.5, -1.2], r: [0.3, 0.5, 0.4] })
    for (const [x, z] of [[1.6, 0.4], [2.0, 1.4], [-1.9, 1.9], [0.5, 2.0], [1.1, -0.4]]) g.ball(0.34, 1, 'da', { p: [x, 0.3, z] }); embers(g, 28, 5, 4, 4)
  },
  lan(g) { stain(g, 5.2, 5.2, 31); for (const [x, z, h, a] of [[-1.8, -1.6, 1.5, 0.06], [1.6, -1.5, 0.9, -0.1], [1.6, 0.6, 1.3, 0.05], [-1.8, 0.7, 0.7, 0.1]]) burnt(g, x, z, h, 0.14, [a, 0.03], 'tre'); slab(g, [-0.3, 0.75, -0.6], [0.4, 0.2, 0.12], 1.8, 2.3, 'rom', 'romSam'); slab(g, [1.6, 0.35, 0.9], [0.15, -0.5, -0.3], 0.9, 1.5, 'rom', 'romSam'); g.at([-1.7, 0.05, 1.9], () => logs(g, 3, 1.4, 0.17), [0, 0.7, 0]); rubble(g, 32, 5, 4.6, 4.6, ['daSam', 'da'], 0.8); embers(g, 33, 6, 4, 4) },
  kho(g) { stain(g, 5.4, 5.4, 35); g.box(4.4, 0.3, 3.4, 'daSam', { p: [0, 0.1, -0.6] }); for (const [x, z, h, a] of [[-1.9, -2.0, 1.9, 0.05], [1.9, -2.0, 1.2, -0.08], [1.9, 0.8, 1.6, -0.04], [-1.9, 0.8, 0.8, 0.1]]) burnt(g, x, z, h, 0.17, [a, 0.02], 'go'); slab(g, [-0.5, 0.95, -0.7], [0.36, 0.28, 0.16], 1.9, 2.4, 'phuSa', 'ngoiSam'); g.box(0.1, 1.2, 2.2, 'go', { p: [1.8, 0.8, -0.7], r: [0, 0.05, 0.14] }); crate(g, [1.2, 0.1, 1.7], 0.7, 0.5); sack(g, [-1.6, 0.05, 1.9], 0.9, 'rom'); for (let i = 0; i < 4; i++) g.lathe([[0.42, 0], [0.2, 0.2], [0, 0.24]], 7, 'luaChin', { p: [-0.6 + i * 0.5, 0.05, 1.7 + (i % 2) * 0.4] }); rubble(g, 36, 6, 5, 5, ['daSam', 'da', 'phuSa']); embers(g, 37, 6, 4, 4) },
  xuong(g) { stain(g, 5.4, 5.4, 39); for (const [x, z, h, a] of [[-2.0, -2.0, 1.7, 0.05], [0, -2.0, 1.0, 0.1], [2.0, -2.0, 2.0, -0.05], [-2.0, 0.5, 0.8, 0.06], [2.0, 0.5, 1.4, -0.1]]) burnt(g, x, z, h, 0.15, [a, 0.03], 'go'); slab(g, [-0.5, 0.85, -0.9], [0.4, 0.15, 0.1], 2.0, 2.3, 'rom', 'romSam'); g.torus(0.6, 0.09, 13, 4, 'goSam', { p: [1.5, 0.14, 1.2], r: [Math.PI / 2 - 0.12, 0, 0] }); g.at([-0.6, 0.05, 1.9], () => { rod(g, [-1.4, 0.28, 0], [0.4, 0.28, 0], 0.26, 0.25, 8, 'go'); g.box(1.2, 0.4, 0.4, 'muc', { p: [1.0, 0.28, 0] }) }, [0, 0.2, 0]); rubble(g, 40, 4, 5, 5, ['daSam', 'da'], 0.8); embers(g, 41, 7, 4.4, 4.4) },
  thieu(g) { stain(g, 5.2, 5.2, 43); for (const [x, z, a] of [[-1.7, 1.2, 0.3], [1.8, 1.5, 1.2], [1.6, -1.6, 0.2], [-1.5, -1.7, 0.9]]) g.box(1.1, 0.4, 0.7, 'da', { p: [x, 0.18, z], r: [0.08, a, 0.1] }); annulusAt(g, 1.3, 0.12, 'muc', {}, 10); for (let i = 0; i < 6; i++) { const p = polar(0.5, i * 1.1, 0.2 + (i % 3) * 0.14), e = polar(1.0, i * 1.1 + 0.9, 0); fallen(g, add(p, e, -1), add(p, e), 0.13, i % 2 ? 'go' : 'goSam') } rubble(g, 44, 6, 4.8, 4.8, ['daSam', 'da']); embers(g, 45, 6, 2.4, 2.4) },
  binh(g) {
    stain(g, 9.4, 7.4, 71); for (const [x, z, h, a] of [[-3.4, -3.0, 1.8, 0.06], [-1.4, -3.0, 0.9, 0.1], [0.6, -3.0, 2.0, -0.05], [2.4, -3.0, 1.2, -0.1], [-3.4, -0.7, 0.7, 0.1], [2.4, -0.7, 1.5, -0.08], [2.05, 2.3, 0.8, 0.2], [-4.6, 2.8, 1.6, 0.1]] as [number, number, number, number][]) burnt(g, x, z, h, 0.13, [a, a * 0.6], 'go')
    slab(g, [-1.5, 0.6, -1.9], [0.34, 0.2, 0.12], 2.6, 2.4, 'rom', 'goSam'); slab(g, [1.6, 0.4, -1.2], [0.2, -0.5, -0.3], 1.6, 1.9, 'rom', 'goSam')
    g.lathe([[0.7, 0], [0.72, 0.1], [0.001, 0.14]], 12, 'rom', { p: [-3.2, 0.12, 1.6], r: [0.12, 0, 0.08] }); fallen(g, [-0.6, 0.16, 1.2], [1.6, 0.14, 2.6], 0.09, 'goSam')
    rubble(g, 72, 9, 8.4, 6.4, ['daSam', 'datNen', 'da']); embers(g, 73, 6, 6, 5)
  },
  cho(g) {
    stain(g, 7.2, 5.2, 47); for (const [x, z, h, a] of [[-3.2, -1.6, 1.8, 0.08], [-1.6, -1.6, 1.1, 0.1], [1.7, -1.7, 1.5, -0.1], [3.2, -1.5, 0.8, -0.1], [-3.2, 0, 0.7, 0.1], [0.2, -2.0, 1.3, 0.05]]) burnt(g, x, z, h, 0.09, [a, 0.05], 'tre')
    // awnings lie where they fell
    for (const [x, z, a, c, c2] of [[-2.2, 0.2, 0.3, 'son', 'giay'], [2.1, 0.1, -0.5, 'cham', 'giay'], [0.1, 1.5, 0.9, 'luaChin', 'son']] as [number, number, number, PalName, PalName][]) g.at([x, 0.2, z], () => { for (let i = 0; i < 5; i++) { const x0 = -1 + i * 0.4; sheet(g, [0.7, 0.25, -0.25, -0.7].map((zz, k) => [x0, x0 + 0.4].map((xx): V3 => [xx, 0.2 * Math.abs(Math.sin(xx * 2.3 + k * 1.7)), zz])), i % 2 ? c2 : c) } }, [0.05, a, 0.05])
    for (const [x, z] of [[-1.0, 1.9], [1.7, 1.9], [3.0, 1.2]]) g.at([x, 0.22, z], () => jar(g, 0.55, 'phuSa', null), [1.4, x, 0]); crate(g, [-2.9, 0.05, 1.7], 0.6, 0.4)
    for (let i = 0; i < 7; i++) g.ball(0.11, 0, i % 2 ? 'luaChin' : 'hoa', { p: [-0.6 + i * 0.32, 0.12, 2.1 + (i % 3) * 0.12], flat: false }); embers(g, 48, 5, 6, 4)
  },
  khach(g) { stain(g, 7.4, 5.4, 51); g.box(6.6, 0.3, 4.0, 'daSam', { p: [0, 0.06, -0.4] }); for (const [x, z, h, a] of [[-3.0, -2.0, 1.9, 0.05], [-1, -2.1, 1.0, 0.1], [1.0, -2.1, 2.1, -0.04], [3.0, -2.0, 1.2, -0.1], [-3.0, 1.0, 0.8, 0.08], [1.0, 1.0, 1.4, 0.05], [3.0, 1.0, 0.6, 0]]) burnt(g, x, z, h, 0.16, [a, 0.02], 'son'); slab(g, [-1.4, 0.95, -0.7], [0.36, 0.22, 0.12], 2.1, 2.6, 'phuSa', 'ngoiSam'); slab(g, [2.0, 0.55, 0.3], [0.2, -0.5, -0.3], 1.3, 2.0, 'phuSa', 'ngoiSam'); rod(g, [-3.4, 0.12, 2.3], [0.4, 0.2, 1.9], 0.07, 0.05, 5, 'goSam'); g.at([0.4, 0.16, 1.9], () => festivalFlag(g, 1.0, 0), [-Math.PI / 2 + 0.1, 0, 0.4]); rubble(g, 52, 9, 7, 5, ['daSam', 'da', 'giay']); embers(g, 53, 7, 6, 4) },
}
const wrecks = new Map<string, BufferGeometry>()
/** What stands there after a building has fallen; the same for all its levels, low enough to see and fight over. */
export function ruin(kind: WorkKind): BufferGeometry {
  let r = wrecks.get(kind)
  if (!r) {
    const old = OLD[kind]
    if (old) r = moved(ruinModel(old[0]), [0, 0, 0], 0, [old[1], old[1], kind === 'chieng' ? 0.8 : old[1]])
    else { const g = new Geo(); WRECK[kind]!(g); r = g.build() }
    wrecks.set(kind, r)
  }
  return r
}
