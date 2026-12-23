/**
 * The opening film, played by the game itself while Nam quốc sơn hà is read.
 *
 * How it is told:
 *   - It begins in the dark with a man's back. He walks out of the black against a rising sun; the eye goes down to his
 *     hand, and the hand becomes work: bamboo, stone, bronze, one stroke going on through three places.
 *   - Every shot has one picture in it that fills most of the frame: a back, a hand, a tower, a face, a drum, a god's sign.
 *   - A shot gives way in the middle of a movement, or melts into the next; a hard cut is kept for a blow.
 *   - The day is slow and grows; before the great drum everything holds its breath; the night is fast; then light.
 * The four lines in the old tongue belong to the day, the drum falls in the pause between, the four lines of today belong
 * to the night, and the last stroke of the gong is the last blow. Times are seconds of the reading (audio/rec/poem.json).
 */
import poem from '../audio/rec/poem.json'
import { ENEMY } from '../core/data.ts'
import { clamp, damp, lerp, smooth } from '../core/math.ts'
import type { EnemyKind } from '../core/types.ts'
import type { Sim } from '../sim/sim.ts'
import type { Pose, View } from '../view/view.ts'

interface Cut {
  /** when it begins */
  at: number
  /** seconds in which the scene before melts into this one; none = a cut on the movement */
  melt?: number
  /** a flash of light to come in through */
  flash?: number
  set?(f: Film): void
  /** every frame; `t` seconds into the cut */
  run?(f: Film, t: number): void
  /** the camera */
  eye(f: Film, t: number): Partial<Pose>
}
const HIT = poem.hit, L = poem.lines, DRUM = (L[3][1] + L[4][0]) / 2 - 0.35

export class Film {
  readonly sim: Sim
  /** how fast the world goes: a great blow is worth looking at */
  pace = 1
  /** how much of the last scene still shows, and the flash, 0..1 */
  mix = 0
  flash = 0
  /** the next frame may be the first of a scene that rises through this one: keep the picture */
  melts = false
  private view: View
  private n = -1
  private t = 0
  private done = new Set<string>()
  /** a camera left standing where it was */
  still: Pose | null = null

  constructor(sim: Sim, view: View) {
    this.sim = sim; this.view = view
    const h = sim.s.hero
    h.weapon = 'lienChau'; sim.s.dayLeft = Infinity
    // the tower before the drum stands in the way of its great moment
    sim.sell(2); sim.drain()
    // the villagers have the day off: they walk into the picture
    sim.s.villagers.length = 0; sim.countPeople = () => {}
    view.setShot('phim'); view.fx.numbers = false
    this.go(0)
  }

  // ---- directing

  get h() { return this.sim.s.hero }
  /** once per cut, `after` seconds into it */
  once(id: string, t: number, after: number, f: () => void) { if (t >= after && !this.done.has(id)) { this.done.add(id); f() } }
  put(x: number, z: number, face: number) { Object.assign(this.h, { x, z, face, y: this.sim.groundY(this.sim.tileAt(x, z)), sinceShot: 9 }) }
  /** the hero walks toward a point; true once there */
  walk(x: number, z: number, speed = 0.7, near = 0.4) {
    const h = this.h, dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz), k = d > near ? speed : 0
    this.sim.input.mx = (dx / (d || 1)) * k; this.sim.input.mz = (dz / (d || 1)) * k
    return !k
  }
  rest() { this.sim.input.mx = this.sim.input.mz = 0 }
  foes(kind: EnemyKind, n: number, x: number, z: number, wide: number, deep: number) {
    for (let i = 0; i < n; i++) this.sim.spawn(kind, 0, { x: x + this.sim.rng.range(-wide, wide), z: z + this.sim.rng.range(-deep, deep) })
  }
  /** a point in the hero's own space: to his left, up, ahead */
  of(side: number, up: number, ahead: number) {
    const h = this.h, s = Math.sin(h.face), c = Math.cos(h.face)
    return { x: h.x + c * side + s * ahead, y: h.y + up, z: h.z - s * side + c * ahead }
  }
  /** the same stroke in another place: hero, clump and camera always stand to each other in the same way */
  work(tile: number, side: number) {
    const s = this.sim.s, all = s.nodes.filter(q => q.tile === tile), n = all.reduce((a, b) => (Math.hypot(b.x, b.z) * side < Math.hypot(a.x, a.z) * side ? b : a))
    const out = Math.atan2(n.x, n.z)
    n.left = n.max
    // he stands inland of it and works outward
    this.put(n.x - Math.sin(out) * 1.75, n.z - Math.cos(out) * 1.75, out)
    this.sim.task = -1; this.sim.harvest(); this.sim.gatherT = 0.3
  }

  private go(i: number) {
    this.n = i; this.still = null; this.done.clear(); this.pace = 1; this.rest()
    CUTS[i].set?.(this)
  }

  /** before the rules move; `t` is the second of the reading */
  update(t: number, dt: number) {
    this.t = Math.max(t, 0)
    while (this.n + 1 < CUTS.length && this.t >= CUTS[this.n + 1].at) this.go(this.n + 1)
    const s = this.sim.s, c = CUTS[this.n], u = this.t - c.at, next = CUTS[this.n + 1]
    this.mix = c.melt ? 1 - smooth(0, c.melt, u) : 0
    this.flash = c.flash ? c.flash * (1 - smooth(0, 0.28, u)) : 0
    this.melts = !!next?.melt && this.t + Math.max(dt, 0.02) * 2.2 >= next.at
    // nobody is hurt on a film set
    s.drumHp = s.drumMax; s.hero.hp = s.hero.maxHp; s.hero.down = 0; s.linh = s.linhMax
    this.sim.input.hasAim = false
    c.run?.(this, u)
    const h = this.h, p: Pose = { x: h.x, y: h.y + 2.2, z: h.z, dist: 12, pitch: 0.1, yaw: 0, fov: 38, ...c.eye(this, u) }
    // the hand that holds the camera
    p.yaw += Math.sin(this.t * 1.1) * 0.008; p.pitch += Math.sin(this.t * 0.83 + 1) * 0.004
    // an upright phone sees a narrow strip: stand further back
    p.dist *= clamp(1.2 / (innerWidth / innerHeight), 1, 1.55)
    this.view.film = p
  }
}

/** Where the last wide shot has its camera; the blow before it draws back into this. */
const over = (t: number): Pose => {
  const out = smooth(3.4, 6.4, t)
  return { x: -2.5 + out * 2.5, y: 5 + out * 2, z: 21 - out * 19, dist: 31 - t * 1.1 + out * 46, pitch: 0.27 + out * 0.32, yaw: -0.5 + t * 0.05, fov: 42 - out * 8 }
}
const between = (a: Pose, b: Pose, k: number): Pose => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), dist: lerp(a.dist, b.dist, k), pitch: lerp(a.pitch, b.pitch, k), yaw: lerp(a.yaw, b.yaw, k), fov: lerp(a.fov, b.fov, k) })
/** close on the axe and what it falls on, from the hero's right, a little ahead of him */
const strokes = (f: Film, t: number): Partial<Pose> => ({ ...f.of(-0.15, 1.25, 0.95), dist: 6.4 - t * 0.35, pitch: 0.13, yaw: f.h.face - 1.18 + t * 0.05, fov: 36 })

const CUTS: Cut[] = [
  { // black. It is a man's back; he walks out of it toward the sun, and then the eye finds his hand
    at: 0,
    set: f => { f.put(-1.9, 12.8, Math.PI) },
    run: (f, t) => { if (t < 0.7) f.rest(); else f.walk(-1.9, 5.0, 0.165) },
    eye: (f, t) => {
      const h = f.h, k = smooth(3.9, 5.7, t)
      const back: Pose = { x: h.x + 0.1, y: h.y + 2.35, z: h.z, dist: 4.3 + smooth(0.6, 4.6, t) * 4.6, pitch: -0.075, yaw: 0.05, fov: 36 }
      // round his right side and down to the fist with the axe in it
      const q = f.of(-0.62, 1.12, 0.3), hand: Pose = { ...q, dist: 3.3, pitch: 0.1, yaw: 0.05 + 2.2 + (t - 5.7) * 0.1, fov: 36 }
      const land = smooth(2.2, 5.2, t), sky = smooth(0.45, 3.0, t), him = smooth(3.0, 5.6, t)
      return { ...between(back, hand, k), sun: { x: h.x, y: h.y + 3.0, z: h.z, r: 0.11 + sky * 0.055 }, light: [land * land, him, sky] }
    },
  },
  { // the hand strikes: bamboo
    at: L[0][1] - 0.02,
    set: f => f.work(23, 1),
    run: f => f.rest(),
    eye: strokes,
  },
  { // the same stroke: stone
    at: L[1][0] + 0.72,
    set: f => f.work(8, 1),
    run: f => f.rest(),
    eye: (f, t) => strokes(f, t + 0.6),
  },
  { // the same stroke: bronze
    at: L[1][0] + 1.98,
    set: f => f.work(39, 1),
    run: f => f.rest(),
    eye: (f, t) => strokes(f, t + 1.2),
  },
  { // and from it a tower stands up, as high as the picture
    at: L[1][1] - 0.62, melt: 0.6,
    set: f => f.put(9.0, 20.6, 1.75),
    run: (f, t) => { f.rest(); f.once('dung', t, 0.5, () => { f.sim.place(20, 'choiNo', 3) }) },
    eye: (_, t) => ({ x: 14.0, y: 6.1 + smooth(0.5, 2.4, t) * 0.8, z: 16.7, dist: 13.4 - t * 0.55, pitch: 0.03, yaw: -0.62 + t * 0.1, fov: 44 }),
  },
  { // who he is: the sun behind his head
    at: L[2][0] + 1.25, melt: 0.7,
    set: f => f.put(-1.2, 6.3, -0.05),
    run: f => f.rest(),
    eye: (f, t) => {
      const h = f.h
      // the light leaves the land first
      return { x: h.x + 0.05, y: h.y + 2.55, z: h.z, dist: 6.9 - t * 0.38, pitch: -0.03, yaw: -0.3 + t * 0.06, fov: 38, sun: { x: h.x, y: h.y + 3.35, z: h.z, r: 0.19 }, light: [1 - 0.35 * smooth(0.9, 2.6, t), 1, 1 - 0.12 * smooth(1, 2.6, t)] }
    },
  },
  { // stakes come up out of the river bed
    at: L[2][1] + 0.35, melt: 0.55,
    set: f => f.put(1.4, 23.4, -2.6),
    run: (f, t) => { f.rest(); f.once('mot', t, 0.42, () => { f.sim.place(38, 'baiCoc', 3) }); f.once('hai', t, 1.25, () => { f.sim.place(58, 'baiCoc', 3) }) },
    eye: (_, t) => ({ x: -3.3 + t * 0.3, y: 1.55, z: 28.6, dist: 7.8 + smooth(1.0, 1.9, t) * 3.6, pitch: 0.12, yaw: 0.42 - t * 0.07, fov: 42 }),
  },
  { // the drum, from above: it fills everything. A breath. The blow, and night runs out of it
    at: DRUM - 1.0, melt: 0.45,
    set: f => f.put(0.1, 4.2, Math.PI),
    run: (f, t) => { f.walk(0, 3.0, 0.12); f.once('trong', t, 1.0, () => { f.sim.strike() }) },
    eye: (f, t) => {
      const y = f.sim.groundY(0), near: Pose = { x: 0, y: y + 2.7, z: 0.55, dist: 7.7 - t * 0.55, pitch: 0.7, yaw: 0.16, fov: 38 }
      const far: Pose = { x: 0, y: y + 1.5, z: 1.5, dist: 31, pitch: 0.53, yaw: 0.1, fov: 40 }
      return between(near, far, smooth(1.03, 2.7, t))
    },
  },
  { // out of the black water: they come straight at us
    at: L[4][0] + 1.0, melt: 0.5,
    set: f => {
      f.sim.rehearse(7)
      f.put(3.4, 17.6, 0)
      f.foes('tom', 20, -3.2, 28.4, 3.3, 1.9); f.foes('cua', 4, -3.2, 29.4, 2.6, 1); f.foes('tom', 16, -3.4, 34, 4, 2.4)
    },
    run: f => f.rest(),
    eye: (_, t) => ({ x: -3.2, y: 3.9, z: 26.6 - t * 1.5, dist: 4.6, pitch: 0.2, yaw: Math.PI + 0.12 - t * 0.06, fov: 42, light: [1.45, 1.2, 1.2] }),
  },
  { // he raises the bow in our face
    at: L[4][1] - 0.32,
    set: f => { f.put(3.4, 17.6, -0.12); f.foes('tom', 3, 2.6, 26.5, 0.5, 0.5) },
    run: (f, t) => { f.rest(); f.pace = t > 0.12 ? 0.62 : 1 },
    eye: (f, t) => ({ ...f.of(0.05, 2.15, 0.2), dist: 5.9 - t * 0.5, pitch: -0.02, yaw: f.h.face + 0.42 - t * 0.12, fov: 38, light: [1, 1.15, 1] }),
  },
  { // the mountain rises: it is the picture
    at: L[5][0] + 0.12, flash: 0.75,
    set: f => { f.sim.rehearse(8); f.foes('tom', 12, -2.6, 22.6, 2.8, 2.4); f.foes('cua', 3, -2.6, 24, 2, 2); f.foes('tom', 10, -3.4, 33, 4, 3); f.put(2.4, 15.6, -0.6) },
    run: (f, t) => { f.rest(); f.once('nui', t, 0.1, () => f.sim.cast('nui', -2.5, 22.4)) },
    eye: (_, t) => ({ x: -2.5, y: 6.9 + smooth(0.1, 1, t) * 0.5, z: 22.4, dist: 14.4 - t * 0.5, pitch: 0.12, yaw: -0.72 + t * 0.12, fov: 42 }),
  },
  { // the golden turtle covers the sky
    at: L[5][0] + 1.5, melt: 0.3,
    set: f => f.sim.cast('no', -3.2, 28.5),
    run: f => f.rest(),
    eye: (f, t) => {
      const y = Math.max(f.sim.groundY(38), f.sim.waterY()), down = smooth(1.15, 1.9, t)
      return { x: -3.2, y: y + 9.6 - down * 6.4, z: 28.5, dist: 10.6 + down * 5, pitch: -0.42 + down * 0.6, yaw: -0.35 + t * 0.12, fov: 48, sun: { x: -3.2, y: y + 10.6, z: 28.5, r: 0.24 } }
    },
  },
  { // the iron horse, straight into the lens
    at: L[6][0] - 0.12, flash: 0.35,
    set: f => { f.put(-15.4, -16.9, 1.9); f.foes('tom', 13, -9.6, -19.4, 2.8, 1.5) },
    run: (f, t) => { f.once('lao', t, 0.22, () => f.sim.dash(0.945, -0.33)); f.pace = t > 0.24 && t < 2.7 ? 0.28 : 1 },
    eye: (f, t) => {
      // the camera stands on the road and waits
      const h = f.h, dx = -4.2 - h.x, dz = -20.5 - h.z, d = Math.hypot(dx, dz)
      if (d > 4.6 || !f.still) f.still = { x: h.x, y: h.y + 1.9, z: h.z, dist: d, pitch: 0.03, yaw: Math.atan2(dx, dz) + 0.16, fov: 42, light: [1, 1.1, 1] }
      // once he is upon it, it does not turn after him: he goes through the picture
      return { ...f.still }
    },
  },
  { // the chains of the drum close, the two faces fill the frame, and on the last word they burst
    at: HIT - 3.55, melt: 0.35,
    set: f => {
      f.put(-1.4, 12.6, 0)
      f.foes('tom', 18, -2.5, 24, 4.6, 4); f.foes('cua', 4, -2.5, 25, 3.5, 3); f.foes('thuongLuong', 1, -2.5, 26, 1, 1)
      f.sim.cast('xich', -2.5, 23.5)
    },
    run: (f, t) => {
      f.rest()
      f.pace = t > 3.5 && t < 4.4 ? 0.4 : 1
      // then it is over, and light runs back over the island
      f.once('sang', t, 4.15, () => { for (const e of [...f.sim.foes]) if (ENEMY[e.kind].linh < 40) f.sim.kill(e, false); f.sim.dawn() })
    },
    eye: (f, t) => {
      // as the drums roll together the camera goes in with them, so that they fill the picture all the way
      const y = Math.max(f.sim.groundY(22), f.sim.waterY()) + 3.3, k = smooth(0.1, 3.3, t)
      const near: Pose = { x: -2.5, y, z: 23.5, dist: lerp(19.5, 11.6, k), pitch: 0.1, yaw: -0.02 + t * 0.012, fov: 42 }
      return between(near, over(t), smooth(3.5, 5.1, t))
    },
  },
]
