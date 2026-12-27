/**
 * Ngựa Sắt, the iron horse of Thánh Gióng. A stocky pony of riveted plates with the forge still alight inside: it
 * shows in the seams, the knees and the ringed bosses, and comes out as mane, tail and breath. It is seen for half a
 * second at a time, so everything is big: barrel, neck, flames.
 */
import * as THREE from 'three'
import { Geo } from '../../render/geo.ts'
import { uber } from '../../render/uber.ts'
import type { PalName } from '../../render/palette.ts'
import { TAU, clamp, lerp, smooth } from '../../core/math.ts'
import { aim, band, blade, elbow, key, loft, lock, skin, spot, type Surf, type V3 } from '../boss/kit.ts'

/** Height of the saddle, and where the rider's feet rest. */
export const SADDLE = 1.62
export const STIRRUP: V3 = [0.68, 0.98, 0.3]
const BACK = 1.3
const LEG = { up: 0.56, low: 0.6 } as const

const BARREL = loft([
  { p: [0, 0.06, -1.06], w: 0.22, h: 0.24, d: 0.3 }, { p: [0, 0.05, -0.72], w: 0.47, h: 0.44, d: 0.44 }, { p: [0, 0, -0.36], w: 0.52, h: 0.44, d: 0.46 }, { p: [0, -0.03, 0], w: 0.5, h: 0.38, d: 0.48 },
  { p: [0, 0, 0.36], w: 0.51, h: 0.42, d: 0.5 }, { p: [0, 0.06, 0.72], w: 0.48, h: 0.5, d: 0.5 }, { p: [0, 0.1, 1.04], w: 0.26, h: 0.32, d: 0.34 },
])
const NECK = loft([
  { p: [0, 0.12, 0.66], w: 0.3, h: 0.36, d: 0.44 }, { p: [0, 0.5, 0.92], w: 0.26, h: 0.32, d: 0.36 }, { p: [0, 0.86, 1.1], w: 0.22, h: 0.26, d: 0.27 }, { p: [0, 1.08, 1.24], w: 0.19, h: 0.2, d: 0.2 },
], [0, 0.45, -1])
const FACE = loft([
  { p: [0, 1.14, 1.06], w: 0.18, h: 0.16, d: 0.2, e: 3 }, { p: [0, 1.08, 1.34], w: 0.24, h: 0.2, d: 0.2, e: 3 }, { p: [0, 0.94, 1.66], w: 0.19, h: 0.17, d: 0.13, e: 3 }, { p: [0, 0.82, 1.94], w: 0.2, h: 0.16, d: 0.1, e: 3 },
], [0, 1, 0.4])

type Flick = (x: number, y: number, z: number) => [number, number, number, number]

/** A tongue of fire: orange outside, a paler core that shows through on both sides. */
function tongue(g: Geo, pts: V3[], w: number, side: V3, flick: Flick) {
  blade(g, pts, lock(w, 0.28, 0.7), 0.045, side, 'lua', { seg: 5, line: 0.35, anim: flick })
  blade(g, pts.map(([x, y, z], i) => (i === pts.length - 1 ? [lerp(pts[i - 1][0], x, 0.45), lerp(pts[i - 1][1], y, 0.45), lerp(pts[i - 1][2], z, 0.45)] as V3 : [x, y, z] as V3)), lock(w * 0.5, 0.3, 0.7), 0.075, side, 'den', { seg: 4, line: 0, anim: flick })
}

/** A glowing seam round the barrel. */
const seam = (g: Geo, u: number, w: number) => {
  const at = [0, 0.25, 0.5, 0.75, 1]
  band(g, BARREL, at.map(v => [u - w, v]), at.map(v => [u + w, v]), 'lua', { seg: 12, lift: 0.015, line: 0.6 })
}
/** Ringed boss, the drum's sun wheel. */
function boss(g: Geo, s: Surf, u: number, v: number, r: number) {
  spot(g, s, [u, v], r, 'vang', { seg: 12, lift: 0.03, from: 0.72, line: 0.6 })
  spot(g, s, [u, v], r * 0.72, 'lua', { seg: 10, lift: 0.02, line: 0.4 })
  spot(g, s, [u, v], r * 0.36, 'den', { seg: 7, lift: 0.034, line: 0.3 })
}

function trunk() {
  const g = new Geo()
  skin(g, BARREL, 8, 12, 'sat', { cap0: 0.12, cap1: 0.1, capSeg: 1 })
  for (const u of [0.24, 0.7]) seam(g, u, 0.018)
  for (const s of [1, -1]) { boss(g, BARREL, 0.13, 0.23 * s, 0.27); boss(g, BARREL, 0.845, 0.23 * s, 0.25) }
  // saddle cloth with a gold border and a girth
  const cloth = (c: PalName, k: number, lift: number) => band(g, BARREL, [[0.5 - 0.14 * k, -0.24 * k], [0.5 - 0.14 * k, 0], [0.5 - 0.14 * k, 0.24 * k]], [[0.5 + 0.14 * k, -0.24 * k], [0.5 + 0.14 * k, 0], [0.5 + 0.14 * k, 0.24 * k]], c, { seg: 8, across: 3, lift, line: 0.7 })
  cloth('vang', 1, 0.05); cloth('son', 0.82, 0.075)
  // tail
  const wag: Flick = (_x, _y, z) => { const k = clamp((-0.9 - z) / 1.2); return [0.16 * k, 0.12 * k, 0, z * 4.5] }
  for (const [x, y, len, w] of [[0, 0.62, 1.55, 0.17], [0.22, 0.36, 1.3, 0.14], [-0.22, 0.36, 1.3, 0.14], [0.1, 0.0, 1.05, 0.11], [-0.1, 0.02, 1.05, 0.11]]) {
    tongue(g, [[x * 0.3, 0.2, -0.98], [x * 0.9, 0.3 + y * 0.5, -1.2], [x * 1.3, 0.16 + y * 0.7, -0.98 - len * 0.62], [x * 1.1, 0.22 + y * 0.95, -0.98 - len]], w, [0.35, 1, 0], wag)
  }
  return g.build()
}

function front() {
  const g = new Geo()
  skin(g, NECK, 4, 10, 'sat', { cap0: 0.1, capSeg: 1 })
  skin(g, FACE, 5, 10, u => (u > 0.42 && u < 0.56 ? 'vang' : 'sat'), { cap0: 0.06, cap1: 0.04, capSeg: 1, line: 0.8 })
  // plates of the neck
  band(g, NECK, [[0.52, 0], [0.52, 0.25], [0.52, 0.5], [0.52, 0.75], [0.52, 1]], [[0.57, 0], [0.57, 0.25], [0.57, 0.5], [0.57, 0.75], [0.57, 1]], 'lua', { seg: 10, lift: 0.015, line: 0.5 })
  // jaw dropped wide on a mouth full of fire
  g.box(0.26, 0.09, 0.56, 'sat', { p: [0, 0.6, 1.62], r: [0.62, 0, 0] })
  g.box(0.24, 0.2, 0.42, 'lua', { p: [0, 0.75, 1.66], r: [0.5, 0, 0], line: 0.3 })
  for (const s of [1, -1]) {
    g.sphere(0.062, 7, 4, 'den', { p: [s * 0.225, 1.08, 1.42], line: 0.7 })
    g.cone(0.085, 0.32, 5, 'sat', { p: [s * 0.13, 1.2, 1.12], r: [-0.55, 0, -s * 0.25] })
    g.sphere(0.04, 5, 3, 'lua', { p: [s * 0.13, 0.9, 1.98], line: 0.3 })
  }
  const blow: Flick = (_x, _y, z) => { const k = clamp((z - 1.7) / 1.1); return [0.1 * k, 0.13 * k, 0.08 * k, -z * 5] }
  tongue(g, [[0, 0.76, 1.72], [0, 0.72, 2.06], [0, 0.78, 2.4], [0, 1.02, 2.86]], 0.19, [1, 0, 0], blow)
  tongue(g, [[0.05, 0.72, 1.72], [0.16, 0.62, 2.0], [0.26, 0.6, 2.3], [0.3, 0.72, 2.58]], 0.13, [1, 0.3, 0], blow)
  tongue(g, [[-0.05, 0.72, 1.72], [-0.16, 0.62, 2.0], [-0.26, 0.6, 2.3], [-0.3, 0.72, 2.58]], 0.13, [1, -0.3, 0], blow)
  // mane: flames thrown back along the crest, and a forelock
  const toss: Flick = (_x, y, z) => { const k = clamp((1.2 - z) / 1.2 + (y - 1) * 0.5); return [0.12 * k, 0.1 * k, 0, z * 5 + y * 2] }
  for (let i = 0; i < 6; i++) {
    const u = 0.98 - i * 0.17, p = NECK(clamp(u, 0, 1), 0), k = 1 - Math.abs(i - 2) * 0.12, x = (i % 2 ? 1 : -1) * 0.1
    tongue(g, [[0, p[1] - 0.04, p[2] + 0.04], [x, p[1] + 0.26 * k, p[2] - 0.18], [x * 1.6, p[1] + 0.38 * k, p[2] - 0.5 * k], [x * 1.2, p[1] + 0.56 * k, p[2] - 0.92 * k]], 0.15, [0.4, 0.5, 0.6], toss)
  }
  tongue(g, [[0, 1.22, 1.2], [0, 1.46, 1.16], [0, 1.6, 0.94], [0, 1.72, 0.62]], 0.13, [1, 0, 0], toss)
  return g.build()
}

// ---------------------------------------------------------------- his own horse, of flesh and blood: white, dark mane, red saddle cloth

const COAT: PalName = 'longTrang', MANE: PalName = 'toc'
function trunkPlain() {
  const g = new Geo()
  skin(g, BARREL, 8, 12, COAT, { cap0: 0.12, cap1: 0.1, capSeg: 1, line: 0.7 })
  const cloth = (c: PalName, k: number, lift: number) => band(g, BARREL, [[0.5 - 0.15 * k, -0.25 * k], [0.5 - 0.15 * k, 0], [0.5 - 0.15 * k, 0.25 * k]], [[0.5 + 0.15 * k, -0.25 * k], [0.5 + 0.15 * k, 0], [0.5 + 0.15 * k, 0.25 * k]], c, { seg: 8, across: 3, lift, line: 0.7 })
  cloth('vang', 1, 0.05); cloth('son', 0.86, 0.075)
  // a wooden saddle, high before and behind; a girth
  g.box(0.5, 0.12, 0.6, 'goSam', { p: [0, 0.42, 0] }); g.box(0.46, 0.2, 0.09, 'goSam', { p: [0, 0.52, 0.3], r: [-0.2, 0, 0] }); g.box(0.44, 0.24, 0.09, 'goSam', { p: [0, 0.54, -0.31], r: [0.25, 0, 0] })
  band(g, BARREL, [[0.48, 0.2], [0.48, 0.5], [0.48, 0.8]], [[0.53, 0.2], [0.53, 0.5], [0.53, 0.8]], 'dai', { seg: 10, lift: 0.03, line: 0.5 })
  const wag: Flick = (_x, y, z) => { const k = clamp((0.3 - y) / 1.1); return [0.18 * k, 0.03 * k, 0.14 * k, z * 2] }
  for (const [x, w] of [[0, 0.2], [0.11, 0.15], [-0.11, 0.15]]) blade(g, [[x * 0.3, 0.26, -1.0], [x, 0.2, -1.32], [x * 1.4, -0.24, -1.46], [x * 1.2, -0.72, -1.34]], lock(w, 0.4, 0.5), 0.09, [1, 0, 0.2], MANE, { seg: 6, line: 0.4, anim: wag })
  return g.build()
}
function frontPlain() {
  const g = new Geo()
  skin(g, NECK, 4, 10, COAT, { cap0: 0.1, capSeg: 1, line: 0.7 }); skin(g, FACE, 5, 10, u => (u > 0.74 ? 'longXam' : COAT), { cap0: 0.06, cap1: 0.05, capSeg: 1, line: 0.7 })
  for (const s of [1, -1]) { g.sphere(0.055, 7, 4, 'muc', { p: [s * 0.215, 1.1, 1.42], line: 0.4 }); g.cone(0.08, 0.28, 5, COAT, { p: [s * 0.12, 1.24, 1.12], r: [-0.4, 0, -s * 0.2] }) }
  // bridle and reins, red tassels under the jaw
  for (const u of [0.5, 0.82]) band(g, FACE, [[u - 0.03, 0], [u - 0.03, 0.25], [u - 0.03, 0.5], [u - 0.03, 0.75], [u - 0.03, 1]], [[u + 0.03, 0], [u + 0.03, 0.25], [u + 0.03, 0.5], [u + 0.03, 0.75], [u + 0.03, 1]], 'dai', { seg: 10, lift: 0.02, line: 0.4 })
  for (const s of [1, -1]) blade(g, [[s * 0.2, 0.9, 1.76], [s * 0.34, 0.82, 1.2], [s * 0.2, 0.72, 0.5]], () => 0.035, 0.03, [0, 1, 0], 'dai', { seg: 6, line: 0.3 })
  const sway: Flick = (_x, y) => { const k = clamp((1.3 - y) * 0.7); return [0.14 * k, 0, 0.08 * k, y * 3] }
  for (let i = 0; i < 6; i++) { const u = 0.98 - i * 0.17, p = NECK(clamp(u, 0, 1), 0), x = i % 2 ? 0.16 : -0.16; blade(g, [[0, p[1] + 0.05, p[2] - 0.02], [x, p[1] + 0.12, p[2] - 0.2], [x * 1.7, p[1] - 0.14, p[2] - 0.3], [x * 1.6, p[1] - 0.4, p[2] - 0.26]], lock(0.17, 0.35, 0.6), 0.06, [0.3, 0.3, 1], MANE, { seg: 5, line: 0.4, anim: sway }) }
  blade(g, [[0, 1.28, 1.14], [0.03, 1.26, 1.36], [0, 1.1, 1.52]], lock(0.1, 0.3, 0.7), 0.05, [1, 0, 0], MANE, { seg: 4, line: 0.4 })
  blade(g, [[0, 0.62, 1.2], [0, 0.46, 1.22], [0, 0.26, 1.2]], lock(0.1, 0.5, 0.4), 0.09, [1, 0, 0], 'son', { seg: 4, line: 0.4, anim: sway })
  return g.build()
}
function upperPlain() { const g = new Geo(); skin(g, limb(LEG.up, [0.2, 0.19, 0.14, 0.11]), 3, 7, COAT, { cap0: 0.12, capSeg: 1, line: 0.6 }); return g.build() }
function lowerPlain() {
  const g = new Geo(), L = LEG.low - 0.16
  skin(g, limb(L, [0.115, 0.1, 0.08, 0.09]), 2, 7, u => (u > 0.5 ? 'longXam' : COAT), { cap0: 0.1, capSeg: 1, line: 0.6 }); g.lathe([[0.1, 0], [0.12, -0.03], [0.155, -0.16], [0.001, -0.165]], 8, 'mocSam', { p: [0, -L, 0], line: 0.6 })
  return g.build()
}

const limb = (L: number, r: number[]) => loft([{ p: [0, 0.05, 0], w: r[0], h: r[0] * 1.2 }, { p: [0, -L * 0.36, 0], w: r[1], h: r[1] * 1.2 }, { p: [0, -L * 0.72, 0], w: r[2], h: r[2] * 1.1 }, { p: [0, -L, 0], w: r[3], h: r[3] }], [0, 0, 1])
function upper() {
  const g = new Geo()
  skin(g, limb(LEG.up, [0.2, 0.19, 0.14, 0.11]), 3, 7, 'sat', { cap0: 0.12, capSeg: 1 })
  g.sphere(0.135, 8, 5, 'lua', { p: [0, -LEG.up, 0], line: 0.7 })
  return g.build()
}
function lower() {
  const g = new Geo(), L = LEG.low - 0.16
  skin(g, limb(L, [0.11, 0.105, 0.085, 0.09]), 2, 7, 'sat', { capSeg: 1 })
  g.lathe([[0.1, 0], [0.135, -0.03], [0.17, -0.16], [0.001, -0.165]], 8, 'vang', { p: [0, -L, 0], line: 0.8 })
  // feathers of fire over the hoof
  const f: Flick = (_x, y) => [0.05, 0.05, 0, y * 9]
  for (const s of [1, -1]) blade(g, [[s * 0.05, -L + 0.02, -0.06], [s * 0.12, -L + 0.08, -0.22], [s * 0.1, -L + 0.26, -0.42]], lock(0.09, 0.3, 0.7), 0.03, [1, 0.4, 0], 'lua', { seg: 3, line: 0.35, anim: f })
  return g.build()
}

/** Seconds it takes to burst into being and to burn out. */
const COME = 0.13, GO = 0.3
/** length of one bound, world units, and the share of it each foot spends on the ground */
const BOUND = 4.7, DUTY = 0.28

export class Horse {
  readonly group = new THREE.Group()
  /** how far the saddle rides above or below its mean height just now, and its pitch: the rider goes along with it */
  bob = 0
  pitch = 0
  private mat = uber({ who: 2 })
  private body = new THREE.Group()
  private legs: { s: number; hind: boolean; at: number; a: THREE.Mesh; b: THREE.Mesh }[] = []
  private x = 0; private z = 0; private yaw = 0; private v = 0
  private gait = 0
  private age = 9
  private clock = 0
  private was = false
  /** 0 standing .. 1 at full stretch; the iron one knows nothing else */
  private pace = 1
  private plain: boolean

  /** `plain`: his own horse and not the iron one */
  constructor(plain = false) {
    this.plain = plain
    const put = (geo: THREE.BufferGeometry, to: THREE.Object3D) => { const m = new THREE.Mesh(geo, this.mat); m.frustumCulled = false; to.add(m); return m }
    put(plain ? trunkPlain() : trunk(), this.body); put(plain ? frontPlain() : front(), this.body)
    this.group.add(this.body)
    const a = plain ? upperPlain() : upper(), b = plain ? lowerPlain() : lower()
    // a gallop: hind feet together, then the fore feet
    for (const [s, hind, at] of [[1, true, 0], [-1, true, 0.09], [1, false, 0.5], [-1, false, 0.6]] as const) this.legs.push({ s, hind, at, a: put(a, this.group), b: put(b, this.group) })
    this.group.visible = false
  }

  /**
   * `on` while ridden: it is then where the hero is. Let go, it gallops on by itself and burns out. `at` and `yaw` place
   * the hero, whose group carries this one.
   */
  update(dt: number, on: boolean, at: THREE.Vector3, yaw: number, speed: number, flash: number) {
    if (on !== this.was) { this.was = on; this.age = 0; if (on) this.gait = 0.2 }
    this.age += dt
    if (!on && this.age > GO) { this.group.visible = false; this.bob = this.pitch = 0; return }
    this.group.visible = true
    this.clock += dt
    if (on) { this.x = at.x; this.z = at.z; this.yaw = yaw; this.v = speed } else {
      this.v *= Math.exp(-3 * dt)
      this.x += Math.sin(this.yaw) * this.v * dt; this.z += Math.cos(this.yaw) * this.v * dt
    }
    this.pace = this.plain ? this.pace + (smooth(0.4, 5, this.v) - this.pace) * (1 - Math.exp(-7 * dt)) : 1
    const run = this.pace
    this.gait += (this.v / (this.plain ? lerp(3, BOUND, run) : BOUND)) * dt
    const k = this.age, size = on ? key(k, [[0, 0.45], [COME * 0.7, 1.14, 'out'], [COME * 1.6, 1]]) : lerp(1, 1.18, k / GO)
    const gone = on ? key(k, [[0, 0.75], [COME, 0]]) : smooth(0, GO, k) * 0.95
    this.mat.uniforms.uA.value.set(Math.max(flash, on && !this.plain ? 0.8 * (1 - smooth(0, COME, k)) : 0), (this.clock * 17) % TAU, 1e-6, gone)

    const g = this.gait * TAU
    this.bob = 0.17 * run * Math.sin(g + 1.9) + (1 - run) * 0.015 * Math.sin(this.clock * 1.8); this.pitch = 0.15 * run * Math.sin(g + 0.4)
    const dx = this.x - at.x, dz = this.z - at.z, c = Math.cos(yaw), s = Math.sin(yaw)
    this.group.position.set(dx * c - dz * s, 0, dx * s + dz * c); this.group.rotation.y = this.yaw - yaw
    this.group.scale.setScalar(size)
    this.body.position.set(0, BACK + this.bob, 0); this.body.rotation.x = this.pitch
    this.body.updateMatrix()
    for (const L of this.legs) {
      A.set(L.s * 0.32, -0.14, L.hind ? -0.7 : 0.72).applyMatrix4(this.body.matrix)
      const f = (((this.gait + L.at) % 1) + 1) % 1, half = ((BOUND * DUTY) / 2) * run, down = f < DUTY, q = (f - DUTY) / (1 - DUTY)
      const w = down ? 1 - (2 * f) / DUTY : -1 + 2 * smooth(0, 1, q), up = down ? 0 : Math.sin(q * Math.PI) * run
      B.set(L.s * 0.36, up * 0.5, (L.hind ? -0.62 : 0.74) + w * half * 1.25 + (L.hind ? 0.1 : 0.12) * up)
      elbow(A, B, LEG.up, LEG.low, P.set(L.s * 0.15, 0, L.hind ? -1 : 1), E)
      L.a.position.copy(A); aim(L.a, D.subVectors(A, E), FWD)
      L.b.position.copy(E); aim(L.b, D.subVectors(E, B), FWD)
    }
  }
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), P = new THREE.Vector3(), FWD = new THREE.Vector3(0, 0, 1)
