/** Recipes for the fighting: muzzles, impacts, stakes, deaths. */
import type { EnemyKind, SimEventOf } from '../core/types.ts'
import { TAU } from '../core/math.ts'
import { WARM, RED, COLD, pick, rnd, type Press } from './press.ts'
import type { Shape } from './plates.ts'
import type { InkName } from './inks.ts'

export function fire(p: Press, e: SimEventOf<'ban'>) {
  const { x, y, z, tx, ty, tz, dur } = e, s = p.sp
  p.sh.put(e.kind, x, y, z, tx, ty, tz, dur)
  if ((e.kind === 'no' || e.kind === 'lienChau') && Math.hypot(x - s.hero.x, z - s.hero.z) < 1.8) { // his own bow kicks
    const d = Math.hypot(tx - x, tz - z) || 1
    s.stamp('sang', 'sao', 'son').at(x + ((tx - x) / d) * 0.5, y, z + ((tz - z) / d) * 0.5).size(0.22, 0.8).roll(rnd(0, 1)).life(0.09, 0.45).put(); p.glow(x, y, z, 4, 0.9, 0.1); p.jolt(0.045)
  }
  const d = Math.hypot(tx - x, ty - y, tz - z) || 1, dx = (tx - x) / d, dy = (ty - y) / d, dz = (tz - z) / d
  switch (e.kind) {
    case 'no': case 'lienChau':
      // the string snaps: a small ring and two shavings of light
      s.stamp('sang', 'sao', 'vang').at(x + dx * 0.3, y, z + dz * 0.3).size(0.1, 0.34).roll(rnd(0, 1)).life(0.09, 0.4).put()
      for (const k of [-1, 1]) s.stamp('sang', 'manh', 'vang').at(x, y, z).vel(dx * 3 - dz * k * 5, 1.5, dz * 3 + dx * k * 5).size(0.16).streak(0.03).wide(0.7).drag(6).life(0.16, -0.4).put()
      break
    case 'sung': case 'phao': {
      const big = e.kind === 'phao' ? 1.5 : 1, mx = x + dx * 0.4, my = y + dy * 0.4, mz = z + dz * 0.4
      s.stamp('sang', 'sao', 'son').at(mx, my, mz).size(0.4 * big, 1.15 * big).roll(rnd(0, 1)).life(0.1, 0.5).put()
      for (let i = 0; i < 3; i++) p.tongue(mx, my, mz, dx * (7 + i * 4) * big + rnd(-2, 2), dy * 7 + rnd(0, 2), dz * (7 + i * 4) * big + rnd(-2, 2), 0.4 * big, 0.95 * big, 0.2)
      p.smoke(4 * big, 'khoiDen', mx + dx * 0.6, my, mz + dz * 0.6, 1.4 * big, 1.6, 0.6 * big, 0.95)
      s.stamp('khoi', 'khoiC', 'khoiDen').at(mx, my, mz).vel(dx * 6, dy * 6 + 0.6, dz * 6).size(0.3 * big, 0.85 * big).drag(4).life(1, 0.3).put()
      p.slivers(6 * big, 'tan', mx, my, mz, 8, 0.12, 0.35)
      p.glow(mx, my, mz, 7 * big, 1.7, 0.16, WARM)
      p.jolt(0.1 * big)
      break
    }
    case 'troi':
      // a bolt of Kim Quy: what it does on landing is printed ahead of time
      s.stamp('sang', 'cham', 'vang').at(tx, ty + 0.1, tz).flat().size(0.2, 1.15).life(0.32, 0.35).after(dur).put()
      p.dot(tx, ty, tz, 1.5, 'vang', 0.5, dur)
      s.stamp('sang', 'tia', 'vang').at(tx, ty + 0.35, tz).size(1.5, 0.5).life(0.16, 0.5).after(dur).put()
      s.stamp('vat', 'ten', 'vang').at(tx, ty - 0.35, tz).along(dx + rnd(-0.1, 0.1), dy, dz + rnd(-0.1, 0.1), rnd(0.2, 0.34)).foot(-1).size(0.95).life(1.25, 0.6).after(dur).put()
      p.slivers(4, 'vang', tx, ty + 0.2, tz, 7, 0.14, 0.3, 0.7, dur)
      if (p.wet(tx, tz)) p.splash(tx, ty, tz, 0.8, dur)
      else p.chips(2, ['daA', 'daB'], 'dat', tx, ty + 0.1, tz, 3, 6, 0.12, 0.7, dur)
      if (Math.random() < 0.5) p.glow(tx, ty + 1, tz, 5, 1.2, 0.3, WARM, dur)
      break
    case 'hoLua': {
      for (let i = 0; i < 5; i++) s.stamp('sang', 'cao', 'hoLua').at(x, y, z).swirl((i / 5) * TAU, 0.2, 3.4, 7, 1.5).size(0.2, 0.42).life(0.4, 0.4).put()
      // it sticks to whatever it strikes and keeps burning cold
      const a0 = rnd(0, TAU)
      p.shock(tx, p.top(tx, tz), tz, 2.6, 'hoLua', 0.5, dur)
      for (let i = p.n(9); i > 0; i--) {
        const a = a0 + i * 2.4, r = rnd(0.2, 1.5)
        s.stamp('sang', 'cao', 'hoLua').at(tx + Math.cos(a) * r, ty - 0.9 + rnd(0, 1.6), tz + Math.sin(a) * r).vel(0, rnd(0.3, 1), 0).foot(0.7).roll(rnd(-0.3, 0.3)).wide(i % 2 ? 1 : -1).size(0.3, rnd(0.5, 0.95)).life(rnd(0.8, 2.4), 0.6).after(dur + rnd(0, 0.15)).put()
      }
      s.stamp('sang', 'sao', 'hoLua').at(tx, ty, tz).size(0.5, 1.7).life(0.2, 0.4).after(dur).put()
      p.slivers(9, 'hoLua', tx, ty, tz, 8, 0.18, 0.5, 0.4, dur)
      p.glow(tx, ty + 0.5, tz, 7, 1.6, 0.9, COLD, dur)
      p.jolt(0.16, dur)
      break
    }
    case 'cauNuoc':
      p.splash(x, y - 0.6, z, 1.3)
      break
  }
}

/** One puff of the flame lance. Puffs overlap, so ten a second read as one roaring fire. */
export function lance(p: Press, e: SimEventOf<'phunLua'>) {
  const { x, y, z, dx, dz, r } = e, s = p.sp
  for (let i = 0; i < 4; i++) {
    const late = i * 0.025, life = rnd(0.36, 0.5), side = rnd(-0.16, 0.16), v = (r * 3.1) / (1 - Math.exp(-3.1 * life)) * rnd(0.72, 1)
    const vx = (dx - dz * side) * v, vz = (dz + dx * side) * v, vy = rnd(-0.6, 1.4)
    const sh = pick(['luaA', 'luaB', 'luaA'] as const), w = i % 2 ? 1 : -1, size = rnd(1.05, 1.5)
    for (const [layer, ink, k, l] of [['ngoai', 'luaNgoai', 1, 1], ['giua', 'luaGiua', 0.7, 0.86], ['trong', 'luaTrong', 0.4, 0.62]] as const) {
      s.stamp(layer, sh, ink).at(x, y, z).vel(vx, vy, vz).size(0.16 * k, size * k).drag(3.1).grav(-3).streak(0.012).wide(w * 0.85).life(life * l, 0.45).after(late).put()
    }
  }
  if (Math.random() < 0.55) s.stamp('khoi', 'khoiA', 'khoiDen').at(x + dx * r * 0.75, y + 0.5, z + dz * r * 0.75).vel(dx * 4, 2.4, dz * 4).size(0.3, 0.9).drag(2.4).roll(rnd(-1, 1), 0.4).life(0.9, 0.25).put()
  p.slivers(3, 'tan', x + dx * r * 0.45, y + 0.2, z + dz * r * 0.45, 5, 0.1, 0.55, 0.6)
  s.stamp('sang', 'sao', 'son').at(x, y, z).size(0.35, 0.5).roll(rnd(0, 3)).life(0.08, 0.6).put()
  p.glow(x + dx * r * 0.5, y + 0.6, z + dz * r * 0.5, 8, 1.35, 0.3, WARM)
}

export function hit(p: Press, e: SimEventOf<'trung'>) {
  const { x, y, z, r, crit } = e, s = p.sp
  p.hurt(x, y, z, r, e.dmg, crit, e.mine, e.foe)
  if (e.mine && r <= 0 && e.kind !== 'dash') mine(p, e)
  switch (e.kind) {
    case 'no': {
      if (r > 0) break // a bolt from the sky: its landing was printed when it fell
      const k = crit ? 1.6 : 1
      s.stamp('sang', 'sao', crit ? 'son' : 'vang').at(x, y, z).size(0.16, 0.66 * k).roll(rnd(0, 1.5)).life(0.15, 0.45).put()
      p.slivers(crit ? 8 : 3, 'vang', x, y, z, 8 * k, 0.17, 0.26)
      p.chips(1.6, ['voA', 'voB'], 'long', x, y, z, 3.4, 5, 0.13, 0.55)
      if (crit) { s.stamp('sang', 'cham', 'vang').at(x, y, z).size(0.3, 1.1).life(0.24, 0.3).put(); p.glow(x, y, z, 4, 1, 0.2) }
      break
    }
    case 'sung':
      p.shock(x, p.top(x, z), z, r, 'son', 0.4)
      s.stamp('sang', 'mat', 'son').at(x, y, z).size(0.5, 2).roll(rnd(0, 1)).life(0.17, 0.45).put()
      p.fire(6, x, y, z, 6, 4, 0.95, 0.36)
      p.smoke(4, 'khoiDen', x, y + 0.2, z, 3, 2.4, 0.8, 0.9)
      p.slivers(12, 'vang', x, y, z, 12, 0.24, 0.36)
      p.glow(x, y + 0.6, z, 8, 2, 0.28); p.jolt(0.22)
      break
    case 'phao': boom(p, x, y, z, r); break
    case 'lua':
      if (r > 0) break // fox fire: printed when it was thrown
      p.tongue(x, y, z, rnd(-1, 1), rnd(1, 2.5), rnd(-1, 1), 0.2, 0.55, 0.3)
      break
    case 'coc':
      s.stamp('sang', 'coc', 'son').at(x, y - 0.5, z).size(0.4, 0.9).foot(0.8).life(0.35, 0.4).put()
      p.slivers(4, 'son', x, y, z, 6, 0.16, 0.25, 0.9)
      break
    case 'sao': break // the burst itself is part of the spell
    case 'dash':
      s.stamp('sang', 'chem', 'son').at(x, y + 0.2, z).size(0.6, 1.25).roll(rnd(0, TAU)).life(0.2, 0.35).put()
      p.tongue(x, y, z, rnd(-3, 3), 4, rnd(-3, 3), 0.3, 0.9, 0.34)
      p.slivers(5, 'son', x, y, z, 9, 0.2, 0.28)
      break
    case 'nui': p.chips(5, ['daA', 'daB'], 'da', x, y, z, 5, 8, 0.24, 0.9); break
    case 'chieng': s.stamp('sang', 'cham', 'vang').at(x, y, z).size(0.2, 0.8).life(0.3, 0.3).put(); break
  }
}

/** The chieftain's own bolt or flame goes home: a ring, a spray that flies on the way the bolt was going, a jolt in the hand. */
function mine(p: Press, e: SimEventOf<'trung'>) {
  const { x, y, z, crit } = e, s = p.sp, dx = e.dx ?? 0, dz = e.dz ?? 0, k = crit ? 1.7 : 1, burn = e.kind === 'lua'
  if (burn && Math.random() < 0.55) return
  s.stamp('sang', 'sao', crit ? 'son' : 'vang').at(x, y, z).size(0.3, 1.15 * k).roll(rnd(0, 1.5)).life(0.13, 0.4).put()
  s.stamp('sang', 'cham', 'vang').at(x, y, z).size(0.25, 0.95 * k).life(0.17, 0.35).put()
  for (let i = crit ? 7 : 4; i > 0; i--) s.stamp('sang', 'manh', i % 2 ? 'vang' : 'son').at(x, y, z).vel(dx * rnd(6, 13) + rnd(-3, 3), rnd(0.5, 5), dz * rnd(6, 13) + rnd(-3, 3)).size(0.2 * k).streak(0.035).wide(0.7).drag(4).grav(6).life(rnd(0.18, 0.32), -0.4).put()
  p.glow(x, y + 0.3, z, 4.5 * k, 1.3 * k, 0.16)
  if (!burn) p.jolt(crit ? 0.2 : 0.085)
  if (crit) { p.shock(x, p.top(x, z), z, 1.9, 'son', 0.3); p.chips(5, ['voA', 'voB'], 'long', x, y, z, 6, 7, 0.17, 0.7) }
}

/** Gunpowder on land, a waterspout at sea. */
export function boom(p: Press, x: number, y: number, z: number, r: number) {
  const s = p.sp, k = r / 3.4, wet = p.wet(x, z)
  s.stamp('sang', 'mat', 'son').at(x, y + 0.7, z).size(0.7 * k, 3 * k).roll(rnd(0, 1)).life(0.18, 0.45).put()
  p.shock(x, y, z, r * 1.12, 'son', 0.48)
  p.fire(10, x, y + 0.5, z, 8.5 * k, 6 * k, 1.35 * k, 0.46)
  p.smoke(9, 'khoiDen', x, y + 0.7, z, 5.5 * k, 3.6, 1.15 * k, 1.25, 0.05)
  p.slivers(14, 'tan', x, y + 0.5, z, 15, 0.2, 0.5)
  p.glow(x, y + 1.4, z, 11 * k, 2.4, 0.36); p.jolt(0.26 + 0.07 * k)
  if (wet) { p.splash(x, y, z, 2.6 * k); return }
  p.chips(9, ['daA', 'daB', 'tan'], 'dat', x, y + 0.3, z, 8 * k, 11, 0.26, 1.15)
  p.gr.put('chay', x, y, z, { r0: 0.4, r1: r * 0.72, life: 4.5 })
}

// ---- stakes and stranding

export function impale(p: Press, e: SimEventOf<'xien'>) {
  const { x, y, z } = e, s = p.sp
  p.hurt(x, y + 1, z, 0, e.dmg, true)
  s.stamp('sang', 'coc', 'son').at(x, y - 0.1, z).size(0.5, 1.7).foot(0.82).life(0.5, 0.5).put()
  s.stamp('sang', 'coc', 'vang').at(x + 0.3, y - 0.1, z + 0.3).size(0.3, 1.05).foot(0.82).wide(-1.1).life(0.42, 0.45).after(0.04).put()
  for (const q of [0.35, 1.9]) s.stamp('sang', 'chem', 'mau').at(x, y + 1, z).size(0.7, 1.7).roll(q + rnd(-0.25, 0.25)).life(0.24, 0.3).after(0.05).put()
  p.slivers(11, 'son', x, y + 0.9, z, 12, 0.25, 0.36, 0.9)
  p.gr.put('nut', x, y, z, { ink: 'son', r1: 1.9, life: 0.7, p: [7, 0.13] })
  p.dot(x, y, z, 2.1, 'mau', 0.45)
  p.chips(4, ['dam'], 'go', x, y + 0.4, z, 5, 9, 0.24, 0.9)
  p.glow(x, y + 1, z, 5, 1.7, 0.3, RED); p.jolt(0.14)
}

export function strand(p: Press, e: SimEventOf<'macCan'>) {
  const { x, y, z } = e
  p.sp.stamp('vat', 'toe', 'nuoc').at(x, y, z).size(0.5, 1.05).foot(0.8).wide(1.5).life(0.4, 0.35).put()
  for (let i = p.n(6); i > 0; i--) { const a = rnd(0, TAU), v = rnd(2, 4); p.sp.stamp('vat', 'giot', 'nuoc').at(x, y + 0.5, z).vel(Math.cos(a) * v, rnd(3, 5), Math.sin(a) * v).grav(18).size(0.14).streak().life(0.5, 0.9).put() }
  p.dust(4, x, y, z, 0.6, 2, 0.45, 0.7)
  p.sp.stamp('vat', 'bot', 'bot').at(x, y + 0.04, z).flat().size(0.4, 1.15).life(1.5, 0.35).put()
}

export function burst(p: Press, e: SimEventOf<'noBung'>) {
  const { x, y, z, r } = e, s = p.sp
  s.stamp('sang', 'sao', 'ngoc').at(x, y + 0.6, z).size(0.5, 2.1).life(0.2, 0.4).put()
  p.shock(x, y, z, r * 1.1, 'ngoc', 0.45)
  p.chips(12, ['voA', 'voB', 'canh'], 'ech', x, y + 0.6, z, 8, 9, 0.26, 1)
  for (let i = p.n(9); i > 0; i--) { const a = rnd(0, TAU), v = rnd(3, 7); s.stamp('vat', 'bong', 'ech').at(x, y + 0.7, z).vel(Math.cos(a) * v, rnd(2, 6), Math.sin(a) * v).grav(8).drag(2).size(0.1, rnd(0.2, 0.5)).life(rnd(0.4, 0.8), 0.85).put() }
  p.smoke(5, 'bui', x, y + 0.4, z, 4, 1.6, 0.8, 0.8)
  p.splash(x, y, z, 1.4)
  p.glow(x, y + 1, z, 7, 1.4, 0.3, COLD); p.jolt(0.26)
}

// ---- deaths

interface Remains { ink: InkName; shapes: readonly Shape[]; n: number; size: number; pop: InkName }
const SHELL = ['voA', 'voB'] as const, SCALE = ['vay', 'voB'] as const
const REMAINS: Record<EnemyKind, Remains> = {
  tom:         { ink: 'tom', shapes: SHELL, n: 8, size: 0.24, pop: 'bac' },
  cua:         { ink: 'cua', shapes: SHELL, n: 12, size: 0.34, pop: 'bac' },
  echNo:       { ink: 'ech', shapes: SHELL, n: 8, size: 0.24, pop: 'ngoc' },
  maDa:        { ink: 'ma', shapes: ['canh', 'voB'], n: 4, size: 0.2, pop: 'bac' },
  thuongLuong: { ink: 'vay', shapes: SCALE, n: 24, size: 0.42, pop: 'ngoc' },
  aoAnh:       { ink: 'long', shapes: ['manh', 'canh'], n: 7, size: 0.26, pop: 'hoLua' },
  hoTinh:      { ink: 'long', shapes: ['long', 'voA'], n: 26, size: 0.5, pop: 'hoLua' },
  mocTinh:     { ink: 'moc', shapes: ['dam', 'van', 'la'], n: 30, size: 0.6, pop: 'ngoc' },
  nguTinh:     { ink: 'ca', shapes: SCALE, n: 34, size: 0.62, pop: 'nuoc' },
}

export function die(p: Press, e: SimEventOf<'chet'>) {
  if (e.boss) return fall(p, e)
  if (e.mine) {
    // his kill: a cut of light and a harder burst
    const a = rnd(0, 3)
    for (const q of [a, a + 1.5]) p.sp.stamp('sang', 'chem', 'vang').at(e.x, e.y + 0.7, e.z).size(0.6, 1.9).roll(q).life(0.2, 0.32).put()
    p.shock(e.x, p.top(e.x, e.z), e.z, 2.2, 'vang', 0.34); p.slivers(8, 'vang', e.x, e.y + 0.7, e.z, 11, 0.2, 0.34); p.glow(e.x, e.y + 1, e.z, 6, 1.6, 0.22); p.jolt(0.16)
  }
  const { x, y, z, kind } = e, q = REMAINS[kind], s = p.sp, big = kind === 'thuongLuong' ? 2.2 : kind === 'cua' ? 1.3 : 1
  s.stamp('sang', 'sao', q.pop).at(x, y + 0.6, z).size(0.3, 1.25 * big).roll(rnd(0, 1)).life(0.16, 0.4).put()
  p.chips(q.n, q.shapes, q.ink, x, y + 0.6, z, 6 * big, 8, q.size, 1.05)
  if (p.wet(x, z)) p.splash(x, p.top(x, z), z, 1.05 * big)
  else p.dust(4, x, p.top(x, z), z, 0.4, 2.6, 0.5 * big, 0.65)
  if (kind === 'maDa' || kind === 'aoAnh') {
    // the ghost thins into the air
    s.stamp('sang', kind === 'maDa' ? 'hon' : 'cao', kind === 'maDa' ? 'ma' : 'hoLua').at(x, y + 1, z).vel(0, 2.6, 0).drag(1).sway(0.4).size(0.6, 1.15).life(1, 0.25).put()
    for (let i = p.n(5); i > 0; i--) s.stamp('sang', 'bong', 'bac').at(x + rnd(-0.5, 0.5), y + rnd(0, 1), z + rnd(-0.5, 0.5)).vel(0, rnd(1.4, 3), 0).sway(0.35).size(0.06, rnd(0.1, 0.22)).life(rnd(0.6, 1.1), 0.9).put()
  }
  if (kind === 'thuongLuong') { p.shock(x, p.top(x, z), z, 4.5, 'ngoc', 0.55); p.glow(x, y + 1, z, 9, 1.6, 0.4, COLD); p.jolt(0.32); p.splash(x + 1, p.top(x, z), z, 1.6, 0.1) }
  // what was alive in it turns to spirit and goes to the chieftain
  for (let i = kind === 'thuongLuong' ? 5 : 1; i > 0; i--) s.stamp('sang', 'cham', 'dom').at(x, y + 0.8, z).vel(rnd(-4, 4), rnd(4, 7), rnd(-4, 4)).drag(2).toHero().size(0.12, 0.2).life(rnd(0.7, 0.95), -0.95).after(0.1).put()
}

/** A great one goes down: a held breath, a chain of bursts, then it all comes apart. */
function fall(p: Press, e: SimEventOf<'chet'>) {
  const { x, y, z, kind } = e, q = REMAINS[kind], s = p.sp, top = p.top(x, z), T = 1.5
  p.flash(0.35, [1, 0.95, 0.82], 0.25)
  p.jolt(0.5); p.glow(x, y + 3, z, 14, 2, 1.6, WARM)
  p.gr.put('nut', x, top, z, { ink: 'vang', r1: 8, life: 2.4, p: [11, 0.26] })
  // light leaks out of it in shafts
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rnd(-0.2, 0.2), e1 = rnd(0.35, 1.2), at = 0.1 + i * 0.13
    s.stamp('sang', 'manh', 'vang').at(x, y + 2, z).along(Math.cos(a) * Math.cos(e1), Math.sin(e1), Math.sin(a) * Math.cos(e1)).foot(1).size(1.2, rnd(3.4, 5.2)).wide(0.42).life(T - at + 0.12, 0.8).after(at).put()
    const bx = x + Math.cos(a * 3) * rnd(1, 2.6), by = y + rnd(0.6, 4), bz = z + Math.sin(a * 3) * rnd(0.6, 2)
    s.stamp('sang', 'sao', q.pop).at(bx, by, bz).size(0.4, 1.7).roll(a).life(0.2, 0.4).after(at).put()
    p.chips(3, q.shapes, q.ink, bx, by, bz, 6, 6, q.size * 0.7, 1.2, at)
  }
  // and breaks
  p.flash(0.75, [1, 0.96, 0.84], 0.55, T); p.jolt(1.1, T)
  p.glow(x, y + 3, z, 20, 3.2, 1.1, WARM, T)
  s.stamp('sang', 'mat', 'vang').at(x, y + 2.4, z).size(1.4, 8).roll(0.1, 0.4).life(0.5, 0.5).after(T).put()
  p.shock(x, top, z, 13, 'son', 0.9, T)
  for (const [row, reps, r1, late] of [[5, 5, 9, 0.06], [4, 3, 13, 0.16], [0, 3, 17, 0.28]] as const) p.gr.put('bang', x, top, z, { ink: 'vang', r0: 1, r1, life: 1.5, after: T + late, turn: 0.35, p: [row, reps, 0.5] })
  p.chips(q.n, q.shapes, q.ink, x, y + 2.4, z, 14, 15, q.size, 2, T)
  p.chips(q.n * 0.6, q.shapes, q.ink, x, y + 3.4, z, 8, 19, q.size * 0.8, 2.4, T)
  p.slivers(30, 'vang', x, y + 2.4, z, 22, 0.42, 0.8, 0.4, T)
  p.smoke(12, 'khoi', x, y + 1.4, z, 9, 4, 1.9, 1.8, T)
  for (let i = p.n(40); i > 0; i--) {
    const a = rnd(0, TAU), r = rnd(0, 4)
    s.stamp('sang', 'tan', 'tan').at(x + Math.cos(a) * r, y + rnd(0, 3), z + Math.sin(a) * r).vel(rnd(-1.5, 1.5), rnd(1.5, 5), rnd(-1.5, 1.5)).drag(0.7).sway(0.7).roll(a, rnd(-4, 4)).size(0.06, rnd(0.08, 0.2)).life(rnd(1.4, 3.4), -0.5).after(T + rnd(0, 0.5)).put()
  }
  if (kind === 'hoTinh') for (let i = 0; i < 9; i++) {
    // nine tails, nine lost flames
    s.stamp('sang', 'cao', 'hoLua').at(x, y + 1.5, z).swirl((i / 9) * TAU, 1, 3.2, 2.2, 2.6).size(0.5, 1.4).life(2.2, 0.55).after(T).put()
  }
  if (kind === 'nguTinh') { p.splash(x, top, z, 5, T); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; p.splash(x + Math.cos(a) * 4.5, p.top(x + Math.cos(a) * 4.5, z + Math.sin(a) * 4.5), z + Math.sin(a) * 4.5, rnd(1.6, 2.6), T + 0.15 + i * 0.05) } }
  if (kind === 'mocTinh') for (let i = p.n(34); i > 0; i--) s.stamp('vat', 'la', 'la').at(x + rnd(-4, 4), y + rnd(3, 9), z + rnd(-3, 3)).vel(rnd(-3, 3), rnd(0, 3), rnd(-3, 3)).drag(1.5).grav(2.4).sway(0.9).tumble(rnd(-6, 6)).size(rnd(0.22, 0.4)).life(rnd(1.8, 3.4), 0.8).after(T + rnd(0, 0.4)).put()
}

// ---- the great ones strike

export function blow(p: Press, e: SimEventOf<'bossDon'>) {
  const { x, y, z, r } = e, s = p.sp
  switch (e.act) {
    case 'can':
      for (const [a, d] of [[0.5, 0], [3.6, 0.03]]) s.stamp('sang', 'chem', 'mau').at(x, y + 1, z).size(1, 2.3).roll(a).life(0.26, 0.35).after(d).put()
      p.slivers(9, 'mau', x, y + 1, z, 9, 0.22, 0.3); p.dust(6, x, y, z, 0.6, 4, 0.6)
      p.jolt(0.3)
      break
    case 'phanThan':
      p.shock(x, y, z, 5.5, 'hoLua', 0.6)
      for (let i = 0; i < 9; i++) s.stamp('sang', 'cao', 'hoLua').at(x, y + 0.6, z).swirl((i / 9) * TAU, 0.6, 5.5, 2.4, 0.8).size(0.4, 1.05).life(0.75, 0.45).put()
      p.smoke(9, 'khoi', x, y + 0.8, z, 6, 1.6, 1.2, 1)
      p.glow(x, y + 2, z, 11, 1.8, 0.6, COLD); p.jolt(0.25)
      break
    case 'dap':
      p.gr.put('nut', x, y, z, { ink: 'ngoc', r1: r * 1.5, life: 1.6, p: [10, 0.24] })
      p.shock(x, y, z, r * 1.6, 'ngoc', 0.55); p.shock(x, y, z, r, 'bac', 0.4, 0.06)
      p.chips(16, ['daA', 'daB'], 'dat', x, y + 0.3, z, 9, 13, 0.4, 1.3); p.chips(7, ['dam', 'la'], 'moc', x, y + 1, z, 7, 9, 0.4, 1.3)
      p.dust(14, x, y, z, 1.4, 11, 1.4, 1.15)
      s.stamp('sang', 'sao', 'bac').at(x, y + 0.8, z).size(0.8, 3.2).life(0.18, 0.4).put()
      p.jolt(0.85)
      break
    case 're':
      // roots break the ground and claw at the foundations
      p.gr.put('nut', x, y, z, { ink: 'ngoc', r1: r * 1.7, life: 2.4, p: [8, 0.17] })
      for (let i = p.n(9); i > 0; i--) { const a = (i / 9) * TAU + rnd(-0.2, 0.2), q = r * rnd(0.55, 1.05); s.stamp('vat', 're', 'moc').at(x + Math.cos(a) * q, y - 0.15, z + Math.sin(a) * q).foot(0.85).wide(Math.cos(a) < 0 ? 1 : -1).roll(rnd(-0.35, 0.35)).size(0.5, rnd(1.3, 2.3)).life(rnd(1.8, 2.8), 0.72).after(rnd(0, 0.12)).put() }
      p.chips(8, ['daA', 'daB'], 'dat', x, y + 0.2, z, 5, 9, 0.28, 1); p.dust(8, x, y, z, 1, 4.5, 0.85)
      p.jolt(0.32)
      break
    case 'phun':
      p.splash(x, y, z, r * 0.95); p.shock(x, y, z, r * 1.25, 'nuoc', 0.6)
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; p.splash(x + Math.cos(a) * r * 0.6, y, z + Math.sin(a) * r * 0.6, rnd(1.1, 1.7), 0.05 + i * 0.02) }
      for (let i = p.n(5); i > 0; i--) s.stamp('vat', 'bot', 'bot').at(x + rnd(-r, r) * 0.7, y + 0.05, z + rnd(-r, r) * 0.7).flat().size(0.5, rnd(1, 1.9)).life(rnd(1.4, 2.4), 0.4).after(0.12).put()
      p.jolt(0.5); p.glow(x, y + 2, z, 9, 1, 0.4, COLD)
      break
    case 'huc':
      p.shock(x, y, z, r * 1.7, 'bac', 0.6); p.splash(x, y, z, r * 0.8)
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; p.splash(x + Math.cos(a) * r * 0.75, p.top(x + Math.cos(a) * r * 0.75, z + Math.sin(a) * r * 0.75), z + Math.sin(a) * r * 0.75, rnd(1.4, 2.6), i * 0.025) }
      p.gr.put('nut', x, y, z, { ink: 'bac', r1: r * 1.6, life: 1.6, p: [9, 0.22] })
      p.chips(20, ['daA', 'daB', 'van'], 'dat', x, y + 0.6, z, 12, 13, 0.42, 1.4)
      p.dust(12, x, y, z, 2, 9, 1.4, 1.1)
      p.jolt(1.15); p.flash(0.25, [0.85, 0.95, 0.9], 0.25)
      break
  }
}

/** They make an entrance. */
export function arrive(p: Press, e: SimEventOf<'bossDen'>) {
  const { x, z } = e, y = p.top(x, z), s = p.sp
  p.jolt(0.7); p.glow(x, y + 3, z, 16, 1.6, 2, COLD)
  p.shock(x, y, z, 12, 'ngoc', 1.1)
  if (e.kind === 'hoTinh') {
    for (let i = 0; i < 9; i++) s.stamp('sang', 'cao', 'hoLua').at(x, y + 0.4, z).swirl((i / 9) * TAU, 6.5, -2.4, 2.6, 0.9).size(0.3, 1.5).life(2.3, 0.75).after(i * 0.06).put()
    p.smoke(12, 'khoi', x, y + 0.4, z, 5, 1, 1.6, 2)
  } else if (e.kind === 'mocTinh') {
    p.gr.put('nut', x, y, z, { ink: 'ngoc', r1: 11, life: 2.6, p: [12, 0.3] })
    for (let i = p.n(36); i > 0; i--) s.stamp('vat', 'la', 'la').at(x + rnd(-5, 5), y + rnd(4, 11), z + rnd(-4, 4)).vel(rnd(-2, 2), rnd(-1, 2), rnd(-2, 2)).drag(1.2).grav(2).sway(1).tumble(rnd(-5, 5)).size(rnd(0.25, 0.45)).life(rnd(2, 3.6), 0.85).after(rnd(0, 0.8)).put()
    p.dust(14, x, y, z, 2, 8, 1.6, 1.5)
  } else {
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r = i % 2 ? 3 : 6; p.splash(x + Math.cos(a) * r, U_TOP(p, x + Math.cos(a) * r, z + Math.sin(a) * r), z + Math.sin(a) * r, rnd(1.8, 3.4), i * 0.05) }
    p.splash(x, y, z, 6, 0.1)
  }
}
const U_TOP = (p: Press, x: number, z: number) => p.top(x, z)
