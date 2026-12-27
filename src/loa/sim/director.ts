/**
 * Decides when they come, how many, from where, and what we hear of it. Every raid is drawn from the seed of the world and
 * its number, so the same world tells the same story whoever plays it and however often it is taken up again.
 */
import { Rng } from '../../core/math.ts'
import { heart } from '../core/data.ts'
import { AGE, AMBUSH, AMBUSH_FROM, AMBUSH_MOST, DAY, FIRST_RAIDS, GAP, GREAT_BY, GREAT_FROM, MERCY, ODDS, PRESET, TRIAL, WARN, type Raid, type Size } from '../core/life.ts'
import type { BossKind, FoeKind, Gate, State } from '../core/types.ts'

const MIN = 60
/** by how much the strength of a raid sways */
const SWAY = 0.25
/** every friend brings so many more of them; less than he is worth himself */
const FRIEND = 0.45
/** of raids that would fall into the night this share waits for the morning */
const SHY = 0.7

const TITLE: Record<'song' | 'ai', Record<'nho' | 'vua', string[]>> = {
  song: { nho: ['Thuyền cướp sông', 'Toán thuyền dò đường', 'Giặc biển'], vua: ['Thủy quân đổ bộ', 'Đoàn thuyền phương bắc'] },
  ai: { nho: ['Toán thám báo', 'Kỵ binh quấy phá', 'Giặc cỏ biên ải'], vua: ['Quân tiên phong', 'Đạo binh phương bắc'] },
}
const LED: Record<BossKind, string> = { toaDo: 'Toa Đô kéo quân', oMaNhi: 'Đoàn thuyền Ô Mã Nhi', thoatHoan: 'Thoát Hoan và đại quân' }
const AMBUSHED = ['Giặc đánh úp', 'Toán giặc lẻn vào']

const dice = (s: State, n: number, k = 0) => new Rng(s.seed * 6151 + n * 977 + k * 131 + 29)

/** minutes of peace before raid number `n`; as long as life is, mostly short and now and then very long */
export function peace(s: State, n: number): number {
  const L = s.life!, r = dice(s, n)
  if (n < FIRST_RAIDS.length) return FIRST_RAIDS[n] * Math.max(0.7, Math.min(1.4, PRESET[L.preset].gap))
  const [low, mean, high] = GAP, k = PRESET[L.preset].gap, span = high - low
  // the mean of an exponential cut off at `span`, solved once by hand for these three
  const v = low + Math.min(span, -Math.log(1 - r.next()) * (mean - low) * 1.1)
  return Math.max(low * Math.min(1, k * 1.3), v * k)
}

/** The next raid, from this moment on. `beaten`: the fire went out in the last one */
export function draw(s: State, gates: readonly Gate[], beaten = false): Raid {
  const L = s.life!, n = L.count, r = dice(s, n, 1), pre = PRESET[L.preset], fire = Math.max(1, heart(s))
  let size: Size = 'nho'
  if (n >= GREAT_FROM && L.calm >= GREAT_BY) size = 'lon'
  else { const v = r.next(), great = n >= GREAT_FROM && L.calm > 0 && fire > 1; size = v < ODDS.nho ? 'nho' : v < ODDS.nho + ODDS.vua ? 'vua' : great ? 'lon' : 'vua' }
  // one learns to walk first
  if (n === 0 || beaten) size = 'nho'
  const ambush = size === 'nho' && n >= AMBUSH_FROM && !beaten && r.chance(Math.min(0.8, AMBUSH * pre.ambush))
  let wait = (beaten ? Math.max(MERCY * Math.min(1.2, pre.gap), peace(s, n)) : peace(s, n)) * MIN
  // most of them wait for the light: whatever is left of the night, and a little of the morning
  const at = (d: number) => { const p = PARTS[s.phase as Part] ?? 0, day = DAY.sang + DAY.chieu + DAY.dem + DAY.rangDong; return (p + s.t + d) % day }
  const dusk = DAY.sang + DAY.chieu, dawn = dusk + DAY.dem + DAY.rangDong, h = at(wait)
  if (h > dusk && r.chance(SHY)) wait += dawn - h + r.range(20, 120)
  const boss = size === 'lon' && AGE[fire - 1].boss.length ? r.pick(AGE[fire - 1].boss) : null
  const from = boss === 'oMaNhi' ? 'song' : boss === 'thoatHoan' ? 'ai' : r.chance(0.45) ? 'song' : 'ai'
  const all = gates.map(g => g), first = all.filter(g => g.boats === (from === 'song'))
  for (const list of [all, first]) for (let i = list.length - 1; i > 0; i--) { const j = r.int(0, i), q = list[i]; list[i] = list[j]; list[j] = q }
  const many = size === 'nho' ? 1 : size === 'vua' ? r.int(1, 2) : r.int(2, all.length), pick = [...first, ...all.filter(g => !first.includes(g))].slice(0, many)
  const W = WARN[size], word = r.range(...W.word) * MIN, hint = r.chance(W.heard) ? r.range(...W.hint) * MIN : 0
  return {
    n, size, ambush, from, gates: pick.map(g => g.id), boss, title: ambush ? r.pick(AMBUSHED) : boss ? LED[boss] : r.pick(TITLE[from][size === 'nho' ? 'nho' : 'vua']),
    at: s.time + wait, word: ambush ? 0 : word, hint: ambush ? 0 : hint, stage: 'yen', foes: [], told: 0, sure: false,
  }
}
type Part = keyof typeof DAY
const PARTS: Record<Part, number> = { sang: 0, chieu: DAY.sang, dem: DAY.sang + DAY.chieu, rangDong: DAY.sang + DAY.chieu + DAY.dem }

/** The fire was raised: they come with all they have, and they say so. */
export function challenge(s: State, gates: readonly Gate[], level: number): Raid {
  const r = dice(s, s.life!.count, 3), A = AGE[level - 1], boss = A.boss.length ? A.boss[A.boss.length - 1] : null, from = boss === 'oMaNhi' ? 'song' : boss === 'thoatHoan' ? 'ai' : r.chance(0.5) ? 'song' : 'ai'
  const all = [...gates].sort((a, b) => +(b.boats === (from === 'song')) - +(a.boats === (from === 'song')))
  return { n: s.life!.count, size: 'lon', ambush: false, from, gates: all.slice(0, Math.max(2, level - 1)).map(g => g.id), boss, title: boss ? LED[boss] : 'Đại quân phương bắc', at: s.time + TRIAL * MIN, word: TRIAL * MIN, hint: 0, stage: 'yen', foes: [], told: 0, sure: false }
}

/** Who sets out, by the fire as it burns now. Whoever raises it after that has raised it for the next. */
export function arm(s: State, raid: Raid): void {
  const r = dice(s, raid.n, 2), A = AGE[Math.max(1, heart(s)) - 1], pals = s.pals.reduce((a, p) => a + (p.gone ? 0 : 1), 0)
  let n = A.men[raid.size] * PRESET[s.life!.preset].power * (1 + FRIEND * pals) * r.range(1 - SWAY, 1 + SWAY)
  if (raid.ambush) n = Math.min(n, A.men.vua * AMBUSH_MOST * PRESET[s.life!.preset].power)
  n = Math.max(3, Math.round(n))
  let left = n
  const foes: { kind: FoeKind; n: number }[] = []
  for (const k in A.kinds) if (k !== 'bo') {
    // whoever slips in by surprise brings no engines
    if (raid.ambush && (k === 'xe' || k === 'nem')) continue
    const m = Math.round(n * A.kinds[k as FoeKind]! * r.range(0.75, 1.25)); if (m > 0) { foes.push({ kind: k as FoeKind, n: m }); left -= m }
  }
  foes.unshift({ kind: 'bo', n: Math.max(1, left) })
  if (raid.boss) foes.push({ kind: raid.boss, n: 1 })
  raid.foes = foes
}
export const strength = (raid: Raid) => raid.foes.reduce((a, q) => a + q.n, 0)
