/**
 * Tries to break the rules: players that press everything at random, at every frame rate, through saves and into
 * endless nights. After every step the state must still make sense.
 *   node tools/fuzz.ts [games] [first seed]
 */
import { Sim } from '../src/sim/sim.ts'
import { Bot } from '../src/sim/bot.ts'
import { Rng } from '../src/core/math.ts'
import { BUILD_ORDER, SPELL_ORDER } from '../src/core/data.ts'

const games = +(process.argv[2] ?? 12), first = +(process.argv[3] ?? 1), t0 = performance.now()
let bad = 0, steps = 0
const tally: Record<string, number> = {}

function check(sim: Sim, where: string) {
  const s = sim.s, wrong: string[] = []
  const num = (n: string, v: number, lo = -Infinity, hi = Infinity) => { if (!Number.isFinite(v) || v < lo || v > hi) wrong.push(`${n}=${v}`) }
  num('hero.x', s.hero.x, -60, 60); num('hero.y', s.hero.y, -20, 40); num('hero.z', s.hero.z, -60, 60); num('hero.hp', s.hero.hp, 0, 1000); num('face', s.hero.face)
  num('water', s.water, -1, 20); num('waterV', s.waterV); num('linh', s.linh, 0, s.linhMax + 0.001); num('drum', s.drumHp, 0, s.drumMax)
  for (const [k, v] of Object.entries(s.stock)) { num('stock.' + k, v, 0, 1e6); if (!Number.isInteger(v)) wrong.push(`stock.${k}=${v}`) }
  for (const e of s.enemies) { num(e.kind + '.x', e.x, -90, 90); num(e.kind + '.y', e.y, -20, 60); num(e.kind + '.z', e.z, -90, 90); num(e.kind + '.hp', e.hp, -1e5, e.maxHp); num(e.kind + '.face', e.face); num(e.kind + '.speed', e.speed, 0, 80) }
  const seen = new Set<number>()
  s.buildings.forEach(b => {
    if (seen.has(b.tile)) wrong.push('two buildings on tile ' + b.tile)
    seen.add(b.tile)
    num(b.kind + '.hp', b.hp, 0, b.maxHp + 0.01)
    if (sim.buildingOn(b.tile) !== b) wrong.push('tile ' + b.tile + ' does not know its building')
  })
  for (const n of s.nodes) num('node.left', n.left, 0, n.max)
  for (const v of s.villagers) { num('folk.x', v.x, -60, 60); num('folk.z', v.z, -60, 60) }
  for (const t of s.tiles) { num('tile.level', t.level, -1, s.finale || s.phase === 'rangDong' || s.phase === 'thang' ? 18 : 10); num('tile.y', t.y, -3, 24) }
  if (wrong.length) { bad++; if (bad < 12) console.log(`BROKEN ${where} night ${s.night} ${s.phase} t ${s.t.toFixed(1)}: ${wrong.slice(0, 4).join(', ')}`) }
}

for (let g = 0; g < games; g++) {
  const seed = first + g, rng = new Rng(seed * 77 + 3), mad = g % 3, dt = rng.pick([1 / 20, 1 / 30, 1 / 60, 1 / 60, 1 / 144])
  let sim = new Sim(seed), bot = new Bot(sim, 0.7), phase = sim.s.phase, inPhase = 0, loads = 0
  // some games start late, some players are half sane, some only mash
  const start = rng.int(1, 5)
  if (start > 1) { sim.s.night = start; sim.openDay(); Bot.raise(sim, { tre: 150 * start, da: 40 * start, dong: 40 * start, lua: 30 }) }
  const spot = () => ({ x: rng.range(-50, 50), z: rng.range(-50, 50) })
  const limit = 420
  try {
    while (sim.s.time < limit * 2 && sim.s.phase !== 'thua') {
      const s = sim.s
      if (mad === 0) bot.update(dt)
      else if (rng.chance(0.03)) { sim.input.mx = rng.range(-1, 1); sim.input.mz = rng.range(-1, 1); const p = spot(); sim.input.aimX = p.x; sim.input.aimZ = p.z; sim.input.hasAim = rng.chance(0.8) }
      if (rng.chance(mad === 0 ? 0.02 : 0.2)) {
        const tile = rng.int(-1, s.tiles.length - 1), p = spot()
        switch (rng.int(0, 9)) {
          case 0: case 1: sim.build(tile, rng.pick(BUILD_ORDER)); break
          case 2: sim.upgrade(tile); break
          case 3: sim.raise(tile); break
          case 4: if (rng.chance(0.1)) sim.sell(tile); break
          case 5: sim.repair(tile); break
          case 6: case 7: sim.cast(rng.pick(SPELL_ORDER), p.x, p.z); break
          case 8: sim.dash(rng.range(-1, 1), rng.range(-1, 1)); break
          case 9: if (s.finale || rng.chance(0.05)) sim.strike(); break
        }
        if (mad === 2 && rng.chance(0.2)) { s.stock.tre += 9; s.stock.da += 6; s.stock.dong += 6; s.stock.lua += 4 }
        if (mad === 2) s.linh = s.linhMax
      }
      if (s.phase === 'thang') sim.goEndless()
      sim.step(dt); steps++
      for (const e of sim.drain()) { tally[e.t] = (tally[e.t] ?? 0) + 1; for (const [k, v] of Object.entries(e)) if (typeof v === 'number' && !Number.isFinite(v)) { bad++; if (bad < 12) console.log(`BAD EVENT ${e.t}.${k}=${v}`) } }
      check(sim, `seed ${seed} dt ${dt.toFixed(3)} mode ${mad}`)
      if (sim.s.phase !== phase) {
        phase = sim.s.phase; inPhase = 0
        if (phase === 'ngay' && rng.chance(0.7)) {
          // a saved morning must play on exactly like the one it was saved from
          const text = sim.save(), copy = new Sim(1)
          copy.load(text); loads++
          const again = copy.save()
          if (again !== text) { bad++; console.log(`SAVE differs after loading, seed ${seed} night ${sim.s.night}: ${text.length} vs ${again.length}`) }
          sim = copy; bot = new Bot(sim, 0.7)
        }
      } else if ((inPhase += dt) > 330 && phase === 'dem') { bad++; console.log(`STUCK seed ${seed} night ${sim.s.night}: ${sim.s.enemies.length} foes left (${sim.s.enemies.slice(0, 5).map(e => `${e.kind} ${e.x.toFixed(0)},${e.z.toFixed(0)} tile ${e.tile} hp ${e.hp.toFixed(0)}`).join('; ')})`); break }
    }
  } catch (err) { bad++; console.log(`THROWN seed ${seed} night ${sim.s.night} ${sim.s.phase}:`, (err as Error).stack?.split('\n').slice(0, 5).join('\n')) }
}
const never = ['ban', 'phunLua', 'trung', 'chet', 'xien', 'macCan', 'noBung', 'danhNha', 'sapNha', 'danhTrong', 'tuongDau', 'tuongNga', 'tuongDay', 'lao', 'gat', 'gop', 'thuLua', 'roi', 'xay', 'suaNha', 'nangDat', 'phep', 'chiengVang', 'maHien', 'nuocDang', 'nuocRut', 'dotQuai', 'bossDen', 'bossDon', 'pha', 'khong', 'moKhoa', 'finaleNhip'].filter(k => !tally[k])
console.log(`${games} games, ${steps} steps in ${((performance.now() - t0) / 1000).toFixed(1)} s, ${bad} problems; events never seen: ${never.join(' ') || 'none'}`)
process.exitCode = bad ? 1 : 0
