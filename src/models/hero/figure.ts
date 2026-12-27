/**
 * The chieftain's body, carved like a wooden toy: a big head, big hands, short strong limbs.
 * Every part is built round its own joint, and limbs hang down from theirs. The hero's right hand is at -x.
 */
import { Geo } from '../../render/geo.ts'
import { TAU, lerp } from '../../core/math.ts'
import { band, blade, loft, lock, skin, spot, stroke, type Surf, type V2, type V3 } from '../boss/kit.ts'

/** Joint places, each in the space of the part it hangs from, and bone lengths. The animation needs both. */
export const JOINT = {
  waist: 0.97,
  hip: [0.2, -0.05, 0] as V3,
  shoulder: [0.46, 0.8, -0.02] as V3,
  neck: [0, 1.0, 0.02] as V3,
}
/** `fore` runs from the elbow to the middle of the fist; `sole` is the height of the ankle. */
export const BONE = { thigh: 0.44, shin: 0.43, sole: 0.1, upper: 0.42, fore: 0.55 } as const
/** The headband, where the feathers stand: height and radius in the space of the head. */
export const BAND = { y: 0.8, r: 0.55 } as const

/**
 * What he wears, 1..5: a strip of cloth and a loincloth; feathers and rattan; bronze and an indigo cloak; the bird crown,
 * gold and a red cloak; and all of it, as on the drums. Giữ Nước only knows the last.
 */
export type Rank = 1 | 2 | 3 | 4 | 5
const metal = (k: Rank) => (k >= 4 ? 'vang' : k === 3 ? 'dong' : 'rom') as 'vang' | 'dong' | 'rom'

const UP: V3 = [0, 0, 1]
/** Surface round a spine that climbs along y. v = 0 is the front, .25 the hero's right. */
const pillar = (rows: [y: number, z: number, w: number, h: number, d?: number][]) => loft(rows.map(([y, z, w, h, d]) => ({ p: [0, y, z] as V3, w, h, d })), UP)
/** A limb that hangs from its joint, given its thickness at four places. v = .25 is +x here. */
const bone = (L: number, r: [number, number, number, number]) => loft([
  { p: [0, 0.03, 0], w: r[0], h: r[0] }, { p: [0, -L * 0.34, 0], w: r[1], h: r[1] }, { p: [0, -L * 0.7, 0], w: r[2], h: r[2] }, { p: [0, -L, 0], w: r[3], h: r[3] },
], UP)

const SKULL = pillar([
  [0, 0, 0.17, 0.15, 0.15], [0.146, 0.01, 0.38, 0.35, 0.33], [0.291, 0.01, 0.48, 0.44, 0.42], [0.437, 0, 0.515, 0.47, 0.46],
  [0.583, 0, 0.51, 0.465, 0.47], [0.729, 0, 0.46, 0.43, 0.44], [0.874, 0, 0.35, 0.33, 0.34], [1.02, 0, 0.05, 0.05],
])
const HAIR = pillar([
  [0.1, -0.03, 0.52, 0.42, 0.5], [0.262, -0.02, 0.555, 0.46, 0.53], [0.423, -0.01, 0.56, 0.5, 0.53], [0.585, 0, 0.555, 0.51, 0.53],
  [0.747, 0, 0.5, 0.47, 0.49], [0.908, 0, 0.37, 0.35, 0.37], [1.07, 0, 0.04, 0.04],
])

export function head(k: Rank = 5) {
  const g = new Geo()
  // the back of the skull is under the hair for good, so it is left out
  skin(g, SKULL, 7, 14, 'daNguoi', { hole: (u, v) => u > 0.3 && Math.min(v, 1 - v) > 0.24, line: 0.8 })
  for (const s of [1, -1]) {
    spot(g, SKULL, [0.44, 0.064 * s], a => 1 / Math.hypot(Math.cos(a) / 0.115, Math.sin(a) / 0.072), 'muc', { seg: 10, lift: 0.012, line: 0.3 })
    stroke(g, SKULL, [[0.565, 0.028 * s], [0.6, 0.07 * s], [0.575, 0.118 * s]], t => 0.075 * Math.sin(Math.PI * (0.2 + t * 0.72)), 'toc', { seg: 4, lift: 0.014, line: 0.3 })
    // rouge, the way it is stamped on the children in the Đông Hồ prints
    spot(g, SKULL, [0.3, 0.112 * s], 0.088, 'sen', { seg: 9, lift: 0.012, line: 0.12 })
    // hoops in the ears
    if (k >= 3) g.torus(0.095, 0.03, 9, 4, metal(k), { p: [s * 0.55, 0.06, 0.06], r: [0, 0.3 * s, 0], line: 0.6, flat: false })
  }
  g.sphere(0.06, 6, 4, 'daNguoi', { p: [0, 0.35, 0.47], s: [0.95, 1.1, 0.9], line: 0.6 })
  stroke(g, SKULL, [[0.215, -0.04], [0.185, 0], [0.215, 0.04]], t => 0.055 * Math.sin(Math.PI * (0.16 + t * 0.68)), 'sonSam', { seg: 5, lift: 0.014, line: 0.3 })

  // hair cut straight at the jaw, open over the face
  skin(g, HAIR, 6, 16, 'toc', { hole: (u, v) => { const f = Math.min(v, 1 - v); return f < (u < 0.33 ? 0.19 : 0.13) && u < 0.5 } })

  if (k >= 4) crown(g)
  else {
    const { y, r } = BAND, z = 0.94
    if (k === 3) {
      // a plain ring of bronze with one boss on the brow
      g.lathe([[r - 0.02, y - 0.16], [r + 0.04, y - 0.14], [r + 0.03, y], [r - 0.03, y + 0.03]], 18, 'dong', { s: [1, 1, z] })
      g.cyl(0.075, 0.09, 0.05, 9, 'son', { p: [0, y - 0.07, (r + 0.03) * z], r: [Math.PI / 2, 0, 0], line: 0.6 })
    } else {
      // a strip of red cloth, knotted behind, its two ends hanging; and his hair drawn up out of the way
      g.lathe([[r - 0.01, y - 0.15], [r + 0.03, y - 0.13], [r + 0.025, y - 0.03], [r - 0.01, y - 0.01]], 16, 'son', { s: [1, 1, z], line: 0.7 })
      g.sphere(0.075, 6, 5, 'son', { p: [0, y - 0.08, -r * z - 0.03], line: 0.5 })
      for (const s of [1, -1]) blade(g, [[0.03 * s, y - 0.1, -r * z - 0.04], [0.11 * s, y - 0.28, -r * z - 0.12], [0.13 * s, y - 0.5, -r * z - 0.1]], 0.055, 0.016, [1, 0, 0], 'son', { seg: 4 })
      if (k === 1) { g.cyl(0.11, 0.13, 0.09, 9, 'son', { p: [0, y + 0.22, -0.08], line: 0.5 }); g.sphere(0.19, 8, 6, 'toc', { p: [0, y + 0.4, -0.1], s: [1, 0.86, 1] }) }
    }
  }
  return g
}

/**
 * The crown is a chim Lạc sitting on the brow: long red beak in front, so that even from high above one sees which
 * way the hero looks, ringed eyes at the sides, and a crest that runs back to the great feathers (see soft.ts).
 */
function crown(g: Geo) {
  const { y, r } = BAND, z = 0.94
  g.lathe([[r - 0.02, y - 0.17], [r + 0.045, y - 0.15], [r + 0.03, y + 0.02], [r - 0.04, y + 0.045]], 18, 'vang', { s: [1, 1, z] })
  // saw teeth round the band, the oldest border on the drums
  const n = 18, teeth: number[] = []
  for (let i = 0; i < n; i++) {
    const at = (k: number, h: number) => { const a = ((i + k) / n) * TAU, q = r + 0.058; return [Math.sin(a) * q, y + h, Math.cos(a) * q * z] }
    teeth.push(...at(0.08, -0.135), ...at(0.92, -0.135), ...at(0.5, 0.005))
  }
  g.tris(teeth, 'son', { line: 0.3 })

  // bird: skull, beak, eyes
  const nape = y - 0.02
  g.sphere(0.17, 9, 6, 'vang', { p: [0, nape + 0.05, 0.55], s: [0.85, 0.85, 1.25] })
  const beak: V3[] = [[0, nape + 0.05, 0.68], [0, nape + 0.055, 0.92], [0, nape + 0.0, 1.16], [0, nape - 0.09, 1.34]]
  blade(g, beak, t => 0.09 * (1 - t) ** 0.7 + 0.006, t => 0.075 * (1 - t) ** 0.8 + 0.005, [1, 0, 0], 'son', { seg: 5 })
  for (const s of [1, -1]) {
    g.sphere(0.08, 8, 4, 'trang', { p: [s * 0.125, nape + 0.1, 0.6], s: [0.5, 1, 1], line: 0.4 })
    g.sphere(0.042, 6, 4, 'muc', { p: [s * 0.158, nape + 0.1, 0.61], s: [0.5, 1, 1], line: 0 })
  }
  blade(g, [[0, nape + 0.12, 0.62], [0, y + 0.3, 0.4], [0, y + 0.42, 0.05], [0, y + 0.36, -0.32]], lock(0.075, 0.4, 0.4), lock(0.085, 0.45, 0.3), [1, 0, 0], 'son', { seg: 6 })
}

const CHEST = pillar([
  [-0.06, 0, 0.3, 0.24, 0.23], [0.148, 0, 0.33, 0.26, 0.25], [0.356, 0.01, 0.39, 0.31, 0.28], [0.564, 0.01, 0.435, 0.325, 0.3],
  [0.772, 0, 0.42, 0.28, 0.28], [0.98, 0, 0.2, 0.18, 0.18],
])

export function torso(k: Rank = 5) {
  const g = new Geo()
  skin(g, CHEST, 6, 12, 'daNguoi', { cap1: 0.05, capSeg: 1 })
  if (k < 3) {
    // a cord round the neck: a boar's tusk to begin with, then a row of beads and three of them
    g.torus(0.27, k === 1 ? 0.022 : 0.045, 16, 5, k === 1 ? 'goSam' : 'son', { p: [0, 0.9, 0.02], r: [Math.PI / 2 + 0.3, 0, 0], s: [1.12, 1, 1], flat: false, line: 0.6 })
    for (const x of k === 1 ? [0] : [-0.11, 0, 0.11]) blade(g, [[x, 0.86 + Math.abs(x) * 0.3, 0.3], [x + 0.015, 0.76 + Math.abs(x) * 0.3, 0.355], [x + 0.05, 0.68 + Math.abs(x) * 0.3, 0.35]], t => 0.032 * (1 - t) + 0.004, t => 0.03 * (1 - t) + 0.004, [1, 0, 0], 'trang', { seg: 4 })
    // a sling of rough cloth over one shoulder once there is somebody to weave it
    if (k === 2) stroke(g, CHEST, [[0.94, 0.13], [0.72, 0.06], [0.46, -0.05], [0.2, -0.16]], 0.15, 'cham', { seg: 8, lift: 0.022, line: 0.6 })
    return g
  }
  const M = metal(k)
  // the square breastplate of the Đông Sơn graves: a frame, a field, a ringed boss, four studs
  g.at([0, 0.47, 0.325], q => {
    q.box(0.56, 0.56, 0.07, 'dong')
    q.box(0.42, 0.42, 0.05, k === 3 ? 'dongRi' : 'vang', { p: [0, 0, 0.03], line: 0.6 })
    q.cyl(0.135, 0.15, 0.05, 12, 'dong', { p: [0, 0, 0.05], r: [Math.PI / 2, 0, 0], line: 0.6 })
    q.cyl(0.06, 0.07, 0.045, 8, 'son', { p: [0, 0, 0.09], r: [Math.PI / 2, 0, 0], line: 0.5 })
    for (const x of [-1, 1]) for (const y of [-1, 1]) q.cyl(0.035, 0.045, 0.04, 6, 'vang', { p: [x * 0.24, y * 0.24, 0.03], r: [Math.PI / 2, 0, 0], line: 0.3 })
  }, [-0.06, 0, 0])
  // cords that carry it, and a heavy collar
  for (const s of [1, -1]) stroke(g, CHEST, [[0.72, 0.09 * s], [0.86, 0.1 * s], [0.95, 0.14 * s]], 0.08, 'son', { seg: 3, lift: 0.02, line: 0.5 })
  g.torus(0.27, k === 3 ? 0.05 : 0.07, 16, 5, M, { p: [0, 0.93, 0.01], r: [Math.PI / 2 + 0.16, 0, 0], s: [1.12, 1, 1], flat: false })
  return g
}

export function hips(k: Rank = 5) {
  const g = new Geo()
  const wrap = pillar([[-0.3, 0, 0.25, 0.2], [-0.17, 0, 0.36, 0.28], [-0.03, 0, 0.355, 0.285], [0.1, 0, 0.32, 0.26]])
  skin(g, wrap, 3, 12, k === 1 ? 'vai' : 'cham', { cap0: 0.06, capSeg: 1 })
  if (k < 3) {
    // cloth tied with a rope, later with a red sash
    g.torus(0.335, k === 1 ? 0.03 : 0.055, 14, 5, k === 1 ? 'rom' : 'son', { p: [0, 0.05, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.84, 1], flat: false, line: 0.6 })
    g.sphere(0.07, 6, 5, k === 1 ? 'rom' : 'son', { p: [0.1, 0.05, 0.3], line: 0.6 })
    return g
  }
  g.lathe([[0.335, -0.03], [0.385, -0.01], [0.375, 0.1], [0.32, 0.12]], 14, metal(k), { s: [1, 1, 0.82] })
  g.cyl(0.13, 0.15, 0.07, 10, metal(k), { p: [0, 0.045, 0.28], r: [Math.PI / 2, 0, 0], line: 0.8 })
  g.cyl(0.065, 0.065, 0.04, 8, 'son', { p: [0, 0.045, 0.33], r: [Math.PI / 2, 0, 0], line: 0.5 })
  return g
}

/** One half of the split kilt, front or back. It hangs from the belt and swings with the leg behind it. */
export function flap(k: Rank = 5) {
  const g = new Geo(), L = 0.6
  const S: Surf = (u, v) => { const x = v * 2 - 1; return [x * lerp(0.25, 0.36, u), -L * u, 0.27 + 0.05 * u - x * x * 0.07] }
  if (k < 3) { skin(g, S, 6, 4, u => (k === 1 ? 'vai' : u < 0.8 ? 'cham' : 'son'), { line: 0.8 }); return g }
  if (k === 3) { skin(g, S, 6, 4, u => (u < 0.8 ? 'cham' : 'dong'), { line: 0.8 }); return g }
  skin(g, S, 6, 4, u => (u < 0.68 ? 'cham' : u < 0.84 ? 'vang' : 'son'), { line: 0.8 })
  spot(g, S, [0.36, 0.5], 0.125, 'vang', { seg: 10, lift: 0.012, line: 0.5, from: 0.55 })
  spot(g, S, [0.36, 0.5], 0.04, 'vang', { seg: 6, lift: 0.012, line: 0.3 })
  for (let i = 0; i < 5; i++) band(g, S, [[0.99, i / 5], [1.15, (i + 0.5) / 5]], [[0.99, (i + 1) / 5], [1.15, (i + 0.5) / 5]], 'vang', { seg: 1, lift: 0, line: 0.6 })
  return g
}

/** A cuff of beaten bronze round a limb, `y` below its joint. */
const cuff = (g: Geo, y: number, r: number, h: number, k: Rank) =>
  k > 1 && g.lathe([[r - 0.015, -y - h / 2], [r + 0.035, -y - h / 2 + 0.015], [r + 0.035, -y + h / 2 - 0.015], [r - 0.015, -y + h / 2]], 9, metal(k))

/** Waves tattooed round the limb: whoever wears them is kin to the water serpents, and is left alone. */
function waves(g: Geo, s: Surf, at: number, width: number, crests = 3) {
  const n = crests * 4
  stroke(g, s, Array.from({ length: n + 1 }, (_, i): V2 => [at + 0.075 * Math.sin((i / n) * crests * TAU), i / n]), width, 'cham', { seg: n * 1.5, lift: 0.008, line: 0.25 })
}

export function thigh() {
  const g = new Geo()
  skin(g, bone(BONE.thigh, [0.17, 0.185, 0.155, 0.135]), 3, 8, 'daNguoi', { cap0: 0.1, cap1: 0.08, capSeg: 1 })
  return g
}
export function shin(k: Rank = 5) {
  const g = new Geo()
  skin(g, bone(BONE.shin, [0.13, 0.155, 0.12, 0.1]), 3, 8, 'daNguoi', { cap0: 0.08, cap1: 0.05, capSeg: 1 })
  cuff(g, BONE.shin * 0.8, 0.115, 0.13, k)
  return g
}
/** Bare foot, long and flat; the joint is the ankle. */
export function foot() {
  const g = new Geo(), y = BONE.sole
  skin(g, loft([
    { p: [0, -0.02, -0.12], w: 0.09, h: 0.08, d: y - 0.03 }, { p: [0, -0.02, 0.0], w: 0.125, h: 0.1, d: y - 0.02, e: 2.6 }, { p: [0, -0.03, 0.17], w: 0.155, h: 0.06, d: y - 0.03, e: 2.8 },
    { p: [0, -0.04, 0.32], w: 0.145, h: 0.03, d: y - 0.04, e: 2.6 },
  ]), 3, 8, 'daNguoi', { cap0: 0.05, cap1: 0.07, capSeg: 1 })
  return g
}

export function upperArm(k: Rank = 5) {
  const g = new Geo(), s = bone(BONE.upper, [0.155, 0.15, 0.125, 0.115])
  skin(g, s, 3, 8, 'daNguoi', { cap0: 0.11, cap1: 0.06, capSeg: 1 })
  waves(g, s, 0.36, 0.085)
  cuff(g, BONE.upper * 0.72, 0.125, 0.11, k)
  return g
}
/** Forearm and fist in one piece, `s` = 1 for the left hand. The thumb closes over whatever is held. */
export function foreArm(s: number, k: Rank = 5) {
  const g = new Geo(), wrist = BONE.fore - 0.14, a = bone(wrist, [0.11, 0.125, 0.105, 0.09])
  skin(g, a, 3, 8, 'daNguoi', { cap0: 0.07, line: 0.9, capSeg: 1 })
  waves(g, a, 0.34, 0.08)
  cuff(g, wrist - 0.05, 0.1, 0.09, k)
  g.sphere(0.165, 8, 6, 'daNguoi', { p: [0, -BONE.fore, 0.01], s: [0.92, 1, 1.08] })
  g.sphere(0.075, 6, 4, 'daNguoi', { p: [-s * 0.1, -BONE.fore + 0.05, 0.14], s: [1, 1.25, 1], line: 0.7 })
  return g
}
