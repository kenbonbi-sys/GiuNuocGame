/**
 * What Loa Thành sounds like: axes, walls, thousands of men, and what gets up when they are not carried in.
 * Made with the same tools as src/audio/effects.ts and brought to the same loudness; hits.ts decides how loud each one
 * plays. No screams and nothing wet: whoever falls goes down like cloth and iron, and the dead are breath, reeds and ash.
 */
import { HI, LO, Pot, dying, level } from '../../audio/dsp.ts'
import { INSTRUMENTS, HO, TRANH, one, two, type Recipe, type Take } from '../../audio/instruments.ts'
import { EFFECTS } from '../../audio/effects.ts'
import { NATURE } from '../../audio/nature.ts'

type Parts = readonly (readonly [number, number, number])[]
const WOOD: Parts = [[1, 1, 0.075], [1.58, 0.7, 0.055], [2.41, 0.5, 0.04], [3.38, 0.32, 0.028], [4.9, 0.16, 0.018]]
/** a standing tree: short, low, most of the blow is swallowed */
const TRUNK: Parts = [[1, 1, 0.1], [2.26, 0.62, 0.055], [3.87, 0.42, 0.034], [6.1, 0.26, 0.02]]
const BEAM: Parts = [[1, 1, 0.13], [1.86, 0.8, 0.09], [3.05, 0.55, 0.06], [4.9, 0.35, 0.035], [7.8, 0.2, 0.02]]
const TUBE: Parts = [[1, 1, 0.09], [2.76, 0.5, 0.045], [5.2, 0.26, 0.024], [1.62, 0.3, 0.06]]
const STONE: Parts = [[1, 1, 0.036], [1.43, 0.8, 0.03], [2.17, 0.6, 0.022], [2.93, 0.5, 0.018], [4.1, 0.3, 0.012]]
const IRON: Parts = [[1, 1, 0.3], [1.47, 0.7, 0.24], [2.09, 0.6, 0.18], [2.56, 0.5, 0.15], [3.72, 0.3, 0.1]]
const COIN: Parts = [[1, 1, 0.5], [1.006, 0.7, 0.45], [2.71, 0.42, 0.2], [5.2, 0.16, 0.08]]
/** small plates laced on leather: they tick, they do not ring */
const PLATE: Parts = [[1, 1, 0.045], [1.39, 0.7, 0.034], [2.12, 0.5, 0.024], [3.3, 0.3, 0.015]]
const long = (p: Parts, k: number): Parts => p.map(([a, b, c]) => [a, b, c * k] as const)
const click = (p: Pot, at: number, f: number, g: number) => p.air(at, 0.007, { f, q: 0.7, g: [0, 0, 0.0005, g, 0.007, 0] })
const thud = (p: Pot, at: number, a: number, b: number, d: number, g: number) => p.tone(at, d, [0, a, d * 0.35, (a + 2 * b) / 3, d, b], [0, 0, 0.003, g, d * 0.3, g * 0.6, d, 0])
/** something heavy and soft against something softer: a low thump without a ring */
const flop = (p: Pot, at: number, f: number, d: number, g: number) => p.air(at, d, { type: 'lp', f: [0, f, d, f * 0.25], q: 0.7, g: dying(g, d * 0.8, d, 0.004) })
const pot = (sec: number, sr: number, seed: number, make: (p: Pot) => unknown, tail = 0.012): Recipe => () => { const p = new Pot(sec, sr, seed); make(p); return one(p.done(-20, tail)) }
const loop = (p: Pot, seam: number): Take => { const a = p.eq('hp', 30).seam(seam); level([a], p.sr, -20); return { ch: [a], sr: p.sr } }

// ---- the hands of the first morning

/** a dry branch gives way */
const beCanh = (seed: number) => pot(0.24, HI, seed, p => {
  const r = p.rng, f = r.range(1150, 1500)
  for (const [t, g] of [[0, 0.45], [0.028 + r.range(0, 0.012), 1], [0.052 + r.range(0, 0.02), 0.35]]) { p.knock(t, f * r.range(0.9, 1.15), g, WOOD); click(p, t, 3600, g * 0.9) }
  p.air(0.03, 0.17, { f: [0, 4300, 0.17, 2600], q: 0.6, g: [0, 0, 0.02, 0.1, 0.17, 0] })
})
/** pebbles into the palm */
const nhatDa = (seed: number) => pot(0.26, HI, seed, p => {
  const r = p.rng
  for (const [t, g] of [[0, 0.8], [0.055 + r.range(0, 0.02), 1], [0.12 + r.range(0, 0.03), 0.5]]) p.knock(t, r.range(1900, 2900), g, STONE)
  flop(p, 0, 900, 0.07, 0.35)
})
/** Axe into a living tree: the bite, the trunk, a few chips. */
const chatGo = (seed: number) => pot(0.42, HI, seed, p => {
  const r = p.rng, f = r.range(168, 204)
  p.air(0, 0.045, { f: [0, 2400, 0.045, 850], q: 0.6, g: dying(3, 0.045, 0.045, 0.0008) }); click(p, 0, 4200, 1.3)
  p.knock(0.001, f, 0.8, TRUNK).knock(0.002, f * 2.6, 1.1, WOOD).knock(0.003, f * 4.3, 0.5, WOOD); thud(p, 0, 190, 112, 0.07, 0.45)
  for (let i = 0; i < 5; i++) { const t = r.range(0.04, 0.3); p.knock(t, r.range(1300, 3400), r.range(0.05, 0.2) * (1.2 - t * 2), [[1, 1, 0.02], [1.7, 0.6, 0.012], [2.9, 0.4, 0.007]]) }
})
/** The tree goes over: fibres, the rush of the crown, the ground. */
const doCay: Recipe = function* () {
  const p = new Pot(2.5, LO, 1004), r = p.rng
  p.creak(0, 0.95, [0, 12, 0.5, 34, 0.95, 120], [0, 0.35, 0.8, 1, 0.95, 0.5], 250, long(BEAM, 0.8))
  yield
  p.air(0.55, 1.1, { f: [0, 1500, 0.65, 3400, 1.1, 2200], q: 0.5, g: [0, 0, 0.62, 0.75, 0.72, 0.9, 1.1, 0] })
  thud(p, 1.24, 132, 50, 0.36, 1.1); flop(p, 1.24, 2600, 0.55, 2.4)
  for (let i = 0; i < 24; i++) p.knock(1.24 + 0.8 * r.next() ** 1.7, r.range(320, 1500), r.range(0.12, 0.5), WOOD)
  yield
  p.air(1.26, 1.1, { f: [0, 3200, 1.1, 2400], q: 0.5, g: dying(0.6, 0.9, 1.1, 0.02) })
  return one(p.done(-20, 0.25))
}
/** iron ore: the pick rings dull, with grit in it */
const ducSat = (seed: number) => pot(0.5, HI, seed, p => {
  const r = p.rng
  p.knock(0, r.range(1200, 1450), 0.7, STONE); click(p, 0, 3800, 0.9); thud(p, 0, 190, 115, 0.05, 0.6)
  p.knock(0.001, r.pick([587.3, 659.3, 698.5]), 0.55, long(IRON, 0.75), 0.004)
  for (let i = 0; i < 5; i++) p.knock(r.range(0.04, 0.24), r.range(1900, 3600), r.range(0.05, 0.16), STONE)
}, 0.06)
/** the tool is too soft: it skids off */
const truot = pot(0.36, HI, 1012, p => {
  p.knock(0, 1310, 0.8, long(PLATE, 1.6)); click(p, 0, 4600, 0.7)
  p.air(0.006, 0.17, { f: [0, 2600, 0.17, 5200], q: 2.6, g: [0, 0, 0.02, 0.32, 0.17, 0] }).knock(0.15, 700, 0.3, WOOD)
})
/** one tap of the hammer on a post */
const goBua = (seed: number) => pot(0.2, HI, seed, p => { const f = p.rng.range(470, 620); p.knock(0, f, 0.9, WOOD); click(p, 0, 3000, 0.7); thud(p, 0, 175, 125, 0.04, 0.2) })
/** A block of laterite is let down on another and shoved home. */
const xepDa = pot(0.85, LO, 1016, p => {
  const r = p.rng
  p.knock(0, 410, 1.5, long(STONE, 2.2)).knock(0.003, 690, 0.8, long(STONE, 1.6)); thud(p, 0, 150, 78, 0.12, 0.65); flop(p, 0, 2200, 0.1, 1.6)
  p.mix(new Pot(0.4, LO, 1017).air(0, 0.36, { f: [0, 620, 0.36, 880], q: 1.2, g: [0, 0, 0.08, 0.8, 0.28, 0.6, 0.36, 0] }).chop(41, 0.75, 1.5), 0.14)
  p.knock(0.52, 350, 1.3, long(STONE, 2.2)).knock(0.523, 560, 0.7, long(STONE, 1.6)); thud(p, 0.52, 135, 72, 0.1, 0.5); flop(p, 0.52, 1800, 0.08, 1.1)
  for (let i = 0; i < 8; i++) p.knock(r.range(0.05, 0.75), r.range(1100, 2800), r.range(0.05, 0.16), STONE)
}, 0.08)

// ---- blows

/** A swing that meets nothing yet: `f` is where it whistles, `d` how long. */
const vung = (f: number, d: number, q: number, seed: number, edge = 0) => pot(d + 0.03, HI, seed, p => {
  const m = d * p.rng.range(0.44, 0.54)
  p.air(0, d, { f: [0, f * 0.42, m, f, d, f * 0.5], q, g: [0, 0, m * 0.7, 0.45, m, 1, d, 0] })
  p.air(0, d, { type: 'lp', f: [0, f * 0.2, m, f * 0.42, d, f * 0.2], g: [0, 0, m, 0.7, d, 0] })
  if (edge) p.ring(m * 0.6, edge, 0.05, d * 1.2, 0.03).ring(m * 0.6, edge * 1.51, 0.03, d, 0.03)
})
/** the great sweep of a skill, twice round */
const guomQuay = pot(0.95, HI, 1031, p => {
  for (const [t, d, f, g] of [[0, 0.42, 1500, 0.8], [0.3, 0.6, 2300, 1.1]]) p.air(t, d, { f: [0, f * 0.35, d * 0.5, f, d, f * 0.4], q: 1.7, g: [0, 0, d * 0.5, g, d, 0] }).air(t, d, { type: 'lp', f: [0, 200, d * 0.5, 700, d, 180], g: [0, 0, d * 0.5, g * 0.9, d, 0] })
  p.ring(0.3, 2637, 0.07, 0.7, 0.04).ring(0.3, 3984, 0.04, 0.5, 0.04)
}, 0.05)
/** a fist, and a padded coat */
const dam = (seed: number) => pot(0.18, LO, seed, p => { thud(p, 0, 215, 96, 0.09, 0.7); flop(p, 0, 2600, 0.055, 2.2); p.air(0, 0.025, { f: 1100, q: 0.8, g: dying(1.4, 0.025, 0.025, 0.001) }).air(0.02, 0.13, { f: 1900, q: 0.6, g: dying(0.3, 0.1, 0.13, 0.01) }) })
/** the axe finds leather and lacing */
const riuTrung = (seed: number) => pot(0.34, HI, seed, p => {
  const r = p.rng
  thud(p, 0, 215, 88, 0.11, 0.75); flop(p, 0, 3400, 0.08, 2.6); p.knock(0.001, r.range(400, 520), 1, WOOD); click(p, 0, 3600, 0.8)
  for (let i = 0; i < 6; i++) p.knock(r.range(0, 0.1), r.range(1500, 3100), r.range(0.2, 0.5), PLATE)
})
/** a good blade on scale armour */
const guomTrung = (seed: number) => pot(0.42, HI, seed, p => {
  const r = p.rng, f = r.pick([1864.7, 2093, 2349.3])
  p.knock(0, f, 0.42, [[1, 0.8, 0.17], [1.52, 0.6, 0.12], [2.23, 0.45, 0.09], [2.81, 0.35, 0.07], [4.2, 0.16, 0.04]], 0.006); click(p, 0, 5200, 0.9)
  thud(p, 0, 215, 105, 0.08, 0.5); flop(p, 0, 3000, 0.07, 1.8)
  for (let i = 0; i < 4; i++) p.knock(r.range(0.01, 0.1), r.range(1600, 3000), r.range(0.06, 0.16), PLATE)
}, 0.05)
/** feet on bamboo points */
const dapChong = (seed: number) => pot(0.32, HI, seed, p => {
  const r = p.rng
  for (const [t, g] of [[0, 1], [0.035 + r.range(0, 0.02), 0.6]]) { p.knock(t, r.range(560, 760), g, TUBE); click(p, t, 3200, g * 0.6) }
  thud(p, 0.005, 190, 98, 0.08, 0.45); flop(p, 0, 2400, 0.09, 1.3)
})
/** cloth and lacquer catch */
const xeo = (seed: number) => pot(0.5, LO, seed, p => {
  p.air(0, 0.46, { f: [0, 900, 0.1, 2400, 0.46, 1300], q: 0.7, g: [0, 0, 0.05, 0.8, 0.46, 0] }).chop([0, 38, 0.46, 24], 0.65, 1.4)
  for (let i = 0; i < 12; i++) p.knock(p.rng.range(0, 0.42), p.rng.range(900, 3600), 0.5 * p.rng.next() ** 2, [[1, 1, 0.012], [1.7, 0.6, 0.007]])
}, 0.05)

// ---- arrows by the hundred, stones by the hundredweight

/** Many bows let go within a breath: one sound for all of them. */
const loatTen = (seed: number): Recipe => function* () {
  const p = new Pot(1.05, HI, seed), r = p.rng
  for (let i = 0; i < 16; i++) {
    const t = 0.24 * r.next() ** 1.25, f = r.range(135, 265), g = r.range(0.35, 0.8)
    for (let k = 1; k <= 5; k++) p.ring(t, f * k * (1 + 0.0006 * k * k), (0.5 * g) / k ** 0.8, 0.12 / k ** 0.45)
    p.knock(t, r.range(1000, 1900), 0.22 * g, WOOD).air(t + 0.008, 0.18, { f: [0, r.range(3200, 4200), 0.18, 1700], q: 1.4, g: [0, 0, 0.02, 0.17 * g, 0.18, 0] })
    if (i % 6 === 5) yield
  }
  // and all of them together on their way
  p.air(0.06, 0.95, { f: [0, 3000, 0.95, 1250], q: 0.8, g: [0, 0, 0.16, 0.34, 0.5, 0.2, 0.95, 0] })
  return one(p.done(-20, 0.1))
}
/** ...and coming down: a hiss that falls, then a patter. */
const muaTen = (seed: number): Recipe => function* () {
  const p = new Pot(1.15, HI, seed), r = p.rng
  p.air(0, 0.62, { f: [0, 1700, 0.45, 3900, 0.62, 2600], q: 1.2, g: [0, 0, 0.36, 0.42, 0.62, 0] })
  yield
  for (let i = 0; i < 22; i++) {
    const t = 0.24 + 0.62 * r.next() ** 0.9, g = r.range(0.3, 1)
    thud(p, t, 235, 108, 0.06, 0.5 * g); flop(p, t, 2600, 0.04, 0.6 * g)
    p.knock(t, r.range(420, 900), 0.3 * g, i % 3 ? WOOD : TUBE)
    if (i % 8 === 7) yield
  }
  return one(p.done(-20, 0.08))
}
/** an arrow of theirs in a post of ours: it hums for a moment */
const tenCam = (seed: number) => pot(0.34, HI, seed, p => {
  const f = p.rng.range(118, 150)
  p.knock(0, p.rng.range(620, 860), 0.8, WOOD); click(p, 0, 3600, 0.7); thud(p, 0, 210, 120, 0.05, 0.7)
  p.tone(0.004, 0.3, f, dying(0.35, 0.22, 0.3), [1, 0.6, 0.4, 0.25]).air(0, 0.03, { type: 'lp', f: 2600, g: dying(0.7, 0.03, 0.03) })
})
/** Nỏ thần: a string as thick as a wrist, a bronze bolt as long as a man. */
const noLon = pot(2, LO, 1061, p => {
  p.knock(0, 240, 1.1, long(BEAM, 1.5)).knock(0.004, 610, 0.6, WOOD); thud(p, 0, 160, 58, 0.24, 0.8); click(p, 0, 2800, 1.4)
  const s = new Pot(1.6, LO, 1062)
  for (let k = 1; k <= 16; k++) s.ring(0.004, 65.4 * k * (1 + 0.0005 * k * k), 1.1 / k ** 0.7, 0.85 / k ** 0.5)
  p.mix(s.warp(t => 1 + 0.5 * Math.exp(-t / 0.02)).drive(1.6), 0, 0.8)
  p.air(0.01, 1.1, { f: [0, 3000, 1.1, 700], q: 1.1, g: [0, 0, 0.05, 0.85, 0.4, 0.4, 1.1, 0] })
  p.ring(0.02, 587.3, 0.1, 1.5, 0.03).ring(0.02, 591.1, 0.07, 1.4, 0.03)
  p.eq('bell', 480, 0.6, 5)
}, 0.25)
/** ...going through a whole file of men */
const xuyenHang = pot(0.75, LO, 1064, p => {
  for (let i = 0; i < 5; i++) { const t = i * 0.055, g = 1 - i * 0.14; thud(p, t, 200 - i * 12, 74, 0.13, 1.1 * g); flop(p, t, 2400, 0.08, g); for (let j = 0; j < 3; j++) p.knock(t + p.rng.range(0, 0.05), p.rng.range(1300, 2700), 0.2 * g, PLATE) }
  p.air(0, 0.7, { f: [0, 2600, 0.7, 800], q: 1.3, g: [0, 0, 0.03, 0.5, 0.7, 0] })
}, 0.08)
/** The stone thrower: ropes strain, the beam flies up and is stopped. */
const mayDa = (seed: number) => pot(1.5, LO, seed, p => {
  p.creak(0, 0.26, [0, 26, 0.26, 90], [0, 0.35, 0.26, 0.7], 320, WOOD)
  p.air(0.2, 0.42, { type: 'lp', f: [0, 260, 0.24, 1100, 0.42, 420], g: [0, 0, 0.24, 1.1, 0.42, 0] })
  p.knock(0.46, 168, 1.2, long(BEAM, 1.7)).knock(0.47, 305, 0.5, long(BEAM, 1.2)); thud(p, 0.46, 135, 50, 0.3, 1.7)
  p.creak(0.55, 0.6, [0, 22, 0.6, 9], [0, 0.4, 0.6, 0.05], 300, WOOD)
  p.air(0.48, 0.8, { f: [0, 1300, 0.8, 480], q: 1.5, g: [0, 0, 0.06, 0.5, 0.8, 0] })
}, 0.12)
const daRoi = (seed: number) => pot(1.5, LO, seed, p => {
  const r = p.rng
  thud(p, 0, 140, 40, 0.42, 1.2); p.air(0, 1.1, { type: 'lp', f: [0, 3600, 0.08, 1300, 1.1, 240], g: dying(2.8, 0.8, 1.1, 0.003) }).knock(0, 290, 1.4, long(STONE, 2.4)).knock(0.012, 470, 0.9, long(STONE, 2))
  for (let i = 0; i < 24; i++) { const t = 0.03 + 0.95 * r.next() ** 1.6; p.knock(t, r.range(380, 2100), r.range(0.3, 1) * (1.1 - t * 0.6), long(STONE, 1.3)) }
  p.drive(1.5)
}, 0.2)

// ---- walls

/** a bamboo wall under axes: canes split along their length */
const nutTre = (seed: number) => pot(0.55, HI, seed, p => {
  const r = p.rng
  p.knock(0, r.range(270, 350), 1, TUBE).knock(0.004, r.range(430, 560), 0.7, TUBE); click(p, 0, 2600, 0.8); thud(p, 0, 150, 84, 0.09, 0.7)
  for (const [t, f, g] of [[0.02, 760, 0.7], [0.09, 1040, 0.55], [0.17, 1390, 0.4]]) p.creak(t, 0.09, [0, 170, 0.09, 70], [0, g, 0.09, 0.1 * g], f * r.range(0.93, 1.08), WOOD)
  for (let i = 0; i < 4; i++) p.knock(r.range(0.06, 0.42), r.range(700, 1500), r.range(0.1, 0.3), TUBE)
})
/** A stone or earthen wall cracks: a dead blow, a fissure running, grit after it. */
const nutLuy = (seed: number) => pot(0.95, LO, seed, p => {
  const r = p.rng
  thud(p, 0, 150, 66, 0.16, 0.7); flop(p, 0, 2600, 0.14, 2.6); p.knock(0, r.range(330, 430), 1.6, long(STONE, 2.4)).knock(0.006, r.range(560, 720), 1, long(STONE, 1.8))
  for (let i = 0, t = 0.02; i < 7; i++) { t += r.range(0.012, 0.05); p.knock(t, r.range(900, 2000), r.range(0.7, 1.3) * (1 - i * 0.09), STONE); click(p, t, 3400, 1.2) }
  p.mix(new Pot(0.75, LO, seed + 7).air(0, 0.7, { f: [0, 2300, 0.7, 1300], q: 0.6, g: [0, 0, 0.12, 0.6, 0.7, 0] }).chop(47, 0.8, 1.5), 0.12)
}, 0.1)
const sapLuy: Recipe = function* () {
  const p = new Pot(2.4, LO, 1081), r = p.rng
  for (const [t, g] of [[0.12, 0.9], [0.4, 1.2], [0.62, 0.8], [1, 0.45]]) { thud(p, t, 125, 44, 0.34, 0.95 * g); flop(p, t, 2400, 0.34, 2 * g) }
  yield
  for (let i = 0; i < 64; i++) { const t = 0.05 + 1.7 * r.next() ** 1.35; p.knock(t, r.range(230, 1700), r.range(0.4, 1.4) * (1.15 - t * 0.5), long(STONE, 1.9)) }
  yield
  p.air(0.1, 2.2, { type: 'lp', f: [0, 900, 0.5, 1400, 2.2, 260], g: [0, 0, 0.35, 0.9, 0.9, 0.5, 2.2, 0] }).drive(1.5)
  return one(p.done(-20, 0.4))
}

// ---- horns and voices

/** Tù và: one long low tone, then the breath doubles and it breaks up to the fifth. Rough, wide, never quite in tune. */
const tuVaDai: Recipe = function* () {
  const p = new Pot(5, LO, 1091), lo = HO, hi = HO * 1.498
  const mouth = (t: number) => { const o = Math.min(1, t / 0.6) * (t > 4 ? Math.max(0, 1 - (t - 4) / 0.9) : 1) * (t > 1.7 ? 1 : 0.78); return [300 + 150 * o, 210, 820 + 520 * o, 380, 1900 + 700 * o, 700] }
  const f = [0, lo * 0.86, 0.16, lo * 0.985, 0.5, lo, 1.62, lo * 1.004, 1.78, hi * 0.95, 1.98, hi, 3.9, hi * 1.003, 4.8, hi * 0.88]
  const g = [0, 0, 0.14, 0.45, 0.6, 0.8, 1.5, 0.74, 1.68, 0.42, 1.95, 0.95, 2.7, 1, 3.9, 0.8, 4.85, 0]
  p.sing(0, 4.9, { f, g, mouth, tilt: 0.8, drift: 18, rough: 0.33, roughHz: 24 })
  yield
  // the reed-like edge of a horn cut from the living animal, and the breath beside it
  p.sing(0.01, 4.85, { f: f.map((v, i) => (i % 2 ? v * 1.0045 : v)), g: g.map((v, i) => (i % 2 ? v * 0.4 : v)), mouth: () => [620, 260, 1500, 420, 2700, 700], tilt: 0.85, drift: 22, rough: 0.5, roughHz: 37 })
  p.air(0, 4.8, { f: 820, q: 0.8, g: [0, 0, 0.08, 0.09, 0.6, 0.05, 1.7, 0.08, 4.8, 0] })
  return one(p.done(-20, 0.2))
}
/** The horns of the invader: long metal pipes, low and flat, two of them that do not agree. */
const kenGiac: Recipe = function* () {
  const p = new Pot(3.8, LO, 1093)
  for (const [k, at, g] of [[1, 0, 1], [1.022, 0.07, 0.8]]) {
    const f = 77.8 * k
    p.sing(at, 3.6, { f: [0, f * 0.94, 0.3, f, 2.4, f * 1.003, 3.6, f * 0.93], g: [0, 0, 0.4, 0.8 * g, 1.6, g, 2.6, 0.8 * g, 3.6, 0], mouth: t => [270 + 60 * Math.min(1, t), 130, 740 + 160 * Math.min(1, t), 240, 1850, 520], tilt: 0.82, drift: 14, rough: 0.42, roughHz: 19 })
    yield
  }
  return one(p.eq('bell', 320, 0.8, 3).done(-20, 0.25))
}
/** One big man shouts an order; `k` is his size. */
const thet = (seed: number, k: number) => pot(1.25, LO, seed, p => {
  p.sing(0, 1.1, { f: [0, 128 * k, 0.12, 196 * k, 0.5, 178 * k, 1.1, 102 * k], g: [0, 0, 0.05, 0.9, 0.3, 1, 0.7, 0.6, 1.1, 0], mouth: t => [700 - 160 * t, 110, 1180 - 180 * t, 150, 2500, 240, 3300, 320], tilt: 0.62, rough: 0.42, roughHz: 41, drift: 24 })
  p.air(0, 0.95, { f: 1500, q: 0.8, g: [0, 0, 0.05, 0.14, 0.95, 0] })
}, 0.12)
/** A body of men gives tongue: from far away it is a single animal. */
const reo: Recipe = function* () {
  const l = new Pot(3.3, LO, 1101), r = new Pot(3.3, LO, 1102), q = l.rng
  for (let i = 0; i < 18; i++) {
    const v = new Pot(3.3, LO, 1110 + i), f = q.range(112, 232), at = q.range(0, 0.55), len = q.range(1.6, 2.5), pan = (i % 9) / 8, w = q.range(0.92, 1.1)
    v.sing(at, len, { f: [0, f * 0.86, 0.35, f * 1.12, len * 0.6, f * 1.05, len, f * 0.8], g: [0, 0, 0.35, 0.8, len * 0.55, 1, len, 0], mouth: () => [640 * w, 130, 1120 * w, 170, 2450 * w, 260], tilt: 0.95, drift: 34, rough: 0.3, roughHz: q.range(30, 46), top: 26 })
    for (let k = 0; k < v.a.length; k++) { l.a[k] += v.a[k] * (1 - pan * 0.7); r.a[k] += v.a[k] * (0.3 + pan * 0.7) }
    yield
  }
  for (const p of [l, r]) { p.air(0, 3, { f: 900, q: 0.6, g: [0, 0, 0.8, 0.35, 1.6, 0.3, 3, 0] }).eq('hp', 90); for (let i = 0; i < 7000; i++) p.a[p.a.length - 1 - i] *= i / 7000 }
  return two(l, r)
}
/** a horse complains */
const nguaHi = pot(1.45, HI, 1131, p => {
  p.sing(0, 1.25, { f: [0, 720, 0.14, 1210, 0.4, 1130, 0.85, 760, 1.25, 410], g: [0, 0, 0.05, 0.8, 0.35, 1, 0.85, 0.6, 1.25, 0], mouth: () => [900, 260, 1750, 340, 3100, 520], tilt: 0.75, vib: { hz: 11.5, cents: 190, from: 0.18 }, rough: 0.25, roughHz: 60, top: 18 })
  p.air(0, 0.3, { f: 2300, q: 0.7, g: [0, 0, 0.05, 0.2, 0.3, 0] }).air(1.08, 0.34, { type: 'lp', f: 1300, g: [0, 0, 0.05, 0.3, 0.34, 0] })
}, 0.08)
/** a war elephant answers the call */
const voiGam: Recipe = function* () {
  const p = new Pot(2, LO, 1133)
  p.sing(0, 1.6, { f: [0, 300, 0.12, 540, 0.5, 640, 1, 560, 1.6, 330], g: [0, 0, 0.06, 0.8, 0.45, 1, 1.1, 0.75, 1.6, 0], mouth: t => [760 + 160 * Math.sin(t * 3), 180, 1650, 300, 2900, 480], tilt: 0.5, rough: 0.5, roughHz: 62, drift: 34 })
  yield
  p.sing(0.05, 1.8, { f: [0, 52, 0.6, 66, 1.8, 44], g: [0, 0, 0.3, 0.7, 1.8, 0], mouth: () => [210, 90, 480, 130, 1200, 300], tilt: 1.1, rough: 0.4, roughHz: 13 })
  return one(p.done(-20, 0.2))
}
/** a great one draws himself up: breath, leather, plates. It is heard before every blow of his. */
const layDa = pot(0.8, LO, 1135, p => {
  p.air(0, 0.72, { f: [0, 480, 0.62, 1350, 0.72, 900], q: 2, g: [0, 0, 0.55, 1, 0.72, 0] })
  p.creak(0.05, 0.6, [0, 30, 0.6, 70], [0, 0.12, 0.6, 0.35], 520, WOOD)
  for (let i = 0; i < 9; i++) p.knock(0.1 + i * 0.062 + p.rng.range(0, 0.02), p.rng.range(1500, 2700), 0.16 + i * 0.02, PLATE)
}, 0.03)

// ---- those who fall

/** A soldier goes down: knees, shoulder, the shaft of his spear, a few plates. */
const guc = (seed: number) => pot(0.8, LO, seed, p => {
  const r = p.rng, a = r.range(0.11, 0.17)
  thud(p, 0, 165, 92, 0.08, 0.35); flop(p, 0, 1700, 0.1, 1.2); thud(p, a, 145, 68, 0.13, 0.6); flop(p, a, 2300, 0.17, 2)
  p.air(0, 0.44, { f: [0, 2100, 0.44, 1100], q: 0.5, g: [0, 0, 0.05, 0.4, a, 0.5, 0.44, 0] })
  for (let i = 0; i < 5; i++) p.knock(a + r.range(-0.03, 0.12), r.range(1500, 2900), r.range(0.12, 0.34), PLATE)
  const f = r.range(520, 690)
  for (const [t, g] of [[0.2, 0.42], [0.31, 0.26], [0.375, 0.15], [0.41, 0.08]]) p.knock(a + t, f, g, WOOD, 0.03)
}, 0.06)
/** horse and man */
const gucKy = (seed: number) => pot(1.15, LO, seed, p => {
  const r = p.rng
  for (const [t, g] of [[0, 0.6], [0.1, 0.8], [0.24, 1.3], [0.36, 0.7]]) { thud(p, t, 138, 60, 0.18, 0.65 * g); flop(p, t, 2000, 0.2, 2 * g) }
  p.air(0.05, 0.8, { f: [0, 1500, 0.8, 700], q: 0.5, g: [0, 0, 0.18, 0.7, 0.8, 0] })
  for (let i = 0; i < 12; i++) p.knock(0.1 + r.range(0, 0.55), r.range(1200, 3000), r.range(0.12, 0.4), i % 3 ? PLATE : long(IRON, 0.5))
}, 0.08)
/** a heavy shield, and the man behind it */
const gucGiap = (seed: number) => pot(1.2, LO, seed, p => {
  const r = p.rng
  thud(p, 0, 150, 70, 0.13, 0.6); flop(p, 0, 2200, 0.15, 1.8); thud(p, 0.17, 135, 62, 0.17, 0.75); flop(p, 0.17, 2600, 0.18, 2.2)
  for (let i = 0; i < 12; i++) p.knock(0.02 + 0.36 * r.next(), r.range(900, 2600), r.range(0.12, 0.34), PLATE)
  // the shield rolls round its rim before it lies still
  for (let t = 0.3, d = 0.115; t < 1.02; t += d, d *= 0.86) p.knock(t, 392, 0.34 * (1.2 - t), [[1, 1, 0.12], [1.72, 0.7, 0.08], [2.6, 0.5, 0.05]], 0.006)
}, 0.1)

// ---- the evening's work

/** a body is taken up: cloth, a strap, a breath of effort */
const nhacXac = (seed: number) => pot(0.7, LO, seed, p => {
  const r = p.rng
  for (const [t, d, g] of [[0, 0.24, 1], [0.2, 0.36, 0.75]]) p.mix(new Pot(d, LO, seed + d * 100).air(0, d, { f: [0, r.range(1300, 1900), d, 900], q: 0.55, g: [0, 0, d * 0.35, g, d, 0] }).chop(33, 0.45), t)
  flop(p, 0.42, 700, 0.16, 0.8); thud(p, 0.43, 120, 74, 0.1, 0.6)
  p.creak(0.18, 0.22, [0, 60, 0.22, 34], [0, 0.12, 0.22, 0.03], 760, WOOD)
}, 0.05)
/** The pyre takes what it is given: a soft blow of air, then the flames close over it. */
const thieuLua: Recipe = function* () {
  const p = new Pot(2.6, LO, 1171), r = p.rng
  p.air(0, 2.5, { type: 'lp', f: [0, 220, 0.28, 1500, 0.8, 760, 2.5, 260], g: [0, 0, 0.2, 1.3, 0.5, 0.8, 1.3, 0.4, 2.5, 0] }).air(0.05, 2.2, { f: [0, 700, 0.3, 2500, 2.2, 1100], q: 0.6, g: [0, 0, 0.22, 0.6, 0.7, 0.3, 2.2, 0] }).chop([0, 9, 0.5, 15, 2.5, 10], 0.45)
  yield
  thud(p, 0.1, 98, 52, 0.34, 1)
  for (let i = 0; i < 80; i++) p.knock(0.2 + 2.1 * r.next() ** 1.2, r.range(700, 3500), 0.85 * r.next() ** 2.2, [[1, 1, 0.013], [1.7, 0.6, 0.008]])
  return one(p.done(-20, 0.4))
}
/** a string of coins is let run into a bowl */
const xuNhieu = pot(1.7, HI, 1173, p => {
  const r = p.rng
  for (let i = 0; i < 22; i++) { const t = 0.95 * (i / 22) ** 1.15 + r.range(0, 0.03), g = r.range(0.3, 0.7) * (1 - i * 0.022); p.knock(t, r.pick([1174.7, 1318.5, 1568, 1760, 2093]) * r.range(0.99, 1.01), g, long(COIN, r.range(0.35, 0.8)), 0.004); click(p, t, 6000, g * 0.4) }
}, 0.2)

// ---- those who get up again

/**
 * A body stirs in the dark. Wind goes through the reeds, and there is a breath drawn in under it that is not the wind.
 * It grows out of nothing and leaves nothing behind: no blow, no cry.
 */
const xacDay = (seed: number): Recipe => function* () {
  const p = new Pot(3, LO, seed), r = p.rng, k = [0.86, 1, 1.17][(seed - 1391) / 17] ?? 1, top = [1.8, 1.45, 1.62][(seed - 1391) / 17] ?? 1.6
  p.mix(new Pot(2.9, LO, seed + 3).air(0, 2.9, { f: [0, 2300, top, 3500, 2.9, 2200], q: 1.1, g: [0, 0, top * 0.8, 0.3, top + 0.3, 0.26, 2.9, 0] }).chop([0, 5, top, 11, 2.9, 5], 0.6))
  yield
  p.air(0.15, 2.6, { f: [0, 380 * k, top, 1050 * k, 2.6, 520 * k], q: 3.6, g: [0, 0, top * 0.75, 0.8, top, 1, top + 0.18, 0.25, 2.6, 0] })
  p.air(0.15, 2.6, { f: [0, 760 * k, top, 1900 * k, 2.6, 1100 * k], q: 3, g: [0, 0, top, 0.36, top + 0.18, 0.1, 2.6, 0] })
  p.tone(0.3, 2.5, [0, 98 * k, top, 116.5 * k, 2.5, 92 * k], [0, 0, 1, 0.035, 1.7, 0.045, 2.5, 0], [1, 0.6, 0.35, 0.15])
  yield
  for (let i = 0; i < 12; i++) p.knock(r.range(0.4, 2.1), r.range(700, 1900), 0.12 * r.next(), STONE)
  return one(p.done(-20, 0.5))
}
/** a whole heap of them */
const khongDay: Recipe = function* () {
  const p = new Pot(4.4, LO, 1191), r = p.rng
  p.tone(0, 4, [0, 38, 2.2, 55, 4, 40], [0, 0, 1.6, 1, 2.8, 0.9, 4, 0], [1, 0.5, 0.3, 0.18])
  p.sing(0.3, 3.8, { f: [0, 44, 1.6, 65, 2.6, 58, 3.8, 39], g: [0, 0, 1.4, 0.9, 2.4, 1, 3.8, 0], mouth: t => [230 + 190 * Math.sin(Math.min(1, t / 3.2) * Math.PI), 80, 620 + 260 * Math.sin(Math.min(1, t / 3.2) * Math.PI), 130, 1900, 300], tilt: 1.05, rough: 0.5, roughHz: 13, drift: 28 })
  yield
  p.air(0.2, 3.9, { f: [0, 300, 2, 820, 3.9, 340], q: 2.6, g: [0, 0, 1.9, 1, 2.3, 0.6, 3.9, 0] }).air(0.4, 3.8, { f: 2800, q: 0.9, g: [0, 0, 1.8, 0.2, 3.8, 0] })
  yield
  for (let i = 0; i < 40; i++) p.knock(0.5 + 2.8 * r.next(), r.range(260, 1500), r.range(0.06, 0.28), long(STONE, 1.5))
  return one(p.done(-20, 0.6))
}
/** One of them is laid to rest: the breath goes out, and ash settles. */
const xacTan = (seed: number) => pot(1, LO, seed, p => {
  const k = p.rng.range(0.9, 1.14)
  p.air(0, 0.62, { f: [0, 1350 * k, 0.62, 360 * k], q: 2.4, g: [0, 0, 0.05, 1, 0.25, 0.5, 0.62, 0] })
  p.mix(new Pot(0.9, LO, seed + 3).air(0, 0.85, { f: [0, 3600, 0.85, 2000], q: 0.6, g: [0, 0, 0.12, 0.42, 0.85, 0] }).chop(22, 0.5))
  p.tone(0, 0.7, [0, 185 * k, 0.7, 92 * k], [0, 0, 0.06, 0.05, 0.7, 0], [1, 0.5, 0.3]); flop(p, 0.13, 1200, 0.24, 1.3); thud(p, 0.13, 125, 66, 0.12, 0.35)
}, 0.12)
const khongTan: Recipe = function* () {
  const p = new Pot(3.4, LO, 1207), r = p.rng
  p.sing(0, 2.2, { f: [0, 92, 0.4, 84, 2.2, 36], g: [0, 0, 0.15, 1, 0.9, 0.7, 2.2, 0], mouth: t => [420 - 90 * t, 100, 900 - 180 * t, 150, 2000, 300], tilt: 0.95, rough: 0.5, roughHz: 15, drift: 26 })
  yield
  for (const [t, g] of [[0.75, 1.2], [1.12, 0.8], [1.4, 0.4]]) { thud(p, t, 105, 32, 0.6, 1.9 * g); flop(p, t, 1100, 0.5, 1.2 * g) }
  yield
  for (let i = 0; i < 36; i++) p.knock(0.75 + 1.7 * r.next() ** 1.5, r.range(240, 1500), r.range(0.1, 0.4), long(STONE, 1.5))
  p.air(0.7, 2.6, { f: [0, 1900, 0.5, 2700, 2.6, 1300], q: 0.5, g: [0, 0, 0.4, 0.55, 2.6, 0] })
  return one(p.drive(1.3).done(-20, 0.6))
}
/** the ground under a giant's foot */
const buocKhong = (seed: number) => pot(1.2, LO, seed, p => {
  const r = p.rng
  thud(p, 0, 104, 36, 0.5, 1.6); p.air(0, 0.9, { type: 'lp', f: [0, 1900, 0.07, 800, 0.9, 170], g: dying(3, 0.6, 0.9, 0.006) }).ring(0, 62, 0.3, 0.6).ring(0.004, 157, 0.5, 0.25).ring(0.004, 236, 0.35, 0.18)
  for (let i = 0; i < 12; i++) p.knock(0.03 + 0.55 * r.next() ** 1.5, r.range(420, 1700), r.range(0.15, 0.5), long(STONE, 1.2))
  p.drive(1.3)
}, 0.15)
/** a curse: whispering that runs downhill */
const bua = pot(1.05, LO, 1215, p => {
  p.air(0, 0.95, { f: [0, 2900, 0.95, 1100], q: 4, g: [0, 0, 0.12, 0.9, 0.95, 0] }).air(0, 0.95, { f: [0, 1500, 0.95, 620], q: 3.5, g: [0, 0, 0.2, 0.7, 0.95, 0] }).chop(19, 0.65, 1.3)
  p.tone(0, 1, [0, 311, 1, 196], [0, 0, 0.25, 0.05, 1, 0], [1, 0, 0.5, 0, 0.3])
}, 0.1)

// ---- good news

/** a string of the zither at any pitch, taken from the band's own recordings */
function pluck(to: Pot, at: number, hz: number, g: number, store: Map<number, Float32Array>) {
  let i = 0
  for (let k = 1; k < TRANH.length; k++) if (Math.abs(Math.log(TRANH[k] / hz)) < Math.abs(Math.log(TRANH[i] / hz))) i = k
  let a = store.get(i)
  if (!a) store.set(i, (a = (INSTRUMENTS['tranh' + i]() as Take).ch[0]))
  const rate = hz / TRANH[i], i0 = Math.round(at * to.sr), n = Math.min(to.a.length - i0, Math.floor((a.length - 2) / rate))
  for (let k = 0; k < n; k++) { const p = k * rate, q = p | 0; to.a[i0 + k] += (a[q] + (a[q + 1] - a[q]) * (p - q)) * g }
}
const BAC = [0, 204, 498, 702, 906], step = (p: number) => HO * 2 * 2 ** ((BAC[((p % 5) + 5) % 5] + 1200 * Math.floor(p / 5)) / 1200)
/** Đàn tranh: [step of the mode, second, loudness], left and right of the listener by turns. */
const strum = (sec: number, seed: number, notes: readonly (readonly [number, number, number])[], more?: (l: Pot, r: Pot) => void): Recipe => function* () {
  const l = new Pot(sec, HI, seed), r = new Pot(sec, HI, seed + 1), store = new Map<number, Float32Array>()
  for (const [i, [p, t, g]] of notes.entries()) { const w = 0.5 + 0.28 * Math.sin(i * 0.9); pluck(l, t, step(p), g * (1 - w * 0.6), store); pluck(r, t + 0.004, step(p), g * (0.4 + w * 0.6), store); yield }
  more?.(l, r)
  yield
  for (const p of [l, r]) for (let i = 0, n = Math.round(HI * 0.6); i < n; i++) p.a[p.a.length - 1 - i] *= i / n
  return two(l, r)
}
/** Lên cấp: a run up the strings into a high tone, and its octave after it. */
const lenCap = strum(3.4, 1221, [[-5, 0, 0.4], [-3, 0.055, 0.42], [-2, 0.108, 0.46], [0, 0.16, 0.5], [1, 0.21, 0.55], [2, 0.26, 0.6], [3, 0.31, 0.66], [5, 0.37, 0.95], [0, 0.375, 0.5], [8, 0.86, 0.5], [10, 1.22, 0.62]])
/** a talent is learnt: three plucks, the last one stays */
const hocDuoc = strum(2.4, 1225, [[3, 0, 0.55], [5, 0.13, 0.62], [8, 0.27, 0.9], [3, 0.275, 0.4]], (l, r) => { for (const p of [l, r]) p.knock(0.27, 1762, 0.05, [[1, 1, 1.4], [2.0, 0.5, 0.8], [3.01, 0.25, 0.5]], 0.002) })
/** A general joins: the great cồng is struck once, and the zither bows to him. */
const theo: Recipe = function* () {
  const g = INSTRUMENTS.congLon() as Generator<void, Take>
  let q = g.next()
  while (!q.done) { yield; q = g.next() }
  const c = q.value, l = new Pot(6, HI, 1231), r = new Pot(6, HI, 1232), store = new Map<number, Float32Array>()
  // D, the home note, a fourth above the gong as it was cast
  for (const [ch, p] of [[c.ch[0], l], [c.ch[1], r]] as const) { const k = (c.sr / HI) * 1.3348; for (let i = 0; i < p.a.length; i++) { const x = i * k, j = x | 0; if (j + 1 >= ch.length) break; p.a[i] += (ch[j] + (ch[j + 1] - ch[j]) * (x - j)) * 1.5 } }
  yield
  for (const [i, [p, t, v]] of ([[0, 0.5, 0.5], [3, 0.74, 0.55], [5, 1, 0.8], [6, 1.62, 0.5], [5, 1.86, 0.62], [3, 2.32, 0.5], [0, 2.8, 0.6], [5, 2.81, 0.45]] as const).entries()) { const w = 0.5 + 0.3 * Math.sin(i * 1.3); pluck(l, t, step(p), v * (1 - w * 0.6), store); pluck(r, t + 0.004, step(p), v * (0.4 + w * 0.6), store); yield }
  for (const p of [l, r]) for (let i = 0, n = HI; i < n; i++) p.a[p.a.length - 1 - i] *= i / n
  return two(l, r)
}

// ---- things that go on

/** An army a few fields away: feet that never fall together, a hum of talk, iron touching iron. */
const quanXa: Recipe = function* () {
  const sec = 8.2, p = new Pot(sec, LO, 1241), r = p.rng
  p.mix(new Pot(sec, LO, 1242).air(0, sec, { type: 'lp', f: 420, g: 1 }).chop(3.4, 0.55)).mix(new Pot(sec, LO, 1243).air(0, sec, { f: 900, q: 0.6, g: 0.3 }).chop(4.1, 0.6))
  yield
  for (let i = 0; i < 150; i++) { const t = r.range(0, sec - 0.2), g = 0.6 * r.next() ** 1.5; thud(p, t, r.range(95, 150), 60, 0.09, g); flop(p, t, r.range(600, 1300), 0.07, g * 0.9) }
  yield
  for (let i = 0; i < 9; i++) {
    // nobody says anything: syllables without words
    const f = r.range(88, 158), g: number[] = [0, 0], fs: number[] = [], w = r.range(0.92, 1.1)
    for (let t = 0.05; t < sec - 0.6;) { const say = r.range(0.7, 2), end = Math.min(sec - 0.3, t + say); while (t < end) { const d = r.range(0.12, 0.24), v = r.range(0.35, 1); g.push(t, 0.1 * v, t + d * 0.4, v, t + d, 0.12 * v); fs.push(t, f * r.range(0.88, 1.2)); t += d } g.push(t + 0.05, 0); t += r.range(0.4, 1.8) }
    p.sing(0, sec, { f: fs, g: g.map((v, k) => (k % 2 ? v * 0.5 : v)), mouth: t => [(430 + 190 * Math.sin(t * 5.1 + i)) * w, 110, (1150 + 380 * Math.sin(t * 3.7 + i * 2)) * w, 170, 2500 * w, 280], tilt: 1.05, drift: 24, top: 20 })
    yield
  }
  for (let i = 0; i < 70; i++) p.knock(r.range(0, sec - 0.2), r.range(1500, 3600), 0.22 * r.next() ** 1.6, i % 4 ? PLATE : long(IRON, 0.6))
  return loop(p, 1)
}
/** The dead on the move: dragging feet, reeds, and one low note of breath after another. */
const xacXa: Recipe = function* () {
  const sec = 9.6, p = new Pot(sec, LO, 1251), r = p.rng
  p.mix(new Pot(sec, LO, 1252).air(0, sec, { f: 3000, q: 0.7, g: 0.16 }).chop(6.5, 0.7))
  for (let t = 0; t < sec - 0.6; t += r.range(0.16, 0.42)) p.air(t, r.range(0.25, 0.5), { f: [0, r.range(500, 1100), 0.4, 420], q: 0.7, g: [0, 0, 0.08, r.range(0.15, 0.45), 0.4, 0] })
  yield
  for (let i = 0; i < 9; i++) {
    const t = i * ((sec - 2) / 9) + r.range(0, 0.5), d = r.range(1.4, 2.1), k = r.range(0.8, 1.25)
    p.air(t, d, { f: [0, 420 * k, d * 0.5, 760 * k, d, 380 * k], q: 4, g: [0, 0, d * 0.45, 0.75, d, 0] })
    p.sing(t + 0.1, d, { f: [0, 66 * k, d * 0.5, 78 * k, d, 60 * k], g: [0, 0, d * 0.5, 0.34, d, 0], mouth: () => [330, 90, 780, 130, 2100, 300], tilt: 1.25, rough: 0.55, roughHz: 15, drift: 26 })
    yield
  }
  return loop(p, 1.2)
}
/** Horsemen: triplets of hooves, each horse with its own. */
const voNgua: Recipe = function* () {
  const sec = 4.6, p = new Pot(sec, LO, 1261), r = p.rng
  for (let h = 0; h < 9; h++) {
    const every = r.range(0.4, 0.47), g = r.range(0.35, 1), f = r.range(0.9, 1.15)
    for (let t = r.range(0, 0.4); t < sec - 0.3; t += every * r.range(0.97, 1.03)) for (const [d, v] of [[0, 0.7], [0.095, 0.85], [0.19, 1]]) { thud(p, t + d, 185 * f, 88, 0.055, 0.5 * g * v); flop(p, t + d, 2300 * f, 0.05, 1.5 * g * v); p.knock(t + d, 330 * f, 0.22 * g * v, WOOD) }
    if (h % 3 === 2) yield
  }
  for (let i = 0; i < 40; i++) p.knock(r.range(0, sec - 0.2), r.range(1700, 3400), 0.2 * r.next(), PLATE)
  return loop(p, 0.45)
}
/** a wooden axle that nobody greased */
const banhXe = (seed: number) => pot(1.3, LO, seed, p => {
  p.sing(0, 1.15, { f: [0, 262, 0.3, 318, 0.65, 284, 1.15, 240], g: [0, 0, 0.12, 0.2, 0.4, 0.07, 0.7, 0.18, 1.15, 0], mouth: () => [820, 160, 1900, 260, 3200, 400], tilt: 0.7, rough: 0.95, roughHz: 34, drift: 60, top: 14 })
  p.creak(0, 1.1, [0, 34, 0.35, 15, 0.7, 30, 1.1, 14], 1, 210, BEAM).creak(0.1, 0.9, [0, 60, 0.4, 28, 0.9, 50], 0.35, 640, WOOD).air(0, 1.2, { type: 'lp', f: 240, g: [0, 0, 0.2, 0.8, 1.2, 0] })
}, 0.1)
/** The fire at the heart of the village. */
const bepLua: Recipe = function* () {
  const sec = 7.4, p = new Pot(sec, HI, 1271), r = p.rng, w: number[] = []
  for (let t = 0; t < sec; t += r.range(0.08, 0.3)) w.push(t, r.range(0.45, 1))
  p.air(0, sec, { type: 'lp', f: 330, g: 0.7 }).air(0, sec, { f: 900, q: 0.5, g: 0.16 }).gain(w)
  yield
  for (let i = 0; i < 95; i++) { const t = r.range(0, sec - 0.1), g = r.next() ** 2.6; p.knock(t, r.range(900, 4200), 1.5 * g, [[1, 1, 0.012], [1.7, 0.6, 0.007], [2.9, 0.4, 0.004]]); if (g > 0.4) click(p, t, 5200, g) }
  return loop(p, 0.6)
}
/** wind in a wood */
const gioLa: Recipe = function* () {
  const sec = 9.5, p = new Pot(sec, HI, 1281)
  p.air(0, sec, { f: [0, 520, 2.5, 760, 5, 480, 7.4, 820, sec, 540], q: 0.5, g: [0, 0.35, 2.5, 0.8, 5, 0.3, 7.4, 0.9, sec, 0.36] })
  yield
  p.mix(new Pot(sec, HI, 1282).air(0, sec, { f: [0, 3800, 2.6, 4800, 5, 3600, 7.5, 5000, sec, 3800], q: 0.5, g: [0, 0.14, 2.6, 0.42, 5, 0.12, 7.5, 0.5, sec, 0.15] }).chop(13, 0.4))
  return loop(p, 1.2)
}
/** wind in bamboo: long leaves, and canes that knock and groan */
const gioTre: Recipe = function* () {
  const sec = 10.4, p = new Pot(sec, HI, 1285), r = p.rng
  p.mix(new Pot(sec, HI, 1286).air(0, sec, { f: [0, 4600, 3, 5800, 6, 4400, 8.4, 5900, sec, 4700], q: 0.6, g: [0, 0.16, 3, 0.5, 6, 0.14, 8.4, 0.46, sec, 0.16] }).chop(21, 0.45))
  yield
  p.air(0, sec, { f: 620, q: 0.5, g: [0, 0.14, 3, 0.34, 6, 0.12, 8.4, 0.34, sec, 0.14] })
  for (const c of [3, 8.4]) for (let i = 0; i < 5; i++) p.knock(c + r.range(-1.2, 1.4), r.range(260, 480), r.range(0.1, 0.4), TUBE)
  p.creak(2.3, 0.9, [0, 16, 0.5, 26, 0.9, 12], [0, 0.03, 0.5, 0.16, 0.9, 0.03], 380, TUBE).creak(7.7, 1.1, [0, 13, 0.6, 22, 1.1, 10], [0, 0.03, 0.6, 0.14, 1.1, 0.03], 330, TUBE)
  return loop(p, 1.2)
}
/** an oar dips, pulls, and comes up dripping */
const cheo = (seed: number) => pot(1.1, HI, seed, p => {
  p.air(0, 0.7, { f: [0, 620, 0.25, 1250, 0.7, 560], q: 0.7, g: [0, 0, 0.18, 0.4, 0.7, 0] })
  p.water(0.04, 0.85, 26, 300, 1700, [0, 0.3, 0.2, 1, 0.5, 0.5, 0.85, 0.1])
  p.creak(0.1, 0.35, [0, 22, 0.35, 12], [0, 0.04, 0.2, 0.12, 0.35, 0.02], 300, BEAM)
})
/** boats run up on the sand */
const thuyenCap: Recipe = function* () {
  const p = new Pot(2.6, LO, 1291), r = p.rng
  p.mix(new Pot(1.6, LO, 1292).air(0, 1.5, { f: [0, 900, 0.5, 1700, 1.5, 700], q: 0.6, g: [0, 0, 0.35, 1, 0.8, 0.8, 1.5, 0] }).chop([0, 30, 1.5, 12], 0.6), 0.25)
  p.water(0, 1.9, 60, 260, 1500, [0, 1.1, 0.8, 0.8, 1.9, 0.1])
  yield
  for (const [t, g] of [[0.75, 1], [1.05, 0.8], [1.42, 0.9], [1.6, 0.5]]) { p.knock(t, r.range(150, 210), g, long(BEAM, 1.3)); thud(p, t, 122, 56, 0.2, 0.9 * g) }
  p.creak(0.8, 0.9, [0, 28, 0.9, 12], [0, 0.4, 0.9, 0.05], 260, BEAM)
  return one(p.done(-20, 0.3))
}

// ---- the beasts of the country

/** One wolf lifts its head, a second one farther off answers a little higher. */
const soiTru: Recipe = function* () {
  const p = new Pot(3.4, LO, 1611), mouth = (): [number, number, number, number, number, number] => [470, 70, 880, 90, 2500, 260]
  p.sing(0, 2.1, { f: [0, 262, 0.35, 415, 1.3, 392, 2.1, 247], g: [0, 0, 0.2, 0.7, 1.2, 1, 2.1, 0], mouth, tilt: 1.7, drift: 14, vib: { hz: 5, cents: 14, from: 0.6 } })
  yield
  p.sing(1.05, 2.1, { f: [0, 311, 0.4, 494, 1.2, 466, 2.1, 294], g: [0, 0, 0.3, 0.3, 1.2, 0.42, 2.1, 0], mouth, tilt: 1.9, drift: 18, vib: { hz: 5.4, cents: 16, from: 0.5 } })
  p.air(0, 2.2, { f: 1300, q: 0.8, g: [0, 0, 0.4, 0.05, 1.4, 0.07, 2.2, 0] })
  return one(p.done(-20, 0.4))
}
/** Out of the chest and through the teeth. */
const gam = (seed: number, sec: number, k: number): Recipe => function* () {
  const p = new Pot(sec + 0.3, LO, seed)
  p.sing(0, sec, { f: [0, 62 * k, sec * 0.22, 104 * k, sec * 0.6, 88 * k, sec, 52 * k], g: [0, 0, sec * 0.16, 1, sec * 0.55, 0.85, sec, 0], mouth: () => [560, 160, 1050, 220, 2300, 420], tilt: 1.05, rough: 0.85, roughHz: 27, drift: 40 })
  yield
  p.mix(new Pot(sec, LO, seed + 1).air(0, sec, { f: [0, 420, sec * 0.3, 900, sec, 380], q: 0.9, g: [0, 0, sec * 0.2, 0.9, sec * 0.6, 0.6, sec, 0] }).chop([0, 30, sec, 21], 0.6), 0.7)
  p.tone(0, sec, [0, 48 * k, sec * 0.3, 70 * k, sec, 42 * k], [0, 0, sec * 0.2, 0.5, sec, 0], [1, 0.5, 0.25])
  return one(p.done(-20, 0.2))
}
/** three grunts, the last one drawn up into a squeal */
const heoKeu = pot(1.15, LO, 1631, p => {
  for (const [t, d, f, g] of [[0, 0.2, 96, 0.9], [0.27, 0.2, 104, 1], [0.55, 0.5, 118, 0.9]]) {
    p.sing(t, d, { f: [0, f, d * 0.7, f * (d > 0.3 ? 3.1 : 1.15), d, f * (d > 0.3 ? 2.2 : 0.8)], g: [0, 0, 0.03, g, d * 0.7, g * 0.8, d, 0], mouth: () => [420, 120, 1350, 200, 2600, 350], tilt: 1.1, rough: 0.8, roughHz: 34, drift: 60 })
    p.air(t, d, { f: 900, q: 0.8, g: [0, 0, 0.03, 0.4 * g, d, 0] })
  }
})
const sauKhe = pot(1.5, LO, 1641, p => {
  p.air(0, 1.3, { f: [0, 1500, 0.4, 2700, 1.3, 1100], q: 0.7, g: [0, 0, 0.12, 0.8, 0.7, 0.6, 1.3, 0] })
  p.sing(0.05, 1.2, { f: [0, 44, 0.5, 52, 1.2, 38], g: [0, 0, 0.3, 0.9, 1.2, 0], mouth: () => [300, 120, 700, 200, 1900, 400], tilt: 1.2, rough: 0.9, roughHz: 19, drift: 20 })
})
const soiNga = (seed: number) => pot(0.42, HI, seed, p => { const k = p.rng.range(0.9, 1.15); p.sing(0, 0.26, { f: [0, 520 * k, 0.05, 690 * k, 0.26, 350 * k], g: [0, 0, 0.02, 0.8, 0.26, 0], mouth: () => [600, 120, 1500, 180, 2700, 300], tilt: 1.5, drift: 50 }); flop(p, 0.2, 900, 0.16, 1.2); thud(p, 0.2, 120, 70, 0.1, 0.6) })
const heoNga = (seed: number) => pot(0.7, LO, seed, p => { const k = p.rng.range(0.9, 1.1); p.sing(0, 0.4, { f: [0, 210 * k, 0.4, 84 * k], g: [0, 0, 0.02, 0.9, 0.4, 0], mouth: () => [430, 120, 1200, 200, 2500, 350], tilt: 1.15, rough: 0.7, roughHz: 30, drift: 40 }); flop(p, 0.34, 1100, 0.25, 1.8); thud(p, 0.34, 105, 52, 0.18, 1) })

const takes = (name: string, n: number, make: (seed: number) => Recipe, seed: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [name + i, make(seed + i * 17)]))

/** What is new here, in the order it is likely to be needed. */
export const LOA: Record<string, Recipe> = {
  ...takes('beCanh', 3, beCanh, 1301), ...takes('nhatDa', 2, nhatDa, 1311), bepLua, gioLa, gioTre,
  ...takes('chatGo', 4, chatGo, 1321), doCay, ...takes('goBua', 3, goBua, 1331), truot, ...takes('dam', 3, dam, 1341), vungNhe0: vung(1500, 0.17, 1.3, 1351), vungNhe1: vung(1750, 0.15, 1.3, 1352),
  vungRiu0: vung(1250, 0.3, 1.7, 1353), vungRiu1: vung(1400, 0.27, 1.7, 1354), vungGuom0: vung(2700, 0.24, 1.9, 1355, 3322), vungGuom1: vung(3000, 0.22, 1.9, 1356, 3520),
  lenCap, tuVaDai, kenGiac, quanXa, ...takes('riuTrung', 3, riuTrung, 1361), ...takes('guc', 4, guc, 1371), ...takes('nhacXac', 3, nhacXac, 1381), thieuLua, xuNhieu,
  ...takes('xacDay', 3, xacDay, 1391), xacXa, ...takes('xacTan', 3, xacTan, 1401), ...takes('nutTre', 3, nutTre, 1411), ...takes('dapChong', 3, dapChong, 1421), hocDuoc, theo,
  ...takes('loatTen', 3, loatTen, 1431), ...takes('muaTen', 3, muaTen, 1441), ...takes('tenCam', 3, tenCam, 1451), reo, thuyenCap, ...takes('cheo', 3, cheo, 1295), voNgua, nguaHi, ...takes('gucKy', 2, gucKy, 1461), ...takes('gucGiap', 2, gucGiap, 1471),
  ...takes('guomTrung', 3, guomTrung, 1481), guomQuay, ...takes('ducSat', 3, ducSat, 1491), xepDa, ...takes('nutLuy', 3, nutLuy, 1501), sapLuy, ...takes('xeo', 2, xeo, 1511), ...takes('mayDa', 2, mayDa, 1521), ...takes('daRoi', 2, daRoi, 1531),
  khongDay, ...takes('buocKhong', 2, buocKhong, 1541), khongTan, ...takes('banhXe', 2, banhXe, 1551), soiTru, hoGam0: gam(1621, 1.7, 1), hoGam1: gam(1623, 1.4, 1.12), hoNga: gam(1625, 1.1, 0.82), heoKeu, sauKhe, ...takes('soiNga', 2, soiNga, 1651), ...takes('heoNga', 2, heoNga, 1661), bua, thet0: thet(1561, 1), thet1: thet(1562, 0.86), layDa, voiGam, noLon, xuyenHang,
}

// ---- the whole larder: the old game's sounds that are heard here too, without its sea and its monsters

const OLD = /^(go(Bam|Chon|Mo|Dong|Loi)|chatTre\d|doTre|ducDa\d|doDa|ducDong\d|catLua\d|gop|thoc|xu\d|xay|buaDe|chuong|dongCoc|laTre|bun|datLen|luaQuet|no\d|ten\d|lien\d|danhNha\d|sapNha\d|dau\d|nga|ngua|huc|choang|phao\d|noPhao\d|sung\d|noSung|hoLua|dap|phunNuoc)$/
const AIR = ['vang', 'nuocVo', 'cuGay', 'chaoMao', 'chichBong', 'saoSau', 'veSau', 'gaGay', 'de', 'ech0', 'ech1', 'nhai', 'luaPhun']
const pickFrom = (all: Record<string, Recipe>, names: string[]) => Object.fromEntries(names.map(n => [n, all[n]]))
export const ALL: Record<string, Recipe> = { ...LOA, ...pickFrom(EFFECTS, Object.keys(EFFECTS).filter(n => OLD.test(n))), ...pickFrom(NATURE, AIR), ...INSTRUMENTS }
/** the interface, the title and the first quarter of an hour of a man with empty hands */
const FIRST = [
  'vang', 'hoi', 'goBam', 'goChon', 'goMo', 'goDong', 'goLoi', 'nuocVo', 'gioLa', 'bepLua', 'beCanh0', 'beCanh1', 'nhatDa0', 'catLua0', 'catLua1', 'nhatDa1', 'beCanh2', 'chaoMao', 'cuGay', 'xay', 'buaDe', 'chuong', 'chatGo0', 'chatGo1', 'chatTre0', 'chatTre1', 'ducDa0', 'ducDa1', 'gop',
  'chatGo2', 'chatGo3', 'doCay', 'chatTre2', 'chatTre3', 'doTre', 'ducDa2', 'ducDa3', 'doDa', 'dongCoc', 'laTre', 'chichBong', 'saoSau', 'veSau', 'gioTre', 'no0', 'no1', 'no2', 'no3', 'ten0', 'ten1', 'ten2', 'ten3', 'lenCap', 'chiengLon', 'congLon', 'bau1', 'bau2', 'tuVaDai', 'trongTroi', 'cai0', 'cai1', 'caiNhe',
]
export const NAMES = [...new Set([...FIRST, ...Object.keys(ALL)])]
