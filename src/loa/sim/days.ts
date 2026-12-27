/** The clock: morning, invasion, dusk, night, dawn; who comes on which day, through which gate and in how many bodies. */
import { Rng } from '../../core/math.ts'
import { DAYS, LENGTH, QUIET_XP, heart } from '../core/data.ts'
import { HALF, isBoss, type BossKind, type Days, type FoeKind, type Forecast, type Gate, type Phase, type World } from '../core/types.ts'
import { risers } from './dead.ts'
import { makeLanding, type Men } from './landing.ts'
import { makeLife } from './life.ts'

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

export const total = (f: Forecast) => f.foes.reduce((a, q) => a + q.n, 0)

export function makeDays(w: World): Days {
  if (w.s.life) return makeLife(w)
  const { s } = w
  const shore = makeLanding(w)
  let holds = 0, calm = 0, look = 0, asked = -9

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

  // ---- the turning of the day

  const enter = (phase: Phase, length: number) => {
    s.phase = phase; s.t = 0; s.left = s.length = length
    calm = 0; look = 0; asked = -9
    w.say({ t: 'pha', phase, day: s.day })
  }
  const invade = () => {
    shore.begin(s.forecast, { span: SPAN(s.day), sides: n => SIDES(s.day, n), tough: toughness(s.day) })
    s.toCome = total(s.forecast); holds = 0
    enter('giac', LENGTH.giac + (s.forecast.boss ? 20 : 0) + (s.day >= 10 ? 50 : s.day === 9 ? 20 : 0))
  }
  const dusk = () => {
    shore.clear(); s.toCome = 0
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

  const invasion = (dt: number) => {
    const waiting = shore.step(s.t)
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
