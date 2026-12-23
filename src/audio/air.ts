/** The air around the drum: water, insects, birds, frogs, rain and thunder. It listens to the state and answers. */
import type { GameState } from '../core/types.ts'
import { SPELL_T } from '../core/data.ts'
import { clamp, damp, smooth } from '../core/math.ts'
import type { Bank } from './bank.ts'
import { db, type Desk } from './desk.ts'
import { Loop } from './loop.ts'
import type { Sfx } from './sfx.ts'

const BIRDS = ['cuGay', 'chaoMao', 'chichBong', 'saoSau'], FROGS = ['ech', 'nhai', 'ech']
const any = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
const between = (a: number, b: number) => a + (b - a) * Math.random()

export class Air {
  private sfx: Sfx
  private l: Record<'nuocVo' | 'veSau' | 'de' | 'mua' | 'nuocLen' | 'nuocXuong' | 'rongHut', Loop>
  private t = 0
  private bird = 3
  private frog = 4
  private boom = 9
  private rain = 0
  /** 1 = nobody about, the frogs sing; 0 = something is moving in the dark */
  calm = 1

  constructor(desk: Desk, bank: Bank, sfx: Sfx) {
    this.sfx = sfx
    const loop = (n: string) => new Loop(desk.ctx, bank, n, desk.air, desk.airWet)
    this.l = { nuocVo: loop('nuocVo'), veSau: loop('veSau'), de: loop('de'), mua: loop('mua'), nuocLen: loop('nuocLen'), nuocXuong: loop('nuocXuong'), rongHut: loop('rongHut') }
  }

  update(dt: number, s: GameState, at: { x: number; z: number }, title: boolean) {
    this.t += dt
    const l = this.l, day = title || s.phase === 'ngay', night = !title && (s.phase === 'dem' || s.phase === 'thua'), dawn = !title && (s.phase === 'rangDong' || s.phase === 'thang')
    const storm = !night ? 0 : s.finale ? 1 : clamp((s.night - 1) * 0.16 + Math.max(0, s.water - 1.4) * 0.14)
    let near = 60
    if (night) for (const e of s.enemies) near = Math.min(near, Math.hypot(e.x - at.x, e.z - at.z), Math.hypot(e.x, e.z) + 6)
    const calm = !night ? 1 : smooth(15, 34, near)
    this.calm = damp(this.calm, calm, calm < this.calm ? 3 : 0.35, dt)
    this.rain = damp(this.rain, smooth(0.12, 0.9, storm), 0.4, dt)

    // the sea against the stones; nearer the rim it is nearer the ear
    const rim = smooth(6, 34, Math.hypot(at.x, at.z))
    l.nuocVo.set(db(title ? -10 : -17 + rim * 7) * (s.phase === 'thua' && !title ? 0.4 : 1), 1.2)
    // cicadas come in long waves and stop dead when the drum is struck
    const wave = 0.5 + 0.5 * Math.sin(this.t * 0.19) * Math.sin(this.t * 0.071 + 1)
    l.veSau.set(day && !title ? db(-27) * smooth(0.25, 0.8, wave) : 0, day ? 1.6 : 0.12)
    l.de.set(night || (title && wave > 0.6) ? db(title ? -30 : -21) * this.calm * (1 - this.rain * 0.8) : 0, 0.5)
    l.mua.set(this.rain > 0.02 ? db(-24 + 13 * this.rain) : 0, 0.8)

    // the tide itself: heavy swells as it climbs, sucked gravel as it goes
    const v = title ? 0 : s.waterV
    l.nuocLen.set(v > 0.03 ? db(-7) * clamp(v / 0.32) ** 0.7 : 0, 0.7)
    l.nuocXuong.set(v < -0.03 ? db(-9) * clamp(-v / 0.32) ** 0.7 : 0, 0.6)
    const left = s.dragon
    l.rongHut.set(!title && left > 0.9 && left < SPELL_T.rong.end - SPELL_T.rong.drink ? db(-3) : 0, 0.35)

    if (day || dawn) {
      if ((this.bird -= dt) < 0) {
        this.bird = title ? between(5, 12) : dawn ? between(0.7, 2) : between(2.2, 7.5)
        const pan = between(-0.8, 0.8), k = any(BIRDS)
        if (this.sfx.hit(k, { pan, db: between(-5, 0) - (title ? 4 : 0) }) && k === 'chaoMao' && Math.random() < 0.5) this.sfx.hit(k, { pan: -pan, after: between(0.9, 1.4), db: -7, rate: 1.06 })
      }
    } else if (night && !s.finale && (this.frog -= dt) < 0) {
      // one starts, the pond answers
      this.frog = between(0.5, 3.5) / (0.3 + this.calm)
      if (this.calm > 0.45) for (let i = 0, n = Math.random() < 0.3 ? 3 : 1; i < n; i++) this.sfx.hit(any(FROGS), { pan: between(-0.85, 0.85), after: i * between(0.25, 0.6), db: between(-7, 0) - 9 * (1 - this.calm), rate: between(0.9, 1.12) })
    }
    if (storm > 0.28 && (this.boom -= dt) < 0) {
      this.boom = between(7, 20) / (storm * 1.6)
      const close = storm > 0.6 && Math.random() < storm * 0.6
      this.sfx.hit(close ? 'sam' : 'samXa', { pan: between(-0.5, 0.5), db: close ? -2 : between(-7, -2), rate: between(0.88, 1.06) })
    }
  }

  stop() { for (const k of Object.values(this.l)) k.stop() }
}
