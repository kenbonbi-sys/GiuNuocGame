/** The thumbs. Left: a stick that appears where it lands; a quick tap goes through to the world underneath. Right: the attack, held for as long as he shall strike. */
import { el } from '../../ui/dom.ts'
import { coin, dial, seal } from '../../ui/paint.ts'
import { WEAPON_ICON, icon } from './icons.ts'
import type { LKit } from './kit.ts'
import type { State, Weapon } from '../core/types.ts'

const R = 50, TAP = 12

export class Stick {
  readonly el: HTMLElement
  private base: HTMLElement
  private knob: HTMLElement
  private kit: LKit
  private id = -1
  private x = 0; private y = 0
  private sx = 0; private sy = 0
  private t = 0
  private moved = false

  constructor(kit: LKit) {
    this.kit = kit
    this.el = el('div', 'l-can')
    this.base = el('div', 'l-can-de', this.el)
    kit.skins.add(this.base, dial(0.4))
    this.knob = el('div', 'l-can-num', this.el, icon('mat'))
    kit.skins.add(this.knob, coin)
    this.el.addEventListener('pointerdown', e => this.down(e))
    this.el.addEventListener('pointermove', e => { if (e.pointerId === this.id) this.move(e) })
    for (const t of ['pointerup', 'pointercancel'] as const) this.el.addEventListener(t, e => { if (e.pointerId === this.id) this.up(e) })
  }

  private down(e: PointerEvent) {
    if (this.id >= 0) return
    e.preventDefault()
    this.id = e.pointerId; this.x = this.sx = e.clientX; this.y = this.sy = e.clientY; this.t = performance.now(); this.moved = false
    this.el.setPointerCapture(e.pointerId)
    this.el.classList.add('cam')
    this.place(0, 0)
  }
  private move(e: PointerEvent) {
    let dx = e.clientX - this.x, dy = e.clientY - this.y
    const d = Math.hypot(dx, dy)
    if (Math.hypot(e.clientX - this.sx, e.clientY - this.sy) > TAP) this.moved = true
    // past the rim the whole stick comes along, so turning back answers at once
    if (d > R) { this.x += dx * (1 - R / d); this.y += dy * (1 - R / d); dx *= R / d; dy *= R / d }
    this.place(dx, dy)
    const l = Math.min(1, d / R)
    this.kit.host.stick(l < 0.16 ? 0 : dx / R, l < 0.16 ? 0 : dy / R)
  }
  private place(dx: number, dy: number) {
    this.base.style.transform = `translate(${this.x}px, ${this.y}px)`
    this.knob.style.transform = `translate(${this.x + dx}px, ${this.y + dy}px)`
  }
  private up(e: PointerEvent) {
    this.drop()
    if (e.type === 'pointerup' && !this.moved && performance.now() - this.t < 400) this.through(e)
  }
  drop() {
    if (this.id < 0) return
    this.id = -1
    this.el.classList.remove('cam')
    this.kit.host.stick(0, 0)
  }
  /** Hand a tap to whatever lies below. */
  private through(e: PointerEvent) {
    this.el.style.pointerEvents = 'none'
    const under = document.elementFromPoint(e.clientX, e.clientY)
    this.el.style.pointerEvents = ''
    const o = { clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, pointerType: e.pointerType, bubbles: true, isPrimary: e.isPrimary }
    under?.dispatchEvent(new PointerEvent('pointerdown', o)); under?.dispatchEvent(new PointerEvent('pointerup', o))
  }
}

export class Trigger {
  readonly el: HTMLElement
  private kit: LKit
  private id = -1
  private weapon: Weapon | null = null
  private art: HTMLElement

  constructor(kit: LKit) {
    this.kit = kit
    this.el = el('div', 'l-o l-danh-nut')
    this.el.setAttribute('role', 'button'); this.el.setAttribute('aria-label', 'Đánh')
    // a red seal, cut round: the one button that may be found without looking
    kit.skins.add(this.el, seal({ inset: 6, line: 2.4, shape: (x, y, w, h) => Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return [x + w / 2 + (Math.cos(a) * w) / 2, y + h / 2 + (Math.sin(a) * h) / 2] }) }))
    this.art = el('span', 'l-o-hinh', this.el)
    this.el.addEventListener('pointerdown', e => {
      e.preventDefault()
      if (this.id >= 0) return
      this.id = e.pointerId; this.el.setPointerCapture(e.pointerId); this.el.classList.add('ngam')
      kit.host.fire(true)
    })
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.el.addEventListener(t, e => { if (e.pointerId === this.id) this.drop() })
  }
  drop() {
    if (this.id < 0) return
    this.id = -1
    this.el.classList.remove('ngam')
    this.kit.host.fire(false)
  }
  update(s: State) { if (s.self.weapon !== this.weapon) { this.weapon = s.self.weapon; this.art.innerHTML = icon(WEAPON_ICON[this.weapon]) } }
}
