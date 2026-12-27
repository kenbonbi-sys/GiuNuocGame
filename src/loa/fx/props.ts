/**
 * What the skills bring with them that is no light but a thing: the stakes of Bạch Đằng, the elephants of Tây Sơn, the
 * herd boys of Cờ Lau with bamboo spears. Real models in the real light, a handful at a time.
 */
import type { Stage } from '../../render/stage.ts'
import { Geo, type PartOpts } from '../../render/geo.ts'
import { Batch } from '../../view/batch.ts'
import { person } from '../../models/world/people.ts'
import { LOB } from './volley.ts'
import type { PalName } from '../../render/palette.ts'

export type Prop = 'coc' | 'voi' | 'dan' | 'hon'
type V3 = [number, number, number]

/** three trunks sharpened and shod with iron, leaning the way they are meant to stop */
function stakes(g: Geo) {
  for (const [x, z, h, lean, side] of [[0, 0, 2.5, 0.42, 0.03], [-0.52, -0.3, 2, 0.34, -0.12], [0.5, -0.26, 2.15, 0.5, 0.13]] as const) g.at([x, -0.3, z], q => {
    q.cyl(0.135, 0.17, h * 0.72, 7, 'goSam', { flat: false }).cyl(0.115, 0.135, h * 0.1, 7, 'sat', { p: [0, h * 0.72, 0], flat: false }).cone(0.115, h * 0.26, 7, 'sat', { p: [0, h * 0.82, 0], flat: false })
    q.torus(0.16, 0.025, 7, 4, 'rom', { p: [0, h * 0.5, 0], r: [Math.PI / 2, 0, 0] })
  }, [lean, 0, side])
  for (const [x, z, s] of [[0.1, 0.24, 0.2], [-0.4, 0, 0.16], [0.42, 0.05, 0.17], [-0.1, -0.4, 0.15]] as const) g.ball(s, 0, 'datDam', { p: [x, 0.02, z], s: [1.3, 0.6, 1] })
}

/** A war elephant: red cloth with a gold hem, a tower of woven bamboo, a banner. About three and a half high at the shoulder. */
export function elephant(g: Geo) {
  const a = 0.42, leg = (s: number): PartOpts['anim'] => (_x, y) => { const k = Math.max(0, 1 - y / 1.7); return [0, a * 0.22 * k, a * k * s, 0] }, bob: PartOpts['anim'] = () => [0, 0.05, 0, Math.PI / 2]
  for (const [x, z, s] of [[0.62, 0.95, 1], [-0.62, 0.95, -1], [0.62, -1.05, -1], [-0.62, -1.05, 1]] as const) {
    g.cyl(0.36, 0.31, 1.65, 8, 'trau', { p: [x, 0.12, z], flat: false, anim: (px, py, pz) => leg(s)!(px, py + 0.12, pz) }).cyl(0.33, 0.36, 0.2, 8, 'trau', { p: [x, 0, z], flat: false, anim: leg(s) })
    for (const t of [-1, 0, 1]) g.ball(0.07, 0, 'vai', { p: [x + t * 0.16, 0.08, z + 0.3], anim: leg(s) })
  }
  g.sphere(1.12, 14, 10, 'trau', { p: [0, 2.35, -0.15], s: [0.98, 0.95, 1.5], anim: bob })
  g.sphere(0.72, 12, 9, 'trau', { p: [0, 2.95, 1.72], s: [0.95, 1.08, 0.95], anim: bob }).sphere(0.36, 8, 6, 'trau', { p: [0, 3.5, 1.7], s: [1.4, 0.7, 1], anim: bob })
  for (const s of [1, -1]) {
    // ears like palm leaves, tusks bound in bronze, a small dark eye
    g.sphere(0.6, 9, 7, 'trau', { p: [s * 0.86, 2.9, 1.42], r: [0.1, s * 0.5, s * 0.12], s: [0.9, 1.1, 0.13], anim: x => [0, 0.05, 0.1 * Math.abs(x), s] })
    g.tube([[s * 0.32, 2.55, 2.25], [s * 0.42, 2.15, 2.7], [s * 0.36, 2.2, 3.2]], t => 0.1 * (1 - t * 0.85), 'trang', { seg: 6, rad: 6, anim: bob }).torus(0.11, 0.03, 8, 4, 'vang', { p: [s * 0.4, 2.27, 2.55], r: [0.9, 0, 0], anim: bob })
    g.ball(0.07, 0, 'muc', { p: [s * 0.58, 3.12, 2.14], anim: bob })
  }
  g.tube([[0, 2.75, 2.3], [0, 2, 2.62], [0, 1.2, 2.6], [0, 0.72, 2.78], [0, 0.78, 3.06]], t => 0.27 * (1 - t * 0.64), 'trau', { seg: 12, rad: 7, anim: (_x, y) => [0.16 * Math.max(0, (2.6 - y) / 2), 0.05, 0.06, 1] })
  g.tube([[0, 2.5, -1.8], [0, 1.9, -2.05], [0, 1.3, -2]], 0.05, 'trau', { seg: 5, rad: 4, anim: (_x, y) => [0.2 * Math.max(0, 2.5 - y), 0, 0, 0.6] })
  // caparison: over the back and down both sides
  g.lathe([[1.2, 1.55], [1.22, 1.66]], 16, 'vang', { p: [0, 0, -0.2], s: [0.95, 1, 1.12], anim: bob }).lathe([[1.19, 1.64], [1.2, 2.3], [1.04, 2.95], [0.5, 3.4]], 16, 'son', { p: [0, 0, -0.2], s: [0.95, 1, 1.12], anim: bob })
  g.lathe([[0.5, 3.02], [0.62, 3.2]], 10, 'son', { p: [0, 0.1, 1.72], s: [1, 1, 0.9], anim: bob }).ball(0.13, 0, 'vang', { p: [0, 3.36, 2.24], anim: bob })
  // the tower, two men in it, the banner over them
  const by = 3.32
  for (const x of [-0.62, 0.62]) for (const z of [-0.85, 0.45]) g.cyl(0.05, 0.06, 1, 5, 'go', { p: [x, by, z], anim: bob })
  for (const h of [0.12, 0.5, 0.88]) for (const x of [-0.62, 0.62]) g.box(0.06, 0.1, 1.42, h > 0.8 ? 'vang' : 'tre', { p: [x, by + h, -0.2], anim: bob })
  for (const h of [0.12, 0.5, 0.88]) for (const z of [-0.85, 0.45]) g.box(1.3, 0.1, 0.06, h > 0.8 ? 'vang' : 'tre', { p: [0, by + h, z], anim: bob })
  g.at([0.18, by - 0.05, 0.02], q => person(q, { shirt: 'son', low: 'sonSam', sash: 'vang', hands: [[0.42, 0.95, 0.3], null] })); g.at([-0.24, by - 0.05, -0.5], q => person(q, { shirt: 'cham', low: 'lamSam', sash: 'son' }), [0, 0.3, 0])
  g.cyl(0.035, 0.035, 2.6, 5, 'tre', { p: [0.68, by + 0.3, 0.42], r: [0.24, 0, -0.06], anim: bob }).cone(0.09, 0.36, 5, 'thep', { p: [0.8, by + 2.8, 1.06], r: [0.24, 0, -0.06], anim: bob })
  g.cyl(0.035, 0.045, 2.9, 5, 'tre', { p: [-0.5, by, -0.82], anim: bob })
  const f: number[] = [], n = 6, at = (i: number, up: number): V3 => [-0.5 + Math.sin(i * 1.1) * 0.05, by + 2.85 - (1 - up) * 1.05 + (up ? 0 : (i / n) * 0.45), -0.86 - (i / n) * 1.5]
  for (let i = 0; i < n; i++) f.push(...at(i, 1), ...at(i, 0), ...at(i + 1, 1), ...at(i + 1, 1), ...at(i, 0), ...at(i + 1, 0))
  g.tris(f, 'son', { anim: (_x, _y, z) => [0.13 * (-z - 0.86), 0.04, 0, z * 2.4] })
}

/** a boy of Hoa Lư: brown shirt, reed flag on his back, a bamboo spear */
function herdBoy(g: Geo) {
  const a = 0.5, bob: PartOpts['anim'] = () => [0, 0.05, 0, Math.PI / 2], shirt: PalName = 'goSam'
  person(g, { shirt, low: 'datSam', walk: a, sash: 'son', hands: [[0.4, 0.8, 0.26], null], arms: 'daNguoi' })
  g.lathe([[0.3, 1.36], [0.31, 1.45]], 9, 'son', { anim: bob }).sphere(0.3, 8, 5, 'toc', { p: [0, 1.42, -0.04], s: [1, 0.8, 1], anim: bob })
  g.cyl(0.028, 0.034, 2.5, 5, 'treNon', { p: [0.42, 0.2, -0.45], r: [0.42, 0, 0], anim: bob }).cone(0.06, 0.4, 5, 'giay', { p: [0.42, 2.46, 0.56], r: [0.42, 0, 0], anim: bob })
  g.cyl(0.018, 0.024, 1.7, 4, 'rom', { p: [-0.14, 0.8, -0.22], r: [-0.16, 0, 0.1], anim: bob })
  for (let i = 0; i < 6; i++) g.ball(0.11 - i * 0.008, 0, i % 2 ? 'trang' : 'giay', { p: [-0.26 - i * 0.045, 2.42 + (i % 3) * 0.1 - i * 0.04, -0.46 - i * 0.075], s: [1, 1.7, 1], anim: (_x, y) => [0.08 * (y - 1.4), 0, 0.05, 0.7] })
}

/** a boulder as big as a man can lift onto the sling */
function boulder(g: Geo) {
  g.ball(0.62, 1, 'da', { s: [1.12, 0.9, 1] }).ball(0.42, 0, 'daSam', { p: [0.3, 0.12, 0.22] }).ball(0.4, 0, 'da', { p: [-0.32, -0.1, -0.2] }).ball(0.3, 0, 'daSam', { p: [-0.1, 0.34, 0.3] })
}

const MAKE: Record<Prop, (g: Geo) => void> = { coc: stakes, voi: elephant, dan: herdBoy, hon: boulder }
/** wiggle at a walking pace */
export const STEP: Record<Prop, number> = { coc: 0, voi: 5.2, dan: 9, hon: 0 }

const KINDS: Prop[] = ['coc', 'voi', 'dan', 'hon'], ROOM: Record<Prop, number> = { coc: 64, voi: 16, dan: 40, hon: 24 }

export class Props {
  /** false when somebody else draws them */
  on = true
  private all = {} as Record<Prop, Batch>
  constructor(stage: Stage) {
    // with room for all there can be, so that nothing has to grow in the middle of a battle
    for (const k of KINDS) { const g = new Geo(); MAKE[k](g); this.all[k] = new Batch(stage.scene, g.build(), ROOM[k]) }
  }
  // ---- stones on their way
  private stones = Array.from({ length: 20 }, () => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, born: -9, dur: 0, seed: 0 }))
  private at = 0
  toss(now: number, x: number, y: number, z: number, tx: number, ty: number, tz: number, dur: number) {
    const q = this.stones[this.at = (this.at + 1) % this.stones.length]
    q.x = x; q.y = y; q.z = z; q.tx = tx; q.ty = ty; q.tz = tz; q.born = now; q.dur = dur; q.seed = Math.random() * 6
  }
  fly(now: number) {
    const b = this.all.hon
    for (const q of this.stones) {
      const t = now - q.born, u = t / q.dur
      if (!(u >= 0 && u < 1)) continue
      const dx = q.tx - q.x, dy = q.ty - q.y, dz = q.tz - q.z, l = Math.hypot(dx, dy, dz)
      b.push(q.x + dx * u, q.y + dy * u + LOB * l * 4 * u * (1 - u), q.z + dz * u, Math.atan2(dx, dz), 1, 1, 1, 0, 0, 0, 0, t * 5 + q.seed, q.seed)
    }
  }
  begin() { for (const k of KINDS) this.all[k].begin() }
  put(k: Prop, x: number, y: number, z: number, yaw: number, s: number, phase = 0, pace = 1, sy = s) { if (this.on && s > 0.02) this.all[k].push(x, y, z, yaw, s, sy, s, 0, phase, STEP[k] * pace) }
  end() { for (const k of KINDS) this.all[k].end() }
  clear() { for (const q of this.stones) q.born = -9; this.begin(); this.end() }
}
