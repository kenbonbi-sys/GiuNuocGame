/**
 * Đông Sơn drum motifs, drawn once to canvas and used as masks (white = engraved line).
 * Rows of the band atlas, each tileable left to right:
 *   0 chim Lạc   1 hươu   2 thuyền   3 người múa   4 vòng tròn tiếp tuyến   5 răng cưa   6 sóng chữ S   7 vạch lược
 */
type Ctx = CanvasRenderingContext2D
const TAU = Math.PI * 2
export const BAND_ROWS = 8
export const BAND_ASPECT = 16 // one row is 16 times as long as it is tall

const make = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return c
}
const poly = (g: Ctx, p: number[], fill = true) => {
  g.beginPath()
  for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1])
  g.closePath()
  fill ? g.fill() : g.stroke()
}
const cut = (g: Ctx, f: () => void) => {
  g.save(); g.globalCompositeOperation = 'destination-out'; f(); g.restore()
}

/** Chim Lạc in a 220 x 110 box, flying right. */
export function chimLac(g: Ctx) {
  g.save()
  g.lineJoin = 'round'
  // long fan tail
  poly(g, [92, 54, 20, 34, 0, 56, 20, 80, 92, 70])
  // wings: broad blades, one swept up and back, one down and back
  poly(g, [134, 54, 88, 58, 36, 4, 58, 0, 92, 8])
  poly(g, [128, 66, 84, 66, 38, 106, 60, 110, 92, 102])
  // body running into a long neck
  g.beginPath()
  g.moveTo(80, 62)
  g.bezierCurveTo(92, 44, 122, 46, 150, 40)
  g.lineTo(160, 56)
  g.bezierCurveTo(140, 68, 116, 84, 80, 62)
  g.fill()
  // head and the long beak
  g.beginPath(); g.arc(158, 46, 13, 0, TAU); g.fill()
  poly(g, [163, 34, 220, 51, 220, 55, 162, 59])
  // crest streaming back from the head
  g.beginPath()
  g.moveTo(160, 33)
  g.bezierCurveTo(146, 14, 124, 10, 104, 14)
  g.bezierCurveTo(122, 20, 134, 28, 146, 44)
  g.fill()
  cut(g, () => {
    g.strokeStyle = '#000'
    g.beginPath(); g.arc(159, 45, 5, 0, TAU); g.fill()
    g.lineWidth = 3.6
    // tail and wing feathers
    for (const y of [45, 56.5, 68]) { g.beginPath(); g.moveTo(74, 62 + (y - 56.5) * 0.35); g.lineTo(8, y); g.stroke() }
    for (let i = 0; i < 4; i++) {
      const x = 50 + i * 15
      g.beginPath(); g.moveTo(x + 6, 10 + i * 9); g.lineTo(x + 34, 12 + i * 8); g.stroke()
      g.beginPath(); g.moveTo(x + 6, 100 - i * 8); g.lineTo(x + 34, 98 - i * 7); g.stroke()
    }
    g.lineWidth = 3
    g.beginPath(); g.moveTo(170, 49); g.lineTo(214, 53); g.stroke()
  })
  g.restore()
}

/** Stag in a 130 x 110 box, walking right. */
export function huou(g: Ctx) {
  g.beginPath()
  g.moveTo(14, 56)
  g.bezierCurveTo(30, 42, 70, 50, 84, 44)
  g.bezierCurveTo(92, 38, 96, 28, 102, 24)
  g.lineTo(120, 34); g.lineTo(108, 40)
  g.bezierCurveTo(104, 54, 98, 66, 84, 70)
  g.bezierCurveTo(60, 76, 34, 74, 20, 70)
  g.closePath(); g.fill()
  g.lineWidth = 6; g.lineCap = 'round'
  for (const [x, dx] of [[24, -6], [36, 4], [76, -2], [88, 8]]) {
    g.beginPath(); g.moveTo(x, 66); g.lineTo(x + dx, 88); g.lineTo(x + dx - 3, 108); g.stroke()
  }
  g.lineWidth = 4
  g.beginPath(); g.moveTo(101, 25); g.bezierCurveTo(92, 12, 88, 8, 78, 6)
  g.moveTo(96, 15); g.lineTo(92, 2); g.moveTo(104, 23); g.bezierCurveTo(108, 12, 110, 8, 118, 2)
  g.moveTo(14, 57); g.lineTo(4, 50); g.stroke()
  cut(g, () => {
    g.beginPath(); g.arc(108, 32, 2.4, 0, TAU); g.fill()
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(30 + i * 10, 60 + (i % 2) * 4 - 3, 2.6, 0, TAU); g.fill() }
  })
}

/** Dancer with a tall feather crown, 60 x 120 box. */
export function nguoiMua(g: Ctx, spear = true) {
  g.save()
  g.lineCap = 'round'
  // crown
  g.lineWidth = 3.4
  for (let i = -3; i <= 3; i++) {
    g.beginPath(); g.moveTo(28, 34); g.quadraticCurveTo(26 + i * 5, 18, 22 + i * 7.5, 1 + Math.abs(i) * 2.2); g.stroke()
  }
  g.beginPath(); g.arc(30, 38, 7, 0, TAU); g.fill()
  // body, split kilt
  poly(g, [24, 46, 37, 46, 40, 72, 52, 96, 40, 94, 31, 78, 20, 96, 8, 92, 23, 70])
  g.lineWidth = 5
  g.beginPath(); g.moveTo(34, 82); g.lineTo(42, 104); g.lineTo(38, 119); g.moveTo(26, 82); g.lineTo(16, 102); g.lineTo(20, 119); g.stroke()
  g.beginPath(); g.moveTo(36, 52); g.lineTo(52, 60); g.moveTo(25, 52); g.lineTo(10, 58); g.lineTo(4, 46); g.stroke()
  if (spear) {
    g.lineWidth = 3; g.beginPath(); g.moveTo(53, 14); g.lineTo(53, 110); g.stroke()
    poly(g, [53, 0, 58, 16, 48, 16])
  }
  g.restore()
}

/** War canoe in a 330 x 120 box. */
export function thuyen(g: Ctx) {
  g.beginPath()
  g.moveTo(0, 34)
  g.bezierCurveTo(22, 40, 30, 72, 52, 80)
  g.lineTo(276, 80)
  g.bezierCurveTo(300, 72, 304, 44, 330, 26)
  g.bezierCurveTo(322, 60, 314, 104, 270, 112)
  g.lineTo(64, 112)
  g.bezierCurveTo(22, 106, 14, 66, 0, 34)
  g.fill()
  g.beginPath(); g.arc(318, 30, 9, 0, TAU); g.fill()
  poly(g, [322, 22, 330, 6, 330, 34])
  cut(g, () => {
    g.lineWidth = 3.4
    g.beginPath(); g.moveTo(52, 92); g.lineTo(276, 92); g.stroke()
    for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(66 + i * 15, 98); g.lineTo(72 + i * 15, 106); g.stroke() }
    g.beginPath(); g.arc(319, 29, 3, 0, TAU); g.fill()
  })
  for (const [x, s] of [[70, true], [118, false], [170, true], [222, false]] as const) {
    g.save(); g.translate(x, 2); g.scale(0.72, 0.68); nguoiMua(g, s); g.restore()
  }
}

/** All bands in one canvas. White on transparent black. */
export function bandAtlas(rowH = 128) {
  const W = rowH * BAND_ASPECT, c = make(W, rowH * BAND_ROWS), g = c.getContext('2d')!
  g.fillStyle = g.strokeStyle = '#fff'
  const row = (i: number, n: number, bw: number, bh: number, draw: (k: number) => void, pad = 8) => {
    const step = W / n, s = Math.min((rowH - pad * 2) / bh, (step * 0.94) / bw)
    for (let k = 0; k < n; k++) {
      g.save()
      g.translate(step * (k + 0.5) - (bw * s) / 2, rowH * i + (rowH - bh * s) / 2)
      g.scale(s, s)
      draw(k)
      g.restore()
    }
  }
  row(0, 7, 220, 110, () => chimLac(g), 4)
  row(1, 12, 130, 110, () => huou(g))
  row(2, 5, 330, 120, () => thuyen(g), 6)
  row(3, 22, 60, 120, k => nguoiMua(g, k % 2 === 0), 4)
  // 4: ringed dots joined by tangents
  {
    const n = 20, st = W / n, y = rowH * 4.5
    g.lineWidth = 7
    for (let k = 0; k < n; k++) {
      const x = st * (k + 0.5)
      g.beginPath(); g.arc(x, y, rowH * 0.27, 0, TAU); g.stroke()
      g.beginPath(); g.arc(x, y, rowH * 0.1, 0, TAU); g.fill()
      g.beginPath(); g.moveTo(x + rowH * 0.12, y - rowH * 0.25); g.lineTo(x + st - rowH * 0.12, y + rowH * 0.25); g.stroke()
    }
  }
  // 5: saw teeth, both edges
  {
    const n = 48, st = W / n, y0 = rowH * 5 + 8, y1 = rowH * 6 - 8
    for (let k = 0; k < n; k++) {
      poly(g, [k * st + 2, y0, (k + 1) * st - 2, y0, (k + 0.5) * st, y0 + rowH * 0.4])
      poly(g, [(k + 0.5) * st + 2, y1, (k + 1.5) * st - 2, y1, (k + 1) * st, y1 - rowH * 0.4])
    }
  }
  // 6: running S scrolls
  {
    const n = 16, st = W / n, y = rowH * 6.5
    g.lineWidth = 8; g.lineCap = 'round'
    for (let k = 0; k < n; k++) {
      const x = st * (k + 0.5)
      g.beginPath()
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, a = -t * 7.5, r = rowH * 0.34 * (1 - t * 0.86)
        const px = x + Math.cos(a + 2.6) * r, py = y + Math.sin(a + 2.6) * r
        i ? g.lineTo(px, py) : g.moveTo(px, py)
      }
      g.stroke()
      g.beginPath(); g.moveTo(x - rowH * 0.3, y + rowH * 0.18); g.quadraticCurveTo(x - st * 0.45, y + rowH * 0.42, x - st * 0.62, y + rowH * 0.28); g.stroke()
    }
  }
  // 7: comb
  {
    const n = 96, st = W / n
    g.lineWidth = 6; g.lineCap = 'butt'
    for (let k = 0; k < n; k++) { g.beginPath(); g.moveTo((k + 0.5) * st, rowH * 7 + 10); g.lineTo((k + 0.5) * st, rowH * 8 - 10); g.stroke() }
  }
  return c
}

/** The drum face: 14-ray sun, peacock chevrons, dot rings, birds. Radius = half the canvas. */
export function drumFace(size = 1024, opts: { rays?: number; birds?: boolean } = {}) {
  const c = make(size, size), g = c.getContext('2d')!, R = size / 2, rays = opts.rays ?? 14
  g.fillStyle = g.strokeStyle = '#fff'
  g.translate(R, R)
  const ring = (r: number, w: number) => { g.lineWidth = w * R; g.beginPath(); g.arc(0, 0, r * R, 0, TAU); g.stroke() }
  // sun
  g.beginPath()
  for (let i = 0; i < rays * 2; i++) {
    const a = (i / (rays * 2)) * TAU - Math.PI / 2, r = (i % 2 ? 0.115 : 0.36) * R
    i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  g.closePath(); g.fill()
  g.beginPath(); g.arc(0, 0, 0.14 * R, 0, TAU); g.fill()
  // chevrons between rays
  g.lineWidth = 0.007 * R
  for (let i = 0; i < rays; i++) {
    g.save(); g.rotate(((i + 0.5) / rays) * TAU - Math.PI / 2)
    for (let k = 0; k < 4; k++) {
      const r0 = (0.2 + k * 0.045) * R, h = (0.018 + k * 0.012) * R
      g.beginPath(); g.moveTo(r0 + 0.05 * R, -h); g.lineTo(r0, 0); g.lineTo(r0 + 0.05 * R, h); g.stroke()
    }
    g.beginPath(); g.arc(0.365 * R, 0, 0.011 * R, 0, TAU); g.fill()
    g.restore()
  }
  ring(0.4, 0.012); ring(0.425, 0.005)
  const around = (n: number, f: (i: number) => void) => {
    for (let i = 0; i < n; i++) { g.save(); g.rotate((i / n) * TAU); f(i); g.restore() }
  }
  g.lineWidth = 0.006 * R
  around(42, () => { g.beginPath(); g.arc(0.462 * R, 0, 0.019 * R, 0, TAU); g.stroke(); g.beginPath(); g.arc(0.462 * R, 0, 0.007 * R, 0, TAU); g.fill() })
  ring(0.5, 0.005); ring(0.52, 0.01)
  if (opts.birds !== false) {
    around(11, () => {
      g.save(); g.translate(0.663 * R, 0); g.rotate(Math.PI / 2)
      const s = (0.34 * R) / 220; g.scale(-s, s); g.translate(-110, -55); chimLac(g); g.restore()
    })
  }
  ring(0.8, 0.01); ring(0.82, 0.005)
  around(120, i => poly(g, [0.83 * R, -0.02 * R, 0.83 * R, 0.02 * R, 0.875 * R, 0]))
  around(64, () => { g.beginPath(); g.arc(0.91 * R, 0, 0.016 * R, 0, TAU); g.stroke(); g.beginPath(); g.arc(0.91 * R, 0, 0.006 * R, 0, TAU); g.fill() })
  ring(0.945, 0.005); ring(0.972, 0.018)
  return c
}
