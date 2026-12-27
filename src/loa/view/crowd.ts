/**
 * The many: foes by the thousand, those that lie on the field, and their three generals.
 *
 * Nothing here makes an object while the game runs. A foe is a row in the columns of the rules; it is written straight into
 * the row of an instanced buffer, its matrix worked out by hand. `Pool` is that buffer and serves all the rest of the view
 * too; `Beat` tells how far the picture stands between two steps of the rules, which come only thirty times a second.
 */
import * as THREE from 'three'
import { Fires } from '../fx/blaze.ts'
import { LITE, addInstanceAttr, uber, type UberMaterial, type Who } from '../../render/uber.ts'
import { Sight } from '../../render/sight.ts'
import { weld } from '../../render/weld.ts'
import { TAU, clamp, smooth, wrapAngle } from '../../core/math.ts'
import { FOE, STEP } from '../core/data.ts'
import { DO, FOES, isBeast, isBoss, isDead, type Body, type BossKind, type FoeKind, type Land, type State, type World } from '../core/types.ts'
import type { BossFigure, BossPose, FoeModel } from '../models/types.ts'
import { foeModel } from '../models/foes.ts'
import { makeBoss } from '../models/bosses.ts'

const { sin, cos, exp, max, min, sqrt, PI } = Math

// ------------------------------------------------------------------ one shape, many copies

const coats = new Map<number, UberMaterial>()
/** All pools of one kind wear the same coat, so that the card hears about light and weather once. `fade`: may come apart in embers. */
const coat = (who: Who, fade: boolean) => { const k = who * 2 + (fade ? 1 : 0); let m = coats.get(k); if (!m) coats.set(k, (m = uber({ who, id: 0, fade }))); return m }

/** the colour a thought is drawn in: may it stand there or not */
export const uThought = { value: new THREE.Vector3(1.5, 1.3, 0.8) }
let gauze: UberMaterial | null = null
/**
 * The coat of what is not quite there: a house that is only planned, a tree that stands between the eye and the chieftain.
 * `gone` is the share of its dots that are left out, and `flash` how much it takes on the colour of a thought. It is the
 * common coat with two lines of its own; should those lines ever read otherwise, it is simply the common coat.
 */
const thin = () => {
  if (gauze) return gauze
  const m = uber({ who: 0, id: 0, fade: true }), f = m.fragmentShader, burn = f.indexOf('if(vI.w>0.){'), end = f.indexOf('#endif', burn), hot = /BY\(vec3\(2\.6,2\.3,1\.7\), vec3\(2\.4,1\.5,\.65\)\), hit\*\.8/
  if (burn > 0 && end > burn && hot.test(f)) {
    m.fragmentShader = (f.slice(0, burn) + 'if(grain(gl_FragCoord.xy)<vI.w) discard;\n  ' + f.slice(end)).replace(hot, 'uThought*BY(1.,.42)*(.45+.75*dot(alb,vec3(.6))), hit').replace('uniform float uWho;', 'uniform float uWho; uniform vec3 uThought;').replace('glow = max(glow, hit*.7);', '')
    m.uniforms.uThought = uThought
  }
  return (gauze = m)
}

export interface PoolOpts { who?: Who; fade?: boolean; /** throws no shadow; is not mirrored in the water */ noShade?: boolean; noMirror?: boolean; /** another shape to throw the shadow */ shade?: THREE.BufferGeometry }

/**
 * Begin, put, end: every frame anew. The turn is yaw, then pitch (tips the front down), then roll (lifts its left side).
 * `flash` 0..1 white hot, `phase` where its limbs are, `pace` how fast they go by themselves: 0 is the wind, STILL is
 * not at all, for those whose phase is counted here. `gone` 0..1 comes apart.
 */
export const STILL = 1e-6
/** When the fire is out the rules stand still, and with them all clocks of blows and wounds. The picture goes on: so many seconds later. */
export const later = (s: State) => (s.phase === 'thua' ? s.t : 0)
export class Pool {
  n = 0
  mesh: THREE.InstancedMesh
  /** how far the shape reaches from where it stands */
  readonly reach: number
  private m!: Float32Array
  private a!: Float32Array
  private attr!: THREE.InstancedBufferAttribute
  private cap: number
  private scene: THREE.Object3D
  private o: PoolOpts
  private shade: THREE.BufferGeometry
  private veil: Pool | null = null
  private idea: Pool | null = null
  private gauze = false
  /** the fires that burn on it: place in it and height, four numbers each */
  private fires: readonly number[] | null = null

  /** `like`: the same shape once more in the thin coat, see `thin` */
  constructor(scene: THREE.Object3D, geo: THREE.BufferGeometry, cap = 8, o: PoolOpts = {}, like?: Pool) {
    this.scene = scene; this.cap = cap; this.o = o
    if (like) {
      const g = new THREE.BufferGeometry(), from = like.mesh.geometry
      for (const k in from.attributes) if (k !== 'iA') g.setAttribute(k, from.attributes[k])
      g.setIndex(from.index)
      this.reach = like.reach; this.shade = like.shade; this.gauze = true
      if (!o.noShade) this.fires = like.fires
      this.mesh = this.make(g)
      return
    }
    this.fires = geo.userData.fires ?? null
    const p = geo.attributes.position; let far = 0
    for (let i = 0; i < p.count; i++) far = max(far, p.getX(i) ** 2 + p.getY(i) ** 2 + p.getZ(i) ** 2)
    this.reach = sqrt(far) + 0.3
    const w = weld(geo)
    this.shade = o.shade ? weld(o.shade).shade : w.shade
    this.mesh = this.make(w.body)
  }

  private make(geo: THREE.BufferGeometry) {
    const { o } = this, m = new THREE.InstancedMesh(geo, this.gauze ? thin() : coat(o.who ?? 0, !!o.fade), this.cap)
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.count = 0; m.visible = false
    this.attr = addInstanceAttr(m)
    if (o.noShade) m.userData.noShade = true
    else {
      const g = new THREE.BufferGeometry()
      for (const k in this.shade.attributes) g.setAttribute(k, this.shade.attributes[k])
      g.setIndex(this.shade.index); g.setAttribute('iA', this.attr)
      m.userData.shade = g
    }
    if (o.noMirror) m.userData.noMirror = true
    this.m = m.instanceMatrix.array as Float32Array; this.a = this.attr.array as Float32Array
    // the last corner never changes, so it is written once
    for (let i = 15; i < this.m.length; i += 16) this.m[i] = 1
    this.scene.add(m)
    return m
  }
  private grow() {
    const old = this.mesh, m = this.m, a = this.a
    this.cap *= 2
    this.mesh = this.make(old.geometry)
    this.m.set(m); this.a.set(a)
    for (let i = 15; i < this.m.length; i += 16) this.m[i] = 1
    this.scene.remove(old); old.dispose()
  }

  /** The same shape in the thin coat: what is put into this one may be seen through, by its `gone`. Goes along with begin and end. */
  thin(): Pool { return (this.veil ??= new Pool(this.scene, this.mesh.geometry, 4, this.o, this)) }
  /** and once more for what is only being thought about, which throws no shadow */
  thought(): Pool { return (this.idea ??= new Pool(this.scene, this.mesh.geometry, 4, { noShade: true, noMirror: true }, this)) }

  begin() { this.n = 0; this.veil?.begin(); this.idea?.begin() }

  /** false where it cannot be seen */
  put(x: number, y: number, z: number, yaw: number, sx = 1, sy = sx, sz = sx, flash = 0, phase = 0, pace = 0, gone = 0, pitch = 0, roll = 0): boolean {
    if (!Sight.reaches(x, y, z, this.reach * max(sx, sy, sz))) return false
    if (this.n >= this.cap) this.grow()
    const e = this.m, i = this.n * 16, a = this.a, j = this.n * 4, c = cos(yaw), d = sin(yaw)
    if (pitch === 0 && roll === 0) {
      e[i] = c * sx; e[i + 1] = 0; e[i + 2] = -d * sx
      e[i + 4] = 0; e[i + 5] = sy; e[i + 6] = 0
      e[i + 8] = d * sz; e[i + 9] = 0; e[i + 10] = c * sz
    } else {
      const p = sin(pitch), q = cos(pitch), r = sin(roll), t = cos(roll)
      e[i] = (c * t + d * p * r) * sx; e[i + 1] = q * r * sx; e[i + 2] = (c * p * r - d * t) * sx
      e[i + 4] = (d * p * t - c * r) * sy; e[i + 5] = q * t * sy; e[i + 6] = (d * r + c * p * t) * sy
      e[i + 8] = d * q * sz; e[i + 9] = -p * sz; e[i + 10] = c * q * sz
    }
    e[i + 12] = x; e[i + 13] = y; e[i + 14] = z
    a[j] = flash; a[j + 1] = phase; a[j + 2] = pace; a[j + 3] = gone
    this.n++
    const f = this.fires
    if (f && gone < 0.5) for (let k = 0; k < f.length; k += 4) Fires.add(x + f[k] * e[i] + f[k + 1] * e[i + 4] + f[k + 2] * e[i + 8], y + f[k] * e[i + 1] + f[k + 1] * e[i + 5] + f[k + 2] * e[i + 9], z + f[k] * e[i + 2] + f[k + 1] * e[i + 6] + f[k + 2] * e[i + 10], f[k + 3] * sy, phase + k)
    return true
  }

  /** A limb of the one last put into `body`: it hangs at `p` in him, is thrust forward by `push`, out by `lift`, and turned about its joint, `x` down and forward, `y` across. */
  joint(body: Pool, p: readonly number[], push: number, lift: number, x: number, y: number) {
    if (this.n >= this.cap) this.grow()
    const b = body.m, k = (body.n - 1) * 16, e = this.m, i = this.n * 16, px = p[0], py = p[1] + lift, pz = p[2] + push, cx = cos(x), sx = sin(x), cy = cos(y), sy = sin(y)
    for (let j = 0; j < 3; j++) {
      const u = b[k + j], v = b[k + 4 + j], w = b[k + 8 + j]
      // turned across first, then down
      const a0 = u * cy - w * sy, a2 = u * sy + w * cy
      e[i + j] = a0; e[i + 4 + j] = v * cx + a2 * sx; e[i + 8 + j] = a2 * cx - v * sx
      e[i + 12 + j] = b[k + 12 + j] + u * px + v * py + w * pz
    }
    for (let j = 0, q = (body.n - 1) * 4, a = this.n * 4; j < 4; j++) this.a[a + j] = body.a[q + j]
    this.n++
  }

  /** The same with a matrix that is there already, from `lay` or a Matrix4; `at` the place of its first number. Its last corner is its size. */
  copy(from: ArrayLike<number>, at: number, phase: number, flash = 0, pace = 0, gone = 0) {
    if (!Sight.reaches(from[at + 12], from[at + 13], from[at + 14], this.reach * from[at + 15])) return
    if (this.n >= this.cap) this.grow()
    const e = this.m, i = this.n * 16, a = this.a, j = this.n * 4
    for (let k = 0; k < 15; k++) e[i + k] = from[at + k]
    a[j] = flash; a[j + 1] = phase; a[j + 2] = pace; a[j + 3] = gone
    this.n++
  }

  /** One copy too small to be seen stays in the picture until the next `begin`, while the card is warmed up: some drivers finish a shader only when it draws. */
  rehearse() { this.begin(); lay(NOWHERE, 0, 0, -40, 0, 0, 1e-4); this.copy(NOWHERE, 0, 0); this.end() }

  end() {
    this.veil?.end(); this.idea?.end()
    const m = this.mesh, n = this.n
    m.count = n; m.visible = n > 0
    if (!n) return
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true
    this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, n * 4); this.attr.needsUpdate = true
  }
}

const NOWHERE = new Float32Array(16)
const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), M = new THREE.Matrix4()
/** Works out a matrix for `Pool.copy`; its last corner keeps the size. */
export function lay(out: Float32Array, at: number, x: number, y: number, z: number, yaw: number, s: number, sy = s, pitch = 0, roll = 0) {
  M.compose(P.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')), S.set(s, sy, s)).toArray(out, at)
  out[at + 15] = max(s, sy)
}

/** Pools by name, made when first asked for or beforehand with `get`. */
export class Pools<K extends string> {
  private all = new Map<K, Pool>()
  private list: Pool[] = []
  private make: (k: K) => Pool
  constructor(make: (k: K) => Pool) { this.make = make }
  get(k: K) { let p = this.all.get(k); if (!p) { p = this.make(k); this.all.set(k, p); this.list.push(p) } return p }
  begin() { for (let i = 0; i < this.list.length; i++) this.list[i].begin() }
  end() { for (let i = 0; i < this.list.length; i++) this.list[i].end() }
}

/** What stands between the eye and the chieftain is seen through. Set once a frame by the view. */
export const Cover = {
  on: false, x: 0, y: 0, z: 0, sn: 0, cs: 1, tan: 1,
  set(on: boolean, x: number, y: number, z: number, yaw: number, pitch: number) { this.on = on; this.x = x; this.y = y; this.z = z; this.sn = sin(yaw); this.cs = cos(yaw); this.tan = Math.tan(max(0.3, pitch)) },
  /** 0..1: how much a thing there, `r` wide and `h` high, hides him. `hang`: how far it reaches toward the eye above him when it stands behind him, as crowns do */
  by(x: number, y: number, z: number, r: number, h: number, hang = 0) {
    const dx = x - this.x, dz = z - this.z
    if (!this.on || dx > 16 || dx < -16 || dz > 16 || dz < -16) return 0
    const t = dx * this.sn + dz * this.cs, side = Math.abs(dx * this.cs - dz * this.sn), far = (h + y - this.y - 0.9) / this.tan + r
    return smooth(r + 1.2, r + 0.1, side) * smooth(far + 0.5, far - 0.6, t) * smooth(-0.7 - hang, 0.3 - hang, t)
  },
}

// ------------------------------------------------------------------ between two steps

/**
 * The rules go in steps of a thirtieth of a second and the screen in its own time. Whoever moves is drawn on the way from
 * where he stood a step ago to where he stands now. `n`: steps since the last picture, `k`: how far on that way.
 */
export class Beat {
  n = 0; k = 1
  private last = -1
  private since = 0
  tick(time: number, dt: number) {
    const d = time - this.last
    if (this.last < 0 || d < -1e-6 || d > 1) { this.n = 1; this.since = 0; this.k = 1; this.last = time; return }
    this.n = Math.round(d / STEP)
    if (this.n) this.last = time
    this.since = clamp(this.since + dt - this.n * STEP, 0, STEP)
    this.k = this.since / STEP
  }
  forget() { this.last = -1 }
}

/** Where a row of walkers was and is. `i` is a place in the table, `id` whose it is: another one starts afresh. */
export class Walkers {
  readonly id: Int32Array
  private a: Float32Array
  private b: Float32Array
  /** where they are to be drawn; how far their limbs have come */
  x = 0; y = 0; z = 0; face = 0
  readonly phase: Float32Array
  constructor(n: number) { this.id = new Int32Array(n).fill(-1); this.a = new Float32Array(n * 4); this.b = new Float32Array(n * 4); this.phase = new Float32Array(n) }
  forget() { this.id.fill(-1) }
  /** true when he was not known before */
  at(i: number, id: number, x: number, y: number, z: number, face: number, beat: Beat): boolean {
    const { a, b } = this, j = i * 4
    let fresh = this.id[i] !== id
    if (fresh || (x - b[j]) ** 2 + (z - b[j + 2]) ** 2 > 16) {
      if (fresh) { this.id[i] = id; this.phase[i] = (id * 2.399) % TAU }
      a[j] = b[j] = x; a[j + 1] = b[j + 1] = y; a[j + 2] = b[j + 2] = z; a[j + 3] = b[j + 3] = face
    } else if (beat.n) {
      const q = 1 / beat.n
      a[j] = x - (x - b[j]) * q; a[j + 1] = y - (y - b[j + 1]) * q; a[j + 2] = z - (z - b[j + 2]) * q; a[j + 3] = face - wrapAngle(face - b[j + 3]) * q
      b[j] = x; b[j + 1] = y; b[j + 2] = z; b[j + 3] = face
    }
    const k = beat.k
    this.x = a[j] + (b[j] - a[j]) * k; this.y = a[j + 1] + (b[j + 1] - a[j + 1]) * k; this.z = a[j + 2] + (b[j + 2] - a[j + 2]) * k
    this.face = a[j + 3] + wrapAngle(b[j + 3] - a[j + 3]) * k
    return fresh
  }
  /** Legs go as fast as the ground goes by, and come together when he stops. `w`: radians a second. */
  stride(i: number, w: number, dt: number): number {
    const p = this.phase
    if (w > 0.4) p[i] = (p[i] + w * dt) % (TAU * 64)
    else { const to = Math.round(p[i] / PI) * PI; p[i] += (to - p[i]) * min(1, dt * 9) }
    return p[i]
  }
}

// ------------------------------------------------------------------ foes

type Small = Exclude<FoeKind, BossKind>
const SMALL = FOES.filter(k => !isBoss(k)) as Small[], K = SMALL.length
const BOSSES = FOES.filter(isBoss), NO = Object.fromEntries(FOES.map((k, i) => [k, i])) as Record<FoeKind, number>
const col = (f: (k: Small) => number) => Float32Array.from(SMALL, f)
/** how fast each walks when he walks as he should; seconds the dead take to get up; how high he is */
const XE = SMALL.indexOf('xe'), NEM = SMALL.indexOf('nem')
const SPEED = col(k => FOE[k].speed), RISE = col(k => (k === 'xacKhong' ? 2.2 : isDead(k) ? 1.35 : 0))
/** how a blow is thrown: seconds it takes in all, how far he bends into it, how far he steps into it. Archers and sorcerers lean away */
const BLOW = col(k => (k === 'xe' ? 1.3 : k === 'nem' ? 1.1 : k === 'xacKhong' ? 1.35 : k === 'cung' || k === 'phap' ? 0.7 : k === 'xac' || k === 'xacGiap' ? 0.72 : 0.62))
const BEND = col(k => (k === 'xe' ? 0 : k === 'nem' ? 0.1 : k === 'xacKhong' ? 0.5 : k === 'cung' || k === 'phap' ? -0.05 : k === 'ky' || k === 'xacKy' ? 0.05 : k === 'xac' || k === 'xacGiap' ? 0.14 : isBeast(k) ? -0.16 : 0.1))
const REACH = col(k => (k === 'xe' ? 1.1 : k === 'nem' ? -0.3 : k === 'xacKhong' ? 0.8 : k === 'cung' || k === 'phap' ? -0.05 : k === 'ky' || k === 'xacKy' ? 0.3 : isBeast(k) ? 0.55 : 0.12))
/** what his arm does: a spear is levelled and driven home, a sabre comes down from above, a staff is raised, the dead claw */
const ARM = SMALL.map(k => (k === 'bo' || k === 'ky' ? 1 : k === 'khien' ? 2 : k === 'phap' ? 3 : k === 'xac' || k === 'xacKy' || k === 'xacGiap' ? 4 : 0))
/** how far a spear has to come down to lie level: the rider's nearly does */
const LEVEL = SMALL.map(k => (k === 'ky' ? 0.36 : 0.84))
/** the share of the move at which it lands: LAND in sim/army.ts */
const LAND = col(k => (k === 'xe' ? 0.7 : k === 'nem' ? 0.55 : k === 'xacKhong' ? 0.8 : k === 'cung' || k === 'phap' ? 0.35 : 0.24) ), DEAD = SMALL.map(k => isDead(k)), LONG = SMALL.map(k => k === 'ky' || k === 'xacKy' || k === 'xe' || k === 'nem' || isBeast(k))
for (let i = 0; i < K; i++) LAND[i] /= BLOW[i]

/** as many are drawn in full as this, the nearest to where the camera looks; the rest in twenty-odd strokes */
const FULL = LITE ? 110 : 620
/** never farther than this in full */
const CLOSE = 36
/** seconds a man takes to fall; that a general does; that the dead take to come apart */
const FALL = 0.5, BOSS_FALL = 3.2, CRUMBLE = 0.8
/** as many as in sim/army.ts, or two of them would share a place */
const SLOTS = 1 << 16, MASK = SLOTS - 1
const GONE = 256

/** A blow: back a little, into it, and home. `at`: where on the way it lands. */
export const thrust = (t: number, at: number) => (t < at * 0.55 ? -0.35 * sin((t / (at * 0.55)) * PI * 0.5) : t < at ? -0.35 + 1.35 * ((t - at * 0.55) / (at * 0.45)) ** 2 : max(0, 1 - ((t - at) / (1 - at)) ** 0.7))

/** where the arm is on its way: turned down, turned across, thrust forward, raised; and how the trunk turns after it */
export const J = { x: 0, y: 0, push: 0, lift: 0, twist: 0 }
/** `t` 0..1 of the move, `at` where it lands, `how` as in ARM */
export function swing(how: number, level: number, t: number, at: number) {
  // drawn back slowly, there in no time, a moment in it, and slowly home
  const back = smooth(0, at * 0.62, t), hit = clamp((t - at * 0.68) / (at * 0.32)) ** 2, home = smooth(at + 0.12, 1, t), k = 1 - home, d = (back - hit) * k, h = hit * k
  if (how === 1) { J.x = level * back * k; J.y = 0; J.push = -0.34 * d + 0.66 * h; J.lift = -0.1 * back * k; J.twist = -0.42 * d + 0.34 * h }
  else if (how === 2) { J.x = -1.25 * d + 1.35 * h; J.y = 0.25 * h; J.push = 0.2 * h; J.lift = 0.12 * d; J.twist = -0.35 * d + 0.3 * h }
  else if (how === 3) { J.x = -0.35 * d + 0.3 * h; J.y = 0; J.push = 0.12 * h; J.lift = 0.24 * back * k; J.twist = 0 }
  else { J.x = -1.15 * d + 0.75 * h; J.y = 0.35 * h; J.push = 0.3 * h - 0.1 * d; J.lift = 0.1 * d; J.twist = -0.3 * d + 0.4 * h }
}
export const REST = () => { J.x = J.y = J.push = J.lift = J.twist = 0 }

interface Puppet { p: BossFigure; id: number; /** 0 up and about, ..1 falling, 1 lying, ..2 fading */ k: number; /** the last picture he was needed for */ seen: number; /** the body he is now, or -1 */ body: number; s: BossPose; w: Walkers }

export class Crowd {
  /** how many are in the picture */
  drawn = 0
  private near: Pool[] = []
  private far: Pool[] = []
  private arms: (Pool | null)[] = []
  private down: Pool[] = []
  private model: FoeModel[] = []
  private scene: THREE.Scene
  private walk = new Walkers(SLOTS)
  private kind = new Uint8Array(SLOTS)
  private act = new Uint8Array(SLOTS)
  private seed = new Float32Array(SLOTS)
  private full = new Uint8Array(SLOTS)
  private stamp = new Int32Array(SLOTS)
  /** the picture each was last in: of a great host most are out of it, and nothing is worked out for those */
  private seen = new Int32Array(SLOTS)
  private shown = 1
  private round = 1
  /** who was there at the last step, to see who has gone since */
  private ids = new Int32Array(4096)
  private idN = 0
  private reach = CLOSE
  private hist = new Int32Array(CLOSE + 1)
  /** those that are just coming apart: place, heading, seconds, kind */
  private g = { n: 0, x: new Float32Array(GONE), y: new Float32Array(GONE), z: new Float32Array(GONE), f: new Float32Array(GONE), t: new Float32Array(GONE), s: new Float32Array(GONE), k: new Uint8Array(GONE), how: new Uint8Array(GONE) }
  /** matrices of those who lie still, by the last bits of their number */
  private lie = new Float32Array(2048 * 16)
  private lieId = new Int32Array(2048).fill(-1)
  private lieX = new Float32Array(2048)
  private lieZ = new Float32Array(2048)
  private boss = new Map<BossKind, Puppet[]>()
  private turn = 0

  constructor(scene: THREE.Scene) { this.scene = scene }

  *build() {
    for (let k = 0; k < K; k++) this.kindOf(k), yield SMALL[k]
    for (const k of BOSSES) { this.puppet(k, -1); yield k }
    this.near[0].rehearse()
  }
  private kindOf(k: number) {
    if (this.near[k]) return
    const m = (this.model[k] = foeModel(SMALL[k])), many = SMALL[k] === 'bo' || SMALL[k] === 'xac', big = SMALL[k] === 'xe' || SMALL[k] === 'nem' || SMALL[k] === 'xacKhong'
    this.near[k] = new Pool(this.scene, m.geo, big ? 32 : many ? FULL : 256, { who: 1, fade: true, noMirror: true })
    this.arms[k] = m.arm ? new Pool(this.scene, m.arm.geo, many ? FULL : 256, { who: 1, fade: true, noMirror: true }) : null
    this.far[k] = new Pool(this.scene, m.far, big ? 32 : many ? 1200 : 400, { who: 1, fade: true, noMirror: true })
    this.down[k] = new Pool(this.scene, m.fallen, big ? 32 : many ? 512 : 128, { noMirror: true })
  }

  clear() {
    this.walk.forget(); this.stamp.fill(0); this.idN = 0; this.g.n = 0; this.left.length = 0; this.lieId.fill(-1)
    for (const all of this.boss.values()) for (const q of all) { q.id = -1; q.body = -1; q.k = 0; q.p.group.visible = false }
  }

  /** `x`, `z`: where the camera looks; `fine`: how many dots of the picture there are to a unit of the world; `night` 0..1 */
  sync(w: World, beat: Beat, dt: number, time: number, x: number, z: number, fine: number, night: number) {
    for (let k = 0; k < this.near.length; k++) if (this.near[k]) { this.near[k].begin(); this.far[k].begin(); this.down[k].begin(); this.arms[k]?.begin() }
    this.drawn = 0
    this.cx = x; this.cz = z
    if (beat.n) this.roll(w.s)
    this.foes(w, beat, dt, time, x, z, fine)
    this.crumble(dt)
    this.bodies(w); this.carrion(dt, w.land)
    this.chiefs(w, beat, dt, night)
    for (let k = 0; k < this.near.length; k++) if (this.near[k]) { this.near[k].end(); this.far[k].end(); this.down[k].end(); this.arms[k]?.end() }
  }

  /** The rows of the last step against those of this one: who is missing has fallen, burnt or gone aboard. */
  private roll(s: State) {
    const f = s.foes, { ids, stamp, walk } = this, r = ++this.round
    for (let i = 0; i < f.n; i++) stamp[f.id[i] & MASK] = r
    for (let i = 0; i < this.idN; i++) {
      const j = ids[i] & MASK, k = this.kind[j]
      if (stamp[j] === r || walk.id[j] !== ids[i] || k >= K || this.seen[j] !== this.shown) continue
      // the living leave a body, which falls by itself
      if (DEAD[k]) this.part(j, k, 0)
      else if (this.act[j] === DO.rut) this.part(j, k, 1)
      // out in the country they are left where they fell, and the ground takes them after a while
      else if (this.den[j] && Math.hypot(this.px[j] - this.cx, this.pz[j] - this.cz) < 70) { this.left.push({ id: ids[i], kind: SMALL[k], x: this.px[j], y: this.py[j], z: this.pz[j], face: this.pf[j], t: 0, by: 0, seed: this.seed[j] }); if (this.left.length > 60) this.left.shift() }
    }
    if (f.n > ids.length) this.ids = new Int32Array(f.cap)
    this.ids.set(f.id.subarray(0, f.n)); this.idN = f.n
  }
  private den = new Int32Array(SLOTS)
  private left: Body[] = []
  private cx = 0
  private cz = 0
  private carrion(dt: number, land: Land) {
    const all = this.left
    for (let i = 0; i < all.length; i++) {
      const b = all[i], k = NO[b.kind], p = this.down[k]
      b.t += dt
      if (b.t > 18 || !p) { all.splice(i--, 1); continue }
      if (b.t < FALL) { this.fall(b, k, b.t); continue }
      const sink = max(0, b.t - 15) / 3
      this.bed(b, land, 0)
      this.lie[13] -= sink * sink * 0.9; this.lieId[0] = -1
      p.copy(this.lie, 0, b.seed * 9)
    }
  }
  private px = new Float32Array(SLOTS)
  private py = new Float32Array(SLOTS)
  private pz = new Float32Array(SLOTS)
  private pf = new Float32Array(SLOTS)
  private part(j: number, k: number, how: number) {
    const g = this.g
    if (g.n >= GONE) return
    const i = g.n++
    g.x[i] = this.px[j]; g.y[i] = this.py[j]; g.z[i] = this.pz[j]; g.f[i] = this.pf[j]; g.t[i] = 0; g.s[i] = this.seed[j]; g.k[i] = k; g.how[i] = how
  }

  private foes(w: World, beat: Beat, dt: number, time: number, cx: number, cz: number, fine: number) {
    const f = w.s.foes, n = f.n, { walk, hist } = this, land = w.land, late = later(w.s)
    // how far out the full figures go: as many as may be, less far when they are only specks anyway
    let sum = 0, r = 0
    for (; r < CLOSE && sum + hist[r] <= FULL; r++) sum += hist[r]
    const want = min(r, fine < 19 ? 0.001 : fine < 24 ? 26 : CLOSE)
    this.reach += clamp(want - this.reach, -1.6, 0.4)
    const R = this.reach, in2 = R * R, out2 = (R * 1.07) ** 2
    hist.fill(0)
    const last = this.shown++, now = this.shown, { seen } = this
    for (let i = 0; i < n; i++) {
      const k = f.kind[i]
      // a stride or two beyond the edge of the picture he is still followed, and walks in as one who was there
      if (k >= K || !(f.den[i] || Sight.reaches(f.x[i], f.y[i], f.z[i], 8))) continue
      const id = f.id[i], j = id & MASK
      if (seen[j] !== last) walk.id[j] = -1
      seen[j] = now
      const fresh = walk.at(j, id, f.x[i], f.y[i], f.z[i], f.face[i], beat)
      if (fresh) { this.kind[j] = k; this.seed[j] = f.seed[i]; this.full[j] = 0; this.den[j] = f.den[i] }
      this.act[j] = f.act[i]
      const x = walk.x, z = walk.z, face = walk.face, speed = late > 0 ? 0 : f.speed[i]
      let y = walk.y
      this.px[j] = x; this.py[j] = y; this.pz[j] = z; this.pf[j] = face
      const phase = walk.stride(j, min(speed / SPEED[k], 1.9) * this.pace(k), dt)
      // ---- near or far
      const d2 = (x - cx) ** 2 + (z - cz) ** 2
      const isNear = d2 < (this.full[j] ? out2 : in2)
      this.full[j] = isNear ? 1 : 0
      const pool = isNear ? this.near[k] : this.far[k]
      if (!pool) { this.kindOf(k); continue }
      if (!Sight.reaches(x, y, z, pool.reach)) continue
      const d = sqrt(d2) | 0
      hist[d < CLOSE ? d : CLOSE]++
      // ---- what he is doing
      const seed = f.seed[i], act = f.act[i], hurt = f.hurtT[i] + late, hit = f.hitT[i] + late, age = f.age[i] + late
      let pitch = 0, roll = 0, sx = 1, sy = 1, flash = 0, gone = 0, fx = 0, yaw = face
      REST()
      if (hit < BLOW[k]) { const t = thrust(hit / BLOW[k], LAND[k]); pitch += BEND[k] * t; fx = REACH[k] * t; if (ARM[k]) { swing(ARM[k], LEVEL[k], hit / BLOW[k], LAND[k]); yaw += J.twist; if (t > 0) sy -= 0.05 * t } }
      if (act === DO.choang) { roll += sin(time * 23 + seed * 40) * 0.17; pitch -= 0.12 }
      else if (act === DO.rut) pitch += 0.22
      if (hurt < 0.5) {
        // struck: squeezed flat, thrown back, and up again
        const q = exp(-hurt * 13), heavy = LONG[k] || k === 10 ? 0.35 : 1
        sx += 0.2 * q * heavy; sy -= 0.28 * q * heavy; pitch -= 0.26 * q * heavy
        // flesh shows red, wood and old bones white
        if (hurt < 0.14) flash = DEAD[k] || k === XE || k === NEM ? 0.5 : -0.7 + hurt * 3.5
      }
      if (f.burn[i] > 0) { gone = 0.27 + 0.05 * sin(time * 9 + seed * 50) }
      if (f.slow[i] > 0) { roll += sin(time * 5 + seed * 30) * 0.1; pitch += 0.12 }
      if (LONG[k] && isNear) pitch -= Math.atan((land.y(x + sin(face), z + cos(face)) - land.y(x - sin(face), z - cos(face))) * 0.5)
      if (age < RISE[k]) {
        // up out of the ground, arms first, shaking the earth off
        const t = age / RISE[k], u = 1 - (1 - t) ** 2.2
        y -= (1 - u) * (this.model[k].height + 0.1); roll += sin(time * 19 + seed * 50) * 0.13 * (1 - t); pitch -= 0.45 * (1 - u)
      } else if (age < 0.25) sx = sy = 0.4 + age * 2.4
      if (fx || yaw !== face) pool.put(x + sin(face) * fx, y, z + cos(face) * fx, yaw, sx, sy, sx, flash, phase, STILL, gone, pitch, roll)
      else pool.put(x, y, z, face, sx, sy, sx, flash, phase, STILL, gone, pitch, roll)
      if (isNear) this.limb(k)
      this.drawn++
    }
  }
  /** the right arm of the one just put in his place, as J says */
  private limb(k: number) { const a = this.arms[k]; if (a) a.joint(this.near[k], this.model[k].arm!.pivot, J.push, J.lift, J.x, J.y) }
  private pace(k: number) { return this.model[k] ? this.model[k].pace : 10 }

  /** The risen fall apart in embers; the living who reach their boats step out of the picture. */
  private crumble(dt: number) {
    const g = this.g
    for (let i = 0; i < g.n; i++) {
      const t = (g.t[i] += dt), k = g.k[i], span = g.how[i] ? 0.3 : k === 10 ? 1.7 : CRUMBLE
      if (t >= span) {
        const l = --g.n
        if (l !== i) { g.x[i] = g.x[l]; g.y[i] = g.y[l]; g.z[i] = g.z[l]; g.f[i] = g.f[l]; g.t[i] = g.t[l]; g.s[i] = g.s[l]; g.k[i] = g.k[l]; g.how[i] = g.how[l]; i-- }
        continue
      }
      const u = t / span
      if (g.how[i]) { this.far[k].put(g.x[i], g.y[i], g.z[i], g.f[i], 1 - u); continue }
      const side = g.s[i] < 0.5 ? 1 : -1
      REST()
      if (this.near[k].put(g.x[i], g.y[i] - u * 0.35, g.z[i], g.f[i], 1, 1 - u * 0.35, 1, max(0, 0.5 - u * 2), 0, STILL, 0.12 + u * 0.95, u * u * 0.7 * side, u * u * 0.5 * (g.s[i] - 0.5))) this.limb(k)
    }
  }

  // ---------------------------------------------------------------- those who lie there

  private bodies(w: World) {
    const all = w.s.bodies, { land } = w, { lie, lieId } = this, late = later(w.s)
    for (let i = 0; i < all.length; i++) {
      const b = all[i]
      if (b.by) continue // on somebody's shoulder: people.ts
      const k = NO[b.kind]
      if (k >= K) continue
      const p = this.down[k], j = b.id & 2047
      if (!p) { this.kindOf(k); continue }
      if (b.t + late < FALL) { this.fall(b, k, b.t + late); continue }
      if (lieId[j] !== b.id || this.lieX[j] !== b.x || this.lieZ[j] !== b.z) { lieId[j] = b.id; this.lieX[j] = b.x; this.lieZ[j] = b.z; this.bed(b, land, j * 16) }
      p.copy(lie, j * 16, b.seed * 9, b.t < FALL + 0.1 ? 0.1 : 0)
    }
  }
  /** He lies the way the ground lies. */
  private bed(b: Body, land: Land, at: number) {
    const f = yawOf(b), s = sin(f), c = cos(f), r = 0.8, y0 = land.y(b.x, b.z)
    const pitch = -Math.atan((land.y(b.x + s * r, b.z + c * r) - land.y(b.x - s * r, b.z - c * r)) / (2 * r)), roll = Math.atan((land.y(b.x + c * r, b.z - s * r) - land.y(b.x - c * r, b.z + s * r)) / (2 * r))
    lay(this.lie, at, b.x, max(b.y, y0) + 0.01 + b.seed * 0.03, b.z, f, 1, 1, pitch, roll)
  }
  /** Over backward, heels on the ground, and then he lies: the standing figure turns into the lying one on the way down. */
  private fall(b: Body, k: number, sec: number) {
    const t = sec / FALL, f = yawOf(b), s = sin(f), c = cos(f), near = this.near[k], big = LONG[k] ? 0.4 : 1
    if (t < 0.68) {
      const u = (t / 0.68) ** 1.7, a = b.face + wrapAngle(f - b.face) * u
      REST(); J.x = -0.7 * u
      if (near.put(b.x + s * 0.8 * u * big, b.y, b.z + c * 0.8 * u * big, a, 1, 1 - 0.1 * u, 1, max(0, 0.55 - t * 2), b.seed * 60, STILL, 0, -u * 1.38 * big, (b.seed - 0.5) * 0.5 * u)) this.limb(k)
    } else {
      const u = (t - 0.68) / 0.32
      this.down[k].put(b.x, b.y + 0.16 * sin(u * PI) * (1 - u), b.z, f, 1 + 0.08 * (1 - u), 0.8 + 0.2 * u + 0.12 * sin(u * PI), 1, 0, b.seed * 9)
    }
  }

  // ---------------------------------------------------------------- the three generals

  /** The figure this one wears, from his coming until he is carried away. id -1: only make sure there is one. */
  private puppet(kind: BossKind, id: number, body = -1): Puppet {
    let all = this.boss.get(kind)
    if (!all) this.boss.set(kind, (all = []))
    let q = id >= 0 ? all.find(o => o.id === id) : undefined
    if (!q && body >= 0) q = all.find(o => o.body === body) ?? all.find(o => o.k > 0 && o.body < 0)
    q ??= all.find(o => o.id < 0 && o.body < 0 && o.k === 0)
    if (!q) {
      const p = makeBoss(kind)
      p.group.visible = false; this.scene.add(p.group)
      q = { p, id: -1, k: 0, seen: 0, body: -1, w: new Walkers(1), s: { x: 0, y: 0, z: 0, face: 0, speed: 0, hp: 1, maxHp: 1, hurtT: 9, hitT: 9, age: 0, act: '', actT: 0 } }
      all.push(q)
    }
    return q
  }

  private chiefs(w: World, beat: Beat, dt: number, night: number) {
    const s = w.s, f = s.foes, r = ++this.turn, late = later(s)
    for (const c of s.chiefs) {
      let i = 0
      while (i < f.n && f.id[i] !== c.id) i++
      if (i === f.n) continue
      const q = this.puppet(c.kind, c.id), o = q.s
      if (q.id !== c.id) { q.id = c.id; q.k = 0; q.body = -1 }
      q.seen = r
      q.w.at(0, c.id, f.x[i], f.y[i], f.z[i], f.face[i], beat)
      o.x = q.w.x; o.y = q.w.y; o.z = q.w.z; o.face = q.w.face
      o.speed = late ? 0 : f.speed[i]; o.hp = f.hp[i]; o.maxHp = f.maxHp[i]; o.hurtT = f.hurtT[i] + late; o.hitT = f.hitT[i] + late; o.age = f.age[i] + late; o.act = late > 1.5 ? '' : c.act; o.actT = c.actT + late
      q.p.group.visible = Sight.reaches(o.x, o.y, o.z, q.p.height * 1.7)
      q.p.update(dt, o, night)
    }
    for (const all of this.boss.values()) for (const q of all) if (q.id >= 0 && q.seen !== r) { q.id = -1; q.k = 1e-4 }
    // where he fell he lies for as long as the rules say that somebody lies there
    for (const b of s.bodies) if (isBoss(b.kind)) {
      const q = this.puppet(b.kind, -1, b.id), o = q.s
      if (q.k === 0) { o.x = b.x; o.y = b.y; o.z = b.z; o.face = b.face; q.p.update(0, o, night); q.k = 0.99 }
      q.body = b.id
      if (!b.by) q.seen = r
    }
    for (const all of this.boss.values()) for (const q of all) if (q.id < 0 && q.k > 0) {
      q.k = q.k < 1 ? min(1, q.k + dt / BOSS_FALL) : q.seen === r ? 1 : q.k + dt / 0.8
      if (q.k >= 2) { q.k = 0; q.body = -1; q.p.group.visible = false; continue }
      q.p.group.visible = true
      q.p.die(dt, q.k)
    }
  }
  /** the general of that kind who is on the field, for the camera */
  chief(kind: BossKind) { return this.boss.get(kind)?.find(q => q.id >= 0)?.s ?? null }
}
/** those who fall together do not lie in rows */
const yawOf = (b: Body) => b.face + (b.seed - 0.5) * 1.5
