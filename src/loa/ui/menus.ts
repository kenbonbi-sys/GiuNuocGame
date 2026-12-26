/** The plain screens: the title over the finished citadel, pause with the settings, six pictures of how to play, defeat and victory. */
import { DAYS } from '../core/data.ts'
import { HERO } from '../core/heroes.ts'
import { HEROES, type Ev, type FoeKind, type HeroId, type Screen, type Settings, type UiPart, type WorkKind } from '../core/types.ts'
import { el, replay, text } from '../../ui/dom.ts'
import { icon } from '../../ui/icons.ts'
import { seal, sheet } from '../../ui/paint.ts'
import { Word } from '../../ui/words.ts'
import { COIN } from './generals.ts'
import { hasPic, pic, type LKit } from './kit.ts'
import { Logo } from './title.ts'
import { closer, keycap, sign } from './tree.ts'

type Room = 'mo' | 'dung' | 'sach' | 'caidat' | 'thua' | 'thang'

// ------------------------------------------------------------------ how to play: six small prints

/** Ground of a picture: sky, far hills, near earth. Flat pigments with one cut line between them. */
const view = (sky: string, hill: string, earth: string, more = '') => `<svg class="mh-canh" viewBox="0 18 240 132" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path fill="${sky}" d="M-60-60H300V160H-60Z"/>${more}`
  + `<path fill="${hill}" d="M-60 92C-30 74-8 66 14 78 34 58 58 52 82 72 104 60 128 66 146 80 170 54 204 50 226 72 250 64 280 70 300 82V170H-60Z"/><path fill="none" stroke="#231d18" stroke-width="2.4" d="M-60 92C-30 74-8 66 14 78 34 58 58 52 82 72 104 60 128 66 146 80 170 54 204 50 226 72 250 64 280 70 300 82"/>`
  + `<path fill="${earth}" d="M-60 112C0 102 60 108 116 105 170 102 230 110 300 104V170H-60Z"/><path fill="none" stroke="#231d18" stroke-width="2.6" d="M-60 112C0 102 60 108 116 105 170 102 230 110 300 104"/><path fill="#231d18" opacity=".55" d="M20 124 52 121 22 126.4ZM92 134 134 130 94 137ZM170 122 206 118 172 124.6ZM196 140 224 137 197 142.4Z"/></svg>`
const sun = (x: number, y: number, c: string) => `<circle cx="${x}" cy="${y}" r="17" fill="${c}" stroke="#231d18" stroke-width="2.6"/>`
const moon = '<circle cx="196" cy="50" r="17" fill="#f3e6c8"/><circle cx="188" cy="46" r="15" fill="#2d4457"/><path fill="#f3e6c8" d="M40 40 41.6 44 46 45 41.6 46 40 50 38.4 46 34 45 38.4 44ZM118 36 119.2 39 122.6 40 119.2 41 118 44 116.8 41 113.4 40 116.8 39Z"/>'

/** Something that stands in a picture: a photograph of the game's own model, or a drawn sign until there is one. x: middle, y: foot, s: size, in hundredths of the picture.  */
interface Prop { k?: WorkKind | FoeKind | HeroId; s: string; x: number; y: number; z: number; /** degrees it is turned; the fallen lie on their side and are pale */ lie?: number }
interface Page { title: string; keys: string[]; line: string; hand?: string; view: string; props: Prop[] }
const PAGES: Page[] = [
  { title: 'Tay trắng', keys: ['E'], line: 'Nhặt củi, đá, cỏ tranh. Nhóm lửa rồi đẽo rìu.', view: view('#f0d9a0', '#a9bf74', '#c99a55', sun(200, 50, '#d8512f')), props: [{ s: 'tre', x: 17, y: 88, z: 62 }, { s: 'loi', k: 'loi', x: 50, y: 92, z: 58 }, { s: 'da', x: 80, y: 90, z: 40 }, { s: 'bua', x: 67, y: 97, z: 26 }] },
  { title: 'Dựng thành', keys: ['B'], line: 'Kéo lũy vây quanh, dựng chòi. Chừa một cổng để dồn giặc.', view: view('#bcd8cd', '#8fb06a', '#cda565', sun(34, 50, '#f0b838')), props: [{ s: 'co', k: 'choiNo', x: 26, y: 80, z: 66 }, { s: 'no', k: 'choiNo', x: 78, y: 82, z: 66 }, { s: 'coc', k: 'cong', x: 52, y: 95, z: 62 }] },
  { title: 'Giữa ban ngày', keys: ['Q', 'R', 'F'], line: 'Giặc kéo tới lúc trời còn sáng. Đừng để lửa thiêng tắt.', view: view('#e9b48c', '#b98a5a', '#c58f52', sun(122, 50, '#c23a22')), props: [{ s: 'co', k: 'ky', x: 21, y: 88, z: 58 }, { s: 'kiem', k: 'bo', x: 46, y: 95, z: 46 }, { s: 'khien', k: 'khien', x: 66, y: 86, z: 46 }, { s: 'lua', k: 'loi', x: 87, y: 90, z: 42 }] },
  { title: 'Gom xác', keys: ['E'], line: 'Chiều xuống, vác xác giặc về giàn thiêu đổi lấy tiền.', view: view('#e7a35e', '#9a7a52', '#b98448', sun(206, 66, '#c23a22')), props: [{ s: 'xac', k: 'bo', x: 15, y: 90, z: 42, lie: -84 }, { s: 'xac', k: 'cung', x: 33, y: 103, z: 42, lie: 80 }, { s: 'lua', k: 'thieu', x: 61, y: 90, z: 66 }, { s: 'tien', x: 88, y: 94, z: 30 }] },
  { title: 'Canh đêm', keys: ['Space'], line: 'Xác nào bỏ quên thì đêm xuống sẽ đứng dậy.', view: view('#2d4457', '#22384a', '#3f4b46', moon), props: [{ s: 'xac', k: 'xac', x: 22, y: 94, z: 48 }, { s: 'mat', k: 'xacGiap', x: 50, y: 89, z: 56 }, { s: 'sam', k: 'xacKy', x: 79, y: 94, z: 56 }] },
  { title: 'Tìm danh tướng', keys: ['T'], line: 'Mỗi người đợi ở một nơi. Giúp một việc, họ sẽ đi cùng.', view: view('#cfe0b4', '#7fa564', '#b9a05c', sun(30, 50, '#f0b838')), props: [{ s: 'co', k: 'trungTrac', x: 20, y: 101, z: 62 }, { s: 'sao', k: 'tranHungDao', x: 50, y: 101, z: 72 }, { s: 'no', k: 'caoLo', x: 80, y: 101, z: 62 }] },
]
const OLD_SIGN: Record<string, string> = { tre: icon('tre'), da: icon('da'), loi: '', tien: COIN }

export class Menus implements UiPart {
  readonly el: HTMLElement
  private kit: LKit
  private rooms = {} as Record<Room, HTMLElement>
  private now: Screen | '' = ''
  /** the settings lie on top of the title */
  private top = false
  private logo = new Logo()
  private time = 0
  private main: { b: HTMLButtonElement; say: (v: string) => void; note: (v: string) => void }
  private anew: HTMLButtonElement
  private again: HTMLButtonElement
  private fresh: (() => void)[] = []
  private lost: { line: (v: string) => void; score: HTMLElement }
  private won: { score: HTMLElement; row: HTMLElement }

  /** `back`: to where the page was opened from */
  constructor(kit: LKit, parent: HTMLElement, back: () => void) {
    this.kit = kit; this.el = parent
    const { host } = kit
    const room = (k: Room, cls: string) => { const n = (this.rooms[k] = el('section', `mh-phong ${cls}`, parent)); n.hidden = true; return n }

    // ---- title
    const mo = room('mo', 'mh-mo')
    mo.append(this.logo.cv)
    const nav = el('nav', 'mh-mo-nut', mo)
    const b = this.button(nav, 'to', '', () => (host.saved() ? host.resume() : host.start()))
    this.main = { b, say: text(b.querySelector('span:not(.sk-bg)')!), note: text(el('small', '', b)) }
    const more = el('div', 'mh-mo-phu', nav)
    this.anew = this.button(more, '', 'Ván mới', () => host.start())
    this.button(more, '', 'Cách chơi', () => host.show('sach'))
    this.button(more, '', 'Cài đặt', () => { kit.tap('mo'); this.lay(true) })
    if (import.meta.env.VITE_HOME) this.button(more, '', 'Đổi game', () => { location.href = './' })

    // ---- settings over the title, and beside the pause
    this.settings(this.sheet(room('caidat', 'mh-giua'), 'Cài đặt', 'mh-nho', () => this.lay(false)))
    const dung = room('dung', 'mh-giua'), box = el('div', 'mh-to mh-dung', dung)
    kit.skins.add(box, sheet({ line: 3, inner: 4 }))
    const ways = el('nav', 'mh-loi-ra', box)
    el('h2', 'fd', ways, 'Tạm dừng')
    this.button(ways, 'to', 'Chơi tiếp', () => host.show('choi'))
    this.button(ways, '', 'Cách chơi', () => host.show('sach'))
    this.again = this.button(ways, '', 'Chơi lại từ sáng nay', () => host.retry())
    this.button(ways, '', 'Về màn đầu', () => host.toTitle())
    this.settings(el('div', 'mh-chinh', box))

    // ---- how to play
    const pages = el('div', 'mh-sau', this.sheet(room('sach', 'mh-giua'), 'Cách chơi', 'mh-sach', back))
    for (const p of PAGES) {
      const n = el('article', '', pages), art = el('div', 'mh-tranh', n, p.view)
      for (const q of p.props) {
        const photo = q.k && hasPic(q.k), e = el('span', photo ? 'mh-hinh' : 'mh-dau-tranh', art, photo ? '' : OLD_SIGN[q.s] || sign(q.s === 'loi' ? 'lua' : q.s))
        if (photo) pic(e, q.k!)
        e.style.cssText += `left:${q.x}%;top:${q.y}%;height:calc(${q.z}% * var(--to, 1));${q.lie ? `transform:translate(-50%,-100%) rotate(${q.lie}deg);filter:saturate(.45) brightness(.96)` : ''}`
      }
      const h = el('div', 'mh-tranh-ten', n); el('h3', 'fd', h, p.title)
      const k = el('span', 'mh-phim-nho', h)
      for (const c of p.keys) keycap(kit, k, c)
      el('p', '', n, p.line)
    }

    // ---- defeat
    const thua = room('thua', 'mh-het thua'), tb = el('div', 'mh-het-than', thua)
    new Word(tb, 'mh-chu-lon').set('Lửa thiêng đã tắt')
    const line = text(el('p', 'mh-het-cau', tb))
    this.lost = { line, score: this.board(tb) }
    const tn = el('nav', 'mh-het-nut', tb)
    this.button(tn, 'to', 'Chơi lại từ sáng nay', () => host.retry())
    this.button(tn, '', 'Về màn đầu', () => host.toTitle())

    // ---- victory
    const thang = room('thang', 'mh-het thang'), gb = el('div', 'mh-het-than', thang)
    new Word(gb, 'mh-chu-lon').set('Loa Thành đứng vững')
    el('p', 'mh-het-cau', gb, 'Bắt đầu bằng một đống củi. Giờ là cả một tòa thành.')
    const row = el('div', 'mh-hang-tuong', gb)
    this.won = { row, score: this.board(gb) }
    const gn = el('nav', 'mh-het-nut', gb)
    this.button(gn, 'to', 'Đi tiếp mãi', () => host.goEndless())
    this.button(gn, '', 'Về màn đầu', () => host.toTitle())
  }

  private button(parent: Element, cls: string, label: string, f: () => void) {
    const b = el('button', `mh-nut fd ${cls}`, parent)
    b.type = 'button'
    el('span', '', b, label)
    this.kit.skins.add(b, cls ? seal({ inset: 5, line: 2 }) : sheet({ line: 2.3 }))
    b.addEventListener('click', () => { b.blur(); this.kit.tap('bam'); f() })
    return b
  }
  private sheet(room: HTMLElement, title: string, cls: string, close: () => void) {
    const s = el('div', `mh-to ${cls}`, room)
    this.kit.skins.add(s, sheet({ line: 3, inner: 4 }))
    const h = el('header', '', s)
    el('h2', 'fd', h, title)
    closer(h, close)
    return el('div', 'mh-to-than', s)
  }
  private board(parent: Element) {
    const n = el('dl', 'mh-bang-diem', parent)
    this.kit.skins.add(n, sheet({ line: 2.4 }))
    return n
  }

  // ---- settings

  private settings(p: HTMLElement) {
    const { host } = this.kit, q = host.settings
    const slide = (label: string, k: 'music' | 'sfx') => {
      const row = el('label', 'mh-dat', p, `<span>${label}</span>`), i = el('input', 'mh-keo', row)
      i.type = 'range'; i.min = '0'; i.max = '100'; i.step = '5'
      const show = () => { i.value = String(Math.round(q[k] * 100)); i.style.setProperty('--v', String(q[k])) }
      i.addEventListener('input', () => { q[k] = Number(i.value) / 100; show(); host.applySettings() })
      i.addEventListener('change', () => this.kit.tap('chon'))
      this.fresh.push(show); show()
    }
    slide('Nhạc', 'music'); slide('Âm thanh', 'sfx')
    const pick = <T,>(label: string, opts: [T, string][], get: () => T, set: (v: T) => void) => {
      const row = el('div', 'mh-dat', p, `<span>${label}</span>`), g = el('div', 'mh-chon', row)
      const bs = opts.map(([v, name]) => {
        const b = el('button', '', g, name)
        b.type = 'button'
        b.addEventListener('click', () => { set(v); host.applySettings(); this.kit.tap('chon'); for (const f of this.fresh) f() })
        return b
      })
      const show = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i][0] === get())))
      this.fresh.push(show); show()
    }
    pick<Settings['quality']>('Hình ảnh', [['auto', 'Tự chỉnh'], ['thap', 'Nhẹ'], ['cao', 'Đẹp']], () => q.quality, v => { q.quality = v })
    pick<boolean>('Rung màn hình', [[true, 'Có'], [false, 'Không']], () => q.shake, v => { q.shake = v })
    pick<boolean>('Hiện FPS', [[true, 'Có'], [false, 'Không']], () => q.fps, v => { q.fps = v })
  }

  // ---- coming and going

  private lay(on: boolean) {
    if (!on && this.top) this.kit.tap('dong')
    this.top = on
    for (const f of this.fresh) f()
    this.rooms.caidat.hidden = !on
    this.rooms.mo.hidden = this.now !== 'mo' || on
  }
  screen(s: Screen) {
    this.now = s
    for (const k in this.rooms) this.rooms[k as Room].hidden = k !== s
    this.top = false
    if (s === 'mo') {
      const v = this.kit.host.saved()
      this.main.say(v ? 'Chơi tiếp' : 'Bắt đầu'); this.main.note(v ? `ngày ${v.day}` : '')
      this.anew.hidden = !v
      this.resize()
    } else if (s === 'dung') for (const f of this.fresh) f()
    else if (s === 'thua') this.mourn()
    else if (s === 'thang') this.cheer()
    if (s === 'thua' || s === 'thang') replay(this.rooms[s], 'vao')
  }

  private count(n: HTMLElement, rows: [string | number, string][]) {
    const bg = n.querySelector('.sk-bg')
    n.innerHTML = rows.map(([v, say]) => `<div><dt class="fd">${v}</dt><dd>${say}</dd></div>`).join('')
    if (bg) n.prepend(bg)
  }
  private reached(): [string | number, string][] {
    const { s } = this.kit.host, own = s.mates.filter(m => m.state === 'theo' || m.state === 'nga').length
    return [[s.killed.toLocaleString('vi-VN'), 'giặc đã hạ'], [`${own}/${HEROES.length}`, 'danh tướng đi cùng'], [s.works.filter(w => !w.ruined && w.kind !== 'luy' && w.kind !== 'chong').length, 'công trình'], [s.self.level, 'cấp thủ lĩnh']]
  }
  private mourn() {
    const { s } = this.kit.host
    this.lost.line(s.day === 1 ? 'Tro còn ấm. Nhóm lại là cháy.' : `Loa Thành giữ được tới ngày ${s.day}. Tro còn ấm, nhóm lại là cháy.`)
    this.count(this.lost.score, this.reached())
  }
  private cheer() {
    const { s } = this.kit.host
    this.count(this.won.score, [[Math.max(DAYS, s.day), 'ngày giữ thành'], ...this.reached()])
    this.won.row.textContent = ''
    for (const m of s.mates) if (m.state === 'theo' || m.state === 'nga') { const n = el('span', 'mh-hinh', this.won.row); pic(n, m.id); n.title = HERO[m.id].name; n.dataset.ten = HERO[m.id].name.split(' ').map(q => q[0]).slice(-2).join('') }
  }

  // ---- keyboard: arrows walk, Enter presses, Escape goes back

  key(e: KeyboardEvent): boolean {
    const on = this.top ? this.rooms.caidat : this.rooms[this.now as Room]
    if (!on) return false
    if (e.code === 'Escape' && this.top) { this.lay(false); return true }
    const at = document.activeElement as HTMLElement, list = [...on.querySelectorAll<HTMLElement>('button, input')].filter(n => !n.closest('[hidden]') && n.offsetParent), i = list.indexOf(at)
    const range = at instanceof HTMLInputElement, step = e.code === 'ArrowDown' || (e.code === 'ArrowRight' && !range) ? 1 : e.code === 'ArrowUp' || (e.code === 'ArrowLeft' && !range) ? -1 : 0
    if (step) {
      list[((i < 0 ? (step > 0 ? -1 : 0) : i) + step + list.length) % list.length]?.focus()
      e.preventDefault()
      return true
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      const main = on.querySelector<HTMLElement>('.mh-nut.to')
      if (!main) return false
      if (!e.repeat) main.click()
      return true
    }
    return false
  }

  resize() {
    if (this.now !== 'mo') return
    const { form, w } = this.kit, two = form === 'doc', dpr = Math.min(2, devicePixelRatio || 1)
    this.logo.cut(two, Math.min(w, two ? 420 : w * 0.62) * dpr)
  }
  update(dt: number) {
    if (this.now !== 'mo' || this.top) return
    this.time += dt
    this.logo.draw(this.time)
  }
  on(_: Ev) {}
}
