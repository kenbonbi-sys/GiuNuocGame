/**
 * Geometry builder. Everything in the world is assembled from these pieces and
 * coloured by palette index. The result is one non-indexed BufferGeometry with:
 *   position, normal, aPal (float index), aAnim (xyz sway/wiggle vector, w phase), aLine (ink weight)
 */
import * as THREE from 'three'
import { pal as PALS, type PalName } from './palette.ts'

type V3 = [number, number, number]
const tmpV = new THREE.Vector3()
const tmpN = new THREE.Vector3()

export interface PartOpts {
  /** position / rotation (radians, XYZ order) / scale applied before the transform stack */
  p?: V3
  r?: V3
  s?: V3 | number
  /** keep hard facets (default true). false keeps smooth normals */
  flat?: boolean
  /** ink weight 0..1, default 1. Use ~0.3 for tiny details, 0 for none */
  line?: number
  /**
   * Vertex animation, evaluated in the part's local space before the stack:
   * returns [dx, dy, dz, phase]. The shader adds (dx,dy,dz) * sin(time * speed + phase + instancePhase).
   */
  anim?: (x: number, y: number, z: number) => [number, number, number, number]
}

export class Geo {
  private pos: number[] = []
  private nor: number[] = []
  private pal: number[] = []
  private ani: number[] = []
  private lin: number[] = []
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]
  private fires: number[] = []

  get m() { return this.stack[this.stack.length - 1] }
  /** Run `f` with an extra transform. */
  at(p: V3, f: (g: this) => void, r: V3 = [0, 0, 0], s: V3 | number = 1) {
    const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), sc)
    this.stack.push(this.m.clone().multiply(m))
    f(this)
    this.stack.pop()
    return this
  }

  /** A fire burns here, `k` tall. It is no shape: whoever draws the finished thing finds the places in `userData.fires`, four numbers each. */
  fire(p: V3, k: number) { tmpV.set(...p).applyMatrix4(this.m); this.fires.push(tmpV.x, tmpV.y, tmpV.z, k * this.m.getMaxScaleOnAxis()); return this }

  /** Add any three.js geometry. It is consumed (disposed). */
  add(geo: THREE.BufferGeometry, color: PalName, o: PartOpts = {}) {
    const flat = o.flat ?? true
    let g = geo.index ? geo.toNonIndexed() : geo
    if (flat) { g.deleteAttribute('normal'); g.computeVertexNormals() }
    else if (!g.attributes.normal) g.computeVertexNormals()
    const local = new THREE.Matrix4()
    if (o.p || o.r || o.s !== undefined) {
      const s = o.s === undefined ? 1 : o.s
      local.compose(
        new THREE.Vector3(...(o.p ?? [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r ?? [0, 0, 0]))),
        typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s))
    }
    const full = this.m.clone().multiply(local)
    const nm = new THREE.Matrix3().getNormalMatrix(full)
    const flip = full.determinant() < 0
    const P = g.attributes.position, N = g.attributes.normal
    const idx = PALS[color], line = o.line ?? 1
    const lin3 = new THREE.Matrix3().setFromMatrix4(this.m)
    for (let i = 0; i < P.count; i += 3) {
      for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
        const j = i + k
        tmpV.fromBufferAttribute(P, j)
        if (o.anim) {
          const lp = tmpV.clone().applyMatrix4(local)
          const a = o.anim(lp.x, lp.y, lp.z)
          tmpN.set(a[0], a[1], a[2]).applyMatrix3(lin3)
          this.ani.push(tmpN.x, tmpN.y, tmpN.z, a[3])
        } else this.ani.push(0, 0, 0, 0)
        tmpV.applyMatrix4(full)
        this.pos.push(tmpV.x, tmpV.y, tmpV.z)
        tmpN.fromBufferAttribute(N, j).applyMatrix3(nm).normalize()
        this.nor.push(tmpN.x, tmpN.y, tmpN.z)
        this.pal.push(idx)
        this.lin.push(line)
      }
    }
    if (g !== geo) g.dispose()
    geo.dispose()
    return this
  }

  box(w: number, h: number, d: number, c: PalName, o?: PartOpts) {
    return this.add(new THREE.BoxGeometry(w, h, d), c, o)
  }
  /** Tapered cylinder standing on y=0. */
  cyl(top: number, bot: number, h: number, seg: number, c: PalName, o?: PartOpts) {
    const g = new THREE.CylinderGeometry(top, bot, h, seg)
    g.translate(0, h / 2, 0)
    return this.add(g, c, o)
  }
  /** Cone standing on y=0. */
  cone(r: number, h: number, seg: number, c: PalName, o?: PartOpts) { return this.cyl(0.0001, r, h, seg, c, o) }
  ball(r: number, detail: number, c: PalName, o?: PartOpts) {
    return this.add(new THREE.IcosahedronGeometry(r, detail), c, o)
  }
  sphere(r: number, w: number, h: number, c: PalName, o?: PartOpts) {
    return this.add(new THREE.SphereGeometry(r, w, h), c, { flat: false, ...o })
  }
  torus(R: number, r: number, seg: number, rseg: number, c: PalName, o?: PartOpts, arc = Math.PI * 2) {
    return this.add(new THREE.TorusGeometry(R, r, rseg, seg, arc), c, o)
  }
  /** Profile [radius, y] spun around y. */
  lathe(pts: [number, number][], seg: number, c: PalName, o?: PartOpts) {
    return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg), c, { flat: false, ...o })
  }
  /** Tube through points. `r` may be a function of t (0..1). */
  tube(pts: V3[], r: number | ((t: number) => number), c: PalName, o: PartOpts & { seg?: number; rad?: number } = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)))
    const seg = o.seg ?? pts.length * 4, rad = o.rad ?? 6
    const fr = curve.computeFrenetFrames(seg, false)
    const pos: number[] = [], idx: number[] = []
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, q = curve.getPointAt(t), R = typeof r === 'number' ? r : r(t)
      for (let j = 0; j < rad; j++) {
        const a = (j / rad) * Math.PI * 2
        const n = fr.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a))
        pos.push(q.x + n.x * R, q.y + n.y * R, q.z + n.z * R)
        if (i < seg) {
          const a0 = i * rad + j, a1 = i * rad + (j + 1) % rad
          idx.push(a0, a1, a0 + rad, a1, a1 + rad, a0 + rad)
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return this.add(g, c, { flat: false, ...o })
  }
  /** Flat 2D outline (x,y) extruded along z by depth, centred on z. */
  plate(outline: [number, number][], depth: number, c: PalName, o?: PartOpts) {
    const s = new THREE.Shape(outline.map(p => new THREE.Vector2(p[0], p[1])))
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false })
    g.translate(0, 0, -depth / 2)
    return this.add(g, c, o)
  }
  /** Raw triangles: a flat list of xyz. */
  tris(list: number[], c: PalName, o?: PartOpts) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3))
    return this.add(g, c, o)
  }

  get empty() { return this.pos.length === 0 }
  get triangles() { return this.pos.length / 9 }

  build() {
    const g = new THREE.BufferGeometry()
    if (this.fires.length) g.userData.fires = this.fires
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('aPal', new THREE.Float32BufferAttribute(this.pal, 1))
    g.setAttribute('aAnim', new THREE.Float32BufferAttribute(this.ani, 4))
    g.setAttribute('aLine', new THREE.Float32BufferAttribute(this.lin, 1))
    g.computeBoundingSphere()
    return g
  }
}
