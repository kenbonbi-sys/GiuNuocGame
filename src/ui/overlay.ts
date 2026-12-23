/** Marks over the world, on one canvas: health where it matters, and arrowheads at the edge toward what the camera does not see. */
import { BOSS_TITLE, ENEMY } from '../core/data.ts'
import { clamp } from '../core/math.ts'
import type { BuildKind, EnemyKind, GameState } from '../core/types.ts'
import type { Kit } from './kit.ts'

/** where the bar hangs, world units above the ground */
const TALL: Record<BuildKind, number> = { choiNo: 6.4, thanCo: 4.2, chieng: 4.6, baiCoc: 2, luyTre: 4, ruong: 1.6, nhaSan: 5, mieu: 4.6, loDuc: 4.4 }
/** and over the creatures */
const HEAD: Partial<Record<EnemyKind, number>> & Record<string, number> = { tom: 2.5, cua: 2.5, echNo: 2.4, maDa: 3, thuongLuong: 4.2, aoAnh: 2.8 }
const SECTORS = 24
const INK = '#1a0c08', GOLD = '#ecc063', SON = '#d8331f', SHELL = '#ebe0c4'

export class Overlay {
  readonly cv = document.createElement('canvas')
  private g = this.cv.getContext('2d')!
  private kit: Kit
  private k = 1
  private dirty = false
  /** foes out of view, counted by direction */
  private count = new Float32Array(SECTORS)
  private sx = new Float32Array(SECTORS)
  private sy = new Float32Array(SECTORS)
  private picked: number[] = []
  private time = 0
  /** what each bar still shows of the health just lost */
  private lag = new Map<number, number>()

  constructor(kit: Kit) { this.kit = kit; this.cv.className = 've' }

  resize() {
    this.k = Math.min(1.5, devicePixelRatio || 1)
    this.cv.width = Math.round(this.kit.w * this.k); this.cv.height = Math.round(this.kit.h * this.k)
  }
  clear() { if (this.dirty) { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.cv.width, this.cv.height); this.dirty = false } }

  update(s: GameState, dt: number) {
    this.mark(s, dt)
    // an empty sheet over the whole picture still has to be laid over it, so it is taken away
    if (this.dirty === this.cv.hidden) this.cv.hidden = !this.dirty
  }
  private mark(s: GameState, dt: number) {
    this.clear()
    this.time += dt
    if (s.phase !== 'dem' || s.finale) return
    const { host, u } = this.kit, g = this.g
    g.setTransform(this.k, 0, 0, this.k, 0, 0)
    for (const b of s.buildings) {
      if (b.ruined || b.hp >= b.maxHp) continue
      const p = host.project(b.x, s.tiles[b.tile].y + TALL[b.kind], b.z)
      if (p.on) this.bar(p.x, p.y, 44 * u, b.hp / b.maxHp, true, b.hurtT < 0.25)
    }
    this.count.fill(0); this.sx.fill(0); this.sy.fill(0)
    const w = this.kit.w, h = this.kit.h
    let bx = 0, by = 0, boss = ''
    if (this.lag.size > 160) this.lag.clear()
    const aim = this.kit.host.aimed()
    for (const e of s.enemies) {
      const big = BOSS_TITLE[e.kind], p = host.project(e.x, e.y + (big ? 3 : 1) + e.air, e.z)
      if (p.on) {
        if (big) continue
        const v = clamp(e.hp / e.maxHp), was = this.lag.get(e.id) ?? v, now = e.hurtT > 0.18 ? Math.max(v, was - dt * 1.6) : Math.max(v, was), mine = e.id === aim
        this.lag.set(e.id, now)
        if (v >= 1 && !mine && e.kind !== 'thuongLuong') continue
        const q = host.project(e.x, e.y + e.air + (HEAD[e.kind] ?? 2.6), e.z), w = (e.kind === 'thuongLuong' ? 60 : e.kind === 'cua' ? 40 : 30) * Math.max(u, 0.9)
        this.bar(q.x, q.y, w, v, false, e.hurtT < 0.1, now)
        if (mine && e.hurtT > 0.9) this.name(q.x, q.y - 6 * u, ENEMY[e.kind].name)
        continue
      }
      if (big) { bx = p.x; by = p.y; boss = ENEMY[e.kind].name; continue }
      const dx = p.x - w / 2, dy = p.y - h / 2, i = Math.floor(((Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1) * SECTORS), l = Math.hypot(dx, dy) || 1
      this.count[i]++; this.sx[i] += dx / l; this.sy[i] += dy / l
    }
    this.edges(boss, bx, by, s.drumHurtT < 1, host.project(0, s.tiles[0].y + 2, 0))
  }

  /** Neighbouring directions join up; the three fullest get an arrow. */
  private edges(boss: string, bx: number, by: number, struck: boolean, drum: { x: number; y: number; on: boolean }) {
    const { w, h } = this.kit, c = this.count, picked = this.picked
    picked.length = 0
    for (let n = 0; n < 3; n++) {
      let best = -1, top = 0
      for (let i = 0; i < SECTORS; i++) {
        const v = c[i] + c[(i + 1) % SECTORS] + c[(i + SECTORS - 1) % SECTORS]
        if (c[i] && v > top) { top = v; best = i }
      }
      if (best < 0) break
      let x = 0, y = 0
      for (const d of [-1, 0, 1]) { const i = (best + d + SECTORS) % SECTORS; x += this.sx[i]; y += this.sy[i]; c[i] = 0; this.sx[i] = this.sy[i] = 0 }
      this.arrow(x, y, 1, String(top), SON)
    }
    if (boss) this.arrow(bx - w / 2, by - h / 2, 1.35, boss, SHELL)
    if (struck && !drum.on) this.arrow(drum.x - w / 2, drum.y - h / 2, 1.5 + 0.2 * Math.sin(this.time * 16), 'Trống', GOLD)
  }

  /** A cut wedge at the edge of the clear part of the screen, with a word beside it. */
  private arrow(dx: number, dy: number, size: number, word: string, color: string) {
    const { w, h, u, form, touch } = this.kit, g = this.g, l = Math.hypot(dx, dy) || 1
    dx /= l; dy /= l
    const top = form === 'rong' ? 150 * u : form === 'thap' ? 92 : 168, low = form === 'rong' ? 150 * u : touch ? 98 : 110, side = 34 * u
    const cy = (top + h - low) / 2, rx = w / 2 - side, ry = (h - low - top) / 2
    const k = Math.min(rx / Math.max(Math.abs(dx), 1e-3), ry / Math.max(Math.abs(dy), 1e-3)), x = w / 2 + dx * k, y = cy + dy * k, r = 13 * size * u
    this.dirty = true
    g.save()
    g.translate(x, y); g.rotate(Math.atan2(dy, dx))
    const beat = 2 * Math.sin(this.time * 7)
    g.beginPath(); g.moveTo(r + beat, 0); g.lineTo(-r * 0.75 + beat, -r * 0.95); g.lineTo(-r * 0.3 + beat, 0); g.lineTo(-r * 0.75 + beat, r * 0.95); g.closePath()
    g.lineJoin = 'round'; g.lineWidth = 6 * u; g.strokeStyle = INK; g.stroke()
    g.lineWidth = 2.4 * u; g.strokeStyle = GOLD; g.stroke()
    g.fillStyle = color; g.fill()
    g.restore()
    g.font = `800 ${Math.round(Math.max(14, 16 * u * Math.min(size, 1.25)))}px "Phudu Variable"`
    g.textAlign = dx > 0.75 ? 'right' : dx < -0.75 ? 'left' : 'center'; g.textBaseline = 'middle'
    const tx = x - dx * r * 1.7, ty = y - dy * r * 1.9
    g.lineWidth = 5 * u; g.strokeStyle = INK; g.strokeText(word, tx, ty); g.fillStyle = SHELL; g.fillText(word, tx, ty)
  }

  private name(x: number, y: number, v: string) {
    const g = this.g
    g.font = `800 ${Math.round(Math.max(13, 14 * this.kit.u))}px "Phudu Variable"`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineJoin = 'round'
    g.lineWidth = 4 * this.kit.u; g.strokeStyle = INK; g.strokeText(v, x, y); g.fillStyle = SHELL; g.fillText(v, x, y)
  }

  /** Health on a lacquer splint: gold for ours, red for theirs. */
  private bar(x: number, y: number, w: number, v: number, ours: boolean, hit: boolean, was = v) {
    const g = this.g, h = 5.5 * this.kit.u
    this.dirty = true
    v = clamp(v); x = Math.round(x - w / 2); y = Math.round(y)
    g.fillStyle = INK; g.fillRect(x - 2, y - 2, w + 4, h + 4)
    g.fillStyle = '#4a2115'; g.fillRect(x, y, w, h)
    if (was > v) { g.fillStyle = '#ffe9b0'; g.fillRect(x, y, w * clamp(was), h) }
    g.fillStyle = hit ? '#fff3d6' : ours ? (v < 0.35 ? SON : GOLD) : SON
    g.fillRect(x, y, w * v, h)
  }
}
