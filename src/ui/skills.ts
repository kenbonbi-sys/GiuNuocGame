/** By night: the hero's health and weapon, the gifts of the gods and the iron horse. On touch screens the same nodes stand under the right thumb. */
import { DASH, SPELL, SPELL_ORDER, WEAPON } from '../core/data.ts'
import { clamp } from '../core/math.ts'
import type { GameState, SpellKind, Weapon } from '../core/types.ts'
import { cssNum, el, flag, replay, text } from './dom.ts'
import { icon, type IconName } from './icons.ts'
import { keycap, type Kit } from './kit.ts'
import { coin, sheet } from './paint.ts'
import type { Tips } from './tip.ts'

const ARMS: Record<Weapon, IconName> = { no: 'wNo', lienChau: 'wLienChau', hoaHo: 'wHoaHo', sung: 'wSung' }
/** a thumb that comes back this close to where it began has changed its mind */
const BACK = 20, AWAY = 44

interface Slot {
  n: HTMLElement
  /** 1 = ready, 0 = just used */
  sweep: (v: number) => void
  secs: (v: string | number) => void
  lit: (v: boolean) => void
  wait: (v: boolean) => void
  was: boolean
}

export class Skills {
  readonly el: HTMLElement
  private kit: Kit
  private slots = {} as Record<SpellKind, Slot>
  private horse: Slot
  private hero: { n: HTMLElement; hp: (v: number) => void; num: (v: string | number) => void; arm: (v: string) => void; down: (v: boolean) => void; low: (v: boolean) => void; art: HTMLElement; weapon: Weapon | null; pain: number }
  private linh: { fill: (v: number) => void; num: (v: number) => void; marks: Record<SpellKind, HTMLElement> }

  constructor(kit: Kit, tips: Tips) {
    this.kit = kit
    const { skins, host } = kit
    this.el = el('div', 'phep')

    const h = el('div', 'tuong', this.el)
    skins.add(h, sheet({ line: 2.4 }))
    const art = el('span', 'vu-khi', h), body = el('div', 'tuong-than', h)
    const arm = text(el('b', 'fd', body)), hb = el('div', 'mau', body, icon('tim'))
    const bar = el('div', 'thanh', hb)
    el('i', 'sau', bar); el('i', '', bar)
    this.hero = { n: h, art, arm, hp: cssNum(bar, '--v', 0.005), num: text(el('b', 'fd', hb)), down: flag(h, 'nga'), low: flag(h, 'yeu'), weapon: null, pain: 9 }

    const mid = el('div', 'phep-giua', this.el), row = el('div', 'phep-hang', mid)
    for (const k of SPELL_ORDER) {
      const s = (this.slots[k] = this.slot(row, k, k, SPELL[k].key))
      const cost = el('span', 'ton', s.n, icon('linh'))
      el('b', 'fd', cost, String(SPELL[k].cost))
      this.aim(s.n, k)
      s.n.setAttribute('aria-label', `${SPELL[k].name}. ${SPELL[k].blurb}`)
      s.n.hidden = true
      if (!matchMedia('(pointer: coarse)').matches) tips.add(s.n, () => [SPELL[k].name, `${SPELL[k].blurb} Tốn ${SPELL[k].cost} linh khí.`])
    }
    const lb = el('div', 'linh-khi', mid)
    skins.add(lb, sheet({ line: 2 }))
    const track = el('div', 'linh-ong', lb)
    el('i', '', track)
    const marks = {} as Record<SpellKind, HTMLElement>
    for (const k of SPELL_ORDER) { const m = (marks[k] = el('span', 'moc', track)); m.style.left = SPELL[k].cost + '%'; m.hidden = true }
    const tag = el('span', 'linh-so', lb, icon('linh'))
    this.linh = { fill: cssNum(track, '--v', 0.005), num: text(el('b', 'fd', tag)) as (v: number) => void, marks }

    this.horse = this.slot(this.el, 'ngua', 'ngua', 'Space')
    this.horse.n.setAttribute('aria-label', 'Lao ngựa sắt')
    if (!matchMedia('(pointer: coarse)').matches) tips.add(this.horse.n, () => ['Ngựa sắt', 'Lao qua đám quái. Giữ phím hướng để rẽ.'])
    tips.add(lb, () => ['Linh khí', 'Để dùng phép. Hạ quái và dựng miếu thờ thì đầy nhanh.'])
    tips.add(h, () => (this.hero.weapon ? [WEAPON[this.hero.weapon].name, `${WEAPON[this.hero.weapon].blurb} Dựng lò đúc để đổi súng tốt hơn.`] : null))
    this.horse.n.addEventListener('pointerdown', e => { e.preventDefault(); replay(this.horse.n, 'nhan'); host.dash() })
  }

  private slot(parent: Element, art: IconName, cls: string, key: string): Slot {
    const n = el('div', `o o-${cls}`, parent)
    n.setAttribute('role', 'button')
    this.kit.skins.add(n, coin)
    n.insertAdjacentHTML('beforeend', icon(art))
    const q = el('i', 'quet', n)
    const secs = text(el('b', 'giay fd', n))
    keycap(this.kit, n, key)
    return { n, sweep: cssNum(q, '--q', 0.005), secs, lit: flag(n, 'sang'), wait: flag(n, 'doi-hoi'), was: true }
  }

  /** Press and let go: the best target near the hero. Press and drag: aim. Drag back: never mind. */
  private aim(n: HTMLElement, k: SpellKind) {
    const { host } = this.kit
    let id = -1, x = 0, y = 0, far = false
    n.addEventListener('pointerdown', e => {
      if (id >= 0 || e.button) return
      e.preventDefault()
      id = e.pointerId; x = e.clientX; y = e.clientY; far = false
      n.setPointerCapture(id)
      n.classList.add('ngam')
      host.spell(k, 'down', 0, 0)
    })
    n.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return
      const dx = e.clientX - x, dy = e.clientY - y, d = Math.hypot(dx, dy)
      if (d > AWAY) far = true
      n.classList.toggle('thoi', far && d < BACK)
      host.spell(k, 'move', dx, dy)
    })
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = -1
      const dx = e.clientX - x, dy = e.clientY - y, no = e.type === 'pointercancel' || (far && Math.hypot(dx, dy) < BACK)
      n.classList.remove('ngam', 'thoi')
      host.spell(k, no ? 'cancel' : 'up', dx, dy)
    }
    n.addEventListener('pointerup', end); n.addEventListener('pointercancel', end)
  }

  update(s: GameState) {
    const h = s.hero, q = this.hero, fight = s.phase === 'dem' && !s.finale
    if (h.weapon !== q.weapon) {
      q.weapon = h.weapon
      q.art.innerHTML = icon(ARMS[h.weapon])
    }
    const down = h.down > 0
    q.down(down)
    q.arm(down ? `Đứng dậy sau ${Math.ceil(h.down)} giây` : WEAPON[h.weapon].name)
    q.hp(clamp(h.hp / h.maxHp)); q.num(Math.ceil(h.hp)); q.low(!down && h.hp < h.maxHp * 0.35)
    if (h.hurtT < q.pain) replay(q.n, 'dau')
    q.pain = h.hurtT

    this.linh.fill(clamp(s.linh / s.linhMax)); this.linh.num(Math.floor(s.linh))
    for (const k of SPELL_ORDER) {
      const sp = s.spells[k], o = this.slots[k]
      if (o.n.hidden === sp.unlocked) { o.n.hidden = !sp.unlocked; this.linh.marks[k].hidden = !sp.unlocked }
      if (sp.unlocked) this.tick(o, sp.cd, sp.maxCd, fight && !down && s.linh >= sp.cost)
    }
    this.tick(this.horse, h.dashCd, DASH.cd, !down)
  }
  private tick(o: Slot, cd: number, max: number, able: boolean) {
    const ready = cd <= 0
    o.sweep(ready ? 1 : 1 - cd / max)
    o.wait(!ready); o.lit(ready && able)
    o.secs(cd > 0.95 ? Math.ceil(cd) : '')
    if (ready && !o.was) replay(o.n, 'xong')
    o.was = ready
  }
  /** Refused: shake what was asked for, or the bar when the spirit is low. */
  shake(what: 'linh' | 'o') { if (what === 'linh') replay(this.el.querySelector<HTMLElement>('.linh-khi')!, 'lac') }
}
