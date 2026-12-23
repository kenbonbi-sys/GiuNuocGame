/**
 * Sound from numbers. Everything the game plays starts here, drawn into plain arrays with a few tools.
 * No AudioContext is needed, so it can be prepared in small slices before the first touch, runs in any
 * sandbox, and sounds the same on every machine.
 */
import { Rng, TAU } from '../core/math.ts'

/** HI for anything with sparkle, LO for skins, bronze and breath at half the memory. */
export const HI = 44100, LO = 24000

/** Corner points t0,v0, t1,v1, ... in seconds from the start of the part; a plain number holds still. */
export type Curve = number | readonly number[]

/** Reads a curve at growing times. `geo` moves by ratio between corners, which is right for pitch. */
export function reader(c: Curve, geo = false): (t: number) => number {
  if (typeof c === 'number') return () => c
  let i = 0
  return t => {
    while (i + 5 < c.length && t >= c[i + 2]) i += 2
    const t0 = c[i], v0 = c[i + 1]
    if (t <= t0 || i + 3 >= c.length) return v0
    const v1 = c[i + 3], u = Math.min(1, (t - t0) / Math.max(1e-6, c[i + 2] - t0))
    return geo ? v0 * (v1 / v0) ** u : v0 + (v1 - v0) * u
  }
}

/** A curve that dies away as struck things do: 60 dB in `t60`, after `rise` seconds of growing. */
export function dying(g: number, t60: number, sec: number, rise = 0.002): number[] {
  const c = [0, 0]
  for (let k = 0; ; k++) {
    const t = rise + (t60 * k) / 14
    if (t >= sec) break
    c.push(t, g * 10 ** ((-3 * k) / 14))
  }
  c.push(sec, 0)
  return c
}

/** One turn of a sine, read with the top bits of a 32-bit phase. */
const BITS = 14, SIN = new Float32Array(1 << BITS), TURN = 4294967296
for (let i = 0; i < SIN.length; i++) SIN[i] = Math.sin((i / SIN.length) * TAU)

export interface Voice {
  /** pitch, Hz */
  f: Curve
  g: Curve
  /** resonances of the mouth, horn or snout at a time: centre and width in Hz, pair by pair */
  mouth: (t: number) => readonly number[]
  /** how fast harmonics fall before the mouth: 1 = bright shout, 2 = soft */
  tilt?: number
  top?: number
  /** slow random drift of the pitch, cents */
  drift?: number
  vib?: { hz: number; cents: number; from?: number }
  /** growl: depth 0..1 and speed */
  rough?: number
  roughHz?: number
}

export class Pot {
  readonly a: Float32Array
  readonly rng: Rng
  private nz: number
  readonly sec: number
  readonly sr: number

  constructor(sec: number, sr = HI, seed = 1) {
    this.sec = sec; this.sr = sr
    this.a = new Float32Array(Math.ceil(sec * sr))
    this.rng = new Rng(seed * 2654435 + 17)
    this.nz = (seed * 48271 + 977) | 1
  }

  /** white noise, cheap */
  private white() {
    let x = this.nz
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5
    this.nz = x
    return x / 2147483648
  }

  /** One ringing partial that dies away 60 dB in `t60`. `soft` seconds of bloom instead of a hard start. */
  ring(at: number, f: number, g: number, t60: number, soft = 0, turn = 0) {
    const { a, sr } = this
    if (f > sr * 0.47 || g === 0) return this
    const w = (TAU * f) / sr, r = Math.exp(-6.908 / (t60 * sr)), c1 = 2 * r * Math.cos(w), c2 = r * r
    let i = Math.max(0, Math.round(at * sr))
    const end = Math.min(a.length, i + Math.ceil(t60 * sr * 1.2))
    let y1 = (g * Math.sin(turn - w)) / r, y2 = (g * Math.sin(turn - 2 * w)) / c2
    for (; i < end; i++) { const y = c1 * y1 - c2 * y2; a[i] += y; y2 = y1; y1 = y }
    // a bloom is the same partial minus a copy that dies at once
    if (soft > 0) this.ring(at, f, -g, 1 / (1 / t60 + 1 / (soft * 6.908)), 0, turn)
    return this
  }

  /** Something hard and small is struck: [ratio, gain, t60] partials over `f`, each a little off so no two are alike. */
  knock(at: number, f: number, g: number, parts: readonly (readonly [number, number, number])[], loose = 0.02) {
    const r = this.rng
    for (const [k, q, t] of parts) this.ring(at, f * k * r.range(1 - loose, 1 + loose), g * q * r.range(0.8, 1.15), t * r.range(0.85, 1.15))
    return this
  }

  /** Noise through a gliding filter. */
  air(at: number, dur: number, o: { f: Curve; g: Curve; q?: number; type?: 'lp' | 'bp' | 'hp' }) {
    const { a, sr } = this, i0 = Math.max(0, Math.round(at * sr)), n = Math.min(a.length - i0, Math.round(dur * sr))
    const fr = reader(o.f, true), gr = reader(o.g), k = 1 / (o.q ?? 0.7), kind = o.type ?? 'bp', moving = typeof o.f !== 'number'
    let s1 = 0, s2 = 0, g = 0, a1 = 0, a2 = 0, a3 = 0, amp = gr(0)
    for (let b = 0; b < n; b += 32) {
      if (moving || b === 0) {
        g = Math.tan(Math.PI * Math.min(0.45, fr(b / sr) / sr))
        a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2
      }
      const len = Math.min(32, n - b), next = gr((b + 32) / sr), da = (next - amp) / 32
      for (let i = 0; i < len; i++) {
        const x = this.white(), v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3
        s1 = 2 * v1 - s1; s2 = 2 * v2 - s2
        a[i0 + b + i] += (kind === 'lp' ? v2 : kind === 'bp' ? v1 * k : x - k * v1 - v2) * amp
        amp += da
      }
    }
    return this
  }

  /** A gliding sine with a few harmonics: whistles, chirps, sub booms. */
  tone(at: number, dur: number, f: Curve, g: Curve, harm: readonly number[] = [1]) {
    const { a, sr } = this, i0 = Math.max(0, Math.round(at * sr)), n = Math.min(a.length - i0, Math.round(dur * sr))
    const fr = reader(f, true), gr = reader(g)
    let ph = 0, amp = gr(0), inc = (fr(0) / sr) * TURN
    for (let b = 0; b < n; b += 32) {
      const len = Math.min(32, n - b), t = (b + 32) / sr, da = (gr(t) - amp) / 32, di = ((fr(t) / sr) * TURN - inc) / 32
      for (let i = 0; i < len; i++) {
        let s = 0
        for (let h = 0; h < harm.length; h++) s += harm[h] * SIN[Math.imul(h + 1, ph) >>> (32 - BITS)]
        a[i0 + b + i] += s * amp
        ph = (ph + inc) | 0; amp += da; inc += di
      }
    }
    return this
  }

  /** A voice: the harmonics of a moving pitch, weighed by the resonances of a mouth. */
  sing(at: number, dur: number, v: Voice) {
    const { a, sr, rng } = this, B = 64
    const i0 = Math.max(0, Math.round(at * sr)), n = Math.min(a.length - i0, Math.round(dur * sr))
    const fr = reader(v.f, true), gr = reader(v.g), tilt = v.tilt ?? 1.2, top = v.top ?? 60
    let was = new Float32Array(top + 1), now = new Float32Array(top + 1), kw = 0
    let ph = (rng.next() * TURN) | 0, off = 0, rp = rng.next()
    for (let b = 0; b < n; b += B) {
      const t = b / sr
      off = off * 0.97 + (rng.next() - 0.5) * (v.drift ?? 12) * 0.5
      let cents = off
      if (v.vib) cents += v.vib.cents * Math.sin(TAU * v.vib.hz * t) * Math.min(1, Math.max(0, (t - (v.vib.from ?? 0)) * 5))
      const f = fr(t) * 2 ** (cents / 1200), K = Math.min(top, Math.floor((sr * 0.45) / f)), m = v.mouth(t)
      rp += ((v.roughHz ?? 45) * B) / sr * rng.range(0.8, 1.2)
      const g = gr(t) * (1 - (v.rough ?? 0) * (0.5 + 0.5 * Math.sin(TAU * rp)))
      for (let k = 1; k <= K; k++) {
        const x = f * k
        let h = g * k ** -tilt
        for (let q = 0; q < m.length; q += 2) { const F = m[q] * m[q], d = F - x * x, e = x * m[q + 1]; h *= F / Math.sqrt(d * d + e * e) }
        now[k] = h
      }
      for (let k = K + 1; k <= kw; k++) now[k] = 0
      const kk = Math.max(K, kw), len = Math.min(B, n - b), inc = Math.round((f / sr) * TURN)
      for (let i = 0; i < len; i++) {
        const u = i / B
        let s = 0
        for (let k = 1; k <= kk; k++) s += (was[k] + (now[k] - was[k]) * u) * SIN[Math.imul(k, ph) >>> (32 - BITS)]
        a[i0 + b + i] += s
        ph = (ph + inc) | 0
      }
      const swap = was; was = now; now = swap; kw = K
    }
    return this
  }

  /** A bubble closing under water: a short ring that climbs. Small ones are high and quick. */
  bubble(at: number, f: number, g: number, rise = 0.12) {
    const d = 0.0433 * f + 0.001386 * f ** 1.5, dur = Math.min(0.25, 5 / d)
    return this.tone(at, dur, [0, f, dur, f * (1 + rise * d * dur)], [0, 0, 0.0008, g, dur * 0.25, g * 0.29, dur * 0.5, g * 0.08, dur, 0])
  }
  /** Many bubbles: trickle, splash, gurgle. More small ones than large, as in real water. */
  water(at: number, dur: number, perSec: number, lo: number, hi: number, g: Curve) {
    const r = this.rng, gr = reader(g)
    for (let t = 0; (t += -Math.log(1 - r.next()) / perSec) < dur;) {
      const u = r.next(), f = lo * (hi / lo) ** u
      this.bubble(at + t, f, gr(t) * r.range(0.25, 1) * (lo / f) ** 0.35, r.range(0.03, 0.2))
    }
    return this
  }

  /** Wood under strain: slip after slip, each ringing the same grain. */
  creak(at: number, dur: number, hz: Curve, g: Curve, f: number, parts: readonly (readonly [number, number, number])[]) {
    const r = this.rng, hr = reader(hz, true), gr = reader(g)
    for (let t = 0; t < dur; t += r.range(0.7, 1.35) / hr(t)) this.knock(at + t, f, gr(t) * r.range(0.4, 1), parts, 0.012)
    return this
  }

  /** Reads the whole thing back at a moving speed: a slack skin sags, everything on it sags together. */
  warp(speed: (t: number) => number) {
    const { a, sr } = this, src = a.slice()
    let p = 0
    for (let i = 0; i < a.length; i++) {
      const j = p | 0, u = p - j
      a[i] = j + 1 < src.length ? src[j] + (src[j + 1] - src[j]) * u : 0
      p += speed(i / sr)
    }
    return this
  }

  /** Lays another part over this one. */
  mix(p: Pot, at = 0, g = 1) {
    const i0 = Math.round(at * this.sr), n = Math.min(p.a.length, this.a.length - i0)
    for (let i = 0; i < n; i++) this.a[i0 + i] += p.a[i] * g
    return this
  }

  /** Warm saturation. */
  drive(k: number) {
    const a = this.a
    let m = 0
    for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]))
    if (m > 0) for (let i = 0; i < a.length; i++) a[i] = Math.tanh((a[i] / m) * k)
    return this
  }

  /** Biquad over the whole part: lp, hp, or a bell of `db`. */
  eq(type: 'lp' | 'hp' | 'bell', f: number, q = 0.707, db = 0) {
    const w = (TAU * Math.min(f, this.sr * 0.47)) / this.sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (db / 40)
    let b0, b1, b2, a0, a1, a2
    if (type === 'bell') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A }
    else {
      const s = type === 'lp' ? 1 - c : 1 + c
      b0 = s / 2; b1 = type === 'lp' ? s : -s; b2 = s / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al
    }
    biquad(this.a, b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0)
    return this
  }

  /** Beats the level up and down: wings, flames, gravel. `sharp` narrows the pulses; no two are equally long. */
  chop(hz: Curve, depth: number, sharp = 1) {
    const { a, sr, rng } = this, h = reader(hz, true)
    let u = 0, sp = 1, dip = depth
    for (let i = 0; i < a.length; i++) {
      u += (h(i / sr) * sp) / sr
      if (u >= 1) { u -= 1; sp = rng.range(0.75, 1.3); dip = depth * rng.range(0.7, 1) }
      a[i] *= 1 - dip + dip * (0.5 - 0.5 * Math.cos(TAU * u)) ** sharp
    }
    return this
  }

  gain(c: Curve) {
    const g = reader(c), { a, sr } = this
    for (let i = 0; i < a.length; i++) a[i] *= g(i / sr)
    return this
  }

  /** Folds the last `x` seconds over the first so that the part can loop without a seam. */
  seam(x: number): Float32Array {
    const n = Math.round(x * this.sr), len = this.a.length - n, out = this.a.slice(0, len)
    for (let i = 0; i < n; i++) { const u = i / n; out[i] = this.a[i] * Math.sqrt(u) + this.a[len + i] * Math.sqrt(1 - u) }
    return out
  }

  /** Closes both ends and sets the loudness: the loudest eighth of a second reads `db`, weighted like the ear. */
  done(db = -20, out = 0.012) {
    this.eq('hp', 24)
    const { a, sr } = this, k = Math.min(a.length, Math.round(out * sr))
    for (let i = 0; i < k; i++) a[a.length - 1 - i] *= i / k
    level([a], sr, db)
    return this
  }
}

function biquad(a: Float32Array, b0: number, b1: number, b2: number, a1: number, a2: number) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1; x1 = x; y2 = y1; y1 = y; a[i] = y
  }
}

/** The K weighting of BS.1770: roughly how strongly the ear hears each part of the spectrum. */
export function kWeight(x: Float32Array, sr: number) {
  const y = x.slice()
  let K = Math.tan((Math.PI * 1681.974) / sr)
  const Q = 0.70718, Vh = 1.58489, Vb = 1.25871, d = 1 + K / Q + K * K
  biquad(y, (Vh + (Vb * K) / Q + K * K) / d, (2 * (K * K - Vh)) / d, (Vh - (Vb * K) / Q + K * K) / d, (2 * (K * K - 1)) / d, (1 - K / Q + K * K) / d)
  K = Math.tan((Math.PI * 38.1355) / sr)
  const q = 0.50033, e = 1 + K / q + K * K
  biquad(y, 1, -2, 1, (2 * (K * K - 1)) / e, (1 - K / q + K * K) / e)
  return y
}

/** Loudest moment (125 ms memory) of a sound in weighted dB. */
export function loudness(ch: Float32Array[], sr: number) {
  const w = ch.map(c => kWeight(c, sr)), k = 1 - Math.exp(-1 / (0.125 * sr))
  let e = 0, m = 0
  for (let i = 0; i < w[0].length; i++) {
    let p = 0
    for (const c of w) p += c[i] * c[i]
    e += (p - e) * k
    if (e > m) m = e
  }
  return 10 * Math.log10(m + 1e-12) - 0.69
}

/** Brings all channels to `db`, but never past full scale. */
export function level(ch: Float32Array[], sr: number, db: number) {
  let peak = 1e-9
  for (const c of ch) for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]))
  const g = Math.min(10 ** ((db - loudness(ch, sr)) / 20), 0.98 / peak)
  for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= g
}
