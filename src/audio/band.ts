/**
 * The players. Strings, skins and bronze are recordings from the bank, bent while they ring by a hand on the
 * string; the flute is blown live. Times are seconds on the audio clock, pitches are Hz, `v` is 0..1.
 */
import { TAU, clamp } from '../core/math.ts'
import type { Bank } from './bank.ts'
import { db, type Desk } from './desk.ts'
import { BAU, NGUYET, TRANH } from './instruments.ts'
import type { Touch } from './tune.ts'

export type Seat = 'bau' | 'tranh' | 'nguyet' | 'sao' | 'cai' | 'trai' | 'giua' | 'phai' | 'go' | 'lach' | 'dong' | 'nguoi'
/** where each one sits: left to right, how much of the yard is heard behind them, loudness */
const SEATS: Record<Seat, readonly [pan: number, hall: number, db: number]> = {
  bau: [0.05, 0.4, -8], tranh: [0.3, 0.3, -11], nguyet: [-0.34, 0.2, -13], sao: [-0.14, 0.42, -11],
  cai: [0, 0.22, -6], trai: [-0.5, 0.2, -10], giua: [0, 0.18, -10], phai: [0.5, 0.2, -10],
  go: [-0.42, 0.24, -17], lach: [0.46, 0.24, -20], dong: [0, 0.4, -10], nguoi: [0, 0.34, -10],
}
/** the row of war drums, low to high: recording for a hard and a soft stroke, their speeds, and the seat */
const ROW: readonly [hard: string, rate: number, soft: string, softRate: number, seat: Seat][] = [
  ['tran', 0.78, 'tranNhe', 0.68, 'giua'], ['tran', 0.9, 'tranNhe', 0.78, 'giua'], ['tran', 1.04, 'tranNhe', 0.9, 'trai'], ['tran', 1.2, 'tranNhe', 1.04, 'phai'],
  ['tranNho', 0.82, 'tranNhe', 1.2, 'trai'], ['tranNho', 0.95, 'tranNho', 0.95, 'phai'], ['tranNho', 1.1, 'tranNho', 1.1, 'trai'], ['tranNho', 1.28, 'tranNho', 1.28, 'phai'],
]

/** a note for the flute or the monochord, in seconds and Hz */
export interface Tone { t: number; d: number; hz: number; tie: boolean; how: Touch; /** pitch of a flick before it, or 0 */ grace: number }

interface Ringing { out: GainNode; src: AudioScheduledSourceNode[]; rest: AudioNode[]; t: number; /** bronze and great drums are left to ring through a change */ long: boolean; over: boolean }

const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))
const rand = (a: number, b: number) => a + (b - a) * Math.random()
const cent = (c: number) => 2 ** (c / 1200)
/** the hand on the string is read this many times a second */
const HAND = 90, LIP = 180

/** What the left hand does to a plucked string, in cents over time. The tranh can only be pressed: it bends upward. */
function press(how: Touch, d: number): ((t: number) => number) | null {
  if (how === 'thang') return null
  if (how === 'mo') { const at = rand(0.1, 0.15), up = rand(110, 170); return t => { const u = (t - at) / 0.08; return u > 0 && u < 1 ? up * Math.sin(Math.PI * u) : 0 } }
  if (how === 'nhan') { const from = -rand(150, 210), by = rand(0.08, 0.13), hz = rand(4.8, 5.4); return t => from * (1 - ease((t - 0.015) / by)) + (t > by + 0.12 ? 16 * Math.sin(TAU * hz * (t - by - 0.12)) * Math.exp(-t / 1.4) : 0) }
  const deep = how === 'sau', hz = deep ? rand(4.5, 5.1) : rand(5.5, 6.2), up = deep ? rand(80, 105) : rand(26, 40), from = deep ? 0.09 : Math.min(0.2, d * 0.3)
  return t => (t < from ? 0 : up * (0.5 - 0.5 * Math.cos(TAU * hz * (t - from))) * Math.exp(-(t - from) / (deep ? 1.5 : 0.9)) * ease((t - from) / 0.15))
}
/** depth in cents, speed, and seconds before the shake of a held tone begins */
const SHAKE: Record<Touch, readonly [number, number, number]> = { thang: [13, 5.2, 0.5], mo: [16, 5.2, 0.4], rung: [27, 5, 0.26], sau: [46, 4.5, 0.12], nhan: [20, 4.8, 0.3] }

export class Band {
  private ctx: BaseAudioContext
  private bank: Bank
  private seats = {} as Record<Seat, GainNode>
  private live: Ringing[] = []
  private reed: PeriodicWave
  private turn = 0

  constructor(desk: Desk, bank: Bank) {
    const ctx = (this.ctx = desk.ctx)
    this.bank = bank
    for (const [k, [pan, hall, level]] of Object.entries(SEATS) as [Seat, readonly [number, number, number]][]) {
      const g = ctx.createGain(), wet = ctx.createGain()
      g.gain.value = db(level); wet.gain.value = hall
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(desk.music) } else g.connect(desk.music)
      g.connect(wet); wet.connect(desk.musicWet)
      this.seats[k] = g
    }
    // a bamboo tube: the first partial leads, the rest fall off quickly
    this.reed = ctx.createPeriodicWave(new Float32Array(8), new Float32Array([0, 1, 0.36, 0.2, 0.075, 0.045, 0.02, 0.01]), { disableNormalization: true })
  }

  get voices() { return this.live.length }

  private keep(out: GainNode, src: AudioScheduledSourceNode[], rest: AudioNode[], t: number, long = false) {
    const v: Ringing = { out, src, rest, t, long, over: false }
    src[0].onended = () => this.drop(v)
    this.live.push(v)
    return v
  }
  private drop(v: Ringing) {
    if (v.over) return
    v.over = true
    v.src[0].onended = null
    for (const s of v.src) { try { s.stop() } catch { /* never started */ } s.disconnect() }
    for (const n of v.rest) n.disconnect()
    v.out.disconnect()
    const i = this.live.indexOf(v)
    if (i >= 0) this.live.splice(i, 1)
  }

  /** Everything that sounds dies away in `sec` seconds from `t`; what was only planned never happens. */
  fade(t: number, sec: number, all = false) {
    for (const v of [...this.live]) {
      if (v.t >= t - 0.005) { this.drop(v); continue }
      if (v.long && !all) continue
      v.out.gain.cancelScheduledValues(t)
      v.out.gain.setTargetAtTime(0, t, sec / 3.5)
      for (const s of v.src) s.stop(t + sec * 1.4)
    }
  }

  /** One recording. `hold` seconds, then a hand is laid on it. */
  private play(name: string, seat: Seat, t: number, gain: number, rate: number, o: { hand?: (t: number) => number; handFor?: number; hold?: number; damp?: number; long?: boolean } = {}) {
    const { ctx } = this, buf = this.bank.get(ctx, name)
    if (!buf || gain < 0.002) return null
    t = Math.max(t, ctx.currentTime)
    const src = ctx.createBufferSource(), g = ctx.createGain(), len = buf.duration / rate
    src.buffer = buf
    g.gain.value = gain
    if (o.hand) {
      const dur = Math.min(o.handFor ?? 1.6, len * 0.98), n = Math.max(2, Math.ceil(dur * HAND)), c = new Float32Array(n)
      for (let i = 0; i < n; i++) c[i] = rate * cent(o.hand((i / (n - 1)) * dur))
      src.playbackRate.value = c[0]
      src.playbackRate.setValueCurveAtTime(c, t, dur)
    } else src.playbackRate.value = rate
    src.connect(g); g.connect(this.seats[seat])
    src.start(t)
    if (o.hold !== undefined && o.hold < len) { const k = o.damp ?? 0.09; g.gain.setTargetAtTime(0, t + o.hold, k); src.stop(t + o.hold + k * 6) }
    return this.keep(g, [src], [], t, o.long)
  }

  // ---- strings

  private nearest(set: readonly number[], hz: number) {
    let best = 0
    for (let i = 1; i < set.length; i++) if (Math.abs(Math.log(set[i] / hz)) < Math.abs(Math.log(set[best] / hz))) best = i
    return best
  }

  tranh(t: number, hz: number, v: number, d: number, how: Touch = 'thang') {
    while (hz < 92) hz *= 2
    const i = this.nearest(TRANH, hz), soft = v < 0.56
    // strings ring over each other, but not for ever
    this.play((soft ? 'tranhNhe' : 'tranh') + i, 'tranh', t, (soft ? v * 1.35 : v) ** 1.35, (hz / TRANH[i]) * cent(rand(-3, 3)), { hand: press(how, d) ?? undefined, handFor: Math.min(2.4, d * 0.62 + 0.9), hold: d + 0.55, damp: 0.2 })
  }

  /** Chữ á: the thumb runs over a row of strings into the tone that follows at `t`. Lowest or highest string first, as given. */
  sweep(t: number, hz: number[], v: number, quick = 0.034) {
    let at = t
    const now = this.ctx.currentTime
    for (let i = hz.length - 1; i >= 0; i--) {
      const k = 1 - i / hz.length
      at -= quick * (1.35 - 0.5 * k)
      // too late for the first strings: come in on the way
      if (at < now) return
      this.tranh(at, hz[hz.length - 1 - i] ?? hz[0], v * (0.35 + 0.45 * k), 0.5)
    }
  }

  nguyet(t: number, hz: number, v: number, d: number, how: Touch = 'thang') {
    const i = this.nearest(NGUYET, hz)
    this.play('nguyet' + i, 'nguyet', t, v ** 1.3, (hz / NGUYET[i]) * cent(rand(-3, 3)), { hand: press(how, d) ?? undefined, handFor: 1.1, hold: d + 0.12, damp: 0.09 })
  }

  /** Đàn bầu: one stroke, and the rod carries the tone wherever the phrase goes. */
  bau(notes: Tone[], v: number) {
    const { ctx } = this, a = { ...notes[0], t: Math.max(notes[0].t, this.ctx.currentTime) }, z = notes[notes.length - 1], end = z.t + z.d
    const mid = Math.exp(notes.reduce((s, n) => s + Math.log(n.hz) * n.d, 0) / notes.reduce((s, n) => s + n.d, 0)), i = this.nearest(BAU, mid), base = BAU[i]
    const buf = this.bank.get(ctx, 'bau' + i)
    if (!buf) return
    const dur = Math.min(end - a.t + 0.5, (buf.duration * base) / Math.max(...notes.map(n => n.hz)) - 0.1), n = Math.ceil(dur * HAND), rate = new Float32Array(n), amp = new Float32Array(n)
    const c = notes.map(q => 1200 * Math.log2(q.hz / base))
    let j = 0, ph = 0, deep = 0, slip = 0
    for (let k = 0; k < n; k++) {
      const t = a.t + (k / (n - 1)) * dur
      while (j + 1 < notes.length && t >= notes[j + 1].t - 0.05) { j++; deep = 0 }
      const q = notes[j], since = t - q.t, prev = j ? notes[j - 1] : null
      // the rod moves like a hand, not like a switch: it leaves early, arrives late, and leans a little past the tone
      const glide = prev ? clamp(prev.d * 0.5, 0.1, 0.3) : q.how === 'nhan' ? 0.2 : 0.06, from = prev ? c[j - 1] : c[0] - (q.how === 'nhan' ? 130 : 22), u = (since + 0.05) / glide
      const past = prev ? Math.sin(Math.PI * clamp((u - 0.75) / 1.1)) * (c[j] - from) * 0.05 : 0
      const [depth, hz, wait] = SHAKE[q.how]
      deep += ((since > wait ? depth * ease((since - wait) / 0.5) : 0) - deep) * 0.12
      ph += (TAU * (hz + 0.25 * Math.sin(t * 1.7))) / HAND
      slip += (rand(-7, 7) - slip) * 0.04
      rate[k] = (cent(from + (c[j] - from) * ease(u) + past + deep * Math.sin(ph) + slip))
      // the foot on the pedal gives back some of what the string loses
      amp[k] = Math.min(2.1, 0.82 + 0.3 * (t - a.t)) * (1 - 0.05 * (deep / 40) * Math.sin(ph + 1))
    }
    const src = ctx.createBufferSource(), pedal = ctx.createGain(), out = ctx.createGain()
    src.buffer = buf
    src.playbackRate.value = rate[0]; src.playbackRate.setValueCurveAtTime(rate, a.t, dur)
    pedal.gain.value = amp[0]; pedal.gain.setValueCurveAtTime(amp, a.t, dur)
    out.gain.value = v
    src.connect(pedal); pedal.connect(out); out.connect(this.seats.bau)
    src.start(a.t)
    out.gain.setTargetAtTime(0, Math.min(end, a.t + dur - 0.3), 0.1)
    src.stop(a.t + dur + 0.1)
    this.keep(out, [src], [pedal], a.t)
  }

  // ---- breath

  /** One breath of the flute. Pitch, loudness, brightness and hiss are drawn by hand and moved together. */
  sao(notes: Tone[], v: number) {
    const { ctx } = this, hiss = this.bank.get(ctx, 'hoi')
    if (!hiss || !notes.length) return
    const a = notes[0], z = notes[notes.length - 1], t0 = Math.max(ctx.currentTime, a.t - 0.02), dur = z.t + z.d + 0.16 - t0, n = Math.ceil(dur * LIP) + 1
    const pitch = new Float32Array(n), amp = new Float32Array(n), air = new Float32Array(n), lip = new Float32Array(n)
    let j = 0, now = 1200 * Math.log2(a.hz) - 60, loud = 0, chiff = 0, ph = rand(0, 6), deep = 0, drift = 0, waver = 0, fresh = true
    for (let k = 0; k < n; k++) {
      const t = t0 + (k / (n - 1)) * dur
      while (j + 1 < notes.length && t >= notes[j + 1].t) { j++; fresh = true }
      const q = notes[j], since = t - q.t, left = q.t + q.d - t, after = notes[j + 1], first = !q.tie
      if (fresh && since >= 0) { fresh = false; if (first) chiff = 1; deep = 0 }
      const flick = q.grace && since < 0.075
      const goal = 1200 * Math.log2(flick ? q.grace : q.hz) - (q.how === 'nhan' && since < 0.12 ? 70 : 0)
      now += (goal - now) * (q.tie && !flick ? 0.24 : 0.36)
      const [depth, hz] = SHAKE[q.how]
      deep += ((since > 0.24 && left > 0.05 ? depth * 0.42 * ease((since - 0.24) / 0.6) : 0) - deep) * 0.06
      ph += (TAU * (hz + 0.35)) / LIP
      drift += (rand(-9, 9) - drift) * 0.03; waver += (rand(-0.16, 0.16) - waver) * 0.08
      // the breath swells through a long tone, is stopped by the tongue before a new one, and runs out at the end
      const body = 0.8 + 0.2 * Math.sin(Math.PI * clamp(since / Math.max(q.d, 0.3))), shut = (!after && left < 0.03) || (after && !after.tie && left < 0.035)
      const want = since < 0 ? 0 : shut ? (after ? 0.12 : 0) : body * (flick ? 0.75 : 1)
      loud += (want - loud) * (want > loud ? 0.16 : after ? 0.2 : 0.075)
      chiff *= 0.86
      const s = Math.sin(ph), swell = loud * (1 + waver + (deep / 40) * 0.42 * s)
      pitch[k] = cent(now + deep * s + drift)
      amp[k] = swell * (pitch[k] / 740) ** -0.35
      air[k] = Math.max(0, loud * 0.42 + chiff * 0.75 * (want > 0 ? 1 : 0))
      lip[k] = Math.min(16000, pitch[k] * (1.5 + 2.3 * swell))
    }
    amp[n - 1] = air[n - 1] = 0
    const osc = ctx.createOscillator(), tube = ctx.createBiquadFilter(), tone = ctx.createGain(), noise = ctx.createBufferSource(), near = ctx.createBiquadFilter(), edge = ctx.createBiquadFilter(), wind = ctx.createGain(), low = ctx.createGain(), out = ctx.createGain()
    osc.setPeriodicWave(this.reed)
    osc.frequency.value = pitch[0]; osc.frequency.setValueCurveAtTime(pitch, t0, dur)
    tube.type = 'lowpass'; tube.Q.value = 0.3; tube.frequency.value = lip[0]; tube.frequency.setValueCurveAtTime(lip, t0, dur)
    tone.gain.value = 0; tone.gain.setValueCurveAtTime(amp, t0, dur)
    noise.buffer = hiss; noise.loop = true
    near.type = 'bandpass'; near.Q.value = 5; near.frequency.value = pitch[0]; near.frequency.setValueCurveAtTime(pitch, t0, dur)
    edge.type = 'bandpass'; edge.Q.value = 0.7; edge.frequency.value = 4300
    low.gain.value = 1.5
    wind.gain.value = 0; wind.gain.setValueCurveAtTime(air, t0, dur)
    out.gain.value = v * 0.155
    osc.connect(tube); tube.connect(tone); tone.connect(out)
    noise.connect(near); near.connect(low); low.connect(wind); noise.connect(edge); edge.connect(wind); wind.connect(out)
    out.connect(this.seats.sao)
    osc.start(t0); noise.start(t0, Math.random() * 1.5)
    osc.stop(t0 + dur + 0.02); noise.stop(t0 + dur + 0.02)
    this.keep(out, [osc, noise], [tube, tone, near, edge, low, wind], t0)
  }

  // ---- skins, wood, bronze, men

  /** any drum or small thing by name; two takes are used in turn like two hands */
  hit(name: string, seat: Seat, t: number, v: number, rate = 1, hold?: number, damp?: number) {
    this.play(name, seat, t, v ** 1.4, rate * rand(0.99, 1.01), { hold, damp, long: seat === 'dong' && hold === undefined })
  }
  /** the big drum */
  cai(t: number, v: number, rate = 1) { if (v < 0.5) this.hit('caiNhe', 'cai', t, v * 1.5, rate); else this.hit('cai' + (this.turn++ & 1), 'cai', t, v, rate) }
  /** the small drum of the village */
  con(t: number, v: number, rate = 1) { this.hit(v < 0.55 ? 'conNhe' : 'con', 'go', t, Math.min(1, v * 1.5), rate) }
  /** a war drum, 0 = lowest .. 7 = highest */
  row(i: number, t: number, v: number) {
    const [hard, rate, soft, softRate, seat] = ROW[clamp(i, 0, 7)]
    if (v < 0.55) this.hit(soft === 'tranNhe' ? soft : soft + (this.turn++ & 1), seat, t, soft === 'tranNhe' ? v * 1.5 : v, softRate)
    else this.hit(hard + (this.turn++ & 1), seat, t, v, rate)
  }
  /** stick on the rim */
  cac(t: number, v: number) { this.hit('cac' + (this.turn++ & 1), 'go', t, v) }
  /** a gong: big and flat, big with a boss, or small. `hold` damps it with the palm, as in the ensembles of the highlands */
  chieng(k: 'chiengLon' | 'congLon' | 'congNho', t: number, v: number, rate = 1, hold?: number) { this.hit(k, 'dong', t, v, rate, hold, 0.07) }
  /** "dô!" and the long "hò" under it */
  men(t: number, v: number) { this.hit('do' + (this.turn++ % 3), 'nguoi', t, v) }
  chorus(t: number, v: number, rate: number, hold: number) { this.hit('hoTa', 'nguoi', t, v, rate, hold, 0.3) }
}
