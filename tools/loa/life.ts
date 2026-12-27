/** The living world: the clock, the raids and what is heard of them, the messenger, taxes, the fire going out and being lit again, saves.   node tools/loa/life.ts */
import { STEP, WORK, heart } from '../../src/loa/core/data.ts'
import { AGE, AMBUSH_MOST, BEAT, DAY, GAP, GREAT_BY, LEFT, PRESET, PRESETS, WARN, atWar, danger, gathering, quiet, type Preset, type Raid } from '../../src/loa/core/life.ts'
import { RES, isBoss, type Ev, type Work, type WorkKind } from '../../src/loa/core/types.ts'
import { arm, draw, strength } from '../../src/loa/sim/director.ts'
import { Sim } from '../../src/loa/sim/sim.ts'
import { Far } from '../../src/loa/net/far.ts'
import { Home } from '../../src/loa/net/home.ts'

let bad = 0
const ok = (what: string, v: boolean, note: unknown = '') => { if (!v) bad++; console.log(`${v ? '  ok  ' : ' FAIL '} ${what}${note !== '' ? `: ${note}` : ''}`) }

function world(preset: Preset = 'lapQuoc', seed = 5, fire = 3) {
  const sim = new Sim(seed, undefined, preset), { s, w } = sim, evs: Ev[] = []
  const rich = () => { s.room = 5000; for (const r of RES) s.stock[r] = 4000 }
  const run = (sec: number, till?: () => boolean, each?: () => void) => { for (let i = 0; i < sec / STEP; i++) { each?.(); sim.step(STEP); evs.push(...sim.drain()); if (till?.()) return true } return !till }
  rich(); s.self.x = 0; s.self.z = 8; s.self.tool = 3
  sim.build('loi', 0, 0, 0)
  const L = s.life!, fireOf = () => s.works.find(b => b.kind === 'loi')!
  const set = (l: number) => { fireOf().level = l as 1; fireOf().maxHp = fireOf().hp = WORK.loi.hp[l - 1] }
  set(fire)
  const put = (kind: WorkKind, n: number, r0 = 12) => { const out: Work[] = []; for (let r = r0; r < 60 && out.length < n; r += 2) for (let a = 0; a < 6.28 && out.length < n; a += 0.25) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (!s.open.includes(kind)) s.open.push(kind); rich(); if (w.grid.fits(kind, x, z, 0) && sim.build(kind, x, z, 0)) out.push(s.works[s.works.length - 1]) } return out }
  /** they are here now, so many */
  const come = (size: Raid['size'] = 'nho', men = 20) => { const r = L.raid!; r.size = size; r.ambush = false; r.at = s.time + 0.01; r.foes = [{ kind: 'bo', n: men }]; run(0.2) }
  const said = <T extends Ev['t']>(t: T) => evs.filter(e => e.t === t) as Extract<Ev, { t: T }>[]
  return { sim, s, w, L, evs, run, rich, put, set, come, said, fireOf }
}

{ // ---- the clock
  const c = world(), { s } = c, seen: string[] = []
  let day = 0
  c.run(DAY.sang + DAY.chieu + DAY.dem + DAY.rangDong + 5, undefined, () => { if (seen[seen.length - 1] !== s.phase) seen.push(s.phase); day = s.day })
  ok('morning, dusk, night, dawn and morning again', seen.join(' ') === 'sang chieu dem rangDong sang', seen.join(' ')); ok('and another day', day === 2)
  ok('beats go by themselves', c.said('thue').length === Math.floor(s.time / BEAT), c.said('thue').length); ok('and pay', c.said('thue').every(e => e.n > 0), c.said('thue').map(e => e.n).join(' '))
  ok('nobody comes while there is nothing in their way', !c.L.raid)
}

{ // ---- the director: many raids of one realm that does not grow
  const c = world(), { s, w, L } = c, all: { r: Raid; gap: number; n: number }[] = []
  s.marks.firstDay = 1
  for (let i = 0; i < 1200; i++) { const r = draw(s, w.land.gates); L.count++; L.calm = r.size === 'lon' ? 0 : L.calm + 1; arm(s, r); all.push({ r, gap: (r.at - s.time) / 60, n: strength(r) }); s.time = r.at + 60; const d = DAY.sang + DAY.chieu + DAY.dem + DAY.rangDong, h = s.time % d; s.phase = h < DAY.sang ? 'sang' : h < DAY.sang + DAY.chieu ? 'chieu' : 'dem'; s.t = s.phase === 'sang' ? h : s.phase === 'chieu' ? h - DAY.sang : h - DAY.sang - DAY.chieu }
  const late = all.slice(2), mean = late.reduce((a, q) => a + q.gap, 0) / late.length, share = (k: string) => all.filter(q => q.r.size === k).length / all.length
  ok('never sooner than twelve minutes', Math.min(...late.map(q => q.gap)) >= GAP[0] - 0.01, Math.min(...late.map(q => q.gap)).toFixed(1)); ok('never later than the longest peace and a night', Math.max(...late.map(q => q.gap)) <= GAP[2] + 7, Math.max(...late.map(q => q.gap)).toFixed(1)); ok('about as often as was meant', Math.abs(mean - GAP[1]) < 4, mean.toFixed(1))
  ok('mostly small, now and then great', share('nho') > 0.5 && share('lon') > 0.05 && share('lon') < 0.16, ['nho', 'vua', 'lon'].map(k => `${k} ${(share(k) * 100).toFixed(0)}%`).join(', '))
  let calm = 0, most = 0, twice = 0
  all.forEach((q, i) => { if (q.r.size === 'lon') { if (i && all[i - 1].r.size === 'lon') twice++; calm = 0 } else most = Math.max(most, ++calm) })
  ok('two great ones never follow each other', twice === 0); ok('and none is waited for too long', most <= GREAT_BY, most)
  const A = AGE[2]
  for (const k of ['nho', 'vua', 'lon'] as const) { const q = all.filter(o => o.r.size === k && !o.r.ambush).map(o => o.n); ok(`${k}: within its bounds`, Math.min(...q) >= A.men[k] * 0.74 && Math.max(...q) <= A.men[k] * 1.26 + 2, `${Math.min(...q)}..${Math.max(...q)}`) }
  const half = (from: number) => { const q = all.slice(from, from + 600).filter(o => o.r.size === 'nho' && !o.r.ambush); return q.reduce((a, o) => a + o.n, 0) / q.length }
  ok('time does not make them stronger', Math.abs(half(600) / half(0) - 1) < 0.04, `${half(0).toFixed(1)} then ${half(600).toFixed(1)}`)
  const up = all.filter(q => q.r.ambush); ok('some come unheard of', up.length > 100 && up.length < 320, `${(up.length / 12).toFixed(0)}%`); ok('and those are few', Math.max(...up.map(q => q.n)) <= A.men.vua * AMBUSH_MOST + 1, Math.max(...up.map(q => q.n)))
  const again = world(), r2 = draw(again.s, again.w.land.gates), r1 = draw(world().s, again.w.land.gates); ok('the same world tells the same story', JSON.stringify(r1) === JSON.stringify(r2))
}

{ // ---- what is heard, and who brings it
  const c = world(), { s, L } = c; c.put('chong', 6); c.run(3)
  ok('fire, axe and stakes: somebody will come', !!L.raid && L.raid.stage === 'yen'); ok('and nobody knows', s.forecast.foes.length === 0 && !s.forecast.title)
  const r = L.raid!; r.size = 'lon'; r.ambush = false; r.word = WARN.lon.word[0] * 60; r.hint = 200; r.gates = [0, 1]; r.at = s.time + r.word + r.hint + 2
  c.run(6, () => !!L.rider); ok('a rider sets out from the gate', !!L.rider && L.rider.news === 'tin'); const from = L.rider ? Math.hypot(L.rider.x, L.rider.z) : 0
  let step = 0, last = L.rider ? { ...L.rider } : { x: 0, z: 0 }
  c.run(40, () => c.said('tin').length > 0, () => { if (L.rider) { step = Math.max(step, Math.hypot(L.rider.x - last.x, L.rider.z - last.z)); last = { ...L.rider } } })
  ok('he rides, he does not leap', from > 60 && step < 0.8, `${from.toFixed(0)} away, ${step.toFixed(2)} a step`)
  ok('a rumour: where, not how many', c.said('tin')[0]?.what === 'tin' && s.forecast.gates.length === 1 && s.forecast.foes.length === 0)
  c.run(260, () => c.said('tin').some(e => e.what === 'tuyen')); const e = c.said('tin').find(q => q.what === 'tuyen')
  ok('then the declaration', !!e); ok('a great host is announced eight minutes before', !!e && e.left > 8 * 60, e && (e.left / 60).toFixed(1)); ok('with numbers, more or less', !!e && !e.sure && s.forecast.foes.length > 0 && Math.abs(e.n / strength(L.raid!) - 1) <= 0.26, e && `${e.n} of ${strength(L.raid!)}`)
  c.run(60, () => !L.rider); ok('he rides away again', !L.rider)
  const text = c.sim.save(), b = new Sim(0, text), at = b.s.life!.raid!; ok('a save keeps who is on the way', at.stage === 'tuyen' && at.at === L.raid!.at && b.s.forecast.title === s.forecast.title)
  ok('quiet until then', quiet(s) && !danger(s)); c.run(r.at - s.time + 1); ok('they are here at the hour that was told', atWar(s) && c.said('tran').some(q => q.what === 'den')); ok('and there is danger', danger(s) && !quiet(s))
}

{ // ---- an outpost on their way
  const lead = (fort: boolean) => {
    const c = world(), { s, L, w } = c; c.put('chong', 6); c.run(3)
    const r = L.raid!, g = w.land.gates[0]; r.size = 'vua'; r.ambush = false; r.word = 300; r.hint = 0; r.gates = [g.id]; r.at = s.time + 700
    if (fort) { const d = Math.hypot(g.x, g.z), x = (g.x / d) * 260, z = (g.z / d) * 260; s.works.push({ id: 9999, kind: 'don', level: 2, x, z, turn: 0, hp: 1000, maxHp: 1000, aim: 0, sinceShot: 9, age: 9, hurtT: 9, ruined: false, t: 0 }) }
    c.run(700, () => c.said('tin').length > 0); return c.said('tin')[0]
  }
  const a = lead(false), b = lead(true); ok('an outpost sees them sooner', b.left > a.left + 100, `${a.left.toFixed(0)} s and ${b.left.toFixed(0)} s`); ok('and counts them', b.sure && !a.sure)
}

{ // ---- a fight, by day
  const c = world(), { s, L } = c; c.put('chong', 6); c.run(3); c.come('vua', 24)
  ok('they come ashore', c.run(8, () => s.foes.n > 3)); const n = L.count
  c.run(60, () => !atWar(s), () => { for (let i = 0; i < s.foes.n; i++) c.w.army.hurt(i, 999, 'no', true) })
  ok('beaten', !atWar(s) && c.said('tran').some(e => e.what === 'thang'), c.said('tran').map(e => e.what).join(' ')); ok('it goes into the chronicle', L.log.some(q => q.what === 'thang')); ok('the next one is far off', L.count === n + 1 && L.raid!.at - s.time > 11 * 60, ((L.raid!.at - s.time) / 60).toFixed(0)); ok('there are bodies to bring in, at any hour', s.bodies.length > 5 && gathering(s))
  c.come('nho', 30); c.fireOf().hp = 1e6; for (const b of s.works) b.hp = b.maxHp = 1e6; s.self.down = 1e6
  ok('whoever is not beaten turns back', c.run(300, () => !atWar(s)) && c.said('tran').some(e => e.what === 'thoat'))
}

{ // ---- the dead, and a fight by night
  const c = world(), { s, L } = c; c.put('chong', 6); c.run(3)
  for (let i = 0; i < 10; i++) c.w.dead.fall('bo', 20 + i, 20, 0)
  L.raid!.at = s.time + 1e5; s.t = DAY.sang + 1; s.left = 0.01; c.run(1); ok('dusk', s.phase === 'chieu'); s.left = 0.01; c.run(1); ok('night', s.phase === 'dem')
  ok('the dead get up', c.run(40, () => s.foes.n > 5)); c.run(1); ok('and that is danger too', danger(s) && !atWar(s), L.dead)
  s.left = 0.01; c.run(2); ok('at dawn they burn', c.run(20, () => s.foes.n === 0))
  const q = world(); q.put('chong', 6); q.run(3); q.L.raid!.at = q.s.time + 1e5; q.s.left = 0.01; q.run(1); q.s.left = 0.01; q.run(1)
  ok('a night without bodies is quiet', q.s.phase === 'dem' && quiet(q.s))
}

{ // ---- the fire goes out
  const c = world('lapQuoc', 5, 4), { s, w, L } = c; c.put('chong', 6); const houses = c.put('kho', 3, 16).concat(c.put('lan', 3, 16)); c.run(3); c.come('vua', 40); c.run(6); s.stock.go = 300; s.stock.tien = 1000
  w.town.hurt(c.fireOf().id, 1e9, 0, 0); c.run(0.2)
  ok('it is not the end', s.phase !== 'thua' && !atWar(s)); ok('it is told', c.said('tran').some(e => e.what === 'mat')); ok('they take their share', s.stock.tien === 1000 * LEFT && s.stock.go === 300 * LEFT, `${s.stock.go} ${s.stock.tien}`); ok('houses fell', houses.filter(b => b.ruined).length === 4, houses.filter(b => b.ruined).length)
  ok('then a long peace', L.raid!.at - s.time > 40 * 60, ((L.raid!.at - s.time) / 60).toFixed(0)); ok('and the next are few', L.raid!.size === 'nho')
  c.run(30, () => s.foes.n === 0); s.self.x = 0; s.self.z = 7; for (const r of RES) s.stock[r] = 0; s.stock.go = 10; s.stock.da = 10
  const near = w.me.near(); ok('whoever stands there may light it again', near?.kind === 'sua', near?.say); ok('for a handful of sticks', c.sim.use() && heart(s) === 3, `fire ${heart(s)}`); c.run(BEAT + 5); ok('and life goes on', c.said('thue').length > 0)
  // everything is gone, not once but again and again, and still one can begin anew
  const h = world('bienAi', 9, 1); h.put('chong', 6); h.run(3)
  for (let i = 0; i < 6; i++) {
    for (const b of [...h.s.works]) if (b.kind !== 'loi') h.w.town.hurt(b.id, 1e9, 0, 0)
    h.w.town.hurt(h.fireOf().id, 1e9, 0, 0); for (const r of RES) h.s.stock[r] = 0
    const at = h.L.raid!.at - h.s.time; h.run(900); if (i === 0) ok('nobody marches on cold ashes', Math.abs(h.L.raid!.at - h.s.time - at) < 2 && !atWar(h.s))
    h.s.stock.go = 6; h.s.stock.da = 4; h.s.self.x = 0; h.s.self.z = 7; h.s.self.down = 0; if (!h.sim.use()) break
  }
  ok('a world is never lost', h.s.phase !== 'thua' && heart(h.s) === 1, `${h.s.phase}, fire ${heart(h.s)}`)
  h.s.works.splice(h.s.works.indexOf(h.fireOf()), 1); for (const r of RES) h.s.stock[r] = 9; ok('not even with nothing left at all', h.w.me.near()?.kind === 'nhom' && h.sim.use() && heart(h.s) === 1)
}

{ // ---- a greater fire
  const c = world('lapQuoc', 5, 2), { s, L, sim } = c; c.put('chong', 6); c.run(3); c.rich()
  ok('it is raised', sim.raise(c.fireOf().id) && heart(s) === 3); ok('and that is heard of', L.trial === 3 && L.raid!.size === 'lon'); c.rich(); ok('no higher before they are beaten', !sim.raise(c.fireOf().id) && heart(s) === 3)
  c.run(60, () => c.said('tin').length > 0); ok('they say so at once', c.said('tin')[0]?.what === 'tuyen' && c.said('tin')[0].left > 9 * 60, c.said('tin')[0] && (c.said('tin')[0].left / 60).toFixed(1)); ok('and somebody leads them', L.raid!.foes.some(q => isBoss(q.kind)))
  c.come('lon', 10); c.run(60, () => !atWar(s), () => { for (let i = 0; i < s.foes.n; i++) c.w.army.hurt(i, 1e6, 'no', true) }); c.rich(); ok('beaten: the way is free', L.trial === 0 && sim.raise(c.fireOf().id) && heart(s) === 4)
}

{ // ---- the horn, and the kinds of worlds
  const c = world(), { s, L, sim } = c; c.put('chong', 6); c.run(3); L.raid!.at = s.time + 2400
  ok('the horn calls them', sim.horn() && L.raid!.stage === 'tuyen' && L.raid!.at - s.time < 50); ok('and is paid for', s.report.early > 0.5, s.report.early.toFixed(2)); ok('they come', c.run(60, () => atWar(s)))
  const freq = (p: Preset) => { const q = world(p); let t = 0; for (let i = 0; i < 200; i++) { const r = draw(q.s, q.w.land.gates); q.L.count++; q.L.calm = r.size === 'lon' ? 0 : q.L.calm + 1; if (i > 1) t += (r.at - q.s.time) / 60 } return t / 198 }
  const f = Object.fromEntries(PRESETS.map(p => [p, freq(p)])); ok('a quiet land is quieter, a border is not', f.thaiBinh > f.lapQuoc * 1.6 && f.bienAi < f.lapQuoc * 0.7, PRESETS.map(p => `${PRESET[p].name} ${f[p].toFixed(0)} min`).join(', '))
}
{ // ---- a friend in the living world: his machine knows what ours knows, and joins in the middle of a fight
  const c = world(), { s, sim, L } = c; c.put('chong', 6); c.run(3)
  let far: Far | null = null
  const home = new Home(sim, { text: m => { const t = JSON.stringify(m); if (m.m === 'world') { const q = JSON.parse(t); far = new Far(q.text, q.time, u => home.take(JSON.parse(JSON.stringify(u)))) } else far?.news(JSON.parse(t)) }, men: b => far?.men(b), load: () => 0 })
  L.raid!.at = s.time + 0.5; c.run(1); ok('a fight is on', atWar(s)); sim.join(); home.hello(); const f = far! as Far
  const heard: string[] = [], both = (sec: number, till?: () => boolean) => { for (let i = 0; i < sec / STEP; i++) { sim.step(STEP); for (const e of sim.drain()) home.hear(e); home.step(STEP); f.step(STEP); for (const e of f.drain()) heard.push(e.t); if (till?.()) return true } return !till }
  ok('he comes into the middle of it', atWar(f.s) && f.s.forecast.title === s.forecast.title); both(2)
  both(120, () => { for (let i = 0; i < s.foes.n; i++) c.w.army.hurt(i, 1e6, 'no', true); return !atWar(s) }); both(1); ok('and sees the end of it', !atWar(f.s) && quiet(f.s) && heard.includes('tran'))
  L.raid!.ambush = false; L.raid!.hint = 0; L.raid!.word = 300; L.raid!.at = s.time + 301; let near = false; both(40, () => { const r = f.s.life!.rider; if (r && Math.hypot(r.x, r.z) < 20) near = true; return heard.includes('tin') })
  ok('the messenger rides past him as well', near && heard.includes('tin') && f.s.forecast.title === s.forecast.title && Math.abs((f.s.life!.raid!.at - f.s.time) - (L.raid!.at - s.time)) < 0.7)
  c.w.town.hurt(c.fireOf().id, 1e9, 0, 0); both(1); ok('the fire goes out on both sides, and it is no end', f.s.phase !== 'thua' && !f.s.works.some(b => b.kind === 'loi' && !b.ruined))
}
{ // ---- the story knows nothing of all this
  const s = new Sim(3).s; ok('the ten days have no such life', s.life === undefined && s.left === Infinity && s.forecast.foes.length > 0)
}
console.log(bad ? `${bad} FAILED` : 'all good')
process.exitCode = bad ? 1 : 0
