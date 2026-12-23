/** "Cách chơi": five small prints, each one thing to know. Keys for those who have them, gestures for those who touch. */
import { el } from './dom.ts'
import { icon, type IconName } from './icons.ts'
import { keycap, type Kit } from './kit.ts'

interface Page { title: string; keys: string[]; desk: string; hand: string; art: IconName[] }
const PAGES: Page[] = [
  { title: 'Đi và nhặt', keys: ['W', 'A', 'S', 'D', 'E'], desk: 'Lại gần bụi tre, núi đá hay mỏ đồng rồi bấm E để lấy.', hand: 'Kéo ngón trái để đi. Lại gần bụi tre, núi đá hay mỏ đồng thì bấm nút hiện ra để lấy.', art: ['tre', 'da', 'dong'] },
  { title: 'Dựng làng', keys: ['1', '2', '3'], desk: 'Bấm số để chọn, rồi bấm vào ô xanh để đặt. Đứng trên công trình bấm E để nâng cấp.', hand: 'Chạm vào thẻ để chọn, rồi chạm vào ô xanh để đặt. Chạm vào công trình để nâng cấp.', art: ['bua', 'dinh', 'dat'] },
  { title: 'Con nước', keys: [], desk: 'Nước dâng đưa quái lên bờ. Nước rút thì quái mắc cạn và bị cọc đâm.', hand: 'Nước dâng đưa quái lên bờ. Nước rút thì quái mắc cạn và bị cọc đâm.', art: ['mucNuoc', 'cangCua'] },
  { title: 'Đánh đêm', keys: ['Space'], desk: 'Thủ lĩnh tự bắn, rê chuột để chọn con nào. Bị vây thì lao ngựa sắt.', hand: 'Thủ lĩnh tự bắn con gần nhất. Bị vây thì bấm nút ngựa sắt để lao ra.', art: ['wNo', 'ngua'] },
  { title: 'Phép của thần', keys: ['Q', 'E', 'R', 'F'], desk: 'Giữ phím, rê chuột tới chỗ quái đông rồi thả. Hạ quái để có thêm linh khí.', hand: 'Chạm để dùng ngay, hoặc kéo nút tới chỗ quái đông rồi thả. Hạ quái để có thêm linh khí.', art: ['nui', 'no', 'xich', 'rong'] },
]

export function howTo(kit: Kit, parent: HTMLElement) {
  const row = el('div', 'cach-hang', parent)
  for (const p of PAGES) {
    const n = el('article', 'cach', row)
    el('div', 'cach-hinh', n, p.art.map(k => icon(k)).join(''))
    el('h3', 'fd', n, p.title)
    const k = el('div', 'cach-phim', n)
    for (const c of p.keys) keycap(kit, k, c)
    el('p', 'chu-may', n, p.desk); el('p', 'chu-tay', n, p.hand)
  }
}
