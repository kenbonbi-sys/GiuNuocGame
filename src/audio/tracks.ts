/**
 * The recorded music, and the reading of Nam quốc sơn hà. One piece for each part of the game, going round on its loop
 * points; the night's piece opens up as the fight closes in. Only what is playing and what comes next stays in memory.
 */
import { clamp } from '../core/math.ts'
import type { Desk } from './desk.ts'
import type { SceneName } from './score.ts'
import loops from './rec/loops.json'

const URL_OF = Object.fromEntries(Object.entries(import.meta.glob<string>('./rec/*.mp3', { query: '?url', import: 'default', eager: true })).map(([k, v]) => [k.slice(6, -4), v]))
export type Piece = keyof typeof loops
/** which piece belongs to which part of the game; dusk and dawn are only a stroke of the gong and a breath */
const PIECE: Partial<Record<SceneName | 'tho', Piece>> = { mo: 'mo', tho: 'tho', ngay: 'ngay', dem: 'dem', hoTinh: 'trum', mocTinh: 'trum', nguTinh: 'trum', dinh: 'dinh', thang: 'thang', thua: 'thua' }
/** loudness beside the effects, and seconds to come in */
const LEVEL: Record<Piece, [number, number]> = { mo: [1.1, 0.8], tho: [1.05, 0.05], ngay: [0.95, 1.6], dem: [1.25, 1.2], trum: [1.3, 0.6], dinh: [1.2, 0.1], thang: [1.1, 0.8], thua: [1, 0.8] }
const NEXT: Partial<Record<Piece, Piece[]>> = { mo: ['tho', 'ngay'], tho: ['ngay'], ngay: ['dem'], dem: ['trum'], trum: ['dem'], dinh: ['thang'] }

interface On { name: Piece; src: AudioBufferSourceNode; g: GainNode; f: BiquadFilterNode; open: number }

export class Tracks {
  private desk: Desk
  private ctx: BaseAudioContext
  private have = new Map<string, AudioBuffer>()
  private asked = new Set<string>()
  /** how often a recording would not come */
  private failed = new Map<string, number>()
  /** the film may have had to start without its sound: the second it has reached, so that the sound joins it there */
  cue = 0
  private on: On | null = null
  /** audio time at which the reading began, or -1 */
  private since = -1
  private voice: AudioBufferSourceNode | null = null
  /** nothing could be decoded here: the written score plays instead */
  broken = false

  constructor(desk: Desk) { this.desk = desk; this.ctx = desk.ctx; for (const n of AHEAD) this.ask(n) }

  covers(scene: SceneName) { return !this.broken && !!PIECE[scene] }

  private ask(name: string) {
    if (this.have.has(name) || this.asked.has(name) || !URL_OF[name]) return
    if ((this.failed.get(name) ?? 0) > 2) return
    this.asked.add(name)
    // decoding empties the buffer it is given, so what is kept for later goes in as a copy
    void fetched(name).then(b => this.ctx.decodeAudioData(b.slice(0))).then(b => { this.have.set(name, b); this.asked.delete(name) }).catch(() => {
      raw.delete(name); this.failed.set(name, (this.failed.get(name) ?? 0) + 1)
      this.broken = this.have.size === 0 && (this.failed.get(name) ?? 0) > 2
      setTimeout(() => this.asked.delete(name), 1500)
    })
  }
  /** The music of the poem does not begin before the voice is there too. */
  private ready(name: Piece) { return this.have.has(name) && (name !== 'tho' || this.have.has('voice') || (this.failed.get('voice') ?? 0) > 2) }
  /** the poem is on its way and worth waiting for */
  get coming() { return !this.broken && this.since < 0 && (this.failed.get('tho') ?? 0) <= 2 }

  update(want: SceneName | 'tho' | '', heat: number, left: number) {
    const name = (want && PIECE[want]) || null, t = this.ctx.currentTime
    if (name !== (this.on?.name ?? null)) {
      if (this.on) this.stop(t, name ? 1.8 : 0.9)
      if (name && this.ready(name)) this.start(name, t)
    }
    const poem = want === 'mo' || want === 'tho'
    if (name) { this.ask(name); for (const n of NEXT[name] ?? []) this.ask(n); if (poem) this.ask('voice') }
    // let go of what will not be heard again soon
    const keep = new Set<string>([name ?? '', this.on?.name ?? '', ...(name ? NEXT[name] ?? [] : []), ...(poem ? ['voice', 'tho'] : [])])
    if (this.have.size > 3 && name) for (const n of this.have.keys()) if (!keep.has(n)) this.have.delete(n)

    const q = this.on
    if (!q) return
    // far-off foes: the drums are heard through the dark. Close by: everything
    const open = q.name === 'dem' ? clamp(0.45 + heat * 1.6) : q.name === 'ngay' && left < 10.3 ? 0.35 : 1
    if (Math.abs(open - q.open) > 0.02) {
      q.open = open
      q.g.gain.setTargetAtTime(LEVEL[q.name][0] * (q.name === 'dem' ? 0.55 + 0.45 * open : open), t, 0.5)
      if (q.name === 'dem') q.f.frequency.setTargetAtTime(1500 * 13 ** open, t, 0.5)
    }
  }

  private start(name: Piece, t: number) {
    const { ctx } = this, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), [level, rise] = LEVEL[name], at = loops[name]
    src.buffer = this.have.get(name)!
    if (at) { src.loop = true; src.loopStart = at[0]; src.loopEnd = at[1] }
    f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.3
    g.gain.value = 0
    src.connect(f); f.connect(g); g.connect(this.desk.music)
    const q: On = (this.on = { name, src, f, g, open: 1 })
    let skip = 0
    if (name === 'tho') {
      // the reading and its music are one thing
      t += 0.12
      skip = this.cue > 0 ? this.cue + 0.12 : 0
      this.since = t - skip
      const v = this.have.get('voice')
      if (v) { this.voice = ctx.createBufferSource(); this.voice.buffer = v; this.voice.connect(this.desk.voice); this.voice.start(t, Math.min(skip, v.duration)) }
    }
    g.gain.setTargetAtTime(level, t, rise / 3)
    src.start(t, Math.min(skip, src.buffer.duration))
    src.onended = () => { if (this.on !== q) { src.disconnect(); f.disconnect(); g.disconnect() } }
  }
  private stop(t: number, sec: number) {
    const q = this.on!
    this.on = null
    q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(0, t, sec / 3); q.src.stop(t + sec * 1.6)
    if (q.name === 'tho') { this.since = -1; this.voice?.stop(); this.voice?.disconnect(); this.voice = null }
  }
  /** seconds into the reading, or -1 while it has not begun */
  poem() { return this.since < 0 ? -1 : Math.max(0, this.ctx.currentTime - this.since) }
}

/** what is wanted first. It is fetched while the title is still silent, before any sound is allowed, and kept: the poem is read again for every new game */
const AHEAD = ['voice', 'tho', 'mo']
const raw = new Map<string, Promise<ArrayBuffer>>()
function fetched(name: string) {
  const had = raw.get(name)
  if (had) return had
  const p = bytes(URL_OF[name])
  if (AHEAD.includes(name)) raw.set(name, p)
  return p
}
export function fetchAhead() { for (const n of AHEAD) fetched(n).catch(() => raw.delete(n)) }

/** In the one-file game the recordings are written into the page itself, and a page on disk may not fetch. */
async function bytes(url: string) {
  if (!url.startsWith('data:')) { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.arrayBuffer() }
  const s = atob(url.slice(url.indexOf(',') + 1)), b = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
  return b.buffer
}
