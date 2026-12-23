/**
 * Thuồng luồng: the river serpent people tattooed themselves against. Crocodile jaw on a snake as thick as a
 * house post. The back rises in water-puppet humps, and one strong wave runs from the neck to the tail.
 */
import { Geo } from '../../render/geo.ts'
import { clamp, lerp, smooth } from '../../core/math.ts'
import type { SwarmModel, V3 } from '../types.ts'
import { arc, blade, limb, sheet, skin, type Anim, type Ring } from './shape.ts'

const TAIL = -3.7, NECK = 2.35
const WAVE = (Math.PI * 2) / 4.3

/** Centre height and radius of the body at z. */
const thick = (z: number) => {
  const t = clamp((z - TAIL) / (NECK - TAIL))
  return lerp(0.05, 0.56, smooth(0, 0.55, t)) * lerp(1, 0.72, smooth(0.72, 1, t))
}
const height = (z: number) => {
  const r = thick(z), hump = 0.5 - 0.5 * Math.cos((z + 0.55) * (Math.PI * 2) / 2.35)
  const rise = smooth(1.15, NECK + 0.3, z)
  return r * 0.95 + lerp(0.62 * hump * smooth(TAIL - 0.3, -2.2, z), 0, smooth(0.9, 1.4, z)) + rise * 0.95 + 0.25 * smooth(-3.0, TAIL, z)
}
const wave: Anim = (_x, _y, z) => {
  const q = Math.min(z, NECK + 0.1), k = clamp((NECK - q) / (NECK - TAIL))
  return [lerp(0.2, 0.72, Math.sqrt(k)), 0, 0, q * WAVE]
}

export function thuongLuong(): SwarmModel {
  const g = new Geo()
  const N = 28, rings: Ring[] = Array.from({ length: N + 1 }, (_, i) => {
    const z = lerp(TAIL, NECK, i / N), r = thick(z)
    return [0, height(z), z, r, r * 0.98]
  })
  skin(g, rings, 'vay', { side: [1, 0, 0], sides: 10, cap: [0.1, undefined], paint: (_i, j) => (j > 3 && j < 7 ? 'bot' : 'vay'), anim: wave })

  // crest: flame-cut fins, biggest over the shoulders
  for (let i = 0; i < 15; i++) {
    const z = lerp(TAIL + 0.35, NECK - 0.1, i / 14), y = height(z) + thick(z) * 0.93, s = 0.24 + 0.34 * Math.sin((i / 14) * Math.PI) ** 0.7
    g.tris([0, y - 0.04, z + s * 0.62, 0, y - 0.06, z - s * 0.42, 0, y + s * 1.15, z - s * 0.75, 0, y - 0.04, z + s * 0.62, 0, y + s * 1.15, z - s * 0.75, 0, y + s * 0.72, z + s * 0.1], 'tomVo', { anim: wave })
  }
  // ringed spots down both flanks
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const z = lerp(TAIL + 1.0, NECK - 0.35, i / 7), a = 0.72, r = thick(z)
    const n: V3 = [Math.sin(a) * s, Math.cos(a), 0], c: V3 = [n[0] * r * 0.985, height(z) + n[1] * r * 0.985, z]
    g.cyl(0.1 + r * 0.1, 0.13 + r * 0.16, 0.05, 8, 'vaySam', { p: c, r: [0, 0, -a * s], line: 0.8, anim: wave })
  }

  // head
  const hy = height(NECK), H: Anim = () => wave(0, 0, NECK + 0.1)
  g.at([0, hy, NECK], () => {
    skin(g, [[0, 0, -0.1, 0.42, 0.42], [0, 0.1, 0.25, 0.52, 0.42], [0, 0.12, 0.6, 0.46, 0.33], [0, 0.06, 1.0, 0.34, 0.2], [0, 0.08, 1.32, 0.3, 0.19], [0, 0.04, 1.5, 0.2, 0.12]], 'vay', { side: [1, 0, 0], sides: 10, cap: [undefined, 0.05], anim: H })
    skin(g, [[0, -0.24, 0.1, 0.4, 0.2], [0, -0.36, 0.5, 0.42, 0.17], [0, -0.44, 0.95, 0.33, 0.13], [0, -0.44, 1.3, 0.24, 0.11]], 'bot', { side: [1, 0, 0], sides: 8, cap: [undefined, 0.08], anim: H })
    sheet(g, [[[-0.34, -0.13, 0.4], [0.34, -0.13, 0.4]], [[-0.26, -0.2, 1.2], [0.26, -0.2, 1.2]]], 'son', { anim: H, line: 0.5 })
    for (const s of [-1, 1]) {
      g.sphere(0.15, 8, 6, 'mat', { p: [s * 0.36, 0.36, 0.52], anim: H })
      skin(g, limb(arc([s * 0.42, 0.42, 0.78], [s * 0.4, 0.62, 0.45], [s * 0.5, 0.6, -0.05], 3), [0.07, 0.1, 0.09, 0.02]), 'vaySam', { sides: 5, anim: H })
      for (const [x, z, h] of [[0.3, 0.98, 0.2], [0.27, 1.3, 0.26]]) g.cone(0.06, h, 4, 'bot', { p: [s * x, -0.02, z], r: [Math.PI, 0, 0], anim: H, line: 0.7 })
      // whiskers
      skin(g, limb(arc([s * 0.26, 0.1, 1.36], [s * 0.95, 0.5, 1.5], [s * 1.15, 0.2, 0.2], 6), [0.05, 0.045, 0.04, 0.034, 0.028, 0.02, 0.01]), 'tomVo', {
        sides: 3, line: 0.6, anim: (x, _y, z) => { const a = H(0, 0, 0), t = Math.max(0, Math.abs(x) - 0.3); return [a[0], 0.12 * t, 0.1 * t, a[3] - z] },
      })
      // mane
      for (const [y, len, w] of [[0.3, 0.95, 0.13], [0.02, 0.8, 0.12]]) blade(g, arc([s * 0.36, y, 0.12], [s * 0.72, y + 0.25, -0.2], [s * 0.78, y + 0.1, -len], 3), [0.06, w, w * 0.8, 0.01], [0, 1, 0.3], 'tomVo', { fold: 0.3, anim: H })
    }
  })
  // small forelegs
  for (const s of [-1, 1]) {
    const z = 1.35, a = wave(0, 0, z), paddle: Anim = (x, y) => { const k = clamp((Math.abs(x) - 0.4) * 2); return [a[0], 0.08 * k * (1 - y), 0, a[3]] }
    skin(g, limb([[s * 0.4, 0.5, z], [s * 0.85, 0.52, z - 0.1], [s * 0.95, 0.1, z + 0.2]], [0.16, 0.12, 0.08]), 'vay', { sides: 6, anim: paddle })
    for (const t of [-1, 0, 1]) g.cone(0.055, 0.3, 4, 'bot', { p: [s * 0.95 + t * 0.09, 0.09, z + 0.2], r: [1.5, 0, 0], anim: paddle, line: 0.7 })
  }
  return { geo: g.build(), height: 2.3, pace: 3.4, draft: 1.1 }
}
