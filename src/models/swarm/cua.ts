/**
 * Cua đá: a stone crab whose shell is a temple guardian's scowl. It goes shoulder first: the body is turned
 * 45 degrees so that the huge right claw leads straight along +z.
 *
 * The scowl is cut to work both ways up. Turn it round and the gaping mouth becomes a black brow with
 * spikes, the brows become a frown, and the eyes still glare. Whichever way it scuttles, it is cross with you.
 */
import { Geo } from '../../render/geo.ts'
import { TAU, clamp } from '../../core/math.ts'
import type { SwarmModel, V3 } from '../types.ts'
import { arc, bead, limb, sheet, skin, spike, type Anim } from './shape.ts'

const Q = Math.SQRT1_2
/** Height of the shell above a point of the crab's own frame (x across, z toward its eyes). */
const shell = (x: number, z: number) => 0.52 + 0.42 * Math.sqrt(Math.max(0.03, 1 - (x / 0.99) ** 2 - (z / 0.8) ** 2))
const on = (x: number, z: number, up = 0): V3 => [x, shell(x, z) + up, z]
/** The body rocks along the line of travel. */
const rock: Anim = (x, _y, z) => [0, 0.06 * (z - x) * Q, 0, 0]

export function cua(): SwarmModel {
  const g = new Geo()
  g.at([0, 0, 0], () => {
    skin(g, [
      [0, 0.46, -0.74, 0.3, 0.1], [0, 0.51, -0.52, 0.7, 0.28], [0, 0.52, -0.14, 0.94, 0.41], [0, 0.52, 0.2, 0.96, 0.4], [0, 0.5, 0.52, 0.72, 0.27], [0, 0.46, 0.72, 0.42, 0.1],
    ], 'cuaVo', { side: [1, 0, 0], sides: 12, cap: [0.02, 0.02], anim: rock })

    // mouth: a black crescent, turned down hard at the corners, with a row of eggshell teeth
    const lip = (k: number): V3[] => Array.from({ length: 7 }, (_, i) => { const x = (i / 6 - 0.5) * 1.2; return on(x, -0.2 - x * x * 0.55 - k * 0.27 * (1 - (x / 0.62) ** 4), 0.02) })
    sheet(g, [lip(0), lip(1)], 'muc', { line: 0, anim: rock })
    for (const x of [-0.32, -0.11, 0.11, 0.32]) spike(g, on(x, -0.19 - x * x * 0.55, 0), on(x, -0.4 - x * x * 0.55, 0.05), 0.095, 'bot', { sides: 3, line: 0.3, anim: rock })

    for (const s of [-1, 1]) {
      // eye: a coal in a white ball
      const e = on(s * 0.38, 0.08)
      g.sphere(0.2, 8, 4, 'bot', { p: [e[0], e[1] - 0.04, e[2]], s: [1, 0.75, 1], line: 0.8, anim: rock })
      g.sphere(0.125, 7, 4, 'mat', { p: [e[0] - s * 0.035, e[1] + 0.055, e[2] - 0.03], s: [1, 0.7, 1], line: 0.5, anim: rock })
      // brow: one heavy stroke from the nose up to the temple
      skin(g, limb([on(s * 0.03, -0.06, 0.04), on(s * 0.24, 0.2, 0.08), on(s * 0.5, 0.36, 0.08), on(s * 0.74, 0.6, 0.12)], [0.09, 0.14, 0.13, 0.03], 0.8), 'cuaSam', { sides: 5, cap: [0.04, undefined], anim: rock })
      // tusk
      skin(g, limb([on(s * 0.5, -0.4, 0.02), on(s * 0.6, -0.5, 0.14), [s * 0.57, 1.0, -0.4]], [0.085, 0.07, 0.008]), 'bot', { sides: 4, line: 0.7, anim: rock })
      // thorns round the front of the shell
      for (const [x, z] of [[0.24, 0.72], [0.62, 0.54], [0.88, 0.24]]) spike(g, [s * x * 0.94, 0.55, z * 0.94], [s * x * 1.26, 0.68, z * 1.3], 0.12, 'cuaVo', { anim: rock })

      for (let k = 0; k < 3; k++) {
        const ph = (s > 0 ? Math.PI : 0) + k * TAU / 3, a = [-0.95, -0.42, 0.08][k], cx = Math.cos(a), cz = Math.sin(a)
        skin(g, limb([[s * 0.72 * cx, 0.46, 0.75 * cz], [s * 1.12 * cx, 0.72, 1.1 * cz], [s * 1.34 * cx, 0.02, 1.3 * cz]], [0.13, 0.125, 0.02]), 'cuaSam', {
          sides: 5, line: 0.8, anim: (x, y, z) => { const w = clamp((Math.hypot(x, z) - 0.72) * 2.4); return [-Q * 0.2 * w, 0.08 * w * (1 - y * 0.5), Q * 0.2 * w, ph] },
        })
      }
    }
    // the small left claw, kept low
    const poke: Anim = () => [0, 0.05, 0.05, 2]
    skin(g, limb([[0.5, 0.42, 0.5], [0.82, 0.48, 0.66], [0.74, 0.5, 0.86]], [0.1, 0.1, 0.13]), 'cuaSam', { sides: 5, anim: poke })
    for (const s of [-1, 1]) skin(g, limb([[0.72, 0.5, 0.84], [0.7 + s * 0.19, 0.51, 1.0], [0.64 + s * 0.05, 0.5, 1.24]], [0.13, 0.11, 0.015]), 'cuaVo', { sides: 5, anim: poke })
  }, [0, Math.PI / 4, 0])

  // the right claw, carried like a door knocker
  const pump: Anim = (_x, _y, z) => [0.03, 0.08 + 0.06 * z, 0.05, 0.9]
  skin(g, limb([[-0.1, 0.5, 0.66], [-0.3, 0.6, 0.86], [-0.06, 0.76, 0.96]], [0.16, 0.17, 0.16]), 'cuaSam', { sides: 5, anim: pump })
  g.at([-0.02, 0.74, 0.88], () => {
    skin(g, [[0, 0, 0, 0.14, 0.12], [0, 0.03, 0.13, 0.34, 0.24], [0, 0.04, 0.34, 0.44, 0.3], [0, 0.03, 0.52, 0.36, 0.25]], 'cuaVo', { side: [1, 0, 0], sides: 8, cap: [0, 0.04], anim: pump })
    for (const x of [-0.2, 0, 0.2]) g.add(bead(1), 'bot', { p: [x, 0.33 - Math.abs(x) * 0.28, 0.32], s: [0.085, 0.07, 0.085], flat: false, line: 0.7, anim: pump })
    for (const s of [-1, 1]) {
      skin(g, limb(arc([s * 0.2, 0.03, 0.46], [s * 0.54, 0.05, 0.8], [s * 0.05, 0.02, 1.08], 4), [0.19, 0.17, 0.13, 0.09, 0.015]), 'cuaSam', { sides: 5, anim: pump })
      spike(g, [s * 0.3, 0.05, 0.72], [s * 0.06, 0.06, 0.76], 0.08, 'bot', { line: 0.6, anim: pump })
    }
  }, [-0.95, 0.08, 0])

  return { geo: g.build(), height: 1.35, pace: 11, draft: 0.6 }
}
