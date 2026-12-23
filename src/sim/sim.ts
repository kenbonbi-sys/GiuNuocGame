/**
 * The rules. Owns the game state and moves it forward in fixed steps; knows nothing about pictures,
 * sound or the page. Same seed and same commands give the same game, so a bot can play it headless.
 */
import { Board, LEVEL_H, RIVERS, WATER_DAY, type Tile } from './board.ts'
import { Rng, clamp, damp } from '../core/math.ts'
import {
  BUILD, BUILD_ORDER, ENEMY, MAX_RAISE, RAISE_COST, RICE, SPELL, SPELL_ORDER, WEAPON_ORDER, afford, pay, type Cost,
} from '../core/data.ts'
import {
  T_DAWN, T_DUSK,
  type Building, type BuildKind, type Commands, type Enemy, type EnemyKind, type GameState, type HeroInput, type SimEvent, type SpellKind,
} from '../core/types.ts'
import { forecastFor, nightScript, tideAt, toughness } from './nights.ts'
import { CLIMB, Flow, GAITS, type Gait } from './path.ts'
import { NODE_AMOUNT, newGame, newVillager } from './state.ts'
import { stepFoes } from './foes.ts'
import { startDash, stepHero } from './hero.ts'
import { stepPeople } from './people.ts'
import { stepTowers } from './towers.ts'
import { castSpell } from './magic.ts'

export const STEP = 1 / 60
/** how far the hero reaches for bamboo, stone and ore */
export const REACH = 2.9

/** An enemy plus what only the rules need to remember about it. */
export interface Foe extends Enemy {
  gait: Gait
  river: number
  /** its lane across a gate, -1..1 */
  lane: number
  /** seconds to the next bite */
  bite: number
  /** id of the building it is after, or -1 */
  prey: number
  /** age at which it may look for prey again */
  look: number
  afloat: boolean
  climbing: boolean
  /** push from neighbours */
  px: number; pz: number
  /** seconds without getting anywhere */
  stuck: number
  /** bullfrog: seconds to the burst, or -1 */
  fuse: number
  /** seconds to the drum along its road */
  eta: number
  /** bosses: cooldowns, whether the current move has landed, its target */
  cdA: number; cdB: number; landed: boolean; tx: number; tz: number
}

/** How deep each creature sits in the water, units below the surface. */
export const DRAFT: Record<EnemyKind, number> = {
  tom: 0.5, cua: 0.65, echNo: 0.7, maDa: 0.3, thuongLuong: 0.8, aoAnh: 0.7, hoTinh: 1.2, mocTinh: 3.4, nguTinh: 2.4,
}
const GAIT: Record<EnemyKind, Gait> = {
  tom: 'boi', cua: 'boi', echNo: 'boi', maDa: 'ma', thuongLuong: 'boi', aoAnh: 'di', hoTinh: 'di', mocTinh: 'di', nguTinh: 'boi',
}
/** Water deeper than this many levels over its floor stops a building from working. The watchtower stands on stilts. */
export const SOAK: Partial<Record<BuildKind, number>> = { choiNo: 1.15, thanCo: 0.08, chieng: 0.08 }

interface Spawn { t: number; kind: EnemyKind; river: number; first: number }

/** the drum roars when it falls to these shares of its strength */
const ROAR = [0.75, 0.5, 0.25]

export class Sim implements Commands {
  readonly board = new Board()
  s: GameState
  input: HeroInput = { mx: 0, mz: 0, aimX: 0, aimZ: 0, hasAim: false }
  rng: Rng
  flows = {} as Record<Gait, Flow>
  built = 0
  impaled = 0
  /** deepest water over each tile tonight, in levels */
  soak: Float32Array
  /** the hero's dash in progress, and seconds to the next gathering stroke */
  ride = { dx: 0, dz: 1, hit: new Set<number>() }
  gatherT = 0
  /** the node the hero has been told to work, or -1 */
  task = -1
  private out: SimEvent[] = []
  private timers: { t: number; f: () => void }[] = []
  private queue: Spawn[] = []
  private flowT = 0
  private ids = 1
  private tideDir = 0
  /** levels the dragon has drunk */
  private drunk = 0
  private paid = false

  constructor(seed = 11) {
    this.rng = new Rng(seed * 7919 + 1)
    this.s = newGame(this.board, seed)
    this.soak = new Float32Array(this.board.tiles.length)
    for (const g of GAITS) this.flows[g] = new Flow(this.board, g)
    this.reroute()
  }

  // ---- small helpers used by every part of the rules

  get foes() { return this.s.enemies as Foe[] }
  emit(e: SimEvent) { this.out.push(e) }
  drain() { const e = this.out; this.out = []; return e }
  /** Run `f` after `t` seconds of game time. Dropped when the night ends. */
  later(t: number, f: () => void) { this.timers.push({ t, f }) }
  tileAt(x: number, z: number) { return this.board.tileAt(x, z)?.id ?? -1 }
  waterY() { return this.s.water * LEVEL_H }
  groundY(tile: number) { return tile < 0 ? -4 : this.s.tiles[tile].y }
  /** water over a tile, in levels; negative when dry */
  depth(tile: number) { return tile < 0 ? 5 : this.s.water - this.s.tiles[tile].y / LEVEL_H }
  buildingOn(tile: number): Building | null {
    const id = tile < 0 ? -1 : this.s.tiles[tile].building
    return id < 0 ? null : this.s.buildings.find(b => b.id === id) ?? null
  }
  /** a living wall that water folk and walkers cannot pass */
  wallOn(tile: number) {
    const b = this.buildingOn(tile)
    return b && b.kind === 'luyTre' && !b.ruined ? b : null
  }
  /** power of spells: a great shrine adds a quarter */
  get power() { return this.s.buildings.some(b => b.kind === 'mieu' && b.level === 3 && !b.ruined) ? 1.25 : 1 }
  /** building range or hero range, with the advantage of height */
  reach(range: number, fromLevel: number, f: Foe) {
    const lv = f.y / LEVEL_H
    return range * (1 + 0.07 * clamp(fromLevel - lv, 0, 5))
  }

  // ---- one step

  step(dt: number) {
    const s = this.s
    s.time += dt; s.t += dt
    // a landing blow may end the night and with it every other timer, so take the due ones out first
    const due = this.timers.filter(k => (k.t -= dt) <= 0)
    if (due.length) {
      const phase = s.phase
      this.timers = this.timers.filter(k => k.t > 0)
      for (const k of due) if (s.phase === phase) k.f()
    }
    if (s.phase === 'ngay') {
      if (s.dayLeft !== Infinity && (s.dayLeft -= dt) <= 0) this.dusk()
    } else if (s.phase === 'hoangHon') {
      if (s.t >= T_DUSK) this.nightfall()
    } else if (s.phase === 'dem') this.stepNight(dt)
    else if (s.phase === 'rangDong') {
      if (!this.paid && s.t > 2.4) this.payDawn()
      if (s.t >= T_DAWN) this.morning()
    }
    this.stepWater(dt)
    for (const t of s.tiles) {
      const goal = t.level * LEVEL_H
      if (t.y !== goal) { t.y = damp(t.y, goal, 7, dt); if (Math.abs(t.y - goal) < 0.004) t.y = goal }
    }
    if ((this.flowT -= dt) <= 0) this.reroute()
    s.drumHurtT += dt
    for (const k of SPELL_ORDER) s.spells[k].cd = Math.max(0, s.spells[k].cd - dt)
    stepHero(this, dt)
    stepPeople(this, dt)
    stepTowers(this, dt)
    stepFoes(this, dt)
  }

  reroute() {
    this.flowT = 0.5
    const s = this.s
    const g = {
      water: s.water,
      level: (t: number) => s.tiles[t].y / LEVEL_H,
      wall: (t: number) => { const w = this.wallOn(t); return w ? 2 + w.hp / 45 : 0 },
    }
    for (const k of GAITS) this.flows[k].update(g)
  }

  private stepWater(dt: number) {
    const s = this.s, f = s.forecast
    let goal = WATER_DAY, rate = 1.1
    if (s.phase === 'dem') {
      const end = f.length, loop = nightScript(s.night).loop
      const t = s.t > end && loop !== undefined ? loop + ((s.t - end) % (end - loop)) : s.t
      goal = s.finale ? s.finale.water : tideAt(f.tide, t)
      rate = 3
    } else if (s.phase === 'thua') { goal = 6.6; rate = 0.9 }
    // the dragon drinks two levels, then the sea takes a while to come back
    s.dragon = Math.max(0, s.dragon - dt)
    const want = s.dragon > 0.6 && s.dragon < 5.8 ? 2 : 0
    this.drunk = want > this.drunk ? Math.min(want, this.drunk + 1.5 * dt) : Math.max(want, this.drunk - 0.7 * dt)
    goal = Math.max(goal - this.drunk, Math.min(goal, -0.35))
    const before = s.water
    s.water += clamp(goal - s.water, -rate * dt, rate * dt)
    s.waterV = damp(s.waterV, (s.water - before) / dt, 8, dt)
    const dir = s.waterV > 0.07 ? 1 : s.waterV < -0.07 ? -1 : 0
    if (dir && dir !== this.tideDir) {
      this.tideDir = dir
      if (s.phase === 'dem') {
        const next = f.tide.find(k => k.t > s.t + 0.5)
        this.emit(dir > 0 ? { t: 'nuocDang', to: next?.level ?? s.water } : { t: 'nuocRut', to: next?.level ?? WATER_DAY })
      }
    }
    if (s.phase === 'dem') for (let i = 0; i < this.soak.length; i++) this.soak[i] = Math.max(this.soak[i], this.depth(i))
  }

  // ---- phases

  private enter(phase: GameState['phase']) {
    this.s.phase = phase; this.s.t = 0
    this.emit({ t: 'pha', phase, night: this.s.night })
  }

  private dusk() {
    const s = this.s
    this.task = -1
    s.dayLeft = 0
    s.linh = Math.max(s.linh, 35)
    for (const k of SPELL_ORDER) s.spells[k].cd = 0
    this.enter('hoangHon')
  }

  private nightfall() {
    const s = this.s, n = nightScript(s.night)
    this.queue = n.waves.flatMap(w => Array.from({ length: w.n }, (_, i) => ({ t: w.t + i * (w.gap ?? 0.45), kind: w.kind, river: w.river, first: i ? 0 : w.n })))
    this.queue.sort((a, b) => a.t - b.t)
    s.toCome = this.queue.length
    this.soak.fill(-9)
    this.tideDir = 0
    this.enter('dem')
  }

  private stepNight(dt: number) {
    const s = this.s
    while (this.queue.length && this.queue[0].t <= s.t) {
      const q = this.queue.shift()!
      if (q.first > 1) this.emit({ t: 'dotQuai', n: q.first, river: q.river })
      this.spawn(q.kind, q.river)
    }
    s.toCome = this.queue.length
    s.linh = Math.min(s.linhMax, s.linh + dt * this.linhRate())
    if (s.finale) return this.stepFinale(dt)
    const boss = s.enemies.some(e => ENEMY[e.kind].linh >= 40)
    if (!this.queue.length && !s.enemies.length) {
      if (s.night === s.nights && !s.endless) this.startFinale()
      else this.dawn()
    } else if (!this.queue.length && s.t > s.forecast.length + (boss ? 130 : 35)) {
      // the cock crows: stragglers melt away, and in the end even a boss slips back into the sea
      for (const e of [...this.foes]) this.kill(e, false)
    }
  }

  /** For the opening film: on with the night at once, at this second of its tide, and only those come who are called. */
  rehearse(t: number) {
    const s = this.s
    if (s.phase !== 'dem') this.nightfall()
    this.queue.length = 0; s.toCome = 0; s.t = t; s.water = tideAt(s.forecast.tide, t)
    for (const e of [...this.foes]) this.kill(e, false)
    this.drain()
  }

  linhRate() {
    let r = 0.6
    for (const b of this.s.buildings) if (b.kind === 'mieu' && !b.ruined) r += [0.8, 1.4, 2][b.level - 1]
    return r
  }

  /** Thủy Tinh's last surge against the mountain: the player beats the drum to heave the summit up. */
  private startFinale() {
    const s = this.s
    s.finale = { t: 0, lift: 0, water: s.water }
    s.hero.down = 0; s.hero.hp = s.hero.maxHp
    this.emit({ t: 'pha', phase: 'dem', night: s.night })
    this.emit({ t: 'nuocDang', to: 9 })
  }
  private stepFinale(dt: number) {
    const s = this.s, f = s.finale!, T = 17
    const t = (f.t += dt / T)
    // calm before the wave, then a climb that keeps getting steeper, with a heave of its own
    f.water = damp(f.water, 3.2 + 11.5 * clamp((t - 0.08) / 0.84) ** 1.25 + Math.sin(s.time * 2.1) * 0.12, 2.2, dt)
    // the flood presses the mountain back down, harder and harder
    f.lift = Math.max(0, f.lift - (0.25 + 0.65 * t) * dt)
    for (const tile of this.board.tiles) s.tiles[tile.id].level = tile.base + s.tiles[tile.id].raise + s.tiles[tile.id].temp + f.lift * [1, 0.72, 0.5, 0.32, 0.16, 0.04][tile.ring]
    const over = f.water - (5 + f.lift)
    if (over > 0) this.hitDrum(dt * (60 + 110 * over), true)
    if (s.phase === 'dem' && t >= 1) this.dawn()
  }

  dawn() {
    const s = this.s
    this.timers.length = 0
    this.queue.length = 0
    s.toCome = 0
    for (const e of [...this.foes]) this.kill(e, false)
    s.enemies.length = 0
    s.dragon = 0
    for (const tile of this.board.tiles) { const t = s.tiles[tile.id]; t.temp = 0; t.level = tile.base + t.raise }
    if (s.hero.down > 0.6) s.hero.down = 0.6
    this.paid = false
    this.enter('rangDong')
  }

  /** The gifts of the morning: silt, rice, repairs, new growth. */
  private payDawn() {
    const s = this.s
    this.paid = true
    for (const t of s.tiles) t.silt = this.soak[t.id] > 0.3 && this.board.tiles[t.id].kind !== 'san'
    for (const n of s.nodes) {
      const silt = s.tiles[n.tile].silt
      n.max = n.left = Math.round(NODE_AMOUNT[n.kind] * (silt ? 1.6 : 1))
    }
    for (const b of s.buildings) {
      if (b.ruined) continue
      if (b.kind === 'ruong') {
        const silt = s.tiles[b.tile].silt, n = RICE[b.level - 1] * (silt ? 2 : 1)
        s.stock.lua += n
        this.emit({ t: 'thuLua', n, x: b.x, y: this.groundY(b.tile), z: b.z, silt })
      }
      b.hp = b.maxHp; b.disabled = 0
    }
    s.drumHp = s.drumMax
    s.hero.hp = s.hero.maxHp
  }

  private morning() {
    const s = this.s
    if (s.finale) { s.finale = null; this.enter('thang'); return }
    s.night++
    this.openDay()
  }

  /** Start the day of `s.night`: unlock what is due and show tonight's tide. */
  openDay() {
    const s = this.s
    s.forecast = forecastFor(s.night)
    s.dayLength = s.night === 1 ? 75 : 62
    s.dayLeft = s.dayLength
    this.enter('ngay')
    for (const k of BUILD_ORDER) if (BUILD[k].from <= s.night && !s.unlocked.includes(k)) { s.unlocked.push(k); this.emit({ t: 'moKhoa', build: k }) }
    for (const k of SPELL_ORDER) if (SPELL[k].from <= s.night && !s.spells[k].unlocked) { s.spells[k].unlocked = true; this.emit({ t: 'moKhoa', spell: k }) }
    this.countPeople()
    this.reroute()
  }

  goEndless() { this.s.endless = true; this.s.night++; this.openDay() }

  private lose() {
    if (this.s.phase === 'thua') return
    this.timers.length = 0
    this.enter('thua')
  }

  // ---- foes: birth, wounds, death

  spawn(kind: EnemyKind, river: number, at?: { x: number; z: number }) {
    const s = this.s, r = this.rng, info = ENEMY[kind]
    let x = 0, z = 0, y = this.waterY() - DRAFT[kind]
    if (at) { x = at.x; z = at.z; y = Math.max(y, this.groundY(this.tileAt(x, z))) }
    else if (river < 0) {
      // a ghost comes up through whatever ground is under water, the closer to home the better
      const wet = this.board.tiles.filter(t => t.kind !== 'san' && this.depth(t.id) > 0.25)
      const near = wet.filter(t => t.ring === Math.min(...wet.map(q => q.ring)) + (r.chance(0.5) ? 1 : 0))
      const t: Tile = r.pick(near.length ? near : wet.length ? wet : this.board.tiles.filter(q => q.ring === 5))
      x = t.cx + r.range(-2, 2); z = t.cz + r.range(-2, 2)
      y = Math.max(this.groundY(t.id), this.waterY() - 0.3)
      this.emit({ t: 'maHien', x, y, z })
    } else {
      const a = RIVERS[river].a + r.range(-0.1, 0.1), d = r.range(55, 60)
      x = Math.cos(a) * d; z = Math.sin(a) * d
    }
    const big = info.linh >= 40, hp = info.hp * (big ? 1 + (toughness(s.night) - 1) * 0.35 : toughness(s.night))
    const f: Foe = {
      id: this.ids++, kind, x, y, z, face: Math.atan2(-x, -z), speed: 0, hp, maxHp: hp, tile: this.tileAt(x, z), swim: true,
      stranded: 0, stun: 0, slow: 0, bound: 0, hurtT: 9, attackT: 9, air: 0, vy: 0, seed: r.next(), age: 0, stage: 0, act: '', actT: 0,
      gait: GAIT[kind], river: Math.max(0, river), lane: r.range(-1, 1), bite: r.range(0.2, 0.7), prey: -1, look: 0, afloat: true, climbing: false,
      px: 0, pz: 0, stuck: 0, fuse: -1, eta: 99, cdA: 3, cdB: 8, landed: true, tx: 0, tz: 0,
    }
    s.enemies.push(f)
    if (big) this.emit({ t: 'bossDen', kind, x, y, z })
    return f
  }

  /** Wound a foe. Water is a shield, most of all against arrows; a stranded swimmer is easy meat. */
  hurt(f: Foe, dmg: number, by: 'ten' | 'no' | 'lua' | 'coc' | 'phep', mine = false) {
    if (f.hp <= 0) return 0
    const depth = this.depth(f.tile)
    if (f.swim && depth > 0.35) dmg *= by === 'ten' ? 0.45 : by === 'coc' ? 1 : 0.7
    if (f.stranded > 0) dmg *= f.kind === 'nguTinh' ? 1.6 : 1.3
    if (f.kind === 'mocTinh' && (by === 'lua' || by === 'no')) dmg *= 1.5
    if (by !== 'coc' && by !== 'phep') dmg = Math.max(dmg - ENEMY[f.kind].armor, dmg * 0.3)
    f.hp -= dmg; f.hurtT = 0
    if (f.hp <= 0) this.kill(f, true, mine)
    return dmg
  }

  kill(f: Foe, loot: boolean, mine = false) {
    const s = this.s, i = s.enemies.indexOf(f), info = ENEMY[f.kind]
    if (i < 0) return
    s.enemies.splice(i, 1)
    f.hp = 0
    this.emit({ t: 'chet', kind: f.kind, x: f.x, y: f.y + f.air, z: f.z, boss: info.linh >= 40, mine })
    if (!loot) return
    s.killed++
    s.linh = Math.min(s.linhMax, s.linh + info.linh)
    if (this.rng.chance(info.drop)) {
      const n = info.linh >= 40 ? 12 : info.linh > 10 ? 4 : 1
      s.stock.dong += n
      this.emit({ t: 'roi', res: 'dong', n, x: f.x, y: f.y, z: f.z })
    }
  }

  /** Everything within r of a point takes damage; returns how many. */
  blast(x: number, z: number, r: number, dmg: number, by: 'ten' | 'no' | 'lua' | 'phep', push = 0, mine = false) {
    let n = 0
    for (const f of [...this.foes]) {
      const d = Math.hypot(f.x - x, f.z - z), rad = ENEMY[f.kind].radius
      if (d > r + rad) continue
      n++
      if (push && ENEMY[f.kind].linh < 40) this.shove(f, (f.x - x) / (d || 1), (f.z - z) / (d || 1), push)
      this.hurt(f, dmg * (d > r * 0.6 ? 0.7 : 1), by, mine)
    }
    return n
  }
  shove(f: Foe, dx: number, dz: number, d: number) {
    const nx = f.x + dx * d, nz = f.z + dz * d, to = this.tileAt(nx, nz)
    if (f.gait !== 'ma' && to >= 0 && to !== f.tile && (this.wallOn(to) || this.groundY(to) > f.y + 0.4)) return
    f.x = nx; f.z = nz; f.tile = to
  }

  // ---- harm to the village

  hitDrum(dmg: number, quiet = false) {
    const s = this.s, was = s.drumHp / s.drumMax
    if (s.phase !== 'dem') return
    s.drumHp -= dmg
    if (!quiet || s.drumHurtT > 0.4) { s.drumHurtT = 0; this.emit({ t: 'danhTrong', dmg }) }
    if (s.drumHp <= 0) { s.drumHp = 0; this.lose(); return }
    const now = s.drumHp / s.drumMax
    if (!quiet && ROAR.some(k => was > k && now <= k)) this.roar()
  }
  /**
   * Thần Đồng Cổ, the spirit of the bronze drum, once woke a king to warn him. Here it booms by itself and throws
   * the crowd off the plaza: a last chance to run home.
   */
  private roar() {
    const r = 11, y = this.groundY(0) + 1.5
    this.emit({ t: 'chiengVang', x: 0, y, z: 0, r })
    for (const f of [...this.foes]) {
      const d = Math.hypot(f.x, f.z)
      if (d > r + ENEMY[f.kind].radius) continue
      if (ENEMY[f.kind].linh < 40) { this.shove(f, f.x / (d || 1), f.z / (d || 1), 6); f.vy = 7; f.stun = Math.max(f.stun, 2); f.fuse = -1 }
      this.hurt(f, 24 * toughness(this.s.night), 'phep')
    }
  }
  hitBuilding(b: Building, dmg: number) {
    if (b.ruined) return
    b.hp -= dmg
    const y = this.groundY(b.tile)
    if (b.hurtT > 0.2) this.emit({ t: 'danhNha', x: b.x, y, z: b.z, id: b.id })
    b.hurtT = 0
    if (b.hp <= 0) {
      b.hp = 0; b.ruined = true
      this.emit({ t: 'sapNha', x: b.x, y, z: b.z, kind: b.kind })
      this.countPeople(); this.reroute()
    }
  }
  hitHero(dmg: number) {
    const h = this.s.hero
    if (h.down > 0 || h.dash > 0 || this.s.phase !== 'dem') return
    h.hp -= dmg; h.hurtT = 0
    if (h.hp <= 0) { h.hp = 0; h.down = 6; this.emit({ t: 'tuongNga' }) }
    else this.emit({ t: 'tuongDau', dmg })
  }
  /** Blow on everything the village owns within r: buildings, hero and drum. */
  smash(x: number, z: number, r: number, toBuildings: number, toHero: number) {
    const s = this.s
    for (const b of s.buildings) if (!b.ruined && Math.hypot(b.x - x, b.z - z) < r + 1.4) this.hitBuilding(b, b.kind === 'luyTre' ? toBuildings * 1.4 : toBuildings)
    if (Math.hypot(s.hero.x - x, s.hero.z - z) < r) this.hitHero(toHero)
    if (Math.hypot(x, z) < r + 1.8) this.hitDrum(toBuildings * 0.8)
  }

  // ---- commands

  refuse(why: 'thieu' | 'choPhep' | 'linh' | 'choKhac' | 'hoi' | 'oDo') { this.emit({ t: 'khong', why }); return false }

  /** may `kind` stand on this tile at all */
  canStand(tile: number, kind: BuildKind) {
    const t = this.board.tiles[tile]
    return !!t && t.kind !== 'san' && !t.node && this.s.tiles[tile].building < 0 && (BUILD[kind].on as string[]).includes(t.kind)
  }

  build(tile: number, kind: BuildKind) {
    const s = this.s, cost = BUILD[kind].cost[0]
    if (s.phase !== 'ngay' || !s.unlocked.includes(kind) || !this.canStand(tile, kind)) return this.refuse('choKhac')
    if (!afford(s.stock, cost)) return this.refuse('thieu')
    pay(s.stock, cost)
    this.place(tile, kind, 1)
    return true
  }

  /** Put a finished building down without paying (also used for ready-made villages). */
  place(tile: number, kind: BuildKind, level: 1 | 2 | 3) {
    const s = this.s, t = this.board.tiles[tile], hp = BUILD[kind].hp[level - 1]
    // keep clear of the engraved band on the outer edge
    const k = 1 - 0.55 / Math.hypot(t.cx, t.cz), x = t.cx * k, z = t.cz * k, out = Math.atan2(x, z)
    const b: Building = {
      id: this.ids++, tile, kind, level, hp, maxHp: hp, x, z, yaw: out, aim: out, sinceShot: 9, flooded: 0, disabled: 0, ruined: false, age: 0, hurtT: 9,
    }
    s.buildings.push(b)
    s.tiles[tile].building = b.id
    this.built++
    this.emit({ t: 'xay', kind, level, x, y: this.groundY(tile), z, tile })
    this.afterBuild(b)
    return b
  }
  private afterBuild(b: Building) {
    const s = this.s
    this.countPeople(); this.reroute()
    if (b.kind === 'loDuc') {
      const w = WEAPON_ORDER[b.level]
      if (WEAPON_ORDER.indexOf(w) > WEAPON_ORDER.indexOf(s.hero.weapon)) { s.hero.weapon = w; this.emit({ t: 'moKhoa', weapon: w }) }
    }
  }

  upgrade(tile: number) {
    const s = this.s, b = this.buildingOn(tile)
    if (s.phase !== 'ngay' || !b || b.ruined || b.level === 3) return this.refuse('choKhac')
    const cost = BUILD[b.kind].cost[b.level]
    if (!afford(s.stock, cost)) return this.refuse('thieu')
    pay(s.stock, cost)
    b.level = (b.level + 1) as 2 | 3
    b.maxHp = b.hp = BUILD[b.kind].hp[b.level - 1]
    b.age = 0
    this.built++
    this.emit({ t: 'xay', kind: b.kind, level: b.level, x: b.x, y: this.groundY(tile), z: b.z, tile })
    this.afterBuild(b)
    return true
  }

  raise(tile: number) {
    const s = this.s, t = this.board.tiles[tile], q = s.tiles[tile]
    if (s.phase !== 'ngay' || !t || t.kind === 'san' || q.raise >= MAX_RAISE) return this.refuse('choKhac')
    const cost = RAISE_COST[q.raise]
    if (!afford(s.stock, cost)) return this.refuse('thieu')
    pay(s.stock, cost)
    q.raise++; q.level = t.base + q.raise + q.temp
    this.emit({ t: 'nangDat', tile, x: t.cx, y: q.level * LEVEL_H, z: t.cz, magic: false })
    return true
  }

  /** what has been paid into a building so far */
  invested(b: Building): Cost {
    const sum: Cost = {}
    for (let i = 0; i < b.level; i++) for (const [r, n] of Object.entries(BUILD[b.kind].cost[i])) sum[r as keyof Cost] = (sum[r as keyof Cost] ?? 0) + (n ?? 0)
    return sum
  }
  half(c: Cost): Cost { return Object.fromEntries(Object.entries(c).map(([r, n]) => [r, Math.ceil((n ?? 0) / 2)])) }

  sell(tile: number) {
    const s = this.s, b = this.buildingOn(tile)
    if (s.phase !== 'ngay' || !b) return this.refuse('choKhac')
    if (!b.ruined) pay(s.stock, this.half(this.invested(b)), -1)
    s.buildings.splice(s.buildings.indexOf(b), 1)
    s.tiles[tile].building = -1
    this.emit({ t: 'sapNha', x: b.x, y: this.groundY(tile), z: b.z, kind: b.kind })
    this.countPeople(); this.reroute()
    return true
  }

  repair(tile: number) {
    const s = this.s, b = this.buildingOn(tile)
    if (s.phase !== 'ngay' || !b?.ruined) return this.refuse('choKhac')
    const cost = this.half(BUILD[b.kind].cost[b.level - 1])
    if (!afford(s.stock, cost)) return this.refuse('thieu')
    pay(s.stock, cost)
    b.ruined = false; b.hp = b.maxHp; b.age = 0
    this.emit({ t: 'suaNha', x: b.x, y: this.groundY(tile), z: b.z })
    this.countPeople(); this.reroute()
    return true
  }

  cast(k: SpellKind, x: number, z: number) {
    const s = this.s, sp = s.spells[k]
    if (s.phase !== 'dem' || s.finale || !sp.unlocked || s.hero.down > 0) return this.refuse('choKhac')
    if (sp.cd > 0) return this.refuse('hoi')
    if (s.linh < sp.cost) return this.refuse('linh')
    if (!castSpell(this, k, x, z)) return this.refuse('choPhep')
    s.linh -= sp.cost; sp.cd = sp.maxCd
    return true
  }

  dash(dx: number, dz: number) {
    const s = this.s, h = s.hero, d = Math.hypot(dx, dz)
    if (h.dashCd > 0 || h.down > 0 || h.dash > 0 || s.phase === 'thua' || s.phase === 'thang') return this.refuse('hoi')
    if (d < 0.01) { dx = Math.sin(h.face); dz = Math.cos(h.face) } else { dx /= d; dz /= d }
    startDash(this, dx, dz)
    return true
  }

  /** the nearest node with something left that the hero can reach, or -1 */
  within(kind?: string) {
    const h = this.s.hero
    let best = -1, bd = REACH
    for (const n of this.s.nodes) if (n.left > 0 && (!kind || n.kind === kind)) { const d = Math.hypot(n.x - h.x, n.z - h.z); if (d < bd) { bd = d; best = n.id } }
    return best
  }
  harvest() {
    if (this.s.phase !== 'ngay') return false
    const id = this.within()
    if (id < 0) return false
    if (this.task !== id) { this.task = id; this.gatherT = 0.14 }
    return true
  }
  /** may the ground here be raised by hand */
  canRaise(tile: number) { const t = this.board.tiles[tile]; return !!t && t.kind !== 'san' && this.s.tiles[tile].raise < MAX_RAISE }

  strike() {
    const s = this.s
    if (s.phase === 'ngay') { this.dusk(); return true }
    if (s.phase === 'dem' && s.finale && s.finale.t < 0.97) {
      // the first metres above the flood come easily, the next ones hardly at all: it stays a contest however fast the hands
      const lead = 5 + s.finale.lift - s.finale.water
      s.finale.lift += 0.72 * clamp(1 - lead / 2.6, 0.05, 1)
      this.emit({ t: 'finaleNhip', lift: s.finale.lift })
      return true
    }
    return false
  }

  /** three founders, and two more for each level of stilt house */
  countPeople() {
    const s = this.s, want = 3 + s.buildings.reduce((n, b) => n + (b.kind === 'nhaSan' && !b.ruined ? b.level * 2 : 0), 0)
    while (s.villagers.length < want) s.villagers.push(newVillager(this.ids++, s.villagers.length))
    if (s.villagers.length > want) s.villagers.length = want
  }

  // ---- saving

  /** Only taken by day, when nothing is in flight. */
  save(): string {
    return JSON.stringify({ v: 1, s: this.s, rng: this.rng.state, ids: this.ids, built: this.built, impaled: this.impaled },
      (_, v) => (v === Infinity ? 'inf' : v))
  }
  load(text: string) {
    const d = JSON.parse(text, (_, v) => (v === 'inf' ? Infinity : v))
    if (d?.v !== 1 || d.s?.tiles?.length !== this.board.tiles.length) throw new Error('unreadable save')
    this.s = d.s; this.rng.state = d.rng; this.ids = d.ids; this.built = d.built; this.impaled = d.impaled
    this.timers.length = 0; this.queue.length = 0; this.out.length = 0
    this.drunk = 0; this.tideDir = 0; this.paid = true; this.task = -1
    this.reroute()
  }
}

/** Climb speed in world units per second for a rise of `up` levels. */
export const climbSpeed = (g: Gait, up: number, cliff: number) => CLIMB[g][up > cliff ? 1 : 0] * LEVEL_H
