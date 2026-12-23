/** The chieftain: walks, gathers what it is told to, shoots by itself at whatever the player points toward, rides. */
import { DASH, ENEMY, WEAPON } from '../core/data.ts'
import { clamp, damp, wrapAngle } from '../core/math.ts'
import { REACH, type Sim, type Foe } from './sim.ts'
import { DRUM_R } from './foes.ts'

const SPEED = 8.2, GATHER_EVERY = 0.36
/** how fast the iron horse turns, radians a second: right about within one run */
const REIN = 8.5

export function startDash(sim: Sim, dx: number, dz: number) {
  const h = sim.s.hero
  sim.ride = { dx, dz, hit: new Set() }
  h.dash = DASH.time; h.dashCd = DASH.cd; h.gather = -1
  sim.emit({ t: 'lao', x: h.x, y: h.y, z: h.z, dx, dz, dur: DASH.time })
}

export function stepHero(sim: Sim, dt: number) {
  const s = sim.s, h = s.hero, inp = sim.input, ride = sim.ride
  h.sinceShot += dt; h.hurtT += dt
  h.dashCd = Math.max(0, h.dashCd - dt)
  if (h.down > 0) {
    const was = h.down
    h.down = Math.max(0, h.down - dt); h.speed = 0; h.gather = -1
    if (was > 0.6 && h.down <= 0.6) { h.x = 0; h.z = 4.6; h.y = sim.groundY(0) } // carried back to the drum
    if (h.down === 0) { h.hp = h.maxHp * 0.7; h.hurtT = 9; sim.emit({ t: 'tuongDay' }) }
    ground(sim, dt)
    return
  }
  if (h.hurtT > 4) h.hp = Math.min(h.maxHp, h.hp + 3 * dt)

  // legs
  let mx = inp.mx, mz = inp.mz
  const ml = Math.hypot(mx, mz)
  if (ml > 1) { mx /= ml; mz /= ml }
  let vx: number, vz: number
  if (h.dash > 0) {
    h.dash = Math.max(0, h.dash - dt)
    // the horse answers the rein: whatever direction is held bends its run, and with none it goes straight on
    if (ml > 0.2) {
      const a = Math.atan2(ride.dx, ride.dz), b = a + clamp(wrapAngle(Math.atan2(mx, mz) - a), -REIN * dt, REIN * dt)
      ride.dx = Math.sin(b); ride.dz = Math.cos(b)
    }
    vx = ride.dx * DASH.dist / DASH.time; vz = ride.dz * DASH.dist / DASH.time
    for (const f of [...sim.foes]) {
      if (ride.hit.has(f.id) || Math.hypot(f.x - h.x, f.z - h.z) > 1.7 + ENEMY[f.kind].radius) continue
      ride.hit.add(f.id)
      sim.emit({ t: 'trung', kind: 'dash', x: f.x, y: f.y + 0.6, z: f.z, dmg: DASH.dmg * (1 + s.night * 0.15), r: 0, crit: true, foe: f.id, mine: true, dx: ride.dx, dz: ride.dz })
      if (ENEMY[f.kind].linh < 40) { sim.shove(f, ride.dx, ride.dz, 1.6); f.stun = Math.max(f.stun, 0.6) }
      sim.hurt(f, DASH.dmg * (1 + s.night * 0.15), 'lua', true)
    }
  } else {
    const slow = h.wade > 1.3 ? 0.5 : h.wade > 0.35 ? 0.72 : 1
    vx = mx * SPEED * slow; vz = mz * SPEED * slow
  }
  h.speed = Math.hypot(vx, vz)
  if (h.speed > 0.05) {
    const p = sim.board.clampToIsland(h.x + vx * dt, h.z + vz * dt)
    h.x = p.x; h.z = p.z
    block(sim)
  }
  ground(sim, dt)

  // hands
  let want = h.speed > 0.4 ? Math.atan2(vx, vz) : h.face
  h.gather = -1
  if (s.phase === 'ngay' && h.dash <= 0 && sim.task >= 0) {
    let n = s.nodes[sim.task]
    // one clump done: go on with the next of its kind if it is at hand
    if (n.left <= 0) { sim.task = sim.within(n.kind); n = s.nodes[sim.task] }
    if (n && Math.hypot(n.x - h.x, n.z - h.z) > REACH + 0.5) sim.task = -1
    h.gather = sim.task
    sim.gatherT -= dt
    if (h.gather >= 0) {
      const n = s.nodes[h.gather]
      if (h.speed < 1) want = Math.atan2(n.x - h.x, n.z - h.z)
      if (sim.gatherT <= 0) {
        sim.gatherT = GATHER_EVERY
        n.left--; n.hitT = 0
        s.stock[n.kind]++
        sim.emit({ t: 'gat', res: n.kind, n: 1, x: n.x, y: sim.groundY(n.tile), z: n.z, done: n.left === 0, byHero: true })
      }
    }
  }
  if (s.phase === 'dem' && h.dash <= 0) { const f = shoot(sim, dt); if (f !== null) want = f }
  h.face = wrapAngle(h.face + clamp(wrapAngle(want - h.face), -14 * dt, 14 * dt))
}

function ground(sim: Sim, dt: number) {
  const h = sim.s.hero, g = sim.groundY(sim.tileAt(h.x, h.z))
  // floats when the water is over the head
  const y = Math.max(g, sim.waterY() - 1.7)
  h.y = Math.abs(y - h.y) < 0.01 ? y : damp(h.y, y, y > h.y ? 18 : 13, dt)
  h.wade = Math.max(0, sim.waterY() - h.y)
}

/** The drum and the communal house are solid. */
function block(sim: Sim) {
  const h = sim.s.hero, d = Math.hypot(h.x, h.z), r = DRUM_R + 0.35
  if (d < r) { const k = r / (d || 1); h.x = d ? h.x * k : r; h.z *= k }
  if (Math.abs(h.x) < 4.6 && h.z < -2.7 && h.z > -7) {
    // out through the nearest side
    const front = h.z + 2.7, side = 4.6 - Math.abs(h.x), back = h.z + 7
    const m = Math.min(Math.abs(front), side, back)
    if (m === Math.abs(front)) h.z = -2.7
    else if (m === side) h.x = Math.sign(h.x || 1) * 4.6
    else h.z = -7
  }
}

/** Fires when ready and returns the heading to hold, or null when there is nothing in reach. */
function shoot(sim: Sim, dt: number): number | null {
  const s = sim.s, h = s.hero, w = WEAPON[h.weapon], inp = sim.input
  const lv = h.y / 1.3, dist = (f: Foe) => Math.hypot(f.x - h.x, f.z - h.z) - ENEMY[f.kind].radius
  let best: Foe | null = null, bs = Infinity
  for (const f of sim.foes) {
    const d = dist(f)
    if (d > sim.reach(w.range, lv, f)) continue
    // the cursor picks the target; without one the nearest foe is it
    const score = inp.hasAim ? d * 0.3 + Math.hypot(f.x - inp.aimX, f.z - inp.aimZ) : d
    if (score < bs) { bs = score; best = f }
  }
  if (!best) return null
  const a = Math.atan2(best.x - h.x, best.z - h.z), mx = h.x + Math.sin(a) * 1.1, mz = h.z + Math.cos(a) * 1.1, my = h.y + 1.35
  if (h.sinceShot < w.every || Math.abs(wrapAngle(a - h.face)) > 0.6) return a
  h.sinceShot = 0
  const t = best, aim = () => ({ tx: t.x, ty: t.y + t.air + 0.6, tz: t.z })
  if (h.weapon === 'hoaHo') {
    const dx = Math.sin(h.face), dz = Math.cos(h.face)
    sim.emit({ t: 'phunLua', x: mx, y: my, z: mz, dx, dz, r: w.range })
    for (const f of [...sim.foes]) {
      const ex = f.x - h.x, ez = f.z - h.z, d = Math.hypot(ex, ez)
      if (d > w.range + ENEMY[f.kind].radius || (ex * dx + ez * dz) / (d || 1) < 0.9) continue
      const got = sim.hurt(f, w.dmg, 'lua', true)
      sim.emit({ t: 'trung', kind: 'lua', x: f.x, y: f.y + f.air + 0.5, z: f.z, dmg: got, r: 0, crit: false, foe: f.id, mine: true, dx, dz })
    }
    return a
  }
  if (h.weapon === 'sung') {
    const p = aim(), dur = Math.hypot(p.tx - mx, p.tz - mz) / 40
    sim.emit({ t: 'ban', kind: 'sung', x: mx, y: my, z: mz, ...p, dur })
    sim.later(dur, () => {
      sim.emit({ t: 'trung', kind: 'sung', x: p.tx, y: p.ty, z: p.tz, dmg: w.dmg, r: w.aoe, crit: false, mine: true, dx: Math.sin(a), dz: Math.cos(a) })
      sim.blast(p.tx, p.tz, w.aoe, w.dmg, 'no', 1.2, true)
    })
    return a
  }
  const n = h.weapon === 'lienChau' ? 3 : 1
  for (let i = 0; i < n; i++) sim.later(i * 0.07, () => bolt(sim, h.weapon === 'lienChau' ? 'lienChau' : 'no', mx, my, mz, t, w.dmg, 38, true))
  return a
}

/** One crossbow bolt, from the hero or from a tower. It lands where the target is by then. */
export function bolt(sim: Sim, kind: 'no' | 'lienChau', x: number, y: number, z: number, f: Foe, dmg: number, speed: number, mine = false) {
  if (f.hp <= 0) return
  const crit = sim.rng.chance(0.08), k = 1.0
  const dur = Math.hypot(f.x - x, f.z - z) / speed
  const tx = f.x + Math.sin(f.face) * f.speed * dur * k, tz = f.z + Math.cos(f.face) * f.speed * dur * k, ty = f.y + f.air + 0.5
  sim.emit({ t: 'ban', kind, x, y, z, tx, ty, tz, dur })
  sim.later(dur, () => {
    if (f.hp <= 0) return
    const d = Math.hypot(f.x - x, f.z - z) || 1, dx = (f.x - x) / d, dz = (f.z - z) / d
    // his bolts knock the small ones back a little
    if (mine && ENEMY[f.kind].linh < 14) sim.shove(f, dx, dz, crit ? 0.7 : 0.28)
    const at = { x: f.x, y: f.y + f.air + 0.5, z: f.z }, got = sim.hurt(f, dmg * (crit ? 2 : 1), 'ten', mine)
    sim.emit({ t: 'trung', kind: 'no', ...at, dmg: got, r: 0, crit, foe: f.id, mine, dx, dz })
  })
}
