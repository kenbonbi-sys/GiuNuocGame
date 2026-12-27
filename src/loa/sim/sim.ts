/** Puts the parts of the rules together, runs them in order, saves and loads. Works without a page: tools/loa-play.ts. */
import { newLife, type Preset } from '../core/life.ts'
import { Rng } from '../../core/math.ts'
import { ROOM, SEATS, SELF, STEP } from '../core/data.ts'
import { HEROES, RES, type Commands, type Ev, type Foes, type HeroId, type Mate, type Near, type Self, type State, type Stock, type World } from '../core/types.ts'
import { makeLand } from './land.ts'
import { isOut, makeRoam } from './roam.ts'
import { makeLairs } from './lairs.ts'
import { makeRoads } from './roads.ts'
import { makeGrid } from './grid.ts'
import { makeArmy, newFoes } from './army.ts'
import { makeFire } from './fire.ts'
import { makeDead } from './dead.ts'
import { makeTown } from './town.ts'
import { makeBand, newMate } from './band.ts'
import { makeTroops } from './troops.ts'
import { makeMe } from './me.ts'
import { makeDays } from './days.ts'

export { STEP }

/** A chieftain with nothing but his hands. */
export function newSelf(who = 0): Self {
  return {
    who, x: who ? 2.4 : 0, y: 0, z: 6, face: 0, speed: 0, hp: SELF.hp, maxHp: SELF.hp, down: 0, dash: 0, dashCd: 0, weapon: 'tay', owned: ['tay'], tool: 0,
    work: -1, sinceShot: 9, hurtT: 9, level: 1, xp: 0, points: 0, learnt: [], keys: ['', '', ''], cds: {}, load: [], mount: '',
  }
}

function fresh(seed: number, foes: Foes): State {
  return {
    seed, phase: 'sang', day: 1, endless: false, t: 0, left: Infinity, length: Infinity, time: 0,
    stock: Object.fromEntries(RES.map(r => [r, 0])) as Stock, room: ROOM,
    self: newSelf(), pals: [],
    mates: HEROES.map(newMate), seats: SEATS, folk: [], troops: [], wilds: [], cut: {}, works: [], dens: {}, lairs: [], known: [], been: [], goal: null, foes, chiefs: [], bodies: [],
    forecast: { day: 1, title: '', foes: [], gates: [], boss: null }, toCome: 0, killed: 0,
    report: { day: 0, killed: 0, gathered: 0, rose: 0, coins: 0, xp: 0, quiet: false, early: 0 },
    open: ['loi'], marks: {},
  }
}

export class Sim implements Commands {
  readonly w: World
  private evs: Ev[] = []

  /** `text`: a game saved with `save`. Without it a new one, on the land of that seed. */
  constructor(seed: number, text?: string, preset?: Preset) {
    const old = text ? (JSON.parse(text) as { v: number; rng: number; s: Omit<State, 'foes'> }) : null
    if (old && old.v !== 1) throw new Error('a save of another make')
    const rng = new Rng(old ? 1 : seed * 7919 + 13)
    const s: State = old ? { ...fresh(old.s.seed, newFoes()), ...old.s, foes: newFoes() } : { ...fresh(seed, newFoes()), ...(preset ? { life: newLife(preset) } : {}) }
    if (old) { rng.state = old.rng; s.left = s.left ?? Infinity; s.length = s.length ?? Infinity }
    // the parts find each other through `w`, so it is filled in place and nothing may be used while they are being made
    const w: World = (this.w = { s, rng, input: { mx: 0, mz: 0, aimX: 0, aimZ: 0, hasAim: false, fire: false }, crew: [], turn: 0,
      say: (e: Ev) => { if (w.turn) e.by = w.turn; this.evs.push(e) },
      as: (seat, f) => {
        const was = w.turn
        if (seat === was || !w.crew[seat]) return f()
        this.turn(seat)
        try { return f() } finally { this.turn(was) }
      },
      best: (k, base) => {
        let v: number = w.crew[0].me.stat(k, base)
        for (let i = 1; i < w.crew.length; i++) if (!w.crew[i].self.gone) { const o = w.crew[i].me.stat(k, base); v = k === 'giaXay' ? Math.min(v, o) : Math.max(v, o) }
        return v
      },
      close: (x, z) => {
        let b = w.crew[0].self
        for (let i = 1; i < w.crew.length; i++) { const p = w.crew[i].self; if (!p.gone && (p.x - x) ** 2 + (p.z - z) ** 2 < (b.x - x) ** 2 + (b.z - z) ** 2) b = p }
        return b
      },
    } as Partial<World> as World)
    const made = makeLand(s.seed)
    w.land = made.land
    if (!old) s.wilds = made.wilds
    w.grid = makeGrid(w); w.army = makeArmy(w); w.fire = makeFire(w); w.dead = makeDead(w); w.town = makeTown(w); w.band = makeBand(w); w.me = makeMe(w); w.crew.push({ self: s.self, me: w.me, input: w.input }); w.troops = makeTroops(w)
    s.self.who = 0; s.pals ??= []; s.cut ??= {}; s.dens ??= {}; s.lairs = []; s.known ??= []; s.been ??= []; s.goal ??= null
    // a friend of another day; he stands nowhere until he comes again
    for (const p of s.pals) { p.gone = true; p.load = []; this.sit(p) }
    w.days = makeDays(w)
    w.roam = makeRoam(w)
    w.lairs = makeLairs(w)
    w.roads = makeRoads(w)
    for (const b of s.works) if (!b.ruined) w.grid.put(b)
    s.forecast = w.days.forecast(s.day)
    s.self.y = w.land.y(s.self.x, s.self.z)
    w.roads.settle(); w.roam.settle()
  }

  get s() { return this.w.s }

  private turn(i: number) {
    const { w } = this, q = w.crew[i]
    w.turn = i; w.s.self = q.self; w.me = q.me; w.input = q.input
  }
  private sit(self: Self) {
    const { w } = this, was = w.s.self
    w.s.self = self
    const me = makeMe(w)
    w.s.self = was
    self.who = w.crew.length
    w.crew.push({ self, me, input: { mx: 0, mz: 0, aimX: 0, aimZ: 0, hasAim: false, fire: false } })
  }
  /** A friend takes the seat beside the first, or comes back to it. He has the tools of the village, but learns for himself. */
  join(): Self {
    const { w } = this, { s } = w, me = s.self
    // two together keep to Cổ Loa for now: the country beyond is made round one alone. Whoever is out there comes home
    w.land.shut = true
    if (me.mount === 'thuyen') me.mount = ''
    if (!w.land.open(me.x, me.z)) { me.x = 2; me.z = 7; me.y = w.land.y(2, 7) }
    for (const m of s.mates) if (!w.land.open(m.x, m.z)) { m.x = me.x + 1.5; m.z = me.z + 1; w.grid.walk(m, 0.01, 0.01, 0.5) }
    w.roam.settle(); w.lairs.clear(); w.roads.settle()
    let p = s.pals[0]
    if (!p) {
      p = newSelf(1)
      // whoever comes late does not begin as a beginner
      p.level = Math.max(1, s.self.level - 1); p.points = p.level - 1
      s.pals.push(p); this.sit(p)
    }
    const a = s.self
    p.gone = false; p.down = 0; p.dash = 0; p.work = -1; p.load = []; p.tool = a.tool
    for (const k of a.owned) if (!p.owned.includes(k)) p.owned.push(k)
    if (p.weapon === 'tay') p.weapon = a.weapon
    p.x = a.x + 1.6; p.z = a.z + 0.6
    w.grid.walk(p, 0.01, 0.01, 0.5)
    p.y = w.land.y(p.x, p.z)
    w.as(1, () => { p.hp = w.me.stat('mau', SELF.hp) })
    p.maxHp = p.hp = Math.round(p.hp)
    this.recount()
    return p
  }
  leave() {
    const { w } = this, p = w.s.pals[0]
    if (w.land.shut) { w.land.shut = false; w.roads.settle(); w.roam.settle() }
    if (!p || p.gone) return
    w.as(1, () => { for (const id of p.load) { const b = w.s.bodies.find(q => q.id === id); if (b) w.dead.drop(b, p.x, p.z) } })
    p.load = []; p.gone = true; Object.assign(w.crew[1].input, { mx: 0, mz: 0, fire: false, hasAim: false })
    for (const m of w.s.mates) if (m.lead) m.lead = 0
    this.recount()
  }
  /** what is known of tomorrow depends on how many of us there are */
  private recount() { const { s } = this.w; if (s.phase === 'sang' && !s.life) { s.forecast = this.w.days.forecast(s.day); s.toCome = s.forecast.foes.reduce((a, q) => a + q.n, 0) } }

  step(dt: number) {
    const { w } = this, s = w.s
    s.time += dt; s.t += dt
    if (s.phase === 'thua') return
    w.grid.step(dt); w.days.step(dt); w.roam.step(); w.lairs.step(dt); w.roads.step()
    for (let i = 0; i < w.crew.length; i++) if (!w.crew[i].self.gone) { if (i) w.as(i, () => w.me.step(dt)); else w.me.step(dt) }
    w.band.step(dt); w.troops.step(dt); w.town.step(dt); w.army.step(dt); w.fire.step(dt); w.dead.step(dt)
  }

  /** what happened since the last call; the generals listen first, for their wishes */
  drain(): Ev[] {
    const out = this.evs
    for (let i = 0; i < out.length; i++) this.w.band.on(out[i])
    this.evs = []
    return out
  }

  /** Only a morning can be kept: nobody is on the field then. Infinity does not survive JSON and comes back in the constructor. */
  save(): string {
    this.w.roam.note(); this.w.lairs.note()
    const { foes: _, lairs: __, ...s } = this.w.s
    s.wilds = s.wilds.filter(n => !isOut(n))
    return JSON.stringify({ v: 1, rng: this.w.rng.state, s: { ...s, left: isFinite(s.left) ? s.left : undefined, length: isFinite(s.length) ? s.length : undefined } })
  }

  near(): Near | null { return this.w.me.near() }
  use() { return this.w.me.use() }
  build(...a: Parameters<Commands['build']>) { return this.w.town.build(...a) }
  line(...a: Parameters<Commands['line']>) { return this.w.town.line(...a) }
  raise(id: number) { return this.w.town.raise(id) }
  sell(id: number) { return this.w.town.sell(id) }
  repair(id: number) { return this.w.town.repair(id) }
  craft(what: Parameters<Commands['craft']>[0]) { return this.w.town.craft(what) }
  trade(...a: Parameters<Commands['trade']>) { return this.w.town.trade(...a) }
  dash(dx: number, dz: number) { return this.w.me.dash(dx, dz) }
  cast(...a: Parameters<Commands['cast']>) { return this.w.me.cast(...a) }
  setKey(...a: Parameters<Commands['setKey']>) { this.w.me.setKey(...a) }
  wield(w: Parameters<Commands['wield']>[0]) { return this.w.me.wield(w) }
  order(...a: Parameters<Commands['order']>) { return this.w.band.order(...a) }
  train(hero: HeroId, coins: number) { return this.w.band.train(hero, coins) }
  learn(who: HeroId | 'self', talent: string) { return who === 'self' ? this.w.me.learn(talent) : this.w.band.learn(who, talent) }
  recruit(...a: Parameters<Commands['recruit']>) { return this.w.troops.recruit(...a) }
  guard(on: boolean) { return this.w.troops.guard(on) }
  mount() { return this.w.me.mount() }
  ride(to: string) { return this.w.roads.ride(to) }
  horn() { return this.w.days.horn() }
  next() { return this.w.days.next() }
}
export type { Mate }
