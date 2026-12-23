/**
 * The island is a bronze drum: concentric rings of tiles, each ring one step lower than the last.
 * Pure data and geometry, no three.js here. Render and sim both read it.
 *
 * Heights are counted in levels. Water is measured in the same levels, so "water 2.5"
 * floods every tile of level 2 or lower. World y = level * LEVEL_H.
 */
import { TAU, pos, clamp, Rng } from '../core/math.ts'

export const LEVEL_H = 1.3
/** Water level on a calm day: ring 5 is awash, ring 4 is dry. */
export const WATER_DAY = 0.45

export type TileKind = 'san' | 'dat' | 'song' | 'bai'
export type NodeKind = 'tre' | 'da' | 'dong'

export interface Gate { to: number; x: number; z: number; w: number }

export interface Tile {
  id: number
  ring: number
  idx: number
  a0: number
  a1: number
  am: number
  /** nominal radii (the drawn edge wobbles around them) */
  r0: number
  r1: number
  cx: number
  cz: number
  kind: TileKind
  base: number
  node: NodeKind | null
  gates: Gate[]
}

export const RINGS = [
  { r: 7.0, n: 1, level: 5, amp: 0 },
  { r: 13.0, n: 7, level: 4, amp: 0.35 },
  { r: 19.2, n: 11, level: 3, amp: 0.6 },
  { r: 25.8, n: 15, level: 2, amp: 0.8 },
  { r: 32.6, n: 19, level: 1, amp: 1.0 },
  { r: 38.6, n: 23, level: 0, amp: 1.6 },
] as const

export const RIM = RINGS[RINGS.length - 1].r
/** Three rivers. The angle is measured from +x toward +z; +z is toward the camera (south). */
export const RIVERS = [
  { name: 'Nam', a: TAU * 0.27 },
  { name: 'Tây', a: TAU * 0.565 },
  { name: 'Đông', a: TAU * 0.935 },
] as const

const P = [0.0, 1.7, 3.1, 0.6, 4.4, 2.2]

/** Outer edge of a ring at an angle. */
export function ringEdge(ring: number, a: number) {
  const R = RINGS[ring]
  if (!R.amp) return R.r
  const p = P[ring]
  return R.r + R.amp * (Math.sin(3 * a + p) * 0.5 + Math.sin(5 * a + p * 2.3) * 0.32 + Math.sin(9 * a - p) * 0.18)
}
export const innerEdge = (ring: number, a: number) => (ring === 0 ? 0 : ringEdge(ring - 1, a))

/** Sector borders lean a little, so tiles look cut by hand. */
export function borderAngle(ring: number, j: number, r: number) {
  const R = RINGS[ring]
  const off = OFFSETS[ring]
  return off + (j / R.n) * TAU + 0.035 * Math.sin(r * 0.55 + j * 2.4 + ring)
}
const OFFSETS = RINGS.map((R, i) => {
  if (R.n === 1) return 0
  // rotate each ring so that river 0 runs through the middle of a tile
  const step = TAU / R.n
  return pos(RIVERS[0].a - step * 0.5) % step + [0, 0, 0, 0, 0, 0][i]
})

export class Board {
  tiles: Tile[] = []
  private first: number[] = []

  constructor(seed = 7) {
    const rng = new Rng(seed)
    RINGS.forEach((R, ring) => {
      this.first.push(this.tiles.length)
      for (let j = 0; j < R.n; j++) {
        const r1 = R.r
        const r0 = ring ? RINGS[ring - 1].r : 0
        const rm = (r0 + r1) / 2
        const a0 = R.n === 1 ? 0 : borderAngle(ring, j, rm)
        const a1 = R.n === 1 ? TAU : borderAngle(ring, j + 1, rm)
        const am = (a0 + a1) / 2
        const mid = ring ? (innerEdge(ring, am) + ringEdge(ring, am)) / 2 : 0
        this.tiles.push({
          id: this.tiles.length, ring, idx: j, a0, a1, am, r0, r1,
          cx: ring ? Math.cos(am) * mid : 0,
          cz: ring ? Math.sin(am) * mid : 0,
          kind: ring === 0 ? 'san' : ring === 5 ? 'bai' : 'dat',
          base: R.level, node: null, gates: [],
        })
      }
    })
    // rivers cut one level into rings 2..5
    for (const rv of RIVERS) {
      for (let ring = 2; ring <= 5; ring++) {
        const t = this.tileAtPolar(ringMid(ring), rv.a)
        if (t.kind === 'dat') t.kind = 'song'
        t.base = RINGS[ring].level - 1
      }
    }
    this.placeNodes(rng)
    this.link()
  }

  private placeNodes(rng: Rng) {
    // hand-placed proportions, seeded positions: [ring, kind, count]
    const want: [number, NodeKind, number][] = [
      [4, 'tre', 5], [4, 'da', 3], [4, 'dong', 1],
      [3, 'tre', 2], [3, 'da', 2], [3, 'dong', 1],
      [2, 'da', 1], [2, 'dong', 1],
    ]
    for (const [ring, kind, count] of want) {
      let left = count
      let guard = 200
      while (left > 0 && guard-- > 0) {
        const t = this.tile(ring, rng.int(0, RINGS[ring].n - 1))
        if (t.kind !== 'dat' || t.node) continue
        const l = this.tile(ring, t.idx - 1), r = this.tile(ring, t.idx + 1)
        if (guard > 60 && (l.node === kind || r.node === kind)) continue
        t.node = kind
        left--
      }
    }
  }

  private link() {
    const n = 220
    for (let ring = 1; ring < RINGS.length; ring++) {
      const R = RINGS[ring]
      // same ring
      for (let j = 0; j < R.n; j++) {
        const t = this.tile(ring, j), u = this.tile(ring, j + 1)
        const rm = (t.r0 + t.r1) / 2
        const a = borderAngle(ring, j + 1, rm)
        const w = (t.r1 - t.r0) * 0.7
        const g = { x: Math.cos(a) * rm, z: Math.sin(a) * rm, w }
        t.gates.push({ to: u.id, ...g })
        u.gates.push({ to: t.id, ...g })
      }
      // toward the centre: walk the shared edge and collect the overlap of each pair
      const seen = new Map<string, { t: Tile; u: Tile; sx: number; sz: number; k: number }>()
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU
        const e = innerEdge(ring, a)
        const t = this.tileAtPolar(e + 0.3, a), u = this.tileAtPolar(e - 0.3, a)
        if (t.ring === u.ring) continue
        const key = t.id + '_' + u.id
        const s = seen.get(key) ?? { t, u, sx: 0, sz: 0, k: 0 }
        s.sx += Math.cos(a) * e; s.sz += Math.sin(a) * e; s.k++
        seen.set(key, s)
      }
      for (const s of seen.values()) {
        const w = (s.k / n) * TAU * s.u.r1
        if (w < 1.2) continue
        const g = { x: s.sx / s.k, z: s.sz / s.k, w: w * 0.8 }
        s.t.gates.push({ to: s.u.id, ...g })
        s.u.gates.push({ to: s.t.id, ...g })
      }
    }
  }

  tile(ring: number, j: number) {
    const n = RINGS[ring].n
    return this.tiles[this.first[ring] + (((j % n) + n) % n)]
  }

  tileAtPolar(r: number, a: number): Tile {
    let ring = 0
    while (ring < RINGS.length - 1 && r > ringEdge(ring, a)) ring++
    const R = RINGS[ring]
    if (R.n === 1) return this.tiles[0]
    const step = TAU / R.n
    const guess = Math.floor(pos(a - OFFSETS[ring]) / step)
    for (const d of [0, -1, 1]) {
      const j = guess + d
      let a0 = borderAngle(ring, j, r), a1 = borderAngle(ring, j + 1, r)
      let x = a
      while (x < a0) x += TAU
      while (x >= a0 + TAU) x -= TAU
      if (x >= a0 && x < a1) return this.tile(ring, j)
    }
    return this.tile(ring, guess)
  }

  /** Tile under a world point, or null in the open sea. */
  tileAt(x: number, z: number): Tile | null {
    const r = Math.hypot(x, z), a = Math.atan2(z, x)
    if (r > ringEdge(RINGS.length - 1, a)) return null
    return this.tileAtPolar(r, a)
  }

  /** Keep a point on the walkable island (used by the hero). */
  clampToIsland(x: number, z: number, margin = 0.6) {
    const r = Math.hypot(x, z)
    if (r < 0.001) return { x, z }
    const max = ringEdge(RINGS.length - 1, Math.atan2(z, x)) - margin
    const k = r > max ? max / r : 1
    return { x: x * k, z: z * k }
  }
}

export const ringMid = (ring: number) => (ring ? (RINGS[ring - 1].r + RINGS[ring].r) / 2 : 0)
export const levelY = (l: number) => clamp(l, -4, 40) * LEVEL_H
