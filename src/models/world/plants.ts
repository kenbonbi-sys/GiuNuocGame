/** What grows on the island: areca and banana, the two great trees, grass and flowers, reeds and lotus. */
import {
  Geo, HEART, Rng, TAU, add, annulus, badge, blade, cross, leaf, lerp, mix, petals, polar, rod, sheet, spike, sub, unit, wind, type PalName, type PartOpts, type Sway, type V3,
} from './kit.ts'

/** Arch of a leaf from `p` toward the angle `a`: `up` lifts it, `down` pulls the tip back to earth. */
const arch = (p: V3, a: number, len: number, up: number, down: number, n: number): V3[] =>
  Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return add(p, polar(len * t * (1 - 0.12 * t), a, up * t - down * t * t)) })

/** Feathered frond: a solid blade whose edge is cut into forward-pointing teeth, like the plumes on the drums. `up` tilts it. */
function frond(g: Geo, path: V3[], w: number, c: PalName, o: PartOpts & { up?: V3 }) {
  const n = path.length - 1, up = o.up ?? [0, 1, 0], t: number[] = []
  const wide = (i: number) => w * Math.sin(Math.PI * Math.min(1, 0.14 + 0.86 * (i / n)) ** 0.8)
  const side = (i: number) => unit(cross(sub(path[Math.min(n, i + 1)], path[Math.max(0, i - 1)]), up))
  for (let i = 0; i < n; i++) {
    const a = path[i], b = path[i + 1], wa = wide(i), wb = wide(i + 1), sa = side(i), sb = side(i + 1), f = unit(sub(b, a))
    for (const s of [1, -1]) {
      const ea = add(add(a, sa, s * wa * 0.5), up, -wa * 0.16), eb = add(add(b, sb, s * wb * 0.5), up, -wb * 0.16)
      const tip = add(add(add(mix(a, b, 0.75), sa, s * (wa + wb) * 0.52), f, w * 0.42), up, -(wa + wb) * 0.26)
      t.push(...a, ...ea, ...eb, ...a, ...eb, ...b, ...ea, ...tip, ...eb)
    }
  }
  g.tris(t, c, { line: 0.8, ...o })
}

/** Areca palm: a ringed stem as straight as a pillar, and the betel vine that is always planted at its foot. */
export function cau(): Geo {
  const g = new Geo(), H = 4.7, sway = wind(0.3, 6), at = (t: number): V3 => [0.22 * t * t, t * H, -0.1 * t * t], r = (t: number) => lerp(0.21, 0.15, t)
  g.lathe([[0.62, 0], [0.42, 0.14], [0.001, 0.2]], 8, 'datSam', { line: 0.8 })
  for (let i = 0; i < 4; i++) rod(g, at(i / 4), at((i + 1) / 4), r(i / 4), r((i + 1) / 4), 7, 'da', { cap: false, anim: sway })
  for (let i = 1; i < 7; i++) { const t = i / 7; rod(g, at(t), add(at(t), [0, 0.1, 0]), r(t) * 1.16, r(t) * 1.16, 7, 'daSam', { cap: false, line: 0.7, anim: sway }) }
  const top = at(1), hub = add(top, [0.04, 0.72, 0])
  rod(g, top, hub, 0.19, 0.11, 7, 'tre', { cap: false, anim: sway })
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.3, high = i % 3 === 2
    frond(g, arch(hub, a, high ? 1.45 : 1.95, high ? 1.9 : 1.15, high ? 1.5 : 1.95, 5), 0.46, i % 2 ? 'la' : 'laSam', { anim: sway })
  }
  // nuts hang in bunches under the crown
  for (let i = 0; i < 3; i++) {
    const a = 0.5 + i * 2.1, q = add(top, polar(0.34, a, -0.08))
    for (const [k, y] of [[-0.3, 0], [0.3, -0.04], [0, -0.22]]) g.ball(0.125, 0, 'luaChin', { p: add(q, polar(0.12, a + k * 4, y)), flat: false, line: 0.8, anim: sway })
  }
  // betel: hearts climbing in a spiral
  const vine: V3[] = Array.from({ length: 9 }, (_, i) => { const t = i / 8, p = at(t * 0.62); return add(p, polar(r(t) + 0.05, t * 9.5, 0.1)) })
  g.tube(vine, 0.05, 'la', { seg: 16, rad: 3, anim: sway, line: 0.6 })
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.4) / 9, a = i * 2.3 + 0.4, p = add(at(t * 0.6), polar(0.34, a, 0.2))
    badge(g, HEART, p, polar(1, a, 0.6), Math.PI + (i % 2 ? 0.35 : -0.35), 1.25 - 0.35 * t, i % 3 ? 'treNon' : 'la', { line: 0.8, anim: sway })
  }
  return g
}

/** One banana leaf: two greens either side of the rib, its edge torn by the wind. */
function paddle(g: Geo, path: V3[], w: number, dark: boolean, anim: Sway) {
  const W = [0.12, 0.74, 0.98, 0.72, 1, 0.94, 0.62, 0]
  blade(g, path, t => w * W[Math.round(t * 7)], dark ? 'la' : 'coSam', { c2: dark ? 'coSam' : 'treNon', cup: 0.32, line: 0.8, anim })
}
/** Banana clump with a hand of fruit and its purple bud. */
export function chuoi(): Geo {
  const g = new Geo()
  g.lathe([[0.95, 0], [0.7, 0.14], [0.001, 0.2]], 9, 'datSam', { line: 0.8 })
  const stems: [number, number, number, number, number, number][] = [[0, 0, 2.15, 0.27, 7, 2.1], [0.62, -0.42, 1.35, 0.2, 5, 1.6], [-0.55, 0.42, 0.72, 0.14, 4, 1.05]]
  stems.forEach(([x, z, h, r, n, len], k) => {
    const sway = wind(0.16 + 0.04 * k, 3, k * 1.4), top: V3 = [x * 1.25, h, z * 1.25]
    rod(g, [x, 0.05, z], mix([x, 0.05, z], top, 0.55), r, r * 0.86, 7, 'treNon', { cap: false, anim: sway }); rod(g, mix([x, 0.05, z], top, 0.5), top, r * 0.95, r * 0.6, 7, 'tre', { cap: false, anim: sway })
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + k * 1.1 + 0.9, high = i >= n - 2
      paddle(g, arch(top, a, len * (high ? 0.8 : 1), len * (high ? 1.25 : 0.75), len * (high ? 0.95 : 1.05), 7), len * 0.36, i % 2 === 0, sway)
    }
  })
  // the bunch bows out of the crown toward the front
  const sway = wind(0.16, 3), s: V3[] = [[0, 2.1, 0.05], [0.16, 2.35, 0.42], [0.2, 2.0, 0.72], [0.2, 1.1, 0.74]]
  g.tube(s, 0.07, 'tre', { seg: 7, rad: 4, anim: sway })
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + j * 0.5, c: V3 = [0.2, 1.86 - j * 0.24, 0.73]
    rod(g, add(c, polar(0.07, a)), add(c, polar(0.29 - j * 0.03, a, 0.2)), 0.075, 0.045, 4, j ? 'treNon' : 'luaChin', { cap: false, line: 0.6, anim: sway })
  }
  g.lathe([[0.02, 0], [0.15, 0.16], [0.17, 0.3], [0.05, 0.5]], 6, 'sonSam', { p: [0.2, 0.66, 0.74], anim: sway })
  return g
}

/** Silk-cotton flower: five thick round petals opened like a bowl, gold in the middle. A star from above, a goblet from the side. */
function bloom(g: Geo, p: V3, r: number, a0: number, anim?: Sway, rise = 0.5) {
  const t: number[] = [], h = r * rise
  for (let i = 0; i < 5; i++) {
    const at = (d: number, k: number, y: number) => add(p, polar(r * k, a0 + (i / 5) * TAU + d, h * y))
    const rim = [at(-0.56, 0.72, 0.86), at(-0.25, 1, 1), at(0.25, 1, 1), at(0.56, 0.72, 0.86)]
    for (let k = 0; k < 3; k++) t.push(...p, ...rim[k], ...rim[k + 1])
  }
  g.tris(t, 'hoa', { line: 0.6, anim }); spike(g, add(p, [0, h * 0.35, 0]), [0, 1, 0], r * 0.34, r * 0.46, 3, 'luaChin', { line: 0.4, anim })
}
/** Red silk-cotton in March: not a leaf on it, whorls of bare arms lifted like a lamp stand, every one full of flowers. */
export function gao(): Geo {
  const g = new Geo(), rng = new Rng(17), H = 7, sway = wind(0.16, 8)
  const at = (t: number): V3 => [0.28 * Math.sin(t * 2.6), t * H, 0.16 * Math.sin(t * 4)], r = (t: number) => lerp(0.46, 0.17, t)
  for (let i = 0; i < 5; i++) rod(g, at(i / 5), at((i + 1) / 5), r(i / 5), r((i + 1) / 5), 7, 'da', { cap: false, anim: sway })
  // fins of root, and the blunt thorns every child knows
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; g.tris([...polar(0.3, a, 1.7), ...polar(1.15, a + 0.05, 0), ...polar(0.2, a + 1.1, 0), ...polar(0.3, a, 1.7), ...polar(0.2, a - 1.1, 0), ...polar(1.15, a + 0.05, 0)], 'daSam') }
  for (let i = 0; i < 5; i++) { const t = 0.2 + i * 0.05, a = i * 2.4; spike(g, add(at(t), polar(r(t) * 0.9, a)), polar(1, a, 0.25), 0.14, 0.26, 3, 'daSam', { line: 0.7, anim: sway }) }
  const whorls: [number, number, number, number][] = [[0.46, 2.35, 0.8, 0.45], [0.64, 2.5, 0.95, 1.25], [0.82, 1.75, 1.0, 0.45]]
  whorls.forEach(([t, len, up, a0], k) => {
    for (let i = 0; i < 4; i++) {
      const a = a0 + i * 1.57 + rng.range(-0.16, 0.16), L = len * rng.range(0.9, 1.08), p = at(t + rng.range(-0.02, 0.02)), w = r(t) * 0.58
      const elbow = add(p, polar(L * 0.6, a, 0.14)), tip = add(p, polar(L, a + rng.range(-0.12, 0.12), up))
      rod(g, p, elbow, w, w * 0.78, 4, 'da', { cap: false, anim: sway, line: 0.7 }); rod(g, elbow, tip, w * 0.78, 0.09, 4, 'da', { cap: false, anim: sway, line: 0.7 })
      bloom(g, tip, 0.8, a, sway); bloom(g, add(elbow, polar(0.22, a + (i % 2 ? 1.5 : -1.5), 0.1)), 0.68, a + 1, sway)
      if (!k) bloom(g, add(mix(p, elbow, 0.5), polar(0.18, a - 1.5, 0.12)), 0.54, a + 2, sway)
    }
  })
  bloom(g, at(1), 0.76, 0, sway)
  // fallen ones on the grass
  for (let i = 0; i < 3; i++) bloom(g, polar(rng.range(1.3, 1.9), i * 2.1 + 0.5, 0.03), 0.48, i, undefined, 0.2)
  return g
}

/** Mass of leaves as a block cutter sees it: one plump dome, a hem of leaf points, the rest told by a few cuts. */
function crown(g: Geo, p: V3, r: number, h: number, c: PalName, cut: PalName, anim: Sway, low = false) {
  const S = (a: number, k: number, off = 0): V3 => add(p, polar((r + off) * Math.cos(k), a, (h + off) * Math.sin(k))), n = 9, k0 = -0.12
  sheet(g, [k0, 0.45, 1, 1.5].map(k => Array.from({ length: n + 1 }, (_, i) => S((i / n) * TAU, k))), c, { flat: false, anim })
  const hem: number[] = [], under: number[] = [], cuts: number[] = []
  for (let i = 0; i < n; i++) {
    const A = S((i / n) * TAU, k0), B = S(((i + 1) / n) * TAU, k0)
    hem.push(...A, ...add(S(((i + 0.5) / n) * TAU, k0, 0.1), [0, -r * 0.24, 0]), ...B)
    if (low) under.push(...A, ...B, ...add(p, [0, -h * 0.05, 0]))
  }
  // leaf cuts in staggered rows, tips down
  for (const [k, m, o] of [[0.32, 5, 0], [0.84, 3, 0.5]]) for (let i = 0; i < m; i++) {
    const a = ((i + o) / m) * TAU + p[0], w = (0.26 / r) / Math.cos(k), d = 0.27 / r, M = S(a, k + d * 0.1, 0.05), T = S(a, k - d, 0.05)
    cuts.push(...S(a - w, k + d * 0.35, 0.03), ...T, ...M, ...M, ...T, ...S(a + w, k + d * 0.35, 0.03))
  }
  g.tris(hem, c, { anim }).tris(cuts, cut, { line: 0.4, anim })
  if (low) g.tris(under, 'laSam', { line: 0.6, anim })
}
/** The old banyan by the village gate: a trunk plaited out of its own roots, a red sash, lime pots hung up for luck. */
export function da(): Geo {
  const g = new Geo(), sway = wind(0.12, 7)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3, k = i % 2 ? 'goSam' : 'go'
    rod(g, polar(i % 2 ? 1.05 : 0.86, a), polar(0.4, a + 0.5, 1.15), 0.33, 0.3, 5, k, { cap: false }); rod(g, polar(0.4, a + 0.5, 1.1), polar(0.34, a + 1.1, 2.7), 0.31, 0.24, 5, k, { cap: false })
    rod(g, polar(0.32, a + 1.1, 2.6), polar(1.5, a + 1.0, 4.3), 0.24, 0.1, 4, 'goSam', { cap: false, anim: sway })
  }
  g.lathe([[0.74, 1.2], [0.75, 1.5]], 9, 'son')
  leaf(g, [0.1, 1.42, 0.72], [0.25, -1, 0.3], 0.85, 0.3, 'son', { droop: 0, anim: (_x, y) => [0.1 * (1.42 - y), 0, 0.06, 0] })
  // props that have reached the ground, and beards that have not
  for (const a of [0.9, 2.7, 5.2]) rod(g, polar(1.95, a), polar(1.7, a + 0.1, 4.3), 0.14, 0.1, 5, 'go', { cap: false })
  for (let i = 0; i < 9; i++) {
    const a = i * 0.72 + 0.2, q = polar(i % 2 ? 2.2 : 1.6, a, 4.15), l = 1.1 + (i % 3) * 0.55, w = polar(0.17, a + 1.57)
    g.tris([...add(q, w), ...add(q, w, -1), ...add(q, [0, -l, 0])], i % 2 ? 'go' : 'datDam', { line: 0.7, anim: (_x, y) => [0.09 * (4.2 - y), 0, 0.06 * (4.2 - y), i] })
  }
  for (const [a, y] of [[0.2, 3.1], [1.75, 2.75], [4.4, 2.95]]) { const q = polar(1.45, a, y); g.ball(0.22, 0, 'vai', { p: q, flat: false }); rod(g, add(q, [0, 0.15, 0]), add(q, [0, 1.3, 0]), 0.03, 0.03, 3, 'goSam', { cap: false, line: 0.4 }) }
  crown(g, [0, 5.15, 0], 1.95, 1.8, 'coSam', 'la', sway)
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.25, low = i % 2 === 1; crown(g, polar(1.75, a, low ? 4.1 : 4.55), low ? 1.28 : 1.45, 1.2, low ? 'la' : 'coSam', low ? 'laSam' : 'la', sway, low) }
  return g
}

/** Grass tuft: a few broad blades fanned like one stroke of the brush. */
export function coDai(): Geo {
  const g = new Geo()
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + 0.5, k = i < 4 ? 0.85 : 0.3
    leaf(g, polar(0.06, a), polar(k, a, 1), 0.72 + (i % 3) * 0.12, 0.3, i % 2 ? 'tre' : 'treNon', { droop: 0.22, line: 0.6, anim: (_x, y) => [0.13 * y, 0, 0.07 * y, a] })
  }
  return g
}
/** Little meadow: poppy, marigold and white star over a rosette of leaves. */
export function hoaDong(): Geo {
  const g = new Geo()
  for (let i = 0; i < 5; i++) leaf(g, polar(0.05, i * 1.26 + 0.6), polar(1, i * 1.26 + 0.6, 0.35), 0.62, 0.32, i % 2 ? 'la' : 'coSam', { droop: 0.2, line: 0.6 })
  const heads: [number, number, number, number, PalName][] = [[0.0, 0.02, 0.66, 0.36, 'hoa'], [0.44, 0.24, 0.48, 0.3, 'luaChin'], [-0.42, 0.3, 0.42, 0.31, 'trang'], [-0.1, -0.5, 0.5, 0.3, 'luaChin'], [0.44, -0.36, 0.34, 0.27, 'hoa']]
  heads.forEach(([x, z, h, r, c], i) => {
    const anim: Sway = (_x, y) => [0.12 * y, 0, 0.08 * y, i], t: number[] = [], n = 5, p: V3 = [x, h, z]
    g.tris([x * 0.4 - 0.05, 0, z * 0.4, x * 0.4 + 0.05, 0, z * 0.4, x, h, z], 'la', { line: 0.4, anim })
    for (let k = 0; k < n; k++) { const b = (k / n) * TAU + i; t.push(...p, ...add(p, polar(r, b - 0.5, 0.04)), ...add(p, polar(r * 1.12, b, 0.02)), ...p, ...add(p, polar(r * 1.12, b, 0.02)), ...add(p, polar(r, b + 0.5, 0.04))) }
    g.tris(t, c, { line: 0.6, anim }); spike(g, add(p, [0, 0.02, 0]), [0, 1, 0], r * 0.4, 0.1, 5, c === 'luaChin' ? 'hoa' : 'luaChin', { line: 0.4, anim })
  })
  return g
}

/** Shore reeds: long silver plumes, all bowed one way. Boys once made them their battle flags. */
export function lau(): Geo {
  const g = new Geo(), stems: [number, number, number, number][] = [[0, 0, 2.5, 0.7], [0.42, 0.3, 1.9, 0.8], [-0.42, 0.22, 2.1, 0.55], [0.12, -0.42, 1.65, 0.75], [-0.34, -0.36, 1.35, 0.6]]
  stems.forEach(([x, z, h, lean], i) => {
    const anim: Sway = (_x, y) => { const t = y / 2.7; return [0.32 * t * t, 0, 0.12 * t * t, i * 0.5] }, o = { cap: false, line: 0.5, anim }
    const p: V3 = [x, 0, z], mid = add(p, [lean * 0.25, h * 0.6, 0]), top = add(p, [lean * 0.6, h * 0.95, lean * 0.1])
    rod(g, p, mid, 0.05, 0.045, 3, 'tre', o); rod(g, mid, top, 0.045, 0.03, 3, 'tre', o)
    const run = [[0, -0.1], [0.14, 0.32], [0.42, 0.6], [0.8, 0.62], [1.15, 0.36]].map(([dx, dy]): V3 => add(top, [dx, dy, dx * 0.12]))
    frond(g, run, 0.34, 'vai', { up: unit([-0.25, 0.7, 0.75]), line: 0.55, anim })
  })
  for (let i = 0; i < 7; i++) { const a = i * 2.4 + 1; leaf(g, polar(0.3, a), polar(0.62, a, 1), 1.0 + (i % 3) * 0.28, 0.27, i % 2 ? 'la' : 'tre', { droop: 0.34, line: 0.6, anim: (_x, y) => [0.14 * y, 0, 0.05 * y, i * 0.5] }) }
  return g
}

/** Lotus on the water: pads with their notch, a flower, a bud and a seed pod. Floats at y = 0. */
export function sen(): Geo {
  const g = new Geo()
  const pads: [number, number, number, number, PalName][] = [[-0.6, 0.32, 0.76, 0.5, 'la'], [0.62, 0.52, 0.62, 2.4, 'coSam'], [0.42, -0.62, 0.7, 4.2, 'la'], [-0.72, -0.78, 0.46, 1.4, 'coSam'], [1.26, -0.2, 0.38, 3.2, 'la']]
  for (const [x, z, r, a0, c] of pads) for (const [k, y, col] of [[1, 0.04, c === 'la' ? 'treNon' : 'la'], [0.82, 0.07, c]] as const) {
    const t: number[] = [], n = 8, rim = (i: number) => add([x, y, z], polar(r * k, a0 + 0.2 + (i / n) * (TAU - 0.4)))
    for (let i = 0; i < n; i++) t.push(x, y, z, ...rim(i), ...rim(i + 1))
    g.tris(t, col, { line: 0.6 })
  }
  g.at([0, 0.16, 0], () => {
    petals(g, 7, [0.08, 0.02], [0.44, 0.14], [0.62, 0.46], 'sen', 'hoa', { line: 0.6 })
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.4; leaf(g, polar(0.1, a, 0.05), polar(0.42, a, 1), 0.6, 0.36, i % 2 ? 'trang' : 'sen', { droop: 0, line: 0.6, fold: 0.15 }) }
    spike(g, [0, 0.08, 0], [0, 1, 0], 0.15, 0.36, 5, 'luaChin', { line: 0.6 })
  })
  const stalk = (x: number, z: number, h: number) => rod(g, [x, -0.2, z], [x, h, z], 0.035, 0.035, 3, 'la', { cap: false, line: 0.6 })
  stalk(-0.18, -0.68, 0.62); rod(g, [-0.18, 0.56, -0.68], [-0.18, 0.76, -0.68], 0.03, 0.15, 5, 'sen', { cap: false }); rod(g, [-0.18, 0.76, -0.68], [-0.2, 1.08, -0.68], 0.15, 0.01, 5, 'hoa', { cap: false })
  stalk(1.0, 0.12, 0.42); spike(g, [1.0, 0.62, 0.12], [0, -1, 0], 0.19, 0.24, 7, 'tre'); g.at([1.0, 0.62, 0.12], () => annulus(g, 0, 0.19, 7, 'treNon', { line: 0.6 }))
  return g
}
