/** Buildings that act: watchtowers, cannon, gongs, stakes, thorns. */
import { ENEMY } from '../core/data.ts'
import { clamp, wrapAngle } from '../core/math.ts'
import type { Building } from '../core/types.ts'
import { SOAK, type Foe, type Sim } from './sim.ts'
import { bolt } from './hero.ts'

const BOW = { range: [13, 14.5, 16], dmg: [11, 16, 16], every: [0.85, 0.72, 0.66] }
const GUN = { range: [16, 17.5, 19], min: 3, dmg: [58, 88, 130], every: [2.7, 2.4, 2], r: [3.2, 3.6, 4.2] }
export const GONG = { r: [9, 11, 13.5], every: 5, dmg: [12, 20, 32], slow: 2.2, haste: 3 }
const STAKE = { dmg: [80, 130, 200], share: 0.3, dps: [11, 18, 28], open: 3 }
/** what the player is told about reach */
export const RANGE: Partial<Record<Building['kind'], number[]>> = { choiNo: BOW.range, thanCo: GUN.range, chieng: GONG.r }

/** private memory of the stakes: loaded while under water, then who was already hit in this ebb */
const stakes = new WeakMap<Building, { armed: boolean; open: number; hit: Set<number> }>()
const haste = new WeakMap<Building, number>()

export function stepTowers(sim: Sim, dt: number) {
  const s = sim.s
  for (const b of s.buildings) {
    b.age += dt; b.sinceShot += dt; b.hurtT += dt
    b.disabled = Math.max(0, b.disabled - dt)
    haste.set(b, Math.max(0, (haste.get(b) ?? 0) - dt))
    const depth = sim.depth(b.tile), soak = SOAK[b.kind]
    b.flooded = soak === undefined ? clamp(depth) : clamp((depth - soak) / 0.12)
    if (b.ruined || b.age < 0.4) continue
    if (b.kind === 'baiCoc') stepStakes(sim, b, depth, dt)
    else if (s.phase === 'dem' && b.flooded < 0.5 && b.disabled <= 0) {
      if (b.kind === 'choiNo') bow(sim, b, dt)
      else if (b.kind === 'thanCo') gun(sim, b, dt)
      else if (b.kind === 'chieng') gong(sim, b)
    }
  }
}

/** Among foes in reach, the one with the shortest way left to the drum. */
function target(sim: Sim, b: Building, range: number, min = 0): Foe | null {
  const lv = sim.s.tiles[b.tile].level
  let best: Foe | null = null, be = Infinity
  for (const f of sim.foes) {
    const d = Math.hypot(f.x - b.x, f.z - b.z)
    if (d < min || d - ENEMY[f.kind].radius > sim.reach(range, lv, f)) continue
    // bolts are wasted on swimmers while anyone stands on dry ground
    const e = f.eta + d * 0.05 + (f.swim ? 5 : f.stranded > 0 ? -3 : 0)
    if (e < be) { be = e; best = f }
  }
  return best
}

function aimAt(b: Building, x: number, z: number, rate: number, dt: number) {
  const a = Math.atan2(x - b.x, z - b.z), d = wrapAngle(a - b.aim)
  b.aim = wrapAngle(b.aim + clamp(d, -rate * dt, rate * dt))
  return Math.abs(d) < 0.25
}
const speed = (b: Building) => ((haste.get(b) ?? 0) > 0 ? 1.3 : 1)

function bow(sim: Sim, b: Building, dt: number) {
  const i = b.level - 1, f = target(sim, b, BOW.range[i])
  if (!f || !aimAt(b, f.x, f.z, 7, dt) || b.sinceShot < BOW.every[i] / speed(b)) return
  b.sinceShot = 0
  const y = sim.groundY(b.tile) + 4.1 + i, sx = Math.sin(b.aim), sz = Math.cos(b.aim)
  // the magic crossbow looses two bolts side by side
  for (const off of b.level === 3 ? [-0.35, 0.35] : [0]) bolt(sim, b.level === 3 ? 'lienChau' : 'no', b.x + sx * 1.2 + sz * off, y, b.z + sz * 1.2 - sx * off, f, BOW.dmg[i], 34)
}

function gun(sim: Sim, b: Building, dt: number) {
  const i = b.level - 1, f = target(sim, b, GUN.range[i], GUN.min)
  if (!f) return
  const dur = 0.35 + Math.hypot(f.x - b.x, f.z - b.z) / 24
  const lead = f.climbing || f.stranded > 0 || f.stun > 0 || f.bound > 0 ? 0 : f.speed * dur * 0.85
  const tx = f.x + Math.sin(f.face) * lead, tz = f.z + Math.cos(f.face) * lead
  if (!aimAt(b, tx, tz, 2.6, dt) || b.sinceShot < GUN.every[i] / speed(b)) return
  b.sinceShot = 0
  const y = sim.groundY(b.tile) + 1.7, ty = Math.max(sim.groundY(sim.tileAt(tx, tz)), sim.waterY())
  sim.emit({ t: 'ban', kind: 'phao', x: b.x + Math.sin(b.aim) * 2, y, z: b.z + Math.cos(b.aim) * 2, tx, ty, tz, dur })
  sim.later(dur, () => {
    sim.emit({ t: 'trung', kind: 'phao', x: tx, y: ty, z: tz, dmg: GUN.dmg[i], r: GUN.r[i], crit: false })
    sim.blast(tx, tz, GUN.r[i], GUN.dmg[i], 'no', 0.8)
  })
}

function gong(sim: Sim, b: Building) {
  const i = b.level - 1, r = GONG.r[i]
  if (b.sinceShot < GONG.every || !sim.foes.some(f => Math.hypot(f.x - b.x, f.z - b.z) < r)) return
  b.sinceShot = 0
  sim.emit({ t: 'chiengVang', x: b.x, y: sim.groundY(b.tile) + 1.5, z: b.z, r })
  for (const f of [...sim.foes]) {
    if (Math.hypot(f.x - b.x, f.z - b.z) > r) continue
    f.slow = Math.max(f.slow, GONG.slow + i * 0.5)
    sim.hurt(f, GONG.dmg[i], 'phep')
  }
  for (const q of sim.s.buildings) if (Math.hypot(q.x - b.x, q.z - b.z) < r) haste.set(q, GONG.haste + i * 0.5)
}

/**
 * Bạch Đằng. Deep water hides the stakes; swimmers pass over them, but slowly, snagging as they go. When the
 * water falls, or a mountain lifts the ground, whatever is above comes down on the points, once per ebb.
 */
function stepStakes(sim: Sim, b: Building, depth: number, dt: number) {
  let m = stakes.get(b)
  if (!m) stakes.set(b, (m = { armed: false, open: 0, hit: new Set() }))
  if (depth > 0.36) { m.armed = true; m.open = 0 }
  if (m.armed && depth < 0.2) { m.armed = false; m.open = STAKE.open; m.hit.clear(); b.sinceShot = 0 }
  m.open -= dt
  if (depth > 0.36) {
    for (const f of sim.foes) if (f.tile === b.tile && f.gait === 'boi') f.slow = Math.max(f.slow, 0.3)
    return
  }
  const i = b.level - 1
  for (const f of [...sim.foes]) {
    if (f.tile !== b.tile || f.gait === 'ma' || f.air > 0) continue
    const big = ENEMY[f.kind].linh >= 40
    if (m.open > 0 && !m.hit.has(f.id) && f.gait === 'boi') {
      m.hit.add(f.id)
      const dmg = STAKE.dmg[i] + f.maxHp * (big ? 0.06 : STAKE.share)
      sim.emit({ t: 'xien', x: f.x, y: sim.groundY(b.tile), z: f.z, dmg })
      sim.impaled++
      if (!big) f.stun = Math.max(f.stun, 1)
      sim.hurt(f, dmg, 'coc')
    } else {
      f.slow = Math.max(f.slow, 0.3)
      sim.hurt(f, STAKE.dps[i] * dt * (big ? 0.5 : 1), 'coc')
    }
  }
}
