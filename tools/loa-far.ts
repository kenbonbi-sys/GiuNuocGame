/**
 * Walks through the country without a picture: from Cổ Loa straight on in many directions, as a player who holds one key and
 * steps aside where it is blocked. Tells how far he gets, what he meets, and what it costs.
 *   node tools/loa-far.ts [seconds each]
 */
import { STEP } from '../src/loa/core/data.ts'
import { Sim } from '../src/loa/sim/sim.ts'
import { lonLat } from '../src/loa/core/viet.ts'
import { DIKES } from '../src/loa/sim/land.ts'
import { isOut } from '../src/loa/sim/roam.ts'

const secs = +(process.argv[2] ?? 240), goals: [string, number, number][] = [['biển Đông', 520, 160], ['Yên Tử', 450, -30], ['Tam Đảo', -140, -230], ['Phong Châu', -290, -160], ['Hoa Lư', 20, 450], ['Chi Lăng', 350, -300], ['Lam Sơn', -250, 650], ['Tản Viên', -270, 30]]
let bad = 0
for (const [name, gx, gz] of goals) {
  const sim = new Sim(7), { s, w } = sim, me = s.self
  me.x = Math.sign(gx) * 20; me.z = Math.sign(gz) * 20
  let worst = 0, sum = 0, n = 0, side = 1, stuck = 0, turn = 0, lx = me.x, lz = me.z, out = 0, most = 0, best = 1e9, slow = 0
  const t0 = performance.now()
  // out over the dike that lies most his way, as anybody would who sees it
  const dike = DIKES.map(a => [Math.cos(a), Math.sin(a)]).sort((p, q) => (q[0] * gx + q[1] * gz) - (p[0] * gx + p[1] * gz))[0], way: [number, number][] = [[dike[0] * 92, dike[1] * 92], [dike[0] * 175, dike[1] * 175], [gx, gz]]
  for (let t = 0; t < secs; t += STEP) {
    const dx = way[0][0] - me.x, dz = way[0][1] - me.z, l = Math.hypot(dx, dz)
    if (way.length > 1 && l < 6) { way.shift(); best = 1e9; turn = 0; continue }
    if (l < best - 4) { best = l; slow = 0 } else slow += STEP
    if (way.length === 1 && l < 30) break
    if (turn > 0) turn -= STEP
    const a = Math.atan2(dz, dx) + (turn > 0 ? side * 1.5 : 0)
    w.input.mx = Math.cos(a); w.input.mz = Math.sin(a)
    if ((stuck += STEP) > 0.8) { if (Math.hypot(me.x - lx, me.z - lz) < 2.4) { side = turn > 0 ? -side : side; turn = 1 + Math.min(9, slow * 0.5) } stuck = 0; lx = me.x; lz = me.z }
    const p = performance.now(); sim.step(STEP); const d = performance.now() - p; sim.drain(); sum += d; n++; if (n > 30) worst = Math.max(worst, d)
    s.left = Infinity
    out = s.wilds.filter(isOut).length; most = Math.max(most, out)
  }
  const [lon, lat] = lonLat(me.x, me.z), left = Math.hypot(gx - me.x, gz - me.z)
  if (left > 60) bad++
  console.log(`${left > 60 ? ' FAR ' : '  ok '} ${name.padEnd(12)} ${(n * STEP).toFixed(0).padStart(4)} s, ${left.toFixed(0).padStart(4)} left, at ${lon.toFixed(2)} ${lat.toFixed(2)} ${w.land.biomeAt(me.x, me.z).padEnd(5)} y ${me.y.toFixed(1)}; ${most} things about; step ${((sum / n) * 1000).toFixed(0)} us, worst ${worst.toFixed(1)} ms; followers ${s.mates.filter(m => m.state === 'theo').length}; ${((performance.now() - t0) / 1000).toFixed(1)} s`)
}
console.log(bad ? `${bad} did not arrive` : 'all arrived')
