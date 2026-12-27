/**
 * A sensible person at the keys, to play whole games without a page (tools/loa-play.ts) and to keep the title scene alive.
 * It asks for everything through the commands and the input, as a player does; it only reads the rest.
 */
import { age, atWar, coming, gathering, haunted, quiet } from '../core/life.ts'
import { FOE, LEVEL_NEEDS, NODE, PRICE, SELF, TOOL_COST, WEAPON, WORK, heart } from '../core/data.ts'
import { HERO } from '../core/heroes.ts'
import { TROOP, TROOPS } from '../core/troops.ts'
import { SELF_TREE } from '../core/self.ts'
import { FOES, N, RES, isBoss, type Cost, type HeroId, type Level, type Mate, type Res, type Talent, type Weapon, type Wild, type WorkKind } from '../core/types.ts'
import { isOut } from './roam.ts'
import { risers } from './dead.ts'
import { repairPrice } from './town.ts'
import type { Sim } from './sim.ts'

/** One wish of the builder: so many of a kind at a level, pieces of wall, the next axe, a weapon. */
type Want = { w: 'xay'; kind: WorkKind; n: number; level: Level } | { w: 'luy'; n: number; level: Level } | { w: 'riu'; tier: 1 | 2 | 3 } | { w: 'vk'; arm: Weapon }
const xay = (kind: WorkKind, n = 1, level: Level = 1): Want => ({ w: 'xay', kind, n, level })
const luy = (n: number, level: Level = 1): Want => ({ w: 'luy', n, level })
const riu = (tier: 1 | 2 | 3): Want => ({ w: 'riu', tier }), vk = (arm: Weapon): Want => ({ w: 'vk', arm })
/** From the first fire to the great crossbows, in the order a careful player would do it. */
const PLAN: Want[] = [
  xay('loi'), riu(1), vk('no'), luy(8), xay('thieu'),
  xay('loi', 1, 2), xay('choiNo'), xay('chong', 3), xay('lan'), xay('choiNo', 2), luy(26), xay('ruong'), xay('choiNo', 3), xay('kho'), xay('lan', 2),
  luy(46), xay('xuong'), xay('khach'), xay('choiNo', 4), xay('cong'), riu(2), xay('chong', 6),
  xay('loi', 1, 3), luy(99), xay('choiNo', 5), xay('cho'), xay('choiNo', 3, 2), xay('loRen'), vk('lienChau'), xay('mayDa'), xay('choiNo', 6), xay('mieu'), luy(24, 2), xay('choiNo', 5, 2), xay('thieu', 1, 2),
  xay('kho', 1, 2), xay('lan', 2, 2), xay('ruong', 2), xay('choiNo', 8), xay('mayDa', 2), xay('choiNo', 8, 2), xay('khach', 1, 2), luy(50, 2), xay('cong', 1, 2), xay('chieng'),
  xay('loi', 1, 4), xay('thanCo'), xay('xuong', 1, 2), xay('thanCo', 2), luy(99, 2), riu(3), xay('lan', 3, 2), xay('mieu', 1, 2), xay('thanCo', 3), xay('mayDa', 2, 2), xay('choiNo', 10, 2), xay('choiNo', 5, 3), xay('chong', 12, 2), xay('thieu', 2, 2), xay('loRen', 1, 2),
  xay('kho', 2, 2), xay('khach', 2, 2), xay('thanCo', 4), xay('loi', 1, 5), xay('noThan'), xay('thanCo', 3, 2), xay('choiNo', 12, 2), xay('noThan', 2), xay('cong', 1, 3), luy(24, 3), xay('loRen', 1, 3), vk('sung'), xay('choiNo', 8, 3), luy(50, 3), xay('mayDa', 3, 2), xay('thanCo', 4, 2), xay('noThan', 4), xay('thanCo', 5, 3), luy(99, 3), xay('noThan', 4, 2), xay('choiNo', 14, 3),
]
/** where a camp comes in for one who wants soldiers: after which wish of the plan */
const CAMPS: [after: number, Want][] = [[17, xay('binh')], [46, xay('binh', 1, 2)], [55, xay('binh', 2, 2)], [72, xay('binh', 2, 3)], [84, xay('binh', 3, 3)]]
/** half side of the ring of wall in cells, and half the width of the way in */
const RING = 12, WAY = 1
/** towers belong to the front, the rest to the back */
const FRONT: Partial<Record<WorkKind, [near: number, far: number]>> = { choiNo: [11, 17], thanCo: [11, 17], mayDa: [7, 13], chieng: [10, 16], noThan: [9, 17], thieu: [10, 17], hoDau: [24, 30] }
const BLOCKED = 1e9

export class Bot {
  sim: Sim
  /** 0..1: how quickly it sees and decides, how much of its time it uses, how well it aims */
  skill: number
  private clock = 0
  private think = 0
  private look = 0
  /** wild thing being fetched; those that could not be reached, until when */
  private goal: Wild | null = null
  private since = 0
  private shun = new Map<number, number>()
  /** kinds for which no place was found, until when */
  private noRoom = new Map<string, number>()
  /** which side of the ring looks at the enemy: 0 +z, 1 +x, 2 -z, 3 -x */
  private side = -1
  private ring: { x: number; z: number; far: number }[] = []
  private foe = -1
  private missX = 0
  private missZ = 0
  /** general on the way to whom we are, and until when we try */
  private visit: { id: HeroId; until: number } | null = null
  private visitWait = 0
  private flee = false
  /** something can be made that is only made by the fire */
  private home = false
  private plan: Want[]

  /** `soldiers`: he builds camps and keeps them full */
  constructor(sim: Sim, skill = 0.75, soldiers = false) {
    this.sim = sim; this.skill = skill
    this.plan = soldiers ? PLAN.flatMap((q, i) => [q, ...CAMPS.filter(c => c[0] === i).map(c => c[1])]) : PLAN
    const { land } = sim.w
    for (let i = 0; i < N * N; i++) this.dry[i] = land.open((i % N) * 2 - N + 1, Math.floor(i / N) * 2 - N + 1) ? 1 : 0
  }

  update(dt: number) {
    const { sim } = this, s = sim.s, i = sim.w.input
    this.clock += dt
    i.fire = false; i.hasAim = false; i.mx = i.mz = 0
    if (s.phase === 'thua' || s.phase === 'thang' || s.self.down > 0) { this.goal = null; return }
    if (this.side < 0) this.face()
    if ((this.think -= dt) <= 0) {
      this.think = 0.4 + Math.pow(1 - this.skill, 1.5) * 7
      this.minds()
      if (s.phase !== 'dem' || !sim.w.army.raiders()) this.spend()
    }
    // a person looks around, reads cards, hesitates: an eighth of the time for a good player, nearly half of it for a beginner
    const dreams = this.clock % 7 < 7 * Math.pow(1 - this.skill, 1.55)
    if (this.danger()) {
      // with the dead on the shoulder one does not fight well: first to the fire, when there is time for it
      if (s.self.load.length && !dreams && sim.w.army.nearest(s.self.x, s.self.z, 16) < 0) { this.bring(); return }
      this.fight(dt, dreams); return
    }
    if (dreams) return
    const dead = s.life ? s.bodies.length > 0 : s.phase === 'chieu' || s.phase === 'giac' || s.phase === 'dem' || (s.phase === 'sang' && (s.self.load.length > 0 || sim.w.dead.near(s.self.x, s.self.z, 24) !== null))
    if (dead && this.fetchDead()) return
    if (s.phase === 'chieu' || (s.phase === 'dem' && s.report.quiet) || s.phase === 'rangDong') { if (this.clock % 1 < dt && (s.phase !== 'chieu' || risers(sim.w) === 0)) sim.next() }
    if (haunted(s)) { this.go(0, 7, 2); return }
    if (this.home) { if (Math.hypot(s.self.x, s.self.z) > 8) { this.go(0, 0, 7.5); return } this.home = false; this.think = 0 }
    if (quiet(s) && this.call()) return
    this.gather(dt)
  }

  // ---- where the enemy comes from, and the wall against him

  private near(x: number, z: number) { return Math.hypot(this.sim.s.self.x - x, this.sim.s.self.z - z) }

  private face() {
    const { s, land, grid } = this.sim.w, g = land.gates.find(q => q.id === s.forecast.gates[0]) ?? land.gates[0]
    this.side = this.facing(g?.x ?? 0, g?.z ?? 1)
    const c = grid.cx(0.1), r = grid.cz(0.1)
    for (let i = -RING; i <= RING; i++) for (let j = -RING; j <= RING; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== RING) continue
      const [f, a] = this.turned(i, j)
      if (f === RING && Math.abs(a) <= WAY) continue
      const px = grid.wx(c + i), pz = grid.wz(r + j)
      // from the way in outward to both sides, then round to the back
      this.ring.push({ x: px, z: pz, far: f === RING ? Math.abs(a) : Math.abs(a) === RING ? RING + RING - f : RING * 3 + RING - Math.abs(a) })
    }
    this.ring.sort((p, q) => p.far - q.far)
  }
  private facing(x: number, z: number) { return Math.abs(z) >= Math.abs(x) ? (z >= 0 ? 0 : 2) : x >= 0 ? 1 : 3 }
  /** The side that needs the next tower: the front first, then wherever the scouts say they come from, whichever has least. A beginner only sees the front. */
  private weak() {
    const { s, land } = this.sim.w, has = [0, 0, 0, 0]
    if (this.skill < 0.5) return this.side
    for (const b of s.works) if (!b.ruined && WORK[b.kind].gap && b.kind !== 'chieng') for (let i = 0; i < 4; i++) if (this.turned(b.x, b.z, i)[0] > 8) has[i] += b.level
    let best = this.side, bv = has[this.side] / 2
    for (const id of s.forecast.gates) { const g = land.gates.find(q => q.id === id); if (!g) continue; const i = this.facing(g.x, g.z), v = has[i] / (i === this.side ? 2 : 1) + 1; if (v < bv) { bv = v; best = i } }
    return best
  }
  /** (x, z) seen from the heart toward the front: how far ahead, how far to the side */
  private turned(x: number, z: number, side = this.side): [number, number] {
    switch (side) { case 0: return [z, x]; case 1: return [x, -z]; case 2: return [-z, -x]; default: return [-x, z] }
  }
  private world(f: number, a: number): [number, number] {
    switch (this.side) { case 0: return [a, f]; case 1: return [f, -a]; case 2: return [-a, -f]; default: return [-f, a] }
  }
  /** middle of the cell so many ahead and so many to the side */
  private cell(f: number, a: number): [number, number] { const [i, j] = this.world(f, a); return [i * 2 + 1, j * 2 + 1] }

  // ---- what to spend on

  /** how many there are, or the price of the next step toward the wish; null when it is done or cannot be done now */
  private step(q: Want): { cost: Cost; act: () => boolean } | null {
    const { sim } = this, { s, town } = sim.w, h = heart(s)
    if (q.w === 'riu') {
      if (s.self.tool !== q.tier - 1 || !h) return null
      if (q.tier > 1 && !s.works.some(b => b.kind === 'xuong' && !b.ruined && b.level >= q.tier - 1)) return null
      return { cost: TOOL_COST[q.tier], act: () => { if (q.tier > 1 || Math.hypot(s.self.x, s.self.z) < 9) return sim.craft('dungCu'); this.home = true; return false } }
    }
    if (q.w === 'vk') {
      const f = WEAPON[q.arm]
      if (s.self.owned.includes(q.arm) || !h || (f.forge && !s.works.some(b => b.kind === 'loRen' && !b.ruined && b.level >= f.forge))) return null
      return { cost: f.cost, act: () => { const ok = sim.craft(q.arm); if (ok) sim.wield(q.arm); return ok } }
    }
    if (q.w === 'luy') {
      if (!h || h < LEVEL_NEEDS[q.level]) return null
      let good = 0, first: (typeof this.ring)[number] | null = null, id = -1, lift = -1, low = 9
      for (const c of this.ring) {
        id = this.on(c.x, c.z)
        const b = id >= 0 ? town.get(id) : null
        if (b && b.kind === 'luy') { if (b.level >= q.level) good++; else if (b.level < low) { low = b.level; lift = b.id } }
        else if (!first && !b && (this.noRoom.get(`${c.x},${c.z}`) ?? 0) < s.time) first = c
        if (good >= q.n) return null
      }
      if (first && q.level === 1) { const c = first; return { cost: town.price('luy', 1), act: () => this.wall(c, q.n - good) } }
      if (lift >= 0) return { cost: town.price('luy', (low + 1) as Level), act: () => sim.raise(lift) }
      return null
    }
    const f = WORK[q.kind], have = s.works.filter(b => b.kind === q.kind && !b.ruined), good = have.filter(b => b.level >= q.level).length
    if (good >= q.n || (q.level > 1 && h < LEVEL_NEEDS[q.level] && q.kind !== 'loi')) return null
    if (have.length < q.n) {
      if (q.kind !== 'loi' && (!town.can(q.kind) || (f.most && have.length >= f.most) || (this.noRoom.get(q.kind) ?? 0) > s.time)) return null
      return { cost: town.price(q.kind, 1), act: () => this.put(q.kind) }
    }
    const b = have.filter(o => o.level < q.level).sort((a, o) => o.level - a.level)[0]
    return b ? { cost: town.price(q.kind, (b.level + 1) as Level), act: () => sim.raise(b.id) } : null
  }

  private short: Res[] = []
  private spend() {
    const { sim } = this, { s, town } = sim.w
    const h = heart(s)
    // what is broken first, as far as the purse allows
    if (!atWar(s) && h) {
      let k = 0
      for (const b of s.works) if ((b.ruined || b.hp < b.maxHp * 0.65) && k < 2 + this.skill * 4 && !town.lack(repairPrice(sim.w, b)) && sim.repair(b.id)) k++
    }
    this.short.length = 0
    const kept: Cost = {}
    let waiting = 0
    for (const q of this.plan) {
      const o = this.step(q)
      if (!o) continue
      // what the wishes before this one are being saved for is not touched
      const all: Cost = { ...o.cost }
      for (const r of RES) if (kept[r] && o.cost[r]) all[r] = o.cost[r]! + kept[r]!
      if (!town.lack(all)) { if (o.act()) { this.think = Math.min(this.think, 0.3 + (1 - this.skill) * 1.6); return } }
      for (const r of RES) if (o.cost[r]) {
        kept[r] = (kept[r] ?? 0) + o.cost[r]!
        if (r !== 'tien' && s.stock[r] < Math.min(kept[r]!, s.room - 4) && !this.short.includes(r)) this.short.push(r)
      }
      if (++waiting >= 5) break
    }
    // the next hall of the fire is always being saved for, the rest may go to the market and to the generals
    const hall = WORK.loi.cost[h] ?? {}
    for (const r of RES) if (r !== 'tien' && s.stock[r] < (hall[r] ?? 0) && !this.short.includes(r)) this.short.push(r)
    this.muster(Math.max(kept.tien ?? 0, hall.tien ?? 0))
  }

  private on(x: number, z: number) { const { grid } = this.sim.w; return grid.at[grid.cz(z) * N + grid.cx(x)] }

  /** a few pieces of wall from here on, as far as the bamboo goes */
  private wall(c: { x: number; z: number; far: number }, n: number): boolean {
    const { sim } = this, { s, grid, town } = sim.w
    let done = 0
    for (let i = this.ring.indexOf(c); i < this.ring.length && done < Math.min(n, 10); i++) {
      const q = this.ring[i]
      if (this.on(q.x, q.z) >= 0) continue
      if (!grid.fits('luy', q.x, q.z, 0) || town.lack(town.price('luy', 1))) { if (!town.lack(town.price('luy', 1))) this.noRoom.set(`${q.x},${q.z}`, s.time + 40); continue }
      if (sim.line('luy', q.x, q.z, q.x, q.z)) done++; else this.noRoom.set(`${q.x},${q.z}`, s.time + 40)
    }
    return done > 0
  }

  private put(kind: WorkKind): boolean {
    const { sim } = this, { s, grid } = sim.w
    if (kind === 'loi') return sim.build('loi', 0, 0, 0)
    const turn = (this.side % 2) as 0 | 1
    if (kind === 'cong') { const [x, z] = this.cell(RING, 0); if (sim.build('cong', x, z, turn)) return true; this.noRoom.set(kind, s.time + 60); return false }
    if (kind === 'chong') {
      // before the way in, in rows
      for (let f = RING + 2; f < RING + 8; f++) for (let a = -2; a <= 2; a++) {
        const [x, z] = this.cell(f, a)
        if (grid.fits('chong', x, z, 0) && sim.build('chong', x, z, 0)) return true
      }
      this.noRoom.set(kind, s.time + 60); return false
    }
    const at = this.site(kind)
    if (at && sim.build(kind, at.x, at.z, turn)) return true
    this.noRoom.set(kind, s.time + 30)
    return false
  }

  /** Where a building of this kind would do most good: towers behind the front, the rest where it is quiet, a cell of room round each. */
  site(kind: WorkKind): { x: number; z: number } | null {
    const { sim } = this, { s, grid } = sim.w, i = WORK[kind], turn = this.side % 2, front = FRONT[kind]
    const w = (turn ? i.d : i.w) / 2, d = (turn ? i.w : i.d) / 2, same = s.works.filter(b => b.kind === kind || (front && FRONT[b.kind]?.[0] === front[0])), side = front && i.gap ? this.weak() : this.side
    let best: { x: number; z: number } | null = null, bs = -Infinity
    const R = kind === 'ruong' || kind === 'hoDau' ? 40 : RING * 2 - 3
    // a lane round each house as long as there is room; later they stand wall to wall
    for (let lane = 1; lane >= 0 && !best; lane--) for (let z = -R; z <= R; z += 2) for (let x = -R; x <= R; x += 2) {
      const [f, a] = this.turned(x, z, side), r = Math.hypot(x, z)
      let v = 0
      // the rice grows outside, behind the citadel
      if (kind === 'ruong') { if (f > 0 || Math.max(Math.abs(x), Math.abs(z)) < RING * 2 + 6) continue; v = -r }
      else if (front) { v = -Math.max(0, front[0] - f, f - front[1]) * 1.6 - Math.abs(a) * 0.35; let crowd = 14; for (const b of same) crowd = Math.min(crowd, Math.hypot(b.x - x, b.z - z)); v += crowd * 0.6 }
      else v = -Math.max(0, f + 2) * 0.8 - r * 0.2
      if (v <= bs || !this.roomy(x, z, w + lane, d + lane) || !grid.fits(kind, x, z, turn)) continue
      bs = v; best = { x, z }
    }
    return best
  }
  private roomy(x: number, z: number, w: number, d: number) {
    for (let q = z - d * 2 + 1; q < z + d * 2; q += 2) for (let p = x - w * 2 + 1; p < x + w * 2; p += 2) {
      const id = this.on(p, q)
      if (id >= 0) { const b = this.sim.w.town.get(id); if (b && !WORK[b.kind].line) return false }
    }
    return true
  }

  // ---- learning, generals

  private minds() {
    const { sim } = this, s = sim.s
    const pick = (tree: Talent[], learnt: string[], points: number) => {
      let best: Talent | null = null, bv = Infinity
      for (const t of tree) {
        if (t.cost > points || learnt.includes(t.id) || !t.need.every(q => learnt.includes(q))) continue
        const v = t.row + (t.skill ? -1.5 : 0) + (t.effects?.some(e => e.stat === 'satThuong' || e.stat === 'thapSat' || e.stat === 'tocDo' || e.stat === 'vac') ? -1 : 0)
        if (v < bv) { bv = v; best = t }
      }
      return best
    }
    if (s.self.points > 0) { const t = pick(SELF_TREE, s.self.learnt, s.self.points); if (t) sim.learn('self', t.id) }
    for (const m of s.mates) if (m.state === 'theo' && m.points > 0) { const t = pick(HERO[m.id].tree, m.learnt, m.points); if (t) sim.learn(m.id, t.id) }
  }

  /** soldiers for whatever is over, of every kind he can have in turn */
  private levy(spare: number) {
    const { sim } = this, { s, troops, town } = sim.w
    for (const b of s.works) if (b.kind === 'binh' && !b.ruined) for (let k = 0; k < 4 && (b.q?.length ?? 0) < 4; k++) {
      const of = TROOPS.filter(q => troops.may(q)).sort((p, q) => troops.count(p) * TROOP[p].room - troops.count(q) * TROOP[q].room)[k], i = of && TROOP[of]
      if (!i || troops.used() + i.room > troops.beds() || town.lack(i.cost) || (i.cost.tien ?? 0) > spare || s.stock.lua - (i.cost.lua ?? 0) < 12) continue
      if (sim.recruit(b.id, of, 1)) spare -= i.cost.tien ?? 0
    }
  }

  /** coins that nobody is saving for go into the generals; and each of them has his place */
  private muster(kept: number) {
    const { sim } = this, s = sim.s, ours = s.mates.filter(m => m.state === 'theo')
    let spare = s.stock.tien - kept
    // (a beginner walks past the market and leaves the coins in the chest for days)
    if (spare > 30 && this.skill > 0.55 && s.works.some(b => b.kind === 'cho' && !b.ruined)) for (const r of this.short) {
      const n = Math.min(40, Math.floor(s.room - s.stock[r] - 1), Math.floor((spare * 0.6) / (PRICE[r] ?? 9)))
      if (n > 4 && sim.trade(r, n)) { spare = s.stock.tien - kept; break }
    }
    this.levy(spare)
    if (!ours.length) return
    // not all on the first morning: what is not needed by noon
    if (spare > 60 + (1 - this.skill) * 200 && (s.life ? quiet(s) && (coming(s) < 90 || this.clock % 240 < 2) : s.phase === 'sang' && s.left < 60)) { const m = ours.reduce((a, b) => (b.level < a.level ? b : a)); sim.train(m.id, Math.min(60, Math.floor(spare / 2))) }
    // three with him, the others where the way in is
    let k = 0
    for (const m of ours) if (m.order !== 'theo') {
      const [x, z] = this.world(16, (k++ % 5 - 2) * 4)
      if (m.order !== 'giu' || Math.hypot(m.postX - x, m.postZ - z) > 3) sim.order(m.id, 'giu', x, z)
    }
  }

  /** Is there somebody worth a walk? True while we are on the way. */
  /** A walk into the country is not walked: he stands there for as long as the way takes, and then it is settled. */
  private trip: { id: HeroId; until: number } | null = null
  private away(): boolean {
    const { sim, trip } = this, { s, band, roads } = sim.w, me = s.self
    if (!trip) return false
    const m = band.mate(trip.id), x = 2, z = 7
    if (!quiet(s)) { this.trip = null; me.x = x; me.z = z; return false }
    if (s.time < trip.until) { me.x = m.x + 1; me.z = m.z + 1; sim.w.input.mx = sim.w.input.mz = 0; return true }
    for (let i = 0; i < 3 && (m.state === 'xa' || m.state === 'gap'); i++) band.talk(m.id)
    me.x = x; me.z = z
    if ((m.state as string) === 'theo') { m.x = x + 1; m.z = z + 1 }
    roads.step(); this.went.add(trip.id); this.trip = null; this.visitWait = 5
    return false
  }
  private went = new Set<HeroId>()
  private call(): boolean {
    const { sim } = this, { s, band } = sim.w
    if (this.away()) return true
    if (this.visit) {
      const m = band.mate(this.visit.id)
      if (s.time > this.visit.until || !quiet(s)) { this.visit = null; return false }
      if (this.near(m.x, m.z) > SELF.reach - 0.3) { this.go(m.x, m.z, 1.5); return true }
      // as the page does it: the first word, then what he asks for, then the thing itself
      for (let i = 0; i < 3 && (m.state === 'xa' || m.state === 'gap'); i++) band.talk(m.id)
      this.visit = null; this.visitWait = 6
      return false
    }
    if (age(s) < 2 || s.self.load.length || (this.visitWait -= 1 / 30) > 0) return false
    this.visitWait = 3 + (1 - this.skill) * 8
    let best: Mate | null = null, bd = Infinity
    const seats = s.seats - s.mates.filter(m => m.state === 'theo' || m.state === 'nga').length
    for (const m of s.mates) {
      if (m.state !== 'xa' && m.state !== 'gap') continue
      const wish = HERO[m.id].wish, out = Math.max(Math.abs(m.x), Math.abs(m.z)) > 126, left = s.life ? Math.min(240, coming(s)) : isFinite(s.left) ? s.left : 99
      // there on foot the first time, by horse after that; home always by horse
      const d = out ? (this.went.has(m.id) ? 40 : this.near(m.x, m.z)) : this.near(m.x, m.z)
      if ((d / 5) * (out ? 0.4 : 1) + 8 > left - (this.skill > 0.5 ? 0 : 20) || (!out && d > 40 + age(s) * 14) || (out && (this.skill < 0.5 || s.stock.go < 20))) continue
      if (m.state === 'gap') {
        if (seats <= 0) continue
        const done = m.done >= wish.n || (wish.t === 'gop' && s.stock[wish.res] >= (wish.n - m.done) * (wish.res === 'tien' ? 1.5 : 1)) || (wish.t === 'cap' && s.self.level >= wish.n) || (wish.t === 'xay' && s.works.filter(b => b.kind === wish.kind && b.level >= wish.level && !b.ruined).length >= wish.n)
        if (!done) continue
      }
      const v = d + (m.state === 'gap' ? -40 : seats > 0 ? 0 : 30)
      if (v < bd) { bd = v; best = m }
    }
    if (!best) return false
    if (Math.max(Math.abs(best.x), Math.abs(best.z)) > 126) { this.trip = { id: best.id, until: s.time + (this.went.has(best.id) ? 8 : this.near(best.x, best.z) / 5 + 4) }; return true }
    this.visit = { id: best.id, until: s.time + this.near(best.x, best.z) / 3 + 10 }
    return true
  }

  // ---- hands

  private gather(dt: number) {
    const { sim } = this, { s } = sim.w, me = s.self
    if ((this.look -= dt) <= 0 || !this.goal || this.goal.left <= 0) {
      this.look = 1.5 + (1 - this.skill) * 2
      const was = this.goal
      if (!was || was.left <= 0 || !this.useful(was)) this.goal = this.choose()
      if (this.goal !== was) this.since = s.time
    }
    const g = this.goal
    if (!g) { this.go(0, 7, 2); return }
    if (me.work >= 0) { if (me.work === g.id || this.short.includes(NODE[s.wilds.find(q => q.id === me.work)?.kind ?? 'canh'].res)) { this.since = s.time; return } }
    const d = this.near(g.x, g.z)
    if (d < SELF.reach + NODE[g.kind].solid && this.clock % 0.2 < dt) {
      const n = sim.near()
      if (n && !n.no && (n.kind === 'gom' || n.kind === 'sua' || n.kind === 'nhom') && sim.use()) return
    }
    this.go(g.x, g.z, 0.5 + NODE[g.kind].solid)
    if (s.time - this.since > 6 + d / 3) { this.shun.set(g.id, s.time + 60); this.goal = null }
  }
  private useful(n: Wild) { const r = NODE[n.kind].res; return this.short.includes(r) && this.sim.s.stock[r] < this.sim.s.room }
  private choose(): Wild | null {
    const { s } = this.sim.w, me = s.self
    let best: Wild | null = null, bv = Infinity
    // in battle and before nightfall nobody goes far
    const leash = quiet(s) ? (coming(s) > 40 ? 110 : 60) : 34
    for (const n of s.wilds) {
      // it keeps to Cổ Loa: this is for measuring the fights there
      if (isOut(n)) continue
      const q = NODE[n.kind], i = this.short.indexOf(q.res)
      if (n.left <= 0 || q.need > me.tool || (this.short.length && i < 0) || s.stock[q.res] >= s.room || Math.hypot(n.x, n.z) > leash || (this.shun.get(n.id) ?? 0) > s.time) continue
      const blows = Math.min(n.left, 14), v = (this.near(n.x, n.z) / 5 + 1 + blows * (q.need ? 0.62 : 0.3)) / (blows * q.per) * (1 + i * 0.6)
        // what grows where the citadel shall stand goes first
        * (q.solid && Math.hypot(n.x, n.z) < RING * 2.4 ? 0.6 : 1)
      if (v < bv) { bv = v; best = n }
    }
    return best
  }

  /** At dusk, and whenever the field is quiet. True while there is something to do. */
  private fetchDead(): boolean {
    const { sim } = this, { s, dead, me } = sim.w, p = s.self, most = Math.max(1, Math.floor(me.stat('vac', SELF.carry)))
    const b = p.load.length < most ? dead.near(p.x, p.z, p.load.length ? 16 : gathering(s) ? 90 : 45) : null
    if (!b && !p.load.length) return false
    if (b) {
      if (this.near(b.x, b.z) < SELF.reach - 0.4) { const n = sim.near(); if (n?.kind === 'xac' && !n.no) { sim.use(); return true } }
      this.go(b.x, b.z, 1)
      return true
    }
    return this.bring()
  }
  private bring(): boolean {
    const { sim } = this, { s } = sim.w
    let fire: { x: number; z: number } | null = null, bd = Infinity
    for (const o of s.works) if (!o.ruined && (o.kind === 'thieu' || o.kind === 'loi')) { const d = this.near(o.x, o.z) + (o.kind === 'loi' ? 14 : 0); if (d < bd) { bd = d; fire = o } }
    if (!fire) return false
    const n = this.near(fire.x, fire.z) < 9 ? sim.near() : null
    if (n?.kind === 'thieu') sim.use(); else this.go(fire.x, fire.z, 1)
    return true
  }

  // ---- fighting

  private danger() {
    const { s, army } = this.sim.w, me = s.self
    if (!army.raiders()) return false
    if (s.phase === 'dem' && army.raiders()) return true
    return army.nearest(me.x, me.z, 17) >= 0 || army.nearest(0, 0, 46) >= 0
  }

  private fight(dt: number, dreams: boolean) {
    const { sim } = this, { s, army, me: my, input } = sim.w, me = s.self, f = s.foes, W = WEAPON[me.weapon], reach = my.stat('tam', W.reach)
    this.goal = null
    // the foe nearest to the fire counts most, the one at the throat even more
    if ((this.look -= dt) <= 0) {
      this.look = 0.2 + (1 - this.skill) * 0.7
      this.foe = -1
      let bv = Infinity
      for (let i = 0; i < f.n; i++) {
        const d = this.near(f.x[i], f.z[i]), h = Math.hypot(f.x[i], f.z[i])
        if (h > 48 && d > reach) continue
        const v = d + h * 0.6 - (isBoss(FOES[f.kind[i]]) ? 5 : 0)
        if (v < bv) { bv = v; this.foe = f.id[i] }
      }
      const e = (1 - this.skill) * 2.4
      this.missX = Math.sin(this.clock * 7.3) * e; this.missZ = Math.cos(this.clock * 5.1) * e
      this.skills(reach)
    }
    const r = this.foe >= 0 ? army.row(this.foe) : -1
    if (r < 0) { const [x, z] = this.world(14, 1); this.go(x, z, 2.5); return }
    const x = f.x[r], z = f.z[r], d = this.near(x, z), R = FOE[FOES[f.kind[r]]].r, low = me.hp / me.maxHp
    this.flee = low < (this.flee ? 0.7 : 0.3)
    if (d < reach + R + 1) { input.fire = true; input.hasAim = true; input.aimX = x + this.missX * Math.min(1, d / 10); input.aimZ = z + this.missZ * Math.min(1, d / 10) }
    if (dreams) return
    const press = army.nearest(me.x, me.z, W.melee ? 2.6 : 5), many = army.count(me.x, me.z, 3.4)
    if ((this.flee || many > (W.melee ? 7 : 3)) && press >= 0) {
      // away from them, but round the fire and not out into the wild
      let ax = me.x - f.x[press], az = me.z - f.z[press]
      const l = Math.hypot(ax, az) || 1, h = Math.hypot(me.x, me.z) || 1, k = Math.max(0, h - 9) * 0.12
      ax = ax / l - (me.x / h) * k - (me.z / h) * 0.5; az = az / l - (me.z / h) * k + (me.x / h) * 0.5
      const q = Math.hypot(ax, az) || 1
      input.mx = ax / q; input.mz = az / q
      if (me.dashCd <= 0 && many > 3 && Math.sin(this.clock * 91) > 0.9 - this.skill * 0.6) sim.dash(ax, az)
      return
    }
    if (this.flee) { this.go(...this.world(-9, 1), 2); return }
    // not further from the fire than a call carries
    const keep = W.melee ? 1.4 + R : reach * 0.8, leash = W.melee && age(s) < 3 ? 30 : 22
    if (d > keep) { if (Math.hypot(x, z) - keep < leash) this.go(x, z, keep); else { const h = Math.hypot(x, z), l = Math.min(leash - 4, h - keep); this.go((x / h) * l, (z / h) * l, 1.5) } }
  }

  private skills(reach: number) {
    const { sim } = this, { s, army, me: my } = sim.w, me = s.self
    const r = this.foe >= 0 ? army.row(this.foe) : -1
    if (r < 0) return
    const x = s.foes.x[r], z = s.foes.z[r], n = army.count(x, z, 5), close = this.near(x, z)
    if (Math.sin(this.clock * 37) > this.skill * 1.8 - 1) return
    for (const key of [0, 1, 2] as const) {
      const id = me.keys[key]
      if (!id || (me.cds[id] ?? 0) > 0) continue
      const k = my.skills().find(q => q.id === id)
      if (!k) continue
      if (k.move === 'chua' ? me.hp < me.maxHp * 0.5 : k.move === 'hich' || k.move === 'khieu' ? n >= 5 && close < 14 : n >= 4 && close < Math.max(k.len, k.r, reach)) { sim.cast(key, x, z); break }
    }
    for (const m of s.mates) if (m.state === 'theo' && m.cd <= 0 && Math.hypot(m.x - x, m.z - z) < 12 && n >= 7) { sim.order(m.id, 'chieu', x, z); break }
  }

  // ---- legs: round walls and water to a place, the way one sees it on the screen

  private dry = new Uint8Array(N * N)
  private far = new Int32Array(N * N)
  private list = new Int32Array(N * N)
  private solid = new Uint8Array(N * N)
  private gx = -1
  private gz = -1
  private stale = 0
  private lastX = 0
  private lastZ = 0
  private still = 0
  private side2 = 0
  /** cells where one got caught, until when they are gone round */
  private snag = new Map<number, number>()
  private turn = 1

  private flood(tx: number, tz: number) {
    const { s, grid } = this.sim.w, { far, list, solid, dry } = this
    const open = new Map<number, boolean>()
    for (const b of s.works) open.set(b.id, b.ruined || b.kind === 'cong' || !!WORK[b.kind].flat)
    for (let i = 0; i < N * N; i++) { const id = grid.at[i]; solid[i] = !dry[i] || (id >= 0 && !open.get(id)) ? 1 : 0; far[i] = BLOCKED }
    for (const n of s.wilds) if (!isOut(n) && n.left > 0 && NODE[n.kind].solid > 1) solid[grid.cz(n.z) * N + grid.cx(n.x)] = 1
    for (const [i, until] of this.snag) if (until < this.clock) this.snag.delete(i); else solid[i] = 1
    let a = 0, b = 0
    const c0 = Math.min(N - 1, Math.max(0, grid.cx(tx))), r0 = Math.min(N - 1, Math.max(0, grid.cz(tz)))
    // the goal may be a building or a tree: then its own ground can be entered, but nobody reaches through a wall
    const thick = solid[r0 * N + c0] ? 2 : -1
    far[r0 * N + c0] = 0; list[b++] = r0 * N + c0
    while (a < b) {
      const i = list[a++], x = i % N, z = (i / N) | 0, d = far[i] + 1
      for (let k = 0; k < 4; k++) {
        const p = x + (k === 0 ? 1 : k === 1 ? -1 : 0), q = z + (k === 2 ? 1 : k === 3 ? -1 : 0)
        if (p < 0 || q < 0 || p >= N || q >= N) continue
        const j = q * N + p
        if (far[j] !== BLOCKED || (solid[j] && Math.max(Math.abs(p - c0), Math.abs(q - r0)) > thick)) continue
        far[j] = d; list[b++] = j
      }
    }
  }
  private freeLine(ax: number, az: number, bx: number, bz: number) {
    const { grid } = this.sim.w, l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 0.8)
    for (let i = 1; i <= n; i++) if (this.solid[grid.cz(az + ((bz - az) * i) / n) * N + grid.cx(ax + ((bx - ax) * i) / n)]) return false
    return true
  }

  private go(x: number, z: number, near: number) {
    const { s, grid, input } = this.sim.w, me = s.self, dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz)
    if (d <= near) { this.still = 0; return }
    if (Math.hypot(x - this.gx, z - this.gz) > 3 || this.clock > this.stale) { this.gx = x; this.gz = z; this.stale = this.clock + 2; this.flood(x, z) }
    let tx = x, tz = z
    if (!this.freeLine(me.x, me.z, x, z)) {
      // down the slope of distances, and straight on to the last cell that can be seen from here
      let c = grid.cx(me.x), r = grid.cz(me.z), v = this.far[r * N + c]
      if (v === BLOCKED) for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const j = (r + q) * N + c + p; if (this.far[j] < v) { v = this.far[j]; tx = grid.wx(c + p); tz = grid.wz(r + q) } }
      else for (let k = 0; k < 14 && v > 0; k++) {
        let bc = c, br = r
        for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
          const j = (r + q) * N + c + p
          if (this.far[j] < v && !(p && q && (this.solid[r * N + c + p] || this.solid[(r + q) * N + c]))) { v = this.far[j]; bc = c + p; br = r + q }
        }
        if (bc === c && br === r) break
        c = bc; r = br
        if (k && !this.freeLine(me.x, me.z, grid.wx(c), grid.wz(r))) break
        tx = grid.wx(c); tz = grid.wz(r)
      }
    }
    let ux = tx - me.x, uz = tz - me.z
    const l = Math.hypot(ux, uz) || 1
    ux /= l; uz /= l
    // caught on a corner: a step to the side, now one, now the other
    if (this.clock > this.still + 0.7) {
      const moved = Math.hypot(me.x - this.lastX, me.z - this.lastZ)
      if (this.clock < this.still + 1.4 && moved < 0.8) {
        this.side2 = this.clock + 0.45; this.turn = -this.turn; this.stale = 0
        for (const q of [0.9, 2]) { const i = grid.cz(me.z + uz * q) * N + grid.cx(me.x + ux * q); if (i !== grid.cz(me.z) * N + grid.cx(me.x)) this.snag.set(i, this.clock + 9) }
      }
      this.still = this.clock; this.lastX = me.x; this.lastZ = me.z
    }
    if (this.clock < this.side2) { const q = ux; ux = uz * this.turn + ux * 0.2; uz = -q * this.turn + uz * 0.2 }
    // hands do not leave the keys instantly: a person covers a little less ground than a machine
    input.mx = ux * 0.95; input.mz = uz * 0.95
  }
}
