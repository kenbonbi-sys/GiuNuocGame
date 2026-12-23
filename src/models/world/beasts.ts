/** Carved and cast animals that decorate the buildings: turtle, crane, toad, Lý dragon, chim Lạc. All face +z. */
import { LAC, TAU, add, beam, both, flat, hull, leaf, lerp, loft, mix, polar, rod, type Geo, type PalName, type PartOpts, type V3 } from './kit.ts'

/** Turtle with a plated shell about 2.3 r long; the top of the shell is at 0.62 r. */
export function turtle(g: Geo, r: number, c: { plate: PalName; shell: PalName; rim: PalName; skin: PalName }) {
  g.at([0, 0, 0], () => {
    const ring = (n: number, k: number, y: number, a0 = 0) => Array.from({ length: n }, (_, i): V3 => { const p = polar(k, a0 + (i / n) * TAU, y); return [p[0], p[1], p[2] * 1.14] })
    const top = ring(6, 0.44, 0.62), mid = ring(6, 0.86, 0.4), low = ring(6, 1.06, 0.16)
    const t: number[] = [], s: number[] = [], b: number[] = []
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6
      t.push(0, 0.7, 0, ...top[i], ...top[j])
      s.push(...top[i], ...mid[i], ...mid[j], ...top[i], ...mid[j], ...top[j])
      b.push(...mid[i], ...low[i], ...low[j], ...mid[i], ...low[j], ...mid[j])
    }
    g.tris(t, c.plate).tris(s, c.shell).tris(b, c.rim)
    loft(g, hull([[0.75, 0.24, 0.16, 0.13], [1.15, 0.36, 0.16, 0.15], [1.36, 0.46, 0.24, 0.2], [1.62, 0.44, 0.2, 0.15], [1.74, 0.42, 0.08, 0.06]], 7), c.skin)
    both(g, () => {
      g.ball(0.07, 0, 'muc', { p: [0.19, 0.52, 1.5], line: 0.2 })
      g.sphere(0.3, 6, 4, c.skin, { p: [0.82, 0.14, 0.78], s: [1, 0.55, 0.8] })
      g.sphere(0.27, 6, 4, c.skin, { p: [0.78, 0.12, -0.86], s: [1, 0.55, 0.8] })
    })
    g.cone(0.13, 0.42, 5, c.skin, { p: [0, 0.16, -1.1], r: [-1.9, 0, 0] })
  }, [0, 0, 0], r)
}

/** Head of a Lý dragon: long curling snout with a flame crest, open jaws, mane streaming back. Neck joins at the origin. */
export function dragonHead(g: Geo, k: number, c: { skin: PalName; mane: PalName; crest: PalName }, o: { mane?: number; pearl?: boolean } = {}) {
  g.at([0, 0, 0], () => {
    loft(g, hull([[-0.35, 0, 0.3, 0.3], [0.0, 0.1, 0.36, 0.3], [0.3, 0.2, 0.32, 0.2], [0.62, 0.24, 0.26, 0.13], [0.88, 0.34, 0.2, 0.12], [1.02, 0.46, 0.1, 0.08]], 8), c.skin)
    loft(g, hull([[-0.1, -0.2, 0.24, 0.12], [0.3, -0.34, 0.22, 0.09], [0.66, -0.36, 0.16, 0.07], [0.82, -0.28, 0.07, 0.05]], 6), c.skin)
    beam(g, [[0, -0.2, 0.05], [0, -0.23, 0.42], [0, -0.1, 0.72]], 0.17, 0.05, 'hoa', { line: 0.6 })
    // flame crest rising from the nose and curling back over the brow
    beam(g, [[0, 0.42, 0.92], [0, 0.72, 0.86], [0, 0.88, 0.6], [0, 0.78, 0.34], [0, 0.98, 0.12]], t => 0.17 * (1 - t * 0.7), t => 0.15 * (1 - t * 0.6), c.crest)
    both(g, () => {
      g.sphere(0.13, 7, 5, 'giay', { p: [0.25, 0.4, 0.14] })
      g.ball(0.065, 0, 'muc', { p: [0.32, 0.43, 0.23], line: 0 })
      beam(g, [[0.12, 0.5, 0.24], [0.3, 0.58, 0.1], [0.44, 0.6, -0.16]], 0.09, 0.09, c.crest)
      g.cone(0.05, 0.2, 4, 'giay', { p: [0.17, 0.12, 0.72], r: [Math.PI, 0, 0], line: 0.6 })
      beam(g, [[0.2, 0.2, 0.7], [0.46, 0.12, 0.8], [0.6, 0.24, 0.6], [0.54, 0.38, 0.5]], t => 0.07 * (1 - 0.5 * t), 0.06, c.crest, { line: 0.6 })
    })
    const n = o.mane ?? 7
    for (let i = 0; i < n; i++) {
      const a = ((i / (n - 1)) * 2 - 1) * 2.1, s = Math.sin(a), u = Math.cos(a)
      leaf(g, [s * 0.26, 0.05 + u * 0.24, -0.1], [s * 0.75, u * 0.7 + 0.1, -0.9], 0.95 - 0.15 * Math.abs(a), 0.34, i % 2 ? c.crest : c.mane, { droop: -0.12, fold: 0.25, full: true })
    }
    if (o.pearl) g.sphere(0.14, 7, 5, 'den', { p: [0, -0.02, 0.55] })
  }, [0, 0, 0], k)
}

/** Crane as cast for temples: stands `h` tall, head high, a lotus bud in the beak. */
export function crane(g: Geo, h: number, c: PalName, trim: PalName) {
  g.at([0, 0, 0], () => {
    both(g, () => {
      rod(g, [0.13, 0, 0.02], [0.12, 1.1, -0.08], 0.055, 0.075, 5, c, { cap: false })
      // folded wing: three long feathers over the flank
      for (let i = 0; i < 3; i++) leaf(g, [0.24 - i * 0.03, 1.5 + i * 0.1, 0.3 - i * 0.05], [0.16, -0.16 - i * 0.02, -1], 0.95 + i * 0.1, 0.3, i === 1 ? trim : c, { droop: 0.05, fold: 0.3, line: 0.7 })
    })
    loft(g, hull([[-0.55, 1.18, 0.08, 0.07], [-0.3, 1.28, 0.24, 0.24], [0.08, 1.38, 0.29, 0.3], [0.36, 1.55, 0.18, 0.22], [0.48, 1.68, 0.1, 0.12]], 8), c)
    g.tube([[0, 1.6, 0.36], [0, 1.95, 0.56], [0, 2.3, 0.38], [0, 2.6, 0.28], [0, 2.78, 0.42]], t => 0.13 - 0.05 * t, c, { seg: 10, rad: 6 })
    g.sphere(0.15, 7, 5, c, { p: [0, 2.8, 0.45], s: [0.85, 0.85, 1.1] })
    g.cone(0.07, 0.6, 5, trim, { p: [0, 2.79, 0.54], r: [1.72, 0, 0] })
    beam(g, [[0, 2.88, 0.42], [0, 3.0, 0.2], [0, 2.92, 0.02]], t => 0.09 * (1 - t * 0.7), 0.07, trim)
    g.cone(0.12, 0.24, 6, 'son', { p: [0, 2.72, 1.1] })
  }, [0, 0, 0], h / 3)
}

/** Fat toad, as cast on the rim of the great drums. About 1 unit long. */
export function toad(g: Geo, c: PalName, o: PartOpts = {}) {
  loft(g, hull([[-0.42, 0.16, 0.16, 0.14], [-0.2, 0.24, 0.34, 0.24], [0.12, 0.34, 0.33, 0.27], [0.36, 0.42, 0.27, 0.19], [0.52, 0.42, 0.14, 0.1]], 8), c, o)
  both(g, () => {
    g.sphere(0.1, 6, 4, 'vang', { p: [0.2, 0.6, 0.3], ...o })
    beam(g, [[0.26, 0.1, -0.12], [0.5, 0.2, 0.02], [0.42, 0.0, 0.24]], 0.15, 0.12, c, o)
    beam(g, [[0.24, 0.24, 0.26], [0.36, 0.0, 0.42]], 0.12, 0.1, c, o)
  })
}

/** Chim Lạc in the round, wings half open, beak to +z. Length about 1.6 k. */
export function lac(g: Geo, k: number, c: PalName, trim: PalName, o: PartOpts = {}) {
  g.at([0, 0, 0], () => {
    loft(g, hull([[-0.4, 0.02, 0.06, 0.04], [-0.15, 0.04, 0.16, 0.13], [0.12, 0.08, 0.14, 0.13], [0.34, 0.2, 0.07, 0.08], [0.5, 0.32, 0.09, 0.09], [0.6, 0.32, 0.05, 0.05]], 6), c, o)
    g.cone(0.055, 0.5, 4, trim, { p: [0, 0.32, 0.56], r: [1.66, 0, 0], ...o })
    beam(g, [[0, 0.38, 0.5], [0, 0.56, 0.32], [0, 0.58, 0.06], [0, 0.5, -0.1]], t => 0.1 * (1 - 0.7 * t), 0.06, trim, o)
    both(g, () => {
      leaf(g, [0.08, 0.12, 0.16], [0.75, 0.42, -0.55], 0.9, 0.36, c, { droop: 0.12, full: true, ...o })
      leaf(g, [0.04, 0.05, -0.34], [0.28, 0.12, -1], 0.62, 0.2, trim, { droop: 0, ...o })
    })
    leaf(g, [0, 0.06, -0.34], [0, 0.16, -1], 0.7, 0.22, c, { droop: 0, ...o })
  }, [0, 0, 0], k)
}

/** Flat relief of a flying chim Lạc, lying face up, beak along +x. */
export function lacPlate(g: Geo, k: number, c: PalName, o: PartOpts = {}) {
  g.at([0, 0, 0], () => flat(g, LAC, c, o), [-Math.PI / 2, 0, 0], k)
}

/** Pair of buffalo horns, spanning `w`, points up. */
export function horns(g: Geo, w: number, c: PalName, tip: PalName) {
  both(g, () => {
    const p: V3[] = [[0.05 * w, 0, 0], [0.3 * w, 0.02 * w, 0], [0.48 * w, 0.18 * w, 0], [0.46 * w, 0.44 * w, 0], [0.34 * w, 0.6 * w, 0]]
    g.tube(p.slice(0, 4), t => w * lerp(0.085, 0.05, t), c, { seg: 7, rad: 6 })
    rod(g, p[3], p[4], w * 0.05, 0.005, 6, tip, { cap: false })
  })
}

/** Sinuous body of a ridge dragon in the x,y plane, tail at x = 0, neck at x = len, along the line y(x). */
export function ridgeDragon(g: Geo, len: number, y: (x: number) => number, r: number, waves: number, skin: PalName, fin: PalName, crest: PalName) {
  const N = waves * 6, pts: V3[] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N, amp = r * 1.9 * Math.sin(Math.min(1, t * 1.6 + 0.12) * Math.PI / 2) * (1 - 0.35 * Math.max(0, t - 0.8) / 0.2)
    pts.push([t * len, y(t * len) + r * 1.8 + amp * Math.sin(t * waves * TAU - 1.2), Math.cos(t * waves * TAU) * r * 0.3])
  }
  pts.push([len + r * 1.6, y(len) + r * 6.6, 0], [len + r * 3.4, y(len) + r * 8.0, 0])
  g.tube(pts, t => r * (0.3 + 0.7 * Math.min(1, t * 2.4)) * (1 - 0.15 * t), skin, { seg: waves * 9 + 4, rad: 6 })
  // little flame fins down the spine
  for (let i = 3; i < pts.length - 2; i += 2) {
    const p = pts[i], q = pts[i + 1], d = Math.atan2(q[1] - pts[i - 1][1], q[0] - pts[i - 1][0]), n: V3 = [-Math.sin(d), Math.cos(d), 0]
    const b0 = add(mix(pts[i - 1], p, 0.5), n, r * 0.7), b1 = add(mix(p, q, 0.5), n, r * 0.7), top = add(add(p, n, r * 2.3), [-Math.cos(d), -Math.sin(d), 0], r * 0.9)
    g.tris([...b0, ...b1, ...top], fin, { line: 0.7 })
  }
  const e = pts[pts.length - 1]
  g.at([e[0], e[1], e[2]], () => dragonHead(g, r * 2.5, { skin, mane: fin, crest }, { mane: 5 }), [0, Math.PI / 2, 0])
  // tail curls up like a flame
  leaf(g, pts[0], [-0.5, 1, 0], r * 5, r * 2, fin, { droop: 0.1 })
}
