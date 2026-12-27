/**
 * Keeps the country round whoever has left Cổ Loa: what grows on the pieces near him joins the wild things of the game and
 * leaves them again behind his back. Only what he has changed is remembered, by the number of the thing.
 */
import { age } from '../core/life.ts'
import { NODE } from '../core/data.ts'
import { HALF, type State, type Wild, type World } from '../core/types.ts'
import { OUT_ID, PIECE } from './world.ts'
import { cleared } from './roads.ts'
import { fortNear } from './forts.ts'

/** pieces to each side that are there; one is let go when it is this much farther */
const REACH = 3, SPARE = 1
export const isOut = (n: { id: number }) => n.id >= OUT_ID

export interface Roam { step(): void; /** all of it at once: after a jump, a load */ settle(): void; /** what was changed out there, for a save */ note(): void }

export function makeRoam(w: World): Roam {
  const { s } = w, here = new Map<number, Wild[]>(), key = (i: number, j: number) => (i + 512) * 1024 + j + 512
  let pi = 1e9, pj = 1e9, queue: [number, number][] = [], fresh = false

  const remember = (list: Wild[]) => { for (const n of list) if (n.left < n.max) s.cut[n.id] = [n.left, n.left > 0 ? age(s) : age(s) - NODE[n.kind].back + n.back]; else delete s.cut[n.id] }
  const bring = (i: number, j: number) => {
    const k = key(i, j)
    if (here.has(k)) return
    // nothing grows where somebody has his hearth or a horse stands
    const list = w.land.wide.wilds(i, j).filter(n => !cleared(n.x, n.z, 5.5) && !fortNear(s, n.x, n.z, 0.8))
    for (const n of list) {
      const c = s.cut[n.id]
      if (!c) continue
      const days = age(s) - c[1], back = NODE[n.kind].back
      if (days >= back) { delete s.cut[n.id]; continue }
      n.left = c[0]; if (!n.left) n.back = back - days
    }
    here.set(k, list); if (list.length) fresh = true
  }
  const join = () => {
    if (!fresh) return
    fresh = false
    // a new list each time: whoever keeps an index of it sees that it is another one
    const home = s.wilds.filter(n => !isOut(n))
    s.wilds = here.size ? home.concat(...here.values()) : home
  }
  const look = () => {
    const p = w.crew[0].self, i = Math.floor(p.x / PIECE), j = Math.floor(p.z / PIECE)
    if (i === pi && j === pj) return
    if (w.land.shut) { for (const list of here.values()) remember(list); if (here.size) fresh = true; here.clear(); pi = i; pj = j; queue = []; return }
    pi = i; pj = j; queue = []
    const far = REACH + SPARE
    for (const [k, list] of here) { const a = Math.floor(k / 1024) - 512, b = (k % 1024) - 512; if (Math.abs(a - i) > far || Math.abs(b - j) > far) { remember(list); here.delete(k); if (list.length) fresh = true } }
    for (let b = j - REACH; b <= j + REACH; b++) for (let a = i - REACH; a <= i + REACH; a++) {
      const x = a * PIECE, z = b * PIECE
      if (x >= -HALF && z >= -HALF && x < HALF && z < HALF) continue
      if (!here.has(key(a, b))) queue.push([a, b])
    }
    queue.sort((p, q) => Math.hypot(q[0] - i, q[1] - j) - Math.hypot(p[0] - i, p[1] - j))
  }
  return {
    step() {
      look()
      const q = queue.pop()
      if (q) bring(q[0], q[1])
      if (!queue.length) join()
    },
    settle() { pi = 1e9; look(); for (const [a, b] of queue) bring(a, b); queue = []; join() },
    note() { for (const l of here.values()) remember(l) },
  }
}
export type { State }
