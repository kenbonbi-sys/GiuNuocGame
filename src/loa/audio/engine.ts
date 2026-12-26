/** Desk, music, effects and surroundings together on one audio clock: the live one in the game, an offline one in the lab. */
import { Desk } from '../../audio/desk.ts'
import type { Ev, Screen, World } from '../core/types.ts'
import { Air } from './air.ts'
import { Ears, type At } from './ears.ts'
import { Hits } from './hits.ts'
import type { Larder } from './larder.ts'
import { Music } from './music.ts'

/** boards that lie over the game: it goes on behind a closed door */
const BOARD = (s: Screen) => s === 'dung' || s === 'cay' || s === 'tuong' || s === 'sach'

export class Engine {
  readonly desk: Desk
  readonly ears = new Ears()
  readonly hits: Hits
  readonly air: Air
  readonly music: Music
  private larder: Larder
  private scr: Screen = 'mo'
  private w: World | null = null

  constructor(ctx: BaseAudioContext, larder: Larder, recorded = false, seed?: number) {
    this.larder = larder
    this.desk = new Desk(ctx)
    this.hits = new Hits(this.desk, larder, this.ears)
    this.air = new Air(this.desk, larder, this.hits, this.ears)
    this.music = new Music(this.desk, larder, this.ears, recorded, seed)
  }

  volume(music: number, sfx: number) { this.desk.volume(music, sfx) }
  ui(k: string) { this.hits.ui(k) }
  /** the title may show a village at work and at war; it does so without a sound */
  on(e: Ev) { if (this.scr !== 'mo') this.hits.on(e, BOARD(this.scr)) }

  screen(s: Screen) {
    if (s === this.scr) return
    if (s === 'mo' || (s === 'choi' && !BOARD(this.scr))) this.hits.hush()
    this.scr = s
    this.desk.close(BOARD(s))
  }

  update(dt: number, w: World, at: At) {
    if (!this.desk.hasHall) { const t = this.larder.peek('vang'); if (t) this.desk.hall(t) }
    if (w !== this.w) { this.w = w; this.ears.reset(); this.hits.hush() }
    const title = this.scr === 'mo'
    this.ears.update(dt, w, at)
    this.music.update(dt, w, title, this.scr === 'thang' || this.scr === 'thua' ? this.scr : '')
    this.hits.update(dt, w, at, title || BOARD(this.scr))
    this.air.update(dt, w, title)
  }
}
