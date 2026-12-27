/** Ties the rules, the picture, the sound and the interface of Loa Thành together, and is the interface's host. */
import { atWar } from './core/life.ts'
import { HomeShelf, newId, type WorldInfo, type WorldStore } from './worlds.ts'
import { Cloud, CloudError } from './net/cloud.ts'
import { PLACE } from './net/place.ts'
import { Shut, SkyShelf } from './net/sky.ts'
import { STEP, WORK, heart } from './core/data.ts'
import { CELL, HEROES, N, RES, isBoss, type Commands, type Ev, type HeroId, type Host, type Level, type Near, type Plan, type Screen, type Settings, type State, type WorkKind, type World } from './core/types.ts'
import { clamp, damp } from '../core/math.ts'
import { Sim } from './sim/sim.ts'
import { cellLine } from './sim/town.ts'
import { View } from './view/view.ts'
import { LoaUi } from './ui/index.ts'
import { GROUPS } from './ui/tray.ts'
import { LoaSound } from './audio.ts'
import { Pace } from '../game/pace.ts'
import { Input, type Spot } from './input.ts'
import { Guide } from './guide.ts'
import { store } from './store.ts'
import { Coop } from './net/coop.ts'
import { Far } from './net/far.ts'
import { seen } from './net/wire.ts'
import { PLACES } from './core/viet.ts'
import { sampleCity } from './city.ts'
import { Drill } from './drill.ts'

interface Saved { day: number; text: string; at?: number }
type Turn = 0 | 1 | 2 | 3

/** rules worked out in one frame at most; whatever is still owed after that is let go, so a slow machine plays slower and never gets stuck */
const MOST = 4
/** how far one can stand from a building whose board was opened, and from a general one talks to */
const AWAY = 7, HEAR = 9
/** seconds between two held breaths, or a crowd that falls at once would stop the clock */
const BREATHE = 0.3
/** foes nearer than this to the chieftain: a press of the button is a blow, not a question; and nearer than that nobody picks up sticks */
const ALARM = 20, CLOSE = 9
/** nobody plays while these are up */
const STILL: Screen[] = ['banDo', 'cay', 'tuong', 'sach', 'dung']

// ------------------------------------------------------------------ the game

export class Game implements Host {
  settings: Settings = { music: 0.7, sfx: 0.85, quality: 'auto', fps: false, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, ...store.get<Partial<Settings>>('cai-dat') }
  sim: Sim
  readonly view: View
  readonly ui: LoaUi
  readonly sound = new LoaSound()
  readonly input: Input
  guide: Guide
  /** keeps the picture as fine as this machine can draw it in time */
  readonly pacer: Pace
  /** and the rules within their time, however many are on the field */
  readonly drill = new Drill()
  private now: Screen = 'mo'
  /** the game as it stood this morning, for another try at the same day */
  private morning: Saved | null = null
  private last = 0
  /** real time since the last picture, ms */
  private gap = 16
  /** time the rules still owe */
  private owed = 0
  /** what is being placed; the finger on a touch screen has chosen a spot for it; it is time to look again whether it fits */
  private plans: Plan | null = null
  private fixed = false
  private planKey = ''
  private planT = 0
  /** the building whose board is open and where he stood when it was opened; the general he talks to */
  private house = { id: -1, x: 0, z: 0 }
  private guest: HeroId | null = null
  /** seconds of slow motion left */
  private slow = 0
  /** a held breath of a few hundredths when his own blow counts, and how long until the next may be held */
  private stop = 0
  private stopT = 0
  private pace = 1
  private endT = -1
  private end: Screen = 'thua'
  private skip = 0
  private phone = matchMedia('(pointer: coarse)').matches
  /** a friend plays along */
  private coop = new Coop({
    play: sim => this.play(sim),
    wait: () => { if (this.sim instanceof Far) this.title() },
    home: () => { if (this.sim instanceof Far) this.title(); this.ui.askFriend() },
    again: () => { if (this.sim.s.phase === 'thua') this.retry() },
    tell: v => this.ui.tell(v),
  })

  constructor(canvas: HTMLCanvasElement, root: HTMLElement) {
    this.sim = sampleCity()
    this.view = new View(canvas, this.sim.w)
    // a telephone starts a little coarser and works its way up
    this.pacer = new Pace(q => this.view.setQuality(q), this.phone ? 2 : 0)
    // a key opens the sound too, whoever takes it afterwards: so this one listens first
    addEventListener('keydown', () => this.sound.unlock(), true)
    this.ui = new LoaUi(root, this, k => this.sound.ui(k))
    this.input = new Input(canvas, this.view, {
      wake: () => this.sound.unlock(),
      touch: on => this.feel(on),
      press: (at, shift) => this.press(at, shift),
      drag: at => this.drag(at),
      lift: (at, shift) => this.lift(at, shift),
      cancel: () => this.cancel(),
      use: again => (again ? this.goOn() : this.use()),
      turn: () => { const on = !!this.plans; this.turn(); return on },
      dash: (x, z) => { this.sim.dash(x, z) },
      cast: (k, x, z) => { this.sim.cast(k, x, z) },
      best: (k, out) => this.best(k, out),
      self: () => this.sim.s.self,
    })
    this.guide = this.newGuide()
    this.applySettings()
    if (this.phone) { this.input.touching = true; this.feel(true) }
    this.settle()
    this.show('mo')
    this.view.setShot('tua', true)
    addEventListener('resize', () => this.view.resize())
    void this.look().then(() => this.arrive())
    addEventListener('pagehide', () => { this.put(); void this.sky?.leave(true) })
    document.addEventListener('visibilitychange', () => {
      if (this.coop.together) return
      if (document.hidden && this.now === 'choi') this.show('dung')
      // whoever goes away with everything put away leaves his seat to others; in the middle of a fight he keeps it as long as he can
      if (!this.world || !this.sky) return
      if (!document.hidden) void this.sky.wake(this.world.id); else if (this.put()) void this.sky.leave()
    })
  }

  // ---- games

  private newGuide() {
    const g = new Guide(this.sim.w, { hint: h => this.ui.hint(h), plan: () => this.plans, opened: () => this.house.id, near: () => this.near(), card: k => this.card(k) })
    g.setTouch(this.input.touching)
    return g
  }
  /** The key under which the tray has a card: it numbers what is open, in its own order, and in groups once there is much of it. */
  private card(k: WorkKind) {
    const open = GROUPS.flatMap(g => g.kinds).filter(q => this.sim.s.open.includes(q)), i = open.indexOf(k)
    return i >= 0 && open.length <= 6 ? String(i + 1) : undefined
  }

  /** marks of the machine and not of the story: a finger plays, a telephone holds fewer */
  private settle() { const m = this.sim.s.marks; m.touch = this.input.touching ? 1 : 0; m.lite = this.phone ? 1 : 0 }
  private feel(on: boolean) { this.touching = on; this.settle(); this.guide.setTouch(on) }
  private touching = false

  private play(sim: Sim, world: WorldInfo | null = null) {
    this.sim = sim; this.world = world
    if (this.sky) this.sky.playing = world?.id ?? ''
    this.settle()
    this.view.reset(sim.w)
    this.input.drop()
    this.ui.hint(null)
    this.guide = this.newGuide()
    this.forget()
    this.view.setShot('choi', true)
    this.show('choi')
    if (world) this.put(); else if (!(sim instanceof Far)) this.keep()
    this.coop.table(sim)
    if (sim instanceof Far && (sim.s.phase === 'thua' || sim.s.phase === 'thang')) { this.view.setShot(sim.s.phase); this.end = sim.s.phase; this.endT = 1 }
    this.behind()
  }
  /** nothing in hand, no board open, no clock out of step */
  private forget() { this.plans = null; this.house.id = -1; this.guest = null; this.endT = -1; this.slow = this.stop = 0; this.pace = 1; this.owed = 0 }

  start() { if (this.later(() => this.start())) return; const sim = this.fresh ?? this.newLand(); this.fresh = null; this.play(sim) }
  /** a land for the next beginner, made while the title comes up: the first button then answers at once */
  private fresh: Sim | null = null
  private newLand() { return new Sim((Date.now() % 9973) + 1) }
  /** for the tools: straight into a later morning with a citadel to match, or into the first with bare hands */
  startAt(day: number, seed = 7) {
    if (day <= 1) { this.play(new Sim(seed)); return }
    const sim = sampleCity(day, seed)
    sim.s.left = sim.s.length = 150
    this.play(sim)
  }

  private read(): Saved | null { return store.get<Saved>('ban-luu') }
  /** the ten days lie beside the worlds; whichever was played last comes first */
  saved() { const v = this.read(), q = this.list[0]; return q && !(v && (v.at ?? 0) > q.at) ? { day: q.day, name: q.name } : v ? { day: v.day } : null }
  resume() {
    if (this.later(() => this.resume())) return
    const q = this.saved()
    if (q?.name !== undefined) this.worlds.enter(this.list[0].id); else { const v = this.read(); if (v) this.restore(v) }
  }

  // ---- worlds

  private sky = PLACE.url && PLACE.key ? new SkyShelf(new Cloud(PLACE, store), store, {
    turn: () => void this.look(),
    fork: (id, name) => { if (this.world?.id === id) { this.world.name = name; this.ui.ofWorld(`Có người đã chơi tiếp bản kia. Bản này là ${name}`) } },
    // With something not put away yet he plays on, and the next time it becomes a world of its own. With nothing he begins where the other has come to.
    lost: id => { if (this.world?.id === id && this.now === 'dung' && this.sim.s.time - this.putAt < 1) { this.title(); this.say('Thế giới này vừa được chơi tiếp ở máy khác') } },
  }) : null
  private shelf: WorldStore = this.sky ?? new HomeShelf()
  private list: WorldInfo[] = []
  private world: WorldInfo | null = null
  /** seconds until it is put away again; the hour of the world when it last was */
  private putT = 0; private putAt = -1
  /** counts up with every world asked for: an answer that comes when something else is wanted by now is let go */
  private asked = 0
  private say(note: string) { this.worlds.note = note; this.worlds.turn++ }
  /** by a link to a world, or just here */
  private arrive() {
    const code = location.hash.match(/^#the-gioi=([0-9a-z-]{10,12})$/i)?.[1]
    if (code) history.replaceState(null, '', location.pathname + location.search)
    if (code) this.worlds.join(code); else this.worlds.look()
  }
  readonly worlds: Host['worlds'] = {
    turn: 0, net: !!this.sky, note: '',
    all: () => this.list, story: () => { const v = this.read(); return v ? { day: v.day } : null }, here: () => this.world,
    make: (name, kind) => {
      if (kind === 'truyen') { this.start(); return }
      if (this.later(() => this.worlds.make(name, kind))) return
      const sim = new Sim(Math.floor(Math.random() * 1e6) + 1, undefined, kind)
      this.play(sim, { id: newId(), name, preset: kind, fire: 0, day: 1, hours: 0, at: Date.now() })
    },
    enter: id => {
      if (this.later(() => this.worlds.enter(id))) return
      if (id === 'truyen') { const v = this.read(); if (v) this.restore(v); return }
      const info = this.list.find(q => q.id === id)
      if (!info) return
      const n = ++this.asked, slow = setTimeout(() => { if (n === this.asked) this.say('Đang mở…') }, 700)
      this.shelf.load(id).finally(() => clearTimeout(slow)).then(async t => {
        await this.look()
        if (n !== this.asked || this.now !== 'mo') { void this.sky?.leave(); return }
        let sim: Sim
        // it stays where it is: only whoever made it takes a world away
        try { if (!t) throw new Error('nothing on the shelf'); sim = new Sim(1, t) } catch (err) { console.warn(err); void this.sky?.leave(); this.say('Không mở được thế giới này'); return }
        const { name, preset, fire, day, hours, at } = this.list.find(q => q.id === id) ?? info
        this.worlds.note = ''
        this.play(sim, { id, name, preset, fire, day, hours, at })
      }, err => { if (n === this.asked) this.say(err instanceof Shut && err.why === 'ban' ? 'Đang có người chơi thế giới này' : 'Chưa có mạng để mở thế giới này') })
    },
    look: () => { void this.sky?.refresh() },
    join: code => {
      if (!this.sky || this.later(() => this.worlds.join(code))) return
      const n = ++this.asked
      this.say('Đang tìm…')
      this.sky.enter(code).then(async id => { await this.look(); if (n === this.asked) { this.say(''); this.worlds.enter(id) } }, err => {
        const why = err instanceof CloudError ? err.why : 'khac'
        if (n === this.asked) this.say(why === 'khong-co' ? 'Không có thế giới nào mang mã này' : why === 'day' ? 'Thế giới này đủ người rồi' : 'Chưa có mạng, thử lại sau nhé')
      })
    },
    drop: id => { if (id === 'truyen') { store.drop('ban-luu'); this.worlds.turn++ } else this.shelf.drop(id).then(() => this.look()) },
  }
  private look() { return this.shelf.list().then(v => { this.list = v; this.worlds.turn++ }) }
  /** Puts the world away as it is. Not in the middle of a fight, nor while the dead walk: what is on the field is not kept. `now`: they have just been sighted and nobody is ashore yet; whoever leaves in the fight finds himself there again. */
  private put(now = false): boolean {
    const { s } = this.sim, w = this.world
    if (!w || !s.life || this.sim instanceof Far || (atWar(s) && !now) || s.phase === 'thua' || this.sim.w.army.raiders() > 0) return false
    this.putT = 60; this.putAt = s.time
    Object.assign(w, { fire: heart(s), day: s.day, hours: s.time / 3600, at: Date.now() })
    this.shelf.save({ ...w }, this.sim.save()).then(ok => { if (!ok) console.warn('the shelf is full'); this.look() })
    return true
  }

  retry() { if (this.sim instanceof Far) this.coop.beg(); else if (this.morning) this.restore(this.morning) }
  private restore(v: Saved) {
    let sim: Sim
    try { sim = new Sim(1, v.text) } catch (err) { console.warn(err); store.drop('ban-luu'); this.start(); return }
    this.play(sim)
  }
  /** Remember this morning. The very first one is not worth a save slot. */
  private keep() {
    const { s } = this.sim
    if (s.phase !== 'sang' || s.life) return
    this.morning = { day: s.day, text: this.sim.save(), at: Date.now() }
    if (s.day > 1) store.set('ban-luu', this.morning)
  }

  goEndless() { this.sim.w.days.goEndless(); this.view.setShot('choi'); this.show('choi') }
  toTitle() { this.put(); void this.sky?.leave(); this.coop.table(null); this.title() }
  private title() {
    this.sim = sampleCity(); this.world = null
    if (this.sky) this.sky.playing = ''
    this.settle()
    this.view.reset(this.sim.w)
    this.guide.stop(); this.input.drop(); this.ui.hint(null)
    this.guide = this.newGuide()
    this.forget()
    this.fresh ??= this.newLand()
    this.view.setShot('tua', true)
    this.show('mo')
  }
  get screen() { return this.now }
  set screen(s: Screen) { this.show(s) }
  show(s: Screen) {
    this.now = s
    this.input.live = s === 'choi'
    // keys that are still down stay down: he walks on when the page over the game closes
    if (s !== 'choi') { this.input.drop(); this.plans = null }
    this.ui.screen(s); this.sound.screen(s)
  }

  // ---- host

  get s(): State { return this.sim.s }
  get w(): World { return this.sim.w }
  get cmd(): Commands { return this.sim }
  get touch() { return this.input.touching }
  applySettings() {
    const q = this.settings
    store.set('cai-dat', q)
    this.sound.volume(q.music, q.sfx)
    this.view.shakes = q.shake
    this.pacer.hold(q.quality === 'thap' ? 3 : q.quality === 'cao' ? 0 : this.pacer.level)
  }
  stick(x: number, y: number) { this.input.setStick(x, y) }
  fire(on: boolean) { this.input.setFire(on) }
  skill(key: 0 | 1 | 2, ph: 'down' | 'move' | 'up' | 'cancel', dx: number, dy: number) { this.input.skill(key, ph, dx, dy) }
  dash() { if (this.input.live) this.input.dash() }
  night() { return this.view.night }
  get fps() { return this.pacer.fps }
  project(x: number, y: number, z: number) { return this.view.project(x, y, z) }

  // ---- a friend

  room() { const c = this.coop; return Object.assign(this.shown, c.view, { ...(this.wish ? { state: this.wish, guest: this.wish === 'vao' } : {}), turn: c.turn, able: Coop.able, invited: !!Coop.asked && c.view.state !== 'cung' }) }
  private shown = {} as ReturnType<Host['room']>
  invite() { if (this.later(() => { this.wish = ''; this.invite() }, false)) { this.wish = 'mo'; this.coop.turn++; return } this.coop.open(); this.behind() }
  enter() { if (this.later(() => { this.wish = ''; this.enter() }, false)) { this.wish = 'vao'; this.coop.turn++; return } this.coop.enter(Coop.asked) }
  /** a room asked for before everything was ready */
  private wish: '' | 'mo' | 'vao' = ''
  leave() { if (this.wish) { this.wish = ''; this.after = []; this.coop.turn++ } const far = this.sim instanceof Far; this.coop.close(); if (far) this.title() }

  /** While a friend is in the game it goes on even when this page is not looked at. A page out of sight gets no frames, but a worker still keeps time. */
  private clock: Worker | null = null
  private behind() {
    if (this.clock || this.coop.view.state === 'khong') return
    this.clock = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' })))
    this.clock.onmessage = () => {
      if (!document.hidden) return
      const now = performance.now(), dt = clamp((now - this.last) / 1000, 0, 0.5)
      this.last = now
      const i = this.sim.w.input
      i.mx = i.mz = 0; i.fire = false
      this.advance(this.coop.together ? dt : 0, dt, 16)
    }
  }

  // ---- building: choose a card, the ground shows where it may stand, press there. Walls and stakes are drawn as a line

  plan() { return this.plans }
  choose(k: WorkKind | null) {
    if (!k || this.now !== 'choi' || this.sim.s.self.down > 0) { this.plans = null; return }
    this.house.id = -1; this.guest = null
    // an outpost is large: it is thought of from a few steps farther off
    const p = this.ahead(k === 'don' ? 9 : 4)
    this.plans = { kind: k, turn: this.plans?.turn ?? 0, x: p.x, z: p.z, ok: false, from: null, n: 1 }
    this.fixed = false
    this.aimPlan(true)
  }
  turn() { const p = this.plans; if (p && !WORK[p.kind].line) { p.turn = ((p.turn + 1) & 3) as Turn; this.aimPlan(true) } }
  /** put it down where it stands, for the thumb's button */
  place() { if (this.plans) { this.aimPlan(true); this.lay(false) } }

  private front = { x: 0, z: 0 }
  /** the ground so far before the chieftain */
  private ahead(d: number) { const h = this.sim.s.self; this.front.x = h.x + Math.sin(h.face) * d; this.front.z = h.z + Math.cos(h.face) * d; return this.front }

  /** Where the plan stands now, and whether it may. Asked every frame, answered anew only when something has moved. */
  private aimPlan(now = false) {
    const p = this.plans, { w, s } = this.sim, g = w.grid
    if (!p) return
    const h = s.self, i = WORK[p.kind]
    if (this.input.pointing) this.set(p, this.input.spot)
    else {
      // a finger has put it somewhere; when he has walked off it comes along again, before him
      if (this.fixed && Math.hypot(p.x - h.x, p.z - h.z) > 26) this.fixed = false
      if (!this.fixed && !p.from) this.set(p, this.ahead(3 + Math.max(i.w, i.d)))
    }
    const key = `${p.x} ${p.z} ${p.turn} ${p.from ? p.from.x + ',' + p.from.z : ''}`
    if (!now && key === this.planKey && this.planT > 0) return
    this.planKey = key; this.planT = 0.25
    if (!i.line) { p.n = 1; p.ok = w.town.can(p.kind) && g.fits(p.kind, p.x, p.z, p.turn); return }
    let n = 0
    const a = p.from ?? p
    for (const c of cellLine(g.cx(a.x), g.cz(a.z), g.cx(p.x), g.cz(p.z))) {
      const old = g.at[c] >= 0 ? w.town.get(g.at[c]) : null
      // over what stands the same line lays the next level
      if (old ? old.kind === p.kind && old.level < i.cost.length : g.fits(p.kind, g.wx(c % N), g.wz((c / N) | 0), 0)) n++
    }
    p.n = n; p.ok = n > 0
  }
  private set(p: Plan, at: { x: number; z: number }) { const c = this.sim.w.grid.cover(p.kind, at.x, at.z, p.turn); p.x = c.x; p.z = c.z }
  private lay(more: boolean) {
    const p = this.plans
    if (!p) return
    if (WORK[p.kind].line) {
      const a = p.from ?? p
      p.from = null
      // the wall stays in hand: one side is hardly ever enough
      this.sim.line(p.kind, a.x, a.z, p.x, p.z)
      this.planT = 0
    } else if (this.sim.build(p.kind, p.x, p.z, p.turn)) { if (more && this.sim.w.town.can(p.kind)) this.planT = 0; else this.plans = null }
  }

  // ---- the left button and the finger on the world

  /** nobody of theirs within r of him */
  private calm(r = ALARM) { const { s, w } = this.sim, h = s.self; return s.foes.n === 0 || w.army.nearest(h.x, h.z, r) < 0 }
  private press(at: Spot, shift: boolean): boolean {
    const p = this.plans
    if (p) {
      this.set(p, at); this.fixed = true
      if (WORK[p.kind].line) { p.from = { x: p.x, z: p.z }; this.aimPlan(true) } else if (this.input.touching) this.aimPlan(true); else { this.aimPlan(true); this.lay(shift) }
      return true
    }
    const { s } = this.sim, h = s.self
    if (h.down > 0 || !this.calm()) return false
    if (at.mate) {
      const m = s.mates.find(q => q.id === at.mate)!, far = Math.hypot(m.x - h.x, m.z - h.z) > HEAR
      // our own hear him from anywhere, a stranger one has to walk up to
      if (far && m.state !== 'theo') this.sim.w.say({ t: 'khong', why: 'xa' }); else this.speak(at.mate)
      return true
    }
    if (at.work >= 0) { if (at.work === this.house.id) this.open(-1); else this.open(at.work); return true }
    if (this.house.id >= 0 || this.guest) { this.house.id = -1; this.guest = null; return true }
    return false
  }
  private drag(at: Spot) { const p = this.plans; if (p && (p.from || this.input.touching)) { this.set(p, at); this.fixed = true; this.aimPlan() } }
  private lift(at: Spot, shift: boolean) {
    const p = this.plans
    if (!p) return
    this.set(p, at)
    this.aimPlan(true)
    // under a finger one does not see where the line ends: there it waits for the button
    if (p.from && !this.input.touching) this.lay(shift)
  }
  private cancel() {
    const p = this.plans
    if (p?.from) { p.from = null; this.planT = 0; return true }
    if (p) { this.plans = null; this.sound.ui('dong'); return true }
    if (this.house.id >= 0 || this.guest) { this.house.id = -1; this.guest = null; this.sound.ui('dong'); return true }
    return false
  }

  // ---- boards and talks

  opened() { return this.house.id }
  open(id: number) {
    const h = this.sim.s.self
    if (id >= 0 && !this.sim.w.town.get(id)) id = -1
    if (id >= 0) { this.sound.ui('mo'); this.plans = null; this.guest = null }
    this.house = { id, x: h.x, z: h.z }
  }
  talking() { return this.guest }
  talk(h: HeroId | null) { this.guest = h; if (h) { this.house.id = -1; this.plans = null } }
  /** He turns to a general. A stranger says who he is, a friend a word in passing; what is given and promised is a matter of the answer (ui/talk.ts). */
  private speak(id: HeroId) {
    if (this.guest === id) return
    this.sound.ui('mo')
    this.talk(id)
    if (this.sim.w.band.mate(id).state !== 'gap') this.sim.w.band.talk(id)
  }

  /** What E would do here. Nothing is offered while the hands are full. */
  near(): Near | null {
    if (this.now !== 'choi' || this.plans) return null
    const n = this.sim.near()
    // in a fight nobody wants to look at a house, and the word for it would stand in the way
    if (n && (n.kind === 'nha' || n.kind === 'tuong' || n.kind === 'gom') && !this.calm(n.kind === 'gom' ? CLOSE : ALARM)) return null
    // the board of that house is open already, and so is the talk
    if (n && ((n.kind === 'nha' && n.id === this.house.id) || (n.kind === 'tuong' && n.hero === this.guest))) return null
    return n
  }
  use() {
    if (!this.input.live) return
    if (this.plans) { this.place(); return }
    // while a board or a talk is open the interface has E for itself; the thumb's button may still get here
    if (this.house.id >= 0 || this.guest) return
    const n = this.near()
    if (!n) return
    if (n.kind === 'tuong' && n.hero) this.speak(n.hero)
    else if (n.kind === 'nha') this.open(n.id)
    else this.sim.use()
  }
  /** E is still down: whatever can go on by itself does, the rest wants to be asked for */
  private goOn() {
    if (!this.input.live || this.plans || this.house.id >= 0 || this.guest) return
    const n = this.sim.near()
    if (n && !n.no && ((n.kind === 'gom' && this.calm(CLOSE)) || n.kind === 'xac' || n.kind === 'sua' || n.kind === 'thieu')) this.sim.use()
  }

  /** The thick of them within reach of a throw, or the ground before him. */
  private best(key: 0 | 1 | 2, out: { x: number; z: number }) {
    const { s, w } = this.sim, h = s.self, id = h.keys[key], k = w.me.skills().find(q => q.id === id), r = k?.r || 4, f = s.foes
    const p = this.ahead(6); out.x = p.x; out.z = p.z
    let top = 0, seen = 0
    w.army.each(h.x, h.z, 18, i => {
      // a few dozen of them speak for all
      if (seen++ % 7 && seen > 40) return
      const n = w.army.count(f.x[i], f.z[i], r) - Math.hypot(f.x[i] - h.x, f.z[i] - h.z) * 0.05
      if (n > top) { top = n; out.x = f.x[i]; out.z = f.z[i] }
      return seen > 400
    })
  }

  // ---- time

  private on(e: Ev) {
    const far = this.sim instanceof Far, both = this.coop.together
    if (e.t === 'pha') {
      if (e.phase === 'sang') {
        if (!far) this.keep()
        // the other one has decided to go on
        if (this.now === 'thang' || this.now === 'thua' || this.endT > 0) { this.endT = -1; this.view.setShot('choi'); this.show('choi') }
      }
      else if (this.sim.s.life && (e.phase === 'dem' || e.phase === 'chieu' || e.phase === 'rangDong')) return
      else if (e.phase === 'giac' || e.phase === 'dem') { this.house.id = -1; this.guest = null }
      else if (e.phase === 'thang') { this.plans = null; this.view.setShot('thang'); this.end = 'thang'; this.endT = 1.6; if (!far) store.drop('ban-luu') }
      else if (e.phase === 'thua') { this.plans = null; this.house.id = -1; this.guest = null; this.view.setShot('thua'); this.end = 'thua'; this.endT = 3.6; this.slow = both ? 0 : 1.4 }
    } else if (e.t === 'tran' && e.what === 'den') { this.house.id = -1; this.guest = null; this.put(true) } else if (e.t === 'tran') this.putT = 4
    else if (both) return
    else if (e.t === 'chet') { if (isBoss(e.kind)) this.slow = 1.6; else if (e.mine) this.hold(0.045) }
    else if (e.t === 'trung') { if (e.mine && (e.crit || e.kind === 'sung' || e.kind === 'noThan')) this.hold(0.035) }
    else if (e.t === 'bossDen') this.slow = Math.max(this.slow, 1.5)
  }
  private hold(sec: number) { if (this.stopT > 0) return; this.stop = sec; this.stopT = BREATHE }

  /** One frame, dt in seconds of real time. */
  frame(dt: number) {
    const { sim, view } = this, { s, w } = sim, still = STILL.includes(this.now) && !this.coop.together
    this.input.update(dt)
    const i = w.input, h = this.input
    i.mx = h.go.x; i.mz = h.go.z
    i.fire = h.firing && !this.plans
    i.hasAim = h.live && h.pointing
    if (i.hasAim) { i.aimX = h.spot.x; i.aimZ = h.spot.z }

    this.slow = Math.max(0, this.slow - dt); this.stopT -= dt; this.planT -= dt
    this.pace = damp(this.pace, this.slow > 0 ? 0.3 : 1, this.slow > 0 ? 30 : 5, dt)
    const held = this.stop > 0
    this.stop = Math.max(0, this.stop - dt)
    const t = still ? 0 : dt * this.pace * (held ? 0.12 : 1)
    this.advance(t, dt, MOST)
    // a letter has put another game on the table: that one is drawn from the next frame on
    if (this.sim !== sim) return
    if (this.endT > 0 && (this.endT -= dt) <= 0) this.show(this.end)
    if (this.world && this.now === 'choi' && (this.putT -= dt) <= 0) { this.putT = 5; this.put() }
    if (this.now === 'choi') { this.boards(); this.aimPlan(); this.guide.update(dt); this.where(dt) }

    view.plan = this.plans; view.opened = this.house.id; view.talking = this.guest
    // a picture that stands still does not need sixty frames a second
    if (!still || this.skip++ % 6 === 0) view.update(t, still ? 0 : dt)
    this.ui.update(dt)
    this.sound.update(dt, w, view.rig)
    this.pacer.tick(this.gap, this.settings.quality === 'auto' && !still && !document.hidden)
  }

  /** tells the name of a place once, on the way in */
  private at = ''
  private atT = 0
  private out = false
  private where(dt: number) {
    if ((this.atT -= dt) > 0) return
    this.atT = 0.5
    const h = this.sim.s.self, out = this.sim.w.lairs.beyond(h.x, h.z)
    // a step or two to and fro on the border is no news
    if (this.out ? out < -5 : out > 5) { this.out = !this.out; this.ui.border(this.out) }
    const { goal } = this.sim.s
    if (goal && Math.hypot(goal.x - h.x, goal.z - h.z) < 14) this.sim.s.goal = null
    let name = ''
    for (const p of PLACES) if (Math.abs(p.x - h.x) < p.r && Math.abs(p.z - h.z) < p.r) name = p.name
    if (name !== this.at) { const was = this.at; this.at = name; if (name && (was || name !== 'Cổ Loa')) this.ui.place(name) }
  }

  /** the rules go on by t, and whoever has to know is told what happened; `real`: the time that has passed meanwhile */
  private advance(t: number, real: number, most: number) {
    const { sim, view } = this
    let n = 0
    this.owed += t
    const t0 = performance.now()
    for (; this.owed >= STEP; n++) {
      if (n === most) { this.owed = 0; break }
      sim.step(STEP); this.owed -= STEP
    }
    this.drill.tick(sim.w, performance.now() - t0, n)
    const evs = sim.drain()
    for (let k = 0; k < evs.length; k++) {
      this.coop.say(evs[k])
      const e = seen(evs[k], 0)
      if (!e || document.hidden && e.t !== 'pha') continue
      view.on(e)
      // the citadel behind the title goes about its day in silence
      if (this.now === 'mo') continue
      this.on(e); this.ui.on(e); this.sound.on(e); this.guide.on(e)
    }
    this.coop.step(n * STEP, real)
  }

  /** a board closes when its building is gone or he has walked away from it, a talk when they can no longer hear each other */
  private boards() {
    const o = this.house, { s, w } = this.sim, h = s.self
    if (o.id >= 0 && (h.down > 0 || !w.town.get(o.id) || Math.hypot(h.x - o.x, h.z - o.z) > AWAY)) o.id = -1
    if (this.guest) { const m = w.band.mate(this.guest); if (h.down > 0 || m.state === 'nga' || (m.state !== 'theo' && Math.hypot(m.x - h.x, m.z - h.z) > HEAR + 1)) this.guest = null }
    if (this.plans && h.down > 0) this.plans = null
  }

  /**
   * Everything that takes time is done here, so that nothing has to be made while somebody is playing. The title is up
   * already, over a still picture of the citadel; whoever presses a button that needs the game waits for the rest.
   */
  async ready(breathe: () => Promise<unknown>, period: number) {
    this.pacer.period = period
    this.ui.warm()
    this.sound.prepare()
    for (const _ of this.view.build()) await breathe()
    performance.mark('hinh')
    await this.view.stage.warm(true)
    performance.mark('bien dich')
    await this.rehearse(breathe)
    this.view.begin()
    this.frame(0.016)
    this.busy = false
    for (const f of this.after.splice(0)) f()
  }
  /** not everything is ready yet; what is to be done as soon as it is; somebody waits for it */
  busy = true
  private after: (() => void)[] = []
  private hurry = false
  /** called when somebody has to wait, to say so */
  waits = () => {}
  /** true when it has to wait. The last wish counts, one cannot start two games */
  private later(f: () => void, wait = true) {
    if (!this.busy) return false
    this.after = [f]
    if (wait) { this.hurry = true; this.waits() }
    return true
  }

  /**
   * A few moments of day, dusk and night, played behind the still picture. Browser and card get their own drawing of a
   * thing ready the first time they see it, and stand still while they do; better here than in the first fight.
   * The page itself knows nothing of it.
   */
  private async rehearse(breathe: () => Promise<unknown>) {
    const { view } = this, sim = sampleCity(8, 7), { s, w } = sim, h = s.self, over = performance.now() + 5500
    // whoever waits is let in as soon as he has seen a little of everything
    const run = async (n: number, dt: number) => {
      for (let i = 0; i < n && performance.now() < over && !(this.hurry && i > 1); i++) {
        for (let k = Math.round(dt / STEP) || 1; k > 0; k--) sim.step(STEP)
        for (const e of sim.drain()) view.on(e)
        view.update(dt)
        await new Promise<void>(r => { requestAnimationFrame(() => r()); setTimeout(r, 120) })
      }
    }
    await breathe()
    s.left = s.length = 150; s.marks.lite = this.phone ? 1 : 0
    view.reset(w); view.setShot('choi', true)
    await run(4, 0.05)
    view.plan = { kind: 'choiNo', turn: 0, x: h.x + 6, z: h.z + 4, ok: true, from: null, n: 1 }; await run(2, 0.05); view.plan = null
    view.opened = s.works[0].id; await run(2, 0.05); view.opened = -1
    sim.horn(); await run(6, 0.05)
    // some of everybody before the gate, the three generals among them, and one of every kind lying down
    for (const [i, k] of (['bo', 'cung', 'ky', 'khien', 'xe', 'nem', 'phap', 'toaDo', 'oMaNhi', 'thoatHoan'] as const).entries()) { w.army.spawn(k, isBoss(k) ? 1 : 6, h.x - 12 + i * 2.6, h.z + 9, 2); w.dead.fall(k, h.x - 12 + i * 2.6, h.z + 6, 0) }
    w.army.blast(h.x, h.z + 9, 6, 60, 'phao', true, 1)
    await run(26, 0.07)
    s.phase = 'chieu'; s.t = 0; s.left = 9; w.say({ t: 'pha', phase: 'chieu', day: s.day }); await run(4, 0.07)
    s.phase = 'dem'; s.t = 0; s.left = 40; w.say({ t: 'pha', phase: 'dem', day: s.day })
    for (const [i, k] of (['xac', 'xacKy', 'xacGiap', 'xacKhong'] as const).entries()) w.army.spawn(k, k === 'xacKhong' ? 1 : 6, h.x - 6 + i * 4, h.z + 10, 2)
    await run(14, 0.1)
    // the wave of night has gone over the edge of the land, and later that of the day: the light is worked out in another way before and after
    s.t = 4.4; await run(8, 0.1)
    s.phase = 'rangDong'; s.t = 0; s.left = 6; w.army.rout('chay'); w.say({ t: 'pha', phase: 'rangDong', day: s.day }); await run(6, 0.1)
    s.t = 4.6; await run(4, 0.1)
    view.reset(this.sim.w)
  }

  run() {
    this.sound.greet()
    const loop = (now: number) => {
      requestAnimationFrame(loop)
      const dt = this.last ? clamp((now - this.last) / 1000, 0, 0.1) : 0.016
      this.gap = this.last ? now - this.last : 16
      this.last = now
      // until all is ready only the page lives
      if (this.busy) this.ui.update(dt); else this.frame(dt)
    }
    requestAnimationFrame(loop)
  }

}
