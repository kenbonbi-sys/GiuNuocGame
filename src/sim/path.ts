/**
 * Where to walk next. One shortest-path tree per way of moving, rooted at the drum and measured in
 * seconds, so the same map gives different roads to swimmers, walkers and ghosts, and the roads
 * change as the tide moves. 76 tiles: cheap enough to redo twice a second.
 */
import { clamp } from '../core/math.ts'
import type { Board, Gate } from './board.ts'

export type Gait = 'boi' /* water folk */ | 'di' /* walkers */ | 'ma' /* ghosts */
export const GAITS: Gait[] = ['boi', 'di', 'ma']

/** climb speed, levels per second: a normal terrace step, and a cliff higher than CLIFF levels */
export const CLIMB: Record<Gait, [number, number]> = { boi: [0.85, 0.34], di: [1.5, 0.8], ma: [6, 6] }
export const CLIFF = 1.15
/** how much longer a shallow stretch feels to a swimmer */
const SHALLOW = 1.1
const SPEED: Record<Gait, [number, number]> = { boi: [4.2, 2.4], di: [3.4, 3.4], ma: [3, 3] } // in water, on land

export interface Ground {
  /** height of the ground in levels */
  level(tile: number): number
  water: number
  /** seconds it takes to break the wall on this tile; 0 = no wall */
  wall(tile: number): number
}

export class Flow {
  /** gate leading toward the drum, per tile */
  next: (Gate | null)[]
  /** seconds to the drum */
  cost: Float64Array
  private done: Uint8Array
  private board: Board
  private gait: Gait
  constructor(board: Board, gait: Gait) {
    this.board = board; this.gait = gait
    this.next = board.tiles.map(() => null)
    this.cost = new Float64Array(board.tiles.length)
    this.done = new Uint8Array(board.tiles.length)
  }

  update(g: Ground) {
    const { tiles } = this.board, n = tiles.length, cost = this.cost, done = this.done, gait = this.gait
    cost.fill(Infinity); done.fill(0); this.next.fill(null)
    cost[0] = 0
    const floor = (t: number) => (gait === 'ma' ? 0 : Math.max(g.level(t), g.water))
    for (let k = 0; k < n; k++) {
      let u = -1, best = Infinity
      for (let i = 0; i < n; i++) if (!done[i] && cost[i] < best) { best = cost[i]; u = i }
      if (u < 0) break
      done[u] = 1
      const U = tiles[u], fu = floor(u)
      // everyone who would step from v into u
      for (const gate of U.gates) {
        const v = gate.to
        if (done[v]) continue
        const V = tiles[v], wet = g.water > g.level(v) + 0.3
        const d = Math.hypot(V.cx - gate.x, V.cz - gate.z) + Math.hypot(U.cx - gate.x, U.cz - gate.z)
        let c = d / SPEED[gait][wet ? 0 : 1]
        // swimmers keep to deep water, so the river beds are their roads for as long as the land beside them is shallow
        if (wet && gait === 'boi') c *= 1 + SHALLOW * clamp(1.3 - (g.water - g.level(v)))
        const up = fu - floor(v)
        if (up > 0) c += up / CLIMB[gait][up > CLIFF ? 1 : 0]
        if (gait !== 'ma') c += g.wall(u)
        if (best + c < cost[v]) {
          cost[v] = best + c
          this.next[v] = V.gates.find(q => q.to === u) ?? null
        }
      }
    }
  }
}
