/** "E: Chặt tre". A key and a word over whatever the hero can work on right now; under a thumb it is a button. */
import { el, flag, text } from './dom.ts'
import { icon, type IconName } from './icons.ts'
import { keycap, type Kit } from './kit.ts'
import { coin, sheet } from './paint.ts'

const ART: Record<string, IconName> = { tre: 'tre', da: 'da', dong: 'dong', nha: 'bua' }

export class Prompt {
  readonly el: HTMLElement
  /** the thumb's own button, beside the horse */
  readonly thumb: HTMLElement
  private kit: Kit
  private say: (v: string) => void
  private on: (v: boolean) => void
  private art = ''

  constructor(kit: Kit) {
    this.kit = kit
    this.el = el('div', 'goi-y')
    kit.skins.add(this.el, sheet({ line: 2.2 }))
    keycap(kit, this.el, 'E')
    this.say = text(el('span', 'fd', this.el))
    this.on = flag(this.el, 'hien')
    this.thumb = el('div', 'o o-nhat')
    this.thumb.setAttribute('role', 'button')
    kit.skins.add(this.thumb, coin)
    this.thumb.hidden = true
    for (const n of [this.el, this.thumb]) n.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); kit.host.use() })
  }

  update() {
    const q = this.kit.host.near()
    this.on(!!q)
    if (this.thumb.hidden === !!q) this.thumb.hidden = !q
    if (!q) return
    const p = this.kit.host.project(q.x, q.y, q.z)
    this.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`
    this.say(q.say)
    if (this.art !== q.kind) {
      this.art = q.kind
      this.thumb.querySelector('.ic')?.remove(); this.thumb.insertAdjacentHTML('beforeend', icon(ART[q.kind]))
      this.thumb.setAttribute('aria-label', q.say)
    }
  }
}
