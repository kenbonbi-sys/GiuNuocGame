/**
 * The game on the friend's machine. It looks like any other game to the page, but nothing is decided here: the state is what
 * the home side says, eased from letter to letter. Only the friend's own legs and hands go ahead by themselves, so that he
 * never waits for the wire; whatever they do to others is worked out at home.
 */
import { FOE } from '../core/data.ts'
import { DRILL } from '../core/troops.ts'
import { FOES, WATER, type Body, type Ev, type HeroId, type State, type Work, type WorkKind } from '../core/types.ts'
import { wrapAngle } from '../../core/math.ts'
import type { Ranks } from '../sim/army.ts'
import { PACE, type Field } from '../sim/fire.ts'
import { STEP, Sim } from '../sim/sim.ts'
import { EVERY, type Asked } from './home.ts'
import { BIT, HEAD, LOOSE, SHAPES, SIZE_ROW, isKind, isOwn, unFace, unX, type Part, type Row } from './wire.ts'

/** letters a second that carry his steps */
const TELL = 1 / 20
/** steps in which one eases to the place he was last told to be at: a little more than lie between two letters */
const EASE = Math.ceil(EVERY / STEP) + 1

interface Glide { x: number; z: number; n: number }

export class Far extends Sim {
  readonly far = true
  private send: (m: Row) => void
  private mute = false
  private heard: Ev[] = []
  private ways = new Map<object, Glide>()
  private told = 0
  // for each of the enemy, by row: how far a step, how many steps, and when he was last heard of
  private vx = new Float32Array(4096); private vz = new Float32Array(4096); private n = new Uint8Array(4096)
  private when = new Map<number, number>()
  private last = 0
  private fields: Field[] = []
  private leap: { x: number; z: number; left: number } | null = null

  constructor(text: string, time: number, send: (m: Row) => void) {
    super(1, text)
    this.send = send
    // as it was told, not as a save would be taken up again
    { const kept = (JSON.parse(text) as { s: State }).s; if (kept.life) { this.w.s.life = kept.life; this.w.s.forecast = kept.forecast } }
    const { w } = this, { s } = w, army = w.army as Ranks
    s.time = time
    const ask = (c: Asked) => (...a: unknown[]) => { this.ask(c, a); return true }
    const none = () => 0
    Object.assign(w.town, {
      build: (k: WorkKind, x: number, z: number, t: number) => { const ok = w.town.can(k) && w.grid.fits(k, x, z, t) && !w.town.lack(w.town.price(k, 1)); this.ask('build', [k, x, z, t]); return ok },
      line: (...a: unknown[]) => { this.ask('line', a); return 1 },
      raise: ask('raise'), sell: ask('sell'), repair: ask('repair'), craft: ask('craft'), trade: ask('trade'),
      chop: none, hurt: () => false, pay: () => true, gain: none, dawn: none, step: none,
    })
    Object.assign(w.band, { talk: ask('talk'), order: ask('order'), learn: ask('learn'), train: ask('train'), hurt: none, xp: none, on: none, dawn: none, step: none })
    Object.assign(w.troops, { recruit: ask('recruit'), guard: ask('guard'), hurt: none, dawn: none, step: none })
    Object.assign(w.days, { horn: ask('horn'), next: ask('next'), goEndless: ask('endless'), step: none })
    Object.assign(w.dead, { take: none, drop: none, burn: none, wake: none, fall: none, step: none })
    Object.assign(army, { hurt: () => false, blast: none, lance: none, slow: none, lure: none, spawn: none, rout: none, step: none })
    Object.assign(w.fire, {
      fields: this.fields, step: none,
      zeal: (x: number, z: number) => { let k = 1; for (const q of this.fields) if (q.what === 'hich' && Math.hypot(q.x - x, q.z - z) < q.r) k = Math.max(k, 1 + q.power); return k },
      shoot: (o: Parameters<typeof w.fire.shoot>[0]) => {
        // seen at once; whether it hits is known when the news comes back
        const f = s.foes, r = o.row ?? -1, tx = r >= 0 ? f.x[r] : o.tx ?? o.x, tz = r >= 0 ? f.z[r] : o.tz ?? o.z
        w.say({ t: 'ban', kind: o.kind, x: o.x, y: o.y, z: o.z, tx, ty: Math.max(w.land.y(tx, tz), WATER) + 0.8, tz, dur: Math.max(0.05, Math.hypot(tx - o.x, tz - o.z) / 42), mine: true })
      },
      cast: (_: unknown, k: { move: string; len: number }, x: number, z: number, gx: number, gz: number) => {
        if (k.move !== 'lao') return
        const l = Math.hypot(gx - x, gz - z) || 1
        this.leap = { x: (gx - x) / l, z: (gz - z) / l, left: Math.max(2, k.len) }
      },
    })
    // what his own hands do is said here, all else at home
    w.say = e => { if (isOwn(e)) this.heard.push(e) }
    s.self.load ??= []
    // whose game it is, is here
    s.pals[0].gone = false
    w.land.shut = true; w.roads.settle()
  }

  private ask(c: Asked, a: unknown[]) {
    if (this.mute) return
    const p = this.w.s.self
    this.send({ m: 'c', c, a, x: p.x, z: p.z, face: p.face })
  }
  /** lets his own hands move without telling twice */
  private own<T>(f: () => T): T { this.mute = true; try { return f() } finally { this.mute = false } }
  override use() { const ok = this.own(() => super.use()); this.ask('use', []); return ok }
  override dash(dx: number, dz: number) { const ok = this.own(() => super.dash(dx, dz)); if (ok) this.ask('dash', [dx, dz]); return ok }
  override mount() { const ok = this.own(() => super.mount()); this.ask('mount', []); return ok }
  override cast(k: 0 | 1 | 2, x: number, z: number) { const ok = this.own(() => super.cast(k, x, z)); if (ok) this.ask('cast', [k, x, z]); return ok }
  override wield(k: Parameters<Sim['wield']>[0]) { const ok = this.own(() => super.wield(k)); this.ask('wield', [k]); return ok }
  override setKey(...a: Parameters<Sim['setKey']>) { this.own(() => super.setKey(...a)); this.ask('setKey', a) }
  override learn(who: HeroId | 'self', talent: string) { const ok = who === 'self' ? this.own(() => super.learn(who, talent)) : true; this.ask('learn', [who, talent]); return ok }

  override drain() { const out = this.heard; this.heard = []; return out }

  override step(dt: number) {
    const { w } = this, { s } = w, me = s.self
    s.time += dt; s.t += dt
    if (isFinite(s.left)) s.left = Math.max(0, s.left - dt)
    // clocks run on by themselves
    for (const b of s.works) { b.age += dt; b.hurtT += dt; b.sinceShot += dt; if (b.q?.length) b.qt = (b.qt ?? 0) + dt * DRILL[b.level - 1] }
    for (const t of s.troops) { t.age += dt; t.hitT += dt; t.hurtT += dt }
    for (const m of s.mates) { m.hitT += dt; m.hurtT += dt; m.skillT += dt; m.cd = Math.max(0, m.cd - dt) }
    for (const v of s.folk) v.t += dt
    for (const c of s.chiefs) c.actT += dt
    for (const n of s.wilds) n.hitT += dt
    for (const b of s.bodies) b.t += dt
    for (const p of s.pals) { p.hurtT += dt; p.sinceShot += dt; p.dash = Math.max(0, p.dash - dt); p.down = Math.max(0, p.down - dt) }
    for (const q of this.fields) q.t += dt
    if (s.phase !== 'thua') this.own(() => {
      const dead = me.down > 0
      w.me.step(dt)
      if (dead && me.down <= 0) me.hurtT = 9
      if (this.leap) {
        const q = this.leap, l = Math.min(PACE.lao * dt, q.left)
        w.grid.walk(me, q.x * l, q.z * l, 0.5); me.speed = PACE.lao; me.face = Math.atan2(q.x, q.z)
        if ((q.left -= l) <= 0.01) this.leap = null
      }
    })
    for (const [o, g] of this.ways) {
      if (g.n <= 0) continue
      const p = o as { x: number; y: number; z: number; carry?: unknown }
      p.x += (g.x - p.x) / g.n; p.z += (g.z - p.z) / g.n; g.n--
      if (!('job' in p)) p.y = Math.max(w.land.y(p.x, p.z), WATER - 0.9)
    }
    for (const b of s.bodies) if (b.by) this.bear(b)
    this.march(dt)
    if ((this.told -= dt) <= 0) {
      this.told = TELL
      const i = w.input, r = (v: number) => Math.round(v * 100) / 100
      this.send({ m: 'i', mx: r(i.mx), mz: r(i.mz), ax: r(i.aimX), az: r(i.aimZ), h: i.hasAim ? 1 : 0, f: i.fire ? 1 : 0, o: s.marks.touch ? 1 : 0, x: r(me.x), z: r(me.z), face: r(me.face) })
    }
  }
  private bear(b: Body & { at?: number }) {
    const { s } = this.w, p = b.by === 1 ? (s.pals[0]?.load.includes(b.id) ? s.pals[0] : s.self) : b.by === 3 ? s.mates[b.at ?? -1] : null
    if (p) { b.x = p.x; b.y = p.y; b.z = p.z }
  }

  private march(dt: number) {
    const f = this.w.s.foes, A = this.w.army as Ranks, { vx, vz, n } = this
    let lost = false
    for (let i = 0; i < f.n; i++) {
      f.age[i] += dt; f.hurtT[i] += dt; f.hitT[i] += dt
      if (n[i] > 0) { f.x[i] += vx[i]; f.z[i] += vz[i]; f.y[i] = Math.max(this.w.land.y(f.x[i], f.z[i]), WATER - 0.9); n[i]-- }
      // nothing heard of him for long: he is gone and the news of it got lost
      if (this.last - (this.when.get(f.id[i]) ?? this.last) > 40) { A.lose(i); lost = true }
    }
    if (lost) this.sweep()
    else if (f.n) A.tidy()
  }
  /** rows change hands when some are gone, and what is remembered by row goes along */
  private sweep() {
    const f = this.w.s.foes, was = new Map<number, [number, number, number]>()
    for (let i = 0; i < f.n; i++) was.set(f.id[i], [this.vx[i], this.vz[i], this.n[i]])
    ;(this.w.army as Ranks).tidy()
    for (let i = 0; i < f.n; i++) { const q = was.get(f.id[i])!; this.vx[i] = q[0]; this.vz[i] = q[1]; this.n[i] = q[2] }
    if (this.when.size > f.n + 300) { const here = new Set(f.id.subarray(0, f.n)); for (const id of this.when.keys()) if (!here.has(id)) this.when.delete(id) }
  }

  // ------------------------------------------------------------------ letters

  men(b: ArrayBuffer) {
    const v = new DataView(b), rows = v.getUint16(1), gone = v.getUint16(3), t = v.getUint32(5), f = this.w.s.foes, A = this.w.army as Ranks
    // overtaken by a younger one
    if (t < this.last) return
    this.last = t
    let o = HEAD + rows * SIZE_ROW, any = false
    const dead = new Set<number>()
    for (let i = 0; i < gone; i++, o += 4) { const id = v.getUint32(o); dead.add(id); const r = A.row(id); if (r >= 0) { A.lose(r); any = true } }
    if (any) this.sweep()
    o = HEAD
    for (let k = 0; k < rows; k++, o += SIZE_ROW) {
      const id = v.getUint32(o), kind = v.getUint8(o + 4), x = unX(v.getInt16(o + 6)), z = unX(v.getInt16(o + 8)), bits = v.getUint8(o + 13)
      if (!isKind(kind) || dead.has(id)) continue
      let i = A.row(id)
      if (i < 0) { i = A.adopt(id, kind, x, z); if (i < 0) continue; if (bits & BIT.old) f.age[i] = 9; this.n[i] = 0; this.when.set(id, t - 1) }
      const since = Math.max(1, Math.min(9, t - (this.when.get(id) ?? t - 1))), steps = Math.min(30, since * (EASE - 1) + 1), dx = x - f.x[i], dz = z - f.z[i]
      if (dx * dx + dz * dz > 64) { f.x[i] = x; f.z[i] = z; this.n[i] = 0 } else { this.vx[i] = dx / steps; this.vz[i] = dz / steps; this.n[i] = steps }
      this.when.set(id, t)
      f.act[i] = v.getUint8(o + 5); f.face[i] = wrapAngle(unFace(v.getUint8(o + 10))); f.speed[i] = v.getUint8(o + 11) / 20
      f.maxHp[i] = FOE[FOES[kind]].hp; f.hp[i] = (v.getUint8(o + 12) / 255) * f.maxHp[i]
      if (bits & BIT.hurt) f.hurtT[i] = 0
      if (bits & BIT.hit) f.hitT[i] = 0
      f.slow[i] = bits & BIT.slow ? 0.5 : 0; f.burn[i] = bits & BIT.burn ? 0.5 : 0
    }
    A.tidy()
  }

  /** everything else that has changed */
  news(d: Row) {
    const { w } = this, { s } = w
    // the clock is only pulled along, or the steps of all who walk would stumble
    const off = Number(d.T) - s.time
    if (Math.abs(off) > 0.6) s.time += off
    if (d.t !== undefined) { if (Math.abs(Number(d.t) - s.t) > 0.35 || d.phase) s.t = Number(d.t); s.left = Number(d.left) < 0 ? Infinity : Number(d.left) }
    for (const k of LOOSE) {
      if (d[k] === undefined) continue
      if (k === 'marks') { const { touch, lite } = s.marks; Object.assign(s.marks, d.marks, { touch, lite }) }
      else if (k === 'stock' || k === 'report') Object.assign(s[k], d[k])
      else if (k === 'length') s.length = Number(d.length) < 0 ? Infinity : Number(d.length)
      else { (s as unknown as Row)[k] = d[k]; if (k === 'phase') { s.t = Number(d.t ?? 0); if (d.t === undefined) s.left = s.length } }
    }
    for (const k in SHAPES) if (d[k]) this.part(k as Part, d[k] as [Row[], (number | string)[]])
    if (d.bodies) this.lay(d.bodies as [(Body & { at: number })[], number[]])
    if (d.fields) { const new_ = d.fields as Field[]; this.fields.length = 0; for (const q of new_) this.fields.push(q) }
    if (d.e) for (const e of d.e as Ev[]) if (e.by !== 1 || !isOwn(e)) this.heard.push(e)
  }

  private part(k: Part, [rows, gone]: [Row[], (number | string)[]]) {
    const { w } = this, { s } = w
    if (k === 'me' || k === 'pal') {
      const o = k === 'me' ? s.self : s.pals[0]
      for (const r of rows) this.fill(o, r)
      return
    }
    const list = s[k] as unknown as Row[]
    for (const id of gone) {
      const i = list.findIndex(o => o.id === id)
      if (i < 0) continue
      if (k === 'works') { const b = list[i] as unknown as Work; if (!b.ruined) w.grid.clear(b) }
      this.ways.delete(list[i]); list.splice(i, 1)
    }
    for (const r of rows) {
      let o = list.find(q => q.id === r._)
      if (!o) { o = { id: r._, t: 0, age: 0, hurtT: 9, sinceShot: 9, y: 0, target: -1 }; list.push(o) }
      if (k !== 'works') { this.fill(o, r); continue }
      const b = o as unknown as Work, had = !!b.kind && !b.ruined
      this.fill(o, r)
      // what stands in the way has changed
      if (had !== !b.ruined || (had && r.level !== undefined)) { if (had) w.grid.clear(b); if (!b.ruined) w.grid.put(b) }
    }
  }
  /** takes over what was told; places are gone to, not jumped to */
  private fill(o: object, r: Row) {
    const q = o as Row, x = r.x as number | undefined, z = r.z as number | undefined, still = 'turn' in r || 'turn' in q
    for (const f in r) if (f !== '_' && !((f === 'x' || f === 'z') && !still)) q[f] = r[f]
    if (still || (x === undefined && z === undefined)) return
    let g = this.ways.get(o)
    if (!g) this.ways.set(o, (g = { x: (q.x as number) ?? x ?? 0, z: (q.z as number) ?? z ?? 0, n: 0 }))
    g.x = x ?? g.x; g.z = z ?? g.z; g.n = 'seat' in q ? EASE * 3 : EASE
    if (q.x === undefined || Math.hypot(g.x - (q.x as number), g.z - (q.z as number)) > 8) { q.x = g.x; q.z = g.z; g.n = 0; if (r.y === undefined) q.y = this.w.land.y(g.x, g.z) }
  }
  private lay([come, gone]: [(Body & { at: number })[], number[]]) {
    const { s, land } = this.w
    if (gone.length) { const g = new Set(gone); s.bodies = s.bodies.filter(b => !g.has(b.id)) }
    for (const b of come) {
      const y = land.y(b.x, b.z), old = s.bodies.find(q => q.id === b.id)
      if (old) Object.assign(old, b, { y }); else s.bodies.push({ ...b, y })
    }
    // the index of those who lie about is made anew when their number has changed; one laid down again must count as well
    if (come.length && this.w.dead) (this.w.dead as unknown as { again?: () => void }).again?.()
  }
  get state(): State { return this.w.s }
}
