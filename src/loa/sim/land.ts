/**
 * The land round Loa Thành: a level place for the citadel in a loop of the Red River, meadows, bamboo, forest, stony
 * hills in the north, east and south-west, reeds, a coast all round. Made from a seed: the plan is composed by hand and
 * only leans, bends and mirrors, so every land has its three landings, its pass and its fords, and is still another one.
 *
 * North is -z. Below, `u` is x before mirroring, so that the plan is written once for both ways round.
 */
import { Rng, clamp, lerp, smooth } from '../../core/math.ts'
import { DEEP, FORD, fbm, makeWorld, noise } from './world.ts'
import { NODE } from '../core/data.ts'
import { HERO } from '../core/heroes.ts'
import { BIOMES, CELL, HALF, HEROES, N, type Biome, type Camp, type Gate, type HeroId, type Land, type NodeKind, type Wild } from '../core/types.ts'

/** deeper than this nobody wades, steeper than this nobody climbs */
export const WADE = -0.8, CLIFF = 0.85
/** the dikes that lead over the great river into the country, as directions from the heart: beside the landings, never through one, and clear of where the river itself comes in and goes out, or the enemy would find a way across it */
export const DIKES = [-Math.PI / 2 + 0.05, 0.5, Math.PI - 0.52, -0.74, -Math.PI + 0.74]
const M = N + 1

/** the smaller of two, with a round edge of size k */
const smin = (a: number, b: number, k: number) => { const t = clamp(0.5 + (0.5 * (b - a)) / k); return lerp(b, a, t) - k * t * (1 - t) }
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)

// ------------------------------------------------------------------ rivers

/** a river as short straight pieces: x, z, half width at each joint */
interface River { p: number[][]; fords: number[][]; depth: number }

function river(rng: Rng, knots: number[][], sway: number, fords: number[], depth: number): River {
  const k = knots.map(([x, z, w], i) => (i === 0 || i === knots.length - 1 ? [x, z, w] : [x + rng.range(-sway, sway), z + rng.range(-sway, sway), w]))
  const p: number[][] = []
  // Catmull-Rom through the knots, eight pieces to each
  for (let i = 0; i < k.length - 1; i++) {
    const a = k[Math.max(0, i - 1)], b = k[i], c = k[i + 1], d = k[Math.min(k.length - 1, i + 2)]
    for (let j = 0; j < 8; j++) {
      const t = j / 8, at = (q: number) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)
      p.push([at(0), at(1), lerp(b[2], c[2], t)])
    }
  }
  p.push(k[k.length - 1])
  // a ford lies on a joint; remember the way of the water there
  const f = fords.map(q => { const i = clamp(Math.round(q * 8), 1, p.length - 2), dx = p[i + 1][0] - p[i - 1][0], dz = p[i + 1][1] - p[i - 1][1], l = Math.hypot(dx, dz); return [p[i][0], p[i][1], dx / l, dz / l, p[i][2]] })
  return { p, fords: f, depth }
}
/** distance to the water's edge, negative in the river */
function shore(r: River, x: number, z: number) {
  let best = 1e9
  const p = r.p
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1], ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))
    const d = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) - lerp(a[2], b[2], t)
    if (d < best) best = d
  }
  return best
}
/** how much of a ford there is here, 0..1: a sand bar right across the water */
function ford(r: River, x: number, z: number) {
  let k = 0
  for (const [fx, fz, dx, dz, w] of r.fords) {
    const a = Math.abs((x - fx) * dx + (z - fz) * dz), c = Math.abs((x - fx) * dz - (z - fz) * dx)
    k = Math.max(k, smooth(9.5, 5, a) * smooth(w + 9, w + 4, c))
  }
  return k
}
/** height beside and under water, `d` from its edge */
const bank = (d: number, rise: number) => (d > 0 ? d * rise : Math.max(DEEP, 0.22 * d - 0.055 * d * d))

// ------------------------------------------------------------------ where the generals wait

/** the ground that suits each, best first; `w` = close to water */
const SUITS: Record<HeroId, (Biome | 'w')[]> = {
  yetKieu: ['w', 'bai'], trieuQuangPhuc: ['dam', 'w'], leLoi: ['doi'], baTrieu: ['doi'], buiThiXuan: ['rung'], dinhBoLinh: ['dam', 'w'], tranHungDao: ['w', 'bai'], lyThuongKiet: ['w', 'bai'],
  nguyenTrai: ['tre', 'rung'], phungHung: ['rung', 'tre'], caoLo: ['tre', 'rung'], phamNguLao: ['tre', 'dong'], nguyenHue: ['doi', 'dong'], trungNhi: ['rung', 'dong'], ngoQuyen: ['w', 'dong'], leHoan: ['bai', 'dong'],
  trungTrac: ['dong'], maiThucLoan: ['bai', 'dong'], tranQuocToan: ['dong'], tranBinhTrong: ['bai', 'dong'],
}
const RING: Record<0 | 1 | 2, [number, number]> = { 0: [38, 55], 1: [60, 85], 2: [90, 115] }

// ------------------------------------------------------------------ the maker

export function makeLand(seed: number): { land: Land; wilds: Wild[] } {
  const rng = new Rng(Math.imul(seed + 101, 2654435761)), S = (seed * 31 + 7) | 0
  const mir = rng.sign(), j = (r: number) => rng.range(-r, r)

  // the three landings and the pass, in the plan's own directions
  const spots = [
    { u: 0, v: 0, a: j(0.14) + 0.08, r: rng.range(99, 107) },
    { u: 0, v: 0, a: Math.PI - 0.17 + j(0.1), r: rng.range(99, 107) },
    { u: 0, v: 0, a: Math.PI / 2 + j(0.13), r: rng.range(97, 106) },
  ]
  for (const g of spots) { g.u = Math.cos(g.a) * g.r; g.v = Math.sin(g.a) * g.r }
  const pass = { u: j(9), v: -rng.range(93, 100) }, bend = rng.range(0, 6)
  const passU = (v: number) => pass.u * smooth(-40, -80, v) + 4 * Math.sin(v * 0.07 + bend) * smooth(-108, -84, v)

  // The great river comes from the west, turns round the citadel and leaves in the south-east: a wall with four doors.
  // The small one closes the east. It only slows: water that looks shallow must not stop anybody
  const cai = river(rng, [[-142, -50, 11], [-104, -46, 9], [-78, -30, 7.5], [-61, 0, 6.6], [-62, 32, 6.6], [-40, 58, 6.8], [-6, 68, 7], [26, 64, 7.4], [52, 78, 8], [66, 102, 9.5], [78, 142, 13]], 3.2, [1.75, 3.35, 5.95, 8.2], DEEP)
  const thiep = river(rng, [[45, -60, 4.6], [55, -48, 2.6], [62, -30, 2.9], [58, -8, 3], [63, 14, 3.2], [55, 36, 3.6], [38, 60, 4.6]], 2.6, [1.6, 3, 4.5], -0.6)

  /** u, v, height, reach */
  const peaks = [
    [pass.u - 27 + j(3), -84 + j(4), 11.5, 27], [pass.u + 28 + j(3), -87 + j(4), 12, 27], [pass.u - 58 + j(5), -92 + j(4), 9, 25], [pass.u + 60 + j(4), -92 + j(4), 8, 24], [-20 + j(4), -62 + j(3), 5.2, 14], [22 + j(3), -64 + j(3), 5, 13],
    [88 + j(3), -50 + j(5), 10.5, 25], [98 + j(3), -30 + j(3), 6, 16], [72 + j(3), -66 + j(3), 5, 15],
    [-84 + j(3), 76 + j(4), 11, 26], [-58 + j(4), 90 + j(3), 7, 19], [-92 + j(3), 50 + j(3), 5.5, 15],
  ]
  const reeds = [[80 + j(5), 58 + j(5), 27], [34 + j(3), 42 + j(3), 10.5], [-88 + j(3), -22 + j(3), 11]]
  // near groves and woods first: they are within the first day's walk
  const a0 = rng.range(0, 6.28), near = (i: number, of: number, r: number, off: number) => { const a = a0 + off + (i / of) * 6.283 + j(0.2); return [Math.cos(a) * r, Math.sin(a) * r] }
  const tre = [...[0, 1, 2].map(i => [...near(i, 3, 32.5, 0), 7.5]), [-40 + j(4), -36 + j(4), 10], [44 + j(3), -22 + j(4), 9], [-44 + j(3), 30 + j(4), 9], [84 + j(4), 12 + j(5), 13], [-84 + j(4), 18 + j(5), 13], [30 + j(5), 90 + j(3), 12], [-30 + j(5), 84 + j(3), 10], [-48 + j(4), -62 + j(3), 11]]
  const rung = [...[0, 1, 2].map(i => [...near(i, 3, 33, 1.05), 8]), [-82 + j(4), -78 + j(4), 32], [2 + j(6), 92 + j(3), 20], [82 + j(4), -10 + j(4), 14], [-86 + j(3), 40 + j(4), 17], [48 + j(4), -80 + j(4), 15], [10 + j(8), -48 + j(3), 11], [-34 + j(3), 40 + j(3), 9], [94 + j(3), 88 + j(3), 14], [-46 + j(4), -8 + j(4), 8], [44 + j(3), 12 + j(4), 8], [-60 + j(4), 66 + j(4), 12]]
  const inBlobs = (b: number[][], u: number, v: number, s: number) => { const wob = 0.34 * fbm(u / 11, v / 11, S + s); let k = -9; for (const [x, z, r] of b) k = Math.max(k, 1 - Math.hypot(u - x, v - z) / r + wob); return k }

  // the coast: a square with round corners, pulled in or out so that it passes through the landings
  const sup = (u: number, v: number) => Math.cbrt(Math.abs(u * u * u) + Math.abs(v * v * v))
  const coast = (u: number, v: number) => {
    const a = Math.atan2(v, u)
    let r = 111.5 + 7.5 * noise(Math.cos(a) * 3.1 + 9, Math.sin(a) * 3.1, S + 40) + 3 * noise(u / 10, v / 10, S + 41)
    for (const g of spots) { let d = Math.abs(a - g.a); if (d > Math.PI) d = Math.PI * 2 - d; r = lerp(r, sup(g.u, g.v) + 1.2, smooth(0.3, 0.1, d)) }
    return r - sup(u, v)
  }

  const h = new Float32Array(M * M), hill = new Float32Array(M * M), wet = new Float32Array(M * M), edge = new Float32Array(M * M)
  for (let cz = 0; cz < M; cz++) for (let cx = 0; cx < M; cx++) {
    const i = cz * M + cx, x = cx * CELL - HALF, v = cz * CELL - HALF, u = x * mir, r = Math.hypot(u, v)
    // hills with shelves: soft steps leave level places where ore lies and men can stand
    let m = 0
    for (const [pu, pv, ph, pr] of peaks) { const d = Math.hypot(u - pu, v - pv) / pr; if (d < 1.15) { const q = smooth(1.12, 0.12, d); m = smax(m, ph * q, 1.6) } }
    m = Math.max(0, m - 0.4)
    if (m > 0) {
      m *= 0.85 + 0.18 * fbm(u / 13, v / 13, S + 10)
      const step = 3.1, t = m / step, f = t - Math.floor(t)
      m = lerp(m, (Math.floor(t) + smooth(0.3, 1, f)) * step, 0.55)
      if (v < -46) m *= smooth(5.5, 17, Math.abs(u - passU(v)))
    }
    hill[i] = m
    let y = 1.8 + 1.15 * fbm(u / 44, v / 44, S)
    // the place of the citadel
    y = lerp(y, 1.8 + 0.34 * noise(u / 27, v / 27, S + 3), smooth(56, 35, r)) + m
    // reeds: a hand's breadth above the water, with pools wide enough to look like more than a puddle
    let w = 0
    for (const [ru, rv, rr] of reeds) w = Math.max(w, smooth(1.05, 0.7, Math.hypot(u - ru, v - rv) / rr + 0.22 * fbm(u / 12, v / 12, S + 20)))
    if (w > 0) y = lerp(y, clamp(0.34 + 1.5 * fbm(u / 15, v / 15, S + 21), -0.62, 0.95), w * smooth(3, 1, m))
    wet[i] = w
    const rise = 0.15 + 0.055 * m, a = shore(cai, u, v) + 1.3 * noise(u / 8, v / 8, S + 30), b = shore(thiep, u, v) + 0.6 * noise(u / 6, v / 6, S + 31), c = coast(u, v)
    y = smin(y, bank(a, rise), 1.2)
    y = smin(y, Math.max(bank(b, rise + 0.1), thiep.depth), 0.9)
    const k = Math.max(ford(cai, u, v), ford(thiep, u, v))
    if (k > 0) y = lerp(y, Math.max(y, FORD + 0.12 * noise(u / 5, v / 5, S + 33)), k)
    y = smin(y, bank(c, rise), 1.2)
    edge[i] = Math.min(a, b + 3.4, c, k > 0.3 ? 1 : 99)
    h[i] = Math.max(DEEP, y)
  }

  // landings: even sand from the inland to the boats; the pass: a level saddle
  const inward = (u: number, v: number) => { const r = Math.hypot(u, v); return [-u / r, -v / r] }
  for (let cz = 0; cz < M; cz++) for (let cx = 0; cx < M; cx++) {
    const i = cz * M + cx, v = cz * CELL - HALF, u = (cx * CELL - HALF) * mir
    for (const g of spots) {
      const d = Math.hypot(u - g.u, v - g.v); if (d > 20) continue
      const [iu, iv] = inward(g.u, g.v), s = (u - g.u) * iu + (v - g.v) * iv
      h[i] = lerp(h[i], s > 0 ? 0.3 + Math.min(1.1, s * 0.075) : Math.max(-3, 0.3 + s * 0.2), smooth(19, 9, d)); if (d < 13) edge[i] = Math.min(edge[i], 2)
    }
    const d = Math.hypot(u - pass.u - (passU(v) - passU(pass.v)), (v - pass.v) * 0.8); if (d < 16) { h[i] = lerp(h[i], 2.3, smooth(15, 7, d)); hill[i] *= smooth(6, 12, d) }
  }

  // round off what is too steep for its place: a grid this coarse shows every kink
  const t = new Float32Array(M * M)
  for (let k = 0; k < 3; k++) {
    t.set(h)
    for (let cz = 1; cz < N; cz++) for (let cx = 1; cx < N; cx++) {
      const i = cz * M + cx, avg = (t[i - 1] + t[i + 1] + t[i - M] + t[i + M]) / 4, sharp = Math.abs(t[i] - avg)
      h[i] = lerp(t[i], avg, clamp(sharp * (hill[i] > 1.5 ? 0.7 : 2.2), 0.1, 0.8))
    }
  }

  const y = (x: number, z: number) => {
    let fx = (x + HALF) / CELL, fz = (z + HALF) / CELL
    fx = fx < 0 ? 0 : fx > N - 0.0001 ? N - 0.0001 : fx; fz = fz < 0 ? 0 : fz > N - 0.0001 ? N - 0.0001 : fz
    const cx = fx | 0, cz = fz | 0, a = fx - cx, b = fz - cz, i = cz * M + cx, p = h[i] + (h[i + 1] - h[i]) * a
    return p + (h[i + M] + (h[i + M + 1] - h[i + M]) * a - p) * b
  }
  const slope = (x: number, z: number) => {
    let fx = (x + HALF) / CELL, fz = (z + HALF) / CELL
    fx = fx < 0 ? 0 : fx > N - 0.0001 ? N - 0.0001 : fx; fz = fz < 0 ? 0 : fz > N - 0.0001 ? N - 0.0001 : fz
    const cx = fx | 0, cz = fz | 0, a = fx - cx, b = fz - cz, i = cz * M + cx, p = h[i], q = h[i + 1], r = h[i + M], s = h[i + M + 1]
    const gx = (q - p) * (1 - b) + (s - r) * b, gz = (r - p) * (1 - a) + (s - q) * a
    return Math.sqrt(gx * gx + gz * gz) / CELL
  }
  const inside = (x: number, z: number) => x > 1 - HALF && x < HALF - 1 && z > 1 - HALF && z < HALF - 1 && y(x, z) > WADE && slope(x, z) < CLIFF
  const mid = (c: number) => (c + 0.5) * CELL - HALF, cell = (v: number) => clamp(Math.floor((v + HALF) / CELL), 0, N - 1)

  const reach = connect(h, y, inside)

  // ------------------------------------------------------------------ what grows where
  const biome = new Uint8Array(N * N)
  const num = (b: Biome) => BIOMES.indexOf(b)
  for (let cz = 0; cz < N; cz++) for (let cx = 0; cx < N; cx++) {
    const i = cz * M + cx, x = mid(cx), v = mid(cz), u = x * mir, hc = y(x, v), w = (wet[i] + wet[i + M + 1]) / 2, m = (hill[i] + hill[i + 1] + hill[i + M] + hill[i + M + 1]) / 4
    const steep = slope(x, v), e = (edge[i] + edge[i + M + 1]) / 2 + 2 * noise(u / 7, v / 7, S + 50)
    biome[cz * N + cx] = num(w > 0.55 && hc > -0.2 ? 'dam' : hc < 0 ? 'nuoc' : e < 5.5 && hc < 1.15 && steep < 0.33 ? 'bai' : m > 1.1 || steep > 0.33 ? 'doi' : inBlobs(tre, u, v, 60) > 0.05 ? 'tre' : inBlobs(rung, u, v, 61) > 0.05 ? 'rung' : 'dong')
  }
  const biomeAt = (x: number, z: number) => BIOMES[biome[cell(z) * N + cell(x)]]
  const isIn = (x: number, z: number) => reach[cell(z) * N + cell(x)] === 1

  const inland = (x: number, z: number) => Math.atan2(-x, -z)
  const gates: Gate[] = [...spots.map((g, i) => ({ id: i, name: '', x: g.u * mir, z: g.v, yaw: 0, boats: true })), { id: 3, name: '', x: pass.u * mir, z: pass.v, yaw: 0, boats: false }]
  if (mir < 0) [gates[0], gates[1]] = [gates[1], gates[0]]
  gates.forEach((g, i) => { g.id = i; g.name = ['Bến Đông', 'Bến Tây', 'Bến Nam', 'Ải Bắc'][i]; g.yaw = inland(g.x, g.z) })

  // ------------------------------------------------------------------ camps: the ones who are particular about their place choose first
  const camps: Camp[] = []
  const level = (x: number, z: number, r: number) => { let a = 9, b = -9; for (let k = 0; k < 8; k++) { const q = y(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r); a = Math.min(a, q); b = Math.max(b, q) } return b - a }
  const byWater = (x: number, z: number) => { for (let k = 0; k < 8; k++) if (y(x + Math.cos(k * 0.785) * 8, z + Math.sin(k * 0.785) * 8) < -0.5) return true; return false }
  for (const id of Object.keys(SUITS) as HeroId[]) {
    const [r0, r1] = RING[HERO[id].far], likes = SUITS[id]
    let best = -1e9, bx = r0, bz = 0
    for (let k = 0; k < 420; k++) {
      const a = rng.range(0, Math.PI * 2), r = Math.sqrt(rng.range(r0 * r0, r1 * r1)), x = Math.cos(a) * r, z = Math.sin(a) * r, hc = y(x, z)
      if (Math.abs(x) > HALF - 8 || Math.abs(z) > HALF - 8 || !isIn(x, z) || hc < 0.45) continue
      const lv = level(x, z, 3.2); if (lv > 1.3 || slope(x, z) > 0.25) continue
      let far = 40
      for (const c of camps) far = Math.min(far, Math.hypot(c.x - x, c.z - z))
      for (const g of gates) far = Math.min(far, Math.hypot(g.x - x, g.z - z) + 3)
      const b = biomeAt(x, z)
      let s = -lv * 3 - Math.max(0, 17 - far) * 2.5 + Math.min(far, 34) * 0.12
      likes.forEach((l, q) => { if (l === 'w' ? byWater(x, z) : l === b) s += 12 - q * 3 })
      if (s > best) { best = s; bx = x; bz = z }
    }
    camps.push({ hero: id, x: bx, z: bz, yaw: inland(bx, bz) })
  }
  camps.sort((a, b) => HEROES.indexOf(a.hero) - HEROES.indexOf(b.hero))

  const wide = makeWorld({ y, biomeAt }, DIKES)
  // Within the square its own maps answer, beyond it the country. All that is planted below still sees the square alone
  const at = (x: number, z: number) => x >= -HALF && x <= HALF && z >= -HALF && z <= HALF
  const land: Land = { seed, h, biome, camps, gates, y, slope, open: inside, biomeAt, wide, shut: false }
  const bars = [...cai.fords, ...thiep.fords].map(f => [f[0] * mir, f[1]])
  const wilds = grow(land, rng, isIn, bars)
  dikes(h, biome)
  land.y = (x, z) => (at(x, z) ? y(x, z) : wide.y(x, z))
  land.slope = (x, z) => (at(x, z) ? slope(x, z) : wide.slope(x, z))
  land.biomeAt = (x, z) => (at(x, z) ? biomeAt(x, z) : wide.biomeAt(x, z))
  land.open = (x, z) => (at(x, z) ? (land.shut ? inside(x, z) : y(x, z) > WADE && slope(x, z) < CLIFF) : !land.shut && wide.y(x, z) > WADE && wide.slope(x, z) < CLIFF)
  return { land, wilds }
}

/** Low dikes of earth from the last dry ground to the rim of the square; the country takes them up from there. */
function dikes(h: Float32Array, biome: Uint8Array) {
  for (let cz = 0; cz < M; cz++) for (let cx = 0; cx < M; cx++) {
    const x = cx * CELL - HALF, z = cz * CELL - HALF, i = cz * M + cx, r = Math.hypot(x, z)
    if (r < 100) continue
    const a = Math.atan2(z, x)
    for (const q of DIKES) {
      let o = Math.abs(a - q); if (o > Math.PI) o = Math.PI * 2 - o
      const w = o * r + 1.6 * noise(x / 9, z / 9, 71)
      if (w > 9) continue
      h[i] = lerp(h[i], Math.max(h[i], CREST + 0.22 * noise(x / 6, z / 6, 72)), smooth(8.5, 4, w))
      if (w < 5 && cx < N && cz < N && h[i] > 0) biome[cz * N + cx] = BIOMES.indexOf('bai')
    }
  }
}
/** how high they stand over the water */
export const CREST = 0.42

// ------------------------------------------------------------------ on foot from the heart to everywhere

/** Marks the cells that can be reached on foot, and mends the ground where a piece of it is cut off: a sand bar through water, a ramp through a cliff. */
function connect(h: Float32Array, y: (x: number, z: number) => number, open: (x: number, z: number) => boolean) {
  const mid = (c: number) => (c + 0.5) * CELL - HALF, reach = new Uint8Array(N * N), free = new Uint8Array(N * N), from = new Int32Array(N * N), q = new Int32Array(N * N)
  for (let round = 0; round < 24; round++) {
    for (let i = 0; i < N * N; i++) free[i] = open(mid(i % N), mid((i / N) | 0)) ? 1 : 0
    reach.fill(0)
    const flood = (start: number, mark: number) => {
      let a = 0, b = 0; q[b++] = start; reach[start] = mark
      while (a < b) { const c = q[a++], x = c % N; for (const n of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, c - N, c + N]) if (n >= 0 && n < N * N && free[n] && !reach[n]) { reach[n] = mark; q[b++] = n } }
      return b
    }
    flood((N / 2) * N + N / 2, 1)
    // the largest dry piece that is cut off
    let big = 0, at = -1, mark = 2
    for (let i = 0; i < N * N; i++) if (free[i] && !reach[i]) { const n = flood(i, mark); let dry = 0; for (let k = 0; k < n; k++) if (y(mid(q[k] % N), mid((q[k] / N) | 0)) > 0.2) dry++; if (dry > big) { big = dry; at = mark } mark = mark < 250 ? mark + 1 : 250 }
    if (big < 14) break
    // the shortest way over there, through whatever is between
    let a = 0, b = 0, end = -1; from.fill(-2)
    for (let i = 0; i < N * N; i++) if (reach[i] === 1) { from[i] = -1; q[b++] = i }
    while (a < b && end < 0) { const c = q[a++], x = c % N; for (const n of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, c - N, c + N]) if (n >= 0 && n < N * N && from[n] === -2) { from[n] = c; q[b++] = n; if (reach[n] === at) { end = n; break } } }
    if (end < 0) break
    const way: number[] = []; for (let c = end; c >= 0; c = from[c]) way.push(c)
    for (const c of way) { const cx = c % N, cz = (c / N) | 0; for (let dz = -1; dz <= 2; dz++) for (let dx = -1; dx <= 2; dx++) { const i = clamp(cz + dz, 0, N) * M + clamp(cx + dx, 0, N); if (h[i] < FORD) h[i] = lerp(h[i], FORD, dx < 0 || dz < 0 || dx > 1 || dz > 1 ? 0.6 : 1) } }
    for (let k = 0; k < 6; k++) for (const c of way) { const cx = clamp(c % N, 1, N - 2), cz = clamp((c / N) | 0, 1, N - 2); for (let dz = 0; dz < 2; dz++) for (let dx = 0; dx < 2; dx++) { const i = (cz + dz) * M + cx + dx; h[i] = lerp(h[i], (h[i - 1] + h[i + 1] + h[i - M] + h[i + M]) / 4, 0.6) } }
  }
  for (let i = 0; i < N * N; i++) if (reach[i] !== 1) reach[i] = 0
  return reach
}

// ------------------------------------------------------------------ what can be gathered

/** room each wants round itself; two of them stand at least the sum apart, so that a man still gets through */
const ROOMY: Record<NodeKind, number> = { canh: 0.85, cuoi: 0.85, tranh: 0.95, luaMa: 0.95, tre: 1.75, cay: 1.4, lim: 2, da: 1.9, dong: 2, sat: 2 }

function grow(land: Land, rng: Rng, isIn: (x: number, z: number) => boolean, fords: number[][]): Wild[] {
  const out: Wild[] = []
  const put = (kind: NodeKind, x: number, z: number) => {
    const r = Math.hypot(x, z), big = NODE[kind].solid > 0
    if (r < (big ? 21 : 10) || Math.abs(x) > HALF - 5 || Math.abs(z) > HALF - 5 || !isIn(x, z) || land.y(x, z) < (kind === 'luaMa' ? 0.12 : 0.4) || land.slope(x, z) > (big ? 0.42 : 0.36)) return false
    for (const c of land.camps) if (Math.abs(c.x - x) < 5 && Math.abs(c.z - z) < 5 && Math.hypot(c.x - x, c.z - z) < (big ? 5 : 3)) return false
    for (const g of land.gates) if (Math.hypot(g.x - x, g.z - z) < 11) return false
    if (big) for (const f of fords) if (Math.hypot(f[0] - x, f[1] - z) < 13) return false
    for (const o of out) { const d = ROOMY[kind] + ROOMY[o.kind]; if (Math.abs(o.x - x) < d && Math.abs(o.z - z) < d && Math.hypot(o.x - x, o.z - z) < d) return false }
    out.push({ id: out.length, kind, x, z, yaw: rng.range(-Math.PI, Math.PI), variant: rng.int(0, 3), left: NODE[kind].n, max: NODE[kind].n, hitT: 9, back: 0 })
    return true
  }
  /** n of a kind between r0 and r1 from the heart, in clumps of `size`, `wide` across, on the ground they like */
  const sow = (kind: NodeKind, n: number, r0: number, r1: number, likes: Biome[], size: number, wide: number) => {
    let left = n
    for (let tries = 0; tries < 4000 && left > 0; tries++) {
      const a = rng.range(0, Math.PI * 2), r = Math.sqrt(rng.range(r0 * r0, r1 * r1)), x = Math.cos(a) * r, z = Math.sin(a) * r
      // when their own ground is full they make do with a meadow
      const ok = (px: number, pz: number) => { const b = land.biomeAt(px, pz), d = Math.hypot(px, pz); return d >= r0 && d <= r1 && (likes.includes(b) || (tries > 3000 && b !== 'nuoc')) }
      if (Math.abs(x) > HALF - 5 || Math.abs(z) > HALF - 5 || !ok(x, z)) continue
      for (let k = 0, m = Math.min(left, rng.int(Math.ceil(size * 0.6), Math.ceil(size * 1.4))), miss = 0; k < m && miss < 14;) {
        const b = rng.range(0, Math.PI * 2), q = wide * Math.sqrt(rng.next()), px = x + Math.cos(b) * q, pz = z + Math.sin(b) * q
        if (ok(px, pz) && put(kind, px, pz)) { k++; left-- } else miss++
      }
    }
  }
  // the big things first, or the small ones take their places
  sow('tre', 15, 22, 39, ['tre'], 5, 5.5); sow('cay', 18, 22, 39, ['rung'], 6, 6); sow('da', 8, 22, 39, ['dong', 'rung'], 2.6, 4)
  sow('sat', 22, 76, 122, ['doi'], 3, 5); sow('dong', 9, 56, 74, ['doi'], 3, 5); sow('dong', 21, 56, 122, ['doi'], 3, 5); sow('lim', 34, 76, 124, ['rung'], 4, 7)
  sow('tre', 92, 40, 122, ['tre'], 8, 8); sow('cay', 150, 40, 124, ['rung'], 9, 9); sow('cay', 22, 40, 124, ['dong', 'doi'], 1, 2); sow('da', 40, 40, 122, ['doi', 'dong'], 2.6, 4.5)
  // the first morning: sticks, pebbles and grass at the door
  sow('canh', 16, 10.5, 25, ['dong', 'rung', 'tre'], 3, 3.4); sow('cuoi', 15, 10.5, 25, ['dong', 'rung', 'tre'], 3, 2.6); sow('tranh', 17, 10.5, 25, ['dong', 'rung', 'tre'], 5, 3)
  sow('luaMa', 6, 14, 32, ['dong'], 3, 2.4)
  sow('canh', 82, 25, 118, ['rung', 'tre', 'dong'], 3, 5); sow('cuoi', 74, 25, 118, ['bai', 'doi', 'dong'], 3, 3.4); sow('tranh', 92, 25, 118, ['dong'], 6, 4.2); sow('luaMa', 60, 34, 118, ['dam', 'bai', 'dong'], 6, 4)
  return out
}
