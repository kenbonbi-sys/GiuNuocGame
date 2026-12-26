/**
 * What the chieftain carries: four weapons and the crooked axe. All are oversized, because from the play camera they
 * have to be told apart by outline alone: a T, a T with a red box, a striped pole with a flame, a fat bronze pipe.
 * A weapon points along +z with y up, and the right fist closes round its origin.
 */
import type * as THREE from 'three'
import { Geo } from '../../render/geo.ts'
import { lerp } from '../../core/math.ts'
import type { Weapon } from '../../core/types.ts'
import type { PalName } from '../../render/palette.ts'
import { blade, loft, lock, skin, stroke, type V2, type V3 } from '../boss/kit.ts'

/** x, y, z of the right fist, then how far the nose is lifted and how far it is turned to the left (radians) */
export type Hold = readonly [number, number, number, number, number]
export interface Arm {
  geo: THREE.BufferGeometry
  /** string and bolt, modelled one unit deep; the animation squeezes them along z as the bow is drawn */
  string?: { geo: THREE.BufferGeometry; at: V3; pull: number }
  /** the left hand's place, and the mouth, in the weapon's own space */
  fore: V3; mouth: V3
  aim: Hold; ready: Hold
  /** recoil: back (units), nose up (radians), shoulders (radians), seconds to recover */
  kick: readonly [number, number, number, number]
  /** where it is slung: how far along the strap its middle sits */
  sling: number
}

/** Both limbs of a bow, their tips swept back by `back`. */
function prod(g: Geo, z: number, y: number, span: number, back: number, w: number, c: PalName) {
  for (const s of [1, -1]) {
    blade(g, [[s * 0.03, y, z], [s * span * 0.5, y + 0.01, z + 0.03], [s * span * 0.88, y, z - back * 0.5], [s * span, y, z - back]], t => lerp(w, w * 0.5, t), t => lerp(0.055, 0.035, t), [0, 0, 1], c, { seg: 5 })
    g.sphere(0.055, 6, 4, 'son', { p: [s * span, y, z - back], line: 0.6 })
  }
}
/** String from tip to tip by way of the nut, and `n` bolts lying on it with long bronze heads. */
function drawn(span: number, reach: number, n: number) {
  const g = new Geo()
  for (const s of [1, -1]) blade(g, [[s * span, 0, 0], [s * span * 0.5, 0.01, -0.5], [0, 0.02, -1]], 0.02, 0.02, [0, 1, 0], 'vai', { seg: 1, line: 0.2 })
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.13
    g.box(0.04, 0.04, reach + 0.6, 'rom', { p: [x, 0.05, (reach - 1) / 2 - 0.2], line: 0.4 })
    g.tris([x, 0.05, reach + 0.55, x - 0.085, 0.05, reach - 0.1, x, 0.11, reach - 0.05, x, 0.05, reach + 0.55, x, 0.11, reach - 0.05, x + 0.085, 0.05, reach - 0.1], 'vang', { line: 0.7 })
  }
  return g.build()
}

/** Nỏ: a plain hunter's crossbow, with the bronze trigger box that Cổ Loa was famous for. */
function no(): Arm {
  const g = new Geo()
  g.box(0.13, 0.15, 1.2, 'go', { p: [0, 0, 0.32] })
  g.box(0.17, 0.24, 0.4, 'goSam', { p: [0, -0.05, -0.42], r: [0.12, 0, 0] })
  g.box(0.19, 0.12, 0.24, 'vang', { p: [0, 0.08, 0.06] })
  g.box(0.07, 0.2, 0.07, 'dong', { p: [0, -0.16, 0.12], r: [0.3, 0, 0], line: 0.6 })
  g.box(0.22, 0.2, 0.12, 'son', { p: [0, 0.01, 0.84] })
  prod(g, 0.86, 0.05, 1.12, 0.26, 0.11, 'vang')
  return {
    geo: g.build(), string: { geo: drawn(1.12, 1.35, 1), at: [0, 0.07, 0.6], pull: 0.55 }, fore: [0.02, -0.06, 0.52], mouth: [0, 0.08, 1.12],
    aim: [-0.13, 1.42, 0.34, 0, 0], ready: [-0.3, 1.2, 0.3, -0.28, 0.42], kick: [0.16, 0.12, 0.1, 0.22], sling: 0.12,
  }
}

/** Nỏ liên châu: two bows on one stock and a red lacquered box that feeds three bolts at a time. */
function lienChau(): Arm {
  const g = new Geo()
  g.box(0.18, 0.18, 1.3, 'goSam', { p: [0, 0, 0.34] })
  g.box(0.2, 0.28, 0.36, 'go', { p: [0, -0.06, -0.44], r: [0.12, 0, 0] })
  g.box(0.24, 0.2, 0.14, 'son', { p: [0, 0.01, 0.94] })
  prod(g, 1.0, 0.05, 1.2, 0.28, 0.12, 'vang')
  prod(g, 0.72, 0.05, 0.84, 0.2, 0.09, 'son')
  // the box, its lid framed in gold with the drum's ringed eye on top
  g.box(0.34, 0.34, 0.74, 'son', { p: [0, 0.27, 0.24] })
  g.box(0.42, 0.06, 0.82, 'vang', { p: [0, 0.45, 0.24] })
  g.box(0.27, 0.04, 0.66, 'sonSam', { p: [0, 0.485, 0.24], line: 0.7 })
  g.cyl(0.12, 0.13, 0.05, 10, 'vang', { p: [0, 0.49, 0.24], line: 0.7 })
  g.cyl(0.05, 0.05, 0.04, 7, 'son', { p: [0, 0.535, 0.24], line: 0.5 })
  g.box(0.42, 0.06, 0.82, 'vang', { p: [0, 0.11, 0.24] })
  // the pump lever
  blade(g, [[0.12, 0.1, -0.18], [0.16, 0.36, -0.34], [0.1, 0.56, -0.42]], 0.05, 0.035, [1, 0, 0], 'go', { seg: 3 })
  g.sphere(0.075, 7, 5, 'vang', { p: [0.1, 0.6, -0.43], line: 0.7 })
  return {
    geo: g.build(), string: { geo: drawn(1.2, 1.35, 3), at: [0, 0.09, 0.72], pull: 0.6 }, fore: [0.02, -0.08, 0.56], mouth: [0, 0.08, 1.24],
    aim: [-0.13, 1.36, 0.3, 0, 0], ready: [-0.3, 1.16, 0.28, -0.28, 0.42], kick: [0.12, 0.08, 0.08, 0.3], sling: 0.12,
  }
}

/**
 * Hỏa hổ, the fire tiger: a pole of tre đằng ngà, the golden bamboo Gióng's horse scorched, still striped by the
 * flames, with a bronze tiger's head at the end and a pilot light between its teeth.
 */
function hoaHo(): Arm {
  const g = new Geo()
  const tube = loft([{ p: [0, 0, -0.78], w: 0.125, h: 0.125 }, { p: [0, 0, -0.1], w: 0.12, h: 0.12 }, { p: [0, 0, 0.5], w: 0.125, h: 0.125 }, { p: [0, 0, 1.1], w: 0.13, h: 0.13 }])
  skin(g, tube, 3, 9, 'luaChin', { cap0: 0.05, capSeg: 1 })
  for (const z of [-0.72, -0.28, 0.26, 0.78]) g.lathe([[0.12, -0.05], [0.165, -0.02], [0.165, 0.02], [0.12, 0.05]], 9, 'rom', { p: [0, 0, z], r: [Math.PI / 2, 0, 0], line: 0.8 })
  const stripe = (u: number, w: number) => stroke(g, tube, [[u - 0.03, 0.34], [u + 0.012, 0.16], [u + 0.04, 0], [u + 0.012, -0.16], [u - 0.03, -0.34]] as V2[], t => w * Math.sin(Math.PI * (0.08 + t * 0.84)), 'muc', { seg: 6, lift: 0.012, line: 0.2 })
  for (const u of [0.1, 0.17, 0.34, 0.41, 0.63, 0.7, 0.77]) stripe(u, 0.1)
  g.cyl(0.155, 0.155, 0.2, 9, 'son', { p: [0, 0, -0.1], r: [Math.PI / 2, 0, 0], line: 0.7 })
  g.cyl(0.155, 0.155, 0.2, 9, 'son', { p: [0, 0, 0.42], r: [Math.PI / 2, 0, 0], line: 0.7 })
  // tiger: round skull, ears, heavy brow, open jaws
  g.sphere(0.25, 10, 7, 'vang', { p: [0, 0.03, 1.14], s: [1.05, 0.92, 0.95] })
  g.lathe([[0.17, 0], [0.235, 0.09], [0.225, 0.26], [0.2, 0.3], [0.14, 0.26], [0.12, 0.1]], 10, 'vang', { p: [0, 0, 1.2], r: [Math.PI / 2, 0, 0], s: [1.05, 1, 0.92] })
  g.cyl(0.13, 0.13, 0.03, 9, 'lua', { p: [0, 0, 1.4], r: [Math.PI / 2, 0, 0], line: 0.3 })
  for (const s of [1, -1]) {
    g.sphere(0.095, 7, 5, 'vang', { p: [s * 0.19, 0.24, 1.04], s: [1, 1, 0.6] })
    g.sphere(0.05, 6, 4, 'son', { p: [s * 0.19, 0.25, 1.09], s: [1, 1, 0.5], line: 0.4 })
    g.sphere(0.05, 6, 4, 'den', { p: [s * 0.13, 0.17, 1.31], line: 0.6 })
    g.cone(0.035, 0.12, 4, 'trang', { p: [s * 0.13, 0.12, 1.49], r: [Math.PI, 0, 0], line: 0.4 })
    blade(g, [[s * 0.05, 0.26, 1.26], [s * 0.17, 0.27, 1.2], [s * 0.26, 0.2, 1.12]], t => 0.045 * (1 - t * 0.7), 0.02, [0, 0.4, 1], 'muc', { seg: 2, line: 0.2 })
  }
  // pilot light
  const lick = (_x: number, _y: number, z: number): [number, number, number, number] => { const k = Math.max(0, z - 1.4); return [0.12 * k, 0.2 * k, 0.12 * k, z * 7] }
  blade(g, [[0, 0, 1.4], [0, 0.03, 1.58], [0, 0.12, 1.78], [0, 0.26, 1.96]], lock(0.13, 0.3, 0.6), lock(0.11, 0.3, 0.6), [1, 0, 0], 'lua', { seg: 5, line: 0.3, anim: lick })
  blade(g, [[0, 0, 1.42], [0, 0.04, 1.56], [0, 0.1, 1.72]], lock(0.075, 0.3, 0.6), lock(0.125, 0.3, 0.6), [1, 0, 0], 'den', { seg: 3, line: 0, anim: lick })
  return {
    geo: g.build(), fore: [0, 0.0, 0.42], mouth: [0, 0, 1.5],
    aim: [-0.34, 1.16, -0.02, 0.08, 0.16], ready: [-0.38, 1.02, 0.0, -0.2, 0.34], kick: [0.05, 0.03, 0.03, 0.09], sling: 0.3,
  }
}

/** Súng thần cơ: a hand cannon as thick as a mortar. The slow match smoulders beside the touch hole. */
function sung(): Arm {
  const g = new Geo(), y = 0.12
  const along = (pts: [number, number][], c: PalName, seg = 12, line = 1) => g.lathe(pts, seg, c, { p: [0, y, 0], r: [Math.PI / 2, 0, 0], line })
  along([[0.001, -0.2], [0.16, -0.18], [0.25, -0.08], [0.27, 0.05], [0.235, 0.18], [0.215, 0.4], [0.205, 0.8], [0.225, 0.95], [0.3, 1.1], [0.315, 1.2], [0.25, 1.23], [0.17, 1.21], [0.15, 1.02], [0.001, 1.0]], 'dong', 14)
  for (const [z, r] of [[0.16, 0.25], [0.5, 0.225], [0.88, 0.228]]) along([[r - 0.02, z - 0.06], [r + 0.05, z - 0.04], [r + 0.05, z + 0.04], [r - 0.02, z + 0.06]], 'vang', 14, 0.8)
  along([[0.316, 1.13], [0.34, 1.15], [0.34, 1.2], [0.3, 1.24], [0.25, 1.235]], 'vang', 14, 0.7)
  g.cyl(0.155, 0.155, 0.03, 10, 'muc', { p: [0, y, 1.06], r: [Math.PI / 2, 0, 0], line: 0.3 })
  // saw teeth round the breech, flames cut in the metal round the mouth
  const teeth: number[] = []
  for (let i = 0; i < 10; i++) {
    const p = (k: number, z: number, r: number): V3 => { const a = ((i + k) / 10) * Math.PI * 2; return [Math.sin(a) * r, y + Math.cos(a) * r, z] }
    teeth.push(...p(0.1, 0.24, 0.236), ...p(0.9, 0.24, 0.236), ...p(0.5, 0.42, 0.222))
  }
  g.tris(teeth, 'son', { line: 0.4 })
  // stock
  g.box(0.2, 0.22, 0.42, 'go', { p: [0, 0.02, -0.3], r: [0.1, 0, 0] })
  g.box(0.22, 0.34, 0.34, 'go', { p: [0, -0.06, -0.62], r: [0.24, 0, 0] })
  g.box(0.25, 0.38, 0.08, 'vang', { p: [0, -0.1, -0.79], r: [0.24, 0, 0], line: 0.7 })
  g.box(0.24, 0.26, 0.09, 'son', { p: [0, 0.04, -0.17], r: [0.1, 0, 0], line: 0.7 })
  // iron loop for the left hand
  g.torus(0.13, 0.035, 8, 4, 'sat', { p: [0, y - 0.28, 0.5], r: [0, Math.PI / 2, 0], line: 0.7 })
  // slow match
  blade(g, [[0.16, 0.1, -0.24], [0.22, 0.36, -0.16], [0.1, 0.5, -0.02], [0.02, 0.44, 0.04]], 0.028, 0.028, [1, 0, 0], 'vai', { seg: 5, line: 0.5 })
  g.sphere(0.055, 6, 4, 'lua', { p: [0.01, 0.42, 0.06], line: 0.3 })
  return {
    geo: g.build(), fore: [0, -0.16, 0.5], mouth: [0, y, 1.26],
    aim: [-0.24, 1.24, 0.24, 0.02, 0.06], ready: [-0.36, 1.06, 0.2, -0.3, 0.4], kick: [0.42, 0.55, 0.42, 0.55], sling: 0.12,
  }
}

export const ARMS: Record<Weapon, () => Arm> = { no, lienChau, hoaHo, sung }
/** Hands with nothing in them, or with the axe for a weapon (src/loa): there is nothing to sling or to aim. */
export const EMPTY: Omit<Arm, 'geo' | 'string'> = { fore: [0, 0, 0], mouth: [0, 0, 0], aim: [0, 0, 0, 0, 0], ready: [0, 0, 0, 0, 0], kick: [0, 0, 0, 1], sling: 0.12 }

/**
 * Rìu xéo, the lopsided bronze axe of Đông Sơn: a blade like the prow of a boat. The haft runs up +y from the fist,
 * the edge faces +z.
 */
export function axe() {
  const g = new Geo()
  blade(g, [[0, -0.24, -0.02], [0, 0.3, 0.02], [0, 0.86, 0]], 0.052, 0.045, [0, 0, 1], 'go', { seg: 3 })
  g.sphere(0.075, 6, 4, 'son', { p: [0, -0.25, -0.02], line: 0.7 })
  g.at([0, 0.8, 0], q => {
    // plate() draws in x, y: turned so that its x looks along +z
    q.plate([[-0.12, -0.1], [0.12, -0.13], [0.3, -0.27], [0.46, -0.24], [0.6, 0.1], [0.62, 0.42], [0.54, 0.6], [0.34, 0.4], [0.14, 0.17], [-0.12, 0.14]], 0.13, 'dong')
    // the ground edge catches the light
    q.plate([[0.42, -0.262], [0.5, -0.24], [0.66, 0.1], [0.68, 0.44], [0.56, 0.66], [0.5, 0.56], [0.55, 0.38], [0.53, 0.1]], 0.07, 'vang')
    q.cyl(0.075, 0.075, 0.17, 8, 'vang', { p: [0.24, 0.08, -0.085], r: [Math.PI / 2, 0, 0], line: 0.6 })
    q.box(0.17, 0.08, 0.17, 'son', { p: [0, 0.18, 0], line: 0.7 })
    q.box(0.17, 0.08, 0.17, 'son', { p: [0, -0.14, 0], line: 0.7 })
  }, [0, -Math.PI / 2, 0])
  return g.build()
}

/** Rìu đá, the first tool there is: a split pebble lashed into a crooked branch. Held like the bronze one. */
export function axeStone() {
  const g = new Geo()
  blade(g, [[0, -0.26, -0.03], [0, 0.12, 0.03], [0, 0.5, -0.02], [0, 1.0, 0.03]], t => 0.05 + 0.022 * t, t => 0.046 + 0.024 * t, [0, 0, 1], 'go', { seg: 6 })
  blade(g, [[0, 0.44, -0.03], [0, 0.56, -0.13], [0, 0.63, -0.2]], t => 0.035 * (1 - t * 0.6), 0.03, [0, 0, 1], 'goSam', { seg: 2, line: 0.6 })
  // the stone: a blunt back, cheeks chipped flat, an edge that has been ground on another stone
  g.at([0, 0.82, 0], q => {
    q.plate([[-0.26, -0.1], [-0.1, -0.16], [0.16, -0.17], [0.36, -0.22], [0.36, 0.21], [0.14, 0.16], [-0.12, 0.13], [-0.27, 0.07]], 0.17, 'daSam')
    q.tris([0.34, -0.22, 0.085, 0.53, -0.17, 0, 0.34, 0.21, 0.085, 0.53, -0.17, 0, 0.55, 0.13, 0, 0.34, 0.21, 0.085, 0.34, -0.22, -0.085, 0.34, 0.21, -0.085, 0.53, -0.17, 0, 0.53, -0.17, 0, 0.34, 0.21, -0.085, 0.55, 0.13, 0,
      0.34, -0.22, 0.085, 0.34, -0.22, -0.085, 0.53, -0.17, 0, 0.34, 0.21, 0.085, 0.55, 0.13, 0, 0.34, 0.21, -0.085], 'da')
  }, [0, -Math.PI / 2, 0.06])
  // rattan, wound straight and then crosswise
  for (const y of [0.66, 0.7, 0.93, 0.97]) g.torus(0.078, 0.02, 9, 4, 'rom', { p: [0, y, 0], r: [Math.PI / 2, 0, 0], line: 0.5 })
  for (const s of [1, -1]) g.box(0.2, 0.045, 0.045, 'rom', { p: [0, 0.82, 0.02], r: [s * 0.8, 0, 0], line: 0.5 }), g.box(0.195, 0.3, 0.05, 'rom', { p: [0, 0.82, 0.01], r: [s * 0.62, 0, 0], line: 0.5 })
  return g.build()
}

/** Rìu sắt: a broad bearded blade of forged iron on a haft of ironwood. */
export function axeIron() {
  const g = new Geo()
  blade(g, [[0, -0.26, -0.02], [0, 0.3, 0.02], [0, 1.0, 0]], 0.055, 0.047, [0, 0, 1], 'lim', { seg: 4 })
  g.sphere(0.078, 7, 5, 'vang', { p: [0, -0.27, -0.02], line: 0.7 })
  for (let i = 0; i < 6; i++) g.torus(0.057, 0.017, 8, 4, 'son', { p: [0, -0.14 + i * 0.055, 0], r: [Math.PI / 2 + 0.2, 0, 0], line: 0.3 })
  g.at([0, 0.8, 0], q => {
    q.plate([[-0.2, -0.09], [0.12, -0.12], [0.26, -0.26], [0.42, -0.46], [0.6, -0.42], [0.66, -0.05], [0.64, 0.3], [0.52, 0.42], [0.34, 0.24], [0.12, 0.13], [-0.2, 0.1]], 0.12, 'sat')
    q.plate([[0.42, -0.482], [0.63, -0.46], [0.74, -0.06], [0.71, 0.34], [0.53, 0.47], [0.6, 0.28], [0.62, -0.05], [0.56, -0.36]], 0.06, 'thep')
    q.box(0.2, 0.3, 0.17, 'sat', { p: [0, 0, 0], line: 0.8 }); q.box(0.1, 0.17, 0.15, 'sat', { p: [-0.23, 0, 0], line: 0.8 })
    for (const e of [1, -1]) { q.cyl(0.055, 0.055, 0.02, 9, 'vang', { p: [0.3, -0.04, e * 0.062], r: [e * Math.PI / 2, 0, 0], line: 0.5 }); q.box(0.215, 0.05, 0.03, 'vang', { p: [0, 0.12, e * 0.08], line: 0.5 }) }
  }, [0, -Math.PI / 2, 0])
  return g.build()
}
