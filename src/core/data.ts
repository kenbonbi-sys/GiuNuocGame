/** Names, prices and numbers. Balance lives here so it can be tuned without touching logic. */
import type { BuildKind, EnemyKind, Res, SpellKind, Stock, Weapon } from './types.ts'

export type Cost = Partial<Stock>
export const RES: Res[] = ['tre', 'da', 'dong', 'lua']
export const RES_NAME: Record<Res, string> = { tre: 'Tre', da: 'Đá', dong: 'Đồng', lua: 'Lúa' }

export interface BuildInfo {
  name: string
  /** one line, what it does */
  blurb: string
  cost: [Cost, Cost, Cost]
  hp: [number, number, number]
  /** where it may stand */
  on: ('dat' | 'song' | 'bai')[]
  /** night after which it becomes available (1 = from the first day) */
  from: number
  /** what the next level adds */
  up: [string, string]
}

export const BUILD: Record<BuildKind, BuildInfo> = {
  choiNo: {
    name: 'Chòi nỏ', blurb: 'Bắn quái từ xa. Đất càng cao bắn càng xa.',
    cost: [{ tre: 10 }, { tre: 12, dong: 4 }, { tre: 18, dong: 10 }], hp: [150, 230, 330],
    on: ['dat', 'bai'], from: 1, up: ['Bắn nhanh hơn, đau hơn', 'Nỏ liên châu: hai mũi một lần'],
  },
  baiCoc: {
    name: 'Bãi cọc', blurb: 'Nước rút là quái phía trên bị cọc đâm.',
    cost: [{ tre: 6 }, { tre: 10, dong: 2 }, { tre: 16, dong: 6 }], hp: [1, 1, 1],
    on: ['dat', 'song', 'bai'], from: 1, up: ['Cọc bịt đồng, đâm mạnh hơn', 'Cọc lim, đâm rất mạnh'],
  },
  ruong: {
    name: 'Ruộng lúa', blurb: 'Mỗi sáng được lúa. Đêm bị ngập thì có phù sa, được gấp đôi.',
    cost: [{ tre: 3, lua: 3 }, { lua: 9 }, { lua: 16 }], hp: [80, 120, 160],
    on: ['dat', 'bai'], from: 1, up: ['Thêm lúa mỗi sáng', 'Ruộng bậc thang trĩu bông'],
  },
  luyTre: {
    name: 'Lũy tre', blurb: 'Chặn đường quái. Sáng ra tre tự mọc lại.',
    cost: [{ tre: 5 }, { tre: 9 }, { tre: 14 }], hp: [260, 430, 700],
    on: ['dat', 'song', 'bai'], from: 2, up: ['Dày hơn, có gai', 'Tre đằng ngà, rất khó phá'],
  },
  nhaSan: {
    name: 'Nhà sàn', blurb: 'Thêm hai người dân đi nhặt tài nguyên.',
    cost: [{ tre: 8, lua: 5 }, { tre: 12, lua: 10 }, { tre: 18, lua: 16 }], hp: [160, 220, 300],
    on: ['dat'], from: 2, up: ['Thêm hai người dân', 'Thêm hai người dân nữa'],
  },
  mieu: {
    name: 'Miếu thờ', blurb: 'Linh khí hồi nhanh hơn, dùng phép được nhiều hơn.',
    cost: [{ da: 8, lua: 5 }, { da: 12, dong: 4 }, { da: 18, dong: 8 }], hp: [200, 280, 380],
    on: ['dat'], from: 2, up: ['Hồi linh khí nhanh hơn', 'Phép mạnh thêm một phần tư'],
  },
  loDuc: {
    name: 'Lò đúc', blurb: 'Đúc vũ khí mới cho thủ lĩnh, từ nỏ tới súng thần cơ.',
    cost: [{ da: 8, dong: 4 }, { da: 12, dong: 8 }, { da: 16, dong: 14 }], hp: [220, 300, 400],
    on: ['dat'], from: 2, up: ['Đúc Hỏa Hổ phun lửa', 'Đúc Súng Thần Cơ'],
  },
  thanCo: {
    name: 'Ụ thần cơ', blurb: 'Pháo đồng nổ cả đám. Ngập nước là ướt thuốc, không bắn được.',
    cost: [{ da: 9, dong: 6 }, { da: 13, dong: 10 }, { da: 18, dong: 16 }], hp: [200, 300, 420],
    on: ['dat'], from: 3, up: ['Nổ rộng hơn', 'Nạp đạn nhanh, nổ rất đau'],
  },
  chieng: {
    name: 'Giàn chiêng', blurb: 'Tiếng chiêng làm quái chậm lại, chòi quanh đó bắn nhanh hơn.',
    cost: [{ tre: 6, dong: 7 }, { dong: 12 }, { dong: 20 }], hp: [180, 260, 360],
    on: ['dat'], from: 3, up: ['Vang xa hơn', 'Vang rất xa, chậm rất lâu'],
  },
}
export const BUILD_ORDER: BuildKind[] = ['choiNo', 'baiCoc', 'ruong', 'luyTre', 'nhaSan', 'mieu', 'loDuc', 'thanCo', 'chieng']

export const RAISE_COST: Cost[] = [{ da: 5 }, { da: 10 }]
export const MAX_RAISE = 2

export interface EnemyInfo {
  name: string
  hp: number
  /** speed in water / on land, units per second */
  sw: number
  sl: number
  /** damage per bite, seconds between bites */
  dmg: number
  every: number
  armor: number
  radius: number
  /** linh khí per kill */
  linh: number
  /** chance to drop bronze */
  drop: number
  /** 0 ignores buildings, 1 always stops to attack them */
  aggro: number
}
export const ENEMY: Record<EnemyKind, EnemyInfo> = {
  tom:         { name: 'Tôm binh', hp: 40, sw: 4.8, sl: 2.8, dmg: 7, every: 0.9, armor: 0, radius: 0.55, linh: 1.6, drop: 0.12, aggro: 0.4 },
  cua:         { name: 'Cua đá', hp: 170, sw: 3.4, sl: 2.4, dmg: 17, every: 1.2, armor: 4, radius: 0.95, linh: 4, drop: 0.4, aggro: 0.75 },
  echNo:       { name: 'Ễnh ương', hp: 52, sw: 4.0, sl: 3.2, dmg: 70, every: 0.8, armor: 0, radius: 0.7, linh: 3, drop: 0.22, aggro: 1 },
  maDa:        { name: 'Ma da', hp: 60, sw: 3.0, sl: 3.0, dmg: 10, every: 1.0, armor: 0, radius: 0.6, linh: 4, drop: 0.12, aggro: 0 },
  thuongLuong: { name: 'Thuồng luồng', hp: 560, sw: 3.7, sl: 1.8, dmg: 34, every: 1.5, armor: 4, radius: 1.5, linh: 14, drop: 1, aggro: 0.6 },
  aoAnh:       { name: 'Ảo ảnh', hp: 42, sw: 4.2, sl: 4.2, dmg: 7, every: 1.0, armor: 0, radius: 0.9, linh: 1, drop: 0, aggro: 0.4 },
  hoTinh:      { name: 'Hồ Tinh', hp: 1500, sw: 3.4, sl: 3.6, dmg: 26, every: 1.1, armor: 2, radius: 1.7, linh: 40, drop: 1, aggro: 0.5 },
  mocTinh:     { name: 'Mộc Tinh', hp: 3000, sw: 1.5, sl: 1.35, dmg: 60, every: 2.2, armor: 5, radius: 2.4, linh: 60, drop: 1, aggro: 1 },
  nguTinh:     { name: 'Ngư Tinh', hp: 5000, sw: 4.2, sl: 0.9, dmg: 80, every: 2.6, armor: 5, radius: 3.2, linh: 80, drop: 1, aggro: 1 },
}
/** One line about each, for whoever points at it. */
export const FOE_SAYS: Record<EnemyKind, string> = {
  tom: 'Yếu nhưng nhanh và kéo cả đàn.',
  cua: 'Vỏ cứng, chịu đòn giỏi, đi chậm.',
  echNo: 'Nhảy tới công trình rồi tự nổ. Hạ nó từ xa.',
  maDa: 'Trồi lên từ chỗ ngập, đi xuyên lũy tre.',
  thuongLuong: 'To và dai sức, cắn rất đau.',
  aoAnh: 'Bóng giả của Hồ Tinh, chạm là tan.',
  hoTinh: 'Trùm. Phóng lửa cáo làm chòi ngừng bắn.',
  mocTinh: 'Trùm. Đập sập công trình, sợ lửa và pháo.',
  nguTinh: 'Trùm. Rất khỏe khi bơi, mắc cạn thì yếu.',
}
export const RES_SAYS: Record<Res, string> = {
  tre: 'Chặt ở bụi tre. Dựng chòi, cọc và lũy.',
  da: 'Đẽo ở núi đá. Nâng đất, xây miếu, lò, ụ pháo.',
  dong: 'Đào ở mỏ hoặc rơi ra từ quái. Nâng cấp và đúc vũ khí.',
  lua: 'Ruộng cho mỗi sáng. Dựng nhà sàn, nâng ruộng.',
}
export const BOSS_TITLE: Partial<Record<EnemyKind, string>> = {
  hoTinh: 'Cáo chín đuôi Hồ Tây',
  mocTinh: 'Cây chiên đàn nghìn năm',
  nguTinh: 'Quái vật biển Đông',
}

/** Boss moves: seconds from the start of the act until it lands, and until it ends. `Enemy.act` / `actT` follow this. */
export const ACT = {
  can:      { hit: 0.45, total: 0.85 }, // Hồ Tinh lunges and bites
  hoaLy:    { hit: 0.7, total: 1.2 },   // Hồ Tinh fans her tails and throws fox fire at towers
  phanThan: { hit: 0.6, total: 1.1 },   // Hồ Tinh splits into illusions
  dap:      { hit: 1.15, total: 2.0 },  // Mộc Tinh lifts both arms and slams
  re:       { hit: 1.0, total: 1.8 },   // Mộc Tinh drives a fist into the ground, roots burst up elsewhere
  phun:     { hit: 1.0, total: 1.6 },   // Ngư Tinh rears and spits a ball of water
  huc:      { hit: 1.4, total: 2.4 },   // Ngư Tinh rams
} as const
export type ActName = keyof typeof ACT

export interface SpellInfo { name: string; god: string; blurb: string; cost: number; cd: number; r: number; from: number; key: string }
export const SPELL: Record<SpellKind, SpellInfo> = {
  nui:  { name: 'Nâng Núi', god: 'Sơn Tinh', blurb: 'Đất trồi lên, hất tung quái và chặn nước.', cost: 20, cd: 5, r: 4.4, from: 1, key: 'Q' },
  no:   { name: 'Mưa Nỏ Thần', god: 'Thần Kim Quy', blurb: 'Tên vàng trút xuống một vùng.', cost: 28, cd: 9, r: 5.5, from: 2, key: 'E' },
  xich: { name: 'Xích Trống Đồng', god: 'Hồn trống đồng', blurb: 'Xích vàng trói quái lại rồi nổ thành sao.', cost: 40, cd: 15, r: 7.5, from: 3, key: 'R' },
  rong: { name: 'Rồng Hút Nước', god: 'Lạc Long Quân', blurb: 'Rồng uống cạn hai nấc nước. Quái mắc cạn hết.', cost: 70, cd: 40, r: 40, from: 4, key: 'F' },
}
export const SPELL_ORDER: SpellKind[] = ['nui', 'no', 'xich', 'rong']
/** Spell timing in seconds after the cast. The sim and the effects both follow it. */
export const SPELL_T = {
  nui: { hit: 0.15, up: 0.5 },                       // foes tossed; the tile has finished rising
  no: { first: 0.45, last: 2.05, bolts: 24, fall: 0.3 }, // each bolt is a `ban` event of kind 'troi', `fall` seconds long
  xich: { bind: 0.55, burst: 3.5 },                  // chains catch; star burst
  rong: { drink: 1.2, end: 7 },                      // the water starts to drop; the dragon has gone
} as const

/** The iron-horse dash. */
export const DASH = { time: 0.55, dist: 9.5, cd: 3.5, dmg: 25 } as const

export const WEAPON: Record<Weapon, { name: string; blurb: string; dmg: number; every: number; range: number; aoe: number }> = {
  no:       { name: 'Nỏ', blurb: 'Bắn từng mũi, tầm vừa.', dmg: 13, every: 0.62, range: 13, aoe: 0 },
  lienChau: { name: 'Nỏ Liên Châu', blurb: 'Ba mũi một loạt.', dmg: 11, every: 0.72, range: 14, aoe: 0 },
  hoaHo:    { name: 'Hỏa Hổ', blurb: 'Ống phun lửa, quét cả đám ở gần.', dmg: 9, every: 0.1, range: 8, aoe: 0 },
  sung:     { name: 'Súng Thần Cơ', blurb: 'Nổ lớn, hất lùi quái.', dmg: 74, every: 0.85, range: 16, aoe: 2.8 },
}
export const WEAPON_ORDER: Weapon[] = ['no', 'lienChau', 'hoaHo', 'sung']

/** Rice per dawn by paddy level. */
export const RICE: [number, number, number] = [6, 11, 18]
export const afford = (s: Stock, c: Cost) => RES.every(r => s[r] >= (c[r] ?? 0))
export const pay = (s: Stock, c: Cost, k = 1) => { for (const r of RES) s[r] -= (c[r] ?? 0) * k }
