/**
 * Six of the twenty: the boy marquis with his banner, the man who stayed behind, the farmer king of Lam Sơn and the scholar
 * beside him, and the two of Tây Sơn. What each is known by from above, in this order: a white coat under a red flag, a dark
 * block behind a great red shield, a blade of light over a brown coat, black wings on a green robe, a red cone over a scorched
 * coat, and two blades about a red scarf.
 */
import type { HeroId } from '../core/types.ts'
import {
  Geo, TAU, ball, carve, clamp, disc, flutter, general, headband, held, lerp, line, longSword, onHead, plus, rod, scabbard, scholarHat, sheet, shell, spear, stick, strip, sword, tris, tuft,
  type At, type HeroModel, type PalName, type Paint, type Ring, type Sway, type V3,
} from './figure.ts'

// ------------------------------------------------------------------ pieces only these six wear

/** Coat worn open over whatever is under it. Column 0 and the last are the two front edges, row 0 the hem. */
function overcoat(g: Geo, at: At, c: PalName, trim: PalName, o: { hem?: number; flare?: number; gap?: number; lift?: number; paint?: Paint } = {}) {
  const hem = o.hem ?? 0.2, flare = o.flare ?? 0.44, lift = o.lift ?? 0.05, n = 12, ys = [hem, hem + 0.05, lerp(hem, 0.6, 0.5), 0.6, 0.78, 0.94, 1.03, 1.085]
  const sway: Sway = (x, y, z) => (y < 0.58 ? at.coat(x, y, z) : at.top(x, y, z))
  sheet(g, ys.map(y => {
    const [w, d] = at.girth(y), t = clamp((0.6 - y) / (0.6 - hem)) ** 0.85, up = clamp((y - 1.0) / 0.08)
    const W = lerp(w + lift, flare, t), D = lerp(d + lift, flare * 0.96, t), gap = (o.gap ?? 0.9) * (1 + 0.5 * t) * (1 + 0.35 * up)
    return Array.from({ length: n + 1 }, (_, j): V3 => { const q = gap / 2 + (j / n) * (TAU - gap); return [Math.sin(q) * W, y, Math.cos(q) * D] })
  }), c, { line, anim: sway, paint: (i, j, h) => (i === 0 || j === 0 || j === n - 1 ? trim : o.paint ? o.paint(i, j, h) : c) })
}

/** "Phá cường địch, báo hoàng ân": six words brushed on a square each, as strokes [x, y, x, y] within -1..1. */
const WORDS: [number, number, number, number][][] = [
  [[-0.95, 0.75, -0.15, 0.75], [-0.55, 0.75, -0.95, -0.2], [-0.72, 0.05, -0.72, -0.7], [-0.72, -0.65, -0.2, -0.65], [0.0, 0.55, 0.95, 0.55], [0.45, 0.95, 0.45, 0.05], [0.8, 0.05, 0.0, -0.95], [0.2, -0.1, 0.95, -0.95]],
  [[-0.9, 0.8, -0.3, 0.8], [-0.35, 0.8, -0.35, 0.3], [-0.9, 0.3, -0.35, 0.3], [-0.35, 0.0, -0.5, -0.95], [0.1, 0.9, 0.8, 0.45], [0.0, 0.1, 0.95, 0.1], [0.45, 0.35, 0.45, -0.85], [0.0, -0.9, 0.95, -0.75]],
  [[-0.9, 0.8, -0.05, 0.8], [-0.95, 0.35, 0.0, 0.35], [-0.9, 0.35, -0.9, -0.95], [0.0, 0.35, 0.0, -0.95], [-0.45, 0.6, -0.45, -0.3], [0.5, 0.95, 0.2, 0.2], [0.35, 0.4, 0.98, 0.4], [0.8, 0.4, 0.15, -0.95], [0.35, -0.1, 0.98, -0.95]],
  [[-0.9, 0.7, 0.0, 0.7], [-0.45, 0.95, -0.45, -0.95], [-0.98, 0.25, 0.05, 0.25], [-0.85, -0.2, -0.05, -0.2], [0.2, 0.9, 0.2, -0.95], [0.2, 0.85, 0.9, 0.85], [0.3, 0.1, 0.9, 0.1], [0.85, 0.1, 0.35, -0.95], [0.45, -0.2, 0.98, -0.95]],
  [[0.1, 1.0, -0.1, 0.75], [-0.5, 0.72, 0.5, 0.72], [-0.5, 0.72, -0.5, 0.1], [0.5, 0.72, 0.5, 0.1], [-0.5, 0.35, 0.5, 0.35], [-0.75, -0.1, 0.75, -0.1], [-0.6, -0.5, 0.6, -0.5], [0.0, -0.1, 0.0, -0.92], [-0.95, -0.92, 0.95, -0.92]],
  [[-0.65, 0.9, 0.65, 0.9], [-0.65, 0.9, -0.65, -0.05], [0.65, 0.9, 0.65, -0.05], [-0.65, -0.05, 0.65, -0.05], [-0.4, 0.5, 0.4, 0.5], [0.0, 0.75, -0.3, 0.1], [-0.8, -0.4, -0.95, -0.85], [-0.4, -0.3, -0.1, -0.9], [-0.1, -0.9, 0.5, -0.8], [0.8, -0.35, 0.95, -0.75]],
]
/** The banner of Quốc Toản: a tall red cloth on a pole, the six words in gold down two columns, the first at the right, readable from both sides. */
function sixWords(g: Geo, foot: V3, h: number, yaw: number, a?: Sway) {
  const W = 0.76, H = 1.0, top = h - 0.06, n = 7, m = 5
  held(g, foot, [0, yaw, 0], a, (q, s) => {
    stick(q, [0, 0, 0], [0, h, 0], 0.023, 'lim', s, 6)
    carve(q, [[0, h - 0.02, 0], [0, h + 0.1, 0], [0, h + 0.26, 0]], t => 0.05 * Math.sin(Math.PI * (0.2 + 0.78 * t)), 0.014, [1, 0, 0], 'vang', { seg: 3, line, anim: s })
    tuft(q, [0, h, 0], 0.17, 'vang', s, 5)
    const wave = flutter(s, x => [0, 0.02 * x, 0.15 * x, -x * 4.5]), bend = (u: number) => 0.05 * Math.sin(u * 5) * u
    const on = (u: number, v: number, lift: number): V3 => [W * u, top - H * (1 - v) - 0.05 * u, bend(u) + lift]
    // the free edge is cut in flames, as on the banners of festivals
    sheet(q, Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j): V3 => { const p = on(j / n, i / m, 0); return j === n ? [p[0] + (i % 2 ? 0.11 : 0), p[1], p[2]] : p })), 'son', { line, anim: wave, paint: (i, j) => (i === 0 || i === m - 1 && j < 0 || j === n - 1 ? 'vang' : 'son') })
    const ink: number[] = [], k = 0.135
    for (const [i, w] of WORDS.entries()) {
      const cu = i < 3 ? 0.66 : 0.27, cv = 0.82 - (i % 3) * 0.275
      for (const [x0, y0, x1, y1] of w) for (const f of [1, -1]) {
        // seen from behind the cloth, right is left
        const U = (x: number) => (f > 0 ? cu : 0.93 - cu) + (f * x * k) / W, V = (y: number) => cv + (y * k * 0.86) / H
        const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), b = Math.abs(dy) > Math.abs(dx) ? 0.115 : 0.085, ox = (-dy / l) * b, oy = (dx / l) * b, e = 0.6
        const A = on(U(x0 + ox), V(y0 + oy), f * 0.012), B = on(U(x0 - ox), V(y0 - oy), f * 0.012), C = on(U(x1 - ox * e), V(y1 - oy * e), f * 0.012), D = on(U(x1 + ox * e), V(y1 + oy * e), f * 0.012)
        ink.push(...A, ...B, ...C, ...A, ...C, ...D)
      }
    }
    q.tris(ink, 'vang', { line: 0, anim: wave })
  })
}

/** Shield as tall as a man's chest is from the ground, arched above, the sun of the drums in the middle. Its face looks along +z. */
function greatShield(g: Geo, p: V3, r: V3, a?: Sway) {
  held(g, p, r, a, (q, s) => {
    const n = 6, ys = [-0.6, -0.52, -0.2, 0.15, 0.42, 0.58, 0.66], half = (y: number) => 0.35 * (y > 0.3 ? Math.sqrt(Math.max(0.05, 1 - ((y - 0.3) / 0.38) ** 2)) : 1) * (y < -0.55 ? 0.9 : 1)
    const face = (lift: number, k: number): V3[][] => ys.map(y => Array.from({ length: n + 1 }, (_, j): V3 => { const u = (j / n) * 2 - 1; return [u * half(y) * k, y * k, lift - 0.1 * u * u] }))
    sheet(q, face(0.03, 1), 'sonSam', { line, anim: s, paint: (i, j) => (i === 0 || i === ys.length - 2 || j === 0 || j === n - 1 ? 'sat' : 'sonSam') })
    sheet(q, face(0, 0.985), 'lim', { line, anim: s })
    // bars across, a star of twelve rays, a boss of bronze
    for (const y of [-0.36, 0.4]) sheet(q, [-1, 1].map(k => Array.from({ length: 5 }, (_, j): V3 => { const u = (j / 4) * 2 - 1; return [u * half(y) * 0.97, y + k * 0.028, 0.048 - 0.095 * u * u] })), 'dong', { line, anim: s })
    const t: number[] = [], P = (k: number, rad: number, z: number): V3 => { const x = Math.sin(k) * rad; return [x, Math.cos(k) * rad + 0.02, z - 0.1 * (x / 0.35) ** 2] }
    for (let i = 0; i < 12; i++) { const m = (i / 12) * TAU, d = Math.PI / 12; t.push(...P(m + d, 0.11, 0.05), ...P(m, i % 2 ? 0.2 : 0.27, 0.042), ...P(m - d, 0.11, 0.05)) }
    tris(q, t, 'dong', s)
    disc(q, [0, 0.02, 0.045], [0, 0, 0], 0.13, 'dong', 'vang', s, 10)
  })
}

/** War hat of Tây Sơn: a low lacquered cone with gilt ribs, a tuft on the point, tied under the chin. */
function warHat(g: Geo, a: Sway) {
  g.at([0, 0.07, -0.03], q => {
    const cone: Ring[] = [[0, 0.0, 0, 0.5, 0.5], [0, 0.035, 0, 0.5, 0.5], [0, 0.15, 0, 0.35, 0.35], [0, 0.27, 0, 0.19, 0.19], [0, 0.36, 0, 0.055, 0.055]]
    shell(q, cone, 'sonSam', { sides: 16, anim: a, cap: [undefined, 0.02], paint: i => (i === 0 || i === 3 ? 'vang' : 'sonSam') })
    for (let i = 0; i < 8; i++) { const k = (i / 8) * TAU, x = Math.sin(k), z = Math.cos(k); strip(q, [1, 2, 3].map((r): V3 => [x * (cone[r][3] + 0.004), cone[r][1] + 0.008, z * (cone[r][3] + 0.004)]), [0.017, 0.015, 0.011], [z, 0, -x], 'vang', { line: 0.2, anim: a }) }
    shell(q, [[0, 0.004, 0, 0.495, 0.495], [0, 0.07, 0, 0.29, 0.29]], 'goSam', { sides: 16, anim: a })
    carve(q, [[0, 0.36, 0], [0, 0.46, 0], [0, 0.58, 0]], t => 0.04 * (1 - t) + 0.002, t => 0.04 * (1 - t) + 0.002, [1, 0, 0], 'vang', { seg: 2, line, anim: a })
    tuft(q, [0, 0.4, 0], 0.24, 'son', a, 7)
  }, [-0.14, 0, 0])
  for (const s of [1, -1]) strip(g, [onHead(s * 1.25, 0.08, 0.02), onHead(s * 1.0, -0.12, 0.015), onHead(s * 0.35, -0.262, 0.015)], [0.014, 0.014, 0.014], [0.3, 0, 1], 'muc', { line: 0.2, anim: a })
}

/** Helmet of one who does not turn round: dark iron, a tiger's brow in bronze over the eyes, plates down to the shoulders. */
function ironHelm(g: Geo, a: Sway) {
  const bowl: Ring[] = [[0, 0.05, 0, 0.345, 0.345], [0, 0.125, 0, 0.34, 0.34], [0, 0.23, -0.005, 0.29, 0.29], [0, 0.32, -0.01, 0.19, 0.19], [0, 0.37, -0.012, 0.06, 0.06]]
  shell(g, bowl, 'sat', { sides: 14, anim: a, cap: [undefined, 0.02], paint: i => (i ? 'sat' : 'vang') })
  for (let i = 0; i < 5; i++) { const k = Math.PI + (i - 2) * 0.82, x = Math.sin(k), z = Math.cos(k); strip(g, [1, 2, 3].map((r): V3 => [x * (bowl[r][3] + 0.006), bowl[r][1] + 0.006, z * (bowl[r][3] + 0.006) + bowl[r][2]]), [0.022, 0.02, 0.014], [z, 0, -x], 'sonSam', { line: 0.2, anim: a }) }
  // brow: two wings that meet over the nose and rise to a point
  const brow = (q: number, y: number, lift: number): V3 => { const r = lerp(0.345, 0.285, clamp((y - 0.12) / 0.12)) + lift; return [Math.sin(q) * r, y, Math.cos(q) * r] }
  for (const s of [1, -1]) sheet(g, [[brow(0, 0.06, 0.045), brow(s * 0.34, 0.1, 0.036), brow(s * 0.78, 0.085, 0.03)], [brow(0, 0.14, 0.05), brow(s * 0.36, 0.15, 0.042), brow(s * 0.92, 0.17, 0.034)], [brow(0, 0.27, 0.06), brow(s * 0.2, 0.185, 0.05), brow(s * 0.6, 0.175, 0.042)]], 'vang', { line, anim: a })
  const n = 9, at = (r: number, y: number) => Array.from({ length: n + 1 }, (_, i): V3 => { const q = Math.PI + (i / n * 2 - 1) * 2.0; return [Math.sin(q) * r, y, Math.cos(q) * r - 0.01] })
  for (let i = 0; i < 3; i++) sheet(g, [at(0.385 + i * 0.024, -0.05 - i * 0.085), at(0.38 + i * 0.024, -0.032 - i * 0.085), at(0.34 + i * 0.022, 0.07 - i * 0.085)], 'sat', { line, anim: a, paint: k => (k ? 'sat' : 'sonSam') })
  stick(g, [0, 0.36, -0.012], [0, 0.49, -0.012], 0.02, 'dong', a, 5)
  ball(g, [0, 0.49, -0.012], 0.045, 'dong', a)
  tuft(g, [0, 0.47, -0.012], 0.24, 'son', a, 7)
}

/** Farmer's turban wound tight and knotted over the brow, its two ends standing like an axe head. */
function axeTurban(g: Geo, c: PalName, c2: PalName, a: Sway) {
  held(g, [0, 0, 0], [-0.1, 0, 0.05], a, (q, s) => {
    shell(q, [[0, 0.05, 0, 0.315, 0.315], [0, 0.085, 0, 0.35, 0.35], [0, 0.135, 0, 0.35, 0.35], [0, 0.165, 0, 0.322, 0.322], [0, 0.2, 0, 0.338, 0.338], [0, 0.245, 0, 0.32, 0.32], [0, 0.27, 0, 0.28, 0.28], [0, 0.32, 0, 0.25, 0.25], [0, 0.37, 0, 0.1, 0.1]], c, { sides: 14, anim: s, cap: [undefined, 0.01], paint: i => (i === 3 || i === 4 ? c2 : c) })
    ball(q, [0.04, 0.15, 0.352], 0.058, c2, s, [1.2, 0.9, 0.7])
    for (const [k, l] of [[1, 0.27], [-1, 0.2]]) strip(q, [[0.04 + k * 0.03, 0.17, 0.36], [0.04 + k * 0.1, 0.17 + l * 0.55, 0.37], [0.04 + k * 0.2, 0.17 + l, 0.33]], [0.025, 0.062, 0.006], [1, -k * 0.5, 0], c2, { line, fold: 0.3, anim: s })
  })
}

/** Long scarf wound into a thick ring round the head, as women of the south wore it, a cord of `c2` turning about it, the ends flying from the nape. */
function woundScarf(g: Geo, c: PalName, c2: PalName, a: Sway) {
  // a ring, thick over the brow, lying lower at the nape; the knot of hair shows in the middle
  held(g, [0, 0, 0], [-0.2, 0, 0], a, (q, s) => {
    const n = 18, ring = (y: number, r: number) => Array.from({ length: n }, (_, i): V3 => { const k = Math.PI + (i / n) * TAU, z = Math.cos(k), fat = 1 + 0.06 * z; return [Math.sin(k) * r, 0.135 + (y - 0.135) * (1 + 0.25 * z), z * r * fat - 0.012] })
    sheet(q, [ring(0.075, 0.292), ring(0.06, 0.34), ring(0.095, 0.385), ring(0.16, 0.392), ring(0.21, 0.355), ring(0.215, 0.29), ring(0.17, 0.262)], c, { closed: true, line, anim: s, paint: (i, j, h) => ((i + j + h) % 6 < 1 ? c2 : c) })
  })
  ball(g, [0, -0.02, -0.36], 0.07, c, a, [1.3, 1, 0.8])
  for (const [s, l] of [[1, 0.66], [-1, 0.54]]) strip(g, [[0.03 * s, -0.02, -0.37], [0.14 * s, -0.02 - l * 0.35, -0.48], [0.21 * s, -0.02 - l * 0.7, -0.57], [0.25 * s, -0.02 - l, -0.61]], [0.028, 0.064, 0.074, 0.055], [1, 0, 0.25 * s], c, { line, paint: i => (i === 2 ? c2 : c), anim: flutter(a, (_x, y) => { const k = Math.max(0, -0.02 - y); return [0.14 * k, 0.04 * k, 0.34 * k, s + 4 * k] }) })
}

/** A farmer's leaf hat slung on the back: he has not forgotten where he comes from. */
function hatOnBack(g: Geo, at: At) {
  held(g, plus(at.back, [0.02, 0.0, -0.09]), [-1.33, 0, 0.12], at.top, (q, a) => {
    shell(q, [[0, 0, 0, 0.36, 0.36], [0, 0.02, 0, 0.36, 0.36], [0, 0.13, 0, 0.21, 0.21], [0, 0.23, 0, 0.05, 0.05]], 'rom', { sides: 14, anim: a, cap: [undefined, 0.02], paint: (i, j) => (i === 0 || i === 2 || j % 7 === 0 ? 'romSam' : 'rom') })
  })
}

/** A sheet of writing let down from its roller, columns of brushwork on it. Origin at the hand that holds the roller, face toward +z. */
function openScroll(g: Geo, p: V3, r: V3, a?: Sway) {
  held(g, p, r, a, (q, s) => {
    const W = 0.2, L = 0.56, n = 4, hang = flutter(s, (_x, y) => { const k = Math.max(0, -y); return [0.03 * k, 0, 0.16 * k * k, 1.2] }), on = (x: number, v: number, lift: number): V3 => [x * W, -0.02 - v * L, 0.05 + 0.05 * Math.sin(v * 2.6) + lift]
    stick(q, [-W - 0.05, 0, 0.03], [W + 0.05, 0, 0.03], 0.024, 'lim', s, 6)
    sheet(q, Array.from({ length: n + 1 }, (_, i) => [-1, 0, 1].map(x => on(x, 1 - i / n, 0))), 'giay', { line, anim: hang })
    const e = on(0, 1, 0)
    stick(q, [-W - 0.04, e[1], e[2]], [W + 0.04, e[1], e[2]], 0.028, 'son', hang, 6)
    const ink: number[] = [], stroke = (x0: number, v0: number, x1: number, v1: number, w: number) => {
      const across = Math.abs(x1 - x0) * W > Math.abs(v1 - v0) * L, dx = across ? 0 : w / W, dv = across ? w / L : 0
      const A = on(x0 - dx, v0 + dv, 0.007), B = on(x1 - dx * 0.6, v1 + dv * 0.6, 0.007), C = on(x1 + dx * 0.6, v1 - dv * 0.6, 0.007), D = on(x0 + dx, v0 - dv, 0.007)
      ink.push(...A, ...B, ...C, ...A, ...C, ...D)
    }
    for (let c = 0; c < 4; c++) for (let i = 0; i < 6 - (c === 3 ? 2 : 0); i++) {
      const x = 0.69 - c * 0.46, v = 0.13 + i * 0.142, k = (i * 5 + c * 3) % 4, h = 0.044
      stroke(x - 0.14, v - h * 0.6, x + 0.15, v - h * 0.8, 0.0085); stroke(x + (k - 1.5) * 0.03, v - h, x + (k - 1.5) * 0.05, v + h, 0.0095)
      if (k & 1) stroke(x - 0.12, v + h * 0.5, x + 0.13, v + h * 0.35, 0.008); else stroke(x + 0.02, v, x + 0.16, v + h, 0.009)
    }
    q.tris(ink, 'muc', { line: 0, anim: hang })
    // the seal
    q.tris([...on(-0.82, 0.8, 0.008), ...on(-0.5, 0.8, 0.008), ...on(-0.5, 0.91, 0.008), ...on(-0.82, 0.8, 0.008), ...on(-0.5, 0.91, 0.008), ...on(-0.82, 0.91, 0.008)], 'son', { line: 0, anim: hang })
  })
}

/** A letter rolled tight and tied with red, as long as a forearm: what he fights with. +y runs to the end that speaks. */
const rolledLetter = (g: Geo, a: Sway | undefined) => {
  shell(g, [[0, -0.2, 0, 0.056, 0.056], [0, 0.5, 0, 0.06, 0.06]], 'giay', { sides: 9, anim: a, cap: [0, 0] })
  for (const [y, s] of [[-0.2, -1], [0.5, 1]]) { stick(g, [0, y, 0], [0, y + s * 0.045, 0], 0.03, 'lim', a, 6); ball(g, [0, y + s * 0.06, 0], 0.042, 'vang', a) }
  for (const y of [0.12, 0.36]) shell(g, [[0, y, 0, 0.066, 0.066], [0, y + 0.035, 0, 0.066, 0.066]], 'son', { sides: 9, anim: a })
  disc(g, [0, 0.14, 0.066], [0, 0, 0], 0.045, 'son', undefined, a, 7)
  for (const s of [1, -1]) strip(g, [[s * 0.02, 0.13, 0.07], [s * 0.05, 0.02, 0.1], [s * 0.07, -0.1, 0.12]], [0.014, 0.024, 0.028], [1, 0, 0], 'son', { line, anim: flutter(a, (_x, y) => { const k = Math.max(0, 0.13 - y); return [0.12 * k, 0, 0.3 * k, s] }) })
}

/** Brush as long as a sword, worn on the back like one: bamboo, a bronze collar, hair that has drunk ink. */
function greatBrush(g: Geo, at: At) {
  held(g, plus(at.back, [0.02, 0.02, -0.06]), [-0.1, 0, -0.62], at.top, (q, a) => {
    rod(q, [0, -0.62, 0], [0, 0.42, 0], 0.03, 0.034, 6, 'tre', { line, anim: a })
    for (const y of [-0.42, -0.12, 0.18]) shell(q, [[0, y - 0.014, 0, 0.041, 0.041], [0, y + 0.014, 0, 0.041, 0.041]], 'treNon', { sides: 6, anim: a })
    shell(q, [[0, 0.4, 0, 0.044, 0.044], [0, 0.5, 0, 0.056, 0.056]], 'dong', { sides: 7, anim: a })
    shell(q, [[0, 0.49, 0, 0.05, 0.05], [0, 0.6, 0, 0.082, 0.082], [0, 0.7, 0, 0.062, 0.062], [0, 0.8, 0, 0.022, 0.022]], 'bot', { sides: 7, anim: a, cap: [undefined, 0.06], paint: i => (i > 0 ? 'muc' : 'trang') })
    ball(q, [0, -0.64, 0], 0.036, 'son', a)
  })
}

/** Gươm Thuận Thiên: a long straight blade that holds the morning, its edge and its fuller alight. */
const thuanThien = (g: Geo, a: Sway | undefined) => {
  sword({ len: 1.22, w: 0.066, c: 'vang', hilt: 'sonSam', guard: 'vang', tassel: 'luaChin' })(g, a)
  carve(g, [[0, 0.15, 0], [0, 0.62, 0], [0, 1.12, 0]], t => 0.024 * (1 - t * 0.6), 0.024, [0, 0, 1], 'den', { seg: 3, line: 0, anim: a })
  for (const s of [1, -1]) carve(g, [[0, 0.16, s * 0.062], [0, 0.62, s * 0.064], [0, 1.02, s * 0.058]], 0.009, 0.013, [0, 0, 1], 'den', { seg: 3, line: 0, anim: a })
  // the turtle that brought it: a green stone in the guard
  for (const s of [1, -1]) disc(g, [s * 0.034, 0.125, 0], [0, (s * Math.PI) / 2, 0], 0.045, 'linh', undefined, a, 7)
}

/** One of a pair of swords. */
const song = sword({ len: 0.98, w: 0.056, curve: 0.07, hilt: 'cham', tassel: 'son' })

// ------------------------------------------------------------------ the six

export const heroesC: Partial<Record<HeroId, () => HeroModel>> = {
  /** Sixteen, half a head shorter than the others, always in front. */
  tranQuocToan: () => general({
    size: 1.0, wide: 0.9, face: { stern: 0.75, brow: 0.8 }, hair: 'bui', tie: 'son',
    top: 'trang', trim: 'son', collar: 'tron', hem: 0.32, flare: 0.36, slit: true, low: 'sonSam', boot: 'dai', sash: 'son', guard: 'dong',
    armour: { kind: 'phien', c: 'trang', c2: 'son' }, shoulder: { c: 'sonSam', c2: 'vang', rows: 2 },
    left: [0.44, 0.74, 0.1], walk: 0.27, pace: 11.5,
    hold: { swing: 'dam', weapon: spear({ up: 0.78, down: 0.52, pole: 'lim', tuft: 'son', w: 0.058 }), hand: [-0.1, -0.34, 0.2] },
  }, (g, at) => {
    at.head((q, a) => headband(q, 'son', a, { gem: 'vang', long: 0.42, h: 0.075 }))
    sixWords(g, [at.left[0], 0.12, at.left[2]], 2.5, 0.5, at.arm)
  }),

  /** Twenty six, broad and planted: nobody comes past him. */
  tranBinhTrong: () => general({
    size: 1.14, wide: 1.16, face: { stern: 1, brow: 1.35, beard: 'ria', blush: false }, hair: null,
    top: 'muc', trim: 'sonSam', collar: 'tron', hem: 0.22, flare: 0.41, low: 'muc', boot: 'dai', belt: 'dai', guard: 'sat',
    armour: { kind: 'phien', c: 'sat', c2: 'sonSam', mirror: 'dong', skirt: 3 }, shoulder: { c: 'sat', c2: 'sonSam', rows: 3 },
    cape: { c: 'sonSam', trim: 'muc', low: 0.2, wide: 0.44, clasp: null },
    left: [0.43, 0.68, 0.24], walk: 0.2, pace: 9,
    hold: { swing: 'chem', weapon: sword({ len: 1.08, w: 0.07, c: 'thep', hilt: 'dai', guard: 'dong' }) },
  }, (g, at) => {
    at.head((q, a) => ironHelm(q, a))
    greatShield(g, plus(at.left, [0.1, -0.02, 0.13]), [0.04, 0.42, 0], at.arm)
  }),

  /** The landlord of Lam Sơn: a farmer's coat, a king's sword. */
  leLoi: () => general({
    size: 1.15, wide: 1.1, face: { stern: 0.5, brow: 1.2, beard: 'chom', blush: false }, hair: 'ngan',
    top: 'datSam', trim: 'dong', collar: 'tron', low: 'goSam', boot: 'dai', guard: 'dong', sash: 'luaChin',
    armour: { kind: 'phien', c: 'dong', c2: 'vang', skirt: 2 }, pace: 9.5,
    hold: { swing: 'chem', weapon: thuanThien, grip: [0.8, 0, 0.24] },
  }, (g, at) => {
    at.head((q, a) => axeTurban(q, 'datSam', 'luaChin', a))
    overcoat(g, at, 'datSam', 'luaChin', { hem: 0.16, flare: 0.48, gap: 1.15, lift: 0.062 })
    hatOnBack(g, at)
    scabbard(g, at, 'sonSam', 'vang', 0.7, 0.05)
  }),

  /** Ức Trai: words went before the army and opened the gates. */
  nguyenTrai: () => general({
    size: 1.12, wide: 0.96, face: { stern: 0.15, brow: 0.9, beard: 'dai', blush: false }, hair: 'ngan',
    top: 'vaySam', trim: 'giay', hem: 0.07, flare: 0.41, low: 'cham', boot: 'muc', belt: 'lim', buckle: 'vang', sleeve: 'rong',
    left: [0.36, 0.8, 0.3], walk: 0.18, pace: 8.5,
    hold: { swing: 'vung', weapon: rolledLetter, hand: [-0.12, -0.27, 0.24], grip: [0.55, 0, 0.35], muzzle: [0, 0.6, 0] },
  }, (g, at) => {
    at.head((q, a) => scholarHat(q, 'muc', 'vang', a, 0.3))
    openScroll(g, plus(at.left, [0.02, 0.02, 0.06]), [0.1, 0.35, 0], at.arm)
    greatBrush(g, at)
  }),

  /** Quang Trung on the fifth day of Tết: the coat went to Thăng Long red and came out of the smoke black. */
  nguyenHue: () => general({
    size: 1.16, wide: 1.14, face: { stern: 0.9, brow: 1.35, beard: 'ria', blush: false }, hair: 'ngan',
    top: 'sonSam', trim: 'vang', collar: 'tron', low: 'muc', boot: 'muc', belt: 'lim', buckle: 'vang', guard: 'sat',
    armour: { kind: 'phien', c: 'sat', c2: 'vang', mirror: 'vang', skirt: 3 }, shoulder: { c: 'sonSam', c2: 'vang', rows: 3 }, walk: 0.27, pace: 11,
    hold: { swing: 'chem', weapon: longSword({ len: 1.34, hilt: 'muc', tassel: 'son' }), grip: [0.8, 0, 0.26] },
  }, (g, at) => {
    at.head((q, a) => warHat(q, a))
    // powder smoke: black at the hem, licking upward in tongues
    overcoat(g, at, 'sonSam', 'muc', { hem: 0.12, flare: 0.5, gap: 1.05, paint: (i, j, h) => (i === 1 && (h === 0 || j % 3 === 1) || i === 2 && h === 0 && j % 3 === 1 ? 'muc' : 'sonSam') })
    // the scarf he rode in
    shell(g, [[0, 1.03, 0, 0.2, 0.185], [0, 1.1, -0.01, 0.185, 0.17], [0, 1.15, -0.01, 0.14, 0.135]], 'luaChin', { sides: 10, anim: at.top })
    for (const s of [1, -1]) strip(g, [[0.06 * s, 1.1, -0.17], [0.13 * s, 1.0, -0.4], [0.2 * s, 0.82, -0.62]], [0.04, 0.07, 0.075], [1, 0, 0.3 * s], 'luaChin', { line, anim: flutter(at.top, (_x, _y, z) => { const k = Math.max(0, -0.17 - z); return [0.08 * k, 0.16 * k, 0.05 * k, s + 3 * k] }) })
    scabbard(g, at, 'muc', 'vang', 0.72, 0.05)
  }),

  /** She who led the elephants. A sword in either hand. */
  buiThiXuan: () => general({
    size: 1.08, wide: 1, lady: true, face: { stern: 0.7 }, hair: 'duoi', tie: 'vang',
    top: 'sonSam', trim: 'vang', collar: 'tron', hem: 0.34, flare: 0.37, slit: true, low: 'cham', boot: 'dai', sash: 'cham', guard: 'dong',
    armour: { kind: 'phien', c: 'cham', c2: 'vang', mirror: 'vang' }, shoulder: { c: 'sonSam', c2: 'vang', rows: 2 },
    left: [0.42, 0.7, 0.2], walk: 0.26, pace: 11,
    hold: { swing: 'vung', weapon: song, grip: [0.75, 0, 0.42] },
  }, (g, at) => {
    at.head((q, a) => woundScarf(q, 'son', 'cham', a))
    held(g, at.left, [0.75, 0, -0.42], at.arm, song)
  }),
}
