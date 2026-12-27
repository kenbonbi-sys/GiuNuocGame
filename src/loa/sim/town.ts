/** The town: goods, prices, what is built and what falls, tools and weapons, the market, the wild that grows back, and the villagers. */
import { atWar, danger, gathering, haunted, quiet } from '../core/life.ts'
import { TROOP } from '../core/troops.ts'
import { clamp, damp, wrapAngle } from '../../core/math.ts'
import { FOLK_BLOW, LEVEL_NEEDS, NODE, PRICE, ROOM, ROOM_KHO, SELL, TOOL_COST, WEAPON, WORK, WORK_ORDER, heart } from '../core/data.ts'
import { CELL, HALF, N, RES, type Body, type Cost, type Ev, type Folk, type Level, type Res, type Tier, type Town, type Wild, type Work, type WorkKind, type World } from '../core/types.ts'
import { isOut } from './roam.ts'
import { HOLD, THICK, fortGives, fortNear, forts } from './forts.ts'

/** part of a level's price that a ruin costs to stand up again; what is only damaged costs its share of that */
const REBUILD = 0.5
/** how much more a better axe brings with every blow, by tier */
const TOOL_K = [1, 1, 1.3, 1.7]
/** rice of one field at dawn by level, and seconds it needs to ripen */
const CROP = [8, 14, 22], RIPE = 260
/** the first axe is made no farther than this from the middle of the fire */
const BY_FIRE = 10
/** these leave nothing behind when they fall; everything else stays as a ruin */
const GONE = new Set<WorkKind>(['luy', 'chong', 'hoDau'])
/** seconds between two reports of blows at the same building */
const THUD = 0.3
/** the longest line of walls drawn at once */
const LINE = 80

const half = (b: { kind: WorkKind; turn: number }, side: 0 | 1) => { const i = WORK[b.kind]; return ((b.turn & 1) === side ? i.w : i.d) * CELL / 2 }

/** Cells from one to the other, first to last. Steps go sideways or down, never across a corner, so that a slanting wall has no holes. */
export function cellLine(cx0: number, cz0: number, cx1: number, cz1: number): number[] {
  const nx = Math.abs(cx1 - cx0), nz = Math.abs(cz1 - cz0), sx = Math.sign(cx1 - cx0), sz = Math.sign(cz1 - cz0), out: number[] = []
  let x = cx0, z = cz0, ix = 0, iz = 0
  const put = () => { if (x >= 0 && z >= 0 && x < N && z < N) out.push(z * N + x) }
  put()
  while ((ix < nx || iz < nz) && out.length < LINE) {
    if ((1 + 2 * ix) * nz < (1 + 2 * iz) * nx) { ix++; x += sx } else { iz++; z += sz }
    put()
  }
  return out
}

/** what it takes to make it whole again */
export function repairPrice(w: World, b: Work): Cost {
  // a handful of sticks and a ring of stones: the fire can always be lit again
  if (b.kind === 'loi' && b.ruined) return { ...WORK.loi.cost[0] }
  const full = w.town.price(b.kind, b.level), k = REBUILD * (b.ruined ? 1 : 1 - b.hp / b.maxHp), out: Cost = {}
  let most: Res | null = null
  for (const r of RES) {
    const n = full[r]
    if (!n) continue
    if (!most || n > full[most]!) most = r
    const q = Math.round(n * k)
    if (q) out[r] = q
  }
  if (most && !Object.keys(out).length) out[most] = 1
  return out
}

/** what comes back when it is taken down */
export function sellPrice(w: World, b: Work): Cost {
  const out: Cost = {}
  for (let l = 1; l <= b.level; l++) {
    const c = w.town.price(b.kind, l as Level)
    for (const r of RES) if (c[r]) out[r] = (out[r] ?? 0) + c[r]!
  }
  for (const r of RES) if (out[r]) out[r] = Math.floor(out[r]! * SELL * (b.ruined ? 0.5 : 1))
  return out
}

export function makeTown(w: World): Town {
  const { s } = w
  let wildsOf: Wild[] | null = null
  const byId = new Map<number, Work>(), wildById = new Map<number, Wild>(), thuds = new Map<number, { t: number; dmg: number }>()
  let last = 0, tick = 0, rest = 0, restFolk = 0

  const refuse = (why: Extract<Ev, { t: 'khong' }>['why']) => { w.say({ t: 'khong', why }); return false }
  const newId = () => { for (const b of s.works) if (b.id > last) last = b.id; return ++last }
  const get = (id: number) => {
    if (byId.size !== s.works.length) { byId.clear(); for (const b of s.works) byId.set(b.id, b) }
    return byId.get(id) ?? null
  }
  const wild = (id: number) => {
    if (wildsOf !== s.wilds || wildById.size !== s.wilds.length) { wildsOf = s.wilds; wildById.clear(); for (const n of s.wilds) wildById.set(n.id, n) }
    return wildById.get(id) ?? null
  }
  /** highest level of its kind that stands, 0 = none */
  const level = (kind: WorkKind) => { let l = 0; for (const b of s.works) if (b.kind === kind && !b.ruined && b.level > l) l = b.level; return l }
  const number = (kind: WorkKind) => { let n = 0; for (const b of s.works) if (b.kind === kind) n++; return n }
  const hpOf = (kind: WorkKind, l: number) => Math.round(WORK[kind].hp[l - 1] * (kind === 'luy' || kind === 'cong' ? w.best('luyMau', 1) : 1))

  // ---------------------------------------------------------------- goods

  const lack = (c: Cost): Cost | null => {
    let out: Cost | null = null
    for (const r in c) { const q = r as Res, d = c[q]! - s.stock[q]; if (d > 0) (out ??= {})[q] = d }
    return out
  }
  const pay = (c: Cost) => {
    for (const r in c) if (c[r as Res]! > s.stock[r as Res]) return false
    for (const r in c) s.stock[r as Res] -= c[r as Res]!
    return true
  }
  /** what was above the room when a storehouse fell stays, but nothing is added to it */
  const gain = (res: Res, n: number) => {
    const v = s.stock[res] + n
    s.stock[res] = res === 'tien' || n < 0 ? Math.max(0, v) : Math.max(s.stock[res], Math.min(v, s.room))
  }
  const price = (kind: WorkKind, l: Level): Cost => {
    const c = WORK[kind].cost[l - 1], out: Cost = {}
    if (!c) return out
    const k = w.best('giaXay', 1)
    for (const r in c) out[r as Res] = Math.max(1, Math.round(c[r as Res]! * k))
    return out
  }

  // ---------------------------------------------------------------- building

  const can = (kind: WorkKind) => (kind === 'loi' ? !level('loi') : kind === 'don' ? s.open.includes('don') && number('don') < HOLD[heart(s)] : s.open.includes(kind) && (!WORK[kind].most || number(kind) < WORK[kind].most!))
  /** after every change of what stands: room in the store, what is open, the houses of the villagers */
  const count = () => {
    let room = ROOM
    for (const b of s.works) if (b.kind === 'kho' && !b.ruined) room += ROOM_KHO * b.level
    s.room = room
    const h = heart(s)
    for (const k of WORK_ORDER) if (WORK[k].from <= h && !s.open.includes(k)) { s.open.push(k); w.say({ t: 'moKhoa', kind: k }) }
    folk.changed()
  }
  /** Whoever stood where something solid went up steps aside. Not from the fire: one stands beside it when it is lit, and the grid leads them out when it grows. */
  const aside = (b: Work) => {
    if (WORK[b.kind].flat || b.kind === 'cong' || b.kind === 'loi') return
    if (b.kind === 'don') { for (const p of [...w.crew.map(q => q.self), ...s.mates.filter(m => m.state === 'theo')]) { const dx = p.x - b.x, dz = p.z - b.z, l = Math.hypot(dx, dz) || 1; if (l < THICK + 1) { p.x = b.x + (dx / l) * (THICK + 1); p.z = b.z + (dz / l) * (THICK + 1) } } return }
    const hw = half(b, 0) + 0.6, hd = half(b, 1) + 0.6
    const move = (p: { x: number; z: number }) => {
      const dx = p.x - b.x, dz = p.z - b.z
      if (Math.abs(dx) >= hw || Math.abs(dz) >= hd) return
      // the nearest side that is free; hemmed in on all four he stays, and the grid lets him out bit by bit
      let best = Infinity, x = p.x, z = p.z
      const side = (px: number, pz: number) => { const d = Math.abs(px - p.x) + Math.abs(pz - p.z); if (d < best && !built(px, pz) && w.land.open(px, pz)) { best = d; x = px; z = pz } }
      side(b.x - hw, p.z); side(b.x + hw, p.z); side(p.x, b.z - hd); side(p.x, b.z + hd)
      p.x = x; p.z = z
    }
    for (const { self: p } of w.crew) if (!p.gone) move(p)
    s.folk.forEach(move)
    for (const m of s.mates) if (m.state === 'theo') move(m)
  }
  const sayBuilt = (b: Work) => w.say({ t: 'xay', kind: b.kind, level: b.level, x: b.x, y: w.land.y(b.x, b.z), z: b.z, id: b.id })
  /** stands it up; price and place have been looked at */
  const put = (kind: WorkKind, x: number, z: number, turn: 0 | 1 | 2 | 3) => {
    const c = w.grid.cover(kind, x, z, turn)
    // new timber goes over old ruins
    for (let i = s.works.length - 1; i >= 0; i--) {
      const o = s.works[i]
      if (o.ruined && w.grid.cover(o.kind, o.x, o.z, o.turn).cells.some(q => c.cells.includes(q))) drop(o)
    }
    const hp = hpOf(kind, 1)
    const b: Work = { id: newId(), kind, level: 1, x: c.x, z: c.z, turn, hp, maxHp: hp, aim: Math.atan2(c.x, c.z), sinceShot: 9, age: 0, hurtT: 9, ruined: false, t: 0 }
    s.works.push(b); byId.set(b.id, b)
    w.grid.put(b); aside(b)
    // sticks, pebbles and grass are cleared away first, or they would lie under the floor where nobody gets at them
    const hw = half(b, 0), hd = half(b, 1)
    for (const n of s.wilds) if (n.left > 0 && Math.abs(n.x - b.x) < hw && Math.abs(n.z - b.z) < hd && !NODE[n.kind].solid) { n.left = 0; n.back = NODE[n.kind].back }
    sayBuilt(b)
    return b
  }
  const drop = (b: Work) => {
    const i = s.works.indexOf(b)
    if (i >= 0) s.works.splice(i, 1)
    byId.delete(b.id); thuds.delete(b.id)
  }
  /** why it may not be raised, or null */
  const cannotRaise = (b: Work) => {
    const next = b.level + 1
    if (b.ruined || !WORK[b.kind].cost[next - 1]) return 'khac' as const
    // one step at a time: first they have to be beaten who came for the last one
    if (b.kind === 'loi' && s.life?.trial) return 'khac' as const
    return b.kind !== 'loi' && heart(s) < LEVEL_NEEDS[next as Level] ? 'khac' as const : null
  }
  const lift = (b: Work) => {
    b.level = (b.level + 1) as Level
    b.maxHp = b.hp = hpOf(b.kind, b.level); b.age = 0
    sayBuilt(b)
  }
  const idle = () => s.phase === 'thua' || s.phase === 'thang'
  const built = (x: number, z: number) => w.grid.at[w.grid.cz(z) * N + w.grid.cx(x)] >= 0

  const town: Town = {
    lack, pay, gain, price, can, get,

    build(kind, x, z, turn) {
      if (idle()) return refuse('khac')
      if (kind === 'loi') {
        if (level('loi')) return refuse('day')
        if (Math.abs(x) > CELL || Math.abs(z) > CELL) return refuse('cho')
        x = z = 0
      } else {
        if (!s.open.includes(kind)) return refuse('khac')
        if (!can(kind)) return refuse(kind === 'don' ? 'khac' : 'day')
        if (!w.grid.fits(kind, x, z, turn)) return refuse('cho')
      }
      if (!pay(price(kind, 1))) return refuse('thieu')
      put(kind, x, z, turn); count()
      return true
    },

    line(kind, x0, z0, x1, z1) {
      if (idle() || !WORK[kind].line || !s.open.includes(kind)) { refuse('khac'); return 0 }
      const g = w.grid
      let n = 0, poor = false
      for (const c of cellLine(g.cx(x0), g.cz(z0), g.cx(x1), g.cz(z1))) {
        const old = g.at[c] >= 0 ? get(g.at[c]) : null
        // over what stands there already the same line lays the next level
        if (old) {
          if (old.kind !== kind || cannotRaise(old)) continue
          if (!pay(price(kind, (old.level + 1) as Level))) { poor = true; break }
          lift(old); n++
          continue
        }
        const x = g.wx(c % N), z = g.wz((c / N) | 0)
        if (!g.fits(kind, x, z, 0)) continue
        if (!pay(price(kind, 1))) { poor = true; break }
        put(kind, x, z, 0); n++
      }
      if (n) count()
      if (poor || !n) refuse(poor ? 'thieu' : 'cho')
      return n
    },

    raise(id) {
      const b = get(id)
      if (!b || idle()) return refuse('khac')
      const why = cannotRaise(b)
      if (why) return refuse(why)
      if (!pay(price(b.kind, (b.level + 1) as Level))) return refuse('thieu')
      lift(b); count()
      if (b.kind === 'loi') w.days.raised?.(b.level)
      return true
    },

    sell(id) {
      const b = get(id)
      if (!b || b.kind === 'loi' || idle()) return refuse('khac')
      const back = sellPrice(w, b)
      if (!b.ruined) w.grid.clear(b)
      drop(b); count()
      for (const r in back) gain(r as Res, back[r as Res]!)
      // whoever still waited to be trained goes home, and what was paid for him comes back
      for (const k of b.q ?? []) for (const r in TROOP[k].cost) gain(r as Res, TROOP[k].cost[r as Res]!)
      w.say({ t: 'thao', kind: b.kind, x: b.x, y: w.land.y(b.x, b.z), z: b.z })
      return true
    },

    repair(id) {
      const b = get(id)
      if (!b || idle() || (!b.ruined && b.hp >= b.maxHp)) return refuse('khac')
      if (b.ruined) {
        // the place may have been taken since; whoever of us stands in it only has to step aside
        for (const c of w.grid.cover(b.kind, b.x, b.z, b.turn).cells) if (w.grid.at[c] >= 0) return refuse('cho')
        if (w.army.nearest(b.x, b.z, Math.max(half(b, 0), half(b, 1)) + 0.5) >= 0) return refuse('cho')
      }
      if (!pay(repairPrice(w, b))) return refuse('thieu')
      const was = b.ruined
      if (was && b.kind === 'loi') b.level = Math.max(1, b.level - 1) as Level
      b.ruined = false; b.maxHp = b.hp = hpOf(b.kind, b.level)
      if (was) { b.age = 0; b.hurtT = 9; b.sinceShot = 9; b.t = 0; w.grid.put(b); aside(b); sayBuilt(b); count() }
      else w.say({ t: 'sua', x: b.x, y: w.land.y(b.x, b.z), z: b.z })
      return true
    },

    craft(what) {
      const me = s.self
      if (idle()) return refuse('khac')
      if (what === 'riu' && !me.tool) what = 'dungCu'
      if (what === 'dungCu') {
        const next = me.tool + 1
        if (next > 3 || (next === 1 ? !level('loi') : level('xuong') < next - 1)) return refuse('khac')
        if (next === 1 && Math.hypot(me.x, me.z) > BY_FIRE) return refuse('xa')
        if (!pay(TOOL_COST[next as 1 | 2 | 3])) return refuse('thieu')
        me.tool = next as Tier
        // made once, there for everybody
        for (const { self: p } of w.crew) { p.tool = me.tool; if (!p.owned.includes('riu')) p.owned.push('riu'); if (p.weapon === 'tay') p.weapon = 'riu' }
        folk.changed()
        w.say({ t: 'dungCu', tier: me.tool })
        return true
      }
      const i = WEAPON[what]
      if (!i || me.owned.includes(what) || (i.forge ? level('loRen') < i.forge : !level('loi'))) return refuse('khac')
      if (!pay(i.cost)) return refuse('thieu')
      for (const { self: p } of w.crew) if (!p.owned.includes(what)) p.owned.push(what)
      me.weapon = what
      w.say({ t: 'vuKhi', weapon: what })
      return true
    },

    trade(res, n) {
      const p = PRICE[res], l = level('cho')
      n = Math.trunc(n)
      if (!p || !l || !n || idle()) return refuse('khac')
      if (n > 0) {
        n = Math.min(n, Math.floor(s.room - s.stock[res]))
        if (n <= 0) return refuse('day')
        if (!pay({ tien: Math.ceil(n * p) })) return refuse('thieu')
        s.stock[res] += n
        return true
      }
      const coins = Math.floor(-n * p * (l > 1 ? 1 / 2 : 1 / 3) + 1e-6)
      if (s.stock[res] < -n) return refuse('thieu')
      // too little to be worth a coin
      if (!coins) return refuse('khac')
      s.stock[res] += n; s.stock.tien += coins
      return true
    },

    hurt(id, dmg, x, z) {
      const b = get(id)
      if (!b || b.ruined || idle() || !(dmg > 0)) return false
      b.hp -= dmg; b.hurtT = 0
      const y = w.land.y(b.x, b.z), q = thuds.get(b.id) ?? { t: -9, dmg: 0 }
      q.dmg += dmg
      if (s.time - q.t >= THUD || s.time < q.t) {
        const hx = half(b, 0), hz = half(b, 1)
        w.say({ t: 'danhNha', id: b.id, kind: b.kind, x: clamp(x, b.x - hx, b.x + hx), y: y + Math.min(1.2, WORK[b.kind].h / 2), z: clamp(z, b.z - hz, b.z + hz), dmg: q.dmg })
        q.t = s.time; q.dmg = 0
      }
      thuds.set(b.id, q)
      if (b.hp > 0) return false
      b.hp = 0
      w.say({ t: 'sapNha', id: b.id, kind: b.kind, level: b.level, x: b.x, y, z: b.z })
      if (b.kind === 'loi') {
        b.ruined = true
        // in a living world it is not the end: they rob the place and go, and somebody lights it again
        if (w.days.fireOut?.()) { b.t = 0; w.grid.clear(b); count(); return true }
        s.phase = 'thua'; s.t = 0; s.left = s.length = Infinity
        w.say({ t: 'pha', phase: 'thua', day: s.day })
        return true
      }
      w.grid.clear(b)
      if (GONE.has(b.kind)) drop(b)
      else { b.ruined = true; b.t = 0; thuds.delete(b.id) }
      count()
      return true
    },

    chop(id, power, self) {
      const n = wild(id)
      if (!n || n.left <= 0) return 0
      const i = NODE[n.kind], y = w.land.y(n.x, n.z)
      if (s.self.tool < i.need) { if (self) w.say({ t: 'cung', need: i.need, x: n.x, y, z: n.z }); return 0 }
      // a full store: the wild thing is left alone, it would only go to waste
      if (self && s.stock[i.res] >= s.room) { refuse('day'); return 0 }
      n.hitT = 0
      // goods come whole; what is broken off beyond that is added to the next blow
      const v = i.per * TOOL_K[s.self.tool] * power * (self ? w.me.stat('gom', 1) : 1) + (self ? rest : restFolk)
      let got = Math.floor(v + 1e-6)
      if (self) rest = v - got; else restFolk = v - got
      got = Math.min(got, Math.ceil(n.left))
      n.left = Math.max(0, n.left - got)
      const done = n.left <= 0
      if (done) { n.back = i.back; if (i.solid) folk.cleared() }
      if (self) gain(i.res, got)
      w.say({ t: 'gat', kind: n.kind, res: i.res, n: got, x: n.x, y, z: n.z, done, self })
      return got
    },

    dawn() {
      for (const n of s.wilds) {
        if (n.left > 0) { n.left = Math.min(n.max, n.left + Math.ceil(n.max / 3)); continue }
        if (--n.back > 0) continue
        // not through the floor of a house, nor through its wall
        const r = NODE[n.kind].solid * 0.8
        if (built(n.x, n.z) || built(n.x - r, n.z) || built(n.x + r, n.z) || built(n.x, n.z - r) || built(n.x, n.z + r) || fortNear(s, n.x, n.z, 0.8)) { n.back = 1; continue }
        n.back = 0; n.left = n.max; n.hitT = 9
      }
      const mend = s.folk.length ? Math.min(0.5, 0.12 + 0.02 * s.folk.length) : 0
      for (const b of s.works) {
        if (b.ruined) continue
        b.hp = Math.min(b.maxHp, b.hp + b.maxHp * mend)
        if (b.kind === 'hoDau') b.t = 0
        if (b.kind === 'ruong') {
          const rice = Math.round(CROP[b.level - 1] * clamp(b.t))
          b.t = 0
          if (rice) { gain('lua', rice); w.say({ t: 'thuLua', n: rice, x: b.x, y: w.land.y(b.x, b.z), z: b.z }) }
        }
      }
      const held = forts(s), sent: Cost = {}
      for (const b of held) { const q = fortGives(w, b); for (const r in q) sent[r as Res] = (sent[r as Res] ?? 0) + q[r as Res]! }
      if (held.length) { for (const r in sent) gain(r as Res, sent[r as Res]!); w.say({ t: 'donGop', n: held.length, goods: sent }) }
      count(); folk.cleared()
    },

    step(dt) {
      for (const n of s.wilds) if (n.hitT < 9) n.hitT += dt
      for (const b of s.works) {
        b.age += dt; b.hurtT += dt
        if (b.kind === 'ruong' && !b.ruined && b.t < 1) b.t = Math.min(1, b.t + dt / RIPE)
      }
      if ((tick -= dt) <= 0) {
        tick = 1
        // walls grow stronger the moment their builder learns it
        const k = w.best('luyMau', 1)
        for (const b of s.works) if (b.kind === 'luy' || b.kind === 'cong') {
          const m = Math.round(WORK[b.kind].hp[b.level - 1] * k)
          if (m !== b.maxHp) { b.hp *= m / b.maxHp; b.maxHp = m }
        }
        count()
      }
      folk.step(dt)
    },
  }
  const folk = makeFolk(w, town)
  return town
}

// ------------------------------------------------------------------ the villagers

const SPEED = 3.4, GIRTH = 0.4
/** they run from foes nearer than this, and come out again after so many quiet seconds */
const FEAR = 14, CALM = 2.5
/** seconds between two blows of theirs; the most one carries of goods and of bodies */
const PACE = FOLK_BLOW, LOAD = 10, BODIES = 2
/** no farther from the fire than this for goods, for bodies while the enemy is still about, and for mending */
const FAR = 115, FAR_BODY = 60, FAR_MEND = 44
/** What is commonly paid while the fire has that level, beside the next level of the fire itself: bamboo at first, then what rammed earth takes, then stone and metal. */
const WANT: Cost[] = [
  { go: 26, tre: 60, rom: 14, da: 18, lua: 10, dong: 4 }, { go: 34, tre: 80, rom: 20, da: 24, lua: 16, dong: 12 }, { go: 60, tre: 46, rom: 44, da: 50, lua: 24, dong: 36, sat: 12 },
  { go: 60, tre: 34, rom: 30, da: 90, lua: 24, dong: 60, sat: 30 }, { go: 60, tre: 30, rom: 20, da: 120, lua: 24, dong: 90, sat: 50 },
]
/** health mended for one stone, and stones they leave for their lord */
const PER_STONE = 60, KEEP = 8
/** cost of entering a cell in tenths: straight, across; near something solid; over one's own wall on a ladder, when no gate is near (less when he only thinks about where to go, so that a sealed town does not starve) */
const STRAIGHT = 10, ACROSS = 14, CLOSE = 5, LADDER = 420, LADDER_THOUGHT = 250
/** cells opened in one search at most, searches per step, cells per step of the map of distances */
const TRY = 4500, WAYS = 1, SLICE = 2200

/** Smallest first, in flat arrays: nothing is allocated while they walk. */
function makeHeap(cap: number) {
  const key = new Int32Array(cap), val = new Int32Array(cap)
  let n = 0
  return {
    clear() { n = 0 },
    get size() { return n },
    push(k: number, v: number) {
      if (n >= cap) return
      let i = n++
      while (i > 0) { const p = (i - 1) >> 1; if (key[p] <= k) break; key[i] = key[p]; val[i] = val[p]; i = p }
      key[i] = k; val[i] = v
    },
    pop() {
      const out = val[0], k = key[--n], v = val[n]
      let i = 0
      for (;;) {
        let c = i * 2 + 1
        if (c >= n) break
        if (c + 1 < n && key[c + 1] < key[c]) c++
        if (key[c] >= k) break
        key[i] = key[c]; val[i] = val[c]; i = c
      }
      key[i] = k; val[i] = v
      return out
    },
  }
}

/** What a villager has in mind beside what everybody sees. Not saved: after loading they simply think again. */
interface Mind {
  /** corners of the way still ahead (x, z, x, z...), the next one, and the place it leads to */
  way: number[]; i: number; tx: number; tz: number; map: number; lost: boolean
  /** shut in by what was built round him: first out, straight through, to where the ways are */
  cut: boolean
  /** looking whether one gets on */
  ox: number; oz: number; chk: number; tries: number; ghost: number
  look: number; fear: boolean; calm: number
  blow: number; bodies: Body[]; busy: number
}

function makeFolk(w: World, town: Town) {
  const { s } = w, C = N * N
  const minds = new Map<number, Mind>()
  /** where each of them lives, in the order of s.folk */
  const homes: { x: number; z: number }[] = []
  /** targets nobody could get to, until when they are left alone */
  const shun = new Map<number, number>()
  const wanted = {} as Record<Res, number>, coming = {} as Record<Res, number>
  let lastId = 0, budget = 0, hammer = 0, stone = 0, sum = -1
  let speed = SPEED

  // a saved game does not know who had whom on the shoulder
  if (w.dead) for (const b of s.bodies) if (b.by === 2) w.dead.drop(b, b.x, b.z)

  // ---- the ground as they see it: 0 free, 1 beside something, 2 a wall of ours, 3 shut
  const shut = new Uint8Array(C), block = new Uint8Array(C), far = new Int32Array(C).fill(-1)
  /** the map of distances from the fire is worked out in slices, into `next`, and then shown as `far` */
  const next = new Int32Array(C), open = makeHeap(C * 4)
  let map = 0, dirty = true, running = false, wait = 0
  for (let c = 0; c < C; c++) if (!w.land.open((c % N + 0.5) * CELL - HALF, ((c / N | 0) + 0.5) * CELL - HALF)) shut[c] = 3
  const cellOf = (x: number, z: number) => clamp(w.grid.cz(z), 0, N - 1) * N + clamp(w.grid.cx(x), 0, N - 1)

  const survey = () => {
    const { at } = w.grid
    block.set(shut)
    for (const n of s.wilds) if (n.left > 0 && NODE[n.kind].solid && !isOut(n)) block[cellOf(n.x, n.z)] = 3
    for (let c = 0; c < C; c++) {
      if (at[c] < 0) continue
      const k = town.get(at[c])?.kind
      if (k && k !== 'cong' && k !== 'loi' && !WORK[k].flat) block[c] = k === 'luy' ? 2 : 3
    }
    // one can walk right up to the first fire, but not into the hall that stands there later
    const h = heart(s)
    if (h) for (const c of w.grid.cover('loi', 0, 0, 0).cells) if (h > 1 || Math.hypot(w.grid.wx(c % N), w.grid.wz(c / N | 0)) < CELL) block[c] = 3
    for (let c = 0; c < C; c++) {
      if (block[c] < 2) continue
      const x = c % N, z = c / N | 0
      for (let q = Math.max(0, z - 1); q <= Math.min(N - 1, z + 1); q++) for (let p = Math.max(0, x - 1); p <= Math.min(N - 1, x + 1); p++) if (!block[q * N + p]) block[q * N + p] = 1
    }
  }
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1]
  /** price of the step from cell x, z in direction d; -1 = no way */
  const toll = (x: number, z: number, d: number, ladder: number) => {
    const a = x + DX[d], b = z + DZ[d]
    if (a < 0 || b < 0 || a >= N || b >= N) return -1
    const k = block[b * N + a]
    if (k === 3) return -1
    if (d > 3) {
      if (k === 2 || block[z * N + a] > 1 || block[b * N + x] > 1) return -1
      return ACROSS + (k ? CLOSE : 0)
    }
    return STRAIGHT + (k === 2 ? ladder : k ? CLOSE : 0)
  }
  const measure = () => {
    if (!running) {
      if (!dirty || (wait -= 1) > 0) return
      dirty = false; running = true; wait = 45
      survey(); next.fill(-1); open.clear()
      const m = cellOf(0.1, 0.1)
      next[m] = 0; open.push(0, m)
      // out of the house of the fire, whose own cells are shut
      const r = Math.ceil(WORK.loi.w / 2) + 1, mx = m % N, mz = m / N | 0
      for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) {
        const c = (mz + q) * N + mx + p
        if (block[c] < 3 && next[c] < 0) { next[c] = Math.round(Math.hypot(p, q) * STRAIGHT); open.push(next[c], c) }
      }
    }
    for (let k = 0; k < SLICE && open.size; k++) {
      const c = open.pop(), x = c % N, z = c / N | 0
      for (let d = 0; d < 8; d++) {
        const t = toll(x, z, d, LADDER_THOUGHT)
        if (t < 0) continue
        const o = (z + DZ[d]) * N + x + DX[d], g = next[c] + t
        if (next[o] < 0 || g < next[o]) { next[o] = g; open.push(g, o) }
      }
    }
    if (!open.size) { running = false; far.set(next); house() }
  }
  /** steps from the fire to a place or beside it, in units; Infinity when no way leads there */
  const walkTo = (x: number, z: number) => {
    const c = cellOf(x, z), cx = c % N, cz = c / N | 0
    let best = Infinity
    for (let q = Math.max(0, cz - 1); q <= Math.min(N - 1, cz + 1); q++) for (let p = Math.max(0, cx - 1); p <= Math.min(N - 1, cx + 1); p++) { const d = far[q * N + p]; if (d >= 0 && d < best) best = d }
    return best * CELL / STRAIGHT
  }

  /** nothing in the way of a straight walk */
  const clear = (ax: number, az: number, bx: number, bz: number) => {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz)
    if (d < 0.01) return true
    const sx = -dz / d * 0.5, sz = dx / d * 0.5, n = Math.ceil(d / 0.6)
    for (let i = 1; i <= n; i++) {
      const x = ax + dx * i / n, z = az + dz * i / n
      if (block[cellOf(x + sx, z + sz)] > 1 || block[cellOf(x - sx, z - sz)] > 1) return false
    }
    return true
  }

  const seen = new Int32Array(C), cost = new Int32Array(C), from = new Int32Array(C), edge = makeHeap(C * 2), cells: number[] = []
  let round = 0
  /** Finds a way to within `near` of a place and leaves its corners in `m.way`. False = there is none. */
  const find = (f: Folk, m: Mind, x: number, z: number, near: number) => {
    m.way.length = 0; m.i = 0; m.tx = x; m.tz = z; m.map = map; m.chk = 0; m.ox = f.x; m.oz = f.z; m.cut = false
    const d = Math.hypot(x - f.x, z - f.z), k = Math.max(0, d - near) / (d || 1)
    if (clear(f.x, f.z, f.x + (x - f.x) * k, f.z + (z - f.z) * k)) return true
    // what lies in the cell of a tree is reached from the cells beside it
    const reach = Math.max(near, CELL * (block[cellOf(x, z)] > 1 ? 1.45 : 0.75)), start = cellOf(f.x, f.z), wx = (c: number) => w.grid.wx(c % N), wz = (c: number) => w.grid.wz(c / N | 0)
    const guess = (c: number) => Math.round(Math.max(0, Math.hypot(wx(c) - x, wz(c) - z) - reach) / CELL * STRAIGHT)
    round++; edge.clear()
    seen[start] = round; cost[start] = 0; from[start] = -1; edge.push(guess(start), start)
    let end = -1
    for (let n = 0; n < TRY && edge.size; n++) {
      const c = edge.pop()
      if (Math.hypot(wx(c) - x, wz(c) - z) <= reach) { end = c; break }
      const cx = c % N, cz = c / N | 0
      for (let q = 0; q < 8; q++) {
        const t = toll(cx, cz, q, LADDER)
        if (t < 0) continue
        const o = (cz + DZ[q]) * N + cx + DX[q], g = cost[c] + t
        if (seen[o] === round && cost[o] <= g) continue
        seen[o] = round; cost[o] = g; from[o] = c; edge.push(g + guess(o), o)
      }
    }
    if (end < 0) {
      if (far[start] >= 0) return false
      let bd = Infinity
      for (let c = 0; c < C; c++) if (far[c] >= 0 && block[c] < 2) { const q = (wx(c) - f.x) ** 2 + (wz(c) - f.z) ** 2; if (q < bd) { bd = q; end = c } }
      if (end < 0) return false
      m.way.push(wx(end), wz(end)); m.cut = true
      return true
    }
    cells.length = 0
    for (let c = end; c >= 0; c = from[c]) cells.push(c)
    // only the corners: from each one straight on to the farthest that can be seen
    let ax = f.x, az = f.z, i = cells.length - 1
    while (i > 0) {
      let j = i - 1
      while (j > 0 && i - j < 24 && clear(ax, az, wx(cells[j - 1]), wz(cells[j - 1]))) j--
      ax = wx(cells[j]); az = wz(cells[j]); m.way.push(ax, az); i = j
    }
    return true
  }

  const turnTo = (f: Folk, dx: number, dz: number, dt: number) => { f.face = wrapAngle(f.face + clamp(wrapAngle(Math.atan2(dx, dz) - f.face), -9 * dt, 9 * dt)) }
  const onWall = (x: number, z: number) => { const id = w.grid.at[cellOf(x, z)]; return id >= 0 && town.get(id)?.kind === 'luy' }
  /** One step toward a place. 1 = there, 0 = on the way, -1 = no way leads there. */
  const go = (f: Folk, m: Mind, x: number, z: number, near: number, dt: number) => {
    if ((x - f.x) ** 2 + (z - f.z) ** 2 <= near * near) { m.tx = NaN; m.tries = 0; m.lost = false; return 1 }
    const other = m.tx !== x || m.tz !== z
    if (budget > 0 && (other || m.map !== map)) {
      budget--
      if (other) { m.tries = 0; m.ghost = 0 }
      m.lost = !find(f, m, x, z, near)
    } else if (other) return 0
    if (m.lost) return -1
    let px = x, pz = z
    while (m.i < m.way.length) {
      px = m.way[m.i]; pz = m.way[m.i + 1]
      if ((px - f.x) ** 2 + (pz - f.z) ** 2 > 0.36) break
      m.i += 2; px = x; pz = z
      if (m.cut) { m.map = -1; return 0 }
    }
    const dx = px - f.x, dz = pz - f.z, d = Math.hypot(dx, dz) || 1, ax = f.x, az = f.z
    const climbs = onWall(f.x, f.z) || onWall(f.x + dx / d * 0.9, f.z + dz / d * 0.9)
    const l = Math.min(speed * dt * (climbs ? 0.55 : 1), d)
    if (climbs || m.cut || m.ghost > 0) { f.x += dx / d * l; f.z += dz / d * l; m.ghost -= dt }
    else w.grid.walk(f, dx / d * l, dz / d * l, GIRTH)
    turnTo(f, dx, dz, dt)
    f.speed = damp(f.speed, Math.hypot(f.x - ax, f.z - az) / dt, 12, dt)
    // Somebody who does not get on looks for the way again, and in the end squeezes through.
    if ((m.chk += dt) > 0.8) {
      const got = Math.hypot(f.x - m.ox, f.z - m.oz)
      m.chk = 0; m.ox = f.x; m.oz = f.z
      if (got > speed * 0.16) m.tries = 0
      else if (++m.tries >= 2) { m.ghost = 0.9; m.tries = 0 } else m.map = -1
    }
    return 0
  }

  // ---- what is to be done

  const mind = (f: Folk): Mind => {
    let m = minds.get(f.id)
    if (!m) minds.set(f.id, m = { way: [], i: 0, tx: NaN, tz: NaN, map: -1, lost: false, cut: false, ox: f.x, oz: f.z, chk: 0, tries: 0, ghost: 0, look: (f.id % 7) * 0.05, fear: false, calm: 0, blow: 0, bodies: [], busy: 0 })
    return m
  }
  const rest = (f: Folk, m: Mind) => { f.state = 'ranh'; f.target = -1; f.t = 0; m.busy = 0 }
  const start = (f: Folk, m: Mind, job: Folk['job'], target: number) => { f.job = job; f.target = target; f.state = 'di'; f.t = 0; m.busy = 0 }
  const taken = (job: Folk['job'], id: number) => { let n = 0; for (const o of s.folk) if (o.target === id && o.job === job) n++; return n }
  const avoided = (key: number) => { const t = shun.get(key); return t !== undefined && t > s.time }
  /** things of the wild, bodies and buildings number themselves; in `shun` they are kept apart */
  const BUILT = 1e6
  const give = (f: Folk, m: Mind) => { shun.set(f.job === 'xac' ? -f.target - 1 : f.job === 'gom' ? f.target : BUILT + f.target, s.time + 25); if (shun.size > 300) shun.clear(); rest(f, m) }

  /** what the village will need next: the coming level of the fire, and something of everything beside */
  const plan = () => {
    const h = heart(s), up = WORK.loi.cost[h] ?? WORK.loi.cost[4], base = WANT[clamp(h, 1, 5) - 1], tool = s.self.tool
    for (const r of RES) wanted[r] = (r === 'dong' || r === 'tre') && !tool ? 0 : r === 'sat' && tool < 2 ? 0 : (base[r] ?? 0) + (up[r] ?? 0) * 0.7
  }
  /** how well off we are in each, with what is on its way: 0 = nothing at all, 1 = as much as is wanted */
  const tally = () => {
    for (const r of RES) coming[r] = s.stock[r]
    for (const o of s.folk) {
      if (o.carry && o.carry !== 'xac') coming[o.carry] += o.load
      if (o.job === 'gom' && o.target >= 0) { const n = s.wilds.length ? wild(o.target) : null; if (n) coming[NODE[n.kind].res] += 5 }
      if (o.job === 'ruong' && o.target >= 0) coming.lua += 5
    }
  }
  let wildsOf: Wild[] | null = null
  const wildAt = new Map<number, Wild>()
  const wild = (id: number) => {
    if (wildsOf !== s.wilds || wildAt.size !== s.wilds.length) { wildsOf = s.wilds; wildAt.clear(); for (const n of s.wilds) wildAt.set(n.id, n) }
    return wildAt.get(id) ?? null
  }
  const busy = new Set<number>()
  const chooseWild = (f: Folk) => {
    tally(); busy.clear()
    for (const o of s.folk) if (o.job === 'gom' && o.target >= 0) busy.add(o.target)
    let best: Wild | null = null, bs = Infinity
    for (const n of s.wilds) {
      const i = NODE[n.kind]
      if (n.left <= 0 || i.need > s.self.tool || busy.has(n.id) || coming[i.res] >= s.room || avoided(n.id)) continue
      const has = Math.min(3, coming[i.res] / Math.max(1, wanted[i.res]))
      let v = has * 50 + Math.hypot(n.x - f.x, n.z - f.z) * 0.3 - Math.min(n.left, LOAD) * 1.5
      if (v + Math.hypot(n.x, n.z) * 0.8 >= bs) continue
      const d = walkTo(n.x, n.z)
      if (d > FAR) continue
      v += d * 0.8
      if (v < bs) { bs = v; best = n }
    }
    // a field in the care of somebody ripens faster
    if (coming.lua < s.room) for (const b of s.works) {
      if (b.kind !== 'ruong' || b.ruined || b.t > 0.9 || taken('ruong', b.id) || avoided(BUILT + b.id)) continue
      const v = Math.min(3, coming.lua / wanted.lua) * 50 + walkTo(b.x, b.z) * 0.8 + 6
      if (v < bs) { start(f, mind(f), 'ruong', b.id); return true }
    }
    if (best) start(f, mind(f), 'gom', best.id)
    return !!best
  }
  /** more of the same close by, before going home with half a load */
  const chooseMore = (f: Folk, res: Res) => {
    let best: Wild | null = null, bd = 13 * 13
    for (const n of s.wilds) {
      if (n.left <= 0 || NODE[n.kind].res !== res || NODE[n.kind].need > s.self.tool) continue
      const d = (n.x - f.x) ** 2 + (n.z - f.z) ** 2
      if (d < bd && !avoided(n.id) && !taken('gom', n.id) && walkTo(n.x, n.z) < FAR) { bd = d; best = n }
    }
    return best
  }
  /** a body nobody has set out for, near him and not too near to the enemy */
  const chooseBody = (f: Folk, m: Mind, r: number) => {
    const war = atWar(s)
    let best: Body | null = null, bs = Infinity
    // the shortest errand first, there and on to the pyre: the afternoon is short
    const p = nearest(f, 'thieu')
    for (const b of s.bodies) {
      if (b.by) continue
      let d = Math.hypot(b.x - f.x, b.z - f.z)
      if (d > r) continue
      d += Math.hypot(b.x - p.x, b.z - p.z) * 0.7
      if (d >= bs || (war && Math.hypot(b.x, b.z) > FAR_BODY) || taken('xac', b.id) || avoided(-b.id - 1)) continue
      if (walkTo(b.x, b.z) > FAR * 1.3 || (war && w.army.nearest(b.x, b.z, FEAR + 4) >= 0)) continue
      bs = d; best = b
    }
    if (best) start(f, m, 'xac', best.id)
    return !!best
  }
  const chooseMend = (f: Folk, m: Mind, below: number) => {
    if (s.stock.da <= KEEP) return false
    let best: Work | null = null, bs = Infinity
    for (const b of s.works) {
      const k = b.hp / b.maxHp, d = Math.hypot(b.x, b.z)
      if (b.ruined || k >= below || d > FAR_MEND || avoided(BUILT + b.id)) continue
      const v = k * 60 + Math.hypot(b.x - f.x, b.z - f.z)
      if (v >= bs || taken('sua', b.id) > (WORK[b.kind].line ? 0 : 1) || w.army.nearest(b.x, b.z, FEAR) >= 0) continue
      bs = v; best = b
    }
    if (best) start(f, m, 'sua', best.id)
    return !!best
  }
  const late = () => atWar(s) && (!s.toCome || (!s.life && s.t > s.length * 0.5))
  /** the next thing to do; false = nothing */
  const choose = (f: Folk, m: Mind) => {
    if (gathering(s)) return chooseBody(f, m, Infinity) || chooseWild(f)
    if (atWar(s)) return (late() && chooseBody(f, m, FAR_BODY * 1.5)) || chooseMend(f, m, 0.97)
    if (haunted(s)) return chooseMend(f, m, 0.97)
    if (!quiet(s) && s.phase !== 'rangDong') return false
    // By day one in three mends what is badly hurt, one in three brings in whoever still lies there from yesterday, the others fetch.
    let n = 0, k = 0
    for (const o of s.folk) if (o.target >= 0 || o.carry === 'xac') { if (o.job === 'sua') n++; else if (o.job === 'xac') k++ }
    return (n * 3 < s.folk.length && s.stock.da > KEEP * 2 && chooseMend(f, m, 0.85)) || (s.bodies.length > 0 && k * 3 < s.folk.length && chooseBody(f, m, FAR_BODY)) || chooseWild(f)
  }

  /** how near one comes to the middle of the fire */
  const hearth = () => (heart(s) > 1 ? WORK.loi.w * CELL / 2 + 2.4 : 3.9)
  /** the nearest of a kind that stands, else the fire */
  const place = { x: 0, z: 0, near: 0 }
  const nearest = (f: Folk, kind: 'kho' | 'thieu') => {
    let bd = kind === 'kho' ? Math.hypot(f.x, f.z) : Infinity
    place.x = place.z = 0; place.near = hearth()
    for (const b of s.works) {
      if (b.kind !== kind || b.ruined) continue
      const d = Math.hypot(b.x - f.x, b.z - f.z)
      if (d < bd) { bd = d; place.x = b.x; place.z = b.z; place.near = 4.7 }
    }
    return place
  }
  const letFall = (f: Folk, m: Mind) => {
    for (const b of m.bodies) if (b.by === 2) w.dead.drop(b, f.x, f.z)
    m.bodies.length = 0
    if (f.carry === 'xac') { f.carry = null; f.load = 0 }
  }

  const stepOne = (f: Folk, dt: number) => {
    const m = mind(f), was = f.state, ax = f.x, az = f.z
    f.t += dt; m.busy += dt
    if (f.carry === 'xac') {
      // the night may have taken them off his shoulder, or he comes out of a saved game
      if (!m.bodies.length || m.bodies[0].by !== 2) { m.bodies.length = 0; f.carry = null; f.load = 0; rest(f, m) }
    }
    if ((m.look -= dt) <= 0) {
      m.look += 0.35
      m.fear = w.army.nearest(f.x, f.z, FEAR) >= 0
      // nobody comes out while they stand before his own door
      if (!m.fear && f.state === 'tron') { const h = homes[s.folk.indexOf(f)]; m.fear = w.army.nearest(f.x, f.z, FEAR + 3) >= 0 || (!!h && w.army.nearest(h.x, h.z, FEAR + 3) >= 0) }
      m.calm = m.fear ? 0 : m.calm + 0.35
      if (m.fear && f.state !== 'tron') { letFall(f, m); f.target = -1; f.state = 'tron'; f.t = 0 }
      // the drum has gone: whoever is out for goods comes in
      else if (danger(s) && (f.job === 'gom' || f.job === 'ruong') && (f.state === 'di' || f.state === 'lam')) { if (f.load) { f.state = 've'; f.target = -1; f.t = 0 } else rest(f, m) }
      // bodies come first in the afternoon
      else if (gathering(s) && s.bodies.length && f.job !== 'xac' && (f.state === 'di' || f.state === 'lam')) { if (f.load) { f.state = 've'; f.target = -1; f.t = 0 } else chooseBody(f, m, Infinity) }
    }
    // nobody spends his life on one errand
    if (m.busy > 100 && f.state !== 'tron') { letFall(f, m); if (f.target >= 0) give(f, m); else rest(f, m) }

    if (f.state === 'tron') hide(f, m, dt)
    else if (f.state === 'ranh') idle(f, m, dt)
    else if (f.state === 've') home(f, m, dt)
    else if (f.job === 'gom') fetch(f, m, dt)
    else if (f.job === 'xac') bear(f, m, dt)
    else if (f.job === 'sua') mend(f, m, dt)
    else tend(f, m, dt)

    if (f.x === ax && f.z === az) f.speed = damp(f.speed, 0, 12, dt)
    if (f.state !== was && f.state === 'lam') m.blow = 0
    f.y = damp(f.y, w.land.y(f.x, f.z) + (onWall(f.x, f.z) ? WORK.luy.h : 0), 14, dt)
    for (const b of m.bodies) { b.x = f.x; b.z = f.z; b.y = f.y }
  }

  const hide = (f: Folk, m: Mind, dt: number) => {
    // each at his own place round the fire, unless a house stands there
    const a = f.id * 2.4, r = WORK.loi.w * CELL / 2 + 1.6, x = Math.sin(a) * r * 1.15, z = Math.cos(a) * r * 1.15
    const there = block[cellOf(x, z)] < 2 ? go(f, m, x, z, 0.8, dt) : go(f, m, 0, 0, r + 1, dt)
    if (!there) f.t = 0
    else if (f.carry && f.carry !== 'xac') hand(f)
    if (m.calm > CALM) { if (f.carry) { f.state = 've'; f.t = 0; m.busy = 0 } else rest(f, m) }
  }
  const idle = (f: Folk, m: Mind, dt: number) => {
    // who has lost his hut takes up nothing new
    const h = homes[s.folk.indexOf(f)]
    if (!h) return
    if (f.t >= 0.4) {
      if (choose(f, m)) return
      f.t = -1.2 - (f.id % 5) * 0.1
    }
    go(f, m, h.x, h.z, 1.4, dt)
  }
  const hand = (f: Folk) => {
    if (f.carry && f.carry !== 'xac') { town.gain(f.carry, f.load); w.say({ t: 'gop', res: f.carry, n: f.load }) }
    f.carry = null; f.load = 0
  }
  const home = (f: Folk, m: Mind, dt: number) => {
    if (!f.carry) return rest(f, m)
    const dead = f.carry === 'xac', p = nearest(f, dead ? 'thieu' : 'kho'), r = go(f, m, p.x, p.z, p.near, dt)
    if (!r) return
    if (r < 0) {
      // Shut in or out by what was built meanwhile: straight on, through whatever it is.
      m.lost = false; m.way.length = 0; m.ghost = 3
      return
    }
    if (dead) {
      const ids = m.bodies.map(b => b.id)
      m.bodies.length = 0; f.carry = null; f.load = 0
      w.dead.burn(ids, p.x, p.z)
    } else hand(f)
    rest(f, m); f.t = 0.2
  }
  const fetch = (f: Folk, m: Mind, dt: number) => {
    const n = wild(f.target), i = n && NODE[n.kind]
    if (!n || !i || n.left <= 0) { more(f, m, f.carry as Res | null); return }
    if (f.state === 'di') {
      const r = go(f, m, n.x, n.z, i.solid + (m.tries ? 2 : 1.2), dt)
      if (r > 0) { f.state = 'lam'; f.t = 0 } else if (r < 0) give(f, m)
      return
    }
    turnTo(f, n.x - f.x, n.z - f.z, dt)
    if ((m.blow += dt) < PACE) return
    m.blow -= PACE
    const got = town.chop(n.id, Math.min(1, (LOAD - f.load) / (i.per * TOOL_K[s.self.tool])), false)
    if (got) { f.carry = i.res; f.load += got }
    if (f.load >= 6 + (f.id * 7) % 5 || (!got && f.load >= 6)) { f.state = 've'; f.target = -1; f.t = 0; m.busy = 0 }
    else if (n.left <= 0) more(f, m, i.res)
  }
  const more = (f: Folk, m: Mind, res: Res | null) => {
    f.target = -1
    const n = res && f.load < 6 ? chooseMore(f, res) : null
    if (n) start(f, m, 'gom', n.id)
    else if (f.load) { f.state = 've'; f.t = 0; m.busy = 0 } else { rest(f, m); f.t = 0.3 }
  }
  const bear = (f: Folk, m: Mind, dt: number) => {
    let b: Body | null = null
    for (const q of s.bodies) if (q.id === f.target) { b = q; break }
    if (!b || b.by) {
      // somebody was quicker, or it got up
      if (!chooseBody(f, m, m.bodies.length ? 9 : Infinity)) { if (m.bodies.length) { f.state = 've'; f.target = -1; f.t = 0 } else rest(f, m) }
      return
    }
    if (f.state === 'di') {
      // one that fell among bamboo or against a wall is drawn out from there
      const r = go(f, m, b.x, b.z, m.tries ? 2.2 : 1.3, dt)
      if (r > 0) { f.state = 'lam'; f.t = 0 } else if (r < 0) { if (m.bodies.length) { f.state = 've'; f.target = -1; f.t = 0 } else give(f, m) }
      return
    }
    turnTo(f, b.x - f.x, b.z - f.z, dt)
    if (f.t < 0.5) return
    w.dead.take(b, 2)
    m.bodies.push(b); f.carry = 'xac'; f.load = m.bodies.length; f.target = -1; m.busy = 0
    if (f.load >= BODIES || !chooseBody(f, m, 7)) { f.state = 've'; f.t = 0 }
  }
  const mend = (f: Folk, m: Mind, dt: number) => {
    const b = town.get(f.target)
    if (!b || b.ruined || b.hp >= b.maxHp || s.stock.da <= 0) { rest(f, m); f.t = 0.3; return }
    if (f.state === 'di') {
      const r = go(f, m, b.x, b.z, b.kind === 'loi' ? hearth() : Math.max(WORK[b.kind].w, WORK[b.kind].d) * CELL / 2 + 1.6, dt)
      if (r > 0) { f.state = 'lam'; f.t = 0 } else if (r < 0) give(f, m)
      return
    }
    turnTo(f, b.x - f.x, b.z - f.z, dt)
    if ((m.blow += dt) < PACE) return
    m.blow -= PACE
    const hp = Math.min(b.maxHp - b.hp, Math.max(12, b.maxHp * 0.05))
    b.hp += hp; stone += hp / PER_STONE
    if (stone >= 1) { const n = Math.min(s.stock.da, Math.floor(stone)); s.stock.da -= n; stone -= n }
    // many hammers, one sound
    if (hammer <= 0) { hammer = 0.3; w.say({ t: 'sua', x: b.x, y: w.land.y(b.x, b.z), z: b.z }) }
  }
  const tend = (f: Folk, m: Mind, dt: number) => {
    const b = town.get(f.target)
    if (!b || b.ruined || b.t >= 1) { rest(f, m); f.t = 0.3; return }
    if (f.state === 'di') {
      const r = go(f, m, b.x + (f.id % 3 - 1) * 1.6, b.z + (f.id % 2) * 1.6, 0.8, dt)
      if (r > 0) { f.state = 'lam'; f.t = 0 } else if (r < 0) give(f, m)
      return
    }
    b.t = Math.min(1, b.t + dt * 1.5 / RIPE)
    if (f.t > 20) { rest(f, m); f.t = 0.3 }
  }

  /** a place to stand at or near a point */
  const ground = (x: number, z: number) => {
    const free = (px: number, pz: number) => { const c = cellOf(px, pz); return w.grid.at[c] < 0 && !shut[c] && block[c] !== 3 }
    for (let r = 0; r < 14; r += 1.5) for (let a = 0; a < 6.2; a += r ? 1.6 / r : 7) { const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (free(px, pz)) return { x: px, z: pz } }
    return { x, z }
  }
  /** two for each level of each hut, one alone at the fire */
  const house = () => {
    homes.length = 0
    if (heart(s)) homes.push(ground(2.5, WORK.loi.d * CELL / 2 + 2.2))
    for (const b of s.works) {
      if (b.kind !== 'lan' || b.ruined) continue
      // the door looks toward +z before turning; clockwise seen from above
      const a = -b.turn * Math.PI / 2, dx = Math.sin(a), dz = Math.cos(a), r = WORK.lan.d * CELL / 2 + 1.3
      for (let i = 0; i < b.level * 2; i++) { const q = (i - b.level + 0.5) * 1.3; homes.push(ground(b.x + dx * r + dz * q, b.z + dz * r - dx * q)) }
    }
  }
  const settle = () => {
    while (s.folk.length < homes.length) {
      const h = homes[s.folk.length]
      for (const o of s.folk) if (o.id > lastId) lastId = o.id
      s.folk.push({ id: ++lastId, x: h.x, y: w.land.y(h.x, h.z), z: h.z, face: 0, speed: 0, state: 'ranh', job: 'gom', carry: null, load: 0, target: -1, t: 0 })
    }
    // their hut is gone: they leave as soon as their hands are empty
    for (let i = s.folk.length - 1; i >= 0 && s.folk.length > homes.length; i--) {
      const f = s.folk[i]
      if (f.carry || (f.state !== 'ranh' && f.state !== 'tron')) continue
      minds.delete(f.id); s.folk.splice(i, 1)
    }
  }

  return {
    /** something was built, raised or fell; also called once a second */
    changed() {
      let n = 0
      for (const b of s.works) n = (n * 31 + b.id * 7 + b.level + (b.ruined ? 3 : 0)) | 0
      if (n !== sum) { sum = n; map++; dirty = true; wait = Math.min(wait, 2); house() }
      settle(); plan()
    },
    /** a tree is down or has grown again */
    cleared() { dirty = true },
    step(dt: number) {
      budget = WAYS; hammer -= dt
      if (!s.folk.length) return
      speed = SPEED * w.best('dan', 1)
      measure()
      for (let i = 0; i < s.folk.length; i++) stepOne(s.folk[i], dt)
    },
  }
}
