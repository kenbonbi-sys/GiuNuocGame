/** Buildings, resource nodes and villagers, drawn from the state. */
import type * as THREE from 'three'
import { bundleModel, buildingModel, nodeModel, nodeStump, ruinModel, villagerModel } from '../models/world.ts'
import type { BuildingModel, SwarmModel } from '../models/types.ts'
import type { Board, NodeKind } from '../sim/board.ts'
import type { Building, BuildKind, GameState, Res } from '../core/types.ts'
import { BUILD_ORDER } from '../core/data.ts'
import { clamp, damp, smooth, wrapAngle } from '../core/math.ts'
import type { Lamp } from '../render/stage.ts'
import { Batches } from './batch.ts'

/** Houses turn their faces to the player; weapons and walls keep facing the water. */
const HOMELY: BuildKind[] = ['nhaSan', 'mieu', 'loDuc', 'ruong']
export function displayYaw(b: { kind: BuildKind; yaw: number }) {
  if (!HOMELY.includes(b.kind)) return b.yaw
  const back = Math.abs(b.yaw) > Math.PI / 2
  return back ? Math.sign(b.yaw) * (Math.PI - Math.abs(b.yaw)) * 0.6 : b.yaw * 0.6
}

/** Quick overshoot, then rest: 0 → 1. */
const pop = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 9.5))

type Id = `${BuildKind}${1 | 2 | 3}`

export class Village {
  lamps: Lamp[] = []
  /** a building that is only being thought about */
  ghost: { kind: BuildKind; tile: number } | null = null
  private model = new Map<Id, BuildingModel>()
  private base: Batches<Id>
  private head: Batches<Id>
  private ruin: Batches<BuildKind>
  private node: Batches<`${NodeKind}${0 | 1 | 2}`>
  private stump: Batches<NodeKind>
  private folk: Batches<'0' | '1' | '2' | '3'>
  private folkModel = new Map<string, SwarmModel>()
  private load: Batches<Res>
  /** how much of each node is showing, eased so that it shrinks and regrows */
  private grown: number[] = []
  private board: Board

  constructor(scene: THREE.Scene, board: Board) {
    this.board = board
    const get = (k: Id) => {
      let m = this.model.get(k)
      if (!m) this.model.set(k, (m = buildingModel(k.slice(0, -1) as BuildKind, +k.slice(-1) as 1 | 2 | 3)))
      return m
    }
    this.base = new Batches(scene, k => get(k).base)
    this.head = new Batches(scene, k => get(k).head!.geo)
    this.ruin = new Batches(scene, ruinModel)
    this.node = new Batches(scene, k => nodeModel(k.slice(0, -1) as NodeKind, +k.slice(-1) as 0 | 1 | 2))
    this.stump = new Batches(scene, nodeStump)
    this.folk = new Batches(scene, k => { const m = villagerModel(+k as 0 | 1 | 2 | 3); this.folkModel.set(k, m); return m.geo })
    this.load = new Batches(scene, bundleModel)
  }

  *build() {
    for (const k of BUILD_ORDER) for (const l of [1, 2, 3] as const) { const id = `${k}${l}` as Id; this.base.get(id); if (this.model.get(id)!.head) this.head.get(id); yield id }
    yield* this.ruin.build(BUILD_ORDER)
    for (const k of ['tre', 'da', 'dong'] as const) { this.stump.get(k); yield* this.node.build([`${k}0`, `${k}1`, `${k}2`]) }
    yield* this.folk.build(['0', '1', '2', '3'])
    yield* this.load.build(['tre', 'da', 'dong', 'lua'] as Res[])
  }

  modelOf(b: Building) { const k = `${b.kind}${b.level}` as Id; this.base.get(k); return this.model.get(k)! }

  sync(s: GameState, dt: number, time: number, night: number) {
    this.lamps.length = 0
    for (const g of [this.base, this.head, this.ruin, this.node, this.stump, this.folk, this.load]) g.begin()
    for (const b of s.buildings) this.building(s, b, time, night)
    if (this.ghost) this.dream(s, this.ghost, time)
    this.nodes(s, dt)
    this.people(s, time)
    for (const g of [this.base, this.head, this.ruin, this.node, this.stump, this.folk, this.load]) g.end()
  }

  private building(s: GameState, b: Building, time: number, night: number) {
    const y = s.tiles[b.tile].y, yaw = displayYaw(b), up = pop(clamp(b.age / 0.75))
    if (b.ruined) { this.ruin.get(b.kind).push(b.x, y, b.z, yaw, 1, 1, 1, clamp(0.5 - b.hurtT)); return }
    const k = `${b.kind}${b.level}` as Id, m = this.modelOf(b)
    // the wall reaches from one side of its tile to the other
    const t = this.board.tiles[b.tile], wide = b.kind === 'luyTre' ? ((t.a1 - t.a0) * Math.hypot(b.x, b.z)) / 6.9 : 1
    const shake = b.hurtT < 0.3 ? Math.sin(time * 70) * (0.3 - b.hurtT) * 0.14 : 0
    const flash = b.hurtT < 0.12 ? 0.55 : b.age < 0.25 ? 0.6 - b.age * 2.4 : 0
    // squash and stretch as it lands
    const sy = up, sx = 1 + (1 - up) * 0.25
    this.base.get(k).push(b.x, y, b.z, yaw, wide * sx, sy, sx, flash, b.id, 0, 0, shake, shake)
    if (m.head) {
      const p = m.head.pivot, sn = Math.sin(yaw), cs = Math.cos(yaw)
      const droop = b.disabled > 0 || b.flooded >= 0.5 ? 0.42 : 0
      const kick = b.sinceShot < 0.3 ? (1 - b.sinceShot / 0.3) ** 2 * (b.kind === 'thanCo' ? 0.7 : 0.3) : 0
      const hx = b.x + p[0] * cs + p[2] * sn - Math.sin(b.aim) * kick, hz = b.z - p[0] * sn + p[2] * cs - Math.cos(b.aim) * kick
      this.head.get(k).push(hx, y + p[1] * sy, hz, b.aim, sx, sy, sx, flash, b.id, 0, 0, droop)
    }
    if (night > 0.05 && b.flooded < 0.9) for (const l of m.lamps) {
      const sn = Math.sin(yaw), cs = Math.cos(yaw)
      this.lamps.push({ x: b.x + l[0] * cs + l[2] * sn, y: y + l[1], z: b.z - l[0] * sn + l[2] * cs, r: 7.5, color: b.kind === 'mieu' ? [0.35, 0.95, 0.8] : [1, 0.58, 0.24], power: b.disabled > 0 ? 0.1 : 0.5 + Math.sin(time * 7 + b.id) * 0.04 })
    }
  }

  /** pale, breathing, not quite there */
  private dream(s: GameState, g: { kind: BuildKind; tile: number }, time: number) {
    const t = this.board.tiles[g.tile], k = 1 - 0.55 / Math.hypot(t.cx, t.cz), x = t.cx * k, z = t.cz * k, out = Math.atan2(x, z), id = `${g.kind}1` as Id
    const yaw = displayYaw({ kind: g.kind, yaw: out }), y = s.tiles[g.tile].y, glow = 0.4 + 0.16 * Math.sin(time * 6)
    const wide = g.kind === 'luyTre' ? ((t.a1 - t.a0) * Math.hypot(x, z)) / 6.9 : 1, base = this.base.get(id), m = this.model.get(id)!
    base.push(x, y + 0.1, z, yaw, wide, 1, 1, glow, 0)
    if (!m.head) return
    const p = m.head.pivot, sn = Math.sin(yaw), cs = Math.cos(yaw)
    this.head.get(id).push(x + p[0] * cs + p[2] * sn, y + 0.1 + p[1], z - p[0] * sn + p[2] * cs, out, 1, 1, 1, glow, 0)
  }

  private nodes(s: GameState, dt: number) {
    for (const n of s.nodes) {
      const y = s.tiles[n.tile].y, want = n.left > 0 ? 0.62 + 0.38 * (n.left / n.max) : 0
      const g = (this.grown[n.id] = damp(this.grown[n.id] ?? want, want, want > (this.grown[n.id] ?? 0) ? 4 : 13, dt))
      const hit = n.hitT < 0.35 ? Math.exp(-n.hitT * 9) : 0
      n.hitT += dt
      if (g < 0.3) this.stump.get(n.kind).push(n.x, y, n.z, n.yaw)
      if (g > 0.04) {
        const rich = s.tiles[n.tile].silt ? 1.12 : 1
        this.node.get(`${n.kind}${(n.variant % 3) as 0 | 1 | 2}`).push(n.x, y, n.z, n.yaw, g * rich, g * rich * (1 + hit * 0.08), g * rich, hit * 0.5, n.id, 0, 0, Math.sin(n.hitT * 40) * hit * 0.09)
      }
    }
  }

  private people(s: GameState, time: number) {
    for (const v of s.villagers) {
      // indoors
      if (v.state === 'tron' && v.t > 0.4) continue
      const k = `${v.id % 4}` as '0' | '1' | '2' | '3', g = this.folk.get(k), pace = this.folkModel.get(k)!.pace
      const walking = v.state === 'di' || v.state === 've' || (v.state === 'tron' && v.t < 0.1) || s.phase === 'thang' || s.phase === 'rangDong'
      const size = v.state === 'tron' ? 1 - smooth(0, 0.4, v.t) : 1
      const work = v.state === 'lam' ? Math.abs(Math.sin(time * 5.2 + v.id)) * 0.3 : 0
      const cheer = s.phase === 'thang' ? Math.abs(Math.sin(time * 5 + v.id)) * 0.5 : 0
      g.push(v.x, v.y + cheer, v.z, wrapAngle(v.face), size, size, size, 0, v.id * 1.3, walking || v.state === 'lam' ? pace : 0.0001, 0, work)
      if (v.carry) this.load.get(v.carry).push(v.x, v.y, v.z, v.face)
    }
  }
}
