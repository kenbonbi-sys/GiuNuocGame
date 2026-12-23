/**
 * Listening room and measuring bench for src/audio.
 * By hand: open lab/audio.html and press things. By machine: tools/audio-check.mjs calls window.A, which renders
 * the same engine through an OfflineAudioContext and hands back numbers and spectrogram sheets.
 */
import { Bank, NAMES } from '../src/audio/bank.ts'
import { Engine } from '../src/audio/engine.ts'
import { kWeight } from '../src/audio/dsp.ts'
import type { EnemyKind, GameState, SimEvent } from '../src/core/types.ts'
import type { Screen } from '../src/ui/host.ts'
import { Sim, STEP } from '../src/sim/sim.ts'
import { Bot } from '../src/sim/bot.ts'

type Stereo = { ch: Float32Array[]; sr: number }
const SR = 48000, HOP = 768 / SR
const larder = new Bank()
while (!larder.done) larder.work(100)

// ---- rendering

export interface Take2 extends Stereo { /** seconds of wall time in script and in the audio thread */ js: number; dsp: number; peakVoices: number; log: string[] }

/** Runs the engine for `sec` seconds of its own time. `tick` stands in for the game. */
async function render(sec: number, tick: (e: Engine, t: number, dt: number) => void, o: { seed?: number; solo?: string[]; mute?: string[]; vol?: [number, number] } = {}): Promise<Take2> {
  const ctx = new OfflineAudioContext(2, Math.ceil(sec * SR), SR), e = new Engine(ctx, larder, o.seed ?? 5), log: string[] = []
  if (o.vol) e.volume(...o.vol)
  const seats = (e.band as unknown as { seats: Record<string, GainNode> }).seats
  for (const [k, g] of Object.entries(seats)) if ((o.solo && !o.solo.includes(k)) || o.mute?.includes(k)) g.gain.value = 0
  let js = 0, most = 0
  for (let i = 0; i * HOP < sec; i++) void ctx.suspend(i * HOP).then(() => {
    const t0 = performance.now()
    try { tick(e, i * HOP, HOP) } catch (err) { if (log.length < 9) log.push(String((err as Error).stack ?? err).slice(0, 400)) }
    most = Math.max(most, e.band.voices + e.sfx.voices)
    js += performance.now() - t0
    void ctx.resume()
  })
  const t0 = performance.now(), buf = await ctx.startRendering(), all = performance.now() - t0
  return { ch: [buf.getChannelData(0), buf.getChannelData(1)], sr: SR, js: js / 1000, dsp: (all - js) / 1000, peakVoices: most, log }
}

// ---- a stage without actors

const foe = (kind: EnemyKind, r: number, i = 0) => ({ id: 900 + i, kind, x: Math.cos(i * 2.4) * r, z: Math.sin(i * 2.4) * r, y: 0, act: '', actT: 0, attackT: 9, hp: 1, maxHp: 1 })
interface Set { phase?: GameState['phase']; night?: number; builds?: number; foes?: number; near?: number; boss?: EnemyKind; water?: number; waterV?: number; hp?: number; left?: number; finale?: boolean; dragon?: number }
function stage(o: Set): GameState {
  const s = new Sim(5).s
  s.phase = o.phase ?? 'ngay'; s.night = o.night ?? 1; s.dayLeft = o.left ?? Infinity
  s.buildings = Array.from({ length: o.builds ?? 0 }, () => ({})) as GameState['buildings']
  const list = Array.from({ length: o.foes ?? 0 }, (_, i) => foe('tom', o.near ?? 20, i))
  if (o.boss) list.push(foe(o.boss, 24, 77))
  s.enemies = list as unknown as GameState['enemies']
  s.water = o.water ?? 0.45; s.waterV = o.waterV ?? 0; s.drumHp = s.drumMax * (o.hp ?? 1); s.dragon = o.dragon ?? 0
  s.finale = o.finale ? { t: 0, lift: 0, water: s.water } : null
  return s
}
const HERE = { x: 0, z: 4 }
/** scenes as the lab and the checks know them */
const SCENES: Record<string, { set: Set; screen?: Screen }> = {
  title: { set: {}, screen: 'mo' },
  day0: { set: { builds: 0 } }, day6: { set: { builds: 6, night: 2 } }, day14: { set: { builds: 14, night: 4 } },
  night0: { set: { phase: 'dem' } }, night1: { set: { phase: 'dem', foes: 6, near: 26 } }, night2: { set: { phase: 'dem', foes: 12, near: 20, water: 1.5 } },
  night3: { set: { phase: 'dem', foes: 22, near: 16, water: 2.5, night: 3 } }, night4: { set: { phase: 'dem', foes: 34, near: 9, water: 3.5, hp: 0.5, night: 4 } },
  hoTinh: { set: { phase: 'dem', night: 3, foes: 12, boss: 'hoTinh', water: 1.5 } }, mocTinh: { set: { phase: 'dem', night: 4, foes: 12, boss: 'mocTinh', water: 1.5 } }, nguTinh: { set: { phase: 'dem', night: 5, foes: 12, boss: 'nguTinh', water: 2.5 } },
  won: { set: { phase: 'thang' } }, lost: { set: { phase: 'thua' } },
}
const music = (name: string, sec: number, o: Parameters<typeof render>[2] & { all?: boolean; set?: Set } = {}) => {
  const c = SCENES[name], s = stage({ ...c.set, ...o.set })
  return render(sec, (e, t, dt) => { if (t === 0) { e.screen(c.screen ?? 'choi'); if (!o.all) e.volume(o.vol?.[0] ?? 0.7, 0) } e.update(dt, s, HERE) }, o)
}

// ---- measuring

const dB = (v: number) => 20 * Math.log10(Math.max(v, 1e-7))
const round = (v: number, n = 1) => Math.round(v * 10 ** n) / 10 ** n
function meter({ ch, sr }: Stereo) {
  let peak = 0, dc = 0
  for (const c of ch) { let s = 0; for (let i = 0; i < c.length; i++) { peak = Math.max(peak, Math.abs(c[i])); s += c[i] } dc = Math.max(dc, Math.abs(s / c.length)) }
  const w = ch.map(c => kWeight(c, sr)), hop = Math.round(sr * 0.1), p: number[] = []
  for (let i = 0; i + hop <= w[0].length; i += hop) { let s = 0; for (const c of w) for (let j = i; j < i + hop; j++) s += c[j] * c[j]; p.push(s / hop) }
  const win = (n: number) => { const o: number[] = []; for (let i = 0; i + n <= p.length; i++) { let s = 0; for (let j = 0; j < n; j++) s += p[i + j]; o.push(-0.69 + 10 * Math.log10(s / n + 1e-12)) } return o }
  const m = win(4), st = win(30), loud = m.filter(v => v > -70), mean = (a: number[]) => 10 * Math.log10(a.reduce((q, v) => q + 10 ** (v / 10), 0) / Math.max(1, a.length))
  const gate = mean(loud) - 10, tail = p.slice(-5).reduce((a, b) => a + b, 0) / 5
  return { peak: round(dB(peak)), lufs: round(mean(loud.filter(v => v > gate))), moment: round(Math.max(...m)), short: st.length ? round(Math.max(...st)) : null, low: st.length ? round(Math.min(...st)) : null, dc: dc.toExponential(0), tail: round(10 * Math.log10(tail + 1e-12)) }
}

/** radix-2, in place */
function fft(re: Float32Array, im: Float32Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a), h = len >> 1
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < h; k++) { const p = i + k, q = p + h, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t } }
  }
}
/** share of the energy below 150, 150-600, 600-2400, 2400-7000 and above, in dB relative to the whole */
function bands({ ch, sr }: Stereo) {
  const N = 4096, re = new Float32Array(N), im = new Float32Array(N), e = [0, 0, 0, 0, 0], edge = [150, 600, 2400, 7000, 1e9]
  for (let i = 0; i + N < ch[0].length; i += N * 2) {
    for (let j = 0; j < N; j++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / N); re[j] = (ch[0][i + j] + (ch[1] ?? ch[0])[i + j]) * w; im[j] = 0 }
    fft(re, im)
    for (let k = 2; k < N / 2; k++) { const f = (k * sr) / N; e[edge.findIndex(b => f < b)] += re[k] ** 2 + im[k] ** 2 }
  }
  const s = e.reduce((a, b) => a + b, 1e-12)
  return e.map(v => round(10 * Math.log10(v / s + 1e-9), 0))
}

const INK = (() => { const c: [number, number, number][] = []; for (let i = 0; i < 256; i++) { const u = i / 255; c.push([Math.min(255, 20 + 300 * u ** 0.9), Math.min(255, 12 + 250 * u ** 1.9), Math.min(255, 8 + 60 * u + 180 * u ** 5)]) } return c })()
interface Pic { label: string; a: Stereo; from?: number; to?: number; lines?: number[]; lo?: number; hi?: number }
/** Many spectrograms on one sheet: log frequency upward, time to the right, 70 dB from black to white, loudness drawn underneath. */
function sheet(pics: Pic[], cols: number, w = 1400, h = 900) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d')!
  cv.width = w; cv.height = h
  g.fillStyle = '#120c08'; g.fillRect(0, 0, w, h); g.font = '11px sans-serif'
  const rows = Math.ceil(pics.length / cols), cw = Math.floor(w / cols), rh = Math.floor(h / rows)
  pics.forEach((p, i) => {
    const x0 = (i % cols) * cw + 3, y0 = Math.floor(i / cols) * rh + 14, W = cw - 6, H = rh - 34, { ch, sr } = p.a
    const lo = p.lo ?? 50, hi = p.hi ?? 14000, from = p.from ?? 0, to = Math.min(p.to ?? 1e9, ch[0].length / sr), img = g.createImageData(W, H)
    const N = (to - from) / W > 0.012 ? 4096 : 2048, re = new Float32Array(N), im = new Float32Array(N), cols2: Float32Array[] = []
    let top = -200
    for (let x = 0; x < W; x++) {
      const at = Math.round((from + ((x + 0.5) / W) * (to - from)) * sr - N / 2), col = new Float32Array(H)
      for (let j = 0; j < N; j++) { const q = at + j, v = q >= 0 && q < ch[0].length ? ch[0][q] + (ch[1] ?? ch[0])[q] : 0; re[j] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / N)); im[j] = 0 }
      fft(re, im)
      for (let y = 0; y < H; y++) {
        const f0 = lo * (hi / lo) ** (1 - (y + 1) / H), f1 = lo * (hi / lo) ** (1 - y / H), k0 = Math.floor((f0 * N) / sr), k1 = Math.max(k0 + 1, Math.ceil((f1 * N) / sr))
        let m = 0
        for (let k = k0; k < k1; k++) m = Math.max(m, re[k] ** 2 + im[k] ** 2)
        col[y] = 10 * Math.log10(m + 1e-12); top = Math.max(top, col[y])
      }
      cols2.push(col)
    }
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { const c = INK[Math.max(0, Math.min(255, Math.round(((cols2[x][y] - top + 72) / 72) * 255)))], o = (y * W + x) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255 }
    g.putImageData(img, x0, y0)
    g.strokeStyle = 'rgba(120,220,190,.33)'; g.lineWidth = 1
    for (const f of p.lines ?? []) { const y = y0 + H * (1 - Math.log(f / lo) / Math.log(hi / lo)); g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + W, y); g.stroke() }
    // loudness strip, 0 to -48 dB
    g.fillStyle = '#c98f3c'
    const w1 = ch.map(c => c)
    for (let x = 0; x < W; x++) { let m = 0; const a = Math.floor((from + (x / W) * (to - from)) * sr), b = Math.floor((from + ((x + 1) / W) * (to - from)) * sr); for (const c of w1) for (let j = a; j < b; j += 3) m = Math.max(m, Math.abs(c[j] ?? 0)); const v = Math.max(0, 1 + dB(m) / 48) * 16; g.fillRect(x0 + x, y0 + H + 17 - v, 1, v) }
    g.fillStyle = '#f1e2bf'; g.fillText(p.label, x0 + 2, y0 - 3)
    g.fillStyle = 'rgba(241,226,191,.55)'
    for (const f of [100, 300, 1000, 3000, 10000]) if (f > lo && f < hi) { const y = y0 + H * (1 - Math.log(f / lo) / Math.log(hi / lo)); g.fillRect(x0, y, 4, 1); if (H > 90) g.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), x0 + 6, y + 4) }
  })
  return cv.toDataURL('image/jpeg', 0.86)
}

/** Pitch of a single voice, YIN fashion, every `hop` seconds: [time, Hz, clarity]. */
function pitch({ ch, sr }: Stereo, from: number, to: number, lo = 70, hi = 1900, hop = 0.02) {
  const out: [number, number, number][] = [], x = ch[0].map((v, i) => v + (ch[1] ?? ch[0])[i]), W = Math.round(sr * 0.03), L = Math.floor(sr / lo), S = Math.floor(sr / hi)
  for (let t = from; t < to; t += hop) {
    const i0 = Math.round(t * sr)
    if (i0 + W + L >= x.length) break
    let e = 0
    for (let i = 0; i < W; i += 2) e += x[i0 + i] ** 2
    if (Math.sqrt(e / (W / 2)) < 0.0012) { out.push([t, 0, 0]); continue }
    const d = new Float32Array(L + 1)
    let sum = 0, best = 0
    for (let l = 1; l <= L; l++) { let s = 0; for (let i = 0; i < W; i += 2) { const q = x[i0 + i] - x[i0 + i + l]; s += q * q } sum += s; d[l] = (s * l) / (sum || 1) }
    for (let l = Math.max(2, S); l < L; l++) if (d[l] < 0.16 && d[l] <= d[l + 1]) { best = l; break }
    if (!best) { let m = 9; for (let l = Math.max(2, S); l < L; l++) if (d[l] < m) { m = d[l]; best = l } }
    const a = d[best - 1], b = d[best], c = d[best + 1], u = (a - c) / (2 * (a - 2 * b + c) || 1)
    out.push([t, sr / (best + (Math.abs(u) < 1 ? u : 0)), 1 - b])
  }
  return out
}

/** A real night, played by the bot, with every event of the game. */
async function game(night: number, sec: number, o: { skill?: number; seed?: number; from?: 'day' | 'dusk'; finale?: boolean } = {}) {
  const sim = new Sim(o.seed ?? 11), s = sim.s, SPENT = [{ tre: 78, da: 0, dong: 0, lua: 6 }, { tre: 151, da: 16, dong: 16, lua: 19 }, { tre: 275, da: 54, dong: 62, lua: 24 }, { tre: 353, da: 100, dong: 114, lua: 25 }]
  if (night > 1) { s.night = night - 1; sim.openDay(); Bot.raise(sim, SPENT[night - 2]); s.night = night; sim.openDay(); for (const b of s.buildings) b.age = 9 }
  sim.drain()
  const bot = new Bot(sim, o.skill ?? 0.6), count: Record<string, number> = {}, heat: number[] = [], marks: string[] = []
  if (o.from !== 'day') { sim.strike(); s.t = o.from === 'dusk' ? 0 : 3 }
  let acc = 0, name = ''
  const a = await render(sec, (e, t, dt) => {
    if (t === 0) e.screen('choi')
    acc += dt
    while (acc >= STEP) { bot.update(STEP); sim.step(STEP); acc -= STEP }
    for (const ev of sim.drain()) { count[ev.t] = (count[ev.t] ?? 0) + 1; e.on(ev) }
    e.update(dt, sim.s, { x: sim.s.hero.x * 0.9, z: sim.s.hero.z * 0.9 })
    if (e.score.playing !== name) { name = e.score.playing; marks.push(`${round(t)}s ${name}`) }
    if (Math.abs(t % 5) < dt) heat.push(round(e.score.heat, 2))
  })
  return { a, count, heat, marks }
}

const at = (n: number, base = 146.832) => base * 2 ** (n / 1200)
const A = { larder, NAMES, SCENES, render, music, stage, meter, bands, sheet, pitch, game, at, foe, HERE, dB, round }
Object.assign(globalThis, { A, __ready: true })
export type Bench = typeof A

// ---- by hand

const app = document.getElementById('app')!
const el = <K extends keyof HTMLElementTagNameMap>(k: K, text = '', on?: () => void) => { const e = document.createElement(k); e.textContent = text; if (on) e.addEventListener('click', on); return e }
let live: { ctx: AudioContext; e: Engine; s: GameState; screen: Screen } | null = null
function start() {
  if (live) { void live.ctx.resume(); return live }
  const ctx = new AudioContext(), e = new Engine(ctx, larder)
  live = { ctx, e, s: stage({}), screen: 'mo' }
  let last = performance.now()
  const loop = (now: number) => { requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now; live!.e.update(dt, live!.s, HERE) }
  requestAnimationFrame(loop)
  return live
}
const say = (e: SimEvent) => { const l = start(); l.e.on(e) }
app.append(el('h1', 'Giữ Nước: phòng nghe'), el('p', 'Bấm một cảnh để nghe nhạc chuyển sang cảnh đó, bấm một âm để nghe riêng. Mọi thứ được tổng hợp ngay lúc này, không có tệp âm thanh nào.'))
app.append(el('h2', 'Cảnh'))
for (const [k, c] of Object.entries(SCENES)) app.append(el('button', k, () => { const l = start(); l.s = stage(c.set); l.screen = c.screen ?? 'choi'; l.e.screen(l.screen) }))
app.append(el('button', 'hết ngày (10 giây)', () => { const l = start(); l.s = stage({ builds: 10, left: 10 }); l.e.screen('choi'); const q = setInterval(() => { if ((l.s.dayLeft -= 0.05) <= 0) { clearInterval(q); l.s.phase = 'hoangHon'; say({ t: 'pha', phase: 'hoangHon', night: 1 }); setTimeout(() => { l.s.phase = 'dem' }, 4000) } }, 50) }))
app.append(el('button', 'đỉnh núi', () => { const l = start(); l.s = stage({ phase: 'dem', night: 5, finale: true }); l.e.screen('choi'); say({ t: 'pha', phase: 'dem', night: 5 }) }), el('button', 'gõ trống', () => say({ t: 'finaleNhip', lift: 3 })))
app.append(el('button', 'rạng đông', () => { const l = start(); l.s = stage({ phase: 'rangDong' }); l.e.screen('choi'); say({ t: 'pha', phase: 'rangDong', night: 1 }) }), el('button', 'tạm dừng', () => { const l = start(); l.screen = l.screen === 'dung' ? 'choi' : 'dung'; l.e.screen(l.screen) }))
app.append(el('h2', 'Từng âm'))
for (const n of NAMES) app.append(el('button', n, () => {
  const { ctx } = start(), t = larder.take(n), b = ctx.createBuffer(t.ch.length, t.ch[0].length, t.sr), q = ctx.createBufferSource(), g = ctx.createGain()
  t.ch.forEach((c, i) => b.getChannelData(i).set(c)); q.buffer = b; g.gain.value = 0.7; q.connect(g); g.connect(ctx.destination); q.start()
  const im = new Image(); im.onload = () => (document.getElementById('view') as HTMLCanvasElement).getContext('2d')!.drawImage(im, 0, 0); im.src = sheet([{ label: n, a: t }], 1, 1400, 260)
}))
