/**
 * Keeps up with the screen. A screen of 60, 120 or 180 Hz asks for a new picture that many times a second; when this
 * machine cannot follow, the world is drawn a little more coarsely (the interface never is) until it can, and more
 * finely again when there is time to spare. If even the coarsest picture worth showing does not get there, the rate
 * it does reach is taken for the goal, and the picture gets its fineness back as far as that allows.
 */
import { clamp } from '../core/math.ts'
import type { Quality } from '../view/view.ts'

export const STEPS: Quality[] = [
  { scale: 1, shadowEvery: 1, fx: 1 },
  { scale: 0.88, shadowEvery: 1, fx: 0.85 },
  { scale: 0.77, shadowEvery: 2, fx: 0.75 },
  { scale: 0.67, shadowEvery: 2, fx: 0.6 },
  { scale: 0.58, shadowEvery: 3, fx: 0.45 },
  { scale: 0.5, shadowEvery: 3, fx: 0.3 },
]
/** the coarsest that is worth a rate above sixty; below it only for a game that would stutter otherwise */
const FINE = 3
/** pictures looked at before anything is decided */
const LOOK = 48

export class Pace {
  /** time between two pictures of this screen, ms */
  period = 1000 / 60
  level: number
  /** pictures a second over the last look */
  fps = 0
  private gaps: number[] = []
  private slow = 0
  private easy = 0
  /** the full rate was out of reach: not hoped for again before this time */
  private content = 0
  private patience = 30
  /** steps up that did not hold: not tried again before this time */
  private barred: number[] = STEPS.map(() => 0)
  private wait: number[] = STEPS.map(() => 20)
  private clock = 0
  private rose = -99
  private set: (q: Quality) => void

  constructor(set: (q: Quality) => void, start: number) { this.set = set; this.level = start }

  /** `ms` since the last picture. `free`: the level may be changed */
  tick(ms: number, free: boolean) {
    this.clock += ms / 1000
    // a page that was away, or a single hiccup, says nothing about the pace
    if (ms > 120) { this.gaps.length = 0; return }
    if (this.gaps.push(ms) < LOOK && this.gaps.reduce((a, b) => a + b, 0) < 900) return
    const g = this.gaps.slice().sort((a, b) => a - b), mean = g.reduce((a, b) => a + b, 0) / g.length, mid = g[g.length >> 1]
    this.gaps.length = 0
    this.fps = 1000 / mean
    // screens that change their own rate wake up after a while
    if (mid < this.period * 0.9 && this.clock > this.content) this.period = clamp(mid, 1000 / 240, 1000 / 24)
    if (!free) { this.slow = this.easy = 0; return }
    const late = g.filter(v => v > this.period * 1.5).length / g.length

    if (late > 0.25) {
      this.easy = 0
      if (++this.slow < 2) return
      this.slow = 0
      const last = mean > 20 ? STEPS.length - 1 : FINE
      if (this.level >= last) {
        // the screen, or something other than drawing, sets this pace. A rate held evenly looks better than one missed now and then
        if (mid > this.period * 1.4) { this.period = mid; this.content = this.clock + this.patience; this.patience = Math.min(600, this.patience * 3); this.barred.fill(0) }
        return
      }
      if (this.clock - this.rose < 6) { this.barred[this.level] = this.clock + this.wait[this.level]; this.wait[this.level] *= 2 }
      this.go(this.level + 1)
    } else {
      this.slow = 0
      if (late > 0.04) { this.easy = 0; return }
      this.easy += (mean * g.length) / 1000
      if (this.easy > 4 && this.level > 0 && this.clock > this.barred[this.level - 1]) { this.easy = 0; this.rose = this.clock; this.go(this.level - 1) }
    }
  }
  private go(level: number) { if (level !== this.level) { this.level = level; this.set(STEPS[level]) } }
  /** The player has chosen. */
  hold(level: number) { this.level = level; this.set(STEPS[level]) }
}

/** The pace of the screen itself, measured while nothing is being drawn. */
export function screenPeriod(frames = 14) {
  return new Promise<number>(done => {
    const at: number[] = [], next = (t: number) => {
      at.push(t)
      if (at.length <= frames) { requestAnimationFrame(next); return }
      const d = at.slice(1).map((v, i) => v - at[i]).sort((a, b) => a - b)
      done(clamp(d[d.length >> 1], 1000 / 240, 1000 / 24))
    }
    requestAnimationFrame(next)
    setTimeout(() => done(1000 / 60), 900)
  })
}
