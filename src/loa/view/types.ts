/** The picture, as the page (src/loa/game.ts) sees it. src/loa/view/view.ts exports `class View implements ViewApi`. */
import type { Stage, Rig } from '../../render/stage.ts'
import type { Ev, HeroId, Plan, World } from '../core/types.ts'
import type { Quality } from '../../view/view.ts'

/** 'tua' the title: a slow look at a finished citadel; 'choi' over the chieftain; 'xem' a glance at a place; 'thua', 'thang' the ends */
export type Shot = 'tua' | 'choi' | 'xem' | 'thua' | 'thang'

export interface ViewApi {
  readonly stage: Stage
  readonly rig: Rig
  /** 0 day .. 1 night round the heart */
  readonly night: number
  shakes: boolean
  /** the player's zoom, 0.45 close .. 1.9 far */
  zoom: number
  /** quarter turn of the camera round the chieftain, radians, eased */
  turn: number
  plan: Plan | null
  /** building with its board open, or -1 */
  opened: number
  talking: HeroId | null
  setShot(s: Shot, snap?: boolean): void
  /** looks at a place for some seconds, then back */
  glance(x: number, z: number, sec: number): void
  /** another game: forget what was in flight, build the new land */
  reset(w: World): void
  setQuality(q: Quality): void
  resize(): void
  on(e: Ev): void
  /** makes every model and pool, a piece at a time, behind the waiting page */
  build(): Generator<unknown>
  update(dt: number, real?: number): void
  /** the point of the ground under a pixel, and what stands there */
  pick(px: number, py: number, out: { x: number; z: number; work: number; mate: HeroId | null }): { x: number; z: number; work: number; mate: HeroId | null }
  project(x: number, y: number, z: number): { x: number; y: number; on: boolean }
}

/** Effects. src/loa/fx/fx.ts exports `class LoaFx implements FxApi`, made with the stage and the height of the ground. */
export interface FxApi {
  /** strongest shake asked for since last read */
  shake: number
  quality: number
  on(e: Ev): void
  /** every frame, before the stage renders; `at` is where the camera looks */
  update(dt: number, w: World, at: { x: number; z: number; r: number }): void
  /** ring for the reach of a building or a skill; null puts it out */
  range(q: { x: number; z: number; r: number; ok: boolean } | null): void
  clear(): void
}
