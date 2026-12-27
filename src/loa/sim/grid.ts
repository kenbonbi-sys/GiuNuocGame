/**
 * What stands on which cell, where men can walk, and the way to the heart.
 *
 * The way is one field for everybody: the cost of getting to the heart from each of the 128 x 128 cells. It is worked
 * out from the heart outward, cheapest cell first, as Dijkstra does; but a cell takes its cost from both its nearer
 * neighbours at once (the "fast marching" step), so that directions are not bent to eighths of a circle and a crowd
 * spreads and gathers like water. Two solid cells that touch at a corner are tight, and nobody cuts a solid corner.
 *
 * A wall can be gone through, at the price of breaking it. So an opening draws them, a gate draws them if there is no
 * opening, and a sealed ring is attacked where it is weakest for the way it lies.
 */
import { clamp } from '../../core/math.ts'
import { NODE, WORK } from '../core/data.ts'
import { CELL, HALF, N, type Grid, type Wild, type Work, type WorkKind, type World } from '../core/types.ts'
import { WADE } from './land.ts'
import { isOut } from './roam.ts'
import { postNear } from './roads.ts'
import { THICK, fortSpot, whyNoFort } from './forts.ts'

/**
 * How many points of a wall weigh as much as one cell of walking: new bamboo is worth a way round of 75 steps, rammed
 * earth more than round any citadel. The lower, the longer the way round they will accept.
 */
export const BREAK = 3
/** a gate looks this much weaker than a wall of the same health, so that a closed ring is attacked at its gates and the player can choose where */
export const GATE = 0.12
/** cells per step for the three parts of the work, so that no step takes long; counted and not timed, so that a game repeats exactly */
const MARCH = 3600, POINT = 5500
/** water too deep and cliffs: no way, but whoever got in there finds out again */
const NEVER = 90
const C = N * N, FAR = 1e9
/** half the side of what is solid of the heart, by level: at first only a fire, later a hall */
const HEARTH = [1.7, 4.4, 4.7, 5, 5]
/**
 * The heart sits on a corner of the grid. Its hall is five cells wide: six are kept free of other buildings, and four of
 * them are solid, so that foes get near enough to strike at it.
 */
const H0 = N / 2 - 3, H1 = N / 2 + 3, S0 = N / 2 - 2, S1 = N / 2 + 2
const within = (c: number, a: number, b: number) => c % N >= a && c % N < b && ((c / N) | 0) >= a && ((c / N) | 0) < b

export interface Ways extends Grid {
  /** work the whole field out now, in one go: for tests and right after loading */
  settle(): void
  /** cells of walking to the heart, with walls counted at their price */
  toll(x: number, z: number): number
}

export function makeGrid(w: World): Ways {
  const { land } = w
  const at = new Int32Array(C).fill(-1)
  const cx = (x: number) => clamp(Math.floor((x + HALF) / CELL), 0, N - 1), cz = cx
  const wx = (c: number) => (c + 0.5) * CELL - HALF, wz = wx

  // ------------------------------------------------------------------ what never changes: the ground
  /** 1: too deep or too steep */
  const rock = new Uint8Array(C)
  const ground = new Float32Array(C)
  for (let c = 0; c < C; c++) {
    const x = wx(c % N), z = wz((c / N) | 0), y = land.y(x, z), edge = c % N === 0 || c % N === N - 1 || c < N || c >= C - N
    rock[c] = edge || !land.open(x, z) ? 1 : 0
    // soft swells count for nothing: they would only gather everybody on one line
    ground[c] = rock[c] ? NEVER : 1 + Math.max(0, land.slope(x, z) - 0.13) * 3 + (y < 0 ? 0.5 - y * 0.5 : 0)
  }

  // ------------------------------------------------------------------ what stands
  const works = new Map<number, { b: Work; cells: number[]; /** health the field knows */ hp: number }>()
  /** 1: stops foes. Followed at once; the field comes a moment later */
  const solid = new Uint8Array(C)
  /** 1: stops friends: as above without gates; the heart is a box of its own */
  const fence = new Uint8Array(C)
  /** solid or rock, and how many such cells lie round about: 0 = the quick way through `flow` */
  const shut = Uint8Array.from(rock), rough = new Uint8Array(C)
  let heart: Work | null = null, dirty = false
  for (let c = N + 1; c < C - N - 1; c++) for (let j = -N; j <= N; j += N) for (let i = -1; i <= 1; i++) rough[c] += rock[c + j + i]
  for (let i = 0; i < N; i++) rough[i] = rough[C - 1 - i] = rough[i * N] = rough[i * N + N - 1] = 9

  const setShut = (c: number, on: number) => {
    solid[c] = on
    const v = on | rock[c], d = v - shut[c]
    if (!d) return
    shut[c] = v
    const x = c % N, z = (c / N) | 0
    for (let j = Math.max(0, z - 1); j <= Math.min(N - 1, z + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(N - 1, x + 1); i++) rough[j * N + i] += d
  }

  const snap = (v: number, n: number) => (n % 2 ? Math.floor(v / CELL) * CELL + CELL / 2 : Math.round(v / CELL) * CELL)
  const cover: Grid['cover'] = (kind, x, z, turn) => {
    const cells: number[] = []
    // an outpost stands beyond the grid and covers none of it
    if (kind === 'don') return { x: fortSpot(x), z: fortSpot(z), cells }
    let x0 = H0, z0 = H0, nx = H1 - H0, nz = nx
    if (kind === 'loi') x = z = 0
    else {
      const { w: a, d: b } = WORK[kind]
      nx = turn % 2 ? b : a; nz = turn % 2 ? a : b
      x = snap(x, nx); z = snap(z, nz)
      x0 = Math.round((x + HALF) / CELL - nx / 2); z0 = Math.round((z + HALF) / CELL - nz / 2)
    }
    for (let j = z0; j < z0 + nz; j++) for (let i = x0; i < x0 + nx; i++) if (i >= 0 && j >= 0 && i < N && j < N) cells.push(j * N + i)
    return { x, z, cells }
  }

  const put = (b: Work) => {
    if (works.has(b.id)) clear(b)
    const all = cover(b.kind, b.x, b.z, b.turn).cells, e = { b, cells: b.kind === 'loi' ? all.filter(c => within(c, S0, S1)) : all, hp: b.hp }
    works.set(b.id, e)
    for (const c of e.cells) at[c] = b.id
    if (b.kind === 'loi') heart = b
    if (!WORK[b.kind].flat) for (const c of e.cells) { setShut(c, 1); fence[c] = b.kind === 'cong' || b === heart ? 0 : 1 }
    dirty = true
  }
  const clear = (b: Work) => {
    const e = works.get(b.id)
    if (!e) return
    works.delete(b.id)
    for (const c of e.cells) if (at[c] === b.id) { at[c] = -1; setShut(c, 0); fence[c] = 0 }
    if (heart === b) heart = null
    dirty = true
  }

  // ------------------------------------------------------------------ trees and boulders, by cell
  let wilds: Wild[] | null = null
  const head = new Int32Array(C).fill(-1)
  /** those out in the country, where nobody builds: too few at a time to be sorted */
  let trunks: Wild[] = []
  let next = new Int32Array(0), stood = new Uint8Array(0)
  const index = () => {
    if (w.s.wilds === wilds && stood.length === wilds.length) return
    wilds = w.s.wilds; trunks = []; head.fill(-1); next = new Int32Array(wilds.length)
    // those of Cổ Loa always come first and in the same order: what the field knows of them still holds when the country round about changes
    const knew = stood
    stood = new Uint8Array(wilds.length); stood.set(knew.subarray(0, Math.min(knew.length, stood.length)))
    for (let i = 0; i < wilds.length; i++) { const n = wilds[i]; next[i] = -1; if (!NODE[n.kind].solid) continue; if (isOut(n)) { trunks.push(n); continue } const c = cz(n.z) * N + cx(n.x); next[i] = head[c]; head[c] = i }
  }

  const fits: Grid['fits'] = (kind, x, z, turn) => {
    if (kind === 'loi' && (Math.abs(x) > CELL || Math.abs(z) > CELL)) return false
    if (kind === 'don') return !whyNoFort(w, fortSpot(x), fortSpot(z))
    index()
    const i = WORK[kind], { x: mx, z: mz, cells } = cover(kind, x, z, turn), heartly = kind === 'loi'
    const nx = heartly ? 6 : turn % 2 ? i.d : i.w, nz = heartly ? 6 : turn % 2 ? i.w : i.d, hx = nx * CELL / 2, hz = nz * CELL / 2
    if (cells.length < nx * nz) return false
    let lo = 1e9, hi = -1e9
    for (const c of cells) {
      if (at[c] >= 0 || rock[c] || (!heartly && within(c, H0, H1))) return false
      const k = ((c / N) | 0) * (N + 1) + (c % N), h = land.h
      lo = Math.min(lo, h[k], h[k + 1], h[k + N + 1], h[k + N + 2]); hi = Math.max(hi, h[k], h[k + 1], h[k + N + 1], h[k + N + 2])
    }
    // walls and flat traps follow the ground, a gate a little, all else wants it level
    if (lo < 0.35 || (!(i.line || kind === 'hoDau') && hi - lo > (kind === 'cong' ? 1.7 : 1.1))) return false
    const off = (px: number, pz: number) => Math.hypot(Math.max(0, Math.abs(px - mx) - hx), Math.max(0, Math.abs(pz - mz) - hz))
    // only wild things whose cell is near can reach in here
    const x0 = Math.max(0, cx(mx - hx) - 1), x1 = Math.min(N - 1, cx(mx + hx) + 1), z0 = Math.max(0, cz(mz - hz) - 1), z1 = Math.min(N - 1, cz(mz + hz) + 1)
    for (let j = z0; j <= z1; j++) for (let k = x0; k <= x1; k++) for (let q = head[j * N + k]; q >= 0; q = next[q]) { const n = wilds![q]; if (n.left > 0 && off(n.x, n.z) < NODE[n.kind].solid * 0.8) return false }
    // the landings stay free, and so do the fires of those we have not won over yet
    for (const g of land.gates) if (off(g.x, g.z) < 8) return false
    for (const c of land.camps) if (off(c.x, c.z) < 2) { const m = w.s.mates.find(m => m.id === c.hero); if (!m || m.state === 'xa' || m.state === 'gap') return false }
    if (i.flat) return true
    // Nobody inside. For a mere palisade our own people step aside (the town sees to that), or every line would have gaps.
    if (!i.line && kind !== 'cong') {
      for (const { self: p } of w.crew) if (!p.gone && !p.down && off(p.x, p.z) <= 0) return false
      for (const m of w.s.mates) if (m.state === 'theo' && off(m.x, m.z) <= 0) return false
    }
    const f = w.s.foes
    if (f?.n && w.army) { let in_ = false; w.army.each(mx, mz, Math.hypot(hx, hz) + 0.3, r => (in_ = off(f.x[r], f.z[r]) < 0.2)); if (in_) return false }
    return true
  }

  // ------------------------------------------------------------------ the field: one in use, one in the making
  let T = new Float32Array(C), dirX = new Float32Array(C), dirZ = new Float32Array(C), hit = new Int32Array(C)
  let T2 = new Float32Array(C), dirX2 = new Float32Array(C), dirZ2 = new Float32Array(C), hit2 = new Int32Array(C)
  const cost = new Float32Array(C), hard = new Uint8Array(C), done = new Uint8Array(C)
  // a heap; every cell comes in at most once from each side
  const key = new Float32Array(C * 4 + 64), val = new Int32Array(C * 4 + 64)
  let size = 0, stage: 'still' | 'march' | 'point' = 'still', cursor = 0, beat = 0

  const push = (k: number, v: number) => {
    let i = size++
    while (i > 0) { const p = (i - 1) >> 1; if (key[p] <= k) break; key[i] = key[p]; val[i] = val[p]; i = p }
    key[i] = k; val[i] = v
  }
  const pop = () => {
    const top = val[0], k = key[--size], v = val[size]
    let i = 0
    for (;;) { let q = i * 2 + 1; if (q >= size) break; if (q + 1 < size && key[q + 1] < key[q]) q++; if (key[q] >= k) break; key[i] = key[q]; val[i] = val[q]; i = q }
    key[i] = k; val[i] = v
    return top
  }

  /** puts down what everything costs just now */
  const begin = () => {
    index(); dirty = false; stage = 'march'; size = 0
    cost.set(ground); hard.set(rock); done.fill(0); T2.fill(FAR)
    for (let i = 0; i < wilds!.length; i++) { const n = wilds![i], r = NODE[n.kind].solid; if (!r || isOut(n)) continue; stood[i] = n.left > 0 ? 1 : 0; if (stood[i]) { const c = cz(n.z) * N + cx(n.x); if (!hard[c]) cost[c] += r > 1 ? 2.2 : 1 } }
    for (const e of works.values()) {
      const { b } = e, flat = WORK[b.kind].flat
      e.hp = b.hp
      if (b.kind === 'loi') continue
      const v = flat ? (b.kind === 'chong' ? 1.4 : 0.2) : 1 + (b.hp * (b.kind === 'cong' ? GATE : 1)) / BREAK
      for (const c of e.cells) { if (flat) cost[c] += v; else { cost[c] = v; hard[c] = 1 } }
    }
    for (let i = 0; i < N; i++) done[i] = done[C - 1 - i] = done[i * N] = done[i * N + N - 1] = 1
    // all begins at the heart, or at the empty middle where it will stand
    for (let j = S0; j < S1; j++) for (let i = S0; i < S1; i++) {
      const c = j * N + i
      if (!heart && !within(c, S0 + 1, S1 - 1)) continue
      if (heart) hard[c] = 1
      T2[c] = 0; push(0, c)
    }
  }

  const relax = (n: number) => {
    if (done[n]) return
    const F = cost[n], l = done[n - 1] ? T2[n - 1] : FAR, r = done[n + 1] ? T2[n + 1] : FAR, u = done[n - N] ? T2[n - N] : FAR, d = done[n + N] ? T2[n + N] : FAR
    let t: number
    if (hard[n]) t = Math.min(l, r, u, d) + F
    else {
      let a = FAR, b = FAR, s = FAR, sa = 0, sb = 0
      if (hard[n - 1]) s = l; else { a = l; sa = -1 }
      if (hard[n + 1]) { if (r < s) s = r } else if (r < a) { a = r; sa = 1 }
      if (hard[n - N]) { if (u < s) s = u } else { b = u; sb = -N }
      if (hard[n + N]) { if (d < s) s = d } else if (d < b) { b = d; sb = N }
      const e = a - b
      t = a < FAR && b < FAR && e < F && e > -F && !hard[n + sa + sb] ? (a + b + Math.sqrt(2 * F * F - e * e)) / 2 : Math.min(a, b) + F
      if (s + F < t) t = s + F
    }
    if (t < T2[n]) { T2[n] = t; push(t, n) }
  }
  const march = (most: number) => {
    while (most > 0 && size) {
      const c = pop()
      if (done[c]) continue
      done[c] = 1; most--
      relax(c - 1); relax(c + 1); relax(c - N); relax(c + N)
    }
    if (!size) { stage = 'point'; cursor = 0 }
  }

  /** from the costs to directions; `hit` is the solid cell they mean to go through next */
  const point = (most: number) => {
    const end = Math.min(C, cursor + most)
    for (let c = cursor; c < end; c++) {
      const x = c % N, z = (c / N) | 0
      hit2[c] = -1
      if (x === 0 || z === 0 || x === N - 1 || z === N - 1 || T2[c] === 0) {
        const px = wx(x), pz = wz(z), l = Math.hypot(px, pz)
        dirX2[c] = -px / l; dirZ2[c] = -pz / l; if (T2[c] === 0 && hard[c]) hit2[c] = c
        continue
      }
      const l = T2[c - 1], r = T2[c + 1], u = T2[c - N], d = T2[c + N], t = T2[c]
      let vx = 0, vz = 0
      if (hard[c]) {
        const m = Math.min(l, r, u, d), n = m === l ? c - 1 : m === r ? c + 1 : m === u ? c - N : c + N
        vx = n === c - 1 ? -1 : n === c + 1 ? 1 : 0; vz = vx ? 0 : n < c ? -1 : 1
        if (hard[n]) hit2[c] = n
      } else {
        let a = FAR, b = FAR, s = FAR, sa = 0, sb = 0, sn = -1
        if (hard[c - 1]) { s = l; sn = c - 1 } else { a = l; sa = -1 }
        if (hard[c + 1]) { if (r < s) { s = r; sn = c + 1 } } else if (r < a) { a = r; sa = 1 }
        if (hard[c - N]) { if (u < s) { s = u; sn = c - N } } else { b = u; sb = -N }
        if (hard[c + N]) { if (d < s) { s = d; sn = c + N } } else if (d < b) { b = d; sb = N }
        if (s <= a && s <= b) { hit2[c] = sn; vx = sn === c - 1 ? -1 : sn === c + 1 ? 1 : 0; vz = vx ? 0 : sn < c ? -1 : 1 }
        else if (a < t && b < t && !hard[c + sa + sb]) { vx = (t - a) * sa; vz = (t - b) * Math.sign(sb) }
        else if (a <= b) vx = sa
        else vz = Math.sign(sb)
      }
      const q = Math.hypot(vx, vz) || 1
      dirX2[c] = vx / q; dirZ2[c] = vz / q
    }
    cursor = end
    if (end < C) return
    stage = 'still'
    let f = T; T = T2; T2 = f; f = dirX; dirX = dirX2; dirX2 = f; f = dirZ; dirZ = dirZ2; dirZ2 = f
    const g = hit; hit = hit2; hit2 = g
  }

  /** has enough been battered down, mended, cut or grown for another way to be better? */
  const changed = () => {
    for (const e of works.values()) {
      if (WORK[e.b.kind].flat || e.b === heart) continue
      const by = Math.abs(e.hp - e.b.hp)
      if (by > e.hp * 0.25 && by > 12) return true
    }
    index()
    let n = 0
    for (let i = 0; i < stood.length; i++) if (NODE[wilds![i].kind].solid && !isOut(wilds![i]) && (wilds![i].left > 0 ? 1 : 0) !== stood[i] && ++n > 3) return true
    return false
  }

  const settle = () => { if (stage === 'still') begin(); while (stage !== 'still') { march(C); point(C) } if (dirty) { begin(); march(C); point(C) } }
  settle()

  // ------------------------------------------------------------------ friends on foot
  const put_ = { x: 0, z: 0 } // the point being moved: no new object for every step
  const TURN = [0.4, 0.8, 1.2].flatMap(a => [a, -a]).map(a => [Math.cos(a), Math.sin(a)] as const)

  /** one short step over the ground alone; along the shore or the foot of a cliff when it leads into it */
  const tread = (ax: number, az: number) => {
    const { x, z } = put_
    if (land.open(x + ax, z + az)) { put_.x += ax; put_.z += az; return }
    const free = land.open(x, z), y = free ? 0 : land.y(x, z)
    // in the deep already: anything that does not lead deeper still
    const may = (px: number, pz: number) => (free ? land.open(px, pz) : y < WADE ? land.y(px, pz) >= y : true)
    if (!free && may(x + ax, z + az)) { put_.x += ax; put_.z += az; return }
    for (const [c, s] of TURN) { const bx = (ax * c - az * s) * c, bz = (az * c + ax * s) * c; if (may(x + bx, z + bz)) { put_.x += bx; put_.z += bz; return } }
  }

  /** out of a building that went up around him, toward the nearest free ground */
  const squeeze = (r: number) => {
    const px = put_.x, pz = put_.z, i0 = cx(px), j0 = cz(pz)
    let best = 1e9, bx = px, bz = pz
    for (let j = Math.max(1, j0 - 4); j <= Math.min(N - 2, j0 + 4); j++) for (let i = Math.max(1, i0 - 4); i <= Math.min(N - 2, i0 + 4); i++) {
      if (fence[j * N + i] || rock[j * N + i]) continue
      const m = CELL / 2 - Math.min(r, CELL / 2 - 0.05), qx = clamp(px, wx(i) - m, wx(i) + m), qz = clamp(pz, wz(j) - m, wz(j) + m), d = Math.hypot(qx - px, qz - pz)
      if (d < best) { best = d; bx = qx; bz = qz }
    }
    const k = best < 1e9 && best > 0 ? Math.min(1, 0.35 / best) : 0
    put_.x += (bx - px) * k; put_.z += (bz - pz) * k
  }

  /** pushes a man of radius r out of houses, the nearest first, so that a row of cells feels like one smooth wall; false when he is right inside one */
  const clearOf = (r: number) => {
    for (let turn = 0; turn < 4; turn++) {
      let best = r * r - 1e-6, nx = 0, nz = 0, found = false
      const x = put_.x, z = put_.z, i0 = cx(x - r), i1 = cx(x + r), j0 = cz(z - r), j1 = cz(z + r)
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (!fence[j * N + i]) continue
        const qx = clamp(x, i * CELL - HALF, (i + 1) * CELL - HALF), qz = clamp(z, j * CELL - HALF, (j + 1) * CELL - HALF), d = (x - qx) ** 2 + (z - qz) ** 2
        if (d < best) { best = d; nx = qx; nz = qz; found = true }
      }
      if (heart) {
        const b = HEARTH[heart.level - 1] ?? 5, qx = clamp(x, -b, b), qz = clamp(z, -b, b), d = (x - qx) ** 2 + (z - qz) ** 2
        if (d < best) { best = d; nx = qx; nz = qz; found = true }
      }
      if (!found) return true
      const d = Math.sqrt(best)
      if (d > 1e-5) { put_.x = nx + ((x - nx) / d) * r; put_.z = nz + ((z - nz) / d) * r; continue }
      if (fence[cz(z) * N + cx(x)]) return false
      // the hall grew around him: straight out, a little at a time
      const b = (HEARTH[heart!.level - 1] ?? 5) + r, l = Math.max(Math.abs(x), Math.abs(z))
      if (l < 0.01) put_.z = 0.35
      else { const e = Math.min(b, l + 0.35) / l; put_.x = x * e; put_.z = z * e }
      return true
    }
    return true
  }

  const walk: Grid['walk'] = (p, dx, dz, r) => {
    const len = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(len / 0.35)), ax = dx / n, az = dz / n, short = len / n
    index()
    for (let k = 0; k < n; k++) {
      const ox = p.x, oz = p.z
      put_.x = ox; put_.z = oz
      if (fence[cz(oz) * N + cx(ox)]) { squeeze(r); p.x = put_.x; p.z = put_.z; continue }
      if (len > 0) tread(ax, az)
      if (!clearOf(r)) { put_.x = ox; put_.z = oz }
      let pushed = false
      // trunks and boulders are round: past them on the side he is on
      const past = (t: Wild) => { if (t.left > 0) round(t, NODE[t.kind].solid * 0.8) }
      const round = (t: { x: number; z: number }, wide: number) => {
        const R = r + wide, ex = put_.x - t.x, ez = put_.z - t.z, d = Math.hypot(ex, ez)
        if (d >= R) return
        pushed = true
        if (d < 0.01) { put_.x += R * 0.3; return }
        // no more than a short way at once: one that has just grown again must not throw anybody
        const o = Math.min(R - d, 0.35 + short)
        put_.x += (ex / d) * o; put_.z += (ez / d) * o
        if (len > 0) {
          const into = -(ax * ex + az * ez) / (d * short)
          if (into > 0.75) { const side = ax * ez - az * ex >= 0 ? 1 : -1, m = short * 0.7; put_.x += (-az / short) * side * m; put_.z += (ax / short) * side * m }
        }
      }
      const i0 = cx(put_.x), j0 = cz(put_.z)
      for (let j = Math.max(0, j0 - 1); j <= Math.min(N - 1, j0 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(N - 1, i0 + 1); i++) for (let q = head[j * N + i]; q >= 0; q = next[q]) past(wilds![q])
      if (Math.abs(ox) > HALF - 4 || Math.abs(oz) > HALF - 4) for (const t of trunks) if (Math.abs(t.x - ox) < 4 && Math.abs(t.z - oz) < 4) past(t)
      for (const L of w.s.lairs) if (Math.abs(L.x - ox) < 16 && Math.abs(L.z - oz) < 16) for (const q of L.props) if (q.what !== 'moDat') round(q, q.r)
      if (Math.abs(ox) > HALF || Math.abs(oz) > HALF) { const q = postNear(ox, oz); if (q) round(q, 1.7); for (const b of w.s.works) if (b.kind === 'don' && Math.abs(b.x - ox) < 9 && Math.abs(b.z - oz) < 9) round(b, THICK) }
      // whatever pushed, it never pushes into a wall or into the river
      if (pushed && !clearOf(r)) continue
      if (fence[cz(put_.z) * N + cx(put_.x)] || (!land.open(put_.x, put_.z) && land.open(ox, oz))) continue
      p.x = put_.x; p.z = put_.z
    }
  }

  const ways: Ways = {
    at, cx, cz, wx, wz, cover, fits, put, clear, walk, settle,

    step() {
      beat++
      if (stage === 'still') {
        if (dirty || (beat % 12 === 0 && changed())) begin()
        return
      }
      if (stage === 'march') march(MARCH)
      else point(POINT)
    },

    toll: (x, z) => T[cz(z) * N + cx(x)],

    flow(x, z, out) {
      let fx = (x + HALF) / CELL, fz = (z + HALF) / CELL
      fx = fx > 1 ? (fx < N - 1.001 ? fx : N - 1.001) : 1; fz = fz > 1 ? (fz < N - 1.001 ? fz : N - 1.001) : 1
      const i = fx | 0, j = fz | 0, c = j * N + i, px = fx - i - 0.5, pz = fz - j - 0.5, h = hit[c]
      let vx = dirX[c], vz = dirZ[c]
      out.prey = -1
      if (h >= 0 && solid[h]) {
        // the next cell is what he means to break
        out.prey = at[h]; out.x = vx; out.z = vz
        if (h === c && x * x + z * z < 0.4) out.x = out.z = 0
        return
      }
      const sx = px < 0 ? -1 : 1, sz = pz < 0 ? -N : N, ax = px * sx, az = pz < 0 ? -pz : pz, a = c + sx, b = c + sz, d = b + sx
      if (!rough[c]) {
        const p = (1 - ax) * (1 - az), q = ax * (1 - az), r = (1 - ax) * az, s = ax * az
        vx = vx * p + dirX[a] * q + dirX[b] * r + dirX[d] * s
        vz = vz * p + dirZ[a] * q + dirZ[b] * r + dirZ[d] * s
      } else if (!shut[c]) {
        // beside walls and water only open cells have a say, and across a corner only if the corner is open
        const fa = shut[a], fb = shut[b], p = (1 - ax) * (1 - az), q = fa ? 0 : ax * (1 - az), r = fb ? 0 : (1 - ax) * az, s = fa || fb || shut[d] ? 0 : ax * az
        const ux = vx * p + dirX[a] * q + dirX[b] * r + dirX[d] * s, uz = vz * p + dirZ[a] * q + dirZ[b] * r + dirZ[d] * s
        let mx = ux, mz = uz
        // half a step from what is solid he slides along it instead of rubbing against it
        if (fa && ax > 0.25 && mx * sx > 0) mx = 0
        if (fb && az > 0.25 && mz * sz > 0) mz = 0
        if (!fa && !fb && shut[d] && ax > 0.25 && az > 0.25 && mx * sx > 0 && mz * sz > 0) { if (T[a] < T[b]) mz = 0; else mx = 0 }
        if (mx * mx + mz * mz > 0.004) { vx = mx; vz = mz }
        else {
          // straight against something the field does not know yet
          vx = ux; vz = uz
          if (fa && solid[a] && ux * sx > 0) out.prey = at[a]
          else if (fb && solid[b] && uz * sz > 0) out.prey = at[b]
        }
      }
      let l = vx * vx + vz * vz
      // where the ways part and cancel out, the cell's own is as good as any
      if (l < 0.01) { vx = dirX[c]; vz = dirZ[c]; l = vx * vx + vz * vz }
      if (x * x + z * z < 0.4 || l < 1e-6) { out.x = out.z = 0; return }
      l = 1 / Math.sqrt(l)
      out.x = vx * l; out.z = vz * l
    },

    clearWay(ax, az, bx, bz) {
      // From cell to cell along the line. What stands at either end is not in between; gates count as shut, for it is foes who ask
      let i = cx(ax), j = cz(az)
      const i1 = cx(bx), j1 = cz(bz), a = at[j * N + i], b = at[j1 * N + i1], dx = bx - ax, dz = bz - az, si = dx < 0 ? -1 : 1, sj = dz < 0 ? -1 : 1
      const tx = dx ? CELL / Math.abs(dx) : 1e9, tz = dz ? CELL / Math.abs(dz) : 1e9
      let ux = dx ? ((si > 0 ? (i + 1) * CELL - HALF - ax : ax - i * CELL + HALF)) / Math.abs(dx) : 1e9, uz = dz ? ((sj > 0 ? (j + 1) * CELL - HALF - az : az - j * CELL + HALF)) / Math.abs(dz) : 1e9
      for (let k = 0; k < N * 2; k++) {
        const c = j * N + i, id = at[c]
        if (rock[c] || (id >= 0 && id !== a && id !== b && solid[c])) return false
        if (i === i1 && j === j1) return true
        if (ux < uz) { i += si; ux += tx } else { j += sj; uz += tz }
        if (i < 0 || j < 0 || i >= N || j >= N) return true
      }
      return true
    },
  }
  return ways
}
