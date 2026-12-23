/**
 * Ngư Tinh, the fish demon of the Eastern Sea. The flat head of a catfish with the periscope eyes of a mudskipper
 * (cá thòi lòi, the fish that walks on the mud of Cà Mau), then the plated body and the rows of legs of a centipede,
 * with torn sails down its back. It has pulled boats under for a thousand years: a four-armed anchor, harpoons and a
 * fisherman's red pennant are still stuck in it. Each plate carries a saw-tooth hem and two ringed dots, like a drum.
 */
import * as THREE from 'three'
import { Geo } from '../../render/geo.ts'
import type { PalName } from '../../render/palette.ts'
import type { Enemy } from '../../core/types.ts'
import type { BossPuppet } from '../types.ts'
import { ACT } from '../../core/data.ts'
import { TAU, Rng, clamp, damp, lerp, smooth, hash1 } from '../../core/math.ts'
import {
  Hide, Pose, Stand, add, along, band, blade, elbow, flashOf, key, loft, mix3, normalAt, skin, spot, stroke,
  type Surf, type Track, type V2, type V3,
} from './kit.ts'

// ---------------------------------------------------------------- proportions
/** links of the body behind the head, front to back */
const LINK = [1.16, 1.12, 1.06, 0.98, 0.9, 0.82, 0.76]
const N = LINK.length
const REACH = LINK.reduce((a, b) => a + b, 0)
/** half width, height above and depth below the spine at every joint */
const GIRTH: V3[] = [[1.74, 1.5, 1.62], [1.9, 1.66, 1.74], [1.86, 1.66, 1.68], [1.68, 1.52, 1.48], [1.42, 1.3, 1.24], [1.12, 1.04, 0.98], [0.82, 0.78, 0.74], [0.54, 0.54, 0.5]]
/** where the neck joint sits, and how high the spine rides when it swims (the sea is 2.4 above the belly) */
const FRONT = 2.15
const RIDE = 2.2
const SEA = 2.4
const LEG = { up: 1.0, low: 1.35, pairs: 2 }
const LEGS = N * LEG.pairs * 2

// ---------------------------------------------------------------- body
const linkSkin = (i: number): Surf => {
  const [a, b] = [GIRTH[i + 1], GIRTH[i]], L = LINK[i]
  return loft([
    { p: [0, 0, -L - 0.16], w: a[0] * 0.97, h: a[1] * 0.97, d: a[2] * 0.97 },
    { p: [0, 0, -L * 0.45], w: (a[0] + b[0]) * 0.51, h: (a[1] + b[1]) * 0.51, d: (a[2] + b[2]) * 0.51 },
    { p: [0, 0, 0.3], w: b[0] * 0.95, h: b[1] * 0.95, d: b[2] * 0.95 },
  ])
}
/** The plate on top of a link: it opens toward the tail and lies over the next one. u = 0 is the hem. */
const plateSkin = (i: number): Surf => {
  const [a, b] = [GIRTH[i + 1], GIRTH[i]], L = LINK[i]
  const S = loft([
    { p: [0, 0, -L * 1.2], w: a[0] * 1.13 + 0.12, h: a[1] * 1.13 + 0.14, e: 2.3 },
    { p: [0, 0, -L * 0.4], w: (a[0] + b[0]) * 0.545, h: (a[1] + b[1]) * 0.545, e: 2.2 },
    { p: [0, 0, 0.2], w: b[0] * 1.0, h: b[1] * 1.0, e: 2.1 },
  ])
  // the hem hangs lower at the sides, so each plate reads as a curved blade from above
  return (u, v) => { const p = S(u, v), k = (1 - u) * Math.sin(v * TAU) ** 2; return [p[0], p[1], p[2] - 0.32 * k] }
}
const EDGE = 0.235

function link(g: Geo, i: number) {
  const S = linkSkin(i), P = plateSkin(i), big = i < 4
  skin(g, S, 2, 14, (_u, v) => (v > 0.35 && v < 0.65 ? 'caBung' : 'ca'), { cap0: 0.12, cap1: 0.1, capSeg: 1 })
  // belly bands, seen when it rolls over
  stroke(g, S, [[0.32, 0.36], [0.3, 0.5], [0.32, 0.64]], 0.1, 'tomSam', { seg: 6, lift: 0.015, line: 0.4 })
  // scales on the flank, two rows of open arcs as a block cutter would do them
  if (i < 6) for (const s of [1, -1]) for (const [v, u0] of big ? [[0.275, 0.62], [0.325, 0.3]] : [[0.29, 0.5]]) {
    const v0 = s > 0 ? v : 1 - v
    stroke(g, S, [[u0 + 0.2, v0 - 0.032], [u0 - 0.08, v0 - 0.022], [u0 - 0.14, v0], [u0 - 0.08, v0 + 0.022], [u0 + 0.2, v0 + 0.032]], t => 0.05 + 0.07 * Math.sin(Math.PI * t), 'cham', { seg: 6, lift: 0.015, line: 0.4 })
  }
  skin(g, P, 3, 10, 'vay', { u0: 0.3, v0: -EDGE, v1: EDGE })
  skin(g, P, 1, 10, 'cham', { u1: 0.3, v0: -EDGE, v1: EDGE })
  // underside of the hem, so the plate has a thickness
  const lip: Surf = (u, v) => mix3(P(0, v), S(0.12, v), u)
  skin(g, lip, 1, 8, 'muc', { v0: -EDGE, v1: EDGE, line: 0.5 })
  const n = big ? 7 : i < 6 ? 5 : 3, step = (2 * EDGE) / n
  for (let k = 0; k < n; k++) {
    const v = -EDGE + step * (k + 0.5)
    band(g, P, [[0.015, v - step * 0.46], [0.27, v - step * 0.02]], [[0.015, v + step * 0.46], [0.27, v + step * 0.02]], 'bot', { seg: 1, lift: 0.02, line: 0.5 })
  }
  // ringed dots
  const r = [0.37, 0.4, 0.38, 0.33, 0.27, 0.21, 0][i]
  if (r) for (const s of [1, -1]) {
    spot(g, P, [0.63, 0.125 * s], r, 'cham', { seg: 12, from: 0.66, lift: 0.02, line: 0.5 })
    spot(g, P, [0.63, 0.125 * s], r * 0.36, 'linh', { seg: 8, lift: 0.024, line: 0.4 })
  }
}

// ---------------------------------------------------------------- fins
interface Fan { web: PalName; bone: PalName; r: number; cut: number; seed: number; sway: (p: V3) => [number, number, number, number]; side: V3 }
/** Skin stretched between bone rays and torn by a thousand years of sea. */
function fan(g: Geo, rays: V3[][], o: Fan) {
  const rng = new Rng(o.seed), C = 3, anim = (x: number, y: number, z: number) => o.sway([x, y, z])
  for (const q of rays) blade(g, q, t => o.r * (1 - t * 0.72), t => o.r * 0.85 * (1 - t * 0.7), o.side, o.bone, { seg: 4, line: 0.8, anim })
  const t: number[] = []
  for (let i = 0; i + 1 < rays.length; i++) {
    // the free edge hangs in ragged swags; now and then a whole strip is gone
    const top = Array.from({ length: C + 1 }, (_, c) => (c % C ? 1 - o.cut * rng.range(0.45, 1.25) : 0.9))
    const at = (c: number, h: number) => mix3(along(rays[i], h * top[c]), along(rays[i + 1], h * top[c]), c / C)
    const gone = rng.chance(0.55) ? rng.int(0, C - 1) : -1
    for (let c = 0; c < C; c++) {
      const a = at(c, 0.02), b = at(c + 1, 0.02), d = at(c, 0.55), e = at(c + 1, 0.55)
      t.push(...a, ...b, ...d, ...b, ...e, ...d)
      if (c !== gone) { const f = at(c, 1), h = at(c + 1, 1); t.push(...d, ...e, ...f, ...e, ...h, ...f) }
    }
  }
  g.tris(t, o.web, { line: 0.8, anim })
}
/** One of the sails on its back. Stands on its pivot, runs from z = 0 toward the tail. */
function sail(g: Geo, hs: number[], step: number, seed: number, r: number) {
  const rays = hs.map((h, i) => { const z = -i * step, lean = 0.35 + i * 0.12; return [[0, -0.3, z], [0.04, h * 0.5, z - h * 0.13 * lean], [-0.05, h, z - h * lean]] as V3[] })
  fan(g, rays, { web: 'tomSam', bone: 'caoLong', r, cut: 0.42, seed, side: [0, 0.2, 1], sway: ([, y, z]) => [0.045 * Math.max(y, 0), 0, 0, z * 1.6 - y * 0.8] })
}
/** The pectoral fin: a short arm and a broad fan, held out to the side (s = 1 is +x). */
function wing(g: Geo, s: number) {
  g.tube([[-0.5 * s, 0.05, 0], [0.45 * s, 0.05, 0.05], [1.0 * s, -0.05, -0.1]], t => 0.52 - 0.2 * t, 'ca', { seg: 5, rad: 7 })
  const rays = [0.42, 0.05, -0.36, -0.78, -1.2].map((a, i) => {
    const L = [2.5, 3.1, 3.0, 2.5, 1.8][i], c = Math.cos(a), k = Math.sin(a)
    return [[s * 0.8, 0, -0.05 - i * 0.06], [s * (0.8 + c * L * 0.5), 0.16, k * L * 0.5], [s * (0.8 + c * L), -0.12, k * L - 0.25]] as V3[]
  })
  fan(g, rays, { web: 'tomSam', bone: 'caoLong', r: 0.13, cut: 0.3, seed: 4 + s, side: [0, 0, 1], sway: ([x, , z]) => [0, 0.05 * Math.abs(x), 0, Math.abs(x) * 1.2 - z] })
}
/** The heavy fluke, flat like a whale's so it can slap. Pivot at the root of the tail, spreads toward -z. */
function fluke(g: Geo) {
  const S = loft([{ p: [0, 0, -1.05], w: 0.2, h: 0.14 }, { p: [0, 0, -0.5], w: 0.42, h: 0.3 }, { p: [0, 0, 0.15], w: 0.52, h: 0.5 }])
  skin(g, S, 3, 8, 'ca', { cap0: 0.1, capSeg: 1 })
  for (const s of [1, -1]) {
    // the leading edge is one thick bone
    const rays = [0, 1, 2, 3].map(i => {
      const L = [2.9, 2.35, 1.75, 1.25][i], a = [0.28, 0.62, 0.98, 1.38][i]
      return [[s * 0.18, 0, -0.35 - i * 0.12], [s * (0.18 + Math.cos(a) * L * 0.55), 0.1, -0.4 - i * 0.1 - Math.sin(a) * L * 0.42], [s * (0.18 + Math.cos(a) * L), 0, -0.45 - i * 0.1 - Math.sin(a) * L * 1.05]] as V3[]
    })
    fan(g, rays, { web: 'tomSam', bone: 'caoLong', r: 0.15, cut: 0.26, seed: 12 + s, side: [0, 0, 1], sway: ([x, , z]) => [0, 0.05 * Math.hypot(x, z), 0, z * 0.9] })
    blade(g, [[s * 0.2, 0.02, -0.1], [s * 1.5, 0.12, -0.62], [s * 2.9, 0.03, -1.36]], t => 0.3 * (1 - t * 0.8), t => 0.17 * (1 - t * 0.8), [0, 0, 1], 'ca', { seg: 5 })
  }
}

// ---------------------------------------------------------------- head
const HEAD = loft([
  { p: [0, 0, -0.55], w: 1.62, h: 1.42, d: 1.3, e: 2.2 }, { p: [0, 0.02, 0.35], w: 2.08, h: 1.44, d: 0.72, e: 2.5 }, { p: [0, 0.02, 1.35], w: 2.36, h: 1.28, d: 0.4, e: 2.7 },
  { p: [0, 0, 2.3], w: 2.26, h: 1.04, d: 0.3, e: 2.7 }, { p: [0, -0.02, 3.1], w: 1.84, h: 0.78, d: 0.24, e: 2.5 }, { p: [0, -0.05, 3.66], w: 1.16, h: 0.5, d: 0.16, e: 2.3 },
])
/** the lower jaw is longer and wider than the skull: from above its teeth stand round the snout like a crown */
const JAW = loft([
  { p: [0, -0.14, -0.35], w: 1.7, h: 0.08, d: 1.0, e: 2.2 }, { p: [0, -0.1, 0.75], w: 2.34, h: 0.07, d: 1.02, e: 2.4 }, { p: [0, -0.05, 1.85], w: 2.52, h: 0.07, d: 0.95, e: 2.5 },
  { p: [0, 0.02, 2.85], w: 2.2, h: 0.07, d: 0.74, e: 2.4 }, { p: [0, 0.1, 3.62], w: 1.56, h: 0.07, d: 0.48, e: 2.2 }, { p: [0, 0.18, 4.1], w: 0.8, h: 0.07, d: 0.3, e: 2 },
])
const HINGE: V3 = [0, -0.42, 0.3]
const EYE: V3 = [1.2, 1.2, 1.32]

/** A ship's worth of barnacles: little cones with a dark mouth. */
function barnacle(g: Geo, S: Surf, at: V2, r: number) {
  const p = S(at[0], at[1]), n = normalAt(S, at[0], at[1])
  g.at(add(p, n, -0.05), q => {
    q.cyl(r * 0.55, r, r * 0.95, 6, 'vai', { line: 0.7 })
    q.cyl(r * 0.36, r * 0.36, 0.03, 6, 'muc', { p: [0, r * 0.94, 0], line: 0.3 })
  }, [Math.acos(clamp(n[1], -1, 1)) * (Math.abs(n[2]) > 0.02 || Math.abs(n[0]) > 0.02 ? Math.sign(n[2]) || 1 : 0) * Math.abs(n[2]), 0, -Math.asin(clamp(n[0], -1, 1))])
}

function skull(g: Geo) {
  skin(g, HEAD, 11, 20, (u, v) => (v > 0.3 && v < 0.7 ? (u > 0.28 ? 'sonSam' : 'caBung') : v > 0.19 && v < 0.81 ? 'ca' : 'vay'), { cap1: 0.22 })
  // bone brow: a broad blade down the middle that forks round the eyes
  stroke(g, HEAD, [[0.99, 0], [0.8, 0], [0.55, 0], [0.3, 0], [0.04, 0]], t => 0.24 + 0.5 * Math.sin(Math.PI * clamp(t * 0.9)) ** 2, 'caoLong', { seg: 10, across: 2, lift: 0.03 })
  // three parallel cuts, the block cutter's sign for water
  for (const x of [-1, 0, 1]) stroke(g, HEAD, [0, 1, 2, 3, 4].map(k => [0.62 - k * 0.12, x * 0.021 + 0.007 * (k % 2 ? 1 : -1)] as V2), t => 0.085 * Math.sin(Math.PI * clamp(t * 0.94 + 0.03)) ** 0.6, 'cham', { seg: 9, lift: 0.05, line: 0.3 })
  for (const s of [1, -1]) {
    const m = (q: V2[]): V2[] => q.map(([u, v]) => [u, v * s])
    // gill covers: two arcs behind the cheek, as on a printed carp
    stroke(g, HEAD, m([[0.3, 0.09], [0.12, 0.13], [0.07, 0.19], [0.12, 0.26]]), t => 0.1 + 0.12 * Math.sin(Math.PI * t), 'caoLong', { seg: 8, lift: 0.03, line: 0.6 })
    stroke(g, HEAD, m([[0.38, 0.13], [0.24, 0.16], [0.2, 0.2], [0.24, 0.26]]), t => 0.05 + 0.1 * Math.sin(Math.PI * t), 'cham', { seg: 7, lift: 0.02, line: 0.5 })
    // lip, and a nostril
    stroke(g, HEAD, m([[1, 0.29], [0.86, 0.285], [0.66, 0.28], [0.46, 0.275], [0.26, 0.28]]), 0.2, 'tomSam', { seg: 9, lift: 0.035, line: 0.7 })
    spot(g, HEAD, [0.93, 0.055 * s], a => 0.1 + 0.05 * Math.abs(Math.cos(a)), 'muc', { seg: 8, lift: 0.03, line: 0.3 })
    // upper teeth
    for (const [u, h] of [[0.98, 0.42], [0.9, 0.62], [0.82, 0.4], [0.73, 0.55], [0.64, 0.36], [0.55, 0.46], [0.46, 0.32]] as const) {
      const p = HEAD(u, 0.31 * s)
      g.cone(0.13, h, 4, 'bot', { p: [p[0] * 0.95, p[1] + 0.06, p[2]], r: [Math.PI, 0, 0], line: 0.4 })
    }
    // turrets of the eyes
    g.sphere(0.74, 10, 6, 'ca', { p: [s * EYE[0], EYE[1] - 0.12, EYE[2]], s: [1, 0.95, 1.06] })
    // long whiskers from the corners of the lip
    const w = (x: number, y: number, z: number): [number, number, number, number] => { const d = Math.max(0, Math.hypot(x - s * 1.7, z - 2.9) - 0.4); return [0.07 * d, 0.05 * d, 0.05 * d, -d * 0.9 + s] }
    g.tube([[s * 1.55, 0.1, 3.0], [s * 2.5, 0.5, 3.7], [s * 3.7, 0.55, 3.2], [s * 4.5, 0.2, 1.9], [s * 4.7, 0.35, 0.5]], t => 0.17 - 0.12 * t, 'tomSam', { seg: 13, rad: 5, anim: w })
  }
  for (const [u, v, r] of [[0.12, 0.05, 0.26], [0.06, 0.1, 0.19], [0.16, 0.11, 0.15], [0.55, -0.13, 0.22], [0.62, -0.16, 0.16], [0.1, -0.16, 0.2]] as const) barnacle(g, HEAD, [u, v], r)
}
function jaw(g: Geo) {
  skin(g, JAW, 10, 18, (_u, v) => (v < 0.22 || v > 0.78 ? 'sonSam' : 'caBung'), { cap1: 0.16, capSeg: 1 })
  // the tongue, pale and thick
  blade(g, [[0, 0.02, 0.4], [0, 0.2, 1.4], [0, 0.16, 2.4], [0, 0.34, 3.1]], t => 0.75 * Math.sin(Math.PI * clamp(0.3 + t * 0.62)), 0.14, [1, 0, 0], 'sen', { seg: 5, line: 0.6 })
  for (const s of [1, -1]) {
    stroke(g, JAW, [[1, 0.24 * s], [0.84, 0.255 * s], [0.62, 0.26 * s], [0.4, 0.26 * s], [0.14, 0.26 * s]], 0.22, 'tomSam', { seg: 9, lift: 0.035, line: 0.7 })
    // pleats of the throat
    for (const v of [0.34, 0.41]) stroke(g, JAW, [[0.95, s * (v + 0.03)], [0.6, s * v], [0.15, s * v]], 0.08, 'tomSam', { seg: 6, lift: 0.015, line: 0.4 })
    for (const [u, h, r] of [[0.99, 0.6, 0.13], [0.91, 1.05, 0.19], [0.83, 0.58, 0.14], [0.74, 0.85, 0.17], [0.65, 0.5, 0.13], [0.56, 0.95, 0.18], [0.47, 0.52, 0.13], [0.38, 0.68, 0.15]] as const) {
      const p = JAW(u, 0.225 * s)
      g.cone(r, h, 4, 'bot', { p: [p[0], p[1] - 0.04, p[2]], r: [0.12 * (u - 0.5), 0.4, -0.16 * s], line: 0.6 })
    }
    const w = (x: number, y: number, z: number): [number, number, number, number] => { const d = Math.max(0, -0.6 - y); return [0.09 * d, 0, 0.09 * d, d * 1.1 + s * 2] }
    g.tube([[s * 0.6, -0.4, 3.3], [s * 0.95, -0.95, 3.75], [s * 1.05, -1.7, 3.6], [s * 1.35, -2.3, 3.8]], t => 0.13 - 0.09 * t, 'tomSam', { seg: 7, rad: 4, anim: w })
  }
}
/** Eyeball: looks along +z, slit pupil. */
function eye(g: Geo) {
  g.sphere(0.6, 12, 8, 'mat', { line: 0.7 })
  g.sphere(0.6, 8, 6, 'muc', { p: [0, 0, 0.1], s: [0.2, 0.66, 0.9], line: 0.3 })
}
/** Upper lid, a heavy bone cap that comes down over the eye. */
function lid(g: Geo) {
  const S: Surf = (u, v) => { const a = u * 1.5, b = v * TAU; return [Math.sin(a) * Math.cos(b) * 0.7, Math.cos(a) * 0.7, Math.sin(a) * Math.sin(b) * 0.7] }
  skin(g, S, 4, 10, u => (u > 0.72 ? 'caoLong' : 'vay'), { u0: 0.02 })
}
/** The throat sac under the jaw. */
function throat(g: Geo) {
  const S = loft([{ p: [0, 0, -1.1], w: 0.5, h: 0.3 }, { p: [0, -0.1, -0.5], w: 1.1, h: 0.7 }, { p: [0, -0.15, 0.2], w: 1.3, h: 0.85 }, { p: [0, -0.08, 0.9], w: 1.0, h: 0.6 }, { p: [0, 0, 1.4], w: 0.4, h: 0.25 }])
  skin(g, S, 6, 12, 'caBung', { cap0: 0.1, cap1: 0.1, capSeg: 1 })
  for (const v of [0.35, 0.425, 0.5, 0.575, 0.65]) stroke(g, S, [[0.1, v], [0.5, v], [0.9, v]], t => 0.1 * Math.sin(Math.PI * clamp(t * 0.9 + 0.05)), 'tomSam', { seg: 5, lift: 0.02, line: 0.4 })
}

// ---------------------------------------------------------------- what is stuck in it
/** A four-armed iron anchor of the coast junks. Shank along +y, arms at the bottom. */
function anchor(g: Geo) {
  g.cyl(0.1, 0.13, 2.5, 6, 'sat', { flat: false })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4, c = Math.cos(a), s = Math.sin(a)
    g.tube([[0, 0.02, 0], [c * 0.5, -0.12, s * 0.5], [c * 0.88, 0.22, s * 0.88], [c * 0.98, 0.72, s * 0.98]], t => 0.12 - 0.05 * t, 'sat', { seg: 5, rad: 5 })
    g.cone(0.2, 0.42, 4, 'sat', { p: [c * 0.98, 0.62, s * 0.98], s: [1, 1, 0.5], r: [0, -a, 0] })
  }
  g.torus(0.24, 0.06, 8, 4, 'dongRi', { p: [0, 2.68, 0], flat: false })
  // the rope it was lost with
  g.tube([[0, 2.75, 0], [0.35, 2.55, -0.3], [0.55, 1.6, -0.5], [0.9, 0.9, -0.35], [1.2, 0.1, -0.6]], 0.06, 'rom', { seg: 9, rad: 4, line: 0.6, anim: (x, y) => [0.05 * clamp(2.7 - y), 0, 0.04 * clamp(2.7 - y), y * 1.4 + x] })
}
/** A harpoon that did not help. Shaft along +y; a pennant if it had one. */
function harpoon(g: Geo, L: number, flag: boolean) {
  g.cyl(0.055, 0.075, L, 5, 'go', { p: [0, -0.4, 0], line: 0.7 })
  g.cyl(0.11, 0.11, 0.22, 5, 'rom', { p: [0, 0.25, 0], line: 0.5 })
  if (!flag) return
  const w = (_x: number, _y: number, z: number): [number, number, number, number] => { const d = clamp(-z / 1.6); return [0.2 * d, 0.05 * d, 0, z * 2.6] }
  const y = L - 0.55, t: number[] = []
  const at = (i: number, k: number): V3 => { const q = i / 4; return [0.05 * Math.sin(i * 2), y - k * (0.62 - q * 0.3) - q * 0.12, -q * 1.6 - 0.04] }
  for (let i = 0; i < 4; i++) if (i < 3) t.push(...at(i, 0), ...at(i, 1), ...at(i + 1, 0), ...at(i, 1), ...at(i + 1, 1), ...at(i + 1, 0)); else t.push(...at(i, 0), ...at(i, 1), ...at(i + 1, 0.2))
  g.tris(t, 'son', { anim: w })
}

// ---------------------------------------------------------------- legs, one unit long along +y
function thighs(g: Geo) {
  const S = loft([{ p: [0, -0.08, 0], w: 0.17, h: 0.2 }, { p: [0, 0.4, 0], w: 0.2, h: 0.22 }, { p: [0, 1.04, 0], w: 0.13, h: 0.14 }], [0, 0, 1])
  skin(g, S, 3, 6, 'tomVo', { cap1: 0.06, capSeg: 1, line: 0.8 })
}
function claws(g: Geo) {
  const S = loft([{ p: [0, -0.05, 0], w: 0.13, h: 0.15 }, { p: [0, 0.3, -0.05], w: 0.12, h: 0.13 }, { p: [0, 0.68, -0.03], w: 0.08, h: 0.09 }, { p: [0, 1.04, 0.08], w: 0.012, h: 0.012 }], [0, 0, 1])
  skin(g, S, 4, 5, u => (u > 0.6 ? 'muc' : u > 0.42 ? 'tomSam' : 'tomVo'), { line: 0.8 })
}

// ---------------------------------------------------------------- moves
const H = { phun: ACT.phun.hit, huc: ACT.huc.hit }
const PHUN = {
  lift: [[0, 0], [0.3, 0.55], [0.72, 1], [0.92, 1.06], [H.phun, 0.86, 'in'], [1.2, 0.8], [ACT.phun.total, 0]],
  back: [[0, 0], [0.8, -0.75], [H.phun, 0.35, 'in'], [1.2, 0.2], [ACT.phun.total, 0]],
  pitch: [[0, 0], [0.4, -0.45], [0.88, -0.82], [H.phun, 0.02, 'in'], [1.15, 0.1], [ACT.phun.total, 0]],
  jaw: [[0, 0.1], [0.3, 0.04], [0.86, 0.02], [H.phun - 0.05, 0.9, 'in'], [1.16, 0.95], [ACT.phun.total, 0.1]],
  throat: [[0, 0], [0.2, 0], [0.82, 1.25], [0.9, 1.3], [H.phun + 0.03, 0.1, 'in'], [ACT.phun.total, 0]],
  sail: [[0, 0], [0.7, 1], [1.1, 0.7], [ACT.phun.total, 0]],
  tail: [[0, 0], [0.8, 0.5], [H.phun, -0.2, 'in'], [ACT.phun.total, 0]],
} satisfies Record<string, Track>
const HUC = {
  back: [[0, 0], [0.5, -0.9], [1.15, -2.1], [1.28, -2.15], [H.huc, 0.6, 'in'], [1.65, 0.7], [ACT.huc.total, 0]],
  squeeze: [[0, 0], [1.1, 1], [1.28, 1], [H.huc + 0.06, -0.4, 'in'], [1.8, -0.2], [ACT.huc.total, 0]],
  lift: [[0, 0], [0.5, -0.12], [1.1, 0.28], [H.huc, 0.12, 'in'], [ACT.huc.total, 0]],
  pitch: [[0, 0], [0.5, 0.12], [1.12, -0.3], [1.3, -0.34], [H.huc, -0.12, 'in'], [2.0, -0.12], [ACT.huc.total, 0]],
  jaw: [[0, 0.1], [0.45, 0.05], [1.1, 1.0], [1.95, 1.05], [ACT.huc.total, 0.1]],
  tail: [[0, 0], [0.55, 0.25], [1.12, 1], [1.27, 1.05], [H.huc, -0.25, 'in'], [1.7, 0], [ACT.huc.total, 0]],
  sail: [[0, 0], [0.6, 0.5], [1.05, 1], [1.3, 1], [H.huc + 0.05, -0.75, 'in'], [2.0, -0.6], [ACT.huc.total, 0]],
} satisfies Record<string, Track>

const JOINTS = ['lift', 'back', 'rise', 'pitch', 'yaw', 'nod', 'roll', 'jaw', 'throat', 'sail', 'tail', 'squeeze', 'wave', 'wing', 'curl', 'lid', 'shake'] as const
type Joint = (typeof JOINTS)[number]

export function makeNguTinh(): BossPuppet {
  const hide = new Hide(), group = new THREE.Group(), body = new THREE.Group()
  body.rotation.order = 'YZX'
  group.add(body)
  const part = (f: (g: Geo) => void, parent: THREE.Object3D, p?: V3) => { const g = new Geo(); f(g); return hide.mesh(g, parent, p) }

  const links = LINK.map((_, i) => part(g => link(g, i), body)), mTail = part(fluke, body)
  const mHead = part(skull, body), mJaw = part(jaw, mHead, HINGE), mThroat = part(throat, mJaw, [0, -0.7, 1.0])
  const eyes = [1, -1].map(s => ({ s, ball: part(eye, mHead, [s * (EYE[0] + 0.1), EYE[1] + 0.14, EYE[2] + 0.12]), lid: part(lid, mHead, [s * (EYE[0] + 0.1), EYE[1] + 0.14, EYE[2] + 0.12]) }))
  const sails = [
    part(g => sail(g, [2.0, 3.1, 3.5, 3.2, 2.5, 1.7], 0.5, 3, 0.13), links[0], [0, GIRTH[0][1] + 0.1, -0.1]),
    part(g => sail(g, [1.5, 2.1, 1.8, 1.2], 0.46, 8, 0.11), links[3], [0, GIRTH[3][1] + 0.1, 0]),
    part(g => sail(g, [0.9, 1.25, 0.9], 0.4, 9, 0.09), links[5], [0, GIRTH[5][1] + 0.06, -0.1]),
  ]
  const wings = [1, -1].map(s => part(g => wing(g, s), links[0], [s * GIRTH[0][0] * 0.86, -0.25, -0.35]))
  // trophies
  part(anchor, links[2], [-0.95, 1.05, -0.2]).rotation.set(-0.95, 0.2, 0.62)
  part(g => harpoon(g, 3.1, true), links[1], [0.85, 1.35, -0.4]).rotation.set(-0.5, 0, -0.42)
  part(g => harpoon(g, 2.5, false), links[4], [0.6, 0.95, -0.3]).rotation.set(-0.7, 0, -0.7)
  part(g => { const S = plateSkin(1); for (const [u, v, r] of [[0.55, 0.05, 0.24], [0.42, 0.075, 0.16], [0.7, 0.07, 0.15]] as const) barnacle(g, S, [u, v], r) }, links[1])

  const gt = new Geo(); thighs(gt)
  const gc = new Geo(); claws(gc)
  const mThigh = hide.inst(gt, LEGS, body), mClaw = hide.inst(gc, LEGS, body)

  // ---- between frames
  const pose = new Pose<Joint>(JOINTS), stand = new Stand()
  let act = '', mode = 0, t = 0, clock = 0, wave = 0, gait = 0, wet = 1, going = 0, bend = 0, rush = false, slam = 9, blink = 2, bite = 0
  const P = Array.from({ length: N + 2 }, () => new THREE.Vector3())
  const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), dir = new THREE.Vector3(), pole = new THREE.Vector3(), bx = new THREE.Vector3(), bz = new THREE.Vector3()
  const M = new THREE.Matrix4(), sc = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0)

  /** a mesh whose -z runs from a to b */
  const span = (m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, L: number, roll: number) => {
    dir.subVectors(a, b)
    const l = dir.length()
    m.position.copy(a)
    m.rotation.set(-Math.asin(clamp(dir.y / l, -1, 1)), Math.atan2(dir.x, dir.z), roll, 'YXZ')
    m.scale.set(1, 1, l / L)
  }
  const stick = (mesh: THREE.InstancedMesh, i: number, a: THREE.Vector3, b: THREE.Vector3, thick: number) => {
    dir.subVectors(b, a)
    const l = dir.length()
    dir.divideScalar(l || 1)
    bx.crossVectors(dir, X).normalize(); bz.crossVectors(bx, dir)
    M.makeBasis(bx, dir, bz).scale(sc.set(thick, l, thick)).setPosition(a)
    mesh.setMatrixAt(i, M)
  }

  /** the spine: s units behind the neck */
  const spine = (p: Record<Joint, number>, s: number, out: THREE.Vector3) => {
    const u = s / REACH, belly = lerp(GIRTH[0][2], GIRTH[N][2], u) + 0.12
    const squash = 1 - 0.2 * p.squeeze, amp = (0.1 + 0.95 * u ** 1.3) * p.wave * (1 + Math.max(p.squeeze, 0) * 0.7)
    const front = Math.max(0, 1 - s / 4.4) ** 1.6, rear = Math.max(0, (s - 2.6) / (REACH - 2.6))
    out.x = amp * Math.sin(wave - s * 0.78) + bend * s * s * 0.055
    out.y = lerp(belly, RIDE + 0.12 * Math.sin(wave * 0.5 - s * 0.6), wet) + p.rise * (1 - u * 0.6) + p.lift * 2.35 * front + p.tail * 3.1 * rear ** 1.7
    out.z = FRONT + p.back - s * squash - Math.max(p.lift, 0) * 0.5 * front - Math.max(p.tail, 0) * 0.7 * rear ** 2
    return out
  }

  const place = (p: Record<Joint, number>, dt: number) => {
    let s = 0
    for (let i = 0; i <= N; i++) { spine(p, s, P[i]); s += LINK[i] ?? 0.9 }
    spine(p, REACH + 0.95, P[N + 1])
    links.forEach((m, i) => { span(m, P[i], P[i + 1], LINK[i], p.shake * 0.12 * Math.sin(t * 23 - i)); m.updateMatrix() })
    span(mTail, P[N], P[N + 1], 0.95, 0.35 * Math.cos(wave - REACH * 0.78) * p.wave)
    mTail.rotation.x += p.tail * 0.35 + 0.22 * Math.sin(wave * 0.5 - 2) * wet

    // the head leads the wave and looks where it wants
    const r0 = links[0].rotation
    mHead.position.copy(P[0])
    mHead.rotation.set(r0.x * 0.35 + p.pitch, r0.y * 0.2 + p.yaw, p.nod, 'YXZ')
    mJaw.rotation.x = 0.02 + p.jaw * 0.6
    const th = 0.42 + p.throat * 0.85
    mThroat.scale.set(0.8 + p.throat * 0.42, th, 0.85 + p.throat * 0.3)
    mThroat.position.y = -0.62 - p.throat * 0.42

    // eyes: each has a mind of its own
    blink -= dt
    if (blink < -0.16) blink = 1.6 + 2.6 * hash1(Math.floor(t * 7))
    const shut = Math.max(blink < 0 ? Math.sin((-blink / 0.16) * Math.PI) : 0, p.lid)
    for (const { s: e, ball, lid } of eyes) {
      const look = Math.sin(t * 0.7 + e * 1.3) * 0.35 + Math.sin(t * 1.9 + e) * 0.1
      ball.rotation.set(-0.72 + 0.12 * Math.sin(t * 0.9 + e * 2), e * 0.55 + look, 0, 'YXZ')
      lid.rotation.set(-0.95 + shut * 1.25, e * 0.5, 0, 'YXZ')
    }
    sails.forEach((m, i) => {
      m.rotation.set(-0.55 * Math.max(-p.sail, 0) * 2 - 0.12 * p.sail, 0, 0.16 * Math.sin(wave - 0.6 - i * 1.9) + (i % 2 ? -0.1 : 0.12))
      m.scale.set(1, clamp(1 + p.sail * 0.22, 0.3, 1.4), 1)
    })
    wings.forEach((m, i) => {
      const e = i ? -1 : 1, beat = Math.sin(wave * (wet > 0.5 ? 0.5 : 1) + i * (1 - wet) * Math.PI)
      m.rotation.set(0.12 * beat, e * (0.15 + 0.22 * beat - p.wing * 0.5), e * lerp(-0.42 + 0.1 * beat * going, 0.16 + 0.22 * beat + p.wing * 0.5, wet), 'YXZ')
    })
    placeLegs(p)
  }

  /** Every leg is half a beat behind the one in front of it. On land they walk, in the sea they row. */
  const placeLegs = (p: Record<Joint, number>) => {
    let n = 0
    for (let i = 0; i < N; i++) {
      const [w, , d] = GIRTH[i], big = lerp(1.04, 0.62, i / (N - 1))
      for (let j = 0; j < LEG.pairs; j++) for (const s of [1, -1]) {
        const z = -LINK[i] * (0.22 + 0.5 * j), ph = (i * LEG.pairs + j) * 0.115 + (s > 0 ? 0 : 0.5)
        v0.set(s * w * 0.84, -d * 0.42, z).applyMatrix4(links[i].matrix)
        v1.set(s * (w + 1.45 * big), 0, z).applyMatrix4(links[i].matrix)
        // rowing stroke, half of it through the air
        const a = wave * 1.6 - ph * TAU * 1.4, ry = SEA - 0.1 + Math.max(P[i].y - RIDE, 0) * 0.8 + 0.6 * big * Math.sin(a), rz = v1.z + 0.72 * big * Math.cos(a)
        // walking step
        const f = (((gait - ph * 1.7) % 1) + 1) % 1, duty = 0.62
        const lz = f < duty ? 0.5 - f / duty : -0.5 + smooth(duty, 1, f), ly = f < duty ? 0 : Math.sin(((f - duty) / (1 - duty)) * Math.PI) * 0.65 * big
        const kick = p.shake * 0.35 * Math.sin(t * 17 + n * 2.1)
        v1.y = lerp(Math.max(ly * going, kick) + Math.max(0, P[i].y - d - 0.9) * 0.5, ry, wet)
        v1.z = lerp(v1.z + lz * 0.95 * going + kick, rz, wet)
        if (p.curl > 0) { v1.x = lerp(v1.x, v0.x + s * 0.35, p.curl); v1.y = lerp(v1.y, v0.y - 0.9, p.curl); v1.z = lerp(v1.z, v0.z + 0.5, p.curl) }
        pole.set(s * 0.35, 1, 0)
        elbow(v0, v1, LEG.up * big, LEG.low * big, pole, v2)
        stick(mThigh, n, v0, v2, big); stick(mClaw, n, v2, v1, big)
        n++
      }
    }
    mThigh.instanceMatrix.needsUpdate = mClaw.instanceMatrix.needsUpdate = true
  }

  return {
    group, height: 6.5,
    update(dt, e: Enemy) {
      t += dt
      stand.step(dt, e); stand.apply(group, e)
      const now = e.bound > 0 ? 2 : e.stun > 0 ? 1 : 0, changed = e.act !== act || now !== mode
      act = e.act; mode = now
      wet = damp(wet, e.swim ? 1 : 0, 6, dt)
      const move = smooth(0.1, 0.7, e.speed) * (now ? 0 : 1), fast = smooth(6, 15, e.speed)
      going = damp(going, move, 6, dt)
      gait += dt * (Math.max(e.speed, 0.2) / 0.95) * going
      wave += dt * (1.5 + 2.2 * going * wet + fast * 9 + (e.act === 'huc' && e.actT < H.huc ? 3 : 0) + (now ? 5 : 0))
      clock += dt * (2.2 + going + fast * 6 + (e.act ? 2 : 0))
      bend = damp(bend, clamp(-stand.turn * 0.75, -1, 1) * (1 - fast), 3, dt)
      // the charge ends when the sim stops it: that is the blow
      if (e.act === 'huc' && rush && e.speed < 8) slam = 0
      rush = e.speed > 10
      slam += dt
      // a beached one bites every few seconds; when the next bite is due it opens up
      bite = e.attackT

      const g = pose.goal
      for (const k of JOINTS) g[k] = 0
      const gasp = e.stranded > 0 || !e.swim ? 1 - wet : 0, heave = Math.sin(t * 2.3)
      g.wave = lerp(0.45 * going + 0.12, 0.62 + 0.38 * going, wet)
      g.rise = wet * 0.14 * Math.sin(t * 1.5) + gasp * 0.13 * heave
      g.pitch = -0.03 + 0.05 * Math.sin(t * 1.5 - 0.7) - gasp * 0.1 * Math.max(0, heave)
      g.yaw = clamp(stand.turn * 0.3, -0.35, 0.35) + 0.08 * Math.sin(t * 0.6)
      g.jaw = 0.12 + 0.07 * Math.sin(t * 1.5) + gasp * (0.3 + 0.3 * heave)
      g.throat = gasp * 0.35 * Math.max(0, -heave)
      g.sail = 0.12 * Math.sin(t * 0.8) - gasp * 0.25
      if (gasp > 0.05) {
        // every other breath the tail comes up and slaps the mud
        const beat = (t * 0.62) % 1, slap = key(beat, [[0, 0], [0.34, 1], [0.46, 1.06], [0.56, 0, 'in'], [1, 0]])
        const hurry = e.stranded > 0 ? 1 : 0.45
        g.tail = slap * 0.62 * gasp * hurry
        g.shake = gasp * hurry * (0.35 + 0.65 * smooth(0.5, 0.56, beat) * (1 - smooth(0.6, 0.8, beat)))
        g.nod = 0.1 * Math.sin(t * 1.15) * gasp
        const due = smooth(1.7, 2.3, bite) * (1 - smooth(2.9, 3.4, bite)), snap = 1 - smooth(0, 0.5, bite)
        g.jaw = lerp(g.jaw, 1, due); g.lift += due * 0.35 + snap * 0.05; g.back += due * -0.5 + snap * 0.8; g.jaw = lerp(g.jaw, 0, snap); g.pitch += due * -0.25 + snap * 0.18
      }

      if (e.act === 'phun') {
        const k = e.actT, T = PHUN
        g.lift = key(k, T.lift); g.back = key(k, T.back); g.pitch = key(k, T.pitch); g.jaw = key(k, T.jaw); g.throat = key(k, T.throat); g.sail = key(k, T.sail); g.tail = key(k, T.tail) * 0.4
        g.yaw = 0; g.wing = key(k, T.lift) * 0.8; g.wave = 0.5
        // it gulps the sea before it spits
        g.nod = 0.05 * Math.sin(k * 26) * smooth(0.3, 0.6, k) * (1 - smooth(0.85, 0.95, k))
      } else if (e.act === 'huc') {
        const k = e.actT, T = HUC, tense = smooth(0.7, 1.15, k) * (1 - smooth(1.3, 1.4, k))
        g.back = key(k, T.back); g.squeeze = key(k, T.squeeze); g.lift = key(k, T.lift); g.pitch = key(k, T.pitch); g.jaw = key(k, T.jaw); g.tail = key(k, T.tail) * 0.85; g.sail = key(k, T.sail)
        g.wave = 0.7 + 0.3 * fast; g.nod = tense * 0.035 * Math.sin(t * 40); g.wing = tense * 0.9 - fast * 1.1; g.yaw = 0
        if (slam < 1.2 && k > H.huc) {
          const b = slam
          g.jaw = key(b, [[0, 0], [0.12, 0], [0.5, 0.15]]); g.back = key(b, [[0, 1.1], [0.12, -0.5, 'out'], [0.9, 0]]); g.squeeze = key(b, [[0, 1.1], [0.2, 0.7], [0.9, 0]]); g.pitch = key(b, [[0, 0.2], [0.15, -0.35], [0.9, 0]]); g.lift = key(b, [[0, 0], [0.18, 0.4], [0.9, 0]])
        }
      }
      if (now === 2) {
        // wrapped in the golden chain: it thrashes from side to side and cannot shut its mouth
        const w = Math.sin(t * 5.2)
        g.wave = 1.25; g.roll = w * 0.28; g.pitch = -0.25 - 0.2 * w; g.yaw = Math.sin(t * 3.9) * 0.45; g.jaw = 0.55 + 0.35 * Math.sin(t * 7); g.lift = 0.2 + 0.18 * w; g.tail = 0.35 + 0.35 * Math.sin(t * 4.4); g.sail = -0.35; g.shake = 1; g.wing = 0.5 * w
      } else if (now === 1) {
        g.wave = 0.25; g.roll = 0.3 * Math.sin(t * 1.6); g.pitch = 0.12; g.jaw = 0.35; g.lid = 0.62; g.sail = -0.45; g.nod = 0.16 * Math.sin(t * 1.6 + 1); g.rise = -0.2
      }
      if (e.air > 0.05) { g.shake = 1; g.jaw = 0.8; g.pitch -= 0.3; g.tail = 0.5 }
      pose.step(dt, changed || (slam < 0.02 && slam >= 0), 11)
      body.rotation.set(0, 0, pose.now.roll)
      body.position.y = Math.abs(pose.now.roll) * 0.5
      place(pose.now, dt)
      hide.set(flashOf(e.hurtT), 0, clock)
    },
    die(dt, k) {
      t += dt; clock += dt * 4; wave += dt * lerp(9, 0.5, smooth(0, 0.5, k)); going = damp(going, 0, 6, dt); bend = damp(bend, 0, 3, dt)
      const g = pose.goal, cry = smooth(0, 0.08, k) * (1 - smooth(0.16, 0.3, k)), over = smooth(0.16, 0.42, k)
      for (const j of JOINTS) g[j] = 0
      g.lift = cry * 1.05; g.pitch = -0.7 * cry; g.jaw = 1.1 * cry + 0.55 * over; g.tail = 0.6 * cry; g.sail = 0.9 * cry - 0.8 * over; g.wave = 0.6 * (1 - over) + 0.1
      g.roll = 2.75 * over; g.curl = over; g.rise = 0.3 * Math.sin(Math.PI * clamp(over)) ; g.lid = over * 0.4; g.shake = cry; g.throat = 0.5 * over
      pose.step(dt, act !== 'chet', 9)
      act = 'chet'
      body.rotation.set(0, 0, pose.now.roll)
      // it rolls about its own spine, not about the ground
      const a = pose.now.roll
      body.position.set(Math.sin(a) * RIDE * 0.6, (1 - Math.cos(a)) * RIDE * 0.92, 0)
      place(pose.now, dt)
      group.position.y -= dt * smooth(0.5, 1, k) * 0.9
      hide.set(0.4 * cry, k < 0.46 ? 0 : lerp(0.16, 0.86, (k - 0.46) / 0.54), clock)
    },
  }
}
