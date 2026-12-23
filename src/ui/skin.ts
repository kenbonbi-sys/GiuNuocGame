/**
 * Dresses the panels. Each one carries two canvases, paper and lacquer. While night falls or lifts, a ragged disc
 * that grows from the middle of the screen uncovers the lacquer, with a burning line at its rim: the same thing
 * that happens to the world behind. At rest only one canvas is shown and nothing is computed.
 *
 * Colours follow through `--k` (0 paper, 1 lacquer), set per panel as the rim passes it; `.toi` marks a panel that has turned. See base.css.
 */
import { Rng, clamp, smooth } from '../core/math.ts'
import { FRONT, canvas, ctx, toUrl, wavefront, type Painter } from './paint.ts'
import { calm } from './dom.ts'

/** how far a painted edge may stray outside its box */
const PAD = 4

interface Skin {
  el: HTMLElement
  bg: HTMLElement | null
  d: HTMLCanvasElement | null
  n: HTMLCanvasElement | null
  paint: Painter | null
  seed: number
  w: number; h: number; dpr: number
  dist: number; ext: number
  k: number
  /** has a place on the page just now */
  on: boolean
  rim: string
}

export class Skins {
  private list: Skin[] = []
  private by = new Map<Element, Skin>()
  private ro = new ResizeObserver(es => this.resized(es))
  private v = -1
  private top = ''
  private moving = false
  private max = 1000
  private front: { disc: HTMLCanvasElement; ring: HTMLCanvasElement } | null = null
  private seeds = 1

  constructor(private root: HTMLElement) { this.ro.observe(root) }

  /** Dress an element. Without a painter only its colours turn. */
  add(el: HTMLElement, paint: Painter | null, seed = this.seeds++) {
    el.classList.add('sk')
    const s: Skin = { el, bg: null, d: null, n: null, paint, seed, w: 0, h: 0, dpr: 0, dist: 0, ext: 1, k: -1, on: false, rim: '' }
    if (paint) {
      s.bg = document.createElement('span')
      s.bg.className = 'sk-bg'
      s.d = canvas(1, 1); s.n = canvas(1, 1)
      s.d.className = 'sk-d'; s.n.className = 'sk-n'
      s.bg.append(s.d, s.n)
      el.prepend(s.bg)
    }
    this.list.push(s); this.by.set(el, s)
    this.turn(s)
    this.ro.observe(el)
    return el
  }

  /** Same element, other surface. */
  repaint(el: HTMLElement, paint: Painter) {
    const s = this.by.get(el)
    if (!s) return
    s.paint = paint; s.dpr = 0
    this.draw(s)
  }

  private resized(es: ResizeObserverEntry[]) {
    const again: Skin[] = []
    for (const e of es) {
      const s = this.by.get(e.target)
      if (!s?.paint) continue
      const b = e.borderBoxSize[0], w = Math.round(b.inlineSize), h = Math.round(b.blockSize)
      if (w && h && (w !== s.w || h !== s.h)) { s.w = w; s.h = h; again.push(s) }
    }
    this.measure()
    for (const s of again) this.draw(s)
    const dpr = this.dpr()
    for (const s of this.list) if (s.paint && s.w && s.dpr !== dpr) this.draw(s)
  }
  private dpr() { return Math.min(2, window.devicePixelRatio || 1) }

  /** Where each panel lies from the middle of the screen. Called only from the observer, when layout is already done. */
  private measure() {
    const R = this.root.getBoundingClientRect(), mx = R.left + R.width / 2, my = R.top + R.height / 2
    this.max = Math.hypot(R.width, R.height) / 2 * 1.12
    for (const s of this.list) {
      const b = s.el.getBoundingClientRect()
      s.on = b.width > 0
      if (!s.on) continue
      const x = b.left + b.width / 2 - mx, y = b.top + b.height / 2 - my, d = Math.hypot(x, y)
      s.dist = d
      s.ext = d > 1 ? Math.min(b.width / 2 * Math.abs(x / d) + b.height / 2 * Math.abs(y / d), Math.hypot(b.width, b.height) / 2) : b.width / 2
      s.bg?.style.setProperty('--cx', `${(mx - b.left + PAD).toFixed(1)}px`)
      s.bg?.style.setProperty('--cy', `${(my - b.top + PAD).toFixed(1)}px`)
      if (this.moving) this.turn(s)
    }
  }

  private draw(s: Skin) {
    if (!s.paint || !s.d || !s.n || !s.w) return
    const k = (s.dpr = this.dpr()), W = s.w + PAD * 2, H = s.h + PAD * 2
    for (const c of [s.d, s.n]) { c.width = Math.round(W * k); c.height = Math.round(H * k) }
    const d = ctx(s.d), n = ctx(s.n)
    for (const g of [d, n]) { g.setTransform(k, 0, 0, k, PAD * k, PAD * k); g.lineJoin = 'round' }
    s.paint(d, n, s.w, s.h, new Rng(s.seed * 7919 + 3))
  }

  private turn(s: Skin) {
    const v = Math.max(0, this.v)
    let k = v
    if (this.moving && !calm()) k = smooth(Math.max(1, s.dist - s.ext * 0.55), s.dist + s.ext * 0.55, v * this.max)
    k = Math.round(clamp(k) * 25) / 25
    if (k !== s.k) { s.k = k; s.el.style.setProperty('--k', String(k)); s.el.classList.toggle('toi', k >= 0.5) }
  }

  /** 0 day .. 1 night. */
  night(v: number) {
    v = v < 0.004 ? 0 : v > 0.996 ? 1 : v
    if (v === this.v) return
    this.v = v
    const was = this.moving, c = this.root.classList
    this.moving = v > 0 && v < 1
    if (this.moving !== was) {
      if (this.moving) {
        this.makeFront()
        // re-observing fires the callback after the next layout: fresh positions without forcing one
        this.ro.unobserve(this.root); this.ro.observe(this.root)
      }
      c.toggle('chuyen', this.moving)
    }
    // told to each panel and not to the page: a value set at the top would have every single element worked out anew
    if (this.moving) for (const s of this.list) {
      if (!s.on || !s.bg) continue
      // only while the rim runs over it: before that nothing of it has turned, afterwards all of it
      const r = v * this.max, near = Math.hypot(s.w, s.h) / 2 + 70, at = r < s.dist - near ? 0 : r > s.dist + near ? s.dist + near * 2 : r
      const w = `${(at / FRONT.r).toFixed(1)}px`
      if (w !== s.rim) { s.rim = w; s.bg.style.setProperty('--w', w) }
    }
    c.toggle('dem', v >= 0.5)
    const k = (Math.round(v * 12) / 12).toFixed(2)
    if (k !== this.top) { this.top = k; this.root.style.setProperty('--k', k) }
    for (const s of this.list) this.turn(s)
  }

  private makeFront() {
    if (this.front) return this.front
    const f = (this.front = wavefront())
    toUrl(f.disc).then(u => this.root.style.setProperty('--disc', u))
    toUrl(f.ring).then(u => this.root.style.setProperty('--ring', u))
    return f
  }
  /** Paint the wavefront ahead of time so the first dusk does not stutter. */
  warm() { this.makeFront() }
  /** The wavefront for those who draw their own dress: pictures, and their width on the page, centred on the screen. */
  get sweep() { return this.moving ? { ...this.makeFront(), w: (this.v * this.max) / FRONT.r } : null }
}
