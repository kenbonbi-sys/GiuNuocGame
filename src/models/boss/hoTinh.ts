/**
 * Hồ Tinh, the nine-tailed fox of Hồ Tây. A long white eggshell body on stilts of legs, the curl of a
 * Đông Hồ pig on shoulder and haunch, a tuồng mask for a face, and nine tails held like the feather crowns
 * on the drums: each one a plume with a ringed eye and a cold flame at its tip.
 */
import * as THREE from 'three'
import { Geo } from '../../render/geo.ts'
import type { Enemy } from '../../core/types.ts'
import type { BossPuppet } from '../types.ts'
import { ACT } from '../../core/data.ts'
import { TAU, clamp, damp, lerp, smooth, wrapAngle, hash1 } from '../../core/math.ts'
import {
  Hide, Pose, Stand, add, aim, band, blade, cross, elbow, flashOf, key, lock, loft, normalAt, skin, spot, stroke, swirl,
  type Surf, type Track, type V2, type V3,
} from './kit.ts'

const TAILS = 9
const LINKS = 7
const TAIL_LEN = 4.1
const LINK = TAIL_LEN / LINKS

// ---------------------------------------------------------------- shapes
const HIPS = loft([
  { p: [0, 0.02, 0.74], w: 0.33, h: 0.32 }, { p: [0, 0, 0.36], w: 0.42, h: 0.42 }, { p: [0, 0.02, -0.06], w: 0.58, h: 0.55 },
  { p: [0, 0, -0.46], w: 0.5, h: 0.48 }, { p: [0, 0.04, -0.72], w: 0.27, h: 0.28 },
])
const CHEST = loft([
  { p: [0, 0, -0.82], w: 0.34, h: 0.33 }, { p: [0, 0, -0.42], w: 0.5, h: 0.42, d: 0.56 }, { p: [0, 0, 0.02], w: 0.6, h: 0.5, d: 0.8 },
  { p: [0, 0.06, 0.44], w: 0.52, h: 0.5, d: 0.74 }, { p: [0, 0.14, 0.76], w: 0.36, h: 0.38, d: 0.46 },
])
const WAIST = loft([{ p: [0, 0, -0.5], w: 0.33, h: 0.32 }, { p: [0, 0, 0], w: 0.31, h: 0.31 }, { p: [0, 0, 0.5], w: 0.34, h: 0.33 }])
const NECK1 = loft([{ p: [0, -0.16, 0], w: 0.42, h: 0.42 }, { p: [0, 0.32, 0.03], w: 0.37, h: 0.37 }, { p: [0, 0.7, 0], w: 0.33, h: 0.33 }], [0, 0, -1])
const NECK2 = loft([{ p: [0, -0.05, 0], w: 0.33, h: 0.33 }, { p: [0, 0.34, -0.03], w: 0.31, h: 0.31 }, { p: [0, 0.62, 0], w: 0.32, h: 0.31 }], [0, 0, -1])
const HEAD = loft([
  { p: [0, 0.02, -0.42], w: 0.24, h: 0.24, d: 0.18 }, { p: [0, 0.04, -0.16], w: 0.54, h: 0.42, d: 0.3 }, { p: [0, 0.03, 0.16], w: 0.66, h: 0.44, d: 0.32 },
  { p: [0, -0.02, 0.5], w: 0.5, h: 0.36, d: 0.23 }, { p: [0, -0.07, 0.86], w: 0.27, h: 0.24, d: 0.14 },
  { p: [0, -0.09, 1.24], w: 0.18, h: 0.17, d: 0.1 }, { p: [0, -0.08, 1.58], w: 0.13, h: 0.13, d: 0.07 },
])
const JAW = loft([
  { p: [0, 0, 0], w: 0.4, h: 0.05, d: 0.16 }, { p: [0, -0.02, 0.42], w: 0.29, h: 0.04, d: 0.15 }, { p: [0, -0.03, 0.82], w: 0.16, h: 0.03, d: 0.11 },
  { p: [0, 0, 1.24], w: 0.1, h: 0.03, d: 0.07 },
])
/** A whole tail standing straight up; the links are cut from it. Flat like a feather, v = 0 is its face. */
const PLUME: Track = [[0, 0.14], [0.14, 0.16], [0.32, 0.25], [0.48, 0.4], [0.62, 0.48], [0.76, 0.43], [0.89, 0.25], [1, 0.07]]
const plumeAt = (u: number) => key(u, PLUME)
const TAIL = loft(Array.from({ length: 15 }, (_, i) => {
  const u = i / 14, r = plumeAt(u)
  return { p: [0, u * TAIL_LEN, 0] as V3, w: r, h: r * 0.6 }
}), [0, 0, 1])

function mask(g: Geo) {
  // the mouth is dark, the face is chalk white
  skin(g, HEAD, 12, 16, (u, v) => (v > 0.37 && v < 0.63 && u > 0.42 ? 'sonSam' : 'trang'), { cap0: 0.12, cap1: 0.07, line: 0.8 })
  g.sphere(0.12, 8, 5, 'muc', { p: [0, 0.0, 1.6], s: [1.15, 0.85, 0.9] })
  // red flame down the middle of the brow, from the crown to the nose
  stroke(g, HEAD, [[0.95, 0], [0.8, 0], [0.62, 0], [0.45, 0], [0.3, 0], [0.1, 0]], t => 0.05 + 0.2 * Math.sin(Math.PI * t ** 1.5) ** 1.6, 'son', { seg: 12, across: 2, lift: 0.018, line: 0.5 })
  for (const s of [1, -1]) {
    const m = (q: V2[]): V2[] => q.map(([u, v]) => [u, v * s])
    // the red sweep round the eye runs from the muzzle up to the ear, as on a tuồng general; the lid is heavy and black
    band(g, HEAD, m([[0.82, 0.09], [0.67, 0.07], [0.53, 0.058], [0.37, 0.05], [0.16, 0.062]]), m([[0.82, 0.095], [0.67, 0.185], [0.53, 0.21], [0.37, 0.185], [0.16, 0.064]]), 'son', { seg: 11, across: 2, lift: 0.018, line: 0.5 })
    band(g, HEAD, m([[0.75, 0.13], [0.62, 0.086], [0.48, 0.076], [0.26, 0.078]]), m([[0.75, 0.133], [0.62, 0.172], [0.48, 0.165], [0.26, 0.08]]), 'muc', { seg: 9, across: 2, lift: 0.036, line: 0.4 })
    band(g, HEAD, m([[0.655, 0.128], [0.58, 0.106], [0.5, 0.1], [0.42, 0.104]]), m([[0.655, 0.13], [0.58, 0.148], [0.5, 0.142], [0.42, 0.106]]), 'mat', { seg: 7, lift: 0.056, line: 0.2 })
    // painted grin: lip line running far back and curling up into the cheek
    stroke(g, HEAD, m([[0.98, 0.33], [0.8, 0.345], [0.6, 0.345], [0.42, 0.325], [0.29, 0.275], [0.245, 0.225], [0.29, 0.205], [0.33, 0.232]]), t => 0.055 + 0.05 * t * (1 - t) * 4 * (t < 0.9 ? 1 : 0.6), 'son', { seg: 18, lift: 0.02, line: 0.45 })
    // cheek flames, the flared edge of the mask
    for (const [y, o, l, up] of [[0.2, 0.42, 0.5, 0.2], [0.03, 0.52, 0.66, 0.12], [-0.13, 0.46, 0.56, 0.02], [-0.24, 0.3, 0.42, -0.08]]) {
      blade(g, [[s * o * 0.8, y, 0.02], [s * (o + 0.12), y - 0.02, -0.18], [s * (o + 0.2), y + up * 0.5, -0.2 - l * 0.55], [s * (o + 0.14), y + up, -0.2 - l]], lock(0.13, 0.32, 0.5), 0.05, [0, 1, 0.1], t => (t > 0.5 ? 'caoSam' : 'trang'), { seg: 5, line: 0.7 })
    }
    // upper teeth, with one long canine
    for (let i = 0; i < 5; i++) {
      const u = 0.93 - i * 0.085, p = HEAD(u, 0.37 * s), big = i === 1
      g.cone(big ? 0.055 : 0.042, big ? 0.32 : 0.15, 4, 'bot', { p: [p[0] * 0.94, p[1] + 0.02, p[2]], r: [Math.PI, 0, 0], line: 0.3 })
    }
  }
}
function jaw(g: Geo) {
  skin(g, JAW, 5, 8, (_u, v) => (v < 0.24 || v > 0.76 ? 'sonSam' : 'trang'), { cap1: 0.08, capSeg: 1, line: 0.7 })
  blade(g, [[0, 0.05, 0.3], [0, 0.1, 0.7], [0, 0.07, 1.04], [0, 0.16, 1.24]], lock(0.11, 0.4, 0.8), 0.03, [1, 0, 0], 'son', { seg: 4, line: 0.4 })
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) {
    const z = 1.18 - i * 0.19, big = i === 1
    g.cone(big ? 0.046 : 0.038, big ? 0.17 : 0.11, 4, 'bot', { p: [s * key(z, [[0, 0.36], [0.42, 0.26], [0.82, 0.14], [1.24, 0.08]]), 0, z], line: 0.3 })
  }
}
function ear(g: Geo, s: number) {
  const pts: V3[] = [[0, -0.12, 0], [s * 0.08, 0.36, 0.02], [s * 0.1, 0.72, -0.06], [s * 0.04, 1.02, -0.22]]
  const W = (k: number) => (t: number) => k * (1 - t) ** 0.8 * (0.86 + 0.5 * t)
  blade(g, pts, W(0.36), t => 0.1 * (1 - t), [1, 0, 0.3 * s], t => (t > 0.7 ? 'muc' : 'trang'), { seg: 6 })
  blade(g, pts.map(([x, y, z]) => [x, y * 0.72 + 0.06, z + 0.09] as V3), W(0.2), 0.02, [1, 0, 0.3 * s], 'son', { seg: 4, line: 0.5 })
}

/** Row of red diamonds down the spine, the fox's version of a saw-tooth band. */
function ridge(g: Geo, s: Surf, us: number[], v: number, r: number) {
  for (const u of us) spot(g, s, [u, v], a => r / (Math.abs(Math.cos(a)) * 0.8 + Math.abs(Math.sin(a)) * 1.5), 'son', { seg: 8, line: 0.5 })
}

function hips(g: Geo) {
  skin(g, HIPS, 6, 12, 'trang', { cap0: 0.18, cap1: 0.16, capSeg: 1 })
  ridge(g, HIPS, [0.2, 0.48, 0.76], 0, 0.22)
}
function chest(g: Geo) {
  skin(g, CHEST, 6, 12, 'trang', { cap0: 0.18, cap1: 0.16, capSeg: 1 })
  ridge(g, CHEST, [0.24, 0.52, 0.8], 0, 0.22)
}
function neck1(g: Geo) {
  skin(g, NECK1, 3, 12, 'trang', { cap0: 0.2, cap1: 0.14, capSeg: 1 })
  ridge(g, NECK1, [0.8], 0, 0.19)
  // a collar of flame-shaped locks lies back over the shoulders
  for (let i = 0; i < 9; i++) {
    const v = 0.5 + (i - 4) * 0.105, p = NECK1(0.72, v), q = NECK1(0.4, v), n = normalAt(NECK1, 0.4, v), k = 1 - Math.abs(i - 4) * 0.05
    blade(g, [add(p, n, -0.05), add(q, n, 0.1), add(q, [n[0] * 0.2, -0.42 * k, n[2] * 0.2]), add(q, [n[0] * 0.24, -0.86 * k, n[2] * 0.36])],
      lock(0.19, 0.36, 0.6), 0.06, cross(n, [0, 1, 0]), t => (t > 0.6 ? 'caoSam' : 'trang'), { seg: 5, line: 0.7 })
  }
}
function neck2(g: Geo) { skin(g, NECK2, 3, 12, 'trang', { cap0: 0.12, cap1: 0.14, capSeg: 1 }); ridge(g, NECK2, [0.3], 0, 0.17) }

/** Limb bone hanging from its pivot along -y. */
const bone = (L: number, r: [number, number, number, number], bow = 0): Surf => loft([
  { p: [0, 0.06, 0], w: r[0], h: r[0] * 1.15 }, { p: [0, -L * 0.33, bow], w: r[1], h: r[1] * 1.15 },
  { p: [0, -L * 0.7, bow * 0.6], w: r[2], h: r[2] * 1.1 }, { p: [0, -L, 0], w: r[3], h: r[3] },
], [0, 0, 1])

const FRONT = { up: 0.98, low: 0.94, paw: 0.2 }
const HIND = { up: 0.96, low: 0.92, paw: 0.82 }
function thigh(g: Geo, hind: boolean, s: number) {
  const L = hind ? HIND.up : FRONT.up, B = hind ? bone(L, [0.42, 0.43, 0.27, 0.17], 0.07) : bone(L, [0.33, 0.3, 0.19, 0.14], 0.02)
  skin(g, B, 4, 9, 'trang', { cap0: 0.2, cap1: 0.12, capSeg: 1 })
  // the curl of the pig print, on the outside of the limb
  swirl(g, B, [hind ? 0.34 : 0.26, 0.25 * s], hind ? 0.42 : 0.31, 1.35, hind ? 0.15 : 0.12, 'son', { from: 2.6, hand: s as 1 | -1, line: 0.5, lift: 0.024 })
}
function shin(g: Geo, hind: boolean) {
  const L = hind ? HIND.low : FRONT.low, B = hind ? bone(L, [0.18, 0.155, 0.11, 0.1], -0.03) : bone(L, [0.145, 0.125, 0.095, 0.09])
  skin(g, B, 4, 7, u => (u > 0.5 ? 'caoSam' : 'trang'), { cap0: 0.1, cap1: 0.08, capSeg: 1 })
  // saw teeth where the stocking starts
  for (let i = 0; i < 4; i++) band(g, B, [[0.52, (i - 0.5) / 4], [0.3, i / 4]], [[0.52, (i + 0.5) / 4], [0.3, i / 4]], 'caoSam', { seg: 1, lift: 0.012, line: 0.5 })
}
function paw(g: Geo) {
  g.sphere(0.18, 7, 5, 'muc', { p: [0, 0.11, 0.1], s: [0.98, 0.68, 1.45], line: 0.8 })
  for (const x of [-0.09, 0, 0.09]) g.cone(0.035, 0.18, 4, 'bot', { p: [x, 0.07, 0.3], r: [1.9, 0, 0], line: 0.3 })
}
function hock(g: Geo) {
  const B = bone(HIND.paw - 0.06, [0.115, 0.1, 0.09, 0.095])
  skin(g, B, 3, 7, 'caoSam', { cap0: 0.09, capSeg: 1 })
  g.at([0, -HIND.paw, 0], paw)
}

/** One link of a tail, cut from the straight plume and moved to its own pivot. */
function tailLink(g: Geo, j: number) {
  const u0 = j / LINKS, u1 = (j + 1) / LINKS, last = j === LINKS - 1
  const S: Surf = (u, v) => { const p = TAIL(u0 + (u1 - u0) * u, v); return [p[0], p[1] - u0 * TAIL_LEN, p[2]] }
  const c = j >= LINKS - 2 ? 'caoSam' : 'caoLong', r = plumeAt(u1)
  skin(g, S, j < 2 ? 1 : 2, 8, c, { cap1: last ? 0.1 : r * 0.55, capSeg: 1 })
  for (const f of [0, 0.5]) {
    if (j < 4) stroke(g, S, [[0, f], [1, f]], () => 0.06 + 0.1 * plumeAt((u0 + u1) / 2) / 0.45, 'son', { seg: 1, lift: 0.016, line: 0.5 })
    if (j === 4) {
      // the ringed eye of the drum bands: circle, dot
      spot(g, S, [0.5, f], 0.35, 'son', { seg: 12, lift: 0.02, line: 0.6, from: 0.6 })
      spot(g, S, [0.5, f], 0.22, 'trang', { seg: 10, lift: 0.02, line: 0.3, from: 0.6 })
      spot(g, S, [0.5, f], 0.15, 'linh', { seg: 8, lift: 0.034, line: 0.3 })
    }
  }
  // two rows of licks sweep up the edges and give the plume its cut-paper outline
  if (j >= 2) for (const s of [1, -1]) {
    const w = plumeAt(lerp(u0, u1, 0.1)), k = last ? 0.6 : 1
    g.tris([s * w * 0.8, -0.12, 0, s * (w + 0.12 * k), LINK * 0.45, 0, s * w * 0.75, LINK * 0.5, 0,
      s * (w + 0.12 * k), LINK * 0.45, 0, s * (w * 0.92 + 0.15 * k), LINK * 1.05 * k, 0, s * w * 0.75, LINK * 0.5, 0], c, { line: 0.8 })
  }
}
/** Cold fox fire: a curled teardrop with two licks. It stands on its pivot. */
function flame(g: Geo) {
  const sway = (_x: number, y: number) => [0.1 * y, 0, 0.05 * y, y * 3.2] as [number, number, number, number]
  const B = loft([{ p: [0, -0.14, 0], w: 0.12, h: 0.1 }, { p: [0, 0.16, 0], w: 0.31, h: 0.24 }, { p: [0.05, 0.54, 0], w: 0.21, h: 0.16 }, { p: [-0.05, 0.98, 0], w: 0.09, h: 0.07 }, { p: [0.13, 1.36, 0], w: 0.01, h: 0.01 }], [0, 0, 1])
  skin(g, B, 5, 6, 'linh', { cap0: 0.06, capSeg: 1, anim: sway, line: 0.4 })
  for (const s of [1, -1]) blade(g, [[s * 0.14, 0.02, 0], [s * 0.42, 0.34, 0], [s * 0.3, 0.82, 0]], lock(0.11, 0.3, 0.7), 0, [0, 0, 1], 'linh', { seg: 3, anim: sway, line: 0.4 })
}

// ---------------------------------------------------------------- moves
const HIT = { can: ACT.can.hit, hoaLy: ACT.hoaLy.hit, phan: ACT.phanThan.hit }
const CAN = {
  z: [[0, 0], [0.26, -0.7], [HIT.can, 1.75, 'in'], [0.56, 1.6], [ACT.can.total, 0]],
  y: [[0, 0], [0.24, -0.85], [0.37, 0.05], [HIT.can, -0.3], [0.58, -0.3], [ACT.can.total, 0]],
  pitch: [[0, 0], [0.24, 0.2], [0.36, -0.2], [HIT.can, 0.16], [ACT.can.total, 0]],
  neck: [[0, 0], [0.26, -0.3], [HIT.can, 0.95, 'in'], [0.6, 0.8], [ACT.can.total, 0]],
  head: [[0, 0], [0.26, 0.2], [0.38, -0.95], [HIT.can, -0.5, 'in'], [0.6, -0.35], [ACT.can.total, 0]],
  jaw: [[0, 0], [0.18, 0], [0.37, 1.05], [HIT.can, 0, 'in'], [0.6, 0.12], [ACT.can.total, 0]],
  ear: [[0, 0], [0.2, 1], [0.55, 1], [ACT.can.total, 0]],
  lean: [[0, 0], [0.26, -0.35], [HIT.can, 0.75], [ACT.can.total, 0]],
  spread: [[0, 0], [0.26, 0.05], [HIT.can, -0.55], [ACT.can.total, 0]],
  reach: [[0, 0], [0.26, 0.35], [HIT.can, 1.25, 'in'], [0.6, 1.1], [ACT.can.total, 0]],
  lift: [[0, 0], [0.26, 0], [0.38, 0.7], [HIT.can, 0.05, 'in'], [ACT.can.total, 0]],
} satisfies Record<string, Track>
const LY = {
  sit: [[0, 0], [0.34, 1], [0.6, 1], [0.74, 0.35, 'in'], [ACT.hoaLy.total, 0]],
  neck: [[0, 0], [0.4, -0.5], [0.58, -0.6], [HIT.hoaLy, 0.55, 'in'], [0.86, 0.45], [ACT.hoaLy.total, 0]],
  head: [[0, 0], [0.4, -0.25], [0.58, -0.35], [HIT.hoaLy, 0.2, 'in'], [ACT.hoaLy.total, 0]],
  jaw: [[0, 0], [0.45, 0.1], [HIT.hoaLy, 0.75, 'in'], [0.9, 0.55], [ACT.hoaLy.total, 0]],
  lean: [[0, 0], [0.36, 0.1], [0.57, 0.42], [HIT.hoaLy, -0.95, 'in'], [0.82, -1.05, 'out'], [ACT.hoaLy.total, 0]],
  spread: [[0, 0], [0.38, 0.3], [0.57, 0.34], [HIT.hoaLy, 0.1], [ACT.hoaLy.total, 0]],
  tip: [[0, 0], [0.38, -0.25], [0.57, -0.75], [HIT.hoaLy, 1.35, 'in'], [0.84, 1.15], [ACT.hoaLy.total, 0]],
  blaze: [[0, 0], [0.3, 0.4], [0.58, 0.8], [0.64, 0.85], [HIT.hoaLy + 0.02, -1, 'in'], [0.86, -1], [ACT.hoaLy.total, 0]],
} satisfies Record<string, Track>
const PHAN = {
  whirl: [[0, 0], [0.2, 0.55], [0.36, 1], [0.56, 1], [HIT.phan + 0.12, 0.1, 'out'], [0.9, 0]],
  yaw: [[0, 0], [0.12, -0.5], [HIT.phan, TAU * 1.75, 'in'], [0.86, TAU * 2, 'out']],
  y: [[0, 0], [0.16, -0.55], [0.5, 0.85], [HIT.phan + 0.06, -0.3], [ACT.phanThan.total, 0]],
  flare: [[0, 0], [0.5, 0], [HIT.phan + 0.06, 0.45], [ACT.phanThan.total, 0]],
  blaze: [[0, 0], [0.45, 0.5], [HIT.phan, 0.7], [0.8, 0.2], [ACT.phanThan.total, 0]],
  tuck: [[0, 0], [0.3, 1], [0.52, 1], [HIT.phan + 0.06, 0], [1, 0]],
} satisfies Record<string, Track>

const JOINTS = ['y', 'z', 'pitch', 'roll', 'yaw', 'flex', 'sit', 'neck', 'head', 'hyaw', 'hroll', 'jaw', 'ear', 'lean', 'spread', 'tip', 'droop', 'whirl', 'blaze', 'reach', 'lift', 'tuck', 'shake'] as const
type Joint = (typeof JOINTS)[number]

const X = new THREE.Vector3(1, 0, 0), FWD = new THREE.Vector3(0, 0, 1)

export function makeHoTinh(): BossPuppet {
  const hide = new Hide(), group = new THREE.Group(), body = new THREE.Group()
  group.add(body)
  const part = (f: (g: Geo) => void, parent: THREE.Object3D, p?: V3) => { const g = new Geo(); f(g); return hide.mesh(g, parent, p) }

  const mHips = part(hips, body), mChest = part(chest, body), mWaist = part(g => skin(g, WAIST, 2, 12, 'trang'), body)
  const mNeck1 = part(neck1, mChest, [0, 0.24, 0.52]), mNeck2 = part(neck2, mNeck1, [0, 0.7, 0]), mHead = part(mask, mNeck2, [0, 0.62, 0.12])
  const mJaw = part(jaw, mHead, [0, -0.15, 0.3]), mEars = [1, -1].map(s => part(g => ear(g, s), mHead, [s * 0.36, 0.32, -0.08]))
  mHead.scale.setScalar(1.24)

  interface Leg { hind: boolean; s: number; root: THREE.Mesh; socket: THREE.Vector3; a: THREE.Mesh; b: THREE.Mesh; c: THREE.Mesh; phase: [number, number]; z: number }
  const legs: Leg[] = []
  for (const hind of [false, true]) for (const s of [1, -1]) {
    const a = part(g => thigh(g, hind, s), body), b = part(g => shin(g, hind), body), c = part(hind ? hock : paw, body)
    const i = legs.length
    legs.push({
      hind, s, root: hind ? mHips : mChest, socket: hind ? new THREE.Vector3(s * 0.4, -0.02, -0.12) : new THREE.Vector3(s * 0.42, -0.24, 0.16), a, b, c,
      // phase in the trot (diagonal pairs) and in the gallop (hind pair, then fore pair)
      phase: [[0, 0.5, 0.5, 0][i], [0.52, 0.62, 0, 0.1][i]], z: hind ? -1.5 : 1.12,
    })
  }

  const links = Array.from({ length: LINKS }, (_, j) => { const g = new Geo(); tailLink(g, j); return hide.inst(g, TAILS, body) })
  const gf = new Geo(); flame(gf)
  const flames = hide.inst(gf, TAILS, body)

  // ---- state that lives between frames
  const pose = new Pose<Joint>(JOINTS), stand = new Stand()
  let act = '', held = false, clock = 0, gait = 0, run = 0, wind = 0, t = 0, away = 0, tilt = 0.6
  const lit = new Float32Array(TAILS), lag = new Float32Array(TAILS)

  const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), pole = new THREE.Vector3(), dir = new THREE.Vector3(), nrm = new THREE.Vector3(), radial = new THREE.Vector3()
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), bx = new THREE.Vector3(), bz = new THREE.Vector3()

  const placeLegs = (p: Record<Joint, number>, g: number, r: number) => {
    for (const L of legs) {
      L.root.updateMatrix()
      v0.copy(L.socket).applyMatrix4(L.root.matrix)
      // where this foot is in its stride: on the ground it slides back exactly as fast as the body moves on
      const duty = lerp(0.52, 0.36, r), swing = lerp(1.35, 1.9, r)
      const f = (((gait + lerp(L.phase[0], L.phase[1], r)) % 1) + 1) % 1, down = f < duty
      const w = down ? 1 - (2 * f) / duty : -1 + 2 * smooth(duty, 1, f)
      const up = down ? 0 : Math.sin(((f - duty) / (1 - duty)) * Math.PI)
      let z = L.z + w * duty * swing * g + (L.hind ? p.sit * 0.95 : p.reach + p.sit * 0.1), y = up * lerp(0.42, 0.62, r) * g + (L.hind ? 0 : p.lift)
      z = lerp(z, L.hind ? -0.5 : 0.5, p.tuck); y += p.tuck * (0.9 + p.y)
      const x = L.s * (L.hind ? 0.44 : 0.38) * (1 + p.sit * 0.35 + p.shake * 0.5)
      // hind foot: the hock stands behind the toes; sitting lays it flat
      const pawL = L.hind ? HIND.paw : FRONT.paw, tilt = L.hind ? lerp(0.32, 1.42, p.sit) + up * 0.55 * g + p.tuck * 0.7 : up * 0.9 * g + p.tuck
      v1.set(x, y + Math.cos(tilt) * pawL, z - Math.sin(tilt) * pawL)
      pole.set(L.s * 0.12, 0, L.hind ? 1 : -1)
      const S = L.hind ? HIND : FRONT, k = elbow(v0, v1, S.up, S.low, pole, v2)
      L.a.position.copy(v0); L.b.position.copy(v2); L.c.position.copy(v1)
      aim(L.a, dir.subVectors(v0, v2), FWD); aim(L.b, dir.subVectors(v2, v1), FWD)
      L.a.scale.y = L.b.scale.y = Math.max(1, k)
      if (L.hind) { L.c.rotation.set(tilt, 0, 0) } else { L.c.position.y -= pawL * Math.cos(tilt); L.c.position.z += pawL * Math.sin(tilt); L.c.rotation.set(up * 0.7 * g + p.tuck, 0, 0) }
    }
  }

  const placeTails = (p: Record<Joint, number>, dt: number, stage: number, speed: number, turn: number) => {
    // the camera is always to the south and above: the wheel leans back or forward to show its face or its back, never its edge
    const c0 = Math.cos(group.rotation.y)
    away = c0 < -0.42 ? 1 : c0 > -0.18 ? 0 : away
    tilt = damp(tilt, away ? -0.5 : 0.62, 3.2, dt)
    const lean = tilt + p.lean, half = 1.72 * (1 + p.spread)
    mHips.updateMatrix()
    v0.set(0, 0.2, -0.62).applyMatrix4(mHips.matrix)
    const cl = Math.cos(lean), sl = Math.sin(lean)
    nrm.set(0, sl, cl)
    for (let i = 0; i < TAILS; i++) {
      const e = (i - (TAILS - 1) / 2) / ((TAILS - 1) / 2), wild = 1 + stage * 0.45, h = hash1(i * 3.1)
      lag[i] = damp(lag[i], turn, 3 + h * 2, dt)
      v1.set(e * 0.17, 0.12 - Math.abs(e) * 0.12, 0).add(v0)
      for (let j = 0; j < LINKS; j++) {
        const u = (j + 0.5) / LINKS, wave = Math.sin(clock * 1.0 - j * 0.62 + i * 1.7), slow = Math.sin(clock * 0.43 + i * 2.3)
        const phi = e * half * (1 + 0.05 * slow) + (wave * 0.13 * wild + slow * 0.05) * u - lag[i] * 0.16 * u + p.shake * 0.1 * Math.sin(clock * 9 + i)
        const th = lerp(-1.25, 0.1, smooth(0, 0.42, u)) + p.tip * u * u * 1.25 + Math.sin(clock * 0.8 - j * 0.5 + i * 0.9) * 0.1 * wild * u - speed * 0.07 * u - p.droop * (0.5 + 1.5 * u)
        const c = Math.cos(th), s = Math.sin(th)
        radial.set(Math.sin(phi), Math.cos(phi) * cl, -Math.cos(phi) * sl)
        dir.copy(radial).multiplyScalar(c).addScaledVector(nrm, s)
        bz.copy(nrm).multiplyScalar(c).addScaledVector(radial, -s)
        if (p.whirl > 0.001) {
          // inside the whirl every tail is one blade of a spinning top
          const a = (i / TAILS) * TAU + clock * 0.4 + u * 2.3, el = 0.35 + u * 0.75
          pole.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el))
          dir.lerp(pole, p.whirl).normalize()
          pole.set(-Math.sin(a) * Math.sin(el), Math.cos(el), -Math.cos(a) * Math.sin(el))
          bz.lerp(pole, p.whirl)
        }
        // a tail that comes down lies along the ground
        const low = (0.24 - v1.y) / LINK
        if (dir.y < low) { dir.y = 0; dir.normalize().multiplyScalar(Math.sqrt(1 - Math.min(low * low, 0.9))); dir.y = clamp(low, -0.95, 0.95) }
        bx.crossVectors(dir, bz).normalize(); bz.crossVectors(bx, dir)
        M.makeBasis(bx, dir, bz).setPosition(v1)
        links[j].setMatrixAt(i, M)
        v1.addScaledVector(dir, LINK)
      }
      // fire: three tails burn at first, then six, then all nine
      const on = [4, 1, 7, 3, 5, 0, 8, 2, 6].indexOf(i) < 3 + stage * 3 ? 1 : 0
      lit[i] = damp(lit[i], on, 3, dt)
      const k = Math.max(0.02, (0.34 + 0.76 * lit[i]) * (1 + p.blaze) * (0.92 + 0.12 * Math.sin(clock * 6 + i * 2)) + (p.blaze > 0 ? p.blaze * 0.5 : 0))
      // flames stand up even when the tail does not
      dir.lerp(radial.set(0, 1, 0), 0.45).normalize()
      bx.crossVectors(dir, bz).normalize(); bz.crossVectors(bx, dir)
      M.makeBasis(bx, dir, bz); q.setFromRotationMatrix(M)
      flames.setMatrixAt(i, M.compose(v1.addScaledVector(dir, -0.08), q, sc.setScalar(k)))
    }
    for (const l of links) l.instanceMatrix.needsUpdate = true
    flames.instanceMatrix.needsUpdate = true
  }

  const poseBody = (p: Record<Joint, number>, breath: number) => {
    body.position.set(0, 0, p.z)
    body.rotation.set(0, p.yaw, p.roll * 0.25)
    const hy = 2.14 + p.y - p.sit * 0.98, cy = 2.16 + p.y + p.sit * 0.2
    mHips.position.set(0, hy + Math.sin(p.pitch) * 0.8, -1.36 + p.sit * 0.4)
    mHips.rotation.set(-p.flex * 0.9 + p.pitch * 0.5 - p.sit * 0.75, 0, p.roll)
    mChest.position.set(0, cy - Math.sin(p.pitch) * 1.0 + breath * 0.02, 1.06)
    mChest.rotation.set(p.flex * 0.7 + p.pitch - p.sit * 0.32, p.hyaw * 0.15, p.roll * 0.8)
    mChest.updateMatrix(); mHips.updateMatrix()
    // the waist is a strut between the two
    v0.set(0, 0, 0.66).applyMatrix4(mHips.matrix); v1.set(0, 0, -0.76).applyMatrix4(mChest.matrix)
    mWaist.position.copy(v0).add(v1).multiplyScalar(0.5)
    dir.subVectors(v1, v0)
    const L = dir.length()
    mWaist.quaternion.setFromUnitVectors(FWD, dir.normalize())
    mWaist.scale.set(1, 1, (L + 0.2) / 1)
    const nod = p.sit * 0.3 - p.pitch * 0.6 - p.flex * 0.5
    mNeck1.rotation.set(0.86 + p.neck * 0.7 + nod, 0, p.hyaw * -0.12)
    mNeck2.rotation.set(-0.42 + p.neck * 0.45, p.hyaw * 0.35, 0)
    mHead.rotation.set(-0.3 + p.head, p.hyaw * 0.65, p.hroll)
    mJaw.rotation.x = 0.03 + p.jaw * 0.72
    mEars.forEach((m, i) => m.rotation.set(-p.ear * 0.95 - 0.1, 0, (i ? 1 : -1) * (0.3 + p.ear * 0.25)))
  }

  const muzzle: BossPuppet = {
    group, height: 5,
    update(dt, e: Enemy) {
      t += dt
      stand.step(dt, e); stand.apply(group, e)
      const still = e.stun > 0 || e.bound > 0
      const changed = e.act !== act || still !== held
      act = e.act; held = still
      const g = pose.goal
      for (const k of JOINTS) g[k] = 0

      // ---- walking: trot, and a gallop once she hurries
      const moving = smooth(0.15, 1.2, e.speed) * (e.act || still ? 0 : 1)
      wind = damp(wind, moving, 7, dt)
      run = damp(run, smooth(3.1, 3.9, e.speed + e.stage * 0.25), 3, dt)
      const stride = lerp(2.6, 3.9, run)
      gait += (Math.max(e.speed, 0.4) / stride) * dt * wind
      clock += dt * (2.5 + e.stage * 0.9 + run * 1.5 + (e.act ? 2 : 0))
      const ph = gait * TAU
      g.y = wind * lerp(0.07 * Math.cos(ph * 2), 0.26 * Math.sin(ph + 0.9), run)
      g.pitch = wind * run * 0.13 * Math.sin(ph + 2.4)
      g.flex = wind * run * 0.36 * Math.sin(ph - 0.5) + 0.05
      g.neck = wind * (0.12 + run * (0.42 - 0.14 * Math.sin(ph + 0.4)))
      g.head = wind * (-0.05 + run * (-0.4 + 0.12 * Math.sin(ph + 0.4)))
      g.lean = wind * (0.1 + run * 0.5); g.spread = wind * (-0.06 - run * 0.22)
      g.roll = clamp(stand.turn * -0.07, -0.2, 0.2) * wind
      g.hyaw = clamp(stand.turn * 0.25, -0.5, 0.5)
      g.ear = wind * run * 0.4
      // ---- standing: breath, a head that tilts and holds, like something listening
      const idle = 1 - wind, tick = t * 0.31 + e.seed * 7, beat = tick % 1, side = hash1(Math.floor(tick)) - 0.5
      if (!e.act && !still) {
        const hold = smooth(0.08, 0.13, beat) * (1 - smooth(0.62, 0.74, beat))
        g.hroll += idle * hold * side * 0.95; g.hyaw += idle * hold * side * 0.9
        g.neck += idle * 0.07 * Math.sin(t * 1.1); g.head += idle * -0.05 * Math.sin(t * 1.1 - 0.8)
      }

      if (e.act === 'can') {
        const k = e.actT, T = CAN
        g.z = key(k, T.z); g.y = key(k, T.y); g.pitch = key(k, T.pitch); g.neck = key(k, T.neck); g.head = key(k, T.head); g.jaw = key(k, T.jaw)
        g.ear = key(k, T.ear); g.lean = key(k, T.lean); g.spread = key(k, T.spread); g.reach = key(k, T.reach); g.lift = key(k, T.lift); g.tip = -0.3 * key(k, T.ear)
      } else if (e.act === 'hoaLy') {
        const k = e.actT, T = LY
        g.sit = key(k, T.sit); g.neck = key(k, T.neck); g.head = key(k, T.head); g.jaw = key(k, T.jaw)
        g.lean = key(k, T.lean); g.spread = key(k, T.spread); g.tip = key(k, T.tip); g.blaze = key(k, T.blaze); g.ear = g.sit * 0.5
      } else if (e.act === 'phanThan') {
        const k = e.actT, T = PHAN
        g.whirl = key(k, T.whirl); g.yaw = key(k, T.yaw); g.y = key(k, T.y); g.spread = key(k, T.flare); g.blaze = key(k, T.blaze); g.tuck = key(k, T.tuck)
        g.neck = g.tuck * 0.9; g.head = g.tuck * 0.5; g.ear = g.tuck
      }
      if (e.bound > 0) {
        // braced against the chains: long pulls with a tremble on top
        const pull = Math.sin(t * 4.2), hard = Math.max(0, pull), tremble = Math.sin(t * 47) * 0.5 + Math.sin(t * 31) * 0.5
        g.y = -0.55 + hard * 0.12; g.z = -hard * 0.3; g.pitch = 0.12 - hard * 0.3 + tremble * 0.015; g.roll = Math.sin(t * 2.6) * 0.12 + tremble * 0.02
        g.neck = -0.35 + hard * 0.5; g.head = -0.3 - hard * 0.4; g.hyaw = Math.sin(t * 3.1) * 0.7; g.jaw = 0.35 + hard * 0.5; g.ear = 1
        g.spread = -0.68; g.lean = 0.35 - hard * 0.25; g.shake = 1; g.tip = -0.35
      } else if (e.stun > 0) {
        g.y = -0.35; g.roll = Math.sin(t * 2.3) * 0.16; g.pitch = 0.1; g.neck = 0.5 + Math.sin(t * 2.3 + 1) * 0.12; g.head = 0.15; g.hroll = Math.sin(t * 2.3 + 0.7) * 0.5
        g.jaw = 0.25; g.ear = 0.8; g.droop = 0.55; g.spread = -0.12; g.blaze = -0.7
      }
      pose.step(dt, changed)
      const p = pose.now
      poseBody(p, Math.sin(t * 2.1))
      placeLegs(p, wind, run)
      placeTails(p, dt, e.stage, e.speed * wind, stand.turn)
      hide.set(flashOf(e.hurtT), 0, clock * 2.4)
    },
    die(dt, k) {
      t += dt; clock += dt * lerp(5, 1, k)
      const g = pose.goal, fall = smooth(0.14, 0.42, k), cry = smooth(0, 0.1, k) * (1 - fall)
      for (const j of JOINTS) g[j] = 0
      g.neck = -0.6 * cry + 0.75 * fall; g.head = -0.7 * cry + 0.2 * fall; g.jaw = 1.1 * cry + 0.3 * fall; g.ear = 1
      g.y = 0.2 * cry - 1.75 * fall; g.roll = 1.35 * fall; g.sit = 0.25 * fall; g.spread = 0.2 * cry - 0.12 * fall; g.droop = 0.12 * fall; g.lean = (1.5 - tilt) * fall
      g.blaze = 0.7 * cry - fall
      pose.step(dt, act !== 'chet')
      act = 'chet'
      poseBody(pose.now, 0)
      placeLegs(pose.now, 0, 0)
      placeTails(pose.now, dt, 2, 0, 0)
      group.position.y -= dt * smooth(0.5, 1, k) * 0.5
      hide.set(0.45 * cry, k < 0.4 ? 0 : lerp(0.16, 0.86, (k - 0.4) / 0.6), clock * 2)
    },
  }
  return muzzle
}
