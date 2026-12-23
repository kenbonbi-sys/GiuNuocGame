/**
 * Headless playtest with weaker, more human players than the bot in play.ts, from the first day or from a ready-made village.
 *   node tools/people.ts [games] [first night 1..5] [style,style...]
 */
import { STEP, Sim } from '../src/sim/sim.ts'
import { Bot } from '../src/sim/bot.ts'
import { GIFTS, chipIn, villageAt } from '../src/sim/village.ts'

interface Style {
  /** share of the day spent doing something useful */
  work: number
  /** share of the night spent moving to the right place; the rest standing still */
  legs: number
  /** share of the chances to cast that are taken */
  magic: number
  skill: number
  /** strikes the drum as soon as this many buildings stand */
  rush?: number
  /** first day: only the tower and the stakes of the lesson */
  lesson?: boolean
}
const STYLES: Record<string, Style> = {
  gioi:     { work: 1, legs: 1, magic: 1, skill: 0.75 },
  thuong:   { work: 0.6, legs: 0.7, magic: 0.5, skill: 0.5 },
  moi:      { work: 0.4, legs: 0.45, magic: 0.25, skill: 0.3 },
  dungYen:  { work: 0.4, legs: 0, magic: 0, skill: 0.3 },
  voiVang:  { work: 0.6, legs: 0.5, magic: 0.3, skill: 0.4, rush: 2 },
  baiHoc:   { work: 0.4, legs: 0.45, magic: 0.25, skill: 0.3, lesson: true },
  baiHocDung: { work: 0.4, legs: 0, magic: 0, skill: 0.3, lesson: true },
}
const games = +(process.argv[2] ?? 10), first = +(process.argv[3] ?? 1), pick = (process.argv[4] ?? Object.keys(STYLES).join(',')).split(',')
for (const name of pick) {
  const st = STYLES[name], sum: Record<number, { n: number; low: number; lost: number; ruin: number; tries: number; most: number }> = {}
  let won = 0
  for (let g = 0; g < games; g++) {
    const sim = first > 1 ? villageAt(first, 31 + g) : new Sim(31 + g), bot = new Bot(sim, st.skill)
    const phase = () => sim.s.phase as string
    if (sim.s.dayLeft === Infinity) sim.s.dayLeft = sim.s.dayLength
    if (st.lesson && first === 1) {
      for (const k of ['choiNo', 'baiCoc'] as const) sim.place(bot.site(k), k, 1)
      const c = sim.s.buildings[1]
      sim.s.hero.x = c.x; sim.s.hero.z = c.z
      sim.strike()
    }
    const cast = sim.cast.bind(sim)
    sim.cast = (k, x, z) => { if (sim.rng.chance(st.magic)) return cast(k, x, z); sim.s.spells[k].cd = Math.max(sim.s.spells[k].cd, 2); return false }
    // like the page: a lost night starts again from its morning, with a little more in the store each time
    let low = 1, prev = phase(), morning = sim.save(), tries = 1
    for (let i = 0; i < 60 * 5400 && phase() !== 'thang'; i++) {
      const s = sim.s, part = s.time % 6 / 6
      if (s.phase === 'ngay' && st.rush && s.buildings.length >= st.rush + (s.night - 1) * 3) sim.strike()
      bot.update(STEP)
      if (s.phase === 'ngay' ? part > st.work : s.phase === 'dem' && !s.finale && part >= st.legs) { sim.input.mx = sim.input.mz = 0; sim.input.hasAim = false }
      sim.step(STEP); sim.drain()
      low = Math.min(low, s.drumHp / s.drumMax)
      const now = phase()
      if (now === prev) continue
      if (now === 'dem') low = 1
      if (prev === 'dem') {
        const q = (sum[s.night] ??= { n: 0, low: 0, lost: 0, ruin: 0, tries: 0, most: 0 })
        if (tries === 1) { q.n++; q.low += low; q.ruin += s.buildings.filter(b => b.ruined).length; if (now === 'thua') q.lost++ }
        if (now !== 'thua') { q.tries += tries; q.most = Math.max(q.most, tries) }
      }
      if (now === 'thua') {
        if (tries > 6) break
        sim.load(morning)
        if (tries <= GIFTS) chipIn(sim)
        morning = sim.save(); tries++
      } else if (now === 'ngay') { morning = sim.save(); tries = 1 }
      prev = phase()
    }
    if (phase() === 'thang') won++
  }
  console.log(`${name.padEnd(8)} from ${first}: finished ${won}/${games}  ` + Object.entries(sum).map(([n, q]) => `n${n} low ${(q.low / q.n * 100).toFixed(0)}% lost ${q.lost}/${q.n} tries ${(q.tries / q.n).toFixed(1)} (${q.most})`).join(' | '))
}
