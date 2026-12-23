/**
 * Tools for the great creatures.
 *   loft / skin            a smooth body through a row of oval rings
 *   stroke, band, spot     paint laid on that body, the way a mask or a water puppet is painted
 *   blade                  a carved lock, fin or leaf with a ridge down the middle
 *   Hide                   meshes that share one flash, one dissolve and one wiggle clock
 *   key, Pose, reach       poses that hit their mark on time and never pop when the move changes
 */
import * as THREE from 'three'
import { Geo, type PartOpts } from '../../render/geo.ts'
import type { PalName } from '../../render/palette.ts'
import { uber, addInstanceAttr } from '../../render/uber.ts'
import { TAU, clamp, damp, wrapAngle } from '../../core/math.ts'
import type { Enemy } from '../../core/types.ts'

export type V3 = [number, number, number]
export type V2 = [number, number]
/** A point on a body: u runs along it 0..1, v runs round it 0..1 (0 = top, .25 = +x flank, .5 = belly). */
export type Surf = (u: number, v: number) => V3

// ---------------------------------------------------------------- small vector helpers
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

const cr = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)

/** Point on a smooth curve through `pts`, t 0..1. Works for uv pairs and for points in space. */
export function along<T extends number[]>(pts: readonly T[], t: number): T {
  const n = pts.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i
  const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)]
  return b.map((_, k) => cr(a[k], b[k], c[k], d[k], f)) as T
}

// ---------------------------------------------------------------- bodies
export interface Ring {
  p: V3
  /** half width, half height above the spine, half height below it (default h) */
  w: number; h: number; d?: number
  /** 2 is an oval, higher is boxier */
  e?: number
}

const spow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e

/** Body through rings. `up` is where v = 0 points; it must not run along the spine. Ring i sits at u = i / (n - 1). */
export function loft(rings: Ring[], up: V3 = [0, 1, 0]): Surf {
  const P = rings.map(r => r.p), S = rings.map(r => [r.w, r.h, r.d ?? r.h, r.e ?? 2])
  return (u, v) => {
    const c = along(P, u), T = norm(sub(along(P, u + 0.004), along(P, u - 0.004)))
    const X = norm(cross(up, T)), Y = cross(T, X), [w, h, d, e] = along(S, u)
    const a = v * TAU, s = spow(Math.sin(a), 2 / e) * Math.max(w, 0), k = Math.cos(a)
    const y = spow(k, 2 / e) * Math.max(k > 0 ? h : d, 0)
    return [c[0] + X[0] * s + Y[0] * y, c[1] + X[1] * s + Y[1] * y, c[2] + X[2] * s + Y[2] * y]
  }
}

/** Outward normal of a surface. */
export function normalAt(s: Surf, u: number, v: number): V3 {
  const a = clamp(u, 0.004, 0.996), h = 0.003
  return norm(cross(sub(s(a + h, v), s(a - h, v)), sub(s(a, v + h), s(a, v - h))))
}

/** Loose triangles with smooth normals, wound to agree with them. */
class Tris {
  pos: number[] = []
  nor: number[] = []
  tri(a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3) {
    const n = cross(sub(b, a), sub(c, a))
    if (len(n) < 1e-9) return
    const f = dot(n, na) + dot(n, nb) + dot(n, nc) < 0
    this.pos.push(...a, ...(f ? c : b), ...(f ? b : c))
    this.nor.push(...na, ...(f ? nc : nb), ...(f ? nb : nc))
  }
  /** rows of points and their normals, as a sheet */
  sheet(P: V3[][], N: V3[][]) {
    for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j + 1 < P[i].length; j++) {
      this.tri(P[i][j], P[i + 1][j], P[i][j + 1], N[i][j], N[i + 1][j], N[i][j + 1])
      this.tri(P[i][j + 1], P[i + 1][j], P[i + 1][j + 1], N[i][j + 1], N[i + 1][j], N[i + 1][j + 1])
    }
  }
  into(g: Geo, c: PalName, o: PartOpts) {
    if (!this.pos.length) return
    const b = new THREE.BufferGeometry()
    b.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    b.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.add(b, c, { flat: false, ...o })
  }
}

export interface SkinOpts extends PartOpts {
  /** part of the body to cover, default all of it */
  u0?: number; u1?: number; v0?: number; v1?: number
  /** round off the start or the end by this length, in capSeg steps (default 2) */
  cap0?: number; cap1?: number; capSeg?: 1 | 2
  /** leave these cells out */
  hole?: (u: number, v: number) => boolean
}

/** Cover a surface with triangles. The colour may change from cell to cell. */
export function skin(g: Geo, s: Surf, nu: number, nv: number, c: PalName | ((u: number, v: number) => PalName), o: SkinOpts = {}) {
  const u0 = o.u0 ?? 0, u1 = o.u1 ?? 1, v0 = o.v0 ?? 0, v1 = o.v1 ?? 1
  const by = new Map<PalName, Tris>()
  const pot = (n: PalName) => by.get(n) ?? (by.set(n, new Tris()), by.get(n)!)
  const P: V3[][] = [], N: V3[][] = [], Us: number[] = []
  const row = (f: (v: number) => V3, m: (v: number) => V3, u: number) => {
    Us.push(u)
    P.push(Array.from({ length: nv + 1 }, (_, j) => f(v0 + ((v1 - v0) * j) / nv)))
    N.push(Array.from({ length: nv + 1 }, (_, j) => m(v0 + ((v1 - v0) * j) / nv)))
  }
  const centre = (u: number) => mix3(s(u, 0.25), s(u, 0.75), 0.5)
  // a cap is a dome that starts with the size of the end ring
  const dome = (u: number, L: number, out: 1 | -1) => {
    const c0 = centre(u), T = norm(sub(centre(clamp(u + 0.01)), centre(clamp(u - 0.01))))
    const steps = o.capSeg === 1 ? [0.72] : out < 0 ? [1, 0.55] : [0.55, 1]
    for (const k of steps) {
      const a = (k * Math.PI) / 2, q = Math.max(Math.cos(a), 0.02), z = Math.sin(a) * L * out
      row(v => add(add(c0, sub(s(u, v), c0), q), T, z),
        v => norm(add(mix3([0, 0, 0], normalAt(s, u, v), Math.cos(a)), T, out * Math.sin(a))), u)
    }
  }
  if (o.cap0) dome(u0, o.cap0, -1)
  for (let i = 0; i <= nu; i++) { const u = u0 + ((u1 - u0) * i) / nu; row(v => s(u, v), v => normalAt(s, u, v), u) }
  if (o.cap1) dome(u1, o.cap1, 1)
  for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j < nv; j++) {
    const u = (Us[i] + Us[i + 1]) / 2, v = v0 + ((v1 - v0) * (j + 0.5)) / nv
    if (o.hole?.(u, v)) continue
    pot(typeof c === 'string' ? c : c(u, v)).sheet(
      [[P[i][j], P[i][j + 1]], [P[i + 1][j], P[i + 1][j + 1]]], [[N[i][j], N[i][j + 1]], [N[i + 1][j], N[i + 1][j + 1]]])
  }
  for (const [n, t] of by) t.into(g, n, o)
}

// ---------------------------------------------------------------- paint
export interface PaintOpts extends PartOpts { seg?: number; lift?: number; across?: number }

/** Turns a small step in world units (x along the body, y round it) into a step in uv. */
export function chart(s: Surf, u: number, v: number): (x: number, y: number) => V2 {
  const h = 0.004, a = clamp(u, h, 1 - h)
  const su = len(sub(s(a + h, v), s(a - h, v))) / (2 * h) || 1, sv = len(sub(s(a, v + h), s(a, v - h))) / (2 * h) || 1
  return (x, y) => [u + x / su, v + y / sv]
}

const laid = (s: Surf, q: V2, lift: number): [V3, V3] => {
  const n = normalAt(s, q[0], q[1])
  return [add(s(clamp(q[0]), q[1]), n, lift), n]
}

/** A brush stroke along uv points. Width is in world units and may change along the stroke (t 0..1). */
export function stroke(g: Geo, s: Surf, pts: V2[], width: number | ((t: number) => number), c: PalName, o: PaintOpts = {}) {
  const seg = o.seg ?? pts.length * 3, lift = o.lift ?? 0.02, m = o.across ?? 1, P: V3[][] = [], N: V3[][] = []
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, q = along(pts, t), a = along(pts, t - 0.01), b = along(pts, t + 0.01)
    const T = norm(sub(s(clamp(b[0]), b[1]), s(clamp(a[0]), a[1]))), n = normalAt(s, q[0], q[1]), side = cross(n, T)
    // express the sideways step in uv, so the edges of the stroke stay on the skin
    const h = 0.004, u = clamp(q[0], h, 1 - h)
    const Su = sub(s(u + h, q[1]), s(u - h, q[1])), Sv = sub(s(u, q[1] + h), s(u, q[1] - h))
    const A = dot(Su, Su), B = dot(Su, Sv), C = dot(Sv, Sv), D = A * C - B * B || 1e-9, p = dot(side, Su), r = dot(side, Sv)
    const du = ((p * C - r * B) / D) * 2 * h, dv = ((r * A - p * B) / D) * 2 * h
    const w = (typeof width === 'number' ? width : width(t)) / 2
    const row = Array.from({ length: m + 1 }, (_, k) => {
      const e = ((k / m) * 2 - 1) * w
      return laid(s, [q[0] + du * e, q[1] + dv * e], lift)
    })
    P.push(row.map(x => x[0])); N.push(row.map(x => x[1]))
  }
  const t = new Tris()
  t.sheet(P, N); t.into(g, c, o)
}

/** Fill between two uv curves. */
export function band(g: Geo, s: Surf, a: V2[], b: V2[], c: PalName, o: PaintOpts = {}) {
  const seg = o.seg ?? Math.max(a.length, b.length) * 3, m = o.across ?? 1, P: V3[][] = [], N: V3[][] = []
  for (let i = 0; i <= seg; i++) {
    const p = along(a, i / seg), q = along(b, i / seg)
    const row = Array.from({ length: m + 1 }, (_, k) => laid(s, [p[0] + ((q[0] - p[0]) * k) / m, p[1] + ((q[1] - p[1]) * k) / m], o.lift ?? 0.02))
    P.push(row.map(x => x[0])); N.push(row.map(x => x[1]))
  }
  const t = new Tris()
  t.sheet(P, N); t.into(g, c, o)
}

/** A round or star-shaped spot. `r` is its radius in world units, or a function of the angle (0 = along the body). */
export function spot(g: Geo, s: Surf, at: V2, r: number | ((a: number) => number), c: PalName, o: PaintOpts & { from?: number } = {}) {
  const n = o.seg ?? 14, m = o.across ?? 1, to = chart(s, at[0], at[1]), P: V3[][] = [], N: V3[][] = [], k0 = o.from ?? 0
  for (let k = 0; k <= m; k++) {
    const q = k0 + (1 - k0) * (k / m), row: [V3, V3][] = []
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU, R = (typeof r === 'number' ? r : r(a)) * q
      row.push(laid(s, to(Math.cos(a) * R, Math.sin(a) * R), o.lift ?? 0.02))
    }
    P.push(row.map(x => x[0])); N.push(row.map(x => x[1]))
  }
  const t = new Tris()
  t.sheet(P, N); t.into(g, c, o)
}

/** The curl on the flank of a Đông Hồ pig: a comma that winds in on itself. */
export function swirl(g: Geo, s: Surf, at: V2, R: number, turns: number, width: number, c: PalName, o: PaintOpts & { from?: number; hand?: 1 | -1 } = {}) {
  const to = chart(s, at[0], at[1]), n = Math.ceil(turns * 7), pts: V2[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = (o.from ?? 0) + (o.hand ?? 1) * t * turns * TAU, r = R * (1 - t * 0.88)
    pts.push(to(Math.cos(a) * r, Math.sin(a) * r))
  }
  stroke(g, s, pts, t => width * (0.35 + 0.65 * Math.sin(Math.PI * clamp(0.12 + t * 0.8))), c, { seg: n * 2, ...o })
}

// ---------------------------------------------------------------- carved pieces
/**
 * A lock, fin, leaf or claw: tapered along `pts`, wide toward `side`, with a ridge on both faces.
 * `w` and `th` are half width and half thickness along t. With th = 0 it is a single sheet.
 */
export function blade(g: Geo, pts: V3[], w: number | ((t: number) => number), th: number | ((t: number) => number), side: V3, c: PalName | ((t: number) => PalName), o: PartOpts & { seg?: number } = {}) {
  const seg = o.seg ?? (pts.length - 1) * 2, W = typeof w === 'number' ? () => w : w, H = typeof th === 'number' ? () => th : th
  const rows: V3[][] = [], thin = th === 0, by = new Map<PalName, number[]>()
  for (let i = 0; i <= seg; i++) {
    const q = i / seg, p = along(pts, q), T = norm(sub(along(pts, q + 0.01), along(pts, q - 0.01)))
    const B = norm(cross(T, side)), S = cross(B, T), a = W(q), h = H(q)
    rows.push(thin ? [add(p, S, -a), add(p, S, a)] : [add(p, S, a), add(p, B, h), add(p, S, -a), add(p, B, -h)])
  }
  const k = rows[0].length
  for (let i = 0; i < seg; i++) {
    const n = typeof c === 'string' ? c : c((i + 0.5) / seg), t = by.get(n) ?? []
    by.set(n, t)
    for (let j = 0; j < (thin ? 1 : k); j++) {
      const a = rows[i][j], b = rows[i][(j + 1) % k], d = rows[i + 1][j], e = rows[i + 1][(j + 1) % k]
      if (len(cross(sub(b, a), sub(d, a))) > 1e-7) t.push(...a, ...b, ...d)
      if (len(cross(sub(e, b), sub(d, b))) > 1e-7) t.push(...b, ...e, ...d)
    }
  }
  for (const [n, t] of by) g.tris(t, n, o)
}

/** Width along a lock: quick swell, long taper to a point. `peak` is where it is widest. */
export const lock = (W: number, peak = 0.3, root = 0.45) => (t: number) =>
  t < peak ? W * (root + (1 - root) * Math.sin((t / peak) * Math.PI * 0.5)) : W * Math.cos(((t - peak) / (1 - peak)) * Math.PI * 0.5) ** 0.8

// ---------------------------------------------------------------- meshes that belong together
export interface Links { mesh: THREE.InstancedMesh; ctl: THREE.InstancedBufferAttribute }

/** All meshes of one creature. They flash, dissolve and ripple as one. */
export class Hide {
  readonly mat = uber({ who: 1 })
  /** instanced parts carry the same region number, so no ink line runs where two pieces of one colour meet */
  private readonly matI = uber({ id: this.mat.uniforms.uId.value, who: 1 })
  private links: Links[] = []

  mesh(g: Geo, parent: THREE.Object3D, p: V3 = [0, 0, 0]) {
    const m = new THREE.Mesh(g.build(), this.mat)
    m.position.set(...p)
    m.frustumCulled = false
    parent.add(m)
    return m
  }
  inst(g: Geo, n: number, parent: THREE.Object3D) {
    const mesh = new THREE.InstancedMesh(g.build(), this.matI, n)
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    const ctl = addInstanceAttr(mesh)
    this.links.push({ mesh, ctl })
    parent.add(mesh)
    return mesh
  }
  /**
   * flash 0..1, gone 0..1. `clock` drives every aAnim ripple: it is our own running angle, so the ripple
   * can speed up and slow down without jumping (the shader alone would multiply the world clock).
   */
  set(flash: number, gone: number, clock: number) {
    const w = clock % TAU
    this.mat.uniforms.uA.value.set(flash, w, 1e-6, gone)
    for (const { ctl } of this.links) {
      for (let i = 0; i < ctl.count; i++) ctl.setXYZW(i, flash, w + i * 0.7, 1e-6, gone)
      ctl.needsUpdate = true
    }
  }
}

/** Gentle flash: bosses are hit all the time. */
export const flashOf = (hurtT: number) => 0.42 * clamp(1 - hurtT / 0.1)

// ---------------------------------------------------------------- motion
/** Value of a track of [time, value, ease?] at t. Ease is how the value travels INTO that key: smooth, 'in' (gathers speed, for blows) or 'out' (lands softly). */
export type Track = readonly (readonly [number, number, ('in' | 'out')?])[]
export function key(t: number, k: Track) {
  if (t <= k[0][0]) return k[0][1]
  for (let i = 1; i < k.length; i++) {
    const [b, vb, ease] = k[i]
    if (t > b) continue
    const [a, va] = k[i - 1], x = (t - a) / Math.max(b - a, 1e-6)
    const e = ease === 'in' ? x * x * x : ease === 'out' ? 1 - (1 - x) ** 3 : x * x * (3 - 2 * x)
    return va + (vb - va) * e
  }
  return k[k.length - 1][1]
}

/**
 * Named joint values. Each frame write the wanted pose into `goal`, then step(). When the pose changes its
 * source (`jump`) the gap is remembered and melts away, so blows still land on time but nothing pops.
 */
export class Pose<K extends string> {
  readonly now: Record<K, number>
  readonly goal: Record<K, number>
  private gap: Record<K, number>
  private fresh = true
  constructor(private keys: readonly K[]) {
    const zero = () => Object.fromEntries(keys.map(k => [k, 0])) as Record<K, number>
    this.now = zero(); this.goal = zero(); this.gap = zero()
  }
  step(dt: number, jump: boolean, rate = 12) {
    const f = Math.exp(-rate * dt)
    for (const k of this.keys) {
      if (this.fresh) this.gap[k] = 0
      else if (jump) this.gap[k] = this.now[k] - this.goal[k]
      this.gap[k] *= f
      this.now[k] = this.goal[k] + this.gap[k]
    }
    this.fresh = false
  }
}

const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), mA = new THREE.Matrix4()
/** Turn an object so that its +y runs along `dir` and its +z leans toward `front`. */
export function aim(o: THREE.Object3D, dir: THREE.Vector3, front: THREE.Vector3) {
  vB.copy(dir).normalize()
  vA.crossVectors(vB, front).normalize()
  vC.crossVectors(vA, vB)
  o.quaternion.setFromRotationMatrix(mA.makeBasis(vA, vB, vC))
}

const eA = new THREE.Vector3(), eB = new THREE.Vector3()
/** Elbow of a two-bone limb from `a` to `b` with lengths l1, l2, bent toward `pole`. Returns how far the limb is overstretched (1 = not). */
export function elbow(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, out: THREE.Vector3) {
  eA.subVectors(b, a)
  const D = Math.max(eA.length(), 1e-4), d = clamp(D, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3)
  eA.divideScalar(D)
  eB.copy(pole).addScaledVector(eA, -pole.dot(eA)).normalize()
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(l1 * l1 - x * x, 0)), k = D / d
  out.copy(a).addScaledVector(eA, x * k).addScaledVector(eB, y)
  return k
}

/** Smoothed standing place of a creature: follows the state, rounds off steps and sudden turns. */
export class Stand {
  y = 0
  yaw = 0
  /** turning speed, radians per second, smoothed: bodies bend into it */
  turn = 0
  private fresh = true
  step(dt: number, e: Enemy) {
    if (this.fresh) { this.y = e.y; this.yaw = e.face; this.fresh = false }
    this.y = damp(this.y, e.y, 11, dt)
    const d = wrapAngle(e.face - this.yaw) * (1 - Math.exp(-14 * dt))
    this.yaw = wrapAngle(this.yaw + d)
    if (dt > 0) this.turn = damp(this.turn, clamp(d / dt, -4, 4), 6, dt)
  }
  apply(g: THREE.Group, e: Enemy) {
    g.position.set(e.x, this.y + e.air, e.z)
    g.rotation.set(0, this.yaw, 0)
  }
}
