/**
 * The interface: printed paper by day, lacquer by night. This file only wires the parts together:
 *   hud.ts      top of the page    tray.ts    what can be built, by day      skills.ts   hero and spells by night
 *   news.ts     announcements      overlay.ts marks over the world           finale.ts   the last contest
 *   touch.ts    the thumb stick    menus.ts   every screen that is not play
 *   tip.ts      a line about whatever is pointed at
 *   prompt.ts   "E: chop" over what is near       tour.ts    the one light of the guided tour
 * Surfaces are painted in paint.ts and turned from day to night by skin.ts.
 */
import './base.css'
import './ui.css'
import './menu.css'
import { ENEMY, RES_NAME, BUILD } from '../core/data.ts'
import { clamp } from '../core/math.ts'
import type { BuildKind, GameState, SimEvent } from '../core/types.ts'
import { RIVERS } from '../sim/board.ts'
import { el, replay, text } from './dom.ts'
import { layBands } from './bands.ts'
import { FinaleBoard } from './finale.ts'
import type { Hint, Screen, TourPage, UiApi, UiHost } from './host.ts'
import { Hud } from './hud.ts'
import { Pics, keycap, type Form, type Kit } from './kit.ts'
import { Menus } from './menus.ts'
import { News } from './news.ts'
import { Overlay } from './overlay.ts'
import { Poem } from './poem.ts'
import { Prompt } from './prompt.ts'
import { Tour } from './tour.ts'
import { banner, sheet } from './paint.ts'
import { Skills } from './skills.ts'
import { Skins } from './skin.ts'
import { Tips } from './tip.ts'
import { Stick } from './touch.ts'
import { Tray } from './tray.ts'
import { wordShop } from './words.ts'

const WHY = { thieu: 'Chưa đủ đồ', choPhep: 'Chỗ này không nâng được', linh: 'Chưa đủ linh khí', hoi: 'Chưa hồi xong', choKhac: 'Lúc này chưa làm được', oDo: 'Ô đỏ không đặt được, chọn ô xanh' }

export class Ui implements UiApi {
  private kit: Kit
  private play: HTMLElement
  private hud: Hud
  private tray: Tray
  private skills: Skills
  private news: News
  private marks: Overlay
  private finale: FinaleBoard
  private stick: Stick
  private prompt: Prompt
  private tips: Tips
  private guide: Tour
  private menus: Menus
  private verse: Poem
  private low: HTMLElement
  private ribbon: { n: HTMLElement; say: (v: string) => void; key: (v: string) => void; cap: HTMLElement }
  private no: { n: HTMLElement; say: (v: string) => void; t: number }
  private now: Screen = 'mo'
  private s: GameState | null = null
  /** a game was just entered: greet the day at the next frame */
  private fresh = false
  private missing = ''
  private opened: BuildKind[] = []
  private rice = 0
  private form = ''
  private paintWords: () => void

  constructor(root: HTMLElement, host: UiHost) {
    const gn = el('div', 'gn', root), skins = new Skins(gn)
    const kit: Kit = (this.kit = { root: gn, host, skins, pics: new Pics(), w: 0, h: 0, u: 1, form: 'rong', touch: false })
    this.paintWords = wordShop(gn)

    const play = (this.play = el('div', 'choi', gn))
    play.hidden = true
    this.marks = new Overlay(kit); play.append(this.marks.cv)
    this.stick = new Stick(kit); play.append(this.stick.el)
    this.tips = new Tips(kit)
    this.hud = new Hud(kit, this.tips, () => host.pause(true)); play.append(this.hud.el)
    this.news = new News(kit); play.append(this.news.el)

    this.low = el('div', 'duoi', play)
    const no = el('div', 'loi fd', this.low); no.setAttribute('role', 'status'); no.hidden = true
    this.no = { n: no, say: text(el('span', '', no)), t: 0 }
    skins.add(no, sheet({ line: 2, shape: (x, y, w, h) => banner(x, y, w, h, 6) }))
    const h = el('div', 'mach', this.low); h.hidden = true
    skins.add(h, sheet({ line: 2.4, shape: (x, y, w, q) => banner(x, y, w, q, 8) }))
    const cap = keycap(kit, h, '')
    this.ribbon = { n: h, cap: cap.n, key: cap.set, say: text(el('span', '', h)) }
    this.tray = new Tray(kit, miss => { this.missing = `Thiếu ${miss.map(q => `${q.n} ${RES_NAME[q.r].toLowerCase()}`).join(', ')}`; this.hud.short(miss.map(q => q.r)) })
    this.low.append(this.tray.el)
    this.skills = new Skills(kit, this.tips); this.low.append(this.skills.el)
    play.append(this.tray.seal)
    this.prompt = new Prompt(kit); play.append(this.prompt.el, this.prompt.thumb)
    this.finale = new FinaleBoard(kit); play.append(this.finale.el)
    this.guide = new Tour(kit, m => m.startsWith('the:') ? this.tray.find(m.slice(4) as BuildKind) : m === 'trong' ? this.tray.seal : play.querySelector<HTMLElement>(m))
    play.append(this.guide.el, this.tips.el)

    this.menus = new Menus(kit, () => this.hud.sound()); gn.append(this.menus.el)
    this.verse = new Poem(kit, () => host.begin()); gn.append(this.verse.el)

    addEventListener('keydown', e => this.key(e))
    addEventListener('resize', () => this.fit())
    this.fit()
    this.meter = el('span', 'nhip', gn)
    this.meter.hidden = true
  }
  private meter: HTMLElement
  private meterT = 0

  /** Paints what is needed later, while nobody is playing yet. */
  warm() { this.kit.skins.warm(); this.paintWords(); layBands(this.kit.root) }

  /** Layout class and design pixel; the only place that looks at the window. */
  private fit() {
    const k = this.kit, w = (k.w = innerWidth), h = (k.h = innerHeight), c = k.root.classList
    const form: Form = h < 500 && w > h ? 'thap' : w < 640 ? 'doc' : 'rong'
    k.form = form
    k.u = form === 'rong' ? clamp(Math.min(w / 1440, h / 810), 0.86, 2.4) : 1
    if (form !== this.form) { if (this.form) c.remove(this.form); c.add((this.form = form)) }
    c.toggle('hep', form === 'rong' && w / k.u < 1090)
    k.root.style.setProperty('--u', k.u.toFixed(3) + 'px')
    this.marks.resize()
    this.menus.resize()
  }

  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (this.now === 'choi' && this.guide.waits && !e.repeat && ['Enter', 'NumpadEnter', 'Space', 'KeyE'].includes(e.code)) { this.kit.host.tourNext(); return }
    if (this.now === 'tho') { if (!e.repeat && ['Escape', 'Enter', 'NumpadEnter', 'Space'].includes(e.code)) this.kit.host.begin(); return }
    if (this.now !== 'choi') {
      if (this.menus.key(e)) return
      if (this.now === 'dung' && !e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) this.kit.host.pause(false)
      return
    }
    if (e.repeat) return
    if (e.code === 'Escape' || e.code === 'KeyP') {
      const { host } = this.kit
      // Escape first puts down whatever is in hand
      if (e.code === 'Escape' && host.planning()) host.plan(null)
      else if (e.code === 'Escape' && host.opened() >= 0) host.open(-1)
      else host.pause(true)
      return
    }
    const n = /^(?:Digit|Numpad)([0-9])$/.exec(e.code)
    if (n) this.tray.key(Number(n[1]) || 10)
  }

  /** E while the board of a building is open */
  main() { this.tray.main() }

  // ---- UiApi

  screen(s: Screen) {
    const was = this.now
    this.now = s
    if (s === 'choi' && was !== 'dung') this.fresh = true
    if (s !== 'choi' && s !== 'dung') { this.news.hush(); this.marks.clear() }
    this.verse.el.hidden = s !== 'tho'
    if (s === 'tho') this.verse.update(-1)
    this.play.hidden = s === 'mo' || s === 'tho' || s === 'thua' || s === 'thang'
    this.kit.root.classList.toggle('nghi', s === 'dung')
    this.stick.drop(); this.tips.hide()
    this.hud.sound()
    this.menus.screen(s, this.s)
  }

  update(s: GameState, dt: number) {
    this.s = s
    const { kit } = this
    kit.skins.night(kit.host.night())
    if (this.meter.hidden === kit.host.settings.fps) this.meter.hidden = !kit.host.settings.fps
    if (!this.meter.hidden && (this.meterT -= dt) <= 0) { this.meterT = 0.4; this.meter.textContent = `${Math.round(kit.host.fps)} FPS` }
    if (this.now !== 'choi') { this.menus.update(dt); return }

    if (this.fresh) {
      this.fresh = false
      this.no.t = 0; this.no.n.hidden = true
      this.hud.fresh()
      if (s.phase === 'ngay') this.news.chapter(`Ngày ${s.night}`, 'Dựng nước')
    }
    const night = s.phase !== 'ngay', tile = kit.host.tile()
    this.tray.update(s)
    this.prompt.update()
    this.guide.update(s, dt)
    this.tips.update(dt)
    this.hud.update(s, tile > 0 ? s.tiles[tile].level : null)
    const fight = night && !s.finale && s.phase !== 'thua'
    if (this.skills.el.classList.contains('dem-roi') !== fight) this.skills.el.classList.toggle('dem-roi', fight)
    this.skills.update(s)
    this.finale.update(s, dt)
    const last = !!s.finale && s.phase === 'dem'
    if (this.play.classList.contains('tran-cuoi') !== last) this.play.classList.toggle('tran-cuoi', last)

    if (this.opened.length) { this.news.buildings(this.opened); this.opened = [] }
    if (this.rice) { this.news.ribbon('lua', 'lua', `Thu về ${this.rice} lúa`, 2.2, 6); this.rice = 0 }
    this.news.update(dt)
    if (this.no.t > 0 && (this.no.t -= dt) <= 0) this.no.n.hidden = true
    this.marks.update(s, dt)
  }

  on(e: SimEvent) {
    const s = this.s, { news } = this
    this.hud.on(e)
    switch (e.t) {
      case 'pha':
        if (e.phase === 'ngay') { this.fresh = false; news.chapter(`Ngày ${e.night}`, 'Dựng nước') }
        else if (e.phase === 'hoangHon' && s) news.chapter(`Đêm ${e.night}`, s.forecast.title, 3)
        else if (e.phase === 'dem' && s?.finale) news.clear()
        else if (e.phase === 'rangDong' || e.phase === 'thua') news.clear()
        break
      case 'nuocDang': if (!s?.finale) news.ribbon('dang', 'mucNuoc', 'Nước đang dâng'); break
      case 'nuocRut': news.ribbon('rut', 'mucNuoc', 'Nước rút, quái mắc cạn', 2.2); break
      case 'dotQuai': news.ribbon('dot' + e.river, 'cangCua', e.river < 0 ? 'Ma da trồi lên từ chỗ ngập' : `Quái vào từ sông ${RIVERS[e.river].name}`, 1.5, 1, 9); break
      case 'bossDen': news.boss(e.kind); break
      case 'chet': if (e.boss) news.ribbon('ha', 'trong', `Hạ được ${ENEMY[e.kind].name}`, 2.6, 5); break
      case 'moKhoa':
        if (e.build) this.opened.push(e.build)
        if (e.spell) news.spell(e.spell)
        if (e.weapon) news.weapon(e.weapon)
        break
      case 'danhTrong': if (!s?.finale) news.ribbon('trong', 'trong', 'Trống đang bị đánh', 1.8, 1.5, 9); break
      case 'sapNha': if (s && s.phase === 'dem') news.ribbon('sap', 'bua', `Sập ${BUILD[e.kind].name.toLowerCase()}`, 1.6, 1.2, 5); break
      case 'thuLua': this.rice += e.n; break
      case 'finaleNhip': this.finale.beat(); break
      case 'khong':
        if (s?.finale) break
        this.refuse(e.why === 'thieu' && this.missing ? this.missing : WHY[e.why])
        this.missing = ''
        if (e.why === 'linh') this.skills.shake('linh')
        break
    }
  }
  private refuse(say: string) {
    this.no.say(say); this.no.t = 1.7
    this.no.n.hidden = false
    replay(this.no.n, 'lac')
  }

  hint(h: Hint | null) {
    const r = this.ribbon
    r.n.hidden = !h
    if (!h) return
    r.say(h.text); r.key(h.key ?? ''); r.cap.hidden = !h.key
    replay(r.n, 'vao')
  }

  poem(t: number, mix?: number, flash?: number) { this.verse.update(t, mix, flash) }
  hold(from: HTMLCanvasElement) { this.verse.hold(from) }

  tour(p: TourPage | null) { this.guide.show(p) }

  touch(on: boolean) {
    this.kit.touch = on
    this.kit.root.classList.toggle('tay', on)
    if (!on) this.stick.drop()
  }
}
