// Does the chieftain walk, work, carry, fight, fall, rise and learn as he should? On a small invented land, so that it says
// something about src/loa/sim/me.ts alone; at the end the same first day once more on the real parts, when they are all there.
//   node tools/loa/me.ts
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { Rng } from '../../src/core/math.ts'
import { CHOP, FOE, NEXT_XP, NODE, ROOM, SELF, STEP, TOOL_COST, WEAPON, WORK } from '../../src/loa/core/data.ts'
import { CELL, FOES, HALF, HEROES, N, RES } from '../../src/loa/core/types.ts'
import type { Body, Cost, Ev, FoeKind, Foes, HitKind, Mate, Near, NodeKind, Skill, State, Stock, Talent, Wild, Work, WorkKind, World } from '../../src/loa/core/types.ts'
import { alone } from './alone.ts'

// parts of others that are not written yet are played by a few lines here
const STAND_IN: Record<string, string> = {
  'core/self.ts': 'export const SELF_TREE = [], SELF_SKILLS = []',
  'core/heroes.ts': 'export const HERO = new Proxy({}, { get: (_, k) => ({ name: String(k) }) })',
  'sim/band.ts': 'export const crafts = () => []',
  'sim/fire.ts': 'export const PACE = { lao: 26 }',
}
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('.') && ctx.parentURL) {
      const url = new URL(spec, ctx.parentURL).href, k = Object.keys(STAND_IN).find(q => url.endsWith('/src/loa/' + q))
      if (k && !existsSync(fileURLToPath(url))) return { url: 'data:text/javascript,' + encodeURIComponent(STAND_IN[k]), shortCircuit: true }
    }
    return next(spec, ctx)
  },
})
const { makeMe } = await import('../../src/loa/sim/me.ts')
const { SELF_TREE, SELF_SKILLS } = (await import('../../src/loa/core/self.ts')) as { SELF_TREE: Talent[]; SELF_SKILLS: Skill[] }

let bad = 0, good = 0
const ok = (what: string, yes: unknown, got: unknown = '') => { if (yes) good++; else bad++; console.log(yes ? '  ok  ' : ' FAIL ', what, got === '' ? '' : `(${got})`) }
const head = (t: string) => console.log(`\n${t}`)

// ------------------------------------------------------------------ an invented land: level grass, deep water west of -60

function small() {
  const evs: Ev[] = []
  const cap = 200, F = () => new Float32Array(cap), foes: Foes = { n: 0, cap, id: new Int32Array(cap), kind: new Uint8Array(cap), act: new Uint8Array(cap), x: F(), y: F(), z: F(), face: F(), speed: F(), hp: F(), maxHp: F(), age: F(), hurtT: F(), hitT: F(), slow: F(), burn: F(), seed: F(), den: new Int32Array(cap) }
  const s: State = {
    seed: 1, phase: 'sang', day: 1, endless: false, t: 0, left: Infinity, length: Infinity, time: 0, stock: Object.fromEntries(RES.map(r => [r, 0])) as Stock, room: ROOM,
    self: { x: 0, y: 0, z: 6, face: 0, speed: 0, hp: SELF.hp, maxHp: SELF.hp, down: 0, dash: 0, dashCd: 0, weapon: 'tay', owned: ['tay'], tool: 0, who: 0, work: -1, sinceShot: 9, hurtT: 9, level: 1, xp: 0, points: 0, learnt: [], keys: ['', '', ''], cds: {}, load: [] },
    pals: [], cut: {}, dens: {}, lairs: [], known: [], been: [], goal: null, mates: HEROES.map((id): Mate => ({ id, state: 'xa', done: 0, level: 1, xp: 0, points: 0, learnt: [], order: 'theo', postX: 0, postZ: 0, x: 100, y: 0, z: 100, face: 0, speed: 0, hp: 100, maxHp: 100, cd: 0, hitT: 9, hurtT: 9, skillT: 9 })),
    seats: 2, folk: [], troops: [], wilds: [], works: [], foes, chiefs: [], bodies: [], forecast: { day: 1, title: '', foes: [], gates: [], boss: null }, toCome: 0, killed: 0,
    report: { day: 1, killed: 0, gathered: 0, rose: 0, coins: 0, xp: 0, quiet: false, early: 0 }, open: ['loi'], marks: {},
  }
  let ids = 1
  const shots: unknown[] = [], lances: unknown[] = [], casts: Skill[] = []
  const w = alone({ s, rng: new Rng(3), input: { mx: 0, mz: 0, aimX: 0, aimZ: 0, hasAim: false, fire: false }, say: (e: Ev) => { evs.push(e) } } as unknown as World)
  const y = (x: number) => (x < -60 ? -1.2 : 0.5)
  w.land = { y, slope: () => 0, open: (x: number, z: number) => Math.abs(x) < 120 && Math.abs(z) < 120, biomeAt: () => 'dong', camps: [], gates: [] } as unknown as World['land']
  const at = new Int32Array(N * N).fill(-1), c = (v: number) => Math.floor((v + HALF) / CELL)
  w.grid = { at, cx: c, cz: c, walk: (p: { x: number; z: number }, dx: number, dz: number) => { p.x = Math.max(-119, Math.min(119, p.x + dx)); p.z += dz } } as unknown as World['grid']
  const within = (x: number, z: number, r: number, f: (i: number) => boolean | void) => { for (let i = 0; i < foes.n; i++) if (Math.hypot(foes.x[i] - x, foes.z[i] - z) <= r && f(i)) return }
  const bodies = (kind: FoeKind, x: number, z: number) => { const b: Body = { id: ids++, kind, x, y: 0, z, face: 0, t: 0, by: 0, seed: 0.5 }; s.bodies.push(b); return b }
  w.army = {
    hurt(i: number, dmg: number, kind: HitKind, mine: boolean) {
      foes.hp[i] -= dmg
      w.say({ t: 'trung', kind, x: foes.x[i], y: 1, z: foes.z[i], dmg, r: 0, crit: false, foe: foes.id[i], mine })
      if (foes.hp[i] > 0) return false
      const k = FOES[foes.kind[i]], x = foes.x[i], z = foes.z[i]
      foes.n--
      for (const col of Object.values(foes)) if (ArrayBuffer.isView(col)) (col as Float32Array)[i] = (col as Float32Array)[foes.n]
      bodies(k, x, z); w.me.xp(FOE[k].xp, x, z)
      return true
    },
    nearest(x: number, z: number, r: number) { let b = -1, bd = r; within(x, z, r, i => { const d = Math.hypot(foes.x[i] - x, foes.z[i] - z); if (d <= bd) { bd = d; b = i } }); return b },
    each: within, row: (id: number) => foes.id.subarray(0, foes.n).indexOf(id),
    lance: (...a: unknown[]) => { lances.push(a); return 0 },
  } as unknown as World['army']
  w.fire = {
    shoot: (o: { row?: number; dmg: number }) => { shots.push(o); if (o.row !== undefined) w.army.hurt(o.row, o.dmg, 'no', true) },
    cast: (_: string, k: Skill) => { casts.push(k) }, zeal: () => 1,
  } as unknown as World['fire']
  w.dead = {
    near(x: number, z: number, r: number) { let b: Body | null = null, bd = r; for (const o of s.bodies) { const d = Math.hypot(o.x - x, o.z - z); if (!o.by && d <= bd) { bd = d; b = o } } return b },
    take(b: Body, by: 1) { b.by = by; w.say({ t: 'xacGom', x: b.x, y: 0, z: b.z, by }) },
    drop(b: Body, x: number, z: number) { b.by = 0; b.x = x; b.z = z },
    burn(list: number[], x: number, z: number) { const n = list.length; s.bodies = s.bodies.filter(b => !list.includes(b.id)); s.stock.tien += n * 2; w.say({ t: 'xacThieu', n, coins: n * 2, x, y: 0, z }); return n * 2 },
  } as unknown as World['dead']
  const lack = (q: Cost) => { const o: Cost = {}; let any = false; for (const r of RES) if ((q[r] ?? 0) > s.stock[r]) { o[r] = q[r]! - s.stock[r]; any = true } return any ? o : null }
  const put = (kind: WorkKind, x: number, z: number, level = 1): Work => { const b: Work = { id: ids++, kind, level: level as 1, x, z, turn: 0, hp: WORK[kind].hp[level - 1], maxHp: WORK[kind].hp[level - 1], aim: 0, sinceShot: 0, age: 0, hurtT: 9, ruined: false, t: 0 }; s.works.push(b); return b }
  w.town = {
    lack, price: (k: WorkKind, l: number) => WORK[k].cost[l - 1], can: () => true,
    pay(q: Cost) { if (lack(q)) return false; for (const r of RES) s.stock[r] -= q[r] ?? 0; return true },
    build(k: WorkKind, x: number, z: number) { if (!w.town.pay(WORK[k].cost[0])) return false; put(k, x, z); return true },
    repair(id: number) { const b = s.works.find(q => q.id === id)!; if (s.stock.go < 1) { w.say({ t: 'khong', why: 'thieu' }); return false } s.stock.go--; b.hp = b.maxHp; b.ruined = false; return true },
    chop(id: number, power: number, self: boolean) { const n = s.wilds.find(q => q.id === id)!, got = Math.min(n.left, NODE[n.kind].per * power); n.left -= got; s.stock[NODE[n.kind].res] += got; w.say({ t: 'gat', kind: n.kind, res: NODE[n.kind].res, n: got, x: n.x, y: 0, z: n.z, done: n.left <= 0, self }); return got },
  } as unknown as World['town']
  w.band = { mate: (id: string) => s.mates.find(m => m.id === id)! } as unknown as World['band']
  w.me = makeMe(w)
  const grow = (kind: NodeKind, x: number, z: number): Wild => { const n: Wild = { id: ids++, kind, x, z, yaw: 0, variant: 0, left: NODE[kind].n, max: NODE[kind].n, hitT: 9, back: 0 }; s.wilds.push(n); return n }
  const foe = (kind: FoeKind, x: number, z: number, hp = FOE[kind].hp) => { const i = foes.n++; foes.id[i] = ids++; foes.kind[i] = FOES.indexOf(kind); foes.x[i] = x; foes.z[i] = z; foes.hp[i] = foes.maxHp[i] = hp; foes.burn[i] = 0; return foes.id[i] }
  const run = (sec: number, f?: () => void) => { for (let i = Math.round(sec / STEP); i > 0; i--) { s.time += STEP; w.me.step(STEP); f?.() } }
  const got = <K extends Ev['t']>(t: K) => evs.filter(e => e.t === t) as Extract<Ev, { t: K }>[]
  const stand = (x: number, z: number) => { s.self.x = x; s.self.z = z }
  return { w, s, evs, shots, lances, casts, put, grow, foe, bodies, run, got, stand, me: s.self }
}
const says = (n: Near | null) => (n ? `${n.kind}: ${n.say}${n.no ? ' [no]' : ''}` : 'nothing')

// ------------------------------------------------------------------ legs

head('Walking')
{
  const { w, s, me, run, stand, bodies } = small()
  s.wilds = []
  w.input.mx = 1; run(1)
  ok('a second to the east at his own speed', Math.abs(me.x - SELF.speed) < 0.05 && Math.abs(me.speed - SELF.speed) < 0.1, me.x.toFixed(2))
  ok('and looks that way', Math.abs(me.face - Math.PI / 2) < 0.02)
  w.input.mz = 1; stand(0, 0); run(1)
  ok('no faster on the slant', Math.abs(Math.hypot(me.x, me.z) - SELF.speed) < 0.05)
  stand(-80, 0); w.input.mz = 0; w.input.mx = -1; run(1)
  ok('slower in deep water', Math.abs(-80 - me.x - SELF.speed / 2) < 0.1, (-80 - me.x).toFixed(2))
  w.input.mx = 0; run(0.1)
  stand(0, 40); for (let i = 0; i < 3; i++) bodies('bo', 0, 40)
  w.me.use(); run(0.6); const x = me.x; w.input.mx = 1; run(1)
  ok('three bodies slow him by 18%', me.load.length === 3 && Math.abs(me.x - x - SELF.speed * 0.82) < 0.05, (me.x - x).toFixed(2))
  ok('the bodies go along', s.bodies.every(b => b.by === 1 && b.x === me.x))
}

head('Dodge and iron horse')
{
  const { w, s, me, run, got, lances, put } = small()
  ok('a dodge', w.me.dash(1, 0) && me.dash > 0)
  w.me.hurt(50, 0, 0)
  ok('nothing touches him meanwhile', me.hp === me.maxHp)
  run(0.4)
  ok('goes about five paces', me.x > 4.5 && me.x < 6.2, me.x.toFixed(2))
  ok('not twice at once', !w.me.dash(1, 0))
  w.me.dash(0, 0)
  run(SELF.dashCd); ok('but again after a while', w.me.dash(-1, 0) && !got('lan')[1].horse)
  run(SELF.dashCd + 0.2)
  put('loi', 0, 0, 4); run(0.6); ok('the palace brings the horse', s.marks.ngua === 1)
  me.x = 20; me.dashCd = 0; w.me.dash(0, 1); const z = me.z; run(1)
  ok('a long charge that throws them aside', me.z - z > 14 && lances.length >= 6 && got('lan')[2].horse, `${(me.z - z).toFixed(1)} long, ${lances.length} blows`)
}

// ------------------------------------------------------------------ the first morning

head('First morning with bare hands')
{
  const { w, s, me, run, got, grow, stand } = small()
  stand(0, 2)
  ok('the hearth says what is missing', w.me.near()?.kind === 'nhom' && w.me.near()?.no, says(w.me.near()))
  ok('and cannot be lit yet', !w.me.use() && got('khong').at(-1)?.why === 'thieu')
  grow('canh', 20, 20); grow('canh', 21, 21); grow('canh', 20, 22); grow('cuoi', 30, 20); grow('cuoi', 30, 21); grow('cuoi', 31, 21); grow('cuoi', 31, 22)
  const tree = grow('cay', 40, 20), tre = grow('tre', 60, 20)
  stand(20, 20.5)
  ok('dry branches need only hands', says(w.me.near()) === 'gom: Nhặt cành khô')
  let t = 0
  w.me.use(); while (me.work >= 0 && t < 20) { run(STEP); t += STEP }
  ok('one press clears the patch', s.stock.go >= 9 && t < 5, `${s.stock.go} wood in ${t.toFixed(1)} s`)
  stand(30.5, 21); w.me.use(); run(5)
  ok('pebbles', s.stock.da >= 7, s.stock.da)
  stand(40, 22)
  const n = w.me.near()
  ok('a tree is too hard for bare hands', n?.no && n.say === 'Cần rìu đá', says(n))
  ok('and says so when tried', !w.me.use() && got('cung').length === 1 && me.work === -1)
  stand(0, 2)
  ok('now the fire can be lit', says(w.me.near()) === 'nhom: Nhóm lửa' && w.me.use())
  ok('and burns', s.works[0]?.kind === 'loi')
  s.stock.go = 8; s.stock.da = 8
  w.town.pay(TOOL_COST[1]); me.tool = 1
  stand(40, 22); ok('now the tree', says(w.me.near()) === 'gom: Đốn cây')
  w.me.use(); run(CHOP * 3 + 0.2); const left = tree.left
  ok('a blow every CHOP seconds', got('gat').filter(e => e.kind === 'cay').length === 4, got('gat').filter(e => e.kind === 'cay').length)
  w.me.use(); run(0.1); ok('pressing again does not hurry it', tree.left === left)
  ok('he looks at it', Math.abs(Math.abs(me.face) - Math.PI) < 0.1)
  w.input.mz = 1; run(1.5); w.input.mz = 0
  ok('walking away ends it', me.work === -1 && tree.left > 0)
  stand(60, 22); w.me.use(); run(20); ok('it ends when the thing is empty', tre.left === 0 && me.work === -1)
  s.stock.go = s.room; stand(40, 22)
  ok('nothing goes into a full store', w.me.near()?.no && !w.me.use() && got('khong').at(-1)?.why === 'day', says(w.me.near()))
}

// ------------------------------------------------------------------ everything E can do, in its order

head('What E does, best first')
{
  const { w, s, me, run, grow, stand, put, bodies, got } = small()
  put('loi', 0, 0)
  stand(50, 50)
  const m = s.mates[0]; m.x = 51; m.z = 50
  bodies('bo', 50, 51); bodies('bo', 51, 51); bodies('ky', 50, 49); bodies('bo', 52, 50)
  const t = put('choiNo', 54, 50), p = put('thieu', 50, 54), g = grow('tranh', 49, 50)
  t.hp = 100
  ok('a general waiting', w.me.near()?.kind === 'tuong' && w.me.near()?.hero === m.id && w.me.use(), says(w.me.near()))
  m.state = 'gap'; ok('still while he waits for his wish', w.me.near()?.kind === 'tuong', says(w.me.near()))
  m.state = 'theo'; m.order = 'theo'
  ok('then a body', w.me.near()?.kind === 'xac', says(w.me.near()))
  w.me.use(); ok('one at once', me.load.length === 1); run(1)
  ok('and more up to what he can carry', me.load.length === SELF.carry && got('xacGom').length === SELF.carry, me.load.length)
  ok('then the pyre', w.me.near()?.kind === 'thieu' && w.me.near()?.id === p.id, says(w.me.near()))
  ok('which takes them all', w.me.use() && !me.load.length && s.bodies.length === 1 && s.stock.tien === 6)
  s.bodies = []
  ok('then what is damaged', w.me.near()?.kind === 'sua' && w.me.near()?.id === t.id, says(w.me.near()))
  ok('left alone for a while when he is too poor', !w.me.use() && w.me.near()?.kind === 'gom', says(w.me.near()))
  run(4.2); s.stock.go = 5; ok('and mended later', w.me.near()?.kind === 'sua' && w.me.use() && t.hp === t.maxHp)
  t.ruined = true; ok('a ruin is raised again', w.me.near()?.say === 'Dựng lại chòi nỏ' && w.me.use() && !t.ruined)
  ok('then the wild', w.me.near()?.kind === 'gom' && w.me.near()?.id === g.id); g.left = 0
  ok('then a board', w.me.near()?.kind === 'nha' && w.me.use(), says(w.me.near()))
  const a = w.me.near(), b = w.me.near(); ok('nothing new is made while nothing changes', a === b)
  s.works = s.works.filter(q => q.kind === 'loi'); ok('then one of our own', w.me.near()?.kind === 'tuong', says(w.me.near()))
  s.phase = 'giac'; ok('but not in a battle', w.me.near() === null)
  me.load = []; bodies('bo', 3, 6.5); stand(3, 6.5); w.me.use()
  ok('without a pyre the heart takes them', w.me.near()?.kind === 'thieu' && w.me.near()?.id === s.works[0].id, says(w.me.near()))
  grow('lim', 80, 80); me.tool = 1; stand(80, 82); ok('ironwood asks for bronze', w.me.near()?.say === 'Cần rìu đồng')
  me.down = 3; ok('nothing while he lies', w.me.near() === null && !w.me.use())
}

// ------------------------------------------------------------------ fighting

head('By hand')
{
  const { w, me, run, got, foe, s } = small()
  foe('bo', 0, 7.2); foe('bo', 0.4, 7.2); const behind = foe('bo', 0, 4.6)
  w.input.fire = true; w.input.hasAim = true; w.input.aimX = 0; w.input.aimZ = 12
  let t = 0; while (s.foes.n > 1 && t < 20) { run(STEP); t += STEP }
  ok('fists bring two down', s.foes.n === 1, `${t.toFixed(1)} s`)
  ok('and leave alone who stands behind', s.foes.id[0] === behind && s.foes.hp[0] === FOE.bo.hp)
  ok('swings are told', got('chem').length > 3 && got('trung').every(e => e.kind === 'dam'))
  me.weapon = 'riu'; me.owned.push('riu'); me.tool = 1; s.foes.n = 0
  for (let i = -3; i <= 3; i++) foe('bo', Math.sin(i * 0.35) * 1.8, 6 + Math.cos(i * 0.35) * 1.8)
  t = 0; while (s.foes.n && t < 20) { run(STEP); t += STEP }
  ok('the axe takes seven at once', s.foes.n === 0 && t < 2.2, `${t.toFixed(1)} s`)
  ok('experience came in', me.xp > 0 || me.level > 1, `level ${me.level}, ${me.xp.toFixed(0)}`)
  w.input.fire = false; const n = got('chem').length; run(1); ok('and he stops when let go', got('chem').length === n)
}

head('With the crossbow and the others')
{
  const { w, me, run, foe, s, shots, got } = small()
  me.owned.push('no', 'lienChau', 'hoaHo', 'sung')
  ok('cannot take what he does not own', !w.me.wield('riu') && w.me.wield('no'))
  const far = foe('bo', 0, 16), near = foe('bo', 9, 6)
  w.input.fire = true; w.input.hasAim = true; w.input.aimX = 0; w.input.aimZ = 40
  run(3)
  const o = shots as { row?: number; tx: number; tz: number; kind: string; r: number; pierce: number }[]
  ok('strikes the one on the way of the hand', w.army.row(far) < 0 && w.army.row(near) >= 0)
  ok('at his pace', o.length >= 5 && o.length <= 7, `${o.length} bolts in 3 s`)
  ok('and then shoots at the ground', o.at(-1)?.row === undefined && Math.abs(o.at(-1)!.tz - (me.z + WEAPON.no.reach)) < 0.5)
  w.input.hasAim = false; run(3); ok('without a hand, at the nearest', w.army.row(near) < 0)
  s.foes.n = 0; foe('bo', 5, 9); w.input.fire = false; shots.length = 0
  run(1); ok('nothing by himself with a mouse', !shots.length)
  s.marks.touch = 1; run(1.5); ok('but on a touch screen', shots.length > 0, shots.length)
  delete s.marks.touch; w.input.fire = true; w.me.wield('lienChau'); s.foes.n = 0; foe('ky', 5, 9, 9999); shots.length = 0; run(2)
  ok('ten bolts a breath', o.length >= 9 && o[0].pierce === 1 && o[0].kind === 'lienChau', o.length / 2 + ' a second')
  w.me.wield('hoaHo'); run(0.3); s.foes.n = 0; const a = foe('bo', 0, 11, 9999), b = foe('bo', 5, 7, 9999)
  w.input.hasAim = true; w.input.aimX = 0; w.input.aimZ = 12; me.face = 0; run(0.1); const n = got('phunLua').length; run(1)
  ok('ten tongues of flame a second', got('phunLua').length - n >= 9 && got('phunLua').length - n <= 11, got('phunLua').length - n)
  ok('burn those before him only', s.foes.burn[w.army.row(a)] > 0 && s.foes.hp[w.army.row(a)] < 9999 && s.foes.hp[w.army.row(b)] === 9999)
  w.me.wield('sung'); shots.length = 0; run(3); ok('the hand cannon', o.length >= 3 && o.length <= 4 && o[0].r === WEAPON.sung.blast, `${o.length} in 3 s`)
}

head('Down and up again')
{
  const { w, s, me, run, got, bodies, stand, put, grow } = small()
  put('loi', 0, 0); stand(70, 70); bodies('bo', 70, 71); bodies('bo', 71, 70); w.me.use(); run(0.5)
  w.me.hurt(30, 0, 0); ok('a wound', Math.abs(me.hp - 90) < 0.01 && me.hurtT === 0)
  run(3.9); ok('no mending at once', Math.abs(me.hp - 90) < 0.01); run(2.1); ok('but after four seconds', me.hp > 91 && me.hp < 94, me.hp.toFixed(1))
  const slow = me.hp; put('mieu', 73, 73); run(2); ok('much faster by a shrine', me.hp - slow > 6, (me.hp - slow).toFixed(1))
  for (let i = 0; i < 60; i++) w.me.hurt(1, 0, 0)
  ok('many small wounds are told as few', got('dau').length <= 3, got('dau').length)
  w.me.hurt(500, 0, 0)
  ok('down, and the bodies lie there', me.down > 0 && !me.load.length && s.bodies.every(b => !b.by && Math.hypot(b.x - 70, b.z - 70) < 2) && got('nga').length === 1)
  w.input.mx = 1; w.input.fire = true; run(1); ok('cannot do a thing', me.x === 70 && !w.me.dash(1, 0) && !w.me.use())
  w.input.mx = 0; w.input.fire = false
  const g = grow('canh', 71, 70); run(SELF.reviveAfter - 0.9)
  ok('up at the fire with half his health', me.down === 0 && got('dayLai').length === 1 && Math.hypot(me.x, me.z) < 8 && Math.abs(me.hp - me.maxHp / 2) < 1, `${me.x.toFixed(1)}, ${me.z.toFixed(1)}`)
  ok('no work left over', me.work === -1 && g.left > 0)
}

// ------------------------------------------------------------------ learning

head('Learning')
{
  // a small tree of our own beside the real one
  const mine: Talent[] = [
    { id: 't.goc', name: '', text: '', cost: 1, need: [], col: 0, row: 0, icon: '', effects: [{ stat: 'satThuong', mul: 0.5 }, { stat: 'thapSat', mul: 0.2 }] },
    { id: 't.mua', name: '', text: '', cost: 2, need: ['t.goc'], col: 0, row: 1, icon: '', skill: { id: 't.k' } },
    { id: 't.mua2', name: '', text: '', cost: 1, need: ['t.mua'], col: 0, row: 2, icon: '', skill: { id: 't.k', plus: { power: 5, cd: -2 } }, effects: [{ stat: 'vac', add: 2 }] },
    { id: 't.thu', name: '', text: '', cost: 1, need: ['t.goc'], col: 1, row: 1, icon: '', skill: { id: 't.h' } },
    { id: 't.lao', name: '', text: '', cost: 1, need: [], col: 2, row: 0, icon: '', skill: { id: 't.l' } },
  ]
  const kit: Skill[] = [
    { id: 't.k', name: 'Mưa tên', text: '', move: 'mua', cd: 10, power: 20, r: 4, len: 0, dur: 2, count: 12, look: 'vang' },
    { id: 't.h', name: 'Thử', text: '', move: 'khieu', cd: 8, power: 0, r: 6, len: 0, dur: 4, count: 0, look: 'son' },
    { id: 't.l', name: 'Lao', text: '', move: 'lao', cd: 6, power: 30, r: 2, len: 12, dur: 0, count: 0, look: 'son' },
  ]
  const nTree = SELF_TREE.length, nKit = SELF_SKILLS.length
  SELF_TREE.push(...mine); SELF_SKILLS.push(...kit)
  const { w, me, run, got, casts } = small()
  ok('no points, no learning', !w.me.learn('t.goc') && got('khong').at(-1)?.why === 'diem')
  w.me.xp(NEXT_XP(1) + NEXT_XP(2) + NEXT_XP(3) + NEXT_XP(4) + 3, 5, 5)
  ok('four levels at once', me.level === 5 && me.points === 4 && Math.abs(me.xp - 3) < 0.01 && got('lenCap').length === 4)
  ok('each a little stronger', me.maxHp > SELF.hp && me.hp === me.maxHp && w.me.stat('satThuong', 100) > 110, `${me.maxHp} health`)
  ok('first things first', !w.me.learn('t.mua') && got('khong').at(-1)?.why === 'khac')
  const was = w.me.stat('satThuong', 100)
  ok('the root', w.me.learn('t.goc') && me.points === 3 && got('hoc').length === 1)
  ok('its numbers count at once', Math.abs(w.me.stat('satThuong', 100) - was - 50) < 0.01 && Math.abs(w.me.stat('thapSat', 10) - 12) < 0.001)
  ok('not twice', !w.me.learn('t.goc'))
  ok('a skill goes to an empty key', w.me.learn('t.mua') && me.keys[0] === 't.k' && w.me.skills()[0].power === 20)
  ok('and is made better', w.me.learn('t.mua2') && w.me.skills().length === 1 && w.me.skills()[0].power === 25 && w.me.skills()[0].cd === 8 && kit[0].power === 20 && w.me.stat('vac', 3) === 5)
  ok('cast', w.me.cast(0, 10, 6) && casts.length === 1 && got('chieu')[0].dx > 0.99)
  ok('not again at once', !w.me.cast(0, 10, 6) && got('khong').at(-1)?.why === 'hoi')
  run(7.9); ok('nor a moment too early', !w.me.cast(0, 10, 6)); run(0.2); ok('but in time', w.me.cast(0, 10, 6))
  me.points = 1; w.me.learn('t.thu'); ok('the next one on the next key', me.keys[1] === 't.h')
  w.me.setKey(0, 't.h'); ok('keys change places', me.keys[0] === 't.h' && me.keys[1] === 't.k'); w.me.setKey(2, 'no such'); ok('and take nothing unknown', me.keys[2] === '')
  w.me.cast(0, 0, 0); const hp = me.hp; w.me.hurt(10, 0, 0); ok('who draws them all stands firm', Math.abs(hp - me.hp - 4) < 0.01 || w.me.stat('giap', 0) > 0)
  me.points = 1; w.me.learn('t.lao'); w.me.cast(2, me.x + 5, me.z); const h1 = me.hp; w.me.hurt(20, 0, 0); ok('nothing touches him in a charge', me.keys[2] === 't.l' && me.hp === h1); run(1)
  let n = 0; const t0 = performance.now(); for (let i = 0; i < 1e6; i++) n += w.me.stat('thapSat', 10); const ms = performance.now() - t0
  ok('a million questions are quick', ms < 200 && n > 0, `${ms.toFixed(0)} ms`)
  SELF_TREE.length = nTree; SELF_SKILLS.length = nKit

  if (nTree) {
    // the real tree: can all of it be learnt, does every skill open and every number stay sane?
    const q = small(); q.me.points = 999
    let left = SELF_TREE.map(t => t.id), more = true
    while (more) { more = false; left = left.filter(id => { const t = SELF_TREE.find(o => o.id === id)!; if (!t.need.every(o => q.me.learnt.includes(o))) return true; more = q.w.me.learn(id) || more; return !q.me.learnt.includes(id) }) }
    ok('all of the real tree can be learnt', !left.length, left.join(' ') || `${nTree} talents, ${999 - q.me.points} points`)
    ok('and opens all its skills', q.w.me.skills().length === nKit, `${q.w.me.skills().map(k => `${k.id} ${k.cd.toFixed(0)}s`).join(', ')}`)
    ok('with sane numbers', q.w.me.skills().every(k => k.cd > 0 && isFinite(k.power)) && q.w.me.stat('giaXay', 1) > 0.2 && q.w.me.stat('chay', SELF.speed) < 12, `damage x${q.w.me.stat('satThuong', 1).toFixed(2)}, pace ${q.w.me.stat('chay', SELF.speed).toFixed(1)}, recharge ${q.w.me.stat('hoiChieu', 1).toFixed(2)}, bodies ${q.w.me.stat('vac', SELF.carry)}`)
  }
}

head('A step costs')
{
  const { w, s, run, grow, foe, put } = small()
  for (let i = 0; i < 1500; i++) grow('cay', Math.sin(i) * 100, Math.cos(i * 1.7) * 100)
  for (let i = 0; i < 400; i++) put('luy', Math.sin(i) * 40, Math.cos(i) * 40)
  for (let i = 0; i < 190; i++) foe('bo', Math.sin(i) * 12, 6 + Math.cos(i) * 12, 1e9)
  s.self.owned.push('lienChau'); w.me.wield('lienChau'); w.input.fire = true; w.input.hasAim = true; w.input.aimX = 9
  const t0 = performance.now(); run(100, () => { w.me.near() }); const us = ((performance.now() - t0) / (100 / STEP)) * 1000
  ok('little', us < 200, `${us.toFixed(1)} us with near()`)
}

// ------------------------------------------------------------------ the same on the real parts

head('On the real land')
const parts = ['land', 'grid', 'army', 'fire', 'dead', 'town', 'band', 'days'].filter(p => !existsSync(new URL(`../../src/loa/sim/${p}.ts`, import.meta.url)))
if (parts.length) console.log('  not yet: ' + parts.join(', '))
else {
  const { Sim } = await import('../../src/loa/sim/sim.ts')
  const sim = new Sim(7), s = sim.s, me = s.self, w = sim.w, seen = new Map<string, number>()
  const run = (sec: number, till?: () => boolean) => { for (let i = Math.round(sec / STEP); i > 0; i--) { sim.step(STEP); for (const e of sim.drain()) seen.set(e.t, (seen.get(e.t) ?? 0) + 1); if (till?.()) return true } return false }
  const go = (x: number, z: number, r = 1.2) => { const yes = run(40, () => { const d = Math.hypot(x - me.x, z - me.z) || 1; w.input.mx = (x - me.x) / d; w.input.mz = (z - me.z) / d; return d < r }); w.input.mx = w.input.mz = 0; return yes }
  const fetch = (kind: NodeKind, n: number) => {
    const res = NODE[kind].res, until = s.stock[res] + n
    for (let i = 0; i < 30 && s.stock[res] < until; i++) {
      const q = s.wilds.filter(o => o.kind === kind && o.left > 0).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[i % 3]
      if (!q) break
      if (go(q.x, q.z, 1.9) && w.me.near()?.kind === 'gom' && sim.use()) run(20, () => me.work < 0)
    }
    return s.stock[res] >= until
  }
  ok('branches', fetch('canh', 10), s.stock.go); ok('pebbles', fetch('cuoi', 8), s.stock.da)
  ok('home', go(0, 3.4, 0.8), `${me.x.toFixed(1)}, ${me.z.toFixed(1)}`)
  ok('the first fire', w.me.near()?.kind === 'nhom' && sim.use(), says(w.me.near()))
  run(0.5); const wood = s.stock.go
  ok('the first axe', sim.craft('dungCu') && me.tool === 1 && me.owned.includes('riu'), `${wood} wood, ${s.time.toFixed(0)} s into the day`); run(1)
  ok('a tree', fetch('cay', 8), s.stock.go)
  w.army.spawn('bo', 4, me.x, me.z + 3, 1.5); const n0 = s.foes.n
  w.input.fire = true; run(25, () => { const i = w.army.nearest(me.x, me.z, 30); if (i >= 0) { w.input.hasAim = true; w.input.aimX = s.foes.x[i]; w.input.aimZ = s.foes.z[i] } return !s.foes.n || me.down > 0 })
  w.input.fire = false
  ok('four soldiers by axe', n0 > 0 && s.foes.n === 0 && me.down === 0, `${me.hp.toFixed(0)} of ${me.maxHp} left, ${s.bodies.length} bodies, xp ${me.xp.toFixed(0)}`)
  const b = s.bodies[0]
  ok('their bodies', b && go(b.x, b.z, 1.5) && w.me.near()?.kind === 'xac' && sim.use(), says(w.me.near())); run(1)
  const coins = s.stock.tien
  ok('home to the fire', me.load.length > 0 && go(0, 5.5, 1.5) && w.me.near()?.kind === 'thieu' && sim.use() && s.stock.tien > coins, `${s.stock.tien} coins`)
  w.me.hurt(9999, 0, 0); run(SELF.reviveAfter + 0.2); ok('down and up', me.down === 0 && Math.abs(me.hp - me.maxHp / 2) < 3)
  // a charge on the real ground: there is none in his tree today, so one is lent to him
  SELF_TREE.push({ id: 't.lao', name: '', text: '', cost: 0, need: [], col: 0, row: 0, icon: '', skill: { id: 't.l' } })
  SELF_SKILLS.push({ id: 't.l', name: '', text: '', move: 'lao', cd: 6, power: 30, r: 2, len: 8, dur: 0, count: 0, look: 'son' })
  me.keys = ['', '', '']; w.me.learn('t.lao'); const x0 = me.x, z0 = me.z; w.me.cast(0, me.x, me.z + 9); run(1)
  ok('a charge carries him', Math.hypot(me.x - x0, me.z - z0) > 6.5 && Math.hypot(me.x - x0, me.z - z0) < 8.6, Math.hypot(me.x - x0, me.z - z0).toFixed(1)); SELF_TREE.pop(); SELF_SKILLS.pop()
  me.learnt = []; me.keys = ['', '', '']
  // with the crossbow, at men a little way off
  me.hp = me.maxHp; me.owned.push('no'); w.me.wield('no'); w.army.spawn('bo', 6, me.x, me.z + 13, 2); w.input.fire = true
  const felled = run(25, () => { const i = w.army.nearest(me.x, me.z, 40); w.input.hasAim = i >= 0; if (i >= 0) { w.input.aimX = s.foes.x[i]; w.input.aimZ = s.foes.z[i] } return !s.foes.n || me.down > 0 })
  w.input.fire = false; ok('six more by crossbow', felled && !s.foes.n && me.down === 0, `${me.hp.toFixed(0)} of ${me.maxHp} left`)
  const text = sim.save(), two = new Sim(1, text); two.step(STEP); ok('kept and opened again', two.s.self.level === me.level && two.s.self.owned.includes('riu'))
  console.log('  heard:', [...seen].map(([k, v]) => `${k} ${v}`).join(', '))
}

console.log(`\n${good} good, ${bad} bad`)
process.exitCode = bad ? 1 : 0
