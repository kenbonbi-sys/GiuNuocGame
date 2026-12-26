/**
 * The twenty generals: who they were, how they speak, what they ask, how they fight and what they can learn.
 * The frame: the sacred fire of Loa Thành calls heroes of every age to one land. They know what they are and speak
 * briefly, each in his own voice. Titles, years and deeds follow Đại Việt sử ký toàn thư, Việt điện u linh and Lĩnh Nam
 * chích quái; where only legend tells it, the story says so ("tương truyền", "dân gian kể").
 *
 * The numbers in the text of a talent are written from its effects, so the two can never disagree: only the first words
 * are typed by hand. Checked by tools/loa/heroes.ts.
 */
import type { Effect, HeroId, HeroInfo, Skill, Stat, Talent } from './types.ts'

// ------------------------------------------------------------------ numbers into words

/** added as they are; every other stat is a share that multiplies */
const PLAIN = new Set<Stat>(['giap', 'chiMang', 'xuyen', 'hoiMau', 'vac', 'tam'])
export type Gains = Partial<Record<Stat, number>>
export const gains = (g: Gains): Effect[] => (Object.keys(g) as Stat[]).map(stat => PLAIN.has(stat) ? { stat, add: g[stat] } : { stat, mul: g[stat] })

const num = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',')
const pct = (v: number) => `${Math.round(Math.abs(v) * 100)}%`
const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1)

function tellEffect(e: Effect, way: 'gan' | 'xa'): string {
  const m = pct(e.mul ?? 0), a = e.add ?? 0
  switch (e.stat) {
    case 'satThuong': return `sát thương +${m}`
    case 'tocDo': return `${way === 'xa' ? 'bắn' : 'đánh'} nhanh +${m}`
    case 'tam': return e.mul ? `tầm đánh +${m}` : way === 'xa' ? `bắn xa thêm ${num(a)}` : `với xa thêm ${num(a)}`
    case 'mau': return `máu +${m}`
    case 'hoiMau': return `mỗi giây hồi thêm ${num(a)} máu`
    case 'giap': return `giáp +${pct(a)}`
    case 'chay': return `chạy nhanh +${m}`
    case 'chiMang': return `chí mạng +${pct(a)}`
    case 'xuyen': return `tên xuyên thêm ${num(a)} giặc`
    case 'no': return `nổ rộng +${m}`
    case 'hoiChieu': return `mọi chiêu hồi nhanh hơn ${m}`
    case 'gom': return `mỗi nhát gom +${m}`
    case 'vac': return `vác thêm ${num(a)} xác`
    case 'giaXay': return `xây rẻ hơn ${m}`
    case 'thapSat': return `chòi và súng mạnh +${m}`
    case 'thapNhanh': return `chòi và súng bắn nhanh +${m}`
    case 'luyMau': return `lũy bền +${m}`
    case 'dan': return `dân làm nhanh +${m}`
    case 'tinh': return `kết giao nhanh +${m}`
    case 'tien': return `tiền +${m}`
    case 'kinhNghiem': return `kinh nghiệm +${m}`
    case 'diet': return `đánh xác sống +${m}`
    case 'tuong': return `các tướng mạnh +${m}`
  }
}

type Plus = NonNullable<NonNullable<Talent['skill']>['plus']>
/** what `count` counts. Helpers with a length to run are elephants, those without are men who stay in a circle */
const piece = (s: Skill) => (s.move === 'mua' ? 'mũi tên' : s.move === 'coc' ? 'cọc' : s.move === 'goi' ? (s.len ? 'voi' : 'quân') : 'lần')
function tellPlus(s: Skill, p: Plus): string[] {
  const o: string[] = []
  if (p.power) o.push(s.move === 'chua' ? `chữa thêm ${num(p.power)}` : s.move === 'hich' ? `mạnh thêm ${pct(p.power)}` : s.move === 'lua' ? `cháy thêm ${num(p.power * 2)} mỗi giây` : `mạnh thêm ${num(p.power)}`)
  if (p.count) o.push(`thêm ${p.count} ${piece(s)}`)
  if (p.r) o.push(`rộng thêm ${num(p.r)}`)
  if (p.len) o.push(`xa thêm ${num(p.len)}`)
  if (p.dur) o.push(`${s.move === 'giam' ? 'choáng' : 'lâu'} thêm ${num(p.dur)} giây`)
  if (p.cd) o.push(`hồi nhanh ${num(-p.cd)} giây`)
  return o
}
/** 'Sát thương +12%, máu +8%.' `call` names the skill that is improved */
export function tellGains(effects: Effect[], way: 'gan' | 'xa', skill?: Skill, plus?: Plus, call = 'chiêu'): string {
  const o = effects.map(e => tellEffect(e, way))
  if (skill && plus) { const p = tellPlus(skill, plus); p[0] = `${call} ${p[0]}`; o.unshift(...p) }
  return cap(o.join(', ')) + '.'
}
/** The numbers of a skill as it is now, for a card: ['Hồi 18 giây', 'Sát thương 80', ...]. The text of a skill has none, because learning changes them. */
export function tellSkill(s: Skill): string[] {
  const o = [`Hồi ${num(s.cd)} giây`]
  // burning ground hurts twice a second; one who draws them all upon himself takes 40 % of every blow (sim/me.ts, sim/band.ts)
  if (s.move === 'chua') o.push(`Chữa ${num(s.power)}`)
  else if (s.move === 'hich') o.push(`Mạnh và nhanh +${pct(s.power)}`)
  else if (s.move === 'khieu') o.push('Bớt 60% đòn đau')
  else if (s.move === 'lua') o.push(`Cháy ${num(s.power * 2)} mỗi giây`)
  else o.push(`Sát thương ${num(s.power)}`)
  if (s.count > 1) o.push(`${num(s.count)} ${piece(s)}`)
  // a fence is as wide as it has stakes
  if (s.move !== 'coc') o.push(`Rộng ${num(s.r)}`)
  if (s.len && s.move !== 'coc') o.push(`Xa ${num(s.len)}`)
  if (s.dur) o.push(s.move === 'giam' ? `Choáng ${num(s.dur)} giây` : `Kéo dài ${num(s.dur)} giây`)
  return o
}

// ------------------------------------------------------------------ how a general is written down

/** id, column, row, icon, name, first words, what must come first (by blanks), gains, plus for the skill, price */
type Row = [id: string, col: number, row: number, icon: string, name: string, lead: string, need: string, gains?: Gains, plus?: Plus, cost?: number]
type Raw = Omit<HeroInfo, 'id' | 'tree' | 'craft'> & { craft: [text: string, gains: Gains]; tree: Row[] }

function hero(id: HeroId, h: Raw): HeroInfo {
  return {
    ...h, id, craft: { text: h.craft[0], effects: gains(h.craft[1]) },
    tree: h.tree.map(([tid, col, row, icon, name, lead, need, g, plus, cost = 1]): Talent => {
      const effects = gains(g ?? {})
      return {
        id: tid, name, text: `${lead} ${tellGains(effects, h.way, h.skill, plus)}`, cost, need: need ? need.split(' ') : [], col, row, icon,
        ...(effects.length ? { effects } : {}), ...(plus ? { skill: { id: h.skill.id, plus } } : {}),
      }
    }),
  }
}

export const HERO: Record<HeroId, HeroInfo> = {
  // ---------------------------------------------------------------- near the fire: the first friends
  caoLo: hero('caoLo', {
    name: 'Cao Lỗ', title: 'Tướng của An Dương Vương, thời Âu Lạc', far: 0,
    story: 'Tướng tài của An Dương Vương. Truyền thuyết kể ông lấy móng Rùa Vàng làm lẫy, chế ra chiếc nỏ bắn một phát ngã hàng vạn giặc. Bị gièm pha phải rời thành, ông vẫn dặn vua: giữ được nỏ này thì giữ được thiên hạ, mất nỏ này là mất thiên hạ.',
    say: {
      gap: ['Bệ hạ còn nhớ Cao Lỗ này không?', 'Tôi vẫn ở đây, gọt lại chiếc nỏ năm xưa.', 'Lần này, ta giữ nó cho thật chặt.'],
      nho: 'Nỏ tốt bắt đầu từ thân tre già. Bệ hạ chặt cho tôi 10 tre.',
      cho: 'Chưa đủ tre để uốn cánh nỏ. Tôi chờ được.',
      theo: 'Cánh nỏ uốn xong rồi. Cao Lỗ lại theo bệ hạ.',
      chieu: ['Nỏ thần, phát!', 'Một phát, xuyên ngàn quân!', 'Linh Quang, mở lối!'],
      nga: 'Giữ lấy cây nỏ... đừng để mất.',
      dem: ['Họ chết xa nhà, chẳng ai vuốt mắt cho.', 'Ngắm cho chuẩn. Để họ được nằm yên.'],
      thang: ['Nỏ còn, thành còn.', 'Đêm nay Loa Thành ngủ yên rồi.'],
    },
    wish: { t: 'gop', res: 'tre', n: 10 }, way: 'xa',
    base: { hp: 170, dmg: 17, rate: 0.9, range: 14, speed: 5.4, armor: 0 },
    craft: ['Chỉnh lẫy, thay dây cho các chòi: chòi và súng mạnh thêm 12%.', { thapSat: 0.12 }],
    skill: { id: 'linhQuang', name: 'Linh Quang Thần Nỏ', text: 'Một phát nỏ thần xuyên qua mọi kẻ đứng trên đường tên bay.', move: 'xuyen', cd: 20, power: 60, r: 3, len: 24, dur: 0, count: 1, look: 'ngoc' },
    tree: [
      ['cl_tre', 3, 0, 'no', 'Tre Già Uốn Cánh', 'Cánh dẻo thì tên đi mạnh.', '', { satThuong: 0.12 }],
      ['cl_lay', 1.5, 1, 'no', 'Lẫy Móng Rùa', 'Móng Rùa Vàng làm lẫy.', 'cl_tre', undefined, { power: 25 }],
      ['cl_canh', 0.5, 2, 'kiem', 'Mũi Tên Ba Cạnh', 'Mài sắc cả ba cạnh.', 'cl_lay', { satThuong: 0.12 }],
      ['cl_kho', 2, 2, 'bua', 'Kho Tên Cầu Vực', 'Hàng vạn mũi đồng để dành.', 'cl_lay', { xuyen: 1 }],
      ['cl_lien', 1.5, 3, 'gio', 'Một Lẫy Nhiều Tên', 'Tay chưa buông, tên đã tới.', 'cl_kho', { tocDo: 0.16 }, undefined, 2],
      ['cl_day', 4.5, 1, 'mat', 'Thầy Dạy Bắn Nỏ', 'Dạy người, cũng là dạy mình.', 'cl_tre', { tam: 2 }],
      ['cl_oc', 5.5, 2, 'khien', 'Chín Vòng Thành Ốc', 'Từng gánh đất đắp thành.', 'cl_day', { mau: 0.2, giap: 0.04 }],
      ['cl_long', 4.5, 3, 'tim', 'Lòng Không Đổi', 'Bị gièm pha vẫn thương nước.', 'cl_oc', { hoiMau: 2, mau: 0.1 }],
      ['cl_than', 3, 4, 'sao', 'Nỏ Thần Giữ Nước', 'Nỏ còn thì nước còn.', 'cl_lien', { satThuong: 0.15 }, { power: 45, r: 1, cd: -5 }, 3],
    ],
  }),

  dinhBoLinh: hero('dinhBoLinh', {
    name: 'Đinh Bộ Lĩnh', title: 'Đinh Tiên Hoàng, 924–979', far: 0,
    story: 'Thuở nhỏ chăn trâu ở Hoa Lư, ông cùng bạn bẻ bông lau làm cờ, khoanh tay làm kiệu mà bày trận. Lớn lên, ông dẹp yên loạn mười hai sứ quân, được gọi là Vạn Thắng Vương, rồi lên ngôi hoàng đế, đặt tên nước là Đại Cồ Việt.',
    say: {
      gap: ['Ngày bé, ta đánh trận bằng cờ lau.', 'Cỏ ở đây bạt ngàn, nhớ Hoa Lư quá.'],
      nho: 'Cắt cho ta 30 cỏ tranh. Ta bện cờ, lợp lán cho đám trẻ giữ trâu.',
      cho: 'Chưa đủ cỏ tranh đâu. Ra bãi cắt thêm đi.',
      theo: 'Cờ bện xong rồi. Có cờ là có quân!',
      chieu: ['Cờ lau, phất lên!', 'Anh em Hoa Lư đâu!', 'Cờ đâu, quân đó!'],
      nga: 'Đừng để cờ lau đổ...',
      dem: ['Loạn lạc thì người chết cũng chẳng yên.', 'Trẻ con vào trong. Để ta đưa họ đi.'],
      thang: ['Lại về một mối rồi.', 'Thả trâu ra đồng được rồi!'],
    },
    wish: { t: 'gop', res: 'rom', n: 30 }, way: 'gan',
    base: { hp: 240, dmg: 18, rate: 1.2, range: 1.9, speed: 6, armor: 0.1 },
    craft: ['Rủ cả xóm ra đồng: mỗi nhát gom thêm 10%, dân làm nhanh thêm 8%.', { gom: 0.1, dan: 0.08 }],
    skill: { id: 'coLau', name: 'Quân Cờ Lau', text: 'Gọi bạn thuở chăn trâu cầm giáo tre chạy tới, đánh bên cạnh ông một lúc.', move: 'goi', cd: 34, power: 20, r: 5, len: 0, dur: 14, count: 6, look: 'la' },
    tree: [
      ['db_trau', 3, 0, 'tay', 'Cậu Bé Chăn Trâu', 'Nắng gió Hoa Lư nuôi lớn.', '', { mau: 0.14 }],
      ['db_kieu', 1.5, 1, 'co', 'Khoanh Tay Làm Kiệu', 'Cả bọn tôn làm trưởng.', 'db_trau', undefined, { count: 1 }],
      ['db_khao', 0.5, 2, 'tim', 'Mổ Trâu Khao Quân', 'Có gì cũng chia cho anh em.', 'db_kieu', undefined, { power: 8 }],
      ['db_hang', 2, 2, 'la', 'Bông Lau Thành Hàng', 'Cờ còn phất là còn đánh.', 'db_kieu', undefined, { dur: 4 }],
      ['db_dong', 5, 1, 'dat', 'Động Hoa Lư', 'Núi đá làm tường thành.', 'db_trau', { giap: 0.06 }],
      ['db_rong', 4, 2, 'nuoc', 'Rồng Đỡ Qua Sông', 'Chuyện xưa kể thế.', 'db_dong', { mau: 0.15, hoiMau: 1 }],
      ['db_van', 5.5, 2, 'kiem', 'Vạn Thắng Vương', 'Đánh đâu thắng đó.', 'db_dong', { satThuong: 0.15 }],
      ['db_dep', 5, 3, 'gio', 'Dẹp Mười Hai Sứ Quân', 'Hết trận này tới trận khác.', 'db_van', { tocDo: 0.15, satThuong: 0.1 }, undefined, 2],
      ['db_viet', 3, 4, 'sao', 'Đại Cồ Việt', 'Non sông về một mối.', 'db_hang db_van', { satThuong: 0.15 }, { count: 3, power: 8, cd: -6 }, 3],
    ],
  }),

  tranQuocToan: hero('tranQuocToan', {
    name: 'Trần Quốc Toản', title: 'Hoài Văn hầu, 1267–1285', far: 0,
    story: 'Năm 1282, vua Trần họp bàn việc quân ở Bình Than. Quốc Toản mới mười sáu tuổi, không được dự, tay cầm quả cam bóp nát lúc nào không hay. Về nhà, chàng gom hơn nghìn người, thêu cờ sáu chữ "Phá cường địch, báo hoàng ân", ra trận luôn đi đầu.',
    say: {
      gap: ['Xin đừng bảo tôi còn nhỏ.', 'Quả cam nát rồi, nhưng lá cờ còn nguyên đây.'],
      nho: 'Nói không bằng làm. Hạ đủ 40 tên giặc, tôi giương cờ theo ngay.',
      cho: 'Chưa đủ 40 tên. Tôi vẫn đếm đây.',
      theo: 'Cờ giương rồi! Cho tôi đi đầu!',
      chieu: ['Phá cường địch!', 'Báo hoàng ân!', 'Theo lá cờ sáu chữ!'],
      nga: 'Đừng... đừng để cờ chạm đất.',
      dem: ['Có người trông chỉ bằng tuổi tôi.', 'Tôi không sợ. Tôi chỉ mong họ được nằm yên.'],
      thang: ['Cờ vẫn đứng! Mọi người thấy không?', 'Về thôi. Cam trong vườn chắc chín rồi.'],
    },
    wish: { t: 'diet', n: 40 }, way: 'gan',
    base: { hp: 210, dmg: 17, rate: 1.4, range: 2.1, speed: 6.6, armor: 0.1 },
    craft: ['Cùng trai làng tập võ mỗi sáng: kinh nghiệm thêm 10%.', { kinhNghiem: 0.1 }],
    skill: { id: 'phaCuongDich', name: 'Phá Cường Địch', text: 'Giương cờ sáu chữ, xông thẳng một mạch, hất văng mọi kẻ cản đường.', move: 'lao', cd: 16, power: 60, r: 3.5, len: 11, dur: 0, count: 1, look: 'son' },
    tree: [
      ['qt_cam', 3, 0, 'tay', 'Quả Cam Bóp Nát', 'Giận mình chưa được ra trận.', '', { satThuong: 0.12 }],
      ['qt_co', 1.5, 1, 'co', 'Lá Cờ Sáu Chữ', 'Cờ tới đâu, giặc giãn tới đó.', 'qt_cam', undefined, { power: 20 }],
      ['qt_ngua', 1, 2, 'gio', 'Một Mạch Không Nghỉ', 'Chạy trước cả tiếng trống.', 'qt_co', { chay: 0.06, satThuong: 0.08 }],
      ['qt_ham', 1.5, 3, 'nuoc', 'Trận Hàm Tử', 'Sóng chưa yên đã xông lên.', 'qt_ngua', undefined, { cd: -3 }],
      ['qt_ren', 4.5, 1, 'bua', 'Rèn Giáo Trong Đêm', 'Tự tay sắm lấy vũ khí.', 'qt_cam', { chiMang: 0.08 }],
      ['qt_nghin', 5, 2, 'tim', 'Nghìn Người Theo Cờ', 'Anh em họ hàng cùng đi.', 'qt_ren', { mau: 0.18, giap: 0.04 }],
      ['qt_dau', 4.5, 3, 'kiem', 'Luôn Đi Hàng Đầu', 'Giặc thấy bóng cờ là tránh.', 'qt_nghin', { tocDo: 0.18 }, undefined, 2],
      ['qt_an', 3, 4, 'sao', 'Báo Hoàng Ân', 'Sáu chữ, trọn một đời.', 'qt_ham qt_ren', { satThuong: 0.15 }, { power: 40, r: 1 }, 3],
    ],
  }),

  trungTrac: hero('trungTrac', {
    name: 'Trưng Trắc', title: 'Trưng Nữ Vương, khởi nghĩa năm 40', far: 0,
    story: 'Con gái Lạc tướng Mê Linh. Mùa xuân năm 40, bà cùng em là Trưng Nhị dựng cờ ở cửa sông Hát, đánh đuổi Thái thú Tô Định, thu lại sáu mươi lăm thành rồi xưng vương. Bà là người đầu tiên đứng lên giành lại nước từ tay nhà Hán.',
    say: {
      gap: ['Ta nghe tiếng trống đồng vọng từ Loa Thành.', 'Mê Linh năm ấy cũng bắt đầu từ một ngọn lửa.'],
      nho: 'Dân phải có chỗ tựa lưng đã. Dựng cho ta 20 đoạn lũy.',
      cho: 'Lũy chưa khép, lòng dân chưa yên. Dựng tiếp đi.',
      theo: 'Lũy đứng được rồi, giờ dựng cờ. Ta ở lại.',
      chieu: ['Trống Mê Linh, nổi lên!', 'Đứng dậy, giành lại đất!', 'Các thành, cùng nổi trống!'],
      nga: 'Đỡ lấy cờ... đừng để trống ngừng.',
      dem: ['Họ cũng có mẹ ngóng ở quê.', 'Đưa họ về với đất, đừng chần chừ.'],
      thang: ['Đất này lại là của mình.', 'Thắp lửa lên, cho thành xa cùng thấy.'],
    },
    wish: { t: 'xay', kind: 'luy', level: 1, n: 20 }, way: 'gan',
    base: { hp: 240, dmg: 18, rate: 1.15, range: 2, speed: 5.8, armor: 0.1 },
    craft: ['Cho người đi mời hào kiệt: kết giao nhanh thêm 15%, các tướng mạnh thêm 6%.', { tinh: 0.15, tuong: 0.06 }],
    skill: { id: 'trongMeLinh', name: 'Trống Đồng Mê Linh', text: 'Nổi trống đồng: ai nghe thấy cũng đánh mạnh hơn, nhanh hơn một lúc.', move: 'hich', cd: 30, power: 0.3, r: 8, len: 0, dur: 8, count: 1, look: 'son' },
    tree: [
      ['tt_con', 3, 0, 'co', 'Con Gái Lạc Tướng', 'Lớn lên cùng gươm giáo.', '', { mau: 0.14 }],
      ['tt_the', 1.5, 1, 'trong', 'Lời Thề Sông Hát', 'Thề rồi thì không ngoái lại.', 'tt_con', undefined, { dur: 2 }],
      ['tt_thanh', 1, 2, 'co', 'Sáu Mươi Lăm Thành', 'Trống nơi này, nơi kia đáp.', 'tt_the', undefined, { r: 2 }],
      ['tt_vuong', 1.5, 3, 'lua', 'Đóng Đô Mê Linh', 'Nước đã có vua.', 'tt_thanh', undefined, { power: 0.08 }],
      ['tt_giap', 4.5, 1, 'khien', 'Hộ Tâm Bằng Đồng', 'Đồng đỏ che ngực.', 'tt_con', { giap: 0.06 }],
      ['tt_voi', 5, 2, 'voi', 'Voi Đầu Đàn', 'Ngồi bành voi nhìn khắp trận.', 'tt_giap', { mau: 0.15, chay: 0.05 }],
      ['tt_no', 4.5, 3, 'kiem', 'Nợ Nước Thù Nhà', 'Gươm này không chỉ của ta.', 'tt_voi', { satThuong: 0.24 }, undefined, 2],
      ['tt_xuan', 3, 4, 'sao', 'Mùa Xuân Năm Bốn Mươi', 'Cả nước cùng đứng dậy.', 'tt_vuong tt_no', { satThuong: 0.15, mau: 0.15 }, { power: 0.12, cd: -6 }, 2],
    ],
  }),

  trungNhi: hero('trungNhi', {
    name: 'Trưng Nhị', title: 'Em gái Trưng Vương, khởi nghĩa năm 40', far: 0,
    story: 'Bà cùng chị là Trưng Trắc cưỡi voi ra trận, đuổi Tô Định, lấy lại sáu mươi lăm thành. Chị làm vua, em đi đầu hàng quân. Chống Mã Viện đến cùng, hai chị em mất năm 43. Dân gian kể hai bà gieo mình xuống sông Hát, sống chết không rời nhau.',
    say: {
      gap: ['Chị tôi giữ cờ, còn tôi đi trước mở đường.', 'Voi nghe hơi lửa là quay đầu về đây.'],
      nho: 'Tôi muốn xem thành này gan tới đâu. Giữ vững qua 2 trận giặc nhé.',
      cho: 'Chưa đủ 2 trận. Cứ giữ, tôi vẫn đang nhìn.',
      theo: 'Thành này đứng được. Cho tôi một chỗ ở hàng đầu.',
      chieu: ['Voi trận, tiến!', 'Để tôi mở đường!', 'Xông lên, đừng ngoái lại!'],
      nga: 'Cứ đánh tiếp... tôi dậy ngay.',
      dem: ['Đêm lạnh thế này, họ biết về đâu.', 'Nhẹ tay thôi, nhưng phải dứt khoát.'],
      thang: ['Chị ơi, giặc chạy rồi!', 'Cho voi uống nước, mai còn đi sớm.'],
    },
    wish: { t: 'giu', n: 2 }, way: 'gan',
    base: { hp: 225, dmg: 14, rate: 1.6, range: 1.9, speed: 6.2, armor: 0.1 },
    craft: ['Đứng chòi canh, nhắc nhau thay tên: chòi và súng bắn nhanh thêm 10%.', { thapNhanh: 0.1 }],
    skill: { id: 'xongHatMon', name: 'Xông Trận Hát Môn', text: 'Lao thẳng vào giữa giặc như voi chạy, ai cản cũng bị hất sang bên.', move: 'lao', cd: 18, power: 65, r: 3.5, len: 10, dur: 0, count: 1, look: 'vang' },
    tree: [
      ['tn_long', 3, 0, 'tim', 'Hai Chị Em Một Lòng', 'Chị đâu, em đó.', '', { satThuong: 0.08, mau: 0.08 }],
      ['tn_banh', 1.5, 1, 'voi', 'Bành Voi Bọc Đồng', 'Voi bước, đất rung.', 'tn_long', undefined, { power: 20 }],
      ['tn_luy', 0.5, 2, 'dat', 'Phá Thành Luy Lâu', 'Cổng thành cũng phải mở.', 'tn_banh', undefined, { r: 1 }],
      ['tn_duoi', 2, 2, 'gio', 'Đuổi Thái Thú', 'Tô Định bỏ cả ấn mà chạy.', 'tn_banh', { chay: 0.06 }, { cd: -3 }],
      ['tn_mau', 4.5, 1, 'kiem', 'Tay Kiếm Mau', 'Đi trước thì phải nhanh.', 'tn_long', { tocDo: 0.1 }],
      ['tn_rung', 5, 2, 'la', 'Lớn Lên Giữa Rừng', 'Vết xước không đáng kể.', 'tn_mau', { hoiMau: 2, giap: 0.05 }],
      ['tn_vien', 4.5, 3, 'khien', 'Giữ Trận Cấm Khê', 'Không lùi trước Mã Viện.', 'tn_rung', { mau: 0.2, chiMang: 0.08 }, undefined, 2],
      ['tn_dau', 1.5, 3, 'kiem', 'Đi Đầu Hàng Quân', 'Quân theo bóng voi mà tiến.', 'tn_luy', { satThuong: 0.15 }],
      ['tn_bao', 3, 4, 'sao', 'Bão Dậy Mê Linh', 'Chị phất cờ, em mở lối.', 'tn_dau tn_mau', { tocDo: 0.15 }, { power: 40, r: 1 }, 3],
    ],
  }),

  phamNguLao: hero('phamNguLao', {
    name: 'Phạm Ngũ Lão', title: 'Điện súy Thượng tướng quân, 1255–1320', far: 0,
    story: 'Chàng trai làng Phù Ủng. Chuyện kể ông ngồi đan sọt bên đường, mải nghĩ việc nước đến nỗi giáo lính dẹp đường đâm vào đùi cũng không hay. Trần Hưng Đạo quý tài, gả con gái nuôi. Quân ông thương nhau như cha con, hễ đánh là thắng.',
    say: {
      gap: ['Xin lỗi, tôi mải nghĩ, không nghe thủ lĩnh tới.', 'Vết giáo này không sao. Việc nước mới đau.'],
      nho: 'Tôi theo người có chí lớn. Khi thủ lĩnh lên cấp 4, tôi sẽ buông sọt đứng dậy.',
      cho: 'Thủ lĩnh cứ rèn mình tới cấp 4. Tôi đan nốt cái sọt này.',
      theo: 'Sọt đan xong rồi. Giờ tới lượt ngọn giáo.',
      chieu: ['Cắp ngang ngọn giáo!', 'Ba quân như hổ!', 'Giáo tới, dạt ra!'],
      nga: 'Vết này... nhẹ hơn vết cũ.',
      dem: ['Họ cũng từng có đồng đội như anh em mình.', 'Ngọn giáo này chỉ đường cho họ về.'],
      thang: ['Nợ công danh, hôm nay trả được một ít.', 'Ba quân nghỉ đi. Tôi canh cho.'],
    },
    wish: { t: 'cap', n: 4 }, way: 'gan',
    base: { hp: 250, dmg: 24, rate: 0.95, range: 2.4, speed: 5.8, armor: 0.14 },
    craft: ['Đan sọt, đan gùi cho cả làng: mỗi nhát gom thêm 12%.', { gom: 0.12 }],
    skill: { id: 'hoanhSoc', name: 'Cắp Ngang Ngọn Giáo', text: 'Cắp ngang ngọn giáo dài, chạy xuyên qua hàng giặc, gạt ngã cả hai bên.', move: 'lao', cd: 18, power: 72, r: 4, len: 10, dur: 0, count: 1, look: 'vang' },
    tree: [
      ['pn_giao', 3, 0, 'kiem', 'Ngọn Giáo Phù Ủng', 'Giáo dài, tay vững.', '', { satThuong: 0.12 }],
      ['pn_hoanh', 1.5, 1, 'kiem', 'Múa Giáo Non Sông', 'Đã mấy thu rồi chưa nghỉ.', 'pn_giao', undefined, { power: 22 }],
      ['pn_ho', 1, 2, 'gio', 'Ba Quân Như Hổ', 'Khí thế át cả sao Ngưu.', 'pn_hoanh', { tocDo: 0.1 }],
      ['pn_thu', 1.5, 3, 'co', 'Trấn Giữ Biên Thùy', 'Nơi nào khó, nơi ấy tới.', 'pn_ho', undefined, { r: 1 }],
      ['pn_ngoi', 4.5, 1, 'khien', 'Giáo Đâm Không Động', 'Ngồi yên đan nốt nan tre.', 'pn_giao', { giap: 0.06 }],
      ['pn_go', 5.5, 2, 'dat', 'Nhảy Qua Gò Cao', 'Sáng nào cũng tập.', 'pn_ngoi', { chay: 0.08, tam: 0.2 }],
      ['pn_cha', 4, 2, 'tim', 'Quân Như Cha Con', 'Cùng ăn, cùng đói, cùng đánh.', 'pn_ngoi', { mau: 0.15, hoiMau: 1 }],
      ['pn_dien', 4.5, 3, 'mat', 'Điện Súy', 'Nhìn một lần, biết chỗ yếu.', 'pn_cha', { satThuong: 0.12, chiMang: 0.1 }, undefined, 2],
      ['pn_no', 3, 4, 'sao', 'Trả Nợ Công Danh', 'Chẳng thẹn với người xưa.', 'pn_thu pn_cha', { tocDo: 0.12 }, { power: 40, cd: -4 }, 3],
    ],
  }),

  maiThucLoan: hero('maiThucLoan', {
    name: 'Mai Thúc Loan', title: 'Mai Hắc Đế, mất năm 722', far: 0,
    story: 'Nhà nghèo ở Hoan Châu, từ nhỏ đã làm muối, gánh củi, da đen sạm, khỏe lạ thường. Dân khổ vì sưu dịch nhà Đường, ông gọi mọi người vùng lên, đắp thành Vạn An, xưng đế. Dân gian kể chuyện bắt đầu từ đoàn người gánh quả vải đi cống.',
    say: {
      gap: ['Tôi gánh muối từ biển lên, thấy lửa thì ghé lại.', 'Vai này quen gánh nặng rồi.'],
      nho: 'Anh em dân phu nhịn đói ba hôm nay. Góp cho họ 20 lúa.',
      cho: 'Nồi còn vơi lắm. Kiếm thêm lúa đi, tôi nhóm bếp sẵn.',
      theo: 'Ai nuôi dân thì dân theo. Tôi cũng theo.',
      chieu: ['Đặt gánh xuống, đánh!', 'Dân phu ơi, đứng dậy!', 'Hoan Châu đây!'],
      nga: 'Đỡ hộ một vai... tôi thở chút đã.',
      dem: ['Họ cũng bị bắt đi lính, bỏ ruộng mà đi.', 'Cho họ nghỉ. Gánh này tôi gánh.'],
      thang: ['Thổi cơm đi, hôm nay ai cũng có phần.', 'Từ nay không phải cống nạp ai nữa.'],
    },
    wish: { t: 'gop', res: 'lua', n: 20 }, way: 'gan',
    base: { hp: 280, dmg: 21, rate: 0.95, range: 2.2, speed: 5.5, armor: 0.12 },
    craft: ['Gánh hai đầu đi về cả ngày: mỗi nhát gom thêm 10%, xây rẻ hơn 6%.', { gom: 0.1, giaXay: -0.06 }],
    skill: { id: 'donGanh', name: 'Đòn Gánh Hoan Châu', text: 'Vung đòn gánh quét trọn một vòng, giặc vây quanh ngã rạp.', move: 'quay', cd: 15, power: 60, r: 4.5, len: 0, dur: 0, count: 1, look: 'son' },
    tree: [
      ['mh_vai', 3, 0, 'tay', 'Đôi Vai Gánh Nặng', 'Gánh quen từ thuở bé.', '', { mau: 0.15 }],
      ['mh_don', 1.5, 1, 'bua', 'Đòn Gánh Tre Đực', 'Tre đặc ruột, vung mới nặng.', 'mh_vai', undefined, { power: 20 }],
      ['mh_qua', 1, 2, 'la', 'Gánh Vải Đường Xa', 'Gánh ấy nay quật vào giặc.', 'mh_don', { satThuong: 0.12 }],
      ['mh_xom', 1.5, 3, 'co', 'Dân Phu Vùng Dậy', 'Một người đứng, cả làng đứng.', 'mh_qua', undefined, { r: 1.5 }],
      ['mh_muoi', 4.5, 1, 'nuoc', 'Đội Nắng Làm Muối', 'Mồ hôi mặn hơn nước biển.', 'mh_vai', { hoiMau: 2 }],
      ['mh_ho', 5, 2, 'kiem', 'Đánh Cọp Rú Đụn', 'Dân trong vùng còn kể.', 'mh_muoi', { tocDo: 0.12 }],
      ['mh_van', 4.5, 3, 'dat', 'Thành Vạn An', 'Lũy đất bên bờ sông Lam.', 'mh_ho', { giap: 0.08, mau: 0.12 }, undefined, 2],
      ['mh_de', 3, 4, 'sao', 'Mai Hắc Đế', 'Vua của những người gánh.', 'mh_xom mh_van', { satThuong: 0.18 }, { power: 35, cd: -4 }, 2],
    ],
  }),

  // ---------------------------------------------------------------- half way out
  baTrieu: hero('baTrieu', {
    name: 'Bà Triệu', title: 'Triệu Thị Trinh, 226–248', far: 1,
    story: 'Người con gái đất Cửu Chân, năm 248 cùng anh là Triệu Quốc Đạt nổi dậy chống quân Ngô. Bà nói muốn cưỡi cơn gió mạnh, đạp luồng sóng dữ, chứ không chịu cúi đầu làm tì thiếp người ta. Ra trận, bà mặc áo giáp vàng, cưỡi voi đi trước ba quân.',
    say: {
      gap: ['Gió núi Nưa đổi chiều, ta biết có người gọi.', 'Thủ lĩnh cũng không chịu cúi đầu. Tốt.'],
      nho: 'Giặc cậy ngựa nhanh mà coi thường ta. Hạ 12 kỵ binh rồi nói chuyện.',
      cho: 'Vó ngựa chúng còn rầm rập ngoài kia. Đánh tiếp.',
      theo: 'Gió mạnh thì cưỡi, sóng dữ thì đạp. Ta đi!',
      chieu: ['Cưỡi gió mà lên!', 'Đạp luồng sóng dữ!', 'Không cúi đầu!'],
      nga: 'Ta ngã... chứ không quỳ.',
      dem: ['Chết rồi còn bị xua đi đánh. Thương thay.', 'Để ta tiễn họ một đoạn.'],
      thang: ['Sóng lặng rồi.', 'Người đất này không sinh ra để quỳ.'],
    },
    wish: { t: 'diet', foe: 'ky', n: 12 }, way: 'gan',
    base: { hp: 260, dmg: 20, rate: 1.25, range: 2, speed: 6.2, armor: 0.12 },
    craft: ['Kèm thủ lĩnh luyện gươm mỗi sáng: thủ lĩnh đánh mạnh thêm 10%.', { satThuong: 0.1 }],
    skill: { id: 'dapSong', name: 'Đạp Luồng Sóng Dữ', text: 'Một luồng gió cuộn như sóng biển, xô cả hàng giặc lùi về sau.', move: 'song', cd: 21, power: 68, r: 5, len: 18, dur: 0, count: 1, look: 'vang' },
    tree: [
      ['bt_nua', 3, 0, 'gio', 'Con Gái Núi Nưa', 'Núi cao, gió lớn.', '', { satThuong: 0.12 }],
      ['bt_gio', 1.5, 1, 'gio', 'Cưỡi Cơn Gió Mạnh', 'Gió đi tới đâu, ta tới đó.', 'bt_nua', undefined, { len: 5 }],
      ['bt_song', 0.5, 2, 'nuoc', 'Đạp Sóng Mà Đi', 'Sóng dữ cũng phải rẽ.', 'bt_gio', undefined, { power: 25 }],
      ['bt_cong', 2, 2, 'trong', 'Cưỡi Voi Đánh Cồng', 'Lên núi mà xem Bà Triệu.', 'bt_gio', undefined, { cd: -4 }],
      ['bt_kinh', 1.5, 3, 'kiem', 'Chém Cá Kình Biển Đông', 'Ra tay là dứt.', 'bt_song', { chiMang: 0.12 }],
      ['bt_giap', 4.5, 1, 'khien', 'Áo Giáp Vàng', 'Giặc thấy ánh vàng là chùn.', 'bt_nua', { giap: 0.07 }],
      ['bt_voi', 5, 2, 'voi', 'Voi Trắng Một Ngà', 'Tương truyền bà thuần được voi.', 'bt_giap', { mau: 0.2 }],
      ['bt_nhuy', 4.5, 3, 'co', 'Nhụy Kiều Tướng Quân', 'Tên nghĩa quân gọi bà.', 'bt_voi', { tocDo: 0.14, mau: 0.1 }, undefined, 2],
      ['bt_dan', 3, 4, 'sao', 'Cứu Dân Khỏi Đắm Chìm', 'Quét sạch bờ cõi.', 'bt_kinh', { satThuong: 0.15 }, { power: 40, r: 2 }, 3],
    ],
  }),

  trieuQuangPhuc: hero('trieuQuangPhuc', {
    name: 'Triệu Quang Phục', title: 'Triệu Việt Vương, thế kỷ 6', far: 1,
    story: 'Tướng của Lý Nam Đế. Quân Lương quá mạnh, ông lui về đầm Dạ Trạch: ngày không để khói bếp, đêm chèo thuyền độc mộc ra đánh, giặc không biết đâu mà lần. Người trong nước gọi ông là Dạ Trạch Vương. Đuổi được giặc, ông lên ngôi, tức Triệu Việt Vương.',
    say: {
      gap: ['Nói khẽ thôi. Lau sậy cũng có tai.', 'Ngày tắt bếp, đêm chèo thuyền. Ta sống thế mấy năm trời.'],
      nho: 'Ta quen đánh đêm. Đêm nào xác dậy, hạ cho ta 20 Xác Lính.',
      cho: 'Đêm còn dài, Xác Lính còn lang thang. Chưa xong đâu.',
      theo: 'Người dám thức với đêm thì đi đường dài được. Ta theo.',
      chieu: ['Dạ Trạch, buông tên!', 'Sương xuống rồi, đánh!', 'Từ trong lau, bắn!'],
      nga: 'Đẩy thuyền ra... đừng chờ ta.',
      dem: ['Bóng tối chẳng có lỗi. Họ cũng vậy.', 'Đi khẽ, đánh nhanh, rồi khấn cho họ một câu.'],
      thang: ['Sáng rồi. Nhóm bếp được rồi.', 'Giờ thì khói cứ việc bay lên.'],
    },
    wish: { t: 'diet', foe: 'xac', n: 20 }, way: 'xa',
    base: { hp: 210, dmg: 20, rate: 1.15, range: 13, speed: 5.9, armor: 0.04 },
    craft: ['Dạy cách đánh trong bóng tối: thủ lĩnh đánh xác sống mạnh thêm 15%.', { diet: 0.15 }],
    skill: { id: 'demDaTrach', name: 'Đêm Dạ Trạch', text: 'Tên từ trong lau bay ra như mưa, trút xuống một vùng, không ai thấy người bắn.', move: 'mua', cd: 22, power: 32, r: 6, len: 0, dur: 3, count: 12, look: 'ngoc' },
    tree: [
      ['tq_lau', 3, 0, 'la', 'Lau Sậy Che Thân', 'Đứng yên là thành cây cỏ.', '', { satThuong: 0.08, giap: 0.04 }],
      ['tq_thuyen', 1.5, 1, 'nuoc', 'Thuyền Độc Mộc', 'Lướt đi không một tiếng nước.', 'tq_lau', undefined, { cd: -4 }],
      ['tq_nghe', 1, 2, 'mat', 'Bắn Theo Tiếng Động', 'Không cần thấy cũng trúng.', 'tq_thuyen', undefined, { count: 4 }],
      ['tq_khoi', 1.5, 3, 'gio', 'Không Khói Không Lửa', 'Giặc chẳng biết ta ở đâu.', 'tq_nghe', undefined, { r: 1.5 }],
      ['tq_dem', 4.5, 1, 'lua', 'Quen Đánh Đêm', 'Càng khuya càng tỉnh.', 'tq_lau', { diet: 0.25 }],
      ['tq_luong', 5.5, 2, 'dat', 'Giữ Đầm Chờ Thời', 'Lâu mấy cũng đợi được.', 'tq_dem', { mau: 0.18, hoiMau: 1.5 }],
      ['tq_cuop', 4, 2, 'kiem', 'Cướp Lương Giặc', 'Đánh vào lúc chúng ngủ.', 'tq_dem', { tocDo: 0.12 }],
      ['tq_mong', 4.5, 3, 'sam', 'Móng Rồng Trên Mũ', 'Chử Đồng Tử trao, chuyện kể.', 'tq_cuop', { satThuong: 0.12, chiMang: 0.1 }, undefined, 2],
      ['tq_vuong', 3, 4, 'sao', 'Dạ Trạch Vương', 'Cả đầm nước cùng ra trận.', 'tq_khoi', { satThuong: 0.12 }, { count: 6, power: 12 }, 3],
    ],
  }),

  phungHung: hero('phungHung', {
    name: 'Phùng Hưng', title: 'Bố Cái Đại Vương, thế kỷ 8', far: 1,
    story: 'Hào trưởng đất Đường Lâm, sách xưa chép ông vật được trâu, đánh được hổ. Ông cùng em nổi dậy vây phủ Tống Bình, quan đô hộ Cao Chính Bình lo sợ mà chết. Khi ông mất, người ta tôn là Bố Cái Đại Vương: bố là cha, cái là mẹ của dân.',
    say: {
      gap: ['Đường Lâm nhiều hổ, nên ta quen đi trước.', 'Thấy có khói bếp, ta vào hỏi thăm bà con.'],
      nho: 'Đồng còn xác thì ai dám xuống cấy. Gom về 25 xác giúp bà con.',
      cho: 'Ngoài đồng vẫn còn người nằm đó. Gom nốt đã.',
      theo: 'Đồng sạch, dân yên. Vậy là người một nhà.',
      chieu: ['Hổ dữ cũng phải lùi!', 'Dân ở sau lưng ta!', 'Đứng lại đó!'],
      nga: 'Che cho dân trước... đừng lo cho ta.',
      dem: ['Con cái nhà ai mà nằm lại xứ này.', 'Không cha mẹ nào ở đây. Vậy để ta tiễn.'],
      thang: ['Trẻ con ra đồng được rồi.', 'Mở cổng, đón bà con về.'],
    },
    wish: { t: 'gomXac', n: 25 }, way: 'gan',
    base: { hp: 330, dmg: 30, rate: 0.8, range: 1.9, speed: 5.5, armor: 0.16 },
    craft: ['Một mình khiêng đá bằng mấy người: xây rẻ hơn 10%.', { giaXay: -0.1 }],
    skill: { id: 'danhHo', name: 'Vật Trâu Đánh Hổ', text: 'Giậm một chân xuống đất, giặc quanh ông ngã choáng, một lúc mới gượng dậy.', move: 'giam', cd: 20, power: 75, r: 5.5, len: 0, dur: 2, count: 1, look: 'vang' },
    tree: [
      ['ph_trau', 3, 0, 'tay', 'Sức Vật Được Trâu', 'Nắm sừng mà ghì xuống.', '', { satThuong: 0.12 }],
      ['ph_ho', 1.5, 1, 'bua', 'Trị Hổ Đường Lâm', 'Cứu cả làng một phen.', 'ph_trau', undefined, { power: 25 }],
      ['ph_rung', 0.5, 2, 'dat', 'Chân Giậm Đất Rung', 'Ai đứng gần cũng loạng choạng.', 'ph_ho', undefined, { r: 1.5 }],
      ['ph_choang', 2, 2, 'sam', 'Tiếng Quát Giữa Làng', 'Giặc quên cả cầm giáo.', 'ph_ho', undefined, { dur: 1 }],
      ['ph_vay', 1.5, 3, 'co', 'Vây Phủ Tống Bình', 'Khép dần, không vội.', 'ph_rung', { tocDo: 0.15 }],
      ['ph_da', 4.5, 1, 'khien', 'Da Dày Nắng Gió', 'Gai rừng còn chẳng xước.', 'ph_trau', { giap: 0.06 }],
      ['ph_em', 5.5, 2, 'tay', 'Em Mang Nghìn Cân', 'Phùng Hãi gánh đỡ cho anh.', 'ph_da', { chay: 0.06, satThuong: 0.1 }],
      ['ph_dan', 4, 2, 'tim', 'Cha Mẹ Của Dân', 'Còn dân là còn sức.', 'ph_da', { mau: 0.18, hoiMau: 1 }],
      ['ph_bo', 3, 4, 'sao', 'Bố Cái Đại Vương', 'Bố là cha, cái là mẹ.', 'ph_vay ph_dan', { mau: 0.25 }, { power: 40, dur: 1, cd: -3 }, 3],
    ],
  }),

  ngoQuyen: hero('ngoQuyen', {
    name: 'Ngô Quyền', title: 'Ngô Vương, 898–944', far: 1,
    story: 'Năm 938, ông cho đóng cọc nhọn bịt sắt dưới lòng sông Bạch Đằng, nhử thuyền Nam Hán vào lúc triều lên, đợi nước rút mới đánh. Một trận ấy khép lại hơn nghìn năm Bắc thuộc. Năm sau ông xưng vương, chọn Cổ Loa, chính là Loa Thành, làm kinh đô.',
    say: {
      gap: ['Ta cũng từng đóng đô ở đây, sau thủ lĩnh hơn nghìn năm.', 'Hào cạn, thành lở cả rồi. Ta dựng lại thôi.'],
      nho: 'Đánh giặc mạnh phải bày trận trước. Cắm cho ta đủ 12 bãi chông.',
      cho: 'Chông còn thưa, giặc còn lọt. Cắm thêm đi.',
      theo: 'Cọc đã cắm, chỉ còn chờ con nước. Ta ở lại.',
      chieu: ['Nước rút rồi, đánh!', 'Cọc nhọn, dựng lên!', 'Bạch Đằng, một trận!'],
      nga: 'Chờ nước rút... hãy đánh.',
      dem: ['Nước lên rồi nước xuống, ai cũng phải về.', 'Chặn họ lại, rồi trả họ cho đất.'],
      thang: ['Từ nay ta tự làm chủ lấy.', 'Cổ Loa lại có khói bếp.'],
    },
    wish: { t: 'xay', kind: 'chong', level: 1, n: 12 }, way: 'gan',
    base: { hp: 280, dmg: 22, rate: 1.1, range: 2.1, speed: 5.7, armor: 0.15 },
    craft: ['Đi khắp chân lũy, thấy chỗ yếu thì đóng cọc: lũy bền thêm 15%.', { luyMau: 0.15 }],
    skill: { id: 'cocBachDang', name: 'Cọc Bạch Đằng', text: 'Cọc nhọn từ dưới đất trồi lên chắn ngang đường, giặc lao vào là mắc lại.', move: 'coc', cd: 24, power: 32, r: 4, len: 12, dur: 8, count: 9, look: 'nuoc' },
    tree: [
      ['nq_duong', 3, 0, 'mat', 'Người Đất Đường Lâm', 'Mắt sáng, bước như hổ.', '', { satThuong: 0.08, mau: 0.08 }],
      ['nq_sat', 1.5, 1, 'coc', 'Cọc Gỗ Bịt Sắt', 'Đầu nhọn, thân vững.', 'nq_duong', undefined, { power: 12 }],
      ['nq_trieu', 0.5, 2, 'nuoc', 'Thuộc Con Nước', 'Lên xuống đều có giờ.', 'nq_sat', undefined, { dur: 3 }],
      ['nq_nhu', 2, 2, 'gio', 'Nhử Thuyền Vào Cọc', 'Giả thua để chúng đuổi theo.', 'nq_sat', undefined, { cd: -4 }],
      ['nq_kin', 1.5, 3, 'coc', 'Bãi Cọc Kín Sông', 'Không chừa một lối.', 'nq_trieu', undefined, { count: 3 }],
      ['nq_phan', 4.5, 1, 'kiem', 'Trừ Kẻ Rước Giặc', 'Dẹp trong rồi mới đánh ngoài.', 'nq_duong', { satThuong: 0.15 }],
      ['nq_giap', 5, 2, 'khien', 'Áo Giáp Ra Sông', 'Đứng mũi thuyền không lùi.', 'nq_phan', { giap: 0.07 }],
      ['nq_do', 4.5, 3, 'dat', 'Đóng Đô Cổ Loa', 'Về lại tòa thành cũ.', 'nq_giap', { mau: 0.2, hoiMau: 2 }, undefined, 2],
      ['nq_nghin', 3, 4, 'sao', 'Khép Lại Nghìn Năm', 'Một trận, nước có chủ.', 'nq_kin nq_phan', { satThuong: 0.15 }, { power: 20, count: 4 }, 3],
    ],
  }),

  leHoan: hero('leHoan', {
    name: 'Lê Hoàn', title: 'Lê Đại Hành, 941–1005', far: 1,
    story: 'Thập đạo tướng quân nhà Đinh. Quân Tống sắp sang, ông được khoác áo long bào, cầm quân ra trận. Năm 981, ông cho quân trá hàng, dụ chém tướng giặc Hầu Nhân Bảo. Nước yên, ông về núi Đọi cày ruộng tịch điền, sách sử chép là lần đầu có vua đi cày.',
    say: {
      gap: ['Giặc tới cửa, ta mới được khoác áo bào.', 'Thủ lĩnh cũng đang gánh việc như thế.'],
      nho: 'Quân đói thì không đánh được. Mở cho ta 3 thửa ruộng lúa.',
      cho: 'Đủ 3 thửa ruộng rồi hãy nói chuyện quân.',
      theo: 'Lúa lên xanh rồi. Giờ bàn chuyện đánh giặc.',
      chieu: ['Lại đây, ta chờ!', 'Chúng mắc mưu rồi!', 'Mười đạo quân, khép lại!'],
      nga: 'Mười đạo quân... giữ nguyên hàng.',
      dem: ['Làm tướng, ta nợ người chết một chỗ nằm.', 'Dẫn họ về phía ta. Ta tiễn.'],
      thang: ['Giặc lui rồi. Mai ta đi cày.', 'Lúa không bị giẫm, thế là thắng to.'],
    },
    wish: { t: 'xay', kind: 'ruong', level: 1, n: 3 }, way: 'gan',
    base: { hp: 290, dmg: 24, rate: 1.05, range: 2.1, speed: 5.8, armor: 0.16 },
    craft: ['Vua xuống ruộng, ai cũng xuống theo: dân làm nhanh thêm 15%.', { dan: 0.15 }],
    skill: { id: 'traHang', name: 'Kế Trá Hàng', text: 'Giả hạ giáo để dụ giặc ùa tới vây mình. Lúc ấy ông đỡ đòn rất vững.', move: 'khieu', cd: 24, power: 20, r: 8, len: 0, dur: 5, count: 1, look: 'vang' },
    tree: [
      ['lh_thap', 3, 0, 'co', 'Thập Đạo Tướng Quân', 'Mười đạo quân một hiệu lệnh.', '', { satThuong: 0.08, mau: 0.08 }],
      ['lh_thu', 1.5, 1, 'sach', 'Lá Thư Xin Hàng', 'Chữ khiêm nhường, bụng đã định.', 'lh_thap', undefined, { r: 1 }],
      ['lh_nhu', 1, 2, 'mat', 'Giặc Tưởng Đã Thắng', 'Để chúng tới thật gần.', 'lh_thu', undefined, { dur: 2 }],
      ['lh_chem', 1.5, 3, 'kiem', 'Chém Hầu Nhân Bảo', 'Tướng ngã, quân tan.', 'lh_nhu', { satThuong: 0.12, chiMang: 0.08 }],
      ['lh_bao', 4.5, 1, 'khien', 'Khoác Áo Long Bào', 'Nhận áo là nhận gánh.', 'lh_thap', { giap: 0.07 }],
      ['lh_cay', 5.5, 2, 'la', 'Cày Ruộng Tịch Điền', 'Tay cầm cày cho dân theo.', 'lh_bao', { hoiMau: 3 }],
      ['lh_song', 4, 2, 'coc', 'Chặn Sông Bạch Đằng', 'Theo kế người đi trước.', 'lh_bao', { mau: 0.18 }],
      ['lh_hu', 4.5, 3, 'dat', 'Hũ Vàng Núi Đọi', 'Đất trả công người cày.', 'lh_song', { tocDo: 0.12, mau: 0.12 }, undefined, 2],
      ['lh_pha', 3, 4, 'sao', 'Phá Tống Bình Chiêm', 'Bắc yên, Nam cũng yên.', 'lh_chem lh_song', { satThuong: 0.18, giap: 0.05 }, { dur: 1, cd: -5 }, 3],
    ],
  }),

  yetKieu: hero('yetKieu', {
    name: 'Yết Kiêu', title: 'Gia tướng của Trần Hưng Đạo, thế kỷ 13', far: 1,
    story: 'Tương truyền tên thật là Phạm Hữu Thế, dân chài Hạ Bì, lặn dưới nước như đi trên cạn, đêm đêm đục thủng thuyền giặc. Sử chép năm quân ta phải lui, thuyền tản hết, một mình ông ở lại Bãi Tân: chưa thấy Đại vương thì nhất định không dời thuyền.',
    say: {
      gap: ['Khẽ thôi, thuyền giặc neo ngay khúc trên.', 'Tôi ở dưới nước từ đêm qua, giờ mới lên.'],
      nho: 'Đục thuyền giặc phải có mũi đục tốt. Đào ở mỏ cho tôi 20 đồng.',
      cho: 'Đồng chưa đủ đúc mũi đục. Tôi giữ thuyền chờ đây.',
      theo: 'Đục sắc rồi. Thủ lĩnh ở đâu, thuyền tôi chờ ở đó.',
      chieu: ['Nước cuốn đây!', 'Xuống đáy cả đi!', 'Đục thủng thuyền giặc!'],
      nga: 'Thuyền... tôi vẫn giữ.',
      dem: ['Đáy sông tôi gặp nhiều người như họ. Lạnh lắm.', 'Đưa họ lên bờ, cho họ ấm đất.'],
      thang: ['Sông nhà mình lại trong rồi.', 'Đại vương mà thấy, chắc cũng vui.'],
    },
    wish: { t: 'gop', res: 'dong', n: 20 }, way: 'gan',
    base: { hp: 210, dmg: 19, rate: 1.35, range: 2.2, speed: 6.4, armor: 0.05 },
    craft: ['Lặn vớt của chìm dưới sông: tiền thu về thêm 10%.', { tien: 0.1 }],
    skill: { id: 'xoayNuoc', name: 'Xoáy Nước Đáy Sông', text: 'Nước từ đâu cuộn lên quanh ông thành xoáy, quật ngã mọi kẻ đứng gần.', move: 'quay', cd: 17, power: 66, r: 5.5, len: 0, dur: 0, count: 1, look: 'nuoc' },
    tree: [
      ['yk_chai', 3, 0, 'nuoc', 'Dân Chài Hạ Bì', 'Biết bơi trước khi biết đi.', '', { satThuong: 0.08, chay: 0.05 }],
      ['yk_duc', 1.5, 1, 'bua', 'Mũi Đục Đồng', 'Gõ nhẹ mà ăn sâu.', 'yk_chai', undefined, { power: 22 }],
      ['yk_lan', 1, 2, 'nuoc', 'Lặn Bảy Ngày Đêm', 'Dân gian kể vậy.', 'yk_duc', undefined, { cd: -3 }],
      ['yk_ba', 1.5, 3, 'sam', 'Một Đêm Ba Mươi Thuyền', 'Sáng ra giặc mới hay.', 'yk_lan', undefined, { r: 1.5 }],
      ['yk_long', 4.5, 1, 'tim', 'Lông Trâu Thần', 'Chuyện kể ông nuốt được.', 'yk_chai', { hoiMau: 2 }],
      ['yk_luoi', 5.5, 2, 'gio', 'Rạch Lưới Mà Ra', 'Lưới nào rồi cũng có kẽ.', 'yk_long', { chiMang: 0.1 }],
      ['yk_tan', 4, 2, 'coc', 'Giữ Thuyền Bãi Tân', 'Chưa thấy chủ, chưa rời bến.', 'yk_long', { mau: 0.18, giap: 0.06 }],
      ['yk_hong', 4.5, 3, 'la', 'Sáu Trụ Cánh Chim', 'Chim bay cao nhờ cánh khỏe.', 'yk_tan', { tocDo: 0.16 }, undefined, 2],
      ['yk_soai', 3, 4, 'sao', 'Đệ Nhất Đô Soái', 'Danh vua ban cho người lặn.', 'yk_ba', { satThuong: 0.15 }, { power: 45, r: 0.5 }, 3],
    ],
  }),

  tranBinhTrong: hero('tranBinhTrong', {
    name: 'Trần Bình Trọng', title: 'Bảo Nghĩa vương, 1259–1285', far: 1,
    story: 'Dòng dõi vua Lê Đại Hành. Năm 1285, ông ở lại bãi Thiên Mạc chặn giặc cho đại quân rút, sức kiệt mà bị bắt. Giặc hỏi có muốn làm vương đất Bắc không, ông quát: "Ta thà làm quỷ nước Nam, chứ không thèm làm vương đất Bắc." Năm ấy ông hai mươi sáu tuổi.',
    say: {
      gap: ['Mọi người cứ đi trước. Ta chặn phía sau.', 'Việc này ta quen rồi.'],
      nho: 'Đừng để ai phải làm ma nơi đất khách. Gom 40 xác về giàn thiêu.',
      cho: 'Ngoài bãi vẫn còn người chưa được về.',
      theo: 'Từ nay, sau lưng thủ lĩnh có ta.',
      chieu: ['Bước qua ta đã!', 'Thà làm quỷ nước Nam!', 'Mọi người lui, ta chặn!'],
      nga: 'Ta không lui... ta chỉ ngã thôi.',
      dem: ['Ta từng chọn làm quỷ nước Nam. Ta không sợ họ.', 'Ai bắt họ dậy, ta cho họ nằm lại.'],
      thang: ['Mọi người về đủ cả chứ?', 'Lần này không ai phải ở lại một mình.'],
    },
    wish: { t: 'gomXac', n: 40 }, way: 'gan',
    base: { hp: 330, dmg: 20, rate: 1, range: 2, speed: 5.5, armor: 0.25 },
    craft: ['Đêm nào cũng gác cho thủ lĩnh ngủ: thủ lĩnh có thêm 15% máu.', { mau: 0.15 }],
    skill: { id: 'chanHau', name: 'Chặn Hậu Thiên Mạc', text: 'Đứng chắn giữa đường, kéo hết giặc quanh đó về phía mình và đỡ đòn thay mọi người.', move: 'khieu', cd: 22, power: 20, r: 9, len: 0, dur: 6, count: 1, look: 'son' },
    tree: [
      ['tb_dong', 3, 0, 'tim', 'Dòng Dõi Lê Đại Hành', 'Máu người giữ nước.', '', { mau: 0.15 }],
      ['tb_mac', 1.5, 1, 'coc', 'Ở Lại Thiên Mạc', 'Thêm một khắc, thêm người thoát.', 'tb_dong', undefined, { dur: 2 }],
      ['tb_nhin', 1, 2, 'khien', 'Không Nói Nửa Lời', 'Giặc hỏi gì cũng lặng im.', 'tb_mac', undefined, { cd: -4 }],
      ['tb_vuong', 1.5, 3, 'co', 'Không Thèm Làm Vương', 'Giặc nghe mà sững lại.', 'tb_nhin', undefined, { r: 2 }],
      ['tb_khien', 4.5, 1, 'khien', 'Khiên Chắn Bãi Sông', 'Tên bay cắm đầy mặt khiên.', 'tb_dong', { giap: 0.06 }],
      ['tb_tuoi', 5, 2, 'kiem', 'Hai Mươi Sáu Tuổi', 'Sức đang độ nhất.', 'tb_khien', { satThuong: 0.18, tocDo: 0.08 }],
      ['tb_duong', 4.5, 3, 'tim', 'Giữ Đường Vua Rút', 'Chưa ai qua được chỗ ông.', 'tb_tuoi', { mau: 0.18, hoiMau: 3 }, undefined, 2],
      ['tb_quy', 3, 4, 'sao', 'Quỷ Nước Nam', 'Thà ở lại đất này mãi mãi.', 'tb_vuong tb_duong', { giap: 0.08, satThuong: 0.15 }, { dur: 2 }, 2],
    ],
  }),

  // ---------------------------------------------------------------- the far corners
  lyThuongKiet: hero('lyThuongKiet', {
    name: 'Lý Thường Kiệt', title: 'Thái úy nhà Lý, 1019–1105', far: 2,
    story: 'Ông đem quân đánh trước vào Ung Châu để chặn mũi nhọn quân Tống, rồi về đắp lũy dọc sông Như Nguyệt. Sử chép một đêm năm ấy, từ trong đền vang tiếng thơ "Nam quốc sơn hà, Nam đế cư". Quân ta nức lòng. Năm 1077, quân Tống phải lui.',
    say: {
      gap: ['Ngồi chờ giặc, chi bằng ra chặn trước.', 'Lắng nghe đi. Đêm nay sông đọc thơ.'],
      nho: 'Có lũy vững mới có phòng tuyến. Đắp cho ta 24 đoạn lũy đất nện.',
      cho: 'Phòng tuyến còn đứt quãng. Nâng lũy lên đất nện cho đủ đã.',
      theo: 'Lũy đã liền một dải. Sông núi này có chủ.',
      chieu: ['Nam quốc sơn hà!', 'Sông Như Nguyệt, dâng lên!', 'Sách trời đã định!'],
      nga: 'Giữ lấy bờ sông... đừng lui.',
      dem: ['Thơ này, ta đọc cho cả người chết nghe.', 'Về đi. Nước các ngươi không ở đây.'],
      thang: ['Sông núi nước Nam, vua Nam ở.', 'Mở lối cho chúng về, dân đỡ khổ.'],
    },
    wish: { t: 'xay', kind: 'luy', level: 2, n: 24 }, way: 'gan',
    base: { hp: 290, dmg: 28, rate: 1.05, range: 2.2, speed: 5.7, armor: 0.18 },
    craft: ['Lo phòng tuyến ngày đêm: lũy bền thêm 15%, chòi và súng bắn nhanh thêm 6%.', { luyMau: 0.15, thapNhanh: 0.06 }],
    skill: { id: 'nhuNguyet', name: 'Phòng Tuyến Như Nguyệt', text: 'Sóng sông Như Nguyệt dâng lên theo tiếng thơ, đẩy cả đoàn giặc lùi lại.', move: 'song', cd: 24, power: 88, r: 6, len: 20, dur: 0, count: 1, look: 'nuoc' },
    tree: [
      ['lk_uy', 3, 0, 'kiem', 'Thái Úy Triều Lý', 'Cầm quân từ thuở trẻ.', '', { satThuong: 0.12 }],
      ['lk_cu', 1.5, 1, 'coc', 'Cừ Tre Mấy Tầng', 'Rào kín suốt bờ Nam.', 'lk_uy', undefined, { r: 1 }],
      ['lk_vuot', 0.5, 2, 'nuoc', 'Đêm Vượt Sông', 'Đánh úp khi giặc mỏi.', 'lk_cu', undefined, { len: 5 }],
      ['lk_kenh', 2, 2, 'gio', 'Chặn Thuyền Đông Kênh', 'Không cho thuyền giặc gặp bộ.', 'lk_cu', undefined, { cd: -4 }],
      ['lk_tho', 1.5, 3, 'sach', 'Thơ Vang Trong Đền', 'Nghe thơ, tay thêm sức.', 'lk_vuot', undefined, { power: 32 }],
      ['lk_truoc', 4.5, 1, 'gio', 'Đánh Trước Một Bước', 'Chặn mũi nhọn của giặc.', 'lk_uy', { tocDo: 0.12 }],
      ['lk_ba', 5, 2, 'tim', 'Ba Đời Vua Tin Cậy', 'Một lòng, tóc đã bạc.', 'lk_truoc', { mau: 0.18 }],
      ['lk_lo', 4.5, 3, 'co', 'Lời Bố Cáo Yên Dân', 'Đánh giặc, không đụng tới dân.', 'lk_ba', { giap: 0.08, hoiMau: 2 }, undefined, 2],
      ['lk_nam', 3, 4, 'sao', 'Nam Quốc Sơn Hà', 'Rành rành định phận sách trời.', 'lk_tho lk_truoc', { satThuong: 0.18 }, { power: 40, r: 1 }, 3],
    ],
  }),

  tranHungDao: hero('tranHungDao', {
    name: 'Trần Hưng Đạo', title: 'Hưng Đạo Đại Vương, mất năm 1300', far: 2,
    story: 'Trần Quốc Tuấn, người thống lĩnh quân Trần thắng giặc Nguyên năm 1285 và 1288. Lúc thế giặc mạnh nhất, ông thưa vua: "Bệ hạ chém đầu tôi trước rồi hãy hàng." Lúc sắp mất, ông còn dặn khoan thư sức dân để làm kế sâu rễ bền gốc. Dân thờ ông là Đức Thánh Trần.',
    say: {
      gap: ['Toa Đô, Ô Mã Nhi, Thoát Hoan, ta đều đã gặp.', 'Tới bữa quên ăn, nửa đêm vỗ gối, ta cũng từng.', 'Nhưng muốn thắng, phải bền từ gốc.'],
      nho: 'Cầm đại quân thì mình phải vững trước. Khi thủ lĩnh lên cấp 12, ta sẽ tới.',
      cho: 'Chưa tới lúc. Lên cấp 12 đã, giặc còn đông.',
      theo: 'Anh em hòa thuận, cả nước góp sức. Vậy là thắng được. Ta đi.',
      chieu: ['Tướng sĩ, nghe hịch!', 'Cả nước góp sức!', 'Năm nay đánh giặc nhàn!'],
      nga: 'Giữ lòng quân... quân còn, thành còn.',
      dem: ['Lúc sống là giặc, lúc chết là người.', 'Dẹp cho yên, sáng mai thắp cho họ nén hương.'],
      thang: ['Thắng rồi, hãy để dân nghỉ sức.', 'Lòng dân mới là thành cao nhất.'],
    },
    wish: { t: 'cap', n: 12 }, way: 'gan',
    base: { hp: 320, dmg: 32, rate: 1, range: 2.2, speed: 5.6, armor: 0.2 },
    craft: ['Dạy binh thư cho mọi người: các tướng mạnh thêm 12%, kinh nghiệm thêm 8%.', { tuong: 0.12, kinhNghiem: 0.08 }],
    skill: { id: 'hichTuongSi', name: 'Hịch Tướng Sĩ', text: 'Đọc hịch giữa trận: tất cả quanh ông đánh mạnh và nhanh hơn hẳn.', move: 'hich', cd: 30, power: 0.45, r: 9, len: 0, dur: 10, count: 1, look: 'son' },
    tree: [
      ['th_tiet', 3, 0, 'kiem', 'Quốc Công Tiết Chế', 'Cả nước giao quân cho ông.', '', { satThuong: 0.08, mau: 0.08 }],
      ['th_hich', 1.5, 1, 'trong', 'Hịch Truyền Ba Quân', 'Người sau nghe người trước.', 'th_tiet', undefined, { r: 1.5 }],
      ['th_goi', 0.5, 2, 'tim', 'Nửa Đêm Vỗ Gối', 'Nghĩ tới giặc là không ngủ.', 'th_hich', undefined, { dur: 3 }],
      ['th_thu', 2, 2, 'sach', 'Binh Thư Yếu Lược', 'Việc quân đã tính sẵn.', 'th_hich', undefined, { cd: -5 }],
      ['th_mot', 1.5, 3, 'co', 'Một Lòng Cha Con', 'Quân như thế thì ai thắng nổi.', 'th_goi', undefined, { power: 0.1 }],
      ['th_vuon', 4.5, 1, 'dat', 'Vườn Không Nhà Trống', 'Lui hôm nay để thắng ngày mai.', 'th_tiet', { mau: 0.18 }],
      ['th_gac', 4, 2, 'khien', 'Gác Bỏ Thù Nhà', 'Việc nước đặt lên trên.', 'th_vuon', { giap: 0.07 }],
      ['th_than', 5.5, 2, 'nuoc', 'Bến Bình Than', 'Vua tôi cùng bàn việc nước.', 'th_vuon', { hoiMau: 3 }],
      ['th_bach', 4.5, 3, 'coc', 'Bạch Đằng Lần Thứ Ba', 'Lại cọc ấy, lại con nước ấy.', 'th_gac', { satThuong: 0.18, tocDo: 0.08 }, undefined, 2],
      ['th_thanh', 3, 4, 'sao', 'Đức Thánh Trần', 'Sâu rễ thì bền gốc.', 'th_mot th_gac', { satThuong: 0.18 }, { power: 0.15, dur: 3 }, 3],
    ],
  }),

  leLoi: hero('leLoi', {
    name: 'Lê Lợi', title: 'Lê Thái Tổ, 1385–1433', far: 2,
    story: 'Hào trưởng Lam Sơn, dựng cờ năm 1418. Mấy lần phải rút lên núi Chí Linh, hết cả lương ăn, ông vẫn cùng anh em gượng dậy. Mười năm thì đuổi xong quân Minh. Truyền thuyết kể gươm Thuận Thiên là của Long Quân cho mượn, xong việc ông trả lại ở hồ Gươm.',
    say: {
      gap: ['Gươm này là gươm mượn, ta chưa dám nghỉ.', 'Ta biết cái đói của người mới dựng cờ.'],
      nho: 'Ở Chí Linh, anh em ta từng nhịn đói mà đánh. Góp 60 lúa nuôi quân.',
      cho: 'Lương chưa đủ 60 lúa. Đừng vội ra quân.',
      theo: 'Rượu đổ xuống sông, ai cũng được uống. Từ nay là anh em!',
      chieu: ['Gươm Thuận Thiên!', 'Lam Sơn tụ nghĩa!', 'Gươm thần, mở đường!'],
      nga: 'Đỡ lấy gươm... ta chưa trả được.',
      dem: ['Năm ấy ta cấp thuyền, cấp ngựa cho giặc về.', 'Những người này, ta cũng muốn cho về.'],
      thang: ['Bờ cõi yên rồi, dân lại cày cấy.', 'Có mượn có trả. Gươm này rồi ta cũng trả.'],
    },
    wish: { t: 'gop', res: 'lua', n: 60 }, way: 'gan',
    base: { hp: 300, dmg: 30, rate: 1.1, range: 2.2, speed: 5.8, armor: 0.18 },
    craft: ['Cùng dân đồn điền, tích lương: dân làm nhanh thêm 12%, tiền thêm 8%.', { dan: 0.12, tien: 0.08 }],
    skill: { id: 'thuanThien', name: 'Gươm Thuận Thiên', text: 'Lưỡi gươm lóe sáng, một vệt ánh vàng chém suốt qua cả đoàn giặc.', move: 'xuyen', cd: 22, power: 140, r: 3, len: 22, dur: 0, count: 1, look: 'vang' },
    tree: [
      ['ll_lam', 3, 0, 'co', 'Dựng Cờ Lam Sơn', 'Áo vải mà dám đứng lên.', '', { satThuong: 0.08, mau: 0.08 }],
      ['ll_luoi', 1.5, 1, 'kiem', 'Lưỡi Gươm Trong Lưới', 'Ba lần quăng, ba lần gặp.', 'll_lam', undefined, { power: 30 }],
      ['ll_chuoi', 0.5, 2, 'la', 'Chuôi Gươm Ngọn Đa', 'Lưỡi gặp chuôi, vừa như in.', 'll_luoi', undefined, { len: 5 }],
      ['ll_ai', 2, 2, 'dat', 'Ải Chi Lăng', 'Liễu Thăng dừng lại ở đó.', 'll_luoi', { chiMang: 0.1 }],
      ['ll_vay', 1.5, 3, 'gio', 'Vây Thành Đông Quan', 'Đánh mãi, không cho nghỉ.', 'll_chuoi', undefined, { cd: -5 }],
      ['ll_gai', 4.5, 1, 'tim', 'Nằm Gai Nếm Mật', 'Khổ mấy cũng chịu được.', 'll_lam', { hoiMau: 3 }],
      ['ll_linh', 5.5, 2, 'dat', 'Ba Lần Chí Linh', 'Lui ba lần, dậy ba lần.', 'll_gai', { mau: 0.2 }],
      ['ll_the', 4, 2, 'tay', 'Hội Thề Lũng Nhai', 'Mười chín người, một lời thề.', 'll_gai', { tocDo: 0.12 }],
      ['ll_lai', 4.5, 3, 'khien', 'Ơn Lê Lai', 'Người ấy mặc áo thay ông.', 'll_the', { giap: 0.08, mau: 0.12 }, undefined, 2],
      ['ll_muoi', 3, 4, 'sao', 'Mười Năm Đuổi Giặc', 'Thuận lòng trời, thuận lòng dân.', 'll_vay', { satThuong: 0.18 }, { power: 60, r: 1 }, 3],
    ],
  }),

  nguyenTrai: hero('nguyenTrai', {
    name: 'Nguyễn Trãi', title: 'Hiệu Ức Trai, 1380–1442', far: 2,
    story: 'Người bày mưu bên Lê Lợi, chủ trương đánh vào lòng người, viết thư khuyên nhiều thành giặc mở cửa ra hàng. Thắng giặc, ông viết Bình Ngô đại cáo: "Việc nhân nghĩa cốt ở yên dân", lấy đại nghĩa thắng hung tàn, lấy chí nhân thay cường bạo.',
    say: {
      gap: ['Mời thủ lĩnh ngồi. Tôi viết dở một lá thư.', 'Có thành mở bằng gươm, có thành mở bằng chữ.'],
      nho: 'Yên dân thì trước phải giữ được dân. Giữ vững thêm 3 trận, tôi xin theo.',
      cho: 'Chưa đủ 3 trận. Tôi vẫn nghe tiếng chiêng, thủ lĩnh cứ giữ.',
      theo: 'Dân còn, thành còn. Bút này xin theo thủ lĩnh.',
      chieu: ['Đại nghĩa thắng hung tàn!', 'Chí nhân thay cường bạo!', 'Việc nhân nghĩa, cốt yên dân!'],
      nga: 'Giữ hộ tôi... mấy trang giấy.',
      dem: ['Thư tôi viết, họ không đọc được nữa rồi.', 'Lấy nhân nghĩa mà tiễn họ.'],
      thang: ['Trận này, để tôi chép lại cho đời sau.', 'Mài mực thôi. Hôm nay viết chữ vui.'],
    },
    wish: { t: 'giu', n: 3 }, way: 'xa',
    base: { hp: 220, dmg: 28, rate: 1.05, range: 12, speed: 5.5, armor: 0.05 },
    craft: ['Tính toán sổ sách, bàn mưu kế: xây rẻ hơn 10%, kinh nghiệm thêm 10%.', { giaXay: -0.1, kinhNghiem: 0.1 }],
    skill: { id: 'daiNghia', name: 'Đại Nghĩa Chí Nhân', text: 'Lời cáo vang lên: người quanh ông lành vết thương, nhà cửa được vá lại.', move: 'chua', cd: 28, power: 120, r: 8, len: 0, dur: 0, count: 1, look: 'ngoc' },
    tree: [
      ['nt_cha', 3, 0, 'tim', 'Lời Cha Nơi Ải Bắc', 'Về lo rửa nhục cho nước.', '', { mau: 0.15 }],
      ['nt_nhan', 1.5, 1, 'sach', 'Việc Nhân Nghĩa', 'Gốc của mọi việc.', 'nt_cha', undefined, { power: 40 }],
      ['nt_yen', 1, 2, 'tim', 'Cốt Ở Yên Dân', 'Không bỏ sót một ai.', 'nt_nhan', undefined, { r: 2 }],
      ['nt_hang', 1.5, 3, 'sach', 'Thư Gửi Vương Thông', 'Khuyên giặc lui, đỡ đổ máu.', 'nt_yen', undefined, { cd: -6 }],
      ['nt_tam', 4.5, 1, 'mat', 'Đánh Vào Lòng Người', 'Hơn cả đánh thành.', 'nt_cha', { satThuong: 0.18 }],
      ['nt_la', 4, 2, 'la', 'Chữ Trên Lá Rừng', 'Kiến gặm lá thành lời, dân kể.', 'nt_tam', { tocDo: 0.15 }],
      ['nt_con', 5.5, 2, 'nuoc', 'Suối Côn Sơn', 'Nghe suối như nghe đàn.', 'nt_tam', { hoiMau: 2.5 }],
      ['nt_sach', 4.5, 3, 'sach', 'Bình Ngô Sách', 'Kế lớn dâng ở Lỗi Giang.', 'nt_la', { tam: 2, chiMang: 0.12 }, undefined, 2],
      ['nt_cao', 3, 4, 'sao', 'Bình Ngô Đại Cáo', 'Lời nước nhà, nghìn năm còn.', 'nt_hang', { mau: 0.15 }, { power: 90, r: 1, cd: -3 }, 3],
    ],
  }),

  nguyenHue: hero('nguyenHue', {
    name: 'Nguyễn Huệ', title: 'Hoàng đế Quang Trung, 1753–1792', far: 2,
    story: 'Người Tây Sơn, đánh trận nào cũng nhanh như gió. Năm 1785 ông phá quân Xiêm ở Rạch Gầm, Xoài Mút. Cuối năm 1788, ông lên ngôi rồi kéo quân ra Bắc, cho lính ăn Tết trước. Mồng năm Tết Kỷ Dậu 1789 đã vào Thăng Long, áo bào sạm đen khói súng.',
    say: {
      gap: ['Ta đi suốt đêm, tới sớm hơn hẹn.', 'Giặc đang ngủ say. Đánh ngay thì hơn.'],
      nho: 'Việc quân quý ở chỗ nhanh. Hạ 300 tên giặc rồi ta hợp quân.',
      cho: 'Chưa đủ 300 tên. Đánh dồn vào, đừng cho chúng thở.',
      theo: 'Cho quân ăn Tết trước đi. Xong rồi, ta đánh một trận là yên.',
      chieu: ['Đánh cho để đen răng!', 'Hỏa hổ, tiến lên!', 'Nước Nam có chủ!'],
      nga: 'Đừng dừng quân... cứ tiến.',
      dem: ['Trận Đống Đa xong, xác giặc cũng được chôn thành gò.', 'Đánh cho nhanh, chôn cho tử tế.'],
      thang: ['Hẹn mồng bảy, mồng năm đã xong.', 'Mai gửi một cành đào về báo tin vui.'],
    },
    wish: { t: 'diet', n: 300 }, way: 'gan',
    base: { hp: 310, dmg: 27, rate: 1.3, range: 2.1, speed: 6.5, armor: 0.18 },
    craft: ['Đốc thợ đúc súng, nhồi thuốc: chòi và súng mạnh thêm 12%, bắn nhanh thêm 8%.', { thapSat: 0.12, thapNhanh: 0.08 }],
    skill: { id: 'hoaHoTaySon', name: 'Hỏa Hổ Tây Sơn', text: 'Hỏa hổ phun một biển lửa giữa đội hình giặc, đất còn cháy mãi.', move: 'lua', cd: 22, power: 22, r: 6, len: 0, dur: 6, count: 1, look: 'lua' },
    tree: [
      ['nh_vai', 3, 0, 'co', 'Áo Vải Cờ Đào', 'Từ đất Tây Sơn đứng lên.', '', { satThuong: 0.1, chay: 0.04 }],
      ['nh_ho', 1.5, 1, 'lua', 'Ống Hỏa Hổ', 'Lửa phun, giặc rối hàng.', 'nh_vai', undefined, { power: 6 }],
      ['nh_khoi', 0.5, 2, 'lua', 'Áo Bào Đen Khói', 'Đi giữa khói mà chỉ huy.', 'nh_ho', undefined, { dur: 2 }],
      ['nh_rom', 2, 2, 'khien', 'Rơm Ướt Bọc Ván', 'Hai mươi tấm ván che tên đạn.', 'nh_ho', { giap: 0.06 }],
      ['nh_ngoc', 1.5, 3, 'lua', 'Lửa Đồn Ngọc Hồi', 'Đồn vỡ trong một buổi sáng.', 'nh_khoi', undefined, { r: 1.5 }],
      ['nh_vong', 4.5, 1, 'gio', 'Hai Khiêng Một Nghỉ', 'Đi đêm đi ngày, quân vẫn khỏe.', 'nh_vai', { chay: 0.06, hoiMau: 2 }],
      ['nh_rach', 5.5, 2, 'nuoc', 'Rạch Gầm Xoài Mút', 'Một trận, thuyền Xiêm tan hết.', 'nh_vong', { chiMang: 0.1 }],
      ['nh_tet', 4, 2, 'tim', 'Ăn Tết Trước', 'No bụng rồi mới lên đường.', 'nh_vong', { mau: 0.18 }],
      ['nh_voi', 4.5, 3, 'voi', 'Voi Trận Đi Đầu', 'Ngựa giặc thấy voi là lùi.', 'nh_tet', { satThuong: 0.12, tocDo: 0.12 }, undefined, 2],
      ['nh_dau', 3, 4, 'sao', 'Mồng Năm Tết Kỷ Dậu', 'Hẹn mồng bảy, tới sớm.', 'nh_ngoc', { tocDo: 0.15 }, { power: 14, cd: -5 }, 3],
    ],
  }),

  buiThiXuan: hero('buiThiXuan', {
    name: 'Bùi Thị Xuân', title: 'Nữ tướng Tây Sơn, mất năm 1802', far: 2,
    story: 'Người Bình Định, giỏi song kiếm, chỉ huy đội voi của quân Tây Sơn. Dân gian kể bà từng cứu Trần Quang Diệu khỏi miệng hổ, rồi hai người nên vợ chồng. Năm 1802, bà cưỡi voi thúc quân đánh lũy Trấn Ninh đến cùng. Lúc sa cơ, bà không hề cúi đầu.',
    say: {
      gap: ['Đừng tới gần từ phía sau. Voi chỉ quen tiếng tôi.', 'Đàn voi này theo tôi từ đất Tây Sơn.'],
      nho: 'Khiên giặc dày mấy cũng có lúc nứt. Hạ 20 khiên binh rồi gọi tôi.',
      cho: 'Hàng khiên vẫn còn đứng đó. Phá tiếp đi.',
      theo: 'Voi đã no, kiếm đã mài. Cho tôi giữ mặt trước.',
      chieu: ['Voi trận, dậy!', 'Giẫm phẳng hàng khiên!', 'Nổi trống, thúc voi lên!'],
      nga: 'Dắt voi về... đừng để nó sợ.',
      dem: ['Voi không sợ họ. Voi chỉ buồn.', 'Bước nhẹ thôi, cho họ ngủ lại.'],
      thang: ['Tắm cho voi đi, hôm nay chúng giỏi lắm.', 'Giữ được rồi. Không lùi một bước.'],
    },
    wish: { t: 'diet', foe: 'khien', n: 20 }, way: 'gan',
    base: { hp: 270, dmg: 22, rate: 1.5, range: 2, speed: 6.2, armor: 0.14 },
    craft: ['Cho voi kéo gỗ, thồ đá: mỗi nhát gom thêm 12%, dân làm nhanh thêm 8%.', { gom: 0.12, dan: 0.08 }],
    skill: { id: 'doanVoi', name: 'Đoàn Voi Tây Sơn', text: 'Gọi voi chiến tới, giẫm nát đội hình giặc một lúc rồi về rừng.', move: 'goi', cd: 38, power: 50, r: 3, len: 18, dur: 12, count: 3, look: 'son' },
    tree: [
      ['bx_vo', 3, 0, 'kiem', 'Võ Đất Bình Định', 'Con gái cũng múa roi, đi quyền.', '', { tocDo: 0.1 }],
      ['bx_trong', 1.5, 1, 'trong', 'Voi Nghe Tiếng Trống', 'Trống giục thì voi tiến.', 'bx_vo', undefined, { dur: 3 }],
      ['bx_dan', 1, 2, 'voi', 'Luyện Đàn Voi Chiến', 'Gọi tên từng con một.', 'bx_trong', undefined, { count: 1 }],
      ['bx_sung', 1.5, 3, 'sam', 'Đặt Súng Lưng Voi', 'Voi đi tới đâu, súng nổ tới đó.', 'bx_dan', undefined, { power: 20 }],
      ['bx_song', 4.5, 1, 'kiem', 'Song Kiếm', 'Tay che, tay đánh.', 'bx_vo', { satThuong: 0.12, giap: 0.03 }],
      ['bx_ho', 5.5, 2, 'mat', 'Cứu Người Miệng Hổ', 'Không kịp nghĩ, chỉ kịp chém.', 'bx_song', { chiMang: 0.12 }],
      ['bx_nu', 4, 2, 'co', 'Đội Nữ Binh', 'Chị em cùng học, cùng ra trận.', 'bx_song', { mau: 0.18 }],
      ['bx_luy', 4.5, 3, 'khien', 'Lũy Trấn Ninh', 'Đánh từ sáng tới chiều.', 'bx_nu', { giap: 0.07, hoiMau: 3 }, undefined, 2],
      ['bx_phung', 3, 4, 'sao', 'Phượng Hoàng Tây Sơn', 'Chim đầu đàn của năm nữ tướng.', 'bx_sung', { satThuong: 0.15 }, { count: 1, cd: -6 }, 3],
    ],
  }),
}
