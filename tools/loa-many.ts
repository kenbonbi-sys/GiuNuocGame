/**
 * How long one step of the rules takes with so many foes on the field, on a citadel of the tenth day.
 *   node tools/loa-many.ts [2400 10000 24000 ...] [--sec 8] [--sight 40 --turns 3]
 * Walls and people are kept whole, and whoever falls is made up for, so that the number stays.
 * --sight, --turns: how closely the many are looked at, see `ease` in sim/army.ts; without them it goes by their number
 */
import { sampleCity } from '../src/loa/city.ts'
import { STEP } from '../src/loa/core/data.ts'
import type { Ranks } from '../src/loa/sim/army.ts'
import type { FoeKind } from '../src/loa/core/types.ts'

const arg = (k: string, d: number) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d }
const sizes = process.argv.slice(2).filter((a, i, all) => /^\d+$/.test(a) && !all[i - 1]?.startsWith('--')).map(Number), sec = arg('sec', 8)
const KINDS: FoeKind[] = ['bo', 'bo', 'bo', 'cung', 'ky', 'khien']

for (const want of sizes.length ? sizes : [2400, 10000, 24000]) {
  const sim = sampleCity(10, 7), { s, w } = sim, f = s.foes
  if (f.cap < want) { console.log(`${want}: there is room for ${f.cap} only`); continue }
  s.phase = 'giac'; s.t = 0; s.left = s.length = 1e6
  if (arg('turns', -1) >= 0) (w.army as Ranks).ease(arg('sight', 52), arg('turns', 2))
  let turn = 0
  const fill = (most: number) => { for (let g = 0; g < most && f.n < want; g++) { const a = w.rng.range(0, 6.283), r = 34 + Math.sqrt(w.rng.next()) * 84; w.army.spawn(KINDS[turn++ % KINDS.length], Math.min(40, want - f.n), Math.sin(a) * r, Math.cos(a) * r, 8) } }
  const whole = () => { for (const b of s.works) if (!b.ruined) b.hp = b.maxHp; s.self.hp = s.self.maxHp; for (const m of s.mates) m.hp = m.maxHp; if (s.bodies.length > 900) s.bodies.length = 0 }
  fill(1e9)
  // the first seconds: they set out, the machine learns the code
  for (let i = 0; i < 120; i++) { fill(3); whole(); sim.step(STEP); sim.drain() }
  const all: number[] = [], part: Record<string, number> = {}
  for (const k of ['army', 'fire', 'band', 'town', 'dead', 'grid'] as const) { const o = w[k] as { step(dt: number): void }, g = o.step.bind(o); part[k] = 0; o.step = dt => { const t = performance.now(); g(dt); part[k] += performance.now() - t } }
  const was = s.killed, until = Math.round(sec / STEP)
  for (let i = 0; i < until; i++) { fill(3); whole(); const t = performance.now(); sim.step(STEP); all.push(performance.now() - t); sim.drain() }
  const mean = all.reduce((a, b) => a + b, 0) / all.length, q = all.slice().sort((a, b) => a - b)
  let near = 0, busy = 0
  for (let i = 0; i < f.n; i++) { if (Math.hypot(f.x[i] - s.self.x, f.z[i] - s.self.z) < 48) near++; if (f.speed[i] < 0.2) busy++ }
  console.log(`${String(want).padStart(6)} foes | a step ${mean.toFixed(2)} ms, slowest 5% ${q[Math.floor(q.length * 0.95)].toFixed(2)} | ${Object.entries(part).filter(e => e[1] / until > 0.02).map(e => `${e[0]} ${(e[1] / until).toFixed(2)}`).join(', ')} | felled ${s.killed - was} | ${near} within 48 of him, ${busy} stand still`)
}
