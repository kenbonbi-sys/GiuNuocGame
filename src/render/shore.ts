/**
 * Distance to dry land, on a coarse top-down grid. The water shader uses it to run wave
 * strokes along whatever coastline the tide has made. Rebuilt only when that coast changes.
 */
import * as THREE from 'three'

const N = 160
const SPAN = 160
const MAX = 20

export class Shore {
  tex: THREE.DataTexture
  private cur = new Float32Array(N * N).fill(MAX)
  private goal = new Float32Array(N * N).fill(MAX)
  private bytes = new Uint8Array(N * N)
  private tileOf = new Int16Array(N * N).fill(-1)
  private easing = 0

  constructor() {
    this.tex = new THREE.DataTexture(this.bytes, N, N, THREE.RedFormat, THREE.UnsignedByteType)
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter
    this.tex.unpackAlignment = 1
    this.tex.needsUpdate = true
  }

  /** Call once with a lookup from world point to tile id (-1 for open sea). */
  bind(tileAt: (x: number, z: number) => number) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      this.tileOf[j * N + i] = tileAt(((i + 0.5) / N - 0.5) * SPAN, ((j + 0.5) / N - 0.5) * SPAN)
    }
  }

  /** `dry(id)` says whether a tile stands above the water right now. */
  rebuild(dry: (id: number) => boolean, snap = false) {
    const g = this.goal, D = Math.SQRT2
    for (let i = 0; i < g.length; i++) g[i] = this.tileOf[i] >= 0 && dry(this.tileOf[i]) ? 0 : 99
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i
      let v = g[k]
      if (i) v = Math.min(v, g[k - 1] + 1)
      if (j) {
        v = Math.min(v, g[k - N] + 1)
        if (i) v = Math.min(v, g[k - N - 1] + D)
        if (i < N - 1) v = Math.min(v, g[k - N + 1] + D)
      }
      g[k] = v
    }
    for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) {
      const k = j * N + i
      let v = g[k]
      if (i < N - 1) v = Math.min(v, g[k + 1] + 1)
      if (j < N - 1) {
        v = Math.min(v, g[k + N] + 1)
        if (i < N - 1) v = Math.min(v, g[k + N + 1] + D)
        if (i) v = Math.min(v, g[k + N - 1] + D)
      }
      g[k] = Math.min(v, MAX)
    }
    if (snap) { this.cur.set(g); this.write() } else this.easing = 1.4
  }

  update(dt: number) {
    if (this.easing <= 0) return
    this.easing -= dt
    const k = this.easing <= 0 ? 1 : 1 - Math.exp(-5 * dt)
    for (let i = 0; i < this.cur.length; i++) this.cur[i] += (this.goal[i] - this.cur[i]) * k
    this.write()
  }

  private write() {
    for (let i = 0; i < this.cur.length; i++) this.bytes[i] = Math.min(255, (this.cur[i] / MAX) * 255)
    this.tex.needsUpdate = true
  }
}
