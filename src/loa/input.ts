/**
 * Keyboard, mouse and touch, turned into intentions. Knows the page and the camera, not the rules: what a press on the
 * ground means (a blow, a wall, a talk) is decided by whoever made it (game.ts).
 */
import type { HeroId } from './core/types.ts'
import type { ViewApi } from './view/types.ts'
import { clamp } from '../core/math.ts'

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
}
const SKILL: Record<string, 0 | 1 | 2> = { KeyQ: 0, KeyR: 1, KeyF: 2 }
/** a thumb that travels less than this has tapped */
const TAP = 12
/** seconds between two asks while E stays down */
const AGAIN = 0.22
/** how far the camera turns for a pixel of the wheel button's drag, and for a press of , or . */
const DRAG = 0.0065, QUARTER = Math.PI / 4
const NEAR = 0.45, FAR = 1.9

/** a point of the ground and what stands there */
export interface Spot { x: number; z: number; work: number; mate: HeroId | null }

export interface InputEvents {
  /** first sign of life from the player, needed to start the sound */
  wake(): void
  touch(on: boolean): void
  /** the left button or a finger goes down on the world: true if it meant something there, false if it is the start of a blow */
  press(at: Spot, shift: boolean): boolean
  /** it moves on over the ground, and comes up again; only after a press that meant something */
  drag(at: Spot): void
  lift(at: Spot, shift: boolean): void
  /** right button or Esc: true if there was something to call off */
  cancel(): boolean
  /** E goes down; `again`: it is still down, go on with what goes on by itself */
  use(again: boolean): void
  /** R: true while it turns what is being placed */
  turn(): boolean
  /** along the way of travel, in the world; 0, 0 = straight ahead */
  dash(dx: number, dz: number): void
  /** a skill toward a point of the ground */
  cast(key: 0 | 1 | 2, x: number, z: number): void
  /** the best place for that skill when nobody points: written into `out` */
  best(key: 0 | 1 | 2, out: { x: number; z: number }): void
  /** where the chieftain is */
  self(): { x: number; z: number }
}

export class Input {
  /** true while the game takes orders */
  live = false
  touching = false
  /** what the hand points at; only good while `pointing` */
  readonly spot: Spot = { x: 0, z: 0, work: -1, mate: null }
  /** direction of travel in the world, 0..1; written by `update` */
  readonly go = { x: 0, z: 0 }
  private held = new Set<string>()
  private stick = { x: 0, y: 0 }
  private mouse = { x: 0, y: 0, on: false }
  /** the left button is down on the world for a blow; the thumb is on the button for it */
  private blow = false
  private thumb = false
  /** pointer that is busy with something other than a blow, or -1 */
  private busy = -1
  /** the finger that is busy has moved here since the last frame */
  private finger = { x: 0, y: 0, moved: false }
  /** the wheel button is down: pointer and where it was */
  private wheel = { id: -1, x: 0 }
  private useT = 0
  private aim: { key: 0 | 1 | 2; moved: boolean; x: number; z: number } | null = null
  private view: ViewApi
  private out: InputEvents
  private at: Spot = { x: 0, z: 0, work: -1, mate: null }

  constructor(canvas: HTMLCanvasElement, view: ViewApi, out: InputEvents) {
    this.view = view; this.out = out
    addEventListener('keydown', e => this.down(e))
    addEventListener('keyup', e => { this.held.delete(e.code) })
    // a key let go while the page is away is never heard of: forget all of them, the ones still down report again by themselves
    addEventListener('blur', () => this.drop(true))
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.drop(true) })
    addEventListener('pointerdown', e => { out.wake(); this.device(e.pointerType === 'touch') }, true)
    addEventListener('pointermove', e => this.move(e))
    document.documentElement.addEventListener('pointerleave', () => { this.mouse.on = false })
    canvas.addEventListener('pointerdown', e => {
      if (!this.live) return
      // the way back up is heard even when it happens outside the window
      try { canvas.setPointerCapture(e.pointerId) } catch { /* an old pointer */ }
      if (e.button === 1) { e.preventDefault(); this.wheel = { id: e.pointerId, x: e.clientX }; return }
      if (e.button === 2) { this.lose(e, true); out.cancel(); return }
      if (e.button !== 0 || this.busy >= 0) return
      const at = view.pick(e.clientX, e.clientY, this.at)
      if (out.press(at, e.shiftKey)) { this.busy = e.pointerId; this.finger.moved = false }
      else if (e.pointerType !== 'touch') this.blow = true
    })
    const up = (e: PointerEvent, lost: boolean) => {
      if (e.pointerId === this.wheel.id && e.button !== 0) this.wheel.id = -1
      if (e.button === 0 || lost) this.lose(e, lost)
    }
    addEventListener('pointerup', e => up(e, false))
    addEventListener('pointercancel', e => up(e, true))
    canvas.addEventListener('contextmenu', e => e.preventDefault())
    // A finger on the world is a pointer and nothing else. Without this the browser sends a click after it, and that click hits
    // whatever has come up under the finger meanwhile: a board closed by a tap, and the horn blown by the same tap
    canvas.addEventListener('touchstart', e => e.preventDefault(), { passive: false })
    // the wheel button must not start the browser's own scrolling
    canvas.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault() })
    canvas.addEventListener('wheel', e => { if (this.live) view.zoom = clamp(view.zoom * Math.exp(Math.sign(e.deltaY) * 0.09), NEAR, FAR) }, { passive: true })
  }

  /** the button is up, or its pointer is gone */
  private lose(e: PointerEvent, lost: boolean) {
    if (e.pointerType !== 'touch') this.blow = false
    if (this.busy !== e.pointerId) return
    this.busy = -1
    if (!lost && this.live) this.out.lift(this.view.pick(e.clientX, e.clientY, this.at), e.shiftKey)
  }

  private device(touch: boolean) {
    if (touch === this.touching) return
    this.touching = touch
    this.mouse.on = false; this.blow = false
    this.out.touch(touch)
  }

  private move(e: PointerEvent) {
    if (e.pointerType !== 'touch') {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.on = true
      // while one button is down the others make no press of their own, only a move that names them; and one may come up where nobody told us
      if (e.button === 2 && e.buttons & 2 && this.live) { this.lose(e, true); this.out.cancel() }
      if (e.button === 1 && e.buttons & 4 && this.live) this.wheel = { id: e.pointerId, x: e.clientX }
      if (this.blow && !(e.buttons & 1)) this.blow = false
      if (e.pointerId === this.wheel.id) {
        if (!(e.buttons & 4)) this.wheel.id = -1
        else { this.view.turn -= (e.clientX - this.wheel.x) * DRAG; this.wheel.x = e.clientX }
      }
    }
    if (e.pointerId === this.busy) { this.finger.x = e.clientX; this.finger.y = e.clientY; this.finger.moved = true }
  }

  private down(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    // remembered even while a page is open over the game, so that he walks on when it closes with the key still down
    if (MOVE[e.code] || e.code === 'KeyE') this.held.add(e.code)
    // the interface hears a key first and keeps it when it was meant for it (ui/index.ts lists them)
    if (!this.live || e.defaultPrevented) return
    if (MOVE[e.code]) { this.device(false); e.preventDefault(); return }
    if (e.code === 'Space' || e.code === 'Tab') e.preventDefault()
    if (e.repeat) return
    if (e.code === 'KeyE') { this.useT = 0.35; this.out.use(false); return }
    if (e.code === 'Space') { this.dash(); return }
    if (e.code === 'Comma' || e.code === 'Period') { this.view.turn += e.code === 'Comma' ? -QUARTER : QUARTER; return }
    if (e.code === 'KeyR' && this.out.turn()) return
    const k = SKILL[e.code]
    if (k !== undefined) {
      const p = this.at
      if (this.pointing) this.view.pick(this.mouse.x, this.mouse.y, p); else this.out.best(k, p)
      this.out.cast(k, p.x, p.z)
    }
  }

  /** Nothing is down any more. `keys`: not even on the keyboard; otherwise those that are still down stay so */
  drop(keys = false) {
    if (keys) this.held.clear()
    this.blow = this.thumb = false
    this.busy = this.wheel.id = -1
    this.stick.x = this.stick.y = 0
    this.aim = null
  }

  /** there is a hand on the ground: a mouse over the world */
  get pointing() { return this.mouse.on && !this.touching }
  get firing() { return this.live && (this.blow || this.thumb) }

  // ---- called by the interface on touch screens

  setStick(x: number, y: number) { this.stick.x = x; this.stick.y = y }
  setFire(on: boolean) { this.thumb = on && this.live }

  dash() { this.steer(); this.out.dash(this.go.x, this.go.z) }

  /** A tap casts at the thick of them, a drag from the button aims. */
  skill(key: 0 | 1 | 2, ph: 'down' | 'move' | 'up' | 'cancel', dx: number, dy: number) {
    if (!this.live || ph === 'cancel') { this.aim = null; return }
    if (ph === 'down') { const a = { key, moved: false, x: 0, z: 0 }; this.out.best(key, a); this.aim = a; return }
    const a = this.aim
    if (!a || a.key !== key) return
    if (Math.hypot(dx, dy) > TAP) a.moved = true
    if (a.moved) {
      // a short drag of the thumb covers the whole screen; depth is foreshortened, so stretch it back
      const r = this.view.rig, h = this.out.self(), unit = (2 * r.dist * Math.tan((r.fov * Math.PI) / 360)) / innerHeight * 2.6
      const x = dx * unit, y = (dy * unit) / Math.max(0.3, Math.sin(r.pitch)), c = Math.cos(r.yaw), s = Math.sin(r.yaw)
      a.x = h.x + c * x + s * y; a.z = h.z - s * x + c * y
    }
    if (ph !== 'up') return
    this.aim = null
    if (!a.moved) this.out.best(key, a)
    this.out.cast(key, a.x, a.z)
  }

  // ---- every frame

  /** the way of travel: up on the screen is away from the camera, however it is turned */
  private steer() {
    let x = this.stick.x, y = this.stick.y
    for (const c of this.held) { const m = MOVE[c]; if (m) { x += m[0]; y += m[1] } }
    const l = Math.hypot(x, y)
    if (l > 1) { x /= l; y /= l }
    const a = this.view.rig.yaw, c = Math.cos(a), s = Math.sin(a)
    this.go.x = c * x + s * y; this.go.z = c * y - s * x
  }

  update(dt: number) {
    if (!this.live) { this.go.x = this.go.z = 0; this.blow = this.thumb = false; return }
    this.steer()
    if (this.pointing) this.view.pick(this.mouse.x, this.mouse.y, this.spot)
    if (this.busy >= 0) {
      // under a mouse that stands still the ground moves on with the camera; a finger that rests stays where it was
      if (!this.touching) this.out.drag(this.spot)
      else if (this.finger.moved) { this.finger.moved = false; this.out.drag(this.view.pick(this.finger.x, this.finger.y, this.at)) }
    }
    if (this.held.has('KeyE') && (this.useT -= dt) <= 0) { this.useT = AGAIN; this.out.use(true) }
  }
}
