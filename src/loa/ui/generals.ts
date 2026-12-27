/**
 * The twenty generals: their faces in a row of prints, and beside them the one that was chosen: who it is, what is asked,
 * what is ordered, what is learnt. Those nobody has met yet stand there as shadows, with a drum for a compass that points to
 * where they wait. On a telephone the faces are one page and the chosen one the next.
 */
import { TAU } from '../../core/math.ts'
import { el, flag, text } from '../../ui/dom.ts'
import { icon } from '../../ui/icons.ts'
import { dial, print, seal, sheet, type Ground } from '../../ui/paint.ts'
import { FOE, FOLLOW, NEXT_XP_MATE, RES_NAME, WORK } from '../core/data.ts'
import { HOMES } from '../core/viet.ts'
import { HERO, tellSkill } from '../core/heroes.ts'
import { HEROES, type Biome, type Ev, type HeroId, type Mate, type UiPart, type Wish } from '../core/types.ts'
import { TROOP } from '../core/troops.ts'
import { GROW } from '../sim/band.ts'
import { pic, type LKit } from './kit.ts'
import { Card, Tree, about, closer, meter, sign, skillSign, strikeMedals } from './tree.ts'

const WIND = ['bắc', 'đông bắc', 'đông', 'đông nam', 'nam', 'tây nam', 'tây', 'tây bắc']
const LAND: Record<Biome, string> = { nuoc: 'bên bờ nước', bai: 'ngoài bãi cát', dong: 'giữa đồng cỏ', tre: 'trong rặng tre', rung: 'trong rừng sâu', doi: 'trên đồi đá', dam: 'ngoài đầm lầy' }
/** the paper behind each face: warm and cool by turns, never two alike side by side */
const PAPER: Ground[] = ['hoe', 'hong', 'nuoc', 'ma', 'hong', 'ma', 'hoe']
/** and behind those who are only shadows yet */
const SHADE = sheet({ line: 2.2, dayFill: '#c4ae86', nightFill: '#4a2c1c' })
const num = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',')
/** what is asked, in a few words */
export function wishText(q: Wish): string {
  switch (q.t) {
    case 'gop': return `Mang tới ${q.n} ${RES_NAME[q.res].toLowerCase()}`
    case 'diet': return `Hạ ${q.n} ${q.foe ? FOE[q.foe].name.toLowerCase() : 'tên giặc'}`
    case 'xay': return `Dựng ${q.n} ${q.kind === 'luy' ? 'đoạn lũy' : WORK[q.kind].name.toLowerCase()}${q.level > 1 ? ` bậc ${q.level}` : ''}`
    case 'giu': return `Giữ thành qua ${q.n} trận`
    case 'gomXac': return `Gom ${q.n} xác giặc`
    case 'cap': return `Lên cấp ${q.n}`
  }
}

interface Face { id: HeroId; n: HTMLButtonElement; pic: HTMLElement; name: (v: string) => void; mark: HTMLElement; key: string; known: boolean | null }
type Way = 'theo' | 'giu' | 'lam'
const ORDERS: [Way, string, string][] = [['theo', 'co', 'Theo ta'], ['giu', 'khien', 'Giữ chỗ này'], ['lam', 'bua', 'Lo việc làng']]
const FLAG: Record<Way, string> = { theo: 'co', giu: 'khien', lam: 'bua' }

export class Generals implements UiPart {
  readonly el: HTMLElement
  private kit: LKit
  private box: HTMLElement
  private grid: HTMLElement
  private faces: Face[] = []
  private tree: Tree
  private card: Card
  private who: HeroId = 'caoLo'
  private open = false
  private over = ''
  private seen = ''
  /** the large picture shows somebody we know */
  private lit = true
  private t = 0
  private put: Record<'met' | 'name' | 'title' | 'story' | 'state' | 'quote' | 'wish' | 'part' | 'hint' | 'level' | 'xp' | 'hp' | 'points' | 'coins' | 'skill' | 'skillText' | 'craft', (v: string) => void>
  private n: Record<'photo' | 'needle' | 'facts' | 'skillPic' | 'skillFacts' | 'orders' | 'train', HTMLElement>
  private wish: ReturnType<typeof meter>; private xp: ReturnType<typeof meter>; private hp: ReturnType<typeof meter>
  private orders: HTMLButtonElement[] = []
  private coins: { b: HTMLButtonElement; n: number; poor: (v: boolean) => void }[] = []
  private rich: (v: boolean) => void
  private men: { pic: HTMLElement; name: (v: string) => void; text: (v: string) => void }
  private tabs: HTMLButtonElement[] = []

  constructor(kit: LKit, close: () => void) {
    this.kit = kit
    const { skins } = kit
    this.el = el('section', 'mh-phong mh-tuong')
    const box = (this.box = el('div', 'mh-to', this.el))
    skins.add(box, sheet({ line: 3, inner: 4 }))

    // ---- the faces
    const list = el('div', 'mh-hoi', box), top = el('header', '', list)
    el('h2', 'fd', top, 'Danh tướng')
    const met = text(el('span', 'mh-dem fd', top))
    this.grid = el('div', 'mh-luoi', list)
    HEROES.forEach((id, i) => {
      const n = el('button', 'mh-mat', this.grid)
      n.type = 'button'
      skins.add(n, print(PAPER[i % PAPER.length], 0.8))
      const p = el('span', 'mh-hinh', n)
      this.faces.push({ id, n, pic: p, name: text(el('b', '', n)), mark: el('span', 'mh-dau', n), key: '', known: null })
      n.addEventListener('click', () => this.choose(id, true))
    })

    // ---- the chosen one
    const man = el('div', 'mh-nguoi', box), head = el('div', 'mh-nguoi-dau', man)
    const back = el('button', 'mh-lui', head, icon('mui')); back.type = 'button'; back.setAttribute('aria-label', 'Về danh sách')
    back.addEventListener('click', () => { back.blur(); this.back() })
    const photo = el('span', 'mh-chan-dung', head), title = el('div', 'mh-ten', head)
    skins.add(photo, print('hoe', 0.985))
    const shot = el('span', 'mh-hinh', photo)
    const name = text(el('h3', 'fd', title)), line = text(el('p', 'mh-tuoc', title)), state = text(el('p', 'mh-the-nao', title))
    const tabs = el('nav', 'mh-the-nho', man)
    ;['Chuyện', 'Kỹ năng'].forEach((v, i) => {
      const b = el('button', 'fd', tabs, `<span>${v}</span>`)
      b.type = 'button'; b.addEventListener('click', () => { kit.tap('chon'); this.leaf(i) }); this.tabs.push(b)
    })
    const page = el('div', 'mh-than', man)
    const story = text(el('p', 'mh-chuyen', page))

    // where he waits
    const way = el('div', 'mh-duong', page), drum = el('div', 'mh-la-ban', way)
    skins.add(drum, dial(0.2))
    for (const [c, k] of [['B', 0], ['Đ', 1], ['N', 2], ['T', 3]] as const) { const q = el('b', 'fd', drum, c); q.style.transform = `rotate(${k * 90}deg) translateY(calc(var(--r) * -.885)) rotate(${k * -90}deg)` }
    const needle = el('span', 'mh-kim', drum, '<svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="M0-36 11-6H4.5V26H-4.5V-6H-11Z"/></svg>')
    const hint = text(el('p', '', way))

    // what he asks
    const ask = el('div', 'mh-nguyen', page)
    const quote = text(el('p', 'mh-loi', ask)), row = el('div', 'mh-hang', ask), wish = text(el('b', '', row)), part = text(el('span', 'mh-phan fd', row))
    this.wish = meter(ask, 'to')

    // what he is worth
    const worth = el('div', 'mh-suc', page)
    const l1 = el('div', 'mh-hang', worth), level = text(el('b', 'fd', l1)), xpT = text(el('span', '', l1)); this.xp = meter(worth, 'to')
    const l2 = el('div', 'mh-hang', worth); el('b', 'fd', l2, 'Máu'); const hpT = text(el('span', '', l2)); this.hp = meter(worth, 'to mau')
    const facts = el('div', 'mh-so', page)
    // his orders
    const orders = el('div', 'mh-lenh', page)
    for (const [way, s, v] of ORDERS) {
      const b = el('button', '', orders, `${sign(s)}<span>${v}</span>`)
      b.type = 'button'; b.addEventListener('click', () => this.order(way)); this.orders.push(b)
    }
    const craft = text(el('p', 'mh-viec', page))
    // the soldiers who are his
    const men = el('div', 'mh-quan', page), menPic = el('span', 'mh-hinh', men), menSay = el('div', '', men), menName = text(el('b', 'fd', menSay)), menText = text(el('p', '', menSay))
    this.men = { pic: menPic, name: menName, text: menText }
    // coins into experience
    const train = el('div', 'mh-luyen', page)
    el('b', 'fd', train, 'Luyện')
    for (const v of [10, 50, 0]) {
      const b = el('button', '', train, `${COIN}<span>${v || 'Hết'}</span>`)
      b.type = 'button'; b.addEventListener('click', () => this.train(v)); this.coins.push({ b, n: v, poor: flag(b, 'mo-nhat') })
    }
    const coins = text(el('span', 'mh-con', train))
    // his one great move
    const act = el('div', 'mh-chieu', page), skillPic = el('span', 'mh-huy hoc chieu', act), about1 = el('div', '', act)
    const skill = text(el('b', 'fd', about1)), skillText = text(el('p', '', about1)), skillFacts = el('ul', 'mh-so-chieu', about1)

    // ---- what he can learn
    const art = el('div', 'mh-nghe', box)
    const pt = el('div', 'mh-diem', art); skins.add(pt, seal({ inset: 3, line: 1.4 }))
    const points = text(el('b', 'fd', pt)); el('span', '', pt, 'điểm'); this.rich = flag(pt, 'con')
    this.tree = new Tree(kit, { base: 'trong', pick: id => this.pick(id), ask: () => this.learn(), over: id => { this.over = id; this.refresh(true) } })
    this.tree.el.tabIndex = 0
    art.append(this.tree.el)
    this.card = new Card(kit, art, () => this.learn(), id => this.pick(id))
    closer(box, close)

    this.put = { met, name, title: line, story, state, quote, wish, part, hint, level, xp: xpT, hp: hpT, points, coins, skill, skillText, craft }
    this.n = { photo: shot, needle, facts, skillPic, skillFacts, orders, train }
    this.leaf(0)
  }

  private mate(id = this.who) { return this.kit.host.s.mates.find(m => m.id === id)! }
  private leaf(i: number) { this.box.classList.toggle('xem-nghe', i === 1); this.tabs.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j))) }

  /** `id`: whom to show first */
  screen(s: string, id?: HeroId | null) {
    this.open = s === 'tuong'
    if (!this.open) return
    strikeMedals(this.kit.root)
    this.sort()
    const m = this.kit.host.s.mates, best = id ?? (this.mate().state !== 'xa' ? this.who : m.find(q => q.state === 'theo' && q.points)?.id ?? m.find(q => q.state !== 'xa')?.id ?? this.faces[0].id)
    this.seen = ''
    this.box.classList.toggle('xem', !!id)
    this.choose(best, false)
  }
  /** Friends first, then those who wait for something, then the shadows from near to far. Only when the page is opened, so nobody jumps about. */
  private sort() {
    const { s } = this.kit.host, rank = (m: Mate) => (m.state === 'theo' || m.state === 'nga' ? 0 : m.state === 'gap' ? 100 : 200 + this.way(m.id).far)
    this.faces.sort((a, b) => rank(s.mates.find(m => m.id === a.id)!) - rank(s.mates.find(m => m.id === b.id)!))
    this.grid.append(...this.faces.map(f => f.n))
  }
  /** where he waits, seen from the fire */
  private way(id: HeroId) {
    const { w } = this.kit.host, c = w.land.camps.find(q => q.hero === id), x = c?.x ?? 0, z = c?.z ?? -60, a = Math.atan2(x, -z)
    return { a, far: Math.hypot(x, z), wind: WIND[((Math.round(a / (TAU / 8)) % 8) + 8) % 8], land: LAND[w.land.biomeAt(x, z)] }
  }

  private choose(id: HeroId, loud: boolean) {
    const same = id === this.who
    this.who = id
    if (loud) { this.kit.tap('chon'); this.box.classList.add('xem') }
    for (const f of this.faces) { f.n.classList.toggle('chon', f.id === id); f.n.tabIndex = f.id === id ? 0 : -1 }
    if (!loud) this.faces.find(f => f.id === id)!.n.scrollIntoView({ block: 'nearest' })
    const m = this.mate(), ours = m.state === 'theo' || m.state === 'nga'
    this.over = ''
    if (ours) {
      const list = HERO[id].tree, was = same ? this.tree.chosen : ''
      this.tree.show(list)
      this.tree.state(m.learnt, m.points, true)
      this.tree.choose(was || (list.find(t => this.tree.got(t.id) === 'mo') ?? list.find(t => !m.learnt.includes(t.id)) ?? list[0]).id)
    }
    if (!same) { this.leaf(0); this.box.querySelector('.mh-than')!.scrollTop = 0 }
    this.refresh(true)
  }
  private pick(id: string) { if (id && id !== this.tree.chosen) { this.over = ''; this.kit.tap('chon'); this.tree.choose(id); this.refresh(true) } }
  private learn() {
    const id = this.tree.chosen
    if (this.tree.got(id) !== 'mo' || !this.kit.host.cmd.learn(this.who, id)) { this.kit.tap('loi'); this.card.el.classList.remove('mh-lac'); void this.card.el.offsetWidth; this.card.el.classList.add('mh-lac'); return }
    this.kit.tap('mo')
    this.refresh(true)
  }
  private order(o: Way) {
    const { host } = this.kit, me = host.s.self
    // "here" is where the chieftain stands
    this.kit.tap(host.cmd.order(this.who, o, o === 'giu' ? me.x : undefined, o === 'giu' ? me.z : undefined) ? 'bam' : 'loi')
    this.refresh(true)
  }
  private train(n: number) {
    const { host } = this.kit, c = n || Math.floor(host.s.stock.tien)
    this.kit.tap(c > 0 && host.s.stock.tien >= c && host.cmd.train(this.who, c) ? 'bam' : 'loi')
    this.refresh(true)
  }

  /** From the person back to the faces, on small pages. False when there is no such step. */
  back(): boolean {
    if (this.kit.form !== 'doc' || !this.box.classList.contains('xem')) return false
    this.kit.tap('dong'); this.box.classList.remove('xem')
    return true
  }
  key(e: KeyboardEvent): boolean {
    const d = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[e.code], at = document.activeElement
    if (d) {
      e.preventDefault()
      if (at === this.tree.el) { this.pick(this.tree.toward(...d)); return true }
      const cols = getComputedStyle(this.grid).gridTemplateColumns.split(' ').length, i = this.faces.findIndex(f => f.id === this.who), j = i + d[0] + d[1] * cols
      if (j >= 0 && j < this.faces.length) { this.choose(this.faces[j].id, false); this.kit.tap('chon'); this.faces[j].n.focus({ preventScroll: false }) }
      return true
    }
    if (e.repeat) return true
    if ((e.code === 'Enter' || e.code === 'NumpadEnter')) {
      if (this.kit.form === 'doc' && !this.box.classList.contains('xem')) this.box.classList.add('xem')
      else if (this.box.dataset.nguoi === 'theo') { this.tree.el.focus(); if (at === this.tree.el) this.learn() }
      return true
    }
    return false
  }

  // ---- writing

  private dress(f: Face, m: Mate) {
    const key = `${m.state} ${m.order} ${m.points > 0} ${Math.floor(m.level)}`
    if (key === f.key) return
    f.key = key
    const known = m.state !== 'xa', i = HEROES.indexOf(f.id)
    if (known !== f.known) {
      if (f.known !== null || !known) this.kit.skins.repaint(f.n, known ? print(PAPER[i % PAPER.length], 0.8) : SHADE)
      f.known = known
      f.n.classList.toggle('la', !known)
      pic(f.pic, f.id); f.pic.dataset.ten = known ? initials(HERO[f.id].name) : ''
      f.name(known ? HERO[f.id].name : '?'); f.n.classList.toggle('dai', HERO[f.id].name.length > 12); f.n.setAttribute('aria-label', known ? HERO[f.id].name : 'Chưa gặp')
    }
    f.n.classList.toggle('nga', m.state === 'nga'); f.n.classList.toggle('cho', m.state === 'gap')
    f.mark.innerHTML = m.state === 'theo' ? sign(FLAG[m.order]) : m.state === 'nga' ? sign('tim') : m.state === 'gap' ? '<i class="fd">!</i>' : ''
    f.n.classList.toggle('co-diem', m.state === 'theo' && m.points > 0)
  }

  private refresh(now = false) {
    const { host, skins } = this.kit, { s, w } = host, m = this.mate(), h = HERO[this.who]
    const key = `${m.state} ${Math.floor(m.done)} ${m.level} ${Math.floor(m.xp)} ${m.points} ${m.learnt.length} ${m.order} ${Math.round(m.hp)} ${Math.floor(s.stock.tien)} ${s.mates.reduce((a, q) => a + (q.state === 'xa' ? 0 : q.state === 'gap' ? 1 : 100), 0)}`
    if (!now && key === this.seen) return
    this.seen = key
    const { put, n } = this, ours = m.state === 'theo' || m.state === 'nga', known = m.state !== 'xa'
    for (const f of this.faces) this.dress(f, s.mates.find(q => q.id === f.id)!)
    const with_ = s.mates.filter(q => q.state === 'theo' || q.state === 'nga').length
    put.met(`${with_}/${HEROES.length}`)
    this.box.dataset.nguoi = ours ? 'theo' : m.state
    if (known !== this.lit) { this.lit = known; skins.repaint(n.photo.parentElement!, known ? print('hoe', 0.985) : SHADE); n.photo.parentElement!.classList.toggle('la', !known) }
    pic(n.photo, this.who); n.photo.dataset.ten = known ? initials(h.name) : ''
    put.name(known ? h.name : 'Chưa gặp'); put.title(known ? h.title.replace(/(\d)–(\d)/g, '$1\u2060–\u2060$2') : ''); put.story(known ? h.story : '')
    put.state(m.state === 'nga' ? 'Đang nằm nghỉ, sáng mai lại dậy' : m.state === 'gap' ? 'Đang đợi một việc' : m.state === 'theo' ? (m.order === 'theo' ? 'Đang đi cùng' : m.order === 'giu' ? 'Đang giữ một chỗ' : 'Đang lo việc làng') : '')
    const q = this.way(this.who), far = Math.max(10, Math.round(q.far / 10) * 10)
    if (!ours) {
      n.needle.style.transform = `rotate(${q.a.toFixed(3)}rad)`
      put.hint(known ? `Đợi ${HOMES[this.who] ? `ở ${HOMES[this.who]!.place}, ` : ''}${q.land} phía ${q.wind}, cách lửa thiêng chừng ${far} bước.` : `Có người ${HOMES[this.who] ? `ở ${HOMES[this.who]!.place}, ` : ''}${q.land} phía ${q.wind}, cách lửa thiêng chừng ${far} bước.`)
    }
    if (m.state === 'gap') {
      const full = with_ >= s.seats && m.done >= h.wish.n
      put.quote(`“${m.done > 0 && m.done < h.wish.n ? h.say.cho : h.say.nho}”`); put.wish(full ? 'Xong việc rồi. Dựng thêm nhà khách là có chỗ ở' : wishText(h.wish))
      put.part(`${Math.min(h.wish.n, Math.floor(m.done))}/${h.wish.n}`); this.wish.set(m.done / h.wish.n)
    }
    if (!ours) return
    const next = NEXT_XP_MATE(m.level), all = GROW(m.level) * w.me.stat('tuong', 1), st = (k: Parameters<typeof w.band.stat>[1], b: number) => w.band.stat(this.who, k, b)
    put.level(`Cấp ${m.level}`); put.xp(`${Math.floor(m.xp)}/${next}`); this.xp.set(m.xp / next)
    put.hp(m.state === 'nga' ? 'Đang nghỉ' : `${Math.max(0, Math.round(m.hp))}/${Math.round(m.maxHp)}`); this.hp.set(m.state === 'nga' ? 0 : m.hp / m.maxHp)
    const cell = (v: string, say: string) => `<div><b class="fd">${v}</b><span>${say}</span></div>`
    const facts = cell(String(Math.round(st('satThuong', h.base.dmg) * all)), 'sát thương') + cell(num(st('tocDo', h.base.rate)), h.way === 'xa' ? 'phát mỗi giây' : 'nhát mỗi giây') + cell(h.way === 'xa' ? num(st('tam', h.base.range)) : 'Gần', 'tầm đánh') + cell(`${Math.round(st('giap', h.base.armor) * 100)}%`, 'giáp')
    if (n.facts.innerHTML !== facts) n.facts.innerHTML = facts
    ORDERS.forEach(([o], i) => this.orders[i].setAttribute('aria-pressed', String(o === m.order)))
    const t = TROOP[this.who], many = w.troops.count(this.who)
    pic(this.men.pic, `q-${this.who}`); this.men.name(many ? `${t.name} ×${many}` : t.name); this.men.text(`${t.gift}. ${t.text}.`)
    const line = s.mates.filter(o => o.state === 'theo' && o.order === 'theo').length
    put.craft(m.order === 'lam' ? h.craft.text : m.order === 'theo' ? `${line}/${FOLLOW} người đang theo.` : 'Đứng yên một chỗ, giặc tới thì đánh.')
    const have = Math.floor(s.stock.tien)
    put.coins(`Còn ${have} tiền`)
    for (const c of this.coins) c.poor(have < (c.n || 1))
    const k = w.band.skill(this.who), pics = skillSign(k), says = tellSkill(k).map(v => `<li>${v}</li>`).join('')
    put.skill(k.name); put.skillText(k.text)
    if (n.skillPic.dataset.s !== k.id) { n.skillPic.dataset.s = k.id; n.skillPic.innerHTML = pics }
    if (n.skillFacts.innerHTML !== says) n.skillFacts.innerHTML = says
    put.points(String(m.points)); this.rich(m.points > 0)
    this.tabs[1].classList.toggle('co-diem', m.points > 0)
    this.tree.state(m.learnt, m.points)
    const id = this.over || this.tree.chosen, a = about(h.tree, id, m.learnt, m.points, this.tree.got(id))
    if (a) this.card.set(a)
  }
  update(dt: number) {
    if (!this.open) return
    // people change slowly: five looks a second are plenty
    if ((this.t -= dt) <= 0) { this.t = 0.2; this.refresh() }
    if (this.box.dataset.nguoi === 'theo') this.tree.update(dt)
  }
  on(e: Ev) { if (this.open && (e.t === 'hoc' || e.t === 'lenCap' || e.t === 'theo' || e.t === 'gap' || e.t === 'ngaTuong')) this.t = 0 }
}

/** the letters that stand in for a face without a photograph */
const initials = (name: string) => name.split(' ').map(q => q[0]).slice(-2).join('')
/** an old coin with its square eye */
export const COIN = '<svg class="ic" viewBox="0 0 48 48" aria-hidden="true" style="--a:var(--t-vang)"><circle class="a" cx="24" cy="24" r="20.4"/><circle class="d" cx="24" cy="24" r="15.4"/><path class="p" d="M17.4 17.4H30.6V30.6H17.4Z"/></svg>'
