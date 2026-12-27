/**
 * All that stands on the land and was not built: what can be gathered and what is left of it, bushes and stones and
 * flowers, the camps of those who are not with us yet, the boats that bring the enemy, and the animals of the village.
 */
import { quiet } from '../core/life.ts'
import * as THREE from 'three'
import type { Lamp } from '../../render/stage.ts'
import { LITE } from '../../render/uber.ts'
import { Rng, TAU, clamp, damp, smooth, wrapAngle } from '../../core/math.ts'
import { critterModel, type Critter } from '../../models/world.ts'
import { CELL, HALF, N, WATER, type Biome, type NodeKind, type Wild, type World } from '../core/types.ts'
import { NODE } from '../core/data.ts'
import { PIECE } from '../sim/world.ts'
import { cleared, postOf } from '../sim/roads.ts'
import { BY_SEA, PLACES } from '../core/viet.ts'
import { LAND, fortNear, outside } from '../sim/forts.ts'
import { propModel, wildModel, wildStump, type Prop } from '../models/wild.ts'
import { Cover, Pool, Pools, STILL, lay } from './crowd.ts'

const { sin, cos, max, min, hypot, PI } = Math
/** trees: how wide and how high their crowns are */
const KINDS = Object.keys(NODE) as NodeKind[], TALL: Partial<Record<NodeKind, [number, number]>> = { tre: [1.7, 5.4], cay: [2.1, 5.8], lim: [2.6, 7.6] }
/** seconds a felled tree takes to come down, and to be gone */
const TIMBER = 0.85, CLEARED = 0.5

/** What grows and lies where: how many, how far from the fire at least, size. `sat`: gives way to buildings (all but stones and shrines do) */
const SOW: [Prop, Biome, number, number, number][] = [
  ['hoa', 'dong', 120, 8, 0.58], ['buiCay', 'dong', 54, 15, 1], ['diaPhuong', 'dong', 3, 24, 1], ['coc', 'dong', 3, 18, 1], ['daRong', 'dong', 10, 22, 0.8],
  ['nam', 'rung', 60, 14, 1], ['daRong', 'rung', 30, 16, 1], ['cayDo', 'rung', 9, 22, 1], ['buiCay', 'rung', 44, 14, 1.1], ['bia', 'rung', 1, 30, 1],
  ['buiCay', 'tre', 26, 14, 0.9], ['nam', 'tre', 14, 14, 0.8], ['cocMoc', 'tre', 3, 24, 1],
  ['daRong', 'doi', 44, 20, 1.25], ['cocMoc', 'doi', 6, 26, 1], ['bia', 'doi', 2, 40, 1], ['buiCay', 'doi', 24, 20, 0.8],
  ['lau', 'dam', 120, 14, 1], ['hoa', 'dam', 30, 14, 0.58], ['sen', 'dam', 46, 14, 1], ['lau', 'bai', 60, 20, 0.95], ['sen', 'nuoc', 40, 14, 1.1],
]
/** those that can hide somebody: how wide, how high */
const HIDES: Partial<Record<Prop, [number, number]>> = { buiCay: [0.8, 1.9], lau: [0.5, 3] }
/** the same out in the country: how many on a piece where everything is of that kind */
const STREW: Partial<Record<Biome, [Prop, number, number][]>> = {
  dong: [['hoa', 5, 0.58], ['buiCay', 2.4, 1], ['daRong', 0.5, 0.8], ['coc', 0.12, 1]], rung: [['nam', 6, 1], ['daRong', 3, 1], ['cayDo', 1, 1], ['buiCay', 5, 1.1], ['bia', 0.06, 1]],
  tre: [['buiCay', 3.6, 0.9], ['nam', 2, 0.8], ['cocMoc', 0.4, 1]], doi: [['daRong', 3, 1.25], ['cocMoc', 0.4, 1], ['bia', 0.1, 1], ['buiCay', 1.7, 0.8]],
  dam: [['lau', 20, 1], ['hoa', 5, 0.58], ['sen', 8, 1]], bai: [['lau', 4.4, 0.95]], nuoc: [['sen', 1, 1.1]],
}
const SOLID: Partial<Record<Prop, number>> = { cayDo: 4, bia: 2.4, diaPhuong: 2, coc: 1.6, daRong: 1.8, cocMoc: 1.2, buiCay: 1.4 }

interface Boat { gate: number; x: number; z: number; yaw: number; ox: number; oz: number; late: number }
interface Beast { k: Critter; speed: number; x: number; y: number; z: number; face: number; tx: number; tz: number; hx: number; hz: number; r: number; wait: number; seen: number; phase: number; home: boolean }
const HERD: [Critter, number, number][] = [['trau', 2, 1.4], ['lon', 2, 1.6], ['gaTrong', 1, 1.8], ['gaMai', 3, 1.4]]

export class Wilds {
  lamps: Lamp[] = []
  private pools: Pools<string>
  /** of each wild thing: how much of it shows, seconds since it was brought down (9 = long ago), and its matrix */
  private grown = new Float32Array(0)
  private fell = new Float32Array(0)
  private still = new Uint8Array(0)
  /** how far it is seen through, because the chieftain stands behind it */
  private clear = new Float32Array(0)
  private m = new Float32Array(0)
  private of: Wild[] | null = null
  /** which way it falls: away from who struck it */
  private lean = new Float32Array(0)
  /** the scattered things: which pool, the cell they stand on, whether something was built there; how wide and high those are that can hide somebody */
  private props: { pool: Pool; cell: number; off: boolean; r: number; h: number }[] = []
  private pm = new Float32Array(0)
  /** what lies about on the pieces of the country that are near, by the number of the piece */
  private strewn = new Map<number, { pool: Pool; at: number; r: number; h: number; m: Float32Array }[]>()
  private si = 1e9
  private sj = 1e9
  private owed: [number, number][] = []
  private boats: Boat[] = []
  /** of each gate: 1 the boats lie at the shore, and how far they have come */
  private want = new Float32Array(8)
  private come = new Float32Array(8)
  private camp = new Float32Array(32)
  private herd: Beast[] = []
  private rng = new Rng(5)
  private flock = { t: 0.35, z: 0, x: 0, way: 1 }
  private pace = new Map<Critter, number>()

  constructor(scene: THREE.Scene) {
    this.pools = new Pools(k => {
      const [what, v] = k.split('-'), name = what.slice(1)
      if (what[0] === 'w') return new Pool(scene, wildModel(name as NodeKind, +v as 0 | 1 | 2), 40)
      if (what[0] === 's') return new Pool(scene, wildStump(name as NodeKind)!, 32)
      if (what[0] === 'c') { const m = critterModel(name as Critter); this.pace.set(name as Critter, m.pace); return new Pool(scene, m.geo, 8) }
      return new Pool(scene, propModel(name as Prop).geo, 48, { noShade: name === 'hoa' || name === 'nam' })
    })
    for (const [k, n, speed] of HERD) for (let i = 0; i < n; i++) this.herd.push({ k, speed, x: 0, y: 0, z: 0, face: 0, tx: 0, tz: 0, hx: 0, hz: 0, r: 3, wait: 0, seen: 0, phase: i * 2, home: false })
  }

  *build() {
    for (const k of KINDS) { for (const v of [0, 1, 2]) { const p = this.pools.get(`w${k}-${v}`); if (TALL[k]) p.thin(); yield k + v } if (this.stumps(k)) this.pools.get(`s${k}-0`) }
    for (const k of new Set([...SOW.map(q => q[0]), 'trai', 'ai', 'thuyenGiac', 'leuGiac', 'moDat', 'hangThu', 'coBien', 'bepTrai', 'tramNgua', 'bienDao'])) { this.pools.get(`p${k}-0`); yield k }
    for (const k of ['buiCay', 'lau', 'leuGiac', 'hangThu', 'tramNgua', 'bienDao']) this.pools.get(`p${k}-0`).thin()
    for (const k of [...HERD.map(h => h[0]), 'co']) { this.pools.get(`c${k}-0`); yield k }
  }
  private has = new Map<NodeKind, boolean>()
  private stumps(k: NodeKind) { let h = this.has.get(k); if (h === undefined) this.has.set(k, (h = !!wildStump(k))); return h }

  // ---------------------------------------------------------------- a new land

  load(w: World) {
    const { land, s } = w, rng = new Rng(land.seed * 131 + 7), all: { k: Prop; x: number; y: number; z: number; yaw: number; s: number }[] = []
    this.strewn.clear(); this.rings.clear(); this.si = this.sj = 1e9; this.owed.length = 0
    this.of = null; this.come.fill(0); this.want.fill(0); this.camp.fill(-1)
    for (const b of this.herd) { b.seen = 0; b.home = false }
    // wild things, by the square they stand on, so that nothing is sown into them
    const taken = new Set<number>(), sq = (x: number, z: number) => Math.floor((x + HALF) / 3) * 1000 + Math.floor((z + HALF) / 3)
    for (const n of s.wilds) taken.add(sq(n.x, n.z))
    const big: { x: number; z: number; r: number }[] = [...land.camps.map(c => ({ x: c.x, z: c.z, r: 4.5 })), ...land.gates.map(g => ({ x: g.x, z: g.z, r: 9 }))]
    const cells: Partial<Record<Biome, number[]>> = {}
    for (let i = 0; i < N * N; i++) { const b = land.biomeAt((i % N) * CELL - HALF + 1, ((i / N) | 0) * CELL - HALF + 1); (cells[b] ??= []).push(i) }
    for (const [k, biome, n, from, size] of SOW) {
      const at = cells[biome]
      if (!at?.length) continue
      for (let i = 0, tries = 0; i < (LITE ? n * 0.5 : n) && tries < n * 14; tries++) {
        const c = at[rng.int(0, at.length - 1)], x = (c % N) * CELL - HALF + rng.range(0.1, 1.9), z = ((c / N) | 0) * CELL - HALF + rng.range(0.1, 1.9), y = land.y(x, z), r = SOLID[k] ?? 0.6
        if (hypot(x, z) < from || taken.has(sq(x, z)) || big.some(q => (q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + r) ** 2)) continue
        const afloat = k === 'sen'
        if (afloat ? y > WATER - 0.12 || y < WATER - 1.5 : k === 'lau' ? y < WATER - 0.45 || (biome === 'bai' && y > 1.1) : y < 0.25 || land.slope(x, z) > (k === 'daRong' ? 0.6 : 0.34)) continue
        all.push({ k, x, y: afloat ? WATER + 0.02 : y - (k === 'cayDo' || k === 'bia' ? 0.12 : 0.03), z, yaw: rng.range(0, TAU), s: size * rng.range(0.84, 1.2) }); i++
        if (SOLID[k]) big.push({ x, z, r })
        // flowers and mushrooms keep company
        if ((k === 'hoa' || k === 'nam') && rng.chance(0.6)) { const a = rng.range(0, TAU), d = rng.range(0.7, 1.6), px = x + sin(a) * d, pz = z + cos(a) * d; all.push({ k, x: px, y: land.y(px, pz) - 0.03, z: pz, yaw: a, s: size * rng.range(0.6, 0.95) }) }
      }
    }
    for (const g of land.gates) if (!g.boats) all.push({ k: 'ai', x: g.x, y: land.y(g.x, g.z), z: g.z, yaw: g.yaw, s: 1 })
    this.pm = new Float32Array(all.length * 16)
    this.props = all.map((q, i) => { lay(this.pm, i * 16, q.x, q.y, q.z, q.yaw, q.s); return { pool: this.pools.get(`p${q.k}-0`), cell: clamp(Math.floor((q.z + HALF) / CELL), 0, N - 1) * N + clamp(Math.floor((q.x + HALF) / CELL), 0, N - 1), off: false, r: q.k === 'buiCay' ? 0.8 : q.k === 'lau' ? 0.5 : 0, h: q.k === 'buiCay' ? 1.9 : 3 } })
    // three keels to a landing, side by side, bows on the sand
    this.boats.length = 0
    for (const g of land.gates) if (g.boats) {
      const dx = sin(g.yaw), dz = cos(g.yaw)
      for (const i of [0, -1, 1]) {
        const sx = g.x + dz * i * 7.5, sz = g.z - dx * i * 7.5
        let d = -6
        while (d < 40 && land.y(sx - dx * d, sz - dz * d) > WATER - 0.35) d += 0.5
        this.boats.push({ gate: g.id, x: sx - dx * (d + 3.2), z: sz - dz * (d + 3.2), yaw: g.yaw + i * 0.1, ox: -dx * 46 + dz * i * 9, oz: -dz * 46 - dx * i * 9, late: i ? 0.35 + (i > 0 ? 0.25 : 0) : 0 })
      }
    }
    this.built(w)
  }

  /** The country round the camera: one piece a frame is strewn, those far behind are swept up. */
  private strew(w: World, x: number, z: number) {
    const i = Math.floor(x / PIECE), j = Math.floor(z / PIECE)
    if (i !== this.si || j !== this.sj) {
      this.si = i; this.sj = j; this.owed.length = 0
      for (const k of this.strewn.keys()) { const a = Math.floor(k / 4096) - 512, b = (k % 4096) - 512; if (Math.abs(a - i) > 4 || Math.abs(b - j) > 4) this.strewn.delete(k) }
      for (let b = j - 3; b <= j + 3; b++) for (let a = i - 3; a <= i + 3; a++) if ((a < -4 || b < -4 || a > 3 || b > 3) && !this.strewn.has((a + 512) * 4096 + b + 512)) this.owed.push([a, b])
      this.owed.sort((p, q) => Math.hypot(q[0] - i, q[1] - j) - Math.hypot(p[0] - i, p[1] - j))
    }
    const next = this.owed.pop()
    if (!next) return
    const [a, b] = next, x0 = a * PIECE, z0 = b * PIECE, { land } = w, rng = new Rng((Math.imul(a, 40503) ^ Math.imul(b, 28411)) >>> 0), out: { pool: Pool; at: number; r: number; h: number; m: Float32Array }[] = [], big: [number, number, number][] = []
    const put = (k: Prop, px: number, py: number, pz: number, yaw: number, s: number) => { const m = new Float32Array(16), t = HIDES[k]; lay(m, 0, px, py, pz, yaw, s); out.push({ pool: this.pools.get(`p${k}-0`), at: out.length, r: t ? t[0] * s : 0, h: t ? t[1] * s : 0, m }) }
    // so many throws as would fill a piece; each falls on some ground and asks what lies about there
    for (let t = 0, n = LITE ? 34 : 68; t < n; t++) {
      const px = x0 + rng.range(0, PIECE), pz = z0 + rng.range(0, PIECE), biome = land.biomeAt(px, pz), list = STREW[biome]
      let q = rng.next() * (n / (LITE ? 0.5 : 1))
      const yaw = rng.range(0, TAU), s = rng.range(0.84, 1.2)
      if (!list) continue
      for (const [k, share, size] of list) {
        if ((q -= share * 1) > 0) continue
        const y = land.y(px, pz), r = SOLID[k] ?? 0.6, afloat = k === 'sen'
        if (big.some(o => (o[0] - px) ** 2 + (o[1] - pz) ** 2 < (o[2] + r) ** 2)) break
        if (afloat ? y > WATER - 0.12 || y < WATER - 1.5 : k === 'lau' ? y < WATER - 0.45 || (biome === 'bai' && y > 1.1) : y < 0.25 || land.slope(px, pz) > (k === 'daRong' ? 0.6 : 0.36)) break
        put(k, px, afloat ? WATER + 0.02 : y - (k === 'cayDo' || k === 'bia' ? 0.12 : 0.03), pz, yaw, size * s)
        if (SOLID[k]) big.push([px, pz, r])
        break
      }
    }
    // never into what can be gathered
    const wild = land.wide.wilds(a, b)
    this.strewn.set((a + 512) * 4096 + b + 512, out.filter(o => !cleared(o.m[12], o.m[14], 5) && !fortNear(w.s, o.m[12], o.m[14], 1.2)).filter(o => !o.r || !wild.some(n => (n.x - o.m[12]) ** 2 + (n.z - o.m[14]) ** 2 < 3)))
  }

  /** Something was built or has fallen: what is soft gives way, and the animals look for their houses. */
  built(w: World) {
    const { at } = w.grid
    for (const q of this.props) q.off = at[q.cell] >= 0
    if (w.s.works.some(b => b.kind === 'don')) for (const [k, all] of this.strewn) if (all.some(o => fortNear(w.s, o.m[12], o.m[14], 1.2))) this.strewn.set(k, all.filter(o => !fortNear(w.s, o.m[12], o.m[14], 1.2)))
    const homes = w.s.works.filter(b => !b.ruined && (b.kind === 'ruong' || b.kind === 'lan' || b.kind === 'khach'))
    const field = homes.filter(b => b.kind === 'ruong'), house = homes.filter(b => b.kind !== 'ruong')
    this.herd.forEach((b, i) => {
      const from = b.k === 'trau' ? field : house, h = from.length ? from[i % from.length] : null
      if (!h) { b.home = false; return }
      if (!b.home || b.hx !== h.x || b.hz !== h.z) { b.home = true; b.hx = h.x; b.hz = h.z; b.r = h.kind === 'ruong' ? 5.6 : 4.6; const a = this.rng.range(0, TAU); b.x = b.tx = h.x + sin(a) * b.r; b.z = b.tz = h.z + cos(a) * b.r; b.seen = 0 }
    })
  }

  on(e: { t: string; gate?: number; phase?: string }) {
    if (e.t === 'thuyen') this.want[e.gate!] = 1
    else if (e.t === 'tran' || (e.t === 'pha' && e.phase !== 'giac' && !this.alive)) this.want.fill(0)
  }

  // ---------------------------------------------------------------- every frame

  /** `x`, `z`, `dist`: where the camera looks and from how far */
  sync(w: World, dt: number, time: number, x: number, z: number, dist: number) {
    this.pools.begin()
    this.nodes(w, dt, time)
    const { props, pm } = this
    for (let i = 0; i < props.length; i++) {
      const q = props[i]
      if (q.off) continue
      const j = i * 16, c = q.r ? Cover.by(pm[j + 12], pm[j + 13], pm[j + 14], q.r, q.h) : 0
      if (c > 0.02) q.pool.thin().copy(pm, j, i * 1.7, 0, 0, c * 0.85); else q.pool.copy(pm, j, i * 1.7)
    }
    this.strew(w, x, z)
    for (const all of this.strewn.values()) for (let i = 0; i < all.length; i++) {
      const q = all[i], c = q.r ? Cover.by(q.m[12], q.m[13], q.m[14], q.r, q.h) : 0
      if (c > 0.02) q.pool.thin().copy(q.m, 0, i * 1.7, 0, 0, c * 0.85); else q.pool.copy(q.m, 0, i * 1.7)
    }
    this.camps(w, dt, time, x, z)
    // the post of every place with a name
    for (const q of PLACES) if (Math.abs(q.x - x) < 170 && Math.abs(q.z - z) < 170) { const o = postOf(w, q.name); if (o) { const y = w.land.y(o.x, o.z), c = Cover.by(o.x, y, o.z, 2.2, 3.2), p = this.pools.get(BY_SEA.has(q.name) ? 'pbienDao-0' : 'ptramNgua-0'); (c > 0.02 ? p.thin() : p).put(o.x, y - 0.05, o.z, 0.4, 1, 1, 1, 0, o.x, 0, c * 0.8) } }
    this.lairs(w, dt, time, x, z)
    this.fleet(w, dt, time)
    this.animals(w, dt, time, x, z, dist > 52)
    this.pools.end()
  }

  private nodes(w: World, dt: number, time: number) {
    const all = w.s.wilds, { land } = w
    if (this.of !== all || this.grown.length !== all.length) {
      // the country has changed round about: whatever was there before keeps its state
      const was = this.of, n = all.length, old = { grown: this.grown, fell: this.fell, still: this.still, clear: this.clear, lean: this.lean, m: this.m, which: this.which, left: this.left, ys: this.ys }, place = new Map<number, number>()
      if (was) for (let i = 0; i < was.length; i++) place.set(was[i].id, i)
      this.of = all; this.grown = new Float32Array(n); this.fell = new Float32Array(n).fill(9); this.still = new Uint8Array(n); this.clear = new Float32Array(n); this.lean = new Float32Array(n); this.m = new Float32Array(n * 16)
      this.which = new Array(n); this.left = new Array(n); this.ys = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        const o = all[i], j = place.get(o.id)
        if (j !== undefined && was![j].kind === o.kind) {
          this.grown[i] = old.grown[j]; this.fell[i] = old.fell[j]; this.still[i] = old.still[j]; this.clear[i] = old.clear[j]; this.lean[i] = old.lean[j]; this.ys[i] = old.ys[j]; this.which[i] = old.which[j]; this.left[i] = old.left[j]
          for (let k = 0, a = i * 16, b = j * 16; k < 16; k++) this.m[a + k] = old.m[b + k]
          continue
        }
        this.which[i] = this.pools.get(`w${o.kind}-${((o.variant % 3) + 3) % 3}`); this.left[i] = this.stumps(o.kind) ? this.pools.get(`s${o.kind}-0`) : null
        this.ys[i] = land.y(o.x, o.z); this.grown[i] = this.share(o)
      }
    }
    const { grown, fell, still, clear, m, which, left, ys } = this
    for (let i = 0; i < all.length; i++) {
      const n = all[i], hit = n.hitT < 0.4, size = TALL[n.kind]
      if (size && n.left > 0) {
        const c = Cover.by(n.x, ys[i], n.z, size[0], size[1], size[0] * 0.8)
        if (c > 0 || clear[i] > 0) {
          clear[i] = Math.abs(c - clear[i]) < 0.01 ? c : damp(clear[i], c, 7, dt)
          if (clear[i] > 0.02 && still[i] && !hit) { which[i].thin().put(n.x, ys[i], n.z, n.yaw, grown[i], grown[i], grown[i], 0, i * 1.3, 0, clear[i] * 0.93); continue }
        }
      }
      if (still[i] && !hit && n.left > 0) { which[i].copy(m, i * 16, i * 1.3); continue }
      const want = this.share(n), was = grown[i], y = ys[i], tall = !!size
      // the last blow: a tree comes down whole, anything else is simply used up
      if (want === 0 && was > 0.3 && fell[i] > 8) { fell[i] = 0; this.lean[i] = this.away(w, n) }
      if (n.left > 0) fell[i] = 9
      if (fell[i] < TIMBER + CLEARED) fell[i] += dt
      const timber = tall && fell[i] < TIMBER + CLEARED
      if (!timber) grown[i] = Math.abs(want - was) < 0.002 ? want : damp(was, want, want > was ? 3.2 : 13, dt)
      const g = grown[i], k = hit ? Math.exp(-n.hitT * 9) : 0
      if (g < 0.45 || timber) left[i]?.put(n.x, y, n.z, n.yaw, 1, 1, 1, 0, i)
      still[i] = 0
      if (timber) {
        const t = min(1, fell[i] / TIMBER), u = smooth(TIMBER + CLEARED, TIMBER + 0.12, fell[i]), a = t * t * 1.5 + (t >= 1 ? 0.03 * sin((fell[i] - TIMBER) * 30) * u : 0)
        M.makeRotationAxis(AXIS.set(cos(this.lean[i]), 0, -sin(this.lean[i])), a).multiply(R.makeRotationY(n.yaw)).scale(S.setScalar(max(0.001, g * u))).setPosition(n.x, y + 0.3 * (1 - t), n.z)
        which[i].copy(M.elements, 0, i * 1.3)
        if (fell[i] >= TIMBER + CLEARED) grown[i] = 0
      } else if (g > 0.04) {
        const lean = sin(n.hitT * 42) * k * (tall ? 0.06 : 0.16)
        which[i].put(n.x, y, n.z, n.yaw, g * (1 + k * 0.05), g * (1 - k * 0.09 * cos(n.hitT * 30)), g * (1 + k * 0.05), 0, i * 1.3, 0, 0, lean * 0.6, lean)
        if (g === want && !hit) { still[i] = 1; lay(m, i * 16, n.x, y, n.z, n.yaw, g) }
      }
    }
  }
  /** from the nearest pair of hands to the tree */
  private away(w: World, n: Wild) {
    let bd = 30, a = n.yaw
    const see = (x: number, z: number) => { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; a = Math.atan2(n.x - x, n.z - z) } }
    see(w.s.self.x, w.s.self.z)
    for (const p of w.s.pals) if (!p.gone) see(p.x, p.z)
    for (const v of w.s.folk) see(v.x, v.z)
    return a
  }
  private which: Pool[] = []
  private left: (Pool | null)[] = []
  private ys = new Float32Array(0)
  /** trees keep their size longer than heaps do */
  private share(n: Wild) { return n.left <= 0 ? 0 : TALL[n.kind] ? 0.84 + 0.16 * (n.left / n.max) : 0.6 + 0.4 * (n.left / n.max) }

  private camps(w: World, dt: number, time: number, x: number, z: number) {
    const { camps } = w.land, p = this.pools.get('ptrai-0')
    this.lamps.length = 0
    for (let i = 0; i < camps.length; i++) {
      const c = camps[i], m = w.s.mates.find(q => q.id === c.hero), here = !m || m.state === 'xa' || m.state === 'gap' ? 1 : 0
      // he has folded his mat and come along
      const g = (this.camp[i] = this.camp[i] < 0 ? here : damp(this.camp[i], here, 2.5, dt))
      if (g < 0.03 || Math.abs(c.x - x) > 130 || Math.abs(c.z - z) > 130) continue
      const y = w.land.y(c.x, c.z)
      p.put(c.x, y - 0.03, c.z, c.yaw, g, g, g, 0, i)
      const sn = sin(c.yaw), cs = cos(c.yaw)
      this.lamps.push({ x: c.x + 1.35 * cs + 1.15 * sn, y: y + 1, z: c.z - 1.35 * sn + 1.15 * cs, r: 8, color: [1, 0.56, 0.22], power: 0.6 * g + 0.05 * sin(time * 8 + i) })
    }
  }

  /** what stands at the lairs near by, and the pennants along the border of the territory */
  private posts: { x: number; y: number; z: number; ok: boolean }[] = []
  private rings = new Map<string, { x: number; y: number; z: number; ok: boolean }>()
  private wide = 0
  private fallen = new Map<number, number>()
  private lairs(w: World, dt: number, time: number, x: number, z: number) {
    const { land } = w
    for (const L of w.s.lairs) {
      const over = L.kind === 'trai' && L.left <= 0, was = this.fallen.get(L.id), k = was === undefined ? (over ? 1 : 0) : damp(was, over ? 1 : 0, 3, dt)
      this.fallen.set(L.id, k)
      for (let i = 0; i < L.props.length; i++) {
        const q = L.props[i], y = land.y(q.x, q.z) - 0.06, c = q.what === 'leuGiac' ? Cover.by(q.x, y, q.z, 2.3, 2.8) : q.what === 'hangThu' ? Cover.by(q.x, y, q.z, 2.4, 2.4) : 0, p = this.pools.get(`p${q.what}-0`)
        // a tent whose people are gone comes down
        const h = q.s * (1 - 0.78 * k), pool = c > 0.02 ? p.thin() : p
        pool.put(q.x, y, q.z, q.yaw, q.s * (1 + 0.12 * k), h, q.s * (1 + 0.12 * k), 0, i, 0, c * 0.8, 0.05 * k, 0.1 * k * (i % 2 ? 1 : -1))
      }
      if (L.kind !== 'trai' || k > 0.98) continue
      const y = land.y(L.x, L.z)
      this.pools.get('pbepTrai-0').put(L.x, y - 0.02, L.z, L.yaw, 1, 1 - k * 0.8, 1, 0, L.x)
      this.lamps.push({ x: L.x, y: y + 1, z: L.z, r: 10, color: [1, 0.56, 0.22], power: (0.8 + 0.06 * sin(time * 9 + L.x)) * (1 - k) })
    }
    if (this.fallen.size > 40) this.fallen.clear()
    const r = w.lairs.reach()
    if (r !== this.wide) { this.wide = r; this.posts.length = 0 }
    // round every outpost the same pennants, but not where its land meets other land of ours
    for (const b of w.s.works) if (b.kind === 'don' && !b.ruined) {
      const R = LAND[b.level - 1], d = hypot(x - b.x, z - b.z)
      if (Math.abs(d - R) > 80) continue
      const n = Math.round((TAU * R) / 19), here = Math.round((Math.atan2(x - b.x, z - b.z) / TAU) * n), pool = this.pools.get('pcoBien-0')
      for (let i = here - 6; i <= here + 6; i++) {
        const j = ((i % n) + n) % n, k = `${b.id}:${b.level}:${j}`
        let q = this.rings.get(k)
        if (!q) { const a = (j / n) * TAU, px = b.x + sin(a) * R, pz = b.z + cos(a) * R, y = land.y(px, pz); if (this.rings.size > 900) this.rings.clear(); this.rings.set(k, (q = { x: px, y, z: pz, ok: y > 0.3 && land.slope(px, pz) < 0.6 && hypot(px, pz) > r && outside(w.s, px, pz) > -2 })) }
        if (q.ok) pool.put(q.x, q.y - 0.05, q.z, 0.5 + sin(j * 2.1) * 0.3, 1, 1, 1, 0, j)
      }
    }
    if (r < HALF + 20 || Math.abs(hypot(x, z) - r) > 80) return
    const n = Math.round((TAU * r) / 19), here = Math.round((Math.atan2(x, z) / TAU) * n), pool = this.pools.get('pcoBien-0')
    for (let i = here - 5; i <= here + 5; i++) {
      const j = ((i % n) + n) % n
      let q = this.posts[j]
      if (!q) { const a = (j / n) * TAU, px = sin(a) * r, pz = cos(a) * r, y = land.y(px, pz); q = this.posts[j] = { x: px, y, z: pz, ok: y > 0.3 && land.slope(px, pz) < 0.6 && !(Math.abs(px) < HALF && Math.abs(pz) < HALF) } }
      if (q.ok) pool.put(q.x, q.y - 0.05, q.z, 0.5 + sin(j * 2.1) * 0.3, 1, 1, 1, 0, j)
    }
  }

  /** a living world: its boats go when the fight is over, whatever the hour */
  private alive = false
  private fleet(w: World, dt: number, time: number) {
    const s = w.s, p = this.pools.get('pthuyenGiac-0')
    this.alive = !!s.life
    for (let g = 0; g < 8; g++) {
      // after a rout they wait for those who are still running
      const go = this.want[g] ? 1 : s.phase === 'chieu' && s.t < 9 && w.army.raiders() > 0 ? this.come[g] : 0
      this.come[g] = clamp(this.come[g] + clamp(go - this.come[g], -dt / 6, dt / 2.4))
    }
    for (const b of this.boats) {
      const c = this.come[b.gate]
      if (c <= 0.001) continue
      // in under full way, braked by the sand
      const k = clamp((c * (1 + b.late) - b.late * 0.6)), far = (1 - k) ** 2, nod = sin(time * 1.1 + b.x) * 0.02 + (c < 1 && c > 0.9 ? (1 - c) * 0.6 : 0)
      const x = b.x + b.ox * far, z = b.z + b.oz * far, up = smooth(0, 0.12, k)
      p.put(x, WATER + 0.02 + sin(time * 1.3 + b.z) * 0.05 + k * k * 0.12 - (1 - up) * 1.2, z, b.yaw, up, up, up, 0, b.x, 0, 0, -nod, sin(time * 0.9 + b.z) * 0.025)
    }
  }

  private animals(w: World, dt: number, time: number, cx: number, cz: number, high: boolean) {
    const s = w.s, out = s.life ? quiet(s) && s.phase !== 'dem' : s.phase === 'sang' || s.phase === 'thang' || s.phase === 'rangDong'
    for (const b of this.herd) {
      b.seen = damp(b.seen, out && b.home ? 1 : 0, 3, dt)
      if (b.seen < 0.02) continue
      const dx = b.tx - b.x, dz = b.tz - b.z, d = hypot(dx, dz)
      let go = 0
      if (d > 0.15) {
        const k = min(b.speed * dt, d) / d
        go = 1; b.x += dx * k; b.z += dz * k
        b.face = wrapAngle(b.face + clamp(wrapAngle(Math.atan2(dx, dz) - b.face), -4 * dt, 4 * dt))
      } else if ((b.wait -= dt) < 0) {
        // round the house, never through it
        b.wait = this.rng.range(1.5, 7)
        const a = Math.atan2(b.x - b.hx, b.z - b.hz) + this.rng.range(-0.8, 0.8), r = b.r + this.rng.range(-0.3, 1.6), x = b.hx + sin(a) * r, z = b.hz + cos(a) * r
        if (w.land.open(x, z) && w.grid.at[w.grid.cz(z) * N + w.grid.cx(x)] < 0) { b.tx = x; b.tz = z }
      }
      b.y = w.land.y(b.x, b.z)
      if (go) b.phase = (b.phase + dt * (this.pace.get(b.k) ?? 8)) % (TAU * 64); else b.phase += (Math.round(b.phase / PI) * PI - b.phase) * min(1, dt * 8)
      this.pools.get(`c${b.k}-0`).put(b.x, b.y, b.z, b.face, b.seen, b.seen, b.seen, 0, b.phase, STILL)
    }
    // a skein of egrets, by day only; each time it crosses where one happens to look
    const f = this.flock, day = out || (s.life ? s.phase === 'sang' : s.phase === 'giac')
    f.t += dt * 0.021
    if (f.t > 1.5) { f.t = 0; f.x = cx; f.z = cz - 14 + this.rng.range(-14, 8); f.way = this.rng.sign() }
    // not when the camera itself flies lower than they do
    if (f.t < 1 && day && high) {
      const p = this.pools.get('cco-0')
      for (let i = 0; i < 7; i++) {
        const side = i % 2 ? 1 : -1, row = Math.ceil(i / 2), x = f.x + f.way * (-95 + f.t * 190 - row * 2.6), z = f.z + sin(f.t * 5) * 6 + side * row * 1.9
        p.put(x, max(0, w.land.y(x, z)) + 17 + sin(time * 0.8 + i) * 0.5, z, (f.way * PI) / 2, 0.9, 0.9, 0.9, 0, i * 0.9, 6.5)
      }
    }
  }
}
const M = new THREE.Matrix4(), R = new THREE.Matrix4(), AXIS = new THREE.Vector3(), S = new THREE.Vector3()
