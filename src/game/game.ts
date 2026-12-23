/** Ties the rules, the picture, the sound and the interface together, and is the interface's host. */
import type { BuildKind, Commands, EnemyKind, SimEvent, SpellKind } from '../core/types.ts'
import { BUILD } from '../core/data.ts'
import { clamp, damp } from '../core/math.ts'
import { Sim } from '../sim/sim.ts'
import { Bot } from '../sim/bot.ts'
import { NIGHTS } from '../sim/nights.ts'
import { GIFTS, chipIn, villageAt } from '../sim/village.ts'
import { View } from '../view/view.ts'
import { Pace } from './pace.ts'
import { Ui } from '../ui/index.ts'
import { POEM_END } from '../ui/poem.ts'
import { Sound } from '../audio/index.ts'
import type { Near, Plan, Screen, Settings, Stats, UiHost } from '../ui/host.ts'
import { Input } from './input.ts'
import { Film } from './film.ts'
import { Guide } from './guide.ts'
import { store } from './store.ts'

interface Saved { night: number; endless: boolean; text: string }

export class Game implements UiHost {
  settings: Settings = { music: 0.7, sfx: 0.85, quality: 'auto', fps: false, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, ...store.get<Partial<Settings>>('cai-dat') }
  sim: Sim
  readonly view: View
  readonly ui: Ui
  readonly sound = new Sound()
  private input: Input
  private guide: Guide
  /** keeps the picture as fine as this machine can draw it in time */
  readonly pacer: Pace
  private now: Screen = 'mo'
  /** the game as it stood this morning, for another try at the same night */
  private morning: Saved | null = null
  /** times the village has chipped in for this night */
  private gifts = 0
  private last = 0
  /** real time since the last picture, ms */
  private gap = 16
  /** what is being placed, and the building whose board is open with the spot it was opened from */
  private plans: Plan | null = null
  private house = { tile: -1, x: 0, z: 0, t: 0 }
  /** seconds of slow motion left */
  private slow = 0
  /** a held breath of a few hundredths when his own blow counts */
  private stop = 0
  private pace = 1
  private endT = -1
  private skip = 0

  constructor(canvas: HTMLCanvasElement, root: HTMLElement) {
    this.sim = villageAt(4, 7)
    this.view = new View(canvas, this.sim)
    this.view.plan.ok = tile => this.allowed(tile)
    // a telephone starts a little coarser and works its way up
    this.pacer = new Pace(q => this.view.setQuality(q), matchMedia('(pointer: coarse)').matches ? 2 : 0)
    this.ui = new Ui(root, this)
    this.input = new Input(canvas, this.view, {
      tap: tile => this.tap(tile),
      use: () => this.use(),
      cancel: () => { const on = !!this.plans; this.plan(null); return on },
      beat: () => { this.sim.strike() },
      wake: () => this.sound.unlock(),
      touch: on => { this.ui.touch(on); this.guide.setTouch(on) },
    })
    this.guide = this.newGuide()
    this.applySettings()
    this.show('mo')
    this.view.setShot('tua', true)
    addEventListener('resize', () => this.view.resize())
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.now === 'choi') this.pause(true) })
    if (matchMedia('(pointer: coarse)').matches) { this.input.touching = true; this.ui.touch(true); this.guide.setTouch(true) }
  }

  // ---- games

  private newGuide() {
    const g = new Guide(this.sim, new Bot(this.sim), this.view.fx, { hint: h => this.ui.hint(h), tour: p => this.ui.tour(p), planning: () => this.plans, near: () => this.near() })
    g.setTouch(this.input.touching)
    return g
  }

  private play(sim: Sim, teach: boolean) {
    this.sim = sim
    this.view.reset(sim)
    this.input.drop()
    this.ui.hint(null); this.ui.tour(null)
    this.guide = this.newGuide()
    this.plans = null; this.house.tile = -1; this.endT = -1; this.slow = 0
    this.view.setShot(sim.s.finale ? 'dinhNui' : 'choi')
    this.show('choi')
    this.keep()
    if (teach) this.guide.begin()
    else if (sim.s.phase === 'ngay' && sim.s.dayLeft === Infinity) sim.s.dayLeft = sim.s.dayLength
    this.view.prepare()
  }

  /** A new game opens with the poem; anywhere else it starts at once. */
  start() {
    if (this.now !== 'mo') { this.begin(); return }
    this.verse = { wait: 0, own: false, t: 0 }
    this.sound.cue(0)
    this.view.prepare()
    this.film = new Film(this.sim, this.view)
    this.show('tho')
  }
  private film: Film | null = null
  private verse = { wait: 0, own: false, t: 0 }
  /** The lines follow the voice. Where no sound can be had they follow the clock instead. */
  private recite(dt: number) {
    const v = this.verse, heard = this.sound.poem()
    v.wait += dt
    if (heard >= 0) v.own = false
    else if (v.own) v.t += dt
    // worth waiting for if it is on its way; without any hope of sound the film starts at once
    else if (v.wait > (this.sound.coming ? 7 : 1.2)) v.own = true
    if (v.own) this.sound.cue(v.t)
    const t = heard >= 0 ? heard : v.own ? v.t : -1
    this.film?.update(t, dt); this.ui.poem(t, this.film?.mix, this.film?.flash)
    if (t > POEM_END) this.begin()
  }
  begin() { this.film = null; this.view.film = null; this.view.fx.numbers = true; this.play(villageAt(1, (Date.now() % 9973) + 1), true) }
  /** for the tools: straight into a later day */
  startAt(night: number) { this.play(villageAt(clamp(night, 1, NIGHTS), (Date.now() % 9973) + 1), night <= 1) }

  private read(): Saved | null { return store.get<Saved>('ban-luu') }
  saved() { const v = this.read(); return v ? { night: v.night, endless: v.endless } : null }
  resumeSaved() { const v = this.read(); if (v) this.restore(v) }
  /** The same night again from its morning. After a defeat the village chips in, so the wall gets lower each time. */
  retry() {
    if (!this.morning) return
    const gifts = this.gifts, help = this.sim.s.phase === 'thua' && gifts < GIFTS
    this.restore(this.morning, help ? chipIn : undefined)
    this.gifts = help ? gifts + 1 : gifts
    if (help) this.guide.gift()
  }
  private restore(v: Saved, change?: (sim: Sim) => void) {
    const sim = new Sim(1)
    try { sim.load(v.text) } catch { store.drop('ban-luu'); this.start(); return }
    change?.(sim)
    this.play(sim, false)
  }
  /** Remember this morning. The very first one is not worth a save slot. */
  private keep() {
    const s = this.sim.s
    if (s.phase !== 'ngay') return
    this.gifts = 0
    this.morning = { night: s.night, endless: s.endless, text: this.sim.save() }
    if (s.night > 1) store.set('ban-luu', this.morning)
  }

  goEndless() { this.sim.goEndless(); this.view.setShot('choi'); this.show('choi') }
  toTitle() {
    this.sim = villageAt(4, 7)
    this.view.reset(this.sim)
    this.guide.stop(); this.ui.hint(null); this.ui.tour(null); this.input.drop()
    this.guide = this.newGuide()
    this.view.setShot('tua', true)
    this.show('mo')
  }
  pause(on: boolean) {
    if (on ? this.now !== 'choi' : this.now !== 'dung') return
    this.input.drop()
    this.show(on ? 'dung' : 'choi')
  }
  private show(s: Screen) {
    this.now = s
    this.input.live = s === 'choi'
    this.ui.screen(s); this.sound.screen(s)
  }

  // ---- host

  get cmd(): Commands { return this.sim }
  applySettings() {
    const q = this.settings
    store.set('cai-dat', q)
    this.sound.volume(q.music, q.sfx)
    this.view.shakes = q.shake
    this.pacer.hold(q.quality === 'thap' ? 3 : q.quality === 'cao' ? 0 : this.pacer.level)
  }
  tile() { return this.sim.s.phase !== 'ngay' ? -1 : this.plans ? this.input.over() : this.house.tile }

  // ---- building: choose a thing, the ground shows where it may stand, press there

  aimed() {
    const p = this.input.spot()
    if (!p || this.sim.s.phase !== 'dem') return -1
    let best = -1, bd = 2
    for (const e of this.sim.s.enemies) { const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < bd) { bd = d; best = e.id } }
    return best
  }
  planning() { return this.plans }
  plan(p: Plan | null) {
    if (p === this.plans) return
    if (p && (this.sim.s.phase !== 'ngay' || this.now !== 'choi')) return
    this.plans = p
    if (p) { this.house.tile = -1; this.sound.ui('chon') }
  }
  allowed(tile: number) { const p = this.plans; return !!p && tile >= 0 && (p === 'dat' ? this.sim.canRaise(tile) : this.sim.canStand(tile, p)) }
  placeHere() { const h = this.sim.s.hero; this.put(this.sim.tileAt(h.x, h.z)) }
  private put(tile: number) {
    const p = this.plans
    if (!p) return
    if (!this.allowed(tile)) { this.sim.refuse('oDo'); return }
    if (p === 'dat' ? this.sim.raise(tile) : this.sim.build(tile, p)) this.plans = null
  }
  opened() { return this.house.tile }
  open(tile: number) {
    const h = this.sim.s.hero
    if (tile >= 0 && !this.sim.buildingOn(tile)) tile = -1
    if (tile >= 0) this.sound.ui('mo')
    this.house = { tile, x: h.x, z: h.z, t: performance.now() }
  }
  private tap(tile: number) {
    if (this.sim.s.phase !== 'ngay' || tile < 0) return
    if (this.plans) { this.put(tile); return }
    if (this.sim.buildingOn(tile)) { this.plans = null; this.open(tile); return }
    this.house.tile = -1
    const n = this.sim.within()
    if (n >= 0 && this.sim.s.nodes[n].tile === tile) this.sim.harvest()
  }

  /** What E would do here. Nothing is offered while the hands are busy. */
  near(): Near | null {
    const { sim } = this, s = sim.s, h = s.hero
    if (s.phase !== 'ngay' || this.now !== 'choi' || this.plans || sim.task >= 0 || h.dash > 0) return null
    const n = s.nodes[sim.within()]
    if (n) return { kind: n.kind, say: { tre: 'Chặt tre', da: 'Đẽo đá', dong: 'Đào đồng' }[n.kind], x: n.x, y: sim.groundY(n.tile) + 3.4, z: n.z }
    const b = sim.buildingOn(sim.tileAt(h.x, h.z))
    if (b && this.house.tile !== b.tile) return { kind: 'nha', say: `${b.ruined ? 'Dựng lại' : b.level < 3 ? 'Nâng cấp' : 'Xem'} ${BUILD[b.kind].name.toLowerCase()}`, x: b.x, y: sim.groundY(b.tile) + 4.6, z: b.z }
    return null
  }
  use() {
    if (!this.input.live) return
    // the same key again takes the offer, but not within a slip of the finger
    if (this.house.tile >= 0) { if (performance.now() - this.house.t > 250) this.ui.main(); return }
    const q = this.near()
    if (!q) return
    if (q.kind === 'nha') this.open(this.sim.tileAt(this.sim.s.hero.x, this.sim.s.hero.z)); else this.sim.harvest()
  }
  tourNext() { this.guide.next() }
  tourSkip() { this.guide.skip() }
  stats(): Stats {
    const s = this.sim.s
    return { nights: s.phase === 'thang' ? s.night : s.night - 1, killed: s.killed, built: this.sim.built, impaled: this.sim.impaled, time: s.time }
  }
  stick(x: number, y: number) { this.input.setStick(x, y) }
  dash() { if (this.input.live) this.input.dash() }
  spell(k: SpellKind, ph: 'down' | 'move' | 'up' | 'cancel', dx: number, dy: number) { this.input.spell(k, ph, dx, dy) }
  night() { return this.view.night }
  get fps() { return this.pacer.fps }
  project(x: number, y: number, z: number) { return this.view.project(x, y, z) }

  // ---- time

  private on(e: SimEvent) {
    const s = this.sim.s
    if (e.t === 'pha') {
      if (e.phase === 'ngay') { this.keep(); this.view.prepare(); this.view.setShot('choi') }
      else if (e.phase === 'hoangHon') { this.plans = null; this.house.tile = -1 }
      else if (e.phase === 'dem' && s.finale) this.view.setShot('dinhNui')
      else if (e.phase === 'rangDong') { if (s.finale) this.view.setShot('thang') }
      else if (e.phase === 'thang') { this.endT = 1.2; store.drop('ban-luu') }
      else if (e.phase === 'thua') { this.view.setShot('thua'); this.endT = 3.4; this.slow = 1.2 }
    } else if (e.t === 'chet' && e.boss) this.slow = 1.5
    else if ((e.t === 'chet' && e.mine) || (e.t === 'trung' && e.mine && (e.crit || e.kind === 'sung'))) this.stop = Math.max(this.stop, e.t === 'chet' ? 0.05 : 0.035)
    else if (e.t === 'bossDen') this.slow = Math.max(this.slow, 1.5)
    else if (e.t === 'trung' && e.kind === 'sao') this.slow = Math.max(this.slow, 0.16)
  }

  /** One frame, dt in seconds of real time. */
  frame(dt: number) {
    const { sim, view } = this, s = sim.s, paused = this.now === 'dung'
    this.input.update()
    if (this.now === 'tho') this.recite(dt)
    if (this.sim !== sim) return // the film ended in this very frame
    this.slow = Math.max(0, this.slow - dt)
    this.pace = damp(this.pace, this.slow > 0 ? 0.3 : 1, this.slow > 0 ? 30 : 5, dt)
    const held = this.stop > 0
    this.stop = Math.max(0, this.stop - dt)
    // while the light of the tour is on something at night the fight all but stops
    const t = paused ? 0 : dt * this.pace * (this.guide.still ? 0.03 : 1) * (this.film?.pace ?? 1) * (held ? 0.12 : 1)
    if (t > 0) {
      const n = Math.ceil(t * 50)
      for (let i = 0; i < n; i++) sim.step(t / n)
    }
    for (const e of sim.drain()) {
      if (this.now === 'mo') continue
      if (this.now === 'tho') { view.on(e); this.sound.on(e); continue }
      view.on(e); this.on(e); this.ui.on(e); this.sound.on(e); this.guide.on(e)
    }
    if (this.endT > 0 && (this.endT -= dt) <= 0) this.show(s.phase === 'thang' ? 'thang' : 'thua')
    if (this.now === 'choi') this.guide.update(dt, s)

    // the board closes when its building is gone or the hero has walked away from it
    const o = this.house
    if (o.tile >= 0 && (!sim.buildingOn(o.tile) || Math.hypot(s.hero.x - o.x, s.hero.z - o.z) > 5)) o.tile = -1
    view.selected = o.tile; view.focus = this.guide.look
    view.plan.kind = this.plans; view.plan.tide = this.guide.onTide; view.plan.over = this.plans ? this.input.over() : -1
    // a paused picture does not need sixty frames a second
    if (!paused || this.skip++ % 6 === 0) view.update(t, this.guide.still ? dt : t)
    if (this.film?.melts) this.ui.hold(view.stage.renderer.domElement)
    this.ui.update(s, dt)
    this.sound.update(dt, s, view.rig)
    this.pacer.tick(this.gap, this.settings.quality === 'auto' && !paused && !document.hidden)
  }

  /** Everything that takes time is done here, behind the waiting drum, so that nothing has to be made while somebody is playing. */
  async ready(breathe: () => Promise<unknown>, period: number) {
    this.pacer.period = period
    this.sound.prepare()
    for (const _ of this.view.build()) await breathe()
    this.ui.warm()
    await breathe()
    await this.view.stage.warm()
    await this.rehearse()
  }

  /**
   * A few moments of film, day, dusk and night, played behind the waiting drum. The browser gets its own drawing of the
   * interface ready the first time it sees a thing, and stands still while it does; better here than in the first fight.
   */
  private async rehearse() {
    const until = performance.now() + 3500
    const run = async (n: number, dt: number) => {
      for (let i = 0; i < n && performance.now() < until; i++) {
        this.frame(dt)
        await new Promise<void>(r => { requestAnimationFrame(() => r()); setTimeout(r, 120) })
      }
    }
    store.deaf = true
    try {
      await run(1, 0.02)
      this.start(); this.verse = { wait: 9, own: true, t: 5 }; await run(2, 0.02)
      // long enough for the light of the tour to come on
      this.begin(); await run(2, 0.05); await run(28, 0.1)
      this.plan('choiNo'); await run(2, 0.05); this.plan(null)
      this.sim.strike(); await run(24, 0.1)
      while (this.sim.s.phase === 'hoangHon') this.sim.step(0.1)
      await run(4, 0.1)
      this.pause(true); await run(1, 0.02)
    } finally { this.toTitle(); store.deaf = false }
  }

  run() {
    this.sound.greet()
    const loop = (now: number) => {
      requestAnimationFrame(loop)
      const dt = this.last ? clamp((now - this.last) / 1000, 0, 0.1) : 0.016
      this.gap = this.last ? now - this.last : 16
      this.last = now
      this.frame(dt)
    }
    requestAnimationFrame(loop)
  }
  get screen() { return this.now }
}
