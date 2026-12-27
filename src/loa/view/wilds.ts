/**
 * All that stands on the land and was not built: what can be gathered and what is left of it, bushes and stones and
 * flowers, the camps of those who are not with us yet, the boats that bring the enemy, and the animals of the village.
 */
import * as THREE from 'three'
import type { Lamp } from '../../render/stage.ts'
import { LITE } from '../../render/uber.ts'
import { Rng, TAU, clamp, damp, smooth, wrapAngle } from '../../core/math.ts'
import { critterModel, type Critter } from '../../models/world.ts'
import { CELL, HALF, N, WATER, type Biome, type NodeKind, type Wild, type World } from '../core/types.ts'
import { NODE } from '../core/data.ts'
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
    for (const k of new Set([...SOW.map(q => q[0]), 'trai', 'ai', 'thuyenGiac'])) { this.pools.get(`p${k}-0`); yield k }
    for (const k of ['buiCay', 'lau']) this.pools.get(`p${k}-0`).thin()
    for (const k of [...HERD.map(h => h[0]), 'co']) { this.pools.get(`c${k}-0`); yield k }
  }
  private has = new Map<NodeKind, boolean>()
  private stumps(k: NodeKind) { let h = this.has.get(k); if (h === undefined) this.has.set(k, (h = !!wildStump(k))); return h }

  // ---------------------------------------------------------------- a new land

  load(w: World) {
    const { land, s } = w, rng = new Rng(land.seed * 131 + 7), all: { k: Prop; x: number; y: number; z: number; yaw: number; s: number }[] = []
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

  /** Something was built or has fallen: what is soft gives way, and the animals look for their houses. */
  built(w: World) {
    const { at } = w.grid
    for (const q of this.props) q.off = at[q.cell] >= 0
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
    else if (e.t === 'pha' && e.phase !== 'giac') this.want.fill(0)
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
    this.camps(w, dt, time)
    this.fleet(w, dt, time)
    this.animals(w, dt, time, x, z, dist > 52)
    this.pools.end()
  }

  private nodes(w: World, dt: number, time: number) {
    const all = w.s.wilds, { land } = w
    if (this.of !== all || this.grown.length !== all.length) {
      this.of = all; this.grown = new Float32Array(all.length); this.fell = new Float32Array(all.length).fill(9); this.still = new Uint8Array(all.length); this.clear = new Float32Array(all.length); this.lean = new Float32Array(all.length); this.m = new Float32Array(all.length * 16)
      this.which = all.map(n => this.pools.get(`w${n.kind}-${((n.variant % 3) + 3) % 3}`)); this.left = all.map(n => (this.stumps(n.kind) ? this.pools.get(`s${n.kind}-0`) : null))
      this.ys = Float32Array.from(all, n => land.y(n.x, n.z))
      for (let i = 0; i < all.length; i++) this.grown[i] = this.share(all[i])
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

  private camps(w: World, dt: number, time: number) {
    const { camps } = w.land, p = this.pools.get('ptrai-0')
    this.lamps.length = 0
    for (let i = 0; i < camps.length; i++) {
      const c = camps[i], m = w.s.mates.find(q => q.id === c.hero), here = !m || m.state === 'xa' || m.state === 'gap' ? 1 : 0
      // he has folded his mat and come along
      const g = (this.camp[i] = this.camp[i] < 0 ? here : damp(this.camp[i], here, 2.5, dt))
      if (g < 0.03) continue
      const y = w.land.y(c.x, c.z)
      p.put(c.x, y - 0.03, c.z, c.yaw, g, g, g, 0, i)
      const sn = sin(c.yaw), cs = cos(c.yaw)
      this.lamps.push({ x: c.x + 1.35 * cs + 1.15 * sn, y: y + 1, z: c.z - 1.35 * sn + 1.15 * cs, r: 8, color: [1, 0.56, 0.22], power: 0.6 * g + 0.05 * sin(time * 8 + i) })
    }
  }

  private fleet(w: World, dt: number, time: number) {
    const s = w.s, p = this.pools.get('pthuyenGiac-0')
    for (let g = 0; g < 8; g++) {
      // after a rout they wait for those who are still running
      const go = this.want[g] ? 1 : s.phase === 'chieu' && s.t < 9 && s.foes.n > 0 ? this.come[g] : 0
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
    const s = w.s, out = s.phase === 'sang' || s.phase === 'thang' || s.phase === 'rangDong'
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
    const f = this.flock, day = out || s.phase === 'giac'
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
