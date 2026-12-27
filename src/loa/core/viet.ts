/**
 * The shape of the country, by longitude and latitude, from memory of the map and good to a few kilometres: coast, borders,
 * rivers, mountains. One unit of the game is two hundred metres, so the way from Lũng Cú to Cà Mau is some eight thousand.
 * Cổ Loa lies at (0, 0); north is -z.
 */
import type { HeroId } from './types.ts'

const LON = 105.87, LAT = 21.11, KX = 527, KZ = 554.5
export type P2 = [x: number, z: number]
export const at = (lon: number, lat: number): P2 => [(lon - LON) * KX, (LAT - lat) * KZ]
export const lonLat = (x: number, z: number): P2 => [LON + x / KX, LAT - z / KZ]
/** the box the country lies in */
export const BOX = { x0: at(101.8, 0)[0], x1: at(110.4, 0)[0], z0: at(0, 23.7)[1], z1: at(0, 8.2)[1] }

const line = (t: string): P2[] => t.trim().split(/\s+/).map(q => { const [a, b] = q.split(',').map(Number); return at(a, b) })

/** from Móng Cái round to Hà Tiên */
export const COAST = line(`107.97,21.54 107.75,21.42 107.55,21.28 107.36,21.03 107.05,20.95 106.85,20.88 106.79,20.70 106.62,20.55 106.60,20.40 106.58,20.25 106.30,20.08 106.10,19.97 105.98,19.92
  105.92,19.78 105.82,19.50 105.80,19.28 105.72,19.05 105.70,18.85 105.78,18.68 105.90,18.55 106.05,18.40 106.22,18.25 106.42,18.10 106.51,17.95 106.48,17.75 106.64,17.48 106.85,17.25 107.11,17.02 107.22,16.90
  107.45,16.70 107.75,16.50 108.05,16.30 108.15,16.20 108.32,16.12 108.25,16.00 108.40,15.85 108.65,15.55 108.90,15.35 108.95,15.15 109.00,14.90 109.08,14.62 109.12,14.30 109.25,13.90 109.26,13.72 109.25,13.40
  109.33,13.09 109.46,12.88 109.35,12.60 109.30,12.35 109.22,12.20 109.20,11.95 109.20,11.70 109.05,11.50 109.02,11.35 108.80,11.25 108.50,11.05 108.28,10.93 108.05,10.85 107.75,10.65 107.45,10.50 107.25,10.38
  107.08,10.32 107.00,10.50 106.88,10.44 106.78,10.20 106.72,9.95 106.60,9.75 106.35,9.50 106.10,9.30 105.80,9.15 105.45,8.98 105.15,8.75 104.76,8.58 104.82,8.85 104.83,9.20 104.90,9.60 105.07,9.98 104.90,10.15
  104.60,10.25 104.45,10.40`)
/** and back to Móng Cái along the mountains */
export const BORDER = line(`104.45,10.40 104.85,10.53 105.10,10.72 105.12,10.95 105.45,10.95 105.85,10.88 106.15,10.80 106.20,11.00 105.85,11.25 105.85,11.60 106.20,11.70 106.45,11.70 106.78,11.97 107.20,12.10 107.50,12.35
  107.60,12.80 107.50,13.30 107.60,13.80 107.38,14.30 107.50,14.65 107.55,15.00 107.65,15.30 107.40,15.60 107.20,15.90 107.00,16.30 106.72,16.45 106.57,16.62 106.50,17.00 106.20,17.25 105.80,17.65 105.60,17.90
  105.40,18.15 105.15,18.35 105.10,18.65 104.60,18.85 104.15,19.10 103.90,19.35 104.10,19.65 104.50,19.62 104.90,19.80 104.62,20.15 104.55,20.40 104.65,20.65 104.20,20.90 103.75,20.75 103.45,20.80 103.10,20.85
  102.95,21.20 102.92,21.60 102.65,21.65 102.20,22.25 102.15,22.45 102.45,22.75 102.90,22.50 103.30,22.75 103.65,22.75 103.95,22.52 104.35,22.80 104.80,22.95 105.32,23.39 105.88,22.95 106.25,22.90 106.72,22.86
  106.60,22.40 106.72,21.97 107.05,21.85 107.35,21.60 107.97,21.54`)

export interface River { name: string; w: number; p: P2[] }
const river = (name: string, w: number, t: string): River => ({ name, w, p: line(t) })
/** `w`: half its width at the mouth; it is narrower where it comes from. Round Cổ Loa the Red River has its own bed, see sim/land.ts */
export const RIVERS: River[] = [
  river('Sông Hồng', 8, '103.95,22.52 104.35,22.10 104.85,21.72 105.22,21.40 105.40,21.30 105.52,21.24 105.63,21.16'), river('Sông Hồng', 9, '105.96,20.88 106.05,20.65 106.15,20.45 106.35,20.33 106.60,20.24'),
  river('Sông Đuống', 6, '106.10,21.09 106.30,21.05 106.42,21.03'), river('Sông Thái Bình', 7, '106.30,21.12 106.40,20.90 106.55,20.70 106.66,20.55'), river('Bạch Đằng', 9, '106.42,21.03 106.65,20.95 106.76,20.86 106.86,20.78'),
  river('Sông Cầu', 5, '105.83,21.75 105.85,21.55 106.00,21.30 106.20,21.15 106.30,21.12'), river('Sông Thương', 5, '106.50,21.60 106.25,21.30 106.30,21.12'), river('Sông Lục Nam', 5, '106.85,21.40 106.45,21.27 106.31,21.13'),
  river('Sông Đà', 8, '102.75,22.35 103.15,22.05 103.90,21.55 104.50,21.15 105.00,20.87 105.32,20.85 105.36,21.10 105.40,21.28'), river('Sông Lô', 7, '104.98,22.85 105.05,22.40 105.20,21.85 105.35,21.55 105.41,21.31'),
  river('Sông Đáy', 6, '105.63,21.08 105.70,20.80 105.90,20.50 106.00,20.25 106.10,19.95'), river('Sông Mã', 7, '103.75,20.95 104.40,20.60 104.90,20.38 105.25,20.33 105.55,20.05 105.80,19.88 105.95,19.80'), river('Sông Chu', 5, '104.95,19.85 105.45,19.90 105.76,19.89'),
  river('Sông Lam', 8, '104.35,19.25 104.80,19.00 105.25,18.85 105.50,18.72 105.80,18.72'), river('Ngàn Sâu', 5, '105.60,18.10 105.55,18.35 105.62,18.55 105.66,18.70'), river('Sông Gianh', 7, '105.90,17.88 106.20,17.75 106.50,17.71'),
  river('Nhật Lệ', 5, '106.45,17.15 106.55,17.30 106.65,17.47'), river('Thạch Hãn', 5, '106.90,16.60 107.15,16.80 107.24,16.90'), river('Sông Hương', 5, '107.50,16.20 107.57,16.45 107.68,16.57'), river('Thu Bồn', 7, '107.95,15.50 108.10,15.80 108.42,15.88'),
  river('Trà Khúc', 6, '108.45,15.05 108.80,15.13 108.96,15.15'), river('Sông Côn', 5, '108.75,14.20 109.05,13.95 109.26,13.83'), river('Sông Ba', 7, '108.45,14.10 108.50,13.50 108.85,13.05 109.15,13.05 109.36,13.09'), river('Sông Cái', 5, '108.85,12.28 109.22,12.27'),
  river('Đồng Nai', 8, '108.10,11.85 107.50,11.60 107.30,11.35 107.05,11.10 106.85,10.95 106.80,10.70 106.92,10.44'), river('Sông Sài Gòn', 6, '106.35,11.45 106.55,11.10 106.72,10.80 106.80,10.70'),
  river('Sông Tiền', 11, '105.14,10.92 105.45,10.50 105.85,10.28 106.35,10.28 106.80,10.20'), river('Sông Hậu', 11, '105.09,10.74 105.40,10.35 105.80,10.02 106.10,9.75 106.38,9.50'), river('Krông Ana', 5, '108.30,12.50 107.95,12.58 107.62,12.80'),
]

/** `h` height in the game, `w` half width; `rock`: limestone towers instead of slopes; `flat`: a high plain */
export interface Range { name: string; h: number; w: number; p: P2[]; rock?: boolean; flat?: boolean }
const range = (name: string, h: number, w: number, t: string, o: { rock?: boolean; flat?: boolean } = {}): Range => ({ name, h, w, p: line(t), ...o })
export const RANGES: Range[] = [
  range('Hoàng Liên Sơn', 34, 105, '103.35,22.75 103.78,22.30 104.25,21.90 104.62,21.50'), range('Pu Đen Đinh', 24, 95, '102.30,22.35 102.75,21.90 103.05,21.45 103.50,21.10'), range('Mộc Châu', 14, 85, '103.60,21.65 104.30,21.00 104.90,20.75 105.30,20.50', { flat: true }),
  range('Tây Côn Lĩnh', 27, 85, '104.60,22.70 104.85,22.60 105.25,23.00'), range('Đồng Văn', 24, 70, '105.15,23.15 105.45,23.05 105.75,22.80', { rock: true }), range('Sông Gâm', 19, 70, '105.50,22.60 105.55,22.20 105.55,21.90'), range('Ngân Sơn', 18, 70, '106.05,22.75 106.00,22.30 105.95,21.95'),
  range('Bắc Sơn', 14, 62, '106.50,22.45 106.35,21.90 106.12,21.78', { rock: true }), range('Yên Tử', 14, 45, '106.45,21.17 106.90,21.20 107.40,21.38 107.80,21.52'), range('Tam Đảo', 16, 30, '105.45,21.68 105.66,21.47'), range('Ba Vì', 17, 26, '105.34,21.08 105.37,21.05'),
  range('Tràng An', 12, 42, '105.45,20.55 105.72,20.28 105.86,20.12', { rock: true }), range('Trường Sơn', 26, 82, '104.40,19.90 104.45,19.45 104.75,19.20 105.05,18.60 105.40,18.15 105.90,17.70 106.30,17.20 106.70,16.70 107.20,16.10 107.60,15.70'),
  range('Phong Nha', 14, 45, '105.95,17.72 106.25,17.50 106.42,17.25', { rock: true }), range('Hoành Sơn', 13, 24, '105.95,18.00 106.48,17.96'), range('Bạch Mã', 21, 30, '107.40,16.15 107.85,16.20 108.12,16.20'), range('Ngọc Linh', 34, 90, '107.80,15.40 108.00,15.05 108.30,14.80'),
  range('Trường Sơn Nam', 24, 62, '108.70,14.90 108.85,14.30 108.80,13.70 108.92,12.90 108.88,12.40 108.72,12.05 108.65,11.60 108.30,11.35'), range('Tây Nguyên', 12, 115, '107.95,14.30 108.10,13.30 108.10,12.70 107.95,12.20 108.25,11.90 107.70,11.70', { flat: true }),
  range('Cát Bà', 13, 26, '106.99,20.80 107.05,20.79', { rock: true }), range('Côn Đảo', 10, 15, '106.59,8.72 106.63,8.67'), range('Phú Quốc', 11, 34, '103.96,10.34 104.02,10.12'),
  range('Núi Nưa', 9, 14, '105.62,19.70 105.66,19.66'), range('Thất Sơn', 9, 17, '104.96,10.58 105.02,10.48'), range('Bà Đen', 13, 13, '106.16,11.38 106.18,11.37'), range('Ngũ Hành Sơn', 7, 8, '108.24,16.01 108.26,15.99', { rock: true }),
]

/** Names to be met on the way: the place, and how far around it one is told so. */
export const PLACES: { name: string; x: number; z: number; r: number }[] = ([
  ['Cổ Loa', 105.87, 21.11, 60], ['Phong Châu', 105.32, 21.40, 60], ['Vạn Kiếp', 106.37, 21.13, 55], ['Yên Tử', 106.72, 21.16, 45], ['Cửa Bạch Đằng', 106.80, 20.83, 55], ['Vân Đồn', 107.40, 21.08, 60], ['Chi Lăng', 106.55, 21.66, 50], ['Lạng Sơn', 106.75, 21.85, 60],
  ['Cao Bằng', 106.26, 22.67, 70], ['Đồng Văn', 105.36, 23.27, 60], ['Tuyên Quang', 105.21, 21.82, 60], ['Quy Hóa', 103.97, 22.48, 60], ['Mường Thanh', 103.02, 21.39, 65], ['Mộc Châu', 104.65, 20.85, 60], ['Tam Đảo', 105.60, 21.52, 35], ['Tản Viên', 105.36, 21.06, 40], ['Hoa Lư', 105.91, 20.29, 45], ['Thiên Trường', 106.17, 20.43, 50],
  ['Đường Lâm', 105.47, 21.14, 40], ['Võ Ninh', 106.20, 21.15, 34], ['Phù Ủng', 106.12, 20.83, 34], ['Thiên Mạc', 105.93, 20.70, 34], ['Hạ Bì', 106.28, 20.87, 34],
  ['Dạ Trạch', 105.98, 20.80, 32], ['Lam Sơn', 105.40, 19.93, 50], ['Núi Nưa', 105.64, 19.68, 32], ['Sa Nam', 105.50, 18.70, 50], ['Đèo Ngang', 106.49, 17.95, 38], ['Phong Nha', 106.28, 17.58, 45], ['Thuận Hóa', 107.58, 16.46, 55], ['Hải Vân', 108.13, 16.20, 38], ['Hội An', 108.33, 15.88, 45], ['Trà Khúc', 108.80, 15.12, 45],
  ['Tây Sơn', 108.92, 13.93, 50], ['Đồ Bàn', 109.10, 13.90, 40], ['Pleiku', 108.00, 13.98, 60], ['Buôn Ma Thuột', 108.04, 12.67, 70], ['Lang Biang', 108.44, 11.98, 60], ['Mũi Né', 108.28, 10.95, 45], ['Gia Định', 106.70, 10.78, 60], ['Bà Đen', 106.17, 11.38, 35], ['Thất Sơn', 104.99, 10.53, 45], ['Mũi Cà Mau', 104.76, 8.64, 60],
  ['Cát Bà', 107.02, 20.79, 48], ['Lý Sơn', 109.12, 15.38, 40], ['Côn Đảo', 106.61, 8.69, 50], ['Phú Quốc', 103.98, 10.20, 70], ['Hoàng Sa', 112.0, 16.5, 60], ['Trường Sa', 114.0, 9.8, 60],
] as [string, number, number, number][]).map(([name, a, b, r]) => { const [x, z] = at(a, b); return { name, x, z, r } })
/** Where each general waits: the land he came from, or the one his name belongs to. Those not named here are at home in Cổ Loa itself: Cao Lỗ, the sisters of Mê Linh, and Lý Thường Kiệt of Thăng Long, all within its square. */
export const HOMES: Partial<Record<HeroId, { place: string; lon: number; lat: number }>> = {
  phungHung: { place: 'Đường Lâm', lon: 105.455, lat: 21.165 }, ngoQuyen: { place: 'Đường Lâm', lon: 105.485, lat: 21.11 }, tranQuocToan: { place: 'Võ Ninh', lon: 106.21, lat: 21.16 },
  phamNguLao: { place: 'Phù Ủng', lon: 106.12, lat: 20.82 }, trieuQuangPhuc: { place: 'Dạ Trạch', lon: 105.97, lat: 20.80 }, tranBinhTrong: { place: 'Thiên Mạc', lon: 105.93, lat: 20.69 }, yetKieu: { place: 'Hạ Bì', lon: 106.28, lat: 20.86 },
  tranHungDao: { place: 'Vạn Kiếp', lon: 106.36, lat: 21.12 }, nguyenTrai: { place: 'Côn Sơn', lon: 106.42, lat: 21.17 }, dinhBoLinh: { place: 'Hoa Lư', lon: 105.90, lat: 20.29 }, leHoan: { place: 'Hoa Lư', lon: 105.96, lat: 20.27 },
  baTrieu: { place: 'Núi Nưa', lon: 105.65, lat: 19.69 }, leLoi: { place: 'Lam Sơn', lon: 105.40, lat: 19.93 }, maiThucLoan: { place: 'Sa Nam', lon: 105.50, lat: 18.70 },
  nguyenHue: { place: 'Tây Sơn', lon: 108.91, lat: 13.93 }, buiThiXuan: { place: 'Tây Sơn', lon: 108.97, lat: 13.95 },
}
/** the archipelagos: far out, to be reached by boat. The first named is the one with the landing */
export const ISLES: { name: string; at: P2 }[] = [{ name: 'Hoàng Sa', at: at(112.0, 16.5) }, { name: 'Trường Sa', at: at(114.0, 9.8) }]
/** and the great islands near the coast: half their length */
export const NEARER: { name: string; at: P2; r: number }[] = [{ name: 'Phú Quốc', at: at(103.98, 10.22), r: 116 }, { name: 'Côn Đảo', at: at(106.61, 8.69), r: 42 }, { name: 'Lý Sơn', at: at(109.12, 15.38), r: 25 }, { name: 'Cát Bà', at: at(107.02, 20.79), r: 46 }]
/** places one comes to by boat and not on horseback */
export const BY_SEA = new Set([...ISLES, ...NEARER].map(q => q.name))
/** every island as an oval of land in the sea: middle, half its width and length, how it is turned. The two archipelagos are rings of low islets, closer together than they are */
export interface Isle { x: number; z: number; rx: number; rz: number; turn: number }
const ring = (p: P2, l: [number, number, number][]): Isle[] => l.map(([x, z, r]) => ({ x: p[0] + x, z: p[1] + z, rx: r * 1.25, rz: r, turn: (x - z) * 0.03 }))
export const ISLETS: Isle[] = [
  { x: NEARER[0].at[0], z: NEARER[0].at[1], rx: 50, rz: 116, turn: -0.16 }, { x: NEARER[1].at[0], z: NEARER[1].at[1], rx: 42, rz: 24, turn: 0.5 }, { x: NEARER[2].at[0], z: NEARER[2].at[1], rx: 26, rz: 20, turn: 0.1 }, { x: NEARER[3].at[0], z: NEARER[3].at[1], rx: 46, rz: 40, turn: 0.2 },
  ...ring(ISLES[0].at, [[0, 0, 24], [62, -30, 17], [-58, 34, 16], [38, 58, 13], [-40, -52, 12], [104, 22, 14]]),
  ...ring(ISLES[1].at, [[0, 0, 23], [70, 24, 15], [-66, -28, 16], [22, -72, 14], [-30, 74, 13], [120, -44, 13], [-118, 40, 12], [96, 96, 14]]),
]
/** as far as a boat may go: a little beyond the last islet */
export const SEA = { x0: BOX.x0, x1: at(114.7, 0)[0], z0: at(0, 21.9)[1], z1: at(0, 8.0)[1] }
