/** The land round Loa Thành: wind in wood and bamboo, the river, birds, crickets, the fire, and the hum of an army before anyone sees it. */
import { clamp, damp, smooth } from '../../core/math.ts'
import { db, type Desk } from '../../audio/desk.ts'
import { Loop } from '../../audio/loop.ts'
import type { World } from '../core/types.ts'
import type { Crowd, Ears } from './ears.ts'
import type { Hits } from './hits.ts'
import type { Larder } from './larder.ts'

const BIRDS = ['cuGay', 'chaoMao', 'chichBong', 'saoSau'], FROGS = ['ech', 'nhai', 'ech']
const any = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
const between = (a: number, b: number) => a + (b - a) * Math.random()

/** Many heard as one: louder with their number, clearer as they come near. */
class Mass {
  private loop: Loop
  private veil: BiquadFilterNode
  private ctx: BaseAudioContext
  private cut = 0
  /** what is asked for now, for the lab */
  level = 0
  constructor(desk: Desk, larder: Larder, name: string) {
    this.ctx = desk.ctx
    this.veil = desk.ctx.createBiquadFilter()
    this.veil.type = 'lowpass'; this.veil.frequency.value = 900; this.veil.Q.value = 0.4
    this.veil.connect(desk.air)
    this.loop = new Loop(desk.ctx, larder.bank, name, this.veil, desk.airWet)
  }
  /** `from` and `to`: loudness of a handful and of a host, dB */
  set(c: Crowd, from: number, to: number, on: boolean) {
    const v = (this.level = on && c.sum > 0.02 ? db(from + (to - from) * c.loud) * clamp(c.sum * 4) : 0), cut = 650 + 6500 * clamp(1 - c.near / 75) ** 1.6
    this.loop.set(v, v ? 0.5 : 1.1, c.pan)
    if (v && Math.abs(cut - this.cut) > cut * 0.06) { this.cut = cut; this.veil.frequency.setTargetAtTime(cut, this.ctx.currentTime, 0.4) }
  }
}

export class Air {
  private hits: Hits
  private ears: Ears
  private l: Record<'nuocVo' | 'gioLa' | 'gioTre' | 'veSau' | 'de' | 'bepLua', Loop>
  readonly army: Mass
  readonly dead: Mass
  readonly horse: Mass
  private t = 0
  private bird = 3
  private frog = 4
  /** 1 = nobody about, the crickets sing; 0 = something is moving in the dark */
  private calm = 1

  constructor(desk: Desk, larder: Larder, hits: Hits, ears: Ears) {
    this.hits = hits; this.ears = ears
    const loop = (n: string) => new Loop(desk.ctx, larder.bank, n, desk.air, desk.airWet)
    this.l = { nuocVo: loop('nuocVo'), gioLa: loop('gioLa'), gioTre: loop('gioTre'), veSau: loop('veSau'), de: loop('de'), bepLua: loop('bepLua') }
    this.army = new Mass(desk, larder, 'quanXa'); this.dead = new Mass(desk, larder, 'xacXa'); this.horse = new Mass(desk, larder, 'voNgua')
  }

  update(dt: number, w: World, title: boolean) {
    this.t += dt
    const { l, ears } = this, p = w.s.phase, lost = p === 'thua' && !title
    const night = !title && (p === 'dem' || p === 'thua'), dusk = !title && p === 'chieu', dawn = !title && p === 'rangDong', day = !night && !dusk && !dawn
    this.calm = damp(this.calm, ears.calm, ears.calm < this.calm ? 3 : 0.3, dt)
    const calm = this.calm, gust = 0.5 + 0.5 * Math.sin(this.t * 0.11) * Math.sin(this.t * 0.043 + 2)

    l.nuocVo.set(db(-9) * clamp(ears.water * 1.7) ** 0.8, 1)
    l.gioLa.set(db(-29 + 5 * gust + 11 * clamp(ears.wood * 1.4)), 1.2)
    l.gioTre.set(ears.bamboo > 0.03 ? db(-12 + 3 * gust) * clamp(ears.bamboo * 1.6) ** 0.7 : 0, 1.2)
    // cicadas come in long waves, and stop when men with iron come through the trees
    const wave = 0.5 + 0.5 * Math.sin(this.t * 0.19) * Math.sin(this.t * 0.071 + 1), trees = clamp(0.35 + ears.wood + ears.bamboo)
    l.veSau.set(day && !title ? db(-28) * smooth(0.25, 0.8, wave) * trees * calm : 0, calm < 0.5 ? 0.3 : 1.6)
    l.de.set(night || dusk ? db(night ? -22 : -28) * calm * (lost ? 0.5 : 1) : 0, 0.6)
    const f = ears.fire
    l.bepLua.set(f < 44 && !lost ? db(-10) * clamp(1.12 - f / 40) ** 1.7 : 0, 0.4, ears.firePan)

    const war = !title && !lost
    this.army.set(ears.living, -25, -10, war)
    this.dead.set(ears.dead, -23, -9, war)
    this.horse.set(ears.horse, -26, -11, war)

    if (day || dawn) {
      if ((this.bird -= dt) < 0) {
        this.bird = (title ? between(5, 12) : dawn ? between(0.7, 2) : between(2.4, 8)) * (calm > 0.5 ? 1 : 4)
        const pan = between(-0.8, 0.8), k = any(BIRDS)
        if (this.hits.hit(k, { pan, db: between(-5, 0) + 3 * ears.wood - (title ? 4 : 0) }) && k === 'chaoMao' && Math.random() < 0.5) this.hits.hit(k, { pan: -pan, after: between(0.9, 1.4), db: -7, rate: 1.06 })
      }
    } else if ((this.frog -= dt) < 0) {
      // one starts, the pond answers; away from water they are few and far
      const wet = clamp(ears.water * 2 + ears.marsh * 3)
      this.frog = between(0.6, 3.5) / (0.25 + calm * (0.3 + wet))
      if (calm > 0.45) for (let i = 0, n = Math.random() < 0.3 ? 3 : 1; i < n; i++) this.hits.hit(any(FROGS), { pan: between(-0.85, 0.85), after: i * between(0.25, 0.6), db: between(-8, -1) - 9 * (1 - wet), rate: between(0.9, 1.12) })
    }
  }
}
