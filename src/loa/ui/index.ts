/**
 * The interface of Loa Thành during play: printed paper by day, lacquer by night, the sister of Giữ Nước (src/ui). This
 * file only wires the parts together:
 *   hud.ts     goods, the medallion of the day     skills.ts  the chieftain, his skills, those who follow him
 *   tray.ts    what can be built                   board.ts   one building        talk.ts  one general
 *   news.ts    announcements, the board of dawn    marks.ts   everything written into the world
 *   touch.ts   the thumbs                          screens.ts every screen that is not play
 *
 * Keys. The interface takes these and nobody else gets to see them: Esc and P, 1..9 and 0 and Tab (cards), B (hammer),
 * R while something is in the hand (turn), N (horse and boat), K and T (skill tree, generals), V (weapon), Z X C (followers), G (horn), and E or
 * Enter while a board, a talk or the dawn is open. Walking, E otherwise, Q R F, Space and the mouse belong to the page.
 */
import { PRESET, coming, danger, quiet } from '../core/life.ts'
import '../../ui/base.css'
import './ui.css'
import { WORK } from '../core/data.ts'
import { HERO } from '../core/heroes.ts'
import { isDead, type FoeKind } from '../core/types.ts'
import { BY_SEA } from '../core/viet.ts'
import { LAIR_NAME, TERRITORY } from '../sim/lairs.ts'
import type { Cost, Ev, Hint, Host, Res, Screen, State, UiPart, WorkKind } from '../core/types.ts'
import { clamp } from '../../core/math.ts'
import { layBands } from '../../ui/bands.ts'
import { el, flag, press, replay, text } from '../../ui/dom.ts'
import type { Kit } from '../../ui/kit.ts'
import { banner, coin, seal, sheet } from '../../ui/paint.ts'
import { Skins } from '../../ui/skin.ts'
import { Tips } from '../../ui/tip.ts'
import { wordShop } from '../../ui/words.ts'
import { Board, goodsText } from './board.ts'
import { Hud } from './hud.ts'
import { icon, keycap, type IconName } from './icons.ts'
import type { Form, LKit } from './kit.ts'
import { Marks, Prompt, Site, Words } from './marks.ts'
import { Dawn, News } from './news.ts'
import { makeScreens, type Screens } from './screens.ts'
import { Skills } from './skills.ts'
import { Talk } from './talk.ts'
import { Stick, Trigger } from './touch.ts'
import { Tray, lackText } from './tray.ts'

/** what is said when somebody out there has seen him */
const SEEN: Partial<Record<FoeKind, string>> = { soi: 'Bầy sói đánh hơi thấy ta', heo: 'Lợn rừng nổi giận', ho: 'Cọp! Coi chừng nó vồ', casau: 'Cá sấu dưới bờ', xac: 'Bãi tha ma thức dậy', xacGiap: 'Bãi tha ma thức dậy' }

type Why = Extract<Ev, { t: 'khong' }>['why']
const WHY: Record<Why, string> = { thieu: 'Chưa đủ đồ', cho: 'Chỗ này không đặt được', cung: 'Rìu này chưa đủ cứng', day: 'Đầy rồi, không thêm được nữa', diem: 'Chưa đủ điểm', hoi: 'Chưa hồi sức xong', xa: 'Xa quá, lại gần bếp lửa', khac: 'Lúc này chưa làm được', bo: 'Chưa sát bờ', ngua: 'Chưa có ngựa, mua ở trạm', giac: 'Giặc gần quá' }
const NUMS = /^(?:Digit|Numpad)([0-9])$/

export class LoaUi implements UiPart {
  private kit: LKit
  private play: HTMLElement
  private hud: Hud
  private skills: Skills
  private tray: Tray
  private board: Board
  private talk: Talk
  private news: News
  private dawn: Dawn
  private marks: Marks
  private prompt: Prompt
  private site: Site
  private words: Words
  private stick: Stick
  private trigger: Trigger
  private tips: Tips
  private screens: Screens
  private horn: { n: HTMLButtonElement; art: HTMLElement; say: (v: string) => void; hurry: (v: boolean) => void; what: string }
  private ribbon: { n: HTMLElement; say: (v: string) => void; key: (v: string) => void; cap: HTMLElement }
  private no: { n: HTMLElement; say: (v: string) => void; t: number }
  private now: Screen = 'mo'
  private inGame = false
  private s: State | null = null
  private form = ''
  private opened: WorkKind[] = []
  private levels = 0
  private paintWords: () => void
  private mode: { fight: (v: boolean) => void; plan: (v: boolean) => void; busy: (v: boolean) => void; tray: (v: boolean) => void }
  private meter: HTMLElement
  private meterT = 0

  constructor(root: HTMLElement, host: Host, tap: LKit['tap']) {
    const gn = el('div', 'gn loa', root), skins = new Skins(gn)
    const kit: LKit = (this.kit = { root: gn, host, skins, w: 0, h: 0, u: 1, form: 'rong', touch: false, tap })
    this.paintWords = wordShop(gn)

    const play = (this.play = el('div', 'l-choi', gn))
    play.hidden = true
    this.marks = new Marks(kit); play.append(this.marks.cv)
    this.stick = new Stick(kit); play.append(this.stick.el)
    // it only asks the kit for its size and its dresses
    this.tips = new Tips(kit as unknown as Kit)
    this.words = new Words(kit); this.prompt = new Prompt(kit); this.site = new Site(kit); play.append(this.site.el, this.words.el, this.prompt.el)
    this.hud = new Hud(kit, this.tips); play.append(this.hud.el)
    this.skills = new Skills(kit, this.tips); play.append(this.skills.el)
    this.news = new News(kit); play.append(this.news.el)

    // ---- the foot of the page: a refusal, an advice, then whatever is open
    const low = el('div', 'l-duoi', play)
    const no = el('div', 'l-loi fd', low); no.setAttribute('role', 'status'); no.hidden = true
    this.no = { n: no, say: text(el('span', '', no)), t: 0 }
    skins.add(no, sheet({ line: 2, shape: (x, y, w, h) => banner(x, y, w, h, 6) }))
    const h = el('div', 'l-mach', low); h.hidden = true
    skins.add(h, sheet({ line: 2.4, shape: (x, y, w, q) => banner(x, y, w, q, 8) }))
    const cap = keycap(kit, h, '')
    this.ribbon = { n: h, cap: cap.n, key: cap.set, say: text(el('span', '', h)) }
    const poor = (c: Cost) => { const s = this.s; if (!s) return; this.refuse(lackText(s, c)); this.hud.lacks((Object.keys(c) as Res[]).filter(r => s.stock[r] < c[r]!)) }
    this.talk = new Talk(kit, id => this.screens.general(id)); this.board = new Board(kit, poor); this.tray = new Tray(kit, poor)
    low.append(this.talk.el, this.board.el, this.tray.el)
    // the thumb's corner on touch screens, the middle of the foot elsewhere
    const thumb = this.skills.row
    this.trigger = new Trigger(kit)
    thumb.prepend(this.trigger.el); thumb.append(this.tray.hammer, this.prompt.thumb)
    // up on the horse, into the boat, and down again
    const yen = (this.yen = { n: press('l-o l-yen', null, 'Lên ngựa', () => this.mount()), art: '' }); yen.n.hidden = true
    skins.add(yen.n, coin); keycap(kit, yen.n, 'N'); thumb.append(yen.n)
    this.tips.add(yen.n, () => (kit.touch ? null : this.yen.art === 'thuyen' ? ['Thuyền', 'Lên bờ khi đã sát bờ.'] : ['Ngựa', 'Nhanh gần gấp đôi. Đánh thì tự xuống ngựa.']))
    low.append(thumb); play.append(this.tray.hand)

    // ---- the horn; at dusk the same seal lets the night come
    const n = press('l-an', play, 'Thổi tù và', () => this.blow())
    skins.add(n, seal({ inset: 5, line: 2 }))
    const art = el('span', '', n), hs = text(el('span', 'fd', n))
    keycap(kit, n, 'G'); n.hidden = true
    this.horn = { n, art, say: hs, hurry: flag(n, 'gap'), what: '' }
    this.tips.add(n, () => (this.horn.what === 'tuVa' ? ['Thổi tù và', 'Gọi giặc tới ngay. Gọi càng sớm, xác càng được nhiều tiền.'] : ['Cho đêm xuống', 'Xác còn nằm lại sẽ dậy.']))

    this.dawn = new Dawn(kit); play.append(this.dawn.el, this.tips.el)
    this.screens = makeScreens(kit); gn.append(this.screens.el)
    this.mode = { fight: flag(gn, 'l-dang-danh'), plan: flag(gn, 'l-dang-dat'), busy: flag(gn, 'l-dang-noi'), tray: flag(gn, 'l-dang-xay') }

    // before the page, so that a key taken here is not also used there
    addEventListener('keydown', e => { if (this.key(e)) { e.preventDefault(); e.stopImmediatePropagation() } }, true)
    addEventListener('resize', () => this.fit())
    this.fit()
    this.meter = el('span', 'l-nhip', gn)
    this.meter.hidden = true
  }

  /** Paints what is needed later, while nobody is playing yet. */
  warm() {
    const { kit, play } = this
    kit.skins.warm(); this.paintWords(); layBands(kit.root)
    if (this.now === 'choi') return
    // every panel is laid out once, unseen, so that its paper is cut before it is wanted
    const shut = [...play.querySelectorAll<HTMLElement>('[hidden]')]
    // drawn, only too faint to be seen: what is invisible is laid out but not painted, and the paint is what takes long
    play.style.opacity = '.004'; play.style.pointerEvents = 'none'; play.hidden = false; kit.root.classList.add('l-dang-danh')
    for (const n of shut) n.hidden = false
    this.warming = () => { this.warming = null; for (const n of shut) n.hidden = true; play.hidden = true; play.style.opacity = play.style.pointerEvents = ''; kit.root.classList.remove('l-dang-danh') }
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => this.warming?.())))
  }
  /** puts everything back out of sight; whoever starts a game sooner does it first */
  private warming: (() => void) | null = null

  /** Layout class and design pixel; the only place that looks at the window. */
  private fit() {
    const k = this.kit, w = (k.w = innerWidth), h = (k.h = innerHeight), c = k.root.classList
    const form: Form = h < 500 && w > h ? 'thap' : w < 640 ? 'doc' : 'rong'
    k.form = form
    k.u = form === 'rong' ? clamp(Math.min(w / 1440, h / 810), 0.86, 2.4) : 1
    if (form !== this.form) { if (this.form) c.remove(this.form); c.add((this.form = form)) }
    // a window that is not quite wide enough for all, and one that is a good deal too narrow
    c.toggle('chat', form === 'rong' && w / k.u < 1438); c.toggle('hep', form === 'rong' && w / k.u < 1090)
    k.root.style.setProperty('--u', k.u.toFixed(3) + 'px')
    this.marks.resize()
  }

  /** true when the key was meant for the interface */
  private key(e: KeyboardEvent): boolean {
    if (e.ctrlKey || e.metaKey || e.altKey) return false
    const { host } = this.kit, c = e.code
    if (this.now !== 'choi') {
      if (this.screens.key(e)) return true
      if (e.repeat || !this.inGame) return false
      const back = c === 'Escape' || (this.now === 'dung' && c === 'KeyP') || (this.now === 'cay' && c === 'KeyK') || (this.now === 'tuong' && c === 'KeyT') || (this.now === 'banDo' && c === 'KeyM')
      if (back) { this.kit.tap('dong'); host.show('choi') }
      return back
    }
    if (c === 'Tab') { if (!e.repeat) this.tray.next(); return true }
    if (e.repeat) return false
    const open = !!host.talking() || host.opened() >= 0
    if (c === 'Escape' || c === 'KeyP') {
      // Escape first puts down whatever is in hand
      if (c === 'Escape' && host.plan()) host.choose(null)
      else if (c === 'Escape' && host.talking()) { this.kit.tap('dong'); host.talk(null) }
      else if (c === 'Escape' && host.opened() >= 0) { this.kit.tap('dong'); host.open(-1) }
      else if (c === 'Escape' && this.tray.fold()) this.kit.tap('dong')
      else host.show('dung')
      return true
    }
    const n = NUMS.exec(c)
    if (n) { if (!open) this.tray.key(Number(n[1]) || 10); return true }
    switch (c) {
      case 'KeyE': case 'Enter': case 'NumpadEnter':
        if (!this.dawn.el.hidden) { host.cmd.next(); return true }
        if (host.talking()) { this.talk.answer(); return true }
        if (host.opened() >= 0) { if (!this.board.main()) { this.kit.tap('dong'); host.open(-1) } return true }
        return false
      case 'KeyR': if (!host.plan()) return false; this.kit.tap('bam'); host.turn(); return true
      case 'KeyB': if (this.tray.hammer.hidden && !this.tray.spread) return false; this.kit.tap('mo'); this.tray.toggle(); return true
      case 'KeyK': host.show('cay'); return true
      case 'KeyT': host.show('tuong'); return true
      case 'KeyM': this.kit.tap('mo'); host.show('banDo'); return true
      case 'KeyN': this.mount(); return true
      case 'KeyV': this.skills.swap(); return true
      case 'KeyZ': this.skills.call(0); return true
      case 'KeyX': this.skills.call(1); return true
      case 'KeyC': this.skills.call(2); return true
      case 'KeyG': if (!this.horn.n.hidden) this.blow(); return true
    }
    return false
  }

  /** the horn by morning, the coming of the night at dusk */
  private blow() {
    const s = this.s, { host } = this.kit
    if (!s) return
    if (s.life) {
      // nobody calls them by a slip of the hand: twice, unless they are on the way already
      if (!isFinite(coming(s)) && this.dared <= 0) { this.dared = 3; this.refuse('Bấm lần nữa để gọi giặc tới'); return }
      this.dared = 0
      if (host.cmd.horn()) replay(this.horn.n, 'nhan')
      return
    }
    if (s.phase === 'chieu') { if (!host.cmd.next() && s.phase === 'chieu') this.refuse(`Còn ${s.bodies.length} xác. Bấm lần nữa nếu để mặc.`) }
    else if (host.cmd.horn()) replay(this.horn.n, 'nhan')
  }

  private dared = 0
  private yen!: { n: HTMLButtonElement; art: string }
  private mount() { if (this.kit.host.cmd.mount()) replay(this.yen.n, 'nhan'); else replay(this.yen.n, 'lac') }
  /** what carries him, or could */
  private saddle(s: State, away: boolean, fight: boolean) {
    const m = s.self.mount, show = !away && s.self.down <= 0 && (!!m || (!!s.marks.tuanMa && !(fight && this.kit.host.w.army.nearest(s.self.x, s.self.z, 14) >= 0))), q = this.yen, art = m === 'thuyen' ? 'thuyen' : 'ngua'
    if (q.n.hidden === show) q.n.hidden = !show
    if (!show) return
    q.n.classList.toggle('dang', !!m)
    if (q.art !== art) { q.art = art; q.n.querySelector('.ic')?.remove(); q.n.insertAdjacentHTML('beforeend', icon(art)) }
  }

  // ---- what the page calls

  screen(s: Screen) {
    this.warming?.()
    this.now = s
    if (s === 'choi') { if (!this.inGame) this.fresh(); this.inGame = true } else if (s === 'mo' || s === 'thang' || s === 'thua') this.inGame = false
    this.play.hidden = !this.inGame
    this.kit.root.classList.toggle('l-nghi', this.inGame && s !== 'choi')
    if (!this.inGame) { this.news.hush(); this.words.hush(); this.marks.clear() }
    this.stick.drop(); this.trigger.drop(); this.tips.hide()
    this.hud.sound()
    this.screens.screen(s)
  }
  /** a game was entered: nothing of the last one is left on the page */
  private fresh() {
    this.no.t = 0; this.no.n.hidden = true; this.opened.length = 0; this.levels = 0
    this.news.hush(); this.words.hush(); this.marks.fresh(); this.hud.fresh(); this.skills.fresh(); this.tray.fresh()
    const s = (this.s = this.kit.host.s)
    if (s.phase === 'sang') this.greet(s.day)
  }
  private greet(day: number) { const s = this.kit.host.s; if (s.life) { if (s.time < 5) this.news.chapter(PRESET[s.life.preset].name, 'Tay trắng'); return } this.news.chapter(`Ngày ${day}`, day === 1 ? 'Tay trắng' : 'Dựng thành') }

  update(dt: number) {
    const { kit } = this, { host } = kit
    kit.skins.night(host.night())
    if (kit.touch !== host.touch) { kit.touch = host.touch; kit.root.classList.toggle('tay', kit.touch); if (!kit.touch) { this.stick.drop(); this.trigger.drop() } }
    if (this.meter.hidden === host.settings.fps) this.meter.hidden = !host.settings.fps
    if (host.settings.fps && (this.meterT -= dt) <= 0) { this.meterT = 0.4; this.meter.textContent = `${Math.round(host.fps)} FPS` }
    this.screens.update(dt)
    if (this.now !== 'choi') return
    const s = host.s
    if (s !== this.s) this.fresh()

    const fight = danger(s) || s.lairs.some(L => L.mad > 0), plan = !!host.plan(), dawn = s.phase === 'rangDong' && !s.life
    if (this.dared > 0) this.dared -= dt
    this.hud.update(s, dt)
    this.skills.update(s)
    const talk = this.talk.update(s), busy = this.board.update(s, dt) || talk
    this.tray.update(s, dt, busy || dawn)
    this.mode.fight(fight); this.mode.plan(plan); this.mode.busy(busy || dawn); this.mode.tray(this.tray.spread && !plan)
    this.trigger.update(s); this.saddle(s, plan || busy || dawn, fight)
    this.prompt.update(plan || busy || dawn, this.site.update(s, plan || busy || dawn))
    this.words.update(s, dt)
    this.dawn.update(s)
    this.seal(s, busy || dawn || plan)
    this.tips.update(dt)

    if (this.opened.length) { this.news.opened(this.opened); this.opened = [] }
    if (this.levels) { this.news.ribbon('cap', 'nang', `Lên cấp ${this.levels}. Có điểm để học`, 2.2, 12, 0.5); this.levels = 0 }
    this.news.update(dt, busy || dawn)
    if (this.no.t > 0 && (this.no.t -= dt) <= 0) this.no.n.hidden = true
    this.marks.update(s, dt)
  }

  private seal(s: State, away: boolean) {
    const q = this.horn, what = away ? '' : s.life ? (quiet(s) && s.marks.firstDay && s.works.some(b => b.kind === 'loi' && !b.ruined) && s.life.raid && s.life.raid.at - s.time > 50 ? 'tuVa' : '') : s.phase === 'sang' && (s.marks.firstDay || (s.self.tool > 0 && s.open.length > 1)) ? 'tuVa' : s.phase === 'chieu' ? 'trang' : ''
    if (q.n.hidden !== !what) q.n.hidden = !what
    if (!what) return
    if (q.what !== what) { q.what = what; q.art.innerHTML = icon(what as IconName); q.say(what === 'tuVa' ? 'Thổi\ntù và' : 'Vào\nđêm'); q.n.setAttribute('aria-label', what === 'tuVa' ? 'Thổi tù và' : 'Vào đêm') }
    q.hurry(coming(s) < 10)
  }

  on(e: Ev) {
    const s = this.kit.host.s, { news } = this
    this.hud.on(e); this.skills.on(e); this.tray.on(e); this.marks.on(e); this.talk.on(e); this.words.on(e)
    this.screens.on(e)
    switch (e.t) {
      case 'tin': {
        const where = e.gates.map(id => this.gate(id)).join(' và '), min = Math.max(1, Math.round(e.left / 60))
        if (e.what === 'tin') news.ribbon('tin', 'ngua', `Người đưa tin: phía ${where} có khói lạ`, 4, 20, 2)
        else if (e.what === 'up') { news.chapter('Báo động', 'Giặc đánh úp'); news.ribbon('up', 'giac', `Chừng ${e.n} tên từ ${where}`, 3, 10, 2) }
        else { news.chapter('Người đưa tin', 'Giặc tuyên chiến'); news.ribbon('tuyen', 'ngua', `${e.title}, ${e.sure ? '' : 'chừng '}${e.n} tên từ ${where}, ${min} phút nữa tới`, 5, 25, 2) }
        break
      }
      case 'tran':
        if (e.what === 'den') { news.chapter(e.title, 'Giặc tới'); if (Math.hypot(s.self.x, s.self.z) > 170) news.ribbon('veNgay', 'giac', this.kit.touch ? 'Giặc đánh Cổ Loa. Mở bản đồ để phi ngựa về' : 'Giặc đánh Cổ Loa. Bấm M để phi ngựa về', 5, 12, 4) }
        else if (e.what === 'mat') { news.chapter('Thất trận', 'Lửa tắt rồi'); news.ribbon('mat', 'lua_', 'Giặc cướp một phần kho rồi đi. Nhóm lại lửa là dựng tiếp', 5, 20, 2) }
        else { news.chapter(e.title, e.what === 'thang' ? 'Giặc tan rồi' : 'Giặc rút rồi'); if (e.killed) news.ribbon('thang', 'co', `Hạ ${e.killed} tên`, 3, 12, 2) }
        break
      case 'thue': if (e.n > 0) news.ribbon('thue', 'tien', `Thuế và chợ góp ${e.n} tiền`, 2.6, 12, 30); break
      case 'pha':
        if (s.life) { if (e.phase === 'dem' && s.life.dead > 0) news.chapter('Đêm xuống', 'Xác dậy'); break }
        if (e.phase === 'sang') this.greet(e.day)
        else if (e.phase === 'giac') { news.chapter(`Ngày ${e.day}`, 'Giặc tới'); if (Math.hypot(s.self.x, s.self.z) > 170) news.ribbon('veNgay', 'giac', this.kit.touch ? 'Giặc đánh Cổ Loa. Mở bản đồ để phi ngựa về' : 'Giặc đánh Cổ Loa. Bấm M để phi ngựa về', 5, 20, 5) }
        else if (e.phase === 'chieu') news.chapter(`Chiều ngày ${e.day}`, s.bodies.length ? 'Gom xác' : 'Yên rồi')
        else if (e.phase === 'dem') news.chapter(`Đêm ${e.day}`, s.report.quiet ? 'Đêm yên' : 'Xác dậy')
        else news.clear()
        break
      case 'thuyen': news.ribbon('ben' + e.gate, 'song', `Thuyền giặc cập ${this.gate(e.gate)}`, 2, 4, 12); break
      case 'dot': news.ribbon('dot' + e.gate, 'giac', `${e.n} tên từ ${this.gate(e.gate)}`, 1.8, 3, 7); break
      case 'bossDen': news.boss(e.kind); break
      case 'chet': if (e.kind === 'toaDo' || e.kind === 'oMaNhi' || e.kind === 'thoatHoan') news.ribbon('ha', 'co', `Hạ được ${NAME[e.kind]}`, 2.8, 6); else if (e.kind === 'xacKhong') news.ribbon('haKhong', 'co', 'Xác Khổng Lồ đã ngã', 2, 4); break
      case 'xacDay': if (e.big) news.ribbon('khongLo', 'xacDay', 'Cả đống xác dậy thành một', 2, 4, 12); break
      case 'toiNoi': news.ribbon('noi' + e.name, 'co', BY_SEA.has(e.name) ? `Đã tới ${e.name}` : `Đã tới ${e.name}, có ngựa trạm`, 2.8, 6, 40); break
      case 'phi': this.veil(e.sea ? (e.to ? `Giong thuyền tới ${e.to}` : 'Giong thuyền về Cổ Loa') : e.to ? `Phi ngựa tới ${e.to}` : 'Phi ngựa về Cổ Loa'); break
      case 'sam': news.ribbon('sam' + e.what, e.what, e.what === 'ngua' ? 'Có ngựa rồi' : 'Có thuyền rồi', 2.4, 8); break
      case 'donGop': news.ribbon('donGop', 'don', `${e.n > 1 ? e.n + ' đồn' : 'Đồn'} góp ${goodsText(e.goods)}`, 3.4, 20, 60); break
      case 'thay': { const say = SEEN[e.kind] ?? 'Trại giặc thấy ta rồi'; news.ribbon('thay' + say, isDead(e.kind) ? 'xacDay' : 'giac', say, 1.6, 2, 14); break }
      case 'haO': news.ribbon('haO', 'co', `Dẹp xong ${LAIR_NAME[e.kind].toLowerCase()}`, 2.4, 5, 1); break
      case 'xay': if (e.kind === 'loi' && e.level > 1 && TERRITORY[e.level] > TERRITORY[e.level - 1]) news.ribbon('diaBan', 'co', 'Địa bàn mở rộng thêm', 2.4, 14, 5); else if (e.kind === 'don') news.ribbon('don', 'don', e.level > 1 ? 'Đất quanh đồn rộng thêm' : 'Dựng xong đồn, đất này là của mình', 2.8, 8); break
      case 'theo': news.joined(e.hero); break
      case 'ngaTuong': news.ribbon('nga' + e.hero, 'tim', `${HERO[e.hero].name} được cáng về`, 2.2, 5); break
      case 'moKhoa': if (e.kind === 'don') news.ribbon('moDon', 'don', 'Dựng đồn được rồi, ra ngoài Cổ Loa', 3, 30, 10); else this.opened.push(e.kind); break
      case 'dungCu': news.tool(e.tier); break
      case 'vuKhi': news.weapon(e.weapon); break
      case 'lenCap': if (e.who === 'self') this.levels = e.level; else news.ribbon('cap' + e.who, 'nang', `${HERO[e.who].name} lên cấp ${e.level}`, 1.8, 8); break
      case 'danhNha': if (e.kind === 'loi') news.ribbon('lua', 'lua_', 'Giặc đánh vào lửa thiêng', 1.8, 1.5, 10); else if (e.kind === 'cong') news.ribbon('cong', 'bua', 'Cổng đang bị phá', 1.6, 1.5, 14); break
      case 'sapNha': if (!WORK[e.kind].flat && e.kind !== 'loi') news.ribbon('sap' + e.kind, 'bua', e.kind === 'luy' ? 'Lũy vỡ một chỗ' : `Sập ${WORK[e.kind].name.toLowerCase()}`, 1.6, 1.4, 8); break
      case 'nga': news.ribbon('minh', 'tim', 'Ngã rồi, gượng dậy đã', 2, 2); break
      case 'khong': this.refuse(WHY[e.why]); this.kit.tap('loi'); break
    }
  }
  private gate(id: number) { return this.kit.host.w.land.gates.find(g => g.id === id)?.name ?? 'xa' }

  /** something about the world itself that is no event of it */
  ofWorld(say: string) { this.news.ribbon('theGioi', 'banDo', say, 5, 9) }
  private refuse(say: string) {
    this.no.say(say); this.no.t = 1.7
    this.no.n.hidden = false
    replay(this.no.n, 'lac')
  }

  /** he has come to a place that has a name */
  place(name: string) { this.news.ribbon('noi' + name, 'co', name, 2.6, 6, 40) }
  /** the road goes by in the dark; the land is another one when it lifts */
  private veil(say: string) { const n = el('div', 'l-man', this.play); el('b', 'fd', n, say); setTimeout(() => n.remove(), 1500) }
  border(out: boolean) { this.news.ribbon(out ? 'bienRa' : 'bienVe', out ? 'giac' : 'co', out ? 'Ra khỏi địa bàn' : 'Về tới địa bàn', 1.9, 3, 20) }
  /** something about the friend, on the same ribbon as the news */
  tell(v: string) { this.news.ribbon('ban', 'dan', v, 2.8, 8) }
  /** the page about playing together comes up by itself: something went wrong */
  askFriend() { this.screens.friend() }

  hint(h: Hint | null) {
    const r = this.ribbon
    this.marks.at = h?.at ?? null; this.site.goal = h?.goal ?? null
    r.n.hidden = !h?.text
    if (!h?.text) return
    r.say(h.text); r.key(h.key ?? ''); r.cap.hidden = !h.key
    replay(r.n, 'vao')
  }
}
const NAME = { toaDo: 'Toa Đô', oMaNhi: 'Ô Mã Nhi', thoatHoan: 'Thoát Hoan' } as const
