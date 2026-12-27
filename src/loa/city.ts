/** Loa Thành as it may stand on the morning of a day: for the title, the rehearsal and the tools. */
import { STEP, WORK } from './core/data.ts'
import { CELL, HEROES, RES, type HeroId, type Level, type WorkKind } from './core/types.ts'
import { Sim } from './sim/sim.ts'

type Turn = 0 | 1 | 2 | 3

// ------------------------------------------------------------------ a citadel put up by script

/** cells of a round wall, each beside the next, never only corner to corner */
function round(r: number): [number, number][] {
  const out: [number, number][] = [], n = Math.ceil(r * 10)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.floor(Math.sin(a) * r + 0.5), z = Math.floor(Math.cos(a) * r + 0.5), p = out[out.length - 1]
    if (p && p[0] === x && p[1] === z) continue
    if (p && p[0] !== x && p[1] !== z) out.push(Math.abs(p[0]) > Math.abs(p[1]) ? [p[0], z] : [x, p[1]])
    out.push([x, z])
  }
  return out
}

/**
 * Loa Thành as it may stand on the morning of a day, put up through the same commands a player has, only with goods given.
 * The title looks at it, and the tools start from it. `day` tells how far it has come.
 */
export function sampleCity(day = 9, seed = 7): Sim {
  const sim = new Sim(seed), { s, w } = sim, h = (day >= 9 ? 5 : day >= 7 ? 4 : day >= 4 ? 3 : 2) as Level
  const outer = day >= 6, top = (day >= 8 ? 3 : day >= 5 ? 2 : 1) as Level, R = 9.5, R2 = 13.5
  // people have lived here for a while: the wood within the walls is long gone
  const bare = (outer ? R2 : R) * CELL + 5
  s.wilds = s.wilds.filter(n => Math.hypot(n.x, n.z) > bare)
  const full = () => { for (const r of RES) s.stock[r] = 99999 }
  const lift = (level: Level) => { const b = s.works[s.works.length - 1]; while (b.level < level) { full(); if (!sim.raise(b.id)) break } }
  full(); sim.build('loi', 0, 0, 0); lift(h)
  s.open = (Object.keys(WORK) as WorkKind[])
  /** as near to that place as it will go */
  const put = (kind: WorkKind, x: number, z: number, level: Level = 1, turn: Turn = 0, far = 9) => {
    for (let r = 0; r <= far; r += 1.5) for (let i = 0; i < (r ? 10 : 1); i++) {
      const a = i * 0.628 + r, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r
      if (!w.grid.fits(kind, px, pz, turn)) continue
      full()
      if (!sim.build(kind, px, pz, turn)) continue
      lift(level)
      return true
    }
    return false
  }
  // gates first, then the wall between them: toward the camera, toward sunrise and sunset
  const ring = (r: number, level: Level, gates: [number, number, Turn][]) => {
    for (const [x, z, t] of gates) put('cong', x, z, level, t, 1.5)
    for (const [cx, cz] of round(r)) { const x = cx * CELL + 1, z = cz * CELL + 1; if (w.grid.fits('luy', x, z, 0)) { full(); if (sim.build('luy', x, z, 0)) lift(level) } }
  }
  const e = Math.floor(R + 0.5) * CELL + 1, o = Math.floor(R2 + 0.5) * CELL + 1
  ring(R, top, [[1, e, 0], [e, 1, 1], [-e + 2, 1, 1]])
  if (outer) ring(R2, Math.max(1, top - 1) as Level, [[1, o, 0], [1, -o + 2, 0]])

  // towers behind the wall, what shoots far further in
  const g = (k: number) => Math.min(3, Math.max(1, k)) as Level, spots: [number, number][] = [[0.42, 14.4], [-0.42, 14.4], [1.15, 14.4], [-1.15, 14.4], [2.0, 14.4], [-2.0, 14.4], [2.75, 14.4], [-2.75, 14.4]]
  spots.slice(0, day >= 7 ? 8 : day >= 4 ? 5 : 3).forEach(([a, r], i) => put('choiNo', Math.sin(a) * r, Math.cos(a) * r, g(day >= 7 && i < 4 ? 3 : day >= 5 ? 2 : 1), 0, 4))
  if (day >= 9) { put('noThan', 0, 11.5, 1, 0, 5); put('thanCo', 9, 21.5, 2, 0, 5); put('thanCo', -9, 21.5, 2, 0, 5) }
  if (day >= 6) { put('mayDa', 8, -13, 2); put('chieng', -9, 9, 1, 0, 5) }
  // the village
  put('lan', -11, -4, g(day - 5)); put('thieu', 9, outer ? 21 : 26, g(day - 6)); put('kho', 11, -5, g(day - 6)); put('khach', 3, -12.5, g(day - 5))
  if (day >= 3) { put('lan', -8, -11, g(day - 6)); put('xuong', 11.5, 4, g(day - 5)) }
  if (day >= 5) { put('loRen', -12, 4, g(day - 5)); put('mieu', -3, -21.5, g(day - 7)); put('cho', 21, -9) }
  if (day >= 7) { put('lan', -21.5, -8, 2); put('lan', 20, 9, 2) }
  for (const [x, z] of [[-34, 6], [-34, -5], [36, -4], [36, 8]].slice(0, day >= 7 ? 4 : 2)) put('ruong', x, z, g(day - 6), 0, 12)
  for (const k of [-3, -2, -1, 0, 1, 2, 3]) if (Math.abs(k) > 1) { full(); sim.build('chong', k * 4 + 1, (outer ? o : e) + 8, 0) }

  // whoever has come so far, the first of them at the chieftain's side
  const come: HeroId[] = (['caoLo', 'trungTrac', 'trungNhi', 'dinhBoLinh', 'tranQuocToan', 'phamNguLao', 'baTrieu', 'leLoi', 'nguyenTrai', 'tranHungDao'] as HeroId[]).slice(0, day - 1)
  come.forEach((id, i) => {
    const m = s.mates[HEROES.indexOf(id)], a = i * 2.4, r = 9 + (i % 3) * 3, level = Math.max(1, Math.round(day * 0.6))
    Object.assign(m, { state: 'theo', order: i < 3 ? 'theo' : i % 2 ? 'giu' : 'lam', x: Math.sin(a) * r, z: Math.cos(a) * r, postX: Math.sin(a) * r, postZ: Math.cos(a) * r, face: a, level, points: 0 })
  })

  const me = s.self
  me.tool = day >= 8 ? 3 : day >= 5 ? 2 : 1; me.owned = ['tay', 'riu', 'no']; me.weapon = 'no'; me.level = day; me.points = Math.max(1, day - 1)
  if (day >= 5) { me.owned.push('lienChau'); me.weapon = 'lienChau' }
  me.x = 1; me.z = 9
  s.day = day; s.marks.firstDay = 1
  s.forecast = w.days.forecast(day); s.toCome = s.forecast.foes.reduce((a, q) => a + q.n, 0)
  for (const r of RES) s.stock[r] = r === 'tien' ? day * 60 : Math.round(s.room * 0.6)
  if (day < 5) s.stock.sat = 0
  // everybody finds something to do, and what was just put up has settled
  s.left = s.length = Infinity
  for (let i = 0; i < 30 * 6; i++) sim.step(STEP)
  me.hp = me.maxHp
  for (const b of s.works) { b.hp = b.maxHp; b.age = 9 }
  sim.drain()
  s.t = 0
  return sim
}
