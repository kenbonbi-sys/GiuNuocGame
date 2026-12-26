/**
 * The chieftain, An Dương Vương: his skills and the tree they grow on. Three branches side by side: the crossbow, the
 * citadel, the generals. One point a level; a branch to its top costs about ten, so a game of ten days fills one and some
 * of another. Checked by tools/loa/heroes.ts.
 */
import type { Skill, Talent } from './types.ts'
import { gains, tellGains, type Gains } from './heroes.ts'

export interface Branch { id: string; name: string; text: string; /** columns of the tree it covers */ from: number; to: number; look: Skill['look'] }
export const BRANCHES: Branch[] = [
  { id: 'no', name: 'Nỏ Thần', text: 'Bắn xa, bắn nhanh, bắn xuyên hàng quân.', from: 0, to: 1.5, look: 'ngoc' },
  { id: 'xay', name: 'Xây Thành', text: 'Gom nhiều, xây rẻ, thành cao lũy dày.', from: 2.5, to: 4, look: 'vang' },
  { id: 'tuong', name: 'Lạc Tướng', text: 'Mình vững, bạn đông, cả đoàn cùng mạnh.', from: 5, to: 6.5, look: 'son' },
]

export const SELF_SKILLS: Skill[] = [
  { id: 'muaTen', name: 'Mưa Tên', text: 'Bắn cả ống tên lên trời, trút xuống chỗ giặc đông nhất.', move: 'mua', cd: 16, power: 26, r: 5, len: 0, dur: 2.5, count: 14, look: 'vang' },
  { id: 'xuyenVan', name: 'Xuyên Vân', text: 'Một mũi tên đồng xuyên suốt cả hàng quân, từ tên đầu tới tên cuối.', move: 'xuyen', cd: 14, power: 110, r: 3, len: 28, dur: 0, count: 1, look: 'ngoc' },
  { id: 'luaThieng', name: 'Lửa Thiêng', text: 'Lửa ấm lan ra quanh mình: người lành vết thương, lũy nứt liền lại.', move: 'chua', cd: 26, power: 70, r: 8, len: 0, dur: 0, count: 1, look: 'lua' },
  { id: 'diaChan', name: 'Địa Chấn', text: 'Rùa Vàng trở mình dưới đất, giặc quanh đó ngã choáng.', move: 'giam', cd: 20, power: 70, r: 6.5, len: 0, dur: 2.5, count: 1, look: 'vang' },
  { id: 'hichLoaThanh', name: 'Hịch Loa Thành', text: 'Gọi một tiếng, mọi người quanh mình đánh mạnh hơn, nhanh hơn.', move: 'hich', cd: 30, power: 0.3, r: 8, len: 0, dur: 8, count: 1, look: 'son' },
  { id: 'ruaVang', name: 'Rùa Vàng Hộ Thể', text: 'Mai Rùa Vàng che quanh mình: kéo giặc về phía mình mà đỡ, bạn bè rảnh tay đánh.', move: 'khieu', cd: 26, power: 20, r: 7, len: 0, dur: 5, count: 1, look: 'ngoc' },
]
const SKILL = Object.fromEntries(SELF_SKILLS.map(s => [s.id, s])) as Record<string, Skill>

type Plus = NonNullable<NonNullable<Talent['skill']>['plus']>
/** what a talent does to a skill: opens it, or improves it by so much */
type Of = [skill: string, plus?: Plus]
function t(id: string, col: number, row: number, icon: string, name: string, lead: string, need: string, cost: number, g?: Gains | Talent['effects'], of?: Of): Talent {
  const effects = Array.isArray(g) ? g : gains(g ?? {}), s = of && SKILL[of[0]], plus = of?.[1]
  const told = effects.length || plus ? ' ' + tellGains(effects, 'xa', s, plus, s?.name) : ''
  return { id, name, text: (s && !plus ? `Mở chiêu ${s.name}. ` : '') + lead + told, cost, need: need ? need.split(' ') : [], col, row, icon, ...(effects.length ? { effects } : {}), ...(s ? { skill: plus ? { id: s.id, plus } : { id: s.id } } : {}) }
}

export const SELF_TREE: Talent[] = [
  // Nỏ Thần
  t('v_cung', 0.5, 0, 'no', 'Tay Cầm Nỏ', 'Nín thở, rồi mới buông lẫy.', '', 1, { satThuong: 0.1 }),
  t('v_muaTen', 1.5, 1, 'gio', 'Mưa Tên', '14 mũi tên trút xuống một vùng.', 'v_cung', 1, undefined, ['muaTen']),
  t('v_nhanh', 0, 1, 'tay', 'Lên Dây Thật Nhanh', 'Mũi này nối mũi kia.', 'v_cung', 1, { tocDo: 0.12 }),
  t('v_mat', 0, 2, 'mat', 'Mắt Chim Lạc', 'Thấy giặc từ xa.', 'v_nhanh', 1, [{ stat: 'tam', mul: 0.1 }, { stat: 'chiMang', add: 0.06 }]),
  t('v_rop', 1.5, 2, 'gio', 'Tên Rợp Trời', 'Giặc ngẩng lên không thấy nắng.', 'v_muaTen', 1, undefined, ['muaTen', { count: 6, r: 1 }]),
  t('v_xuyenVan', 0.5, 3, 'no', 'Xuyên Vân', 'Một mũi tên, 110 sát thương, xuyên cả hàng quân.', 'v_mat', 2, undefined, ['xuyenVan']),
  t('v_dong', 1.5, 4, 'kiem', 'Mũi Tên Đồng', 'Đúc trong lòng thành, ba cạnh sắc.', 'v_xuyenVan', 1, { satThuong: 0.12, xuyen: 1 }),
  t('v_may', 0, 4, 'sam', 'Tên Xé Tầng Mây', 'Chưa nghe tiếng, tên đã qua.', 'v_xuyenVan', 1, undefined, ['xuyenVan', { power: 50, cd: -3 }]),
  t('v_mong', 0.5, 5, 'dat', 'Móng Rùa Vàng', 'Rùa Vàng trao để làm lẫy nỏ.', 'v_dong', 2, { chiMang: 0.1, tocDo: 0.12 }),
  t('v_lienChau', 0.5, 6, 'sao', 'Nỏ Thần Liên Châu', 'Một lẫy, muôn tên.', 'v_mong', 3, { satThuong: 0.25, tocDo: 0.2, xuyen: 1 }),
  // Xây Thành
  t('v_riu', 3, 0, 'bua', 'Nhát Rìu Đầu Tiên', 'Thành nào cũng bắt đầu từ đây.', '', 1, { gom: 0.25 }),
  t('v_tho', 2.5, 1, 'tay', 'Bàn Tay Thợ', 'Gỗ nào việc nấy, không bỏ phí.', 'v_riu', 1, { giaXay: -0.08 }),
  t('v_vai', 4, 1, 'xac', 'Đôi Vai Khỏe', 'Bớt được một chuyến đi.', 'v_riu', 1, { vac: 1, gom: 0.1 }),
  t('v_oc', 2.5, 2, 'dat', 'Lũy Xoáy Hình Ốc', 'Vòng trong ôm vòng ngoài.', 'v_tho', 1, { luyMau: 0.2 }),
  t('v_luaThieng', 4, 2, 'lua', 'Lửa Thiêng', 'Chữa 70 máu cho người và nhà quanh mình.', 'v_vai', 1, undefined, ['luaThieng']),
  t('v_dan', 4, 3, 'tim', 'Dân Làng Chung Sức', 'Đông tay thì vỗ nên kêu.', 'v_luaThieng', 1, { dan: 0.18 }),
  t('v_choi', 2.5, 3, 'mat', 'Chòi Cao Nhìn Xa', 'Mỗi chòi một đôi mắt.', 'v_oc', 1, { thapSat: 0.15 }),
  t('v_diaChan', 3, 4, 'sam', 'Địa Chấn', '70 sát thương quanh mình, giặc choáng 2,5 giây.', 'v_choi', 2, undefined, ['diaChan']),
  t('v_duc', 3.5, 5, 'bua', 'Thợ Đúc Đông Sơn', 'Đúc được trống thì đúc được súng.', 'v_diaChan', 2, { thapNhanh: 0.15 }, ['diaChan', { power: 40 }]),
  t('v_loaThanh', 3, 6, 'sao', 'Chín Vòng Loa Thành', 'Rùa Vàng chỉ chỗ, dân đắp thành.', 'v_duc', 3, { luyMau: 0.35, thapSat: 0.2 }),
  // Lạc Tướng
  t('v_giap', 5.5, 0, 'khien', 'Hộ Tâm Bằng Đồng', 'Tấm đồng che trước ngực.', '', 1, { mau: 0.15 }),
  t('v_rung', 5, 1, 'gio', 'Quen Chân Đường Rừng', 'Đi tìm bạn, đi xa mấy cũng tới.', 'v_giap', 1, { chay: 0.06, hoiMau: 0.8 }),
  t('v_hich', 6.5, 1, 'trong', 'Hịch Loa Thành', 'Bạn quanh mình mạnh và nhanh +30% trong 8 giây.', 'v_giap', 1, undefined, ['hichLoaThanh']),
  t('v_tinh', 6.5, 2, 'la', 'Mâm Cơm Đãi Khách', 'Khách quý ngồi lại bên bếp lửa.', 'v_hich', 1, { tinh: 0.2, kinhNghiem: 0.08 }),
  t('v_ruaVang', 5, 2, 'khien', 'Rùa Vàng Hộ Thể', 'Kéo giặc về mình, đỡ đòn 5 giây.', 'v_rung', 1, undefined, ['ruaVang']),
  t('v_duoc', 5, 3, 'lua', 'Ngọn Đuốc Giữ Đêm', 'Đuốc còn cháy, không ai phải sợ.', 'v_ruaVang', 1, { diet: 0.25 }),
  t('v_bep', 6.5, 3, 'tim', 'Anh Em Một Bếp', 'Ăn chung nồi, đánh chung trận.', 'v_tinh', 1, { tuong: 0.1 }),
  t('v_vong', 6, 4, 'trong', 'Trống Vọng Bốn Phương', 'Xa mấy cũng nghe thấy.', 'v_bep', 2, undefined, ['hichLoaThanh', { power: 0.15, r: 2, dur: 3 }]),
  t('v_mai', 5.5, 5, 'dat', 'Mai Rùa Nghìn Năm', 'Đứng yên như tảng đá.', 'v_vong', 2, { giap: 0.1, mau: 0.15 }),
  t('v_vuong', 6, 6, 'sao', 'An Dương Vương', 'Người giữ lửa cho muôn đời.', 'v_mai', 3, { tuong: 0.2, hoiChieu: -0.15 }),
]
