/**
 * What is written into the world: on one canvas the health of those who matter, numbers and goods that fly up, arrows at the
 * rim toward what the camera does not see; and two slips of paper, "E: ..." over what is at hand and the words of a general.
 */
import { TROOP } from '../core/troops.ts'
import { FOE, NODE, RES_NAME, WORK } from '../core/data.ts'
import { HERO } from '../core/heroes.ts'
import { FOES, RES, isBoss, type Cost, type Ev, type HeroId, type Hint, type Near, type Res, type State } from '../core/types.ts'
import { TAU, clamp } from '../../core/math.ts'
import { el, flag, text } from '../../ui/dom.ts'
import { coin, sheet } from '../../ui/paint.ts'
import { icon, keycap, resIcon, type IconName } from './icons.ts'
import type { LKit } from './kit.ts'
import { wishDone } from './talk.ts'

const INK = '#1a0c08', GOLD = '#ecc063', SON = '#d8331f', SHELL = '#ebe0c4', JADE = '#6ff0d4', LEAF = '#9be08a'
const SECTORS = 24, POOL = 40, GIANT = FOES.indexOf('xacKhong'), BOSS = FOES.indexOf('toaDo')
/** how many of the foes are looked at in one count; the rest are taken to stand like them */
const LOOK = 160
/** a general not met yet is felt from here, one with a wish from there */
const NEAR = 40, FAR = 60
/** splints at most at one time; how high over the ground each kind wears his */
const HURT = 26, TALL = FOES.map(k => (k === 'ky' || k === 'xacKy' ? 3.2 : k === 'xe' ? 2.9 : k === 'nem' ? 4 : k === 'phap' ? 2.9 : 2.4))
/** seconds a landing stays marked */
const ALERT = 9
const PIGMENT: Record<Res, string> = { go: '#c47d45', tre: '#8fb85a', rom: '#ecc048', da: '#c4baa3', dong: '#d8923a', sat: '#a19a8f', lua: '#f0c23c', tien: '#f2c23e' }

/** goods as pictures for the canvas */
function stamps(): HTMLImageElement[] {
  return RES.map(r => {
    const body = resIcon(r).replace(/^<svg[^>]*>|<\/svg>$/g, ''), im = new Image()
    im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 54 54" width="54" height="54"><style>.a,.p,.b,.d,.c{stroke:${INK};stroke-linejoin:round}.a{fill:${PIGMENT[r]};stroke-width:4}.p{fill:#f3e6c8;stroke-width:4}.b{fill:${INK};stroke:none}.c,.d{fill:none;stroke-width:3}.e{fill:${PIGMENT[r]};opacity:.55}</style>${body}</svg>`)
    return im
  })
}

interface Way { x: number; z: number; n: number }

export class Marks {
  readonly cv = document.createElement('canvas')
  private g = this.cv.getContext('2d')!
  private kit: LKit
  private k = 1
  private dirty = false
  private time = 0
  private tick = 0
  private fighting = false
  // foes out of view, gathered by direction, and the three thickest of them
  private cnt = new Float32Array(SECTORS)
  private sx = new Float32Array(SECTORS)
  private sz = new Float32Array(SECTORS)
  private ways: Way[] = [{ x: 0, z: 0, n: 0 }, { x: 0, z: 0, n: 0 }, { x: 0, z: 0, n: 0 }]
  private step = 1
  /** giants and generals of the enemy, by id */
  private big: number[] = []
  private alerts: { gate: number; t: number }[] = []
  private people: { id: HeroId; word: string; done: boolean }[] = []
  private lag = new Map<number, number>()
  /** where the splint of each of them stood last */
  private scars = new Map<number, number>()
  /** hint with a place in the world */
  at: Hint['at'] | null = null
  // what flies up: place, value, age, kind (-1 a blow, else the number of the good)
  private px = new Float32Array(POOL); private py = new Float32Array(POOL); private pz = new Float32Array(POOL)
  private pn = new Float32Array(POOL); private pt = new Float32Array(POOL).fill(9); private pk = new Int8Array(POOL); private pb = new Uint8Array(POOL)
  private pi = 0
  private quiet = 0
  private pics: HTMLImageElement[] = []
  /** ways that have an arrow this frame */
  private dirs = new Float32Array(16)
  private nd = 0

  constructor(kit: LKit) { this.kit = kit; this.cv.className = 'l-ve'; this.pics = stamps() }

  resize() {
    this.k = Math.min(1.5, devicePixelRatio || 1)
    this.cv.width = Math.round(this.kit.w * this.k); this.cv.height = Math.round(this.kit.h * this.k)
  }
  clear() { if (this.dirty) { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.cv.width, this.cv.height); this.dirty = false } }
  fresh() { this.alerts.length = 0; this.people.length = 0; this.big.length = 0; this.lag.clear(); this.pt.fill(9); for (const w of this.ways) w.n = 0; this.tick = 0 }

  // ---- what flies up

  private pop(kind: number, n: number, x: number, y: number, z: number, big: boolean) {
    // the same good from the same place is added to what is still in the air
    for (let i = 0; i < POOL; i++) if (this.pk[i] === kind && this.pt[i] < 0.35 && kind >= 0 && Math.abs(this.px[i] - x) + Math.abs(this.pz[i] - z) < 3) { this.pn[i] += n; this.pt[i] = 0.05; return }
    const i = (this.pi = (this.pi + 1) % POOL)
    this.pk[i] = kind; this.pn[i] = n; this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.pt[i] = 0; this.pb[i] = big ? 1 : 0
  }
  on(e: Ev) {
    switch (e.t) {
      case 'trung':
        // only his own blows, and not every lick of the flame
        if (!e.mine || e.dmg < 1 || (!e.crit && this.quiet > 0)) return
        this.quiet = 0.045
        this.pop(-1, Math.round(e.dmg), e.x + (Math.random() - 0.5) * 0.7, e.y + 1.4, e.z, e.crit)
        break
      case 'dau': { const h = this.kit.host.s.self; if (e.dmg >= 1) this.pop(-2, Math.round(e.dmg), h.x + (Math.random() - 0.5) * 0.8, h.y + 2.7, h.z, e.dmg > 20); break }
      case 'gat': if (e.self) this.pop(RES.indexOf(e.res), e.n, e.x, e.y + 1.6, e.z, false); break
      case 'roi': this.pop(RES.indexOf(e.res), e.n, e.x, e.y + 1, e.z, false); break
      case 'xacThieu': if (e.coins) this.pop(RES.indexOf('tien'), e.coins, e.x, e.y + 2.4, e.z, true); break
      case 'thuLua': this.pop(RES.indexOf('lua'), e.n, e.x, e.y + 1.4, e.z, false); break
      case 'thuyen': case 'dot': { const a = this.alerts.find(q => q.gate === e.gate); a ? (a.t = ALERT) : this.alerts.push({ gate: e.gate, t: ALERT }); break }
      case 'pha': this.alerts.length = 0; this.tick = 0
    }
  }

  // ---- four times a second

  private count(s: State) {
    const { host, w, h } = this.kit, f = s.foes, me = s.self
    this.cnt.fill(0); this.sx.fill(0); this.sz.fill(0)
    for (const q of this.ways) q.n = 0
    this.big.length = 0
    if (s.phase === 'giac' || s.phase === 'dem') {
      const step = (this.step = Math.max(1, Math.ceil(f.n / LOOK)))
      for (let i = 0; i < f.n; i++) {
        const k = f.kind[i]
        if ((k === GIANT || k >= BOSS) && this.big.length < 8) this.big.push(f.id[i])
        if (i % step || f.den[i]) continue
        const p = host.project(f.x[i], f.y[i] + 1, f.z[i])
        if (p.on || (p.x > 0 && p.x < w && p.y > 0 && p.y < h)) continue
        const j = Math.floor(((Math.atan2(f.z[i] - me.z, f.x[i] - me.x) / TAU + 1) % 1) * SECTORS) % SECTORS
        this.cnt[j]++; this.sx[j] += f.x[i]; this.sz[j] += f.z[i]
      }
      // neighbouring directions join up
      for (let n = 0; n < 3; n++) {
        let best = -1, top = 0
        for (let i = 0; i < SECTORS; i++) { const v = this.cnt[i] + this.cnt[(i + 1) % SECTORS] + this.cnt[(i + SECTORS - 1) % SECTORS]; if (this.cnt[i] && v > top) { top = v; best = i } }
        if (best < 0) break
        let x = 0, z = 0
        top = 0
        for (let d = -2; d <= 2; d++) { const i = (best + d + SECTORS) % SECTORS; top += this.cnt[i]; x += this.sx[i]; z += this.sz[i]; this.cnt[i] = this.sx[i] = this.sz[i] = 0 }
        // a few stragglers are not worth an arrow beside a crowd
        if (n && top * step < 6 && top < this.ways[0].n * 0.2) break
        const q = this.ways[n]
        q.x = x / top; q.z = z / top; q.n = step === 1 ? top : Math.max(10, Math.round((top * step) / 10) * 10)
      }
    }
    if (this.lag.size > 60) this.lag.clear()
    // Of those not met yet only the nearest, and nobody before the first fire burns: one thing after the other.
    this.people.length = 0
    let near: HeroId | null = null, nd = NEAR
    if (s.phase === 'sang' || s.phase === 'chieu') for (const m of s.mates) {
      if (m.state !== 'xa' && m.state !== 'gap') continue
      const d = Math.hypot(m.x - me.x, m.z - me.z)
      if (m.state === 'xa') { if (d < nd && s.open.length > 1) { nd = d; near = m.id } continue }
      const done = wishDone(s, m) >= HERO[m.id].wish.n
      if (d < (done ? 400 : FAR) && this.people.length < 3) this.people.push({ id: m.id, word: HERO[m.id].name, done })
    }
    if (near) this.people.push({ id: near, word: 'Có người', done: false })
  }

  update(s: State, dt: number) {
    this.clear()
    this.time += dt; this.quiet -= dt; this.nd = 0
    this.fighting = s.phase === 'giac' || s.phase === 'dem'
    if ((this.tick -= dt) <= 0) { this.tick = 0.25; this.count(s) }
    const { host, u } = this.kit, g = this.g, { land } = host.w, me = s.self
    g.setTransform(this.k, 0, 0, this.k, 0, 0)

    // ---- buildings that suffer, and the thing he is working on
    let fire: { x: number; z: number; hurtT: number } | null = null
    const open = host.opened()
    for (const b of s.works) {
      if (b.kind === 'loi' && !b.ruined) fire = b
      if (b.ruined || b.hp >= b.maxHp * 0.995 || b.hurtT > (WORK[b.kind].line ? 2.5 : 6)) { if (b.id !== open) continue }
      if (Math.abs(b.x - me.x) > 60 || Math.abs(b.z - me.z) > 60) continue
      const p = host.project(b.x, land.y(b.x, b.z) + WORK[b.kind].h + 0.7, b.z)
      if (p.on) this.bar(p.x, p.y, (WORK[b.kind].line ? 26 : 46) * u, b.hp / b.maxHp, GOLD, b.hurtT < 0.2)
    }
    if (me.work >= 0) for (const n of s.wilds) if (n.id === me.work) {
      if (n.max > 4 && n.left > 0) { const p = host.project(n.x, land.y(n.x, n.z) + (n.kind === 'cay' || n.kind === 'lim' || n.kind === 'tre' ? 3.4 : 2), n.z); if (p.on) this.bar(p.x, p.y, 34 * u, n.left / n.max, PIGMENT[NODE[n.kind].res], n.hitT < 0.1) }
      break
    }

    // ---- he himself, and those he and his have just wounded: a splint over each, that runs down with every blow
    if (me.down <= 0 && me.hp < me.maxHp && (me.hurtT < 4 || me.hp < me.maxHp * 0.35)) { const p = host.project(me.x, me.y + (me.mount === 'ngua' ? 4.1 : 2.75), me.z); this.bar(p.x, p.y, 54 * u, me.hp / me.maxHp, SON, me.hurtT < 0.12) }
    this.wounded(s, me.x, me.z, dt)

    // ---- friends who bleed, and the great ones
    for (const t of s.troops) {
      if (t.hurtT > 2.5 || t.hp >= t.maxHp * 0.99) continue
      const p = host.project(t.x, t.y + (TROOP[t.of].room > 1 ? 4.6 : 2.35), t.z)
      if (p.on) this.bar(p.x, p.y, 26 * u, t.hp / t.maxHp, JADE, t.hurtT < 0.1)
    }
    for (const m of s.mates) {
      if (m.state !== 'theo' || m.hp >= m.maxHp * 0.99) continue
      const p = host.project(m.x, m.y + 2.7, m.z)
      if (p.on) this.bar(p.x, p.y, 34 * u, m.hp / m.maxHp, JADE, m.hurtT < 0.12)
    }
    for (const m of s.pals) {
      if (m.gone) continue
      const p = host.project(m.x, m.y + 2.9, m.z)
      if (!p.on) { this.arrow(p.x - this.kit.w / 2, p.y - this.kit.h / 2, 1.1, 'Bạn', m.down > 0 ? SON : LEAF); continue }
      if (m.hp < m.maxHp * 0.99) this.bar(p.x, p.y, 40 * u, m.hp / m.maxHp, LEAF, m.hurtT < 0.12)
      this.word(p.x, p.y - 5 * u, 'Bạn', 15, LEAF)
    }
    for (const id of this.big) {
      const i = host.w.army.row(id)
      if (i < 0) continue
      const f = s.foes, k = FOES[f.kind[i]], tall = isBoss(k), p = host.project(f.x[i], f.y[i] + (tall ? 5.6 : 6.2), f.z[i]), v = clamp(f.hp[i] / f.maxHp[i])
      if (!p.on) { this.arrow(p.x - this.kit.w / 2, p.y - this.kit.h / 2, 1.35, FOE[k].name, tall ? SHELL : SON); continue }
      const was = this.lag.get(id) ?? v, now = Math.max(v, f.hurtT[i] > 0.18 ? was - dt * 0.6 : was)
      this.lag.set(id, now)
      this.bar(p.x, p.y, 74 * u, v, SON, f.hurtT[i] < 0.08, now)
      this.word(p.x, p.y - 7 * u, FOE[k].name, 15)
    }

    // ---- people of the wild
    for (const q of this.people) {
      const m = s.mates.find(o => o.id === q.id)
      if (!m) continue
      const p = host.project(m.x, land.y(m.x, m.z) + 3.1, m.z)
      if (!p.on) this.arrow(p.x - this.kit.w / 2, p.y - this.kit.h / 2, 0.9, q.word, q.done ? GOLD : JADE)
      else if (host.talking() !== q.id) this.pin(p.x, p.y + Math.sin(this.time * 3) * 2.5 * u, q.done ? '✓' : m.state === 'xa' ? '!' : '…', q.done ? GOLD : SHELL)
    }

    this.rim(dt, fire)
    // where he means to go, then which way is home
    const goal = s.goal
    if (goal) { const p = host.project(goal.x, land.y(me.x, me.z) + 2, goal.z), dx = p.x - this.kit.w / 2, dy = p.y - this.kit.h / 2; if (!p.on) this.arrow(dx, dy, 1.25, `${goal.name} ${Math.round(Math.hypot(goal.x - me.x, goal.z - me.z) / 10) * 10}`, SON) }
    // out in the country: which way is home
    if (me.x * me.x + me.z * me.z > 120 * 120) { const p = host.project(0, 2, 0), dx = p.x - this.kit.w / 2, dy = p.y - this.kit.h / 2; if (!p.on && !this.taken(dx, dy)) this.arrow(dx, dy, 1.15, `Cổ Loa ${Math.round(Math.hypot(me.x, me.z) / 10) * 10}`, GOLD) }

    // ---- what the advice speaks of
    if (this.at) {
      const p = host.project(this.at.x, this.at.y, this.at.z)
      if (p.on) this.point(p.x, p.y - (6 + 5 * Math.sin(this.time * 5)) * u); else this.arrow(p.x - this.kit.w / 2, p.y - this.kit.h / 2, 1.1, '', GOLD)
    }
    this.fly(dt)
    // an empty sheet over the whole picture still has to be laid over it, so it is taken away
    if (this.dirty === this.cv.hidden) this.cv.hidden = !this.dirty
  }

  /** health of the common soldiers: only of those struck a moment ago and near enough to matter, so that a great battle stays a picture and not a list */
  private wounded(s: State, x: number, z: number, dt: number) {
    const f = s.foes, { host, u } = this.kit
    let left = HURT
    if (this.scars.size > 400) this.scars.clear()
    for (let i = 0; i < f.n && left; i++) {
      if (f.hurtT[i] > 2.6 || f.hp[i] <= 0 || f.hp[i] >= f.maxHp[i] || f.kind[i] === GIANT || f.kind[i] >= BOSS) continue
      if (Math.abs(f.x[i] - x) > 19 || Math.abs(f.z[i] - z) > 15) continue
      const p = host.project(f.x[i], f.y[i] + TALL[f.kind[i]], f.z[i])
      if (!p.on) continue
      const v = f.hp[i] / f.maxHp[i], id = f.id[i], was = this.scars.get(id) ?? 1, now = Math.max(v, f.hurtT[i] > 0.12 ? was - dt * 1.4 : was)
      this.scars.set(id, now); left--
      this.g.globalAlpha = clamp((2.6 - f.hurtT[i]) * 3)
      this.bar(p.x, p.y, 30 * u, v, SON, f.hurtT[i] < 0.08, now)
    }
    this.g.globalAlpha = 1
  }

  /** landings by their names, the thickest crowds by their numbers, the fire when it is struck */
  private rim(dt: number, fire: { x: number; z: number; hurtT: number } | null) {
    const { host, w, h } = this.kit, { land } = host.w
    for (let i = this.alerts.length - 1; i >= 0; i--) {
      const a = this.alerts[i], q = land.gates.find(o => o.id === a.gate)
      if ((a.t -= dt) <= 0 || !q) { this.alerts.splice(i, 1); continue }
      const p = host.project(q.x, 1, q.z)
      if (p.on) continue
      const dx = p.x - w / 2, dy = p.y - h / 2
      if (!this.taken(dx, dy)) this.arrow(dx, dy, 1.15, q.name, SON)
    }
    for (const q of this.ways) {
      if (!q.n) continue
      const p = host.project(q.x, 1, q.z), dx = p.x - w / 2, dy = p.y - h / 2
      if (p.on || this.taken(dx, dy)) continue
      this.arrow(dx, dy, 1, String(q.n), SON)
    }
    if (fire && fire.hurtT < 1.2) { const p = host.project(fire.x, 2, fire.z); if (!p.on) this.arrow(p.x - w / 2, p.y - h / 2, 1.5 + 0.2 * Math.sin(this.time * 16), 'Lửa thiêng', GOLD) }
  }

  /** an arrow points that way already */
  private taken(dx: number, dy: number) { const a = Math.atan2(dy, dx); for (let i = 0; i < this.nd; i++) { const d = Math.abs(a - this.dirs[i]); if (Math.min(d, TAU - d) < 0.32) return true } return false }

  private fly(dt: number) {
    const { host, u } = this.kit, g = this.g
    for (let i = 0; i < POOL; i++) {
      const t = this.pt[i], life = this.pk[i] < 0 ? 0.6 : 1.1
      if (t > life) continue
      this.pt[i] = t + dt
      const p = host.project(this.px[i], this.py[i] + t * (this.pk[i] < 0 ? 2.2 : 1.5), this.pz[i])
      if (!p.on) continue
      g.globalAlpha = clamp((life - t) * 4)
      const big = this.pb[i], pop = t < 0.1 ? 0.7 + t * 5 : 1.2 - Math.min(0.2, (t - 0.1) * 1.4)
      if (this.pk[i] === -2) this.word(p.x, p.y, '-' + this.pn[i], (big ? 25 : 19) * pop, '#ff5a42')
      else if (this.pk[i] < 0) this.word(p.x, p.y, String(this.pn[i]), (big ? 22 : 14) * pop, big ? '#ffd76a' : SHELL)
      else {
        const z = (big ? 30 : 22) * pop * Math.max(u, 0.9), word = '+' + this.pn[i], im = this.pics[this.pk[i]]
        this.word(p.x - z * 0.2, p.y, word, (big ? 23 : 17) * pop, SHELL, 'right')
        if (im?.complete) g.drawImage(im, p.x - z * 0.1, p.y - z * 0.98, z, z)
      }
      g.globalAlpha = 1
    }
  }

  // ---- strokes

  /** A cut wedge at the edge of the clear part of the screen, with a word beside it. */
  private arrow(dx: number, dy: number, size: number, word: string, color: string) {
    const { w, h, u, form, touch } = this.kit, g = this.g, l = Math.hypot(dx, dy) || 1
    dx /= l; dy /= l
    if (this.nd < 16) this.dirs[this.nd++] = Math.atan2(dy, dx)
    const top = form === 'rong' ? 150 * u : form === 'thap' ? 96 : 176, low = form === 'rong' ? 158 * u : touch ? (form === 'doc' ? 366 : 112) : 120, side = 36 * u
    // the thumb's corner stays clear too
    const east = touch && form === 'thap' ? (this.fighting ? 272 : 130) : side, west = form === 'thap' ? 74 : side
    const cy = (top + h - low) / 2, rx = w / 2 - (dx > 0 ? east : west), ry = Math.max(30, (h - low - top) / 2)
    const k = Math.min(rx / Math.max(Math.abs(dx), 1e-3), ry / Math.max(Math.abs(dy), 1e-3)), r = 13 * size * u
    let x = w / 2 + dx * k, y = cy + dy * k
    // the corner of the chieftain stays clear
    if (form === 'rong' && x < 300 * u && y > h - 270 * u) { if (Math.abs(dx) > Math.abs(dy)) y = h - 270 * u; else x = 300 * u }
    this.dirty = true
    g.save()
    g.translate(x, y); g.rotate(Math.atan2(dy, dx))
    const beat = 2 * Math.sin(this.time * 7)
    g.beginPath(); g.moveTo(r + beat, 0); g.lineTo(-r * 0.75 + beat, -r * 0.95); g.lineTo(-r * 0.3 + beat, 0); g.lineTo(-r * 0.75 + beat, r * 0.95); g.closePath()
    g.lineJoin = 'round'; g.lineWidth = 6 * u; g.strokeStyle = INK; g.stroke()
    g.lineWidth = 2.4 * u; g.strokeStyle = GOLD; g.stroke()
    g.fillStyle = color; g.fill()
    g.restore()
    if (!word) return
    const side_ = Math.abs(dx) > 0.6
    this.word(side_ ? x - Math.sign(dx) * r * 1.6 : x, side_ ? y + 6 * u : y - Math.sign(dy) * r * 1.9 + 6 * u, word, 16 * Math.min(size, 1.25), SHELL, side_ ? (dx > 0 ? 'right' : 'left') : 'center')
  }

  private word(x: number, y: number, v: string, size: number, color = SHELL, align: CanvasTextAlign = 'center') {
    const g = this.g, u = this.kit.u
    this.dirty = true
    g.font = `800 ${Math.round(Math.max(12, size * u))}px "Phudu Variable"`; g.textAlign = align; g.textBaseline = 'bottom'; g.lineJoin = 'round'
    g.lineWidth = Math.max(3.4, size * 0.26) * u; g.strokeStyle = INK; g.strokeText(v, x, y); g.fillStyle = color; g.fillText(v, x, y)
  }

  /** a small round tag over somebody's head */
  private pin(x: number, y: number, v: string, color: string) {
    const g = this.g, r = 13 * Math.max(0.95, this.kit.u)
    this.dirty = true
    g.beginPath(); g.arc(x, y - r, r + 2.5, 0, TAU); g.moveTo(x - r * 0.6, y - r * 0.5); g.lineTo(x, y + r * 0.7); g.lineTo(x + r * 0.6, y - r * 0.5); g.fillStyle = INK; g.fill()
    g.beginPath(); g.arc(x, y - r, r, 0, TAU); g.fillStyle = color; g.fill()
    g.font = `900 ${Math.round(r * 1.5)}px "Phudu Variable"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = v === '!' ? '#b93319' : INK; g.fillText(v, x, y - r + r * 0.08)
  }
  private point(x: number, y: number) {
    const g = this.g, r = 12 * this.kit.u
    this.dirty = true
    g.beginPath(); g.moveTo(x, y + r); g.lineTo(x - r, y - r * 0.6); g.lineTo(x, y - r * 0.15); g.lineTo(x + r, y - r * 0.6); g.closePath()
    g.lineJoin = 'round'; g.lineWidth = 6 * this.kit.u; g.strokeStyle = INK; g.stroke(); g.fillStyle = GOLD; g.fill()
  }

  /** Health on a lacquer splint. */
  private bar(x: number, y: number, w: number, v: number, color: string, hit: boolean, was = v) {
    const g = this.g, h = 5.5 * this.kit.u
    this.dirty = true
    v = clamp(v); x = Math.round(x - w / 2); y = Math.round(y)
    g.fillStyle = INK; g.fillRect(x - 2, y - 2, w + 4, h + 4)
    g.fillStyle = '#4a2115'; g.fillRect(x, y, w, h)
    if (was > v) { g.fillStyle = '#ffe9b0'; g.fillRect(x, y, w * clamp(was), h) }
    g.fillStyle = hit ? '#fff3d6' : v < 0.3 && color === GOLD ? SON : color
    g.fillRect(x, y, w * v, h)
  }
}

const ART: Record<Near['kind'], IconName> = { gom: 'tay', xac: 'xac', thieu: 'lua_', tuong: 'dan', nha: 'nha', sua: 'bua', nhom: 'lua_', ngua: 'ngua', dongThuyen: 'thuyen', thuyen: 'thuyen' }

/** "E: Chặt tre". A key and a word over whatever is at hand; under a thumb it is a button. */
export class Prompt {
  readonly el: HTMLElement
  /** the thumb's own button */
  readonly thumb: HTMLElement
  private kit: LKit
  private say: (v: string) => void
  private on: (v: boolean) => void
  private no: (v: boolean) => void
  private off: (v: boolean) => void
  private art = ''
  private word: (v: string) => void

  constructor(kit: LKit) {
    this.kit = kit
    this.el = el('div', 'l-goi-y')
    kit.skins.add(this.el, sheet({ line: 2.2 }))
    keycap(kit, this.el, 'E')
    this.say = text(el('span', 'fd', this.el))
    this.on = flag(this.el, 'hien'); this.no = flag(this.el, 'chua')
    this.thumb = el('div', 'l-o l-dung')
    this.thumb.setAttribute('role', 'button')
    kit.skins.add(this.thumb, coin)
    el('span', 'l-o-hinh', this.thumb)
    this.word = text(el('b', 'fd', this.thumb))
    this.off = flag(this.thumb, 'chua')
    this.thumb.hidden = true
    for (const n of [this.el, this.thumb]) n.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); kit.host.use() })
  }

  /** `told`: what the first fire lacks is written over its place already */
  update(hide: boolean, told = false) {
    const s = this.kit.host.s
    let q = hide ? null : this.kit.host.near()
    if (told && q?.kind === 'nhom' && q.no) q = null
    // in a fight nobody wants to look at houses; E would still open them
    if (q?.kind === 'nha' && (s.phase === 'giac' || s.phase === 'dem')) q = null
    this.on(!!q)
    if (this.thumb.hidden === !!q) this.thumb.hidden = !q
    if (!q) return
    const { w, h, u } = this.kit, p = this.kit.host.project(q.x, q.y + (q.kind === 'nha' || q.kind === 'sua' ? 2.6 : q.kind === 'tuong' ? 2.9 : 1.7), q.z)
    this.el.style.transform = `translate(${clamp(p.x, 100, w - 100).toFixed(1)}px, ${clamp(p.y, 150 * u, h - 170 * u).toFixed(1)}px) translate(-50%, -100%)`
    this.say(q.say); this.no(!!q.no); this.off(!!q.no); this.word(q.say.split(' ')[0])
    const art = q.kind === 'gom' ? 'gom' + q.id : q.kind
    if (this.art === art) return
    this.art = art
    const n = q.kind === 'gom' ? this.kit.host.s.wilds.find(o => o.id === q.id) : null
    this.thumb.querySelector('.l-o-hinh')!.innerHTML = n ? resIcon(NODE[n.kind].res) : icon(ART[q.kind])
    this.thumb.setAttribute('aria-label', q.say)
  }
}

/** What is to be made next, what it takes and how much of it is there: on a slip over the fire, where it is made, or at the rim of the picture on that side. */
export class Site {
  readonly el: HTMLElement
  /** from the guide; without one the first fire speaks for itself as long as it is not lit */
  goal: { name: string; cost: Cost } | null = null
  private kit: LKit
  private name: (v: string) => void
  private list: HTMLElement
  private rows: { r: Res; need: number; n: (v: string) => void; done: (v: boolean) => void }[] = []
  private sig = ''
  private on: (v: boolean) => void

  constructor(kit: LKit) {
    this.kit = kit
    this.el = el('div', 'l-bep')
    kit.skins.add(this.el, sheet({ line: 2.4 }))
    this.name = text(el('b', 'fd', this.el)); this.list = el('div', '', this.el)
    this.on = flag(this.el, 'hien')
    this.lay({ name: 'Bếp lửa', cost: WORK.loi.cost[0] })
  }
  private lay(g: { name: string; cost: Cost }) {
    const sig = g.name + JSON.stringify(g.cost)
    if (sig === this.sig) return
    this.sig = sig
    this.name(g.name); this.list.textContent = ''
    this.rows = (Object.keys(g.cost) as Res[]).map(r => {
      const n = el('span', 'l-bep-mot', this.list, resIcon(r))
      n.setAttribute('aria-label', RES_NAME[r])
      return { r, need: g.cost[r]!, n: text(el('span', 'fd', n)), done: flag(n, 'du') }
    })
  }

  /** true while it is shown */
  update(s: State, hide: boolean): boolean {
    const g = this.goal ?? (s.works.some(b => b.kind === 'loi') ? null : { name: 'Bếp lửa', cost: WORK.loi.cost[0] }), show = !hide && !!g && s.phase === 'sang'
    this.on(show)
    if (!show) return false
    this.lay(g)
    for (const q of this.rows) { const have = Math.floor(s.stock[q.r]); q.n(`${Math.min(have, q.need)}/${q.need}`); q.done(have >= q.need) }
    const { w, h, u, host, form } = this.kit, p = host.project(0, host.w.land.y(0, 0) + 4.9, 0), side = form === 'rong' ? 120 * u : 92
    const x = clamp(p.x, side, w - side), y = clamp(p.y, form === 'rong' ? 232 * u : form === 'thap' ? 150 : 232, h - (form === 'rong' ? 250 * u : form === 'thap' ? 120 : 330))
    this.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
    return true
  }
}

/** What a general says in passing, on a slip by his head. One at a time. */
export class Words {
  readonly el: HTMLElement
  private kit: LKit
  private name: (v: string) => void
  private say: (v: string) => void
  private who: HeroId | null = null
  private t = 0

  constructor(kit: LKit) {
    this.kit = kit
    this.el = el('div', 'l-loi-noi')
    this.el.hidden = true
    kit.skins.add(this.el, sheet({ line: 2 }))
    this.name = text(el('b', 'fd', this.el)); this.say = text(el('span', '', this.el))
  }
  on(e: Ev) {
    if (e.t !== 'noi' || this.kit.host.talking() === e.hero) return
    this.who = e.hero; this.t = 1.7 + e.text.length * 0.045
    this.name(HERO[e.hero].name); this.say(e.text)
    this.el.hidden = false
  }
  hush() { this.t = 0; this.who = null; this.el.hidden = true }
  update(s: State, dt: number) {
    if (!this.who) return
    const m = s.mates.find(q => q.id === this.who)
    if ((this.t -= dt) <= 0 || !m || this.kit.host.talking() === this.who) { this.hush(); return }
    const p = this.kit.host.project(m.x, m.y + 3, m.z), { w, h, u } = this.kit
    this.el.style.transform = `translate(${clamp(p.x, 150, w - 150).toFixed(1)}px, ${clamp(p.y, 200 * u, h - 200 * u).toFixed(1)}px) translate(-50%, -100%)`
  }
}
