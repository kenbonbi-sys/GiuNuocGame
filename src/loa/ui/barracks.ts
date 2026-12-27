/**
 * What stands on the board of a camp: a card for every kind of soldier that can be had just now, one touch for one more;
 * below them the line of those who wait, the first with how far he has got; touch one and he goes home again, his price
 * comes back. The chieftain's own men have two orders, the others go with their generals.
 */
import { clamp } from '../../core/math.ts'
import { LINE, TROOP, TROOPS, type TroopId } from '../core/troops.ts'
import type { Cost, State, Work } from '../core/types.ts'
import { cssNum, el, flag, press, replay, text } from '../../ui/dom.ts'
import { banner, print, sheet, type Ground } from '../../ui/paint.ts'
import { icon, photo, short } from './icons.ts'
import type { LKit } from './kit.ts'
import { Card } from './tray.ts'

const PAPER: Ground[] = ['hoe', 'hong', 'nuoc', 'ma']

export class Barracks {
  readonly el: HTMLElement
  private kit: LKit
  private poor: (c: Cost) => void
  private say: (v: string) => void
  private grid: HTMLElement
  private cards: { id: TroopId; c: Card; n: (v: string) => void }[] = []
  private queue: { n: HTMLButtonElement; pic: HTMLElement; v: (v: number) => void }[] = []
  private count: (v: string) => void
  private full: (v: boolean) => void
  private orders: { n: HTMLElement; b: HTMLButtonElement[] }
  private camp: Work | null = null
  private s: State | null = null
  private tick = 0

  /** `say`: writes a line at the head of the board, '' takes it away */
  constructor(kit: LKit, parent: Element, poor: (c: Cost) => void, say: (v: string) => void) {
    this.kit = kit; this.poor = poor; this.say = say
    this.el = el('div', 'l-linh', parent)
    this.el.hidden = true
    this.grid = el('div', 'l-linh-luoi', this.el)
    TROOPS.forEach((id, i) => {
      const t = TROOP[id], c = new Card(kit, this.grid, 'l-linh-the', print(PAPER[i % PAPER.length], 0.48), t.name, () => this.go(id, c), v => this.say(v ? t.text : ''))
      const pic = el('span', 'l-the-anh l-anh'), name = el('span', `l-the-ten fd${t.name.length > 13 ? ' dai' : ''}`, undefined, t.name), gift = el('span', 'l-linh-tai', undefined, t.gift)
      c.price.el.before(pic, name, gift)
      photo(pic, `q-${id}`, t.name)
      c.n.setAttribute('aria-label', `${t.name}. ${t.gift}: ${t.text}`)
      c.cost = t.cost
      this.cards.push({ id, c, n: text(el('b', 'l-linh-so fd', c.n)) })
    })

    const foot = el('div', 'l-linh-chan', this.el)
    kit.skins.add(foot, sheet({ line: 2.2, shape: (x, y, w, h) => banner(x, y, w, h, 7) }))
    const beds = el('span', 'l-linh-giuong', foot, icon('kiem'))
    this.count = text(el('b', 'fd', beds)); this.full = flag(beds, 'day')
    const line = el('span', 'l-linh-hang', foot)
    for (let i = 0; i < LINE; i++) {
      const n = press('l-linh-cho', line, 'Thôi luyện', () => { const b = this.camp, of = b?.q?.[i]; if (b && of && kit.host.cmd.recruit(b.id, of, -1)) { kit.tap('dong'); this.tick = 0 } })
      const pic = el('span', 'l-anh', n)
      this.queue.push({ n, pic, v: cssNum(n, '--v', 0.01) })
    }
    const two = el('span', 'l-linh-lenh', foot), b = (['Theo ta', 'Giữ trại'] as const).map((v, i) => { const q = press('', two, v, () => { kit.tap('bam'); kit.host.cmd.guard(i === 1); this.tick = 0 }); q.append(v); return q })
    this.orders = { n: two, b }
  }

  private go(id: TroopId, c: Card) {
    const { kit, s, camp } = this
    if (!s || !camp) return
    if (short(s.stock, TROOP[id].cost)) { replay(c.n, 'lac'); kit.tap('loi'); this.poor(TROOP[id].cost); return }
    if (kit.host.cmd.recruit(camp.id, id, 1)) { replay(c.n, 'nhan'); kit.tap('bam') } else { replay(c.n, 'lac'); replay(this.el.querySelector('.l-linh-giuong')!, 'lac') }
    this.tick = 0
  }

  update(s: State, b: Work | null, dt: number) {
    const on = !!b && b.kind === 'binh' && !b.ruined
    if (this.el.hidden === on) { this.el.hidden = !on; this.tick = 0; this.say('') }
    this.s = s; this.camp = on ? b : null
    if (!on || !b) return
    const q = b.q ?? []
    if (q.length) this.queue[0].v(clamp((b.qt ?? 0) / TROOP[q[0]].time))
    if ((this.tick -= dt) > 0) return
    this.tick = 0.2
    const { troops } = this.kit.host.w, used = troops.used(), beds = troops.beds()
    for (const c of this.cards) {
      const may = troops.may(c.id), t = TROOP[c.id]
      if (c.c.n.hidden === may) c.c.n.hidden = !may
      if (!may) continue
      const n = troops.count(c.id)
      c.n(n ? `×${n}` : '')
      c.c.price.set(t.cost, s.stock); c.c.poor(short(s.stock, t.cost) || used + t.room > beds)
    }
    this.count(`${used}/${beds}`); this.full(used >= beds)
    this.queue.forEach((o, i) => {
      const of = q[i]
      if (o.n.hidden === !!of) o.n.hidden = !of
      if (of) { photo(o.pic, `q-${of}`, TROOP[of].name); if (i) o.v(0) }
    })
    const mine = troops.count('vua') > 0
    if (this.orders.n.hidden === mine) this.orders.n.hidden = !mine
    this.orders.b.forEach((n, i) => n.setAttribute('aria-pressed', String((i === 1) === !!s.marks.giuTrai)))
  }
}
