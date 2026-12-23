/** Turns the game state into the picture. Reads the state every frame and never changes it. */
import * as THREE from 'three'
import { Rig, Stage } from '../render/stage.ts'
import { Terrain } from '../render/terrain.ts'
import { U, uber } from '../render/uber.ts'
import { Sight } from '../render/sight.ts'
import { Fx } from '../fx/index.ts'
import { makeHero } from '../models/hero.ts'
import { makeDragon, makeThuyTinh } from '../models/bosses.ts'
import type { DragonPuppet, HeroPuppet, ThuyTinhPuppet } from '../models/types.ts'
import { dinhLang, trongDong } from '../models/world.ts'
import { LEVEL_H } from '../sim/board.ts'
import { nightScript } from '../sim/nights.ts'
import type { Sim } from '../sim/sim.ts'
import { T_DAWN, T_DUSK, type BuildKind, type SimEvent } from '../core/types.ts'
import { SPELL_T } from '../core/data.ts'
import { RANGE } from '../sim/towers.ts'
import { clamp, damp, smooth } from '../core/math.ts'
import { Animals, Scenery } from './scenery.ts'
import { Village } from './village.ts'
import { Horde } from './horde.ts'

/** What the camera is doing. 'tua' = title. */
export type Shot = 'tua' | 'phim' | 'choi' | 'dinhNui' | 'thang' | 'thua'
/** A camera of the opening film. `sun`: a point the sun stands right behind, and how large; `light`: on the land, the hero, the sky. */
export interface Pose { x: number; y: number; z: number; dist: number; pitch: number; yaw: number; fov: number; sun?: { x: number; y: number; z: number; r: number }; light?: [number, number, number] }
/** `scale`: how finely the world is drawn; `shadowEvery`: shadows are redrawn every so many frames; `fx`: how many sparks */
export interface Quality { scale: number; shadowEvery: number; fx: number }

/** Radius of the wavefront t seconds after it leaves the drum: two seconds across the island, then off to the horizon and up the sky. */
export const frontAt = (t: number) => (t < 2 ? 22 * t : 44 * Math.exp(0.5 * (t - 2) + 0.55 * (t - 2) ** 2))
const DINH_Z = -4.85
/** how long the camera turns to a boss that has just arrived, seconds */
const GLANCE = 1.9

export class View {
  readonly stage: Stage
  readonly rig: Rig
  readonly fx: Fx
  readonly horde: Horde
  sim: Sim
  shot: Shot = 'tua'
  /** 0 = day, 1 = night around the village; the interface dresses to match */
  night = 0
  /** tile whose cards are on show, -1 for none */
  selected = -1
  /** what is being placed, where it is pointed at, and where it may stand */
  readonly plan: { kind: BuildKind | 'dat' | null; over: number; /** show plainly what will be flooded tonight */ tide: boolean; ok: (tile: number) => boolean } = { kind: null, over: -1, tide: false, ok: () => false }
  /** the player's own zoom, 1 = normal */
  zoom = 1
  shakes = true
  /** a place that should stay in the picture together with the hero */
  focus: { x: number; z: number } | null = null
  /** where the opening film has its camera */
  film: Pose | null = null
  private terrain: Terrain
  private village: Village
  private scenery: Scenery
  private animals: Animals
  private hero: HeroPuppet
  private dragon: DragonPuppet | null = null
  private thuy: ThuyTinhPuppet | null = null
  private plaza = new THREE.Group()
  private drum: THREE.Mesh
  private drumY = 0
  private dinh: THREE.Mesh
  private plazaLamps: [number, number, number][] = []
  private time = 0
  private shotT = 0
  private jolt = 0
  private heave = 0
  /** a look at something that matters more than the hero for a moment: where, and seconds left */
  private glance = { x: 0, y: 0, z: 0, t: 0 }
  private rise = 0
  private flood: Float32Array
  private silt: Float32Array
  private light: Float32Array
  /** 0 plain, 2 green, 4 red: see the terrain shader */
  private tint: Float32Array
  /** which tiles stood above the water when the coast was last drawn; 2 = never */
  private coast: Uint8Array
  private coastT = 0
  private look = new THREE.Vector3()

  constructor(canvas: HTMLCanvasElement, sim: Sim) {
    this.sim = sim
    const stage = (this.stage = new Stage(canvas, matchMedia('(pointer: coarse)').matches ? 1536 : 2048)), board = sim.board, n = board.tiles.length
    this.rig = new Rig(stage.camera)
    this.terrain = new Terrain(board)
    stage.scene.add(this.terrain.mesh)
    stage.shore.bind((x, z) => board.tileAt(x, z)?.id ?? -1)
    this.flood = new Float32Array(n); this.silt = new Float32Array(n); this.light = new Float32Array(n); this.tint = new Float32Array(n); this.coast = new Uint8Array(n).fill(2)
    this.village = new Village(stage.scene, board)
    this.scenery = new Scenery(stage.scene, board)
    this.animals = new Animals(stage.scene, board)
    this.horde = new Horde(stage.scene)
    this.hero = makeHero()
    stage.scene.add(this.hero.group)

    const drum = trongDong(), house = dinhLang(), wood = uber({ fade: false })
    const stand = new THREE.Mesh(drum.stand, wood)
    this.drum = new THREE.Mesh(drum.drum.geo, uber({ fade: false }))
    this.drumY = drum.drum.pivot[1]
    this.drum.position.set(...drum.drum.pivot)
    this.dinh = new THREE.Mesh(house.geo, uber({ fade: false }))
    this.dinh.position.set(0, 0, DINH_Z)
    this.plaza.add(stand, this.drum, this.dinh)
    stage.scene.add(this.plaza)
    this.plazaLamps = [...house.lamps.map(l => [l[0], l[1], l[2] + DINH_Z] as [number, number, number]), ...drum.lamps]
    this.fx = new Fx(stage, (x, z) => this.sim.groundY(this.sim.tileAt(x, z)))
    this.resize()
  }

  /** A different game is on: forget everything that was in flight. */
  reset(sim: Sim) {
    this.sim = sim
    this.fx.clear(); this.horde.clear()
    this.coast.fill(2)
    this.jolt = this.heave = this.glance.t = 0
    for (let i = 0; i < this.silt.length; i++) this.silt[i] = sim.s.tiles[i].silt ? 1 : 0
  }

  setShot(shot: Shot, snap = false) {
    if (shot !== this.shot) { this.shot = shot; this.shotT = 0 }
    if (snap) this.aim(0, true)
  }

  setQuality(q: Quality) {
    const again = this.stage.scale !== q.scale
    this.stage.scale = q.scale; this.stage.shadowEvery = q.shadowEvery; this.fx.quality = q.fx
    if (again) this.resize()
  }
  resize() { this.stage.resize(innerWidth, innerHeight) }

  on(e: SimEvent) {
    this.fx.on(e)
    this.horde.on(e)
    if (e.t === 'danhTrong') this.jolt = Math.min(1, this.jolt + 0.5)
    else if (e.t === 'finaleNhip') { this.heave = 1; this.jolt = 1 }
    else if (e.t === 'pha' && (e.phase === 'hoangHon' || e.phase === 'rangDong')) this.jolt = 1
    else if (e.t === 'bossDen') Object.assign(this.glance, { x: e.x, y: Math.max(e.y, 0), z: e.z, t: GLANCE })
  }

  /** Makes everything the game will ever show, a piece at a time. */
  *build() {
    yield* this.village.build()
    yield* this.animals.build()
    yield* this.horde.build()
    this.hero.build(); yield 'hero'
    if (!this.dragon) { this.makeDragon(); yield 'rong' }
    if (!this.thuy) { this.makeThuy(); yield 'thuy' }
  }

  /** What may still be missing for tonight: the endless nights bring bosses in pairs. */
  prepare() {
    const s = this.sim.s
    const boss = s.forecast.boss
    this.horde.prepare(boss, nightScript(s.night).waves.reduce((n, w) => n + (w.kind === boss ? w.n : 0), 0))
    if (!this.dragon && s.spells.rong.unlocked) this.makeDragon()
    if (!this.thuy && s.night >= s.nights) this.makeThuy()
  }
  private makeDragon() { const d = (this.dragon = makeDragon()); d.group.visible = false; this.stage.scene.add(d.group); return d }
  private makeThuy() { const t = (this.thuy = makeThuyTinh()); t.group.visible = false; t.group.position.set(0, 0, -62); this.stage.scene.add(t.group); return t }

  /** `real` is the time for the camera when the world itself stands still */
  update(dt: number, real = dt) {
    const s = this.sim.s, stage = this.stage
    this.time += dt; this.shotT += dt
    const waterY = s.water * LEVEL_H
    U.uWaterY.value = waterY

    this.sky(dt)
    this.ground(dt, waterY)
    // first the camera, then only what it can see
    this.aim(real)
    this.rig.apply(dt)
    Sight.look(stage.camera)
    this.terrain.see()
    const p = this.plan
    this.village.ghost = this.shot === 'choi' && p.kind && p.kind !== 'dat' && p.over >= 0 && p.ok(p.over) ? { kind: p.kind, tile: p.over } : null
    this.village.sync(s, dt, this.time, this.night)
    this.scenery.sync(s, waterY, this.time)
    this.animals.sync(s, dt, this.time)
    this.horde.sync(s, dt, this.time, this.night, waterY)
    this.hero.group.visible = this.shot !== 'tua'
    if (this.hero.group.visible) this.hero.update(dt, s.hero, this.night)
    this.heart(dt)
    this.giants(dt, waterY)
    this.lamps()
    this.reach()

    this.fx.update(dt, s)
    if (this.shakes && this.fx.shake > 0) this.rig.shake(this.fx.shake)
    this.fx.shake = 0
    stage.render(dt)
  }

  // ---- day and night

  private sky(dt: number) {
    const s = this.sim.s, f = U.uFront.value, stage = this.stage
    let dusk = 0, storm = 0
    if (this.shot === 'tua') {
      // the title is always a clear day; the night is kept for the game
      f.set(500, 0, 0, 0.35)
      this.night = 0
    } else if (s.phase === 'hoangHon') {
      const r = frontAt(s.t)
      f.set(r, 1, 0, 0.35)
      this.night = smooth(6, 60, r)
      dusk = 0.8
    } else if (s.phase === 'rangDong') {
      const r = frontAt(s.t * (T_DUSK / T_DAWN) * 1.04)
      f.set(r, 0, 1, 0.35)
      this.night = 1 - smooth(6, 60, r)
      dusk = 0.55
    } else {
      const v = s.phase === 'dem' || s.phase === 'thua' ? 1 : 0
      f.set(500, v, v, 0.35)
      this.night = v
      // the light warms as the day runs out
      if (s.phase === 'ngay') dusk = Math.max(0.55 * (1 - smooth(0, 7, s.t)), s.dayLeft < 14 ? 0.75 * (1 - s.dayLeft / 14) : 0)
    }
    if (this.shot !== 'tua' && (s.phase === 'dem' || s.phase === 'thua')) storm = s.finale ? 1 : clamp((s.night - 1) * 0.16 + Math.max(0, s.water - 1.4) * 0.14)
    stage.dusk.value = damp(stage.dusk.value, dusk, 1.6, dt)
    stage.storm.value = damp(stage.storm.value, storm, 0.9, dt)
    stage.vignette.value = 0.2 + this.night * 0.32
    // sun and moon sit behind the communal house in the low shots
    stage.disc.set(0.24, this.shot === 'dinhNui' ? 0.3 : 0.235, 0.075)
  }

  // ---- land and sea

  private ground(dt: number, waterY: number) {
    const s = this.sim.s, T = this.terrain, coast = this.coast, day = s.phase === 'ngay' && this.shot === 'choi', plan = day ? this.plan.kind : null
    const k = T.mat
    let moved = false
    k.uniforms.uPlan.value = damp(k.uniforms.uPlan.value, plan || this.plan.tide ? 1 : 0, 9, dt)
    for (const t of s.tiles) {
      const i = t.id
      T.setY(i, t.y)
      const flood = damp(this.flood[i], day && s.forecast.peak > t.level + 0.05 ? 1 : 0, 3, dt)
      if (Math.abs(flood - this.flood[i]) > 0.001) T.setFlood(i, (this.flood[i] = flood))
      const silt = damp(this.silt[i], t.silt ? 1 : 0, 1.5, dt)
      if (Math.abs(silt - this.silt[i]) > 0.0005) T.setSilt(i, (this.silt[i] = silt))
      if (plan) this.tint[i] = this.plan.ok(i) ? 2 : 4
      else if (this.light[i] < 0.02) this.tint[i] = 0
      const want = plan ? (this.plan.over === i ? 0.99 : 0.76) : day && this.selected === i && !this.tint[i] ? 0.99 : 0
      this.light[i] = damp(this.light[i], want, 14, dt)
      if (this.light[i] < 0.002) this.light[i] = 0
      T.setHighlight(i, this.tint[i] + this.light[i])
      if (coast[i] !== (t.y > waterY + 0.03 ? 1 : 0)) moved = true
    }
    if ((this.coastT -= dt) <= 0 && moved) {
      const first = coast[0] === 2
      for (const t of s.tiles) coast[t.id] = t.y > waterY + 0.03 ? 1 : 0
      this.stage.shore.rebuild(id => coast[id] === 1, first)
      this.coastT = 0.12
    }
  }

  // ---- the plaza

  private heart(dt: number) {
    const s = this.sim.s, y = s.tiles[0].y
    this.jolt = Math.max(0, this.jolt - dt * 2.2)
    this.plaza.position.y = y
    const k = this.jolt * this.jolt, w = Math.sin(this.time * 42) * k
    this.drum.scale.set(1 + w * 0.05, 1 - w * 0.08, 1 + w * 0.05)
    this.drum.position.y = this.drumY + Math.abs(w) * 0.12
    this.drum.rotation.z = w * 0.05
    const mat = this.drum.material as THREE.ShaderMaterial
    mat.uniforms.uA.value.x = s.phase === 'dem' && s.drumHurtT < 0.12 ? 0.8 : k * 0.35
  }

  private giants(dt: number, waterY: number) {
    const s = this.sim.s
    if (s.dragon > 0) {
      const d = this.dragon ?? this.makeDragon()
      d.group.visible = true
      d.update(dt, clamp(1 - s.dragon / SPELL_T.rong.end), waterY)
      Object.assign(this.fx.mouth, { x: d.mouth.x, y: d.mouth.y, z: d.mouth.z, k: d.drink })
    } else if (this.dragon) { this.dragon.group.visible = false; this.fx.mouth.k = 0 }

    // Thủy Tinh rises for the finale, and as a threat on the horizon of the title screen
    const f = s.finale
    let want = 0, rage = 0
    if (f && s.phase === 'dem') { want = smooth(0, 0.2, f.t); rage = clamp(f.t * 1.1) }
    else if (this.shot === 'tua') { want = this.night * 0.92; rage = 0.25 + 0.2 * Math.sin(this.time * 0.4) }
    else if (s.phase === 'thua' && this.thuy && f) { want = 1; rage = 1 }
    this.rise = damp(this.rise, want, want > this.rise ? 1.1 : 0.9, dt)
    this.heave = Math.max(0, this.heave - dt * 2.4)
    if (this.rise > 0.01) {
      const t = this.thuy ?? this.makeThuy()
      t.group.visible = true
      t.update(dt, this.rise, rage, this.heave, waterY)
    } else if (this.thuy) this.thuy.group.visible = false
  }

  /** a ring round the chosen tower shows how far it shoots */
  private reach() {
    const s = this.sim.s, b = this.shot === 'choi' && s.phase === 'ngay' && this.selected >= 0 ? s.buildings.find(q => q.tile === this.selected && !q.ruined) : undefined
    const r = b && RANGE[b.kind]?.[b.level - 1]
    const g = this.village.ghost, gr = g && RANGE[g.kind]?.[0], t = g && this.sim.board.tiles[g.tile]
    this.fx.range(t && gr ? { x: t.cx, z: t.cz, r: gr } : b && r ? { x: b.x, z: b.z, r } : null)
  }

  // ---- lights: the shader takes the first fourteen, so the nearest go first

  private lamps() {
    const L = this.stage.lamps, h = this.sim.s.hero, y = this.plaza.position.y
    L.length = 0
    if (this.night < 0.02) return
    const flick = Math.sin(this.time * 9) * 0.03 + Math.sin(this.time * 13.7) * 0.02
    L.push({ x: 0, y: y + 3.6, z: 2.4, r: 15, color: [1, 0.6, 0.25], power: 0.62 + flick + this.jolt * 0.5 })
    if (this.hero.group.visible) L.push({ x: h.x, y: h.y + 2.6, z: h.z + 0.6, r: 8.5, color: [1, 0.66, 0.34], power: 0.55 })
    const at = this.look, rest = [...this.village.lamps, ...this.scenery.lamps]
    for (const l of this.plazaLamps) rest.push({ x: l[0], y: y + l[1], z: l[2], r: 7, color: [1, 0.55, 0.22], power: 0.5 })
    rest.sort((a, b) => (a.x - at.x) ** 2 + (a.z - at.z) ** 2 - (b.x - at.x) ** 2 - (b.z - at.z) ** 2)
    L.push(...rest)
    this.stage.lampsSeen = Sight.lit
  }

  // ---- camera

  private aim(dt: number, snap = false) {
    const s = this.sim.s, h = s.hero, r = this.rig, aspect = innerWidth / innerHeight, t = this.shotT
    const f = this.shot === 'phim' ? this.film : null, cam = this.stage.camera, near = f ? 1.1 : 4
    if (cam.near !== near) { cam.near = near; cam.updateProjectionMatrix() }
    this.stage.grade.set(...(f?.light ?? [1, 1, 1] as const))
    if (f) {
      Object.assign(r, { x: f.x, y: f.y, z: f.z, dist: f.dist, pitch: f.pitch, yaw: f.yaw, fov: f.fov })
      this.look.set(r.x, r.y, r.z)
      if (f.sun) {
        const h = Math.cos(f.pitch) * f.dist, dx = f.sun.x - f.x - Math.sin(f.yaw) * h, dy = f.sun.y - f.y - Math.sin(f.pitch) * f.dist, dz = f.sun.z - f.z - Math.cos(f.yaw) * h
        this.stage.disc.set(Math.atan2(dx, -dz), Math.asin(dy / Math.hypot(dx, dy, dz)), f.sun.r)
      }
      return
    }
    r.fov = 30
    // a tall phone sees a narrow strip: step back so the hero still has room left and right
    const wide = clamp(1.15 / aspect, 1, 1.72), low = clamp(1.3 / aspect, 1, 2.1)
    let x = h.x, y = h.y, z = h.z, dist = 62 * wide * this.zoom * (this.plan.kind ? 1.16 : 1), pitch = 0.92, yaw = 0, rate = 5.5
    if (this.shot === 'tua') {
      // a wide screen leaves its left half to the name of the game, a tall one its top half
      const side = 15 * clamp((aspect - 1.1) / 0.6), tall = 1 - clamp((aspect - 0.6) / 0.7)
      yaw = 0.1 + Math.sin(this.time * 0.09) * 0.14; pitch = 0.13 + 0.015 * Math.sin(this.time * 0.21) + tall * 0.05
      dist = 84 * clamp(1.3 / aspect, 1, 1.75); x = -side * Math.cos(yaw); z = side * Math.sin(yaw); y = 11 + tall * 11; rate = 1.4
    } else if (this.shot === 'dinhNui') {
      const lift = s.tiles[0].y - 5 * LEVEL_H
      x = 0; y = 8 + lift * 0.62; z = 0; dist = (95 + lift * 1.4) * low; pitch = 0.33; rate = 2.2
    } else if (this.shot === 'thang') {
      x = 0; y = 8; z = 0; dist = 66 * low; pitch = 0.25; yaw = Math.sin(t * 0.12) * 0.3; rate = 1.2
    } else if (this.shot === 'thua') {
      x = 0; y = 7.5; z = 0; dist = 78 * low; pitch = 0.3 - Math.min(0.08, t * 0.012); yaw = t * 0.02; rate = 1
    } else {
      // lean toward where the player is pointing, so there is more to see on the side that matters
      const inp = this.sim.input
      if (s.phase === 'dem' && inp.hasAim) { x += clamp((inp.aimX - h.x) * 0.14, -4, 4); z += clamp((inp.aimZ - h.z) * 0.14, -4, 3) }
      // never look at empty sea: hold the frame over the island
      const d = Math.hypot(x, z), hold = 27
      if (d > hold) { x *= hold / d; z *= hold / d }
      y += 0.8
      const g = this.glance, q = this.focus
      if (q) { const k = Math.max(0.55, 1 - 9 / Math.max(1, Math.hypot(q.x - x, q.z - z))); x += (q.x - x) * k; z += (q.z - z) * k; rate = 3.4 }
      if (g.t > 0) {
        // the hero stays in the picture, the newcomer takes the middle of it
        g.t -= dt
        const k = smooth(0, 0.4, GLANCE - g.t) * smooth(0, 0.5, g.t) * 0.78
        x += (g.x - x) * k; y += (g.y - y) * k; z += (g.z - z) * k; dist *= 1 - 0.14 * k; rate = 4.5
      }
    }
    if (snap) Object.assign(r, { x, y, z, dist, pitch, yaw })
    else {
      r.follow(x, y, z, dt, rate)
      const k = this.shot === 'choi' ? 2.6 : 1.1
      r.dist = damp(r.dist, dist, k, dt); r.pitch = damp(r.pitch, pitch, k, dt); r.yaw = damp(r.yaw, yaw, k, dt)
    }
    this.look.set(r.x, r.y, r.z)
  }

  // ---- between the screen and the world

  private ray = new THREE.Raycaster()
  private ndc = new THREE.Vector2()
  private tmp = new THREE.Vector3()

  /** Which point of the island lies under a screen pixel. Walks down the ray until it meets a tile top or the sea. */
  pick(px: number, py: number, out: { x: number; z: number; tile: number }) {
    this.ndc.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2)
    this.ray.setFromCamera(this.ndc, this.stage.camera)
    const o = this.ray.ray.origin, d = this.ray.ray.direction, floor = Math.max(U.uWaterY.value, -1)
    let t = d.y < -0.02 ? (14 - o.y) / d.y : 200
    const end = d.y < -0.02 ? (floor - o.y) / d.y : 200
    for (; t < end; t += 0.35) {
      const x = o.x + d.x * t, z = o.z + d.z * t, id = this.sim.tileAt(x, z)
      if (id >= 0 && o.y + d.y * t <= this.sim.groundY(id)) break
    }
    t = Math.min(t, end)
    out.x = o.x + d.x * t; out.z = o.z + d.z * t
    out.tile = this.sim.tileAt(out.x, out.z)
    return out
  }

  project(x: number, y: number, z: number) {
    const v = this.tmp.set(x, y, z).project(this.stage.camera), front = v.z < 1
    const sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (0.5 - v.y * 0.5) * innerHeight
    return { x: front ? sx : innerWidth - sx, y: front ? sy : innerHeight - sy, on: front && v.x > -1 && v.x < 1 && v.y > -1 && v.y < 1 }
  }
}
