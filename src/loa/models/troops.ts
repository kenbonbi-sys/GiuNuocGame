/**
 * Our own soldiers, cut by the same knife as the army of the Nguyên (foes.ts) but warm where those are cold: undyed cloth,
 * red, gold, green, the leaf hat and the turban. Each kind wears the colours of his general and carries what makes him
 * what he is, so that from high above one knows at once whose men they are:
 *   chieftain  red coat, feathers, crossbow       Cao Lỗ  apron and leaf hat, a great crossbow
 *   Cờ Lau     bare arms, a reed behind him       Mê Linh yellow, a drum on the back     Hát Môn  green, two blades
 *   Phù Ủng    long spear                         Hoan Châu black, the carrying pole     Đường Lâm bare to the waist
 *   Thập đạo   the big round shield               Hạ Bì   loincloth, a short trident     Hỏa hổ   the tube that spits fire
 */
import type { Geo } from '../../render/geo.ts'
import type { PalName } from '../../render/palette.ts'
import { blade, type Anim, type Ring } from '../../models/swarm/shape.ts'
import { TROOP, type TroopId } from '../core/troops.ts'
import { elephant } from '../fx/props.ts'
import type { FoeModel, V3 } from './types.ts'
import { arm, asleep, bead, bow, cutOut, disc, held, man, march, none, point, quiver, shell, shoulderOf, skinned, speck, spear, stick, tris, type Dress, type Pose, type Shapes, type Walk } from './foes.ts'

const line = 0.3, PI = Math.PI
type Arms = (g: Geo, w: Walk, far: boolean) => void

// ------------------------------------------------------------------ how they stand

const P = {
  spear: { right: [[-0.45, 0.74, -0.02], [-0.42, 0.86, 0.24]], left: [[0.46, 0.76, 0.06], [0.4, 0.84, 0.3]], lean: 0.05 },
  sword: { right: [[-0.52, 0.74, -0.02], [-0.55, 0.82, 0.26]], left: [[0.46, 0.76, 0.06], [0.4, 0.84, 0.3]], lean: 0.05 },
  bow: { right: [[-0.5, 0.94, 0.04], [-0.12, 1.0, 0.24]], left: [[0.42, 0.9, 0.24], [0.3, 0.94, 0.5]], lean: 0.03 },
  // both hands on what he holds before him
  both: { right: [[-0.48, 0.76, 0.06], [-0.2, 0.86, 0.34]], left: [[0.46, 0.78, 0.2], [0.06, 0.92, 0.62]], lean: 0.06 },
  pole: { right: [[-0.5, 0.86, 0.02], [-0.5, 1.02, 0.3]], left: [[0.5, 0.86, 0.02], [0.5, 1.02, 0.3]], lean: 0.08, wide: 1.08 },
  fists: { right: [[-0.54, 0.78, 0.1], [-0.32, 0.92, 0.44]], left: [[0.54, 0.78, 0.1], [0.34, 0.96, 0.46]], lean: 0.12, wide: 1.32 },
} satisfies Record<string, Pose>

// ------------------------------------------------------------------ what they carry; the right hand's things strike with the arm

const SPEAR: [V3, V3] = [[-0.5, 0.16, -0.42], [-0.36, 1.86, 0.98]]
const pike = (o: { l?: number; shaft?: PalName; tip?: PalName; tuft?: PalName } = {}): Arms => (g, w, far) => {
  const k = o.l ?? 1, [a, b] = SPEAR, m = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  spear(g, m(-0.12 * (k - 1) * 3), m(k), w.arm, { far, shaft: o.shaft ?? 'go', tip: o.tip ?? 'thep', tuft: far ? undefined : o.tuft })
}
/** a blade in the right fist, or with `s` 1 in the left */
const steel = (o: { l?: number; c?: PalName; hilt?: PalName; w?: number; curve?: number } = {}, s = -1): Arms => (g, w, far) => {
  const l = o.l ?? 1, x = s * 0.55, anim = w.arm, c = o.c ?? 'thep', q = o.curve ?? 0.08
  if (far) { tris(g, [x, 0.86, 0.24, x, 0.9, 0.38, x + s * 0.03, 0.86 + 0.92 * l, 0.42], c, anim); return }
  stick(g, [x, 0.7, 0.2], [x, 0.88, 0.3], 0.035, o.hilt ?? 'son', anim); disc(g, [x, 0.9, 0.31], [-1.1, 0, 0], 0.08, 6, 'dong', anim)
  blade(g, [[x, 0.9, 0.31], [x, 0.9 + 0.42 * l, 0.5], [x + s * 0.01, 0.9 + 0.78 * l, 0.54 - q * 0.4], [x + s * 0.03, 0.9 + 0.98 * l, 0.5 - q]], [0.05, 0.055 * (o.w ?? 1), 0.06 * (o.w ?? 1), 0.004], [0, -0.4, 1], c, { line, anim })
}
/** round shield of cane, lacquered */
const round = (c: PalName, boss: PalName = 'dong', k = 1): Arms => (g, w, far) => {
  if (far) { held(g, [0.47, 0.84, 0.36], [-0.42, 0.38, 0], w.arm, (q, a) => { disc(q, [0, 0, 0], [0, 0, 0], 0.4 * k, 7, c, a); disc(q, [0, 0, 0.06], [0, 0, 0], 0.15 * k, 4, boss, a) }); return }
  held(g, [0.47, 0.84, 0.36], [-0.42, 0.38, 0], w.arm, (q, a) => {
    skinned(q, [[0, 0, -0.03, 0.38 * k, 0.38 * k], [0, 0, 0.02, 0.355 * k, 0.355 * k], [0, 0, 0.07, 0.24 * k, 0.24 * k], [0, 0, 0.1, 0.1 * k, 0.1 * k]] as Ring[], c, a, i => (i === 0 ? boss : i === 1 ? c : 'sonSam'))
    bead(q, [0, 0, 0.12], 0.09 * k, boss, a)
  })
}
/** Crossbow held level before him. `k`: how big. */
const cross = (k: number, stock: PalName = 'go', prod: PalName = 'tre'): Arms => (g, w, far) => {
  const a = w.arm, z0 = 0.18, z1 = 0.18 + 0.86 * k, y = 0.96
  if (far) { stick(g, [-0.08, y - 0.04, z0], [-0.02, y, z1], 0.05, stock, a, 3); tris(g, [-0.02, y, z1 - 0.06, -0.62 * k, y, z1 - 0.34, -0.02, y + 0.05, z1 + 0.04, -0.02, y, z1 - 0.06, 0.58 * k, y, z1 - 0.34, -0.02, y + 0.05, z1 + 0.04], prod, a); return }
  stick(g, [-0.1, y - 0.06, z0 - 0.12], [-0.02, y, z1], 0.052, stock, a, 5)
  arm(g, [[-0.62 * k, y, z1 - 0.36], [-0.36 * k, y + 0.01, z1 - 0.14], [-0.02, y + 0.02, z1 - 0.04], [0.32 * k, y + 0.01, z1 - 0.14], [0.58 * k, y, z1 - 0.36]], [0.018, 0.036, 0.05, 0.036, 0.018], prod, 5, a)
  tris(g, [-0.62 * k, y, z1 - 0.36, 0.58 * k, y, z1 - 0.36, -0.06, y + 0.03, z1 - 0.46], 'trang', a)
  stick(g, [-0.07, y + 0.07, z1 - 0.44], [-0.01, y + 0.06, z1 + 0.06], 0.016, 'rom', a, 3); point(g, [-0.01, y + 0.06, z1], [0, y + 0.06, z1 + 0.16], 0.035, 'dong', a)
}
const shafts: Arms = (g, w, far) => quiver(g, w.top, far)
const longbow: Arms = (g, w, far) => { bow(g, w.arm, far); quiver(g, w.top, far); if (!far) { stick(g, [-0.12, 1.0, 0.18], [0.37, 0.97, 0.92], 0.016, 'rom', w.arm, 3); point(g, [0.36, 0.97, 0.9], [0.44, 0.965, 1.02], 0.04, 'thep', w.arm) } }
/** the carrying pole of the salt porters, held across */
const yoke: Arms = (g, w, far) => { stick(g, [-1.15, 1.0, 0.36], [1.15, 1.04, 0.36], far ? 0.075 : 0.06, 'tre', w.arm, far ? 3 : 6); if (!far) for (const s of [1, -1]) for (const x of [0.62, 0.86, 1.08]) stick(g, [s * x, 1.02, 0.36], [s * (x + 0.03), 1.02, 0.36], 0.078, 'romSam', w.arm, 6) }
/** a tube of bamboo bound with bronze, and what is left of the last breath of fire in its mouth */
const firelance: Arms = (g, w, far) => {
  const a: V3 = [-0.24, 0.78, 0.1], b: V3 = [0.12, 1.02, 1.2]
  stick(g, a, b, far ? 0.1 : 0.085, 'tre', w.arm, far ? 3 : 7); bead(g, b, 0.12, 'lua', w.arm)
  if (!far) for (const t of [0.25, 0.6, 0.94]) stick(g, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], [a[0] + (b[0] - a[0]) * (t + 0.05), a[1] + (b[1] - a[1]) * (t + 0.05), a[2] + (b[2] - a[2]) * (t + 0.05)], 0.11, 'dong', w.arm, 7)
}
/** a stake shod with iron: short, thick */
const stake: Arms = (g, w, far) => { const a: V3 = [-0.5, 0.3, -0.2], b: V3 = [-0.4, 1.35, 0.72]; stick(g, a, b, far ? 0.11 : 0.09, 'goSam', w.arm, far ? 3 : 6); point(g, b, [-0.36, 1.78, 1.1], 0.11, 'sat', w.arm, 1, far ? 3 : 5) }
/** the fisherman's trident */
const trident: Arms = (g, w, far) => {
  const [a, b] = SPEAR
  stick(g, a, b, far ? 0.045 : 0.034, 'tre', w.arm, far ? 3 : 5)
  for (const x of [-0.13, 0, 0.13]) point(g, [b[0] + x * 0.6, b[1], b[2]], [b[0] + x, b[1] + 0.24, b[2] + 0.22], 0.045, 'thep', w.arm, 1, 3)
}
/** on the back */
const reed: Arms = (g, w, far) => { stick(g, [0.12, 0.7, -0.3], [0.3, 1.95, -0.42], 0.022, 'rom', w.top, 3); for (let i = 0; i < (far ? 2 : 5); i++) bead(g, [0.3 + i * 0.045, 2.0 + (i % 3) * 0.09, -0.44 - i * 0.05], 0.1, i % 2 ? 'trang' : 'giay', w.top, [0.8, 1.7, 0.8]) }
const drum: Arms = (g, w, far) => held(g, [0, 0.86, -0.36], [0.1, 0, 0], w.top, (q, a) => { shell(q, [[0, -0.24, 0, 0.2, 0.2], [0, 0, 0, 0.25, 0.25], [0, 0.24, 0, 0.2, 0.2]], 'dong', { sides: far ? 5 : 9, anim: a, cap: [0.01, 0.01], paint: i => (i ? 'dong' : 'son') }) })
const flag = (c: PalName, c2: PalName): Arms => (g, w, far) => {
  stick(g, [-0.16, 0.6, -0.28], [-0.2, 2.15, -0.42], 0.025, 'goSam', w.top, 3)
  const fly: Anim = (x, y, z) => { const m = w.top(x, y, z), k = Math.max(0, -z - 0.42); return [0.2 * k, m[1] + 0.06 * k, m[2], m[3] - k * 3] }
  tris(g, [-0.2, 2.12, -0.42, -0.2, 1.72, -0.4, -0.2, 1.92, -1.02], c, fly); if (!far) tris(g, [-0.19, 2.04, -0.44, -0.19, 1.8, -0.42, -0.19, 1.92, -0.74], c2, fly)
}
const chest_: Arms = (g, w, far) => { if (!far) held(g, [0, 0.72, -0.34], [0, 0, 0], w.top, (q, a) => { q.box(0.4, 0.36, 0.2, 'goSam', { line, anim: a }); q.box(0.44, 0.07, 0.24, 'dong', { p: [0, 0.12, 0], line, anim: a }) }) }
const plates = (a: PalName, b: PalName) => (i: number) => (i % 2 ? a : b)

// ------------------------------------------------------------------ the kinds

interface Look { d: Dress; p: Pose; /** in the right hand, swung by itself; none: he strikes with both */ arm?: Arms; more: Arms[]; step?: number; pace?: number; size?: number }
const dress = (coat: PalName, trim: PalName, hat: Dress['hat'], hatC: PalName, bandC: PalName, o: Partial<Dress> = {}): Dress => ({ coat, trim, belt: 'dai', low: 'goSam', boot: 'dai', skin: 'daNguoi', plain: true, hat, hatC, bandC, ...o })

const LOOK: Record<Exclude<TroopId, 'buiThiXuan'>, Look> = {
  vua: { d: dress('son', 'vang', 'chim', 'vang', 'son', { bare: true, low: 'sonSam', boot: 'daNguoi' }), p: P.both, more: [cross(1, 'lim', 'vang'), shafts] },
  caoLo: { d: dress('sonSam', 'luaChin', 'non', 'rom', 'rom', { skirt: 'dai', boot: 'daNguoi' }), p: P.both, more: [cross(1.4, 'go', 'dong'), shafts] },
  dinhBoLinh: { d: dress('datSam', 'romSam', 'khan', 'luaChin', 'rom', { bare: true, low: 'datDam', boot: 'daNguoi' }), p: P.spear, arm: pike({ shaft: 'tre', tip: 'tre' }), more: [reed], step: 0.34, size: 0.94 },
  tranQuocToan: { d: dress('trang', 'son', 'khan', 'son', 'vang', { low: 'son', boot: 'toc' }), p: P.sword, arm: steel({ l: 1.02 }), more: [flag('son', 'vang')], step: 0.36, size: 0.92 },
  trungTrac: { d: dress('luaChin', 'son', 'bui', 'son', 'vang', { low: 'sonSam', boot: 'toc' }), p: P.sword, arm: steel({ l: 0.86, c: 'dong', w: 1.3 }), more: [drum] },
  trungNhi: { d: dress('xanhLa', 'luaChin', 'bui', 'vang', 'son', { low: 'laSam', boot: 'toc' }), p: P.sword, arm: steel({ l: 0.84, curve: 0.2 }), more: [steel({ l: 0.84, curve: 0.2 }, 1)], step: 0.35 },
  phamNguLao: { d: dress('cham', 'giay', 'khan', 'giay', 'cham', { low: 'cham', boot: 'dai' }), p: P.spear, arm: pike({ l: 1.32, tuft: 'son', shaft: 'goSam' }), more: [] },
  maiThucLoan: { d: dress('toc', 'luaChin', 'khan', 'luaChin', 'toc', { bare: true, low: 'toc', boot: 'daNguoi' }), p: P.pole, more: [yoke] },
  baTrieu: { d: dress('luaChin', 'vang', 'bui', 'trang', 'vang', { low: 'romSam', boot: 'toc', skirt: 'son' }), p: P.sword, arm: steel({ l: 1.02, w: 1.2 }), more: [round('luaChin', 'vang')] },
  trieuQuangPhuc: { d: dress('laSam', 'rom', 'non', 'rom', 'rom', { skirt: 'romSam', low: 'moc', boot: 'daNguoi' }), p: P.bow, more: [longbow] },
  phungHung: { d: dress('daNguoi', 'daNguoi', 'khan', 'son', 'sonSam', { bare: true, skirt: 'son', low: 'daNguoi', boot: 'daNguoi', belt: 'son' }), p: P.fists, more: [], arm: () => {}, step: 0.26, pace: 10.5, size: 1.1 },
  ngoQuyen: { d: dress('chamNhat', 'cham', 'dau', 'dai', 'son', { low: 'cham', boot: 'dai' }), p: P.spear, arm: stake, more: [] },
  leHoan: { d: dress('sat', 'son', 'mu', 'dong', 'son', { plate: plates('dong', 'sonSam'), sleeve: 'son', low: 'sonSam', boot: 'toc' }), p: { ...P.sword, wide: 1.14 }, arm: steel({ l: 0.88, w: 1.5 }), more: [round('son', 'vang', 1.35)], step: 0.27, pace: 11 },
  yetKieu: { d: dress('daNguoi', 'chamNhat', 'khan', 'nuoc', 'chamNhat', { bare: true, skirt: 'nuoc', low: 'daNguoi', boot: 'daNguoi', belt: 'nuoc' }), p: P.spear, arm: trident, more: [], step: 0.36 },
  tranBinhTrong: { d: dress('sat', 'trang', 'mu', 'thep', 'trang', { plate: plates('sat', 'thep'), sleeve: 'giay', low: 'lim', boot: 'toc' }), p: { ...P.spear, wide: 1.14 }, arm: pike({ tuft: 'trang' }), more: [round('lim', 'thep', 1.15)], step: 0.27, pace: 11 },
  lyThuongKiet: { d: dress('tham', 'vang', 'mu', 'vang', 'son', { plate: plates('dong', 'tham'), sleeve: 'tham', low: 'toc', boot: 'toc' }), p: P.sword, arm: steel({ l: 1.12 }), more: [round('tham', 'vang')] },
  tranHungDao: { d: dress('sat', 'son', 'dau', 'son', 'vang', { plate: plates('thep', 'sonSam'), sleeve: 'son', low: 'sonSam', boot: 'toc' }), p: P.spear, arm: pike({ l: 1.12, tuft: 'son' }), more: [flag('vang', 'son')] },
  leLoi: { d: dress('go', 'luaChin', 'dau', 'romSam', 'son', { low: 'datDam', boot: 'dai' }), p: P.sword, arm: steel({ l: 1.05, w: 1.15 }), more: [round('go', 'dong')] },
  nguyenTrai: { d: dress('trang', 'chamNhat', 'khan', 'cham', 'cham', { low: 'giay', boot: 'toc' }), p: P.bow, more: [longbow, chest_] },
  nguyenHue: { d: dress('son', 'toc', 'dau', 'toc', 'son', { low: 'toc', boot: 'toc' }), p: P.both, more: [firelance], step: 0.35 },
}

function shapes(k: Exclude<TroopId, 'buiThiXuan'>): Shapes {
  const o = LOOK[k], w = march(o.step ?? 0.31), all = (g: Geo, q: Walk, far: boolean) => { for (const f of o.more) f(g, q, far) }
  return {
    height: 1.95, pace: o.pace ?? 13,
    near: g => man(g, o.d, o.p, w, (q, v) => all(q, v, false), o.arm && ((q, v) => o.arm!(q, v, false)), !o.arm),
    far: g => speck(g, o.d, o.p, w, (q, v) => { all(q, v, true); o.arm?.(q, v, true) }),
    fallen: g => { asleep(g, o.d, k.length % 2 ? 0.35 : -0.4, [0, 0, 0], 0, o.p.wide); (TROOP[k].way === 'xa' ? (q: Geo) => q.at([0.75, 0.06, 0.15], r => bow(r, none.top, true), [-PI / 2, 0.2, 0.3]) : (q: Geo) => spear(q, [0.72, 0.05, 1.25], [0.86, 0.06, -0.85], none.top, { far: true }))(g) },
  }
}
/** The elephant is one piece: he strikes with all of himself. */
const VOI: Shapes = { height: 4.4, pace: 5.2, draft: 0.5, near: elephant, far: elephant, fallen: g => g.at([-1.6, 0.95, 0], elephant, [0, 0, -1.35]) }

const done = new Map<TroopId, FoeModel>()
/** Built on first use, kept for good. */
export function troopModel(k: TroopId): FoeModel {
  let m = done.get(k)
  if (!m) done.set(k, (m = k === 'buiThiXuan' ? cutOut(VOI, null, 0.74) : cutOut(shapes(k), LOOK[k].arm ? shoulderOf(LOOK[k].p) : null, LOOK[k].size ?? 1)))
  return m
}
