/**
 * The print blocks. Everything small that flies, burns or splashes is printed from one sheet of cut
 * shapes. A shape is carved as four plates packed in one texture:
 *   a = the body as a distance field (crisp at any size, can shrink, burn away, carry an outline)
 *   r = engraved key lines     g = second tone     b = hottest tone or highlight
 * Shapes are drawn in a -1..1 box, y up, and kept inside +-0.84 so that the field has room to fall off.
 * What moves forward points up (+y); birds fly to the right, as on the drum.
 */
import * as THREE from 'three'
import { Rng, TAU } from '../core/math.ts'
import { chimLac } from '../render/motif.ts'

export type G = CanvasRenderingContext2D
type Draw = (g: G) => void
export interface Cut { body: Draw; line?: Draw; tone?: Draw; hot?: Draw }

const CELL = 128
const SPREAD = 12
export const COLS = 8, ROWS = 7

// ---- carving tools
export const poly = (g: G, p: number[]) => {
  g.beginPath()
  for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1])
  g.closePath(); g.fill()
}
export const disc = (g: G, x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill() }
export const ring = (g: G, x: number, y: number, r: number, w: number) => { g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke() }
/** smooth stroke through points */
export const vein = (g: G, p: number[], w: number) => {
  g.lineWidth = w
  g.beginPath(); g.moveTo(p[0], p[1])
  for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2)
  g.lineTo(p[p.length - 2], p[p.length - 1])
  g.stroke()
}
export const without = (g: G, f: () => void) => { g.save(); g.globalCompositeOperation = 'destination-out'; f(); g.restore() }
export const spiral = (g: G, x: number, y: number, r: number, turns: number, a0: number, w: number) => {
  g.lineWidth = w; g.beginPath()
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, a = a0 + t * turns * TAU, q = r * (1 - t * 0.88)
    i ? g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q)
  }
  g.stroke()
}
export const star = (g: G, n: number, long: number, short: number, inner: number, rot = 0) => {
  const p: number[] = []
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * TAU + Math.PI / 2, r = i % 2 ? inner : i % 4 ? short : long
    p.push(Math.cos(a) * r, Math.sin(a) * r)
  }
  poly(g, p)
}
/** "Đao mác": the long curved flame blade of communal-house carving. Blunt root, full belly, needle tip. */
export const blade = (g: G, x: number, y: number, len: number, ang: number, bend: number, w: number, root = 0.4) => {
  const L: number[] = [], R: number[] = [], n = 22
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = ang + bend * Math.sin(t * 3.9 - 0.5)
    const belly = root + (1 - root) * Math.sin(Math.min(1, t / 0.36) * Math.PI / 2)
    const h = w * belly * Math.pow(1 - t, 0.9)
    L.push(x - Math.sin(a) * h, y + Math.cos(a) * h); R.unshift(x + Math.sin(a) * h, y - Math.cos(a) * h)
    x += Math.cos(a) * len / n; y += Math.sin(a) * len / n
  }
  poly(g, [...L, ...R])
  disc(g, (L[0] + R[R.length - 2]) / 2, (L[1] + R[R.length - 1]) / 2, w * root)
}
type Blade = [number, number, number, number, number, number]
/** a flame made of blades: the inner tones are the same blades, shorter and thinner */
const flame = (...b: Blade[]): Cut => {
  const at = (l: number, w: number) => (g: G) => b.forEach(([x, y, len, a, k, h]) => blade(g, x, y, len * l, a, k, h * w))
  return { body: at(1, 1), tone: at(0.72, 0.58), hot: at(0.42, 0.34) }
}
type Lump = [number, number, number]
/** cloud of cut paper: scalloped edge, shade along the lower right, one or two carved curls */
const cloud = (l: Lump[], curls: [number, number, number, number][]): Cut => ({
  body: g => l.forEach(q => disc(g, ...q)),
  tone: g => { l.forEach(q => disc(g, ...q)); without(g, () => l.forEach(([x, y, r]) => disc(g, x - 0.1, y + 0.13, r))) },
  line: g => curls.forEach(([x, y, r, a]) => spiral(g, x, y, r, 1.25, a, 0.05)),
})
/** faceted lump: outline, one lit facet, one bright facet; facet edges are engraved */
const stone = (out: number[], lit: number[], top: number[]): Cut => ({
  body: g => poly(g, out), tone: g => poly(g, lit), hot: g => poly(g, top),
  line: g => { for (const f of [lit, top]) { g.lineWidth = 0.045; g.beginPath(); for (let i = 0; i < f.length; i += 2) i ? g.lineTo(f[i], f[i + 1]) : g.moveTo(f[i], f[i + 1]); g.closePath(); g.stroke() } },
})
/** one half of a mirrored outline, closed through the axis */
const mirror = (p: number[]) => { const o = [...p]; for (let i = p.length - 2; i >= 0; i -= 2) o.push(-p[i], p[i + 1]); return o }
const hexa = (g: G, r: number, y = 0) => poly(g, Array.from({ length: 6 }, (_, i) => [Math.cos(i * TAU / 6) * r, y + Math.sin(i * TAU / 6) * r]).flat())
const bird = (g: G) => { g.save(); g.scale(1, -1); g.scale(1.68 / 220, 1.68 / 220); g.translate(-110, -55); chimLac(g); g.restore() }

const rng = new Rng(41)
const CUTS = {
  // ---- light and fire
  /** ringed dot, the smallest Đông Sơn ornament */
  cham: { body: g => disc(g, 0, 0, 0.8), tone: g => ring(g, 0, 0, 0.52, 0.16), hot: g => disc(g, 0, 0, 0.2) },
  /** sliver of gold leaf, split into a lit and a shaded half */
  manh: { body: g => poly(g, [0, 0.84, 0.2, 0.2, 0.09, -0.4, 0, -0.84, -0.09, -0.4, -0.2, 0.2]), tone: g => poly(g, [0, 0.84, 0, -0.84, -0.09, -0.4, -0.2, 0.2]), hot: g => poly(g, [0, 0.6, 0.06, 0.2, 0, -0.2, -0.06, 0.2]) },
  /** struck spark: long and short rays */
  sao: { body: g => star(g, 8, 0.84, 0.5, 0.2), tone: g => star(g, 8, 0.6, 0.34, 0.15), hot: g => star(g, 8, 0.36, 0.2, 0.1) },
  /** the 14-ray sun of the drum */
  mat: {
    body: g => star(g, 14, 0.84, 0.84, 0.3), tone: g => star(g, 14, 0.62, 0.62, 0.25), hot: g => disc(g, 0, 0, 0.24),
    line: g => { for (let i = 0; i < 14; i++) { const a = ((i + 0.5) / 14) * TAU + Math.PI / 2; g.lineWidth = 0.03; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3); g.stroke() } },
  },
  luaA: flame([0, -0.66, 1.5, 1.57, 0.55, 0.4], [-0.2, -0.6, 0.95, 2.05, -0.6, 0.22], [0.22, -0.62, 0.85, 1.05, 0.7, 0.2]),
  luaB: flame([-0.16, -0.66, 1.4, 1.75, -0.6, 0.32], [0.2, -0.66, 1.12, 1.35, 0.65, 0.3], [0.02, -0.5, 0.6, 1.5, 0.4, 0.2]),
  luaC: flame([0, -0.64, 1.15, 1.6, 0.5, 0.36], [-0.3, -0.64, 0.95, 2.0, -0.5, 0.24], [0.32, -0.64, 0.9, 1.15, 0.6, 0.24], [-0.52, -0.6, 0.6, 2.4, -0.6, 0.15], [0.54, -0.6, 0.6, 0.8, 0.6, 0.15]),
  /** ember: a flake with one hot corner */
  tan: { body: g => poly(g, [-0.1, 0.8, 0.62, 0.32, 0.42, -0.55, -0.3, -0.78, -0.72, -0.05]), tone: g => poly(g, [-0.1, 0.8, 0.62, 0.32, 0.1, 0, -0.5, 0.25]), hot: g => poly(g, [-0.05, 0.6, 0.4, 0.3, 0.05, 0.1]) },
  // ---- smoke, dust, stone, wood
  khoiA: cloud([[-0.36, -0.18, 0.4], [0.02, 0.24, 0.46], [0.4, -0.06, 0.38], [0.04, -0.36, 0.4]], [[0.04, 0.14, 0.32, 3.4], [-0.38, -0.2, 0.22, 0.4]]),
  khoiB: cloud([[-0.32, 0.12, 0.42], [0.3, 0.2, 0.44], [0.02, -0.32, 0.44]], [[0.28, 0.16, 0.3, 0.6], [-0.3, 0.08, 0.24, 2.6]]),
  khoiC: cloud([[0, 0.04, 0.6], [-0.44, -0.2, 0.3], [0.42, -0.24, 0.34], [0.36, 0.32, 0.28]], [[0, 0.02, 0.42, 2.2]]),
  bui: cloud([[-0.56, -0.3, 0.24], [-0.24, -0.12, 0.34], [0.16, -0.04, 0.38], [0.54, -0.28, 0.27], [0, -0.38, 0.3]], [[0.14, -0.06, 0.24, 3.0], [-0.3, -0.18, 0.18, 0.4]]),
  daA: stone([-0.62, -0.5, 0.2, -0.74, 0.78, -0.2, 0.56, 0.5, -0.1, 0.8, -0.74, 0.24], [-0.74, 0.24, -0.1, 0.8, 0.56, 0.5, 0.1, 0.12, -0.36, -0.06], [-0.1, 0.8, 0.56, 0.5, 0.1, 0.12]),
  daB: stone([-0.8, -0.2, -0.3, -0.62, 0.5, -0.5, 0.8, 0.1, 0.24, 0.56, -0.5, 0.42], [-0.8, -0.2, -0.5, 0.42, 0.24, 0.56, 0.02, 0.06], [-0.5, 0.42, 0.24, 0.56, 0.02, 0.06, -0.4, 0.12]),
  /** splinter of bamboo or timber */
  dam: { body: g => poly(g, [-0.08, 0.84, 0.16, 0.5, 0.2, -0.62, 0.05, -0.84, -0.03, -0.6, -0.14, -0.74, -0.2, 0.42]), tone: g => poly(g, [-0.08, 0.84, 0.02, 0.6, 0, -0.62, -0.14, -0.74, -0.2, 0.42]), line: g => { vein(g, [0.02, 0.6, 0.04, 0, 0.02, -0.6], 0.05); vein(g, [-0.18, 0.1, 0.18, 0.12], 0.05) } },
  /** broken plank with nail holes */
  van: { body: g => poly(g, [-0.3, 0.72, 0.02, 0.84, 0.32, 0.66, 0.3, -0.7, 0.1, -0.84, -0.04, -0.66, -0.3, -0.8]), tone: g => poly(g, [-0.3, 0.72, -0.08, 0.8, -0.06, -0.66, -0.3, -0.8]), line: g => { vein(g, [0.08, 0.7, 0.05, 0, 0.1, -0.7], 0.05); disc(g, -0.17, 0.5, 0.05); disc(g, 0.19, -0.4, 0.05) } },
  // ---- shell and water
  voA: { body: g => poly(g, [-0.7, -0.3, -0.2, -0.74, 0.6, -0.5, 0.78, 0.2, 0.16, 0.76, -0.56, 0.5]), tone: g => poly(g, [-0.7, -0.3, -0.2, -0.74, 0.6, -0.5, 0.1, -0.24]), line: g => { vein(g, [-0.56, 0.5, -0.02, 0.06, 0.6, -0.5], 0.06); vein(g, [-0.02, 0.06, 0.4, 0.3, 0.78, 0.2], 0.05); vein(g, [-0.02, 0.06, -0.3, -0.3, -0.2, -0.74], 0.05) } },
  voB: { body: g => poly(g, [-0.76, 0.1, -0.24, -0.6, 0.7, -0.4, 0.5, 0.5, -0.3, 0.7]), tone: g => poly(g, [-0.24, -0.6, 0.7, -0.4, 0.5, 0.5, 0.14, -0.1]), line: g => { vein(g, [-0.76, 0.1, 0.14, -0.1, 0.5, 0.5], 0.06); vein(g, [0.14, -0.1, 0.2, -0.3, 0.7, -0.4], 0.05) } },
  /** drop: round head leading, tail curling behind */
  giot: { body: g => { disc(g, 0, 0.4, 0.42); poly(g, [-0.41, 0.34, -0.2, -0.24, 0.06, -0.62, 0.24, -0.82, 0.22, -0.4, 0.4, 0.3]) }, tone: g => { disc(g, 0, 0.4, 0.42); without(g, () => disc(g, 0.14, 0.52, 0.42)) }, hot: g => disc(g, 0.13, 0.54, 0.1) },
  /** crown of a splash */
  toe: (() => {
    const b: Blade[] = [[0, -0.7, 1.3, 1.6, 0.3, 0.17], [-0.2, -0.7, 1.12, 2.0, -0.42, 0.16], [0.22, -0.7, 1.14, 1.16, 0.42, 0.16], [-0.38, -0.7, 0.86, 2.4, -0.55, 0.14], [0.4, -0.7, 0.86, 0.74, 0.55, 0.14]]
    const all = (l: number, w: number) => (g: G) => b.forEach(([x, y, n, a, k, h]) => blade(g, x, y, n * l, a, k, h * w, 0.75))
    return { body: g => { all(1, 1)(g); disc(g, -0.5, 0.42, 0.07); disc(g, 0.52, 0.34, 0.08); disc(g, 0.2, 0.68, 0.07) }, tone: all(0.6, 0.5), hot: g => b.forEach(([x, , n, a]) => disc(g, x + Math.cos(a) * n * 0.56, -0.7 + Math.sin(a) * n * 0.56, 0.05)) }
  })(),
  bot: { body: g => ([[-0.4, -0.1, 0.32], [0, 0.14, 0.4], [0.42, -0.02, 0.32], [0.08, -0.3, 0.32], [-0.66, 0.16, 0.12], [0.62, 0.42, 0.1]] as Lump[]).forEach(q => disc(g, ...q)), line: g => { ring(g, 0.02, 0.12, 0.2, 0.05); ring(g, 0.4, -0.04, 0.14, 0.05); ring(g, -0.4, -0.1, 0.15, 0.05) }, tone: g => { disc(g, 0.02, 0.12, 0.07); disc(g, -0.4, -0.1, 0.05) } },
  /** three carved wave strokes, the cut used for all water in this world */
  song: { body: g => { for (const [y, s] of [[0.34, 0.12], [0, 0], [-0.34, 0.12]]) vein(g, [-0.8 + s, y, -0.5, y + 0.2, -0.1, y - 0.16, 0.3, y + 0.16, 0.8 - s, y - 0.04], 0.13) } },
  /** running scroll of the Đông Sơn bands */
  vanS: { body: g => { spiral(g, 0.34, 0.12, 0.42, 1.2, 3.5, 0.15); spiral(g, -0.34, -0.12, 0.42, 1.2, 0.36, 0.15) } },
  bong: { body: g => disc(g, 0, 0, 0.78), tone: g => { disc(g, 0, 0, 0.62) }, hot: g => { disc(g, -0.24, 0.26, 0.15); disc(g, 0.22, -0.3, 0.07) } },
  // ---- living things
  canh: { body: g => { g.beginPath(); g.moveTo(0, -0.82); g.bezierCurveTo(-0.74, -0.3, -0.7, 0.56, -0.18, 0.78); g.lineTo(0, 0.56); g.lineTo(0.18, 0.78); g.bezierCurveTo(0.7, 0.56, 0.74, -0.3, 0, -0.82); g.fill() }, tone: g => { g.beginPath(); g.moveTo(0, -0.82); g.bezierCurveTo(-0.4, -0.4, -0.3, 0, 0, 0.12); g.bezierCurveTo(0.3, 0, 0.4, -0.4, 0, -0.82); g.fill() }, line: g => vein(g, [0, -0.7, 0.02, -0.2, 0, 0.4], 0.04) },
  la: { body: g => { g.beginPath(); g.moveTo(0, -0.84); g.bezierCurveTo(-0.36, -0.3, -0.24, 0.3, 0.06, 0.84); g.bezierCurveTo(0.34, 0.3, 0.3, -0.3, 0, -0.84); g.fill() }, tone: g => { g.beginPath(); g.moveTo(0, -0.84); g.bezierCurveTo(0.3, -0.3, 0.34, 0.3, 0.06, 0.84); g.bezierCurveTo(0.08, 0.2, 0.04, -0.3, 0, -0.84); g.fill() }, line: g => vein(g, [0, -0.84, 0.05, 0, 0.06, 0.7], 0.045) },
  /** ear of rice, bowed by its own weight */
  lua: (() => {
    const ears = (r: number) => (g: G) => { for (let i = 0; i < 9; i++) { const t = i / 8, x = -0.3 + 0.95 * t * t, y = 0.62 - 0.1 * t - 0.75 * t * t * t; for (const s of [-1, 1]) { g.save(); g.translate(x + s * 0.09, y + s * 0.1); g.rotate(-0.4 - t * 1.4); g.scale(1, 0.55); disc(g, 0, 0, r); g.restore() } } }
    return { body: g => { ears(0.17)(g); vein(g, [-0.24, -0.84, -0.36, 0, -0.34, 0.5, 0, 0.66, 0.6, -0.1], 0.09); poly(g, [-0.3, -0.4, -0.8, 0.2, -0.38, -0.12]) }, tone: ears(0.1), line: g => vein(g, [-0.24, -0.84, -0.36, 0, -0.34, 0.5], 0.03) }
  })(),
  lac: { body: g => bird(g) },
  /** egret seen from above: white bow of wings, legs trailing */
  co: { body: g => { g.beginPath(); g.moveTo(0.26, 0.02); g.bezierCurveTo(0.1, 0.4, -0.2, 0.62, -0.34, 0.84); g.bezierCurveTo(-0.38, 0.5, -0.3, 0.24, -0.24, 0.08); g.lineTo(-0.78, 0.05); g.lineTo(-0.78, -0.05); g.lineTo(-0.24, -0.08); g.bezierCurveTo(-0.3, -0.24, -0.38, -0.5, -0.34, -0.84); g.bezierCurveTo(-0.2, -0.62, 0.1, -0.4, 0.26, -0.02); g.lineTo(0.5, -0.07); g.lineTo(0.84, 0); g.lineTo(0.5, 0.07); g.fill() }, tone: g => { poly(g, [-0.34, 0.84, -0.2, 0.6, -0.28, 0.34]); poly(g, [-0.34, -0.84, -0.2, -0.6, -0.28, -0.34]) }, hot: g => { poly(g, [0.56, 0.05, 0.84, 0, 0.56, -0.05]); poly(g, [-0.78, 0.05, -0.4, 0.04, -0.4, -0.04, -0.78, -0.05]) } },
  chuon: { body: g => { poly(g, [0.8, 0.05, 0.62, 0.12, 0.4, 0.09, 0.2, 0.05, -0.8, 0.035, -0.8, -0.035, 0.2, -0.05, 0.4, -0.09, 0.62, -0.12, 0.8, -0.05]); for (const s of [-1, 1]) { g.save(); g.scale(1, s); g.beginPath(); g.moveTo(0.42, 0.06); g.bezierCurveTo(0.5, 0.4, 0.42, 0.74, 0.28, 0.8); g.bezierCurveTo(0.16, 0.6, 0.26, 0.3, 0.34, 0.06); g.fill(); g.beginPath(); g.moveTo(0.28, 0.05); g.bezierCurveTo(0.16, 0.36, 0, 0.62, -0.14, 0.66); g.bezierCurveTo(-0.18, 0.44, 0.06, 0.2, 0.2, 0.05); g.fill(); g.restore() } }, tone: g => { for (const s of [-1, 1]) { g.save(); g.scale(1, s); g.beginPath(); g.moveTo(0.4, 0.16); g.bezierCurveTo(0.46, 0.4, 0.4, 0.66, 0.29, 0.72); g.bezierCurveTo(0.22, 0.56, 0.3, 0.3, 0.36, 0.16); g.fill(); g.beginPath(); g.moveTo(0.24, 0.14); g.bezierCurveTo(0.14, 0.36, 0, 0.54, -0.1, 0.58); g.bezierCurveTo(-0.1, 0.44, 0.08, 0.26, 0.2, 0.14); g.fill(); g.restore() } } },
  /** crown feather */
  long: { body: g => { g.beginPath(); g.moveTo(0, -0.84); g.bezierCurveTo(-0.3, -0.2, -0.26, 0.4, 0.1, 0.84); g.bezierCurveTo(0.34, 0.4, 0.26, -0.2, 0, -0.84); g.fill() }, tone: g => { for (let i = 0; i < 5; i++) { const y = -0.3 + i * 0.22; poly(g, [0.02, y, 0.24, y + 0.2, 0.26, y + 0.1]) } }, line: g => vein(g, [0, -0.84, 0.03, 0, 0.1, 0.7], 0.05) },
  tre: { body: g => { for (const [x, y, h] of [[-0.3, 0.06, 0.72], [0.3, -0.04, 0.72], [0, 0.1, 0.74]]) { g.beginPath(); g.rect(x - 0.17, y - h, 0.34, h * 2); g.fill() } }, tone: g => { for (const [x, y, h] of [[-0.3, 0.06, 0.72], [0.3, -0.04, 0.72], [0, 0.1, 0.74]]) { g.beginPath(); g.rect(x - 0.17, y - h, 0.13, h * 2); g.fill() } }, line: g => { for (const [x, y] of [[-0.3, 0.3], [-0.3, -0.3], [0.3, 0.2], [0.3, -0.4], [0, 0.46], [0, -0.16]]) { g.lineWidth = 0.06; g.beginPath(); g.moveTo(x - 0.17, y); g.lineTo(x + 0.17, y); g.stroke() } g.lineWidth = 0.05; for (const x of [-0.15, 0.15]) { g.beginPath(); g.moveTo(x, -0.8); g.lineTo(x, 0.8); g.stroke() } g.lineWidth = 0.1; g.beginPath(); g.moveTo(-0.48, -0.02); g.lineTo(0.48, 0.02); g.stroke() } },
  // ---- metal and weapons
  /** boot-shaped bronze axe of Đông Sơn */
  dong: { body: g => { g.beginPath(); g.moveTo(-0.2, 0.8); g.lineTo(0.18, 0.8); g.lineTo(0.16, 0.18); g.bezierCurveTo(0.4, 0.06, 0.66, 0.1, 0.82, 0.26); g.bezierCurveTo(0.8, -0.3, 0.4, -0.76, -0.1, -0.78); g.bezierCurveTo(-0.46, -0.76, -0.66, -0.5, -0.62, -0.24); g.bezierCurveTo(-0.44, -0.2, -0.26, -0.02, -0.22, 0.18); g.fill() }, tone: g => { g.beginPath(); g.moveTo(0.82, 0.26); g.bezierCurveTo(0.8, -0.3, 0.4, -0.76, -0.1, -0.78); g.bezierCurveTo(-0.46, -0.76, -0.66, -0.5, -0.62, -0.24); g.bezierCurveTo(-0.4, -0.6, 0.4, -0.5, 0.82, 0.26); g.fill() }, line: g => { ring(g, 0, -0.14, 0.14, 0.05); disc(g, 0, -0.14, 0.04); for (const y of [0.62, 0.5]) { g.lineWidth = 0.045; g.beginPath(); g.moveTo(-0.2, y); g.lineTo(0.18, y); g.stroke() } } },
  /** crossbow bolt with the three-edged Cổ Loa head */
  ten: { body: g => { poly(g, [0, 0.84, 0.15, 0.42, 0.045, 0.46, 0.045, -0.5, 0.17, -0.62, 0.17, -0.84, 0, -0.7, -0.17, -0.84, -0.17, -0.62, -0.045, -0.5, -0.045, 0.46, -0.15, 0.42]) }, tone: g => poly(g, [0, 0.84, 0, 0.44, -0.15, 0.42]), hot: g => poly(g, [0, 0.84, 0.15, 0.42, 0, 0.5]) },
  /** leaf-bladed bronze spear with a tassel */
  giao: { body: g => { poly(g, mirror([0, 0.84, 0.1, 0.62, 0.13, 0.4, 0.06, 0.16, 0.035, 0.1, 0.035, -0.84])); poly(g, [-0.035, 0.12, 0.035, 0.12, 0.16, -0.14, 0.05, -0.06, 0, -0.2, -0.05, -0.06, -0.16, -0.14]) }, tone: g => poly(g, [0, 0.84, -0.1, 0.62, -0.13, 0.4, -0.06, 0.16, 0, 0.12]), hot: g => poly(g, mirror([0, 0.76, 0.03, 0.42, 0, 0.18])) },
  /** curved cut of a blade or a claw */
  chem: { body: g => { g.beginPath(); g.moveTo(-0.78, -0.5); g.bezierCurveTo(-0.5, 0.5, 0.36, 0.86, 0.84, 0.5); g.bezierCurveTo(0.3, 0.5, -0.3, 0.2, -0.78, -0.5); g.fill() }, tone: g => { g.beginPath(); g.moveTo(-0.6, -0.16); g.bezierCurveTo(-0.3, 0.44, 0.3, 0.66, 0.7, 0.52); g.bezierCurveTo(0.24, 0.5, -0.24, 0.26, -0.6, -0.16); g.fill() } },
  /** three driven stakes, Bạch Đằng */
  coc: { body: g => { poly(g, [-0.13, -0.82, -0.15, 0.4, 0.02, 0.84, 0.15, 0.36, 0.13, -0.82]); poly(g, [-0.42, -0.82, -0.62, 0.06, -0.58, 0.46, -0.36, 0.1, -0.18, -0.82]); poly(g, [0.42, -0.82, 0.6, 0.1, 0.62, 0.52, 0.36, 0.14, 0.18, -0.82]) }, tone: g => { poly(g, [-0.15, 0.4, 0.02, 0.84, 0.01, -0.82, -0.13, -0.82]); poly(g, [-0.42, -0.82, -0.62, 0.06, -0.58, 0.46, -0.3, -0.82]); poly(g, [0.3, -0.82, 0.48, 0.14, 0.62, 0.52, 0.36, 0.14, 0.18, -0.82]) }, hot: g => { poly(g, [-0.15, 0.4, 0.02, 0.84, 0.15, 0.36, 0, 0.44]); poly(g, [-0.62, 0.06, -0.58, 0.46, -0.36, 0.1]); poly(g, [0.6, 0.1, 0.62, 0.52, 0.36, 0.14]) } },
  /** drowned soul: a head with hollow eyes and a trailing tail */
  hon: { body: g => { disc(g, 0, 0.42, 0.36); poly(g, [-0.36, 0.42, -0.3, -0.06, -0.1, -0.36, -0.2, -0.66, 0.06, -0.84, 0.04, -0.5, 0.26, -0.2, 0.36, 0.42]) }, tone: g => { disc(g, 0, 0.42, 0.36); without(g, () => disc(g, 0.1, 0.5, 0.36)) }, line: g => { for (const s of [-1, 1]) { g.save(); g.translate(s * 0.14, 0.42); g.scale(0.7, 1); disc(g, 0, 0, 0.1); g.restore() } vein(g, [-0.16, 0.0, -0.06, -0.3, -0.02, -0.56], 0.05); vein(g, [0.14, 0, 0.08, -0.2, 0.06, -0.4], 0.05) } },
  /** root claw */
  re: { body: g => { blade(g, 0, -0.76, 1.6, 1.4, 0.7, 0.2, 0.9); blade(g, 0.02, -0.3, 0.7, 0.7, 0.8, 0.09, 0.9); blade(g, -0.04, -0.5, 0.7, 2.4, -0.8, 0.09, 0.9) }, tone: g => blade(g, -0.05, -0.74, 1.3, 1.42, 0.7, 0.08, 0.9), line: g => { for (let i = 0; i < 4; i++) { g.lineWidth = 0.04; g.beginPath(); g.moveTo(-0.16, -0.6 + i * 0.22); g.quadraticCurveTo(0.02, -0.66 + i * 0.22, 0.18, -0.56 + i * 0.22); g.stroke() } } },
  /** fox fire: a flame whose tip curls like a brush tail, one dark eye */
  cao: { body: g => { disc(g, 0, -0.34, 0.44); blade(g, 0.02, -0.4, 1.35, 1.75, 0.75, 0.42, 0.9); spiral(g, 0.12, 0.52, 0.24, 0.9, 2.6, 0.13) }, tone: g => { disc(g, 0, -0.36, 0.3); blade(g, 0.02, -0.4, 0.95, 1.72, 0.7, 0.26, 0.9) }, hot: g => { disc(g, 0, -0.38, 0.17); blade(g, 0, -0.38, 0.5, 1.7, 0.6, 0.14, 0.9) } },
  // ---- odds and ends
  /** fish or serpent scale */
  vay: { body: g => { g.beginPath(); g.moveTo(-0.7, 0.5); g.bezierCurveTo(-0.7, -0.4, -0.3, -0.76, 0, -0.82); g.bezierCurveTo(0.3, -0.76, 0.7, -0.4, 0.7, 0.5); g.quadraticCurveTo(0, 0.86, -0.7, 0.5); g.fill() }, tone: g => { g.beginPath(); g.moveTo(-0.44, 0.44); g.bezierCurveTo(-0.44, -0.1, -0.2, -0.42, 0, -0.48); g.bezierCurveTo(0.2, -0.42, 0.44, -0.1, 0.44, 0.44); g.quadraticCurveTo(0, 0.6, -0.44, 0.44); g.fill() }, line: g => { for (const x of [-0.2, 0, 0.2]) vein(g, [x, 0.4, x * 0.8, 0, x * 0.4, -0.34], 0.045) } },
  /** wisp of thatch */
  rom: { body: g => { for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.13, k = rng.range(-0.12, 0.12); vein(g, [x * 0.5, -0.78 + Math.abs(x) * 0.3, x, 0, x * 1.7 + k, 0.8 - Math.abs(x) * 0.6], 0.12) } }, line: g => { g.lineWidth = 0.08; g.beginPath(); g.moveTo(-0.24, -0.4); g.lineTo(0.24, -0.36); g.stroke() }, tone: g => { for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.26; vein(g, [x * 0.5, -0.7, x, 0, x * 1.7, 0.6], 0.05) } } },
  /** double chevron, "one step up" */
  mui: { body: g => { for (const y of [0.1, -0.56]) poly(g, [0, y + 0.72, 0.78, y + 0.04, 0.78, y - 0.24, 0, y + 0.4, -0.78, y - 0.24, -0.78, y + 0.04]) }, tone: g => { for (const y of [0.1, -0.56]) poly(g, [0, y + 0.72, 0, y + 0.4, -0.78, y - 0.24, -0.78, y + 0.04]) } },
  /** burst chain link */
  mat2: { body: g => { g.lineWidth = 0.26; g.beginPath(); g.ellipse(0, 0, 0.42, 0.68, 0, 0.9, TAU - 0.1); g.stroke() }, tone: g => { g.lineWidth = 0.08; g.beginPath(); g.ellipse(-0.05, 0.04, 0.42, 0.68, 0, 1.5, 4.4); g.stroke() } },
  /** one plate of the golden turtle's shell */
  mai: { body: g => hexa(g, 0.82), tone: g => { hexa(g, 0.62); without(g, () => hexa(g, 0.48)); }, hot: g => { hexa(g, 0.34); without(g, () => hexa(g, 0.2)) }, line: g => { for (let i = 0; i < 6; i++) { const a = i * TAU / 6; g.lineWidth = 0.04; g.beginPath(); g.moveTo(Math.cos(a) * 0.34, Math.sin(a) * 0.34); g.lineTo(Math.cos(a) * 0.8, Math.sin(a) * 0.8); g.stroke() } } },
  /** hoof print of the iron horse */
  mong: { body: g => { g.lineWidth = 0.3; g.beginPath(); g.ellipse(0, 0, 0.5, 0.62, 0, -0.9, Math.PI + 0.9); g.stroke() }, tone: g => { g.lineWidth = 0.12; g.beginPath(); g.ellipse(0, 0, 0.5, 0.62, 0, -0.8, Math.PI + 0.8); g.stroke() }, line: g => { for (let i = 0; i < 6; i++) { const a = -0.6 + i * (Math.PI + 1.2) / 5; disc(g, Math.cos(a) * 0.5, Math.sin(a) * 0.62, 0.045) } } },
  /** two eyes under the water */
  mats: { body: g => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.12, -0.06); g.quadraticCurveTo(s * 0.44, 0.44, s * 0.82, 0.24); g.quadraticCurveTo(s * 0.62, -0.3, s * 0.12, -0.06); g.fill() } }, hot: g => { for (const s of [-1, 1]) disc(g, s * 0.46, 0.06, 0.11) }, tone: g => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.24, 0); g.quadraticCurveTo(s * 0.46, 0.3, s * 0.7, 0.2); g.quadraticCurveTo(s * 0.56, -0.16, s * 0.24, 0); g.fill() } } },
  /** long four-point glint */
  tia: { body: g => poly(g, [0, 0.84, 0.07, 0.07, 0.84, 0, 0.07, -0.07, 0, -0.84, -0.07, -0.07, -0.84, 0, -0.07, 0.07]), tone: g => { poly(g, [0, 0.6, 0.05, 0.05, 0.6, 0, 0.05, -0.05, 0, -0.6, -0.05, -0.05, -0.6, 0, -0.05, 0.05]) }, hot: g => disc(g, 0, 0, 0.13) },
  // ---- mountain, sea and feast
  /** slab split from a cliff, its layers showing */
  phien: {
    body: g => poly(g, [-0.5, -0.66, 0.26, -0.82, 0.64, -0.5, 0.6, 0.36, 0.2, 0.8, -0.46, 0.6, -0.64, 0.12]),
    tone: g => poly(g, [0.26, -0.82, 0.64, -0.5, 0.6, 0.36, 0.22, 0.26]), hot: g => poly(g, [-0.46, 0.6, 0.2, 0.8, 0.6, 0.36, 0.22, 0.26, -0.5, 0.34]),
    line: g => { for (const y of [0.06, -0.2, -0.46]) vein(g, [-0.62 + (0.1 - y) * 0.16, y + 0.12, -0.2, y + 0.04, 0.24, y - 0.06, 0.62, y + 0.14], 0.045); vein(g, [-0.5, 0.34, 0.22, 0.26, 0.6, 0.36], 0.05); vein(g, [0.22, 0.26, 0.26, -0.82], 0.05) },
  },
  /** đá cầu, the feathered shuttlecock everyone kicks about in the yard: the tutorial's marker */
  cau: (() => {
    const plume = (g: G, a: number, len: number, w: number, from = 0) => {
      g.save(); g.translate(0, -0.46); g.rotate(-a)
      g.beginPath(); g.moveTo(0, from); g.bezierCurveTo(-w * 0.7, 0.3 * len, -w * 1.25, 0.72 * len, -w * 0.45, len); g.lineTo(w * 0.1, len * 0.93); g.lineTo(w * 0.55, len); g.bezierCurveTo(w * 1.2, 0.7 * len, w * 0.7, 0.3 * len, 0, from); g.fill()
      g.restore()
    }
    const fan: [number, number, number][] = [[-0.62, 1.12, 0.2], [0.62, 1.12, 0.2], [-0.31, 1.24, 0.21], [0.31, 1.24, 0.21], [0, 1.3, 0.22]]
    const puck = (g: G, k: number) => { for (const [y, w] of [[-0.46, 0.24], [-0.58, 0.34], [-0.7, 0.28]]) { g.beginPath(); g.ellipse(0, y, w * k, 0.1 * k, 0, 0, TAU); g.fill() } }
    return {
      body: g => { fan.forEach(q => plume(g, ...q)); puck(g, 1) },
      tone: g => { for (const [a, l, w] of [fan[2], fan[3]]) plume(g, a, l, w); without(g, () => plume(g, 0, 1.36, 0.25)); g.beginPath(); g.ellipse(0, -0.58, 0.34, 0.1, 0, 0, TAU); g.fill() },
      hot: g => { plume(g, 0, 1.3, 0.22); without(g, () => puck(g, 1.02)) },
      line: g => { for (const [a, l] of fan) { g.save(); g.translate(0, -0.46); g.rotate(-a); vein(g, [0, 0.16, 0, l * 0.84], 0.035); for (const y of [0.56, 0.74, 0.92]) { vein(g, [0, l * y - 0.1, -0.12, l * y], 0.03); vein(g, [0, l * y - 0.1, 0.12, l * y], 0.03) } g.restore() } vein(g, [-0.34, -0.52, 0, -0.48, 0.34, -0.52], 0.04); vein(g, [-0.33, -0.65, 0, -0.69, 0.33, -0.65], 0.04) },
    }
  })(),
  /** paper lantern let go into the sky */
  den: {
    body: g => { g.beginPath(); g.moveTo(-0.36, -0.66); g.bezierCurveTo(-0.62, -0.1, -0.68, 0.56, -0.3, 0.76); g.quadraticCurveTo(0, 0.88, 0.3, 0.76); g.bezierCurveTo(0.68, 0.56, 0.62, -0.1, 0.36, -0.66); g.quadraticCurveTo(0, -0.78, -0.36, -0.66); g.fill() },
    tone: g => { g.beginPath(); g.moveTo(-0.3, -0.62); g.bezierCurveTo(-0.5, -0.16, -0.42, 0.24, 0, 0.36); g.bezierCurveTo(0.42, 0.24, 0.5, -0.16, 0.3, -0.62); g.fill() },
    hot: g => { g.beginPath(); g.moveTo(-0.17, -0.62); g.bezierCurveTo(-0.24, -0.3, -0.06, -0.2, 0, 0.02); g.bezierCurveTo(0.06, -0.2, 0.24, -0.3, 0.17, -0.62); g.fill() },
    line: g => { vein(g, [-0.38, -0.6, 0, -0.7, 0.38, -0.6], 0.06); vein(g, [-0.16, -0.66, -0.3, 0.1, -0.13, 0.76], 0.03); vein(g, [0.16, -0.66, 0.3, 0.1, 0.13, 0.76], 0.03) },
  },
  /** cloud of the Lý carvers: a knot of curls with long tails left on the wind */
  may: {
    body: g => { for (const [x, y, r] of [[-0.16, 0.06, 0.2], [0.1, 0.12, 0.24], [0.3, -0.02, 0.17], [0.02, -0.08, 0.2]]) disc(g, x, y, r); blade(g, -0.1, -0.1, 0.74, 3.24, -0.18, 0.1, 0.9); blade(g, 0.24, -0.12, 0.58, -0.1, 0.16, 0.09, 0.9); blade(g, 0.3, 0.06, 0.5, 0.06, 0.2, 0.06, 0.9); blade(g, -0.2, 0.1, 0.52, 3.0, 0.2, 0.05, 0.9) },
    tone: g => { blade(g, -0.1, -0.14, 0.6, 3.24, -0.18, 0.045, 0.9); blade(g, 0.24, -0.15, 0.46, -0.1, 0.16, 0.04, 0.9) },
    line: g => { spiral(g, 0.1, 0.12, 0.17, 1.3, 2.8, 0.04); spiral(g, -0.17, 0.05, 0.13, 1.1, 0.6, 0.035); spiral(g, 0.31, -0.02, 0.1, 1, 3.6, 0.035) },
  },
  /** forked lightning, cut with a chisel */
  chop: {
    body: g => { poly(g, [0.16, 0.84, 0.34, 0.84, 0.06, 0.4, 0.26, 0.34, -0.06, -0.12, 0.12, -0.18, -0.2, -0.84, -0.12, -0.3, -0.28, -0.24, -0.06, 0.2, -0.24, 0.27]); poly(g, [-0.02, 0.06, -0.5, -0.12, -0.4, -0.2, -0.72, -0.56, -0.3, -0.22, -0.4, -0.1]) },
    tone: g => poly(g, [0.2, 0.8, 0.26, 0.8, -0.02, 0.36, 0.14, 0.3, -0.12, -0.14, 0.02, -0.2, -0.16, -0.6, -0.08, -0.26, -0.2, -0.2, 0.02, 0.24, -0.12, 0.3]),
    hot: g => poly(g, [0.22, 0.78, 0.25, 0.78, -0.05, 0.34, 0.08, 0.28, -0.14, -0.16, -0.03, -0.22, -0.15, -0.5, -0.1, -0.23, -0.17, -0.18, 0.05, 0.26, -0.08, 0.32]),
  },
  /** tongue of a wave leaning over, combed along its back */
  ngon: {
    body: g => { g.beginPath(); g.moveTo(-0.84, -0.8); g.bezierCurveTo(-0.5, -0.5, -0.5, 0.5, 0.1, 0.78); g.bezierCurveTo(0.5, 0.92, 0.84, 0.66, 0.78, 0.24); g.bezierCurveTo(0.66, 0.5, 0.44, 0.52, 0.3, 0.4); g.bezierCurveTo(0.02, 0.1, 0.1, -0.5, 0.7, -0.8); g.fill() },
    tone: g => { g.beginPath(); g.moveTo(-0.3, -0.8); g.bezierCurveTo(-0.16, -0.4, -0.2, 0.3, 0.2, 0.58); g.bezierCurveTo(0.4, 0.7, 0.62, 0.6, 0.76, 0.34); g.bezierCurveTo(0.64, 0.5, 0.44, 0.52, 0.3, 0.4); g.bezierCurveTo(0.02, 0.1, 0.1, -0.5, 0.7, -0.8); g.fill() },
    hot: g => { for (const [x, y, r] of [[0.1, 0.68, 0.06], [0.3, 0.75, 0.07], [0.52, 0.72, 0.065], [0.69, 0.56, 0.06], [-0.1, 0.52, 0.05]]) disc(g, x, y, r) },
    line: g => { vein(g, [-0.6, -0.78, -0.36, -0.36, -0.34, 0.1, -0.02, 0.46], 0.05); vein(g, [-0.4, -0.78, -0.22, -0.4, -0.22, 0.06, 0.08, 0.4], 0.045); vein(g, [-0.12, -0.78, -0.04, -0.46, -0.06, -0.1], 0.04); vein(g, [0.16, -0.78, 0.08, -0.5], 0.04) },
  },
  /** what a raindrop leaves on still water */
  vongNuoc: { body: g => { for (const [r, w, gaps] of [[0.74, 0.09, 3], [0.42, 0.08, 2]]) for (let i = 0; i < gaps; i++) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, (i / gaps) * TAU + r, ((i + 0.74) / gaps) * TAU + r); g.stroke() } } },
  /** open lotus */
  hoaSen: (() => {
    const petal = (g: G, a: number, l: number, w: number, y = -0.5) => { g.save(); g.translate(0, y); g.rotate(-a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-w, l * 0.3, -w * 0.8, l * 0.72, 0, l); g.bezierCurveTo(w * 0.8, l * 0.72, w, l * 0.3, 0, 0); g.fill(); g.restore() }
    const back: [number, number, number][] = [[-1.28, 0.86, 0.24], [1.28, 0.86, 0.24], [-0.84, 1.06, 0.3], [0.84, 1.06, 0.3]], mid: [number, number, number][] = [[-0.42, 1.16, 0.32], [0.42, 1.16, 0.32]]
    return {
      body: g => { for (const q of [...back, ...mid]) petal(g, ...q); petal(g, 0, 1.24, 0.34) },
      tone: g => { for (const q of mid) petal(g, ...q); without(g, () => petal(g, 0, 1.28, 0.38)) }, hot: g => petal(g, 0, 1.2, 0.3),
      line: g => { for (const [a, l] of [...back, ...mid, [0, 1.24, 0]]) { g.save(); g.translate(0, -0.5); g.rotate(-a); vein(g, [0, l * 0.12, 0, l * 0.86], 0.03); g.restore() } for (const a of [-0.2, 0.2]) { g.save(); g.translate(0, -0.5); g.rotate(-a); vein(g, [0, 0.2, a * 0.3, 0.8], 0.025); g.restore() } },
    }
  })(),
} satisfies Record<string, Cut>

export type Shape = keyof typeof CUTS
/** Cell number by name. */
export const SHAPE = Object.fromEntries(Object.keys(CUTS).map((k, i) => [k, i])) as Record<Shape, number>

/** Signed distance (pixels, positive inside) from antialiased coverage: a two-pass chamfer sweep each way. */
function field(cov: Uint8ClampedArray, w: number, h: number) {
  const inn = new Float32Array(w * h), out = new Float32Array(w * h), D = Math.SQRT2
  for (let i = 0; i < w * h; i++) {
    const c = cov[i * 4 + 3] / 255
    out[i] = c <= 0 ? 99 : Math.max(0, 0.5 - c)
    inn[i] = c >= 1 ? 99 : Math.max(0, c - 0.5)
  }
  for (const f of [inn, out]) {
    for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) {
      const k = y * w + x
      f[k] = Math.min(f[k], f[k - 1] + 1, f[k - w] + 1, f[k - w - 1] + D, f[k - w + 1] + D)
    }
    for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x > 0; x--) {
      const k = y * w + x
      f[k] = Math.min(f[k], f[k + 1] + 1, f[k + w] + 1, f[k + w + 1] + D, f[k + w - 1] + D)
    }
  }
  for (let i = 0; i < w * h; i++) inn[i] -= out[i]
  return inn
}

/** Prints the four plates of a drawing into one texture. */
function press(W: number, H: number, spread: number, draw: (g: G, key: keyof Cut) => void, mip = true) {
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d', { willReadFrequently: true })!
  const print = (key: keyof Cut) => {
    g.clearRect(0, 0, W, H)
    g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'
    g.save(); draw(g, key); g.restore()
    return g.getImageData(0, 0, W, H).data
  }
  const line = print('line'), tone = print('tone'), hot = print('hot'), sdf = field(print('body'), W, H)
  const px = new Uint8Array(W * H * 4)
  for (let i = 0; i < W * H; i++) {
    px[i * 4] = line[i * 4 + 3]; px[i * 4 + 1] = tone[i * 4 + 3]; px[i * 4 + 2] = hot[i * 4 + 3]
    px[i * 4 + 3] = Math.max(0, Math.min(255, 127.5 + (sdf[i] / spread) * 127.5))
  }
  const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat)
  t.magFilter = THREE.LinearFilter; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  t.generateMipmaps = mip
  t.needsUpdate = true
  return t
}

let sheet: THREE.DataTexture | null = null
/** The whole sheet, printed once. */
export function plateTexture() {
  return sheet ??= press(CELL * COLS, CELL * ROWS, SPREAD, (g, key) => {
    Object.values(CUTS).forEach((cut: Cut, i) => {
      const f = cut[key]
      if (!f) return
      g.save()
      g.beginPath(); g.rect((i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL); g.clip()
      g.translate(((i % COLS) + 0.5) * CELL, (Math.floor(i / COLS) + 0.5) * CELL)
      g.scale(CELL / 2, -CELL / 2)
      f(g)
      g.restore()
    })
  })
}

/**
 * One big block of its own (a mountain, a shell, a wave), carved the same way in the -1..1 box, y up.
 * The first row of the texture is the top. `spread` pixels either side of the edge are measured.
 */
export function carve(cut: Cut, size: number, spread: number, mip = true) {
  return press(size, size, spread, (g, key) => { g.translate(size / 2, size / 2); g.scale(size / 2, -size / 2); cut[key]?.(g) }, mip)
}
