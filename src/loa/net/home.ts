/** The side where the game lives. Watches it and tells the friend what has changed; does what he asks in his place. */
import type { Commands, Ev, Self, State } from '../core/types.ts'
import type { Sim } from '../sim/sim.ts'
import { BIT, HEAD, LOOSE, SHAPES, SIZE_ROW, Teller, putFoe, seen, slim, type Part, type Row } from './wire.ts'

/** seconds between two letters */
export const EVERY = 0.1
/** so many of the enemy in one letter; those near the friend first, the rest in turns */
const MEN = 620, CLOSE = 46
/** of blows, falls and shots only so many a letter, and none farther than this from him */
const LOUD = 26, EAR = 48
/** what he may ask for */
const MAY = ['build', 'line', 'raise', 'sell', 'repair', 'dash', 'cast', 'order', 'learn', 'setKey', 'train', 'wield', 'craft', 'trade', 'horn', 'next', 'use', 'mount', 'recruit', 'guard'] as const

export interface Out { text(m: Row): void; men(b: ArrayBuffer): void; /** bytes still waiting to go out */ load(): number }

export class Home {
  private sim: Sim
  private out: Out
  private t = 0
  private beat = 0
  private turn = 0
  private tellers = new Map<Part, Teller<object>>()
  private loose: Row = {}
  private news: Row[] = []
  private noise = 0
  private there = new Set<number>()
  private lost: number[][] = []
  private hurt = new Map<number, number>()
  private bodies = new Map<number, string>()
  private quiet = 0

  constructor(sim: Sim, out: Out) {
    this.sim = sim; this.out = out
    for (const k in SHAPES) this.tellers.set(k as Part, new Teller<object>(SHAPES[k as Part], k === 'mates' ? o => (o as { id: string }).id : k === 'me' || k === 'pal' ? () => 0 : o => (o as { id: number }).id))
  }

  /** the whole game, as it is now, from his seat */
  hello(): void {
    const { sim } = this, { s } = sim, text = JSON.parse(sim.save()) as { s: State }
    const me = s.pals[0]
    text.s.self = me; text.s.pals = [{ ...s.self }]
    text.s.marks = { ...s.marks }; delete text.s.marks.touch; delete text.s.marks.lite
    this.out.text({ m: 'world', text: JSON.stringify(text), time: s.time })
    this.look(true)
    this.there.clear(); this.lost = []; this.hurt.clear()
    this.t = 0
  }

  private list(k: Part): object[] {
    const { s } = this.sim
    return k === 'me' ? [s.pals[0]] : k === 'pal' ? [s.self] : (s[k] as object[])
  }
  /** what is new since the last letter */
  private look(silent: boolean): Row | null {
    const { s } = this.sim, d: Row = {}
    let any = false
    for (const [k, q] of this.tellers) {
      if (k === 'chiefs' && silent) { q.forget(); continue }
      // once a second he is told all about himself, whatever he thinks he knows
      if (k === 'me' && !silent && this.beat % 10 === 0) q.forget()
      if (k === 'troops' && !silent && this.beat % 3) continue
      const v = q.tell(this.list(k), silent)
      if (v) { d[k] = v; any = true }
    }
    for (const k of LOOSE) {
      const v = JSON.stringify(k === 'marks' ? { ...s.marks, touch: undefined, lite: undefined } : k === 'length' && !isFinite(s.length) ? -1 : s[k])
      if (this.loose[k] === v) continue
      this.loose[k] = v
      if (!silent) { d[k] = JSON.parse(v); any = true }
    }
    const come: Row[] = [], gone: number[] = [], now = new Set<number>()
    for (const b of s.bodies) {
      // who has it on the shoulder: a general is named, so that it can go with him
      const at = b.by === 3 ? s.mates.findIndex(m => Math.abs(m.x - b.x) < 0.05 && Math.abs(m.z - b.z) < 0.05) : -1
      const v = b.by ? `${b.by}.${at}` : `${b.x.toFixed(1)} ${b.z.toFixed(1)}`
      now.add(b.id)
      if (this.bodies.get(b.id) === v) continue
      this.bodies.set(b.id, v)
      if (!silent) come.push({ id: b.id, kind: b.kind, x: +b.x.toFixed(2), z: +b.z.toFixed(2), face: +b.face.toFixed(2), by: b.by, at, seed: +b.seed.toFixed(3), t: +b.t.toFixed(1) })
    }
    for (const id of this.bodies.keys()) if (!now.has(id)) { this.bodies.delete(id); gone.push(id) }
    if (!silent && (come.length || gone.length)) { d.bodies = [come, gone]; any = true }
    const f = (this.sim.w.fire as unknown as { fields?: readonly { own: number; who: string }[] }).fields
    if (f?.length || this.burning) { d.fields = (f ?? []).map(q => ({ ...slim(q as unknown as Ev), who: q.who === 'self' && q.own === 0 ? 'pal' : q.who })); this.burning = !!f?.length; any = true }
    return any ? d : null
  }
  private burning = false

  /** something happened; called for everything the rules say */
  hear(e: Ev) {
    const v = seen(e, 1)
    if (!v) return
    if (v.t === 'trung' || v.t === 'chet' || v.t === 'ban' || v.t === 'roi' || v.t === 'danhNha') {
      const me = this.sim.s.pals[0], mine = (e.by ?? 0) === 1
      if (!mine && (this.noise >= LOUD || Math.hypot(v.x - me.x, v.z - me.z) > EAR)) return
      this.noise++
    }
    this.news.push(slim(v))
  }

  /** after the rules have gone on by `dt` */
  step(dt: number) {
    if ((this.t += dt) < EVERY) return
    this.t = Math.min(this.t - EVERY, EVERY)
    // the line cannot keep up: what is new gathers here and goes out in one letter later
    if (this.out.load() > 250_000) return
    this.beat++
    if (++this.quiet > 12) this.still() // nothing heard from him for a while: he stands
    const { s } = this.sim, d = this.look(false) ?? {}
    // clocks of the day now and then, or they drift apart
    d.m = 'd'; d.T = +s.time.toFixed(3)
    if (this.beat % 5 === 0) { d.t = +s.t.toFixed(2); d.left = isFinite(s.left) ? +s.left.toFixed(2) : -1 }
    if (this.news.length) { d.e = this.news; this.news = [] }
    this.noise = 0
    this.out.text(d)
    // a slow line gets fewer pictures of the enemy, never old ones
    if (this.out.load() < 60_000) this.men()
  }

  private men() {
    const f = this.sim.s.foes, me = this.sim.s.pals[0], now = new Set<number>()
    let near = 0
    for (let i = 0; i < f.n; i++) if (Math.abs(f.x[i] - me.x) < CLOSE && Math.abs(f.z[i] - me.z) < CLOSE) near++
    const gn = Math.max(1, Math.ceil(near / (MEN * 0.75))), gf = Math.max(3, Math.ceil((f.n - near) / (MEN * 0.35))), t = this.turn++
    const rows: number[] = []
    for (let i = 0; i < f.n; i++) {
      now.add(f.id[i])
      const close = Math.abs(f.x[i] - me.x) < CLOSE && Math.abs(f.z[i] - me.z) < CLOSE, g = close ? gn : gf
      if (f.id[i] % g === t % g || f.kind[i] >= 10) rows.push(i)
    }
    const dead: number[] = []
    for (const id of this.there) if (!now.has(id)) dead.push(id)
    this.there = now
    // told several times, because these letters may get lost
    this.lost.push(dead)
    if (this.lost.length > 6) this.lost.shift()
    const gone = this.lost.flat().slice(-1500)
    const b = new ArrayBuffer(HEAD + rows.length * SIZE_ROW + gone.length * 4), v = new DataView(b)
    v.setUint8(0, 1); v.setUint16(1, rows.length); v.setUint16(3, gone.length); v.setUint32(5, t)
    let o = HEAD
    for (const i of rows) {
      const id = f.id[i], was = this.hurt.get(id) ?? 9, at = this.sim.s.time
      // hurt or struck since he was last told of
      const since = at - was
      putFoe(v, o, f, i, (f.hurtT[i] < since && f.hurtT[i] < 1 ? BIT.hurt : 0) | (f.hitT[i] < since && f.hitT[i] < 1 ? BIT.hit : 0) | (f.slow[i] > 0 ? BIT.slow : 0) | (f.burn[i] > 0 ? BIT.burn : 0) | (f.age[i] > 3 ? BIT.old : 0))
      this.hurt.set(id, at); o += SIZE_ROW
    }
    if (this.hurt.size > f.n + 400) for (const id of this.hurt.keys()) if (!now.has(id)) this.hurt.delete(id)
    for (const id of gone) { v.setUint32(o, id); o += 4 }
    this.out.men(b)
  }

  // ------------------------------------------------------------------ from him

  private still() { const i = this.sim.w.crew[1]?.input; if (i) { i.mx = i.mz = 0; i.fire = false } }
  /** where he says he is, as long as it can be true */
  private place(m: Row) {
    const p: Self = this.sim.s.pals[0], x = Number(m.x), z = Number(m.z), face = Number(m.face)
    if (p.down > 0 || !(Math.abs(x) < 128) || !(Math.abs(z) < 128) || !this.sim.w.land.open(x, z)) return
    p.x = x; p.z = z; p.y = this.sim.w.land.y(x, z)
    if (isFinite(face)) p.face = face
  }
  take(m: Row) {
    const seat = this.sim.w.crew[1]
    if (!seat || seat.self.gone) return
    if (m.m === 'i') {
      const n = (k: string) => { const v = Number(m[k]); return isFinite(v) ? v : 0 }, i = seat.input
      this.quiet = 0
      const l = Math.max(1, Math.hypot(n('mx'), n('mz')))
      i.mx = n('mx') / l; i.mz = n('mz') / l; i.aimX = n('ax'); i.aimZ = n('az'); i.hasAim = !!m.h; i.fire = !!m.f; i.touch = !!m.o
      this.place(m)
    } else if (m.m === 'c') {
      const c = m.c as (typeof MAY)[number], a = Array.isArray(m.a) ? m.a.slice(0, 6) : []
      // numbers, names and yes or no; nothing else is ever asked
      if (!a.every(v => v === null || typeof v === 'boolean' || (typeof v === 'number' && isFinite(v)) || (typeof v === 'string' && /^\w{0,24}$/.test(v)))) return
      this.place(m)
      this.sim.w.as(1, () => {
        if (m.c === 'talk') this.sim.w.band.talk(a[0] as never)
        else if (m.c === 'endless') this.sim.w.days.goEndless()
        else if (MAY.includes(c)) (this.sim[c] as (...q: unknown[]) => unknown)(...a)
      })
    }
  }
}
export type Asked = keyof Commands | 'talk' | 'endless'
