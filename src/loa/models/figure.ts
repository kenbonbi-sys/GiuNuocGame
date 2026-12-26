/**
 * The tailor and the armourer of the twenty generals. Everybody stands on the bones of the villagers (people.ts): a big
 * head, short strong limbs, feet at y = 0, looking to +z, the RIGHT HAND AT -x. What differs is cut here: `general` dresses
 * the body from a `Dress`, and the pieces below (hats, armour, weapons) are put on by hand.
 *
 *   general({ top: 'son', low: 'toc', trim: 'vang', hair: 'bui', hold: { swing: 'chem', weapon: sword() } },
 *     (g, at) => { at.head((q, a) => turban(q, 'son', 'vang', a)); quiver(g, at) })
 *
 * Three spaces to work in:
 *   the body    y up, as it stands. `at` knows where things are and how each of them moves when he walks
 *   the head    origin in the middle of the skull, which is R wide to every side. Hats are built in it
 *   the grip    origin in the middle of the right fist. Blades and poles: +y runs to the tip, +z is the edge.
 *               Bows, crossbows and guns: +z runs to the target, +y is up
 * Every piece takes the sway of what it hangs on as its last word, so that nothing is left behind by a step.
 * They are looked at from high above and sixty pixels tall: hats, shoulders, capes and weapons do the telling.
 */
import * as THREE from 'three'
import { Geo, type PartOpts } from '../../render/geo.ts'
import type { PalName } from '../../render/palette.ts'
import { TAU, clamp, lerp } from '../../core/math.ts'
import { bead as bead8, loft, rod } from '../../models/world/kit.ts'
import { blade as carve } from '../../models/boss/kit.ts'
import { blade as strip, limb, sheet, skin, type Anim, type Paint, type Ring, type SkinOpts } from '../../models/swarm/shape.ts'
import type { HeroModel, V3 } from './types.ts'

export { Geo, TAU, carve, clamp, lerp, limb, loft, rod, sheet, skin, strip }
export type { HeroModel, PalName, Paint, PartOpts, Ring, V3 }
export type Sway = Anim

/** ink weight of everything here */
export const line = 0.35
/** heights on the body, before `size`: the belt, the shoulders, the middle of the head, and how wide the skull is */
export const HIP = 0.54, SHOULDER = 1.0, HEAD = 1.33, R = 0.29
const PI = Math.PI

// ------------------------------------------------------------------ small tools

export const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const between = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
/** Skin over rings [x, y, z, half width, half depth] that stand on one another: side 0 is the back, half way round the front. */
export const shell = (g: Geo, rings: Ring[], c: PalName, o: SkinOpts = {}) => skin(g, rings, c, { side: [1, 0, 0], line, ...o })
/** A limb, sleeve or roll of cloth through points. */
export const tube = (g: Geo, path: V3[], r: number[], c: PalName, o: SkinOpts = {}) => skin(g, limb(path, r), c, { sides: 6, line, ...o })
export const stick = (g: Geo, a: V3, b: V3, r: number, c: PalName, sway?: Sway, n = 5) => rod(g, a, b, r, r, n, c, { line, anim: sway })
export const bead = (g: Geo, p: V3, r: number, c: PalName, sway?: Sway, s?: V3) => bead8(g, p, r, c, { line, anim: sway, s })
/** Smooth ball of twenty faces. */
export const ball = (g: Geo, p: V3, r: number, c: PalName, sway?: Sway, s?: V3) => g.ball(r, 0, c, { p, s, flat: false, line, anim: sway })
export const tris = (g: Geo, t: number[], c: PalName, sway?: Sway) => g.tris(t, c, { line, anim: sway })
/** A bossed plate looking along +z before it is turned by `r`: buckles, mirrors, coins. */
export function disc(g: Geo, p: V3, r: V3, rad: number, c: PalName, c2?: PalName, sway?: Sway, n = 10) {
  held(g, p, r, sway, (q, a) => {
    q.lathe([[rad, 0], [rad * 0.94, rad * 0.24], [rad * 0.7, rad * 0.3], [0, rad * 0.36]], n, c, { r: [PI / 2, 0, 0], line, anim: a })
    if (c2) q.lathe([[rad * 0.55, rad * 0.3], [rad * 0.4, rad * 0.5], [0, rad * 0.6]], Math.max(6, n - 2), c2, { r: [PI / 2, 0, 0], line, anim: a })
  })
}
/**
 * Works in a space moved to `p` and turned by `r`, and hands on the motion of that spot in its own terms, so that what is
 * put down there goes wherever the body goes and does not swing about by itself.
 */
export function held(g: Geo, p: V3, r: V3, sway: Sway | undefined, f: (g: Geo, a: Sway | undefined) => void) {
  let still: Sway | undefined
  if (sway) {
    const m = sway(...p), v = new THREE.Vector3(m[0], m[1], m[2]).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)).invert())
    still = () => [v.x, v.y, v.z, m[3]]
  }
  g.at(p, q => f(q, still), r)
}
/** Adds the flutter of something light to the sway of what it hangs on: `f` gives how far each point flies, 0 at the root. */
export const flutter = (base: Sway | undefined, f: (x: number, y: number, z: number) => [number, number, number, number]): Sway => (x, y, z) => {
  const a = base?.(x, y, z) ?? [0, 0, 0, 0], b = f(x, y, z), ca = Math.cos(a[3]), sa = Math.sin(a[3]), cb = Math.cos(b[3])
  // two waves of one speed make one wave again; the phase follows the greater of them
  const la = Math.hypot(a[0], a[1], a[2]), lb = Math.hypot(b[0], b[1], b[2])
  if (lb > la) { const k = ca * cb + sa * Math.sin(b[3]); return [b[0] + a[0] * k, b[1] + a[1] * k, b[2] + a[2] * k, b[3]] }
  const k = ca * cb + sa * Math.sin(b[3])
  return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k, a[3]]
}

// ------------------------------------------------------------------ what a general may wear

export type Hair = 'bui' /* drawn up into a topknot */ | 'xoa' /* long, loose down the back */ | 'duoi' /* tied at the nape, a tail */ | 'bui sau' /* knot at the back of the head */ | 'ngan' /* cut short */
export type Beard = 'ria' /* moustache */ | 'chom' /* moustache and chin tuft */ | 'dai' /* long, to the chest */ | 'quai' /* full, along the jaw */
export interface Face {
  beard?: Beard
  /** 0 calm .. 1 fierce: how the brows slant */
  stern?: number
  /** thickness of the brows, 1 */
  brow?: number
  /** false for the old and the weathered */
  blush?: boolean
}
export interface Cape {
  c: PalName
  /** border and lower edge */
  trim?: PalName
  /** how low it hangs: 0.1 to the ground .. 0.6 to the belt */
  low?: number
  /** half width at the hem */
  wide?: number
  /** colour of the clasps on the shoulders, or null for none */
  clasp?: PalName | null
}
export interface Armour {
  /** laced plates in rows, or fish scales */
  kind: 'phien' | 'vay'
  c: PalName; c2: PalName
  /** plate over the heart */
  mirror?: PalName
  /** rows of the same hanging over the hips, 0 = none */
  skirt?: number
}
export interface Hold {
  swing: HeroModel['swing']
  /** draws it in the grip space; `a` is its sway */
  weapon: (g: Geo, a: Sway | undefined) => void
  /** how the weapon sits in the fist (radians, x then y then z). Left out, it is the usual one for its swing */
  grip?: V3
  /** the fist, seen from the shoulder. Left out, half raised in front of the hip */
  hand?: V3
  /** in the grip space; left out for those who strike by hand */
  muzzle?: V3
}
export interface Dress {
  /** the whole figure; generals are a little taller than everybody (1.12) */
  size?: number
  /** shoulders and chest, 1 */
  wide?: number
  /** a woman's shape */
  lady?: boolean
  skin?: PalName
  face?: Face
  /** null under a helmet that hides all of it */
  hair?: Hair | null
  hairC?: PalName
  /** the band that ties the hair */
  tie?: PalName
  /** coat or robe, its borders */
  top: PalName; trim?: PalName
  /** crossed collar, round collar, bodice tied at the neck, or bare chest */
  collar?: 'cheo' | 'tron' | 'yem' | 'tran'
  /** how low the coat reaches: 0.08 a robe, 0.3 to the knee, undefined: tucked in the belt */
  hem?: number
  /** how wide it stands there (0.38) */
  flare?: number
  /** open in front */
  slit?: boolean
  /** trousers, a long skirt, or a loincloth and bare legs */
  legs?: 'quan' | 'vay' | 'kho'
  low: PalName
  /** boots to the knee, or low shoes under the trousers; left out, barefoot */
  boot?: PalName; shoe?: PalName
  belt?: PalName; buckle?: PalName
  /** cloth tied round the waist, its ends hanging in front */
  sash?: PalName
  /** narrow, wide, or bare arms */
  sleeve?: 'hep' | 'rong' | 'tran'
  /** colour of the sleeves when it is not that of the coat */
  arm?: PalName
  /** bracers */
  guard?: PalName
  armour?: Armour
  /** plates on the shoulders */
  shoulder?: { c: PalName; c2: PalName; rows?: number }
  cape?: Cape
  /** where the left fist is held (x > 0), in the body; left out, the arm swings */
  left?: V3
  /** swing of the feet, 0.24, and the speed of the step, 10 */
  walk?: number; pace?: number
  hold: Hold
}

/** What the pieces need to know of the body they are put on. */
export interface At {
  /** Works in the space of the head: hats */
  head(f: (g: Geo, a: Sway) => void): void
  /** shoulders and chest as wide as the dress says */
  wide: number
  /** left fist, left hip where a scabbard hangs, middle of the back between the shoulder blades */
  left: V3; hip: V3; back: V3
  /** half width and half depth of the trunk at a height */
  girth(y: number): [number, number]
  /** how things move: all above the belt, the left arm, the coat, a leg (1 = left, -1 = right) */
  top: Sway; arm: Sway; coat: Sway; leg(s: number): Sway
}

// ------------------------------------------------------------------ the skull and what is painted on it

/** height, half width, half depth, how far forward */
const SKULL: [number, number, number, number][] = [
  [-0.275, 0.09, 0.09, 0.05], [-0.215, 0.185, 0.19, 0.03], [-0.1, 0.262, 0.262, 0.012], [0.04, 0.287, 0.284, 0], [0.15, 0.262, 0.262, -0.005], [0.235, 0.18, 0.185, -0.01], [0.287, 0.04, 0.04, -0.012],
]
/** Point on the skull: `yaw` from the front (left cheek > 0), `y` above the middle, `lift` off the skin. */
export function onHead(yaw: number, y: number, lift = 0): V3 {
  let i = 0
  while (i < SKULL.length - 2 && y > SKULL[i + 1][0]) i++
  const a = SKULL[i], b = SKULL[i + 1], t = clamp((y - a[0]) / (b[0] - a[0])), w = lerp(a[1], b[1], t) + lift, h = lerp(a[2], b[2], t) + lift
  return [Math.sin(yaw) * w, y, lerp(a[3], b[3], t) + Math.cos(yaw) * h]
}
/** A strip painted on the skin through [yaw, y], half width `w` up and down. */
export function streak(g: Geo, pts: [number, number][], w: (t: number) => number, c: PalName, a?: Sway, lift = 0.008) {
  const n = pts.length - 1
  sheet(g, [-1, 1].map(s => pts.map(([yaw, y], i) => onHead(yaw, y + s * w(i / n), lift))), c, { line: 0.2, anim: a })
}
function dot(g: Geo, yaw: number, y: number, rx: number, ry: number, c: PalName, a?: Sway, n = 8, lift = 0.007) {
  const t: number[] = [], at = (k: number) => { const q = (k / n) * TAU; return onHead(yaw + (Math.cos(q) * rx) / 0.28, y + Math.sin(q) * ry, lift) }, m = onHead(yaw, y, lift + 0.003)
  for (let i = 0; i < n; i++) t.push(...m, ...at(i), ...at(i + 1))
  g.tris(t, c, { line: 0.15, anim: a, flat: false })
}

function face(g: Geo, d: Dress, a: Sway) {
  const f = d.face ?? {}, st = f.stern ?? 0.4, bw = (f.brow ?? 1) * (d.lady ? 0.011 : 0.018), hair = d.hairC ?? 'toc'
  for (const s of [1, -1]) {
    dot(g, s * 0.37, 0.005, 0.04, d.lady ? 0.046 : 0.042, 'muc', a)
    g.add(new THREE.CircleGeometry(0.012, 4), 'bot', { p: onHead(s * 0.37 + 0.035, 0.022, 0.014), r: [0, s * 0.37, 0], line: 0, anim: a })
    streak(g, [[s * 0.16, 0.085 - st * 0.03], [s * 0.36, 0.112], [s * 0.6, 0.09 + st * 0.03]], t => bw * (1.1 - Math.abs(t - 0.35)), hair, a, 0.012)
    if (d.lady) streak(g, [[s * 0.26, 0.05], [s * 0.4, 0.058], [s * 0.56, 0.035]], () => 0.008, 'muc', a, 0.011)
    if (f.blush !== false) dot(g, s * 0.68, -0.085, 0.045, 0.036, 'sen', a, 7)
    // ears; long loose hair hides them
    if (d.hair !== 'xoa') ball(g, onHead(s * 1.6, -0.02, 0.008), 0.05, d.skin ?? 'daNguoi', a, [0.5, 1.15, 0.8])
  }
  ball(g, onHead(0, -0.04, 0.006), 0.034, d.skin ?? 'daNguoi', a, [0.85, 1.05, 0.9])
  if (d.lady) dot(g, 0, -0.128, 0.04, 0.016, 'son', a, 6)
  else streak(g, [[-0.17, -0.145], [0, -0.151], [0.17, -0.145]], t => 0.011 * Math.sin(PI * (0.2 + t * 0.6)), 'sonSam', a)
  if (f.beard) beard(g, f.beard, hair, a)
}

function beard(g: Geo, k: Beard, c: PalName, a: Sway) {
  for (const s of [1, -1]) {
    // whiskers from under the nose, laid on the cheek; long ones fall beside a long beard
    const l = k === 'dai' ? 0.17 : 0.02, W = k === 'ria' ? 0.013 : 0.016
    const m: V3[] = [onHead(s * 0.02, -0.092, 0.014), onHead(s * 0.17, -0.098, 0.022), onHead(s * 0.33, -0.118, 0.022), onHead(s * 0.47, k === 'quai' ? -0.14 : -0.152, 0.018), plus(onHead(s * (k === 'quai' ? 0.62 : 0.52), k === 'quai' ? -0.13 : -0.175, 0.02), [0, -l, 0.015])]
    strip(g, m, [W * 0.7, W * 1.15, W * 1.1, W * 0.75, 0.002], [s * 0.35, 1, 0.15], c, { line, anim: a })
  }
  if (k === 'ria') return
  if (k === 'quai') {
    // along the jaw from ear to ear, the chin longest
    const n = 8, rows: V3[][] = [[], [], []]
    for (let i = 0; i <= n; i++) {
      const yaw = (i / n * 2 - 1) * 1.4, m = Math.cos(yaw * 0.62)
      rows[0].push(onHead(yaw, -0.02 - 0.148 * m, 0.014)); rows[1].push(plus(onHead(yaw, -0.09 - 0.12 * m, 0.035), [0, -0.01, 0.01]))
      const tip = onHead(yaw, -0.21, 0.02); rows[2].push([tip[0] * 0.8, -0.16 - 0.19 * m ** 2, tip[2] * 0.95 + 0.03 * m])
    }
    sheet(g, [rows[2], rows[1], rows[0]], c, { line, anim: a })
    return
  }
  const L = k === 'dai' ? 0.46 : 0.13, W = k === 'dai' ? 0.115 : 0.052
  const waft = flutter(a, (_x, y) => { const h = Math.max(0, -0.24 - y); return [0.05 * h, 0, 0.07 * h, 0.6] })
  shell(g, [[0, -0.27 - L, 0.2 + L * 0.12, 0.008, 0.008], [0, -0.27 - L * 0.55, 0.22 + L * 0.1, W * 0.66, W * 0.45], [0, -0.26, 0.215, W, W * 0.6], [0, -0.19, 0.225, W * 0.75, 0.035]], c, { sides: 6, anim: waft, cap: [0, 0.01] })
}

/** The cap of hair every head has that is not shaved, and what is made of its length. */
function hair(g: Geo, k: Hair, c: PalName, tie: PalName, lady: boolean, a: Sway) {
  const n = 12, brow = lady ? 0.13 : 0.15
  // high over the brow, round above the ears, low at the nape; worn loose it falls over them
  const nape = k === 'ngan' ? -0.15 : -0.21, side = k === 'xoa' ? -0.16 : 0.055
  const edge = (yaw: number) => { const q = Math.abs(yaw); return q < 1.05 ? lerp(brow + 0.025, k === 'xoa' ? 0.09 : 0.1, (q / 1.05) ** 2) : q < 1.58 ? lerp(k === 'xoa' ? 0.09 : 0.1, side, (q - 1.05) / 0.52) : lerp(side, nape, clamp((q - 1.58) / 0.5)) }
  const at = (i: number) => PI + (i / n) * TAU
  const ring = (t: number, lift: number) => Array.from({ length: n }, (_, i): V3 => { let y = at(i); if (y > PI) y -= TAU; const e = edge(y); return plus(onHead(y, lerp(e, 0.285, t), lift), [0, 0.035 * t * t, 0]) })
  const rows = [ring(0, 0.01), ring(0.16, 0.022), ring(0.42, 0.028), ring(0.68, 0.034), ring(0.88, 0.036), ring(1, 0.02)], crownAt: V3 = [0, 0.334, -0.012]
  sheet(g, [...rows, rows[0].map(() => crownAt)], c, { closed: true, line, anim: a })
  if (k === 'bui') {
    shell(g, [[0, 0.29, -0.04, 0.078, 0.078], [0, 0.355, -0.05, 0.07, 0.07]], tie, { sides: 7, anim: a })
    g.ball(0.115, 1, c, { p: [0, 0.43, -0.06], s: [1, 0.95, 1], flat: false, line, anim: a })
  } else if (k === 'bui sau') {
    ball(g, [0, 0.05, -0.36], 0.15, c, a, [1.1, 1, 0.85])
    shell(g, [[0, 0.05, -0.27, 0.115, 0.115], [0, 0.05, -0.31, 0.12, 0.12]], tie, { side: [1, 0, 0], sides: 7, anim: a })
  } else if (k !== 'ngan') {
    const long = k === 'xoa', fall = flutter(a, (_x, y) => { const h = Math.max(0, -0.1 - y); return [0.05 * h, 0, 0.12 * h, 0.4] })
    const w = long ? 0.23 : 0.085, z = long ? -0.2 : -0.29
    shell(g, [
      [0, long ? -0.72 : -0.66, long ? -0.33 : -0.36, long ? 0.09 : 0.02, long ? 0.03 : 0.02], [0, -0.5, long ? -0.33 : -0.37, w, long ? 0.055 : 0.07],
      [0, -0.24, z - 0.07, w, 0.09], [0, 0, z, long ? 0.24 : 0.1, 0.12],
    ], c, { sides: 7, anim: fall, cap: [0.02, undefined] })
    shell(g, long ? [[0, -0.3, -0.3, w + 0.012, 0.09], [0, -0.23, -0.28, w + 0.014, 0.1]] : [[0, -0.2, -0.35, 0.1, 0.1], [0, -0.13, -0.335, 0.105, 0.11]], tie, { sides: 7, anim: a })
  }
}

// ------------------------------------------------------------------ body

/** height, half width, half depth */
const TRUNK: [number, number, number][] = [[0.5, 0.255, 0.235], [0.62, 0.25, 0.225], [0.78, 0.28, 0.24], [0.93, 0.295, 0.24], [1.02, 0.235, 0.185], [1.09, 0.115, 0.115]]
const LADY: [number, number, number][] = [[0.5, 0.25, 0.23], [0.63, 0.215, 0.195], [0.78, 0.245, 0.23], [0.92, 0.25, 0.21], [1.02, 0.195, 0.16], [1.09, 0.1, 0.1]]

const girthOf = (d: Dress) => {
  const T = d.lady ? LADY : TRUNK, k = d.wide ?? 1
  return (y: number): [number, number] => {
    let i = 0
    while (i < T.length - 2 && y > T[i + 1][0]) i++
    const t = clamp((y - T[i][0]) / (T[i + 1][0] - T[i][0])), up = lerp(1, k, clamp((y - 0.5) / 0.25))
    return [lerp(T[i][1], T[i + 1][1], t) * up, lerp(T[i][2], T[i + 1][2], t) * lerp(1, up, 0.5)]
  }
}

/** Rows of plates laced one over the other, from y1 down to y0. `size` gives half width and depth at a height; open in front by `gap` radians. */
export function lames(g: Geo, size: (y: number) => [number, number], y0: number, y1: number, rows: number, c: PalName, c2: PalName, sway?: Sway, o: { sides?: number; gap?: number; lift?: number } = {}) {
  const n = o.sides ?? 12, gap = o.gap ?? 0, lift = o.lift ?? 0.018, h = (y1 - y0) / rows
  const ring = (y: number, w: number, d: number) => Array.from({ length: gap ? n + 1 : n }, (_, i): V3 => { const a = gap ? gap / 2 + (i / n) * (TAU - gap) : (i / n) * TAU; return [Math.sin(a) * w, y, Math.cos(a) * d] })
  for (let i = 0; i < rows; i++) {
    const lo = y0 + i * h - h * 0.12, hi = lo + h * 1.12, [w0, d0] = size(lo), [w1, d1] = size(hi)
    sheet(g, [ring(lo, w0 + lift * 1.9, d0 + lift * 1.9), ring(lo + h * 0.2, w0 + lift * 1.7, d0 + lift * 1.7), ring(hi, w1 + lift * 0.5, d1 + lift * 0.5)], c, { closed: !gap, line, anim: sway, paint: r => (r ? c : c2) })
  }
}
/** Fish scales over the same body, each a little shield with its point down. */
export function scales(g: Geo, size: (y: number) => [number, number], y0: number, y1: number, rows: number, n: number, c: PalName, c2: PalName, sway?: Sway, o: { gap?: number } = {}) {
  const h = (y1 - y0) / rows, gap = o.gap ?? 0, A: number[] = [], B: number[] = []
  const at = (k: number, y: number, lift: number): V3 => { const a = gap / 2 + k * (TAU - gap), [w, d] = size(y); return [Math.sin(a) * (w + lift), y, Math.cos(a) * (d + lift)] }
  for (let i = rows - 1; i >= 0; i--) for (let j = 0; j < n; j++) {
    const y = y0 + i * h, k = (j + (i % 2) * 0.5) / n, w = 0.52 / n
    if (gap && (k - w < -0.01 || k + w > 1.03)) continue
    const tl = at(k - w, y + h * 1.1, 0.008), tr = at(k + w, y + h * 1.1, 0.008), l = at(k - w, y + h * 0.35, 0.03), r = at(k + w, y + h * 0.35, 0.03), t = at(k, y - h * 0.1, 0.042)
    ;((i + j) % 3 ? A : B).push(...tl, ...l, ...r, ...tl, ...r, ...tr, ...l, ...t, ...r)
  }
  tris(g, A, c, sway); tris(g, B, c2, sway)
}

function legs(g: Geo, d: Dress, leg: (s: number) => Sway) {
  const flesh = d.skin ?? 'daNguoi', k = Math.sqrt(d.wide ?? 1), toe = d.boot ?? d.shoe ?? flesh
  for (const s of [1, -1]) {
    const x = s * 0.135 * k, sway = leg(s)
    if (d.legs === 'vay') {
      // only the toes show
      shell(g, [[x, 0, 0.07, 0.085, 0.16], [x, 0.07, 0.06, 0.08, 0.14], [x, 0.16, 0, 0.07, 0.07]], toe, { sides: 6, anim: sway })
      continue
    }
    const kho = d.legs === 'kho', boot = d.boot
    shell(g, [[x, 0, 0.055, 0.092, 0.165], [x, 0.085, 0.045, 0.09, 0.145], [x, 0.16, -0.005, 0.082, 0.088], [x, 0.29, -0.01, 0.104, 0.108], [x * 0.96, 0.56, 0, 0.135 * k, 0.14]], d.low, {
      sides: 8, anim: sway, paint: i => (i < 2 ? toe : i === 2 ? boot ?? (kho ? flesh : d.low) : kho ? flesh : d.low),
    })
    // top of the boot, or the roll of the trousers
    if (!kho) shell(g, [[x, boot ? 0.27 : 0.15, -0.008, 0.116, 0.12], [x, boot ? 0.33 : 0.2, -0.008, 0.125, 0.128]], boot ? d.trim ?? boot : d.low, { sides: 8, anim: sway })
  }
}

function skirts(g: Geo, d: Dress, coat: Sway) {
  const trim = d.trim ?? d.top, [w, z] = girthOf(d)(0.56)
  if (d.legs === 'vay') shell(g, [[0, 0.05, 0, 0.36, 0.345], [0, 0.12, 0, 0.345, 0.33], [0, 0.34, 0, 0.29, 0.275], [0, 0.58, 0, w, z]], d.low, { sides: 14, anim: coat, paint: i => (i ? d.low : trim) })
  if (d.legs === 'kho') {
    // the loincloth of the drums: a wrap and two long ends
    shell(g, [[0, 0.4, 0, 0.27, 0.25], [0, 0.58, 0, w + 0.012, z + 0.012]], d.low, { sides: 10, anim: coat })
    for (const s of [1, -1]) strip(g, [[0, 0.58, s * (z + 0.02)], [0, 0.4, s * (z + 0.075)], [0, 0.24, s * (z + 0.085)], [0, 0.16, s * (z + 0.08)]], [0.1, 0.12, 0.125, 0.125], [1, 0, 0], d.low, { line, paint: i => (i === 2 ? trim : d.low), anim: flutter(undefined, (_x, y) => [0, 0, 0.12 * Math.max(0, 0.56 - y), s]) })
  }
  if (d.hem === undefined) return
  const y = d.hem, f = d.flare ?? lerp(0.42, 0.37, clamp(y / 0.4)), n = 14, front = n / 2
  const grow = (h: number): [number, number] => { const t = clamp((0.58 - h) / (0.58 - y)); return [lerp(w + 0.012, f, t ** 0.8), lerp(z + 0.012, f * 0.95, t ** 0.8)] }
  const rows = [y, y + 0.055, lerp(y, 0.58, 0.55), 0.58].map((h): Ring => [0, h, 0, ...grow(h)])
  shell(g, rows, d.top, { sides: n, anim: coat, paint: (i, j) => (d.slit && j === front && i < 2 ? null : i === 0 || (d.slit && Math.abs(j - front) === 1 && i < 2) ? trim : d.top) })
}

function trunk(g: Geo, d: Dress, top: Sway) {
  const size = girthOf(d), flesh = d.skin ?? 'daNguoi', trim = d.trim ?? d.top, n = 14, front = n / 2, how = d.collar ?? 'cheo'
  const T = d.lady ? LADY : TRUNK, rows = [...T.map(r => r[0]).filter(y => y > 0.52), 0.56].sort((a, b) => a - b).map((y): Ring => [0, y, 0.004, ...size(y)])
  const bare = how === 'tran'
  shell(g, rows, d.top, { sides: n, anim: top, paint: i => (d.armour?.kind === 'phien' && i > 0 && rows[i][1] > 0.6 && rows[i + 1][1] < 0.95 ? null : bare || how === 'yem' ? flesh : d.top) })
  const on = (yaw: number, y: number, lift: number): V3 => { const [w, z] = size(y); return [Math.sin(yaw) * (w + lift), y, 0.004 + Math.cos(yaw) * (z + lift)] }
  // cut into short pieces, so that no stretch of it sinks into the cloth
  const lay = (pts: [number, number][], w: number, c: PalName, lift = 0.018) => {
    const fine = Array.from({ length: (pts.length - 1) * 2 + 1 }, (_, i) => { const k = Math.min(pts.length - 2, i >> 1), t = i / 2 - k; return [lerp(pts[k][0], pts[k + 1][0], t), lerp(pts[k][1], pts[k + 1][1], t)] })
    sheet(g, [-1, 1].map(s => fine.map(([yaw, y]) => on(yaw + s * w * 0.5, y + s * w * 0.9, lift))), c, { line, anim: top })
  }
  const neck = () => { const [w, z] = size(1.04), k = d.lady ? 0.105 : 0.122; shell(g, [[0, 1.04, 0.004, w + 0.014, z + 0.014], [0, 1.1, 0.002, k, k]], trim, { sides: 12, anim: top }) }
  if (how === 'cheo') {
    // left over right, as it was worn: the band runs from his left shoulder to the right of the belt
    lay([[0.62, 1.055], [0.28, 0.98], [-0.05, 0.88], [-0.42, 0.76], [-0.7, 0.64]], 0.05, trim); lay([[-0.62, 1.055], [-0.3, 0.985], [-0.12, 0.93]], 0.05, trim, 0.012)
    neck()
  } else if (how === 'tron') neck()
  else if (how === 'yem') {
    // bodice: a lozenge over the breast, bare shoulders and back
    const w = [0.45, 1.05, 1.35, 1.5], h = [1.045, 0.95, 0.8, 0.56]
    sheet(g, h.map((y, i) => [-1, -0.5, 0, 0.5, 1].map(k => on(k * w[i], y, 0.014))).reverse(), d.top, { line, anim: top })
    stick(g, on(0.45, 1.05, 0.01), [0.09, 1.11, -0.04], 0.012, trim, top, 3); stick(g, on(-0.45, 1.05, 0.01), [-0.09, 1.11, -0.04], 0.012, trim, top, 3)
  }
  shell(g, [[0, 1.05, 0, 0.1, 0.1], [0, 1.16, 0.005, 0.09, 0.09]], flesh, { sides: 7, anim: top })

  const A = d.armour
  if (A) {
    if (A.kind === 'phien') lames(g, size, 0.62, 1.0, 5, A.c, A.c2, top)
    else scales(g, size, 0.62, 1.0, 5, 13, A.c, A.c2, top)
    const [w, z] = size(1.0)
    shell(g, [[0, 0.985, 0, w + 0.012, z + 0.012], [0, 1.05, 0, 0.17, 0.155]], A.c2, { sides: 12, anim: top })
    if (A.mirror) disc(g, [0, 0.85, size(0.85)[1] + 0.03], [-0.08, 0, 0], 0.105, A.mirror, A.c2, top)
  }
}

/** Everything round the waist, over coat and armour. */
function waist(g: Geo, d: Dress, coat: Sway, top: Sway) {
  const size = girthOf(d), A = d.armour, [w, z] = size(0.58), out = A ? 0.034 : 0.016
  if (A?.skirt) {
    // plates over the hips, parted in front for the step
    const drop = 0.075 * A.skirt, flare = (y: number): [number, number] => { const t = clamp((0.58 - y) / 0.3); return [lerp(w + 0.02, 0.4, t), lerp(z + 0.02, 0.375, t)] }
    if (A.kind === 'phien') lames(g, flare, 0.56 - drop, 0.56, A.skirt, A.c, A.c2, coat, { gap: 0.75, sides: 12 })
    else scales(g, flare, 0.56 - drop, 0.56, A.skirt, 13, A.c, A.c2, coat, { gap: 0.7 })
  }
  if (d.sash) {
    shell(g, [[0, 0.53, 0, w + out, z + out], [0, 0.6, 0, w + out + 0.012, z + out + 0.012], [0, 0.66, 0, size(0.66)[0] + out, size(0.66)[1] + out]], d.sash, { sides: 12, anim: top })
    ball(g, [0.07, 0.6, z + out + 0.02], 0.05, d.sash, top, [1.2, 1, 0.7])
    for (const [x, l] of [[0.05, 0.34], [0.12, 0.27]]) strip(g, [[x, 0.59, z + out + 0.025], [x + 0.015, 0.59 - l * 0.5, z + 0.1], [x + 0.04, 0.59 - l, z + 0.15]], [0.03, 0.045, 0.055], [1, 0, 0], d.sash, { line, anim: flutter(undefined, (_x, y) => [0.1 * (0.6 - y), 0, 0.2 * (0.6 - y), x * 9]) })
  }
  if (d.belt) {
    const o = d.sash ? out + 0.024 : out + 0.006
    shell(g, [[0, 0.555, 0, w + o, z + o], [0, 0.625, 0, w + o, z + o]], d.belt, { sides: 12, anim: top })
    if (d.buckle) disc(g, [0, 0.59, z + o], [0, 0, 0], 0.062, d.buckle, undefined, top, 8)
  }
}

/** Plates on a shoulder that looks out to side `s`, round the joint at the origin. */
function pauldron(g: Geo, s: number, c: PalName, c2: PalName, rows: number, sway?: Sway) {
  for (let i = rows - 1; i >= 0; i--) {
    const y = 0.075 - i * 0.075, r = 0.125 + 0.028 * i, x = s * (0.0 + 0.026 * i)
    const at = (yy: number, rr: number, dx: number) => Array.from({ length: 6 }, (_, k): V3 => { const a = (k / 5 - 0.5) * 2.7; return [x + s * dx + s * Math.cos(a) * rr * 0.8, yy, Math.sin(a) * rr * 1.12] })
    sheet(g, [at(y - 0.09, r + 0.02, 0.025), at(y - 0.07, r + 0.018, 0.02), at(y, r * 0.94, 0), ...(i ? [] : [at(y + 0.04, r * 0.45, -0.02)])], c, { line, anim: sway, paint: k => (k ? c : c2) })
  }
}

/** Arm from the shoulder at the origin to the fist, for either side. */
function arm(g: Geo, d: Dress, s: number, hand: V3, sway?: Sway) {
  const flesh = d.skin ?? 'daNguoi', c = d.arm ?? d.top, kind = d.sleeve ?? 'hep', k = Math.sqrt(d.wide ?? 1), lady = d.lady ? 0.86 : 1
  // the elbow gives way outward and back
  const m = between([0, 0, 0], hand, 0.5), L = Math.hypot(...hand), bend = Math.sqrt(Math.max(0, 0.255 ** 2 - (L / 2) ** 2))
  const elbow: V3 = [m[0] + s * bend * 0.62, m[1] - bend * 0.2, m[2] - bend * 0.75], wrist = between(elbow, hand, 0.74), r = (v: number) => v * k * lady
  if (kind === 'tran') {
    tube(g, [[-s * 0.03, 0.025, 0], between([0, 0, 0], elbow, 0.45), elbow, between(elbow, hand, 0.4), wrist], [r(0.105), r(0.112), r(0.088), r(0.092), r(0.07)], flesh, { sides: 7, anim: sway, cap: [0.03, undefined] })
  } else if (kind === 'rong') {
    // hangs open below the wrist
    const lip = between(elbow, hand, 0.8)
    tube(g, [[-s * 0.03, 0.025, 0], between([0, 0, 0], elbow, 0.5), elbow, plus(lip, [0, -0.045, 0])], [r(0.105), r(0.105), r(0.105), 0.135], c, { sides: 8, anim: sway, cap: [0.03, undefined] })
    tube(g, [plus(between(elbow, hand, 0.66), [0, -0.035, 0]), plus(lip, [0, -0.048, 0])], [0.137, 0.145], d.trim ?? c, { sides: 8, anim: sway })
    tube(g, [between(elbow, hand, 0.4), hand], [0.06, 0.055], flesh, { sides: 5, anim: sway })
  } else tube(g, [[-s * 0.03, 0.025, 0], between([0, 0, 0], elbow, 0.5), elbow, wrist, between(elbow, hand, 0.86)], [r(0.108), r(0.105), r(0.092), r(0.078), r(0.074)], c, { sides: 7, anim: sway, cap: [0.03, undefined], paint: i => (i === 3 ? d.trim ?? c : c) })
  if (d.guard && kind !== 'rong') tube(g, [between(elbow, hand, 0.22), between(elbow, hand, 0.3), between(elbow, hand, 0.72), between(elbow, hand, 0.8)], [r(0.1), r(0.106), r(0.09), r(0.096)], d.guard, { sides: 7, anim: sway, paint: i => (i === 1 ? d.guard! : d.trim ?? d.guard!) })
  ball(g, hand, 0.092 * Math.sqrt(k), flesh, sway)
  if (d.shoulder) held(g, [0, 0, 0], [0, 0, 0], sway, (q, a) => pauldron(q, s, d.shoulder!.c, d.shoulder!.c2, d.shoulder!.rows ?? 3, a))
}

function cloak(g: Geo, d: Dress, k: Cape, a: number) {
  const size = girthOf(d), low = k.low ?? 0.16, W = k.wide ?? 0.42, trim = k.trim ?? k.c, cols = 8, rows = 6, sw = size(1.0)[0]
  const grid: V3[][] = []
  for (let i = 0; i <= rows; i++) {
    const t = 1 - i / rows, y = lerp(1.055, low, t), w = lerp(sw * 0.92, W, t ** 0.8)
    // laid round the shoulders, hanging in folds that open downward
    grid.push(Array.from({ length: cols + 1 }, (_, j): V3 => {
      const u = (j / cols) * 2 - 1, fold = Math.cos(u * PI * 2.5) * 0.034 * t
      return [-u * w, y - 0.02 * u * u, -lerp(size(1.0)[1] + 0.02, 0.4, t ** 0.75) * (1 - 0.5 * u * u * (1 - t * 0.35)) - 0.02 - fold]
    }))
  }
  const wave: Sway = (x, y) => { const h = Math.max(0, 1.02 - y) / 0.9; return [0.02 * h, a * 0.1 * (1 - h) + 0.02 * h, 0.13 * h * h + 0.02 * h, PI / 2 + 1.5 * h + x * 1.4] }
  sheet(g, grid, k.c, { line, anim: wave, paint: (i, j) => (i === 0 || j === 0 || j === cols - 1 ? trim : k.c) })
  if (k.clasp !== null) for (const s of [1, -1]) disc(g, [s * sw * 0.72, 1.03, 0.1], [-0.6, s * 0.4, 0], 0.052, k.clasp ?? 'vang', undefined, () => [0, a * 0.1, 0, PI / 2], 7)
}

/** How a weapon usually sits, by its swing: blades point forward and up, spears lean on the shoulder of the thrust, bows look a little down. */
const GRIP: Record<HeroModel['swing'], V3> = { chem: [0.95, 0, 0.2], vung: [0.8, 0, 0.3], dam: [0.85, 0, 0.12], ban: [0.35, 0, 0] }

/** Dresses a general and puts `more` on him. The weapon goes into the arm, which is a piece of its own. */
export function general(d: Dress, more: (g: Geo, at: At) => void = () => {}): HeroModel {
  const size = d.size ?? 1.12, a = d.walk ?? 0.24, k = d.wide ?? 1, girth = girthOf(d), sx = girth(0.95)[0] - 0.035
  const leg = (s: number): Sway => (_x, y) => { const h = Math.max(0, (HIP - y) / HIP); return [0, a * 0.3 * h, a * h * s, 0] }
  const coat: Sway = (x, y) => { const h = Math.max(0, (0.58 - y) / 0.58); return [0, a * 0.05, a * 0.62 * h * clamp(x * 6, -1, 1), 0] }
  const top: Sway = () => [0, a * 0.1, 0, PI / 2]
  const S: V3 = [sx, SHOULDER - 0.015, 0], left: V3 = d.left ?? [sx + 0.13, 0.6, 0.07]
  const armSway: Sway = d.left ? top : (_x, y) => { const h = Math.max(0, (SHOULDER - y) / 0.4); return [0, a * 0.1 * (1 - h), -a * 0.75 * h, 0] }
  const g = new Geo()
  g.at([0, 0, 0], () => {
    legs(g, d, leg)
    skirts(g, d, coat)
    trunk(g, d, top)
    waist(g, d, coat, top)
    g.at(S, q => arm(q, d, 1, plus(left, S, -1), (x, y, z) => armSway(x + S[0], y + S[1], z + S[2])))
    const head = (f: (g: Geo, a: Sway) => void) => g.at([0, HEAD, 0.01], q => f(q, top))
    head((q, w) => {
      shell(q, SKULL.map(([y, w, h, z]): Ring => [0, y, z, d.lady && y < -0.05 ? w * 0.95 : w, h]), d.skin ?? 'daNguoi', { sides: 12, anim: w, cap: [0.01, d.hair === null ? 0.01 : undefined], paint: (i, j) => (d.hair !== null && (i > 4 || (i > 2 && (j < 3 || j > 9))) ? null : d.skin ?? 'daNguoi') })
      face(q, d, w)
      if (d.hair !== null) hair(q, d.hair ?? 'bui', d.hairC ?? 'toc', d.tie ?? d.trim ?? 'son', !!d.lady, w)
    })
    if (d.cape) cloak(g, d, d.cape, a)
    more(g, { head, wide: k, left, hip: [girth(0.58)[0] + 0.05, 0.6, 0.02], back: [0, 0.86, -girth(0.86)[1] - 0.05], girth, top, arm: armSway, coat, leg })
  }, [0, 0, 0], size)

  // the arm hangs from its own joint and nods with the chest
  const w = new Geo(), h = d.hold, hand = h.hand ?? [-0.1, -0.36, 0.2], grip = h.grip ?? GRIP[h.swing]
  w.at([0, 0, 0], () => {
    arm(w, d, -1, hand, top)
    held(w, hand, grip, top, (q, s) => h.weapon(q, s))
  }, [0, 0, 0], size)
  let muzzle: V3 | undefined
  if (h.muzzle) { const v = new THREE.Vector3(...h.muzzle).applyEuler(new THREE.Euler(...grip)).add(new THREE.Vector3(...hand)).multiplyScalar(size); muzzle = [v.x, v.y, v.z] }
  const geo = g.build()
  geo.computeBoundingBox()
  return {
    body: { geo, height: geo.boundingBox!.max.y, pace: d.pace ?? 10, draft: 0.9 },
    arm: { geo: w.build(), pivot: [-S[0] * size, S[1] * size, 0] }, swing: h.swing, muzzle,
  }
}

/** Where the arm is, `t` seconds after a blow began: turns about x, y, z and how far it is pushed forward. */
export interface Swing { x: number; y: number; z: number; push: number }
const ease = (a: number, b: number, t: number) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k) }
/**
 * The blow that fits the way these weapons are held. `t` runs from 0 to 1 over the whole move (about 0.45 s); the edge
 * lands at 0.4. Any view may use it, so that all twenty look right with one table.
 */
export function swingAt(kind: HeroModel['swing'], t: number, out: Swing): Swing {
  const up = ease(0, 0.24, t), hit = ease(0.24, 0.4, t), back = ease(0.55, 1, t)
  out.x = out.y = out.z = out.push = 0
  if (t < 0 || t >= 1) return out
  if (kind === 'chem') { out.x = (-2.35 * up + 2.95 * hit) * (1 - back); out.y = 0.3 * hit * (1 - back); out.push = 0.12 * hit * (1 - back) }
  else if (kind === 'vung') { out.x = (-0.75 * up + 0.35 * hit) * (1 - back); out.y = (-1.25 * up + 2.5 * hit) * (1 - back); out.push = 0.08 * hit * (1 - back) }
  // level first, then straight ahead
  else if (kind === 'dam') { out.x = 0.62 * up * (1 - back); out.push = (-0.24 * up + 0.8 * hit) * (1 - back) }
  // up to the eye, then the kick
  else { const r = ease(0, 0.12, t) * (1 - ease(0.7, 1, t)), kick = ease(0.12, 0.17, t) * (1 - ease(0.17, 0.5, t)); out.x = -0.35 * r - 0.16 * kick; out.push = -0.16 * kick }
  return out
}

// ------------------------------------------------------------------ on the head (space of the head)

/** Cloth wound round the brow, one roll over the other, the end tucked up behind. */
export function turban(g: Geo, c: PalName, c2: PalName = c, a?: Sway, o: { rolls?: number; r?: number; knot?: boolean } = {}) {
  const n = o.rolls ?? 3, r = o.r ?? 0.27
  for (let i = 0; i < n; i++) g.torus(r - i * 0.034, 0.062, 11, 5, i % 2 ? c2 : c, { p: [0, 0.115 + i * 0.068, -0.02], r: [PI / 2 + 0.12 + (i % 2 ? 0.07 : -0.05), (i % 2 ? 0.08 : -0.08), 0], flat: false, line, anim: a })
  shell(g, [[0, 0.16 + n * 0.05, -0.03, r - 0.02, r - 0.02], [0, 0.24 + n * 0.05, -0.035, 0.14, 0.14]], c, { sides: 9, anim: a, cap: [undefined, 0.025] })
  if (o.knot) for (const s of [1, -1]) strip(g, [[0.03 * s, 0.16, -0.3], [0.13 * s, 0.1, -0.4], [0.17 * s, -0.12, -0.44]], [0.03, 0.06, 0.045], [0.3 * s, 0.3, 1], c2, { line, anim: flutter(a, (_x, y) => [0, 0, 0.12 * Math.max(0, 0.16 - y), s]) })
}
/** A band round the brow with its two ends flying behind: whoever left the plough to fight. */
export function headband(g: Geo, c: PalName, a?: Sway, o: { y?: number; h?: number; gem?: PalName; long?: number } = {}) {
  const y = o.y ?? 0.12, h = o.h ?? 0.07, l = o.long ?? 0.34
  shell(g, [[0, y - h / 2, -0.004, 0.318, 0.318], [0, y + h / 2, -0.008, 0.312, 0.312]], c, { sides: 14, anim: a })
  ball(g, [0, y, -0.32], 0.045, c, a)
  for (const s of [1, -1]) strip(g, [[0.02 * s, y, -0.33], [0.1 * s, y - l * 0.3, -0.42], [0.15 * s, y - l, -0.47]], [0.022, 0.045, 0.05], [1, 0, 0.3], c, { line, anim: flutter(a, (_x, yy) => { const k = Math.max(0, y - yy); return [0.1 * k, 0.03 * k, 0.3 * k, s * 0.8] }) })
  if (o.gem) disc(g, [0, y, 0.312], [0, 0, 0], 0.05, 'vang', o.gem, a, 7)
}
/** The feathers of the men on the drums: a fan of long plumes in a gold band. */
export function plumes(g: Geo, n: number, h: number, c1: PalName, c2: PalName, a?: Sway, o: { band?: PalName; from?: number; to?: number; lean?: number } = {}) {
  shell(g, [[0, 0.07, -0.004, 0.318, 0.318], [0, 0.17, -0.01, 0.316, 0.316]], o.band ?? 'vang', { sides: 12, anim: a })
  const from = o.from ?? 0, to = o.to ?? TAU, full = to - from > 6, lean = o.lean ?? 0.42
  for (let i = 0; i < n; i++) {
    const q = from + (i / (full ? n : n - 1)) * (to - from), x = Math.sin(q), z = Math.cos(q), l = h * (0.86 + 0.14 * Math.cos(q - (from + to) / 2))
    const p: V3 = [x * 0.27, 0.14, z * 0.27 - 0.01], m: V3 = [x * (0.27 + l * lean * 0.55), 0.14 + l * 0.6, z * (0.27 + l * lean * 0.55)], t: V3 = [x * (0.27 + l * lean * 1.25), 0.14 + l, z * (0.27 + l * lean * 1.25)]
    strip(g, [p, m, t], [0.035, 0.075, 0.012], [z, 0, -x], i % 2 ? c1 : c2, { line, fold: 0.35, anim: flutter(a, (_x, y) => { const k = Math.max(0, y - 0.14); return [x * 0.05 * k, 0, z * 0.05 * k + 0.05 * k, i * 0.7] }) })
  }
}
/** Helmet of iron or bronze: bowl, brow plate, skirt of plates over neck and ears, and whatever stands on top. */
export function helmet(g: Geo, c: PalName, c2: PalName, a?: Sway, o: { tall?: number; top?: 'nhon' /* spike */ | 'ngu' /* tassel */ | 'cau' /* ball */; tuft?: PalName; nape?: PalName | null; brim?: number; ribs?: number } = {}) {
  const h = o.tall ?? 0.26, y = 0.09, ribs = o.ribs ?? 3, brim = o.brim ?? 0
  shell(g, [[0, y - 0.02, 0, 0.33 + brim, 0.33 + brim], [0, y + 0.055, 0, 0.332, 0.332], [0, y + h * 0.55, -0.005, 0.27, 0.27], [0, y + h, -0.01, 0.1, 0.1]], c, { sides: 12, anim: a, cap: [undefined, 0.03], paint: (i, j) => (i === 0 || j % ribs === 0 ? c2 : c) })
  // a plate that stands up over the brow, so that the face is found from above
  const p = (x: number, yy: number, z: number): V3 => [x, y + yy, z]
  sheet(g, [[p(-0.17, 0.03, 0.29), p(0, 0.02, 0.345), p(0.17, 0.03, 0.29)], [p(-0.12, 0.13, 0.27), p(0, 0.17, 0.31), p(0.12, 0.13, 0.27)], [p(-0.03, 0.2, 0.235), p(0, 0.27, 0.25), p(0.03, 0.2, 0.235)]], c2, { line, anim: a })
  if (o.nape !== null) {
    const N = o.nape ?? c, n = 9, at = (r: number, yy: number) => Array.from({ length: n + 1 }, (_, i): V3 => { const q = PI + (i / n * 2 - 1) * 2.05; return [Math.sin(q) * r, yy, Math.cos(q) * r - 0.01] })
    for (let i = 0; i < 3; i++) sheet(g, [at(0.375 + i * 0.022, -0.045 - i * 0.085), at(0.37 + i * 0.022, -0.025 - i * 0.085), at(0.33 + i * 0.02, 0.075 - i * 0.085)], N, { line, anim: a, paint: k => (k ? N : c2) })
  }
  const Y = y + h
  if (o.top === 'nhon') carve(g, [[0, Y, -0.01], [0, Y + 0.12, -0.01], [0, Y + 0.26, -0.01]], t => 0.045 * (1 - t), t => 0.045 * (1 - t), [1, 0, 0], c2, { seg: 2, line, anim: a })
  else if (o.top) {
    stick(g, [0, Y, -0.01], [0, Y + 0.1, -0.01], 0.02, c2, a, 5)
    ball(g, [0, Y + 0.1, -0.01], 0.05, c2, a)
    if (o.top === 'ngu') for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU, x = Math.sin(q), z = Math.cos(q); strip(g, [[x * 0.02, Y + 0.14, z * 0.02 - 0.01], [x * 0.11, Y + 0.12, z * 0.11 - 0.03], [x * 0.17, Y - 0.06, z * 0.17 - 0.05]], [0.03, 0.055, 0.02], [z, 0, -x], o.tuft ?? 'son', { line, anim: flutter(a, (_x, yy) => { const k = Math.max(0, Y + 0.14 - yy); return [0.12 * k, 0, 0.2 * k, i] }) }) }
  }
}
/** A king's crown: gold band, tall leaves standing in it, the highest over the brow with its stone. */
export function crown(g: Geo, c: PalName = 'vang', gem: PalName = 'son', a?: Sway, o: { n?: number; h?: number; cloth?: PalName | null } = {}) {
  const n = o.n ?? 9, h = o.h ?? 0.2
  shell(g, [[0, 0.06, 0, 0.314, 0.314], [0, 0.09, 0, 0.325, 0.325], [0, 0.17, -0.005, 0.317, 0.317]], c, { sides: 14, anim: a })
  if (o.cloth !== null) shell(g, [[0, 0.14, -0.01, 0.296, 0.296], [0, 0.26, -0.02, 0.25, 0.25], [0, 0.34, -0.03, 0.12, 0.12]], o.cloth ?? 'son', { sides: 10, anim: a, cap: [undefined, 0.02] })
  for (let i = 0; i < n; i++) {
    const q = (i / n) * TAU, x = Math.sin(q), z = Math.cos(q), l = h * (i ? 0.62 + 0.16 * (1 + Math.cos(q)) * 0.5 : 1.25)
    strip(g, [[x * 0.31, 0.15, z * 0.31], [x * 0.335, 0.15 + l * 0.5, z * 0.335 - 0.004], [x * 0.33, 0.15 + l, z * 0.33 - 0.008]], [0.07, 0.085, 0.006], [z, 0, -x], c, { line, fold: 0.25, anim: a })
  }
  disc(g, [0, 0.17, 0.335], [-0.08, 0, 0], 0.05, c, gem, a, 7)
}
/** The scholar's black gauze cap, a high box behind and two stiff wings. */
export function scholarHat(g: Geo, c: PalName = 'toc', c2: PalName = 'vang', a?: Sway, wing = 0.3) {
  shell(g, [[0, 0.07, 0, 0.308, 0.308], [0, 0.2, 0, 0.3, 0.3], [0, 0.29, -0.02, 0.24, 0.24]], c, { sides: 12, anim: a, cap: [undefined, 0.01], paint: i => (i === 0 ? c : c) })
  shell(g, [[0, 0.2, -0.13, 0.19, 0.12], [0, 0.4, -0.15, 0.17, 0.1]], c, { sides: 9, anim: a, cap: [undefined, 0.02] })
  shell(g, [[0, 0.075, 0, 0.316, 0.316], [0, 0.11, 0, 0.314, 0.314]], c2, { sides: 12, anim: a })
  for (const s of [1, -1]) strip(g, [[s * 0.14, 0.2, -0.24], [s * (0.2 + wing * 0.5), 0.22, -0.26], [s * (0.24 + wing), 0.2, -0.25], [s * (0.28 + wing), 0.19, -0.24]], [0.018, 0.045, 0.062, 0.01], [0, 1, 0], c, { line, anim: a })
}
/** Soft hood of a boatman or a hunter, tied behind. */
export function hood(g: Geo, c: PalName, a?: Sway) {
  shell(g, [[0, -0.18, -0.1, 0.27, 0.22], [0, 0.0, -0.05, 0.325, 0.3], [0, 0.13, -0.012, 0.325, 0.325], [0, 0.24, -0.03, 0.24, 0.25], [0, 0.32, -0.05, 0.09, 0.1]], c, { sides: 12, anim: a, cap: [undefined, 0.02], paint: (i, j) => (i < 2 && j > 3 && j < 9 ? null : c) })
}

// ------------------------------------------------------------------ in the fist (grip space)

type Tool = Hold['weapon']
/** The edge of a sword, straight and two-edged, or bent back and one-edged by `curve`. `len` is all of it from the fist. */
export const sword = (o: { len?: number; w?: number; curve?: number; c?: PalName; hilt?: PalName; guard?: PalName; tassel?: PalName; ring?: PalName } = {}): Tool => (g, a) => {
  const L = o.len ?? 0.95, w = o.w ?? 0.055, k = o.curve ?? 0, G = o.guard ?? 'vang'
  stick(g, [0, -0.15, 0], [0, 0.12, 0], 0.028, o.hilt ?? 'son', a, 6)
  if (o.ring) g.torus(0.05, 0.016, 8, 4, o.ring, { p: [0, -0.2, 0], r: [0, PI / 2, 0], flat: false, line, anim: a }); else ball(g, [0, -0.17, 0], 0.042, G, a)
  carve(g, [[0, 0.11, -0.11], [0, 0.13, 0], [0, 0.11, 0.11]], t => 0.04 * Math.sin(PI * (0.15 + 0.7 * t)), 0.03, [1, 0, 0], G, { seg: 2, line, anim: a })
  const wide = k ? (t: number) => (t > 0.98 ? 0 : w * (0.75 + 0.5 * t) * (t > 0.8 ? 1 - (t - 0.8) * 2.6 : 1)) : (t: number) => (t > 0.98 ? 0 : t > 0.84 ? w * (1 - (t - 0.84) * 4) : w)
  carve(g, [[0, 0.13, 0], [0, 0.13 + (L - 0.13) * 0.5, -k * 0.28], [0, L, k * -1]], wide, 0.016, [0, 0, 1], o.c ?? 'thep', { seg: k ? 7 : 5, line, anim: a })
  if (o.tassel) strip(g, [[0, -0.19, 0], [0.02, -0.32, 0.02], [0.02, -0.46, 0.02]], [0.012, 0.03, 0.045], [1, 0, 0.4], o.tassel, { line, anim: flutter(a, (_x, y) => [0.2 * (-0.19 - y), 0, 0.3 * (-0.19 - y), 1]) })
}
/** Broad cleaver of a blade on a long grip, for both hands. */
export const longSword = (o: { len?: number; c?: PalName; hilt?: PalName; guard?: PalName; tassel?: PalName } = {}): Tool => sword({ len: 1.32, w: 0.068, curve: 0.13, ...o })
/** Pole of a spear, its leaf and tuft. `up` is how much of it is above the fist, `down` below. */
export const spear = (o: { up?: number; down?: number; pole?: PalName; c?: PalName; tuft?: PalName | null; w?: number; r?: number } = {}): Tool => (g, a) => {
  const U = o.up ?? 1.25, D = o.down ?? 0.75, r = o.r ?? 0.03, w = o.w ?? 0.062
  rod(g, [0, -D, 0], [0, U, 0], r, r * 0.9, 6, o.pole ?? 'lim', { line, anim: a })
  shell(g, [[0, -D - 0.02, 0, r * 0.7, r * 0.7], [0, -D + 0.09, 0, r * 1.35, r * 1.35]], 'dong', { sides: 6, anim: a, cap: [0.05, undefined] })
  shell(g, [[0, U - 0.05, 0, r * 1.5, r * 1.5], [0, U + 0.05, 0, r * 1.1, r * 1.1]], 'vang', { sides: 6, anim: a })
  carve(g, [[0, U + 0.04, 0], [0, U + 0.18, 0], [0, U + 0.4, 0]], t => (t > 0.98 ? 0 : w * Math.sin(PI * (0.18 + 0.74 * t))), 0.018, [0, 0, 1], o.c ?? 'thep', { seg: 5, line, anim: a })
  if (o.tuft !== null) tuft(g, [0, U - 0.03, 0], 0.2, o.tuft ?? 'son', a)
}
/** Ring of horsehair or silk below a blade. */
export function tuft(g: Geo, p: V3, l: number, c: PalName, a?: Sway, n = 6) {
  for (let i = 0; i < n; i++) { const q = (i / n) * TAU, x = Math.sin(q), z = Math.cos(q); strip(g, [plus(p, [x * 0.025, 0, z * 0.025]), plus(p, [x * 0.085, -l * 0.35, z * 0.085]), plus(p, [x * 0.06, -l, z * 0.06])], [0.025, 0.042, 0.01], [z, 0, -x], c, { line, anim: flutter(a, (_x, y) => { const k = Math.max(0, p[1] - y); return [0.12 * k, 0, 0.12 * k, i] }) }) }
}
/** Halberd: a great crescent on a pole ("đại đao", "kích"). `hook` puts a second, smaller blade behind. */
export const halberd = (o: { up?: number; down?: number; pole?: PalName; c?: PalName; tuft?: PalName | null; hook?: boolean; big?: number } = {}): Tool => (g, a) => {
  const U = o.up ?? 1.05, D = o.down ?? 0.8, b = o.big ?? 1, c = o.c ?? 'thep'
  rod(g, [0, -D, 0], [0, U, 0], 0.034, 0.032, 6, o.pole ?? 'son', { line, anim: a })
  shell(g, [[0, -D, 0, 0.024, 0.024], [0, -D + 0.1, 0, 0.046, 0.046]], 'vang', { sides: 6, anim: a, cap: [0.07, undefined] })
  shell(g, [[0, U - 0.1, 0, 0.05, 0.05], [0, U - 0.02, 0, 0.062, 0.062], [0, U + 0.04, 0, 0.036, 0.036]], 'vang', { sides: 7, anim: a })
  carve(g, [[0, U, 0.02], [0, U + 0.2 * b, 0.06 * b], [0, U + 0.4 * b, 0.05 * b], [0, U + 0.62 * b, -0.06 * b]], t => (t > 0.98 ? 0 : b * (0.045 + 0.09 * Math.sin(PI * clamp(t * 1.05)))), 0.022, [0, 0, 1], c, { seg: 6, line, anim: a })
  if (o.hook) carve(g, [[0, U + 0.06, -0.03], [0, U + 0.14, -0.14], [0, U + 0.28, -0.2]], t => 0.05 * (1 - t) + 0.004, 0.018, [0, 1, 0], c, { seg: 3, line, anim: a })
  if (o.tuft !== null) tuft(g, [0, U - 0.08, 0], 0.22, o.tuft ?? 'son', a)
}
/** Battle axe; with `old` the lopsided bronze blade of Đông Sơn. */
export const axe = (o: { len?: number; c?: PalName; edge?: PalName; haft?: PalName; old?: boolean; double?: boolean; big?: number } = {}): Tool => (g, a) => {
  const L = o.len ?? 0.85, b = o.big ?? 1, c = o.c ?? (o.old ? 'dong' : 'sat'), e = o.edge ?? (o.old ? 'vang' : 'thep')
  rod(g, [0, -0.2, 0], [0, L, 0], 0.03, 0.034, 6, o.haft ?? 'go', { line, anim: a })
  ball(g, [0, -0.21, 0], 0.045, 'dong', a)
  // drawn in z, y: plate() works in x, y and is turned so that its x looks along +z
  g.at([0, L - 0.1, 0], q => {
    const turn = (s: Sway | undefined): Sway | undefined => s && (() => { const m = s(0, 0, 0); return [m[2], m[1], -m[0], m[3]] })
    const body: [number, number][] = o.old ? [[-0.05, -0.05], [0.09, -0.07], [0.24, -0.15], [0.33, -0.09], [0.38, 0.14], [0.33, 0.3], [0.2, 0.17], [0.08, 0.08], [-0.05, 0.07]] : [[-0.05, -0.07], [0.1, -0.06], [0.25, -0.2], [0.31, 0.02], [0.27, 0.22], [0.1, 0.08], [-0.05, 0.08]]
    const rim: [number, number][] = o.old ? [[0.24, -0.15], [0.33, -0.13], [0.42, 0.14], [0.35, 0.34], [0.33, 0.3], [0.36, 0.14], [0.3, -0.07]] : [[0.23, -0.21], [0.29, -0.24], [0.37, 0.02], [0.31, 0.26], [0.25, 0.22], [0.29, 0.02]]
    for (const s of o.double ? [1, -1] : [1]) {
      const k = (p: [number, number][]) => p.map(([x, y]): [number, number] => [x * b * s, y * b])
      q.plate(k(body), 0.05, c, { line, anim: turn(a) }); q.plate(k(rim), 0.03, e, { line, anim: turn(a) })
    }
  }, [0, -PI / 2, 0])
  shell(g, [[0, L - 0.2, 0, 0.046, 0.046], [0, L - 0.16, 0, 0.046, 0.046]], 'son', { sides: 6, anim: a })
}
/** Mace: an iron head with ribs and studs on a short thick haft. */
export const mace = (o: { len?: number; r?: number; c?: PalName; c2?: PalName; haft?: PalName } = {}): Tool => (g, a) => {
  const L = o.len ?? 0.78, r = o.r ?? 0.17, c = o.c ?? 'sat'
  rod(g, [0, -0.2, 0], [0, L, 0], 0.036, 0.042, 6, o.haft ?? 'goSam', { line, anim: a })
  ball(g, [0, -0.21, 0], 0.055, o.c2 ?? 'dong', a)
  shell(g, [[0, L - 0.2, 0, 0.06, 0.06], [0, L - 0.12, 0, r * 0.8, r * 0.8], [0, L, 0, r, r], [0, L + 0.12, 0, r * 0.8, r * 0.8], [0, L + 0.2, 0, r * 0.3, r * 0.3]], c, { sides: 8, anim: a, flat: true, cap: [undefined, 0.02] })
  for (let i = 0; i < 8; i++) for (const k of [-1, 1]) { const q = ((i + (k > 0 ? 0.5 : 0)) / 8) * TAU, x = Math.sin(q), z = Math.cos(q), p: V3 = [x * r * 0.88, L + k * 0.055, z * r * 0.88]; carve(g, [p, plus(p, [x * 0.07, k * 0.02, z * 0.07])], t => 0.03 * (1 - t), t => 0.03 * (1 - t), [0, 1, 0], o.c2 ?? 'dong', { seg: 1, line, anim: a }) }
}
/** Plain staff or boat pole, shod at both ends; `joints` makes it bamboo. */
export const staff = (o: { up?: number; down?: number; r?: number; c?: PalName; shoe?: PalName; joints?: number } = {}): Tool => (g, a) => {
  const U = o.up ?? 1.1, D = o.down ?? 0.75, r = o.r ?? 0.034, n = o.joints ?? 0
  rod(g, [0, -D, 0], [0, U, 0], r * 1.06, r * 0.92, 6, o.c ?? 'go', { line, anim: a })
  for (let i = 1; i <= n; i++) { const y = lerp(-D, U, i / (n + 1)); shell(g, [[0, y - 0.018, 0, r * 1.35, r * 1.35], [0, y + 0.018, 0, r * 1.35, r * 1.35]], 'treNon', { sides: 6, anim: a }) }
  for (const [y, s] of [[U, 1], [-D, -1]]) shell(g, [[0, y - 0.1 * s, 0, r * 1.4, r * 1.4], [0, y, 0, r * 1.25, r * 1.25]], o.shoe ?? 'dong', { sides: 6, anim: a, cap: [0.02, 0.02] })
}
/** Bow, held upright, an arrow on the string. Muzzle: [0, 0, 0.62]. */
export const bow = (o: { h?: number; c?: PalName; tip?: PalName; arrow?: PalName | null } = {}): Tool => (g, a) => {
  const H = o.h ?? 0.72, c = o.c ?? 'lim', back = 0.24
  for (const s of [1, -1]) {
    carve(g, [[0, 0, 0.03], [0, s * H * 0.45, 0.09], [0, s * H * 0.85, -0.07], [0, s * H, -0.13], [0, s * (H + 0.07), -0.08]], t => lerp(0.032, 0.014, t), t => lerp(0.026, 0.012, t), [1, 0, 0], u => (u < 0.2 ? 'son' : u > 0.8 ? o.tip ?? 'vang' : c), { seg: 6, line, anim: a })
    stick(g, [0, s * H, -0.13], [0, 0, -back], 0.007, 'vai', a, 3)
  }
  if (o.arrow !== null) {
    stick(g, [0, 0, -back], [0, 0, 0.5], 0.011, o.arrow ?? 'rom', a, 4)
    carve(g, [[0, 0, 0.48], [0, 0, 0.53], [0, 0, 0.62]], t => (t < 0.3 ? 0.03 : 0.045 * (1 - t)), 0.012, [1, 0, 0], 'thep', { seg: 2, line, anim: a })
    for (const s of [1, -1]) tris(g, [0, 0, -back + 0.02, 0, s * 0.045, -back + 0.02, 0, 0, -back + 0.15], 'son', a)
  }
}
/** Crossbow, `bolts` lying side by side. Muzzle: [0, 0.07, 0.75] times `big`. */
export const crossbow = (o: { big?: number; stock?: PalName; prod?: PalName; box?: PalName; bolts?: number } = {}): Tool => (g, a) => {
  const n = o.bolts ?? 1, W = 0.62, z0 = 0.5
  held(g, [0, 0, 0], [0, 0, 0], a && ((x, y, z) => { const m = a(x, y, z), k = 1 / (o.big ?? 1); return [m[0] * k, m[1] * k, m[2] * k, m[3]] }), (_q, b) => g.at([0, 0, 0], q => {
    const O: PartOpts = { line, anim: b }
    q.box(0.075, 0.085, 0.82, o.stock ?? 'lim', { p: [0, 0.03, 0.2], ...O }); q.box(0.095, 0.13, 0.22, o.stock ?? 'lim', { p: [0, 0.0, -0.26], r: [0.15, 0, 0], line, anim: b })
    // the bronze trigger box Cổ Loa was famous for
    q.box(0.105, 0.075, 0.17, o.box ?? 'vang', { p: [0, 0.075, -0.03], ...O }); q.box(0.03, 0.13, 0.035, 'dong', { p: [0, -0.07, 0.02], ...O })
    q.box(0.12, 0.11, 0.07, 'son', { p: [0, 0.035, z0], ...O })
    for (const s of [1, -1]) {
      carve(q, [[s * 0.02, 0.05, z0 + 0.02], [s * W * 0.5, 0.055, z0 + 0.05], [s * W * 0.88, 0.05, z0 - 0.05], [s * W, 0.05, z0 - 0.16]], t => lerp(0.055, 0.025, t), t => lerp(0.032, 0.018, t), [0, 1, 0], o.prod ?? 'dong', { seg: 4, ...O })
      bead(q, [s * W, 0.05, z0 - 0.16], 0.034, 'son', b)
      stick(q, [s * W, 0.055, z0 - 0.16], [0, 0.085, 0.03], 0.008, 'vai', b, 3)
    }
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.06, x2 = x * 2.2
      stick(q, [x, 0.1, 0.02], [x2, 0.1, 0.66], 0.011, 'rom', b, 4)
      carve(q, [[x2, 0.1, 0.64], [x2, 0.1, 0.69], [x2 * 1.08, 0.1, 0.8]], t => (t < 0.3 ? 0.028 : 0.04 * (1 - t)), 0.012, [1, 0, 0], 'vang', { seg: 2, ...O })
    }
  }, [0, 0, 0], o.big ?? 1))
}
/** A flag on its pole. Planted at `foot`, `h` high; the cloth flies to +x or, with a negative `w`, to -x. */
export function banner(g: Geo, foot: V3, h: number, w: number, c: PalName, trim: PalName, a?: Sway, o: { tall?: number; tails?: boolean; pole?: PalName; sign?: PalName; r?: number } = {}) {
  const H = o.tall ?? 0.5, y1 = h - 0.04, n = 6, m = o.tails ? 4 : 3
  stick(g, foot, plus(foot, [0, h, 0]), o.r ?? 0.022, o.pole ?? 'lim', a, 5)
  carve(g, [plus(foot, [0, h, 0]), plus(foot, [0, h + 0.07, 0]), plus(foot, [0, h + 0.17, 0])], t => 0.035 * (1 - t) + 0.002, 0.012, [1, 0, 0], 'vang', { seg: 2, line, anim: a })
  const wave = flutter(a, x => { const k = Math.abs(x - foot[0]); return [0, 0.02 * k, 0.22 * k, -k * 5] })
  const rows = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j): V3 => {
    const u = j / n, v = i / m, tip = o.tails ? 0.32 * Math.abs(v - 0.5) * 2 - 0.2 : 0
    return [foot[0] + w * (u + (u > 0.8 ? tip : 0)), foot[1] + y1 - H * (1 - v), foot[2] + 0.035 * Math.sin(u * 5) * u]
  }))
  sheet(g, rows, c, { line, anim: wave, paint: (i, j) => (i === 0 || i === m - 1 || j === n - 1 ? trim : c) })
  if (o.sign) for (const s of [1, -1]) { const x = foot[0] + w * 0.45, y = foot[1] + y1 - H / 2, z = foot[2] + 0.03 + s * 0.012, r = H * 0.17, t: number[] = []; for (let i = 0; i < 8; i++) { const p = (i / 8) * TAU, q = ((i + 1) / 8) * TAU; t.push(x, y, z, x + Math.cos(p) * r, y + Math.sin(p) * r, z, x + Math.cos(q) * r, y + Math.sin(q) * r, z) } tris(g, t, o.sign, wave) }
}
/** A rolled letter or a map. */
export function scroll(g: Geo, p: V3, r: V3, a?: Sway, l = 0.34) {
  held(g, p, r, a, (q, s) => { stick(q, [-l / 2, 0, 0], [l / 2, 0, 0], 0.045, 'giay', s, 8); stick(q, [-l / 2 - 0.04, 0, 0], [l / 2 + 0.04, 0, 0], 0.018, 'lim', s, 5); stick(q, [-0.025, 0, 0], [0.025, 0, 0], 0.049, 'son', s, 8) })
}

// ------------------------------------------------------------------ on the body

/** Arrows over the right shoulder. */
export function quiver(g: Geo, at: At, c: PalName = 'dai', c2: PalName = 'vang', feather: PalName = 'son', n = 5) {
  held(g, plus(at.back, [-0.06, 0, -0.03]), [-0.12, 0, 0.42], at.top, (q, a) => {
    shell(q, [[0, -0.3, 0, 0.055, 0.055], [0, -0.26, 0, 0.075, 0.07], [0, 0.22, 0, 0.09, 0.08], [0, 0.27, 0, 0.098, 0.088]], c, { sides: 8, anim: a, cap: [0.02, undefined], paint: i => (i === 1 ? c : c2) })
    for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * 0.12, z = (i % 2) * 0.05 - 0.025; stick(q, [x, 0.2, z], [x * 1.3, 0.38, z], 0.009, 'rom', a, 3); strip(q, [[x * 1.25, 0.33, z], [x * 1.4, 0.4, z], [x * 1.5, 0.48, z]], [0.012, 0.035, 0.022], [1, 0, i % 2 ? 0.7 : -0.7], feather, { line, anim: a }) }
  })
  // the strap across the chest
  strap(g, at, 1, c)
}
/** Band across the chest from a shoulder (1 = from the right one) to the other hip, front and back. */
export function strap(g: Geo, at: At, s: 1 | -1, c: PalName, w = 0.03, lift = 0.045) {
  const n = 24, rows: V3[][] = [[], []]
  for (let i = 0; i <= n; i++) {
    const q = (i / n) * TAU, y = 0.83 + 0.2 * Math.cos(q), [gw, gd] = at.girth(y), sx = -s * Math.cos(q), front = Math.sin(q)
    const x = sx * gw * 0.8, z = Math.sign(front) * Math.sqrt(Math.max(0, 1 - (x / (gw + lift)) ** 2)) * (gd + lift)
    for (const k of [0, 1]) rows[k].push([x + (k ? w : -w) * s * 0.6, y + (k ? w : -w) * 0.6 + (Math.abs(front) < 0.01 ? 0.05 : 0), Math.abs(front) < 0.01 ? 0 : z])
  }
  sheet(g, rows, c, { line, anim: at.top })
}
/** Sheath at the left hip, slanting back. */
export function scabbard(g: Geo, at: At, c: PalName = 'lim', c2: PalName = 'vang', l = 0.62, w = 0.045, hilt?: PalName) {
  held(g, plus(at.hip, [0.02, -0.02, 0.05]), [-1.05, 0.12, 0], at.top, (q, a) => {
    q.box(0.034, l, w * 2, c, { p: [0, -l / 2, 0], line, anim: a })
    for (const y of [-0.03, -l * 0.4, -l + 0.02]) q.box(0.044, 0.045, w * 2.2, c2, { p: [0, y, 0], line, anim: a })
    if (hilt) { stick(q, [0, 0, 0], [0, 0.17, 0], 0.024, hilt, a, 5); q.box(0.05, 0.03, 0.15, c2, { p: [0, 0.015, 0], line, anim: a }); ball(q, [0, 0.19, 0], 0.034, c2, a) }
  })
}
/** Round shield on the left forearm; `rays` paints the star of the drums on it. */
export function shield(g: Geo, at: At, rad: number, c: PalName, rim: PalName, boss: PalName = 'vang', rays = 0) {
  held(g, plus(at.left, [0.09, 0.03, 0.05]), [0, 0.95, 0], at.arm, (q, a) => {
    const O: PartOpts = { r: [PI / 2, 0, 0], line, anim: a && ((x, y, z) => a(x, y, z)) }
    q.lathe([[rad, 0], [rad * 1.02, 0.02], [rad * 0.88, 0.045]], 14, rim, O); q.lathe([[rad * 0.9, 0.04], [rad * 0.5, 0.085], [rad * 0.2, 0.1]], 14, c, O); q.lathe([[rad * 0.24, 0.09], [rad * 0.18, 0.14], [0, 0.17]], 8, boss, O)
    if (rays) { const t: number[] = [], p = (k: number, r: number, z: number) => [Math.sin(k) * r, Math.cos(k) * r, z]; for (let i = 0; i < rays; i++) { const m = (i / rays) * TAU, d = PI / rays; t.push(...p(m - d, rad * 0.26, 0.11), ...p(m, rad * 0.8, 0.066), ...p(m + d, rad * 0.26, 0.11)) } tris(q, t, boss, a) }
  })
}
/** War drum slung at the left hip, skins to both sides. */
export function drum(g: Geo, p: V3, rad: number, c: PalName = 'son', c2: PalName = 'vang', a?: Sway) {
  held(g, p, [PI / 2, 0, 0], a, (q, s) => {
    shell(q, [[0, -rad * 0.85, 0, rad * 0.86, rad * 0.86], [0, -rad * 0.6, 0, rad, rad], [0, rad * 0.6, 0, rad, rad], [0, rad * 0.85, 0, rad * 0.86, rad * 0.86]], c, { sides: 12, anim: s, paint: i => (i === 1 ? c : c2) })
    for (const k of [1, -1]) shell(q, [[0, k * rad * 0.8, 0, rad * 0.86, rad * 0.86], [0, k * rad * 0.87, 0, rad * 0.8, rad * 0.8]].slice(k > 0 ? 0 : 0) as Ring[], 'vai', { sides: 12, anim: s, cap: k > 0 ? [undefined, 0.01] : [undefined, 0.01] })
  })
}
/** Striped pelt over the left shoulder, its pale belly along the `edge`; the head of the beast is left to whoever wants one. */
export function pelt(g: Geo, at: At, c: PalName, dark: PalName, low = 0.42, edge: PalName = c) {
  const sway = flutter(at.top, (_x, y) => { const h = Math.max(0, 0.95 - y); return [0, 0, 0.1 * h, 0.8] })
  for (const s of [1, -1]) {
    // from the shoulder down, front (1) and back (-1), torn at the hem
    const n = 6, m = 7, rows: V3[][] = []
    for (let i = 0; i <= m; i++) {
      const t = i / m, y = lerp(1.07, low, t), [gw, gd] = at.girth(Math.max(0.56, y))
      rows.push(Array.from({ length: n + 1 }, (_, j): V3 => { const u = j / n, q = lerp(-0.3 - 0.35 * t, 1.62, u), r = 0.05 + 0.02 * t; return [Math.sin(q) * (gw + r), y + (i === m ? (j % 2 ? 0.06 : -0.03) : i % 2 ? (j % 2 ? 0.02 : -0.02) : 0) - (i === 0 ? 0.05 * u : 0), s * Math.cos(q) * (gd + r + 0.03 * t)] }))
    }
    sheet(g, rows.reverse(), c, { line, anim: sway, paint: (i, j, h) => (i === 0 || j === 0 ? edge : i % 2 === 0 && h === j % 2 ? dark : c) })
  }
}
