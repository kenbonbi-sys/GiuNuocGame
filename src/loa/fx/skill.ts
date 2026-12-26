/**
 * The twelve moves of the skills, each in six dresses. What happens in one moment is printed when the skill is called; what
 * lasts (fire on the ground, a wave, elephants, a rallying cry) is read every frame from the fields of sim/fire.ts, so that
 * the picture is always where the harm is.
 */
import type { EvOf, Skill, World } from '../core/types.ts'
import type { Field, Guns } from '../sim/fire.ts'
import { DRESS, TAU, WARM, clamp, pick, rnd, type LoaPress } from './press.ts'
import { RAYS, WHITE } from './war.ts'
import { flock } from './home.ts'
import type { Props } from './props.ts'

type Look = Skill['look']

/** The mark of each dress where something great has struck. `k` 1 = a blow of the usual size. */
export function flair(p: LoaPress, look: Look, x: number, y: number, z: number, r: number, k = 1, after = 0) {
  const s = p.sp, d = DRESS[look], n = Math.round(5 + r)
  p.bits((8 + r) * k, d, x, y + 0.5, z, r * 1.5, 8, 0.19, 1.15, after)
  p.glow(x, y + 1.6, z, r * 2 + 3, 1.8 * k, 0.5, d.lamp, after)
  switch (look) {
    case 'vang': p.mark('mat', x, y, z, { ink: 'vang', r0: r * 0.2, r1: r * 0.95, life: 1, after, turn: 0.4, p: [0.09] }); break
    case 'lua':
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, q = r * rnd(0.35, 0.9); p.tongue(x + Math.cos(a) * q, y, z + Math.sin(a) * q, 0, rnd(0.6, 2), 0, 0.3, rnd(0.8, 1.5), rnd(0.5, 0.9), after + rnd(0, 0.12), true) }
      p.mark('chay', x, y, z, { r0: 0.4, r1: r * 0.8, life: 5, after })
      break
    case 'nuoc':
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.3, q = r * rnd(0.4, 0.95), wx = x + Math.cos(a) * q, wz = z + Math.sin(a) * q; p.splash(wx, p.top(wx, wz), wz, rnd(0.8, 1.5), after + q * 0.02) }
      for (let i = 0; i < 4; i++) { const a = rnd(0, TAU), q = r * rnd(0.2, 0.7); s.stamp('nen', 'bot', 'bot').at(x + Math.cos(a) * q, y + 0.05, z + Math.sin(a) * q).flat().size(0.4, rnd(0.9, 1.6)).life(rnd(1.4, 2.2), 0.35).after(after + 0.1).put() }
      break
    case 'ngoc': p.mark('no', x, y, z, { ink: 'ngoc', r1: r, life: 0.95, after, turn: 0.3, p: [1] }); break
    case 'son':
      p.mark('bang', x, y, z, { ink: 'mau', r0: r * 0.3, r1: r, life: 1.1, after, turn: 0.35, p: [5, 3, 0.4] })
      for (let i = p.n(8 * k); i > 0; i--) { const a = rnd(0, TAU), v = rnd(2, r + 2); s.stamp('vat', 'canh', pick(['hoa', 'son'] as const)).at(x, y + 1.2, z).vel(Math.cos(a) * v, rnd(4, 9), Math.sin(a) * v).drag(1.8).grav(4).sway(0.9).tumble(rnd(-7, 7)).size(rnd(0.16, 0.3)).wide(1.3).life(rnd(1.2, 2), -0.75).after(after).put() }
      break
    case 'la':
      for (let i = p.n(16 * k); i > 0; i--) s.stamp('xa', pick(['la', 'la', 'rom'] as const), i % 3 ? 'la' : 'rom').at(x, y + rnd(0.2, 1), z).swirl(rnd(0, TAU), r * rnd(0.2, 0.7), r * 0.5, rnd(2, 4), rnd(1, 2.6)).sway(0.4).size(rnd(0.12, 0.24)).life(rnd(0.9, 1.6), -0.6).after(after).put()
      p.mark('vong', x, y, z, { ink: 'ngoc', r0: r * 0.2, r1: r, life: 0.6, after, p: [0.09, 0, 0] })
  }
}

/** a full turn of the blade */
function round(p: LoaPress, look: Look, x: number, y: number, z: number, r: number, yaw: number, k = 1) {
  const d = DRESS[look], water = look === 'nuoc'
  p.veil.put('chem', x, y + 1.15, z, yaw, d.rgb, 1.1 * k, 0.5, [r * 1.02, TAU * 0.98, 0.5, 0.06], 0.3, 0.66); p.veil.put('chem', x, y + 0.75, z, yaw + 2.2, WHITE, 0.75 * k, 0.46, [r * 0.8, TAU * 0.98, 0.42, -0.07], 0.2, 0.62, 0.03); p.veil.put('chem', x, y + 1.5, z, yaw + 4, d.rgb, 0.6 * k, 0.55, [r * 0.62, TAU * 0.98, 0.5, 0.1], 0.2, 0.7, 0.05)
  p.mark('vong', x, y, z, { ink: d.heavy, r0: r * 0.35, r1: r * 1.08, life: 0.45, p: [0.12, water ? 0 : 24, water ? 0 : 0.36] })
  if (water) { p.veil.put('vanh', x, y + 0.7, z, 0, d.rgb, 1, 0.6, [r, 0.8, 1.7, 0.3]); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; p.splash(x + Math.cos(a) * r * 0.8, y, z + Math.sin(a) * r * 0.8, rnd(1.1, 1.8), 0.05 + i * 0.03) } }
  else p.dust(11, x, y, z, r * 0.45, 6, 0.9, 0.9)
  p.bits(12 * k, d, x, y + 1, z, r * 1.8, 5, 0.18, 0.9); p.jar(0.3 * k, x, z); p.glow(x, y + 1.6, z, r * 2 + 2, 1.8 * k, 0.4, d.lamp)
}

/** the skill is called */
export function cast(p: LoaPress, e: EvOf<'chieu'>) {
  const { skill: q, x, z, dx, dz } = e, d = DRESS[q.look], s = p.sp, y = p.top(x, z), yaw = Math.atan2(dx, dz), r = Math.max(1, q.r)
  if (!p.tier(x, z, q.len + r)) return
  switch (q.move) {
    case 'mua':
      // a sheaf goes up over his head; what comes down is told bolt by bolt
      for (let i = 0; i < 7; i++) { const a = yaw + rnd(-0.35, 0.35), f = rnd(3, 6); p.fly.put('lienChau', x, y + 1.6, z, x + Math.sin(a) * f, y + rnd(15, 19), z + Math.cos(a) * f, 0.42, i * 0.035, d.light, 1.2) }
      p.mark('vong', x, y, z, { ink: d.light, r0: 0.3, r1: 2.6, life: 0.45, p: [0.08, 0, 0] }); p.dust(5, x, y, z, 0.4, 2.6, 0.5, 0.7)
      s.stamp('sang', 'mat', d.light).at(x, y + 2, z).size(0.4, 1.7).roll(0, 1).life(0.25, 0.4).put(); p.bits(6, d, x, y + 2, z, 2.4, 8, 0.15); p.glow(x, y + 2, z, 7, 1.6, 0.4, d.lamp); p.jar(0.1, x, z)
      break
    case 'lao':
      s.stamp('sang', 'sao', d.light).at(x, y + 1.1, z).size(0.5, 2).roll(0.4).life(0.16, 0.4).put()
      p.mark('vong', x, y, z, { ink: d.heavy, r0: 0.4, r1: r * 1.1, life: 0.42, p: [0.12, 18, 0.3] }); p.dust(10, x, y, z, 0.5, 5, 0.95, 0.9); p.bits(8, d, x, y + 0.8, z, 4, 6, 0.17)
      RAYS.add(p, x, y, z, dx, dz, q.len + 1, r * 0.75, d.rgb, 0.95); p.glow(x, y + 1.4, z, 9, 1.9, 0.4, d.lamp); p.jar(0.28, x, z)
      break
    case 'quay': round(p, q.look, x, y, z, r, yaw); break
    case 'xuyen':
      // the bolt itself is told as a shot; here he who looses it
      for (const [at, w] of [[1.6, 1], [2.9, 0.72], [4.4, 0.5]] as const) p.veil.put('mui', x + dx * at, y + 0.55, z + dz * at, yaw, d.rgb, 0.8, 0.3, [w * 1.2, 1.6, 1.5, 1], 0, 0, at * 0.02)
      RAYS.add(p, x, y, z, dx, dz, q.len, r * 0.5, d.rgb, 0.9); s.stamp('sang', 'mat', d.light).at(x + dx, y + 1.3, z + dz).size(0.5, 2.4).roll(0, 1).life(0.26, 0.4).put()
      p.bits(8, d, x + dx, y + 1.2, z + dz, 4, 5, 0.17); p.mark('vong', x, y, z, { ink: d.light, r0: 0.4, r1: 3, life: 0.5, p: [0.1, 0, 0] }); p.glow(x + dx * 3, y + 1.6, z + dz * 3, 12, 2.4, 0.4, d.lamp); p.jar(0.34, x, z)
      break
    case 'giam':
      p.mark('nut', x, y, z, { ink: q.look === 'nuoc' || q.look === 'ngoc' ? 'ngoc' : q.look === 'son' ? 'mau' : 'vang', r1: r * 1.12, life: 1.6, p: [11, 0.2] }); p.mark('vong', x, y, z, { ink: d.heavy, r0: 0.6, r1: r * 1.12, life: 0.55, p: [0.18, 30, 0.45] })
      p.veil.put('vanh', x, y + 0.3, z, 0, d.rgb, 1, 0.6, [r * 1.06, 1.3, 1.8, 0.12]); p.veil.put('vanh', x, y + 0.2, z, 0, WHITE, 0.7, 0.5, [r * 0.7, 0.8, 1, 0.15], 0, 0, 0.05)
      p.dust(18, x, y, z, 1, r * 1.7, 1.3, 1.2); p.chips(14, ['daA', 'daB'], 'dat', x, y + 0.3, z, r * 1.1, 12, 0.28, 1.4); flair(p, q.look, x, y, z, r, 1, 0.05); p.jar(0.55, x, z)
      break
    case 'hich':
      p.veil.put('cot', x, y, z, 0, d.rgb, 0.9, 1.5, [1.5, 8, 1, 0.4], 4.5); for (let i = 0; i < 3; i++) p.veil.put('vanh', x, y + 1.2, z, 0, i % 2 ? WHITE : d.rgb, 0.8 - i * 0.12, 0.85, [r * (0.7 + i * 0.18), 0.7, 1.6, 0.08], 0, 0, i * 0.14)
      p.mark('bang', x, y, z, { ink: d.light, r0: 0.8, r1: r, life: 1.3, turn: 0.35, p: [5, 3, 0.4] }); p.bits(16, d, x, y + 2, z, r * 0.7, 9, 0.2, 1.4); p.glow(x, y + 2.4, z, r + 5, 2, 0.9, d.lamp); p.jar(0.22, x, z)
      if (q.look === 'son' || q.look === 'vang') flock(p, x, y + 2, z, 6, 0.8, 3.6, 2.2, 0.1)
      break
    case 'chua':
      p.veil.put('cot', x, y, z, 0, d.rgb, 0.7, 1.7, [r * 0.42, 6, 0.8, 0.5], 3); p.veil.put('vanh', x, y + 0.3, z, 0, d.rgb, 0.7, 1, [r, 0.9, 1.1, 0.1])
      p.mark('mat', x, y, z, { ink: d.light, r0: 0.5, r1: r * 0.6, life: 1.6, turn: 0.25, p: [0.09] }); p.motes(20, d.light, x, y, z, r * 0.8, 3, 0.14, 1.6); p.bits(8, d, x, y + 1.4, z, 3, 7, 0.16, 1.3); p.glow(x, y + 2, z, r + 5, 1.7, 1.2, d.lamp)
      break
    case 'khieu':
      p.veil.put('vanh', x, y + 0.6, z, 0, d.rgb, 0.9, 0.6, [r, 0.4, 1.4, 1.02]); for (let i = 0; i < 3; i++) p.mark('vong', x, y, z, { ink: d.heavy, r0: r, r1: 1.4, life: 0.5, after: i * 0.13, p: [0.12, 0, 0] })
      s.stamp('sang', 'mat', d.light).at(x, y + 2.4, z).size(0.5, 2).roll(0, 0.6).life(0.35, 0.4).put(); p.bits(8, d, x, y + 1.2, z, 3.4, 6, 0.18); p.glow(x, y + 1.6, z, 9, 1.8, 0.5, d.lamp); p.jar(0.2, x, z)
      break
    case 'coc': case 'lua': case 'goi':
      // he points; the ground over there answers
      p.mark('vong', x, y, z, { ink: d.light, r0: 0.3, r1: 2.8, life: 0.5, p: [0.1, 0, 0] }); s.stamp('sang', 'mat', d.light).at(x, y + 1.9, z).size(0.4, 1.5).roll(0, 1).life(0.25, 0.4).put(); p.bits(6, d, x, y + 1.6, z, 2.6, 6, 0.15); p.glow(x, y + 1.8, z, 7, 1.5, 0.4, d.lamp)
      if (q.move === 'lua') for (let i = 0; i < 4; i++) { const v = 8 + i * 3; p.tongue(x + dx, y + 1.2, z + dz, dx * v, 1.6, dz * v, 0.35, 1.2, 0.36, i * 0.03) }
      if (q.move === 'goi') for (let i = 0; i < 3; i++) p.mark('vong', x, y, z, { ink: d.heavy, r0: 0.6, r1: 7 + i * 3, life: 0.9, after: i * 0.16, p: [0.1, 0, 0] })
      break
    case 'song':
      p.mark('vong', x, y, z, { ink: d.heavy, r0: 0.4, r1: r, life: 0.5, p: [0.12, 0, 0] }); s.stamp('sang', 'sao', d.light).at(x, y + 1.1, z).size(0.5, 1.8).roll(0.3).life(0.17, 0.4).put()
      if (q.look === 'nuoc') for (let i = -2; i <= 2; i++) p.splash(x + dz * i * r * 0.4 + dx, y, z - dx * i * r * 0.4 + dz, 1.5, Math.abs(i) * 0.03)
      else p.dust(10, x + dx, y, z + dz, r * 0.4, 5, 1, 0.9)
      p.glow(x + dx * 2, y + 1.6, z + dz * 2, r + 6, 1.9, 0.5, d.lamp); p.jar(0.28, x, z)
  }
}

const SEEN = 24

/** Everything of sim/fire.ts that goes on. */
export class Fields {
  private fire: unknown = null
  private last = 0
  /** strikes of a repeated sweep that have been drawn */
  private id = new Int32Array(SEEN)
  private done = new Int32Array(SEEN)
  constructor(private p: LoaPress, private props: Props) {}

  update(dt: number, w: World) {
    const list = (w.fire as Partial<Guns>).fields
    if (w.fire !== this.fire) { this.fire = w.fire; this.last = 0; this.id.fill(0) }
    if (!list) return
    let top = this.last
    for (let i = 0; i < list.length; i++) {
      const q = list[i], out = this.p.tier(q.x, q.z, Math.max(q.r, q.what === 'coc' ? q.len / 2 : 0) + 2)
      if (q.id > this.last) { if (q.id > top) top = q.id; if (out) this.begin(q) }
      if (out) this.draw(q, dt, w)
    }
    this.last = top
  }

  private begin(q: Field) {
    const { p } = this, d = DRESS[q.look], y = p.top(q.x, q.z)
    this.id[q.id % SEEN] = q.id; this.done[q.id % SEEN] = 1
    switch (q.what) {
      case 'coc': {
        // they shoot up one after the other from the middle outward
        const cx = -q.dz, cz = q.dx
        for (let i = 0; i < q.count; i++) {
          const u = ((i + 0.5) / q.count - 0.5) * q.len, x = q.x + cx * u, z = q.z + cz * u, h = p.top(x, z), at = Math.abs(u) * 0.03
          if (q.look === 'nuoc' || p.wet(x, z)) p.splash(x, h, z, 1.3, at)
          p.chips(3, ['daA', 'daB'], 'dat', x, h + 0.2, z, 3, 7, 0.2, 1, at); p.dust(3, x, h, z, 0.3, 2.4, 0.6, 0.8, 'bui', at)
          p.sp.stamp('sang', 'manh', d.light).at(x, h, z).along(q.dx * 0.4, 1, q.dz * 0.4).foot(1).wide(0.45).size(0.6, 1.7).life(0.4, 0.3).after(at).put()
        }
        RAYS.add(p, q.x - cx * q.len / 2, y, q.z - cz * q.len / 2, cx, cz, q.len, 1.1, d.rgb, 0.8); p.glow(q.x, y + 1.6, q.z, q.len, 1.6, 0.5, d.lamp); p.jar(0.3, q.x, q.z)
        break
      }
      case 'voi': p.dust(12, q.x, y, q.z, q.r, 4, 1.2, 1.2); p.jar(0.3, q.x, q.z); break
      case 'dan':
        p.dust(9, q.x, y, q.z, q.r * 0.6, 3, 0.8, 1); flair(p, q.look, q.x, y, q.z, q.r, 0.7)
        break
      case 'lua':
        if (q.who) { flair(p, 'lua', q.x, y, q.z, q.r, 1); p.mark('vong', q.x, y, q.z, { ink: 'son', r0: 0.5, r1: q.r * 1.1, life: 0.5, p: [0.14, 24, 0.4] }) }
    }
  }

  private draw(q: Field, dt: number, w: World) {
    const { p, props } = this, d = DRESS[q.look], s = p.sp, y = p.top(q.x, q.z), yaw = Math.atan2(q.dx, q.dz), on = clamp(q.t * 5), off = clamp((q.dur - q.t) * 2), env = Math.min(on, off), near = p.tier(q.x, q.z, q.r) === 2
    switch (q.what) {
      case 'lua': {
        p.zones.put('chay', q.x, y, q.z, q.r, env, Math.min(1, on), LAVA, 0, 1, 0, q.id % 7)
        const rate = Math.min(60, 7 + q.r * q.r * 1.5) * (0.4 + 0.6 * env) * (near ? 1 : 0.5)
        for (let i = p.due(rate, dt); i > 0 && p.may(3, near); i--) {
          const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * q.r * 0.92, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r
          p.tongue(x, p.top(x, z) - 0.1, z, rnd(-0.3, 0.3), rnd(0.2, 1), rnd(-0.3, 0.3), 0.3, rnd(0.65, 1.35) * (1.15 - 0.4 * r / q.r), rnd(0.45, 0.85), 0, true)
        }
        for (let i = p.due(rate * 0.3, dt); i > 0; i--) { const a = rnd(0, TAU), r = Math.random() * q.r; s.stamp('sang', 'tan', 'tan').at(q.x + Math.cos(a) * r, y + 0.4, q.z + Math.sin(a) * r).vel(rnd(-0.4, 0.8), rnd(1.6, 4), rnd(-0.4, 0.4)).drag(0.6).sway(0.7).size(0.04, rnd(0.06, 0.12)).life(rnd(0.9, 2), -0.5).put() }
        for (let i = p.due(q.r * 0.7, dt); i > 0; i--) p.puff('den', q.x + rnd(-1, 1) * q.r * 0.5, y + 1.1, q.z + rnd(-1, 1) * q.r * 0.5, rnd(0.2, 0.8), rnd(1.6, 2.6), 0, 0.52, (rnd(1, 1.7)) * 1.5, (rnd(1.4, 2.2)) * 1.3, 0, 0.6)
        if (p.due(3.2, dt)) p.glow(q.x + rnd(-0.4, 0.4) * q.r, y + 1.4, q.z + rnd(-0.4, 0.4) * q.r, q.r * 2.4 + 2, 1.5 * env, 0.62, WARM)
        break
      }
      case 'coc': {
        const cx = -q.dz, cz = q.dx, sink = clamp((q.dur - q.t) * 2.2)
        for (let i = 0; i < q.count; i++) {
          const u = ((i + 0.5) / q.count - 0.5) * q.len, x = q.x + cx * u + q.dx * (i % 2 ? 0.35 : -0.35), z = q.z + cz * u + q.dz * (i % 2 ? 0.35 : -0.35), t = q.t - Math.abs(u) * 0.03, k = clamp(t / 0.16), pop = (k < 1 ? k * (2 - k) : 1 + 0.12 * Math.exp(-(t - 0.16) * 9) * Math.cos((t - 0.16) * 26)) * sink
          props.put('coc', x, p.ground(x, z) - (1 - sink) * 0.8, z, yaw + ((i * 0.37) % 0.4) - 0.2, 1, i, 1, Math.max(0.03, pop))
        }
        if (near && p.due(5, dt)) { const u = rnd(-0.5, 0.5) * q.len; p.motes(1, d.light, q.x + cx * u, y, q.z + cz * u, 0.7, 1.6, 0.08, 1) }
        break
      }
      case 'song': {
        const k = q.far / q.len, water = q.look === 'nuoc', cx = q.dz, cz = -q.dx, h = water ? 2.9 : 2.3
        p.veil.hold('song', q.x, y - 0.15, q.z, yaw, d.rgb, water ? 1 : 1.05, q.r * 1.12, h, k, water ? 1 : 0, q.id % 5)
        if (!water) p.veil.hold('song', q.x - q.dx * 1.1, y - 0.1, q.z - q.dz * 1.1, yaw, [0.62, 0.52, 0.38], 0.9, q.r * 1.05, h * 0.7, k, 2, (q.id % 5) + 2)
        for (let i = p.due(water ? 90 : 50, dt); i > 0; i--) {
          const u = rnd(-1, 1), b = -u * u * q.r * 0.45, x = q.x + cx * u * q.r + q.dx * b, z = q.z + cz * u * q.r + q.dz * b, gy = p.top(x, z)
          if (!water) { p.puff('bui', x, gy + 0.3, z, q.dx * 4, rnd(0.6, 2), q.dz * 4, 0.39, (rnd(0.7, 1.2)) * 1.5, (rnd(0.6, 1)) * 1.3, 0, 2); continue }
          if (i % 3) s.stamp('vat', 'giot', i % 2 ? 'bot' : 'nuoc').at(x, gy + h * (1 - u * u) * 0.85, z).vel(q.dx * rnd(7, 12), rnd(1, 4.5), q.dz * rnd(7, 12)).grav(16).streak(0.02).size(rnd(0.07, 0.15)).life(rnd(0.4, 0.7), 0.9).put()
          else s.stamp('nen', 'bot', 'bot').at(x - q.dx * 1.8, gy + 0.05, z - q.dz * 1.8).flat().vel(q.dx * 3, 0, q.dz * 3).drag(2).size(0.4, rnd(0.8, 1.5)).life(rnd(1.2, 2), 0.35).put()
        }
        if (p.due(14, dt)) p.bits(1.4, d, q.x + cx * rnd(-1, 1) * q.r, y + 1.6, q.z + cz * rnd(-1, 1) * q.r, 3, 5, 0.17, 0.9)
        if (p.due(5, dt)) p.jar(0.14, q.x, q.z)
        break
      }
      case 'lao': {
        p.veil.hold('mui', q.x + q.dx * (q.r * 0.7 + 0.5), y + 0.1, q.z + q.dz * (q.r * 0.7 + 0.5), yaw, d.rgb, 1, q.r * 0.95, q.r * 1.7 + 1, 2.6, clamp(q.t * 12), q.id % 5)
        p.veil.hold('mui', q.x + q.dx * (q.r * 0.4 + 0.4), y + 0.3, q.z + q.dz * (q.r * 0.4 + 0.4), yaw, WHITE, 0.7, q.r * 0.6, q.r + 0.8, 2, clamp(q.t * 12), q.id % 3)
        for (let i = p.due(70, dt); i > 0; i--) { const o = i % 2 ? 1 : -1; p.puff('bui', q.x + q.dz * o * 0.6 - q.dx * rnd(0, 1.5), y + 0.3, q.z - q.dx * o * 0.6 - q.dz * rnd(0, 1.5), q.dz * o * rnd(1.5, 3.6), rnd(0.6, 1.4), -q.dx * o * rnd(1.5, 3.6), 0.33, (rnd(0.7, 1.15)) * 1.5, (rnd(0.6, 1)) * 1.3, 0, 2.4) }
        for (let i = p.due(60, dt); i > 0; i--) s.stamp('sang', 'manh', d.light).at(q.x + rnd(-0.8, 0.8), y + rnd(0.3, 2), q.z + rnd(-0.8, 0.8)).vel(-q.dx * rnd(3, 9), rnd(-0.4, 1), -q.dz * rnd(3, 9)).size(rnd(0.14, 0.28)).streak(0.05).wide(0.5).drag(3).life(rnd(0.2, 0.36), -0.4).put()
        if (p.due(30, dt)) p.bits(2, d, q.x, y + 1, q.z, 3, 4, 0.16, 0.9)
        if (q.look === 'lua' && p.due(36, dt)) p.tongue(q.x, y, q.z, 0, 0.6, 0, 0.3, rnd(0.8, 1.4), rnd(0.6, 1.1), 0, true)
        if (p.due(12, dt)) p.glow(q.x, y + 1.4, q.z, 8, 1.7, 0.3, d.lamp)
        break
      }
      case 'voi':
        for (let i = 0; i < q.count; i++) {
          const o = (i - (q.count - 1) / 2) * q.r * 1.7, b = Math.abs(i - (q.count - 1) / 2) * 1.2, x = q.x + q.dz * o - q.dx * b, z = q.z - q.dx * o - q.dz * b, gy = p.top(x, z), k = Math.min(clamp(q.t * 4), clamp((q.dur - q.t) * 1.6, 0, 1))
          props.put('voi', x, gy, z, yaw, 0.92 * (0.4 + 0.6 * k), i * 1.9 + q.id, 1.25)
          for (let j = p.due(9, dt); j > 0; j--) p.dust(1, x + rnd(-1, 1), gy, z + rnd(-1, 1), 0.3, 1.8, 0.95, 1.1)
          if (near && p.due(2.4, dt)) { p.mark('vong', x, gy, z, { ink: 'bui', r0: 0.4, r1: 2, life: 0.4, p: [0.07, 0, 0] }); p.jar(0.13, x, z) }
        }
        break
      case 'dan':
        for (let i = 0; i < q.count; i++) {
          // each has his place in the ring and lunges out of it now and then
          const a = (i / q.count) * TAU + q.id, beat = (q.t * 0.66 + ((i * 0.618) % 1)) % 1, lunge = beat < 0.3 ? Math.sin((beat / 0.3) * Math.PI) : 0, r = q.r * (0.5 + 0.28 * lunge), x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, k = env
          props.put('dan', x, p.top(x, z), z, Math.atan2(Math.cos(a), Math.sin(a)), 0.95 * (0.2 + 0.8 * k), i * 2.1, 0.7 + lunge)
          if (near && lunge > 0.9 && p.due(9, dt)) p.veil.put('mui', x + Math.cos(a) * 1.7, p.top(x, z) + 0.8, z + Math.sin(a) * 1.7, Math.atan2(Math.cos(a), Math.sin(a)), WHITE, 0.55, 0.16, [0.22, 1.3, 0.5, 1])
        }
        p.zones.put('hich', q.x, y, q.z, q.r, 0, 0.35 * env, d.rgb)
        if (p.due(5, dt)) p.dust(1, q.x + rnd(-1, 1) * q.r * 0.6, y, q.z + rnd(-1, 1) * q.r * 0.6, 0.2, 1.2, 0.6, 0.8)
        break
      case 'hich': {
        p.zones.put('hich', q.x, y, q.z, q.r, 0, 0.8 * env, d.rgb)
        for (let i = p.due(12, dt); i > 0; i--) p.motes(1, d.light, q.x, y, q.z, q.r * 0.95, 2.6, 0.12, 1.2)
        // it is in everybody's hands: a little light goes up from each of ours inside it
        if (p.due(5, dt)) { const m = pick(w.s.mates); if (m.state === 'theo' && Math.hypot(m.x - q.x, m.z - q.z) < q.r) { p.motes(4, d.light, m.x, p.top(m.x, m.z), m.z, 0.5, 3, 0.12, 0.8) } }
        break
      }
      case 'khieu':
        p.zones.put('khieu', q.x, y, q.z, q.r, 0, 0.8 * env, d.rgb)
        p.veil.hold('vom', q.x, y - 0.05, q.z, uTurn(q.t), d.rgb, 0.95, 2.3, env, q.look === 'ngoc' || q.look === 'vang' ? 1 : 0, 0, q.id % 5)
        for (let i = p.due(18, dt); i > 0; i--) { const a = rnd(0, TAU); s.stamp('sang', 'manh', d.light).at(q.x + Math.cos(a) * q.r * 0.9, y + 0.3, q.z + Math.sin(a) * q.r * 0.9).vel(-Math.cos(a) * q.r * 1.5, 0.5, -Math.sin(a) * q.r * 1.5).size(0.13).streak(0.05).wide(0.5).life(0.42, -0.5).put() }
        break
      case 'chua':
        p.zones.put('lanh', q.x, y, q.z, q.r, 0, 0.9 * on, d.rgb)
        for (let i = p.due(26, dt); i > 0; i--) p.motes(1, d.light, q.x, y, q.z, q.r * 0.9, 2.4, 0.14, 1.5)
        if (p.due(5, dt)) { const a = rnd(0, TAU), r = Math.random() * q.r; s.stamp('sang', q.look === 'ngoc' ? 'hoaSen' : 'tia', q.look === 'ngoc' ? 'ngoc' : 'vang').at(q.x + Math.cos(a) * r, y + 0.4, q.z + Math.sin(a) * r).vel(0, 1.2, 0).drag(0.6).size(0.15, 0.42).life(1.2, 0.35).put() }
        break
      case 'mua': p.zones.put('mua', q.x, y, q.z, q.r, 0, 0.85 * Math.min(on, clamp((q.count - q.done) / 2 + 0.2)), d.rgb); break
      case 'quay': {
        const j = q.id % SEEN
        if (this.id[j] === q.id && q.done > this.done[j]) { this.done[j] = q.done; round(p, q.look, q.x, y, q.z, q.r, q.done * 1.7, 0.85) }
      }
    }
  }
  clear() { this.fire = null; this.last = 0; this.id.fill(0) }
}
const uTurn = (t: number) => t * 0.7
const LAVA = [1.5, 0.74, 0.2] as const
