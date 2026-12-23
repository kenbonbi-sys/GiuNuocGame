/**
 * The print shop. Every surface of the interface is cut here on canvas, once per size:
 *   day   = giấy điệp, brushed with shell powder, printed with a hand-cut ink block
 *   night = lacquer over cánh gián, with gold lines rubbed until they break
 * Painters draw both dresses at the same size; skin.ts lays the night one over the day one.
 */
import { Rng, TAU, clamp, smooth } from '../core/math.ts'
import { drumFace } from '../render/motif.ts'

export type Ctx = CanvasRenderingContext2D
export type Pt = [number, number]
/** Draws a surface of w x h CSS pixels in both dresses. The origin is the top left of the box; a few pixels outside are allowed. */
export type Painter = (d: Ctx, n: Ctx, w: number, h: number, r: Rng) => void

export const DAY = {
  muc: '#231d18', giay: '#f3e6c8', giay2: '#e6d2a4', son: '#c23a22', sonSam: '#8f2a1b', cham: '#35566e',
  nuoc: '#4a8a9c', nuocNhat: '#a9cbbd', la: '#5f9350', vang: '#e4aa2e', nau: '#8d5530', hong: '#e2917d', dong: '#b97f34',
}
export const DEM = {
  nen: '#170b08', nen2: '#2b120c', canh: '#4a190f', vang: '#ecc063', vangSam: '#8a5a1f', son: '#c9271b', sonSam: '#6b0f0b',
  trung: '#ebe0c4', ngoc: '#1f6a62', ngocSang: '#6ff0d4', nuoc: '#123a3c',
}

export const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h))
  return c
}
export const ctx = (c: HTMLCanvasElement) => c.getContext('2d')!

// ---- tiling noise -----------------------------------------------------------------------------

const N = 256
function lattice(rng: Rng, cells: number) {
  const g = Float32Array.from({ length: cells * cells }, () => rng.next())
  return (x: number, y: number) => {
    const fx = (((x / N) % 1) + 1) % 1 * cells, fy = (((y / N) % 1) + 1) % 1 * cells
    const ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), jx = (ix + 1) % cells, jy = (iy + 1) % cells
    return (g[iy * cells + ix] * (1 - su) + g[iy * cells + jx] * su) * (1 - sv) + (g[jy * cells + ix] * (1 - su) + g[jy * cells + jx] * su) * sv
  }
}
const seeded = new Rng(41)
const n8 = lattice(seeded, 8), n16 = lattice(seeded, 16), n32 = lattice(seeded, 32), n64 = lattice(seeded, 64), n128 = lattice(seeded, 128)
/** Baked once, so that per-pixel loops only look numbers up. */
const bake = (f: (x: number, y: number) => number) => {
  const a = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) a[y * N + x] = f(x, y)
  return (x: number, y: number) => a[((y & 255) << 8) | (x & 255)]
}
/** broad clouds, 0..1, repeats every 256 */
export const clouds = bake((x, y) => n8(x, y) * 0.5 + n16(x, y) * 0.3 + n32(x, y) * 0.2)
/** tooth of the paper, 0..1, repeats every 256 */
export const tooth = bake((x, y) => n32(x, y) * 0.35 + n64(x, y) * 0.35 + n128(x, y) * 0.3)
/** slow wander of a knife, 0..1, repeats every 256 */
export const wander = bake((x, y) => n8(x, y) * 0.6 + n16(x, y) * 0.4)

type Px = (x: number, y: number, o: number[]) => void
function pixels(w: number, h: number, f: Px) {
  const c = canvas(w, h), g = ctx(c), im = g.createImageData(w, h), a = im.data, o = [0, 0, 0, 255]
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    o[3] = 255
    f(x, y, o)
    a[i] = o[0]; a[i + 1] = o[1]; a[i + 2] = o[2]; a[i + 3] = o[3]
  }
  g.putImageData(im, 0, 0)
  return c
}

// ---- materials --------------------------------------------------------------------------------

const MAKE = {
  /** giấy điệp: shell powder laid with a pine-needle brush, side to side */
  giay() {
    const r = new Rng(5)
    return pixels(512, 512, (x, y, o) => {
      const brush = n128(x * 0.045, y * 0.62) * 0.6 + n64(x * 0.09, y * 1.7) * 0.4
      const v = (brush - 0.5) * 15 + (clouds(x * 0.5, y * 0.5) - 0.5) * 10 + (r.next() - 0.5) * 5
      const mica = r.next() < 0.0022 ? 12 : 0
      o[0] = 243 + v + mica; o[1] = 230 + v * 1.02 + mica; o[2] = 200 + v * 1.12 + mica
    })
  },
  /** black lacquer with cockroach-wing brown rising through it, and a pinch of gold dust */
  sonMai() {
    const r = new Rng(6)
    const c = pixels(512, 512, (x, y, o) => {
      const k = smooth(0.5, 0.57, clouds(x * 0.5, y * 0.5 + 40) + (tooth(x, y) - 0.5) * 0.16)
      const deep = smooth(0.62, 0.68, clouds(x * 0.5 + 90, y * 0.5) + (tooth(x, y) - 0.5) * 0.16)
      const v = (r.next() - 0.5) * 3
      o[0] = 22 + k * 15 + deep * 15 + v; o[1] = 11 + k * 5 + deep * 3 + v; o[2] = 8 + k * 2.5 + deep * 1 + v
    })
    const g = ctx(c)
    for (let i = 0; i < 46; i++) {
      g.fillStyle = `rgba(214,158,72,${r.range(0.25, 0.8).toFixed(2)})`
      const s = r.range(0.8, 1.9)
      g.fillRect(r.range(0, 510), r.range(0, 510), s, s)
    }
    return c
  },
  /** gold leaf rubbed back: bright islands, dark seams */
  vang() {
    const r = new Rng(7)
    return pixels(256, 256, (x, y, o) => {
      // leaf comes in small squares; where two overlap it is a shade brighter
      const seam = Math.min(Math.abs(((x + 9) % 64) - 32), Math.abs(((y + 40) % 64) - 32)) < 1.2 ? 0.16 : 0
      const k = clamp(0.36 + 0.64 * smooth(0.3, 0.6, clouds(x, y) * 0.35 + tooth(x, y) * 0.65) + seam + (r.next() - 0.5) * 0.12)
      o[0] = 150 + 98 * k; o[1] = 96 + 102 * k; o[2] = 34 + 72 * k
    })
  },
  /** broken eggshell set in lacquer */
  trung() {
    const r = new Rng(8), C = 20, S = N / C
    const p = Array.from({ length: C * C }, () => [r.next(), r.next(), r.next()])
    return pixels(256, 256, (x, y, o) => {
      const cx = Math.floor(x / S), cy = Math.floor(y / S)
      let d1 = 99, d2 = 99, id = 0
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const q = ((cy + j + C) % C) * C + ((cx + i + C) % C), dx = cx + i + p[q][0] - x / S, dy = cy + j + p[q][1] - y / S, d = dx * dx + dy * dy
        if (d < d1) { d2 = d1; d1 = d; id = q } else if (d < d2) d2 = d
      }
      const seam = smooth(0.05, 0.17, Math.sqrt(d2) - Math.sqrt(d1)), chip = 0.9 + p[id][2] * 0.14
      o[0] = 60 + (236 * chip - 60) * seam; o[1] = 42 + (225 * chip - 42) * seam; o[2] = 30 + (197 * chip - 30) * seam
    })
  },
  /** where a block misses the paper: opaque specks, used to rub ink and gold away */
  hut() {
    const r = new Rng(9)
    return pixels(256, 256, (x, y, o) => {
      const v = tooth(x, y) * 0.62 + clouds(x * 2, y * 2) * 0.28 + r.next() * 0.1
      o[0] = o[1] = o[2] = 0
      o[3] = 255 * smooth(0.60, 0.645, v)
    })
  },
}
export type Tex = keyof typeof MAKE
const made = new Map<Tex, HTMLCanvasElement>()
export function tex(k: Tex) {
  let c = made.get(k)
  if (!c) made.set(k, (c = MAKE[k]()))
  return c
}
/** Fill style: a material at its own pixel size, whatever the context's scale. */
export function mat(g: Ctx, k: Tex, r: Rng, zoom = 1) {
  const t = tex(k), p = g.createPattern(t, 'repeat')!, s = zoom / g.getTransform().a
  p.setTransform(new DOMMatrix().translate(-r.int(0, 255) * s, -r.int(0, 255) * s).scale(s))
  return p
}

// ---- cutting ----------------------------------------------------------------------------------

export function trace(g: Ctx, p: Pt[], close = true) {
  g.moveTo(p[0][0], p[0][1])
  for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1])
  if (close) g.closePath()
}
export function fill(g: Ctx, p: Pt[], style: string | CanvasPattern) {
  g.beginPath(); trace(g, p); g.fillStyle = style; g.fill()
}

/** Follow an outline the way a knife does: straight facets that bow a little, corners that miss by a hair. */
export function knife(corners: Pt[], amp: number, r: Rng, step = 24): Pt[] {
  const c = corners.map(([x, y]): Pt => [x + r.range(-amp, amp) * 0.8, y + r.range(-amp, amp) * 0.8]), out: Pt[] = []
  for (let i = 0; i < c.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
    const n = Math.max(1, Math.round(len / step)), bow = r.range(-amp, amp) * 0.7
    out.push(a)
    for (let k = 1; k < n; k++) {
      const t = (k + r.range(-0.3, 0.3)) / n, o = bow * Math.sin(Math.PI * t) + r.range(-amp, amp) * 0.55
      out.push([a[0] + dx * t - (dy / len) * o, a[1] + dy * t + (dx / len) * o])
    }
  }
  return out
}
export const box = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
/** A strip whose ends are nicked inward, like a paper banner. */
export const banner = (x: number, y: number, w: number, h: number, nick: number): Pt[] =>
  [[x, y], [x + w, y], [x + w - nick, y + h / 2], [x + w, y + h], [x, y + h], [x + nick, y + h / 2]]
/** A box with its corners clipped. */
export const clipped = (x: number, y: number, w: number, h: number, c: number): Pt[] =>
  [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]]

/** The band between two outlines. */
export function band(g: Ctx, outer: Pt[], inner: Pt[], style: string | CanvasPattern) {
  g.beginPath(); trace(g, outer); trace(g, inner); g.fillStyle = style; g.fill('evenodd')
}

/** Rub what was just drawn inside `area` so ink or gold breaks up. */
export function rub(g: Ctx, area: () => void, r: Rng, a = 1, zoom = 1) {
  g.save()
  area()
  g.globalCompositeOperation = 'destination-out'
  g.globalAlpha = a
  g.fillStyle = mat(g, 'hut', r, zoom)
  g.fillRect(-20, -20, 5000, 5000)
  g.restore()
}

/** A gouge: starts as a point, swells, ends as a point. */
export function gouge(g: Ctx, x0: number, y0: number, x1: number, y1: number, w: number) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2
  g.beginPath()
  g.moveTo(x0, y0)
  g.lineTo(x0 + dx * 0.35 + nx, y0 + dy * 0.35 + ny)
  g.lineTo(x1, y1)
  g.lineTo(x0 + dx * 0.45 - nx, y0 + dy * 0.45 - ny)
  g.closePath(); g.fill()
}

/** The drum face as a tintable stamp. */
const faces = new Map<string, HTMLCanvasElement>()
export function face(color: string, birds = true, size = 512) {
  const k = color + birds + size
  let c = faces.get(k)
  if (!c) {
    c = drumFace(size, { birds })
    const g = ctx(c)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'source-in'
    g.fillStyle = color
    g.fillRect(0, 0, size, size)
    faces.set(k, c)
  }
  return c
}

// ---- surfaces ---------------------------------------------------------------------------------

interface SheetOpts {
  /** ink weight in CSS pixels */
  line?: number
  /** a second, thinner line inside, this far in; 0 = none */
  inner?: number
  shape?: (x: number, y: number, w: number, h: number) => Pt[]
  /** flat pigment instead of bare paper / lacquer */
  dayFill?: string
  nightFill?: string
}

/** A sheet of paper that turns to a lacquer board. */
export const sheet = (o: SheetOpts = {}): Painter => (d, n, w, h, r) => {
  const line = o.line ?? 2.6, inner = o.inner ?? 0, shape = o.shape ?? box
  const out = knife(shape(0, 0, w, h), 1.3, r)
  // the block is heavier below and to the right, as if the knife leaned
  const lo = line * 0.72, hi = line * 1.28
  const ink = knife(shape(lo, lo, w - lo - hi, h - lo - hi), 0.75, r)
  fill(d, out, mat(d, 'giay', r))
  if (o.dayFill) { d.save(); d.beginPath(); trace(d, out); d.clip(); d.globalAlpha = 0.92; d.fillStyle = o.dayFill; d.fillRect(-9, -9, w + 18, h + 18); d.restore() }
  band(d, out, ink, DAY.muc)

  fill(n, out, DEM.nen)
  n.save(); n.beginPath(); trace(n, out); n.clip()
  n.fillStyle = o.nightFill ?? mat(n, 'sonMai', r); n.fillRect(-9, -9, w + 18, h + 18)
  n.restore()
  // gold sits just inside a dark lip, so the board keeps its edge over gold ground
  const a = knife(shape(1.5, 1.5, w - 3, h - 3), 0.5, r), g = line * 0.52, b = knife(shape(1.5 + g, 1.5 + g, w - 3 - g * 2, h - 3 - g * 2), 0.45, r)
  band(n, a, b, mat(n, 'vang', r))
  if (inner) {
    const i0 = line + inner, p = knife(shape(i0, i0, w - i0 * 2, h - i0 * 2), 0.6, r), q = knife(shape(i0 + 1, i0 + 1, w - i0 * 2 - 2, h - i0 * 2 - 2), 0.5, r)
    band(d, p, q, DAY.muc)
    n.save(); n.globalAlpha = 0.55; band(n, p, q, mat(n, 'vang', r)); n.restore()
  }
}

/** Flat grounds a picture can be printed on, each with the lacquer it turns into. */
export const GROUND = { hoe: ['#eebf55', '#7d4c12'], ma: ['#b3c67d', '#2f4d27'], nuoc: ['#97c7c2', '#17494b'], hong: ['#e9a386', '#80201a'] } as const
export type Ground = keyof typeof GROUND

/** A small print: a sheet with a block of flat pigment in its upper part (or on its left), pressed a hair out of register, and a cut line under it. */
export const print = (ground: Ground, part: number, side = false): Painter => (d, n, w, h, r) => {
  sheet({ line: 2.3 })(d, n, w, h, r)
  const [day, night] = GROUND[ground], a = side ? box(2.6, 2.6, w * part - 1, h - 6.4) : box(2.6, 2.6, w - 6.4, h * part - 1)
  const s = canvas(d.canvas.width, d.canvas.height), sg = ctx(s)
  sg.setTransform(d.getTransform())
  fill(sg, knife(a, 1.1, r, 15), day)
  rub(sg, () => {}, r, 0.8)
  d.save(); d.setTransform(1, 0, 0, 1, 0, 0); d.globalCompositeOperation = 'multiply'; d.drawImage(s, 0, 0); d.restore()
  fill(n, knife(a, 0.6, r, 15), night)
  n.save(); n.globalAlpha = 0.5; n.globalCompositeOperation = 'multiply'; fill(n, a, mat(n, 'sonMai', r)); n.restore()
  for (const [g, ink] of [[d, DAY.muc], [n, mat(n, 'vang', r)]] as const) {
    g.fillStyle = ink
    side ? gouge(g, w * part + 2, 1, w * part + 3, h - 2, 3.4) : gouge(g, 1, h * part + 2, w - 2, h * part + 3, 3.4)
  }
}

/** Con triện: a red seal pressed a little unevenly, with a carved line inside. */
export const seal = (o: { inset?: number; line?: number; shape?: SheetOpts['shape'] } = {}): Painter => (d, n, w, h, r) => {
  const shape = o.shape ?? box, i = o.inset ?? 5, l = o.line ?? 1.8
  const out = knife(shape(0, 0, w, h), 2, r, 15)
  const p = knife(shape(i, i, w - i * 2, h - i * 2), 0.8, r), q = knife(shape(i + l, i + l, w - (i + l) * 2, h - (i + l) * 2), 0.8, r)
  // paper shows through where the paste was thin
  fill(d, out, mat(d, 'giay', r))
  d.save()
  const s = canvas(d.canvas.width, d.canvas.height), sg = ctx(s)
  sg.setTransform(d.getTransform())
  fill(sg, out, DAY.son)
  band(sg, p, q, '#000')
  sg.save(); sg.globalCompositeOperation = 'destination-out'; band(sg, p, q, '#000'); sg.restore()
  rub(sg, () => {}, r, 0.62)
  d.setTransform(1, 0, 0, 1, 0, 0); d.drawImage(s, 0, 0); d.restore()

  fill(n, out, DEM.nen)
  const lip = knife(shape(1.4, 1.4, w - 2.8, h - 2.8), 0.8, r, 15)
  fill(n, lip, DEM.son)
  n.save(); n.beginPath(); trace(n, lip); n.clip()
  n.globalAlpha = 0.34; n.globalCompositeOperation = 'multiply'
  n.fillStyle = mat(n, 'sonMai', r); n.fillRect(-9, -9, w + 18, h + 18)
  n.restore()
  band(n, p, q, mat(n, 'vang', r))
}

/** Things turned on a wheel: discs, rays and rings of dots, all a little out of true. */
function wheel(w: number, h: number, r: Rng) {
  const R = Math.min(w, h) / 2, cx = w / 2, cy = h / 2
  return {
    disc(g: Ctx, rad: number, style: string | CanvasPattern, wob = 0.006) {
      g.beginPath()
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU, q = rad * R * (1 + r.range(-wob, wob))
        i ? g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q) : g.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q)
      }
      g.closePath(); g.fillStyle = style; g.fill()
    },
    rays(g: Ctx, r0: number, r1: number, style: string | CanvasPattern, n = 14) {
      g.beginPath()
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * TAU - Math.PI / 2, q = (i % 2 ? r0 : r1) * R
        i ? g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q) : g.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q)
      }
      g.closePath(); g.fillStyle = style; g.fill()
    },
    dots(g: Ctx, rad: number, count: number, size: number, style: string | CanvasPattern) {
      g.fillStyle = style
      for (let i = 0; i < count; i++) { const a = (i / count) * TAU; g.beginPath(); g.arc(cx + Math.cos(a) * rad * R, cy + Math.sin(a) * rad * R, size * R, 0, TAU); g.fill() }
    },
  }
}

/** The bronze drum seen from above: engraved rim, sun rays round an empty middle for a number. */
export const dial = (hole = 0.36): Painter => (d, n, w, h, r) => {
  const { disc, rays, dots } = wheel(w, h, r)
  // day: bronze pigment, brown cuts, bare paper in the middle
  disc(d, 1, DAY.muc); disc(d, 0.955, '#dba848')
  disc(d, 0.80, DAY.muc, 0.003); disc(d, 0.775, '#efcf83', 0.003)
  rays(d, hole + 0.03, 0.72, DAY.nau)
  dots(d, 0.725, 14, 0.022, DAY.nau)
  disc(d, hole + 0.055, DAY.muc, 0.004); disc(d, hole, mat(d, 'giay', r), 0.004)
  // night: son red ground, gold lines
  disc(n, 1, DEM.nen); disc(n, 0.965, mat(n, 'vang', r)); disc(n, 0.945, '#24100a')
  disc(n, 0.80, mat(n, 'vang', r), 0.003); disc(n, 0.782, '#4c130c', 0.003)
  rays(n, hole + 0.03, 0.72, mat(n, 'vang', r))
  dots(n, 0.725, 14, 0.02, mat(n, 'vang', r))
  disc(n, hole + 0.05, mat(n, 'vang', r), 0.004); disc(n, hole + 0.018, '#1a0b07', 0.004)
}

/** A bronze boss with a toothed rim: a gift of the gods, or anything else for the thumb. */
export const coin: Painter = (d, n, w, h, r) => {
  const { disc, rays } = wheel(w, h, r), teeth = Math.round(clamp(w / 2.6, 20, 40))
  disc(d, 1, DAY.muc, 0.008); disc(d, 0.93, '#dba848', 0.006)
  rays(d, 0.82, 0.915, DAY.nau, teeth); disc(d, 0.815, DAY.muc, 0.004); disc(d, 0.765, mat(d, 'giay', r), 0.005)
  disc(n, 1, DEM.nen, 0.008); disc(n, 0.955, mat(n, 'vang', r), 0.006); disc(n, 0.925, '#200d08', 0.005)
  rays(n, 0.82, 0.91, mat(n, 'vang', r), teeth); disc(n, 0.815, mat(n, 'vang', r), 0.004); disc(n, 0.782, '#1b0b07', 0.005)
}

/** A key cap: a small block of wood standing on its thick lower edge. */
export const cap: Painter = (d, n, w, h, r) => {
  const out = knife(clipped(0, 0, w, h, 2), 0.5, r), ink = knife(box(1.6, 1.6, w - 3.2, h - 5), 0.4, r)
  fill(d, out, DAY.muc); fill(d, ink, mat(d, 'giay', r))
  fill(n, out, mat(n, 'vang', r)); fill(n, knife(box(1.1, 1.1, w - 2.2, h - 4), 0.3, r), '#241009')
}

// ---- the wavefront ----------------------------------------------------------------------------

export const FRONT = { size: 768, r: 0.4 }
/** A ragged disc (mask) and the burning line round it, for sweeping night across the panels. The line sits at FRONT.r of the width. */
export function wavefront() {
  const S = FRONT.size, edge = (x: number, y: number) => {
    const dx = x - S / 2, dy = y - S / 2, d = Math.hypot(dx, dy)
    return S * FRONT.r + (clouds(x * 0.8, y * 0.8) - 0.5) * 34 + (tooth(x, y) - 0.5) * 13 - d
  }
  const disc = pixels(S, S, (x, y, o) => { o[0] = o[1] = o[2] = 0; o[3] = 255 * smooth(-1.2, 1.2, edge(x, y)) })
  const ring = pixels(S, S, (x, y, o) => {
    const e = edge(x, y), hot = Math.exp(-e * e * 0.16), glow = Math.exp(-Math.abs(e) * 0.16)
    o[0] = 255; o[1] = 120 + 125 * hot; o[2] = 30 + 130 * hot
    o[3] = 255 * clamp(hot + glow * 0.42)
  })
  return { disc, ring }
}

/** Canvas to an object URL usable in CSS. */
export const toUrl = (c: HTMLCanvasElement) => new Promise<string>(done => c.toBlob(b => done(b ? `url(${URL.createObjectURL(b)})` : 'none')))
