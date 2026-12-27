/**
 * The hours of a living world: day and night go round, a beat pays and mends, and a raid lives its life: nobody knows of it,
 * there are rumours, it is declared, they are here, they are gone. News is brought by a rider who really comes in through
 * the gate. When the fire goes out the realm is robbed and set back and never ended: whatever is lost, a handful of sticks and stones lights it again.
 */
import { clamp } from '../../core/math.ts'
import { WORK, heart } from '../core/data.ts'
import { AGE, BEAT, DAY, FALLEN, LAST, LEFT, TRIAL_FROM, WATCH, WATCH_ALARM, WATCH_MOST, atWar, type Deed, type Raid } from '../core/life.ts'
import { RES, isBoss, isDead, FOES, type Days, type Forecast, type Phase, type World } from '../core/types.ts'
import { risers } from './dead.ts'
import { arm, challenge, draw, strength } from './director.ts'
import { makeLanding } from './landing.ts'
import { gait, makeWalk } from './walk.ts'

/** the messenger: how fast he rides, how near he comes, how long he rests; whatever holds him up, after so long it is told */
const RIDE = 11.5, NEAR = 9, REST = 3.5, OVERDUE = 45
/** seconds with nobody left until the fight counts as over; seconds a leader of theirs holds the end back */
const BREATH = 2.5, HOLD = 60
/** seconds between now and their coming when one blows the horn at them */
const CALLED = 45
/** lines the chronicle keeps */
const LINES = 60
const NEXT: Partial<Record<Phase, Phase>> = { sang: 'chieu', chieu: 'dem', dem: 'rangDong', rangDong: 'sang' }

export function makeLife(w: World): Days {
  const { s } = w, L = s.life!, shore = makeLanding(w), ride = makeWalk(w)
  let look = 0, over = 0, began = 0, killed = 0, alarmed = false, way = gait(3, 0, 0)

  const gate = (id: number) => w.land.gates.find(g => g.id === id) ?? w.land.gates[0]
  const note = (what: Deed['what'], text: string, n = 0) => { L.log.push({ at: Math.round(s.time), day: s.day, what, n, text }); if (L.log.length > LINES) L.log.shift() }

  // ---------------------------------------------------------------- what is known

  /** how many levels of outposts stand on their way */
  const watch = (raid: Raid) => {
    let n = 0
    for (const b of s.works) if (b.kind === 'don' && !b.ruined) {
      const a = Math.atan2(b.x, b.z)
      if (raid.gates.some(id => { const g = gate(id), d = Math.abs(Math.atan2(g.x, g.z) - a); return Math.min(d, Math.PI * 2 - d) < 1 })) n += b.level
    }
    return Math.min(WATCH_MOST, n * WATCH)
  }
  /** as the interface and the friends see it: nothing before the first news, then only where, then everything as far as we know */
  const known = (): Forecast => {
    const r = L.raid
    if (!r || r.stage === 'yen') return { day: s.day, title: '', foes: [], gates: [], boss: null }
    if (r.stage === 'tin') return { day: s.day, title: 'Có tin giặc', foes: [], gates: r.gates.slice(0, 1), boss: null }
    const k = r.stage === 'danh' || r.sure ? 1 : r.told / Math.max(1, strength(r))
    // what the messenger did not count he rounds
    const say = (n: number) => { const v = n * k; return k === 1 ? n : v < 12 ? Math.max(1, Math.round(v)) : v < 100 ? Math.round(v / 5) * 5 : Math.round(v / 50) * 50 }
    return { day: s.day, title: r.title, foes: r.foes.map(q => ({ kind: q.kind, n: isBoss(q.kind) ? 1 : say(q.n) })).filter(q => q.n > 0), gates: r.gates, boss: r.boss }
  }
  const show = () => { s.forecast = known() }

  // ---------------------------------------------------------------- the life of a raid

  const plan = (beaten = false) => { L.raid = draw(s, w.land.gates, beaten); L.count++; L.calm = L.raid.size === 'lon' ? 0 : L.calm + 1; alarmed = false; show() }

  /** the fire was raised: whoever was on the way joins those who come now */
  const raised = (level: number) => {
    note('lua', '', level)
    if (level < TRIAL_FROM) return
    L.trial = level
    if (L.raid?.stage === 'danh') return
    if (!L.raid) L.count++
    L.raid = challenge(s, w.land.gates, level); L.calm = 0; L.rider = null; alarmed = false; s.marks.firstDay = 1
    show()
  }

  /** the news is with us */
  const tell = (what: 'tin' | 'tuyen') => {
    const r = L.raid
    if (!r || r.stage === 'danh' || (what === 'tin' && r.stage !== 'yen')) return
    if (!r.foes.length) arm(s, r)
    r.stage = what
    if (what === 'tuyen') { const n = strength(r), more = watch(r); r.sure = more > 0; r.told = r.sure ? n : Math.max(1, Math.round(n * (0.75 + ((r.n * 0.618) % 1) * 0.5))) }
    show()
    w.say({ t: 'tin', what, n: r.told, sure: r.sure, title: r.title, gates: r.gates, left: Math.max(0, r.at - s.time), boss: r.boss })
  }
  const send = (news: 'tin' | 'tuyen') => {
    const r = L.raid!, g = gate(r.gates[0]), d = Math.hypot(g.x, g.z) || 1, x = g.x * (1 - 6 / d), z = g.z * (1 - 6 / d)
    L.rider = { x, y: w.land.y(x, z), z, face: Math.atan2(-x, -z), speed: 0, news, gate: g.id, t: 0 }
    way = gait(3, x, z)
  }
  const gallop = (dt: number) => {
    const q = L.rider
    if (!q) return
    q.t += dt
    if (q.news) {
      const there = ride.go(q, way, 0, NEAR - 1.5, 2.2, RIDE, dt) || Math.hypot(q.x, q.z) < NEAR
      if (there || q.t > OVERDUE) { const news = q.news; q.news = ''; q.t = 0; tell(news) }
    } else if (q.t < REST) ride.halt(q, dt)
    else {
      const g = gate(q.gate)
      if (ride.go(q, way, g.x, g.z, 5, RIDE * 0.8, dt) || q.t > OVERDUE) { L.rider = null; return }
    }
    q.y += (Math.max(w.land.y(q.x, q.z), -0.9) - q.y) * Math.min(1, dt * 14)
  }

  const attack = () => {
    const r = L.raid!
    if (!r.foes.length) arm(s, r)
    r.stage = 'danh'; r.told = strength(r); r.sure = true
    began = s.time; over = 0; killed = s.killed
    s.toCome = r.told
    s.report = { day: s.day, killed: 0, gathered: 0, rose: 0, coins: 0, xp: 0, quiet: false, early: s.report.early }
    shore.begin({ day: s.day, title: r.title, foes: r.foes, gates: r.gates, boss: r.boss }, { span: r.size === 'lon' ? 120 : r.size === 'vua' ? 75 : 30, sides: n => (r.size === 'lon' ? Math.min(n, 3) : Math.min(n, 2)), tough: 1 })
    show()
    w.say({ t: 'tran', what: 'den', n: r.told, title: r.title, gates: r.gates, ambush: r.ambush, boss: r.boss, killed: 0, coins: 0 })
  }
  /** the living among them who are still here */
  const enemies = () => { const f = s.foes; let n = 0; for (let i = 0; i < f.n; i++) if (!f.den[i] && f.hp[i] > 0 && !isDead(FOES[f.kind[i]])) n++; return n }
  const battle = (dt: number) => {
    const r = L.raid!, waiting = shore.step(s.time - began)
    if (!waiting && (look -= dt) <= 0) { look = 0.25; if (enemies() === 0) { if ((over += 0.25) >= BREATH) return end('thang') } else over = 0 }
    const last = LAST[r.size] + (s.chiefs.length ? HOLD : 0)
    // they have had enough: whoever still stands turns back
    if (s.time - began > last) end('thoat')
  }
  const end = (how: 'thang' | 'thoat' | 'mat') => {
    const r = L.raid!
    // beaten or gone, they were stood up to; after a loss the fire is a step lower anyhow
    if (r.size === 'lon') L.trial = 0
    shore.clear(); s.toCome = 0
    if (how !== 'thang') w.army.rout('rut')
    if (how !== 'mat') L.won++
    s.report.early = 0
    const n = s.killed - killed
    if (how === 'thang' && (r.size !== 'nho' || r.boss)) note('thang', r.title, n); else if (how === 'thoat') note('thoat', r.title, n)
    w.say({ t: 'tran', what: how, n: r.told, title: r.title, gates: r.gates, ambush: r.ambush, boss: r.boss, killed: n, coins: Math.round(s.report.coins) })
    plan(how === 'mat')
    // it was raised in the middle of another fight: now they come for that
    if (L.trial && how !== 'mat') raised(L.trial)
    // those who fall by night do not wait for the next one
    if (s.phase === 'dem' && s.left > 40) wake()
  }

  // ---------------------------------------------------------------- day and night

  const wake = () => { s.report.quiet = risers(w) === 0; w.dead.wake() }
  const count = () => {
    const f = s.foes; let n = 0
    for (let i = 0; i < f.n; i++) if (!f.den[i] && f.hp[i] > 0 && isDead(FOES[f.kind[i]])) n++
    L.dead = s.phase === 'dem' ? n + (s.t < 30 ? risers(w) : 0) : 0
  }
  const turn = () => {
    const to = NEXT[s.phase] ?? 'sang'
    if (to === 'rangDong') w.army.rout('xac')
    if (to === 'sang') s.day++
    s.phase = to; s.t = 0; s.left = s.length = DAY[to as keyof typeof DAY]
    if (to === 'dem') wake()
    count()
    w.say({ t: 'pha', phase: to, day: s.day })
  }

  /** What a living realm brings by itself: taxes from those who live there, more when the houses are full and outposts hold the land; and everything that goes with the days in the story. */
  const pay = () => {
    const h = heart(s)
    w.town.dawn(); w.band.dawn(); w.troops.dawn()
    for (const { self: p } of w.crew) if (p.down <= 0) p.hp = p.maxHp
    if (!h) return
    const A = AGE[h - 1], forts = s.works.reduce((a, b) => a + (b.kind === 'don' && !b.ruined ? b.level : 0), 0), n = Math.round(A.tax * (0.35 + 0.65 * clamp(s.folk.length / A.folk)) * (1 + 0.06 * forts) * w.best('tien', 1))
    w.town.gain('tien', n)
    w.say({ t: 'thue', n, folk: s.folk.length })
  }

  // ---------------------------------------------------------------- the fire goes out

  const out = (): boolean => {
    const b = s.works.find(q => q.kind === 'loi')
    if (!b) return false
    L.out = s.time
    // they take what they can carry, and burn what stands nearest
    for (const r of RES) s.stock[r] = Math.floor(s.stock[r] * LEFT)
    const near = s.works.filter(q => q !== b && !q.ruined && !WORK[q.kind].line && q.kind !== 'don').sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z)).slice(0, FALLEN)
    for (const q of near) w.town.hurt(q.id, 1e9, q.x, q.z)
    note('mat', L.raid?.stage === 'danh' ? L.raid.title : 'Xác sống', s.killed - killed)
    if (L.raid?.stage === 'danh') end('mat')
    else { w.army.rout('rut'); w.army.rout('xac'); w.say({ t: 'tran', what: 'mat', n: 0, title: '', gates: [], ambush: false, boss: null, killed: 0, coins: 0 }); plan(true) }
    return true
  }

  // ---------------------------------------------------------------- what the others call

  /** fire, axe, and something in their way: from then on somebody may come */
  const ready = () => heart(s) > 0 && s.self.tool > 0 && s.works.filter(b => !b.ruined && (b.kind === 'luy' || b.kind === 'chong' || b.kind === 'choiNo')).length >= 6
  if (!s.marks.firstDay && !isFinite(s.left)) { s.left = s.length = DAY.sang }
  // a world is kept while nobody fights: whoever was on the way is still on the way
  if (L.raid?.stage === 'danh') { L.raid.stage = 'tuyen'; L.raid.at = s.time + 30 }
  L.dead = 0
  show()

  return {
    forecast: () => known(),
    /** the horn: whoever is on his way comes at once, and if nobody is, somebody takes it as a challenge */
    horn() {
      if (atWar(s) || !heart(s)) { w.say({ t: 'khong', why: 'khac' }); return false }
      s.marks.firstDay = 1
      if (!L.raid) plan()
      const r = L.raid!, left = r.at - s.time
      if (left < CALLED) return false
      if (r.ambush) { r.ambush = false; r.word = 1 }
      s.report.early = Math.min(1, left / (20 * 60))
      r.at = s.time + CALLED
      w.say({ t: 'tuVa', early: s.report.early })
      tell('tuyen')
      return true
    },
    next: () => false,
    goEndless() {},
    fireOut: out, raised,
    step(dt) {
      s.left = Math.max(0, s.left - dt)
      if (s.phase === 'thua') return
      if (s.left <= 0) turn()
      if (s.phase === 'dem') { if ((look -= dt) <= 0) { look = 0.5; count() } } else L.dead = 0
      gallop(dt)
      if (s.time >= L.beat && !atWar(s)) { while (L.beat <= s.time) L.beat += BEAT; pay() }
      if (!s.marks.firstDay) { if (s.t % 1 < dt && ready()) s.marks.firstDay = 1; else return }
      if (!L.raid) { plan(); return }
      const r = L.raid
      if (r.stage === 'danh') { battle(dt); return }
      // nobody marches on cold ashes: the time counts from when the fire burns again
      if (!heart(s)) { r.at += dt; return }
      const left = r.at - s.time, more = watch(r) * 60
      if (left <= 0) { attack(); return }
      if (r.ambush) {
        // the outpost sees them first; without one it is the dust before the gate
        if (!alarmed && left < (more ? WATCH_ALARM : 12)) { alarmed = true; if (!r.foes.length) arm(s, r); r.stage = 'tuyen'; r.told = strength(r); r.sure = more > 0; show(); w.say({ t: 'tin', what: 'up', n: r.told, sure: r.sure, title: r.title, gates: r.gates, left, boss: null }) }
        return
      }
      if (L.rider?.news) return
      if (r.stage !== 'tuyen' && left < r.word + more) send('tuyen')
      else if (r.stage === 'yen' && r.hint && left < r.word + r.hint + more) send('tin')
    },
  }
}
/** a place where the raid is to be drawn on the chart, 0 the day it was declared .. 1 at the gate */
export const onTheWay = (r: Raid, now: number) => clamp(1 - (r.at - now) / Math.max(60, r.word))
