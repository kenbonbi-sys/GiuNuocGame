/**
 * The army of the Nguyên, after the men in the painted scrolls of the thirteenth century, and what gets up at night from
 * those nobody brought in. Wooden toys like our villagers (people.ts), but cold: blue cloth, iron, leather.
 *
 * They are looked at from high above and thirty pixels tall, so each has one thing of its own to be known by:
 *   bo    round iron hat, round shield, slanting spear        cung  pale coat, fur hat, the bow like a wing
 *   ky    long pale horse, lance with a pennon                khien a bar of a shield before a block of iron
 *   xe    a roof that walks                                   nem   a mast that walks
 *   phap  tall dark cone and a staff that glows               xac.. ash green, one arm out, eyes alight
 * Near, far and fallen are cut from the same numbers and painted from the same `Dress`, so that a soldier may change from
 * one to the other in the middle of a step.
 */
import * as THREE from 'three'
import { Geo } from '../../render/geo.ts'
import type { PalName } from '../../render/palette.ts'
import { TAU } from '../../core/math.ts'
import { bead as bead8, rod } from '../../models/world/kit.ts'
import { spot } from '../../models/world/people.ts'
import { blade, limb, sheet as sheet0, skin, type Anim, type Paint, type Ring, type SkinOpts } from '../../models/swarm/shape.ts'
import type { BossKind, FoeKind } from '../core/types.ts'
import type { FoeModel, V3 } from './types.ts'
import { BEASTS, BIG } from './beasts.ts'

type Kind = Exclude<FoeKind, BossKind>
/** ink weight of everything here */
const line = 0.3
const PI = Math.PI

// ------------------------------------------------------------------ small tools

/** Skin over rings that stand on one another: side 0 is the back, half way round the front. */
export const shell = (g: Geo, rings: Ring[], c: PalName, o: SkinOpts = {}) => skin(g, rings, c, { side: [1, 0, 0], line, ...o })
export const arm = (g: Geo, path: V3[], r: number[], c: PalName, sides: number, anim?: Anim, paint?: Paint, cap?: SkinOpts['cap']) => skin(g, limb(path, r), c, { sides, line, anim, paint, cap })
export const stick = (g: Geo, a: V3, b: V3, r: number, c: PalName, anim?: Anim, n = 4) => rod(g, a, b, r, r, n, c, { line, anim })
export const bead = (g: Geo, p: V3, r: number, c: PalName, anim?: Anim, s?: V3) => bead8(g, p, r, c, { line, anim, s })
export const tris = (g: Geo, t: number[], c: PalName, anim?: Anim) => g.tris(t, c, { line, anim })
export const along = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** Rings joined into one skin, coloured row by row. */
export const skinned = (g: Geo, rings: Ring[], c: PalName, anim?: Anim, row?: (i: number) => PalName) => skin(g, rings, c, { side: [1, 0, 0], sides: 9, line, anim, cap: [undefined, 0.02], paint: row && (i => row(i)) })
/** Leaf of a spear, spike of a helmet: thin at both ends, eight faces. */
export const point = (g: Geo, a: V3, b: V3, w: number, c: PalName, anim?: Anim, thick = 0.45, sides = 4) =>
  skin(g, [[...a, 0], [...along(a, b, 0.34), w, w * thick], [...b, 0]] as Ring[], c, { sides, line, anim, flat: true })
/**
 * Puts something down at `p`, turned by `r`, and hands on the motion of that spot in its own terms, so that a shield goes
 * wherever the arm goes and does not swing about by itself.
 */
export function held(g: Geo, p: V3, r: V3, anim: Anim | undefined, f: (g: Geo, a: Anim | undefined) => void) {
  let still: Anim | undefined
  if (anim) {
    const m = anim(...p), v = new THREE.Vector3(m[0], m[1], m[2]).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)).invert())
    still = () => [v.x, v.y, v.z, m[3]]
  }
  g.at(p, q => f(q, still), r)
}
/** A flat plate of `n` corners round `p`, turned by r. */
export function disc(g: Geo, p: V3, r: V3, R: number, n: number, c: PalName, anim?: Anim, from = 0, to = n) {
  const t: number[] = []
  for (let i = from; i < to; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; t.push(0, 0, 0.05, Math.cos(a) * R, Math.sin(a) * R, 0, Math.cos(b) * R, Math.sin(b) * R, 0) }
  held(g, p, r, anim, (q, a) => tris(q, t, c, a))
}

// ------------------------------------------------------------------ how they walk

export const HIP = 0.55, HEAD = 1.31
export interface Walk { leg(s: number): Anim; skirt: Anim; top: Anim; arm: Anim }
/** Soldiers: even, brisk. `a` is the swing of a foot. */
export const march = (a: number): Walk => ({
  leg: s => (_x, y) => { const k = Math.max(0, (HIP - y) / HIP); return [0, a * 0.22 * k, a * k * s, 0] },
  skirt: (x, y) => [0, 0, a * 0.5 * Math.max(0, (HIP - y) / HIP) * Math.sign(x), 0],
  top: () => [0, a * 0.1, 0, PI / 2],
  arm: (_x, y) => [0, a * 0.12, a * 0.1 * y, PI / 2 + 0.4],
})
/** The risen: one leg steps, the other is dragged after it, and the whole man rolls over the good one. */
const drag = (a: number): Walk => ({
  leg: s => (_x, y) => { const k = Math.max(0, (HIP - y) / HIP); return s > 0 ? [0, a * 0.3 * k, a * k, 0] : [a * 0.12 * k, 0, -a * 0.45 * k, -0.7] },
  skirt: (x, y) => { const k = Math.max(0, (HIP - y) / HIP); return [a * 0.1, 0, a * (x > 0 ? 0.5 : -0.25) * k, 0] },
  top: (_x, y) => { const h = Math.max(0, y - HIP); return [0.11 * h + 0.02, -0.02, 0.07 * h, 0.6] },
  arm: (_x, y, z) => { const h = Math.max(0, y - HIP); return [0.11 * h + 0.02, 0.1 * Math.max(0, z), 0.07 * h, 0.6] },
})
/** Sits still: for what lies on the ground. */
export const none: Walk = { leg: () => () => [0, 0, 0, 0], skirt: () => [0, 0, 0, 0], top: () => [0, 0, 0, 0], arm: () => [0, 0, 0, 0] }

// ------------------------------------------------------------------ what they wear

export type Hat = 'non' /* ours: the leaf hat of the fields */ | 'dau' /* a soldier's little one, lacquered, with a tassel */ | 'khan' /* cloth wound round the head */ | 'bui' /* hair in a knot, a band */ | 'mu' /* round helmet with a plume */ | 'chim' /* band and feathers */
  | 'bat' /* iron bowl */ | 'chop' /* spire with cheek plates */ | 'long' /* felt and fur */ | 'phap' | 'tran' /* bare, two braids */ | 'gi' /* half a rusted helmet */
export interface Dress {
  coat: PalName; trim: PalName; belt: PalName; low: PalName; boot: PalName; skin: PalName
  hat: Hat
  /** ours: the hat, its band; bare arms; a skirt of another colour than the coat */
  hatC?: PalName; bandC?: PalName; bare?: boolean; skirt?: PalName
  /** no seams that show */
  plain?: boolean
  /** under plates */
  sleeve?: PalName
  /** iron scales instead of cloth, by row and side */
  plate?: Paint
  /** hem in rags, eyes alight */
  dead?: boolean
}
const old: Paint = (i, j, h) => { const k = (i * 7 + j * 5 + h * 2) % 11; return k < 3 ? 'datDam' : k === 7 ? 'datSam' : 'sat' }
const DRESS = {
  bo: { coat: 'lam', trim: 'lamSam', belt: 'dai', low: 'goSam', boot: 'dai', skin: 'daNguoi', hat: 'bat' },
  cung: { coat: 'chamNhat', trim: 'cham', belt: 'dai', low: 'cham', boot: 'dai', skin: 'daNguoi', hat: 'long' },
  ky: { coat: 'lam', trim: 'lamSam', belt: 'dai', low: 'lamSam', boot: 'toc', skin: 'daNguoi', hat: 'bat' },
  khien: { coat: 'sat', trim: 'lamSam', belt: 'dai', low: 'lamSam', boot: 'toc', skin: 'daNguoi', hat: 'chop', plate: i => (i % 2 ? 'sat' : 'thep') },
  phap: { coat: 'tham', trim: 'toc', belt: 'dai', low: 'tham', boot: 'toc', skin: 'daNguoi', hat: 'phap' },
  xac: { coat: 'xacVai', trim: 'lamSam', belt: 'dai', low: 'xacVai', boot: 'xacThit', skin: 'xacThit', hat: 'tran', dead: true },
  xacKy: { coat: 'xacVai', trim: 'lamSam', belt: 'dai', low: 'xacVai', boot: 'xacThit', skin: 'xacThit', hat: 'gi', dead: true },
  xacGiap: { coat: 'sat', trim: 'xacVai', belt: 'dai', low: 'xacVai', boot: 'xacThit', skin: 'xacThit', hat: 'gi', plate: old, dead: true },
} satisfies Record<string, Dress>

export interface Pose {
  /** elbow and hand; the right side of a man who looks to +z is at -x */
  right: [V3, V3]; left: [V3, V3]
  /** whole trunk forward and sideways, then the head on top of it */
  lean?: number; roll?: number; nod?: number; tilt?: number
  /** broader than others */
  wide?: number
  ride?: boolean
  robe?: boolean
}
/** Runs `f` in the space of the trunk, which bends at the hips. What a hand holds belongs in here too. */
const trunk = (g: Geo, o: Pose, f: (g: Geo) => void) => g.at([0, HIP, 0], q => q.at([0, -HIP, 0], f), [o.lean ?? 0, 0, o.roll ?? 0])
const skull = (g: Geo, o: Pose, w: Walk, f: (g: Geo, w: Walk) => void) => held(g, [0, HEAD - 0.22, 0], [o.nod ?? 0, 0, o.tilt ?? 0], w.top, (q, a) => q.at([0, 0.22, 0], r => f(r, { ...w, top: a! })))

/** The near figure is cut twice: the man without his right arm, and the arm with what it holds, which strikes by itself. */
let cut: 'body' | 'arm' = 'body'

// ------------------------------------------------------------------ near

/** Straight or straddling legs in felt boots. */
function legs(g: Geo, d: Dress, o: Pose, w: Walk) {
  for (const s of [1, -1]) {
    const go = w.leg(s), k = o.wide ?? 1
    if (o.ride) arm(g, [[s * 0.2, HIP, 0.06], [s * 0.41, 0.34, 0.2], [s * 0.42, 0.04, 0.08], [s * 0.44, -0.16, 0.26]], [0.14, 0.14, 0.11, 0.07], d.low, 4, w.top, i => (i > 1 ? d.boot : d.low), [undefined, 0.05])
    else shell(g, [[s * 0.14 * k, 0, 0.05, 0.1, 0.16], [s * 0.14 * k, 0.1, 0.03, 0.1, 0.14], [s * 0.14 * k, 0.24, 0, 0.09, 0.09], [s * 0.13 * k, 0.5, 0, 0.11, 0.11]], d.low, { sides: 6, anim: go, paint: i => (i < 2 ? d.boot : d.low) })
  }
}

function coat(g: Geo, d: Dress, o: Pose, w: Walk) {
  const k = o.wide ?? 1, n = o.ride ? 8 : 12, foot = o.robe ? 0.03 : o.ride ? 0.36 : 0.29, R = o.robe ? 0.43 : o.ride ? 0.4 : 0.37
  const hem = (y: number, r: number): Ring => [0, y, 0, r * k, r * k * 0.94]
  // the quilting is sewn in long seams, darker in the seam; the coat closes at the front
  const own = d.skirt ?? d.coat, seams: Paint = (i, j) => (i === 0 && !d.dead ? d.trim : j === n / 2 ? d.trim : d.plate ? d.plate(i, j, 0) : j % 3 === 0 && !d.plain ? d.trim : own)
  shell(g, d.dead ? [hem(0.4, R * 0.95), hem(0.64, 0.255)] : [hem(foot, R), hem(foot + 0.07, R * 0.98), hem(0.64, 0.255)], d.coat, { sides: n, anim: w.skirt, paint: seams })
  if (d.dead) for (let j = 0; j < n; j++) {
    const at = (q: number, y: number, r: number) => { const a = ((q - 0.5) / n) * TAU; return [Math.sin(a) * r * k, y, -Math.cos(a) * r * k] }
    tris(g, [...at(j, 0.4, R * 0.95), ...at(j + 1, 0.4, R * 0.95), ...at(j + 0.4, 0.17 + ((j * 5) % 7) * 0.026, R)], j % 3 ? d.coat : d.trim, w.skirt)
  }
}

function chest(g: Geo, d: Dress, o: Pose, w: Walk, whole = false) {
  const k = o.wide ?? 1, S = o.ride ? 7 : 9, front = S >> 1
  // it reaches down into the coat, so that nothing gapes when he bends
  const rows: Ring[] = [[0, 0.5, 0, 0.24 * k, 0.22], [0, 0.71, 0, 0.262 * k, 0.235], [0, 0.82, 0, 0.29 * k, 0.25], [0, 0.95, 0, 0.29 * k, 0.24], [0, 1.05, 0, 0.21 * k, 0.18], [0, 1.1, 0, 0.12, 0.12]]
  if (cut === 'body') shell(g, d.plate ? rows : rows.filter((_, i) => i !== 2), d.coat, { sides: S, anim: w.top, paint: (i, j, h) => (i === 0 ? d.belt : d.plate ? d.plate(i, j, h) : j === front + (i > 1 ? 1 : 0) || (d.dead && (i + j) % 4 === 0) ? d.trim : d.coat) })
  // sleeve, cuff, fist
  for (const [s, [e, f]] of [[-1, o.right], [1, o.left]] as const) {
    if (whole ? cut === 'arm' : (s < 0) !== (cut === 'arm')) continue
    const cuff = along(e, f, 0.62), wide = o.robe ? 1.9 : 1
    arm(g, [[s * 0.23 * k, 0.99, 0], e, cuff, along(e, f, 0.86)], [0.11, 0.1, 0.09 * wide, 0.085 * wide], d.coat, o.ride ? 4 : 5, w.arm, i => (d.bare ? d.skin : i === 2 ? (d.dead ? d.skin : d.trim) : d.plate ? d.sleeve ?? 'lamSam' : d.coat))
    bead(g, f, 0.1, d.skin, w.arm)
    if (d.plate) shell(g, [[s * 0.33 * k, 0.83, 0, 0.15, 0.17], [s * 0.27 * k, 0.99, 0, 0.12, 0.15], [s * 0.2 * k, 1.07, 0, 0.03, 0.05]], 'thep', { sides: 6, anim: w.top, paint: (i, j, h) => d.plate!(i + 1, j, h) })
  }
}

/** Leather or scales hanging from the helmet, open at the face. */
function nape(g: Geo, c1: PalName, c2: PalName, anim: Anim, open = 2.25, cols = 7, low = -0.29, torn = 0) {
  const at = (r: number, y: number, t = 0) => Array.from({ length: cols + 1 }, (_, i): V3 => { const a = PI + (i / cols * 2 - 1) * open; return [Math.sin(a) * r, y + t * ((i * 3) % 4), Math.cos(a) * r - 0.01] })
  sheet0(g, [at(0.41, low, torn), at(0.365, low / 2), at(0.325, 0.09)], c1, { line, anim, paint: i => (i ? c2 : c1) })
}

function head(g: Geo, d: Dress, w: Walk, few = false) {
  const anim = w.top, bare = d.hat === 'tran' || d.hat === 'gi'
  shell(g, [[0, -0.27, 0.03, 0.11, 0.11], [0, -0.19, 0.02, 0.215, 0.21], [0, -0.04, 0.005, 0.285, 0.28], [0, 0.12, 0, 0.28, 0.275], ...(bare ? [[0, 0.24, 0, 0.18, 0.18], [0, 0.295, 0, 0.03, 0.03]] as Ring[] : [])], d.skin, { sides: 8, cap: [0.01, undefined], anim })
  for (const s of [1, -1]) {
    if (d.dead) { if (!few) spot(g, [s * 0.12, 0.045, 0.272], 0.11, 'mocSam', s * 0.4, anim); bead(g, [s * 0.12, 0.035, 0.268], 0.088, 'matXanh', anim, [1, 0.5, 0.7]) }
    else if (d.hat !== 'phap') spot(g, [s * 0.105, 0.0, 0.274], 0.042, 'muc', s * 0.38, anim)
  }
  switch (d.hat) {
    case 'non': case 'dau': case 'khan': case 'bui': case 'mu': case 'chim': return crest(g, d, anim, few)
    case 'bat': case 'chop': {
      const tall = d.hat === 'chop'
      // leather band, then iron: broad plates riveted on narrow ribs
      shell(g, [[0, 0.05, 0, 0.34, 0.335], [0, 0.14, 0, 0.345, 0.34], [0, tall ? 0.33 : 0.29, 0, 0.255, 0.25], [0, tall ? 0.52 : 0.4, 0, 0.09, 0.09]], 'thep', { sides: 9, anim, cap: [undefined, 0.02], paint: (i, j) => (i === 0 ? 'dai' : j % 3 === 0 ? 'sat' : 'thep') })
      if (tall) { point(g, [0, 0.46, 0], [0, 0.84, 0], 0.06, 'thep', anim, 1); nape(g, 'sat', 'thep', anim, 2.62, 8) }
      else { point(g, [0, 0.36, 0], [0, 0.6, 0], 0.055, 'sat', anim, 1); nape(g, 'dai', 'lamSam', anim, 2.25, few ? 5 : 7) }
      break
    }
    case 'long':
      // a felt cone, slouched back, in a thick roll of pale fur
      shell(g, [[0, 0.04, 0, 0.32, 0.32], [0, 0.1, 0, 0.4, 0.4], [0, 0.2, 0, 0.36, 0.36], [0, 0.23, 0, 0.27, 0.27]], 'caoLong', { sides: 9, anim })
      shell(g, [[0, 0.2, 0, 0.27, 0.27], [0, 0.4, -0.05, 0.14, 0.14], [0, 0.56, -0.13, 0.03, 0.03]], 'cham', { sides: 7, anim, cap: [undefined, 0.02] })
      nape(g, 'caoLong', 'cham', anim, 1.3, 4, -0.22)
      break
    case 'phap': {
      shell(g, [[0, 0.06, 0, 0.32, 0.315], [0, 0.17, 0, 0.33, 0.325], [0, 0.62, -0.03, 0.22, 0.22], [0, 0.72, -0.035, 0.235, 0.235], [0, 0.98, -0.07, 0.07, 0.07]], 'toc', { sides: 9, anim, cap: [undefined, 0.02], paint: i => (i === 0 || i === 2 ? 'dong' : i === 1 ? 'tham' : 'toc') })
      // a fringe of cords hides the eyes of those who speak with spirits
      const t: number[] = []
      for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2, x = Math.sin(a) * 0.325, z = Math.cos(a) * 0.32; t.push(x - 0.045, 0.08, z, x + 0.045, 0.08, z, x, -0.12 - (i % 2) * 0.05, z + 0.01) }
      tris(g, t, 'toc', anim)
      // owl feathers tied on behind, hanging down his neck
      for (const s of [-1, 0, 1]) blade(g, [[s * 0.05, 0.5, -0.24], [s * 0.14, 0.46, -0.48], [s * 0.2, 0.22, -0.68]], [0.035, 0.08, 0], [1, 0, 0], s ? 'giay' : 'romSam', { line, anim })
      break
    }
    case 'tran':
      // crown shaved, a lock left on the brow and the rest worn long, as was their custom; the braids have come undone
      nape(g, 'toc', 'toc', anim, 1.95, 8, -0.34, 0.06)
      tris(g, [-0.1, 0.315, 0.06, 0.1, 0.315, 0.06, 0.1, 0.25, 0.21, -0.1, 0.315, 0.06, 0.1, 0.25, 0.21, -0.1, 0.25, 0.21, -0.1, 0.25, 0.21, 0.1, 0.25, 0.21, 0.03, 0.11, 0.31], 'toc', anim)
      for (const s of [1, -1]) arm(g, [[s * 0.3, 0.02, 0.02], [s * 0.37, -0.22, 0.04], [s * 0.33, -0.44 + s * 0.05, 0.08]], [0.06, 0.055, 0.01], 'toc', 3, anim)
      break
    case 'gi':
      shell(g, [[0, 0.04, 0, 0.335, 0.33], [0, 0.14, 0, 0.345, 0.34], [0, 0.3, 0, 0.25, 0.245], [0, 0.42, 0, 0.08, 0.08]], 'sat', { sides: 9, anim, cap: [undefined, 0.02], paint: (i, j, h) => (i < 2 && j > 5 && j < 8 ? null : old(i, j, h)) })
      point(g, [0, 0.38, 0], [0.12, 0.6, -0.04], 0.05, 'datDam', anim, 1)
      nape(g, 'xacVai', 'sat', anim, 1.7, 5, -0.29, 0.05)
  }
}

/** What our own people wear on their heads. */
function crest(g: Geo, d: Dress, anim: Anim, few: boolean) {
  const c = d.hatC ?? 'son', b = d.bandC ?? 'son'
  if (d.hat === 'non' || d.hat === 'dau') {
    // black hair shows under it at the nape
    shell(g, [[0, -0.16, -0.05, 0.26, 0.24], [0, 0.02, -0.02, 0.305, 0.3], [0, 0.14, 0, 0.28, 0.28]], 'toc', { sides: 8, anim, paint: (_i, j) => (j > 2 && j < 6 ? null : 'toc') })
    if (d.hat === 'non') { shell(g, [[0, 0.03, 0, 0.53, 0.53], [0, 0.07, 0, 0.5, 0.5], [0, 0.25, 0, 0.25, 0.25], [0, 0.42, 0, 0.02, 0.02]], 'rom', { sides: few ? 8 : 12, anim, cap: [undefined, 0.01], paint: (i, j) => (i === 1 && j % 3 === 0 ? 'romSam' : 'rom') }); return }
    shell(g, [[0, 0.07, 0, 0.42, 0.42], [0, 0.12, 0, 0.4, 0.4], [0, 0.23, 0, 0.23, 0.23], [0, 0.33, 0, 0.05, 0.05]], c, { sides: 10, anim, cap: [undefined, 0.02], paint: i => (i === 0 ? b : c) })
    point(g, [0, 0.3, 0], [0, 0.5, 0], 0.05, 'dong', anim, 1)
    skin(g, [[0, 0.4, 0, 0.02], [0.02, 0.34, -0.14, 0.07], [0.03, 0.2, -0.27, 0.03]] as Ring[], b, { sides: 4, line, anim })
    return
  }
  // hair combed back from the brow
  if (d.hat !== 'mu') shell(g, [[0, -0.2, -0.05, 0.25, 0.23], [0, 0.03, -0.03, 0.31, 0.3], [0, 0.16, -0.01, 0.295, 0.29], [0, 0.27, 0, 0.17, 0.17], [0, 0.31, 0, 0.03, 0.03]], 'toc', { sides: 9, anim, paint: (i, j) => (i === 0 ? (j > 2 && j < 7 ? null : 'toc') : i === 1 && j > 3 && j < 6 ? null : 'toc') })
  if (d.hat === 'khan') {
    shell(g, [[0, 0.07, 0, 0.32, 0.315], [0, 0.13, 0, 0.36, 0.35], [0, 0.21, 0, 0.35, 0.34], [0, 0.27, 0, 0.26, 0.26]], c, { sides: 9, anim, paint: (i, j) => ((i + j) % 4 === 0 ? b : c) })
    bead(g, [0.12, 0.16, -0.33], 0.075, c, anim); if (!few) tris(g, [0.1, 0.16, -0.35, 0.2, 0.12, -0.36, 0.24, -0.14, -0.44, 0.06, 0.14, -0.36, 0.14, 0.12, -0.37, 0.05, -0.12, -0.46], c, anim)
  } else if (d.hat === 'bui' || d.hat === 'chim') {
    shell(g, [[0, 0.08, 0, 0.318, 0.312], [0, 0.145, 0, 0.318, 0.312]], c, { sides: 9, anim })
    if (d.hat === 'bui') { bead(g, [0, 0.37, -0.07], 0.12, 'toc', anim); shell(g, [[0, 0.29, -0.06, 0.085, 0.085], [0, 0.33, -0.065, 0.085, 0.085]], c, { sides: 6, anim }); tris(g, [-0.08, 0.12, -0.31, 0.06, 0.12, -0.32, -0.12, -0.18, -0.5, 0, 0.12, -0.32, 0.12, 0.12, -0.31, 0.14, -0.14, -0.52], c, anim) }
    else for (const u of few ? [-0.6, 0, 0.6] : [-1, -0.5, 0, 0.5, 1]) blade(g, [[Math.sin(u) * 0.28, 0.1, -Math.cos(u) * 0.28], [Math.sin(u) * 0.42, 0.36, -Math.cos(u) * 0.36], [Math.sin(u) * 0.55, 0.62 - Math.abs(u) * 0.1, -Math.cos(u) * 0.5]], [0.035, 0.07, 0.01], [Math.cos(u), 0, Math.sin(u)], u ? b : 'trang', { line, anim })
  } else {
    shell(g, [[0, 0.04, 0, 0.335, 0.33], [0, 0.12, 0, 0.345, 0.34], [0, 0.27, 0, 0.265, 0.26], [0, 0.37, 0, 0.1, 0.1]], c, { sides: 9, anim, cap: [undefined, 0.02], paint: i => (i === 0 ? b : c) })
    nape(g, c, b, anim, 1.75, few ? 4 : 6, -0.22)
    stick(g, [0, 0.36, 0], [0, 0.5, 0], 0.025, 'dong', anim, 4)
    skin(g, [[0, 0.5, 0, 0.03], [0, 0.6, -0.08, 0.085], [0.02, 0.5, -0.26, 0.07], [0.03, 0.3, -0.36, 0.015]] as Ring[], b, { sides: 5, line, anim })
  }
}

/** `tool`: what the right hand holds; `whole`: he strikes with all of himself and his arm stays on */
export function man(g: Geo, d: Dress, o: Pose, w: Walk, holds?: (g: Geo, w: Walk) => void, tool?: (g: Geo, w: Walk) => void, whole = false) {
  if (cut === 'arm') { if (!whole) trunk(g, o, q => { chest(q, d, o, w); tool?.(q, w) }); return }
  if (!o.robe) legs(g, d, o, w)
  coat(g, d, o, w)
  trunk(g, o, q => { chest(q, d, o, w, whole); skull(q, o, w, (r, v) => head(r, d, v, o.ride)); holds?.(q, w); if (whole) tool?.(q, w) })
}

// ------------------------------------------------------------------ far: the same man in some sixty triangles

/** `belt` and seams are gone; what is left is where the colours sit and how he moves. */
export function speck(g: Geo, d: Dress, o: Pose, w: Walk, holds?: (g: Geo, w: Walk) => void, sides = 5) {
  const k = o.wide ?? 1, R = o.robe ? 0.44 : 0.38, foot = o.robe ? 0.03 : o.ride ? 0.4 : 0.26
  if (!o.robe && !o.ride) for (const s of [1, -1]) arm(g, [[s * 0.14 * k, 0.4, 0], [s * 0.14 * k, 0, 0.04]], [0.12, 0.13], d.boot, 3, w.leg(s))
  shell(g, [[0, foot, 0, R * k, R * k * 0.94], [0, 0.66, 0, 0.27 * k, 0.24]], d.skirt ?? d.coat, { sides, anim: w.skirt })
  trunk(g, o, q => {
    shell(q, [[0, 0.52, 0, 0.26 * k, 0.23], [0, 1.02, 0, 0.27 * k, 0.21]], d.plate ? 'thep' : d.coat, { sides, anim: w.top, paint: d.dead && d.plate ? (i, j, h) => old(i, j * 2, h) : undefined })
    // the risen show a bare forearm, the others only a sleeve; a rider's left hand is on the reins and nobody sees it
    for (const [s, [e, h]] of [[-1, o.right], [1, o.left]] as const) {
      if (o.ride && s > 0) continue
      const S: V3 = [s * 0.25 * k, 0.98, 0]
      if (d.dead && s < 0 && !o.ride) arm(q, [S, e, h], [0.12, 0.1, 0.08], d.coat, 3, w.arm, i => (i ? d.skin : d.coat)); else arm(q, [S, h], [0.12, 0.09], d.dead || d.bare ? d.skin : d.plate ? d.sleeve ?? 'lamSam' : d.coat, 3, w.arm)
    }
    skull(q, o, w, (r, v) => {
      const A = v.top, n = o.ride ? 4 : 5
      const cap = (c1: PalName, c2: PalName, R0: number, mid: number, R1: number, top: number, z = 0) => shell(r, [[0, 0.05, 0, R0, R0], [0, mid, 0, R1, R1], [0, top, z, 0, 0]], c1, { sides: n, anim: A, paint: i => (i ? c2 : c1) })
      if (d.hat === 'tran') shell(r, [[0, -0.3, 0, 0.24, 0.24], [0, 0.03, 0, 0.32, 0.31], [0, 0.3, 0, 0.13, 0.13]], d.skin, { sides: 5, anim: A, cap: [undefined, 0.02], paint: (i, j) => (i === 0 && (j < 2 || j > 3) ? 'toc' : d.skin) })
      else {
        // the side of the head that is turned back wears what hangs from the hat
        const back: PalName = d.hatC || d.hat === 'non' ? 'toc' : d.hat === 'phap' ? d.skin : d.dead ? 'datDam' : d.hat === 'chop' ? 'thep' : 'lamSam'
        shell(r, [[0, -0.28, 0.01, 0.24, 0.24], [0, 0.1, 0, 0.31, 0.31]], d.skin, { sides: 4, anim: A, paint: (_i, j) => (j === 2 ? d.skin : back) })
        const c = d.hatC ?? 'son', b = d.bandC ?? 'son'
        if (d.hat === 'non') cap('rom', 'rom', 0.53, 0.1, 0.46, 0.44)
        else if (d.hat === 'dau') cap(b, c, 0.42, 0.1, 0.39, 0.42)
        else if (d.hat === 'khan') cap(c, 'toc', 0.35, 0.22, 0.33, 0.36)
        else if (d.hat === 'bui') { cap(c, 'toc', 0.33, 0.14, 0.31, 0.36); bead(r, [0, 0.38, -0.07], 0.13, 'toc', A) }
        else if (d.hat === 'chim') { cap(c, 'toc', 0.33, 0.14, 0.31, 0.34); tris(r, [-0.3, 0.1, -0.28, 0.3, 0.1, -0.28, 0, 0.66, -0.5, -0.3, 0.1, -0.26, 0, 0.2, -0.3, -0.46, 0.5, -0.36, 0.3, 0.1, -0.26, 0, 0.2, -0.3, 0.46, 0.5, -0.36], b, A) }
        else if (d.hat === 'mu') { cap(b, c, 0.36, 0.14, 0.33, 0.42); tris(r, [-0.08, 0.36, 0, 0.08, 0.36, 0, 0, 0.62, -0.12, -0.08, 0.4, -0.1, 0.08, 0.4, -0.1, 0, 0.26, -0.42], b, A) }
        else if (d.hat === 'long') cap('caoLong', 'cham', 0.43, 0.2, 0.33, 0.58, -0.12)
        else if (d.hat === 'phap') cap('tham', 'toc', 0.36, 0.68, 0.25, 1.08, -0.08)
        else if (d.dead) cap('datDam', 'sat', 0.37, 0.24, 0.29, 0.48)
        else cap('thep', 'thep', 0.37, d.hat === 'chop' ? 0.36 : 0.25, 0.28, d.hat === 'chop' ? 0.78 : 0.5)
      }
      if (d.dead) for (const s of [1, -1]) tris(r, [s * 0.02, 0.1, 0.33, s * 0.22, 0.1, 0.27, s * 0.12, -0.05, 0.34], 'matXanh', A)
    })
    holds?.(q, w)
  })
}

// ------------------------------------------------------------------ fallen

/** Asleep on the back or half on the side, head to -z, hands loose. `turn` rolls him over his shoulder. */
export function asleep(g: Geo, d: Dress, turn: number, p: V3 = [0, 0, 0], yaw = 0, wide = 1) {
  g.at(p, a => a.at([0, 0.23, 0.82], q => {
    const S = Math.sign(turn) || 1
    for (const s of [1, -1]) arm(q, [[s * 0.12, 0.52, 0], [s * 0.16 + S * 0.05, 0.28, s === S ? 0.1 : 0.02], [s * 0.17 - S * 0.02, 0.03, -0.04]], [0.12, 0.1, 0.1], d.low, 4, undefined, i => (i ? d.boot : d.low), [undefined, 0.05])
    shell(q, [[0, 0.33, 0, 0.36 * wide, 0.2], [0, 0.66, 0, 0.27 * wide, 0.22], [0, 0.74, 0, 0.27 * wide, 0.22], [0, 0.94, 0, 0.28 * wide, 0.22], [0, 1.08, 0, 0.13, 0.13]], d.coat, { sides: 6, paint: (i, j, h) => (i === 1 ? d.belt : d.plate && i ? d.plate(i, j, h) : j === 3 && i ? d.trim : d.coat) })
    // one hand on the breast, one beside him
    const sleeve: Paint = i => (i > 1 ? d.skin : d.plate && i ? 'lamSam' : d.coat), W = [0.11, 0.1, 0.095, 0.07]
    arm(q, [[-0.24 * wide, 0.98, 0], [-0.42 * wide, 0.78, 0.04], [-0.24, 0.76, 0.22], [-0.04, 0.79, 0.27]], W, d.coat, 3, undefined, sleeve)
    arm(q, [[0.24 * wide, 0.98, 0], [0.46 * wide, 0.78, -0.08], [0.51 * wide, 0.58, -0.1], [0.53 * wide, 0.4, -0.1]], W, d.coat, 3, undefined, sleeve)
    q.at([0, HEAD + 0.02, 0.05], r => {
      shell(r, [[0, -0.27, 0.02, 0.12, 0.12], [0, -0.1, 0.01, 0.27, 0.26], [0, 0.12, 0, 0.27, 0.27]], d.skin, { sides: 6 })
      tris(r, [-0.16, 0.0, 0.25, -0.05, 0.0, 0.275, -0.1, -0.03, 0.27, 0.16, 0.0, 0.25, 0.05, 0.0, 0.275, 0.1, -0.03, 0.27], 'muc')
      if (d.hatC || d.hat === 'non') shell(r, d.hat === 'non' ? [[0, 0.06, 0, 0.5, 0.48], [0, 0.42, 0, 0.02, 0.02]] : [[0, 0.05, 0, 0.34, 0.32], [0, 0.18, 0, 0.32, 0.31], [0, 0.34, 0, 0.09, 0.09]], d.hatC ?? 'rom', { sides: 7, cap: [undefined, 0.03], paint: i => (d.hat === 'non' ? 'rom' : i ? (d.hat === 'khan' || d.hat === 'bui' ? 'toc' : d.hatC!) : d.hatC!) })
      else if (d.hat === 'tran') shell(r, [[0, 0.1, 0, 0.28, 0.275], [0, 0.27, 0, 0.1, 0.1]], d.skin, { sides: 6, cap: [undefined, 0.02], paint: (_i, j) => (j < 2 || j > 4 ? 'toc' : d.skin) })
      else if (d.hat === 'long') shell(r, [[0, 0.04, 0, 0.36, 0.34], [0, 0.18, 0, 0.36, 0.34], [0, 0.56, -0.08, 0.02, 0.02]], 'caoLong', { sides: 6, paint: i => (i ? 'cham' : 'caoLong') })
      else if (d.hat === 'phap') shell(r, [[0, 0.06, 0, 0.32, 0.31], [0, 0.18, 0, 0.32, 0.31], [0, 0.95, -0.06, 0.06, 0.06]], 'toc', { sides: 6, paint: i => (i ? 'tham' : 'dong') })
      else shell(r, [[0, 0.05, 0, 0.34, 0.32], [0, 0.15, 0, 0.34, 0.32], [0, 0.42, 0, 0.09, 0.09]], 'thep', { sides: 6, cap: [undefined, 0.05], paint: (i, j, h) => (d.dead ? old(i, j, h) : i ? 'thep' : 'dai') })
    }, [0, S * 0.5, S * 0.16])
  }, [-PI / 2, turn, 0]), [0, yaw, 0])
}

// ------------------------------------------------------------------ horses

interface Hide { coat: PalName; mane: PalName; muzzle: PalName; hoof: PalName; cloth: PalName; /** skin and bone */ bony?: boolean }
const HIDE: Record<'ky' | 'xacKy', Hide> = {
  ky: { coat: 'dai', mane: 'toc', muzzle: 'trau', hoof: 'toc', cloth: 'lamSam' },
  xacKy: { coat: 'xacVai', mane: 'mocSam', muzzle: 'vai', hoof: 'mocSam', cloth: 'xacVai', bony: true },
}
/** The canter rocks: fore and hind feet cross under the belly, the back tips after them. */
const canter = (a: number) => ({
  leg: (z: number, s: number): Anim => (_x, y) => { const k = Math.max(0, (0.95 - y) / 0.95); return [0, a * 0.24 * k, a * k * (z > 0 ? 1 : -1), s * 0.38] },
  body: ((_x, _y, z) => [0, 0.08 * z, 0.02, -0.7]) as Anim,
  neck: ((_x, y, z) => [0, 0.08 * z, 0.07 * (y - 1), -0.7]) as Anim,
  hair: ((_x, y, z) => [0.05, 0.08 * z + 0.1 * Math.max(0, -z - 0.9), 0.1 * Math.max(0, 1.3 - y), 1.1]) as Anim,
  man: (() => [0, 0.05, 0.05, -1.2]) as Anim,
})
/** The small thickset horse of the steppe: big head, short legs, mane standing up. */
function horse(g: Geo, h: Hide, a: number) {
  const c = canter(a), b = h.bony
  // a dead one is hips, a hollow, and a cage of ribs over the dark
  const R: Ring[] = b
    ? [[0, 1.04, -0.98, 0.08, 0.1], [0, 1.02, -0.76, 0.25, 0.28], [0, 1.1, -0.4, 0.13, 0.17], [0, 1.0, -0.1, 0.24, 0.3], [0, 1.0, 0.5, 0.25, 0.32], [0, 1.1, 0.84, 0.15, 0.22]]
    : [[0, 1.02, -1.0, 0.13, 0.17], [0, 0.99, -0.84, 0.31, 0.33], [0, 0.95, -0.35, 0.34, 0.36], [0, 0.93, 0.2, 0.345, 0.37], [0, 1.0, 0.6, 0.31, 0.36], [0, 1.08, 0.86, 0.19, 0.27]]
  // along z the back is side 0
  skin(g, R, h.coat, { side: [1, 0, 0], sides: b ? 6 : 7, line, cap: [0.05, undefined], anim: c.body, paint: b ? (i, j) => (i === 0 || j === 0 || i === 4 ? 'xacVai' : 'mocSam') : undefined })
  if (b) {
    const t: number[] = []
    for (const s of [1, -1]) for (let i = 0; i < 5; i++) {
      const z = -0.12 + i * 0.165, k = 0.88 + 0.14 * Math.sin((i + 0.6) * 0.62), at = (x: number, y: number, dz: number): V3 => [s * x * k, 1.0 + (y - 1.0) * k, z + dz]
      const P = [[0.1, 1.36, -0.05], [0.31, 1.1, -0.02], [0.27, 0.78, 0.1]].map(p => [at(p[0], p[1], p[2] - 0.03), at(p[0], p[1], p[2] + 0.03)])
      for (let j = 0; j < 2; j++) t.push(...P[j][0], ...P[j][1], ...P[j + 1][1], ...P[j][0], ...P[j + 1][1], ...P[j + 1][0])
    }
    tris(g, t, 'vai', c.body)
  }
  const thin = b ? 0.62 : 1
  skin(g, [[0, 1.06, 0.66, 0.22 * thin, 0.31 * thin], [0, 1.38, 0.96, 0.15 * thin, 0.22 * thin], [0, 1.64, 1.16, 0.12 * thin, 0.17 * thin]], h.coat, { side: [1, 0, 0], sides: b ? 5 : 6, line, anim: c.neck, paint: b ? (i, j) => (j === 0 ? 'vai' : i ? 'xacVai' : 'mocSam') : undefined })
  skin(g, [[0, 1.74, 1.02, 0.1, 0.1], [0, 1.68, 1.2, 0.155, 0.17], [0, 1.48, 1.45, 0.11, 0.125], [0, 1.33, 1.62, 0.09, 0.1]], h.coat, { side: [1, 0, 0], sides: 6, line, cap: [0.03, 0.03], anim: c.neck, paint: (i, j) => (b ? (i > 1 && j !== 0 ? 'mocSam' : 'vai') : i > 1 ? h.muzzle : h.coat) })
  // a brush of a mane, seen as a dark line from above
  sheet0(g, [[[0, 1.24, 0.62], [0, 1.52, 0.86], [0, 1.76, 1.02]], [[0.05, 1.46, 0.5], [-0.04, 1.75, 0.74], [0.03, 1.95, 1.02]]] as V3[][], h.mane, { line, anim: c.neck })
  tris(g, [-0.07, 1.27, 0.6, 0.07, 1.27, 0.6, 0, 1.78, 1.04, -0.05, 1.8, 1.05, 0.05, 1.8, 1.05, 0, 1.62, 1.34], h.mane, c.neck)
  for (const s of [1, -1]) {
    tris(g, [s * 0.03, 1.8, 1.08, s * 0.13, 1.76, 1.1, s * 0.1, 1.97, 1.06], h.coat, c.neck)
    if (b) bead(g, [s * 0.125, 1.69, 1.27], 0.07, 'matXanh', c.neck, [0.8, 1, 1.2]); else spot(g, [s * 0.148, 1.68, 1.27], 0.036, 'muc', s * 1.15, c.neck)
    for (const z of [0.6, -0.76]) {
      const x = s * (b ? 0.17 : 0.2), back = z > 0 ? 0.03 : -0.05, leg = c.leg(z, s), t = b ? 0.55 : 1
      arm(g, [[x, 0.92, z], [x, 0.48, z + back + 0.06], [x, 0.12, z + back], [x, 0, z + back + 0.04]], [0.18 * t, 0.09 * (b ? 0.75 : 1), 0.075, 0.105], h.coat, 3, leg, i => (i === 2 ? h.hoof : b ? 'vai' : i ? h.mane : h.coat))
    }
  }
  arm(g, [[0, 1.14, -0.98], [0, 1.02, -1.2], [0.03, 0.66, -1.28], [0, 0.36, -1.22]], [0.05, 0.1 * thin, 0.12 * thin, 0.01], h.mane, 3, c.hair)
}
function saddle(g: Geo, h: Hide, anim: Anim, trim: PalName) {
  // in rags it covers little more than the spine
  const deep = h.bony ? 0.2 : 0.48, wide = h.bony ? 0.3 : 0.39
  const row = (z: number, f: number): V3[] => [-1, -0.62, 0, 0.62, 1].map((s, i) => [s * wide * f, 1.36 - Math.abs(s) ** 2.2 * (deep + (h.bony ? (i % 2) * 0.1 + z * 0.12 : 0)), z])
  sheet0(g, h.bony ? [row(-0.42, 1), row(0.36, 1)] : [row(-0.52, 1), row(-0.42, 1.01), row(0.36, 1.01)], h.cloth, { line, anim, paint: (i, j) => ((i === 0 && !h.bony) || j === 0 || j === 3 ? trim : h.cloth) })
}
/** The horses of our own people, saddled in red; three coats. Riders are set on them by the view, PERCH is how much higher they then are. */
export const PERCH = 0.86
export function mountModel(v: 0 | 1 | 2): { geo: THREE.BufferGeometry; pace: number } {
  const g = new Geo(), h: Hide = { coat: (['dai', 'longXam', 'caoLong'] as PalName[])[v], mane: v === 1 ? 'muc' : 'toc', muzzle: 'trau', hoof: 'toc', cloth: 'son' }
  horse(g, h, 0.62); saddle(g, h, canter(0.62).body, 'vang')
  return { geo: g.build().scale(1.12, 1.12, 1.12), pace: 9.5 }
}
function horseFar(g: Geo, h: Hide, a: number) {
  const c = canter(a), b = h.bony
  skin(g, [[0, 1.04, -1.04, 0, 0], [0, 0.97, -0.68, 0.33, 0.36], [0, 1.0, 0.5, 0.32, 0.36], [0, 1.24, 0.95, 0, 0]], h.coat, { side: [1, 0, 0], sides: 4, line, anim: c.body, paint: (i, j) => (b && i > 0 && j % 2 ? 'vai' : h.coat) })
  skin(g, [[0, 1.05, 0.6, 0.2, 0.3], [0, 1.76, 1.1, 0.14, 0.17], [0, 1.32, 1.7, 0, 0]], h.coat, { side: [1, 0, 0], sides: 3, line, anim: c.neck, paint: (i, j) => (i ? (b ? 'vai' : h.coat) : j ? h.coat : h.mane) })
  for (const s of [1, -1]) for (const z of [0.6, -0.76]) skin(g, [[s * 0.2, 0.9, z, 0.13], [s * 0.2, 0, z, 0]], b ? 'vai' : h.coat, { sides: 3, line, anim: c.leg(z, s) })
  tris(g, [-0.09, 1.12, -1, 0.09, 1.12, -1, 0, 0.4, -1.28], h.mane, c.hair)
}
/** On its side, legs folded, head to -x. */
function horseDown(g: Geo, h: Hide) {
  const b = h.bony
  g.at([0, 0.3, 0.1], q => {
    skin(q, [[0, 0.05, -1.0, 0.1, 0.15], [0, 0, -0.76, 0.28, 0.33], [0, 0, 0.1, 0.3, 0.37], [0, 0.04, 0.55, 0.28, 0.35], [0, 0.14, 0.86, 0.15, 0.22]], h.coat, { side: [1, 0, 0], sides: 6, line, cap: [0.04, undefined], paint: (i, j) => (b && i ? (j % 2 ? 'vai' : 'mocSam') : h.coat) })
    skin(q, [[0, 0.1, 0.7, 0.17, 0.26], [0.1, 0.34, 1.2, 0.12, 0.17], [0.14, 0.32, 1.38, 0.13, 0.15], [0.16, 0.04, 1.66, 0.07, 0.08]], h.coat, { side: [1, 0, 0], sides: 5, line, cap: [undefined, 0.03], paint: (i, j) => (i === 0 && j === 0 ? h.mane : i === 2 ? (b ? 'vai' : h.muzzle) : h.coat) })
    for (const [z, x, k] of [[0.5, 0.1, 0.3], [0.62, -0.12, 0.02], [-0.7, 0.1, -0.1], [-0.6, -0.12, 0.25]]) arm(q, [[x, -0.22, z], [x * 1.2, -0.62, z + k], [x * 1.2, -0.94, z + k * 0.3 - 0.12]], [0.12, 0.07, 0.08], b ? 'vai' : h.coat, 3, undefined, i => (i ? (b ? 'vai' : h.mane) : h.coat))
    arm(q, [[0, 0.1, -1.0], [0.1, -0.1, -1.3], [0.16, -0.5, -1.42]], [0.05, 0.1, 0.01], h.mane, 3)
  }, [PI / 2, -PI / 2, 0])
}

// ------------------------------------------------------------------ what they carry

/** Spear from foot to tip, with a tuft under the blade. */
export function spear(g: Geo, a: V3, b: V3, anim: Anim, o: { tuft?: PalName; shaft?: PalName; tip?: PalName; far?: boolean; r?: number } = {}) {
  const u = along([0, 0, 0], [b[0] - a[0], b[1] - a[1], b[2] - a[2]], 1), l = Math.hypot(...u), n: V3 = [u[0] / l, u[1] / l, u[2] / l], on = (k: number): V3 => [b[0] + n[0] * k, b[1] + n[1] * k, b[2] + n[2] * k]
  const tip = o.tip ?? 'thep', shaft = o.shaft ?? 'goSam', r = o.r ?? 0.032
  if (o.far) { stick(g, a, b, r * 1.35, shaft, anim, 3); skin(g, [[...b, 0.09], [...on(0.4), 0]] as Ring[], tip, { sides: 3, line, anim }); return }
  stick(g, a, b, r, shaft, anim)
  point(g, on(-0.04), on(0.4), 0.085, tip, anim)
  if (o.tuft) skin(g, [[...on(0.02), 0.035], [...on(-0.12), 0.09], [...on(-0.24), 0.02]] as Ring[], o.tuft, { sides: 4, line, anim })
}
/** Cane shield on the left arm, wound in rings, with an iron rim and boss, turned up a little toward the sky. */
const SHIELD: { p: V3; r: V3 } = { p: [0.47, 0.84, 0.36], r: [-0.42, 0.38, 0] }
export function buckler(g: Geo, anim: Anim, k = 1) {
  held(g, SHIELD.p, SHIELD.r, anim, (q, a) => {
    const rings: Ring[] = [[0, 0, -0.03, 0.37 * k, 0.37 * k], [0, 0, 0.02, 0.345 * k, 0.345 * k], [0, 0, 0.07, 0.22 * k, 0.22 * k], [0, 0, 0.1, 0.1 * k, 0.1 * k]]
    skin(q, rings, 'dai', { side: [1, 0, 0], sides: 10, line, anim: a, cap: [undefined, 0.07], paint: (i, j) => (i === 0 ? 'sat' : i === 1 ? 'dai' : j % 2 ? 'romSam' : 'dai') })
    bead(q, [0, 0, 0.12], 0.085, 'thep', a)
  })
}
/** what is left of the tall shield hangs on the arm at his side and no longer covers him */
const DRAGGED: { p: V3; r: V3 } = { p: [0.62, 0.66, 0.36], r: [-0.3, 0.9, 0.12] }
/** Tall shield: planks on edge, iron on the borders. `gone` leaves out its upper corner, broken off. */
const WALL: { p: V3; r: V3 } = { p: [0.1, 0.8, 0.56], r: [-0.16, 0.06, 0] }
function pavise(g: Geo, moves: Anim, dead = false) {
  const { p, r } = dead ? DRAGGED : WALL
  held(g, p, r, moves, (q, anim) => {
    const X = [-0.5, -0.36, 0, 0.36, 0.5], Y = [-0.7, -0.56, 0.02, 0.6, 0.74], top = dead ? [0, 0, -0.1, -0.5, -0.36] : [0, 0, 0.05, 0, 0]
    const rows = Y.map((y, i) => X.map((x, j): V3 => [x, y + (i > 2 ? top[j] : 0), 0.05 - x * x * 0.42]))
    const face: Paint = (i, j) => (dead ? old(i, j, 0) : i === 0 || i === 3 || j === 0 || j === 3 ? 'thep' : 'sat')
    sheet0(q, rows, 'sat', { line, anim, paint: face })
    sheet0(q, [rows[0], rows[4]].map(r => r.map((p): V3 => [p[0], p[1], p[2] - 0.075])), 'goSam', { line, anim })
    // the edge that is seen from above
    const rim: number[] = []
    for (let j = 0; j < 4; j++) { const a = rows[4][j], b = rows[4][j + 1]; rim.push(...a, ...b, b[0], b[1], b[2] - 0.08, ...a, b[0], b[1], b[2] - 0.08, a[0], a[1], a[2] - 0.08) }
    tris(q, rim, dead ? 'datSam' : 'thep', anim)
    if (!dead) point(q, [0, 0.02, 0.04], [0, 0.02, 0.24], 0.17, 'thep', anim, 1)
    else tris(q, [0.36, 0.06, 0.02, 0.52, 0.3, -0.1, 0.5, 0.02, -0.06, 0.05, 0.52, 0.05, 0.2, 0.78, 0, 0.24, 0.3, 0.03], 'goSam', anim)
  })
}
/** The bow of the steppe, horn and sinew: limbs bent toward the archer, tips away from him. In the left hand, canted. */
const BOW: { p: V3; r: V3 } = { p: [0.3, 0.94, 0.52], r: [0.12, 0.1, 0.62] }
const BOWLINE: V3[] = [[0, -0.82, 0.02], [0, -0.7, -0.16], [0, -0.38, -0.02], [0, 0, 0.05], [0, 0.38, -0.02], [0, 0.7, -0.16], [0, 0.82, 0.02]]
export function bow(g: Geo, moves: Anim, far = false) {
  held(g, BOW.p, BOW.r, moves, (q, anim) => {
    if (far) {
      const e = (p: V3, x: number): V3 => [p[0] + x, p[1], p[2]], B: V3[] = [[0, -0.82, 0.06], [0, -0.5, -0.12], [0, 0, 0.08], [0, 0.5, -0.12], [0, 0.82, 0.06]], K = [0.02, 0.055, 0.05, 0.055, 0.02], t: number[] = []
      for (let i = 0; i < 4; i++) t.push(...e(B[i], -K[i]), ...e(B[i], K[i]), ...e(B[i + 1], K[i + 1]), ...e(B[i], -K[i]), ...e(B[i + 1], K[i + 1]), ...e(B[i + 1], -K[i + 1]))
      tris(q, t, 'goSam', anim)
      return
    }
    skin(q, limb(BOWLINE, [0.022, 0.034, 0.045, 0.04, 0.045, 0.034, 0.022]), 'goSam', { side: [1, 0, 0], sides: 4, line, anim, paint: i => (i === 2 || i === 3 ? 'dai' : i === 0 || i === 5 ? 'vai' : 'goSam') })
    tris(q, [0.012, -0.79, 0, -0.012, -0.79, 0, 0, 0, -0.3, 0.012, 0.79, 0, -0.012, 0.79, 0, 0, 0, -0.3], 'trang', anim)
  })
}
export function quiver(g: Geo, anim: Anim, far = false) {
  const a: V3 = [-0.04, 0.62, -0.3], b: V3 = [-0.3, 1.16, -0.36]
  if (far) { skin(g, [[...a, 0.1], [...b, 0.13]] as Ring[], 'dai', { sides: 3, line, anim }); tris(g, [-0.42, 1.12, -0.4, -0.18, 1.2, -0.34, -0.4, 1.42, -0.38], 'trang', anim); return }
  skin(g, [[...a, 0.09, 0.07], [...b, 0.13, 0.09]] as Ring[], 'dai', { sides: 5, line, anim, cap: [0.02, undefined], paint: () => 'dai' })
  for (let i = 0; i < 5; i++) { const x = -0.38 + i * 0.045, z = -0.32 - (i % 2) * 0.08, y = 1.1 + i * 0.012; tris(g, [x - 0.035, y, z, x + 0.035, y, z, x - 0.09, y + 0.3, z - 0.01], i % 2 ? 'giay' : 'trang', anim) }
}
/** Staff of the one who calls the dead: a ram's skull, bells on cords, a cold light held between the horns. */
function crook(g: Geo, moves: Anim, a: V3, b: V3) {
  stick(g, a, b, 0.036, 'mocSam', moves)
  held(g, b, [0.1, 0, 0], moves, (q, anim) => {
    skin(q, [[0, 0.12, -0.05, 0.09, 0.08], [0, 0.08, 0.05, 0.105, 0.09], [0, -0.08, 0.22, 0.045, 0.045]], 'vai', { side: [1, 0, 0], sides: 5, line, anim, cap: [0.03, 0.02] })
    for (const s of [1, -1]) {
      arm(q, [[s * 0.07, 0.14, 0], [s * 0.24, 0.24, -0.06], [s * 0.33, 0.08, 0.02], [s * 0.26, -0.03, 0.1]], [0.055, 0.05, 0.036, 0.005], 'romSam', 4, anim)
      stick(q, [s * 0.3, 0.02, 0.03], [s * 0.3, -0.2, 0.03], 0.012, 'toc', anim, 3)
      bead(q, [s * 0.3, -0.24, 0.03], 0.055, 'dong', anim, [1, 1.2, 1])
    }
    bead(q, [0, 0.34, -0.02], 0.11, 'linh', anim)
  })
}

// ------------------------------------------------------------------ the engines and their crews

/** One of the men who push and pull: sixty triangles, bent to the work. Even ones wear felt, odd ones iron. */
function mate(g: Geo, p: V3, yaw: number, i: number, a: number, reach: V3, bend = 0.3) {
  const ph = i * 1.9, d: Dress = i % 2 ? DRESS.bo : DRESS.cung
  g.at(p, q => {
    for (const s of [1, -1]) arm(q, [[s * 0.13, 0.5, 0], [s * 0.13, 0, 0]], [0.12, 0.12], d.boot, 3, (_x, y) => [0, 0, a * s * Math.max(0, 1 - y / HIP), ph])
    const top: Anim = () => [0, a * 0.1, 0, ph + PI / 2]
    q.at([0, HIP, 0], b => b.at([0, -HIP, 0], t => {
      shell(t, [[0, 0.26, 0, 0.36, 0.34], [0, 0.66, 0, 0.26, 0.24], [0, 1.08, 0, 0.2, 0.17]], d.coat, { sides: 5, anim: top })
      for (const s of [1, -1]) arm(t, [[s * 0.24, 0.98, 0], [s * reach[0], reach[1], reach[2]]], [0.11, 0.09], d.coat, 3, top)
      bead(t, [0, HEAD - 0.02, 0.02], 0.31, d.skin, top)
      shell(t, i % 2 ? [[0, HEAD + 0.05, 0, 0.36, 0.36], [0, HEAD + 0.26, 0, 0.28, 0.28], [0, HEAD + 0.46, 0, 0, 0]] : [[0, HEAD + 0.04, 0, 0.41, 0.41], [0, HEAD + 0.2, 0, 0.3, 0.3], [0, HEAD + 0.54, -0.1, 0, 0]], 'thep', { sides: 5, anim: top, paint: j => (i % 2 ? 'thep' : j ? 'cham' : 'caoLong') })
    }), [bend, 0, 0])
  }, [0, yaw, 0])
}
/** A mate in eight triangles: a coat and a hat. */
function mote(g: Geo, p: V3, i: number, a: number) {
  const d: Dress = i % 2 ? DRESS.bo : DRESS.cung, anim: Anim = (_x, y) => [0, a * 0.12, a * 0.5 * Math.max(0, 0.6 - y), i * 1.9]
  g.at(p, q => { shell(q, [[0, 0.1, 0, 0.36, 0.34], [0, 1.3, 0.2, 0, 0]], d.coat, { sides: 4, anim }); shell(q, [[0, 1.2, 0.2, 0.34, 0.34], [0, 1.72, 0.14, 0, 0]], i % 2 ? 'thep' : 'cham', { sides: 3, anim }) })
}
/** Solid wheel of planks, axle along x. */
function wheel(g: Geo, p: V3, r: number, n = 8, thick = 0.14, roll = 0) {
  g.at(p, q => skin(q, [[-thick / 2, 0, 0, r], [thick / 2, 0, 0, r]], 'goSam', { side: [0, 0, 1], sides: n, line, flat: true, cap: [0.03, 0.03], paint: (_i, j) => (j % 2 ? 'goSam' : 'moc') }), [roll, 0, 0])
}

const SHED = { eave: 1.3, ridge: 2.25, w: 1.12, z0: -1.75, z1: 1.45 }
/** Covered ram: a roof of raw hides and iron plates, the log slung under it on ropes, six men at the bars. */
function ram(g: Geo) {
  const A = 0.24, { eave, ridge, w, z0, z1 } = SHED, jolt: Anim = (_x, y) => [0, 0.015 * y, 0, 0], ram: Anim = () => [0, 0.03, 0.26, 0.8]
  for (const s of [1, -1]) {
    const Z = [0, 1, 2, 3, 4].map(i => z0 + (z1 - z0) * i / 4), row = (t: number, up = 0): V3[] => Z.map((z, i): V3 => [s * (w * (1 - t) + 0.06 * up), eave + (ridge - eave) * t - (t ? 0 : 0.05 * (i % 2)) + 0.05 * up, z])
    sheet0(g, [row(0), row(0.52), row(1)], 'dai', { line, anim: jolt, flat: true, paint: (i, j) => ((i + j) % 2 ? 'dai' : 'moc') })
    // iron plates nailed over the seams
    for (let i = 0; i < 4; i++) {
      const z = z0 + 0.42 + i * 0.78, u = i % 2 ? 0.2 : 0.55, P = (t: number, dz: number): V3 => [s * (w * (1 - t) + 0.05), eave + (ridge - eave) * t + 0.05, z + dz]
      tris(g, [...P(u, -0.26), ...P(u, 0.26), ...P(u + 0.3, 0.26), ...P(u, -0.26), ...P(u + 0.3, 0.26), ...P(u + 0.3, -0.26)], i % 2 ? 'thep' : 'sat', jolt)
    }
    g.box(0.13, 0.15, z1 - z0 - 0.1, 'go', { p: [s * 0.62, 0.5, (z0 + z1) / 2], line, anim: jolt })
    for (const z of [z0 + 0.35, z1 - 0.3]) { stick(g, [s * 0.64, 0.5, z], [s * 0.8, eave + 0.24, z], 0.07, 'goSam', jolt, 3); wheel(g, [s * 0.76, 0.36, z], 0.36, 7) }
    for (let i = 0; i < 3; i++) mate(g, [s * 1.02, 0, z1 - 0.75 - i * 0.95], 0, i * 2 + (s > 0 ? 0 : 1), A, [0.24, 0.72, 0.42], 0.34)
  }
  tris(g, [-w * 0.8, eave + 0.16, z1 - 0.06, w * 0.8, eave + 0.16, z1 - 0.06, 0, ridge - 0.06, z1 - 0.06], 'goSam', jolt)
  g.box(0.16, 0.14, z1 - z0 + 0.3, 'goSam', { p: [0, ridge + 0.03, (z0 + z1) / 2], line, anim: jolt })
  skin(g, [[0, 0.86, -1.5, 0.17], [0, 0.88, 1.62, 0.2], [0, 0.88, 1.66, 0.27], [0, 0.88, 2.0, 0.25], [0, 0.88, 2.28, 0.1]], 'go', { side: [1, 0, 0], sides: 6, line, anim: ram, cap: [0.02, 0.05], paint: i => (i === 0 ? 'go' : i === 3 ? 'thep' : 'sat') })
  for (const z of [-0.95, 0.95]) stick(g, [0, 1.02, z], [0, ridge - 0.1, z], 0.03, 'rom', (_x, y) => [0, 0, 0.26 * Math.max(0, (ridge - y) / 1.3), 0.8], 3)
}
function ramFar(g: Geo) {
  const { eave, ridge, w, z0, z1 } = SHED
  for (const s of [1, -1]) {
    const m = (z0 + z1) / 2, q = (za: number, zb: number, t: number, c: PalName, u = 0) => tris(g, [s * (w * (1 - u)), eave + (ridge - eave) * u, za, s * (w * (1 - u)), eave + (ridge - eave) * u, zb, s * w * (1 - t), eave + (ridge - eave) * t, zb, s * (w * (1 - u)), eave + (ridge - eave) * u, za, s * w * (1 - t), eave + (ridge - eave) * t, zb, s * w * (1 - t), eave + (ridge - eave) * t, za], c)
    q(z0, z1, 0.5, 'dai'); q(z0, m, 1, 'sat', 0.5); q(m, z1, 1, 'moc', 0.5)
    disc(g, [s * 0.84, 0.36, z0 + 0.35], [0, s * PI / 2, 0], 0.4, 4, 'goSam'); disc(g, [s * 0.84, 0.36, z1 - 0.3], [0, s * PI / 2, 0], 0.4, 4, 'goSam')
    for (let i = 0; i < 3; i++) mote(g, [s * 1.12, 0, z1 - 0.75 - i * 0.95], i * 2 + (s > 0 ? 0 : 1), 0.24)
  }
  tris(g, [-w, eave, z1, w, eave, z1, 0, ridge, z1], 'goSam')
  skin(g, [[0, 0.88, 0.4, 0.24], [0, 0.88, 2.3, 0.2]], 'thep', { sides: 3, line, anim: () => [0, 0.03, 0.26, 0.8] })
}
/** The shed has come down on its side; two of the crew lie by it. */
function ramDown(g: Geo) {
  const { eave, ridge, w } = SHED, h = ridge - eave
  g.at([0.1, 0.12, -0.2], q => {
    for (const s of [1, -1]) sheet0(q, [0, 1].map(t => [-1.5, -0.5, 0.5, 1.4].map((z, i): V3 => [s * w * (1 - t), h * 0.9 * t + (i % 2) * 0.05, z])), 'dai', { line, flat: true, paint: (_i, j) => (j === 1 ? 'sat' : j ? 'dai' : 'moc') })
    tris(q, [-w, 0, 1.38, w, 0, 1.38, 0, h * 0.9, 1.38, -w, 0, -1.48, w, 0, -1.48, 0, h * 0.9, -1.48], 'goSam')
    q.box(0.14, 0.12, 3, 'goSam', { p: [0, h * 0.92, 0], line })
  }, [0, 0.12, 0.2])
  skin(g, [[-0.5, 0.2, 1.0, 0.18], [-0.75, 0.2, 2.0, 0.24], [-0.82, 0.18, 2.35, 0.08]], 'go', { sides: 5, line, cap: [undefined, 0.04], paint: i => (i ? 'thep' : 'go') })
  g.at([1.5, 0.1, -1.2], q => wheel(q, [0, 0, 0], 0.36, 6), [0, 0, PI / 2 - 0.2])
  dummy(g, [1.62, 0, 0.6], 0.5, DRESS.cung); dummy(g, [-1.55, 0, -0.5], -0.3, DRESS.bo)
}
/** A sleeper for the background: a coat, a face, a hat, two boots. */
function dummy(g: Geo, p: V3, yaw: number, d: Dress) {
  g.at(p, q => {
    shell(q, [[0, 0.1, 0.8, 0, 0], [0.02, 0.21, 0.42, 0.3, 0.2], [0, 0.23, -0.05, 0.26, 0.2], [0, 0.2, -0.3, 0.13, 0.12]], d.coat, { sides: 5, side: [1, 0, 0], paint: i => (i ? d.coat : d.boot) })
    bead(q, [0.03, 0.27, -0.52], 0.27, d.skin)
    const fur = d.hat === 'long'
    shell(q, [[0.03, 0.27, -0.58, 0.33, 0.32], ...(fur ? [[0.03, 0.27, -0.7, 0.31, 0.3]] as Ring[] : []), [0.04, 0.24, fur ? -1.06 : -0.96, 0, 0]], 'thep', { sides: 5, paint: i => (fur ? (i ? 'cham' : 'caoLong') : d.dead ? 'datDam' : 'thep') })
    for (const s of [1, -1]) arm(q, [[s * 0.22, 0.24, -0.2], [s * 0.46, 0.09, 0.14]], [0.1, 0.08], d.coat, 3)
  }, [0, yaw, 0])
}

const MAST = 2.55
const BEAM: [V3, V3] = [[0, 3.35, 0.95], [0, 0.75, -2.15]]
/** the beam nods about its axle as the thing is hauled over the ground */
const nodding: Anim = (_x, y, z) => [0, 0.07 * z, -0.07 * (y - MAST), 0]
/** Traction trebuchet: no counterweight, only men on ropes. Three haul in front, two push behind. */
function sling(g: Geo) {
  const A = 0.22, jolt: Anim = (_x, y) => [0, 0.012 * y, 0, 0]
  for (const s of [1, -1]) {
    g.box(0.16, 0.18, 3, 'go', { p: [s * 0.62, 0.42, 0], line, anim: jolt })
    for (const z of [0.95, -0.95]) { stick(g, [s * 0.62, 0.45, z], [s * 0.4, MAST + 0.08, 0], 0.085, 'go', jolt, 5); wheel(g, [s * 0.8, 0.32, z * 1.15], 0.32, 7) }
    stick(g, [s * 0.52, 1.25, 0.6], [s * 0.52, 1.25, -0.6], 0.05, 'goSam', jolt)
  }
  for (const z of [1.2, -1.2]) g.box(1.3, 0.13, 0.15, 'goSam', { p: [0, 0.42, z], line, anim: jolt })
  skin(g, [[-0.56, MAST, 0, 0.09], [0.56, MAST, 0, 0.09]], 'sat', { side: [0, 0, 1], sides: 5, line, anim: jolt, cap: [0.02, 0.02] })
  skin(g, limb([BEAM[0], along(BEAM[0], BEAM[1], 0.3), BEAM[1]], [0.13, 0.12, 0.055]), 'goSam', { sides: 5, line, anim: nodding, cap: [0.02, 0.02], paint: i => (i ? 'go' : 'goSam') })
  for (const t of [0.12, 0.45, 0.7]) { const a = along(BEAM[0], BEAM[1], t), b = along(BEAM[0], BEAM[1], t + 0.05); skin(g, [[...a, 0.155 - t * 0.06], [...b, 0.15 - t * 0.06]] as Ring[], 'rom', { sides: 5, line, anim: nodding }) }
  // the bar the ropes are tied to, and the ropes down to the men
  g.box(1.1, 0.1, 0.1, 'goSam', { p: BEAM[0], line, anim: nodding })
  const team: V3[] = [[-0.85, 0, 2.05], [0, 0, 2.6], [0.85, 0, 2.05]]
  team.forEach((p, i) => {
    mate(g, p, 0, i, A, [0.12, 1.3, 0.12], 0.16)
    stick(g, [(i - 1) * 0.46, 3.3, 0.97], [p[0], 1.28, p[2] + 0.3], 0.022, 'rom', (_x, y) => [0, 0.05, 0.05 * Math.max(0, y - 1.3), 0], 3)
  })
  for (const s of [1, -1]) mate(g, [s * 0.62, 0, -2.0], 0, s > 0 ? 3 : 4, A, [0.2, 0.8, 0.46], 0.4)
  // the stone rides in its pouch under the long arm
  g.ball(0.26, 0, 'da', { p: [0, 0.68, -1.4], line, anim: jolt })
  tris(g, [-0.3, 0.6, -1.2, 0.3, 0.6, -1.2, 0, 0.5, -1.75, -0.3, 0.6, -1.2, 0, 0.5, -1.75, 0, 0.8, -2.1, 0.3, 0.6, -1.2, 0, 0.8, -2.1, 0, 0.5, -1.75], 'dai', jolt)
}
function slingFar(g: Geo) {
  for (const s of [1, -1]) {
    tris(g, [s * 0.66, 0.5, -1.5, s * 0.66, 0.5, 1.5, s * 0.66, 0.24, 1.5, s * 0.66, 0.5, -1.5, s * 0.66, 0.24, 1.5, s * 0.66, 0.24, -1.5], 'go')
    for (const z of [1, -1]) stick(g, [s * 0.62, 0.4, z], [s * 0.4, MAST, 0], 0.1, 'go', undefined, 3)
  }
  disc(g, [0, 0.44, 0], [-PI / 2, 0, PI / 4], 1.05, 4, 'goSam')
  skin(g, [[...BEAM[0], 0.15], [...BEAM[1], 0.08]] as Ring[], 'goSam', { sides: 3, line, anim: nodding })
  tris(g, [-0.55, 3.38, 0.9, 0.55, 3.38, 0.9, 0, 3.2, 1.1, -0.5, 3.3, 0.97, 0, 1.3, 2.7, -0.44, 3.3, 0.97, 0.5, 3.3, 0.97, 0, 1.3, 2.7, 0.44, 3.3, 0.97], 'rom', nodding)
  ;([[-0.85, 0, 2.05], [0, 0, 2.6], [0.85, 0, 2.05], [0.62, 0, -2.0], [-0.62, 0, -2.0]] as V3[]).forEach((p, i) => mote(g, p, i, 0.22))
}
function slingDown(g: Geo) {
  g.at([0, 0, 0], q => {
    for (const s of [1, -1]) { q.box(0.16, 0.16, 2.8, 'go', { p: [s * 0.6, 0.12, 0], r: [0, s * 0.08, 0], line }); stick(q, [s * 0.6, 0.2, 0.9], [s * 0.75 - 0.5, 0.75, -0.7], 0.09, 'go', undefined, 3); stick(q, [s * 0.62, 0.2, -0.9], [s * 1.2, 0.12, 0.7], 0.09, 'go', undefined, 3) }
    skin(q, [[-0.5, 0.7, -1.7, 0.05], [0.25, 0.34, 1.9, 0.13]], 'goSam', { sides: 4, line, cap: [0.02, 0.02] })
    stick(q, [-0.25, 0.3, 1.95], [0.78, 0.4, 1.85], 0.07, 'goSam', undefined, 3)
    q.ball(0.26, 0, 'da', { p: [-0.75, 0.22, -1.75], line })
  })
  g.at([1.3, 0.1, 0.9], q => wheel(q, [0, 0, 0], 0.32, 5), [0, 0, PI / 2 - 0.15])
  dummy(g, [-1.45, 0, 0.5], -0.25, DRESS.bo); dummy(g, [1.4, 0, -0.75], 0.6, DRESS.cung)
}

// ------------------------------------------------------------------ the great one

/** A man of the heap: shoulders, head and one arm, sunk to the waist in the others. */
function husk(g: Geo, p: V3, r: V3, c: PalName, i: number, moves: Anim, hat = false) {
  held(g, p, r, moves, (q, a) => {
    shell(q, [[0, -0.1, 0, 0.34, 0.3], [0, 0.45, 0, 0.36, 0.28], [0, 0.66, 0, 0.12, 0.12]], c, { sides: 5, anim: a })
    bead(q, [0, 0.86, 0.05], 0.31, 'xacThit', a)
    if (hat) shell(q, [[0, 0.92, 0.04, 0.36, 0.36], [0.03, 1.28, 0, 0, 0]], i % 2 ? 'sat' : 'datSam', { sides: 6, anim: a })
    arm(q, [[0.3, 0.46, 0], [0.62, 0.36 + (i % 3) * 0.16, 0.24], [0.72, 0.1 + (i % 3) * 0.32, 0.6]], [0.11, 0.09, 0.05], 'xacThit', 3, a)
    tris(q, [0.03, 0.92, 0.33, 0.2, 0.94, 0.27, 0.12, 0.8, 0.3, -0.03, 0.92, 0.33, -0.2, 0.94, 0.27, -0.12, 0.8, 0.3], 'matXanh', a)
  })
}

const GHIP = 2.3
const heave: Anim = (_x, y) => { const h = Math.max(0, y - GHIP); return [0.07 * h + 0.05, 0.05, 0.05 * h, 0.7] }
const tread = (s: number): Anim => (_x, y) => { const k = Math.max(0, (GHIP - y) / GHIP); return [0.05, s > 0 ? 0.26 * k : 0.1 * k, 0.74 * k * s, 0] }
const reach: Anim = (x, y, z) => { const b = heave(x, y, z); return [b[0], b[1] + 0.16 * Math.max(0, z), b[2] + 0.08, 0.7] }
const heapPaint: Paint = (i, j, h) => (['xacVai', 'mocSam', 'lamSam', 'xacVai', 'moc', 'cham'] as const)[(i * 5 + j * 3 + h) % 6]
/** Every coat, shield and spear nobody came for, drawn up by roots into one thing that walks. */
function great(g: Geo) {
  for (const s of [1, -1]) {
    arm(g, [[s * 0.62, 2.5, 0], [s * 0.98, 1.35, 0.2], [s * 0.9, 0.35, 0], [s * 0.92, 0, 0.1]], [0.66, 0.46, 0.52, 0.72], 'moc', 6, tread(s), (i, j) => (i === 2 ? 'mocSam' : j % 3 === i ? 'xacVai' : 'moc'))
    // toes are roots
    for (const k of [-0.5, 0.35]) skin(g, [[s * 0.92 + k * 0.6, 0.2, 0.5, 0.2, 0.18], [s * 0.96 + k * 1.3, 0, 1.15, 0, 0]], 'mocSam', { sides: 4, line, anim: tread(s) })
  }
  shell(g, [[0, 1.85, 0, 0.85, 0.66], [0, 2.5, -0.05, 1.2, 0.86], [0, 3.35, -0.12, 1.5, 1.08], [0, 4.1, 0, 1.36, 0.98], [0, 4.6, 0.25, 0.62, 0.6]], 'xacVai', { sides: 9, anim: heave, paint: heapPaint, flat: true, shape: (i, a) => 1 + 0.09 * Math.sin(a * 3 + i * 2) })
  // the one who looks out of it: a brow of iron, two lights, a jaw of roots
  shell(g, [[0, 4.12, 0.98, 0.26, 0.24], [0, 4.4, 1.0, 0.52, 0.46], [0, 4.85, 0.86, 0.6, 0.56], [0, 5.2, 0.7, 0.42, 0.42], [0, 5.42, 0.6, 0.1, 0.1]], 'xacThit', { sides: 8, anim: heave, cap: [0.1, 0.05], paint: (i, j) => (i > 1 ? (j % 3 ? 'sat' : 'datDam') : i === 1 ? (j > 2 && j < 6 ? 'mocSam' : 'xacThit') : 'moc') })
  for (const s of [1, -1]) {
    bead(g, [s * 0.24, 4.68, 1.4], 0.15, 'matXanh', heave, [1.2, 0.75, 0.8])
  }
  // roots have found their way out through the shoulders
  for (const [a, b, c] of [[[0.35, 4.45, -0.45], [0.55, 5.1, -0.75], [0.3, 5.75, -0.8]], [[1.0, 4.3, 0.3], [1.55, 4.75, 0.25], [1.75, 5.3, 0.5]]] as [V3, V3, V3][]) skin(g, limb([a, b, c], [0.13, 0.09, 0]), 'moc', { sides: 3, line, anim: heave })
  // right arm low, dragging a fist of roots; left arm out before it
  const R: V3[] = [[-1.2, 4.05, 0], [-2.0, 3.0, 0.25], [-1.95, 1.75, 0.8]], Lf: V3[] = [[1.2, 4.05, 0.05], [2.0, 3.3, 0.75], [1.5, 3.0, 1.95]]
  for (const [P, s] of [[R, -1], [Lf, 1]] as const) {
    arm(g, P as V3[], [0.6, 0.4, 0.44], 'moc', 6, reach, (i, j) => (j % 3 === i ? 'xacVai' : i ? 'mocSam' : 'moc'), [undefined, 0.16])
    const h = P[2]
    for (const k of [-1, 0, 1]) skin(g, [[h[0] + k * 0.24, h[1] - (s < 0 ? 0.2 : 0), h[2] + (s < 0 ? 0.1 : 0.2), 0.14], s < 0 ? [h[0] + k * 0.42, h[1] - 0.95, h[2] + 0.36, 0] : [h[0] + k * 0.45 - 0.1, h[1] - 0.12, h[2] + 0.95, 0]], 'mocSam', { sides: 3, line, anim: reach })
  }
  const men: [V3, V3, PalName, boolean][] = [
    [[-1.05, 4.2, -0.3], [-0.2, -0.6, 0.6], 'lamSam', true], [[1.1, 4.25, -0.35], [-0.3, 0.5, -0.5], 'xacVai', false],
    [[0.62, 3.1, 0.85], [1.05, 0.3, -0.5], 'cham', false], [[-0.6, 2.65, 0.75], [1.25, -0.2, 0.7], 'xacVai', true],
    [[0.1, 3.5, -1.0], [-1.1, 0.4, 0.2], 'lamSam', true],
  ]
  men.forEach(([p, r, c, hat], i) => husk(g, p, r, c, i, heave, hat))
  // what they carried
  disc(g, [-0.2, 3.85, 0.95], [-0.35, -0.3, 0], 0.5, 7, 'dai', heave, 0, 6); disc(g, [1.25, 2.75, -0.5], [0.2, 2.2, 0], 0.55, 7, 'romSam', heave, 1, 7); disc(g, [-0.9, 3.1, -0.95], [0.2, 3.7, 0], 0.62, 6, 'sat', heave, 0, 5)
    for (const [a, b] of [[[0.5, 4.0, -0.5], [1.15, 5.75, -1.1]], [[-0.5, 4.1, -0.5], [-0.75, 5.95, -0.9]], [[-1.0, 3.4, -0.4], [-2.2, 4.5, -1.25]]] as [V3, V3][]) { stick(g, a, b, 0.055, 'goSam', heave, 3); skin(g, [[...b, 0.11], [...along(a, b, 1.25), 0]] as Ring[], 'sat', { sides: 3, line, anim: heave }) }
  for (const P of [[[-0.9, 2.2, 0.62], [-0.1, 2.9, 1.12], [0.9, 3.6, 0.85]], [[1.0, 2.1, -0.4], [0.3, 2.9, -1.02], [-0.9, 3.9, -0.8]]] as V3[][]) arm(g, P, [0.17, 0.13, 0.05], 'moc', 4, heave)
}
function greatFar(g: Geo) {
  for (const s of [1, -1]) skin(g, [[s * 0.7, 2.4, 0, 0.6], [s * 0.94, 0, 0.1, 0.66]], 'moc', { sides: 4, line, anim: tread(s) })
  shell(g, [[0, 1.85, 0, 0.85, 0.66], [0, 3.35, -0.12, 1.5, 1.08], [0, 4.6, 0.2, 0.9, 0.75]], 'xacVai', { sides: 5, anim: heave, flat: true, paint: (i, j) => (['xacVai', 'moc', 'xacVai', 'mocSam', 'lamSam'] as const)[(i * 2 + j) % 5] })
  shell(g, [[0, 4.2, 0.98, 0.34, 0.3], [0, 4.85, 0.86, 0.62, 0.58], [0, 5.42, 0.6, 0, 0]], 'xacThit', { sides: 4, anim: heave, paint: i => (i ? 'sat' : 'xacThit') })
  for (const s of [1, -1]) tris(g, [s * 0.08, 4.78, 1.5, s * 0.46, 4.84, 1.36, s * 0.26, 4.52, 1.44], 'matXanh', heave)
  skin(g, [[-1.2, 4.0, 0, 0.5], [-2.0, 2.6, 0.5, 0.42], [-1.95, 0.9, 1.1, 0.1]], 'mocSam', { sides: 3, line, anim: reach, paint: i => (i ? 'mocSam' : 'moc') })
  skin(g, [[1.2, 4.0, 0, 0.5], [2.0, 3.3, 0.75, 0.4], [1.45, 2.9, 2.6, 0.1]], 'mocSam', { sides: 3, line, anim: reach, paint: i => (i ? 'mocSam' : 'moc') })
  tris(g, [-1.4, 4.1, -0.5, -0.6, 4.1, -0.7, -1.2, 5.2, -0.4, 0.7, 4.1, -0.7, 1.5, 4.0, -0.4, 1.3, 5.1, -0.5, 0.5, 4.2, -0.4, 0.62, 4.2, -0.4, 1.15, 6.0, -1.1, -0.45, 4.2, -0.5, -0.57, 4.2, -0.5, -0.8, 6.2, -0.9], 'lamSam', heave)
}
/** Let go of by the roots, the heap is only a heap again. */
function greatDown(g: Geo) {
  shell(g, [[0, -0.05, 0, 1.95, 1.6], [0.1, 0.42, 0, 1.45, 1.15], [-0.1, 0.8, -0.15, 0.6, 0.5]], 'xacVai', { sides: 7, cap: [undefined, 0.08], paint: (i, j) => (['xacVai', 'mocSam', 'moc', 'xacVai', 'lamSam'] as const)[(i * 3 + j * 2) % 5], shape: (i, a) => 1 + 0.16 * Math.sin(a * 3 + i * 2.4) })
  for (const [p, r, d] of [[[-0.85, 0.36, 0.75], [0.35, 2.4, 0.1], DRESS.xac], [[1.0, 0.34, 0.35], [0.1, -1.9, 0.35], DRESS.xacKy], [[0.05, 0.66, -0.5], [-0.12, 1.0, 0], DRESS.xac]] as [V3, V3, Dress][]) g.at(p, q => dummy(q, [0, 0, 0], 0, d), r)
  disc(g, [1.3, 0.42, -0.85], [-1.1, 0.5, 0], 0.5, 7, 'dai', undefined, 0, 6); disc(g, [-1.4, 0.4, -0.5], [-1.2, -0.6, 0], 0.55, 6, 'sat', undefined, 0, 5)
  stick(g, [-0.3, 0.7, -0.4], [-1.5, 1.35, -1.3], 0.05, 'goSam', undefined, 3)
  arm(g, [[-1.9, 0, 1.2], [-0.9, 0.62, 1.25], [0.5, 0.1, 1.9]], [0.16, 0.13, 0.03], 'moc', 3)
}

// ------------------------------------------------------------------ the list

const P: Record<string, Pose> = {
  bo: { right: [[-0.45, 0.74, -0.02], [-0.42, 0.86, 0.24]], left: [[0.46, 0.76, 0.06], [0.4, 0.84, 0.3]], lean: 0.06 },
  cung: { right: [[-0.5, 0.94, 0.04], [-0.12, 1.0, 0.24]], left: [[0.42, 0.9, 0.24], [0.3, 0.94, 0.5]], lean: 0.03 },
  ky: { right: [[-0.47, 0.76, -0.1], [-0.4, 0.78, 0.2]], left: [[0.42, 0.74, 0.08], [0.16, 0.76, 0.36]], lean: 0.16, ride: true },
  khien: { right: [[-0.52, 0.72, -0.02], [-0.56, 0.78, 0.26]], left: [[0.44, 0.76, 0.14], [0.2, 0.82, 0.42]], lean: 0.1, wide: 1.22 },
  phap: { right: [[-0.48, 0.84, 0.06], [-0.46, 1.0, 0.34]], left: [[0.46, 0.84, 0.12], [0.5, 1.02, 0.42]], robe: true },
  // slumped from the hips, the head hanging to one side, the right arm out before it
  xac: { right: [[-0.36, 1.02, 0.36], [-0.26, 1.2, 0.84]], left: [[0.42, 0.7, 0.06], [0.44, 0.42, 0.16]], lean: 0.42, roll: 0.1, nod: -0.4, tilt: -0.28 },
  xacKy: { right: [[-0.36, 1.0, 0.32], [-0.26, 1.12, 0.72]], left: [[0.44, 0.74, 0.02], [0.4, 0.52, 0.22]], lean: 0.44, roll: -0.12, nod: -0.38, tilt: 0.28, ride: true },
  xacGiap: { right: [[-0.44, 1.0, 0.32], [-0.36, 1.1, 0.72]], left: [[0.52, 0.74, 0.1], [0.46, 0.72, 0.4]], lean: 0.34, roll: 0.08, nod: -0.36, tilt: 0.2, wide: 1.22 },
}
/** where a rider's feet would stand, that his seat may be on the horse */
const SEAT: V3 = [0, 0.76, -0.12]
const LANCE: [V3, V3] = [[-0.44, 0.42, -0.72], [-0.34, 1.5, 1.75]]
function pennon(g: Geo, anim: Anim, c1: PalName, c2: PalName) {
  const [a, b] = LANCE, p = along(a, b, 0.95), q = along(a, b, 0.8)
  tris(g, [...p, ...q, q[0] - 0.05, q[1] - 0.02, q[2] - 0.55], c1, (x, y, z) => { const m = anim(x, y, z), k = Math.max(0, p[2] - z); return [0.22 * k, m[1] + 0.12 * k, m[2], m[3] - k * 2] })
  tris(g, [...p, q[0] - 0.05, q[1] - 0.02, q[2] - 0.55, p[0] - 0.04, p[1] + 0.12, p[2] - 0.62], c2, (x, y, z) => { const m = anim(x, y, z), k = Math.max(0, p[2] - z); return [0.22 * k, m[1] + 0.12 * k, m[2], m[3] - k * 2] })
}
const mounted = (g: Geo, dead: boolean, far: boolean) => {
  const h = HIDE[dead ? 'xacKy' : 'ky'], d = DRESS[dead ? 'xacKy' : 'ky'], p = P[dead ? 'xacKy' : 'ky'], a = dead ? 0.52 : 0.6, sway = canter(a).man
  const seat: Walk = { leg: () => sway, skirt: sway, top: dead ? (_x, y) => [0.1 * Math.max(0, y - HIP), 0.05, 0.05, -1.2] : sway, arm: dead ? (_x, y) => [0.1 * Math.max(0, y - HIP), 0.07, 0.05, -1.2] : sway }
  const lance = (q: Geo, w: Walk) => {
    if (dead) { if (far) return stick(q, [0.36, 0.7, 0.5], [0.62, 0.1, -0.7], 0.045, 'goSam', w.arm, 3); stick(q, [0.36, 0.72, 0.55], [0.62, 0.1, -0.7], 0.035, 'goSam', w.arm); return }
    spear(q, ...LANCE, w.arm, { far, tuft: far ? undefined : 'trang', r: 0.036 }); if (!far) pennon(q, w.arm, 'trang', 'chamNhat')
  }
  if (far) { horseFar(g, h, a); g.at(SEAT, q => speck(q, d, p, seat, lance, 4)) }
  else {
    if (cut === 'body') { horse(g, h, a); saddle(g, h, canter(a).body, dead ? 'lamSam' : 'chamNhat') }
    g.at(SEAT, q => (dead ? man(q, d, p, seat, lance) : man(q, d, p, seat, undefined, lance)))
  }
}
/** ribbons and bells of the sorcerer */
function charms(g: Geo, w: Walk) {
  const flow: Anim = (_x, y, z) => { const k = Math.max(0, 0.95 - y); return [0.12 * k, w.top(0, 0, 0)[1], 0.12 * k, z * 3 + _x * 4] }
  ;(['tim', 'lamSam', 'tim', 'lamSam'] as const).forEach((c, i) => { const x = (i - 1.5) * 0.15; blade(g, [[x, 0.95, -0.25], [x * 1.5, 0.55, -0.38], [x * 1.8, 0.12 + (i % 2) * 0.1, -0.56]], [0.05, 0.06, 0.035], [1, 0, 0], c, { line, anim: flow }) })
  // the bronze mirror on the breast
  g.at([0, 0.9, 0.262], q => { disc(q, [0, 0, 0], [0, 0, 0], 0.12, 7, 'dong', w.top) }, [-0.12, 0, 0])
  for (const a of [-1.1, -0.4, 0.4, 1.1]) bead(g, [Math.sin(a) * 0.3, 0.6, Math.cos(a) * 0.28], 0.05, 'dong', w.top)
}
const STAFF: [V3, V3] = [[-0.52, 0.02, 0.36], [-0.44, 2.0, 0.36]]

const make: Record<Kind, Shapes> = {
  bo: {
    height: 1.95, pace: 13,
    near: g => man(g, DRESS.bo, P.bo, march(0.31), (q, w) => buckler(q, w.arm), (q, w) => spear(q, [-0.5, 0.16, -0.42], [-0.36, 1.86, 0.98], w.arm, { tuft: 'toc' })),
    far: g => speck(g, DRESS.bo, P.bo, march(0.31), (q, w) => { spear(q, [-0.5, 0.16, -0.42], [-0.36, 1.86, 0.98], w.arm, { far: true }); disc(q, SHIELD.p, SHIELD.r, 0.4, 6, 'dai', w.arm); disc(q, [SHIELD.p[0] + 0.03, SHIELD.p[1] + 0.03, SHIELD.p[2] + 0.07], SHIELD.r, 0.15, 3, 'thep', w.arm) }),
    fallen: g => { asleep(g, DRESS.bo, 0.35); spear(g, [0.72, 0.05, 1.25], [0.86, 0.06, -0.85], none.top, { far: true }); disc(g, [-0.72, 0.07, 0.35], [-PI / 2 + 0.12, 0, 0], 0.37, 8, 'dai'); disc(g, [-0.72, 0.1, 0.35], [-PI / 2 + 0.12, 0, 0], 0.13, 4, 'thep') },
  },
  cung: {
    height: 1.9, pace: 13,
    near: g => man(g, DRESS.cung, P.cung, march(0.3), (q, w) => {
      bow(q, w.arm); quiver(q, w.top)
      stick(q, [-0.12, 1.0, 0.18], [0.37, 0.97, 0.92], 0.016, 'rom', w.arm, 3); point(q, [0.36, 0.97, 0.9], [0.44, 0.965, 1.02], 0.04, 'thep', w.arm)
    }, undefined, true),
    far: g => speck(g, DRESS.cung, P.cung, march(0.3), (q, w) => { bow(q, w.arm, true); quiver(q, w.top, true) }),
    fallen: g => { asleep(g, DRESS.cung, -0.4); g.at([0.75, 0.06, 0.15], q => q.at([-BOW.p[0], -BOW.p[1], -BOW.p[2]], r => bow(r, none.top, true)), [-PI / 2, 0.2, 0.3]); for (const [x, a] of [[-0.62, 0.3], [-0.74, -0.15], [-0.56, 0.05]]) stick(g, [x, 0.05, 0.75], [x + a, 0.05, 0.05], 0.016, 'rom', undefined, 3) },
  },
  ky: {
    height: 2.75, pace: 14, draft: 0.7,
    near: g => mounted(g, false, false), far: g => mounted(g, false, true),
    fallen: g => { g.at([-0.1, 0, -0.55], q => horseDown(q, HIDE.ky)); dummy(g, [0.35, 0, 1.0], 1.25, DRESS.ky); spear(g, [-1.3, 0.05, 1.5], [1.4, 0.06, 1.75], none.top, { far: true }) },
  },
  khien: {
    height: 2.2, pace: 10.5,
    near: g => man(g, DRESS.khien, P.khien, march(0.28), (q, w) => {
      pavise(q, w.top)
    }, (q, w) => {
      // a broad sabre at the ready
      stick(q, [-0.57, 0.7, 0.2], [-0.57, 0.86, 0.3], 0.035, 'dai', w.arm); blade(q, [[-0.57, 0.84, 0.28], [-0.58, 1.2, 0.46], [-0.6, 1.55, 0.44], [-0.61, 1.74, 0.34]], [0.045, 0.06, 0.07, 0], [0, -0.4, 1], 'thep', { line, anim: w.arm })
    }),
    far: g => speck(g, DRESS.khien, P.khien, march(0.28), (q, w) => {
      held(q, WALL.p, WALL.r, w.top, (r, a) => { const t = [-0.52, -0.7, 0, 0.52, -0.7, 0, 0.52, 0.76, 0, -0.52, -0.7, 0, 0.52, 0.76, 0, -0.52, 0.76, 0]; tris(r, t, 'sat', a); for (const x of [-0.45, 0.45]) tris(r, [x - 0.08, -0.7, 0.02, x + 0.08, -0.7, 0.02, x + 0.08, 0.76, 0.02, x - 0.08, -0.7, 0.02, x + 0.08, 0.76, 0.02, x - 0.08, 0.76, 0.02], 'thep', a); tris(r, [-0.52, 0.76, 0, 0.52, 0.76, 0, 0.52, 0.7, -0.14, -0.52, 0.76, 0, 0.52, 0.7, -0.14, -0.52, 0.7, -0.14], 'thep', a) })
      tris(q, [-0.6, 0.85, 0.24, -0.6, 0.86, 0.36, -0.62, 1.74, 0.34], 'thep', w.arm)
    }),
    fallen: g => { asleep(g, DRESS.khien, 0.25, [0.16, 0, 0], 0, 1.18); g.at([-0.98, 0.09, 0.15], q => { sheet0(q, [-0.72, -0.5, 0.5, 0.72].map(z => [-0.5, 0, 0.5].map((x): V3 => [x, 0.08 - x * x * 0.3, z])), 'sat', { line, paint: i => (i === 1 ? 'sat' : 'thep') }) }, [0, 0.14, 0.06]); tris(g, [0.86, 0.05, 0.5, 0.97, 0.05, 0.5, 0.98, 0.06, -0.35], 'thep') },
  },
  xe: { height: 2.4, pace: 9, draft: 0.5, near: ram, far: ramFar, fallen: ramDown },
  nem: { height: 3.5, pace: 8.5, draft: 0.5, near: sling, far: slingFar, fallen: slingDown },
  phap: {
    height: 2.6, pace: 10,
    near: g => man(g, DRESS.phap, P.phap, march(0.24), (q, w) => charms(q, w), (q, w) => crook(q, w.arm, ...STAFF)),
    far: g => speck(g, DRESS.phap, P.phap, march(0.24), (q, w) => {
      stick(q, ...STAFF, 0.045, 'mocSam', w.arm, 3); bead(q, [STAFF[1][0], 2.3, 0.34], 0.15, 'linh', w.arm)
      tris(q, [-0.8, 2.05, 0.36, -0.44, 2.0, 0.4, -0.44, 2.14, 0.36, -0.08, 2.05, 0.36, -0.44, 2.0, 0.4, -0.44, 2.14, 0.36], 'vai', w.arm)
    }),
    fallen: g => { asleep(g, DRESS.phap, 0.3); g.at([0.8, 0.09, 0.2], q => { stick(q, [0, 0, 1.0], [0, 0, -0.95], 0.036, 'mocSam'); bead(q, [0, 0.02, -1.08], 0.12, 'vai', undefined, [0.8, 0.7, 1.4]); for (const s of [1, -1]) arm(q, [[s * 0.06, 0.02, -1.05], [s * 0.28, 0.02, -1.1], [s * 0.26, 0.02, -0.85]], [0.05, 0.04, 0.01], 'romSam', 3) }, [0, -0.12, 0]) },
  },
  xac: {
    height: 1.8, pace: 7.6,
    near: g => man(g, DRESS.xac, P.xac, drag(0.36), (q, w) => { stick(q, [0.4, 0.62, 0.26], [0.56, 0.2, -0.5], 0.032, 'goSam', w.top); tris(q, [0.38, 0.6, 0.2, 0.44, 0.6, 0.2, 0.39, 0.72, 0.36], 'goSam', w.top) }),
    far: g => speck(g, DRESS.xac, P.xac, drag(0.36), (q, w) => stick(q, [0.4, 0.62, 0.26], [0.56, 0.2, -0.5], 0.045, 'goSam', w.top, 3)),
    fallen: g => { asleep(g, DRESS.xac, -0.8); stick(g, [0.7, 0.04, 0.7], [0.92, 0.05, -0.05], 0.034, 'goSam') },
  },
  xacKy: {
    height: 2.5, pace: 12, draft: 0.7,
    near: g => mounted(g, true, false), far: g => mounted(g, true, true),
    fallen: g => { g.at([-0.1, 0, -0.55], q => horseDown(q, HIDE.xacKy)); dummy(g, [0.35, 0, 1.0], 1.25, DRESS.xacKy); stick(g, [-0.9, 0.05, 1.5], [0.1, 0.06, 1.75], 0.04, 'goSam') },
  },
  xacGiap: {
    height: 1.95, pace: 6.4,
    near: g => man(g, DRESS.xacGiap, P.xacGiap, drag(0.34), (q, w) => pavise(q, w.arm, true)),
    far: g => speck(g, DRESS.xacGiap, P.xacGiap, drag(0.34), (q, w) => held(q, DRAGGED.p, DRAGGED.r, w.arm, (r, a) => tris(r, [-0.42, -0.66, 0, 0.5, -0.7, 0, 0.5, 0.2, 0, -0.42, -0.66, 0, 0.5, 0.2, 0, -0.42, 0.66, 0, -0.42, 0.66, 0, -0.06, 0.4, 0, -0.42, 0.6, -0.14], 'datDam', a))),
    fallen: g => { asleep(g, DRESS.xacGiap, -0.5, [0.1, 0, 0], 0, 1.18); g.at([-0.92, 0.09, 0.2], q => { tris(q, [-0.45, 0.04, -0.6, 0.4, 0.04, -0.2, 0.45, 0.04, 0.65, -0.45, 0.04, -0.6, 0.45, 0.04, 0.65, -0.48, 0.04, 0.6], 'datDam'); tris(q, [-0.1, 0.07, -0.2, 0.15, 0.07, 0.1, -0.12, 0.07, 0.3], 'sat') }, [0, 0.2, 0.05]) },
  },
  xacKhong: { height: 5.6, pace: 3.3, draft: 1.4, near: great, far: greatFar, fallen: greatDown },
  ...BEASTS,
}

/** his right shoulder, about which the arm turns */
export const shoulderOf = (p: Pose): V3 => {
  const l = p.lean ?? 0, h = 0.99 - HIP, s: V3 = [-0.23 * (p.wide ?? 1), HIP + h * Math.cos(l), h * Math.sin(l)]
  return p.ride ? [s[0] + SEAT[0], s[1] + SEAT[1], s[2] + SEAT[2]] : s
}
/** none for those who strike with all of themselves */
const shoulder = (k: Kind): V3 | null => (P[k] && k !== 'cung' ? shoulderOf(P[k]) : null)

export interface Shapes { near(g: Geo): void; far(g: Geo): void; fallen(g: Geo): void; height: number; pace: number; draft?: number }
/** All the pieces one soldier is drawn from; `at` his shoulder, or null when his arm stays on him. */
export function cutOut(o: Shapes, at: V3 | null, grow = 1): FoeModel {
  const shape = (f: (g: Geo) => void) => { const g = new Geo(); f(g); const q = g.build(); return grow === 1 ? q : q.scale(grow, grow, grow) }
  let arm: FoeModel['arm'] = null
  if (at) { cut = 'arm'; const geo = shape(o.near); cut = 'body'; geo.translate(-at[0] * grow, -at[1] * grow, -at[2] * grow); arm = { geo, pivot: [at[0] * grow, at[1] * grow, at[2] * grow] } }
  return { arm, geo: shape(o.near), far: shape(o.far), fallen: shape(o.fallen), height: o.height, pace: o.pace, draft: o.draft ?? 0.9 }
}

const done = new Map<Kind, FoeModel>()
/** Built on first use, kept for good. */
export function foeModel(k: Kind): FoeModel {
  let m = done.get(k)
  if (!m) done.set(k, (m = cutOut(make[k], shoulder(k), (BIG as Partial<Record<Kind, number>>)[k] ?? 1)))
  return m
}
