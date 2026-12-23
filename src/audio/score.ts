/**
 * The music of the game: what is played when, and how one thing turns into the next. A conductor counts beats a
 * little ahead of the audio clock; each scene writes the notes of one beat at a time, so the music can follow
 * the fight from bar to bar and never repeats itself exactly.
 */
import type { EnemyKind, GameState } from '../core/types.ts'
import { ENEMY } from '../core/data.ts'
import { Rng, clamp, damp } from '../core/math.ts'
import { Band, type Tone } from './band.ts'
import { HO } from './instruments.ts'
import {
  BAC, CALLS, DARK, DAWN, DAY, LEAD, LOST, OAN, RISE, RUN, TITLE, XUAN, beats, cents, flute, line, lute, strokes, zither,
  type Blow, type Mode, type Note, type Pluck,
} from './tune.ts'

export type SceneName = 'mo' | 'ngay' | 'hoangHon' | 'dem' | 'hoTinh' | 'mocTinh' | 'nguTinh' | 'dinh' | 'rangDong' | 'thang' | 'thua'

interface Scene {
  tempo(): number
  /** `k` beats since the scene began, `t` the time of this beat, `q` seconds to the next */
  beat(k: number, t: number, q: number): void
}
/** how a scene takes over: on which beat, and seconds for the old one to die away */
const ENTER: Record<SceneName, readonly ['now' | 'beat' | 'bar', number]> = {
  mo: ['now', 2], ngay: ['beat', 1.8], hoangHon: ['now', 0.35], dem: ['beat', 1.4], hoTinh: ['beat', 0.8], mocTinh: ['beat', 0.8], nguTinh: ['beat', 0.8],
  dinh: ['now', 0.3], rangDong: ['now', 1.1], thang: ['beat', 1.2], thua: ['now', 0.5],
}
const BOSSES: EnemyKind[] = ['hoTinh', 'mocTinh', 'nguTinh']

// ---- written rhythms, sixteen steps to the bar: X hard, x plain, o soft; 1..8 the row of war drums low to high, a..h the same softly

const VILLAGE = {
  mo: ['x..x..x...x.x...', 'x..x..x.x...x...', '..x...x...x.x.x.', 'x...x.x...x..x..'].map(beats),
  con: ['o.....o.o...o...', 'o...o.o...o.o.oo', 'o..o..o.o.....o.'].map(beats),
  cac: ['....x.......x...', '....x.......x.x.', '....x..x....x...'].map(beats),
  senh: ['x.o.x.o.x.o.x.oo', 'x.oox.o.x.oox.o.', 'x.o.x.oox.o.x.o.'].map(beats),
}
/** the night, from a heartbeat to the storming of the wall: big drum, row, rim, two bars each */
const WAR: { cai: string; row: string; cac: string }[][] = [
  [
    { cai: 'X.........o.....|................', row: '................|................', cac: '' },
    { cai: 'X.........o.....|......o.x.......', row: '................|................', cac: '' },
    { cai: 'X.......o.......|..........o.x...', row: '................|............a.b.', cac: '' },
  ],
  [
    { cai: 'X.......x.......|X.......x.....o.', row: '....a.....a.....|....a.b...a.b.c.', cac: '............x...|............x...' },
    { cai: 'X.........x.....|X.....x...x.....', row: '......b.....a...|....a...b...b.a.', cac: '....x.......x...|....x.......x...' },
  ],
  [
    { cai: 'X.......x.....x.|X.......x...x...', row: '3.a.c.3.a.5.c.aa|3.a.c.3.5.4.3.2.', cac: '....x.......x...|....x.......x.xx' },
    { cai: 'X.....x.x.......|X.....x.x...x.x.', row: '1.aa3.a.1.aa3.c.|1.aa3.c.5.cc3.a.', cac: '....x.......x...|....x..x....x...' },
    { cai: 'X.......x.x.....|X...x...x.x.x...', row: 'a.3.a.3.aa3.5.3.|a.3.a.3.cc5.6.4.', cac: '....x.......x...|....x.......x...' },
  ],
  [
    { cai: 'X.....x.X.......|X.....x.X...X.X.', row: '1.cc3.cc5.ee3.cc|1.cc3.cc6.ff7654', cac: '....x.......x...|....x.......x.xx' },
    { cai: 'X..x..x.X..x..x.|X..x..x.X.x.x.x.', row: '5.cc5.cc5.7.6.5.|3.cc3.cc3.5.7.8.', cac: '..x...x...x...x.|..x...x...x...x.' },
    { cai: 'X...x...X...x...|X...x...X.X.X.x.', row: 'aa3caa3caa5e4c3a|aa3caa3ccc6e5d4c', cac: '....x.......x...|....x.......x.xx' },
  ],
  [
    { cai: 'X..X..X.X..X..X.|X..X..X.X.X.X.X.', row: '5cc5cc5c7ee7ee7e|3aa3aa3a5cc56778', cac: '....X.......X...|....X.......X.XX' },
    { cai: 'X.X...X.X.X...X.|X.X...X.X.X.XXX.', row: '1aa3cc5e6ff5dd3c|1aa3cc5e7gg6ff54', cac: '....X.......X...|....X.......X...' },
    { cai: 'X...X...X...X...|X...X...X.X.X.XX', row: '3c3c5e5e6f6f7g7g|8h7g6f5e4d3c2b1a', cac: '..x...x...x...x.|..x...x...x...x.' },
  ],
].map(l => l.map(p => ({ cai: beats(p.cai), row: beats(p.row), cac: beats(p.cac) })))
/** a bar that throws the phrase over into the next one */
const FILL = ['', '............a.b.', '........a.b.c.d.', '3.3.4.4.5566778.', '1122334455667788'].map(beats)

const FOX = { mo: beats('x..x..x.x..x..x.|x..x..x.x.x.x.x.'), run: "151'3'1'565 151'4'3'1'53", wail: "5---+1'--- +6-+5----- 3-----+4- --+3-+1---" }
const TREE = { cai: beats('X.....o.X.......|X.....o.X...x.x.'), row: beats('1.....a.1.......|1.....a.1...a.b.'), run: '1..13.1. 1..14.31', gong: '5.1\'.5.3\'. 4.1\'.5.1\'.' }
/** twelve steps to the bar: the sea heaves */
const FISH = { up: '1.a2.b3.c4d5', down: '7ge6fd5cb3a.', cai: 'X.....x.....', run: ["151'3'1'5151'4'3'1'", "151'5'3'1'651'653"] }
const FEAST = { cai: beats('X..x..X.X..x..x.|X..x..X.X.x.x.xx'), con: beats('x.oox.oox.oox.oo|x.oox.oox.x.xoxo') }

const due = <T extends { b: number }>(a: readonly T[], k: number) => a.filter(e => e.b >= k - 1e-6 && e.b < k + 1 - 1e-6)
/** Reads one beat of a written rhythm. */
const tap = (s: string, k: number, per: number, t: number, q: number, f: (c: string, t: number, i: number) => void) => {
  if (!s) return
  const n = Math.round(s.length / per), i0 = (k % n) * per
  for (let i = 0; i < per; i++) { const c = s[i0 + i]; if (c && c !== '.') f(c, t + (i / per) * q, i) }
}
/** seconds; long enough for a strum to run into its beat */
const AHEAD = 0.42
const HARD: Record<string, number> = { X: 0.95, x: 0.7, o: 0.42 }

export class Score {
  private ctx: BaseAudioContext
  private band: Band
  private r: Rng
  private s: GameState | null = null
  private name: SceneName | '' = ''
  private scene: Scene | null = null
  private next: SceneName | null = null
  private k = 0
  private at = 0
  /** how far ahead of the clock notes are written; grows on machines that stutter */
  private ahead = AHEAD
  /** 0..1: how hard the night is pressing */
  heat = 0
  /** 0..1: how much of a village there is */
  private busy = 0
  private left = Infinity
  private turnOfDay = 0

  constructor(ctx: BaseAudioContext, band: Band, seed = (Math.random() * 1e9) | 0) { this.ctx = ctx; this.band = band; this.r = new Rng(seed) }

  get playing() { return this.name }
  /** scenes for which a recording plays: here only the drums that call the night are left */
  covered: (s: SceneName) => boolean = () => false
  /** what should be heard now, before the beat has come round to it */
  want: SceneName | '' = ''
  /** seconds of daylight left */
  get daylight() { return this.left }

  // ---- the conductor

  update(dt: number, s: GameState, title: boolean) {
    this.s = s
    this.listen(dt, s)
    const want = (this.want = this.pick(s, title)), now = this.ctx.currentTime
    if (want !== (this.next ?? this.name)) {
      this.next = want === this.name ? null : want
      if (this.next && (!this.scene || ENTER[want][0] === 'now')) this.change(now + 0.03)
    }
    this.ahead = clamp(Math.max(this.ahead * 0.997, dt * 3), AHEAD, 0.8)
    // after a long stop pick up the beat from here instead of hurrying after it
    if (this.at < now - 0.02) this.at = now + 0.04
    while (this.scene && this.at < now + this.ahead) {
      if (this.next && (ENTER[this.next][0] === 'beat' || this.k % 4 === 0)) this.change(this.at)
      const q = 60 / this.scene.tempo()
      this.scene.beat(this.k++, this.at, q)
      this.at += q
    }
  }

  private change(t: number) {
    const name = this.next!
    if (this.scene) this.band.fade(t, ENTER[name][1], name === 'hoangHon' || name === 'thua' || name === 'dinh')
    this.next = null; this.name = name; this.k = 0; this.at = t
    this.scene = this.write(name)
  }

  private pick(s: GameState, title: boolean): SceneName {
    if (title) return 'mo'
    if (s.phase === 'dem') {
      if (s.finale) return 'dinh'
      for (const e of s.enemies) if (BOSSES.includes(e.kind)) return e.kind as SceneName
      return 'dem'
    }
    return s.phase
  }

  /** What the players hear of the fight. */
  private listen(dt: number, s: GameState) {
    let near = 0, boss = 0
    if (s.phase === 'dem') for (const e of s.enemies) {
      const r = Math.hypot(e.x, e.z), big = ENEMY[e.kind].linh
      if (big >= 40) { boss = 1; continue }
      near += Math.min(0.25, 0.035 + big * 0.012) * clamp((44 - r) / 34)
    }
    const goal = s.phase !== 'dem' ? 0 : clamp(0.62 * (1 - Math.exp(-near * 1.15)) + 0.45 * (1 - s.drumHp / s.drumMax) + 0.055 * Math.max(0, s.water - 0.5) + 0.14 * boss + 0.12 * Math.min(1, s.enemies.length / 30))
    this.heat = damp(this.heat, goal, goal > this.heat ? 0.9 : 0.16, dt)
    this.busy = clamp(s.buildings.length / 14)
    this.left = s.phase === 'ngay' ? s.dayLeft : Infinity
  }

  // ---- from written notes to sound

  private hz = (m: Mode, p: number, base: number) => base * 2 ** (cents(m, p) / 1200)

  private pluck(who: 'tranh' | 'nguyet', m: Mode, base: number, n: Pluck, t: number, q: number, v: number) {
    const late = this.r.range(-0.006, 0.01), hz = this.hz(m, n.p, base)
    if (who === 'nguyet') { this.band.nguyet(t + late, hz, v * n.v, n.d * q, n.how); return }
    if (n.sweep) { const c = Math.abs(n.sweep), d = Math.sign(n.sweep); this.band.sweep(t + late, Array.from({ length: c }, (_, i) => this.hz(m, n.p + (i + 1) * -d, base)).reverse(), v * 0.8) }
    this.band.tranh(t + late, hz, v * n.v, n.d * q, n.how)
  }
  private tones(m: Mode, base: number, a: Blow[], t: number, q: number, b0: number): Tone[] {
    return a.map(n => ({ t: t + (n.b - b0) * q, d: n.d * q, hz: this.hz(m, n.p, base), tie: n.tie, how: n.how, grace: n.grace ? this.hz(m, n.p + n.grace, base) : 0 }))
  }
  private drums(p: { cai: string; row: string; cac: string }, k: number, t: number, q: number, v: number, per = 4) {
    const r = this.r, j = () => r.range(-0.004, 0.004)
    tap(p.cai, k, per, t, q, (c, u) => this.band.cai(u + j(), HARD[c] * v))
    tap(p.cac, k, per, t, q, (c, u) => this.band.cac(u + j(), HARD[c] * v * 0.8))
    this.row(p.row, k, t, q, v, per)
  }
  private row(s: string, k: number, t: number, q: number, v: number, per = 4) {
    tap(s, k, per, t, q, (c, u, i) => {
      const hard = c < 'A'
      this.band.row(hard ? +c - 1 : c.charCodeAt(0) - 97, u + this.r.range(-0.004, 0.004), (hard ? (i ? 0.78 : 0.9) : 0.42) * v * this.r.range(0.92, 1.06))
    })
  }

  /** a recording is playing: keep the count, and strike only for the end of the day */
  private bare(day: boolean): Scene {
    return {
      tempo: () => {
        if (!day || this.left > 10.6 || this.left <= 0) return 60
        const rest = Math.max(0.2, this.left - (this.at - this.ctx.currentTime)), n = Math.max(1, Math.round(rest))
        return clamp((n * 60) / rest, 50, 74)
      },
      beat: (_, t, q) => { const left = this.left - (t - this.ctx.currentTime); if (day && left < 10.3 && left > 0) this.call(t, q, left) },
    }
  }

  private write(name: SceneName): Scene {
    if (this.covered(name)) return this.bare(name === 'ngay')
    switch (name) {
      case 'mo': return this.title()
      case 'ngay': return this.day(false)
      case 'thang': return this.day(true)
      case 'hoangHon': return this.dusk()
      case 'dem': return this.night()
      case 'hoTinh': return this.fox()
      case 'mocTinh': return this.tree()
      case 'nguTinh': return this.fish()
      case 'dinh': return this.finale()
      case 'rangDong': return this.dawn()
      case 'thua': return this.lost()
    }
  }

  // ---- the title: one string, a gong far off, a lot of air

  private title(): Scene {
    const { band, r } = this
    let i = r.int(0, 1), say: Blow[][] = []
    return {
      tempo: () => 57 * r.range(0.97, 1.03),
      beat: (k, t, q) => {
        const p = k % 16
        if (p === 0) { say = strokes(TITLE[i % TITLE.length], XUAN); i++ }
        for (const s of say) if (s[0].b >= p && s[0].b < p + 1) band.bau(this.tones(XUAN, HO * 2, s, t, q, p), 0.85)
        if (k % 32 === 0) band.chieng('chiengLon', t, 0.5)
        if (k % 32 === 13) band.chieng('congLon', t, 0.36, 1)
        if (k % 32 === 28) band.chieng('congLon', t, 0.3, 1.3348)
        // the zither answers from the far side of the yard
        if (p === 13 && r.chance(0.7)) {
          const top = r.pick([5, 7, 8])
          band.sweep(t, Array.from({ length: 7 }, (_, j) => this.hz(XUAN, top - 7 + j, HO * 2)), 0.42, 0.06)
          band.tranh(t, this.hz(XUAN, top, HO * 2), 0.5, 3 * q, 'rung')
          if (r.chance(0.5)) band.tranh(t + 1.5 * q, this.hz(XUAN, top - 2, HO * 2), 0.36, 2 * q, 'thang')
        }
      },
    }
  }

  // ---- the day, and the feast when it is all over: the same tune, walking or dancing

  private day(feast: boolean): Scene {
    const { band, r } = this
    let i = feast ? 0 : (this.turnOfDay++ * 2) % DAY.length, from = 0, len = 16, rest = false, first = true, lead = 'f'
    let z: Pluck[] = [], l: Pluck[] = [], f: Blow[][] = [], b: Blow[][] = []
    let mo = '', con = '', cac = '', senh = ''
    const pace = feast ? 108 : 91 + (this.s?.night ?? 1) * 1.6
    const phrase = (k: number) => {
      from = k
      const busy = feast ? 0.95 : this.busy
      // every so often the tune takes a breath and only the hands go on
      rest = !first && !rest && i % 2 === 0 && r.chance(feast ? 0.25 : 0.55)
      mo = r.pick(VILLAGE.mo); con = r.pick(VILLAGE.con); cac = r.pick(VILLAGE.cac); senh = r.pick(VILLAGE.senh)
      if (rest) {
        len = 8; f = []; b = []
        const h: Note[] = [{ b: 0, d: 4, p: r.pick([0, 3]), tie: false }, { b: 4, d: 4, p: 0, tie: false }]
        l = lute(h, BAC, 2, busy, r); z = busy > 0.2 ? zither(h, BAC, 0.3, r).map(n => ({ ...n, v: n.v * 0.7 })) : []
        return
      }
      const sk = DAY[i % DAY.length]
      len = 16; lead = feast ? 'f' : LEAD[i % DAY.length]
      z = zither(sk, BAC, lead === 't' ? 0.45 + busy * 0.4 : lead === 'b' ? 0.05 : busy * 0.6, r)
      if (lead === 'b') z = z.filter(n => n.b % 1 === 0 && r.chance(0.6))
      l = lute(sk, BAC, 4, 0.2 + busy, r)
      f = lead === 'f' || (lead === 't' && busy > 0.55 && r.chance(0.5)) ? flute(sk, BAC, r) : []
      // when the flute only answers, it enters halfway
      if (lead === 't') f = f.filter(a => a[0].b >= 7.5)
      b = lead === 'b' ? strokes(sk.map(n => ({ ...n, tie: n.tie || (n.b % 1 !== 0 && r.chance(0.5)) })), BAC) : []
      i++; first = false
    }
    return {
      tempo: () => {
        if (this.left > 10.6 || this.left <= 0) return pace
        // the last ten seconds: count so that the great stroke falls on a beat
        const rest = Math.max(0.2, this.left - (this.at - this.ctx.currentTime)), n = Math.max(1, Math.round((rest * pace) / 60))
        return clamp((n * 60) / rest, pace * 0.86, pace * 1.2)
      },
      beat: (k, t, q) => {
        if (k === 0 || k - from >= len) phrase(k)
        const p = k - from, busy = feast ? 0.95 : this.busy, left = feast ? Infinity : this.left - (t - this.ctx.currentTime), calm = left > 5
        const loud = feast ? 1 : 0.92
        for (const n of due(z, p)) if (calm) this.pluck('tranh', BAC, HO * 2, n, t + (n.b - p) * q, q, (lead === 't' || rest ? 1 : lead === 'b' ? 0.6 : 0.72) * loud)
        for (const n of due(l, p)) this.pluck('nguyet', BAC, HO, n, t + (n.b - p) * q, q, 0.85 * loud)
        if (left > 7) {
          for (const a of f) if (a[0].b >= p && a[0].b < p + 1) band.sao(this.tones(BAC, HO * 4, a, t, q, p), lead === 'f' ? 0.9 : 0.6)
          for (const a of b) if (a[0].b >= p && a[0].b < p + 1) band.bau(this.tones(BAC, HO * 2, a, t, q, p), 0.8)
        }
        // hands: a wooden fish, then a drum and rim, then coins, as the houses fill
        const sw = (u: number, j: number) => u + (j % 2 ? q * 0.02 : 0)
        if (busy > 0.14) tap(mo, k, 4, t, q, (c, u, j) => band.hit(j ? 'moCao' : 'moTram', 'go', sw(u, j), HARD[c] * 0.55))
        if (busy > 0.4) { tap(con, k, 4, t, q, (c, u, j) => band.con(sw(u, j), HARD[c] * 0.95)); tap(cac, k, 4, t, q, (c, u, j) => band.cac(sw(u, j), HARD[c] * 0.5)) }
        if (busy > 0.62) tap(senh, k, 4, t, q, (c, u, j) => band.hit(c === 'x' ? 'senhGo' : 'senhLac', 'lach', sw(u, j), HARD[c] * 0.7))
        if (p === len - 4 || p === len - 2) band.hit('songLoan', 'lach', t, p === len - 4 ? 0.8 : 0.55)
        if (p === 0 && busy > 0.75) band.chieng('congNho', t, 0.4, r.pick([0.6674, 1]))
        if (feast) this.feast(k, t, q)
        else if (left < 10.3) this.call(t, q, left)
      },
    }
  }
  private feast(k: number, t: number, q: number) {
    const { band } = this, soft = k > 64 ? 0.62 : 1
    tap(FEAST.cai, k, 4, t, q, (c, u) => band.cai(u, HARD[c] * 0.8 * soft))
    tap(FEAST.con, k, 4, t, q, (c, u) => band.con(u, HARD[c] * 0.8 * soft))
    if (k % 16 === 0) { band.hit('chapChoa', 'lach', t, 0.8 * soft); band.chieng('congLon', t, 0.6 * soft, 1.3348) }
    if (k % 16 === 8) band.chieng('congLon', t, 0.45 * soft, 1)
    if (k < 64 && k % 16 === 15) band.men(t, 0.5)
  }
  /** The last seconds of light: the drums are fetched, one hand, two hands, then a roll into the great stroke. */
  private call(t: number, q: number, left: number) {
    const { band } = this, near = 1 - left / 10.3
    const n = left > 6.4 ? 1 : left > 3.2 ? 2 : 4
    for (let i = 0; i < n; i++) {
      const v = 0.34 + 0.5 * near + (i ? -0.12 : 0) + (n === 4 ? 0.1 * (i / 4) : 0)
      band.cai(t + (i / n) * q, v)
      if (n > 1) band.con(t + ((i + 0.5) / n) * q, v * 0.7)
    }
    if (n === 4) for (let i = 0; i < 4; i++) band.row(1 + i, t + (i / 4) * q, 0.4 + near * 0.35)
  }

  /** Four seconds in which the night burns outward. The stroke itself is an effect; here only what is left of the air. */
  private dusk(): Scene {
    const { band } = this
    return {
      tempo: () => (this.k < 4 ? 60 : 120),
      beat: (k, t) => {
        if (k === 0) band.chieng('chiengLon', t + 0.02, 0.95)
        else if (k === 2) { band.cai(t, 0.34); band.cai(t + 0.32, 0.22) }
        else if (k === 3) { band.cai(t, 0.44); band.cai(t + 0.32, 0.3); band.chieng('congLon', t + 0.1, 0.3, 0.8909) }
      },
    }
  }

  // ---- the night

  private level = 0
  /** 0 a heartbeat .. 4 the storming of the wall. Slow to change its mind. */
  private weigh() {
    const step = [0.15, 0.33, 0.54, 0.75]
    while (this.level < 4 && this.heat > step[this.level] + 0.03) this.level++
    while (this.level > 0 && this.heat < step[this.level - 1] - 0.05) this.level--
    return this.level
  }

  private night(): Scene {
    const { band, r } = this
    let L = 0, was = 0, p = WAR[0][0], run = RUN[0], say: Blow[][] = [], call: Blow[][] = [], i = r.int(0, 3), hush = false
    this.level = 0
    return {
      tempo: () => 93 + 25 * clamp(this.heat * 1.15),
      beat: (k, t, q) => {
        const c = k % 16, bar = k >> 2
        if (k % 4 === 0) { was = L; L = this.weigh() }
        if (k % 8 === 0 || (L !== was && k % 4 === 0)) { p = r.pick(WAR[L]); if (r.chance(0.6)) run = r.pick(RUN) }
        const fill = L > 0 && bar % 8 === 7, v = 0.8 + L * 0.05
        if (L > was && k % 4 === 0) { band.cai(t, 0.95); if (L > 2) band.hit('chapChoa', 'lach', t, 0.7) }
        this.drums(fill ? { ...p, row: '' } : p, k % 8, t, q, v)
        if (fill) this.row(FILL[L], k % 4, t, q, v * (0.7 + 0.1 * (k % 4)))

        // bronze keeps the long count
        if (L < 2) { if (c === 0) band.chieng('chiengLon', t, 0.62); if (c === 8 && r.chance(0.8)) band.chieng('congLon', t, 0.42, r.pick([1, 0.8909])) }
        else { if (c === 0) band.chieng('chiengLon', t, 0.7); if (L > 2) this.hocket(k, t, q, 0.42 + L * 0.04) }

        // low strings
        if (L === 1) { if (k % 2 === 0) this.pluck('nguyet', OAN, HO, { b: 0, d: 1.2, p: [0, 0, -2, 0, 0, 1, -2, -2][(k >> 1) % 8], v: 0.8, how: 'thang' }, t, q, 0.8) }
        else if (L > 1) for (const n of due(run, k % 4)) this.pluck('nguyet', OAN, HO, { ...n, v: n.b % 1 ? 0.66 : 0.9, how: 'thang' }, t + (n.b - (k % 4)) * q, q, 0.92)

        // the voice of the night: the monochord while there is room for it, then the zither and the flute above the drums
        if (c === 0) {
          hush = !hush && r.chance(L ? 0.35 : 0.5)
          say = L < 3 && !hush ? strokes(DARK[i++ % DARK.length], OAN) : []
          call = L > 2 ? flute(r.pick(CALLS), OAN, r) : []
        }
        for (const s of say) if (s[0].b >= c && s[0].b < c + 1) band.bau(this.tones(OAN, HO * 2, s, t, q, c), L ? 0.95 : 0.8)
        for (const s of call) if (s[0].b >= c && s[0].b < c + 1) band.sao(this.tones(OAN, HO * 4, s, t, q, c), 0.95)
        if (L > 1 && c >= 8) for (const n of due(run, k % 4)) if (L > 2 || n.b % 1 === 0) this.pluck('tranh', OAN, HO * 2, { ...n, p: n.p + (n.b % 1 ? 5 : 0), v: n.b % 1 ? 0.5 : 0.75, how: n.d >= 1 ? 'rung' : 'thang', sweep: n.b === 0 && c === 8 ? -7 : 0 }, t + (n.b - (k % 4)) * q, q, 0.75)
        if (L > 3 && k % 16 === 15) band.men(t, 0.42)
      },
    }
  }
  /** Gongs of the highlands: each man has one note and one moment, and together they are a tune. */
  private hocket(k: number, t: number, q: number, v: number) {
    const N = [3, 5, 4, 6, 3, 5, 7, 5], at = [0, 1.5, 2, 3, 0.5, 1, 2.5, 3.5]
    const i = k % 4
    at.forEach((b, j) => { if (Math.floor(b) === i) this.band.chieng('congNho', t + (b - i) * q, v * (b % 1 ? 0.75 : 1), this.hz(OAN, N[j], HO) / 220.2, 0.26) })
  }

  // ---- the great ones

  /** Hồ Tinh: three, three, two. Light feet and a wail that slides. */
  private fox(): Scene {
    const { band, r } = this
    const run = line(OAN, FOX.run), wail = strokes(line(OAN, FOX.wail), OAN)
    let L = 0
    this.level = Math.min(this.level, 2)
    return {
      tempo: () => 120 + 12 * this.heat,
      beat: (k, t, q) => {
        if (k % 4 === 0) L = Math.max(1, this.weigh())
        const b = k % 8, c = k % 32
        for (const n of due(run, b)) {
          const lift = [0, 3, 6].includes((n.b % 4) * 2)
          this.pluck('nguyet', OAN, HO, { ...n, v: lift ? 0.95 : 0.55, how: 'thang' }, t + (n.b - b) * q, q, 0.95)
          if (c >= 16 || L > 2) this.pluck('tranh', OAN, HO * 4, { ...n, v: lift ? 0.7 : 0.42, how: lift ? 'mo' : 'thang' }, t + (n.b - b) * q, q, 0.7)
        }
        tap(FOX.mo, b, 4, t, q, (x, u, j) => band.hit(j ? 'moCao' : 'moTram', 'go', u, HARD[x] * 0.95))
        if (c < 16) for (const s of wail) if (s[0].b >= c && s[0].b < c + 1) band.bau(this.tones(OAN, HO * 2, s, t, q, c), 0.95)
        if (k % 16 === 0) band.chieng('chiengLon', t, 0.6, 1.1225)
        if (L > 1) this.drums({ cai: beats('X..x..x.X..x..x.'), row: L > 2 ? beats('3cc5cc3c4dd6ee5d') : beats('a..c..a.a..c.ab.'), cac: beats('....x.......x...') }, k, t, q, 0.72 + L * 0.06)
        else tap(beats('X.....o.o.....o.'), k, 4, t, q, (x, u) => band.cai(u, HARD[x] * 0.8))
        if (L > 2 && k % 16 === 15) this.row(FILL[4], 3, t, q, 0.85)
      },
    }
  }

  /** Mộc Tinh: the forest walks. Everything is low, late and heavy, and the gongs count its steps. */
  private tree(): Scene {
    const { band, r } = this
    const run = line(OAN, TREE.run), gong = line(OAN, TREE.gong)
    let L = 0
    this.level = Math.min(this.level, 2)
    return {
      tempo: () => 80 + 12 * this.heat,
      beat: (k, t, q) => {
        if (k % 4 === 0) L = Math.max(1, this.weigh())
        const b = k % 8
        this.drums({ cai: TREE.cai, row: TREE.row, cac: '' }, b, t, q, 1)
        // two sticks fall a hair apart: weight
        if (k % 4 === 0) band.cai(t + 0.045, 0.7, 0.82)
        for (const n of due(run, b)) this.pluck('nguyet', OAN, HO / 2, { ...n, v: 0.95, how: 'thang' }, t + (n.b - b) * q, q, 1)
        for (const n of due(gong, b)) band.chieng('congNho', t + (n.b - b) * q, 0.62, this.hz(OAN, n.p, HO) / 220.2, 0.42)
        if (k % 8 === 0) band.chieng('chiengLon', t, 0.8, 0.8909)
        if (k % 16 === 8) band.chorus(t, 0.5, 0.749, 3)
        if (L > 1) this.row(beats(L > 2 ? 'a.a3a.a3a.a5a.4c' : '....a.......a.c.'), k, t, q, 0.8)
        if (L > 2 && k % 16 === 14) band.men(t, 0.5)
        if (k % 32 === 16) band.sao(this.tones(OAN, HO * 4, strokes(r.pick(CALLS), OAN).flat(), t, q * 1.0, 0), 0.7)
      },
    }
  }

  /** Ngư Tinh: triplets that rise and break like the sea. */
  private fish(): Scene {
    const { band, r } = this
    const runs = FISH.run.map(s => line(OAN, s, 1 / 3)), song = DARK.map(l => strokes(l, OAN))
    let L = 0, i = 0
    this.level = Math.min(this.level, 2)
    return {
      tempo: () => 101 + 14 * this.heat,
      beat: (k, t, q) => {
        if (k % 4 === 0) L = Math.max(1, this.weigh())
        const b = k % 4, up = (k >> 2) % 2 === 0, swell = up ? 0.5 + 0.14 * b : 1 - 0.16 * b
        this.row(up ? FISH.up : FISH.down, b, t, q, swell * (0.75 + 0.07 * L), 3)
        tap(FISH.cai, b, 3, t, q, (x, u) => band.cai(u, HARD[x] * (up ? 0.6 : 1)))
        for (const n of due(runs[(k >> 3) % 2], b)) {
          this.pluck('nguyet', OAN, HO, { ...n, v: n.b % 1 < 0.01 ? 0.92 : 0.6, how: 'thang' }, t + (n.b - b) * q, q, 0.92)
          if (L > 2 && n.b % 1 < 0.01) this.pluck('tranh', OAN, HO * 2, { ...n, v: 0.8, how: 'rung', sweep: b === 0 && !up ? 8 : 0 }, t + (n.b - b) * q, q, 0.8)
        }
        if (k % 8 === 4) { band.chieng('chiengLon', t, 0.85); band.hit('chapChoa', 'lach', t, 0.4 + 0.1 * L) }
        if (k % 32 === 0) i = r.int(0, 3)
        const c = k % 32
        if (c < 16) for (const s of song[i]) if (s[0].b >= c && s[0].b < c + 1) band.bau(this.tones(OAN, HO * 2, s, t, q, c), 0.95)
        if (L > 3 && k % 8 === 7) band.men(t + (2 / 3) * q, 0.45)
      },
    }
  }

  // ---- the end of the story

  /** The contest lasts seventeen seconds, thirty-six beats: one bar of held breath, then a climb without a step down. */
  private finale(): Scene {
    const { band, r } = this
    const f = flute(RISE, BAC, r), z = zither(RISE, BAC, 0.8, r), l = lute(RISE, BAC, 8, 1, r), b = strokes(RISE.map(n => ({ ...n, tie: n.b % 1 !== 0 })), BAC)
    const war = [WAR[2][1], WAR[3][0], WAR[3][1], WAR[4][0]]
    return {
      tempo: () => (60 * 36) / 17,
      beat: (k, t, q) => {
        if (k < 4) {
          if (k === 0) band.chieng('chiengLon', t, 1)
          this.row(k < 2 ? 'a...a...' : 'aabbccdd', k % 2, t, q, 0.6 + 0.12 * k)
          return
        }
        const c = Math.min(k - 4, 31), pair = c >> 3, on = k < 36, push = 0.82 + 0.05 * pair
        this.drums(war[pair], k % 8, t, q, push)
        if (c % 8 === 7) this.row(FILL[4], 3, t, q, 0.95)
        if (c % 8 === 0) { band.hit('chapChoa', 'lach', t, 0.85); band.chieng('chiengLon', t, 0.8, [1, 1.1225, 0.749, 0.749][pair]); band.chorus(t, 0.75, [1, 1.1225, 0.749, 0.749][pair], 3.2) }
        if (!on) return
        for (const n of due(z, c)) this.pluck('tranh', BAC, HO * 2, n, t + (n.b - c) * q, q, 0.95)
        for (const n of due(l, c)) this.pluck('nguyet', BAC, HO, n, t + (n.b - c) * q, q, 1)
        for (const s of f) if (s[0].b >= c && s[0].b < c + 1) band.sao(this.tones(BAC, HO * 4, s, t, q, c), 1)
        for (const s of b) if (s[0].b >= c && s[0].b < c + 1) band.bau(this.tones(BAC, HO * 2, s, t, q, c), 0.75)
      },
    }
  }

  /** Light. The gong lets go, a cock crows somewhere, and the flute wakes up. */
  private dawn(): Scene {
    const { band, r } = this, won = !!this.s?.finale, breath = flute(DAWN, BAC, r)
    return {
      tempo: () => 104,
      beat: (k, t, q) => {
        if (k === 0) {
          band.chieng('congLon', t, won ? 1 : 0.6, 1.3348)
          if (won) { band.cai(t, 1); band.chieng('chiengLon', t, 1); band.hit('chapChoa', 'lach', t, 1); band.men(t, 0.9); band.chorus(t + 0.05, 0.7, 1, 2.6) }
          band.sweep(t + 0.5, [-5, -3, -2, 0, 2, 3, 5, 7].map(p => this.hz(BAC, p, HO * 2)), 0.6, 0.045)
          band.tranh(t + 0.5, this.hz(BAC, 8, HO * 2), 0.6, 2, 'rung')
        }
        const c = k - 1.5
        if (k === 1 || k === 2) this.pluck('nguyet', BAC, HO, { b: 0, d: 2, p: k === 1 ? 0 : 3, v: 0.6, how: 'thang' }, t, q, 0.7)
        for (const s of breath) if (s[0].b >= c && s[0].b < c + 1) band.sao(this.tones(BAC, HO * 4, s, t, q, c), 0.85)
        if (k > 9 && k % 4 === 0) this.pluck('tranh', BAC, HO * 2, { b: 0, d: 3, p: r.pick([0, 3, 5]), v: 0.5, how: 'rung', sweep: -5 }, t, q, 0.8)
      },
    }
  }

  /** The drum is under water. */
  private lost(): Scene {
    const { band, r } = this
    let i = 0, say: Blow[][] = []
    return {
      tempo: () => 50 * r.range(0.97, 1.03),
      beat: (k, t, q) => {
        const p = (k - 4) % 16
        if (k % 16 === 0) band.chieng('chiengLon', t, k ? 0.42 : 0.9, 0.8409)
        if (k < 4) return
        if (p === 0) say = strokes(LOST[i++ % LOST.length], OAN)
        for (const s of say) if (s[0].b >= p && s[0].b < p + 1) band.bau(this.tones(OAN, HO * 2, s, t, q, p), 0.9)
        if (p === 14 && r.chance(0.6)) { band.sweep(t, [5, 3, 2, 0, -2].map(n => this.hz(OAN, n, HO * 2)), 0.36, 0.09); band.tranh(t, this.hz(OAN, -5, HO * 2), 0.42, 4, 'rung') }
        if (k % 16 === 10) { band.cai(t, 0.24); band.cai(t + 0.4, 0.16) }
      },
    }
  }

  /** The tide has turned: the zither says which way, in whatever key the music is in. */
  tide(rising: boolean) {
    if (!this.name || this.name === 'dinh' || this.covered(this.name)) return
    const t = Math.max(this.ctx.currentTime + 0.42, 0), m = OAN, base = HO * 2
    const run = rising ? [-5, -4, -3, -2, 0, 1, 2] : [9, 8, 7, 5, 4, 3, 2, 0]
    this.band.sweep(t, run.map(p => this.hz(m, p, base)), 0.8, 0.042)
    this.band.tranh(t, this.hz(m, rising ? 3 : -2, base), 0.85, 2.4, rising ? 'sau' : 'rung')
  }
}
