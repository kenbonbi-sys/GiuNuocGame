/**
 * The press of the old game with what a war of thousands needs on top: a second set of prints for the crowd, so that a
 * thousand strangers never push out what the chieftain does himself; a purse of prints that fills with time and not with
 * events; shots, veils and zones of its own.
 */
import type { Stage } from '../../render/stage.ts'
import type { Enemy } from '../../core/types.ts'
import type { Skill, World } from '../core/types.ts'
import { FOE } from '../core/data.ts'
import { FOES, isDead } from '../core/types.ts'
import { TAU, clamp } from '../../core/math.ts'
import { COLD, Press, RED, WARM, pick, rnd, type Rgb } from '../../fx/press.ts'
import type { Ring } from '../../fx/pool.ts'
import { Sprites } from '../../fx/sprites.ts'
import type { Shape } from '../../fx/plates.ts'
import type { InkName } from '../../fx/inks.ts'
import type { MarkOpts } from '../../fx/ground.ts'
import { Dust, type Matter } from './dust.ts'
import { Volley } from './volley.ts'
import { Veil } from './veil.ts'
import { Blaze } from './blaze.ts'
import { Zones, type MarkKind } from './zones.ts'

export { COLD, RED, TAU, WARM, clamp, pick, rnd, type InkName, type Rgb, type Shape }

/** The six dresses of a skill: ink of its light and of its heavy blow, what flies about, what it does to the ground, and its colour as light. */
export interface Dress { light: InkName; heavy: InkName; bits: readonly Shape[]; bit: InkName; mist: InkName; rgb: Rgb; lamp: Rgb }
export const DRESS: Record<Skill['look'], Dress> = {
  vang: { light: 'vang', heavy: 'son', bits: ['manh', 'canh', 'manh'], bit: 'vang', mist: 'bui', rgb: [1.3, 0.84, 0.3], lamp: WARM },
  lua: { light: 'lua', heavy: 'son', bits: ['tan'], bit: 'tan', mist: 'khoiDen', rgb: [1.45, 0.55, 0.13], lamp: [1, 0.5, 0.18] },
  nuoc: { light: 'bac', heavy: 'nuoc', bits: ['giot'], bit: 'nuoc', mist: 'suong', rgb: [0.36, 0.86, 1.15], lamp: [0.4, 0.68, 1] },
  ngoc: { light: 'ngoc', heavy: 'hoLua', bits: ['mai', 'voB'], bit: 'ngoc', mist: 'suong', rgb: [0.3, 1.2, 0.9], lamp: [0.34, 0.78, 0.95] },
  son: { light: 'mau', heavy: 'son', bits: ['canh', 'canh', 'manh'], bit: 'hoa', mist: 'bui', rgb: [1.35, 0.24, 0.13], lamp: RED },
  la: { light: 'ngoc', heavy: 'vang', bits: ['la'], bit: 'la', mist: 'bui', rgb: [0.55, 1.05, 0.3], lamp: [0.6, 1, 0.4] },
}

/** the inks of the old prints as light on the ground, and as dust in the air */
const GLOW: Partial<Record<InkName, Rgb>> = {
  vang: [1.3, 0.84, 0.3], son: [1.4, 0.56, 0.2], mau: [1.35, 0.26, 0.15], ngoc: [0.3, 1.15, 0.9], bac: [0.72, 0.92, 1.05], hoLua: [0.25, 1.2, 1], nuoc: [0.36, 0.86, 1.15], lua: [1.45, 0.55, 0.13], bui: [0.62, 0.5, 0.35],
}
const AIR: Partial<Record<InkName, Matter>> = { bui: 'bui', khoi: 'khoi', khoiDen: 'den', suong: 'suong', dat: 'dat', ma: 'ma' }

/** the light the dead bring: moon on mist, not jade. On green land a green lamp shouts */
export const GHOST: Rgb = [0.42, 0.62, 0.95]

/** counts that can ride over a head at once; Numbers keeps forty */
const TAGS = 48

export class LoaPress extends Press {
  w: World | null = null
  readonly air: Dust
  readonly fly: Volley
  readonly veil: Veil
  readonly blaze: Blaze
  readonly zones: Zones
  private main: Sprites
  private crowd: Sprites
  /** prints that may still be made: for what is near or his, and for all the others */
  private rich = 0
  private poor = 0
  private tags: { id: number; x: number; y: number; z: number; air: number; kind: string; till: number }[] = Array.from({ length: TAGS }, () => ({ id: -2, x: 0, y: 0, z: 0, air: 0, kind: '', till: 0 }))

  constructor(stage: Stage, ground: (x: number, z: number) => number) {
    super(stage, ground)
    // the old shots know only the old weapons
    stage.fx.remove(this.sh.mesh)
    this.main = this.sp; this.crowd = new Sprites(stage)
    this.crowd.mesh.renderOrder = 4
    this.air = new Dust(stage); this.fly = new Volley(stage); this.veil = new Veil(stage); this.zones = new Zones(stage); this.blaze = new Blaze(stage)
    stage.fx.add(this.air.mesh, this.crowd.mesh, this.fly.mesh, this.veil.mesh, this.zones.mesh, this.blaze.mesh)
    // Numbers looks for a foe among these to ride over its head; the shape is that of the old game, of which it reads id and place
    this.foes = this.tags as unknown as Enemy[]
  }

  /** Everything stamped until the next call goes to the prints of the crowd, or back to the good ones. */
  low(on: boolean) { (this as { sp: Sprites }).sp = on ? this.crowd : this.main; this.air.low = on ? 1 : 0 }

  /** Is there ink for `n` more prints? What is his own or stands close has a purse of its own. */
  may(n: number, near: boolean) {
    if (near) { if (this.rich < n) return false; this.rich -= n } else { if (this.poor < n) return false; this.poor -= n }
    return true
  }
  /** 0 out of the picture, 1 far off in it, 2 near its middle */
  tier(x: number, z: number, more = 0): 0 | 1 | 2 {
    const d = Math.hypot(x - this.look.x, z - this.look.z), r = this.look.r
    return d > r + more ? 0 : d > r * 0.6 ? 1 : 2
  }
  /** a jolt that weakens with the distance from what the camera looks at */
  jar(a: number, x: number, z: number, after = 0) {
    const k = clamp(1.45 - Math.hypot(x - this.look.x, z - this.look.z) / this.look.r)
    if (k > 0.02) this.jolt(a * k, after)
  }
  /** toward the camera: what happens on a man's chest has to be printed before it, not in it */
  readonly eye = { x: 0, y: 0.8, z: 0.6 }
  /** a flash for something the whole land feels; the wide green fields take a tint more readily than the old island did */
  flash(a: number, color: Rgb, seconds: number, after = 0) { super.flash(a * 0.5, color, seconds, after) }
  /** the open land throws more light back than the old terraces did, and most of all at night */
  glow(x: number, y: number, z: number, r: number, power: number, life: number, color: Rgb = WARM, after = 0) { super.glow(x, y + 0.6, z, r * 1.15, power * (this.dark(x, z) > 0.5 ? 0.52 : 0.8), life, color, after) }
  /** how many fall due in this frame at `rate` a second; the rest is drawn by lot, so nothing has to be remembered */
  due(rate: number, dt: number) { return Math.min(12, Math.floor(rate * dt * (0.35 + 0.65 * this.quality) + Math.random())) }

  /** a number over a foe, or over all within r of a burst */
  count(foe: number, x: number, y: number, z: number, r: number, dmg: number, crit: boolean) {
    if (dmg <= 0) return
    if (r <= 0) { this.tag(foe, x, y - 1.6, z); this.num.add(foe, x, y - 1.6, z, dmg, crit, true); return }
    const f = this.w?.s.foes
    if (!f) return
    for (let i = 0, n = 0; i < f.n && n < 9; i++) {
      const d = Math.hypot(f.x[i] - x, f.z[i] - z)
      if (d > r + 0.4) continue
      n++; this.tag(f.id[i], f.x[i], f.y[i] - 0.6, f.z[i]); this.num.add(f.id[i], f.x[i], f.y[i] - 0.6, f.z[i], dmg * (1 - 0.35 * (d / r) ** 2), crit, true)
    }
  }
  /** is he of flesh and blood? The dead and the engines are not. One who has just fallen is not in the rows any more: then the hour tells */
  flesh(id: number) {
    const w = this.w, i = w ? w.army.row(id) : -1
    if (!w) return false
    if (i < 0) return w.s.phase !== 'dem'
    const k = FOES[w.s.foes.kind[i]]
    return !isDead(k) && k !== 'xe' && k !== 'nem'
  }
  private tag(id: number, x: number, y: number, z: number) {
    if (id < 0) return
    let q = this.tags[0]
    for (const t of this.tags) if (t.id === id) { q = t; break } else if (t.till < q.till) q = t
    q.id = id; q.x = x; q.y = y; q.z = z; q.till = this.now + 1
  }

  /** once a frame, before the recipes run */
  open(dt: number, w: World) {
    this.w = w
    const m = this.stage.camera.matrixWorld.elements
    this.eye.x = m[8]; this.eye.y = m[9]; this.eye.z = m[10]
    const k = 0.3 + 0.7 * this.quality
    this.rich = Math.min(300 * k, this.rich + 1500 * k * dt); this.poor = Math.min(220 * k, this.poor + 1100 * k * dt)
    for (const t of this.tags) {
      if (t.id < 0) continue
      const i = this.now < t.till ? w.army.row(t.id) : -1
      // gone: the number stays where he fell
      if (i < 0) { t.id = -2; continue }
      t.x = w.s.foes.x[i]; t.z = w.s.foes.z[i]; t.y = w.s.foes.y[i] + FOE[FOES[w.s.foes.kind[i]]].r * 1.6 - 1.9
    }
    this.zones.begin(); this.veil.begin()
  }

  update() {
    this.low(false)
    this.crowd.hero.copy(this.sp.hero); this.crowd.drum.copy(this.sp.drum)
    const lit = super.update()
    this.crowd.flush(); this.air.flush(); this.fly.flush(); this.veil.flush(); this.zones.flush(); this.blaze.flush()
    return lit
  }

  clear() {
    this.low(false)
    super.clear()
    this.crowd.clear(); this.air.clear(); this.fly.clear(); this.veil.clear(); this.zones.clear(); this.blaze.clear()
    // a pool emptied and written to in the same frame sends only what was written: say that all of it is new
    const all = (q: object, n: number) => { const r = (q as { ring: Ring }).ring; for (let i = 0; i < n; i++) r.touch(i, false) }
    all(this.main, 8); all(this.crowd, 8); all(this.gr, 2); all(this.num, 1)
    for (const t of this.tags) { t.id = -2; t.till = 0 }
    this.rich = this.poor = 0
  }

  // ---- common moves

  /** what a dress throws about: gold leaf, sparks, drops, plates of jade, red petals, leaves */
  bits(n: number, d: Dress, x: number, y: number, z: number, out: number, up: number, size = 0.18, life = 0.9, after = 0) {
    const wet = d.bit === 'nuoc', hot = d.bit === 'tan', leaf = d.bits[0] === 'canh' || d.bits[0] === 'la'
    for (let i = this.n(n); i > 0; i--) {
      const a = rnd(0, TAU), v = out * rnd(0.35, 1), s = size * rnd(0.6, 1.3)
      const q = this.sp.stamp(hot || d.bit === 'vang' || d.bit === 'ngoc' ? 'sang' : 'vat', pick(d.bits), d.bit).at(x, y, z).vel(Math.cos(a) * v, up * rnd(0.45, 1), Math.sin(a) * v).size(s * 0.6, s).after(after)
      if (wet) q.grav(18).streak(0.02).life(life * rnd(0.6, 0.9), 0.9)
      else if (hot) q.drag(1.2).grav(-0.6).sway(0.5).roll(a, rnd(-5, 5)).life(life * rnd(0.8, 1.7), -0.5)
      else q.drag(leaf ? 1.8 : 1.3).grav(leaf ? 5 : 9).sway(leaf ? 0.6 : 0.2).tumble(rnd(-10, 10)).life(life * rnd(0.8, 1.4), -0.65)
      q.put()
    }
  }
  /** slow lights that climb out of the ground round a point */
  motes(n: number, ink: InkName, x: number, y: number, z: number, r: number, up = 2.4, size = 0.12, life = 1.2, after = 0) {
    // so small a light burns out to white: gold has to start from bronze
    if (ink === 'vang') ink = 'dongNong'
    for (let i = this.n(n); i > 0; i--) {
      const a = rnd(0, TAU), q = Math.sqrt(Math.random()) * r
      this.sp.stamp('sang', 'cham', ink).at(x + Math.cos(a) * q, y + rnd(0, 0.6), z + Math.sin(a) * q).vel(0, up * rnd(0.5, 1.1), 0).drag(0.6).sway(0.4).size(size * 0.4, size * rnd(0.7, 1.3)).life(life * rnd(0.7, 1.3), -0.5).after(after + rnd(0, 0.25)).put()
    }
  }
  /** one body of dust or smoke; see dust.ts */
  puff(m: Matter, x: number, y: number, z: number, vx: number, vy: number, vz: number, s0: number, s1: number, life: number, after = 0, drag = 2.4, lift = 0, heat = 0, thick = 1) {
    this.air.put(m, x, y, z, vx, vy, vz, s0, s1, life, after, drag, lift, heat, thick)
  }
  /** a ring of dust that rolls away along the ground */
  dust(n: number, x: number, y: number, z: number, r: number, speed: number, size: number, life = 0.8, ink: InkName = 'bui', after = 0) {
    const m = Math.min(16, this.n(n * 0.8)), a0 = rnd(0, TAU), k = AIR[ink] ?? 'bui'
    for (let i = 0; i < m; i++) {
      const a = a0 + (i / m) * TAU + rnd(-0.2, 0.2), v = speed * rnd(0.6, 1.1), c = Math.cos(a), s = Math.sin(a), q = size * rnd(1.4, 2.2)
      this.air.put(k, x + c * r, y + size * 0.35, z + s * r, c * v, rnd(0.2, 0.7), s * v, size * 0.45, q, life * rnd(1, 1.5), after + rnd(0, 0.05), 2.8, 0.12, 0, 0.72, 1.25)
    }
  }
  /** the first moment of gunpowder: a ball of white heat that is gone before one has seen it */
  burst(x: number, y: number, z: number, size: number, after = 0) {
    for (let i = 0; i < 4; i++) this.air.put('khoi', x + rnd(-0.2, 0.2) * size, y + rnd(-0.1, 0.3) * size, z + rnd(-0.2, 0.2) * size, 0, 1, 0, size * 0.5, size * rnd(0.9, 1.3), 0.42, after, 2, 0, 5, 1.2)
    this.sp.stamp('sang', 'sao', 'son').at(x, y, z).size(size * 0.5, size * 1.5).roll(rnd(0, 1)).life(0.11, 0.4).after(after).put()
  }
  /** smoke that wells up: `heat` 1 when it is born in fire */
  smoke(n: number, ink: InkName, x: number, y: number, z: number, out: number, up: number, size: number, life = 1.1, after = 0, heat = 0) {
    const m = Math.min(14, this.n(n)), a0 = rnd(0, TAU), k = AIR[ink] ?? 'khoi'
    for (let i = 0; i < m; i++) {
      const a = a0 + (i / m) * TAU + rnd(-0.4, 0.4), v = out * rnd(0.3, 1)
      this.air.put(k, x + Math.cos(a) * size * 0.2, y, z + Math.sin(a) * size * 0.2, Math.cos(a) * v, up * rnd(0.5, 1.2), Math.sin(a) * v, size * 0.45, size * rnd(1, 1.6), life * rnd(0.8, 1.4), after + rnd(0, 0.06), 2.4, k === 'bui' ? 0.1 : 0.55, heat)
    }
  }
  /** breaks the water, or throws it about on land: white spray that goes up and falls back, drops flying farther than it */
  splash(x: number, y: number, z: number, size: number, after = 0) {
    const k = Math.sqrt(size), m = this.n(2 + size * 1.6)
    for (let i = 0; i < m; i++) {
      const a = (i / m) * TAU + rnd(-0.5, 0.5), v = rnd(0.5, 1.7) * k, up = rnd(3.4, 6) * k * (i ? 0.8 : 1.15)
      this.air.put('bot', x + Math.cos(a) * size * 0.15, y + 0.1, z + Math.sin(a) * size * 0.15, Math.cos(a) * v, up, Math.sin(a) * v, size * 0.2, size * rnd(0.5, 0.8), rnd(0.5, 0.75) * Math.sqrt(k), after + rnd(0, 0.04), 1.2, 0, 0, 1, 0.7, 13)
    }
    for (let i = this.n(3 + size * 3); i > 0; i--) {
      const a = rnd(0, TAU), v = rnd(1.2, 3.4) * k
      this.sp.stamp('vat', 'giot', Math.random() < 0.4 ? 'nuoc' : 'bot').at(x, y, z).vel(Math.cos(a) * v, rnd(3.6, 7.4) * k, Math.sin(a) * v).grav(18).size(rnd(0.05, 0.11) * k).streak(0.02).life(rnd(0.5, 0.8), 0.9).after(after).put()
    }
    if (this.wet(x, z)) this.gr.put('gon', x, y, z, { ink: 'net', r0: 0.2, r1: size * 1.9, life: 1.1, after, p: [3] })
  }
  /** A print on the ground by the names of the old press. What lies on water, and what only it can draw, still comes from there. */
  mark(kind: MarkKind | 'gon' | 'no' | 'chay', x: number, y: number, z: number, o: MarkOpts) {
    if (kind === 'gon' || kind === 'no') { this.gr.put(kind, x, y, z, o); return }
    const p = o.p?.[0] ?? 0
    this.zones.mark(kind === 'chay' ? 'sem' : kind, x, y, z, GLOW[o.ink ?? 'vang'] ?? GLOW.vang!, o.r0 ?? 0, o.r1, o.life ?? 0.5, o.after ?? 0, p, o.turn ?? 0)
  }
  dot(x: number, y: number, z: number, r: number, ink: InkName = 'vang', life = 0.4, after = 0) { this.zones.mark('vong', x, y, z, GLOW[ink] ?? GLOW.vang!, r * 0.2, r, life, after, 0.08) }

  /** cold breath along the ground, where the dead are */
  breath(n: number, x: number, y: number, z: number, r: number, size: number, life = 2.2, after = 0) {
    for (let i = this.n(n); i > 0; i--) {
      const a = rnd(0, TAU), q = Math.sqrt(Math.random()) * r
      this.air.put('ma', x + Math.cos(a) * q, y + size * 0.25, z + Math.sin(a) * q, rnd(-0.4, 0.4), rnd(0, 0.25), rnd(-0.4, 0.4), size * 0.5, size * rnd(1, 1.5), life * rnd(0.9, 1.3), after + rnd(0, 0.15), 0.5, 0.05, 0, 1, 1.5)
    }
  }
}
