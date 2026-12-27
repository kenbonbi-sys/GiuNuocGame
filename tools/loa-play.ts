/**
 * Headless playtest of Loa Thành: a bot plays whole games and the table shows what each day was like.
 *   node tools/loa-play.ts [games] [skill 0..1] [days] [-v] [--seed n] [--two] [--most n] [--soldiers]      --two: a friend of the same skill plays along; more than ten days: on into the endless ones; --most: no more foes than this at once; --soldiers: he builds camps and trains
 */
import { DAYS, STEP, heart } from '../src/loa/core/data.ts'
import { RES, type HeroId } from '../src/loa/core/types.ts'
import { Sim } from '../src/loa/sim/sim.ts'
import { Bot } from '../src/loa/sim/bot.ts'

const args = process.argv.slice(2), at = args.indexOf('--seed'), first = at >= 0 ? +args.splice(at, 2)[1] : 11, mo = args.indexOf('--most'), most = mo >= 0 ? +args.splice(mo, 2)[1] : 0
const nums = args.filter(a => !a.startsWith('-')).map(Number), [games = 3, skill = 0.75, days = DAYS] = nums, verbose = args.includes('-v'), two = args.includes('--two')
/** low and night: least health of the heart in the whole day, and in its night alone */
interface Row { day: number; end: string; low: number; night: number; foes: number; most: number; killed: number; bodies: number; gathered: number; rose: number; quiet: boolean; coins: number; level: number; mates: string; works: string; stock: string; time: number; us: number; peak: number; bot: number; down: number; fell: number; weapon: string }
const sum: Record<number, { n: number; low: number; night: number; lost: number; rose: number; body: number; coins: number; level: number; heart: number; mates: number; us: number; peak: number; time: number }> = {}
const lost: number[] = []
let won = 0
const pad = (v: unknown, n: number) => String(v).padStart(n)

for (let g = 0; g < games; g++) {
  const seed = first + g, t0 = performance.now()
  let rep = {} as Sim['s']['report'], row!: Row, rows: Row[] = [], steps = 0, ms = 0, botMs = 0, mark = 0, prev = ''
  const sim = new Sim(seed), bot = new Bot(sim, skill, args.includes('--soldiers')), s = sim.s
  if (two) sim.join()
  if (most) sim.w.army.most = most
  const pal = two ? sim.w.as(1, () => new Bot(sim, skill)) : null
  const begin = () => { rep = s.report; row = { day: s.day, end: '', low: 1, night: 1, foes: 0, most: 0, killed: 0, bodies: 0, gathered: 0, rose: 0, quiet: false, coins: 0, level: 0, mates: '', works: '', stock: '', time: 0, us: 0, peak: 0, bot: 0, down: 0, fell: 0, weapon: '' }; steps = 0; ms = 0; botMs = 0; mark = s.time }
  const close = (end: string) => {
    row.end = end; row.killed = rep.killed; row.gathered = rep.gathered; row.rose = rep.rose; row.quiet = rep.quiet; row.coins = rep.coins
    row.level = s.self.level; row.weapon = s.self.weapon; row.mates = s.mates.filter(m => m.state === 'theo' || m.state === 'nga').map(m => `${m.id as HeroId}${m.level}`).join(' ')
    row.time = s.time - mark; row.us = (ms / Math.max(1, steps)) * 1000; row.bot = (botMs / Math.max(1, steps)) * 1000
    rows.push(row)
    const q = (sum[row.day] ??= { n: 0, low: 0, night: 0, lost: 0, rose: 0, body: 0, coins: 0, level: 0, heart: 0, mates: 0, us: 0, peak: 0, time: 0 })
    q.n++; q.low += row.low; q.night += row.night; q.lost += end === 'thua' ? 1 : 0; q.rose += row.rose; q.body += row.bodies; q.coins += row.coins; q.level += row.level; q.heart += heart(s)
    q.mates += row.mates ? row.mates.split(' ').length : 0; q.us += row.us; q.peak = Math.max(q.peak, row.peak); q.time += row.time
  }
  begin()
  let phase = s.phase as string
  while (phase !== 'thua' && phase !== 'thang' && s.day <= days && s.time < (days > DAYS ? 20000 : 7200)) {
    let a = performance.now()
    bot.update(STEP)
    if (pal) sim.w.as(1, () => pal.update(STEP))
    let b = performance.now()
    botMs += b - a; a = b
    sim.step(STEP)
    b = performance.now(); ms += b - a; steps++
    if (b - a > row.peak) row.peak = b - a
    for (const e of sim.drain()) {
      if (e.t === 'nga') row.down++
      else if (e.t === 'sapNha') row.fell++
      else if (e.t === 'pha' && e.phase === 'chieu') row.bodies = 0
    }
    phase = s.phase
    if (phase === 'thang' && days > DAYS) { sim.w.days.goEndless(); phase = s.phase }
    const h = s.works.find(w => w.kind === 'loi')
    if (h) { const k = h.ruined ? 0 : h.hp / h.maxHp; row.low = Math.min(row.low, k); if (phase === 'dem' || prev === 'dem') row.night = Math.min(row.night, k) }
    row.most = Math.max(row.most, s.foes.n)
    if (phase !== prev) {
      if (phase === 'giac') {
        row.foes = s.toCome
        const by: Record<string, number> = {}
        for (const w of s.works) if (!w.ruined) by[w.kind + w.level] = (by[w.kind + w.level] ?? 0) + 1
        row.works = Object.entries(by).map(([k, n]) => (n > 1 ? `${k}×${n}` : k)).join(' ')
        row.stock = RES.map(r => `${r} ${Math.floor(s.stock[r])}`).join(' ')
      }
      if (phase === 'dem') row.bodies = s.bodies.length
      if (phase === 'sang' && prev) { close('sang'); begin() }
      prev = phase
    }
  }
  if (row.day !== rows[rows.length - 1]?.day || phase === 'thua') close(phase)
  if (phase === 'thang') { won++; if (rows[rows.length - 1].end !== 'thang') rows[rows.length - 1].end = 'thang' }
  if (phase === 'thua') lost.push(s.day)
  console.log(`game ${g} seed ${seed}: ${phase === 'thua' ? `LOST on day ${s.day}` : phase === 'thang' ? 'WON' : `stopped in ${phase} of day ${s.day}`}, ${(s.time / 60).toFixed(1)} min played in ${((performance.now() - t0) / 1000).toFixed(1)} s`)
  if (verbose) for (const r of rows) {
    console.log(`  day ${pad(r.day, 2)} ${pad(r.time.toFixed(0), 4)} s | foes ${pad(r.foes, 4)} most ${pad(r.most, 4)} killed ${pad(r.killed, 4)} | heart ${pad((r.low * 100).toFixed(0), 3)}% night ${pad((r.night * 100).toFixed(0), 3)}% fell ${pad(r.fell, 3)} down ${r.down} | bodies left ${pad(r.bodies, 4)} in ${pad(r.gathered, 4)} rose ${pad(r.rose, 4)}${r.quiet ? ' quiet' : ''} | coins ${pad(r.coins, 5)} lv ${r.level} ${r.weapon} | ${r.us.toFixed(0)} µs/step, worst ${r.peak.toFixed(1)} ms, bot ${r.bot.toFixed(0)} µs${r.end === 'thua' ? ' | LOST' : ''}`)
    console.log(`        ${r.works}\n        ${r.stock}${r.mates ? ` | ${r.mates}` : ''}`)
  }
}
console.log('\nday  heart low  by night  lost   bodies  rose  coins  level  heart  generals  time   µs/step  worst ms')
for (const [d, q] of Object.entries(sum)) console.log(`${pad(d, 3)} ${pad((q.low / q.n * 100).toFixed(0) + '%', 9)} ${pad((q.night / q.n * 100).toFixed(0) + '%', 9)} ${pad(q.lost + '/' + q.n, 6)} ${pad((q.body / q.n).toFixed(0), 7)} ${pad((q.rose / q.n).toFixed(0), 5)} ${pad((q.coins / q.n).toFixed(0), 6)} ${pad((q.level / q.n).toFixed(1), 6)} ${pad((q.heart / q.n).toFixed(1), 6)} ${pad((q.mates / q.n).toFixed(1), 8)} ${pad((q.time / q.n).toFixed(0), 6)} ${pad((q.us / q.n).toFixed(0), 8)} ${pad(q.peak.toFixed(1), 8)}`)
console.log(`skill ${skill}: won ${won}/${games}${lost.length ? `, lost on day ${lost.sort((a, b) => a - b).join(', ')}` : ''}`)
