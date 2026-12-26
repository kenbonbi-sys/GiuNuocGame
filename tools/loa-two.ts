/**
 * Two machines in one: the home of a game and the friend's far side, tied by a wire that is late and loses things. A bot plays
 * on each. Shows what goes over the wire and how far the two pictures lie apart.
 *   node tools/loa-two.ts [day] [seconds] [lag ms] [loss 0..1]        day 1 = from bare hands, later = `--save file`
 */
import { STEP } from '../src/loa/core/data.ts'
import { Sim } from '../src/loa/sim/sim.ts'
import { Bot } from '../src/loa/sim/bot.ts'
import { Home } from '../src/loa/net/home.ts'
import { Far } from '../src/loa/net/far.ts'
import type { Row } from '../src/loa/net/wire.ts'

const [skip = 0, secs = 400, lag = 80, loss = 0.05, seed = 21] = process.argv.slice(2).map(Number)
const sim = new Sim(seed), a = new Bot(sim, 0.8), s = sim.s
for (let i = 0; i < skip / STEP; i++) { a.update(STEP); sim.step(STEP); sim.drain() }

let now = 0, far: Far | null = null, bot: Bot | null = null
interface Mail { at: number; f: () => void }
const post: Mail[] = []
const send = (f: () => void, lose = false) => { if (!lose || Math.random() > loss) post.push({ at: now + lag / 1000 + (lose ? Math.random() * 0.03 : 0), f }) }
const sec: { text: number; men: number; up: number }[] = [{ text: 0, men: 0, up: 0 }]
const top = () => sec[sec.length - 1]
let hello = 0
const home = new Home(sim, {
  text: m => {
    const t = JSON.stringify(m)
    if (m.m === 'world') { hello = t.length; send(() => { const q = JSON.parse(t) as Row; far = new Far(q.text as string, q.time as number, u => { const v = JSON.stringify(u); top().up += v.length; send(() => home.take(JSON.parse(v) as Row)) }); bot = new Bot(far, 0.8) }); return }
    top().text += t.length; send(() => far?.news(JSON.parse(t) as Row))
  },
  men: b => { top().men += b.byteLength; send(() => far?.men(b), true) },
  load: () => 0,
})
sim.join(); home.hello()

let next = 1, ms = 0, worst = 0, steps = 0, apart = 0, apartMax = 0, foe = 0, foeMax = 0, foeN = 0, most = 0, evs = 0, ghosts = 0, missing = 0, looks = 0
const kinds: Record<string, number> = {}
for (; now < secs && s.phase !== 'thua' && s.phase !== 'thang'; now += STEP) {
  while (post.length && post[0].at <= now) post.shift()!.f()
  post.sort((p, q) => p.at - q.at)
  a.update(STEP); sim.step(STEP)
  for (const e of sim.drain()) home.hear(e)
  home.step(STEP)
  if (far) {
    const f = far as Far, t = performance.now()
    f.step(STEP)
    for (const e of f.drain()) { evs++; kinds[e.t] = (kinds[e.t] ?? 0) + 1 }
    const d = performance.now() - t
    ms += d; worst = Math.max(worst, d); steps++
    ;(bot as Bot | null)?.update(STEP)
    const p = s.pals[0], q = f.s.self, l = Math.hypot(p.x - q.x, p.z - q.z)
    apart += l; apartMax = Math.max(apartMax, l)
  }
  most = Math.max(most, s.foes.n)
  if (now > next) {
    next++; sec.push({ text: 0, men: 0, up: 0 })
    if (far) {
      const f = far as Far, A = sim.w.army, B = f.w.army
      looks++
      for (let i = 0; i < f.s.foes.n; i++) {
        const r = A.row(f.s.foes.id[i])
        if (r < 0) { ghosts++; continue }
        const l = Math.hypot(s.foes.x[r] - f.s.foes.x[i], s.foes.z[r] - f.s.foes.z[i]); foe += l; foeMax = Math.max(foeMax, l); foeN++
      }
      for (let i = 0; i < s.foes.n; i++) if (B.row(s.foes.id[i]) < 0) missing++
    }
  }
}
// let the last letters arrive, then the two must be the same
for (let i = 0; i < 60; i++) { now += STEP; while (post.length && post[0].at <= now) post.shift()!.f(); (far as Far | null)?.step(STEP); if (i < 30) { sim.step(STEP); for (const e of sim.drain()) home.hear(e); home.step(STEP) } }
const f = far!, kb = (v: number) => (v / 1024).toFixed(1), avg = (k: 'text' | 'men' | 'up') => sec.reduce((n, q) => n + q[k], 0) / sec.length, peak = (k: 'text' | 'men' | 'up') => Math.max(...sec.map(q => q[k]))
console.log(`day ${s.day} ${s.phase}, ${now.toFixed(0)} s together, at most ${most} foes; first letter ${kb(hello)} KB`)
console.log(`KB a second, mean / most: news ${kb(avg('text'))} / ${kb(peak('text'))}, men ${kb(avg('men'))} / ${kb(peak('men'))}, from him ${kb(avg('up'))} / ${kb(peak('up'))}`)
console.log(`far side ${((ms / steps) * 1000).toFixed(0)} us a step, worst ${worst.toFixed(1)} ms; he himself apart ${(apart / steps).toFixed(2)} m, most ${apartMax.toFixed(1)}`)
console.log(`foes apart ${(foe / Math.max(1, foeN)).toFixed(2)} m, most ${foeMax.toFixed(1)}; a second: ghosts ${(ghosts / looks).toFixed(1)}, missing ${(missing / looks).toFixed(1)}`)
const same = (k: string, u: unknown, v: unknown) => { const x = JSON.stringify(u), y = JSON.stringify(v); console.log(`  ${x === y ? 'ok  ' : 'DIFF'} ${k}${x === y ? '' : `\n     home ${x.slice(0, 260)}\n     far  ${y.slice(0, 260)}`}`) }
const r1 = (v: number) => Math.round(v * 10) / 10
same('phase', [s.phase, s.day], [f.s.phase, f.s.day]); same('stock', Object.values(s.stock).map(Math.round), Object.values(f.s.stock).map(Math.round))
{
  // where exactly the two differ
  const other = new Map(f.s.works.map(b => [b.id, b])), odd: string[] = []
  for (const b of s.works) { const o = other.get(b.id); if (!o || o.kind !== b.kind || o.level !== b.level || o.ruined !== b.ruined || Math.abs(o.hp - b.hp) > 1) odd.push(`${b.id} ${b.kind}${b.level} hp ${b.hp.toFixed(1)}/${o?.hp.toFixed(1)} ruined ${b.ruined}/${o?.ruined}`) }
  const g = sim.w.grid.at, h = f.w.grid.at, cells: string[] = []
  for (let i = 0; i < g.length; i++) if (g[i] !== h[i]) { const b = s.works.find(q => q.id === Math.max(g[i], h[i])); cells.push(`${g[i]}/${h[i]} ${b?.kind} ${b?.ruined}`) }
  console.log(' odd works', odd.slice(0, 5), 'odd cells', cells.length, [...new Set(cells)].slice(0, 6))
}
const W = (q: typeof s) => q.works.map(b => [b.id, b.kind, b.level, r1(b.x), r1(b.z), Math.round(b.hp), b.ruined]).sort((m, n) => (m[0] as number) - (n[0] as number))
same('works', W(s), W(f.s))
const G = (q: Sim) => [...q.w.grid.at].reduce((n, v, i) => (v >= 0 ? (n * 31 + i * 7 + v) % 1e9 : n), 0)
same('grid', G(sim), G(f)); same('mates', s.mates.map(m => [m.id, m.state, m.level, m.lead ?? 0]), f.s.mates.map(m => [m.id, m.state, m.level, m.lead ?? 0]))
same('folk', s.folk.map(v => v.id).sort(), f.s.folk.map(v => v.id).sort()); same('bodies', s.bodies.map(b => b.id).sort(), f.s.bodies.map(b => b.id).sort())
const P = (q: typeof s.self) => [q.level, q.points, q.learnt, q.owned, q.weapon, q.keys, Math.round(q.hp)]
same('he', P(s.pals[0]), P(f.s.self)); same('me', [s.self.level, s.self.weapon, r1(s.self.x)], [f.s.pals[0].level, f.s.pals[0].weapon, r1(f.s.pals[0].x)])
same('foes', [...s.foes.id.subarray(0, s.foes.n)].sort(), [...f.s.foes.id.subarray(0, f.s.foes.n)].sort())
console.log(' heard', Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', '))
