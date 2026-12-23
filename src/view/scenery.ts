/** Everything that stands on the island without a rule attached: trees, flowers, boats, wells, animals. */
import type * as THREE from 'three'
import { critterModel, decorModel, type Critter, type Decor } from '../models/world.ts'
import type { SwarmModel } from '../models/types.ts'
import type { Board, Tile } from '../sim/board.ts'
import { RIVERS, borderAngle, innerEdge, ringEdge } from '../sim/board.ts'
import { Rng, TAU, clamp, damp, wrapAngle } from '../core/math.ts'
import type { GameState } from '../core/types.ts'
import { Batch, Batches } from './batch.ts'
import type { Lamp } from '../render/stage.ts'

interface Thing { d: Decor; tile: number; x: number; z: number; yaw: number; s: number; /** hidden when the tile is built on */ soft: boolean; float: boolean; /** where it stands, ready to be drawn */ m?: Float32Array; off?: boolean }

/** Point on a tile: s 0..1 along the arc, v 0..1 outward. */
function on(t: Tile, s: number, v: number) {
  const a0 = t.a0 + (t.a1 - t.a0) * s, r = innerEdge(t.ring, a0) + (ringEdge(t.ring, a0) - innerEdge(t.ring, a0)) * v
  const a = borderAngle(t.ring, t.idx, r) + (borderAngle(t.ring, t.idx + 1, r) - borderAngle(t.ring, t.idx, r)) * s
  return { x: Math.cos(a) * r, z: Math.sin(a) * r }
}

export class Scenery {
  lamps: Lamp[] = []
  private things: Thing[] = []
  private batch: Batches<Decor>
  private info = new Map<Decor, { height: number; lamps: [number, number, number][] }>()
  /** heights of the land and what is built on it when the places were last worked out */
  private was = new Float32Array(256).fill(-99)

  constructor(scene: THREE.Scene, board: Board) {
    this.batch = new Batches(scene, k => { const m = decorModel(k); this.info.set(k, m); return m.geo })
    const rng = new Rng(21), { tiles } = board
    const put = (d: Decor, t: Tile, s: number, v: number, scale = 1, soft = false, float = false) => {
      const p = on(t, s, v)
      this.things.push({ d, tile: t.id, ...p, yaw: rng.range(0, TAU), s: scale * rng.range(0.9, 1.12), soft, float })
    }
    const free = (x: number, z: number, r: number) => this.things.every(q => q.soft || Math.hypot(q.x - x, q.z - z) > r)

    // the plaza: palms beside the communal house, the New Year pole
    for (const [x, z] of [[-5.6, -2.9], [5.6, -2.9]]) this.things.push({ d: 'cau', tile: 0, x, z, yaw: x, s: 0.95, soft: false, float: false })
    this.things.push({ d: 'cayNeu', tile: 0, x: 5.5, z: 2.6, yaw: 0.4, s: 1, soft: false, float: false })
    this.things.push({ d: 'chum', tile: 0, x: -5.9, z: -0.9, yaw: 0.8, s: 0.9, soft: false, float: false })

    // two great trees at the back, where they frame the village and hide nothing
    const north = (ring: number, a: number) => board.tileAtPolar(ring === 1 ? 10 : 16, a)
    put('gao', north(1, -TAU * 0.29), 0.5, 0.25)
    put('da', north(2, -TAU * 0.17), 0.12, 0.3)

    const outer = tiles.filter(t => t.ring >= 1 && t.ring <= 4 && t.kind === 'dat')
    // tall things sit in tile corners on the inner side, so every tile stays free for a building
    const corner = () => (rng.chance(0.5) ? rng.range(0.05, 0.1) : rng.range(0.9, 0.95))
    const scatter = (d: Decor, n: number, rings: number[], scale = 1, gap = 5) => {
      for (let k = 0, tries = 0; k < n && tries < 80; tries++) {
        const t = rng.pick(outer)
        if (!rings.includes(t.ring) || t.node) continue
        // nothing tall right in front of the camera
        const s = corner(), v = rng.range(0.14, 0.24), p = on(t, s, v)
        if (p.z > 20 || !free(p.x, p.z, gap)) continue
        put(d, t, s, v, scale); k++
      }
    }
    scatter('cau', 7, [1, 2, 3]); scatter('chuoi', 6, [2, 3, 4], 0.9); scatter('cayRom', 3, [2, 3], 0.9); scatter('gieng', 1, [2]); scatter('chum', 3, [1, 2], 0.85, 4)
    for (const t of outer) {
      const n = rng.int(1, 3)
      for (let i = 0; i < n; i++) put(rng.chance(0.62) ? 'coDai' : 'hoaDong', t, rng.range(0.08, 0.92), rng.chance(0.5) ? rng.range(0.08, 0.2) : rng.range(0.5, 0.7), 1, true)
    }
    // the shore
    for (const t of tiles.filter(t => t.ring === 5)) {
      if (t.kind === 'song') continue
      if (rng.chance(0.7)) put('lau', t, rng.range(0.1, 0.9), rng.range(0.1, 0.35))
      if (rng.chance(0.55)) put('sen', t, rng.range(0.2, 0.8), rng.range(0.4, 0.8), 1, false, true)
    }
    RIVERS.forEach((r, i) => {
      const a = r.a + (i === 1 ? 0.16 : -0.15), R = 41
      this.things.push({ d: 'thuyen', tile: -1, x: Math.cos(a) * R, z: Math.sin(a) * R, yaw: -a + 0.5, s: 1, soft: false, float: true })
    })
  }

  /** The places are only worked out again when the land has moved; what floats is moved every frame. */
  sync(s: GameState, waterY: number, time: number) {
    let moved = false
    for (const t of s.tiles) {
      const v = Math.fround(t.y + (t.building >= 0 ? 100 : 0))
      if (this.was[t.id] !== v) { this.was[t.id] = v; moved = true }
    }
    if (moved) this.lamps.length = 0
    this.batch.begin()
    for (const q of this.things) {
      if (!q.float && !moved) { if (!q.off) this.batch.get(q.d).put(q.m!, q.x * 0.7 + q.z * 0.4); continue }
      q.off = q.soft && s.tiles[q.tile].building >= 0
      if (q.off) continue
      const ground = q.tile < 0 ? -4 : s.tiles[q.tile].y
      let y = ground, roll = 0
      if (q.float) {
        if (waterY < ground + 0.12) y = ground + 0.04
        else { y = waterY + Math.sin(time * 1.1 + q.x) * 0.05; roll = Math.sin(time * 0.9 + q.z) * 0.03 }
      }
      Batch.lay((q.m ??= new Float32Array(16)), q.x, y, q.z, q.yaw, q.s, roll)
      this.batch.get(q.d).put(q.m, q.x * 0.7 + q.z * 0.4)
      if (!moved) continue
      const i = this.info.get(q.d)
      if (i) for (const l of i.lamps) this.lamps.push({ x: q.x + l[0] * q.s, y: y + l[1] * q.s, z: q.z + l[2] * q.s, r: 7, color: [1, 0.6, 0.25], power: 0.5 })
    }
    this.batch.end()
  }
}

interface Beast { k: Critter; x: number; y: number; z: number; face: number; tx: number; tz: number; wait: number; home: number; s: number; seen: number }
const HERD: [Critter, number, number][] = [['trau', 2, 1.5], ['lon', 3, 1.6], ['gaTrong', 1, 1.8], ['gaMai', 2, 1.4]]

/** Animals potter about on empty tiles by day and are brought in at dusk. Egrets cross the sky. */
export class Animals {
  private herd: Beast[] = []
  private birds = Array.from({ length: 7 }, (_, i) => ({ k: i }))
  private batch: Batches<Critter>
  private model = new Map<Critter, SwarmModel>()
  private rng = new Rng(5)
  private board: Board
  constructor(scene: THREE.Scene, board: Board) {
    this.board = board
    this.batch = new Batches(scene, k => { const m = critterModel(k); this.model.set(k, m); return m.geo })
    for (const [k, n, s] of HERD) for (let i = 0; i < n; i++) this.herd.push({ k, x: 0, y: 0, z: 0, face: 0, tx: 0, tz: 0, wait: 0, home: -1, s: 1, seen: 0 })
  }

  *build() { yield* this.batch.build([...HERD.map(h => h[0]), 'co']) }

  private settle(s: GameState, b: Beast) {
    const open = this.board.tiles.filter(t => t.kind === 'dat' && t.ring <= 3 && !t.node && s.tiles[t.id].building < 0)
    b.home = open.length ? this.rng.pick(open).id : 0
    const t = this.board.tiles[b.home]
    b.x = b.tx = t.cx; b.z = b.tz = t.cz; b.y = s.tiles[b.home].y
  }

  sync(s: GameState, dt: number, time: number) {
    const out = s.phase === 'ngay' || s.phase === 'thang' || (s.phase === 'rangDong' && s.t > 2)
    this.batch.begin()
    for (const b of this.herd) {
      if (b.home < 0 || (out && b.seen < 0.02) || (b.home > 0 && s.tiles[b.home].building >= 0 && b.seen < 0.02)) this.settle(s, b)
      b.seen = damp(b.seen, out && s.tiles[b.home].building < 0 ? 1 : 0, 3.5, dt)
      if (b.seen < 0.02) continue
      const info = HERD.find(h => h[0] === b.k)!, speed = info[2]
      const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz)
      let moving = 0
      if (d > 0.15) {
        const k = Math.min(speed * dt, d) / d
        b.x += dx * k; b.z += dz * k; moving = 1
        b.face = wrapAngle(b.face + clamp(wrapAngle(Math.atan2(dx, dz) - b.face), -4 * dt, 4 * dt))
      } else if ((b.wait -= dt) < 0) {
        b.wait = this.rng.range(1.5, 6)
        const t = this.board.tiles[b.home], p = on(t, this.rng.range(0.25, 0.75), this.rng.range(0.25, 0.65))
        b.tx = p.x; b.tz = p.z
      }
      b.y = damp(b.y, s.tiles[b.home].y, 12, dt)
      const g = this.batch.get(b.k), pace = this.model.get(b.k)!.pace
      g.push(b.x, b.y, b.z, b.face, b.seen, b.seen, b.seen, 0, b.home, moving ? pace : 0.0001)
    }
    // a skein of egrets, day and dawn only
    const u = (time * 0.021) % 1.6
    if (u < 1 && out) for (const q of this.birds) {
      const side = q.k % 2 ? 1 : -1, row = Math.ceil(q.k / 2)
      const x = -95 + u * 190 - row * 2.6, z = -26 + Math.sin(u * 5) * 6 + side * row * 1.9
      this.batch.get('co').push(x, 21 + Math.sin(time * 0.8 + q.k) * 0.5, z, Math.PI / 2, 1.25, 1.25, 1.25, 0, q.k * 0.9, 6.5)
    }
    this.batch.end()
  }
}
