/** The name of the game: still plates from logo.ts, the tide moving inside the letters, and the same fire that turns the world. */
import { clamp } from '../core/math.ts'
import { crest, paintLogo, type LogoPlates } from './logo.ts'
import { canvas } from './paint.ts'
import type { Skins } from './skin.ts'

type G = CanvasRenderingContext2D

export class Logo {
  readonly cv = document.createElement('canvas')
  private g = this.cv.getContext('2d')!
  private skins: Skins
  private p: LogoPlates | null = null
  private two: boolean | null = null
  private sea = canvas(1, 1)
  private coat = canvas(1, 1)
  private lip: Record<'day' | 'night', HTMLCanvasElement> | null = null
  /** centre of the screen seen from the top left of the canvas, and CSS pixels per plate pixel */
  private mid = { x: 0, y: 0, k: 1 }
  private busy = false

  constructor(skins: Skins) {
    this.skins = skins
    this.cv.className = 'logo'
    this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', 'Giữ Nước')
    new ResizeObserver(() => this.locate()).observe(this.cv)
  }

  /** Cut the plates for one or two rows. A tenth of a second of work, so it waits for a free moment after the first frame. */
  cut(two: boolean, width: number) {
    if (two === this.two || this.busy) return
    this.busy = true
    setTimeout(() => {
      const p = (this.p = paintLogo(two, two ? width / 1.4 : width / 6))
      this.two = two; this.busy = false
      this.lip ??= { day: crest(false), night: crest(true) }
      for (const c of [this.cv, this.sea, this.coat]) { c.width = p.w; c.height = p.h }
      this.cv.style.aspectRatio = `${p.w} / ${p.h}`
      this.cv.classList.add('xong')
    }, 60)
  }
  private locate() {
    const b = this.cv.getBoundingClientRect()
    if (b.width) this.mid = { x: innerWidth / 2 - b.left, y: innerHeight / 2 - b.top, k: b.width / this.cv.width }
  }

  /** t in seconds, v 0 day .. 1 night */
  draw(t: number, v: number) {
    const p = this.p, g = this.g
    if (!p) return
    const { width: w, height: h } = this.cv, f = this.skins.sweep
    g.clearRect(0, 0, w, h)
    if (!f) { this.dress(g, t, v >= 0.5, v); return }
    // both dresses, cut along the fire
    const s = f.w / this.mid.k, x = this.mid.x / this.mid.k - s / 2, y = this.mid.y / this.mid.k - s / 2, c = this.coat.getContext('2d')!
    this.dress(g, t, false, v)
    g.globalCompositeOperation = 'destination-out'; g.drawImage(f.disc, x, y, s, s); g.globalCompositeOperation = 'source-over'
    c.clearRect(0, 0, w, h)
    this.dress(c, t, true, v)
    c.globalCompositeOperation = 'destination-in'; c.drawImage(f.disc, x, y, s, s); c.globalCompositeOperation = 'source-over'
    g.drawImage(this.coat, 0, 0)
    g.globalCompositeOperation = 'source-atop'; g.drawImage(f.ring, x, y, s, s); g.globalCompositeOperation = 'source-over'
  }

  private dress(g: G, t: number, night: boolean, v: number) {
    const p = this.p!, w = p.w
    g.drawImage(night ? p.night : p.day, 0, 0)
    // the tide inside the letters: higher by night
    const s = this.sea.getContext('2d')!, lip = this.lip![night ? 'night' : 'day'], wave = night ? p.waveNight : p.waveDay
    s.globalCompositeOperation = 'source-over'
    s.clearRect(0, 0, w, p.h)
    p.rows.forEach((r, i) => {
      const deep = r.foot - r.water, k = deep / 150, up = deep * (0.02 + 0.34 * clamp(v) + 0.05 * Math.sin(t * 0.7 + i))
      const top = r.water - up, tw = 512 * k, th = 256 * k, go = (t * 26 * k + i * 90) % tw
      for (let y = top + 14 * k; y < r.foot + 8; y += th) for (let x = -go; x < w; x += tw) s.drawImage(wave, x, y, tw + 0.5, th + 0.5)
      const run = (t * 58 * k + i * 140) % tw
      for (let x = run - tw; x < w; x += tw) s.drawImage(lip, x, top - 26 * k, tw + 0.5, 64 * k)
      if (i < p.rows.length - 1) s.clearRect(0, r.foot + 8, w, p.rows[i + 1].water - deep * 0.5 - r.foot - 8)
    })
    s.globalCompositeOperation = 'destination-in'
    s.drawImage(p.face, 0, 0)
    g.drawImage(this.sea, 0, 0)
  }
}
