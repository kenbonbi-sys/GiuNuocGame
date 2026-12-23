/** Water folk: how they travel, climb, get stranded, bite and burst. Bosses add their own moves on top. */
import { LEVEL_H, RIM, RIVERS } from './board.ts'
import { CLIFF } from './path.ts'
import { ENEMY } from '../core/data.ts'
import { clamp, wrapAngle } from '../core/math.ts'
import type { Building } from '../core/types.ts'
import { DRAFT, climbSpeed, type Foe, type Sim } from './sim.ts'
import { stepBoss } from './bosses.ts'
import { ferocity } from './nights.ts'

export const DRUM_R = 1.9

/** Height this creature's feet want to be at over a tile: the ground, or the surface it floats on. */
export function floorFor(sim: Sim, f: Foe, tile: number) {
  return Math.max(sim.groundY(tile), sim.waterY() - DRAFT[f.kind])
}

export function turn(f: Foe, to: number, rate: number, dt: number) {
  f.face = wrapAngle(f.face + clamp(wrapAngle(to - f.face), -rate * dt, rate * dt))
}

/** Try to stand at a new spot. Cliffs are climbed before they are crossed; living walls stop everyone but ghosts. */
export function moveTo(sim: Sim, f: Foe, x: number, z: number, dt: number) {
  const to = sim.tileAt(x, z)
  if (to !== f.tile && to >= 0) {
    if (f.gait !== 'ma' && sim.wallOn(to)) return false
    const rise = floorFor(sim, f, to) - floorFor(sim, f, f.tile)
    if (floorFor(sim, f, to) > f.y + 0.2) {
      f.y += climbSpeed(f.gait, rise / LEVEL_H, CLIFF) * dt
      f.climbing = true
      return false
    }
  }
  f.x = x; f.z = z; f.tile = to
  return true
}

/** Walk toward a point, keeping a little distance from neighbours. */
export function walk(sim: Sim, f: Foe, tx: number, tz: number, speed: number, dt: number) {
  let dx = tx - f.x, dz = tz - f.z
  const d = Math.hypot(dx, dz)
  if (d < 0.05) { f.speed = 0; return }
  dx = dx / d + f.px * 0.8; dz = dz / d + f.pz * 0.8
  const l = Math.hypot(dx, dz) || 1, go = Math.min(speed * dt, d)
  turn(f, Math.atan2(dx, dz), 7, dt)
  f.speed = moveTo(sim, f, f.x + (dx / l) * go, f.z + (dz / l) * go, dt) ? speed : 0.6
}

/** One stride along the road to the drum. Returns the wall in the way, if it has reached one. */
export function follow(sim: Sim, f: Foe, speed: number, dt: number): Building | null {
  const { tiles } = sim.board
  if (f.tile < 0) {
    // out at sea: make for the river mouth
    const a = RIVERS[f.river].a, c = Math.cos(a), s = Math.sin(a), off = f.lane * 2.6
    const gx = c * (RIM - 2) - s * off, gz = s * (RIM - 2) + c * off
    // a wall right on the shore has to be bitten through from the water
    const wall = f.gait === 'ma' ? null : sim.wallOn(sim.tileAt(gx, gz))
    if (wall && Math.hypot(gx - f.x, gz - f.z) < 3.4 + ENEMY[f.kind].radius) return wall
    walk(sim, f, gx, gz, speed, dt)
    return null
  }
  if (f.tile === 0) { walk(sim, f, 0, 0, speed, dt); return null }
  const g = sim.flows[f.gait].next[f.tile]
  if (!g) { walk(sim, f, 0, 0, speed, dt); return null }
  const a = tiles[f.tile], b = tiles[g.to]
  const nx = b.cx - a.cx, nz = b.cz - a.cz, n = Math.hypot(nx, nz) || 1
  const off = f.lane * g.w * 0.36
  const wall = f.gait === 'ma' ? null : sim.wallOn(g.to)
  if (wall && Math.hypot(g.x - f.x, g.z - f.z) < 1.5 + ENEMY[f.kind].radius + Math.abs(off)) return wall
  walk(sim, f, g.x + (nx / n) * 1.3 - (nz / n) * off, g.z + (nz / n) * 1.3 + (nx / n) * off, speed, dt)
  return null
}

function bite(sim: Sim, f: Foe, x: number, z: number, land: (dmg: number) => void, dt: number) {
  f.speed = 0
  turn(f, Math.atan2(x - f.x, z - f.z), 9, dt)
  if (f.bite > 0) return
  f.bite = ENEMY[f.kind].every; f.attackT = 0
  land(ENEMY[f.kind].dmg * ferocity(sim.s.night) * (f.stranded > 0 ? 0.5 : 1))
}

/** A building worth a detour: near, reachable without crossing the island, and not something it swims over. */
function findPrey(sim: Sim, f: Foe, reach: number) {
  let best = -1, bd = reach
  for (const b of sim.s.buildings) {
    if (b.ruined || b.kind === 'baiCoc') continue
    if (b.tile !== f.tile && !(f.tile >= 0 && sim.board.tiles[f.tile].gates.some(g => g.to === b.tile))) continue
    if (sim.groundY(b.tile) > f.y + LEVEL_H * 1.3) continue
    const d = Math.hypot(b.x - f.x, b.z - f.z)
    if (d < bd) { bd = d; best = b.id }
  }
  return best
}

function burst(sim: Sim, f: Foe) {
  const r = 3
  sim.emit({ t: 'noBung', x: f.x, y: f.y, z: f.z, r })
  for (const b of sim.s.buildings) if (!b.ruined && b.kind !== 'baiCoc' && Math.hypot(b.x - f.x, b.z - f.z) < r + 1.2) sim.hitBuilding(b, ENEMY.echNo.dmg)
  if (Math.hypot(sim.s.hero.x - f.x, sim.s.hero.z - f.z) < r) sim.hitHero(24)
  if (Math.hypot(f.x, f.z) < r + DRUM_R) sim.hitDrum(45)
  sim.kill(f, false)
  sim.s.killed++
}

export function stepFoes(sim: Sim, dt: number) {
  const s = sim.s, foes = sim.foes
  // neighbours push apart
  for (const f of foes) { f.px = 0; f.pz = 0 }
  for (let i = 0; i < foes.length; i++) for (let j = i + 1; j < foes.length; j++) {
    const a = foes[i], b = foes[j], dx = a.x - b.x, dz = a.z - b.z, r = (ENEMY[a.kind].radius + ENEMY[b.kind].radius) * 0.95
    const d2 = dx * dx + dz * dz
    if (d2 > r * r) continue
    const d = Math.sqrt(d2) || 0.01, k = (1 - d / r) / d, wa = ENEMY[b.kind].radius / (ENEMY[a.kind].radius + ENEMY[b.kind].radius)
    a.px += dx * k * wa * 2; a.pz += dz * k * wa * 2
    b.px -= dx * k * (1 - wa) * 2; b.pz -= dz * k * (1 - wa) * 2
  }
  for (const f of [...foes]) if (f.hp > 0) stepFoe(sim, f, dt)
  if (s.phase === 'thua') for (const f of foes) f.speed = 0
}

function stepFoe(sim: Sim, f: Foe, dt: number) {
  const s = sim.s, info = ENEMY[f.kind]
  f.age += dt; f.hurtT += dt; f.attackT += dt; f.actT += dt; f.bite -= dt
  f.stun = Math.max(0, f.stun - dt); f.slow = Math.max(0, f.slow - dt); f.bound = Math.max(0, f.bound - dt)
  f.climbing = false
  f.eta = f.tile < 0 ? 60 : sim.flows[f.gait].cost[f.tile]

  // thrown into the air: no ground, no legs
  if (f.air > 0 || f.vy > 0) {
    f.vy -= 24 * dt; f.air = Math.max(0, f.air + f.vy * dt)
    if (f.air === 0) f.vy = 0
    f.speed = 0
    f.y = floorFor(sim, f, f.tile)
    return
  }

  // stranded: it was afloat, the water left, and it did not walk out by itself
  const depth = sim.depth(f.tile), afloat = f.gait === 'boi' && depth > 0.3
  if (f.afloat && !afloat && f.gait === 'boi' && f.tile >= 0 && s.waterV < -0.05) {
    f.stranded = info.linh >= 40 ? 9 : 4
    sim.emit({ t: 'macCan', x: f.x, y: sim.groundY(f.tile), z: f.z })
  }
  f.afloat = afloat
  if (afloat) f.stranded = 0
  f.stranded = Math.max(0, f.stranded - dt)
  f.swim = depth > 0.3 && f.gait !== 'ma'

  const held = f.stun > 0 || f.bound > 0
  if (!held && s.phase === 'dem') {
    let speed = f.swim ? info.sw : info.sl
    if (f.slow > 0) speed *= 0.55
    if (f.stranded > 0) speed *= 0.3
    // the ebb runs against them, as it did on the Bạch Đằng: they hang over the stakes while the water leaves
    if (f.swim && s.waterV < -0.08) speed *= 0.4
    if (s.finale) speed *= 0.4
    if (info.linh >= 40) stepBoss(sim, f, speed, dt)
    else stepSmall(sim, f, speed, dt)
  } else f.speed = 0
  if (f.hp <= 0) return

  // pushed by the crowd
  if (!held && (f.px || f.pz)) moveTo(sim, f, f.x + f.px * 1.6 * dt, f.z + f.pz * 1.6 * dt, dt)
  // feet follow the ground or the surface
  if (!f.climbing) {
    const y = floorFor(sim, f, f.tile)
    f.y = f.y < y ? Math.min(y, f.y + 9 * dt) : Math.max(y, f.y - 9 * dt)
  }
}

function stepSmall(sim: Sim, f: Foe, speed: number, dt: number) {
  const s = sim.s, info = ENEMY[f.kind], h = s.hero

  if (f.fuse >= 0) { // a bullfrog about to burst
    f.speed = 0
    if ((f.fuse -= dt) <= 0) burst(sim, f)
    return
  }

  const fromDrum = Math.hypot(f.x, f.z), reach = info.radius + 0.55
  const frog = f.kind === 'echNo'
  if (fromDrum < DRUM_R + reach) {
    if (frog) { f.fuse = 0.75; f.attackT = 0; return }
    return bite(sim, f, 0, 0, d => sim.hitDrum(d), dt)
  }
  // the chieftain in the way
  const dh = Math.hypot(h.x - f.x, h.z - f.z)
  if (h.down <= 0 && h.dash <= 0 && Math.abs(h.y - f.y) < 1.6 && dh < reach + 0.6) {
    if (frog) { f.fuse = 0.75; f.attackT = 0; return }
    return bite(sim, f, h.x, h.z, d => sim.hitHero(d), dt)
  }

  if (f.age > f.look && f.seed < info.aggro) {
    f.look = f.age + 0.6
    if (f.prey < 0) { f.prey = findPrey(sim, f, frog ? 11 : 6.5); if (f.prey >= 0) f.stuck = 0 }
  }
  const prey = f.prey >= 0 ? s.buildings.find(b => b.id === f.prey && !b.ruined) : undefined
  if (prey) {
    f.stuck += dt
    const d = Math.hypot(prey.x - f.x, prey.z - f.z)
    if (d < reach + 1.5) {
      if (frog) { f.fuse = 0.75; f.attackT = 0; return }
      return bite(sim, f, prey.x, prey.z, q => sim.hitBuilding(prey, q), dt)
    }
    if (f.stuck < 7) return walk(sim, f, prey.x, prey.z, speed, dt)
    f.prey = -1; f.look = f.age + 8; f.stuck = 0
  } else f.prey = -1

  const wall = follow(sim, f, speed, dt)
  if (wall) {
    if (frog) { f.fuse = 0.75; f.attackT = 0; return }
    return bite(sim, f, wall.x, wall.z, d => {
      sim.hitBuilding(wall, d)
      sim.hurt(f, [2, 4, 7][wall.level - 1], 'coc') // thorns
    }, dt)
  }
  // shuffle to another lane when wedged
  f.stuck = f.speed < 0.7 && !f.climbing ? f.stuck + dt : 0
  if (f.stuck > 2.5) { f.lane = sim.rng.range(-1, 1); f.stuck = 0 }
}
