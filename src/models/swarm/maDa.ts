/**
 * Ma da: the drowned who pull others under. Wet hair past the waist, one eye alight in the parting, arms far too
 * long, and below the hips nothing but rag and weed trailing out behind.
 */
import { Geo } from '../../render/geo.ts'
import { TAU, clamp } from '../../core/math.ts'
import type { SwarmModel, V3 } from '../types.ts'
import { blade, limb, sheet, skin, type Anim } from './shape.ts'

/** She hangs in the air as if in water: head almost still, the rest drifting later and wider. */
const drift: Anim = (_x, y, z) => { const k = clamp((1.7 - y) / 1.6 + Math.max(0, -z - 0.5) * 0.3, 0, 1.3); return [0.05 + 0.26 * k * k, 0.05, 0.05 * k, -k * 2.6] }

export function maDa(): SwarmModel {
  const g = new Geo()

  // shroud, leaning back into the trail
  skin(g, [
    [0, 1.72, 0.08, 0.13, 0.11], [0, 1.58, 0.06, 0.37, 0.2], [0, 1.28, -0.02, 0.29, 0.2], [0, 0.98, -0.16, 0.36, 0.25], [0, 0.72, -0.36, 0.42, 0.26],
  ], 'ma', { side: [1, 0, 0], sides: 8, paint: i => (i > 2 ? 'maSam' : 'ma'), anim: drift })
  const rag = (x: number, y: number, len: number, w: number, c: 'ma' | 'maSam' | 'dongRi') =>
    blade(g, [[x * 0.75, y + 0.18, -0.3], [x * 0.95, y - 0.1, -0.56], [x * 1.2, y * 0.42, -0.62 - len * 0.55], [x * 1.45, 0.14, -0.62 - len]], [w, w * 1.15, w * 0.85, 0.01], [1, 0, 0], c, { anim: drift, fold: 0.3 })
  rag(-0.3, 0.72, 0.6, 0.19, 'ma'); rag(0.3, 0.72, 0.8, 0.19, 'ma'); rag(0.0, 0.84, 1.1, 0.22, 'ma')
  rag(-0.17, 0.6, 0.95, 0.11, 'dongRi'); rag(0.17, 0.6, 0.7, 0.11, 'dongRi')

  // face, a howl, and the one eye
  g.sphere(0.28, 8, 6, 'ma', { p: [0, 1.94, 0.13], s: [0.95, 1.15, 1], anim: drift })
  g.sphere(0.09, 6, 5, 'mat', { p: [0.1, 2.0, 0.37], s: [1.1, 1, 0.7], line: 0.4, anim: drift })
  g.sphere(0.07, 6, 4, 'muc', { p: [0.055, 1.8, 0.385], s: [0.8, 1.5, 0.5], line: 0, anim: drift })

  // hair: columns run down from the parting and stand open over the eye like a curtain. Wet weed is plaited in, or at
  // night she would be a black hole seen from behind; it ends at the waist so that the shroud shows below
  const m = 13, open = [0, 0.3, 0.62, 0.5, 0.28, 0.12]
  const rows = [[2.38, 0.05], [2.29, 0.27], [2.05, 0.39], [1.76, 0.42], [1.48, 0.41], [1.16, 0.37]].map(([y, r], i) => Array.from({ length: m }, (_, j): V3 => {
    const u = j / (m - 1), a = 0.28 * open[i] + (0.5 + (u - 0.5) * (1 - open[i] / TAU * 2)) * TAU, c = Math.cos(a), back = clamp(0.3 - c)
    const tip = i === 5 ? (j % 2 ? 0.44 : -0.34) + (1 - back) * 0.3 : 0
    const lock = i > 1 ? 1 + (j % 2 ? -0.09 : 0.05) * (i - 1) : 1
    return [Math.sin(a) * r * lock, y + tip - back * 0.05 * i, 0.07 + c * r * 0.95 * lock - back * 0.045 * i * i]
  }))
  sheet(g, rows, 'mocSam', { anim: drift, paint: (_i, j) => (j % 3 === 1 ? 'dongRi' : 'mocSam') })

  for (const s of [-1, 1]) {
    const reach: Anim = (_x, _y, z) => { const k = clamp(z / 1.3); return [0.05 * k, 0.05 + 0.14 * k, 0.05 * k, s * 1.3] }
    // torn sleeve, then the arm that goes on too long
    skin(g, limb([[s * 0.26, 1.52, 0.04], [s * 0.5, 1.42, 0.3], [s * 0.53, 1.34, 0.6]], [0.14, 0.16, 0.22]), 'maSam', { sides: 6, anim: reach })
    skin(g, limb([[s * 0.48, 1.42, 0.3], [s * 0.5, 1.42, 0.82], [s * 0.34, 1.56, 1.2]], [0.09, 0.085, 0.075]), 'ma', { sides: 5, anim: reach })
    // hand: four hooked fingers from one palm
    for (let f = 0; f < 4; f++) {
      const x = s * 0.34 + (f - 1.5) * 0.085
      blade(g, [[s * 0.34 + (f - 1.5) * 0.05, 1.58, 1.14], [x + (f - 1.5) * 0.03, 1.6, 1.38], [x + (f - 1.5) * 0.05, 1.36, 1.54]], [0.055, 0.05, 0.004], [1, 0, 0], 'ma', { line: 0.5, anim: reach })
    }
  }
  return { geo: g.build(), height: 2.4, pace: 4.6, draft: 0.75 }
}
