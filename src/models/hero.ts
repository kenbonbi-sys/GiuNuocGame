/**
 * Thủ lĩnh, the young chieftain: the one figure the player watches all game long. From the play camera one sees a red
 * cloak with a gold sun, a fan of gold feathers and a red beak that tells where the face is; all the rest is for close-ups.
 *
 * Each frame the state picks a pose for the legs and one for the arms, both write joint values into `pose.goal`, and
 * whatever gap a change of pose leaves melts away. Hands and feet are then reached with two-bone limbs, so a weapon
 * always sits in both fists and a foot on the ground stays where it is.
 */
import * as THREE from 'three'
import { uber } from '../render/uber.ts'
import type { Hero, Weapon } from '../core/types.ts'
import type { HeroPuppet } from './types.ts'
import { TAU, clamp, damp, lerp, smooth, wrapAngle } from '../core/math.ts'
import { Pose, aim, elbow, key, type Track } from './boss/kit.ts'
import { Geo } from '../render/geo.ts'
import { BONE, JOINT, flap, foot, foreArm, head, hips, shin, thigh, torso, upperArm, type Rank } from './hero/figure.ts'
import { pal } from '../render/palette.ts'
import { Cloak, Feathers, type Fall } from './hero/soft.ts'
import { ARMS, EMPTY, axe, axeIron, axeStone, type Arm, type Hold } from './hero/arms.ts'
import { Horse, SADDLE, STIRRUP } from './hero/horse.ts'

/** Everything the chieftain may fight with. The last two only exist in Loa Thành (src/loa): bare fists, and the axe as a weapon. */
export type AnyWeapon = Weapon | 'tay' | 'riu'
/**
 * The chieftain as either game knows him. Whatever is left out is as it always was in Giữ Nước, which leaves out
 * everything that may be left out here.
 */
export interface AnyHero extends Omit<Hero, 'weapon'> {
  weapon: AnyWeapon
  /** his axe: 0 he has none yet, 1 stone, 2 bronze (when not given), 3 iron */
  tool?: 0 | 1 | 2 | 3
  /** the weapon is in his hands by day too, before the first shot */
  alert?: boolean
  /** seconds since his last blow at what he works on, and between two of them: the stroke then lands when the rules say so */
  chopT?: number; beat?: number
  /** he works with bare hands (picks up, pulls, cuts grass) even if he has an axe */
  pluck?: boolean
  /** a dash is a leap on his own feet, not a ride on the iron horse */
  onFoot?: boolean
  /** he sits on his own horse, or stands in a boat with an oar */
  ride?: '' | 'ngua' | 'thuyen'
  /** what he wears, 1 a loincloth .. 5 all of it; left out, all */
  rank?: Rank
}
export interface AnyHeroPuppet extends Omit<HeroPuppet, 'update'> { update(dt: number, h: AnyHero, night: number): void }

/** Seconds between two strokes of the axe: the beat of the gathering rules (GATHER_EVERY in sim/hero.ts). */
const STROKE = 0.36
/**
 * Weight of the lines inside the figure. The hero is some 70 pixels tall and made of many small parts: at full weight
 * the ink would swallow the colours. The outline stays strong all the same, it takes its weight from the ground.
 */
const INK = 0.5
/** The last part of being down, when the hero is back at the drum and gets up. */
const RISE = 0.6

const JOINTS = [
  'hx', 'hy', 'hz', 'hp', 'hw', 'hr', // hips: place, then pitch, yaw, roll
  'tp', 'tw', 'tr', 'np', 'nw', 'nr', // chest and head, turned in the space of the group
  'lx', 'ly', 'lz', 'lp', 'rx', 'ry', 'rz', 'rp', 'fw', 'knee', // feet (left, right), their yaw, knees outward
  'bx', 'by', 'bz', 'gp', 'gw', 'gr', 'ep', 'ew', 'er', // right fist; how weapon and axe sit in it
  'ax', 'ay', 'az', 'both', 'elbow', // left fist when it is free; 1 = it holds the weapon too; elbows outward
  'wrap', 'out', 'open', // cloak and feathers
] as const
type Joint = (typeof JOINTS)[number]

/** One stroke of the axe, 0..1. It lands at 0: a flat swing from far right, so that it sweeps a wide arc on the screen. */
const CHOP = {
  turn: [[0, 0.25], [0.1, 0.5], [0.44, -1.85], [0.6, -2.05], [1, 0.25, 'in']],
  cock: [[0, 0.1], [0.1, 0.35], [0.42, -0.7], [0.62, -1.0], [0.88, -0.6], [1, 0.1]],
  y: [[0, 1.12], [0.12, 1.04], [0.5, 1.72], [0.62, 1.76], [1, 1.12, 'in']],
  chest: [[0, 0.4], [0.1, 0.52], [0.48, -0.7], [0.62, -0.82], [1, 0.4, 'in']],
  bow: [[0, 0.36], [0.12, 0.4], [0.5, 0.0], [0.62, -0.04], [1, 0.36, 'in']],
} satisfies Record<string, Track>

/** Two punches in turn, seconds since the blow counts: the arm is already on its way when it lands. `out` 1 = at full stretch. */
const PUNCH = { out: [[0, 0.45], [0.055, 1, 'in'], [0.12, 0.96], [0.4, 0]], turn: [[0, 0.1], [0.06, 0.62, 'in'], [0.16, 0.6], [0.46, 0]] } satisfies Record<string, Track>
/** The axe swept flat from one side to the other. `turn` is where it points, from the side it comes from to the other. */
const SWEEP = { turn: [[0, -0.85], [0.06, 0.1, 'in'], [0.17, 1.35, 'out'], [0.3, 1.5], [0.55, 1.62]], bow: [[0, 0.24], [0.07, 0.34], [0.3, 0.18], [0.55, 0.08]] } satisfies Record<string, Track>
/** seconds before the first blow at a new thing, in the rules of Loa Thành */
const WINDUP = 0.16

/** `bare`: the chieftain of Loa Thành, who starts with nothing. `build()` then forges the axes of stone and iron too. */
/** `dye` changes one pigment into another on all he wears and carries. */
export function makeHero(o: { bare?: boolean; dye?: Map<number, number> } = {}): AnyHeroPuppet {
  const group = new THREE.Group(), mat = uber({ who: 2 })
  const inked = new Set<THREE.BufferGeometry>()
  const inkOn = (geo: THREE.BufferGeometry) => {
    if (inked.has(geo)) return geo
    inked.add(geo)
    const a = geo.attributes.aLine.array, c = geo.attributes.aPal.array
    for (let i = 0; i < a.length; i++) a[i] *= INK
    if (o.dye) for (let i = 0; i < c.length; i++) c[i] = o.dye.get(c[i]) ?? c[i]
    return geo
  }
  const put = (geo: THREE.BufferGeometry, to: THREE.Object3D = group) => {
    const m = new THREE.Mesh(inkOn(geo), mat)
    m.frustumCulled = false; m.rotation.order = 'YXZ'
    to.add(m)
    return m
  }
  const mHips = put(hips().build()), mChest = put(torso().build()), mHead = put(head().build())
  const panel = flap().build(), mFront = put(panel, mHips), mBack = put(panel, mHips)
  mBack.rotation.y = Math.PI
  const gThigh = thigh().build(), gShin = shin().build(), gFoot = foot().build(), gUpper = upperArm().build()
  const legs = [1, -1].map(s => ({ s, a: put(gThigh), b: put(gShin), c: put(gFoot) }))
  const arms = [1, -1].map(s => ({ s, a: put(gUpper), b: put(foreArm(s).build()) }))
  const cloak = new Cloak(), feathers = new Feathers()
  const mCloak = put(cloak.live.geo), mFeathers = put(feathers.live.geo)
  // ---- what he wears, by rank; the last is what he was put together with
  const dyes = mCloak.geometry.attributes.aPal, full = Float32Array.from(dyes.array), vang = pal.vang
  type Suit = [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]
  const suits = new Map<Rank, Suit>([[5, [mHips.geometry, mChest.geometry, mHead.geometry, mFront.geometry, legs[0].b.geometry, arms[0].a.geometry, arms[0].b.geometry, arms[1].b.geometry]]])
  const suit = (k: Rank) => { let s = suits.get(k); if (!s) suits.set(k, (s = [hips(k), torso(k), head(k), flap(k), shin(k), upperArm(k), foreArm(1, k), foreArm(-1, k)].map(g => inkOn(g.build())) as Suit)); return s }
  let rank: Rank = 5
  const wear = (k: Rank) => {
    rank = k
    const s = suit(k)
    mHips.geometry = s[0]; mChest.geometry = s[1]; mHead.geometry = s[2]; mFront.geometry = mBack.geometry = s[3]
    for (const l of legs) l.b.geometry = s[4]
    for (const [i, a] of arms.entries()) { a.a.geometry = s[5]; a.b.geometry = s[6 + i] }
    mFeathers.visible = k > 1; feathers.wear(k === 2 ? 2 : k === 3 ? 5 : k === 4 ? 7 : 9, k === 5)
    // the cloak: none, then plain indigo, then red with a border, then with the star of the drums
    mCloak.visible = k > 2
    const cloth = pal.cham, red = o.dye?.get(pal.son) ?? pal.son
    for (let i = 0; i < full.length; i++) dyes.setX(i, k === 3 ? (full[i] === red || full[i] === vang ? cloth : pal.lamSam) : full[i])
    dyes.needsUpdate = true
    mCloak.geometry.setDrawRange(0, k < 5 ? cloak.plain : Infinity)
  }
  const horse = new Horse(), axes = new Map<number, THREE.Mesh>()
  const axeFor = (tier: number) => { let m = axes.get(tier); if (!m) axes.set(tier, (m = put(tier === 1 ? axeStone() : tier === 3 ? axeIron() : axe()))); return m }
  let mAxe = axeFor(2)
  group.add(horse.group)
  // his own horse and the oar exist only in Loa Thành
  const steed = o.bare ? new Horse(true) : null, oar = o.bare ? put(paddle()) : null
  if (steed) group.add(steed.group)
  if (oar) oar.visible = false
  let stroke_ = 0

  // weapons are built when first carried
  interface Gun extends Omit<Arm, 'geo'> { root: THREE.Group; cord: THREE.Mesh | null }
  const rack = new Map<AnyWeapon, Gun>()
  const gunFor = (w: AnyWeapon) => {
    let u = rack.get(w)
    if (!u && (w === 'tay' || w === 'riu')) rack.set(w, (u = { ...EMPTY, root: new THREE.Group(), cord: null }))
    if (!u) {
      w = w as Weapon
      const a = ARMS[w](), root = new THREE.Group()
      put(a.geo, root)
      const cord = a.string ? put(a.string.geo, root) : null
      if (cord) cord.position.set(...a.string!.at)
      group.add(root)
      rack.set(w, (u = { ...a, root, cord }))
    }
    return u
  }
  let kind: AnyWeapon = 'no', gun = gunFor(kind), swap = 9
  /** the axe is in the fist (1) or at the belt (0); with a weapon that can be slung it goes the other way than that one */
  let haft = 1
  /** which hand, or which side, the next blow comes from */
  let turn = 1, shot = 99

  // ---- what lives between frames
  const pose = new Pose<Joint>(JOINTS), g = pose.goal
  const vel = new THREE.Vector2(), last = new THREE.Vector3(), hipAt = new THREE.Vector3()
  const fall: Fall = { torso: mChest.matrix, hips: hipAt, wrap: 1.3, out: 0.36, floor: 0.05, gust: 0 }
  let t = 0, state = '', rate = 13, fresh = true, gait = 0, pace = 0, wet = 0, course = 0, back = false, due = 0, pull = 0, stow = 1, saddle = 0, since = 0

  // ---- poses

  /** Feet and hips: standing, walking, running, in any direction whatever the chest is doing. */
  const travel = (h: AnyHero) => {
    const go = smooth(0.2, 1.4, pace), run = smooth(1.2, 6.8, pace), duty = lerp(0.6, 0.31, run), half = stride(run) * duty * 0.5 * go
    const c = Math.cos(course), s = Math.sin(course), twist = Math.cos(gait * TAU) * go
    for (const [i, k] of [[0, 1], [1, -1]] as const) {
      const f = frac(gait + i * 0.5), down = f < duty, q = down ? f / duty : (f - duty) / (1 - duty)
      const z = down ? half * (1 - 2 * q) : half * (-1 + 2 * smooth(0, 1, q)) + run * 0.1 * Math.sin(q * Math.PI)
      const y = down ? 0 : key(q, STEP.y) * lerp(0.2, 0.52, run) * go * (1 + wet * 0.3)
      const p = (down ? key(q, STEP.roll) : key(q, STEP.kick)) * lerp(0.55, 1, run) * go
      const side = k * lerp(0.23, 0.15, run), x = side * c + z * s, zz = z * c - side * s + k * 0.05 * (1 - go)
      if (i) { g.rx = x; g.ry = y; g.rz = zz; g.rp = p } else { g.lx = x; g.ly = y; g.lz = zz; g.lp = p }
    }
    const beat = Math.cos((gait - duty / 2) * TAU * 2) * go
    g.fw = course; g.knee = 0.22
    g.hx = 0; g.hz = -0.03 * run
    g.hy = JOINT.waist - 0.02 - 0.05 * run * go - beat * lerp(-0.025, 0.115, run) - wet * 0.03 + (1 - go) * 0.012 * Math.sin(t * 2.2)
    g.hp = 0.08 * run * go; g.hw = clamp(course * 0.6, -0.8, 0.8) - twist * lerp(0.12, 0.22, run); g.hr = Math.sin(gait * TAU) * go * lerp(0.05, 0.04, run) * (1 + wet)
    // the chest leans into the run, whichever way it goes, and turns against the hips
    const lean = lerp(0.03, 0.3, run) * go * (back ? -0.4 : 1) + wet * 0.12
    g.tp = lean * c + 0.03 * beat * run; g.tr = -lean * s * 0.8 + Math.sin(gait * TAU) * go * (0.03 + wet * 0.09); g.tw = twist * lerp(0.1, 0.24, run)
    g.np = -0.1 - 0.05 * beat * run; g.nw = 0; g.nr = -g.tr * 0.5
    g.wrap = lerp(1.32, 1.12, run); g.out = 0.36; g.open = lerp(1, 0.86, run)
    // a look around when there is nothing to do
    if (go < 0.5 && h.gather < 0) {
      const n = t * 0.23, hold = smooth(0.1, 0.2, n % 1) * (1 - smooth(0.7, 0.82, n % 1)), to = [0.55, -0.4, 0, -0.65, 0.3][Math.floor(n) % 5]
      g.nw += hold * to * (1 - go * 2); g.nr += hold * to * 0.12
    }
    return twist
  }

  /** Day: the axe in the right hand, both arms swinging. In deep water they are held clear of it. */
  const stroll = (twist: number) => {
    const run = smooth(1.2, 6.8, pace), go = smooth(0.2, 1.4, pace), high = Math.abs(twist)
    g.bx = -lerp(0.62, 0.56, run); g.by = lerp(0.98, 1.2, go) + 0.12 * high * run; g.bz = 0.12 + twist * lerp(0.2, 0.46, run)
    g.ax = lerp(0.6, 0.5, run); g.ay = lerp(0.96, 1.22, go) + 0.14 * high * run; g.az = 0.1 - twist * lerp(0.2, 0.52, run)
    g.ep = 1.3 - twist * 0.25 * run; g.ew = -0.22; g.er = 0.1
    g.elbow = 0.5; g.both = 0
    if (wet > 0.01) {
      const s = Math.sin(gait * TAU) * 0.12
      g.bx = lerp(g.bx, -0.86, wet); g.by = lerp(g.by, 2.02 + s, wet); g.bz = lerp(g.bz, 0.22, wet); g.ep = lerp(g.ep, 0.5, wet); g.ew = lerp(g.ew, -0.9, wet)
      g.ax = lerp(g.ax, 0.9, wet); g.ay = lerp(g.ay, 1.92 - s, wet); g.az = lerp(g.az, 0.18, wet); g.elbow = lerp(g.elbow, 1.2, wet)
    }
  }

  const carry = (o: Hold) => { g.bx = o[0]; g.by = o[1]; g.bz = o[2]; g.gp = -o[3]; g.gw = o[4]; g.gr = 0; g.both = 1; g.elbow = 0.75 }
  /** Night: the weapon across the body, ready to come up. */
  const ready = (twist: number) => {
    carry(gun.ready)
    const run = smooth(1.2, 6.8, pace)
    g.by += 0.05 * Math.cos(gait * TAU * 2) * run; g.gw += twist * 0.16; g.bx += twist * 0.05; g.gp += 0.05 * Math.sin(gait * TAU * 2) * run
    g.tw -= 0.3
    if (wet > 0.01) { g.by = lerp(g.by, 2.0, wet); g.bz = lerp(g.bz, 0.42, wet); g.gp = lerp(g.gp, -0.12, wet); g.gw = lerp(g.gw, 0.75, wet); g.elbow = lerp(g.elbow, 1.1, wet) }
  }
  /** Weapon up and level. The shot throws it back; the body takes it in the shoulders and the hips. */
  const shooting = (h: AnyHero) => {
    carry(gun.aim)
    // the repeater kicks once for each of its three bolts
    const s = kind === 'lienChau' && h.sinceShot < 0.21 ? h.sinceShot % 0.07 : h.sinceShot
    const [dz, up, body, long] = gun.kick, k = clamp(1 - s / long) ** 2, still = 1 - smooth(0.2, 1.4, pace)
    g.bz -= dz * k; g.by += up * k * 0.12; g.gp -= up * k
    g.tw = -0.42 + g.tw * 0.5; g.tp = g.tp * 0.7 + 0.06 - body * k; g.np = -0.06 - body * k * 0.3; g.nw = 0; g.nr = 0
    g.hz -= dz * k * 0.3; g.hy -= 0.06 * still
    // a firing stance: left foot forward
    g.lz += 0.26 * still; g.rz -= 0.24 * still; g.rx -= 0.06 * still; g.lx += 0.04 * still
    if (wet > 0.01) { g.by += wet * 0.42; g.elbow = lerp(g.elbow, 1.1, wet) }
  }
  /** Bare fists up before the chin. */
  const fists = (still: number) => {
    g.bx = -0.24; g.by = 1.58 + 0.02 * Math.sin(t * 3); g.bz = 0.48; g.ax = 0.2; g.ay = 1.54 + 0.02 * Math.sin(t * 3 + 1); g.az = 0.68; g.both = 0; g.elbow = 0.35
    g.tw -= 0.34; g.tp += 0.1; g.np += 0.02; g.hy -= (0.06 + 0.015 * Math.sin(t * 6)) * still
    g.lz += 0.24 * still; g.rz -= 0.22 * still; g.rx -= 0.04 * still; g.lx += 0.03 * still
  }
  /** One, two. The shoulder goes behind the fist, the other stays before the chin. */
  const punching = (h: AnyHero) => {
    const still = 1 - smooth(0.2, 1.4, pace)
    fists(still)
    const k = key(h.sinceShot, PUNCH.out), w = key(h.sinceShot, PUNCH.turn)
    g.tw = lerp(-0.3, 0, w) + w * turn; g.tp += 0.2 * k; g.hz += 0.14 * k * still; g.hw += w * turn * 0.4; g.np -= 0.12 * k; g.nr = 0; g.nw = 0
    if (turn > 0) { g.bx = lerp(g.bx, 0.04, k); g.by = lerp(g.by, 1.64, k); g.bz = lerp(g.bz, 1.22, k); g.az -= 0.18 * k } else { g.ax = lerp(g.ax, -0.04, k); g.ay = lerp(g.ay, 1.64, k); g.az = lerp(g.az, 1.24, k); g.bz -= 0.12 * k }
    if (wet > 0.01) { g.by += wet * 0.3; g.ay += wet * 0.3 }
  }
  /** The axe before him, head up, ready to go either way. */
  const poised = (twist: number) => {
    const run = smooth(1.2, 6.8, pace), still = 1 - smooth(0.2, 1.4, pace)
    g.bx = -0.5; g.by = 1.2 + 0.05 * Math.cos(gait * TAU * 2) * run; g.bz = 0.46 + twist * 0.1; g.ep = -0.32; g.ew = 0.5; g.er = 0.34
    g.ax = 0.34; g.ay = 1.24; g.az = 0.5 - twist * 0.12; g.both = 0; g.elbow = 0.6; g.tw -= 0.26; g.tp += 0.05
    g.lz += 0.2 * still; g.rz -= 0.18 * still; g.hy -= 0.04 * still
    if (wet > 0.01) { g.by = lerp(g.by, 2.0, wet); g.ay = lerp(g.ay, 1.8, wet); g.elbow = lerp(g.elbow, 1.1, wet) }
  }
  /** Flat and wide, from the right, then back from the left. */
  const sweeping = (h: AnyHero) => {
    const a = key(h.sinceShot, SWEEP.turn) * turn, bow = key(h.sinceShot, SWEEP.bow), still = 1 - smooth(0.2, 1.4, pace)
    g.tw = a * 0.52; g.tp = g.tp * 0.5 + bow; g.np = 0.05 - bow * 0.3; g.nw = 0; g.nr = 0; g.hw += a * 0.18
    g.bx = -0.1 + Math.sin(a) * 0.76; g.by = 1.16 + wet * 0.7; g.bz = 0.04 + Math.cos(a) * 0.72
    // the edge goes first, so the axe is turned over for the way back
    g.ep = 0; g.ew = (Math.PI / 2) * turn + a * 1.16; g.er = (Math.PI / 2 - 0.1) * turn
    g.ax = 0.5; g.ay = 1.2 + wet * 0.6; g.az = 0.36 - Math.sin(a) * 0.3; g.both = 0; g.elbow = 0.8
    g.lz += 0.26 * still; g.rz -= 0.24 * still; g.rx -= 0.08 * still; g.lx += 0.06 * still; g.hy -= (0.05 + bow * 0.14) * still; g.hz += (bow - 0.1) * 0.3 * still
  }
  /** How far a stroke has come, 0..1; it lands at 0. */
  const beatOf = (h: AnyHero) => {
    const beat = h.beat ?? STROKE
    if (h.chopT === undefined) return 1 - due / STROKE
    // not struck yet: he is still lifting for the first one
    return h.chopT > beat * 1.25 ? lerp(0.6, 1, clamp(since / WINDUP)) : clamp(h.chopT / beat)
  }
  /** Down on his haunches, pulling with both hands by turns: twigs, pebbles, grass, wild rice. */
  const plucking = (h: AnyHero) => {
    const k = beatOf(h), up = Math.sin(Math.PI * clamp(k * 1.1)), r = turn > 0 ? up : 0.12, l = turn > 0 ? 0.12 : up, still = 1 - smooth(0.2, 1.4, pace)
    g.hy = lerp(g.hy, 0.64 + up * 0.05, 0.4 + 0.6 * still); g.hz -= 0.12 * still; g.hp = 0.3; g.tp = 0.98 - up * 0.16; g.tw = (r - l) * -0.32; g.tr = 0; g.np = 0.55 - up * 0.1; g.nw = 0; g.nr = 0
    g.bx = -0.2 - r * 0.24; g.by = 0.24 + r * 0.66; g.bz = 0.8 - r * 0.34; g.ax = 0.2 + l * 0.24; g.ay = 0.24 + l * 0.66; g.az = 0.8 - l * 0.34; g.both = 0; g.elbow = 0.7
    g.ep = 1.2; g.ew = -0.2; g.er = 0
    g.lz += 0.26 * still; g.rz -= 0.26 * still; g.rp = Math.max(g.rp, 0.7 * still); g.knee = 0.55; g.wrap = 1.6; g.out = 0.42
  }
  /** A dash without a horse: one long low leap. */
  const leaping = (armed: boolean) => {
    const k = clamp(since / 0.26), up = Math.sin(Math.PI * k)
    g.hx = 0; g.hy = 0.64 + 0.24 * up; g.hz = 0; g.hp = 0.5; g.hw = 0; g.hr = 0; g.tp = 0.98 - 0.2 * k; g.tw = -0.2; g.tr = 0; g.np = -0.02; g.nw = 0; g.nr = 0
    g.lx = 0.16; g.ly = 0.1 + 0.22 * up; g.lz = lerp(0.5, 0.86, k); g.lp = -0.35; g.rx = -0.14; g.ry = 0.12 + 0.3 * up; g.rz = lerp(-0.7, -0.95, up); g.rp = 1.25; g.fw = 0; g.knee = 0.2
    g.ax = 0.5; g.ay = 0.86; g.az = -0.42; g.both = 0; g.elbow = 0.7; g.bx = -0.56; g.by = 0.9; g.bz = armed ? 0.2 : -0.4; g.gp = -0.1; g.gw = 0.3; g.gr = 0; g.ep = 1.9; g.ew = 0.2; g.er = 0
    g.wrap = 1.05; g.out = 0.6; g.open = 0.6
  }
  const chopping = (h: AnyHero) => {
    const k = beatOf(h), a = key(k, CHOP.turn), haft = a + key(k, CHOP.cock), still = 1 - smooth(0.2, 1.4, pace), bow = key(k, CHOP.bow)
    g.tw = key(k, CHOP.chest); g.tp = bow; g.np = 0.12 - bow * 0.3; g.nw = 0; g.nr = 0
    g.bx = -0.08 + Math.sin(a) * 0.74; g.by = key(k, CHOP.y); g.bz = Math.cos(a) * 0.74
    g.ep = 0; g.ew = Math.PI / 2 + haft; g.er = Math.PI / 2 - 0.12
    g.ax = lerp(0.7, 0.36, smooth(0.35, -0.7, g.tw)); g.ay = 1.36; g.az = lerp(-0.12, 0.62, smooth(0.35, -0.7, g.tw)); g.both = 0; g.elbow = 0.8
    g.hw += g.tw * 0.4; g.hy -= (0.04 + bow * 0.14) * still; g.hz += (bow - 0.15) * 0.25 * still
    g.lz += 0.24 * still; g.rz -= 0.2 * still; g.rx -= 0.1 * still; g.lx += 0.08 * still
  }
  const riding = (armed: boolean) => {
    const y = SADDLE + horse.bob * 1.1
    g.hx = 0; g.hy = y + 0.14; g.hz = -0.12; g.hp = 0.2 + horse.pitch * 0.6; g.hw = 0; g.hr = 0
    g.tp = 0.52 + horse.pitch * 0.3; g.tw = armed ? -0.15 : -0.3; g.tr = 0; g.np = 0.02; g.nw = 0; g.nr = 0
    g.lx = STIRRUP[0]; g.rx = -STIRRUP[0]; g.ly = g.ry = STIRRUP[1] + horse.bob * 0.8 - BONE.sole; g.lz = g.rz = STIRRUP[2] - 0.2; g.lp = g.rp = -0.25; g.fw = 0; g.knee = 1.5
    g.ax = 0.14; g.ay = y + 0.62; g.az = 0.78; g.both = 0; g.elbow = 0.7
    if (armed && kind !== 'riu') { g.bx = -0.6; g.by = y + 0.72; g.bz = 0.34; g.gp = 0.04; g.gw = 0; g.gr = 0 } else {
      g.bx = -0.72; g.by = y + 1.62; g.bz = -0.12; g.ep = -0.75; g.ew = -0.35; g.er = 0.2
    }
    g.wrap = 1.0; g.out = 0.55; g.open = 0.62
  }
  /** Upright in the saddle, reins in both hands; the faster it goes, the lower he sits. */
  const saddled = (h: AnyHero) => {
    const s = steed!, y = SADDLE + s.bob * 0.9, k = smooth(3, 13, h.speed)
    g.hx = 0; g.hy = y + 0.12; g.hz = -0.12; g.hp = 0.1 + s.pitch * 0.6; g.hw = 0; g.hr = 0
    g.tp = lerp(0.06, 0.44, k) + s.pitch * 0.3; g.tw = 0; g.tr = 0; g.np = lerp(-0.06, 0, k); g.nr = 0
    g.lx = STIRRUP[0]; g.rx = -STIRRUP[0]; g.ly = g.ry = STIRRUP[1] + s.bob * 0.8 - BONE.sole; g.lz = g.rz = STIRRUP[2] - 0.16; g.lp = g.rp = -0.2; g.fw = 0; g.knee = 1.5
    g.ax = 0.15; g.bx = -0.15; g.ay = g.by = y + 0.56 + 0.05 * Math.sin(t * 9) * k; g.az = 0.62 + 0.14 * k; g.bz = 0.58 + 0.14 * k; g.both = 0; g.elbow = 0.7
    g.ep = 1.3; g.ew = -0.2; g.er = 0; g.wrap = lerp(1.3, 1.0, k); g.out = lerp(0.36, 0.55, k); g.open = lerp(1, 0.68, k)
  }
  /** At the stern with one long oar, leaning into every pull. Under sail he only steers with it. */
  const rowing = (h: AnyHero, dt: number) => {
    const go = smooth(0.3, 3, h.speed), sail = smooth(10.5, 14, h.speed), k = go * (1 - sail * 0.85)
    stroke_ += dt * lerp(0.6, 4.4, k)
    const c = Math.cos(stroke_), s = Math.sin(stroke_)
    g.lz += 0.3; g.rz -= 0.26; g.rx -= 0.05; g.lx += 0.03; g.hy -= 0.05 + 0.04 * k * c; g.hz += 0.12 * k * c
    g.tp = 0.12 + 0.2 * k * c; g.tw = -0.35 + 0.12 * k * c; g.tr = 0.04 * s; g.np = -0.02; g.nw = 0.2; g.nr = 0
    g.bx = -0.42 - 0.06 * k * s; g.by = 1.3 + 0.13 * k * s; g.bz = 0.5 + 0.34 * k * c; g.ax = 0.06; g.ay = 1.42 + 0.13 * k * s; g.az = 0.62 + 0.3 * k * c; g.both = 0; g.elbow = 0.8
    g.wrap = 1.25; g.out = 0.4; g.open = 0.9
  }

  /** On one knee behind the planted weapon, then slowly down until there is little left to see but the cloak. */
  const fallen = () => {
    const k = smooth(0.35, 1.9, since), breath = Math.sin(t * 1.7) * 0.012
    g.hx = -0.02; g.hy = lerp(0.56, 0.42, k) + breath; g.hz = lerp(-0.1, -0.16, k); g.hp = lerp(0.2, 0.4, k); g.hw = 0; g.hr = 0.05
    g.tp = lerp(0.62, 1.02, k) - breath; g.tw = 0.1; g.tr = lerp(0.05, 0.14, k); g.np = lerp(0.85, 1.12, k); g.nw = 0.1; g.nr = 0.12
    g.lx = 0.27; g.ly = 0; g.lz = 0.26; g.lp = 0; g.rx = -0.24; g.ry = 0.02; g.rz = -0.62; g.rp = 1.25; g.fw = 0; g.knee = 0.35
    g.bx = lerp(-0.36, -0.3, k); g.by = lerp(0.92, 0.42, k); g.bz = lerp(0.52, 0.66, k); g.gp = lerp(-1.35, -0.25, k); g.gw = lerp(0, 0.9, k); g.gr = 0
    g.ep = lerp(0.1, 1.2, k); g.ew = 0.4; g.er = 0
    g.ax = 0.34; g.ay = lerp(0.72, 0.36, k); g.az = lerp(0.5, 0.62, k); g.both = 0; g.elbow = 0.5
    g.wrap = 2.35; g.out = 0.52; g.open = 1.12
    // with nothing to lean on: a fist on the ground
    if (kind === 'tay') { g.bx = -0.34; g.by = lerp(0.42, 0.2, k); g.bz = 0.56 }
  }

  // ---- from joint values to meshes

  const place = (p: Record<Joint, number>) => {
    mHips.position.set(p.hx, p.hy, p.hz); mHips.rotation.set(p.hp, p.hw, p.hr); mHips.updateMatrix()
    mChest.position.copy(mHips.position); mChest.rotation.set(p.tp, p.tw, p.tr); mChest.updateMatrix()
    mHead.position.set(...JOINT.neck).applyMatrix4(mChest.matrix); mHead.rotation.set(p.np, p.nw, p.nr); mHead.updateMatrix()
    let ahead = 0, behind = 0
    legs.forEach((L, i) => {
      A.set(JOINT.hip[0] * L.s, JOINT.hip[1], JOINT.hip[2]).applyMatrix4(mHips.matrix)
      const [x, y, z, tip] = i ? [p.rx, p.ry, p.rz, p.rp] : [p.lx, p.ly, p.lz, p.lp], yaw = p.fw + L.s * 0.14
      // heel up turns about the ball of the foot, toes up about the heel
      const ball = tip > 0 ? 0.2 : -0.1, rise = ball - ball * Math.cos(tip), lift = Math.sin(tip) * ball
      const dz = rise + BONE.sole * Math.sin(tip)
      B.set(x + Math.sin(yaw) * dz, y + BONE.sole * Math.cos(tip) + lift, z + Math.cos(yaw) * dz)
      const stretch = elbow(A, B, BONE.thigh, BONE.shin, P.set(L.s * p.knee + Math.sin(p.fw), 0.15, Math.cos(p.fw)), E)
      L.a.position.copy(A); aim(L.a, D.subVectors(A, E), FWD); L.b.position.copy(E); aim(L.b, D.subVectors(E, B), FWD)
      L.a.scale.y = L.b.scale.y = Math.max(1, stretch)
      L.c.position.copy(B); L.c.rotation.set(tip, yaw, 0)
      const swing = Math.atan2(E.z - A.z, A.y - E.y)
      ahead = Math.max(ahead, swing); behind = Math.min(behind, swing)
    })
    // the kilt gives way to the knee in front and trails behind
    mFront.rotation.x = -Math.max(0, ahead * 0.92 + p.hp); mBack.rotation.x = Math.min(0, behind * 0.7 + p.hp - 0.03 * Math.min(pace, 8))
  }
  const reach = (i: number, to: THREE.Vector3, out: number) => {
    const L = arms[i]
    A.set(JOINT.shoulder[0] * L.s, JOINT.shoulder[1], JOINT.shoulder[2]).applyMatrix4(mChest.matrix)
    const stretch = elbow(A, to, BONE.upper, BONE.fore, P.set(L.s * out, -0.5, -0.7), E)
    L.a.position.copy(A); aim(L.a, D.subVectors(A, E), FWD); L.b.position.copy(E); aim(L.b, D.subVectors(E, to), FWD)
    L.a.scale.y = L.b.scale.y = clamp(stretch, 1, 1.12)
  }
  /** Weapon and axe trade places between hand, back and belt; `stow` 1 = the weapon is slung. */
  const hold = (p: Record<Joint, number>, h: AnyHero, dt: number) => {
    const e = smooth(0, 1, stow), { p: at, out, down } = cloak.seat
    HAND.set(p.bx, p.by, p.bz)
    Q.setFromEuler(EU.set(p.gp, p.gw, p.gr, 'YXZ'))
    // on the back: belly to the cloth, nose up over the left shoulder
    D.copy(down).multiplyScalar(-0.62).addScaledVector(P.crossVectors(down, out), 0.78).normalize(); P.crossVectors(out, D).normalize(); E.crossVectors(D, P)
    Q2.setFromRotationMatrix(M.makeBasis(P, E, D))
    B.copy(at).addScaledVector(D, -gun.sling)
    gun.root.position.lerpVectors(HAND, B, e).addScaledVector(out, Math.sin(e * Math.PI) * 0.4)
    gun.root.quaternion.slerpQuaternions(Q, Q2, e)
    swap += dt
    gun.root.scale.setScalar(key(swap, [[0, 0.2], [0.16, 1.25, 'out'], [0.34, 1]]))
    if (gun.cord) {
      // drawn again slowly after the shot; let go, string and bolt lie flat on the bow
      const every = kind === 'no' ? 0.62 : 0.72, d = stow > 0.5 ? 0 : smooth(0.3, 0.82, h.sinceShot / every)
      gun.cord.scale.z = Math.max(0.01, gun.string!.pull * d)
    }
    // the axe: from the belt, head down along the left thigh and under the cloak, to the fist
    Q.setFromEuler(EU.set(p.ep, p.ew, p.er, 'YXZ'))
    A.set(0.42, 0.14, 0).applyMatrix4(mHips.matrix)
    Q2.setFromEuler(EU.set(Math.PI + 0.12, p.hw + 0.15, -0.1, 'YXZ'))
    const f = smooth(0, 1, haft)
    mAxe.position.lerpVectors(A, HAND, f); mAxe.quaternion.slerpQuaternions(Q2, Q, f)
  }

  return {
    group, height: 4.2,
    update(dt, h, night) {
      t += dt; since += dt
      if (h.weapon !== kind) {
        gun.root.visible = false; kind = h.weapon; gun = gunFor(kind); gun.root.visible = true
        swap = fresh ? 9 : 0
      }
      if (h.tool !== undefined || mAxe !== axes.get(2)) {
        const m = axeFor(h.tool || (kind === 'riu' ? 1 : 2))
        if (h.rank && h.rank !== rank) wear(h.rank)
        if (m !== mAxe) { mAxe.visible = false; mAxe = m }
        mAxe.visible = h.tool !== 0 || kind === 'riu'
      }
      // blows go by turns; after a pause the right begins again
      if (h.sinceShot < shot) turn = shot > 1.1 ? 1 : -turn
      shot = h.sinceShot
      // ---- where to, how fast
      const yaw = h.face, dx = h.x - last.x, dz = h.z - last.z, jump = fresh || dx * dx + dz * dz > 6
      if (jump) vel.set(0, 0)
      else if (dt > 0) { vel.x = damp(vel.x, dx / dt, 16, dt); vel.y = damp(vel.y, dz / dt, 16, dt) }
      last.set(h.x, h.y, h.z)
      pace = damp(pace, h.dash > 0 ? 8 : h.speed, 15, dt)
      wet = damp(wet, smooth(0.45, 1.35, h.wade), 6, dt)
      if (vel.lengthSq() > 0.3) {
        const way = wrapAngle(Math.atan2(vel.x, vel.y) - yaw)
        back = Math.abs(way) > (back ? 1.75 : 2.05)
        course += wrapAngle((back ? wrapAngle(way + Math.PI) : way) - course) * (1 - Math.exp(-14 * dt))
      } else course = damp(course, 0, 10, dt)
      gait = frac(gait + ((back ? -1 : 1) * Math.max(h.dash > 0 ? 0 : h.speed, pace * 0.3) * dt) / stride(smooth(1.2, 6.8, pace)))
      due -= dt

      // ---- which pose
      const down = h.down > RISE, iron = h.dash > 0 && !h.onFoot, sits = h.ride === 'ngua' && !down && !iron && !!steed, afloat = h.ride === 'thuyen' && !down && !!oar, leap = h.dash > 0 && !down && !!h.onFoot && !sits, ride = h.dash > 0 && !down && !leap && !sits, work = h.gather >= 0 && !ride && !leap && !down
      const armed = !work && !sits && !(afloat && h.sinceShot > 1.1) && (night > 0.5 || h.sinceShot < 1 || !!h.alert), aims = armed && h.sinceShot < 1.1 && !ride && !leap && !down
      if (work && due <= 0) due = STROKE
      const hands = work && (!!h.pluck || h.tool === 0)
      if (hands) { const k = beatOf(h); if (k < pull) turn = -turn; pull = k }
      const now = down ? 'nga' : leap ? 'ne' : sits ? 'ngua' : ride ? 'cuoi' : hands ? 'nhat' : work ? 'chat' : aims ? 'ngam' : armed ? 'cam' : afloat ? 'cheo' : 'di'
      const change = now !== state
      if (change) {
        rate = now === 'ngam' || now === 'chat' ? 32 : now === 'ne' ? 26 : now === 'nga' ? 9 : state === 'nga' ? 8 : now === 'cuoi' ? 20 : 13
        state = now; since = 0
      }
      const twist = travel(h)
      if (down) fallen()
      else if (sits) saddled(h)
      else if (ride) riding(armed)
      else if (leap) leaping(armed)
      else if (hands) plucking(h)
      else if (work) chopping(h)
      else if (aims) { if (kind === 'tay') punching(h); else if (kind === 'riu') sweeping(h); else shooting(h) }
      else if (armed) { if (kind === 'tay') fists(1 - smooth(0.2, 1.4, pace)); else if (kind === 'riu') poised(twist); else ready(twist) }
      else if (afloat) rowing(h, dt)
      else stroll(twist)
      pose.step(dt, change, rate)
      const p = pose.now
      // a flinch on top of everything
      const hurt = clamp(1 - h.hurtT / 0.12), ouch = Math.exp(-h.hurtT * 9) * 0.16
      p.tp -= ouch; p.np -= ouch * 0.8

      group.position.set(h.x, h.y, h.z)
      group.rotation.y = yaw
      horse.update(dt, ride, group.position, yaw, Math.max(h.speed, 9), hurt)
      steed?.update(dt, sits, group.position, yaw, h.speed, hurt)
      saddle = damp(saddle, ride || sits ? 1 : 0, ride || sits ? 18 : 7, dt)

      place(p)
      const gone0 = armed || (down && stow < 0.5)
      stow = fresh ? (armed ? 0 : 1) : clamp(stow + (gone0 ? -dt : dt) / 0.24)
      const belt = hands || sits || now === 'cheo' || (kind === 'riu' ? false : kind === 'tay' ? !work : gone0)
      haft = fresh ? (belt ? 0 : 1) : clamp(haft + (belt ? -dt : dt) / 0.24)
      hipAt.copy(mHips.position)
      fall.wrap = p.wrap; fall.out = p.out; fall.gust = Math.min(h.speed, 14)
      fall.floor = Math.max(0.05, h.wade > 0.15 ? h.wade + 0.03 : 0, saddle * (SADDLE - 0.05))
      cloak.step(dt, group.position, yaw, fall)
      hold(p, h, dt)
      reach(1, HAND, p.elbow)
      B.set(...gun.fore).applyQuaternion(gun.root.quaternion).add(gun.root.position)
      A.set(p.ax, p.ay, p.az); A.lerp(B, p.both * (1 - smooth(0, 1, stow)))
      LEFT.copy(A); reach(0, LEFT, p.elbow)
      if (oar) {
        oar.visible = now === 'cheo'
        // from between his hands over the side into the water
        if (oar.visible) { D.addVectors(HAND, LEFT).multiplyScalar(0.5); P.set(-0.98, 0.42, -0.35); oar.position.copy(P); aim(oar, D.sub(P), FWD) }
      }
      feathers.step(dt, mHead.matrix, yaw, vel.x, vel.y, p.open)

      // carried back to the drum by its spirit: burn out here, light up there
      const gone = h.down > RISE ? smooth(1.05, RISE + 0.03, h.down) : smooth(0.32, RISE, h.down)
      // in Loa Thành a blow shows red, not white
      mat.uniforms.uA.value.set(o.bare ? -hurt * 0.5 : hurt * 0.9, (t * 11) % TAU, 1e-6, gone)
      fresh = false
    },
    build() {
      if (o.bare) for (const k of [1, 2, 3, 4] as const) suit(k)
      for (const w of Object.keys(ARMS) as Weapon[]) { const u = gunFor(w); if (u !== gun) u.root.visible = false }
      if (o.bare) for (const k of [1, 3]) { const m = axeFor(k); if (m !== mAxe) m.visible = false }
    },
    muzzle(out) {
      // fist or axe head
      if (kind === 'riu') { mAxe.updateWorldMatrix(true, false); return out.set(0, 0.85, 0.3).applyMatrix4(mAxe.matrixWorld) }
      if (kind === 'tay') { group.updateWorldMatrix(true, false); const p = pose.now; return (turn > 0 ? out.set(p.bx, p.by, p.bz) : out.set(p.ax, p.ay, p.az)).applyMatrix4(group.matrixWorld) }
      gun.root.updateWorldMatrix(true, false)
      return out.set(...gun.mouth).applyMatrix4(gun.root.matrixWorld)
    },
  }
}

/** An oar of one piece of ironwood: it turns where it lies on the gunwale, the blade down in the water. */
function paddle() {
  const g = new Geo()
  g.cyl(0.045, 0.05, 3.3, 6, 'go', { p: [0, -1.3, 0] }); g.box(0.2, 0.06, 0.06, 'goSam', { p: [0, 1.78, 0] })
  g.box(0.34, 1.25, 0.06, 'go', { p: [0, -1.75, 0] }); g.box(0.36, 0.1, 0.075, 'son', { p: [0, -1.24, 0] })
  return g.build()
}
const frac = (v: number) => v - Math.floor(v)
/** Length of a full cycle of two steps, from a walk to a run. */
const stride = (run: number) => lerp(1.55, 3.3, run)
const STEP = {
  /** height of the swinging foot, 0..1 of its swing: heel kicked up behind, knee driven through */
  y: [[0, 0], [0.28, 1], [0.68, 0.66], [1, 0]],
  /** foot on the ground: lands on the heel, rolls off the ball */
  roll: [[0, -0.24], [0.2, 0], [0.5, 0], [1, 0.8]],
  kick: [[0, 0.8], [0.26, 1.25], [0.66, 0.2], [0.88, -0.35], [1, -0.24]],
} satisfies Record<string, Track>

const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), P = new THREE.Vector3()
const HAND = new THREE.Vector3(), LEFT = new THREE.Vector3(), FWD = new THREE.Vector3(0, 0, 1)
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), EU = new THREE.Euler(), M = new THREE.Matrix4()
