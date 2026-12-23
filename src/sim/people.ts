/** Villagers: out at dawn to fetch what the village is short of, home when the drum sounds. */
import { damp, wrapAngle, clamp } from '../core/math.ts'
import type { Res, Villager } from '../core/types.ts'
import type { Sim } from './sim.ts'

const SPEED = 4.4
/** how badly each thing is wanted; the lowest stock per weight goes first */
const NEED: Partial<Record<Res, number>> = { tre: 3, da: 2, dong: 1.1 }

export function stepPeople(sim: Sim, dt: number) {
  for (const v of sim.s.villagers) step(sim, v, dt)
}

function go(sim: Sim, v: Villager, x: number, z: number, near: number, dt: number) {
  const dx = x - v.x, dz = z - v.z, d = Math.hypot(dx, dz)
  if (d <= near) return true
  const k = Math.min(SPEED * dt, d) / d
  v.x += dx * k; v.z += dz * k
  v.face = wrapAngle(v.face + clamp(wrapAngle(Math.atan2(dx, dz) - v.face), -9 * dt, 9 * dt))
  return false
}

function step(sim: Sim, v: Villager, dt: number) {
  const s = sim.s
  v.t += dt
  const y = Math.max(sim.groundY(sim.tileAt(v.x, v.z)), sim.waterY() - 1.1)
  v.y = damp(v.y, y, 14, dt)

  if (s.phase === 'thang' || s.phase === 'rangDong') {
    // out of the communal house and round the drum
    if (v.state === 'tron') { v.state = 'ranh'; v.t = 0 }
    const a = v.id * 2.4 + s.time * 0.5
    go(sim, v, Math.cos(a) * 4.6, Math.sin(a) * 3 + 1.6, 0.1, dt)
    return
  }
  if (s.phase !== 'ngay') {
    if (v.state !== 'tron') { v.state = 'tron'; v.carry = null; v.target = -1; v.t = 0 }
    // `t` counts the seconds spent inside; the view hides them after the door
    if (!go(sim, v, (v.id % 5 - 2) * 0.5, -3.2, 0.4, dt)) v.t = 0
    return
  }

  if (v.state === 'tron') { v.state = 'ranh'; v.t = 0 }
  if (v.state === 'ranh') {
    if (v.t < 0.4) return
    v.target = pick(sim)
    v.state = v.target >= 0 ? 'di' : 'ranh'; v.t = 0
    if (v.target < 0) v.face = wrapAngle(v.face + 0.6)
  } else if (v.state === 'di') {
    const n = s.nodes[v.target]
    if (!n || n.left <= 0) { v.state = 'ranh'; v.t = 0.4 }
    else if (go(sim, v, n.x, n.z, 1.4, dt)) { v.state = 'lam'; v.t = 0 }
  } else if (v.state === 'lam') {
    const n = s.nodes[v.target]
    if (v.t < 2.4) { if (n && Math.floor(v.t / 0.6) !== Math.floor((v.t - dt) / 0.6)) n.hitT = 0; return }
    if (!n || n.left <= 0) { v.state = 'ranh'; v.t = 0.4; return }
    const got = Math.min(n.left, 2)
    n.left -= got; n.hitT = 0
    sim.emit({ t: 'gat', res: n.kind, n: got, x: n.x, y: sim.groundY(n.tile), z: n.z, done: n.left === 0, byHero: false })
    v.carry = n.kind; v.load = got; v.state = 've'
  } else if (go(sim, v, 0, 0, 3.1, dt)) {
    if (v.carry) { s.stock[v.carry] += v.load; sim.emit({ t: 'gop', res: v.carry, n: v.load }) }
    v.carry = null; v.state = 'ranh'; v.t = 0
  }
}

/** The scarcest thing, from the nearest place that nobody else is heading for. */
function pick(sim: Sim) {
  const s = sim.s, taken = new Set(s.villagers.map(v => v.target))
  let best = -1, bs = Infinity
  for (const n of s.nodes) {
    if (n.left <= 0 || taken.has(n.id)) continue
    const score = (s.stock[n.kind] / (NEED[n.kind] ?? 1)) * 1.2 + Math.hypot(n.x, n.z) * 0.5
    if (score < bs) { bs = score; best = n.id }
  }
  return best
}
