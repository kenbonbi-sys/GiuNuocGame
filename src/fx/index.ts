/**
 * All effects of the game, behind one door. The view calls `on` for every sim event and `update` once
 * per frame before rendering; nothing else is needed.
 */
import type { Stage } from '../render/stage.ts'
import type { GameState, SimEvent, SpellKind } from '../core/types.ts'
import { Press } from './press.ts'
import { pix } from './pool.ts'
import { Nui } from './nui.ts'
import { No } from './no.ts'
import { Xich } from './xich.ts'
import { Rong } from './rong.ts'
import { Pointer } from './pointer.ts'
import { Turn } from './turn.ts'
import { Air } from './air.ts'
import { Finale } from './finale.ts'
import * as fight from './fight.ts'
import * as village from './village.ts'

export interface Reticle { x: number; z: number; r: number; kind: SpellKind; ok: boolean }

export class Fx {
  /** strongest camera shake asked for since last read, 0..1.5; the view reads and zeroes it */
  get shake() { return this.press.shake }
  set shake(v: number) { this.press.shake = v }
  /** 0 low .. 1 full */
  get quality() { return this.press.quality }
  set quality(v: number) { this.press.quality = v }
  /** the figures that jump off whoever is hit; a film does without */
  numbers = true
  /** the dragon's mouth and how hard it drinks; the view sets it each frame */
  mouth = { x: 0, y: 0, z: 0, k: 0 }

  private press: Press
  private nui: Nui
  private no: No
  private xich: Xich
  private rong: Rong
  private mark: Pointer
  private turn: Turn
  private air: Air
  private finale: Finale
  private hoofs: village.Hoofs
  private s: GameState | null = null
  private aim: { kind: SpellKind | ''; since: number } = { kind: '', since: 0 }

  constructor(private stage: Stage, ground: (x: number, z: number) => number) {
    const p = this.press = new Press(stage, ground)
    this.nui = new Nui(p); this.no = new No(p); this.xich = new Xich(p); this.rong = new Rong(p)
    this.mark = new Pointer(p); this.turn = new Turn(p); this.air = new Air(p); this.finale = new Finale(p); this.hoofs = new village.Hoofs(p)
  }

  on(e: SimEvent) {
    const p = this.press
    switch (e.t) {
      case 'phep':
        switch (e.kind) {
          case 'nui': return this.nui.cast(e.x, e.y, e.z, e.r)
          case 'no': return this.no.cast(e.x, p.top(e.x, e.z), e.z, e.r)
          case 'xich': return this.xich.cast(e.x, p.top(e.x, e.z), e.z, e.r)
          case 'rong': return this.rong.cast()
        }
        return
      case 'ban': if (e.kind === 'troi') this.no.bolt(e); return fight.fire(p, e)
      case 'phunLua': return fight.lance(p, e)
      case 'trung': return fight.hit(p, e)
      case 'chet': return fight.die(p, e)
      case 'xien': return fight.impale(p, e)
      case 'macCan': return fight.strand(p, e)
      case 'noBung': return fight.burst(p, e)
      case 'bossDon': return fight.blow(p, e)
      case 'bossDen': return fight.arrive(p, e)

      case 'gat': return village.gather(p, e)
      case 'gop': return village.deliver(p, e)
      case 'thuLua': return village.harvest(p, e)
      case 'roi': return village.loot(p, e)
      case 'xay': return village.build(p, e)
      case 'suaNha': return village.mend(p, e)
      case 'nangDat': return village.raise(p, e)
      case 'danhNha': return village.struck(p, e)
      // by day a building only comes down because its owner sold it
      case 'sapNha': return village.collapse(p, e, this.s?.phase === 'ngay')
      case 'chiengVang': return village.gong(p, e)
      case 'maHien': return village.haunt(p, e)
      case 'danhTrong': return village.drumHurt(p, e)
      case 'tuongDau': return village.heroHurt(p, e)
      case 'tuongNga': return village.heroDown(p)
      case 'tuongDay': return village.heroUp(p)
      case 'lao': return village.dash(p, e)
      // buildings and spells are unlocked in the menus; a weapon is in his hands
      case 'moKhoa': if (e.weapon) village.armed(p); return

      case 'nuocDang': return this.turn.flood()
      case 'nuocRut': return this.turn.drain()
      case 'dotQuai': return this.turn.wave(e)
      case 'finaleNhip': return this.finale.heave()
      case 'pha':
        switch (e.phase) {
          case 'hoangHon': return this.turn.dusk()
          case 'rangDong': return this.turn.dawn()
          case 'thang': return this.turn.won()
          case 'thua': return this.turn.lost()
          case 'ngay': case 'dem': return // the world itself has just changed: let it be seen
        }
        return
      case 'khong': return // refused: the button and the sound say so, the world stays still
    }
  }

  /** aiming circle for a spell, different for each */
  reticle(r: Reticle | null) {
    const p = this.press
    if (!r) { this.aim.kind = ''; p.gr.drop(0); return }
    if (this.aim.kind !== r.kind) { this.aim.kind = r.kind; this.aim.since = p.now }
    p.gr.hold(0, r.kind, r.x, p.top(r.x, r.z), r.z, { ink: r.ok ? 'vang' : 'net', r1: r.r, turn: 0.25, p: [r.ok ? 1 : 0] }, this.aim.since)
  }

  /** faint ring showing a tower's reach */
  range(q: { x: number; z: number; r: number } | null) {
    const p = this.press
    if (q) p.gr.hold(1, 'tam', q.x, p.top(q.x, q.z), q.z, { ink: 'vang', r1: q.r, turn: 0.06, p: [1] }, 0)
    else p.gr.drop(1)
  }

  /** friendly bouncing marker of the tutorial */
  pointer(p: { x: number; y: number; z: number } | null) { this.mark.set(p) }

  update(dt: number, s: GameState) {
    const cam = this.stage.camera, h = s.hero, p = this.press
    pix.value = 2 * Math.tan((cam.fov * Math.PI) / 360) * (this.stage.fxU.uPx.value.y as number)
    p.sp.hero.set(h.x, h.y + 1.3, h.z)
    p.sp.drum.set(0, p.ground(0, 0) + 1.6, 0)
    p.foes = s.enemies; this.s = s
    // where the camera looks, on the ground
    const m = cam.matrixWorld.elements, t = Math.min(140, (m[13] - 3) / Math.max(0.12, m[9]))
    p.look.x = m[12] - m[8] * t; p.look.z = m[14] - m[10] * t; p.look.r = Math.min(46, Math.max(24, t * 0.52))
    this.nui.update(); this.no.update(dt); this.xich.update(dt, s); this.rong.update(dt, this.mouth)
    this.mark.update(dt, s); this.turn.update(dt, s); this.air.update(dt, s); this.finale.update(dt, s); this.hoofs.update(h)
    p.update()
    p.num.mesh.visible = this.numbers
  }

  clear() {
    this.press.clear()
    for (const part of [this.nui, this.no, this.xich, this.rong, this.mark, this.turn, this.air, this.finale, this.hoofs]) part.clear()
  }
}
