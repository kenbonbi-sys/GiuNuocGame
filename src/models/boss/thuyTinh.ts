/**
 * Thủy Tinh, lord of the waters. A bust as tall as a hill, carved out of bands of water the way a lacquer panel is
 * carved: every band is one thick ribbon with an edge of foam that ends in the curl of the old bronzes (never a claw),
 * and carries the three parallel cuts that mean water in a Đông Hồ print. The bands of the robe slide against each
 * other like the wave boards of a water-puppet stage. He wears a crown of breaking crests and coral, conches for ears,
 * and the wide sleeves of a court robe, and his sleeves are waterfalls.
 *
 * Drawn in world units; the geometry is stored SMALL times smaller so that the eggshell breaks into chips as big as the moon's.
 */
import * as THREE from 'three'
import { Geo, type PartOpts } from '../../render/geo.ts'
import type { PalName } from '../../render/palette.ts'
import type { ThuyTinhPuppet } from '../types.ts'
import { TAU, clamp, damp, lerp, smooth } from '../../core/math.ts'
import { Hide, add, band, loft, skin, spot, stroke, type Surf, type V2, type V3 } from './kit.ts'

const SMALL = 5
const NECK: V3 = [0, 10.6, 1]
const TALL = 33

type Anim = NonNullable<PartOpts['anim']>

// ---------------------------------------------------------------- bands of water
/** Points of a spiral that carries a curve on: from p, heading at angle `a0`, winding `turns` to the left (hand 1) or right (-1). */
function curl(p: V3, a0: number, R: number, turns: number, hand: 1 | -1, n = 9): V3[] {
  const cx = p[0] - Math.sin(a0) * R * hand, cy = p[1] + Math.cos(a0) * R * hand, s = Math.atan2(p[1] - cy, p[0] - cx)
  return Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, a = s + hand * t * turns * TAU, r = R * (1 - 0.78 * t); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, p[2] + 0.35 * t] as V3 })
}
interface Ribbon { c: PalName; foam?: PalName; w: (t: number) => number; th: number; seg: number; anim?: Anim; cuts?: [number, number][]; cut?: PalName; flip?: boolean; edge?: number }
/** One band: a ribbon in the picture plane, bulging toward the viewer, foam along its left edge (right edge with flip). */
function ribbon(g: Geo, pts: V3[], o: Ribbon) {
  const n = pts.length - 1, S = loft(pts.map((p, i) => { const w = o.w(i / n); return { p, w, h: Math.min(o.th, w * 0.9), d: 0.05 } }), [0, 0, 1]), e = o.edge ?? 0.13, f = o.flip ? -1 : 1
  skin(g, S, o.seg, 6, (_u, v) => (o.foam && v * f > e ? o.foam : o.c), { v0: -0.26, v1: 0.26, anim: o.anim })
  // the three cuts, following the band, each starting a little later than the last
  for (const [a, b] of o.cuts ?? []) for (let k = 0; k < 3; k++) {
    const q: V2[] = Array.from({ length: 6 }, (_, i) => [lerp(a + k * 0.012, b - k * 0.012, i / 5), f * (0.05 - k * 0.075) + 0.012 * Math.sin(i * 2.3 + a * 40)])
    stroke(g, S, q, t => 0.44 * Math.sin(Math.PI * clamp(t * 0.96 + 0.02)) ** 0.55, o.cut ?? 'bot', { seg: 8, lift: 0.06, line: 0.35, anim: o.anim })
  }
  return S
}
const mirror = (pts: V3[]) => pts.map(p => [-p[0], p[1], p[2]] as V3)

// ---------------------------------------------------------------- the robe
/** [half width, height in the middle, how far the middle sags, z, size of the end curls, half width of the band, colour] */
const ROBE: [number, number, number, number, number, number, PalName][] = [
  [13.5, 13.4, 1.6, -2.2, 2.3, 2.5, 'cham'],
  [16.6, 10.6, 2.2, 0.6, 2.6, 2.3, 'nuoc'],
  [19.6, 7.6, 1.8, 3.2, 2.7, 2.2, 'chamNhat'],
  [22.4, 4.8, 1.0, 5.6, 2.5, 2.1, 'cham'],
  [25.0, 2.0, 0.2, 7.8, 2.1, 1.9, 'nuoc'],
]
function robe(g: Geo, i: number) {
  const [X, Y, sag, z, R, W, c] = ROBE[i]
  const half: V3[] = [[X * 0.16, Y - sag * 0.8, z], [X * 0.34, Y - sag * 0.1, z], [X * 0.56, Y - 0.2, z], [X * 0.76, Y * 0.82, z], [X * 0.92, Y * 0.5, z], [X, Y * 0.16 - 0.6, z]]
  const end = curl(half[half.length - 1], -1.35, R, 1.12, 1, 8)
  const right = [...half, ...end], pts = [...mirror(right).reverse(), [0, Y - sag, z] as V3, ...right]
  const n = pts.length - 1
  ribbon(g, pts, {
    c, foam: 'bot', th: 1.5, seg: 46, edge: 0.15,
    w: t => { const q = Math.abs(t - 0.5) * 2; return q < 0.45 ? W : W * lerp(1, 0.2, smooth(0.42, 1, q)) },
    cuts: [[0.31, 0.45], [0.55, 0.69]],
  })
  void n
}

// ---------------------------------------------------------------- the face, y = 0 at the chin
const E = 2.4
const MASK = loft([
  { p: [0, -1.4, -0.3], w: 2.7, h: 3.7, e: E }, { p: [0, 0.8, 0], w: 4.1, h: 4.5, e: E }, { p: [0, 3.2, 0], w: 5.0, h: 4.8, e: E }, { p: [0, 5.6, 0], w: 5.5, h: 4.5, e: E },
  { p: [0, 7.8, 0], w: 5.6, h: 4.3, e: E }, { p: [0, 9.8, 0], w: 5.4, h: 4.4, e: E }, { p: [0, 11.6, -0.3], w: 4.7, h: 3.7, e: E }, { p: [0, 12.8, -0.6], w: 3.2, h: 2.3, e: E },
], [0, 0, 1])
const height = (y: number) => { let a = 0, b = 1; for (let i = 0; i < 16; i++) { const m = (a + b) / 2; MASK(m, 0)[1] < y ? (a = m) : (b = m) } return (a + b) / 2 }
/** where a point seen from the front lies on the mask */
const uv = (x: number, y: number): V2 => { const u = height(y), w = Math.abs(MASK(u, 0.25)[0]); return [u, (-Math.sign(x) * Math.asin(clamp(Math.abs(x) / w) ** (E / 2))) / TAU] }
const face = (q: V2[], s: number) => q.map(([x, y]) => uv(x * s, y))

function mask(g: Geo) {
  skin(g, MASK, 14, 14, 'vay', { v0: -0.27, v1: 0.27 })
  // the mouth is a cave behind the moustache
  band(g, MASK, face([[-3.1, 1.0], [-1.6, 1.75], [0, 2.0], [1.6, 1.75], [3.1, 1.0]], 1), face([[-3.1, 0.8], [-1.9, -0.8], [0, -1.1], [1.9, -0.8], [3.1, 0.8]], 1), 'muc', { seg: 10, across: 2, lift: 0.08 })
  stroke(g, MASK, face([[-3.3, 0.9], [-1.7, 1.95], [0, 2.2], [1.7, 1.95], [3.3, 0.9]], 1), t => 0.35 + 0.35 * Math.sin(Math.PI * t), 'sonSam', { seg: 12, lift: 0.14, line: 0.7 })
  for (const s of [1, -1]) {
    // sockets sweep up to the temples, as on a general of the tuồng stage
    band(g, MASK, face([[0.7, 6.3], [2.0, 8.2], [3.7, 9.0], [5.2, 9.4]], s), face([[0.7, 6.1], [2.0, 5.9], [3.7, 6.7], [5.2, 9.0]], s), 'cham', { seg: 11, across: 2, lift: 0.08 })
    band(g, MASK, face([[1.15, 6.55], [2.2, 7.75], [3.5, 8.3], [4.6, 8.5]], s), face([[1.15, 6.4], [2.2, 6.35], [3.5, 7.0], [4.6, 8.4]], s), 'muc', { seg: 9, across: 2, lift: 0.14, line: 0.5 })
    // the three cuts down each cheek; the middle one is red
    for (const [k, c] of (['cham', 'son', 'cham'] as const).entries()) stroke(g, MASK, face([[1.9 + k * 1.05, 5.3 + k * 0.45], [2.5 + k * 0.95, 4.2 + k * 0.4], [2.3 + k * 1.0, 3.2 + k * 0.35], [3.0 + k * 0.85, 2.3 + k * 0.35]], s), t => 0.52 * Math.sin(Math.PI * clamp(t * 0.9 + 0.08)) ** 0.6, c, { seg: 9, lift: 0.1, line: 0.6 })
    // wings of the nose
    ribbon(g, [[s * 0.5, 4.6, 5.6], [s * 1.2, 4.4, 5.4], ...curl([s * 1.9, 3.9, 5.2], s > 0 ? -1.1 : Math.PI + 1.1, 0.75, 0.8, s > 0 ? -1 : 1, 6)], { c: 'vay', w: t => 0.52 * (1 - t * 0.6), th: 0.6, seg: 9 })
    // conch ears
    const ear: V3[] = [[s * 4.9, 8.6, 0.6], [s * 6.0, 9.6, 0.4], ...curl([s * 7.3, 9.4, 0.4], s > 0 ? -0.75 : Math.PI + 0.75, 1.95, 1.5, s > 0 ? -1 : 1, 12)]
    ribbon(g, ear, { c: 'chamNhat', foam: 'bot', flip: s < 0, w: t => 1.0 * (1 - t * 0.72), th: 0.9, seg: 22, edge: 0.08 })
  }
  // brow flame between the eyes
  stroke(g, MASK, face([[0, 8.3], [0, 9.0], [0, 9.8]], 1), t => 0.95 * Math.sin(Math.PI * clamp(0.1 + t * 0.85)), 'son', { seg: 6, across: 2, lift: 0.1 })
  // nose: one long wedge
  const N = loft([{ p: [0, 8.6, 3.9], w: 0.62, h: 0.6 }, { p: [0, 6.6, 4.2], w: 0.72, h: 1.0 }, { p: [0, 4.8, 4.5], w: 1.0, h: 1.7 }, { p: [0, 3.7, 4.5], w: 1.25, h: 1.75 }, { p: [0, 3.0, 4.4], w: 0.9, h: 0.9 }], [0, 0, 1])
  skin(g, N, 7, 6, 'vay', { v0: -0.27, v1: 0.27 })
  stroke(g, N, [[0.04, 0], [0.4, 0], [0.8, 0]], t => 0.25 + 0.25 * t, 'bot', { seg: 5, lift: 0.08, line: 0.5 })
  diadem(g)
}
function diadem(g: Geo) {
  const B: Surf = (u, v) => { const p = MASK(height(10.2 + 1.7 * u), v); return [p[0] * 1.07, p[1] + 0.3 * Math.cos(v * TAU), p[2] * 1.07 + 0.12] }
  skin(g, B, 1, 14, 'cham', { v0: -0.27, v1: 0.27 })
  for (let i = 0; i < 9; i++) { const v = (i - 4) * 0.056, d = 0.026; band(g, B, [[0.06, v - d], [0.62, v]], [[0.06, v + d], [0.62, v]], 'bot', { seg: 1, lift: 0.08, line: 0.5 }) }
  g.torus(0.95, 0.26, 14, 5, 'bot', { p: [0, 11.4, 4.35], flat: false })
  g.sphere(0.72, 12, 8, 'linh', { p: [0, 11.4, 4.35], s: [1, 1, 0.8] })
}
/** The lids of fire. Each eye is drawn round its own middle so it can widen. */
const EYE: V2 = [2.9, 7.4]
function eye(g: Geo, s: number) {
  g.at([-s * EYE[0], -EYE[1], 0], q => {
    band(q, MASK, face([[1.6, 6.75], [2.4, 7.6], [3.4, 8.05], [4.25, 8.25]], s), face([[1.6, 6.65], [2.4, 6.65], [3.4, 7.15], [4.25, 8.15]], s), 'matXanh', { seg: 9, across: 2, lift: 0.24, line: 0.3 })
    // a wisp of the fire escapes at the temple
    ribbon(q, [[s * 4.0, 8.15, 3.7], [s * 5.1, 8.9, 3.1], [s * 5.9, 10.2, 2.7], [s * 6.0, 11.6, 2.5]], { c: 'matXanh', w: t => 0.42 * (1 - t) + 0.02, th: 0.2, seg: 6, anim: (x, y) => { const d = clamp((y - 8.2) / 3.4); return [0.35 * d, 0.1 * d, 0, -y * 1.6 + x] } })
  })
}
/** A brow is a wave of its own. Pivot at the root of the nose. */
function brow(g: Geo, s: number) {
  const pts: V3[] = [[s * 0.35, -0.5, 0.35], [s * 1.6, 0.5, 0.75], [s * 3.2, 1.35, 0.55], [s * 5.0, 1.75, -0.35], ...curl([s * 6.6, 2.3, -1.0], s > 0 ? 0.55 : Math.PI - 0.55, 1.25, 1.05, s > 0 ? 1 : -1, 8)]
  ribbon(g, pts, { c: 'bot', w: t => 0.85 * Math.sin(Math.PI * clamp(0.2 + t * 0.72)) ** 0.8, th: 0.9, seg: 16 })
  const S = loft(pts.slice(0, 5).map((p, i) => ({ p, w: [0.4, 0.75, 0.85, 0.75, 0.5][i], h: 0.8 })), [0, 0, 1])
  for (const v of [-0.06, 0.05]) stroke(g, S, [[0.12, v], [0.5, v], [0.95, v]], t => 0.2 * Math.sin(Math.PI * t) ** 0.6, 'cham', { seg: 7, lift: 0.12, line: 0.3 })
}
function moustache(g: Geo) {
  const sway: Anim = (x, y) => { const d = clamp((Math.abs(x) - 1.5) / 8); return [0.1 * d, 0.3 * d, 0, Math.abs(x) * 0.5 + y * 0.2] }
  for (const s of [1, -1]) {
    const pts: V3[] = [[s * 0.25, 2.9, 5.6], [s * 1.8, 2.7, 5.7], [s * 3.8, 1.7, 5.4], [s * 5.8, 0.6, 4.9], ...curl([s * 7.8, 0.5, 4.4], s > 0 ? 0.3 : Math.PI - 0.3, 1.5, 1.15, s > 0 ? 1 : -1, 9)]
    ribbon(g, pts, { c: 'bot', w: t => 0.95 * Math.sin(Math.PI * clamp(0.16 + t * 0.76)) ** 0.8, th: 0.9, seg: 18, anim: sway })
  }
}
/** Chin and beard hang from the jaw. Pivot at the corners of the mouth. */
function beard(g: Geo) {
  const C = loft([{ p: [0, -3.0, 3.0], w: 1.7, h: 1.4 }, { p: [0, -1.6, 3.1], w: 2.9, h: 2.1 }, { p: [0, -0.4, 3.0], w: 3.2, h: 2.2 }, { p: [0, 0.15, 2.8], w: 3.0, h: 1.8 }], [0, 0, 1])
  skin(g, C, 5, 10, u => (u > 0.8 ? 'sonSam' : 'vay'), { v0: -0.26, v1: 0.26 })
  const fall: Anim = (x, y) => { const d = clamp((-1.5 - y) / 9); return [0.42 * d, 0, 0.25 * d, y * 0.75 + x * 0.35] }
  // two rows of falling water, dark behind, pale in front
  for (const [n, z, c, L, w] of [[8, 2.4, 'nuoc', 12.5, 1.0], [7, 4.3, 'bot', 10.8, 0.82]] as const) for (let i = 0; i < n; i++) {
    const e = i - (n - 1) / 2, x = e * (n === 8 ? 1.05 : 0.85), l = L * (1 - 0.05 * e * e) + (i % 2) * 0.9
    const pts: V3[] = [[x, -0.9 - Math.abs(e) * 0.05, z - Math.abs(e) * 0.32], [x * 1.12, -0.9 - l * 0.33, z + 0.9 - Math.abs(e) * 0.25], [x * 1.45, -0.9 - l * 0.68, z + 1.1], [x * 1.65 + 0.3 * Math.sin(i * 2.1), -0.9 - l, z + 1.6]]
    ribbon(g, pts, { c, w: t => w * (t < 0.6 ? 0.62 + 0.5 * t : 0.92 * Math.cos(((t - 0.6) / 0.4) * 1.45) + 0.04), th: 0.6, seg: 9, anim: fall })
    if (n === 7) {
      const S = loft(pts.map((p, k) => ({ p, w: [0.5, 0.65, 0.6, 0.2][k], h: 0.55 })), [0, 0, 1])
      stroke(g, S, [[0.1, 0], [0.45, 0.02], [0.85, 0]], t => 0.26 * Math.sin(Math.PI * t) ** 0.6, 'cham', { seg: 6, lift: 0.12, line: 0.3, anim: fall })
    }
  }
}
/** Breaking crests, seven before and six behind, with coral between them. Pivot on top of the head. */
function crown(g: Geo) {
  const sway: Anim = (x, y) => { const d = clamp(y / 9); return [0.3 * d, 0.12 * d, 0, x * 0.35 + y * 0.5] }
  const crest = (i: number, L: number, z: number, c: PalName, foam: PalName, w: number) => {
    const s = i < 0 ? -1 : 1, a = i * 0.27, dx = Math.sin(a), dy = Math.cos(a), k = (q: number, o: number): V3 => [i * 1.35 + dx * q + dy * o * s, -0.14 * i * i + dy * q - dx * o * s, z - Math.abs(i) * 0.5]
    const pts = [k(-1, 0), k(L * 0.28, -0.35), k(L * 0.6, -0.1), k(L * 0.86, 0.5)], tip = pts[3], R = 1.15 - Math.abs(i) * 0.06
    ribbon(g, [...pts, ...curl([tip[0], tip[1], tip[2]], Math.PI / 2 - a - s * 0.45, R, 1.05, s > 0 ? -1 : 1, 8)], { c, foam, flip: s < 0, w: t => w * (1 - 0.68 * t), th: 0.7, seg: 15, edge: 0.06, anim: sway })
  }
  for (const i of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) crest(i * 1.12, 8.6 - Math.abs(i) * 0.75, -1.4, 'cham', 'chamNhat', 1.15)
  // coral, warm on paper and pale jade in lacquer
  for (const [x, a, L] of [[-3.1, -0.55, 6.2], [-1.0, -0.12, 7.4], [1.3, 0.2, 7.0], [3.3, 0.6, 6.0]] as const) {
    const dx = Math.sin(a), dy = Math.cos(a), at = (q: number, o: number): V3 => [x + dx * q + dy * o, dy * q - dx * o, -0.5]
    g.tube([at(-1, 0), at(L * 0.4, 0.25), at(L * 0.75, -0.2), at(L, 0.1)], t => 0.42 - 0.16 * t, 'tomSam', { seg: 7, rad: 5, anim: sway })
    for (const [q, o, l] of [[0.42, 1, 0.42], [0.62, -1, 0.34], [0.78, 1, 0.2]]) g.tube([at(L * q, 0), at(L * (q + l * 0.4), o * L * 0.13), at(L * (q + l), o * L * 0.16)], t => 0.3 - 0.1 * t, 'tomSam', { seg: 3, rad: 5, anim: sway })
  }
  for (const i of [-3, -2, -1, 1, 2, 3]) crest(i, 6.6 - Math.abs(i) * 0.5, 1.0, i % 2 ? 'nuoc' : 'chamNhat', 'bot', 1.05)
  // the middle crest splits two ways, like the crown feathers on the drums
  for (const s of [1, -1]) ribbon(g, [[s * 0.35, -1, 1.7], [s * 0.4, 3.0, 1.7], [s * 0.5, 6.2, 1.7], ...curl([s * 0.95, 7.7, 1.7], Math.PI / 2 - s * 0.35, 1.2, 1.05, s > 0 ? -1 : 1, 8)], { c: 'nuoc', foam: 'bot', flip: s < 0, w: t => 0.95 * (1 - 0.66 * t), th: 0.8, seg: 15, edge: 0.06, anim: sway })
}

// ---------------------------------------------------------------- arms
/** An arm is a wave that rises beside the island and bends over it. Pivot in the sea, s = 1 on his left (our right). */
const ARM = (s: number): V3[] => [[-s * 1.5, -6, -0.5], [s * 1.6, 1.5, 0], [s * 3.4, 8.5, 1.6], [s * 2.6, 14.5, 5], [-s * 0.6, 18.4, 9.6]]
const WRIST = (s: number): V3 => [-s * 0.6, 18.4, 9.6]
function arm(g: Geo, s: number) {
  const P = ARM(s), S = loft(P.map((p, i) => ({ p, w: [5.2, 4.2, 3.2, 2.6, 1.9][i], h: [3.2, 2.8, 2.3, 2.0, 1.6][i] })), [0, 0, 1])
  // falling water behind and below the forearm: the sleeve
  const fall: Anim = (x, y) => { const d = clamp((14 - y) / 14); return [0.5 * d, 0, 0.3 * d, y * 0.65 + x * 0.4] }
  for (let i = 0; i < 9; i++) {
    const f = 0.3 + 0.075 * i, top = S(f, 0.12 * -s), side = 0.35 + 0.25 * (i % 3), x = top[0] - s * (0.6 + i * 0.28), c = (['cham', 'nuoc', 'chamNhat'] as const)[i % 3]
    ribbon(g, [[top[0], top[1] + 0.2, top[2] - 1.0 + side], [x, top[1] * 0.68, top[2] - 1.1 + side], [x - s * 0.7, top[1] * 0.32, top[2] * 0.7 + side], [x - s * 0.4, -2, top[2] * 0.5 + side]],
      { c, foam: 'bot', flip: i % 2 > 0, w: t => 1.25 * (0.75 + 0.45 * t), th: 0.7, seg: 8, edge: 0.14, anim: fall })
  }
  skin(g, S, 14, 14, 'nuoc', {})
  // foam winds up the arm like the thread of a screw
  for (const [v0, c, w] of [[0.02, 'bot', 0.95], [0.16, 'chamNhat', 0.5], [-0.1, 'chamNhat', 0.5]] as const)
    stroke(g, S, Array.from({ length: 8 }, (_, i) => [0.14 + i * 0.118, v0 + s * (0.32 - i * 0.09)] as V2), t => w * Math.sin(Math.PI * clamp(0.06 + t * 0.88)) ** 0.5, c, { seg: 18, lift: 0.12, line: 0.6 })
  // the swell it rises from
  const swell = curl([s * 7.4, 1.4, 3.4], s > 0 ? -0.5 : Math.PI + 0.5, 1.9, 1.1, s > 0 ? 1 : -1, 8)
  ribbon(g, [[-s * 6.5, -2.4, 3.4], [-s * 4.0, 1.2, 3.6], [-s * 0.4, 3.4, 3.8], [s * 3.6, 3.2, 3.6], ...swell], { c: 'cham', foam: 'bot', flip: s < 0, w: t => 2.3 * Math.sin(Math.PI * clamp(0.18 + t * 0.7)) ** 0.8, th: 1.3, seg: 22, cuts: [[0.16, 0.42]] })
}
/** The hand hangs over the island like the lip of a wave. Pivot at the wrist: fingers toward +z and down. */
function hand(g: Geo, s: number) {
  const P = loft([{ p: [0, 0.2, -1.2], w: 1.75, h: 1.5 }, { p: [0, 0.3, 0.8], w: 2.3, h: 1.35 }, { p: [0, -0.1, 2.8], w: 2.7, h: 1.1 }, { p: [0, -0.7, 4.0], w: 2.5, h: 0.8 }])
  skin(g, P, 6, 12, 'nuoc', { cap1: 0.5, capSeg: 1 })
  // cuff: a roll of foam
  g.torus(1.75, 0.55, 16, 6, 'bot', { p: [0, 0.2, -0.9], flat: false })
  spot(g, P, [0.52, 0], 1.05, 'bot', { seg: 14, from: 0.66, lift: 0.08 }); spot(g, P, [0.52, 0], 0.42, 'linh', { seg: 10, lift: 0.1 })
  for (let i = 0; i < 5; i++) {
    const thumb = i === 4, x = thumb ? -s * 2.6 : s * (2.0 - i * 1.33), L = thumb ? 3.4 : [4.2, 5.0, 5.2, 4.4][i], z0 = thumb ? 1.4 : 3.8
    const dx = thumb ? -s * 0.75 : (x / 2.4) * 0.28
    const pts: V3[] = [[x * 0.92, -0.35, z0 - 0.8], [x + dx * L * 0.3, -0.35 - L * 0.12, z0 + L * 0.3], [x + dx * L * 0.62, -0.75 - L * 0.42, z0 + L * 0.5], [x + dx * L * 0.8, -1.0 - L * 0.82, z0 + L * 0.42]]
    const S = loft(pts.map((p, k) => ({ p, w: [0.72, 0.68, 0.56, 0.3][k], h: [0.72, 0.68, 0.56, 0.3][k] })), [0, 0.8, 0.6])
    skin(g, S, 7, 8, u => (u > 0.72 ? 'bot' : 'nuoc'), { cap1: 0.25, capSeg: 1 })
    stroke(g, S, [[0.3, 0], [0.5, 0.01], [0.68, 0]], t => 0.3 * Math.sin(Math.PI * t) ** 0.6, 'bot', { seg: 4, lift: 0.08, line: 0.4 })
  }
}

// ---------------------------------------------------------------- the puppet
export function makeThuyTinh(): ThuyTinhPuppet {
  const hide = new Hide(), group = new THREE.Group(), root = new THREE.Group()
  group.add(root)
  const joint = (parent: THREE.Object3D, p: V3 = [0, 0, 0]) => { const o = new THREE.Group(); o.position.set(...p); parent.add(o); return o }
  const part = (f: (g: Geo) => void, parent: THREE.Object3D) => { const g = new Geo(); g.at([0, 0, 0], f, [0, 0, 0], 1 / SMALL); hide.mesh(g, parent).scale.setScalar(SMALL) }

  const robes = ROBE.map((_, i) => { const j = joint(root); part(g => robe(g, i), j); return j })
  const head = joint(root, NECK), jaw = joint(head, [0, 0.9, 0]), top = joint(head, [0, 11.9, 0.2])
  part(g => { mask(g); moustache(g) }, head); part(beard, jaw); part(crown, top)
  const sides = [1, -1].map(s => {
    const eyeJ = joint(head, [s * EYE[0], EYE[1], 0]), browJ = joint(head, [0, 8.5, 4.2]), armJ = joint(root, [s * 20.5, 0, 2]), handJ = joint(armJ, WRIST(s))
    part(g => eye(g, s), eyeJ); part(g => brow(g, s), browJ); part(g => arm(g, s), armJ); part(g => hand(g, s), handJ)
    return { s, eyeJ, browJ, armJ, handJ }
  })

  let t = 0, clock = 0, anger = 0, sea = NaN, side = 1, last = 0
  return {
    group,
    update(dt, rise, rage, hurt, waterY) {
      t += dt
      clock += dt * (2.0 + rage * 2.6 + hurt * 5)
      anger = damp(anger, rage, 2.5, dt)
      sea = Number.isNaN(sea) ? waterY : damp(sea, waterY, 4, dt)
      if (hurt > last + 0.4) side = -side           // every heave throws him the other way
      last = hurt
      const blow = hurt * hurt * (3 - 2 * hurt), shake = blow * Math.sin(t * 38)
      // the higher the flood, the deeper he stands in it, so that his face stays in the picture
      root.position.set(blow * side * 1.2, sea - Math.max(0, sea - 3.5) * 0.42 - (1 - rise) * TALL - blow * 1.6, -blow * 3)

      // wave boards: neighbours slide opposite ways
      robes.forEach((r, i) => {
        const a = t * (0.55 + anger * 0.5) + i * 1.9, up = Math.max(0, 1 - rise) * i * 2.2
        r.position.set(Math.sin(a) * (0.55 + 0.25 * i) * (i % 2 ? 1 : -1) + shake * 0.25, Math.sin(a * 1.31 + 1) * 0.4 + anger * (1.2 - i * 0.15) + up, 0)
        r.rotation.z = Math.sin(a * 0.8) * 0.012
      })

      // head: broods when calm, thrust forward in anger, thrown back when the mountain heaves
      head.position.set(NECK[0], NECK[1] + 0.3 * Math.sin(t * 0.9) + anger * 0.6 - blow * 0.8, NECK[2] + anger * 2.4 - blow * 2)
      head.rotation.set(0.1 + 0.03 * Math.sin(t * 0.7) + anger * 0.1 - blow * 0.42, 0.09 * Math.sin(t * 0.33) + blow * side * 0.22, 0.025 * Math.sin(t * 0.47) - blow * side * 0.16)
      const roar = clamp(0.06 + 0.05 * Math.sin(t * 0.9) + smooth(0.35, 1, anger) * (0.75 + 0.12 * Math.sin(t * 7)) + blow * 0.5)
      jaw.position.y = 0.9 - roar * 2.5
      jaw.rotation.x = roar * 0.12
      top.rotation.set(-0.05 - blow * 0.1, 0, 0.02 * Math.sin(t * 0.6 + 1) + shake * 0.02)
      top.scale.set(1 + anger * 0.06, 1 + anger * 0.1 - blow * 0.12, 1)

      for (const { s, eyeJ, browJ, armJ, handJ } of sides) {
        eyeJ.scale.y = lerp(0.82 + 0.05 * Math.sin(t * 1.7), 1.25, anger) * (1 - 0.72 * blow)
        browJ.rotation.z = s * (-0.06 - anger * 0.1 + blow * 0.3)
        browJ.position.y = 8.5 - anger * 0.35 + blow * 0.8
        // arms: they rise late, sway like slow breakers, reach over in anger and are flung wide by a heave
        const late = smooth(0.35, 1, rise), a = t * 0.62 + (s > 0 ? 0 : 1.4), push = anger * (0.5 + 0.5 * Math.sin(t * 1.35 + s))
        armJ.position.set(s * (20.5 - anger * 1.6 + blow * 3.2), (late - 1) * 14 + Math.sin(a) * 0.7 + anger * 2.2 - blow * 2.5, 2 + anger * 3.5 - blow * 4)
        armJ.rotation.set(0.03 * Math.sin(a + 0.8) + anger * 0.1 + push * 0.07 - blow * 0.3, 0, s * (0.025 * Math.sin(a * 1.2) + anger * 0.05 - blow * 0.28))
        handJ.rotation.set(0.12 * Math.sin(a - 0.7) + 0.1 + push * 0.35 - blow * 0.9, s * -0.32, s * (0.08 * Math.sin(a * 0.9)))
      }
      hide.set(blow * 0.4, 0, clock)
    },
  }
}
