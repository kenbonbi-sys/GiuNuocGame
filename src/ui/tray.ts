/**
 * By day: everything that can be built, always in the same row under the same keys. Choosing a card asks where it
 * should stand, and the ground answers in green and red. A building that already stands opens a small board of its own.
 */
import { BUILD, BUILD_ORDER, MAX_RAISE, RAISE_COST, type Cost } from '../core/data.ts'
import type { BuildKind, Building, GameState, Res } from '../core/types.ts'
import { clamp } from '../core/math.ts'
import { attr, el, flag, press, replay, svg, text } from './dom.ts'
import type { Plan } from './host.ts'
import { icon } from './icons.ts'
import { Price, keycap, lack, type Kit } from './kit.ts'
import { banner, print, seal, sheet, type Ground, type Painter } from './paint.ts'

/** the pigment each picture stands on */
const TINT: Record<BuildKind, Ground> = { choiNo: 'hoe', baiCoc: 'nuoc', ruong: 'ma', luyTre: 'hoe', nhaSan: 'hong', mieu: 'nuoc', loDuc: 'ma', thanCo: 'hong', chieng: 'hoe' }
/** how much of a card the picture takes: from the top, or from the left on a wide one */
const TOP = 0.56, SIDE = 0.4
/** the raise card has one more line to print, so its picture is lower */
const LOW = 0.46, ROW = 0.5

const sum = (cs: Cost[]) => cs.reduce<Cost>((a, c) => { for (const r in c) a[r as Res] = (a[r as Res] ?? 0) + (c[r as Res] ?? 0); return a }, {})
const half = (c: Cost): Cost => Object.fromEntries(Object.entries(c).map(([r, n]) => [r, Math.ceil((n ?? 0) / 2)]))
/** Will tonight's sea cover ground of this height? */
export const drowns = (s: GameState, level: number) => s.forecast.peak > level + 0.05

interface Card {
  n: HTMLButtonElement
  poor: (v: boolean) => void
  price: Price
  cost: Cost
  gain: boolean
  say: string
  act(): void
}
/** a place in the row */
interface Slot extends Card { plan: Plan; from: number; on: (v: boolean) => void; shut: (v: boolean) => void }

/** The raise card's picture: this ground against tonight's highest water, and one step more. */
function gauge(parent: Element) {
  const s = svg('svg', { class: 'do-cao', viewBox: '0 0 100 66', 'aria-hidden': 'true' }, parent)
  s.innerHTML = '<path class="d-nuoc"/><path class="d-song"/><path class="d-dat"/><path class="d-co"/><path class="d-them"/><path class="d-mui" d="M50 0 61 11H54.6V19H45.4V11H39Z"/>'
  const set = [...s.children].map(c => attr(c, 'd')), mui = attr(s.lastElementChild!, 'transform')
  const y = (l: number) => 62 - clamp(l + 1, 0, 8) * 6.4
  return (level: number, peak: number, more: boolean) => {
    const w = y(peak), g = y(level), n = y(level + 1)
    let wave = `M0 ${w}`
    for (let x = 0; x < 100; x += 12.5) wave += `q3.1 -3.4 6.25 0t6.25 0`
    set[0](`${wave}V66H0Z`); set[1](wave)
    set[2](`M24 66 26 ${g}H74L76 66Z`); set[3](`M26 ${g + 3.4}H74V${g}H26Z`)
    set[4](more ? `M29 ${g - 1.5}V${n}H71V${g - 1.5}` : '')
    mui(more ? `translate(0 ${n - 13})` : 'scale(0)')
  }
}

export class Tray {
  readonly el: HTMLElement
  readonly seal: HTMLButtonElement
  private kit: Kit
  private s: GameState | null = null
  private slots: Slot[] = []
  private row: HTMLElement
  private poorCb: (miss: { r: Res; n: number }[]) => void
  private rush: (v: boolean) => void
  // the line above the row
  private line: HTMLElement
  private help: (v: string) => void
  private drop: HTMLButtonElement
  private look: Card | null = null
  private measure: ReturnType<typeof gauge>
  // the board of one building
  private board: HTMLElement
  private name: (v: string) => void
  private pips: HTMLElement
  private wet: (v: string) => void
  private drowned: (v: boolean) => void
  private up: Card; private fix: Card; private down: Card
  private upName: (v: string) => void
  private upText: (v: string) => void
  private upPic: HTMLElement
  private fixPic: HTMLElement
  private sig = ''

  constructor(kit: Kit, poor: (miss: { r: Res; n: number }[]) => void) {
    this.kit = kit; this.poorCb = poor
    const { host, skins } = kit
    this.el = el('div', 'khay')
    this.el.hidden = true

    // ---- one building
    this.board = el('div', 'bang-nha', this.el)
    this.board.hidden = true
    const top = el('div', 'dong nha-dau', this.board)
    skins.add(top, sheet({ line: 2.2, shape: (x, y, w, h) => banner(x, y, w, h, 7) }))
    this.name = text(el('b', 'fd', top))
    this.pips = el('span', 'cap-do', top, '<i></i><i></i><i></i>')
    const wetN = el('span', 'ngap', top, icon('mucNuoc'))
    this.wet = text(el('span', '', wetN)); this.drowned = flag(wetN, 'uot')
    const x = press('dong-x', top, 'Đóng', () => host.open(-1)); x.insertAdjacentHTML('beforeend', icon('dong_'))
    const acts = el('div', 'nha-viec', this.board)
    this.up = this.card(acts, 'rong', print('hoe', SIDE, true), () => host.cmd.upgrade(host.opened()))
    this.upPic = el('span', 'the-anh', this.up.n)
    el('span', 'the-nang', this.upPic, icon('nang'))
    this.upName = text(el('span', 'the-ten fd', this.up.n)); this.upText = text(el('span', 'the-loi', this.up.n))
    this.finish(this.up, 'Nâng cấp thì công trình lành lặn như mới.', 'E')
    this.fix = this.card(acts, 'rong', print('hong', SIDE, true), () => host.cmd.repair(host.opened()))
    this.fixPic = el('span', 'the-anh', this.fix.n)
    el('span', 'the-nang', this.fixPic, icon('bua'))
    el('span', 'the-ten fd', this.fix.n, 'Dựng lại'); el('span', 'the-loi', this.fix.n, 'Nguyên như cũ, tốn một nửa')
    this.finish(this.fix, 'Dựng lại công trình đã sập, giữ nguyên cấp.', 'E')
    this.down = this.card(acts, '', print('hong', TOP), () => { host.cmd.sell(host.opened()); host.open(-1) })
    el('span', 'the-anh hinh', this.down.n, icon('ha'))
    el('span', 'the-ten fd', this.down.n, 'Dỡ bỏ')
    this.finish(this.down, 'Dỡ đi, lấy lại một nửa.', '')
    this.down.gain = true

    // ---- the row
    const line = (this.line = el('div', 'dong', this.el))
    line.hidden = true
    skins.add(line, sheet({ line: 2.2, shape: (x, y, w, h) => banner(x, y, w, h, 7) }))
    this.help = text(el('span', 'dong-loi', line))
    this.drop = press('dong-x', line, 'Thôi, không đặt nữa', () => host.plan(null)); this.drop.insertAdjacentHTML('beforeend', icon('dong_'))
    this.row = el('div', 'the-hang', this.el)
    const slot = (plan: Plan, look: Painter, from: number, say: string, key: string, face: (n: HTMLElement) => void) => {
      const c = this.card(this.row, '', look, () => host.plan(host.planning() === plan ? null : plan))
      face(c.n)
      this.finish(c, say, key)
      if (from > 1) el('span', 'the-khoa', c.n, `Ngày ${from}`)
      const q: Slot = Object.assign(c, { plan, from, on: flag(c.n, 'chon'), shut: flag(c.n, 'khoa') })
      this.slots.push(q)
      return q
    }
    BUILD_ORDER.forEach((k, i) => {
      const b = BUILD[k]
      slot(k, print(TINT[k], ROW), b.from, b.blurb, String(i + 1), n => { kit.pics.put(el('span', 'the-anh', n), k); el('span', 'the-ten fd', n, b.name) }).cost = b.cost[0]
    })
    let draw!: ReturnType<typeof gauge>
    slot('dat', print('ma', LOW), 1, 'Đắp thêm đá cho đất cao lên một bậc. Càng cao càng khó ngập, chòi bắn càng xa.', '0', n => { draw = gauge(el('span', 'the-anh do', n)); el('span', 'the-ten fd', n, 'Nâng đất') }).cost = RAISE_COST[0]
    this.measure = draw

    // the seal that calls the night
    this.seal = press('an', null, 'Gióng trống, vào đêm', () => host.cmd.strike())
    skins.add(this.seal, seal({ inset: 5, line: 2 }))
    this.seal.insertAdjacentHTML('beforeend', `${icon('trong')}<span class="fd">Gióng<br>trống</span>`)
    keycap(kit, this.seal, 'T')
    this.rush = flag(this.seal, 'gap')
  }

  private card(parent: Element, cls: string, look: Painter, act: () => void): Card {
    const n = press('the ' + cls, parent, '', () => { if (this.held) { this.held = false; return } this.go(c) })
    this.kit.skins.add(n, look)
    const c: Card = { n, poor: flag(n, 'ngheo'), price: null!, cost: {}, gain: false, say: '', act }
    // a mouse only has to rest on a card to read about it, a finger has to stay
    n.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') this.look = c })
    n.addEventListener('pointerleave', () => { clearTimeout(this.hold); this.look = null })
    n.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') this.hold = window.setTimeout(() => { this.held = true; this.look = c }, 340) })
    for (const t of ['pointerup', 'pointercancel']) n.addEventListener(t, () => clearTimeout(this.hold))
    return c
  }
  private hold = 0
  private held = false
  private finish(c: Card, say: string, key: string) {
    c.price = new Price(c.n); c.say = say
    if (key) keycap(this.kit, c.n, key)
    c.n.setAttribute('aria-label', `${c.n.querySelector('.the-ten')?.textContent ?? ''}. ${say}`)
  }

  private go(c: Card) {
    const q = c as Slot, s = this.s
    if (!s) return
    if (q.plan && q.from > s.night) { replay(c.n, 'lac'); return }
    const miss = !c.gain ? lack(s.stock, c.cost) : []
    if (miss.length) { replay(c.n, 'lac'); this.poorCb(miss); return }
    replay(c.n, 'nhan')
    c.act()
  }
  /** The nth card from the keyboard. Pressed again, it is put down where the hero stands. */
  key(n: number) {
    const c = this.slots[n - 1], { host } = this.kit
    if (!c || this.el.hidden) return
    if (host.planning() === c.plan) host.placeHere(); else this.go(c)
  }
  /** what E does while the board of a building is open */
  main() { this.go(this.fix.n.hidden ? this.up : this.fix) }

  /** a card by the name of what it builds, for the tour to point at */
  find(plan: Plan) { return this.slots.find(q => q.plan === plan)?.n ?? null }

  update(s: GameState) {
    this.s = s
    const { host } = this.kit, day = s.phase === 'ngay', plan = host.planning(), over = host.tile()
    if (this.seal.hidden === day) this.seal.hidden = !day
    if (this.el.hidden === day) { this.el.hidden = !day; this.look = null }
    if (!day) return
    this.rush(s.dayLeft < 10)
    for (const q of this.slots) {
      const shut = q.from > s.night
      if (q.plan === 'dat') q.cost = RAISE_COST[plan === 'dat' && over > 0 ? Math.min(s.tiles[over].raise, MAX_RAISE - 1) : 0]
      q.shut(shut); q.on(plan === q.plan)
      q.price.set(q.cost, s.stock); q.poor(!shut && lack(s.stock, q.cost).length > 0)
    }
    this.measure(plan === 'dat' && over > 0 ? s.tiles[over].level : 1, s.forecast.peak, true)

    // what is being asked, or what a card is about
    const c = this.look as Slot | null
    let say = ''
    if (plan) {
      const what = plan === 'dat' ? 'Nâng đất' : BUILD[plan].name
      say = over > 0 && host.allowed(over) ? `${what}: bậc ${s.tiles[over].level}, ${drowns(s, s.tiles[over].level + (plan === 'dat' ? 1 : 0)) ? 'đêm nay sẽ ngập' : 'đêm nay không ngập'}`
        : `${what}: ${this.kit.touch ? 'chạm vào' : 'bấm vào'} ô xanh để ${plan === 'dat' ? 'nâng' : 'đặt'}`
    } else if (c) say = c.plan && c.from > s.night ? `Mở vào ngày ${c.from}. ${c.say}` : c.say
    this.help(say)
    if (this.line.hidden !== !say) this.line.hidden = !say
    if (this.drop.hidden === !!plan) this.drop.hidden = !plan
    this.house(s)
  }

  /** The board of the building that was opened, if any. */
  private house(s: GameState) {
    const tile = this.kit.host.opened(), id = tile < 0 ? -1 : s.tiles[tile].building, b = id < 0 ? null : s.buildings.find(q => q.id === id) ?? null
    if (this.board.hidden === !!b) { this.board.hidden = !b; this.el.classList.toggle('co-nha', !!b); this.sig = '' }
    if (!b) return
    const sig = `${b.id}|${b.level}|${b.ruined}|${s.tiles[tile].level}`
    if (sig !== this.sig) { this.sig = sig; this.fill(s, b) }
    for (const c of [this.up, this.fix]) if (!c.n.hidden) { c.price.set(c.cost, s.stock); c.poor(lack(s.stock, c.cost).length > 0) }
  }
  private fill(s: GameState, b: Building) {
    const info = BUILD[b.kind], wet = drowns(s, s.tiles[b.tile].level)
    this.name(b.ruined ? `${info.name} đã sập` : info.name)
    this.pips.dataset.cap = String(b.level)
    this.wet(wet ? 'đêm nay sẽ ngập' : 'đêm nay không ngập'); this.drowned(wet)
    this.fix.n.hidden = !b.ruined
    this.up.n.hidden = b.ruined || b.level === 3
    if (b.ruined) { this.kit.pics.put(this.fixPic, b.kind); this.fix.cost = half(info.cost[b.level - 1]) }
    else if (b.level < 3) {
      const next = b.level as 1 | 2
      this.kit.pics.put(this.upPic, b.kind)
      this.up.cost = info.cost[next]; this.upName(`Lên cấp ${next + 1}`); this.upText(info.up[next - 1])
    }
    this.down.cost = b.ruined ? {} : half(sum(info.cost.slice(0, b.level))); this.down.price.set(this.down.cost, null, true)
  }
}
