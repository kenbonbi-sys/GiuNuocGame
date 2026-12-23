/**
 * The sound of the game. Nothing here touches the audio system before the player's first gesture, and nothing
 * here can hurt the game: on a machine that will not play, every call quietly does nothing.
 */
import type { GameState, SimEvent } from '../core/types.ts'
import type { Screen } from '../ui/host.ts'
import type { SoundApi } from './types.ts'
import { Bank } from './bank.ts'
import { Engine } from './engine.ts'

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

  unlock() {
    if (!this.asked) {
      this.asked = true
      // on touch screens a finger counts as a gesture only when it leaves the glass
      for (const n of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, () => this.wake(), { capture: true, passive: true })
      document.addEventListener('visibilitychange', () => this.show())
      addEventListener('pageshow', () => this.show())
    }
    this.wake()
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

const TAP = { bam: 'goBam', chon: 'goChon', mo: 'goMo', dong: 'goDong', loi: 'goLoi' } as const

/** Audio calls may throw at once or refuse later through a promise. Either way the game should not notice. */
function quiet(f: () => Promise<void> | void) { try { Promise.resolve(f()).catch(() => {}) } catch { /* nothing to do */ } }
