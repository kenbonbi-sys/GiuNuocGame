/**
 * The beasts of the country, carved of the same wood as the horses of the Nguyên and seen from as high: each is known by its
 * outline and one mark. The wolf is a lean grey arrow with a dark saddle and a brush of a tail; the boar a hump that charges,
 * bristles along its back, white tusks; the tiger long, orange, barred with black; the crocodile a log with teeth.
 * They look to +z. Near, far and fallen come from the same rings.
 */
import type { Geo } from '../../render/geo.ts'
import type { PalName } from '../../render/palette.ts'
import { limb, sheet, skin, type Anim, type Paint, type Ring } from '../../models/swarm/shape.ts'
import { bead } from '../../models/world/kit.ts'
import { spot } from '../../models/world/people.ts'
import type { BeastKind } from '../core/types.ts'
import type { V3 } from './types.ts'

const line = 0.3, PI = Math.PI
const tris = (g: Geo, t: number[], c: PalName, anim?: Anim) => g.tris(t, c, { line, anim })

/** Fore and hind feet cross under the belly; the back bends and tips after them. `h`: height of the hip, `a`: how far a foot goes, `bend`: how much the back works */
const run = (h: number, a: number, bend: number) => ({
  leg: (z: number, s: number): Anim => (_x, y) => { const k = Math.max(0, (h - y) / h); return [0, a * 0.3 * k, a * k * (z > 0 ? 1 : -1), s * 0.45] },
  body: ((_x, _y, z) => [0, bend * (0.35 + 0.65 * Math.abs(z)) * Math.sign(z || 1), 0.02, -0.7]) as Anim,
  head: ((_x, y, z) => [0, bend * z, 0.05 * y, -0.9]) as Anim,
  tail: ((_x, _y, z) => { const k = Math.max(0, -z - 0.7); return [0.16 * k, 0.12 * k, 0, 1.1 - z] }) as Anim,
})
type Gait = ReturnType<typeof run>
const calm: Gait = { leg: () => () => [0, 0, 0, 0], body: () => [0, 0, 0, 0], head: () => [0, 0, 0, 0], tail: () => [0, 0, 0, 0] }

interface Beast {
  h: number; a: number; bend: number
  coat: PalName; under: PalName; leg: PalName; paw: PalName
  /** from the rump to the chest, along z; then from the neck to the nose; the tail from its root */
  trunk: Ring[]; head: Ring[]; tail: V3[]; tailR: number[]
  skin: Paint; face: Paint; /** the coat of the light one: four sides, the back first */ plain: Paint; brush: (i: number) => PalName
  /** where the feet stand: x, z of the fore pair, of the hind pair; how thick a leg is at its top */
  fore: [number, number]; hind: [number, number]; thick: number
  more(g: Geo, m: Gait, far: boolean): void
}

const legs = (g: Geo, b: Beast, m: Gait, far: boolean) => {
  for (const s of [1, -1]) for (const [x, z, back] of [[...b.fore, 0], [...b.hind, 1]]) {
    const leg = m.leg(z, s), t = b.thick * (back ? 1.15 : 1), k = back ? -0.1 : 0.04
    if (far) { skin(g, [[s * x, b.h, z, t], [s * x, 0, z, 0.03]], b.leg, { sides: 3, line, anim: leg }); continue }
    skin(g, limb([[s * x, b.h * 1.02, z], [s * x * 1.05, b.h * 0.5, z + k * 0.6], [s * x, b.h * 0.14, z + k], [s * x, 0, z + k + 0.07]], [t, t * 0.62, t * 0.42, t * 0.55]), b.leg, { sides: 5, line, anim: leg, paint: i => (i === 2 ? b.paw : i ? b.leg : b.coat) })
  }
}
const near = (b: Beast, m = run(b.h, b.a, b.bend)) => (g: Geo) => {
  skin(g, b.trunk, b.coat, { side: [1, 0, 0], sides: 8, line, cap: [0.05, 0.02], anim: m.body, paint: b.skin })
  skin(g, b.head, b.coat, { side: [1, 0, 0], sides: 7, line, cap: [undefined, 0.03], anim: m.head, paint: b.face })
  skin(g, limb(b.tail, b.tailR), b.coat, { sides: 5, line, anim: m.tail, paint: i => b.brush(i) })
  legs(g, b, m, false); b.more(g, m, false)
}
const far = (b: Beast) => (g: Geo) => {
  const m = run(b.h, b.a, b.bend), T = b.trunk, H = b.head, n = T.length
  // stripes need all the rings, a plain coat does with three
  skin(g, n > 6 ? T : [T[0], T[n >> 1], T[n - 1]], b.coat, { side: [1, 0, 0], sides: 4, line, cap: [0.04, 0.02], anim: m.body, paint: b.plain })
  skin(g, [H[0], H[2], H[H.length - 1]], b.coat, { side: [1, 0, 0], sides: 4, line, cap: [undefined, 0.02], anim: m.head, paint: (i, j) => (i && j === 2 ? b.under : j === 0 ? b.plain(0, 0, 0) : b.coat) })
  const a = b.tail[0], z = b.tail[b.tail.length - 1], w = Math.max(...b.tailR)
  tris(g, [a[0] - w, a[1], a[2], a[0] + w, a[1], a[2], z[0], z[1], z[2]], b.brush(1), m.tail)
  legs(g, b, m, true); b.more(g, m, true)
}
/** over on its side, legs out, the head laid down */
const fallen = (b: Beast) => (g: Geo) => {
  const w = Math.max(...b.trunk.map(r => r[3])), m: Gait = calm
  g.at([0, w * 0.92, 0], q => q.at([0, -b.h * 1.05, 0], r => near(b, m)(r)), [0, 0, PI / 2 - 0.08])
}

// ------------------------------------------------------------------ wolf

const wolf: Beast = {
  h: 0.68, a: 0.42, bend: 0.1, coat: 'longXam', under: 'longTrang', leg: 'longXam', paw: 'longSam', thick: 0.11, fore: [0.14, 0.42], hind: [0.14, -0.52],
  trunk: [[0, 0.78, -0.72, 0.13, 0.15], [0, 0.78, -0.5, 0.19, 0.21], [0, 0.76, -0.1, 0.18, 0.2], [0, 0.78, 0.25, 0.22, 0.26], [0, 0.86, 0.5, 0.2, 0.25]],
  head: [[0, 0.86, 0.4, 0.2, 0.26], [0, 1.02, 0.66, 0.17, 0.2], [0, 1.08, 0.84, 0.17, 0.165], [0, 1.02, 1.02, 0.1, 0.1], [0, 0.98, 1.2, 0.065, 0.065]],
  tail: [[0, 0.84, -0.72], [0, 0.72, -0.95], [0, 0.55, -1.16], [0, 0.42, -1.3]], tailR: [0.06, 0.12, 0.11, 0.01],
  // a dark saddle down the back, a pale belly
  skin: (i, j) => (j === 0 || ((j === 1 || j === 7) && i > 0) ? 'longSam' : j === 4 || (j === 3 && i > 1) || (j === 5 && i > 1) ? 'longTrang' : 'longXam'),
  face: (i, j) => (i === 0 ? (j < 1 || j > 6 ? 'longSam' : j === 3 || j === 4 ? 'longTrang' : 'longXam') : i === 3 ? 'toc' : j === 0 ? 'longSam' : j === 3 || j === 4 ? 'longTrang' : 'longXam'),
  plain: (_i, j) => (j === 0 ? 'longSam' : j === 2 ? 'longTrang' : 'longXam'), brush: i => (i > 1 ? 'toc' : 'longSam'),
  more(g, m, far) {
    for (const s of [1, -1]) {
      tris(g, [s * 0.03, 1.18, 0.8, s * 0.19, 1.12, 0.8, s * 0.14, 1.48, 0.72], 'longSam', m.head)
      if (!far) spot(g, [s * 0.125, 1.12, 0.93], 0.032, 'vang', s * 0.75, m.head)
    }
  },
}

// ------------------------------------------------------------------ boar

const boar: Beast = {
  h: 0.52, a: 0.26, bend: 0.07, coat: 'longNau', under: 'longSam', leg: 'longSam', paw: 'toc', thick: 0.12, fore: [0.19, 0.42], hind: [0.18, -0.5],
  trunk: [[0, 0.66, -0.78, 0.15, 0.19], [0, 0.68, -0.55, 0.27, 0.3], [0, 0.72, -0.1, 0.32, 0.36], [0, 0.82, 0.28, 0.33, 0.42], [0, 0.78, 0.56, 0.27, 0.34]],
  head: [[0, 0.76, 0.45, 0.27, 0.34], [0, 0.7, 0.78, 0.21, 0.25], [0, 0.6, 1.02, 0.13, 0.14], [0, 0.52, 1.24, 0.1, 0.095]],
  tail: [[0, 0.8, -0.8], [0.03, 0.72, -0.94], [0, 0.6, -0.98], [0.02, 0.5, -0.96]], tailR: [0.03, 0.025, 0.03, 0.04],
  skin: (i, j) => (j === 0 ? 'longSam' : j === 4 ? 'longSam' : i > 2 && (j === 1 || j === 7) ? 'longSam' : 'longNau'), face: (i, j) => (i === 2 ? 'dai' : j === 0 ? 'longSam' : 'longNau'),
  plain: (_i, j) => (j === 0 ? 'longSam' : 'longNau'), brush: i => (i === 2 ? 'toc' : 'longSam'),
  more(g, m, far) {
    // bristles stand along the hump
    const ridge = (z: number) => 0.98 + 0.3 * Math.exp(-(((z - 0.25) / 0.42) ** 2)), n = far ? 4 : 11, t: number[] = []
    for (let i = 0; i < n; i++) { const z = -0.45 + (i / n) * 1.15, d = 1.15 / n, y = ridge(z + d / 2); t.push(-0.05, y - 0.12, z, 0.05, y - 0.12, z + d, 0, y + 0.07, z - 0.05, 0.05, y - 0.12, z, -0.05, y - 0.12, z + d, 0, y + 0.07, z - 0.05) }
    tris(g, t, 'toc', m.body)
    for (const s of [1, -1]) {
      tris(g, [s * 0.1, 0.9, 0.72, s * 0.24, 0.84, 0.72, s * 0.24, 1.1, 0.6], 'longSam', m.head)
      // tusks curl up past the snout
      tris(g, [s * 0.09, 0.5, 1.1, s * 0.13, 0.5, 1.0, s * 0.21, 0.74, 1.12, s * 0.09, 0.5, 1.1, s * 0.21, 0.74, 1.12, s * 0.13, 0.56, 1.14], 'trang', m.head)
      if (!far) spot(g, [s * 0.17, 0.78, 0.9], 0.03, 'mat', s * 0.9, m.head)
    }
    if (!far) for (const s of [1, -1]) bead(g, [s * 0.04, 0.54, 1.265], 0.022, 'toc', { line, anim: m.head })
  },
}

// ------------------------------------------------------------------ tiger

const tiger: Beast = {
  h: 0.8, a: 0.5, bend: 0.13, coat: 'longCam', under: 'longTrang', leg: 'longCam', paw: 'longTrang', thick: 0.17, fore: [0.23, 0.62], hind: [0.22, -0.78],
  trunk: [[0, 0.98, -1.08, 0.16, 0.18], [0, 0.99, -0.92, 0.27, 0.29], [0, 0.97, -0.7, 0.3, 0.32], [0, 0.94, -0.45, 0.29, 0.31], [0, 0.93, -0.18, 0.29, 0.32], [0, 0.94, 0.1, 0.31, 0.34], [0, 0.98, 0.38, 0.33, 0.37], [0, 1.02, 0.64, 0.31, 0.36], [0, 1.06, 0.84, 0.24, 0.29]],
  head: [[0, 1.06, 0.7, 0.25, 0.3], [0, 1.2, 0.98, 0.26, 0.27], [0, 1.24, 1.16, 0.27, 0.25], [0, 1.15, 1.36, 0.16, 0.16], [0, 1.1, 1.5, 0.1, 0.1]],
  tail: [[0, 1.08, -1.06], [0.06, 0.86, -1.4], [0.02, 0.62, -1.7], [-0.08, 0.66, -2.0], [-0.1, 0.86, -2.2]], tailR: [0.07, 0.065, 0.06, 0.065, 0.03],
  // black teeth that bite into the orange from the back and from the belly, never a whole ring
  skin: (i, j, half) => (j === 4 || (j === 3 && half) ? (i % 3 === 1 ? 'longCam' : 'longTrang') : i % 2 && half === (j & 1) && i > 0 ? 'longSam' : 'longCam'),
  plain: (i, j, half) => (j === 2 ? 'longTrang' : i % 2 && half === (j & 1) ? 'longSam' : 'longCam'),
  face: (i, j) => (i === 3 ? 'sen' : i === 2 ? (j === 0 || j === 1 || j === 6 ? 'longCam' : 'longTrang') : j === 3 || j === 4 ? 'longTrang' : i === 1 && (j === 1 || j === 6) ? 'longSam' : 'longCam'), brush: i => (i % 2 ? 'longSam' : 'longCam'),
  more(g, m, far) {
    for (const s of [1, -1]) {
      if (far) { tris(g, [s * 0.12, 1.42, 1.0, s * 0.26, 1.36, 1.0, s * 0.2, 1.56, 0.98], 'longSam', m.head); continue }
      bead(g, [s * 0.2, 1.46, 1.02], 0.085, 'longSam', { line, anim: m.head, s: [1, 1, 0.5] }); bead(g, [s * 0.2, 1.45, 1.06], 0.05, 'longTrang', { line, anim: m.head, s: [1, 1, 0.5] })
      spot(g, [s * 0.15, 1.3, 1.35], 0.042, 'vang', s * 0.6, m.head)
      // cheeks, and rings round the legs
      tris(g, [s * 0.24, 1.3, 1.1, s * 0.25, 1.04, 1.12, s * 0.37, 1.14, 1.0], 'longTrang', m.head)
      for (const [x, z] of [tiger.fore, tiger.hind]) for (const y of [0.62, 0.4]) { const q = tiger.thick * (y > 0.5 ? 0.92 : 0.7), a = m.leg(z, s); tris(g, [s * x + s * q, y + 0.05, z - 0.1, s * x + s * q, y - 0.04, z - 0.08, s * x + s * (q + 0.02), y, z + 0.12], 'longSam', a) }
    }
    // the mark of a king on its brow
    if (!far) for (const [y, w] of [[1.47, 0.09], [1.43, 0.12], [1.39, 0.07]]) tris(g, [-w, y, 1.235 + (1.47 - y) * 0.9, w, y, 1.235 + (1.47 - y) * 0.9, 0, y + 0.028, 1.225 + (1.47 - y) * 0.9], 'longSam', m.head)
  },
}

// ------------------------------------------------------------------ crocodile

/** It goes low, its whole length winding from side to side. */
const wind: Anim = (_x, _y, z) => [0.13 * (0.25 + Math.abs(z - 0.6) * 0.5), 0, 0, z * 1.5]
const CROC: Ring[] = [[0, 0.16, -2.1, 0.02, 0.05], [0, 0.2, -1.6, 0.09, 0.14], [0, 0.26, -1.05, 0.19, 0.2], [0, 0.32, -0.55, 0.36, 0.25], [0, 0.34, 0, 0.42, 0.28], [0, 0.34, 0.5, 0.36, 0.26], [0, 0.35, 0.8, 0.25, 0.21]]
const crocSkin: Paint = (i, j) => (j === 4 ? 'echBung' : j === 0 || (i % 2 === 0 && (j === 1 || j === 7)) ? 'sauSam' : 'sauVo')
function croc(g: Geo, far: boolean, anim: Anim = wind, gape = 0.16) {
  skin(g, far ? [CROC[0], CROC[2], CROC[4], CROC[6]] : CROC, 'sauSam', { side: [1, 0, 0], sides: far ? 5 : 8, line, anim, paint: far ? (_i, j) => (j === 0 ? 'sauSam' : 'sauVo') : crocSkin })
  // two jaws, a little open
  const jaw = (y: number, tip: number, c: PalName) => skin(g, [[0, y, 0.72, 0.24, 0.12], [0, y + (tip - y) * 0.4, 1.05, 0.19, 0.075], [0, tip, 1.62, 0.1, 0.045]], c, { side: [1, 0, 0], sides: far ? 4 : 6, line, cap: [undefined, 0.03], anim })
  jaw(0.42, 0.4 + gape, 'sauVo'); jaw(0.27, 0.22, 'echBung')
  // saw of a back and tail
  const t: number[] = [], n = far ? 4 : 12
  for (let i = 0; i < n; i++) {
    const z = -1.95 + (i / n) * 2.5, d = 2.3 / n, top = 0.24 + 0.36 * Math.min(1, (z + 2.1) / 1.5), w = z > -1.1 ? 0.13 : 0
    for (const x of w ? [w, -w] : [0]) t.push(x - 0.04, top - 0.06, z, x + 0.04, top - 0.06, z + d * 0.8, x, top + 0.09, z + d * 0.2, x + 0.04, top - 0.06, z, x - 0.04, top - 0.06, z + d * 0.8, x, top + 0.09, z + d * 0.2)
  }
  tris(g, t, 'sauSam', anim)
  for (const s of [1, -1]) {
    for (const z of [0.42, -0.62]) {
      const go: Anim = (x, y) => { const w = anim(x, y, z), k = Math.min(1, Math.max(0, (Math.abs(x) - 0.3) * 3)); return [w[0], 0.05 * k, 0.2 * k * s * (z > 0 ? 1 : -1), anim === wind ? w[3] : 0] }
      skin(g, limb([[s * 0.3, 0.3, z], [s * 0.56, 0.3, z + 0.06], [s * 0.6, 0.03, z + 0.12], [s * 0.66, 0.02, z + 0.26]], [0.1, 0.085, 0.06, 0.07]), 'sauVo', { sides: far ? 3 : 5, line, anim: anim === wind ? go : undefined })
    }
    if (far) continue
    bead(g, [s * 0.13, 0.56, 0.86], 0.075, 'sauVo', { line, anim }); spot(g, [s * 0.175, 0.585, 0.9], 0.034, 'vang', s * 0.9, anim)
    const q: number[] = []; for (let i = 0; i < 6; i++) { const z = 1.02 + i * 0.1, x = 0.2 - i * 0.017, y = 0.36 + gape * (i / 6) * 0.9; q.push(s * x, y, z, s * x, y, z + 0.06, s * x * 0.98, y - 0.1, z + 0.03) }
    tris(g, q, 'trang', anim)
  }
  if (!far) sheet(g, [[[-0.14, 0.335, 0.95], [0.14, 0.335, 0.95]], [[-0.05, 0.31, 1.5], [0.05, 0.31, 1.5]]], 'sen', { line, anim })
}

/** a little larger than life beside a man, or they would be lost in the grass from up there */
export const BIG: Record<BeastKind, number> = { soi: 1.3, heo: 1.22, ho: 1.12, casau: 1.05 }
export const BEASTS: Record<BeastKind, { near(g: Geo): void; far(g: Geo): void; fallen(g: Geo): void; height: number; pace: number; draft?: number }> = {
  soi: { height: 1.4, pace: 17, draft: 0.5, near: near(wolf), far: far(wolf), fallen: fallen(wolf) },
  heo: { height: 1.25, pace: 15, draft: 0.5, near: near(boar), far: far(boar), fallen: fallen(boar) },
  ho: { height: 1.6, pace: 13, draft: 0.6, near: near(tiger), far: far(tiger), fallen: fallen(tiger) },
  casau: { height: 0.7, pace: 7, draft: 0.4, near: g => croc(g, false), far: g => croc(g, true), fallen: g => g.at([0, 0.12, 0], q => croc(q, false, () => [0, 0, 0, 0], 0.34), [0, 0, 0.42]) },
}
