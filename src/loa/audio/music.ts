/**
 * The music of Loa Thành. The recordings are those of Giữ Nước: slow, sparse, strings and bronze. Which one plays, how
 * wide it is opened and how fast it goes follows the day; between them the old conductor (src/audio/score.ts) still
 * beats the drums that call people to the wall, strikes the gong of the evening and wakes the flute at dawn. Where the
 * recordings will not come he plays everything himself.
 */
import { atWar, coming, danger, grown, haunted } from '../core/life.ts'
import { clamp, damp } from '../../core/math.ts'
import type { EnemyKind, GameState } from '../../core/types.ts'
import type { Desk } from '../../audio/desk.ts'
import { Band } from '../../audio/band.ts'
import { Score } from '../../audio/score.ts'
import loops from '../../audio/rec/loops.json'
import { heart } from '../core/data.ts'
import type { Phase, World } from '../core/types.ts'
import type { Ears } from './ears.ts'
import type { Larder } from './larder.ts'

const URL_OF = Object.fromEntries(Object.entries(import.meta.glob<string>(['../../audio/rec/*.mp3', '!**/tho.mp3', '!**/voice.mp3', '!**/dinh.mp3'], { query: '?url', import: 'default', eager: true })).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -4), v]))
type File = 'mo' | 'ngay' | 'dem' | 'trum' | 'thang' | 'thua'
export type Piece = 'mo' | 'sang' | 'giac' | 'tuong' | 'chieu' | 'dem' | 'thang' | 'thua'
/** Recording, loudness beside the effects, seconds to come in, and its speed: the night of the dead is the piece of the battle taken down by a third, slower and darker. */
const PIECE: Record<Piece, { file: File; level: number; rise: number; rate: number; next: File[] }> = {
  mo: { file: 'mo', level: 1.1, rise: 0.8, rate: 1, next: ['ngay'] }, sang: { file: 'ngay', level: 0.95, rise: 3, rate: 1, next: ['dem'] },
  giac: { file: 'dem', level: 1.2, rise: 2, rate: 1, next: ['mo'] }, tuong: { file: 'trum', level: 1.3, rise: 0.8, rate: 1, next: ['mo'] },
  chieu: { file: 'mo', level: 0.62, rise: 6, rate: 1, next: ['dem'] }, dem: { file: 'dem', level: 1.05, rise: 4, rate: 0.841, next: ['ngay'] },
  thang: { file: 'thang', level: 1.1, rise: 0.8, rate: 1, next: ['ngay'] }, thua: { file: 'thua', level: 1, rise: 0.8, rate: 1, next: ['ngay'] },
}
interface On { name: Piece; src: AudioBufferSourceNode; g: GainNode; f: BiquadFilterNode; open: number }

/** The recordings. Only what is playing and what comes next stays in memory. */
class Tracks {
  private desk: Desk
  private ctx: BaseAudioContext
  private have = new Map<File, AudioBuffer>()
  private asked = new Set<File>()
  /** how often a recording would not come */
  private failed = new Map<File, number>()
  private on: On | null = null
  /** no recording has ever come: the band has to play */
  broken = false

  constructor(desk: Desk) { this.desk = desk; this.ctx = desk.ctx }
  get playing() { return this.on?.name ?? '' }

  private ask(file: File) {
    if (this.have.has(file) || this.asked.has(file) || !URL_OF[file] || (this.failed.get(file) ?? 0) > 2) return
    this.asked.add(file)
    // decoding empties the buffer it is given, so what is kept for later goes in as a copy
    void fetched(file).then(b => this.ctx.decodeAudioData(b.slice(0))).then(b => { this.have.set(file, b); this.asked.delete(file); this.broken = false }).catch(() => {
      raw.delete(file); this.failed.set(file, (this.failed.get(file) ?? 0) + 1)
      this.broken = this.have.size === 0 && (this.failed.get(file) ?? 0) > 2
      setTimeout(() => this.asked.delete(file), 1500)
    })
  }

  /** `open` 0..1: how much of the piece is let through */
  update(want: Piece | '', open: number) {
    const t = this.ctx.currentTime, p = want ? PIECE[want] : null
    if (want !== this.playing) {
      if (this.on) this.stop(t, want ? 2.2 : 3)
      if (p && want && this.have.has(p.file)) this.start(want, t)
    }
    if (p) { this.ask(p.file); if (this.have.has(p.file)) for (const n of p.next) this.ask(n) }
    if (p && this.have.size > 2) for (const f of this.have.keys()) if (f !== p.file && !p.next.includes(f)) this.have.delete(f)
    const q = this.on
    if (!q || Math.abs(open - q.open) < 0.02) return
    q.open = open
    q.g.gain.setTargetAtTime(PIECE[q.name].level * (0.45 + 0.55 * open), t, 0.6)
    q.f.frequency.setTargetAtTime(1300 * 15 ** open, t, 0.6)
  }
  private start(name: Piece, t: number) {
    const { ctx } = this, p = PIECE[name], src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), at = loops[p.file]
    src.buffer = this.have.get(p.file)!
    src.playbackRate.value = p.rate
    if (at) { src.loop = true; src.loopStart = at[0]; src.loopEnd = at[1] }
    f.type = 'lowpass'; f.frequency.value = 19500; f.Q.value = 0.3
    g.gain.value = 0
    src.connect(f); f.connect(g); g.connect(this.desk.music)
    const q: On = (this.on = { name, src, f, g, open: 1 })
    g.gain.setTargetAtTime(p.level, t, p.rise / 3)
    src.start(t)
    src.onended = () => { if (this.on !== q) { src.disconnect(); f.disconnect(); g.disconnect() } }
  }
  private stop(t: number, sec: number) {
    const q = this.on!
    this.on = null
    q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(0, t, sec / 3); q.src.stop(t + sec * 1.6)
  }
}

/** The title's piece is fetched while the page is still silent, before any sound is allowed. */
const raw = new Map<File, Promise<ArrayBuffer>>()
function fetched(file: File) {
  const had = raw.get(file)
  if (had) return had
  const p = bytes(URL_OF[file])
  if (file === 'mo') raw.set(file, p)
  return p
}
export function fetchAhead() { fetched('mo').catch(() => raw.delete('mo')) }
/** In the one-file game the recordings are written into the page itself, and a page on disk may not fetch. */
async function bytes(url: string) {
  if (!url.startsWith('data:')) { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.arrayBuffer() }
  const s = atob(url.slice(url.indexOf(',') + 1)), b = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
  return b.buffer
}

const OLD_PHASE: Record<Phase, GameState['phase']> = { sang: 'ngay', giac: 'dem', chieu: 'hoangHon', dem: 'dem', rangDong: 'rangDong', thua: 'thua', thang: 'thang' }

export class Music {
  readonly tracks: Tracks | null
  readonly score: Score
  private band: Band
  private ears: Ears
  /** 0..1: how hard the fight is pressing */
  heat = 0
  /** what the conductor is shown: the few things he looks at, in the words of the old game */
  private old = { phase: 'ngay', night: 1, dayLeft: Infinity, drumHp: 1, drumMax: 1, water: 0.4, finale: null, buildings: [] as object[], enemies: [] as { kind: EnemyKind; x: number; z: number }[] }
  private pool: { kind: EnemyKind; x: number; z: number }[] = Array.from({ length: 25 }, (_, i) => ({ kind: i ? 'tom' : 'mocTinh', x: 0, z: 0 }))
  private quiet = 0

  constructor(desk: Desk, larder: Larder, ears: Ears, recorded: boolean, seed?: number) {
    this.ears = ears
    this.band = new Band(desk, larder.bank)
    this.score = new Score(desk.ctx, this.band, seed)
    const t = (this.tracks = recorded ? new Tracks(desk) : null)
    if (t) this.score.covered = n => !t.broken && n !== 'hoangHon' && n !== 'rangDong'
  }
  get voices() { return this.band.voices }

  update(dt: number, w: World, title: boolean, end: '' | 'thang' | 'thua') {
    const { s } = w, { ears, old } = this, foes = s.foes.n, fire = s.works.find(b => b.kind === 'loi')
    const fight = !title && danger(s)
    // in a living world the tune goes by what happens and not by the hour alone
    const hour: Phase = !s.life || s.phase === 'thua' ? s.phase : atWar(s) ? 'giac' : haunted(s) ? 'dem' : s.phase === 'sang' ? 'sang' : 'chieu'
    const goal = fight ? clamp(0.62 * (1 - Math.exp(-ears.press * 0.9)) + 0.5 * (fire && !fire.ruined ? 1 - fire.hp / fire.maxHp : 0) + 0.12 * Math.min(1, foes / 300) + 0.18 * (1 - ears.calm) + (s.chiefs.length ? 0.15 : 0)) : 0
    this.heat = damp(this.heat, goal, goal > this.heat ? 0.8 : 0.14, dt)

    // the conductor of the old game keeps the hours
    old.phase = end || OLD_PHASE[hour]; old.night = Math.min(5, 1 + grown(s) / 2); old.dayLeft = hour === 'sang' ? coming(s) : Infinity
    old.drumHp = fire ? Math.max(0, fire.hp) : 1; old.drumMax = fire ? fire.maxHp : 1
    const houses = Math.min(14, s.works.length), many = fight ? Math.min(24, Math.ceil(foes / 6)) : 0
    while (old.buildings.length < houses) old.buildings.push(old)
    old.buildings.length = houses
    old.enemies.length = 0
    if (fight && s.chiefs.length) old.enemies.push(this.pool[0])
    for (let i = 1; i <= many; i++) { const e = this.pool[i]; e.x = 12 + 30 * ears.calm; old.enemies.push(e) }
    this.score.update(dt, old as unknown as GameState, title)
    if (!this.tracks) return

    // after the gong of the evening a few breaths of nothing; a night in which nobody gets up has no music at all
    let want: Piece | '' = '', open = 1
    if (title) want = 'mo'
    else if (end) want = end
    else switch (hour) {
      case 'sang':
        want = 'sang'
        // a man alone by a heap of branches: the tune is thin and far. It fills as the houses do, and makes way for the drums
        open = coming(s) < 10.3 ? 0.12 : 0.42 + 0.58 * clamp(s.works.length / 16 + (heart(s) - 1) * 0.12)
        break
      case 'giac': want = s.chiefs.length ? 'tuong' : 'giac'; open = s.chiefs.length ? 1 : clamp(0.4 + this.heat * 1.5); break
      case 'chieu': want = s.t > 6 ? 'chieu' : ''; break
      case 'dem': this.quiet = foes ? 0 : this.quiet + dt; want = this.quiet > (s.t < 14 ? 0 : 6) ? '' : 'dem'; open = clamp(0.3 + this.heat * 1.4); break
      case 'thang': want = 'thang'; break
      case 'thua': want = 'thua'; break
    }
    this.tracks.update(want, open)
  }
  /** for the lab */
  get state() { return { piece: this.tracks?.playing ?? '', scene: this.score.playing, heat: this.heat } }
}
