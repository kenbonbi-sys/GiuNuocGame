/** Everything that is not the game itself: title, choosing a night, how to play, settings, pause, defeat and victory. */
import { BOSS_TITLE, ENEMY } from '../core/data.ts'
import type { EnemyKind, GameState } from '../core/types.ts'
import { NIGHTS, forecastFor } from '../sim/nights.ts'
import { el, replay, text } from './dom.ts'
import type { Screen, Settings } from './host.ts'
import { howTo } from './howto.ts'
import { icon } from './icons.ts'
import type { Kit } from './kit.ts'
import { seal, sheet } from './paint.ts'
import { Logo } from './title.ts'
import { Word } from './words.ts'

type Room = 'mo' | 'dung' | 'thua' | 'thang' | 'chon' | 'cach' | 'caidat'

export class Menus {
  readonly el: HTMLElement
  private kit: Kit
  private rooms = {} as Record<Room, HTMLElement>
  /** the way back: title or pause below, a sheet on top */
  private open: Room[] = []
  private logo: Logo
  private main: HTMLButtonElement
  private mainNote: HTMLElement
  private again: HTMLButtonElement
  private time = 0
  private volume: () => void
  private lines: { lost: (v: string) => void; lostBig: Word; score: HTMLElement; how: HTMLElement }

  constructor(kit: Kit, soundTurned: () => void) {
    this.kit = kit; this.volume = soundTurned
    const { host, skins } = kit
    this.el = el('div', 'menu')
    const room = (k: Room, cls: string) => { const n = (this.rooms[k] = el('section', cls, this.el)); n.hidden = true; return n }

    // ---- title
    const mo = room('mo', 'mo')
    this.logo = new Logo(skins)
    const head = el('div', 'mo-ten', mo)
    head.append(this.logo.cv)
    skins.add(el('p', 'mo-cau fd', head, 'Dựng nước ban ngày. Giữ nước ban đêm.'), null)
    const nav = el('nav', 'mo-nut', mo)
    this.main = this.button(nav, 'to', 'Bắt đầu', () => { const v = host.saved(); v ? host.resumeSaved() : host.start() })
    this.mainNote = el('small', '', this.main)
    const more = el('div', 'mo-phu', nav)
    this.again = this.button(more, '', 'Bắt đầu', () => host.start())
    this.button(more, '', 'Chọn đêm', () => this.enter('chon')).dataset.mo = 'chon'
    this.button(more, '', 'Cách chơi', () => this.enter('cach')).dataset.mo = 'cach'
    this.button(more, '', 'Cài đặt', () => this.enter('caidat')).dataset.mo = 'caidat'

    // ---- choosing a night
    const chon = this.sheet(room('chon', 'tam'), 'Chọn đêm', '', 'chon')
    const nights = el('div', 'dem-hang', chon)
    for (let n = 1; n <= NIGHTS; n++) {
      const f = forecastFor(n), who = f.boss ?? (n === 1 ? 'tom' : 'cua')
      const b = el('button', 'dem-the', nights)
      b.type = 'button'
      skins.add(b, sheet({ line: 2.4 }))
      kit.pics.put(el('span', 'dem-anh', b), who as EnemyKind)
      el('span', 'dem-so fd', b, `Đêm ${n}`)
      el('span', 'dem-ten fd', b, f.title)
      el('span', 'dem-phu', b, f.boss ? `${ENEMY[f.boss].name}<br>${BOSS_TITLE[f.boss]}` : f.foes.map(q => ENEMY[q.kind].name).join(', '))
      b.addEventListener('click', () => host.startAt(n))
    }

    // ---- how to play
    howTo(kit, this.sheet(room('cach', 'tam'), 'Cách chơi', '', 'cach'))

    // ---- settings
    this.settings(this.sheet(room('caidat', 'tam'), 'Cài đặt', '', 'caidat'))

    // ---- pause
    const dung = room('dung', 'dung'), box = el('div', 'dung-to', dung)
    skins.add(box, sheet({ line: 3, inner: 4 }))
    el('h2', 'fd', box, 'Tạm dừng'); el('span', 'bang-chim', box)
    this.button(box, 'to', 'Chơi tiếp', () => host.pause(false))
    this.button(box, '', 'Thử lại đêm này', () => host.retry())
    this.button(box, '', 'Cách chơi', () => this.enter('cach'))
    this.button(box, '', 'Cài đặt', () => this.enter('caidat'))
    this.button(box, '', 'Về màn đầu', () => host.toTitle())

    // ---- defeat
    const thua = room('thua', 'het thua'), tb = el('div', 'het-than', thua)
    skins.add(tb, null)
    const lostBig = new Word(tb, 'het-chu'), lost = text(el('p', 'het-cau', tb))
    lostBig.set('Nước ngập đình làng')
    const tn = el('nav', 'het-nut', tb)
    this.button(tn, 'to', 'Thử lại đêm này', () => host.retry())
    this.button(tn, '', 'Về màn đầu', () => host.toTitle())

    // ---- victory
    const thang = room('thang', 'het thang'), gb = el('div', 'het-than', thang)
    skins.add(gb, null)
    new Word(gb, 'het-chu').set('Nước đã rút')
    const how = el('p', 'het-cau', gb, 'Từ đó năm nào Thủy Tinh cũng dâng nước đánh. Và năm nào cũng phải rút về.')
    const score = el('dl', 'het-so', gb)
    skins.add(score, sheet({ line: 2.4 }))
    const gn = el('nav', 'het-nut', gb)
    this.button(gn, 'to', 'Chơi tiếp mãi', () => host.goEndless())
    this.button(gn, '', 'Về màn đầu', () => host.toTitle())
    this.lines = { lost, lostBig, score, how }
  }

  private button(parent: Element, cls: string, label: string, f: () => void) {
    const b = el('button', `nut-chu fd ${cls}`, parent)
    b.type = 'button'
    el('span', '', b, label)
    this.kit.skins.add(b, cls ? seal({ inset: 5, line: 2 }) : sheet({ line: 2.3 }))
    b.addEventListener('click', () => { b.blur(); f() })
    return b
  }

  private sheet(room: HTMLElement, title: string, note: string, cls: string) {
    const s = el('div', `tam-to ${cls}`, room)
    this.kit.skins.add(s, sheet({ line: 3, inner: 4 }))
    const h = el('header', '', s)
    el('h2', 'fd', h, title)
    if (note) el('p', '', h, note)
    const x = el('button', 'dong-lai', h, icon('dong_'))
    x.type = 'button'; x.setAttribute('aria-label', 'Đóng')
    x.addEventListener('click', () => this.back())
    el('span', 'bang-chim', s)
    return el('div', 'tam-than', s)
  }

  // ---- settings

  private settings(p: HTMLElement) {
    const { host } = this.kit, q = host.settings
    const slide = (label: string, k: 'music' | 'sfx') => {
      const row = el('label', 'dat', p, `<span>${label}</span>`), i = el('input', 'keo', row)
      i.type = 'range'; i.min = '0'; i.max = '100'; i.step = '5'
      const show = () => { i.value = String(Math.round(q[k] * 100)); i.style.setProperty('--v', String(q[k])) }
      i.addEventListener('input', () => { q[k] = Number(i.value) / 100; show(); host.applySettings(); this.volume() })
      this.fresh.push(show); show()
    }
    slide('Nhạc', 'music'); slide('Âm thanh', 'sfx')
    const pick = <T,>(label: string, opts: [T, string][], get: () => T, set: (v: T) => void) => {
      const row = el('div', 'dat', p, `<span>${label}</span>`), g = el('div', 'chon-mot', row)
      const bs = opts.map(([v, name]) => {
        const b = el('button', '', g, name)
        b.type = 'button'
        b.addEventListener('click', () => { set(v); host.applySettings(); show() })
        return b
      })
      const show = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i][0] === get())))
      this.fresh.push(show); show()
    }
    pick<Settings['quality']>('Hình ảnh', [['auto', 'Tự chỉnh'], ['thap', 'Nhẹ'], ['cao', 'Đẹp']], () => q.quality, v => { q.quality = v })
    pick<boolean>('Rung màn hình', [[true, 'Có'], [false, 'Không']], () => q.shake, v => { q.shake = v })
  }
  private fresh: (() => void)[] = []

  // ---- coming and going

  private show(k: Room | undefined) {
    for (const r in this.rooms) this.rooms[r as Room].hidden = r !== k
  }
  private enter(k: Room) {
    this.open.push(k)
    if (k === 'caidat') for (const f of this.fresh) f()
    this.show(k)
  }
  /** One step back. False when there is nothing on top. */
  back() {
    if (this.open.length < 2) return false
    this.open.pop()
    this.show(this.open[this.open.length - 1])
    return true
  }

  screen(s: Screen, state: GameState | null) {
    this.open = s === 'choi' || s === 'tho' ? [] : [s]
    if (s === 'mo') {
      const v = this.kit.host.saved()
      this.main.querySelector('span:not(.sk-bg)')!.textContent = v ? 'Chơi tiếp' : 'Bắt đầu'
      this.mainNote.textContent = v ? (v.endless ? `ngày ${v.night}, chơi mãi` : `ngày ${v.night}`) : ''
      this.again.hidden = !v
    } else if (s === 'thua' && state) this.mourn(state)
    else if (s === 'thang') this.cheer()
    this.show(this.open[0])
    if (s === 'thua' || s === 'thang') replay(this.rooms[s], 'vao')
  }

  private mourn(s: GameState) {
    const left = s.toCome + s.enemies.length
    this.lines.lost(s.finale ? 'Núi chưa kịp cao hơn nước. Lần sau gõ trống nhanh tay hơn.' : `Đêm ${s.night}, ${s.forecast.title}. Trống vỡ khi còn ${left} con quái.`)
  }
  private cheer() {
    const q = this.kit.host.stats(), m = Math.floor(q.time / 60)
    const row = (n: string | number, what: string) => `<div><dt class="fd">${n}</dt><dd>${what}</dd></div>`
    const bg = this.lines.score.querySelector('.sk-bg')
    this.lines.score.innerHTML = row(q.nights, 'đêm giữ nước') + row(q.killed, 'quái bị đánh lui') + row(q.impaled, 'con dính cọc') + row(q.built, 'lần dựng và nâng cấp') + row(`${m} phút`, 'từ sáng đầu tiên')
    if (bg) this.lines.score.prepend(bg)
  }

  // ---- keyboard

  /** Arrows walk, Enter presses, Escape goes back. True when the key was used. */
  key(e: KeyboardEvent) {
    const top = this.open[this.open.length - 1]
    if (!top) return false
    if (e.code === 'Escape') return this.back()
    const list = [...this.rooms[top].querySelectorAll<HTMLElement>('button, input')].filter(n => !n.closest('[hidden]')), at = list.indexOf(document.activeElement as HTMLElement)
    const range = document.activeElement instanceof HTMLInputElement
    const step = e.code === 'ArrowDown' || (e.code === 'ArrowRight' && !range) ? 1 : e.code === 'ArrowUp' || (e.code === 'ArrowLeft' && !range) ? -1 : 0
    if (step) {
      const from = at < 0 ? (step > 0 ? -1 : 0) : at
      list[(from + step + list.length) % list.length]?.focus()
      e.preventDefault()
      return true
    }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && at < 0) { this.rooms[top].querySelector<HTMLElement>('.nut-chu.to')?.click(); return true }
    return false
  }

  resize() {
    const { form, w } = this.kit, two = form === 'doc', dpr = Math.min(2, devicePixelRatio || 1)
    this.logo.cut(two, Math.min(w, two ? 460 : w * 0.6) * dpr)
  }
  update(dt: number) {
    this.time += dt
    if (!this.rooms.mo.hidden) this.logo.draw(this.time, this.kit.host.night())
  }
}
