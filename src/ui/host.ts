/** What the page gives the interface. main.ts implements it; the UI lab uses a mock. */
import type { BuildKind, Commands, EnemyKind, GameState, SpellKind } from '../core/types.ts'

export interface Settings {
  /** 0..1 */
  music: number
  /** 0..1 */
  sfx: number
  quality: 'auto' | 'thap' | 'cao'
  shake: boolean
}

export type Screen = 'mo' /* title */ | 'tho' /* the poem before the first morning */ | 'choi' /* playing */ | 'dung' /* paused */ | 'thang' | 'thua'

/** something to put on the ground: a building, or a step of earth */
export type Plan = BuildKind | 'dat'
/** what the hero can work on from where it stands */
export interface Near { kind: 'tre' | 'da' | 'dong' | 'nha'; say: string; x: number; y: number; z: number }

export interface Stats { nights: number; killed: number; built: number; impaled: number; time: number }

export interface UiHost {
  cmd: Commands
  settings: Settings
  /** call after changing `settings` */
  applySettings(): void

  /** first run, from the first morning */
  start(): void
  /** jump straight to a day with a village already built, 1..5 */
  startAt(night: number): void
  /** a game saved at an earlier dawn, if any */
  saved(): { night: number; endless: boolean } | null
  resumeSaved(): void
  /** play the current night again from its morning */
  retry(): void
  /** after winning: keep going, nights get harder forever */
  goEndless(): void
  toTitle(): void
  pause(on: boolean): void

  /** the tile in question: the one pointed at while something is being placed, or that of the opened building. -1 = none */
  tile(): number
  /** by night: the creature under the mouse, or -1 */
  aimed(): number
  /** what is being placed, or null */
  planning(): Plan | null
  plan(p: Plan | null): void
  /** may the thing being placed stand on this tile */
  allowed(tile: number): boolean
  /** put it down where the hero stands */
  placeHere(): void
  /** the tile of the building whose board is open, or -1 */
  opened(): number
  open(tile: number): void
  near(): Near | null
  /** the E key, or the thumb's button: work on what is near */
  use(): void
  /** on from the poem to the first morning */
  begin(): void
  tourNext(): void
  tourSkip(): void
  stats(): Stats

  /** left stick, x right, y down, length 0..1 */
  stick(x: number, y: number): void
  /** dash in the direction of travel */
  dash(): void
  /**
   * Spell buttons on touch. A plain tap casts at the best target near the hero. Dragging from the
   * button aims: dx, dy is the drag in CSS pixels; 'up' casts there, 'cancel' does nothing.
   */
  spell(k: SpellKind, ph: 'down' | 'move' | 'up' | 'cancel', dx: number, dy: number): void

  /** 0 = the scene is a day print, 1 = night lacquer; the interface changes its dress with it */
  night(): number
  /** picture of a building or a creature in the game's own print style, as a CSS image url, or null while not ready */
  portrait(k: BuildKind | EnemyKind): string | null
  /** world point to CSS pixels; `on` is false when it is off screen */
  project(x: number, y: number, z: number): { x: number; y: number; on: boolean }
}

/** What the light of the tour falls on: a part of the interface, a round of ground, the hero, or the hero and a place to go to. */
export interface Lit { mark?: string; hero?: boolean; at?: { x: number; y: number; z: number; r: number } }
/** One stop of the guided tour: a short line, how dark the rest is, and whether presses elsewhere are swallowed. */
export interface TourPage { id: string; text: string; /** keys to show, on desktop */ keys?: string[]; lit: Lit; dim: number; block?: boolean; /** goes on at any press */ tap?: boolean }

/** One line of guidance, chosen by the game. */
export interface Hint { id: string; text: string; /** key to press, shown as a keycap on desktop */ key?: string }

/**
 * The interface the page drives.
 * Keys: the interface listens for Esc / P (pause) and 1..9, 0 (the cards). Everything else
 * (WASD, mouse, E by day, Q E R F by night, Space, T for the drum) belongs to src/game/input.ts.
 */
export interface UiApi {
  screen(s: Screen): void
  /** every frame; must be cheap: touch the DOM only when a shown value changed */
  update(s: GameState, dt: number): void
  on(e: import('../core/types.ts').SimEvent): void
  hint(h: Hint | null): void
  tour(p: TourPage | null): void
  /** seconds into the reading of the poem */
  poem(t: number, mix?: number, flash?: number): void
  /** keep the picture on this canvas: the next scene of the film will rise through it */
  hold(from: HTMLCanvasElement): void
  /** true when touch controls are in use */
  touch(on: boolean): void
}
