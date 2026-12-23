/**
 * Village people, turned like wooden toys: a bell of a body, a head a third as tall as the whole,
 * dots for eyes and a blush on the cheeks as in the New Year prints. Feet at y = 0, facing +z.
 */
import * as THREE from 'three'
import { add, annulusAt, both, mix, nonLa, rod, type Geo, type PalName, type PartOpts, type Sway, type V3 } from './kit.ts'

export interface PersonOpts {
  shirt: PalName
  /** trousers, or the skirt when `skirt` is set */
  low: PalName
  skirt?: boolean
  /** swing of the feet when walking, world units; 0 stands still */
  walk?: number
  /** fixed hand positions, right then left (as [x>0, x<0]); otherwise the arms hang and swing */
  hands?: [V3 | null, V3 | null]
  /** body width, 1 = grown-up */
  wide?: number
  sash?: PalName
  /** sleeves, when they differ from the shirt; skin for bare arms */
  arms?: PalName
  /** head size, 1 = grown-up; children have more head than body */
  head?: number
}

const HIP = 0.5, SHOULDER = 0.98, HEAD = 1.3
export const HEAD_Y = HEAD
/** Small round spot on a surface, turned `yaw` from the front: eyes, blush, nostrils. */
export function spot(g: Geo, p: V3, r: number, c: PalName, yaw: number, anim?: Sway) {
  g.add(new THREE.CircleGeometry(r, 5), c, { p, r: [0, yaw, 0], line: 0, anim })
}

export function face(g: Geo, y: number, r: number, anim?: Sway) {
  both(g, () => {
    spot(g, [r * 0.36, y + r * 0.1, r * 0.95], r * 0.15, 'muc', 0.36, anim)
    spot(g, [r * 0.6, y - r * 0.24, r * 0.8], r * 0.17, 'sen', 0.66, anim)
  })
}

export function person(g: Geo, o: PersonOpts) {
  const w = o.wide ?? 1, a = o.walk ?? 0, R = 0.29 * (o.head ?? 1), hy = HEAD - 0.29 + R
  const step = (s: number): Sway => (_x, y) => { const k = Math.max(0, (HIP - y) / HIP); return [0, a * 0.35 * k, a * k * s, 0] }
  const swing = (s: number): Sway => (_x, y) => { const k = Math.max(0, (SHOULDER - y) / 0.45); return [0, 0, -a * 0.8 * k * s, 0] }
  const bob: Sway = () => [0, a * 0.1, 0, Math.PI / 2]
  if (o.skirt) g.lathe([[0.31 * w, 0.1], [0.27 * w, 0.4], [0.19 * w, 0.68]], 8, o.low, { anim: a ? (x, y, z) => [0, 0, a * 0.55 * Math.max(0, (0.6 - y) / 0.6) * Math.sign(x || 1), z] : undefined })
  for (const s of [1, -1]) {
    const leg = a ? step(s) : undefined
    if (!o.skirt) rod(g, [s * 0.12 * w, HIP + 0.08, 0], [s * 0.13 * w, 0.17, 0], 0.13 * w, 0.11, 6, o.low, { anim: leg })
    rod(g, [s * 0.13 * w, 0.18, 0], [s * 0.13 * w, 0, 0.02], 0.07, 0.085, 5, 'daNguoi', { anim: leg, line: 0.6, cap: false })
    // arm: sleeve, then a round fist
    const sh: V3 = [s * 0.22 * w, SHOULDER, 0], fixed = o.hands?.[s > 0 ? 0 : 1]
    const hand: V3 = fixed ?? [s * 0.38 * w, 0.56, 0.05], arm = a && !fixed ? swing(s) : a ? bob : undefined
    rod(g, sh, hand, 0.1, 0.085, 5, o.arms ?? o.shirt, { anim: arm, cap: false })
    g.ball(0.095, 0, 'daNguoi', { p: hand, flat: false, anim: arm, line: 0.6 })
  }
  g.lathe([[0.2 * w, 0.46], [0.29 * w, 0.52], [0.27 * w, 0.78], [0.2 * w, 1.02], [0.1, 1.08]], 9, o.shirt, { anim: a ? bob : undefined })
  if (o.sash) g.lathe([[0.295 * w, 0.6], [0.29 * w, 0.7]], 9, o.sash, { anim: a ? bob : undefined })
  g.sphere(R, 9, 7, 'daNguoi', { p: [0, hy, 0.01], anim: a ? bob : undefined })
  face(g, hy, R, a ? bob : undefined)
}

/** Farmer's leaf hat sitting on the brow. */
export function leafHat(g: Geo, y = HEAD + 0.09, r = 0.56, tilt = 0.06, o: PartOpts = {}) {
  g.at([0, y, -0.02], () => { nonLa(g, r, r * 0.68, o); annulusAt(g, r * 0.98, 0.005, 'romSam', o) }, [tilt, 0, 0])
}

/** Feather crown of the drum people: long plumes in a fan, seen from every side. */
export function plumes(g: Geo, y: number, n: number, h: number, c1: PalName, c2: PalName, o: PartOpts = {}) {
  g.lathe([[0.3, y - 0.05], [0.31, y + 0.09]], 9, 'vang', o)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, out: V3 = [Math.sin(a), 0, Math.cos(a)]
    const p = add([0, y + 0.05, 0], out, 0.27), t = add([0, y + h, 0], out, 0.27 + h * 0.5)
    const s: V3 = [Math.cos(a) * 0.09, 0, -Math.sin(a) * 0.09], m = mix(p, t, 0.55)
    g.tris([...p, ...add(m, s), ...t, ...p, ...t, ...add(m, s, -1)], i % 2 ? c1 : c2, o)
  }
}
