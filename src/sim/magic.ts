/** The four gifts of the gods. Timing in SPELL_T, shared with the effects. */
import { ENEMY, SPELL, SPELL_T } from '../core/data.ts'
import { LEVEL_H } from './board.ts'
import type { SpellKind } from '../core/types.ts'
import type { Sim } from './sim.ts'

export function castSpell(sim: Sim, k: SpellKind, x: number, z: number): boolean {
  const s = sim.s, r = SPELL[k].r, power = sim.power
  const y = () => Math.max(sim.groundY(sim.tileAt(x, z)), sim.waterY())

  if (k === 'nui') {
    const id = sim.tileAt(x, z), tile = sim.board.tiles[id]
    if (!tile || tile.kind === 'san' || s.tiles[id].temp >= 4) return false
    const q = s.tiles[id]
    q.temp += 2; q.level = tile.base + q.raise + q.temp
    x = tile.cx; z = tile.cz
    sim.emit({ t: 'phep', kind: k, x, y: q.y, z, r, dur: SPELL_T.nui.up })
    sim.emit({ t: 'nangDat', tile: id, x, y: q.level * LEVEL_H, z, magic: true })
    sim.reroute()
    sim.later(SPELL_T.nui.hit, () => {
      for (const f of [...sim.foes]) {
        if (f.tile !== id && Math.hypot(f.x - x, f.z - z) > r) continue
        const big = ENEMY[f.kind].linh >= 40
        f.stun = Math.max(f.stun, big ? 0.4 : 1.2)
        if (!big) { f.vy = 10; f.air = 0.05; f.prey = -1 }
        sim.hurt(f, 60 * power, 'phep')
      }
    })
    return true
  }

  if (k === 'no') {
    const { first, last, bolts, fall } = SPELL_T.no
    sim.emit({ t: 'phep', kind: k, x, y: y(), z, r, dur: last })
    for (let i = 0; i < bolts; i++) {
      sim.later(first - fall + ((last - first) * i) / (bolts - 1), () => {
        // most bolts seek a foe under the pattern, the rest rain at random
        const under = sim.foes.filter(f => Math.hypot(f.x - x, f.z - z) < r)
        let tx: number, tz: number
        if (under.length && sim.rng.chance(0.7)) { const f = sim.rng.pick(under); tx = f.x + sim.rng.range(-0.4, 0.4); tz = f.z + sim.rng.range(-0.4, 0.4) }
        else { const a = sim.rng.range(0, 6.283), d = Math.sqrt(sim.rng.next()) * r; tx = x + Math.cos(a) * d; tz = z + Math.sin(a) * d }
        const ty = Math.max(sim.groundY(sim.tileAt(tx, tz)), sim.waterY())
        sim.emit({ t: 'ban', kind: 'troi', x: tx + (x - tx) * 0.35 + 2, y: ty + 17, z: tz + (z - tz) * 0.35 - 3, tx, ty, tz, dur: fall })
        sim.later(fall, () => {
          sim.emit({ t: 'trung', kind: 'no', x: tx, y: ty, z: tz, dmg: 24 * power, r: 1.3, crit: false })
          sim.blast(tx, tz, 1.3, 24 * power, 'phep')
        })
      })
    }
    return true
  }

  if (k === 'xich') {
    const { bind, burst } = SPELL_T.xich
    sim.emit({ t: 'phep', kind: k, x, y: y(), z, r, dur: burst })
    // everything in reach is dragged to the middle and held
    const pull = (left: number) => {
      for (const f of sim.foes) {
        const d = Math.hypot(f.x - x, f.z - z)
        if (d > r + 0.5) continue
        const big = ENEMY[f.kind].linh >= 40
        f.bound = Math.max(f.bound, big ? Math.min(left, 0.35) * (left > 1.2 ? 1 : 0) : left)
        if (!big && d > 1.8) sim.shove(f, (x - f.x) / d, (z - f.z) / d, 0.26)
      }
      if (left > 0.12) sim.later(0.05, () => pull(left - 0.05))
    }
    sim.later(bind, () => pull(burst - bind))
    sim.later(burst, () => {
      for (const f of sim.foes) if (ENEMY[f.kind].linh < 40 && Math.hypot(f.x - x, f.z - z) < r) { f.vy = 7; f.air = 0.05 }
      sim.emit({ t: 'trung', kind: 'sao', x, y: y(), z, dmg: 170 * power, r, crit: true })
      sim.blast(x, z, r, 170 * power, 'phep')
    })
    return true
  }

  // rong: the sea falls two levels, everything that swims is left on the mud
  s.dragon = SPELL_T.rong.end
  sim.emit({ t: 'phep', kind: k, x, y: y(), z, r, dur: SPELL_T.rong.end })
  sim.later(2.4, () => {
    for (const f of [...sim.foes]) {
      if (f.gait !== 'boi') continue
      f.stranded = Math.max(f.stranded, 4)
      sim.hurt(f, 70 * power, 'phep')
    }
  })
  return true
}
