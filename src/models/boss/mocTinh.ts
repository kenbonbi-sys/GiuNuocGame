/**
 * Mộc Tinh, the thousand-year chiên đàn. People once feared it enough to carve it and to bring it gifts: the bark
 * has healed round a great face hewn like the tomb figures of the Central Highlands (heavy brow, wedge of a nose,
 * painted head band), a little mourner with its cheeks in its hands still sits in a niche on its back, and old
 * lime pots and red cloth hang from it the way they hang from a village banyan. A cold light burns in its chest,
 * and a stork keeps its nest on top.
 */
import * as THREE from 'three'
import { Geo } from '../../render/geo.ts'
import { U } from '../../render/uber.ts'
import type { PalName } from '../../render/palette.ts'
import type { Enemy } from '../../core/types.ts'
import type { BossPuppet } from '../types.ts'
import { ACT } from '../../core/data.ts'
import { TAU, Rng, clamp, damp, lerp, smooth } from '../../core/math.ts'
import {
  Hide, Pose, Stand, add, aim, along, blade, elbow, flashOf, key, loft, normalAt, skin, spot, stroke,
  type Surf, type Track, type V2, type V3,
} from './kit.ts'

const HIP = 1.9          // height of the trunk's pivot
const ROOTS = 9
const ARM = { up: 2.1, low: 2.15, fist: 0.95 }
const PULSES = 5         // drops of light on each vein
const VEINS = 6

// ---------------------------------------------------------------- trunk
const TRUNK = loft([
  { p: [0, -0.45, 0], w: 0.9, h: 0.85 }, { p: [0, 0.1, 0], w: 1.2, h: 1.1 }, { p: [0, 1.0, 0], w: 1.18, h: 1.1 }, { p: [0, 2.0, 0.04], w: 1.3, h: 1.2 },
  { p: [0, 3.0, 0.1], w: 1.58, h: 1.32 }, { p: [0, 3.9, 0.14], w: 1.62, h: 1.3 }, { p: [0, 4.6, 0.12], w: 1.22, h: 1.1 }, { p: [0, 5.1, 0.08], w: 0.8, h: 0.8 },
], [0, 0, 1])
/** height above the pivot to u */
const uy = (y: number) => { let a = 0, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; TRUNK(m, 0.25)[1] < y ? (a = m) : (b = m) } return (a + b) / 2 }
const FACE: V3 = [0, 3.55, 1.12]
const TIP = -0.24, BIG = 1.12   // the carving looks up a little, at whoever stands on the terraces
const NICHE: V3 = [0, 1.75, -1.22]
const HOLLOW = { y: 1.22, h: 0.92, w: 0.56 }

/** Outline of the opening in the chest, a ragged almond. */
const rim = (a: number, k = 1): V3 => {
  const wob = 1 + 0.1 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5)
  const x = Math.sin(a) * HOLLOW.w * k * wob * (1 - 0.25 * Math.cos(a)), y = HOLLOW.y + Math.cos(a) * HOLLOW.h * k * wob
  const p = TRUNK(uy(y), Math.asin(clamp(x / 1.2, -1, 1)) / TAU)
  return [x, y, p[2]]
}

function trunk(g: Geo) {
  const open = (u: number, v: number) => {
    const p = TRUNK(u, v)
    return p[2] > 0.4 && (p[0] / HOLLOW.w) ** 2 + ((p[1] - HOLLOW.y) / HOLLOW.h) ** 2 < 0.85
  }
  skin(g, TRUNK, 16, 20, 'moc', { cap0: 0.3, cap1: 0.2, capSeg: 1, hole: open })
  // grain: dark cuts that part round the face, the hollow and the niche like water round a stone
  const rng = new Rng(21)
  for (let i = 0; i < 14; i++) {
    const v0 = 0.1 + (0.8 * (i + 0.5)) / 14 + rng.range(-0.012, 0.012), side = v0 < 0.5 ? 1 : -1, near = Math.min(v0, 1 - v0), far = Math.abs(v0 - 0.5)
    const u0 = rng.range(0.02, 0.16), u1 = rng.range(0.72, 0.98), pts: V2[] = []
    for (let k = 0; k <= 7; k++) {
      const u = lerp(u0, u1, k / 7), y = TRUNK(u, 0.25)[1]
      const push = 0.1 * Math.exp(-(((y - 3.6) / 1.3) ** 2)) + 0.05 * Math.exp(-(((y - 1.2) / 0.8) ** 2))
      const back = 0.1 * Math.exp(-(((y - NICHE[1]) / 1.0) ** 2)) * Math.exp(-far * 14)
      pts.push([u, v0 + side * (push * Math.exp(-near * 9) * 2.2 - back) + 0.008 * Math.sin(k * 1.9 + i * 2)])
    }
    stroke(g, TRUNK, pts, t => 0.04 + 0.12 * Math.sin(Math.PI * t) ** 0.7, 'mocSam', { seg: 10, line: 0.35, lift: 0.015 })
  }
  // splits in the old wood where the light inside gets out
  for (const [v, y0, y1, w] of [[0.3, 2.3, 3.5, 0.13], [0.71, 1.7, 3.0, 0.14], [0.41, 3.3, 4.5, 0.12], [0.62, 3.5, 4.4, 0.11]] as const)
    stroke(g, TRUNK, [0, 1, 2, 3].map(k => [uy(lerp(y0, y1, k / 3)), v + 0.013 * (k % 2 ? 1 : -1)] as V2), t => w * Math.sin(Math.PI * clamp(0.04 + t * 0.92)), 'linh', { seg: 7, lift: 0.03, line: 0.7 })
  // buttresses: living roots that climb the trunk
  for (const [v, y1, w] of [[0.2, 3.4, 0.3], [0.8, 3.1, 0.3], [0.345, 4.3, 0.34], [0.655, 4.4, 0.32]] as const) {
    const pts: V3[] = []
    for (let k = 0; k <= 5; k++) {
      const y = lerp(-0.2, y1, k / 5), vv = v + 0.018 * Math.sin(k * 2.1 + v * 20), u = uy(y), n = normalAt(TRUNK, u, vv)
      pts.push(add(TRUNK(u, vv), n, lerp(0.16, -0.06, k / 5)))
    }
    g.tube(pts, t => w * (1 - t * 0.75), 'moc', { seg: 8, rad: 5 })
  }
  stub(g, [0.75, 3.75, -0.85], [-1.7, 0, -0.55], 0.28, 0.55)
  // shelf mushrooms up the left of the back
  for (const [v, y, r] of [[0.40, 0.85, 0.42], [0.425, 1.3, 0.33], [0.385, 1.66, 0.25]] as const)
    g.at(TRUNK(uy(y), v), q => { q.sphere(r, 8, 3, 'tomSam', { s: [1, 0.36, 1] }); q.cyl(r * 0.96, r * 0.7, 0.08, 8, 'vai', { p: [0, -0.1, 0], line: 0.4 }) })
  hollow(g)
  g.at(NICHE, mourner, [0, Math.PI, 0])
}

/** A sawn-off bough, its end a ring and a dot. */
function stub(g: Geo, p: V3, r: V3, R: number, L: number) {
  g.at(p, q => {
    q.cyl(R * 0.86, R * 1.15, L, 8, 'moc', { flat: false })
    q.cyl(R * 0.7, R * 0.7, 0.05, 8, 'vai', { p: [0, L - 0.02, 0], line: 0.7 })
    q.cyl(R * 0.3, R * 0.3, 0.05, 6, 'mocSam', { p: [0, L + 0.01, 0], line: 0.3 })
  }, r)
}

/** The seated mourner of the tomb fences, elbows on its knees and cheeks in its hands. Faces +z, sits at y = 0. */
function mourner(g: Geo) {
  const W: PalName = 'vai', arch: V3[] = Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * TAU; return [Math.sin(a) * 0.72, 0.82 + Math.cos(a) * 1.08, 0.02] })
  g.sphere(1, 10, 6, 'muc', { p: [0, 0.82, -0.12], s: [0.7, 1.04, 0.22], line: 0.5 })
  g.tube(arch, t => 0.17 + 0.03 * Math.sin(t * 23), 'moc', { seg: 16, rad: 4 })
  g.box(0.96, 0.22, 0.6, 'mocSam', { p: [0, -0.02, 0.22] })
  g.cyl(0.2, 0.3, 0.62, 6, W, { p: [0, 0.1, 0.1] })
  for (const s of [1, -1]) {
    g.box(0.2, 0.62, 0.2, W, { p: [s * 0.27, 0.38, 0.46], r: [0.06, 0, 0] })
    g.box(0.2, 0.2, 0.5, W, { p: [s * 0.24, 0.66, 0.3], r: [0.12, 0, 0] })
    g.cyl(0.075, 0.11, 0.52, 5, W, { p: [s * 0.3, 0.68, 0.5], r: [-0.42, 0, s * 0.1] })
    g.box(0.11, 0.13, 0.13, 'muc', { p: [s * 0.13, 1.33, 0.38], line: 0.3 })
  }
  g.cyl(0.24, 0.17, 0.66, 6, W, { p: [0, 1.0, 0.16], r: [0.1, 0.52, 0] })
  g.cone(0.26, 0.2, 6, 'son', { p: [0, 1.64, 0.22], r: [0.1, 0.52, 0] })
  g.cone(0.11, 0.42, 4, W, { p: [0, 1.06, 0.42], r: [0.1, 0.78, 0] })
  g.box(0.2, 0.06, 0.06, 'sonSam', { p: [0, 1.08, 0.36], line: 0.4 })
}

function hollow(g: Geo) {
  // the dark inside, the healed lip, and ribs of wood across the light
  g.sphere(1, 10, 6, 'muc', { p: [0, HOLLOW.y, 0.62], s: [0.78, 1.08, 0.36], line: 0.4 })
  const lip: V3[] = Array.from({ length: 15 }, (_, i) => rim((i / 14) * TAU, 1.02))
  g.tube(lip, t => 0.15 + 0.035 * Math.sin(t * 19), 'moc', { seg: 20, rad: 4 })
  for (const [y, b] of [[1.72, 0.05], [1.24, -0.04], [0.74, 0.03]]) {
    const k = Math.sqrt(1 - ((y - HOLLOW.y) / HOLLOW.h) ** 2) * HOLLOW.w * 1.05
    g.tube([[-k, y + 0.1, 0.94], [-k * 0.4, y + b, 1.12], [k * 0.4, y - b, 1.12], [k, y + 0.08, 0.94]], t => 0.085 - 0.04 * Math.sin(t * Math.PI), 'mocSam', { seg: 5, rad: 4, line: 0.7 })
  }
}
/** The cold light: a spindle of three leaves that turns slowly. */
function core(g: Geo) {
  const S = loft([{ p: [0, -0.62, 0], w: 0.02, h: 0.02 }, { p: [0, -0.3, 0], w: 0.17, h: 0.1 }, { p: [0, 0.05, 0], w: 0.27, h: 0.14 }, { p: [0, 0.4, 0], w: 0.13, h: 0.09 }, { p: [0, 0.72, 0], w: 0.01, h: 0.01 }], [0, 0, 1])
  skin(g, S, 5, 6, 'linh', { line: 0.3 })
}

// ---------------------------------------------------------------- the carved face
/** Flat hewn planes, given for x > 0 and mirrored. */
function planes(g: Geo, c: PalName, list: V3[][], line = 1) {
  const t: number[] = []
  for (const s of [1, -1]) for (const q of list) for (let i = 1; i + 1 < q.length; i++) for (const p of [q[0], q[i], q[i + 1]]) t.push(p[0] * s, p[1], p[2])
  g.tris(t, c, { line })
}
const F = {
  top0: [0, 1.5, 0.16] as V3, top1: [0.62, 1.44, 0.08] as V3, top2: [1.02, 1.12, -0.16] as V3,
  brow0: [0, 0.54, 0.66] as V3, brow1: [0.52, 0.72, 0.66] as V3, brow2: [1.06, 0.6, 0.2] as V3,
  under0: [0.15, 0.4, 0.44] as V3, under1: [0.54, 0.52, 0.16] as V3, under2: [0.94, 0.4, 0.02] as V3,
  low0: [0.24, -0.02, 0.2] as V3, low1: [0.56, -0.12, 0.12] as V3, low2: [0.94, 0.02, 0.0] as V3,
  nose0: [0, 0.46, 0.7] as V3, nose1: [0, -0.46, 1.08] as V3, wing: [0.29, -0.52, 0.5] as V3, nose2: [0, -0.62, 0.62] as V3,
  cheek0: [0.36, -0.2, 0.44] as V3, cheek1: [0.84, -0.18, 0.38] as V3, side0: [1.16, 0.0, -0.1] as V3, side1: [1.02, -0.72, -0.06] as V3,
  lip0: [0, -0.76, 0.6] as V3, lip1: [0.4, -0.76, 0.48] as V3, lip2: [0.66, -0.86, 0.26] as V3,
}
const HEWN: V3[][] = [
  [F.top0, F.brow0, F.brow1, F.top1], [F.top1, F.brow1, F.brow2, F.top2], [F.top2, F.brow2, F.side0],
  [F.brow0, F.under0, F.under1, F.brow1], [F.brow1, F.under1, F.under2, F.brow2], [F.brow2, F.under2, F.low2, F.side0],
  // nose: one long wedge, as if struck out with four blows
  [F.nose0, F.nose1, F.wing, F.under0], [F.brow0, F.nose0, F.under0], [F.nose1, F.nose2, F.wing],
  [F.under0, F.wing, F.cheek0, F.low0],
  [F.low0, F.cheek0, F.cheek1, F.low1], [F.low1, F.cheek1, F.side0, F.low2],
  [F.wing, F.nose2, F.lip0, F.lip1], [F.cheek0, F.wing, F.lip1], [F.cheek1, F.cheek0, F.lip1, F.lip2], [F.side0, F.cheek1, F.lip2, F.side1],
]
/** depth of the carving under a point seen from the front */
function relief(x: number, y: number) {
  let z = -9
  const a = Math.abs(x)
  for (const q of HEWN) for (let i = 1; i + 1 < q.length; i++) {
    const [A, B, C] = [q[0], q[i], q[i + 1]], d = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1])
    if (Math.abs(d) < 1e-6) continue
    const p = ((B[1] - C[1]) * (a - C[0]) + (C[0] - B[0]) * (y - C[1])) / d, r = ((C[1] - A[1]) * (a - C[0]) + (A[0] - C[0]) * (y - C[1])) / d, w = 1 - p - r
    if (p > -0.01 && r > -0.01 && w > -0.01) z = Math.max(z, p * A[2] + r * B[2] + w * C[2])
  }
  return z
}
/** Paint that follows the carving: a stroke through [x, y] points. */
function paint(g: Geo, c: PalName, pts: V2[], w: (t: number) => number, seg: number, line = 0.5) {
  const t: number[] = []
  let last: V3[] | null = null
  for (let i = 0; i <= seg; i++) {
    const k = i / seg, p = along(pts, k), a = along(pts, k - 0.02), b = along(pts, k + 0.02), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = (-(b[1] - a[1]) / L) * w(k), ny = ((b[0] - a[0]) / L) * w(k)
    const row = [-1, 0, 1].map(e => { const x = p[0] + nx * e, y = p[1] + ny * e; return [x, y, relief(x, y) + 0.035] as V3 })
    if (last) for (let j = 0; j < 2; j++) t.push(...last[j], ...row[j], ...last[j + 1], ...last[j + 1], ...row[j], ...row[j + 1])
    last = row
  }
  g.tris(t, c, { line })
}
const mid = (a: V3, b: V3, t: number, z = 0): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t) + z]
function face(g: Geo) {
  const f = F, W: PalName = 'vai'
  planes(g, W, HEWN)
  planes(g, 'muc', [[f.under0, f.low0, f.low1, f.under1], [f.under1, f.low1, f.low2, f.under2]], 0.7)
  // woven head band: red ground, black teeth
  const edge = (t: number, z: number): V3[] => [mid(f.top0, f.brow0, t, z), mid(f.top1, f.brow1, t, z), mid(f.top2, f.brow2, t, z)]
  const at = (e: V3[], x: number): V3 => (x < 0.5 ? mid(e[0], e[1], x * 2) : mid(e[1], e[2], x * 2 - 1))
  const a = edge(0.12, 0.03), b = edge(0.56, 0.03), c = edge(0.17, 0.05), d = edge(0.51, 0.05), teeth: V3[][] = []
  planes(g, 'son', [[a[0], b[0], b[1], a[1]], [a[1], b[1], b[2], a[2]]], 0.7)
  for (let i = 0; i < 4; i++) teeth.push([at(d, i / 4), at(d, (i + 1) / 4), at(c, (i + 0.5) / 4)])
  planes(g, 'muc', teeth, 0.4)
  // the three cuts of a tear, red between black, down each cheek
  for (const s of [1, -1]) for (const [i, col] of (['muc', 'son', 'muc'] as const).entries()) {
    const x = 0.5 + i * 0.17
    paint(g, col, [[s * x, -0.2], [s * (x + 0.045), -0.38], [s * (x - 0.02), -0.56], [s * (x + 0.02), -0.74 + i * 0.02]], t => 0.062 * Math.sin(Math.PI * clamp(0.12 + t * 0.86)) ** 0.6, 7, 0.4)
  }
  // time has split the wood from the brow to the jaw
  paint(g, 'muc', [[-0.2, 1.42], [-0.34, 1.1], [-0.24, 0.86], [-0.42, 0.7]], t => 0.02 + 0.075 * (1 - t), 7, 0.4)
  paint(g, 'muc', [[0.98, 0.62], [0.86, 0.78], [0.9, 1.0]], t => 0.05 * (1 - t) + 0.012, 4, 0.4)
  for (const s of [1, -1]) {
    // eyes: small, round, far back
    g.sphere(0.21, 8, 5, 'mat', { p: [s * 0.55, 0.2, 0.14], s: [1.3, 0.72, 0.6], r: [0, 0, s * 0.3], line: 0.3 })
    // ears: half discs with a plug through the lobe
    g.cyl(0.3, 0.3, 0.16, 8, W, { p: [s * 1.12, 0.02, -0.16], r: [0, 0, s * -1.57] })
    g.cyl(0.14, 0.14, 0.1, 6, 'son', { p: [s * 1.26, -0.16, -0.12], r: [0, 0, s * -1.57], line: 0.6 })
  }
  // the bark has grown a thick lip round the carving
  const o: V3[] = [[0, 1.6, 0.02], [0.7, 1.5, -0.08], [1.2, 1.1, -0.3], [1.38, 0.3, -0.34], [1.24, -0.6, -0.24], [0.94, -1.12, -0.14], [0.76, -1.5, -0.12]]
  const loop = [...o.slice().reverse().map(p => [-p[0], p[1], p[2]] as V3), ...o.slice(1)]
  g.tube(loop, t => 0.2 + 0.05 * Math.sin(t * 26), 'moc', { seg: 22, rad: 5 })
}
/** The jaw hangs from the corners of the mouth like a puppet's. Pivot at the hinge. */
function jaw(g: Geo) {
  const a: V3 = [0, 0.02, 0.5], b: V3 = [0.42, 0.02, 0.4], c: V3 = [0.68, 0.0, 0.18], d: V3 = [0.92, 0.14, -0.1], e: V3 = [0, -0.46, 0.56], f: V3 = [0.34, -0.48, 0.44], h: V3 = [0.62, -0.42, 0.08], i: V3 = [0, -0.62, 0.2]
  planes(g, 'vai', [[a, e, f, b], [b, f, h, c], [c, h, d], [e, i, f], [f, i, h]])
  planes(g, 'sonSam', [[a, b, c, [0, 0.02, -0.1]]], 0.5)
  for (const x of [-0.46, -0.27, -0.09, 0.09, 0.27, 0.46]) g.box(0.13, 0.15, 0.1, 'bot', { p: [x, 0.08, 0.44 - Math.abs(x) * 0.28], line: 0.5 })
}
const JAW_Y = -0.9
function upperMouth(g: Geo) {
  planes(g, 'muc', [[[0, -0.72, 0.5], [0.42, -0.72, 0.4], [0.7, -0.8, 0.14], [0.66, -1.3, 0.0], [0, -1.35, 0.1]]], 0.5)
  for (const x of [-0.46, -0.27, -0.09, 0.09, 0.27, 0.46]) g.box(0.14, 0.17, 0.1, 'bot', { p: [x, -0.84, 0.5 - Math.abs(x) * 0.3], line: 0.5 })
}

// ---------------------------------------------------------------- limbs
/** Roots plaited round one another, standing along +y. */
function plait(g: Geo, L: number, R: (t: number) => number, turns: number, col: PalName[]) {
  col.forEach((c, k) => {
    const thick = 0.66 - 0.1 * (k % 2), pts: V3[] = Array.from({ length: 6 }, (_, i) => {
      const t = i / 5, a = (k / col.length) * TAU + turns * TAU * t, q = R(t) * 0.54
      return [Math.cos(a) * q, t * L, Math.sin(a) * q]
    })
    g.tube(pts, t => R(t) * thick * (0.92 + 0.12 * Math.sin(t * 9 + k * 2)), c, { seg: 7, rad: 5 })
  })
}
/** Hanging roots, the beard of a banyan. */
function beard(g: Geo, at: V3[], L: number) {
  at.forEach((p, i) => {
    const l = L * (0.7 + 0.3 * Math.sin(i * 2.7 + 1))
    blade(g, [p, add(p, [0.05, -l * 0.5, 0.04]), add(p, [-0.04, -l, 0])], t => 0.07 * (1 - t * 0.8), t => 0.05 * (1 - t), [1, 0, 0], 'mocSam',
      { seg: 3, line: 0.6, anim: (_x, y) => { const k = 0.09 * clamp((p[1] - y) / l); return [k, 0, k * 0.8, i * 1.7] } })
  })
}
function upperArm(g: Geo, s: number) {
  plait(g, ARM.up, t => lerp(0.62, 0.42, t), 0.7 * s, ['moc', 'mocSam', 'moc'])
  g.ball(0.66, 1, 'moc', { s: [1, 0.9, 1], flat: false })
  g.ball(0.44, 0, 'moc', { p: [0, ARM.up, 0], flat: false })
  stub(g, [0.1 * s, ARM.up * 0.42, -0.36], [-1.4, 0, 0.5 * s], 0.23, 0.42)
  // red cloth, tied on by somebody who asked it for mercy
  if (s < 0) {
    g.cyl(0.6, 0.62, 0.34, 9, 'son', { p: [0, 1.12, 0], flat: false })
    for (const [x, l] of [[-0.12, 1.0], [0.14, 0.76]]) {
      const an = (_x: number, y: number): [number, number, number, number] => { const k = 0.12 * clamp((1.2 - y) / l); return [k * 0.6, 0, k, y * 2 + x * 9] }
      blade(g, [[x, 1.2, 0.6], [x * 1.6, 1.2 - l * 0.5, 0.82], [x * 1.4, 1.2 - l, 0.74]], t => 0.13 + 0.05 * t, 0, [1, 0, 0], 'son', { seg: 3, anim: an })
      blade(g, [[x, 1.2, 0.585], [x * 1.6, 1.2 - l * 0.5, 0.805], [x * 1.4, 1.2 - l, 0.725]], t => 0.13 + 0.05 * t, 0, [-1, 0, 0], 'sonSam', { seg: 3, anim: an })
    }
  }
}
function foreArm(g: Geo, s: number) {
  plait(g, ARM.low, t => lerp(0.42, 0.54, t), -0.8 * s, ['moc', 'ech', 'moc', 'mocSam'])
  // loose rootlets
  for (const [y, a, l] of [[0.6, 0.6, 0.7], [1.2, 2.9, 0.8]]) {
    const c = Math.cos(a), z = Math.sin(a)
    blade(g, [[c * 0.3, y, z * 0.3], [c * 0.62, y - 0.05, z * 0.62], [c * (0.6 + l * 0.4), y - l * 0.7, z * (0.6 + l * 0.4)]], t => 0.09 * (1 - t), t => 0.07 * (1 - t), [0, 1, 0.3], 'mocSam', { seg: 3 })
  }
}
/** A fist of roots, knuckles toward +y. */
function fist(g: Geo) {
  g.ball(0.7, 1, 'mocSam', { p: [0, 0.62, 0], s: [1.15, 1, 0.9], flat: false })
  g.torus(0.4, 0.15, 9, 4, 'moc', { p: [0, 0.06, 0], r: [Math.PI / 2, 0, 0], flat: false })
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.4, k = 1 - Math.abs(i - 1.4) * 0.09
    g.tube([[x * 0.8, 0.05, -0.42], [x * 1.05, 0.72, -0.72 * k], [x * 1.1, 1.36 * k, -0.24], [x * 1.05, 1.3 * k, 0.42], [x * 0.95, 0.72, 0.72], [x * 0.85, 0.42, 0.42]], t => 0.24 - 0.07 * t, 'moc', { seg: 8, rad: 5 })
    g.cyl(0.13, 0.15, 0.08, 6, 'vai', { p: [x * 1.12, 1.46 * k, -0.22], line: 0.5 })
  }
  g.tube([[0.62, 0.1, 0.1], [1.0, 0.55, 0.3], [0.8, 0.86, 0.74], [0.3, 0.8, 0.84]], t => 0.23 - 0.09 * t, 'moc', { seg: 5, rad: 5 })
}
/** One leg of the skirt, running out along +z from the hip to splayed toes on the ground. */
const TOE: V3 = [0, -HIP, 2.45]
function root(g: Geo) {
  const pts: V3[] = [[0, 0.35, 0.3], [0, 0.18, 1.1], [0.05, -0.62, 1.62], [0, -1.38, 1.78], [0, -HIP + 0.16, 2.3]]
  g.tube(pts, t => 0.47 - 0.26 * t, 'moc', { seg: 8, rad: 6 })
  const S = loft(pts.map(p => ({ p, w: 0.4, h: 0.45 })))
  stroke(g, S, [[0.12, 0], [0.4, 0.03], [0.7, -0.03], [0.95, 0]], t => 0.13 * Math.sin(Math.PI * clamp(t * 0.9 + 0.08)), 'mocSam', { seg: 6, lift: 0.0, line: 0.4 })
  for (const [x, z, r] of [[-0.62, 2.75, 0.14], [0.5, 2.95, 0.15], [-0.05, 3.15, 0.17]])
    g.tube([[x * 0.1, -HIP + 0.3, 2.05], [x * 0.6, -HIP + 0.17, 2.5], [x, -HIP + 0.05, z]], t => r * (1.25 - t), 'moc', { seg: 2, rad: 4 })
  // a rootlet that reaches down beside it
  g.tube([[0.2, 0.05, 1.0], [0.42, -0.8, 1.1], [0.36, -HIP + 0.02, 1.5]], t => 0.2 - 0.12 * t, 'mocSam', { seg: 4, rad: 4 })
}
/** An old lime pot on a cord, crusted white. The cord starts at the origin and the pot hangs below. */
const CORD = 0.75
function pot(g: Geo) {
  g.cyl(0.035, 0.035, CORD, 3, 'goSam', { p: [0, -CORD, 0], line: 0.5 })
  g.torus(0.2, 0.055, 7, 4, 'caoLong', { p: [0, -CORD - 0.18, 0], flat: false }, Math.PI)
  g.lathe([[0.01, -0.36], [0.24, -0.33], [0.36, -0.08], [0.3, 0.16], [0.14, 0.27], [0.01, 0.28]], 8, 'caoLong', { p: [0, -CORD - 0.42, 0] })
  g.cyl(0.13, 0.1, 0.1, 7, 'sonSam', { p: [0.2, -CORD - 0.24, 0.12], r: [0.5, 0, -0.8], line: 0.6 })
}

// ---------------------------------------------------------------- crown
type Sway = (x: number, y: number, z: number) => [number, number, number, number]
/** A big dead leaf, folded along its rib. */
function leaf(g: Geo, p: V3, dir: V3, up: V3, L: number, W: number, c: PalName, anim: Sway) {
  const t: number[] = [], side = [dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]] as V3
  const row = [0, 0.38, 0.72, 1].map((k, i) => {
    const w = [0.02, W, W * 0.72, 0.01][i], q = add(add(p, dir, L * k), up, -L * 0.22 * k * k)
    return [add(add(q, side, w), up, w * 0.35), q, add(add(q, side, -w), up, w * 0.35)]
  })
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const [a, b, d, e] = [row[i][j], row[i][j + 1], row[i + 1][j], row[i + 1][j + 1]]
    if (i) t.push(...a, ...b, ...d)
    if (i < 2) t.push(...b, ...e, ...d); else if (!i) t.push(...b, ...e, ...d)
  }
  g.tris(t, c, { anim, line: 0.75 })
}
const BOUGHS = 7
/** direction and tip of a bough */
function bough(i: number) {
  const a = (i / BOUGHS) * TAU + 0.35, big = 1 + 0.25 * Math.sin(i * 2.4), c = Math.sin(a), s = Math.cos(a)
  return { a, c, s, tip: [c * 1.75 * big, 0.95 + 0.35 * Math.cos(i * 1.7), s * 1.6 * big] as V3 }
}
function crown(g: Geo) {
  const rng = new Rng(8), sway: Sway = (x, y, z) => { const k = 0.05 * Math.hypot(x, z); return [k, k * 0.7, k * 0.6, x * 1.3 + z * 0.9 + y] }
  const cols: PalName[] = ['tomSam', 'tomVo', 'tomSam', 'caoSam', 'ech']
  for (let i = 0; i < BOUGHS; i++) {
    const { a, c, s, tip } = bough(i)
    g.tube([[c * 0.4, -0.35, s * 0.4], [c * 0.95, 0.35, s * 0.9], tip], t => 0.24 - 0.17 * t, 'moc', { seg: 5, rad: 5 })
    if (s < 0.5) beard(g, [0.35, 0.62, 0.86].map(k => [c * lerp(0.7, 1.7, k), lerp(0.1, tip[1], k), s * lerp(0.7, 1.6, k)] as V3), 1.7)
    // each bough ends in a hand of leaves
    for (let k = 0; k < 7; k++) {
      const b = a + (k - 3) * 0.42 + rng.range(-0.1, 0.1), el = rng.range(-0.1, 0.55) + (k % 2) * 0.3, R = rng.range(-0.55, 0.1)
      const d: V3 = [Math.sin(b) * Math.cos(el), Math.sin(el), Math.cos(b) * Math.cos(el)], u: V3 = [-Math.sin(b) * Math.sin(el), Math.cos(el), -Math.cos(b) * Math.sin(el)]
      leaf(g, [tip[0] + c * R, tip[1] - 0.05 + (k % 3) * 0.1, tip[2] + s * R], d, u, rng.range(0.85, 1.25), rng.range(0.24, 0.33), cols[(i * 2 + k) % cols.length], sway)
    }
  }
  // the nest: a ring of crossed sticks
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU, r = 0.62 + 0.1 * ((i * 7) % 3), y = 0.5 + 0.1 * (i % 3)
    g.cyl(0.035, 0.05, 1.05, 4, i % 3 ? 'romSam' : 'go', { p: [Math.sin(a) * r - Math.cos(a) * 0.5, y, Math.cos(a) * r + Math.sin(a) * 0.5], r: [0, a, -1.35 + 0.22 * (i % 2)], line: 0.5 })
  }
  g.cyl(0.66, 0.34, 0.36, 9, 'goSam', { p: [0, 0.3, 0] })
  // dead antlers above the leaves
  for (const [a, h, o] of [[0.9, 1.75, 0.5], [2.5, 1.95, -0.4], [4.4, 1.6, 0.45]]) {
    const c = Math.sin(a), k = Math.cos(a), tip: V3 = [c * 1.7, h, k * 1.6]
    g.tube([[c * 0.6, -0.2, k * 0.6], [c * 1.1, 0.8, k * 1.0], tip], t => 0.17 - 0.13 * t, 'mocSam', { seg: 4, rad: 4 })
    g.tube([[c * 1.1, 0.8, k * 1.0], [c * 1.5 + o * k, 1.15, k * 1.4 - o * c]], t => 0.09 - 0.07 * t, 'mocSam', { seg: 1, rad: 4 })
  }
}
function storkBody(g: Geo) {
  g.sphere(0.34, 7, 5, 'trang', { s: [0.82, 0.8, 1.35], r: [-0.25, 0, 0] })
  for (const x of [-0.1, 0, 0.1]) blade(g, [[x, 0.02, -0.3], [x * 1.6, -0.02, -0.62], [x * 2.2, -0.1, -0.86]], t => 0.09 * (1 - t * 0.7), 0.02, [1, 0, 0], 'muc', { seg: 2, line: 0.5 })
}
function storkNeck(g: Geo) {
  g.tube([[0, -0.05, 0], [0, 0.28, 0.16], [0, 0.55, 0.02], [0, 0.78, 0.12]], t => 0.12 - 0.045 * t, 'trang', { seg: 6, rad: 5 })
  g.sphere(0.12, 6, 4, 'trang', { p: [0, 0.82, 0.16], s: [0.9, 0.9, 1.2] })
  g.cone(0.065, 0.72, 5, 'son', { p: [0, 0.81, 0.24], r: [1.72, 0, 0], line: 0.6 })
  // the crest of a chim Lạc
  blade(g, [[0, 0.9, 0.12], [0, 0.98, -0.12], [0, 0.9, -0.42]], t => 0.05 * (1 - t), 0.02, [0, 1, 0], 'muc', { seg: 3, line: 0.4 })
  for (const s of [1, -1]) g.ball(0.03, 0, 'muc', { p: [s * 0.1, 0.85, 0.22], line: 0.2 })
}
function storkWing(g: Geo, s: number) {
  const f = (x: number, z0: number, z1: number, c: PalName) => g.tris([s * x, 0, 0.2 - x * 0.12, s * (x + 0.42), 0.02, 0.16 - x * 0.16, s * (x + 0.36), 0, z1, s * x, 0, 0.2 - x * 0.12, s * (x + 0.36), 0, z1, s * (x - 0.02), 0, z0], c, { line: 0.6 })
  f(0, -0.3, -0.42, 'trang'); f(0.4, -0.42, -0.5, 'trang'); f(0.76, -0.5, -0.36, 'muc')
}
/** A drop of light that climbs a vein. */
function drop(g: Geo) { g.sphere(0.15, 5, 3, 'linh', { s: [1, 2.3, 1], line: 0.3 }) }

// ---------------------------------------------------------------- moves
const H = { dap: ACT.dap.hit, re: ACT.re.hit }
const DAP = {
  x: [[0, 0], [0.4, 0.55], [0.8, -0.9], [H.dap, -1.45, 'in'], [1.5, -1.45], [ACT.dap.total, 0]],
  y: [[0, 0], [0.45, 3.8], [0.88, 7.9, 'out'], [1.0, 8.15], [H.dap, -0.5, 'in'], [1.46, -0.5], [ACT.dap.total, 0]],
  z: [[0, 0], [0.45, 0.4], [0.88, -1.7], [1.0, -1.9], [H.dap, 2.5, 'in'], [1.46, 2.4], [ACT.dap.total, 0]],
  pitch: [[0, 0], [0.5, -0.1], [0.95, -0.3], [1.02, -0.32], [H.dap, 0.52, 'in'], [1.42, 0.44], [ACT.dap.total, 0]],
  sink: [[0, 0], [0.9, 0.22], [1.02, 0.25], [H.dap, -0.55, 'in'], [1.32, -0.42], [ACT.dap.total, 0]],
  jaw: [[0, 0], [0.5, 0.25], [0.9, 1], [1.05, 1], [H.dap, 0.1, 'in'], [1.4, 0.3], [ACT.dap.total, 0]],
  bird: [[0, 0], [0.7, 0], [H.dap, 0.6], [1.35, 1], [ACT.dap.total, 0.0]],
} satisfies Record<string, Track>
const RE = {
  x: [[0, 0], [0.4, 0.5], [0.72, -0.6], [H.re, -1.1, 'in'], [1.5, -1.1], [ACT.re.total, 0]],
  y: [[0, 0], [0.42, 3.6], [0.74, 6.6, 'out'], [0.84, 6.8], [H.re, -1.35, 'in'], [1.5, -1.5], [ACT.re.total, 0]],
  z: [[0, 0], [0.42, 0.2], [0.8, -1.0], [H.re, 1.75, 'in'], [1.5, 1.7], [ACT.re.total, 0]],
  pitch: [[0, 0], [0.78, -0.2], [H.re, 0.42, 'in'], [1.5, 0.38], [ACT.re.total, 0]],
  roll: [[0, 0], [0.78, 0.14], [H.re, -0.24, 'in'], [1.5, -0.2], [ACT.re.total, 0]],
  sink: [[0, 0], [0.78, 0.12], [H.re, -0.45, 'in'], [1.5, -0.4], [ACT.re.total, 0]],
  jaw: [[0, 0], [0.7, 0.35], [H.re, 0, 'in'], [1.1, 0.5], [1.5, 0.35], [ACT.re.total, 0]],
} satisfies Record<string, Track>

const JOINTS = ['lx', 'ly', 'lz', 'rx', 'ry', 'rz', 'pitch', 'roll', 'twist', 'sink', 'jaw', 'bird', 'glow', 'splay'] as const
type Joint = (typeof JOINTS)[number]
const REST: V3 = [2.75, 1.45, 0.95]

export function makeMocTinh(): BossPuppet {
  const hide = new Hide(), group = new THREE.Group(), body = new THREE.Group()
  group.add(body)
  const part = (f: (g: Geo) => void, parent: THREE.Object3D, p?: V3) => { const g = new Geo(); f(g); return hide.mesh(g, parent, p) }
  const mTrunk = part(g => { trunk(g); g.at(FACE, q => { face(q); upperMouth(q) }, [TIP, 0, 0], BIG) }, body, [0, HIP, 0])
  const mask = new THREE.Group()
  mask.position.set(...FACE); mask.rotation.x = TIP; mask.scale.setScalar(BIG)
  mTrunk.add(mask)
  const mJaw = part(jaw, mask, [0, JAW_Y, 0.02]), mCore = part(core, mTrunk, [0, HOLLOW.y, 0.96])
  const mCrown = part(crown, mTrunk, [0, 4.95, 0.05])
  const bird = new THREE.Group()
  mCrown.add(bird)
  part(storkBody, bird)
  const mNeck = part(storkNeck, bird, [0, 0.14, 0.32]), mWings = [1, -1].map(s => part(g => storkWing(g, s), bird, [s * 0.18, 0.12, 0]))
  const arms = [1, -1].map(s => ({ s, a: part(g => upperArm(g, s), body), b: part(g => foreArm(g, s), body), c: part(fist, body) }))
  arms[1].c.scale.x = -1

  const gr = new Geo(); root(gr)
  const roots = hide.inst(gr, ROOTS, group)
  const gd = new Geo(); drop(gd)
  const drops = hide.inst(gd, VEINS * PULSES, body)
  const gp = new Geo(); pot(gp)
  const pots = hide.inst(gp, 4, group)
  // where they hang: both elbows and two boughs
  const hung = [
    { on: arms[0].a, at: new THREE.Vector3(0, ARM.up, 0.2) }, { on: arms[1].a, at: new THREE.Vector3(0, ARM.up - 0.25, -0.2) },
    { on: mCrown as THREE.Object3D, at: new THREE.Vector3(...bough(4).tip) }, { on: mCrown as THREE.Object3D, at: new THREE.Vector3(...bough(2).tip) },
  ].map(h => ({ ...h, bob: new THREE.Vector3(), v: new THREE.Vector3(), fresh: true }))
  // veins: up a root, over the hip, up the trunk to the hollow
  const veins = Array.from({ length: VEINS }, (_, i) => {
    const a = [0.42, -0.42, 1.25, -1.25, 2.2, -2.2][i], v = a / TAU, pts: V3[] = []
    for (const [y, r] of [[0.15, 2.75], [0.7, 2.2], [1.5, 2.05], [2.3, 1.35]]) pts.push([Math.sin(a) * r, y, Math.cos(a) * r])
    for (const [y, k] of [[0.55, 1], [1.0, 0.72], [1.4, 0.45]]) { const q = v * k, p = TRUNK(uy(y), q), n = normalAt(TRUNK, uy(y), q); pts.push(add([p[0], p[1] + HIP, p[2]], n, 0.08)) }
    return pts
  })

  // ---- between frames
  const pose = new Pose<Joint>(JOINTS), stand = new Stand(), rng = new Rng(3)
  let act = '', mode = 0, t = 0, clock = 0, gait = 0, wind = 0, sip = 0, look = 0, lookAt = 0, crownX = 0, crownZ = 0, flap = 0
  const rootK = Array.from({ length: ROOTS }, () => rng.range(0.9, 1.12))
  const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), pole = new THREE.Vector3(), dir = new THREE.Vector3(), front = new THREE.Vector3()
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), down = new THREE.Vector3(0, -1, 0)

  const place = (p: Record<Joint, number>, dt: number) => {
    // ---- steps: odd and even roots take turns; a planted root stays where it is
    const step = (k: number) => {
      const f = (((gait + k * 0.5) % 1) + 1) % 1
      return f < 0.55 ? { z: 0.62 * (1 - (2 * f) / 0.55), y: 0 } : { z: -0.62 + 1.24 * smooth(0.55, 1, f), y: 0.75 * Math.sin(((f - 0.55) / 0.45) * Math.PI) ** 0.8 }
    }
    const fall = 0.5 - 0.5 * Math.cos(gait * TAU * 2), sway = Math.sin(gait * TAU)
    const by = p.sink + wind * (0.16 - 0.3 * (1 - fall) ** 2)
    body.position.set(sway * 0.16 * wind, by, 0)
    mTrunk.rotation.set(p.pitch + wind * 0.05 * fall, p.twist + wind * sway * 0.07, p.roll - sway * 0.06 * wind)
    for (let i = 0; i < ROOTS; i++) {
      const a = ((i + 0.5) / ROOTS) * TAU, s = step(i % 2), k = rootK[i] * (1 + p.splay * 0.25)
      v0.set(TOE[0], TOE[1], TOE[2]).applyAxisAngle(up, a).multiplyScalar(k)
      v1.copy(v0); v1.z += s.z * wind; v1.y += (s.y * wind + (1 - k) * -HIP) - body.position.y - p.splay * 0.0
      if (p.splay > 0) v1.y += p.splay * 0.9
      v1.x -= body.position.x
      const L = v1.length() / v0.length()
      q.setFromUnitVectors(v0.normalize(), v1.normalize())
      q.multiply(q2.setFromAxisAngle(up, a))
      roots.setMatrixAt(i, M.compose(v2.set(body.position.x, HIP + body.position.y, 0), q, one.setScalar(k * L)))
    }
    one.setScalar(1)
    roots.instanceMatrix.needsUpdate = true

    // ---- arms reach for their marks
    mTrunk.updateMatrix()
    for (const A of arms) {
      const L = A.s > 0
      v0.set(A.s * 1.42, 3.45, 0.02).applyMatrix4(mTrunk.matrix)
      const swing = Math.sin(gait * TAU + (L ? 0 : Math.PI)) * wind
      v1.set(A.s * (REST[0] + (L ? p.lx : p.rx)), REST[1] + (L ? p.ly : p.ry) + 0.12 * Math.sin(t * 0.9 + A.s) * (1 - wind), REST[2] + (L ? p.lz : p.rz) + swing * 0.9)
      pole.set(A.s * 1.0, 0.25, -0.75)
      const k = elbow(v0, v1, ARM.up, ARM.low, pole, v2)
      A.a.position.copy(v0); A.b.position.copy(v2); A.c.position.copy(v1)
      front.set(0, 0, 1)
      aim(A.a, dir.subVectors(v2, v0), front); aim(A.b, dir.subVectors(v1, v2), front)
      A.a.scale.y = A.b.scale.y = k
      dir.normalize().lerp(v2.set(0, -1, 0.15), 0.55)
      aim(A.c, dir, front)
    }
    // ---- crown lags behind the trunk, the bird behind the crown
    const wx = -(p.pitch + wind * 0.05 * fall) * 0.55, wz = -(mTrunk.rotation.z) * 0.8
    crownX = damp(crownX, wx, 5, dt); crownZ = damp(crownZ, wz, 5, dt)
    mCrown.rotation.set(crownX + 0.02 * Math.sin(t * 1.3), 0, crownZ + 0.025 * Math.sin(t * 0.9))
    mJaw.rotation.x = 0.04 + p.jaw * 0.55
    mJaw.position.y = JAW_Y - p.jaw * 0.28
    mCore.rotation.y = t * 0.9
    mCore.scale.setScalar((0.9 + 0.08 * Math.sin(t * 2.2)) * (1 + p.glow * 0.45))
  }
  /** the lime pots are real pendulums: they lag behind every step and fly up when a fist comes down */
  const placePots = (dt: number) => {
    group.updateMatrix(); body.updateMatrix(); mCrown.updateMatrix()
    const h = Math.min(dt, 1 / 30), L = CORD + 0.42
    hung.forEach((p, i) => {
      p.on.updateMatrix()
      v0.copy(p.at).applyMatrix4(p.on.matrix)
      if (p.on === mCrown) v0.applyMatrix4(mTrunk.matrix)
      v0.applyMatrix4(body.matrix).applyMatrix4(group.matrix)
      if (p.fresh || p.bob.distanceToSquared(v0) > 16) { p.bob.copy(v0); p.bob.y -= L; p.v.setScalar(0); p.fresh = false }
      if (h > 0) {
        v1.copy(p.bob)
        p.v.y -= 22 * h; p.v.multiplyScalar(Math.exp(-1.1 * h))
        p.bob.addScaledVector(p.v, h)
        p.bob.y = Math.max(p.bob.y, group.position.y + 0.45)
        dir.subVectors(p.bob, v0).setLength(L)
        p.bob.addVectors(v0, dir)
        p.v.subVectors(p.bob, v1).divideScalar(h).clampLength(0, 14)
      }
      dir.subVectors(p.bob, v0).normalize().applyQuaternion(q2.copy(group.quaternion).invert())
      q.setFromUnitVectors(down, dir)
      pots.setMatrixAt(i, M.compose(group.worldToLocal(v0), q, one))
    })
    pots.instanceMatrix.needsUpdate = true
  }
  const placeBird = (k: number, dt: number) => {
    // it looks about, and when the tree strikes it is thrown up, beats its wings and settles again
    look -= dt
    if (look < 0) { look = 1.2 + 2 * Math.abs(Math.sin(t * 3.7)); lookAt = Math.sin(t * 9.1) * 1.3 }
    flap += dt * lerp(2, 17, k)
    bird.position.set(0, 0.78 + k * 1.5, 0)
    bird.rotation.set(k * -0.3, 0.5, 0)
    mNeck.rotation.set(0.05 * Math.sin(t * 1.7) + k * 0.6, damp(mNeck.rotation.y, lookAt * (1 - k), 6, dt), 0)
    mWings.forEach((w, i) => {
      const s = i ? -1 : 1, beat = Math.sin(flap) * 0.75 + 0.15
      w.rotation.set(0, lerp(s * -1.35, 0, k), s * lerp(-0.25, beat, k))
      w.scale.setScalar(lerp(0.72, 1.15, k))
    })
  }
  const placeDrops = (k: number, arm: number) => {
    let n = 0
    for (let i = 0; i < VEINS; i++) for (let j = 0; j < PULSES; j++, n++) {
      const f = (((sip * 0.42 + j / PULSES + i * 0.13) % 1) + 1) % 1, fade = Math.sin(Math.PI * f) ** 0.5
      let p: V3, p2: V3, s = k * fade
      if (arm > 0 && i === 0) {
        // during the root strike one vein runs down the arm instead
        const A = arms[0], a: V3 = [A.a.position.x, A.a.position.y, A.a.position.z], b: V3 = [A.b.position.x, A.b.position.y, A.b.position.z], c: V3 = [A.c.position.x, A.c.position.y, A.c.position.z]
        const path = (x: number): V3 => (x < 0.5 ? [lerp(a[0], b[0], x * 2), lerp(a[1], b[1], x * 2) + 0.3, lerp(a[2], b[2], x * 2) + 0.5] : [lerp(b[0], c[0], x * 2 - 1), lerp(b[1], c[1], x * 2 - 1) + 0.2, lerp(b[2], c[2], x * 2 - 1) + 0.5])
        p = path(f); p2 = path(Math.min(1, f + 0.03)); s = arm * fade
      } else { p = along(veins[i], f); p2 = along(veins[i], Math.min(1, f + 0.02)) }
      dir.set(p2[0] - p[0], p2[1] - p[1], p2[2] - p[2]).normalize()
      q.setFromUnitVectors(up, dir)
      drops.setMatrixAt(n, M.compose(v0.set(...p), q, v1.setScalar(Math.max(s, 0.001) * (0.8 + 0.5 * f))))
    }
    drops.instanceMatrix.needsUpdate = true
  }

  return {
    group, height: 8.5,
    update(dt, e: Enemy) {
      t += dt
      stand.step(dt, e); stand.apply(group, e)
      const now = e.bound > 0 ? 2 : e.stun > 0 ? 1 : 0, changed = e.act !== act || now !== mode
      act = e.act; mode = now
      const g = pose.goal
      for (const k of JOINTS) g[k] = 0
      wind = damp(wind, smooth(0.1, 0.8, e.speed) * (e.act || now ? 0 : 1), 4, dt)
      gait += (Math.max(e.speed, 0.3) / 2.25) * dt * wind
      clock += dt * (2.2 + (e.act ? 5 : 0) + wind * 1.5)

      const depth = U.uWaterY.value - e.y, drink = smooth(0.35, 1.1, depth) * (now ? 0.3 : 1)
      sip += dt * (0.9 + drink * 0.6)
      // breathing: shoulders heave, and while it drinks the whole trunk swallows
      g.sink = 0.05 * Math.sin(t * 1.3) + drink * 0.12 * Math.sin(t * 3.1); g.pitch = 0.05 + 0.015 * Math.sin(t * 1.3); g.glow = drink * (0.8 + 0.4 * Math.sin(t * 6))
      g.jaw = drink * 0.18 * (1 + Math.sin(t * 3.1)); g.twist = clamp(stand.turn * 0.12, -0.2, 0.2) + (1 - wind) * 0.05 * Math.sin(t * 0.6)

      let arm = 0
      if (e.act === 'dap') {
        const k = e.actT, T = DAP, sh = k > 0.88 && k < 1.02 ? Math.sin(t * 60) * 0.05 : 0
        g.lx = g.rx = key(k, T.x); g.ly = g.ry = key(k, T.y) + sh; g.lz = g.rz = key(k, T.z)
        g.pitch = key(k, T.pitch) + sh * 0.2; g.sink = key(k, T.sink); g.jaw = key(k, T.jaw); g.bird = key(k, T.bird); g.glow = key(k, T.jaw)
      } else if (e.act === 're') {
        const k = e.actT, T = RE, hold = smooth(H.re, H.re + 0.1, k) * (1 - smooth(1.45, 1.6, k))
        g.lx = key(k, T.x); g.ly = key(k, T.y) + hold * 0.06 * Math.sin(t * 40); g.lz = key(k, T.z)
        g.rx = 0.4 * g.pitch; g.ry = -0.4 * smooth(0.5, 1, k) * (1 - smooth(1.5, 1.8, k)); g.rz = -0.5 * smooth(0.4, 0.8, k) * (1 - smooth(1.5, 1.8, k))
        g.pitch = key(k, T.pitch); g.roll = key(k, T.roll); g.sink = key(k, T.sink); g.jaw = key(k, T.jaw); g.twist = -0.5 * key(k, T.roll); g.glow = hold * 1.2
        g.bird = key(k, [[0, 0], [0.8, 0], [1.05, 0.55], [1.3, 0.3], [1.7, 0]])
        arm = hold
      }
      if (now === 2) {
        // chained: arms dragged down and back, the trunk wrenches from side to side
        const w = Math.sin(t * 2.7), hard = Math.sin(t * 43) * 0.02
        g.lx = g.rx = -0.75; g.ly = -0.1 + 0.25 * Math.max(0, w); g.ry = -0.1 + 0.25 * Math.max(0, -w); g.lz = g.rz = -0.6
        g.roll = w * 0.16 + hard; g.twist = Math.sin(t * 1.9) * 0.28; g.pitch = 0.16 + 0.12 * Math.sin(t * 3.7); g.sink = -0.3; g.jaw = 0.6 + 0.4 * Math.sin(t * 5); g.bird = 0.5 + 0.2 * Math.sin(t * 3)
      } else if (now === 1) {
        // stunned: the old pose of the tomb figures, cheeks in both hands
        g.lx = g.rx = -1.55; g.ly = g.ry = 2.35; g.lz = g.rz = 1.05; g.pitch = 0.14; g.sink = -0.42; g.roll = 0.05 * Math.sin(t * 1.6); g.twist = 0.12 * Math.sin(t * 0.8); g.jaw = 0.05; g.glow = -0.5
      }
      pose.step(dt, changed, 9)
      place(pose.now, dt)
      placePots(dt)
      placeBird(clamp(pose.now.bird), dt)
      placeDrops(e.act || now ? 0 : drink, arm)
      hide.set(flashOf(e.hurtT), 0, clock)
    },
    die(dt, k) {
      t += dt; clock += dt * 6
      wind = damp(wind, 0, 6, dt)
      const g = pose.goal, grief = smooth(0, 0.14, k), fall = smooth(0.2, 0.55, k)
      for (const j of JOINTS) g[j] = 0
      const shake = Math.sin(t * 38) * 0.03 * grief * (1 - fall)
      g.lx = g.rx = lerp(-1.55 * grief, 0.6, fall); g.ly = g.ry = lerp(2.5 * grief, -1.0, fall); g.lz = g.rz = lerp(1.05 * grief, 1.4, fall)
      g.pitch = lerp(0.1, 0.5, fall) + shake; g.roll = shake * 2 + 0.16 * fall; g.sink = -1.5 * fall; g.splay = fall; g.jaw = lerp(0.9 * grief, 0.3, fall); g.glow = lerp(0.6 * grief, -1.6, fall)
      pose.step(dt, act !== 'chet', 9)
      act = 'chet'
      place(pose.now, dt)
      placePots(dt)
      mCore.scale.multiplyScalar(1 - smooth(0.3, 0.5, k))
      placeDrops(0, 0)
      // the stork leaves
      const fly = smooth(0.12, 0.3, k), far = Math.max(0, k - 0.14)
      placeBird(fly, dt)
      bird.position.set(far * 16, 0.78 + fly * 1.2 + far * 15, far * 9)
      bird.rotation.set(-0.35 * fly, 0.5 + 0.6 * fly, 0)
      group.position.y -= dt * smooth(0.5, 1, k) * 0.7
      hide.set(0.4 * grief * (1 - fall), k < 0.42 ? 0 : lerp(0.16, 0.86, (k - 0.42) / 0.58), clock)
    },
  }
}
