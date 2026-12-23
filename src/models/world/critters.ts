/** Village animals, straight off the New Year prints: buffalo and flute boy, yin-yang pig, rooster, hen with chicks, egret. */
import type { SwarmModel } from '../types.ts'
import { Geo, TAU, add, bead, blade, both, hull, leaf, lerp, loft, polar, rod, spike, type PalName, type Sway, type V3 } from './kit.ts'
import { spot } from './people.ts'

type Sec = [number, number, number, number]
/** Point on the skin of a hull at `z` along it, `a` round it (0 = right side, PI/2 = spine), `off` above the skin. */
function skin(S: Sec[], z: number, a: number, off: number): V3 {
  const up = S[S.length - 1][0] > S[0][0], i = Math.max(1, S.findIndex((s, k) => k > 0 && (up ? s[0] >= z : s[0] <= z)))
  const p = S[i - 1], q = S[i], t = (z - p[0]) / (q[0] - p[0]), m = [0, 1, 2, 3].map(k => lerp(p[k], q[k], t))
  return [Math.cos(a) * (m[2] + off), m[1] + Math.sin(a) * (m[3] + off), z]
}
/** Radius of a hull at `z`, to turn a length across the back into an angle. */
const girth = (S: Sec[], z: number) => { const m = skin(S, z, 0, 0); return (m[0] + skin(S, z, Math.PI / 2, 0)[1] - m[1]) / 2 }
/**
 * Khoáy âm dương: the interlocked whorl that Đông Hồ cutters put on the haunch and shoulder of every pig. Laid on the
 * skin of a hull; the boundary of the two commas is a circle of half the size, hence the asin.
 */
function whorl(g: Geo, S: Sec[], z: number, a: number, r: number, turn: number, c1: PalName, c2: PalName, o: { n?: number; rings?: number[]; anim?: Sway } = {}) {
  const arc = girth(S, z), K = o.rings ?? [0, 0.5, 0.86, 1], n = o.n ?? 5
  const at = (k: number, th: number) => skin(S, z + Math.cos(th) * k * r, a + (Math.sin(th) * k * r) / arc, 0.025)
  for (const half of [0, 1]) {
    const t: number[] = []
    for (let i = 0; i + 1 < K.length; i++) for (let j = 0; j < n; j++) {
      const th = (k: number, q: number) => turn + Math.asin(k) + (half + q / n) * Math.PI
      const A = at(K[i], th(K[i], j)), B = at(K[i + 1], th(K[i + 1], j)), C = at(K[i + 1], th(K[i + 1], j + 1)), D = at(K[i], th(K[i], j + 1))
      t.push(...A, ...B, ...C); if (i) t.push(...A, ...C, ...D)
    }
    g.tris(t, half ? c1 : c2, { line: 0.7, anim: o.anim })
  }
}
/** Khoáy trâu: a curl of hair on shoulder and haunch, one stroke of a loaded brush. */
function curl(g: Geo, S: Sec[], z: number, a: number, r: number, turn: number, way: number, c: PalName) {
  const arc = girth(S, z), n = 7, t: number[] = []
  const at = (i: number, s: number) => {
    const k = i / n, th = turn + way * k * 7.4, q = r * (0.1 + 0.9 * k) + s * r * 0.2 * Math.sin(Math.PI * (0.12 + 0.8 * k))
    return skin(S, z + Math.cos(th) * q, a + (Math.sin(th) * q) / arc, 0.03)
  }
  for (let i = 0; i < n; i++) t.push(...at(i, 1), ...at(i, -1), ...at(i + 1, -1), ...at(i, 1), ...at(i + 1, -1), ...at(i + 1, 1))
  g.tris(t, c, { line: 0.15 })
}
/** Leg that swings from the hip; `ph` 0 or PI. Diagonal pairs move together. */
const stride = (hip: number, a: number, ph: number): Sway => (_x, y) => { const k = Math.max(0, (hip - y) / hip); return [0, a * 0.25 * k, a * k, ph] }

// ------------------------------------------------------------------ trâu

/** The buffalo lifts its head to listen; the boy on its back plays, a lotus leaf stuck in his sash for shade. */
export function trau(): SwarmModel {
  const g = new Geo(), body: Sec[] = [[-1.4, 1.2, 0.3, 0.3], [-1.0, 1.14, 0.64, 0.57], [-0.1, 1.02, 0.74, 0.62], [0.62, 1.12, 0.63, 0.6], [1.0, 1.28, 0.42, 0.46], [1.3, 1.42, 0.3, 0.32]]
  const nod: Sway = (_x, _y, z) => { const k = Math.max(0, z - 1.0); return [0, 0.05 * k, 0, 0.8] }
  const flick: Sway = (_x, y) => { const k = Math.max(0, 1.3 - y); return [0.3 * k, 0, 0, k * 1.2] }
  loft(g, hull(body, 8), 'trau')
  loft(g, hull([[1.18, 1.5, 0.27, 0.27], [1.5, 1.62, 0.31, 0.28], [2.05, 1.49, 0.215, 0.18]], 7), 'trau', { anim: nod }); loft(g, hull([[2.04, 1.49, 0.225, 0.19], [2.22, 1.45, 0.17, 0.13]], 7), 'daSam', { anim: nod })
  both(g, (_, s) => {
    // horns: one great crescent
    g.tube([[0.2, 1.84, 1.5], [0.66, 1.92, 1.42], [1.02, 2.12, 1.18], [1.0, 2.38, 0.92], [0.78, 2.5, 0.8]], t => 0.14 - 0.115 * t, 'vai', { seg: 4, rad: 4, anim: nod })
    leaf(g, [0.27, 1.66, 1.42], [1, -0.18, -0.2], 0.52, 0.3, 'trau', { droop: 0.15, anim: nod })
    spot(g, [0.3, 1.68, 1.66], 0.075, 'muc', 1.2, nod)
    for (const z of [0.72, -0.86]) {
      const anim = stride(0.95, 0.3, z * s > 0 ? 0 : Math.PI)
      rod(g, [0.36, 0.95, z], [0.38, 0.22, z], 0.25, 0.15, 5, 'trau', { cap: false, anim }); rod(g, [0.38, 0.24, z], [0.38, 0, z + 0.03], 0.16, 0.2, 5, 'muc', { cap: false, line: 0.7, anim })
    }
  })
  for (const s of [0, 1]) { const m = (a: number) => (s ? Math.PI - a : a), way = s ? -1 : 1; curl(g, body, -0.82, m(0.5), 0.4, 0.6, way, 'vai'); curl(g, body, 0.52, m(0.42), 0.3, 2.4, way, 'vai') }
  g.tube([[0, 1.3, -1.36], [0, 1.14, -1.62], [0.03, 0.78, -1.66], [0, 0.5, -1.6]], 0.055, 'trau', { seg: 4, rad: 3, anim: flick }); spike(g, [0, 0.56, -1.6], [0, -1, 0.05], 0.12, 0.38, 3, 'muc', { anim: flick })
  flute(g)
  return { geo: g.build(), height: 3, pace: 5, draft: 0.9 }
}
function flute(g: Geo) {
  const y = 1.62
  g.lathe([[0.25, y - 0.1], [0.27, y + 0.1], [0.11, y + 0.5]], 7, 'son', { p: [0, 0, 0.12] })
  both(g, () => { rod(g, [0.14, y + 0.04, 0.2], [0.5, y - 0.16, 0.5], 0.13, 0.1, 4, 'cham', { cap: false }); rod(g, [0.5, y - 0.12, 0.5], [0.56, y - 0.5, 0.46], 0.08, 0.07, 4, 'daNguoi', { cap: false }); spot(g, [0.1, y + 0.76, 0.405], 0.045, 'muc', 0.4) })
  g.sphere(0.28, 7, 5, 'daNguoi', { p: [0, y + 0.72, 0.14] })
  for (const [x, z, h] of [[0, 0.22, 0.97], [0.2, 0.08, 0.93], [-0.2, 0.08, 0.93]]) bead(g, [x, y + h, z], 0.13, 'toc')
  // the flute, held out to the right, both hands on it
  rod(g, [0.14, y + 0.6, 0.42], [-0.95, y + 0.56, 0.52], 0.05, 0.05, 4, 'treNon', { cap: false })
  for (const [x, e, h] of [[0.2, -0.18, 0.54], [-0.2, -0.52, 0.52]]) rod(g, [x, y + 0.38, 0.14], [e, y + h, 0.48], 0.08, 0.065, 4, 'daNguoi', { cap: false })
  // the lotus leaf leans back from his sash: shade, and a green halo for the head
  rod(g, [0, y + 0.05, -0.1], [0.04, y + 0.5, -0.42], 0.04, 0.035, 3, 'tre', { cap: false })
  g.at([0.04, y + 0.66, -0.4], () => {
    const t: number[] = [], n = 9, R = 0.72, rim = (i: number) => polar(R, (i / n) * TAU, i % 2 ? 0.05 : 0.15)
    for (let i = 0; i < n; i++) t.push(0, -0.03, 0, ...rim(i), ...rim((i + 1) % n))
    g.tris(t, 'la')
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.2; g.tris([...polar(0.06, a - 1.5, 0.02), ...polar(R * 0.84, a, 0.12), ...polar(0.06, a + 1.5, 0.02)], 'treNon', { line: 0.5 }) }
  }, [0.98, 0, 0])
}

// ------------------------------------------------------------------ lợn

const PIG: Sec[] = [[-0.98, 0.76, 0.1, 0.1], [-0.86, 0.74, 0.36, 0.36], [-0.5, 0.64, 0.52, 0.48], [0.0, 0.55, 0.54, 0.45], [0.45, 0.64, 0.47, 0.44], [0.78, 0.72, 0.35, 0.34], [1.02, 0.66, 0.24, 0.23], [1.24, 0.6, 0.17, 0.16], [1.32, 0.59, 0.18, 0.17]]
const SUCKLING: Sec[] = [[-0.38, 0.33, 0.07, 0.07], [-0.24, 0.29, 0.19, 0.18], [0.08, 0.28, 0.2, 0.18], [0.32, 0.31, 0.12, 0.13], [0.5, 0.28, 0.08, 0.08]]
function piglet(g: Geo, x: number, z: number, yaw: number, ph: number, c: PalName) {
  const hop: Sway = () => [0, 0.05, 0, ph]
  g.at([x, 0, z], () => {
    loft(g, hull(SUCKLING, 5), c, { anim: hop }); whorl(g, SUCKLING, -0.1, Math.PI / 2, 0.18, ph, 'giay', 'sonSam', { n: 3, rings: [0, 0.75, 1], anim: hop })
    both(g, () => { leaf(g, [0.06, 0.42, 0.24], [0.7, 0.35, 0.3], 0.2, 0.17, 'son', { droop: 0.1, line: 0.6, anim: hop }); for (const q of [0.16, -0.18]) g.tris([0.04, 0.2, q, 0.17, 0.2, q, 0.11, 0, q], c, { line: 0.6 }) })
  }, [0, yaw, 0])
}
/** Sway-backed sow, belly on the ground, whorls on shoulder and haunch, and two of her litter trotting beside her. */
export function lon(): SwarmModel {
  const g = new Geo()
  loft(g, hull(PIG, 8), 'sen')
  both(g, (_, s) => {
    leaf(g, [0.2, 1.0, 0.74], [0.75, 0.1, 0.66], 0.46, 0.4, 'son', { full: true, droop: 0.35 })
    spot(g, [0.215, 0.87, 0.98], 0.055, 'muc', 0.9)
    for (const z of [0.5, -0.6]) rod(g, [0.27, 0.45, z], [0.28, 0, z], 0.17, 0.1, 5, 'sen', { cap: false, anim: stride(0.45, 0.16, z * s > 0 ? 0 : Math.PI) })
    spot(g, [0.07, 0.59, 1.335], 0.045, 'sonSam', 0)
  })
  for (const s of [0, 1]) { const m = (a: number) => (s ? Math.PI - a : a); whorl(g, PIG, -0.46, m(0.74), 0.38, 0.3 + s * 2, 'giay', 'sonSam'); whorl(g, PIG, 0.42, m(0.8), 0.29, 1.6 + s * 2, 'giay', 'sonSam') }
  g.tube([[0, 0.86, -0.92], [0.12, 1.0, -1.08], [-0.1, 1.1, -1.14], [0.06, 0.96, -1.26]], 0.045, 'sen', { seg: 6, rad: 3 })
  piglet(g, 0.9, -0.3, 0.12, 0.6, 'sen'); piglet(g, -0.84, 0.2, -0.1, 2.4, 'vai')
  return { geo: g.build(), height: 1.1, pace: 7, draft: 0.5 }
}

// ------------------------------------------------------------------ gà

/** Proud rooster, chest out, the tail a fountain of sickles. */
export function gaTrong(): SwarmModel {
  const g = new Geo(), strut: Sway = (_x, _y, z) => [0, 0, 0.05 * Math.max(0, z), 0]
  loft(g, hull([[-0.5, 0.86, 0.07, 0.08], [-0.34, 0.8, 0.21, 0.2], [0.0, 0.72, 0.31, 0.31], [0.28, 0.8, 0.27, 0.32], [0.42, 0.94, 0.15, 0.2]], 8), 'son')
  // hackles like a cape
  g.lathe([[0.27, 0], [0.2, 0.26], [0.115, 0.52]], 8, 'luaChin', { p: [0, 0.86, 0.26], r: [0.28, 0, 0], anim: strut })
  g.sphere(0.145, 7, 5, 'son', { p: [0, 1.42, 0.46], anim: strut })
  spike(g, [0, 1.42, 0.56], [0, -0.12, 1], 0.07, 0.24, 4, 'luaChin', { anim: strut })
  both(g, () => { g.ball(0.032, 0, 'muc', { p: [0.125, 1.46, 0.52], line: 0, anim: strut }); leaf(g, [0.05, 1.34, 0.56], [0.15, -1, 0.1], 0.2, 0.12, 'hoa', { droop: 0, anim: strut }) })
  // comb of four points
  for (let i = 0; i < 4; i++) { const z = 0.62 - i * 0.1, h = [0.13, 0.2, 0.22, 0.16][i]; g.tris([0, 1.5 + (i ? 0.03 : 0), z + 0.06, 0, 1.5 + 0.02, z - 0.07, 0, 1.55 + h, z - 0.05], 'hoa', { line: 0.7, anim: strut }) }
  // sickles, tallest in the middle
  const T: [number, number, number, PalName][] = [[0, 1, 1, 'laSam'], [0.16, 0.92, 0.88, 'cham'], [-0.16, 0.92, 0.88, 'cham'], [0.3, 0.74, 0.74, 'la'], [-0.3, 0.74, 0.74, 'la'], [0.12, 0.56, 1.05, 'luaChin'], [-0.12, 0.56, 1.05, 'luaChin']]
  for (const [x, h, l, c] of T) blade(g, [[x * 0.3, 0.86, -0.38], [x, 0.98 + 0.44 * h, -0.62 * l], [x * 1.8, 1.02 + 0.52 * h, -1.0 * l], [x * 2.5, 0.86 + 0.24 * h, -1.32 * l], [x * 2.8, 0.7 + 0.02 * h, -1.42 * l]], t => [0.12, 0.24, 0.26, 0.2, 0][Math.round(t * 4)], c, { cup: 0.5, up: [0, 0.8, -0.6], anim: (_x, _y, z) => [0.07 * Math.max(0, -z - 0.4), 0.03 * Math.max(0, -z - 0.4), 0, z] })
  both(g, (_, s) => {
    const ph = s > 0 ? 0 : Math.PI
    leaf(g, [0.27, 0.9, 0.24], [0.12, -0.16, -1], 0.72, 0.36, 'phuSa', { full: true, droop: 0.05, at: 0.45 }); leaf(g, [0.31, 0.86, 0.1], [0.1, -0.12, -1], 0.62, 0.2, 'cham', { droop: 0 })
    rod(g, [0.13, 0.55, 0.05], [0.14, 0.02, 0.06], 0.075, 0.045, 4, 'luaChin', { cap: false, anim: stride(0.55, 0.15, ph) })
    g.tris([0.14, 0.03, -0.06, 0.04, 0.02, 0.24, 0.24, 0.02, 0.24], 'luaChin', { anim: () => [0, 0.04, 0.15, ph] })
  })
  return { geo: g.build(), height: 1.6, pace: 8, draft: 0.4 }
}

function chick(g: Geo, x: number, y: number, z: number, yaw: number, ph: number) {
  const hop: Sway = () => [0, 0.05, 0, ph]
  g.at([x, y, z], () => {
    g.ball(0.15, 0, 'luaChin', { p: [0, 0.17, 0], s: [0.9, 0.9, 1.1], flat: false, anim: hop }); g.ball(0.1, 0, 'luaChin', { p: [0, 0.32, 0.11], flat: false, anim: hop })
    spike(g, [0, 0.32, 0.19], [0, 0, 1], 0.035, 0.09, 3, 'hoa', { line: 0.5, anim: hop })
  }, [0, yaw, 0])
}
/** Hen with her brood, one of them riding. */
export function gaMai(): SwarmModel {
  const g = new Geo(), peck: Sway = (_x, _y, z) => [0, 0, 0.06 * Math.max(0, z), 0]
  loft(g, hull([[-0.62, 0.86, 0.05, 0.1], [-0.42, 0.68, 0.22, 0.24], [-0.05, 0.54, 0.35, 0.33], [0.26, 0.6, 0.28, 0.3], [0.42, 0.76, 0.14, 0.18]], 8), 'datSam')
  g.lathe([[0.2, 0], [0.1, 0.34]], 7, 'rom', { p: [0, 0.72, 0.32], r: [0.3, 0, 0], anim: peck }); g.sphere(0.125, 7, 5, 'datSam', { p: [0, 1.08, 0.46], anim: peck })
  spike(g, [0, 1.07, 0.55], [0, -0.15, 1], 0.055, 0.17, 4, 'luaChin', { anim: peck })
  for (let i = 0; i < 3; i++) g.tris([0, 1.17, 0.56 - i * 0.09, 0, 1.17, 0.46 - i * 0.09, 0, 1.28, 0.47 - i * 0.09], 'hoa', { line: 0.6, anim: peck })
  for (const x of [-0.16, 0, 0.16]) leaf(g, [x * 0.4, 0.78, -0.46], [x * 1.4, 1, -0.75], 0.46, 0.24, x ? 'goSam' : 'rom', { droop: 0.05, full: true })
  both(g, (_, s) => {
    g.ball(0.028, 0, 'muc', { p: [0.11, 1.11, 0.5], line: 0 })
    leaf(g, [0.29, 0.7, 0.2], [0.14, -0.1, -1], 0.68, 0.38, 'rom', { full: true, droop: 0.06, at: 0.45 }); leaf(g, [0.33, 0.67, 0.06], [0.1, -0.1, -1], 0.56, 0.2, 'goSam', { droop: 0 })
    rod(g, [0.13, 0.3, 0.02], [0.13, 0, 0.04], 0.05, 0.04, 4, 'luaChin', { cap: false, anim: stride(0.4, 0.12, s > 0 ? 0 : Math.PI) })
  })
  chick(g, 0.02, 0.8, -0.14, 0.3, 0); chick(g, 0.72, 0, 0.42, 0.3, 1); chick(g, -0.62, 0, 0.66, -0.2, 2.2); chick(g, 0.58, 0, -0.5, 0.1, 3.4); chick(g, -0.7, 0, -0.28, 0.5, 4.4)
  return { geo: g.build(), height: 1.3, pace: 9, draft: 0.4 }
}

// ------------------------------------------------------------------ cò

/** Ink weight for a white bird against the sky: a full line would leave nothing of it but black. */
const LIGHT = 0.4
/** White egret in flight: neck folded, legs trailing, the wings roll from the shoulder to the tip. */
export function co(): SwarmModel {
  const g = new Geo(), beat: Sway = x => { const k = Math.abs(x) / 1.5; return [0, 0.55 * k ** 1.4, 0, -k * 1.1] }, lift: Sway = () => [0, 0.05, 0, Math.PI]
  loft(g, hull([[-0.52, 0, 0.05, 0.04], [-0.3, 0, 0.14, 0.12], [0.08, 0.02, 0.17, 0.16], [0.34, 0.08, 0.1, 0.11]], 7), 'trang', { anim: lift, line: LIGHT })
  g.tube([[0, 0.08, 0.3], [0, -0.06, 0.48], [0, 0.1, 0.56], [0, 0.2, 0.72]], t => 0.08 - 0.02 * t, 'trang', { seg: 6, rad: 5, anim: lift, line: LIGHT }); g.sphere(0.09, 6, 4, 'trang', { p: [0, 0.22, 0.76], s: [0.9, 0.9, 1.3], anim: lift, line: LIGHT })
  spike(g, [0, 0.21, 0.84], [0, -0.08, 1], 0.045, 0.36, 4, 'luaChin', { anim: lift, line: LIGHT })
  both(g, () => {
    const lead = (x: number): V3 => [x, 0.06, 0.28 - 0.3 * (x / 1.5) ** 2 + 0.1 * Math.sin(x * 2.2)], X = [0.08, 0.55, 1.05, 1.5], C = [0.56, 0.6, 0.46, 0.1], t: number[] = [], tip: number[] = []
    for (let i = 0; i < 3; i++) {
      const a = lead(X[i]), b = lead(X[i + 1]), c = add(a, [0, 0, -C[i]]), d = add(b, [0, 0, -C[i + 1]])
      t.push(...a, ...b, ...c, ...b, ...d, ...c)
      // finger feathers along the trailing edge
      tip.push(...c, ...d, ...add(add(c, [(d[0] - c[0]) * 0.75, 0, 0]), [0, 0, -0.26 + 0.05 * i]))
    }
    g.tris(t, 'trang', { anim: beat, line: LIGHT }).tris(tip, 'vai', { anim: beat, line: LIGHT })
    rod(g, [0.05, -0.02, -0.4], [0.05, 0.0, -1.12], 0.028, 0.02, 3, 'toc', { cap: false, anim: lift, line: LIGHT })
  })
  leaf(g, [0, 0.02, -0.42], [0, 0, -1], 0.36, 0.26, 'trang', { droop: 0, anim: lift })
  return { geo: g.build(), height: 0.5, pace: 6.5, draft: 0 }
}
