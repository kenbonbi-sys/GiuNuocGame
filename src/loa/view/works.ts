/**
 * What is built: houses and engines, ramparts put together out of posts and arms, gates that open for friends, ruins, and
 * the pale image of what the hand is about to put down. Also the lamps of all of it, for the night.
 */
import { gathering } from '../core/life.ts'
import type * as THREE from 'three'
import type { Lamp } from '../../render/stage.ts'
import { clamp, damp, smooth } from '../../core/math.ts'
import { WORK } from '../core/data.ts'
import { CELL, N, type Level, type Plan, type Work, type WorkKind, type World } from '../core/types.ts'
import type { BuildingModel } from '../models/types.ts'
import { PYRE, gateDoor, hearthDream, mayDaParts, PYRE_FIRE, ruin, wall, workModel } from '../models/town.ts'
import { cellLine } from '../sim/town.ts'
import { Fires } from '../fx/blaze.ts'
import { Cover, Pool, Pools, later, lay, uThought } from './crowd.ts'

const { sin, cos, max, min, PI } = Math
type L3 = 1 | 2 | 3
const three = (l: Level) => min(3, l) as L3
/** Quick overshoot, then rest: 0 → 1. */
const pop = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * cos(t * 9.5))
/** how far each weapon is thrown back by its own shot */
const KICK: Partial<Record<WorkKind, number>> = { choiNo: 0.22, noThan: 0.5, thanCo: 0.75 }
/** the four neighbours of a cell, and the yaw of an arm that reaches for each */
const SIDE = [[0, 1, 0], [1, 0, PI / 2], [0, -1, PI], [-1, 0, -PI / 2]] as const

/** Gates and their fire look outward, whichever way the plan was turned; all else stands as it was put. */
export function yawOf(b: { kind: WorkKind; turn: number; x: number; z: number }) {
  if (b.kind === 'cong') return b.turn & 1 ? (b.x >= 0 ? PI / 2 : -PI / 2) : b.z >= 0 ? 0 : PI
  return (-b.turn * PI) / 2
}

/** What is remembered of a building beside what the rules know. */
interface Seen { b: Work; y: number; yaw: number; sn: number; cs: number; m: BuildingModel | null; /** a wall: its post and arms, a matrix each */ parts: Float32Array | null; n: number; arms: Pool | null; post: Pool | null; /** a gate: how far it stands open, and what it wants */ open: number; want: number; /** how much of the crop shows; how high the pyre burns */ grown: number; /** how far it is seen through, because the chieftain stands behind it */ clear: number }

export class Works {
  lamps: Lamp[] = []
  /** the building whose board is open */
  opened = -1
  private scene: THREE.Scene
  private pools: Pools<string>
  private seen: Seen[] = []
  private known = new Map<number, Seen>()
  private mark = -1
  private look = 0
  /** see `later` */
  private late = 0
  /** how the pyres burn: more after each body */
  private heat = 0.3
  /** the line of cells being drawn */
  private cells: number[] = []
  private cellsOf = -1
  /** the fire has been lit */
  private hearth = false

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.pools = new Pools(k => {
      const [what, l] = k.split('-'), kind = what.slice(1) as WorkKind, n = +l as Level
      if (what === 'mo') return new Pool(scene, hearthDream(), 2)
      const geo = what[0] === 'b' ? workModel(kind as Exclude<WorkKind, 'luy'>, n).base : what[0] === 'h' ? workModel(kind as Exclude<WorkKind, 'luy'>, n).head!.geo : what[0] === 'r' ? ruin(kind)
        : what === 'post' ? wall(three(n)).post : what === 'arm' ? wall(three(n)).arm : what === 'leaf' ? gateDoor(three(n)).leaf : what === 'frame' ? mayDaParts(three(n)).frame.geo : mayDaParts(three(n)).beam.geo
      return new Pool(scene, geo, what === 'post' ? 160 : what === 'arm' ? 320 : kind === 'chong' ? 48 : 4)
    })
  }

  *build() {
    for (const k of Object.keys(WORK) as WorkKind[]) {
      if (k !== 'luy') for (let l = 1; l <= WORK[k].cost.length; l++) {
        const m = workModel(k, l as Level)
        this.pools.get(`b${k}-${l}`)
        if (k === 'mayDa') { this.pools.get(`frame-${l}`); this.pools.get(`xa-${l}`) } else if (m.head) this.pools.get(`h${k}-${l}`)
        // what the hand may be about to put down, and what may stand between him and the eye
        if (l === 1) for (const q of [`b${k}-1`, ...(k === 'mayDa' ? ['frame-1', 'xa-1'] : m.head ? [`h${k}-1`] : [])]) this.pools.get(q).thought()
        yield k + l
      }
      this.pools.get(`r${k}-1`)
    }
    for (const l of [1, 2, 3]) { this.pools.get(`post-${l}`); this.pools.get(`arm-${l}`); this.pools.get(`leaf-${l}`); yield 'luy' + l }
    for (const q of ['post-1', 'arm-1', 'leaf-1']) this.pools.get(q).thought()
    this.pools.get('post-1').thought().rehearse(); this.pools.get('mo-0').thought()
  }

  clear() { this.mark = -1; this.known.clear(); this.seen.length = 0; this.heat = 0.3; this.cellsOf = -1 }

  /** somebody was given to the fire */
  feed(n: number) { this.heat = min(1.25, this.heat + 0.1 + n * 0.07) }

  // ---------------------------------------------------------------- when something was built or has fallen

  /** true when anything stands otherwise than at the last look */
  changed(w: World): boolean {
    let h = w.s.works.length
    for (const b of w.s.works) h = (Math.imul(h, 31) + b.id * 16 + b.level * 2 + (b.ruined ? 1 : 0)) | 0
    if (h === this.mark) return false
    this.mark = h
    const old = this.known
    this.known = new Map(); this.seen.length = this.lamps.length = 0
    this.hearth = w.s.works.some(b => b.kind === 'loi')
    for (const b of w.s.works) {
      const was = old.get(b.id), yaw = yawOf(b), y = this.floor(w, b)
      const m = b.kind === 'luy' || b.ruined ? null : workModel(b.kind, b.level)
      const q: Seen = { b, y, yaw, sn: sin(yaw), cs: cos(yaw), m, parts: null, n: 0, arms: null, post: null, open: was?.open ?? 0, want: 0, grown: was?.grown ?? b.t, clear: was?.clear ?? 0 }
      if (b.kind === 'luy' && !b.ruined) this.rampart(w, q)
      this.known.set(b.id, q); this.seen.push(q)
      if (m) for (const l of m.lamps) {
        const shrine = b.kind === 'mieu', x = b.x + l[0] * q.cs + l[2] * q.sn, z = b.z - l[0] * q.sn + l[2] * q.cs
        // the fire in the middle has a lamp of its own, see view.ts
        if (b.kind !== 'loi' || l !== m.lamps[0]) this.lamps.push({ x, y: y + l[1], z, r: 8, color: shrine ? [0.4, 0.95, 0.8] : [1, 0.58, 0.24], power: 0.52 })
      }
    }
    return true
  }
  /** the floor of a building: between the middle and the highest corner, so that no hill comes up through it */
  private floor(w: World, b: Work) {
    const i = WORK[b.kind], q = b.turn & 1, hx = (q ? i.d : i.w) * CELL * 0.45, hz = (q ? i.w : i.d) * CELL * 0.45, y = w.land.y(b.x, b.z)
    if (i.line) return y
    return (y + max(y, w.land.y(b.x - hx, b.z - hz), w.land.y(b.x + hx, b.z - hz), w.land.y(b.x - hx, b.z + hz), w.land.y(b.x + hx, b.z + hz))) / 2
  }
  /** does a wall reach out to whatever stands on that cell? */
  private joins(w: World, cx: number, cz: number, along: number) {
    if (cx < 0 || cz < 0 || cx >= N || cz >= N) return false
    const id = w.grid.at[cz * N + cx], o = id >= 0 ? w.town.get(id) : null
    if (!o || o.ruined || WORK[o.kind].flat || o.kind === 'loi') return false
    // to a gatepost, and not across the way in
    return o.kind !== 'cong' || (o.turn & 1) !== (along & 1)
  }
  private rampart(w: World, q: Seen) {
    const { b, y } = q, g = w.grid, cx = g.cx(b.x), cz = g.cz(b.z), l = three(b.level), m = (q.parts = new Float32Array(5 * 16))
    q.post = this.pools.get(`post-${l}`); q.arms = this.pools.get(`arm-${l}`)
    lay(m, 0, b.x, y, b.z, ((b.id * 7) % 4) * (PI / 2), 1)
    q.n = 1
    for (let i = 0; i < 4; i++) {
      const [dx, dz, yaw] = SIDE[i]
      if (!this.joins(w, cx + dx, cz + dz, dx ? 1 : 0)) continue
      // it climbs with the ground, half way to the next post
      const rise = (w.land.y(b.x + dx * CELL, b.z + dz * CELL) - y) / CELL
      lay(m, q.n++ * 16, b.x, y, b.z, yaw, 1, 1, -Math.atan(rise))
    }
  }

  // ---------------------------------------------------------------- every frame

  sync(w: World, dt: number, time: number, plan: Plan | null) {
    const p = this.pools
    p.begin()
    this.late = later(w.s)
    this.heat = damp(this.heat, gathering(w.s) ? 0.5 : 0.3, 0.25, dt)
    if ((this.look -= dt) <= 0) { this.look = 0.15; for (const q of this.seen) if (q.b.kind === 'cong' && !q.b.ruined) q.want = this.friends(w, q.b) ? 1 : 0 }
    for (let i = 0; i < this.seen.length; i++) { const q = this.seen[i]; if (q.parts) this.wall(q, time); else this.house(w, q, dt, time) }
    if (plan) this.ghost(w, plan, time)
    else if (!this.hearth) this.promise(w, time)
    p.end()
  }

  /** a friend at the gate, and no foe */
  private friends(w: World, b: Work) {
    const s = w.s, near = (x: number, z: number) => (x - b.x) ** 2 + (z - b.z) ** 2 < 22
    let any = near(s.self.x, s.self.z) || s.pals.some(p => !p.gone && near(p.x, p.z))
    for (let i = 0; i < s.mates.length && !any; i++) { const m = s.mates[i]; any = (m.state === 'theo' || m.state === 'nga') && near(m.x, m.z) }
    for (let i = 0; i < s.folk.length && !any; i++) any = near(s.folk[i].x, s.folk[i].z)
    return any && (s.foes.n === 0 || w.army.nearest(b.x, b.z, 6) < 0)
  }

  private flash(b: Work, time: number) {
    return b.hurtT + this.late < 0.1 ? 0.42 : b.age < 0.25 ? 0.6 - b.age * 2.4 : b.id === this.opened ? 0.07 + 0.05 * sin(time * 5) : 0
  }

  private wall(q: Seen, time: number) {
    const { b, parts } = q, m = parts!, hurt = b.hurtT + this.late
    if (b.age > 0.8 && hurt > 0.35 && b.id !== this.opened) {
      q.post!.copy(m, 0, b.id)
      for (let i = 1; i < q.n; i++) q.arms!.copy(m, i * 16, b.id + i)
      return
    }
    const up = pop(clamp(b.age / 0.75)), f = this.flash(b, time), sh = hurt < 0.3 ? sin(time * 70) * (0.3 - hurt) * 0.2 : 0
    for (let i = 0; i < q.n; i++) { T.set(m.subarray(i * 16, i * 16 + 16)); T[4] *= up; T[5] *= up; T[6] *= up; T[12] += sh; T[14] -= sh; (i ? q.arms! : q.post!).copy(T, 0, b.id + i, f) }
  }

  private house(w: World, q: Seen, dt: number, time: number) {
    const { b, y, yaw, sn, cs } = q, p = this.pools, k = b.kind, hurt = b.hurtT + this.late
    if (b.ruined) { p.get(`r${k}-1`).put(b.x, y, b.z, yaw, 1, 1, 1, clamp(0.4 - hurt), b.id); return }
    const m = q.m!, l = b.level, up = pop(clamp(b.age / 0.75)), f = this.flash(b, time)
    // squash and stretch as it lands; blows shake it, and what is nearly down leans
    const sx = 1 + (1 - up) * 0.25, shake = hurt < 0.3 ? sin(time * 70) * (0.3 - hurt) * 0.12 : 0, worn = b.hp < b.maxHp * 0.4 && k !== 'loi' && !WORK[k].flat ? (0.4 - b.hp / b.maxHp) * 0.09 : 0
    let sy = up
    if (k === 'ruong') { q.grown = damp(q.grown, clamp(b.t), 1.5, dt); sy *= 0.42 + 0.58 * q.grown }
    else if (k === 'chong') sy *= 0.65 + 0.35 * clamp(b.hp / b.maxHp)
    let sway = 0
    // the gong swings on after the stroke
    if (k === 'chieng' && b.sinceShot < 1.6) sway = sin(b.sinceShot * 22) * Math.exp(-b.sinceShot * 3) * 0.06
    const i = WORK[k], c = i.flat ? 0 : Cover.by(b.x, y, b.z, max(i.w, i.d) * 0.85, i.h)
    q.clear = Math.abs(c - q.clear) < 0.01 ? c : damp(q.clear, c, 7, dt)
    const thin = q.clear > 0.02, gone = thin ? q.clear * 0.6 : 0, of = (o: Pool) => (thin ? o.thin() : o)
    of(p.get(`b${k}-${l}`)).put(b.x, y, b.z, yaw, sx, sy, sx, f, b.id, 0, gone, shake + sway, shake + (b.id & 1 ? worn : -worn))
    if (m.head) {
      const h = m.head.pivot, kick = b.sinceShot < 0.35 ? (1 - b.sinceShot / 0.35) ** 2 * (KICK[k] ?? 0) : 0
      const hx = b.x + h[0] * cs + h[2] * sn - sin(b.aim) * kick, hz = b.z - h[0] * sn + h[2] * cs - cos(b.aim) * kick, hy = y + h[1] * up
      if (k === 'mayDa') {
        const { beam, thrown } = mayDaParts(three(l)), gap = WORK.mayDa.gap![l - 1], t = b.sinceShot
        // up in a quarter of a second, and slowly drawn down again
        const a = thrown * (t < 0.26 ? (t / 0.26) ** 2 : 1 - smooth(0.7, max(1.4, gap - 0.4), t))
        of(p.get(`frame-${l}`)).put(hx, hy, hz, b.aim, sx, up, sx, f, b.id, 0, gone)
        of(p.get(`xa-${l}`)).put(hx + beam.pivot[2] * sin(b.aim), hy + beam.pivot[1] * up, hz + beam.pivot[2] * cos(b.aim), b.aim, sx, up, sx, f, b.id, 0, gone, a)
      } else of(p.get(`h${k}-${l}`)).put(hx, hy, hz, b.aim, sx, up, sx, f, b.id, 0, gone, KICK[k] ? -kick * 0.12 : 0)
    }
    if (k === 'cong') {
      q.open = damp(q.open, q.want, q.want > q.open ? 7 : 4, dt)
      const d = gateDoor(three(l)), a = q.open * 1.42, leaf = p.get(`leaf-${l}`)
      leaf.put(b.x - d.span * cs, y, b.z + d.span * sn, yaw + a, 1, up, 1, f, b.id, 0, 0, shake)
      leaf.put(b.x + d.span * cs, y, b.z - d.span * sn, yaw + PI - a, 1, up, 1, f, b.id, 0, 0, shake)
    } else if (k === 'thieu') {
      const h = this.heat * (1 + 0.05 * sin(time * 8 + b.id)) * up
      for (const [x, z, s] of PYRE_FIRE) Fires.add(b.x + x * cs + z * sn, y + PYRE[three(l) - 1] - 0.15, b.z - x * sn + z * cs, s * h, b.id + x)
    } else if (k === 'hoDau' && b.t > 0) {
      const h = min(1, b.t) * (1 + 0.06 * sin(time * 9 + b.id))
      for (const [x, z, s] of PYRE_FIRE) Fires.add(b.x + x * 1.35, y + 0.1, b.z + z * 1.35, s * h, b.id + x)
    }
  }

  // ---------------------------------------------------------------- what is only being thought about

  /** the cells from where the hand was put down to where it is now */
  line(w: World, p: Plan): number[] {
    const g = w.grid, f = p.from!, cx0 = g.cx(f.x), cz0 = g.cz(f.z), cx1 = g.cx(p.x), cz1 = g.cz(p.z), key = ((cx0 * N + cz0) * N + cx1) * N + cz1
    if (key !== this.cellsOf) { this.cells = cellLine(cx0, cz0, cx1, cz1); this.cellsOf = key }
    return this.cells
  }
  /** The fire in the middle: puts its place into `out` and tells its level, 0 when it does not burn. */
  fire(out: { x: number; y: number; z: number }): number {
    for (let i = 0; i < this.seen.length; i++) {
      const { b, m, y } = this.seen[i]
      if (b.kind !== 'loi' || !m) continue
      const l = m.lamps[0]
      out.x = b.x + l[0]; out.y = y + l[1] + 0.6; out.z = b.z + l[2] + 0.4
      return b.level
    }
    return 0
  }

  /** Pale, breathing, not quite there; red where it may not stand. */
  /** Where the first fire will burn stands its pale likeness until it is lit: still while something is lacking for it, golden and breathing once all is there. */
  private promise(w: World, time: number) {
    const ready = !w.town.lack(w.town.price('loi', 1))
    if (ready) uThought.value.set(2.3, 1.45, 0.45); else uThought.value.set(1.25, 1.55, 1.7)
    this.pools.get('mo-0').thought().put(0, w.land.y(0, 0) + 0.06, 0, 0, 1, 1, 1, ready ? 0.7 + 0.18 * sin(time * 4) : 0.6 + 0.08 * sin(time * 1.8), 0, 0, 0.2)
  }
  private ghost(w: World, p: Plan, time: number) {
    const k = 0.62 + 0.13 * sin(time * 6), g = w.grid
    if (p.ok) uThought.value.set(1.35, 1.2, 0.72); else uThought.value.set(1.7, 0.2, 0.1)
    if (WORK[p.kind].line) {
      const c = p.from ? this.line(w, p) : g.cover(p.kind, p.x, p.z, p.turn).cells
      for (let i = 0; i < c.length; i++) this.cell(w, p.kind, c[i], i ? c[i - 1] : -1, i < c.length - 1 ? c[i + 1] : -1, k)
      return
    }
    const at = g.cover(p.kind, p.x, p.z, p.turn), yaw = yawOf({ kind: p.kind, turn: p.turn, x: at.x, z: at.z }), y = w.land.y(at.x, at.z) + 0.08, m = workModel(p.kind as Exclude<WorkKind, 'luy'>, 1)
    this.dream(`b${p.kind}-1`, at.x, y, at.z, yaw, k)
    const sn = sin(yaw), cs = cos(yaw)
    if (m.head) {
      const h = m.head.pivot, x = at.x + h[0] * cs + h[2] * sn, z = at.z - h[0] * sn + h[2] * cs, out = Math.atan2(at.x, at.z)
      if (p.kind === 'mayDa') { this.dream('frame-1', x, y + h[1], z, out, k); this.dream('xa-1', x, y + h[1] + mayDaParts(1).beam.pivot[1], z, out, k) } else this.dream(`h${p.kind}-1`, x, y + h[1], z, out, k)
    }
    if (p.kind === 'cong') { const d = gateDoor(1); this.dream('leaf-1', at.x - d.span * cs, y, at.z + d.span * sn, yaw, k); this.dream('leaf-1', at.x + d.span * cs, y, at.z - d.span * sn, yaw + PI, k) }
  }
  private dream(what: string, x: number, y: number, z: number, yaw: number, k: number, s = 1, pitch = 0) { this.pools.get(what).thought().put(x, y, z, yaw, s, s, s, k, 0, 0, 0.34, pitch) }
  /** one cell of a line, joined to the one before and the one after */
  private cell(w: World, kind: WorkKind, c: number, before: number, after: number, k: number) {
    const g = w.grid, cx = c % N, cz = (c / N) | 0, x = g.wx(cx), z = g.wz(cz), y = w.land.y(x, z) + 0.05
    // over what already stands there the line lays the next level
    const id = g.at[c], old = id >= 0 ? w.town.get(id) : null, l = old && old.kind === kind ? min(3, old.level + 1) : 1, s = old ? 1.05 : 1
    if (kind !== 'luy') { this.dream(`b${kind}-${l}`, x, y, z, 0, k, s); return }
    this.dream(`post-${l}`, x, y, z, 0, k, s)
    for (let i = 0; i < 4; i++) {
      const [dx, dz, yaw] = SIDE[i], n = (cz + dz) * N + cx + dx
      if (n === before || n === after || this.joins(w, cx + dx, cz + dz, dx ? 1 : 0)) this.dream(`arm-${l}`, x, y, z, yaw, k, s, -Math.atan((w.land.y(x + dx * CELL, z + dz * CELL) + 0.05 - y) / CELL))
    }
  }
}
const T = new Float32Array(16)
