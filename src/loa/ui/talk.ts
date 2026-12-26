/** Talking with a general: a face, a few words, what he asks and how far it is done, one thing to answer. With those who are ours already: where they shall stand. */
import { FOE, RES_NAME, WORK } from '../core/data.ts'
import { HERO } from '../core/heroes.ts'
import type { Ev, HeroId, Mate, State, Wish } from '../core/types.ts'
import { clamp } from '../../core/math.ts'
import { cssNum, el, flag, press, replay, text } from '../../ui/dom.ts'
import { seal, sheet } from '../../ui/paint.ts'
import { icon, keycap, photo, resIcon, type IconName } from './icons.ts'
import type { LKit } from './kit.ts'

const low = (v: string) => v.charAt(0).toLowerCase() + v.slice(1)

/** 'Góp 10 tre' */
export function wishText(w: Wish): string {
  switch (w.t) {
    case 'gop': return `Góp ${w.n} ${low(RES_NAME[w.res])}`
    case 'diet': return `Hạ ${w.n} ${w.foe ? low(FOE[w.foe].name) : 'tên giặc'}`
    case 'xay': return `Dựng ${w.n} ${w.kind === 'luy' ? 'đoạn lũy' : low(WORK[w.kind].name)}${w.level > 1 ? ` bậc ${w.level}` : ''}`
    case 'giu': return `Giữ thành qua ${w.n} trận`
    case 'gomXac': return `Gom ${w.n} xác giặc`
    case 'cap': return `Thủ lĩnh lên cấp ${w.n}`
  }
}
export const wishIcon = (w: Wish) => (w.t === 'gop' ? resIcon(w.res) : icon(({ diet: w.t === 'diet' && w.foe?.startsWith('xac') ? 'xacDay' : 'giac', xay: 'bua', giu: 'khien', gomXac: 'xac', cap: 'nang' } as Record<string, IconName>)[w.t]))
/** How far it is done, counted now: what stands and what he is are only written down by the rules when they talk. */
export function wishDone(s: State, m: Mate): number {
  const w = HERO[m.id].wish
  let n = m.done
  if (w.t === 'cap') n = Math.max(n, s.self.level)
  else if (w.t === 'xay') { let k = 0; for (const b of s.works) if (b.kind === w.kind && b.level >= w.level && !b.ruined) k++; n = Math.max(n, k) }
  return Math.min(w.n, n)
}

const ORDERS = [
  { id: 'theo', name: 'Theo ta', art: 'chan', say: 'Đi cùng, đánh cùng. Nhiều nhất ba người.' },
  { id: 'giu', name: 'Giữ chỗ này', art: 'khien', say: 'Đứng gác ngay đây.' },
  { id: 'lam', name: 'Lo việc làng', art: 'bua', say: '' },
] as const

export class Talk {
  readonly el: HTMLElement
  private kit: LKit
  private pic: HTMLElement
  private name: (v: string) => void
  private title: (v: string) => void
  private words: (v: string) => void
  private wordsN: HTMLElement
  private wish: { n: HTMLElement; art: HTMLElement; say: (v: string) => void; bar: (v: number) => void; num: (v: string) => void }
  private main: { n: HTMLButtonElement; say: (v: string) => void; off: (v: boolean) => void }
  private bye: (v: string) => void
  private orders: { n: HTMLElement; on: ((v: boolean) => void)[]; note: (v: string) => void }
  private who: HeroId | null = null
  private last = ''
  private told = ''
  private state = ''
  private s: State | null = null
  private page: (id: HeroId) => void

  /** `page`: opens the generals at this one */
  constructor(kit: LKit, page: (id: HeroId) => void) {
    this.kit = kit; this.page = page
    const { skins, host } = kit
    this.el = el('div', 'l-noi')
    this.el.hidden = true
    skins.add(this.el, sheet({ line: 2.8, inner: 3.4 }))
    this.pic = el('span', 'l-noi-anh l-anh', this.el)
    const body = el('div', 'l-noi-than', this.el), head = el('div', 'l-noi-ten', body)
    this.name = text(el('b', 'fd', head)); this.title = text(el('span', '', head))
    this.wordsN = el('p', 'l-noi-loi', body); this.words = text(this.wordsN)

    const w = el('div', 'l-nho-viec', body), art = el('span', '', w), wt = el('div', '', w), say = text(el('b', 'fd', wt)), bar = el('div', 'l-thanh', wt)
    el('i', '', bar)
    this.wish = { n: w, art, say, bar: cssNum(bar, '--v', 0.01), num: text(el('b', 'l-nho-so fd', w)) }

    const o = el('div', 'l-lenh', body), on = ORDERS.map(q => {
      const n = press('l-lenh-nut', o, q.name, () => { const h = this.who; if (!h) return; kit.tap('chon'); const me = host.s.self; host.cmd.order(h, q.id, me.x, me.z) })
      skins.add(n, sheet({ line: 2 }))
      n.insertAdjacentHTML('beforeend', `${icon(q.art)}<span class="fd">${q.name}</span>`)
      return flag(n, 'chon')
    })
    this.orders = { n: o, on, note: text(el('p', 'l-lenh-loi', o)) }

    const foot = el('div', 'l-noi-nut', body), m = press('l-nut-chu to', foot, 'Trả lời', () => this.answer())
    skins.add(m, seal({ inset: 4, line: 1.6 }))
    keycap(kit, m, 'E')
    this.main = { n: m, say: text(el('span', 'fd', m)), off: flag(m, 'ngheo') }
    const b = press('l-nut-chu', foot, 'Thôi', () => { kit.tap('dong'); host.talk(null) })
    skins.add(b, sheet({ line: 2.2 }))
    this.bye = text(el('span', 'fd', b)); keycap(kit, b, 'Esc')
  }

  /** what E does; false when there is nothing to answer */
  answer(): boolean {
    const id = this.who, s = this.s, { host } = this.kit
    if (!id || !s || this.main.n.hidden) return false
    const m = s.mates.find(q => q.id === id)!
    if (m.state === 'theo' || m.state === 'nga') { this.page(id); return true }
    if (this.main.n.classList.contains('ngheo')) { replay(this.main.n, 'lac'); this.kit.tap('loi'); return true }
    this.kit.tap('chon')
    host.w.band.talk(id)
    return true
  }

  update(s: State): boolean {
    this.s = s
    const { host } = this.kit, id = host.talking(), m = id ? s.mates.find(q => q.id === id) ?? null : null
    if (this.el.hidden === !!m) this.el.hidden = !m
    if (!m || !id) { this.who = null; return false }
    const info = HERO[id]
    if (id !== this.who) {
      this.who = id; this.state = ''
      photo(this.pic, id, info.name); this.name(info.name); this.title(info.title)
      this.wish.art.innerHTML = wishIcon(info.wish); this.wish.say(wishText(info.wish))
      if (this.told !== id) this.last = ''
    }
    const done = wishDone(s, m), n = info.wish.n, met = m.state === 'gap', ours = m.state === 'theo' || m.state === 'nga'
    if (m.state !== this.state) { this.state = m.state; this.el.dataset.y = m.state; this.wish.n.hidden = !met; this.orders.n.hidden = m.state !== 'theo'; this.bye(ours ? 'Đi thôi' : met ? 'Để ta lo' : 'Thôi') }
    // he says first who he is and then what he needs, in one breath
    this.words(this.last ? (met && done < n && this.last === info.say.gap[0] ? [...info.say.gap, info.say.nho].join(' ') : this.last)
      : m.state === 'xa' ? info.say.gap[0] : met ? (done >= n ? 'Xong việc rồi đấy.' : s.marks[`nho.${id}`] ? info.say.cho : info.say.nho) : m.state === 'nga' ? 'Để tôi nghỉ một đêm. Mai lại dậy.' : info.say.theo)
    if (met) { this.wish.bar(clamp(done / n)); this.wish.num(`${done}/${n}`) }
    let word = '', off = false
    if (m.state === 'xa') word = 'Chào hỏi'
    else if (met) {
      if (done >= n) word = 'Mời về thành'
      else if (info.wish.t === 'gop') { const have = Math.floor(s.stock[info.wish.res]); off = have <= 0; word = off ? `Chưa có ${low(RES_NAME[info.wish.res])}` : `Góp ${Math.min(have, n - done)} ${low(RES_NAME[info.wish.res])}` }
    } else word = m.points > 0 ? `Học thêm: ${m.points} điểm` : 'Xem kỹ năng'
    if (this.main.n.hidden !== !word) this.main.n.hidden = !word
    if (word) { this.main.say(word); this.main.off(off) }
    if (m.state === 'theo') { ORDERS.forEach((q, i) => this.orders.on[i](m.order === q.id)); this.orders.note(m.order === 'lam' ? info.craft.text : ORDERS.find(q => q.id === m.order)!.say) }
    return true
  }

  on(e: Ev) {
    if (e.t === 'noi' && (e.hero === this.who || e.hero === this.kit.host.talking())) { this.last = e.text; this.told = e.hero; replay(this.wordsN, 'vao') }
    else if (e.t === 'gop' || e.t === 'theo') replay(this.wish.n, 'nhan')
  }
}
