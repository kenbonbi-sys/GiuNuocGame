/** The clock: morning, invasion, dusk, night, dawn; who comes on which day, through which gate and in how many bodies. */
import { Rng } from '../../core/math.ts'
import { DAYS, LENGTH, QUIET_XP, heart } from '../core/data.ts'
import { HALF, isBoss, type BossKind, type Days, type FoeKind, type Forecast, type Gate, type Phase, type World } from '../core/types.ts'
import { fieldMax, risers } from './dead.ts'

/** how fast the morning goes by while he is out in the country */
const AFIELD = 0.4
/** seconds of the first morning once the first tasks are done */
const FIRST = 60
/** seconds between the last blow and the next part of the day, so that one can take a breath and look */
const BREATH = 2.5
/** a dusk with many dead lasts longer: seconds for each of them, and no more than so many */
const DUSK_EACH = 0.12, DUSK_MORE = 70
/** a general who still stands holds the end of the invasion back, so often, so many seconds each time */
const HOLDS = 4, HOLD = 30
/** seconds from the first body of men to the last: a fleet lands all at once, the great army of the tenth day has a long tail */
const SPAN = (day: number) => (day === 8 ? 42 : day >= 10 ? 130 : 90)
/** through so many gates at once: one, from the fifth day two; Ô Mã Nhi's whole fleet and the great army through all of theirs */
const SIDES = (day: number, gates: number) => (day === 8 || day >= 10 ? gates : Math.min(gates, day >= 5 ? 2 : 1))

/** Health of the soldiers by day: after Toa Đô's scouts and levies come the picked troops, and in the endless days ever better ones. The generals have their own. */
const TOUGH = [1, 1, 1, 1, 1, 1.15, 1.35, 1.75, 1.6, 1.09]
const toughness = (day: number) => TOUGH[day - 1] ?? 1.1 + (day - TOUGH.length) * 0.1

type Men = [FoeKind, number][]
interface Script { title: string; men: Men; boss?: BossKind; gates: number /** how many gates at once */; from?: 'song' | 'ai' }
const SCRIPT: Script[] = [
  { title: 'Thám báo dò đường', men: [['bo', 12]], gates: 1 },
  { title: 'Đổ bộ', men: [['bo', 30]], gates: 1 },
  { title: 'Cung thủ mở đường', men: [['bo', 47], ['cung', 13]], gates: 2 },
  { title: 'Kỵ binh thảo nguyên', men: [['bo', 64], ['cung', 18], ['ky', 18]], gates: 2, from: 'ai' },
  { title: 'Toa Đô tới', men: [['bo', 114], ['cung', 32], ['ky', 24]], boss: 'toaDo', gates: 2, from: 'song' },
  { title: 'Khiên sắt và xe phá cổng', men: [['bo', 150], ['cung', 44], ['ky', 30], ['khien', 30], ['xe', 6]], gates: 2, from: 'ai' },
  { title: 'Đá bay, bùa chú', men: [['bo', 212], ['cung', 62], ['ky', 44], ['khien', 42], ['xe', 6], ['nem', 6], ['phap', 8]], gates: 3 },
  { title: 'Đoàn thuyền Ô Mã Nhi', men: [['bo', 296], ['cung', 90], ['ky', 50], ['khien', 60], ['xe', 8], ['nem', 8], ['phap', 8]], boss: 'oMaNhi', gates: 3, from: 'song' },
  { title: 'Hai gọng kìm', men: [['bo', 460], ['cung', 136], ['ky', 88], ['khien', 84], ['xe', 10], ['nem', 10], ['phap', 12]], gates: 3 },
  { title: 'Thoát Hoan và đại quân', men: [['bo', 800], ['cung', 240], ['ky', 160], ['khien', 150], ['xe', 16], ['nem', 14], ['phap', 20]], boss: 'thoatHoan', gates: 99, from: 'ai' },
]
const LATER = ['Viện binh phương bắc', 'Giặc chưa chịu lui', 'Bụi ngựa mù trời', 'Trống trận lại nổi']
const AGAIN: Record<BossKind, string> = { toaDo: 'Toa Đô phục hận', oMaNhi: 'Ô Mã Nhi trở lại', thoatHoan: 'Thoát Hoan lại sang' }
const GENERALS: BossKind[] = ['toaDo', 'oMaNhi', 'thoatHoan']
/** more than this never sails in one day, however long it goes on */
const MOST = 20000

/** Who marches when: weight of a kind in a body of men at `u` of the way from the first (0) to the last (1). Engines are slow and set out early; horses and sorcerers come later. */
const WHEN: Partial<Record<FoeKind, (u: number) => number>> = {
  bo: u => 0.7 + u, cung: u => (u < 0.1 ? 0.3 : 1), ky: u => (u < 0.3 ? 0.15 : 1), khien: u => 0.5 + u * 0.7,
  xe: u => (u > 0.1 && u < 0.6 ? 1 : 0.01), nem: u => (u > 0.1 && u < 0.6 ? 1 : 0.01), phap: u => (u < 0.4 ? 0.01 : 1),
}
/** one body of men at one gate */
interface Party { t: number; gate: Gate; men: Men; n: number; sent: number; over: number; boss: BossKind | null; said: 0 | 1 | 2 }

export const total = (f: Forecast) => f.foes.reduce((a, q) => a + q.n, 0)

export function makeDays(w: World): Days {
  const { s } = w
  let parties: Party[] = [], holds = 0, calm = 0, look = 0, asked = -9, tick = 0

  // ---- who comes

  const forecast = (day: number): Forecast => {
    const rng = new Rng(s.seed * 7717 + day * 131 + 5), last = SCRIPT.length, more = day - last
    let sc = SCRIPT[Math.min(day, last) - 1]
    if (more > 0) {
      const boss = more % 3 === 0 ? GENERALS[(more / 3 - 1) % 3] : undefined, k = Math.min(Math.pow(1.25, more), MOST / 1400)
      sc = { title: boss ? AGAIN[boss] : LATER[more % LATER.length], men: SCRIPT[last - 1].men.map(([q, n]) => [q, Math.round(n * k)]), boss, gates: 99, from: boss === 'oMaNhi' ? 'song' : undefined }
    }
    // no two games alike: a tenth of the foot soldiers changes places with others, the sum stays
    // for every friend who helps, half as many again
    const us = 1 + 0.55 * s.pals.reduce((a, p) => a + (p.gone ? 0 : 1), 0)
    const men: Men = sc.men.map(([k, n]) => [k, us === 1 ? n : Math.round(n * us)])
    for (let i = 1; i < men.length; i++) { const d = Math.round(men[i][1] * rng.range(-0.12, 0.12)); men[i][1] += d; men[0][1] -= d }
    // the gate that belongs to the story first, the others as the dice fall
    const all = [...w.land.gates]
    for (let i = all.length - 1; i > 0; i--) { const j = rng.int(0, i), q = all[i]; all[i] = all[j]; all[j] = q }
    // The first three days they land at the nearest shore, so that the front built for the scouts still faces the right way; on the third a second gate joins.
    if (day <= 3) all.sort((a, b) => +b.boats - +a.boats || Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
    else if (sc.from) all.sort((a, b) => +(b.boats === (sc.from === 'song')) - +(a.boats === (sc.from === 'song')))
    const gates = all.slice(0, sc.gates)
    let title = sc.title
    if (day === 2 && gates[0]) title = gates[0].boats ? `Đổ bộ ${gates[0].name}` : `Tràn qua ${gates[0].name}`
    const foes = men.map(([kind, n]) => ({ kind, n }))
    if (sc.boss) foes.push({ kind: sc.boss, n: 1 })
    return { day, title, foes, gates: gates.map(g => g.id), boss: sc.boss ?? null }
  }

  /** splits the forecast into bodies of men; every kind adds up exactly */
  const plan = (f: Forecast): Party[] => {
    const men = f.foes.filter(q => !isBoss(q.kind)), n = men.reduce((a, q) => a + q.n, 0)
    const waves = n <= 14 ? 2 : n <= 40 ? 3 : n <= 120 ? 4 : n <= 300 ? 5 : n <= 600 ? 6 : 8
    const gates = f.gates.map(id => w.land.gates.find(g => g.id === id)).filter((g): g is Gate => !!g)
    if (!gates.length) gates.push(w.land.gates[0] ?? { id: 0, name: '', x: 0, z: -100, yaw: 0, boats: false })
    const side = SIDES(f.day, gates.length)
    const span = Math.min(SPAN(f.day), 12 + waves * 15), count = waves * side
    const out: Party[] = []
    for (let i = 0; i < waves; i++) for (let j = 0; j < side; j++)
      out.push({ t: 1 + (i / (waves - 1)) * span + j * 2.5, gate: gates[(side > 1 ? i + j : i) % gates.length], men: [], n: 0, sent: 0, over: 1, boss: null, said: 0 })
    for (const { kind, n } of men) {
      const by = out.map((_, i) => WHEN[kind]?.(Math.floor(i / side) / (waves - 1)) ?? 1), sum = by.reduce((a, q) => a + q, 0)
      let run = 0, gone = 0
      for (let i = 0; i < count; i++) {
        run += by[i]
        const upto = i === count - 1 ? n : Math.round((run / sum) * n), k = upto - gone
        gone = upto
        if (k > 0) { out[i].men.push([kind, k]); out[i].n += k }
      }
    }
    if (f.boss) {
      const at = out[Math.floor((waves - 1) * 0.72) * side]
      at.boss = f.boss; at.n++; at.gate = gates[0]
    }
    for (const p of out) p.over = Math.min(9, Math.max(0.6, p.n / 26))
    return out.filter(p => p.n > 0)
  }

  // ---- the turning of the day

  const enter = (phase: Phase, length: number) => {
    s.phase = phase; s.t = 0; s.left = s.length = length
    calm = 0; look = 0; asked = -9
    w.say({ t: 'pha', phase, day: s.day })
  }
  const invade = () => {
    parties = plan(s.forecast)
    s.toCome = total(s.forecast); holds = 0; tick = 0
    enter('giac', LENGTH.giac + (s.forecast.boss ? 20 : 0) + (s.day >= 10 ? 50 : s.day === 9 ? 20 : 0))
  }
  const dusk = () => {
    parties = []; s.toCome = 0
    enter('chieu', LENGTH.chieu + Math.min(DUSK_MORE, risers(w) * DUSK_EACH))
  }
  const night = () => {
    const none = risers(w) === 0
    enter('dem', none ? 3 : LENGTH.dem)
    // even on a quiet night whoever carries somebody puts him down
    w.dead.wake()
    if (!none) return
    s.report.quiet = true
    const n = QUIET_XP * s.day
    for (let i = 0; i < w.crew.length; i++) if (!w.crew[i].self.gone) w.as(i, () => w.me.xp(n, s.self.x, s.self.z)) // the generals take their share when they hear of the night
  }
  const dawn = () => {
    w.army.rout('chay')
    w.town.dawn(); w.band.dawn(); w.troops?.dawn()
    for (const { self: p } of w.crew) { p.hp = p.maxHp; p.down = 0 }
    enter('rangDong', LENGTH.rangDong)
  }
  const morning = () => {
    s.day++
    s.forecast = forecast(s.day); s.toCome = total(s.forecast)
    s.report = { day: s.day, killed: 0, gathered: 0, rose: 0, coins: 0, xp: 0, quiet: false, early: 0 }
    enter('sang', LENGTH.sang)
  }
  const onward = () => { if (s.day >= DAYS && !s.endless) enter('thang', Infinity); else morning() }

  /** fire, axe, and something in the way of the enemy: then the first day may begin in earnest */
  const ready = () => {
    if (!heart(s) || s.self.tool < 1) return false
    let wall = 0
    for (const b of s.works) if (!b.ruined) { if (b.kind === 'luy') wall++; else if (b.kind === 'chong' || b.kind === 'choiNo') return true }
    return wall >= 6
  }

  // ---- the invasion

  const land = (p: Party, dt: number) => {
    const g = p.gate
    if (p.said === 0) { p.said = 1; if (g.boats) w.say({ t: 'thuyen', gate: g.id, x: g.x, z: g.z, yaw: g.yaw }) }
    // the keels touch the sand first, then the men jump down
    if (s.t < p.t + (g.boats ? 1.8 : 0)) return
    if (p.said === 1) { p.said = 2; w.say({ t: 'dot', n: p.n, gate: g.id }) }
    const due = Math.min(p.n, Math.ceil(((s.t - p.t - (g.boats ? 1.8 : 0)) / p.over) * p.n))
    let k = Math.min(due - p.sent, fieldMax(w) - s.foes.n, 40)
    if (k <= 0) return
    const spread = 2.5 + Math.sqrt(p.n) * 0.45, tough = toughness(s.day)
    if (p.boss && p.sent * 2 >= p.n - 1) {
      const at = s.foes.n
      w.army.spawn(p.boss, 1, g.x, g.z, 0)
      if (s.foes.n > at) for (const q of s.pals) if (!q.gone) s.foes.hp[at] = s.foes.maxHp[at] *= 1.55
      w.say({ t: 'bossDen', kind: p.boss, x: g.x, y: w.land.y(g.x, g.z), z: g.z })
      p.boss = null; p.sent++; s.toCome--; k--
    }
    while (k > 0 && p.men.length) {
      // a handful of each kind in turn, so that a body of men is mixed from front to back
      const i = tick++ % p.men.length, m = p.men[i], n = Math.min(k, m[1], Math.max(1, Math.ceil(m[1] / 6)))
      const f = s.foes, was = f.n
      w.army.spawn(m[0], n, g.x, g.z, spread)
      if (tough !== 1) for (let j = was; j < f.n; j++) f.hp[j] = f.maxHp[j] = f.maxHp[j] * tough
      m[1] -= n; k -= n; p.sent += n; s.toCome -= n
      if (!m[1]) p.men.splice(i, 1)
    }
  }

  const invasion = (dt: number) => {
    let waiting = false
    for (const p of parties) if (p.sent < p.n) { waiting = true; if (s.t >= p.t) land(p, dt) }
    // nobody on the field and the next ones far off: they do not let us wait for long
    if (waiting && w.army.raiders() === 0 && s.t > 4) {
      const next = Math.min(...parties.filter(p => p.sent < p.n).map(p => p.t))
      if (next - s.t > 4) for (const p of parties) if (p.sent < p.n) p.t -= next - s.t - 4
    }
    if (!waiting && w.army.raiders() === 0) { if ((calm += dt) >= BREATH) dusk(); return }
    calm = 0
    if (s.left > 0) return
    if (s.chiefs.length && holds < HOLDS) { holds++; s.left += HOLD; s.length += HOLD; return }
    w.army.rout('rut')
    dusk()
  }

  // ---- what the others call

  return {
    forecast,

    horn() {
      if (s.phase !== 'sang') return false
      if (!heart(s)) { w.say({ t: 'khong', why: 'khac' }); return false }
      s.marks.firstDay = 1
      // before the clock of the first day runs there is no hurry, and so nothing to be paid for haste
      s.report.early = isFinite(s.left) && s.length > 0 ? Math.min(1, s.left / s.length) : 0
      w.say({ t: 'tuVa', early: s.report.early })
      invade()
      return true
    },

    next() {
      if (s.phase === 'chieu') {
        // bodies still lie about: only for one who asks twice
        if (risers(w) > 0 && s.time - asked > 5) { asked = s.time; return false }
        night(); return true
      }
      if (s.phase === 'dem' && s.report.quiet) { dawn(); return true }
      if (s.phase === 'rangDong') { onward(); return true }
      return false
    },

    goEndless() {
      s.endless = true
      if (s.phase === 'thang') morning()
    },

    step(dt) {
      // out in the country the morning is longer: nobody should have to choose between a journey and his walls
      const p = w.crew[0].self, slow = s.phase === 'sang' && !w.land.shut && Math.max(Math.abs(p.x), Math.abs(p.z)) > HALF ? AFIELD : 1
      if (isFinite(s.left)) s.left = Math.max(0, s.left - dt * slow)
      if (s.phase === 'thua' || s.phase === 'thang') return
      // the fire is out
      if ((s.phase === 'giac' || s.phase === 'dem') && !heart(s)) { enter('thua', Infinity); return }
      switch (s.phase) {
        case 'sang':
          if (!s.toCome) s.toCome = total(s.forecast)
          if (!s.report.day) s.report.day = s.day
          if (!s.marks.firstDay && s.day === 1) {
            if ((look -= dt) <= 0) { look = 0.5; if (ready()) { s.marks.firstDay = 1; s.left = s.length = FIRST } }
          } else if (s.left <= 0) invade()
          break
        case 'giac': invasion(dt); break
        case 'chieu':
          if (s.left <= 0) { night(); break }
          if ((look -= dt) > 0) break
          look = 0.5
          if (risers(w) === 0) s.left = Math.min(s.left, BREATH + 1)
          break
        case 'dem':
          if (s.left <= 0) { dawn(); break }
          if (s.report.quiet) break
          if (w.army.raiders() === 0 && (risers(w) === 0 || s.t > 32)) { if ((calm += dt) >= BREATH) dawn() } else calm = 0
          break
        case 'rangDong': if (s.left <= 0) onward()
      }
    },
  }
}
