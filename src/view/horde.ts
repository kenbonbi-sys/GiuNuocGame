/** Enemies: small ones in batches, bosses as puppets, and the moment of dying for both. */
import type * as THREE from 'three'
import { swarmModel } from '../models/swarm.ts'
import { makeBoss } from '../models/bosses.ts'
import type { BossPuppet, SwarmModel } from '../models/types.ts'
import type { Enemy, EnemyKind, GameState, SimEvent } from '../core/types.ts'
import { DRAFT } from '../sim/sim.ts'
import { ENEMY } from '../core/data.ts'
import { clamp } from '../core/math.ts'
import { Batches } from './batch.ts'

type Small = 'tom' | 'cua' | 'echNo' | 'maDa' | 'aoAnh' | 'thuongLuong'
type Boss = 'hoTinh' | 'mocTinh' | 'nguTinh'
const isBoss = (k: EnemyKind): k is Boss => k === 'hoTinh' || k === 'mocTinh' || k === 'nguTinh'
const FALL = 0.42, BOSS_FALL = 3.2

export class Horde {
  private batch: Batches<Small>
  private model = new Map<Small, SwarmModel>()
  /** built puppets, and which enemy wears each one now (-1 = nobody): endless nights bring twins */
  private boss = new Map<Boss, { p: BossPuppet; id: number }[]>()
  private last = new Map<number, Enemy>()
  private dying: { e: Enemy; t: number }[] = []
  private scene: THREE.Scene

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.batch = new Batches(scene, k => { const m = swarmModel(k); this.model.set(k, m); return m.geo }, 1)
  }

  *build() {
    yield* this.batch.build(['tom', 'cua', 'echNo', 'maDa', 'aoAnh', 'thuongLuong'])
    for (const k of ['hoTinh', 'mocTinh', 'nguTinh'] as const) { this.prepare(k); yield k }
  }
  /** Build bosses before they are needed, so an entrance does not stutter. */
  prepare(k: EnemyKind | null, n = 1) {
    if (!k || !isBoss(k)) return
    const all = this.boss.get(k) ?? []
    this.boss.set(k, all)
    while (all.length < n) {
      const p = makeBoss(k)
      p.group.visible = false
      this.scene.add(p.group)
      all.push({ p, id: -1 })
    }
  }
  /** the jointed figure of a boss, built if need be; null for small foes */
  puppet(k: EnemyKind) { this.prepare(k); return isBoss(k) ? this.boss.get(k)![0].p : null }

  /** The puppet this very enemy wears, from its arrival to the end of its fall. */
  private wear(e: Enemy) {
    const k = e.kind as Boss
    this.prepare(k)
    const all = this.boss.get(k)!
    let w = all.find(q => q.id === e.id) ?? all.find(q => q.id < 0)
    if (!w) { this.prepare(k, all.length + 1); w = all[all.length - 1] }
    w.id = e.id
    w.p.group.visible = true
    return w
  }

  on(e: SimEvent) {
    if (e.t !== 'chet') return
    // the state has already let go of it: find the body we drew last frame at that spot
    let best: Enemy | null = null, bd = 9
    for (const q of this.last.values()) if (q.kind === e.kind && q.hp <= 0) { const d = Math.hypot(q.x - e.x, q.z - e.z); if (d < bd) { bd = d; best = q } }
    if (best) { this.last.delete(best.id); this.dying.push({ e: best, t: 0 }) }
  }

  clear() { this.dying.length = 0; this.last.clear(); for (const all of this.boss.values()) for (const w of all) { w.p.group.visible = false; w.id = -1 } }

  sync(s: GameState, dt: number, time: number, night: number, waterY: number) {
    this.batch.begin()
    const used = new Set<BossPuppet>()
    for (const e of s.enemies) {
      this.last.set(e.id, e)
      if (isBoss(e.kind)) {
        const { p } = this.wear(e)
        used.add(p)
        p.update(dt, e, night)
      } else this.small(e, time, waterY, 0)
    }
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i], big = isBoss(d.e.kind), k = (d.t += dt) / (big ? BOSS_FALL : FALL)
      if (k >= 1) { this.dying.splice(i, 1); continue }
      if (big) {
        const { p } = this.wear(d.e)
        used.add(p)
        p.die(dt, k)
      } else this.small(d.e, time, waterY, k)
    }
    for (const all of this.boss.values()) for (const w of all) if (!used.has(w.p)) { w.p.group.visible = false; w.id = -1 }
    this.batch.end()
    if (this.last.size > s.enemies.length + 60) for (const [id, q] of this.last) if (q.hp <= 0) this.last.delete(id)
  }

  private small(e: Enemy, time: number, waterY: number, dead: number) {
    const kind = e.kind as Small, g = this.batch.get(kind), m = this.model.get(kind)!, info = ENEMY[kind]
    const born = clamp(e.age / 0.35)
    let y = e.y + e.air, pitch = 0, roll = 0, sy = 1, pace = e.speed > 0.1 ? (m.pace * e.speed) / info.sl : 0.0001
    if (e.swim) {
      // the rules use their own draft; sit as deep as the model asks for
      y += DRAFT[kind] - m.draft + Math.sin(time * 2.6 + e.seed * 40) * 0.07
      pace = Math.max(pace, m.pace * 0.8)
      if (y > waterY) y = waterY - m.draft
    }
    if (e.air > 0) { pitch = e.air * 1.1 + e.seed * 4; roll = e.air * 0.7 }
    else if (e.stranded > 0) { // flapping on its side in the mud
      roll = 1.15 + Math.sin(time * 15 + e.seed * 9) * 0.28; y += 0.2; pace = m.pace * 2
    } else if (e.stun > 0) roll = Math.sin(time * 26) * 0.16
    else if (e.attackT < 0.32) pitch = Math.sin((e.attackT / 0.32) * Math.PI) * 0.5
    if (e.bound > 0) { roll += Math.sin(time * 38 + e.seed * 9) * 0.09; pace = m.pace * 1.7 }
    const swell = kind === 'echNo' && e.attackT < 0.8 ? 1 + (e.attackT / 0.8) * 0.55 : 1
    if (dead) { sy = 1 - dead * 0.5; roll += dead * 1.4; y -= dead * 0.3 }
    // struck: it is squeezed flat and springs back
    const jolt = dead ? 0 : Math.exp(-e.hurtT * 13) * (e.hurtT < 0.5 ? 1 : 0), k = born * swell * (1 + jolt * 0.2)
    sy *= 1 - jolt * 0.3; pitch -= jolt * 0.32
    g.push(e.x, y, e.z, e.face, k, k * sy, k, dead ? 1 - dead : e.hurtT < 0.1 ? 0.95 : 0, e.seed * 60, pace, dead, pitch, roll)
  }
}
