/** The three great creatures. Each move winds up, lands at ACT[act].hit and recovers; the figure and the player read the same clock. */
import { ACT, ENEMY, type ActName } from '../core/data.ts'
import { RIM } from './board.ts'
import type { Building } from '../core/types.ts'
import type { Foe, Sim } from './sim.ts'
import { DRUM_R, follow, turn, walk } from './foes.ts'

const begin = (f: Foe, act: ActName, tx: number, tz: number) => { f.act = act; f.actT = 0; f.landed = false; f.tx = tx; f.tz = tz; f.attackT = 0; f.stuck = 0 }

/** Standing buildings near a point, nearest first. Stakes are not worth a boss's time. */
const near = (sim: Sim, x: number, z: number, r: number) => sim.s.buildings
  .filter(b => !b.ruined && b.kind !== 'baiCoc' && Math.hypot(b.x - x, b.z - z) < r)
  .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))

export function stepBoss(sim: Sim, f: Foe, speed: number, dt: number) {
  f.cdA -= dt; f.cdB -= dt
  if (f.act) {
    const a = ACT[f.act as ActName]
    if (f.act !== 'huc' && f.act !== 're') turn(f, Math.atan2(f.tx - f.x, f.tz - f.z), 4, dt)
    if (!f.landed && f.actT >= a.hit) { f.landed = true; land(sim, f) }
    if (f.act === 'huc' && f.landed) charge(sim, f, dt)
    else f.speed = 0
    if (f.actT >= a.total) f.act = ''
    return
  }
  if (f.kind === 'hoTinh') fox(sim, f, speed, dt)
  else if (f.kind === 'mocTinh') tree(sim, f, speed, dt)
  else fish(sim, f, speed, dt)
}

function land(sim: Sim, f: Foe) {
  const s = sim.s, fx = f.x + Math.sin(f.face) * 3, fz = f.z + Math.cos(f.face) * 3
  const say = (x: number, z: number, r: number) => sim.emit({ t: 'bossDon', kind: f.kind, act: f.act, x, y: Math.max(sim.groundY(sim.tileAt(x, z)), sim.waterY()), z, r })
  switch (f.act as ActName) {
    case 'can':
      say(f.tx, f.tz, 1.6)
      sim.smash(f.tx, f.tz, 1.5, ENEMY.hoTinh.dmg * 1.4, ENEMY.hoTinh.dmg)
      break
    case 'hoaLy': {
      // three flames after the nearest towers; without towers they go for the chieftain and the drum
      const marks: { x: number; z: number; b?: Building }[] = near(sim, f.x, f.z, 20).filter(b => b.kind === 'choiNo' || b.kind === 'thanCo' || b.kind === 'chieng').slice(0, 3).map(b => ({ x: b.x, z: b.z, b }))
      while (marks.length < 3) marks.push(marks.length % 2 ? { x: 0, z: 0 } : { x: s.hero.x, z: s.hero.z })
      marks.forEach((m, i) => {
        const dur = 0.55 + Math.hypot(m.x - f.x, m.z - f.z) / 22, y = m.b ? sim.groundY(m.b.tile) + 2.5 : sim.groundY(sim.tileAt(m.x, m.z)) + 1
        sim.later(i * 0.12, () => {
          sim.emit({ t: 'ban', kind: 'hoLua', x: f.x, y: f.y + 4, z: f.z, tx: m.x, ty: y, tz: m.z, dur })
          sim.later(dur, () => {
            sim.emit({ t: 'trung', kind: 'lua', x: m.x, y, z: m.z, dmg: 0, r: 1.8, crit: false })
            if (m.b && !m.b.ruined) { m.b.disabled = Math.max(m.b.disabled, 4); sim.hitBuilding(m.b, 26) } else sim.smash(m.x, m.z, 1.6, 26, 14)
          })
        })
      })
      break
    }
    case 'phanThan':
      say(f.x, f.z, 3)
      for (let i = 0; i < 3 + f.stage; i++) {
        const a = f.face + (i + 0.5) * (6.283 / (3 + f.stage))
        const m = sim.spawn('aoAnh', f.river, { x: f.x + Math.sin(a) * 3.4, z: f.z + Math.cos(a) * 3.4 })
        m.face = a
      }
      f.stun = 0.2
      break
    case 'dap':
      say(fx, fz, 4.6)
      sim.smash(fx, fz, 4.2, ENEMY.mocTinh.dmg, 34)
      break
    case 're':
      for (const b of near(sim, f.x, f.z, 24).filter(b => b.kind !== 'luyTre' && b.kind !== 'ruong').slice(0, 3)) {
        say(b.x, b.z, 2.2)
        b.disabled = Math.max(b.disabled, 5); sim.hitBuilding(b, 30)
      }
      if (Math.hypot(s.hero.x - f.x, s.hero.z - f.z) < 16) { say(s.hero.x, s.hero.z, 1.6); sim.hitHero(16) }
      break
    case 'phun': {
      const x = f.tx, z = f.tz, y = Math.max(sim.groundY(sim.tileAt(x, z)), sim.waterY()), dur = 0.6 + Math.hypot(x - f.x, z - f.z) / 30
      sim.emit({ t: 'ban', kind: 'cauNuoc', x: f.x + Math.sin(f.face) * 5, y: f.y + 4.5, z: f.z + Math.cos(f.face) * 5, tx: x, ty: y, tz: z, dur })
      sim.later(dur, () => {
        sim.emit({ t: 'bossDon', kind: f.kind, act: 'phun', x, y, z, r: 3.8 })
        sim.smash(x, z, 3.4, 48, 22)
      })
      break
    }
    case 'huc': break // the charge itself does the damage
  }
}

// ---- Hồ Tinh: quick, always moving, puts towers to sleep and multiplies
function fox(sim: Sim, f: Foe, speed: number, dt: number) {
  const k = f.hp / f.maxHp, stage = k < 0.33 ? 2 : k < 0.66 ? 1 : 0
  if (stage > f.stage) { f.stage = stage; return begin(f, 'phanThan', f.x, f.z) }
  if (f.cdB <= 0 && f.tile >= 0) { f.cdB = 7 - f.stage; return begin(f, 'hoaLy', 0, 0) }
  if (Math.hypot(f.x, f.z) < DRUM_R + 2.4) return bitePoint(f, 0, 0)
  const h = sim.s.hero
  if (h.down <= 0 && f.cdA <= 0 && Math.hypot(h.x - f.x, h.z - f.z) < 3.4) return bitePoint(f, h.x, h.z)
  const b = near(sim, f.x, f.z, 3.6)[0]
  if (b && f.cdA <= 0) return bitePoint(f, b.x, b.z)
  const wall = follow(sim, f, speed * (1 + f.stage * 0.12), dt)
  if (wall) bitePoint(f, wall.x, wall.z)
}
function bitePoint(f: Foe, x: number, z: number) {
  if (f.cdA > 0) { f.speed = 0; return }
  f.cdA = ENEMY.hoTinh.every + 0.5
  begin(f, 'can', x, z)
}

// ---- Mộc Tinh: slow, unstoppable, drinks to heal; fire and cannon hurt it most
function tree(sim: Sim, f: Foe, speed: number, dt: number) {
  const s = sim.s
  if (sim.depth(f.tile) > 0.3 && f.tile >= 0) f.hp = Math.min(f.maxHp, f.hp + 13 * dt)
  if (f.cdB <= 0 && f.tile >= 0 && s.buildings.length) { f.cdB = 11; return begin(f, 're', f.x, f.z) }
  const front = near(sim, f.x, f.z, 5.6)[0]
  if (Math.hypot(f.x, f.z) < DRUM_R + 4) return slam(f, 0, 0)
  if (front) return slam(f, front.x, front.z)
  if (s.hero.down <= 0 && Math.hypot(s.hero.x - f.x, s.hero.z - f.z) < 4.4) return slam(f, s.hero.x, s.hero.z)
  const wall = follow(sim, f, speed, dt)
  if (wall) slam(f, wall.x, wall.z)
}
function slam(f: Foe, x: number, z: number) {
  if (f.cdA > 0) { f.speed = 0; return }
  f.cdA = ENEMY.mocTinh.every + 0.4
  begin(f, 'dap', x, z)
}

// ---- Ngư Tinh: master of the high tide, helpless when it is gone
function fish(sim: Sim, f: Foe, speed: number, dt: number) {
  const s = sim.s
  const beached = !f.swim && f.tile >= 0
  if (beached) {
    // drags itself inward, crushing what it can reach
    const b = near(sim, f.x, f.z, 6)[0]
    if (f.cdA <= 0 && b) { f.cdA = ENEMY.nguTinh.every; f.attackT = 0; f.speed = 0; sim.hitBuilding(b, 55); return }
    follow(sim, f, speed, dt)
    return
  }
  // circle the island: close in when the terraces are under water
  const want = s.water > 3.2 ? 24.5 : s.water > 2.3 ? 29.5 : s.water > 1.35 ? 36 : RIM + 8
  const a = Math.atan2(f.z, f.x), r = Math.hypot(f.x, f.z)
  const targets = near(sim, 0, 0, 40)
  if (r < 52 && f.cdB <= 0) {
    f.cdB = 6.5
    // the outermost buildings first
    const t = targets.length ? targets.sort((p, q) => Math.hypot(p.x - f.x, p.z - f.z) - Math.hypot(q.x - f.x, q.z - f.z))[sim.rng.int(0, Math.min(2, targets.length - 1))] : { x: 0, z: 0 }
    return begin(f, 'phun', t.x, t.z)
  }
  if (s.water > 1.35 && r < 42 && f.cdA <= 0) { f.cdA = 11; return begin(f, 'huc', 0, 0) }
  const step = 0.16 + speed / r / 8, na = a + step
  walk(sim, f, Math.cos(na) * want, Math.sin(na) * want, speed, dt)
}
/** From the moment jaws open to the end of the move it drives inward until ground or something solid stops it. */
function charge(sim: Sim, f: Foe, dt: number) {
  if (f.stuck < 0) { f.speed = 0; return }
  const d = Math.hypot(f.x, f.z) || 1, ux = -f.x / d, uz = -f.z / d, sp = 17
  turn(f, Math.atan2(ux, uz), 8, dt)
  const nx = f.x + ux * sp * dt, nz = f.z + uz * sp * dt, to = sim.tileAt(nx, nz)
  const solid = near(sim, f.x + ux * 4, f.z + uz * 4, 2.6)[0] ?? (to >= 0 ? sim.wallOn(to) : null)
  if (solid || (to >= 0 && sim.depth(to) < 0.5) || d < 11) {
    const x = f.x + ux * 4, z = f.z + uz * 4
    sim.emit({ t: 'bossDon', kind: f.kind, act: 'huc', x, y: Math.max(sim.waterY(), sim.groundY(sim.tileAt(x, z))), z, r: 5 })
    sim.smash(x, z, 4.6, 115, 40)
    f.stuck = -1
    return
  }
  f.x = nx; f.z = nz; f.tile = to; f.speed = sp
}
