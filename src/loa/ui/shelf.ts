/** The worlds: which there are, and the making of a new one. Two pages that lie over the title. */
import { PRESET, PRESETS, type Preset } from '../core/life.ts'
import { MOST_WORLDS, freeName } from '../worlds.ts'
import { el, text } from '../../ui/dom.ts'
import { icon } from './icons.ts'
import type { LKit } from './kit.ts'

/** the ten days are a kind of world too, only that they come to an end */
export type Kind = Preset | 'truyen'
const STORY = { name: 'Mười ngày giữ thành', text: 'Mỗi sáng giặc một đông hơn. Qua mười ngày là thắng.' }
const KINDS: Kind[] = [...PRESETS, 'truyen']
const about = (k: Kind) => (k === 'truyen' ? STORY : PRESET[k])

const ago = (at: number) => {
  const m = (Date.now() - at) / 60000
  return m < 2 ? 'vừa xong' : m < 60 ? `${Math.round(m)} phút trước` : m < 60 * 24 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 60 / 24)} ngày trước`
}
const lived = (h: number) => (h < 1 / 60 ? 'chưa tới 1 phút' : h < 1 ? `${Math.round(h * 60)} phút` : `${h < 10 ? h.toFixed(1).replace('.', ',') : Math.round(h)} giờ`)

/** ten signs are read out in two halves */
const halves = (c: string) => `${c.slice(0, 5)} ${c.slice(5)}`.toUpperCase()

/** `make`: to the page where a new one is made */
export class Shelf {
  private kit: LKit
  private list: HTMLElement
  private seen = -1
  /** the one whose second touch takes it away, and until when */
  private sure = ''; private sureT = 0
  /** the one whose code is shown */
  private open = ''
  /** seconds until the network is asked again */
  private askT = 0
  private note: (v: string) => void
  constructor(kit: LKit, box: HTMLElement, button: (p: Element, cls: string, label: string, f: () => void) => HTMLButtonElement, make: () => void) {
    this.kit = kit
    const note = el('p', 'mh-ban-cau mh-tg-tin', box); note.setAttribute('role', 'status'); this.note = text(note)
    this.list = el('div', 'mh-tg-luoi', box)
    this.more = button(box, 'to', 'Tạo thế giới mới', make)
    if (!kit.host.worlds.net) return
    const row = el('form', 'mh-tg-nhap', box), i = el('input', '', row), go = button(row, '', 'Vào', () => {})
    go.type = 'submit'
    i.type = 'text'; i.maxLength = 16; i.placeholder = 'Mã thế giới'; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('aria-label', 'Mã thế giới'); i.setAttribute('autocapitalize', 'characters')
    // what is written here is a code and no order to anybody
    i.addEventListener('keydown', e => { if (e.code !== 'Escape') e.stopPropagation() })
    row.addEventListener('submit', e => { e.preventDefault(); const c = i.value.replace(/[^0-9a-z]/gi, ''); if (c) { i.blur(); i.value = ''; kit.host.worlds.join(c) } })
  }
  private more: HTMLButtonElement
  show() { this.seen = -1; this.sure = this.open = ''; this.askT = 0; this.update(0) }
  update(dt: number) {
    const { host } = this.kit
    if (this.sureT > 0 && (this.sureT -= dt) <= 0) { this.sure = ''; this.seen = -1 }
    // whoever waits for a seat need not ask
    if ((this.askT -= dt) <= 0) { this.askT = 10; host.worlds.look() }
    if (this.seen === host.worlds.turn) return
    this.seen = host.worlds.turn
    this.list.textContent = ''
    this.note(host.worlds.note)
    const story = host.worlds.story()
    const row = (id: string, name: string, line: string, go: () => void, drop: () => void, code = '', sure = 'Xóa thật?') => {
      const n = el('div', 'mh-tg', this.list), b = el('button', 'mh-tg-vao', n)
      b.type = 'button'; b.append(el('b', 'fd', undefined, '')); (b.firstChild as HTMLElement).textContent = name; el('span', '', b, line)
      b.addEventListener('click', () => { this.kit.tap('bam'); go() })
      if (code) {
        const m = el('button', 'mh-tg-xoa mh-tg-moi', n, 'Mã'); m.type = 'button'; m.setAttribute('aria-label', `Mã của ${name}`); m.setAttribute('aria-expanded', String(this.open === id))
        m.addEventListener('click', () => { this.open = this.open === id ? '' : id; this.kit.tap('bam'); this.seen = -1; this.update(0) })
      }
      const x = el('button', 'mh-tg-xoa', n, this.sure === id ? sure : icon('dong_')); x.type = 'button'; x.setAttribute('aria-label', `Xóa ${name}`)
      x.classList.toggle('chac', this.sure === id)
      // what so many evenings went into is not swept away by one slip
      x.addEventListener('click', () => { if (this.sure === id) { this.sure = ''; drop() } else { this.sure = id; this.sureT = 3 } this.kit.tap('bam'); this.seen = -1; this.update(0) })
      if (!code || this.open !== id) return
      const p = el('div', 'mh-tg-ma', n), link = `${location.origin}${location.pathname}#the-gioi=${code}`
      el('b', 'fd', p, halves(code))
      const c = el('button', 'mh-tg-chep', p, 'Chép link'); c.type = 'button'
      c.addEventListener('click', async () => { this.kit.tap('bam'); try { await navigator.clipboard.writeText(link); c.textContent = 'Đã chép' } catch { c.textContent = link.replace(/^https?:\/\//, '') } })
    }
    for (const w of host.worlds.all()) row(w.id, w.name, `${PRESET[w.preset].name} · lửa bậc ${w.fire} · ${lived(w.hours)} · ${w.busy ? 'đang có người chơi' : ago(w.at)}`, () => host.worlds.enter(w.id), () => host.worlds.drop(w.id), w.code ?? w.net?.code, w.mine === false ? 'Rời đi?' : (w.men ?? 1) > 1 ? `Xóa cho cả ${w.men} người?` : undefined)
    if (story) row('truyen', STORY.name, `ngày ${story.day}`, () => host.worlds.enter('truyen'), () => host.worlds.drop('truyen'))
    if (!this.list.children.length) el('p', '', this.list, 'Chưa có thế giới nào')
    this.more.hidden = host.worlds.all().filter(w => w.mine !== false).length >= MOST_WORLDS
  }
}

export class Maker {
  private kit: LKit
  private name: HTMLInputElement
  private kind: Kind = 'lapQuoc'
  private cards: HTMLButtonElement[] = []
  private field: HTMLElement
  constructor(kit: LKit, box: HTMLElement, button: (p: Element, cls: string, label: string, f: () => void) => HTMLButtonElement) {
    this.kit = kit
    this.field = el('label', 'mh-tg-ten', box, '<span>Tên</span>')
    const i = (this.name = el('input', '', this.field)); i.type = 'text'; i.maxLength = 24; i.autocomplete = 'off'; i.spellcheck = false
    // what is written here is a name and no order to anybody
    i.addEventListener('keydown', e => { if (e.code !== 'Enter' && e.code !== 'NumpadEnter' && e.code !== 'Escape') e.stopPropagation() })
    const g = el('div', 'mh-tg-kieu', box); g.setAttribute('role', 'radiogroup')
    for (const k of KINDS) {
      const b = el('button', '', g, `<b class="fd">${about(k).name}</b><span>${about(k).text}</span>`)
      b.type = 'button'; b.setAttribute('role', 'radio')
      b.addEventListener('click', () => { kit.tap('chon'); this.pick(k) })
      this.cards.push(b)
    }
    this.go = text(button(box, 'to', '', () => this.make()).querySelector('span:not(.sk-bg)')!)
  }
  private go: (v: string) => void
  private pick(k: Kind) { this.kind = k; this.cards.forEach((b, i) => b.setAttribute('aria-checked', String(KINDS[i] === k))); this.field.hidden = k === 'truyen'; this.go(k === 'truyen' ? 'Vào trận' : 'Dựng nước') }
  private make() { const { host } = this.kit; host.worlds.make(this.name.value.trim().slice(0, 24) || freeName(host.worlds.all()), this.kind) }
  show() { this.name.value = freeName(this.kit.host.worlds.all()); this.pick('lapQuoc') }
}
