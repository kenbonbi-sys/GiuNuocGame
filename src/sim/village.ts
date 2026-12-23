/** Ready-made villages: a game that begins on the morning of a later day, for the title scene, the opening film and the tools. */
import type { Res } from '../core/types.ts'
import { Bot } from './bot.ts'
import { NIGHTS } from './nights.ts'
import { Sim } from './sim.ts'

/** What a fair player has put into the village by the morning of day 2, 3, 4, 5 (measured with tools/play.ts). */
const SPENT: Record<Res, number>[] = [
  { tre: 78, da: 0, dong: 0, lua: 6 },
  { tre: 151, da: 16, dong: 16, lua: 19 },
  { tre: 275, da: 54, dong: 62, lua: 24 },
  { tre: 353, da: 100, dong: 114, lua: 25 },
]
/** and what is left in the store on the morning of day 1 to 5 */
const PURSE: Record<Res, number>[] = [
  { tre: 14, da: 4, dong: 0, lua: 6 },
  { tre: 19, da: 30, dong: 22, lua: 24 },
  { tre: 31, da: 50, dong: 28, lua: 33 },
  { tre: 14, da: 36, dong: 42, lua: 48 },
  { tre: 22, da: 26, dong: 49, lua: 70 },
]

/** How many times the village will chip in for the same night. */
export const GIFTS = 3
/** After a lost night the whole village chips in before the next try: about a third of a day's work, more on later nights. */
export function chipIn(sim: Sim) {
  const s = sim.s, n = Math.min(s.night, NIGHTS)
  s.stock.tre += 16 + 7 * n; s.stock.da += 4 * n; s.stock.dong += 4 * n
}

/** A new game on the morning of day `n`, with the village a fair player would have by then. The clock stands still. */
export function villageAt(n: number, seed: number) {
  const sim = new Sim(seed), s = sim.s
  if (n > 1) {
    s.night = n - 1; sim.openDay()
    Bot.raise(sim, SPENT[Math.min(n, NIGHTS) - 2])
    s.night = n; sim.openDay()
    s.stock = { ...PURSE[Math.min(n, NIGHTS) - 1] }
    for (const b of s.buildings) b.age = 9
  }
  s.dayLeft = Infinity
  sim.drain()
  return sim
}
