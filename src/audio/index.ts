/**
 * The sound of the game. Nothing here touches the audio system before the player's first gesture, and nothing
 * here can hurt the game: on a machine that will not play, every call quietly does nothing.
 */
import type { GameState, SimEvent } from '../core/types.ts'
import type { Screen } from '../ui/host.ts'
import type { SoundApi } from './types.ts'
import { Bank } from './bank.ts'
import { Engine } from './engine.ts'
import Cook from './cook.ts?worker&inline'
import { fetchAhead } from './tracks.ts'

/** milliseconds of cooking per frame while there is still something to cook */
const COOK = 3.5

export class Sound implements SoundApi {
  private bank = new Bank()
  private ctx: AudioContext | null = null
  private engine: Engine | null = null
  private levels: [number, number] = [0.7, 0.85]
  private scr: Screen = 'mo'
  private asked = false
  private tries = 0
  /** the last thing that went wrong, if anything did; only the lab looks at it */
  fault: unknown = null
  /** the audio clock at the last frame, and how long it has stood still */
  private clock = 0
  private still = 0

  /** Fetches and cooks what will be heard, long before anything may be. */
  prepare() { fetchAhead(); this.bank.hire(() => new Cook()) }

  /**
   * The page has just opened. Browsers keep a page silent until it is first touched, except where the visitor or the
   * browser allows it; a breath of silence played through an ordinary player tells which, and says nothing if refused.
   */
  greet() {
    this.prepare()
    try {
      const url = URL.createObjectURL(silence()), a = new Audio(url)
      setTimeout(() => URL.revokeObjectURL(url), 20000)
      a.play().then(() => { if (!this.ctx) { this.listen(); this.open(); this.resume() } }).catch(() => { /* not before a touch, then */ })
    } catch (err) { this.fault = err }
  }

  unlock() {
    this.listen()
    this.wake()
  }
  private listen() {
    if (!this.asked) {
      this.asked = true
      // on touch screens a finger counts as a gesture only when it leaves the glass
      for (const n of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, () => this.wake(), { capture: true, passive: true })
      document.addEventListener('visibilitychange', () => this.show())
      addEventListener('pageshow', () => this.show())
    }
  }

  private wake() {
    if (this.ctx?.state === 'running' && this.still < 2) return
    try {
      const gesture = (navigator as { userActivation?: { isActive: boolean } }).userActivation
      if (gesture && !gesture.isActive) return
      // a clock that says it runs but does not move is beyond help: start a new one
      if (this.ctx && (this.ctx.state === 'closed' || this.still >= 2)) this.scrap()
      if (!this.ctx) this.open()
      this.resume()
    } catch (err) { this.fault = err; this.scrap() }
  }

  private open() {
    const C = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!C || this.tries >= 4) return
    this.tries++
    const ctx = new C({ latencyHint: 'interactive' })
    this.ctx = ctx; this.still = 0
    this.engine = new Engine(ctx, this.bank, undefined, true)
    this.engine.volume(...this.levels)
    this.engine.screen(this.scr)
    // an empty sound started inside the gesture is what opens the gate on iOS
    const s = ctx.createBufferSource()
    s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
    s.connect(ctx.destination); s.start()
    ctx.onstatechange = () => { if (ctx === this.ctx && ctx.state === 'suspended' && !document.hidden) this.resume() }
  }

  private scrap() {
    const c = this.ctx
    this.ctx = null; this.engine = null; this.still = 0
    if (c) { c.onstatechange = null; quiet(() => c.close()) }
  }

  private resume() { const c = this.ctx; if (c && c.state !== 'running') quiet(() => c.resume()) }

  /** No music from a page nobody is looking at; it goes on from the same beat afterwards. */
  private show() {
    const c = this.ctx
    if (!c) return
    if (document.hidden) quiet(() => c.suspend()); else this.resume()
  }

  /** Says something to the engine if there is one. A sound that fails is only a sound that is missing. */
  private tell(f: (e: Engine) => void) { if (this.engine) try { f(this.engine) } catch (err) { this.fault = err } }
  /** The same, but only while its clock is going. */
  private run(f: (e: Engine) => void) { if (this.ctx?.state === 'running') this.tell(f) }

  /** the poem will be heard in a moment */
  get coming() { return this.ctx?.state === 'running' && !!this.engine?.tracks?.coming }
  /** the film goes on by itself and has come this far */
  cue(t: number) { if (this.engine?.tracks) this.engine.tracks.cue = t }
  /** seconds into the reading of the poem, or -1 while nothing is heard of it */
  poem() { return this.ctx?.state === 'running' ? this.engine?.tracks?.poem() ?? -1 : -1 }

  volume(music: number, sfx: number) { this.levels = [music, sfx]; this.tell(e => e.volume(music, sfx)) }
  screen(s: Screen) { this.scr = s; this.tell(e => e.screen(s)) }
  on(e: SimEvent) { this.run(q => q.on(e)) }
  ui(kind: 'bam' | 'chon' | 'mo' | 'dong' | 'loi') { this.run(q => q.ui(TAP[kind])) }

  update(dt: number, s: GameState, at: { x: number; z: number }) {
    if (!this.bank.done) try { this.bank.work(COOK) } catch (err) { this.fault = err }
    const c = this.ctx
    if (!c) return
    if (c.state === 'running' && !document.hidden) { this.still = c.currentTime === this.clock ? this.still + dt : 0; this.clock = c.currentTime }
    this.run(q => q.update(dt, s, at))
  }
}

/** a twentieth of a second of nothing, as a file */
function silence() {
  const n = 400, d = new DataView(new ArrayBuffer(44 + n)), word = (at: number, w: string) => { for (let i = 0; i < 4; i++) d.setUint8(at + i, w.charCodeAt(i)) }
  word(0, 'RIFF'); d.setUint32(4, 36 + n, true); word(8, 'WAVE'); word(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true)
  d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); word(36, 'data'); d.setUint32(40, n, true)
  for (let i = 0; i < n; i++) d.setUint8(44 + i, 128)
  return new Blob([d.buffer as ArrayBuffer], { type: 'audio/wav' })
}

const TAP = { bam: 'goBam', chon: 'goChon', mo: 'goMo', dong: 'goDong', loi: 'goLoi' } as const

/** Audio calls may throw at once or refuse later through a promise. Either way the game should not notice. */
function quiet(f: () => Promise<void> | void) { try { Promise.resolve(f()).catch(() => {}) } catch { /* nothing to do */ } }
