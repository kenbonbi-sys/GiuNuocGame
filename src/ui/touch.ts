/** The left thumb: a stick that appears where it lands. A quick tap goes through to the world underneath. */
import { el } from './dom.ts'
import { icon } from './icons.ts'
import type { Kit } from './kit.ts'
import { coin, dial } from './paint.ts'

const R = 50, TAP = 12

export class Stick {
  readonly el: HTMLElement
  private base: HTMLElement
  private knob: HTMLElement
  private kit: Kit
  private id = -1
  private x = 0; private y = 0
  private sx = 0; private sy = 0
  private t = 0
  private moved = false

  constructor(kit: Kit) {
    this.kit = kit
    this.el = el('div', 'can')
    this.base = el('div', 'can-de', this.el)
    kit.skins.add(this.base, dial(0.4))
    this.knob = el('div', 'can-num', this.el, icon('mat'))
    kit.skins.add(this.knob, coin)
    this.el.addEventListener('pointerdown', e => this.down(e))
    this.el.addEventListener('pointermove', e => { if (e.pointerId === this.id) this.move(e) })
    for (const t of ['pointerup', 'pointercancel'] as const) this.el.addEventListener(t, e => { if (e.pointerId === this.id) this.up(e) })
  }

  private down(e: PointerEvent) {
    if (this.id >= 0) return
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
