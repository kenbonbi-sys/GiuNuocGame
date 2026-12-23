/**
 * A decent but not brilliant player. Used to tune the balance without a screen, to raise ready-made
 * villages for the title scene and for testing, and to keep the title scene alive.
 */
import { BUILD, ENEMY, RAISE_COST, SPELL, WEAPON, afford, type Cost } from '../core/data.ts'
import type { BuildKind, Res } from '../core/types.ts'
import { wrapAngle } from '../core/math.ts'
import { RINGS, RIVERS } from './board.ts'
import type { Foe, Sim } from './sim.ts'

type Want = [kind: BuildKind, count: number, level: 1 | 2 | 3]
/** What the village should look like at the end of each day, in order of urgency. */
const PLAN: Want[][] = [
  [['choiNo', 2, 1], ['baiCoc', 1, 1], ['choiNo', 3, 1], ['ruong', 1, 1], ['baiCoc', 2, 1], ['choiNo', 4, 1], ['ruong', 2, 1], ['choiNo', 6, 1]],
  [['nhaSan', 1, 1], ['choiNo', 5, 1], ['loDuc', 1, 1], ['mieu', 1, 1], ['baiCoc', 3, 1], ['luyTre', 2, 1], ['ruong', 3, 1], ['choiNo', 3, 2], ['choiNo', 7, 1]],
  [['thanCo', 1, 1], ['choiNo', 7, 1], ['nhaSan', 2, 1], ['loDuc', 1, 2], ['chieng', 1, 1], ['choiNo', 5, 2], ['baiCoc', 4, 2], ['thanCo', 2, 1], ['mieu', 1, 2], ['choiNo', 8, 2]],
  [['thanCo', 3, 1], ['choiNo', 9, 2], ['loDuc', 1, 3], ['mieu', 1, 2], ['chieng', 1, 2], ['baiCoc', 5, 2], ['thanCo', 3, 2], ['choiNo', 4, 3], ['nhaSan', 2, 2]],
  [['thanCo', 4, 2], ['choiNo', 10, 2], ['mieu', 1, 3], ['choiNo', 7, 3], ['chieng', 2, 2], ['baiCoc', 6, 3], ['thanCo', 4, 3], ['choiNo', 10, 3]],
]
/** Terraces each kind likes, best first. */
const RING: Record<BuildKind, number[]> = {
  choiNo: [2, 1, 3], thanCo: [1, 2], chieng: [2, 1], baiCoc: [3, 4, 2], luyTre: [2, 3], ruong: [4, 3], nhaSan: [1, 2, 3], mieu: [1, 2], loDuc: [1, 2, 3],
}

export class Bot {
  sim: Sim
  /** 0..1: how quickly it reacts and how well it aims spells */
  skill: number
  private wait = 0
  private think = 0
  private goal = -1
  private clock = 0
  constructor(sim: Sim, skill = 0.75) { this.sim = sim; this.skill = skill }

  update(dt: number) {
    const { sim } = this, s = sim.s
    if (s.phase === 'ngay') this.day(dt)
    else if (s.phase === 'dem') { if (s.finale) this.drum(dt); else this.night(dt) }
    else { sim.input.mx = sim.input.mz = 0 }
  }

  // ---- day

  private day(dt: number) {
    const { sim } = this, s = sim.s, h = s.hero
    if (s.dayLeft === Infinity) s.dayLeft = s.dayLength
    // a person looks around, reads cards, hesitates
    this.clock += dt
    if (this.clock % 5 < (1 - this.skill) * 3) { sim.input.mx = sim.input.mz = 0; return }
    if ((this.think -= dt) <= 0) {
      this.think = 0.4 + (1 - this.skill) * 2.4
      this.spend()
      const need = this.missing()
      let bd = Infinity
      this.goal = -1
      for (const n of s.nodes) if (n.left > 0) {
        const d = Math.hypot(n.x - h.x, n.z - h.z) + (need && n.kind !== need ? 14 : 0)
        if (d < bd) { bd = d; this.goal = n.id }
      }
    }
    const n = this.goal >= 0 ? s.nodes[this.goal] : null
    this.go(n ? n.x : 0, n ? n.z : 5, n ? 1.6 : 1)
    if (n && sim.task < 0 && Math.hypot(n.x - h.x, n.z - h.z) < 1.9) sim.harvest()
  }

  private go(x: number, z: number, near: number) {
    const { sim } = this, h = sim.s.hero, dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz)
    // hands do not leave the keys instantly: a person covers a little less ground than a machine
    const k = d > near ? 0.92 : 0
    sim.input.mx = (dx / (d || 1)) * k; sim.input.mz = (dz / (d || 1)) * k
  }

  /** The next thing on the list that is not there yet, as a tile and an action. */
  next(): { kind: BuildKind; tile: number; cost: Cost; up: boolean } | null {
    const { sim } = this, s = sim.s, n = Math.min(s.night, PLAN.length)
    for (let day = 0; day < n; day++) for (const [kind, count, level] of PLAN[day]) {
      if (!s.unlocked.includes(kind)) continue
      const have = s.buildings.filter(b => b.kind === kind && !b.ruined)
      if (have.length < count) {
        const tile = this.site(kind)
        if (tile >= 0) return { kind, tile, cost: BUILD[kind].cost[0], up: false }
      }
      const low = have.filter(b => b.level < level).sort((a, b) => b.level - a.level)
      if (have.length - low.length < count && low.length) return { kind, tile: low[0].tile, cost: BUILD[kind].cost[low[0].level as 1 | 2], up: true }
    }
    return null
  }

  private spend(): boolean {
    const { sim } = this, s = sim.s
    const ruin = s.buildings.find(b => b.ruined)
    if (ruin && afford(s.stock, sim.half(BUILD[ruin.kind].cost[ruin.level - 1]))) return sim.repair(ruin.tile)
    const w = this.next()
    if (w && afford(s.stock, w.cost)) return w.up ? sim.upgrade(w.tile) : sim.build(w.tile, w.kind)
    // spare stone lifts the guns out of the flood
    if (s.stock.da > 24) {
      const low = s.buildings.find(b => (b.kind === 'thanCo' || b.kind === 'choiNo') && s.tiles[b.tile].raise < 1 && s.tiles[b.tile].level < s.forecast.peak)
      if (low && afford(s.stock, RAISE_COST[0])) return sim.raise(low.tile)
    }
    return false
  }

  private missing(): Res | null {
    const w = this.next(), s = this.sim.s
    if (!w) return null
    let worst: Res | null = null, gap = 0
    for (const r of ['dong', 'da', 'tre'] as Res[]) { const g = (w.cost[r] ?? 0) - s.stock[r]; if (g > gap) { gap = g; worst = r } }
    return worst
  }

  /** Where a building of this kind would do most good. */
  site(kind: BuildKind): number {
    const { sim } = this, s = sim.s, want = RING[kind]
    const rivers = s.forecast.rivers.map(r => RIVERS[r].a)
    let best = -1, bs = -Infinity
    for (const t of sim.board.tiles) {
      if (!sim.canStand(t.id, kind)) continue
      const pref = want.indexOf(t.ring)
      if (pref < 0) continue
      const off = Math.min(...rivers.map(a => Math.abs(wrapAngle(t.am - a)))) * RINGS[t.ring].r
      // spread towers of one kind apart
      const same = s.buildings.filter(b => b.kind === kind), crowd = Math.min(99, ...same.map(b => Math.hypot(b.x - t.cx, b.z - t.cz)))
      let v = -pref * 3
      if (kind === 'baiCoc') { const lv = s.tiles[t.id].level; if (lv < 1 || lv >= s.forecast.peak - 0.3) continue; v += (t.kind === 'song' ? 4 : 0) - off * 0.7 }
      else if (kind === 'luyTre') v += (t.kind === 'song' ? 6 : 0) - off * 0.7
      else if (kind === 'choiNo' || kind === 'thanCo' || kind === 'chieng') v += -Math.max(0, off - 7) * 0.5 + Math.min(crowd, 12) * 0.45 - (t.kind === 'song' ? 8 : 0)
      else v += Math.min(off, 20) * 0.3
      if (v > bs) { bs = v; best = t.id }
    }
    return best
  }

  /** Spend a budget on a village without playing the days (ready-made bases). */
  static raise(sim: Sim, budget: Record<Res, number>) {
    const bot = new Bot(sim), s = sim.s, keep = { ...s.stock }
    Object.assign(s.stock, budget)
    for (let i = 0; i < 200; i++) {
      const w = bot.next()
      if (!w || !afford(s.stock, w.cost)) break
      if (!(w.up ? sim.upgrade(w.tile) : sim.build(w.tile, w.kind))) break
    }
    const spent = { ...s.stock }
    Object.assign(s.stock, keep)
    return spent
  }

  // ---- night

  private night(dt: number) {
    const { sim } = this, s = sim.s, h = s.hero, foes = sim.foes, w = WEAPON[h.weapon]
    if (h.down > 0) { sim.input.mx = sim.input.mz = 0; return }
    const danger = foes.filter(f => Math.hypot(f.x - h.x, f.z - h.z) < 2.6 + ENEMY[f.kind].radius)
    // the foe with the shortest way home is the one to stop
    let f: Foe | null = null
    for (const q of foes) if (!f || q.eta < f.eta) f = q
    sim.input.hasAim = !!f
    if (f) {
      sim.input.aimX = f.x; sim.input.aimZ = f.z
      const dx = f.x - h.x, dz = f.z - h.z, d = Math.hypot(dx, dz) || 1, keep = w.range * 0.7
      let mx = 0, mz = 0
      if (d > keep + 1.5) { mx = dx / d; mz = dz / d }
      else if (d < keep - 2) { mx = -dx / d; mz = -dz / d }
      for (const q of danger) { const e = Math.hypot(q.x - h.x, q.z - h.z) || 1; mx -= ((q.x - h.x) / e) * 1.4; mz -= ((q.z - h.z) / e) * 1.4 }
      // do not chase out to sea
      const r = Math.hypot(h.x, h.z)
      if (r > 24) { mx -= (h.x / r) * 1.2; mz -= (h.z / r) * 1.2 }
      const l = Math.hypot(mx, mz)
      sim.input.mx = l > 1 ? mx / l : mx; sim.input.mz = l > 1 ? mz / l : mz
    } else this.go(0, 6, 1)
    if (danger.length >= 3 && h.dashCd <= 0 && sim.rng.chance(this.skill * 0.1)) sim.dash(-h.x || 1, -h.z)

    if ((this.wait -= dt) > 0) return
    this.wait = 0.5 + (1 - this.skill) * 1.6
    this.magic()
  }

  private cluster(r: number) {
    let best = { x: 0, z: 0, n: 0 }
    for (const f of this.sim.foes) {
      if (f.tile < 0) continue
      let n = 0
      for (const q of this.sim.foes) if (Math.hypot(q.x - f.x, q.z - f.z) < r) n += ENEMY[q.kind].linh > 10 ? 4 : 1
      if (n > best.n) best = { x: f.x, z: f.z, n }
    }
    return best
  }

  private magic() {
    const { sim } = this, s = sim.s
    const ready = (k: keyof typeof SPELL) => s.spells[k].unlocked && s.spells[k].cd <= 0 && s.linh >= s.spells[k].cost
    const swimmers = sim.foes.filter(f => f.swim && f.tile >= 0).length
    if (ready('rong') && s.water > 2 && (swimmers > 9 || sim.foes.some(f => f.kind === 'nguTinh' && f.swim && f.tile >= 0))) { sim.cast('rong', 0, 0); return }
    const big = this.cluster(6)
    if (ready('xich') && big.n >= 6) { sim.cast('xich', big.x, big.z); return }
    const mid = this.cluster(4.6)
    if (ready('no') && mid.n >= 4) { sim.cast('no', mid.x, mid.z); return }
    // lift a drowned gun, or throw whoever is about to reach the drum
    const wet = s.buildings.find(b => !b.ruined && (b.kind === 'thanCo' || b.kind === 'choiNo') && b.flooded > 0.5)
    if (ready('nui') && wet) { sim.cast('nui', wet.x, wet.z); return }
    // lifting the stakes out of the water under a crowd does what the ebb does
    const trap = s.buildings.find(b => b.kind === 'baiCoc' && sim.depth(b.tile) > 0.4 && sim.foes.filter(f => f.tile === b.tile && f.gait === 'boi').length >= 3)
    if (ready('nui') && trap) { sim.cast('nui', trap.x, trap.z); return }
    const close = this.cluster(3.6)
    if (ready('nui') && close.n >= 4 && s.linh > 45) sim.cast('nui', close.x, close.z)
  }

  private drum(dt: number) {
    this.sim.input.mx = this.sim.input.mz = 0
    if ((this.wait -= dt) > 0) return
    this.wait = 1 / (2.2 + this.skill * 2.4)
    this.sim.strike()
  }
}
