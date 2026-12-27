/** Our soldiers in the picture: how they march, ride, strike and fall, and the one in the yard of the camp who is still learning. */
import type * as THREE from 'three'
import { Sight } from '../../render/sight.ts'
import { clamp, smooth } from '../../core/math.ts'
import { MOST_TROOPS, TROOP, TROOPS, type TroopId } from '../core/troops.ts'
import type { EvOf, Self, State, World } from '../core/types.ts'
import { YARD } from '../models/town.ts'
import { PERCH, mountModel } from '../models/foes.ts'
import { troopModel } from '../models/troops.ts'
import { J, Pool, Pools, REST, STILL, Walkers, later, swing, thrust, type Beat } from './crowd.ts'
import { Life } from './life.ts'

const { sin, cos, max, min, abs, exp, PI } = Math
/** nearer than this to where the camera looks they are drawn in full */
const CLOSE = 38
/** what the right arm does, as in crowd.ts: 1 thrusts, 2 cuts, 0 he strikes with all of himself */
const ARM: Partial<Record<TroopId, number>> = { dinhBoLinh: 1, phamNguLao: 1, ngoQuyen: 1, yetKieu: 1, tranBinhTrong: 1, tranHungDao: 1, tranQuocToan: 2, trungTrac: 2, trungNhi: 2, baTrieu: 2, leHoan: 2, lyThuongKiet: 2, leLoi: 2, phungHung: 4 }
/** seconds a blow takes; where on the way it lands */
const BLOW = 0.55, LAND = 0.3
/** seconds he takes to fall, lies there, and is gone */
const FALL = 0.55, LIE = 7, FADE = 1.6

/** whose game it is, on either machine */
export const king = (s: State): Self => (s.self.who === 0 ? s.self : s.pals.find(p => p.who === 0) ?? s.self)

interface Gone { of: TroopId; x: number; y: number; z: number; face: number; t: number }

export class Men {
  private pools: Pools<string>
  private walk = new Walkers(MOST_TROOPS + 8)
  private life = new Life(MOST_TROOPS)
  private up = new Float32Array(MOST_TROOPS)
  private down: Gone[] = []
  private lead = new Map<TroopId, Self | null>()

  constructor(scene: THREE.Scene) {
    this.pools = new Pools(k => {
      const [what, id] = k.split('-')
      if (what === 'ngua') return new Pool(scene, mountModel(+id as 0 | 1 | 2).geo, 8, { noMirror: true })
      const m = troopModel(id as TroopId), o = { fade: true, noMirror: true }
      return new Pool(scene, what === 'n' ? m.geo : what === 'a' ? m.arm!.geo : what === 'f' ? m.far : m.fallen, 16, o)
    })
  }
  *build() {
    for (const k of TROOPS) { const m = troopModel(k); this.pools.get(`n-${k}`); if (m.arm) this.pools.get(`a-${k}`); this.pools.get(`f-${k}`); this.pools.get(`d-${k}`); yield 'q-' + k }
    for (const v of [0, 1, 2]) this.pools.get(`ngua-${v}`)
    yield 'ngua'
  }
  clear() { this.walk.forget(); this.up.fill(0); this.down.length = 0 }
  fell(e: EvOf<'linhNga'>) { this.down.push({ of: e.of, x: e.x, y: e.y, z: e.z, face: e.face, t: 0 }); if (this.down.length > 60) this.down.shift() }

  /** `x`, `z`: where the camera looks; `fine`: dots of the picture to a unit of the world */
  sync(w: World, beat: Beat, dt: number, time: number, x: number, z: number, fine: number) {
    this.pools.begin()
    const { s } = w, late = later(s), me = king(s)
    this.lead.clear()
    // who sits on a horse: whoever follows somebody who does
    this.lead.set('vua', s.marks.giuTrai ? null : me)
    for (const m of s.mates) this.lead.set(m.id, m.state === 'theo' && m.order === 'theo' ? (m.lead ? s.pals.find(p => p.who === m.lead) ?? s.self : me) : null)
    const near = fine < 11 ? 0 : CLOSE
    for (const t of s.troops) {
      const i = t.seat, q = this.walk
      q.at(i, t.id, t.x, t.y, t.z, t.face, beat)
      const px = q.x, y = q.y, pz = q.z, face = q.face, info = TROOP[t.of], big = info.room > 1
      if (!Sight.reaches(px, y, pz, big ? 6 : 4)) continue
      const m = troopModel(t.of), hit = t.hitT + late, hurt = t.hurtT + late, speed = late ? 0 : t.speed, L = this.lead.get(t.of)
      const rides = !big && L?.mount === 'ngua' && hit > 1.2 && abs(L.x - t.x) < 45 && abs(L.z - t.z) < 45, seat = (this.up[i] += ((rides ? 1 : 0) - this.up[i]) * min(1, dt * 9))
      const full = (px - x) ** 2 + (pz - z) ** 2 < near * near, flash = hurt < 0.09 ? 0.6 : 0
      if (seat > 0.02) {
        const v = t.id % 3, run = clamp(speed / 7), phase = q.stride(i, run * 9.5 * (0.6 + 0.05 * speed), dt), bob = 0.09 * sin(phase - 1.2) * run
        this.pools.get(`ngua-${v}`).put(px, y, pz, face, seat, seat, seat, 0, phase, STILL)
        this.draw(t.of, full, px, y + PERCH * seat + bob, pz, face, 1, 1, flash, 0, 0.05 + 0.14 * run, 0)
        continue
      }
      const phase = q.stride(i, min(speed / info.speed, 1.8) * m.pace, dt)
      const o = this.life.step(i, speed, face, phase, t.id * 1.7, time, late ? 0 : dt, s.foes.n === 0 && s.phase !== 'thang')
      let up = o.up * (big ? 0.4 : 0.8), pitch = o.pitch, roll = o.roll * (big ? 0.5 : 1), sy = o.sy, fx = 0
      REST()
      if (hit < BLOW * (big ? 1.7 : 1)) {
        const u = hit / (BLOW * (big ? 1.7 : 1)), k = thrust(u, LAND), arm = ARM[t.of] ?? 0
        if (arm) { swing(arm, 0.84, u, LAND); pitch += 0.1 * k; fx = 0.14 * k } else if (info.way === 'xa') pitch -= 0.08 * k; else { pitch += (big ? -0.16 : 0.12) * k; fx = (big ? 0.5 : 0.16) * k }
        // the pole comes round with the whole man behind it
        if (t.of === 'maiThucLoan') J.twist = 2.2 * smooth(0.12, 0.5, u) * (1 - smooth(0.6, 1, u))
      }
      if (hurt < 0.5) { const k = exp(-hurt * 12) * (big ? 0.3 : 1); pitch -= 0.2 * k; sy -= 0.14 * k }
      if (s.phase === 'thang' && speed < 0.4) { const j = abs(sin(time * 4.4 + i)); up = j * (big ? 0.1 : 0.4); sy = 0.93 + 0.13 * j; if (ARM[t.of]) J.lift = 0.3 }
      const born = min(1, 0.3 + t.age * 2.4), wide = born * (1 + (1 - sy) * 0.5), yaw = face + (hit < BLOW ? J.twist : o.yaw)
      this.draw(t.of, full, px + sin(face) * fx, y + up, pz + cos(face) * fx, yaw, wide, born * sy, flash, phase, pitch, roll)
    }
    this.fallen(dt)
    this.yard(w, time, late)
    this.courier(w, beat, dt)
    this.pools.end()
  }
  private draw(of: TroopId, full: boolean, x: number, y: number, z: number, yaw: number, sx: number, sy: number, flash: number, phase: number, pitch: number, roll: number, gone = 0) {
    const body = this.pools.get(`${full ? 'n' : 'f'}-${of}`), m = troopModel(of)
    if (body.put(x, y, z, yaw, sx, sy, sx, flash, phase, STILL, gone, pitch, roll) && full && m.arm) this.pools.get(`a-${of}`).joint(body, m.arm.pivot, J.push, J.lift, J.x, J.y)
  }

  /** He goes down where he stood, lies a while, and the ground takes him. */
  private fallen(dt: number) {
    for (let i = 0; i < this.down.length; i++) {
      const b = this.down[i], sn = sin(b.face), cs = cos(b.face)
      b.t += dt
      if (b.t > LIE + FADE) { this.down.splice(i--, 1); continue }
      REST()
      if (b.t < FALL) { const u = (b.t / FALL) ** 1.7; J.x = -0.7 * u; this.draw(b.of, true, b.x + sn * 0.8 * u, b.y, b.z + cs * 0.8 * u, b.face, 1, 1 - 0.1 * u, max(0, 0.5 - b.t * 3), 0, -1.38 * u, 0); continue }
      const v = clamp((b.t - LIE) / FADE)
      this.pools.get(`d-${b.of}`).put(b.x, b.y - v * v * 0.5, b.z, b.face, 1, 1, 1, 0, b.x, STILL, v * 0.9)
    }
  }

  /** Whoever brings the news: white coat, red flag, a horse that has run all the way. */
  private courier(w: World, beat: Beat, dt: number) {
    const r = w.s.life?.rider, i = MOST_TROOPS + 1, q = this.walk
    if (!r) { q.id[i] = -1; return }
    q.at(i, 1, r.x, r.y, r.z, r.face, beat)
    if (!Sight.reaches(q.x, q.y, q.z, 5)) return
    const run = clamp(r.speed / 7), phase = q.stride(i, run * 9.5 * (0.6 + 0.05 * r.speed), dt), bob = 0.09 * sin(phase - 1.2) * run
    this.pools.get('ngua-1').put(q.x, q.y, q.z, q.face, 1, 1, 1, 0, phase, STILL)
    REST(); if (run < 0.2 && !r.news) { J.x = -1.9; J.lift = 0.15 }
    this.draw('tranQuocToan', true, q.x, q.y + PERCH + bob, q.z, q.face, 1, 1, 0, 0, 0.05 + 0.14 * run, 0)
  }

  /** The first in the line of each camp, at the straw man. */
  private yard(w: World, time: number, late: number) {
    for (const b of w.s.works) {
      if (b.kind !== 'binh' || b.ruined || !b.q?.length) continue
      const of = b.q[0], info = TROOP[of], big = info.room > 1, yaw = (-b.turn * PI) / 2, sn = sin(yaw), cs = cos(yaw), x = b.x + YARD.x * cs + YARD.z * sn, z = b.z - YARD.x * sn + YARD.z * cs
      if (!Sight.reaches(x, w.land.y(b.x, b.z) + 1, z, 6)) continue
      const y = w.land.y(b.x, b.z) + 0.08, k = clamp((b.qt ?? 0) / info.time), size = (big ? 0.55 : 0.8) + (big ? 0.35 : 0.2) * k, t = late ? 9 : (time * 1.15) % 1.4, u = t / BLOW, face = yaw + YARD.yaw
      REST()
      let pitch = 0.02 * sin(time * 2), twist = 0
      if (u < 1) { const h = thrust(u, LAND), arm = ARM[of] ?? 0; if (arm) { swing(arm, 0.84, u, LAND); twist = J.twist; pitch += 0.1 * h } else if (of === 'maiThucLoan') twist = 2.2 * smooth(0.12, 0.5, u) * (1 - smooth(0.6, 1, u)); else pitch += (info.way === 'xa' ? -0.08 : 0.12) * h }
      this.draw(of, true, x, y, z, face + twist, size, size, 0, 0, pitch, 0)
    }
  }
}
