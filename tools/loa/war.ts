/**
 * The war without a page: does the crowd get there, does a gap draw it, how long does a step take, does anything leak?
 *   node tools/loa/war.ts            all of it, on the real land and grid with stand-ins for the other parts
 *   node tools/loa/war.ts time       only the timing, 2400 at once
 *   node tools/loa/war.ts real       one invasion in the real Sim, as soon as all its parts are there
 *   node tools/loa/war.ts map [gap]  the ring, or the ring with a gap, printed from above every ten seconds
 */
import { Rng } from '../../src/core/math.ts'
import { BOSS_ACT, FOE, MAX_FOES, SELF, STEP, WEAPON, WORK } from '../../src/loa/core/data.ts'
import { CELL, DO, FOES, HALF, HEROES, N, RES } from '../../src/loa/core/types.ts'
import type { Body, Ev, FoeKind, Mate, MoveKind, Skill, State, Work, WorkKind, World } from '../../src/loa/core/types.ts'
import { makeLand } from '../../src/loa/sim/land.ts'
import { makeGrid } from '../../src/loa/sim/grid.ts'
import { makeArmy, newFoes, type Ranks } from '../../src/loa/sim/army.ts'
import { makeFire, type Guns } from '../../src/loa/sim/fire.ts'
import { alone } from './alone.ts'

const only = process.argv[2] ?? 'all'
let bad = 0
const check = (what: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`${ok ? '  ok  ' : ' FAIL '} ${what}${note ? `: ${note}` : ''}`) }

// ---------------------------------------------------------------- a small world: real land, grid, army and fire, the rest played

interface Tally { evs: Ev[]; most: Record<string, number>; coins: number; xp: number; mePain: number; mePains: number; fell: Record<string, number>; bodies: number }
function world(seed = 3): { w: World; t: Tally; step(): void; add(kind: WorkKind, x: number, z: number, level?: number, turn?: 0 | 1 | 2 | 3): Work } {
  const t: Tally = { evs: [], most: {}, coins: 0, xp: 0, mePain: 0, mePains: 0, fell: {}, bodies: 0 }
  const made = makeLand(seed), foes = newFoes()
  const mates = HEROES.map(id => ({ id, state: 'xa', hp: 200, maxHp: 200, x: 0, y: 0, z: 0, face: 0, speed: 0, order: 'theo' }) as unknown as Mate)
  const s = {
    seed, phase: 'giac', day: 5, endless: false, t: 0, left: 1e9, length: 1e9, time: 0, stock: Object.fromEntries(RES.map(r => [r, 0])), room: 1e9,
    self: { x: 0, y: 0, z: 8, face: 0, speed: 0, hp: SELF.hp, maxHp: SELF.hp, down: 0, dash: 0, load: [] }, mates, folk: [], wilds: made.wilds, lairs: [], dens: {}, works: [], foes, chiefs: [], bodies: [],
    killed: 0, report: { killed: 0, coins: 0, rose: 0 }, marks: {}, toCome: 0,
  } as unknown as State
  const w = alone({ s, land: made.land, rng: new Rng(seed), input: {}, say: (e: Ev) => { t.evs.push(e) } } as unknown as World)
  w.grid = makeGrid(w)
  let id = 1, bid = 1
  w.dead = {
    fall(kind, x, z, face) { t.bodies++; if (s.bodies.length < 1200) s.bodies.push({ id: bid++, kind, x, y: 0, z, face, t: 0, by: 0, seed: 0.5 }) },
    near(x, z, r) { let b: Body | null = null, d = r * r; for (const q of s.bodies) { const e = (q.x - x) ** 2 + (q.z - z) ** 2; if (e < d) { d = e; b = q } } return b },
    take() {}, drop() {}, burn: () => 0, wake() {}, step() {},
  }
  w.town = {
    hurt(i: number, dmg: number) {
      const b = s.works.find(q => q.id === i)
      if (!b || b.ruined) return false
      b.hp -= dmg; b.hurtT = 0
      if (b.hp > 0) return false
      t.fell[b.kind] = (t.fell[b.kind] ?? 0) + 1
      b.ruined = true; w.grid.clear(b); s.works.splice(s.works.indexOf(b), 1)
      return true
    },
    gain(r: string, n: number) { if (r === 'tien') t.coins += n }, get: (i: number) => s.works.find(q => q.id === i) ?? null,
  } as unknown as World['town']
  w.me = { stat: (_: string, b: number) => b, hurt(d: number) { t.mePain += d; t.mePains++ }, xp(n: number) { t.xp += n } } as unknown as World['me']
  w.band = { field: () => mates.filter(m => m.state === 'theo'), mate: (i: string) => mates.find(m => m.id === i)!, hurt(i: string, d: number) { const m = mates.find(m => m.id === i)!; t.mePain += d; m.hp = Math.max(1, m.hp - d) }, xp() {}, stat: (_: string, __: string, b: number) => b } as unknown as World['band']
  w.army = makeArmy(w); w.fire = makeFire(w)
  return {
    w, t,
    step() {
      s.time += STEP; s.t += STEP
      ;(w.grid as { step(dt: number): void }).step(STEP)
      for (const b of s.works) { b.age += STEP; b.hurtT += STEP }
      w.army.step(STEP); w.fire.step(STEP)
      const n: Record<string, number> = {}
      for (const e of t.evs) n[e.t] = (n[e.t] ?? 0) + 1
      for (const k in n) t.most[k] = Math.max(t.most[k] ?? 0, n[k])
      t.evs.length = 0
    },
    add(kind, x, z, level = 1, turn = 0) {
      const c = w.grid.cover(kind, x, z, turn), hp = WORK[kind].hp[level - 1]
      const b = { id: id++, kind, level, x: c.x, z: c.z, turn, hp, maxHp: hp, aim: 0, sinceShot: 9, age: 9, hurtT: 9, ruined: false, t: 0 } as Work
      s.works.push(b); w.grid.put(b)
      return b
    },
  }
}
type W = ReturnType<typeof world>

/** a square ring of walls `half` cells from the middle; `gap(cx, cz)` leaves cells out */
function ring(g: W, half: number, level: number, gap: (x: number, z: number) => boolean = () => false) {
  for (let i = -half; i < half; i++) for (const [x, z] of [[i, -half], [i, half - 1], [-half, i], [half - 1, i]]) {
    if ((x === -half || x === half - 1) && (z === i) === false && Math.abs(z) > half) continue
    const wx = (x + 0.5) * CELL, wz = (z + 0.5) * CELL
    if (gap(wx, wz) || g.w.grid.at[g.w.grid.cz(wz) * N + g.w.grid.cx(wx)] >= 0) continue
    g.add('luy', wx, wz, level)
  }
}
const inside = (x: number, z: number, half: number) => Math.abs(x) < half * CELL && Math.abs(z) < half * CELL

function sane(g: W): string {
  const f = g.w.s.foes, seen = new Set<number>()
  for (let i = 0; i < f.n; i++) {
    if (!(f.hp[i] > 0)) return `row ${i} is dead but still there`
    for (const c of [f.x, f.y, f.z, f.face, f.speed]) if (!Number.isFinite(c[i])) return `row ${i} (${FOES[f.kind[i]]}) is not a number`
    if (Math.abs(f.x[i]) > HALF || Math.abs(f.z[i]) > HALF) return `row ${i} left the world`
    if (seen.has(f.id[i])) return `id ${f.id[i]} twice`
    seen.add(f.id[i])
    if (g.w.army.row(f.id[i]) !== i) return `id ${f.id[i]} does not find its row`
  }
  if (g.w.s.chiefs.some(c => g.w.army.row(c.id) < 0)) return 'a chief without a body'
  return ''
}
const MIX: [FoeKind, number][] = [['bo', 0.55], ['cung', 0.15], ['ky', 0.12], ['khien', 0.1], ['xe', 0.02], ['nem', 0.02], ['phap', 0.04]]
function pour(g: W, n: number, gates: number[]) {
  for (const [k, q] of MIX) for (const i of gates) {
    const p = g.w.land.gates[i % g.w.land.gates.length]
    g.w.army.spawn(k, Math.round((n * q) / gates.length), p.x, p.z, 11)
  }
}
const stats = (a: number[]) => { const b = [...a].sort((p, q) => p - q), at = (q: number) => b[Math.min(b.length - 1, Math.floor(b.length * q))]; return { mean: a.reduce((p, q) => p + q, 0) / a.length, p50: at(0.5), p99: at(0.99), max: b[b.length - 1] } }
const ms = (a: number[]) => { const q = stats(a); return `mean ${q.mean.toFixed(2)} ms, median ${q.p50.toFixed(2)}, 99% ${q.p99.toFixed(2)}, worst ${q.max.toFixed(2)}` }

function map(g: W, half = 60, cell = 2) {
  const f = g.w.s.foes, rows: string[] = []
  for (let z = -half; z < half; z += cell * 2) {
    let line = ''
    for (let x = -half; x < half; x += cell) {
      const id = Math.max(g.w.grid.at[g.w.grid.cz(z + 0.5) * N + g.w.grid.cx(x + 0.5)], g.w.grid.at[g.w.grid.cz(z + 2.5) * N + g.w.grid.cx(x + 0.5)]), b = g.w.s.works.find(q => q.id === id)
      let n = 0
      for (let i = 0; i < f.n; i++) if (f.x[i] >= x && f.x[i] < x + cell && f.z[i] >= z && f.z[i] < z + cell * 2) n++
      line += n ? (n > 9 ? '@' : String(n)) : b ? (b.kind === 'luy' ? '#' : b.kind === 'loi' ? 'L' : 'T') : g.w.land.open(x + 1, z + 1) ? ' ' : '~'
    }
    rows.push(line)
  }
  console.log(rows.join('\n'))
}

// ---------------------------------------------------------------- the tests

function reach() {
  console.log('\n2400 from two gates against a closed ring (bamboo), no towers')
  const g = world(), { s } = g.w, H = 14
  g.add('loi', 0, 0, 2).hp = 1e9; ring(g, H, 1)
  s.self.x = 0; s.self.z = 0; s.self.down = 1
  pour(g, 2400, [0, 1])
  const n0 = s.foes.n, near = new Set<number>()
  let first = 0, breach = 0
  for (let i = 0; i < 30 * 170; i++) {
    g.step()
    const f = s.foes
    for (let j = 0; j < f.n; j++) if (Math.hypot(f.x[j], f.z[j]) < H * CELL * 1.42 + (FOE[FOES[f.kind[j]]].reach > 3 ? FOE[FOES[f.kind[j]]].reach : 5)) near.add(f.id[j])
    if (!first && near.size) first = i / 30
    if (!breach && g.t.fell.luy) breach = i / 30
    if (only === 'map' && i % 300 === 0) { console.log(`\n${(i / 30).toFixed(0)} s, ${near.size} near, fell`, g.t.fell); map(g) }
    if (!s.works.some(b => b.kind === 'loi')) { console.log(`       the fire went out after ${(i / 30).toFixed(0)} s`); break }
  }
  check('all of them get to the wall', near.size > n0 * 0.985, `${near.size} of ${n0}; the first after ${first.toFixed(0)} s, first breach after ${breach.toFixed(0)} s, fallen: ${JSON.stringify(g.t.fell)}`)
  check('nothing is broken', !sane(g), sane(g))
}

function gap() {
  console.log('\n600 against a laterite ring with a gap of three cells')
  const g = world(), { s } = g.w, H = 14
  // on the far side from the first gate, so that it is not simply on their way
  const p = g.w.land.gates[0], side = Math.abs(p.x) > Math.abs(p.z) ? 'z' : 'x', wide = 3 * CELL
  g.add('loi', 0, 0, 2).hp = 1e9
  ring(g, H, 3, (x, z) => (side === 'x' ? x > H * CELL - 3 && Math.abs(z) < wide / 2 : z > H * CELL - 3 && Math.abs(x) < wide / 2))
  s.self.down = 1
  g.w.army.spawn('bo', 480, p.x, p.z, 9); g.w.army.spawn('ky', 60, p.x, p.z, 9); g.w.army.spawn('khien', 60, p.x, p.z, 9)
  const out = new Map<number, boolean>()
  let by = 0, over = 0
  for (let i = 0; i < 30 * 150; i++) {
    g.step()
    const f = s.foes
    for (let j = 0; j < f.n; j++) {
      const id = f.id[j], is = inside(f.x[j], f.z[j], H - 0.5), was = out.get(id)
      if (was === false && is) { const at = side === 'x' ? Math.abs(f.z[j]) < wide && f.x[j] > 0 : Math.abs(f.x[j]) < wide && f.z[j] > 0; if (at) by++; else over++ }
      out.set(id, is)
    }
    if (only === 'map' && i % 300 === 0) { console.log(`\n${(i / 30).toFixed(0)} s: ${by} through the gap, ${over} elsewhere`); map(g) }
    if (!s.works.some(b => b.kind === 'loi')) break
  }
  check('the gap draws them', by > 300 && by > over * 4, `${by} through the gap, ${over} elsewhere, walls fallen: ${g.t.fell.luy ?? 0}`)
}

/** The same battle three times over. A step does the same work each time, so the quickest of the three is what it costs when nobody else wants the machine. */
function time() {
  console.log(`\n${MAX_FOES} at once, 12 crossbow towers, 4 throwers, 4 cannon, gongs, spikes, the chieftain and three generals: time of army + fire`)
  const runs = [siege(), siege(), siege()], best = (k: 'a' | 'b') => runs[0][k].map((_, i) => Math.min(runs[0][k][i], runs[1][k][i], runs[2][k][i]))
  const a = best('a'), b = best('b'), q = stats(a.map((v, i) => v + b[i])), raw = stats(runs[2].a)
  console.log(`       army ${ms(a)}\n       fire ${ms(b)}\n       ${runs[0].killed} felled meanwhile, heap ${runs.map(o => o.heap.toFixed(1)).join(', ')} MB more; as the clock saw the last run: mean ${raw.mean.toFixed(2)}, 99% ${raw.p99.toFixed(2)}`)
  check('well under 5 ms a step', q.mean < 3 && q.p99 < 5, `together mean ${q.mean.toFixed(2)}, 99% ${q.p99.toFixed(2)}`)
  check('the same seed gives the same battle', runs.every(o => o.killed === runs[0].killed && o.sum === runs[0].sum), runs.map(o => o.killed).join(', '))
}
function siege() {
  const g = world(), { s, army, fire } = g.w, H = 15
  g.add('loi', 0, 0, 4); ring(g, H, 3)
  for (const b of s.works) if (b.kind === 'luy') b.hp = b.maxHp = 1e7
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.add('choiNo', Math.sin(a) * 22, Math.cos(a) * 22, 3) }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.3; g.add('mayDa', Math.sin(a) * 14, Math.cos(a) * 14, 3); g.add('thanCo', Math.sin(a + 0.5) * 15, Math.cos(a + 0.5) * 15, 3) }
  g.add('chieng', 0, 17, 3); g.add('noThan', 17, 0, 3)
  for (let i = -H - 2; i < H + 2; i++) g.add('chong', (i + 0.5) * CELL, -(H + 1.5) * CELL, 3)
  for (const b of s.works) if (b.kind !== 'luy') b.hp = b.maxHp = 1e7
  s.self.x = 0; s.self.z = -24
  for (let i = 0; i < 3; i++) { s.mates[i].state = 'theo'; s.mates[i].x = 6 * i - 6; s.mates[i].z = -26 }
  const a: number[] = [], b: number[] = [], heap0 = process.memoryUsage().heapUsed
  for (let i = 0; i < 30 * 70; i++) {
    // always full: whoever falls is replaced at the gates
    if (s.foes.n < MAX_FOES) pour(g, MAX_FOES - s.foes.n + 20, [0, 1])
    s.time += STEP
    ;(g.w.grid as { step(dt: number): void }).step(STEP)
    const t0 = performance.now(); army.step(STEP)
    const t1 = performance.now(); fire.step(STEP)
    const t2 = performance.now()
    if (i > 60) { a.push(t1 - t0); b.push(t2 - t1) }
    g.t.evs.length = 0; s.bodies.length = 0; s.self.hp = 1e6
  }
  const wrong = sane(g)
  if (wrong) check('nothing is broken', false, wrong)
  return { a, b, killed: s.killed, sum: s.foes.x.reduce((p, q) => p + q, 0), heap: (process.memoryUsage().heapUsed - heap0) / 1e6 }
}

const MOVES: MoveKind[] = ['mua', 'lao', 'quay', 'xuyen', 'giam', 'hich', 'chua', 'khieu', 'coc', 'lua', 'song', 'goi']
const skill = (move: MoveKind, plus: Partial<Skill> = {}): Skill => ({ id: move, name: move, text: '', move, cd: 10, power: move === 'hich' ? 0.3 : 30, r: 4, len: move === 'lao' || move === 'xuyen' || move === 'song' ? 14 : 0, dur: 4, count: 6, look: 'vang', ...plus })

function moves() {
  console.log('\nevery move once into a crowd of 120 foot soldiers standing 8 away')
  for (const m of [...MOVES, 'voi' as const]) {
    const g = world(), { s, army, fire } = g.w
    g.add('loi', 0, 0, 1)
    s.self.x = -40; s.self.z = 0
    while (!g.w.land.open(s.self.x, s.self.z)) s.self.z += 2
    const x0 = s.self.x, z0 = s.self.z
    army.spawn('bo', 120, x0 + 8, z0, 4)
    for (let i = 0; i < 3; i++) { g.step() }
    const f = s.foes, sum = () => { let q = 0; for (let i = 0; i < f.n; i++) q += f.hp[i]; return q }, hp = sum(), mid = () => { let q = 0; for (let i = 0; i < f.n; i++) q += f.x[i] - x0; return q / f.n }, d0 = mid()
    const near = m === 'quay' || m === 'giam' || m === 'khieu'
    if (near) { s.self.x += 7 }
    s.self.hp = 60
    fire.cast('self', m === 'voi' ? skill('goi', { len: 16, r: 1.6, count: 3, power: 60 }) : skill(m), s.self.x, s.self.z, x0 + 8, z0, 1)
    const zeal = fire.zeal(s.self.x, s.self.z)
    let shut = 0
    for (let i = 0; i < 30 * 6; i++) { g.step(); if (i === 40) shut = mid(); const q = sane(g); if (q) { check(m, false, q); break } }
    console.log(`       ${m.padEnd(6)} took ${(((hp - sum()) / hp) * 100).toFixed(0).padStart(3)}% of their health, felled ${String(120 - f.n).padStart(3)}, crowd moved ${(shut - d0).toFixed(1)}, zeal ${zeal.toFixed(2)}, chieftain moved ${(s.self.x - x0 - (near ? 7 : 0)).toFixed(1)}, hp ${s.self.hp.toFixed(0)}, still going ${(fire as Guns).fields.length}`)
  }
}

function duel() {
  console.log('\nthe three generals of the enemy, each against the chieftain standing still, then against a wall')
  for (const kind of ['toaDo', 'oMaNhi', 'thoatHoan'] as const) {
    const g = world(), { s, army } = g.w
    g.add('loi', 0, 0, 2); ring(g, 9, 3)
    s.self.x = 0; s.self.z = -26
    army.spawn(kind, 1, 0, -44, 0)
    const id = s.foes.id[0], acts: Record<string, number> = {}
    let hits = 0
    const say = g.w.say
    g.w.say = e => { if (e.t === 'bossDon') { acts[e.act] = (acts[e.act] ?? 0) + 1; hits++; if (!Number.isFinite(e.x + e.z + e.dx + e.dz) || !BOSS_ACT[e.kind][e.act]) check('bossDon', false, JSON.stringify(e)) } say(e) }
    for (let i = 0; i < 30 * 40; i++) { if (i === 600 || i === 900) { const r = army.row(id); if (r >= 0) s.foes.hp[r] = s.foes.maxHp[r] * (i === 600 ? 0.5 : 0.25) } g.step() }
    const one = { ...acts }, pain = g.t.mePain
    s.self.down = 1
    for (let i = 0; i < 30 * 40; i++) g.step()
    check(kind, hits > 6 && pain > 0 && !!g.t.fell.luy, `against a man ${JSON.stringify(one)} for ${pain.toFixed(0)}; then ${JSON.stringify(acts)}, walls fallen ${g.t.fell.luy ?? 0}, foes ${s.foes.n}, stage ${s.chiefs[0]?.stage}`)
    const r = army.row(id)
    army.hurt(r, 1e6, 'noThan', true)
    g.step()
    check('  gone when felled', !s.chiefs.length && army.row(id) < 0 && !sane(g), sane(g))
  }
}

function odds() {
  console.log('\nrules one by one')
  const g = world(), { s, army, fire } = g.w, f = s.foes
  g.add('loi', 0, 0, 1); s.self.down = 1
  const at = (() => { for (let x = 30; x < 90; x += 2) if (g.w.land.open(x, 0) && g.w.land.open(x + 6, 0) && g.w.land.y(x, 0) > 0.5) return x; return 40 })()
  // spikes: three times as much for horses
  const c = g.add('chong', at, 0, 1), hpOf = (id: number) => { const r = army.row(id); return r < 0 ? 0 : f.hp[r] }
  army.spawn('bo', 1, c.x, c.z, 0); army.spawn('ky', 1, c.x, c.z, 0)
  const a = f.id[0], b = f.id[1]
  g.step()
  const da = FOE.bo.hp - hpOf(a), db = (FOE.ky.hp - hpOf(b)) / (1 - FOE.ky.armor)
  check('spikes hurt horses three times as much', da > 0 && Math.abs(db / da - 3) < 0.05, `${da.toFixed(1)} and ${db.toFixed(1)}`)
  for (let i = 0; i < 9; i++) g.step()
  check('and not again at once', Math.abs(FOE.bo.hp - hpOf(a) - da) < 0.01)
  army.rout('rut')
  for (let i = 0; i < 30 * 15; i++) g.step()
  check('runaways are gone after a while, and nobody felled them', f.n === 0, `left ${f.n}, felled ${s.killed}`)
  // dawn burns the dead, without pay
  army.spawn('xac', 60, at, 0, 5); army.spawn('xacGiap', 10, at, 0, 5)
  for (let i = 0; i < 60; i++) g.step()
  const k0 = s.killed, c0 = g.t.coins
  army.rout('chay')
  for (let i = 0; i < 30 * 3.2; i++) g.step()
  check('dawn burns the dead', f.n === 0 && s.killed === k0 && g.t.coins === c0, `left ${f.n}`)
  // the dead pay when put down
  army.spawn('xac', 50, at, 0, 5); g.step()
  const seen: Ev[] = [], say = g.w.say
  g.w.say = e => { seen.push(e); say(e) }
  army.blast(at, 0, 9, 500, 'phao', true)
  g.step()
  const roi = seen.filter(e => e.t === 'roi').reduce((q, e) => q + (e.t === 'roi' ? e.n : 0), 0), chet = seen.filter(e => e.t === 'chet').length, trung = seen.filter(e => e.t === 'trung').length
  check('the dead drop coins, told and paid alike', g.t.coins - c0 === 100 && roi === 100 && chet === 40, `${g.t.coins - c0} paid, ${roi} told, ${chet} deaths told, ${trung} blows told, xp ${g.t.xp}`)
  // the taunt
  s.self.down = 0; s.self.x = at + 10; s.self.z = 0
  army.spawn('bo', 30, at - 6, 0, 3); g.step()
  army.lure(at - 6, 0, 8, 5)
  // a row handed to shoot is remembered by id
  const id = f.id[10]
  fire.shoot({ kind: 'no', x: at, y: 2, z: 0, row: 10, dmg: 5 })
  army.hurt(3, 1e5, 'riu', true); g.step()
  for (let i = 0; i < 20; i++) g.step()
  check('a shot finds its man although rows change', hpOf(id) === FOE.bo.hp - 5, `${hpOf(id)}`)
  // the shock of a charge, how far archers keep off, and what rams look for
  const c1 = world(); c1.add('loi', 0, 0, 1).hp = 1e9
  c1.w.s.self.x = at; c1.w.s.self.z = 0
  c1.w.army.spawn('ky', 1, at + 14, 0, 0)
  const blows: number[] = []
  for (let i = 0; i < 30 * 9; i++) { const q = c1.t.mePain; c1.step(); if (c1.t.mePain > q) blows.push(c1.t.mePain - q) }
  check('a charge strikes twice as hard, once', blows[0] === FOE.ky.dmg * 2 && blows.length > 2 && blows.slice(1).every(q => q === FOE.ky.dmg), blows.join(', '))
  const c2 = world(); c2.add('loi', 0, 0, 1).hp = 1e9
  c2.w.s.self.x = at; c2.w.s.self.z = 0
  c2.w.army.spawn('cung', 12, at + 22, 0, 3)
  let close = 1e9
  for (let i = 0; i < 30 * 14; i++) { c2.step(); const q = c2.w.army.nearest(at, 0, 40); if (q >= 0) close = Math.min(close, Math.hypot(c2.w.s.foes.x[q] - at, c2.w.s.foes.z[q])) }
  check('archers shoot from afar', close > 8 && c2.t.mePain > 0, `never nearer than ${close.toFixed(1)}, ${(c2.t.mePain / FOE.cung.dmg).toFixed(0)} arrows of about ${12 * 4} hit a man who stands still`)
  const c3 = world(); c3.add('loi', 0, 0, 1).hp = 1e9; c3.w.s.self.down = 1
  const doorX = Math.round((at - 12) / CELL) * CELL + 1, door = c3.add('cong', doorX, 1, 2, 1)
  for (let q = -6; q <= 6; q++) if (Math.abs(q) > 1) c3.add('luy', doorX, q * CELL + 1, 3)
  c3.w.army.spawn('xe', 2, at + 4, 1, 1)
  for (let i = 0; i < 30 * 22; i++) c3.step()
  check('rams go for the gate', door.hp < door.maxHp, `gate ${Math.max(0, door.hp).toFixed(0)} of ${door.maxHp}, fallen ${JSON.stringify(c3.t.fell)}`)
  // sorcerer
  const fresh = world()
  fresh.add('loi', 0, 0, 1); fresh.w.s.self.down = 1
  for (let i = 0; i < 4; i++) fresh.w.dead.fall('bo', at + i, 3, 0)
  fresh.w.army.spawn('phap', 1, at, 0, 0)
  for (let i = 0; i < 30 * 11; i++) fresh.step()
  check('a sorcerer wakes the fallen', fresh.w.s.foes.n >= 2 && fresh.w.s.bodies.length < 4, `${fresh.w.s.foes.n - 1} woken in 11 s, ${fresh.w.s.bodies.length} still lie`)
  // pit
  const p = world(); p.add('loi', 0, 0, 1); p.w.s.self.down = 1
  const o = p.add('hoDau', at, 0, 1)
  p.w.army.spawn('bo', 14, o.x, o.z, 1.6)
  for (let i = 0; i < 20; i++) p.step()
  const lit = o.t
  for (let i = 0; i < 30 * 8; i++) p.step()
  const spent = o.t
  p.w.s.phase = 'sang'; p.step()
  check('an oil pit burns once a day', lit > 0 && spent < 0 && o.t === 0, `burning ${lit.toFixed(1)}, then ${spent}, in the morning ${o.t}; felled ${p.w.s.killed} of 14`)
}

function soak() {
  console.log('\nfive minutes of everything: all kinds, towers, skills, generals, waves without end')
  const g = world(5), { s, army, fire, land } = g.w, r = new Rng(9), H = 15
  g.add('loi', 0, 0, 4); ring(g, H, 2)
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; g.add('choiNo', Math.sin(a) * 20, Math.cos(a) * 20, 3) }
  g.add('mayDa', 12, 0, 2); g.add('thanCo', -12, 0, 3); g.add('noThan', 0, 14, 3); g.add('chieng', 0, -14, 3)
  for (let i = 0; i < 4; i++) g.add('hoDau', (i - 2) * 6, -(H + 3) * CELL, 2)
  for (let i = 0; i < 3; i++) { s.mates[i].state = 'theo' }
  let wrong = '', most = 0, took = 0
  for (let i = 0; i < 30 * 300 && !wrong; i++) {
    if (i % 150 === 0) for (const k of FOES) if (!(k in BOSS_ACT) || i % 3000 === 0) { const p = land.gates[r.int(0, land.gates.length - 1)]; army.spawn(k, k === 'bo' ? 60 : k in BOSS_ACT ? 1 : k === 'xacKhong' || k === 'nem' || k === 'xe' ? 2 : 12, p.x, p.z, 8) }
    if (i % 25 === 0) { const m = MOVES[r.int(0, MOVES.length - 1)], who = r.chance(0.4) ? 'self' : s.mates[r.int(0, 2)].id, a = r.range(0, 6.283); fire.cast(who, skill(m, { len: r.chance(0.5) ? 12 : 0, count: r.int(1, 20), look: r.chance(0.3) ? 'lua' : 'vang' }), s.self.x, s.self.z, s.self.x + Math.sin(a) * 10, s.self.z + Math.cos(a) * 10, 1) }
    if (i % 1900 === 1800) army.rout('rut')
    if (i % 4100 === 4000) army.rout('chay')
    if (i % 7 === 0) fire.shoot({ kind: (Object.keys(WEAPON)[2 + (i % 4)] === 'hoaHo' ? 'sung' : ['no', 'lienChau', 'sung', 'no'][i % 4]) as 'no', x: s.self.x, y: 1, z: s.self.z, row: army.nearest(s.self.x, s.self.z, 18), tx: 5, tz: 5, dmg: 20, pierce: i % 3, r: i % 4 === 2 ? 2 : 0, crit: 0.2, mine: true })
    s.self.x = Math.sin(i / 400) * 34; s.self.z = Math.cos(i / 400) * 34; s.self.hp = SELF.hp
    s.mates.forEach((m, j) => { m.x = s.self.x + j; m.z = s.self.z + 1; m.hp = m.maxHp })
    // the walls are mended, or it would be over at once
    if (!s.works.some(b => b.kind === 'loi')) g.add('loi', 0, 0, 4)
    if (i % 600 === 599) ring(g, H, 2)
    const t0 = performance.now(); g.step(); took += performance.now() - t0
    most = Math.max(most, s.foes.n)
    if (i % 10 === 0) wrong = sane(g)
  }
  check('no NaN, no lost or doubled rows', !wrong, wrong || `${s.killed} felled, up to ${most} at once, ${(took / 9000).toFixed(2)} ms a step with the grid`)
  check('no more than 40 blows and 40 deaths told in a step', (g.t.most.trung ?? 0) <= 40 && (g.t.most.chet ?? 0) <= 40, JSON.stringify(g.t.most))
  // everybody goes home: nothing may stay behind
  army.rout('chay'); army.rout('rut')
  for (let i = 0; i < 30 * 18; i++) g.step()
  check('the field is empty at the end', s.foes.n === 0 && !s.chiefs.length && (army as Ranks).start[N * N] === 0, `${s.foes.n} foes, ${s.chiefs.length} chiefs, ${(fire as Guns).fields.length} fields`)
}

async function real() {
  console.log('\none invasion in the real Sim')
  const { Sim } = await import('../../src/loa/sim/sim.ts')
  const sim = new Sim(3), { w } = sim, s = w.s
  for (const r of RES) s.stock[r] = 1e5
  s.room = 1e6
  w.town.build('loi', 0, 0, 0)
  const l = s.works[0]
  l.level = 5; l.hp = l.maxHp = WORK.loi.hp[4]
  w.grid.clear(l); w.grid.put(l)
  for (let i = 0; i < 40; i++) sim.step(STEP)
  let built = 0
  for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283; for (let r = 15; r < 26; r += 1.5) if (w.town.build('choiNo', Math.sin(a) * r, Math.cos(a) * r, 0)) { built++; break } }
  for (let i = 0; i < 6; i++) { const a = i + 0.4; for (let r = 11; r < 24; r += 1.5) if (w.town.build(i % 2 ? 'mayDa' : 'thanCo', Math.sin(a) * r, Math.cos(a) * r, 0)) break }
  let walls = 0
  for (const [a, b, c, d] of [[-29, -29, 27, -29], [29, -29, 29, 27], [29, 29, -27, 29], [-29, 29, -29, -27]]) walls += w.town.line('luy', a, b, c, d)
  for (let i = 0; i < 30; i++) sim.step(STEP)
  s.day = 9; s.forecast = w.days.forecast(9)
  sim.horn()
  s.self.x = 0; s.self.z = -12
  const a: number[] = [], said: Record<string, number> = {}
  let top = 0, low = 1e9
  for (let i = 0; i < 30 * 260; i++) {
    s.self.hp = s.self.maxHp
    const t0 = performance.now(); sim.step(STEP); a.push(performance.now() - t0)
    for (const e of sim.drain()) said[e.t] = (said[e.t] ?? 0) + 1
    top = Math.max(top, s.foes.n); low = Math.min(low, l.hp)
    if (i % 900 === 0) console.log(`       ${String(i / 30).padStart(4)} s  ${s.phase} foes ${s.foes.n}, to come ${s.toCome}, felled ${s.killed}, walls ${s.works.filter(b => b.kind === 'luy').length}, towers ${s.works.filter(b => b.kind === 'choiNo' && !b.ruined).length}, fire ${l.hp.toFixed(0)}, bodies ${s.bodies.length}`)
    if (s.phase === 'dem' || s.phase === 'thua') break
  }
  console.log(`       ${built} towers, ${walls} walls, up to ${top} foes; whole sim ${ms(a)}\n       ${JSON.stringify(said)}`)
  check('foes came and fell', s.killed > 100, `${s.killed} felled`)
}

if (only === 'real') await real()
else {
  if (only === 'all' || only === 'rules') { odds(); moves(); duel() }
  if (only === 'all' || only === 'reach') reach()
  if (only === 'all' || only === 'gap') gap()
  if (only === 'map') { if (process.argv[3] === 'gap') gap(); else reach() }
  if (only === 'all' || only === 'time') time()
  if (only === 'all' || only === 'soak') soak()
}
void DO
console.log(bad ? `\n${bad} things are wrong` : '\nall is well')
process.exitCode = bad ? 1 : 0
