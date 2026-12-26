/**
 * The generals, tried without a page: three are won over, fight, learn, fall, are carried home and get up at dawn.
 *   node tools/loa/band.ts          the band alone, everything round it is a small stand-in
 *   node tools/loa/band.ts that     the same people in the real rules
 */
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { Rng } from '../../src/core/math.ts'
import { FOE, NEXT_XP_MATE, SEATS, WORK } from '../../src/loa/core/data.ts'
import { DO, FOES, HALF, HEROES, N, RES } from '../../src/loa/core/types.ts'
import type { Body, Ev, FoeKind, HeroId, HeroInfo, Mate, Skill, State, Stock, Work, WorkKind, World } from '../../src/loa/core/types.ts'
import { alone } from './alone.ts'

// as long as nobody has written the real twenty, twenty plain ones
const have = existsSync(new URL('../../src/loa/core/heroes.ts', import.meta.url))
if (!have) {
  const src = `
    const ids = ${JSON.stringify(HEROES)}, moves = ['mua', 'lao', 'quay', 'xuyen', 'giam', 'hich', 'chua', 'khieu', 'coc', 'lua', 'song', 'goi']
    const wish = [{ t: 'gop', res: 'tre', n: 20 }, { t: 'diet', n: 12 }, { t: 'giu', n: 1 }, { t: 'xay', kind: 'choiNo', level: 1, n: 2 }, { t: 'gomXac', n: 10 }, { t: 'cap', n: 3 }]
    export const HERO = Object.fromEntries(ids.map((id, i) => [id, { id, name: id, title: '', story: '', far: i % 3, wish: wish[i % 6], way: i % 3 ? 'gan' : 'xa',
      say: { gap: ['Chào.'], nho: 'Nhờ.', cho: 'Chờ.', theo: 'Theo.', chieu: ['Đánh!'], nga: 'Ngã.', dem: ['Đêm.'], thang: ['Thắng.'] },
      base: { hp: 260, dmg: 18, rate: 1.1, range: i % 3 ? 2.4 : 13, speed: 5.6, armor: 0.15 }, craft: { text: '', effects: [{ stat: 'gom', mul: 0.1 }] },
      skill: { id: id + '1', name: '', text: '', move: moves[i % 12], cd: 12, power: 30, r: 3.5, len: 10, dur: 4, count: 6, look: 'vang' },
      tree: [{ id: 'a', name: '', text: '', cost: 1, need: [], col: 0, row: 0, icon: '', effects: [{ stat: 'mau', mul: 0.2 }] }, { id: 'b', name: '', text: '', cost: 1, need: ['a'], col: 0, row: 1, icon: '', skill: { id: id + '1', plus: { power: 20, cd: -2 } } }] }]))`
  registerHooks({
    resolve: (q, c, next) => q.endsWith('core/heroes.ts') ? { url: 'mock:heroes', format: 'module', shortCircuit: true } : next(q, c),
    load: (u, c, next) => u === 'mock:heroes' ? { format: 'module', source: src, shortCircuit: true } : next(u, c),
  })
  console.log('(heroes.ts is not there yet: stand-ins)')
}
if (!existsSync(new URL('../../src/loa/sim/fire.ts', import.meta.url))) {
  const src = `export const makeFire = w => ({ step() {}, zeal: () => 1, cast(who, s, x, z, tx, tz, k) { if (s.move === 'quay' || s.move === 'giam') w.army.blast(x, z, s.r, s.power * k, 'chieu', false); else if (s.power > 1) w.army.blast(tx, tz, s.r, s.power * k, 'chieu', false) },
    shoot(o) { if (o.row !== undefined) w.army.hurt(o.row, o.dmg, 'no', false) } })`
  registerHooks({
    resolve: (q, c, next) => q.endsWith('/fire.ts') ? { url: 'mock:fire', format: 'module', shortCircuit: true } : next(q, c),
    load: (u, c, next) => u === 'mock:fire' ? { format: 'module', source: src, shortCircuit: true } : next(u, c),
  })
  console.log('(fire.ts is not there yet: a stand-in)')
}
const { HERO } = (await import('../../src/loa/core/heroes.ts')) as { HERO: Record<HeroId, HeroInfo> }
const { GROW, crafts, makeBand, newMate } = await import('../../src/loa/sim/band.ts')

let bad = 0
const ok = (what: string, yes: boolean, more: unknown = '') => { if (!yes) bad++; console.log(`${yes ? '  ok ' : ' BAD '} ${what}`, more) }
const f1 = (n: number) => Math.round(n * 10) / 10

// ------------------------------------------------------------------ the stand-ins

interface Fake { w: World; evs: Ev[]; casts: Record<string, number>; shots: number; blows: number; walls: Set<number>; run(sec: number, each?: () => void): void; phase(p: State['phase']): void; build(kind: WorkKind, x: number, z: number, level?: 1 | 2 | 3): Work }

function fake(seed: number): Fake {
  const cap = 600, F = () => new Float32Array(cap)
  const foes = { n: 0, cap, id: new Int32Array(cap), kind: new Uint8Array(cap), act: new Uint8Array(cap), x: F(), y: F(), z: F(), face: F(), speed: F(), hp: F(), maxHp: F(), age: F(), hurtT: F(), hitT: F(), slow: F(), burn: F(), seed: F() }
  const s = {
    seed, phase: 'sang', day: 1, endless: false, t: 0, left: Infinity, length: Infinity, time: 0, stock: Object.fromEntries(RES.map(r => [r, 0])) as Stock, room: 120,
    self: { x: 0, y: 0, z: 12, face: 0, speed: 0, hp: 120, maxHp: 120, down: 0, level: 1, load: [] as number[] }, mates: HEROES.map(newMate), seats: SEATS, folk: [], wilds: [], works: [] as Work[], foes, chiefs: [], bodies: [] as Body[],
    report: { day: 1, killed: 0, gathered: 0, rose: 0, coins: 0, xp: 0, quiet: false, early: 0 }, killed: 0, marks: {}, open: [], toCome: 0,
  } as unknown as State
  let evs: Ev[] = [], nextId = 1, nextWork = 1
  const walls = new Set<number>(), casts: Record<string, number> = {}, at = new Int32Array(N * N).fill(-1)
  const cell = (x: number, z: number) => Math.floor((z + HALF) / 2) * N + Math.floor((x + HALF) / 2)
  const w = alone({ s, rng: new Rng(seed), input: {}, say: (e: Ev) => { evs.push(e) } } as unknown as World)
  const out: Fake = {
    w, evs, casts, shots: 0, blows: 0, walls,
    run(sec, each) {
      for (let t = 0; t < sec; t += 1 / 30) {
        s.time += 1 / 30
        w.band.step(1 / 30); w.army.step(1 / 30)
        each?.()
        const list = evs
        for (let i = 0; i < list.length; i++) { w.band.on(list[i]); if (list !== out.evs) out.evs.push(list[i]) }
        evs = []
      }
    },
    phase(p) { s.phase = p; w.say({ t: 'pha', phase: p, day: s.day }) },
    build(kind, x, z, level = 1) {
      const b = { id: nextWork++, kind, level, x, z, turn: 0, hp: 100, maxHp: 100, ruined: false, age: 0, hurtT: 9, t: 0, aim: 0, sinceShot: 0 } as Work
      s.works.push(b)
      const hw = WORK[kind].w, hd = WORK[kind].d
      if (!WORK[kind].flat) for (let i = 0; i < hw; i++) for (let j = 0; j < hd; j++) { const c = cell(x - hw + 1 + i * 2, z - hd + 1 + j * 2); at[c] = b.id; if (kind !== 'cong') walls.add(c) }
      w.say({ t: 'xay', kind, level, x, y: 0, z, id: b.id })
      return b
    },
  }
  w.land = { seed, camps: HEROES.map((hero, i) => ({ hero, x: Math.sin(i * 0.9) * (30 + i * 4), z: Math.cos(i * 0.9) * (30 + i * 4), yaw: 1 })), gates: [], y: () => 1, slope: () => 0, open: (x: number, z: number) => Math.abs(x) < 126 && Math.abs(z) < 126, biomeAt: () => 'dong' } as unknown as World['land']
  w.grid = {
    at, cx: (x: number) => Math.floor((x + HALF) / 2), cz: (z: number) => Math.floor((z + HALF) / 2), wx: (c: number) => c * 2 + 1 - HALF, wz: (c: number) => c * 2 + 1 - HALF,
    // slides along the axis that is free, as the real one does
    walk(p: { x: number; z: number }, dx: number, dz: number) { if (!walls.has(cell(p.x + dx, p.z))) p.x += dx; if (!walls.has(cell(p.x, p.z + dz))) p.z += dz },
    flow(_x: number, _z: number, o: { x: number; z: number; prey: number }) { o.x = o.z = 0; o.prey = -1 },
  } as unknown as World['grid']
  const gone = (r: number, mine: boolean) => {
    const kind = FOES[foes.kind[r]], x = foes.x[r], z = foes.z[r], l = --foes.n
    for (const k of ['id', 'kind', 'act', 'x', 'y', 'z', 'face', 'speed', 'hp', 'maxHp', 'age', 'hurtT', 'hitT', 'slow', 'burn', 'seed'] as const) foes[k][r] = foes[k][l]
    s.killed++
    if (FOE[kind].coin) s.bodies.push({ id: nextId++, kind, x, y: 1, z, face: 0, t: 0, by: 0, seed: 0 })
    w.say({ t: 'chet', kind, x, y: 1, z, mine, body: true })
    w.band.xp(FOE[kind].xp, x, z)
  }
  const hits: number[] = []
  const strike = (dmg: number) => { let n = 0; for (const id of hits) { const r = w.army.row(id); if (r >= 0) { n++; w.army.hurt(r, dmg, 'guom', false) } } hits.length = 0; return n }
  w.army = {
    spawn(kind: FoeKind, n: number, x: number, z: number, spread: number) {
      for (let i = 0; i < n && foes.n < cap; i++) {
        const r = foes.n++
        foes.id[r] = nextId++; foes.kind[r] = FOES.indexOf(kind); foes.act[r] = DO.di; foes.x[r] = x + w.rng.range(-spread, spread); foes.z[r] = z + w.rng.range(-spread, spread)
        foes.hp[r] = foes.maxHp[r] = FOE[kind].hp; foes.hitT[r] = 0
      }
    },
    step(dt: number) {
      for (let r = 0; r < foes.n; r++) {
        const k = FOE[FOES[foes.kind[r]]]
        let tx = 0, tz = 0, prey: Mate | null = null, bd = 5
        for (const m of w.band.field()) { const d = Math.hypot(m.x - foes.x[r], m.z - foes.z[r]); if (d < bd) { bd = d; prey = m; tx = m.x; tz = m.z } }
        const dx = tx - foes.x[r], dz = tz - foes.z[r], d = Math.hypot(dx, dz) || 1
        foes.hitT[r] += dt
        if (prey && d < k.reach + k.r) { if (foes.hitT[r] > k.gap) { foes.hitT[r] = 0; w.band.hurt(prey.id, k.dmg, foes.x[r], foes.z[r]) } } else if (d > 7) w.grid.walk({ x: 0, z: 0 }, 0, 0, 0), foes.x[r] += dx / d * k.speed * dt, foes.z[r] += dz / d * k.speed * dt
        else if (prey) { foes.x[r] += dx / d * k.speed * dt; foes.z[r] += dz / d * k.speed * dt }
      }
    },
    hurt(r: number, dmg: number, _k: string, mine: boolean) { foes.hp[r] -= dmg * (1 - FOE[FOES[foes.kind[r]]].armor); if (foes.hp[r] > 0) return false; gone(r, mine); return true },
    blast(x: number, z: number, r: number, dmg: number) { out.blows++; w.army.each(x, z, r, q => { hits.push(foes.id[q]) }); return strike(dmg) },
    lance(x: number, z: number, dx: number, dz: number, len: number, wide: number, dmg: number) {
      out.blows++
      w.army.each(x, z, len + 1, q => { const ex = foes.x[q] - x, ez = foes.z[q] - z, a = ex * dx + ez * dz; if (a > -0.5 && a < len + 0.5 && Math.abs(ex * dz - ez * dx) < wide + 0.4) hits.push(foes.id[q]) })
      return strike(dmg)
    },
    nearest(x: number, z: number, r: number) { let b = -1, bd = r; for (let q = 0; q < foes.n; q++) { const d = Math.hypot(foes.x[q] - x, foes.z[q] - z); if (d < bd) { bd = d; b = q } } return b },
    each(x: number, z: number, r: number, f: (q: number) => boolean | void) { for (let q = 0; q < foes.n; q++) if (Math.hypot(foes.x[q] - x, foes.z[q] - z) < r && f(q)) return },
    count(x: number, z: number, r: number) { let n = 0; for (let q = 0; q < foes.n; q++) if (Math.hypot(foes.x[q] - x, foes.z[q] - z) < r) n++; return n },
    row(id: number) { for (let q = 0; q < foes.n; q++) if (foes.id[q] === id) return q; return -1 },
    slow() {}, lure() {}, rout() { foes.n = 0 },
  } as unknown as World['army']
  w.fire = {
    shoot(o: { row?: number; dmg: number }) { out.shots++; if (o.row !== undefined) w.army.hurt(o.row, o.dmg, 'no', false) },
    cast(_who: HeroId, k: Skill, x: number, z: number, tx: number, tz: number, power: number) {
      casts[k.move] = (casts[k.move] ?? 0) + 1
      if (['mua', 'lua'].includes(k.move)) w.army.blast(tx, tz, k.r, k.power * power, 'chieu', false)
      if (['quay', 'giam'].includes(k.move)) w.army.blast(x, z, k.r, k.power * power, 'chieu', false)
    },
    zeal: () => 1, step() {},
  } as unknown as World['fire']
  w.dead = {
    fall() {}, near: () => null, wake() {}, step() {},
    take(b: Body, by: 3) { b.by = by; w.say({ t: 'xacGom', x: b.x, y: b.y, z: b.z, by }) },
    drop(b: Body, x: number, z: number) { b.by = 0; b.x = x; b.z = z },
    burn(ids: number[], x: number, z: number) { let c = 0; for (const id of ids) { const i = s.bodies.findIndex(b => b.id === id); if (i >= 0) { c += FOE[s.bodies[i].kind].coin; s.bodies.splice(i, 1) } } s.stock.tien += c; w.say({ t: 'xacThieu', n: ids.length, coins: c, x, y: 0, z }); return c },
  } as unknown as World['dead']
  w.town = {
    get: (id: number) => s.works.find(b => b.id === id) ?? null,
    pay(c: Partial<Stock>) { for (const r of RES) if ((c[r] ?? 0) > s.stock[r]) return false; for (const r of RES) s.stock[r] -= c[r] ?? 0; return true },
  } as unknown as World['town']
  w.me = { stat: (_: string, base: number) => base } as unknown as World['me']
  w.band = makeBand(w)
  out.evs = []
  return out
}
const heard = (f: Fake, t: Ev['t']) => f.evs.filter(e => e.t === t).length

// ------------------------------------------------------------------ one after another

/** whatever he asked for, it happens */
function grant(f: Fake, id: HeroId) {
  const { s } = f.w, wish = HERO[id].wish
  if (wish.t === 'gop') s.stock[wish.res] += wish.n
  else if (wish.t === 'diet') { s.killed += wish.n; for (let i = 0; i < wish.n; i++) f.w.say({ t: 'chet', kind: wish.foe ?? 'bo', x: 0, y: 0, z: 0, mine: true, body: false }) }
  else if (wish.t === 'xay') for (let i = 0; i < wish.n; i++) f.build(wish.kind, 40 + i * 10, -40, wish.level as 1)
  else if (wish.t === 'giu') for (let i = 0; i < wish.n; i++) { f.phase('giac'); f.phase('chieu'); f.phase('sang') }
  else if (wish.t === 'gomXac') f.w.say({ t: 'xacThieu', n: wish.n, coins: 0, x: 0, y: 0, z: 0 })
  else { s.self.level = Math.max(s.self.level, wish.n); f.w.say({ t: 'lenCap', who: 'self', level: s.self.level }) }
  f.run(0.1)
}
function join(f: Fake, id: HeroId) {
  const { band } = f.w, m = band.mate(id)
  f.w.s.self.x = m.x + 1.5; f.w.s.self.z = m.z
  band.talk(id); grant(f, id); band.talk(id)
  return m
}
const near = HEROES.filter(h => HERO[h].way === 'gan').slice(0, 2), bow = HEROES.find(h => HERO[h].way === 'xa')!, three = [near[0], bow, near[1]]

function friends() {
  console.log('\nfriends')
  const f = fake(3), { w } = f, { s } = w, a = w.band.mate(three[0]), c0 = w.land.camps.find(c => c.hero === a.id)!
  ok('waits at the camp', a.state === 'xa' && a.x === c0.x && a.z === c0.z)
  // every kind of wish, and each of the twenty
  for (const id of HEROES) {
    const g = fake(9), m = g.w.band.mate(id), wish = HERO[id].wish
    g.build('khach', 80, 80)
    g.w.band.talk(id)
    const first = m.done
    g.w.band.talk(id)
    const early = m.state, asked = wish.t === 'cap' && wish.n <= 1
    grant(g, id)
    const full = m.done
    g.w.band.talk(id)
    if (!(early === 'gap' || asked) || (m.state as string) !== 'theo') ok(`wish ${wish.t} of ${id}`, false, { first, early, full, now: m.done, n: wish.n, state: m.state })
  }
  ok('all twenty can be won over', true)
  // goods in parts
  const giver = HEROES.find(h => HERO[h].wish.t === 'gop')
  if (giver) {
    const wish = HERO[giver].wish as { res: 'tre'; n: number }, m = w.band.mate(giver)
    w.band.talk(giver); s.stock[wish.res] = Math.floor(wish.n / 2); w.band.talk(giver)
    ok('half of the goods is taken', m.done === Math.floor(wish.n / 2) && s.stock[wish.res] === 0 && m.state === 'gap', `${m.done}/${wish.n}`)
    m.state = 'xa'
  }
  // seats
  const g = fake(5)
  for (const id of three) join(g, id)
  const last = g.w.band.mate(three[2])
  g.run(0.1)
  ok('two seats without a guest house', g.w.s.mates.filter(m => m.state === 'theo').length === 2 && last.state === 'gap', (g.evs.filter(e => e.t === 'noi').at(-1) as { text: string }).text)
  g.build('khach', 80, 80); g.w.band.talk(three[2])
  ok('and a third with one', last.state === 'theo' && g.w.s.seats === 4, `seats ${g.w.s.seats}`)
  // a fourth beside the chieftain
  const four = HEROES.find(h => !three.includes(h))!
  join(g, four)
  const orders = g.w.s.mates.filter(m => m.state === 'theo').map(m => m.order)
  ok('no more than three follow', orders.filter(o => o === 'theo').length === 3 && g.w.band.mate(three[0]).order === 'giu', orders.join(' '))
  g.w.band.order(three[1], 'lam')
  ok('craft counts', crafts(g.w).length === HERO[three[1]].craft.effects.length && crafts(g.w) === crafts(g.w))
}

function walks() {
  console.log('\nwalking')
  const f = fake(7), { w } = f, { s } = w
  f.build('khach', 80, 80); f.build('loi', 0, 0)
  for (const id of three) join(f, id)
  // the chieftain runs through the country for a minute, a long wall between with one opening far to the side
  for (let i = -20; i < 20; i++) f.build('luy', i * 2 + 1, 31)
  s.self.x = 0; s.self.z = 60
  let t = 0, worst = 0, hug = 0
  const go = () => {
    t += 1 / 30
    const a = t * 0.35
    s.self.x += Math.cos(a) * 6.4 / 30; s.self.z += Math.sin(a) * 6.4 / 30; s.self.speed = 6.4; s.self.face = Math.atan2(Math.cos(a), Math.sin(a))
    if (process.argv[2] === 'trace' && Math.floor(t * 30) % 45 === 0) console.log('      ', f1(t), f1(s.self.x), f1(s.self.z), w.band.field().map(m => `${m.id} ${f1(m.x)} ${f1(m.z)} v${f1(m.speed)}`).join(' | '))
    if (t > 12) for (const m of w.band.field()) { const d = Math.hypot(m.x - s.self.x, m.z - s.self.z); worst = Math.max(worst, d); if (d < 0.8) hug++ }
  }
  f.run(40, go)
  ok('they keep up', worst < 9, `farthest ${f1(worst)}, too close ${hug} steps`)
  s.self.speed = 0; f.run(4)
  const still = w.band.field().map(m => f1(m.speed)), ds = w.band.field().map(m => f1(Math.hypot(m.x - s.self.x, m.z - s.self.z)))
  ok('and stand still when he does', still.every(v => v === 0), `speed ${still} distance ${ds}`)
  // he jumps to the other side of the wall, which is 80 wide
  s.self.x = 0; s.self.z = 14
  for (const m of w.band.field()) { m.x = 0; m.z = 40 }
  let sec = 0
  while (sec < 40 && w.band.field().some(m => Math.hypot(m.x - s.self.x, m.z - s.self.z) > 6)) { f.run(0.5); sec += 0.5 }
  ok('round a long wall', sec < 25, `${sec} s`)
  s.self.x = -100; s.self.z = -100; sec = 0
  while (sec < 60 && w.band.field().some(m => Math.hypot(m.x - s.self.x, m.z - s.self.z) > 6)) { f.run(0.5); sec += 0.5 }
  ok('from far away', sec < 25, `140 away in ${sec} s`)
  // a post, and work in the village
  w.band.order(three[0], 'giu', 10, 40); w.band.order(three[1], 'lam')
  f.run(40)
  const a = w.band.mate(three[0]), b = w.band.mate(three[1])
  ok('at the post', Math.hypot(a.x - 10, a.z - 40) < 2, `${f1(a.x)} ${f1(a.z)}`)
  ok('in the village', Math.hypot(b.x, b.z) < 70 && !f.walls.has(w.grid.cz(b.z) * N + w.grid.cx(b.x)), `${f1(b.x)} ${f1(b.z)}`)
}

function war() {
  console.log('\nwar')
  const f = fake(11), { w } = f, { s, foes } = { s: w.s, foes: w.s.foes }
  f.build('khach', 80, 80); f.build('loi', 0, 0); f.build('thieu', -14, 10)
  for (const id of three) join(f, id)
  w.band.order(three[2], 'giu', 12, 22)
  s.self.x = 0; s.self.z = 20
  for (const m of w.band.field()) { m.x = s.self.x; m.z = s.self.z + 2 }
  f.evs.length = 0; f.phase('giac')
  let left = 0, t = 0, far = 0, wave = 0
  const lv = w.band.field().map(m => m.level), was = s.killed
  f.run(120, () => {
    t += 1 / 30
    if (t > wave * 6) { wave++; w.army.spawn(wave % 5 ? 'bo' : 'khien', wave % 5 ? 4 : 1, w.rng.range(-14, 14), 46, 4) }
    for (const m of w.band.field()) if (m.order === 'theo') far = Math.max(far, Math.hypot(m.x - s.self.x, m.z - s.self.z))
    left = foes.n
  })
  const lines = f.evs.filter(e => e.t === 'noi')
  console.log(`      killed ${s.killed - was}, left ${left}, blows ${f.blows}, shots ${f.shots}, skills ${JSON.stringify(f.casts)}, lines ${lines.length}`)
  console.log('      ' + s.mates.filter(m => m.state === 'theo' || m.state === 'nga').map(m => `${m.id} ${m.state} lv${m.level} xp${m.xp}/${NEXT_XP_MATE(m.level)} hp${f1(m.hp)}/${m.maxHp}`).join(', '))
  ok('they kill', s.killed - was > 50)
  ok('both by hand and by bow', f.blows > 20 && f.shots > 20)
  ok('they stay within the leash', far < 14 + 6, f1(far))
  ok('skills are used', Object.keys(f.casts).length > 0 && heard(f, 'chieu') > 0)
  ok('they do not chatter', lines.length <= 120 / 9 + 4, lines.length)
  ok('levels', s.mates.some((m, i) => m.level > (lv[i] ?? 1)))

  // whoever fell today is stood up again for the rest of the test
  if (!w.band.field().length) w.band.dawn()
  const up = s.mates.filter(m => m.state === 'theo').sort((a, b) => b.level - a.level)[0]
  up.points += 3
  const root = HERO[up.id].tree.find(q => !q.need.length)!, next = HERO[up.id].tree.find(q => q.need.length)!, sk = HERO[up.id].tree.find(q => q.skill)
  ok('not before what comes first', !w.band.learn(up.id, next.id))
  const p = up.points
  ok('learns', w.band.learn(up.id, root.id) && up.points === p - root.cost && !w.band.learn(up.id, root.id), root.id)
  if (sk) {
    const was = JSON.stringify(w.band.skill(up.id))
    up.learnt.push(sk.id)
    ok('and the skill grows', JSON.stringify(w.band.skill(up.id)) !== was, `cd ${HERO[up.id].skill.cd} > ${w.band.skill(up.id).cd}, power ${HERO[up.id].skill.power} > ${w.band.skill(up.id).power}`)
  }
  s.stock.tien = 100
  const xp = up.level * 1e6 + up.xp
  ok('coins teach', w.band.train(up.id, 60) && s.stock.tien === 40 && up.level * 1e6 + up.xp > xp && !w.band.train(up.id, 500))

  f.casts[HERO[up.id].skill.move] = 0; up.cd = 0
  ok('on order', w.band.order(up.id, 'chieu', up.x + 4, up.z) && f.casts[HERO[up.id].skill.move] === 1 && up.cd > 0 && !w.band.order(up.id, 'chieu', 0, 0))

  // dusk
  foes.n = 0; f.phase('chieu')
  const lay = s.bodies.length
  f.run(45)
  ok('they carry the dead', s.bodies.length < lay - 10, `${lay} > ${s.bodies.length} in 45 s, ${s.stock.tien} coins`)
  ok('nobody is left hanging', s.bodies.every(b => b.by === 0 || b.by === 3))

  // a quiet night teaches them all
  const wise = w.band.field().map(m => m.level * 1e6 + m.xp)
  s.report.quiet = true; f.phase('dem'); f.run(0.1); s.report.quiet = false
  ok('a quiet night is worth something', w.band.field().every((m, i) => m.level * 1e6 + m.xp > wise[i]))

  // down, and up again
  const who = w.band.field()[0], s0 = heard(f, 'ngaTuong')
  w.band.hurt(who.id, 99999, 0, 0)
  f.run(0.1)
  ok('goes down', (who.state as string) === 'nga' && heard(f, 'ngaTuong') > s0 && !w.band.field().includes(who) && !w.band.order(who.id, 'chieu', 0, 0))
  f.run(25)
  ok('is carried to the fire', Math.hypot(who.x, who.z) < 13, `${f1(who.x)} ${f1(who.z)}`)
  w.band.dawn()
  ok('gets up at dawn', (who.state as string) === 'theo' && who.hp === who.maxHp && w.band.field().includes(who))
  const want = Math.round(w.band.stat(who.id, 'mau', HERO[who.id].base.hp * GROW(who.level)))
  ok('health by level', who.maxHp === want, `${who.maxHp} at level ${who.level}`)
}

/** each of the twenty alone against thirty: nobody useless, nobody a god, every move used */
function duel() {
  console.log('\neach alone with the chieftain, 30 men in three waves and a shield wall, 60 s')
  const moves: Record<string, number> = {}
  for (const id of HEROES) {
    const f = fake(21), { w } = f, { s } = w
    f.build('loi', 0, 0)
    const m = join(f, id)
    s.self.x = 0; s.self.z = 20; m.x = 1; m.z = 22; f.evs.length = 0; s.foes.n = 0
    const was = s.killed; let t = 0, wave = 0
    f.phase('giac')
    f.run(60, () => { t += 1 / 30; if (t > wave * 12 && wave < 4) { wave++; w.army.spawn(wave === 4 ? 'khien' : 'bo', wave === 4 ? 4 : 10, 0, 40, 4) } })
    moves[HERO[id].skill.move] = (moves[HERO[id].skill.move] ?? 0) + (f.casts[HERO[id].skill.move] ?? 0)
    console.log(`      ${id.padEnd(16)} ${HERO[id].way} ${HERO[id].skill.move.padEnd(6)} killed ${String(s.killed - was).padStart(2)}/34  hp ${String(Math.round(m.hp)).padStart(4)}/${m.maxHp}  skill x${f.casts[HERO[id].skill.move] ?? 0}  level ${m.level}`)
  }
  ok('every move finds its moment', Object.entries(moves).every(([k, n]) => n > 0 || k === 'chua' || k === 'goi'), JSON.stringify(moves))
}

function cost() {
  console.log('\ncost')
  const f = fake(31), { w } = f, { s } = w
  for (let i = 0; i < 3; i++) f.build('khach', 80, 60 + i * 12, 3)
  for (const id of HEROES) join(f, id)
  HEROES.forEach((h, i) => { if (i % 3) w.band.order(h, i % 3 === 1 ? 'giu' : 'lam', Math.sin(i) * 14, Math.cos(i) * 14) })
  s.self.x = 0; s.self.z = 14; f.phase('giac')
  for (const m of w.band.field()) { m.x = Math.sin(m.x) * 14; m.z = Math.cos(m.z) * 14 }
  let sum = 0, n = 0, top = 0
  for (let i = 0; i < 900; i++) {
    if (s.foes.n < 400) w.army.spawn('bo', 200, 0, 20, 14)
    const a = performance.now(); w.band.step(1 / 30); const d = performance.now() - a
    if (i > 100) { sum += d; n++; top = Math.max(top, d) }
  }
  ok('twenty of them among 500', sum / n < 1.5, `${(sum / n).toFixed(3)} ms a step, worst ${top.toFixed(2)} (with a stand-in that looks at every foe)`)
}

/** the same people among the real rules: land, walls, army, fire */
async function that() {
  const lack = ['land', 'grid', 'army', 'dead', 'town', 'me', 'days'].filter(k => !existsSync(new URL(`../../src/loa/sim/${k}.ts`, import.meta.url)))
  if (lack.length) { ok('the real rules are all there', false, `not yet: ${lack.join(', ')}`); return }
  const { Sim } = await import('../../src/loa/sim/sim.ts')
  const sim = new Sim(+(process.argv[3] ?? 7)), { w, s } = sim, { band, land } = w, seen: Record<string, number> = {}, said: string[] = []
  const slow: string[] = []
  let worst = 0, sum = 0, steps = 0
  const inner = band.step
  band.step = dt => { const a = performance.now(); inner(dt); const d = performance.now() - a; sum += d; steps++; if (steps > 300) { worst = Math.max(worst, d); if (d > 1) slow.push(`${f1(d)}@${steps}`) } }
  const run = (sec: number, each?: () => void) => { for (let t = 0; t < sec; t += 1 / 30) { sim.step(1 / 30); s.self.hp = s.self.maxHp; if (s.works[0]) s.works[0].hp = s.works[0].maxHp; each?.(); for (const e of sim.drain()) { seen[e.t] = (seen[e.t] ?? 0) + 1; if (e.t === 'noi') said.push(`${HERO[e.hero].name}: ${e.text}`) } } }
  const rich = () => { for (const r of RES) s.stock[r] = 9999 }
  const put = (kind: WorkKind, r0 = 8) => {
    rich()
    for (let r = r0; r < 60; r += 2) for (let a = 0; a < 24; a++) if (sim.build(kind, Math.sin(a * 0.26) * r, Math.cos(a * 0.26) * r, 0)) return s.works.at(-1)!
    ok(`a place for ${kind}`, false); return s.works[0]
  }
  s.room = 99999
  rich(); sim.build('loi', 0, 0, 0)
  for (let i = 0; i < 4; i++) { rich(); sim.raise(s.works[0].id); run(0.2) }
  const kh = put('khach'); rich(); sim.raise(kh.id); put('thieu', 12); put('choiNo', 14); put('lan', 14); put('xuong', 14)
  run(0.5)
  ok('seats by the guest house', s.seats === SEATS + 2 * kh.level, s.seats)

  // to each camp, and what they ask is granted
  for (const id of three) {
    const m = band.mate(id), wish = HERO[id].wish
    s.self.x = m.x + 1.6; s.self.z = m.z; run(0.3)
    const n = sim.near()
    ok(`${id} at ${f1(m.x)} ${f1(m.z)}, ${Math.round(Math.hypot(m.x, m.z))} from home, offers a talk`, n?.kind === 'tuong' && n.hero === id && land.open(m.x, m.z), n?.say)
    band.talk(id); run(0.1)
    if (wish.t === 'gop') s.stock[wish.res] = wish.n
    else if (wish.t === 'diet') { s.killed += wish.n; for (let i = 0; i < wish.n; i++) w.say({ t: 'chet', kind: wish.foe ?? 'bo', x: 0, y: 0, z: 0, mine: true, body: false }) }
    else if (wish.t === 'giu') { for (let i = 0; i < wish.n; i++) { w.say({ t: 'pha', phase: 'giac', day: 1 }); w.say({ t: 'pha', phase: 'chieu', day: 1 }) } }
    else if (wish.t === 'gomXac') w.say({ t: 'xacThieu', n: wish.n, coins: 0, x: 0, y: 0, z: 0 })
    else if (wish.t === 'cap') { s.self.level = Math.max(s.self.level, wish.n); w.say({ t: 'lenCap', who: 'self', level: s.self.level }) }
    else for (let i = 0; i < wish.n; i++) { const b = put(wish.kind, 16); while (b.level < wish.level) { rich(); if (!sim.raise(b.id)) break } }
    run(0.1); band.talk(id); run(0.1)
    ok(`  ${wish.t}: comes along`, (m.state as string) === 'theo', `${m.done}/${wish.n}`)
  }

  // home again on foot, as the crow flies where the land allows it
  s.self.x = 0; s.self.z = 12
  let sec = 0
  while (sec < 90 && band.field().some(m => Math.hypot(m.x - s.self.x, m.z - s.self.z) > 7)) { run(0.5); sec += 0.5 }
  ok('all three come home', sec < 60, `${sec} s`)

  sim.horn(); run(0.1)
  const first = s.killed
  let far = 0, wet = 0, inside = 0, t = 0
  run(120, () => {
    t += 1 / 30
    if (s.foes.n < 60) w.army.spawn(w.rng.chance(0.15) ? 'khien' : 'bo', 6, w.rng.range(-20, 20), 40, 5)
    for (const m of band.field()) { far = Math.max(far, Math.hypot(m.x - s.self.x, m.z - s.self.z)); if (!land.open(m.x, m.z)) wet++; const id = w.grid.at[w.grid.cz(m.z) * N + w.grid.cx(m.x)], b = id >= 0 ? w.town.get(id) : null; if (b && !b.ruined && !WORK[b.kind].flat && b.kind !== 'cong') inside++ }
  })
  console.log(`      fell ${s.killed - first}, ${s.foes.n} left; ${band.field().length} on their feet; events ${JSON.stringify(seen)}`)
  console.log('      ' + s.mates.filter(m => m.state === 'theo' || m.state === 'nga').map(m => `${m.id} ${m.state} lv${m.level} hp${f1(m.hp)}/${m.maxHp} at ${f1(m.x)} ${f1(m.z)}`).join(', '))
  ok('they fight', (seen.chem ?? 0) > 20 && (seen.chieu ?? 0) > 0)
  ok('within the leash', far < 20, f1(far))
  ok('never in the water or in a house', wet + inside === 0, `${wet} ${inside}`)
  ok('they learn from it', s.mates.some(m => m.state !== 'xa' && (m.level > 1 || m.xp > 0)))

  const one = band.field()[0]
  if (one) {
    band.hurt(one.id, 1e6, 0, 0); run(0.1)
    ok('goes down', (one.state as string) === 'nga')
    run(20)
  }
  w.army.rout('chay'); for (let i = 0; i < 400 && (s.phase as string) !== 'chieu'; i++) run(0.5)
  const lay = s.bodies.length
  ok('dusk', (s.phase as string) === 'chieu', `${s.phase}, ${lay} bodies`)
  run(30)
  ok('bodies come in', s.bodies.length < lay || !lay, `${lay} > ${s.bodies.length}`)
  s.bodies.length = 0
  for (let i = 0; i < 400 && s.day === 1; i++) run(0.5)
  ok('next morning everybody is up and whole', s.day === 2 && three.every(id => { const m = band.mate(id); return m.state === 'theo' && m.hp === m.maxHp }))
  const text = sim.save(), again = new Sim(1, text)
  ok('a save keeps them', three.every(id => again.w.band.mate(id).state === 'theo' && again.w.band.mate(id).level === band.mate(id).level) && again.w.band.field().length === band.field().length)
  ok('time', sum / steps < 0.4, `${(sum / steps).toFixed(3)} ms a step, worst ${worst.toFixed(2)}, over 1 ms: ${slow.length} ${slow.slice(0, 12).join(' ')}`)
  console.log(said.slice(0, 14).map(q => '      ' + q).join('\n'))
}

if (process.argv[2] === 'that') await that()
else { friends(); walks(); war(); duel(); cost() }
console.log(bad ? `\n${bad} BAD` : '\nall well')
process.exit(bad ? 1 : 0)
