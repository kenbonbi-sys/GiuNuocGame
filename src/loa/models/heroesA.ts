/**
 * Seven generals from the bronze age to the eighth century, each to be told from high above by one thing of his or her own:
 *   Cao Lỗ             white beard, heron feathers, a crossbow as wide as he is tall
 *   Trưng Trắc         yellow robe to the ground, red cape, the crown with two dragons
 *   Trưng Nhị          green, a red band flying from the brow, a curved blade in each hand
 *   Bà Triệu           gold from shoulder to knee, long loose hair under an ivory comb
 *   Triệu Quang Phục   the rain cape of the marsh, the dragon's claw on the helmet, bow, boat pole on the back
 *   Mai Thúc Loan      black and gold, dark of skin, the carrying pole of the salt porters
 *   Phùng Hưng         a head taller and half as broad again, bare arms, tiger skin, iron mace
 * Of the dress of those centuries little is known: what the drums, the graves and the temples show comes first, the
 * legends give the rest.
 */
import type { HeroId } from '../core/types.ts'
import {
  R, TAU, axe, ball, bead, bow, carve, clamp, crossbow, crown, disc, flutter, general, headband, held, helmet, lerp, line, lames, mace, onHead, pelt, plumes, plus, quiver, rod, scabbard,
  sheet, shell, stick, strap, strip, sword, tris, tube, tuft, turban, type At, type Geo, type HeroModel, type Hold, type PalName, type Sway, type V3,
} from './figure.ts'

const PI = Math.PI

/** The square breastplate of the Đông Sơn graves, with its ringed boss. */
function breastplate(g: Geo, at: At, y = 0.83, k = 1) {
  held(g, [0, y, at.girth(y)[1] + 0.025], [-0.06, 0, 0], at.top, (q, a) => {
    q.box(0.3 * k, 0.28 * k, 0.03, 'dong', { line, anim: a }); q.box(0.23 * k, 0.21 * k, 0.03, 'vang', { p: [0, 0, 0.012], line, anim: a })
    disc(q, [0, 0, 0.025], [0, 0, 0], 0.075 * k, 'dong', 'son', a, 9)
  })
}
/** Heavy ring round the neck. */
const torc = (g: Geo, at: At, r = 0.155, c: PalName = 'vang') => g.torus(r, 0.03, 14, 5, c, { p: [0, 1.055, 0.015], r: [PI / 2 + 0.2, 0, 0], s: [1.1, 1, 1], flat: false, line, anim: at.top })

function caoLo() {
  return general({
    size: 1.1, wide: 0.96, top: 'sonSam', trim: 'vang', collar: 'tron', hem: 0.3, flare: 0.36, slit: true, low: 'goSam', sleeve: 'tran', guard: 'dong',
    hairC: 'trang', tie: 'son', face: { beard: 'dai', stern: 0.15, brow: 1.7, blush: false }, sash: 'luaChin', belt: 'dai', buckle: 'vang', left: [0.33, 0.7, 0.24],
    hold: { swing: 'ban', weapon: crossbow({ big: 1.5, bolts: 3, prod: 'vang' }), grip: [0.32, 0.12, 0], hand: [-0.03, -0.3, 0.25], muzzle: [0, 0.12, 1.15] },
  }, (g, at) => {
    at.head((q, a) => {
      // a ring of bronze and a low fan of heron feathers behind: an elder of the drum people
      shell(q, [[0, 0.085, 0, 0.32, 0.32], [0, 0.15, -0.004, 0.317, 0.317]], 'dong', { sides: 14, anim: a })
      disc(q, [0, 0.12, 0.317], [0, 0, 0], 0.055, 'vang', 'son', a, 8)
      for (let i = 0; i < 9; i++) {
        const u = i / 4 - 1, x = Math.sin(u * 1.25), z = -Math.cos(u * 1.25), l = 0.42 - 0.12 * u * u
        strip(q, [[x * 0.31, 0.1, z * 0.31], [x * (0.31 + l * 0.42), 0.1 + l * 0.62, z * (0.31 + l * 0.36)], [x * (0.31 + l * 0.85), 0.1 + l, z * (0.31 + l * 0.85)]], [0.03, 0.078, 0.02], [-z, 0, x], 'trang', { line, fold: 0.3, paint: k => (i % 2 ? 'trang' : k ? 'caoSam' : 'trang'), anim: flutter(a, (_x, y) => [0, 0, 0.1 * Math.max(0, y - 0.1), u]) })
      }
    })
    torc(g, at)
    breastplate(g, at, 0.84, 0.86)
    // leather apron and the tools that never leave him
    const drop: Sway = (_x, y) => { const h = Math.max(0, 0.6 - y); return [0, 0, 0.14 * h, 0.5] }
    sheet(g, [[-0.14, 0], [-0.15, 0.13], [-0.13, 0.28]].map(([x, h]) => [1, 0.33, -0.33, -1].map((u): V3 => [-x * u * -1, 0.3 + h, 0.33 - 0.03 * u * u - h * 0.16])), 'dai', { line, anim: drop })
    held(g, plus(at.hip, [-0.02, -0.02, 0.03]), [0.25, 0, -0.15], at.top, (q, a) => {
      q.box(0.09, 0.15, 0.14, 'dai', { p: [0.02, -0.03, 0], line, anim: a })
      stick(q, [0.02, 0.02, 0.03], [0.02, 0.17, 0.05], 0.014, 'go', a, 4); q.box(0.05, 0.05, 0.12, 'goSam', { p: [0.02, 0.18, 0.05], line, anim: a })
      stick(q, [0.03, 0.02, -0.04], [0.03, 0.16, -0.05], 0.012, 'dong', a, 4)
    })
    quiver(g, at, 'dai', 'dong', 'trang')
  })
}

/** Gold crown of a queen: two dragons coil round it from behind and raise their heads beside the burning pearl. */
function dragonCrown(g: Geo, a: Sway) {
  crown(g, 'vang', 'son', a, { n: 11, h: 0.24, cloth: 'vang' })
  ball(g, [0, 0.36, -0.03], 0.06, 'son', a)
  for (const s of [1, -1]) {
    const at = (yaw: number, y: number, r: number): V3 => [s * Math.sin(yaw) * r, y, Math.cos(yaw) * r - 0.005]
    tube(g, [at(2.9, 0.12, 0.335), at(2.3, 0.2, 0.355), at(1.7, 0.13, 0.365), at(1.15, 0.2, 0.37), at(0.75, 0.33, 0.375), at(0.5, 0.42, 0.37)], [0.012, 0.03, 0.04, 0.044, 0.042, 0.034], 'vang', { sides: 6, anim: a, cap: [0.01, undefined], paint: (_i, j) => (j === 3 ? 'son' : 'vang') })
    // skull and snout, horns swept back, a comb of flame down the neck
    carve(g, [at(0.56, 0.4, 0.37), at(0.42, 0.455, 0.4), at(0.26, 0.44, 0.43)], t => 0.056 * (1 - t * 0.6), t => 0.042 * (1 - t * 0.55), [0, 1, 0], 'vang', { seg: 3, line, anim: a })
    carve(g, [at(0.5, 0.46, 0.39), at(0.68, 0.55, 0.39), at(0.9, 0.58, 0.4)], t => 0.022 * (1 - t) + 0.002, t => 0.018 * (1 - t) + 0.002, [0, 1, 0], 'vang', { seg: 2, line, anim: a })
    for (const [q, y] of [[0.8, 0.36], [1.05, 0.26], [1.7, 0.18]]) carve(g, [at(q, y, 0.38), at(q + 0.16, y + 0.075, 0.41)], t => 0.036 * (1 - t), 0.008, [Math.cos(q) * s, 0, -Math.sin(q)], 'son', { seg: 1, line, anim: a })
  }
  ball(g, [0, 0.47, 0.35], 0.045, 'den', a)
  // strings of gold beside the cheeks
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) bead(g, [s * 0.325, 0.03 - i * 0.062, 0.1], i === 3 ? 0.03 : 0.019, i === 3 ? 'son' : 'vang', flutter(a, (_x, y) => [0.05 * (0.08 - y), 0, 0.06 * (0.08 - y), i]))
}

function trungTrac() {
  return general({
    size: 1.12, lady: true, top: 'luaChin', trim: 'son', collar: 'cheo', hem: 0.05, flare: 0.44, legs: 'vay', low: 'luaChin', boot: 'son', sleeve: 'rong',
    hair: 'xoa', tie: 'vang', face: { stern: 0.35 }, belt: 'son', buckle: 'vang', left: [0.33, 0.68, 0.2], walk: 0.18,
    cape: { c: 'son', trim: 'vang', low: 0.09, wide: 0.54, clasp: null }, shoulder: { c: 'vang', c2: 'son', rows: 2 },
    hold: { swing: 'chem', weapon: sword({ len: 0.82, w: 0.06, hilt: 'son', tassel: 'son' }) },
  }, (g, at) => {
    at.head(dragonCrown)
    torc(g, at, 0.13)
    disc(g, [0, 0.86, at.girth(0.86)[1] + 0.02], [-0.05, 0, 0], 0.095, 'vang', 'son', at.top, 12)
    // a second border of gold above the hem, and the panel of a queen down the front
    shell(g, [[0, 0.135, 0, 0.418, 0.398], [0, 0.175, 0, 0.405, 0.386]], 'vang', { sides: 14, anim: at.coat })
    const front = (u: number, y: number): V3 => { const t = clamp((0.58 - y) / 0.53) ** 0.8; return [u, y, lerp(0.2, 0.418, t) + 0.022 - u * u * 0.9] }
    sheet(g, [0.07, 0.2, 0.38, 0.56].map(y => [-0.1, -0.075, 0.075, 0.1].map(x => front(x * (1.3 - y * 0.6), y))), 'son', { line, anim: at.coat, paint: (_i, j) => (j === 1 ? 'son' : 'vang') })
    scabbard(g, at, 'sonSam', 'vang', 0.55)
  })
}

/** Short broad blade, bent like a leaf in the wind. */
const twin = sword({ len: 0.78, w: 0.062, curve: 0.13, hilt: 'goSam', guard: 'vang', tassel: 'son' })

function trungNhi() {
  const left: V3 = [0.46, 0.66, 0.2]
  return general({
    size: 1.09, lady: true, top: 'xanhLa', trim: 'vang', collar: 'cheo', hem: 0.27, flare: 0.4, slit: true, low: 'vai', boot: 'dai', sleeve: 'hep', guard: 'dong',
    hair: 'duoi', tie: 'son', face: { stern: 0.6 }, sash: 'son', belt: 'dai', buckle: 'vang', left, walk: 0.27, pace: 11,
    armour: { kind: 'vay', c: 'xanhLa', c2: 'vang' }, shoulder: { c: 'xanhLa', c2: 'vang', rows: 2 },
    hold: { swing: 'vung', weapon: twin, grip: [0.75, 0, 0.55], hand: [-0.17, -0.34, 0.2] },
  }, (g, at) => {
    at.head((q, a) => {
      headband(q, 'son', a, { gem: 'son', long: 0.5, h: 0.08 })
      // a diadem of gold leaves from temple to temple, and a gold cuff where the hair is gathered: that is what shows from above
      shell(q, [[0, 0.145, -0.006, 0.324, 0.324], [0, 0.185, -0.01, 0.318, 0.318]], 'vang', { sides: 14, anim: a })
      for (let i = 0; i < 7; i++) { const u = (i - 3) / 3, y = u * 1.3, l = 0.23 - 0.1 * Math.abs(u), x = Math.sin(y), z = Math.cos(y); strip(q, [[x * 0.315, 0.16, z * 0.315], [x * 0.345, 0.16 + l * 0.55, z * 0.345], [x * 0.35, 0.16 + l, z * 0.35]], [0.05, 0.066, 0.004], [z, 0, -x], 'vang', { line, fold: 0.25, anim: a }) }
      tube(q, [[0, 0.17, -0.24], [0, 0.2, -0.33], [0, 0.16, -0.41]], [0.12, 0.1, 0.115], 'vang', { sides: 9, anim: a }); tube(q, [[0, 0.17, -0.38], [0, 0.06, -0.47], [0, -0.16, -0.46]], [0.1, 0.115, 0.08], 'toc', { sides: 7, anim: a, cap: [0.02, 0.02] })
      ball(q, [0, 0.31, -0.33], 0.045, 'son', a)
    })
    torc(g, at, 0.13)
    // the second blade
    held(g, left, [0.75, 0, -0.55], at.top, twin)
    for (const s of [1, -1] as const) held(g, plus(at.back, [0, -0.02, -0.02]), [0.1, 0, s * 0.72], at.top, (q, a) => { q.box(0.09, 0.56, 0.03, 'lim', { p: [0, -0.05, s * 0.012], line, anim: a }); q.box(0.1, 0.05, 0.042, 'vang', { p: [0, 0.21, s * 0.012], line, anim: a }); q.box(0.1, 0.05, 0.042, 'vang', { p: [0, -0.32, s * 0.012], line, anim: a }) })
  })
}

function baTrieu() {
  return general({
    size: 1.14, lady: true, wide: 1.05, top: 'luaChin', trim: 'son', collar: 'tron', hem: 0.34, flare: 0.38, slit: true, low: 'sonSam', shoe: 'bot', sleeve: 'hep', guard: 'vang',
    hair: 'xoa', tie: 'son', face: { stern: 0.85, brow: 1.25 }, belt: 'son', buckle: 'vang', walk: 0.26, pace: 10.5,
    armour: { kind: 'phien', c: 'vang', c2: 'dong', mirror: 'vang', skirt: 3 }, shoulder: { c: 'vang', c2: 'son', rows: 3 },
    hold: { swing: 'chem', weapon: sword({ len: 1.12, w: 0.06, hilt: 'bot', tassel: 'luaChin' }), grip: [0.85, 0, 0.3] },
  }, (g, at) => {
    at.head((q, a) => {
      headband(q, 'luaChin', a, { gem: 'son', h: 0.075, long: 0.3 })
      // ivory comb standing in the knot on the crown
      ball(q, [0, 0.3, -0.1], 0.13, 'toc', a, [1.25, 0.8, 1])
      const n = 7, fan = (r: number) => Array.from({ length: n + 1 }, (_, i): V3 => { const t = (i / n * 2 - 1) * 1.15; return [Math.sin(t) * r * 1.15, 0.3 + Math.cos(t) * r, -0.12 - r * 0.3] })
      for (const z of [0, -0.035]) sheet(q, [fan(0.1), fan(0.24), fan(0.3)].map(r => r.map(p => plus(p, [0, 0, z]))), 'bot', { line, anim: a, paint: i => (i ? 'bot' : 'trang') })
      sheet(q, [fan(0.3), fan(0.3).map(p => plus(p, [0, 0, -0.035]))], 'bot', { line, anim: a })
      for (let i = 0; i < 5; i++) { const t = (i / 4 - 0.5) * 1.9; bead(q, [Math.sin(t) * 0.345, 0.3 + Math.cos(t) * 0.31, -0.22], 0.026, 'vang', a) }
    })
    // a long yellow scarf that rides the wind
    shell(g, [[0, 1.03, 0, 0.185, 0.17], [0, 1.08, -0.005, 0.18, 0.17], [0, 1.12, -0.01, 0.13, 0.13]], 'son', { sides: 10, anim: at.top })
    for (const s of [1, -1]) strip(g, [[s * 0.07, 1.07, -0.17], [s * 0.2, 0.98, -0.42], [s * 0.3, 0.82, -0.66], [s * 0.36, 0.72, -0.92]], [0.035, 0.08, 0.1, 0.11], [0.75, s * 0.5, 0.2], 'son', { line, anim: flutter(at.top, (_x, _y, z) => { const k = Math.max(0, -0.17 - z); return [0.12 * k, 0.24 * k, 0.05 * k, -k * 4 + s] }) })
    scabbard(g, at, 'sonSam', 'vang', 0.7)
  })
}

/** Áo tơi, the rain cape of palm leaf: four skirts of straw from the neck to the knee, open in front. */
function rainCape(g: Geo, at: At) {
  const tiers: [number, number, number, number][] = [[1.09, 0.86, 0.15, 0.37], [0.93, 0.68, 0.29, 0.43], [0.76, 0.48, 0.33, 0.475], [0.57, 0.26, 0.37, 0.52]], n = 15
  for (const [k, [y1, y0, r1, r0]] of tiers.entries()) {
    const sway = flutter(at.top, (x, y) => { const h = Math.max(0, 1.05 - y); return [0.02 * h, 0, 0.1 * h, 0.9 * h + x] }), gap = 1.45 + k * 0.16
    // `cut` lifts every other point: the leaves end in teeth
    const ring = (y: number, r: number, cut = 0) => Array.from({ length: n * 2 + 1 }, (_, i): V3 => { const q = gap / 2 + (i / (n * 2)) * (TAU - gap), up = i % 2 ? 0 : cut; return [Math.sin(q) * r * 1.06, y + up, Math.cos(q) * r - 0.02] })
    sheet(g, [ring(y0, r0, 0.085), ring(y1, r1)], 'rom', { line, anim: sway, paint: (_i, j) => ((j >> 1) % 4 === k % 3 ? 'romSam' : 'rom') })
    // the dark of the leaves beneath shows between the teeth
    if (k < 3) sheet(g, [ring(y0 - 0.02, r0 - 0.045).filter((_, i) => i % 2 === 0), ring(y0 + 0.09, r0 - 0.075).filter((_, i) => i % 2 === 0)], 'romSam', { line, anim: sway })
  }
}

function trieuQuangPhuc() {
  return general({
    size: 1.12, top: 'datDam', trim: 'dai', collar: 'cheo', hem: 0.36, flare: 0.35, slit: true, low: 'goSam', sleeve: 'hep', guard: 'dai',
    hair: 'duoi', tie: 'dai', face: { beard: 'chom', stern: 0.65, blush: false }, sash: 'son', belt: 'dai', buckle: 'dong',
    hold: { swing: 'ban', weapon: bow({ h: 0.8, c: 'lim', tip: 'vang' }), grip: [0.35, 0, 0.22], hand: [-0.16, -0.27, 0.27], muzzle: [0, 0, 0.62] },
  }, (g, at) => {
    rainCape(g, at)
    at.head((q, a) => {
      helmet(q, 'dong', 'vang', a, { tall: 0.26, nape: 'dai' })
      // the claw a dragon left him: as long as a hand, bent forward, light sleeps in it
      shell(q, [[0, 0.3, -0.015, 0.125, 0.125], [0, 0.37, -0.03, 0.085, 0.085]], 'vang', { sides: 8, anim: a })
      carve(q, [[0, 0.32, -0.04], [0, 0.5, -0.1], [0, 0.68, -0.05], [0, 0.78, 0.09], [0, 0.78, 0.2]], t => 0.085 * (1 - t) ** 0.75 + 0.002, t => 0.07 * (1 - t) ** 0.75 + 0.002, [0, 0, 1], t => (t > 0.7 ? 'den' : 'bot'), { seg: 7, line, anim: a })
      for (const s of [1, -1]) carve(q, [[s * 0.09, 0.27, 0.02], [s * 0.17, 0.4, 0.0], [s * 0.16, 0.5, 0.09]], t => 0.035 * (1 - t) + 0.002, t => 0.028 * (1 - t) + 0.002, [0, 0, 1], 'vang', { seg: 3, line, anim: a })
    })
    // the pole that took the dugout through the reeds at night, across the back with its iron fork
    held(g, plus(at.back, [0, 0.02, -0.14]), [0.12, 0, -0.62], at.top, (q, a) => {
      rod(q, [0, -0.95, 0], [0, 1.12, 0], 0.034, 0.028, 6, 'tre', { line, anim: a })
      for (const y of [-0.6, -0.1, 0.4, 0.85]) shell(q, [[0, y - 0.018, 0, 0.042, 0.042], [0, y + 0.018, 0, 0.042, 0.042]], 'treNon', { sides: 6, anim: a })
      for (const s of [1, -1]) carve(q, [[0, 1.08, 0], [s * 0.07, 1.18, 0], [s * 0.05, 1.36, 0]], t => 0.03 * (1 - t) + 0.004, 0.014, [1, 0, 0], 'sat', { seg: 3, line, anim: a })
      shell(q, [[0, 1.02, 0, 0.044, 0.044], [0, 1.1, 0, 0.044, 0.044]], 'sat', { sides: 6, anim: a })
    })
  })
}

/** Đòn gánh: the flat springy pole that carried the salt, polished by shoulders, shod in iron and bound in red since it goes to war. */
const carryPole: Hold['weapon'] = (g, a) => {
  const n = 10, L = 1.2, at = (t: number): V3 => { const u = t * 2 - 1; return [0, u * L + 0.12, 0.13 * u * u] }
  sheet(g, [[-1, 1], [1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, z]) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = 0.072 - 0.028 * Math.abs(t * 2 - 1) ** 2; return plus(at(t), [x * w, 0, z * 0.022]) })), 'go', { line, anim: a, paint: (_i, j) => (j === 0 || j === n - 1 ? 'thep' : j === 1 || j === n - 2 ? 'vang' : j === 4 || j === 5 ? 'son' : 'go') })
  // the notches that held the slings are blades now
  for (const t of [0, 1]) { const p = at(t), s = t ? 1 : -1; carve(g, [p, plus(p, [0, s * 0.13, 0.03]), plus(p, [0, s * 0.27, 0])], u => (u > 0.98 ? 0 : 0.05 + 0.03 * Math.sin(PI * u) - 0.05 * u), 0.02, [1, 0, 0], 'thep', { seg: 3, line, anim: a }) }
  for (const s of [1, -1]) tuft(g, at(0.5 + s * 0.4), 0.17, 'son', a, 5)
}

function maiThucLoan() {
  return general({
    size: 1.15, wide: 1.14, skin: 'dai', top: 'muc', trim: 'vang', collar: 'cheo', hem: 0.24, flare: 0.42, slit: true, low: 'datDam', boot: 'muc', sleeve: 'tran', guard: 'vang',
    hair: null, face: { beard: 'chom', stern: 0.55, brow: 1.2, blush: false }, sash: 'son', belt: 'vang', buckle: 'vang',
    cape: { c: 'muc', trim: 'vang', low: 0.12, wide: 0.5 }, shoulder: { c: 'muc', c2: 'vang', rows: 2 },
    hold: { swing: 'vung', weapon: carryPole, grip: [1.12, 0, 0.75], hand: [-0.1, -0.33, 0.24] },
  }, (g, at) => {
    at.head((q, a) => {
      turban(q, 'muc', 'vang', a, { rolls: 3, knot: true })
      // the mark of an emperor on a porter's turban
      disc(q, [0, 0.2, 0.31], [-0.25, 0, 0], 0.085, 'vang', 'son', a, 10)
      for (const s of [1, -1]) carve(q, [[s * 0.06, 0.24, 0.3], [s * 0.15, 0.32, 0.25], [s * 0.18, 0.43, 0.19]], t => 0.035 * (1 - t) + 0.002, 0.01, [0, 0.4, 1], 'vang', { seg: 3, line, anim: a })
      carve(q, [[0, 0.26, 0.31], [0, 0.38, 0.27], [0, 0.5, 0.23]], t => 0.05 * (1 - t) + 0.002, 0.012, [1, 0, 0], 'vang', { seg: 2, line, anim: a })
    })
    torc(g, at, 0.165)
    // the pad of cloth on the shoulder that bore the loads
    held(g, [at.girth(1)[0] * 0.62, 1.045, 0], [0, 0, -0.32], at.top, (q, a) => { for (const z of [-0.05, 0.05]) tube(q, [[-0.1, 0, z], [0, 0.03, z * 1.2], [0.1, 0, z]], [0.045, 0.055, 0.045], 'son', { sides: 6, anim: a, cap: [0.02, 0.02] }) })
  })
}

const PELT: PalName = 'caoSam'
/** Head of the tiger, its lower jaw gone, asleep on his shoulder. */
function tigerHead(g: Geo, a: Sway | undefined) {
  const c = PELT
  shell(g, [[0, 0, -0.13, 0.1, 0.09], [0, 0.02, -0.04, 0.14, 0.12], [0, 0.0, 0.07, 0.125, 0.1], [0, -0.03, 0.15, 0.075, 0.06], [0, -0.04, 0.2, 0.05, 0.035]], c, { sides: 9, anim: a, cap: [0.03, 0.02], paint: (i, j) => (i === 3 || (i === 2 && j > 5 && j < 9 ? false : i > 2) ? 'caoLong' : (i + j) % 3 === 0 ? 'muc' : c) })
  for (const s of [1, -1]) {
    ball(g, [s * 0.1, 0.12, -0.05], 0.05, c, a, [1, 1, 0.6]); bead(g, [s * 0.1, 0.12, -0.02], 0.026, 'muc', a, [1, 1, 0.5])
    strip(g, [[s * 0.035, 0.09, 0.07], [s * 0.075, 0.085, 0.075], [s * 0.11, 0.05, 0.05]], [0.012, 0.018, 0.004], [0, 0.3, 1], 'muc', { line, anim: a })
    carve(g, [[s * 0.05, -0.06, 0.16], [s * 0.05, -0.13, 0.175]], t => 0.018 * (1 - t), t => 0.018 * (1 - t), [1, 0, 0], 'bot', { seg: 1, line, anim: a })
  }
  bead(g, [0, -0.015, 0.215], 0.03, 'muc', a, [1.2, 0.8, 0.7])
}

function phungHung() {
  return general({
    size: 1.3, wide: 1.3, top: 'datSam', trim: 'dai', collar: 'tran', hem: 0.36, flare: 0.4, slit: true, low: 'goSam', boot: 'dai', sleeve: 'tran', guard: 'dai',
    hair: 'bui', tie: 'son', face: { beard: 'quai', stern: 0.7, brow: 1.7, blush: false }, sash: 'son', belt: 'dai', buckle: 'vang', walk: 0.22, pace: 8.6,
    hold: { swing: 'chem', weapon: mace({ len: 0.74, r: 0.19 }), grip: [0.55, 0, 0.35], hand: [-0.17, -0.36, 0.17] },
  }, (g, at) => {
    at.head((q, a) => headband(q, 'son', a, { long: 0.36, h: 0.075 }))
    pelt(g, at, PELT, 'muc', 0.36, 'caoLong')
    held(g, [at.girth(1)[0] * 0.95, 1.09, 0.04], [0.3, 0.45, -0.22], at.top, (q, a) => q.at([0, 0, 0], r => tigerHead(r, a), [0, 0, 0], 1.35))
    // two paws knotted on the breast, the tail behind
    for (const s of [1, -1]) tube(g, [[0.16 - s * 0.02, 1.02 - (s > 0 ? 0 : 0.05), 0.22], [0.0, 0.93 - (s > 0 ? 0 : 0.05), at.girth(0.93)[1] + 0.05], [-0.14 * (s > 0 ? 1 : 0.3), 0.84 - (s > 0 ? 0 : 0.06), at.girth(0.84)[1] + 0.05]], [0.05, 0.045, 0.055], PELT, { sides: 6, anim: at.top, cap: [undefined, 0.03], paint: (i, j) => (i === 1 && j % 2 ? 'muc' : PELT) })
    tube(g, [[0.16, 0.5, -0.36], [0.2, 0.36, -0.46], [0.14, 0.24, -0.5], [0.18, 0.12, -0.56]], [0.035, 0.035, 0.032, 0.03], PELT, { sides: 5, cap: [undefined, 0.04], anim: flutter(at.top, (_x, y) => { const h = Math.max(0, 0.5 - y); return [0.3 * h, 0, 0.08 * h, 1] }), paint: i => (i % 2 ? 'muc' : PELT) })
  })
}

export const heroesA: Partial<Record<HeroId, () => HeroModel>> = { caoLo, trungTrac, trungNhi, baTrieu, trieuQuangPhuc, maiThucLoan, phungHung }
