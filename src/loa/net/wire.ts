/**
 * What goes over the wire when two play together. One machine, the home of the game, works out everything; the other, far
 * away, is told what has changed since the last time and draws it. Here: how a change is found, written and read.
 */
import { FOES, HALF, type Ev, type Foes } from '../core/types.ts'

export type Row = Record<string, unknown>
const round = (v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)
const plain = (v: unknown) => v === null || typeof v !== 'object'

/** Which fields of a list of things are told. `clocks` run by themselves on the other side: only a jump is told. */
export interface Shape { fields: string[]; up?: string[]; down?: string[] }

/** Remembers what the far side knows of a list and says what is new: [changed, gone] or null. */
export class Teller<T extends object> {
  private known = new Map<number | string, Row>()
  private shape: Shape
  private key: (o: T) => number | string
  constructor(shape: Shape, key: (o: T) => number | string) { this.shape = shape; this.key = key }
  forget() { this.known.clear() }
  /** `quiet`: only remember, because it has been told in another way */
  tell(list: readonly T[], quiet = false): [Row[], (number | string)[]] | null {
    const out: Row[] = [], { fields, up = [], down = [] } = this.shape, seen = new Set<number | string>()
    for (const o of list) {
      const k = this.key(o), q = o as Row
      seen.add(k)
      let was = this.known.get(k), d: Row | null = null
      if (!was) { this.known.set(k, (was = {})); d = { _: k } }
      for (const f of fields) {
        const v = plain(q[f]) ? round(q[f]) : JSON.stringify(q[f])
        if (was[f] === v) continue
        was[f] = v; (d ??= { _: k })[f] = plain(q[f]) ? v : q[f]
      }
      // a clock that counts up is told when it was set back, one that counts down when it was wound up
      for (const f of up) { const v = q[f] as number; if (v === undefined) continue; if (was[f] === undefined || v < (was[f] as number) - 1e-6) (d ??= { _: k })[f] = round(v); was[f] = v }
      for (const f of down) { const v = q[f] as number; if (was[f] === undefined || v > (was[f] as number) + 1e-6) (d ??= { _: k })[f] = round(v); was[f] = v }
      if (d) out.push(d)
    }
    const gone: (number | string)[] = []
    if (this.known.size > seen.size) for (const k of this.known.keys()) if (!seen.has(k)) { gone.push(k); this.known.delete(k) }
    return (out.length || gone.length) && !quiet ? [out, gone] : null
  }
}

export const SHAPES = {
  works: { fields: ['kind', 'level', 'x', 'z', 'turn', 'hp', 'maxHp', 'ruined', 'aim', 'q'], up: ['age', 'hurtT', 'sinceShot', 'qt'] },
  /** our soldiers: told less often than others, there may be a hundred */
  troops: { fields: ['seat', 'of', 'x', 'z', 'face', 'speed', 'hp', 'maxHp'], up: ['hitT', 'hurtT'] },
  mates: { fields: ['state', 'done', 'level', 'xp', 'points', 'learnt', 'order', 'lead', 'x', 'z', 'face', 'speed', 'hp', 'maxHp'], up: ['hitT', 'hurtT', 'skillT'], down: ['cd'] },
  folk: { fields: ['x', 'y', 'z', 'face', 'speed', 'state', 'job', 'carry', 'load'], up: ['t'] },
  wilds: { fields: ['left'], up: ['hitT'] },
  chiefs: { fields: ['kind', 'act', 'stage', 'dx', 'dz'], up: ['actT'] },
  /** the friend himself: where he is and how he moves he knows better */
  me: { fields: ['hp', 'maxHp', 'level', 'xp', 'points', 'learnt', 'owned', 'weapon', 'tool', 'keys', 'load', 'mount'], up: ['hurtT'], down: ['down'] },
  /** the one whose game it is */
  pal: { fields: ['x', 'z', 'face', 'speed', 'hp', 'maxHp', 'level', 'weapon', 'tool', 'work', 'load', 'gone', 'mount'], up: ['hurtT', 'sinceShot'], down: ['down', 'dash'] },
} satisfies Record<string, Shape>
export type Part = keyof typeof SHAPES

/** single numbers and small things of the state; compared as text */
export const LOOSE = ['phase', 'day', 'endless', 'length', 'stock', 'room', 'seats', 'toCome', 'killed', 'report', 'life', 'forecast', 'open', 'marks'] as const

// ------------------------------------------------------------------ the enemy: fourteen bytes a man

export const SIZE_ROW = 14, HEAD = 9
/** id, kind and act, place, heading, speed, health, and what has just happened to him */
export const BIT = { hurt: 1, hit: 2, slow: 4, burn: 8, old: 16 }
export function putFoe(v: DataView, o: number, f: Foes, i: number, bits: number) {
  v.setUint32(o, f.id[i]); v.setUint8(o + 4, f.kind[i]); v.setUint8(o + 5, f.act[i])
  v.setInt16(o + 6, (f.x[i] / HALF) * 32000); v.setInt16(o + 8, (f.z[i] / HALF) * 32000)
  v.setUint8(o + 10, Math.round((f.face[i] / (Math.PI * 2)) * 256) & 255)
  v.setUint8(o + 11, Math.min(255, f.speed[i] * 20)); v.setUint8(o + 12, Math.max(1, Math.round(Math.min(1, f.hp[i] / f.maxHp[i]) * 255))); v.setUint8(o + 13, bits)
}
export const unX = (v: number) => (v / 32000) * HALF
export const unFace = (v: number) => (v / 256) * Math.PI * 2
export const isKind = (k: number) => k < FOES.length

// ------------------------------------------------------------------ what happened

/** What the far machine shows at once by itself, because it knows it first: his own shots, blows and leaps. */
const OWN = new Set<Ev['t']>(['ban', 'chem', 'phunLua', 'lan', 'chieu'])
export const isOwn = (e: Ev) => OWN.has(e.t)
/** what is nobody's business but the one's it happens to */
const PRIVATE = new Set<Ev['t']>(['dau', 'nga', 'dayLai', 'khong', 'kn', 'cung', 'vuKhi', 'hoc'])

/** An event as the chieftain in that seat sees it; null when it does not concern him. What another did is not `mine`. */
export function seen(e: Ev, seat: number): Ev | null {
  if ((e.by ?? 0) === seat) return e
  if (e.t === 'hoc' && e.who !== 'self') return e
  if (PRIVATE.has(e.t)) return null
  switch (e.t) {
    case 'chem': return e.who === 'self' ? { ...e, who: 'pal' } : e
    case 'trung': case 'chet': return e.mine ? { ...e, mine: false } : e
    case 'ban': return e.mine ? { ...e, mine: false } : e
    case 'gat': return e.self ? { ...e, self: false } : e
    // his great move: drawn from the fields, and heard as that of a general
    case 'chieu': return e.who === 'self' ? { ...e, who: 'caoLo' } : e
    case 'lenCap': return e.who === 'self' ? null : e
    default: return e
  }
}

/** Shorter numbers for the way. */
export function slim(e: Ev): Row {
  const o: Row = {}
  for (const k in e) { const v = (e as unknown as Row)[k]; o[k] = typeof v === 'number' ? Math.round(v * 100) / 100 : v }
  return o
}
