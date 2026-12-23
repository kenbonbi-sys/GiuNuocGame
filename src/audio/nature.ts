/** The world around the drum: air, water, weather, animals. Loops are folded onto themselves so they have no seam. */
import { HI, LO, Pot, dying, level } from './dsp.ts'
import { one, type Recipe, type Take } from './instruments.ts'

const loop = (p: Pot, seam: number, db: number): Take => { const a = p.eq('hp', 26).seam(seam); level([a], p.sr, db); return { ch: [a], sr: p.sr } }

/**
 * The yard of a communal house with hills across the water: a few near walls, a soft tail, and one far answer
 * from the mountains. Used as the impulse of the one shared reverb; its energy is exactly 1.
 */
const vang: Recipe = function* () {
  const ch: Float32Array[] = []
  for (const side of [0, 1]) {
    const p = new Pot(2.5, HI, 301 + side * 7), r = p.rng
    p.air(0.012, 2.4, { type: 'lp', f: 420, g: dying(0.75, 1.75, 2.4, 0.04) })
    yield
    p.air(0.012, 2.4, { type: 'bp', f: 1250, q: 0.45, g: dying(0.62, 2.0, 2.4, 0.03) })
    yield
    p.air(0.012, 1.4, { type: 'hp', f: 3400, g: dying(0.3, 0.95, 1.4, 0.02) })
    yield
    for (let i = 0; i < 9; i++) p.a[Math.round((0.009 + 0.07 * ((i + r.next()) / 9) ** 1.3) * HI)] += r.sign() * 4.2 * 0.84 ** i
    p.air(0.33 + side * 0.014, 0.34, { type: 'lp', f: 1300, g: [0, 0, 0.06, 0.17, 0.12, 0.1, 0.34, 0] })
    p.eq('lp', 7600).eq('hp', 110)
    let e = 0
    for (const v of p.a) e += v * v
    ch.push(p.a.map(v => v / Math.sqrt(e)))
    yield
  }
  return { ch, sr: HI }
}

// ---- water

/** Small waves on a stone edge. */
const nuocVo: Recipe = () => {
  const p = new Pot(8.2, LO, 311)
  for (const [t, d, g] of [[0, 2.8, 1], [1.9, 2.3, 0.6], [3.7, 3, 0.9], [5.6, 2.5, 0.7]]) {
    p.air(t, d, { f: [0, 340, d * 0.35, 620, d, 260], q: 0.8, g: [0, 0, d * 0.35, 0.5 * g, d * 0.6, 0.2 * g, d, 0] })
    p.water(t + d * 0.3, d * 0.6, 13, 420, 1900, 0.5 * g)
  }
  p.air(0, 8.2, { type: 'lp', f: 240, g: 0.16 })
  return loop(p, 1.2, -20)
}
/** The tide coming in: slow heavy swells, one leaning on the next. */
const nuocLen: Recipe = () => {
  const p = new Pot(7, LO, 312)
  p.air(0, 7, { type: 'lp', f: [0, 260, 1, 420, 2, 260, 3, 450, 4, 270, 5, 430, 6, 260, 7, 300], q: 0.8, g: [0, 0.5, 1, 1, 2, 0.5, 3, 1, 4, 0.5, 5, 1, 6, 0.5, 7, 0.6] })
  p.air(0, 7, { f: [0, 700, 1.1, 1250, 2, 720, 3.1, 1300, 4, 700, 5.1, 1200, 6, 700, 7, 760], q: 0.6, g: [0, 0.1, 1.1, 0.42, 2, 0.1, 3.1, 0.45, 4, 0.1, 5.1, 0.4, 6, 0.1, 7, 0.14] })
  p.water(0, 7, 16, 170, 620, 0.5)
  return loop(p, 1, -20)
}
/** The tide going out: gravel sucked dry, a thousand small runnels. */
const nuocXuong: Recipe = () => {
  const p = new Pot(6, LO, 313)
  p.air(0, 6, { f: [0, 2300, 1.5, 3300, 3, 2200, 4.4, 3400, 6, 2400], q: 0.55, g: 0.3 }).air(0, 6, { f: 900, q: 0.7, g: 0.16 }).chop(9, 0.35)
  p.water(0, 6, 85, 520, 3400, 0.75)
  return loop(p, 1, -20)
}
/** A dragon drinking: a long throat full of river. */
const rongHut: Recipe = function* () {
  const p = new Pot(4.6, LO, 314)
  p.air(0, 4.6, { f: [0, 520, 1.2, 760, 2.3, 540, 3.5, 800, 4.6, 560], q: 2.4, g: 1 }).air(0, 4.6, { f: [0, 1500, 2.3, 2100, 4.6, 1550], q: 1.6, g: 0.4 }).chop(11, 0.4)
  yield
  p.water(0, 4.6, 70, 150, 900, 1.3)
  yield
  p.air(0, 4.6, { type: 'lp', f: 95, q: 1.2, g: 1.5 })
  return loop(p, 0.6, -20)
}

// ---- weather

const mua: Recipe = function* () {
  const p = new Pot(4.6, HI, 321), r = p.rng
  p.air(0, 4.6, { type: 'hp', f: 1300, g: 0.16 }).air(0, 4.6, { f: 520, q: 0.5, g: 0.2 })
  yield
  // single drops on leaves and roof tiles, over the wash of all the others
  for (let i = 0; i < 1900; i++) p.ring(r.range(0, 4.59), 1500 * 4.6 ** r.next(), 0.5 * r.next() ** 3, r.range(0.005, 0.014))
  return loop(p, 0.5, -20)
}
/** Thunder: `near` tears first, far away only rolls. */
const sam = (seed: number, near: number): Recipe => function* () {
  const p = new Pot(6, LO, seed), r = p.rng
  if (near) for (let i = 0; i < 7; i++) p.air(i * 0.035 + r.range(0, 0.02), 0.16, { type: 'hp', f: 700, g: dying(near * r.range(0.5, 1), 0.2, 0.16) })
  yield
  p.air(0, 6, { type: 'lp', f: [0, 420, 0.5, 260, 3, 120, 6, 70], q: 0.6, g: [0, 0, 0.05, 1, 0.5, 0.8, 2, 0.4, 6, 0] })
  for (let i = 0; i < 13; i++) {
    const t = r.range(0.05, 3.4), d = r.range(0.35, 1.1)
    p.air(t, d, { type: 'lp', f: [0, r.range(180, 420) * (1 - t * 0.17), d, 80], q: 1, g: dying(r.range(0.7, 1.8) * (1 - t * 0.2), d * 1.3, d, r.range(0.02, 0.12)) })
    if (i % 4 === 3) yield
  }
  return one(p.eq('hp', 30).drive(1.5).done(-20, 0.8))
}

// ---- animals

/** Cu gáy, the spotted dove of every village noon: cúc cu cu... cu. */
const cuGay: Recipe = () => {
  const p = new Pot(1.5, LO, 331), h = [1, 0.1, 0.05, 0.02]
  p.tone(0, 0.17, [0, 560, 0.05, 600, 0.17, 560], [0, 0, 0.04, 0.8, 0.12, 0.7, 0.17, 0], h)
  p.mix(new Pot(0.32, LO, 337).tone(0, 0.3, [0, 585, 0.08, 625, 0.3, 575], [0, 0, 0.05, 1, 0.24, 0.8, 0.3, 0], h).chop(27, 0.5), 0.27)
  p.tone(0.8, 0.4, [0, 575, 0.1, 605, 0.4, 545], [0, 0, 0.06, 0.9, 0.25, 0.7, 0.4, 0], h)
  p.air(0, 1.3, { f: 590, q: 9, g: [0, 0, 0.05, 0.05, 1.1, 0.05, 1.3, 0] })
  return one(p.done())
}
/** Chào mào, the red-whiskered bulbul: a quick bright question. */
const chaoMao: Recipe = () => {
  const p = new Pot(0.75, HI, 332), h = [1, 0.06, 0.03]
  for (const [t, d, a, b, c, g] of [[0, 0.07, 2250, 2850, 2500, 0.7], [0.1, 0.08, 2700, 2200, 2050, 0.7], [0.215, 0.1, 2050, 2700, 2600, 0.9], [0.35, 0.2, 2500, 3250, 2350, 1]] as const) p.tone(t, d, [0, a, d * 0.45, b, d, c], [0, 0, d * 0.2, g, d * 0.7, g * 0.8, d, 0], h)
  return one(p.done())
}
/** Chích bông: a tailorbird, louder than its size. */
const chichBong: Recipe = () => {
  const p = new Pot(1.05, HI, 333)
  for (let i = 0; i < 8; i++) p.tone(i * 0.125 + p.rng.range(0, 0.008), 0.062, [0, 3300, 0.03, 4300, 0.062, 3600], [0, 0, 0.012, 0.6 + i * 0.05, 0.045, 0.6, 0.062, 0])
  return one(p.done())
}
/** Sáo sậu: a lazy sliding whistle. */
const saoSau: Recipe = () => {
  const p = new Pot(0.95, HI, 334)
  p.tone(0, 0.34, [0, 1650, 0.16, 2450, 0.34, 1900], [0, 0, 0.06, 0.8, 0.26, 0.7, 0.34, 0], [1, 0.12]).tone(0.42, 0.42, [0, 2100, 0.1, 2300, 0.42, 1350], [0, 0, 0.05, 1, 0.3, 0.6, 0.42, 0], [1, 0.12])
  return one(p.done())
}
const veSau: Recipe = () => {
  const p = new Pot(2.6, HI, 335)
  p.air(0, 2.6, { f: 4300, q: 7, g: 1 }).air(0, 2.6, { f: 5600, q: 8, g: 0.6 }).chop(94, 0.92, 2).eq('lp', 8200)
  return loop(p, 0.2, -20)
}
/** Two crickets that do not quite agree. */
const de: Recipe = () => {
  const p = new Pot(4.2, HI, 336), r = p.rng
  for (const [f, every, g, off] of [[4380, 0.56, 1, 0], [3820, 0.71, 0.55, 0.2]]) for (let t = off; t < 4; t += every * r.range(0.97, 1.03)) for (let k = 0; k < 3; k++) p.tone(t + k * 0.034, 0.022, f * r.range(0.997, 1.003), [0, 0, 0.007, g * (0.6 + k * 0.2), 0.022, 0])
  return loop(p, 0.3, -20)
}
/** Frogs after rain: a deep one, a middling one, and the small ones that rattle. */
const ech0: Recipe = () => {
  const p = new Pot(0.36, LO, 341)
  p.sing(0, 0.3, { f: [0, 118, 0.08, 152, 0.3, 104], g: [0, 0, 0.03, 1, 0.16, 0.7, 0.3, 0], mouth: t => [420 + 900 * t, 90, 900 + 1200 * t, 130, 2100, 260], tilt: 0.7, rough: 0.55, roughHz: 52 })
  return one(p.done())
}
const ech1: Recipe = () => {
  const p = new Pot(0.62, LO, 342)
  for (const [t, d] of [[0, 0.2], [0.27, 0.3]]) p.sing(t, d, { f: [0, 205, d * 0.4, 262, d, 190], g: [0, 0, 0.03, 0.9, d * 0.6, 0.8, d, 0], mouth: () => [610, 120, 1250, 160, 2500, 300], tilt: 0.9, rough: 0.6, roughHz: 64 })
  return one(p.done())
}
const nhai: Recipe = () => {
  const p = new Pot(0.75, HI, 343)
  for (let i = 0; i < 9; i++) p.knock(i * 0.071 + p.rng.range(0, 0.006), 2150, 0.5 + 0.06 * i, [[1, 1, 0.03], [1.31, 0.6, 0.022], [2.1, 0.2, 0.012]])
  return one(p.done())
}
/** Gà gáy: ò ó o ooo. */
const gaGay: Recipe = () => {
  const p = new Pot(2.35, HI, 351), m = () => [1080, 260, 1850, 320, 3050, 380, 4400, 520] as const
  const cry = (at: number, d: number, f: number[], g: number[], rough: number) => p.sing(at, d, { f, g, mouth: m, tilt: 0.62, rough, roughHz: 66, drift: 30, top: 24 })
  cry(0, 0.2, [0, 430, 0.05, 505, 0.15, 520, 0.2, 465], [0, 0, 0.02, 0.6, 0.15, 0.7, 0.2, 0], 0.2)
  cry(0.24, 0.21, [0, 560, 0.05, 690, 0.16, 715, 0.21, 640], [0, 0, 0.02, 0.8, 0.16, 0.85, 0.21, 0], 0.14)
  cry(0.49, 0.28, [0, 600, 0.06, 760, 0.21, 775, 0.28, 700], [0, 0, 0.02, 0.8, 0.22, 0.85, 0.28, 0], 0.12)
  cry(0.81, 1.45, [0, 650, 0.1, 850, 0.45, 875, 0.85, 770, 1.45, 455], [0, 0, 0.04, 1, 0.5, 1, 1, 0.5, 1.45, 0], 0.22)
  p.air(0, 2.2, { f: 2600, q: 0.8, g: [0, 0, 0.05, 0.02, 0.9, 0.05, 1.5, 0.05, 2.2, 0] })
  return one(p.done())
}

// ---- fire

/** The roar of a lance of flame, held for as long as the puffs keep coming. */
const luaPhun: Recipe = () => {
  const p = new Pot(2.9, LO, 361), r = p.rng, w: number[] = []
  for (let t = 0; t < 3; t += r.range(0.03, 0.1)) w.push(t, r.range(0.5, 1))
  p.air(0, 2.9, { type: 'lp', f: 480, q: 0.9, g: 1.3 }).air(0, 2.9, { f: 1350, q: 0.6, g: 0.5 }).air(0, 2.9, { type: 'hp', f: 3600, g: 0.1 }).gain(w)
  for (let i = 0; i < 90; i++) p.knock(r.range(0, 2.85), r.range(700, 3200), 0.7 * r.next() ** 2, [[1, 1, 0.012], [1.7, 0.6, 0.007]])
  return loop(p, 0.35, -20)
}

export const NATURE: Record<string, Recipe> = {
  vang, nuocVo, cuGay, chaoMao, chichBong, saoSau, veSau, gaGay, de, ech0, ech1, nhai, nuocLen, nuocXuong, luaPhun, mua,
  sam0: sam(322, 1.1), sam1: sam(323, 0), sam2: sam(324, 0.5), rongHut,
}
