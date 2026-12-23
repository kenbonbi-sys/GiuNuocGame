/** What the land gives: bamboo, limestone, bronze ore, and what is left when they are spent. */
import type { BufferGeometry } from 'three'
import type { NodeKind } from '../../sim/board.ts'
import { Geo, Rng, TAU, add, annulusAt, leaf, lerp, loft, polar, rod, type PalName, type V3 } from './kit.ts'
import { culm } from './earth.ts'

type Variant = 0 | 1 | 2

/** A clump: few fat culms fanning out of one root, tips bowed over, young shoots at the foot. */
function bambooClump(v: Variant): Geo {
  const g = new Geo(), rng = new Rng(100 + v * 7), n = [5, 4, 5][v]
  g.lathe([[0.95, 0], [0.7, 0.16], [0.001, 0.24]], 9, 'datSam', { line: 0.8 })
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rng.range(-0.25, 0.25) + v, tall = lerp(3.9, 5.2, ((i * 3 + v) % n) / (n - 1)), out = rng.range(1.0, 1.5)
    culm(g, polar(0.42, a, 0.1), polar(out, a), tall, rng.range(0.18, 0.21), { stem: i % 3 === 2 ? 'treNon' : 'tre', ring: i % 3 === 2 ? 'tre' : 'treNon', leaf: 'la', leaf2: i % 2 ? 'coSam' : 'co', seg: 4, hands: 3, blades: 4, blade: 1.45, ph: i * 1.3 + v, from: 0.6 })
  }
  for (let i = 0; i < 2 + (v % 2); i++) {
    const p = polar(1.0, i * 2.3 + v * 1.7 + 0.5), h = rng.range(0.6, 0.95)
    g.cone(0.19, h, 6, 'phuSa', { p }); for (const k of [0.3, 0.62]) leaf(g, add(p, polar(0.13 * (1 - k), i + k * 5, h * k)), polar(0.5, i + k * 5, 1), 0.32, 0.16, 'treNon', { droop: 0.05, line: 0.7 })
  }
  return g
}

/** Loops of a rock: `n`-sided, uneven, waisted at the foot the way the sea undercuts karst. */
function rockRings(rng: Rng, n: number, prof: [number, number][], squash = 1): V3[][] {
  const wob = Array.from({ length: n }, () => rng.range(0.82, 1.18)), a0 = rng.range(0, TAU)
  return prof.map(([r, y], k) => Array.from({ length: n }, (_, i): V3 => {
    const a = a0 + ((i + (k % 2) * 0.28) / n) * TAU, q = r * wob[i] * rng.range(0.93, 1.07)
    return [Math.sin(a) * q, y + (k ? rng.range(-0.07, 0.07) : 0), Math.cos(a) * q * squash]
  }))
}
/** Limestone: a crown of standing stones, bright on top, green where the rain sits. */
function boulders(v: Variant): Geo {
  const g = new Geo(), rng = new Rng(130 + v * 5)
  const set: [number, number, number, number][] = [
    [[0, -0.2, 0.95, 2.3], [0.95, 0.4, 0.62, 1.25], [-0.85, 0.55, 0.55, 0.85]],
    [[-0.35, -0.1, 0.85, 1.7], [0.7, -0.25, 0.72, 2.45], [0.35, 0.95, 0.5, 0.7]],
    [[0.1, 0, 1.12, 1.55], [-0.95, 0.3, 0.6, 2.0], [0.85, 0.7, 0.46, 0.7]],
  ][v] as [number, number, number, number][]
  set.forEach(([x, z, r, h], i) => g.at([x, 0, z], () => {
    const n = i ? 6 : 7, R = rockRings(rng, n, [[r * 0.92, 0], [r * 0.86, h * 0.2], [r * 1.06, h * 0.5], [r * 0.82, h * 0.82], [r * 0.36, h]])
    loft(g, R.slice(0, 3), 'daSam', { flat: true, open: true }); loft(g, R.slice(2, 4), 'da', { flat: true, open: true })
    loft(g, R.slice(3), i === 2 ? 'da' : 'coSam', { flat: true })
    // a dribble of moss down the shoulder and a tuft on the crown
    if (i < 2) { const a = rng.range(0.4, 1.2) * (i ? -1 : 1), p = polar(r * 0.88, a, h * 0.78); g.tris([...add(p, polar(0.3, a + Math.PI / 2)), ...add(p, [0, -h * 0.26, 0.12]), ...add(p, polar(0.3, a - Math.PI / 2))].map((q, k) => q + (k % 3 === 1 ? 0.04 : 0)), 'coSam', { line: 0.6 }) }
    if (i !== 1) for (let k = 0; k < 4; k++) leaf(g, [0, h - 0.05, 0], polar(0.55, k * 1.6 + v, 1), 0.5, 0.2, k % 2 ? 'la' : 'co', { droop: 0.2, line: 0.7, anim: (_x, y) => [0.08 * (y - h), 0, 0.05 * (y - h), k] })
  }))
  return g
}

/** Ore: a boulder of tilted beds, stone and metal by turns, so the bright seams show from every side. */
function ore(v: Variant): Geo {
  const g = new Geo(), rng = new Rng(160 + v * 5)
  const beds: [PalName, number][][] = [
    [['daSam', 0.42], ['dong', 0.24], ['daSam', 0.3], ['vang', 0.16], ['dongRi', 0.24], ['daSam', 0.36]],
    [['daSam', 0.36], ['dongRi', 0.2], ['dong', 0.26], ['daSam', 0.42], ['vang', 0.18], ['daSam', 0.32]],
    [['daSam', 0.46], ['vang', 0.18], ['daSam', 0.3], ['dong', 0.26], ['dongRi', 0.18], ['daSam', 0.34]],
  ]
  const block = (x: number, z: number, k: number, yaw: number, tilt: number, list: [PalName, number][]) => g.at([x, 0.52 * k, z], () => {
    const all = list.reduce((s, b) => s + b[1], 0), n = 7, wob = Array.from({ length: n }, () => rng.range(0.84, 1.14))
    // beds are stacked along y here, then the whole block is laid over on its side
    const ring = (y: number, m: number): V3[] => { const u = (y / all) * 2 - 1, r = Math.sqrt(Math.max(0.12, 1 - u * u * 0.86)) * 1.02 * m; return Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * TAU; return [Math.sin(a) * r * wob[i], y - all / 2, Math.cos(a) * r * wob[(i + 2) % n]] }) }
    let y = 0
    for (const [c, h] of list) { const metal = c !== 'daSam', m = metal ? 1.1 : 1; loft(g, [ring(y, m), ring(y + h, m)], c, { flat: true, line: metal ? 0.8 : 1 }); y += h }
  }, [0, yaw, tilt], k)
  block(-0.1, -0.1, 1.02, 0.4 + v * 0.9, 0.95, beds[v])
  block(0.95, 0.72, 0.5, 1.9 + v, -0.8, beds[(v + 1) % 3].slice(1, 5))
  // nuggets washed out at the foot
  for (let i = 0; i < 4; i++) g.ball(rng.range(0.13, 0.2), 0, i % 2 ? 'dong' : 'dongRi', { p: polar(rng.range(1.05, 1.3), 2.2 + i * 1.1 + v, 0.09) })
  return g
}

export function nodeModel(kind: NodeKind, variant: Variant): BufferGeometry {
  return { tre: bambooClump, da: boulders, dong: ore }[kind](variant).build()
}

export function nodeStump(kind: NodeKind): BufferGeometry {
  const g = new Geo(), rng = new Rng(190)
  if (kind === 'tre') {
    g.lathe([[0.95, 0], [0.7, 0.14], [0.001, 0.2]], 9, 'datSam', { line: 0.8 })
    for (let i = 0; i < 6; i++) {
      const p = polar(i ? 0.5 : 0, i * 1.26, 0.08), h = rng.range(0.28, 0.6), t: V3 = add(p, polar(0.07, i * 1.26, h))
      rod(g, p, t, 0.18, 0.17, 7, 'tre', { cap: false }); rod(g, add(t, [0, -0.02, 0]), add(t, [0, 0.03, 0]), 0.2, 0.18, 7, 'vai'); rod(g, add(t, [0, 0.02, 0]), add(t, [0, 0.045, 0]), 0.09, 0.09, 6, 'muc', { line: 0.4 })
    }
    for (let i = 0; i < 4; i++) leaf(g, polar(0.95, i * 1.7 + 0.4, 0.05), polar(1, i * 2.1), 0.6, 0.2, i % 2 ? 'romSam' : 'la', { droop: 0, line: 0.7 })
  } else if (kind === 'da') {
    annulusAt(g, 1.05, 0.03, 'san', { line: 0.5 }, 9)
    for (let i = 0; i < 6; i++) { const r = rng.range(0.2, 0.36); g.at(polar(i ? rng.range(0.55, 0.95) : 0.1, i * 1.25), () => loft(g, rockRings(rng, 5, [[r, 0], [r * 1.05, r * 0.6], [r * 0.5, r * 1.1]]), i % 2 ? 'da' : 'daSam', { flat: true })) }
  } else {
    // a pit with a lip of spoil
    g.lathe([[1.2, 0], [0.98, 0.24], [0.74, 0.26], [0.5, 0.05]], 10, 'datSam', { flat: true }); annulusAt(g, 0.56, 0.06, 'datDam', {}, 10)
    for (let i = 0; i < 5; i++) g.ball(rng.range(0.11, 0.18), 0, (['daSam', 'dong', 'daSam', 'dongRi', 'daSam'] as PalName[])[i], { p: polar(rng.range(0.85, 1.1), i * 1.35, 0.24) })
  }
  return g.build()
}
