/** Places people live, pray and work in: stilt house, shrine, foundry. */
import type { BuildingModel } from '../types.ts'
import {
  Geo, HEART, Rng, TAU, add, annulus, annulusAt, beam, both, clad, fascia, flat, hipRoof, jar, leaf, lerp, loft, mix, petals, polar, rod, saw, sawBelt,
  sawRing, sheet, sun, turned, type Hip, type PalName, type Skin, type Slope, type V3,
} from './kit.ts'
import { crane, lac, turtle } from './beasts.ts'
import type { Level } from './towers.ts'

/** Tiled hip roof with fascia, lime ridges and prow corners. Returns the slopes for further trimming. */
export function tiled(g: Geo, H: Hip, o: { rows: number; n: number; top: PalName; under: PalName; alt?: PalName; ridge: PalName; trim: PalName; thick?: number; curl?: number; soffit?: PalName; gable?: PalName; cols?: number; line?: number }) {
  const R = hipRoof(H), k = o.thick ?? 0.2, c = o.curl ?? 1, line = o.line ?? 0.35
  const skin = { top: o.top, under: o.under, alt: o.alt, line, lift: 0.075 }
  const sideRows = Math.max(1, Math.round(o.rows * R.gc))
  for (const S of [R.front, R.back]) { clad(g, S, { ...skin, rows: o.rows, n: o.n, taper: R.taperF, cols: o.cols ?? 10 }); fascia(g, S, o.cols ?? 10, 0.17, o.trim) }
  for (const S of [R.right, R.left]) { clad(g, S, { ...skin, rows: sideRows, n: Math.max(3, Math.round((o.n * H.d) / H.w)), taper: R.taperS, cols: 6 }); fascia(g, S, 6, 0.17, o.trim) }
  // hip ridges run down to the corner and flick up like the tail of a phoenix
  const hip = Array.from({ length: 4 }, (_, i) => R.hip((3 - i) / 3)), e = R.hip(0)
  const curl: V3[] = [add(e, [0.2 * c, 0.16 * c, 0.2 * c]), add(e, [0.34 * c, 0.5 * c, 0.34 * c]), add(e, [0.26 * c, 0.82 * c, 0.26 * c])]
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.at([0, 0, 0], () => beam(g, [...hip, ...curl], t => k * (t < 0.6 ? 1 : 1 - (t - 0.6) * 1.9), t => k * (t < 0.6 ? 0.9 : 0.9 - (t - 0.6) * 1.5), o.ridge), [0, 0, 0], [sx, 1, sz])
  const gab = H.gab ?? 1
  if (H.cut === undefined) {
    if (gab < 1) both(g, () => {
      const z = R.gableZ, x = H.ridge
      g.tris([x - 0.12, R.gableY, z, x - 0.12, R.gableY, -z, x - 0.12, R.ridgeY, 0], o.gable ?? 'goSam')
      for (const s of [1, -1]) beam(g, [[x, R.gableY, s * z], [x, R.ridgeY, 0]], k, k * 0.8, o.ridge)
    })
    beam(g, [-1.1, -0.8, 0, 0.8, 1.1].map((u): V3 => [u * (H.ridge + 0.12), R.ridgeY - 0.06 + 0.3 * c * Math.max(0, Math.abs(u) - 0.72), 0]), k * 1.15, k * 1.3, o.ridge)
  }
  if (o.soffit) { const y = H.y - 0.12, w = H.w * 0.97, d = H.d * 0.97; g.tris([-w, y, -d, w, y, -d, w, y, d, -w, y, -d, w, y, d, -w, y, d], o.soffit) }
  return R
}

/** Thatch: long ragged teeth of straw, each course standing well off the one below. */
const STRAW = { top: 'rom', under: 'romSam', jag: 0.8, lift: 0.14, bite: 0.72, line: 0.7 } as const

// ------------------------------------------------------------------ nhà sàn

/** Ridged roof: S(s,v) from the eave to a ridge that may sag or sweep. */
function saddle(o: { eave: number; d: number; y: number; ridge: number; h: number; rise: number; eaveRise?: number; belly?: number }): Slope {
  return (s, v) => {
    const u = s * 2 - 1
    const x = u * lerp(o.eave, o.ridge, v), y0 = o.y + (o.eaveRise ?? 0) * u * u, y1 = o.y + o.h + o.rise * u * u
    return [x, lerp(y0, y1, v) - (o.belly ?? 0) * Math.sin(Math.max(0, Math.min(1, v)) * Math.PI), o.d * (1 - v)]
  }
}
/** Closed gable end between the two slopes, a little inside the edge. */
function gable(g: Geo, S: Slope, inset: number, floor: number, c: PalName, side: number) {
  const s = side > 0 ? 1 - inset : inset, p = [0.02, 0.35, 0.7, 1].map(v => S(s, v)), q = p.map((a): V3 => [a[0], a[1], -a[2]])
  const base = (a: V3): V3 => [a[0], floor, a[2]]
  sheet(g, side > 0 ? [[base(p[0]), base(q[0])], ...p.map((a, i) => [a, q[i]])] : [[base(q[0]), base(p[0])], ...p.map((a, i) => [q[i], a])], c)
}

function san1(): BuildingModel {
  const g = new Geo(), fl = 1.15
  for (const x of [-1.25, 0, 1.25]) for (const z of [-0.85, 0.85]) rod(g, [x * 1.08, 0, z * 1.08], [x, fl, z], 0.17, 0.15, 6, 'go', { cap: false })
  g.box(3.1, 0.18, 2.5, 'go', { p: [0, fl, 0.12] })
  g.box(2.5, 1.0, 1.7, 'rom', { p: [0, fl + 0.55, -0.08], line: 0.8 })
  const t: number[] = []
  for (const x of [-0.98, 0.98]) for (const y of [0.35, 0.78]) t.push(x - 0.22, fl + y, 0.78, x, fl + y - 0.17, 0.78, x + 0.22, fl + y, 0.78, x - 0.22, fl + y, 0.78, x + 0.22, fl + y, 0.78, x, fl + y + 0.17, 0.78)
  g.tris(t, 'romSam', { line: 0.6 })
  g.box(0.72, 0.95, 0.08, 'goSam', { p: [0, fl + 0.55, 0.78] })
  // shaggy thatch, sagging in the middle
  const S = saddle({ eave: 2.05, d: 1.75, y: 1.75, ridge: 1.75, h: 1.75, rise: 0.22 })
  const thatch: Skin = { rows: 4, n: 10, ...STRAW, cols: 6 }
  clad(g, S, { ...thatch, rng: new Rng(5) }); clad(g, turned(S), { ...thatch, rng: new Rng(9) })
  for (const s of [-1, 1]) gable(g, S, 0.09, 1.9, 'romSam', s)
  both(g, () => for2(s => rod(g, S(1, -0.12).map((v, i) => (i === 2 ? v * s : v)) as V3, add(S(1, 1), [0.02, 0.42, -0.3 * s]), 0.09, 0.08, 5, 'go')))
  // ridge cap pinned with crossed sticks
  beam(g, [0, 0.25, 0.5, 0.75, 1].map(s => add(S(s, 1), [0, -0.08, 0])), 0.5, 0.24, 'romSam')
  for (const s of [0.16, 0.39, 0.62, 0.85]) { const p = S(s, 1); for (const k of [1, -1]) rod(g, add(p, [0, -0.22, 0.42 * k]), add(p, [0, 0.42, -0.2 * k]), 0.055, 0.05, 5, 'goSam', { cap: false }) }
  // a gourd vine has climbed the roof
  const vine: V3[] = [[0.06, 0.05], [0.2, 0.3], [0.38, 0.22], [0.55, 0.42], [0.74, 0.34], [0.88, 0.6]].map(([s, v]) => add(S(s, v), [0, 0.2, 0.08]))
  g.tube(vine, 0.05, 'la', { seg: 14, rad: 4 })
  for (const [s, v, a] of [[0.12, 0.42, 0.4], [0.3, 0.12, 2.6], [0.47, 0.5, -0.5], [0.64, 0.24, 3.4], [0.8, 0.64, 0.9], [0.93, 0.4, 2.0]]) flat(g, HEART, 'la', { p: add(S(s, v), [0, 0.24, 0.12]), r: [-0.72, 0, a] })
  for (const [s, v, r] of [[0.22, 0.44, 0.27], [0.42, 0.05, 0.23], [0.72, 0.08, 0.3], [0.62, 0.55, 0.2]]) { const q = add(S(s, v), [0, 0.22, 0.12]); g.sphere(r, 8, 6, 'treNon', { p: q }); g.sphere(r * 0.62, 7, 5, 'treNon', { p: add(q, [0.02, r * 0.95, -r * 0.7]) }) }
  both(g, () => rod(g, [0.36, 0, 2.3], [0.32, fl + 0.45, 1.2], 0.085, 0.08, 5, 'goSam'))
  for (let i = 0; i < 4; i++) { const p = mix([0, 0, 2.3], [0, fl, 1.4], (i + 0.75) / 4); rod(g, [-0.36, p[1], p[2]], [0.36, p[1], p[2]], 0.075, 0.075, 4, 'go', { cap: false }) }
  g.at([1.7, 0, 1.0], () => jar(g, 0.85, 'datDam', 'vai')); g.at([-1.75, 0, 0.7], () => jar(g, 0.65, 'phuSa', null))
  return { base: g.build(), height: 3.9, lamps: [[0, 1.8, 1.4]] }
}
const for2 = (f: (s: number) => void) => { f(1); f(-1) }

/** Timber house under terracotta tile, with the open drying terrace where guests share the wine jar. */
function san2(): BuildingModel {
  const g = new Geo(), fl = 1.35, cx = -0.72
  for (const x of [-2.15, -0.75, 0.65, 2.1]) for (const z of [-1.05, 1.25]) { g.cyl(0.24, 0.3, 0.16, 6, 'da', { p: [x, 0, z] }); rod(g, [x, 0.1, z], [x, fl, z], 0.17, 0.16, 6, 'go', { cap: false }) }
  g.box(4.75, 0.2, 2.75, 'goSam', { p: [0, fl, 0.1] })
  for (const z of [-0.85, -0.2, 0.45, 1.1]) g.box(1.5, 0.07, 0.5, 'rom', { p: [1.6, fl + 0.12, z], line: 0.7 })
  g.box(2.9, 1.2, 1.8, 'go', { p: [cx, fl + 0.66, -0.2] })
  g.box(0.74, 1.02, 0.1, 'goSam', { p: [cx + 0.7, fl + 0.6, 0.72] })
  for (const x of [cx - 0.95, cx - 0.1]) { g.box(0.62, 0.56, 0.1, 'rom', { p: [x, fl + 0.74, 0.72] }); g.box(0.12, 0.62, 0.14, 'goSam', { p: [x, fl + 0.74, 0.74] }) }
  const S0 = saddle({ eave: 1.95, d: 1.95, y: 2.2, ridge: 1.75, h: 1.85, rise: 0.26, eaveRise: 0.1 })
  const S: Slope = (s, v) => add(S0(s, v), [cx, 0, 0.08]), B: Slope = (s, v) => add(turned(S0)(s, v), [cx, 0, 0.08])
  const tile: Skin = { rows: 4, n: 9, top: 'phuSa', under: 'ngoiSam', lift: 0.08, line: 0.4, cols: 8 }
  for (const T of [S, B]) { clad(g, T, tile); fascia(g, T, 8, 0.18, 'goSam') }
  g.at([cx, 0, 0.08], () => {
    for (const s of [-1, 1]) gable(g, S0, 0.07, 2.35, 'rom', s)
    beam(g, [0, 0.25, 0.5, 0.75, 1].map(s => add(S0(s, 1), [0, -0.05, 0])), 0.36, 0.28, 'goSam')
    // "khau cút": gable boards that cross over the ridge and curl like fern heads
    both(g, () => for2(s => {
      const lo = S0(1, -0.06), hi = S0(1, 1), x = lo[0]
      beam(g, [[x + 0.02, lo[1], lo[2] * s], [hi[0] + 0.05, hi[1] + 0.04, 0], [hi[0] + 0.1, hi[1] + 0.62, -0.5 * s], [hi[0] + 0.1, hi[1] + 1.0, -0.3 * s], [hi[0] + 0.1, hi[1] + 0.84, 0]], t => 0.24 - 0.08 * t, 0.2, 'rom', { up: [1, 0, 0] })
    }))
  })
  // terrace: rail, jar with its drinking straws, chillies drying on a round tray, indigo cloth over the rail
  for (const [x, z] of [[2.25, 1.35], [2.25, 0.1], [2.25, -1.15], [1.1, 1.35]]) rod(g, [x, fl, z], [x, fl + 0.72, z], 0.09, 0.09, 6, 'go')
  rod(g, [2.25, fl + 0.64, -1.25], [2.25, fl + 0.64, 1.45], 0.08, 0.08, 5, 'tre'); rod(g, [1.0, fl + 0.64, 1.35], [2.35, fl + 0.64, 1.35], 0.08, 0.08, 5, 'tre')
  g.at([1.62, fl + 0.14, -0.55], () => {
    jar(g, 1.0, 'datDam', 'la')
    for (const a of [0.4, 2.3, 4.3]) g.tube([[0, 0.9, 0], polar(0.18, a, 1.4), polar(0.5, a, 1.46), polar(0.66, a, 1.16)], 0.05, 'treNon', { seg: 5, rad: 4 })
  })
  g.at([1.62, fl + 0.16, 0.68], () => { g.cyl(0.52, 0.46, 0.1, 12, 'romSam'); annulusAt(g, 0.44, 0.11, 'son', {}, 10) })
  const cloth = [0, 0.33, 0.66, 1].map(k => [0.9, -0.5].map((z, i): V3 => [2.34 + 0.05 * Math.sin(k * 5 + i), fl + 0.72 - k * 0.8, z - 0.55]))
  sheet(g, [...cloth].reverse(), 'cham', { anim: (_x, y) => [0.05 * (fl + 0.72 - y), 0, 0.03 * (fl + 0.72 - y), 0.5] })
  sheet(g, [cloth[2], cloth[1]].map(r => r.map(p => add(p, [0.03, 0.06, 0]))), 'giay', { anim: (_x, y) => [0.05 * (fl + 0.72 - y), 0, 0.03 * (fl + 0.72 - y), 0.5] })
  both(g, () => rod(g, [0.44, 0, 2.5], [0.4, fl + 0.55, 1.5], 0.11, 0.1, 6, 'goSam'))
  for (let i = 0; i < 5; i++) { const p = mix([0, 0, 2.5], [0, fl, 1.6], (i + 0.75) / 5); g.box(0.8, 0.1, 0.2, 'go', { p }) }
  return { base: g.build(), height: 5.0, lamps: [[-0.1, 2.3, 1.4]] }
}

/** The boat-roofed house engraved on the drums: ridge longer than the eaves, ends swept high, a bird on top. */
function san3(): BuildingModel {
  const g = new Geo(), fl = 1.45
  for (const x of [-1.75, -0.6, 0.6, 1.75]) for (const z of [-1.0, 1.0]) {
    g.cyl(0.25, 0.3, 0.2, 7, 'da', { p: [x, 0, z] }); rod(g, [x, 0.15, z], [x, fl, z], 0.19, 0.17, 7, 'son', { cap: false })
    g.cyl(0.22, 0.22, 0.14, 7, 'vang', { p: [x, 0.75, z] })
  }
  beam(g, [[-2.45, fl + 0.12, 0], [-1.9, fl - 0.08, 0], [1.9, fl - 0.08, 0], [2.45, fl + 0.12, 0]], 2.75, 0.24, 'sonSam')
  both(g, () => saw(g, [0, fl - 0.04, 1.385], [1.95, fl - 0.04, 1.385], [0, 0.17, 0], 5, 'vang', { line: 0.5 }))
  // walls lean outward like the hull of a boat
  loft(g, [0, 1].map(k => { const w = 1.55 + k * 0.35, d = 0.85 + k * 0.12, y = fl + 0.14 + k * 1.15; return [[-w, y, -d], [w, y, -d], [w, y, d], [-w, y, d]] as V3[] }), 'go', { flat: true })
  g.at([0, fl + 0.7, 0.95], () => { annulus(g, 0.42, 0.52, 14, 'vang'); annulus(g, 0, 0.42, 14, 'sonSam'); g.at([0, 0.02, 0], () => sun(g, 0.13, 0.4, 8, 0.08, 'vang')) }, [Math.PI / 2 - 0.1, 0, 0])
  for (const x of [-1.1, 1.1]) g.box(0.62, 0.85, 0.1, 'goSam', { p: [x, fl + 0.66, 0.95], r: [0.1, 0, 0] })
  const S = saddle({ eave: 1.95, d: 1.8, y: 2.35, ridge: 2.85, h: 1.55, rise: 1.45, eaveRise: 0.16, belly: 0.1 })
  const skin: Skin = { rows: 4, n: 11, top: 'ngoi', under: 'ngoiSam', lift: 0.08, line: 0.35, cols: 10 }
  for (const T of [S, turned(S)]) {
    clad(g, T, skin)
    // gilt band of saw teeth along the eave
    const e = Array.from({ length: 11 }, (_, i) => i / 10)
    sheet(g, [e.map(s => add(T(s, 0), [0, -0.2, 0])), e.map(s => T(s, 0))], 'vang')
  }
  for (const s of [-1, 1]) {
    gable(g, S, 0.1, 2.3, 'sonSam', s)
    // concentric rings on the gable, as on the drums
    const c = S(s > 0 ? 0.9 : 0.1, 0.42)
    g.at([c[0] + s * 0.05, c[1] + 0.02, 0], () => { annulus(g, 0.24, 0.36, 10, 'vang'); annulus(g, 0, 0.13, 8, 'vang') }, [0, 0, -s * Math.PI / 2])
  }
  const N = 12, ridge = Array.from({ length: N + 1 }, (_, i) => add(S(i / N, 1), [0, -0.04, 0]))
  beam(g, ridge, 0.34, 0.26, 'vang')
  // the ridge ends as two bird heads with long beaks
  both(g, () => {
    const e = S(1, 1)
    for2(s => beam(g, [0.0, 0.35, 0.7, 1].map(v => { const p = S(1, v); return [p[0] + 0.03, p[1] - 0.04, p[2] * s] as V3 }), 0.2, 0.16, 'vang', { up: [1, 0.2, 0] }))
    beam(g, [e, add(e, [0.24, 0.42, 0]), add(e, [0.2, 0.74, 0]), add(e, [-0.06, 0.86, 0])], t => 0.32 - 0.14 * t, t => 0.28 - 0.1 * t, 'vang')
    rod(g, add(e, [0.12, 0.8, 0]), add(e, [0.86, 0.66, 0]), 0.1, 0.01, 5, 'dong')
    leaf(g, add(e, [0.0, 0.88, 0]), [-0.7, 0.8, 0], 0.62, 0.26, 'son', { droop: 0.1 })
  })
  g.at([0, S(0.5, 1)[1] + 0.42, 0], () => lac(g, 1.45, 'vang', 'son'), [0, Math.PI / 2, 0])
  both(g, () => rod(g, [0.5, 0, 2.55], [0.44, fl + 0.5, 1.5], 0.12, 0.11, 6, 'son'))
  for (let i = 0; i < 5; i++) { const p = mix([0, 0, 2.55], [0, fl, 1.6], (i + 0.75) / 5); g.box(0.88, 0.1, 0.22, 'go', { p }) }
  return { base: g.build(), height: 5.9, lamps: [[0, 2.6, 1.7]] }
}
export const nhaSan = (l: Level) => [san1, san2, san3][l - 1]()

// ------------------------------------------------------------------ miếu thờ

/** Bronze censer on three legs, its breath glowing jade, joss sticks standing in the ash. */
function censer(g: Geo, k: number) {
  g.at([0, 0, 0], () => {
    for (let i = 0; i < 3; i++) { const a = 0.5 + (i / 3) * TAU; beam(g, [polar(0.42, a), polar(0.46, a, 0.22), polar(0.3, a, 0.45)], 0.16, 0.12, 'dong') }
    g.lathe([[0.18, 0.36], [0.44, 0.5], [0.5, 0.72], [0.4, 0.9], [0.52, 1.0]], 10, 'dong')
    annulusAt(g, 0.46, 0.96, 'linh', {}, 10)
    both(g, () => beam(g, [[0.44, 0.72, 0], [0.72, 0.86, 0], [0.66, 1.16, 0]], 0.12, 0.12, 'dong'))
    for (const [x, z] of [[0, 0.05], [0.16, -0.08], [-0.15, -0.06]]) { rod(g, [x, 0.95, z], [x * 1.5, 1.75, z * 1.5], 0.045, 0.04, 4, 'son', { cap: false }); g.ball(0.075, 0, 'lua', { p: [x * 1.5, 1.77, z * 1.5] }) }
  }, [0, 0, 0], k)
}
const GLAZE = { top: 'dongRi', under: 'laSam', ridge: 'giay', trim: 'son' } as const

function shrineHall(g: Geo, w: number, d: number, y0: number, h: number) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.lathe([[0.27, 0], [0.3, 0.09], [0.18, 0.2]], 8, 'da', { p: [sx * w, y0, sz * d] })
    g.cyl(0.16, 0.18, h, 8, 'son', { p: [sx * w, y0 + 0.12, sz * d] })
    g.cyl(0.2, 0.2, 0.14, 8, 'vang', { p: [sx * w, y0 + h - 0.22, sz * d] })
  }
  g.box(w * 2 - 0.1, h, 0.12, 'sonSam', { p: [0, y0 + h / 2 + 0.1, -d + 0.1] })
  both(g, () => g.box(0.12, h, d * 1.3, 'sonSam', { p: [w - 0.02, y0 + h / 2 + 0.1, -d * 0.3] }))
  g.box(w * 2 + 0.5, 0.22, 0.24, 'son', { p: [0, y0 + h, d] })
  saw(g, [-w + 0.15, y0 + h - 0.1, d + 0.05], [w - 0.15, y0 + h - 0.1, d + 0.05], [0, -0.26, 0], 5, 'vang')
  // altar with a sun of gold
  g.box(w * 1.2, 0.5, 0.4, 'son', { p: [0, y0 + 0.36, -d + 0.45] })
  g.at([0, y0 + 0.95, -d + 0.22], () => { annulus(g, 0, 0.36, 12, 'dongRi'); g.at([0, 0.02, 0], () => sun(g, 0.13, 0.34, 8, 0.08, 'vang')) }, [Math.PI / 2, 0, 0])
}

function mieu1(): BuildingModel {
  const g = new Geo()
  g.box(3.3, 0.3, 3.1, 'daSam', { p: [0, 0.15, -0.1] }); g.box(2.7, 0.28, 2.4, 'da', { p: [0, 0.42, -0.35] })
  g.box(1.1, 0.2, 0.5, 'da', { p: [0, 0.38, 1.1] })
  shrineHall(g, 0.95, 0.72, 0.55, 1.35)
  const R = tiled(g, { w: 1.75, d: 1.5, y: 1.95, h: 1.4, ridge: 0.62, gab: 0.55, lift: 0.5, out: 0.28 }, { rows: 4, n: 8, ...GLAZE, soffit: 'goSam', cols: 8 })
  g.sphere(0.24, 8, 6, 'vang', { p: [0, R.ridgeY + 0.4, 0] })
  g.at([0, 0.28, 1.72], () => censer(g, 0.85))
  return { base: g.build(), height: 3.9, lamps: [[0, 1.3, 1.9]] }
}
function mieu2(): BuildingModel {
  const g = new Geo()
  g.box(3.9, 0.34, 3.6, 'daSam', { p: [0, 0.17, -0.1] }); g.box(3.2, 0.32, 2.7, 'da', { p: [0, 0.5, -0.45] }); g.box(1.3, 0.22, 0.5, 'da', { p: [0, 0.44, 1.15] })
  g.at([0, 0, -0.45], () => {
    shrineHall(g, 1.15, 0.85, 0.66, 1.4)
    tiled(g, { w: 2.0, d: 1.7, y: 2.15, h: 1.9, ridge: 0.6, gab: 1, lift: 0.52, out: 0.28, cut: 0.42 }, { rows: 2, n: 9, ...GLAZE, soffit: 'goSam', cols: 8 })
    g.box(2.2, 0.75, 1.75, 'son', { p: [0, 3.1, 0] })
    for (const x of [-0.7, 0, 0.7]) g.box(0.4, 0.4, 0.1, 'vang', { p: [x, 3.22, 0.88] })
    const R = tiled(g, { w: 1.62, d: 1.35, y: 3.35, h: 1.3, ridge: 0.6, gab: 0.55, lift: 0.48, out: 0.28 }, { rows: 3, n: 7, ...GLAZE, soffit: 'goSam', cols: 8 })
    g.lathe([[0.1, 0], [0.26, 0.16], [0.2, 0.36], [0.0, 0.62]], 8, 'vang', { p: [0, R.ridgeY + 0.16, 0] })
  })
  both(g, () => g.at([1.7, 0.3, 1.42], () => { g.box(0.42, 1.5, 0.42, 'giay', { p: [0, 0.75, 0] }); g.box(0.56, 0.14, 0.56, 'da', { p: [0, 1.5, 0] }); petals(g, 6, [0.12, 1.56], [0.28, 1.74], [0.1, 2.1], 'sen', 'son') }))
  g.at([0, 0.34, 1.68], () => censer(g, 0.95))
  return { base: g.build(), height: 5.2, lamps: [[0, 1.5, 1.9]] }
}
function mieu3(): BuildingModel {
  const g = new Geo()
  g.lathe([[2.6, 0], [2.55, 0.26], [2.3, 0.3]], 16, 'daSam'); annulusAt(g, 2.34, 0.3, 'da', {}, 16)
  g.at([0, 0.32, 0], () => sawRing(g, 2.2, 1.95, 28, 'dongRi', { line: 0.5 }))
  g.at([0, 0.1, -0.55], () => {
    g.box(3.3, 0.4, 2.7, 'da', { p: [0, 0.4, 0] })
    shrineHall(g, 1.2, 0.9, 0.6, 1.5)
    tiled(g, { w: 2.1, d: 1.75, y: 2.2, h: 2.0, ridge: 0.7, gab: 1, lift: 0.62, out: 0.32, cut: 0.42 }, { rows: 2, n: 9, ...GLAZE, ridge: 'vang', soffit: 'goSam', cols: 8 })
    g.box(2.35, 0.8, 1.8, 'son', { p: [0, 3.2, 0] })
    for (const x of [-0.78, 0, 0.78]) g.box(0.44, 0.44, 0.1, 'vang', { p: [x, 3.34, 0.9] })
    const R = tiled(g, { w: 1.75, d: 1.45, y: 3.5, h: 1.35, ridge: 0.85, gab: 0.55, lift: 0.56, out: 0.3 }, { rows: 3, n: 8, ...GLAZE, ridge: 'vang', soffit: 'goSam', cols: 8 })
    // sun on the ridge between two flames
    g.at([0, R.ridgeY + 0.55, 0], () => { annulus(g, 0, 0.3, 12, 'son'); g.at([0, 0.02, 0], () => sun(g, 0.12, 0.28, 8, 0.05, 'vang')); sawRing(g, 0.32, 0.5, 9, 'vang') }, [Math.PI / 2, 0, 0])
  })
  both(g, () => g.at([1.75, 0.3, 1.2], () => { turtle(g, 0.52, { plate: 'dong', shell: 'dongRi', rim: 'dong', skin: 'dong' }); g.at([0, 0.34, -0.02], () => crane(g, 2.7, 'dong', 'vang')) }, [0, -0.25, 0]))
  g.at([0, 0.34, 1.65], () => censer(g, 1.05))
  return { base: g.build(), height: 5.9, lamps: [[0, 1.7, 1.9]] }
}
export const mieu = (l: Level) => [mieu1, mieu2, mieu3][l - 1]()

// ------------------------------------------------------------------ lò đúc

/** Arched mouth full of fire on a wall that leans back, facing +z. */
function fireMouth(g: Geo, w: number, h: number, rim: PalName, tilt: number) {
  const arch = (k: number): [number, number][] => { const p: [number, number][] = [[-w * k, 0]]; for (let i = 0; i <= 6; i++) { const a = Math.PI - (i / 6) * Math.PI; p.push([Math.cos(a) * w * k, h * 0.45 * k + Math.sin(a) * h * 0.55 * k]) } p.push([w * k, 0]); return p }
  g.at([0, 0, 0], () => {
    const path = arch(1.18).map((p): V3 => [p[0], p[1], 0])
    beam(g, path, 0.3, 0.2, rim, { up: [0, 0, 1] })
    flat(g, arch(1.05), 'muc', { p: [0, 0, 0.02] }); flat(g, arch(0.82), 'lua', { p: [0, 0, 0.05] })
    flat(g, [[-w * 0.4, 0.02], [w * 0.4, 0.02], [w * 0.12, h * 0.62], [0, h * 0.34], [-w * 0.2, h * 0.52]], 'den', { p: [0, 0, 0.08] })
  }, [-tilt, 0, 0])
}
/** Village bellows: two upright barrels worked by hand, feeding one clay pipe. */
function bellows(g: Geo, h: number, body: PalName, band: PalName) {
  for (const [x, up] of [[-0.3, 0.55], [0.3, 0.2]]) {
    g.cyl(0.27, 0.29, h, 8, body, { p: [x, 0, 0] })
    for (const y of [0.12, h - 0.2]) g.cyl(0.32, 0.32, 0.1, 8, band, { p: [x, y, 0] })
    rod(g, [x, h, 0], [x, h + 0.25 + up, 0], 0.06, 0.06, 5, 'go'); rod(g, [x - 0.2, h + 0.25 + up, 0], [x + 0.2, h + 0.25 + up, 0], 0.075, 0.075, 5, 'goSam')
  }
}
const coals = (g: Geo, r: number, seed: number) => { const q = new Rng(seed); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = r * Math.sqrt(i / 9); g.ball(r * 0.36, 0, 'muc', { p: polar(d, a, r * (0.55 - 0.45 * d / r)), r: [q.range(0, 3), q.range(0, 3), 0] }) } }

function lo1(): BuildingModel {
  const g = new Geo()
  annulusAt(g, 2.35, 0.05, 'datDam', {}, 13)
  g.at([0.35, 0, -0.55], () => {
    g.lathe([[1.3, 0], [1.38, 0.45], [1.16, 1.2], [0.66, 1.75], [0.42, 1.95]], 11, 'phuSa')
    g.lathe([[1.42, 0.38], [1.46, 0.5], [1.38, 0.62]], 11, 'datSam')
    g.lathe([[0.42, 1.92], [0.36, 3.0], [0.46, 3.05], [0.46, 3.2]], 9, 'datSam'); annulusAt(g, 0.42, 3.16, 'muc')
    g.at([0, 0.08, 1.4], () => fireMouth(g, 0.5, 1.0, 'datDam', 0.12))
  })
  g.at([-1.55, 0.05, -0.2], () => bellows(g, 1.15, 'tre', 'treNon'), [0, 0.5, 0])
  rod(g, [-1.2, 0.3, 0], [-0.6, 0.3, -0.1], 0.13, 0.13, 6, 'datDam')
  // thatch lean-to over the bellows
  for (const [x, z, h] of [[-2.15, 0.75, 1.9], [-2.15, -1.25, 1.9], [-0.75, 0.75, 2.5]]) rod(g, [x, 0, z], [x, h, z], 0.1, 0.09, 6, 'tre')
  const S: Slope = (s, v) => [lerp(-2.6, -0.45, v), lerp(1.75, 2.75, v), lerp(-1.65, 1.15, s)]
  clad(g, S, { rows: 3, n: 8, ...STRAW, cols: 4, rng: new Rng(12) })
  g.at([1.65, 0.05, 0.85], () => { g.lathe([[0.2, 0], [0.4, 0.3], [0.36, 0.55], [0.44, 0.6]], 9, 'daSam'); annulusAt(g, 0.36, 0.52, 'lua') })
  g.at([0.15, 0.05, 1.75], () => { g.box(0.75, 0.24, 0.5, 'da', { p: [0, 0.12, 0] }); g.box(0.42, 0.04, 0.16, 'lua', { p: [0, 0.27, 0] }) }, [0, 0.4, 0])
  g.at([1.75, 0.05, -0.7], () => coals(g, 0.55, 3))
  return { base: g.build(), height: 3.3, lamps: [[0.35, 0.8, 1.5]] }
}
function lo2(): BuildingModel {
  const g = new Geo()
  g.lathe([[2.45, 0], [2.4, 0.14], [0.001, 0.16]], 14, 'daSam')
  g.at([0.5, 0.12, -0.75], () => {
    g.lathe([[1.35, 0], [1.42, 0.5], [1.22, 1.35], [0.72, 2.0], [0.5, 2.2]], 12, 'phuSa')
    for (const [r, y] of [[1.44, 0.45], [1.24, 1.28]]) g.lathe([[r - 0.05, y - 0.1], [r + 0.07, y - 0.06], [r + 0.05, y + 0.08], [r - 0.08, y + 0.12]], 12, 'dong')
    g.lathe([[0.5, 2.15], [0.4, 3.9], [0.54, 3.95], [0.54, 4.15]], 9, 'datSam'); annulusAt(g, 0.48, 4.12, 'muc')
    for (const y of [2.7, 3.35]) g.cyl(0.5, 0.52, 0.14, 9, 'dong', { p: [0, y, 0] })
    g.at([0, 0.1, 1.46], () => fireMouth(g, 0.58, 1.15, 'da', 0.12))
  })
  // tiled shed over bellows and casting floor
  for (const [x, z] of [[-2.05, -1.3], [-2.05, 1.1], [-0.72, 1.1]]) { g.cyl(0.18, 0.22, 0.14, 6, 'da', { p: [x, 0.12, z] }); rod(g, [x, 0.2, z], [x, 2.35, z], 0.13, 0.12, 6, 'son', { cap: false }) }
  g.at([-1.35, 0, -0.12], () => { tiled(g, { w: 1.15, d: 1.6, y: 2.2, h: 1.15, ridge: 0.01, gab: 1, lift: 0.3, out: 0.2 }, { rows: 3, n: 5, top: 'ngoi', under: 'ngoiSam', ridge: 'giay', trim: 'goSam', cols: 6, thick: 0.17, curl: 0.7 }) })
  g.at([-1.5, 0.15, -0.35], () => bellows(g, 1.2, 'go', 'dong'), [0, 0.4, 0])
  // two halves of an axe mould and blades cooling on a block
  g.at([1.45, 0.15, 1.35], () => { g.box(1.0, 0.26, 0.72, 'da', { p: [0, 0.13, 0] }); for (const x of [-0.24, 0.24]) flat(g, [[-0.1, -0.24], [0.1, -0.24], [0.2, 0.2], [0, 0.27], [-0.2, 0.2]], 'lua', { p: [x, 0.275, 0], r: [-Math.PI / 2, 0, 0] }) }, [0, -0.4, 0])
  g.at([-0.35, 0.15, 1.75], () => { g.lathe([[0.22, 0], [0.42, 0.3], [0.38, 0.55], [0.46, 0.6]], 9, 'daSam'); annulusAt(g, 0.38, 0.52, 'lua') })
  g.at([2.0, 0.12, -0.1], () => coals(g, 0.42, 4))
  return { base: g.build(), height: 4.4, lamps: [[0.5, 1.0, 1.5]] }
}
/**
 * The great furnace wears a "hổ phù", the tiger mask of village gates: eyes alight, fire in its jaws.
 * Bronze runs from its mouth down a channel into a drum, whose star is still glowing.
 */
function lo3(): BuildingModel {
  const g = new Geo()
  g.lathe([[2.6, 0], [2.52, 0.2], [0.001, 0.22]], 18, 'daSam')
  g.at([0, 0.18, -1.05], () => {
    g.lathe([[1.5, 0], [1.56, 0.6], [1.44, 1.7], [0.94, 2.5], [0.62, 2.75]], 14, 'sonSam')
    for (const [r, y] of [[1.57, 0.16], [1.0, 2.34]]) g.lathe([[r - 0.06, y - 0.1], [r + 0.07, y - 0.07], [r + 0.05, y + 0.07], [r - 0.08, y + 0.12]], 14, 'vang')
    g.lathe([[0.62, 2.7], [0.46, 4.5], [0.62, 4.6], [0.72, 4.95], [0.6, 5.0]], 10, 'sonSam'); annulusAt(g, 0.62, 4.94, 'muc')
    for (const y of [3.15, 3.7, 4.25]) g.cyl(0.6 - (y - 2.7) * 0.065, 0.62 - (y - 2.7) * 0.065, 0.16, 10, 'vang', { p: [0, y, 0] })
    sawBelt(g, 0.66, 4.62, 0.24, 10, 'vang', { line: 0.6 })
    g.at([0, 0.3, 0.02], () => {
      g.at([0, 0.1, 1.58], () => fireMouth(g, 0.76, 1.08, 'vang', 0.08))
      both(g, () => {
        // fangs, cheek flames, eye, brow
        g.cone(0.14, 0.46, 5, 'giay', { p: [0.42, 1.0, 1.74], r: [Math.PI, 0, 0] })
        for (const [x, y, a, l] of [[1.0, 0.55, 0.1, 0.75], [1.05, 0.95, 0.5, 0.85], [0.98, 1.35, 0.95, 0.8]]) leaf(g, [x * 0.92, y, 1.2], [Math.cos(a), Math.sin(a), -0.15], l, 0.4, 'vang', { droop: -0.12, full: true })
        g.sphere(0.29, 9, 6, 'giay', { p: [0.48, 1.56, 1.2] }); g.sphere(0.17, 7, 5, 'lua', { p: [0.5, 1.59, 1.4] })
        beam(g, [[0.1, 1.74, 1.46], [0.5, 1.98, 1.24], [0.98, 2.02, 0.8], [1.2, 2.36, 0.55]], t => 0.32 - 0.16 * t, 0.22, 'vang')
      })
      g.sphere(0.26, 8, 6, 'vang', { p: [0, 1.42, 1.52], s: [1.35, 0.8, 1] })
      leaf(g, [0, 1.92, 1.2], [0, 1, 0.12], 0.8, 0.46, 'vang', { droop: 0, full: true })
    })
  })
  // glowing channel and the drum in its pit
  beam(g, [[0, 0.36, 0.42], [0, 0.2, 1.15]], 0.56, 0.12, 'da'); beam(g, [[0, 0.42, 0.42], [0, 0.26, 1.2]], 0.3, 0.12, 'lua')
  g.at([0, 0.16, 1.78], () => {
    g.lathe([[0.72, 0], [0.7, 0.1], [0.88, 0.26], [0.92, 0.4], [0.84, 0.46]], 16, 'dong', { line: 0.5 }); annulusAt(g, 0.88, 0.45, 'dong', { line: 0.25 }, 16)
    g.at([0, 0.48, 0], () => { annulus(g, 0.64, 0.76, 16, 'lua', { line: 0.25 }); sun(g, 0.24, 0.56, 8, 0.05, 'lua', { line: 0.25 }) })
  })
  g.at([-1.95, 0.2, 0.55], () => bellows(g, 1.3, 'son', 'vang'), [0, 0.6, 0])
  // halves of the drum mould leaning open
  g.at([1.95, 0.2, 0.75], () => { g.lathe([[0.62, 0], [0.7, 0.35], [0.6, 0.85]], 12, 'phuSa'); annulusAt(g, 0.5, 0.86, 'muc', {}, 12); annulus(g, 0.5, 0.6, 12, 'phuSa', { p: [0, 0.86, 0] }) }, [0.3, 0, -0.35])
  return { base: g.build(), height: 5.3, lamps: [[0, 1.2, 1.2], [0, 1.0, 1.9]] }
}
export const loDuc = (l: Level) => [lo1, lo2, lo3][l - 1]()
