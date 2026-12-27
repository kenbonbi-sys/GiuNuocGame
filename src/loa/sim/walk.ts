/** Friends on foot, generals and soldiers alike: straight on, round what stands in the way, through gates, and never stuck for good. */
import { clamp, damp, wrapAngle } from '../../core/math.ts'
import { WORK } from '../core/data.ts'
import { CELL, HALF, N } from '../core/types.ts'
import type { World } from '../core/types.ts'

export interface Walker { x: number; z: number; face: number; speed: number }
/** What a walker remembers of his way. */
export interface Gait {
  /** the goal, the nearest he got to it, failures, and the last half second to judge them by */
  gx: number; gz: number; best: number; fail: number; idle: number; winT: number; winX: number; winZ: number
  detour: number; side: 1 | -1; ghost: number; lag: number; going: boolean
  /** the way round, as cells, how far he is on it, the goal it was made for, seconds until another may be looked for */
  path: number[]; pi: number; px: number; pz: number; routeT: number
  /** no way leads there */
  lost: boolean
}
export const gait = (i: number, x: number, z: number): Gait => ({
  gx: x, gz: z, best: 0, fail: 0, idle: 0, winT: (i % 5) * 0.1, winX: x, winZ: z, detour: 0, side: i % 2 ? 1 : -1, ghost: 0, lag: 0, going: false, path: [], pi: 0, px: 0, pz: 0, routeT: 0, lost: false,
})

const SIGHT = 24, TURN = 12

/** `ways`: how many searches for a way there may still be in this step; whoever finds none left tries again a moment later. */
export function makeWalk(w: World, ways = { left: Infinity }) {
  const { s, land } = w

  function turn(m: Walker, a: number, dt: number) { m.face = wrapAngle(m.face + clamp(wrapAngle(a - m.face), -TURN * dt, TURN * dt)) }
  function halt(m: Walker, dt: number) { m.speed = m.speed < 0.02 ? 0 : damp(m.speed, 0, 14, dt) }

  /** land that can be walked, asked for once: 0 not known yet, 1 yes, 2 no */
  const dry = new Uint8Array(N * N)
  /** Friends pass here: dry, and nothing solid on the cell. Gates and flat things let them through. */
  function free(c: number) {
    const { grid } = w
    if (!dry[c]) dry[c] = land.open(grid.wx(c % N), grid.wz((c / N) | 0)) ? 1 : 2
    if (dry[c] === 2) return false
    const id = grid.at[c]
    if (id < 0) return true
    const b = w.town.get(id)
    return !b || b.ruined || b.kind === 'cong' || !!WORK[b.kind].flat
  }
  const cell = (x: number, z: number) => clamp(w.grid.cz(z), 0, N - 1) * N + clamp(w.grid.cx(x), 0, N - 1)
  /** beyond the square of Cổ Loa there are no houses and no cells, only the land */
  const away = (x: number, z: number) => Math.abs(x) > HALF - 3 || Math.abs(z) > HALF - 3
  const freeAt = (x: number, z: number) => (away(x, z) ? land.open(x, z) : free(cell(x, z)))
  /** a straight walk is possible for somebody with shoulders; looks no further than `most` */
  function clear(ax: number, az: number, bx: number, bz: number, most: number) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz)
    if (l < 0.5) return true
    const ox = dz / l * 0.45, oz = -dx / l * 0.45
    for (let q = 0.7, e = Math.min(l, most); q < e; q += 0.8) {
      const x = ax + dx * q / l, z = az + dz * q / l
      if (!freeAt(x + ox, z + oz) || !freeAt(x - ox, z - oz)) return false
    }
    return true
  }

  // the search for a way: cheapest first, by a drawer for each sum of way gone and way to go
  const DRAWERS = 2048, POOL = N * N * 2
  const prev = new Int32Array(N * N), gone = new Int32Array(N * N), stamp = new Int32Array(N * N), done = new Int32Array(N * N)
  const drawer = new Int32Array(DRAWERS), slip = new Int32Array(POOL), under = new Int32Array(POOL)
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1]
  let round = 0
  /** cells between two, a straight step counted 2 and a slanting one 3 */
  const apart = (x: number, z: number, x1: number, z1: number) => { const p = Math.abs(x - x1), q = Math.abs(z - z1); return p > q ? 2 * p + q : 2 * q + p }
  /** the spot itself, or the nearest free one when somebody has built on it */
  function nigh(x: number, z: number) {
    const c = cell(x, z)
    if (free(c)) return c
    let best = c, bd = Infinity
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const px = x + i * CELL, pz = z + j * CELL, n = cell(px, pz), q = Math.hypot(w.grid.wx(n % N) - x, w.grid.wz((n / N) | 0) - z)
      if (q < bd && free(n)) { bd = q; best = n }
    }
    return best
  }
  /** The way round whatever stands between, cell by cell; as near as it gets when the goal cannot be reached. True when it leads there. */
  function route(m: Walker, d: Gait, tx: number, tz: number): boolean {
    if (ways.left <= 0) { d.routeT = 0.12; return true }
    ways.left--
    if (away(m.x, m.z) || away(tx, tz)) { d.path.length = 0; d.routeT = 0.8; return true }
    const from = cell(m.x, m.z), to = nigh(tx, tz), gx = to % N, gz = (to / N) | 0
    let best = from, bd = apart(from % N, (from / N) | 0, gx, gz), pool = 1, seen = 0
    const most = 1200 + bd * 25
    round++; drawer.fill(-1)
    stamp[from] = round; gone[from] = 0; prev[from] = -1; slip[0] = from; under[0] = -1; drawer[Math.min(bd, DRAWERS - 1)] = 0
    for (let f = Math.min(bd, DRAWERS - 1); f < DRAWERS;) {
      const q = drawer[f]
      if (q < 0) { f++; continue }
      drawer[f] = under[q]
      const c = slip[q], x = c % N, z = (c / N) | 0
      if (done[c] === round) continue
      done[c] = round
      const h = apart(x, z, gx, gz)
      if (h < bd) { bd = h; best = c }
      if (c === to || ++seen > most) break
      for (let i = 0; i < 8; i++) {
        const nx = x + DX[i], nz = z + DZ[i], n = nz * N + nx
        if (nx < 0 || nz < 0 || nx >= N || nz >= N || done[n] === round) continue
        const g = gone[c] + (i > 3 ? 3 : 2)
        if ((stamp[n] === round && gone[n] <= g) || !free(n) || (i > 3 && (!free(z * N + nx) || !free(nz * N + x)))) continue
        stamp[n] = round; gone[n] = g; prev[n] = c
        const e = g + apart(nx, nz, gx, gz)
        if (pool >= POOL || e >= DRAWERS) continue
        slip[pool] = n; under[pool] = drawer[e]; drawer[e] = pool++
      }
    }
    d.path.length = 0; d.pi = 0; d.px = tx; d.pz = tz
    for (let c = best; c >= 0 && c !== from; c = prev[c]) d.path.push(c)
    d.path.reverse()
    // no way there: not asked again at once
    d.lost = bd > 3
    d.routeT = d.lost ? 2.5 : 0.8
    return !d.lost
  }

  /**
   * One step toward a spot; true when within `near` of it. Straight on while nothing stands between, else by a way round.
   * What no map shows (a tree, a boulder) he passes on one side, then the other, each time a little wider. At the very
   * last he goes straight through: a general who is stuck behind a hut is worse than one seen squeezing past it.
   */
  function go(m: Walker, d: Gait, tx: number, tz: number, near: number, speed: number, dt: number): boolean {
    let dx = tx - m.x, dz = tz - m.z, l = Math.hypot(dx, dz)
    if (l <= near) { halt(m, dt); d.fail = 0; d.ghost = 0; d.detour = 0; d.lag = 0; d.lost = false; d.path.length = 0; return true }
    if (Math.hypot(tx - d.gx, tz - d.gz) > 3) { d.gx = tx; d.gz = tz; d.best = l; d.idle = 0; d.winT = Math.min(d.winT, 0.4) }

    // far behind and out of the player's sight he makes up for it unseen
    const { self } = s, unseen = Math.hypot(m.x - self.x, m.z - self.z) > SIGHT
    d.lag = unseen && l > SIGHT * 0.8 ? d.lag + dt : Math.max(0, d.lag - dt * 2)
    if (d.lag > 4) speed *= 2

    d.winT += dt; d.routeT -= dt
    if (d.winT >= 0.5) {
      const moved = Math.hypot(m.x - d.winX, m.z - d.winZ)
      if (d.path.length || l < d.best - 0.2) { d.best = l; d.idle = 0; if (d.detour <= 0 && moved > speed * d.winT * 0.5) d.fail = Math.max(0, d.fail - 1) } else d.idle += d.winT
      if (d.ghost <= 0 && d.routeT <= 0) {
        if (d.path.length ? Math.hypot(tx - d.px, tz - d.pz) > 5 : !clear(m.x, m.z, tx, tz, 24)) { if (!route(m, d, tx, tz)) d.fail++ } else if (!d.path.length) d.lost = false
      }
      if (d.ghost <= 0 && (moved < speed * d.winT * 0.35 || d.idle > 2.5)) {
        d.fail++; d.idle = 1; d.side = d.side > 0 ? -1 : 1
        d.detour = 0.4 + d.fail * 0.25
      }
      if (d.ghost <= 0 && (d.fail > 7 || (unseen && (d.fail > 3 || d.lag > 9)))) { d.ghost = 1; d.fail = 0; d.detour = 0; d.path.length = 0 }
      d.winT = 0; d.winX = m.x; d.winZ = m.z
    }

    if (d.path.length && d.ghost <= 0) {
      const { grid } = w, p = d.path
      // corners are cut as soon as the next one can be seen
      if (d.pi < p.length - 1 && clear(m.x, m.z, grid.wx(p[d.pi + 1] % N), grid.wz((p[d.pi + 1] / N) | 0), 30)) d.pi++
      dx = grid.wx(p[d.pi] % N) - m.x; dz = grid.wz((p[d.pi] / N) | 0) - m.z
      const q = Math.hypot(dx, dz)
      if (q < 0.4) { if (++d.pi >= p.length) p.length = 0; dx = tx - m.x; dz = tz - m.z } else l = q
    }
    let ux = dx / l, uz = dz / l
    if (d.detour > 0 && d.ghost <= 0) {
      d.detour -= dt
      const a = 1.45 * d.side, c = Math.cos(a), q = Math.sin(a), px = ux
      ux = ux * c + uz * q; uz = uz * c - px * q
    }
    const st = Math.min(speed * dt, l), ox = m.x, oz = m.z
    if (d.ghost > 0) {
      m.x += ux * st; m.z += uz * st
      d.ghost -= dt
      if (d.ghost <= 0 && !freeAt(m.x, m.z)) d.ghost = 0.1
    } else w.grid.walk(m, ux * st, uz * st, 0.5)
    const mx = m.x - ox, mz = m.z - oz, mv = Math.hypot(mx, mz)
    if (mv > st * 0.2) turn(m, Math.atan2(mx, mz), dt)
    m.speed = damp(m.speed, mv / dt, 14, dt)
    return false
  }
  /** For places to stand: near enough is good enough when a hut has been put on the very spot. He sets off again only when it has moved a little. */
  function settle(m: Walker, d: Gait, x: number, z: number, speed: number, dt: number, loose = 1.6): boolean {
    const l = Math.hypot(x - m.x, z - m.z)
    if (!d.going && l > loose) d.going = true
    if (d.going && (l < 0.35 || (l < 4.5 && d.fail >= 2) || go(m, d, x, z, 0.3, speed * clamp(l / 1.4, 0.45, 1), dt))) { d.going = false; d.fail = 0; d.detour = 0 }
    if (d.going) return false
    halt(m, dt)
    return true
  }

  return { go, settle, turn, halt, free, cell, freeAt, route, clear, away }
}
