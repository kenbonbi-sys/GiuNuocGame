/** A raid comes ashore: split into bodies of men, each at its gate and at its time, mixed from front to back. Both the ten days and the living world let them in here. */
import { HALF, isBoss, type BossKind, type FoeKind, type Forecast, type Gate, type World } from '../core/types.ts'
import { fieldMax } from './dead.ts'

export type Men = [FoeKind, number][]
/** `span`: seconds from the first body of men to the last; `sides`: through how many of so many gates at once; `tough`: health of the common soldiers, 1 as always */
export interface Way { span: number; sides(gates: number): number; tough: number }

/** Who marches when: weight of a kind in a body of men at `u` of the way from the first (0) to the last (1). Engines are slow and set out early; horses and sorcerers come later. */
const WHEN: Partial<Record<FoeKind, (u: number) => number>> = {
  bo: u => 0.7 + u, cung: u => (u < 0.1 ? 0.3 : 1), ky: u => (u < 0.3 ? 0.15 : 1), khien: u => 0.5 + u * 0.7,
  xe: u => (u > 0.1 && u < 0.6 ? 1 : 0.01), nem: u => (u > 0.1 && u < 0.6 ? 1 : 0.01), phap: u => (u < 0.4 ? 0.01 : 1),
}
/** one body of men at one gate */
interface Party { t: number; gate: Gate; men: Men; n: number; sent: number; over: number; boss: BossKind | null; said: 0 | 1 | 2 }


export function makeLanding(w: World) {
  const { s } = w
  let parties: Party[] = [], tick = 0, t = 0, tough = 1

  /** splits the forecast into bodies of men; every kind adds up exactly */
  const plan = (f: Forecast, o: Way): Party[] => {
    const men = f.foes.filter(q => !isBoss(q.kind)), n = men.reduce((a, q) => a + q.n, 0)
    const waves = n <= 14 ? 2 : n <= 40 ? 3 : n <= 120 ? 4 : n <= 300 ? 5 : n <= 600 ? 6 : 8
    const gates = f.gates.map(id => w.land.gates.find(g => g.id === id)).filter((g): g is Gate => !!g)
    if (!gates.length) gates.push(w.land.gates[0] ?? { id: 0, name: '', x: 0, z: -100, yaw: 0, boats: false })
    const side = o.sides(gates.length)
    const span = Math.min(o.span, 12 + waves * 15), count = waves * side
    const out: Party[] = []
    for (let i = 0; i < waves; i++) for (let j = 0; j < side; j++)
      out.push({ t: 1 + (i / (waves - 1)) * span + j * 2.5, gate: gates[(side > 1 ? i + j : i) % gates.length], men: [], n: 0, sent: 0, over: 1, boss: null, said: 0 })
    for (const { kind, n } of men) {
      const by = out.map((_, i) => WHEN[kind]?.(Math.floor(i / side) / (waves - 1)) ?? 1), sum = by.reduce((a, q) => a + q, 0)
      let run = 0, gone = 0
      for (let i = 0; i < count; i++) {
        run += by[i]
        const upto = i === count - 1 ? n : Math.round((run / sum) * n), k = upto - gone
        gone = upto
        if (k > 0) { out[i].men.push([kind, k]); out[i].n += k }
      }
    }
    if (f.boss) {
      const at = out[Math.floor((waves - 1) * 0.72) * side]
      at.boss = f.boss; at.n++; at.gate = gates[0]
    }
    for (const p of out) p.over = Math.min(9, Math.max(0.6, p.n / 26))
    return out.filter(p => p.n > 0)
  }

  const land = (p: Party) => {
    const g = p.gate
    if (p.said === 0) { p.said = 1; if (g.boats) w.say({ t: 'thuyen', gate: g.id, x: g.x, z: g.z, yaw: g.yaw }) }
    // the keels touch the sand first, then the men jump down
    if (t < p.t + (g.boats ? 1.8 : 0)) return
    if (p.said === 1) { p.said = 2; w.say({ t: 'dot', n: p.n, gate: g.id }) }
    const due = Math.min(p.n, Math.ceil(((t - p.t - (g.boats ? 1.8 : 0)) / p.over) * p.n))
    let k = Math.min(due - p.sent, fieldMax(w) - s.foes.n, 40)
    if (k <= 0) return
    const spread = 2.5 + Math.sqrt(p.n) * 0.45
    if (p.boss && p.sent * 2 >= p.n - 1) {
      const at = s.foes.n
      w.army.spawn(p.boss, 1, g.x, g.z, 0)
      if (s.foes.n > at) for (const q of s.pals) if (!q.gone) s.foes.hp[at] = s.foes.maxHp[at] *= 1.55
      w.say({ t: 'bossDen', kind: p.boss, x: g.x, y: w.land.y(g.x, g.z), z: g.z })
      p.boss = null; p.sent++; s.toCome--; k--
    }
    while (k > 0 && p.men.length) {
      // a handful of each kind in turn, so that a body of men is mixed from front to back
      const i = tick++ % p.men.length, m = p.men[i], n = Math.min(k, m[1], Math.max(1, Math.ceil(m[1] / 6)))
      const f = s.foes, was = f.n
      w.army.spawn(m[0], n, g.x, g.z, spread)
      if (tough !== 1) for (let j = was; j < f.n; j++) f.hp[j] = f.maxHp[j] = f.maxHp[j] * tough
      m[1] -= n; k -= n; p.sent += n; s.toCome -= n
      if (!m[1]) p.men.splice(i, 1)
    }
  }

  return {
    begin(f: Forecast, o: Way) { parties = plan(f, o); tick = 0; tough = o.tough },
    clear() { parties = [] },
    /** `now`: seconds since it began. True while somebody is still to come */
    step(now: number): boolean {
      t = now
      let waiting = false
      for (const p of parties) if (p.sent < p.n) { waiting = true; if (t >= p.t) land(p) }
      // nobody on the field and the next ones far off: they do not let us wait for long
      if (waiting && w.army.raiders() === 0 && t > 4) {
        const next = Math.min(...parties.filter(p => p.sent < p.n).map(p => p.t))
        if (next - t > 4) for (const p of parties) if (p.sent < p.n) p.t -= next - t - 4
      }
      return waiting
    },
  }
}
