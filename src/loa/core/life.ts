/**
 * A living world. Time runs on by itself: day follows night whatever anybody does, the enemy comes when it suits him and
 * not because the sun has risen, and what he sends goes by how great the realm has become and not by how old it is. The
 * ten days of the story have none of this: there `State.life` is missing, and everything goes as it always has.
 *
 * Numbers live here; what is done with them in sim/life.ts and sim/director.ts.
 */
import type { BossKind, FoeKind, State } from './types.ts'

// ------------------------------------------------------------------ the clock

/** seconds of the parts of a day; twenty minutes in all */
export const DAY = { sang: 830, chieu: 120, dem: 240, rangDong: 10 } as const
/** Seconds of a beat: what ripens, grows back, is mended or paid does so with every beat, by day and by night. As long as a day of the story, so that a field is worth what it was. */
export const BEAT = 480

// ------------------------------------------------------------------ kinds of worlds

/** No world ends by itself, whatever befalls it: it is gone when whoever made it takes it away, and not before. */
export type Preset = 'lapQuoc' | 'thaiBinh' | 'bienAi'
export interface PresetInfo { name: string; text: string; /** times as long between two raids, times as strong, times as often unannounced, times as much paid */ gap: number; power: number; ambush: number; reward: number }
export const PRESET: Record<Preset, PresetInfo> = {
  lapQuoc: { name: 'Lập quốc', text: 'Tay trắng dựng nước. Giặc lâu lâu mới tới.', gap: 1, power: 1, ambush: 1, reward: 1 },
  thaiBinh: { name: 'Thái bình', text: 'Giặc thưa và ít. Thong thả xây, thong thả đi.', gap: 1.9, power: 0.65, ambush: 0.4, reward: 1 },
  bienAi: { name: 'Biên ải', text: 'Giặc dày, hay đánh úp. Thưởng cũng nhiều.', gap: 0.5, power: 1.15, ambush: 2, reward: 1.4 },
}
export const PRESETS = Object.keys(PRESET) as Preset[]

// ------------------------------------------------------------------ how great the realm is

export type Size = 'nho' | 'vua' | 'lon'
/**
 * Until the ages of history come in, the level of the fire is the age: whoever raises it chooses a harder world. Within
 * an age the enemy does not grow. Men of a small, a middling and a great raid; who they are, in shares of the whole; who
 * may lead a great one; coins of tax with every beat when as many live there as the houses of that age can hold; what a
 * fallen foe brings against WORTH (raising the fire to the third and fourth level calls great hosts, which alone would pay for the next).
 */
export interface Age { men: Record<Size, number>; kinds: Partial<Record<FoeKind, number>>; boss: BossKind[]; tax: number; folk: number; pay: number }
export const AGE: Age[] = [
  { men: { nho: 7, vua: 14, lon: 14 }, kinds: { bo: 1 }, boss: [], tax: 15, folk: 2, pay: 1 },
  { men: { nho: 26, vua: 56, lon: 100 }, kinds: { bo: 0.72, cung: 0.18, ky: 0.1 }, boss: [], tax: 65, folk: 4, pay: 1 },
  { men: { nho: 76, vua: 165, lon: 290 }, kinds: { bo: 0.6, cung: 0.17, ky: 0.12, khien: 0.095, xe: 0.015 }, boss: ['toaDo'], tax: 210, folk: 6, pay: 0.6 },
  { men: { nho: 190, vua: 410, lon: 720 }, kinds: { bo: 0.565, cung: 0.17, ky: 0.105, khien: 0.115, xe: 0.015, nem: 0.015, phap: 0.015 }, boss: ['toaDo', 'oMaNhi'], tax: 480, folk: 9, pay: 0.5 },
  { men: { nho: 460, vua: 1000, lon: 1900 }, kinds: { bo: 0.57, cung: 0.17, ky: 0.11, khien: 0.11, xe: 0.012, nem: 0.012, phap: 0.016 }, boss: ['toaDo', 'oMaNhi', 'thoatHoan'], tax: 1880, folk: 12, pay: 1 },
]
/** Fewer of them come than in the story, so each is worth more: experience, and coins at the pyre or on the spot. */
export const WORTH = { xp: 1.7, coin: 1.25 }

// ------------------------------------------------------------------ raids

/** minutes between two raids: never fewer than the first, never more than the last, on the mean the middle one */
export const GAP = [12, 35, 75] as const
/** minutes until the first of all, once the fire burns and something stands in their way; until the second */
export const FIRST_RAIDS = [7, 14] as const
/** Whoever raises the fire to this level or higher is heard of far away: a great host sets out, and is here in so many minutes. */
export const TRIAL_FROM = 3, TRIAL = 10
/** after the fire has gone out */
export const MERCY = 45
/** how often each size comes; a great one never twice in a row, never before so many raids, and at the latest after so many without */
export const ODDS: Record<Size, number> = { nho: 0.6, vua: 0.3, lon: 0.1 }, GREAT_FROM = 4, GREAT_BY = 14
/** share of small raids nobody hears of, at the most so much of a middling one, never among the first few */
export const AMBUSH = 0.3, AMBUSH_MOST = 0.4, AMBUSH_FROM = 3
/** minutes before they come that a declaration reaches us, and how much earlier still the first rumour does; how likely there is a rumour at all */
export const WARN: Record<Size, { word: readonly [number, number]; hint: readonly [number, number]; heard: number }> = {
  nho: { word: [4, 5.5], hint: [2, 4], heard: 0.5 }, vua: { word: [5, 8], hint: [3, 5], heard: 0.8 }, lon: { word: [8.5, 10], hint: [3, 4], heard: 1 },
}
/** minutes an outpost on their way adds for each of its levels, at the most in all; seconds of alarm it gives before an ambush */
export const WATCH = 1, WATCH_MOST = 3, WATCH_ALARM = 75
/** seconds a raid lasts at the longest before they turn back */
export const LAST: Record<Size, number> = { nho: 240, vua: 330, lon: 540 }
/** what is left of the goods and coins when the fire has gone out; so many houses fall with it */
export const LEFT = 0.6, FALLEN = 4

/** 'yen' nobody knows of it, 'tin' there are rumours, 'tuyen' it was declared, 'danh' they are here */
export type Stage = 'yen' | 'tin' | 'tuyen' | 'danh'
export interface Raid {
  n: number; size: Size; ambush: boolean
  /** by sea or through the pass, the numbers of the gates */
  from: 'song' | 'ai'; gates: number[]; boss: BossKind | null; title: string
  /** seconds of the world: when they arrive; how long before that the word is due, and the rumour (0 none) */
  at: number; word: number; hint: number
  stage: Stage
  /** settled when the first news comes, by the fire as it burns then */
  foes: { kind: FoeKind; n: number }[]
  /** declared: how many as far as we know, and whether that is certain */
  told: number; sure: boolean
}
/** Somebody rides in with news. */
export interface Rider { x: number; y: number; z: number; face: number; speed: number; /** what he will say; '' it is said and he rides home */ news: 'tin' | 'tuyen' | ''; gate: number; t: number }
/** One line of the chronicle. */
export interface Deed { at: number; day: number; what: 'lap' | 'thang' | 'thoat' | 'mat' | 'nhom' | 'lua' | 'tuong'; n: number; text: string }

export interface Life {
  preset: Preset
  raid: Raid | null
  /** raids so far, how many since the last great one, how many were beaten */
  count: number; calm: number; won: number
  /** seconds of the world when the next beat is due; when the fire went out last, 0 never */
  beat: number; out: number
  /** the fire was raised to this level and the enemy has not been beaten for it yet; 0 none. Until then it goes no higher */
  trial: number
  /** the dead who walk tonight or are about to */
  dead: number
  rider: Rider | null
  log: Deed[]
}
export const newLife = (preset: Preset): Life => ({ preset, raid: null, count: 0, calm: 0, won: 0, beat: BEAT, out: 0, trial: 0, dead: 0, rider: null, log: [] })

// ------------------------------------------------------------------ what one asks of the hour. Three questions that were one as long as the enemy came with the day

/** the enemy is attacking */
export const atWar = (s: State) => (s.life ? s.life.raid?.stage === 'danh' : s.phase === 'giac')
/** the dead walk */
export const haunted = (s: State) => s.phase === 'dem' && (!s.life || s.life.dead > 0)
/** nobody is safe out of doors */
export const danger = (s: State) => atWar(s) || haunted(s)
/** time to build, to talk, to walk */
export const quiet = (s: State) => (s.life ? s.phase !== 'thua' && !danger(s) : s.phase === 'sang')
/** the fight is over and somebody has to bring them in */
export const gathering = (s: State) => (s.life ? quiet(s) && s.bodies.length > 0 : s.phase === 'chieu')
/** what grows back and what comes back counts these: days of the story, beats of a living world */
export const age = (s: State) => (s.life ? 1 + Math.floor(s.time / BEAT) : s.day)
/** how far along things are, for whatever grows with the days of the story: there the day, here the fire */
export const grown = (s: State) => (s.life ? [1, 1, 3, 5, 7, 9][s.works.find(w => w.kind === 'loi' && !w.ruined)?.level ?? 0] : s.day)
/** how many times its price a fallen foe is worth; a fire that has gone out still counts as what it was, or a lost fight would pay better than a won one */
export const bounty = (s: State) => (s.life ? WORTH.coin * PRESET[s.life.preset].reward * AGE[Math.max(0, (s.works.find(w => w.kind === 'loi')?.level ?? 1) - 1)].pay : 1)
/** seconds until they come, as far as anybody knows; Infinity */
export const coming = (s: State) => (s.life ? (s.life.raid?.stage === 'tuyen' ? Math.max(0, s.life.raid.at - s.time) : Infinity) : s.phase === 'sang' ? s.left : Infinity)
