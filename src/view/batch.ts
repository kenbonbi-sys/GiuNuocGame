/**
 * Immediate-mode instancing. Each frame: begin(), push() everything of one shape, end().
 * One draw call per shape however many there are, and nothing to keep in sync.
 */
import * as THREE from 'three'
import { addInstanceAttr, uber, type Who } from '../render/uber.ts'

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler()

export class Batch {
  mesh: THREE.InstancedMesh
  n = 0
  private a: THREE.InstancedBufferAttribute
  private cap: number
  private scene: THREE.Scene
  private mat: ReturnType<typeof uber>

  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, cap = 8, who: Who = 0) {
    this.scene = scene; this.cap = cap; this.mat = uber({ who })
    this.mesh = this.make(geo)
    this.a = addInstanceAttr(this.mesh)
  }

  private make(geo: THREE.BufferGeometry) {
    const m = new THREE.InstancedMesh(geo, this.mat, this.cap)
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.frustumCulled = false
    m.count = 0; m.visible = false
    this.scene.add(m)
    return m
  }

  private grow() {
    const old = this.mesh, oldM = old.instanceMatrix.array as Float32Array, oldA = this.a.array as Float32Array
    this.cap *= 2
    this.mesh = this.make(old.geometry)
    this.a = addInstanceAttr(this.mesh)
    ;(this.mesh.instanceMatrix.array as Float32Array).set(oldM)
    ;(this.a.array as Float32Array).set(oldA)
    this.scene.remove(old)
    old.dispose()
  }

  begin() { this.n = 0 }

  /** yaw turns the front from +z; pitch tips it forward, roll sideways. flash, phase, wiggle, dissolve go to the shader. */
  push(x: number, y: number, z: number, yaw = 0, sx = 1, sy = sx, sz = sx, flash = 0, phase = 0, wiggle = 0, dissolve = 0, pitch = 0, roll = 0) {
    if (this.n >= this.cap) this.grow()
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')), S.set(sx, sy, sz))
    this.mesh.setMatrixAt(this.n, M)
    this.a.setXYZW(this.n, flash, phase, wiggle, dissolve)
    this.n++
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
}
