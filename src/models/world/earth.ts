/** Things that grow out of the ground or stand in it: stakes, the bamboo wall, the rice. */
import type { BuildingModel } from '../types.ts'
import { Geo, Rng, TAU, add, bamboo, beam, both, leaf, lerp, mix, polar, rod, sheet, spray, type PalName, type Sway, type V3 } from './kit.ts'
import { leafHat } from './people.ts'
import type { Level } from './towers.ts'

// ------------------------------------------------------------------ bãi cọc

/** Loose spots filling a disc, no two closer than `gap`, biggest first toward the outside. */
function scatter(rng: Rng, R: number, gap: number, want: number): [number, number][] {
  const out: [number, number][] = []
  for (let k = 0; k < 900 && out.length < want; k++) {
    const p = polar(R * Math.sqrt(rng.next()), rng.range(0, TAU))
    if (out.every(q => Math.hypot(q[0] - p[0], q[1] - p[2]) > gap)) out.push([p[0], p[2]])
  }
  return out
}
export function baiCoc(l: Level): BuildingModel {
  const g = new Geo(), rng = new Rng(30 + l)
  const K = [
    { n: 24, gap: 0.98, r: 0.16, h: [1.7, 2.3], wood: 'go' as PalName, tip: 'vai' as PalName, neck: 0.62 },
    { n: 19, gap: 1.12, r: 0.21, h: [2.2, 2.8], wood: 'goSam' as PalName, tip: 'dong' as PalName, neck: 0.56 },
    { n: 15, gap: 1.26, r: 0.29, h: [2.7, 3.4], wood: 'goSam' as PalName, tip: 'vang' as PalName, neck: 0.62 },
  ][l - 1]
  scatter(rng, 2.85, K.gap, K.n).forEach(([x, z], i) => {
    // neighbours lean across each other, all of them out toward the river
    const h = rng.range(K.h[0], K.h[1]), out = rng.range(0.2, 0.46), side = (i % 2 ? 1 : -1) * rng.range(0.16, 0.46) + x * 0.04
    const d: V3 = [Math.sin(side), Math.cos(side) * Math.cos(out), Math.sin(out)]
    const at = (k: number): V3 => add([x - d[0] * h * 0.35, 0, z - d[2] * h * 0.35], d, k * h)
    const r = K.r * rng.range(0.9, 1.12), n = K.neck
    g.cyl(r * 1.3, r * 2.1, 0.16, 6, 'datDam', { p: at(0), line: 0.7 })
    rod(g, at(0), at(n), r * 1.08, r, l === 3 ? 8 : 6, K.wood, { cap: false })
    if (l === 1) rod(g, at(n), at(1), r, 0.005, 6, K.tip, { cap: false })
    // bronze shoe with barbs, the first thing the enemy sees from the water
    if (l === 2) { rod(g, at(n - 0.07), at(n), r * 1.3, r * 1.3, 6, 'son'); rod(g, at(n - 0.01), at(n + 0.07), r * 1.1, r * 1.75, 4, K.tip, { cap: false, flat: true }); rod(g, at(n + 0.07), at(1.02), r * 1.75, 0.005, 4, K.tip, { cap: false, flat: true }) }
    if (l === 3) {
      for (const k of [0.3, 0.42]) rod(g, at(k), at(k + 0.055), r * 1.2, r * 1.2, 8, 'vai')
      rod(g, at(n - 0.08), at(n), r * 1.32, r * 1.32, 8, 'son')
      // four-edged bronze head, waisted like an Đông Sơn spear
      rod(g, at(n), at(n + 0.09), r * 0.75, r * 1.3, 4, K.tip, { cap: false, flat: true }); rod(g, at(n + 0.09), at(1.02), r * 1.3, 0.005, 4, K.tip, { cap: false, flat: true })
    }
  })
  return { base: g.build(), height: [2.1, 2.5, 3.2][l - 1], lamps: [] }
}

// ------------------------------------------------------------------ lũy tre

/** One culm of living bamboo: arches over, jointed, leaves in hanging hands. Shared with the bamboo groves. */
export function culm(g: Geo, foot: V3, lean: V3, h: number, r: number, o: { stem: PalName; ring: PalName; leaf: PalName; leaf2: PalName; seg?: number; hands?: number; blade?: number; ph?: number; from?: number; blades?: number }) {
  const n = o.seg ?? 5, ph = o.ph ?? 0, k = 0.16
  const at = (t: number): V3 => [foot[0] + lean[0] * t * t, foot[1] + h * (t - 0.12 * t * t * Math.hypot(lean[0], lean[2]) / 1.4), foot[2] + lean[2] * t * t]
  const sway = (y: number): [number, number, number, number] => { const t = Math.max(0, (y - foot[1]) / h); return [k * t * t, 0, k * 0.6 * t * t, ph] }
  const anim: Sway = (_x, y) => sway(y)
  const rad = (t: number) => r * (1 - 0.62 * t)
  for (let i = 0; i < n; i++) {
    const a = at(i / n), b = at((i + 1) / n)
    rod(g, a, b, rad(i / n) * 1.0, rad((i + 1) / n) * 0.92, 6, o.stem, { cap: false, anim })
    if (i) rod(g, a, add(a, [0, 0.1, 0]), rad(i / n) * 1.32, rad(i / n) * 1.32, 6, o.ring, { cap: false, anim })
  }
  const hands = o.hands ?? 4, from = o.from ?? 0.5
  for (let i = 0; i < hands; i++) {
    const t = lerp(from, 1, hands > 1 ? i / (hands - 1) : 1), p = at(t), a = Math.atan2(lean[0], lean[2]) + (i % 2 ? 1.5 : -1.5) * (1 - t * 0.7) + ph
    const L = (o.blade ?? 1) * lerp(1, 0.82, t), hold: Sway = () => sway(p[1])
    spray(g, p, [Math.sin(a), 0.05, Math.cos(a)], o.blades ?? 3, L, L * 0.36, i % 2 ? o.leaf : o.leaf2, { spread: 2.5, droop: 0.5, line: 0.7, anim: hold })
  }
}

/** The hedge thickens from a green fence to a thorny wall to the golden bamboo Gióng fought with. */
export function luyTre(l: Level): BuildingModel {
  const g = new Geo(), rng = new Rng(50 + l)
  const K = [
    { n: 8, h: [2.5, 3.0], r: 0.17, stem: 'tre' as PalName, ring: 'treNon' as PalName, leaf: 'la' as PalName, leaf2: 'laSam' as PalName, blade: 1.05 },
    { n: 11, h: [3.1, 3.7], r: 0.2, stem: 'tre' as PalName, ring: 'treNon' as PalName, leaf: 'la' as PalName, leaf2: 'coSam' as PalName, blade: 1.15 },
    { n: 12, h: [3.8, 4.5], r: 0.23, stem: 'luaChin' as PalName, ring: 'son' as PalName, leaf: 'treNon' as PalName, leaf2: 'luaNon' as PalName, blade: 1.25 },
  ][l - 1]
  // the bank the hedge is rooted in
  const bank = [1.72, 1.42, 0.8, 0.18, -0.12].map((z, k) => Array.from({ length: 11 }, (_, i): V3 => [lerp(-3.4, 3.4, i / 10), [0, 0.2, 0.3, 0.2, 0][k] * (0.85 + 0.25 * Math.sin(i * 1.9 + k)), z + 0.07 * Math.sin(i * 2.3)]))
  sheet(g, bank, 'datSam', { flat: false })
  for (let i = 0; i < K.n; i++) {
    const x = lerp(-3.05, 3.05, i / (K.n - 1)) + rng.range(-0.1, 0.1), z = 0.8 + (i % 2 ? 0.34 : -0.3) + rng.range(-0.08, 0.08)
    culm(g, [x, 0.1, z], [rng.range(-0.5, 0.5), 0, (i % 2 ? 0.75 : -0.35) * rng.range(0.7, 1.2)], rng.range(K.h[0], K.h[1]), K.r * rng.range(0.9, 1.1), { stem: K.stem, ring: K.ring, leaf: K.leaf, leaf2: K.leaf2, hands: 3, blade: K.blade, ph: i * 1.3, from: 0.62, seg: 5 })
  }
  /** Sharpened stake leaning out over the ditch: shaft, then a cut point. */
  const pike = (x: number, y: number, out: number, up: number, r: number, c: PalName, tip: PalName) => {
    const a: V3 = [x, y, 1.05], b: V3 = [x, y + up, 1.05 + out], m = mix(a, b, 0.62)
    rod(g, a, m, r, r * 0.9, 6, c, { cap: false }); rod(g, m, b, r * 0.95, 0.005, 6, tip, { cap: false })
  }
  if (l === 1) for (const y of [0.75, 1.45]) bamboo(g, [-3.4, y, 1.05], [3.4, y + 0.06, 1.05], 0.12, 5, 'treNon', { ring: 'tre' })
  if (l === 2) {
    for (const y of [0.8, 1.6]) bamboo(g, [-3.4, y, 1.2], [3.4, y, 1.2], 0.13, 5, 'treNon', { ring: 'tre' })
    for (let i = 0; i < 9; i++) pike(lerp(-3.0, 3.0, i / 8), 0.5 + (i % 2) * 0.5, 1.75, 0.75, 0.15, 'treNon', 'vai')
  }
  if (l === 3) {
    // woven hurdle, pikes shod with gold, lashings of red cord
    g.box(6.8, 1.35, 0.14, 'romSam', { p: [0, 0.85, 1.32], line: 0.6 })
    const t: number[] = []
    for (let i = 0; i < 9; i++) { const x = lerp(-3.0, 3.0, i / 8); t.push(x - 0.36, 0.86, 1.4, x, 0.34, 1.4, x + 0.36, 0.86, 1.4, x - 0.36, 0.86, 1.4, x + 0.36, 0.86, 1.4, x, 1.38, 1.4) }
    g.tris(t, 'rom', { line: 0.5 })
    for (const y of [0.24, 1.52]) bamboo(g, [-3.4, y, 1.38], [3.4, y, 1.38], 0.13, 6, 'luaChin', { ring: 'son' })
    for (let i = 0; i < 8; i++) pike(lerp(-2.7, 2.7, i / 7), 0.7 + (i % 2) * 0.55, 1.7, 0.85, 0.17, 'son', 'vang')
  }
  return { base: g.build(), height: [3.0, 3.7, 4.5][l - 1], lamps: [] }
}

// ------------------------------------------------------------------ ruộng lúa

type P2 = [number, number]
const inside = (p: P2, q: P2[]) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > p[1] !== q[j][1] > p[1] && p[0] < ((q[j][0] - q[i][0]) * (p[1] - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c }
const away = (p: P2, q: P2[]) => { let m = 9; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [ax, az] = q[j], [bx, bz] = q[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(p[0] - ax - dx * t, p[1] - az - dz * t)) } return m }

/** Closed outline rounded off, the way banks are trodden rather than drawn. */
function soften(q: P2[], per = 3): P2[] {
  const out: P2[] = [], n = q.length
  for (let i = 0; i < n; i++) for (let k = 0; k < per; k++) {
    const t = k / per, a = q[(i + n - 1) % n], b = q[i], c = q[(i + 1) % n], d = q[(i + 2) % n]
    out.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)) as P2)
  }
  return out
}
/** Wet plot: water in a low earth bank. */
function plot(g: Geo, q: P2[], bank: PalName, w = 0.36, h = 0.26) {
  const t: number[] = [], c = q.reduce((s, p): P2 => [s[0] + p[0] / q.length, s[1] + p[1] / q.length], [0, 0] as P2)
  q.forEach((a, i) => { const b = q[(i + 1) % q.length]; t.push(c[0], 0.1, c[1], a[0], 0.1, a[1], b[0], 0.1, b[1]) })
  g.tris(t, 'chamNhat', { line: 0.4 })
  beam(g, [...q, q[0], q[1]].map((p): V3 => [p[0], 0, p[1]]), w, h, bank)
}
/** Walks rows across a plot. `f` gets each stretch that lies inside. */
function rows(q: P2[], ang: number, row: number, edge: number, f: (at: (d: number) => V3, len: number, k: number) => void) {
  const c = Math.cos(ang), s = Math.sin(ang), pt = (u: number, v: number): V3 => [u * c - v * s, 0.08, u * s + v * c]
  let k = 0
  for (let v = -3.4; v <= 3.4; v += row) {
    let a: number | null = null
    for (let u = -3.6; u <= 3.6; u += 0.08) {
      const p = pt(u, v), ok = inside([p[0], p[2]], q) && away([p[0], p[2]], q) > edge
      if (ok && a === null) a = u
      if (!ok && a !== null) { const a0 = a, L = u - a; if (L > 0.4) f(d => pt(a0 + d, v), L, k++); a = null }
    }
  }
}
/**
 * A row of standing rice drawn as a braid: stalks along the middle, ears falling left and right like the
 * strokes of a feather. Reads as grain from above and rolls when the wind crosses it.
 */
function braid(g: Geo, at: (d: number) => V3, len: number, o: { h: number; ear: number; step: number; stalk: PalName; grain: PalName; tip?: PalName; ph: number }) {
  const y0 = at(0)[1], sway: Sway = (x, y, z) => { const k = Math.max(0, y - y0); return [0.13 * k, 0, 0.1 * k, x * 1.1 + z * 0.7 + o.ph] }
  const n = Math.max(2, Math.round(len / o.step)), stalk: number[] = [], grain: number[] = [], tip: number[] = []
  for (let i = 0; i <= n; i++) {
    const d = (i / n) * len, p = at(d), q = at(Math.min(len, d + 0.05)), b = at(Math.max(0, d - 0.05))
    const l = Math.hypot(q[0] - b[0], q[2] - b[2]) || 1, f: V3 = [(q[0] - b[0]) / l, 0, (q[2] - b[2]) / l], r: V3 = [-f[2], 0, f[0]]
    const top: V3 = [p[0], y0 + o.h * (0.92 + 0.16 * ((i * 7) % 3) / 2), p[2]]
    if (i < n) { const p1 = at(((i + 1) / n) * len), t1: V3 = [p1[0], y0 + o.h * 0.95, p1[2]]; for (const s of [1, -1]) { const A = add(p, r, s * 0.1), B = add(p1, r, s * 0.1); s > 0 ? stalk.push(...A, ...top, ...B, ...B, ...top, ...t1) : stalk.push(...A, ...B, ...top, ...B, ...t1, ...top) } }
    for (const s of [1, -1]) {
      const e = add(add(add(top, r, s * o.ear * 0.8), f, o.ear * 0.62), [0, 1, 0], -o.ear * 0.62), m = add(mix(top, e, 0.5), [0, 1, 0], o.ear * 0.2)
      const a = add(add(m, f, o.ear * 0.24), r, -s * o.ear * 0.14), c = add(add(m, f, -o.ear * 0.24), r, s * o.ear * 0.14)
      ;(o.tip && i % 3 === 0 ? tip : grain).push(...(s > 0 ? [...top, ...a, ...e, ...top, ...e, ...c] : [...top, ...e, ...a, ...top, ...c, ...e]))
    }
  }
  g.tris(stalk, o.stalk, { line: 0.3, anim: sway }).tris(grain, o.grain, { line: 0.4, anim: sway })
  if (tip.length) g.tris(tip, o.tip!, { line: 0.4, anim: sway })
}

const FIELD: P2[][] = [
  [[-3.0, -0.35], [-0.42, -0.1], [-0.2, 1.4], [-0.62, 2.95], [-2.0, 2.45], [-2.85, 1.2]],
  [[0.12, -0.05], [2.95, -0.6], [3.02, 0.7], [2.25, 2.1], [0.8, 2.9], [0.3, 1.4]],
  [[-2.75, -1.0], [-1.6, -2.5], [0.3, -3.0], [2.1, -2.35], [2.85, -1.25], [0.0, -0.62]],
].map(q => soften(q as P2[]))
const DRIFT = [0.25, -0.3, 0.06]

function egret(g: Geo) {
  both(g, () => rod(g, [0.07, 0, 0], [0.06, 0.45, 0], 0.035, 0.035, 4, 'muc', { cap: false }))
  g.sphere(0.27, 8, 6, 'trang', { p: [0, 0.62, -0.05], s: [0.8, 0.85, 1.5] })
  g.tube([[0, 0.7, 0.25], [0, 1.02, 0.46], [0, 1.28, 0.3], [0, 1.44, 0.42]], t => 0.1 - 0.02 * t, 'trang', { seg: 7, rad: 5 })
  rod(g, [0, 1.45, 0.42], [0, 1.34, 0.86], 0.06, 0.01, 4, 'lua', { cap: false }); leaf(g, [0, 0.64, -0.3], [0, -0.1, -1], 0.5, 0.32, 'trang', { droop: 0.1 })
}

function ruong1(): BuildingModel {
  const g = new Geo()
  FIELD.forEach((q, k) => {
    plot(g, q, 'datSam')
    rows(q, DRIFT[k], 0.56, 0.36, (at, len, r) => {
      const n = Math.max(1, Math.round(len / 0.44))
      for (let i = 0; i <= n; i++) {
        const p = at((i / n) * len)
        for (const a of [0.5, 2.6, 4.7]) leaf(g, p, [Math.sin(a + i + r) * 0.55, 1, Math.cos(a + i + r) * 0.55], 0.5, 0.2, 'luaNon', { droop: 0, line: 0.5, anim: (x, y, z) => [0.09 * y, 0, 0.06 * y, x * 0.9 + z * 0.5] })
      }
    })
  })
  g.at([1.7, 0.08, 0.55], () => egret(g), [0, 0.7, 0])
  return { base: g.build(), height: 1.4, lamps: [] }
}
function ruong2(): BuildingModel {
  const g = new Geo()
  FIELD.forEach((q, k) => {
    plot(g, q, k === 1 ? 'coSam' : 'datSam', 0.38, 0.3)
    rows(q, DRIFT[k], 0.6, 0.4, (at, len, r) => braid(g, at, len, { h: 0.72, ear: 0.42, step: 0.3, stalk: 'la', grain: 'luaNon', tip: 'treNon', ph: r + k }))
  })
  // a bamboo pipe carries water from plot to plot
  bamboo(g, [-0.55, 0.75, -1.35], [0.02, 0.5, 0.75], 0.17, 3, 'treNon', { ring: 'tre' })
  for (const [x, z, h] of [[-0.42, -0.9, 0.7], [-0.06, 0.45, 0.52]]) for (const s of [1, -1]) rod(g, [x + 0.26 * s, 0, z], [x - 0.12 * s, h + 0.28, z], 0.07, 0.07, 5, 'go', { cap: false })
  return { base: g.build(), height: 1.1, lamps: [] }
}
/** Terraces stepping up to the back, heavy with ripe rice, watched by a scarecrow in a leaf hat. */
function ruong3(): BuildingModel {
  const g = new Geo(), STEP = 0.62, N = 12
  // contours, front to back: each is a shallow smile, so the steps wrap the hill
  const curve = (k: number, u: number, y: number): V3 => {
    const z = [3.05, 1.4, -0.3, -1.9, -3.05][k], w = [1.7, 2.85, 3.15, 2.6, 1.5][k], bend = [0.55, 0.42, 0.5, 0.55, 0][k]
    return [u * w, y, z - bend * u * u + 0.1 * Math.sin(u * 3 + k * 2)]
  }
  const line = (k: number, y: number) => Array.from({ length: N + 1 }, (_, i) => curve(k, (i / N) * 2 - 1, y))
  for (let k = 0; k < 4; k++) {
    const y = k * STEP, lo = line(k, y + 0.14), hi = line(k + 1, y + 0.14)
    sheet(g, [lo, hi], 'chamNhat', { line: 0.4 })
    const rim = [hi[0], ...lo, hi[N]], set = (h: number) => rim.map((p): V3 => [p[0], h, p[2]])
    sheet(g, [set(0), set(y + 0.2)], 'datSam', { flat: false })
    beam(g, set(y + 0.1), 0.32, 0.18, k % 2 ? 'coSam' : 'co')
    for (let r = 0; r < 3; r++) {
      const f = (r + 0.66) / 3.35, at = (d: number): V3 => { const u = -0.84 + d * 1.68, a = curve(k, u, 0), b = curve(k + 1, u, 0); return [lerp(a[0], b[0], f), y + 0.14, lerp(a[2], b[2], f)] }
      const wide = Math.hypot(at(1)[0] - at(0)[0], at(1)[2] - at(0)[2])
      braid(g, d => at(d / wide), wide, { h: 0.62, ear: 0.46, step: 0.34, stalk: 'luaNon', grain: 'luaChin', tip: 'rom', ph: r * 0.8 + k })
    }
  }
  g.at([1.0, STEP + 0.1, 0.72], () => {
    rod(g, [0, 0, 0], [0, 2.0, 0], 0.09, 0.08, 5, 'go'); rod(g, [-0.95, 1.42, 0], [0.95, 1.52, 0], 0.08, 0.08, 5, 'go')
    g.lathe([[0.4, 0.72], [0.32, 1.2], [0.14, 1.58]], 7, 'datDam'); g.sphere(0.27, 8, 6, 'vai', { p: [0, 1.82, 0] })
    both(g, (_, s) => { beam(g, [[0.12, 1.36, 0], [0.85, 1.42, 0]], 0.14, 0.26, 'datDam'); leaf(g, [0.88, 1.5, 0], [0.4, -1, 0.1], 0.85, 0.28, 'son', { droop: 0, anim: (_x, yy) => [0.16 * (1.5 - yy), 0, 0.12 * (1.5 - yy), s] }) })
    g.at([0, 0.55, 0], () => leafHat(g, undefined, 0.66))
  }, [0, 0.25, 0.05])
  return { base: g.build(), height: 3.3, lamps: [] }
}
export const ruong = (l: Level) => [ruong1, ruong2, ruong3][l - 1]()
