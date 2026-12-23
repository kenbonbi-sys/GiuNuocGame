/** The four villagers who fetch and carry, and their loads. All of them are built on `person`. */
import type { BufferGeometry } from 'three'
import type { Res } from '../../core/types.ts'
import type { SwarmModel } from '../types.ts'
import { Geo, Rng, TAU, add, bamboo, beam, bead, blade, both, leaf, loft, polar, rod, sawBelt, type PalName, type Sway, type V3 } from './kit.ts'
import { HEAD_Y, leafHat, person } from './people.ts'

const WALK = 0.26
/** the same small bounce `person` gives to everything above the hips */
const bob: Sway = () => [0, WALK * 0.1, 0, Math.PI / 2]

/** Farmer: leaf hat, brown shirt, trousers rolled to the knee. */
function farmer(g: Geo) {
  person(g, { shirt: 'datDam', low: 'goSam', walk: WALK, sash: 'son' })
  leafHat(g, undefined, 0.6, 0.08, { anim: bob })
}

/** Young woman: red bodice tied at the neck, black skirt, green sash, the "crow's beak" headscarf. */
function woman(g: Geo) {
  person(g, { shirt: 'son', arms: 'daNguoi', low: 'toc', skirt: true, walk: WALK, wide: 0.94, sash: 'treNon' })
  const y = HEAD_Y
  // scarf: wound tight round crown and nape, a "beak" of cloth over the brow, two tails behind
  g.lathe([[0.27, -0.2], [0.335, -0.02], [0.32, 0.14], [0.22, 0.28], [0, 0.34]], 10, 'toc', { p: [0, y + 0.02, -0.075], r: [-0.62, 0, 0], anim: bob })
  g.tris([-0.24, y + 0.2, 0.16, 0.24, y + 0.2, 0.16, 0, y + 0.13, 0.345, -0.24, y + 0.2, 0.16, 0, y + 0.33, 0.12, 0.24, y + 0.2, 0.16], 'toc', { anim: bob })
  for (const s of [-1, 1]) leaf(g, [0.03 * s, y - 0.1, -0.3], [0.45 * s, -0.7, -0.4], 0.46, 0.24, 'toc', { droop: 0.1, anim: bob })
  // ends of the sash swing in front
  for (const s of [-1, 1]) leaf(g, [0.06 * s, 0.68, 0.27], [0.12 * s, -1, 0.12], 0.46, 0.13, 'treNon', { droop: 0, anim: (_x, yy) => [0.1 * (0.7 - yy), 0, 0.16 * (0.7 - yy), s] })
}

/** Village elder: long indigo coat, white topknot, a beard to the waist and a dragon-necked staff. */
function elder(g: Geo) {
  const y = HEAD_Y, hand: V3 = [0.46, 0.84, 0.24]
  person(g, { shirt: 'cham', low: 'giay', walk: WALK * 0.7, hands: [hand, null] })
  g.lathe([[0.4, 0.2], [0.33, 0.5], [0.27, 0.8]], 9, 'cham', { anim: (_x, yy, z) => [0, 0, 0.12 * Math.max(0, 0.7 - yy), z] })
  // white hair drawn up into an onion of a bun, tied with red
  g.lathe([[0.26, -0.14], [0.325, 0.02], [0.3, 0.16], [0.18, 0.29], [0, 0.33]], 10, 'trang', { p: [0, y, -0.05], r: [-0.5, 0, 0], anim: bob })
  g.lathe([[0.1, 0], [0.12, 0.05], [0.1, 0.09]], 7, 'son', { p: [0, y + 0.27, -0.1], anim: bob, line: 0.7 }); g.ball(0.16, 0, 'trang', { p: [0, y + 0.44, -0.12], flat: false, anim: bob })
  // beard and brows
  loft(g, [[0.17, -0.12, 0.235, 0.05], [0.2, -0.22, 0.24, 0.08], [0.13, -0.46, 0.33, 0.06], [0.015, -0.74, 0.38, 0.015]].map(([w, dy, z, d]) => Array.from({ length: 6 }, (_, i): V3 => { const a = (i / 6) * TAU; return [Math.cos(a) * w, y + dy, z + Math.sin(a) * d] })), 'trang', { anim: (_x, yy) => [0.08 * Math.max(0, y - 0.2 - yy), 0.02, 0.05 * Math.max(0, y - yy), 0.6] })
  both(g, () => g.box(0.13, 0.05, 0.05, 'trang', { p: [0.11, y + 0.1, 0.27], r: [0, 0.3, 0.2], line: 0.5, anim: bob }))
  const lean: Sway = (_x, yy) => { const k = Math.max(0, (1.1 - yy) / 1.1); return [0, 0.06 * k, WALK * 0.7 * k, Math.PI] }
  rod(g, [0.5, 0, 0.34], [0.45, 1.36, 0.22], 0.05, 0.055, 5, 'go', { anim: lean }); beam(g, [[0.45, 1.32, 0.22], [0.46, 1.55, 0.16], [0.46, 1.62, 0.32], [0.46, 1.5, 0.42]], t => 0.13 - 0.05 * t, 0.1, 'go', { up: [1, 0, 0], anim: lean })
}

/** Child: head shaved but for three tufts, red bib, short trousers, always skipping. */
function child(g: Geo) {
  const k = 0.8, y = HEAD_Y + 0.07, hop: Sway = () => [0, WALK * 0.13, 0, Math.PI / 2]
  g.at([0, 0, 0], () => {
    person(g, { shirt: 'son', arms: 'daNguoi', low: 'cham', walk: WALK * 1.3, head: 1.24, wide: 0.96 })
    for (const [x, z, r, h] of [[0, 0.1, 0.13, 0.36], [0.3, -0.06, 0.13, 0.19], [-0.3, -0.06, 0.13, 0.19]]) { bead(g, [x, y + h, z], r * 1.15, 'toc', { anim: hop }); rod(g, [x * 0.86, y + h - r * 0.9, z * 0.86], [x * 0.95, y + h - r * 0.45, z * 0.95], r * 0.8, r * 0.8, 6, 'vang', { line: 0.6, anim: hop, cap: false }) }
    // knot of the bib strings at the nape, bare back below
    g.lathe([[0.2, 0.56], [0.285, 0.6], [0.262, 0.82], [0.2, 0.98]], 5, 'daNguoi', { p: [0, 0, -0.035], line: 0.5, anim: hop })
  }, [0, 0, 0], k)
}

export function villagerModel(variant: 0 | 1 | 2 | 3): SwarmModel {
  const g = new Geo()
  ;[farmer, woman, elder, child][variant](g)
  return { geo: g.build(), height: [1.85, 1.68, 1.9, 1.4][variant], pace: variant === 3 ? 13 : 11, draft: 0.9 }
}

// ------------------------------------------------------------------ loads

const SHOULDER: V3 = [0.31, 1.13, 0]
/** "Quang gánh": a springy pole across the shoulder, a rattan sling at each end. `load` fills the pan, origin at its rim. */
function yoke(g: Geo, pan: PalName, load: (g: Geo, i: number) => void) {
  const x = SHOULDER[0], y = SHOULDER[1], tip = 1.16
  beam(g, [-1, -0.5, 0, 0.5, 1].map((t): V3 => [x, y - 0.12 * t * t, t * tip]), 0.09, 0.07, 'treNon')
  for (const s of [1, -1]) g.at([x, 0, s * (tip - 0.1)], () => {
    const swing: Sway = (_x, yy) => [0, 0, 0.06 * Math.max(0, y - yy), s]
    for (const a of [0.5, 2.6, 4.7]) rod(g, [0, y - 0.1, 0], polar(0.36, a, 0.42), 0.024, 0.024, 3, 'rom', { cap: false, line: 0.5, anim: swing })
    g.lathe([[0.2, 0.3], [0.38, 0.4], [0.42, 0.5]], 9, pan, { anim: swing }); sawBelt(g, 0.405, 0.47, -0.1, 9, 'romSam', { rt: 0.34, line: 0.4, anim: swing })
    g.at([0, 0.44, 0], () => load(g, s > 0 ? 0 : 1))
  })
}

/** What a villager carries, at the villager's own origin, front toward +z. */
export function bundleModel(res: Res): BufferGeometry {
  const g = new Geo(), rng = new Rng(res.length * 7 + res.charCodeAt(0))
  if (res === 'tre') {
    // five poles on the shoulder, tied twice, leaves still on the tail
    for (const [dx, dy, l, j] of [[0, 0, 1.5, 3], [0.17, 0.02, 1.3, 3], [0.085, 0.15, 1.42, 3], [-0.09, 0.14, 1.2, 2]]) bamboo(g, add(SHOULDER, [dx, dy + 0.02, -l]), add(SHOULDER, [dx, dy + 0.12, l * 0.85]), 0.09, j, dx > 0.1 ? 'treNon' : 'tre', { ring: dx > 0.1 ? 'tre' : 'treNon', seg: 5 })
    for (const z of [-0.72, 0.66]) g.at(add(SHOULDER, [0.04, 0.12, z]), () => g.torus(0.21, 0.045, 7, 3, 'son', { flat: false, line: 0.7 }))
    for (let i = 0; i < 5; i++) leaf(g, add(SHOULDER, [0.05, 0.08, -1.32]), [Math.sin(i * 1.3) * 0.6, 0.35 - 0.2 * (i % 2), -1], 0.62, 0.2, i % 2 ? 'la' : 'laSam', { droop: 0.3, line: 0.7 })
  } else if (res === 'da') {
    yoke(g, 'rom', () => { for (let i = 0; i < 4; i++) g.ball(rng.range(0.17, 0.22), 0, i % 2 ? 'da' : 'daSam', { p: i < 3 ? polar(0.17, i * 2.1, 0.13) : [0, 0.33, 0], r: [i, i * 2, 0] }) })
  } else if (res === 'dong') {
    // "gùi": the hill people's back basket, ore heaped to the brim
    g.at([0, 0.5, -0.46], () => {
      g.lathe([[0.2, 0], [0.24, 0.2], [0.37, 0.62]], 9, 'rom'); sawBelt(g, 0.31, 0.38, 0.17, 9, 'romSam', { rt: 0.365, line: 0.5 }); sawBelt(g, 0.31, 0.38, -0.17, 9, 'romSam', { rt: 0.26, line: 0.5 })
      g.lathe([[0.36, 0.58], [0.42, 0.63], [0.36, 0.69]], 9, 'goSam', { line: 0.7 })
      for (let i = 0; i < 6; i++) g.ball(rng.range(0.15, 0.19), 0, (['dong', 'vang', 'dongRi'] as const)[i % 3], { p: i ? polar(0.19, i * 1.26, 0.72) : [0, 0.86, 0], r: [i, i, 0] })
    }, [0.12, 0, 0])
    both(g, () => blade(g, [[0.2, 1.02, -0.16], [0.26, 1.13, 0.04], [0.2, 0.92, 0.22]], 0.08, 'son', { up: [1, 0.4, 0], cup: 0, line: 0.5 }))
  } else {
    // sheaves tied at the waist and hung across a pointed pole, straw to one side, ears to the other
    const [x, y] = SHOULDER
    beam(g, [[x, y - 0.06, -1.5], [x, y + 0.02, 0], [x, y - 0.06, 1.5]], 0.09, 0.07, 'treNon')
    for (const s of [1, -1]) {
      const swing: Sway = (px, py) => { const k = Math.max(0, y + 0.1 - py); return [0.05 * k, 0.04 * Math.abs(px - x), 0.14 * k, s] }
      const c: V3 = [x, y + 0.12, s * 0.98], at = (u: number): V3 => add(c, [u, -0.62 * u * u, 0.12 * u * s])
      const ring = (u: number, r: number) => Array.from({ length: 6 }, (_, i): V3 => { const a = (i / 6) * TAU, q = at(u); return [q[0] - Math.sin(a) * r * u * 0.8, q[1] + Math.sin(a) * r, q[2] + Math.cos(a) * r] })
      loft(g, [ring(-0.6, 0.25), ring(-0.28, 0.16), ring(0, 0.1), ring(0.28, 0.19), ring(0.44, 0.24)], 'luaNon', { anim: swing })
      rod(g, at(-0.07), at(0.07), 0.15, 0.15, 6, 'son', { cap: false, line: 0.7, anim: swing })
      // ears: a wide skirt of grain, bending under its own weight
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, k = i % 2; leaf(g, add(at(0.36), [0, Math.sin(a) * 0.17, Math.cos(a) * 0.19]), [1, Math.sin(a) * 0.55 - 0.25, Math.cos(a) * 0.8], 0.52 + 0.1 * k, 0.27, 'luaChin', { droop: 0.4, line: 0.6, anim: swing }) }
    }
  }
  return g.build()
}
