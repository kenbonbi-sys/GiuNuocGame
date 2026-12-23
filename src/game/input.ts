/** Keyboard, mouse and touch, turned into intentions. Knows the page and the camera, not the rules. */
import type { SpellKind } from '../core/types.ts'
import { SPELL, SPELL_ORDER } from '../core/data.ts'
import { clamp } from '../core/math.ts'
import type { View } from '../view/view.ts'
import type { Sim } from '../sim/sim.ts'

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
}
const CAST: Record<string, SpellKind> = Object.fromEntries(SPELL_ORDER.map(k => ['Key' + SPELL[k].key, k]))
/** a finger that travels less than this has tapped */
const TAP = 12

export interface InputEvents {
  /** a tap or click on the world */
  tap(tile: number): void
  /** E by day */
  use(): void
  /** right button: true if there was something to call off */
  cancel(): boolean
  /** beat the drum: T by day, almost anything in the finale */
  beat(): void
  /** first sign of life from the player, needed to start the sound */
  wake(): void
  touch(on: boolean): void
}

export class Input {
  /** true while the game takes orders */
  live = false
  touching = false
  private held = new Set<string>()
  private stick = { x: 0, y: 0 }
  private mouse = { x: 0, y: 0, on: false }
  private ground = { x: 0, z: 0, tile: -1 }
  private aim: { k: SpellKind; x: number; z: number; by: 'key' | 'touch'; moved: boolean } | null = null
  private press: { id: number; x: number; y: number; t: number } | null = null
  private view: View
  private out: InputEvents

  constructor(canvas: HTMLCanvasElement, view: View, out: InputEvents) {
    this.view = view; this.out = out
    addEventListener('keydown', e => this.key(e))
    addEventListener('keyup', e => { this.held.delete(e.code); if (this.aim?.by === 'key' && CAST[e.code] === this.aim.k) this.release() })
    addEventListener('blur', () => { this.held.clear(); this.drop() })
    addEventListener('pointerdown', e => { out.wake(); this.device(e.pointerType === 'touch') }, true)
    addEventListener('pointermove', e => { if (e.pointerType !== 'touch') { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.on = true } })
    document.documentElement.addEventListener('pointerleave', () => { this.mouse.on = false })
    canvas.addEventListener('pointerdown', e => {
      this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }
      if (e.button === 2 && this.live) { if (!out.cancel()) this.dashTo(e.clientX, e.clientY) }
      else if (this.live && this.sim.s.finale) out.beat()
    })
    canvas.addEventListener('pointerup', e => {
      const p = this.press
      this.press = null
      if (!this.live || !p || p.id !== e.pointerId || e.button === 2 || Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP || performance.now() - p.t > 600) return
      out.tap(view.pick(e.clientX, e.clientY, { x: 0, z: 0, tile: -1 }).tile)
    })
    canvas.addEventListener('contextmenu', e => e.preventDefault())
    canvas.addEventListener('wheel', e => { if (this.live) view.zoom = clamp(view.zoom * Math.exp(Math.sign(e.deltaY) * 0.09), 0.62, 1.5) }, { passive: true })
  }

  private get sim(): Sim { return this.view.sim }

  private device(touch: boolean) {
    if (touch === this.touching) return
    this.touching = touch
    this.mouse.on = false
    this.out.touch(touch)
  }

  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    this.out.wake()
    const s = this.sim.s, cast = CAST[e.code]
    if (!this.live) return
    if (MOVE[e.code]) { this.device(false); this.held.add(e.code); e.preventDefault(); return }
    if (e.code === 'Space') e.preventDefault()
    if (e.repeat) return
    if (s.finale && (e.code === 'Space' || e.code === 'KeyT' || e.code === 'Enter')) { this.out.beat(); return }
    if (e.code === 'KeyE' && s.phase === 'ngay') { this.out.use(); return }
    if (e.code === 'KeyT') { if (s.phase === 'ngay') this.out.beat(); return }
    if (e.code === 'Space') { this.dash(); return }
    if (cast && s.phase === 'dem' && !s.finale) {
      if (!s.spells[cast].unlocked) return
      this.follow()
      this.aim = { k: cast, x: this.ground.x, z: this.ground.z, by: 'key', moved: true }
    }
  }

  // ---- called by the interface on touch screens

  setStick(x: number, y: number) { this.stick.x = x; this.stick.y = y }

  dash() {
    const v = this.vector()
    this.sim.dash(v.x, v.y)
  }
  private dashTo(px: number, py: number) {
    const p = this.view.pick(px, py, { x: 0, z: 0, tile: -1 }), h = this.sim.s.hero
    this.sim.dash(p.x - h.x, p.z - h.z)
  }

  /** Spell button on touch: tap for the best target, drag to aim. */
  spell(k: SpellKind, ph: 'down' | 'move' | 'up' | 'cancel', dx: number, dy: number) {
    if (!this.live || ph === 'cancel') { this.drop(); return }
    const s = this.sim.s
    if (s.phase !== 'dem' || s.finale) return
    if (ph === 'down') { const p = this.best(k); this.aim = { k, ...p, by: 'touch', moved: false }; return }
    if (!this.aim || this.aim.k !== k) return
    if (Math.hypot(dx, dy) > TAP) this.aim.moved = true
    if (this.aim.moved) {
      // a short drag of the thumb covers the whole screen; depth is foreshortened, so stretch it back
      const r = this.view.rig, unit = (2 * r.dist * Math.tan((r.fov * Math.PI) / 360)) / innerHeight * 2.6
      this.aim.x = s.hero.x + dx * unit; this.aim.z = s.hero.z + (dy * unit) / Math.sin(r.pitch)
    }
    if (ph === 'up') this.release()
  }

  /** Cast where the circle is. */
  private release() {
    const a = this.aim
    this.drop()
    if (a && this.live) this.sim.cast(a.k, a.x, a.z)
  }
  drop() { this.aim = null; this.view.fx.reticle(null) }

  /** The densest knot of foes the hero can see, or the ground just ahead. */
  private best(k: SpellKind) {
    const { sim } = this, h = sim.s.hero, r = SPELL[k].r
    let x = h.x + Math.sin(h.face) * 6, z = h.z + Math.cos(h.face) * 6, top = 0
    for (const f of sim.foes) {
      const d = Math.hypot(f.x - h.x, f.z - h.z)
      if (d > 24 || f.tile < 0) continue
      let n = 1 - d * 0.02
      for (const q of sim.foes) if (q !== f && Math.hypot(q.x - f.x, q.z - f.z) < r) n++
      if (n > top) { top = n; x = f.x; z = f.z }
    }
    return { x, z }
  }

  // ---- every frame

  private vector() {
    let x = this.stick.x, y = this.stick.y
    for (const c of this.held) { x += MOVE[c][0]; y += MOVE[c][1] }
    const l = Math.hypot(x, y)
    return l > 1 ? { x: x / l, y: y / l } : { x, y }
  }

  /** the ground under the mouse, or null without one */
  spot() { return this.mouse.on && !this.touching ? this.ground : null }
  /** the tile under the mouse, or the one the hero stands on when there is no mouse */
  over() { const h = this.sim.s.hero; return this.mouse.on && !this.touching ? this.ground.tile : this.touching ? -1 : this.sim.tileAt(h.x, h.z) }

  private follow() { if (this.mouse.on) this.view.pick(this.mouse.x, this.mouse.y, this.ground) }

  update() {
    const inp = this.sim.input, s = this.sim.s
    if (!this.live) { inp.mx = inp.mz = 0; inp.hasAim = false; return }
    const v = this.vector()
    inp.mx = v.x; inp.mz = v.y
    this.follow()
    inp.hasAim = this.mouse.on && !this.touching
    inp.aimX = this.ground.x; inp.aimZ = this.ground.z

    const a = this.aim
    if (!a) return
    if (s.phase !== 'dem' || s.finale) { this.drop(); return }
    if (a.by === 'key') { a.x = this.ground.x; a.z = this.ground.z }
    else if (!a.moved) Object.assign(a, this.best(a.k))
    const sp = s.spells[a.k], tile = this.sim.tileAt(a.x, a.z), t = this.sim.board.tiles[tile]
    const lifts = a.k === 'nui' && t && t.kind !== 'san'
    this.view.fx.reticle({
      x: lifts ? t.cx : a.x, z: lifts ? t.cz : a.z, r: SPELL[a.k].r, kind: a.k,
      ok: sp.cd <= 0 && s.linh >= sp.cost && s.hero.down <= 0 && (a.k !== 'nui' || !!lifts),
    })
  }
}
