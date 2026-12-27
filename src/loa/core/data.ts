/** Names, prices and numbers of Loa Thành. Balance lives here and in sim/days.ts, so that it can be tuned without touching logic. */
import type { Cost, FoeKind, Level, NodeKind, Phase, Res, State, Tier, Weapon, WorkKind } from './types.ts'

export const STEP = 1 / 30
export const DAYS = 10
/** seconds; morning of the first day waits until the first fire burns and the first tasks are done */
export const LENGTH: Record<Phase, number> = { sang: 150, giac: 170, chieu: 50, dem: 110, rangDong: 6, thua: 0, thang: 0 }

export const RES_NAME: Record<Res, string> = { go: 'Gỗ', tre: 'Tre', rom: 'Cỏ tranh', da: 'Đá', dong: 'Đồng', sat: 'Sắt', lua: 'Lúa', tien: 'Tiền' }
/** room for each kind of good (coins have no limit) without a storehouse, and what each level of one adds */
export const ROOM = 120, ROOM_KHO = 160

export interface NodeInfo {
  name: string; verb: string; res: Res
  /** blows' worth of goods in a full one, goods per blow with bare numbers, softest tool that will do, days until it stands again */
  n: number; per: number; need: Tier; back: number
  /** in the way of walking and building; radius */
  solid: number
}
export const NODE: Record<NodeKind, NodeInfo> = {
  canh: { name: 'Cành khô', verb: 'Nhặt cành khô', res: 'go', n: 3, per: 3, need: 0, back: 1, solid: 0 },
  cuoi: { name: 'Đá cuội', verb: 'Nhặt đá cuội', res: 'da', n: 2, per: 2, need: 0, back: 1, solid: 0 },
  tranh: { name: 'Cỏ tranh', verb: 'Cắt cỏ tranh', res: 'rom', n: 4, per: 2, need: 0, back: 1, solid: 0 },
  luaMa: { name: 'Lúa hoang', verb: 'Gặt lúa hoang', res: 'lua', n: 4, per: 2, need: 0, back: 2, solid: 0 },
  tre: { name: 'Bụi tre', verb: 'Chặt tre', res: 'tre', n: 14, per: 2, need: 1, back: 2, solid: 1.1 },
  cay: { name: 'Cây', verb: 'Đốn cây', res: 'go', n: 16, per: 2, need: 1, back: 3, solid: 0.7 },
  lim: { name: 'Cây lim', verb: 'Đốn lim', res: 'go', n: 40, per: 4, need: 2, back: 4, solid: 0.9 },
  da: { name: 'Tảng đá', verb: 'Đập đá', res: 'da', n: 18, per: 2, need: 1, back: 3, solid: 1.3 },
  dong: { name: 'Mỏ đồng', verb: 'Đào đồng', res: 'dong', n: 16, per: 2, need: 1, back: 3, solid: 1.3 },
  sat: { name: 'Mỏ sắt', verb: 'Đào sắt', res: 'sat', n: 16, per: 2, need: 2, back: 4, solid: 1.3 },
}
/** seconds between two blows of the chieftain at a wild thing */
export const CHOP = 0.62
/** and between two of a villager */
export const FOLK_BLOW = 1.15
export const TOOL_NAME: Record<Tier, string> = { 0: 'Tay không', 1: 'Rìu đá', 2: 'Rìu đồng', 3: 'Rìu sắt' }
/** the first axe is made at the fire, the others at the workshop of that level */
export const TOOL_COST: Record<1 | 2 | 3, Cost> = { 1: { go: 4, da: 3 }, 2: { go: 12, dong: 10 }, 3: { go: 20, sat: 14, tien: 60 } }

export interface WorkInfo {
  name: string; blurb: string
  /** footprint in cells, before turning; height for the camera and for shots */
  w: number; d: number; h: number
  cost: Cost[]; hp: number[]
  /** what each next level brings */
  up: string[]
  /** opened when the heart has this level */
  from: Level
  /** foes walk over it */
  flat?: boolean
  /** drawn as a line */
  line?: boolean
  /** towers: damage, seconds between shots, reach, blast radius; per level */
  dmg?: number[]; gap?: number[]; reach?: number[]; blast?: number[]
  /** the most there can be, 0 = no limit */
  most?: number
}
export const WORK: Record<WorkKind, WorkInfo> = {
  loi: { name: 'Lửa thiêng', blurb: 'Trái tim của thành. Lửa tắt là mất tất cả.', w: 5, d: 5, h: 5, most: 1, from: 1,
    cost: [{ go: 6, da: 4 }, { go: 30, tre: 25, rom: 20 }, { go: 70, da: 60, dong: 10, tien: 60 }, { go: 120, da: 120, dong: 40, tien: 220 }, { go: 220, da: 220, dong: 80, sat: 60, tien: 600 }],
    hp: [400, 800, 1400, 2200, 3600], up: ['Nhà dài: mở chòi nỏ, lán thợ, ruộng', 'Đình làng: mở lò rèn, lũy đất, miếu', 'Thành điện: mở súng thần cơ, lũy đá ong', 'Điện An Dương: mở nỏ thần'] },
  luy: { name: 'Lũy', blurb: 'Kéo một đường là ra cả dãy. Chừa cổng để dồn giặc.', w: 1, d: 1, h: 2.6, line: true, from: 1,
    cost: [{ tre: 2 }, { go: 1, da: 1, rom: 2 }, { da: 5, tien: 2 }], hp: [110, 260, 620], up: ['Đất nện: dày gấp đôi', 'Đá ong: rất khó phá'] },
  cong: { name: 'Cổng thành', blurb: 'Người mình qua được, giặc phải phá.', w: 3, d: 1, h: 4, from: 1,
    cost: [{ tre: 10, go: 6 }, { go: 24, da: 14 }, { go: 40, da: 40, sat: 10, tien: 40 }], hp: [320, 760, 1700], up: ['Cổng gỗ lim', 'Cổng bọc sắt'] },
  chong: { name: 'Bãi chông', blurb: 'Giặc giẫm lên là bị thương, kỵ binh đau gấp ba.', w: 1, d: 1, h: 0.6, flat: true, line: true, from: 1,
    cost: [{ tre: 2 }, { tre: 3, dong: 1 }, { tre: 4, sat: 1 }], hp: [60, 100, 160], up: ['Chông bịt đồng', 'Chông sắt'], dmg: [9, 16, 28] },
  hoDau: { name: 'Hố dầu', blurb: 'Giặc dồn lên đông thì bốc cháy. Mỗi sáng đầy lại.', w: 2, d: 2, h: 0.4, flat: true, from: 3,
    cost: [{ da: 8, rom: 10 }, { da: 14, dong: 6 }, { da: 20, sat: 8 }], hp: [80, 120, 160], up: ['Cháy lâu hơn', 'Cháy rất rộng'], dmg: [16, 26, 40], blast: [3, 3.6, 4.6] },
  choiNo: { name: 'Chòi nỏ', blurb: 'Bắn nhanh, bắn xa. Xương sống của thành.', w: 3, d: 3, h: 5.5, from: 2,
    cost: [{ tre: 16, go: 8 }, { tre: 20, go: 14, dong: 8 }, { go: 30, dong: 20, tien: 60 }], hp: [220, 360, 560], up: ['Bắn nhanh hơn, đau hơn', 'Nỏ liên châu: hai mũi một lần'], dmg: [15, 22, 30], gap: [0.75, 0.6, 0.5], reach: [17, 19, 21] },
  noThan: { name: 'Nỏ thần', blurb: 'Một mũi tên đồng xuyên cả hàng quân.', w: 3, d: 3, h: 4.5, from: 5,
    cost: [{ go: 60, dong: 60, sat: 20, tien: 200 }, { dong: 90, sat: 40, tien: 360 }, { dong: 140, sat: 70, tien: 700 }], hp: [500, 700, 1000], up: ['Mũi nặng hơn', 'Vạn tiễn: ba mũi một lần'], dmg: [120, 190, 260], gap: [3.4, 3, 2.6], reach: [30, 33, 36], most: 4 },
  mayDa: { name: 'Máy bắn đá', blurb: 'Đá lớn rơi giữa đám đông. Rất xa, rất chậm.', w: 3, d: 3, h: 4.5, from: 3,
    cost: [{ go: 40, tre: 20, da: 20 }, { go: 60, da: 30, dong: 14 }, { go: 80, da: 50, sat: 16, tien: 80 }], hp: [260, 400, 600], up: ['Đá to hơn', 'Đá lửa'], dmg: [46, 74, 110], gap: [4.2, 3.8, 3.4], reach: [28, 31, 34], blast: [3.2, 3.8, 4.4] },
  thanCo: { name: 'Súng thần cơ', blurb: 'Pháo đồng quét sạch một mảng trước mặt.', w: 3, d: 3, h: 4, from: 4,
    cost: [{ da: 40, dong: 40, tien: 80 }, { da: 60, dong: 60, sat: 16, tien: 160 }, { da: 80, dong: 90, sat: 36, tien: 320 }], hp: [360, 540, 800], up: ['Nổ rộng hơn', 'Nạp đạn nhanh'], dmg: [62, 92, 130], gap: [2.5, 2.2, 1.7], reach: [19, 21, 23], blast: [2.8, 3.4, 4] },
  chieng: { name: 'Giàn chiêng', blurb: 'Tiếng chiêng làm giặc chùn bước, chòi quanh đó bắn nhanh hơn.', w: 3, d: 2, h: 3.5, from: 3,
    cost: [{ go: 20, dong: 16 }, { go: 26, dong: 30 }, { go: 36, dong: 50, tien: 80 }], hp: [200, 300, 440], up: ['Vang xa hơn', 'Vang rất xa'], gap: [5, 4.4, 3.8], reach: [12, 15, 18] },
  lan: { name: 'Lán thợ', blurb: 'Mỗi bậc thêm hai người dân đi gom và khiêng xác.', w: 3, d: 3, h: 4, from: 2,
    cost: [{ go: 14, rom: 14 }, { go: 24, tre: 20, lua: 16 }, { go: 40, da: 20, lua: 30 }], hp: [180, 280, 420], up: ['Thêm hai người', 'Thêm hai người nữa'], most: 8 },
  ruong: { name: 'Ruộng lúa', blurb: 'Mỗi sáng một vụ. Lúa nuôi dân và để kết giao.', w: 4, d: 4, h: 0.6, flat: true, from: 2,
    cost: [{ go: 6, lua: 6 }, { go: 12, lua: 14 }, { da: 16, lua: 24 }], hp: [90, 140, 200], up: ['Thêm lúa', 'Ruộng bậc thang trĩu bông'], most: 8 },
  kho: { name: 'Kho', blurb: 'Cất được nhiều hơn.', w: 3, d: 3, h: 4, from: 2,
    cost: [{ go: 20, rom: 10 }, { go: 36, da: 16 }, { go: 50, da: 40 }], hp: [240, 380, 560], up: ['Rộng thêm', 'Rộng thêm nữa'], most: 4 },
  xuong: { name: 'Xưởng mộc', blurb: 'Làm rìu bậc cao để chặt lim, đào sắt.', w: 3, d: 3, h: 4, from: 2,
    cost: [{ go: 18, da: 12 }, { go: 30, dong: 12, da: 20 }], hp: [240, 400], up: ['Làm được rìu sắt'], most: 1 },
  loRen: { name: 'Lò rèn', blurb: 'Rèn nỏ liên châu, hỏa hổ, súng tay cho thủ lĩnh.', w: 3, d: 3, h: 4.5, from: 3,
    cost: [{ da: 30, go: 20, dong: 10 }, { da: 40, dong: 26, tien: 60 }, { da: 60, sat: 24, tien: 160 }], hp: [300, 460, 660], up: ['Rèn hỏa hổ', 'Rèn súng tay'], most: 1 },
  thieu: { name: 'Giàn thiêu', blurb: 'Khiêng xác giặc về đây đổi lấy tiền. Có giàn thì dân biết đường mà gom.', w: 3, d: 3, h: 2.5, from: 1,
    cost: [{ go: 10, da: 4 }, { go: 24, da: 20 }, { da: 50, dong: 16 }], hp: [200, 320, 500], up: ['Mỗi xác được thêm tiền', 'Thêm tiền nữa, thiêu nhanh'], most: 3 },
  cho: { name: 'Chợ phiên', blurb: 'Tiền đổi vật liệu, vật liệu đổi tiền.', w: 4, d: 3, h: 3.5, from: 3,
    cost: [{ go: 30, tre: 20, tien: 40 }, { go: 40, da: 30, tien: 120 }], hp: [220, 340], up: ['Giá tốt hơn'], most: 1 },
  khach: { name: 'Nhà khách', blurb: 'Mỗi bậc thêm chỗ cho hai danh tướng.', w: 4, d: 3, h: 5, from: 2,
    cost: [{ go: 24, tre: 16, rom: 16 }, { go: 40, da: 30, tien: 60 }, { go: 70, da: 50, dong: 20, tien: 160 }], hp: [260, 420, 640], up: ['Thêm hai chỗ', 'Thêm hai chỗ nữa'], most: 3 },
  mieu: { name: 'Miếu thờ', blurb: 'Ai đứng gần thì lành vết thương. Xác quanh miếu khó dậy.', w: 3, d: 3, h: 4.5, from: 3,
    cost: [{ da: 24, go: 16, lua: 10 }, { da: 40, dong: 16, lua: 20 }, { da: 60, dong: 30, tien: 100 }], hp: [280, 420, 620], up: ['Lành nhanh hơn, rộng hơn', 'Xác quanh miếu nằm yên cả đêm'], reach: [9, 12, 15], most: 3 },
  binh: { name: 'Trại luyện binh', blurb: 'Luyện lính cho từng tướng. Tướng giỏi gì, lính giỏi nấy.', w: 5, d: 4, h: 5, from: 2,
    cost: [{ go: 34, tre: 36 }, { go: 60, da: 50, tien: 60 }, { go: 90, da: 80, tien: 240 }], hp: [260, 420, 640], up: ['Thêm 8 chỗ, luyện nhanh hơn', 'Thêm 10 chỗ, luyện rất nhanh'], most: 3 },
  don: { name: 'Đồn', blurb: 'Dựng ngoài Cổ Loa. Quanh đồn thành đất mình, mỗi sáng góp hàng về.', w: 5, d: 5, h: 6.5, from: 2,
    cost: [{ go: 40, tre: 30, da: 20 }, { go: 70, da: 70, tien: 90 }, { da: 120, sat: 50, tien: 240 }], hp: [600, 1000, 1600], up: ['Đất rộng hơn, góp nhiều hơn', 'Đất rộng nhất, góp nhiều nhất'], dmg: [14, 20, 28], gap: [0.8, 0.65, 0.5], reach: [18, 20, 23] },
}
export const WORK_ORDER: WorkKind[] = ['luy', 'cong', 'chong', 'choiNo', 'thieu', 'lan', 'ruong', 'kho', 'khach', 'xuong', 'loRen', 'mayDa', 'hoDau', 'chieng', 'mieu', 'cho', 'binh', 'thanCo', 'noThan', 'don']
/** share of all that was paid which comes back when a building is taken down */
export const SELL = 0.6
/** the heart opens the second level of everything at 3 and the third at 4 */
export const LEVEL_NEEDS: Record<1 | 2 | 3 | 4 | 5, Level> = { 1: 1, 2: 3, 3: 4, 4: 5, 5: 5 }

export interface FoeInfo {
  name: string
  hp: number; speed: number
  /** damage of a blow, seconds between blows, reach of the blow */
  dmg: number; gap: number; reach: number
  /** radius of the body, share of damage kept off, weight against pushes */
  r: number; armor: number; mass: number
  /** times harder on walls and gates */
  siege: number
  /** paid for the body at the pyre; experience for the kill; coins that fall from the dead when put down */
  coin: number; xp: number; drop: number
  /** what its body gets up as */
  rises?: FoeKind
}
export const FOE: Record<FoeKind, FoeInfo> = {
  bo: { name: 'Bộ binh', hp: 42, speed: 2.7, dmg: 6, gap: 1.1, reach: 1.1, r: 0.42, armor: 0, mass: 1, siege: 1, coin: 2, xp: 2, drop: 0, rises: 'xac' },
  cung: { name: 'Cung thủ', hp: 30, speed: 2.6, dmg: 5, gap: 2.2, reach: 12, r: 0.4, armor: 0, mass: 0.9, siege: 0.4, coin: 3, xp: 3, drop: 0, rises: 'xac' },
  ky: { name: 'Kỵ binh', hp: 95, speed: 5.6, dmg: 13, gap: 1.3, reach: 1.7, r: 0.8, armor: 0.1, mass: 2.6, siege: 0.8, coin: 6, xp: 6, drop: 0, rises: 'xacKy' },
  khien: { name: 'Khiên binh', hp: 170, speed: 1.9, dmg: 10, gap: 1.5, reach: 1.2, r: 0.55, armor: 0.35, mass: 2.4, siege: 1.4, coin: 7, xp: 7, drop: 0, rises: 'xacGiap' },
  xe: { name: 'Xe phá cổng', hp: 620, speed: 1.4, dmg: 60, gap: 2.6, reach: 2.4, r: 1.5, armor: 0.3, mass: 12, siege: 3, coin: 20, xp: 20, drop: 0 },
  nem: { name: 'Máy ném đá', hp: 420, speed: 1.2, dmg: 55, gap: 6, reach: 25, r: 1.5, armor: 0.1, mass: 12, siege: 2, coin: 22, xp: 22, drop: 0 },
  phap: { name: 'Thầy pháp', hp: 90, speed: 2.2, dmg: 9, gap: 3, reach: 11, r: 0.45, armor: 0, mass: 1, siege: 0.4, coin: 12, xp: 12, drop: 0, rises: 'xac' },
  xac: { name: 'Xác Lính', hp: 58, speed: 1.75, dmg: 8, gap: 1.2, reach: 1.1, r: 0.42, armor: 0, mass: 1.1, siege: 1, coin: 0, xp: 4, drop: 2 },
  xacKy: { name: 'Xác Kỵ', hp: 120, speed: 4.6, dmg: 14, gap: 1.3, reach: 1.7, r: 0.8, armor: 0, mass: 2.4, siege: 0.8, coin: 0, xp: 9, drop: 5 },
  xacGiap: { name: 'Xác Giáp', hp: 210, speed: 1.4, dmg: 13, gap: 1.5, reach: 1.2, r: 0.55, armor: 0.3, mass: 2.6, siege: 1.6, coin: 0, xp: 11, drop: 6 },
  xacKhong: { name: 'Xác Khổng Lồ', hp: 1900, speed: 1.5, dmg: 70, gap: 2.4, reach: 3.2, r: 1.9, armor: 0.15, mass: 20, siege: 2.4, coin: 0, xp: 90, drop: 60 },
  soi: { name: 'Sói', hp: 48, speed: 6.9, dmg: 8, gap: 1.25, reach: 1.1, r: 0.5, armor: 0, mass: 1.3, siege: 0, coin: 0, xp: 5, drop: 3 },
  heo: { name: 'Lợn rừng', hp: 130, speed: 3.6, dmg: 14, gap: 1.5, reach: 1.1, r: 0.65, armor: 0.1, mass: 3, siege: 0, coin: 0, xp: 10, drop: 6 },
  ho: { name: 'Cọp', hp: 340, speed: 6.7, dmg: 26, gap: 1.35, reach: 1.5, r: 0.8, armor: 0, mass: 4, siege: 0, coin: 0, xp: 36, drop: 26 },
  casau: { name: 'Cá sấu', hp: 270, speed: 2.1, dmg: 24, gap: 1.7, reach: 1.5, r: 0.85, armor: 0.3, mass: 6, siege: 0, coin: 0, xp: 24, drop: 16 },
  toaDo: { name: 'Toa Đô', hp: 4400, speed: 2.6, dmg: 46, gap: 1.6, reach: 2.8, r: 1.3, armor: 0.2, mass: 20, siege: 2, coin: 150, xp: 160, drop: 0 },
  oMaNhi: { name: 'Ô Mã Nhi', hp: 10500, speed: 3.2, dmg: 62, gap: 1.5, reach: 3, r: 1.5, armor: 0.25, mass: 24, siege: 2, coin: 300, xp: 320, drop: 0 },
  thoatHoan: { name: 'Thoát Hoan', hp: 15000, speed: 2.4, dmg: 90, gap: 1.7, reach: 3.4, r: 1.7, armor: 0.3, mass: 30, siege: 2.6, coin: 800, xp: 800, drop: 0 },
}
/** Moves of the three generals: seconds the whole move takes, the second at which it lands, radius or half width, length for lines, damage in blows of his. The rules, the puppets and the effects all read this. */
export const BOSS_ACT: Record<'toaDo' | 'oMaNhi' | 'thoatHoan', Record<string, { dur: number; hit: number; r: number; len: number; k: number; from: 0 | 1 | 2 }>> = {
  toaDo: { quay: { dur: 1.5, hit: 0.75, r: 4.2, len: 0, k: 1.4, from: 0 }, lao: { dur: 1.8, hit: 0.8, r: 1.8, len: 13, k: 1.8, from: 0 }, thet: { dur: 2.2, hit: 1, r: 12, len: 0, k: 0, from: 1 } },
  oMaNhi: { bua: { dur: 1.7, hit: 0.95, r: 5, len: 0, k: 1.8, from: 0 }, lao: { dur: 1.6, hit: 0.7, r: 2.2, len: 18, k: 1.7, from: 0 }, muaTen: { dur: 2.6, hit: 1.1, r: 7, len: 0, k: 0.9, from: 1 } },
  thoatHoan: { bua: { dur: 1.9, hit: 1.05, r: 6.5, len: 0, k: 1.7, from: 0 }, thet: { dur: 2.4, hit: 1.1, r: 16, len: 0, k: 0, from: 0 }, quay: { dur: 1.7, hit: 0.8, r: 5.4, len: 0, k: 1.4, from: 1 }, lao: { dur: 2, hit: 0.9, r: 2.8, len: 20, k: 2, from: 2 } },
}
/** more bodies than this within reach of each other get up as one */
export const HEAP = 16
/** Foes on the field at once; the rest wait in the boats. HOST for one who plays alone on a machine that can lead them, MAX_FOES when a friend has to be told of each. */
export const HOST = 24000, MAX_FOES = 2400, MAX_BODIES = 1200
/** rows there is room for: beasts and camps come on top */
export const ROWS = HOST + 2000

export interface WeaponInfo { name: string; blurb: string; dmg: number; gap: number; reach: number; cost: Cost; /** level of the forge that makes it; 0 = by the fire */ forge: 0 | 1 | 2 | 3; pierce?: number; blast?: number; melee?: boolean }
export const WEAPON: Record<Weapon, WeaponInfo> = {
  tay: { name: 'Tay không', blurb: 'Có còn hơn không.', dmg: 5, gap: 0.5, reach: 1.7, cost: {}, forge: 0, melee: true },
  riu: { name: 'Rìu', blurb: 'Chém ngang một vòng, trúng mọi kẻ trước mặt.', dmg: 15, gap: 0.55, reach: 2.3, cost: {}, forge: 0, melee: true },
  no: { name: 'Nỏ', blurb: 'Tự tay chuốt từ tre và dây gai.', dmg: 18, gap: 0.55, reach: 15, cost: { tre: 10, rom: 6 }, forge: 0 },
  lienChau: { name: 'Nỏ liên châu', blurb: 'Mười mũi một hơi.', dmg: 15, gap: 0.2, reach: 16, cost: { go: 20, dong: 24, tien: 40 }, forge: 1, pierce: 1 },
  hoaHo: { name: 'Hỏa hổ', blurb: 'Ống phun lửa, đốt cả đám.', dmg: 9, gap: 0.1, reach: 8, cost: { go: 10, dong: 40, tien: 120 }, forge: 2, blast: 1.6 },
  sung: { name: 'Súng tay', blurb: 'Chậm mà nổ cả cụm.', dmg: 80, gap: 0.85, reach: 18, cost: { dong: 40, sat: 30, tien: 260 }, forge: 3, blast: 2 },
}

/** his own horse and boat: what they cost, how fast they go. The boat is faster where the water is deep */
export const HORSE_COST: Cost = { tien: 40, lua: 20 }, BOAT_COST: Cost = { tre: 40, go: 20, rom: 10 }
export const RIDE = { ngua: 12.4, spur: 19, thuyen: 9.5, khoi: 16 }

export const SELF = { hp: 120, speed: 6.4, regen: 1.2, reviveAfter: 7, dashFor: 0.28, dashSpeed: 19, dashCd: 2.4, reach: 2.6, carry: 3 }
/** experience from one level to the next */
export const NEXT_XP = (level: number) => Math.round(30 * Math.pow(level, 1.45))
export const NEXT_XP_MATE = (level: number) => Math.round(40 * Math.pow(level, 1.4))
export const FOLLOW = 3
export const SEATS = 2, SEATS_KHACH = 2
/** experience a coin buys for a general */
export const TRAIN = 1.5
/** bonus for calling the invasion early: share of the coins of the day, at a full morning left */
export const EARLY = 0.5
/** experience for a night with nobody left to rise */
export const QUIET_XP = 25

/** buy price in coins of one unit; selling brings a third */
export const PRICE: Partial<Record<Res, number>> = { go: 1, tre: 1, rom: 0.5, da: 1.2, dong: 3, sat: 5, lua: 1 }

export const PHASE_NAME: Record<Phase, string> = { sang: 'Sáng', giac: 'Giặc tới', chieu: 'Chiều', dem: 'Đêm', rangDong: 'Rạng đông', thua: 'Lửa tắt', thang: 'Đại thắng' }

/** level of the heart, 0 before the first fire */
export const heart = (s: State): number => s.works.find(w => w.kind === 'loi' && !w.ruined)?.level ?? 0
