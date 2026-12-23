/**
 * Swept skins and sheets for living things, on top of the shared `Geo` builder.
 * The paint follows the mesh, so stripes, plates and bellies get their ink line for free.
 */
import * as THREE from 'three'
import type { Geo, PartOpts } from '../../render/geo.ts'
import type { PalName } from '../../render/palette.ts'
import type { V3 } from '../types.ts'

/**
 * Colour of cell (i, j); null leaves a hole. `half` 0 is the triangle standing on row i, 1 the one hanging from
 * row i + 1, so painting by halves cuts a saw-tooth band, the oldest border on the drums, at no extra cost.
 */
export type Paint = (i: number, j: number, half: 0 | 1) => PalName | null
export type Anim = NonNullable<PartOpts['anim']>

/** x, y, z of the centre, half width along the side axis, half height (same as the width if left out) */
export type Ring = [number, number, number, number, number?]

const TAU = Math.PI * 2

type Tri = [number, number, number, PalName]

/** The two triangles of a cell. The diagonal is mirrored left and right so that both flanks shade alike. */
function cell(out: Tri[], a: number, b: number, e: number, f: number, left: boolean, c0: PalName | null, c1: PalName | null) {
  if (c0) out.push(left ? [a, e, b, c0] : [a, f, b, c0])
  if (c1) out.push(left ? [b, e, f, c1] : [a, e, f, c1])
}

function weave(g: Geo, P: V3[], idx: Tri[], o: PartOpts) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3))
  geo.setIndex(idx.flatMap(t => [t[0], t[1], t[2]]))
  geo.computeVertexNormals()
  const N = geo.attributes.normal
  const by = new Map<PalName, { p: number[]; n: number[] }>()
  for (const [a, b, c, col] of idx) {
    // cells that collapse at a tip leave slivers of no area: drop them
    const A = P[a], B = P[b], C = P[c]
    if (same(A, B) || same(B, C) || same(A, C)) continue
    let s = by.get(col)
    if (!s) by.set(col, (s = { p: [], n: [] }))
    for (const k of [a, b, c]) { s.p.push(...P[k]); s.n.push(N.getX(k), N.getY(k), N.getZ(k)) }
  }
  geo.dispose()
  for (const [col, s] of by) {
    const part = new THREE.BufferGeometry()
    part.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3))
    part.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3))
    g.add(part, col, { flat: false, ...o })
  }
}
const same = (a: V3, b: V3) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-5

export interface SkinOpts extends PartOpts {
  sides?: number
  /** colour by (segment along the body, side). Side 0 is centred on the back, `sides / 2` on the belly. */
  paint?: Paint
  /** side axis of every ring. Left out, it is carried along the path without twist. */
  side?: V3
  /** close the start / end with a point pushed out this far (0 = flat, undefined = open) */
  cap?: [number | undefined, number | undefined]
  /** radius multiplier by ring and angle from the back, for keels, dents and flat bellies */
  shape?: (i: number, a: number) => number
}

/**
 * A closed skin over rings. For a body that runs from tail to head along +z with side [1,0,0]
 * the back is up and sides count toward +x.
 */
export function skin(g: Geo, rings: Ring[], color: PalName, o: SkinOpts = {}) {
  const { sides: m = 8, paint, side, cap, shape, ...part } = o
  const n = rings.length, P: V3[] = [], idx: Tri[] = []
  const c = rings.map(r => new THREE.Vector3(r[0], r[1], r[2]))
  const T = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3(), d = new THREE.Vector3()
  const tangent = (i: number) => {
    T.set(0, 0, 0)
    if (i < n - 1) T.add(d.subVectors(c[i + 1], c[i]).normalize())
    if (i > 0) T.add(d.subVectors(c[i], c[i - 1]).normalize())
    return T.normalize()
  }
  tangent(0)
  if (side) S.set(...side)
  else S.crossVectors(Math.abs(T.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), T)
  for (let i = 0; i < n; i++) {
    tangent(i)
    if (side) S.set(...side)
    S.addScaledVector(T, -S.dot(T)).normalize()
    U.crossVectors(T, S)
    const [x, y, z, w, h = w] = rings[i]
    for (let j = 0; j < m; j++) {
      const a = ((j - 0.5) / m) * TAU, k = shape ? shape(i, a) : 1, s = Math.sin(a) * w * k, u = Math.cos(a) * h * k
      P.push([x + S.x * s + U.x * u, y + S.y * s + U.y * u, z + S.z * s + U.z * u])
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, b = i * m + ((j + 1) % m)
    cell(idx, a, b, a + m, b + m, j * 2 < m, paint ? paint(i, j, 0) : color, paint ? paint(i, j, 1) : color)
  }
  for (const end of [0, 1] as const) {
    const push = cap?.[end]
    if (push === undefined) continue
    const i = end ? n - 1 : 0
    tangent(i)
    P.push(c[i].clone().addScaledVector(T, end ? push : -push).toArray() as V3)
    const tip = P.length - 1
    for (let j = 0; j < m; j++) {
      const a = i * m + j, b = i * m + ((j + 1) % m), col = (paint ? paint(end ? n - 2 : 0, j, end) : color) ?? color
      idx.push(end ? [a, tip, b, col] : [b, tip, a, col])
    }
  }
  weave(g, P, idx, part)
}

/** A sheet through rows of points, seen from both sides. `closed` joins the last column to the first. */
export function sheet(g: Geo, rows: V3[][], color: PalName, o: PartOpts & { paint?: Paint; closed?: boolean } = {}) {
  const { paint, closed, ...part } = o
  const m = rows[0].length, P = rows.flat(), idx: Tri[] = []
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < (closed ? m : m - 1); j++) {
    const a = i * m + j, b = i * m + ((j + 1) % m)
    cell(idx, a, b, a + m, b + m, j * 2 < m - 1, paint ? paint(i, j, 0) : color, paint ? paint(i, j, 1) : color)
  }
  weave(g, P, idx, part)
}

export interface BladeOpts extends PartOpts {
  /** colour by segment */
  paint?: (i: number) => PalName
  /** raises the midrib off the edges, as a fraction of the half width; 0 = flat and half the triangles */
  fold?: number
}

/** A leaf, feather, rag or fin: a strip along a path. `w` is the half width at each point, across `side`. */
export function blade(g: Geo, path: V3[], w: number[], side: V3, color: PalName, o: BladeOpts = {}) {
  const { paint, fold = 0, ...part } = o
  const T = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3()
  const at = path.map(p => new THREE.Vector3(...p)), n = path.length
  const rows = path.map((p, i): V3[] => {
    T.subVectors(at[Math.min(i + 1, n - 1)], at[Math.max(i - 1, 0)]).normalize()
    S.set(...side).addScaledVector(T, -T.dot(S)).normalize()
    U.crossVectors(T, S).multiplyScalar(fold * w[i])
    const e = (k: number): V3 => [p[0] + S.x * w[i] * k, p[1] + S.y * w[i] * k, p[2] + S.z * w[i] * k]
    return fold ? [e(-1), [p[0] + U.x, p[1] + U.y, p[2] + U.z], e(1)] : [e(-1), e(1)]
  })
  sheet(g, rows, color, { ...part, paint: paint ? i => paint(i) : undefined })
}

/** Points on a quadratic curve, for feelers, horns and strands. */
export function arc(a: V3, b: V3, c: V3, n: number): V3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t
    return [0, 1, 2].map(k => u * u * a[k] + 2 * u * t * b[k] + t * t * c[k]) as V3
  })
}

/** Rings along a path with a radius profile, for limbs. */
export const limb = (path: V3[], r: number[], flat = 1): Ring[] => path.map((p, i) => [p[0], p[1], p[2], r[i], r[i] * flat])

/** A thorn, tooth or claw: `sides` triangles from a ring round `p` to `tip`, open at the root. */
export function spike(g: Geo, p: V3, tip: V3, r: number, color: PalName, o: PartOpts & { sides?: number } = {}) {
  const { sides = 4, ...part } = o
  const T = new THREE.Vector3(tip[0] - p[0], tip[1] - p[1], tip[2] - p[2]).normalize()
  const S = new THREE.Vector3(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0).cross(T).normalize(), U = new THREE.Vector3().crossVectors(T, S)
  const at = (j: number) => {
    const a = (j / sides) * TAU, c = Math.cos(a) * r, d = Math.sin(a) * r
    return [p[0] + S.x * c + U.x * d, p[1] + S.y * c + U.y * d, p[2] + S.z * c + U.z * d]
  }
  const t: number[] = []
  for (let j = 0; j < sides; j++) t.push(...at(j), ...at(j + 1), ...tip)
  g.tris(t, color, part)
}

/** Small eye or bead: 8 facets, smooth. */
export const bead = (r: number) => new THREE.OctahedronGeometry(r, 0)
