/** Life in the country: that every way leads to something, that the citadel is left in peace, that lairs fight, tire and are remembered. */
import { STEP } from '../../src/loa/core/data.ts'
import { FOES, HALF } from '../../src/loa/core/types.ts'
import { Sim } from '../../src/loa/sim/sim.ts'
import { lairAt } from '../../src/loa/sim/lairs.ts'
import { sampleCity } from '../../src/loa/city.ts'

let bad = 0
const ok = (n: string, v: unknown, m: unknown = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, m) }
/** he is made whole at every step; what he took is told by `dau` */
const run = (sim: Sim, sec: number, each?: (t: number) => boolean | void) => { const all: any[] = []; for (let t = 0; t < sec; t += STEP) { if (each?.(t)) break; sim.w.s.self.hp = sim.w.s.self.maxHp; sim.step(STEP); for (const e of sim.drain()) all.push(e) } return all }

{ // what is where
  const { w } = new Sim(7), n: Record<string, number> = {}; let lots = 0
  for (let j = -20; j < 100; j++) for (let i = -20; i < 24; i++) { lots++; const l = lairAt(w, i, j); if (l) n[l.kind] = (n[l.kind] ?? 0) + 1 }
  ok('all kinds live somewhere', ['soi', 'heo', 'ho', 'casau', 'trai', 'mo'].every(k => n[k] > 8), JSON.stringify(n))
  ok('the same again', JSON.stringify(lairAt(w, 4, 5)) === JSON.stringify(lairAt(new Sim(99).w, 4, 5)))
  // a minute on foot in any direction, from the edge of the territory on
  const quietWays: string[] = []
  for (let a = 0; a < 24; a++) {
    const c = Math.cos(a * 0.2618), s = Math.sin(a * 0.2618); let met = 0, land = 0
    for (let d = 140; d < 140 + 384; d += 8) { const x = c * d, z = s * d; if (w.land.y(x, z) > 0) land++; const i = Math.floor(x / 64), j = Math.floor(z / 64); for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const l = lairAt(w, i + p, j + q); if (l && Math.hypot(l.x - x, l.z - z) < 26) met |= 1 << (l.id % 30) } }
    if (!met && land > 20) quietWays.push(`${a * 15}°`)
  }
  ok('a minute in any direction leads past somebody', quietWays.length <= 1, quietWays.join(' '))
}
{ // at home nobody comes, and the day runs its course
  const sim = sampleCity(3), { s, w } = sim; ;(w.lairs as any).quiet(HALF + 4); { let L: any = null, d = 1e9; for (let j = -4; j < 4; j++) for (let i = -4; i < 4; i++) { const l = lairAt(w, i, j); if (l && l.kind !== 'mo' && l.kind !== 'casau' && Math.hypot(l.x, l.z) < d) { d = Math.hypot(l.x, l.z); L = l } } const k = 118 / Math.max(Math.abs(L.x), Math.abs(L.z)); s.self.x = L.x * k; s.self.z = L.z * k }; s.left = 5
  let inside = 0
  run(sim, 60, () => { for (let i = 0; i < s.foes.n; i++) if (s.foes.den[i] && Math.abs(s.foes.x[i]) < HALF - 1 && Math.abs(s.foes.z[i]) < HALF - 1) inside++ })
  ok('nobody of theirs comes into Cổ Loa', inside === 0, `${s.lairs.length} lairs near, phase ${s.phase}`); ok('the enemy is counted without them', w.army.raiders() <= s.foes.n && s.phase === 'giac', `${w.army.raiders()} of ${s.foes.n}`)
}
const find = (kind: string, sim = new Sim(7), level = 1) => { for (let r = 2; r < 40; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const l = lairAt(sim.w, i, j); if (l && l.kind === kind && l.level >= level) return l } throw kind }
for (const kind of ['soi', 'heo', 'ho', 'casau', 'trai'] as const) {
  const sim = new Sim(7), { s, w } = sim, L = find(kind, sim), me = s.self
  me.x = L.x + 24; me.z = L.z; for (let r = 0; r < 40 && !w.land.open(me.x, me.z); r += 0.5) { me.x = L.x + Math.cos(r) * 22; me.z = L.z + Math.sin(r) * 22 }
  s.left = Infinity; w.roam.settle()
  const calm = run(sim, 2), at = () => { const o: number[] = []; for (let i = 0; i < s.foes.n; i++) if (s.foes.den[i] === L.id) o.push(i); return o }
  ok(`${kind}: they are there`, at().length === L.most, `${at().length} of level ${L.level}`)
  const from = at().map(i => Math.hypot(s.foes.x[i] - L.x, s.foes.z[i] - L.z)); ok('  about their lair', Math.max(...from) < 14, Math.max(...from).toFixed(1))
  // he comes near and stands
  let hurt = 0; me.x = L.x + 5; me.z = L.z; if (!w.land.open(me.x, me.z)) { me.x = L.x; me.z = L.z + 4 }
  const seen = run(sim, 12); hurt = seen.reduce((a, e) => a + (e.t === 'dau' ? e.dmg : 0), 0)
  ok('  they see him and fall on him', [...calm, ...seen].some(e => e.t === 'thay') && hurt > 10, `${hurt.toFixed(0)} in 12 s`)
  // he runs: they follow and give up
  let far = 0; const a = Math.atan2(me.z, me.x)
  w.input.mx = Math.cos(a); w.input.mz = Math.sin(a); run(sim, 16, () => { for (const i of at()) far = Math.max(far, Math.hypot(s.foes.x[i] - L.x, s.foes.z[i] - L.z)) }); w.input.mx = w.input.mz = 0
  const back = Math.hypot(me.x - L.x, me.z - L.z)
  ok('  they follow him no farther than their leash', far < 62, `${far.toFixed(0)}, he is ${back.toFixed(0)} away`)
  // felled: paid, remembered
  me.x = L.x + 30; me.z = L.z; const purse = s.stock.tien, xp = me.xp + me.level * 1000
  const all = run(sim, 1, () => { for (const i of at()) w.army.hurt(i, 9e9, 'riu', true) }); all.push(...run(sim, 0.5))
  ok('  felled they pay, and leave nobody to be carried', s.stock.tien > purse && all.some(e => e.t === 'haO') && s.bodies.length === 0, `${s.stock.tien - purse} coins`); ok('  and teach', me.xp + me.level * 1000 > xp)
  me.x = 0; me.z = 8; run(sim, 1); ok('  gone from sight', !at().length); me.x = L.x + 30; me.z = L.z; run(sim, 1); ok('  come back: still empty', !at().length)
  const two = new Sim(7, sim.save()); two.s.left = Infinity; run(two, 1); ok('  after a save too', ![...two.s.foes.den.subarray(0, two.s.foes.n)].includes(L.id))
  me.x = 0; me.z = 8; run(sim, 1); s.day += 5; me.x = L.x + 30; me.z = L.z; run(sim, 1); ok('  five days later others live there', at().length === L.most)
}
{ // the dead of the old fields: only at night, and dawn burns them
  const sim = sampleCity(4), { s, w } = sim, L = find('mo', sim), me = s.self
  // the fire is small, or its peace would cover them
  me.x = L.x + 16; me.z = L.z; w.roam.settle(); s.phase = 'sang'; s.left = Infinity
  ;(w.lairs as any).quiet(HALF + 4)
  run(sim, 3); const n = () => { let c = 0; for (let i = 0; i < s.foes.n; i++) if (s.foes.den[i] === L.id) c++; return c }
  const there = s.lairs.some(q => q.id === L.id)
  ok('by day the old field sleeps', there && n() === 0, `${L.most} lie there`)
  me.x = L.x + 3; run(sim, 4); ok('unless somebody walks over it', n() === L.most, n()); me.x = L.x + 60; me.z = L.z; run(sim, 14); ok('left alone it sleeps again', n() === 0, n())
  me.x = L.x + 16; me.z = L.z; s.bodies.push({ id: 9001, kind: 'bo', x: 60, y: 0, z: 60, face: 0, t: 0, by: 0, seed: 0.99 }); (w.dead as any).again()
  s.phase = 'dem'; s.left = 90; s.t = 0; let most = 0; run(sim, 6, () => { most = Math.max(most, n()) }); ok('at night they get up', most === L.most, most)
  s.left = 0.01; run(sim, 8); ok('at dawn they burn', n() === 0 && s.phase !== 'dem', s.phase)
}
{ // the fire makes room
  const sim = sampleCity(9), { s, w } = sim; ok('a greater fire holds a wider land', w.lairs.reach() > 200, w.lairs.reach())
  s.self.x = 150; s.self.z = 60; run(sim, 2); ok('and nobody lives in it', !s.lairs.some(L => Math.hypot(L.x, L.z) < w.lairs.reach()), s.lairs.length)
}
{ // generals beside him do their part
  const sim = sampleCity(5), { s, w } = sim, L = find('soi', sim), me = s.self, mates = s.mates.filter(m => m.state === 'theo' && m.order === 'theo')
  ;(w.lairs as any).quiet(HALF + 4)
  me.x = L.x + 26; me.z = L.z; for (const m of mates) { m.x = me.x + 1; m.z = me.z + 1 } w.roam.settle(); s.left = Infinity; run(sim, 1); me.x = L.x + 4
  const e = run(sim, 30); ok('his followers fight wolves with him', e.some(q => q.t === 'haO') || s.lairs.find(q => q.id === L.id)!.left < L.most, `${mates.length} of them, ${s.lairs.find(q => q.id === L.id)?.left} wolves left`)
}
{ let worst = 0; const sim = new Sim(7), { s } = sim, me = s.self; s.left = Infinity; const t0 = performance.now(); let k = 0
  for (let t = 0; t < 120; t += STEP) { me.x = 140 + t * 6.4; me.z = -60 + 40 * Math.sin(t / 9); const a = performance.now(); sim.step(STEP); sim.drain(); if (k++ > 60) worst = Math.max(worst, performance.now() - a) }
  ok('walking past them all costs little', (performance.now() - t0) / k < 1, `${((performance.now() - t0) / k * 1000).toFixed(0)} µs a step, worst ${worst.toFixed(1)} ms, kinds ${FOES.length}`) }
console.log(bad ? `${bad} bad` : 'all good')
