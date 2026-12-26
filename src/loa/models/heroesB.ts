/**
 * Seven generals, from the river of 938 to the river of 1288. Bodies, hats and blades come from the shared wardrobe
 * (figure.ts); what only one of them carries is made here. From the height of the game each has one thing of his own:
 *   Ngô Quyền        bronze all over, and an iron-shod stake of Bạch Đằng standing off his back
 *   Đinh Bộ Lĩnh     three pale reed plumes above a square leather cap
 *   Lê Hoàn          yellow from head to foot, a red dragon on his back
 *   Lý Thường Kiệt   black and crimson, a crescent on a long red pole
 *   Trần Hưng Đạo    white hair and beard over gold, a wide red cape
 *   Phạm Ngũ Lão     plain pale coat, a basket on his back, the longest lance of all
 *   Yết Kiêu         bare skin, a rope round him, three prongs
 */
import * as THREE from 'three'
import { spot, stroke, type Surf, type V2 } from '../../models/boss/kit.ts'
import type { HeroId } from '../core/types.ts'
import {
  TAU, ball, bead, between, carve, disc, flutter, general, headband, held, helmet, lerp, line, longSword, onHead, plus, rod, scroll, shell, sheet, spear, stick,
  strap, strip, sword, tris, tube, tuft, type At, type Geo, type HeroModel, type Hold, type PalName, type Sway, type V3,
} from './figure.ts'

const PI = Math.PI

// ------------------------------------------------------------------ small things of his own

/** Point round the trunk: `yaw` from the front, his left > 0, `lift` off the coat. */
const round = (at: At, yaw: number, y: number, lift: number): V3 => { const [w, d] = at.girth(y); return [Math.sin(yaw) * (w + lift), y, Math.cos(yaw) * (d + lift)] }

/** A helmet worn a little high, so that brow and eyes are seen under the rim. */
const high = (q: Geo, f: (g: Geo) => void) => q.at([0, 0.05, -0.01], f)
/** How a pole or blade must be turned to run along `dir` with its edge toward `edge`. */
function gripTo(dir: V3, edge: V3): V3 {
  const y = new THREE.Vector3(...dir).normalize(), x = new THREE.Vector3().crossVectors(y, new THREE.Vector3(...edge)).normalize(), z = new THREE.Vector3().crossVectors(x, y)
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  return [e.x, e.y, e.z]
}
/** White hair combed up to the knot, lock beside lock: the light in the furrows makes hair of it, plain cloth-white would look like a cap. */
function combed(q: Geo, a: Sway) {
  const n = 22, front = (yaw: number) => { const w = Math.abs(yaw); return w < 1.05 ? lerp(0.175, 0.1, (w / 1.05) ** 2) : w < 1.6 ? lerp(0.1, 0.05, (w - 1.05) / 0.55) : lerp(0.05, -0.22, Math.min(1, (w - 1.6) / 0.5)) }
  const row = (t: number) => Array.from({ length: n }, (_, j) => {
    let yaw = PI + (j / n) * TAU
    if (yaw > PI) yaw -= TAU
    return plus(onHead(yaw, lerp(front(yaw), 0.284, t), t ? (j % 2 ? 0.06 : 0.024) * (1 - 0.35 * t) : 0.032), [0, 0.04 * t * t, 0])
  })
  sheet(q, [0, 0.12, 0.4, 0.72, 1].map(row), 'trang', { closed: true, line, anim: a, paint: (i, j) => (i && j % 4 === 1 ? 'giay' : 'trang') })
}
/** Neck guard over the place where coat and plates meet, and the collar of the coat standing out of it. */
function gorget(g: Geo, at: At, c: PalName, edge: PalName, cloth: PalName) {
  const [w, d] = at.girth(0.97), [u, e] = at.girth(1.02)
  shell(g, [[0, 0.935, 0, w + 0.05, d + 0.05], [0, 0.965, 0, w + 0.05, d + 0.05], [0, 1.03, 0, u + 0.03, e + 0.03], [0, 1.065, -0.005, 0.19, 0.17]], c, { sides: 12, anim: at.top, paint: i => (i ? c : edge) })
  shell(g, [[0, 1.045, -0.005, 0.208, 0.188], [0, 1.085, -0.01, 0.196, 0.18], [0, 1.09, -0.01, 0.15, 0.14]], cloth, { sides: 10, anim: at.top })
}

/** A stake of the Bạch Đằng: a young trunk hewn to a point, shod with iron, rope still round it. Stands along +y, `lo` below its middle and `hi` above. */
function stake(g: Geo, p: V3, r: V3, lo: number, hi: number, sway?: Sway) {
  held(g, p, r, sway, (q, a) => {
    // hewn, not turned: seven flat faces and never quite round
    shell(q, [[0.01, -lo, 0, 0.07, 0.066], [0, -lo * 0.4, 0, 0.084, 0.08], [-0.012, hi * 0.3, 0.004, 0.078, 0.082], [0, hi * 0.62, 0, 0.072, 0.07]], 'lim', { sides: 7, anim: a, flat: true, cap: [0.015, undefined], paint: (i, j) => ((i * 3 + j) % 5 === 0 ? 'goSam' : 'lim') })
    shell(q, [[0, hi * 0.6, 0, 0.088, 0.086], [0, hi * 0.68, 0, 0.082, 0.08], [0, hi, 0, 0.004, 0.004]], 'thep', { sides: 7, anim: a, flat: true, paint: i => (i ? 'thep' : 'sat') })
    for (const y of [-lo * 0.28, hi * 0.22]) shell(q, [[0, y, 0, 0.09, 0.088], [0, y + 0.02, 0, 0.1, 0.098], [0, y + 0.07, 0, 0.1, 0.098], [0, y + 0.09, 0, 0.09, 0.088]], 'rom', { sides: 7, anim: a })
  })
}

/** Bông lau: a soft silver plume on a bending stem, thick in the middle, its hairs all combed toward the tip. */
function reed(g: Geo, foot: V3, mid: V3, tip: V3, fat: number, base: Sway, seed: number) {
  const sway = flutter(base, (_x, y) => { const k = Math.max(0, y - 1.15); return [0.1 * k, 0, 0.13 * k, seed] })
  const at = (t: number): V3 => { const a = between(foot, mid, t), b = between(mid, tip, t); return between(a, b, t) }
  tube(g, [foot, at(0.25), at(0.5)], [0.018, 0.016, 0.014], 'tre', { sides: 4, anim: sway })
  tube(g, [at(0.47), at(0.58), at(0.72), at(0.86), at(1)], [0.014, fat * 0.75, fat, fat * 0.62, 0.006], 'caoLong', { sides: 5, anim: sway })
  const n = 10
  for (let i = 0; i < n; i++) {
    const t = lerp(0.5, 0.94, i / (n - 1)), p = at(t), d = plus(at(Math.min(1.1, t + 0.1)), p, -1), k = 0.2 / Math.hypot(...d), q = i * 2.4 + seed, r = fat * (0.7 + 0.5 * Math.sin(PI * i / n))
    const x = Math.sin(q), z = Math.cos(q), root = plus(p, [x * fat * 0.45, 0, z * fat * 0.45])
    strip(g, [root, plus(plus(p, d, k * 0.6), [x * r * 1.5, -0.005, z * r * 1.5]), plus(plus(p, d, k * 1.15), [x * r * 1.7, -0.05, z * r * 1.7])], [0.016, 0.034, 0.003], [z, 0.1, -x], i % 3 ? 'giay' : 'bot', { line: 0.15, anim: sway })
  }
}

/** Mũ tứ phương bình đính: the cap the ten armies of the Đinh wore, four pieces of leather sewn to a flat square top, wide below. */
function squareCap(g: Geo, c: PalName, seam: PalName, a: Sway) {
  const lo = 0.41, hi = 0.3, y0 = 0.1, y1 = 0.41
  shell(g, [[0, y0, 0, lo, lo], [0, y0 + 0.075, 0, lo * 0.985, lo * 0.985], [0, y1, -0.02, hi, hi]], c, { sides: 4, flat: true, anim: a, cap: [undefined, 0.012], paint: i => (i ? c : seam) })
  shell(g, [[0, y1 - 0.045, -0.018, hi + 0.022, hi + 0.022], [0, y1 + 0.012, -0.02, hi + 0.012, hi + 0.012]], seam, { sides: 4, flat: true, anim: a })
  // stitched along the four edges
  for (const x of [1, -1]) for (const z of [1, -1]) stick(g, [x * lo * 0.7, y0 + 0.06, z * lo * 0.7], [x * hi * 0.72, y1 - 0.02, z * hi * 0.72 - 0.02], 0.016, seam, a, 4)
  disc(g, [0, 0.245, 0.262], [-0.22, 0, 0], 0.062, 'vang', 'son', a, 8)
}

/** Where a cloak hangs: u from the collar to the hem, v from his left to his right. Cut like the cape of the wardrobe, but `deep` says how far it stands off: a long robe swings under it. */
function mantleAt(at: At, low: number, wide: number, deep: number): Surf {
  const [sw, sd] = at.girth(1)
  return (t, v) => {
    const u = v * 2 - 1, y = lerp(1.06, low, t), w = lerp(sw * 0.98, wide, Math.max(0, t) ** 0.8), fold = Math.cos(u * PI * 2) * 0.026 * t
    return [-u * w, y - 0.02 * u * u, -lerp(sd + 0.055, deep, Math.max(0, t) ** 0.75) * (1 - 0.5 * u * u * (1 - t * 0.35)) - 0.025 - fold]
  }
}

/** The cloth itself. Hands back its shape and its motion for whoever sews on it. */
function mantle(g: Geo, at: At, c: PalName, trim: PalName, low: number, wide: number, deep: number): [Surf, Sway] {
  const S = mantleAt(at, low, wide, deep), rows = 6, cols = 10
  const wave: Sway = (x, y) => { const h = Math.max(0, 1.02 - y) / 0.9; return [0.02 * h, 0.024 * (1 - h) + 0.02 * h, 0.085 * h * h + 0.02 * h, PI / 2 + 1.5 * h + x * 1.4] }
  sheet(g, Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => S(1 - i / rows, j / cols))), c, { line, anim: wave, paint: (i, j) => (i === 0 || j === 0 || j === cols - 1 ? trim : c) })
  for (const s of [1, -1]) disc(g, round(at, s * 0.75, 1.0, 0.04), [-0.6, s * 0.5, 0], 0.055, 'vang', 'son', at.top, 7)
  return [S, wave]
}

/** The royal robe the army laid on Lê Hoàn's shoulders: yellow, hemmed with red, one long dragon climbing toward the sun. */
function dragonMantle(g: Geo, at: At, low: number, wide: number) {
  const [S, wave] = mantle(g, at, 'luaChin', 'son', low, wide, 0.6)
  // embroidery lies on the outer side; the thread must fly with the cloth
  const sew = (pts: V2[], w: number | ((t: number) => number), c: PalName, seg: number, lift = 0.014) => {
    stroke(g, S, pts, w, c, { seg, lift, line: 0.2, anim: wave })
  }
  // the dragons of that age are all body: a river of even bends, thin at the tail, the head high
  const body: V2[] = [[0.86, 0.3], [0.8, 0.5], [0.76, 0.7], [0.64, 0.72], [0.6, 0.52], [0.55, 0.29], [0.43, 0.27], [0.38, 0.48], [0.34, 0.68], [0.23, 0.68], [0.2, 0.53]]
  sew(body, t => 0.03 + 0.08 * Math.sin(PI * Math.min(0.5, 0.05 + t * 0.6)), 'son', 32)
  sew(body.slice(1, -1), t => 0.012 + 0.018 * t, 'luaChin', 22, 0.024)
  // head, mane, whisker, four feet and the pearl
  sew([[0.225, 0.56], [0.19, 0.48], [0.2, 0.41]], t => 0.135 * (1 - t * 0.6), 'son', 4, 0.018)
  sew([[0.18, 0.55], [0.13, 0.62], [0.12, 0.72]], t => 0.045 * (1 - t) + 0.006, 'son', 3, 0.018)
  sew([[0.2, 0.58], [0.18, 0.7], [0.2, 0.78]], t => 0.04 * (1 - t) + 0.006, 'vang', 3, 0.02)
  for (const [u, v, du, dv] of [[0.74, 0.72, 0.03, 0.13], [0.57, 0.31, 0.05, -0.12], [0.41, 0.3, -0.04, -0.12], [0.33, 0.68, 0.06, 0.12]]) sew([[u, v], [u + du * 0.6, v + dv * 0.6], [u + du * 1.5, v + dv]], t => 0.042 * (1 - t * 0.7), 'son', 3)
  spot(g, S, [0.24, 0.28], 0.05, 'son', { seg: 8, lift: 0.012, line: 0.2, anim: wave }); spot(g, S, [0.24, 0.28], 0.032, 'trang', { seg: 8, lift: 0.02, line: 0.2, anim: wave })
}

/** The front of a robe worn open over armour: a broad lapel down each side of the chest. */
function lapels(g: Geo, at: At, c: PalName, edge: PalName) {
  const ys = [0.6, 0.74, 0.88, 1.0, 1.07]
  for (const s of [1, -1]) sheet(g, ys.map((y, i) => [0.3 + i * 0.05, 0.42 + i * 0.05, 0.95, 1.55].map(q => { const p = round(at, s * q, Math.min(y, 1.02), 0.072); return [p[0], y - (i === 4 ? 0.02 * Math.abs(q - 0.6) : 0), p[2]] as V3 })), c, { line, anim: at.top, paint: (_i, j) => (j ? c : edge) })
}

/** Two long ends of silk from the shoulders, as on the stone guardians of the Lý pagodas. */
function silk(g: Geo, at: At, c: PalName, c2: PalName) {
  for (const s of [1, -1]) {
    const z = -at.girth(1)[1], x = at.girth(1)[0]
    strip(g, [[s * x * 0.55, 1.03, z - 0.02], [s * x * 1.0, 0.86, z - 0.16], [s * x * 1.05, 0.6, z - 0.27], [s * x * 1.45, 0.34, z - 0.34], [s * x * 1.35, 0.14, z - 0.44]], [0.05, 0.085, 0.09, 0.1, 0.085], [1, 0, s * 0.35], c, {
      line, paint: i => (i === 3 ? c2 : c), anim: flutter(at.top, (_x, y) => { const h = Math.max(0, 1.0 - y); return [0.06 * h, 0.02 * h, 0.2 * h * h, s * 0.9 + h * 2] }),
    })
  }
}

/** Đan sọt: the basket he was weaving when the king's vanguard came by, splints still standing in it. */
function basket(g: Geo, at: At) {
  held(g, plus(at.back, [0, -0.1, -0.21]), [-0.1, 0, 0], at.top, (q, a) => {
    shell(q, [[0, -0.24, 0, 0.15, 0.13], [0, -0.12, 0, 0.205, 0.175], [0, 0.0, 0, 0.23, 0.195], [0, 0.12, 0, 0.24, 0.205], [0, 0.22, 0, 0.245, 0.21]], 'rom', { sides: 14, anim: a, cap: [0.01, undefined], paint: (i, j) => ((i + j) % 2 ? 'romSam' : 'luaChin') })
    shell(q, [[0, 0.19, 0, 0.25, 0.215], [0, 0.205, 0, 0.268, 0.232], [0, 0.245, 0, 0.268, 0.232], [0, 0.262, 0, 0.225, 0.19]], 'luaChin', { sides: 14, anim: a })
    shell(q, [[0, 0.06, 0, 0.19, 0.16], [0, 0.258, 0, 0.228, 0.193]], 'goSam', { sides: 14, anim: a, cap: [0, undefined] })
    for (const [x, z, l, k] of [[-0.12, 0.02, 0.24, -0.1], [0.02, -0.08, 0.3, 0.02], [0.12, 0.03, 0.2, 0.12], [-0.03, 0.09, 0.17, -0.05]]) strip(q, [[x, 0.12, z], [x + k * 0.5, 0.2 + l * 0.5, z - 0.01], [x + k * 1.4, 0.2 + l, z - 0.05]], [0.018, 0.018, 0.012], [1, 0, 0.5], 'treNon', { line: 0.2, anim: a })
  })
  for (const s of [1, -1]) sheet(g, [0, 1].map(k => [[0.3, 0.7], [0.4, 0.86], [0.52, 0.96], [0.78, 1.025], [1.15, 1.05], [1.6, 1.055], [2.1, 1.04], [2.5, 0.97], [2.7, 0.86]].map(([yaw, y]) => round(at, s * (yaw + k * 0.17), y, 0.076))), 'lim', { line, anim: at.top })
}

/** Rope over one shoulder and under the other arm, wound `n` times. */
function coil(g: Geo, at: At, n: number, c: PalName) {
  for (let k = 0; k < n; k++) {
    const m = 14, pts: V3[] = []
    for (let i = 0; i <= m; i++) {
      const q = PI + (i / m) * TAU, y = 0.8 + 0.25 * Math.cos(q) + (k - (n - 1) / 2) * 0.062 * (Math.cos(q) > 0.6 ? 0.35 : 1), [w, d] = at.girth(Math.min(1.0, y)), lift = 0.03 + (k % 2) * 0.012
      const x = Math.cos(q) * (w + (Math.cos(q) < -0.5 ? 0.02 : -0.06)) + (Math.cos(q) > 0.6 ? (k - (n - 1) / 2) * 0.05 : 0), z = Math.sin(q) * (d + lift)
      pts.push([x, y, z])
    }
    tube(g, pts, pts.map(() => 0.032), c, { sides: 5, anim: at.top, paint: (i, j) => ((i + j) % 3 ? c : 'romSam') })
  }
}

/** Runs `f` in the space of the right shoulder although the weapon is drawn in that of the fist. */
function sleeve(g: Geo, hand: V3, grip: V3, f: (g: Geo) => void) {
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...grip)).invert())
  g.at([0, 0, 0], q => q.at([-hand[0], -hand[1], -hand[2]], f), [e.x, e.y, e.z])
}
/** Elbow of an arm of the wardrobe, from the shoulder at the origin. */
function elbowOf(hand: V3, s: number): V3 {
  const b = Math.sqrt(Math.max(0, 0.255 ** 2 - (Math.hypot(...hand) / 2) ** 2))
  return [hand[0] / 2 + s * b * 0.62, hand[1] / 2 - b * 0.2, hand[2] / 2 - b * 0.75]
}
/** Ink under the skin of an arm: two rings of saw teeth above the elbow, a broad one below. The men of 1285 wore their oath there. */
function tattoo(g: Geo, hand: V3, s: number, sway?: Sway) {
  const e = elbowOf(hand, s), ring = (a: V3, b: V3, t0: number, t1: number, r0: number, r1: number, teeth: boolean) =>
    tube(g, [between(a, b, t0), between(a, b, t1)], [r0, r1], 'lamSam', { sides: 9, anim: sway, line: 0.1, paint: (_i, _j, h) => (teeth && h ? null : 'lamSam') })
  const o: V3 = [0, 0, 0]
  ring(o, e, 0.4, 0.52, 0.121, 0.117, false); ring(o, e, 0.52, 0.74, 0.118, 0.107, true)
  ring(e, hand, 0.28, 0.36, 0.1, 0.101, false); ring(e, hand, 0.36, 0.6, 0.101, 0.09, true)
}

/** Kích: a spear and a crescent moon on one pole, a spur behind. The moon is what he sweeps with. */
const kich = (U: number, D: number): Hold['weapon'] => (g, a) => {
  rod(g, [0, -D, 0], [0, U, 0], 0.032, 0.03, 6, 'son', { line, anim: a })
  shell(g, [[0, -D, 0, 0.024, 0.024], [0, -D + 0.1, 0, 0.045, 0.045]], 'vang', { sides: 6, anim: a, cap: [0.07, undefined] })
  shell(g, [[0, U - 0.1, 0, 0.045, 0.045], [0, U, 0, 0.058, 0.058], [0, U + 0.06, 0, 0.034, 0.034]], 'vang', { sides: 6, anim: a })
  carve(g, [[0, U + 0.03, 0], [0, U + 0.3, 0], [0, U + 0.62, 0]], t => (t > 0.98 ? 0 : t < 0.5 ? 0.03 + 0.03 * t : 0.075 * (1 - (t - 0.5) * 1.9)), 0.022, [0, 0, 1], 'thep', { seg: 6, line, anim: a })
  carve(g, [[0, U - 0.03, 0.12], [0, U + 0.05, 0.24], [0, U + 0.2, 0.3], [0, U + 0.35, 0.24], [0, U + 0.46, 0.09]], t => 0.006 + 0.062 * Math.sin(PI * t), 0.018, [0, 0, 1], 'thep', { seg: 8, line, anim: a })
  for (const y of [0.13, 0.27]) stick(g, [0, U + y, 0], [0, U + y, 0.24], 0.016, 'vang', a, 4)
  carve(g, [[0, U + 0.2, -0.02], [0, U + 0.19, -0.13], [0, U + 0.09, -0.24]], t => 0.045 * (1 - t) + 0.003, 0.016, [0, 1, 0], 'thep', { seg: 3, line, anim: a })
  tuft(g, [0, U - 0.08, 0], 0.24, 'son', a)
}

/** Đinh ba: three barbed prongs on a bamboo pole. */
const trident = (U: number, D: number): Hold['weapon'] => (g, a) => {
  rod(g, [0, -D, 0], [0, U, 0], 0.034, 0.03, 6, 'treNon', { line, anim: a })
  for (let i = 1; i < 5; i++) { const y = lerp(-D, U, i / 5); shell(g, [[0, y - 0.016, 0, 0.043, 0.043], [0, y + 0.016, 0, 0.043, 0.043]], 'tre', { sides: 6, anim: a }) }
  shell(g, [[0, U - 0.1, 0, 0.045, 0.045], [0, U + 0.02, 0, 0.055, 0.055], [0, U + 0.07, 0, 0.034, 0.034]], 'dong', { sides: 7, anim: a })
  // the fork lies across the edge, so that it is broad when seen from above
  carve(g, [[-0.19, U + 0.12, 0], [-0.1, U + 0.05, 0], [0, U + 0.035, 0], [0.1, U + 0.05, 0], [0.19, U + 0.12, 0]], 0.03, 0.028, [0, 1, 0], 'thep', { seg: 6, line, anim: a })
  for (const s of [-1, 0, 1]) {
    const x = s * 0.19, y0 = U + (s ? 0.1 : 0.03), y1 = U + (s ? 0.42 : 0.52)
    carve(g, [[x, y0, 0], [x * 1.04, (y0 + y1) / 2, 0], [x, y1, 0]], t => (t > 0.98 ? 0 : t > 0.62 ? 0.055 * (1 - (t - 0.62) * 2.3) : 0.024), 0.02, [1, 0, 0], 'thep', { seg: 6, line, anim: a })
  }
  tuft(g, [0, U - 0.08, 0], 0.17, 'son', a, 5)
}

/** Mallet and chisel, pushed through the sash at his left hip: with these he opened the enemy's hulls. */
function drillKit(g: Geo, at: At) {
  held(g, plus(at.hip, [0.03, -0.03, 0.08]), [0.25, 0.5, -0.2], at.top, (q, a) => {
    stick(q, [0, -0.26, 0], [0, 0.12, 0], 0.022, 'go', a, 5)
    shell(q, [[-0.11, 0.13, 0, 0.066, 0.066], [0.11, 0.13, 0, 0.066, 0.066]], 'lim', { side: [0, 1, 0], sides: 8, anim: a, cap: [0.005, 0.005] })
    for (const s of [1, -1]) shell(q, [[s * 0.075, 0.13, 0, 0.072, 0.072], [s * 0.1, 0.13, 0, 0.072, 0.072]], 'dong', { side: [0, 1, 0], sides: 8, anim: a })
  })
  held(g, plus(at.hip, [-0.06, -0.02, 0.17]), [0.2, 0.3, 0.25], at.top, (q, a) => {
    stick(q, [0, 0.0, 0], [0, 0.17, 0], 0.03, 'go', a, 6)
    shell(q, [[0, 0.16, 0, 0.036, 0.036], [0, 0.19, 0, 0.036, 0.036]], 'dong', { sides: 6, anim: a, cap: [undefined, 0.01] })
    carve(q, [[0, 0, 0], [0, -0.14, 0], [0, -0.27, 0]], t => 0.024 + 0.012 * t, t => 0.02 * (1 - t) + 0.002, [1, 0, 0], 'dong', { seg: 2, line, anim: a })
  })
}

/** Breeches cut off above the knee, a leg at a time so that each goes with its own step. */
function breeches(g: Geo, at: At, c: PalName, hem: PalName) {
  for (const s of [1, -1]) shell(g, [[s * 0.137, 0.3, -0.006, 0.142, 0.146], [s * 0.137, 0.345, -0.006, 0.146, 0.15], [s * 0.13, 0.56, 0, 0.15, 0.158]], c, { sides: 8, anim: at.leg(s), paint: i => (i ? c : hem) })
}

/** Plates that sweep up beside a helmet like the eaves of a pagoda. */
function eaves(g: Geo, c: PalName, edge: PalName, a: Sway) {
  for (const s of [1, -1]) {
    strip(g, [[s * 0.3, 0.02, 0.1], [s * 0.4, 0.06, -0.03], [s * 0.47, 0.18, -0.16], [s * 0.5, 0.34, -0.26]], [0.07, 0.1, 0.075, 0.008], [0, 0.8, 0.6], c, { line, fold: 0.2 * s, anim: a })
    strip(g, [[s * 0.315, -0.04, 0.08], [s * 0.415, -0.02, -0.06], [s * 0.485, 0.11, -0.2], [s * 0.515, 0.36, -0.28]], [0.02, 0.022, 0.022, 0.012], [0, 0.8, 0.6], edge, { line, anim: a })
  }
}

// ------------------------------------------------------------------ the seven

/** 938. Bronze plates over dark red, two bright mirrors on the breast as the armour of his century had. */
function ngoQuyen() {
  return general({
    size: 1.15, wide: 1.12, face: { beard: 'quai', stern: 0.6, brow: 1.35, blush: false }, hair: null,
    top: 'sonSam', trim: 'vang', collar: 'tron', hem: 0.2, slit: true, low: 'sonSam', boot: 'dai', belt: 'dai', buckle: 'vang', guard: 'dong',
    armour: { kind: 'phien', c: 'dong', c2: 'sonSam', skirt: 3 }, shoulder: { c: 'dong', c2: 'vang', rows: 2 },
    hold: { swing: 'chem', weapon: sword({ len: 1.02, w: 0.066, hilt: 'sonSam', guard: 'vang' }) },
  }, (g, at) => {
    at.head((q, a) => high(q, h => helmet(h, 'dong', 'vang', a, { tall: 0.27, top: 'ngu', tuft: 'son', nape: 'sonSam', brim: 0.015 })))
    for (const s of [1, -1]) disc(g, round(at, s * 0.46, 0.885, 0.04), [-0.1, s * 0.42, 0], 0.1, 'vang', 'dong', at.top, 8)
    strap(g, at, -1, 'dai', 0.034, 0.05)
    stake(g, plus(at.back, [0.04, 0.06, -0.1]), [-0.1, 0, -0.5], 0.72, 1.12, at.top)
  })
}

/** The herd boy who drilled his friends under flags of reed: hide of the buffalo laced with straw rope, broad blade, bare shins. */
function dinhBoLinh() {
  return general({
    size: 1.14, wide: 1.16, face: { beard: 'chom', stern: 0.5, brow: 1.4 }, hair: 'bui sau', tie: 'son',
    top: 'romSam', trim: 'son', hem: 0.27, slit: true, low: 'datDam', belt: 'lim', buckle: 'vang', sash: 'son', guard: 'dai',
    collar: 'tron', armour: { kind: 'phien', c: 'dai', c2: 'rom', skirt: 2 }, shoulder: { c: 'trau', c2: 'rom', rows: 2 },
    hold: { swing: 'chem', weapon: sword({ len: 0.98, w: 0.098, curve: 0.1, hilt: 'lim', guard: 'dong', ring: 'vang' }) },
  }, (g, at) => {
    at.head((q, a) => squareCap(q, 'dai', 'vang', a))
    gorget(g, at, 'trau', 'rom', 'son')
    const b = plus(at.back, [0, -0.2, -0.07])
    reed(g, plus(b, [0.02, 0, 0]), [0.03, 1.8, -0.36], [-0.05, 2.32, -0.85], 0.088, at.top, 0.4)
    reed(g, plus(b, [0.07, 0, 0]), [0.34, 1.66, -0.34], [0.98, 1.86, -0.62], 0.08, at.top, 2.1)
    reed(g, plus(b, [-0.04, 0, 0]), [-0.3, 1.66, -0.38], [-0.9, 1.9, -0.72], 0.08, at.top, 4.2)
    // the case the stems stand in
    shell(g, [plus(b, [0, -0.12, 0]), plus(b, [0, 0.16, 0]), plus(b, [0, 0.2, 0])].map((p, i) => [...p, 0.1 + i * 0.012, 0.075 + i * 0.01] as [number, number, number, number, number]), 'dai', { sides: 8, anim: at.top, cap: [0.01, undefined], paint: i => (i ? 'dong' : 'dai') })
    strap(g, at, 1, 'son', 0.028, 0.075)
  })
}

/** General of the ten armies, on the day the yellow robe was put over his armour. */
function leHoan() {
  return general({
    size: 1.15, wide: 1.1, face: { beard: 'chom', stern: 0.45, brow: 1.2 }, hair: null,
    top: 'luaChin', trim: 'son', collar: 'tron', hem: 0.1, flare: 0.43, slit: true, low: 'sonSam', boot: 'toc', belt: 'son', buckle: 'vang', sleeve: 'rong',
    armour: { kind: 'phien', c: 'dong', c2: 'sonSam', mirror: 'vang' },
    hold: { swing: 'chem', weapon: longSword({ hilt: 'sonSam', guard: 'vang', tassel: 'son' }) },
  }, (g, at) => {
    at.head((q, a) => high(q, h => {
      helmet(h, 'vang', 'sonSam', a, { tall: 0.3, top: 'cau', nape: 'luaChin', brim: 0.01, ribs: 4 })
      eaves(h, 'vang', 'son', a)
      disc(h, [0, 0.16, 0.315], [-0.25, 0, 0], 0.075, 'vang', 'trang', a, 8)
    }))
    lapels(g, at, 'luaChin', 'son')
    dragonMantle(g, at, 0.13, 0.5)
  })
}

/** Thái úy of the Lý: black lacquer laced with crimson, no beard, a halberd taller than himself. */
function lyThuongKiet() {
  return general({
    size: 1.17, wide: 1.05, face: { stern: 0.55, brow: 1.1, blush: false }, hair: null,
    top: 'son', trim: 'vang', collar: 'tron', hem: 0.15, flare: 0.41, slit: true, low: 'sonSam', boot: 'toc', belt: 'son', buckle: 'vang', guard: 'muc',
    armour: { kind: 'phien', c: 'muc', c2: 'son', skirt: 3, mirror: 'vang' }, shoulder: { c: 'muc', c2: 'son', rows: 3 },
    hold: { swing: 'vung', weapon: kich(1.14, 0.72), hand: [-0.15, -0.35, 0.19], grip: gripTo([-0.42, 0.8, 0.4], [0.9, 0.3, 0.4]) },
  }, (g, at) => {
    at.head((q, a) => high(q, h => {
      helmet(h, 'muc', 'vang', a, { tall: 0.3, top: 'nhon', nape: 'muc', brim: 0.02 })
      eaves(h, 'muc', 'vang', a)
      // horsetail from the spike, blown back
      const s = flutter(a, (_x, _y, z) => { const k = Math.max(0, -z); return [0.16 * k, 0.05 * k, 0.05 * k, 0.5] })
      for (const x of [-1, 0, 1]) strip(h, [[0, 0.55, -0.01], [x * 0.05, 0.66, -0.16], [x * 0.12, 0.52, -0.4], [x * 0.16, 0.2, -0.58]], [0.025, 0.06, 0.075, 0.012], [1, 0, 0], x ? 'son' : 'sonSam', { line, anim: s })
    }))
    gorget(g, at, 'muc', 'vang', 'son')
    silk(g, at, 'son', 'vang')
  })
}

/** The Prince of Hưng Đạo in his last campaigns: white-haired, gold plates laced with red, a cape for the whole army to follow. */
function tranHungDao() {
  return general({
    size: 1.2, wide: 1.12, face: { beard: 'dai', stern: 0.35, brow: 1.5, blush: false }, hair: null, hairC: 'trang',
    top: 'sonSam', trim: 'luaChin', collar: 'tron', hem: 0.12, flare: 0.41, slit: true, low: 'sonSam', boot: 'toc', belt: 'lim', buckle: 'vang', guard: 'vang',
    armour: { kind: 'phien', c: 'vang', c2: 'son', skirt: 3 }, shoulder: { c: 'vang', c2: 'son', rows: 3 },
    hold: { swing: 'chem', weapon: longSword({ len: 1.36, hilt: 'son', guard: 'vang', tassel: 'luaChin' }) },
  }, (g, at) => {
    at.head((q, a) => {
      combed(q, a)
      // a prince's coronet: yellow band, gold leaves over the brow, the white hair left open to the sky
      shell(q, [[0, 0.1, 0, 0.326, 0.326], [0, 0.17, -0.004, 0.326, 0.326]], 'luaChin', { sides: 14, anim: a })
      for (const k of [-2, -1, 0, 1, 2]) { const w = k * 0.5, x = Math.sin(w), z = Math.cos(w), l = 0.24 - Math.abs(k) * 0.05; strip(q, [[x * 0.332, 0.11, z * 0.332], [x * 0.35, 0.11 + l * 0.5, z * 0.35], [x * 0.335, 0.11 + l, z * 0.33]], [0.06, 0.075, 0.006], [z, 0, -x], 'vang', { line, fold: 0.25, anim: a }) }
      disc(q, [0, 0.17, 0.36], [-0.05, 0, 0], 0.052, 'vang', 'son', a, 7)
      // the knot stands in a small gold crown of its own, pinned through
      shell(q, [[0, 0.3, -0.045, 0.125, 0.125], [0, 0.35, -0.055, 0.15, 0.15], [0, 0.45, -0.06, 0.13, 0.13], [0, 0.53, -0.06, 0.05, 0.05]], 'vang', { sides: 8, anim: a, cap: [undefined, 0.02], paint: i => (i ? 'vang' : 'luaChin') })
      stick(q, [-0.24, 0.4, -0.058], [0.24, 0.4, -0.058], 0.016, 'vang', a, 5)
      for (const s of [1, -1]) bead(q, [s * 0.25, 0.4, -0.058], 0.036, 'son', a)
      // the hair behind the ears falls white on the collar
      for (const s of [1, -1]) strip(q, [[s * 0.27, -0.02, -0.03], [s * 0.31, -0.2, 0.0], [s * 0.27, -0.36, 0.07]], [0.04, 0.05, 0.01], [0.3 * s, 0, 1], 'trang', { line, anim: a })
    })
    gorget(g, at, 'vang', 'son', 'sonSam')
    mantle(g, at, 'son', 'luaChin', 0.08, 0.56, 0.58)
    // Hịch tướng sĩ, through the belt at the left where the hand finds it
    scroll(g, round(at, 0.62, 0.62, 0.09), [0.5, 0.6, 0.95], at.top, 0.36)
  })
}

/** The young man of Phù Ủng. A weaver's undyed jacket, leather over it, his leg still bound where the lance went in. */
function phamNguLao() {
  return general({
    size: 1.12, wide: 1.0, face: { stern: 0.3, brow: 1.1 }, hair: 'bui', tie: 'son',
    top: 'vai', trim: 'datDam', collar: 'cheo', hem: 0.42, flare: 0.325, low: 'datDam', belt: 'son', sleeve: 'hep', guard: 'dai',
    armour: { kind: 'phien', c: 'dai', c2: 'dong' },
    hold: { swing: 'dam', weapon: spear({ up: 1.66, down: 0.86, pole: 'go', tuft: 'son', w: 0.075, r: 0.033 }) },
  }, (g, at) => {
    at.head((q, a) => headband(q, 'son', a, { h: 0.075, long: 0.3 }))
    gorget(g, at, 'vai', 'datDam', 'vai')
    // the jacket closes left over right, a brown border down each side
    for (const [q0, q1, y1] of [[-0.8, -0.05, 0.99], [0.8, -0.2, 0.965]]) sheet(g, [-1, 1].map(k => Array.from({ length: 8 }, (_, i) => round(at, lerp(q0, q1, i / 7) + k * 0.05, lerp(1.05, y1, i / 7) + k * 0.018, q0 > 0 ? 0.094 : 0.086))), 'datDam', { line, anim: at.top })
    basket(g, at)
    shell(g, [[-0.132, 0.3, -0.008, 0.122, 0.126], [-0.132, 0.4, -0.006, 0.134, 0.138]], 'trang', { sides: 8, anim: at.leg(-1) })
    ball(g, [-0.25, 0.355, 0.03], 0.034, 'trang', at.leg(-1))
  })
}

/** The diver of the Prince's household: cropped hair, tattooed arms, a rope and his tools. */
function yetKieu() {
  const hand: V3 = [-0.12, -0.35, 0.2], grip: V3 = [0.75, 0, 0.16]
  return general({
    size: 1.12, wide: 1.1, face: { beard: 'ria', stern: 0.45, brow: 1.2, blush: false }, hair: 'ngan',
    top: 'daNguoi', collar: 'tran', sleeve: 'tran', legs: 'kho', low: 'toc', trim: 'son', sash: 'son',
    hold: { swing: 'dam', hand, grip, weapon: (g, a) => { trident(1.12, 0.82)(g, a); sleeve(g, hand, grip, q => tattoo(q, hand, -1, a && (() => { const m = a(0, 0, 0); return [0, Math.hypot(m[0], m[1], m[2]), 0, m[3]] }))) } },
  }, (g, at) => {
    at.head((q, a) => headband(q, 'son', a, { h: 0.08, long: 0.22 }))
    breeches(g, at, 'toc', 'son')
    coil(g, at, 3, 'rom')
    drillKit(g, at)
    const S: V3 = [at.girth(0.95)[0] - 0.035, 0.985, 0]
    g.at(S, q => tattoo(q, plus(at.left, S, -1), 1, (x, y, z) => at.arm(x + S[0], y + S[1], z + S[2])))
    // breast and belly, two quiet lines of shade
    for (const s of [1, -1]) sheet(g, [-1, 1].map(k => [0.12, 0.35, 0.62].map((yaw, i) => round(at, s * yaw, 0.862 + [0, -0.018, 0.012][i] + k * 0.006, 0.006))), 'datSam', { line: 0.1, anim: at.top })
    tris(g, [...round(at, -0.03, 0.72, 0.006), ...round(at, 0.03, 0.72, 0.006), ...round(at, 0, 0.7, 0.006)], 'datSam', at.top)
  })
}

export const heroesB: Partial<Record<HeroId, () => HeroModel>> = { ngoQuyen, dinhBoLinh, leHoan, lyThuongKiet, tranHungDao, phamNguLao, yetKieu }
