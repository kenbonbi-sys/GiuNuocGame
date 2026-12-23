/**
 * Tôm binh: a prawn standing to attention. Thorax upright, abdomen and fan laid out behind like a coat tail,
 * spear couched, half a scallop for a shield. From above it is a banded comma between two long feelers.
 */
import { Geo } from '../../render/geo.ts'
import { TAU, clamp } from '../../core/math.ts'
import type { SwarmModel, V3 } from '../types.ts'
import { arc, blade, limb, sheet, skin, spike, type Anim, type Ring } from './shape.ts'

/** The trunk nods at every step, more toward the head. */
const nod: Anim = (_x, y) => [0, 0.025, 0.055 * y, 0]

export function tom(): SwarmModel {
  const g = new Geo()

  // abdomen: plates in two tones, each flaring over the next one down
  const spine: Ring[] = [
    [0, 0.15, -0.5, 0.13, 0.09], [0, 0.26, -0.4, 0.2, 0.15], [0, 0.38, -0.27, 0.25, 0.2], [0, 0.5, -0.14, 0.29, 0.23],
  ]
  skin(g, spine, 'tomVo', { side: [1, 0, 0], sides: 8, line: 0.8, paint: i => (i % 2 ? 'tomSam' : 'tomVo'), anim: nod })

  // carapace: one bold keeled shell from the waist to the brow, the head shield in the dark tone
  skin(g, [
    [0, 0.5, -0.15, 0.33, 0.27], [0, 0.72, -0.02, 0.38, 0.32], [0, 0.96, 0.1, 0.36, 0.31], [0, 1.15, 0.25, 0.28, 0.25], [0, 1.26, 0.42, 0.15, 0.14],
  ], 'tomVo', {
    side: [1, 0, 0], sides: 10, cap: [undefined, 0.05], paint: i => (i > 1 ? 'tomSam' : 'tomVo'),
    shape: (_i, a) => 1 + 0.16 * Math.max(0, Math.cos(a)) ** 6, anim: nod,
  })
  // horn: a saw blade over the brow
  g.tris([
    0, 1.5, 0.08, 0.075, 1.34, 0.36, 0, 1.3, 0.44, 0, 1.5, 0.08, 0, 1.3, 0.44, -0.075, 1.34, 0.36,
    0, 1.5, 0.08, 0, 1.66, 0.76, 0.075, 1.34, 0.36, 0, 1.5, 0.08, -0.075, 1.34, 0.36, 0, 1.66, 0.76, 0, 1.66, 0.76, -0.075, 1.34, 0.36, 0.075, 1.34, 0.36,
  ], 'tomVo', { anim: nod })

  // tail fan, spread on the ground
  for (let k = -2; k <= 2; k++) {
    const a = k * 0.52, len = 0.46 - Math.abs(k) * 0.03
    const at = (t: number): V3 => [Math.sin(a) * len * t * 1.05, 0.14 - 0.08 * t, -0.46 - Math.cos(a) * len * t]
    blade(g, [at(0), at(0.62), at(1)], [0.03, 0.115, 0.06], [Math.cos(a), 0, -Math.sin(a)], k % 2 ? 'tomSam' : 'tomVo', {
      line: 0.7, anim: (_x, _y, z) => [0, 0.06 * clamp((-0.45 - z) * 3), 0, 1.5],
    })
  }

  for (const s of [-1, 1]) {
    // eyes on stalks, out to the sides so they show from behind
    skin(g, limb([[s * 0.1, 1.2, 0.36], [s * 0.3, 1.4, 0.36]], [0.06, 0.06]), 'tomVo', { sides: 4, line: 0.5, anim: nod })
    g.sphere(0.105, 6, 4, 'mat', { p: [s * 0.32, 1.44, 0.37], line: 0.7, anim: nod })
    // feelers sweep back past the tail
    skin(g, limb(arc([s * 0.08, 1.26, 0.44], [s * 0.8, 1.9, 0.3], [s * 0.82, 0.75, -0.8], 6), [0.06, 0.07, 0.07, 0.064, 0.056, 0.044, 0.02]), 'tomVo', {
      sides: 3, line: 0.4, anim: (_x, y, z) => { const t = Math.max(0, 0.5 - z); return [s * 0.06 * t, 0.07 * t, 0.05 * y, -t * 2.2] },
    })
    // three pairs of quick legs, a wave running down each side
    for (let k = 0; k < 3; k++) {
      const z = 0.12 - k * 0.19, ph = (s > 0 ? Math.PI : 0) + k * TAU / 3
      skin(g, limb([[s * 0.2, 0.46 - k * 0.04, z - 0.04], [s * 0.5, 0.42, z * 1.4 + 0.04], [s * 0.58, 0, z * 1.7 + 0.08]], [0.065, 0.065, 0.02]), 'tomSam', {
        sides: 4, line: 0.5, anim: (x, y) => { const w = clamp((Math.abs(x) - 0.18) * 3); return [0, 0.06 * w, 0.15 * w * (1 - y * 0.6), ph] },
      })
    }
  }

  // right arm and couched spear, left arm and shell shield
  const jab: Anim = (_x, y) => [0, 0.04, 0.05 * y + 0.04, 0.6]
  skin(g, limb([[-0.26, 0.86, 0.16], [-0.5, 0.72, 0.26], [-0.44, 0.86, 0.46]], [0.07, 0.065, 0.075]), 'tomSam', { sides: 5, line: 0.7, anim: nod })
  skin(g, limb([[-0.5, 0.3, -0.42], [-0.4, 1.42, 1.02]], [0.055, 0.05]), 'dongRi', { sides: 4, line: 0.8, anim: jab })
  spike(g, [-0.402, 1.4, 0.99], [-0.37, 1.72, 1.4], 0.1, 'bot', { anim: jab })
  skin(g, limb([[0.26, 0.86, 0.16], [0.48, 0.76, 0.32]], [0.07, 0.065]), 'tomSam', { sides: 5, line: 0.7, anim: nod })
  g.at([0.48, 0.74, 0.44], q => {
    const n = 8, rim: V3[] = [], hub: V3[] = []
    for (let i = 0; i <= n; i++) {
      const a = -0.3 + (i / n) * (Math.PI + 0.6), r = i % 2 ? 0.34 : 0.41
      rim.push([Math.cos(a) * r, Math.sin(a) * r, i % 2 ? 0 : 0.07]); hub.push([0, -0.18, 0.14])
    }
    sheet(q, [hub, rim], 'bot', { flat: true, line: 0.6, anim: () => nod(0, 0.8, 0) })
  }, [-0.55, 0.5, 0])

  return { geo: g.build(), height: 1.7, pace: 17, draft: 0.62 }
}
