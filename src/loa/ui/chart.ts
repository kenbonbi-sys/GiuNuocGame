/**
 * The chart of the country. What has been seen is painted from the land itself, square by square; the rest lies under bare
 * paper with nothing but the outline that everybody has heard of. On it: the places he knows, the generals who wait at home,
 * where he stands and where he means to go. From here the post-horses set off.
 */
import { danger } from '../core/life.ts'
import { onTheWay } from '../sim/life.ts'
import { at as place } from '../core/viet.ts'
import { clamp, damp } from '../../core/math.ts'
import { el, press, text } from '../../ui/dom.ts'
import { DAY, canvas, ctx, mat, seal, sheet, type Ctx } from '../../ui/paint.ts'
import { Rng } from '../../core/math.ts'
import { HERO } from '../core/heroes.ts'
import { SELF } from '../core/data.ts'
import { HALF, type HeroId, type Screen, type UiPart } from '../core/types.ts'
import { BORDER, BOX, BY_SEA, COAST, HOMES, ISLES, NEARER, PLACES, RIVERS } from '../core/viet.ts'
import { SQUARE } from '../sim/roads.ts'
import { LAND, fortGives, fortName, forts } from '../sim/forts.ts'
import { goodsText } from './board.ts'
import { sketch } from '../sim/world.ts'
import { icon } from './icons.ts'
import { picUrl, type LKit } from './kit.ts'

/** units to a dot of the painted land; dots to a square */
const DOT = 8, SIDE = SQUARE / DOT
const I0 = Math.floor(BOX.x0 / SQUARE), J0 = Math.floor(BOX.z0 / SQUARE), NI = Math.ceil(5100 / SQUARE) - I0, NJ = Math.ceil(BOX.z1 / SQUARE) - J0
/** the whole sheet, with the archipelagos */
const VIEW = { x0: BOX.x0 - 60, x1: 5100, z0: BOX.z0 - 60, z1: BOX.z1 + 60 }
const TONE: Record<string, [number, number, number]> = { dong: [172, 184, 112], rung: [104, 138, 78], tre: [140, 164, 84], doi: [164, 142, 108], dam: [126, 158, 128], bai: [222, 203, 152], nuoc: [116, 172, 178] }

type Mark = { what: 'nha' | 'noi' | 'tuong' | 'don'; id?: number; name: string; x: number; z: number; hero?: HeroId; px: number; py: number }
const WHY: Record<string, string> = { chung: 'Chơi chung thì ở trong Cổ Loa', nga: 'Gượng dậy đã', giac: 'Giặc gần quá, không lên ngựa được', day: 'Đang ở đây rồi', la: 'Chưa tới đó lần nào, phải đi bộ', xa: 'Ngựa chờ ở lửa Cổ Loa và ở các trạm' }

/** where they set out: beyond the pass of Lạng Sơn, or from the sea before the mouth of the Bạch Đằng */
const START = { ai: place(106.76, 21.98), song: place(107.25, 20.72) }

export class Chart implements UiPart {
  readonly el: HTMLElement
  private kit: LKit
  private cv: HTMLCanvasElement
  private land = canvas(NI * SIDE, NJ * SIDE)
  private fog = canvas(NI, NJ)
  private over = canvas(8, 8)
  private paper: HTMLCanvasElement | null = null
  private painted = new Set<number>()
  private queue: number[] = []
  private known = 0
  private of: object | null = null
  private x = 0
  private z = 0
  private k = 0.3
  private to: { x: number; z: number; k: number } | null = null
  private marks: Mark[] = []
  private pick: Mark | null = null
  private card: { n: HTMLElement; pic: HTMLElement; name: (v: string) => void; say: (v: string) => void; go: HTMLButtonElement; goSay: (v: string) => void; aim: HTMLButtonElement; aimSay: (v: string) => void }
  private home: HTMLButtonElement
  private open = false
  private time = 0
  private hands = new Map<number, { x: number; y: number }>()
  private moved = 0
  private faces = new Map<HeroId, HTMLImageElement>()

  constructor(kit: LKit, back: () => void) {
    this.kit = kit
    const { skins } = kit, n = (this.el = el('section', 'mh-do'))
    this.cv = el('canvas', 'mh-do-ve', n); this.cv.setAttribute('aria-label', 'Bản đồ')
    const shut = press('mh-dong', n, 'Đóng', back); skins.add(shut, sheet({ line: 2.4 })); shut.insertAdjacentHTML('beforeend', icon('dong_'))
    const zoom = el('div', 'mh-do-to', n)
    for (const [s, l, f] of [['+', 'Phóng to', 1.6], ['−', 'Thu nhỏ', 1 / 1.6]] as const) { const b = press('mh-do-nho fd', zoom, l, () => this.zoom(f)); skins.add(b, sheet({ line: 2.4 })); el('span', '', b, s) }
    const foot = el('div', 'mh-do-chan', n)
    const c = el('div', 'mh-do-the', foot); skins.add(c, sheet({ line: 2.8, inner: 3.4 })); c.hidden = true
    const pic = el('span', 'mh-do-anh', c), words = el('div', 'mh-do-loi', c), name = text(el('b', 'fd', words)), say = text(el('span', '', words))
    const button = (p: HTMLElement, cls: string, label: string, f: () => void) => { const b = press(`mh-nut ${cls}`, p, label, f); skins.add(b, cls.includes('to') ? seal({ inset: 5, line: 2 }) : sheet({ line: 2.4 })); return { b, say: text(el('span', '', b)) } }
    const go = button(c, 'to', 'Phi ngựa tới', () => { const p = this.pick; if (p) this.ride(p.what === 'nha' ? '' : p.what === 'don' ? '#' + p.id : p.what === 'tuong' ? HOMES[p.hero!]!.place : p.name) })
    const aim = button(c, '', 'Chỉ đường', () => this.aim())
    this.card = { n: c, pic, name, say, go: go.b, goSay: go.say, aim: aim.b, aimSay: aim.say }
    const h = button(foot, 'to mh-do-ve-nha', 'Về Cổ Loa', () => this.ride('')); h.say('Về Cổ Loa'); this.home = h.b
    // ---- the hand on the sheet
    const cv = this.cv, at = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); this.hands.set(e.pointerId, at(e)); if (this.hands.size === 1) this.moved = 0; this.to = null })
    cv.addEventListener('pointermove', e => {
      const was = this.hands.get(e.pointerId); if (!was) return
      const p = at(e), other = [...this.hands].find(q => q[0] !== e.pointerId)?.[1]
      if (other) { const a = Math.hypot(was.x - other.x, was.y - other.y), b = Math.hypot(p.x - other.x, p.y - other.y); if (a > 8) this.scale(b / a, (p.x + other.x) / 2, (p.y + other.y) / 2) }
      this.x -= (p.x - was.x) / this.k / (other ? 2 : 1); this.z -= (p.y - was.y) / this.k / (other ? 2 : 1)
      this.moved += Math.hypot(p.x - was.x, p.y - was.y); this.hands.set(e.pointerId, p)
    })
    const up = (e: PointerEvent) => { const p = this.hands.get(e.pointerId); if (!p) return; this.hands.delete(e.pointerId); if (this.moved < 9 && e.type === 'pointerup' && !this.hands.size) this.tap(p.x, p.y) }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up)
    cv.addEventListener('wheel', e => { e.preventDefault(); this.to = null; const r = cv.getBoundingClientRect(); this.scale(Math.exp(-e.deltaY * 0.0014), e.clientX - r.left, e.clientY - r.top) }, { passive: false })
  }

  screen(s: Screen) {
    this.open = s === 'banDo'
    if (!this.open) return
    const p = this.kit.host.s.self
    this.hands.clear(); this.to = null; this.choose(null); this.look()
    this.x = p.x; this.z = p.z
    // so much that the way of a morning fits on it
    this.k = clamp(Math.min(this.kit.w, this.kit.h) / 1100, this.least(), 1.4)
  }
  on() {}
  key(e: KeyboardEvent): boolean {
    const d = 90 / this.k, go = ({ ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d], KeyA: [-d, 0], KeyD: [d, 0], KeyW: [0, -d], KeyS: [0, d] } as Record<string, number[]>)[e.code]
    if (go) { const t = this.to ?? { x: this.x, z: this.z, k: this.k }; this.to = { x: t.x + go[0], z: t.z + go[1], k: t.k }; return true }
    if (e.code === 'Equal' || e.code === 'NumpadAdd') { this.zoom(1.6); return true }
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') { this.zoom(1 / 1.6); return true }
    return false
  }

  // ---------------------------------------------------------------- the sheet

  private least() { return Math.min(this.kit.w / (VIEW.x1 - VIEW.x0), this.kit.h / (VIEW.z1 - VIEW.z0)) * 0.98 }
  private zoom(f: number) {
    this.kit.tap('chon')
    const t = this.to ?? { x: this.x, z: this.z, k: this.k }, k = clamp(t.k * f, this.least(), 1.4), p = this.kit.host.s.self
    // nearly all of it: then all of it. And back again to where he stands
    this.to = k < this.least() * 1.7 && f < 1 ? { x: (VIEW.x0 + VIEW.x1) / 2, z: (VIEW.z0 + VIEW.z1) / 2, k: this.least() } : f > 1 && t.k <= this.least() * 1.02 && !this.pick ? { x: p.x, z: p.z, k } : { ...t, k }
  }
  private scale(f: number, px: number, py: number) {
    const k = clamp(this.k * f, this.least(), 1.4), wx = this.x + (px - this.kit.w / 2) / this.k, wz = this.z + (py - this.kit.h / 2) / this.k
    this.x = wx - (px - this.kit.w / 2) / k; this.z = wz - (py - this.kit.h / 2) / k; this.k = k
  }
  private tap(px: number, py: number) {
    let best: Mark | null = null, bd = 30
    for (const m of this.marks) { const d = Math.hypot(m.px - px, m.py - py) - (m.what === 'tuong' ? 8 : 0); if (d < bd) { bd = d; best = m } }
    if (best) this.kit.tap('chon')
    this.choose(best)
  }

  /** what is known and not yet painted */
  private look() {
    const { host } = this.kit, s = host.s
    if (this.of !== s) { this.of = s; this.known = 0; this.painted.clear(); this.queue.length = 0; ctx(this.land).clearRect(0, 0, this.land.width, this.land.height); ctx(this.fog).clearRect(0, 0, NI, NJ) }
    if (this.known === s.known.length) return
    const g = ctx(this.fog)
    g.fillStyle = '#000'
    for (; this.known < s.known.length; this.known++) {
      const k = s.known[this.known], i = Math.floor(k / 512) - 256 - I0, j = (k % 512) - 256 - J0
      if (i < 0 || j < 0 || i >= NI || j >= NJ) continue
      g.fillRect(i, j, 1, 1)
      // the edge of the mist is soft, so there is land under it a little farther
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = (j + b) * NI + i + a; if (i + a < 0 || j + b < 0 || i + a >= NI || j + b >= NJ || this.painted.has(q)) continue; this.painted.add(q); this.queue.push(q) }
    }
  }
  /** a square of the land, from the land itself */
  private paint(q: number) {
    const i = q % NI, j = (q / NI) | 0, g = ctx(this.land), im = g.createImageData(SIDE, SIDE), d = im.data, { land } = this.kit.host.w, x0 = (i + I0) * SQUARE, z0 = (j + J0) * SQUARE
    for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++) {
      const x = x0 + (a + 0.5) * DOT, z = z0 + (b + 0.5) * DOT, home = Math.abs(x) < HALF && Math.abs(z) < HALF, p = sketch(x, z), y = home ? land.y(x, z) : p.y, kind = home ? land.biomeAt(x, z) : p.kind, o = (b * SIDE + a) * 4, t = TONE[kind]
      if (!home && p.out) continue
      // the light comes from the north-west, as on every map
      const up = y - (home ? land.y(x - 7, z - 7) : sketch(x - 7, z - 7).y), l = kind === 'nuoc' ? clamp(1 + y * 0.02, 0.93, 1) : clamp(1 + up * 0.035, 0.72, 1.24) * (1 - Math.min(0.2, Math.max(0, y - 6) * 0.007))
      d[o] = t[0] * l; d[o + 1] = t[1] * l; d[o + 2] = t[2] * l; d[o + 3] = 255
    }
    g.putImageData(im, i * SIDE, j * SIDE)
  }

  private lines: { all: Path2D; coast: Path2D; rivers: Path2D } | null = null
  private outline() {
    if (this.lines) return this.lines
    const path = (l: readonly (readonly [number, number])[], p = new Path2D()) => { l.forEach(([x, z], i) => { const q = l[i + 1]; if (!i) p.moveTo(x, z); else if (q) p.quadraticCurveTo(x, z, (x + q[0]) / 2, (z + q[1]) / 2); else p.lineTo(x, z) }); return p }
    const all = path([...COAST, ...BORDER.slice(1)]); all.closePath()
    const rivers = new Path2D(); for (const r of RIVERS) path(r.p, rivers)
    return (this.lines = { all, coast: path(COAST), rivers })
  }

  update(dt: number) {
    if (!this.open) return
    const { kit } = this, { host, w, h } = kit, dpr = Math.min(2, devicePixelRatio || 1), cv = this.cv, s = host.s, me = s.self
    this.time += dt
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); this.over.width = cv.width; this.over.height = cv.height; this.paper = null }
    const t = this.to
    if (t) { this.x = damp(this.x, t.x, 9, dt); this.z = damp(this.z, t.z, 9, dt); this.k = damp(this.k, t.k, 9, dt); if (Math.abs(this.k / t.k - 1) < 0.004 && Math.hypot(this.x - t.x, this.z - t.z) * this.k < 0.5) this.to = null }
    this.x = clamp(this.x, VIEW.x0, VIEW.x1); this.z = clamp(this.z, VIEW.z0, VIEW.z1)
    this.look()
    // the land is painted a little at a time, for as long as a picture may take
    for (const over = performance.now() + 5; this.queue.length && performance.now() < over;) this.paint(this.queue.pop()!)

    const g = ctx(cv), k = this.k, X = (x: number) => (x - this.x) * k + w / 2, Y = (z: number) => (z - this.z) * k + h / 2, world = (c: Ctx) => c.setTransform(k * dpr, 0, 0, k * dpr, (w / 2 - this.x * k) * dpr, (h / 2 - this.z * k) * dpr)
    if (!this.paper) { const p = (this.paper = canvas(cv.width, cv.height)), q = ctx(p), r = new Rng(4); q.fillStyle = '#c9d3c4'; q.fillRect(0, 0, p.width, p.height); q.globalAlpha = 0.55; q.fillStyle = mat(q, 'giay', r); q.fillRect(0, 0, p.width, p.height) }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.paper, 0, 0)
    const { all, coast } = this.outline()
    // ---- what everybody has heard of
    world(g); g.lineJoin = 'round'
    g.lineWidth = 9 / k; g.strokeStyle = 'rgba(94,140,146,.2)'; g.stroke(coast); g.lineWidth = 4.5 / k; g.stroke(coast)
    g.fillStyle = '#e4d5ae'; g.fill(all); g.lineWidth = 1.6 / k; g.strokeStyle = 'rgba(70,48,30,.5)'; g.stroke(all)
    // ---- what he has seen
    const o = ctx(this.over); o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, cv.width, cv.height)
    world(o); o.imageSmoothingEnabled = true; o.filter = k > 0.12 ? `blur(${(3 * k * dpr).toFixed(1)}px)` : 'none'; o.drawImage(this.land, I0 * SQUARE, J0 * SQUARE, NI * SQUARE, NJ * SQUARE)
    o.filter = 'none'; o.globalCompositeOperation = 'destination-in'; o.drawImage(this.fog, I0 * SQUARE, J0 * SQUARE, NI * SQUARE, NJ * SQUARE)
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.over, 0, 0)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)

    // ---- words and signs
    g.textAlign = 'center'; g.textBaseline = 'middle'
    const word = (v: string, x: number, y: number, size: number, ink = '#2a1c12', a = 1, halo = 'rgba(243,232,204,.92)') => { g.globalAlpha = a; g.font = `800 ${size}px 'Phudu Variable', sans-serif`; g.lineWidth = size * 0.28; g.strokeStyle = halo; g.strokeText(v, x, y); g.fillStyle = ink; g.fillText(v, x, y); g.globalAlpha = 1 }
    // a word that would lie over another one, or over a face, is left out: a touch tells it all the same
    const taken: number[][] = [], hold = (x: number, y: number, hw: number, hh: number) => { if (taken.some(q => Math.abs(q[0] - x) < q[2] + hw && Math.abs(q[1] - y) < q[3] + hh)) return false; taken.push([x, y, hw, hh]); return true }
    const label = (v: string, x: number, y: number, size: number, ink?: string, a?: number) => { if (hold(x, y, v.length * size * 0.29, size * 0.55)) word(v, x, y, size, ink, a) }
    word('Biển Đông', X(2700), Y(1500), clamp(150 * k, 15, 44), '#2f5e66', 0.7, 'rgba(201,211,196,.6)')
    for (const q of ISLES) {
      const x = X(q.at[0]), y = Y(q.at[1]), r = clamp(26 * k, 2, 7)
      g.fillStyle = '#b98f52'; g.strokeStyle = 'rgba(70,48,30,.7)'; g.lineWidth = 1
      for (let i = 0; i < 9; i++) { const a = i * 2.4, d = r * 2.6 * Math.sqrt(i + 0.4); g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, r * (0.5 + 0.3 * (i % 3)), r * (0.35 + 0.2 * (i % 2)), a, 0, 7); g.fill(); g.stroke() }
      word(`Quần đảo ${q.name}`, x, y + r * 9 + 12, clamp(70 * k, 12, 20))
    }
    for (const q of NEARER) { const x = X(q.at[0]), y = Y(q.at[1]), r = Math.max(2.4, q.r * k); g.fillStyle = '#e4d5ae'; g.strokeStyle = 'rgba(70,48,30,.6)'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, y, r * 0.55, r, 0.25, 0, 7); g.fill(); g.stroke(); if (k > 0.13 && !host.w.roads.been(q.name)) word(q.name, x, y + r + 11, 12.5) }
    const marks: Mark[] = (this.marks = [])
    const goal = s.goal, mx = X(me.x), my = Y(me.z)
    if (goal) { const x = X(goal.x), y = Y(goal.z); g.setLineDash([7, 7]); g.lineDashOffset = -this.time * 16; g.lineWidth = 3; g.strokeStyle = DAY.son; g.beginPath(); g.moveTo(mx, my); g.lineTo(x, y); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(x, y, 20 + 3 * Math.sin(this.time * 4), 0, 7); g.stroke() }
    // the land that is ours, as a warm wash with a stitched edge
    { g.fillStyle = 'rgba(196,58,34,.13)'; g.strokeStyle = 'rgba(160,44,26,.75)'; g.lineWidth = 1.6; g.setLineDash([6, 5]); const own: [number, number, number][] = [[0, 0, host.w.lairs.reach()], ...forts(s).map((b): [number, number, number] => [b.x, b.z, LAND[b.level - 1]])]
      const all = new Path2D(); for (const [x, z, r] of own) { all.moveTo(X(x) + r * k, Y(z)); all.arc(X(x), Y(z), r * k, 0, 7) } g.fill(all)
      for (const [x, z, r] of own) for (let i = 0, n = 48; i < n; i++) { const a = (i / n) * 6.2832, b = a + 6.2832 / n, m = (a + b) / 2, px = x + Math.cos(m) * r, pz = z + Math.sin(m) * r; if (own.some(o => o[2] !== r && Math.hypot(px - o[0], pz - o[1]) < o[2]) || own.some(o => (o[0] !== x || o[1] !== z) && Math.hypot(px - o[0], pz - o[1]) < o[2])) continue; g.beginPath(); g.arc(X(x), Y(z), r * k, a, b); g.stroke() } g.setLineDash([]) }
    // places first, faces over them
    for (const p of PLACES) {
      if (p.name === 'Cổ Loa' || !host.w.roads.been(p.name)) continue
      const o = host.w.roads.post(p.name)!, x = X(o.x), y = Y(o.z)
      marks.push({ what: 'noi', name: p.name, x: o.x, z: o.z, px: x, py: y - 6 })
      if (x < -60 || y < -40 || x > w + 60 || y > h + 40) continue
      g.lineWidth = 2; g.strokeStyle = '#2a1c12'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 20); g.stroke()
      g.fillStyle = DAY.son; g.beginPath(); g.moveTo(x, y - 20); g.lineTo(x + 15, y - 15); g.lineTo(x, y - 9); g.closePath(); g.fill(); g.lineWidth = 1.3; g.stroke()
    }
    for (const b of forts(s)) {
      const x = X(b.x), y = Y(b.z), name = fortName(s, b); marks.push({ what: 'don', id: b.id, name, x: b.x, z: b.z, px: x, py: y - 4 })
      if (x < -60 || y < -40 || x > w + 60 || y > h + 40) continue
      // a tower between stakes
      g.fillStyle = '#e9b440'; g.strokeStyle = '#2a1c12'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - 11, y + 8); g.lineTo(x - 11, y - 2); g.lineTo(x - 5, y - 2); g.lineTo(x - 5, y - 9); g.lineTo(x - 8, y - 9); g.lineTo(x, y - 17); g.lineTo(x + 8, y - 9); g.lineTo(x + 5, y - 9); g.lineTo(x + 5, y - 2); g.lineTo(x + 11, y - 2); g.lineTo(x + 11, y + 8); g.closePath(); g.fill(); g.stroke()
      g.fillStyle = DAY.son; g.beginPath(); g.moveTo(x - 8, y - 9); g.lineTo(x, y - 17); g.lineTo(x + 8, y - 9); g.closePath(); g.fill(); g.stroke()
    }
    { const x = X(0), y = Y(0); marks.push({ what: 'nha', name: 'Cổ Loa', x: 0, z: 0, px: x, py: y }); const hot = danger(s)
      if (hot) { const q = (this.time * 0.8) % 1; g.globalAlpha = 1 - q; g.lineWidth = 3; g.strokeStyle = DAY.son; g.beginPath(); g.arc(x, y, 14 + q * 26, 0, 7); g.stroke(); g.globalAlpha = 1 }
      g.fillStyle = DAY.son; g.strokeStyle = '#2a1c12'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, r = i % 2 ? 10 : 15; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) } g.closePath(); g.fill(); g.stroke()
      g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(x, y, 5.4, 0, 7); g.fill(); label('Cổ Loa', x, y + 26, 17); hold(x, y, 15, 15) }
    // those who have declared themselves, on their way from where they set out
    { const r = s.life?.raid
      if (r && r.stage === 'tuyen') {
        const o = START[r.from], u = onTheWay(r, s.time), x0 = X(o[0]), y0 = Y(o[1]), x1 = X(0), y1 = Y(0), x = x0 + (x1 - x0) * u * 0.93, y = y0 + (y1 - y0) * u * 0.93, left = Math.max(0, r.at - s.time)
        g.setLineDash([9, 7]); g.lineDashOffset = -this.time * 14; g.lineWidth = 3.4; g.strokeStyle = 'rgba(38,58,98,.85)'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([])
        g.fillStyle = '#2b4f8c'; g.strokeStyle = '#1c1512'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y + 13); g.lineTo(x, y - 17); g.stroke(); g.beginPath(); g.moveTo(x, y - 18); g.lineTo(x + 21, y - 11); g.lineTo(x, y - 3); g.closePath(); g.fill(); g.stroke()
        label(`${r.title}, ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, x, y + 30, 15, '#22406f'); hold(x, y, 16, 16)
      } }
    for (const m of s.mates) {
      if (m.state !== 'xa' && m.state !== 'gap') continue
      let x = X(m.x), y = Y(m.z); const R = k > 0.16 ? 19 : 14
      if (x < -60 || y < -60 || x > w + 60 || y > h + 60) continue
      // those who live close together stand side by side
      for (let i = 0; i < 8 && marks.some(q => q.what !== 'noi' && Math.hypot(q.px - x, q.py - y) < R * 1.8); i++) { x += R * 1.5; if (i % 3 === 2) { x -= R * 4.5; y -= R * 1.7 } }
      marks.push({ what: 'tuong', name: HERO[m.id].name, x: m.x, z: m.z, hero: m.id, px: x, py: y })
      let im = this.faces.get(m.id); if (!im) { im = new Image(); im.src = picUrl(m.id); this.faces.set(m.id, im) }
      g.save(); g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = '#efe0ba'; g.fill(); g.clip()
      // somebody he has never met is only a shadow of a face
      if (m.state === 'xa') { g.globalAlpha = 0.62; g.filter = 'grayscale(1) contrast(.8)' }
      if (im.complete && im.naturalWidth) g.drawImage(im, x - R * 1.06, y - R * 1.0, R * 2.12, R * 2.12)
      g.restore()
      g.lineWidth = m.state === 'gap' ? 3.4 : 2.2; g.strokeStyle = m.state === 'gap' ? '#d8972a' : '#4a3524'; g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke()
    }
    // all the faces first, then the words between them: places, the generals, rivers
    for (const q of marks) if (q.what === 'tuong') hold(q.px, q.py, 13, 13)
    if (k > 0.11) for (const q of marks) if ((q.what === 'noi' && !ISLES.some(o => o.name === q.name)) || q.what === 'don') label(q.name, q.px, q.py + (q.what === 'don' ? 24 : 16), clamp(38 * k, 12, 17), q.what === 'don' ? '#8c2413' : undefined)
    if (k > 0.3) for (const q of marks) if (q.what === 'tuong') label(q.name, q.px, q.py + 28, 12.5)
    if (k > 0.3) for (const r of RIVERS) { const m = r.p[r.p.length >> 1]; if (host.w.roads.knows(m[0], m[1])) label(r.name, X(m[0]), Y(m[1]), clamp(30 * k, 11, 16), '#23606a', 0.9) }
    // himself, the way he looks
    g.save(); g.translate(mx, my); g.rotate(Math.PI - me.face); g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5.5); g.lineTo(-10, 11); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = '#2a1c12'; g.stroke(); g.lineWidth = 2.4; g.strokeStyle = '#fff6df'; g.stroke(); g.fillStyle = '#e9b440'; g.fill(); g.restore()
    const p = this.pick
    if (p) { const m = marks.find(q => q.what === p.what && q.name === p.name); if (m) { g.lineWidth = 3; g.strokeStyle = '#fff6df'; g.beginPath(); g.arc(m.px, m.py, (p.what === 'tuong' ? 24 : 26) + Math.sin(this.time * 5), 0, 7); g.stroke() } }
    this.home.hidden = host.w.roads.may('') === 'day' || host.w.land.shut
  }

  // ---------------------------------------------------------------- the slip about one of them

  private choose(m: Mark | null) {
    this.pick = m
    const c = this.card, { host } = this.kit
    c.n.hidden = !m
    if (!m) return
    const { roads } = host.w, me = host.s.self, d = Math.hypot(m.x - me.x, m.z - me.z), min = d / SELF.speed / 60
    const far = d < 40 ? 'Ngay gần đây' : BY_SEA.has(m.name) ? 'Phải đi thuyền' : min < 0.75 ? 'Đi bộ chưa đầy một phút' : `Đi bộ chừng ${Math.round(min)} phút`
    const to = m.what === 'nha' ? '' : m.what === 'don' ? '#' + m.id : m.what === 'tuong' ? HOMES[m.hero!]?.place ?? '' : m.name, why = m.what === 'tuong' && !HOMES[m.hero!] ? 'day' : roads.may(to)
    c.name(m.name); c.pic.hidden = m.what !== 'tuong'
    if (m.hero) { c.pic.style.backgroundImage = `url("${picUrl(m.hero)}")`; c.pic.classList.toggle('la', host.s.mates.find(q => q.id === m.hero)?.state === 'xa') }
    const fort = m.what === 'don' ? forts(host.s).find(b => b.id === m.id) : undefined, place = m.hero ? `Đợi ở ${HOMES[m.hero]?.place ?? 'Cổ Loa'}. ` : fort ? `Mỗi sáng ${goodsText(fortGives(host.w, fort))}. ` : ''
    c.say(place + (why && why !== 'day' && m.what !== 'tuong' ? WHY[why] : why === 'xa' ? WHY.xa : far))
    c.go.hidden = !!why; c.goSay(m.what === 'nha' ? 'Về Cổ Loa' : BY_SEA.has(m.name) ? 'Giong thuyền tới' : 'Phi ngựa tới')
    const g = host.s.goal; c.aimSay(g && g.name === m.name ? 'Thôi chỉ đường' : 'Chỉ đường')
  }
  private aim() {
    const m = this.pick, { host } = this.kit
    if (!m) return
    const on = host.s.goal?.name !== m.name
    host.s.goal = on ? { name: m.name, x: m.x, z: m.z } : null
    this.kit.tap('bam'); if (on) host.show('choi'); else this.choose(m)
  }
  private ride(to: string) {
    const { host } = this.kit
    if (host.cmd.ride(to)) { this.kit.tap('bam'); host.show('choi') } else { this.kit.tap('loi'); if (this.pick) this.card.say(WHY[host.w.roads.may(to)] ?? '') }
  }
}
