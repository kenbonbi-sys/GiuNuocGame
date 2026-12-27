/**
 * The country beyond the river round Cổ Loa. Nothing of it is kept: every place is worked out from the map in core/viet.ts
 * and from noise, always the same, a piece at a time as somebody comes near. A piece is 32 units square.
 */
import { Rng, clamp, lerp, smooth } from '../../core/math.ts'
import { NODE } from '../core/data.ts'
import { BIOMES, CELL, HALF, type Biome, type NodeKind, type Wild } from '../core/types.ts'
import { BORDER, BOX, COAST, ISLETS, RANGES, RIVERS, type P2 } from '../core/viet.ts'

/** cells and units along one side of a piece */
export const CUT = 16, PIECE = CUT * CELL
const Q = CUT + 1
export const DEEP = -4, FORD = -0.32
/** ids of what grows out here begin with this; so many to a piece at most */
export const OUT_ID = 1_000_000, MOST = 40

// ------------------------------------------------------------------ noise, on whole numbers so that every machine agrees

export const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495) ^ Math.imul(s, 0x6c8e9cf5)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
/** -1..1 */
export const noise = (x: number, y: number, s: number) => {
  const ix = Math.floor(x), iy = Math.floor(y), a = x - ix, b = y - iy
  const p = a * a * a * (a * (a * 6 - 15) + 10), q = b * b * b * (b * (b * 6 - 15) + 10)
  return lerp(lerp(hash(ix, iy, s), hash(ix + 1, iy, s), p), lerp(hash(ix, iy + 1, s), hash(ix + 1, iy + 1, s), p), q) * 2 - 1
}
export const fbm = (x: number, y: number, s: number) => noise(x, y, s) * 0.6 + noise(x * 2.1 + 5.3, y * 2.1 - 1.7, s + 1) * 0.28 + noise(x * 4.3 - 2.9, y * 4.3 + 8.1, s + 2) * 0.12
const smin = (a: number, b: number, k: number) => { const t = clamp(0.5 + (0.5 * (b - a)) / k); return lerp(b, a, t) - k * t * (1 - t) }
export const bank = (d: number, rise: number) => (d > 0 ? d * rise : Math.max(DEEP, 0.22 * d - 0.055 * d * d))

// ------------------------------------------------------------------ how far it is to the sea and to the border

/** the two distances on a wide net, worked out once; between its knots they are even enough */
const NET = 32, NX = Math.ceil((BOX.x1 - BOX.x0) / NET) + 1, NZ = Math.ceil((BOX.z1 - BOX.z0) / NET) + 1
let sea: Float32Array | null = null, edge: Float32Array
function survey() {
  sea = new Float32Array(NX * NZ); edge = new Float32Array(NX * NZ)
  const ring = [...COAST, ...BORDER.slice(1)]
  const dist = (l: P2[], x: number, z: number) => {
    let b = 1e12
    for (let i = 1; i < l.length; i++) { const ax = l[i - 1][0], az = l[i - 1][1], ex = l[i][0] - ax, ez = l[i][1] - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)), dx = x - ax - ex * t, dz = z - az - ez * t, d = dx * dx + dz * dz; if (d < b) b = d }
    return Math.sqrt(b)
  }
  for (let j = 0; j < NZ; j++) {
    const z = BOX.z0 + j * NET, cuts: number[] = []
    for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; if (a[1] > z !== b[1] > z) cuts.push(a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) }
    for (let i = 0; i < NX; i++) {
      const x = BOX.x0 + i * NET, k = j * NX + i; let in_ = false
      for (const c of cuts) if (c > x) in_ = !in_
      const s = dist(COAST, x, z), e = dist(BORDER, x, z)
      // outside, whichever is nearer tells whether it is water or foreign land
      sea[k] = in_ || e < s - 1 ? s : -s; edge[k] = in_ || s <= e + 1 ? e : -e
    }
  }
}
const net = (f: Float32Array, x: number, z: number) => {
  const fx = clamp((x - BOX.x0) / NET, 0, NX - 1.001), fz = clamp((z - BOX.z0) / NET, 0, NZ - 1.001), i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * NX + i
  return lerp(lerp(f[k], f[k + 1], a), lerp(f[k + NX], f[k + NX + 1], a), b)
}

// ------------------------------------------------------------------ rivers and mountains near a place

interface Seg { ax: number; az: number; ex: number; ez: number; ll: number; /** half width at both ends; way from the source to its beginning; its length */ w0: number; w1: number; s: number; l: number; h: number; rock: boolean; flat: boolean; id: number }
const cut = (p: P2[], id: number, w0: number, w1: number, h = 0, rock = false, flat = false): Seg[] => {
  let s = 0
  const all = p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0)
  return p.slice(1).map((q, i) => { const ax = p[i][0], az = p[i][1], ex = q[0] - ax, ez = q[1] - az, l = Math.hypot(ex, ez), g = { ax, az, ex, ez, ll: l * l, w0: lerp(w0, w1, s / all), w1: lerp(w0, w1, (s + l) / all), s, l, h, rock, flat, id }; s += l; return g })
}
const STREAMS = RIVERS.flatMap((r, i) => cut(r.p, i, Math.max(3.4, r.w * 0.55), r.w)), RIDGES = RANGES.flatMap((r, i) => cut(r.p, i, r.w, r.w, r.h, !!r.rock, !!r.flat))
/** a river bends more than its line on the map: as far as this */
const BEND = 46
const reachOf = (g: Seg, x: number, z: number) => { const t = clamp(((x - g.ax) * g.ex + (z - g.az) * g.ez) / g.ll), dx = x - g.ax - g.ex * t, dz = z - g.az - g.ez * t; return Math.sqrt(dx * dx + dz * dz) }
/** those that matter within a square of 256: looked for once a square */
const near = new Map<number, { rivers: Seg[]; hills: Seg[] }>()
const around = (x: number, z: number) => {
  const i = Math.floor(x / 256), j = Math.floor(z / 256), k = (i + 64) * 1024 + j + 64
  let v = near.get(k)
  if (!v) {
    const mx = (i + 0.5) * 256, mz = (j + 0.5) * 256, R = 182 + BEND
    v = { rivers: STREAMS.filter(g => reachOf(g, mx, mz) < R + 60), hills: RIDGES.filter(g => reachOf(g, mx, mz) < R + g.w0 * 1.5) }
    near.set(k, v)
  }
  return v
}

/** what the ground is like at a place: filled by `probe` */
const G = { y: 0, hill: 0, river: 0, sea: 0, edge: 0, flat: 0 }
/** how far apart the shallows of a river lie, and half their length */
const SHALLOW = 96

/** how far inland on the nearest island, negative in the water; very negative far from all of them */
const island = (x: number, z: number) => {
  let best = -1e9
  for (const q of ISLETS) {
    const dx = x - q.x, dz = z - q.z, far = q.rx > q.rz ? q.rx : q.rz
    if (dx > far + 40 || dx < -far - 40 || dz > far + 40 || dz < -far - 40) continue
    const c = Math.cos(q.turn), s = Math.sin(q.turn), u = (dx * c + dz * s) / q.rx, v = (dz * c - dx * s) / q.rz
    const d = (1 - Math.hypot(u, v)) * Math.min(q.rx, q.rz) + Math.min(6, q.rz * 0.2) * noise(x / 15, z / 15, 81)
    if (d > best) best = d
  }
  return best
}

function probe(x: number, z: number) {
  if (!sea) survey()
  // the lines on the map are straight; the country is not
  const wx = x + 34 * noise(x / 128, z / 128, 11) + 11 * noise(x / 37, z / 37, 12), wz = z + 34 * noise(x / 128, z / 128, 13) + 11 * noise(x / 37, z / 37, 14)
  let c = net(sea!, wx, wz)
  if (c < 0) c = Math.max(c, island(x, z))
  const e = net(edge, wx, wz), { rivers, hills } = around(x, z)
  let y = 1.75 + 1.05 * fbm(x / 44, z / 44, 21) + clamp((c - 60) * 0.004, 0, 2.2)
  // ---- mountains: a broad swell with ridges and shelves, or towers of stone
  let m = 0, flat = 0
  for (const g of hills) {
    const d = reachOf(g, wx, wz) / g.w0
    if (d > 1.35) continue
    const k = smooth(1.3, 0.12, d + 0.22 * noise(x / 60, z / 60, 31 + g.id))
    if (g.rock) { const t = noise(x / 17, z / 17, 33) * 0.7 + noise(x / 8.5, z / 8.5, 34) * 0.3; m = Math.max(m, g.h * smooth(0.22, 0.44, t) * k + 1.2 * k) }
    else if (g.flat) { m = Math.max(m, g.h * smooth(0, 0.55, k) * (0.86 + 0.2 * fbm(x / 52, z / 52, 35))); flat = Math.max(flat, k) }
    else { const r = 1 - Math.abs(noise(x / 58, z / 58, 36)), q = r * r * 0.72 + 0.34 + 0.2 * noise(x / 21, z / 21, 37); m = Math.max(m, g.h * k * clamp(q, 0.12, 1.15)) }
  }
  if (m > 0.3) { const step = 3.4, t = m / step, f = t - Math.floor(t); m = lerp(m, (Math.floor(t) + smooth(0.3, 1, f)) * step, 0.5) }
  y += m
  // ---- rivers, with a shallow every so often, or nobody would get across
  let r = 1e9, ford = 0, lie = 0
  for (const g of rivers) {
    const px = wx - g.ax, pz = wz - g.az, t = clamp((px * g.ex + pz * g.ez) / g.ll), dx = px - g.ex * t, dz = pz - g.ez * t, d = Math.sqrt(dx * dx + dz * dz) - lerp(g.w0, g.w1, t)
    if (d < r) { r = d; const s = (g.s + g.l * t + g.id * 57) / SHALLOW; ford = smooth(11, 6, Math.abs(s - Math.round(s)) * SHALLOW); lie = lerp(g.w0, g.w1, t) }
  }
  r += 1.1 * noise(x / 8, z / 8, 41)
  // it has cut its valley through the hills
  if (r < 60) { const v = smooth(3, 46, r); y = lerp(Math.min(y, 1.5 + 0.5 * noise(x / 23, z / 23, 42)), y, v); m *= v }
  const rise = 0.15 + 0.03 * Math.min(m, 8)
  if (r < 20) { y = smin(y, bank(r, rise), 1.2); if (ford > 0 && r < 3) y = lerp(y, Math.max(y, FORD + 0.1 * noise(x / 5, z / 5, 43)), ford) }
  // ---- the coast, and the wall of mountains along the border
  if (c < 60) y = smin(y, bank(c + 3 * noise(x / 13, z / 13, 44), 0.11 + 0.02 * Math.min(m, 6)), 1.4)
  if (e < 14 && c > 6) y += 26 * smooth(8, -26, e + 7 * noise(x / 15, z / 15, 45))
  G.y = Math.max(DEEP, y); G.hill = m; G.river = r; G.sea = c; G.edge = e; G.flat = flat
  return G
}

/** the same for the chart, from far above: how high, of what kind; `out`: beyond the border */
export const sketch = (x: number, z: number) => { const g = probe(x, z), S = { y: g.y, kind: 'dong' as Biome, out: g.edge < -6 && g.sea > 0 }; S.kind = kindOf(x, z, g.y, g.hill > 9 ? 0.4 : 0.1, g.hill, g.river, g.sea, g.flat); return S }

// ------------------------------------------------------------------ pieces

export interface Piece {
  i: number; j: number
  /** heights at the corners of its cells, and what grows on each cell */
  h: Float32Array; biome: Uint8Array
}
const num = Object.fromEntries(BIOMES.map((b, i) => [b, i])) as Record<Biome, number>

/** `inner` answers for the square of Cổ Loa, which is made in another way */
export interface World3 { piece(i: number, j: number): Piece; y(x: number, z: number): number; slope(x: number, z: number): number; biomeAt(x: number, z: number): Biome; wilds(i: number, j: number): Wild[]; /** pieces made so far, for the tools */ made(): number }

export function makeWorld(inner: { y(x: number, z: number): number; biomeAt(x: number, z: number): Biome }, doors: number[]): World3 {
  const all = new Map<number, Piece>(), KEEP = 420
  const key = (i: number, j: number) => (i + 512) * 1024 + j + 512
  let count = 0

  /** how high it is out here, and round the river the way into the country */
  const high = (x: number, z: number) => {
    const g = probe(x, z), d = Math.max(Math.abs(x), Math.abs(z)) - HALF
    if (d > 40) return g.y
    const near_ = inner.y(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF)), k = smooth(5, 25, d + 5 * noise(x / 19, z / 19, 51))
    let y = lerp(near_, Math.max(g.y, 0.9), k)
    // the shallows that lead out begin inside, see land.ts
    const a = Math.atan2(z, x)
    for (const q of doors) { let o = Math.abs(a - q); if (o > Math.PI) o = Math.PI * 2 - o; let w = o * Math.hypot(x, z); w += 1.6 * noise(x / 9, z / 9, 71); if (w < 9) y = lerp(y, Math.max(y, 0.42 + 0.22 * noise(x / 6, z / 6, 72)), smooth(8.5, 4, w)) }
    return y
  }

  const piece = (i: number, j: number) => {
    const k = key(i, j)
    let p = all.get(k)
    if (p) return p
    count++
    const h = new Float32Array(Q * Q), biome = new Uint8Array(CUT * CUT), x0 = i * PIECE, z0 = j * PIECE
    const home = x0 >= -HALF && z0 >= -HALF && x0 < HALF && z0 < HALF
    if (home) {
      for (let b = 0; b < Q; b++) for (let a = 0; a < Q; a++) h[b * Q + a] = inner.y(x0 + a * CELL, z0 + b * CELL)
      for (let b = 0; b < CUT; b++) for (let a = 0; a < CUT; a++) biome[b * CUT + a] = num[inner.biomeAt(x0 + a * CELL + 1, z0 + b * CELL + 1)]
    } else {
      const M = Q + 4, t = new Float32Array(M * M)
      for (let b = 0; b < M; b++) for (let a = 0; a < M; a++) t[b * M + a] = high(x0 + (a - 2) * CELL, z0 + (b - 2) * CELL)
      // a grid this coarse shows every kink: what is too sharp is rounded, the same from both sides of a seam
      for (let b = 0; b < Q; b++) for (let a = 0; a < Q; a++) {
        const c = (b + 2) * M + a + 2, avg = (t[c - 1] + t[c + 1] + t[c - M] + t[c + M]) / 4, x = x0 + a * CELL, z = z0 + b * CELL
        // on the seam with Cổ Loa its own heights hold
        h[b * Q + a] = Math.abs(x) <= HALF && Math.abs(z) <= HALF ? inner.y(x, z) : lerp(t[c], avg, clamp(Math.abs(t[c] - avg) * 1.6, 0.1, 0.75))
      }
      for (let b = 0; b < CUT; b++) for (let a = 0; a < CUT; a++) {
        const x = x0 + a * CELL + 1, z = z0 + b * CELL + 1, g = probe(x, z), q = b * Q + a, y = (h[q] + h[q + 1] + h[q + Q] + h[q + Q + 1]) / 4
        const steep = Math.hypot(h[q + 1] - h[q] + h[q + Q + 1] - h[q + Q], h[q + Q] - h[q] + h[q + Q + 1] - h[q + 1]) / (2 * CELL)
        biome[b * CUT + a] = num[kindOf(x, z, y, steep, g.hill, g.river, g.sea, g.flat)]
      }
    }
    p = { i, j, h, biome }
    all.set(k, p)
    // the oldest are forgotten; they can always be made again
    if (all.size > KEEP) for (const q of all.keys()) { all.delete(q); if (all.size <= KEEP - 60) break }
    return p
  }

  let li = 1e9, lj = 1e9, last!: Piece
  const find = (i: number, j: number) => { if (i !== li || j !== lj) { last = piece(i, j); li = i; lj = j } return last }
  const y = (x: number, z: number) => {
    const i = Math.floor(x / PIECE), j = Math.floor(z / PIECE), { h } = find(i, j), fx = (x - i * PIECE) / CELL, fz = (z - j * PIECE) / CELL, a = Math.min(CUT - 1, fx | 0), b = Math.min(CUT - 1, fz | 0), u = fx - a, v = fz - b, k = b * Q + a
    const p = h[k] + (h[k + 1] - h[k]) * u
    return p + (h[k + Q] + (h[k + Q + 1] - h[k + Q]) * u - p) * v
  }
  const slope = (x: number, z: number) => {
    const i = Math.floor(x / PIECE), j = Math.floor(z / PIECE), { h } = find(i, j), fx = (x - i * PIECE) / CELL, fz = (z - j * PIECE) / CELL, a = Math.min(CUT - 1, fx | 0), b = Math.min(CUT - 1, fz | 0), u = fx - a, v = fz - b, k = b * Q + a
    const p = h[k], q = h[k + 1], r = h[k + Q], s = h[k + Q + 1], gx = (q - p) * (1 - v) + (s - r) * v, gz = (r - p) * (1 - u) + (s - q) * u
    return Math.sqrt(gx * gx + gz * gz) / CELL
  }
  const biomeAt = (x: number, z: number) => { const i = Math.floor(x / PIECE), j = Math.floor(z / PIECE), p = find(i, j); return BIOMES[p.biome[Math.min(CUT - 1, ((z - j * PIECE) / CELL) | 0) * CUT + Math.min(CUT - 1, ((x - i * PIECE) / CELL) | 0)]] }

  const wilds = (i: number, j: number): Wild[] => {
    const x0 = i * PIECE, z0 = j * PIECE, out: Wild[] = []
    if (x0 >= -HALF && z0 >= -HALF && x0 < HALF && z0 < HALF) return out
    const rng = new Rng((Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0), base = OUT_ID + key(i, j) * MOST
    const put = (kind: NodeKind, x: number, z: number) => {
      const big = NODE[kind].solid > 0, h = y(x, z)
      // whoever stands near the rim of a piece would stand in the way of the next one
      if (out.length >= MOST || x < x0 + 0.9 || z < z0 + 0.9 || x > x0 + PIECE - 0.9 || z > z0 + PIECE - 0.9 || h < (kind === 'luaMa' ? 0.12 : 0.4) || slope(x, z) > (big ? 0.45 : 0.38)) return
      for (const o of out) { const d = ROOMY[kind] + ROOMY[o.kind]; if ((o.x - x) ** 2 + (o.z - z) ** 2 < d * d) return }
      out.push({ id: base + out.length, kind, x, z, yaw: rng.range(-Math.PI, Math.PI), variant: rng.int(0, 3), left: NODE[kind].n, max: NODE[kind].n, hitT: 9, back: 0 })
    }
    for (let k = 0; k < 9; k++) {
      const x = x0 + rng.range(2, PIECE - 2), z = z0 + rng.range(2, PIECE - 2), b = biomeAt(x, z), list = GROWS[b]
      if (!list) continue
      let q = rng.next(), t = 0
      while (t < list.length - 1 && (q -= list[t][1]) > 0) t++
      const [kind, , n, wide] = list[t]
      for (let c = rng.int(1, n); c > 0; c--) { const a = rng.range(0, 6.283), r = wide * Math.sqrt(rng.next()), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (px > x0 && pz > z0 && px < x0 + PIECE && pz < z0 + PIECE && biomeAt(px, pz) === b) put(kind, px, pz) }
    }
    return out
  }
  return { piece, y, slope, biomeAt, wilds, made: () => count }
}

/** what a place is, from how it lies */
function kindOf(x: number, z: number, y: number, steep: number, hill: number, river: number, sea: number, flat: number): Biome {
  const n = fbm(x / 47, z / 47, 61), f = fbm(x / 33, z / 33, 62)
  if (y < 0) return 'nuoc'
  if ((sea < 15 + 5 * n || river < 4.5) && y < 1.3 && steep < 0.33) return 'bai'
  // the wide wet plains of the south, and pools anywhere
  const south = smooth(5300, 5900, z)
  if (y < 1.6 && n + south * 0.5 > 0.42) return 'dam'
  if (steep > 0.5 || (hill > 1.4 && steep > 0.3 && f < -0.05) || (hill > 1.4 && f < -0.3)) return 'doi'
  // the mountains are green to the top, the plains open
  const wood = 0.16 - (hill > 1.4 && !flat ? 0.4 : 0) - (flat > 0.4 ? 0.1 : 0)
  if (f > wood + 0.06) return n > 0.12 && hill < 7 ? 'tre' : 'rung'
  return 'dong'
}

const ROOMY: Record<NodeKind, number> = { canh: 0.85, cuoi: 0.85, tranh: 0.95, luaMa: 0.95, tre: 1.75, cay: 1.4, lim: 2, da: 1.9, dong: 2, sat: 2 }
/** what grows where: kind, its share, how many together, how wide they stand */
const GROWS: Partial<Record<Biome, [NodeKind, number, number, number][]>> = {
  dong: [['tranh', 0.42, 6, 4.2], ['luaMa', 0.16, 5, 4], ['canh', 0.12, 2, 4], ['cuoi', 0.12, 2, 3], ['cay', 0.1, 2, 3], ['da', 0.08, 2, 3]],
  rung: [['cay', 0.66, 8, 8], ['lim', 0.1, 3, 6], ['canh', 0.16, 3, 5], ['da', 0.08, 2, 3]],
  tre: [['tre', 0.74, 7, 7], ['canh', 0.14, 2, 4], ['cuoi', 0.12, 2, 3]],
  doi: [['da', 0.36, 3, 4.5], ['dong', 0.16, 3, 4], ['sat', 0.14, 3, 4], ['cay', 0.2, 3, 5], ['cuoi', 0.14, 3, 4]],
  bai: [['cuoi', 0.6, 3, 4], ['luaMa', 0.4, 4, 4]], dam: [['luaMa', 0.8, 7, 5], ['tranh', 0.2, 4, 4]],
}
