/**
 * All that flies, burns and tramples: the shots of both sides, the towers and traps, and the great moves of the generals.
 * Shots leave at once and hurt when they arrive. Whatever lasts for a while (burning ground, stakes, a wave, elephants, a
 * rallying cry) is a `Field`; the list of them is open to the page, which can draw each thing where it really is.
 */
import { quiet } from '../core/life.ts'
import { FOE, WORK } from '../core/data.ts'
import { CELL, FOES, HALF, N, WATER } from '../core/types.ts'
import type { Fire, HeroId, HitKind, Mate, Self, ShotKind, Skill, Work, World } from '../core/types.ts'
import { TAU, clamp, wrapAngle } from '../../core/math.ts'
import type { Crowd, Ranks } from './army.ts'

/** units a second, and seconds that are always needed (for what goes up in an arc) */
const FLY: Record<ShotKind, readonly [number, number]> = { no: [36, 0], lienChau: [40, 0], sung: [44, 0], phao: [32, 0.22], da: [18, 0.8], noThan: [58, 0], tenGiac: [22, 0.05], daGiac: [15, 0.7], phap: [14, 0.1] }
const SHOTS: ShotKind[] = ['no', 'lienChau', 'sung', 'phao', 'da', 'noThan', 'tenGiac', 'daGiac', 'phap']
const SHOT_NO = Object.fromEntries(SHOTS.map((k, i) => [k, i])) as Record<ShotKind, number>
const LANDS: Record<ShotKind, HitKind> = { no: 'no', lienChau: 'no', sung: 'sung', phao: 'phao', da: 'da', noThan: 'noThan', tenGiac: 'no', daGiac: 'da', phap: 'chieu' }
const THEIRS = SHOT_NO.tenGiac
/** how hard their shots are on buildings */
const SIEGE: Partial<Record<ShotKind, number>> = { tenGiac: FOE.cung.siege, daGiac: FOE.nem.siege, phap: FOE.phap.siege }
const CAP = 1500
/** of their arrows no more than so many are shown leaving in one step */
const SEEN = 24

/** how fast a charge, a wave and elephants cover the ground. For whoever draws them */
export const PACE = { lao: 26, song: 13, voi: 8.5 }
/** how fast towers turn, radians a second */
const TURN = { choiNo: 7, noThan: 2.2, mayDa: 1.7, thanCo: 2.8 }
const QUICK = 1.3
/** seconds between two pricks of the same foe, how many times harder on horses, and what a prick wears off */
const SPIKE = { every: 0.7, horse: 3, wear: 1 }
/** an oil pit: how many must stand on it, and for how long it burns by its level */
const PIT = { need: 6, dur: [5, 6.5, 8] }
const HORSES = [FOES.indexOf('ky'), FOES.indexOf('xacKy')]

export type FieldKind = 'lua' | 'coc' | 'song' | 'lao' | 'voi' | 'dan' | 'hich' | 'khieu' | 'chua' | 'mua' | 'quay'
/** Something that goes on for a while. x, z: where it is just now; t: seconds it has lasted. */
export interface Field {
  id: number; what: FieldKind; who: HeroId | 'self' | ''; look: Skill['look']
  x: number; z: number; dx: number; dz: number
  r: number; len: number; t: number; dur: number; count: number
  /** damage of one strike (share for `hich`, health for `chua`) */
  power: number
  /** seconds between strikes, until the next; strikes done */
  every: number; next: number; done: number
  /** how far it has come; the number of this sweep, so that it hits nobody twice */
  far: number; tag: number
  /** the seat of the chieftain whose it is */
  own: number
}
export interface Guns extends Fire { readonly fields: readonly Field[] }

/** What a tower remembers. */
interface Aim { foe: number; look: number; quick: number }

export function makeFire(w: World): Guns {
  const { s } = w, f = s.foes, ranks = () => w.army as Ranks

  // ---------------------------------------------------------------- shots, in columns

  const F = () => new Float32Array(CAP), kind = new Uint8Array(CAP), hits = new Uint8Array(CAP), runs = new Uint8Array(CAP), bits = new Uint8Array(CAP), own = new Uint8Array(CAP)
  const px = F(), pz = F(), tx = F(), tz = F(), left = F(), dmg = F(), rad = F(), pierce = F(), ux = F(), uz = F(), far = F(), half = F()
  const foe = new Int32Array(CAP), tag = new Int32Array(CAP)
  const cols = [kind, hits, runs, bits, own, px, pz, tx, tz, left, dmg, rad, pierce, ux, uz, far, half, foe, tag]
  const HITS: HitKind[] = ['no', 'sung', 'phao', 'da', 'noThan', 'chieu', 'lua']
  const MINE = 1, CRIT = 2, HOT = 4
  let n = 0, tags = 0, seen = 0
  /** damage already on its way to a foe, by id, so that ten towers do not all shoot the same man */
  const DUE = 1 << 14, due = new Float32Array(DUE)
  const floor = (x: number, z: number) => Math.max(w.land.y(x, z), WATER)

  /** puts one into the air; returns its place */
  const launch = (k: ShotKind, x: number, y: number, z: number, ax: number, ay: number, az: number, dur: number, d: number, r: number, mine: boolean) => {
    if (n >= CAP) return -1
    const i = n++, dx = ax - x, dz = az - z, l = Math.hypot(dx, dz) || 1
    kind[i] = SHOT_NO[k]; hits[i] = HITS.indexOf(LANDS[k]); runs[i] = 0; bits[i] = mine ? MINE : 0; own[i] = w.turn
    px[i] = x; pz[i] = z; tx[i] = ax; tz[i] = az; left[i] = dur; dmg[i] = d; rad[i] = r; pierce[i] = 0; ux[i] = dx / l; uz[i] = dz / l; far[i] = 0; half[i] = 0.45; foe[i] = -1; tag[i] = 0
    // clouds of arrows: those nobody could make out are not told
    if (k !== 'tenGiac' || (seen++ < SEEN && (o => Math.hypot(ax - o.x, az - o.z) < 45)(w.close(ax, az)))) w.say({ t: 'ban', kind: k, x, y, z, tx: ax, ty: ay, tz: az, dur, mine })
    return i
  }

  const shoot: Fire['shoot'] = o => {
    const row = o.row ?? -1, [v, more] = FLY[o.kind], aimed = row >= 0 && row < f.n
    let ax = o.tx ?? o.x, az = o.tz ?? o.z, ay: number, dur: number
    if (aimed) {
      // where he will be when it gets there
      dur = more + Math.hypot(f.x[row] - o.x, f.z[row] - o.z) / v
      const l = f.speed[row] * dur * 0.9
      ax = f.x[row] + Math.sin(f.face[row]) * l; az = f.z[row] + Math.cos(f.face[row]) * l; ay = f.y[row] + 1
    } else ay = floor(ax, az) + (o.r ? 0.1 : 0.8)
    dur = more + Math.hypot(ax - o.x, az - o.z) / v
    // what comes from high above falls, however near its foot
    if (o.y - ay > 8) dur = Math.max(dur, (o.y - ay) / 26)
    const crit = !!o.crit && w.rng.chance(o.crit), d = o.dmg * (crit ? 2 : 1)
    const i = launch(o.kind, o.x, o.y, o.z, ax, ay, az, Math.max(0.03, dur), d, o.r ?? 0, !!o.mine)
    if (i < 0) return
    if (crit) bits[i] |= CRIT
    if (aimed) { foe[i] = f.id[row]; due[foe[i] & (DUE - 1)] += d }
    pierce[i] = o.pierce ?? 0
    // the great bolt goes through everybody from the bow on
    if (o.kind === 'noThan') heavy(i, Math.hypot(ax - o.x, az - o.z), 0.75)
  }
  const heavy = (i: number, len: number, wide: number) => { runs[i] = 1; far[i] = len; half[i] = wide; pierce[i] = 1e6; tag[i] = ++tags }

  const arrive = (i: number) => {
    const A = ranks(), k = kind[i], x = tx[i], z = tz[i]
    if (k >= THEIRS) {
      A.ours(x, z, Math.max(0.25, rad[i]), dmg[i], SIEGE[SHOTS[k]]!)
      if (k === SHOT_NO.daGiac) A.burst('da', x, z, rad[i], dmg[i], false)
      return true
    }
    const h = HITS[hits[i]], mine = (bits[i] & MINE) > 0
    let row = foe[i] >= 0 ? A.row(foe[i]) : -1
    if (foe[i] >= 0) { const q = foe[i] & (DUE - 1); due[q] = Math.max(0, due[q] - dmg[i]) }
    if (rad[i] > 0) {
      // what bursts at a man goes with him, what was thrown at a spot comes down there
      const at = row >= 0 && k !== SHOT_NO.phao && k !== SHOT_NO.da, bx = at ? f.x[row] : x, bz = at ? f.z[row] : z
      A.blast(bx, bz, rad[i], dmg[i], h, mine, h === 'no' ? 0.5 : h === 'da' ? 5 : 3.5, h === 'da' ? 0.5 : h === 'phao' ? 0.25 : 0)
      if (bits[i] & HOT) burn('', 'lua', bx, bz, rad[i] * 0.7, dmg[i] * 0.18, 3)
      return true
    }
    if (row < 0) row = A.nearest(x, z, 0.9)
    if (row < 0) return pierce[i] < 1 || !run(i, x, z, -1)
    const id = f.id[row], hx = f.x[row], hz = f.z[row]
    if (pierce[i] >= 1) { A.mark[row] = ++tags; tag[i] = tags }
    A.hurt(row, dmg[i], h, mine, ux[i], uz[i], (bits[i] & CRIT) > 0)
    return pierce[i] < 1 || !run(i, hx, hz, id)
  }
  /** goes on beyond the first one it hit */
  const run = (i: number, x: number, z: number, id: number) => {
    if (id < 0) tag[i] = ++tags
    runs[i] = 1; px[i] = x; pz[i] = z; far[i] = 2 + 2.5 * pierce[i]; half[i] = 0.4
    return true
  }

  // the sweep along a line that hits nobody twice; it speaks through these, so that nothing is made while the battle runs
  let ax = 0, az = 0, bx = 0, bz = 0, al = 0, aw = 0, ad = 0, ak: HitKind = 'no', am = false, ac = false, at = 0, aside = 0, along = 0, dizzy = 0, quota = 0, struck = 0
  const rakeOne = (i: number) => {
    const A = ranks()
    if (A.mark[i] === at) return
    const ex = f.x[i] - ax, ez = f.z[i] - az, r = FOE[FOES[f.kind[i]]].r, u = ex * bx + ez * bz, v = ex * bz - ez * bx
    if (u < -r || u > al + r || Math.abs(v) > aw + r) return
    A.mark[i] = at; struck++
    if (aside || along) { const q = v < 0 ? -1 : 1; A.shove(i, bz * q * aside + bx * along, -bx * q * aside + bz * along) }
    if (dizzy) A.stun(i, dizzy)
    A.hurt(i, ad, ak, am, bx, bz, ac)
    return --quota <= 0
  }
  const rake = (x: number, z: number, dx: number, dz: number, len: number, wide: number, d: number, k: HitKind, mine: boolean, t: number) => {
    ax = x; az = z; bx = dx; bz = dz; al = len; aw = wide; ad = d; ak = k; am = mine; at = t; struck = 0
    ranks().each(x + (dx * len) / 2, z + (dz * len) / 2, len / 2 + wide, rakeOne)
    aside = along = dizzy = 0; quota = 1e9; ac = false
    return struck
  }

  /** one of them flies on for a moment; true when it is spent */
  const fly = (i: number, dt: number) => {
    let over = false
    if (runs[i]) {
      const v = FLY[SHOTS[kind[i]]][0], l = Math.min(far[i], v * dt)
      quota = pierce[i]; ac = (bits[i] & CRIT) > 0; along = kind[i] === SHOT_NO.noThan ? 2.5 : 0
      pierce[i] -= rake(px[i], pz[i], ux[i], uz[i], l, half[i], dmg[i], HITS[hits[i]], (bits[i] & MINE) > 0, tag[i])
      px[i] += ux[i] * l; pz[i] += uz[i] * l
      over = (far[i] -= l) <= 0.01 || pierce[i] < 1
    } else if ((left[i] -= dt) <= 0) over = arrive(i)
    return over
  }
  const flyAll = (dt: number) => {
    for (let i = 0; i < n;) {
      const j = i, over = own[j] ? w.as(own[j], () => fly(j, dt)) : fly(j, dt)
      if (over) { n--; if (i !== n) for (const c of cols) c[i] = c[n] } else i++
    }
  }

  // ---------------------------------------------------------------- towers

  const aims = new Map<number, Aim>()
  const memory = (b: Work) => { let m = aims.get(b.id); if (!m) aims.set(b.id, (m = { foe: -1, look: 0, quick: 0 })); return m }
  let quickAll = 1, hardAll = 1

  let cx = 0, cz = 0, cb = 0, best = -1, bs = 0
  /** who comes nearest to the fire; each tower with its own small preference, and nobody who is as good as down */
  const weigh = (i: number) => {
    const id = f.id[i], x = f.x[i], z = f.z[i]
    let v = Math.sqrt(x * x + z * z) + Math.hypot(x - cx, z - cz) * 0.2 + ((Math.imul(id, 2654435761) ^ Math.imul(cb, 1597334677)) >>> 28) * 0.3
    if (due[id & (DUE - 1)] >= f.hp[i]) v += 60
    if (v < bs) { bs = v; best = i }
  }
  const turn = (b: Work, x: number, z: number, rate: number, dt: number) => {
    const d = wrapAngle(Math.atan2(x - b.x, z - b.z) - b.aim)
    b.aim = wrapAngle(b.aim + clamp(d, -rate * dt, rate * dt))
    return Math.abs(d) < 0.2
  }

  const bow = (b: Work, m: Aim, dt: number) => {
    const A = ranks(), i = b.level - 1, I = WORK[b.kind]
    let row = A.row(m.foe)
    if ((m.look -= dt) <= 0 || row < 0) {
      m.look = 0.3 + (b.id % 5) * 0.03
      cx = b.x; cz = b.z; cb = b.id; best = -1; bs = 1e9
      A.each(b.x, b.z, I.reach![i], weigh)
      row = best; m.foe = row >= 0 ? f.id[row] : -1
    }
    if (row < 0 || !turn(b, f.x[row], f.z[row], TURN.choiNo, dt) || b.t > 0) return
    b.t = I.gap![i]; b.sinceShot = 0; m.look = 0
    const y = w.land.y(b.x, b.z) + I.h * 0.8, sx = Math.sin(b.aim), sz = Math.cos(b.aim), d = I.dmg![i] * hardAll * zeal(b.x, b.z)
    for (let q = b.level === 3 ? -1 : 0; q < (b.level === 3 ? 2 : 1); q += 2) shoot({ kind: b.level === 3 ? 'lienChau' : 'no', x: b.x + sx * 1.3 + sz * q * 0.3, y, z: b.z + sz * 1.3 - sx * q * 0.3, row, dmg: d })
  }

  const crowd: Crowd = { n: 0, x: 0, z: 0, vx: 0, vz: 0 }
  /** those that throw into the thickest of them */
  const lob = (b: Work, k: 'mayDa' | 'thanCo' | 'noThan', m: Aim, dt: number) => {
    const A = ranks(), i = b.level - 1, I = WORK[k], reach = I.reach![i]
    // looking takes longer than turning: only now and then, and right before the shot
    m.look -= dt
    if (m.look > 0 && b.t > 0.4) return
    if (!A.thick(b.x, b.z, k === 'mayDa' ? 6 : 1.5, reach, crowd)) { m.look = 0.4; return }
    const kindOf: ShotKind = k === 'mayDa' ? 'da' : k === 'thanCo' ? 'phao' : 'noThan', [v, more] = FLY[kindOf]
    const dur = more + Math.hypot(crowd.x - b.x, crowd.z - b.z) / v, gx = crowd.x + crowd.vx * dur, gz = crowd.z + crowd.vz * dur
    if (!turn(b, gx, gz, TURN[k], dt) || b.t > 0) return
    b.t = I.gap![i]; b.sinceShot = 0; m.look = 0.3
    const h = w.land.y(b.x, b.z) + I.h * (k === 'mayDa' ? 1.1 : k === 'thanCo' ? 0.45 : 0.65), d = I.dmg![i] * hardAll * zeal(b.x, b.z)
    if (k === 'noThan') {
      for (let q = b.level === 3 ? -1 : 0; q < (b.level === 3 ? 2 : 1); q++) {
        const a = b.aim + q * 0.13, dx = Math.sin(a), dz = Math.cos(a), ex = b.x + dx * reach, ez = b.z + dz * reach
        shoot({ kind: 'noThan', x: b.x + dx * 1.5, y: h, z: b.z + dz * 1.5, tx: ex, tz: ez, dmg: d })
      }
      return
    }
    const e = k === 'mayDa' ? 0.7 : 0.3, qx = gx + w.rng.range(-e, e), qz = gz + w.rng.range(-e, e), o = k === 'thanCo' ? 2.1 : 0.4
    const j = launch(kindOf, b.x + Math.sin(b.aim) * o, h, b.z + Math.cos(b.aim) * o, qx, floor(qx, qz), qz, dur, d, I.blast![i], false)
    if (j >= 0 && k === 'mayDa' && b.level === 3) bits[j] |= HOT
  }

  const gong = (b: Work) => {
    const A = ranks(), i = b.level - 1, r = WORK.chieng.reach![i], gap = WORK.chieng.gap![i]
    if (b.t > 0 || A.nearest(b.x, b.z, r) < 0) return
    b.t = gap; b.sinceShot = 0
    A.slow(b.x, b.z, r, gap * 0.6)
    for (const q of s.works) if (!q.ruined && WORK[q.kind].dmg && Math.hypot(q.x - b.x, q.z - b.z) < r) memory(q).quick = gap + 0.1
  }

  /** the spikes themselves; true when they are worn out */
  const spikes = (b: Work) => {
    const A = ranks(), c = Math.floor((b.z + HALF) / CELL) * N + Math.floor((b.x + HALF) / CELL), d = WORK.chong.dmg![b.level - 1]
    for (let j = A.start[c], end = A.start[c + 1]; j < end; j++) {
      const i = A.list[j]
      if (!(f.hp[i] > 0) || A.spike[i] > 0) continue
      const horse = f.kind[i] === HORSES[0] || f.kind[i] === HORSES[1]
      A.spike[i] = SPIKE.every
      f.slow[i] = Math.max(f.slow[i], horse ? 1 : 0.5)
      A.hurt(i, d * (horse ? SPIKE.horse : 1), 'chong', false)
      b.hp -= SPIKE.wear * Math.sqrt(FOE[FOES[f.kind[i]]].mass); b.hurtT = 0
      if (b.hp <= 0) { b.hp = 0.01; w.town.hurt(b.id, 1, b.x, b.z); return true }
    }
    return false
  }
  /** the middle of a pit is a corner of the table, so it is the four cells round that corner. t: 0 full, above 0 burning, below 0 burnt out until morning */
  const pit = (b: Work, dt: number) => {
    if (b.t > 0) { b.t -= dt; if (b.t <= 0) b.t = -1; return }
    if (b.t < 0) { if (quiet(s)) b.t = 0; return }
    const A = ranks(), c = Math.round((b.z + HALF) / CELL) * N + Math.round((b.x + HALF) / CELL)
    if (c < N + 1 || c + 1 >= N * N || A.start[c + 1] - A.start[c - 1] + A.start[c - N + 1] - A.start[c - N - 1] < PIT.need) return
    const i = b.level - 1, I = WORK.hoDau, r = I.blast![i]
    b.t = PIT.dur[i]; b.sinceShot = 0
    A.burst('lua', b.x, b.z, r, I.dmg![i], false)
    burn('', 'lua', b.x, b.z, r, I.dmg![i] * hardAll, PIT.dur[i])
  }

  const towers = (dt: number) => {
    quickAll = w.best('thapNhanh', 1); hardAll = w.best('thapSat', 1)
    // from the end, because worn spikes leave the list
    for (let j = s.works.length - 1; j >= 0; j--) {
      const b = s.works[j]
      if (!b) continue
      b.sinceShot += dt
      if (b.ruined) continue
      switch (b.kind) {
        case 'don': case 'choiNo': case 'noThan': case 'mayDa': case 'thanCo': {
          const m = memory(b)
          m.quick -= dt
          b.t = Math.max(0, b.t - dt * quickAll * (m.quick > 0 ? QUICK : 1))
          if (!f.n || b.age < 0.4) break
          if (b.kind === 'choiNo' || b.kind === 'don') bow(b, m, dt); else lob(b, b.kind, m, dt)
          break
        }
        case 'chieng': b.t = Math.max(0, b.t - dt); if (f.n) gong(b); break
        case 'chong': if (f.n) spikes(b); break
        case 'hoDau': pit(b, dt)
      }
    }
  }

  // ---------------------------------------------------------------- what lasts

  const fields: Field[] = []
  let nextField = 1
  const add = (what: FieldKind, who: Field['who'], look: Skill['look'], x: number, z: number, r: number, power: number, dur: number, every: number): Field => {
    const q: Field = { id: nextField++, what, who, look, x, z, dx: 0, dz: 1, r, len: 0, t: 0, dur, count: 1, power, every, next: 0, done: 0, far: 0, tag: ++tags, own: w.turn }
    fields.push(q)
    return q
  }
  /** ground on fire: `power` a second */
  const burn = (who: Field['who'], look: Skill['look'], x: number, z: number, r: number, power: number, dur: number) => add('lua', who, look, x, z, r, power, dur, 0.5)
  const hero = (who: Field['who']): Self | Mate | null => (who === 'self' ? s.self : who ? w.band.mate(who) : null)
  const up = (who: Field['who']) => { const h = hero(who); return !!h && h.hp > 0 && !(who === 'self' && s.self.down > 0) }

  const zeal = (x: number, z: number) => {
    let k = 1
    for (let i = 0; i < fields.length; i++) { const q = fields[i]; if (q.what === 'hich' && 1 + q.power > k && Math.hypot(q.x - x, q.z - z) < q.r) k = 1 + q.power }
    return k
  }

  let fp = 0, fb = 0
  const scorch = (i: number) => { f.burn[i] = Math.max(f.burn[i], fb); ranks().sear(i, fp) }
  // one of many at random, without a list of them
  let pick = -1, picks = 0
  const any = (i: number) => { if (w.rng.next() * ++picks < 1) pick = i }
  const one = (x: number, z: number, r: number) => { pick = -1; picks = 0; ranks().each(x, z, r, any); return pick }

  const mend = (q: Field, share: number) => {
    const v = q.power * share
    for (const { self: p } of w.crew) if (!p.gone && p.hp > 0 && p.down <= 0 && Math.hypot(p.x - q.x, p.z - q.z) < q.r) p.hp = Math.min(p.maxHp, p.hp + v)
    for (const m of s.mates) if (m.state === 'theo' && m.hp > 0 && Math.hypot(m.x - q.x, m.z - q.z) < q.r) m.hp = Math.min(m.maxHp, m.hp + v)
    for (const t of s.troops ?? []) if (t.hp > 0 && Math.hypot(t.x - q.x, t.z - q.z) < q.r) t.hp = Math.min(t.maxHp, t.hp + v)
    let said = 0
    for (const b of s.works) {
      if (b.ruined || b.hp >= b.maxHp || Math.hypot(b.x - q.x, b.z - q.z) > q.r + 1) continue
      b.hp = Math.min(b.maxHp, b.hp + v * 2)
      if (q.done === 1 && said++ < 5) w.say({ t: 'sua', x: b.x, y: w.land.y(b.x, b.z), z: b.z })
    }
  }

  /** one more of a rain of bolts: most of them seek somebody under the cloud, the rest fall where they fall */
  const drop = (q: Field) => {
    const row = w.rng.chance(0.7) ? one(q.x, q.z, q.r) : -1, fire = q.look === 'lua'
    let gx: number, gz: number
    if (row >= 0) { gx = f.x[row] + w.rng.range(-0.4, 0.4); gz = f.z[row] + w.rng.range(-0.4, 0.4) }
    else { const a = w.rng.range(0, TAU), d = Math.sqrt(w.rng.next()) * q.r; gx = q.x + Math.sin(a) * d; gz = q.z + Math.cos(a) * d }
    const y = floor(gx, gz), i = launch(fire ? 'phao' : 'lienChau', gx - q.dx * 6, y + 17, gz - q.dz * 6, gx, y, gz, 0.42, q.power, q.len, q.who === 'self')
    if (i >= 0) { hits[i] = HITS.indexOf(fire ? 'phao' : 'chieu'); if (fire) bits[i] |= HOT }
  }

  /** true when it is over */
  const last = (q: Field, dt: number): boolean => {
    const A = ranks(), mine = q.who === 'self', h = hero(q.who)
    q.t += dt; q.next -= dt
    switch (q.what) {
      case 'lua':
        if (q.next <= 0) { q.next += q.every; fp = q.power * q.every; fb = 1.6; A.each(q.x, q.z, q.r, scorch) }
        break
      case 'coc': {
        // a row of stakes across the way: whoever pushes on into it is held and hurt again and again
        if (q.next > 0) break
        q.next = 0.1
        const cx = -q.dz, cz = q.dx
        ax = q.x - (cx * q.len) / 2; az = q.z - (cz * q.len) / 2; bx = cx; bz = cz; al = q.len; aw = q.r; ad = q.power; am = mine; along = q.dx; aside = q.dz
        A.each(q.x, q.z, q.len / 2 + q.r, impale)
        along = aside = 0
        break
      }
      case 'song': {
        // the crest: hits everybody once, and carries along whoever is before it
        const l = PACE.song * dt
        along = 9; aside = 1.5
        rake(q.x, q.z, q.dx, q.dz, l + 0.6, q.r, q.power, 'chieu', mine, q.tag)
        ax = q.x; az = q.z; bx = q.dx; bz = q.dz; al = 1.8; aw = q.r
        A.each(q.x, q.z, q.r + 2, carry)
        q.x += q.dx * l; q.z += q.dz * l
        return (q.far += l) >= q.len
      }
      case 'lao': {
        if (!up(q.who)) return true
        const l = Math.min(PACE.lao * dt, q.len - q.far)
        aside = 7; along = 3; dizzy = 0.7
        rake(q.x, q.z, q.dx, q.dz, l + 0.8, q.r, q.power, 'chieu', mine, q.tag)
        if (mine) {
          // the generals carry themselves, the chieftain is carried
          const m = s.self, ox = m.x, oz = m.z
          w.grid.walk(m, q.dx * l, q.dz * l, 0.5)
          m.y = Math.max(w.land.y(m.x, m.z), WATER - 1.3); m.face = Math.atan2(q.dx, q.dz); m.speed = PACE.lao
          if (Math.hypot(m.x - ox, m.z - oz) < l * 0.3) q.far = q.len
        }
        q.x += q.dx * l; q.z += q.dz * l
        if ((q.far += l) < q.len - 0.01) break
        // and stops with a stamp
        A.blast(q.x, q.z, q.r * 1.3 + 0.6, q.power * 0.5, 'chieu', mine, 5, 0.5)
        return true
      }
      case 'voi': {
        const l = PACE.voi * dt
        for (let i = 0; i < q.count; i++) {
          const o = (i - (q.count - 1) / 2) * q.r * 1.7
          // the outer ones a little behind, as they really go
          const b = Math.abs(i - (q.count - 1) / 2) * 1.2
          aside = 7; along = 4; dizzy = 0.6
          rake(q.x + q.dz * o - q.dx * b, q.z - q.dx * o - q.dz * b, q.dx, q.dz, l + 1.2, q.r * 0.85, q.power, 'chieu', mine, q.tag)
        }
        q.x += q.dx * l; q.z += q.dz * l
        if ((q.far += l) < q.len) break
        // time left: they turn round and come back
        q.dx = -q.dx; q.dz = -q.dz; q.far = 0; q.tag = ++tags; q.done++
        return q.dur - q.t < (q.len / PACE.voi) * 0.6
      }
      case 'dan':
        // men with pikes all round: each strikes about once a second and a half
        for (; q.next <= 0; q.next += q.every) {
          const row = one(q.x, q.z, q.r)
          if (row < 0) continue
          const ex = f.x[row] - q.x, ez = f.z[row] - q.z, d = Math.hypot(ex, ez) || 1
          A.shove(row, (ex / d) * 2.5, (ez / d) * 2.5)
          A.hurt(row, q.power, 'chieu', mine, ex / d, ez / d)
        }
        break
      case 'hich': if (h) { q.x = h.x; q.z = h.z } break
      case 'khieu':
        if (!h || !up(q.who)) return true
        q.x = h.x; q.z = h.z
        if (q.next <= 0) {
          q.next = 0.4; A.lure(q.x, q.z, q.r, 0.9)
          // and pay for it: every second or so whoever presses on him is beaten back
          if (q.power > 0 && q.done++ % 3 === 2) A.blast(q.x, q.z, 1.9, q.power, 'guom', mine, 3)
        }
        break
      case 'chua':
        if (h) { q.x = h.x; q.z = h.z }
        if (q.next <= 0) { q.next += q.every; q.done++; mend(q, 1 / q.count); if (q.done >= q.count) return true }
        break
      case 'mua':
        for (; q.next <= 0 && q.done < q.count; q.done++) { q.next += q.every; drop(q) }
        return q.done >= q.count
      case 'quay':
        if (!h || !up(q.who)) return true
        q.x = h.x; q.z = h.z
        if (q.next <= 0) { q.next += q.every; q.done++; A.blast(q.x, q.z, q.r, q.power, 'chieu', mine, 4.5, 0.15); if (q.done >= q.count) return true }
        return false
    }
    return q.t >= q.dur
  }
  const impale = (i: number) => {
    const ex = f.x[i] - ax, ez = f.z[i] - az, u = ex * bx + ez * bz, v = ex * bz - ez * bx, r = FOE[FOES[f.kind[i]]].r, A = ranks()
    if (u < -r || u > al + r || Math.abs(v) > aw + r * 0.5) return
    f.slow[i] = Math.max(f.slow[i], 0.4)
    if (A.spike[i] > 0) return
    A.spike[i] = SPIKE.every
    // back off the points, away from those who planted them
    A.shove(i, along * 3, aside * 3)
    A.hurt(i, ad * (f.kind[i] === HORSES[0] || f.kind[i] === HORSES[1] ? SPIKE.horse : 1), 'chieu', am)
  }
  const carry = (i: number) => {
    const ex = f.x[i] - ax, ez = f.z[i] - az, u = ex * bx + ez * bz
    if (u < -0.4 || u > al || Math.abs(ex * bz - ez * bx) > aw) return
    ranks().shove(i, bx * 2.6, bz * 2.6)
    f.slow[i] = Math.max(f.slow[i], 1.5)
  }

  // ---------------------------------------------------------------- the moves of the skills

  /** `power` multiplies the damage of the skill; those who call it have already said `chieu` */
  const cast: Fire['cast'] = (who, k, x, z, gx, gz, power) => {
    const A = ranks(), mine = who === 'self', d = k.power * power, soft = (1 + Math.max(0, power)) / 2
    let dx = gx - x, dz = gz - z
    const l = Math.hypot(dx, dz)
    if (l > 0.01) { dx /= l; dz /= l } else { const h = hero(who); dx = Math.sin(h?.face ?? 0); dz = Math.cos(h?.face ?? 0) }
    // placed no farther than he can throw
    const reach = Math.min(l, Math.max(k.len, 16)), hx = x + dx * reach, hz = z + dz * reach
    const count = Math.max(1, Math.round(k.count)), r = Math.max(0.5, k.r)
    let q: Field
    switch (k.move) {
      case 'mua':
        q = add('mua', who, k.look, hx, hz, r, d, 99, Math.max(0.03, k.dur / count))
        q.count = count; q.dx = dx; q.dz = dz
        // width of a single bolt
        q.len = Math.max(1.2, Math.min(2.6, r * 0.42))
        break
      case 'lao': q = add('lao', who, k.look, x, z, r, d, 9, 1); q.dx = dx; q.dz = dz; q.len = Math.max(2, k.len); break
      case 'quay': q = add('quay', who, k.look, x, z, r, d, 9, count > 1 ? Math.max(0.2, k.dur / count) : 1); q.count = count; break
      case 'xuyen': {
        const len = Math.max(6, k.len), ex = x + dx * len, ez = z + dz * len, y = floor(x, z) + 1.3
        const i = launch('noThan', x + dx, y, z + dz, ex, floor(ex, ez) + 1, ez, len / FLY.noThan[0], d, 0, mine)
        if (i >= 0) heavy(i, len, r)
        break
      }
      case 'giam':
        A.blast(x, z, r, d, 'chieu', mine, 7, Math.max(0.4, k.dur))
        break
      case 'hich': add('hich', who, k.look, x, z, r, k.power * Math.min(1.6, soft), k.dur, 1); break
      case 'chua': q = add('chua', who, k.look, x, z, r, k.power * soft, 99, 0.5); q.count = Math.max(1, Math.round(k.dur / 0.5)); break
      case 'khieu': add('khieu', who, k.look, x, z, r, d, k.dur, 0.4); break
      case 'coc':
        q = add('coc', who, k.look, hx, hz, Math.max(0.8, Math.min(1.6, r)), d, k.dur, 0.1)
        q.dx = dx; q.dz = dz; q.count = count; q.len = k.len > 0 ? k.len : count * 1.3
        // they shoot up out of the ground under whoever stands there
        A.lance(hx - (-dz * q.len) / 2, hz - (dx * q.len) / 2, -dz, dx, q.len, q.r, d * 0.5, 'chieu', mine, 2.5)
        break
      case 'lua': q = burn(who, k.look, hx, hz, r, d, k.dur); A.burst('lua', hx, hz, r, d, mine); break
      case 'song': q = add('song', who, k.look, x, z, r, d, 99, 1); q.dx = dx; q.dz = dz; q.len = Math.max(4, k.len); break
      case 'goi':
        if (k.len > 0) {
          q = add('voi', who, k.look, x - dx * 2, z - dz * 2, r, d, Math.max(k.dur, k.len / PACE.voi), 1)
          q.dx = dx; q.dz = dz; q.len = k.len + 2; q.count = count
        } else { q = add('dan', who, k.look, hx, hz, r, d, k.dur, 1.5 / count); q.count = count; q.dx = dx; q.dz = dz }
    }
  }

  quota = 1e9
  return {
    fields, shoot, cast, zeal,
    step(dt) {
      seen = 0
      towers(dt)
      flyAll(dt)
      for (let i = fields.length - 1; i >= 0; i--) { const q = fields[i]; if (q.own ? w.as(q.own, () => last(q, dt)) : last(q, dt)) fields.splice(i, 1) }
      // a game of one's own without the real army (tests of others) has no such end
      ranks().finish?.()
    },
  }
}
