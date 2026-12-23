/** The heart of the island: the great bronze drum and, behind it, the communal house. */
import type { BufferGeometry } from 'three'
import type { Part } from '../types.ts'
import {
  Geo, TAU, add, annulus, annulusAt, around, beam, both, eaveTeeth, festivalFlag, flat, mix, polar, rod, saw, sawBelt, sawRing, sheet, sun,
  type PalName, type V3,
} from './kit.ts'
import { lacPlate, ridgeDragon, toad } from './beasts.ts'
import { tiled } from './houses.ts'

// ------------------------------------------------------------------ trống đồng

const STAND = 0.76
/** Heger I profile: flared foot, straight narrow waist, the shoulder swelling out under the face. */
const DRUM: [number, number][] = [[1.52, 0], [1.47, 0.12], [1.3, 0.38], [1.16, 0.62], [1.11, 0.9], [1.12, 1.12], [1.28, 1.24], [1.55, 1.42], [1.66, 1.6], [1.62, 1.78], [1.52, 1.9]]
const FACE = 1.98

export function trongDong(): { stand: BufferGeometry; drum: Part; height: number; lamps: V3[] } {
  // red lacquer stand on six bowed legs
  const s = new Geo()
  s.lathe([[1.98, 0], [1.98, 0.07], [1.5, 0.09]], 18, 'sonSam')
  s.lathe([[1.2, 0.5], [1.74, 0.5], [1.86, 0.6], [1.74, STAND], [1.1, STAND]], 18, 'son')
  s.lathe([[1.82, 0.55], [1.92, 0.6], [1.82, 0.67]], 18, 'vang')
  sawBelt(s, 1.75, 0.5, -0.24, 18, 'vang', { line: 0.6 })
  const lamps: V3[] = []
  around(s, 6, (_, i) => {
    beam(s, [[0, 0.52, 1.66], [0, 0.36, 1.96], [0, 0.16, 1.82], [0, 0.05, 1.98]], t => 0.34 - 0.1 * t, 0.2, 'son')
    s.sphere(0.13, 6, 4, 'vang', { p: [0, 0.42, 1.98] })
    // an oil lamp on every second leg
    if (i % 2) return
    s.lathe([[0.05, 0.6], [0.16, 0.7], [0.19, 0.84]], 7, 'dong', { p: [0, 0, 1.98] })
    s.cone(0.1, 0.34, 5, 'lua', { p: [0, 0.8, 1.98], anim: (x, y) => [0.05 * Math.max(0, y - 0.8), 0, 0.02, x + i] })
    lamps.push(polar(1.98, (i / 6) * TAU, 1.05))
  })

  const d = new Geo()
  d.lathe(DRUM, 26, 'dong')
  d.lathe([[1.5, 1.86], [1.72, 1.9], [1.72, FACE], [1.5, FACE + 0.01]], 26, 'vang')
  // foot, waist and shoulder: saw teeth between rings, boats round the swell
  sawBelt(d, 1.475, 0.14, 0.2, 24, 'dongRi', { rt: 1.36, line: 0.5 })
  for (const [r, y] of [[1.17, 0.64], [1.145, 1.1]]) d.lathe([[r - 0.02, y - 0.05], [r + 0.05, y], [r - 0.02, y + 0.05]], 22, 'vang')
  sawBelt(d, 1.165, 0.72, 0.14, 18, 'dongRi', { rt: 1.15, line: 0.5 }); sawBelt(d, 1.15, 1.03, -0.14, 18, 'dongRi', { rt: 1.155, line: 0.5 })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    beam(d, [-1, -0.6, -0.2, 0.2, 0.6, 1].map(u => polar(1.655 - 0.05 * u * u, a + u * 0.44, 1.5 + 0.2 * u * u)), 0.07, 0.085, 'vang', { line: 0.7 })
    for (const u of [-0.5, 0, 0.5]) d.cone(0.07, 0.24, 4, 'dongRi', { p: polar(1.655, a + u * 0.44, 1.55), line: 0.5 })
  }
  // two pairs of strap handles
  for (const a of [0.42, Math.PI - 0.42, Math.PI + 0.42, -0.42]) d.at([0, 0, 0], () => {
    beam(d, [[0, 0.78, 1.14], [0, 0.9, 1.42], [0, 1.22, 1.6], [0, 1.5, 1.6]], 0.2, 0.09, 'vang', { up: [1, 0, 0] })
  }, [0, a + Math.PI / 2, 0])

  // the face: star of fourteen rays, birds flying round it, teeth, four toads on the rim
  annulusAt(d, 1.52, FACE + 0.01, 'dongRi', {}, 28)
  d.at([0, FACE + 0.02, 0], () => {
    annulus(d, 0, 0.62, 28, 'dong', { line: 0.4 })
    d.at([0, 0.02, 0], () => { sun(d, 0.2, 0.58, 14, 0.13, 'vang', { line: 0.6 }); annulus(d, 0.6, 0.7, 28, 'vang', { line: 0.4 }) })
    for (let i = 0; i < 8; i++) d.at(polar(0.95, (i / 8) * TAU, 0.03), () => lacPlate(d, 0.6, 'vang', { line: 0.45 }), [0, (i / 8) * TAU, 0])
    d.at([0, 0.02, 0], () => { annulus(d, 1.2, 1.27, 28, 'vang', { line: 0.4 }); sawRing(d, 1.3, 1.48, 28, 'dong', { line: 0.45 }) })
    for (let i = 0; i < 4; i++) d.at(polar(1.5, (i / 4) * TAU + TAU / 8), () => toad(d, 'dong', { line: 0.8 }), [0, (i / 4) * TAU + TAU / 8 + Math.PI / 2, 0], 0.62)
  })
  return { stand: s.build(), drum: { geo: d.build(), pivot: [0, STAND, 0] }, height: STAND + FACE + 0.3, lamps }
}

// ------------------------------------------------------------------ đình làng

const FLOOR = 0.46, BAY = [0.82, 2.08, 3.36], FRONT = 0.98

/** One folding door: carved panel below, turned bars above. Stands in the x,y plane, foot at y = 0. */
function door(g: Geo, w: number, h: number) {
  g.box(w, h, 0.1, 'go', { p: [0, h / 2, 0] })
  g.box(w * 0.74, h * 0.34, 0.08, 'sonSam', { p: [0, h * 0.23, 0.03], line: 0.7 })
  flat(g, [[0, h * 0.1], [w * 0.28, h * 0.23], [0, h * 0.36], [-w * 0.28, h * 0.23]], 'vang', { p: [0, 0, 0.08], line: 0.5 })
  g.box(w * 0.74, h * 0.46, 0.08, 'muc', { p: [0, h * 0.7, 0.025], line: 0.7 })
  for (const k of [-0.24, 0, 0.24]) g.box(w * 0.1, h * 0.46, 0.05, 'rom', { p: [w * k, h * 0.7, 0.07], line: 0.5 })
}
/** Six-sided paper lantern on a cord, swinging a little. Hangs from the origin. */
function lantern(g: Geo, k: number, ph: number) {
  const anim = (_x: number, y: number): [number, number, number, number] => [0.1 * -y, 0, 0.07 * -y, ph]
  g.at([0, 0, 0], () => {
    rod(g, [0, 0, 0], [0, -0.5, 0], 0.035, 0.035, 4, 'muc', { cap: false, anim, line: 0.6 })
    g.lathe([[0.02, -0.44], [0.34, -0.56], [0.27, -0.64]], 6, 'son', { anim, flat: true })
    g.lathe([[0.27, -1.12], [0.32, -0.88], [0.27, -0.63]], 6, 'den', { anim, flat: true })
    g.lathe([[0.02, -1.26], [0.3, -1.2], [0.27, -1.1]], 6, 'son', { anim, flat: true })
    g.cone(0.1, 0.42, 5, 'son', { p: [0, -1.62, 0], anim, line: 0.7 })
  }, [0, 0, 0], k)
}
/** Tết kumquat, trimmed round, in a glazed pot. */
function kumquat(g: Geo) {
  g.lathe([[0.2, 0], [0.34, 0.16], [0.36, 0.36], [0.42, 0.42]], 8, 'dongRi'); annulusAt(g, 0.36, 0.4, 'datDam')
  g.lathe([[0.1, 0.44], [0.46, 0.62], [0.5, 0.9], [0.34, 1.24], [0, 1.44]], 9, 'laSam')
  for (let i = 0; i < 11; i++) { const y = 0.66 + i * 0.062; g.sphere(0.1, 5, 4, 'luaChin', { p: polar(0.52 - 0.34 * Math.max(0, (y - 0.85) / 0.5), i * 2.4, y), line: 0.8 }) }
}

/**
 * The communal house: a roof twice as tall as its walls, corners thrown up like the prow of a boat, two gold
 * dragons bowing to the moon on the ridge. The back corners of the terrace are cut so it sits on the round plaza.
 */
export function dinhLang(): { geo: BufferGeometry; height: number; lamps: V3[] } {
  const g = new Geo()
  // terrace of dressed stone
  const plan: [number, number][] = [[-3.86, 1.42], [3.86, 1.42], [3.86, -0.5], [3.05, -1.4], [-3.05, -1.4], [-3.86, -0.5]]
  const course = (k: number, y0: number, y1: number, c: PalName) => { const p = [...plan, plan[0]]; sheet(g, [p.map(([x, z]): V3 => [x * k, y0, z * k]), p.map(([x, z]): V3 => [x * k, y1, z * k])], c) }
  course(1, 0, 0.2, 'daSam'); course(0.985, 0.2, FLOOR, 'da')
  const deck: number[] = []
  plan.forEach((a, i) => { const b = plan[(i + 1) % plan.length]; deck.push(0, FLOOR, 0, a[0] * 0.985, FLOOR, a[1] * 0.985, b[0] * 0.985, FLOOR, b[1] * 0.985) })
  g.tris(deck, 'san')
  saw(g, [-3.7, 0.24, 1.41], [-1.35, 0.24, 1.41], [0, 0.17, 0], 9, 'daSam', { line: 0.4 }); saw(g, [1.35, 0.24, 1.41], [3.7, 0.24, 1.41], [0, 0.17, 0], 9, 'daSam', { line: 0.4 })

  // columns, tie beams, walls
  for (const z of [FRONT, -FRONT]) for (const b of BAY) for (const s of [1, -1]) {
    g.lathe([[0.27, 0], [0.31, 0.08], [0.2, 0.2]], 8, 'da', { p: [s * b, FLOOR, z] })
    g.cyl(0.165, 0.185, 1.9, 9, 'son', { p: [s * b, FLOOR + 0.1, z] })
    g.cyl(0.2, 0.2, 0.13, 9, 'vang', { p: [s * b, FLOOR + 1.42, z] })
  }
  g.box(7.3, 0.24, 0.26, 'son', { p: [0, 2.2, FRONT] }); g.box(7.3, 0.24, 0.26, 'son', { p: [0, 2.2, -FRONT] })
  g.box(6.7, 1.75, 0.12, 'go', { p: [0, FLOOR + 0.9, -FRONT + 0.05] })
  both(g, () => {
    g.box(0.12, 1.75, 1.9, 'go', { p: [BAY[2], FLOOR + 0.9, 0] })
    g.at([BAY[2] + 0.07, FLOOR + 1.0, 0], () => { annulus(g, 0, 0.44, 12, 'sonSam'); g.at([0, 0.02, 0], () => { annulus(g, 0.36, 0.46, 12, 'vang'); sun(g, 0.12, 0.33, 8, 0.05, 'vang') }) }, [0, 0, -Math.PI / 2])
    for (const x of [1.16, 1.75, 2.42, 3.02]) g.at([x, FLOOR, FRONT - 0.04], () => door(g, 0.56, 1.62))
    saw(g, [BAY[0] + 0.2, 2.09, FRONT + 0.14], [BAY[2] - 0.2, 2.09, FRONT + 0.14], [0, -0.22, 0], 8, 'vang', { line: 0.6 })
  })
  // middle bay stands open: altar, candles, a gold sun over it
  g.box(1.7, 1.75, 0.1, 'sonSam', { p: [0, FLOOR + 0.9, -0.3] })
  g.box(1.25, 0.55, 0.42, 'son', { p: [0, FLOOR + 0.28, 0.12] }); saw(g, [-0.6, FLOOR + 0.5, 0.34], [0.6, FLOOR + 0.5, 0.34], [0, -0.3, 0], 5, 'vang', { line: 0.5 })
  g.at([0, FLOOR + 1.12, -0.22], () => { annulus(g, 0, 0.46, 14, 'dongRi'); g.at([0, 0.02, 0], () => { sun(g, 0.17, 0.42, 10, 0.08, 'vang'); annulus(g, 0.42, 0.5, 14, 'vang') }) }, [Math.PI / 2, 0, 0])
  both(g, () => { g.cyl(0.05, 0.07, 0.3, 5, 'vang', { p: [0.45, FLOOR + 0.55, 0.12] }); g.cone(0.09, 0.26, 5, 'den', { p: [0.45, FLOOR + 0.84, 0.12] }) })
  // gilded valance, and the board that names the house: here three suns in place of letters
  const lace: [number, number][] = [[0.8, 0], [0.8, -0.95], [0.66, -0.5], [0.52, -0.58], [0.42, -0.34], [0.27, -0.4], [0.17, -0.22], [0, -0.32]]
  flat(g, [...lace, ...lace.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y])], 'vang', { p: [0, 2.1, FRONT + 0.1] })
  g.at([0, 2.36, FRONT + 0.24], () => {
    g.box(1.9, 0.52, 0.1, 'vang'); g.box(1.72, 0.36, 0.12, 'sonSam', { line: 0.7 })
    for (const x of [-0.55, 0, 0.55]) g.at([x, 0, 0.07], () => sun(g, 0.07, 0.17, 6, 0.03, 'vang', { line: 0.4 }), [Math.PI / 2, 0, 0])
  }, [0.3, 0, 0])

  const R = tiled(g, { w: 4.12, d: 2.0, y: 2.32, h: 2.35, ridge: 2.72, gab: 0.6, lift: 0.8, out: 0.4 }, { rows: 6, n: 19, top: 'ngoi', under: 'ngoiSam', ridge: 'giay', trim: 'son', thick: 0.25, curl: 1.3, soffit: 'goSam', gable: 'son', cols: 14 })
  for (const S of [R.front, R.back]) eaveTeeth(g, S, 26, 0.12, 0.17, 'vang', { line: 0.5 })
  for (const S of [R.right, R.left]) eaveTeeth(g, S, 12, 0.12, 0.17, 'vang', { line: 0.5 })
  // two dragons bow to the moon
  const top = R.ridgeY + 0.16
  both(g, () => g.at([-2.78, top, 0], () => ridgeDragon(g, 1.62, () => 0, 0.155, 2, 'vang', 'son', 'giay')))
  g.at([0, top + 0.78, 0], () => { annulus(g, 0, 0.36, 14, 'giay'); g.at([0, -0.03, 0], () => sawRing(g, 0.34, 0.62, 10, 'son')); g.at([0, 0.03, 0], () => sun(g, 0.13, 0.3, 8, 0.06, 'vang', { line: 0.5 })) }, [Math.PI / 2 - 0.35, 0, 0])
  g.at([0, top + 0.78, -0.05], () => { annulus(g, 0, 0.36, 14, 'giay'); sawRing(g, 0.34, 0.62, 10, 'son') }, [-Math.PI / 2, 0, 0])
  g.lathe([[0.3, 0], [0.18, 0.1], [0.24, 0.24]], 8, 'giay', { p: [0, top - 0.06, 0] })

  // steps between two stone dragons whose bodies are the banisters
  for (let i = 0; i < 3; i++) g.box(2.3, 0.155, 0.32, i % 2 ? 'daSam' : 'da', { p: [0, FLOOR - 0.08 - i * 0.153, 1.54 + i * 0.27] })
  both(g, () => {
    beam(g, [[1.3, FLOOR - 0.06, 1.3], [1.3, FLOOR - 0.02, 1.62], [1.3, 0.24, 1.98], [1.3, 0.12, 2.3], [1.3, 0.34, 2.56], [1.3, 0.62, 2.44], [1.3, 0.58, 2.2]], t => 0.3 - 0.14 * t, t => 0.3 - 0.12 * t, 'da')
    for (let i = 0; i < 3; i++) { const p = mix([1.3, FLOOR + 0.28, 1.42], [1.3, 0.42, 2.1], i / 2); g.tris([...add(p, [0, 0, -0.13]), ...add(p, [0, 0, 0.13]), ...add(p, [0, 0.24, -0.12])], 'dongRi', { line: 0.7 }) }
    g.at([2.3, 0, 1.86], () => kumquat(g))
    g.at([1.45, 2.24, 1.72], () => lantern(g, 0.88, 0)); g.at([2.9, 2.32, 1.78], () => lantern(g, 0.8, 1.7))
    // festival flags on tall poles beyond the eaves
    g.at([5.0, 0, 0.9], () => {
      g.lathe([[0.3, 0], [0.26, 0.24], [0.12, 0.28]], 7, 'da'); rod(g, [0, 0.2, 0], [0, 5.5, 0], 0.085, 0.06, 6, 'son'); g.sphere(0.15, 6, 5, 'vang', { p: [0, 5.62, 0] })
      g.at([0.06, 4.75, 0], () => festivalFlag(g, 1.15, 0.6))
    })
  })
  return { geo: g.build(), height: 6.1, lamps: [[-1.45, 1.45, 1.75], [1.45, 1.45, 1.75], [0, 1.4, 0.5]] }
}
