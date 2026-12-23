/**
 * Headless playtest: a bot plays whole games and the table shows how close each night was.
 *   node tools/play.ts [games] [skill 0..1] [-v]
 */
import { STEP, Sim } from '../src/sim/sim.ts'
import { Bot } from '../src/sim/bot.ts'

const games = +(process.argv[2] ?? 4), skill = +(process.argv[3] ?? 0.75), verbose = process.argv.includes('-v')
/** leave one part of the defence out to see how much it carries: --no hero,spells,towers,stakes */
const no = (process.argv[process.argv.indexOf('--no') + 1] ?? '').split(',')
const without = (k: string) => process.argv.includes('--no') && no.includes(k)
const t0 = performance.now()
let steps = 0, won = 0
const sum: Record<number, { n: number; low: number; lost: number; most: number; time: number; down: number; ruin: number }> = {}
for (let g = 0; g < games; g++) {
  const sim = new Sim(11 + g), bot = new Bot(sim, skill), rows: string[] = []
  let low = 1, prev = sim.s.phase, killed = 0, foes = 0, downs = 0, mark = 0, imp = 0, strand = 0
  const rings = [0, 0, 0, 0, 0, 0, 0]
  while (sim.s.phase !== 'thua' && sim.s.phase !== 'thang' && sim.s.time < 3600) {
    bot.update(STEP)
    if (sim.s.phase === 'dem' && !sim.s.finale) {
      if (without('hero')) sim.s.hero.sinceShot = 0
      if (without('spells')) sim.s.linh = 0
      if (without('towers')) for (const b of sim.s.buildings) if (b.kind === 'choiNo' || b.kind === 'thanCo' || b.kind === 'chieng') b.sinceShot = 0
      if (without('stakes')) for (const b of sim.s.buildings) if (b.kind === 'baiCoc') b.age = 0
    }
    sim.step(STEP); steps++
    for (const e of sim.drain()) {
      if (e.t === 'tuongNga') downs++
      else if (e.t === 'macCan') strand++
      else if (e.t === 'chet') rings[sim.board.tileAt(e.x, e.z)?.ring ?? 6]++
    }
    const s = sim.s
    low = Math.min(low, s.drumHp / s.drumMax); foes = Math.max(foes, s.enemies.length)
    if (s.phase !== prev) {
      if (s.phase === 'hoangHon') {
        const by: Record<string, number> = {}
        for (const b of s.buildings) by[b.kind + b.level] = (by[b.kind + b.level] ?? 0) + 1
        rows.push(`  day ${s.night}: ${Object.entries(by).map(([k, n]) => k + '×' + n).join(' ')} | left tre ${s.stock.tre} da ${s.stock.da} dong ${s.stock.dong} lua ${s.stock.lua} | dân ${s.villagers.length}`)
      }
      if (s.phase === 'dem') { mark = s.time; low = 1; killed = s.killed; foes = 0; downs = 0; imp = sim.impaled; strand = 0; rings.fill(0) }
      if (prev === 'dem') {
        const ruin = s.buildings.filter(b => b.ruined).length
        rows.push(`  night ${s.night}: ${(s.time - mark).toFixed(0)} s, drum low ${(low * 100).toFixed(0)}%, killed ${s.killed - killed} (by ring 0..5, sea: ${rings.join(' ')}), most ${foes}, down ${downs}, ruins ${ruin}/${s.buildings.length}, stranded ${strand}, impaled ${sim.impaled - imp} -> ${s.phase}`)
        const q = (sum[s.night] ??= { n: 0, low: 0, lost: 0, most: 0, time: 0, down: 0, ruin: 0 })
        q.n++; q.low += low; q.lost += s.phase === 'thua' ? 1 : 0; q.most += foes; q.time += s.time - mark; q.down += downs; q.ruin += ruin
      }
      prev = s.phase
    }
  }
  if (sim.s.phase === 'thang') won++
  if (verbose) console.log(`game ${g} seed ${11 + g}: ${sim.s.phase} at night ${sim.s.night}, ${(sim.s.time / 60).toFixed(1)} min\n` + rows.join('\n'))
}
for (const [n, q] of Object.entries(sum)) console.log(`night ${n}: drum low avg ${(q.low / q.n * 100).toFixed(0)}%, lost ${q.lost}/${q.n}, most foes ${(q.most / q.n).toFixed(0)}, ${(q.time / q.n).toFixed(0)} s, hero down ${(q.down / q.n).toFixed(1)}, ruins ${(q.ruin / q.n).toFixed(1)}`)
console.log(`skill ${skill}: won ${won}/${games}; ${((performance.now() - t0) / steps * 1000).toFixed(1)} µs per step`)
