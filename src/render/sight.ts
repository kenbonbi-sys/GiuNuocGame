/**
 * What the camera can see this frame, asked by whoever puts things on the island. A thing counts as seen while its
 * shadow may still fall into the picture: the sun stands low enough for a shadow as long as the thing is tall, and on
 * the terraces it falls further.
 */
import * as THREE from 'three'
import { U } from './uber.ts'

const F = new THREE.Frustum(), VP = new THREE.Matrix4()
/** normal and distance of the four sides of the picture and of its near end */
const side = new Float32Array(20)
/** how much nearer to each side a shadow comes for every unit it falls */
const lean = new Float32Array(5)
/** room for a shadow that runs down the terraces, world units */
const SLOPE = 3

export const Sight = {
  /** false: everything counts as seen */
  on: false,
  look(cam: THREE.PerspectiveCamera) {
    cam.updateMatrixWorld()
    F.setFromProjectionMatrix(VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    // three keeps right, left, bottom, top, far, near
    for (const [i, k] of [0, 1, 2, 3, 5].entries()) { const p = F.planes[k]; side[i * 4] = p.normal.x; side[i * 4 + 1] = p.normal.y; side[i * 4 + 2] = p.normal.z; side[i * 4 + 3] = p.constant }
    const s = U.uSun.value
    for (let i = 0; i < 5; i++) lean[i] = Math.max(0, -(side[i * 4] * s.x + side[i * 4 + 1] * s.y + side[i * 4 + 2] * s.z) / s.y)
    this.on = true
  },
  /** a ball round (x, y, z) that holds the thing, `r` its reach */
  reaches(x: number, y: number, z: number, r: number) {
    if (!this.on) return true
    for (let i = 0, j = 0; i < 20; i += 4, j++) if (side[i] * x + side[i + 1] * y + side[i + 2] * z + side[i + 3] < -r - lean[j] * (r + SLOPE)) return false
    return true
  },
  /** does the light of a lamp touch anything in the picture */
  lit(l: { x: number; y: number; z: number; r: number }) {
    for (let i = 0; i < 20; i += 4) if (side[i] * l.x + side[i + 1] * l.y + side[i + 2] * l.z + side[i + 3] < -l.r) return false
    return true
  },
  /** an upright box, for pieces of the land */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    if (!this.on) return true
    for (let i = 0; i < 20; i += 4) {
      const a = side[i], b = side[i + 1], c = side[i + 2]
      if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + side[i + 3] < 0) return false
    }
    return true
  },
}
