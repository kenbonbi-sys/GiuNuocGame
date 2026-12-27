/**
 * A bot lives in a world for hours: when do they come, how strong, what is known beforehand, what does an hour bring?
 *   node tools/loa-life.ts [hours] [skill] [--seed n] [--world lapQuoc|thaiBinh|bienAi] [--soldiers] [-v] [--json]
 */
import { STEP, heart } from '../src/loa/core/data.ts'
import { PRESETS, type Preset } from '../src/loa/core/life.ts'
import { Sim } from '../src/loa/sim/sim.ts'
import { Bot } from '../src/loa/sim/bot.ts'

const args = process.argv.slice(2), opt = (k: string, d: string) => { const i = args.indexOf('--' + k); return i >= 0 ? args.splice(i, 2)[1] : d }
const seed = +opt('seed', '1'), world = opt('world', 'lapQuoc') as Preset, nums = args.filter(a => /^[\d.]+$/.test(a)).map(Number), [hours = 1, skill = 0.75] = nums, loud = args.includes('-v')
if (!PRESETS.includes(world)) throw new Error('no such world')

const sim = new Sim(seed, undefined, world), bot = new Bot(sim, skill, args.includes('--soldiers')), s = sim.s, L = s.life!
interface R { n: number; at: number; size: string; ambush: boolean; men: number; fire: number; lead: number; hint: number; how: string; took: number; low: number }
const raids: R[] = [], fires: Record<number, { t: number; coins: number; xp: number }> = {}
let now: R | null = null, word = 0, hint = 0, coins = 0, xp = 0, rose = 0, day = 0, ms = performance.now(), low = 1, outs = 0
const gain = (h: number) => (fires[h] ??= { t: 0, coins: 0, xp: 0 })
const town = sim.w.town, was = town.gain.bind(town); town.gain = (r, n) => { if (r === 'tien' && n > 0) coins += n; was(r, n) }
const me = sim.w.crew[0].me, xpWas = me.xp.bind(me); me.xp = (n, x, z) => { xp += n; xpWas(n, x, z) }
while (s.time < hours * 3600 && s.phase !== 'thua') {
  coins = xp = 0
  bot.update(STEP); sim.step(STEP)
  const h = heart(s), g = gain(h)
  g.t += STEP; g.coins += coins; g.xp += xp
  for (const e of sim.drain()) {
    if (e.t === 'tin') { if (e.what === 'tin') hint = s.time; else word = s.time }
    if (e.t === 'xacDay') rose++
    if (e.t === 'tran') {
      if (e.what === 'den') { const r = L.raid!; now = { n: r.n, at: s.time, size: r.size, ambush: r.ambush, men: e.n, fire: h, lead: word ? s.time - word : 0, hint: hint ? s.time - hint : 0, how: '', took: 0, low: 1 }; raids.push(now); word = hint = 0; low = 1 }
      else { if (now) { now.how = e.what; now.took = s.time - now.at; now.low = low } if (e.what === 'mat') outs++; now = null }
    }
  }
  const b = s.works.find(w => w.kind === 'loi'); if (b && now) low = Math.min(low, b.ruined ? 0 : b.hp / b.maxHp)
  if (loud && Math.floor(s.time / 600) !== day) { day = Math.floor(s.time / 600); console.log(`${(s.time / 60).toFixed(0).padStart(4)} min, fire ${h}, level ${s.self.level}, ${s.works.length} works, ${s.mates.filter(m => m.state === 'theo').length} generals, ${s.troops.length} soldiers, ${Math.floor(s.stock.tien)} coins, ${s.bodies.length} bodies`) }
}
const out = { seed, world, hours: s.time / 3600, fire: heart(s), level: s.self.level, outs, over: s.phase === 'thua', rose, raids, fires, ms: performance.now() - ms }
if (args.includes('--json')) console.log(JSON.stringify(out))
else {
  console.log(`world ${seed} (${world}): ${out.hours.toFixed(1)} h, fire ${out.fire}, level ${out.level}, the fire went out ${outs} times, ${rose} rose, ${(out.ms / 1000).toFixed(0)} s`)
  for (const r of raids) console.log(`  ${(r.at / 60).toFixed(0).padStart(4)} min  ${r.size.padEnd(4)}${r.ambush ? ' ambush' : '       '} ${String(r.men).padStart(4)} men at fire ${r.fire}, told ${(r.lead / 60).toFixed(1)} min before${r.hint ? `, rumour ${(r.hint / 60).toFixed(1)}` : ''}: ${r.how} in ${r.took.toFixed(0)} s, fire down to ${(r.low * 100).toFixed(0)}%`)
  for (const h in fires) if (fires[h].t > 60) console.log(`  fire ${h}: ${(fires[h].t / 60).toFixed(0)} min, ${Math.round((fires[h].coins / fires[h].t) * 3600)} coins and ${Math.round((fires[h].xp / fires[h].t) * 3600)} experience an hour`)
}
