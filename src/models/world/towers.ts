/** Things that fight: the crossbow tower, the bronze cannon, the gong rack. */
import type { BuildingModel } from '../types.ts'
import {
  Geo, Rng, TAU, add, annulus, annulusAt, around, bamboo, beam, both, clad, fascia, festivalFlag, hipRoof, jar, leaf, lerp, loft, mix, petals, polar,
  rod, saw, sawBelt, sawRing, sheet, sun, type PalName, type V3,
} from './kit.ts'
import { dragonHead, horns, turtle } from './beasts.ts'
import { HEAD_Y, leafHat, person } from './people.ts'

export type Level = 1 | 2 | 3

// ------------------------------------------------------------------ chòi nỏ

interface Bow { span: number; z: number; back: number; sag: number; bow: PalName; tip: PalName; body: PalName; trim: PalName; fat: number }
const bowAt = (o: Bow, t: number): V3 => [t * o.span / 2, 0.02 * o.fat, o.z - o.sag * t * t + 0.2 * Math.max(0, Math.abs(t) - 0.75) / 0.25]

function bowArms(g: Geo, o: Bow, nut: V3) {
  const f = o.fat
  beam(g, [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map(t => bowAt(o, t)), t => (0.34 - 0.17 * Math.abs(t * 2 - 1) ** 1.5) * f, 0.2 * f, o.bow)
  both(g, () => {
    const e = bowAt(o, 1)
    g.box(0.24 * f, 0.28 * f, 0.26 * f, o.tip, { p: [e[0], e[1] + 0.1 * f, e[2]], r: [0, 0.6, 0] })
    beam(g, [bowAt(o, 0.2), bowAt(o, 0.34)].map(p => add(p, [0, -0.03 * f, 0])), 0.4 * f, 0.26 * f, o.tip)
    rod(g, add(e, [0, 0.14 * f, -0.05]), nut, 0.04, 0.04, 4, 'giay', { cap: false })
  })
}

/** A crossbow lying level, its nut at the origin, shooting along +z. */
function crossbow(g: Geo, o: Bow) {
  const f = o.fat
  beam(g, [[0, -0.16 * f, -o.back], [0, -0.1 * f, 0], [0, -0.1 * f, o.z + 0.3]], t => (0.26 + 0.06 * t) * f, 0.22 * f, o.body)
  bowArms(g, o, [0, 0.16 * f, -0.05])
}
function bolt(g: Geo, x: number, y: number, z: number, f: number) {
  rod(g, [x, y, -0.1], [x, y, z], 0.065 * f, 0.065 * f, 5, 'rom')
  g.cone(0.17 * f, 0.5 * f, 4, 'dong', { p: [x, y, z - 0.03], r: [Math.PI / 2, 0, 0] })
  for (const s of [1, -1]) leaf(g, [x, y, 0.05], [s * 0.9, 0.3, -0.8], 0.42 * f, 0.22, 'giay', { droop: 0 })
}

/** Woven mat panel in the x,y plane, `n` diamonds wide. */
function woven(g: Geo, w: number, h: number, n: number, c: PalName, d: PalName) {
  g.box(w, h, 0.08, c, { p: [0, h / 2, 0], line: 0.6 })
  const t: number[] = [], a = w / n / 2
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + a * (2 * i + 1), y = h / 2, b = h * 0.4, k = a * 0.82
    t.push(x - k, y, 0.055, x, y - b, 0.055, x + k, y, 0.055, x - k, y, 0.055, x + k, y, 0.055, x, y + b, 0.055)
  }
  g.tris(t, d, { line: 0.6 })
}

/** Bamboo lookout: four fat splayed poles, a woven basket of a deck, a farmer at the bow. */
function choi1(): BuildingModel {
  const g = new Geo(), top = 3.05
  const leg = (sx: number, sz: number, y: number): V3 => { const r = 1.8 - 0.2 * y; return [sx * r, y, sz * r] }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    bamboo(g, leg(sx, sz, 0), leg(sx, sz, top + 0.1), 0.2, 4, 'tre', { cap: false })
    g.cyl(0.24, 0.34, 0.2, 6, 'datDam', { p: leg(sx, sz, 0), line: 0.6 })
  }
  for (let k = 0; k < 4; k++) g.at([0, 0, 0], () => {
    rod(g, leg(-1, 1, 0.75), leg(1, 1, 0.75), 0.11, 0.11, 6, 'treNon')
    rod(g, leg(k % 2 ? 1 : -1, 1, 0.8), leg(k % 2 ? -1 : 1, 1, 2.7), 0.12, 0.12, 6, 'tre', { cap: false })
  }, [0, (k * Math.PI) / 2, 0])
  g.box(3.0, 0.2, 3.0, 'datSam', { p: [0, top + 0.05, 0] })
  for (const x of [-0.75, 0, 0.75]) g.box(0.5, 0.06, 2.6, 'go', { p: [x, top + 0.17, 0], line: 0.5 })
  for (let k = 0; k < 4; k++) g.at([0, top + 0.14, 0], () => {
    g.at([0, 0, 1.36], () => woven(g, 2.76, 0.56, 4, 'rom', 'romSam'), [0.16, 0, 0])
    rod(g, [-1.66, 0.58, 1.47], [1.66, 0.58, 1.47], 0.11, 0.11, 6, k % 2 ? 'tre' : 'treNon')
  }, [0, (k * Math.PI) / 2, 0])
  // ladder at the back
  both(g, () => rod(g, [0.36, 0, -2.5], [0.32, top + 0.5, -1.6], 0.09, 0.09, 5, 'go'))
  for (let i = 0; i < 5; i++) { const p = mix([0, 0, -2.5], [0, top, -1.6], (i + 0.7) / 5.3); rod(g, [-0.36, p[1], p[2]], [0.36, p[1], p[2]], 0.07, 0.07, 4, 'treNon', { cap: false }) }
  // alarm: a slit bamboo "mõ" and its beater under the eave of the deck
  rod(g, [1.62, top + 0.1, 0.5], [1.62, top - 0.35, 0.5], 0.03, 0.03, 4, 'giay', { cap: false })
  rod(g, [1.62, top - 1.0, 0.5], [1.62, top - 0.32, 0.5], 0.17, 0.17, 7, 'romSam')

  const h = new Geo()
  rod(h, [0, -0.72, 0], [0, 0, 0], 0.2, 0.15, 6, 'goSam')
  crossbow(h, { span: 3.8, z: 1.2, back: 0.6, sag: 0.62, bow: 'son', tip: 'goSam', body: 'go', trim: 'rom', fat: 1.1 })
  bolt(h, 0, 0.24, 1.95, 1.1)
  h.at([0, -0.76, -0.72], () => { person(h, { shirt: 'datDam', low: 'goSam', hands: [[0.15, 0.86, 0.34], [-0.15, 0.86, 0.5]] }); leafHat(h) })
  return { base: g.build(), head: { geo: h.build(), pivot: [0, top + 1.02, 0] }, height: 5.2, lamps: [[0, top + 0.9, 0]], muzzle: [[0, 0.24, 2.4]] }
}

/** Timber gate tower: the deck rides on a skirt of tile with swept corners, bronze shields on the parapet. */
function choi2(): BuildingModel {
  const g = new Geo(), top = 3.95
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.cyl(0.32, 0.4, 0.28, 8, 'da', { p: [sx * 1.5, 0, sz * 1.5] })
    rod(g, [sx * 1.5, 0.2, sz * 1.5], [sx * 1.05, 3.3, sz * 1.05], 0.23, 0.2, 7, 'son')
  }
  for (let k = 0; k < 4; k++) g.at([0, 0, 0], () => {
    beam(g, [[-1.55, 0.95, 1.38], [1.55, 0.95, 1.38]], 0.2, 0.24, 'goSam')
    beam(g, [[-0.62, 1.15, 1.34], [0, 2.4, 1.16]], 0.18, 0.18, 'go', { up: [0, 0, 1] })
    beam(g, [[0.62, 1.15, 1.34], [0, 2.4, 1.16]], 0.18, 0.18, 'go', { up: [0, 0, 1] })
  }, [0, (k * Math.PI) / 2, 0])
  const R = hipRoof({ w: 2.0, d: 2.0, y: 2.5, h: 2.6, ridge: 0, lift: 0.6, out: 0.34, cut: 0.48 })
  for (const S of [R.front, R.right, R.back, R.left]) {
    clad(g, S, { rows: 3, n: 8, top: 'ngoi', under: 'ngoiSam', taper: R.taperS, cols: 8, lift: 0.07 })
    fascia(g, S, 8, 0.16, 'go')
  }
  for (let k = 0; k < 4; k++) g.at([0, 0, 0], () => {
    const tip = R.hip(0)
    beam(g, [add(tip, [0.26, 0.42, 0.26]), add(tip, [0.12, 0.1, 0.12]), R.hip(0.25), R.hip(0.55), R.hip(1)], t => 0.12 + 0.12 * Math.min(1, t * 3), t => 0.1 + 0.1 * Math.min(1, t * 3), 'giay')
  }, [0, (k * Math.PI) / 2, 0])
  g.box(2.5, 0.5, 2.5, 'goSam', { p: [0, top - 0.3, 0] })
  g.box(3.1, 0.2, 3.1, 'go', { p: [0, top, 0] })
  for (let k = 0; k < 4; k++) g.at([0, top + 0.1, 0], () => {
    g.box(2.7, 0.55, 0.14, 'sonSam', { p: [0, 0.28, 1.4] })
    beam(g, [[-1.5, 0.52, 1.42], [1.5, 0.52, 1.42]], 0.24, 0.16, 'go')
    saw(g, [-1.25, 0.06, 1.48], [1.25, 0.06, 1.48], [0, 0.34, 0], 7, 'vang', { line: 0.6 })
    g.at([1.42, 0, 1.42], () => { g.box(0.32, 0.86, 0.32, 'son', { p: [0, 0.4, 0] }); g.sphere(0.21, 7, 5, 'dong', { p: [0, 0.94, 0] }) })
    // round bronze shield hung on each face
    g.at([0, 0.2, 1.52], () => {
      g.lathe([[0.48, -0.08], [0.5, 0.02], [0.36, 0.07]], 10, 'dong'); annulusAt(g, 0.36, 0.07, 'dongRi', { line: 0.7 }, 10)
      g.at([0, 0.08, 0], () => sun(g, 0.1, 0.33, 8, 0.1, 'vang', { line: 0.7 }))
    }, [Math.PI / 2 - 0.25, 0, 0])
  }, [0, (k * Math.PI) / 2, 0])
  rod(g, [-1.42, top + 0.9, -1.42], [-1.42, top + 3.0, -1.42], 0.07, 0.05, 5, 'go')
  g.at([-1.4, top + 2.45, -1.42], () => festivalFlag(g, 0.9, 0.4))

  const h = new Geo()
  rod(h, [0, -0.85, 0], [0, 0, 0], 0.26, 0.2, 7, 'goSam')
  h.at([0, -0.02, 0], () => annulusAt(h, 0.36, 0, 'dong', {}, 8))
  crossbow(h, { span: 4.3, z: 1.35, back: 0.7, sag: 0.75, bow: 'son', tip: 'dong', body: 'goSam', trim: 'dong', fat: 1.35 })
  bolt(h, 0, 0.3, 2.2, 1.35)
  h.at([0, -0.92, -0.8], () => {
    person(h, { shirt: 'cham', low: 'goSam', sash: 'vang', hands: [[0.17, 0.98, 0.34], [-0.17, 0.98, 0.5]] })
    // "nón dấu", the small round soldier's hat with a red plume
    h.at([0, HEAD_Y + 0.12, 0], () => { h.lathe([[0.42, 0], [0.4, 0.05], [0.16, 0.24], [0.06, 0.3], [0.08, 0.4], [0, 0.46]], 9, 'rom'); leaf(h, [0, 0.4, 0], [0, 0.5, -0.8], 0.5, 0.2, 'son', { droop: 0.4 }) })
  })
  return { base: g.build(), head: { geo: h.build(), pivot: [0, top + 1.02, 0] }, height: 6.4, lamps: [[0, top + 0.9, 0]], muzzle: [[0, 0.3, 2.75]] }
}

/**
 * Loa Thành: the spiral citadel of Cổ Loa in laterite, winding up to a bronze drum. On the drum sits the
 * golden turtle Kim Quy, carrying the magic double bow with its own claw for a trigger.
 */
function choi3(): BuildingModel {
  const g = new Geo(), rng = new Rng(6), turns = 2, N = 40, H = 4.2, rise = (H - 0.5) / turns
  const R = (t: number) => lerp(2.55, 1.2, t), Y = (t: number) => lerp(0.5, H, t), ang = (t: number) => t * turns * TAU + 0.62
  const foot = (t: number) => (t < 1 / turns ? 0 : Y(t) - rise)
  // a point on the outer wall: k 0 at its foot, 1 under the coping
  const at = (t: number, k: number, off = 0): V3 => polar(R(t) + (1 - k) * 0.24 + off, ang(t), lerp(foot(t), Y(t), k))
  const wall: V3[][] = [[], []], path: V3[][] = [[], []], edge: V3[] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    wall[0].push(at(t, 0)); wall[1].push(at(t, 1))
    path[0].push(polar(R(t), ang(t), Y(t))); path[1].push(polar(R(t) - 0.8, ang(t), Y(t)))
    edge.push(polar(R(t) - 0.08, ang(t), Y(t) - 0.02))
  }
  sheet(g, wall, 'datSam', { flat: false, line: 0.8 })
  sheet(g, path, 'san', { flat: false })
  // scattered darker and paler blocks give the laterite its courses
  for (let i = 0; i < 40; i++) {
    const t = (i + rng.range(0.1, 0.5)) / 40, k = [0.14, 0.4, 0.64][i % 3], w = 0.0095 * (1 + t * 0.7)
    const q = [at(t, k, 0.02), at(t + w, k, 0.02), at(t + w, k + 0.15, 0.02), at(t, k + 0.15, 0.02)]
    g.tris([...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]], i % 4 ? 'phuSa' : 'dat', { line: 0.5 })
  }
  beam(g, edge, 0.26, 0.24, 'son')
  for (let i = 0; i < 12; i++) {
    const t = (i + 0.25) / 12.2, p = polar(R(t) - 0.08, ang(t), Y(t))
    g.cyl(0.13, 0.16, 0.66, 6, 'son', { p }); g.sphere(0.2, 7, 5, 'vang', { p: add(p, [0, 0.76, 0]) })
  }
  // gate at the foot of the ramp
  g.at(polar(2.62, 0.36), () => {
    for (const s of [-1, 1]) g.cyl(0.17, 0.2, 1.35, 6, 'son', { p: [s * 0.52, 0, 0] })
    g.box(0.8, 1.15, 0.2, 'goSam', { p: [0, 0.58, -0.06] })
    beam(g, [[-0.86, 1.52, 0], [-0.45, 1.36, 0], [0.45, 1.36, 0], [0.86, 1.52, 0]], 0.42, 0.18, 'ngoi')
  }, [0, 0.36, 0])
  // the drum on top
  g.at([0, H - 0.45, 0], () => {
    g.lathe([[1.24, 0], [1.14, 0.3], [1.2, 0.55], [1.5, 0.82], [1.62, 1.0], [1.58, 1.14]], 20, 'dong')
    g.lathe([[1.58, 1.12], [1.76, 1.14], [1.76, 1.26], [1.5, 1.28]], 20, 'vang')
    annulusAt(g, 1.56, 1.26, 'dongRi', {}, 20)
    g.at([0, 1.28, 0], () => sawRing(g, 1.5, 1.2, 18, 'vang', { line: 0.6 }))
  })

  const h = new Geo()
  turtle(h, 1.16, { plate: 'vang', shell: 'dong', rim: 'dongRi', skin: 'vang' })
  h.at([0, 1.12, 0], () => {
    h.cyl(0.24, 0.42, 0.4, 8, 'son', { p: [0, -0.36, 0] })
    const f = 1.4
    beam(h, [[0, -0.12, -0.9], [0, -0.05, 0], [0, -0.05, 2.0]], t => 0.34 + 0.08 * t, 0.26, 'goSam')
    bowArms(h, { span: 3.7, z: 1.0, back: 0, sag: 0.7, bow: 'sonSam', tip: 'dong', body: 'goSam', trim: 'vang', fat: f }, [0, 0.3, -0.2])
    h.at([0, 0.12, 0], () => bowArms(h, { span: 4.8, z: 1.75, back: 0, sag: 0.95, bow: 'son', tip: 'vang', body: 'goSam', trim: 'vang', fat: f * 1.1 }, [0, 0.24, -0.1]))
    for (const x of [-0.18, 0.18]) bolt(h, x, 0.5, 2.55, 1.25)
    // drum-face shield under the prow
    h.at([0, -0.05, 2.15], () => { h.lathe([[0.6, -0.1], [0.62, 0.04], [0.48, 0.1]], 12, 'vang'); annulusAt(h, 0.48, 0.1, 'dongRi', { line: 0.7 }, 12); h.at([0, 0.11, 0], () => sun(h, 0.14, 0.44, 8, 0.14, 'vang', { line: 0.7 })) }, [Math.PI / 2 - 0.3, 0, 0])
    // Kim Quy's claw
    beam(h, [[0, 0.1, -0.66], [0, 0.42, -0.86], [0, 0.72, -0.72], [0, 0.84, -0.42]], t => 0.24 * (1 - 0.85 * t), t => 0.2 * (1 - 0.8 * t), 'linh')
  })
  return { base: g.build(), head: { geo: h.build(), pivot: [0, H + 0.82, 0] }, height: 7.0, lamps: [[0, H + 2.4, -0.5]], muzzle: [[0.18, 1.62, 3.1], [-0.18, 1.62, 3.1]] }
}

export const choiNo = (level: Level) => [choi1, choi2, choi3][level - 1]()

// ------------------------------------------------------------------ ụ thần cơ

/** Pyramid of cannon balls. */
function balls(g: Geo, r: number, rows: number, c: PalName) {
  for (let y = 0; y < rows; y++) {
    const n = rows - y
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) g.sphere(r, 7, 5, c, { p: [(i + j / 2 - (n - 1) / 2) * r * 2, r + y * r * 1.62, (j - (n - 1) / 3) * r * 1.73] })
  }
}
function wheel(g: Geo, x: number, y: number, r: number, spokes: number, c: PalName, hub: PalName) {
  for (const s of [1, -1]) g.at([s * x, y, 0], () => {
    if (spokes) {
      g.torus(r, r * 0.17, 14, 5, c, { r: [0, Math.PI / 2, 0], flat: false })
      for (let i = 0; i < spokes / 2; i++) g.box(0.12, r * 1.9, 0.14, c, { r: [(i / spokes) * TAU, 0, 0], line: 0.7 })
    } else g.cyl(r, r, 0.22, 12, c, { p: [-0.11 * -1, 0, 0], r: [0, 0, Math.PI / 2] })
    g.cyl(r * 0.26, r * 0.32, 0.36, 7, hub, { p: [s > 0 ? 0.2 : -0.2, 0, 0], r: [0, 0, (s * Math.PI) / 2] })
  })
}
/** Barrel lying along +z, breech at -b, mouth at m. `bands` are places 0..1 along it. */
function barrel(g: Geo, b: number, m: number, r0: number, r1: number, bands: number[], c: PalName, band: PalName) {
  const L = b + m, rad = (t: number) => lerp(r0, r1, t ** 0.8)
  g.at([0, 0, -b], () => {
    g.lathe([[0.001, -0.32], [0.12, -0.28], [0.13, -0.18], [r0 * 0.7, -0.1], [r0, 0], [rad(0.5), L * 0.5], [r1, L], [r1 * 0.62, L], [r1 * 0.6, L - 0.25]], 12, c)
    annulusAt(g, r1 * 0.6, L - 0.25, 'muc', {}, 10)
    for (const t of bands) g.lathe([[rad(t) * 1.02, t * L - 0.09], [rad(t) * 1.2, t * L - 0.06], [rad(t) * 1.2, t * L + 0.06], [rad(t) * 1.02, t * L + 0.09]], 12, band)
  }, [Math.PI / 2, 0, 0])
}

/** Earth bank and seven baskets of soil round a short gun on a block. */
function phao1(): BuildingModel {
  const g = new Geo(), rng = new Rng(4), n = 16, arc = 2.35
  annulusAt(g, 1.9, 0.06, 'dat', {}, 14)
  loft(g, Array.from({ length: n + 1 }, (_, i): V3[] => {
    const a = lerp(-arc, arc, i / n), k = i === 0 || i === n ? 0.35 : 1 + rng.range(-0.08, 0.08)
    return [polar(2.62, a), polar(2.2, a, 0.62 * k), polar(1.75, a, 0.6 * k), polar(1.5, a, 0)]
  }), 'datSam', { flat: true, line: 0.8 })
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.62, h = 0.8 + rng.range(-0.07, 0.07)
    g.at(polar(1.96, a, 0.3), () => {
      g.lathe([[0.4, 0], [0.47, h * 0.5], [0.45, h]], 9, 'rom')
      sawBelt(g, 0.475, h * 0.5, h * 0.36, 9, 'romSam', { line: 0.5 }); sawBelt(g, 0.475, h * 0.5, -h * 0.36, 9, 'romSam', { line: 0.5 })
      g.lathe([[0.45, h - 0.07], [0.52, h], [0.45, h + 0.08]], 9, 'romSam')
      g.lathe([[0.45, h + 0.03], [0.24, h + 0.17], [0, h + 0.2]], 9, 'coSam')
    }, [rng.range(-0.05, 0.05), a, rng.range(-0.05, 0.05)])
  }
  g.at([1.15, 0.06, -1.35], () => balls(g, 0.2, 2, 'sat'))
  g.at([-1.2, 0.06, -1.3], () => jar(g, 0.85, 'datDam', 'vai'))

  const h = new Geo()
  barrel(h, 0.95, 1.75, 0.42, 0.34, [0.04, 0.36, 0.68, 0.96], 'dong', 'vang')
  h.at([0, -0.36, 0], () => {
    beam(h, [[0, -0.28, -1.35], [0, -0.1, -0.5], [0, -0.1, 0.75]], 0.62, 0.32, 'go')
    wheel(h, 0.62, -0.12, 0.62, 0, 'goSam', 'dong')
  })
  return { base: g.build(), head: { geo: h.build(), pivot: [0, 1.32, 0] }, height: 2.0, lamps: [[-0.9, 1.6, -0.6]], muzzle: [[0, 0, 2.0]] }
}

/** Dressed stone ring with sharpened stakes; the gun has grown a dragon's head. */
function phao2(): BuildingModel {
  const g = new Geo(), rng = new Rng(8)
  annulusAt(g, 1.9, 0.08, 'san', {}, 16)
  for (let i = 0; i < 11; i++) {
    const a = ((i - 5) / 11) * TAU * 0.86, h = 0.95 + rng.range(-0.1, 0.12)
    g.at(polar(2.0, a), () => {
      loft(g, [0, 1].map(e => { const w = 0.55 - e * 0.05, d = 0.48 - e * 0.1, y = e * h; return [[-w, y, -d], [w, y, -d], [w * 1.08, y, d], [-w * 1.08, y, d]] as V3[] }), i % 2 ? 'da' : 'daSam', { flat: true })
      if (i % 2 === 0) for (const s of [-1, 1]) { rod(g, [s * 0.3, 0.1, 0.45], [s * 0.34, 1.0, 0.98], 0.11, 0.1, 6, 'go', { cap: false }); rod(g, [s * 0.34, 1.0, 0.98], [s * 0.36, 1.36, 1.2], 0.1, 0.005, 6, 'rom', { cap: false }) }
    }, [0, a, 0])
  }
  g.at([1.25, 0.08, -1.25], () => balls(g, 0.22, 3, 'sat'), [0, 0.6, 0])
  g.at([-1.3, 0.08, -1.2], () => { g.cyl(0.36, 0.36, 0.8, 9, 'go'); for (const y of [0.12, 0.6]) g.lathe([[0.37, y], [0.4, y + 0.07], [0.37, y + 0.14]], 9, 'dong') })

  const h = new Geo()
  barrel(h, 1.05, 1.6, 0.48, 0.4, [0.04, 0.3, 0.58, 0.84], 'dong', 'vang')
  h.at([0, -0.02, 1.72], () => dragonHead(h, 1.0, { skin: 'dong', mane: 'son', crest: 'vang' }))
  h.at([0, -0.42, 0], () => {
    beam(h, [[0, -0.42, -1.75], [0, -0.1, -0.6], [0, -0.1, 0.9]], 0.7, 0.34, 'go')
    wheel(h, 0.72, -0.1, 0.72, 8, 'goSam', 'dong')
  })
  return { base: g.build(), head: { geo: h.build(), pivot: [0, 1.42, 0] }, height: 2.7, lamps: [[-0.9, 1.8, -0.6]], muzzle: [[0, 0, 2.8]] }
}

/** The bastion opens like a lotus throne round a gilded gun. */
function phao3(): BuildingModel {
  const g = new Geo()
  g.lathe([[2.3, 0], [2.2, 0.26], [1.9, 0.3]], 20, 'da')
  petals(g, 10, [1.9, 0.16], [2.4, 0.6], [2.62, 1.42], 'sen', 'son', { fill: 1.02 })
  petals(g, 10, [1.62, 0.26], [1.98, 0.8], [2.1, 1.5], 'vai', 'sen', { a0: Math.PI / 10, fill: 1.02 })
  annulusAt(g, 1.9, 0.34, 'dongRi', {}, 20)
  g.at([0, 0.36, 0], () => annulus(g, 1.3, 1.5, 20, 'vang'))
  g.at([0.95, 0.36, -0.95], () => balls(g, 0.22, 3, 'sat'), [0, 0.6, 0])

  const h = new Geo()
  barrel(h, 1.2, 1.75, 0.6, 0.5, [0.03, 0.42], 'dong', 'vang')
  // lotus bands growing out of the barrel
  h.at([0, 0, 1.15], () => petals(h, 7, [0.5, 0], [0.7, -0.4], [0.66, -0.86], 'vang', 'son', { fill: 1.0 }), [Math.PI / 2, 0, 0])
  h.at([0, 0, 1.95], () => dragonHead(h, 1.3, { skin: 'vang', mane: 'son', crest: 'dong' }))
  h.at([0, -0.5, 0], () => {
    beam(h, [[0, -0.42, -1.95], [0, -0.1, -0.7], [0, -0.1, 1.05]], 0.86, 0.4, 'son')
    both(h, () => saw(h, [0.445, 0.02, -0.6], [0.445, 0.02, 0.95], [0, 0.24, 0], 5, 'vang', { line: 0.6 }))
    wheel(h, 0.88, -0.02, 0.84, 8, 'sonSam', 'vang')
  })
  return { base: g.build(), head: { geo: h.build(), pivot: [0, 1.75, 0] }, height: 3.4, lamps: [[-0.9, 2.2, -0.6]], muzzle: [[0, 0.05, 3.35]] }
}
export const thanCo = (level: Level) => [phao1, phao2, phao3][level - 1]()

// ------------------------------------------------------------------ giàn chiêng

/** Knobbed gong hanging from its rope at height `drop` above its centre, facing +z. */
function gong(g: Geo, r: number, drop: number, ph: number, seg: number) {
  const anim = (_x: number, y: number): [number, number, number, number] => [0, 0, 0.05 * (drop - y), ph]
  both(g, () => rod(g, [r * 0.4, r * 0.86, 0], [r * 0.25, drop, 0], 0.05, 0.05, 4, 'son', { cap: false, anim }))
  // lathes spin round y, so each is built lying down and tipped up
  const o = { r: [Math.PI / 2, 0, 0] as V3, anim }
  g.lathe([[r * 0.86, -r * 0.3], [r, -r * 0.06], [r * 0.94, r * 0.06]], seg, 'dong', o)
  g.lathe([[r * 0.95, r * 0.05], [r * 0.5, r * 0.09]], seg, 'vang', o)
  g.lathe([[r * 0.52, r * 0.08], [r * 0.4, r * 0.15]], seg, 'dong', o)
  g.lathe([[r * 0.41, r * 0.14], [r * 0.3, r * 0.4], [0.001, r * 0.52]], 8, 'vang', o)
}
/** Post cut and painted in the Highland manner: rings of teeth in red, black and white. */
function totem(g: Geo, p: V3, h: number, r: number, cap: PalName | null) {
  g.at(p, () => {
    g.cyl(r * 0.92, r * 1.1, h, 7, 'go')
    for (const [y, c] of [[0.2, 'giay'], [0.72, 'giay']] as [number, PalName][]) { g.cyl(r * 1.14, r * 1.14, h * 0.13, 7, c, { p: [0, h * y, 0] }); sawBelt(g, r * 1.16, h * y, h * 0.13, 6, 'son', { line: 0.4 }) }
    if (cap) g.sphere(r * 1.4, 7, 5, cap, { p: [0, h + r * 0.7, 0] })
  })
}
/** Places gongs on an arc bulging outward, so that some face you from every side. */
const arcAt = (R: number, zc: number, a: number, y = 0): V3 => { const p = polar(R, a, y); return [p[0], p[1], p[2] + zc] }
interface Rack { R: number; zc: number; y: number; beam: PalName; bh: number; sizes: number[]; low: number; k: number; seg: number }
/** Hangs the gongs edge to edge; returns the angles between them and at both ends, where posts go. */
function rack(g: Geo, o: Rack) {
  const w = o.sizes.map(r => ((r * 2 + 0.06) / o.R)), all = w.reduce((a, b) => a + b, 0), gaps = [-all / 2]
  for (const x of w) gaps.push(gaps[gaps.length - 1] + x)
  beam(g, Array.from({ length: 11 }, (_, i) => arcAt(o.R, o.zc, lerp(-all / 2, all / 2, i / 10), o.y)), o.bh, o.bh, o.beam)
  o.sizes.forEach((r, i) => { const a = (gaps[i] + gaps[i + 1]) / 2; g.at(arcAt(o.R, o.zc, a, o.low), () => gong(g, r, o.y - o.low, i * 0.9 + o.k, o.seg), [-0.14, a, 0]) })
  return gaps
}
/** Rush mat or stone the rack stands on. */
function floor(g: Geo, r: number, h: number, c: PalName, teeth: PalName, n: number) {
  g.lathe([[r, 0], [r * 0.97, h], [0.001, h + 0.02]], n, c)
  g.at([0, h + 0.03, 0], () => sawRing(g, r * 0.93, r * 0.78, n, teeth, { line: 0.5 }))
}

function gong1(): BuildingModel {
  const g = new Geo(), o: Rack = { R: 2.3, zc: -1.05, y: 2.75, beam: 'tre', bh: 0.26, sizes: [0.72, 0.96, 0.72], low: 1.45, k: 0, seg: 12 }
  floor(g, 2.3, 0.06, 'romSam', 'rom', 14)
  const [a0, a1, a2, a3] = rack(g, o)
  for (const a of [a0, a3]) g.at(arcAt(o.R, o.zc, a), () => { for (const s of [-1, 1]) bamboo(g, [0, 0, s * 0.62], [0, 3.35, -s * 0.12], 0.17, 3) }, [0, a, 0])
  for (const a of [a1, a2]) bamboo(g, arcAt(o.R, o.zc, a), arcAt(o.R, o.zc, a, 3.1), 0.16, 3)
  g.at([0, 2.95, o.R + o.zc], () => horns(g, 1.5, 'toc', 'giay'))
  g.at([-0.4, 0.05, -0.9], () => jar(g, 0.95, 'datDam', 'la'))
  return { base: g.build(), height: 3.6, lamps: [[0, 1.6, 1.9]] }
}
function gong2(): BuildingModel {
  const g = new Geo(), o: Rack = { R: 2.55, zc: -0.95, y: 3.2, beam: 'son', bh: 0.28, sizes: [0.56, 0.7, 1.02, 0.7, 0.56], low: 1.75, k: 0, seg: 12 }
  floor(g, 2.45, 0.2, 'da', 'son', 16)
  const a = rack(g, o)
  for (const i of [0, 2, 3, 5]) totem(g, arcAt(o.R, o.zc, a[i], 0.15), 3.25, 0.2, i % 5 ? null : 'dong')
  g.at([0, 3.45, o.R + o.zc], () => horns(g, 2.0, 'toc', 'giay'))
  for (const [x, z, h] of [[-0.75, -0.8, 1.05], [0.25, -1.1, 0.9]]) g.at([x, 0.2, z], () => jar(g, h, 'datDam', 'la'))
  return { base: g.build(), height: 4.4, lamps: [[0, 1.9, 2.1]] }
}
function gong3(): BuildingModel {
  const g = new Geo()
  floor(g, 2.6, 0.28, 'sonSam', 'vang', 18)
  const lo: Rack = { R: 2.62, zc: -0.45, y: 2.1, beam: 'son', bh: 0.22, sizes: [0.44, 0.5, 0.56, 0.7, 0.56, 0.5, 0.44], low: 1.12, k: 0, seg: 10 }
  const hi: Rack = { R: 2.1, zc: -0.6, y: 4.2, beam: 'son', bh: 0.28, sizes: [0.36, 0.42, 0.5, 0.84, 0.5, 0.42, 0.36], low: 3.05, k: 2, seg: 10 }
  const a = rack(g, lo), b = rack(g, hi)
  for (const i of [0, 7]) totem(g, arcAt(lo.R, lo.zc, a[i], 0.2), lo.y + 0.1, 0.17, 'vang')
  for (const i of [0, 3, 4, 7]) totem(g, arcAt(hi.R, hi.zc, b[i], 0.2), hi.y + 0.15, 0.2, i % 7 ? null : 'vang')
  g.at([0, hi.y + 0.3, hi.R + hi.zc], () => horns(g, 2.4, 'toc', 'vang'))
  for (const [x, z, h] of [[-0.75, -0.7, 1.15], [0.35, -1.1, 1.0]]) g.at([x, 0.28, z], () => jar(g, h, 'datDam', 'la'))
  return { base: g.build(), height: 5.9, lamps: [[0, 2.7, 2.4]] }
}
export const chieng = (level: Level) => [gong1, gong2, gong3][level - 1]()
