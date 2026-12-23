/** Where the recipes find things on the island: rims of tiles, the waterline. */
import { Board, RINGS, borderAngle, innerEdge, ringEdge, type Tile } from '../sim/board.ts'
import { TAU } from '../core/math.ts'
import { U } from '../render/uber.ts'
import type { Press } from './press.ts'

const board = new Board()

export const tileAt = (x: number, z: number) => board.tileAt(x, z)
export const dryTiles = (p: Press) => board.tiles.filter(t => t.ring > 0 && p.ground(t.cx, t.cz) > U.uWaterY.value + 0.3)

export interface Spot { x: number; z: number; /** outward */ nx: number; nz: number }

/** A point on the rim of a tile, `u` 0..1 once round it. The result is reused: read it before the next call. */
export function rim(t: Tile, u: number): Spot {
  const am = t.am, half = (t.a1 - t.a0) / 2, out = ringEdge(t.ring, am), inn = innerEdge(t.ring, am)
  if (t.ring === 0) return put(out, u * TAU, 1, 0)
  const L = [half * 2 * out, out - inn, half * 2 * inn, out - inn]
  let d = u * (L[0] + L[1] + L[2] + L[3])
  if (d < L[0]) { const a = am - half + (d / L[0]) * half * 2; return put(ringEdge(t.ring, a), a, 1, 0) }
  d -= L[0]
  if (d < L[1]) { const r = out - d; return put(r, borderAngle(t.ring, t.idx + 1, r), 0, 1) }
  d -= L[1]
  if (d < L[2]) { const a = am + half - (d / L[2]) * half * 2; return put(innerEdge(t.ring, a), a, -1, 0) }
  const r = inn + d - L[2]
  return put(r, borderAngle(t.ring, t.idx, r), 0, -1)
}
const S: Spot = { x: 0, z: 0, nx: 0, nz: 0 }
/** polar point with its normal: `out` along the radius, `side` along the angle */
function put(r: number, a: number, out: number, side: number) {
  const c = Math.cos(a), s = Math.sin(a)
  S.x = c * r; S.z = s * r; S.nx = c * out - s * side; S.nz = s * out + c * side
  return S
}

/** Radius of the waterline along an angle: the outermost edge that is still dry. */
export function shoreAt(p: Press, a: number) {
  const c = Math.cos(a), s = Math.sin(a)
  for (let ring = RINGS.length - 1; ring > 0; ring--) {
    const e = ringEdge(ring, a), m = (innerEdge(ring, a) + e) / 2
    if (p.ground(c * m, s * m) > U.uWaterY.value + 0.05) return e
  }
  return RINGS[0].r
}
