// Does the pacer settle on the right fineness, and stay there? Plays a minute on imaginary machines.
//   node tools/pace.ts
import { Pace, STEPS } from '../src/game/pace.ts'

let bad = 0
const play = (name: string, hz: number, gpu: number, cpu: number, start: number, best: number, change?: (t: number) => Partial<{ hz: number; gpu: number }>) => {
  let scale = STEPS[start].scale, moves = 0, t = 0, seed = 5, late = 0, fine = 0, n = 0
  const p = new Pace(q => { if (q.scale !== scale) moves++; scale = q.scale }, start), rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  p.period = 1000 / hz
  while (t < 60) {
    const c = change?.(t) ?? {}, T = 1000 / (c.hz ?? hz), work = Math.max(cpu * (0.9 + rnd() * 0.2), (c.gpu ?? gpu) * (0.25 + 0.75 * scale * scale) * (0.95 + rnd() * 0.1)) + (rnd() < 0.004 ? 14 : 0)
    // a picture that misses its turn waits for the next one
    const ms = Math.max(1, Math.ceil(work / T - 0.02)) * T
    p.tick(ms, true); t += ms / 1000
    if (t > 30) { n++; late += ms; fine += scale }
  }
  const fps = (1000 * n) / late, ok = fps >= best * 0.93 && moves <= 9
  if (!ok) bad++
  console.log(ok ? '  ok  ' : ' FAIL ', name.padEnd(44), `${fps.toFixed(0).padStart(4)} of ${hz} pictures a second, drawn at ${Math.round((fine / n) * 100)}%, ${moves} changes in a minute`)
}
play('strong desktop, 180 Hz', 180, 3, 2, 0, 180)
play('plain desktop, 60 Hz', 60, 9, 4, 0, 60)
play('good telephone, 120 Hz', 120, 9, 5, 2, 120)
play('middling telephone, 120 Hz', 120, 12, 6, 2, 110)
play('middling telephone, 60 Hz', 60, 18, 8, 2, 60)
play('weak telephone, 60 Hz', 60, 34, 12, 2, 45)
play('slow processor, 120 Hz: pixels are not to blame', 120, 4, 13, 2, 60)
play('grows warm after 20 s, 120 Hz', 120, 8, 5, 2, 110, t => ({ gpu: t > 20 ? 13 : 8 }))
play('battery saver halves the screen after 20 s', 120, 6, 4, 2, 60, t => ({ hz: t > 20 ? 60 : 120 }))
process.exitCode = bad ? 1 : 0
