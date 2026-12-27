/**
 * The chieftain: walks, works with his own hands, carries the fallen, fights, falls and gets up, learns. What E would do is
 * decided here too, and so are the numbers of the whole village (`stat`), because they come from what he has learnt.
 */
import { danger } from '../core/life.ts'
import { BOAT_COST, CHOP, FOE, HORSE_COST, NEXT_XP, NODE, RES_NAME, RIDE, SELF, TOOL_NAME, WEAPON, WORK, heart } from '../core/data.ts'
import { HERO } from '../core/heroes.ts'
import { SELF_SKILLS, SELF_TREE } from '../core/self.ts'
import { CELL, FOES, HALF, N, RES, SIZE, WATER } from '../core/types.ts'
import type { Body, Cost, Effect, HeroId, Me, Near, NodeKind, Self, ShotKind, Skill, Stat, Tier, Wild, Work, World } from '../core/types.ts'
import { TAU, clamp, damp, wrapAngle } from '../../core/math.ts'
import { crafts } from './band.ts'
import { PACE } from './fire.ts'
import { floats, openWater, shore, water, type Place } from './boat.ts'
import { postNear } from './roads.ts'

const R = 0.5
/** how fast he turns, on foot and with the iron horse under him, radians a second */
const TURN = 14, REIN = 7
/** the farthest a skill can be laid down, unless its own length is more */
const CAST = 18
/** the charge of the iron horse: seconds, speed, seconds between, damage; and how far apart the blows of it fall */
const HORSE = { time: 0.75, speed: 23, cd: 4.5, dmg: 42, half: 1.7, every: 1.7 }
/** seconds between two blows at things that only need picking up, before the first blow, and between two bodies lifted */
const PLUCK = 0.3, WINDUP = 0.16, LIFT = 0.18
/** seconds without a wound before he mends */
const CALM = 4
/** each level by itself, without any talent */
const PER_LEVEL = { mau: 6, satThuong: 0.03 }
/** how fast his own horse and the boat turn; nobody mounts with a foe this near, and a blow brings him out of the saddle only when one is as near as that */
const BRIDLE = 8, HELM = 2.7, SHY = 7, FRAY = 20
/** a foe this near on a touch screen makes him leave his work */
const ALARM = 5
/** heights of the hand, for blades and for shots */
const HAND = 1.15

/** half the side of the ground the sacred fire takes */
const HEARTH = (WORK.loi.w * CELL) / 2

const loose = (k: NodeKind) => NODE[k].need === 0
/** the first letter small, for the middle of a sentence */
const low = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
const listed = (c: Cost) => RES.filter(r => c[r]).map(r => `${Math.ceil(c[r]!)} ${low(RES_NAME[r])}`).join(', ')
/** from a point to the edge of a building, 0 inside */
const away = (b: Work, x: number, z: number) => {
  const i = WORK[b.kind], q = b.turn & 1, hx = ((q ? i.d : i.w) * CELL) / 2, hz = ((q ? i.w : i.d) * CELL) / 2
  return Math.hypot(Math.max(0, Math.abs(x - b.x) - hx), Math.max(0, Math.abs(z - b.z) - hz))
}

export function makeMe(w: World): Me {
  const s = w.s, me: Self = s.self

  // ---------------------------------------------------------------- numbers

  // stat() is asked thousands of times a second, so the sums stand ready and are made again only when something was learnt or a general changed his work
  const add: Partial<Record<Stat, number>> = {}, mul: Partial<Record<Stat, number>> = {}
  let stale = true, mark = 0, opened: Skill[] = []

  const effect = (e: Effect) => {
    if (e.add) add[e.stat] = (add[e.stat] ?? 0) + e.add
    if (e.mul) mul[e.stat] = (mul[e.stat] ?? 0) + e.mul
  }
  const refresh = () => {
    stale = false // first, should somebody ask for a number meanwhile
    for (const k in add) add[k as Stat] = 0
    for (const k in mul) mul[k as Stat] = 0
    const lv = me.level - 1
    effect({ stat: 'mau', add: lv * PER_LEVEL.mau })
    effect({ stat: 'satThuong', mul: lv * PER_LEVEL.satThuong })
    opened = []
    for (const t of SELF_TREE) {
      if (!me.learnt.includes(t.id)) continue
      if (t.effects) for (const e of t.effects) effect(e)
      if (!t.skill) continue
      const id = t.skill.id
      let k = opened.find(o => o.id === id)
      if (!k) {
        const base = SELF_SKILLS.find(o => o.id === id)
        if (!base) continue
        opened.push((k = { ...base }))
      }
      const plus = t.skill.plus
      if (plus) for (const p in plus) k[p as 'cd'] += plus[p as 'cd'] ?? 0
    }
    for (const e of crafts(w)) effect(e)
    // a gain of the recharge may be written as less waiting or as more speed: both make it shorter, as with the generals
    const h = stat('hoiChieu', 1)
    for (const k of opened) k.cd = Math.max(2, h >= 1 ? k.cd / h : k.cd * Math.max(0.3, h))
    // more health is felt at once, not only after a rest
    const max = Math.round(stat('mau', SELF.hp))
    if (max !== me.maxHp) { if (max > me.maxHp && me.down <= 0) me.hp += max - me.maxHp; me.maxHp = max; me.hp = Math.min(me.hp, max) }
  }
  const stat = (k: Stat, base: number) => {
    if (stale) refresh()
    return (base + (add[k] ?? 0)) * Math.max(0, 1 + (mul[k] ?? 0))
  }
  /** who works in the village, as one number */
  const look = () => {
    let n = me.learnt.length + me.level * 64
    for (const m of s.mates) n = (n * 31 + (m.state === 'theo' && m.order === 'lam' ? 1 + m.level * 40 + m.learnt.length : 0)) | 0
    return n
  }

  // ---------------------------------------------------------------- what lies about

  // the wild things never move, so they are sorted into squares once
  const SQ = 8, SQS = SIZE / SQ
  let squares: Wild[][] = [], byId = new Map<number, Wild>(), known: Wild[] | null = null, count = -1
  const sq = (v: number) => clamp(Math.floor((v + HALF) / SQ), 0, SQS - 1)
  const order = () => {
    if (known === s.wilds && count === s.wilds.length) return
    known = s.wilds; count = known.length
    squares = Array.from({ length: SQS * SQS }, () => [])
    byId = new Map()
    for (const n of known) { squares[sq(n.z) * SQS + sq(n.x)].push(n); byId.set(n.id, n) }
  }
  const apart = (n: Wild) => Math.hypot(n.x - me.x, n.z - me.z) - NODE[n.kind].solid * 0.5
  /** can it be worked: yes; no, there is no room for more of it; no, the tool is too soft */
  const YES = 0, FULL = 1, HARD = 2
  const work = (n: Wild) => (NODE[n.kind].need > me.tool ? HARD : s.stock[NODE[n.kind].res] >= s.room ? FULL : YES)
  /** the handiest wild thing of that sort: near, and rather before him than behind. What he is at stays the one */
  const wild = (sort: number, kind?: NodeKind): Wild | null => {
    order()
    const at = sort === YES && me.work >= 0 ? byId.get(me.work) : undefined
    if (at && at.left > 0 && apart(at) <= SELF.reach && work(at) === YES) return at
    let best: Wild | null = null, bk = Infinity
    const r = SELF.reach + 1, x1 = sq(me.x + r), z1 = sq(me.z + r), fx = Math.sin(me.face), fz = Math.cos(me.face)
    for (let j = sq(me.z - r); j <= z1; j++) for (let i = sq(me.x - r); i <= x1; i++) for (const n of squares[j * SQS + i]) {
      if (n.left <= 0 || (kind && n.kind !== kind) || work(n) !== sort) continue
      const d = apart(n)
      if (d > SELF.reach) continue
      const k = d - 0.5 * ((n.x - me.x) * fx + (n.z - me.z) * fz) / (Math.hypot(n.x - me.x, n.z - me.z) || 1)
      if (k < bk) { bk = k; best = n }
    }
    return best
  }

  /** the nearest building within reach that will do */
  const house = (ok: (b: Work) => boolean): Work | null => {
    let best: Work | null = null, bd: number = SELF.reach
    for (const b of s.works) {
      if (Math.abs(b.x - me.x) > 9 || Math.abs(b.z - me.z) > 9) continue
      const d = away(b, me.x, me.z)
      if (d <= bd && ok(b)) { bd = d; best = b }
    }
    return best
  }
  const takes = (b: Work) => !b.ruined && (b.kind === 'thieu' || b.kind === 'loi')
  // a building he could not pay to mend is left out for a while, or it would stand between him and everything else
  let poor = -1, poorT = 0
  const broken = (b: Work) => (b.ruined || b.hp < b.maxHp * 0.985) && b.id !== poor
  const plain = (b: Work) => !b.ruined && !WORK[b.kind].line
  const wall = (b: Work) => !b.ruined && !!WORK[b.kind].line

  const waits = (h: HeroId) => { const m = w.band.mate(h); return m.state === 'xa' || m.state === 'gap' }
  /** a general to talk to. Those of our own only when nothing else is at hand: a follower is always near */
  const general = (own: boolean): HeroId | null => {
    let best: HeroId | null = null, bd: number = SELF.reach
    for (const m of s.mates) {
      if (own ? m.state !== 'theo' || (m.order === 'theo' && me.speed > 0.1) : !waits(m.id)) continue
      const d = Math.hypot(m.x - me.x, m.z - me.z)
      if (d <= bd) { bd = d; best = m.id }
    }
    return best
  }

  // ---------------------------------------------------------------- E

  let last: Near | null = null
  /** the same object as long as it says the same, so that nothing is made each frame and the page can compare */
  const tell = (kind: Near['kind'], say: string, x: number, z: number, id: number, no = false, hero?: HeroId): Near => {
    if (!last || last.kind !== kind || last.id !== id || last.say !== say || !!last.no !== no || last.hero !== hero) {
      last = { kind, say, x, y: 0, z, id }
      if (no) last.no = true
      if (hero) last.hero = hero
    }
    last.x = x; last.z = z; last.y = Math.max(w.land.y(x, z), WATER)
    return last
  }
  const room = () => Math.max(1, Math.floor(stat('vac', SELF.carry)))

  const near = (): Near | null => {
    if (me.down > 0 || s.phase === 'thua') return null
    if (me.mount === 'thuyen') return bank ? tell('thuyen', 'Lên bờ', bank.x, bank.z, -1) : null
    const who = general(false)
    if (who) { const m = w.band.mate(who); return tell('tuong', m.state === 'xa' ? `Gặp ${HERO[who].name}` : `Trò chuyện với ${HERO[who].name}`, m.x, m.z, -1, false, who) }

    // the first fire goes before everything as soon as there is enough for it
    const cold = heart(s) === 0 && !s.works.some(b => b.kind === 'loi') && Math.max(Math.abs(me.x), Math.abs(me.z)) <= HEARTH + SELF.reach
    const lack = cold ? w.town.lack(w.town.price('loi', 1)) : null
    if (cold && !lack) return tell('nhom', 'Nhóm lửa', 0, 0, -1)

    const n = me.load.length, most = room()
    const b = w.dead.near(me.x, me.z, SELF.reach)
    if (b && n < most) return tell('xac', n ? `Vác thêm xác (${n}/${most})` : 'Vác xác giặc', b.x, b.z, b.id)
    if (n) { const p = house(takes); if (p) return tell('thieu', n > 1 ? `Đưa ${n} xác vào lửa` : 'Đưa xác vào lửa', p.x, p.z, p.id) }

    const hurt = house(broken)
    if (hurt) return tell('sua', hurt.kind === 'loi' ? 'Nhen lại lửa thiêng' : `${hurt.ruined ? 'Dựng lại' : 'Sửa'} ${low(WORK[hurt.kind].name)}`, hurt.x, hurt.z, hurt.id)

    const c = wild(YES)
    if (c) return tell('gom', NODE[c.kind].verb, c.x, c.z, c.id)
    if (bank && s.marks.thuyen) return tell('thuyen', 'Xuống thuyền', bank.x, bank.z, -1)
    if (!s.marks.tuanMa && !w.land.shut && heart(s) > 0) { const q = postNear(me.x, me.z); if (q) { const need = w.town.lack(HORSE_COST); return tell('ngua', need ? `Mua ngựa: thiếu ${listed(need)}` : `Mua ngựa: ${listed(HORSE_COST)}`, q.x, q.z, -1, !!need) } }
    const h = house(plain)
    if (h) return tell('nha', `Xem ${low(WORK[h.kind].name)}`, h.x, h.z, h.id)

    // what cannot be done yet comes after all that can
    if (cold) return tell('nhom', `Nhóm lửa: thiếu ${listed(lack!)}`, 0, 0, -1, true)
    const much = wild(FULL)
    if (much) return tell('gom', `${RES_NAME[NODE[much.kind].res]} đã đầy kho`, much.x, much.z, much.id, true)
    const hard = wild(HARD)
    if (hard) return tell('gom', `Cần ${low(TOOL_NAME[NODE[hard.kind].need])}`, hard.x, hard.z, hard.id, true)
    const l = house(wall)
    if (l) return tell('nha', `Xem ${low(WORK[l.kind].name)}`, l.x, l.z, l.id)
    if (b) return tell('xac', 'Vai đã nặng, đem xác về lửa', b.x, b.z, b.id, true)
    if (danger(s)) return null
    if (bank && heart(s) > 1) { const need = w.town.lack(BOAT_COST); return tell('dongThuyen', need ? `Đóng thuyền: thiếu ${listed(need)}` : `Đóng thuyền: ${listed(BOAT_COST)}`, bank.x, bank.z, -1, !!need) }
    const own = general(true)
    if (own) { const m = w.band.mate(own); return tell('tuong', `Trò chuyện với ${HERO[own].name}`, m.x, m.z, -1, false, own) }
    return null
  }

  let chopT = 0, lifting = false, liftT = 0
  const stop = () => { me.work = -1; lifting = false }

  const use = () => {
    const n = near()
    if (!n || me.dash > 0) return false
    if (n.no) {
      if (n.kind === 'gom') {
        const q = byId.get(n.id)!, soft = work(q) === HARD
        if (soft) { q.hitT = 0; w.say({ t: 'cung', need: NODE[q.kind].need, x: n.x, y: n.y, z: n.z }) }
        w.say({ t: 'khong', why: soft ? 'cung' : 'day' })
      } else w.say({ t: 'khong', why: n.kind === 'nhom' || n.kind === 'ngua' || n.kind === 'dongThuyen' ? 'thieu' : 'day' })
      return false
    }
    // nobody works from the saddle
    if (me.mount === 'ngua' && n.kind !== 'tuong' && n.kind !== 'nha' && n.kind !== 'thuyen') down()
    switch (n.kind) {
      case 'gom':
        // pressed again at the same thing it simply goes on
        if (me.work !== n.id) { me.work = n.id; chopT = WINDUP; lifting = false }
        return true
      case 'xac': me.work = -1; lifting = true; liftT = 0; lift(); return true
      case 'thieu': {
        const ids = me.load.slice()
        me.load.length = 0; lifting = false
        w.dead.burn(ids, n.x, n.z)
        return true
      }
      case 'sua': {
        const ok = w.town.repair(n.id)
        if (!ok) { poor = n.id; poorT = 4 }
        return ok
      }
      case 'nhom': return w.town.build('loi', 0, 0, 0)
      case 'ngua': if (!w.town.pay(HORSE_COST)) return false; s.marks.tuanMa = 1; w.say({ t: 'sam', what: 'ngua', x: me.x, y: me.y, z: me.z }); return up()
      case 'dongThuyen': if (!w.town.pay(BOAT_COST)) return false; s.marks.thuyen = 1; w.say({ t: 'sam', what: 'thuyen', x: n.x, y: n.y, z: n.z }); return true
      case 'thuyen': return me.mount === 'thuyen' ? ashore() : aboard()
      default: return true // the page opens the talk or the board
    }
  }

  // ---------------------------------------------------------------- his horse and his boat

  /** water before him to put the boat into, or in the boat the ground to step out on; looked for a few times a second */
  let bank: Place | null = null, bankT = 0
  /** how fast horse and boat are going just now; how long the bow has been held against the land */
  let rein = 0, way = 0, stuck = 0
  const said = (what: NonNullable<Self['mount']>) => { me.mount = what; rein = me.speed; way = 0; stuck = 0; bank = null; bankT = 0.2; w.say({ t: 'len', what, x: me.x, y: me.y, z: me.z }) }
  const down = () => { if (me.mount === 'ngua') said('') }
  const up = () => {
    if (!s.marks.tuanMa) { w.say({ t: 'khong', why: 'ngua' }); return false }
    if (w.army.nearest(me.x, me.z, SHY) >= 0) { w.say({ t: 'khong', why: 'giac' }); return false }
    stop(); said('ngua')
    return true
  }
  const aboard = () => {
    const q = bank ?? water(w, me.x, me.z, me.face)
    if (!q || !s.marks.thuyen) return false
    stop(); me.x = q.x; me.z = q.z; me.face = q.a; said('thuyen')
    return true
  }
  const ashore = (to = me.face) => {
    const q = shore(w, me.x, me.z, to)
    if (!q) { w.say({ t: 'khong', why: 'bo' }); return false }
    me.x = q.x; me.z = q.z; me.face = q.a; me.y = w.land.y(q.x, q.z); said('')
    return true
  }
  const mount = () => {
    if (me.down > 0 || me.dash > 0) return false
    if (me.mount === 'ngua') { down(); return true }
    if (me.mount === 'thuyen') return ashore()
    // before water it is the boat he means
    if (s.marks.thuyen && water(w, me.x, me.z, me.face, 0.5) && aboard()) return true
    return up()
  }
  const look2 = () => { bank = me.mount === 'thuyen' ? shore(w, me.x, me.z, me.face) : heart(s) > 0 ? water(w, me.x, me.z, me.face) : null }
  /** the boat has way on it and turns slowly; along the bank it slides, and held against it he steps out */
  const row = (mx: number, mz: number, ml: number, dt: number) => {
    const deep = openWater(w, me.x, me.z), k = Math.min(1, ml)
    way = damp(way, k * (deep ? RIDE.khoi : RIDE.thuyen), k ? (deep ? 0.9 : 1.6) : 1.1, dt)
    if (k > 0.15) { const d = wrapAngle(Math.atan2(mx, mz) - me.face); me.face = wrapAngle(me.face + clamp(d, -HELM * dt, HELM * dt)); if (Math.abs(d) > 1.9) way *= Math.exp(-2.5 * dt) }
    const st = way * dt
    let ok = false
    for (const o of [0, 0.5, -0.5, 1, -1, 1.4, -1.4]) {
      const a = me.face + o, sn = Math.sin(a), cs = Math.cos(a)
      if (!floats(w, me.x + sn * (st + 3), me.z + cs * (st + 3)) || !floats(w, me.x + sn * st, me.z + cs * st)) continue
      me.x += sn * st; me.z += cs * st; ok = o === 0
      if (o) { way *= Math.exp(-1.2 * dt); if (k < 0.15 || Math.abs(o) > 0.9) me.face = wrapAngle(me.face + clamp(o, -dt, dt)) }
      break
    }
    if (!ok && k > 0.4) { stuck += dt; if (stuck > 0.4) { const q = shore(w, me.x, me.z, Math.atan2(mx, mz), 0.7); stuck = 0; if (q) { ashore(Math.atan2(mx, mz)); return } } } else stuck = Math.max(0, stuck - dt * 2)
    if (!ok) way = Math.min(way, 5)
    me.speed = way
  }

  // ---------------------------------------------------------------- bodies

  /** one more on the shoulder, if there is one at hand and room for it */
  const lift = () => {
    const b = me.load.length < room() ? w.dead.near(me.x, me.z, SELF.reach) : null
    if (!b) { lifting = false; return }
    w.dead.take(b, 1)
    if (!me.load.includes(b.id)) me.load.push(b.id)
    liftT = LIFT
  }
  const find = (id: number): Body | null => { for (const b of s.bodies) if (b.id === id) return b; return null }
  const shed = () => {
    const ids = me.load.slice()
    me.load.length = 0
    ids.forEach((id, i) => {
      const b = find(id), a = me.face + (i * TAU) / ids.length
      if (b) w.dead.drop(b, me.x + Math.sin(a) * 0.9, me.z + Math.cos(a) * 0.9)
    })
  }
  /** they go where he goes; one that is gone (burnt by others, risen) is off the shoulder */
  const bear = () => {
    for (let i = me.load.length - 1; i >= 0; i--) {
      const b = find(me.load[i])
      if (!b || b.by !== 1) { me.load.splice(i, 1); continue }
      b.x = me.x; b.y = me.y; b.z = me.z
    }
  }

  // ---------------------------------------------------------------- wounds and experience

  // hundreds of blows and kills a second are told a few times a second, added up
  let dauN = 0, dauT = 0, knN = 0, knT = 0, knX = 0, knZ = 0
  /** seconds left of standing firm (the skill that draws foes) */
  let firm = 0
  const tellHurt = () => { w.say({ t: 'dau', dmg: dauN }); dauN = 0; dauT = 0.12 }
  const tellXp = () => { w.say({ t: 'kn', n: Math.round(knN), x: knX, y: w.land.y(knX, knZ), z: knZ }); knN = 0; knT = 0.2 }

  const hurt = (dmg: number, _x: number, _z: number) => {
    // nothing touches him in a dodge or on the horse
    if (me.down > 0 || me.dash > 0 || dmg <= 0) return
    dmg *= (1 - clamp(stat('giap', 0), 0, 0.75)) * (firm > 0 ? 0.4 : 1)
    me.hp -= dmg; me.hurtT = 0
    dauN += dmg
    if (dauT <= 0) tellHurt()
    if (me.hp > 0) return
    me.hp = 0; me.down = SELF.reviveAfter; me.dash = 0; me.mount = ''; me.speed = 0; firm = 0
    stop(); shed()
    w.say({ t: 'nga' })
  }

  const xp = (n: number, x: number, z: number) => {
    n *= stat('kinhNghiem', 1)
    if (n <= 0) return
    me.xp += n; if (!me.who) s.report.xp += n
    knN += n; knX = x; knZ = z
    if (knT <= 0 && knN >= 0.5) tellXp()
    while (me.xp >= NEXT_XP(me.level)) {
      me.xp -= NEXT_XP(me.level)
      me.level++; me.points++
      refresh()
      if (me.down <= 0) me.hp = Math.min(me.maxHp, me.hp + me.maxHp * 0.35)
      w.say({ t: 'lenCap', who: 'self', level: me.level })
    }
  }

  /** a free spot before the fire: he may have built over the old one */
  const home = () => {
    for (let r = 6.2; r < 24; r += 2) for (let i = 0; i < 12; i++) {
      const a = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * (TAU / 12), x = Math.sin(a) * r, z = Math.cos(a) * r
      if (w.grid.at[w.grid.cz(z) * N + w.grid.cx(x)] >= 0 || !w.land.open(x, z)) continue
      me.x = x; me.z = z; me.face = a
      return
    }
    me.x = 0; me.z = 6.2
  }

  let mendT = 0, shrine = 0
  const mend = (dt: number) => {
    if ((mendT -= dt) <= 0) {
      mendT = 0.5; shrine = 0
      for (const b of s.works) if (b.kind === 'mieu' && !b.ruined && b.level > shrine && Math.hypot(b.x - me.x, b.z - me.z) <= WORK.mieu.reach![b.level - 1]) shrine = b.level
        else if (b.kind === 'don' && !b.ruined && b.level > shrine && Math.hypot(b.x - me.x, b.z - me.z) <= 16) shrine = b.level
      // the iron horse comes with the palace
      if (!s.marks.ngua && heart(s) >= 4) s.marks.ngua = 1
    }
    if (me.hurtT > CALM && me.hp < me.maxHp) me.hp = Math.min(me.maxHp, me.hp + stat('hoiMau', SELF.regen) * (shrine ? 2 + shrine * 2 : 1) * dt)
  }

  // ---------------------------------------------------------------- talents and skills

  /** the run he is in: which way, how fast, on the horse or not, seconds until its next blow */
  let rx = 0, rz = 1, pace = 0, horse = false, blowT = 0
  /** carried by a skill and not by his own legs */
  let borne = false

  const learn = (id: string) => {
    const t = SELF_TREE.find(o => o.id === id)
    if (!t || me.learnt.includes(id) || !t.need.every(o => me.learnt.includes(o))) { w.say({ t: 'khong', why: 'khac' }); return false }
    if (me.points < t.cost) { w.say({ t: 'khong', why: 'diem' }); return false }
    me.points -= t.cost
    me.learnt.push(id)
    refresh()
    const k = t.skill?.id, i = me.keys.indexOf('')
    if (k && i >= 0 && !me.keys.includes(k) && opened.some(o => o.id === k)) me.keys[i] = k
    w.say({ t: 'hoc', who: 'self', talent: id })
    return true
  }
  const skills = () => { if (stale) refresh(); return opened }
  const setKey = (key: 0 | 1 | 2, id: string) => {
    if (id && !skills().some(o => o.id === id)) return
    const was = id ? me.keys.indexOf(id) : -1
    // already on another key: they change places
    if (was >= 0) me.keys[was] = me.keys[key]
    me.keys[key] = id
  }
  const cast = (key: 0 | 1 | 2, x: number, z: number) => {
    const id = me.keys[key], k = id ? skills().find(o => o.id === id) : undefined
    if (!k || me.down > 0) return false
    if ((me.cds[id] ?? 0) > 0) { w.say({ t: 'khong', why: 'hoi' }); return false }
    // no charge out of a boat, and no skill from the saddle
    if (me.mount === 'thuyen' && k.move === 'lao') return false
    down()
    let dx = x - me.x, dz = z - me.z
    const d = Math.hypot(dx, dz)
    if (d < 0.05) { dx = Math.sin(me.face); dz = Math.cos(me.face) } else { dx /= d; dz /= d }
    // no farther than a skill carries, wherever the hand points
    const far = clamp(d, 0.1, Math.max(k.len, CAST))
    me.cds[id] = k.cd
    me.face = Math.atan2(dx, dz); me.sinceShot = 0
    stop()
    if (k.move === 'khieu') firm = k.dur
    // in a charge the skill itself carries him (sim/fire.ts); here it only counts as a dodge, so that nothing touches him
    borne = k.move === 'lao'
    me.dash = borne ? k.len / PACE.lao : 0
    w.say({ t: 'chieu', who: 'self', skill: k, x: me.x, y: me.y, z: me.z, dx, dz })
    w.fire.cast('self', k, me.x, me.z, me.x + dx * far, me.z + dz * far, stat('satThuong', 1) * w.fire.zeal(me.x, me.z))
    return true
  }

  // ---------------------------------------------------------------- the dodge and the iron horse

  const dash = (dx: number, dz: number) => {
    if (me.down > 0 || me.dash > 0 || me.dashCd > 0 || me.mount === 'thuyen') return false
    const d = Math.hypot(dx, dz)
    if (d < 0.05) { rx = Math.sin(me.face); rz = Math.cos(me.face) } else { rx = dx / d; rz = dz / d }
    horse = !!s.marks.ngua; borne = false
    // given the spur his own horse leaps ahead
    const spur = !horse && me.mount === 'ngua'
    pace = horse ? HORSE.speed : spur ? RIDE.spur : SELF.dashSpeed
    me.dash = horse ? HORSE.time : spur ? 0.6 : SELF.dashFor
    me.dashCd = horse ? HORSE.cd : SELF.dashCd
    blowT = 0
    stop()
    me.face = Math.atan2(rx, rz)
    w.say({ t: 'lan', x: me.x, y: me.y, z: me.z, dx: rx, dz: rz, dur: me.dash, horse })
    return true
  }

  // ---------------------------------------------------------------- fighting

  /** seconds until the next blow; what a step was too long is kept, so that quick weapons keep their pace */
  let cool = 0
  // The searches below are made once and speak through these, so that a held trigger leaves nothing behind: the heading, the
  // best so far, how far, how wide (cosine of half a sweep, or half the end of the flame), how many at most, how many so far
  let ux = 0, uz = 1, best = -1, bk = 0, lim = 0, wide = 0, most = 0, nHit = 0
  const hit = new Int32Array(96)
  /** the first one on the way of the hand */
  const onWay = (i: number) => {
    const f = s.foes, ex = f.x[i] - me.x, ez = f.z[i] - me.z, along = ex * ux + ez * uz, side = Math.abs(ex * uz - ez * ux)
    if (along <= 0 || side > 0.7 + FOE[FOES[f.kind[i]]].r + along * 0.05) return
    const k = along + side * 2
    if (k < bk) { bk = k; best = i }
  }
  /** those in the sweep of a blade, by id: rows change hands as soon as somebody falls */
  const inSweep = (i: number) => {
    const f = s.foes, ex = f.x[i] - me.x, ez = f.z[i] - me.z, d = Math.hypot(ex, ez), r = FOE[FOES[f.kind[i]]].r
    if (d - r > lim || (d > 0.6 && ex * ux + ez * uz < wide * d)) return
    hit[nHit++] = f.id[i]
    return nHit >= most
  }
  /** those in the tongue of flame, which widens toward its end */
  const inFlame = (i: number) => {
    const f = s.foes, ex = f.x[i] - me.x, ez = f.z[i] - me.z, along = ex * ux + ez * uz, r = FOE[FOES[f.kind[i]]].r
    if (along < -r || along - r > lim || Math.abs(ex * uz - ez * ux) - r > 0.35 + (wide * along) / lim) return
    hit[nHit++] = f.id[i]
    return nHit >= most
  }
  const target = (reach: number, hand: boolean): number => {
    const i = w.input, f = s.foes
    if (!hand) return w.army.nearest(me.x, me.z, reach)
    const at = w.army.nearest(i.aimX, i.aimZ, 1.5)
    if (at >= 0 && Math.hypot(f.x[at] - me.x, f.z[at] - me.z) <= reach + FOE[FOES[f.kind[at]]].r) return at
    best = -1; bk = Infinity
    w.army.each(me.x, me.z, reach, onWay)
    return best
  }

  /** strikes when ready; returns the heading to hold, or NaN when his hands are free */
  const fight = (): number => {
    const i = w.input, W = WEAPON[me.weapon], reach = stat('tam', W.reach)
    // from the boat only what flies; and out of the saddle for a blow, when there is somebody to strike
    if (me.mount === 'thuyen' && W.melee) return NaN
    if (me.mount === 'ngua') { if (!i.fire || w.army.nearest(me.x, me.z, FRAY) < 0) return NaN; down() }
    let row = -1
    const hand = i.fire && i.hasAim
    if (hand) {
      const dx = i.aimX - me.x, dz = i.aimZ - me.z, d = Math.hypot(dx, dz)
      if (d > 0.1) { ux = dx / d; uz = dz / d } else { ux = Math.sin(me.face); uz = Math.cos(me.face) }
    }
    if (i.fire) row = W.melee ? (hand ? -1 : target(reach + 1.6, false)) : target(reach, hand)
    else {
      // on a touch screen he looks after himself; while he works only when somebody comes close
      if (!(i.touch ?? s.marks.touch)) return NaN
      row = w.army.nearest(me.x, me.z, W.melee ? reach + 0.4 : me.work >= 0 || lifting ? Math.min(ALARM, reach) : reach)
      if (row < 0) return NaN
    }
    stop()
    const f = s.foes
    if (row >= 0) {
      const dx = f.x[row] - me.x, dz = f.z[row] - me.z, d = Math.hypot(dx, dz) || 1
      ux = dx / d; uz = dz / d
    } else if (!hand) { ux = Math.sin(me.face); uz = Math.cos(me.face) }
    const a = Math.atan2(ux, uz)
    const zeal = w.fire.zeal(me.x, me.z), flame = me.weapon === 'hoaHo'
    // flame comes ten times a second whatever happens; a quicker hand makes it hotter instead
    const rate = stat('tocDo', 1 / W.gap) * zeal
    if (cool > 0.001 || Math.abs(wrapAngle(a - me.face)) > 0.6) return a
    cool += flame ? W.gap : 1 / rate
    me.sinceShot = 0
    let dmg = stat('satThuong', W.dmg) * zeal
    const crit = stat('chiMang', 0.05), y = me.y + HAND

    if (W.melee || flame) {
      nHit = 0; most = me.weapon === 'tay' ? 2 : hit.length; lim = reach
      if (flame) {
        wide = stat('no', W.blast!)
        dmg *= rate * W.gap
        w.say({ t: 'phunLua', x: me.x + ux * 0.8, y, z: me.z + uz * 0.8, dx: ux, dz: uz, r: reach })
        w.army.each(me.x, me.z, reach + 2, inFlame)
      } else {
        wide = me.weapon === 'tay' ? 0.5 : 0.15
        // a better axe is a better weapon
        if (me.weapon === 'riu') dmg *= 1 + 0.4 * Math.max(0, me.tool - 1)
        w.say({ t: 'chem', who: 'self', x: me.x, y, z: me.z, face: a, r: reach })
        w.army.each(me.x, me.z, reach + 2, inSweep)
      }
      // steel throws them back, fire hardly
      const push = flame ? 0.15 : 1, kind = flame ? 'lua' : me.weapon === 'tay' ? 'dam' : 'riu'
      for (let k = 0; k < nHit; k++) {
        const j = w.army.row(hit[k])
        if (j < 0) continue
        const big = !flame && w.rng.chance(crit)
        if (flame) f.burn[j] = Math.max(f.burn[j], 3)
        w.army.hurt(j, big ? dmg * 2 : dmg, kind, true, ux * push, uz * push, big)
      }
      return a
    }

    // at nobody: as far as the hand points, or straight ahead
    const d = hand ? clamp(Math.hypot(i.aimX - me.x, i.aimZ - me.z), 2, reach) : reach
    w.fire.shoot({
      kind: me.weapon as ShotKind, x: me.x + ux * 0.8, y, z: me.z + uz * 0.8, row: row >= 0 ? row : undefined,
      tx: row >= 0 ? f.x[row] : me.x + ux * d, tz: row >= 0 ? f.z[row] : me.z + uz * d,
      dmg, r: W.blast ? stat('no', W.blast) : 0, pierce: Math.round(stat('xuyen', W.pierce ?? 0)), crit, mine: true,
    })
    return a
  }

  // ---------------------------------------------------------------- hands at work

  /** returns the heading to hold, or NaN */
  const toil = (dt: number, moving: boolean): number => {
    if (me.work < 0) return NaN
    order()
    let n = byId.get(me.work)
    // emptied: on to the next of its kind when it stands at hand, so that one press clears a patch
    if (n && n.left <= 0) { const o = wild(YES, n.kind); if (o) me.work = o.id; n = o ?? undefined }
    if (!n || apart(n) > SELF.reach + 0.5) { me.work = -1; return NaN }
    if (work(n) === FULL) { me.work = -1; w.say({ t: 'khong', why: 'day' }); return NaN }
    if ((chopT -= dt) <= 0) {
      chopT = loose(n.kind) ? PLUCK : CHOP
      w.town.chop(n.id, 1, true) // the town knows his axe and his skill
    }
    return moving ? NaN : Math.atan2(n.x - me.x, n.z - me.z)
  }

  // ---------------------------------------------------------------- every step

  const step = (dt: number) => {
    const m = look()
    if (m !== mark) { mark = m; stale = true }
    if (stale) refresh()
    me.sinceShot += dt; me.hurtT += dt
    me.dashCd = Math.max(0, me.dashCd - dt)
    cool = Math.max(cool - dt, -dt)
    firm = Math.max(0, firm - dt)
    if (poor >= 0 && (poorT -= dt) <= 0) poor = -1
    dauT -= dt; knT -= dt
    if (dauN > 0 && dauT <= 0) tellHurt()
    if (knN >= 0.5 && knT <= 0) tellXp()
    for (const k of opened) { const c = me.cds[k.id]; if (c > 0) me.cds[k.id] = Math.max(0, c - dt) }

    if (me.down > 0) {
      const was = me.down
      me.down = Math.max(0, was - dt); me.speed = 0
      if (was > 0.6 && me.down <= 0.6) home() // carried back to the fire, a moment before he gets up
      if (me.down === 0) { me.hp = me.maxHp * 0.5; me.hurtT = 9; w.say({ t: 'dayLai' }) }
      // brought down in his boat he floats
      me.y = Math.max(w.land.y(me.x, me.z), WATER - 0.7)
      return
    }
    mend(dt)
    if ((bankT -= dt) <= 0) { bankT = 0.2; look2() }

    // legs
    let mx = w.input.mx, mz = w.input.mz
    const ml = Math.hypot(mx, mz)
    if (ml > 1) { mx /= ml; mz /= ml }
    let vx: number, vz: number
    if (me.mount === 'thuyen') {
      row(mx, mz, ml, dt)
      me.y = me.mount === 'thuyen' ? WATER + 0.28 : w.land.y(me.x, me.z)
      if (me.load.length) bear()
      const want = me.mount === 'thuyen' ? fight() : NaN
      // he may shoot to the side; the boat keeps its course
      if (want === want && w.input.fire) me.face = wrapAngle(me.face + clamp(wrapAngle(want - me.face), -HELM * 2 * dt, HELM * 2 * dt))
      return
    }
    if (me.dash > 0) {
      me.dash = Math.max(0, me.dash - dt)
      // the horse answers the rein: whatever way is held bends its run
      if (horse && !borne && ml > 0.2) {
        const a = Math.atan2(rx, rz), b = a + clamp(wrapAngle(Math.atan2(mx, mz) - a), -REIN * dt, REIN * dt)
        rx = Math.sin(b); rz = Math.cos(b)
      }
      vx = borne ? 0 : rx * pace; vz = borne ? 0 : rz * pace
      if (horse && !borne && (blowT -= dt) <= 0) {
        blowT = HORSE.every / pace
        w.army.lance(me.x, me.z, rx, rz, HORSE.every + 0.9, HORSE.half, stat('satThuong', HORSE.dmg), 'dash', true, 3)
      }
    } else {
      const deep = WATER - w.land.y(me.x, me.z)
      const own = stat('chay', SELF.speed)
      // a horse needs a few steps to be at full speed, and a few to stand
      if (me.mount === 'ngua') rein = damp(rein, ml > 0.1 ? own * (RIDE.ngua / SELF.speed) : 0, ml > 0.1 ? 2.6 : 9, dt)
      const v = (me.mount === 'ngua' ? Math.max(rein, own * 0.6) : own) * (deep > 1.1 ? 0.5 : deep > 0.3 ? 0.72 : 1) * Math.max(0.4, 1 - 0.06 * me.load.length) * (me.work >= 0 ? 0.65 : 1)
      vx = mx * v; vz = mz * v
    }
    if (vx || vz) {
      const ox = me.x, oz = me.z
      w.grid.walk(me, vx * dt, vz * dt, me.mount ? 0.7 : R)
      // the feet show how far he really got
      me.speed = Math.hypot(me.x - ox, me.z - oz) / dt
      // a run ends at a wall
      if (me.dash > 0 && me.speed < pace * 0.25) me.dash = 0
    } else me.speed = 0
    me.y = Math.max(w.land.y(me.x, me.z), WATER - 1.3)
    if (me.load.length) bear()

    // hands
    let want = NaN
    if (me.dash <= 0) {
      want = fight()
      if (want !== want) {
        want = toil(dt, ml > 0.2)
        if (lifting && (liftT -= dt) <= 0) lift()
      }
    }
    if (want !== want) want = vx || vz ? Math.atan2(vx, vz) : me.face
    const quick = (me.mount ? BRIDLE : TURN) * dt
    me.face = wrapAngle(me.face + clamp(wrapAngle(want - me.face), -quick, quick))
  }

  return {
    stat, hurt, xp, near, mount, use, dash, cast, learn, setKey, skills, step,
    wield(k) {
      if (!me.owned.includes(k)) return false
      // changing hands is no way to strike sooner
      if (me.weapon !== k) { me.weapon = k; me.sinceShot = 9; cool = Math.max(cool, 0.25) }
      return true
    },
  }
}
