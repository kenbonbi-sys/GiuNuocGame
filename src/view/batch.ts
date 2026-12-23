/**
 * Immediate-mode instancing. Each frame: begin(), push() everything of one shape, end().
 * One draw call per shape however many there are, and nothing to keep in sync. What the camera cannot see, and whose
 * shadow it cannot see either, is left out. All batches of one kind wear the same material, so that the card is told
 * about light and weather once and not once per shape; the region number of each travels in its matrices.
 */
import * as THREE from 'three'
import { addInstanceAttr, newId, uber, type UberMaterial, type Who } from '../render/uber.ts'
import { Sight } from '../render/sight.ts'
import { weld } from '../render/weld.ts'

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler()

const coats = new Map<Who, UberMaterial>()
const coat = (who: Who) => { let m = coats.get(who); if (!m) coats.set(who, (m = uber({ who, id: 0, fade: who > 0 }))); return m }

export class Batch {
  mesh: THREE.InstancedMesh
  n = 0
  private a: THREE.InstancedBufferAttribute
  private cap: number
  private scene: THREE.Scene
  private mat: UberMaterial
  private id = newId()
  /** how far the shape reaches from where it stands */
  private reach: number
  private shade: THREE.BufferGeometry

  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, cap = 8, who: Who = 0) {
    this.scene = scene; this.cap = cap; this.mat = coat(who)
    const p = geo.attributes.position; let far = 0
    for (let i = 0; i < p.count; i++) far = Math.max(far, p.getX(i) ** 2 + p.getY(i) ** 2 + p.getZ(i) ** 2)
    this.reach = Math.sqrt(far) + 0.4
    const w = weld(geo)
    this.shade = w.shade
    this.mesh = this.make(w.body)
    this.a = this.wire()
  }
  /** The numbers of each copy, shared by the shape and by what casts its shadow. */
  private wire() {
    const a = addInstanceAttr(this.mesh), g = new THREE.BufferGeometry()
    for (const k in this.shade.attributes) g.setAttribute(k, this.shade.attributes[k])
    g.setIndex(this.shade.index)
    g.setAttribute('iA', a)
    this.mesh.userData.shade = g
    return a
  }

  private make(geo: THREE.BufferGeometry) {
    const m = new THREE.InstancedMesh(geo, this.mat, this.cap)
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.frustumCulled = false; m.matrixAutoUpdate = false
    m.count = 0; m.visible = false
    this.scene.add(m)
    return m
  }

  private grow() {
    const old = this.mesh, oldM = old.instanceMatrix.array as Float32Array, oldA = this.a.array as Float32Array
    this.cap *= 2
    this.mesh = this.make(old.geometry)
    this.a = this.wire()
    ;(this.mesh.instanceMatrix.array as Float32Array).set(oldM)
    ;(this.a.array as Float32Array).set(oldA)
    this.scene.remove(old)
    old.dispose()
  }

  begin() { this.n = 0 }

  /** yaw turns the front from +z; pitch tips it forward, roll sideways. flash, phase, wiggle, dissolve go to the shader. */
  push(x: number, y: number, z: number, yaw = 0, sx = 1, sy = sx, sz = sx, flash = 0, phase = 0, wiggle = 0, dissolve = 0, pitch = 0, roll = 0) {
    if (!Sight.reaches(x, y, z, this.reach * Math.max(sx, sy, sz))) return
    if (this.n >= this.cap) this.grow()
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')), S.set(sx, sy, sz))
    M.elements[3] = this.id
    M.toArray(this.mesh.instanceMatrix.array, this.n * 16)
    const a = this.a.array, i = this.n * 4
    a[i] = flash; a[i + 1] = phase; a[i + 2] = wiggle; a[i + 3] = dissolve
    this.n++
  }

  /** The same for something that stands still: its matrix was worked out before, with `lay`. */
  put(m: Float32Array, phase: number) {
    if (!Sight.reaches(m[12], m[13], m[14], this.reach * m[15])) return
    if (this.n >= this.cap) this.grow()
    const to = this.mesh.instanceMatrix.array, a = this.a.array, i = this.n * 16, j = this.n * 4
    for (let k = 0; k < 15; k++) to[i + k] = m[k]
    to[i + 3] = this.id; to[i + 15] = 1
    a[j] = 0; a[j + 1] = phase; a[j + 2] = 0; a[j + 3] = 0
    this.n++
  }
  /** Works out a matrix for `put`. Its last corner keeps the size. */
  static lay(out: Float32Array, x: number, y: number, z: number, yaw: number, s: number, roll = 0) {
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, yaw, roll, 'YXZ')), S.set(s, s, s)).toArray(out)
    out[15] = s
  }

  end() {
    const m = this.mesh
    m.count = this.n
    m.visible = this.n > 0
    if (!this.n) return
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, this.n * 16); m.instanceMatrix.needsUpdate = true
    this.a.clearUpdateRanges(); this.a.addUpdateRange(0, this.n * 4); this.a.needsUpdate = true
  }
}

/** Batches made on first use, keyed by name, so a shape that never appears costs nothing. */
export class Batches<K extends string> {
  private all = new Map<K, Batch>()
  private scene: THREE.Scene
  private geo: (k: K) => THREE.BufferGeometry
  private who: Who
  constructor(scene: THREE.Scene, geo: (k: K) => THREE.BufferGeometry, who: Who = 0) { this.scene = scene; this.geo = geo; this.who = who }
  begin() { for (const b of this.all.values()) b.begin() }
  get(k: K) {
    let b = this.all.get(k)
    if (!b) this.all.set(k, (b = new Batch(this.scene, this.geo(k), 8, this.who)))
    return b
  }
  end() { for (const b of this.all.values()) b.end() }
  /** makes these shapes now, so that none has to be made when it is first needed */
  *build(names: readonly K[]) { for (const k of names) { this.get(k); yield k } }
}
