/**
 * The guided tour is one light. Everything else goes dark, the light flies to the next thing to press and breathes there,
 * and one short line stands beside it. The eye never has to look for the instruction: it is where the light is.
 */
import { clamp } from '../core/math.ts'
import type { GameState } from '../core/types.ts'
import { el, text } from './dom.ts'
import type { Lit, TourPage } from './host.ts'
import { keycap, type Kit } from './kit.ts'
import { sheet } from './paint.ts'

interface Box { x: number; y: number; w: number; h: number; r: number }

export class Tour {
  readonly el: HTMLElement
  private kit: Kit
  private find: (mark: string) => HTMLElement | null
  private dark: HTMLElement
  private ring: HTMLElement
  private note: HTMLElement
  private say: (v: string) => void
  private more: HTMLElement
  private keys: { n: HTMLElement; set: (v: string) => void }[]
  private page: TourPage | null = null
  private now: Box | null = null
  private dim = 0
  /** how much wider than its goal the light still is: it closes in on every new thing */
  private wide = 0
  private t = 0
  private size = { w: 0, h: 0 }

  constructor(kit: Kit, find: (mark: string) => HTMLElement | null) {
    this.kit = kit; this.find = find
    this.el = el('div', 'tour')
    this.el.hidden = true
    this.dark = el('div', 'man-toi', this.el)
    this.ring = el('div', 'den', this.el)
    for (const n of [this.dark, this.ring]) n.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation()
      if (this.page?.tap) kit.host.tourNext()
      else this.wide = 0.9 // not there: here
    })
    this.note = el('div', 'den-chu', this.el)
    this.note.setAttribute('role', 'status')
    kit.skins.add(this.note, sheet({ line: 2.8 }))
    const row = el('div', 'den-cau', this.note), caps = el('span', 'den-phim', row)
    this.keys = [0, 1, 2, 3].map(() => keycap(kit, caps, '', 'to'))
    this.say = text(el('b', 'fd', row))
    this.more = el('span', 'den-tiep', this.note)
    const skip = el('button', 'den-bo', this.note, 'Bỏ qua hướng dẫn')
    skip.type = 'button'; skip.tabIndex = -1
    skip.addEventListener('click', () => { skip.blur(); kit.host.tourSkip() })
    new ResizeObserver(() => { this.size = { w: this.note.offsetWidth, h: this.note.offsetHeight } }).observe(this.note)
  }

  /** a page that goes on at any press */
  get waits() { return !!this.page?.tap }

  show(p: TourPage | null) {
    const was = this.page
    this.page = p
    if (!p) return
    if (!was || JSON.stringify(was.lit) !== JSON.stringify(p.lit)) this.wide = was ? 0.8 : 1.6
    this.say(p.text)
    this.keys.forEach((k, i) => { const v = this.kit.touch ? undefined : p.keys?.[i]; k.n.hidden = !v; if (v) k.set(v) })
    this.more.hidden = !p.tap
    this.more.textContent = this.kit.touch ? 'Chạm để tiếp' : 'Bấm để tiếp'
  }

  /** Where the light should be, in CSS pixels. */
  private goal(l: Lit, s: GameState): Box | null {
    const { host, w, h } = this.kit
    if (l.mark) {
      const n = this.find(l.mark), b = n?.getBoundingClientRect()
      if (!b?.width) return null
      const round = n!.matches('.o, .mat'), m = round ? 10 : 7
      return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width + m * 2, h: b.height + m * 2, r: round ? (b.width + m * 2) / 2 : 12 }
    }
    const at = (x: number, y: number, z: number, r: number) => { const c = host.project(x, y, z), e = host.project(x + r, y, z); return { x: c.x, y: c.y, r: Math.max(46, Math.hypot(e.x - c.x, e.y - c.y)) } }
    const q = l.at ? at(l.at.x, l.at.y, l.at.z, l.at.r) : null
    if (!l.hero) return q && { x: q.x, y: q.y, w: q.r * 2, h: q.r * 2, r: q.r }
    // the hero, or the hero and the place to go to: the light narrows by itself as they come together
    const a = at(s.hero.x, s.hero.y + 1.4, s.hero.z, 4.2)
    if (!q) return { x: a.x, y: a.y, w: a.r * 2, h: a.r * 2, r: a.r }
    const d = Math.hypot(q.x - a.x, q.y - a.y), R = clamp(d / 2 + Math.max(a.r, q.r), 60, Math.max(w, h) * 0.46)
    return { x: (a.x + q.x) / 2, y: (a.y + q.y) / 2, w: R * 2, h: R * 2, r: R }
  }

  update(s: GameState, dt: number) {
    const p = this.page, g = p && this.goal(p.lit, s), { w: W, h: H } = this.kit
    this.dim += ((g ? p!.dim : 0) - this.dim) * (1 - Math.exp(-dt * 8))
    if (!g && this.dim < 0.01) { if (!this.el.hidden) { this.el.hidden = true; this.now = null } return }
    if (this.el.hidden) this.el.hidden = false
    this.t += dt; this.wide *= Math.exp(-dt * 4.2)
    if (g) {
      const n = (this.now ??= { ...g }), k = 1 - Math.exp(-dt * (p!.lit.hero ? 12 : 8.5))
      for (const f of ['x', 'y', 'w', 'h', 'r'] as const) n[f] += (g[f] - n[f]) * k
    }
    const n = this.now
    if (!n) return
    const z = 1 + this.wide + 0.045 * Math.sin(this.t * 4.4), w = n.w * z, h = n.h * z, r = Math.min(n.r * z, w / 2, h / 2), x = n.x - w / 2, y = n.y - h / 2
    const f = (v: number) => v.toFixed(1)
    this.dark.style.clipPath = `path(evenodd, 'M0 0H${W}V${H}H0ZM${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z')`
    this.dark.style.opacity = f(this.dim * 10) === '0.0' ? '0' : this.dim.toFixed(3)
    this.dark.style.pointerEvents = p && g && (p.block || p.tap) ? 'auto' : 'none'
    const c = this.ring.style
    c.transform = `translate(${f(x)}px, ${f(y)}px)`; c.width = f(w) + 'px'; c.height = f(h) + 'px'; c.borderRadius = f(r) + 'px'
    c.opacity = g ? '1' : '0'; c.pointerEvents = p?.tap ? 'auto' : 'none'

    // the line stands under the light, or over it, or beside it: wherever there is room, always touching
    const a = this.size, gap = 16, cx = clamp(n.x - a.w / 2, 10, Math.max(10, W - a.w - 10)), low = n.y + n.h / 2 + gap, high = n.y - n.h / 2 - gap - a.h
    let X = cx, Y = low
    if (low + a.h > H - 10) {
      if (high > 8) Y = high
      else { X = n.x > W / 2 ? n.x - n.w / 2 - gap - a.w : n.x + n.w / 2 + gap; Y = clamp(n.y - a.h / 2, 10, H - a.h - 10); if (X < 8 || X + a.w > W - 8) { X = cx; Y = H - a.h - 12 } }
    }
    this.note.style.transform = `translate(${f(X)}px, ${f(Y)}px)`
    this.note.style.opacity = g ? '1' : '0'
  }
}
