/** The country beyond Cổ Loa: that it is always the same, that its pieces meet, that what one does there is remembered, and that life at home goes on. */
import { STEP } from '../../src/loa/core/data.ts'
import { BIOMES, HALF } from '../../src/loa/core/types.ts'
import { PLACES } from '../../src/loa/core/viet.ts'
import { sampleCity } from '../../src/loa/city.ts'
import { Sim } from '../../src/loa/sim/sim.ts'
import { isOut } from '../../src/loa/sim/roam.ts'
import { PIECE } from '../../src/loa/sim/world.ts'

let bad = 0
const ok = (n: string, v: unknown, m: unknown = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, m) }
const a = new Sim(7), b = new Sim(7), A = a.w.land, B = b.w.land

// the same from wherever one comes
let off = 0, seam = 0, steep = 0, n = 0
for (let k = 0; k < 4000; k++) { const x = -1500 + (k * 7919) % 3600, z = -1300 + (k * 104729) % 8000; if (A.y(x, z) !== B.y(z < 0 ? x : x, z)) off++; n++ }
ok('two games have the same country', off === 0, `${n} places`)
for (let k = 0; k < 6000; k++) { const x = (-40 + (k * 31) % 90) * PIECE, z = (-36 + (k * 17) % 200) * PIECE + (k * 1.37) % 32; const d = Math.abs(A.y(x - 1e-4, z) - A.y(x + 1e-4, z)), e = Math.abs(A.y(z, x - 1e-4) - A.y(z, x + 1e-4)); seam = Math.max(seam, d, e) }
ok('pieces meet without a step', seam < 0.01, seam.toFixed(4))
for (let t = -HALF; t < HALF; t += 0.7) for (const [x, z, u, v] of [[HALF, t, HALF + 1e-3, t], [-HALF, t, -HALF - 1e-3, t], [t, HALF, t, HALF + 1e-3], [t, -HALF, t, -HALF - 1e-3]]) steep = Math.max(steep, Math.abs(A.y(x, z) - A.y(u, v)))
ok('and so do Cổ Loa and the country', steep < 0.02, steep.toFixed(4))
const dry = PLACES.filter(p => { for (let r = 0; r < p.r; r += 3) for (let q = 0; q < 8; q++) if (A.open(p.x + Math.cos(q) * r, p.z + Math.sin(q) * r) && A.y(p.x + Math.cos(q) * r, p.z + Math.sin(q) * r) > 0.3) return true; return false })
ok('every place with a name has ground to stand on', dry.length === PLACES.length, PLACES.filter(p => !dry.includes(p)).map(p => p.name).join(', '))
const kinds = new Set<string>(); for (let k = 0; k < 5000; k++) kinds.add(A.biomeAt(-1300 + (k * 53) % 3400, -1200 + (k * 97) % 7800))
ok('all kinds of land are met', BIOMES.every(q => kinds.has(q)), [...kinds].join(' '))

// what is taken out there is gone when one comes back, and in a save; and grows again in time
{
  const { s, w } = a, me = s.self
  me.x = 260; me.z = 120; w.roam.settle()
  const near = () => s.wilds.filter(isOut).filter(q => Math.hypot(q.x - 260, q.z - 120) < 60).map(q => `${q.id}:${q.kind}`).join()
  const was = near(), t = s.wilds.find(q => isOut(q) && q.kind === 'cay' && q.left > 0)!
  ok('things grow there', was.length > 100, `${s.wilds.filter(isOut).length} about`)
  t.left = 5; const g = s.wilds.find(q => isOut(q) && q.kind === 'tranh')!; g.left = 0; g.back = 1
  me.x = -400; me.z = -200; w.roam.settle(); ok('left behind they are gone from the list', !s.wilds.some(q => q.id === t.id))
  me.x = 260; me.z = 120; w.roam.settle()
  ok('back again the same things stand there', near() === was); ok('and the tree is as he left it', s.wilds.find(q => q.id === t.id)?.left === 5)
  const c = new Sim(1, a.save()); ok('a save remembers it too', c.s.wilds.find(q => q.id === t.id)?.left === 5, `${(a.save().length / 1024).toFixed(0)} KB, ${Object.keys(c.s.cut).length} remembered`)
  ok('and holds none of the country itself', !JSON.parse(a.save()).s.wilds.some(isOut))
  // the mornings count for what is near; what is far away has to be reckoned when one comes back, so he is away meanwhile
  me.x = -400; w.roam.settle(); s.day += 1; me.x = 260; w.roam.settle(); ok('a day later the grass has grown again', (s.wilds.find(q => q.id === g.id)?.left ?? 0) > 0)
}
// followers come along, and the enemy still comes to the citadel
{
  const sim = sampleCity(6), { s, w } = sim, me = s.self, mates = s.mates.filter(m => m.state === 'theo' && m.order === 'theo')
  me.x = 100; me.z = 56; for (const m of mates) { m.x = 96; m.z = 53 }
  s.left = 60
  let far = 0
  for (let t = 0; t < 75; t += STEP) { const dx = 330 - me.x, dz = 150 - me.z, l = Math.hypot(dx, dz), q = Math.sin(t * 0.9) * (t % 9 > 6 ? 1.3 : 0.2), an = Math.atan2(dz, dx) + q; w.input.mx = l > 8 ? Math.cos(an) : 0; w.input.mz = l > 8 ? Math.sin(an) : 0; sim.step(STEP); sim.drain(); if (t > 60) far = Math.max(far, ...mates.map(m => Math.hypot(m.x - me.x, m.z - me.z))) }
  ok('he is well out in the country', Math.hypot(me.x, me.z) > 200, `${me.x | 0} ${me.z | 0}`); ok('his followers are with him', far < 45, `${mates.length} of them, at most ${far.toFixed(0)} away`)
  if (s.phase === 'sang') { const a = s.left; for (let t = 0; t < 5; t += STEP) { me.hp = me.maxHp; sim.step(STEP); sim.drain() } ok('the morning is longer out there', Math.abs(a - s.left - 2) < 0.1, `${(a - s.left).toFixed(1)} s in 5`) }
  for (let t = 0; t < 150 && s.phase === 'sang'; t += STEP) { me.hp = me.maxHp; sim.step(STEP); sim.drain() }
  for (let t = 0; t < 8; t += STEP) { me.hp = me.maxHp; sim.step(STEP); sim.drain() }
  ok('meanwhile the enemy has come to Cổ Loa', s.phase === 'giac' && w.army.raiders() > 0, `${s.phase}, ${s.foes.n} foes`)
}
// two together keep to Cổ Loa, and it opens again when the friend has gone
{
  const sim = new Sim(5), { s, w } = sim, me = s.self
  me.x = 300; me.z = 60; w.roam.settle(); sim.join()
  ok('with a friend he is back at Cổ Loa', Math.hypot(me.x, me.z) < 20); ok('and nothing of the country is about', !s.wilds.some(isOut))
  w.input.mx = 1; w.input.mz = 0.55; me.x = 100; me.z = 54; for (let t = 0; t < 20; t += STEP) sim.step(STEP)
  ok('nobody gets out', me.x < HALF && !s.wilds.some(isOut), `${me.x | 0} ${me.z | 0}`)
  sim.leave(); for (let t = 0; t < 4; t += STEP) sim.step(STEP); ok('alone again the country is there', s.wilds.some(isOut))
}
console.log(bad ? `${bad} bad` : 'all good')
