/** What a bad night leaves behind: charred posts, a roof on its knees, snapped stakes. Low, so it never hides a fight. */
import type { BufferGeometry } from 'three'
import type { BuildKind } from '../../core/types.ts'
import {
  Geo, Rng, TAU, add, annulusAt, beam, both, clad, leaf, lerp, loft, mix, nonLa, polar, rod, sawBelt, sheet, spike, type PalName, type Slope, type V3,
} from './kit.ts'

/** Scorched ground under the wreck: an uneven stain with a paler ring of ash. */
function stain(g: Geo, r: number, seed: number) {
  const rng = new Rng(seed), n = 13, R = Array.from({ length: n }, () => rng.range(0.82, 1.08)), t: number[] = [], a: number[] = []
  const at = (i: number, k: number, y: number) => polar(r * R[i % n] * k, (i / n) * TAU, y)
  for (let i = 0; i < n; i++) { t.push(0, 0.05, 0, ...at(i, 1, 0.03), ...at(i + 1, 1, 0.03)); a.push(0, 0.07, 0, ...at(i, 0.52, 0.06), ...at(i + 1, 0.52, 0.06)) }
  g.tris(t, 'datDam', { line: 0.6 }).tris(a, 'daSam', { line: 0.4 })
}
/** Post snapped off at height h: sound wood below, char above, a splintered crown. */
function burnt(g: Geo, x: number, z: number, h: number, r: number, lean: V3, c: PalName) {
  const at = (k: number): V3 => add([x, 0, z], [lean[0], 1, lean[2]], h * k)
  rod(g, at(0), at(0.6), r * 1.05, r, 6, c, { cap: false }); rod(g, at(0.58), at(1), r * 1.06, r * 0.92, 6, 'muc', { cap: false })
  for (const [a, k] of [[0.4, 1.5], [2.5, 0.9], [4.4, 1.2]]) spike(g, add(at(0.98), polar(r * 0.4, a)), [lean[0] + Math.sin(a) * 0.2, 1, lean[2] + Math.cos(a) * 0.2], r * 0.6, r * 2.2 * k, 4, 'muc', { line: 0.6 })
}
/** Beam lying where it fell, one end charred. */
function fallen(g: Geo, a: V3, b: V3, r: number, c: PalName) {
  rod(g, a, mix(a, b, 0.7), r, r, 6, c); rod(g, mix(a, b, 0.68), b, r * 1.05, r * 0.5, 6, 'muc')
}
/** Half a roof, come down in one piece and leaning on what is left. Built in its own space: eave to the front, ridge up. */
function slab(g: Geo, p: V3, r: V3, w: number, d: number, k: { top: PalName; under: PalName; ridge: PalName; jag: number; rows?: number; n?: number }) {
  const S: Slope = (s, v) => { const u = s * 2 - 1, torn = Math.sin(s * 23) * 0.12 * d * k.jag; return [u * w * (1 - 0.12 * v), 0.1 * Math.sin(v * Math.PI), d * (0.5 - v) + (v > 0.9 ? torn : 0)] }
  g.at(p, () => {
    clad(g, S, { rows: k.rows ?? 3, n: k.n ?? 6, top: k.top, under: k.under, cols: 6, jag: k.jag, bite: 0.6, lift: 0.1, line: 0.6, rng: new Rng(Math.round(w * 31 + d * 7)) })
    beam(g, [[-w * 0.9, 0, -d * 0.5], [w * 0.55, 0.05, -d * 0.52]], 0.24, 0.2, k.ridge)
    // the hole the fire went through
    g.at([w * 0.28, 0.16, 0.04 * d], () => annulusAt(g, 0.36, 0, 'muc', { s: [1.25, 1, 0.9] }, 7), [0.05, 0.4, 0])
  }, r)
}
const embers = (g: Geo, seed: number, n: number, r: number) => { const q = new Rng(seed); for (let i = 0; i < n; i++) g.ball(q.range(0.07, 0.11), 0, i % 2 ? 'lua' : 'muc', { p: polar(q.range(0.2, r), i * 2.4, 0.1), line: 0.3 }) }
function rubble(g: Geo, seed: number, n: number, r: number, c: PalName[]) {
  const q = new Rng(seed)
  for (let i = 0; i < n; i++) { const s = q.range(0.18, 0.36); g.box(s * 1.5, s, s * 1.1, c[i % c.length], { p: polar(q.range(r * 0.55, r), i * 2.4 + 0.5, s * 0.4), r: [q.range(-0.4, 0.4), q.range(0, 3), q.range(-0.4, 0.4)] }) }
}

const THATCH = { top: 'rom', under: 'romSam', ridge: 'goSam', jag: 0.9 } as const
const GREEN = { top: 'dongRi', under: 'laSam', ridge: 'giay', jag: 0.45 } as const

const PARTS: Record<BuildKind, (g: Geo) => void> = {
  // the lookout has gone over; its bow is in two and the hat lies where it rolled
  choiNo(g) {
    stain(g, 2.1, 3)
    burnt(g, -1.2, -1.1, 1.9, 0.2, [0.12, 0, 0.06], 'tre'); burnt(g, 1.25, -1.0, 1.3, 0.2, [-0.1, 0, 0.1], 'tre'); burnt(g, 1.2, 1.15, 0.7, 0.2, [0.05, 0, -0.08], 'tre'); burnt(g, -1.3, 1.1, 1.0, 0.2, [0.2, 0, -0.1], 'tre')
    g.at([-0.1, 0.62, -0.25], () => {
      g.box(2.4, 0.18, 2.1, 'datSam'); for (const z of [-0.62, 0, 0.62]) g.box(2.1, 0.07, 0.42, z ? 'go' : 'muc', { p: [0, 0.12, z], line: 0.6 })
      g.box(2.3, 0.5, 0.1, 'rom', { p: [0, 0.3, -1.0], line: 0.7 })
    }, [0.32, 0.3, -0.34])
    beam(g, [[0.5, 0.3, 1.5], [1.0, 0.42, 1.72], [1.75, 0.2, 1.5]], t => 0.32 - 0.14 * t, 0.18, 'son'); beam(g, [[0.2, 0.2, 1.75], [-0.4, 0.16, 2.0], [-0.95, 0.1, 1.9]], t => 0.3 - 0.14 * t, 0.18, 'son')
    g.at([-1.7, 0.06, 1.75], () => nonLa(g, 0.55, 0.38, {}, 8), [0.12, 0, -0.2])
    embers(g, 4, 5, 1.2)
  },
  // the bank is breached, the gun off its wheels
  thanCo(g) {
    stain(g, 2.3, 5)
    for (const [a, h] of [[-2.2, 0.8], [-1.5, 0.55], [2.1, 0.7], [2.8, 0.45], [0.95, 0.35]]) g.at(polar(1.9, a), () => loft(g, [0, 1].map(e => { const w = 0.56 - e * 0.14, d = 0.44 - e * 0.12, y = e * h; return [[-w, y, -d], [w, y * 0.8, -d], [w, y, d], [-w, y * 0.9, d]] as V3[] }), h > 0.6 ? 'da' : 'daSam', { flat: true }), [0, a, 0])
    g.at([0.1, 0.5, -0.1], () => {
      g.lathe([[0.001, -1.25], [0.18, -1.2], [0.48, -0.95], [0.44, 0.2], [0.38, 1.35], [0.24, 1.36], [0.22, 1.1]], 11, 'dong'); annulusAt(g, 0.23, 1.12, 'muc', {}, 9)
      for (const y of [-0.8, 0.05, 1.15]) g.lathe([[0.44, y - 0.09], [0.53, y - 0.05], [0.53, y + 0.05], [0.42, y + 0.1]], 11, 'vang')
    }, [1.42, 0.7, 0])
    g.at([1.35, 0.12, 1.0], () => g.torus(0.6, 0.11, 13, 5, 'goSam', { r: [Math.PI / 2, 0, 0], flat: false }), [0.14, 0, 0.1]); fallen(g, [-1.4, 0.16, 0.7], [-0.4, 0.16, 1.6], 0.13, 'go')
    for (const [x, z] of [[-0.9, -1.1], [-0.6, -1.35], [0.4, 1.5]]) g.sphere(0.2, 7, 5, 'sat', { p: [x, 0.2, z] })
    embers(g, 9, 4, 1.1)
  },
  // two posts still up, the beam across the mat, one gong flat, one leaning as if to be struck again
  chieng(g) {
    stain(g, 2.1, 7)
    burnt(g, -1.7, -0.2, 2.1, 0.2, [0.1, 0, 0.02], 'son'); burnt(g, 1.6, -0.1, 1.2, 0.2, [-0.16, 0, 0.1], 'son'); fallen(g, [1.7, 0.2, -0.9], [-1.5, 1.45, -0.3], 0.16, 'son')
    const gong = (r: number) => { g.lathe([[r * 0.8, -0.16], [r, 0], [r * 0.95, 0.07]], 13, 'dong'); g.lathe([[r * 0.95, 0.06], [r * 0.5, 0.1]], 13, 'vang'); g.lathe([[r * 0.52, 0.08], [r * 0.3, 0.3], [0, 0.38]], 9, 'dong') }
    g.at([0.35, 0.18, 0.85], () => gong(0.95), [0.12, 0, -0.1]); g.at([-0.9, 0.72, -0.15], () => gong(0.72), [0.95, -0.4, 0]); g.at([1.45, 0.16, -0.75], () => gong(0.5), [-0.2, 0, 0.25])
    embers(g, 2, 4, 1.5)
  },
  baiCoc(g) {
    const q = new Rng(41)
    for (let i = 0; i < 15; i++) {
      const p = polar(2.4 * Math.sqrt((i + 0.5) / 15), i * 2.4), h = q.range(0.35, 0.95), d: V3 = [q.range(-0.35, 0.35), 1, q.range(-0.1, 0.5)], top = add(p, d, h)
      g.cyl(0.26, 0.36, 0.14, 6, 'datDam', { p, line: 0.7 }); rod(g, p, top, 0.18, 0.17, 6, i % 3 ? 'go' : 'goSam', { cap: false })
      for (const a of [0.5, 2.6, 4.7]) spike(g, add(top, polar(0.08, a)), [d[0] + Math.sin(a) * 0.25, 1, d[2] + Math.cos(a) * 0.25], 0.11, 0.2 + 0.1 * (a % 2), 4, 'vai', { line: 0.6 })
    }
    for (const [x, z, a] of [[-0.9, 0.7, 0.7], [1.1, -0.4, 2.2], [0.3, 1.7, -0.5], [-1.4, -1.0, 1.5]]) { const e = polar(1.0, a); rod(g, [x, 0.17, z], [x + e[0], 0.17, z + e[2]], 0.17, 0.16, 6, 'go'); spike(g, [x + e[0], 0.17, z + e[2]], e, 0.16, 0.5, 6, 'vai') }
  },
  // the hedge is trampled, but look: it is already putting up shoots
  luyTre(g) {
    const q = new Rng(52)
    sheet(g, [1.5, 1.2, 0.7, 0.2, -0.1].map((z, k) => Array.from({ length: 9 }, (_, i): V3 => [lerp(-3.2, 3.2, i / 8), [0, 0.16, 0.24, 0.16, 0][k] * (0.8 + 0.3 * Math.sin(i * 2.1 + k)), z + 0.1 * Math.sin(i * 2.3)])), 'datSam', { flat: false })
    for (let i = 0; i < 12; i++) {
      const x = lerp(-2.9, 2.9, i / 11), z = 0.7 + (i % 2 ? 0.3 : -0.3), h = q.range(0.45, 1.3), top: V3 = [x + q.range(-0.25, 0.25), h, z + q.range(-0.1, 0.35)]
      rod(g, [x, 0.05, z], top, 0.17, 0.16, 6, 'tre', { cap: false }); rod(g, mix([x, 0.05, z], top, 0.5), mix([x, 0.05, z], top, 0.62), 0.21, 0.21, 6, 'treNon', { cap: false })
      for (const a of [0.8, 3.6]) spike(g, add(top, polar(0.07, a)), [Math.sin(a) * 0.25, 1, Math.cos(a) * 0.25], 0.11, 0.34, 3, 'rom', { line: 0.6 })
      if (i % 3 === 1) { const e: V3 = [top[0] + 1.3 * (i % 2 ? 1 : -1), 0.14, z + 1.1]; rod(g, top, e, 0.14, 0.06, 6, 'treNon', { cap: false }); for (const k of [0.6, 0.8, 1]) leaf(g, mix(top, e, k), [Math.sin(k * 9), 0.2, 1], 0.7, 0.2, 'la', { droop: 0.3, line: 0.7 }) }
      if (i % 4 === 2) { spike(g, [x + 0.3, 0.12, z + 0.35], [0, 1, 0], 0.15, 0.62, 6, 'phuSa'); leaf(g, [x + 0.3, 0.5, z + 0.35], [0.4, 1, 0.2], 0.3, 0.14, 'treNon', { droop: 0.05 }) }
    }
  },
  // bank broken, water gone, the rice laid flat all one way
  ruong(g) {
    const q = new Rng(61), n = 16, ring = (k: number, y: number, w: number) => Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * TAU; return polar((2.5 + 0.22 * Math.sin(a * 3 + 1)) * k, a, y * (i === 2 || i === 9 ? w : 1)) })
    const t: number[] = [], c = ring(0.92, 0.08, 1); for (let i = 0; i < n; i++) t.push(0, 0.1, 0, ...c[i], ...c[(i + 1) % n])
    g.tris(t, 'phuSa', { line: 0.6 })
    const o = ring(1.04, 0.02, 1), m = ring(0.98, 0.28, 0.25), l = ring(0.88, 0.09, 1); sheet(g, [o, m, l].map(r => [...r, r[0]]), 'datSam', { flat: false })
    for (const [x, z, r] of [[-0.8, 0.9, 0.55], [1.1, -0.5, 0.62], [-0.5, -1.3, 0.4]]) annulusAt(g, r, 0.13, 'chamNhat', { p: [x, 0, z], line: 0.6 }, 9)
    for (let i = 0; i < 34; i++) { const p = polar(1.95 * Math.sqrt((i + 0.6) / 34), i * 2.4, 0.12); leaf(g, p, [0.8 + q.range(-0.25, 0.25), 0.16, 0.5 + q.range(-0.3, 0.3)], q.range(0.5, 0.75), 0.17, i % 3 ? 'romSam' : 'luaNon', { droop: 0.1, line: 0.5 }) }
  },
  nhaSan(g) {
    stain(g, 2.3, 11)
    for (const [x, z, h, lx] of [[-1.7, -1.0, 1.5, 0.06], [-1.6, 1.1, 0.8, 0.12], [0.1, -1.1, 1.9, -0.05], [1.7, -0.9, 0.9, -0.12], [1.6, 1.15, 1.35, 0.04]]) burnt(g, x, z, h, 0.18, [lx, 0, 0.03], 'go')
    slab(g, [-0.35, 0.82, 0.1], [0.42, 0.22, 0.12], 1.65, 2.2, { ...THATCH, n: 7 }); slab(g, [1.25, 0.42, 0.55], [0.2, -0.6, -0.42], 0.9, 1.6, { ...THATCH, n: 4 })
    // the ladder still stands against nothing
    both(g, () => rod(g, [0.32, 0, 2.35], [0.3, 1.35, 1.65], 0.075, 0.07, 5, 'goSam')); for (let i = 0; i < 3; i++) { const y = 0.3 + i * 0.38; rod(g, [-0.34, y, 2.2 - i * 0.2], [0.34, y, 2.2 - i * 0.2], 0.065, 0.065, 4, 'go', { cap: false }) }
    g.at([-1.95, 0, 1.75], () => { g.lathe([[0.16, 0], [0.3, 0.2], [0.28, 0.42]], 8, 'datDam'); annulusAt(g, 0.26, 0.4, 'muc', {}, 8) })
    embers(g, 12, 5, 1.4)
  },
  mieu(g) {
    g.box(3.6, 0.3, 3.3, 'daSam', { p: [0, 0.15, 0] }); g.box(2.9, 0.26, 2.5, 'da', { p: [0, 0.42, -0.2] })
    for (const [x, z, h] of [[-1.05, -1.0, 1.35], [1.05, -1.0, 0.95], [-1.05, 0.65, 0.55], [1.05, 0.65, 1.15]]) g.at([0, 0.5, 0], () => burnt(g, x, z, h, 0.18, [0.02, 0, 0.02], 'son'))
    slab(g, [-0.3, 1.02, -0.15], [0.36, 0.3, 0.2], 1.3, 1.75, { ...GREEN, n: 6 }); slab(g, [1.35, 0.5, 0.95], [0.5, -0.7, -0.2], 0.85, 1.2, { ...GREEN, n: 4, rows: 2 })
    // the censer is over, its breath spilt but not out
    g.at([-0.55, 0.42, 1.55], () => { g.lathe([[0.18, 0], [0.4, 0.14], [0.45, 0.34], [0.36, 0.5], [0.46, 0.6]], 9, 'dong'); annulusAt(g, 0.4, 0.57, 'linh', {}, 9) }, [1.15, 0.5, 0])
    rubble(g, 21, 7, 2.2, ['da', 'daSam', 'giay'])
  },
  // half a kiln, still hot inside
  loDuc(g) {
    stain(g, 2.35, 13)
    g.at([0.3, 0, -0.45], () => {
      const n = 12, h = [1.1, 1.4, 0.9, 0.55, 0.35, 0.5, 0.7, 1.15, 1.6, 1.3, 1.0, 1.25], out: V3[] = [], top: V3[] = [], inn: V3[] = [], bot: V3[] = []
      for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, y = h[i % n]; out.push(polar(1.38, a)); top.push(polar(1.36 - 0.12 * y, a, y)); inn.push(polar(1.06 - 0.1 * y, a, y)); bot.push(polar(0.95, a, 0.12)) }
      sheet(g, [out, top], 'phuSa'); sheet(g, [top, inn], 'datDam'); sheet(g, [inn, bot], 'muc'); annulusAt(g, 0.98, 0.14, 'muc', {}, 11)
      for (let i = 0; i < 6; i++) g.ball(0.17, 0, i % 3 ? 'muc' : 'lua', { p: polar(i ? 0.5 : 0, i * 1.26, 0.22), line: 0.5 })
      sawBelt(g, 1.39, 0.1, 0.2, 12, 'datSam', { rt: 1.375, line: 0.6 })
    })
    g.at([-1.35, 0.34, 1.0], () => { g.lathe([[0.4, 0], [0.34, 1.15]], 9, 'datSam'); g.lathe([[0.34, 1.12], [0.44, 1.16], [0.44, 1.32], [0.3, 1.34]], 9, 'datSam'); annulusAt(g, 0.32, 1.3, 'muc', {}, 9); annulusAt(g, 0.36, 0.02, 'muc', {}, 9) }, [1.5, 0.9, 0])
    burnt(g, -1.75, -0.9, 1.35, 0.13, [0.1, 0, 0.05], 'go'); burnt(g, -1.0, -1.75, 0.8, 0.13, [0.02, 0, 0.1], 'go')
    rubble(g, 22, 7, 2.2, ['phuSa', 'datSam', 'datDam'])
  },
}
export function ruinModel(kind: BuildKind): BufferGeometry {
  const g = new Geo()
  PARTS[kind](g)
  return g.build()
}
