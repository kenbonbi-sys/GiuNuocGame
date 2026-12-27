/**
 * Our own soldiers. A camp trains them, and every kind belongs to somebody: to the chieftain himself or to one of his
 * generals. What makes the general what he is, his men have too: Yết Kiêu's are hard to hit, Phùng Hưng's knock the
 * breath out of people, Bùi Thị Xuân's are elephants. On top of that they share whatever he learns and grow with his level.
 */
import type { Cost, HeroId } from './types.ts'

/** 'vua': An Dương Vương, the chieftain himself */
export type TroopId = 'vua' | HeroId

/** What only they can do. `k` and `n` are its numbers, see `trait` in sim/troops.ts. */
export type TraitKind =
  | 'bam'    // shoots `n` bolts at once
  | 'xuyen'  // each shot goes through `n` more
  | 'dong'   // stronger by `k` for each comrade of the same kind near by, at most `n`
  | 'xong'   // the first blow after a run: `k` times as hard, throws them aside
  | 'trong'  // friends within `n` strike `k` faster
  | 'nhanh'  // simply quick: nothing to do here, the numbers say it
  | 'quet'   // sweeps all round, `n` wide
  | 'xo'     // every blow throws back
  | 'dem'    // by night, and against the dead, `k` times as hard
  | 'choang' // stuns for `k` seconds
  | 'ghim'   // slows for `k` seconds
  | 'du'     // draws those within `n` upon himself every `k` seconds
  | 'dau'    // the first blow at somebody unhurt: `k` times as hard
  | 'chu'    // near his general, within `n`, `k` harder
  | 'giao'   // a long spear, through the whole file
  | 'ne'     // share `k` of all blows miss him
  | 'guong'  // gets up once with `k` of his health
  | 'hoi'    // mends himself, `k` of his health a second
  | 'chua'   // every `k` seconds mends the worst hurt within `n`
  | 'dot'    // sets on fire
  | 'voi'    // an elephant: tramples `n` wide

export interface TroopInfo {
  name: string
  /** what he can do, in two or three words, and in a line */
  gift: string; text: string
  trait: TraitKind; k: number; n: number
  way: 'gan' | 'xa'
  hp: number; dmg: number; /** blows a second */ rate: number; range: number; speed: number; armor: number
  cost: Cost
  /** beds he takes in the camp, seconds of training */
  room: number; time: number
}
const T = (name: string, gift: string, text: string, [trait, k, n]: [TraitKind, number, number], way: 'gan' | 'xa', [hp, dmg, rate, range, speed, armor]: number[], cost: Cost, time = 7, room = 1): TroopInfo =>
  ({ name, gift, text, trait, k, n, way, hp, dmg, rate, range, speed, armor, cost, time, room })

export const TROOP: Record<TroopId, TroopInfo> = {
  vua: T('Nỏ thủ Loa Thành', 'Vạn tiễn', 'Mỗi lần bắn ba mũi như nỏ thần', ['bam', 0, 3], 'xa', [62, 5, 0.75, 13, 5.6, 0], { lua: 5, tre: 4 }),
  caoLo: T('Thợ nỏ Cao Lỗ', 'Xuyên tâm', 'Mũi tên xuyên qua ba tên giặc', ['xuyen', 0, 2], 'xa', [64, 11, 0.7, 15, 5.4, 0], { lua: 5, dong: 2 }),
  dinhBoLinh: T('Quân cờ lau', 'Đông là mạnh', 'Đứng cạnh bạn cờ lau thì đánh mạnh hơn', ['dong', 0.09, 6], 'gan', [74, 8, 1.1, 1.7, 6.2, 0], { lua: 3, tre: 2 }, 5),
  tranQuocToan: T('Thiếu niên Hoài Văn', 'Phá cường địch', 'Lao tới, nhát đầu hất văng giặc', ['xong', 3, 0], 'gan', [92, 9, 1.2, 1.8, 6.8, 0.05], { lua: 5, tien: 3 }),
  trungTrac: T('Nữ binh Mê Linh', 'Trống đồng', 'Ai đứng gần cũng đánh nhanh hơn', ['trong', 0.18, 6], 'gan', [92, 10, 1, 1.8, 5.9, 0.08], { lua: 5, tien: 4 }),
  trungNhi: T('Nữ binh Hát Môn', 'Song kiếm', 'Hai tay hai kiếm, chém rất nhanh', ['nhanh', 0, 0], 'gan', [78, 7, 2.1, 1.7, 6.6, 0.05], { lua: 5, tien: 4 }),
  phamNguLao: T('Quân Phù Ủng', 'Giáo dài', 'Một giáo đâm suốt cả hàng', ['giao', 0, 0], 'gan', [92, 11, 0.85, 3, 5.7, 0.1], { lua: 5, go: 4 }),
  maiThucLoan: T('Phu gánh Hoan Châu', 'Quét vòng', 'Vung đòn gánh trúng mọi kẻ quanh mình', ['quet', 0, 2.3], 'gan', [104, 9, 0.8, 2, 5.6, 0.08], { lua: 5, tre: 4 }),
  baTrieu: T('Nghĩa binh Nưa Sơn', 'Đạp sóng', 'Nhát nào cũng xô giặc lùi lại', ['xo', 5, 0], 'gan', [96, 11, 1.05, 1.9, 6.2, 0.08], { lua: 6, tien: 6 }),
  trieuQuangPhuc: T('Quân Dạ Trạch', 'Đánh đêm', 'Ban đêm và gặp xác sống thì mạnh gấp đôi', ['dem', 2, 0], 'xa', [70, 11, 0.95, 13, 6, 0.02], { lua: 6, tien: 6 }),
  phungHung: T('Đô vật Đường Lâm', 'Vật hổ', 'Trúng đòn là giặc choáng váng', ['choang', 0.9, 0], 'gan', [150, 14, 0.7, 1.7, 5.4, 0.12], { lua: 9, tien: 6 }, 8),
  ngoQuyen: T('Quân cọc Bạch Đằng', 'Ghìm chân', 'Giặc trúng đòn thì lê không nổi', ['ghim', 2.5, 0], 'gan', [118, 11, 1, 2.2, 5.7, 0.12], { lua: 6, go: 5 }),
  leHoan: T('Quân Thập đạo', 'Dụ giặc', 'Kéo giặc về phía mình, đỡ đòn thay bạn', ['du', 5, 6], 'gan', [150, 9, 0.9, 1.8, 5.6, 0.3], { lua: 7, tien: 8 }, 8),
  yetKieu: T('Quân lặn Hạ Bì', 'Né đòn', 'Hai phần năm số đòn đánh vào nước', ['ne', 0.4, 0], 'gan', [80, 10, 1.35, 1.9, 6.6, 0.02], { lua: 6, tien: 6 }),
  tranBinhTrong: T('Quân chặn hậu', 'Không lùi', 'Gục xuống rồi còn gượng dậy một lần', ['guong', 0.6, 0], 'gan', [124, 10, 0.95, 1.8, 5.5, 0.22], { lua: 7, tien: 8 }, 8),
  lyThuongKiet: T('Quân Thiên Tử', 'Đánh trước', 'Nhát đầu vào mỗi tên giặc đau gấp ba', ['dau', 3, 0], 'gan', [110, 12, 0.95, 2, 5.8, 0.16], { lua: 7, tien: 10 }, 8),
  tranHungDao: T('Quân Sát Thát', 'Nghe hịch', 'Có Hưng Đạo Vương bên cạnh thì đánh mạnh gấp rưỡi', ['chu', 0.5, 14], 'gan', [116, 13, 1, 2, 5.8, 0.18], { lua: 7, tien: 12 }, 8),
  leLoi: T('Nghĩa quân Lam Sơn', 'Nằm gai nếm mật', 'Vết thương tự lành ngay giữa trận', ['hoi', 0.035, 0], 'gan', [112, 12, 1.05, 1.9, 5.9, 0.14], { lua: 7, tien: 10 }, 8),
  nguyenTrai: T('Quân Tâm Công', 'Chữa lành', 'Băng bó cho bạn quanh mình', ['chua', 2.4, 9], 'xa', [78, 7, 0.8, 11, 5.6, 0.04], { lua: 7, tien: 12 }, 8),
  nguyenHue: T('Lính hỏa hổ', 'Hỏa hổ', 'Phun lửa, giặc cháy còn lan', ['dot', 2.5, 0], 'gan', [92, 8, 1.1, 4.4, 6.4, 0.12], { lua: 7, dong: 3, tien: 12 }, 9),
  buiThiXuan: T('Voi chiến Tây Sơn', 'Voi trận', 'Giẫm nát cả đám, một con chiếm bốn chỗ', ['voi', 5, 2.6], 'gan', [560, 34, 0.55, 2.6, 5, 0.25], { lua: 26, tien: 45 }, 24, 4),
}
export const TROOPS = Object.keys(TROOP) as TroopId[]

/** beds of a camp by its level, how much faster it trains, and how many may wait in line */
export const BEDS = [12, 20, 30], DRILL = [1, 1.35, 1.8], LINE = 10
/** the most there can ever be: three camps of the third level, all beds taken by small men */
export const MOST_TROOPS = 120

/** One of ours. `seat`: his number among all of them, his for life, so that whoever aims at him keeps aiming at him. */
export interface Troop {
  id: number; seat: number; of: TroopId
  x: number; y: number; z: number; face: number; speed: number
  hp: number; maxHp: number
  /** seconds since he joined, since his last blow, his last wound */
  age: number; hitT: number; hurtT: number
  /** has already got up once */
  up?: boolean
}
