/** Desk, players, effects and ambience together on one audio clock: the live one in the game, an offline one in the lab. */
import type { GameState, SimEvent } from '../core/types.ts'
import type { Screen } from '../ui/host.ts'
import type { Bank } from './bank.ts'
import { Desk } from './desk.ts'
import { Band } from './band.ts'
import { Score } from './score.ts'
import { Sfx } from './sfx.ts'
import { Air } from './air.ts'
import { Tracks } from './tracks.ts'

export class Engine {
  readonly desk: Desk
  readonly band: Band
  readonly score: Score
  readonly sfx: Sfx
  readonly air: Air
  /** the recorded music; the lab goes without */
  readonly tracks: Tracks | null = null
  private bank: Bank
  private scr: Screen = 'mo'

  constructor(ctx: BaseAudioContext, bank: Bank, seed?: number, recorded = false) {
    this.bank = bank
    this.desk = new Desk(ctx)
    this.band = new Band(this.desk, bank)
    this.score = new Score(ctx, this.band, seed)
    if (recorded) { const t = (this.tracks = new Tracks(this.desk)); this.score.covered = s => t.covers(s) }
    this.sfx = new Sfx(this.desk, bank)
    this.air = new Air(this.desk, bank, this.sfx)
  }

  volume(music: number, sfx: number) { this.desk.volume(music, sfx) }
  ui(k: string) { this.sfx.ui(k) }
  on(e: SimEvent) {
    this.sfx.on(e)
    if (e.t === 'nuocRut') this.score.tide(false)
    else if (e.t === 'nuocDang') this.score.tide(true)
  }

  screen(s: Screen) {
    if (s === this.scr) return
    // a new game or back to the title: nothing of the old one may linger
    if (s === 'mo' || (s === 'choi' && this.scr !== 'dung')) this.sfx.hush()
    this.scr = s
    this.desk.close(s === 'dung')
    this.desk.hush(s === 'tho' ? 0.42 : 1)
  }

  update(dt: number, s: GameState, at: { x: number; z: number }) {
    if (!this.desk.hasHall) { const t = this.bank.peek('vang'); if (t) this.desk.hall(t) }
    const title = this.scr === 'mo' || this.scr === 'tho'
    this.score.update(dt, s, title)
    this.tracks?.update(this.scr === 'tho' ? 'tho' : this.score.want, this.score.heat, this.score.daylight)
    this.sfx.update(dt, s, at, this.scr === 'dung')
    this.air.update(dt, s, at, title)
  }
}
