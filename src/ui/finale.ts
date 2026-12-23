/** The last contest: the mountain against the flood, beaten out on the drum. */
import { clamp } from '../core/math.ts'
import type { GameState } from '../core/types.ts'
import { attr, cssNum, el, flag, press, replay, svg, text } from './dom.ts'
import { icon } from './icons.ts'
import { keycap, type Kit } from './kit.ts'
import { seal, sheet } from './paint.ts'

const W = 560, H = 132
/** levels to picture height; the flood ends near 14.7 */
const y = (l: number) => H - 6 - clamp(l - 2, 0, 14) * ((H - 16) / 14)
const RIDGE: [number, number][] = [[-150, 0], [-118, 0.3], [-96, 0.22], [-66, 0.58], [-50, 0.5], [-22, 0.95], [0, 1], [18, 0.92], [40, 0.6], [60, 0.68], [92, 0.3], [112, 0.36], [150, 0]]

export class FinaleBoard {
  readonly el: HTMLElement
  readonly call: HTMLButtonElement
  private rock: (v: string) => void
  private cuts: (v: string) => void
  private sea: (v: string) => void
  private crest: (v: string) => void
  private run: (v: number) => void
  private word: (v: string) => void
  private lost: (v: boolean) => void
  private time = 0

  constructor(kit: Kit) {
    const { skins, host } = kit
    this.el = el('div', 'danh')
    this.el.hidden = true
    const b = el('div', 'danh-bang', this.el)
    skins.add(b, sheet({ line: 3, inner: 3.4 }))
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, b)
    this.rock = attr(svg('path', { class: 'f-nui' }, s), 'd'); this.cuts = attr(svg('path', { class: 'f-cat' }, s), 'd')
    this.sea = attr(svg('path', { class: 'f-bien' }, s), 'd'); this.crest = attr(svg('path', { class: 'f-song' }, s), 'd')
    const line = el('div', 'f-gio', b)
    this.run = cssNum(line, '--v', 0.004)
    el('span', '', line, icon('mat'))
    this.word = text(el('span', 'f-loi fd', b))
    this.lost = flag(b, 'chim')
    el('p', 'danh-cau fd', this.el, 'Nước dâng bao nhiêu, núi cao bấy nhiêu')

    this.call = press('danh-goi', this.el, 'Gióng trống', () => host.cmd.strike())
    skins.add(this.call, seal({ inset: 7, line: 2.6 }))
    this.call.insertAdjacentHTML('beforeend', `${icon('trong')}<span class="fd">Gióng trống</span>`)
    keycap(kit, this.call, 'Space', 'to')
  }

  update(s: GameState, dt: number) {
    const f = s.finale, on = !!f && s.phase === 'dem'
    if (this.el.hidden === on) this.el.hidden = !on
    if (!f || !on) return
    this.time += dt
    const top = 5 + f.lift, under = f.water > top, c = W / 2, base = y(2) + 8
    const pts = RIDGE.map(([dx, k]) => `${(c + dx * 1.35).toFixed(1)} ${(base + (y(top) - base) * k).toFixed(1)}`)
    this.rock(`M${pts.join('L')}Z`)
    const at = (i: number, dx: number, k: number) => `${(c + (RIDGE[i][0] + dx) * 1.35).toFixed(1)} ${(base + (y(top) - base) * RIDGE[i][1] * k).toFixed(1)}`
    this.cuts([[6, 8, 9], [5, 6, 14], [3, 8, 10], [9, 6, 10]].map(([i, a, b]) => `M${at(i, a - 4, 0.92)}L${at(i, b, 0.42)}`).join(''))
    const w = y(f.water), n = 14, step = W / n
    let d = `M-20 ${w.toFixed(1)}`
    const o = ((this.time * 26) % step) - step
    for (let i = 0; i < n + 3; i++) d += `${i ? '' : `L${o.toFixed(1)} ${w.toFixed(1)}`}q${step / 4} -7 ${step / 2} 0t${step / 2} 0`
    this.crest(d); this.sea(`${d}V${H}H-20Z`)
    this.run(clamp(f.t))
    this.lost(under)
    this.word(under ? 'Nước ngập đỉnh núi' : f.t < 0.5 ? 'Giữ núi cao hơn nước' : 'Sắp sáng rồi')
  }
  beat() { replay(this.call, 'nhan') }
}
