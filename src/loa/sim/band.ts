/** The generals: met at their camps, won over by a deed, then beside the chieftain, at a post or at the village's work. */
import { clamp, damp, wrapAngle } from '../../core/math.ts'
import { FOE, FOLLOW, NEXT_XP_MATE, QUIET_XP, SEATS, SEATS_KHACH, TRAIN, WORK } from '../core/data.ts'
import { HERO } from '../core/heroes.ts'
import { CELL, DO, FOES, HEROES, HALF, N, WATER, isBoss, isDead } from '../core/types.ts'
import type { Band, Body, Effect, Ev, HeroId, Mate, ShotKind, Skill, Stat, Work, World } from '../core/types.ts'

/** what a level is worth: damage and health of a general are multiplied by this */
export const GROW = (level: number) => 1 + 0.09 * (level - 1)

/** how far they go for a fight: from the chieftain, from their post, from the fire when at the village's work */
const LEASH = { theo: 14, giu: 10, lam: 11 } as const
/** seconds between two lines said unasked, whoever says them */
const HUSH = 9
const SHARE = 30, SIGHT = 24, TURN = 12, RING = 9
/** the bowmen of the age shoot single bolts; Cao Lỗ has his own invention */
const SHOT: Partial<Record<HeroId, ShotKind>> = { caoLo: 'lienChau' }

export function newMate(id: HeroId): Mate {
  const hp = HERO[id].base.hp
  return {
    id, state: 'xa', done: 0, level: 1, xp: 0, points: 0, learnt: [], order: 'theo', postX: 0, postZ: 0,
    x: 0, y: 0, z: 0, face: 0, speed: 0, hp, maxHp: hp, cd: 0, hitT: 9, hurtT: 9, skillT: 9,
  }
}

const helping = new WeakMap<World, { mask: number; list: Effect[] }>()
/** What those at the village's work add to its numbers (for `me.stat`). The same array comes back until somebody joins or leaves the work. */
export function crafts(w: World): Effect[] {
  let mask = 0
  const { mates } = w.s
  for (let i = 0; i < mates.length; i++) if (mates[i].state === 'theo' && mates[i].order === 'lam') mask |= 1 << i
  const old = helping.get(w)
  if (old && old.mask === mask) return old.list
  const list = mates.filter((_, i) => mask & (1 << i)).flatMap(m => HERO[m.id].craft.effects)
  helping.set(w, { mask, list })
  return list
}

/** What a general has in mind; none of it is worth keeping in a save. */
interface Mind {
  i: number; camp: number
  /** foe aimed at (its id), one that cannot be reached and for how long; seconds to the next look round, next blow, next thought of the skill */
  foe: number; bad: number; badT: number; look: number; gap: number; think: number
  /** seconds he still stands like a rock (`khieu`); the rest of a charge */
  guard: number; dash: number; dashX: number; dashZ: number
  /** walking: the goal, the nearest he got to it, failures, and the last half second to judge them by */
  gx: number; gz: number; best: number; fail: number; idle: number; winT: number; winX: number; winZ: number
  detour: number; side: 1 | -1; ghost: number; lag: number; going: boolean
  /** the way round, as cells, how far he is on it, the goal it was made for, seconds until another may be looked for */
  path: number[]; pi: number; px: number; pz: number; routeT: number
  /** no way leads there; seconds until he looks for somebody else to fight after that */
  lost: boolean; shut: number
  want: Body | null; seek: number; load: Body[]; /** in the boat of the one he follows */ boat: boolean
  /** where the village needs him, and for how long */
  sx: number; sz: number; stay: number
  /** parts of a deed and of experience that do not yet make a whole one */
  part: number; xp: number
  /** sums of his talents, worked out again when he has learnt something */
  n: number; add: Partial<Record<Stat, number>>; mul: Partial<Record<Stat, number>>; skill: Skill
}

export function makeBand(w: World): Band {
  const { s, land } = w, { mates, foes } = s
  for (const id of HEROES) if (!mates.some(m => m.id === id)) mates.push(newMate(id))

  const minds: Mind[] = mates.map((m, i) => ({
    i, camp: land.camps.findIndex(c => c.hero === m.id), foe: -1, bad: -1, badT: 0, look: i * 0.03, gap: 0, think: i * 0.05, guard: 0, dash: 0, dashX: 0, dashZ: 0,
    gx: m.x, gz: m.z, best: 0, fail: 0, idle: 0, winT: 0, winX: m.x, winZ: m.z, detour: 0, side: i % 2 ? 1 : -1, ghost: 0, lag: 0, going: false, path: [], pi: 0, px: 0, pz: 0, routeT: 0, lost: false, shut: 0,
    want: null, seek: 0, load: [], boat: false, sx: 0, sz: RING, stay: 0, part: 0, xp: 0, n: -1, add: {}, mul: {}, skill: HERO[m.id].skill,
  }))
  const at = {} as Record<HeroId, number>
  mates.forEach((m, i) => {
    at[m.id] = i
    const c = land.camps[minds[i].camp]
    if (c && (m.state === 'xa' || m.state === 'gap')) { m.x = c.x; m.z = c.z; m.face = c.yaw; m.y = ground(c.x, c.z) }
  })

  /** followers, the longest at his side first */
  const line: HeroId[] = mates.filter(m => ours(m) && m.order === 'theo').map(m => m.id)
  const out: Mate[] = []
  let hush = 0, slow = 0, chat = 20, phase = s.phase, felled = s.killed
  /** the way the chieftain has been going, which is steadier than where he looks */
  const trails = [{ a: s.self.face, x: s.self.x, z: s.self.z }]
  /** the chieftain he follows */
  const chief = (m: Mate) => { const q = m.lead ? w.crew[m.lead]?.self : undefined; return q && !q.gone ? q : w.crew[0].self }

  function ours(m: Mate) { return m.state === 'theo' || m.state === 'nga' }
  function ground(x: number, z: number) { return Math.max(land.y(x, z), WATER - 0.9) }
  function muster() { out.length = 0; for (const m of mates) if (m.state === 'theo') out.push(m) }
  muster()

  // ---------------------------------------------------------------- numbers

  function sums(m: Mate, d: Mind) {
    if (d.n === m.learnt.length) return
    d.n = m.learnt.length; d.add = {}; d.mul = {}
    const base = HERO[m.id].skill, sk = { ...base }
    for (const t of HERO[m.id].tree) {
      if (!m.learnt.includes(t.id)) continue
      for (const e of t.effects ?? []) {
        if (e.add) d.add[e.stat] = (d.add[e.stat] ?? 0) + e.add
        if (e.mul) d.mul[e.stat] = (d.mul[e.stat] ?? 0) + e.mul
      }
      if (t.skill?.id === base.id && t.skill.plus) for (const q in t.skill.plus) sk[q as 'cd'] += t.skill.plus[q as 'cd'] ?? 0
    }
    // a gain of the recharge may be written as less waiting or as more speed: both make it shorter
    const h = val(d, 'hoiChieu', 1)
    sk.cd = Math.max(2, h >= 1 ? sk.cd / h : sk.cd * Math.max(0.3, h))
    d.skill = sk
  }
  const val = (d: Mind, k: Stat, base: number) => (base + (d.add[k] ?? 0)) * (1 + (d.mul[k] ?? 0))
  const stat = (m: Mate, k: Stat, base: number) => { const d = minds[at[m.id]]; sums(m, d); return val(d, k, base) }

  /** the health he should have; wounds keep their share */
  function health(m: Mate) {
    const max = Math.round(stat(m, 'mau', HERO[m.id].base.hp * GROW(m.level)) * w.best('tuong', 1))
    if (max !== m.maxHp) { m.hp = m.hp / m.maxHp * max; m.maxHp = max }
  }
  /** times his bare strength: level, learning, the chieftain's art, the drums just now */
  const might = (m: Mate) => GROW(m.level) * w.best('tuong', 1) * w.fire.zeal(m.x, m.z)

  function earn(m: Mate, d: Mind, n: number) {
    d.xp += n
    const whole = Math.floor(d.xp + 1e-6)
    d.xp -= whole; m.xp += whole
    while (m.xp >= NEXT_XP_MATE(m.level)) {
      m.xp -= NEXT_XP_MATE(m.level); m.level++; m.points++
      health(m)
      if (m.state === 'theo') m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.35)
      w.say({ t: 'lenCap', who: m.id, level: m.level })
    }
  }

  // ---------------------------------------------------------------- words and wishes

  function speak(m: Mate, text: string | undefined, asked = false) {
    if (!text || (!asked && hush > 0)) return
    hush = HUSH
    w.say({ t: 'noi', hero: m.id, text })
  }
  const one = (lines: string[]) => lines.length ? w.rng.pick(lines) : undefined
  /** somebody of those on their feet, if anybody */
  const anyone = () => out.length ? w.rng.pick(out) : null

  /** n more of what he asked for */
  function toward(m: Mate, n: number) {
    const d = minds[at[m.id]], wish = HERO[m.id].wish
    d.part += n * w.best('tinh', 1)
    const whole = Math.floor(d.part + 1e-6)
    d.part -= whole
    m.done = Math.min(wish.n, m.done + whole)
  }
  /** what stands and what he is count as they are; once reached it stays reached */
  function standing(m: Mate) {
    const wish = HERO[m.id].wish
    let n = 0
    if (wish.t === 'cap') n = Math.max(...w.crew.map(q => q.self.level))
    else if (wish.t === 'xay') { for (const b of s.works) if (b.kind === wish.kind && b.level >= wish.level && !b.ruined) n++ }
    else return
    m.done = Math.max(m.done, Math.min(wish.n, Math.floor(n * w.best('tinh', 1) + 1e-6)))
  }

  function seats() {
    let n = SEATS
    for (const b of s.works) if (b.kind === 'khach' && !b.ruined) n += SEATS_KHACH * b.level
    s.seats = n
  }
  const taken = () => { let n = 0; for (const m of mates) if (ours(m)) n++; return n }

  function talk(id: HeroId) {
    const m = mates[at[id]], info = HERO[id], d = minds[at[id]]
    if (m.state === 'nga') return
    if (m.state === 'theo') return speak(m, one(s.phase === 'dem' ? info.say.dem : s.phase === 'chieu' || s.phase === 'rangDong' ? info.say.thang : info.say.gap), true)
    if (m.state === 'xa') {
      m.state = 'gap'; m.done = 0; d.part = 0
      standing(m)
      w.say({ t: 'gap', hero: id })
      return speak(m, info.say.gap[0], true)
    }
    const wish = info.wish, told = `nho.${id}`
    if (wish.t === 'gop' && m.done < wish.n) {
      const n = Math.min(Math.floor(s.stock[wish.res]), Math.ceil((wish.n - m.done - d.part) / w.best('tinh', 1) - 1e-6))
      if (n > 0 && w.town.pay({ [wish.res]: n })) toward(m, n)
    } else standing(m)
    if (m.done < wish.n) {
      speak(m, s.marks[told] ? info.say.cho : info.say.nho, true)
      s.marks[told] = 1
      return
    }
    seats()
    if (taken() >= s.seats) return speak(m, 'Trong thành hết chỗ rồi. Dựng thêm nhà khách, ta về ngay.', true)
    m.state = 'theo'; m.order = 'theo'; m.cd = 0
    // whoever was fetched from far away has seen more of the world
    const way = Math.hypot(m.x, m.z), far = Math.min(9, 1 + (way > 150 ? 2 : 0) + Math.floor(way / 500))
    if (far > m.level) { m.points += far - m.level; m.level = far }
    health(m); m.hp = m.maxHp
    called(id); muster()
    w.say({ t: 'theo', hero: id })
    speak(m, info.say.theo, true)
  }

  // ---------------------------------------------------------------- orders

  /** He walks with the chieftain from now on; when that makes one too many, a wounded one or the oldest stays behind. */
  function called(id: HeroId) {
    const i = line.indexOf(id)
    if (i >= 0) line.splice(i, 1)
    line.push(id)
    const him = mates[at[id]], self = (him.lead = w.turn, chief(him))
    for (;;) {
      const with_ = line.filter(q => chief(mates[at[q]]) === self)
      if (with_.length <= FOLLOW) break
      const k = line.indexOf(with_.find(q => mates[at[q]].state === 'nga') ?? with_[0]), m = mates[at[line[k]]]
      line.splice(k, 1)
      m.order = 'giu'
      // near home he holds the ground he stands on, from the wild he goes back to the fire
      if (m.state === 'theo' && Math.hypot(m.x, m.z) < 36) { m.postX = m.x; m.postZ = m.z } else home(m)
    }
  }
  const leave = (id: HeroId) => { const i = line.indexOf(id); if (i >= 0) line.splice(i, 1) }
  /** a place of his own round the fire */
  const homeX = (i: number) => Math.sin(i * 2.4) * RING, homeZ = (i: number) => Math.cos(i * 2.4) * RING
  function home(m: Mate) { const i = at[m.id]; m.postX = homeX(i); m.postZ = homeZ(i) }

  function order(id: HeroId, what: 'theo' | 'giu' | 'lam' | 'chieu', x?: number, z?: number): boolean {
    const m = mates[at[id]], d = minds[at[id]]
    if (!ours(m)) { w.say({ t: 'khong', why: 'khac' }); return false }
    if (what === 'chieu') {
      if (m.state !== 'theo') { w.say({ t: 'khong', why: 'khac' }); return false }
      if (m.cd > 0) { w.say({ t: 'khong', why: 'hoi' }); return false }
      if (x === undefined || z === undefined) {
        const r = w.army.nearest(m.x, m.z, 16)
        x = r >= 0 ? foes.x[r] : m.x + Math.sin(m.face) * 6; z = r >= 0 ? foes.z[r] : m.z + Math.cos(m.face) * 6
      }
      cast(m, d, x, z)
      return true
    }
    d.foe = -1; d.look = 0; d.fail = 0; d.stay = 0; d.going = true; d.lost = false; d.shut = 0; d.path.length = 0
    if (what === 'theo') { m.order = 'theo'; called(id); return true }
    leave(id)
    m.order = what
    if (what === 'giu') { m.postX = clamp(x ?? m.x, 4 - HALF, HALF - 4); m.postZ = clamp(z ?? m.z, 4 - HALF, HALF - 4) }
    return true
  }

  function learn(id: HeroId, talent: string): boolean {
    const m = mates[at[id]], t = HERO[id].tree.find(q => q.id === talent)
    if (!t || !ours(m) || m.learnt.includes(talent) || t.need.some(q => !m.learnt.includes(q))) { w.say({ t: 'khong', why: 'khac' }); return false }
    if (m.points < t.cost) { w.say({ t: 'khong', why: 'diem' }); return false }
    m.points -= t.cost; m.learnt.push(talent)
    health(m)
    w.say({ t: 'hoc', who: id, talent })
    return true
  }

  function train(id: HeroId, coins: number): boolean {
    const m = mates[at[id]]
    coins = Math.floor(coins)
    if (!ours(m) || coins <= 0) return false
    if (s.stock.tien < coins || !w.town.pay({ tien: coins })) { w.say({ t: 'khong', why: 'thieu' }); return false }
    earn(m, minds[at[id]], coins * TRAIN)
    return true
  }

  // ---------------------------------------------------------------- walking

  function turn(m: Mate, a: number, dt: number) { m.face = wrapAngle(m.face + clamp(wrapAngle(a - m.face), -TURN * dt, TURN * dt)) }
  function halt(m: Mate, dt: number) { m.speed = m.speed < 0.02 ? 0 : damp(m.speed, 0, 14, dt) }

  /** land that can be walked, asked for once: 0 not known yet, 1 yes, 2 no */
  const dry = new Uint8Array(N * N)
  /** Friends pass here: dry, and nothing solid on the cell. Gates and flat things let them through. */
  function free(c: number) {
    const { grid } = w
    if (!dry[c]) dry[c] = land.open(grid.wx(c % N), grid.wz((c / N) | 0)) ? 1 : 2
    if (dry[c] === 2) return false
    const id = grid.at[c]
    if (id < 0) return true
    const b = w.town.get(id)
    return !b || b.ruined || b.kind === 'cong' || !!WORK[b.kind].flat
  }
  const cell = (x: number, z: number) => clamp(w.grid.cz(z), 0, N - 1) * N + clamp(w.grid.cx(x), 0, N - 1)
  /** beyond the square of Cổ Loa there are no houses and no cells, only the land */
  const away = (x: number, z: number) => Math.abs(x) > HALF - 3 || Math.abs(z) > HALF - 3
  const freeAt = (x: number, z: number) => (away(x, z) ? land.open(x, z) : free(cell(x, z)))
  /** a straight walk is possible for somebody with shoulders; looks no further than `most` */
  function clear(ax: number, az: number, bx: number, bz: number, most: number) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz)
    if (l < 0.5) return true
    const ox = dz / l * 0.45, oz = -dx / l * 0.45
    for (let q = 0.7, e = Math.min(l, most); q < e; q += 0.8) {
      const x = ax + dx * q / l, z = az + dz * q / l
      if (!freeAt(x + ox, z + oz) || !freeAt(x - ox, z - oz)) return false
    }
    return true
  }

  // the search for a way: cheapest first, by a drawer for each sum of way gone and way to go
  const DRAWERS = 2048, POOL = N * N * 2
  const prev = new Int32Array(N * N), gone = new Int32Array(N * N), stamp = new Int32Array(N * N), done = new Int32Array(N * N)
  const drawer = new Int32Array(DRAWERS), slip = new Int32Array(POOL), under = new Int32Array(POOL)
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1]
  let round = 0
  /** cells between two, a straight step counted 2 and a slanting one 3 */
  const apart = (x: number, z: number, x1: number, z1: number) => { const p = Math.abs(x - x1), q = Math.abs(z - z1); return p > q ? 2 * p + q : 2 * q + p }
  /** the spot itself, or the nearest free one when somebody has built on it */
  function nigh(x: number, z: number) {
    const c = cell(x, z)
    if (free(c)) return c
    let best = c, bd = Infinity
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const px = x + i * CELL, pz = z + j * CELL, n = cell(px, pz), q = Math.hypot(w.grid.wx(n % N) - x, w.grid.wz((n / N) | 0) - z)
      if (q < bd && free(n)) { bd = q; best = n }
    }
    return best
  }
  /** The way round whatever stands between, cell by cell; as near as it gets when the goal cannot be reached. True when it leads there. */
  function route(m: Mate, d: Mind, tx: number, tz: number): boolean {
    if (away(m.x, m.z) || away(tx, tz)) { d.path.length = 0; d.routeT = 0.8; return true }
    const from = cell(m.x, m.z), to = nigh(tx, tz), gx = to % N, gz = (to / N) | 0
    let best = from, bd = apart(from % N, (from / N) | 0, gx, gz), pool = 1, seen = 0
    const most = 1200 + bd * 25
    round++; drawer.fill(-1)
    stamp[from] = round; gone[from] = 0; prev[from] = -1; slip[0] = from; under[0] = -1; drawer[Math.min(bd, DRAWERS - 1)] = 0
    for (let f = Math.min(bd, DRAWERS - 1); f < DRAWERS;) {
      const q = drawer[f]
      if (q < 0) { f++; continue }
      drawer[f] = under[q]
      const c = slip[q], x = c % N, z = (c / N) | 0
      if (done[c] === round) continue
      done[c] = round
      const h = apart(x, z, gx, gz)
      if (h < bd) { bd = h; best = c }
      if (c === to || ++seen > most) break
      for (let i = 0; i < 8; i++) {
        const nx = x + DX[i], nz = z + DZ[i], n = nz * N + nx
        if (nx < 0 || nz < 0 || nx >= N || nz >= N || done[n] === round) continue
        const g = gone[c] + (i > 3 ? 3 : 2)
        if ((stamp[n] === round && gone[n] <= g) || !free(n) || (i > 3 && (!free(z * N + nx) || !free(nz * N + x)))) continue
        stamp[n] = round; gone[n] = g; prev[n] = c
        const e = g + apart(nx, nz, gx, gz)
        if (pool >= POOL || e >= DRAWERS) continue
        slip[pool] = n; under[pool] = drawer[e]; drawer[e] = pool++
      }
    }
    d.path.length = 0; d.pi = 0; d.px = tx; d.pz = tz
    for (let c = best; c >= 0 && c !== from; c = prev[c]) d.path.push(c)
    d.path.reverse()
    // no way there: not asked again at once
    d.lost = bd > 3
    d.routeT = d.lost ? 2.5 : 0.8
    return !d.lost
  }

  /**
   * One step toward a spot; true when within `near` of it. Straight on while nothing stands between, else by a way round.
   * What no map shows (a tree, a boulder) he passes on one side, then the other, each time a little wider. At the very
   * last he goes straight through: a general who is stuck behind a hut is worse than one seen squeezing past it.
   */
  function go(m: Mate, d: Mind, tx: number, tz: number, near: number, speed: number, dt: number): boolean {
    let dx = tx - m.x, dz = tz - m.z, l = Math.hypot(dx, dz)
    if (l <= near) { halt(m, dt); d.fail = 0; d.ghost = 0; d.detour = 0; d.lag = 0; d.lost = false; d.path.length = 0; return true }
    if (Math.hypot(tx - d.gx, tz - d.gz) > 3) { d.gx = tx; d.gz = tz; d.best = l; d.idle = 0; d.winT = Math.min(d.winT, 0.4) }

    // far behind and out of the player's sight he makes up for it unseen
    const { self } = s, unseen = Math.hypot(m.x - self.x, m.z - self.z) > SIGHT
    d.lag = unseen && l > SIGHT * 0.8 ? d.lag + dt : Math.max(0, d.lag - dt * 2)
    if (d.lag > 4) speed *= 2

    d.winT += dt; d.routeT -= dt
    if (d.winT >= 0.5) {
      const moved = Math.hypot(m.x - d.winX, m.z - d.winZ)
      if (d.path.length || l < d.best - 0.2) { d.best = l; d.idle = 0; if (d.detour <= 0 && moved > speed * d.winT * 0.5) d.fail = Math.max(0, d.fail - 1) } else d.idle += d.winT
      if (d.ghost <= 0 && d.routeT <= 0) {
        if (d.path.length ? Math.hypot(tx - d.px, tz - d.pz) > 5 : !clear(m.x, m.z, tx, tz, 24)) { if (!route(m, d, tx, tz)) d.fail++ } else if (!d.path.length) d.lost = false
      }
      if (d.ghost <= 0 && (moved < speed * d.winT * 0.35 || d.idle > 2.5)) {
        d.fail++; d.idle = 1; d.side = d.side > 0 ? -1 : 1
        d.detour = 0.4 + d.fail * 0.25
      }
      if (d.ghost <= 0 && (d.fail > 7 || (unseen && (d.fail > 3 || d.lag > 9)))) { d.ghost = 1; d.fail = 0; d.detour = 0; d.path.length = 0 }
      d.winT = 0; d.winX = m.x; d.winZ = m.z
    }

    if (d.path.length && d.ghost <= 0) {
      const { grid } = w, p = d.path
      // corners are cut as soon as the next one can be seen
      if (d.pi < p.length - 1 && clear(m.x, m.z, grid.wx(p[d.pi + 1] % N), grid.wz((p[d.pi + 1] / N) | 0), 30)) d.pi++
      dx = grid.wx(p[d.pi] % N) - m.x; dz = grid.wz((p[d.pi] / N) | 0) - m.z
      const q = Math.hypot(dx, dz)
      if (q < 0.4) { if (++d.pi >= p.length) p.length = 0; dx = tx - m.x; dz = tz - m.z } else l = q
    }
    let ux = dx / l, uz = dz / l
    if (d.detour > 0 && d.ghost <= 0) {
      d.detour -= dt
      const a = 1.45 * d.side, c = Math.cos(a), q = Math.sin(a), px = ux
      ux = ux * c + uz * q; uz = uz * c - px * q
    }
    const st = Math.min(speed * dt, l), ox = m.x, oz = m.z
    if (d.ghost > 0) {
      m.x += ux * st; m.z += uz * st
      d.ghost -= dt
      if (d.ghost <= 0 && !freeAt(m.x, m.z)) d.ghost = 0.1
    } else w.grid.walk(m, ux * st, uz * st, 0.5)
    const mx = m.x - ox, mz = m.z - oz, mv = Math.hypot(mx, mz)
    if (mv > st * 0.2) turn(m, Math.atan2(mx, mz), dt)
    m.speed = damp(m.speed, mv / dt, 14, dt)
    return false
  }
  /** For places to stand: near enough is good enough when a hut has been put on the very spot. He sets off again only when it has moved a little. */
  function settle(m: Mate, d: Mind, x: number, z: number, speed: number, dt: number, loose = 1.6): boolean {
    const l = Math.hypot(x - m.x, z - m.z)
    if (!d.going && l > loose) d.going = true
    if (d.going && (l < 0.35 || (l < 4.5 && d.fail >= 2) || go(m, d, x, z, 0.3, speed * clamp(l / 1.4, 0.45, 1), dt))) { d.going = false; d.fail = 0; d.detour = 0 }
    if (d.going) return false
    halt(m, dt)
    return true
  }
  const pace = (m: Mate) => stat(m, 'chay', HERO[m.id].base.speed)

  // ---------------------------------------------------------------- fighting

  const WEIGHT = FOES.map(k => isBoss(k) ? 7 : k === 'xacKhong' ? 5 : k === 'xe' || k === 'nem' ? 2.5 : k === 'khien' || k === 'xacGiap' || k === 'phap' ? 1.6 : 1)
  let sum = 0
  const add = (r: number) => { if (foes.act[r] !== DO.rut) sum += WEIGHT[foes.kind[r]] }
  /** how much of the enemy stands in a circle, counted in foot soldiers */
  function weigh(x: number, z: number, r: number) { sum = 0; w.army.each(x, z, r, add); return sum }

  // the look round for a foe; one function for all, so that nothing is made anew on each look
  let who: Mate = mates[0], mine: Mind = minds[0], bestS = 0, bestR = -1, cx = 0, cz = 0
  const judge = (r: number) => {
    const id = foes.id[r]
    if (id === mine.bad || foes.hp[r] <= 0) return
    const x = foes.x[r], z = foes.z[r], k = foes.kind[r]
    let c = Math.hypot(x - who.x, z - who.z) + Math.hypot(x - cx, z - cz) * 0.35 - WEIGHT[k] * 0.7
    if (id === mine.foe) c -= 1.5
    if (foes.act[r] === DO.rut) c += 9
    // two generals on one man are one too many, unless he is a general himself
    if (WEIGHT[k] < 5) for (let i = 0; i < out.length; i++) {
      const o = minds[at[out[i].id]]
      if (o === mine || o.foe < 0) continue
      if (o.foe === id) c += 6
      else if (Math.hypot(x - o.gx, z - o.gz) < 2.5) c += 2
    }
    if (c < bestS) { bestS = c; bestR = r }
  }

  /** true while there is somebody to fight */
  function fight(m: Mate, d: Mind, dt: number): boolean {
    const { base, way } = HERO[m.id], far = way === 'xa'
    const leash = LEASH[m.order]
    if (m.order === 'theo') { const h = chief(m); cx = h.x; cz = h.z } else if (m.order === 'giu') { cx = m.postX; cz = m.postZ } else cx = cz = 0
    const range = stat(m, 'tam', base.range), off = Math.hypot(m.x - cx, m.z - cz)
    d.badT -= dt
    if (d.badT <= 0) d.bad = -1
    // too far out: home first, he may look round again once he is back in the middle of things
    if (off > leash + (far ? 3 : 5)) { d.foe = -1; d.look = 0; return false }

    d.look -= dt
    d.shut -= dt
    if (d.shut > 0) return false
    let r = d.foe >= 0 ? w.army.row(d.foe) : -1
    if (r < 0 || d.look <= 0) {
      d.look = 0.45 + d.i % 5 * 0.03
      who = m; mine = d; bestS = Infinity; bestR = -1
      w.army.each(cx, cz, far ? Math.max(leash, range) : leash, judge)
      r = bestR; d.foe = r < 0 ? -1 : foes.id[r]
    }
    if (r < 0) return false

    d.think -= dt
    if (m.cd <= 0 && d.think <= 0) { d.think = 0.5; if (wise(m, d)) cast(m, d, aimX, aimZ) }

    const fx = foes.x[r], fz = foes.z[r], fr = FOE[FOES[foes.kind[r]]].r, dx = fx - m.x, dz = fz - m.z, l = Math.hypot(dx, dz) || 1e-3
    const reach = far ? range : range + fr * 0.8, speed = pace(m)
    if (l > reach) {
      go(m, d, fx, fz, far ? range * 0.85 : reach * 0.85, speed, dt)
      // behind a wall or across the water: somebody else, then
      if (d.fail >= 3 || d.lost || d.path.length * CELL > leash * 2.5) {
        if (d.lost) d.shut = 1.5
        d.bad = d.foe; d.badT = 4; d.foe = -1; d.fail = 0; d.detour = 0; d.lost = false; d.path.length = 0
      }
      return true
    }
    d.gx = fx; d.gz = fz; d.fail = 0; d.detour = 0; d.path.length = 0
    turn(m, Math.atan2(dx, dz), dt)
    const close = far ? w.army.nearest(m.x, m.z, 4.5) : -1
    if (close >= 0) {
      // a step back, with the eyes on the foe and not further than the leash
      const bx = m.x - foes.x[close], bz = m.z - foes.z[close], b = Math.hypot(bx, bz) || 1e-3, k = 0.05 * Math.max(0, off - leash * 0.5)
      let ux = bx / b + (cx - m.x) / (off || 1) * k * 4, uz = bz / b + (cz - m.z) / (off || 1) * k * 4
      const u = Math.hypot(ux, uz) || 1, ox = m.x, oz = m.z
      ux /= u; uz /= u
      w.grid.walk(m, ux * speed * 0.7 * dt, uz * speed * 0.7 * dt, 0.5)
      m.speed = damp(m.speed, Math.hypot(m.x - ox, m.z - oz) / dt, 14, dt)
    } else halt(m, dt)

    if (d.gap > 0 || Math.abs(wrapAngle(Math.atan2(dx, dz) - m.face)) > 0.6) return true
    d.gap = 1 / Math.max(0.1, stat(m, 'tocDo', base.rate) * w.fire.zeal(m.x, m.z))
    m.hitT = 0
    const dead = isDead(FOES[foes.kind[r]]), crit = stat(m, 'chiMang', 0.05)
    let dmg = stat(m, 'satThuong', base.dmg) * might(m)
    if (dead) dmg *= stat(m, 'diet', 1)
    if (far) w.fire.shoot({ kind: SHOT[m.id] ?? 'no', x: m.x + dx / l * 0.6, y: m.y + 1.35, z: m.z + dz / l * 0.6, row: r, dmg, crit, pierce: Math.round(stat(m, 'xuyen', 0)), r: stat(m, 'no', 0) || undefined, mine: false })
    else {
      if (w.rng.chance(crit)) dmg *= 2
      w.say({ t: 'chem', who: m.id, x: m.x, y: m.y, z: m.z, face: m.face, r: range })
      // the spear reaches through a file, shorter weapons sweep the front
      if (base.range >= 2.4) w.army.lance(m.x, m.z, dx / l, dz / l, reach + 0.4, 0.9, dmg, 'guom', false, 0.8)
      else w.army.blast(m.x + dx / l * range * 0.6, m.z + dz / l * range * 0.6, range * 0.62 + 0.3, dmg, 'guom', false, 0.7)
    }
    return true
  }

  // ---------------------------------------------------------------- skills

  let aimX = 0, aimZ = 0, step = 1, seen = 0
  let spot = 0, spotR = 1
  /** of a few taken from the crowd, the one with most others round him */
  const sample = (r: number) => {
    if (seen++ % step) return
    const x = foes.x[r], z = foes.z[r], keep = sum
    const n = weigh(x, z, spotR)
    sum = keep
    if (n > spot) { spot = n; aimX = x; aimZ = z }
  }
  function crowd(m: Mate, within: number, r: number) {
    const n = w.army.count(m.x, m.z, within)
    seen = 0; step = Math.max(1, Math.ceil(n / 7)); spot = 0; spotR = r
    if (n) w.army.each(m.x, m.z, within, sample)
    return spot
  }
  const hurtBad = (hp: number, max: number) => hp < max * 0.6

  /** Is it worth it now, and toward where (aimX, aimZ)? */
  function wise(m: Mate, d: Mind): boolean {
    const k = d.skill, { self } = s
    aimX = m.x + Math.sin(m.face) * 4; aimZ = m.z + Math.cos(m.face) * 4
    switch (k.move) {
      case 'mua': case 'lua': return crowd(m, k.len || 14, k.r) >= 5
      case 'quay': case 'giam': return weigh(m.x, m.z, k.r) >= 5
      case 'khieu': return m.hp > m.maxHp * 0.35 && weigh(m.x, m.z, k.r) >= 5
      case 'hich': return weigh(m.x, m.z, 14) >= 8
      case 'goi': return crowd(m, 15, 4) >= 3 && weigh(m.x, m.z, 15) >= 8
      case 'coc': return crowd(m, 13, 4) >= 5 && Math.hypot(aimX - m.x, aimZ - m.z) > 3
      case 'chua': {
        if (self.down <= 0 && Math.hypot(self.x - m.x, self.z - m.z) < k.r && hurtBad(self.hp, self.maxHp)) return true
        let n = 0
        for (const o of out) if (Math.hypot(o.x - m.x, o.z - m.z) < k.r && hurtBad(o.hp, o.maxHp)) n++
        for (const b of s.works) if (!b.ruined && b.hp < b.maxHp * 0.5 && Math.hypot(b.x - m.x, b.z - m.z) < k.r) n += 0.5
        return n >= 1
      }
      case 'lao': case 'xuyen': case 'song': {
        if (crowd(m, Math.max(6, k.len), Math.max(2.2, k.r)) < 3) return false
        const dx = aimX - m.x, dz = aimZ - m.z, l = Math.hypot(dx, dz) || 1, wide = k.r + 0.6, n = clamp(Math.floor(k.len / (wide * 2)), 1, 6)
        // he does not charge away from whom he guards
        if (k.move === 'lao' && Math.hypot(m.x + dx / l * k.len - cx, m.z + dz / l * k.len - cz) > LEASH[m.order] + 5) return false
        let all = 0
        for (let i = 0; i < n; i++) { const q = (i + 0.5) / n * k.len; all += weigh(m.x + dx / l * q, m.z + dz / l * q, wide) }
        return all >= 5
      }
    }
  }

  function cast(m: Mate, d: Mind, x: number, z: number) {
    sums(m, d)
    const k = d.skill
    let dx = x - m.x, dz = z - m.z
    const l = Math.hypot(dx, dz), most = Math.max(k.len, 16)
    if (l < 0.1) { dx = Math.sin(m.face); dz = Math.cos(m.face) } else { dx /= l; dz /= l }
    const tx = m.x + dx * clamp(l, 0.1, most), tz = m.z + dz * clamp(l, 0.1, most)
    m.face = Math.atan2(dx, dz)
    m.cd = k.cd; m.skillT = 0; d.gap = Math.max(d.gap, 0.5)
    if (k.move === 'khieu') d.guard = k.dur
    if (k.move === 'lao') { d.dash = k.len; d.dashX = dx; d.dashZ = dz }
    w.say({ t: 'chieu', who: m.id, skill: k, x: m.x, y: m.y, z: m.z, dx, dz })
    w.fire.cast(m.id, k, m.x, m.z, tx, tz, might(m) * stat(m, 'satThuong', 1))
    if (w.rng.chance(0.6)) speak(m, one(HERO[m.id].say.chieu))
  }

  // ---------------------------------------------------------------- bodies

  function drop(m: Mate, d: Mind) {
    for (const b of d.load) w.dead.drop(b, m.x, m.z)
    d.load.length = 0; d.want = null
  }
  /** where to bring them: the nearest pyre, or the sacred fire as long as there is none */
  function pyre(x: number, z: number): Work | null {
    let best: Work | null = null, bd = Infinity
    for (const b of s.works) {
      if (b.ruined || (b.kind !== 'thieu' && b.kind !== 'loi')) continue
      const q = Math.hypot(b.x - x, b.z - z) + (b.kind === 'loi' ? 999 : 0)
      if (q < bd) { bd = q; best = b }
    }
    return best
  }
  /** At dusk everybody carries. True while he is at it. */
  function haul(m: Mate, d: Mind, dt: number): boolean {
    const dusk = s.phase === 'chieu'
    // at nightfall everything is put down by force
    if (d.load.length && d.load[0].by !== 3) d.load.length = 0
    if (!d.load.length && (!dusk || !s.bodies.length)) { d.want = null; return false }
    const fire = pyre(m.x, m.z)
    if (!fire) { if (d.load.length) drop(m, d); return false }
    const room = Math.max(1, Math.floor(stat(m, 'vac', 1))), speed = pace(m)
    if (dusk && d.load.length < room) {
      if (d.want && d.want.by !== 0) d.want = null
      d.seek -= dt
      if (!d.want && d.seek <= 0) {
        d.seek = 0.4
        // a second one only when it lies close by
        const home = m.order === 'theo' ? chief(m) : null, hx = home ? home.x : m.order === 'giu' ? m.postX : 0, hz = home ? home.z : m.order === 'giu' ? m.postZ : 0
        const wide = d.load.length ? 7 : m.order === 'lam' ? 70 : m.order === 'giu' ? 40 : 26
        let bs = Infinity
        for (const b of s.bodies) {
          if (b.by !== 0) continue
          const q = Math.hypot(b.x - m.x, b.z - m.z)
          if (q >= bs || (d.load.length ? q : Math.hypot(b.x - hx, b.z - hz)) > wide || minds.some(o => o !== d && o.want === b)) continue
          bs = q; d.want = b
        }
      }
      const b = d.want
      if (b) {
        if (go(m, d, b.x, b.z, 1.1, speed, dt)) {
          d.want = null
          if (s.bodies.includes(b)) { w.dead.take(b, 3); if (b.by === 3) d.load.push(b) }
        } else if (d.lost || d.fail >= 5) { d.want = null; d.seek = 5; d.fail = 0; d.detour = 0; d.lost = false; d.path.length = 0 }
        bear(m, d)
        return true
      }
    }
    if (!d.load.length) return false
    if (go(m, d, fire.x, fire.z, fire.kind === 'loi' ? 7.4 : WORK.thieu.w + 1.2, speed * 0.85, dt)) {
      w.dead.burn(d.load.map(b => b.id), fire.x, fire.z)
      d.load.length = 0; d.seek = 0
    } else bear(m, d)
    return true
  }
  /** what he carries goes where he goes; the view puts it on his shoulder */
  function bear(m: Mate, d: Mind) { for (let i = 0; i < d.load.length; i++) { const b = d.load[i]; b.x = m.x; b.z = m.z; b.y = m.y; b.face = m.face } }

  // ---------------------------------------------------------------- peace

  function follow(m: Mate, d: Mind, dt: number) {
    const self = chief(m), mine = line.filter(q => chief(mates[at[q]]) === self), i = mine.indexOf(m.id), n = mine.length, trail = trails[self.who]?.a ?? self.face
    const a = trail + Math.PI + (i - (n - 1) / 2) * 0.95, r = (self.mount ? 3.9 : 2.9) + (i % 2) * (self.mount ? 1.2 : 0.6)
    const x = self.x + Math.sin(a) * r, z = self.z + Math.cos(a) * r, l = Math.hypot(x - m.x, z - m.z)
    // whoever falls back runs a little faster than the one he follows
    const own = pace(m), speed = l > 3 ? Math.max(own, self.speed * 1.12) * clamp(0.9 + l * 0.03, 1, 1.4) : own
    if (settle(m, d, x, z, speed, dt, self.speed > 0.5 ? 0.8 : 1.8)) turn(m, trail, dt * 0.3)
  }
  function hold(m: Mate, d: Mind, x: number, z: number, dt: number) {
    if (settle(m, d, x, z, pace(m), dt)) turn(m, Math.hypot(x, z) < 6 ? 0 : Math.atan2(x, z), dt * 0.3)
  }
  /** From one building to the next, a while at each. When there is fighting he stays by the fire. */
  function toil(m: Mate, d: Mind, dt: number) {
    if (s.phase !== 'sang' && s.phase !== 'chieu') return hold(m, d, homeX(d.i), homeZ(d.i), dt)
    d.stay -= dt
    if (d.stay <= 0) {
      d.stay = w.rng.range(9, 16); d.sx = homeX(d.i); d.sz = homeZ(d.i); d.going = true
      for (let i = 0; i < 6 && s.works.length; i++) {
        const b = w.rng.pick(s.works), info = WORK[b.kind]
        if (b.ruined || info.flat || info.line || b.kind === 'loi' || Math.hypot(b.x, b.z) > 60) continue
        const half = (b.turn % 2 ? info.w : info.d) + 1.1
        if (!free(cell(b.x, b.z + half))) continue
        d.sx = b.x; d.sz = b.z + half
        break
      }
    }
    if (settle(m, d, d.sx, d.sz, pace(m) * 0.75, dt)) turn(m, Math.PI, dt * 0.4)
  }

  // ---------------------------------------------------------------- every step

  function heal(m: Mate, d: Mind, dt: number) {
    if (m.hp >= m.maxHp) return
    let up = val(d, 'hoiMau', 0)
    if (m.hurtT > 6) {
      up += m.maxHp * 0.012
      for (const b of s.works) if (b.kind === 'mieu' && !b.ruined && Math.hypot(b.x - m.x, b.z - m.z) < (WORK.mieu.reach?.[b.level - 1] ?? 9) || b.kind === 'don' && !b.ruined && Math.hypot(b.x - m.x, b.z - m.z) < 16) { up += m.maxHp * (0.02 + 0.015 * b.level); break }
    }
    m.hp = Math.min(m.maxHp, m.hp + up * dt)
  }

  function act(m: Mate, d: Mind, dt: number) {
    sums(m, d)
    m.cd = Math.max(0, m.cd - dt)
    d.gap -= dt; d.guard -= dt
    heal(m, d, dt)
    if (d.dash > 0) {
      const st = Math.min(d.dash, 26 * dt), ox = m.x, oz = m.z
      w.grid.walk(m, d.dashX * st, d.dashZ * st, 0.5)
      d.dash = Math.hypot(m.x - ox, m.z - oz) < st * 0.3 ? 0 : d.dash - st
      m.speed = 12
      return
    }
    const over = s.phase === 'rangDong' || s.phase === 'thang' || s.phase === 'thua'
    // whoever rides along rides on
    if (foes.n > 0 && !over && !(m.order === 'theo' && chief(m).mount === 'ngua' && Math.hypot(chief(m).x - m.x, chief(m).z - m.z) > 3)) {
      // hands full: only somebody very close makes him put the load down
      if (!d.load.length || w.army.nearest(m.x, m.z, 5) >= 0) {
        if (fight(m, d, dt)) { if (d.load.length || d.want) drop(m, d); d.going = true; return }
      }
    } else d.foe = -1
    if (haul(m, d, dt)) { d.going = true; return }
    if (m.order === 'theo') follow(m, d, dt)
    else if (m.order === 'giu') hold(m, d, m.postX, m.postZ, dt)
    else toil(m, d, dt)
  }

  /** nobody stands on anybody's feet, and the chieftain always has the way */
  function space(dt: number) {
    const k = Math.min(1, 9 * dt)
    for (let i = 0; i < out.length; i++) {
      const a = out[i]
      if (minds[at[a.id]].boat) continue
      const self = w.close(a.x, a.z)
      let dx = a.x - self.x, dz = a.z - self.z, l = Math.hypot(dx, dz)
      if (l < 1.25) {
        if (l < 0.01) { dx = Math.sin(i * 2.4 + 1); dz = Math.cos(i * 2.4 + 1); l = 1 }
        const q = (1.25 - Math.min(l, 1.25) + 0.05) * k / l
        w.grid.walk(a, dx * q, dz * q, 0.5)
      }
      for (let j = i + 1; j < out.length; j++) {
        const b = out[j]
        dx = a.x - b.x; dz = a.z - b.z; l = Math.hypot(dx, dz)
        if (l > 1.3) continue
        if (l < 0.01) { dx = Math.sin(i + j * 2.4); dz = Math.cos(i + j * 2.4); l = 1 }
        const q = (1.3 - Math.min(l, 1.3)) * 0.5 * k / l
        w.grid.walk(a, dx * q, dz * q, 0.5); w.grid.walk(b, -dx * q, -dz * q, 0.5)
      }
    }
  }

  /** In the boat with him: everybody has his place, and nobody walks. True while he is in it. */
  function sail(m: Mate, d: Mind, dt: number): boolean {
    const self = chief(m), far = Math.hypot(self.x - m.x, self.z - m.z)
    const in_ = m.state === 'theo' && m.order === 'theo' && self.mount === 'thuyen' && (d.boat || far < 60)
    if (!in_) {
      if (d.boat) { d.boat = false; d.going = false; m.x = self.x; m.z = self.z; const a = self.face + (d.i % 2 ? 1 : -1) * 0.9; w.grid.walk(m, Math.sin(a) * 1.6, Math.cos(a) * 1.6, 0.5); m.y = ground(m.x, m.z) }
      return false
    }
    if (!d.boat) { d.boat = true; if (d.load.length || d.want) drop(m, d); d.foe = -1; d.dash = 0 }
    sums(m, d); m.cd = Math.max(0, m.cd - dt); heal(m, d, dt)
    const k = line.filter(q => chief(mates[at[q]]) === self).indexOf(m.id), o = 2.55 - k * 0.95, side = k % 2 ? 0.2 : -0.2, sn = Math.sin(self.face), cs = Math.cos(self.face)
    m.x = self.x + sn * o + cs * side; m.z = self.z + cs * o - sn * side; m.y = self.y; m.face = self.face; m.speed = 0
    return true
  }

  function tick(dt: number) {
    hush -= dt; slow -= dt
    for (let i = 0; i < w.crew.length; i++) {
      const p = w.crew[i].self, q = (trails[i] ??= { a: p.face, x: p.x, z: p.z }), mx = p.x - q.x, mz = p.z - q.z
      if (Math.hypot(mx, mz) > 0.6 * dt) { q.a = wrapAngle(q.a + wrapAngle(Math.atan2(mx, mz) - q.a) * (1 - Math.exp(-5 * dt))); q.x = p.x; q.z = p.z }
    }
    muster()
    if (slow <= 0) { slow = 0.5; seats(); for (const m of mates) if (ours(m)) health(m) }
    // on a full field not every fall is told, so whoever asks for any foe at all goes by the count
    const fell = s.killed - felled
    felled = s.killed
    if (fell > 0) for (const m of mates) if (m.state === 'gap') { const q = HERO[m.id].wish; if (q.t === 'diet' && !q.foe) toward(m, fell) }

    for (let i = 0; i < mates.length; i++) {
      const m = mates[i], d = minds[i]
      m.hitT += dt; m.hurtT += dt; m.skillT += dt
      if (sail(m, d, dt)) continue
      if (m.state === 'theo') act(m, d, dt)
      else if (m.state === 'nga') {
        // he lies for a moment, then he is carried to the fire
        if (m.hurtT > 2) settle(m, d, homeX(i), homeZ(i), 4.2, dt)
        else halt(m, dt)
      } else {
        const self = w.close(m.x, m.z), near = Math.hypot(self.x - m.x, self.z - m.z) < 8, c = land.camps[d.camp]
        m.speed = 0
        turn(m, near ? Math.atan2(self.x - m.x, self.z - m.z) : c ? c.yaw : 0, dt * 0.35)
        continue
      }
      m.y = damp(m.y, ground(m.x, m.z), 14, dt)
    }
    space(dt)

    // by night, when it is quiet, somebody speaks
    if (s.phase === 'dem' && out.length && (chat -= dt) <= 0) {
      chat = w.rng.range(24, 40)
      const m = anyone()
      if (m && minds[at[m.id]].foe < 0) speak(m, one(HERO[m.id].say.dem))
    }
  }

  function on(e: Ev) {
    if (e.t === 'pha') {
      const held = phase === 'giac' && (e.phase === 'chieu' || e.phase === 'dem' || e.phase === 'thang' || e.phase === 'rangDong')
      phase = e.phase
      if (held) {
        for (const m of mates) if (m.state === 'gap' && HERO[m.id].wish.t === 'giu') toward(m, 1)
        const m = anyone()
        if (m) speak(m, one(HERO[m.id].say.thang))
      }
      if (e.phase === 'dem') {
        chat = 6
        // a night without a single one rising is a lesson for everybody
        if (s.report.quiet) for (const m of mates) if (m.state === 'theo') earn(m, minds[at[m.id]], QUIET_XP * s.day / 2)
      }
      return
    }
    if (e.t !== 'chet' && e.t !== 'xay' && e.t !== 'xacThieu' && e.t !== 'lenCap') return
    for (let i = 0; i < mates.length; i++) {
      const m = mates[i]
      if (m.state !== 'gap') continue
      const wish = HERO[m.id].wish
      if (m.done >= wish.n) continue
      if (e.t === 'chet') { if (wish.t === 'diet' && wish.foe && (wish.foe === e.kind || (wish.foe === 'xac' && isDead(e.kind)))) toward(m, 1) }
      else if (e.t === 'xacThieu') { if (wish.t === 'gomXac') toward(m, e.n) }
      else standing(m)
    }
  }

  function hurt(id: HeroId, dmg: number, _x: number, _z: number) {
    const m = mates[at[id]], d = minds[at[id]]
    if (m.state !== 'theo') return
    dmg *= 1 - clamp(stat(m, 'giap', HERO[id].base.armor), 0, 0.8)
    if (d.guard > 0) dmg *= 0.4
    m.hp -= dmg; m.hurtT = 0
    if (m.hp > 0) return
    m.hp = 0; m.state = 'nga'
    drop(m, d)
    d.foe = -1; d.dash = 0; d.guard = 0; d.going = true
    muster()
    w.say({ t: 'ngaTuong', hero: id, x: m.x, y: m.y, z: m.z })
    speak(m, HERO[id].say.nga, true)
  }

  function dawn() {
    for (const m of mates) {
      if (!ours(m)) continue
      const d = minds[at[m.id]]
      if (m.state === 'nga') {
        m.state = 'theo'
        if (Math.hypot(m.x, m.z) > RING + 6) { m.x = homeX(d.i); m.z = homeZ(d.i); m.y = ground(m.x, m.z) }
      }
      health(m)
      m.hp = m.maxHp; m.cd = 0; d.foe = -1; d.fail = 0
    }
    muster()
  }

  return {
    mate: id => mates[at[id]],
    field: () => out,
    talk, order, learn, train, hurt, on, dawn,
    stat: (id, k, base) => stat(mates[at[id]], k, base),
    skill(id) { const m = mates[at[id]], d = minds[at[id]]; sums(m, d); return d.skill },
    xp(n, x, z) {
      // what is taught in the village is taught to everybody
      n *= w.best('kinhNghiem', 1)
      let k = 0
      for (const m of out) if (Math.hypot(m.x - x, m.z - z) < SHARE) k++
      for (const m of out) if (Math.hypot(m.x - x, m.z - z) < SHARE) earn(m, minds[at[m.id]], n / k * stat(m, 'kinhNghiem', 1))
    },
    step: tick,
  }
}
