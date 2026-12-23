/**
 * GIỮ NƯỚC, cut as one block. "Giữ nước" is to keep the country and to hold the water, so the letters do hold it:
 * the tide stands at one level across both words and moves inside them. The bare letters come from Phudu; the marks
 * are drawn here: the tilde is the running S scroll of the drums, the acute is a chim Lạc climbing, the horns curl
 * over like crests.
 *
 * paintLogo() returns still plates; title.ts stacks them with the moving water, once in each dress.
 */
import { Rng, TAU, clamp } from '../core/math.ts'
import { chimLac } from '../render/motif.ts'
import { DAY, DEM, canvas, gouge, mat, tooth, wander, type Ctx } from './paint.ts'

export interface LogoPlates {
  w: number; h: number
  /** everything but the water */
  day: HTMLCanvasElement; night: HTMLCanvasElement
  /** the letter faces, as a mask for the water */
  face: HTMLCanvasElement
  /** tiles, 2:1, repeat sideways */
  waveDay: HTMLCanvasElement; waveNight: HTMLCanvasElement
  /** rows of letters: top of the water and foot of the letters, in plate pixels */
  rows: { water: number; foot: number }[]
}

const NIGHT_SEA = '#0f3235'
/** The plates are read back pixel by pixel, so they stay off the graphics card. */
const ctx = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!

// ---- silhouettes as distance fields: one pass per shape, then any contour at any width is a threshold

interface Field { w: number; h: number; d: Float32Array }
const FAR = 60

/** Two sweeps over the plate: each pixel takes the shortest way through its neighbours. */
function spread(f: Float32Array, w: number, h: number) {
  const D = Math.SQRT2
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
    let v = f[i], q = f[i - 1] + 1
    if (q < v) v = q
    if ((q = f[i - w] + 1) < v) v = q
    if ((q = f[i - w - 1] + D) < v) v = q
    if ((q = f[i - w + 1] + D) < v) v = q
    f[i] = v
  }
  for (let y = h - 2; y > 0; y--) for (let x = w - 2, i = y * w + x; x > 0; x--, i--) {
    let v = f[i], q = f[i + 1] + 1
    if (q < v) v = q
    if ((q = f[i + w] + 1) < v) v = q
    if ((q = f[i + w + 1] + D) < v) v = q
    if ((q = f[i + w - 1] + D) < v) v = q
    f[i] = v
  }
}
/** Signed distance in pixels, negative inside. */
function field(c: HTMLCanvasElement): Field {
  const w = c.width, h = c.height, a = ctx(c).getImageData(0, 0, w, h).data, d = new Float32Array(w * h), inn = new Float32Array(w * h)
  for (let i = 0, j = 3; i < d.length; i++, j += 4) { const v = a[j]; d[i] = v ? 0.5 - v / 255 : FAR; inn[i] = v < 255 ? v / 255 - 0.5 : FAR }
  spread(d, w, h); spread(inn, w, h)
  for (let i = 0; i < d.length; i++) if (d[i] < 0.5) d[i] = -inn[i]
  return { w, h, d }
}
/** Give the shape thickness: drag it down and to the right. */
function sweep(f: Field, len: number): Field {
  const d = new Float32Array(f.d)
  for (let left = Math.round(len), step = 1; left > 0; left -= step, step = Math.min(step * 2, left)) {
    const o = Math.round(step * 0.6) + step * f.w
    // bottom to top, so a pixel never reads one already dragged in this round
    for (let i = d.length - 1; i >= o; i--) if (d[i - o] < d[i]) d[i] = d[i - o]
  }
  return { ...f, d }
}
const join = (...fs: Field[]): Field => {
  const d = new Float32Array(fs[0].d)
  for (const f of fs.slice(1)) { const e = f.d; for (let i = 0; i < d.length; i++) if (e[i] < d[i]) d[i] = e[i] }
  return { ...fs[0], d }
}
/** Cut along the contour `r` pixels out, with a hand that wanders by `amp` pixels. `inner` leaves only the band above that radius. */
function cut(f: Field, r: number, amp: number, inner = -1e9) {
  const { w, h, d } = f, c = canvas(w, h), g = ctx(c), im = g.createImageData(w, h), a = im.data, hi = r + amp + 1, lo = r - amp - 1
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const q = d[i]
    if (q > hi || q < inner - amp - 1) continue
    if (q < lo && q > inner + amp + 1) { a[i * 4 + 3] = 255; continue }
    const o = q + (wander(x, y) - 0.5) * amp + (tooth(x, y) - 0.5) * amp * 0.3
    a[i * 4 + 3] = 255 * clamp(r + 0.5 - o) * clamp(o - inner + 0.5)
  }
  g.putImageData(im, 0, 0)
  return c
}
/** Colour a silhouette; `paint` covers the whole plate and is trimmed to it. */
function tint(m: HTMLCanvasElement, paint: (g: Ctx) => void) {
  const p = canvas(m.width, m.height), g = ctx(p)
  paint(g)
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(m, 0, 0)
  return p
}

/** A stroke of changing width along points. */
function brush(g: Ctx, pts: [number, number][], w: (t: number) => number) {
  const L: [number, number][] = [], R: [number, number][] = []
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, q = w(i / (pts.length - 1)) / 2
    L.push([p[0] - (dy / l) * q, p[1] + (dx / l) * q]); R.unshift([p[0] + (dy / l) * q, p[1] - (dx / l) * q])
  })
  g.beginPath()
  ;[...L, ...R].forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
  g.closePath(); g.fill()
}

/** Tilde: the S scroll of the drum bands, lying on its side. */
function tilde(g: Ctx, cx: number, cy: number, w: number) {
  const R = w / 4, half: [number, number][] = [], n = 46, turn = Math.PI * 2.5
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = t * turn, r = R * (1 - 0.84 * t ** 1.15)
    half.push([-R + r * Math.cos(a), -r * Math.sin(a) * 0.86])
  }
  const all: [number, number][] = [...half.slice().reverse(), ...half.slice(1).map(([x, y]): [number, number] => [-x, -y])]
  g.save(); g.translate(cx, cy); g.rotate(-0.1)
  brush(g, all, t => w * (0.055 + 0.08 * Math.sin(Math.PI * t) ** 1.3))
  for (const s of [-1, 1]) { const q = half[n]; g.beginPath(); g.arc(q[0] * -s, q[1] * -s, w * 0.038, 0, TAU); g.fill() }
  g.restore()
}

/** Horn of Ư and Ơ: a crest that leaves the shoulder and curls over. x, y = where it leaves. */
function horn(g: Ctx, x: number, y: number, U: number) {
  g.save(); g.translate(x, y); g.scale(U, U)
  g.beginPath()
  g.moveTo(-24, 6)
  g.bezierCurveTo(4, 10, 22, -4, 23, -26)
  g.bezierCurveTo(24, -42, 10, -45, 8, -33)
  g.bezierCurveTo(1, -49, 16, -66, 35, -60)
  g.bezierCurveTo(60, -52, 60, -6, 33, 18)
  g.bezierCurveTo(16, 33, -6, 40, -24, 40)
  g.closePath(); g.fill()
  g.restore()
}

/** The silhouettes: letters, horns, scroll, bird. S is the size of the em in pixels. */
function shapes(two: boolean, S: number) {
  const U = S / 300, CAP = 0.704 * S // the marks were drawn on a 300 em
  const probe = ctx(canvas(8, 8)), font = `900 ${S}px 'Phudu Variable'`
  probe.font = font
  const ink = (ch: string) => { const m = probe.measureText(ch); return { l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight } }
  const rows = two ? ['GIU', 'NUOC'] : ['GIU NUOC'], pad = 30 * U, gap = 15 * U, head = 164 * U, step = CAP + 182 * U
  const placed: { ch: string; l: number; w: number; row: number }[] = [], width = rows.map((row, i) => {
    let x = 0
    for (const ch of row) {
      if (ch === ' ') { x += 76 * U; continue }
      const b = ink(ch), w = b.r - b.l
      placed.push({ ch, l: x, w, row: i })
      // the horn of Ư needs elbow room before the next letter
      x += w + gap + (ch === 'U' && row.endsWith('C') ? 36 * U : 0)
    }
    return x - gap
  })
  const W = Math.ceil(Math.max(...width) + pad * 2 + 10 * U), H = Math.ceil(pad * 2 + head + CAP + (rows.length - 1) * step + 12 * U)
  const make = () => { const c = canvas(W, H), g = ctx(c); g.fillStyle = '#fff'; g.font = font; return { c, g } }
  const body = make(), horns = make(), scroll = make(), bird = make()
  placed.forEach((q, i) => {
    const base = pad + head + CAP + q.row * step, t = base - CAP, l = q.l + (W - 8 * U - width[q.row]) / 2, r = l + q.w, second = two ? q.row > 0 : i > 2
    body.g.fillText(q.ch, l - ink(q.ch).l, base)
    if (q.ch === 'U') { horn(horns.g, r - 4 * U, t + 12 * U, U); if (!second) tilde(scroll.g, l + q.w * 0.42, t - 66 * U, q.w * 1.1) }
    if (q.ch === 'O') {
      horn(horns.g, r - 24 * U, t + 32 * U, U)
      const g = bird.g
      g.save(); g.translate(l + q.w * 0.48, t - 84 * U); g.rotate(-0.46); g.scale(0.94 * U, 0.94 * U); g.translate(-112, -56); chimLac(g); g.restore()
    }
  })
  return {
    W, H, U, body: body.c, horns: horns.c, scroll: scroll.c, bird: bird.c,
    rows: rows.map((_, i) => ({ top: pad + head + i * step, foot: pad + head + CAP + i * step, water: pad + head + i * step + CAP * 0.56 })),
  }
}
type Shapes = ReturnType<typeof shapes>
type Fields = Record<'body' | 'horns' | 'scroll' | 'bird', Field>

/** One dress of the lettering, water left flat. */
function plate(L: Shapes, F: Fields, B: Fields, all: Field, night: boolean) {
  const { W, H, U } = L, out = canvas(W, H), g = ctx(out), r = new Rng(night ? 5 : 4)
  const put = (m: HTMLCanvasElement, paint: (g: Ctx) => void) => g.drawImage(tint(m, paint), 0, 0)
  const flat = (style: string) => (q: Ctx) => { q.fillStyle = style; q.fillRect(0, 0, W, H) }
  const stuff = (k: Parameters<typeof mat>[1]) => (q: Ctx) => { q.fillStyle = mat(q, k, r); q.fillRect(0, 0, W, H) }
  const ink = night ? '#120604' : DAY.muc, sea = night ? stuff('trung') : flat(DAY.nuoc)
  // light catches the lower side of the block in short parallel gouges
  const side = (style: string, w: number) => (q: Ctx) => {
    flat(night ? '#5a110b' : ink)(q)
    q.fillStyle = style
    for (const { foot } of L.rows) for (let x = 14; x < W - 14; x += r.range(8, 13) * U) gouge(q, x, foot + (8 + r.range(-1, 1)) * U, x + 4 * U, foot + (17 + r.range(-3, 1)) * U, w * U)
  }

  if (night) {
    put(cut(all, 13 * U, 4 * U), flat('#120604'))
    const rim = canvas(W, H), q = ctx(rim)
    q.drawImage(tint(cut(all, 11.6 * U, 4 * U, 9.6 * U), stuff('vang')), 0, 0)
    q.globalCompositeOperation = 'destination-out'; q.globalAlpha = 0.7; q.fillStyle = mat(q, 'hut', r); q.fillRect(0, 0, W, H)
    g.drawImage(rim, 0, 0)
  } else put(cut(all, 17 * U, 7 * U), stuff('giay')) // a margin of paper, as when a print is cut out

  // the horns rise from behind the shoulders of the letters
  put(cut(B.horns, 6 * U, 2.4 * U), flat(ink)); put(cut(F.horns, 0, 1.6 * U), sea)
  put(cut(B.body, 7 * U, 2.6 * U), side(night ? '#c99440' : '#c9a36c', night ? 1.9 : 2.5))
  if (night) put(cut(F.body, 6 * U, 2 * U), flat(ink))
  put(cut(F.body, 0, 1.8 * U), q => {
    (night ? stuff('vang') : flat(DAY.son))(q)
    const line = night ? '#3a0f08' : '#f6e8c8'
    for (const { top, foot, water } of L.rows) {
      // drum bands engraved in the upper half
      q.fillStyle = line
      q.fillRect(0, top + 9 * U, W, 4.6 * U)
      for (let x = -6; x < W; x += 15 * U) { q.beginPath(); q.moveTo(x + 1.4 * U, top + 18 * U); q.lineTo(x + 13.6 * U, top + 18 * U); q.lineTo(x + 7.5 * U, top + 33 * U); q.fill() }
      q.fillRect(0, top + 37 * U, W, 4.6 * U)
      q.fillStyle = night ? NIGHT_SEA : DAY.nuoc
      q.fillRect(0, water, W, foot - water + 20)
    }
  })
  // scroll and bird lie in front, as blocks of their own
  put(cut(B.scroll, 5.8 * U, 2 * U), flat(ink)); put(cut(F.scroll, 0, 1.4 * U), sea)
  put(cut(B.bird, 5 * U, 1.6 * U), flat(ink)); put(L.bird, flat(night ? '#e8452c' : DAY.vang))
  return out
}

/** Three-stroke wave cuts, the way the sea of the game is carved. Repeats sideways and downward. */
function waves(ground: string | null, light: string, thin: string) {
  const w = 512, h = 256, c = canvas(w, h), g = ctx(c), r = new Rng(12)
  if (ground) { g.fillStyle = ground; g.fillRect(0, 0, w, h) }
  const rows = 6
  for (let j = 0; j < rows; j++) {
    const y0 = (j + 0.5) * (h / rows), ph = r.range(0, TAU)
    for (let x = r.range(0, 60); x < w - 20; ) {
      const len = r.range(70, 150)
      for (let k = 0; k < 3; k++) {
        const a = x + k * 7, b = x + len - k * 9, pts: [number, number][] = []
        for (let i = 0; i <= 22; i++) { const px = a + ((b - a) * i) / 22; pts.push([px, y0 + k * 9 - 9 + Math.sin((px / w) * TAU * 7 + ph) * 4.2]) }
        g.fillStyle = k === 0 ? light : thin
        for (const ox of [0, -w]) { g.save(); g.translate(ox, 0); brush(g, pts, t => (k === 0 ? 4.4 : 3) * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.5); g.restore() }
      }
      x += len + r.range(12, 46)
    }
  }
  return c
}

/** `size` is the em in pixels: about a sixth of the width the lettering will fill on one row. */
export function paintLogo(two: boolean, size = 280): LogoPlates {
  const L = shapes(two, clamp(size, 180, 420)), U = L.U
  const F: Fields = { body: field(L.body), horns: field(L.horns), scroll: field(L.scroll), bird: field(L.bird) }
  // every shape is a block with thickness
  const B: Fields = { body: sweep(F.body, 11 * U), horns: sweep(F.horns, 7 * U), scroll: sweep(F.scroll, 6 * U), bird: sweep(F.bird, 5 * U) }
  const all = join(B.body, B.horns, B.scroll, B.bird)
  return {
    w: L.W, h: L.H, face: cut(F.body, 0, 1.8 * U),
    day: plate(L, F, B, all, false), night: plate(L, F, B, all, true),
    waveDay: waves(DAY.nuoc, '#f6ecd0', '#a9d0c8'), waveNight: waves(NIGHT_SEA, '#f0c873', '#9a7434'),
    rows: L.rows.map(q => ({ water: q.water, foot: q.foot })),
  }
}

/** The lip of the water: a running crest with foam. Transparent above. Repeats sideways. */
export function crest(night: boolean) {
  const w = 512, h = 64, c = canvas(w, h), g = ctx(c), r = new Rng(3)
  const y = (x: number, o = 0) => 30 + o + Math.sin((x / w) * TAU * 3) * 7 + Math.sin((x / w) * TAU * 7 + 1) * 2.6
  const under = (o: number) => { g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 4) g.lineTo(x, y(x, o)); g.lineTo(w, h); g.closePath(); g.fill() }
  g.fillStyle = night ? '#120604' : DAY.muc; under(-5)
  if (night) g.fillStyle = mat(g, 'trung', r); else g.fillStyle = '#fbf3dc'
  under(0)
  g.fillStyle = night ? NIGHT_SEA : DAY.nuoc; under(10)
  g.fillStyle = night ? DEM.vang : '#f6ecd0'
  for (let x = 6; x < w - 10; x += r.range(26, 44)) gouge(g, x, y(x, 20), x + 20, y(x + 20, 20), 3)
  return c
}
