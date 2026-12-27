/** A great host is not thought through man by man at every step: is it still the same battle? And does the keeper of the time do its work?   node tools/loa/many.ts */
import { sampleCity } from '../../src/loa/city.ts'
import { Drill } from '../../src/loa/drill.ts'
import { HOST, MAX_FOES, STEP } from '../../src/loa/core/data.ts'
import { CELL, HALF, N, type FoeKind } from '../../src/loa/core/types.ts'
import { fieldMax } from '../../src/loa/sim/dead.ts'
import type { Ranks } from '../../src/loa/sim/army.ts'

let bad = 0
const check = (what: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`${ok ? '  ok  ' : ' FAIL '} ${what}${note ? `: ${note}` : ''}`) }
const KINDS: FoeKind[] = ['bo', 'bo', 'bo', 'cung', 'ky', 'khien']

/** the same host against the same citadel; `sight`: how far round the chieftain everybody is thought through */
function battle(sight: number, turns: number, men: number, sec: number) {
  const sim = sampleCity(10, 7), { s, w } = sim, f = s.foes
  ;(w.army as Ranks).ease(sight, turns)
  s.phase = 'giac'; s.t = 0; s.left = s.length = 1e6
  for (let i = 0; f.n < men; i++) { const a = w.rng.range(0, 6.283), r = 70 + Math.sqrt(w.rng.next()) * 48; w.army.spawn(KINDS[i % 6], Math.min(40, men - f.n), Math.sin(a) * r, Math.cos(a) * r, 8) }
  let blows = 0, back = 0, wild = 0, ms = 0
  const hurt = w.town.hurt.bind(w.town), px = new Float32Array(1 << 16), pz = new Float32Array(1 << 16)
  w.town.hurt = (id, d, x, z) => { blows += d; return hurt(id, d * 0.02, x, z) }
  const at: number[] = []
  for (let i = 1; i <= sec / STEP; i++) {
    s.self.hp = s.self.maxHp; for (const m of s.mates) m.hp = m.maxHp
    for (let j = 0; j < f.n; j++) { const k = f.id[j] & 65535; px[k] = f.x[j]; pz[k] = f.z[j] }
    const t = performance.now(); sim.step(STEP); ms += performance.now() - t; sim.drain()
    for (let j = 0; j < f.n; j++) {
      const k = f.id[j] & 65535
      if (!(Math.abs(f.x[j]) <= HALF && Math.abs(f.z[j]) <= HALF)) wild++
      if (Math.hypot(f.x[j] - px[k], f.z[j] - pz[k]) > 1.6) back++
    }
    if (i % Math.round(10 / STEP) === 0) { let n = 0; for (let j = 0; j < f.n; j++) if (Math.hypot(f.x[j], f.z[j]) < 45) n++; at.push(n) }
  }
  let inside = 0
  for (let j = 0; j < f.n; j++) { const c = Math.floor((f.z[j] + HALF) / CELL) * N + Math.floor((f.x[j] + HALF) / CELL), b = w.town.get(w.grid.at[c]); if (b && !b.ruined && (b.kind === 'luy' || b.kind === 'cong')) inside++ }
  return { blows, killed: s.killed, wild, back, inside, at, ms: ms / (sec / STEP), left: f.n }
}

const men = 6000, sec = 40, all = battle(1e9, 1, men, sec)
const say = (q: typeof all) => `${q.ms.toFixed(1)} ms a step, felled ${q.killed}, blows on buildings ${Math.round(q.blows)}, near the fire after 10, 20, 30, 40 s ${q.at.join(' ')}`
console.log(`${men} of them, each thought through: ${say(all)}`)
for (const [name, sight, turns, most] of [['by their number', 52, 0, 0.15], ['a slow machine', 36, 3, 0.2], ['a slower one', 30, 4, 0.3], ['a very slow one', 18, 4, 0.3]] as const) {
  const q = battle(sight, turns, men, sec), off = (a: number, b: number) => Math.abs(a - b) / Math.max(1, b)
  console.log(`${name}: ${say(q)}`)
  check('as many fall', off(q.killed, all.killed) < most, `${Math.round((q.killed / all.killed - 1) * 100)}%`)
  check('they strike as hard', off(q.blows, all.blows) < most, `${Math.round((q.blows / all.blows - 1) * 100)}%`)
  check('they come as fast', off(q.at[1], all.at[1]) < most && off(q.at[3], all.at[3]) < most)
  check('nobody leaves the land, leaps, or stands in a wall', !q.wild && q.back <= all.back + 3 && q.inside <= all.inside + 5, `${q.wild}, ${q.back} (${all.back}), ${q.inside} (${all.inside})`)
}

// ---- the keeper of the time, on machines that are only thought of: what a step costs there by how closely one looks
{
  const run = (name: string, dear: number) => {
    const sim = sampleCity(10, 7), { s, w } = sim, d = new Drill(), f = s.foes, share = [1, 0.62, 0.42, 0.28, 0.23]
    let worst = 0
    for (let i = 0; i < 3000; i++) { const n = Math.min(fieldMax(w), f.n + 10); f.n = n; const c = 0.4 * dear ** 0.5 + n * dear * 0.00045 * share[d.level]; d.tick(w, c, 1); if (i > 2000) worst = Math.max(worst, c) }
    const most = f.n
    f.n = 0
    for (let i = 0; i < 1500; i++) d.tick(w, 0.3, 1)
    check(name, worst < 8 && d.level === 0 && fieldMax(w) === HOST, `${most} at once at ${worst.toFixed(1)} ms a step, afterwards ${fieldMax(w)} again`)
    return most
  }
  const good = run('a good machine', 1), slow = run('one four times slower', 4), old = run('one ten times slower', 10)
  check('the slower the fewer', good >= slow && slow > old && old >= 700)
  const sim = sampleCity(10, 7)
  sim.join()
  check('with a friend no more than can be told of', fieldMax(sim.w) === MAX_FOES)
}
console.log(bad ? `${bad} FAILED` : 'all good')
process.exitCode = bad ? 1 : 0
