/**
 * Recipes for the fighting. Each knows three sizes: his own blows and what is near get all of it, what is farther off a
 * little, and what nobody can see nothing. The living bleed a few drops where they are struck and go down in dust; the dead go to ash and light.
 */
import { BOSS_ACT, FOE } from '../core/data.ts'
import { isBoss, isDead, type EvOf, type Weapon } from '../core/types.ts'
import { HERO } from '../core/heroes.ts'
import { DRESS, GHOST, RED, TAU, WARM, pick, rnd, type Dress, type InkName, type LoaPress, type Rgb } from './press.ts'
import type { Guns } from '../sim/fire.ts'

/** light of the enemy: cold iron by day, moonlight by night; of the walking dead: grave mould */
export const IRON: Rgb = [0.72, 0.9, 1.05], GRAVE: Rgb = [0.42, 0.95, 0.72], GOLD: Rgb = [1.3, 0.84, 0.3], WHITE: Rgb = [1.2, 1.05, 0.8]
const STONE = ['daA', 'daB'] as const, PLATE = ['voA', 'voB'] as const

// ---------------------------------------------------------------- shots leave

/** a bolt that falls out of the sky belongs to somebody's rain: in whose colours? */
const rain = (p: LoaPress, x: number, z: number): Dress | null => {
  const fields = (p.w?.fire as Partial<Guns> | undefined)?.fields
  if (fields) for (const q of fields) if (q.what === 'mua' && Math.hypot(q.x - x, q.z - z) < q.r + 2) return DRESS[q.look]
  return null
}

export function shot(p: LoaPress, e: EvOf<'ban'>) {
  const { kind, x, y, z, tx, ty, tz, dur } = e, a = p.tier(x, z, 4), b = p.tier(tx, tz, 4)
  if (!a && !b) return
  const near = !!e.mine || Math.max(a, b) === 2, s = p.sp, d = Math.hypot(tx - x, ty - y, tz - z) || 1, dx = (tx - x) / d, dy = (ty - y) / d, dz = (tz - z) / d
  if (y - ty > 8 && kind !== 'da' && kind !== 'daGiac') { fromSky(p, e, near, dx, dy, dz); return }
  p.fly.put(kind, x, y, z, tx, ty, tz, dur)
  switch (kind) {
    case 'no': case 'lienChau':
      if (e.mine) {
        s.stamp('sang', 'sao', 'vang').at(x + dx * 0.5, y, z + dz * 0.5).size(0.14, 0.5).roll(rnd(0, 1)).life(0.09, 0.45).put()
        for (const k of [-1, 1]) s.stamp('sang', 'manh', 'vang').at(x, y, z).vel(dx * 3 - dz * k * 4, 1.2, dz * 3 + dx * k * 4).size(0.12).streak(0.03).wide(0.6).drag(6).life(0.15, -0.4).put()
        p.jolt(0.03)
      } else if (a && p.may(1, near)) { p.low(true); p.sp.stamp('sang', 'sao', 'vang').at(x + dx * 0.4, y, z + dz * 0.4).size(0.08, 0.3).roll(rnd(0, 1)).life(0.08, 0.4).put(); p.low(false) }
      break
    case 'tenGiac':
      // it stands where it struck, for a while
      if (b && p.may(2, false)) {
        p.low(true)
        p.sp.stamp('vat', 'ten', 'bac').at(tx, ty - 0.35, tz).along(dx, Math.min(dy, -0.5), dz, 0.25).foot(-1).size(0.5).life(rnd(1.2, 2.2), 0.7).after(dur).put()
        p.puff('bui', tx, ty - 0.4, tz, 0, 0.5, 0, 0.13, 0.48, 0.59, dur, 2.4)
        p.low(false)
      }
      break
    case 'sung': case 'phao': {
      const big = kind === 'phao' ? 1.5 : 1, mx = x + dx * 0.4, my = y + dy * 0.4, mz = z + dz * 0.4
      if (!a || !p.may(e.mine ? 0 : 26, near)) break
      s.stamp('sang', 'sao', 'son').at(mx, my, mz).size(0.4 * big, 1.1 * big).roll(rnd(0, 1)).life(0.1, 0.5).put()
      for (let i = 0; i < 3; i++) p.tongue(mx, my, mz, dx * (7 + i * 4) * big + rnd(-2, 2), dy * 7 + rnd(0, 2), dz * (7 + i * 4) * big + rnd(-2, 2), 0.35 * big, 0.85 * big, 0.2)
      for (let i = p.n(4 * big); i > 0; i--) { const v = rnd(2, 6) * big; p.puff('khoi', mx, my, mz, dx * v + rnd(-1, 1), rnd(0.4, 1.4), dz * v + rnd(-1, 1), (0.3 * big) * 1.3, (rnd(0.7, 1.2) * big) * 1.5, (rnd(0.9, 1.7)) * 1.3, rnd(0, 0.05), 2.4) }
      if (big > 1) p.dust(7, x, p.top(x, z), z, 0.7, 3.4, 0.6, 0.9)
      p.glow(mx, my, mz, 7 * big, 2, 0.16); p.jar(0.1 * big, x, z)
      break
    }
    case 'da': case 'daGiac':
      if (!a || !p.may(8, near)) break
      p.dust(5, x, p.top(x, z), z, 0.8, 2.4, 0.5, 0.8); p.chips(3, ['rom', 'dam'], 'rom', x, y, z, 3, 4, 0.16, 0.8)
      p.jar(0.06, x, z)
      break
    case 'noThan': greatBolt(p, x, y, z, tx, ty, tz, dx, dz, d, dur, !!e.mine || near); break
    case 'phap':
      if (!a || !p.may(5, near)) break
      for (let i = 0; i < 3; i++) s.stamp('sang', 'cao', 'hoLua').at(x, y, z).swirl((i / 3) * TAU, 0.15, 2.4, 7, 1.2).size(0.15, 0.34).life(0.4, 0.4).put()
      p.glow(x, y, z, 4, 0.8, 0.3, GHOST)
      break
  }
}

/** Cao Lỗ's bolt: the ground jumps under the bow, and all along its way the dust stands up. */
function greatBolt(p: LoaPress, x: number, y: number, z: number, tx: number, ty: number, tz: number, dx: number, dz: number, d: number, dur: number, near: boolean) {
  const s = p.sp, foot = p.top(x, z), yaw = Math.atan2(dx, dz)
  if (!p.may(near ? 20 : 34, near)) return
  s.stamp('sang', 'sao', 'vang').at(x + dx, y, z + dz).size(0.6, 2.1).roll(0.4).life(0.16, 0.4).put()
  p.veil.put('mui', x + dx * 2.6, y - 0.7, z + dz * 2.6, yaw, GOLD, 0.9, 0.2, [1.1, 2.6, 1.5, 1])
  for (let i = p.n(8); i > 0; i--) { const v = rnd(8, 20); s.stamp('sang', 'manh', 'vang').at(x + dx, y, z + dz).vel(dx * v + rnd(-3, 3), rnd(-1, 3), dz * v + rnd(-3, 3)).size(rnd(0.14, 0.26)).streak(0.035).wide(0.6).drag(3.5).life(rnd(0.2, 0.36), -0.4).put() }
  p.dust(9, x, foot, z, 0.6, 4.4, 0.6, 0.8)
  p.glow(x + dx * 2, y + 0.5, z + dz * 2, 9, 2.2, 0.28); p.jar(0.2, x, z)
  RAYS.add(p, x, (foot + p.top(tx, tz)) / 2, z, dx, dz, d, near ? 1.1 : 0.8, GOLD)
  const n = Math.min(14, Math.floor(d / 2.1))
  for (let i = 1; i <= n; i++) {
    const k = i / n, qx = x + (tx - x) * k, qz = z + (tz - z) * k, qy = p.top(qx, qz), at = dur * k, side = i % 2 ? 1 : -1
    if (!p.tier(qx, qz)) continue
    p.puff('bui', qx + dz * side * 0.3, qy + 0.2, qz - dx * side * 0.3, dz * side * rnd(0.8, 2) + dx * 1.5, rnd(0.6, 1.3), -dx * side * rnd(0.8, 2) + dz * 1.5, 0.26, (rnd(0.45, 0.8)) * 1.5, (rnd(0.6, 1)) * 1.3, at, 2.4)
  }
  p.slivers(5, 'vang', tx, ty, tz, 8, 0.18, 0.3, 0.6, dur); p.dust(4, tx, p.top(tx, tz), tz, 0.2, 2.6, 0.5, 0.7, 'bui', dur)
}

/** One bolt of a rain. What it does on landing is printed ahead of time. */
function fromSky(p: LoaPress, e: EvOf<'ban'>, near: boolean, dx: number, dy: number, dz: number) {
  const { kind, x, y, z, tx, ty, tz, dur } = e, theirs = kind === 'tenGiac', q = theirs ? null : rain(p, tx, tz), ink: InkName = theirs ? 'bac' : q?.light ?? 'vang'
  p.fly.put(theirs ? 'tenGiac' : 'lienChau', x, y, z, tx, ty, tz, dur, 0, theirs ? undefined : ink, 1.5)
  if (!p.may(8, near)) return
  const s = p.sp
  s.stamp('vat', 'ten', theirs ? 'bac' : 'dongNong').at(tx, ty - 0.3, tz).along(dx, dy, dz, rnd(0.2, 0.34)).foot(-1).size(0.72).life(rnd(1.3, 2), 0.7).after(dur).put()
  if (kind === 'phao') { p.fire(4, tx, ty + 0.2, tz, 3, 3, 0.7, 0.4, dur); p.glow(tx, ty + 0.6, tz, 5, 1.2, 0.25, WARM, dur) }
  s.stamp('sang', 'tia', ink).at(tx, ty + 0.3, tz).size(1.2, 0.4).life(0.15, 0.5).after(dur).put()
  p.mark('vong', tx, ty, tz, { ink: theirs ? 'bac' : ink, r0: 0.1, r1: 1.15, life: 0.36, after: dur, p: [0.07, 0, 0] })
  if (p.wet(tx, tz)) p.splash(tx, ty, tz, 0.7, dur)
  else { p.chips(2, STONE, 'dat', tx, ty + 0.1, tz, 2.6, 5, 0.11, 0.6, dur); p.dust(2, tx, ty, tz, 0.1, 1.5, 0.34, 0.6, 'bui', dur) }
}

/** Streaks of light left on the ground by great shots; each fades for half a second. */
interface Ray { x: number; y: number; z: number; dx: number; dz: number; len: number; w: number; born: number; rgb: Rgb; life: number }
export const RAYS = {
  all: Array.from({ length: 10 }, (): Ray => ({ x: 0, y: 0, z: 0, dx: 0, dz: 1, len: 0, w: 1, born: -9, rgb: GOLD, life: 0.55 })), at: 0,
  add(p: LoaPress, x: number, y: number, z: number, dx: number, dz: number, len: number, w: number, rgb: Rgb, life = 0.55, after = 0) {
    Object.assign(this.all[this.at = (this.at + 1) % this.all.length], { x, y, z, dx, dz, len, w, rgb, life, born: p.now + after })
  },
  draw(p: LoaPress) {
    for (const r of this.all) { const k = (p.now - r.born) / r.life; if (k >= 0 && k < 1) p.zones.put('vach', r.x, r.y, r.z, r.w, k, 0.9, r.rgb, r.dx, r.dz, r.len, r.born % 1) }
  },
  clear() { for (const r of this.all) r.born = -9 },
}

/** One puff of the fire lance. Puffs overlap, so ten a second read as one roaring flame. */
export function lance(p: LoaPress, e: EvOf<'phunLua'>) {
  const { x, y, z, dx, dz, r } = e, s = p.sp
  for (let i = 0; i < 3; i++) {
    const late = i * 0.033, life = rnd(0.36, 0.5), side = rnd(-0.17, 0.17), v = (r * 3.1) / (1 - Math.exp(-3.1 * life)) * rnd(0.72, 1)
    const vx = (dx - dz * side) * v, vz = (dz + dx * side) * v, vy = rnd(-0.6, 1.4), sh = pick(['luaA', 'luaB', 'luaA'] as const), w = i % 2 ? 1 : -1, size = rnd(0.95, 1.4)
    for (const [layer, ink, k, l] of LAYERS) s.stamp(layer, sh, ink).at(x, y, z).vel(vx, vy, vz).size(0.14 * k, size * k).drag(3.1).grav(-3).streak(0.012).wide(w * 0.85).life(life * l, 0.45).after(late).put()
  }
  if (Math.random() < 0.45) p.puff('den', x + dx * r * 0.75, y + 0.5, z + dz * r * 0.75, dx * 4, 2.4, dz * 4, 0.39, 1.35, 1.17, 0, 2.4)
  p.slivers(2, 'tan', x + dx * r * 0.45, y + 0.2, z + dz * r * 0.45, 5, 0.1, 0.55, 0.6)
  p.glow(x + dx * r * 0.5, y + 0.6, z + dz * r * 0.5, 8, 1.35, 0.3, WARM)
}
const LAYERS = [['ngoai', 'luaNgoai', 1, 1], ['giua', 'luaGiua', 0.7, 0.86], ['trong', 'luaTrong', 0.4, 0.62]] as const

// ---------------------------------------------------------------- blows

/** A swing: a short arc of light that runs the way the weapon goes. */
export function swing(p: LoaPress, e: EvOf<'chem'>, weapon: Weapon, left: boolean) {
  const { x, z, face, r } = e, foot = p.top(x, z), dir = left ? -1 : 1
  if (e.who === 'foe') {
    if (p.may(1, false) && p.tier(x, z)) p.veil.put('chem', x, foot + 1.05, z, face, IRON, 0.55, 0.2, [Math.max(1.35, r * 1.05), 1.6 * dir, 0.5, 0.3 * dir], 0.1, 0.6)
    return
  }
  if (e.who === 'self') {
    if (weapon === 'tay') {
      // a fist: a stab of air, no blade
      const hx = x + Math.sin(face) * 1.1, hz = z + Math.cos(face) * 1.1
      p.veil.put('chem', x, foot + 1.15, z, face, WHITE, 0.5, 0.17, [r * 0.85, 0.9 * dir, 0.42, 0.25 * dir], 0.12, 0.6)
      p.puff('bui', hx, foot + 0.9, hz, Math.sin(face) * 2, 0.4, Math.cos(face) * 2, 0.1, 0.45, 0.39, 0, 3)
      return
    }
    p.veil.put('chem', x, foot + 1.1, z, face, WHITE, 1, 0.27, [r * 1.06, 2.5 * dir, 0.56, 0.16 * dir], 0.16, 0.62)
    p.veil.put('chem', x, foot + 1.02, z, face, GOLD, 0.7, 0.32, [r * 0.86, 2.2 * dir, 0.5, 0.2 * dir], 0.1, 0.7, 0.02)
    p.jolt(0.03)
    return
  }
  if (!p.tier(x, z) || !p.may(2, false)) return
  const long = r >= 2.4, d = DRESS[(e.who === 'pal' || e.who === 'linh' ? 'vang' : HERO[e.who]?.skill.look) ?? 'vang']
  // a spear goes straight, all other steel goes round
  if (long) { p.veil.put('mui', x + Math.sin(face) * (r + 0.7), foot + 0.75, z + Math.cos(face) * (r + 0.7), face, WHITE, 0.8, 0.16, [0.28, r * 0.95, 0.6, 1]); return }
  p.veil.put('chem', x, foot + 1.05, z, face, WHITE, 0.8, 0.26, [Math.max(1.5, r * 0.98), 2.1 * dir, 0.52, 0.22 * dir], 0.14, 0.62)
  p.veil.put('chem', x, foot + 1, z, face, d.rgb, 0.4, 0.3, [Math.max(1.4, r * 0.84), 1.9 * dir, 0.5, 0.26 * dir], 0.1, 0.7, 0.02)
}

export function hit(p: LoaPress, e: EvOf<'trung'>) {
  const { kind, r, crit, mine } = e, t = p.tier(e.x, e.z, r)
  if (!t) return
  if (mine) p.count(e.foe, e.x, e.y, e.z, r, e.dmg, crit)
  if (r > 0) { blast(p, e, t); return }
  const x = e.x + p.eye.x * 0.6, y = e.y + p.eye.y * 0.4, z = e.z + p.eye.z * 0.6
  const near = mine || t === 2
  if (e.dmg > 0 && kind !== 'lua' && p.flesh(e.foe) && (mine || (near && p.may(3, true)))) blood(p, x, y, z, e.dx ?? 0, e.dz ?? 0, mine ? (crit ? 1.5 : 1) : 0.6)
  // his own blow: a flash, a spray that flies on the way the blow was going, a jolt in the hand
  if (mine && kind !== 'lua' && kind !== 'chieu' && kind !== 'dash' && p.may(9, true)) {
    const s = p.sp, dx = e.dx ?? 0, dz = e.dz ?? 0, k = (crit ? 1.55 : 1) * (kind === 'dam' ? 0.6 : 1), steel = kind === 'riu' || kind === 'guom'
    s.stamp('sang', 'sao', crit ? 'son' : 'vang').at(x, y, z).size(0.22, 0.92 * k).roll(rnd(0, 1.5)).life(0.12, 0.4).put()
    if (crit) s.stamp('sang', 'tia', 'vang').at(x, y + 0.2, z).roll(rnd(0.2, 0.6)).size(0.6, 1.9).life(0.22, 0.35).put()
    for (let i = crit ? 7 : 4; i > 0; i--) s.stamp('sang', 'manh', i % 2 ? 'vang' : 'son').at(x, y, z).vel(dx * rnd(5, 12) + rnd(-3, 3), rnd(0.5, 5), dz * rnd(5, 12) + rnd(-3, 3)).size(0.16 * k).streak(0.035).wide(0.7).drag(4).grav(7).life(rnd(0.16, 0.3), -0.4).put()
    if (steel || crit) p.chips(steel ? 2.4 : 1.5, PLATE, 'bac', x, y, z, 4.5, 6, 0.12, 0.7)
    p.puff('bui', x, y - 0.4, z, dx * 2.4, 0.7, dz * 2.4, 0.16, (0.5 * k) * 1.5, 0.59, 0, 3)
    if (crit) p.mark('vong', x, p.top(x, z), z, { ink: 'son', r0: 0.2, r1: 1.7, life: 0.32, p: [0.11, 12, 0.24] })
    p.glow(x, y + 0.3, z, 4 * k, 1.1 * k, 0.15); p.jolt(crit ? 0.17 : kind === 'dam' ? 0.045 : 0.07)
    return
  }
  // everybody else's
  const poor = !p.may(4, near)
  if (poor && !p.may(1, false)) return
  p.low(!mine)
  const s = p.sp
  if (poor) s.stamp('sang', 'sao', 'vang').at(x, y, z).size(0.08, 0.32).roll(rnd(0, 1.5)).life(0.1, 0.4).put()
  else switch (kind) {
    case 'lua': p.tongue(x, y - 0.5, z, rnd(-1, 1), rnd(1, 2.4), rnd(-1, 1), 0.18, 0.5, 0.32); break
    case 'chong':
      s.stamp('sang', 'sao', 'bac').at(x, y - 0.8, z).size(0.08, 0.4).life(0.12, 0.4).put()
      p.puff('bui', x, y - 0.9, z, 0, 0.7, 0, 0.16, 0.63, 0.59, 0, 2.4)
      break
    case 'dash': {
      const dx = e.dx ?? 0, dz = e.dz ?? 0
      s.stamp('sang', 'chem', 'vang').at(x, y, z).size(0.4, 0.9).roll(rnd(0, TAU)).life(0.17, 0.35).put()
      p.puff('bui', x, y - 0.5, z, dx * 3, 1, dz * 3, 0.26, 1.05, 0.65, 0, 3)
      break
    }
    case 'noThan':
      s.stamp('sang', 'sao', 'vang').at(x, y, z).size(0.2, 1).roll(rnd(0, 1.5)).life(0.13, 0.4).put()
      for (let i = 0; i < 2; i++) s.stamp('sang', 'manh', 'vang').at(x, y, z).vel((e.dx ?? 0) * 14 + rnd(-3, 3), rnd(1, 5), (e.dz ?? 0) * 14 + rnd(-3, 3)).size(0.2).streak(0.04).wide(0.6).drag(4).life(0.25, -0.4).put()
      p.puff('bui', x, y - 0.6, z, (e.dx ?? 0) * 3, 1, (e.dz ?? 0) * 3, 0.26, 0.9, 0.78, 0, 2.6)
      break
    default: {
      const steel = kind === 'guom' || kind === 'riu'
      s.stamp('sang', 'sao', crit ? 'son' : 'vang').at(x, y, z).size(0.1, crit ? 0.8 : 0.46).roll(rnd(0, 1.5)).life(0.12, 0.42).put()
      if (steel) p.chips(1, PLATE, 'bac', x, y, z, 3.4, 5, 0.1, 0.55)
      s.stamp('sang', 'manh', 'vang').at(x, y, z).vel((e.dx ?? 0) * 6 + rnd(-3, 3), rnd(1, 4), (e.dz ?? 0) * 6 + rnd(-3, 3)).size(0.12).streak(0.03).wide(0.7).drag(4).life(0.2, -0.4).put()
      if (t === 2) p.puff('bui', x, y - 0.5, z, (e.dx ?? 0) * 1.6, 0.5, (e.dz ?? 0) * 1.6, 0.1, 0.54, 0.52, 0, 3)
    }
  }
  p.low(false)
}

/** Drops that fly the way the blow went, fall, and a few that stay on the ground for a moment. */
export function blood(p: LoaPress, x: number, y: number, z: number, dx: number, dz: number, k: number) {
  const s = p.sp
  for (let i = p.n(9 * k); i > 0; i--) s.stamp('vat', 'giot', 'mau').at(x, y, z).vel(dx * rnd(2, 7) + rnd(-2.6, 2.6), rnd(1.5, 5.5), dz * rnd(2, 7) + rnd(-2.6, 2.6)).grav(17).size(rnd(0.07, 0.15) * (0.7 + 0.4 * k)).streak(0.03).life(rnd(0.35, 0.6), -0.2).put()
  p.puff('bui', x, y - 0.1, z, dx * 2, 0.4, dz * 2, 0.08, 0.34 * k, 0.24, 0, 3)
}

/** Everything that bursts over a circle. */
function blast(p: LoaPress, e: EvOf<'trung'>, t: 1 | 2) {
  const { kind, x, z, r, mine } = e, y = Math.max(e.y - 1.5, p.top(x, z)), near = mine || t === 2
  switch (kind) {
    case 'phao': if (p.may(34, near)) boom(p, x, y, z, r); else if (p.may(6, false)) puff(p, x, y, z, r); break
    case 'sung':
      if (!p.may(26, near)) { if (p.may(6, false)) puff(p, x, y, z, r); break }
      p.mark('vong', x, y, z, { ink: 'son', r0: 0.3, r1: r * 1.05, life: 0.38, p: [0.12, 16, 0.3] })
      p.burst(x, y + 0.9, z, 1)
      p.fire(5, x, y + 0.8, z, 5, 4, 0.85, 0.36); p.smoke(4, 'khoi', x, y + 0.8, z, 3, 2.2, 0.75, 1, 0.02, 1); p.slivers(9, 'vang', x, y + 0.8, z, 11, 0.2, 0.34)
      p.dust(5, x, y, z, 0.5, 3.6, 0.5, 0.7); p.glow(x, y + 1, z, 7, 2, 0.26); p.jar(mine ? 0.2 : 0.12, x, z)
      break
    case 'da': {
      if (!p.may(26, near)) { if (p.may(6, false)) puff(p, x, y, z, r); break }
      const k = r / 3.4
      p.mark('nut', x, y, z, { ink: 'bui', r1: r * 0.85, life: 2.6, p: [8, 0.13] })
      p.dust(12, x, y, z, 0.6, 7 * k, 1.05 * k, 1.15); p.smoke(5, 'bui', x, y + 0.4, z, 2.6, 3.2, 0.95 * k, 1.3)
      p.chips(9, STONE, 'da', x, y + 0.4, z, 7 * k, 9, 0.24, 1.3); p.chips(6, STONE, 'dat', x, y + 0.2, z, 5, 7, 0.17, 1)
      if (p.wet(x, z)) p.splash(x, y, z, 2.2 * k)
      p.jar(0.3, x, z)
      break
    }
    case 'lua':
      if (!p.may(24, near)) break
      p.fire(9, x, y + 0.4, z, r * 2.4, 4, 1.15, 0.5); p.smoke(5, 'khoiDen', x, y + 1, z, 2.4, 3, 1, 1.4, 0.06, 1); p.motes(10, 'tan', x, y, z, r * 0.8, 4, 0.12, 1.2)
      p.glow(x, y + 1.4, z, r * 3, 2.2, 0.5); p.jar(0.14, x, z)
      break
    // the stamp of the great dead one
    case 'dam': slam(p, x, y, z, r, GRAVE, 'bac'); break
    case 'guom': case 'riu': break // the arc of the blade has shown it
    default:
      if (!p.may(8, near)) break
      p.mark('vong', x, y, z, { ink: 'vang', r0: 0.3, r1: r, life: 0.36, p: [0.07, 0, 0] })
      p.dust(5, x, y, z, r * 0.3, 3, 0.5, 0.7); p.jar(0.08, x, z)
  }
}
/** what a burst comes to when there is no ink left: dust, and a light in it */
function puff(p: LoaPress, x: number, y: number, z: number, r: number) {
  p.low(true)
  for (let i = 0; i < 3; i++) p.puff('bui', x, y + 0.5, z, rnd(-3, 3), rnd(0.8, 2), rnd(-3, 3), 0.39, (r * 0.4) * 1.5, 1.04, 0, 2.6)
  p.sp.stamp('sang', 'sao', 'son').at(x, y + 0.7, z).size(0.3, r * 0.5).life(0.14, 0.4).put()
  p.low(false)
}

/** Gunpowder: a flash, a ball of fire that turns to smoke, earth thrown up. */
export function boom(p: LoaPress, x: number, y: number, z: number, r: number) {
  const k = r / 3.4
  p.burst(x, y + 0.8, z, 1.5 * k)
  p.mark('vong', x, y, z, { ink: 'son', r0: 0.4, r1: r * 1.1, life: 0.42, p: [0.12, 20, 0.36] })
  p.fire(8, x, y + 0.5, z, 8 * k, 6 * k, 1.25 * k, 0.44)
  p.smoke(7, 'khoi', x, y + 0.8, z, 4.6 * k, 3.4, 1.15 * k, 1.5, 0.03, 1); p.smoke(4, 'khoiDen', x, y + 1.2, z, 1.6 * k, 4.4, 1 * k, 1.8, 0.06, 1)
  p.slivers(10, 'tan', x, y + 0.5, z, 14, 0.18, 0.5)
  p.glow(x, y + 1.4, z, 10 * k, 2.4, 0.34); p.jar(0.24 + 0.06 * k, x, z)
  if (p.wet(x, z)) { p.splash(x, y, z, 2.4 * k); return }
  p.chips(8, ['daA', 'daB', 'tan'], 'dat', x, y + 0.3, z, 7 * k, 11, 0.2, 1.15); p.dust(6, x, y, z, 0.6, 6 * k, 0.8, 0.9) // the black place it leaves is the ground's own business (view/ground.ts)
}

/** Something very heavy comes down. */
export function slam(p: LoaPress, x: number, y: number, z: number, r: number, rgb: Rgb, ink: InkName, jolt = 0.45) {
  if (!p.tier(x, z, r)) return
  const k = r / 5
  p.mark('nut', x, y, z, { ink, r1: r * 1.05, life: 2, p: [10, 0.2] }); p.mark('vong', x, y, z, { ink, r0: 0.6, r1: r * 1.15, life: 0.5, p: [0.16, 24, 0.4] })
  p.veil.put('vanh', x, y + 0.3, z, 0, rgb, 0.7, 0.45, [r * 1.05, 1.1, 1.3, 0.15])
  p.dust(14, x, y, z, 1, 9 * k, 1.25 * k + 0.3, 1.25); p.smoke(5, 'bui', x, y + 0.4, z, 3, 3, 1.1, 1.3)
  p.chips(11, STONE, 'dat', x, y + 0.3, z, 7 * k + 2, 11, 0.26, 1.3); p.chips(5, STONE, 'da', x, y + 0.3, z, 6, 12, 0.32, 1.4)
  p.jar(jolt, x, z)
}

// ---------------------------------------------------------------- they fall

export function die(p: LoaPress, e: EvOf<'chet'>, dawn: boolean) {
  const { kind, x, z, mine } = e, t = p.tier(x, z, 1)
  if (isBoss(kind)) { fallBoss(p, e); return }
  if (kind === 'xacKhong') { fallGiant(p, x, z, dawn); return }
  if (!t) return
  const y = p.top(x, z), near = mine || t === 2, dead = isDead(kind), big = Math.min(2.4, 0.7 + FOE[kind].r * 0.75), wet = p.wet(x, z)
  if (mine && p.may(7, true)) {
    // his: a ring under it, and a little of its strength comes to him
    p.mark('vong', x, y, z, { ink: dead ? 'ngoc' : 'vang', r0: 0.2, r1: 1.5 * big, life: 0.34, p: [0.08, 0, 0] })
    for (let i = 0; i < (big > 1.2 ? 3 : 1); i++) p.sp.stamp('sang', 'cham', 'dom').at(x, y + 0.9, z).vel(rnd(-3, 3), rnd(3, 6), rnd(-3, 3)).drag(2).toHero().size(0.08, 0.15).life(rnd(0.6, 0.85), -0.95).after(0.08).put()
    p.jolt(0.05)
  }
  if (dead && dawn) { ash(p, x, y, z, big, near); return }
  if (!p.may(near ? 7 : 3, near)) return
  p.low(!mine)
  const s = p.sp
  if (wet) p.splash(x, y, z, 0.9 * big)
  if (dead) {
    // what drove it leaves it: grey crumbs, and something pale that goes up and is gone
    p.chips(3, ['voB', 'canh'], 'ma', x, y + 0.8, z, 2.6, 4, 0.13 * big, 0.8)
    p.air.put('ma', x, y + 0.8, z, rnd(-0.3, 0.3), 1.6, 0, 0.35 * big, 0.75 * big, rnd(0.9, 1.4), 0, 0.8, 0.9, 0, 1.5, 0.7)
    if (near) { p.breath(1.4, x, y, z, 0.6, 0.9 * big, 1.3); for (let i = 0; i < 2; i++) s.stamp('sang', 'tan', 'ngoc').at(x + rnd(-0.4, 0.4), y + rnd(0.3, 1.2), z).vel(0, rnd(1.2, 2.6), 0).sway(0.4).size(0.05, 0.1).life(rnd(0.6, 1.1), -0.5).put() }
  } else if (kind === 'xe' || kind === 'nem') {
    p.chips(12, ['dam', 'van'], 'go', x, y + 1.2, z, 6, 9, 0.34, 1.6); p.dust(10, x, y, z, 1, 5, 1, 1.1); p.jar(0.25, x, z)
  } else if (!wet) {
    // the ground takes him: a low roll of dust, a second after it for a horse
    const a = rnd(0, TAU), n = near ? 3 : 1
    for (let i = 0; i < n; i++) { const b = a + i * 2.1, c = Math.cos(b), q = Math.sin(b); p.puff('bui', x + c * 0.4, y + 0.2, z + q * 0.4, c * rnd(1, 2.2), rnd(0.3, 0.8), q * rnd(1, 2.2), (0.18 * big) * 1.3, (rnd(0.45, 0.7) * big) * 1.5, (rnd(0.55, 0.95)) * 1.3, 0.16 + i * 0.03, 2.6) }
    if (near) p.chips(1.4, PLATE, 'bac', x, y + 0.9, z, 3, 5, 0.12, 0.8)
    if (big > 1.2) p.dust(5, x, y, z, 0.6, 3, 0.7, 0.9, 'bui', 0.12)
  }
  p.low(false)
}

/** Dawn finds them: they stand a breath in the light and go up as warm ash. */
function ash(p: LoaPress, x: number, y: number, z: number, big: number, near: boolean) {
  if (!p.may(near ? 9 : 4, near)) return
  p.low(true)
  const s = p.sp, n = near ? 7 : 3
  s.stamp('sang', 'manh', 'vang').at(x, y, z).along(0, 1, 0).foot(1).wide(0.5).size(0.6, 1.9 * big).life(0.5, 0.25).put()
  for (let i = 0; i < n; i++) s.stamp('sang', 'tan', 'tan').at(x + rnd(-0.4, 0.4) * big, y + rnd(0.2, 1.8) * big, z + rnd(-0.3, 0.3)).vel(rnd(0.2, 1.4), rnd(1, 3), rnd(-0.4, 0.4)).drag(0.6).sway(0.6).roll(rnd(0, 6), rnd(-4, 4)).size(0.05, rnd(0.07, 0.15)).life(rnd(0.9, 2.2), -0.5).after(rnd(0, 0.25)).put()
  if (near) { p.tongue(x, y, z, 0, 0.8, 0, 0.3, 0.9 * big, 0.5, 0, true); p.puff('khoi', x, y + 0.8, z, rnd(0.3, 1), 1.6, 0, 0.39, (0.9 * big) * 1.5, 1.69, 0.1, 1) }
  p.low(false)
}

/** The heap comes apart into the earth it was made of, and all that were in it go up. */
function fallGiant(p: LoaPress, x: number, z: number, dawn: boolean) {
  const y = p.top(x, z), s = p.sp, light = dawn ? WARM : GHOST, ink: InkName = dawn ? 'vang' : 'ngoc'
  if (!p.tier(x, z, 8)) return
  p.jar(0.7, x, z); p.jar(0.45, x, z, 0.35); p.glow(x, y + 3, z, 14, 1.8, 1.4, light)
  slam(p, x, y, z, 5, dawn ? GOLD : GRAVE, ink, 0.6)
  p.chips(16, STONE, 'dat', x, y + 2.4, z, 7, 9, 0.42, 1.8); p.chips(10, ['voA', 'voB', 'canh'], 'ma', x, y + 2.4, z, 6, 10, 0.24, 1.8)
  p.smoke(9, 'bui', x, y + 1.6, z, 4.5, 2.6, 1.8, 1.9)
  p.veil.put('cot', x, y, z, 0, dawn ? GOLD : GRAVE, 0.9, 2.2, [2, 9, 0.5, 0.6], 3)
  for (let i = p.n(16); i > 0; i--) { const a = rnd(0, TAU), q = rnd(0.2, 2); s.stamp('sang', 'cao', ink).at(x + Math.cos(a) * q, y + rnd(0.4, 3), z + Math.sin(a) * q).vel(rnd(-0.5, 0.5), rnd(1.6, 3.4), rnd(-0.5, 0.5)).drag(0.4).sway(0.6).size(0.25, rnd(0.4, 0.7)).life(rnd(1.2, 2.4), 0.3).after(rnd(0.1, 0.9)).put() }
}

/** A general of theirs goes down: a held breath, light breaking out of the armour, and then the field is still. */
function fallBoss(p: LoaPress, e: EvOf<'chet'>) {
  const { x, z } = e, y = p.top(x, z), s = p.sp, T = 1.15
  p.flash(0.16, [1, 0.93, 0.78], 0.3); p.jar(0.5, x, z); p.glow(x, y + 3, z, 14, 1.8, 1.5, WARM)
  p.mark('nut', x, y, z, { ink: 'vang', r1: 7, life: 3, p: [11, 0.2] })
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rnd(-0.2, 0.2), e1 = rnd(0.4, 1.2), at = 0.08 + i * 0.1
    s.stamp('sang', 'manh', 'vang').at(x, y + 1.8, z).along(Math.cos(a) * Math.cos(e1), Math.sin(e1), Math.sin(a) * Math.cos(e1)).foot(1).size(1, rnd(2.8, 4.4)).wide(0.36).life(T - at + 0.12, 0.8).after(at).put()
    p.chips(2, PLATE, 'bac', x, y + rnd(0.8, 2.6), z, 5, 6, 0.2, 1.3, at)
  }
  p.flash(0.26, [1, 0.94, 0.8], 0.6, T); p.jar(0.95, x, z, T); p.glow(x, y + 3, z, 20, 3, 1.2, WARM, T)
  s.stamp('sang', 'mat', 'vang').at(x, y + 2, z).size(1.2, 6).roll(0.1, 0.4).life(0.45, 0.5).after(T).put()
  p.mark('vong', x, y, z, { ink: 'son', r0: 1, r1: 13, life: 0.9, after: T, p: [0.3, 46, 0.8] })
  p.mark('bang', x, y, z, { ink: 'vang', r0: 1, r1: 15, life: 1.8, after: T + 0.12, turn: 0.3, p: [4, 4, 0.4] })
  p.veil.put('vanh', x, y + 0.4, z, 0, GOLD, 0.9, 0.9, [13, 1.6, 2.2, 0.06], 0, 0, T); p.veil.put('cot', x, y, z, 0, GOLD, 1, 2.4, [2.4, 13, 0.4, 0.4], 4, 0, T)
  p.chips(22, PLATE, 'bac', x, y + 2, z, 12, 13, 0.3, 2, T); p.dust(18, x, y, z, 1.4, 11, 1.6, 1.6, 'bui', T); p.slivers(24, 'vang', x, y + 2, z, 20, 0.36, 0.8, 0.4, T)
  for (let i = p.n(34); i > 0; i--) { const a = rnd(0, TAU), q = rnd(0, 3.4); s.stamp('sang', 'tan', 'tan').at(x + Math.cos(a) * q, y + rnd(0, 3), z + Math.sin(a) * q).vel(rnd(-1.2, 1.2), rnd(1.5, 4.6), rnd(-1.2, 1.2)).drag(0.7).sway(0.7).roll(a, rnd(-4, 4)).size(0.05, rnd(0.08, 0.17)).life(rnd(1.4, 3.4), -0.5).after(T + rnd(0, 0.5)).put() }
}

// ---------------------------------------------------------------- the dead get up

export function rise(p: LoaPress, e: EvOf<'xacDay'>) {
  const { x, z } = e, y = p.top(x, z), t = p.tier(x, z, e.big ? 8 : 1), s = p.sp
  if (!t) return
  if (e.big) {
    // the whole heap heaves, sinks, and stands up as one
    p.mark('nut', x, y, z, { ink: 'ngoc', r1: 7.5, life: 3.4, p: [12, 0.26] })
    for (const [r, at] of [[7, 0], [6, 0.5], [9, 1]] as const) p.mark('vong', x, y, z, { ink: 'ngoc', r0: at < 1 ? r * 1.4 : 1, r1: at < 1 ? 1.5 : r, life: 0.8, after: at, p: [0.15, 0, 0] })
    p.breath(12, x, y, z, 4.5, 2, 3); p.breath(8, x, y + 0.6, z, 2.6, 2.4, 2.6, 0.6)
    p.dust(14, x, y, z, 2.4, 5, 1.3, 1.5, 'bui', 0.9); p.chips(20, STONE, 'dat', x, y + 0.6, z, 6.5, 13, 0.36, 1.7, 0.95); p.chips(8, STONE, 'dat', x, y + 0.3, z, 4, 6, 0.24, 1.2, 0.3)
    p.veil.put('cot', x, y, z, 0, GRAVE, 1, 2.6, [2.6, 8, 0.8, 1.3], 2.2)
    p.veil.put('vanh', x, y + 0.4, z, 0, GRAVE, 0.8, 0.8, [8, 1.2, 1.8, 0.1], 0, 0, 0.95)
    for (let i = 0; i < 10; i++) s.stamp('sang', 'cao', 'hoLua').at(x, y + 0.3, z).swirl((i / 10) * TAU, 4.6, -1.9, 2.3, 1.1).size(0.2, 0.75).life(1.9, 0.7).after(i * 0.05).put()
    p.glow(x, y + 2.4, z, 15, 2, 2.4, GHOST); p.jar(0.35, x, z); p.jar(0.3, x, z, 0.45); p.jar(0.85, x, z, 0.95)
    return
  }
  const near = t === 2
  const rich = near && p.may(9, true)
  if (!rich && !p.may(2, false)) return
  p.low(!rich)
  if (rich) p.zones.mark('nut', x, y, z, GRAVE, 0, rnd(1.2, 1.7), 1.8, 0, 6, 0, 0.7)
  p.breath(rich ? 3.4 : 1.6, x, y, z, 0.8, 1.35, 2)
  p.low(false)
  if (!rich) return
  p.chips(5, STONE, 'dat', x, y + 0.15, z, 2.4, 5, 0.14, 0.9, 0.15)
  p.puff('bui', x, y + 0.25, z, rnd(-0.5, 0.5), 0.7, rnd(-0.5, 0.5), 0.33, 1.12, 1.17, 0.15, 2.4)
  for (let i = 0; i < 3; i++) s.stamp('sang', 'tan', 'ngoc').at(x + rnd(-0.6, 0.6), y + 0.1, z + rnd(-0.4, 0.4)).vel(0, rnd(0.8, 2), 0).sway(0.4).size(0.03, rnd(0.05, 0.09)).life(rnd(0.9, 1.6), -0.4).after(rnd(0, 0.3)).put()
  if (Math.random() < 0.4) p.glow(x, y + 0.6, z, 5, 1.1, 1.2, GHOST)
}

// ---------------------------------------------------------------- the three generals

export function arrive(p: LoaPress, e: EvOf<'bossDen'>) {
  const { x, z } = e, y = p.top(x, z)
  p.jolt(0.5); p.jar(0.7, x, z, 0.35)
  if (!p.tier(x, z, 14)) return
  p.glow(x, y + 3, z, 16, 1.6, 1.8, RED)
  p.mark('nut', x, y, z, { ink: 'mau', r1: 8, life: 2.4, after: 0.3, p: [11, 0.2] }); p.mark('bang', x, y, z, { ink: 'mau', r0: 1.5, r1: 12, life: 1.6, after: 0.35, turn: -0.3, p: [7, 4, 0.5] })
  p.veil.put('vanh', x, y + 0.4, z, 0, [1.3, 0.3, 0.2], 0.9, 0.9, [12, 1.6, 2.2, 0.08], 0, 0, 0.3); p.veil.put('cot', x, y, z, 0, [1.3, 0.32, 0.18], 0.8, 2, [2.6, 9, 0.5, 1.4], 3)
  p.dust(20, x, y, z, 2, 10, 1.6, 1.6, 'bui', 0.3); p.chips(12, STONE, 'dat', x, y + 0.3, z, 9, 11, 0.32, 1.5, 0.3)
  for (let i = p.n(18); i > 0; i--) { const a = rnd(0, TAU), q = rnd(1, 5); p.sp.stamp('sang', 'tan', 'tan').at(x + Math.cos(a) * q, y, z + Math.sin(a) * q).vel(0, rnd(2, 5), 0).drag(0.7).sway(0.6).size(0.05, rnd(0.08, 0.16)).life(rnd(1, 2.4), -0.5).after(rnd(0.2, 0.9)).put() }
}

/** his move lands */
export function blow(p: LoaPress, e: EvOf<'bossDon'>) {
  const { x, z, r, dx, dz, act } = e, y = p.top(x, z), yaw = Math.atan2(dx, dz)
  if (!p.tier(x, z, r + 6)) return
  switch (act) {
    case 'quay':
      p.veil.put('chem', x, y + 1.5, z, yaw, [1.35, 0.5, 0.35], 1.1, 0.42, [r * 1.02, TAU * 0.98, 0.42, 0.08], 0.3, 0.7); p.veil.put('chem', x, y + 1.1, z, yaw + 0.5, IRON, 0.9, 0.46, [r * 0.84, TAU * 0.98, 0.45, -0.08], 0.2, 0.75, 0.04)
      p.mark('vong', x, y, z, { ink: 'mau', r0: r * 0.4, r1: r * 1.12, life: 0.45, p: [0.16, 26, 0.45] })
      p.dust(16, x, y, z, r * 0.5, 7, 1.1, 1); p.slivers(10, 'bac', x, y + 1.2, z, 11, 0.24, 0.36); p.jar(0.4, x, z)
      break
    case 'bua': slam(p, x, y, z, r, [1.3, 0.42, 0.24], 'mau', 0.75); p.glow(x, y + 1.5, z, 10, 2, 0.4, RED); p.flash(0.12, [1, 0.6, 0.4], 0.2); break
    case 'lao': {
      const len = BOSS_ACT[e.kind]?.lao?.len ?? 14
      p.veil.put('mui', x + dx * 2.2, y + 0.2, z + dz * 2.2, yaw, [1.3, 0.4, 0.25], 1, 0.3, [r * 1.1, 3.6, 3, 1])
      p.dust(10, x, y, z, 0.8, 7, 1.2, 1); RAYS.add(p, x, y, z, dx, dz, len, r * 0.7, [1.2, 0.3, 0.2], 0.7); p.jar(0.45, x, z)
      break
    }
    case 'thet':
      // a roar: the air itself runs out in rings
      for (let i = 0; i < 3; i++) { p.mark('vong', x, y, z, { ink: 'mau', r0: 1, r1: r * (0.7 + i * 0.15), life: 0.8, after: i * 0.16, p: [0.1, 0, 0] }); p.veil.put('vanh', x, y + 1.6, z, 0, [1.25, 0.4, 0.3], 0.55, 0.7, [r * (0.6 + i * 0.15), 0.8, 1.6, 0.08], 0, 0, i * 0.16) }
      p.dust(12, x, y, z, 1.5, 9, 1.1, 1.1); p.glow(x, y + 3, z, 14, 1.6, 0.8, RED); p.jar(0.4, x, z); p.jar(0.25, x, z, 0.25)
      break
    default:
      // he points, and the sky answers
      p.mark('vong', x, y, z, { ink: 'mau', r0: r * 1.4, r1: r, life: 0.4, p: [0.12, 0, 0] })
  }
}
