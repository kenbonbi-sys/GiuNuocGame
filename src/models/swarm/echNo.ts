/**
 * Ễnh ương: a sulk blown up like a drum. There is no head to speak of, only a striped ball with eyes on top, a
 * mouth turned down, and four small feet that just reach the ground. The skin splits along the stripes and
 * shows a cold fire each time it swells.
 */
import { Geo } from '../../render/geo.ts'
import { TAU } from '../../core/math.ts'
import type { SwarmModel, V3 } from '../types.ts'
import { limb, sheet, skin, spike, type Anim, type Ring } from './shape.ts'

const CY = 0.86, R = 0.78, SIDES = 14
/** Point on the ball: t runs from tail (-1) to nose (1), a round from the top. */
const ball = (t: number, a: number, up = 0): V3 => {
  const r = Math.sqrt(1 - t * t) * (R + up)
  return [Math.sin(a) * r * 1.05, CY + 0.03 * t + Math.cos(a) * r, t * (R + up) * 0.98 - 0.05]
}
/** One pulse for everything: it lands wide and rises slim. */
const swell: Anim = (x, y, z) => [-0.11 * x, 0.12 - 0.11 * (y - CY), -0.11 * z, 0]

export function echNo(): SwarmModel {
  const g = new Geo()
  const rings: Ring[] = [-0.97, -0.8, -0.48, -0.1, 0.3, 0.66, 0.92].map(t => {
    const c = ball(t, 0), r = Math.sqrt(1 - t * t) * R
    return [0, CY + 0.03 * t, c[2], r * 1.05, r]
  })
  // dark jade on eggshell: from above a pale melon, unlike anything else in the crowd
  const stripe = ['cuaSam', 'echBung', 'cuaSam', 'echBung', 'cuaSam', 'echBung', 'echBung', 'echBung'] as const
  skin(g, rings, 'echBung', { side: [1, 0, 0], sides: SIDES, cap: [0.02, 0.05], paint: (i, j) => (i > 4 && Math.min(j, SIDES - j) < 4 ? 'ech' : stripe[Math.min(j, SIDES - j)]), anim: swell })

  // splits along the edges of the stripes: the lips are drawn apart by the swelling
  for (const side of [-1, 1]) for (const [k, from, to] of [[0.5, -0.86, 0.5], [2.5, -0.7, 0.4]]) {
    const a = side * (k / SIDES) * TAU
    const rows = Array.from({ length: 6 }, (_, i): V3[] => {
      const t = from + (i / 5) * (to - from), w = 0.045 * Math.sin((i / 5) * Math.PI)
      return [ball(t, a - w, 0.02), ball(t, a + w, 0.02)]
    })
    sheet(g, rows, 'matXanh', { line: 0.7, anim: (x, y, z) => {
      const b = swell(x, y, z), pull = -0.5 * (Math.atan2(x / 1.05, y - CY - 0.03 * z) - a)
      return [b[0] + Math.cos(a) * pull, b[1] - Math.sin(a) * pull, b[2], 0]
    } })
  }

  // the sulk
  const face = (x: number, y: number): V3 => [x, y, (R + 0.02) * 0.98 * Math.sqrt(Math.max(0, 1 - ((x / 1.05) ** 2 + (y - CY) ** 2) / (R + 0.02) ** 2)) - 0.05]
  const mouth = (k: number) => Array.from({ length: 9 }, (_, i) => { const u = i / 4 - 1; return face(u * 0.6, 1.02 - 0.34 * u * u - k * (0.1 - 0.075 * u * u)) })
  sheet(g, [mouth(0), mouth(1)], 'muc', { line: 0, anim: swell })
  // lower lip pushed out
  skin(g, limb([-0.42, -0.2, 0, 0.2, 0.42].map((x): V3 => { const p = face(x, 0.9 - 0.7 * x * x); return [p[0], p[1], p[2] + 0.01] }), [0.02, 0.06, 0.07, 0.06, 0.02]), 'echBung', { sides: 4, line: 0.7, anim: swell })

  for (const s of [-1, 1]) {
    // eyes under heavy lids, high enough to look over the ball from behind
    const at: V3 = [s * 0.34, 1.5, 0.4], ride: Anim = () => swell(...at)
    g.sphere(0.2, 8, 6, 'mat', { p: at, anim: ride })
    spike(g, [s * 0.37, 1.4, 0.57], [s * 0.39, 1.62, 0.6], 0.05, 'muc', { sides: 3, line: 0, anim: ride })
    skin(g, [[at[0], 1.53, 0.17, 0.13, 0.1], [at[0], 1.55, 0.3, 0.225, 0.17], [at[0], 1.56, 0.5, 0.215, 0.14]], 'ech', { side: [1, s * 0.25, 0], sides: 8, cap: [0.03, undefined], paint: (_i, j) => (j > 2 && j < 6 ? null : 'ech'), anim: ride })

    // stubs of legs
    const kick: Anim = (_x, y) => [0, 0.05 + 0.07 * Math.min(1, y), 0, 0]
    skin(g, limb([[s * 0.55, 0.46, -0.38], [s * 0.98, 0.42, -0.14], [s * 0.84, 0.08, -0.36]], [0.18, 0.17, 0.08]), 'ech', { sides: 6, anim: kick })
    foot(g, [s * 0.86, 0.1, -0.36], s * 0.55, 0.5, kick)
    skin(g, limb([[s * 0.42, 0.42, 0.44], [s * 0.66, 0.32, 0.56], [s * 0.58, 0.07, 0.7]], [0.13, 0.11, 0.07]), 'ech', { sides: 5, anim: kick })
    foot(g, [s * 0.58, 0.09, 0.66], s * 0.35, 0.36, kick)
  }
  return { geo: g.build(), height: 1.75, pace: 12, draft: 0.55 }
}

/** Three-toed web, flat on the ground. */
function foot(g: Geo, p: V3, yaw: number, len: number, anim: Anim) {
  const rim = Array.from({ length: 7 }, (_, i): V3 => {
    const a = yaw + (i / 6 - 0.5) * 2, r = i % 2 ? len * 0.6 : len
    return [p[0] + Math.sin(a) * r, 0.03, p[2] + Math.cos(a) * r]
  })
  sheet(g, [rim.map(() => p), rim], 'echBung', { line: 0.7, anim })
}
