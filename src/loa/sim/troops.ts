/**
 * Our own soldiers: a camp trains them one after the other, then each walks behind his general, or behind the chieftain,
 * and does what those of his kind can do. Whoever has nobody to follow just now stands before the camp and guards it.
 * The names and numbers of the kinds are in core/troops.ts.
 */
import { wrapAngle } from '../../core/math.ts'
import { FOE, WORK } from '../core/data.ts'
import { BEDS, DRILL, LINE, MOST_TROOPS, TROOP, type Troop, type TroopId, type TroopInfo } from '../core/troops.ts'
import { CELL, FOES, WATER, isDead } from '../core/types.ts'
import type { Stat, Troops, Work, World } from '../core/types.ts'
import type { Ranks } from './army.ts'
import { gait, makeWalk, type Gait } from './walk.ts'

/** how far they go for a fight from whom they follow, and from the camp; farther than this from him they have lost him */
const LEASH = 11, GUARD = 17, LOST = 70
/** each level of the general, or of the chieftain, makes his men so much stronger; and this share of what he has learnt is theirs */
const GROW = 0.05, SHARE = 0.6
/** a great move of their general fires them up: how long, how much faster */
const FIRED = 5, FIRE = 1.3
/** health a second, as a share: in the camp, elsewhere after a quiet while */
const REST = 0.05, MEND = 0.015
/** ways looked for in one step, so that a whole troop at a closed gate does not stop the clock */
const WAYS = 2
/** soldiers' blows told in one step; the others are seen and not heard */
const TOLD = 5

interface Mind extends Gait {
  t: Troop
  /** the foe he is after, seconds until he looks round again, until his next blow, until his own art is ready */
  foe: number; look: number; gap: number; art: number
  /** seconds he has been running; comrades of his kind about him; somebody beats a drum near by; his general is near */
  run: number; mates: number; drum: boolean; near: boolean
  /** nothing to get at for so long */
  shut: number
}
/** what a kind is worth today */
export interface Might { hp: number; dmg: number; rate: number; range: number; speed: number; armor: number; crit: number; pierce: number; heal: number; diet: number }

interface Lead { x: number; z: number; /** where his men stand, seen from him */ ux: number; uz: number; speed: number; off: number; rides: boolean; moving: boolean; fired: boolean }

export function makeTroops(w: World): Troops {
  const { s, land } = w, ways = { left: WAYS }, { go, settle, turn, halt } = makeWalk(w, ways), f = s.foes
  const list = (s.troops ??= [])
  let minds: Mind[] = [], nextId = list.reduce((a, t) => Math.max(a, t.id + 1), 1)
  const bySeat: (Troop | undefined)[] = []
  const mind = (t: Troop): Mind => ({ ...gait(t.id, t.x, t.z), t, foe: -1, look: (t.id % 7) * 0.05, gap: 0, art: 1, run: 0, mates: 0, drum: false, near: false, shut: 0 })
  for (const t of list) { bySeat[t.seat] = t; minds.push(mind(t)) }

  // ---------------------------------------------------------------- the camps

  const camps = () => s.works.filter(b => b.kind === 'binh' && !b.ruined)
  const beds = () => { let n = 0; for (const b of s.works) if (b.kind === 'binh' && !b.ruined) n += BEDS[b.level - 1]; return n }
  const used = () => { let n = 0; for (const t of list) n += TROOP[t.of].room; for (const b of s.works) for (const k of b.q ?? []) n += TROOP[k].room; return n }
  /** his general is one of us */
  const may = (of: TroopId) => { if (of === 'vua') return true; const m = w.band.mate(of); return m.state === 'theo' || m.state === 'nga' }
  const refuse = (why: 'thieu' | 'day' | 'khac') => { w.say({ t: 'khong', why }); return false }

  const recruit: Troops['recruit'] = (id, of, n) => {
    const b = w.town.get(id), i = TROOP[of]
    if (!b || !i || b.kind !== 'binh' || b.ruined || s.phase === 'thua' || s.phase === 'thang') return refuse('khac')
    const q = (b.q ??= [])
    if (n < 0) {
      const k = q.lastIndexOf(of)
      if (k < 0) return refuse('khac')
      q.splice(k, 1)
      if (!k) b.qt = 0
      for (const r in i.cost) w.town.gain(r as 'lua', i.cost[r as 'lua']!)
      return true
    }
    if (!may(of)) return refuse('khac')
    if (q.length >= LINE || used() + i.room > beds() || list.length + q.length >= MOST_TROOPS) return refuse('day')
    if (!w.town.pay(i.cost)) return refuse('thieu')
    if (!q.length) b.qt = 0
    q.push(of)
    return true
  }

  /** before the gate of the camp, in rows; without a camp round the fire */
  const homes: Work[] = []
  const spot = { x: 0, z: 0, face: 0 }
  const home = (t: Troop, k: number) => {
    const b = homes.length ? homes[t.id % homes.length] : null
    if (!b) { const a = k * 2.4; spot.x = Math.sin(a) * (10 + k * 0.12); spot.z = Math.cos(a) * (10 + k * 0.12); spot.face = a; return spot }
    const yaw = (-b.turn * Math.PI) / 2, sn = Math.sin(yaw), cs = Math.cos(yaw), wide = TROOP[t.of].room > 1 ? 2.2 : 1, row = Math.floor(k / 8), x = ((k % 8) - 3.5) * 1.35 * wide, z = (WORK.binh.d * CELL) / 2 + 2.2 + row * 1.5 * wide
    spot.x = b.x + x * cs + z * sn; spot.z = b.z - x * sn + z * cs; spot.face = yaw
    return spot
  }

  const seat = () => { for (let i = 0; i < MOST_TROOPS; i++) if (!bySeat[i]) return i; return -1 }
  const enlist = (of: TroopId, b: Work) => {
    const k = seat()
    if (k < 0) return
    const m = might(of), yaw = (-b.turn * Math.PI) / 2, d = (WORK.binh.d * CELL) / 2 + 0.7, x = b.x + Math.sin(yaw) * d, z = b.z + Math.cos(yaw) * d
    const t: Troop = { id: nextId++, seat: k, of, x, y: ground(x, z), z, face: yaw, speed: 0, hp: m.hp, maxHp: m.hp, age: 0, hitT: 9, hurtT: 9 }
    bySeat[k] = t; list.push(t); minds.push(mind(t))
    w.say({ t: 'linhMoi', of, x, y: t.y, z })
  }
  const ground = (x: number, z: number) => Math.max(land.y(x, z), WATER - 0.9)

  const train = (dt: number) => {
    for (const b of s.works) {
      if (b.kind !== 'binh' || !b.q?.length || b.ruined) continue
      b.qt = (b.qt ?? 0) + dt * DRILL[b.level - 1]
      if (b.qt < TROOP[b.q[0]].time) continue
      b.qt = 0
      enlist(b.q.shift()!, b)
    }
  }

  // ---------------------------------------------------------------- numbers: those of the kind, and what the general adds

  const known = new Map<TroopId, Might>()
  const might = (of: TroopId): Might => {
    const old = known.get(of)
    if (old) return old
    const i = TROOP[of], king = w.crew[0]
    const stat = (k: Stat, base: number) => (of === 'vua' ? king.me.stat(k, base) : w.band.stat(of, k, base)), share = (k: Stat) => 1 + (stat(k, 1) - 1) * SHARE
    const level = of === 'vua' ? king.self.level : w.band.mate(of).level, grow = (1 + GROW * (level - 1)) * (1 + (w.best('tuong', 1) - 1) * SHARE)
    const m: Might = {
      hp: Math.round(i.hp * grow * share('mau')), dmg: i.dmg * grow * share('satThuong'), rate: i.rate * share('tocDo'), range: i.range + (i.way === 'xa' ? stat('tam', 0) * SHARE : 0), speed: i.speed * share('chay'),
      armor: Math.min(0.7, i.armor + stat('giap', 0) * SHARE), crit: 0.04 + stat('chiMang', 0) * SHARE, pierce: i.way === 'xa' ? Math.round(stat('xuyen', 0) * SHARE) : 0, heal: stat('hoiMau', 0) * 0.3, diet: share('diet'),
    }
    known.set(of, m)
    return m
  }

  // ---------------------------------------------------------------- whom they follow

  const trail = { a: s.self.face, x: s.self.x, z: s.self.z }
  const leads = new Map<TroopId, Lead | null>()
  const lead = (of: TroopId): Lead | null => {
    const me = w.crew[0].self
    if (of === 'vua') {
      if (s.marks.giuTrai || me.mount === 'thuyen') return null
      return { x: me.x, z: me.z, ux: -Math.sin(trail.a), uz: -Math.cos(trail.a), speed: me.speed, off: 5, rides: me.mount === 'ngua', moving: me.speed > 0.5, fired: false }
    }
    const m = w.band.mate(of)
    if (m.state !== 'theo' || m.order === 'lam') return null
    const c = m.lead ? w.crew[m.lead]?.self ?? me : me, with_ = m.order === 'theo'
    if (with_ && c.mount === 'thuyen') return null
    // out from the chieftain through his general; at a post out toward where they come from
    let ux = with_ ? m.x - c.x : m.x, uz = with_ ? m.z - c.z : m.z
    const l = Math.hypot(ux, uz)
    if (l < (with_ ? 0.6 : 5)) { ux = Math.sin(m.face) * (with_ ? -1 : 1); uz = Math.cos(m.face) * (with_ ? -1 : 1) } else { ux /= l; uz /= l }
    return { x: m.x, z: m.z, ux, uz, speed: with_ ? Math.max(m.speed, c.speed) : m.speed, off: 1.9, rides: with_ && c.mount === 'ngua', moving: m.speed > 0.5, fired: m.skillT < FIRED }
  }

  // ---------------------------------------------------------------- fighting

  const ranks = () => w.army as Ranks
  let told = 0, fx = 0, fz = 0, fr = 0, fd = 0
  const scald = (r: number) => { f.burn[r] = Math.max(f.burn[r], fr); ranks().sear(r, fd) }

  const strike = (t: Troop, d: Mind, i: TroopInfo, m: Might, r: number, dx: number, dz: number, l: number, far: boolean) => {
    const A = ranks(), kind = FOES[f.kind[r]], ux = dx / l, uz = dz / l, reach = m.range + FOE[kind].r * 0.8, crit = w.rng.chance(m.crit)
    let dmg = m.dmg * w.fire.zeal(t.x, t.z)
    if (isDead(kind)) dmg *= m.diet
    switch (i.trait) {
      case 'dong': dmg *= 1 + i.k * Math.min(i.n, d.mates); break
      case 'dem': if (s.phase === 'dem' || isDead(kind)) dmg *= i.k; break
      case 'dau': if (f.hp[r] >= f.maxHp[r] * 0.999) dmg *= i.k; break
      case 'chu': if (d.near) dmg *= 1 + i.k; break
      case 'xong': if (d.run > 0.5) dmg *= i.k
    }
    t.hitT = 0
    if (far) {
      const y = t.y + 1.35, x = t.x + ux * 0.5, z = t.z + uz * 0.5, o = { kind: 'no' as const, x, y, z, dmg, mine: false }
      w.fire.shoot({ ...o, row: r, crit: m.crit, pierce: m.pierce + (i.trait === 'xuyen' ? i.n : 0) })
      // the others of the same draw go to either side of the first
      if (i.trait === 'bam') for (let k = 1; k < i.n; k++) { const a = Math.atan2(dx, dz) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.13; w.fire.shoot({ ...o, tx: t.x + Math.sin(a) * l, tz: t.z + Math.cos(a) * l }) }
      return
    }
    if (crit) dmg *= 2
    if (told < TOLD) { told++; w.say(i.trait === 'dot' ? { t: 'phunLua', x: t.x + ux * 0.7, y: t.y + 1.1, z: t.z + uz * 0.7, dx: ux, dz: uz, r: reach } : { t: 'chem', who: 'linh', x: t.x, y: t.y, z: t.z, face: t.face, r: i.trait === 'voi' ? i.n : m.range }) }
    switch (i.trait) {
      case 'giao': A.lance(t.x, t.z, ux, uz, reach + 0.4, 0.75, dmg, 'guom', false, 0.6); break
      case 'quet': A.blast(t.x, t.z, i.n, dmg, 'guom', false, 0.8); break
      case 'voi': A.blast(t.x + ux * 1.7, t.z + uz * 1.7, i.n, dmg, 'guom', false, i.k, 0.3); break
      case 'xo': A.blast(t.x + ux * m.range * 0.7, t.z + uz * m.range * 0.7, 1.2, dmg, 'guom', false, i.k); break
      case 'xong': if (d.run > 0.5) A.blast(t.x + ux * m.range * 0.7, t.z + uz * m.range * 0.7, 1.4, dmg, 'guom', false, 6); else A.hurt(r, dmg, 'guom', false, ux, uz, crit); break
      case 'dot': fx = t.x + ux * reach * 0.62; fz = t.z + uz * reach * 0.62; fr = i.k; fd = dmg; A.each(fx, fz, reach * 0.42, scald); break
      default:
        if (i.trait === 'choang') A.stun(r, i.k)
        if (i.trait === 'ghim') f.slow[r] = Math.max(f.slow[r], i.k)
        A.hurt(r, dmg, 'guom', false, ux, uz, crit)
    }
    d.run = 0
  }

  /** true while he has somebody to fight; `cx`, `cz` the middle of what he guards */
  const fight = (t: Troop, d: Mind, i: TroopInfo, m: Might, cx: number, cz: number, leash: number, speed: number, quick: number, dt: number): boolean => {
    const far = i.way === 'xa'
    d.look -= dt; d.shut -= dt
    if (d.shut > 0) return false
    let r = d.foe >= 0 ? w.army.row(d.foe) : -1
    if (r < 0 || d.look <= 0) {
      d.look = 0.4 + (t.id % 5) * 0.03
      r = w.army.nearest(t.x, t.z, far ? m.range : 9)
      if (r >= 0 && (Math.hypot(f.x[r] - cx, f.z[r] - cz) > leash + (far ? m.range : 3) || (!far && !w.grid.clearWay(t.x, t.z, f.x[r], f.z[r])))) r = -1
      d.foe = r < 0 ? -1 : f.id[r]
    }
    if (r < 0) return false
    const dx = f.x[r] - t.x, dz = f.z[r] - t.z, l = Math.hypot(dx, dz) || 1e-3, reach = m.range + (far ? 0 : FOE[FOES[f.kind[r]]].r * 0.8)
    if (l > reach) {
      go(t, d, f.x[r], f.z[r], reach * 0.85, speed * (i.trait === 'xong' ? 1.35 : 1), dt)
      d.run += dt
      if (d.fail >= 2 || d.lost || d.path.length > 7) { d.shut = 1.2; d.foe = -1; d.fail = 0; d.lost = false; d.detour = 0; d.path.length = 0 }
      return true
    }
    d.gx = f.x[r]; d.gz = f.z[r]; d.fail = 0; d.detour = 0; d.path.length = 0
    turn(t, Math.atan2(dx, dz), dt)
    halt(t, dt)
    if (d.gap > 0 || Math.abs(wrapAngle(Math.atan2(dx, dz) - t.face)) > 0.6) return true
    d.gap = 1 / (m.rate * quick)
    strike(t, d, i, m, r, dx, dz, l, far)
    return true
  }

  /** what those can do who do more than strike */
  const art = (t: Troop, d: Mind, i: TroopInfo, dt: number) => {
    if ((d.art -= dt) > 0) return
    if (i.trait === 'du') { d.art = i.k; if (w.army.nearest(t.x, t.z, i.n) >= 0) w.army.lure(t.x, t.z, i.n, i.k * 0.5) }
    else if (i.trait === 'chua') {
      d.art = i.k
      let best: { hp: number; maxHp: number; x: number; y: number; z: number } | null = null, low = 0.97
      const see = (o: { hp: number; maxHp: number; x: number; y: number; z: number }) => { const q = o.hp / o.maxHp; if (q > 0 && q < low && Math.hypot(o.x - t.x, o.z - t.z) < i.n) { low = q; best = o } }
      for (const o of list) see(o)
      for (const o of w.band.field()) see(o)
      for (const { self: o } of w.crew) if (!o.gone && o.down <= 0) see(o)
      const b = best as { hp: number; maxHp: number; x: number; y: number; z: number } | null
      if (b) { b.hp = Math.min(b.maxHp, b.hp + 12 + might(t.of).dmg * 2); w.say({ t: 'linhChua', x: b.x, y: b.y, z: b.z }) }
    } else d.art = 99
  }

  // ---------------------------------------------------------------- every step

  /** nobody stands on anybody's feet, and the chieftain always has the way */
  const space = (dt: number) => {
    const k = Math.min(1, 8 * dt)
    for (let i = 0; i < list.length; i++) {
      const a = list[i], ra = TROOP[a.of].room > 1 ? 1.5 : 0.52
      const self = w.close(a.x, a.z)
      let dx = a.x - self.x, dz = a.z - self.z, l = Math.hypot(dx, dz), e = ra + 0.75
      if (l < e) { if (l < 0.01) { dx = Math.sin(i * 2.4); dz = Math.cos(i * 2.4); l = 1 } const q = ((e - l + 0.05) * k) / l; w.grid.walk(a, dx * q, dz * q, 0.45) }
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]
        dx = a.x - b.x; dz = a.z - b.z; e = ra + (TROOP[b.of].room > 1 ? 1.5 : 0.52)
        if (dx > e || dx < -e || dz > e || dz < -e) continue
        l = Math.hypot(dx, dz)
        if (l >= e) continue
        if (l < 0.01) { dx = Math.sin(i + j * 2.4); dz = Math.cos(i + j * 2.4); l = 1 }
        const q = ((e - Math.min(l, e)) * 0.5 * k) / l
        w.grid.walk(a, dx * q, dz * q, 0.45); w.grid.walk(b, -dx * q, -dz * q, 0.45)
      }
    }
  }

  let slow = 0
  /** his place among those who stand with him, by kind; and how many stand at home */
  const place = new Map<TroopId, number>(), crowd = new Map<TroopId, number>()
  const step = (dt: number) => {
    train(dt)
    // whoever fell in the last step
    for (let i = list.length - 1; i >= 0; i--) if (list[i].hp <= 0) { bySeat[list[i].seat] = undefined; list.splice(i, 1); minds.splice(i, 1) }
    if (!list.length) return
    ways.left = WAYS; told = 0
    if ((slow -= dt) <= 0) {
      slow = 0.5; known.clear()
      homes.length = 0; homes.push(...camps())
      crowd.clear()
      for (let i = 0; i < list.length; i++) {
        const t = list[i], d = minds[i], m = might(t.of), k = TROOP[t.of]
        crowd.set(t.of, (crowd.get(t.of) ?? 0) + 1)
        if (m.hp !== t.maxHp) { t.hp = (t.hp / t.maxHp) * m.hp; t.maxHp = m.hp }
        // who stands about him
        d.mates = 0; d.drum = false
        for (const o of list) if (o !== t) { const q = Math.hypot(o.x - t.x, o.z - t.z); if (o.of === t.of && q < 5) d.mates++; if (TROOP[o.of].trait === 'trong' && q < TROOP[o.of].n) d.drum = true }
        d.near = false
        if (k.trait === 'chu' && t.of !== 'vua') { const g = w.band.mate(t.of); d.near = g.state === 'theo' && Math.hypot(g.x - t.x, g.z - t.z) < k.n }
      }
    }
    const me = w.crew[0].self, mx = me.x - trail.x, mz = me.z - trail.z
    if (Math.hypot(mx, mz) > 0.6 * dt) { trail.a = wrapAngle(trail.a + wrapAngle(Math.atan2(mx, mz) - trail.a) * (1 - Math.exp(-3 * dt))); trail.x = me.x; trail.z = me.z }
    leads.clear(); place.clear()
    let athome = 0
    const war = f.n > 0 && (s.phase !== 'rangDong' || !!s.life) && s.phase !== 'thang' && s.phase !== 'thua'

    for (let n = 0; n < list.length; n++) {
      const t = list[n], d = minds[n], i = TROOP[t.of], m = might(t.of)
      t.age += dt; t.hitT += dt; t.hurtT += dt; d.gap -= dt
      if (!leads.has(t.of)) leads.set(t.of, lead(t.of))
      let g = leads.get(t.of) ?? null
      if (g && Math.hypot(g.x - t.x, g.z - t.z) > LOST) g = null
      const k = place.get(t.of) ?? 0
      let x: number, z: number, cx: number, cz: number, face: number, leash = LEASH, speed = m.speed
      if (g) {
        place.set(t.of, k + 1)
        const big = i.room > 1, all = crowd.get(t.of) ?? 1, wide = big ? 3 : Math.max(3, Math.min(7, Math.ceil(Math.sqrt(all * 1.8)))), row = Math.floor(k / wide), here = Math.min(wide, all - row * wide), gap = big ? 3.2 : 1.25
        const o = g.off + (big ? 1.5 : 0) + row * gap * 1.05, side = ((k % wide) - (here - 1) / 2) * gap
        x = g.x + g.ux * o - g.uz * side; z = g.z + g.uz * o + g.ux * side
        cx = g.x; cz = g.z; face = Math.atan2(g.moving ? -g.ux : g.ux, g.moving ? -g.uz : g.uz)
        const l = Math.hypot(x - t.x, z - t.z)
        if (l > 2.5) speed = Math.max(speed, g.speed * 1.14) * Math.min(1.4, 0.95 + l * 0.03)
      } else {
        const h = home(t, athome++)
        x = h.x; z = h.z; face = h.face; cx = x; cz = z; leash = GUARD
        // nobody walks home across half the country
        if (Math.hypot(x - t.x, z - t.z) > LOST) { t.x = x; t.z = z; t.y = ground(x, z); d.path.length = 0; d.going = false; w.grid.walk(t, 0.01, 0.01, 0.5) }
      }
      if (i.trait === 'hoi') t.hp = Math.min(t.maxHp, t.hp + t.maxHp * i.k * dt)
      if (t.hp < t.maxHp) t.hp = Math.min(t.maxHp, t.hp + (m.heal + (t.hurtT > 5 ? t.maxHp * (g ? MEND : REST) : 0)) * dt)
      const quick = (d.drum ? 1 + TROOP.trungTrac.k : 1) * (g?.fired ? FIRE : 1) * Math.min(1.6, w.fire.zeal(t.x, t.z))
      if (war && !(g?.rides && Math.hypot(g.x - t.x, g.z - t.z) > 6)) {
        art(t, d, i, dt)
        if (fight(t, d, i, m, cx, cz, leash, m.speed, quick, dt)) { d.going = true; t.y += (ground(t.x, t.z) - t.y) * Math.min(1, dt * 14); continue }
      } else d.foe = -1
      if (d.shut > 0 && !war) d.shut = 0
      if (settle(t, d, x, z, speed, dt, g?.moving ? 0.9 : 1.9)) { d.run = 0; turn(t, face, dt * 0.3) } else d.run += dt
      t.y += (ground(t.x, t.z) - t.y) * Math.min(1, dt * 14)
    }
    space(dt)
  }

  const hurt: Troops['hurt'] = (k, dmg) => {
    const t = bySeat[k]
    if (!t || t.hp <= 0) return
    const i = TROOP[t.of]
    if (i.trait === 'ne' && w.rng.chance(i.k)) return
    t.hp -= dmg * (1 - might(t.of).armor); t.hurtT = 0
    if (t.hp > 0) return
    if (i.trait === 'guong' && !t.up) { t.up = true; t.hp = t.maxHp * i.k; return }
    t.hp = 0
    w.say({ t: 'linhNga', of: t.of, x: t.x, y: t.y, z: t.z, face: t.face })
  }

  return {
    recruit, hurt, step, beds, used, may, might,
    guard(on) { if (on) s.marks.giuTrai = 1; else delete s.marks.giuTrai; return true },
    count(of) { let n = 0; for (const t of list) if (t.of === of) n++; return n },
    dawn() { for (const t of list) { t.hp = t.maxHp; delete t.up } },
  }
}
