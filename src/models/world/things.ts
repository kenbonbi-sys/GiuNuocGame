/** Things people have set about the village: the New Year pole, a sampan, haystack, well, water jars. */
import {
  Geo, Rng, TAU, add, annulus, annulusAt, bead, blade, both, leaf, lerp, nonLa, polar, rod, sawBelt, sawRing, sheet, wind, type PalName, type Sway, type V3,
} from './kit.ts'

/**
 * Cây nêu: the pole that tells demons this ground is taken. A living tuft at the tip, a hoop of clay chimes, a long red
 * streamer, a lantern so the ancestors find the way, and a bow of lime powder drawn at its foot.
 */
export function cayNeu(): { geo: Geo; lamps: V3[] } {
  const g = new Geo(), H = 8.7, sway = wind(0.42, 9)
  const at = (t: number): V3 => [0.95 * t ** 4, H * t - 0.25 * t ** 6, 0]
  g.lathe([[0.7, 0], [0.56, 0.22], [0.3, 0.3], [0.001, 0.34]], 9, 'da'); sawBelt(g, 0.66, 0.04, 0.17, 9, 'daSam', { rt: 0.58, line: 0.5 })
  for (let i = 0; i < 9; i++) {
    const a = at(i / 9), b = at((i + 1) / 9), r = lerp(0.15, 0.05, i / 9)
    rod(g, a, b, r, lerp(0.15, 0.05, (i + 1) / 9), 6, i % 2 ? 'treNon' : 'tre', { cap: false, anim: sway })
    if (i) rod(g, a, add(a, [0, 0.1, 0]), r * 1.4, r * 1.4, 6, 'luaChin', { cap: false, anim: sway, line: 0.7 })
  }
  // the tuft left on when the bamboo was cut
  for (let i = 0; i < 7; i++) { const p = at(0.88 + 0.12 * (i / 6)), a = i * 2.4; leaf(g, p, polar(1, a, 0.15), 1.05, 0.38, i % 2 ? 'la' : 'treNon', { droop: 0.55, full: true, line: 0.7, anim: () => sway(0, p[1], 0) }) }
  // hoop of chimes, bells and clay fish by turns
  const c = at(0.76), hold: Sway = () => sway(0, c[1], 0)
  g.torus(0.86, 0.09, 14, 4, 'son', { p: c, r: [Math.PI / 2, 0, 0], flat: false, anim: hold })
  for (let i = 0; i < 2; i++) { const a = 0.5 + i * Math.PI / 2; rod(g, add(c, polar(-0.86, a)), add(c, polar(0.86, a)), 0.05, 0.05, 4, 'treNon', { cap: false, line: 0.6, anim: hold }) }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, q = add(c, polar(0.86, a, -0.04)), swing: Sway = (_x, y) => { const s = sway(0, c[1], 0), k = Math.max(0, c[1] - y) * 0.35; return [s[0] + Math.cos(a) * k, 0, s[2] - Math.sin(a) * k, i * 0.9] }
    if (i % 2) g.tris([...add(q, [0, -0.02, 0]), ...add(q, polar(0.2, a + 1.57, -0.3)), ...add(q, polar(0.2, a - 1.57, -0.3)), ...add(q, polar(0.2, a + 1.57, -0.3)), ...add(q, [0, -0.44, 0]), ...add(q, polar(0.2, a - 1.57, -0.3)), ...add(q, [0, -0.36, 0]), ...add(q, polar(0.2, a + 1.57, -0.7)), ...add(q, polar(0.2, a - 1.57, -0.7))], 'dongRi', { line: 0.8, anim: swing })
    else rod(g, add(q, [0, -0.5, 0]), q, 0.22, 0.08, 6, 'vang', { line: 0.8, anim: swing })
  }
  // streamer, wave after wave running down it
  const s0 = add(at(0.93), [0.12, -0.1, 0.02]), flow: Sway = (_x, y) => { const s = sway(0, s0[1], 0), k = Math.max(0, (s0[1] - y) / 4); return [s[0] + 0.55 * k, 0, 0.3 * k, -k * 4.5] }
  const run = Array.from({ length: 9 }, (_, i): V3 => add(s0, [0.42 * Math.sin(i * 0.5), -i * 0.5, 0.1 * Math.sin(i * 0.8)]))
  blade(g, run, 0.68, 'son', { up: [0, 0, 1], cup: 0.12, line: 0.8, anim: flow }); blade(g, run.map(p => add(p, [0, 0, 0.06])), 0.26, 'vang', { up: [0, 0, 1], cup: 0, line: 0.6, anim: flow })
  for (const s of [-1, 1]) { const e = run[8]; g.tris([...e, ...add(e, [s * 0.34, 0, 0]), ...add(e, [s * 0.44, -0.7, 0])], 'son', { line: 0.8, anim: flow }) }
  // lantern under the hoop
  const l = add(c, [0, -0.35, 0]), still: Sway = (_x, y) => { const s = sway(0, c[1], 0), k = Math.max(0, l[1] - y); return [s[0] + 0.08 * k, 0, s[2] + 0.05 * k, 1.2] }
  g.at(l, () => { g.lathe([[0.08, 0], [0.3, -0.1], [0.24, -0.16]], 6, 'son', { flat: true, anim: (x, y) => still(x, y + l[1], 0) }); g.lathe([[0.22, -0.62], [0.28, -0.4], [0.24, -0.16]], 6, 'den', { flat: true, anim: (x, y) => still(x, y + l[1], 0) }); g.lathe([[0.05, -0.78], [0.26, -0.7], [0.22, -0.6]], 6, 'son', { flat: true, anim: (x, y) => still(x, y + l[1], 0) }) })
  return { geo: g, lamps: [add(l, [0, -0.4, 0])] }
}

/** Little sampan with painted eyes, a mat roof amidships, somebody's leaf hat left on the bow deck. */
export function thuyen(): { geo: Geo; lamps: V3[] } {
  const g = new Geo(), L = 2.3, N = 7
  const half = (u: number) => 0.62 * (1 - Math.abs(u) ** 2.6) + 0.1, rim = (u: number) => 0.34 + 0.62 * Math.abs(u) ** 3, keel = (u: number) => -0.3 + 0.55 * Math.abs(u) ** 4, deck = (u: number) => Math.max(0.06, rim(u) - 0.16)
  const rows = (f: (u: number) => V3[]) => Array.from({ length: N + 1 }, (_, i) => f((i / N) * 2 - 1))
  sheet(g, rows(u => [[-half(u), rim(u), u * L], [-half(u) * 0.72, keel(u), u * L * 0.94], [half(u) * 0.72, keel(u), u * L * 0.94], [half(u), rim(u), u * L]]), 'goSam', { flat: false })
  sheet(g, rows(u => [[-half(u) * 0.86, deck(u), u * L * 0.97], [half(u) * 0.86, deck(u), u * L * 0.97]]), 'go')
  both(g, () => sheet(g, rows(u => [[half(u) - 0.05, rim(u), u * L], [half(u) + 0.08, rim(u) + 0.05, u * L]]), 'son'))
  for (const s of [1, -1]) g.box(0.36, 0.12, 0.16, 'son', { p: [0, rim(1) + 0.03, s * L] })
  // eyes to see the way
  both(g, () => g.at([half(0.78) + 0.03, 0.4, L * 0.78], () => { annulus(g, 0, 0.21, 8, 'giay'); g.at([0, 0.02, 0.02], () => annulus(g, 0, 0.1, 5, 'muc', { line: 0 })) }, [0, 0.42, -Math.PI / 2 + 0.1]))
  // mat roof
  const hoop = (z: number, k: number) => Array.from({ length: 7 }, (_, i): V3 => { const a = Math.PI * (1 - i / 6); return [Math.cos(a) * 0.64 * k, 0.4 + Math.sin(a) * 0.72 * k, z] })
  sheet(g, [hoop(-0.05, 1), hoop(-1.15, 1)], 'rom', { flat: false }); for (const z of [-1.1, -0.1]) sheet(g, [hoop(z + 0.12, 1.05), hoop(z - 0.12, 1.05)], 'romSam', { flat: false, line: 0.7 })
  g.at([0.02, 0.28, 1.05], () => nonLa(g, 0.46, 0.33, {}, 8), [0.1, 0, -0.12])
  // long stern oar, lamp on a stick at the bow
  rod(g, [0.3, 0.62, -1.3], [1.15, -0.25, -2.5], 0.05, 0.05, 3, 'rom', { cap: false }); leaf(g, [1.0, -0.1, -2.3], [0.42, -0.42, -0.72], 0.9, 0.32, 'go', { droop: 0, fold: 0 })
  rod(g, [0, 0.7, 2.05], [0, 1.32, 1.9], 0.03, 0.03, 3, 'goSam', { cap: false }); bead(g, [0, 1.16, 1.9], 0.16, 'den')
  return { geo: g, lamps: [[0, 1.2, 1.9]] }
}

/** Haystack built round a pole in overhanging tiers, an old clay pot turned over on top to keep the rain out. */
export function cayRom(): Geo {
  const g = new Geo(), rng = new Rng(23), cuts: number[] = []
  // each tier runs from [radius, height] at its top to its belly and its hem
  const tiers: [number, number][][] = [[[1.12, 1.35], [1.44, 0.85], [1.5, 0.08]], [[0.7, 2.2], [1.12, 1.85], [1.3, 1.12]], [[0.07, 3.0], [0.55, 2.65], [0.88, 1.98]]]
  tiers.forEach((P, k) => {
    const n = 11 - k, [r1, y1] = P[2]
    g.lathe([...P].reverse(), n, 'rom'); sawBelt(g, r1, y1 + 0.01, -0.22, n, 'rom', { rt: r1 + 0.06, line: 0.8 })
    // straws: long cuts running down each tier
    const at = (a: number, t: number) => { const i = t < 0.4 ? 0 : 1, f = i ? (t - 0.4) / 0.6 : t / 0.4; return polar(lerp(P[i][0], P[i + 1][0], f) + 0.035, a, lerp(P[i][1], P[i + 1][1], f)) }
    for (let i = 0; i < n; i++) { const a = ((i + rng.range(0.2, 0.8)) / n) * TAU, w = 0.08 / r1, t0 = rng.range(0.1, 0.4), t1 = t0 + rng.range(0.4, 0.55); cuts.push(...at(a - w, t0 + 0.12), ...at(a, t1), ...at(a + w, t0)) }
  })
  g.tris(cuts, 'romSam', { line: 0.25 })
  g.at([0, 0.04, 0], () => sawRing(g, 1.3, 1.95, 11, 'rom', { line: 0.7 }))
  rod(g, [0, 2.9, 0], [0.05, 3.4, 0], 0.1, 0.09, 5, 'go', { cap: false })
  g.lathe([[0.32, 0], [0.42, 0.24], [0.24, 0.52], [0, 0.56]], 7, 'phuSa', { p: [0.05, 3.1, 0], r: [0, 0, -0.14] })
  return g
}

/** Village well: a lotus-carved curb worn round by ropes, two pails and the yoke they came on. */
export function gieng(): Geo {
  const g = new Geo(), n = 10
  annulusAt(g, 1.8, 0.05, 'phuSa', {}, 11); g.at([0, 0.07, 0], () => sawRing(g, 1.72, 1.2, 11, 'dat', { line: 0.6 }))
  g.lathe([[1.12, 0], [1.04, 0.5], [1.18, 0.6], [1.18, 0.74], [0.8, 0.74], [0.8, 0.3]], n, 'da', { flat: true })
  sawBelt(g, 1.13, 0.03, 0.42, n, 'daSam', { rt: 1.06, line: 0.7 })
  annulusAt(g, 0.8, 0.34, 'cham', { line: 0.8 }, n)
  // rings on the water where a drop has just fallen, moss on the lip
  g.at([0.12, 0.36, 0.1], () => annulus(g, 0.3, 0.4, 8, 'chamNhat', { line: 0.4 }))
  for (const a of [0.5, 2.3, 4.6]) { const l = polar(1.2, a - 0.25, 0.76), r = polar(1.2, a + 0.25, 0.76); g.tris([...l, ...polar(1.24, a, 0.36), ...r, ...l, ...r, ...polar(0.86, a, 0.76)], 'coSam', { line: 0.6 }) }
  for (const [x, z] of [[1.45, 0.62], [0.95, 1.36]]) g.at([x, 0.05, z], () => {
    rod(g, [0, 0, 0], [0, 0.3, 0], 0.23, 0.28, 6, 'go', { cap: false }); rod(g, [0, 0.28, 0], [0, 0.44, 0], 0.31, 0.31, 6, 'dong', { cap: false, line: 0.7 }); annulusAt(g, 0.28, 0.41, 'chamNhat', { line: 0.5 }, 6)
    for (const s of [1, -1]) g.tris([0.3 * s, 0.42, 0.04, 0, 0.8, 0.04, 0, 0.8, -0.04, 0.3 * s, 0.42, 0.04, 0, 0.8, -0.04, 0.3 * s, 0.42, -0.04], 'tre', { line: 0.6 })
  })
  rod(g, [1.95, 0.1, -0.35], [0.98, 0.86, 0.35], 0.07, 0.05, 4, 'treNon', { cap: false })
  return g
}

/** Stoneware jars in a row, glaze run down in teeth: one under a leaf hat, one full of rain, a small one for salt. */
export function chum(): Geo {
  const g = new Geo()
  const pot = (x: number, z: number, h: number, c: PalName, glaze: PalName, n = 7) => g.at([x, 0, z], () => {
    const r = h * 0.43
    g.lathe([[r * 0.6, 0], [r, h * 0.45], [r * 0.93, h * 0.66]], n, c)
    g.lathe([[r * 0.95, h * 0.62], [r * 0.64, h * 0.88], [r * 0.74, h]], n, glaze); sawBelt(g, r * 0.985, h * 0.64, -h * 0.22, n, glaze, { rt: r * 1.03, line: 0.6 })
  })
  pot(-0.52, 0, 1.5, 'phuSa', 'goSam'); pot(0.62, 0.12, 1.25, 'datDam', 'romSam'); pot(0.16, 0.95, 0.85, 'phuSa', 'goSam', 6)
  g.at([-0.52, 1.44, 0], () => nonLa(g, 0.62, 0.44, {}, 8), [0.06, 0, 0.08])
  g.at([0.62, 1.2, 0.12], () => annulus(g, 0, 0.36, 8, 'chamNhat', { line: 0.6 })); annulusAt(g, 0.25, 0.8, 'muc', { p: [0.16, 0, 0.95] }, 6)
  // ladle made of half a coconut
  bead(g, [0.7, 1.28, 0.1], 0.2, 'goSam', { s: [1, 0.8, 1] }); rod(g, [0.76, 1.32, 0.14], [1.24, 1.64, 0.3], 0.045, 0.04, 3, 'treNon', { cap: false })
  return g
}
