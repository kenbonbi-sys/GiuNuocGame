/** Our soldiers: training, walking with their generals, what each kind can do, falling, saves.   node tools/loa/troops.ts */
import { sampleCity } from '../../src/loa/city.ts'
import { STEP } from '../../src/loa/core/data.ts'
import { HERO } from '../../src/loa/core/heroes.ts'
import { BEDS, TROOP, TROOPS, type Troop, type TroopId } from '../../src/loa/core/troops.ts'
import { HEROES, RES, type FoeKind, type Work } from '../../src/loa/core/types.ts'
import { Sim } from '../../src/loa/sim/sim.ts'
import { Far } from '../../src/loa/net/far.ts'
import { Home } from '../../src/loa/net/home.ts'

let bad = 0
const ok = (what: string, v: boolean, note: unknown = '') => { if (!v) bad++; console.log(`${v ? '  ok  ' : ' FAIL '} ${what}${note !== '' ? `: ${note}` : ''}`) }

/** a citadel of the tenth day with a camp */
function city(seed = 7, camps = 1) {
  const sim = sampleCity(10, seed), { s, w } = sim
  s.phase = 'sang'; s.left = s.length = 1e6
  if (!s.open.includes('binh')) s.open.push('binh')
  const rich = () => { for (const r of RES) s.stock[r] = 5000 }
  const run = (sec: number, each?: () => void) => { for (let i = 0; i < sec / STEP; i++) { each?.(); sim.step(STEP); evs.push(...sim.drain()) } }
  const evs: ReturnType<Sim['drain']> = [], all: Work[] = []
  rich()
  for (let r = 14; r < 46 && all.length < camps; r += 2) for (let a = 0; a < 6.28 && all.length < camps; a += 0.2) if (w.grid.fits('binh', Math.sin(a) * r, Math.cos(a) * r, 0) && sim.build('binh', Math.sin(a) * r, Math.cos(a) * r, 0)) all.push(s.works[s.works.length - 1])
  const with_ = (id: (typeof HEROES)[number], x = 0, z = 6) => { const m = w.band.mate(id); m.state = 'theo'; m.hp = m.maxHp; w.band.order(id, 'giu', x, z); m.x = x; m.z = z; return m }
  /** puts soldiers there without waiting for them */
  const men = (of: TroopId, n: number) => { const had = s.troops.length; while (s.troops.length < had + n) { all[0].q = [of]; all[0].qt = 1e6; run(STEP) } return s.troops.slice(had) }
  return { sim, s, w, run, evs, camp: all[0], camps: all, rich, with_, men }
}
const HARD: FoeKind = 'khien'

{ // ---- the camp
  const c = city(), { sim, s, w, camp } = c
  ok('a camp stands', !!camp && camp.kind === 'binh'); ok('it has beds', w.troops.beds() === BEDS[0], w.troops.beds())
  const lua = s.stock.lua, tre = s.stock.tre
  ok('the chieftain has men of his own from the first day', sim.recruit(camp.id, 'vua', 1)); ok('they cost what is said', lua - s.stock.lua === TROOP.vua.cost.lua && tre - s.stock.tre === TROOP.vua.cost.tre)
  const m = w.band.mate('leLoi'); m.state = 'xa'
  ok('a general who is not here has none', !sim.recruit(camp.id, 'leLoi', 1))
  m.state = 'theo'; ok('one who is, has', sim.recruit(camp.id, 'leLoi', 1))
  const tien = s.stock.tien; ok('changed his mind: the price comes back', sim.recruit(camp.id, 'leLoi', -1) && s.stock.tien === tien + TROOP.leLoi.cost.tien! && camp.q!.length === 1)
  c.run(TROOP.vua.time - 0.5); ok('it takes its time', s.troops.length === 0); c.run(1); ok('then he is there', s.troops.length === 1 && camp.q!.length === 0)
  ok('and it is told', c.evs.some(e => e.t === 'linhMoi' && e.of === 'vua'))
  for (let i = 0; i < 30; i++) sim.recruit(camp.id, 'vua', 1)
  ok('no more in the line than there is room for', camp.q!.length === 10, camp.q!.length)
  c.run(TROOP.vua.time * 10 + 2); for (let i = 0; i < 30; i++) sim.recruit(camp.id, 'vua', 1); c.run(TROOP.vua.time * 10 + 2)
  ok('no more than there are beds', s.troops.length === BEDS[0] && w.troops.used() === BEDS[0], s.troops.length)
  camp.level = 3; const b = w.band.mate('buiThiXuan'); b.state = 'theo'
  let n = 0; while (sim.recruit(camp.id, 'buiThiXuan', 1)) n++
  ok('an elephant takes four beds', n === Math.floor((BEDS[2] - BEDS[0]) / 4), n)
}

{ // ---- walking
  const c = city(), { s, w } = c, me = s.self
  c.men('vua', 12); c.run(18)
  const off = () => Math.max(...s.troops.map(t => Math.hypot(t.x - me.x, t.z - me.z)))
  ok('his men stand by him', off() < 15, off().toFixed(1))
  const steps: number[] = []
  let k = 0
  c.run(12, () => { w.input.mx = Math.cos(k++ * 0.012); w.input.mz = Math.sin(k * 0.012); if (k % 30 === 0) steps.push(off()) })
  w.input.mx = w.input.mz = 0
  ok('and keep up when he walks', Math.max(...steps.slice(2)) < 26, steps.map(v => v.toFixed(0)).join(' '))
  c.run(5); let close = 0
  for (const a of s.troops) for (const b of s.troops) if (a.id < b.id && Math.hypot(a.x - b.x, a.z - b.z) < 0.6) close++
  ok('nobody stands on anybody', close === 0, close)
  // out through the gate, all of them
  const gate = s.works.find(b => b.kind === 'cong')!, d = Math.hypot(gate.x, gate.z), out = { x: (gate.x / d) * (d + 16), z: (gate.z / d) * (d + 16) }
  me.x = out.x; me.z = out.z; w.grid.walk(me, 0.01, 0.01, 0.5); c.run(26)
  ok('they come after him through the gate', off() < 17, off().toFixed(1))
  c.sim.guard(true); c.run(32)
  const b = c.camp; ok('told to stay they go to the camp', s.troops.every(t => Math.hypot(t.x - b.x, t.z - b.z) < 17), Math.max(...s.troops.map(t => Math.hypot(t.x - b.x, t.z - b.z))).toFixed(1))
  c.sim.guard(false); me.x = 320; me.z = -40; w.grid.walk(me, 0.01, 0.01, 0.5); c.run(3)
  ok('he is far away: they keep the camp', s.troops.every(t => Math.hypot(t.x - b.x, t.z - b.z) < 20))
}
{ // ---- with a general
  const c = city(), { s } = c, m = c.with_('phungHung', 20, 34); c.men('phungHung', 8); c.run(26)
  ok('men stand with their general at his post', s.troops.every(t => Math.hypot(t.x - m.x, t.z - m.z) < 12), Math.max(...s.troops.map(t => Math.hypot(t.x - m.x, t.z - m.z))).toFixed(1))
  const was = s.troops[0].maxHp; m.level = 12; c.run(1); ok('he grows, they grow', s.troops[0].maxHp > was * 1.3, `${was} ${s.troops[0].maxHp}`)
  const t = HERO.phungHung.tree.find(q => q.effects?.some(e => e.stat === 'mau')); if (t) { const h = s.troops[0].maxHp; m.learnt.push(t.id); c.run(1); ok('he learns, they learn', s.troops[0].maxHp > h, `${h} ${s.troops[0].maxHp}`) }
  m.state = 'nga'; c.run(20); ok('he is carried off: they go to the camp', s.troops.every(t => Math.hypot(t.x - c.camp.x, t.z - c.camp.z) < 18))
}

{ // ---- what each kind is worth: ten beds of them against foot soldiers and shields, away from towers
  const rows: string[] = []
  for (const of of TROOPS) {
    const c = city(11), { s, w } = c
    for (const b of [...s.works]) if (b.kind !== 'loi' && b.kind !== 'binh') { w.grid.clear(b); s.works.splice(s.works.indexOf(b), 1) }
    for (const m of s.mates) m.state = 'xa'
    s.self.down = 1e9; s.self.x = 100; s.self.z = 100
    // everybody's general, and the chieftain, as far along as the others
    s.self.level = 5; s.self.learnt = []
    if (of !== 'vua') { const m = w.band.mate(of); m.state = 'theo'; m.order = 'lam'; m.level = 5; m.learnt = [] }
    const men = c.men(of, Math.round(8 / TROOP[of].room))
    s.phase = 'giac'; s.left = 1e6
    for (const t of men) { t.x = c.camp.x + (t.id % 8) - 4; t.z = c.camp.z + 8 }
    const f = s.foes, x = c.camp.x, z = c.camp.z + 22, was = s.killed
    w.army.spawn('bo', 30, x, z, 5); w.army.spawn(HARD, 4, x, z, 5)
    w.army.lure(c.camp.x, c.camp.z + 8, 40, 90)
    c.run(1)
    const f0 = f.n; let sec = 0
    while (sec < 60 && s.troops.length && f.n) { c.run(1, () => { if (of !== 'vua') w.band.mate(of).hp = 1e9; const q = s.works.find(b => b.kind === 'loi')!; q.hp = q.maxHp; for (const b of s.works) b.hp = b.maxHp }); sec++ }
    const left = s.troops.reduce((a, t) => a + t.hp / t.maxHp, 0) / men.length
    rows.push(`${TROOP[of].name.padEnd(22)} felled ${String(s.killed - was).padStart(2)} of ${f0} in ${String(sec).padStart(2)} s, ${String(s.troops.length).padStart(2)} of ${men.length} left, ${Math.round(left * 100)}% health`)
    ok(`${of} can fight`, s.killed - was >= 8, s.killed - was)
  }
  console.log(rows.join('\n'))
}

{ // ---- traits
  const duel = (of: TroopId, kind: FoeKind, set?: (c: ReturnType<typeof city>, t: Troop) => void) => {
    const c = city(13), { s, w } = c
    for (const b of [...s.works]) if (b.kind !== 'loi' && b.kind !== 'binh') { w.grid.clear(b); s.works.splice(s.works.indexOf(b), 1) }
    for (const m of s.mates) m.state = 'xa'
    s.self.down = 1e9; s.self.x = 100; s.self.z = 100
    if (of !== 'vua') { const m = w.band.mate(of); m.state = 'theo'; m.order = 'lam' }
    const [t] = c.men(of, 1); s.phase = 'giac'; set?.(c, t)
    w.army.spawn(kind, 1, t.x, t.z + 4, 0)
    return { c, t, f: s.foes }
  }
  { const { c, t } = duel('tranBinhTrong', 'bo'); t.hp = 1; c.w.troops.hurt(t.seat, 50); ok('gets up once', t.hp > 0 && !!t.up); c.w.troops.hurt(t.seat, 1e6); c.run(0.1); ok('and only once', !c.s.troops.includes(t)); ok('his fall is told', c.evs.some(e => e.t === 'linhNga')) }
  { const { c, t } = duel('yetKieu', 'bo'); let hit = 0; for (let i = 0; i < 400; i++) { t.hp = t.maxHp; c.w.troops.hurt(t.seat, 1); if (t.hp < t.maxHp) hit++ } ok('hard to hit', hit > 200 && hit < 280, hit) }
  { const { c, f } = duel('ngoQuyen', 'khien'); let slow = 0; c.run(6, () => { slow = Math.max(slow, f.slow[0]) }); ok('holds them by the feet', slow > 1, slow.toFixed(1)) }
  { const { c, f } = duel('nguyenHue', 'khien'); let burn = 0; c.run(6, () => { burn = Math.max(burn, f.burn[0]) }); ok('sets on fire', burn > 1, burn.toFixed(1)) }
  { const { c, t } = duel('leLoi', 'bo'); t.hp = 10; t.hurtT = 0; c.s.foes.n = 0; c.run(3); ok('mends himself', t.hp > 18, t.hp.toFixed(0)) }
  { const c = city(13); c.with_('nguyenTrai', 0, 8); const [t] = c.men('nguyenTrai', 1), [o] = c.men('vua', 1); o.x = t.x + 2; o.z = t.z; o.hp = 5; c.s.phase = 'giac'; c.w.army.spawn('bo', 1, t.x + 40, t.z + 40, 0); c.run(4, () => { o.hurtT = 0 }); ok('dresses wounds', o.hp > 15, o.hp.toFixed(0)) }
}

{ // ---- a camp is taken down: the price of those who waited comes back
  const c = city(), { s, sim } = c; s.stock.lua = 40; sim.recruit(c.camp.id, 'vua', 1); sim.recruit(c.camp.id, 'vua', 1); const lua = s.stock.lua
  ok('taken down, those in the line are paid back', sim.sell(c.camp.id) && s.stock.lua === lua + 2 * TROOP.vua.cost.lua!)
}
{ // ---- they are seen and struck, and a save keeps them
  const c = city(), { s, sim } = c; c.men('vua', 6); c.men('trungTrac', 0)
  sim.recruit(c.camp.id, 'vua', 1); sim.recruit(c.camp.id, 'vua', 1); c.run(2)
  const again = new Sim(0, sim.save()), a = again.s
  ok('a save keeps them', a.troops.length === 6 && a.troops[3].of === 'vua' && Math.abs(a.troops[3].x - s.troops[3].x) < 1e-6)
  ok('and those in the line', a.works.find(b => b.kind === 'binh')!.q!.length === 2 && a.works.find(b => b.kind === 'binh')!.qt! > 1)
  for (let i = 0; i < 300; i++) again.step(STEP)
  ok('the game goes on from there', a.troops.length === 7, a.troops.length)
  const old = JSON.parse(sim.save()); delete old.s.troops; for (const b of old.s.works) { delete b.q; delete b.qt }
  const g = new Sim(0, JSON.stringify(old)); for (let i = 0; i < 60; i++) g.step(STEP)
  ok('an older save opens', g.s.troops.length === 0)
}

{ // ---- a friend plays along: his machine shows the same soldiers, and he may train some too
  const c = city(7, 2), { s, w, sim } = c; c.camp.level = 3
  c.with_('leLoi', 10, 30); c.men('leLoi', 10); c.men('vua', 14)
  let far: Far | null = null, bytes = 0
  const home = new Home(sim, { text: m => { const t = JSON.stringify(m); if (m.m === 'world') { const q = JSON.parse(t); far = new Far(q.text, q.time, u => home.take(JSON.parse(JSON.stringify(u)))) } else { bytes += t.length; far?.news(JSON.parse(t)) } }, men: b => far?.men(b), load: () => 0 })
  sim.join(); home.hello()
  const f = far! as Far, both = (sec: number) => { for (let i = 0; i < sec / STEP; i++) { sim.step(STEP); for (const e of sim.drain()) home.hear(e); home.step(STEP); f.step(STEP); f.drain() } }
  both(2); bytes = 0; both(10); console.log(`       standing: ${(bytes / 10240).toFixed(1)} KB a second`)
  ok('he sees all of them', f.s.troops.length === s.troops.length && f.s.troops.length === 24, f.s.troops.length)
  ok('the friend orders one', f.recruit(c.camp.id, 'vua', 1)); both(1)
  ok('and it is in the line on both sides', c.camp.q?.length === 1 && f.s.works.find(b => b.id === c.camp.id)!.q?.length === 1)
  both(6); ok('he comes out on both sides', s.troops.length === 25 && f.s.troops.length === 25 && !f.s.works.find(b => b.id === c.camp.id)!.q!.length, `${s.troops.length} ${f.s.troops.length}`)
  s.phase = 'giac'; w.army.spawn('bo', 120, 10, 50, 10); bytes = 0; both(15); console.log(`       in battle: ${(bytes / 15360).toFixed(1)} KB a second`)
  const off = s.troops.map(t => { const q = f.s.troops.find(o => o.id === t.id); return q ? Math.hypot(q.x - t.x, q.z - t.z) : 99 })
  ok('they stand where they stand', off.length > 0 && Math.max(...off) < 4 && off.reduce((a, b) => a + b, 0) / off.length < 1.2, `mean ${(off.reduce((a, b) => a + b, 0) / off.length).toFixed(2)}, most ${Math.max(...off).toFixed(2)}`)
  ok('the fallen are gone on both sides', f.s.troops.length === s.troops.length, `${s.troops.length} ${f.s.troops.length}`)
}

{ // ---- what a hundred of them cost
  const c = city(7, 3), { s, w } = c; for (const b of c.camps) b.level = 3
  for (const id of HEROES.slice(0, 8)) c.with_(id, Math.sin(s.mates.length) * 20, 30)
  for (const id of ['vua', ...HEROES.slice(0, 8)] as TroopId[]) c.men(id, 10)
  s.phase = 'giac'; s.left = 1e6; w.army.spawn('bo', 1200, 0, 60, 40)
  let ms = 0, worst = 0; const step = w.troops.step.bind(w.troops), n0 = s.troops.length
  w.troops.step = dt => { const t = performance.now(); step(dt); const q = performance.now() - t; ms += q; worst = Math.max(worst, q) }
  c.run(1); ms = worst = 0; c.run(10)
  ok('ninety of them in a battle do not stop the clock', ms / 300 < 1.5, `${n0} men, ${(ms / 300).toFixed(2)} ms a step, worst ${worst.toFixed(1)}`)
}
console.log(bad ? `${bad} FAILED` : 'all good')
process.exitCode = bad ? 1 : 0
