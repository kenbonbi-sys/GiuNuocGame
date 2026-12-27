/** Homelands, chart and post-horses: that everybody stands somewhere sensible, can be walked to, and that riding keeps its rules. */
import { STEP } from '../../src/loa/core/data.ts'
import { HEROES, HALF } from '../../src/loa/core/types.ts'
import { HOMES, PLACES } from '../../src/loa/core/viet.ts'
import { Sim } from '../../src/loa/sim/sim.ts'
import { lairAt } from '../../src/loa/sim/lairs.ts'
import { homeOf, postOf } from '../../src/loa/sim/roads.ts'
import { isOut } from '../../src/loa/sim/roam.ts'
import { sampleCity } from '../../src/loa/city.ts'

let bad = 0
const ok = (n: string, v: unknown, m: unknown = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, m) }
const run = (sim: Sim, sec: number) => { const all: any[] = []; for (let t = 0; t < sec; t += STEP) { sim.w.s.self.hp = sim.w.s.self.maxHp; sim.step(STEP); all.push(...sim.drain()) } return all }
const t0 = performance.now(), sim = new Sim(7), made = performance.now() - t0, { s, w } = sim, me = s.self
ok('a game is made in good time', made < 900, `${made.toFixed(0)} ms, the next in ${(() => { const t = performance.now(); new Sim(8); return (performance.now() - t).toFixed(0) })()} ms`)
const away = HEROES.filter(h => HOMES[h]), spots = away.map(h => ({ h, ...homeOf(w, h)! }))
ok('sixteen wait in the country, four in Cổ Loa', away.length === 16 && HEROES.filter(h => !HOMES[h]).every(h => { const m = s.mates.find(q => q.id === h)!; return Math.abs(m.x) < HALF && Math.abs(m.z) < HALF }))
ok('each on open ground', spots.every(p => w.land.open(p.x, p.z) && w.land.y(p.x, p.z) > 0.4), spots.filter(p => !w.land.open(p.x, p.z)).map(p => p.h).join())
ok('near where the map has them', spots.every(p => { const o = HOMES[p.h]!; const x = (o.lon - 105.87) * 527, z = (21.11 - o.lat) * 554.5; return Math.hypot(p.x - x, p.z - z) < 60 }), Math.max(...spots.map(p => { const o = HOMES[p.h]!; return Math.hypot(p.x - (o.lon - 105.87) * 527, p.z - (21.11 - o.lat) * 554.5) })).toFixed(0))
let near = 1e9; for (const a of spots) for (const b of spots) if (a !== b) near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z)); ok('not on each other\'s feet', near > 20, near.toFixed(0))
const posts = PLACES.filter(p => p.name !== 'Cổ Loa').map(p => ({ n: p.name, ...postOf(w, p.name)! })); ok('every post stands dry', posts.every(p => w.land.open(p.x, p.z)), posts.filter(p => !w.land.open(p.x, p.z)).map(p => p.n).join())
{ let l = 1e9, who = ''; for (const p of [...spots, ...posts.map(q => ({ h: q.n, ...q }))]) { const i = Math.floor(p.x / 64), j = Math.floor(p.z / 64); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = lairAt(w, i + a, j + b); if (q) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < l) { l = d; who = `${p.h} ${q.kind}` } } } } ok('no beasts at the door', l > 22, `${l.toFixed(0)} ${who}`) }
{ // can he be reached on foot? A flood over cells of three units from the south gate of the dikes, as far as Nghệ An; and round Tây Sơn from its coast
  const flood = (sx: number, sz: number, x0: number, x1: number, z0: number, z1: number) => {
    const C = 3, W = Math.ceil((x1 - x0) / C), H = Math.ceil((z1 - z0) / C), m = new Uint8Array(W * H), q = new Int32Array(W * H); let a = 0, b = 0
    const c0 = Math.floor((sz - z0) / C) * W + Math.floor((sx - x0) / C); q[b++] = c0; m[c0] = 1
    while (a < b) { const c = q[a++], i = c % W, j = (c / W) | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = i + u, r = j + v; if (p < 0 || r < 0 || p >= W || r >= H || m[r * W + p]) continue; if (!w.land.open(x0 + (p + 0.5) * C, z0 + (r + 0.5) * C)) { m[r * W + p] = 2; continue } m[r * W + p] = 1; q[b++] = r * W + p } }
    return (x: number, z: number) => m[Math.floor((z - z0) / C) * W + Math.floor((x - x0) / C)] === 1
  }
  const north = flood(20, 30, -420, 420, -160, 900), lost = spots.filter(p => p.z < 880 && !north(p.x, p.z)).map(p => p.h); ok('on foot from Cổ Loa as far as Thanh Hóa', !lost.length, lost.join())
  const south = flood(spots.find(p => p.h === 'leLoi')!.x, spots.find(p => p.h === 'leLoi')!.z, -420, 200, 620, 1420), sn = spots.find(p => p.h === 'maiThucLoan')!; ok('and on to Nghệ An', south(sn.x, sn.z))
}
{ // the chart clears, a place is met, the horse knows the way
  s.left = Infinity; run(sim, 0.5); const k0 = s.known.length; ok('at first only the home land is known', k0 >= 16 && k0 < 60, k0)
  const hoaLu = homeOf(w, 'dinhBoLinh')!
  ok('nobody rides to where he has never been', w.roads.may('Hoa Lư') === 'la' && !sim.ride('Hoa Lư'))
  me.x = hoaLu.x + 5; me.z = hoaLu.z; w.roam.settle(); const e = run(sim, 1)
  ok('coming there tells its name', e.some(q => q.t === 'toiNoi' && q.name === 'Hoa Lư') && s.been.includes('Hoa Lư')); ok('and clears the chart', s.known.length > k0 + 5 && w.roads.knows(hoaLu.x, hoaLu.z), s.known.length)
  ok('nothing grows on his hearth', !s.wilds.some(n => isOut(n) && Math.hypot(n.x - hoaLu.x, n.z - hoaLu.z) < 5))
  const n = w.me.near(); me.x = hoaLu.x + 1; const talk = w.me.near(); ok('he can be spoken to', talk?.kind === 'tuong' && talk.hero === 'dinhBoLinh', JSON.stringify(n?.kind))
  s.stock.rom = 40; w.band.talk('dinhBoLinh'); w.band.talk('dinhBoLinh'); w.band.talk('dinhBoLinh'); const m = w.band.mate('dinhBoLinh'); ok('and comes along', m.state === 'theo', m.state)
  run(sim, 1); const r = run(sim, 0.1); void r
  ok('home by horse, and he with him', sim.ride('') && Math.hypot(me.x, me.z) < 12 && Math.hypot(m.x - me.x, m.z - me.z) < 5); run(sim, 1)
  ok('from the fire back to Hoa Lư', sim.ride('Hoa Lư') && Math.abs(me.z - hoaLu.z) < 80, `${me.x | 0} ${me.z | 0}`); run(sim, 1)
  me.x += 60; ok('away from the post there is no horse', w.roads.may('Dạ Trạch') === 'la' && w.roads.may('Hoa Lư') === 'xa', w.roads.may('Hoa Lư')); ok('but always one home', w.roads.may('') === '')
  w.army.settleIn(0, 'bo', me.x + 5, me.z, 1, 0.5, 0, 0); ok('not with the enemy about', w.roads.may('') === 'giac')
  const two = new Sim(1, sim.save()); ok('a save remembers all of it', two.s.been.includes('Hoa Lư') && two.w.roads.knows(hoaLu.x, hoaLu.z) && two.s.known.length === s.known.length, `${(sim.save().length / 1024).toFixed(0)} KB`)
  const old = JSON.parse(sim.save()); delete old.s.known; delete old.s.been; delete old.s.goal; for (const q of old.s.mates) if (q.state === 'xa') { q.x = 30; q.z = 30 }
  const three = new Sim(1, JSON.stringify(old)), lo = three.s.mates.find(q => q.id === 'leLoi')!; ok('a save of before opens, and Lê Lợi has gone home', Math.hypot(lo.x - homeOf(w, 'leLoi')!.x, lo.z - homeOf(w, 'leLoi')!.z) < 1 && three.s.mates.find(q => q.id === 'dinhBoLinh')!.state === 'theo')
  three.join(); ok('with a friend everybody waits inside', three.s.mates.every(q => Math.abs(q.x) < HALF && Math.abs(q.z) < HALF)); ok('and nobody rides', three.w.roads.may('') === 'chung'); three.leave(); ok('alone again he is home again', Math.hypot(lo.x, lo.z) > 300)
}
{ const c = sampleCity(3), q = c.s.mates.find(m => m.id === 'nguyenHue')!; q.state = 'gap'; q.done = 300; c.w.band.talk('nguyenHue'); ok('Nguyễn Huệ comes as a man of experience', (q.state as string) !== 'theo' || (q.level === 9 && q.points >= 7), `${q.state} ${q.level}`) }
console.log(bad ? `${bad} bad` : 'all good')
