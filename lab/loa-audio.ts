/**
 * Listening room and measuring bench for the sound of Loa Thành (src/loa/audio.ts).
 * By hand: open lab/loa-audio.html and press things. By machine: window.A renders the same engine through an
 * OfflineAudioContext and hands back numbers and spectrogram sheets; `A.live` is the real LoaSound with a real clock.
 */
import { kWeight } from '../src/audio/dsp.ts'
import type { Take } from '../src/audio/instruments.ts'
import { LoaSound } from '../src/loa/audio.ts'
import { Engine } from '../src/loa/audio/engine.ts'
import { Larder } from '../src/loa/audio/larder.ts'
import { ALL, LOA, NAMES } from '../src/loa/audio/recipes.ts'
import { STEP, WORK_ORDER } from '../src/loa/core/data.ts'
import { HERO } from '../src/loa/core/heroes.ts'
import { SELF_SKILLS } from '../src/loa/core/self.ts'
import { FOES, HEROES, RES, type Ev, type FoeKind, type HitKind, type NodeKind, type Phase, type Screen, type ShotKind, type World } from '../src/loa/core/types.ts'
import { Bot } from '../src/loa/sim/bot.ts'
import { Sim } from '../src/loa/sim/sim.ts'

type Stereo = { ch: Float32Array[]; sr: number }
const SR = 48000, HOP = 768 / SR
const larder = new Larder(), kept = new Map<string, Take>()
while (!larder.done) larder.work(100)
/** the raw recording of a name, for looking at */
const take = (n: string) => { let t = kept.get(n); if (!t) { const r = ALL[n](); if ('next' in r) { let q = r.next(); while (!q.done) q = r.next(); t = q.value } else t = r; kept.set(n, t) } return t }

// ---- rendering

interface Out extends Stereo { js: number; worst: number; dsp: number; voices: number; told: number; played: number; log: string[] }
/** Runs the engine for `sec` seconds of its own time. `tick` stands in for the game. */
async function render(sec: number, tick: (e: Engine, t: number, dt: number) => void, o: { vol?: [number, number] } = {}): Promise<Out> {
  const ctx = new OfflineAudioContext(2, Math.ceil(sec * SR), SR), e = new Engine(ctx, larder, false, 5), log: string[] = []
  e.volume(...(o.vol ?? [0.7, 0.85]))
  let js = 0, worst = 0, most = 0
  for (let i = 0; i * HOP < sec; i++) void ctx.suspend(i * HOP).then(() => {
    const t0 = performance.now()
    try { tick(e, i * HOP, HOP) } catch (err) { if (log.length < 9) log.push(String((err as Error).stack ?? err).slice(0, 400)) }
    most = Math.max(most, e.hits.voices)
    const d = performance.now() - t0
    js += d; if (i > 20) worst = Math.max(worst, d)
    void ctx.resume()
  })
  const t0 = performance.now(), buf = await ctx.startRendering(), all = performance.now() - t0
  return { ch: [buf.getChannelData(0), buf.getChannelData(1)], sr: SR, js: js / 1000, worst, dsp: (all - js) / 1000, voices: most, told: e.hits.told, played: e.hits.played, log }
}

// ---- measuring

const dB = (v: number) => 20 * Math.log10(Math.max(v, 1e-7))
const round = (v: number, n = 1) => Math.round(v * 10 ** n) / 10 ** n
function meter({ ch, sr }: Stereo) {
  let peak = 0
  for (const c of ch) for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]))
  const w = ch.map(c => kWeight(c, sr)), hop = Math.round(sr * 0.1), p: number[] = []
  for (let i = 0; i + hop <= w[0].length; i += hop) { let s = 0; for (const c of w) for (let j = i; j < i + hop; j++) s += c[j] * c[j]; p.push(s / hop) }
  const win = (n: number) => { const o: number[] = []; for (let i = 0; i + n <= p.length; i++) { let s = 0; for (let j = 0; j < n; j++) s += p[i + j]; o.push(-0.69 + 10 * Math.log10(s / n + 1e-12)) } return o }
  const m = win(4), st = win(30), loud = m.filter(v => v > -70), mean = (a: number[]) => 10 * Math.log10(a.reduce((q, v) => q + 10 ** (v / 10), 0) / Math.max(1, a.length)), gate = mean(loud) - 10
  return { peak: round(dB(peak)), lufs: round(mean(loud.filter(v => v > gate))), moment: m.length ? round(Math.max(...m)) : null, short: st.length ? round(Math.max(...st)) : null, low: st.length ? round(Math.min(...st)) : null }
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
  for (let i = 0; i < Math.max(1, ch[0].length - N); i += N * 2) {
    for (let j = 0; j < N; j++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / N); re[j] = ((ch[0][i + j] ?? 0) + ((ch[1] ?? ch[0])[i + j] ?? 0)) * w; im[j] = 0 }
    fft(re, im)
    for (let k = 2; k < N / 2; k++) { const f = (k * sr) / N; e[edge.findIndex(b => f < b)] += re[k] ** 2 + im[k] ** 2 }
  }
  const s = e.reduce((a, b) => a + b, 1e-12)
  return e.map(v => round(10 * Math.log10(v / s + 1e-9), 0))
}
const INK = Array.from({ length: 256 }, (_, i) => { const u = i / 255; return [Math.min(255, 20 + 300 * u ** 0.9), Math.min(255, 12 + 250 * u ** 1.9), Math.min(255, 8 + 60 * u + 180 * u ** 5)] })
interface Pic { label: string; a: Stereo; from?: number; to?: number }
/** Many spectrograms on one sheet: log frequency upward (50 Hz to 14 kHz), time to the right, 70 dB from black to white, level underneath. */
function sheet(pics: Pic[], cols: number, w = 1400, h = 900) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d')!, lo = 50, hi = 14000
  cv.width = w; cv.height = h
  g.fillStyle = '#120c08'; g.fillRect(0, 0, w, h); g.font = '11px sans-serif'
  const rows = Math.ceil(pics.length / cols), cw = Math.floor(w / cols), rh = Math.floor(h / rows)
  pics.forEach((p, i) => {
    const x0 = (i % cols) * cw + 3, y0 = Math.floor(i / cols) * rh + 14, W = cw - 6, H = rh - 34, { ch, sr } = p.a
    const from = p.from ?? 0, to = Math.min(p.to ?? 1e9, ch[0].length / sr), img = g.createImageData(W, H), N = (to - from) / W > 0.012 ? 4096 : 1024, re = new Float32Array(N), im = new Float32Array(N), cs: Float32Array[] = []
    let top = -200
    for (let x = 0; x < W; x++) {
      const at = Math.round((from + ((x + 0.5) / W) * (to - from)) * sr - N / 2), col = new Float32Array(H)
      for (let j = 0; j < N; j++) { const q = at + j, v = q >= 0 && q < ch[0].length ? ch[0][q] + (ch[1] ?? ch[0])[q] : 0; re[j] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / N)); im[j] = 0 }
      fft(re, im)
      for (let y = 0; y < H; y++) {
        const k0 = Math.floor((lo * (hi / lo) ** (1 - (y + 1) / H) * N) / sr), k1 = Math.max(k0 + 1, Math.ceil((lo * (hi / lo) ** (1 - y / H) * N) / sr))
        let m = 0
        for (let k = k0; k < k1; k++) m = Math.max(m, re[k] ** 2 + im[k] ** 2)
        col[y] = 10 * Math.log10(m + 1e-12); top = Math.max(top, col[y])
      }
      cs.push(col)
    }
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { const c = INK[Math.max(0, Math.min(255, Math.round(((cs[x][y] - top + 70) / 70) * 255)))], o = (y * W + x) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255 }
    g.putImageData(img, x0, y0)
    g.fillStyle = '#c98f3c'
    for (let x = 0; x < W; x++) { let m = 0; const a = Math.floor((from + (x / W) * (to - from)) * sr), b = Math.floor((from + ((x + 1) / W) * (to - from)) * sr); for (const c of ch) for (let j = a; j < b; j += 2) m = Math.max(m, Math.abs(c[j] ?? 0)); const v = Math.max(0, 1 + dB(m) / 48) * 16; g.fillRect(x0 + x, y0 + H + 17 - v, 1, v) }
    g.fillStyle = '#f1e2bf'; g.fillText(p.label, x0 + 2, y0 - 3); g.fillStyle = 'rgba(241,226,191,.55)'
    for (const f of [100, 300, 1000, 3000, 10000]) { const y = y0 + H * (1 - Math.log(f / lo) / Math.log(hi / lo)); g.fillRect(x0, y, 4, 1); if (H > 90) g.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), x0 + 6, y + 4) }
  })
  return cv.toDataURL('image/jpeg', 0.86)
}

// ---- a real game, played by the bot

/** a game taken to a phase of a day without a sound */
function reach(day: number, phase: Phase, seed = 11, more = 0, skill = 0.8) {
  const sim = new Sim(seed), bot = new Bot(sim, skill)
  let n = 0
  while ((sim.s.day < day || sim.s.phase !== phase || sim.s.t < more) && n++ < 90000 && sim.s.phase !== 'thua') { bot.update(STEP); sim.step(STEP); sim.drain() }
  return { sim, bot }
}
async function game(day: number, phase: Phase, sec: number, o: { seed?: number; more?: number; vol?: [number, number] } = {}) {
  const { sim, bot } = reach(day, phase, o.seed, o.more), count: Record<string, number> = {}, heard: Record<string, number> = {}, marks: string[] = []
  let acc = 0, was = '', foes = 0, dead = 0, horse = 0
  const a = await render(sec, (e, t, dt) => {
    if (t === 0) {
      e.screen('choi')
      const hit = e.hits.hit.bind(e.hits)
      e.hits.hit = (k, q) => { const v = hit(k, q); if (v) heard[k] = (heard[k] ?? 0) + 1; return v }
    }
    acc += dt
    while (acc >= STEP) { bot.update(STEP); sim.step(STEP); acc -= STEP }
    for (const ev of sim.drain()) { count[ev.t] = (count[ev.t] ?? 0) + 1; e.on(ev) }
    e.update(dt, sim.w, { x: sim.s.self.x, z: sim.s.self.z })
    foes = Math.max(foes, e.ears.living.loud); dead = Math.max(dead, e.ears.dead.loud); horse = Math.max(horse, e.ears.horse.loud)
    if (sim.s.phase !== was) { was = sim.s.phase; marks.push(`${round(t)}s ${was} (${sim.s.foes.n} foes, ${sim.s.works.length} works)`) }
  }, o)
  return { a, count, heard, marks, crowd: { foes: round(foes, 2), dead: round(dead, 2), horse: round(horse, 2) } }
}

// ---- every event there is, at random

const any = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)], r = (a: number, b: number) => a + (b - a) * Math.random()
const HITS: HitKind[] = ['dam', 'riu', 'no', 'noThan', 'sung', 'phao', 'da', 'lua', 'chong', 'guom', 'chieu', 'dash'], SHOTS: ShotKind[] = ['no', 'lienChau', 'sung', 'phao', 'da', 'noThan', 'tenGiac', 'daGiac', 'phap']
const NODES: NodeKind[] = ['canh', 'cuoi', 'tranh', 'luaMa', 'tre', 'cay', 'lim', 'da', 'dong', 'sat'], SKILLS = [...SELF_SKILLS, ...HEROES.map(h => HERO[h].skill)]
const p3 = (spread = 40) => ({ x: r(-spread, spread), y: 1, z: r(-spread, spread) })
const MAKE: Record<Ev['t'], () => Ev> = {
  tin: () => ({ t: 'tin', what: any(['tin', 'tuyen', 'up'] as const), n: 90, sure: true, title: 'Quân tiên phong', gates: [0], left: 300, boss: null }), tran: () => ({ t: 'tran', what: any(['den', 'thang', 'thoat', 'mat'] as const), n: 90, title: 'Quân tiên phong', gates: [0], ambush: false, boss: null, killed: 80, coins: 200 }), thue: () => ({ t: 'thue', n: 90, folk: 6 }),
  linhMoi: () => ({ t: 'linhMoi', of: 'vua', ...p3() }), linhNga: () => ({ t: 'linhNga', of: 'vua', face: 0, ...p3() }), linhChua: () => ({ t: 'linhChua', ...p3() }),
  len: () => ({ t: 'len', what: any(['ngua', 'thuyen', ''] as const), ...p3() }), sam: () => ({ t: 'sam', what: 'ngua', ...p3() }), donGop: () => ({ t: 'donGop', n: 1, goods: { go: 9 } }),
  toiNoi: () => ({ t: 'toiNoi', name: 'Hoa Lư', ...p3() }), phi: () => ({ t: 'phi', to: '', ...p3() }),
  thay: () => ({ t: 'thay', kind: any(['soi', 'heo', 'ho', 'casau', 'bo', 'xac'] as const), ...p3(), n: 3 }), haO: () => ({ t: 'haO', kind: 'soi', ...p3(), coins: 20 }),
  ban: () => ({ t: 'ban', kind: any(SHOTS), ...p3(), tx: r(-40, 40), ty: 0, tz: r(-40, 40), dur: r(0.2, 1.4), mine: Math.random() < 0.1 }), phunLua: () => ({ t: 'phunLua', ...p3(6), dx: 1, dz: 0, r: 8 }),
  trung: () => ({ t: 'trung', kind: any(HITS), ...p3(), dmg: 20, r: any([0, 3]), crit: Math.random() < 0.2, foe: 1, mine: Math.random() < 0.15 }), chem: () => ({ t: 'chem', who: any(['self', 'foe', 'leLoi'] as const), ...p3(16), face: 0, r: 2 }),
  chet: () => ({ t: 'chet', kind: any(FOES), ...p3(), mine: false, body: true }), xacDay: () => ({ t: 'xacDay', ...p3(), big: Math.random() < 0.05 }), xacGom: () => ({ t: 'xacGom', ...p3(), by: any([1, 2, 3] as const) }), xacThieu: () => ({ t: 'xacThieu', n: 5, coins: 14, ...p3(20) }),
  roi: () => ({ t: 'roi', res: 'tien', n: 3, ...p3() }), gat: () => ({ t: 'gat', kind: any(NODES), res: 'go', n: 2, ...p3(20), done: Math.random() < 0.2, self: Math.random() < 0.5 }), cung: () => ({ t: 'cung', need: 1, ...p3(3) }), gop: () => ({ t: 'gop', res: 'go', n: 5 }),
  xay: () => ({ t: 'xay', kind: any([...WORK_ORDER, 'loi'] as const), level: any([1, 2, 3] as const), ...p3(20), id: 1 }), thao: () => ({ t: 'thao', kind: 'kho', ...p3(20) }), sua: () => ({ t: 'sua', ...p3() }),
  danhNha: () => ({ t: 'danhNha', id: 1, kind: any([...WORK_ORDER, 'loi'] as const), ...p3(), dmg: 30 }), sapNha: () => ({ t: 'sapNha', id: 1, kind: any(WORK_ORDER), level: any([1, 2, 3] as const), ...p3() }), thuLua: () => ({ t: 'thuLua', n: 9, ...p3(20) }),
  dau: () => ({ t: 'dau', dmg: 12 }), nga: () => ({ t: 'nga' }), dayLai: () => ({ t: 'dayLai' }), lan: () => ({ t: 'lan', ...p3(2), dx: 1, dz: 0, dur: 0.3, horse: Math.random() < 0.3 }), kn: () => ({ t: 'kn', n: 3, ...p3() }),
  lenCap: () => ({ t: 'lenCap', who: any(['self', 'leLoi'] as const), level: 3 }), hoc: () => ({ t: 'hoc', who: 'self', talent: 'x' }), gap: () => ({ t: 'gap', hero: any(HEROES) }), theo: () => ({ t: 'theo', hero: any(HEROES) }), ngaTuong: () => ({ t: 'ngaTuong', hero: any(HEROES), ...p3() }),
  noi: () => ({ t: 'noi', hero: any(HEROES), text: '' }), chieu: () => ({ t: 'chieu', who: any(['self', 'leLoi'] as const), skill: any(SKILLS), ...p3(12), dx: 1, dz: 0 }), dungCu: () => ({ t: 'dungCu', tier: 2 }), vuKhi: () => ({ t: 'vuKhi', weapon: 'no' }), moKhoa: () => ({ t: 'moKhoa', kind: any(WORK_ORDER) }),
  thuyen: () => ({ t: 'thuyen', gate: 0, ...p3(100), yaw: 0 }), dot: () => ({ t: 'dot', n: Math.round(r(5, 300)), gate: any([0, 1, 2]) }), bossDen: () => ({ t: 'bossDen', kind: 'toaDo', ...p3() }), bossDon: () => ({ t: 'bossDon', kind: 'oMaNhi', act: any(['quay', 'lao', 'thet', 'bua', 'muaTen']), ...p3(20), r: 5, dx: 1, dz: 0 }),
  tuVa: () => ({ t: 'tuVa', early: 0.5 }), pha: () => ({ t: 'pha', phase: any(['sang', 'giac', 'chieu', 'dem', 'rangDong', 'thua', 'thang'] as const), day: 2 }), khong: () => ({ t: 'khong', why: 'thieu' }),
}
/** the busy ones come by the hundred, the rest now and then */
const BUSY: Ev['t'][] = ['ban', 'trung', 'chem', 'chet', 'danhNha', 'roi', 'kn', 'gat', 'xacGom', 'xacDay', 'sua']
const RARE = (Object.keys(MAKE) as Ev['t'][]).filter(k => !BUSY.includes(k))
const storm = (say: (e: Ev) => void, dt: number, perSec: number) => { for (let i = 0, n = perSec * dt + Math.random(); i < n - 1 || (i < n && Math.random() < 0.5); i++) say(MAKE[any(BUSY)]()); if (Math.random() < dt * 5) say(MAKE[any(RARE)]()) }

/** a stage with so many foes of a kind standing about, for the crowd */
function stage(n = 0, kind: FoeKind = 'bo', at = 30, phase: Phase = 'giac'): World {
  const sim = new Sim(5), { w } = sim
  w.s.phase = phase; w.s.left = w.s.length = Infinity
  if (n) w.army.spawn(kind, n, at, 0, 6)
  for (let i = 0; i < w.s.foes.n; i++) w.s.foes.speed[i] = 2
  return w
}
/** One event of each sort by itself, or a storm of them, through the whole desk. */
const single = (ev: Ev, sec = 3) => { const w = stage(0, 'bo', 30, 'sang'); let said = false; return render(sec, (e, t, dt) => { if (t === 0) e.screen('choi'); if (t > 0.1 && !said) { said = true; e.on(ev) } e.update(dt, w, { x: 0, z: 0 }) }, { vol: [0, 0.85] }) }
const wild = (sec: number, perSec: number) => { const w = stage(300); return render(sec, (e, t, dt) => { if (t === 0) e.screen('choi'); storm(q => e.on(q), dt, perSec); e.update(dt, w, { x: 0, z: 0 }) }) }
const crowd = (n: number, kind: FoeKind, at: number, sec = 6) => { const w = stage(n, kind, at); return render(sec, (e, t, dt) => { if (t === 0) e.screen('choi'); e.update(dt, w, { x: 0, z: 0 }) }, { vol: [0, 0.85] }) }

const live = new LoaSound(), A = { NAMES, NEW: Object.keys(LOA), take, render, game, reach, single, wild, crowd, meter, bands, sheet, storm, stage, MAKE, live, round, dB, Sim, Bot, STEP, HERO, SKILLS }
Object.assign(globalThis, { A, __ready: true })

// ---- by hand

const app = document.getElementById('app')!, HERE = { x: 0, z: 4, yaw: 0 }
const el = <K extends keyof HTMLElementTagNameMap>(k: K, text = '', on?: () => void) => { const e = document.createElement(k); e.textContent = text; if (on) e.addEventListener('click', on); return e }
let world = stage(0, 'bo', 30, 'sang'), play: { sim: Sim; bot: Bot } | null = null, rain = 0, acc = 0, last = performance.now(), slow = 0, steps = 0
/** updates that took more than 4 ms, and when */
const late: string[] = []
Object.assign(A, { late })
live.greet()
const info = el('pre')
const use = (w: World, s: Screen = 'choi') => { live.unlock(); play = null; world = w; live.screen(s) }
const frame = (now: number) => {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (play) { acc += dt; while (acc >= STEP) { play.bot.update(STEP); play.sim.step(STEP); acc -= STEP } for (const e of play.sim.drain()) live.on(e); HERE.x = play.sim.s.self.x; HERE.z = play.sim.s.self.z } else { HERE.x = 0; HERE.z = 4 }
  if (rain) storm(e => live.on(e), dt, rain)
  const t0 = performance.now()
  live.update(dt, play ? play.sim.w : world, HERE)
  const ms = performance.now() - t0
  slow = Math.max(slow * 0.995, ms)
  if (ms > 4) late.push(`${Math.round(now)}: ${ms.toFixed(1)}`)
  if (!(steps++ % 15)) info.textContent = JSON.stringify(live.peep) + `  chậm nhất ${slow.toFixed(1)} ms${play ? `  ngày ${play.sim.s.day} ${play.sim.s.phase} ${play.sim.s.foes.n} giặc` : ''}${live.fault ? '\n' + String(live.fault) : ''}`
}
requestAnimationFrame(frame)
const slide = (name: string, v: number, on: (v: number) => void) => { const l = el('label', name + ' '), i = el('input'); i.type = 'range'; i.min = '0'; i.max = '1'; i.step = '0.01'; i.value = String(v); i.oninput = () => on(+i.value); l.append(i); return l }
const vol: [number, number] = [0.7, 0.85]
app.append(el('h1', 'Loa Thành: phòng nghe'), el('p', 'Bấm một cảnh, một chuyện hay một âm để nghe.'), slide('Nhạc', vol[0], v => { vol[0] = v; live.volume(...vol) }), slide('Tiếng', vol[1], v => { vol[1] = v; live.volume(...vol) }), info)
app.append(el('h2', 'Cảnh'), el('button', 'màn hình mở đầu', () => use(stage(0, 'bo', 30, 'sang'), 'mo')))
for (const p of ['sang', 'giac', 'chieu', 'dem', 'rangDong', 'thang', 'thua'] as const) app.append(el('button', p, () => { use(stage(p === 'giac' ? 60 : p === 'dem' ? 40 : 0, p === 'dem' ? 'xac' : 'bo', 34, p)); live.on({ t: 'pha', phase: p, day: 2 }) }))
app.append(el('button', 'sắp hết sáng', () => { use(stage(0, 'bo', 30, 'sang')); const s = world.s; s.left = 11; const q = setInterval(() => { s.left -= 0.05; if (s.left <= 0) { clearInterval(q); s.phase = 'giac'; s.left = Infinity; live.on({ t: 'pha', phase: 'giac', day: 2 }) } }, 50) }))
app.append(el('h2', 'Đám đông'))
for (const [n, k, at] of [[12, 'bo', 24], [300, 'bo', 60], [1500, 'bo', 34], [80, 'ky', 30], [200, 'xac', 26], [2, 'xacKhong', 20], [3, 'xe', 16]] as const) app.append(el('button', `${n} ${k} cách ${at}`, () => use(stage(n, k, at, k.startsWith('xac') ? 'dem' : 'giac'))))
app.append(el('button', 'mưa sự kiện', () => { live.unlock(); live.screen('choi'); rain = rain ? 0 : 400 }))
app.append(el('h2', 'Máy tự chơi'))
for (const [d, p] of [[1, 'sang'], [2, 'giac'], [4, 'giac'], [5, 'giac'], [6, 'dem'], [8, 'giac']] as const) app.append(el('button', `ngày ${d}: ${p}`, () => { live.unlock(); play = reach(d, p); live.screen('choi') }))
app.append(el('button', 'tạm dừng', () => live.screen('dung')), el('button', 'chơi tiếp', () => live.screen('choi')))
app.append(el('h2', 'Chuyện xảy ra'))
for (const k of Object.keys(MAKE) as Ev['t'][]) app.append(el('button', k, () => { live.unlock(); live.screen('choi'); const e = MAKE[k]() as Ev & { x?: number; z?: number }; if (e.x !== undefined) { e.x *= 0.2; e.z! *= 0.2 } live.on(e) }))
app.append(el('h2', 'Chiêu'))
for (const q of SKILLS) app.append(el('button', q.name, () => { live.unlock(); live.screen('choi'); live.on({ t: 'chieu', who: 'self', skill: q, x: 0, y: 0, z: 4, dx: 1, dz: 0 }) }))
app.append(el('h2', 'Từng âm'))
let bare: AudioContext | null = null
for (const n of NAMES) app.append(el('button', n, () => {
  const ctx = (bare ??= new AudioContext()), t = take(n), b = ctx.createBuffer(t.ch.length, t.ch[0].length, t.sr), q = ctx.createBufferSource(), g = ctx.createGain()
  t.ch.forEach((c, i) => b.getChannelData(i).set(c)); q.buffer = b; g.gain.value = 0.7; q.connect(g); g.connect(ctx.destination); q.start()
  const im = new Image(); im.onload = () => (document.getElementById('view') as HTMLCanvasElement).getContext('2d')!.drawImage(im, 0, 0); im.src = sheet([{ label: n, a: t }], 1, 1400, 260)
}))
void RES
