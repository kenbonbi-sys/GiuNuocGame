/**
 * Big printed words. A margin of paper, a block of ink with some thickness, and the pigment on top; when the panel
 * turns to lacquer the pigment turns to gold leaf. SVG text, because only there does a thick outline get round corners.
 */
import { Rng } from '../core/math.ts'
import { DAY, canvas, ctx, tex, toUrl } from './paint.ts'
import { el, svg } from './dom.ts'

/** Pigments and the wobble of the knife, shared by every word on the page. */
export function wordShop(root: HTMLElement) {
  const box = el('div', 'xuong', root)
  box.innerHTML = `<svg width="0" height="0" aria-hidden="true"><defs>
    <filter id="gn-dao" x="-4%" y="-12%" width="108%" height="124%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3.6" xChannelSelector="R" yChannelSelector="G"/></filter>
    <pattern id="gn-son" width="256" height="256" patternUnits="userSpaceOnUse"><rect width="256" height="256" fill="${DAY.son}"/></pattern>
    <pattern id="gn-vang" width="256" height="256" patternUnits="userSpaceOnUse"><rect width="256" height="256" fill="#e3b456"/></pattern>
  </defs></svg>`
  const lay = (id: string, c: HTMLCanvasElement) => toUrl(c).then(u => svg('image', { href: u.slice(4, -1), width: 256, height: 256 }, box.querySelector(id)))
  /** the paste misses the paper here and there */
  const son = () => {
    const c = canvas(256, 256), g = ctx(c)
    g.drawImage(tex('hut'), 0, 0)
    g.globalCompositeOperation = 'source-in'; g.fillStyle = '#f0dcb2'; g.fillRect(0, 0, 256, 256)
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = DAY.son; g.fillRect(0, 0, 256, 256)
    return c
  }
  return () => { void lay('#gn-son', son()); void lay('#gn-vang', tex('vang')) }
}

const LAYERS = ['c-giay', 'c-khoi', 'c-muc', 'c-son', 'c-vang']

export class Word {
  readonly el: SVGSVGElement
  private ts: SVGTextElement[]
  private last = ''
  constructor(parent: Element, cls = '', anchor: 'start' | 'middle' = 'middle') {
    this.el = svg('svg', { class: 'chu ' + cls, 'aria-hidden': 'true' }, parent)
    this.ts = LAYERS.map(c => svg('text', { class: c, x: anchor === 'middle' ? '50%' : '.14em', y: '1.12em', 'text-anchor': anchor }, this.el))
  }
  set(v: string) {
    if (v === this.last) return
    this.last = v
    for (const t of this.ts) t.textContent = v
  }
}

/** A few hand-placed numbers for things that should not line up too well. */
export const askew = (seed: number, by: number) => new Rng(seed * 31 + 7).range(-by, by).toFixed(2) + 'deg'
