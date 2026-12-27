/** What the villagers work with. Held at the origin, the handle along +y, the edge toward +z. */
import type { BufferGeometry } from 'three'
import { Geo } from '../../render/geo.ts'

export type ToolName = 'riu' | 'cuoc' | 'liem' | 'bua'
export function toolModel(k: ToolName): BufferGeometry {
  const g = new Geo(), l = k === 'liem' ? 0.34 : 0.86
  g.cyl(0.032, 0.042, l + 0.16, 6, 'go', { p: [0, -0.16, 0], flat: false, line: 0.5 })
  if (k === 'riu') {
    g.plate([[-0.05, -0.1], [0.12, -0.12], [0.3, -0.2], [0.33, 0], [0.3, 0.16], [0.12, 0.1], [-0.05, 0.09]], 0.075, 'sat', { p: [0, l - 0.1, 0], r: [0, -Math.PI / 2, 0], line: 0.6 })
    g.torus(0.05, 0.02, 7, 4, 'rom', { p: [0, l - 0.24, 0], r: [Math.PI / 2, 0, 0], line: 0.4 })
  } else if (k === 'cuoc') {
    // a pick: a curved bar, pointed at both ends
    g.tube([[0, l - 0.2, 0.42], [0, l - 0.06, 0.24], [0, l - 0.02, 0], [0, l - 0.07, -0.22], [0, l - 0.17, -0.36]], t => 0.012 + 0.045 * Math.sin(Math.PI * t) ** 0.6, 'sat', { seg: 10, rad: 5, line: 0.6 })
  } else if (k === 'liem') {
    g.tube([[0, l, 0], [0, l + 0.16, 0.1], [0, l + 0.24, 0.3], [0, l + 0.14, 0.48], [0, l - 0.02, 0.54]], t => 0.036 * (1 - t) + 0.006, 'thep', { seg: 12, rad: 4, line: 0.6 })
  } else {
    g.box(0.17, 0.18, 0.36, 'lim', { p: [0, l - 0.06, 0.03], line: 0.7 })
    for (const z of [-0.12, 0.17]) g.box(0.185, 0.195, 0.05, 'sat', { p: [0, l - 0.06, z], line: 0.4 })
  }
  return g.build()
}
