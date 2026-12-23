/** One short line about whatever the mouse rests on, or a finger touches: what it is and what it is for. */
import { clamp } from '../core/math.ts'
import { el, text } from './dom.ts'
import type { Kit } from './kit.ts'
import { sheet } from './paint.ts'

export type Say = () => [name: string, line: string] | null

export class Tips {
  readonly el: HTMLElement
  private kit: Kit
  private name: (v: string) => void
  private line: (v: string) => void
  private on: { n: HTMLElement; say: Say; touch: boolean } | null = null
  private wait = 0
  private left = 0

  constructor(kit: Kit) {
    this.kit = kit
    this.el = el('div', 'chu-thich')
    this.el.hidden = true
    this.el.setAttribute('role', 'tooltip')
    kit.skins.add(this.el, sheet({ line: 2.2 }))
    this.name = text(el('b', 'fd', this.el)); this.line = text(el('span', '', this.el))
  }

  /** `n` explains itself from now on. */
  add(n: HTMLElement, say: Say) {
    n.classList.add('co-chu')
    n.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { this.on = { n, say, touch: false }; this.wait = 0.12 } })
    n.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && this.on?.n === n) this.hide() })
    n.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') { if (this.on?.n === n) this.hide(); return }
      if (this.on?.n === n && !this.el.hidden) { this.hide(); return }
      this.on = { n, say, touch: true }; this.wait = 0; this.left = 3.2
    })
  }
  hide() { this.on = null; this.el.hidden = true }

  update(dt: number) {
    const q = this.on
    if (!q) return
    if ((this.wait -= dt) > 0) return
    if (q.touch && (this.left -= dt) <= 0) { this.hide(); return }
    const v = q.say(), b = q.n.getBoundingClientRect()
    if (!v || !b.width) { this.hide(); return }
    this.name(v[0]); this.line(v[1])
    this.el.hidden = false
    const w = this.el.offsetWidth, h = this.el.offsetHeight, { w: W, h: H } = this.kit, low = b.bottom + 9
    const y = low + h < H - 6 && b.top < H * 0.55 ? low : b.top - h - 9
    this.el.style.transform = `translate(${clamp(b.left + b.width / 2 - w / 2, 8, W - w - 8).toFixed(1)}px, ${Math.max(6, y).toFixed(1)}px)`
  }
}
