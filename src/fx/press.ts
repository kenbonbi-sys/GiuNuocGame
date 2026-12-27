/**
 * The printing press: owns the pools and gives the recipes their common moves (throw chips, raise a
 * flame, break water...). Recipes never touch buffers, they only ask the press for prints.
 */
import type { Stage, Lamp } from '../render/stage.ts'
import type { Enemy } from '../core/types.ts'
import { U } from '../render/uber.ts'
import { TAU } from '../core/math.ts'
import { Sprites } from './sprites.ts'
import { Ground } from './ground.ts'
import { Shots } from './shots.ts'
import { Numbers } from './numbers.ts'
import type { Shape } from './plates.ts'
import type { InkName } from './inks.ts'

export type Rgb = [number, number, number]
export const WARM: Rgb = [1, 0.62, 0.24], RED: Rgb = [1, 0.3, 0.14], COLD: Rgb = [0.3, 0.95, 0.82]

export const rnd = (a: number, b: number) => a + (b - a) * Math.random()
export const pick = <T>(a: readonly T[]): T => a[(Math.random() * a.length) | 0]

interface Glow { lamp: Lamp; born: number; life: number; power: number }
interface Cue { at: number; shake: number; flash: number; color: Rgb; seconds: number }
const GLOWS = 14, LIT = 5

export class Press {
  quality = 1
  shake = 0
  readonly sp: Sprites
  readonly gr: Ground
  readonly sh: Shots
  readonly num: Numbers
  /** who is on the board now, for the counters */
  foes: readonly Enemy[] = []
  /** the patch of ground the camera shows: what falls outside is not worth printing */
  readonly look = { x: 0, z: 0, r: 30 }
  private glows: Glow[] = Array.from({ length: GLOWS }, () => ({ lamp: { x: 0, y: 0, z: 0, r: 1, color: WARM, power: 0 }, born: 0, life: 0, power: 0 }))
  private glowAt = 0
  private cues: Cue[] = Array.from({ length: 24 }, () => ({ at: 0, shake: 0, flash: 0, color: WARM, seconds: 0 }))
  private cueAt = 0

  constructor(readonly stage: Stage, readonly ground: (x: number, z: number) => number) {
    this.sp = new Sprites(stage); this.gr = new Ground(stage); this.sh = new Shots(stage); this.num = new Numbers(stage)
    stage.fx.add(this.gr.mesh, this.sp.mesh, this.sh.mesh, this.num.mesh)
  }

  get now() { return U.uTime.value }
  /** what you would stand or float on */
  top(x: number, z: number) { return Math.max(this.ground(x, z), U.uWaterY.value) }
  sees(x: number, z: number) { return Math.hypot(x - this.look.x, z - this.look.z) < this.look.r }
  /** 0 day .. 1 night at a spot, as the shaders see it */
  dark(x: number, z: number) { const f = U.uFront.value, o = U.uFrontAt.value; return Math.hypot(x - o.x, z - o.y) < f.x ? f.y : f.z }
  wet(x: number, z: number) { return this.ground(x, z) < U.uWaterY.value - 0.05 }
  /** how many of `n` to print at this quality; odd parts are drawn by lot */
  n(n: number) { return Math.floor(n * (0.35 + 0.65 * this.quality) + Math.random()) }

  /** count a blow: on everyone inside a blast, or on whoever stands nearest */
  hurt(x: number, y: number, z: number, r: number, dmg: number, crit: boolean, mine = false, foe = -1) {
    if (dmg <= 0) return
    if (foe >= 0) { this.num.add(foe, x, y, z, dmg, crit, mine); return }
    let near: Enemy | null = null, best = 2.2
    for (const e of this.foes) {
      const d = Math.hypot(e.x - x, e.z - z)
      if (r > 0) { if (d < r + 0.4) this.num.add(e.id, e.x, e.y + 0.6, e.z, dmg, crit, mine) }
      else if (d < best) { best = d; near = e }
    }
    if (r <= 0) this.num.add(near ? near.id : -1, x, y, z, dmg, crit, mine)
  }

  // ---- light, shake, flash

  glow(x: number, y: number, z: number, r: number, power: number, life: number, color: Rgb = WARM, after = 0) {
    const g = this.glows[this.glowAt = (this.glowAt + 1) % GLOWS]
    g.lamp.x = x; g.lamp.y = y; g.lamp.z = z; g.lamp.r = r; g.lamp.color = color
    g.power = power; g.born = this.now + after; g.life = life
  }
  jolt(a: number, after = 0) {
    if (after <= 0) this.shake = Math.max(this.shake, a)
    else this.cue(after, a, 0, WARM, 0)
  }
  flash(a: number, color: Rgb, seconds: number, after = 0) {
    if (after <= 0) this.stage.hit(a, color, seconds)
    else this.cue(after, 0, a, color, seconds)
  }
  private cue(after: number, shake: number, flash: number, color: Rgb, seconds: number) {
    const c = this.cues[this.cueAt = (this.cueAt + 1) % this.cues.length]
    c.at = this.now + after; c.shake = shake; c.flash = flash; c.color = color; c.seconds = seconds
  }

  /** Once per frame, after all recipes have run. */
  update() {
    const t = this.now
    for (const c of this.cues) {
      if (!c.at || t < c.at) continue
      c.at = 0
      if (c.shake) this.jolt(c.shake)
      if (c.flash) this.stage.hit(c.flash, c.color, c.seconds)
    }
    // only a few lamp slots exist for the whole scene: the strongest win
    let lit = 0
    for (const g of this.glows) {
      const k = (t - g.born) / g.life
      g.lamp.power = k >= 0 && k < 1 ? g.power * (1 - k) * (1 - k) : 0
    }
    for (let i = 0; i < LIT; i++) {
      let best: Glow | null = null
      for (const g of this.glows) if (g.lamp.power > 0.03 && (!best || g.lamp.power > best.lamp.power) && !this.stage.sparks.includes(g.lamp)) best = g
      if (!best) break
      this.stage.sparks.push(best.lamp); lit++
    }
    this.sp.flush(); this.gr.flush(); this.sh.flush()
    this.num.update(this.foes)
    return lit
  }

  clear() {
    this.sp.clear(); this.gr.clear(); this.sh.clear(); this.num.clear()
    for (const g of this.glows) g.life = 0
    for (const c of this.cues) c.at = 0
    this.shake = 0
  }

  // ---- common moves

  /** solid bits thrown out of a point; they turn in the air, bounce once and lie still */
  chips(n: number, shapes: readonly Shape[], ink: InkName, x: number, y: number, z: number, out: number, up: number, size: number, life = 0.9, after = 0) {
    for (let i = this.n(n); i > 0; i--) {
      const a = rnd(0, TAU), v = out * rnd(0.35, 1), s = size * rnd(0.6, 1.25), fx = x + Math.cos(a) * v * 0.5, fz = z + Math.sin(a) * v * 0.5
      this.sp.stamp('vat', pick(shapes), ink).at(x, y, z).vel(Math.cos(a) * v, up * rnd(0.5, 1), Math.sin(a) * v)
        .size(s).grav(22).drag(0.8).tumble(rnd(-14, 14), this.top(fx, fz) + 0.05).life(life * rnd(0.8, 1.2), 0.75).after(after).put()
    }
  }

  /** slivers of light */
  slivers(n: number, ink: InkName, x: number, y: number, z: number, speed: number, size: number, life = 0.3, up = 0.35, after = 0) {
    for (let i = this.n(n); i > 0; i--) {
      const a = rnd(0, TAU), e = rnd(-0.3, 1) + up, v = speed * rnd(0.45, 1), c = Math.cos(e)
      this.sp.stamp('sang', 'manh', ink).at(x, y, z).vel(Math.cos(a) * c * v, Math.sin(e) * v, Math.sin(a) * c * v)
        .size(size * rnd(0.7, 1.2)).grav(9).drag(3.5).streak(0.06).wide(0.8).life(life * rnd(0.7, 1.2), -0.35).after(after).put()
    }
  }

  /** one tongue of flame, printed as its three tones so that neighbours melt into one fire */
  tongue(x: number, y: number, z: number, vx: number, vy: number, vz: number, s0: number, s1: number, life: number, after = 0, planted = false) {
    const sh = pick(['luaA', 'luaB', 'luaC'] as const), r = rnd(-0.35, 0.35), w = Math.random() < 0.5 ? -1 : 1
    for (const [layer, ink, k, e] of FIRE) {
      const p = this.sp.stamp(layer, sh, ink).at(x, y, z).vel(vx, vy, vz).size(s0 * k, s1 * k).drag(3.2).grav(-2).wide(w).life(life * e, 0.38).after(after)
      if (planted) p.roll(r).foot(0.7)
      else p.streak()
      p.put()
    }
  }

  /** ball of fire: tongues thrown outward and up */
  fire(n: number, x: number, y: number, z: number, out: number, up: number, size: number, life = 0.45, after = 0) {
    const m = this.n(n), a0 = rnd(0, TAU)
    for (let i = 0; i < m; i++) {
      const a = a0 + (i / m) * TAU + rnd(-0.3, 0.3), v = out * rnd(0.6, 1)
      this.tongue(x, y, z, Math.cos(a) * v, up * rnd(0.4, 1), Math.sin(a) * v, size * 0.35, size * rnd(0.8, 1.2), life * rnd(0.75, 1.1), after + rnd(0, 0.04))
    }
  }

  smoke(n: number, ink: InkName, x: number, y: number, z: number, out: number, up: number, size: number, life = 1.1, after = 0) {
    const m = this.n(n), a0 = rnd(0, TAU)
    for (let i = 0; i < m; i++) {
      const a = a0 + (i / m) * TAU + rnd(-0.4, 0.4), v = out * rnd(0.5, 1)
      this.sp.stamp('khoi', pick(['khoiA', 'khoiB', 'khoiC'] as const), ink).at(x + Math.cos(a) * size * 0.2, y, z + Math.sin(a) * size * 0.2).vel(Math.cos(a) * v, up * rnd(0.5, 1.2), Math.sin(a) * v)
        .size(size * 0.35, size * rnd(0.8, 1.25)).drag(2.6).roll(rnd(-0.5, 0.5), rnd(-0.5, 0.5)).wide(Math.random() < 0.5 ? -1 : 1).life(life * rnd(0.7, 1.15), 0.3).after(after + rnd(0, 0.06)).put()
    }
  }

  /** ring of low dust rolling away along the ground */
  dust(n: number, x: number, y: number, z: number, r: number, speed: number, size: number, life = 0.8, ink: InkName = 'bui', after = 0) {
    const m = this.n(n), a0 = rnd(0, TAU)
    for (let i = 0; i < m; i++) {
      const a = a0 + (i / m) * TAU + rnd(-0.15, 0.15), v = speed * rnd(0.6, 1.1), c = Math.cos(a), s = Math.sin(a)
      this.sp.stamp('khoi', Math.random() < 0.7 ? 'bui' : 'khoiB', ink).at(x + c * r, y + size * 0.3, z + s * r).vel(c * v, rnd(0.3, 0.9), s * v)
        .size(size * 0.4, size * rnd(0.8, 1.2)).drag(2.8).wide(c < 0 ? -1 : 1).life(life * rnd(0.8, 1.2), 0.3).after(after + rnd(0, 0.05)).put()
    }
  }

  /** breaks the water: a crown, drops, rings running out */
  splash(x: number, y: number, z: number, size: number, after = 0) {
    const s = this.sp
    s.stamp('vat', 'toe', 'nuoc').at(x, y - 0.1, z).size(size * 0.35, size).foot(0.8).wide(1.15).life(0.42, 0.45).after(after).put()
    if (size > 1.2) s.stamp('vat', 'toe', 'bot').at(x, y - 0.1, z + 0.1).size(size * 0.2, size * 0.62).foot(0.8).wide(-1.3).life(0.36, 0.4).after(after + 0.05).put()
    for (let i = this.n(3 + size * 3); i > 0; i--) {
      const a = rnd(0, TAU), v = rnd(1.2, 3.4) * Math.sqrt(size), q = Math.random() < 0.6 ? 'nuoc' as const : 'bot' as const
      s.stamp('vat', 'giot', q).at(x, y, z).vel(Math.cos(a) * v, rnd(4, 8) * Math.sqrt(size), Math.sin(a) * v).grav(20).size(rnd(0.10, 0.2) * Math.sqrt(size)).streak().life(rnd(0.5, 0.8), 0.9).after(after).put()
    }
    this.gr.put('gon', x, y, z, { ink: 'net', r0: 0.2, r1: size * 1.9, life: 1.1, after, p: [3] })
  }

  /** the ringed dot of the drum, struck flat on the ground */
  dot(x: number, y: number, z: number, r: number, ink: InkName = 'vang', life = 0.4, after = 0) {
    this.gr.put('cham', x, y, z, { ink, r0: r * 0.2, r1: r, life, after, p: [Math.max(0.05, r * 0.07)] })
  }
  /** shock ring with saw teeth */
  shock(x: number, y: number, z: number, r: number, ink: InkName = 'son', life = 0.45, after = 0) {
    this.gr.put('vong', x, y, z, { ink, r0: r * 0.12, r1: r, life, after, p: [0.06 + r * 0.025, Math.round(10 + r * 3.2), 0.18 + r * 0.07] })
  }
}

const FIRE = [['ngoai', 'luaNgoai', 1, 1], ['giua', 'luaGiua', 0.72, 0.9], ['trong', 'luaTrong', 0.42, 0.72]] as const
