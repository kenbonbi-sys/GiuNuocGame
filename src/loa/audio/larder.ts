/**
 * The larder of recordings for Loa Thành: the way of src/audio/bank.ts with another recipe book. `hire` gives the
 * cooking to a thread beside the game; where a page may not have one it is done here, a few milliseconds per frame.
 */
import type { Bank } from '../../audio/bank.ts'
import type { Take } from '../../audio/instruments.ts'
import { ALL, NAMES } from './recipes.ts'

/** seconds without a word from the thread before it is let go */
const PATIENCE = 8000

export class Larder {
  private takes = new Map<string, Take>()
  private bufs = new Map<string, AudioBuffer>()
  private todo = NAMES.slice()
  private pot: { name: string; run: Generator<void, Take> } | null = null
  private cook: Worker | null = null
  /** told of every recording that is finished, instead of keeping it */
  ready: ((name: string, t: Take) => void) | null = null

  hire(make: () => Worker) {
    if (this.cook || this.done) return
    try {
      const w = (this.cook = make()), sack = () => { if (this.cook === w && !this.done) { this.cook = null; w.terminate() } }
      let bell = setTimeout(sack, PATIENCE)
      w.onerror = e => { e.preventDefault(); clearTimeout(bell); sack() }
      w.onmessage = (e: MessageEvent<{ name: string } & Take>) => {
        clearTimeout(bell)
        const { name, ch, sr } = e.data, i = this.todo.indexOf(name)
        if (i >= 0) { this.todo.splice(i, 1); this.takes.set(name, { ch, sr }) }
        if (this.done) { w.terminate(); this.cook = null } else bell = setTimeout(sack, PATIENCE)
      }
    } catch { this.cook = null }
  }
  /** Cook this one as soon as the pot is free. */
  next(name: string) {
    const i = this.todo.indexOf(name)
    if (i > 0) { this.todo.splice(i, 1); this.todo.unshift(name) }
  }
  get done() { return !this.todo.length && !this.pot }
  get left() { return this.todo.length }

  /** Spend about `ms` milliseconds cooking. */
  work(ms: number) {
    if (this.cook) return
    const end = performance.now() + ms
    while (!this.done) {
      if (!this.pot) {
        const name = this.todo.shift()!, r = ALL[name]()
        if ('next' in r) this.pot = { name, run: r }; else this.keep(name, r)
      } else {
        const q = this.pot.run.next()
        if (q.done) { this.keep(this.pot.name, q.value); this.pot = null }
      }
      if (performance.now() >= end) return
    }
  }
  private keep(name: string, t: Take) { if (this.ready) this.ready(name, t); else this.takes.set(name, t) }

  /** The raw recording if it is ready. */
  peek(name: string) { return this.takes.get(name) ?? null }

  /** The recording as a buffer for playing, or null while it is not ready; then it is moved to the front. */
  get(ctx: BaseAudioContext, name: string): AudioBuffer | null {
    const b = this.bufs.get(name)
    if (b) return b
    const t = this.takes.get(name)
    if (!t) {
      if (this.todo.indexOf(name) > 0) { this.next(name); this.cook?.postMessage(name) }
      return null
    }
    const buf = ctx.createBuffer(t.ch.length, t.ch[0].length, t.sr)
    t.ch.forEach((c, i) => buf.getChannelData(i).set(c))
    this.bufs.set(name, buf)
    this.takes.delete(name)
    return buf
  }
  /** Makes one of the finished recordings ready to play, so that nothing has to be copied in the middle of a fight. The hall stays raw: the desk takes it as it is. */
  warm(ctx: BaseAudioContext) { for (const name of this.takes.keys()) if (name !== 'vang') { this.get(ctx, name); return } }
  /** What the players and loops of src/audio know a larder as; they only ever call `get`. */
  get bank() { return this as unknown as Bank }
}
