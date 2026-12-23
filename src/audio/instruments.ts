/**
 * The band. Each recipe builds one recording of an instrument from its physics: strings as rows of partials
 * in two planes of vibration, skins as membrane modes that sag, bronze as split pairs of partials that beat,
 * men's voices as harmonics shaped by a mouth. The flute is not here: it breathes live, see band.ts.
 */
import { HI, LO, Pot, level } from './dsp.ts'

/** A finished recording. */
export interface Take { ch: Float32Array[]; sr: number }
/** A recipe may pause with `yield` so that long ones can be cooked a slice at a time. */
export type Recipe = () => Take | Generator<void, Take>

export const one = (p: Pot): Take => ({ ch: [p.a], sr: p.sr })
export const two = (l: Pot, r: Pot, db = -20): Take => { level([l.a, r.a], l.sr, db); return { ch: [l.a, r.a], sr: l.sr } }

/** Hò, the home note of all the music: D. */
export const HO = 146.832

// ---- strings. Recorded every few semitones; the band bends the nearest one to the note it needs

export const TRANH = [98, 130.8, 164.8, 207.7, 261.6, 329.6, 415.3, 523.3, 659.3, 880, 1174.7]
export const BAU = [146.8, 207.7, 293.7, 415.3, 587.3]
export const NGUYET = [73.4, 98, 130.8, 174.6, 233.1, 311.1]

interface Str { sec: number; seed: number; sr: number; pos: number; pick: number; t1: number; loss: number; thin: number; split: number }

/**
 * A plucked string. `pos` is where it is plucked, `pick` how hard the plectrum is (Hz where it stops being bright),
 * `loss` how fast the high partials go. The quick plane is the pluck, the slow one is the halo after it.
 */
function string(f: number, o: Str) {
  const p = new Pot(o.sec, o.sr, o.seed), r = p.rng, n = Math.min(64, Math.floor(13500 / f))
  for (let k = 1; k <= n; k++) {
    const fk = f * k * Math.sqrt(1 + 2.4e-5 * k * k)
    const g = (Math.sin(Math.PI * k * o.pos) / k / (1 + (fk / o.pick) ** 2)) * (fk / (fk + o.thin)) * r.range(0.86, 1.14)
    const t = 6.91 / ((6.91 / o.t1 + o.loss * (fk / 1000) ** 1.3) * r.range(0.85, 1.2))
    p.ring(0, fk, g * 0.7, t * 0.5).ring(0, fk * (1 + o.split * r.range(0.6, 1.4)), g * 0.34, t * 1.25)
  }
  return p
}

/** Đàn tranh: thin steel over a light wooden arch, plucked near the bridge with a hard pick. */
const tranh = (f: number, soft: boolean, seed: number): Recipe => () => {
  const p = string(f, {
    sec: Math.min(3.4, 3.4 * (240 / f) ** 0.42), sr: HI, seed, pos: soft ? 0.19 : 0.118, pick: soft ? 2300 : 5600,
    t1: 4.6 * (200 / f) ** 0.36, loss: 1.5, thin: 130, split: 0.0005,
  })
  // the pick leaves the string, and the box answers with a small knock
  p.air(0, 0.014, { f: 3900, q: 0.8, g: [0, 0, 0.001, soft ? 0.05 : 0.13, 0.014, 0] })
  p.ring(0, 205, 0.05, 0.09).ring(0, 412, 0.035, 0.06).ring(0, 655, 0.02, 0.05)
  return one(p.done(-20, 0.25))
}

/** Đàn nguyệt: a soft low lute that carries the skeleton of the tune under the zither. */
const nguyet = (f: number, seed: number): Recipe => () => {
  const p = string(f, { sec: 1.9, sr: LO, seed, pos: 0.23, pick: 1500, t1: 1.9 * (130 / f) ** 0.25, loss: 4.2, thin: 45, split: 0.0009 })
  p.air(0, 0.01, { f: 1800, q: 0.8, g: [0, 0, 0.001, 0.06, 0.01, 0] })
  p.ring(0, 172, 0.09, 0.1).ring(0, 338, 0.05, 0.07)
  return one(p.done(-20, 0.2))
}

/**
 * Đàn bầu: one string, touched by the edge of the palm at a node while the stick plucks, so what sounds is a
 * flageolet: a nearly pure tone that sings for seconds. The rest of the string is heard only in the first instant.
 */
const bau = (f: number, seed: number): Recipe => () => {
  const p = new Pot(5.2, LO, seed), r = p.rng, t1 = 7.2 * (200 / f) ** 0.3
  ;[1, 0.46, 0.27, 0.13, 0.085, 0.05, 0.03, 0.016].forEach((g, i) => {
    const k = i + 1, fk = f * k, t = 6.91 / (6.91 / t1 + 0.95 * (fk / 1000) ** 1.25)
    p.ring(0, fk, g * 0.6, t * 0.55, 0.003).ring(0, fk * (1 + 0.00035 * r.range(0.6, 1.4)), g * 0.45, t * 1.2, 0.006)
  })
  for (const k of [0.5, 1.5, 2.5, 3.5]) p.ring(0, f * k, 0.16 / (0.5 + k), 0.11)
  p.air(0, 0.016, { f: 2300, q: 0.9, g: [0, 0, 0.0015, 0.12, 0.016, 0] }).ring(0, 190, 0.09, 0.07)
  return one(p.done(-20, 0.6))
}

// ---- skins and wood

/** membrane modes of a deep barrel: ratio, loudness, share of the ring time */
const SKIN = [[1, 1, 1], [1.59, 0.7, 0.62], [2.14, 0.46, 0.44], [2.3, 0.4, 0.4], [2.65, 0.3, 0.34], [2.92, 0.26, 0.3], [3.16, 0.2, 0.26], [3.6, 0.15, 0.22], [4.06, 0.11, 0.18], [4.7, 0.08, 0.15]] as const

interface Drum { sec: number; t60: number; sag: number; settle: number; slap: number; bright: number; stick: number; drive: number; seed: number; sr?: number; db?: number }

/** The skin starts tight and sags: `sag` is how far above its resting pitch the blow drives it. */
function skin(f: number, o: Drum) {
  const p = new Pot(o.sec, o.sr ?? LO, o.seed), r = p.rng
  for (const [k, g, t] of SKIN) p.ring(0, f * k * r.range(0.985, 1.015), g * r.range(0.8, 1.2), o.t60 * t, 0, r.range(0, 0.6))
  // hand-sized slap of the skin, and the click of the stick
  p.air(0, 0.1, { type: 'lp', f: [0, o.bright, 0.09, o.bright * 0.3], q: 0.8, g: [0, 0, 0.0015, o.slap, 0.02, o.slap * 0.45, 0.1, 0] })
  p.air(0, 0.012, { f: o.bright * 2.2, q: 0.7, g: [0, 0, 0.0006, o.stick, 0.012, 0] })
  p.warp(t => 1 + o.sag * Math.exp(-t / o.settle) + o.sag * 0.2 * Math.exp(-t / 0.24))
  return p.drive(o.drive)
}

const trongCai = (seed: number, soft = false): Recipe => () => {
  const p = skin(61, { sec: 1.7, t60: 1.45, sag: soft ? 0.16 : 0.34, settle: 0.036, slap: soft ? 0.7 : 1.7, bright: soft ? 520 : 1050, stick: soft ? 0.15 : 0.8, drive: soft ? 0.9 : 1.9, seed })
  // the jackfruit-wood barrel
  p.ring(0, 143, 0.12, 0.3).ring(0, 236, 0.08, 0.2)
  return one(p.done(-20, 0.3))
}
/** The stroke that brings the night: a drum the size of a house, and the ground under it. */
const trongTroi: Recipe = function* () {
  const l = skin(43, { sec: 4.6, t60: 3.6, sag: 0.5, settle: 0.05, slap: 2.4, bright: 1300, stick: 1.1, drive: 2.4, seed: 91 })
  yield
  const r = skin(43.4, { sec: 4.6, t60: 3.6, sag: 0.5, settle: 0.052, slap: 2.4, bright: 1200, stick: 1.1, drive: 2.4, seed: 92 })
  yield
  for (const p of [l, r]) {
    p.ring(0, 87, 0.5, 2.4).ring(0, 131, 0.3, 1.5).ring(0, 205, 0.16, 0.8)
    p.air(0.02, 4.2, { type: 'lp', f: [0, 420, 0.6, 170, 4, 70], q: 0.7, g: [0, 0, 0.05, 0.75, 0.5, 0.3, 4.2, 0] })
    p.eq('hp', 26)
    yield
  }
  return two(l, r, -17)
}
/** Trống trận: the war drums, struck with two sticks. Recorded at two sizes and tuned by the band into a row. */
const trongTran = (f: number, seed: number, soft = false): Recipe => () =>
  one(skin(f, { sec: 0.95, t60: f < 130 ? 0.72 : 0.5, sag: soft ? 0.1 : 0.2, settle: 0.024, slap: soft ? 0.9 : 1.9, bright: soft ? 900 : 1900, stick: soft ? 0.3 : 1.2, drive: soft ? 0.9 : 1.7, seed }).done(-20, 0.2))
/** Trống con: the small drum of the village yard. */
const trongCon = (seed: number, soft = false): Recipe => () =>
  one(skin(196, { sec: 0.6, t60: 0.34, sag: 0.13, settle: 0.018, slap: soft ? 0.8 : 1.4, bright: soft ? 1200 : 2400, stick: soft ? 0.3 : 0.9, drive: 1.2, seed }).done(-20, 0.1))

const HARDWOOD = [[1, 1, 0.075], [1.58, 0.7, 0.055], [2.41, 0.5, 0.04], [3.38, 0.32, 0.028], [4.9, 0.16, 0.018]] as const
const HOLLOW = [[1, 1, 0.13], [1.49, 0.4, 0.08], [2.32, 0.28, 0.05], [3.7, 0.12, 0.03]] as const

/** Cắc: the stick on the rim, the other half of every Vietnamese drum phrase. */
const cac = (seed: number): Recipe => () => {
  const p = new Pot(0.22, HI, seed)
  p.knock(0, 830, 0.6, HARDWOOD).air(0, 0.007, { f: 3600, q: 0.7, g: [0, 0, 0.0005, 0.6, 0.007, 0] }).ring(0, 212, 0.18, 0.07)
  return one(p.done())
}
/** Mõ: a hollowed block of jackfruit wood. */
const mo = (f: number, seed: number): Recipe => () => {
  const p = new Pot(0.3, HI, seed)
  p.knock(0, f, 0.7, HOLLOW).air(0, 0.006, { f: 2300, q: 0.8, g: [0, 0, 0.0006, 0.3, 0.006, 0] })
  return one(p.done())
}
/** Song loan: the small clapper under the foot that marks the turns of a tune. */
const songLoan: Recipe = () => {
  const p = new Pot(0.16, HI, 5)
  p.knock(0, 1480, 0.6, HARDWOOD).knock(0.009, 1530, 0.35, HARDWOOD).air(0, 0.004, { f: 5200, g: [0, 0, 0.0004, 0.4, 0.004, 0] })
  return one(p.done())
}
/** Sênh tiền: old coins on two sticks. `shake` is a rub that sets them chattering, otherwise one clap. */
const senhTien = (shake: boolean, seed: number): Recipe => () => {
  const p = new Pot(shake ? 0.34 : 0.3, HI, seed), r = p.rng
  const coin = (at: number, g: number) => { const f = r.range(3900, 6400); for (const k of [1, 1.37, 1.83, 2.29]) p.ring(at, f * k * r.range(0.97, 1.03), g * r.range(0.4, 1) / k, r.range(0.05, 0.16)) }
  if (shake) for (let i = 0; i < 9; i++) coin(i * 0.019 + r.range(0, 0.008), 0.25 + 0.4 * Math.sin((i / 8) * Math.PI))
  else { p.knock(0, 1180, 0.8, HARDWOOD); for (let i = 0; i < 7; i++) coin(r.range(0.001, 0.05), 0.5 - i * 0.05) }
  return one(p.done())
}
/** Chập chõa: a pair of small brass cymbals. */
const chapChoa: Recipe = function* () {
  const p = new Pot(1.5, HI, 12), r = p.rng
  for (let i = 0; i < 64; i++) { const f = 520 * 1.052 ** i * r.range(0.985, 1.015); p.ring(r.range(0, 0.004), f, r.range(0.2, 1) * (f > 1800 ? 1 : 0.35), r.range(0.4, 1.5) * (3000 / (f + 1800)) ** 0.5); if (i % 16 === 0) yield }
  p.air(0, 0.5, { type: 'hp', f: 4200, g: [0, 0, 0.002, 3.2, 0.06, 1.2, 0.5, 0] })
  return one(p.eq('hp', 380).done())
}

// ---- bronze

/** ratio, loudness, ring time (share), bloom in seconds */
type Partial4 = readonly [number, number, number, number]
/** Cồng: a gong with a boss. One clear note with a hum around it. */
const BOSS: Partial4[] = [
  [1, 1, 1, 0.02], [1.51, 0.12, 0.5, 0.03], [2.005, 0.62, 0.74, 0.03], [2.52, 0.16, 0.42, 0.05], [3.02, 0.36, 0.5, 0.05], [3.61, 0.13, 0.34, 0.07],
  [4.11, 0.19, 0.34, 0.09], [4.83, 0.1, 0.26, 0.1], [5.42, 0.11, 0.24, 0.12], [6.37, 0.07, 0.2, 0.13], [7.21, 0.05, 0.16, 0.14], [8.43, 0.035, 0.13, 0.12],
]
/** Chiêng: flat bronze. Many partials that wake one after another and wash over each other. */
const FLAT: Partial4[] = [
  [1, 0.8, 1, 0.03], [1.42, 0.55, 0.85, 0.05], [1.71, 0.42, 0.8, 0.08], [2.09, 0.6, 0.72, 0.1], [2.46, 0.45, 0.66, 0.14], [2.83, 0.42, 0.6, 0.18], [3.31, 0.4, 0.55, 0.22],
  [3.77, 0.34, 0.5, 0.26], [4.23, 0.32, 0.46, 0.3], [4.79, 0.27, 0.42, 0.34], [5.38, 0.24, 0.38, 0.36], [6.07, 0.21, 0.34, 0.38], [6.83, 0.18, 0.3, 0.4], [7.62, 0.15, 0.27, 0.4],
  [8.55, 0.12, 0.24, 0.4], [9.61, 0.1, 0.21, 0.38], [10.9, 0.08, 0.18, 0.36], [12.3, 0.06, 0.15, 0.34], [14.1, 0.045, 0.13, 0.3],
]
/**
 * Hammered bronze is never quite round, so every partial is a pair a fraction of a hertz apart. Each ear
 * leans to one of the pair: the beating wanders slowly across the head.
 */
function* bronze(f: number, set: Partial4[], o: { sec: number; t60: number; beat: number; mallet: number; seed: number; db?: number }): Generator<void, Take> {
  const l = new Pot(o.sec, LO, o.seed), r = new Pot(o.sec, LO, o.seed + 1), q = l.rng
  for (const [k, g, t, soft] of set) {
    const fk = f * k * q.range(0.996, 1.004), d = o.beat * q.range(0.6, 1.5) * k ** 0.35, T = o.t60 * t * q.range(0.9, 1.1), a = q.range(0, 6.28), b = q.range(0, 6.28)
    l.ring(0, fk, g, T, soft, a).ring(0, fk + d, g * 0.5, T * 0.94, soft, b)
    r.ring(0, fk, g * 0.5, T, soft, a).ring(0, fk + d, g, T * 0.94, soft, b)
    yield
  }
  for (const p of [l, r]) p.air(0, 0.09, { type: 'lp', f: [0, 700, 0.09, 180], q: 0.8, g: [0, 0, 0.004, o.mallet, 0.09, 0] }).eq('hp', 32)
  yield
  for (const p of [l, r]) { const n = Math.round(p.sr * 0.5); for (let i = 0; i < n; i++) p.a[p.a.length - 1 - i] *= i / n }
  return two(l, r, o.db ?? -20)
}

// ---- breath and men

/** the vowel ô, opening from a narrow d/z */
const O_VOWEL = [420, 90, 760, 100, 2450, 150, 3250, 220]
const mouthOf = (from: number[], to: number[], by: number, size: number) => {
  const m = to.slice()
  return (t: number) => { const u = Math.min(1, t / by), s = u * u * (3 - 2 * u); for (let i = 0; i < m.length; i++) m[i] = (from[i] + (to[i] - from[i]) * s) * (i % 2 ? 1 : size); return m }
}
/** "Dô!": men hauling together. Nobody is quite in tune or quite on time, and that is the sound of a crowd. */
const doTa = (seed: number): Recipe => function* () {
  const l = new Pot(1.15, LO, seed), r = new Pot(1.15, LO, seed + 1), q = l.rng
  for (let i = 0; i < 12; i++) {
    const f = [98, 110, 110, 123.5, 146.8, 146.8, 73.4, 110, 146.8, 123.5, 98, 164.8][i] * q.range(0.975, 1.025), at = q.range(0, 0.032), pan = (i % 6) / 5
    const v = new Pot(1.15, LO, seed * 31 + i), len = q.range(0.62, 0.92)
    v.sing(at, len + 0.15, {
      f: [0, f * 1.02, 0.09, f * 1.16, 0.3, f * 1.08, len, f * 0.8], g: [0, 0, 0.035, 0.5, 0.09, 1, 0.32, 0.72, len, 0.12, len + 0.14, 0],
      mouth: mouthOf([290, 70, 1750, 160, 2600, 200, 3400, 260], O_VOWEL, 0.11, q.range(0.93, 1.08)), tilt: 0.85, drift: 26, rough: 0.16, roughHz: 32,
    })
    v.air(at, 0.075, { f: 4600, q: 1.1, g: [0, 0, 0.02, 0.05, 0.075, 0] }).air(at + 0.03, len, { f: 760, q: 1.6, g: [0, 0, 0.06, 0.07, len, 0] })
    for (let k = 0; k < v.a.length; k++) { l.a[k] += v.a[k] * (1 - pan * 0.75); r.a[k] += v.a[k] * (0.25 + pan * 0.75) }
    yield
  }
  l.eq('hp', 70).done(); r.eq('hp', 70).done()
  return two(l, r)
}
/** A long low "hò" for the bed under the last fight. */
const hoTa: Recipe = function* () {
  const sec = 3.6, l = new Pot(sec, LO, 71), r = new Pot(sec, LO, 72), q = l.rng
  for (let i = 0; i < 8; i++) {
    const f = HO * [0.5, 0.5, 1, 1, 0.5, 1, 0.5, 1][i] * q.range(0.988, 1.012), pan = (i % 4) / 3, at = q.range(0, 0.09)
    const v = new Pot(sec, LO, 700 + i)
    v.sing(at, sec - at, {
      f: [0, f * 0.93, 0.22, f, sec - 0.7, f, sec, f * 0.95], g: [0, 0, 0.3, 0.8, 1.2, 1, sec - 0.9, 0.7, sec - at, 0],
      mouth: mouthOf([500, 120, 1000, 140, 2500, 200, 3300, 260], [400, 85, 720, 95, 2400, 170, 3200, 240], 0.4, q.range(0.94, 1.07)), tilt: 1.25, drift: 16, vib: { hz: q.range(4.4, 5.4), cents: 14, from: 0.6 },
    })
    for (let k = 0; k < v.a.length; k++) { l.a[k] += v.a[k] * (1 - pan * 0.7); r.a[k] += v.a[k] * (0.3 + pan * 0.7) }
    yield
  }
  return two(l, r)
}
/** Tù và: a buffalo horn. The lips find the note from below, the bell opens as the breath grows. */
const tuVa: Recipe = () => {
  const p = new Pot(1.9, LO, 33), f = HO * 1.498
  p.sing(0, 1.85, {
    f: [0, f * 0.8, 0.13, f * 0.985, 0.3, f, 1.4, f * 1.004, 1.85, f * 0.9], g: [0, 0, 0.1, 0.4, 0.45, 1, 1.25, 0.85, 1.85, 0],
    mouth: t => { const o = Math.min(1, t / 0.45) * (t > 1.3 ? 1 - (t - 1.3) / 0.9 : 1); return [330 + 120 * o, 220, 900 + 420 * o, 380, 2100 + 500 * o, 700] }, tilt: 1.05, drift: 14, rough: 0.12, roughHz: 27,
  })
  p.air(0, 1.8, { f: 900, q: 0.8, g: [0, 0, 0.06, 0.1, 0.5, 0.05, 1.8, 0] })
  return one(p.done(-20, 0.1))
}

/** Loop of white noise, the breath of the flute and of everything else that blows live. */
const hoi: Recipe = () => {
  const p = new Pot(2.2, HI, 3)
  p.air(0, 2.2, { type: 'hp', f: 30, g: 0.35 })
  return { ch: [p.seam(0.2)], sr: HI }
}

const many = (name: string, fs: number[], make: (f: number, i: number) => Recipe) => Object.fromEntries(fs.map((f, i) => [name + i, make(f, i)]))

/** Everything the band needs, by name. Order is the order of cooking. */
export const INSTRUMENTS: Record<string, Recipe> = {
  hoi,
  ...many('bau', BAU, (f, i) => bau(f, 11 + i)),
  chiengLon: () => bronze(73.4, FLAT, { sec: 9, t60: 9.5, beat: 0.34, mallet: 0.7, seed: 21 }),
  congLon: () => bronze(110.1, BOSS, { sec: 7, t60: 7.5, beat: 0.42, mallet: 0.6, seed: 23 }),
  ...many('tranh', TRANH, (f, i) => tranh(f, false, 31 + i)),
  ...many('tranhNhe', TRANH, (f, i) => tranh(f, true, 51 + i)),
  ...many('nguyet', NGUYET, (f, i) => nguyet(f, 71 + i)),
  songLoan, moTram: mo(415, 81), moCao: mo(622, 82), senhGo: senhTien(false, 83), senhLac: senhTien(true, 84),
  conNhe: trongCon(85, true), con: trongCon(86), cac0: cac(87), cac1: cac(88),
  caiNhe: trongCai(89, true), cai0: trongCai(90), cai1: trongCai(94),
  trongTroi,
  congNho: () => bronze(220.2, BOSS, { sec: 4.6, t60: 5, beat: 0.6, mallet: 0.35, seed: 25 }),
  tran0: trongTran(104, 95), tran1: trongTran(104, 96), tranNho0: trongTran(176, 97), tranNho1: trongTran(176, 98), tranNhe: trongTran(120, 99, true),
  tuVa, chapChoa,
  do0: doTa(101), do1: doTa(131), do2: doTa(161), hoTa,
}
