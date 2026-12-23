/**
 * Ảo ảnh: what Hồ Tinh leaves behind when she divides. A fox drawn in a few strokes, three tails, and a blank
 * papier-mâché mask where a face should be.
 */
import { Geo } from '../../render/geo.ts'
import { clamp } from '../../core/math.ts'
import type { SwarmModel, V3 } from '../types.ts'
import { arc, limb, sheet, skin, spike, type Anim } from './shape.ts'

/** Gallop: shoulders rise while the rump drops. */
const lope: Anim = (_x, _y, z) => [0, 0.11, 0.05, z * 1.5]
const HEAD: V3 = [0, 1.56, 0.78]

export function aoAnh(): SwarmModel {
  const g = new Geo()
  skin(g, [
    [0, 0.94, -0.74, 0.13, 0.14], [0, 0.98, -0.54, 0.24, 0.25], [0, 1.0, -0.2, 0.18, 0.18], [0, 1.02, 0.14, 0.21, 0.23], [0, 1.1, 0.4, 0.21, 0.26], [0, 1.32, 0.6, 0.15, 0.18], [0, 1.52, 0.68, 0.14, 0.13],
  ], 'caoLong', { side: [1, 0, 0], sides: 8, cap: [0.05, undefined], anim: lope })

  // skull and ears of a fox, the face of nobody
  const nod: Anim = () => lope(0, 0, HEAD[2])
  g.at(HEAD, () => {
    skin(g, [[0, 0.02, -0.18, 0.16, 0.15], [0, 0.06, 0.0, 0.26, 0.23], [0, 0.02, 0.16, 0.24, 0.22]], 'caoLong', { side: [1, 0, 0], sides: 8, cap: [0.04, undefined], anim: nod })
    // mask: a shallow bowl, long chin, held a little away from the head
    const rim = (r: number, z: number) => Array.from({ length: 10 }, (_, i): V3 => { const a = (i / 10) * Math.PI * 2; return [Math.sin(a) * r * 0.29, Math.cos(a) * r * 0.34 - 0.02 - (Math.cos(a) < -0.5 ? r * 0.06 : 0), z] })
    sheet(g, [rim(1, 0.16), rim(0.86, 0.27), rim(0.45, 0.33), rim(0.01, 0.345)], 'bot', { closed: true, anim: nod })
    for (const s of [-1, 1]) {
      // two plain holes, with something still burning a long way in
      g.sphere(0.072, 8, 4, 'muc', { p: [s * 0.115, 0.045, 0.31], r: [0, s * 0.3, 0], s: [1.15, 1, 0.45], line: 0, anim: nod })
      g.sphere(0.026, 5, 3, 'mat', { p: [s * 0.115, 0.045, 0.342], line: 0, anim: nod })
      spike(g, [s * 0.16, 0.2, 0.0], [s * 0.24, 0.55, -0.08], 0.125, 'caoLong', { anim: nod })
      g.tris([s * 0.1, 0.24, 0.115, s * 0.22, 0.2, 0.085, s * 0.232, 0.47, -0.01], 'caoSam', { line: 0.5, anim: nod })
    }
  }, [0.12, 0, 0])

  for (const s of [-1, 1]) {
    // long legs in a flying gallop, fore and hind pairs half a beat apart
    for (const [z, y, r, ph] of [[0.36, 1.0, 0.12, 0.6], [-0.56, 0.92, 0.15, 0.6 + Math.PI]] as const) {
      const f = z > 0
      skin(g, limb([[s * 0.13, y, z], [s * 0.18, 0.52, z + (f ? 0.08 : 0.17)], [s * 0.18, 0.2, z - (f ? 0.04 : 0.14)], [s * 0.18, 0.03, z + (f ? 0.14 : 0.02)]], [r, 0.09, 0.065, 0.06]), 'caoLong', {
        sides: 5, line: 0.8, cap: [undefined, 0.04], paint: i => (i === 2 ? 'caoSam' : 'caoLong'),
        anim: (_x, yy) => { const w = clamp((y - yy) / y); return [0, 0.11, 0.05 + 0.4 * w, ph + s * 0.35] },
      })
    }
  }
  // three tails streaming out like brush strokes
  for (const k of [-1, 0, 1]) {
    const up = k ? 0 : 0.42
    const path = arc([k * 0.05, 0.98, -0.72], [k * 0.5, 0.95 + up, -1.2], [k * 0.72, 1.3 + up, -1.95], 5)
    skin(g, limb(path, [0.06, 0.15, 0.2, 0.2, 0.13, 0.012]), 'caoLong', {
      sides: 6, paint: i => (i > 2 ? 'caoSam' : 'caoLong'), anim: (_x, _y, z) => { const t = clamp((-0.6 - z) / 1.3); return [0.17 * t, 0.11 + 0.08 * t, 0.04, -1.1 - t * 2.4 + k * 0.8] },
    })
  }
  return { geo: g.build(), height: 2.0, pace: 11, draft: 0.8 }
}
