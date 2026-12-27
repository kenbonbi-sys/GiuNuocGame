/**
 * The wilds round Loa Thành: what the hand can gather, what is left of it, and all the rest that stands about the land.
 * Hundreds of these are in the picture at once and the camera looks down from far away, so every one is a plain, plump
 * silhouette with its own tone: pale sticks and pebbles in the grass, dark ironwood over green trees, veins that shine.
 *
 * Origin on the ground at the middle, y up. Leaves move through aAnim; what moves and is thin also lets the sun through.
 */
import * as THREE from 'three'
import type { BufferGeometry } from 'three'
import {
  Geo, Rng, TAU, add, annulusAt, bead, beam, blade, both, clad, cross, flat, leaf, lerp, loft, mix, polar, rod, sheet, spike, turned, unit,
  type PalName, type Slope, type Sway, type V3,
} from '../../models/world/kit.ts'
import { nodeModel, nodeStump } from '../../models/world/nodes.ts'
import { hoaDong, lau, sen } from '../../models/world/plants.ts'
import { turtle } from '../../models/world/beasts.ts'
import type { NodeKind } from '../core/types.ts'

type Variant = 0 | 1 | 2

// ------------------------------------------------------------------ leaves

/** The wind in a crown: all of it leans together, and each part trembles in its own time. The trunk, near the axis, only leans. */
const breeze = (k: number, h: number, shake = 0.05): Sway => (x, y, z) => {
  const t = Math.max(0, y / h), q = k * t * t, far = Math.min(1, Math.max(0, Math.hypot(x, z) - 0.45)), r = shake * far
  return [q + r * 0.6, r * 0.5, q * 0.5 + r * 0.7, (x * 0.9 + z * 0.7) * far]
}

/**
 * Leaves of a crown, laid down colour by colour. The light falls on them as on the round mass they belong to and not as on
 * so many cards: every corner leans away from the middle of its clump. That is what makes a few hundred triangles a tree.
 */
class Leaves {
  private bag = new Map<PalName, { p: number[]; n: number[] }>()
  private into(c: PalName) { let b = this.bag.get(c); if (!b) this.bag.set(c, (b = { p: [], n: [] })); return b }
  /** `out` is the way the upper side looks; `round` 0..1 how much the light follows the clump about `mid`. Creased along the rib. */
  put(c: PalName, p: V3, dir: V3, out: V3, len: number, w: number, mid: V3, round = 0.6, droop = 0) {
    const b = this.into(c), d = unit(dir), s = unit(cross(d, out)), u = cross(s, d), m = add(add(p, d, len * 0.42), u, -w * 0.16), t = add(add(p, d, len), [0, -1, 0], len * droop)
    for (const k of [1, -1]) {
      const own = unit(add(u, s, k * 0.32)), e = add(m, s, (k * w) / 2)
      for (const v of k > 0 ? [p, e, t] : [p, t, e]) { b.p.push(...v); b.n.push(...unit(mix(own, unit([v[0] - mid[0], v[1] - mid[1], v[2] - mid[2]]), round))) }
    }
  }
  /** Blade of grass: foot, bend, tip; stands up and falls over. Three triangles. */
  blade(c: PalName, p: V3, a: number, lean: number, h: number, w: number, fall: number) {
    const b = this.into(c), s: V3 = [Math.cos(a) * w * 0.5, 0, -Math.sin(a) * w * 0.5], m = add(p, polar(lean * 0.42, a, h * 0.62)), t = add(p, polar(lean, a, h * (1 - fall))), A = add(p, s, 0.8), B = add(p, s, -0.8), C = add(m, s), D = add(m, s, -1)
    const lo: V3 = polar(0.5, a, 0.6), hi: V3 = unit(polar(0.7 - fall, a, 0.8))
    for (const [v, n] of [[A, lo], [C, hi], [B, lo], [B, lo], [C, hi], [D, hi], [D, hi], [C, hi], [t, hi]] as [V3, V3][]) { b.p.push(...v); b.n.push(...unit(n)) }
  }
  /** single triangle, for ferns and the like */
  tri(c: PalName, a: V3, b: V3, d: V3, up: V3) {
    const q = this.into(c), n = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]])), f = n[0] * up[0] + n[1] * up[1] + n[2] * up[2] < 0
    for (const v of f ? [a, d, b] : [a, b, d]) { q.p.push(...v); q.n.push(...(f ? [-n[0], -n[1], -n[2]] : n)) }
  }
  lay(g: Geo, anim: Sway) {
    for (const [c, b] of this.bag) {
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3))
      g.add(geo, c, { flat: false, anim })
    }
    this.bag.clear()
  }
}

interface Green { core: PalName; low: PalName; mid: PalName; top: PalName; /** a few odd leaves */ odd?: PalName; oddly?: number }
/** A mass of leaves: a dark heart, and over it leaves like shingles with their tips in the air. 20 + 2n triangles. */
function clump(g: Geo, L: Leaves, rng: Rng, p: V3, r: number, h: number, n: number, c: Green, anim: Sway, o: { len?: number; w?: number; low?: number } = {}) {
  const low = o.low ?? -0.45, len = o.len ?? 0.9, w = o.w ?? 0.5, a0 = rng.range(0, TAU)
  const heart = new THREE.IcosahedronGeometry(1, 0); heart.setAttribute('normal', heart.attributes.position.clone())
  g.add(heart, c.core, { p: add(p, [0, h * 0.08, 0]), s: [r * 0.72, h * 0.62, r * 0.72], r: [0, a0, 0], flat: false, anim })
  for (let i = 0; i < n; i++) {
    const y = lerp(0.97, low, (i + 0.5) / n), q = Math.sqrt(1 - y * y), a = a0 + i * 2.4 + rng.range(-0.25, 0.25), sa = Math.sin(a), ca = Math.cos(a), k = rng.range(0.66, 0.84)
    const at: V3 = [p[0] + sa * q * r * k, p[1] + y * h * k, p[2] + ca * q * r * k], out = unit([(sa * q) / r, y / h, (ca * q) / r])
    const dir: V3 = [out[0] * 0.62 + sa * y * 0.7 + rng.range(-0.38, 0.38), out[1] * 0.4 - q * 0.42 + rng.range(-0.16, 0.24), out[2] * 0.62 + ca * y * 0.7 + rng.range(-0.38, 0.38)]
    const lit = y + rng.range(-0.34, 0.34), col = c.odd && rng.chance(c.oddly ?? 0.06) ? c.odd : lit > 0.6 ? c.top : lit > -0.05 ? c.mid : c.low
    const l = len * rng.range(0.82, 1.2)
    L.put(col, add(at, unit(dir), -l * 0.36 * Math.max(0, y)), dir, out, l, w * rng.range(0.85, 1.15), p, 0.62, 0.14)
  }
}

/** Fern: `n` arching fronds with leaflets on either side, 2 triangles a step. */
function fern(L: Leaves, p: V3, n: number, len: number, rise: number, c: PalName, c2: PalName, a0 = 0, span = TAU) {
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * span, S = 4, k = 1 - 0.18 * (i % 3), at = (t: number): V3 => add(p, polar(len * k * t, a + 0.12 * t, rise * k * (1.9 * t - 1.75 * t * t)))
    for (let j = 0; j < S; j++) {
      const t = j / S, A = at(t), B = at(t + 1 / S), w = len * 0.26 * Math.sin(Math.PI * (0.22 + 0.7 * t))
      for (const s of [1, -1]) L.tri(i % 2 ? c : c2, A, B, add(mix(A, B, 0.9), [Math.cos(a) * s * w, -w * 0.28, -Math.sin(a) * s * w]), [0, 1, 0])
    }
  }
}

// ------------------------------------------------------------------ stone

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const anyWay = (rng: Rng): V3 => { const y = rng.range(-1, 1), a = rng.range(0, TAU), q = Math.sqrt(1 - y * y); return [Math.sin(a) * q, y, Math.cos(a) * q] }

type Poly = V3[]
/** What is left of a cube when these planes have been struck off it: its faces as polygons. A plane is a direction and how far out it lies. */
function solid(planes: { n: V3; d: number }[]): { f: Poly; n: V3 }[] {
  const K = 1.6, q = (a: V3, u: V3, v: V3): Poly => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [0, 1, 2].map(k => K * (a[k] + u[k] * i + v[k] * j)) as V3)
  let faces: { f: Poly; n: V3 }[] = ([[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]] as V3[][]).map(([n, u, v]) => ({ f: q(n, u, v), n }))
  for (const { n, d } of planes) {
    const next: typeof faces = [], rim: V3[] = []
    for (const F of faces) {
      const out: Poly = []
      F.f.forEach((a, i) => { const b = F.f[(i + 1) % F.f.length], da = dot(a, n) - d, db = dot(b, n) - d; if (da <= 0) out.push(a); if (da * db < 0) { const m = mix(a, b, da / (da - db)); out.push(m); rim.push(m) } })
      if (out.length > 2) next.push({ f: out, n: F.n })
    }
    if (rim.length > 2) {
      // the new face: its corners put in order round the middle
      const m = [0, 1, 2].map(k => rim.reduce((s, r) => s + r[k], 0) / rim.length) as V3, u = unit(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(n, u), ang = (r: V3) => { const e = add(r, m, -1); return Math.atan2(dot(e, v), dot(e, u)) }
      const ring = rim.sort((a, b) => ang(a) - ang(b)).filter((r, i, all) => Math.hypot(...add(r, all[(i + all.length - 1) % all.length], -1)) > 1e-4)
      if (ring.length > 2) next.push({ f: ring, n })
    }
    faces = next
  }
  return faces
}
/** Cuts a polygon where a value given at its corners passes `levels`; hands every strip on with its number. */
function strips(p: { v: V3; s: number[] }[], k: number, levels: number[], f: (p: { v: V3; s: number[] }[], i: number) => void) {
  let rest = p
  for (let i = 0; i <= levels.length && rest.length > 2; i++) {
    if (i === levels.length) { f(rest, i); break }
    const lo: typeof p = [], hi: typeof p = [], l = levels[i]
    rest.forEach((a, j) => { const b = rest[(j + 1) % rest.length], da = a.s[k] - l, db = b.s[k] - l; (da <= 0 ? lo : hi).push(a); if (da * db < 0) { const t = da / (da - db), m = { v: mix(a.v, b.v, t), s: a.s.map((q, e) => lerp(q, b.s[e], t)) }; lo.push(m); hi.push(m) } })
    if (lo.length > 2) f(lo, i)
    rest = hi
  }
}
interface Vein { q: (v: V3) => number; levels: number[] }
/**
 * A boulder: planes struck off a block, sunk a little into the ground. `paint` says what a face is made of, from its middle,
 * the way it looks up, and the number of the strip it lies in for each vein.
 */
function rock(g: Geo, rng: Rng, p: V3, size: V3, cuts: number, paint: (c: V3, up: number, a: number, b: number) => PalName, veins: Vein[] = [], sink = 0.24) {
  const by = new Map<PalName, number[]>(), y0 = -1 + sink * 2, a0 = rng.range(0, TAU)
  // evenly round with some chance in it, so that no side is left bulging
  const planes = Array.from({ length: cuts }, (_, i) => { const y = lerp(0.95, -0.5, i / (cuts - 1)), a = a0 + i * 2.4 + rng.range(-0.35, 0.35), q = Math.sqrt(1 - y * y); return { n: unit([Math.sin(a) * q, y + rng.range(-0.15, 0.15), Math.cos(a) * q]), d: rng.range(0.66, 0.96) } })
  planes.push({ n: [0, -1, 0], d: -y0 })
  for (const { f, n } of solid(planes)) {
    if (n[1] < -0.999) continue
    const mid = [0, 1, 2].map(k => f.reduce((s, r) => s + r[k], 0) / f.length) as V3, up = unit([n[0] / size[0], n[1] / size[1], n[2] / size[2]])[1]
    const at = (v: V3) => ({ v, s: veins.map(e => e.q(v)) }), lay = (q: { v: V3 }[], a: number, b: number) => {
      const c = paint(mid, up, a, b); let t = by.get(c); if (!t) by.set(c, (t = []))
      for (let i = 1; i + 1 < q.length; i++) for (const v of [q[0].v, q[i].v, q[i + 1].v]) t.push(p[0] + v[0] * size[0], p[1] + (v[1] - y0) * size[1], p[2] + v[2] * size[2])
    }
    if (!veins.length) { lay(f.map(at), 0, 0); continue }
    // a vein bends at the corners and in the middle of a face, so it meets itself again on the other side of every edge
    const rim = f.map(at), m = at(mid)
    rim.forEach((a, i) => strips([m, a, rim[(i + 1) % rim.length]], 0, veins[0].levels, (q, i0) => (veins[1] && (i0 === 0 || i0 === veins[0].levels.length) ? strips(q, 1, veins[1].levels, (r, i1) => lay(r, i0, i1)) : lay(q, i0, -1))))
  }
  for (const [c, t] of by) g.tris(t, c)
}

/** The smallest stone that looks round: twenty faces, lit as one. */
function pebble(g: Geo, p: V3, r: number, s: V3, c: PalName, yaw = 0) {
  const o = new THREE.IcosahedronGeometry(r, 0); o.setAttribute('normal', o.attributes.position.clone())
  g.add(o, c, { p, s, r: [0, yaw, 0], flat: false })
}

// ------------------------------------------------------------------ loose things, for bare hands

/** Dead branch, bleached by the sun: a crooked fork, its broken ends bright, some dry leaves still on it. */
function canh(v: Variant): Geo {
  const g = new Geo(), rng = new Rng(300 + v * 3), wood = (['romSam', 'go', 'romSam'] as PalName[])[v]
  const stick = (a: V3, b: V3, r: number, c: PalName, seg = 5) => { rod(g, a, b, r, r * 0.72, seg, c, { cap: false }); return b }
  const end = (p: V3, d: V3, r: number) => spike(g, p, d, r, r * 1.1, 4, 'vai')
  const bend = [0.1, -0.14, 0.2][v], a: V3 = [-1.05, 0.1, 0.12], m: V3 = [-0.1, 0.17, bend], b: V3 = [0.95, 0.3, bend * -1.2]
  stick(a, m, 0.125, wood); stick(m, b, 0.1, wood); end(a, [-1, 0.1, 0], 0.125); end(b, [1, 0.3, -0.1], 0.075)
  const c: V3 = [0.72, 0.16, 0.72], d: V3 = [0.42, 0.46, -0.62]
  stick(m, c, 0.085, wood, 4); stick([0.3, 0.22, bend * 0.2], d, 0.07, wood, 4); end(c, [0.6, 0, 0.6], 0.06)
  // a second, thinner one across it: together they read as an armful
  if (v !== 1) { stick([-0.62, 0.05, -0.6], [0.32, 0.2, 0.78], 0.07, 'rom', 4); end([0.32, 0.2, 0.78], [0.3, 0.1, 1], 0.05) }
  else { stick([-0.75, 0.05, 0.62], [0.2, 0.24, -0.35], 0.07, 'rom', 4); end([-0.75, 0.05, 0.62], [-0.7, 0, 0.7], 0.07) }
  for (let i = 0; i < 5; i++) leaf(g, add([c, d, b, d, c][i], polar(0.05, i * 2)), polar(1, i * 1.9 + v + rng.range(0, 1), 0.25), 0.42, 0.2, i % 2 ? 'caoSam' : 'luaChin', { droop: 0.25, full: false, anim: (_x, y) => [0.03, 0.02 * y, 0.02, i] })
  return g
}

/** River pebbles washed together: pale, round, unlike the grey splinters of the ground. */
function cuoi(v: Variant): Geo {
  const g = new Geo(), rng = new Rng(320 + v * 3), n = [4, 3, 4][v]
  const tone: PalName[] = [['trang', 'da', 'cat', 'da'], ['da', 'trang', 'cat', 'da'], ['cat', 'trang', 'da', 'trang']][v] as PalName[]
  for (let i = 0; i < n; i++) {
    const r = [0.4, 0.33, 0.27, 0.21][i] * rng.range(0.94, 1.08), p = i ? polar(0.44 + 0.05 * i, i * 2.2 + v, r * 0.42) : [0, r * 0.46, 0] as V3
    pebble(g, p, r, [1.12, 0.66, 0.88], tone[i], rng.range(0, TAU))
  }
  for (let i = 0; i < 4; i++) bead(g, polar(rng.range(0.5, 0.75), i * 1.6 + v * 2 + 1, 0.05), rng.range(0.07, 0.1), i % 2 ? 'trang' : 'da')
  return g
}

/** Cỏ tranh: a sheaf of pale straw taller than a child, bowed by the wind, silver ears streaming over it. */
function tranh(v: Variant): Geo {
  const g = new Geo(), L = new Leaves(), rng = new Rng(340 + v * 3), anim: Sway = (x, y, z) => { const t = y / 1.6; return [0.22 * t * t, 0, 0.12 * t * t, x * 0.8 + z * 0.6] }
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4 + rng.range(-0.3, 0.3), in_ = i < 14
    L.blade((['caoLong', 'rom', 'luaNon', 'caoLong', 'rom'] as PalName[])[i % 5], polar(rng.range(0.04, in_ ? 0.22 : 0.4), a), a, in_ ? rng.range(0.15, 0.45) : rng.range(0.5, 0.9), in_ ? rng.range(1.35, 1.7) : rng.range(0.95, 1.4), 0.105, in_ ? 0.05 : 0.26)
  }
  for (let i = 0; i < 7; i++) {
    const a = i * 2.2 + v, q = polar(rng.range(0.1, 0.34), a, 1.2 + rng.range(-0.2, 0.25)), d = unit([Math.sin(a) * 0.3 + 0.4, 1, Math.cos(a) * 0.3]), k = i % 2 ? 0 : 1.57, w: V3 = [Math.cos(a + k) * 0.075, 0, -Math.sin(a + k) * 0.075], m = add(q, d, 0.26), t = add(q, d, 0.74)
    L.tri('trang', q, add(m, w), t, [0, 1, 0]); L.tri('trang', q, t, add(m, w, -1), [0, 1, 0])
  }
  L.lay(g, anim)
  return g
}

/** Wild rice: green blades below, heavy golden ears bowed outward above them. */
function luaMa(v: Variant): Geo {
  const g = new Geo(), L = new Leaves(), rng = new Rng(360 + v * 3), anim: Sway = (x, y, z) => { const t = y / 1.3; return [0.16 * t * t, 0, 0.1 * t * t, x * 0.9 + z * 0.7] }
  for (let i = 0; i < 12; i++) { const a = i * 2.4 + v; L.blade((['luaNon', 'co', 'luaNon'] as PalName[])[i % 3], polar(rng.range(0.1, 0.34), a), a, rng.range(0.3, 0.75), rng.range(0.8, 1.15), 0.12, 0.25) }
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4 + rng.range(-0.2, 0.2) + v, r = i < 5 ? rng.range(0.1, 0.24) : rng.range(0.34, 0.66), h = i < 5 ? rng.range(1.2, 1.45) : rng.range(0.9, 1.2), k = polar(r, a, h), s: V3 = [Math.cos(a) * 0.03, 0, -Math.sin(a) * 0.03]
    L.tri('luaNon', add(polar(r * 0.4, a), s), add(polar(r * 0.4, a), s, -1), k, polar(1, a))
    // the ear: up, over, and down again under its own weight
    const w: V3 = [Math.cos(a) * 0.085, 0, -Math.sin(a) * 0.085], e = add(k, polar(0.24, a, 0.07)), t = add(k, polar(0.5, a, -0.3)), c: PalName = i % 3 ? 'luaChin' : 'rom', up = polar(0.4, a, 1)
    L.tri(c, k, add(e, w), t, up); L.tri(c, k, t, add(e, w, -1), up); L.tri('luaChin', k, add(e, [0, -0.13, 0]), t, polar(1, a + 1.57))
  }
  L.lay(g, anim)
  return g
}

// ------------------------------------------------------------------ bamboo and trees

/** A grown clump: canes as thick as a thigh, thrown out and over like a fountain, their leaves in hanging hands. */
function tre(v: Variant): Geo {
  const g = new Geo(), L = new Leaves(), rng = new Rng(400 + v * 11), n = [7, 6, 7][v], sway = breeze(0.34, 7.5, 0.07)
  g.lathe([[1.05, 0], [0.75, 0.2], [0.001, 0.3]], 8, 'datSam')
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rng.range(-0.3, 0.3) + v, tall = [6.9, 5.5, 7.6, 6.1, 7.2, 5.2, 6.5][(i + v * 2) % 7], out = i % 3 === 1 ? rng.range(0.5, 0.9) : rng.range(1.5, 2.3), f = polar(rng.range(0.25, 0.6), a, 0.12), r = rng.range(0.15, 0.19)
    const at = (t: number): V3 => add(f, polar(out * t ** 2.3, a, tall * (t - 0.09 * out * t ** 4))), S = 4, young = i % 3 === 2
    // each length starts proud of the one below: that step is the joint
    for (let j = 0; j < S; j++) rod(g, at((j * 0.96) / S), at(((j + 1) * 0.96) / S), r * (1.16 - 0.66 * (j / S)), r * (0.94 - 0.66 * ((j + 1) / S)), 5, young ? 'treNon' : 'tre', { cap: false, anim: sway })
    const mid: V3 = [0, tall * 0.6, 0]
    for (let j = 0; j < 8; j++) {
      const t = lerp(0.36, 1, j / 7), p = at(t), b = a + (j % 2 ? 1.25 : -1.25) * (1.15 - t) + rng.range(-0.3, 0.3)
      for (const k of j === 7 ? [-0.9, 0, 0.9] : [-0.7, 0.2, 1.1]) {
        const c = b + k * (j % 2 ? 1 : -1), up = rng.range(-0.3, 0.3)
        L.put((['coSam', 'la', 'co', 'coSam', 'co', 'luaNon'] as PalName[])[rng.int(j > 4 ? 2 : 0, j > 4 ? 5 : 4)], p, polar(1, c, up), [0, 1, 0], rng.range(1.1, 1.5), 0.3, mid, 0.4, 0.4)
      }
    }
  }
  L.lay(g, sway)
  // shoots in their brown sheaths
  for (let i = 0; i < 2 + (v & 1); i++) g.cone(0.2, rng.range(0.65, 1), 5, 'phuSa', { p: polar(1.05, i * 2.2 + v * 1.7, 0) })
  return g
}

/** Trunk through points, thicker at the foot, seven-sided, in the wind of its crown. */
function trunk(g: Geo, pts: V3[], r0: number, r1: number, c: PalName, anim: Sway, seg = 7) {
  const n = pts.length - 1, r = (i: number) => (i ? lerp(r0, r1, i / n) : r0 * 1.35)
  for (let i = 0; i < n; i++) rod(g, pts[i], pts[i + 1], r(i), r(i + 1), seg, c, { cap: false, anim })
}

/** The tree everybody means when he says tree: short stout trunk, limbs like open arms, a wide green cloud. */
function roundTree(): Geo {
  const g = new Geo(), L = new Leaves(), rng = new Rng(431), sway = breeze(0.2, 7.4), C: Green = { core: 'laSam', low: 'laSam', mid: 'coSam', top: 'co', odd: 'la', oddly: 0.3 }
  trunk(g, [[0, 0, 0], [0.06, 0.5, 0], [0.16, 1.6, 0.05], [0.05, 2.9, 0]], 0.36, 0.27, 'moc', sway)
  const arms: [number, number, number, number, number][] = [[0.5, 1.75, 4.35, 1.5, 1.12], [2.0, 1.6, 4.8, 1.4, 1.1], [3.5, 1.85, 4.2, 1.45, 1.08], [5.05, 1.6, 4.9, 1.4, 1.1]]
  for (const [a, r, y, w, h] of arms) { rod(g, [0.06, 2.5, 0], polar(r * 0.72, a, y - 0.35), 0.2, 0.09, 4, 'moc', { cap: false, anim: sway }); clump(g, L, rng, polar(r, a, y), w, h, 48, C, sway) }
  rod(g, [0.05, 2.8, 0], [0, 5, 0], 0.22, 0.12, 4, 'moc', { cap: false, anim: sway })
  clump(g, L, rng, [0, 5.75, 0], 1.75, 1.4, 60, C, sway, { low: -0.3 })
  L.lay(g, sway)
  return g
}
/** Cây bàng: storeys of level branches like parasols one over the other, here and there a leaf gone red. */
function tierTree(): Geo {
  const g = new Geo(), L = new Leaves(), rng = new Rng(452), sway = breeze(0.24, 8.6), C: Green = { core: 'laSam', low: 'coSam', mid: 'co', top: 'luaNon', odd: 'ngoi', oddly: 0.035 }
  trunk(g, [[0, 0, 0], [0, 0.5, 0.02], [0.08, 2.6, 0.06], [-0.04, 5, 0], [0, 7.9, 0]], 0.31, 0.1, 'moc', sway, 6)
  const tiers: [number, number, number][] = [[3.5, 2.4, 4], [5.5, 1.9, 3], [7.2, 1.25, 2]]
  tiers.forEach(([y, r, n], k) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + k * 0.9 + rng.range(-0.2, 0.2), p = polar(r * 0.62, a, y + rng.range(-0.12, 0.16)), w = r * [0.6, 0.66, 0.7][k]
      rod(g, [0, y - 0.35, 0], add(p, [0, -0.05, 0]), 0.12, 0.06, 3, 'moc', { cap: false, anim: sway }); clump(g, L, rng, p, w, w * 0.34, 21, C, sway, { len: 1.0, w: 0.52, low: -0.1 })
    }
  })
  clump(g, L, rng, [0, 8.1, 0], 0.8, 0.6, 10, C, sway)
  L.lay(g, sway)
  return g
}
/** Cọ: the fan palm of the midland hills, whose leaves roof the houses and make the hats. */
function fanPalm(): Geo {
  const g = new Geo(), L = new Leaves(), rng = new Rng(473), H = 6.5, sway = breeze(0.34, 8), at = (t: number): V3 => [0.35 * t * t, H * t, -0.12 * t]
  for (let i = 0; i < 6; i++) rod(g, at(i / 6), at((i + 1) / 6), i ? 0.215 : 0.36, i ? 0.17 : 0.2, 6, 'moc', { cap: false, anim: sway })
  // stubs of old leaves
  for (let i = 0; i < 9; i++) { const t = 0.42 + i * 0.062, a = i * 2.4; spike(g, add(at(t), polar(0.14, a)), polar(0.7, a, 1), 0.1, 0.34, 3, 'goSam', { anim: sway }) }
  const hub = at(1)
  const fan = (a: number, tilt: number, stalk: number, r: number, c: PalName, c2: PalName) => {
    const d = polar(Math.cos(tilt), a, Math.sin(tilt)), s: V3 = [Math.cos(a), 0, -Math.sin(a)], u = cross(d, s), e = add(hub, d, stalk), n = 9
    rod(g, hub, e, 0.05, 0.04, 3, 'tre', { cap: false, anim: sway })
    // pleats open about the end of the stalk; every pleat ends in a point that hangs
    const ray = (k: number, q: number): V3 => { const b = (k / n - 0.5) * 4.3, z = Math.cos(b), x = Math.sin(b); return add(add(add(e, d, z * q), s, x * q), u.map(w => -w) as V3, -0.14 * q * q * 0.5 - (k % 1 ? 0 : 0.07)) }
    for (let k = 0; k < n; k++) {
      const A = ray(k, r * 0.62), B = ray(k + 1, r * 0.62), T = add(ray(k + 0.5, r), [0, -1, 0], r * 0.2), out: V3 = u[1] < 0 ? [-u[0], -u[1], -u[2]] : u
      L.tri(k % 2 ? c : c2, e, A, B, out); L.tri(k % 2 ? c : c2, A, T, B, out)
    }
  }
  for (let i = 0; i < 13; i++) { const old = i < 5, k = (i - 5) / 7; fan(i * 2.4 + 0.4, old ? rng.range(-0.75, -0.3) : lerp(-0.1, 0.95, k), old ? 1.0 : 1.25, old ? 1.0 : rng.range(1.05, 1.25), old && i < 3 ? 'romSam' : i % 3 ? 'la' : 'coSam', old && i < 3 ? 'rom' : i % 3 ? 'coSam' : 'co') }
  L.lay(g, sway)
  return g
}
const cay = (v: Variant) => [roundTree, tierTree, fanPalm][v]()

/** Ironwood: a dark red pillar with roots like buttresses, and high up a crown so thick that no light comes through. */
function lim(v: Variant): Geo {
  const g = new Geo(), L = new Leaves(), rng = new Rng(500 + v * 13), H = [7.9, 8.7, 7.3][v], top = [12, 12.9, 11.3][v], sway = breeze(0.16, 12.5, 0.045)
  const C: Green = { core: 'laSam', low: 'laSam', mid: 'laSam', top: 'coSam', odd: 'la', oddly: 0.3 }
  trunk(g, [[0, 0, 0], [0, 0.9, 0], [0.05, H * 0.55, 0.03], [0, H, 0]], 0.5, 0.31, 'lim', sway)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + v, s: V3 = [Math.cos(a) * 0.17, 0, -Math.sin(a) * 0.17], T = polar(0.36, a, 1.9), F = polar(rng.range(1.0, 1.25), a + 0.08, 0)
    g.tris([...T, ...F, ...add(polar(0.4, a), s, 1.5), ...T, ...add(polar(0.4, a), s, -1.5), ...F], 'lim')
  }
  const n = [4, 3, 5][v], R = [1.75, 1.5, 1.95][v]
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + v * 1.3 + rng.range(-0.15, 0.15), y = lerp(H + 0.7, top - 2.3, (i % 2) * 0.8 + rng.range(0, 0.2)), p = polar(R, a, y)
    rod(g, [0, H - 0.7, 0], add(p, [0, -0.3, 0]), 0.22, 0.1, 4, 'lim', { cap: false, anim: sway }); clump(g, L, rng, p, [1.65, 1.6, 1.5][v], 1.2, [46, 50, 35][v], C, sway, { len: 0.92, w: 0.52 })
  }
  rod(g, [0, H - 0.2, 0], [0, top - 1.5, 0], 0.3, 0.14, 4, 'lim', { cap: false, anim: sway })
  clump(g, L, rng, [0, top - 1.5, 0], [1.9, 1.7, 1.85][v], 1.5, 60, C, sway, { len: 0.95, w: 0.54, low: -0.4 })
  if (v === 1) clump(g, L, rng, [0.2, H + 1.5, 0], 1.9, 1.1, 30, C, sway, { low: -0.6 })
  L.lay(g, sway)
  return g
}

// ------------------------------------------------------------------ ore

/** A vein is a warped sheet through the stone, so it comes out on every side at once. The value is the distance from its middle. */
function vein(rng: Rng, tilt: number, off: number, wave: number, levels: number[]): Vein {
  const n = unit([Math.sin(tilt), Math.cos(tilt) * 0.8, 0.25]), u = anyWay(rng), ph = rng.range(0, TAU)
  return { q: v => dot(v, n) - off + wave * Math.sin(dot(v, u) * 4.4 + ph), levels }
}
/** Crystals grown out of the seam at the foot of the stone, so that something glitters whichever way it stands. */
function crystals(g: Geo, rng: Rng, p: V3, n: number, size: number, c: PalName, c2: PalName) {
  for (let i = 0; i < n; i++) { const a = i * 2.4, k = i ? 0.7 : 1; rod(g, add(p, polar(i ? size * 0.24 : 0, a)), add(p, polar(size * (i ? 0.6 : 0.1), a, size * k)), size * 0.17 * k, size * 0.15 * k, 4, i % 2 ? c2 : c, { cap: false, flat: true }); spike(g, add(p, polar(size * (i ? 0.6 : 0.1), a, size * k * 0.99)), [Math.sin(a) * 0.4 * (i ? 1 : 0.2), 1, Math.cos(a) * 0.4 * (i ? 1 : 0.2)], size * 0.15 * k, size * 0.28 * k, 4, i % 2 ? c2 : c, { flat: true }) }
}
/** Copper: grey stone, seams green with verdigris and gold at heart. */
function dongOre(v: Variant): Geo {
  const g = new Geo(), rng = new Rng(600 + v * 9)
  const paint = (c: V3, up: number, a: number, b: number): PalName => (a === 2 ? 'vang' : a === 1 || a === 3 ? 'dongRi' : b === 1 ? 'dong' : up > 0.8 ? 'da' : 'daSam')
  const one = (p: V3, s: V3, n: number, tilt: number) => rock(g, rng, p, s, n, paint, [vein(rng, tilt, 0.02, 0.15, [-0.3, -0.1, 0.07, 0.2]), vein(rng, tilt + 0.3, -0.62, 0.12, [-0.1, 0.07])])
  one([-0.2, 0, -0.1], [1.32, 1.3, 1.18], 12, [0.95, 2.1, 1.4][v]); one(polar(1.12, [1.1, 0.5, 2.0][v]), [0.66, 0.85, 0.66], 9, 0.5 + v)
  crystals(g, rng, polar(1.3, [2.4, 1.9, 3.3][v]), 4, 0.62, 'dongRi', 'vang'); crystals(g, rng, polar(1.25, [5.0, 4.4, 5.6][v]), 3, 0.5, 'dongRi', 'dong')
  return g
}
/** Iron: a low dark mass bleeding rust, with bright metal where it has been broken. */
function satOre(v: Variant): Geo {
  const g = new Geo(), rng = new Rng(640 + v * 9)
  const paint = (c: V3, up: number, a: number, b: number): PalName => (a === 2 ? 'thep' : a === 1 ? 'daOng' : a === 3 || b === 1 ? 'ngoiSam' : a === 0 ? 'datDam' : 'daSam')
  const one = (p: V3, s: V3, n: number, tilt: number) => rock(g, rng, p, s, n, paint, [vein(rng, tilt, 0.06, 0.2, [-0.34, -0.05, 0.06, 0.2]), vein(rng, tilt + 0.5, -0.66, 0.14, [-0.1, 0.09])], 0.3)
  one([-0.15, 0, -0.1], [1.5, 1.25, 1.25], 13, [1.1, 2.0, 0.7][v]); one(polar(1.2, [0.8, 2.2, 1.4][v]), [0.74, 0.8, 0.66], 9, 1.4 + v)
  // broken lumps, a bright face on some
  for (let i = 0; i < 5; i++) { const p = polar(rng.range(1.15, 1.5), 2.4 + i * 1.0 + v, 0.14), k = rng.range(0.24, 0.36); g.box(k * 1.2, k, k, i % 2 ? 'daOng' : 'thep', { p, r: [0.5 + i, i, 0.7] }) }
  return g
}

const WILD: Record<NodeKind, (v: Variant) => Geo | BufferGeometry> = { canh, cuoi, tranh, luaMa, tre, cay, lim, da: v => nodeModel('da', v), dong: dongOre, sat: satOre }
/** What stands there to be gathered. Any whole number does for a variant; there are three of each. */
export function wildModel(kind: NodeKind, variant: 0 | 1 | 2): BufferGeometry {
  const m = WILD[kind]((((variant % 3) + 3) % 3) as Variant)
  return m instanceof Geo ? m.build() : m
}

// ------------------------------------------------------------------ what is left

/** The foot of a felled tree: roots, bark, a bright cut with its rings, chips lying round. */
function felled(r: number, h: number, bark: PalName, wood: PalName, heart: PalName): Geo {
  const g = new Geo(), rng = new Rng(700), n = 9
  loft(g, [1.5, 1.08, 1].map((k, i) => Array.from({ length: n }, (_, j) => polar(r * k * (i ? 1 : j % 2 ? 0.86 : 1.25), (j / n) * TAU, [0, h * 0.4, h * (0.9 + 0.12 * Math.sin((j / n) * TAU))][i]))), bark, { open: true })
  const top = (k: number, y: number) => Array.from({ length: n }, (_, j) => polar(r * k, (j / n) * TAU, h * (0.9 + 0.12 * k * Math.sin((j / n) * TAU)) + y))
  for (const [k, y, c] of [[1, 0, wood], [0.68, 0.012, heart], [0.36, 0.024, wood]] as [number, number, PalName][]) { const R = top(k, y), t: number[] = []; for (let j = 0; j < n; j++) t.push(0, h * 0.9 + y, 0, ...R[j], ...R[(j + 1) % n]); g.tris(t, c) }
  // the last strip, torn and not cut
  spike(g, polar(r * 0.7, Math.PI * 0.5, h), [0.2, 1, 0], r * 0.22, h * 0.7, 3, wood)
  for (let i = 0; i < 8; i++) { const a = i * 2.4 + 0.4, p = polar(r * rng.range(1.6, 2.6), a, 0.05), d = polar(0.2, a * 3); g.tris([...p, ...add(p, d), ...add(p, polar(0.12, a * 3 + 1.4, 0.05))], i % 3 ? wood : bark) }
  return g
}
/** A pit where the ore was, its lip of spoil red with rust. */
function rustPit(): Geo {
  const g = new Geo(), rng = new Rng(720)
  g.lathe([[1.25, 0], [1.0, 0.22], [0.76, 0.25], [0.5, 0.05]], 10, 'datDam', { flat: true }); annulusAt(g, 0.56, 0.06, 'phuSa', {}, 10)
  for (let i = 0; i < 6; i++) g.ball(rng.range(0.11, 0.2), 0, (['daOng', 'datDam', 'sat'] as PalName[])[i % 3], { p: polar(rng.range(0.8, 1.15), i * 1.1, 0.22) })
  return g
}
/** What shows until it has grown again; loose things leave nothing. */
export function wildStump(kind: NodeKind): BufferGeometry | null {
  switch (kind) {
    case 'tre': case 'da': case 'dong': return nodeStump(kind)
    case 'cay': return felled(0.4, 0.62, 'moc', 'rom', 'caoLong').build()
    case 'lim': return felled(0.6, 0.78, 'lim', 'caoSam', 'phuSa').build()
    case 'sat': return rustPit().build()
    default: return null
  }
}

// ------------------------------------------------------------------ the rest of the land

export type Prop = 'thuyenGiac' | 'ai' | 'trai' | 'xeXac' | 'bia' | 'coc' | 'nam' | 'hoa' | 'lau' | 'sen' | 'buiCay' | 'cayDo' | 'daRong' | 'diaPhuong' | 'cocMoc' | 'thungTen' | 'leuGiac' | 'moDat' | 'hangThu' | 'coBien' | 'bepTrai' | 'tramNgua' | 'thuyenMinh' | 'bienDao'
interface Made { g: Geo; height: number; lamps?: V3[] }

/** A fire over a heap of logs or in a bowl; `r` its width. It is drawn by fx/blaze.ts, here are only its coals. */
function flames(g: Geo, p: V3, r: number, n = 4) {
  g.fire(p, r * 2.1)
  for (let i = 0; i < n; i++) g.ball(r * (0.16 + (i % 2) * 0.05), 0, i % 2 ? 'lua' : 'muc', { p: add(p, polar(i ? r * 0.42 : 0, i * 2.1 + 0.4)), r: [i, i, 0], line: 0 })
}
/** A narrow war banner hung from a crossbar: cloth, border, tails. Faces +z from the pole at `p`, `h` high. */
function banner(g: Geo, p: V3, h: number, w: number, drop: number, c: PalName, edge: PalName, tip: PalName, o: { ph?: number; mark?: PalName; ragged?: boolean; yaw?: number; pole?: PalName } = {}) {
  g.at(p, () => {
    const y0 = h - 0.32, ph = o.ph ?? 0, S = 5, anim: Sway = (x, y) => { const t = Math.max(0, (y0 - y) / drop); return [0.05 * t, 0, 0.26 * t * (0.4 + 0.6 * t), ph - t * 3 + x * 0.6] }
    rod(g, [0, 0, 0], [0, h, 0], 0.075, 0.055, 5, o.pole ?? 'goSam', { cap: false }); spike(g, [0, h - 0.02, 0], [0, 1, 0], 0.1, 0.42, 4, tip); rod(g, [-w * 0.56, y0 + 0.03, 0.08], [w * 0.56, y0 + 0.03, 0.08], 0.045, 0.045, 4, o.pole ?? 'goSam')
    const row = (k: number, i: number, z: number): V3[] => [-1, 1].map(s => [(s * w * k) / 2, y0 - (i / S) * drop, 0.09 + z + 0.03 * Math.sin(i * 1.5)])
    sheet(g, Array.from({ length: S + 1 }, (_, i) => row(1, S - i, 0)), edge, { anim }); sheet(g, Array.from({ length: S }, (_, i) => row(0.72, S - 0.5 - i, 0.02)), c, { anim }); sheet(g, Array.from({ length: S }, (_, i) => row(0.72, S - 0.5 - i, -0.02)), c, { anim })
    const t: number[] = [], y1 = y0 - drop, cut = o.ragged ? [0.75, 0.2, 0.5] : [0.5, 0.5, 0.5]
    cut.forEach((k, i) => { const x0 = -w / 2 + (i * w) / 3; t.push(x0, y1, 0.09, x0 + w / 6, y1 - k * w * 0.7, 0.09, x0 + w / 3, y1, 0.09) }); g.tris(t, edge, { anim })
    if (o.mark) for (const z of [0.165, 0.015]) flat(g, Array.from({ length: 8 }, (_, i): [number, number] => [Math.sin((i / 8) * TAU) * w * 0.25, y0 - drop * 0.36 + Math.cos((i / 8) * TAU) * w * 0.25]), o.mark, { p: [0, 0, z], anim: (x, y) => anim(x, y, 0) })
  }, [0, o.yaw ?? 0, 0])
}
/** Round war shield looking along +x; the boss and the rim are iron. */
function shield(g: Geo, p: V3, r: number, c: PalName, yaw: number) {
  g.at(p, () => {
    const n = 8, t: number[] = [], e: number[] = [], at = (i: number, k: number, x: number): V3 => [x, Math.cos((i / n) * TAU) * r * k, Math.sin((i / n) * TAU) * r * k]
    for (let i = 0; i < n; i++) { t.push(0.12, 0, 0, ...at(i + 1, 0.84, 0.06), ...at(i, 0.84, 0.06)); e.push(...at(i, 0.84, 0.06), ...at(i + 1, 0.84, 0.06), ...at(i + 1, 1, 0.02), ...at(i, 0.84, 0.06), ...at(i + 1, 1, 0.02), ...at(i, 1, 0.02)) }
    g.tris(t, c).tris(e, 'sat'); spike(g, [0.1, 0, 0], [1, 0, 0], r * 0.3, 0.16, 4, 'thep')
  }, [0, yaw, 0])
}

/** Yuan war boat: a broad river hull with a high stern, a battened blue sail, shields along both rails. y = 0 is the water line, the bow looks to +z. */
function thuyenGiac(): Made {
  const g = new Geo(), L = 5.5, N = 10
  const half = (u: number) => 1.72 * (1 - (u > 0 ? 0.62 * u ** 2.6 : 0.3 * u ** 4)), rim = (u: number) => 1.12 + (u > 0 ? 0.85 * u ** 2.6 : 1.0 * Math.abs(u) ** 3), keel = (u: number) => -0.85 + 1.15 * Math.abs(u) ** 3.2, deck = (u: number) => rim(u) - 0.42
  const rows = (f: (u: number) => V3[]) => Array.from({ length: N + 1 }, (_, i) => f((i / N) * 2 - 1)), long = (u: number) => u * L
  // planks below, a painted strake above, the rail
  const side = (s: number, k0: number, k1: number, c: PalName) => sheet(g, rows(u => { const at = (k: number): V3 => [s * half(u) * lerp(0.42, 1, Math.sqrt(k)), lerp(keel(u), rim(u), k), long(u) * lerp(0.9, 1, k)]; const q = [at(k0), at((k0 + k1) / 2), at(k1)]; return s > 0 ? q : q.reverse() }), c, { flat: false })
  for (const s of [1, -1]) { side(s, 0, 0.66, 'goSam'); side(s, 0.66, 0.9, 'lam'); side(s, 0.9, 1, 'sat') }
  sheet(g, rows(u => [[-half(u) * 0.42, keel(u), long(u) * 0.9], [half(u) * 0.42, keel(u), long(u) * 0.9]]), 'goSam')
  sheet(g, rows(u => [[half(u) * 0.95, deck(u), long(u) * 0.98], [-half(u) * 0.95, deck(u), long(u) * 0.98]]), 'go')
  // flat bow and stern of a junk
  for (const e of [1, -1]) {
    const w = half(e), k = keel(e), y = rim(e)
    g.at([0, 0, e * L * 0.995], () => { g.plate([[-w * 0.44, k], [w * 0.44, k], [w, y], [-w, y]], 0.12, 'goSam'); g.plate([[-w * 0.86, y - 0.62], [w * 0.86, y - 0.62], [w * 0.98, y - 0.12], [-w * 0.98, y - 0.12]], 0.16, 'lamSam'); g.box(w * 2.2, 0.16, 0.26, 'sat', { p: [0, y, 0] }) })
    for (const s of [-0.5, 0, 0.5]) bead(g, [s * w, y - 0.36, e * (L + 0.08)], 0.1, 'thep')
  }
  beam(g, [[0, -0.3, L * 0.86], [0, 0.35, L + 0.15], [0, 1.15, L + 0.62]], 0.26, 0.24, 'sat')
  both(g, () => { for (let i = 0; i < 6; i++) { const u = lerp(-0.5, 0.72, i / 5), slope = (half(u + 0.05) - half(u - 0.05)) / (0.1 * L); shield(g, [half(u) + 0.03, rim(u) + 0.02, long(u)], 0.44, i % 2 ? 'lamSam' : 'cham', Math.atan(-slope) ) } })
  // the great sail: panels between battens, bellied by the wind from astern
  const sail = (z: number, foot: number, high: number, w0: number, w1: number, n: number, yaw: number) => g.at([0, 0, z], () => {
    const at = (s: number, v: number): V3 => [(s - 0.42) * lerp(w0, w1, v ** 1.5) + 0.35 * v, foot + (high - foot) * (v + 0.05 * s * (1 - v) + 0.1 * (s - 0.4) * v), 0.2 + 0.42 * Math.sin(Math.PI * s) * (1 - 0.25 * v)]
    const anim: Sway = (x, y) => [0, 0, 0.012 * Math.max(0, 1 - Math.abs(x) / w0), y * 0.7]   // stiff matting: so little that the sun does not shine through it
    for (let i = 0; i < n; i++) sheet(g, [0, 1].map(k => Array.from({ length: 5 }, (_, j) => { const p = at(j / 4, (i + k) / n); return add(p, [0, 0, k ? 0 : 0.05]) })), (['lamSam', 'cham', 'lam', 'lamSam', 'lam', 'cham'] as PalName[])[(i + n) % 6], { anim, flat: false })
    for (let i = 0; i <= n; i++) rod(g, add(at(0, i / n), [-0.1, 0, 0.0]), add(at(1, i / n), [0.12, 0, 0.0]), 0.05, 0.05, 3, 'goSam', { cap: false }), i && i < n && rod(g, add(at(0.05, i / n), [0, 0, 0.05]), add(at(0.5, i / n), [0, 0, 0.07]), 0.045, 0.045, 3, 'rom', { cap: false })
    rod(g, [0, 0.6, 0], [0, high + 0.75, 0], 0.16, 0.09, 6, 'goSam', { cap: false }); rod(g, [0, high + 0.1, 0], [0, high + 0.26, 0], 0.19, 0.19, 6, 'sat')
  }, [0, yaw, 0])
  sail(-0.35, 2.35, 6.9, 4.7, 3.2, 5, 0.22); sail(3.15, 2.15, 4.7, 2.5, 1.7, 3, -0.16)
  // pennants at the mast heads
  for (const [z, y, l] of [[-0.35, 7.55, 1.9], [3.15, 5.35, 1.2]]) blade(g, [0, 0.33, 0.66, 1].map((t): V3 => [l * t, y - 0.16 * t, z + 0.12 * Math.sin(t * 5)]), t => 0.42 * (1 - t) + 0.02, 'lam', { up: [0, 0, 1], cup: 0, anim: x => { const k = Math.max(0, x / l); return [0, 0.08 * k, 0.24 * k, -k * 4] } })
  // the captain's place: a cabin under dark cloth on the raised stern
  g.at([0, deck(-0.72), -3.95], () => {
    g.box(2.3, 0.95, 1.7, 'go', { p: [0, 0.42, 0] }); g.box(0.7, 0.72, 0.06, 'toc', { p: [0, 0.4, 0.87] }); for (const s of [1, -1]) g.box(0.34, 0.3, 0.05, 'den', { p: [s * 0.76, 0.5, 0.87] })
    sheet(g, [1.12, 0.6, 0, -0.6, -1.12].map((z, i) => [-1.4, 1.4].map((x): V3 => [x, 0.95 + [0, 0.32, 0.46, 0.32, 0][i], z])), 'lamSam', { flat: false }); for (const z of [1.12, -1.12]) rod(g, [-1.45, 0.94, z], [1.45, 0.94, z], 0.05, 0.05, 4, 'sat')
  })
  // spears in a rack amidships, chests on the fore deck, oars over the side
  rod(g, [-0.95, 1.5, 1.35], [0.95, 1.5, 1.35], 0.05, 0.05, 4, 'goSam'); for (const x of [-0.9, 0.9]) rod(g, [x, 0.6, 1.35], [x, 1.5, 1.35], 0.06, 0.06, 4, 'goSam', { cap: false })
  for (let i = 0; i < 6; i++) { const x = lerp(-0.75, 0.75, i / 5); rod(g, [x, 0.7, 1.75], [x, 2.35, 1.2], 0.035, 0.035, 3, 'go', { cap: false }); spike(g, [x, 2.33, 1.2], [0, 1, -0.33], 0.07, 0.34, 4, 'thep') }
  g.box(0.8, 0.44, 0.5, 'goSam', { p: [-0.5, 0.95, 2.35], r: [0, 0.2, 0] }); g.box(0.56, 0.36, 0.5, 'dai', { p: [0.45, 0.9, 2.45], r: [0, -0.3, 0] })
  both(g, () => { for (const u of [-0.32, -0.08, 0.16]) { const z = long(u); rod(g, [half(u) * 0.8, rim(u) - 0.12, z], [half(u) + 1.35, -0.1, z - 0.5], 0.045, 0.045, 3, 'go', { cap: false }); leaf(g, [half(u) + 1.15, 0.04, z - 0.42], [1.2, -1.1, -0.42], 0.85, 0.3, 'go', { droop: 0, fold: 0 }) } })
  rod(g, [0, rim(-1), -L + 0.1], [0, rim(-1) + 1.25, -L - 0.25], 0.06, 0.05, 4, 'goSam', { cap: false }); g.lathe([[0.1, -0.36], [0.2, -0.18], [0.1, 0.02]], 6, 'den', { p: [0, rim(-1) + 1.1, -L - 0.42] }); g.cone(0.22, 0.16, 6, 'sat', { p: [0, rim(-1) + 1.12, -L - 0.42] })
  return { g, height: 7.7, lamps: [[0, rim(-1) + 0.95, -L - 0.42]] }
}

/** The northern pass: what the border fence was, and the invader's colours over it. Open in the middle, eight wide. */
function ai(): Made {
  const g = new Geo(), rng = new Rng(803)
  const log = (x: number, z: number, h: number, r: number, lean: V3, snapped: boolean, c: PalName) => {
    const at = (k: number): V3 => add([x, 0, z], [lean[0], 1, lean[2]], h * k), n = snapped ? 1 : 0.86
    rod(g, at(0), at(n), r, r * 0.92, 6, c, { cap: false })
    if (snapped) for (const [a, k] of [[0.4, 1.4], [2.5, 0.8], [4.4, 1.1]]) spike(g, add(at(0.97), polar(r * 0.4, a)), [lean[0] + Math.sin(a) * 0.25, 1, lean[2] + Math.cos(a) * 0.25], r * 0.6, r * 2.4 * k, 3, 'rom')
    else rod(g, at(n), at(1), r * 0.92, 0.005, 6, 'romSam', { cap: false })
  }
  both(g, (_, s) => {
    // a bank of earth, trodden down toward the gap
    const bank = [1.15, 0.6, -0.4, -1.2].map((z, k) => Array.from({ length: 7 }, (_q, i): V3 => { const t = i / 6; return [lerp(3.6, 9, t), [0, 0.42, 0.5, 0][k] * Math.min(1, t * 3) * (0.8 + 0.3 * Math.sin(i * 2.1 + k)), z + 0.12 * Math.sin(i * 1.7)] }))
    sheet(g, bank, 'datNen', { flat: false })
    for (let i = 0; i < 10; i++) {
      const x = 4.1 + i * 0.5, lost = s > 0 ? i === 4 || i === 5 : i === 7
      if (lost) continue
      const snapped = rng.chance(0.42), h = snapped ? rng.range(0.9, 2.1) : rng.range(3.0, 3.6)
      log(x, rng.range(-0.12, 0.12), h, rng.range(0.21, 0.26), [rng.range(-0.1, 0.1), 0, rng.range(-0.16, 0.12)], snapped, i % 3 ? 'moc' : 'goSam')
    }
    for (const y of [1.0, 2.1]) rod(g, [3.9, y, 0.27], [s > 0 ? 5.9 : 8.7, y + rng.range(-0.25, 0.1), 0.3], 0.1, 0.09, 5, 'go')
    // gateposts still stand, an iron shoe on each
    log(3.45, 0, 4.7, 0.34, [0.02, 0, 0], false, 'goSam'); for (const y of [1.2, 3.3]) rod(g, [3.45, y, 0], [3.45, y + 0.16, 0], 0.4, 0.4, 6, 'sat')
    banner(g, [4.6, 0, 1.75], 6.4, 1.25, 3.5, 'lam', 'lamSam', 'thep', { ph: s, mark: 'trang', ragged: true, yaw: -0.12 })
  })
  // the lintel came down at one end, clear of the way; fallen logs, a chariot wheel, spears planted by those who hold it now
  rod(g, [-3.5, 4.25, 0.25], [-3.0, 0.2, 4.3], 0.22, 0.19, 6, 'goSam')
  rod(g, [6.4, 0.22, 1.7], [8.6, 0.3, 2.3], 0.24, 0.2, 6, 'moc'); rod(g, [-7.8, 0.24, 1.6], [-5.6, 0.28, 2.2], 0.22, 0.2, 6, 'moc')
  g.torus(0.72, 0.09, 10, 4, 'goSam', { p: [5.75, 0.62, 1.1], r: [-0.42, 0.3, 0] }); for (let i = 0; i < 3; i++) g.at([5.75, 0.62, 1.1], () => rod(g, polar(0.7, 0), polar(-0.7, 0), 0.04, 0.04, 3, 'go', { cap: false }), [-0.42 + Math.PI / 2, 0.3, 0])
  // crossed stakes in front
  for (const [x, z, a] of [[-6.6, 3.2, 0.2], [7.0, 3.6, -0.25]]) g.at([x, 0, z], () => { rod(g, [-1.4, 0.62, 0], [1.4, 0.62, 0], 0.11, 0.1, 5, 'go'); for (let i = 0; i < 4; i++) for (const k of [1, -1]) { const q = -1.05 + i * 0.7; rod(g, [q, 0, 0.55 * k], [q + 0.06, 1.05, -0.4 * k], 0.07, 0.06, 4, 'moc', { cap: false }); spike(g, [q + 0.06, 1.03, -0.39 * k], [0, 1, -0.9 * k], 0.08, 0.32, 4, 'thep') } }, [0, a, 0])
  // iron fire basket
  g.at([-4.9, 0, 3.0], () => { for (let i = 0; i < 3; i++) rod(g, polar(0.42, i * 2.1), polar(0.2, i * 2.1, 1.35), 0.05, 0.05, 4, 'sat', { cap: false }); g.lathe([[0.18, 1.2], [0.46, 1.5], [0.52, 1.66]], 7, 'sat', { flat: true }); annulusAt(g, 0.44, 1.52, 'lua', {}, 7); flames(g, [0, 1.52, 0], 0.4) })
  return { g, height: 6.8, lamps: [[-4.9, 2.1, 3.0]] }
}

/** Where a general waits: a lean-to of palm leaf, his mat, his fire, his colours. The mat in the middle is left free for him. */
function trai(): Made {
  const g = new Geo(), w = 1.65
  // roof falls to the back, so its left is on his right
  const S: Slope = (s, v) => [lerp(w + 0.15, -w - 0.15, s), lerp(1.3, 2.3, v) + 0.05 * Math.sin(s * 9), lerp(-2.45, -0.3, v)]
  clad(g, S, { rows: 5, n: 9, top: 'rom', under: 'romSam', alt: 'caoLong', jag: 0.8, lift: 0.12, bite: 0.7, cols: 5, rng: new Rng(11) })
  for (const x of [-w, 0, w]) rod(g, [x, 1.1, -2.42], [x, 2.12, -0.24], 0.055, 0.05, 4, 'tre', { cap: false })
  for (const x of [-w, w]) { rod(g, [x, 0, -0.35], [x * 0.98, 2.2, -0.35], 0.09, 0.075, 5, 'go', { cap: false }); rod(g, [x, 0, -2.3], [x, 1.42, -2.3], 0.08, 0.07, 5, 'go', { cap: false }) }
  rod(g, [-w - 0.25, 2.14, -0.33], [w + 0.25, 2.16, -0.33], 0.075, 0.07, 5, 'tre'); rod(g, [-w - 0.2, 1.24, -2.34], [w + 0.2, 1.26, -2.34], 0.06, 0.06, 4, 'tre')
  // a woven screen keeps the wind off his back
  g.box(2.9, 0.95, 0.06, 'romSam', { p: [0, 0.6, -2.28] }); for (const y of [0.2, 1.0]) rod(g, [-1.5, y, -2.22], [1.5, y, -2.22], 0.045, 0.045, 4, 'tre', { cap: false })
  // sedge mat with red ends, a bolster, a jar, a bundle
  g.box(2.0, 0.05, 1.9, 'rom', { p: [0, 0.05, -0.75] }); for (const s of [1, -1]) g.box(0.16, 0.06, 1.9, 'son', { p: [s * 0.86, 0.055, -0.75] })
  g.at([-0.55, 0.2, -1.45], () => rod(g, [-0.36, 0, 0], [0.36, 0, 0], 0.15, 0.15, 6, 'cham')); g.lathe([[0.16, 0], [0.29, 0.22], [0.26, 0.42], [0.13, 0.54], [0.17, 0.62]], 7, 'phuSa', { p: [1.3, 0, -1.1] }); bead(g, [0.75, 0.24, -1.6], 0.26, 'vai', { s: [1.2, 0.9, 1] }); g.box(0.1, 0.1, 0.5, 'son', { p: [0.75, 0.44, -1.6] })
  // fire ringed with stones, a pot over it
  g.at([1.35, 0, 1.15], () => {
    annulusAt(g, 0.52, 0.03, 'muc', {}, 8); for (let i = 0; i < 7; i++) pebble(g, polar(0.55, i * 0.9, 0.09), 0.16, [1, 0.8, 0.9], i % 2 ? 'da' : 'daSam', i)
    for (let i = 0; i < 4; i++) rod(g, polar(0.42, i * 1.57 + 0.3, 0.06), polar(0.04, i * 1.57, 0.26), 0.065, 0.055, 4, 'goSam', { cap: false }); flames(g, [0, 0.14, 0], 0.32)
    for (let i = 0; i < 3; i++) rod(g, polar(0.72, i * 2.1), polar(0.04, i * 2.1, 1.5), 0.04, 0.035, 3, 'go', { cap: false }); rod(g, [0, 1.45, 0], [0, 1.08, 0], 0.015, 0.015, 3, 'toc', { cap: false }); g.lathe([[0.001, 0.72], [0.22, 0.8], [0.26, 0.98], [0.2, 1.08]], 7, 'dongRi')
  })
  banner(g, [-1.95, 0, 0.35], 4.1, 0.85, 2.1, 'sonSam', 'luaChin', 'dong', { ph: 0.7, mark: 'luaChin', yaw: 0.12, pole: 'go' })
  return { g, height: 4.5, lamps: [[1.35, 0.6, 1.15]] }
}

/** Handcart that brings the fallen to the pyre: laid with a mat, a white cloth folded ready. The handles look to -z. */
function xeXac(): Made {
  const g = new Geo(), wheel = (s: number) => g.at([s * 0.82, 0.62, 0.15], () => {
    g.torus(0.55, 0.07, 12, 4, 'goSam', { r: [0, Math.PI / 2, 0] }); rod(g, [-0.13, 0, 0], [0.13, 0, 0], 0.13, 0.13, 6, 'go'); bead(g, [s * 0.16, 0, 0], 0.07, 'dong')
    for (let i = 0; i < 4; i++) { const a = i * 0.785 + 0.2, d: V3 = [0, Math.cos(a) * 0.54, Math.sin(a) * 0.54]; rod(g, d, [0, -d[1], -d[2]], 0.035, 0.035, 3, 'go', { cap: false }) }
  })
  wheel(1); wheel(-1); rod(g, [-0.8, 0.62, 0.15], [0.8, 0.62, 0.15], 0.06, 0.06, 5, 'goSam')
  for (const s of [1, -1]) { beam(g, [[s * 0.52, 0.72, 1.25], [s * 0.52, 0.74, -0.9], [s * 0.42, 0.86, -1.9]], 0.1, 0.11, 'go'); rod(g, [s * 0.42, 0.93, -1.85], [s * 0.42, 0.95, -2.15], 0.05, 0.045, 5, 'goSam'); for (const z of [1.15, 0.2, -0.75]) rod(g, [s * 0.56, 0.8, z], [s * 0.62, 1.22, z], 0.045, 0.04, 4, 'go', { cap: false }); rod(g, [s * 0.61, 1.16, 1.25], [s * 0.61, 1.16, -0.85], 0.045, 0.045, 4, 'tre') }
  for (let i = 0; i < 5; i++) g.box(1.08, 0.05, 0.4, i % 2 ? 'go' : 'goSam', { p: [0, 0.86, 1.02 - i * 0.43] })
  rod(g, [0.36, 0, -0.95], [0.4, 0.8, -0.85], 0.05, 0.05, 4, 'go', { cap: false })
  // mat over the boards, its end hanging down in front, cloth rolled on it
  sheet(g, [[-0.5, 0.92, -0.8], [-0.5, 0.95, 0.1], [-0.5, 0.92, 1.2], [-0.5, 0.52, 1.42]].map((p): V3[] => [p as V3, [0.5, p[1], p[2]]]).reverse(), 'rom'); for (const x of [-0.42, 0.36]) sheet(g, [[x, 0.94, -0.8], [x, 0.97, 0.1], [x, 0.94, 1.21], [x, 0.53, 1.44]].map((p): V3[] => [p as V3, [x + 0.08, p[1], p[2]]]).reverse(), 'son')
  rod(g, [-0.42, 1.08, -0.45], [0.42, 1.08, -0.45], 0.17, 0.17, 7, 'trang'); rod(g, [-0.36, 1.05, -0.08], [0.34, 1.05, -0.12], 0.13, 0.13, 6, 'vai'); for (const x of [-0.22, 0.22]) rod(g, [x - 0.03, 1.08, -0.45], [x + 0.03, 1.08, -0.45], 0.185, 0.185, 7, 'romSam', { cap: false })
  return { g, height: 1.3 }
}

/** Moss stirs by less than anybody sees: that tells the shader that it is growth and not the turf of the ground, which would look like a hole in the stone. */
const still: Sway = () => [0.0012, 0, 0, 0]
/** Moss run down from an edge in ragged tongues; `at` gives the point `d` below the edge at the share `t` along it. */
const mossRun = (g: Geo, at: (t: number, d: number) => V3, n: number, len: number, seed: number) => {
  const rng = new Rng(seed), t: number[] = []
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, l = len * rng.range(0.25, 1); t.push(...at(a, 0), ...at(lerp(a, b, rng.range(0.3, 0.7)), l), ...at(b, 0)) }
  g.tris(t, 'coSam', { anim: still })
}
/** An old stele on the back of the stone turtle, the writing worn, moss on its shoulders. */
function bia(): Made {
  const g = new Geo(), L = new Leaves(), y = 0.62
  turtle(g, 1.05, { plate: 'da', shell: 'daSam', rim: 'daSam', skin: 'da' })
  g.at([0, y, -0.08], () => {
    const face: [number, number][] = [[-0.62, 0], [0.62, 0], [0.62, 1.55], [0.52, 1.86], [0.28, 2.06], [0, 2.14], [-0.28, 2.06], [-0.52, 1.86], [-0.62, 1.55]]
    g.plate(face, 0.3, 'da'); g.box(1.42, 0.2, 0.46, 'daSam', { p: [0, 0.06, 0] })
    // brow with the sun of the drums, columns of writing below
    for (const s of [1, -1]) g.at([0, 0, 0], () => {
      const t: number[] = [], n = 10; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, d = 0.24; t.push(0, 1.72, 0.168, Math.sin(a + d) * 0.09, 1.72 + Math.cos(a + d) * 0.09, 0.162, Math.sin(a) * 0.24, 1.72 + Math.cos(a) * 0.24, 0.162, 0, 1.72, 0.168, Math.sin(a) * 0.24, 1.72 + Math.cos(a) * 0.24, 0.162, Math.sin(a - d) * 0.09, 1.72 + Math.cos(a - d) * 0.09, 0.162) }
      for (const x of [-0.36, -0.12, 0.12, 0.36]) for (let i = 0; i < 4; i++) { const y0 = 1.3 - i * 0.29, h = 0.2, w = 0.06; if ((i * 3 + Math.round(x * 25)) % 7 === 0) continue; t.push(x - w, y0, 0.158, x - w * 0.6, y0 - h, 0.158, x + w, y0 - 0.02, 0.158) }
      g.tris(t, 'daSam')
    }, [0, s > 0 ? 0 : Math.PI, 0])
    // moss sits on its shoulders and runs down both faces
    const rim = (t: number): [number, number] => { const q = 2 + t * 5, i = Math.min(6, Math.floor(q)), f = q - i; return [lerp(face[i][0], face[i + 1][0], f), lerp(face[i][1], face[i + 1][1], f)] }
    for (const z of [0.158, -0.158]) { mossRun(g, (t, d) => { const [x, h] = rim(t); return [x * (1 - d * 0.2), h - d, z] }, 11, 0.62, z > 0 ? 5 : 9); mossRun(g, (t, d) => [lerp(-0.62, 0.62, t), 0.14 + d, z], 7, 0.36, z > 0 ? 6 : 8) }
    const cap: number[] = []; for (let i = 3; i < 7; i++) { const a = face[i], b = face[i + 1]; cap.push(a[0], a[1] + 0.02, 0.18, a[0], a[1] + 0.02, -0.18, b[0], b[1] + 0.02, -0.18, a[0], a[1] + 0.02, 0.18, b[0], b[1] + 0.02, -0.18, b[0], b[1] + 0.02, 0.18) } g.tris(cap, 'coSam', { anim: still })
  }, [0, 0, 0.035])
  fern(L, [-0.95, 0.02, 0.7], 5, 0.6, 0.35, 'la', 'coSam'); fern(L, [0.9, 0.02, -0.85], 5, 0.55, 0.32, 'coSam', 'la', 1); L.lay(g, (_x, v) => [0.05 * v, 0, 0.03 * v, 0])
  return { g, height: 2.8 }
}

/** Stone lantern: lotus foot, slim post, a lit chamber under a hipped cap. */
function coc(): Made {
  const g = new Geo(), n = 6
  g.lathe([[0.56, 0], [0.5, 0.16], [0.3, 0.26], [0.17, 0.4]], n, 'daSam', { flat: true }); g.lathe([[0.17, 0.4], [0.14, 0.7], [0.17, 1.02]], n, 'da', { flat: true })
  g.lathe([[0.17, 1.0], [0.4, 1.14], [0.42, 1.22], [0.001, 1.24]], n, 'da', { flat: true })
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; rod(g, polar(0.29, a, 1.2), polar(0.29, a, 1.66), 0.055, 0.055, 4, 'da', { cap: false }) }
  g.lathe([[0.2, 1.22], [0.24, 1.42], [0.2, 1.64]], n, 'den', { r: [0, TAU / 12, 0] })
  g.lathe([[0.3, 1.6], [0.62, 1.7], [0.44, 1.86], [0.12, 2.06], [0.07, 2.12], [0.12, 2.2], [0.001, 2.36]], n, 'daSam', { flat: true })
  for (let i = 0; i < n; i++) { const p = polar(0.6, (i / n) * TAU, 1.7); spike(g, p, polar(0.5, (i / n) * TAU, 1), 0.07, 0.16, 3, 'da') }
  // moss on two sides of the cap and of the foot
  for (const a0 of [0.9, 3.6]) { mossRun(g, (t, d) => polar(0.3 + d, a0 + t * 1.6, 1.965 - d * 0.62), 5, 0.3, a0 * 10); mossRun(g, (t, d) => polar(0.32 + d * 0.7, a0 + 1 + t * 1.6, 0.262 - d * 0.42), 4, 0.24, a0 * 7) }
  return { g, height: 2.4, lamps: [[0, 1.45, 0]] }
}

/** Mushrooms of the wet forest, a big one and its children. */
function nam(): Made {
  const g = new Geo()
  const one = (x: number, z: number, h: number, r: number, c: PalName, lean: number) => g.at([x, 0, z], () => {
    rod(g, [0, 0, 0], [0, h, 0], r * 0.26, r * 0.2, 5, 'vai', { cap: false }); g.lathe([[r * 0.2, h - r * 0.06], [r, h - r * 0.12], [r * 0.82, h + r * 0.32], [r * 0.36, h + r * 0.56], [0.001, h + r * 0.6]], 6, c)
  }, [lean, x, -lean])
  one(0, 0, 0.5, 0.34, 'caoSam', 0.08); one(0.4, 0.2, 0.3, 0.23, 'caoSam', -0.14); one(-0.32, 0.26, 0.24, 0.19, 'ngoiSam', 0.18); one(0.1, -0.38, 0.2, 0.16, 'caoSam', -0.1)
  return { g, height: 0.75 }
}

/** Round bush, berries in it. */
function buiCay(): Made {
  const g = new Geo(), L = new Leaves(), rng = new Rng(840), sway = breeze(0.1, 1.5, 0.05), C: Green = { core: 'laSam', low: 'laSam', mid: 'la', top: 'coSam', odd: 'treNon', oddly: 0.22 }
  clump(g, L, rng, [0, 0.42, 0], 0.85, 0.82, 30, C, sway, { len: 0.62, w: 0.36, low: -0.35 }); clump(g, L, rng, [0.72, 0.3, 0.3], 0.55, 0.55, 18, C, sway, { len: 0.52, w: 0.32, low: -0.3 }); clump(g, L, rng, [-0.55, 0.28, 0.5], 0.5, 0.48, 16, C, sway, { len: 0.5, w: 0.3, low: -0.3 })
  L.lay(g, sway)
  for (let i = 0; i < 6; i++) { const a = i * 2.4, k = 0.35 + 0.1 * (i % 3); bead(g, polar(Math.cos(k) * 0.93, a, 0.42 + Math.sin(k) * 0.9), 0.07, 'hoa') }
  return { g, height: 1.35 }
}

/** A giant that came down years ago: hollow at one end, moss along its back, mushrooms and fern at home on it. */
function cayDo(): Made {
  const g = new Geo(), L = new Leaves(), n = 8
  const at = (t: number): V3 => [lerp(-1.95, 1.95, t), lerp(0.4, 0.28, t), 0.14 * Math.sin(t * 3)], r = (t: number) => lerp(0.47, 0.3, t)
  const ring = (t: number, k = 1) => Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * TAU, q = r(t) * k * (1 + 0.07 * Math.sin(i * 2.3 + t * 5)); return add(at(t), [0, Math.cos(a) * q, Math.sin(a) * q]) })
  loft(g, [0, 0.35, 0.7, 1].map(t => ring(t)), 'moc', { open: true }); loft(g, [ring(0), ring(0, 0.72), ring(0.07, 0.6)], 'romSam', { open: true }); loft(g, [ring(0.07, 0.62), ring(0.08, 0.02)], 'muc', { open: true })
  const e = ring(1), c = at(1), t: number[] = []; for (let i = 0; i < n; i++) t.push(...e[i], ...e[(i + 1) % n], ...add(c, [i % 2 ? 0.3 : 0.05, 0, 0])); g.tris(t, 'romSam')
  // roots torn out of the ground, a stub of a limb
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; spike(g, add(at(0), [0.12, Math.cos(a) * 0.4, Math.sin(a) * 0.4]), [-0.75, Math.cos(a), Math.sin(a) * 1.1], 0.13, 0.62, 4, 'mocSam') }
  rod(g, [0.5, 0.5, 0], [0.86, 1.02, -0.42], 0.13, 0.08, 5, 'moc', { cap: false }); spike(g, [0.85, 1, -0.41], [0.36, 0.5, -0.4], 0.085, 0.2, 4, 'romSam')
  const back = Array.from({ length: 6 }, (_, i) => { const s = 0.12 + i * 0.14, w = [0.3, 0.75, 0.55, 0.9, 0.6, 0.2][i]; return [-w, -w * 0.35, w * 0.35, w].map((b): V3 => add(at(s), [0, Math.cos(b) * (r(s) + 0.045), Math.sin(b) * (r(s) + 0.045)])) })
  sheet(g, back, 'coSam', { flat: false, anim: still })
  for (const [s, b, k] of [[0.3, 1.1, 0.2], [0.38, 1.25, 0.15], [0.62, 1.1, 0.17]]) { const p = add(at(s), [0, Math.cos(b) * r(s), Math.sin(b) * r(s)]); g.lathe([[0.02, -0.03], [k, 0], [k * 0.7, k * 0.35], [0.001, k * 0.45]], 6, 'caoSam', { p: add(p, [0, 0, 0.05]) }) }
  fern(L, [-0.9, 0.02, 0.62], 6, 0.66, 0.42, 'la', 'coSam'); fern(L, [0.1, 0.72, -0.05], 5, 0.5, 0.3, 'coSam', 'treNon', 0.6); L.lay(g, (_x, y) => [0.06 * y, 0, 0.04 * y, 0])
  return { g, height: 1.15 }
}

/** A wet rock with fern growing from its cracks. */
function daRong(): Made {
  const g = new Geo(), L = new Leaves(), rng = new Rng(861), paint = (c: V3, _up: number): PalName => (c[1] < -0.1 ? 'daSam' : 'da')
  rock(g, rng, [0, 0, 0], [1.05, 1, 0.9], 12, paint); rock(g, rng, [0.9, 0, 0.5], [0.5, 0.5, 0.46], 8, paint)
  // cushions of moss on its back, under the ferns
  for (const [x, y, z, r] of [[0.1, 1.42, 0, 0.5], [0.95, 0.68, 0.5, 0.26]]) g.lathe([[r, -0.12], [r * 0.8, 0.06], [0.001, 0.13]], 7, 'coSam', { p: [x, y, z], anim: still })
  fern(L, [-0.55, 0.12, 0.72], 8, 0.85, 0.55, 'la', 'coSam', 0.3); fern(L, [0.2, 1.45, -0.1], 6, 0.7, 0.4, 'co', 'coSam', 1); fern(L, [0.6, 0.05, -0.75], 6, 0.65, 0.42, 'coSam', 'la', 2)
  L.lay(g, (x, y, z) => [0.09 * y, 0, 0.06 * y, x + z])
  return { g, height: 1.9 }
}

/** Little shrine at the edge of a field, for the spirit who owns the ground: two tiles of roof, a red door, a bowl of incense. */
function diaPhuong(): Made {
  const g = new Geo()
  g.box(1.5, 0.3, 1.35, 'daOng', { p: [0, 0.15, 0.06] }); g.box(1.24, 0.24, 1.0, 'da', { p: [0, 0.42, -0.02] })
  g.at([0, 0.54, -0.1], () => {
    g.box(0.96, 0.72, 0.72, 'giay', { p: [0, 0.36, 0] }); g.box(0.62, 0.56, 0.05, 'sonSam', { p: [0, 0.32, 0.36] }); g.box(0.42, 0.4, 0.05, 'den', { p: [0, 0.29, 0.38] }); g.box(0.14, 0.26, 0.04, 'vang', { p: [0, 0.24, 0.415] })
    both(g, () => rod(g, [0.42, 0, 0.44], [0.42, 0.74, 0.44], 0.05, 0.05, 5, 'son', { cap: false }))
    // two slopes, corners lifted
    const S: Slope = (s, v) => { const u = s * 2 - 1; return [u * (0.78 - 0.06 * v), 0.7 + 0.46 * v + 0.14 * u * u * (1 - v), 0.7 * (1 - v)] }
    for (const q of [S, turned(S)]) clad(g, q, { rows: 3, n: 6, top: 'ngoi', under: 'ngoiSam', lift: 0.05, cols: 4 })
    both(g, () => g.tris([0.6, 0.72, 0.5, 0.6, 0.72, -0.5, 0.6, 1.14, 0], 'giay'))
    beam(g, [[-0.86, 1.32, 0], [-0.6, 1.17, 0], [0, 1.13, 0], [0.6, 1.17, 0], [0.86, 1.32, 0]], 0.12, 0.12, 'giay')
  })
  // offerings on the step: incense, a cup, bananas
  g.lathe([[0.09, 0.3], [0.14, 0.4], [0.12, 0.47]], 6, 'cham', { p: [0, 0, 0.6] }); for (let i = 0; i < 3; i++) { const p = polar(0.04, i * 2.1, 0.44), q = polar(0.09, i * 2.1, 0.8); rod(g, add(p, [0, 0, 0.6]), add(q, [0, 0, 0.6]), 0.012, 0.012, 3, 'son', { cap: false }); bead(g, add(q, [0, 0, 0.6]), 0.025, 'lua') }
  for (let i = 0; i < 3; i++) leaf(g, [0.38, 0.34, 0.58], polar(1, i * 0.5 + 0.9, 0.2), 0.24, 0.1, 'luaChin', { droop: 0.1, full: true }); g.lathe([[0.05, 0.3], [0.08, 0.4]], 6, 'giay', { p: [-0.36, 0, 0.58] })
  return { g, height: 1.95, lamps: [[0, 0.85, 0.5]] }
}

/** Boundary post: an ironwood stake with a carved bud for a head, painted bands, stones wedged about its foot. */
function cocMoc(): Made {
  const g = new Geo()
  g.at([0, 0, 0], () => {
    rod(g, [0, 0, 0], [0, 1.35, 0], 0.19, 0.165, 6, 'lim', { cap: false, flat: true }); g.lathe([[0.165, 1.34], [0.12, 1.42], [0.21, 1.58], [0.17, 1.76], [0.001, 1.98]], 6, 'lim', { flat: true })
    for (const [y, c, h] of [[1.2, 'son', 0.12], [1.05, 'vang', 0.05], [0.98, 'son', 0.05]] as [number, PalName, number][]) rod(g, [0, y, 0], [0, y + h, 0], 0.195, 0.19, 6, c, { cap: false })
    // the sun of the drums, cut in and filled with lime, on both sides
    for (const s of [1, -1]) g.at([0, 0.7, 0.172 * s], () => { const t: number[] = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; t.push(Math.sin(a - 0.3) * 0.05, Math.cos(a - 0.3) * 0.05, 0.01 * s, Math.sin(a + 0.3) * 0.05, Math.cos(a + 0.3) * 0.05, 0.01 * s, Math.sin(a) * 0.14, Math.cos(a) * 0.14, 0.01 * s) } g.tris(t, 'giay') })
    leaf(g, [0.16, 1.12, 0.1], [0.4, -1, 0.3], 0.55, 0.16, 'son', { droop: 0, anim: (_x, y) => [0.14 * (1.12 - y), 0, 0.1 * (1.12 - y), 0] })
  }, [0.03, 0, -0.05])
  for (let i = 0; i < 5; i++) pebble(g, polar(0.31, i * 1.26 + 0.3, 0.07), 0.16, [1.1, 0.8, 0.9], i % 2 ? 'da' : 'daSam', i)
  return { g, height: 2 }
}

/** Basket of arrows ready to hand, feathers up. */
function thungTen(): Made {
  const g = new Geo(), n = 8, R = [0.3, 0.38, 0.4]
  g.lathe([[R[0], 0], [R[1], 0.36], [R[2], 0.74]], n, 'rom'); g.lathe([[R[2] - 0.03, 0.72], [R[2] - 0.06, 0.55], [0.001, 0.5]], n, 'romSam')
  for (const y of [0.06, 0.4, 0.7]) { const r = lerp(R[0], R[2], (y / 0.74) ** 0.7) + 0.025; rod(g, [0, y, 0], [0, y + 0.08, 0], r, r, n, y > 0.6 ? 'son' : 'tre', { cap: false }) }
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, k = 0.06 + 0.2 * Math.sqrt(i / 11), p = polar(k, a, 0.5), d = unit([Math.sin(a) * k * 0.9, 1, Math.cos(a) * k * 0.9]), t = add(p, d, 0.82 + 0.07 * (i % 3)), c: PalName = i % 4 === 0 ? 'son' : i % 3 ? 'trang' : 'vai'
    rod(g, p, t, 0.02, 0.02, 3, 'tre', { cap: false })
    for (const q of [0, 1.57]) { const s: V3 = [Math.cos(a + q) * 0.075, 0.03, -Math.sin(a + q) * 0.075], lo = add(t, d, -0.3), hi = add(t, d, -0.03); g.tris([...lo, ...add(add(t, d, -0.22), s), ...add(hi, s), ...lo, ...add(hi, s, -1), ...add(add(t, d, -0.22), [-s[0], s[1], -s[2]])], c) }
  }
  return { g, height: 1.45 }
}

/** Felt tent of the steppe: a drum with a low cone on it, blue bands, a flap turned back over a dark door. */
function leuGiac(): Made {
  const g = new Geo(), n = 12, R = 2.1, ring = (r: number, y: number) => Array.from({ length: n }, (_, i): V3 => polar(r * (1 + (i % 2) * 0.015), (i / n) * TAU + TAU / n / 2, y))
  loft(g, [ring(R, 0), ring(R * 1.04, 0.7), ring(R, 1.4)], 'vai', { open: true }); loft(g, [ring(R * 1.1, 1.34), ring(R * 0.9, 1.66)], 'lam', { open: true }); loft(g, [ring(R * 0.9, 1.66), ring(R * 0.62, 2.1), ring(0.34, 2.62)], 'longTrang', { open: true })
  for (const [y, h, c] of [[1.2, 0.17, 'lam'], [0.3, 0.1, 'lamSam']] as [number, number, PalName][]) loft(g, [ring(R * 1.055, y), ring(R * 1.055, y + h)], c, { open: true })
  // ropes over the roof, and the ring of the smoke hole
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; rod(g, polar(0.36, a, 2.63), polar(R * 1.13, a, 1.36), 0.035, 0.035, 4, 'dai', { cap: false }); rod(g, polar(R * 1.13, a, 1.36), polar(R * 1.5, a, 0.03), 0.03, 0.03, 3, 'dai', { cap: false }); rod(g, polar(R * 1.5, a, 0), polar(R * 1.56, a, 0.26), 0.05, 0.04, 4, 'goSam') }
  g.lathe([[0.3, 2.55], [0.42, 2.62], [0.38, 2.74], [0.2, 2.76]], 8, 'goSam', { flat: true }); g.lathe([[0.3, 2.68], [0.001, 2.7]], 8, 'muc', { flat: true })
  g.box(1.0, 1.22, 0.12, 'muc', { p: [0, 0.61, R * 0.99] }); for (const s of [1, -1]) g.box(0.12, 1.3, 0.16, 'goSam', { p: [s * 0.54, 0.65, R * 1.0] }); g.box(1.24, 0.14, 0.18, 'goSam', { p: [0, 1.32, R * 1.0] })
  g.tris([-0.5, 1.25, R * 1.06, -0.5, 0.05, R * 1.06, -1.05, 0.05, R * 1.16, -0.5, 1.25, R * 1.06, -1.05, 0.05, R * 1.16, -0.95, 0.95, R * 1.12], 'lam')
  // a horse tail on a pole says whose it is
  rod(g, [1.6, 0, 1.75], [1.6, 3.9, 1.75], 0.06, 0.045, 5, 'goSam'); g.lathe([[0.001, 3.86], [0.16, 3.9], [0.12, 4.02], [0.001, 4.3]], 6, 'thep', { p: [1.6, 0, 1.75], flat: true })
  const wave: Sway = (_x, y) => { const k = Math.max(0, 3.9 - y); return [0.16 * k, 0, 0.12 * k, y * 2] }
  for (let i = 0; i < 5; i++) { const p = polar(0.09, i * 1.26); blade(g, [[1.6 + p[0], 3.86, 1.75 + p[2]], [1.6 + p[0] * 2.6, 3.4, 1.75 + p[2] * 2.6], [1.6 + p[0] * 2, 2.8 - (i % 2) * 0.2, 1.75 + p[2] * 2]], t => [0.06, 0.1, 0.02][Math.round(t * 2)], 'longSam', { anim: wave }) }
  return { g, height: 4.3 }
}

/** A post of the old royal roads: a roof of thatch on four posts, a saddled horse under it, a trough, a red pennant to be seen from afar. */
function tramNgua(): Made {
  const g = new Geo(), w = 1.75
  for (const x of [-w, w]) for (const z of [-1.15, 1.15]) rod(g, [x, 0, z], [x * 0.98, 2.25, z], 0.1, 0.085, 6, 'go', { cap: false })
  for (const z of [-1.15, 1.15]) rod(g, [-w - 0.25, 2.24, z], [w + 0.25, 2.24, z], 0.08, 0.075, 5, 'tre'); rod(g, [-w - 0.2, 3.1, 0], [w + 0.2, 3.1, 0], 0.08, 0.08, 5, 'tre')
  const S: Slope = (s, v) => [lerp(-w - 0.45, w + 0.45, s), lerp(2.02, 3.16, v) + 0.04 * Math.sin(s * 9), lerp(1.75, 0, v)]
  for (const q of [S, turned(S)]) clad(g, q, { rows: 4, n: 9, top: 'rom', under: 'romSam', alt: 'caoLong', jag: 0.8, lift: 0.12, bite: 0.7, cols: 5, rng: new Rng(23) })
  g.at([-0.35, 0, 2.55], () => postHorse(g), [0, 1.42, 0]); rod(g, [1.3, 0, 2.5], [1.3, 1.15, 2.5], 0.08, 0.07, 5, 'goSam')
  g.box(1.3, 0.34, 0.5, 'goSam', { p: [-0.95, 0.42, 0.55] }); g.box(1.1, 0.08, 0.34, 'rom', { p: [-0.95, 0.6, 0.55] }); for (const x of [-1.4, -0.5]) g.box(0.12, 0.3, 0.46, 'go', { p: [x, 0.14, 0.55] })
  for (const [x, z, r] of [[1.35, -0.8, 0.36], [1.0, -0.95, 0.3], [1.3, -0.35, 0.28]]) g.at([x, r * 0.8, z], () => rod(g, [-0.36, 0, 0], [0.36, 0, 0], r, r, 8, 'rom'), [0, 0.4 + x, 0])
  // the pennant on its own tall pole, and a board with the sun of the drums
  bamboo_(g, [2.35, 0, 1.2], [2.4, 4.6, 1.2])
  const fly: Sway = (x, y) => { const k = Math.max(0, x - 2.4); return [0, 0.1 * k, 0.28 * k, -x * 2.6 + y] }
  g.tris([2.42, 4.5, 1.2, 2.42, 3.3, 1.2, 4.0, 3.95, 1.2], 'son', { anim: fly }); g.tris([2.42, 4.24, 1.22, 2.42, 3.58, 1.22, 3.2, 3.93, 1.22], 'vang', { anim: fly })
  return { g, height: 4.7 }
}
/** brown, saddled in red, head over the trough */
function postHorse(g: Geo) {
  const barrel = (z: number, y: number, a: number, b: number) => Array.from({ length: 8 }, (_, i): V3 => { const q = (i / 8) * TAU; return [Math.sin(q) * a, y + Math.cos(q) * b, z] })
  loft(g, [barrel(-0.98, 1.02, 0.12, 0.16), barrel(-0.8, 1.0, 0.3, 0.33), barrel(-0.2, 0.96, 0.33, 0.36), barrel(0.5, 1.0, 0.31, 0.37), barrel(0.82, 1.08, 0.2, 0.28)], 'dai')
  loft(g, [barrel(0.62, 1.12, 0.19, 0.28), barrel(0.98, 1.4, 0.14, 0.2), barrel(1.2, 1.56, 0.12, 0.15)], 'dai'); loft(g, [barrel(1.08, 1.6, 0.11, 0.13), barrel(1.3, 1.48, 0.12, 0.13), barrel(1.62, 1.26, 0.08, 0.09)], 'dai'); g.box(0.15, 0.14, 0.12, 'trau', { p: [0, 1.24, 1.64], r: [0.6, 0, 0] })
  for (const s of [1, -1]) { spike(g, [s * 0.07, 1.7, 1.12], [s * 0.2, 1, -0.1], 0.05, 0.2, 4, 'dai'); for (const z of [0.58, -0.76]) { rod(g, [s * 0.19, 0.9, z], [s * 0.19, 0.42, z + 0.04], 0.12, 0.075, 5, 'dai', { cap: false }); rod(g, [s * 0.19, 0.44, z + 0.04], [s * 0.19, 0.05, z], 0.07, 0.07, 5, 'toc', { cap: false }) } }
  g.tris([-0.05, 1.36, 0.62, 0.05, 1.36, 0.62, 0, 1.78, 1.06, -0.05, 1.5, 0.56, 0.05, 1.5, 0.56, 0, 1.92, 1.0], 'toc'); rod(g, [0, 1.1, -0.98], [0, 0.45, -1.18], 0.07, 0.11, 5, 'toc')
  sheet(g, [-0.4, 0.32].map(z => [-0.35, -0.22, 0, 0.22, 0.35].map((x): V3 => [x, 1.36 - Math.abs(x) ** 2 * 3.6, z])), 'son'); g.box(0.3, 0.13, 0.5, 'goSam', { p: [0, 1.4, -0.04] })
}

/** Our own boat, long and low, of planks tied and tarred: a brown sail on a bamboo mast before, room for four behind it. He stands at z = -1.9; y = 0 is the water. */
function thuyenMinh(): Made {
  const g = new Geo(), L = 4.3, N = 12
  const half = (u: number) => 0.92 * Math.max(0.05, 1 - Math.abs(u) ** (u > 0 ? 2.3 : 3.2)), rim = (u: number) => 0.52 + (u > 0 ? 0.95 * u ** 3 : 0.6 * Math.abs(u) ** 3.4), keel = (u: number) => -0.42 + 0.95 * Math.abs(u) ** 3.6
  const rows = (f: (u: number) => V3[]) => Array.from({ length: N + 1 }, (_, i) => f((i / N) * 2 - 1))
  const side = (s: number, k0: number, k1: number, c: PalName, lift = 0) => sheet(g, rows(u => { const at_ = (k: number): V3 => [s * (half(u) * lerp(0.36, 1, Math.sqrt(k)) + lift), lerp(keel(u), rim(u), k), u * L * lerp(0.9, 1, k)]; const q = [at_(k0), at_((k0 + k1) / 2), at_(k1)]; return s > 0 ? q : q.reverse() }), c, { flat: false })
  for (const s of [1, -1]) {
    side(s, 0, 0.6, 'mocSam'); side(s, 0.6, 0.86, 'go'); side(s, 0.84, 1, 'son', 0.015)
    sheet(g, rows(u => { const a: V3 = [s * half(u) * 0.99, rim(u), u * L], b: V3 = [s * Math.max(0, half(u) - 0.12), rim(u) - 0.02, u * L]; return s > 0 ? [a, b] : [b, a] }), 'goSam')
    // inside of the planks
    sheet(g, rows(u => { const a: V3 = [s * Math.max(0, half(u) - 0.1), rim(u) - 0.03, u * L * 0.99], b: V3 = [s * half(u) * 0.62, 0.02 + Math.max(0, keel(u)), u * L * 0.95]; return s > 0 ? [a, b] : [b, a] }), 'goSam')
    // the eye that finds the way
    g.at([s * 0.5, 0.78, 3.28], () => { g.lathe([[0.17, 0], [0.13, 0.03], [0.001, 0.045]], 10, 'giay', { r: [0, 0, -s * 1.35] }); g.lathe([[0.085, 0.03], [0.001, 0.07]], 8, 'muc', { r: [0, 0, -s * 1.35] }) }, [0, -s * 0.42, 0])
  }
  sheet(g, rows(u => [[half(u) * 0.66, 0.03 + Math.max(0, keel(u)), u * L * 0.95], [-half(u) * 0.66, 0.03 + Math.max(0, keel(u)), u * L * 0.95]]), 'go')
  for (const z of [-2.9, -0.9, 0.05, 1.0]) g.box(1.56, 0.07, 0.3, 'go', { p: [0, 0.4, z] })
  // jars, a basket and a coil of rope lie between the thwarts
  g.lathe([[0.12, 0], [0.2, 0.16], [0.16, 0.34], [0.1, 0.4], [0.13, 0.44]], 8, 'phuSa', { p: [0.42, 0.04, -3.1] }); g.lathe([[0.22, 0], [0.3, 0.2], [0.24, 0.22]], 8, 'rom', { p: [-0.4, 0.04, -3.2] }); g.torus(0.2, 0.055, 12, 4, 'dai', { p: [0.36, 0.1, 1.9], r: [Math.PI / 2, 0, 0] })
  // mast and sail: matting between battens, bellied by the wind from behind
  rod(g, [0, -0.1, 2.35], [0, 5.0, 2.2], 0.085, 0.05, 6, 'tre', { cap: false })
  g.at([0, 0, 2.3], () => {
    const w = (v: number) => lerp(3.1, 2.0, v ** 1.4), at_ = (s: number, v: number): V3 => [(s - 0.4) * w(v), 1.75 + 2.95 * v + 0.35 * (s - 0.4) * v, 0.1 + 0.42 * Math.sin(Math.PI * s) * (1 - 0.3 * v)], anim: Sway = (_x, y) => [0, 0, 0.012, y * 0.7], n = 5
    for (let i = 0; i < n; i++) sheet(g, [0, 1].map(k => Array.from({ length: 6 }, (_, j) => at_(j / 5, (i + k) / n))), i % 2 ? 'dai' : 'datSam', { anim, flat: false })
    for (let i = 0; i <= n; i++) rod(g, add(at_(0, i / n), [-0.08, 0, 0.02]), add(at_(1, i / n), [0.1, 0, 0.02]), 0.04, 0.04, 4, 'tre', { cap: false })
  }, [0, 0.28, 0])
  const fly: Sway = (x, y) => { const k = Math.max(0, x); return [0, 0.1 * k, 0.26 * k, -x * 2.6 + y] }
  g.tris([0.02, 5.05, 2.2, 0.02, 4.55, 2.2, 1.15, 4.8, 2.2], 'son', { anim: fly })
  return { g, height: 5.1 }
}

/** On the far islands: a stele on a turtle's back that says whose they are, red flag over it, and a landing stage with a small boat drawn up. */
function bienDao(): Made {
  const { g } = bia()
  bamboo_(g, [1.7, 0, -0.5], [1.76, 6.2, -0.5]); for (let i = 0; i < 6; i++) pebble(g, add(polar(0.34, i * 1.05, 0.09), [1.7, 0, -0.5]), 0.2, [1.1, 0.8, 0.9], i % 2 ? 'da' : 'daSam', i)
  const fly: Sway = (x, y) => { const k = Math.max(0, x - 1.76); return [0, 0.1 * k, 0.3 * k, -x * 2.2 + y] }, at_ = (u: number, v: number): V3 => [1.78 + u * 2.5, 6.05 - v * 1.6, -0.5 + 0.06 * Math.sin(u * 5)]
  sheet(g, [0, 0.5, 1].map(v => [0, 0.25, 0.5, 0.75, 1].map(u => at_(u, v))), 'son', { anim: fly, flat: false })
  // the many-rayed sun of the drums in gold, on both sides
  for (const z of [0.05, -0.05]) { const t: number[] = [], c = at_(0.48, 0.5); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = (o: number, k: number): V3 => [c[0] + Math.sin(a + o) * k, c[1] + Math.cos(a + o) * k, c[2] + z]; t.push(...r(-0.31, 0.2), ...r(0.31, 0.2), ...r(0, 0.56), c[0], c[1], c[2] + z, ...r(-0.31, 0.2), ...r(0.31, 0.2)) } g.tris(t, 'vang', { anim: fly }) }
  for (let i = 0; i < 4; i++) g.at([-2.3, 0.1, 0.5 + i * 0.62], () => g.box(1.5, 0.09, 0.5, 'go'), [0, 0.04 * (i % 2 ? 1 : -1), 0]); for (const x of [-2.95, -1.65]) rod(g, [x, -0.3, 2.6], [x, 0.75, 2.6], 0.08, 0.07, 5, 'goSam')
  return { g, height: 6.4 }
}

/** The fire of a camp, a cauldron over it on three spears, logs to sit on. */
function bepTrai(): Made {
  const g = new Geo()
  annulusAt(g, 0.75, 0.03, 'muc', {}, 9); for (let i = 0; i < 9; i++) pebble(g, polar(0.8, i * 0.7, 0.1), 0.19, [1, 0.8, 0.9], i % 2 ? 'da' : 'daSam', i)
  for (let i = 0; i < 5; i++) rod(g, polar(0.6, i * 1.26 + 0.3, 0.07), polar(0.05, i * 1.26, 0.36), 0.085, 0.07, 4, 'goSam', { cap: false })
  flames(g, [0, 0.16, 0], 0.5)
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; rod(g, polar(1.05, a, 0), polar(0.1, a + 3.14, 2.05), 0.04, 0.035, 4, 'goSam', { cap: false }); spike(g, polar(0.1, a + 3.14, 2.05), unit([-Math.sin(a) * 1.15, 2.05, -Math.cos(a) * 1.15]), 0.06, 0.34, 4, 'thep') }
  rod(g, [0, 1.75, 0], [0, 1.42, 0], 0.02, 0.02, 3, 'sat', { cap: false }); g.lathe([[0.001, 0.86], [0.3, 0.92], [0.42, 1.12], [0.38, 1.36], [0.46, 1.42]], 8, 'sat', { flat: true })
  for (const a of [0.9, 3.0, 5.1]) g.at(polar(1.9, a, 0.2), () => rod(g, [-0.75, 0, 0], [0.75, 0, 0], 0.21, 0.2, 6, 'moc'), [0, a, 0])
  return { g, height: 2.3 }
}

/** An old soldier's grave: a long mound going over to grass, a leaning stone, a broken spear. */
function moDat(): Made {
  const g = new Geo(), n = 9, ring = (k: number, y: number, i0: number) => Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * TAU, w = 1 + 0.08 * Math.sin(i * 2.7 + i0); return [Math.sin(a) * 0.85 * k * w, y, Math.cos(a) * 1.5 * k * w] })
  loft(g, [ring(1, -0.06, 0), ring(0.86, 0.3, 1), ring(0.52, 0.52, 2), ring(0.02, 0.58, 3)], 'datSam', { open: true }); loft(g, [ring(0.6, 0.5, 2), ring(0.4, 0.6, 1), ring(0.02, 0.64, 3)], 'coSam', { open: true })
  g.at([0.06, 0, -1.62], () => { g.box(0.62, 1.05, 0.16, 'da', { p: [0, 0.45, 0] }); g.box(0.44, 0.14, 0.18, 'daSam', { p: [0, 1.0, 0] }); for (let i = 0; i < 3; i++) g.box(0.05, 0.16, 0.02, 'muc', { p: [0, 0.78 - i * 0.22, 0.085] }) }, [-0.14, 0.1, 0.12])
  rod(g, [0.62, -0.05, 0.3], [0.86, 1.25, 0.1], 0.035, 0.03, 4, 'goSam'); g.tris([0.8, 1.2, 0.08, 0.92, 1.22, 0.08, 0.96, 1.36, 0.2], 'mocSam')
  g.lathe([[0.001, 0.62], [0.2, 0.6], [0.25, 0.48], [0.24, 0.42]], 7, 'sat', { p: [-0.55, -0.3, 0.75], r: [0.4, 0, 0.5], flat: true })
  for (let i = 0; i < 4; i++) pebble(g, [Math.sin(i * 1.9) * 0.95, 0.04, Math.cos(i * 1.9) * 1.55], 0.13, [1.1, 0.7, 0.9], i % 2 ? 'da' : 'daSam', i)
  return { g, height: 1.4 }
}

/** Where a beast has its lair: great stones leaning together over a dark hole, and before it what is left of its meals. */
function hangThu(): Made {
  const g = new Geo(), rng = new Rng(877), paint = (c: V3): PalName => (c[1] < 0.2 ? 'daSam' : 'da')
  rock(g, rng, [-1.5, 0.5, -0.5], [1.15, 1.5, 1.35], 12, paint); rock(g, rng, [1.5, 0.45, -0.5], [1.1, 1.35, 1.3], 12, paint); rock(g, rng, [0, 1.75, -0.75], [1.95, 0.75, 1.35], 12, paint); rock(g, rng, [0, 0.7, -1.9], [1.7, 1.3, 0.8], 10, paint)
  g.box(1.5, 1.4, 0.1, 'muc', { p: [0, 0.6, -0.7] })
  const bone = (x: number, z: number, a: number, l: number) => g.at([x, 0.07, z], () => { rod(g, [-l, 0, 0], [l, 0, 0], 0.05, 0.05, 4, 'longTrang'); for (const s of [1, -1]) for (const q of [0.06, -0.06]) bead(g, [s * l, 0, q], 0.075, 'longTrang') }, [0, a, 0])
  bone(0.7, 1.3, 0.5, 0.36); bone(-0.6, 1.0, 2.1, 0.3); bone(-1.1, 1.7, 0.1, 0.26); bone(0.2, 2.0, 1.2, 0.3)
  // a ribcage and a skull with horns
  g.at([-0.2, 0, 1.6], () => { rod(g, [0, 0.3, -0.5], [0, 0.34, 0.45], 0.05, 0.04, 4, 'longTrang'); for (let i = 0; i < 4; i++) for (const s of [1, -1]) blade(g, [[0, 0.33, -0.36 + i * 0.24], [s * 0.3, 0.26, -0.33 + i * 0.24], [s * 0.28, 0.02, -0.28 + i * 0.24]], t => [0.035, 0.04, 0.02][Math.round(t * 2)], 'longTrang') }, [0, 0.7, 0])
  g.at([1.25, 0.14, 1.5], () => { g.lathe([[0.001, -0.16], [0.16, -0.08], [0.18, 0.06], [0.001, 0.18]], 6, 'longTrang', { flat: true }); rod(g, [0, 0, 0.1], [0, -0.06, 0.38], 0.11, 0.06, 5, 'longTrang'); for (const s of [1, -1]) spike(g, [s * 0.12, 0.08, 0], [s, 0.7, -0.2], 0.05, 0.4, 4, 'longTrang') }, [0, -0.6, 0])
  mossRun(g, (t, d) => [lerp(-1.4, 1.4, t), 2.44 - d * 0.7 - Math.abs(t - 0.5) * 0.8, 0.1 + d * 0.5 - 0.3], 9, 0.4, 5)
  return { g, height: 2.6 }
}

/** Marks how far the peace of the fire reaches: a bamboo pole with a red pennant, stones at its foot. */
function coBien(): Made {
  const g = new Geo()
  bamboo_(g, [0, 0, 0], [0.06, 3.5, 0]); for (let i = 0; i < 5; i++) pebble(g, polar(0.27, i * 1.26, 0.07), 0.15, [1.1, 0.8, 0.9], i % 2 ? 'da' : 'daSam', i)
  // three-cornered, saw-toothed along its edge, as the banners on the wall
  const fly: Sway = (x, y) => { const k = Math.max(0, x - 0.05); return [0, 0.12 * k, 0.3 * k, -x * 2.6 + y] }, t: number[] = [], e: number[] = [], N = 6
  const at = (u: number, v: number): V3 => [0.06 + u * 1.5, 3.4 - v * 1.05 * (1 - u) - u * 0.42, 0.04 * Math.sin(u * 5)]
  for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N; t.push(...at(a, 0), ...at(a, 1), ...at(b, 1), ...at(a, 0), ...at(b, 1), ...at(b, 0)); const p = at(a, 1), q = at(b, 1); e.push(...p, ...add(mix(p, q, 0.5), [0.02, -0.17, 0]), ...q) }
  g.tris(t, 'son', { anim: fly }); g.tris(e, 'vang', { anim: fly })
  return { g, height: 3.6 }
}
const bamboo_ = (g: Geo, a: V3, b: V3) => { rod(g, a, b, 0.07, 0.05, 6, 'tre'); for (let i = 1; i < 6; i++) { const p = mix(a, b, i / 6); rod(g, p, add(p, [0, 0.06, 0]), 0.085, 0.085, 6, 'treNon', { cap: false }) } }

const PROP: Record<Prop, () => Made> = {
  leuGiac, moDat, hangThu, coBien, bepTrai, tramNgua, thuyenMinh, bienDao,
  thuyenGiac, ai, trai, xeXac, bia, coc, nam, buiCay, cayDo, daRong, diaPhuong, cocMoc, thungTen,
  hoa: () => ({ g: hoaDong(), height: 0.8 }), lau: () => ({ g: lau(), height: 3.1 }), sen: () => ({ g: sen(), height: 1.1 }),
}
export const PROPS = Object.keys(PROP) as Prop[]
/** Everything on the land that is not gathered and not built. `sen` and `thuyenGiac` float: their y = 0 is the surface of the water. Lamps are where fire or a lantern sits. */
export function propModel(name: Prop): { geo: BufferGeometry; height: number; lamps: V3[] } {
  const m = PROP[name]()
  return { geo: m.g.build(), height: m.height, lamps: m.lamps ?? [] }
}
