/**
 * The larder of recordings. Nothing is loaded: every sound is cooked from its recipe, a few milliseconds per
 * frame, starting with what is heard first. A sound asked for before its turn is skipped and moved to the front.
 */
import { INSTRUMENTS, type Recipe, type Take } from './instruments.ts'
import { EFFECTS } from './effects.ts'
import { NATURE } from './nature.ts'

const ALL: Record<string, Recipe> = { ...INSTRUMENTS, ...EFFECTS, ...NATURE }
/** the title, the interface and the first day come first; the rest follows in the order of the recipe books */
const FIRST = ['vang', 'hoi', 'goBam', 'goChon', 'goMo', 'goDong', 'bau0', 'bau1', 'bau2', 'bau3', 'bau4', 'chiengLon', 'congLon', 'nuocVo']
export const NAMES = [...new Set([...FIRST, ...Object.keys(ALL)])]

export class Bank {
  private takes = new Map<string, Take>()
  private bufs = new Map<string, AudioBuffer>()
  private todo = NAMES.slice()
  private pot: { name: string; run: Generator<void, Take> } | null = null

  get done() { return !this.todo.length && !this.pot }

  /** Spend about `ms` milliseconds cooking. */
  work(ms: number) {
    const end = performance.now() + ms
    while (!this.done) {
      if (!this.pot) {
        const name = this.todo.shift()!, r = ALL[name]()
        if ('next' in r) this.pot = { name, run: r }
        else this.takes.set(name, r)
      } else {
        const q = this.pot.run.next()
        if (q.done) { this.takes.set(this.pot.name, q.value); this.pot = null }
      }
      if (performance.now() >= end) return
    }
  }

  /** The raw recording, cooked on the spot if need be. For the lab. */
  take(name: string): Take {
    let t = this.takes.get(name)
    if (!t) {
      const r = ALL[name]()
      if ('next' in r) { let q = r.next(); while (!q.done) q = r.next(); t = q.value } else t = r
      this.takes.set(name, t)
      this.todo = this.todo.filter(n => n !== name)
    }
    return t
  }
  /** The raw recording if it is ready. */
  peek(name: string) { return this.takes.get(name) ?? null }

  /** The recording as a buffer for playing, or null while it is not ready. */
  get(ctx: BaseAudioContext, name: string): AudioBuffer | null {
    const b = this.bufs.get(name)
    if (b) return b
    const t = this.takes.get(name)
    if (!t) {
      const i = this.todo.indexOf(name)
      if (i > 0) { this.todo.splice(i, 1); this.todo.unshift(name) }
      return null
    }
    const buf = ctx.createBuffer(t.ch.length, t.ch[0].length, t.sr)
    t.ch.forEach((c, i) => buf.getChannelData(i).set(c))
    this.bufs.set(name, buf)
    this.takes.delete(name)
    return buf
  }
}
