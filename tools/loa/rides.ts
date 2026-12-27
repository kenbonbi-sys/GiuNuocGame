/** Horse, boat, islands and outposts: that they are paid for, carry him and his, and that the land about an outpost is ours. */
import { BOAT_COST, HORSE_COST, RIDE, SELF, STEP, WORK } from '../../src/loa/core/data.ts'
import { HALF, RES } from '../../src/loa/core/types.ts'
import { BY_SEA, PLACES } from '../../src/loa/core/viet.ts'
import { Sim } from '../../src/loa/sim/sim.ts'
import { floats, shore, water } from '../../src/loa/sim/boat.ts'
import { LAND, fortGives, fortName, fortSpot, forts, outside, whyNoFort } from '../../src/loa/sim/forts.ts'
import { lairAt } from '../../src/loa/sim/lairs.ts'
import { postOf } from '../../src/loa/sim/roads.ts'
import { sampleCity } from '../../src/loa/city.ts'

let bad = 0
const ok = (n: string, v: unknown, m: unknown = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, m) }
const sim = sampleCity(5), { s, w } = sim, me = s.self, evs: any[] = []
const t00 = Date.now(), run = (sec: number, f: () => void = () => {}) => { if (Date.now() - t00 > 60000) throw new Error("too long"); const from = evs.length; for (let t = 0; t < sec; t += STEP) { me.hp = Math.max(me.hp, me.maxHp * 0.6); s.left = Infinity; f(); sim.step(STEP); evs.push(...sim.drain()) } return evs.slice(from) }
const go = (x: number, z: number) => { const l = Math.hypot(x - me.x, z - me.z) || 1; w.input.mx = (x - me.x) / l; w.input.mz = (z - me.z) / l; return l }
const stand = () => { w.input.mx = w.input.mz = 0; w.input.fire = false }
const put = (x: number, z: number) => { me.x = x; me.z = z; me.y = w.land.y(x, z); w.roam.settle(); w.roads.step() }
s.marks = { ...s.marks, touch: 0 }; for (const r of RES) s.stock[r] = 100
const mate = s.mates.find(m => m.state === 'theo') ?? s.mates[0]; mate.state = 'theo'; mate.order = 'theo'; mate.hp = mate.maxHp; w.band.order(mate.id, 'theo')

// one of the wild who stays where he is put: his lair is made up
const of = w.lairs.of, foe = (kind: 'khien', x: number, z: number, k: number) => { w.lairs.of = id => (id === 7 ? { id: 7, kind: 'trai', x, z, yaw: 0, level: 1, most: 1, left: 1, mad: 0, tired: 0, awake: true, props: [] } : of(id)); w.army.settleIn(7, kind, x, z, k, 0.5, 0, 0); (w.army as any).tidy() }
console.log('\nThe horse')
ok('without one nobody mounts', !sim.mount() && !me.mount)
const p = postOf(w, 'Hoa Lư')!; put(p.x + 2.6, p.z + 2.6); run(0.5); let n = sim.near()
ok('the post sells one', n?.kind === 'ngua' && !n.no, n?.say)
s.stock.tien = 10; run(0.3); n = sim.near(); ok('and says what is missing', n?.kind === 'ngua' && n.no, n?.say); ok('nothing for nothing', !sim.use() && !s.marks.tuanMa); s.stock.tien = 100
ok('bought and mounted', sim.use() && s.marks.tuanMa === 1 && me.mount === 'ngua' && s.stock.tien === 100 - HORSE_COST.tien!)
{ let d = 0; const x0 = me.x, z0 = me.z; // the longest open stretch near by
  const free = (x: number, z: number) => { for (let k = 0; k < 64; k += 1.5) if (!w.land.open(x + k, z) || w.land.y(x + k, z) < 0.3 || w.land.slope(x + k, z) > 0.4) return false; return true }
  for (let k = 0; k < 4000; k++) { const x = me.x + Math.cos(k * 2.4) * Math.sqrt(k) * 5, z = me.z + Math.sin(k * 2.4) * Math.sqrt(k) * 5; if (free(x, z)) { put(x, z); break } } for (const q of s.wilds) if (Math.abs(q.z - me.z) < 5 && q.x > me.x - 4 && q.x < me.x + 70) q.left = 0; let top = 0; mate.x = me.x + 2; mate.z = me.z; run(3, () => { w.input.mx = 1; w.input.mz = 0; top = Math.max(top, me.speed) }); d = Math.hypot(me.x - x0, me.z - z0); ok('it is nearly twice as fast', top > SELF.speed * 1.7 && top < RIDE.ngua * 1.5, `${top.toFixed(1)} a second`); void d
  ok('those with him keep up', Math.hypot(mate.x - me.x, mate.z - me.z) < 16, Math.hypot(mate.x - me.x, mate.z - me.z).toFixed(1)) }
{ const x = me.x; ok('the spur', sim.dash(1, 0)); run(0.5, stand); ok('carries far', me.x - x > 6 && me.mount === 'ngua', (me.x - x).toFixed(1)); stand(); run(1) }
{ w.input.fire = true; w.input.hasAim = true; w.input.aimX = me.x + 5; w.input.aimZ = me.z; run(0.2); ok('a blow at nobody leaves him in the saddle', me.mount === 'ngua'); w.army.settleIn(0, 'bo', me.x + 4, me.z, 1, 0.5, 0, 0); run(0.2); ok('at somebody he gets down', !me.mount); foe('khien', me.x + 4, me.z, 9); ok('and does not get up beside him', !sim.mount() && !me.mount)
  for (let i = 0; i < s.foes.n; i++) if (!s.foes.den[i]) s.foes.hp[i] = 0; w.army.moveOut(0); run(3, () => { w.input.fire = false }); w.lairs.clear(); stand() }

console.log('\nThe boat')
const bay = (() => { for (let a = 0; a < 6.283; a += 0.05) for (let r = 60; r < 126; r += 2) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (w.land.open(x, z) && w.land.y(x, z) > 0.1 && w.land.y(x, z) < 0.7 && water(w, x, z, a, 0.4)) return { x, z, a } } return null })()!
ok('there is a landing on the Red River', !!bay, bay && `${bay.x | 0} ${bay.z | 0}`); put(bay.x, bay.z); me.face = bay.a; run(0.5); me.face = bay.a
s.marks.thuyen = 0; for (const b of s.wilds) if (Math.hypot(b.x - me.x, b.z - me.z) < 5) b.left = 0
run(0.4, () => { me.face = bay.a }); n = sim.near(); const has = { ...s.stock }; if (n?.kind === 'dongThuyen') { ok('it can be built there', !n.no && sim.use() && s.marks.thuyen === 1 && s.stock.tre === has.tre - BOAT_COST.tre!, n.say) } else { ok('it can be built there', false, JSON.stringify(n)); s.marks.thuyen = 1 }
run(0.3, () => { me.face = bay.a }); mate.x = me.x + 3; mate.z = me.z; ok('N before water means the boat', sim.mount() && me.mount === 'thuyen'); run(0.3)
ok('those with him are in it', Math.hypot(mate.x - me.x, mate.z - me.z) < 3 && Math.abs(mate.y - me.y) < 0.05); ok('and out again', sim.mount() && !me.mount && w.land.open(me.x, me.z)); run(0.4); ok('all of them', w.land.open(mate.x, mate.z) && Math.hypot(mate.x - me.x, mate.z - me.z) < 5)
{ // across the open sea to an island, by hand
  const isle = PLACES.find(q => q.name === 'Lý Sơn')!; let x = isle.x + 110; const z = isle.z + 6; for (let k = 0; k < 30 && !floats(w, x, z); k++) x += 4; me.x = x; me.z = z; me.mount = 'thuyen'; mate.x = x; mate.z = z; run(0.2); let top = 0, t = 0
  const e: any[] = []; while (me.mount === 'thuyen' && t < 40) { t += 0.5; e.push(...run(0.5, () => { go(isle.x, isle.z); top = Math.max(top, me.speed) })) } stand()
  ok('over deep water the sail fills', top > RIDE.thuyen * 1.3, top.toFixed(1)); ok('against the shore he steps out by himself', !me.mount && w.land.open(me.x, me.z), `${t} s, ${Math.hypot(me.x - isle.x, me.z - isle.z) | 0} from the middle`); run(0.5); run(20, () => { if (!s.been.includes('Lý Sơn')) go(isle.x, isle.z); else stand() }); ok('the island has a name', s.been.includes('Lý Sơn') || e.some(q => q.t === 'toiNoi'))
  const h = run(0.1); void h; ok('and home from there over the sea', sim.ride('') && Math.hypot(me.x, me.z) < 12); ok('told as a voyage', run(0.1).some(q => q.t === 'phi' && q.sea)); ok('out there again from the fire', sim.ride('Lý Sơn') && Math.abs(me.x - isle.x) < 60) }
for (const q of PLACES.filter(p => BY_SEA.has(p.name))) {
  const o = postOf(w, q.name)!, dry = w.land.open(o.x, o.z) && w.land.y(o.x, o.z) > 0.4; let ring = 0, land = 0
  for (let a = 0; a < 6.28; a += 0.2) { const r = q.name === 'Phú Quốc' ? 150 : q.name.includes('Sa') ? 62 : 75; let sea = false; for (let k = 20; k < r + 40; k += 3) if (w.land.y(q.x + Math.sin(a) * k, q.z + Math.cos(a) * k) < -1.5) sea = true; if (sea) ring++ }
  for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) if (w.land.y(q.x + i * 5, q.z + j * 5) > 0.3) land++
  ok(`${q.name}: dry ground for the post, sea round about`, dry && ring > 24, `${(land * 25)} square units of land, post ${Math.hypot(o.x - q.x, o.z - q.z) | 0} from its place`)
}
ok('nobody sails off the map', !floats(w, 6000, 2000) && !floats(w, -2300, 5000))

console.log('\nThe outpost')
s.works = s.works.filter(b => b.kind !== 'don'); for (const r of RES) s.stock[r] = 110; me.mount = ''
ok('open from the long house on', s.open.includes('don')); ok('not inside Cổ Loa', whyNoFort(w, 40, 40) && !w.grid.fits('don', 40, 40, 0), whyNoFort(w, 40, 40))
const reasons = new Map<string, number>(); let site: { x: number; z: number } | null = null
for (let r = 230; r < 620 && !site; r += 14) for (let a = 0; a < 6.28 && !site; a += 0.13) { const x = fortSpot(Math.sin(a) * r), z = fortSpot(Math.cos(a) * r); if (!w.land.open(x, z) || w.lairs.beyond(x, z) < 0) continue; put(x, z); w.lairs.clear(); for (let k = 0; k < 30; k++) w.lairs.step(STEP); const q = whyNoFort(w, x, z); reasons.set(q, (reasons.get(q) ?? 0) + 1); if (!q) site = { x, z } }
ok('there are places for it', !!site, [...reasons].map(q => q.join(' ')).join(', ')); const at = site!
let wild = 0; { const i = Math.floor(at.x / 64), j = Math.floor(at.z / 64); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const L = lairAt(w, i + a, j + b); if (L && Math.hypot(L.x - at.x, L.z - at.z) < LAND[0]) wild++ } }
put(at.x, at.z + 9); s.works.find(b => b.kind === 'loi')!.level = 3
const was = { ...s.stock }; ok('it is built and paid for', sim.build('don', at.x, at.z, 0) && s.stock.go < was.go && forts(s).length === 1, fortName(s, forts(s)[0])); const F = forts(s)[0]
run(1); ok('nobody lives on its land any more', s.lairs.every(L => outside(s, L.x, L.z) >= 0), `${wild} did`); ok('the land is ours', w.lairs.beyond(at.x + 50, at.z) < 0 && w.lairs.beyond(at.x + 80, at.z) !== undefined)
ok('no second one beside it', whyNoFort(w, at.x + 60, at.z) !== '', whyNoFort(w, at.x + 60, at.z)); { me.x = at.x; me.z = at.z + 9; run(1.2, () => go(at.x, at.z)); ok('nobody walks through it', Math.hypot(me.x - at.x, me.z - at.z) > 5, Math.hypot(me.x - at.x, me.z - at.z).toFixed(1)); stand() }
{ const row = w.army.settleIn; void row; const e = (foe('khien', at.x + 12, at.z, 3), me.x = at.x - 9, me.z = at.z, run(4)); ok('its tower shoots', e.some(q => q.t === 'ban') && e.some(q => q.t === 'trung'), e.filter(q => q.t === 'ban').length); w.lairs.of = of; for (let k = 0; k < s.foes.n; k++) s.foes.hp[k] = 0; run(0.2) }
{ const g = fortGives(w, F), a = { ...s.stock }; s.room = 999; w.town.dawn(); const e = (sim.drain() as any[]).find(q => q.t === 'donGop'); ok('goods every morning', e && Object.keys(g).every(r => s.stock[r as 'go'] >= a[r as 'go'] + g[r as 'go']!), JSON.stringify(g)) }
{ for (const r of RES) s.stock[r] = 400; const id = F.id; ok('it can be raised', sim.raise(id) && F.level === 2 && w.lairs.beyond(at.x + 90, at.z) < 0); me.x = at.x; me.z = at.z + 7; ok('the board opens there', sim.near()?.kind === 'nha' && sim.near()!.id === id, sim.near()?.say); ok('home from it', sim.ride('')); run(0.2); ok('and back to it from the fire', w.roads.may('#' + id) === '' && sim.ride('#' + id) && Math.hypot(me.x - at.x, me.z - at.z) < 12 && w.land.open(me.x, me.z)); ok('its name is told', run(0.1).some(q => q.t === 'phi' && q.to === fortName(s, F))) }
{ s.phase = 'sang'; const two = new Sim(1, sim.save()); ok('a save keeps it, horse and boat', forts(two.s).length === 1 && two.s.marks.tuanMa === 1 && two.s.marks.thuyen === 1); const old = JSON.parse(sim.save()); delete old.s.self.mount; delete old.s.marks.tuanMa; old.s.works = old.s.works.filter((b: any) => b.kind !== 'don'); old.s.open = old.s.open.filter((k: string) => k !== 'don'); const three = new Sim(1, JSON.stringify(old)); for (let i = 0; i < 60; i++) three.step(STEP); ok('an old one opens and learns of outposts', three.s.open.includes('don') && !three.s.self.mount)
  two.s.self.mount = 'thuyen'; two.join(); ok('with a friend: ashore, at home, no boat', !two.s.self.mount && Math.abs(two.s.self.x) < HALF); two.s.self.x = 10; two.s.self.z = 12; ok('but the horse', two.mount() && (two.s.self.mount as string) === 'ngua') }
ok('taken down again', sim.sell(F.id) && !forts(s).length && w.lairs.beyond(at.x, at.z) > 0); void WORK
console.log(bad ? `${bad} bad` : 'all good')
