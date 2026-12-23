/**
 * The drum island as one mesh. Each tile is a wedge with a flat engraved top, a small
 * cut lip and a cliff that runs down below the sea. Tile heights live in a data texture,
 * so raising a tile is one float write.
 */
import * as THREE from 'three'
import { Board, borderAngle, innerEdge, ringEdge, LEVEL_H, RINGS, type Tile } from '../sim/board.ts'
import { TAU, clamp, hash1 } from '../core/math.ts'
import { pal, type PalName } from './palette.ts'
import { Sight } from './sight.ts'
import { uber, type UberMaterial } from './uber.ts'

const LIP = 0.16
const DEPTH = 9
/** the outer rings are cut into this many slices, so that those behind the camera's back need not be drawn */
const SLICES = 8

export class Terrain {
  readonly mesh = new THREE.Group()
  readonly mat: UberMaterial
  private parts: { m: THREE.Mesh; x0: number; z0: number; x1: number; z1: number }[] = []
  /** row 0: world y, flood mark, silt, highlight. row 1: palette index of the top, ring, kind, random */
  data: Float32Array
  tex: THREE.DataTexture
  private n: number

  constructor(public board: Board) {
    const n = (this.n = board.tiles.length)
    this.data = new Float32Array(n * 2 * 4)
    this.tex = new THREE.DataTexture(this.data, n, 2, THREE.RGBAFormat, THREE.FloatType)
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter
    for (const t of board.tiles) {
      this.setY(t.id, t.base * LEVEL_H)
      const o = (n + t.id) * 4
      this.data[o] = pal[topColour(t)]
      this.data[o + 1] = t.ring
      this.data[o + 2] = t.kind === 'song' ? 1 : 0
      this.data[o + 3] = hash1(t.id + 3)
    }
    this.tex.needsUpdate = true
    this.mat = uber({ terrain: true, tiles: this.tex, id: 0, side: THREE.FrontSide, fade: false })
    this.cut(this.geometry())
  }

  /** One set of corners, several lists of triangles. */
  private cut(whole: THREE.BufferGeometry) {
    const I = whole.index!, P = whole.attributes.position, T = whole.attributes.aT, lists: number[][] = Array.from({ length: SLICES + 1 }, () => [])
    for (let i = 0; i < I.count; i += 3) {
      const t = this.board.tiles[Math.round(T.getX(I.getX(i)))], a = (t.a0 + t.a1) / 2
      lists[t.ring < 3 ? SLICES : Math.floor((((a / TAU) % 1) + 1) % 1 * SLICES) % SLICES].push(I.getX(i), I.getX(i + 1), I.getX(i + 2))
    }
    for (const l of lists) {
      if (!l.length) continue
      const g = new THREE.BufferGeometry(), b = { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }
      for (const k in whole.attributes) g.setAttribute(k, whole.attributes[k])
      g.setIndex(P.count > 65535 ? new THREE.Uint32BufferAttribute(l, 1) : new THREE.Uint16BufferAttribute(l, 1))
      for (const i of l) { b.x0 = Math.min(b.x0, P.getX(i)); b.x1 = Math.max(b.x1, P.getX(i)); b.z0 = Math.min(b.z0, P.getZ(i)); b.z1 = Math.max(b.z1, P.getZ(i)) }
      const m = new THREE.Mesh(g, this.mat)
      m.frustumCulled = false; m.matrixAutoUpdate = false
      // after everything that stands on it: what they hide need not be painted
      m.renderOrder = 1
      this.mesh.add(m); this.parts.push({ m, ...b })
    }
  }
  /** Leaves out the slices nobody sees. Their cliffs throw shadows a little way outward. */
  see() {
    let top = 0
    for (let i = 0; i < this.n; i++) top = Math.max(top, this.data[i * 4])
    for (const p of this.parts) p.m.visible = Sight.box(p.x0 - 8, -DEPTH, p.z0 - 8, p.x1 + 8, top + 1, p.z1 + 8)
  }

  private put(i: number, v: number) { if (this.data[i] !== Math.fround(v)) { this.data[i] = v; this.tex.needsUpdate = true } }
  setY(id: number, y: number) { this.put(id * 4, y) }
  y(id: number) { return this.data[id * 4] }
  setFlood(id: number, v: number) { this.put(id * 4 + 1, v) }
  setSilt(id: number, v: number) { this.put(id * 4 + 2, v) }
  setHighlight(id: number, v: number) { this.put(id * 4 + 3, v) }
  setTop(id: number, c: PalName) { this.data[(this.n + id) * 4] = pal[c]; this.tex.needsUpdate = true }

  private geometry() {
    const pos: number[] = [], nor: number[] = [], aT: number[] = [], idx: number[] = []
    const vert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, t: number[]) => {
      pos.push(x, y, z); nor.push(nx, ny, nz); aT.push(...t)
      return pos.length / 3 - 1
    }
    for (const t of this.board.tiles) {
      const whole = RINGS[t.ring].n === 1
      const na = whole ? 96 : Math.max(8, Math.ceil(((t.a1 - t.a0) * t.r1) / 0.7))
      const nr = whole ? 1 : 6
      // point on the wedge: s 0..1 along the arc, v 0..1 outward, inset pulls the edge in
      const at = (s: number, v: number, inset: number): [number, number, number] => {
        const aMid = t.a0 + (t.a1 - t.a0) * s
        const e0 = innerEdge(t.ring, aMid), e1 = ringEdge(t.ring, aMid)
        const lo = whole ? 0 : e0 + inset, hi = e1 - inset
        const r = lo + (hi - lo) * v
        let a: number
        if (whole) a = s * TAU
        else {
          const b0 = borderAngle(t.ring, t.idx, r) + inset / Math.max(r, 1)
          const b1 = borderAngle(t.ring, t.idx + 1, r) - inset / Math.max(r, 1)
          a = b0 + (b1 - b0) * s
        }
        return [Math.cos(a) * r, Math.sin(a) * r, a]
      }
      // top
      const g: number[][] = []
      for (let i = 0; i <= nr; i++) {
        g.push([])
        for (let j = 0; j <= na; j++) {
          const [x, z, a] = at(j / na, i / nr, LIP)
          g[i].push(vert(x, 0, z, 0, 1, 0, [t.id, a, i / nr, 0]))
        }
      }
      for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) {
        const a = g[i][j], b = g[i][j + 1], c = g[i + 1][j], d = g[i + 1][j + 1]
        idx.push(a, b, d, a, d, c)
      }
      // rim loop, walked so that the outside is on the left
      const loop: [number, number][] = []
      if (whole) for (let j = 0; j <= na; j++) loop.push([j / na, 1])
      else {
        for (let j = 0; j <= na; j++) loop.push([j / na, 1])
        for (let i = nr - 1; i >= 0; i--) loop.push([1, i / nr])
        for (let j = na - 1; j >= 0; j--) loop.push([j / na, 0])
        for (let i = 1; i <= nr; i++) loop.push([0, i / nr])
      }
      for (let k = 0; k + 1 < loop.length; k++) {
        const A = loop[k], B = loop[k + 1]
        const a0 = at(A[0], A[1], LIP), b0 = at(B[0], B[1], LIP)
        const a1 = at(A[0], A[1], 0.015), b1 = at(B[0], B[1], 0.015)
        let nx = b1[1] - a1[1], nz = -(b1[0] - a1[0])
        const l = Math.hypot(nx, nz) || 1
        nx /= l; nz /= l
        // make sure the normal points away from the tile
        const mx = (a1[0] + b1[0]) / 2 - t.cx, mz = (a1[1] + b1[1]) / 2 - t.cz
        if (!whole && nx * mx + nz * mz < 0) { nx = -nx; nz = -nz }
        if (whole && nx * a1[0] + nz * a1[1] < 0) { nx = -nx; nz = -nz }
        const quad = (p: number[], q: number[], yTop: number, r: number[], s: number[], yBot: number, ny: number, part: number) => {
          const h = Math.hypot(1, ny)
          const n = [nx / h, ny / h, nz / h]
          const i0 = vert(p[0], yTop, p[1], n[0], n[1], n[2], [t.id, p[2], A[1], part])
          const i1 = vert(q[0], yTop, q[1], n[0], n[1], n[2], [t.id, q[2], B[1], part])
          const i2 = vert(r[0], yBot, r[1], n[0], n[1], n[2], [t.id, r[2], A[1], part])
          const i3 = vert(s[0], yBot, s[1], n[0], n[1], n[2], [t.id, s[2], B[1], part])
          // wind so the front faces along the normal
          const e1 = [q[0] - p[0], 0, q[1] - p[1]], e2 = [r[0] - p[0], yBot - yTop, r[1] - p[1]]
          const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
          if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] > 0) idx.push(i0, i1, i2, i1, i3, i2)
          else idx.push(i0, i2, i1, i1, i2, i3)
        }
        quad(a0, b0, 0, a1, b1, -0.1, 0.9, 1)
        quad(a1, b1, -0.1, a1, b1, -DEPTH, 0, 2)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    geo.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 4))
    const lines = new Float32Array(pos.length / 3).fill(1)
    geo.setAttribute('aLine', new THREE.BufferAttribute(lines, 1))
    geo.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : idx)
    // top faces must look up
    fixTop(geo)
    return geo
  }
}

function fixTop(geo: THREE.BufferGeometry) {
  const I = geo.index!, P = geo.attributes.position, N = geo.attributes.normal
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3()
  for (let i = 0; i < I.count; i += 3) {
    const x = I.getX(i), y = I.getX(i + 1), z = I.getX(i + 2)
    a.fromBufferAttribute(P, x); b.fromBufferAttribute(P, y); c.fromBufferAttribute(P, z)
    n.crossVectors(b.sub(a), c.sub(a))
    if (n.x * N.getX(x) + n.y * N.getY(x) + n.z * N.getZ(x) < 0) { I.setX(i + 1, z); I.setX(i + 2, y) }
  }
}

function topColour(t: Tile): PalName {
  if (t.kind === 'san') return 'san'
  if (t.kind === 'bai' || t.kind === 'song') return 'cat'
  const h = hash1(t.id * 1.7 + 0.3)
  if (t.ring === 1) return h < 0.6 ? 'san' : 'dat'
  if (t.ring === 2) return h < 0.45 ? 'dat' : 'co'
  if (t.ring === 3) return h < 0.3 ? 'dat' : h < 0.72 ? 'co' : 'coSam'
  return h < 0.5 ? 'co' : h < 0.8 ? 'coSam' : 'dat'
}

export { clamp }
