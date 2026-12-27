/**
 * What can be built. Only what has been opened is here, and never more than a handful at once: as soon as the row grows
 * long it falls into three groups, wall, fight, village. While something is in the hand, one line says what it costs and
 * which keys help. In a fight, and always under a thumb, the row is folded away behind a hammer.
 */
import { RES_NAME, WORK } from '../core/data.ts'
import { HALF } from '../core/types.ts'
import { whyNoFort } from '../sim/forts.ts'
import type { Cost, Ev, Res, State, WorkKind } from '../core/types.ts'
import { el, flag, press, replay, text } from '../../ui/dom.ts'
import { banner, print, seal, sheet, type Ground, type Painter } from '../../ui/paint.ts'
import { Price, icon, keycap, missing, photo, short, type IconName } from './icons.ts'
import type { LKit } from './kit.ts'

export const GROUPS: { id: string; name: string; art: IconName; ground: Ground; kinds: WorkKind[] }[] = [
  { id: 'luy', name: 'Lũy', art: 'luy', ground: 'ma', kinds: ['luy', 'cong', 'chong', 'hoDau'] },
  { id: 'danh', name: 'Đánh', art: 'wNo', ground: 'hoe', kinds: ['choiNo', 'mayDa', 'thanCo', 'chieng', 'noThan', 'binh'] },
  { id: 'lang', name: 'Làng', art: 'nha', ground: 'hong', kinds: ['thieu', 'lan', 'ruong', 'kho', 'khach', 'xuong', 'loRen', 'mieu', 'cho'] },
  { id: 'xa', name: 'Đồn', art: 'don', ground: 'ma', kinds: ['don'] },
]
export const GROUND_OF = Object.fromEntries(GROUPS.flatMap(g => g.kinds.map(k => [k, g.ground]))) as Record<WorkKind, Ground>
GROUND_OF.loi = 'hong'
/** up to so many cards lie in one row without groups */
const ONE_ROW = 6
/** how much of a card the picture takes */
const TOP = 0.52, LOW = 0.43

/** 'Thiếu 4 tre, 2 gỗ' */
export const lackText = (s: State, c: Cost) => 'Thiếu ' + missing(s.stock, c).map(q => `${q.n} ${RES_NAME[q.r].toLowerCase()}`).join(', ')

/** A card that costs something. Resting on it shows its words; a finger has to stay for that. */
export class Card {
  readonly n: HTMLButtonElement
  readonly price: Price
  cost: Cost = {}
  say = ''
  poor: (v: boolean) => void
  held = false
  private wait = 0
  constructor(kit: LKit, parent: Element, cls: string, look: Painter, name: string, act: () => void, seen: (c: Card | null) => void = () => {}) {
    const n = (this.n = press('l-the ' + cls, parent, name, () => { if (this.held) { this.held = false; return } act() }))
    kit.skins.add(n, look)
    this.poor = flag(n, 'ngheo')
    n.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') seen(this) })
    n.addEventListener('pointerleave', () => { clearTimeout(this.wait); seen(null) })
    n.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') this.wait = window.setTimeout(() => { this.held = true; seen(this) }, 340) })
    for (const t of ['pointerup', 'pointercancel']) n.addEventListener(t, () => clearTimeout(this.wait))
    this.price = new Price(n)
  }
}

interface Slot { c: Card; kind: WorkKind; group: number; on: (v: boolean) => void; full: (v: boolean) => void; fresh: (v: boolean) => void; cap: (v: string) => void; isNew: boolean }

/** how long it takes to drop, as in ui.css */
const DROP = 0.2
export class Tray {
  readonly el: HTMLElement
  /** opens the row where it is folded away */
  readonly hammer: HTMLButtonElement
  /** for the thumb while something is in the hand: turn, put down, never mind */
  readonly hand: HTMLElement
  private kit: LKit
  private s: State | null = null
  private slots: Slot[] = []
  private shown: Slot[] = []
  private tabs: { n: HTMLButtonElement; on: (v: boolean) => void; fresh: (v: boolean) => void }[] = []
  private tabRow: HTMLElement
  private row: HTMLElement
  private group = 0
  private grouped = false
  private look: Card | null = null
  private poorCb: (c: Cost) => void
  private tick = 0
  /** asked for although it is folded away */
  private out = false
  private sig = ''
  // the line above
  private line: HTMLElement
  private help: (v: string) => void
  private bad: (v: boolean) => void
  private bill: HTMLElement
  private many: (v: string) => void
  private sum: Price
  private total: Cost = {}
  private keys: HTMLElement
  private spin: HTMLElement
  private put: HTMLButtonElement
  private able: (v: boolean) => void
  private twist: HTMLButtonElement

  constructor(kit: LKit, poor: (c: Cost) => void) {
    this.kit = kit; this.poorCb = poor
    const { host, skins } = kit
    this.el = el('div', 'l-khay')

    const line = (this.line = el('div', 'l-dong', this.el))
    line.hidden = true
    skins.add(line, sheet({ line: 2.2, shape: (x, y, w, h) => banner(x, y, w, h, 7) }))
    const say = el('span', 'l-dong-loi', line)
    this.help = text(say); this.bad = flag(say, 'do')
    this.bill = el('span', 'l-tinh', line)
    this.many = text(el('b', 'fd', this.bill)); this.sum = new Price(this.bill)
    this.keys = el('span', 'l-phim', line)
    this.spin = el('span', '', this.keys); keycap(kit, this.spin, 'R'); this.spin.append('xoay')
    const off = el('span', '', this.keys); keycap(kit, off, 'Esc'); off.append('thôi')

    this.tabRow = el('div', 'l-nhom', this.el)
    GROUPS.forEach((g, i) => {
      const n = press('l-tab', this.tabRow, g.name, () => { kit.tap('chon'); this.turnTo(i) })
      skins.add(n, sheet({ line: 2 }))
      n.insertAdjacentHTML('beforeend', `${icon(g.art)}<span class="fd">${g.name}</span>`)
      this.tabs.push({ n, on: flag(n, 'chon'), fresh: flag(n, 'moi') })
    })
    keycap(kit, this.tabRow, 'Tab')
    const shut = press('l-tab l-dong-khay', this.tabRow, 'Đóng', () => { kit.tap('dong'); this.toggle() })
    skins.add(shut, sheet({ line: 2 })); shut.insertAdjacentHTML('beforeend', icon('dong_'))
    this.row = el('div', 'l-hang', this.el)
    GROUPS.forEach((g, i) => g.kinds.forEach(kind => {
      const b = WORK[kind], c = new Card(kit, this.row, '', print(g.ground, Object.keys(b.cost[0]).length > 2 ? LOW : TOP), b.name, () => this.go(q), v => this.see(v ? q : null))
      const pic = el('span', 'l-the-anh l-anh', undefined), name = el('span', `l-the-ten fd${b.name.length > 10 ? ' dai' : ''}`, undefined, b.name)
      c.price.el.before(pic, name)
      photo(pic, kind, b.name)
      c.say = b.blurb; c.n.setAttribute('aria-label', `${b.name}. ${b.blurb}`)
      const q: Slot = { c, kind, group: i, on: flag(c.n, 'chon'), full: flag(c.n, 'du'), fresh: flag(c.n, 'moi'), cap: keycap(kit, c.n, '').set, isNew: false }
      el('span', 'l-du', c.n, 'Đủ rồi')
      c.n.hidden = true
      this.slots.push(q)
    }))

    this.hammer = press('l-o l-bua', null, 'Xây', () => { kit.tap('mo'); this.toggle() })
    skins.add(this.hammer, seal({ inset: 5, line: 1.8 }))
    this.hammer.insertAdjacentHTML('beforeend', icon('bua'))
    keycap(kit, this.hammer, 'B')
    this.hammer.hidden = true
    this.news = flag(this.hammer, 'moi')

    this.hand = el('div', 'l-tay-dat')
    this.hand.hidden = true
    const hand = (cls: string, name: string, art: IconName, f: () => void) => {
      const n = press('l-o ' + cls, this.hand, name, () => { kit.tap('bam'); f() })
      skins.add(n, cls === 'l-dat' ? seal({ inset: 6, line: 2.2 }) : sheet({ line: 2.4 }))
      n.insertAdjacentHTML('beforeend', `${icon(art)}<span class="fd">${name}</span>`)
      return n
    }
    hand('l-thoi', 'Thôi', 'dong_', () => host.choose(null))
    this.twist = hand('l-xoay', 'Xoay', 'lai', () => host.turn())
    this.put = hand('l-dat', 'Đặt', 'dau', () => host.place())
    this.able = flag(this.put, 'mo-di')
  }

  // ---- choosing

  private see(q: Slot | null) {
    this.look = q?.c ?? null
    if (q?.isNew) { q.isNew = false; q.fresh(false) }
  }
  private go(q: Slot) {
    const s = this.s, { host } = this.kit
    if (!s) return
    if (host.plan()?.kind === q.kind) { host.choose(null); return }
    if (q.kind !== 'don' && !host.w.town.can(q.kind)) { replay(q.c.n, 'lac'); this.kit.tap('loi'); return }
    if (short(s.stock, q.c.cost)) { replay(q.c.n, 'lac'); this.kit.tap('loi'); this.poorCb(q.c.cost); return }
    replay(q.c.n, 'nhan'); this.kit.tap('chon')
    this.see(q)
    host.choose(q.kind)
  }
  /** the nth card from the keyboard */
  key(n: number) {
    if (this.hammer.hidden && this.el.hidden) return
    if (this.el.hidden) { this.out = this.quick = true; this.update(this.s!, 0) }
    const q = this.shown[n - 1]
    if (q) this.go(q)
  }
  /** the next group */
  next() { if (this.grouped && !this.el.hidden) { this.kit.tap('chon'); let g = this.group; do g = (g + 1) % GROUPS.length; while (this.tabs[g].n.hidden); this.turnTo(g) } }
  private turnTo(i: number) { this.group = i; this.sig = ''; this.look = null; if (this.s) this.lay(this.s) }
  toggle() { this.out = !this.out; if (!this.out && this.kit.host.plan()) this.kit.host.choose(null) }
  /** folds the row away again, where it is not always there; true when there was something to fold */
  get spread() { return !this.el.hidden && this.folds && this.out }
  fold() { const v = this.out; this.out = false; return v && this.folds }
  /** it lies folded away under a hammer unless it is asked for, so that the land is seen and not the cards */
  private folds = true
  /** seconds until it has dropped out of sight */
  private going = 0
  /** called up by the number of a card: it goes again once that is put down */
  private quick = false
  private held = false
  private news: (v: boolean) => void
  find(k: WorkKind) { return this.slots.find(q => q.kind === k)?.c.n ?? null }

  fresh() { this.out = false; this.group = 0; this.sig = ''; this.look = null; for (const q of this.slots) { q.isNew = false; q.fresh(false) } }

  // ---- every frame

  /** what is open, in groups or in one row; and what it costs today */
  private lay(s: State) {
    // out in the country there is only one thing to build, and that one nowhere else
    const out = Math.max(Math.abs(s.self.x), Math.abs(s.self.z)) > HALF && !this.kit.host.w.land.shut
    const open = this.slots.filter(q => s.open.includes(q.kind) && (q.kind === 'don') === out)
    this.grouped = open.length > ONE_ROW
    if (this.grouped && !open.some(q => q.group === this.group)) this.group = open[0].group
    const { town } = this.kit.host.w
    for (const q of open) { q.c.cost = town.price(q.kind, 1); q.c.price.set(q.c.cost, s.stock); q.full(!town.can(q.kind)) }
    this.tabs.forEach((t, i) => { t.on(i === this.group); t.fresh(open.some(q => q.group === i && q.isNew)); t.n.hidden = !open.some(q => q.group === i) })
    const sig = (out ? 'x' : '') + open.length + (this.grouped ? '|' + this.group : '') + this.folds
    if (sig === this.sig) return
    this.sig = sig
    this.tabRow.hidden = !this.grouped && !this.folds; this.el.classList.toggle('mot-hang', !this.grouped); this.el.classList.toggle('gap-lai', this.folds)
    this.shown = open.filter(q => !this.grouped || q.group === this.group)
    for (const q of this.slots) { const i = this.shown.indexOf(q); q.c.n.hidden = i < 0; if (i >= 0) q.cap(String((i + 1) % 10)) }
  }

  /** `busy`: a board or a talk has the place */
  update(s: State, dt: number, busy = false) {
    this.s = s
    const { host, form, touch } = this.kit, plan = host.plan(), any = s.open.length > 1 && s.phase !== 'thua'
    if (this.quick && this.held && !plan) this.out = this.quick = false
    this.held = !!plan
    const show = any && !busy && this.out && !(plan && (touch || form !== 'rong'))
    // it comes up from the foot of the page and drops back there
    if (show) this.going = 0
    else if (!this.el.hidden && !this.going && !busy && !plan && !this.el.classList.contains('chi-dong')) this.going = DROP
    if (this.going > 0) this.going = Math.max(1e-4, this.going - dt)
    const gone = !show && !(this.going > 1e-4 && !busy && !plan)
    this.el.classList.toggle('xuong', !show && !gone)
    if (this.el.hidden !== gone) { this.el.hidden = gone; this.look = null }
    if (gone) this.going = 0
    this.news(!this.out && this.slots.some(q => q.isNew && s.open.includes(q.kind)))
    // the line about what is in the hand stays even where the row is folded away
    const hammer = any && !busy && !plan
    if (this.hammer.hidden === hammer) this.hammer.hidden = !hammer
    const hand = !!plan && touch
    if (this.hand.hidden === hand) this.hand.hidden = !hand
    if (hand) { this.able(!plan.ok); if (this.twist.hidden !== !!WORK[plan.kind].line) this.twist.hidden = !!WORK[plan.kind].line }
    if (plan && this.el.hidden && !busy) { this.el.hidden = false; this.el.classList.add('chi-dong') } else this.el.classList.toggle('chi-dong', !!plan && !show && !busy)
    if (this.el.hidden) return

    if ((this.tick -= dt) <= 0) { this.tick = 0.4; this.lay(s) }
    for (const q of this.shown) { q.on(plan?.kind === q.kind); q.c.price.set(q.c.cost, s.stock); q.c.poor(short(s.stock, q.c.cost)) }

    const c = this.look
    if (plan) {
      const b = WORK[plan.kind], n = Math.max(1, plan.n), cost = this.slots.find(q => q.kind === plan.kind)?.c.cost ?? {}
      this.help(!plan.ok ? (plan.kind === 'don' && whyNoFort(host.w, plan.x, plan.z)) || 'Chỗ này không đặt được' : b.line && !plan.from ? `${b.name}: ${touch ? 'chạm và kéo' : 'giữ và kéo'} một đường` : b.name)
      this.bad(!plan.ok)
      for (const r in cost) this.total[r as Res] = cost[r as Res]! * n
      for (const r in this.total) if (!(r in cost)) delete this.total[r as Res]
      this.many(n > 1 ? `×${n}` : ''); this.sum.set(this.total, s.stock)
      if (this.spin.hidden !== !!b.line) this.spin.hidden = !!b.line
    } else { this.help(c?.say ?? ''); this.bad(false) }
    const bill = !!plan && plan.ok
    if (this.bill.hidden === bill) this.bill.hidden = !bill
    if (this.keys.hidden === !!plan) this.keys.hidden = !plan
    if (this.line.hidden !== !(plan || c)) this.line.hidden = !(plan || c)
  }

  on(e: Ev) {
    if (e.t === 'moKhoa' && e.kind !== 'don') { const q = this.slots.find(o => o.kind === e.kind); if (q) { q.isNew = true; q.fresh(true) } this.sig = ''; this.tick = 0 }
    else if (e.t === 'hoc' || e.t === 'xay' || e.t === 'thao') this.tick = 0
    else if (e.t === 'pha') this.out = false
  }
}
