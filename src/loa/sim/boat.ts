/** Where a boat can float, where one gets into it, and where one gets out again. */
import { SEA } from '../core/viet.ts'
import { HALF, type World } from '../core/types.ts'

/** deep enough to float over; deep enough to push off from; from here on it is open water, and the sail fills */
const FLOAT = -0.16, PUSH = -0.42, OPEN = -3
export const floats = (w: World, x: number, z: number) => {
  if (x < SEA.x0 || x > SEA.x1 || z < SEA.z0 || z > SEA.z1) return false
  return !(w.land.shut && (Math.abs(x) > HALF - 3 || Math.abs(z) > HALF - 3)) && w.land.y(x, z) < FLOAT
}
export const openWater = (w: World, x: number, z: number) => w.land.y(x, z) < OPEN

/** round about, first straight ahead, then farther and farther to both sides */
const ROUND = Array.from({ length: 16 }, (_, i) => (i % 2 ? -1 : 1) * Math.ceil(i / 2) * (Math.PI / 8))
export interface Place { x: number; z: number; a: number }
/** water to put the boat into, near somebody who looks that way; a puddle is none */
export function water(w: World, x: number, z: number, face: number, wide = 1.5): Place | null {
  if (w.land.shut) return null
  for (const o of ROUND) {
    if (Math.abs(o) > wide) continue
    const a = face + o, s = Math.sin(a), c = Math.cos(a)
    for (let r = 1.2; r < 5.4; r += 0.7) {
      const px = x + s * r, pz = z + c * r
      if (w.land.y(px, pz) > PUSH) continue
      if (floats(w, px, pz) && floats(w, px + s * 3, pz + c * 3) && floats(w, px + s * 6, pz + c * 6)) return { x: px + s * 0.8, z: pz + c * 0.8, a }
      break
    }
  }
  return null
}
/** ground to step out on, that way before all others */
export function shore(w: World, x: number, z: number, face: number, wide = 9): Place | null {
  for (const o of ROUND) {
    if (Math.abs(o) > wide) continue
    const a = face + o, s = Math.sin(a), c = Math.cos(a)
    for (let r = 1.6; r < 6.4; r += 0.6) if (w.land.y(x + s * r, z + c * r) > -0.1 && w.land.open(x + s * r, z + c * r) && w.land.open(x + s * (r + 0.8), z + c * (r + 0.8))) return { x: x + s * (r + 0.5), z: z + c * (r + 0.5), a }
  }
  return null
}
