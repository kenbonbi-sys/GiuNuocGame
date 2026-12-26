/**
 * LOA THÀNH, cut as one block. "Loa" is the snail, and the citadel was wound like its shell: so the O is the citadel seen
 * from the sky, one wall wound into a coil, and that wall runs on under all the other letters and carries them. In the
 * middle of the coil burns the sacred fire, the only thing that moves. The falling mark over À is the Golden Turtle on
 * her way down to the wall. The bare letters come from Phudu.
 *
 * The way of cutting is that of Giữ Nước (src/ui/logo.ts): silhouettes become distance fields, and every edge, margin and
 * thickness is a threshold on them.
 */
import { Rng, TAU, clamp } from '../../core/math.ts'
import { DAY, canvas, gouge, mat, tooth, wander, type Ctx, type Pt } from '../../ui/paint.ts'

/** The plates are read back pixel by pixel, so they stay off the graphics card. */
const ctx = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!

// ---- silhouettes as distance fields

interface Field { w: number; h: number; d: Float32Array }
const FAR = 60

/** Two sweeps over the plate: each pixel takes the shortest way through its neighbours. */
function spread(f: Float32Array, w: number, h: number) {
  const D = Math.SQRT2
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) f[i] = Math.min(f[i], f[i - 1] + 1, f[i - w] + 1, f[i - w - 1] + D, f[i - w + 1] + D)
  for (let y = h - 2; y > 0; y--) for (let x = w - 2, i = y * w + x; x > 0; x--, i--) f[i] = Math.min(f[i], f[i + 1] + 1, f[i + w] + 1, f[i + w + 1] + D, f[i + w - 1] + D)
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
function thick(f: Field, len: number): Field {
  const d = new Float32Array(f.d)
  for (let left = Math.round(len), step = 1; left > 0; left -= step, step = Math.min(step * 2, left)) {
    const o = Math.round(step * 0.6) + step * f.w
    // bottom to top, so a pixel never reads one already dragged in this round
    for (let i = d.length - 1; i >= o; i--) if (d[i - o] < d[i]) d[i] = d[i - o]
  }
  return { ...f, d }
}
function join(...fs: Field[]): Field {
  const d = new Float32Array(fs[0].d)
  for (const f of fs.slice(1)) for (let i = 0; i < d.length; i++) if (f.d[i] < d[i]) d[i] = f.d[i]
  return { ...fs[0], d }
}
/** Cut along the contour `r` pixels out, with a hand that wanders by `amp` pixels. */
function cut(f: Field, r: number, amp: number) {
  const { w, h, d } = f, c = canvas(w, h), g = ctx(c), im = g.createImageData(w, h), a = im.data
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const q = d[i]
    if (q > r + amp + 1) continue
    a[i * 4 + 3] = q < r - amp - 1 ? 255 : 255 * clamp(r + 0.5 - q - (wander(x, y) - 0.5) * amp - (tooth(x, y) - 0.5) * amp * 0.3)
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

// ---- the shapes

const ellipse = (g: Ctx, x: number, y: number, a: number, b: number, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill() }

/** The Golden Turtle from above, head up, about 100 long, round (0, 0). */
function turtle(g: Ctx) {
  for (const s of [-1, 1]) {
    ellipse(g, s * 34, -24, 19, 9.4, s * -0.72) // arms, thrown forward
    ellipse(g, s * 30, 30, 15, 8, s * 0.8)
  }
  ellipse(g, 0, -47, 12, 15)
  g.beginPath(); g.moveTo(-7, 36); g.lineTo(0, 56); g.lineTo(7, 36); g.fill()
  ellipse(g, 0, 0, 31, 38)
}
/** What is engraved on her: the plates of the shell, the rim, the eyes. */
function shell(g: Ctx) {
  g.lineWidth = 4; g.lineJoin = 'round'
  g.beginPath(); g.ellipse(0, 0, 24, 31, 0, 0, TAU); g.stroke()
  g.lineWidth = 3.4
  g.beginPath()
  const hex = (y: number, q: number) => { for (let i = 0; i <= 6; i++) { const a = (i / 6) * TAU; const x = Math.sin(a) * q, z = y - Math.cos(a) * q * 1.02; i ? g.lineTo(x, z) : g.moveTo(x, z) } }
  hex(-14, 10.4); hex(9, 10.4)
  for (const s of [-1, 1]) for (const [a, b, c, d] of [[9, -19, 19, -21], [9, 4, 23, -2], [9, 14, 20, 19]]) { g.moveTo(s * a, b); g.lineTo(s * c, d) }
  g.stroke()
  for (const s of [-1, 1]) ellipse(g, s * 5.4, -51, 2.7, 2.7)
}

interface Shapes {
  W: number; H: number; U: number
  body: HTMLCanvasElement; wall: HTMLCanvasElement; beast: HTMLCanvasElement
  /** the middle line of the wall, from the heart of the coil outward and on under the letters */
  line: Pt[]
  rows: { top: number; foot: number }[]
  fire: { x: number; y: number; r: number }
  mark: { x: number; y: number }
}
/** thickness of the wall, on the scale of an em of 300 */
const WALL = 25, PITCH = 41, TURNS = 2.6

function shapes(two: boolean, S: number): Shapes {
  const U = S / 300, CAP = 0.704 * S, probe = ctx(canvas(8, 8)), font = `900 ${S}px 'Phudu Variable'`
  probe.font = font
  const ink = (ch: string) => { const m = probe.measureText(ch); return { l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight } }
  const rows = two ? ['LOA', 'THANH'] : ['LOA THANH'], pad = 28 * U, gap = 13 * U, head = (two ? 40 : 112) * U, step = CAP + 142 * U, R = (CAP + 56 * U + WALL * U) / 2
  const placed: { ch: string; l: number; w: number; row: number }[] = []
  const wide = rows.map((row, i) => {
    let x = 0
    for (const ch of row) {
      if (ch === ' ') { x += 84 * U; continue }
      const b = ch === 'O' ? { l: 0, r: R * 2 + WALL * U } : ink(ch)
      placed.push({ ch, l: x, w: b.r - b.l, row: i })
      x += b.r - b.l + gap
    }
    return x - gap
  })
  const W = Math.ceil(Math.max(...wide) + pad * 2 + 10 * U), H = Math.ceil(pad * 2 + head + CAP + (two ? step + 4 * U : WALL * U + 22 * U))
  const make = () => { const c = canvas(W, H), g = ctx(c); g.fillStyle = g.strokeStyle = '#fff'; g.font = font; return { c, g } }
  const body = make(), wall = make(), beast = make()
  let line: Pt[] = [], fire = { x: 0, y: 0, r: 0 }, mark = { x: 0, y: 0 }, a = 0
  for (const q of placed) {
    const foot = pad + head + CAP + q.row * step, l = q.l + (W - 8 * U - wide[q.row]) / 2
    if (q.ch === 'O') {
      // from the fire outward; at the foot of the coil the wall heads right and runs on under the letters
      const cx = l + R + WALL * U / 2, cy = foot + 9 * U + WALL * U / 2 - R, n = 210
      for (let i = 0; i <= n; i++) { const t = i / n, b = Math.PI / 2 + TURNS * TAU * (1 - t), r = R - (1 - t) * TURNS * PITCH * U; line.push([cx + Math.cos(b) * r, cy + Math.sin(b) * r]) }
      const y = cy + R
      line.push([W - pad - 12 * U, y])
      wall.g.lineWidth = WALL * U; wall.g.lineJoin = 'round'; wall.g.lineCap = 'round'
      wall.g.beginPath(); line.forEach(([x, z], i) => (i ? wall.g.lineTo(x, z) : wall.g.moveTo(x, z))); wall.g.stroke()
      wall.g.lineCap = 'butt'; wall.g.beginPath(); wall.g.moveTo(pad + 4 * U, y); wall.g.lineTo(cx, y); wall.g.stroke()
      fire = { x: cx, y: cy, r: R - TURNS * PITCH * U + 4 * U }
      continue
    }
    body.g.fillText(q.ch, l - ink(q.ch).l, foot)
    if (q.ch === 'A' && a++ === 1) {
      mark = { x: l + q.w * 0.5, y: foot - CAP - 58 * U }
      const g = beast.g
      g.save(); g.translate(mark.x, mark.y); g.rotate(-1.02); g.scale(1.2 * U, 1.2 * U); turtle(g); g.restore()
    }
  }
  return { W, H, U, body: body.c, wall: wall.c, beast: beast.c, line, fire, mark, rows: rows.map((_, i) => ({ top: pad + head + i * step, foot: pad + head + CAP + i * step })) }
}

// ---- the plate

const ONG = ['#d7923f', '#c98236', '#e0a34f', '#cf8a3c'], VUA = '#6b3517'

/** Laterite, course by course, with battlements along the top. */
function courses(g: Ctx, W: number, y0: number, y1: number, U: number, r: Rng) {
  const h = 17 * U, m = 21 * U
  g.fillStyle = '#f6e8c8'
  for (let x = -m; x < W; x += m * 1.72) g.fillRect(x - 3.4 * U, y0 - 13.4 * U, m + 6.8 * U, 20 * U)
  g.fillRect(0, y0 - 3.4 * U, W, 10 * U)
  g.fillStyle = VUA; g.fillRect(0, y0, W, y1 - y0)
  for (let x = -m; x < W; x += m * 1.72) { g.fillStyle = ONG[r.int(0, 3)]; g.fillRect(x, y0 - 10 * U, m, 12 * U) }
  for (let y = y0, j = 0; y < y1; y += h, j++) for (let x = -r.range(4, 30) * U; x < W; ) {
    const w = r.range(27, 40) * U
    g.fillStyle = ONG[r.int(0, 3)]
    g.fillRect(x + 1.5 * U, y + (j ? 1.6 * U : -1), w - 3 * U, h - 3.2 * U + (j ? 0 : 2 * U))
    // holes of the stone
    g.fillStyle = VUA
    for (let k = r.int(0, 2); k > 0; k--) g.fillRect(x + r.range(6, 22) * U, y + r.range(4, 11) * U, r.range(2, 4) * U, 2 * U)
    x += w
  }
}
/** The same stone laid along the coil: a seam down the middle, joints left and right of it by turns. */
function coil(g: Ctx, L: Shapes, r: Rng) {
  const { U, line, W, H } = L, far = WALL * U * 0.62
  g.fillStyle = VUA; g.fillRect(0, 0, W, H)
  const lane = (o: number, w: number) => {
    let i = 0, left = r.range(6, 26) * U
    const at = (k: number): Pt => { const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)], q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [line[k][0] - ((b[1] - a[1]) / q) * o, line[k][1] + ((b[0] - a[0]) / q) * o] }
    let p = at(0)
    g.lineWidth = w; g.lineCap = 'butt'
    while (i < line.length - 1) {
      g.strokeStyle = ONG[r.int(0, 3)]
      g.beginPath(); g.moveTo(p[0], p[1])
      let to = left - 3 * U
      while (i < line.length - 1 && to > 0) {
        const q = at(i + 1), d = Math.hypot(q[0] - p[0], q[1] - p[1])
        if (d > to) { p = [p[0] + ((q[0] - p[0]) / d) * to, p[1] + ((q[1] - p[1]) / d) * to]; to = 0 } else { p = q; to -= d; i++ }
        g.lineTo(p[0], p[1])
      }
      g.stroke()
      // the joint
      to = 3 * U
      while (i < line.length - 1 && to > 0) { const q = at(i + 1), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > to) { p = [p[0] + ((q[0] - p[0]) / d) * to, p[1] + ((q[1] - p[1]) / d) * to]; to = 0 } else { p = q; to -= d; i++ } }
      left = r.range(24, 38) * U
    }
  }
  lane(-far / 2 - 1.5 * U, far - 3 * U + 6 * U); lane(far / 2 + 1.5 * U, far - 3 * U + 6 * U)
  // the short piece left of the coil
  const y = line[line.length - 1][1], x1 = L.fire.x
  for (const s of [-1, 1]) for (let x = 0; x < x1; ) { const w = r.range(24, 38) * U; g.fillStyle = ONG[r.int(0, 3)]; g.fillRect(x, s < 0 ? y - far - 1 * U : y + 1.5 * U, w - 3 * U, far - 0.5 * U); x += w }
}

function plate(L: Shapes): HTMLCanvasElement {
  const { W, H, U } = L, out = canvas(W, H), g = ctx(out), r = new Rng(4)
  const F = { body: field(L.body), wall: field(L.wall), beast: field(L.beast) }
  const B = { body: thick(F.body, 10 * U), wall: thick(F.wall, 11 * U), beast: thick(F.beast, 6 * U) }
  const put = (m: HTMLCanvasElement, paint: (g: Ctx) => void) => g.drawImage(tint(m, paint), 0, 0)
  const flat = (style: string) => (q: Ctx) => { q.fillStyle = style; q.fillRect(0, 0, W, H) }
  // light catches the lower side of the block in short parallel gouges
  const side = (feet: number[]) => (q: Ctx) => {
    flat(DAY.muc)(q)
    q.fillStyle = '#c9a36c'
    for (const y of feet) for (let x = 14; x < W - 14; x += r.range(8, 13) * U) gouge(q, x, y + (8 + r.range(-1, 1)) * U, x + 4 * U, y + (17 + r.range(-3, 1)) * U, 2.5 * U)
  }
  // a margin of paper, as when a print is cut out
  put(cut(join(B.body, B.wall, B.beast), 16 * U, 7 * U), q => { q.fillStyle = mat(q, 'giay', r); q.fillRect(0, 0, W, H) })
  put(cut(B.wall, 6.4 * U, 2.6 * U), side([L.line[L.line.length - 1][1] + WALL * U / 2]))
  put(cut(F.wall, 0, 1.6 * U), q => coil(q, L, r))
  put(cut(B.body, 6.6 * U, 2.6 * U), side(L.rows.map(q => q.foot)))
  put(cut(F.body, 0, 1.8 * U), q => {
    flat(DAY.son)(q)
    for (const { top, foot } of L.rows) {
      // a band of the drums engraved in the upper half
      q.fillStyle = '#f6e8c8'
      q.fillRect(0, top + 9 * U, W, 4.6 * U)
      for (let x = -6; x < W; x += 15 * U) { q.beginPath(); q.moveTo(x + 1.4 * U, top + 18 * U); q.lineTo(x + 13.6 * U, top + 18 * U); q.lineTo(x + 7.5 * U, top + 33 * U); q.fill() }
      q.fillRect(0, top + 37 * U, W, 4.6 * U)
      courses(q, W, foot - 84 * U, foot + 20 * U, U, r)
    }
  })
  put(cut(B.beast, 5.4 * U, 1.8 * U), flat(DAY.muc)); put(cut(F.beast, 0, 1.2 * U), flat('#f0b838'))
  g.save(); g.translate(L.mark.x, L.mark.y); g.rotate(-1.02); g.scale(1.2 * U, 1.2 * U); g.strokeStyle = g.fillStyle = '#7a3a12'; shell(g); g.restore()
  // the hearth: a pit in the middle of the coil
  g.fillStyle = DAY.muc; ellipse(g, L.fire.x, L.fire.y, L.fire.r - 6 * U, L.fire.r - 6 * U)
  return out
}

/** One tongue of fire standing on (0, 0), 1 high; `a`, `b` bend it. */
function tongue(g: Ctx, a: number, b: number) {
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(-0.62, 0, -0.5, -0.42, -0.2 + a * 0.5, -0.62)
  g.bezierCurveTo(-0.1 + a, -0.78, 0.02 + a, -0.86, a * 1.6, -1)
  g.bezierCurveTo(0.24 + a, -0.8, 0.3 + b * 0.6, -0.62, 0.34 + b * 0.4, -0.46)
  g.bezierCurveTo(0.56, -0.24, 0.46, 0, 0, 0)
  g.closePath(); g.fill()
}

/** The name of the game with its fire alight. */
export class Logo {
  readonly cv = document.createElement('canvas')
  private g = this.cv.getContext('2d')!
  private still: HTMLCanvasElement | null = null
  private L: Shapes | null = null
  private two: boolean | null = null
  private busy = false

  constructor() {
    this.cv.className = 'mh-logo'
    this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', 'Loa Thành')
  }
  /** Cut the plate for one or two rows, `width` pixels wide. A tenth of a second of work, so it waits for the letters to be there and for a free moment. */
  cut(two: boolean, width: number) {
    if (two === this.two || this.busy) return
    this.busy = true
    const ready = Promise.race([document.fonts.load(`900 60px 'Phudu Variable'`, 'LOATHNH'), new Promise(ok => setTimeout(ok, 2500))])
    void ready.catch(() => {}).then(() => new Promise(ok => setTimeout(ok, 40))).then(() => {
      const L = (this.L = shapes(two, clamp(two ? width / 3.5 : width / 5.6, 150, 420)))
      this.still = plate(L)
      this.two = two; this.busy = false
      this.cv.width = L.W; this.cv.height = L.H
      this.cv.style.aspectRatio = `${L.W} / ${L.H}`
      this.cv.classList.add('xong')
    })
  }
  draw(t: number) {
    const { g, still, L } = this
    if (!still || !L) return
    g.globalCompositeOperation = 'source-over'
    g.clearRect(0, 0, L.W, L.H); g.drawImage(still, 0, 0)
    const { x, y, r } = L.fire, flick = 0.86 + 0.09 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 23.7 + 1)
    // its light on the walls round it
    const q = r * 4.6, glow = g.createRadialGradient(x, y, r * 0.3, x, y, q)
    glow.addColorStop(0, `rgba(255,196,92,${(0.62 * flick).toFixed(3)})`); glow.addColorStop(0.5, `rgba(255,150,50,${(0.2 * flick).toFixed(3)})`); glow.addColorStop(1, 'rgba(255,140,40,0)')
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = glow; g.fillRect(x - q, y - q, q * 2, q * 2)
    g.globalCompositeOperation = 'source-over'
    const lick = (k: number, w: number, col: string, ph: number) => {
      g.save(); g.translate(x, y + r * 0.62); g.scale(r * w, r * k * (0.94 + 0.1 * Math.sin(t * 7.3 + ph))); g.fillStyle = col
      tongue(g, 0.09 * Math.sin(t * 5.1 + ph), 0.12 * Math.sin(t * 6.7 + ph * 2)); g.restore()
    }
    lick(1.86, 1.36, '#d8431f', 0); lick(1.38, 1.0, '#f59b26', 1.3); lick(0.86, 0.6, '#ffe59a', 2.4)
  }
}
