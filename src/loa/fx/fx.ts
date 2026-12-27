/**
 * All effects of Loa Thành, behind one door. The view hands every event to `on` and calls `update` once a frame before the
 * stage renders; nothing else is needed. Every pool, shader and model is made in the constructor.
 *
 *   press.ts   pools, the purse of prints, common moves      war.ts    shots, blows, deaths, the three generals
 *   volley.ts  what flies                                    home.ts   gathering, building, people
 *   veil.ts    sweeps, pillars, waves, shells                skill.ts  the twelve moves in six dresses
 *   zones.ts   what lies on the ground                       day.ts    the hours, the air, the weather
 *   dust.ts    dust, smoke and mist in the light of the hour props.ts  stakes, elephants, herd boys, boulders
 */
import type { Stage } from '../../render/stage.ts'
import { pix } from '../../fx/pool.ts'
import { Hoofs } from '../../fx/village.ts'
import { BOSS_ACT, FOE } from '../core/data.ts'
import { HERO } from '../core/heroes.ts'
import type { Ev, HeroId, Mate, World } from '../core/types.ts'
import type { FxApi } from '../view/types.ts'
import { DRESS, LoaPress, clamp, type Dress } from './press.ts'
import { Props } from './props.ts'
import { Day, turn } from './day.ts'
import { Fields, cast } from './skill.ts'
import * as war from './war.ts'
import * as home from './home.ts'

/** colour of a blow that is about to land */
const ALARM = [1.4, 0.3, 0.14] as const, ALARM_COLD = [0.5, 1.15, 1] as const

export class LoaFx implements FxApi {
  /** where the counters of the page are, as shares of the picture from the top left: coins and goods fly there */
  purse = { x: 0.12, y: 0.05 }
  /** the figures that jump off whoever he hits */
  numbers = true
  readonly props: Props
  private p: LoaPress
  private day: Day
  private fields: Fields
  private hoofs: Hoofs
  private w: World | null = null
  /** the ring of reach, while `r` is above 0 */
  private ring = { x: 0, z: 0, r: 0, ok: true, since: 0 }
  private left = false
  private horse = false
  private rider = { x: 0, z: 0, dash: 0 }
  /** where the sky has been called down: by whom, the place, until when */
  private rains = Array.from({ length: 3 }, () => ({ id: -1, x: 0, z: 0, r: 7, till: 0 }))

  constructor(private stage: Stage, ground: (x: number, z: number) => number) {
    this.p = new LoaPress(stage, ground)
    this.props = new Props(stage)
    this.day = new Day(this.p); this.fields = new Fields(this.p, this.props); this.hoofs = new Hoofs(this.p)
  }

  get shake() { return this.p.shake }
  set shake(v: number) { this.p.shake = v }
  get quality() { return this.p.quality }
  set quality(v: number) { this.p.quality = v }

  private mate(id: HeroId): Mate | undefined { return this.w?.s.mates.find(m => m.id === id) }
  /** somebody's place and colours */
  private who(id: HeroId | 'self', f: (x: number, z: number, d: Dress, self: boolean) => void) {
    if (id === 'self') { f(this.p.sp.hero.x, this.p.sp.hero.z, DRESS.vang, true); return }
    const m = this.mate(id)
    if (m) f(m.x, m.z, DRESS[HERO[id].skill.look], false)
  }

  on(e: Ev) {
    const p = this.p, s = this.w?.s
    switch (e.t) {
      case 'ban': if (e.kind === 'da' || e.kind === 'daGiac') this.props.toss(p.now, e.x, e.y, e.z, e.tx, e.ty, e.tz, e.dur); return war.shot(p, e)
      case 'phunLua': return war.lance(p, e)
      case 'trung': return war.hit(p, e)
      case 'chem': if (e.who === 'self') this.left = !this.left; return war.swing(p, e, s?.self.weapon ?? 'riu', e.who === 'self' ? this.left : Math.random() < 0.5)
      case 'chet': return war.die(p, e, s?.phase === 'rangDong')
      case 'xacDay': return war.rise(p, e)
      case 'bossDen': return war.arrive(p, e)
      case 'bossDon':
        if (e.act === 'muaTen') { const q = this.rains[(this.rains[0].till < this.rains[1].till ? 0 : 1)], a = BOSS_ACT[e.kind].muaTen; q.id = -1; q.x = e.x; q.z = e.z; q.r = a?.r ?? 7; q.till = p.now + (a ? a.dur - a.hit : 1.5) + 0.5 }
        return war.blow(p, e)
      case 'chieu': return cast(p, e)

      case 'xacGom': return home.pickUp(p, e)
      case 'xacThieu': return home.pyre(p, e)
      case 'roi': return home.loot(p, e)
      case 'gat': return home.gather(p, e)
      case 'cung': return home.tooSoft(p, e)
      case 'gop': return home.deliver(p, e)
      case 'xay': return home.build(p, e)
      case 'thao': return home.takeDown(p, e)
      case 'sua': return home.mend(p, e)
      case 'danhNha': return home.struck(p, e)
      case 'sapNha': return home.collapse(p, e)
      case 'thuLua': return home.harvest(p, e)
      case 'dau': return home.hurt(p, e)
      case 'nga': return home.down(p)
      case 'dayLai': return home.rise(p)
      case 'lan': this.horse = e.horse; return home.dodge(p, e)
      case 'lenCap': return this.who(e.who, (x, z, d, self) => home.levelUp(p, x, z, d, self))
      case 'hoc': return this.who(e.who, (x, z, d) => home.learnt(p, x, z, d))
      case 'gap': return this.who(e.hero, (x, z, d) => home.met(p, x, z, d))
      case 'theo': return this.who(e.hero, (x, z, d) => home.joined(p, x, z, d))
      case 'ngaTuong': return home.mateDown(p, e.x, e.z, DRESS[HERO[e.hero].skill.look])
      case 'dungCu': return home.armed(p, false)
      case 'vuKhi': return home.armed(p, true)
      case 'thuyen': return home.landing(p, e)
      case 'len': { const y = p.top(e.x, e.z); if (e.what === 'thuyen') p.splash(e.x, y, e.z, 1.8); else p.dust(5, e.x, y, e.z, 0.5, 2.2, 0.5, 0.6); return }
      case 'sam': return home.armed(p, false)
      case 'linhMoi': p.dust(6, e.x, p.top(e.x, e.z), e.z, 0.5, 2, 0.6, 0.6); return
      case 'linhNga': p.dust(4, e.x, p.top(e.x, e.z), e.z, 0.5, 1.6, 0.4, 0.6); return
      case 'linhChua': { const y = p.top(e.x, e.z); for (let i = 0; i < 3; i++) p.sp.stamp('sang', 'sao', 'ngoc').at(e.x + Math.random() - 0.5, y + 0.8 + i * 0.35, e.z + Math.random() - 0.5).vel(0, 1.1, 0).size(0.2, 0.42).life(0.5, 0.4).put(); return }
      case 'dot': { const g = this.w?.land.gates.find(q => q.id === e.gate); if (g) home.march(p, g.x, g.z, g.yaw, e.n); return }
      case 'tuVa': return home.horn(p)
      case 'pha': return turn(p, e)
      case 'tran': if (e.what === 'thoat') return; return turn(p, { t: 'pha', phase: e.what === 'den' ? 'giac' : e.what === 'mat' ? 'thua' : 'thang', day: 0 })
      case 'tin': case 'thue': return
      // the number by the bar tells it; the world has shown the kill already
      case 'kn': return
      // said, refused, unlocked: words and buttons speak of these, the world stays still
      case 'noi': case 'khong': case 'moKhoa': return
    }
  }

  /** dust under hoofs, white water before the bow and behind the oar */
  private gait(dt: number, w: World) {
    const p = this.p, s = w.s, h = s.self
    if (h.mount && h.speed > 3 && (this.gaitT -= dt) <= 0) {
      const sn = Math.sin(h.face), cs = Math.cos(h.face), wide = Math.random() - 0.5
      if (h.mount === 'thuyen') {
        const k = h.speed / 16; this.gaitT = 0.09 / (0.5 + k)
        for (const o of [1, -1]) { const back = Math.random() * 5.5, x = h.x + sn * (5 - back) + cs * o * (0.5 + back * 0.1), z = h.z + cs * (5 - back) - sn * o * (0.5 + back * 0.1); p.puff('bot', x, p.top(h.x, h.z) - 0.1, z, cs * o * (0.6 + 1.4 * k), 0.12, -sn * o * (0.6 + 1.4 * k), 0.2, 0.55 + 0.5 * k, 0.7, 0, 1.6) }
        // the wake: foam that stays behind and spreads
        for (let i = 0; i < 2; i++) { const o = Math.random() - 0.5; p.puff('bot', h.x - sn * (2.2 + Math.random()) + cs * o, p.top(h.x, h.z) - 0.45, h.z - cs * (2.2 + Math.random()) - sn * o, cs * o * 1.6, 0, -sn * o * 1.6, 0.25, 0.45 + 0.4 * k, 0.8 + 0.5 * k, 0, 1.4, -0.1, 0, 0.42) }
      } else {
        this.gaitT = 1.1 / h.speed
        if (p.wet(h.x, h.z)) p.splash(h.x - sn * 0.6 + cs * wide, p.top(h.x, h.z), h.z - cs * 0.6 - sn * wide, 0.8); else p.dust(1, h.x - sn * 1.1 + cs * wide, p.top(h.x, h.z), h.z - cs * 1.1 - sn * wide, 0.2, 1, 0.42, 0.7)
      }
    }
  }
  private gaitT = 0

  range(q: { x: number; z: number; r: number; ok: boolean } | null) {
    const o = this.ring
    if (!q) { o.r = 0; this.p.gr.drop(1); return }
    if (!o.r) o.since = this.p.now
    o.x = q.x; o.z = q.z; o.r = q.r; o.ok = q.ok
  }

  update(dt: number, w: World, at: { x: number; z: number; r: number }) {
    const p = this.p, cam = this.stage.camera, h = w.s.self
    if (this.w !== w) { this.w = w; this.fields.clear(); for (const q of this.rains) q.till = 0 }
    pix.value = 2 * Math.tan((cam.fov * Math.PI) / 360) * (this.stage.fxU.uPx.value.y as number)
    p.look.x = at.x; p.look.z = at.z; p.look.r = Math.max(14, at.r)
    p.sp.hero.set(h.x, Math.max(h.y, p.top(h.x, h.z) - 1) + 1.3, h.z)
    this.aimPurse()
    p.open(dt, w); this.props.begin()
    this.warn(w, dt)
    this.fields.update(dt, w)
    war.RAYS.draw(p)
    this.day.update(dt, w)
    const r = this.rider; r.x = h.x; r.z = h.z; r.dash = this.horse ? h.dash : 0
    this.hoofs.update(r)
    this.gait(dt, w)
    if (h.dash <= 0) this.horse = false
    const o = this.ring
    if (o.r > 0) {
      const y = p.top(o.x, o.z)
      p.gr.hold(1, 'tam', o.x, y, o.z, { ink: o.ok ? 'vang' : 'mau', r1: o.r, turn: 0.06, p: [o.ok ? 1 : 0] }, o.since)
      p.zones.put('mua', o.x, y, o.z, o.r, 0, 0.5 * clamp((p.now - o.since) * 6), o.ok ? war.GOLD : ALARM)
    }
    this.props.fly(p.now); this.props.end()
    p.update()
    p.num.mesh.visible &&= this.numbers
  }

  /** the point in the world that lies under the counters, not too near the eye */
  private aimPurse() {
    const c = this.stage.camera, m = c.matrixWorld.elements, t = Math.tan((c.fov * Math.PI) / 360), k = Math.hypot(m[12] - this.p.look.x, m[13], m[14] - this.p.look.z) * 0.8, u = (this.purse.x * 2 - 1) * t * c.aspect * k, v = (1 - this.purse.y * 2) * t * k
    this.p.sp.drum.set(m[12] + m[0] * u + m[4] * v - m[8] * k, m[13] + m[1] * u + m[5] * v - m[9] * k, m[14] + m[2] * u + m[6] * v - m[10] * k)
  }

  /** A great blow is shown on the ground before it lands, from the moment he draws back. */
  private warn(w: World, dt: number) {
    const p = this.p, f = w.s.foes
    for (const c of w.s.chiefs) {
      if (!c.act) continue
      const a = BOSS_ACT[c.kind]?.[c.act], i = w.army.row(c.id)
      if (!a || i < 0) continue
      const x = f.x[i], z = f.z[i], k = clamp(c.actT / a.hit), show = clamp(c.actT * 8) * (c.actT <= a.hit ? 1 : 0), yaw = Math.atan2(c.dx, c.dz)
      if (c.actT > a.hit) {
        // on the run: he ploughs a furrow
        if (c.act === 'lao' && c.actT < a.hit + 0.36) { p.dust(p.due(70, dt), x, p.top(x, z), z, 0.8, 4, 1.2, 1.1); p.veil.hold('mui', x + c.dx * 1.4, p.top(x, z), z + c.dz * 1.4, yaw, ALARM, 0.8, a.r, 3.4, 3, 1) }
        continue
      }
      switch (c.act) {
        case 'quay': p.zones.put('nguy', x, p.top(x, z), z, a.r, k, show, ALARM, 0, 1, 0, c.id % 7); break
        case 'bua': { const cx = x + c.dx * a.r * 0.5, cz = z + c.dz * a.r * 0.5; p.zones.put('nguy', cx, p.top(cx, cz), cz, a.r, k, show, ALARM, 0, 1, 0, c.id % 7); break }
        case 'lao': p.zones.put('lan', x, p.top(x, z), z, a.r, k, show, ALARM, c.dx, c.dz, a.len + FOE[c.kind].r, c.id % 7); break
        case 'thet': p.zones.put('khieu', x, p.top(x, z), z, a.r * (0.35 + 0.3 * (1 - k)), 0, show * 0.8, ALARM); break
        case 'muaTen': {
          // the rules keep the spot to themselves, but it is where one of ours stood when he raised his hand
          const q = this.rains[2]
          if (q.id !== c.id || c.actT < 0.1) { q.id = c.id; this.target(w, x, z, c.dx, c.dz, q) }
          p.zones.put('nguy', q.x, p.top(q.x, q.z), q.z, a.r, k, show, ALARM_COLD, 0, 1, 0, c.id % 7)
        }
      }
    }
    for (let j = 0; j < 2; j++) { const q = this.rains[j]; if (q.till > p.now) p.zones.put('nguy', q.x, p.top(q.x, q.z), q.z, q.r, 1, clamp((q.till - p.now) * 3) * 0.75, ALARM_COLD) }
  }
  /** which of ours he points at */
  private target(w: World, x: number, z: number, dx: number, dz: number, out: { x: number; z: number }) {
    let best = -2
    const look = (mx: number, mz: number) => { const ex = mx - x, ez = mz - z, d = Math.hypot(ex, ez) || 1, k = (ex * dx + ez * dz) / d - d * 0.004; if (k > best) { best = k; out.x = mx; out.z = mz } }
    out.x = x + dx * 12; out.z = z + dz * 12
    if (w.s.self.down <= 0) look(w.s.self.x, w.s.self.z)
    for (const m of w.s.mates) if (m.state === 'theo' && m.hp > 0) look(m.x, m.z)
  }

  clear() {
    this.p.clear(); this.fields.clear(); this.day.clear(); this.hoofs.clear(); war.RAYS.clear()
    this.props.clear()
    this.ring.r = 0; this.horse = false; this.w = null
    for (const q of this.rains) { q.id = -1; q.till = 0 }
  }
}
