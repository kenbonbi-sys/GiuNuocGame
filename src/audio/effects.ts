/**
 * What things sound like when they are struck, shot, broken, raised or drowned. One short recording each, a few
 * takes of whatever is heard often. All are brought to the same loudness here; sfx.ts decides how loud they play.
 */
import { HI, LO, Pot, dying } from './dsp.ts'
import { one, two, type Recipe } from './instruments.ts'

type Parts = readonly (readonly [number, number, number])[]
const WOOD: Parts = [[1, 1, 0.075], [1.58, 0.7, 0.055], [2.41, 0.5, 0.04], [3.38, 0.32, 0.028], [4.9, 0.16, 0.018]]
const BEAM: Parts = [[1, 1, 0.13], [1.86, 0.8, 0.09], [3.05, 0.55, 0.06], [4.9, 0.35, 0.035], [7.8, 0.2, 0.02]]
const TUBE: Parts = [[1, 1, 0.09], [2.76, 0.5, 0.045], [5.2, 0.26, 0.024], [1.62, 0.3, 0.06]]
const STONE: Parts = [[1, 1, 0.036], [1.43, 0.8, 0.03], [2.17, 0.6, 0.022], [2.93, 0.5, 0.018], [4.1, 0.3, 0.012]]
const SHELL: Parts = [[1, 1, 0.013], [1.72, 0.7, 0.01], [2.63, 0.5, 0.007]]
const IRON: Parts = [[1, 1, 0.3], [1.47, 0.7, 0.24], [2.09, 0.6, 0.18], [2.56, 0.5, 0.15], [3.72, 0.3, 0.1]]
const COIN: Parts = [[1, 1, 0.5], [1.006, 0.7, 0.45], [2.71, 0.42, 0.2], [5.2, 0.16, 0.08]]
const BELL: Parts = [[1, 1, 1], [1.004, 0.7, 0.9], [2.0, 0.55, 0.62], [2.42, 0.3, 0.5], [3.01, 0.26, 0.4], [4.2, 0.16, 0.26], [5.43, 0.1, 0.18]]
const long = (p: Parts, k: number): Parts => p.map(([a, b, c]) => [a, b, c * k] as const)
const click = (p: Pot, at: number, f: number, g: number) => p.air(at, 0.007, { f, q: 0.7, g: [0, 0, 0.0005, g, 0.007, 0] })
const thud = (p: Pot, at: number, a: number, b: number, d: number, g: number) => p.tone(at, d, [0, a, d * 0.35, (a + 2 * b) / 3, d, b], [0, 0, 0.003, g, d * 0.3, g * 0.6, d, 0])
const pot = (sec: number, sr: number, seed: number, make: (p: Pot) => unknown, tail = 0.012): Recipe => () => { const p = new Pot(sec, sr, seed); make(p); return one(p.done(-20, tail)) }

// ---- interface: a bamboo tray

const tap = (f: number) => (p: Pot, at: number, g: number) => { p.knock(at, f, g, [[1, 1, 0.05], [1.66, 0.5, 0.032], [2.73, 0.25, 0.02]], 0.004); click(p, at, f * 3, g * 0.35) }
const goBam = pot(0.12, HI, 401, p => { tap(880)(p, 0, 1); p.ring(0, 294, 0.25, 0.05) })
const goChon = pot(0.07, HI, 402, p => p.knock(0, 1320, 1, [[1, 1, 0.022], [1.7, 0.4, 0.014]], 0.004))
const goMo = pot(0.22, HI, 403, p => { tap(660)(p, 0, 0.8); tap(990)(p, 0.062, 1); p.air(0, 0.09, { f: [0, 1400, 0.09, 3000], q: 1, g: [0, 0, 0.05, 0.06, 0.09, 0] }) })
const goDong = pot(0.22, HI, 404, p => { tap(990)(p, 0, 0.8); tap(587)(p, 0.062, 1) })
/** refused: a dull double knock on something that will not open */
const goLoi = pot(0.3, LO, 405, p => { for (const [t, f, g] of [[0, 233, 1], [0.105, 208, 0.9]]) { p.knock(t, f, g, [[1, 1, 0.07], [1.9, 0.35, 0.035], [3.1, 0.15, 0.02]]); click(p, t, 900, 0.2 * g) } })

// ---- weapons

/** Nỏ: the latch, the string, the limbs, and the bolt leaving. */
const no = (seed: number) => pot(0.3, HI, seed, p => {
  const r = p.rng, f = r.range(150, 176)
  for (let k = 1; k <= 9; k++) p.ring(0.002, f * k * (1 + 0.0006 * k * k), 0.8 / k ** 0.75, 0.17 / k ** 0.45)
  p.warp(t => 1 + 0.5 * Math.exp(-t / 0.011)).drive(1.5)
  p.knock(0, 1180, 0.5, WOOD).ring(0, 94, 0.45, 0.08)
  p.air(0.008, 0.13, { f: [0, 3600, 0.13, 1500], q: 1.5, g: [0, 0, 0.014, 0.34, 0.13, 0] })
})
/** Nỏ liên châu: a dry ratchet, lighter than the single bow. */
const lien = (seed: number) => pot(0.17, HI, seed, p => {
  const f = p.rng.range(238, 272)
  for (let k = 1; k <= 6; k++) p.ring(0.004, f * k, 0.6 / k ** 0.8, 0.085 / k ** 0.4)
  p.warp(t => 1 + 0.4 * Math.exp(-t / 0.008))
  p.knock(0, 1750, 0.55, WOOD).knock(0.024, 1450, 0.3, WOOD).air(0.006, 0.075, { f: [0, 4300, 0.075, 2400], q: 1.6, g: [0, 0, 0.008, 0.26, 0.075, 0] })
})
/** Súng thần cơ: a bronze tube held in two hands. */
const sung = (seed: number) => pot(0.95, HI, seed, p => {
  p.air(0, 0.11, { type: 'hp', f: 800, g: dying(1.7, 0.1, 0.11, 0.0008) }).air(0, 0.7, { type: 'lp', f: [0, 2600, 0.12, 700, 0.7, 180], g: dying(1.5, 0.55, 0.7, 0.003) })
  thud(p, 0, 225, 62, 0.42, 1.4)
  p.knock(0.002, 523, 0.3, long(IRON, 1.1)).drive(2)
}, 0.1)
/** Ụ thần cơ: a barrel as long as a man. */
const phao = (seed: number) => pot(2.1, LO, seed, p => {
  const r = p.rng
  p.air(0, 0.14, { type: 'hp', f: 620, g: dying(1.5, 0.13, 0.14, 0.001) }).air(0, 1.9, { type: 'lp', f: [0, 2100, 0.12, 520, 0.6, 190, 1.9, 90], g: dying(1.8, 1.5, 1.9, 0.004) })
  thud(p, 0, 132, 39, 0.75, 1.9)
  p.ring(0, 78, 0.5, 0.8).knock(0.004, 220, 0.42, long(IRON, 2.2))
  for (let i = 0; i < 5; i++) p.air(0.25 + i * 0.22 + r.range(0, 0.1), 0.4, { type: 'lp', f: 170, q: 1.1, g: dying(0.6 - i * 0.1, 0.4, 0.4, 0.05) })
  p.drive(2.1)
}, 0.4)
/** Mưa nỏ thần: a falling gleam that ends in a small bell. Played along the scale, a shower of them is a tune. */
const troi = (seed: number) => pot(0.75, HI, seed, p => {
  p.knock(0.012, 1174.7, 0.8, [[1, 1, 0.5], [1.003, 0.6, 0.45], [2.0, 0.42, 0.3], [3.01, 0.2, 0.2], [4.17, 0.13, 0.12], [5.6, 0.07, 0.07]], 0.001)
  p.tone(0, 0.26, [0, 4100, 0.26, 1700], [0, 0, 0.05, 0.13, 0.18, 0.07, 0.26, 0]).air(0, 0.2, { f: [0, 6000, 0.2, 2600], q: 1.8, g: [0, 0, 0.04, 0.1, 0.2, 0] })
}, 0.1)
/** Lửa hồ ly: cold fire that hums to itself. */
const hoLua = pot(1, LO, 431, p => {
  p.air(0, 1, { f: [0, 420, 0.28, 1300, 1, 460], q: 2, g: [0, 0, 0.12, 1, 0.5, 0.5, 1, 0] }).chop(17, 0.55)
  p.tone(0, 0.95, [0, 392, 0.3, 698, 0.6, 587, 0.95, 294], [0, 0, 0.15, 0.24, 0.6, 0.16, 0.95, 0], [1, 0.3, 0.15])
}, 0.1)
const cauNuoc = pot(0.95, LO, 432, p => {
  p.tone(0, 0.5, [0, 85, 0.14, 215, 0.5, 90], [0, 0, 0.05, 1.1, 0.3, 0.5, 0.5, 0], [1, 0.3]).air(0, 0.9, { f: [0, 500, 0.2, 1500, 0.9, 500], q: 0.8, g: [0, 0, 0.08, 0.7, 0.9, 0] })
  p.water(0.02, 0.85, 120, 190, 1300, [0, 1.6, 0.85, 0.3])
}, 0.1)

// ---- blows

/** a bolt goes home */
const ten = (seed: number) => pot(0.15, HI, seed, p => {
  thud(p, 0, 250, 105, 0.08, 1)
  p.air(0, 0.06, { type: 'lp', f: [0, 2900, 0.06, 600], g: dying(1.1, 0.06, 0.06, 0.001) }).knock(0.001, p.rng.range(520, 700), 0.35, WOOD)
})
const noPhao = (seed: number) => pot(1.6, LO, seed, p => {
  const r = p.rng
  p.air(0, 1.4, { type: 'lp', f: [0, 4200, 0.09, 1100, 0.5, 340, 1.4, 150], g: dying(2, 1.1, 1.4, 0.004) })
  thud(p, 0, 140, 40, 0.6, 1.9)
  for (let i = 0; i < 22; i++) p.knock(0.06 + 0.85 * r.next() ** 1.4, r.range(320, 1700), 0.55 * r.range(0.2, 1), STONE)
  p.drive(1.8)
}, 0.3)
const noSung = pot(0.85, LO, 435, p => {
  p.air(0, 0.75, { type: 'lp', f: [0, 4600, 0.07, 1300, 0.75, 220], g: dying(1.8, 0.6, 0.75, 0.002) }); thud(p, 0, 175, 55, 0.35, 1.5)
  for (let i = 0; i < 10; i++) p.knock(0.05 + 0.4 * p.rng.next(), p.rng.range(500, 2200), 0.3, STONE)
  p.drive(1.6)
}, 0.1)
/** a telling hit: bronze on bronze */
const choang = pot(0.5, HI, 436, p => { p.knock(0, 1760, 0.8, [[1, 1, 0.36], [1.51, 0.5, 0.24], [2.74, 0.42, 0.15], [4.1, 0.2, 0.08]]); click(p, 0, 4500, 0.7) }, 0.08)
const huc = pot(0.42, LO, 437, p => { thud(p, 0, 150, 58, 0.24, 1.6); p.air(0, 0.2, { type: 'lp', f: [0, 1700, 0.2, 300], g: dying(1, 0.2, 0.2) }).knock(0, 640, 0.35, IRON.map(([a, b]) => [a, b, 0.06] as const)) })

// ---- deaths

const chetTom = (seed: number) => pot(0.26, HI, seed, p => {
  const r = p.rng
  for (let i = 0; i < 6; i++) { const t = i * 0.013 + r.range(0, 0.009); p.knock(t, r.range(1900, 3700), r.range(0.5, 1), SHELL); click(p, t, 5200, 0.35) }
  p.tone(0.01, 0.09, [0, 2500, 0.03, 2900, 0.09, 1250], [0, 0, 0.015, 0.2, 0.09, 0], [1, 0.4]).tone(0, 0.05, [0, 330, 0.05, 160], [0, 0, 0.003, 0.5, 0.05, 0])
})
const chetCua = (seed: number) => pot(0.5, HI, seed, p => {
  const r = p.rng
  for (let i = 0; i < 9; i++) { const t = 0.16 * (i / 8) ** 1.3 + r.range(0, 0.01); p.knock(t, r.range(780, 1700), r.range(0.55, 1) * (1 - i * 0.05), long(SHELL, 2.6)); click(p, t, 3300, 0.4) }
  thud(p, 0, 175, 72, 0.17, 0.9)
  p.mix(new Pot(0.3, HI, seed + 50).air(0, 0.28, { f: [0, 2100, 0.28, 900], q: 0.8, g: dying(0.6, 0.3, 0.28) }).chop(70, 0.85, 2))
})
const chetEch = pot(0.42, LO, 446, p => {
  p.sing(0, 0.22, { f: [0, 230, 0.06, 290, 0.22, 120], g: [0, 0, 0.02, 1, 0.12, 0.7, 0.22, 0], mouth: () => [560, 110, 1150, 150, 2300, 280], tilt: 0.8, rough: 0.5, roughHz: 60 })
  p.water(0.12, 0.26, 70, 300, 1500, 0.8)
})
/** a drowned breath let go */
const hoiMa = pot(1.25, LO, 447, p => {
  p.air(0, 1.2, { f: [0, 1750, 0.3, 1200, 1.2, 420], q: 3.5, g: [0, 0, 0.09, 1, 0.5, 0.5, 1.2, 0] }).air(0, 1.2, { f: [0, 3300, 1.2, 1900], q: 3, g: [0, 0, 0.09, 0.4, 1.2, 0] })
  p.tone(0, 1.2, [0, 466, 0.3, 392, 1.2, 175], [0, 0, 0.2, 0.17, 0.7, 0.09, 1.2, 0], [1, 0.2, 0.3])
}, 0.1)
const chetLuong = pot(1.7, LO, 448, p => {
  p.sing(0, 1.6, { f: [0, 150, 0.25, 205, 0.7, 150, 1.6, 52], g: [0, 0, 0.08, 1, 0.6, 0.7, 1.6, 0], mouth: t => [430 - 100 * t, 100, 1050 - 220 * t, 150, 2300, 260], tilt: 0.85, rough: 0.55, roughHz: 31 })
  p.air(0, 1.3, { type: 'hp', f: [0, 2600, 1.3, 1500], g: [0, 0, 0.08, 0.25, 1.3, 0] }).water(0.4, 1.1, 60, 170, 900, 0.8)
}, 0.2)
const chetAo = pot(0.5, LO, 449, p => {
  p.air(0, 0.42, { f: [0, 1500, 0.42, 380], q: 1.4, g: dying(1, 0.4, 0.42, 0.02) })
  p.sing(0, 0.17, { f: [0, 760, 0.07, 1180, 0.17, 640], g: [0, 0, 0.02, 0.6, 0.17, 0], mouth: () => [700, 180, 2300, 260, 3300, 400], tilt: 0.9 })
}, 0.06)
/** Hồ Tinh's last cry, a howl that comes apart */
const chetHo: Recipe = function* () {
  const p = new Pot(3, LO, 450)
  p.sing(0, 2.7, { f: [0, 520, 0.35, 1080, 0.9, 1010, 1.6, 700, 2.7, 330], g: [0, 0, 0.12, 0.9, 0.9, 1, 1.8, 0.55, 2.7, 0], mouth: t => [820 - 120 * t, 170, 1600 - 180 * t, 240, 3000, 380], tilt: 0.9, vib: { hz: 5.6, cents: 60, from: 0.8 }, rough: 0.2, roughHz: 48, top: 26 })
  yield
  p.sing(0.18, 2.4, { f: [0, 380, 0.4, 810, 1, 760, 2.4, 240], g: [0, 0, 0.2, 0.5, 1.2, 0.5, 2.4, 0], mouth: () => [700, 170, 1500, 240, 2900, 380], tilt: 1, vib: { hz: 4.7, cents: 50, from: 0.5 }, top: 26 })
  yield
  p.air(0.4, 2.4, { f: [0, 1800, 2.4, 500], q: 1.4, g: [0, 0, 0.6, 0.4, 2.4, 0] }).chop(13, 0.25)
  return one(p.done(-20, 0.4))
}
/** Mộc Tinh goes over: slow tearing, then the crown strikes */
const chetMoc: Recipe = function* () {
  const p = new Pot(4.2, LO, 451), r = p.rng
  p.creak(0, 1.75, [0, 13, 0.9, 30, 1.6, 95, 1.75, 120], [0, 0.4, 1.4, 1, 1.75, 0.6], 150, long(BEAM, 1.2))
  yield
  p.sing(0, 1.9, { f: [0, 70, 0.6, 88, 1.9, 48], g: [0, 0, 0.3, 0.7, 1.4, 0.8, 1.9, 0], mouth: () => [330, 80, 660, 100, 1700, 220], tilt: 1, rough: 0.35, roughHz: 14 })
  yield
  for (const [t, g] of [[1.85, 1.5], [2.12, 0.8]]) { thud(p, t, 105, 34, 0.7, 1.9 * g); p.air(t, 1.4, { type: 'lp', f: [0, 2600, 0.2, 700, 1.4, 170], g: dying(1.3 * g, 1.1, 1.4, 0.006) }) }
  for (let i = 0; i < 40; i++) p.knock(1.85 + 1.5 * r.next() ** 1.7, r.range(170, 1300), r.range(0.2, 0.8), WOOD)
  yield
  p.air(1.7, 2.3, { f: [0, 3600, 0.5, 2700, 2.3, 1800], q: 0.5, g: [0, 0, 0.3, 0.5, 2.3, 0] })
  return one(p.drive(1.5).done(-20, 0.5))
}
/** Ngư Tinh sinks, still calling */
const chetNgu: Recipe = function* () {
  const p = new Pot(4.4, LO, 452)
  p.sing(0, 3.7, { f: [0, 150, 0.5, 262, 1.2, 190, 2.4, 110, 3.7, 46], g: [0, 0, 0.25, 1, 1.6, 0.8, 3.7, 0], mouth: t => [520 - 70 * t, 100, 1250 - 170 * t, 180, 2200, 300], tilt: 0.95, vib: { hz: 4.2, cents: 45, from: 0.6 }, rough: 0.15, roughHz: 21 })
  yield
  p.sing(0.3, 3.2, { f: [0, 96, 0.6, 175, 1.5, 120, 3.2, 40], g: [0, 0, 0.3, 0.6, 1.6, 0.5, 3.2, 0], mouth: () => [380, 90, 900, 160, 2100, 300], tilt: 1.1, rough: 0.3, roughHz: 17 })
  yield
  p.air(0.6, 3.7, { type: 'lp', f: [0, 500, 1.2, 1500, 3.7, 260], g: [0, 0, 1.1, 0.8, 3.7, 0] }).water(0.8, 3.2, 95, 140, 1100, [0, 0.4, 1, 1.4, 3.2, 0.2])
  return one(p.done(-20, 0.6))
}

// ---- the tide's own weapons

/** Cọc Bạch Đằng: ironwood through shell and flesh */
const xien = (seed: number) => pot(0.4, HI, seed, p => {
  const r = p.rng
  p.knock(0, r.range(1050, 1300), 1, [[1, 1, 0.04], [1.6, 0.8, 0.032], [2.3, 0.6, 0.024], [3.4, 0.4, 0.016]]).knock(0.018, r.range(760, 900), 0.6, WOOD); click(p, 0, 3400, 0.8)
  p.knock(0.004, 245, 0.8, TUBE); thud(p, 0.006, 205, 82, 0.15, 1.1)
  p.water(0.04, 0.3, 60, 340, 1700, [0, 1, 0.3, 0.2])
})
/** a swimmer slaps about on mud */
const macCan = (seed: number) => pot(0.62, LO, seed, p => {
  const r = p.rng
  for (const [t, g] of [[0, 1], [0.13 + r.range(0, 0.03), 0.75], [0.27 + r.range(0, 0.03), 0.5]]) {
    p.air(t, 0.085, { type: 'lp', f: [0, 1900, 0.085, 380], q: 0.9, g: dying(1.4 * g, 0.075, 0.085, 0.002) }); thud(p, t, 160, 88, 0.07, 0.9 * g)
    p.water(t + 0.015, 0.12, 90, 380, 1500, 0.8 * g)
  }
})
/** Ễnh ương swelling: three gulps of air, each larger, the last one held */
const phinh = pot(0.85, LO, 461, p => p.sing(0, 0.82, {
  f: [0, 92, 0.16, 118, 0.2, 100, 0.4, 158, 0.45, 128, 0.82, 262], g: [0, 0, 0.04, 0.4, 0.15, 0.3, 0.2, 0.06, 0.26, 0.6, 0.4, 0.5, 0.45, 0.12, 0.52, 0.9, 0.78, 1, 0.82, 0],
  mouth: t => [400 + 330 * t, 100, 950 + 520 * t, 150, 2200, 280], tilt: 0.75, rough: 0.45, roughHz: 38,
}))
const noBung = (seed: number) => pot(1, LO, seed, p => {
  thud(p, 0, 215, 47, 0.42, 1.9); p.air(0, 0.7, { type: 'lp', f: [0, 4400, 0.06, 1200, 0.7, 240], g: dying(1.7, 0.42, 0.7, 0.002) }); click(p, 0, 1700, 1.3)
  p.drive(1.5).water(0.03, 0.75, 140, 230, 2300, [0, 1.1, 0.75, 0.15])
}, 0.1)

// ---- the village

const danhNha = (seed: number) => pot(0.42, HI, seed, p => {
  const r = p.rng
  p.knock(0, r.range(195, 235), 1, BEAM); thud(p, 0, 145, 78, 0.12, 0.8); click(p, 0, 2200, 0.5)
  for (let i = 0; i < 4; i++) p.knock(0.02 + r.range(0, 0.13), r.range(900, 2300), r.range(0.15, 0.4), WOOD)
})
const sapNha = (seed: number) => pot(1.9, LO, seed, p => {
  const r = p.rng
  p.creak(0, 0.4, [0, 30, 0.4, 110], [0, 0.4, 0.4, 0.9], 260, WOOD)
  for (let i = 0; i < 26; i++) { const t = 0.18 + 1.1 * r.next() ** 1.2; p.knock(t, r.range(140, 1100), r.range(0.3, 1) * (1.3 - t * 0.6), i % 3 ? BEAM : TUBE) }
  for (const [t, g] of [[0.32, 1], [0.62, 0.8], [0.95, 0.45]]) thud(p, t, 118, 46, 0.3, 1.4 * g)
  p.air(0.2, 1.6, { type: 'lp', f: [0, 1500, 0.4, 900, 1.6, 240], g: [0, 0, 0.18, 0.8, 0.7, 0.4, 1.6, 0] }).drive(1.5)
}, 0.3)
/** the drum itself is wounded: a cracked, choked clang that nobody can mistake */
const danhTrong = (seed: number) => pot(1.5, LO, seed, p => {
  const f = 164
  for (const [k, g, t] of [[1, 1, 0.75], [1.07, 0.8, 0.6], [1.53, 0.7, 0.5], [1.66, 0.55, 0.45], [2.31, 0.55, 0.36], [2.48, 0.4, 0.3], [3.4, 0.35, 0.22], [4.6, 0.25, 0.16], [6.1, 0.15, 0.1]] as const) p.ring(0, f * k * p.rng.range(0.99, 1.01), g * 0.6, t)
  thud(p, 0, 120, 52, 0.45, 1.6); p.air(0, 0.3, { type: 'lp', f: [0, 2300, 0.3, 300], g: dying(1.2, 0.2, 0.3) })
  p.drive(1.9)
}, 0.2)
/** Hammers, then the frame drops into its joints. */
const xay = pot(0.55, HI, 471, p => {
  for (const [t, f, g] of [[0, 520, 0.85], [0.085, 590, 0.95]]) { p.knock(t, f, g, WOOD); click(p, t, 3000, 0.5 * g); thud(p, t, 170, 110, 0.05, 0.4) }
  p.tone(0.17, 0.1, [0, 235, 0.06, 520, 0.1, 560], [0, 0, 0.005, 1, 0.05, 0.6, 0.1, 0], [1, 0.25]); thud(p, 0.17, 140, 72, 0.14, 1); p.knock(0.17, 392, 0.6, TUBE)
}, 0.05)
const buaDe = pot(1, HI, 472, p => { p.knock(0, 1174.7, 0.8, long(IRON, 1.6), 0.004); click(p, 0, 5000, 0.8); p.knock(0.19, 1174.7, 0.4, long(IRON, 1.5), 0.004); thud(p, 0, 190, 120, 0.05, 0.6) }, 0.15)
const chuong = pot(2.2, HI, 473, p => p.knock(0, 880, 0.7, long(BELL, 1.7), 0.002), 0.4)
const dongCoc = pot(0.55, LO, 474, p => { for (const [t, g] of [[0, 0.9], [0.18, 1]]) { thud(p, t, 185, 82, 0.13, 1.3 * g); p.knock(t, 330, 0.8 * g, WOOD); p.air(t, 0.05, { type: 'lp', f: 1500, g: dying(0.6, 0.05, 0.05) }) } })
const laTre = pot(0.8, HI, 475, p => { p.air(0, 0.75, { f: [0, 3600, 0.3, 5200, 0.75, 3300], q: 0.5, g: [0, 0, 0.08, 0.6, 0.2, 0.25, 0.32, 0.7, 0.75, 0] }).chop(31, 0.5); for (let i = 0; i < 4; i++) p.knock(0.05 + i * 0.12, p.rng.range(420, 640), 0.25, TUBE) }, 0.1)
const bun = pot(0.7, LO, 476, p => { p.water(0, 0.6, 75, 330, 1700, [0, 1, 0.6, 0.3]).air(0, 0.3, { type: 'lp', f: [0, 1300, 0.3, 400], g: dying(0.8, 0.25, 0.3) }) }, 0.08)

// ---- gathering

/** Bamboo rings when the blade bites: each cane its own note. */
const chatTre = (seed: number) => pot(0.28, HI, seed, p => {
  const f = p.rng.range(400, 540)
  p.air(0, 0.012, { type: 'hp', f: 1700, g: [0, 0, 0.0006, 0.9, 0.012, 0] }).knock(0, f, 1, TUBE).knock(0.002, f * 1.55, 0.35, TUBE); thud(p, 0, 190, 130, 0.04, 0.4)
})
const doTre = pot(1.25, HI, 484, p => {
  p.creak(0, 0.22, [0, 60, 0.22, 190], [0, 0.5, 0.22, 0.9], 620, WOOD)
  p.air(0.12, 0.85, { f: [0, 4300, 0.85, 2700], q: 0.5, g: [0, 0, 0.3, 0.5, 0.85, 0] })
  for (const [t, f, g] of [[0.42, 460, 1], [0.5, 610, 0.7], [0.61, 385, 0.8], [0.74, 520, 0.5], [0.86, 430, 0.35]]) p.knock(t, f, g, TUBE)
}, 0.1)
const ducDa = (seed: number) => pot(0.26, HI, seed, p => {
  const r = p.rng
  p.knock(0, r.range(1500, 2000), 0.9, STONE); click(p, 0, 4200, 1.1); thud(p, 0, 215, 130, 0.045, 0.6)
  for (let i = 0; i < 4; i++) p.knock(r.range(0.035, 0.18), r.range(2300, 4600), r.range(0.06, 0.2), STONE)
})
const doDa = pot(1.1, LO, 485, p => { const r = p.rng; for (let i = 0; i < 24; i++) { const t = 0.75 * r.next() ** 1.2; p.knock(t, r.range(300, 1700), r.range(0.3, 1) * (1 - t * 0.6), long(STONE, 1.5)); if (i % 4 === 0) thud(p, t, 165, 78, 0.09, 0.8 * (1 - t * 0.6)) } }, 0.1)
const ducDong = (seed: number) => pot(0.62, HI, seed, p => {
  p.knock(0, p.rng.range(1500, 1750), 0.6, STONE); click(p, 0, 4400, 0.8); thud(p, 0, 200, 130, 0.04, 0.4)
  p.knock(0.001, p.rng.pick([880, 988, 1174.7]), 0.5, [[1, 1, 0.42], [1.52, 0.5, 0.3], [2.76, 0.45, 0.2], [4.07, 0.25, 0.12]], 0.003)
}, 0.08)
const catLua = (seed: number) => pot(0.27, HI, seed, p => p.air(0, 0.25, { f: [0, 2200, 0.12, 5600, 0.25, 3400], q: 0.8, g: [0, 0, 0.05, 0.7, 0.1, 0.6, 0.25, 0] }).chop(62, 0.6))
/** a load dropped by the drum */
const gop = pot(0.42, LO, 488, p => { thud(p, 0, 128, 70, 0.1, 1); for (let i = 0; i < 6; i++) p.knock(0.012 + i * 0.026 + p.rng.range(0, 0.014), p.rng.range(430, 900), 0.4 - i * 0.045, TUBE) })
/** rice poured into a basket */
const thoc = pot(1.1, HI, 489, p => {
  const r = p.rng
  for (let i = 0; i < 520; i++) { const t = r.next() ** 0.8 * 1.02; p.knock(t, r.range(2400, 6200), 0.5 * r.next() * Math.sin(Math.PI * Math.min(1, t)) , SHELL) }
  p.air(0, 1.05, { f: 4600, q: 0.7, g: [0, 0, 0.3, 0.16, 0.7, 0.13, 1.05, 0] })
}, 0.1)
/** Bronze falls into the hand: two notes a fourth apart. */
const xu = (a: number, b: number, seed: number) => pot(0.95, HI, seed, p => { p.knock(0, a, 0.55, COIN, 0.002); click(p, 0, 6000, 0.3); p.knock(0.07, b, 0.6, COIN, 0.002) }, 0.15)

// ---- the ground itself

const datLen = pot(1.15, LO, 491, p => {
  const r = p.rng
  p.mix(new Pot(0.8, LO, 492).air(0, 0.75, { f: [0, 480, 0.4, 820, 0.75, 420], q: 0.8, g: [0, 0, 0.12, 0.8, 0.5, 0.6, 0.75, 0] }).chop(26, 0.7))
  for (let i = 0; i < 16; i++) p.knock(r.range(0, 0.6), r.range(260, 1200), r.range(0.2, 0.6), long(STONE, 1.4))
  thud(p, 0.45, 122, 50, 0.35, 1.7)
}, 0.1)
/** Nâng núi: rock grinding up through rock, the floor of the world, and a lid of stone set down. */
const nuiLen: Recipe = function* () {
  const p = new Pot(2.4, LO, 493), r = p.rng
  p.tone(0, 2.2, [0, 36, 0.4, 61, 0.9, 52, 2.2, 38], [0, 0, 0.07, 1.4, 0.5, 1.2, 2.2, 0], [1, 0.35, 0.15])
  p.mix(new Pot(1.2, LO, 494).air(0, 1.1, { f: [0, 230, 0.45, 760, 1.1, 340], q: 0.9, g: [0, 0, 0.05, 1.5, 0.45, 1.3, 1.1, 0] }).chop([0, 34, 1.1, 15], 0.75))
  yield
  for (let i = 0; i < 46; i++) { const t = 0.95 * r.next() ** 1.2; p.knock(t, r.range(170, 1400), r.range(0.25, 0.9) * (1.1 - t * 0.6), long(STONE, 1.7)) }
  yield
  thud(p, 0.13, 150, 50, 0.4, 1.8); thud(p, 0.5, 112, 40, 0.8, 2.1)
  p.air(0.5, 1.2, { type: 'lp', f: [0, 1700, 0.2, 420, 1.2, 130], g: dying(1.2, 1, 1.2, 0.005) })
  return one(p.drive(1.8).done(-20, 0.4))
}

// ---- gifts of the gods

/** Thần Kim Quy draws the bow: wood groans, a light climbs, and at 0.45 s it is let go */
const giaiNo = pot(1.5, HI, 501, p => {
  p.creak(0, 0.4, [0, 34, 0.4, 120], [0, 0.3, 0.4, 0.9], 430, WOOD)
  p.tone(0, 0.45, [0, 294, 0.45, 1174.7], [0, 0, 0.35, 0.22, 0.45, 0], [1, 0.5, 0.3, 0.2])
  const s = new Pot(1, HI, 502)
  for (let k = 1; k <= 12; k++) s.ring(0, 73.4 * k * (1 + 0.0004 * k * k), 1.2 / k ** 0.7, 0.75 / k ** 0.5)
  p.mix(s.warp(t => 1 + 0.45 * Math.exp(-t / 0.018)), 0.45); p.knock(0.45, 900, 0.7, WOOD)
  p.air(0.45, 0.7, { f: [0, 1100, 0.5, 5200, 0.7, 6000], q: 1.2, g: [0, 0, 0.04, 0.8, 0.7, 0] })
}, 0.15)
/** Xích: link after link is forged, each a step higher, and at 0.55 s the last one locks */
const renXich = pot(1.7, HI, 503, p => {
  const r = p.rng, link: Parts = [[1, 1, 0.12], [1.34, 0.7, 0.09], [2.21, 0.5, 0.06], [3.43, 0.35, 0.04]]
  for (let i = 0; i < 9; i++) { const t = 0.55 * (i / 9) ** 0.85; p.knock(t, 587.3 * 2 ** (i / 7), 0.45 + i * 0.05, link, 0.006); click(p, t, 5200, 0.4); thud(p, t, 210, 140, 0.035, 0.3) }
  p.knock(0.55, 587.3, 1.1, long(IRON, 2.6), 0.002).knock(0.55, 880, 0.7, long(IRON, 2), 0.002); click(p, 0.55, 4000, 1.2); thud(p, 0.55, 150, 55, 0.4, 1.4)
  for (let i = 0; i < 12; i++) p.knock(0.62 + r.range(0, 0.6), r.range(1700, 3600), r.range(0.05, 0.16), link)
}, 0.3)
/** The chains strain for three seconds: bowed bronze climbing an octave, shaking faster and faster */
const cangXich: Recipe = function* () {
  const p = new Pot(3, LO, 504), r = p.rng
  for (const [k, g] of [[1, 1], [1.498, 0.6], [2.01, 0.55], [2.76, 0.3], [4.07, 0.18]]) { const d = r.range(0.997, 1.003); p.tone(0, 2.98, [0, 146.8 * k * d, 1, 164.8 * k * d, 2.2, 220 * k * d, 2.98, 293.7 * k * d], [0, 0, 0.3, 0.25 * g, 2, 0.6 * g, 2.92, 1.1 * g, 2.98, 0], [1, 0.4, 0.25, 0.12]); yield }
  p.chop([0, 5, 2, 11, 2.98, 21], 0.6)
  for (let t = 0.3; t < 2.95; t += 0.28 - t * 0.075) p.knock(t, r.range(900, 1500) * (1 + t * 0.35), 0.15 + t * 0.12, [[1, 1, 0.09], [1.34, 0.7, 0.07], [2.21, 0.5, 0.05]])
  return one(p.done(-20, 0.03))
}
/** ...and the star of the drum bursts: bronze bells of the whole scale at once, and sparks falling */
const saoNo: Recipe = function* () {
  const l = new Pot(3, HI, 505), r = new Pot(3, HI, 506), q = l.rng
  for (const [i, f] of [293.7, 440, 587.3, 783.9, 880, 1174.7, 1318.5, 1760].entries()) {
    const a = i % 2 ? l : r, b = i % 2 ? r : l, g = 0.75 / (1 + i * 0.13)
    a.knock(i * 0.012, f, g, long(BELL, 2.2 - i * 0.16), 0.002); b.knock(i * 0.012 + 0.004, f * 1.0015, g * 0.6, long(BELL, 2.2 - i * 0.16), 0.002)
    yield
  }
  for (let i = 0; i < 90; i++) { const t = 0.04 + 1.7 * q.next() ** 1.6; (q.chance(0.5) ? l : r).ring(t, 2349 * 2 ** (q.int(0, 9) / 5) * q.range(0.995, 1.005), 0.2 * q.next() * (1.6 - t * 0.7), q.range(0.08, 0.3)) }
  yield
  for (const p of [l, r]) { thud(p, 0, 160, 38, 0.8, 2.2); p.air(0, 0.9, { type: 'lp', f: [0, 7000, 0.1, 2400, 0.9, 300], g: dying(1.4, 0.7, 0.9, 0.002) }); p.eq('hp', 26) }
  yield
  for (const p of [l, r]) for (let i = 0; i < 9000; i++) p.a[p.a.length - 1 - i] *= i / 9000
  return two(l, r)
}
/** Lạc Long Quân's dragon answers: old, warm, enormous */
const rongGam: Recipe = function* () {
  const p = new Pot(3, LO, 507)
  p.sing(0, 2.8, { f: [0, 73, 0.35, 104, 1.1, 117, 1.9, 98, 2.8, 58], g: [0, 0, 0.25, 0.8, 0.9, 1, 2, 0.6, 2.8, 0], mouth: t => [330 + 260 * Math.sin(Math.min(1, t / 2.6) * Math.PI), 100, 850 + 420 * Math.sin(Math.min(1, t / 2.6) * Math.PI), 150, 2250, 260, 3200, 380], tilt: 0.85, rough: 0.4, roughHz: 23, vib: { hz: 4, cents: 25, from: 0.8 } })
  yield
  p.sing(0.05, 2.6, { f: [0, 110, 0.35, 156, 1.1, 175, 1.9, 147, 2.6, 88], g: [0, 0, 0.3, 0.35, 1, 0.45, 2.6, 0], mouth: () => [560, 120, 1200, 160, 2400, 260], tilt: 1, vib: { hz: 4.4, cents: 30, from: 0.6 } })
  p.air(0, 2.6, { f: [0, 380, 0.9, 900, 2.6, 330], q: 0.8, g: [0, 0, 0.5, 0.3, 2.6, 0] })
  return one(p.done(-20, 0.4))
}

// ---- voices in the dark

/** Hồ Tinh laughs */
const hoCuoi: Recipe = () => {
  const p = new Pot(1.75, LO, 511), r = p.rng
  let t = 0
  for (let i = 0; i < 8; i++) {
    const f = 560 * [1, 1.12, 1.26, 1.42, 1.5, 1.34, 1.16, 0.94][i], d = 0.1 + i * 0.006
    p.sing(t, d, { f: [0, f * 0.86, 0.025, f * 1.12, d, f * 0.8], g: [0, 0, 0.012, 0.8, d * 0.6, 0.55, d, 0], mouth: () => [470, 110, 2150, 230, 3000, 300, 4200, 500], tilt: 0.8, drift: 30, rough: 0.12, roughHz: 70 })
    p.air(t, d + 0.03, { f: 2500, q: 1.3, g: [0, 0, 0.01, 0.12, d, 0.05, d + 0.03, 0] })
    t += d + 0.032 + i * 0.004 + r.range(0, 0.008)
  }
  p.sing(t - 0.02, 0.5, { f: [0, 235, 0.12, 205, 0.5, 120], g: [0, 0, 0.05, 0.75, 0.3, 0.5, 0.5, 0], mouth: () => [560, 130, 1400, 180, 2700, 280], tilt: 0.8, rough: 0.7, roughHz: 36 })
  return one(p.done(-20, 0.05))
}
/** Mộc Tinh groans: a thousand rings of wood shifting, and something breathing inside */
const mocRen: Recipe = function* () {
  const p = new Pot(3.3, LO, 512)
  p.creak(0, 2.7, [0, 15, 0.7, 36, 1.4, 19, 2.1, 42, 2.7, 17], [0, 0.2, 0.7, 1, 1.4, 0.5, 2.1, 0.9, 2.7, 0.2], 138, long(BEAM, 1.3))
  yield
  p.sing(0.1, 3, { f: [0, 46, 0.7, 62, 1.7, 55, 3, 37], g: [0, 0, 0.5, 1.1, 1.8, 1.2, 3, 0], mouth: t => [270 + 70 * Math.sin(t * 2), 70, 600 + 90 * Math.sin(t * 1.4), 90, 1600, 200, 2600, 300], tilt: 0.9, rough: 0.4, roughHz: 12, drift: 30 })
  return one(p.done(-20, 0.4))
}
/** Ngư Tinh calls from under the sea */
const nguGoi: Recipe = function* () {
  const p = new Pot(3.8, LO, 513), mouth = (t: number) => { const o = Math.sin(Math.min(1, t / 3.2) * Math.PI); return [250 + 330 * o, 90, 700 + 700 * o, 170, 2100, 280] }
  p.sing(0, 3.5, { f: [0, 62, 0.55, 138, 1.3, 175, 2.1, 98, 3.5, 49], g: [0, 0, 0.35, 0.8, 1.3, 1, 2.4, 0.6, 3.5, 0], mouth, tilt: 0.95, vib: { hz: 4.6, cents: 40, from: 0.9 }, rough: 0.18, roughHz: 19, drift: 22 })
  yield
  p.sing(0.12, 3.2, { f: [0, 93, 0.55, 206, 1.3, 260, 2.1, 146, 3.2, 74], g: [0, 0, 0.4, 0.3, 1.2, 0.42, 3.2, 0], mouth, tilt: 1.05, vib: { hz: 5.1, cents: 45, from: 0.8 }, drift: 26 })
  yield
  p.air(0, 3.6, { type: 'lp', f: [0, 200, 1.4, 620, 3.6, 160], g: [0, 0, 1.2, 0.5, 3.6, 0] }).water(0.2, 3, 30, 120, 600, 0.7)
  return one(p.done(-20, 0.5))
}
/** Ma da comes up through wet ground: a breath drawn in */
const maHien = pot(1.35, LO, 514, p => {
  p.air(0, 0.95, { f: [0, 520, 0.95, 2000], q: 3.2, g: [0, 0, 0.5, 0.3, 0.88, 1, 0.95, 0] }).air(0.97, 0.36, { f: [0, 1250, 0.36, 700], q: 2.4, g: [0, 0, 0.05, 0.4, 0.36, 0] })
  p.tone(0.1, 1.1, [0, 294, 0.8, 415, 1.1, 392], [0, 0, 0.7, 0.13, 1.1, 0], [1, 0, 0.35]).water(0.1, 0.8, 26, 260, 900, 0.7)
}, 0.08)

// ---- blows of the great ones

const can = pot(0.75, LO, 521, p => {
  p.knock(0, 1250, 1, WOOD).knock(0.012, 980, 0.7, WOOD); click(p, 0, 3200, 1); thud(p, 0, 190, 80, 0.12, 1)
  p.sing(0.02, 0.62, { f: [0, 230, 0.12, 270, 0.62, 130], g: [0, 0, 0.03, 0.9, 0.35, 0.6, 0.62, 0], mouth: () => [650, 140, 1550, 200, 2700, 300], tilt: 0.7, rough: 0.75, roughHz: 40 })
}, 0.06)
/** one fox becomes five */
const phanThan = pot(1.5, LO, 522, p => {
  for (let i = 0; i < 4; i++) p.sing(0.05 + i * 0.09, 0.95 - i * 0.09, { f: [0, 392, 0.5, 392 * 2 ** ((i * 4 - 5) / 12), 0.95, 392 * 2 ** ((i * 6 - 9) / 12)], g: [0, 0, 0.12, 0.6, 0.95, 0], mouth: () => [500, 120, 2100, 240, 3000, 320], tilt: 1, vib: { hz: 7 + i * 0.7, cents: 45 } })
  p.air(0, 1.4, { f: [0, 700, 0.35, 3200, 1.4, 900], q: 1.4, g: [0, 0, 0.2, 0.7, 1.4, 0] })
}, 0.2)
/** Mộc Tinh brings both fists down */
const dap: Recipe = function* () {
  const p = new Pot(2.6, LO, 523), r = p.rng
  thud(p, 0, 135, 33, 1, 2.4); p.air(0, 2.2, { type: 'lp', f: [0, 3000, 0.12, 800, 2.2, 110], g: dying(1.9, 1.6, 2.2, 0.004) })
  yield
  p.knock(0, 118, 1, long(BEAM, 2.2)).knock(0.02, 171, 0.8, long(BEAM, 1.8))
  for (let i = 0; i < 34; i++) { const t = 0.03 + 1.2 * r.next() ** 1.8; p.knock(t, r.range(200, 1600), r.range(0.2, 0.7), i % 2 ? WOOD : STONE) }
  return one(p.drive(2).done(-20, 0.5))
}
/** roots tear out of the ground */
const re = pot(1.4, LO, 524, p => {
  const r = p.rng
  p.creak(0, 0.75, [0, 45, 0.2, 130, 0.75, 38], [0, 1, 0.2, 0.9, 0.75, 0.2], 210, BEAM)
  p.mix(new Pot(1, LO, 525).air(0, 0.9, { f: [0, 420, 0.12, 1300, 0.9, 380], q: 0.7, g: dying(1.6, 0.8, 0.9, 0.02) }).chop(36, 0.7)); thud(p, 0, 145, 50, 0.45, 1.8)
  for (let i = 0; i < 14; i++) p.knock(0.06 + r.range(0, 0.7), r.range(400, 1500), r.range(0.2, 0.6), WOOD)
  p.drive(1.4)
}, 0.15)
/** a ball of sea water lands */
const phunNuoc = pot(1.8, HI, 526, p => {
  thud(p, 0, 135, 46, 0.4, 1.5); p.air(0, 1.6, { type: 'lp', f: [0, 7000, 0.12, 3200, 1.6, 420], g: dying(1.4, 0.9, 1.6, 0.012) }).air(0.05, 1.1, { f: 2600, q: 0.6, g: dying(0.6, 0.8, 1.1, 0.08) })
  p.water(0.06, 1.5, 150, 260, 2800, [0, 1.8, 0.5, 0.9, 1.5, 0.15])
}, 0.2)
/** Ngư Tinh rams the terraces: the whole island takes it */
const hucBo: Recipe = function* () {
  const p = new Pot(3, LO, 527), r = p.rng
  thud(p, 0, 118, 29, 1.3, 2.6); p.ring(0, 58, 0.8, 1.6).ring(0, 87, 0.5, 1).air(0, 2.6, { type: 'lp', f: [0, 2400, 0.2, 900, 2.6, 130], g: dying(1.9, 1.9, 2.6, 0.006) })
  yield
  for (let i = 0; i < 26; i++) p.knock(0.02 + 0.9 * r.next() ** 1.5, r.range(140, 900), r.range(0.3, 0.9), i % 2 ? BEAM : long(STONE, 1.6))
  yield
  p.air(0.12, 2.6, { f: [0, 600, 0.5, 1900, 2.6, 500], q: 0.5, g: [0, 0, 0.4, 1, 1.1, 0.5, 2.6, 0] }).water(0.3, 2.2, 80, 180, 1500, [0, 0.6, 0.5, 1.4, 2.2, 0.1])
  return one(p.drive(1.6).done(-20, 0.6))
}
/** warnings before those blows: the tree lifts its arms, the fish draws in the sea, the fox gathers her fire */
const vuon = pot(1.2, LO, 531, p => p.creak(0, 1.15, [0, 18, 1.15, 74], [0, 0.4, 0.9, 1, 1.15, 0.7], 170, long(BEAM, 1.1)).air(0, 1.15, { type: 'lp', f: [0, 200, 1.15, 640], g: [0, 0, 1, 0.5, 1.15, 0] }), 0.03)
const nuotVao = pot(1.25, LO, 532, p => p.air(0, 1.2, { f: [0, 240, 1.1, 1250, 1.2, 1300], q: 2.2, g: [0, 0, 1.05, 1.2, 1.2, 0] }).chop(14, 0.35).water(0, 1.1, 60, 160, 800, [0, 0.2, 1.1, 1.6]), 0.02)
const nhomLua = pot(0.75, LO, 533, p => { p.air(0, 0.7, { f: [0, 500, 0.7, 2600], q: 1.8, g: [0, 0, 0.62, 1, 0.7, 0] }).chop(19, 0.5); p.tone(0, 0.7, [0, 262, 0.7, 784], [0, 0, 0.6, 0.25, 0.7, 0], [1, 0.4, 0.2]) }, 0.02)

// ---- the chieftain

/** hự */
const dau = (seed: number, k: number) => pot(0.34, LO, seed, p => {
  p.sing(0.004, 0.2, { f: [0, 152 * k, 0.03, 186 * k, 0.2, 112 * k], g: [0, 0, 0.014, 1, 0.09, 0.7, 0.2, 0], mouth: () => [510, 90, 1240, 140, 2450, 210, 3400, 300], tilt: 0.65, rough: 0.3, roughHz: 44 })
  p.air(0, 0.06, { f: 1500, q: 0.8, g: [0, 0, 0.01, 0.2, 0.06, 0] }); thud(p, 0, 170, 85, 0.1, 0.7)
})
const nga = pot(1.35, LO, 543, p => {
  p.sing(0, 0.62, { f: [0, 170, 0.08, 205, 0.62, 84], g: [0, 0, 0.03, 1, 0.3, 0.7, 0.62, 0], mouth: t => [640 - 200 * t, 100, 1200 - 260 * t, 150, 2450, 220, 3350, 300], tilt: 0.7, rough: 0.3, roughHz: 38 })
  for (const [t, g] of [[0.5, 1], [0.66, 0.5]]) { thud(p, t, 130, 54, 0.26, 1.3 * g); p.air(t, 0.14, { type: 'lp', f: 1100, g: dying(0.7 * g, 0.12, 0.14) }) }
  p.knock(0.56, 720, 0.35, long(IRON, 0.9))
}, 0.1)
/** Ngựa sắt: iron hooves, a snort, and fire along the flanks */
const ngua = pot(0.95, HI, 544, p => {
  p.air(0, 0.14, { f: [0, 900, 0.14, 1700], q: 0.9, g: [0, 0, 0.03, 0.55, 0.14, 0] })
  for (const [i, t] of [0.02, 0.1, 0.23, 0.31, 0.44, 0.52].entries()) { const g = i % 2 ? 1 : 0.8; p.knock(t, i % 2 ? 640 : 520, 0.55 * g, [[1, 1, 0.07], [1.47, 0.7, 0.055], [2.56, 0.6, 0.04], [4.2, 0.35, 0.03]]); click(p, t, 3000, 0.6 * g); thud(p, t, 125, 62, 0.08, 1.1 * g) }
  p.mix(new Pot(0.9, HI, 545).air(0, 0.85, { f: [0, 420, 0.28, 1250, 0.85, 380], q: 0.6, g: [0, 0, 0.12, 0.7, 0.6, 0.4, 0.85, 0] }).chop(16, 0.4))
}, 0.1)
/** the wave of night burning outward from the drum: it passes over you and goes on to the sea */
const luaQuet: Recipe = function* () {
  const out: Pot[] = []
  for (const s of [0, 1]) {
    const p = new Pot(4.4, LO, 551 + s), r = p.rng
    p.air(0, 4.3, { type: 'lp', f: [0, 240, 0.9, 900, 2, 620, 4.3, 160], q: 0.7, g: [0, 0, 0.35, 0.6, 1 + s * 0.12, 1.2, 2.1, 0.5, 4.3, 0] }).air(0, 4.3, { f: [0, 500, 1, 2600, 2.4, 1500, 4.3, 700], q: 0.6, g: [0, 0, 0.95 + s * 0.12, 0.7, 2.2, 0.22, 4.3, 0] })
    p.chop(13, 0.35)
    yield
    for (let i = 0; i < 130; i++) { const t = 0.2 + 3.4 * r.next() ** 1.3; p.knock(t, r.range(700, 3600), 0.9 * r.next() ** 2 * Math.exp(-(((t - 1.05) / 1.1) ** 2)), [[1, 1, 0.014], [1.7, 0.6, 0.008]]) }
    out.push(p.eq('hp', 30))
    yield
  }
  return two(out[0], out[1])
}

const takes = (name: string, n: number, make: (seed: number) => Recipe, seed: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [name + i, make(seed + i * 13)]))

/** Everything, in the order it is likely to be needed. */
export const EFFECTS: Record<string, Recipe> = {
  goBam, goChon, goMo, goDong, goLoi,
  ...takes('chatTre', 4, chatTre, 601), doTre, ...takes('ducDa', 4, ducDa, 611), doDa, ...takes('ducDong', 3, ducDong, 621), ...takes('catLua', 2, catLua, 631), gop, thoc,
  xu0: xu(1174.7, 1568, 641), xu1: xu(880, 1174.7, 642), xu2: xu(1318.5, 1760, 643),
  xay, buaDe, chuong, dongCoc, laTre, bun, datLen, luaQuet,
  ...takes('no', 4, no, 651), ...takes('ten', 4, ten, 661), ...takes('chetTom', 3, chetTom, 671), ...takes('xien', 3, xien, 681), ...takes('macCan', 3, macCan, 691),
  ...takes('danhNha', 3, danhNha, 701), ...takes('danhTrong', 2, danhTrong, 711), dau0: dau(541, 1), dau1: dau(542, 1.12), nga, ngua, huc, choang, nuiLen,
  ...takes('chetCua', 2, chetCua, 721), ...takes('sapNha', 2, sapNha, 731), phinh, ...takes('noBung', 2, noBung, 741), chetEch, giaiNo, ...takes('troi', 2, troi, 751),
  ...takes('lien', 3, lien, 761), hoLua, maHien, hoiMa, chetAo, hoCuoi, can, phanThan, nhomLua, chetHo, renXich, cangXich, saoNo,
  ...takes('phao', 2, phao, 771), ...takes('noPhao', 2, noPhao, 781), ...takes('sung', 2, sung, 791), noSung, chetLuong, mocRen, vuon, dap, re, chetMoc, rongGam,
  cauNuoc, nguGoi, nuotVao, phunNuoc, hucBo, chetNgu,
}
