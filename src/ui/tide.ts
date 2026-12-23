/**
 * Tonight's tide as a small print: the sea over the hours on the left, a cut through the island on the right, five
 * steps high, so the water line shows at a glance which steps go under. By night the hours run and the sea moves.
 */
import { clamp } from '../core/math.ts'
import type { Forecast } from '../core/types.ts'
import { nightScript, tideAt } from '../sim/nights.ts'
import { attr, el, flag, svg } from './dom.ts'

const LOW = -0.5, TOP = 5.7

/** What the sea is doing `t` seconds into the night, and how long until that changes. */
export function tideTurn(f: Forecast, t: number) {
  const k = f.tide
  t = wrap(f, t)
  let i = 1
  while (i < k.length && k[i].t <= t) i++
  if (i >= k.length) return { dir: 0, next: 0, left: 0 }
  const way = (j: number) => Math.sign(k[j].level - k[j - 1].level), dir = way(i)
  for (let j = i; j < k.length; j++) if (way(j) !== dir) return { dir, next: way(j), left: k[j - 1].t - t }
  return { dir, next: 0, left: k[k.length - 1].t - t }
}
/** A boss that outlives the script keeps the last tides coming back. */
function wrap(f: Forecast, t: number) {
  const loop = nightScript(f.night).loop
  return t > f.length && loop !== undefined ? loop + ((t - f.length) % (f.length - loop)) : t
}

export class TideChart {
  readonly el: HTMLElement
  private sv: SVGSVGElement
  private f: Forecast | null = null
  private w = 0
  private h = 0
  private sea: SVGPathElement; private skin: SVGPathElement; private cuts: SVGPathElement
  private rows: SVGPathElement; private steps: SVGPathElement; private over: SVGPathElement
  private past: SVGRectElement; private needle: SVGPathElement; private bead: SVGCircleElement; private pin: SVGPathElement
  private set: Record<'over' | 'past' | 'needle' | 'bead' | 'pin', (v: string) => void>
  private level = LOW
  private live: (v: boolean) => void

  constructor(parent: Element) {
    this.el = el('div', 'trieu', parent)
    this.sv = svg('svg', { 'aria-hidden': 'true' }, this.el)
    const p = (cls: string) => svg('path', { class: cls }, this.sv)
    this.rows = p('t-bac'); this.sea = p('t-nuoc'); this.cuts = p('t-cat'); this.skin = p('t-mat')
    this.past = svg('rect', { class: 't-qua', x: 0, y: 0, height: '100%' }, this.sv)
    this.steps = p('t-dao'); this.over = p('t-ngap'); this.pin = p('t-o')
    this.needle = p('t-kim'); this.bead = svg('circle', { class: 't-kim', r: 4.4 }, this.sv)
    this.set = { over: attr(this.over, 'd'), past: attr(this.past, 'width'), needle: attr(this.needle, 'd'), bead: attr(this.bead, 'transform'), pin: attr(this.pin, 'd') }
    this.live = flag(this.el, 'chay')
    new ResizeObserver(es => {
      const b = es[0].contentRect, w = Math.round(b.width), h = Math.round(b.height)
      if (w && (w !== this.w || h !== this.h)) { this.w = w; this.h = h; this.draw() }
    }).observe(this.el)
  }

  private x(t: number) { return 2 + (t / (this.f?.length || 1)) * (this.w * 0.76 - 3) }
  private y(l: number) { return this.h - 1.5 - ((clamp(l, LOW, TOP) - LOW) / (TOP - LOW)) * (this.h - 4) }

  show(f: Forecast) { if (f !== this.f) { this.f = f; this.draw() } }

  private draw() {
    const f = this.f, { w, h } = this
    if (!f || !w) return
    this.sv.setAttribute('viewBox', `0 0 ${w} ${h}`)
    const pts: [number, number][] = [], n = 90
    for (let i = 0; i <= n; i++) { const t = (i / n) * f.length; pts.push([this.x(t), this.y(tideAt(f.tide, t))]) }
    const line = (dy = 0) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${(y + dy).toFixed(1)}`).join('')
    const end = this.w * 0.76
    this.sea.setAttribute('d', `${line()}V${h}H${pts[0][0]}Z`)
    this.skin.setAttribute('d', line())
    this.cuts.setAttribute('d', line(5) + line(10.5))
    // the island: one step per terrace, highest at the back
    const x0 = w * 0.79, sw = (w - 1.5 - x0) / 6
    let d = `M${x0} ${h}`, r = ''
    for (let l = 0; l <= 5; l++) {
      const y = this.y(l).toFixed(1), x = x0 + sw * l
      d += `V${y}H${(x + sw).toFixed(1)}`
      if (l) r += `M1 ${y}H${end.toFixed(1)}`
    }
    this.steps.setAttribute('d', d + `V${h}Z`)
    this.rows.setAttribute('d', r)
    this.flood(this.level, true)
  }

  /** Water standing against the island. */
  private flood(l: number, force = false) {
    if (!force && Math.abs(l - this.level) < 0.02) return
    this.level = l
    const y = this.y(l), x0 = this.w * 0.79, sw = (this.w - 1.5 - x0) / 6, reach = clamp(Math.ceil(l), 0, 6)
    // the sea stops at the first step that is still dry
    this.set.over(`M${(x0 - 3).toFixed(1)} ${y.toFixed(1)}H${(x0 + sw * reach).toFixed(1)}V${this.h}H${(x0 - 3).toFixed(1)}Z`)
  }

  /** By day: how high it will get, and where the chosen tile stands (null for none). */
  plan(tile: number | null) {
    if (!this.f) return
    this.live(false)
    this.flood(this.f.peak)
    if (tile === null) { this.set.pin(''); return }
    const y = this.y(tile), e = this.w * 0.76
    this.set.pin(`M1 ${y.toFixed(1)}H${e.toFixed(1)}`)
  }
  /** By night: the hour and the sea right now. */
  run(t: number, level: number) {
    if (!this.f) return
    this.live(true)
    this.set.pin('')
    this.flood(level)
    const x = this.x(clamp(wrap(this.f, t), 0, this.f.length)).toFixed(1)
    this.set.past(x)
    this.set.needle(`M${x} 0V${this.h}`)
    this.set.bead(`translate(${x} ${this.y(level).toFixed(1)})`)
  }
}
