/** Our own: the chieftain, the generals, the villagers, and what all of them carry. */
import { atWar } from '../core/life.ts'
import * as THREE from 'three'
import { Geo } from '../../render/geo.ts'
import { pal } from '../../render/palette.ts'
import { Sight } from '../../render/sight.ts'
import { clamp, lerp, smooth } from '../../core/math.ts'
import { makeHero, type AnyHero } from '../../models/hero.ts'
import { bundleModel, villagerModel } from '../../models/world.ts'
import type { Res as OldRes } from '../../core/types.ts'
import { CHOP, FOLK_BLOW, NODE } from '../core/data.ts'
import { toolModel, type ToolName } from '../models/tools.ts'
import { Life, stroke } from './life.ts'
import { HEROES, WATER, type HeroId, type Mate, type Res, type Self, type World } from '../core/types.ts'
import { heroModel } from '../models/heroes.ts'
import { PERCH, mountModel } from '../models/foes.ts'
import { propModel } from '../models/wild.ts'
import { swingAt, type Swing } from '../models/figure.ts'
import { Pool, Pools, STILL, Walkers, later, type Beat } from './crowd.ts'

const { sin, cos, max, min, abs, exp, PI } = Math
/** goods for which there is no bundle of their own go on the shoulder as the nearest there is */
const BUNDLE: Record<Exclude<Res, 'tien'>, OldRes> = { go: 'tre', tre: 'tre', rom: 'lua', lua: 'lua', da: 'da', dong: 'dong', sat: 'dong' }
/** how far a bundle sinks when it is put down, so that it stands on the ground */
const DOWN: Record<string, number> = { da: 0.27, tre: 1.02, lua: 0.62 }
/** seconds between two blows at loose things, as in sim/me.ts; of a blow of a general; of his skill */
const PLUCK = 0.3, BLOW = 0.45, SKILL = 0.95
/** a general who fell: seconds until he lies, until he is lifted */
const DROP = 0.55, LIFTED = 2

/** One who fell in the field, rolled in a straw mat and tied three times: that is how he is brought in. Lies along z. */
function matRoll(): THREE.BufferGeometry {
  const g = new Geo()
  g.at([0, 0, 0], () => {
    g.cyl(0.235, 0.25, 1.62, 9, 'rom', { p: [0, 0, -0.81], r: [PI / 2, 0, 0], flat: false }).cyl(0.18, 0.18, 1.7, 7, 'vai', { p: [0, 0.01, -0.85], r: [PI / 2, 0, 0], flat: false })
    for (const z of [-0.52, 0, 0.52]) g.torus(0.252, 0.035, 9, 4, 'romSam', { p: [0, 0, z] })
    g.box(0.05, 0.06, 1.62, 'romSam', { p: [0.14, 0.2, 0], r: [0, 0, -0.6] })
  }, [0, 0, 0], [1.08, 0.94, 1])
  return g.build()
}
/** Two poles and a cloth: how a wounded general is carried home. Lies along z, the cloth at y = 0. */
function stretcher(): THREE.BufferGeometry {
  const g = new Geo()
  for (const s of [1, -1]) g.cyl(0.055, 0.055, 3.9, 6, 'tre', { p: [s * 0.42, 0.04, -1.95], r: [PI / 2, 0, 0] })
  for (const z of [-0.95, 0.95]) g.cyl(0.045, 0.045, 0.94, 5, 'goSam', { p: [0.47, 0.03, z], r: [0, 0, PI / 2] })
  const t: number[] = [], S = 6
  for (let i = 0; i < S; i++) { const a = -1 + (i / S) * 2, b = -1 + ((i + 1) / S) * 2, h = (v: number) => -0.12 * (1 - v * v); for (const s of [1, -1]) t.push(s * 0.42, 0.05, a, s * 0.42, 0.05, b, 0, h(b), b, s * 0.42, 0.05, a, 0, h(b), b, 0, h(a), a) }
  g.tris(t, 'son')
  return g.build()
}

const plainHero = (): AnyHero => ({ x: 0, y: 0, z: 0, face: 0, speed: 0, hp: 1, maxHp: 1, down: 0, dash: 0, dashCd: 0, weapon: 'tay', wade: 0, gather: -1, sinceShot: 9, hurtT: 9, tool: 0, alert: false, chopT: undefined, beat: CHOP, pluck: false, onFoot: true })
/** red lacquer and red cloth of the one are green on the other, so that nobody mixes them up from far away */
const DYE = new Map([[pal.son, pal.xanhLa], [pal.sonSam, pal.laSam]])

export class People {
  /** where the chieftain is drawn: between two steps of the rules */
  x = 0; y = 0; z = 6; face = 0
  private hero = makeHero({ bare: true })
  /** the friend who plays along, in green; made when he comes for the first time */
  private pal: ReturnType<typeof makeHero> | null = null
  private scene: THREE.Scene
  readonly other = { on: false, x: 0, y: 0, z: 0 }
  private h2 = plainHero()
  private h: AnyHero = plainHero()
  private me = new Walkers(2)
  private men = new Walkers(HEROES.length)
  private folk = new Walkers(256)
  private folkLife = new Life(256)
  private menLife = new Life(HEROES.length)
  /** 1 while what he carries stands on the ground */
  private low = new Float32Array(256)
  /** of each general: 1 while he sits on a horse */
  private up = new Float32Array(HEROES.length)
  private pools: Pools<string>
  private pace = new Map<string, number>()
  private sw: Swing = { x: 0, y: 0, z: 0, push: 0 }
  /** the wild thing he is working on, so that it is not looked for every frame */
  private job = [-1, -1]
  private jobAt = [-1, -1]

  constructor(scene: THREE.Scene) {
    this.scene = scene
    scene.add(this.hero.group)
    this.pools = new Pools(k => {
      const [what, id] = k.split('-')
      if (what === 'body') { const m = heroModel(id as HeroId); this.pace.set(id, m.body.pace); return new Pool(scene, m.body.geo, 1) }
      if (what === 'arm') return new Pool(scene, heroModel(id as HeroId).arm.geo, 1)
      if (what === 'folk') { const m = villagerModel(+id as 0 | 1 | 2 | 3); this.pace.set(k, m.pace); return new Pool(scene, m.geo, 16) }
      if (what === 'tool') return new Pool(scene, toolModel(id as ToolName), 16)
      if (what === 'ngua') { const m = mountModel(+id as 0 | 1 | 2); this.pace.set(k, m.pace); return new Pool(scene, m.geo, 4) }
      if (what === 'thuyen') return new Pool(scene, propModel('thuyenMinh').geo, 2, { noShade: true }) // its shadow would lie on the bed of the sea, far beside it
      if (what === 'load') return new Pool(scene, bundleModel(id as OldRes), 16)
      return new Pool(scene, what === 'mat' ? matRoll() : stretcher(), 16)
    })
  }

  *build() {
    for (const id of HEROES) { this.pools.get(`body-${id}`); this.pools.get(`arm-${id}`); yield id }
    for (const v of [0, 1, 2, 3]) { this.pools.get(`folk-${v}`); yield v }
    for (const r of ['tre', 'da', 'dong', 'lua']) this.pools.get(`load-${r}`)
    for (const t of ['riu', 'cuoc', 'liem', 'bua']) this.pools.get(`tool-${t}`)
    this.pools.get('mat-0'); this.pools.get('cang-0'); yield 'mang'
    for (const v of [0, 1, 2]) this.pools.get(`ngua-${v}`); this.pools.get('thuyen-0').thin(); yield 'ngua'
    this.hero.build(); yield 'thuLinh'
  }

  clear() { this.me.forget(); this.men.forget(); this.folk.forget(); this.folkLife.forget(); this.menLife.forget(); this.up.fill(0); this.job[0] = this.job[1] = -1 }

  /** `lead`: is the chieftain in the picture? Not in the title */
  sync(w: World, beat: Beat, dt: number, time: number, night: number, lead: boolean) {
    this.pools.begin()
    this.other.on = false
    this.self(w, w.s.self, 0, dt, time, night, lead)
    this.friend(w, beat, dt, time, night, lead)
    for (let i = 0; i < w.s.mates.length; i++) this.mate(w, w.s.mates[i], i, beat, dt, time)
    this.village(w, beat, dt, time)
    this.pools.end()
  }

  // ---------------------------------------------------------------- the chieftain

  /** Where he is now. Before anything else in a frame, because the camera goes after him. */
  track(w: World, beat: Beat) {
    const m = w.s.self, q = this.me
    q.at(0, 0, m.x, m.y, m.z, m.face, beat)
    this.x = q.x; this.y = q.y; this.z = q.z; this.face = q.face
  }
  private friend(w: World, beat: Beat, dt: number, time: number, night: number, lead: boolean) {
    const m = w.s.pals[0], q = this.me
    if (!m || m.gone || !lead) { if (this.pal) this.pal.group.visible = false; return }
    if (!this.pal) {
      const p = (this.pal = makeHero({ bare: true, dye: DYE }))
      p.build(); this.scene.add(p.group)
    }
    q.at(1, m.who, m.x, m.y, m.z, m.face, beat)
    const o = this.other
    o.on = true; o.x = q.x; o.y = q.y; o.z = q.z
    this.self(w, m, 1, dt, time, night, true)
  }
  /** one of the two chieftains; `n` 1 is the friend, and the walker has been put where he is */
  private self(w: World, m: Self, n: 0 | 1, dt: number, time: number, night: number, lead: boolean) {
    const s = w.s, h = n ? this.h2 : this.h, q = this.me, late = later(s), hero = n ? this.pal! : this.hero
    hero.group.visible = lead
    if (!lead) return
    // the walker holds only the last one asked for
    if (!n) { q.x = this.x; q.y = this.y; q.z = this.z; q.face = this.face }
    h.x = q.x; h.y = q.y; h.z = q.z; h.face = q.face; h.speed = late ? 0 : m.speed; h.hp = m.hp; h.maxHp = m.maxHp; h.down = m.down; h.dash = m.dash; h.dashCd = m.dashCd
    h.weapon = m.weapon; h.sinceShot = m.sinceShot + late; h.hurtT = m.hurtT + late; h.tool = m.tool; h.wade = max(0, WATER - m.y); h.gather = m.work
    // weapon in hand while anybody is about who means us harm
    h.alert = atWar(s) || s.foes.n > 0
    h.onFoot = !s.marks.ngua; h.ride = m.mount ?? ''
    if (m.mount === 'thuyen') {
      // it lifts its bow when it goes fast, and leans to the waves
      const go = min(1, m.speed / 14), nod = sin(time * 1.3) * 0.02 - go * 0.035, heel = sin(time * 0.9 + 1) * 0.03, sn = sin(q.face), cs = cos(q.face)
      h.y += sin(time * 1.6) * 0.03
      this.pools.get('thuyen-0').put(q.x + sn * 1.9, WATER + 0.02 + sin(time * 1.6) * 0.04 + go * 0.05, q.z + cs * 1.9, q.face, 1, 1, 1, 0, 0, 0, 0, nod, heel)
    }
    // the citadel dresses its lord: every new house round the fire gives him something more to wear
    let l = 1
    for (const b of s.works) if (b.kind === 'loi') l = b.level
    h.rank = l as 1 | 2 | 3 | 4 | 5
    if (m.work >= 0) {
      if (this.job[n] !== m.work || s.wilds[this.jobAt[n]]?.id !== m.work) { this.job[n] = m.work; this.jobAt[n] = s.wilds.findIndex(o => o.id === m.work) }
      const o = s.wilds[this.jobAt[n]], loose = !!o && NODE[o.kind].need === 0
      h.pluck = loose; h.beat = loose ? PLUCK : CHOP; h.chopT = o ? o.hitT : undefined
    } else h.chopT = undefined
    // his cloak is worked out from speeds, and there are none in no time at all
    hero.update(max(dt, 1e-4), h, night)
    const many = m.load.length
    if (!many || m.down > 0) return
    // one on each shoulder, the others across them
    const sn = sin(q.face), cs = cos(q.face), bob = 0.035 * abs(sin(time * 9)) * min(1, m.speed)
    for (let i = 0; i < many; i++) {
      const across = i >= 2, x = across ? 0 : i ? -0.45 : 0.45, y = across ? 1.98 + (i - 2) * 0.36 : 1.66, z = -0.22
      this.pools.get('mat-0').put(q.x + x * cs + z * sn, q.y + y + bob, q.z - x * sn + z * cs, q.face + (across ? PI / 2 : 0), 1, 1, 1, 0, i, STILL, 0, across ? 0 : 0.1)
    }
  }

  // ---------------------------------------------------------------- the generals

  private mate(w: World, m: Mate, i: number, beat: Beat, dt: number, time: number) {
    const q = this.men, s = w.s, late = later(s), hurt = m.hurtT + late
    q.at(i, i, m.x, m.y, m.z, m.face, beat)
    const { x, y, z, face } = q
    if (!Sight.reaches(x, y, z, 5)) return
    const body = this.pools.get(`body-${m.id}`), arm = this.pools.get(`arm-${m.id}`), model = heroModel(m.id), flash = hurt < 0.09 ? 0.6 : 0
    if (m.state === 'nga') { this.fallen(m, q, i, body, arm, model.arm.pivot, dt, time, late); return }
    // he rides when the one he follows does, unless he has his hands full
    const lead = m.lead ? s.pals[m.lead - 1] ?? s.self : s.self, rides = lead.mount === 'ngua' && m.order === 'theo' && m.hitT > 1.2 && m.skillT > 1.2 && abs(lead.x - m.x) < 45 && abs(lead.z - m.z) < 45, sits = lead.mount === 'thuyen' && m.order === 'theo' && abs(lead.x - m.x) < 6 && abs(lead.z - m.z) < 6
    const seat = (this.up[i] += ((rides ? 1 : 0) - this.up[i]) * min(1, dt * 9))
    if (seat > 0.02) { this.saddled(m, i, q, body, arm, model.arm.pivot, seat, dt, time, late, flash); return }
    const phase = q.stride(i, late || sits ? 0 : min(m.speed / 4.6, 1.8) * (this.pace.get(m.id) ?? 10), dt)
    const o = this.menLife.step(i, late ? 0 : m.speed, face, phase, i * 1.7, time, late ? 0 : dt, s.foes.n === 0 && s.phase !== 'thang')
    let up = o.up, pitch = o.pitch, roll = o.roll, sy = o.sy
    // in the boat they sit
    if (sits) { up = -0.24 + sin(time * 1.6) * 0.03; sy = 0.86; pitch = roll = 0 }
    const skill = m.skillT + late < SKILL, t = skill ? (m.skillT + late) / SKILL : (m.hitT + late) / BLOW
    // his great move: he leaps into it, and the weapon comes from high above
    if (skill) { up = 0.7 * sin(min(1, t / 0.42) * PI); sy = 1 + 0.12 * sin(min(1, t / 0.42) * PI) - 0.2 * exp(-max(0, t - 0.42) * 14) * (t > 0.42 ? 1 : 0); pitch = -0.16 * sin(min(1, t / 0.4) * PI) + 0.24 * smooth(0.3, 0.42, t) * (1 - smooth(0.6, 1, t)) }
    else if (t < 1) { const hit = smooth(0.24, 0.38, t) * (1 - smooth(0.55, 1, t)), back = smooth(0, 0.2, t) * (1 - smooth(0.24, 0.36, t)); pitch += model.swing === 'ban' ? -0.13 * hit : 0.3 * hit - 0.17 * back; sy += 0.06 * back - 0.09 * hit * (1 - smooth(0.4, 0.6, t)) }
    if (hurt < 0.5) { const k = exp(-hurt * 12); pitch -= 0.2 * k; sy -= 0.12 * k }
    if (m.speed <= 0.4 && s.phase === 'thang') { const j = abs(sin(time * 4.2 + i)); up = j * 0.4; sy = 0.93 + 0.13 * j }
    swingAt(skill && model.swing === 'vung' ? 'chem' : model.swing, skill || t < 1 ? t : 9, this.sw)
    if (s.phase === 'thang' && t >= 1) this.sw.x = -2.2
    const wide = 1 + (1 - sy) * 0.5, f = face + (t < 1 ? 0 : o.yaw)
    if (!body.put(x, y + up, z, f, wide, sy, wide, flash, phase, STILL, 0, pitch, roll)) return
    this.limb(arm, model.arm.pivot, x, y + up, z, f, pitch, roll, sy, phase, flash)
    // by the side of the road he helps to bring them in
    let n = 0
    for (let k = 0; k < s.bodies.length; k++) { const b = s.bodies[k]; if (b.by === 3 && abs(b.x - m.x) < 0.05 && abs(b.z - m.z) < 0.05) this.onShoulder(x, y + o.bob, z, f, n++) }
  }
  /** On horseback: the horse steps, he goes with its back and keeps his weapon low. */
  private saddled(m: Mate, i: number, q: Walkers, body: Pool, arm: Pool, pivot: readonly number[], seat: number, dt: number, time: number, late: number, flash: number) {
    const { x, y, z, face } = q, v = i % 3, run = late ? 0 : clamp(m.speed / 7), phase = q.stride(i, run * (this.pace.get(`ngua-${v}`) ?? 9.5) * (0.6 + 0.05 * m.speed), dt), bob = 0.09 * sin(phase - 1.2) * run + 0.012 * sin(time * 1.7 + i), tip = -0.05 * sin(phase - 0.7) * run
    this.pools.get(`ngua-${v}`).put(x, y, z, face, seat, seat, seat, 0, phase, STILL, 0, 0, 0)
    this.sw.x = -0.25; this.sw.y = this.sw.z = this.sw.push = 0
    const pitch = 0.05 + 0.16 * run + tip
    if (!body.put(x, y + PERCH * seat + bob, z, face, 1, 1, 1, flash, 0, STILL, 0, pitch)) return
    this.limb(arm, pivot, x, y + PERCH * seat + bob, z, face, pitch, 0, 1, 0, flash)
  }
  /** The weapon arm hangs on the body and goes with it. */
  private limb(arm: Pool, p: readonly number[], x: number, y: number, z: number, yaw: number, pitch: number, roll: number, sy: number, phase: number, flash: number) {
    const s = this.sw
    A.makeRotationFromEuler(E.set(pitch, yaw, roll, 'YXZ')); A.elements[4] *= sy; A.elements[5] *= sy; A.elements[6] *= sy; A.setPosition(x, y, z)
    B.makeRotationFromEuler(E.set(s.x, s.y, s.z, 'YXZ')).setPosition(p[0], p[1], p[2] + s.push)
    arm.copy(A.multiply(B).elements, 0, phase, flash, STILL)
  }
  private onShoulder(x: number, y: number, z: number, face: number, i: number) {
    const s = i % 2 ? -0.34 : 0.34, sn = sin(face), cs = cos(face)
    this.pools.get('mat-0').put(x + s * cs - 0.05 * sn, y + 1.32 + (i >> 1) * 0.36, z - s * sn - 0.05 * cs, face, 0.94, 0.94, 0.94, 0, i, STILL, 0, 0.08)
  }

  /** He sinks down; two of the village lift him on a stretcher and carry him to the fire, where he lies until morning. */
  private fallen(m: Mate, q: Walkers, i: number, body: Pool, arm: Pool, pivot: readonly number[], dt: number, time: number, late: number) {
    const { x, y, z, face } = q, sn = sin(face), cs = cos(face), hurt = m.hurtT + late, t = clamp(hurt / DROP), u = t * t, up = hurt < LIFTED ? 0 : smooth(LIFTED, LIFTED + 0.6, hurt), go = m.speed > 0.2 && !late
    const high = up * (go ? 0.92 : 0.3), step = go ? 0.03 * sin(time * 11) : 0, lie = y + 0.26 * u + high + step
    this.sw.x = -0.2 * u; this.sw.y = this.sw.z = this.sw.push = 0
    // on his back, his feet toward where he goes
    body.put(x + sn * 0.95 * u, lie, z + cs * 0.95 * u, face, 1, 1, 1, 0, 0, STILL, 0, -1.52 * u)
    this.limb(arm, pivot, x + sn * 0.95 * u, lie, z + cs * 0.95 * u, face, -1.52 * u, 0, 1, 0, 0)
    if (up <= 0) return
    this.pools.get('cang-0').put(x, y + high + step, z, face, 1, 1, 1, 0, 0, STILL)
    if (!go) return
    const phase = q.stride(i, 11, dt)
    for (const [v, d] of [[0, 2.05], [2, -2.05]] as const) this.pools.get(`folk-${v}`).put(x + sn * d, y, z + cs * d, face, up, up, up, 0, phase + v, STILL)
  }

  // ---------------------------------------------------------------- the villagers

  private village(w: World, beat: Beat, dt: number, time: number) {
    const s = w.s, q = this.folk, glad = s.phase === 'thang', low = this.low
    for (let k = 0; k < s.folk.length; k++) {
      const v = s.folk[k], i = v.id & 255, kind = v.id & 3
      q.at(i, v.id, v.x, v.y, v.z, v.face, beat)
      const work = v.state === 'lam'
      // while he works what he has gathered stands on the ground beside him
      low[i] += ((work ? 1 : 0) - low[i]) * (1 - exp(-9 * dt))
      // indoors
      if (v.state === 'tron' && v.t > 0.4) continue
      const { x, y, z, face } = q, size = v.state === 'tron' ? 1 - smooth(0, 0.4, v.t) : 1, late = later(s), speed = late ? 0 : v.speed
      if (!Sight.reaches(x, y, z, 3.4)) continue
      const pool = this.pools.get(`folk-${kind}`), pace = this.pace.get(`folk-${kind}`)!, step = q.stride(i, min(speed / 3, 2) * pace, dt)
      const o = this.folkLife.step(i, speed, face, step, v.id, time, late ? 0 : dt, v.state === 'ranh' && !glad)
      let up = o.up, pitch = o.pitch, roll = o.roll, sy = o.sy, phase = step, tool: ToolName | null = null, turn = 0
      if (glad) { const t = abs(sin(time * 5 + v.id)); up = t * 0.5; sy = 0.93 + 0.13 * t }
      else if (v.state === 'tron' && speed > 0.2) pitch += 0.14
      else if (work && !late) {
        if (v.job === 'xac') { const t = min(1, v.t / 0.5); pitch = 0.75 * sin(t * PI); sy = 1 - 0.1 * sin(t * PI) }
        else if (v.job === 'ruong') { const t = sin(time * 2.6 + v.id * 1.7); pitch = 0.42 + 0.13 * t; sy = 1 + 0.03 * t; tool = 'liem'; turn = 0.7 + 0.45 * t; phase = PI / 2 * t }
        else {
          const h = stroke((v.t % FOLK_BLOW) / FOLK_BLOW)
          pitch = h.pitch; sy = h.sy; up = h.up; turn = h.tool; phase = -h.arm * (PI / 2)
          tool = v.job === 'sua' ? 'bua' : this.toolFor(w, v.target)
        }
      }
      const f = face + o.yaw, wide = size * (1 + (1 - sy) * 0.55)
      if (!pool.put(x, y + up, z, f, wide, size * sy, wide, 0, phase, STILL, 0, pitch, roll)) continue
      const small = kind === 3 ? 0.8 : 1
      if (tool) {
        // in the right fist, and it goes wherever the body goes
        A.makeRotationFromEuler(E.set(pitch, f, roll, 'YXZ')).setPosition(x, y + up, z)
        B.makeRotationFromEuler(E.set(turn, 0, 0.12, 'YXZ')).setPosition(-0.38 * small, 0.57 * small, (0.08 + 0.2 * sin(phase)) * small)
        this.pools.get(`tool-${tool}`).copy(A.multiply(B).elements, 0, 0)
      }
      if (!v.carry) continue
      if (v.carry === 'xac') { for (let n = 0; n < max(1, v.load); n++) this.onShoulder(x, y - 0.06 - (1 - small) * 1.1 + o.bob, z, f, n); continue }
      if (v.carry === 'tien') continue
      const b = BUNDLE[v.carry], load = this.pools.get(`load-${b}`), d = b === 'dong' ? 0 : low[i], sn = sin(f), cs = cos(f)
      // a basket on the back goes with the back; a pole lies on the shoulder beside the neck, whoever carries it
      if (b === 'dong') { load.put(x, y + up, z, f, small, small * sy, small, 0, v.id, 0, 0, pitch, roll); continue }
      const side = d * 0.6 + (kind === 3 ? 0.1 : 0.05), sink = lerp(kind === 3 ? -0.03 : 0.02, DOWN[b] * small, d)
      load.put(x + side * cs, y + (up * 0.7 + o.bob) * (1 - d) - sink, z - side * sn, f, small, small, small, 0, v.id, 0, 0, o.sway * (1 - d) + 0.04 * (1 - d), roll * 0.5 * (1 - d))
    }
  }
  /** seen from what he works at */
  private toolFor(w: World, id: number): ToolName | null {
    for (const n of w.s.wilds) if (n.id === id) return n.kind === 'tranh' || n.kind === 'luaMa' ? 'liem' : n.kind === 'cay' || n.kind === 'lim' || n.kind === 'tre' ? 'riu' : n.kind === 'da' || n.kind === 'dong' || n.kind === 'sat' ? 'cuoc' : null
    return null
  }
}
const A = new THREE.Matrix4(), B = new THREE.Matrix4(), E = new THREE.Euler()
