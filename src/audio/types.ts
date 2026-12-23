/** What the page gives and asks of the sound. src/audio/index.ts exports `class Sound implements SoundApi`. */
import type { GameState, SimEvent } from '../core/types.ts'
import type { Screen } from '../ui/host.ts'

export interface SoundApi {
  /** call from a user gesture; safe to call many times. Before the first call nothing may touch AudioContext */
  unlock(): void
  /** 0..1 each */
  volume(music: number, sfx: number): void
  on(e: SimEvent): void
  /** every frame, also while paused or on the title (dt still runs). `at` is where the camera looks */
  update(dt: number, s: GameState, at: { x: number; z: number }): void
  screen(s: Screen): void
  /** clicks and other sounds of the interface */
  ui(kind: 'bam' /* press */ | 'chon' /* hover, select */ | 'mo' /* panel opens */ | 'dong' /* closes */ | 'loi' /* refused */): void
}
