/** Our own: the chieftain, the generals, the villagers, and what all of them carry. */
import * as THREE from 'three'
import { Geo } from '../../render/geo.ts'
import { pal } from '../../render/palette.ts'
import { Sight } from '../../render/sight.ts'
import { clamp, smooth } from '../../core/math.ts'
import { makeHero, type AnyHero } from '../../models/hero.ts'
import { bundleModel, villagerModel } from '../../models/world.ts'
import type { Res as OldRes } from '../../core/types.ts'
import { CHOP, NODE } from '../core/data.ts'
import { HEROES, WATER, type HeroId, type Mate, type Res, type Self, type World } from '../core/types.ts'
import { heroModel } from '../models/heroes.ts'
import { swingAt, type Swing } from '../models/figure.ts'
import { Pool, Pools, STILL, Walkers, later, type Beat } from './crowd.ts'

const { sin, cos, max, min, abs, exp, PI } = Math
/** goods for which there is no bundle of their own go on the shoulder as the nearest there is */
const BUNDLE: Record<Exclude<Res, 'tien'>, OldRes> = { go: 'tre', tre: 'tre', rom: 'lua', lua: 'lua', da: 'da', dong: 'dong', sat: 'dong' }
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
      if (what === 'load') return new Pool(scene, bundleModel(id as OldRes), 16)
      return new Pool(scene, what === 'mat' ? matRoll() : stretcher(), 16)
    })
  }

  *build() {
    for (const id of HEROES) { this.pools.get(`body-${id}`); this.pools.get(`arm-${id}`); yield id }
    for (const v of [0, 1, 2, 3]) { this.pools.get(`folk-${v}`); yield v }
    for (const r of ['tre', 'da', 'dong', 'lua']) this.pools.get(`load-${r}`)
    this.pools.get('mat-0'); this.pools.get('cang-0'); yield 'mang'
    this.hero.build(); yield 'thuLinh'
  }

  clear() { this.me.forget(); this.men.forget(); this.folk.forget(); this.job[0] = this.job[1] = -1 }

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
      const p = (this.pal = makeHero({ bare: true })), done = new Set<THREE.BufferGeometry>()
      p.group.traverse(o => {
        const g = (o as THREE.Mesh).geometry, a = g?.attributes.aPal
        if (!a || done.has(g)) return
        done.add(g)
        for (let i = 0; i < a.count; i++) { const k = DYE.get(a.getX(i)); if (k !== undefined) a.setX(i, k) }
        a.needsUpdate = true
      })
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
    h.alert = s.phase === 'giac' || s.foes.n > 0
    h.onFoot = !s.marks.ngua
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
    const phase = q.stride(i, late ? 0 : min(m.speed / 4.6, 1.8) * (this.pace.get(m.id) ?? 10), dt)
    let up = 0, pitch = 0, roll = 0, sy = 1
    const skill = m.skillT + late < SKILL, t = skill ? (m.skillT + late) / SKILL : (m.hitT + late) / BLOW
    // his great move: he leaps into it, and the weapon comes from high above
    if (skill) { up = 0.55 * sin(min(1, t / 0.42) * PI); pitch = -0.16 * sin(min(1, t / 0.4) * PI) + 0.24 * smooth(0.3, 0.42, t) * (1 - smooth(0.6, 1, t)) }
    else if (t < 1) pitch = (model.swing === 'ban' ? -0.07 : 0.17) * smooth(0.1, 0.4, t) * (1 - smooth(0.5, 1, t))
    if (hurt < 0.5) { const k = exp(-hurt * 12); pitch -= 0.2 * k; sy -= 0.12 * k }
    if (m.speed > 0.4) pitch += min(0.12, m.speed * 0.014)
    else if (s.phase === 'thang') { up = abs(sin(time * 4.2 + i)) * 0.35 } else sy += 0.008 * sin(time * 1.9 + i * 2)
    swingAt(skill && model.swing === 'vung' ? 'chem' : model.swing, skill || t < 1 ? t : 9, this.sw)
    if (s.phase === 'thang' && t >= 1) this.sw.x = -2.2
    if (!body.put(x, y + up, z, face, 1, sy, 1, flash, phase, STILL, 0, pitch, roll)) return
    this.limb(arm, model.arm.pivot, x, y + up, z, face, pitch, roll, sy, phase, flash)
    // by the side of the road he helps to bring them in
    let n = 0
    for (let k = 0; k < s.bodies.length; k++) { const b = s.bodies[k]; if (b.by === 3 && abs(b.x - m.x) < 0.05 && abs(b.z - m.z) < 0.05) this.onShoulder(x, y, z, face, n++) }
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
    const s = w.s, q = this.folk, glad = s.phase === 'thang'
    for (let k = 0; k < s.folk.length; k++) {
      const v = s.folk[k], i = v.id & 255
      q.at(i, v.id, v.x, v.y, v.z, v.face, beat)
      // indoors
      if (v.state === 'tron' && v.t > 0.4) continue
      const { x, y, z, face } = q, pool = this.pools.get(`folk-${v.id % 4}`), pace = this.pace.get(`folk-${v.id % 4}`)!, size = v.state === 'tron' ? 1 - smooth(0, 0.4, v.t) : 1
      const work = v.state === 'lam', phase = q.stride(i, min(v.speed / 3, 2) * pace, dt), beatT = time * 5.4 + v.id
      if (!pool.put(x, y + (glad ? abs(sin(time * 5 + v.id)) * 0.5 : 0), z, face, size, size, size, 0, phase, STILL, 0, work ? 0.12 + abs(sin(beatT)) * 0.32 : v.state === 'tron' && v.speed > 0.2 ? 0.2 : 0)) continue
      if (!v.carry) continue
      if (v.carry === 'xac') for (let n = 0; n < max(1, v.load); n++) this.onShoulder(x, y - 0.06, z, face, n)
      else if (v.carry !== 'tien') this.pools.get(`load-${BUNDLE[v.carry]}`).put(x, y, z, face, 1, 1, 1, 0, v.id)
    }
  }
}
const A = new THREE.Matrix4(), B = new THREE.Matrix4(), E = new THREE.Euler()
