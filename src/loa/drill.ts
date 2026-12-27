/**
 * Keeps the rules within their share of the time, however many are on the field and however slow the machine is. First
 * the far ones are looked at less often, then no more come ashore than it can lead; the rest wait in the boats. The
 * picture has a keeper of its own, game/pace.ts.
 */
import { HOST } from './core/data.ts'
import type { World } from './core/types.ts'
import type { Ranks } from './sim/army.ts'

/** Milliseconds a step of the rules may take, of the thirty-three there are; under this there is room for more. */
const DEAR = 5.5, CHEAP = 2.2
/** how closely the many are looked at, from the best to the least: units round the chieftain, and one in 2^n steps beyond; 0 leaves it to their number */
const LOOK: [number, number][] = [[52, 0], [44, 2], [36, 3], [30, 4], [18, 4]]
/** never fewer than this at once, or the invasion would not get done; steps between two decisions */
const LEAST = 700, WAIT = 20

export class Drill {
  /** a step of late, ms */
  cost = 0
  level = 0
  private room = HOST
  private n = 0
  private w: World | null = null

  /** `ms`: what `steps` steps took together */
  tick(w: World, ms: number, steps: number) {
    if (!steps) return
    if (this.w !== w) { this.w = w; this.hand(w) }
    // one long step is a hiccup of the browser and no measure of the crowd
    const one = Math.min(ms / steps, this.cost * 3 + 2)
    this.cost += (one - this.cost) * Math.min(1, steps * 0.08)
    if ((this.n += steps) < WAIT) return
    this.n = 0
    const foes = w.s.foes.n, was = this.level, had = this.room
    if (this.cost > DEAR) {
      if (this.level < LOOK.length - 1) this.level++
      // what is there stays; only the next ones wait
      else this.room = Math.max(LEAST, Math.min(this.room, foes) * 0.94)
    } else if (this.cost < CHEAP) {
      if (this.room < HOST) this.room = Math.min(HOST, Math.max(this.room, foes) * 1.12)
      else if (this.level) this.level--
    }
    if (this.level !== was || this.room !== had) this.hand(w)
  }
  private hand(w: World) {
    const [sight, turns] = LOOK[this.level], a = w.army as Partial<Ranks> // on a friend's machine nobody thinks
    a.ease?.(sight, turns)
    w.army.most = Math.round(this.room)
  }
}
