/** The turning points: dusk and dawn burning outward from the drum, the tide, a wave of foes, the end. */
import type { GameState, SimEventOf } from '../core/types.ts'
import { TAU, clamp, wrapAngle } from '../core/math.ts'
import { U } from '../render/uber.ts'
import { RINGS, RIVERS, innerEdge, ringEdge } from '../sim/board.ts'
import { COLD, WARM, pick, rnd, type Press } from './press.ts'
import { shoreAt } from './land.ts'
import { flock } from './village.ts'

/** how far out the river gives the wave away */
const MOUTH = 43

export class Turn {
  /** seconds the tide still runs off the terraces */
  private ebb = 0
  private owed = 0
  private runs = 0
  private feast = 0

  constructor(private p: Press) {}

  // ---- day into night and back

  dusk() {
    const p = this.p, y = p.ground(0, 0)
    // the drum is struck: its own bands race outward ahead of the dark
    p.flash(0.32, [1, 0.72, 0.36], 0.35); p.jolt(0.85); p.glow(0, y + 3, 0, 22, 2.6, 1.2, WARM)
    p.gr.put('mat', 0, y, 0, { ink: 'son', r0: 1, r1: 12, life: 1.3, turn: 0.25, p: [0.09] })
    p.shock(0, y, 0, 17, 'son', 0.8)
    for (const [row, reps, r1, after] of [[5, 6, 16, 0.03], [4, 5, 23, 0.1], [0, 4, 31, 0.18], [1, 5, 38, 0.3]] as const) p.gr.put('bang', 0, y, 0, { ink: 'vang', r0: 2, r1, life: 1.7, after, turn: row ? -0.12 : 0.2, p: [row, reps, 0.4] })
    p.slivers(30, 'vang', 0, y + 2.4, 0, 20, 0.36, 0.7, 0.4)
  }

  dawn() {
    const p = this.p, y = p.ground(0, 0)
    p.flash(0.34, [1, 0.9, 0.66], 0.8); p.jolt(0.3); p.glow(0, y + 4, 0, 26, 1.8, 2, WARM)
    p.gr.put('mat', 0, y, 0, { ink: 'son', r0: 1, r1: 15, life: 2, turn: 0.18, p: [0.085] })
    p.gr.put('bang', 0, y, 0, { ink: 'son', r0: 2, r1: 34, life: 2.6, after: 0.1, turn: -0.2, p: [0, 5, 0.35] })
    p.gr.put('bang', 0, y, 0, { ink: 'vang', r0: 2, r1: 26, life: 2.3, after: 0.25, turn: 0.2, p: [4, 5, 0.3] })
    // the birds get up off the face of the drum
    flock(p, 0, y + 2, 0, 14, 1.9, 6.6, 6.2)
    flock(p, 0, y + 3, 0, 9, 1.35, 5, 6.6, 0.55)
  }

  /** what rides on the burning edge: scraps of charred paper at dusk, blossom and light at dawn */
  private front(dt: number) {
    const p = this.p, f = U.uFront.value, R = f.x
    if (R < 1.5 || R > 80 || f.y === f.z || dt <= 0) return
    const night = f.y > f.z
    for (this.owed = Math.min(this.owed + dt * 230 * (0.35 + 0.65 * p.quality), 40); this.owed >= 1; this.owed--) {
      const a = rnd(0, TAU), c = Math.cos(a), s = Math.sin(a), r = R + rnd(-0.8, 0.6), x = U.uFrontAt.value.x + c * r, z = U.uFrontAt.value.y + s * r
      if (!p.sees(x, z)) continue
      const y = p.top(x, z), q = Math.random()
      if (night) {
        if (q < 0.5) p.sp.stamp('sang', Math.random() < 0.5 ? 'tan' : 'manh', 'tan').at(x, y + rnd(0, 0.8), z).vel(c * rnd(2, 7), rnd(2, 7.5), s * rnd(2, 7)).drag(1.1).sway(0.7).roll(rnd(0, 6), rnd(-5, 5)).size(0.05, rnd(0.09, 0.22)).life(rnd(0.9, 2.1), -0.5).put()
        else if (q < 0.76) p.sp.stamp('vat', pick(['canh', 'dam', 'voB'] as const), 'khoiDen').at(x, y + 0.4, z).vel(c * rnd(2, 5), rnd(2.5, 6.5), s * rnd(2, 5)).drag(1).grav(1.2).sway(0.9).tumble(rnd(-7, 7)).size(rnd(0.12, 0.3)).life(rnd(1.1, 2.3), 0.35).put()
        else p.tongue(x, y - 0.1, z, c * 1.5, rnd(0.4, 1.4), s * 1.5, 0.3, rnd(0.7, 1.35), rnd(0.35, 0.6), 0, true)
      } else if (q < 0.55) p.sp.stamp('xa', 'canh', pick(['hoa', 'canhTrang', 'hoa'] as const)).at(x, y + rnd(0.2, 2), z).vel(c * rnd(1, 4), rnd(1.5, 4.5), s * rnd(1, 4)).drag(0.9).grav(1).sway(1).tumble(rnd(-4, 4)).size(rnd(0.13, 0.24)).life(rnd(1.8, 3.8), -0.75).put()
      else p.sp.stamp('sang', 'manh', 'vang').at(x, y + rnd(0, 1), z).vel(c * rnd(3, 8), rnd(1, 4), s * rnd(3, 8)).drag(1.6).streak(0.04).wide(0.6).size(0.08, 0.22).life(rnd(0.4, 0.8), -0.4).put()
    }
  }

  // ---- the tide

  /** it turns and comes in: lines of foam close on the shore, crests stand up along it one after the other */
  flood() {
    const p = this.p, y = U.uWaterY.value, a0 = rnd(0, TAU), n = p.n(44)
    this.ebb = 0
    for (const [from, to, after] of [[8, 0.5, 0], [11, 1.6, 0.35], [6.5, 0.1, 0.9]] as const) p.gr.put('bo', 0, y, 0, { ink: 'net', r1: 44, life: 2.3, after, p: [from, to] })
    p.jolt(0.22)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(-0.05, 0.05), r = shoreAt(p, a) + rnd(0.5, 1.4), c = Math.cos(a), s = Math.sin(a), x = c * r, z = s * r
      if (!p.sees(x, z)) continue
      const at = (Math.abs(wrapAngle(a - a0)) / Math.PI) * 1.5 + rnd(0, 0.2), k = c > 0 ? -1 : 1, big = rnd(0.75, 1.35)
      p.sp.stamp('vat', 'ngon', 'nuoc').at(x + c * 1.4, y - 0.25, z + s * 1.4).vel(-c * 1.6, 0, -s * 1.6).foot(0.8).wide(k * 1.25).size(0.25, big).life(0.95, 0.55).after(at).put()
      p.sp.stamp('vat', 'toe', 'bot').at(x, y - 0.1, z).foot(0.8).wide(-k * 1.3).size(0.2, big * 0.75).life(0.42, 0.4).after(at + 0.55).put()
      for (let j = p.n(2); j > 0; j--) p.sp.stamp('vat', 'giot', 'bot').at(x, y, z).vel(-c * rnd(0.5, 2.6), rnd(3, 6.5), -s * rnd(0.5, 2.6)).grav(18).streak().size(rnd(0.1, 0.18)).life(rnd(0.45, 0.75), 0.9).after(at + 0.55).put()
    }
  }

  /** it turns and goes out: foam runs seaward, water sheets off the terraces for a while */
  drain() {
    const p = this.p, y = U.uWaterY.value
    this.ebb = 3.6
    for (const [from, to, after] of [[0.2, 7, 0], [0.1, 9.5, 0.45], [0.1, 6, 1.1]] as const) p.gr.put('bo', 0, y, 0, { ink: 'net', r1: 44, life: 2.6, after, p: [from, to] })
  }

  private sheets(dt: number) {
    if (this.ebb <= 0 || dt <= 0) return
    this.ebb -= dt
    const p = this.p, y0 = U.uWaterY.value
    for (this.runs = Math.min(this.runs + dt * 105 * clamp(this.ebb) * (0.35 + 0.65 * p.quality), 20); this.runs >= 1; this.runs--) {
      const a = rnd(0, TAU), ring = 1 + ((Math.random() * (RINGS.length - 1)) | 0), e = ringEdge(ring, a), m = (innerEdge(ring, a) + e) / 2, c = Math.cos(a), s = Math.sin(a), y = p.ground(c * m, s * m)
      if (y < y0 + 0.15 || y > y0 + 3.4 || !p.sees(c * e, s * e)) continue
      const low = p.top(c * (e + 0.7), s * (e + 0.7)), h = Math.max(0.3, y - low), T = Math.sqrt((2 * h) / 13) + 0.12
      for (let j = -1; j <= 1; j++) {
        const b = a + (j * 0.32) / e, x = Math.cos(b) * (e + 0.1), z = Math.sin(b) * (e + 0.1)
        p.sp.stamp('vat', 'giot', j ? 'nuoc' : 'bot').at(x, y + 0.05, z).vel(c * rnd(0.6, 1.3), rnd(-0.4, 0.3), s * rnd(0.6, 1.3)).grav(13).streak(0.10).size(0.15, 0.26).life(T, 0.9).after(rnd(0, 0.14)).put()
      }
      p.sp.stamp('nen', 'manh', 'net').at(c * (e - rnd(0.8, 3)), y + 0.06, s * (e - rnd(0.8, 3))).vel(c * rnd(2, 4), 0, s * rnd(2, 4)).flat(Math.atan2(c, -s)).size(0.2, rnd(0.4, 0.75)).wide(0.7).life(rnd(0.4, 0.7), -0.5).put()
      if (Math.random() < 0.4) p.sp.stamp('vat', 'toe', 'bot').at(c * (e + 0.7), low - 0.05, s * (e + 0.7)).foot(0.8).size(0.15, 0.42).life(0.3, 0.4).after(T).put()
    }
  }

  // ---- a wave of foes

  /** eyes open in the dark water, and jade arrows run in along the river they are coming by */
  wave(e: SimEventOf<'dotQuai'>) {
    const p = this.p, all = e.river < 0
    for (let i = 0; i < RIVERS.length; i++) {
      if (!all && i !== e.river) continue
      const a = RIVERS[i].a, c = Math.cos(a), s = Math.sin(a), y = U.uWaterY.value, n = Math.min(9, 3 + Math.ceil(e.n / 3))
      for (const [r1, after] of [[7, 0], [10, 0.22]] as const) p.gr.put('vong', c * MOUTH, y, s * MOUTH, { ink: 'ngoc', r0: 1, r1, life: 1.2, after, p: [0.13, 30, after ? 0 : 0.5] })
      p.splash(c * MOUTH, y, s * MOUTH, 2.6)
      for (let k = 0; k < 6; k++) { const r = MOUTH + 1 - k * 2.9; p.sp.stamp('sang', 'mui', 'ngoc').at(c * r, Math.max(y, p.top(c * r, s * r)) + 0.12, s * r).vel(-c * 1.6, 0, -s * 1.6).flat(Math.atan2(-c, s)).size(0.7, 1.55 - k * 0.09).life(0.95, 0.5).after(0.12 + k * 0.13).put() }
      for (let k = 0; k < n; k++) {
        const r = MOUTH + rnd(-2, 7), w = rnd(-6, 6), x = c * r - s * w, z = s * r + c * w, at = rnd(0, 0.7)
        p.sp.stamp('sang', 'mats', 'mau').at(x, y + 0.35, z).vel(-c * 1.8, 0, -s * 1.8).size(0.2, rnd(0.42, 0.62)).life(rnd(1.4, 2.1), 0.8).after(at).put()
        p.sp.stamp('nen', 'vongNuoc', 'net').at(x, y + 0.05, z).flat().size(0.3, 1.3).life(1.1, 0.4).after(at).put()
      }
      p.glow(c * MOUTH, y + 2, s * MOUTH, 13, 1.1, 1.4, COLD)
    }
  }

  // ---- the end

  won() { this.feast = 0.01; this.dawn() }

  /** suns of fire over the summit, lanterns let go, birds without end */
  private festival(dt: number) {
    const p = this.p, s = p.sp, y = p.ground(0, 0), before = this.feast
    this.feast += dt
    const beat = (every: number, at = 0) => Math.floor((this.feast + at) / every) !== Math.floor((before + at) / every)
    if (beat(0.42)) { const a = rnd(0, TAU), r = rnd(5, 24), x = Math.cos(a) * r, z = Math.sin(a) * r; s.stamp('xa', 'den', 'den').at(x, p.top(x, z) + 0.6, z).vel(0.5, rnd(1.5, 2.3), 0).sway(0.5).size(0.4, rnd(0.55, 0.8)).life(rnd(8, 11), -0.85).put() }
    if (beat(5.2, 2.6)) flock(p, 0, y + 3, 0, 12, 1.7, 5.6, 6.4)
    if (!beat(1.05)) return
    const a = rnd(0, TAU), r = rnd(4, 17), x = Math.cos(a) * r, z = Math.sin(a) * r * 0.6 - 4, h = y + rnd(9, 17), ink = pick(['vang', 'son', 'vang'] as const)
    s.stamp('sang', 'manh', 'tan').at(x, y + 1, z).vel(0, (h - y - 1) / 0.5, 0).streak(0.02).wide(0.6).size(0.3, 0.42).life(0.5, 0.95).put()
    s.stamp('sang', 'mat', ink).at(x, h, z).roll(rnd(0, 1), 0.3).size(0.7, 3.4).life(0.7, 0.35).after(0.5).put()
    for (let i = 0; i < 14; i++) { const b = (i / 14) * TAU; s.stamp('sang', 'cham', ink === 'vang' ? 'son' : 'vang').at(x, h, z).vel(Math.cos(b) * 8, Math.sin(b) * 8 + 1, 0).drag(1.7).grav(2.6).size(0.14, 0.34).life(1.2, -0.6).after(0.55).put() }
    for (let i = p.n(14); i > 0; i--) { const b = rnd(0, TAU), v = rnd(2, 9); s.stamp('xa', pick(['canh', 'dam'] as const), pick(['hoa', 'vang', 'canhTrang'] as const)).at(x, h, z).vel(Math.cos(b) * v, Math.sin(b) * v + 2, rnd(-3, 3)).drag(1.5).grav(3).sway(0.9).tumble(rnd(-7, 7)).size(rnd(0.13, 0.24)).life(rnd(1.8, 3.2), -0.7).after(0.55).put() }
    p.glow(x, h, z, 18, 1.5, 0.8, WARM, 0.5)
  }

  /** the sea closes over the drum */
  lost() {
    const p = this.p, y = p.top(0, 0)
    p.flash(0.5, [0.55, 0.95, 0.85], 0.7); p.jolt(1.1); p.glow(0, y + 3, 0, 22, 2, 2.4, COLD)
    for (const [r0, r1, after] of [[36, 3, 0], [30, 2, 0.25], [24, 1, 0.5]] as const) p.gr.put('vong', 0, y, 0, { ink: 'ngoc', r0, r1, life: 1.4, after, p: [0.2, 60, after ? 0 : 1] })
    for (const [r, k] of [[3, 3.4], [6, 2.4]] as const) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + r; p.splash(Math.cos(a) * r, p.top(Math.cos(a) * r, Math.sin(a) * r), Math.sin(a) * r, k * rnd(0.7, 1.1), 0.95 + i * 0.03) }
    p.gr.put('nut', 0, y, 0, { ink: 'ngoc', r1: 7, life: 3, after: 0.95, p: [11, 0.22] })
    p.smoke(10, 'khoiDen', 0, y + 1, 0, 5, 2, 1.7, 2.2, 1)
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; p.sp.stamp('sang', 'hon', 'ma').at(Math.cos(a) * 4.5, y, Math.sin(a) * 4.5).vel(0, 2.2, 0).drag(0.4).sway(0.5).size(0.5, 1.5).life(rnd(2.2, 3.2), 0.4).after(1.1 + i * 0.07).put() }
  }

  update(dt: number, s: GameState) {
    this.front(dt); this.sheets(dt)
    if (this.feast > 0) { if (s.phase === 'thang') this.festival(dt); else this.feast = 0 }
  }
  clear() { this.ebb = this.feast = this.owed = this.runs = 0 }
}
