// The town by itself: prices, building, falling, crafting, trading, regrowth, and villagers at work on the real land.
//   node tools/loa/town.ts [seed]          all checks
// The real grid is used when it is there, otherwise a plain one made here. Foes are points put down by the test.
import { existsSync } from 'node:fs'
import { Rng } from '../../src/core/math.ts'
import { NODE, PRICE, ROOM, ROOM_KHO, SELF, STEP, WORK } from '../../src/loa/core/data.ts'
import { CELL, HALF, HEROES, N, RES, type Body, type Ev, type FoeKind, type Mate, type Res, type State, type Stat, type Stock, type Wild, type Work, type WorkKind, type World } from '../../src/loa/core/types.ts'
import { makeLand } from '../../src/loa/sim/land.ts'
import { makeDead } from '../../src/loa/sim/dead.ts'
import { cellLine, makeTown, repairPrice } from '../../src/loa/sim/town.ts'
import { alone } from './alone.ts'

const seed = +(process.argv[2] ?? 1)
let bad = 0, good = 0
const ok = (what: string, yes: unknown, got: unknown = '') => { if (yes) good++; else bad++; console.log(yes ? '  ok  ' : ' FAIL ', what, got === '' ? '' : `(${got})`) }
const head = (t: string) => console.log(`\n${t}`)

type MakeGrid = (w: World) => World['grid']
const own: MakeGrid = w => {
  const at = new Int32Array(N * N).fill(-1), cx = (x: number) => Math.floor((x + HALF) / CELL), wx = (c: number) => (c + 0.5) * CELL - HALF
  const cover = (kind: WorkKind, x: number, z: number, turn: number) => {
    const i = WORK[kind], a = turn & 1 ? i.d : i.w, b = turn & 1 ? i.w : i.d
    const x0 = Math.round((x + HALF) / CELL - a / 2), z0 = Math.round((z + HALF) / CELL - b / 2), cells: number[] = []
    for (let q = 0; q < b; q++) for (let p = 0; p < a; p++) if (x0 + p >= 0 && z0 + q >= 0 && x0 + p < N && z0 + q < N) cells.push((z0 + q) * N + x0 + p)
    return { x: (x0 + a / 2) * CELL - HALF, z: (z0 + b / 2) * CELL - HALF, cells }
  }
  // the bigger wild things push back, and so do buildings that are not flat and not a gate
  const free = (x: number, z: number, r: number) => {
    if (!w.land.open(x, z)) return false
    for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      const id = at[cx(z + b) * N + cx(x + a)]
      if (id >= 0) { const k = w.town.get(id)?.kind; if (k && k !== 'cong' && !WORK[k].flat) return false }
    }
    for (const n of near(x, z)) if (n.left > 0 && NODE[n.kind].solid && Math.hypot(n.x - x, n.z - z) < NODE[n.kind].solid + r) return false
    return true
  }
  const box = new Map<number, Wild[]>()
  for (const n of w.s.wilds) for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const c = (cx(n.z) + q) * N + cx(n.x) + p; if (!box.has(c)) box.set(c, []); box.get(c)!.push(n) }
  const near = (x: number, z: number) => box.get(cx(z) * N + cx(x)) ?? []
  return {
    at, cx, cz: cx, wx, wz: wx, cover,
    fits(kind, x, z, turn) { const c = cover(kind, x, z, turn); return c.cells.every(q => at[q] < 0 && w.land.open(wx(q % N), wx(q / N | 0)) && !near(wx(q % N), wx(q / N | 0)).some(n => n.left > 0 && NODE[n.kind].solid && cx(n.x) === q % N && cx(n.z) === (q / N | 0))) },
    put(b) { for (const c of cover(b.kind, b.x, b.z, b.turn).cells) at[c] = b.id },
    clear(b) { for (const c of cover(b.kind, b.x, b.z, b.turn).cells) if (at[c] === b.id) at[c] = -1 },
    step() {}, flow() {},
    walk(p, dx, dz, r) {
      if (free(p.x + dx, p.z + dz, r) || !free(p.x, p.z, r)) { p.x += dx; p.z += dz } else if (free(p.x + dx, p.z, r)) p.x += dx; else if (free(p.x, p.z + dz, r)) p.z += dz
      // round trees: out of the circle
      for (const n of near(p.x, p.z)) if (n.left > 0 && NODE[n.kind].solid) { const d = Math.hypot(p.x - n.x, p.z - n.z), l = NODE[n.kind].solid + r; if (d < l + 0.05 && d > 0.01) { const a = Math.sign(dx * (p.z - n.z) - dz * (p.x - n.x)) || 1; const v = Math.hypot(dx, dz) * 0.6; p.x += -(p.z - n.z) / d * v * -a; p.z += (p.x - n.x) / d * v * -a } }
    },
    clearWay: () => true,
  }
}
const real = existsSync(new URL('../../src/loa/sim/grid.ts', import.meta.url)) && !process.argv.includes('mock')
const makeGrid: MakeGrid = real ? ((await import('../../src/loa/sim/grid.ts' as string)) as { makeGrid: MakeGrid }).makeGrid : own
console.log(`land ${seed}, ${real ? 'the real grid' : 'a plain grid of the test'}`)

function world(of = seed) {
  const evs: Ev[] = [], foes: { x: number; z: number }[] = [], stats: Partial<Record<Stat, number>> = {}
  const made = makeLand(of)
  const s: State = {
    seed: of, phase: 'sang', day: 1, endless: false, t: 0, left: 150, length: 150, time: 0, stock: Object.fromEntries(RES.map(r => [r, 0])) as Stock, room: ROOM,
    self: { x: 0, y: 0, z: 6, face: 0, speed: 0, hp: SELF.hp, maxHp: SELF.hp, down: 0, dash: 0, dashCd: 0, weapon: 'tay', owned: ['tay'], tool: 0, who: 0, work: -1, sinceShot: 9, hurtT: 9, level: 1, xp: 0, points: 0, learnt: [], keys: ['', '', ''], cds: {}, load: [] },
    pals: [], cut: {}, dens: {}, lairs: [], known: [], been: [], goal: null, mates: HEROES.map((id): Mate => ({ id, state: 'xa', done: 0, level: 1, xp: 0, points: 0, learnt: [], order: 'theo', postX: 0, postZ: 0, x: 100, y: 0, z: 100, face: 0, speed: 0, hp: 100, maxHp: 100, cd: 0, hitT: 9, hurtT: 9, skillT: 9 })),
    seats: 2, folk: [], troops: [], wilds: made.wilds, works: [], foes: { n: 0, cap: 0 } as State['foes'], chiefs: [], bodies: [], forecast: { day: 1, title: '', foes: [], gates: [], boss: null }, toCome: 0, killed: 0,
    report: { day: 1, killed: 0, gathered: 0, rose: 0, coins: 0, xp: 0, quiet: false, early: 0 }, open: ['loi'], marks: {},
  }
  const w = alone({ s, rng: new Rng(3), land: made.land, input: { mx: 0, mz: 0, aimX: 0, aimZ: 0, hasAim: false, fire: false }, say: (e: Ev) => { evs.push(e) } } as unknown as World)
  const nearest = (x: number, z: number, r: number) => { let b = -1, bd = r; foes.forEach((f, i) => { const d = Math.hypot(f.x - x, f.z - z); if (d <= bd) { bd = d; b = i } }); return b }
  w.army = { nearest, count: (x: number, z: number, r: number) => foes.filter(f => Math.hypot(f.x - x, f.z - z) <= r).length, each() {}, row: () => -1 } as unknown as World['army']
  w.me = { stat: (k: Stat, base: number) => base * (stats[k] ?? 1), xp() {} } as unknown as World['me']
  w.days = {} as unknown as World['days']
  w.grid = makeGrid(w); w.dead = makeDead(w); w.town = makeTown(w)
  const pace = { sum: 0, peak: 0, n: 0 }
  const run = (sec: number, each?: () => void) => {
    for (let i = 0; i < sec / STEP; i++) {
      s.time += STEP; s.t += STEP; w.grid.step(STEP)
      const a = performance.now(); w.town.step(STEP)
      const d = performance.now() - a; pace.sum += d; pace.n++; if (d > pace.peak) pace.peak = d
      w.dead.step(STEP); each?.()
    }
  }
  const rich = (n = 999) => { for (const r of RES) s.stock[r] = n }
  const take = () => evs.splice(0)
  return { w, s, t: w.town, pace, evs, foes, stats, run, rich, take }
}
const has = (l: Ev[], t: Ev['t']) => l.some(e => e.t === t)
const why = (l: Ev[]) => { const e = l.findLast(q => q.t === 'khong'); return e?.t === 'khong' ? e.why : '' }
/** a free place for a building, spiralling out from a point */
const spot = (w: World, kind: WorkKind, x: number, z: number, turn = 0) => { for (let r = 0; r < 40; r += 2) for (let a = 0; a < 6.3; a += r ? 2 / r : 7) { const p = x + Math.sin(a) * r, q = z + Math.cos(a) * r; if (w.grid.fits(kind, p, q, turn)) return { x: p, z: q } } throw new Error(`no place for ${kind}`) }
const raiseHeart = (g: ReturnType<typeof world>, l: number) => { const h = g.s.works.find(b => b.kind === 'loi')!; while (h.level < l) { g.rich(9999); if (!g.t.raise(h.id)) throw new Error('heart') } }

// ------------------------------------------------------------------
head('the first fire and the first axe')
{
  const g = world(), { s, t } = g
  g.run(1)
  ok('no villager before the fire', s.folk.length === 0)
  ok('too poor for a fire', !t.build('loi', 0, 0, 0) && why(g.take()) === 'thieu')
  ok('lack says what is missing', JSON.stringify(t.lack({ go: 6, da: 4 })) === '{"go":6,"da":4}')
  const w0 = s.wilds.find(n => n.kind === 'canh')!, before = w0.left
  const n = t.chop(w0.id, 1, true)
  ok('a dry branch gives wood', n === NODE.canh.per && s.stock.go === n && w0.left === before - n, n)
  ok('an empty one waits a day', w0.left === 0 ? w0.back === NODE.canh.back : true)
  const tree = s.wilds.find(q => q.kind === 'cay')!
  g.take(); ok('a tree is too hard for bare hands', t.chop(tree.id, 1, true) === 0 && has(g.take(), 'cung'))
  ok('a fire away from the middle', (s.stock.go = 30, s.stock.da = 30, !t.build('loi', 20, 0, 0)))
  ok('nothing else before it', !t.build('luy', 12, 0, 0) && why(g.take()) === 'khac')
  s.self.x = 1; s.self.z = 1
  ok('the fire', t.build('loi', 0, 0, 0) && s.stock.go === 24 && s.stock.da === 26)
  const e = g.take()
  ok('says xay and moKhoa', has(e, 'xay') && e.filter(q => q.t === 'moKhoa').length === 4, e.filter(q => q.t === 'moKhoa').map(q => (q as { kind: string }).kind).join(' '))
  ok('no second fire', !t.build('loi', 0, 0, 0) && !t.can('loi'))
  ok('one helper', (g.run(0.1), s.folk.length === 1))
  s.self.x = 30; ok('the axe is made by the fire', !t.craft('dungCu') && why(g.take()) === 'xa')
  s.self.x = 6; ok('the first axe', t.craft('dungCu') && s.self.tool === 1 && s.self.weapon === 'riu' && has(g.take(), 'dungCu'))
  ok('now the tree gives', t.chop(tree.id, 1, true) === 2)
  g.stats.gom = 1.5; ok('more with the skill for it', t.chop(tree.id, 1, true) === 3 && t.chop(tree.id, 1, false) === 2); g.stats.gom = 1
  ok('the second needs a workshop', !t.craft('dungCu'))
  s.stock.tre = 10; s.stock.rom = 6
  ok('a crossbow by the fire', t.craft('no') && s.self.weapon === 'no' && s.stock.tre === 0 && !t.craft('no'))
  s.stock.go = s.room; const left = tree.left
  ok('a full store wastes nothing', t.chop(tree.id, 1, true) === 0 && tree.left === left)
  t.gain('go', 50); t.gain('tien', 5000); ok('room holds goods, not coins', s.stock.go === ROOM && s.stock.tien === 5000)
}

head('walls, gates, levels')
{
  const g = world(), { s, t, w } = g
  g.rich(); t.build('loi', 0, 0, 0)
  for (const [a, b, c, d] of [[0, 0, 7, 3], [0, 0, -3, 7], [4, 4, 4, 4], [9, 2, 2, 2]]) {
    const l = cellLine(a + 20, b + 20, c + 20, d + 20)
    let tight = true
    for (let i = 1; i < l.length; i++) if (Math.abs(l[i] % N - l[i - 1] % N) + Math.abs((l[i] / N | 0) - (l[i - 1] / N | 0)) !== 1) tight = false
    ok(`line ${a},${b} to ${c},${d} has no holes and arrives`, tight && l.length === Math.abs(c - a) + Math.abs(d - b) + 1 && l.at(-1) === (d + 20) * N + c + 20)
  }
  s.stock.tre = 11; g.take()
  const n = t.line('luy', -10, 12, 10, 12)
  ok('only as many as can be paid', n === 5 && s.stock.tre === 1 && why(g.take()) === 'thieu', n)
  s.stock.tre = 100
  s.self.x = 5.2; s.self.z = 13
  const m = t.line('luy', -10, 12, 10, 12), all = s.works.filter(b => b.kind === 'luy')
  ok('the rest later, those standing are left alone', m === 6 && all.length === 11 && all.every(b => b.level === 1), m)
  ok('whoever stood there steps aside', Math.abs(s.self.z - 13) >= 1, `${s.self.x} ${s.self.z}`)
  s.self.z = 6; raiseHeart(g, 3); g.rich(500)
  const up = t.line('luy', -10, 12, 10, 12)
  ok('the same line again lays rammed earth', up === 11 && all.every(b => b.level === 2 && b.hp === 260), up)
  ok('not the third level yet', t.line('luy', -10, 12, 10, 12) === 0 && !t.raise(all[0].id))
  g.stats.luyMau = 1.5; g.run(1.2)
  ok('stronger walls at once', all.every(b => b.maxHp === 390 && b.hp === 390), all[0].maxHp)
  g.stats.giaXay = 0.8; ok('cheaper', t.price('cong', 1).tre === 8 && t.price('luy', 1).tre === 2, JSON.stringify(t.price('cong', 1)))
  g.stats.giaXay = 1
  const p = spot(w, 'kho', 14, -14), before = s.room
  ok('a storehouse gives room', t.build('kho', p.x, p.z, 0) && before === ROOM && s.room === ROOM + ROOM_KHO, s.room)
  const k = s.works.at(-1)!
  ok('raised it gives more', t.raise(k.id) && s.room === ROOM + 2 * ROOM_KHO)
  g.rich(100); ok('taken down it gives back a share', t.sell(k.id) && s.stock.go === Math.min(100 + Math.floor(56 * 0.6), Math.max(100, ROOM)) && s.room === ROOM && w.grid.at[w.grid.cz(p.z) * N + w.grid.cx(p.x)] < 0, s.stock.go)
  ok('the heart is not for sale', !t.sell(s.works[0].id))
  const wk = spot(w, 'xuong', -16, -12); g.rich()
  ok('a workshop', t.build('xuong', wk.x, wk.z, 1) && !t.can('xuong'))
  ok('only one', !t.build('xuong', wk.x + 20, wk.z, 1) && why(g.take()) === 'day')
  ok('the bronze axe', t.craft('dungCu') && t.craft('dungCu') && s.self.tool === 2 && !t.craft('dungCu'))
}

head('blows, ruins, mending, the end')
{
  const g = world(), { s, t, w } = g
  g.rich(); t.build('loi', 0, 0, 0); raiseHeart(g, 3); g.rich()
  const p = spot(w, 'choiNo', 14, 8)
  t.build('choiNo', p.x, p.z, 0)
  const b = s.works.at(-1)!
  g.take()
  let fell = false
  for (let i = 0; i < 60 && !fell; i++) { fell = t.hurt(b.id, 2, b.x + 9, b.z); s.time += STEP }
  const thuds = g.take().filter(e => e.t === 'danhNha')
  ok('many blows, few reports', thuds.length >= 6 && thuds.length <= 8, `${thuds.length} for 60`)
  ok('mending costs in proportion', JSON.stringify(repairPrice(w, b)) === JSON.stringify({ go: 2, tre: 4 }), JSON.stringify(repairPrice(w, b)))
  ok('mended', t.repair(b.id) && b.hp === b.maxHp && has(g.take(), 'sua') && !t.repair(b.id))
  ok('falls', t.hurt(b.id, 1000, 0, 0) && b.ruined && s.works.includes(b) && w.grid.at[w.grid.cz(b.z) * N + w.grid.cx(b.x)] < 0 && has(g.take(), 'sapNha'))
  ok('a ruin is hurt no more', !t.hurt(b.id, 10, 0, 0))
  const had = s.stock.tre
  ok('stands again for half', t.repair(b.id) && !b.ruined && had - s.stock.tre === 8 && w.grid.at[w.grid.cz(b.z) * N + w.grid.cx(b.x)] === b.id, had - s.stock.tre)
  t.hurt(b.id, 1000, 0, 0)
  ok('something else over the ruin', t.build('thieu', b.x, b.z, 0) && !s.works.includes(b))
  t.line('luy', -4, 14, -4, 14); const l = s.works.at(-1)!
  ok('a wall leaves nothing', l.kind === 'luy' && t.hurt(l.id, 999, 0, 0) && !s.works.includes(l) && t.get(l.id) === null)
  g.take(); ok('the heart falls: lost', t.hurt(s.works[0].id, 1e6, 0, 0) && (s.phase as string) === 'thua' && has(g.take(), 'pha'))
  ok('nothing is built any more', !t.build('luy', 12, 12, 0))
}

head('market and forge')
{
  const g = world(), { s, t, w } = g
  g.rich(); t.build('loi', 0, 0, 0)
  ok('no market, no trade', !t.trade('go', 10))
  raiseHeart(g, 4); g.rich(500); s.stock.go = 50
  const p = spot(w, 'cho', 16, 0); ok('a market', t.build('cho', p.x, p.z, 0))
  s.stock.tien = 100; s.stock.go = 50
  ok('buys', t.trade('go', 10) && s.stock.go === 60 && s.stock.tien === 100 - 10 * PRICE.go!)
  ok('sells for a third', t.trade('go', -30) && s.stock.go === 30 && s.stock.tien === 100, s.stock.tien)
  g.rich(200); ok('a better one', t.raise(s.works.at(-1)!.id)); s.stock.tien = 0; s.stock.dong = 100
  ok('for half at level 2', t.trade('dong', -10) && s.stock.tien === 15, s.stock.tien)
  s.stock.go = s.room - 3; s.stock.tien = 50; ok('no more than there is room', t.trade('go', 10) && s.stock.go === s.room && s.stock.tien === 47)
  g.rich(500); ok('no forge, no repeating crossbow', !t.craft('lienChau'))
  const f = spot(w, 'loRen', -16, 0); t.build('loRen', f.x, f.z, 0)
  ok('with it', t.craft('lienChau') && s.self.weapon === 'lienChau' && has(g.take(), 'vuKhi') && !t.craft('hoaHo'))
}

head('dawn')
{
  const g = world(), { s, t, w } = g
  g.rich(); t.build('loi', 0, 0, 0); raiseHeart(g, 2); g.rich(60)
  const p = spot(w, 'ruong', 14, 14); ok('a field', t.build('ruong', p.x, p.z, 0))
  s.stock.lua = 0; s.self.tool = 1
  const tree = s.wilds.find(n => n.kind === 'cay')!; tree.left = 1; t.chop(tree.id, 1, true)
  g.run(400); s.stock.lua = 0; g.take(); t.dawn()
  ok('eight rice from a ripe field', s.stock.lua === 8 && has(g.take(), 'thuLua'), s.stock.lua)
  t.dawn(); ok('a tree needs three days', tree.left === 0 && (t.dawn(), tree.left === tree.max))
}

// ------------------------------------------------------------------
head('villagers: five minutes of a morning')
const walls = (g: ReturnType<typeof world>, gate: boolean) => {
  // a ring of bamboo, with a gate toward +z or none at all
  const R = gate ? 28 : 20; g.s.stock.tre = 9999
  if (gate) { g.s.stock.go = 99; if (!g.t.build('cong', 0, R, 0)) console.log('   no gate at', R) }
  g.t.line('luy', -R, R, R, R); g.s.stock.tre = 9999; g.t.line('luy', R, R, R, -R); g.s.stock.tre = 9999; g.t.line('luy', R, -R, -R, -R); g.s.stock.tre = 9999; g.t.line('luy', -R, -R, -R, R)
}
function morning(name: string, huts: number, tool: 0 | 1 | 2 | 3, ring: '' | 'gate' | 'shut', of = seed, sec = 300) {
  const g = world(of), { s, t, w } = g
  g.rich(9999); t.build('loi', 0, 0, 0)
  if (huts) raiseHeart(g, 2)
  g.rich(9999)
  for (let i = 0; i < huts; i++) { const p = spot(w, 'lan', Math.sin(i * 1.3 + 1) * 15, Math.cos(i * 1.3 + 1) * 15); t.build('lan', p.x, p.z, (i % 4) as 0) }
  if (ring) walls(g, ring === 'gate')
  g.s.self.tool = tool
  for (const r of RES) s.stock[r] = 0
  s.room = 1e9; const kho = spot(w, 'kho', -14, 14); g.rich(99); t.build('kho', kho.x, kho.z, 0); for (const r of RES) s.stock[r] = 0
  g.take()
  const got = {} as Record<Res, number>, idle = new Map<number, number>(), was = new Map<number, { x: number; z: number; t: number }>()
  let stuck = 0, nan = 0, worst = 0, climbs = 0, trips = 0, most = 0
  g.pace.sum = g.pace.n = g.pace.peak = 0
  g.run(sec, () => {
    for (const e of g.take()) if (e.t === 'gop') { got[e.res] = (got[e.res] ?? 0) + e.n; trips++; most = Math.max(most, e.n) }
    for (const f of s.folk) {
      if (!Number.isFinite(f.x + f.y + f.z + f.face + f.speed)) nan++
      if (f.y > w.land.y(f.x, f.z) + 1.5) climbs++
      if (f.state === 'ranh') idle.set(f.id, (idle.get(f.id) ?? 0) + STEP)
      const p = was.get(f.id)
      if (!p || Math.hypot(p.x - f.x, p.z - f.z) > 0.8 || f.state === 'lam' || f.state === 'ranh') was.set(f.id, { x: f.x, z: f.z, t: s.time })
      else { const d = s.time - p.t; if (d > worst) worst = d; if (d > 5 && d < 5 + STEP * 1.5) { stuck++; console.log(`   stuck: ${f.state} ${f.job} at ${f.x.toFixed(1)}, ${f.z.toFixed(1)} for ${f.target}`) } }
      // goods used up as a player would
      for (const r of ['go', 'tre', 'rom', 'da', 'lua', 'dong', 'sat'] as Res[]) if (s.stock[r] > 90) s.stock[r] = 20
    }
  })
  const min = sec / 60
  console.log(`   ${name}: ${s.folk.length} villagers, ${trips} loads, up to ${most} each; a minute: ${Object.entries(got).map(([r, n]) => `${r} ${(n / min).toFixed(1)}`).join(', ')}; idle ${([...idle.values()].reduce((a, b) => a + b, 0) / s.folk.length / sec * 100).toFixed(0)}%, longest standstill ${worst.toFixed(1)} s, on ladders ${(climbs * STEP).toFixed(0)} s, ${(g.pace.sum / g.pace.n).toFixed(3)} ms a step, ${g.pace.peak.toFixed(1)} at most`)
  ok('no NaN, nobody stuck', !nan && !stuck, `${nan}, ${stuck}`)
  ok('loads of six to ten', most <= 10 && trips > 0, most)
  if (ring === 'shut') ok('shut in without a gate they do not starve', trips > sec / 60 * s.folk.length, trips)
  return { g, got, trips }
}
morning('one alone, bare hands', 0, 0, '')
morning('two huts, stone axe', 2, 1, '')
morning('two huts, a ring with a gate', 2, 1, 'gate')
morning('two huts, a ring without a gate', 2, 1, 'shut')
morning('eight huts, iron axe', 8, 3, 'gate', seed, 200)
for (const q of [2, 3, 4, 5, 6]) morning(`land ${q}`, 3, 2, 'gate', q, 150)

head('villagers and bodies')
{
  const g = world(), { s, t, w } = g
  g.rich(9999); t.build('loi', 0, 0, 0); raiseHeart(g, 2); g.rich(9999)
  for (let i = 0; i < 3; i++) { const p = spot(w, 'lan', Math.sin(i * 2) * 14, Math.cos(i * 2) * 14); t.build('lan', p.x, p.z, 0) }
  const p = spot(w, 'thieu', 0, 16); t.build('thieu', p.x, p.z, 0)
  g.rich(50)
  const lay = (n: number, r0: number, r1: number) => { for (let i = 0; i < n;) { const a = w.rng.range(0, 6.28), r = w.rng.range(r0, r1), x = Math.sin(a) * r, z = Math.cos(a) * r; if (w.land.open(x, z) && w.grid.at[w.grid.cz(z) * N + w.grid.cx(x)] < 0) { w.dead.fall('bo' as FoeKind, x, z, 0); i++ } } }
  lay(40, 12, 45); g.run(2); g.take()
  s.phase = 'chieu'; s.t = 0; s.left = s.length = 50; const coins = s.stock.tien
  let both = 0, said = -1
  g.run(50, () => { if (process.argv.includes('log') && Math.floor(s.t / 3) !== said) { said = Math.floor(s.t / 3); console.log('   ', s.t.toFixed(0), s.folk.map(f => `${f.state}/${f.job}/${f.carry ?? ''}${f.load || ''} ${Math.hypot(f.x, f.z).toFixed(0)}`).join(' | ')) } const seen = new Map<number, number>(); for (const f of s.folk) if (f.job === 'xac' && f.state === 'di') seen.set(f.target, (seen.get(f.target) ?? 0) + 1); for (const n of seen.values()) if (n > 1) both++ })
  const e = g.take()
  console.log(`   ${s.folk.length} villagers in 50 s: ${40 - s.bodies.length} of 40 bodies brought in, ${s.stock.tien - coins} coins, ${e.filter(q => q.t === 'xacThieu').length} trips`)
  ok('bodies come to the fire and pay', s.bodies.length < 26 && s.stock.tien > coins)
  ok('no two for the same body', both === 0, both)
  ok('a carried body goes with its bearer', s.bodies.filter((b: Body) => b.by === 2).every((b: Body) => s.folk.some(f => Math.hypot(f.x - b.x, f.z - b.z) < 0.01)))
  s.bodies.length = 0

  // a late day: fifty villagers, a big town, a field full of bodies
  {
    const g = world(3), { s, t, w } = g
    g.rich(99999); t.build('loi', 0, 0, 0); raiseHeart(g, 5); g.rich(99999); s.room = 1e9
    for (let i = 0; i < 8; i++) { const p = spot(w, 'lan', Math.sin(i * 0.78) * 17, Math.cos(i * 0.78) * 17); t.build('lan', p.x, p.z, (i % 4) as 0); const b = s.works.at(-1)!; g.rich(9999); t.raise(b.id); g.rich(9999); t.raise(b.id) }
    walls(g, true); g.rich(9999)
    for (let i = 0; i < 3; i++) { const p = spot(w, 'thieu', Math.sin(i * 2.1) * 24, Math.cos(i * 2.1) * 24); t.build('thieu', p.x, p.z, 0) }
    for (let i = 0; i < 700;) { const a = w.rng.range(0, 6.28), r = w.rng.range(29, 60), x = Math.sin(a) * r, z = Math.cos(a) * r; if (w.land.open(x, z) && w.grid.at[w.grid.cz(z) * N + w.grid.cx(x)] < 0) { w.dead.fall('bo' as FoeKind, x, z, 0); i++ } }
    g.run(20); s.phase = 'chieu'; s.t = 0; s.left = s.length = 120; g.pace.sum = g.pace.n = g.pace.peak = 0
    const gates = s.works.filter(b => b.kind === 'cong').length
    let climbs = 0
    g.run(120, () => { for (const f of s.folk) if (f.y > w.land.y(f.x, f.z) + 1.5) climbs++ })
    console.log(`   late: ${s.folk.length} villagers, ${s.works.length} works, ${gates} gate, in 120 s ${700 - s.bodies.length} of 700 bodies, on ladders ${(climbs * STEP / s.folk.length).toFixed(1)} s each, ${(g.pace.sum / g.pace.n).toFixed(3)} ms a step, ${g.pace.peak.toFixed(1)} at most`)
  }

  // the invasion: foes at one side
  s.phase = 'giac'; s.t = 0; s.length = 170; s.toCome = 50
  g.run(12)
  ok('they come in when the drum goes', s.folk.every(f => Math.hypot(f.x, f.z) < 45), s.folk.map(f => Math.round(Math.hypot(f.x, f.z))).join(' '))
  const tower = spot(w, 'choiNo', -18, 0); g.rich(100); t.build('choiNo', tower.x, tower.z, 0); const b = s.works.at(-1)!
  b.hp = 60; s.stock.da = 60
  g.run(25); ok('they mend what is broken, with stone', b.hp > 150 && s.stock.da < 60 && s.stock.da >= 50, `${b.hp.toFixed(0)} of ${b.maxHp}, stone ${s.stock.da}`)
  for (let i = 0; i < 6; i++) g.foes.push({ x: 8 + i, z: 10 })
  g.run(8); ok('they hide at the fire when foes are near', s.folk.some(f => f.state === 'tron') && s.folk.every(f => f.state === 'tron' || w.army.nearest(f.x, f.z, 13) < 0) && s.folk.filter(f => f.state === 'tron').every(f => Math.hypot(f.x, f.z) < 11), s.folk.map(f => f.state).join(' '))
  lay(12, 20, 40); s.toCome = 0; g.run(6)
  g.foes.length = 0; g.run(20)
  ok('late, with the enemy gone, they go for bodies', s.bodies.length < 12, `${s.bodies.length} of 12 left`)
  g.foes.push({ x: 0, z: 12 }); g.run(1)
  ok('nobody hides with a body on the shoulder', s.folk.every(f => f.state !== 'tron' || f.carry !== 'xac') && s.bodies.filter(q => q.by === 2).length <= 2 * s.folk.filter(f => f.carry === 'xac').length)
}

head('a hut falls; a game is saved and loaded')
{
  const g = world(), { s, t, w } = g
  g.rich(9999); t.build('loi', 0, 0, 0); raiseHeart(g, 2); g.rich(9999); s.self.tool = 1
  const p = spot(w, 'lan', 14, 0); t.build('lan', p.x, p.z, 1); g.rich(50)
  g.run(20); ok('three of them', s.folk.length === 3)
  const lan: Work = s.works.at(-1)!; t.hurt(lan.id, 9999, 0, 0)
  g.run(60); ok('one is left', s.folk.length === 1, s.folk.length)
  g.rich(50); t.repair(lan.id); g.run(20)
  const copy = JSON.parse(JSON.stringify(s)) as State, g2 = world()
  Object.assign(g2.s, copy); for (const b of g2.s.works) g2.w.grid.put(b)
  g2.w.town = makeTown(g2.w); g2.take()
  g2.run(60); ok('they go on after loading', g2.take().some(e => e.t === 'gop') && g2.s.folk.length === 3)
}

console.log(`\n${good} good, ${bad} bad`)
process.exit(bad ? 1 : 0)
