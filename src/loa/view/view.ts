/** Turns the state of Loa Thành into the picture. Reads the state every frame and never changes it. */
import { DAY, grown } from '../core/life.ts'
import * as THREE from 'three'
import { Rig, Stage, type Lamp } from '../../render/stage.ts'
import { LITE, MAX_LIGHTS, U } from '../../render/uber.ts'
import { Sight } from '../../render/sight.ts'
import { clamp, damp, lerp, smooth } from '../../core/math.ts'
import type { Quality } from '../../view/view.ts'
import { DAYS, LENGTH, WORK } from '../core/data.ts'
import { HALF, WATER, type Ev, type HeroId, type Phase, type Plan, type Work, type World } from '../core/types.ts'
import { LoaFx } from '../fx/fx.ts'
import { Ground, sunSpan } from './ground.ts'
import { Beat, Cover, Crowd } from './crowd.ts'
import { Men } from './troops.ts'
import { People } from './people.ts'
import { Wilds } from './wilds.ts'
import { Works } from './works.ts'
import { Fires } from '../fx/blaze.ts'
import { LAND, fortNear } from '../sim/forts.ts'
import type { Shot, ViewApi } from './types.ts'

const { sin, cos, max, min, hypot, atan2 } = Math

/** Radius of the wave of night t seconds after it leaves the fire: two seconds across the citadel, then off over the land. */
export const frontAt = (t: number) => (t < 2 ? 22 * t : 44 * Math.exp(0.5 * (t - 2) + 0.55 * (t - 2) ** 2))
/** the usual distance of the camera, and how it stands: close by, as usual, far off */
const FAR = 62, LOW = 0.62, USUAL = 0.92, HIGH = 1.08

export class View implements ViewApi {
  readonly stage: Stage
  readonly rig: Rig
  readonly fx: LoaFx
  readonly ground: Ground
  readonly crowd: Crowd
  readonly people: People
  readonly men: Men
  w: World
  shot: Shot = 'tua'
  night = 0
  shakes = true
  zoom = 1
  turn = 0
  plan: Plan | null = null
  opened = -1
  talking: HeroId | null = null
  private works: Works
  private wilds: Wilds
  private beat = new Beat()
  private time = 0
  private shotT = 0
  /** the fire leaps when it is struck and when somebody comes home */
  private jolt = 0
  /** he has ridden somewhere: the eye is there at once */
  private leap = false
  /** a little farther off when he goes fast */
  private ride = 1
  private look_ = { x: 0, z: 0, sec: 0, all: 1 }
  private phase: Phase | null = null
  /** how dark it was when this hour began */
  private before = 0
  private lit: Lamp[] = []
  private litD = new Float32Array(MAX_LIGHTS + 2)
  private near: Lamp[] = Array.from({ length: 3 }, () => ({ x: 0, y: 0, z: 0, r: 15, color: [1, 0.6, 0.25] as [number, number, number], power: 0.6 }))
  private step = 0
  /** how far out the citadel reaches, for the shots of the whole of it */
  private span = 24
  private fxAt = { x: 0, z: 0, r: 40 }

  constructor(canvas: HTMLCanvasElement, w: World) {
    this.w = w
    const stage = (this.stage = new Stage(canvas, LITE ? 1536 : 2048))
    this.rig = new Rig(stage.camera)
    this.ground = new Ground(w.land)
    stage.scene.add(this.ground.mesh)
    this.works = new Works(stage.scene)
    this.wilds = new Wilds(stage.scene)
    this.crowd = new Crowd(stage.scene)
    this.people = new People(stage.scene)
    this.men = new Men(stage.scene)
    this.fx = new LoaFx(stage, (x, z) => this.w.land.y(x, z))
    U.uWaterY.value = WATER
    this.reset(w)
    this.resize()
  }

  reset(w: World) {
    this.w = w
    this.ground.load(w.land, w.s.self.x, w.s.self.z)
    this.stage.setShore(this.ground.shoreTex, 0, 0, this.ground.shoreSide, this.ground.shoreMax)
    this.fx.clear(); this.crowd.clear(); this.people.clear(); this.men.clear(); this.works.clear(); this.beat.forget()
    this.wilds.load(w)
    this.phase = null; this.jolt = this.look_.sec = 0
    this.plan = null; this.opened = -1; this.talking = null
    this.built(true)
  }

  /** the title begins where the picture was taken that stands in for it while the game gets ready */
  begin() { this.time = 0; this.setShot('tua', true) }
  setShot(shot: Shot, snap = false) {
    if (shot !== this.shot) { this.shot = shot; this.shotT = 0 }
    if (snap) { this.people.track(this.w, this.beat); this.aim(0, true) }
  }
  glance(x: number, z: number, sec: number) {
    // out in the country the citadel is too far to look over at: the eye would cross half the land and back
    const h = this.w.s.self
    if (hypot(h.x, h.z) > 150 && hypot(x - h.x, z - h.z) > 90) return
    Object.assign(this.look_, { x, z, sec, all: sec })
  }

  setQuality(q: Quality) {
    const again = this.stage.scale !== q.scale
    this.stage.scale = q.scale; this.stage.shadowEvery = q.shadowEvery; this.fx.quality = q.fx
    this.ground.grass = clamp(q.fx * 1.15)
    if (again) this.resize()
  }
  resize() { this.stage.resize(innerWidth, innerHeight) }

  on(e: Ev) {
    this.fx.on(e); this.wilds.on(e)
    switch (e.t) {
      case 'xacThieu': this.works.feed(e.n); break
      case 'phi': this.leap = true; break
      case 'linhNga': this.men.fell(e); break
      case 'danhNha': if (e.kind === 'loi') this.jolt = min(1, this.jolt + 0.45); break
      case 'gop': this.jolt = min(0.5, this.jolt + 0.1); break
      case 'pha': if (e.phase === 'dem' || e.phase === 'rangDong') this.jolt = 1; break
      case 'trung': if (e.r > 1 && (e.kind === 'phao' || e.kind === 'sung' || e.kind === 'lua')) this.ground.scorch(e.x, e.z, min(5, e.r * 0.85), 0.75); break
      case 'sapNha': this.ground.scorch(e.x, e.z, WORK[e.kind].w * 0.9, 0.6); break
      // a look at who has come, unless he has his hands full
      case 'bossDen': if (this.w.army.count(this.w.s.self.x, this.w.s.self.z, 16) < 4) this.glance(e.x, e.z, 3); break
    }
  }

  *build() {
    yield* this.works.build()
    yield* this.wilds.build()
    yield* this.people.build()
    yield* this.men.build()
    yield* this.crowd.build()
  }

  update(dt: number, real = dt) {
    const { w, stage, rig, ground } = this, s = w.s
    this.time += dt; this.shotT += real
    this.beat.tick(s.time, dt)
    this.sky(dt)
    this.built(false)
    this.jolt = max(0, this.jolt - dt * 2.2)

    // first the camera, then only what it can see
    this.people.track(w, this.beat)
    this.aim(real)
    rig.apply(real)
    Sight.look(stage.camera)
    const h = cos(rig.pitch) * rig.dist, ax = rig.x, az = rig.z, k = rig.dist / FAR
    ground.near(ax, az, k, this.time, this.shot === 'tua'); ground.see(this.shot === 'tua')
    U.uShoreAt.value.set(ground.mid.x, ground.mid.y, 1)
    stage.mirror = ground.water
    // the picture reaches farther behind the point it looks at than before it
    stage.sunAt.x = ax - sin(rig.yaw) * h * 0.08; stage.sunAt.z = az - cos(rig.yaw) * h * 0.08; stage.sunAt.span = sunSpan(rig.dist)
    U.uLampAt.value.set(ax, az)
    Cover.set(this.shot === 'choi' && s.self.down <= 0, this.people.x, this.people.y, this.people.z, rig.yaw, rig.pitch)
    const p = this.shot === 'choi' ? this.plan : null
    ground.plan(p, p && !p.from ? w.grid.cover(p.kind, p.x, p.z, p.turn).cells : p ? this.works.line(w, p) : null)

    Fires.begin()
    this.works.opened = this.opened
    this.works.sync(w, dt, this.time, p)
    this.wilds.sync(w, dt, this.time, ax, az, rig.dist)
    this.people.sync(w, this.beat, dt, this.time, this.night, this.shot !== 'tua')
    const fine = (stage.renderer.domElement.height * stage.scale) / (2 * Math.tan((rig.fov * Math.PI) / 360) * rig.dist)
    this.men.sync(w, this.beat, dt, this.time, ax, az, fine)
    this.crowd.sync(w, this.beat, dt, this.time, ax, az, fine, this.night)
    if (this.beat.n) this.feet()
    this.lamps()
    this.reach(p)

    this.fxAt.x = ax; this.fxAt.z = az; this.fxAt.r = clamp(rig.dist * 0.6, 24, 64)
    this.fx.update(dt, w, this.fxAt)
    if (this.shakes && this.fx.shake > 0) rig.shake(this.fx.shake)
    this.fx.shake = 0
    stage.render(dt)
  }

  /** something was built or has fallen: the ground wears new ways, soft things give way */
  private built(snap: boolean) {
    const { w } = this
    if (!this.works.changed(w)) return
    this.ground.works(w.s.works, snap); this.wilds.built(w)
    this.span = 18
    for (const b of w.s.works) if (b.kind !== 'don') this.span = max(this.span, hypot(b.x, b.z) + 3)
  }

  /** An army wears its own road, and so do we. A few of them each step are enough. */
  private feet() {
    const { s } = this.w, f = s.foes, g = this.ground
    if (f.n) for (let i = 0; i < 8; i++) { const j = (this.step = (this.step + 97) % f.n); if (f.speed[j] > 0.5) g.tread(f.x[j], f.z[j], 0.012) }
    if (s.self.speed > 1 && s.self.dash <= 0 && s.self.mount !== 'thuyen') g.tread(s.self.x, s.self.z, 0.006)
    for (const v of s.folk) if (v.speed > 0.5) g.tread(v.x, v.z, 0.004)
    for (let i = 0; i < s.troops.length; i += 5) { const t = s.troops[i]; if (t.speed > 1) g.tread(t.x, t.z, 0.004) }
  }

  // ---------------------------------------------------------------- day and night

  private sky(dt: number) {
    const s = this.w.s, f = U.uFront.value, stage = this.stage
    if (s.phase !== this.phase) {
      // night and day set out from the citadel; whoever is far away sees them come from where he stands
      const h = s.self, off = this.shot !== 'tua' && hypot(h.x, h.z) > 150 && s.phase !== 'thua'
      U.uFrontAt.value.set(off ? h.x : 0, off ? h.z : 0)
    }
    if (s.phase !== this.phase) { this.phase = s.phase; this.before = this.night; if (s.phase !== 'thua') this.before = s.phase === 'dem' ? 0 : s.phase === 'rangDong' ? 1 : 0 }
    let dusk = 0, storm = 0, v = 0
    const run = (from: number, to: number, r: number) => { f.set(r, to, from, 0.35); v = lerp(from, to, smooth(6, 60, r)); if (r > 420) f.set(500, to, to, 0.35) }
    if (this.shot === 'tua') { f.set(500, 0, 0, 0.35); dusk = 0.12 }
    else if (s.phase === 'dem') { run(0, 1, frontAt(s.t)); dusk = 0.9 * (1 - smooth(0, 5, s.t)) }
    else if (s.phase === 'rangDong') { run(1, 0, frontAt((s.t * 4.2) / (s.life ? DAY.rangDong : LENGTH.rangDong))); dusk = 0.6 }
    // the fire is out: darkness goes out from where it stood
    else if (s.phase === 'thua') { if (this.before > 0.5) { f.set(500, 1, 1, 0.35); v = 1 } else run(0, 1, frontAt(s.t * 0.6)); dusk = 0.5; storm = 0.7 }
    else {
      f.set(500, 0, 0, 0.35)
      if (s.phase === 'sang') dusk = 0.5 * (1 - smooth(0, 9, s.t)) * (s.day > 1 ? 1 : 0.7)
      else if (s.phase === 'giac') dusk = 0.12 * smooth(0, 60, s.t)
      // the afternoon runs from white light to red
      else if (s.phase === 'chieu') dusk = 0.12 + 0.8 * smooth(0, 0.85, s.length > 0 && isFinite(s.length) ? s.t / s.length : 1)
      else if (s.phase === 'thang') dusk = 0.3
    }
    this.night = v
    if (s.phase === 'dem' && this.shot !== 'tua') storm = s.report.quiet ? 0 : clamp((grown(s) - 3) * 0.13, 0, s.day >= DAYS && !s.life ? 1 : 0.75)
    stage.dusk.value = damp(stage.dusk.value, dusk, 1.6, dt)
    stage.storm.value = damp(stage.storm.value, storm, 0.7, dt)
    stage.vignette.value = 0.2 + v * 0.32
    stage.disc.set(0.24, 0.235, 0.075)
  }

  // ---------------------------------------------------------------- lights: the shader takes the first fourteen, so the nearest go first

  private lamps() {
    const L = this.stage.lamps, { near, lit, litD, people } = this
    L.length = 0
    if (this.night < 0.02) return
    const flick = sin(this.time * 9) * 0.03 + sin(this.time * 13.7) * 0.02, fire = this.works.fire(near[0])
    if (fire) { near[0].r = 13 + fire * 1.6; near[0].power = 0.62 + fire * 0.03 + flick + this.jolt * 0.5; L.push(near[0]) }
    if (this.shot !== 'tua') { const q = near[1]; q.x = people.x; q.y = people.y + 2.6; q.z = people.z + 0.6; q.r = 8.5; q.color[1] = 0.66; q.color[2] = 0.34; q.power = 0.55; L.push(q) }
    if (people.other.on) { const q = near[2], m = people.other; q.x = m.x; q.y = m.y + 2.6; q.z = m.z + 0.6; q.r = 7.5; q.color[1] = 0.66; q.color[2] = 0.34; q.power = 0.5; L.push(q) }
    // the nearest of all others, in order, without a list being made
    const room = MAX_LIGHTS - L.length, { x, z } = this.rig
    let n = 0
    for (const all of [this.works.lamps, this.wilds.lamps]) for (let i = 0; i < all.length; i++) {
      const l = all[i], d = (l.x - x) ** 2 + (l.z - z) ** 2
      if ((n === room && d >= litD[n - 1]) || d > 6400 || !Sight.lit(l)) continue
      let j = n < room ? n++ : n - 1
      while (j > 0 && litD[j - 1] > d) { litD[j] = litD[j - 1]; lit[j] = lit[j - 1]; j-- }
      litD[j] = d; lit[j] = l
    }
    for (let i = 0; i < n; i++) L.push(lit[i])
    this.stage.lampsSeen = Sight.lit
  }

  /** the ring of reach round what is being placed or looked at */
  private ring = { x: 0, z: 0, r: 0, ok: true }
  private reach(p: Plan | null) {
    const q = this.ring
    let r = 0
    if (p) { r = p.kind === 'don' ? LAND[0] : WORK[p.kind].reach?.[0] ?? 0; q.x = p.x; q.z = p.z; q.ok = p.ok }
    else if (this.opened >= 0 && this.shot === 'choi') { const b = this.w.town.get(this.opened); if (b && !b.ruined) { r = WORK[b.kind].reach?.[b.level - 1] ?? 0; q.x = b.x; q.z = b.z; q.ok = true } }
    q.r = r
    this.fx.range(r ? q : null)
  }

  // ---------------------------------------------------------------- camera

  private aim(dt: number, snap = false) {
    const { rig: r, people: h, w } = this, s = w.s, aspect = innerWidth / innerHeight, t = this.shotT
    // a tall phone sees a narrow strip: step back so that there is still room left and right
    const wide = clamp(1.15 / aspect, 1, 1.72), low = clamp(1.3 / aspect, 1, 1.9)
    const ride = (this.ride = damp(this.ride, s.self.mount === 'thuyen' ? 1.16 : s.self.mount ? 1.08 : 1, 1.6, dt))
    let x = h.x, y = h.y, z = h.z, dist = FAR * wide * this.zoom * (this.plan ? (this.plan.kind === 'don' ? 1.35 : 1.1) : ride), yaw = this.turn, rate = 5.5
    let pitch = this.zoom < 1 ? lerp(LOW, USUAL, smooth(0.4, 1, this.zoom)) : lerp(USUAL, HIGH, smooth(1, 1.9, this.zoom))
    if (this.shot === 'tua') {
      // a wide screen leaves its left third to the name of the game, a tall one its upper half
      const side = 0.2 * clamp((aspect - 1.1) / 0.6), tall = 1 - clamp((aspect - 0.6) / 0.7)
      dist = (this.span * 2.1 + 22) * clamp(1.25 / aspect, 1, 1.7); pitch = 0.4 + 0.04 * sin(this.time * 0.11) + tall * 0.08; yaw = this.time * 0.045
      x = -cos(yaw) * dist * side; z = sin(yaw) * dist * side; y = w.land.y(0, 0) + 3 + tall * dist * 0.16; rate = 1.4
    } else if (this.shot === 'thang') {
      x = 0; z = 0; y = w.land.y(0, 0) + 3; dist = (this.span * 1.5 + 26) * low; pitch = 0.42; yaw = this.turn + t * 0.05; rate = 1.2
    } else if (this.shot === 'thua') {
      x = 0; z = 0; y = w.land.y(0, 0) + 2; dist = 58 * low; pitch = 0.5 - min(0.12, t * 0.015); yaw = this.turn + t * 0.02; rate = 1
    } else {
      const inp = w.input, g = this.look_
      // lean toward where the hand points, so that there is more to see on the side that matters
      if (s.foes.n && inp.hasAim) { x += clamp((inp.aimX - h.x) * 0.14, -4.5, 4.5); z += clamp((inp.aimZ - h.z) * 0.14, -4.5, 4.5) }
      if (w.land.shut) { const hold = HALF - 12; x = clamp(x, -hold, hold); z = clamp(z, -hold, hold) }
      y += lerp(1.3, 0.8, smooth(0.45, 1, this.zoom))
      if (this.talking) { const m = s.mates.find(q => q.id === this.talking); if (m) { x += (m.x - x) * 0.5; z += (m.z - z) * 0.5; dist *= 0.72; pitch -= 0.12; rate = 3.4 } }
      if (this.shot === 'xem') { x = g.x; z = g.z; y = w.land.y(x, z) + 1; rate = 3 }
      else if (g.sec > 0) {
        g.sec -= dt
        const k = smooth(0, 0.6, g.all - g.sec) * smooth(0, 0.7, g.sec)
        // near things take the middle beside him; what is far off is gone to look at
        const far = hypot(g.x - x, g.z - z), q = k * (far < 30 ? 0.7 : 1)
        x += (g.x - x) * q; y += (w.land.y(g.x, g.z) + 1 - y) * q; z += (g.z - z) * q; rate = far > 30 ? 3.4 : 4.5
      }
    }
    // hills between the eye and what it looks at: look over them
    pitch = max(pitch, this.over(x, y, z, dist, yaw))
    const cam = this.stage.camera, n = r.dist < 34 ? 1.6 : 4
    if (cam.near !== n) { cam.near = n; cam.updateProjectionMatrix() }
    // carried home from far away he is there at once, and so is the eye
    if (this.leap) { this.leap = false; snap = true; this.beat.forget(); this.look_.sec = 0 }
    if (snap || (this.shot !== 'tua' && hypot(x - r.x, z - r.z) > 260)) { Object.assign(r, { x, y, z, dist, pitch, yaw }); return }
    r.follow(x, y, z, dt, rate)
    const k = this.shot === 'choi' || this.shot === 'xem' ? 3.4 : 1.1
    r.dist = damp(r.dist, dist, k, dt); r.pitch = damp(r.pitch, pitch, k, dt)
    r.yaw += Math.atan2(sin(yaw - r.yaw), cos(yaw - r.yaw)) * (1 - Math.exp(-(this.shot === 'choi' ? 6 : 1.4) * dt))
  }
  /** the least pitch at which nothing of the land stands in the way */
  private over(x: number, y: number, z: number, dist: number, yaw: number) {
    let need = 0
    for (let i = 2; i <= 8; i++) { const d = (i / 8) * dist * 0.9, g = this.w.land.y(x + sin(yaw) * d, z + cos(yaw) * d); need = max(need, atan2(max(g, WATER) + 2.5 - y, d)) }
    return min(need, 1.25)
  }

  // ---------------------------------------------------------------- between the screen and the world

  private ray = new THREE.Raycaster()
  private ndc = new THREE.Vector2()
  private tmp = new THREE.Vector3()

  /** Walks down the ray until it meets the ground. A building counts as soon as the ray enters it, a general when it passes close by. */
  pick(px: number, py: number, out: { x: number; z: number; work: number; mate: HeroId | null }) {
    this.ndc.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2)
    this.ray.setFromCamera(this.ndc, this.stage.camera)
    const { w } = this, { land, grid, s } = w, o = this.ray.ray.origin, d = this.ray.ray.direction
    out.work = -1; out.mate = null
    const down = d.y < -0.02, end = down ? (WATER - 0.4 - o.y) / d.y : 260
    let t = down ? max(0, (24 - o.y) / d.y) : 0, was = t
    for (; t < end; was = t, t += 0.5) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, g = max(land.y(x, z), WATER)
      if (y <= g) {
        // between the last step above and this one below
        let a = was, b = t
        for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (o.y + d.y * m <= max(land.y(o.x + d.x * m, o.z + d.z * m), WATER)) b = m; else a = m }
        t = b
        break
      }
      if (out.work < 0 && x > -HALF && x < HALF && z > -HALF && z < HALF) {
        const id = grid.at[grid.cz(z) * 128 + grid.cx(x)], b: Work | null = id >= 0 ? w.town.get(id) : null
        if (b && y < g + (b.ruined ? 1 : WORK[b.kind].h * 0.8)) out.work = id
      }
    }
    t = min(t, end)
    out.x = o.x + d.x * t; out.z = o.z + d.z * t
    if (out.work < 0) out.work = fortNear(s, out.x, out.z)?.id ?? this.ruinAt(out.x, out.z)
    let best = 1.15
    for (const m of s.mates) {
      const x = m.x - o.x, y = m.y + 1 - o.y, z = m.z - o.z, k = x * d.x + y * d.y + z * d.z
      if (k < 0 || k > t + 3) continue
      const off = hypot(x - d.x * k, (y - d.y * k) * 0.75, z - d.z * k)
      if (off < best) { best = off; out.mate = m.id }
    }
    return out
  }
  /** what has fallen has left the cells, but can still be chosen */
  private ruinAt(x: number, z: number) {
    for (const b of this.w.s.works) if (b.ruined && Math.abs(b.x - x) < WORK[b.kind].w && Math.abs(b.z - z) < WORK[b.kind].d) return b.id
    return -1
  }

  project(x: number, y: number, z: number) {
    // behind the eye the picture is upside down; what lies too far ahead to be drawn is still ahead
    const cam = this.stage.camera, front = this.tmp.set(x, y, z).applyMatrix4(cam.matrixWorldInverse).z < 0, v = this.tmp.applyMatrix4(cam.projectionMatrix)
    const sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (0.5 - v.y * 0.5) * innerHeight
    return { x: front ? sx : innerWidth - sx, y: front ? sy : innerHeight - sy, on: front && v.x > -1 && v.x < 1 && v.y > -1 && v.y < 1 }
  }
}
