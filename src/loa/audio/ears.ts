/**
 * What there is to hear around the place the camera looks at: how many men and how near, water, trees, fires, giants.
 * Counted a few times a second from the columns of the rules; music, crowds and birds all read the same numbers.
 */
import { clamp } from '../../core/math.ts'
import { WATER, FOES, isDead, type World } from '../core/types.ts'

/** Where the listener is. `yaw` is that of the camera, so that right stays right when it is turned; 0 when it is left out. */
export interface At { x: number; z: number; yaw?: number }

/** Many of one sort, heard as one. */
export class Crowd {
  n = 0
  /** each counts 1 up close and less with distance */
  sum = 0
  /** -1 left .. 1 right, of the middle of the noise */
  pan = 0
  /** the nearest: how far, where */
  near = 999
  x = 0
  z = 0
  /** 0..1 on a scale of loudness: ten men beside you, or a thousand far off, are both a good half */
  get loud() { return clamp(Math.log2(1 + this.sum) / 7.2) }
  clear() { this.n = 0; this.sum = 0; this.pan = 0; this.near = 999 }
  add(dx: number, dz: number, right: number, x: number, z: number, big: number) {
    const d = Math.sqrt(dx * dx + dz * dz), w = big / (1 + (d * d) / 220)
    this.n++; this.sum += w; this.pan += (w * right) / (d + 9)
    if (d < this.near) { this.near = d; this.x = x; this.z = z }
  }
  close() { if (this.sum > 0) this.pan = clamp((this.pan / this.sum) * 1.1, -0.8, 0.8) }
}

const DEAD = FOES.map(isDead), K = (k: (typeof FOES)[number]) => FOES.indexOf(k)
const KY = K('ky'), XAC_KY = K('xacKy'), GIANT = K('xacKhong'), XE = K('xe'), NEM = K('nem'), BOSS = K('toaDo')

export class Ears {
  readonly living = new Crowd()
  readonly dead = new Crowd()
  readonly horse = new Crowd()
  /** giants that are walking, rams and stone throwers on their wheels */
  readonly giant = new Crowd()
  readonly wheel = new Crowd()
  /** share of the ground about here, 0..1, smoothed: water, wood, bamboo, marsh */
  water = 0
  wood = 0
  bamboo = 0
  marsh = 0
  /** the nearest fire: distance and side */
  fire = 999
  firePan = 0
  /** nearest foe to the heart of the citadel or to the listener; 1 = nobody about */
  calm = 1
  /** foes near the heart, weighed as the music feels them */
  press = 0
  private men = 0
  private land = 0
  private sx = 1
  private sz = 0

  /** how far to the right of the listener a point lies */
  side(dx: number, dz: number) { return dx * this.sx - dz * this.sz }

  update(dt: number, w: World, at: At) {
    const yaw = at.yaw ?? 0
    this.sx = Math.cos(yaw); this.sz = Math.sin(yaw)
    if ((this.men -= dt) <= 0) { this.men = 0.14; this.count(w, at) }
    if ((this.land -= dt) <= 0) { this.land = 0.3; this.look(w, at) }
  }
  /** another game: forget the old one at once */
  reset() { this.men = this.land = 0; for (const c of [this.living, this.dead, this.horse, this.giant, this.wheel]) c.clear(); this.calm = 1; this.press = 0 }

  private count(w: World, at: At) {
    const { living, dead, horse, giant, wheel } = this, f = w.s.foes
    living.clear(); dead.clear(); horse.clear(); giant.clear(); wheel.clear()
    let near = 80, press = 0
    for (let i = 0; i < f.n; i++) {
      const k = f.kind[i], x = f.x[i], z = f.z[i], dx = x - at.x, dz = z - at.z, right = this.side(dx, dz)
      if (DEAD[k]) dead.add(dx, dz, right, x, z, k === GIANT ? 6 : 1); else if (k < GIANT || k >= BOSS) living.add(dx, dz, right, x, z, k >= BOSS ? 4 : 1) // beasts are no crowd of men
      if (f.speed[i] > 0.4) { if (k === KY || k === XAC_KY) horse.add(dx, dz, right, x, z, 1); else if (k === GIANT) giant.add(dx, dz, right, x, z, 1); else if (k === XE || k === NEM) wheel.add(dx, dz, right, x, z, 1) }
      const home = Math.sqrt(x * x + z * z), d = Math.min(Math.sqrt(dx * dx + dz * dz), home + 8)
      if (d < near) near = d
      if (home < 52) press += (k === GIANT || k >= BOSS ? 0.3 : 0.03) * (1 - home / 52)
    }
    // his own horse and those of his friends
    for (const p of [w.s.self, ...w.s.pals]) if (!p.gone && p.mount === 'ngua' && p.speed > 2.5) { const dx = p.x - at.x, dz = p.z - at.z, right = this.side(dx, dz); horse.add(dx, dz, right, p.x, p.z, 2.4); for (const m of w.s.mates) if (m.state === 'theo' && m.order === 'theo' && (m.lead ?? 0) === p.who && m.speed > 2.5) horse.add(m.x - at.x, m.z - at.z, this.side(m.x - at.x, m.z - at.z), m.x, m.z, 1.2) }
    living.close(); dead.close(); horse.close(); giant.close(); wheel.close()
    this.calm = clamp((near - 14) / 34); this.press = press
  }

  private look(w: World, at: At) {
    let water = 0, wood = 0, bamboo = 0, marsh = 0
    for (let i = 0; i < 16; i++) {
      const a = i * 0.785, r = i < 8 ? 9 : 21, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r
      if (w.land.y(x, z) < WATER) water++
      const b = w.land.biomeAt(x, z)
      if (b === 'rung') wood++; else if (b === 'tre') bamboo++; else if (b === 'dam') marsh++
    }
    const go = (a: number, b: number) => a + (b / 16 - a) * 0.35
    this.water = go(this.water, water); this.wood = go(this.wood, wood); this.bamboo = go(this.bamboo, bamboo); this.marsh = go(this.marsh, marsh)
    // the heart burns day and night, the others only while they have something to burn
    let best = 999
    for (const b of w.s.works) {
      if (b.ruined || !(b.kind === 'loi' || ((b.kind === 'thieu' || b.kind === 'hoDau') && b.t > 0))) continue
      const dx = b.x - at.x, dz = b.z - at.z, d = Math.sqrt(dx * dx + dz * dz)
      if (d < best) { best = d; this.firePan = clamp(this.side(dx, dz) / 24, -0.7, 0.7) }
    }
    this.fire = best
  }
}
