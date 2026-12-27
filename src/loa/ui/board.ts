/**
 * The board of one building: how it stands, what the next level brings and costs, mending and taking down. The fire and
 * the workshop also make tools, the forge makes weapons, the pyre says what a body is worth, the market trades.
 */
import { FOE, LEVEL_NEEDS, PRICE, RES_NAME, TOOL_COST, TOOL_NAME, WEAPON, WORK, heart } from '../core/data.ts'
import { RES, type Cost, type FoeKind, type Level, type Res, type State, type Tier, type Weapon, type Work } from '../core/types.ts'
import { repairPrice, sellPrice } from '../sim/town.ts'
import { clamp } from '../../core/math.ts'
import { fortGives, fortName } from '../sim/forts.ts'
import { cssNum, el, flag, press, replay, text } from '../../ui/dom.ts'
import { banner, print, sheet } from '../../ui/paint.ts'
import { TOOL_ICON, WEAPON_ICON, icon, keycap, photo, resIcon, short } from './icons.ts'
import type { LKit } from './kit.ts'
import { Barracks } from './barracks.ts'
import { Card } from './tray.ts'

const SIDE = 0.36
/** what a new axe opens */
const TOOL_SAYS: Record<1 | 2 | 3, string> = { 1: 'Chặt tre, đốn cây, đập đá', 2: 'Đốn được lim, đào được sắt', 3: 'Mỗi nhát được nhiều hơn' }
const PAID: FoeKind[] = ['bo', 'cung', 'ky', 'khien', 'phap', 'xe', 'nem']
const PYRE = [1, 1.35, 1.7], LOT = 10

/** What the next level of a building brings, or one of its numbers. Also for the generals' screen. */
export const LEVEL_NAME = (b: { kind: Work['kind']; level: number }) => (b.kind === 'loi' ? ['Bếp lửa', 'Nhà dài', 'Đình làng', 'Thành điện', 'Điện An Dương'][b.level - 1] : WORK[b.kind].name)

/** '24 gỗ, 12 lúa' */
export const goodsText = (c: Cost) => RES.filter(r => c[r]).map(r => `${c[r]} ${RES_NAME[r].toLowerCase()}`).join(', ')

interface Make { c: Card; pic: HTMLElement; name: (v: string) => void; line: (v: string) => void; what: 'dungCu' | Weapon | null }

export class Board {
  readonly el: HTMLElement
  private kit: LKit
  private poorCb: (c: Cost) => void
  private name: (v: string) => void
  private pips: HTMLElement
  private bar: { n: HTMLElement; v: (v: number) => void; num: (v: string) => void }
  private note: (v: string) => void
  private up: Card; private fix: Card; private down: Card
  private upName: (v: string) => void
  private upText: (v: string) => void
  private upPic: HTMLElement
  private fixPic: HTMLElement
  private shut: (v: boolean) => void
  private ask: (v: string) => void
  private sure = 0
  private makes: Make[] = []
  private stall: HTMLElement
  private goods: { r: Res; have: (v: number) => void; buy: HTMLButtonElement; sell: HTMLButtonElement; cost: (v: string) => void; gain: (v: string) => void; poorBuy: (v: boolean) => void; poorSell: (v: boolean) => void }[] = []
  private worth: HTMLElement
  private men: Barracks
  /** what the head of the board says when nothing is pointed at */
  private usual = ''
  private paid: ((v: string) => void)[] = []
  private sig = ''
  private tick = 0
  private s: State | null = null
  private b: Work | null = null

  constructor(kit: LKit, poor: (c: Cost) => void) {
    this.kit = kit; this.poorCb = poor
    const { host, skins } = kit
    this.el = el('div', 'l-nha')
    this.el.hidden = true
    const top = el('div', 'l-dong l-nha-dau', this.el)
    skins.add(top, sheet({ line: 2.2, shape: (x, y, w, h) => banner(x, y, w, h, 7) }))
    this.name = text(el('b', 'fd', top))
    this.pips = el('span', 'l-cap-do', top, '<i></i>'.repeat(5))
    const hp = el('span', 'l-nha-mau', top), track = el('span', 'l-thanh', hp)
    el('i', 'sau', track); el('i', '', track)
    this.bar = { n: hp, v: cssNum(track, '--v', 0.01), num: text(el('b', 'fd', hp)) }
    this.note = text(el('span', 'l-nha-loi', top))
    const x = press('l-x', top, 'Đóng', () => { kit.tap('dong'); host.open(-1) }); x.insertAdjacentHTML('beforeend', icon('dong_'))

    // ---- what is made here
    const makes = el('div', 'l-viec l-che', this.el)
    for (let i = 0; i < 3; i++) {
      const c = new Card(kit, makes, 'rong', print(i ? 'nuoc' : 'ma', SIDE, true), 'Làm', () => this.make(m))
      const pic = el('span', 'l-the-anh l-hinh'), name = el('span', 'l-the-ten fd'), line = el('span', 'l-the-loi')
      c.price.el.before(pic, name, line)
      const m: Make = { c, pic, name: text(name), line: text(line), what: null }
      this.makes.push(m)
    }

    // ---- the market
    this.stall = el('div', 'l-cho', this.el)
    skins.add(this.stall, sheet({ line: 2.4 }))
    for (const r of RES) {
      if (!PRICE[r]) continue
      const n = el('div', 'l-sap', this.stall)
      const head = el('span', 'l-sap-ten', n, resIcon(r)), have = text(el('b', 'fd', head)) as (v: number) => void
      el('span', 'l-sap-chu', head, RES_NAME[r])
      const act = (cls: string, word: string, k: 1 | -1) => {
        const q = press('l-sap-nut ' + cls, n, `${word} ${LOT} ${RES_NAME[r]}`, () => this.deal(r, k, q))
        el('span', '', q, `${word} ${LOT}`)
        const t = el('b', 'fd', q, icon('tien'))
        return { q, say: text(el('span', '', t)), poor: flag(q, 'ngheo') }
      }
      const buy = act('mua', 'Mua', 1), sell = act('ban', 'Bán', -1)
      this.goods.push({ r, have, buy: buy.q, sell: sell.q, cost: buy.say, gain: sell.say, poorBuy: buy.poor, poorSell: sell.poor })
    }

    // ---- the pyre
    this.worth = el('div', 'l-gia-xac', this.el)
    skins.add(this.worth, sheet({ line: 2.2 }))
    for (const k of PAID) {
      const n = el('span', 'l-tem', this.worth), p = el('span', 'l-anh', n)
      photo(p, k, FOE[k].name)
      this.paid.push(text(el('b', 'fd', el('span', 'l-tra', n, icon('tien')))))
    }

    this.men = new Barracks(kit, this.el, poor, v => this.note(v || this.usual))

    // ---- raise, mend, take down
    const acts = el('div', 'l-viec', this.el)
    this.up = new Card(kit, acts, 'rong', print('hoe', SIDE, true), 'Nâng cấp', () => this.go(this.up, () => host.cmd.raise(host.opened())))
    this.upPic = el('span', 'l-the-anh l-anh')
    this.up.price.el.before(this.upPic); this.upPic.after(el('span', 'l-the-nang', undefined, icon('nang')))
    const un = el('span', 'l-the-ten fd'), ut = el('span', 'l-the-loi')
    this.up.price.el.before(un, ut); this.upName = text(un); this.upText = text(ut); this.shut = flag(this.up.n, 'khoa')
    keycap(kit, this.up.n, 'E')
    this.fix = new Card(kit, acts, 'rong', print('hong', SIDE, true), 'Sửa', () => this.go(this.fix, () => host.cmd.repair(host.opened())))
    this.fixPic = el('span', 'l-the-anh l-hinh', undefined, icon('bua'))
    const fn = el('span', 'l-the-ten fd', undefined, 'Sửa lại')
    this.fix.price.el.before(this.fixPic, fn, el('span', 'l-the-loi', undefined, 'Lành lặn như mới'))
    keycap(kit, this.fix.n, 'E', 'l-e2')
    this.down = new Card(kit, acts, '', print('hong', 0.42), 'Dỡ bỏ', () => {
      // twice, because nobody can bring back a palace taken down by a slip
      if (this.sure <= 0) { this.sure = 2.6; this.ask('Dỡ thật?'); replay(this.down.n, 'lac'); return }
      kit.tap('bam'); if (host.cmd.sell(host.opened())) host.open(-1)
    })
    const dn = el('span', 'l-the-ten fd', undefined, 'Dỡ bỏ')
    this.down.price.el.before(el('span', 'l-the-anh l-hinh', undefined, icon('bua')), dn); this.ask = text(dn)
  }

  private go(c: Card, act: () => boolean) {
    const s = this.s
    if (!s) return
    if (short(s.stock, c.cost)) { replay(c.n, 'lac'); this.kit.tap('loi'); this.poorCb(c.cost); return }
    if (act()) { replay(c.n, 'nhan'); this.kit.tap('bam') } else replay(c.n, 'lac')
    this.sig = ''
  }
  private make(m: Make) { if (m.what) { const w = m.what; this.go(m.c, () => this.kit.host.cmd.craft(w)) } }
  private deal(r: Res, k: 1 | -1, n: HTMLElement) { if (this.kit.host.cmd.trade(r, LOT * k)) { replay(n, 'nhan'); this.kit.tap('bam') } else { replay(n, 'lac'); this.kit.tap('loi') } }

  /** what E does while the board is open: mend first, then raise. False when there is nothing to do */
  main(): boolean {
    if (this.el.hidden) return false
    if (!this.fix.n.hidden) { this.fix.n.click(); return true }
    if (!this.up.n.hidden && !this.up.n.classList.contains('khoa')) { this.up.n.click(); return true }
    return false
  }

  /** true while a board is shown */
  update(s: State, dt: number): boolean {
    this.s = s
    const { host } = this.kit, id = host.opened(), b = id < 0 ? null : host.w.town.get(id)
    if (this.el.hidden === !!b) { this.el.hidden = !b; this.sig = ''; this.sure = 0 }
    this.b = b
    this.men.update(s, b, dt)
    if (!b) return false
    if (this.sure > 0 && (this.sure -= dt) <= 0) this.ask('Dỡ bỏ')
    const sig = `${b.id}|${b.level}|${b.ruined}|${heart(s)}|${s.self.tool}|${s.self.owned.length}`
    if ((this.tick -= dt) <= 0 || sig !== this.sig) {
      this.tick = 0.3
      if (sig !== this.sig) { this.sig = sig; this.fill(s, b) }
      this.bills(b)
    }
    this.bar.v(clamp(b.hp / b.maxHp)); this.bar.num(b.ruined ? '' : `${Math.ceil(b.hp)}`)
    for (const c of [this.up, this.fix]) if (!c.n.hidden) { c.price.set(c.cost, s.stock); c.poor(short(s.stock, c.cost)) }
    for (const m of this.makes) if (!m.c.n.hidden) { m.c.price.set(m.c.cost, s.stock); m.c.poor(short(s.stock, m.c.cost)) }
    if (!this.stall.hidden) for (const g of this.goods) {
      const p = PRICE[g.r]!, cost = Math.ceil(LOT * p)
      g.have(Math.floor(s.stock[g.r])); g.poorBuy(s.stock.tien < cost || s.stock[g.r] >= s.room); g.poorSell(s.stock[g.r] < LOT)
    }
    return true
  }

  /** prices that move with health and learning */
  private bills(b: Work) {
    const { w } = this.kit.host, hurt = b.ruined || b.hp < b.maxHp * 0.985
    if (this.fix.n.hidden === hurt) this.fix.n.hidden = !hurt
    if (hurt) this.fix.cost = repairPrice(w, b)
    if (!this.up.n.hidden) this.up.cost = w.town.price(b.kind, (b.level + 1) as Level)
    if (!this.down.n.hidden) { this.down.cost = sellPrice(w, b); this.down.price.set(this.down.cost, null, true) }
  }

  private fill(s: State, b: Work) {
    const i = WORK[b.kind], most = i.cost.length, h = heart(s)
    this.name(b.kind === 'don' ? fortName(s, b) : b.ruined ? `${LEVEL_NAME(b)} đã sập` : LEVEL_NAME(b))
    for (let k = 0; k < 5; k++) { const p = this.pips.children[k] as HTMLElement; p.hidden = k >= most; p.className = k < b.level ? 'co' : '' }
    this.pips.hidden = b.ruined
    this.bar.n.hidden = b.ruined
    this.note(this.usual = b.kind === 'kho' ? `Chứa được ${s.room}` : b.kind === 'khach' ? `Đủ chỗ cho ${s.seats} người` : b.kind === 'don' ? 'Mỗi sáng ' + goodsText(fortGives(this.kit.host.w, b)) : '')
    const more = !b.ruined && b.level < most, need = LEVEL_NEEDS[(b.level + 1) as Level], shut = more && b.kind !== 'loi' && h < need
    this.up.n.hidden = !more
    if (more) {
      photo(this.upPic, b.kind, i.name)
      this.upName(shut ? `Bậc ${b.level + 1}` : `Lên bậc ${b.level + 1}`); this.shut(shut)
      this.upText(shut ? `Cần lửa thiêng bậc ${need}` : i.up[b.level - 1] ?? '')
    }
    this.fix.n.hidden = !(b.ruined || b.hp < b.maxHp * 0.985)
    this.down.n.hidden = b.kind === 'loi'
    this.up.n.classList.toggle('co-sua', !this.fix.n.hidden)

    // ---- what is made here
    const list: ('dungCu' | Weapon)[] = [], me = s.self
    if (!b.ruined) {
      if (b.kind === 'loi') { if (me.tool === 0) list.push('dungCu'); if (!me.owned.includes('no')) list.push('no') }
      if (b.kind === 'xuong' && me.tool < 3 && me.tool > 0) list.push('dungCu')
      if (b.kind === 'loRen') for (const w of ['lienChau', 'hoaHo', 'sung'] as Weapon[]) if (!me.owned.includes(w)) list.push(w)
    }
    this.makes.forEach((m, k) => {
      const what = list[k] ?? null
      m.what = what; m.c.n.hidden = !what
      if (!what) return
      let from = 0, cost: Cost, art: string, name: string, say: string
      if (what === 'dungCu') { const t = (me.tool + 1) as 1 | 2 | 3; from = t - 1; cost = TOOL_COST[t]; art = icon(TOOL_ICON[t]); name = TOOL_NAME[t as Tier]; say = TOOL_SAYS[t] }
      else { const w = WEAPON[what]; from = w.forge; cost = w.cost; art = icon(WEAPON_ICON[what]); name = w.name; say = w.blurb }
      const far = b.kind !== 'loi' && b.level < from
      m.pic.innerHTML = art; m.name(name); m.line(far ? `Cần ${i.name.toLowerCase()} bậc ${from}` : say)
      m.c.n.classList.toggle('khoa', far); m.c.cost = cost
      if (far) m.what = null
    })

    this.stall.hidden = b.ruined || b.kind !== 'cho'
    if (!this.stall.hidden) for (const g of this.goods) { const p = PRICE[g.r]!; g.cost(String(Math.ceil(LOT * p))); g.gain('+' + Math.floor(LOT * p * (b.level > 1 ? 1 / 2 : 1 / 3) + 1e-6)) }
    this.worth.hidden = b.ruined || b.kind !== 'thieu'
    if (!this.worth.hidden) PAID.forEach((k, j) => this.paid[j]((FOE[k].coin * PYRE[b.level - 1]).toFixed(1).replace('.0', '').replace('.', ',')))
  }
}
