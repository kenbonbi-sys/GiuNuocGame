/**
 * The invaders and the walking dead, thousands at once. Everything about them stands in columns, neighbours are found
 * through a table of cells that is made again each step, and nothing is allocated while they march. They follow the slope
 * of `grid.flow`, keep off each other softly, and so run like water: round what stands in the way, thick before a gate,
 * through a breach. Blows, coins and experience are added up over a step and handed on once.
 */
import { BOSS_ACT, FOE, NODE, ROWS, WORK } from '../core/data.ts'
import { CELL, DO, FOES, HALF, HEROES, N, WATER, isBoss, isDead } from '../core/types.ts'
import type { Army, Body, BossKind, Chief, Dead, FoeKind, Foes, HitKind, Lair, NodeKind, Work, WorkKind, World } from '../core/types.ts'
import { WORTH, bounty } from '../core/life.ts'
import { MOST_TROOPS, type Troop } from '../core/troops.ts'
import { TAU, wrapAngle } from '../../core/math.ts'
import { isOut } from './roam.ts'

const CUNG = 1, KY = 2, XE = 4, NEM = 5, PHAP = 6, XAC = 7, XACKY = 8, XACKHONG = 10, SOI = 11, HEO = 12, HO = 13, CASAU = 14, BOSS = 15
const col = (f: (k: FoeKind) => number) => Float32Array.from(FOES, f)
const RADIUS = col(k => FOE[k].r), MASS = col(k => FOE[k].mass), SPEED = col(k => FOE[k].speed), DMG = col(k => FOE[k].dmg), GAP = col(k => FOE[k].gap)
const REACH = col(k => FOE[k].reach), SIEGE = col(k => FOE[k].siege), KEEP = col(k => 1 - FOE[k].armor)
/** how far they look for a man to go after. Engines and generals think for themselves */
const SIGHT = col(k => (k === 'ky' || k === 'xacKy' ? 8 : k === 'khien' ? 3.5 : k === 'xac' ? 6 : k === 'xacGiap' ? 5 : k === 'xacKhong' ? 9 : 5.5))
/** seconds from the start of a blow until it lands */
const LAND = col(k => (k === 'xe' ? 0.7 : k === 'nem' ? 0.55 : k === 'xacKhong' ? 0.8 : k === 'cung' || k === 'phap' ? 0.35 : 0.24))
/** how much they stray from the straight way */
const STRAY = col(k => (isDead(k) ? 0.12 : k === 'xe' || k === 'nem' || isBoss(k) ? 0.05 : 0.34))
/** seconds the dead need to get up */
const RISE = col(k => (k === 'xacKhong' ? 2.2 : isDead(k) ? 1.35 : 0))
/** bodies wider than this are handled one by one, all others through the table */
const WIDE = 0.9

/** how wide a wild thing stands in the way */
const TRUNK = Object.fromEntries(Object.entries(NODE).map(([k, i]) => [k, i.solid])) as Record<NodeKind, number>
/** radius of a man of ours; damage of burning a second, half as much again for the dry dead */
const MAN = 0.45, BURN = 9
/** those without a way through start on whatever wall they are pressed against after so many seconds */
const JAM = 3
/** seconds after which the last runaway is gone, and the last of the dead is ash */
const RUN = 14, ASH = 3
/** a sorcerer wakes one body within this, this often */
const WAKE = { r: 9, every: 6 }
/** seconds in which a general of the enemy covers the length of his charge */
const RUSH = 0.32
/** at most so many blows and deaths are told each step */
const TOLD = 40
const HITS: HitKind[] = ['dam', 'riu', 'no', 'noThan', 'sung', 'phao', 'da', 'lua', 'chong', 'guom', 'chieu', 'dash']
const HIT_NO = Object.fromEntries(HITS.map((k, i) => [k, i])) as Record<HitKind, number>
/** these are heard and seen as one burst, whomever they hit */
const LOUD = new Set<HitKind>(['noThan', 'sung', 'phao', 'da', 'lua', 'chieu'])
/** what archers and engines aim at before all else */
const ARMED = new Set<WorkKind>(['choiNo', 'noThan', 'mayDa', 'thanCo', 'chieng'])
/** from here on a goal means a building; below it one of ours: 1 the chieftain, 2.. the generals in the order of HEROES, then the friends, then our soldiers */
const NHA = 1000
/** ids find their rows through this many slots */
const SLOTS = 1 << 16, MASK = SLOTS - 1
/**
 * Up to so many everybody is thought through at every step. Of more than that only those round the chieftains are; the
 * others take turns, block of ground by block of ground, and walk on in between as they were walking.
 */
const EACH = 2400
/** when the machine is slow, already from so many on */
const FEW = 500
/** a block is so many cells wide; so many blocks to a side */
const BLOCK = 8, BLOCKS = N / BLOCK

export function newFoes(cap = ROWS): Foes {
  const F = () => new Float32Array(cap)
  return {
    n: 0, cap, id: new Int32Array(cap), kind: new Uint8Array(cap), act: new Uint8Array(cap),
    x: F(), y: F(), z: F(), face: F(), speed: F(), hp: F(), maxHp: F(), age: F(), hurtT: F(), hitT: F(), slow: F(), burn: F(), seed: F(), den: new Int32Array(cap),
  }
}

/** A crowd, for those who throw stones into it. */
export interface Crowd { n: number; x: number; z: number; vx: number; vz: number }

/** What fire.ts needs beside the contract: the columns nobody else should know. */
export interface Ranks extends Army {
  /** the rows of a cell c = cz*N+cx are list[start[c]] .. list[start[c+1]-1] */
  readonly start: Int32Array; readonly list: Int32Array
  /** seconds until spikes hurt it again; the last sweep that hit it, so that none is hit twice by the same */
  readonly spike: Float32Array; readonly mark: Int32Array
  /** throws one aside: units per second for a light body */
  shove(row: number, kx: number, kz: number): void
  stun(row: number, sec: number): void
  /** hurts without a word: fire underfoot */
  sear(row: number, dmg: number): boolean
  /** the thickest crowd between two distances from a point */
  thick(x: number, z: number, from: number, r: number, out: Crowd): boolean
  /** one of ours within r (men and buildings) struck by something of theirs */
  ours(x: number, z: number, r: number, dmg: number, siege: number): void
  /** a burst that hurts nobody by itself but should be seen and heard */
  burst(kind: HitKind, x: number, z: number, r: number, dmg: number, mine: boolean): void
  /** the end of a step: pays, buries, tells */
  finish(): void
  /** How closely the many are looked at: in full within `sight` of a chieftain, beyond it once in 2^`turns` steps. With 0 turns it goes by their number. */
  ease(sight: number, turns: number): void
  /** only where the war is shown and not fought, see net/far.ts */
  adopt(id: number, kind: number, x: number, z: number): number; lose(row: number): void; tidy(): void
}

/** What a general of the enemy keeps in mind. */
interface Mind { rest: number; call: number; rain: number; lunge: number; done: boolean; tx: number; tz: number; run: number; v: number; drops: number; dropT: number }

export function makeArmy(w: World): Ranks {
  const { s } = w, f = s.foes, cap = f.cap
  const F = () => new Float32Array(cap), I = () => new Int32Array(cap), B = () => new Uint8Array(cap)
  /** its own pace; how blows throw it; the way it wants to go; how it really got on of late */
  const vx = F(), vz = F(), kx = F(), kz = F(), hx = F(), hz = F(), gox = F(), goz = F()
  /** what it strikes at (see NHA); seconds until the next blow; a blow is under way; it was at full gallop when it began */
  const goal = I(), cd = F(), struck = B(), full = B()
  const stunT = F(), haste = F(), lureT = F(), lureX = F(), lureZ = F()
  /** seconds without getting on; near enough to anything to think more often; dies with the dawn; seconds of running away; for sorcerers and engines: seconds to their next thought of that kind */
  const jam = F(), hot = B(), doom = B(), run = F(), brew = F()
  const spike = F(), mark = I()
  /** for those of a lair: how much harder they strike than their kind */
  const might = F()
  let roaming = 0
  /** for those who take turns: seconds since the last one, and how they walk until the next */
  const idle = F(), onX = F(), onZ = F()
  const cols = [f.id, f.kind, f.act, f.x, f.y, f.z, f.face, f.speed, f.hp, f.maxHp, f.age, f.hurtT, f.hitT, f.slow, f.burn, f.seed,
    vx, vz, kx, kz, hx, hz, gox, goz, goal, cd, struck, full, stunT, haste, lureT, lureX, lureZ, jam, hot, doom, run, brew, spike, mark, might, f.den, idle, onX, onZ]

  const slot = new Int32Array(SLOTS).fill(-1)
  let nextId = 1, fallen = 0, tick = 0

  // ---------------------------------------------------------------- the table of cells

  // the same cells as those of the building grid, row after row, so three cells side by side are one stretch of `list`
  const CELLS = N * N, start = new Int32Array(CELLS + N + 4), list = I(), cell = I(), rank = I()
  const bigs = new Int32Array(cap)
  let nBig = 0, widest = 0, dirty = true
  let minX = 0, maxX = 0, minZ = 0, maxZ = 0
  const at = (v: number) => { const c = ((v + HALF) / CELL) | 0; return c < 0 ? 0 : c >= N ? N - 1 : c }

  const sort = () => {
    const n = f.n
    start.fill(0)
    nBig = 0; widest = 0; minX = minZ = 1e9; maxX = maxZ = -1e9
    for (let i = 0; i < n; i++) {
      const x = f.x[i], z = f.z[i], c = at(z) * N + at(x), r = RADIUS[f.kind[i]]
      cell[i] = c; start[c + 1]++
      if (r > WIDE) bigs[nBig++] = i
      if (r > widest) widest = r
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (z < minZ) minZ = z
      if (z > maxZ) maxZ = z
    }
    for (let c = 1; c <= CELLS; c++) start[c] += start[c - 1]
    start.fill(n, CELLS + 1)
    // start[c] walks forward while the rows are laid down and is put back by going from the end
    for (let i = n - 1; i >= 0; i--) { const c = cell[i] + 1, j = --start[c]; list[j] = i; rank[i] = j }
    // now start[c+1] holds the beginning of c: shift down
    for (let c = 0; c < CELLS; c++) start[c] = start[c + 1]
    start[CELLS] = n
    dirty = false
  }

  /** the search behind every question; `f` may hurt, rows stay where they are until the step is over */
  const each = (x: number, z: number, r: number, go: (row: number) => boolean | void) => {
    if (dirty) sort()
    const e = r + widest
    if (!f.n || x + e < minX || x - e > maxX || z + e < minZ || z - e > maxZ) return
    const x0 = at(x - e), x1 = at(x + e), z1 = at(z + e)
    for (let q = at(z - e); q <= z1; q++) {
      const end = start[q * N + x1 + 1]
      for (let j = start[q * N + x0]; j < end; j++) {
        const i = list[j]
        if (!(f.hp[i] > 0)) continue
        const dx = f.x[i] - x, dz = f.z[i] - z, d = r + RADIUS[f.kind[i]]
        if (dx * dx + dz * dz < d * d && go(i)) return
      }
    }
  }
  const nearest = (x: number, z: number, r: number) => {
    if (dirty) sort()
    const e = r + widest
    if (!f.n || x + e < minX || x - e > maxX || z + e < minZ || z - e > maxZ) return -1
    const cx = at(x), cz = at(z), rings = Math.ceil(e / CELL)
    let best = -1, bd = r
    const look = (c0: number, c1: number) => {
      for (let j = start[c0], end = start[c1 + 1]; j < end; j++) {
        const i = list[j]
        if (!(f.hp[i] > 0)) continue
        const dx = f.x[i] - x, dz = f.z[i] - z, d = Math.sqrt(dx * dx + dz * dz) - RADIUS[f.kind[i]]
        if (d < bd) { bd = d; best = i }
      }
    }
    for (let k = 0; k <= rings; k++) {
      if (best >= 0 && bd + widest <= (k - 1) * CELL) break
      const x0 = cx - k < 0 ? 0 : cx - k, x1 = cx + k >= N ? N - 1 : cx + k
      if (k === 0) { look(cz * N + cx, cz * N + cx); continue }
      if (cz - k >= 0) look((cz - k) * N + x0, (cz - k) * N + x1)
      if (cz + k < N) look((cz + k) * N + x0, (cz + k) * N + x1)
      for (let q = Math.max(0, cz - k + 1), q1 = Math.min(N - 1, cz + k - 1); q <= q1; q++) {
        if (cx - k >= 0) look(q * N + cx - k, q * N + cx - k)
        if (cx + k < N) look(q * N + cx + k, q * N + cx + k)
      }
    }
    return best
  }

  /** out in the country there are no cells: whoever has most of them round him, of the few there are */
  const few = I()
  const thickFar = (x: number, z: number, from: number, r: number, out: Crowd) => {
    let best = -1, bs = 0, m = 0
    for (let i = 0; i < f.n; i++) if (f.hp[i] > 0 && Math.abs(f.x[i] - x) < r + 3 && Math.abs(f.z[i] - z) < r + 3) few[m++] = i
    for (let q = 0; q < m; q++) {
      const i = few[q], d = Math.hypot(f.x[i] - x, f.z[i] - z)
      if (d < from || d > r) continue
      let v = 0
      for (let p = 0; p < m; p++) { const j = few[p]; if ((f.x[j] - f.x[i]) ** 2 + (f.z[j] - f.z[i]) ** 2 < 9) v++ }
      if (v > bs) { bs = v; best = i }
    }
    if (best < 0) return false
    out.n = bs; out.x = f.x[best]; out.z = f.z[best]; out.vx = vx[best]; out.vz = vz[best]
    return true
  }
  const thick = (x: number, z: number, from: number, r: number, out: Crowd) => {
    if (dirty) sort()
    out.n = 0
    if (Math.abs(x) > HALF - 2 || Math.abs(z) > HALF - 2) return thickFar(x, z, from, r, out)
    if (!f.n || x + r < minX || x - r > maxX || z + r < minZ || z - r > maxZ) return false
    let best = -1, bs = 0
    const x0 = Math.max(1, at(Math.max(x - r, minX))), x1 = Math.min(N - 2, at(Math.min(x + r, maxX))), z0 = Math.max(1, at(Math.max(z - r, minZ))), z1 = Math.min(N - 2, at(Math.min(z + r, maxZ)))
    for (let q = z0; q <= z1; q++) {
      const wz = (q + 0.5) * CELL - HALF, row = q * N
      if (start[row + x1 + 1] === start[row + x0]) continue
      for (let p = x0; p <= x1; p++) {
        const c = row + p
        if (start[c + 1] === start[c]) continue
        const wx = (p + 0.5) * CELL - HALF, d = Math.hypot(wx - x, wz - z)
        if (d < from || d > r) continue
        const n = start[c - N + 2] - start[c - N - 1] + start[c + 2] - start[c - 1] + start[c + N + 2] - start[c + N - 1]
        // of two equal crowds the one that is nearer to the fire
        const v = n + 1 - Math.hypot(wx, wz) * 0.02
        if (v > bs) { bs = v; best = c }
      }
    }
    if (best < 0) return false
    let n = 0, ax = 0, az = 0, bx = 0, bz = 0
    for (let q = -1; q <= 1; q++) for (let j = start[best + q * N - 1], end = start[best + q * N + 2]; j < end; j++) {
      const i = list[j]
      if (!(f.hp[i] > 0)) continue
      n++; ax += f.x[i]; az += f.z[i]; bx += vx[i]; bz += vz[i]
    }
    if (!n) return false
    out.n = n; out.x = ax / n; out.z = az / n; out.vx = bx / n; out.vz = bz / n
    return true
  }

  // ---------------------------------------------------------------- whose turn it is

  let turns = 0, easeR = 52, easeN = 0
  /** by cell: 0 those in it wait, 1 it is their turn, 2 they stand near a chieftain; and whether anybody has his turn there or where they are compared with */
  const wake = new Uint8Array(CELLS), stir = new Uint8Array(CELLS)
  const ease: Ranks['ease'] = (sight, n) => { easeR = sight; easeN = n }
  const rouse = () => {
    const was = turns
    turns = easeN ? (f.n > FEW ? easeN : 0) : f.n <= EACH ? 0 : f.n <= 12000 ? 2 : 3
    if (!turns) { if (was) for (const c of [idle, onX, onZ]) c.fill(0); return }
    const r = easeR, side = BLOCK * CELL, m = (1 << turns) - 1
    for (let q = 0; q < BLOCKS; q++) for (let p = 0; p < BLOCKS; p++) {
      const x = (p + 0.5) * side - HALF, z = (q + 0.5) * side - HALF
      let near = 0
      for (const { self: o } of w.crew) if (!o.gone) { const dx = Math.max(0, Math.abs(o.x - x) - side / 2), dz = Math.max(0, Math.abs(o.z - z) - side / 2); if (dx * dx + dz * dz < r * r) near = 1 }
      // neighbours never have the same turn, so the work is spread evenly wherever they stand thickest
      const now = near ? 2 : ((p + q * 3 + tick) & m) === 0 ? 1 : 0
      for (let b = 0; b < BLOCK; b++) { const c = (q * BLOCK + b) * N + p * BLOCK; wake.fill(now, c, c + BLOCK) }
    }
    for (let c = 0; c < CELLS; c++) stir[c] = wake[c] | wake[c + 1] | wake[c + N - 1] | wake[c + N] | wake[c + N + 1]
  }

  // ---------------------------------------------------------------- the ground: what can be walked, how fast, where trees stand

  const shut = new Uint8Array(CELLS), pace = new Float32Array(CELLS)
  for (let q = 0; q < N; q++) for (let p = 0; p < N; p++) {
    const x = (p + 0.5) * CELL - HALF, z = (q + 0.5) * CELL - HALF, y = w.land.y(x, z)
    shut[q * N + p] = w.land.open(x, z) ? 0 : 1
    pace[q * N + p] = (y < WATER - 0.7 ? 0.55 : y < WATER - 0.15 ? 0.75 : 1) / (1 + 0.7 * Math.min(1.5, w.land.slope(x, z)))
  }
  // trees and boulders: the one of each cell, and which cells have one near
  const tree = new Int16Array(CELLS).fill(-1), bushy = new Uint8Array(CELLS)
  let wilds: unknown = null, nWild = -1
  const plant = () => {
    if (wilds === s.wilds && nWild === s.wilds.length) return
    wilds = s.wilds; nWild = s.wilds.length
    tree.fill(-1); bushy.fill(0)
    s.wilds.forEach((t, i) => {
      if (isOut(t)) return
      if (!TRUNK[t.kind]) return
      const p = at(t.x), q = at(t.z)
      tree[q * N + p] = i
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (q + a >= 0 && q + a < N && p + b >= 0 && p + b < N) bushy[(q + a) * N + p + b] = 1
    })
  }

  // ---------------------------------------------------------------- ours

  // buildings by id: the work itself, whether it stops men, and what it is owed in blows this step
  const works: (Work | undefined)[] = [], towers: Work[] = []
  let hard = new Uint8Array(1024), owe = new Float32Array(1024), oweX = new Float32Array(1024), oweZ = new Float32Array(1024)
  const debts: number[] = []
  let fire: Work | null = null
  // men: 0 the chieftain, 1.. the generals, from PAL on the chieftains who came to help, from LINH on our soldiers by their seats
  const PAL = HEROES.length + 1, LINH = PAL + 3, MEN = LINH + MOST_TROOPS, up = new Uint8Array(MEN), menX = new Float32Array(MEN), menZ = new Float32Array(MEN), menV = new Float32Array(MEN), menF = new Float32Array(MEN)
  const live = new Int32Array(MEN), pain = new Float32Array(MEN), painX = new Float32Array(MEN), painZ = new Float32Array(MEN)
  let nLive = 0, diet = 1, luck = 1
  const worthXp = s.life ? WORTH.xp : 1
  // soldiers are many: whoever looks for one asks the few squares round him. `from` the first of a square, `then` the next in it
  const LOT = 16, LOTS = (HALF * 2) / LOT, from = new Int16Array(LOTS * LOTS), then = new Int16Array(MEN), host = new Int32Array(MOST_TROOPS)
  let nHost = 0, hostX0 = 0, hostX1 = 0, hostZ0 = 0, hostZ1 = 0
  const lot = (v: number) => { const c = ((v + HALF) / LOT) | 0; return c < 0 ? 0 : c >= LOTS ? LOTS - 1 : c }
  const enrol = (all: readonly Troop[] | undefined) => {
    nHost = 0
    if (!all?.length) return
    from.fill(-1); hostX0 = hostZ0 = 1e9; hostX1 = hostZ1 = -1e9
    for (const t of all) {
      const k = LINH + t.seat
      if (!(t.hp > 0)) continue
      up[k] = 1; menX[k] = t.x; menZ[k] = t.z; menV[k] = t.speed; menF[k] = t.face; host[nHost++] = k
      const c = lot(t.z) * LOTS + lot(t.x)
      then[k] = from[c]; from[c] = k
      if (t.x < hostX0) hostX0 = t.x
      if (t.x > hostX1) hostX1 = t.x
      if (t.z < hostZ0) hostZ0 = t.z
      if (t.z > hostZ1) hostZ1 = t.z
    }
  }

  const look = () => {
    fire = null; towers.length = 0
    for (let i = 0; i < s.works.length; i++) {
      const b = s.works[i]
      if (b.id >= hard.length) {
        const n = b.id * 2, grow = (a: Float32Array) => { const o = new Float32Array(n); o.set(a); return o }, h = new Uint8Array(n)
        h.set(hard); hard = h; owe = grow(owe); oweX = grow(oweX); oweZ = grow(oweZ)
      }
      works[b.id] = b
      hard[b.id] = b.ruined || WORK[b.kind].flat ? 0 : 1
      if (b.kind === 'loi' && !b.ruined) fire = b
      if (ARMED.has(b.kind) && !b.ruined) towers.push(b)
    }
    const { self } = s
    nLive = 0; up.fill(0)
    if (self.down <= 0) { up[0] = 1; menX[0] = self.x; menZ[0] = self.z; menV[0] = self.speed; menF[0] = self.face; live[nLive++] = 0 }
    for (let i = 0; i < s.pals.length && i < 3; i++) {
      const p = s.pals[i], k = PAL + i
      if (p.gone || p.down > 0) continue
      up[k] = 1; menX[k] = p.x; menZ[k] = p.z; menV[k] = p.speed; menF[k] = p.face; live[nLive++] = k
    }
    const band = w.band.field()
    for (let i = 0; i < band.length; i++) {
      const m = band[i], k = HEROES.indexOf(m.id) + 1
      if (m.hp <= 0) continue
      up[k] = 1; menX[k] = m.x; menZ[k] = m.z; menV[k] = m.speed; menF[k] = m.face; live[nLive++] = k
    }
    enrol(s.troops)
    diet = w.best('diet', 1); luck = w.best('tien', 1)
  }
  let manD = 0
  /** the nearest of ours, and in `manD` how far his skin is */
  const manNear = (x: number, z: number) => {
    let best = -1, bd = 1e9
    for (let j = 0; j < nLive; j++) {
      const k = live[j], dx = menX[k] - x, dz = menZ[k] - z, d = dx * dx + dz * dz
      if (d < bd) { bd = d; best = k }
    }
    // a soldier farther than this is nobody's business yet
    const R = 14
    if (nHost && x > hostX0 - R && x < hostX1 + R && z > hostZ0 - R && z < hostZ1 + R) {
      const x1 = lot(x + R), z1 = lot(z + R)
      if (bd > R * R) bd = R * R
      let near = -1
      for (let q = lot(z - R); q <= z1; q++) for (let p = lot(x - R); p <= x1; p++) for (let k = from[q * LOTS + p]; k >= 0; k = then[k]) {
        const dx = menX[k] - x, dz = menZ[k] - z, d = dx * dx + dz * dz
        if (d < bd) { bd = d; near = k }
      }
      if (near >= 0) best = near; else bd = best >= 0 ? (menX[best] - x) ** 2 + (menZ[best] - z) ** 2 : 1e9
    }
    manD = Math.sqrt(bd) - MAN
    return best
  }
  /** from a point to the edge of a building, 0 inside */
  const edge = (b: Work, x: number, z: number) => {
    // the heart keeps its whole place free from the hall on; at first it is only a fire (see grid.ts)
    if (b.kind === 'loi') { const h = b.level > 1 ? 6 : 2; return Math.hypot(Math.max(0, Math.abs(x) - h), Math.max(0, Math.abs(z) - h)) }
    const i = WORK[b.kind], q = b.turn & 1, ex = Math.abs(x - b.x) - ((q ? i.d : i.w) * CELL) / 2, ez = Math.abs(z - b.z) - ((q ? i.w : i.d) * CELL) / 2
    return ex > 0 ? (ez > 0 ? Math.sqrt(ex * ex + ez * ez) : ex) : ez > 0 ? ez : 0
  }
  const solid = (c: number) => {
    const id = w.grid.at[c]
    if (id < 0 || id >= hard.length || hard[id] !== 1) return false
    if (!fire || id !== fire.id || fire.level > 1) return true
    const p = c % N - N / 2, q = ((c / N) | 0) - N / 2
    return p >= -1 && p < 1 && q >= -1 && q < 1
  }

  const hitMan = (k: number, dmg: number, x: number, z: number) => { pain[k] += dmg; painX[k] = x; painZ[k] = z }
  const hitWork = (id: number, dmg: number, x: number, z: number) => {
    if (id >= owe.length || !(dmg > 0)) return
    if (!owe[id]) debts.push(id)
    owe[id] += dmg; oweX[id] = x; oweZ[id] = z
  }
  const ours = (x: number, z: number, r: number, dmg: number, siege: number) => {
    for (let j = 0; j < nLive; j++) { const k = live[j]; if (Math.hypot(menX[k] - x, menZ[k] - z) < r + MAN) hitMan(k, dmg, x, z) }
    for (let j = 0; j < nHost; j++) { const k = host[j]; if (Math.hypot(menX[k] - x, menZ[k] - z) < r + MAN) hitMan(k, dmg, x, z) }
    if (siege <= 0) return
    let first = -1, fd = r
    for (let i = 0; i < s.works.length; i++) {
      const b = s.works[i]
      if (b.ruined || Math.abs(b.x - x) > r + 6 || Math.abs(b.z - z) > r + 6 || WORK[b.kind].flat) continue
      const d = edge(b, x, z)
      if (d > r) continue
      // the nearest takes it all, its neighbours a third
      if (d < fd || first < 0) { if (first >= 0) hitWork(first, dmg * siege * 0.33, x, z); first = b.id; fd = d } else hitWork(b.id, dmg * siege * 0.33, x, z)
    }
    if (first >= 0) hitWork(first, dmg * siege, x, z)
  }

  // ---------------------------------------------------------------- what is told: kept in columns, then the nearest few are said aloud

  const LOG = 1024
  const hN = { n: 0 }, hKey = new Float32Array(LOG), hKind = new Uint8Array(LOG), hX = new Float32Array(LOG), hY = new Float32Array(LOG), hZ = new Float32Array(LOG)
  const hDmg = new Float32Array(LOG), hR = new Float32Array(LOG), hDx = new Float32Array(LOG), hDz = new Float32Array(LOG), hFoe = new Int32Array(LOG), hBits = new Uint8Array(LOG), hWho = new Uint8Array(LOG)
  const cN = { n: 0 }, cKey = new Float32Array(LOG), cKind = new Uint8Array(LOG), cX = new Float32Array(LOG), cY = new Float32Array(LOG), cZ = new Float32Array(LOG), cCoin = new Float32Array(LOG), cBits = new Uint8Array(LOG), cWho = new Uint8Array(LOG)
  const bins = new Int32Array(128)
  let told = true

  const noteHit = (kind: HitKind, x: number, y: number, z: number, dmg: number, r: number, crit: boolean, foe: number, mine: boolean, dx: number, dz: number) => {
    told = false
    if (hN.n >= LOG) return
    const j = hN.n++
    { const o = w.close(x, z); hKey[j] = Math.hypot(x - o.x, z - o.z) * (mine ? 0.2 : r > 0 ? 0.4 : 1) }
    hWho[j] = w.turn
    hKind[j] = HIT_NO[kind]; hX[j] = x; hY[j] = y; hZ[j] = z; hDmg[j] = dmg; hR[j] = r; hDx[j] = dx; hDz[j] = dz; hFoe[j] = foe; hBits[j] = (crit ? 1 : 0) | (mine ? 2 : 0)
  }
  /** keys below this belong to the nearest `most` */
  const cut = (key: Float32Array, n: number, most: number) => {
    if (n <= most) return Infinity
    bins.fill(0)
    for (let i = 0; i < n; i++) bins[key[i] < 127 ? key[i] | 0 : 127]++
    let sum = 0
    for (let b = 0; b < 128; b++) if ((sum += bins[b]) >= most) return b + 1
    return Infinity
  }
  const tell = () => {
    const most = s.marks.lite ? TOLD >> 1 : TOLD
    let lim = cut(hKey, hN.n, most), left = most
    for (let j = 0; j < hN.n && left > 0; j++) {
      if (hKey[j] >= lim) continue
      left--
      w.say({ t: 'trung', kind: HITS[hKind[j]], x: hX[j], y: hY[j], z: hZ[j], dmg: hDmg[j], r: hR[j], crit: (hBits[j] & 1) > 0, foe: hFoe[j], mine: (hBits[j] & 2) > 0, dx: hDx[j], dz: hDz[j], by: hWho[j] })
    }
    lim = cut(cKey, cN.n, most); left = most
    // coins of those nobody sees fall are added to those of the first one seen
    let rest = 0
    for (let j = 0; j < cN.n; j++) rest += cCoin[j]
    let first = -1
    for (let j = 0; j < cN.n && left > 0; j++) {
      if (cKey[j] >= lim) continue
      left--
      w.say({ t: 'chet', kind: FOES[cKind[j]], x: cX[j], y: cY[j], z: cZ[j], mine: (cBits[j] & 1) > 0, body: (cBits[j] & 2) > 0, by: cWho[j] })
      if (!cCoin[j]) continue
      if (first < 0) { first = j; rest -= cCoin[j]; continue }
      rest -= cCoin[j]
      w.say({ t: 'roi', res: 'tien', n: Math.max(1, Math.round(cCoin[j])), x: cX[j], y: cY[j], z: cZ[j] })
    }
    if (first >= 0) w.say({ t: 'roi', res: 'tien', n: Math.max(1, Math.round(cCoin[first] + rest)), x: cX[first], y: cY[first], z: cZ[first] })
    hN.n = cN.n = 0; swings = 0
    told = true
  }

  // ---------------------------------------------------------------- wounds and death

  let xpN = 0, xpX = 0, xpZ = 0, xpD = 1e9, purse = 0, swings = 0
  const minds = new Map<number, Mind>()
  const chiefOf = (id: number) => { for (const c of s.chiefs) if (c.id === id) return c; return null }
  const unchief = (id: number) => { const i = s.chiefs.findIndex(c => c.id === id); if (i >= 0) s.chiefs.splice(i, 1); minds.delete(id) }

  /** gone without having been felled: over the river, or swept off by the end of the day */
  const vanish = (i: number) => { f.hp[i] = 0; fallen++; if (f.kind[i] >= BOSS) unchief(f.id[i]) }

  const fall = (i: number, mine: boolean) => {
    const k = f.kind[i], kind = FOES[k], x = f.x[i], z = f.z[i], info = FOE[kind], o = w.close(x, z), d = Math.hypot(x - o.x, z - o.z)
    f.hp[i] = 0; fallen++; told = false
    let coin = 0, body = false
    if (!doom[i]) {
      s.killed++; s.report.killed++
      xpN += info.xp
      if (d < xpD) { xpD = d; xpX = x; xpZ = z }
      if (info.drop) { coin = info.drop * luck * bounty(s); purse += coin }
      // out in the country nobody carries them home: what they were worth is paid on the spot
      if (f.den[i]) { const n = info.drop ? 0 : info.coin; if (n) { coin = n * luck * bounty(s); purse += coin } w.lairs.fell(f.den[i]) }
      else if (!isDead(kind)) { body = true; w.dead.fall(kind, x, z, f.face[i]) }
    }
    if (k >= BOSS) unchief(f.id[i])
    if (cN.n >= LOG) return
    const j = cN.n++
    cKey[j] = k >= BOSS || k === XACKHONG ? 0 : d * (mine ? 0.3 : 1)
    cKind[j] = k; cX[j] = x; cY[j] = f.y[i]; cZ[j] = z; cCoin[j] = coin; cBits[j] = (mine ? 1 : 0) | (body ? 2 : 0); cWho[j] = w.turn
  }
  const wound = (i: number, dmg: number, mine: boolean) => {
    f.hp[i] -= dmg
    if (f.hp[i] > 0) return false
    fall(i, mine)
    return true
  }
  /** what is left of a blow after armour; the great bolt minds none, cannon half of it */
  const after = (dmg: number, kind: HitKind, k: number) => {
    const keep = KEEP[k]
    return dmg * (kind === 'noThan' ? 1 : kind === 'phao' || kind === 'lua' ? (1 + keep) / 2 : keep) * (k >= XAC && k <= XACKHONG ? diet : 1)
  }
  const alive = (i: number) => i >= 0 && i < f.n && f.hp[i] > 0

  const hurt: Army['hurt'] = (i, dmg, kind, mine, dx = 0, dz = 0, crit = false) => {
    if (!alive(i) || !(dmg > 0)) return false
    const k = f.kind[i], d = after(dmg, kind, k)
    f.hurtT[i] = 0
    if (f.den[i]) anger(i)
    if (dx || dz) { const p = (1 + Math.min(1.6, d / 30)) / MASS[k]; kx[i] += dx * p * 1.5; kz[i] += dz * p * 1.5 }
    noteHit(kind, f.x[i], f.y[i] + 0.9 + RADIUS[k], f.z[i], d, 0, crit, f.id[i], mine, dx, dz)
    return wound(i, d, mine)
  }
  const sear = (i: number, dmg: number) => {
    if (!alive(i) || !(dmg > 0)) return false
    return wound(i, after(dmg, 'lua', f.kind[i]), false)
  }
  const shove = (i: number, x: number, z: number) => { const m = Math.sqrt(MASS[f.kind[i]]); kx[i] += x / m; kz[i] += z / m }
  const stun = (i: number, sec: number) => { stunT[i] = Math.max(stunT[i], f.kind[i] >= BOSS ? sec * 0.2 : f.kind[i] === XACKHONG ? sec * 0.4 : sec) }
  const burst = (kind: HitKind, x: number, z: number, r: number, dmg: number, mine: boolean) => noteHit(kind, x, Math.max(w.land.y(x, z), WATER), z, dmg, r, false, -1, mine, 0, 0)

  // the questions below speak through these, so that no function is made while the battle runs
  let qx = 0, qz = 0, qr = 0, qd = 0, qk: HitKind = 'no', qm = false, qp = 0, qs = 0, qn = 0, ux = 0, uz = 0, ql = 0, qw = 0, loud = false
  const blastOne = (i: number) => {
    const dx = f.x[i] - qx, dz = f.z[i] - qz, d = Math.hypot(dx, dz) || 0.01, k = Math.min(1, d / qr), dmg = qd * (1 - 0.35 * k * k)
    qn++
    if (qp) shove(i, (dx / d) * qp * (1.2 - 0.5 * k), (dz / d) * qp * (1.2 - 0.5 * k))
    if (qs) stun(i, qs)
    if (qk === 'lua') f.burn[i] = Math.max(f.burn[i], 2.5)
    if (!loud) { hurt(i, dmg, qk, qm, dx / d, dz / d); return }
    f.hurtT[i] = 0
    if (f.den[i]) anger(i)
    if (qd > 0) wound(i, after(dmg, qk, f.kind[i]), qm)
  }
  const blast: Army['blast'] = (x, z, r, dmg, kind, mine, push = 0, stunFor = 0) => {
    qx = x; qz = z; qr = r; qd = dmg; qk = kind; qm = mine; qp = push; qs = stunFor; qn = 0; loud = LOUD.has(kind)
    each(x, z, r, blastOne)
    if (loud) burst(kind, x, z, r, dmg, mine)
    return qn
  }
  const lanceOne = (i: number) => {
    const ex = f.x[i] - qx, ez = f.z[i] - qz, r = RADIUS[f.kind[i]], along = ex * ux + ez * uz, side = ex * uz - ez * ux
    if (along < -r || along > ql + r || Math.abs(side) > qw + r) return
    qn++
    // aside rather than along: the way is opened
    if (qp) { const q = side < 0 ? -1 : 1; shove(i, (uz * q + ux * 0.6) * qp, (-ux * q + uz * 0.6) * qp) }
    hurt(i, qd, qk, qm, ux, uz)
  }
  const lance: Army['lance'] = (x, z, dx, dz, len, half, dmg, kind, mine, push = 0) => {
    const d = Math.hypot(dx, dz) || 1
    qx = x; qz = z; ux = dx / d; uz = dz / d; ql = len; qw = half; qd = dmg; qk = kind; qm = mine; qp = push; qn = 0
    each(x + (ux * len) / 2, z + (uz * len) / 2, len / 2 + half, lanceOne)
    return qn
  }

  // ---------------------------------------------------------------- coming and going

  const spawn: Army['spawn'] = (kind, n, x, z, spread) => {
    const k = FOES.indexOf(kind), info = FOE[kind]
    for (let j = 0; j < n && f.n < cap; j++) {
      let px = x, pz = z
      if (spread > 0) for (let t = 0; t < 8; t++) {
        const a = w.rng.range(0, TAU), d = Math.sqrt(w.rng.next()) * spread, ax = x + Math.sin(a) * d, az = z + Math.cos(a) * d, c = at(az) * N + at(ax)
        if (shut[c] || solid(c)) continue
        px = ax; pz = az
        break
      }
      do nextId++; while (slot[nextId & MASK] >= 0)
      const i = f.n++, seed = w.rng.next()
      for (const c of cols) c[i] = 0
      f.id[i] = nextId; slot[nextId & MASK] = i
      f.kind[i] = k; f.act[i] = RISE[k] ? DO.day : DO.di
      f.x[i] = px; f.z[i] = pz; f.y[i] = Math.max(w.land.y(px, pz), WATER - 0.9)
      f.face[i] = Math.atan2(-px, -pz)
      f.hp[i] = f.maxHp[i] = info.hp
      f.hurtT[i] = f.hitT[i] = 9; f.seed[i] = seed
      cd[i] = seed * 0.6; brew[i] = 1 + seed * 3
      if (isBoss(kind)) {
        s.chiefs.push({ id: nextId, kind, act: '', actT: 0, stage: 0, dx: 0, dz: 1 })
        minds.set(nextId, { rest: 1.5, call: 6, rain: 5, lunge: 3, done: false, tx: 0, tz: 0, run: 0, v: 0, drops: 0, dropT: 0 })
      }
      dirty = true
    }
  }

  let nextWild = 1 << 24
  const settleIn: Army['settleIn'] = (den, kind, x, z, by, seed, face, late) => {
    if (f.n >= cap - 60) return
    do nextWild++; while (slot[nextWild & MASK] >= 0)
    const k = FOES.indexOf(kind), i = f.n++
    for (const c of cols) c[i] = 0
    f.id[i] = nextWild; slot[nextWild & MASK] = i
    f.kind[i] = k; f.act[i] = RISE[k] ? DO.day : DO.di; f.den[i] = den; roaming++
    f.x[i] = x; f.z[i] = z; f.y[i] = Math.max(w.land.y(x, z), WATER - 0.9); f.face[i] = face
    f.hp[i] = f.maxHp[i] = Math.round(FOE[kind].hp * by); might[i] = by < 1 ? by : 1 + (by - 1) * 0.6
    f.hurtT[i] = f.hitT[i] = 9; f.seed[i] = seed; cd[i] = seed * 0.6; brew[i] = 1 + seed * 2
    // the dead do not all get up at once
    if (RISE[k]) f.age[i] = -0.35 * late
    hx[i] = Math.sin(face); hz[i] = Math.cos(face)
    dirty = true
  }
  const moveOut: Army['moveOut'] = den => { for (let i = 0; i < f.n; i++) if (f.den[i] === den && f.hp[i] > 0) { f.hp[i] = 0; fallen++ } }
  const anger = (i: number) => { const L = w.lairs.of(f.den[i]); if (L) { L.mad = Math.max(L.mad, 7); L.tired = 0 } }

  /** For the machine of a friend, where nobody thinks and the rows only show what is told: takes one in under the number he has at home. */
  const adopt = (id: number, k: number, x: number, z: number) => {
    if (f.n >= cap || slot[id & MASK] >= 0) return -1
    const i = f.n++
    for (const c of cols) c[i] = 0
    f.id[i] = id; slot[id & MASK] = i; f.kind[i] = k
    f.x[i] = x; f.z[i] = z; f.y[i] = Math.max(w.land.y(x, z), WATER - 0.9)
    f.hp[i] = f.maxHp[i] = FOE[FOES[k]].hp; f.hurtT[i] = f.hitT[i] = 9; f.seed[i] = ((id * 0.618034) % 1)
    dirty = true
    return i
  }
  const lose = (i: number) => { f.hp[i] = 0; fallen++ }
  const tidy = () => { sweep(); sort() }

  /** the last row takes the place of each that is gone */
  const sweep = () => {
    if (!fallen) return
    let n = f.n
    for (let i = 0; i < n;) {
      if (f.hp[i] > 0) { i++; continue }
      slot[f.id[i] & MASK] = -1
      if (f.den[i]) roaming--
      if (i !== --n) {
        for (const c of cols) c[i] = c[n]
        if (f.hp[i] > 0) slot[f.id[i] & MASK] = i
      }
    }
    f.n = n; fallen = 0; dirty = true
  }

  const rout: Army['rout'] = how => {
    for (let i = 0; i < f.n; i++) {
      if (!(f.hp[i] > 0)) continue
      const dead = f.kind[i] >= XAC && f.kind[i] <= XACKHONG
      // those who live here stay; only what walks at night burns with the rest
      if (f.den[i] && !dead) continue
      if (how !== 'rut' && dead) { doom[i] = 1; f.burn[i] = 9; goal[i] = 0; continue }
      if (dead || how === 'xac') continue
      f.act[i] = DO.rut; goal[i] = 0; struck[i] = 0; lureT[i] = 0; run[i] = how === 'chay' ? RUN - 4 : 0.01
      if (f.kind[i] >= BOSS) { const c = chiefOf(f.id[i]); if (c) c.act = '' }
    }
  }

  /** the end of a step: blows on ours, pay, and room for the living */
  const settle = () => {
    for (let j = 0; j < nLive; j++) {
      const k = live[j]
      if (!pain[k]) continue
      const d = pain[k]
      pain[k] = 0
      if (k === 0) w.crew[0].me.hurt(d, painX[0], painZ[0]); else if (k >= PAL) w.as(k - PAL + 1, () => w.me.hurt(d, painX[k], painZ[k])); else w.band.hurt(HEROES[k - 1], d, painX[k], painZ[k])
    }
    for (let j = 0; j < nHost; j++) { const k = host[j]; if (pain[k]) { const d = pain[k]; pain[k] = 0; w.troops.hurt(k - LINH, d) } }
    if (debts.length) {
      for (let j = 0; j < debts.length; j++) { const id = debts[j], d = owe[id]; owe[id] = 0; w.town.hurt(id, d, oweX[id], oweZ[id]) }
      debts.length = 0
      look() // what has fallen no longer stands in the way
    }
    if (xpN) { const n = xpN * worthXp; xpN = 0; xpD = 1e9; for (let i = 0; i < w.crew.length; i++) if (!w.crew[i].self.gone) w.as(i, () => w.me.xp(n, xpX, xpZ)); w.band.xp(n, xpX, xpZ) }
    if (purse >= 1) { const n = Math.floor(purse); purse -= n; w.town.gain('tien', n); s.report.coins += n }
    sweep()
  }
  const finish = () => { settle(); if (!told) tell(); if (dirty) sort() }

  // ---------------------------------------------------------------- thinking: where to, and what to strike

  const out = { x: 0, z: 0, prey: -1 }, trail = { x: 0, z: 0, prey: -1 }
  const head = (i: number, x: number, z: number) => {
    const d = Math.sqrt(x * x + z * z)
    if (d < 1e-4) return
    // half of the old heading stays: bends become curves
    const a = hx[i] * 0.45 + (x / d) * 0.55, b = hz[i] * 0.45 + (z / d) * 0.55, l = Math.sqrt(a * a + b * b)
    if (l > 0.05) { hx[i] = a / l; hz[i] = b / l } else { hx[i] = x / d; hz[i] = z / d }
  }
  /** a building beside it that is no wall (or any, with `walls`), close enough to strike */
  const beside = (x: number, z: number, r: number, walls: boolean) => {
    const p = at(x), q = at(z)
    let best = -1, bd = r
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (q + a < 0 || q + a >= N || p + b < 0 || p + b >= N) continue
      const id = w.grid.at[(q + a) * N + p + b]
      if (id < 0 || id === best || id >= hard.length || !hard[id]) continue
      const o = works[id]!
      if (!walls && (o.kind === 'luy' || o.kind === 'cong')) continue
      const d = edge(o, x, z)
      if (d < bd) { bd = d; best = id }
    }
    return best
  }
  /** along the road: who stands in the way, up to so many units ahead */
  const ahead = (x: number, z: number, len: number) => {
    for (let k = 0; k < len; k += CELL) {
      w.grid.flow(x, z, trail)
      if (trail.prey >= 0) return trail.prey
      const d = Math.hypot(trail.x, trail.z)
      if (d < 0.1) break
      x += (trail.x / d) * CELL; z += (trail.z / d) * CELL
    }
    return fire && edge(fire, x, z) < CELL ? fire.id : -1
  }
  /** takes the road to the fire; strikes at what stands in it when it is at hand */
  const march = (i: number, x: number, z: number, arm: number) => {
    w.grid.flow(x, z, out)
    if (out.x * out.x + out.z * out.z > 0.01) head(i, out.x, out.z)
    else if (x * x + z * z > 1) head(i, -x, -z)
    const b = out.prey >= 0 ? works[out.prey] : fire
    if (b && !b.ruined && edge(b, x, z) < arm) { goal[i] = NHA + b.id; return true }
    return out.prey >= 0
  }
  /** a tower within reach, the nearest, or with `any` whatever stands */
  const aimFor = (x: number, z: number, r: number, any: boolean) => {
    let best = -1, bd = r
    const from = any ? s.works : towers
    for (let j = 0; j < from.length; j++) {
      const b = from[j]
      if (b.ruined || Math.abs(b.x - x) > r + 4 || Math.abs(b.z - z) > r + 4) continue
      const tower = ARMED.has(b.kind)
      if (!tower && WORK[b.kind].flat) continue
      const d = edge(b, x, z) + (tower ? 0 : b.kind === 'luy' || b.kind === 'cong' ? 6 : 12)
      if (d < bd) { bd = d; best = b.id }
    }
    return best
  }
  const gateOrWall = (x: number, z: number, r: number) => {
    let best = -1, bd = r
    for (let j = 0; j < s.works.length; j++) {
      const b = s.works[j]
      if (b.ruined || (b.kind !== 'cong' && b.kind !== 'luy')) continue
      if (Math.abs(b.x - x) > r + 3 || Math.abs(b.z - z) > r + 3) continue
      const d = edge(b, x, z) * (b.kind === 'cong' ? 0.6 : 1)
      if (d < bd) { bd = d; best = b.id }
    }
    return best
  }
  const nearBody = (x: number, z: number, r: number): Body | null => {
    const b = w.dead.near(x, z, r)
    return b && FOE[b.kind].rises ? b : null
  }

  const flee = (i: number, x: number, z: number) => {
    let bx = 0, bz = 0, bd = 1e9
    for (const g of w.land.gates) { const d = Math.hypot(g.x - x, g.z - z); if (d < bd) { bd = d; bx = g.x; bz = g.z } }
    if (bd < 5) return vanish(i)
    // the way they came, bent toward the boats
    w.grid.flow(x, z, out)
    const k = bd < 1e9 ? 1 / bd : 0
    head(i, (bx - x) * k - out.x * 0.9, (bz - z) * k - out.z * 0.9)
  }

  const think = (i: number) => {
    const k = f.kind[i], x = f.x[i], z = f.z[i], r = RADIUS[k]
    const was = goal[i]
    goal[i] = 0; hot[i] = 0
    const m = manNear(x, z), md = manD - r
    if (md < 14) hot[i] = 1

    // taunted: nothing else counts
    if (lureT[i] > 0) {
      hot[i] = 1
      if (m >= 0 && md < REACH[k] * (k === CUNG || k === PHAP || k === NEM ? 0.9 : 1)) { goal[i] = m + 1; return }
      if (Math.hypot(lureX[i] - x, lureZ[i] - z) > 1.2) head(i, lureX[i] - x, lureZ[i] - z)
      // the dare comes over a wall: then the wall first
      const b = jam[i] > 0.8 ? beside(x, z, r + 1, true) : -1
      if (b >= 0) goal[i] = NHA + b
      return
    }

    if (k === CUNG || k === PHAP) {
      const reach = REACH[k]
      if (k === PHAP && brew[i] < 1.5 && m >= 0 && md > 6) {
        // he looks for the fallen, but keeps away from living men
        const b = nearBody(x, z, 16)
        if (b && Math.hypot(b.x - x, b.z - z) > WAKE.r * 0.7) { head(i, b.x - x, b.z - z); return }
      }
      if (m >= 0 && md < reach * (was === m + 1 ? 1 : 0.88)) { goal[i] = m + 1; return }
      const t = aimFor(x, z, reach * 0.92, false), p = t >= 0 ? t : ahead(x, z, reach * 0.8)
      if (p >= 0) { goal[i] = NHA + p; hot[i] = 1; return }
      march(i, x, z, 1)
      return
    }
    if (k === NEM) {
      const b = aimFor(x, z, REACH[k], true)
      if (b >= 0) { goal[i] = NHA + b; return }
      if (m >= 0 && md < REACH[k] * 0.7) { goal[i] = m + 1; return }
      march(i, x, z, 2)
      return
    }
    if (k === XE) {
      hot[i] = 1
      const b = gateOrWall(x, z, 13)
      if (b >= 0) {
        const o = works[b]!, hw = o.kind === 'cong' ? 1.6 : 0.4, q = o.turn & 1
        if (edge(o, x, z) < r + 0.7) { goal[i] = NHA + b; return }
        // straight at it, at the point of it that lies nearest
        const gx = o.x + Math.max(-hw, Math.min(hw, (x - o.x) * (q ? 0 : 1))), gz = o.z + Math.max(-hw, Math.min(hw, (z - o.z) * (q ? 1 : 0)))
        if (jam[i] < 1.5 && w.grid.clearWay(x, z, gx + Math.sign(x - o.x) * 1.4, gz + Math.sign(z - o.z) * 1.4)) { head(i, gx - x, gz - z); return }
      }
      march(i, x, z, r + 0.8)
      if (!goal[i] && jam[i] > 2) { const c = beside(x, z, r + 1.2, true); if (c >= 0) goal[i] = NHA + c }
      return
    }

    // those with blades, teeth and lances
    if (m >= 0) {
      if (md < REACH[k]) { goal[i] = m + 1; return }
      const bold = f.seed[i] < 0.8 || md < 2.5
      if (bold && md < SIGHT[k] && jam[i] < 2.5 && w.grid.clearWay(x, z, menX[m], menZ[m])) {
        const dx = menX[m] - x, dz = menZ[m] - z
        // comrades before him: round them, half to the left and half to the right, until he is surrounded
        if (jam[i] > 0.15 && md < 5) { const q = ((f.seed[i] * 16) & 1 ? 1.6 : -1.6) * Math.min(1, jam[i] * 2.5); head(i, dx - dz * q, dz + dx * q); jam[i] = Math.min(jam[i], 1.6) } else head(i, dx, dz)
        return
      }
    }
    if (march(i, x, z, r + REACH[k] * 0.55)) { hot[i] = 1; if (goal[i]) return }
    // a third of them cannot pass a house without a blow
    if (f.seed[i] < 0.33) { const b = beside(x, z, r + 0.8, false); if (b >= 0) { goal[i] = NHA + b; return } }
    // no way on: whatever they are pressed against, until some room is made
    if (jam[i] > JAM + f.seed[i] * 3 || (was >= NHA && jam[i] > 1)) { const b = beside(x, z, r + 0.95, true); if (b >= 0) goal[i] = NHA + b }
  }

  // ---------------------------------------------------------------- blows

  const swing = (i: number) => {
    // of hundreds of blades only a few near the chieftain are worth a sound
    if (swings >= 8 || (o => Math.hypot(f.x[i] - o.x, f.z[i] - o.z) > 16)(w.close(f.x[i], f.z[i]))) return
    swings++; told = false
    w.say({ t: 'chem', who: 'foe', x: f.x[i], y: f.y[i] + 1, z: f.z[i], face: f.face[i], r: REACH[f.kind[i]] })
  }
  const land = (i: number) => {
    const g = goal[i], k = f.kind[i], x = f.x[i], z = f.z[i], r = RADIUS[k], dmg = DMG[k] * (full[i] ? 2 : 1) * (might[i] || 1)
    full[i] = 0
    if (!g) return
    const m = g < NHA ? g - 1 : -1, b = g >= NHA ? works[g - NHA] : undefined
    if (m >= 0 ? !up[m] : !b || b.ruined) { goal[i] = 0; return }
    if (k === CUNG || k === PHAP || k === NEM) {
      const kind = k === CUNG ? 'tenGiac' : k === NEM ? 'daGiac' : 'phap', q = k === NEM ? 1.1 : 0.55
      let tx: number, tz: number
      if (m >= 0) {
        // at where he will be, more or less: who keeps moving is seldom hit
        const t = (Math.hypot(menX[m] - x, menZ[m] - z) / 22) * w.rng.range(0.2, 1)
        tx = menX[m] + Math.sin(menF[m]) * menV[m] * t; tz = menZ[m] + Math.cos(menF[m]) * menV[m] * t
      } else { tx = b!.x; tz = b!.z }
      w.fire.shoot({ kind, x: x + Math.sin(f.face[i]) * 0.5, y: f.y[i] + (k === NEM ? 3 : 1.5), z: z + Math.cos(f.face[i]) * 0.5, tx: tx + w.rng.range(-q, q), tz: tz + w.rng.range(-q, q), dmg, r: k === NEM ? 2.2 : k === PHAP ? 1.2 : 0 })
      return
    }
    if (k === XACKHONG) {
      const cx = x + Math.sin(f.face[i]) * r, cz = z + Math.cos(f.face[i]) * r
      ours(cx, cz, REACH[k], dmg, SIEGE[k])
      burst('dam', cx, cz, REACH[k], 0, false)
      return
    }
    if (m >= 0) { if (Math.hypot(menX[m] - x, menZ[m] - z) - MAN - r < REACH[k] + 0.6) { hitMan(m, dmg, x, z); swing(i) } } else { hitWork(b!.id, dmg * SIEGE[k], x, z); swing(i) }
  }

  // ---------------------------------------------------------------- the three generals of the enemy

  /** `dx`, `dz` of a chief is a direction, except in `muaTen`: there it is the whole way to the middle of the circle, so that the page can warn at the right place */
  const begin = (c: Chief, m: Mind, act: string, dx: number, dz: number) => {
    const d = Math.hypot(dx, dz)
    c.act = act; c.actT = 0; m.done = false
    if (d > 0.01) { c.dx = dx / d; c.dz = dz / d }
  }
  const strike = (i: number, c: Chief, m: Mind) => {
    const k = f.kind[i], x = f.x[i], z = f.z[i], a = BOSS_ACT[c.kind][c.act], dmg = DMG[k] * a.k
    let cx = x, cz = z
    f.hitT[i] = 0
    switch (c.act) {
      case 'quay': ours(x, z, a.r, dmg, SIEGE[k]); break
      case 'bua': cx = x + c.dx * a.r * 0.5; cz = z + c.dz * a.r * 0.5; ours(cx, cz, a.r, dmg, SIEGE[k]); break
      case 'lao': {
        // as far as nothing solid stands there; that takes the full weight of it
        let l = 0
        for (; l < a.len; l += 0.5) { const cc = at(z + c.dz * (l + RADIUS[k])) * N + at(x + c.dx * (l + RADIUS[k])); if (solid(cc) || shut[cc]) break }
        for (let j = 0; j < nLive; j++) {
          const o = live[j], ex = menX[o] - x, ez = menZ[o] - z, along = ex * c.dx + ez * c.dz
          if (along > -a.r && along < l + a.r && Math.abs(ex * c.dz - ez * c.dx) < a.r + MAN) hitMan(o, dmg, x, z)
        }
        if (l < a.len) { const cc = at(z + c.dz * (l + RADIUS[k])) * N + at(x + c.dx * (l + RADIUS[k])), id = w.grid.at[cc]; if (id >= 0 && hard[id]) hitWork(id, dmg * SIEGE[k] * 1.5, x, z) }
        m.run = RUSH; m.v = Math.max(0, l - 0.6) / RUSH
        break
      }
      case 'thet':
        spawn('bo', 12 + c.stage * 9, x, z, 5)
        each(x, z, a.r, hasten)
        break
      case 'muaTen': cx = m.tx; cz = m.tz; m.drops = 26 + c.stage * 6; m.dropT = 0
    }
    w.say({ t: 'bossDon', kind: c.kind, act: c.act, x: cx, y: Math.max(w.land.y(cx, cz), WATER), z: cz, r: a.r, dx: c.dx, dz: c.dz })
  }
  const hasten = (i: number) => { haste[i] = Math.max(haste[i], 8) }

  /** returns the speed at which he walks this step, or -1 while he stands in one of his moves */
  const lead = (i: number, dt: number): number => {
    const k = f.kind[i], id = f.id[i], c = chiefOf(id), m = minds.get(id)
    if (!c || !m) return SPEED[k]
    const acts = BOSS_ACT[c.kind as BossKind], x = f.x[i], z = f.z[i], r = RADIUS[k], q = f.hp[i] / f.maxHp[i], stage = q < 0.3 ? 2 : q < 0.6 ? 1 : 0
    if (stage > c.stage) { c.stage = stage as 1 | 2; m.call = Math.min(m.call, 0.4); m.rest = Math.min(m.rest, 0.4) }
    m.rest -= dt * (1 + 0.25 * c.stage); m.call -= dt; m.rain -= dt; m.lunge -= dt; c.actT += dt
    if (m.drops > 0 && (m.dropT -= dt) <= 0) {
      m.dropT = (acts.muaTen.dur - acts.muaTen.hit) / (26 + c.stage * 6); m.drops--
      const a = w.rng.range(0, TAU), d = Math.sqrt(w.rng.next()) * acts.muaTen.r, tx = m.tx + Math.sin(a) * d, tz = m.tz + Math.cos(a) * d
      w.fire.shoot({ kind: 'tenGiac', x: tx - 2.5, y: Math.max(w.land.y(tx, tz), WATER) + 15, z: tz - 4, tx, tz, dmg: DMG[k] * acts.muaTen.k * 0.3, r: 1.1 })
    }
    if (c.act) {
      const a = acts[c.act]
      goal[i] = 0
      f.act[i] = DO.danh
      if (!m.done && c.actT >= a.hit) { m.done = true; strike(i, c, m) }
      if (c.actT >= a.dur) { c.act = ''; m.rest = GAP[k] * (1 - 0.15 * c.stage); m.run = 0 }
      return -1
    }
    const has = (act: string) => !!acts[act] && acts[act].from <= c.stage
    const o = manNear(x, z), md = manD - r, mx = o >= 0 ? menX[o] - x : 0, mz = o >= 0 ? menZ[o] - z : 0
    const blow = has('bua') ? 'bua' : 'quay'
    // what is in his way decides where he goes, and when he is there, what he does
    if (((f.id[i] + tick) & 3) === 0) {
      goal[i] = 0
      if (lureT[i] > 0) head(i, lureX[i] - x, lureZ[i] - z)
      else if (o >= 0 && md < 11 && jam[i] < 1.2 && w.grid.clearWay(x, z, menX[o], menZ[o])) head(i, mx, mz)
      else { march(i, x, z, r + 1.4); if (!goal[i] && jam[i] > 1) { const b = beside(x, z, r + 1.4, true); if (b >= 0) goal[i] = NHA + b } }
    }
    if (m.rest > 0 || stunT[i] > 0) return o >= 0 && md < 1 ? 0 : goal[i] ? 0 : SPEED[k]
    const g = goal[i] >= NHA ? works[goal[i] - NHA] : undefined
    if (has('thet') && m.call <= 0 && f.n < cap - 40 && (g || (o >= 0 && md < 24))) { m.call = 24 - 4 * c.stage; begin(c, m, 'thet', mx, mz) }
    else if (has('muaTen') && m.rain <= 0 && o >= 0 && md < 24) { m.rain = 9 - 2 * c.stage; m.tx = menX[o]; m.tz = menZ[o]; begin(c, m, 'muaTen', mx, mz); c.dx = mx; c.dz = mz }
    else if (o >= 0 && md < acts[blow].r * 0.72) {
      let n = 0
      for (let j = 0; j < nLive; j++) if (Math.hypot(menX[live[j]] - x, menZ[live[j]] - z) < 5) n++
      begin(c, m, has('quay') && (n > 1 || w.rng.chance(0.35)) ? 'quay' : blow, mx, mz)
    } else if (has('lao') && m.lunge <= 0 && o >= 0 && md > 3.5 && md < acts.lao.len * 0.9 && w.grid.clearWay(x, z, menX[o], menZ[o])) { m.lunge = 7 - 1.5 * c.stage; begin(c, m, 'lao', mx, mz) }
    else if (g && !g.ruined) {
      // a wall is worth a run-up now and then
      if (has('lao') && m.lunge <= 0) { m.lunge = 9; begin(c, m, 'lao', g.x - x, g.z - z) } else begin(c, m, blow, g.x - x, g.z - z)
    }
    return goal[i] ? 0 : SPEED[k]
  }

  // ---------------------------------------------------------------- the crowd pushes

  // copies in the order of the table: neighbours in the field are neighbours in memory
  const sx = F(), sz = F(), sr = F(), sm = F(), gx = F(), gz = F(), gn = F()
  const pair = (j: number, end: number, x: number, z: number, r: number, m: number, from: number) => {
    let ax = 0, az = 0, an = 0
    for (let q = from; q < end; q++) {
      const dx = x - sx[q], dz = z - sz[q], c = r + sr[q], e = c * 1.45, d2 = dx * dx + dz * dz
      if (d2 >= e * e || sr[q] === 0) continue
      let d = Math.sqrt(d2), nx: number, nz: number
      if (d > 0.01) { nx = dx / d; nz = dz / d } else { const a = (j * 2.4 + q) % TAU; nx = Math.sin(a); nz = Math.cos(a); d = 0.01 }
      // hard where they touch, a breath of room beyond that
      let p = (e - d) * 0.05
      if (d < c) { p += (c - d) * 0.6; an++; gn[q]++ }
      const o = sm[q] / (m + sm[q])
      ax += nx * p * o * 2; az += nz * p * o * 2
      gx[q] -= nx * p * (1 - o) * 2; gz[q] -= nz * p * (1 - o) * 2
    }
    gx[j] += ax; gz[j] += az; gn[j] += an
  }
  const press = () => {
    const n = f.n
    for (let j = 0; j < n; j++) {
      const i = list[j], k = f.kind[i], r = RADIUS[k]
      sx[j] = f.x[i]; sz[j] = f.z[i]; sr[j] = r > WIDE ? 0 : r; gx[j] = 0; gz[j] = 0; gn[j] = 0
      // who stands and strikes is not easily moved
      sm[j] = MASS[k] * (goal[i] ? 3 : 1)
    }
    for (let j = 0; j < n; j++) {
      const r = sr[j]
      if (r === 0) continue
      const c = cell[list[j]]
      if (turns && !stir[c]) continue
      const x = sx[j], z = sz[j], m = sm[j]
      if (turns && !wake[c]) {
        // he waits himself: only those of his neighbours count who do not
        if (wake[c + 1]) pair(j, start[c + 2], x, z, r, m, start[c + 1])
        for (let o = c + N - 1; o <= c + N + 1; o++) if (wake[o]) pair(j, start[o + 1], x, z, r, m, start[o])
        continue
      }
      pair(j, start[c + 2], x, z, r, m, j + 1)
      pair(j, start[c + N + 2], x, z, r, m, start[c + N - 1])
    }
    // the wide ones: each against all within its reach
    for (let b = 0; b < nBig; b++) {
      const i = bigs[b], j = rank[i], x = sx[j], z = sz[j], r = RADIUS[f.kind[i]], m = sm[j], e = r + widest
      for (let q = at(z - e), q1 = at(z + e); q <= q1; q++) for (let t = start[q * N + at(x - e)], end = start[q * N + at(x + e) + 1]; t < end; t++) {
        const o = list[t], wide = sr[t] === 0
        if (o === i || (wide && o < i)) continue
        const dx = x - sx[t], dz = z - sz[t], c = r + RADIUS[f.kind[o]] * 0.9, d = Math.sqrt(dx * dx + dz * dz) || 0.01
        if (d >= c) continue
        const p = (c - d) * 0.4, h = sm[t] / (m + sm[t])
        gx[j] += (dx / d) * p * h * 2; gz[j] += (dz / d) * p * h * 2
        gx[t] -= (dx / d) * p * (1 - h) * 2; gz[t] -= (dz / d) * p * (1 - h) * 2
      }
    }
    // pressed from many sides he goes the middle way, or a dense crowd would tremble
    for (let j = 0; j < n; j++) if (gn[j] > 3.5) { const q = 3.5 / gn[j]; gx[j] *= q; gz[j] *= q }
    // nobody walks through our men
    for (let a = 0; a < nLive; a++) { qx = menX[live[a]]; qz = menZ[live[a]]; each(qx, qz, MAN, offMan) }
    for (let a = 0; a < nHost; a++) { qx = menX[host[a]]; qz = menZ[host[a]]; each(qx, qz, MAN, offMan) }
  }
  const offMan = (i: number) => {
    const dx = f.x[i] - qx, dz = f.z[i] - qz, d = Math.hypot(dx, dz) || 0.01, p = RADIUS[f.kind[i]] + MAN - d, j = rank[i]
    if (f.kind[i] >= BOSS) return
    gx[j] += (dx / d) * p * 0.5; gz[j] += (dz / d) * p * 0.5
  }

  // ---------------------------------------------------------------- one step

  const sorcery = (i: number, x: number, z: number) => {
    brew[i] = 1
    const b = nearBody(x, z, WAKE.r)
    if (!b) return
    brew[i] = WAKE.every; f.hitT[i] = 0
    const rise = (w.dead as Dead & { rise?: (b: Body) => boolean }).rise
    if (rise) { rise(b); return }
    // a graveyard without that knack: done by hand
    const q = s.bodies.indexOf(b)
    if (q < 0 || f.n >= cap) return
    s.bodies.splice(q, 1)
    spawn(FOE[b.kind].rises!, 1, b.x, b.z, 0)
    s.report.rose++
    w.say({ t: 'xacDay', x: b.x, y: b.y, z: b.z, big: false })
  }

  // ---------------------------------------------------------------- those who live out there

  /** from how near they take notice of a man; how far from home they follow him */
  const NOTICE = col(k => (k === 'soi' ? 17 : k === 'ho' ? 15 : k === 'heo' ? 9 : k === 'casau' ? 8 : k === 'cung' ? 17 : k === 'xac' || k === 'xacGiap' ? 22 : 15))
  const LEASH = col(k => (k === 'soi' ? 46 : k === 'ho' ? 40 : k === 'heo' ? 26 : k === 'casau' ? 16 : isDead(k) ? 44 : 34))
  const spotP = { x: 0, z: 0 }
  /** what it wants, thought over a few times a second; returns nothing, but sets its goal, its way (hx, hz) and in `haste` whether it charges */
  const wits = (i: number, L: Lair) => {
    const k = f.kind[i], x = f.x[i], z = f.z[i], r = RADIUS[k], home = Math.hypot(L.x - x, L.z - z), m = manNear(x, z), md = manD - r, was = goal[i]
    goal[i] = 0; lazy[i] = 0
    if (lureT[i] > 0) { if (m >= 0 && md < REACH[k] * 0.9) goal[i] = m + 1; else head(i, lureX[i] - x, lureZ[i] - z); return }
    const mx = m >= 0 ? menX[m] : 0, mz = m >= 0 ? menZ[m] : 0
    // Cổ Loa itself nobody enters, and its territory only in anger
    const safe = m < 0 || (Math.abs(mx) < HALF + 2 && Math.abs(mz) < HALF + 2) || (f.hurtT[i] > 5 && w.lairs.beyond(mx, mz) < 0)
    if (!safe && L.tired <= 0 && md < NOTICE[k] && L.mad <= 0) { L.mad = 5; w.say({ t: 'thay', kind: FOES[k], x, y: f.y[i], z, n: L.left }) }
    if (!safe && L.mad > 0 && md < 44 && home < LEASH[k]) {
      if (md < NOTICE[k] * 1.4) L.mad = Math.max(L.mad, 3)
      const dx = mx - x, dz = mz - z, d = Math.hypot(dx, dz) || 1
      if (k === CUNG ? md < REACH[k] * (was === m + 1 ? 1 : 0.85) : md < REACH[k]) { goal[i] = m + 1; return }
      // each has its own way of coming on
      if (k === HEO && brew[i] <= 0 && md > 3 && md < 12) { brew[i] = 5; haste[i] = 1.3; full[i] = 1; hx[i] = dx / d; hz[i] = dz / d; return }
      if (k === HO && brew[i] <= 0 && md > 3 && md < 8.5) { brew[i] = 4.5; full[i] = 1; cd[i] = 0.1; kx[i] += (dx / d) * md * 5.6; kz[i] += (dz / d) * md * 5.6; f.hitT[i] = 0; return }
      if (haste[i] > 0 && k === HEO) return
      // wolves come round from both sides, and spring back after a bite
      const side = (f.seed[i] * 16) & 1 ? 1 : -1, q = k === SOI ? (f.hitT[i] < 0.9 ? 2.4 : md < 9 && md > 2.5 ? 0.75 : 0) * side : jam[i] > 0.3 ? 1.4 * side : 0
      head(i, dx - dz * q, dz + dx * q)
      return
    }
    if (L.mad > 0 && home >= LEASH[k]) { L.mad = 0; L.tired = 5 }
    if (home > 9) { head(i, L.x - x, L.z - z); return }
    // at home: a few steps, and a long look round
    if (L.mad <= 0 && f.hurtT[i] > 6) f.hp[i] = Math.min(f.maxHp[i], f.hp[i] + f.maxHp[i] * 0.02)
    const t = s.time / (4 + 3 * f.seed[i]) + f.seed[i] * 20, n = Math.floor(t)
    if (t - n > 0.38) { lazy[i] = 2; return }
    const a = n * 2.4 + f.seed[i] * 40, d = 2.5 + ((n * 0.618 + f.seed[i]) % 1) * 4.5
    lazy[i] = 1; head(i, L.x + Math.sin(a) * d - x, L.z + Math.cos(a) * d - z)
  }
  /** 1 strolls, 2 stands */
  const lazy = B()
  const prowl = (i: number, dt: number) => {
    const k = f.kind[i], seed = f.seed[i], L = w.lairs.of(f.den[i]), x = f.x[i], z = f.z[i], r = RADIUS[k]
    if (!L) { vanish(i); return }
    const rising = f.age[i] < RISE[k], numb = stunT[i] > 0
    let v = SPEED[k] * (0.9 + 0.2 * ((seed * 7.31) % 1))
    if (rising || numb) { f.act[i] = rising ? DO.day : DO.choang; v = 0; struck[i] = 0 }
    else {
      if (((f.id[i] + tick) & 3) === 0) wits(i, L)
      const g = goal[i]
      if (g) {
        v = 0; f.act[i] = k === CUNG ? DO.ban : DO.danh
        if (!up[g - 1]) goal[i] = 0
        else if (cd[i] <= 0) { cd[i] = GAP[k] * (0.9 + 0.2 * seed); f.hitT[i] = 0; struck[i] = 1 }
      } else { f.act[i] = DO.di; if (lazy[i]) v *= lazy[i] === 1 ? 0.3 : 0 }
      if (struck[i] && f.hitT[i] >= LAND[k]) { struck[i] = 0; land(i) }
    }
    const y0 = w.land.y(x, z)
    if (v > 0) v *= (y0 < WATER - 0.15 && k !== CASAU ? 0.7 : 1) * (f.slow[i] > 0 ? 0.45 : 1) * (haste[i] > 0 ? (k === HEO ? 2.3 : 1.35) : 1) * (doom[i] ? 0.4 : 1)
    const ease = Math.min(1, dt * 6), q = Math.max(0, 1 - 6 * dt), j = rank[i]
    vx[i] += (hx[i] * v - vx[i]) * ease; vz[i] += (hz[i] * v - vz[i]) * ease
    let px = gx[j], pz = gz[j]
    const pl = px * px + pz * pz
    if (pl > 0.04) { const u = 0.2 / Math.sqrt(pl); px *= u; pz *= u }
    const mx = (vx[i] + kx[i]) * dt + px, mz = (vz[i] + kz[i]) * dt + pz
    kx[i] *= q; kz[i] *= q
    if (Math.abs(kx[i]) + Math.abs(kz[i]) < 0.05) kx[i] = kz[i] = 0
    spotP.x = x; spotP.z = z
    if (mx * mx + mz * mz > 1e-7) w.grid.walk(spotP, mx, mz, Math.min(0.7, r))
    let nx = spotP.x, nz = spotP.z
    // the bank of the Red River is as far as they go
    if (Math.abs(nx) < HALF && Math.abs(nz) < HALF) { nx = x; nz = z }
    f.x[i] = nx; f.z[i] = nz
    const y = w.land.y(nx, nz), slip = Math.min(1, dt * 6)
    f.y[i] += (Math.max(y, WATER - (k === CASAU ? 0.35 : 0.9)) - f.y[i]) * Math.min(1, dt * 14)
    gox[i] += ((nx - x) / dt - gox[i]) * slip; goz[i] += ((nz - z) / dt - goz[i]) * slip
    f.speed[i] = Math.hypot(gox[i], goz[i])
    if (v > 0.5 && f.speed[i] < v * 0.3) { jam[i] += dt; if (jam[i] > 1.2) { const a = seed * 40 + tick * 0.01; hx[i] = Math.sin(a); hz[i] = Math.cos(a); jam[i] = 0.4 } } else jam[i] = Math.max(0, jam[i] - dt * 2)
    const g = goal[i], want = g ? Math.atan2(menX[g - 1] - nx, menZ[g - 1] - nz) : f.speed[i] > 0.25 ? Math.atan2(hx[i], hz[i]) : f.face[i]
    f.face[i] = wrapAngle(f.face[i] + wrapAngle(want - f.face[i]) * Math.min(1, dt * 7))
  }

  const step = (dt: number) => {
    tick++
    if (!told) tell() // somebody runs without fire.ts
    sweep()
    look()
    if (!f.n) { if (dirty) sort(); return }
    plant()
    if (dirty) sort()
    rouse()
    press()
    const time = s.time, sec = dt
    // those called in during the step wait for the next one
    for (let i = 0, n = f.n; i < n; i++) {
      if (!(f.hp[i] > 0)) continue
      const k = f.kind[i], seed = f.seed[i]
      f.age[i] += sec; f.hurtT[i] += sec; f.hitT[i] += sec
      let sh = 0, dt = sec
      if (turns && k < BOSS && !f.den[i]) {
        const c = cell[i]
        if (!wake[c]) {
          // not now: on as before, unless a wall stands there
          idle[i] += sec
          const ax = onX[i], az = onZ[i]
          if (ax === 0 && az === 0) continue
          const nx = f.x[i] + ax * sec, nz = f.z[i] + az * sec, o = at(nz) * N + at(nx)
          if (o !== c && (solid(o) || shut[o])) { onX[i] = onZ[i] = 0; continue }
          f.x[i] = nx; f.z[i] = nz
          continue
        }
        if (wake[c] === 1) sh = turns
        // what goes by the clock makes up for the wait; the step itself is one step
        dt += idle[i]; idle[i] = 0
      }
      cd[i] -= dt; spike[i] -= dt; stunT[i] -= dt; haste[i] -= dt; lureT[i] -= dt; brew[i] -= dt
      if (f.slow[i] > 0) f.slow[i] = Math.max(0, f.slow[i] - dt)
      if (f.burn[i] > 0) {
        f.burn[i] = Math.max(0, f.burn[i] - dt)
        const dry = k >= XAC && k <= XACKHONG
        if (wound(i, doom[i] ? (f.maxHp[i] * dt * (1 + seed)) / ASH : BURN * dt * (dry ? 1.5 * diet : 1), false)) continue
      }
      if (run[i] > 0 && (run[i] += dt) > RUN * (0.8 + 0.2 * seed)) { vanish(i); continue }
      if (f.den[i]) { prowl(i, dt); continue }

      // what now?
      const fled = f.act[i] === DO.rut, rising = f.age[i] < RISE[k], numb = stunT[i] > 0 || rising
      let v = SPEED[k] * (0.88 + 0.24 * ((seed * 7.31) % 1))
      if (rising) { f.act[i] = DO.day; v = 0 }
      else if (fled) { if (((f.id[i] + (tick >> sh)) & (7 >> sh)) === 0) { flee(i, f.x[i], f.z[i]); if (f.hp[i] <= 0) continue } v *= 1.7 }
      else if (k >= BOSS) { const q = lead(i, dt); v = q < 0 ? 0 : q; if (q >= 0) f.act[i] = stunT[i] > 0 ? DO.choang : DO.di; if (stunT[i] > 0) v = 0 }
      else {
        if (numb) { f.act[i] = DO.choang; v = 0; struck[i] = 0 }
        else {
          if (((f.id[i] + (tick >> sh)) & ((hot[i] || k === KY || k === XACKY ? 3 : 7) >> sh)) === 0) {
            const was = goal[i]
            think(i)
            // the shock of a charge: twice the blow, and at once
            if (!was && goal[i] && (k === KY || k === XACKY) && f.speed[i] > SPEED[k] * 0.7) { full[i] = 1; cd[i] = 0 }
          }
          const g = goal[i]
          if (g) {
            v = 0
            const shoots = k === CUNG || k === PHAP || k === NEM
            f.act[i] = shoots ? DO.ban : DO.danh
            if (g < NHA && !up[g - 1]) goal[i] = 0
            else if (cd[i] <= 0) { cd[i] = GAP[k] * (0.9 + 0.2 * seed) + (sh ? Math.max(cd[i], -dt) : 0); f.hitT[i] = 0; struck[i] = 1 }
          } else f.act[i] = DO.di
          if (struck[i] && f.hitT[i] >= LAND[k]) { struck[i] = 0; land(i) }
          if (k === PHAP && brew[i] <= 0) sorcery(i, f.x[i], f.z[i])
        }
      }

      // legs
      const x = f.x[i], z = f.z[i], c0 = at(z) * N + at(x), r = RADIUS[k]
      if (v > 0) v *= pace[c0] * (f.slow[i] > 0 ? 0.45 : 1) * (haste[i] > 0 ? 1.35 : 1) * (doom[i] ? 0.4 : 1)
      const a = STRAY[k] * (Math.sin(time * (0.5 + seed) + seed * 40) + (seed - 0.5)), wx = hx[i] - hz[i] * a, wz = hz[i] + hx[i] * a
      const ease = Math.min(1, dt * (k === KY || k === XACKY ? 3 : r > WIDE ? 3.5 : 7))
      vx[i] += (wx * v - vx[i]) * ease; vz[i] += (wz * v - vz[i]) * ease
      // held up by those before him he leans on them less
      const drive = v > 0 ? 0.2 + 0.8 * Math.min(1, f.speed[i] / (v * 0.7)) : 1
      let bx = vx[i] * drive + kx[i], bz = vz[i] * drive + kz[i]
      if (kx[i] || kz[i]) { const q = Math.max(0, 1 - 6 * dt); kx[i] *= q; kz[i] *= q; if (Math.abs(kx[i]) + Math.abs(kz[i]) < 0.05) kx[i] = kz[i] = 0 }
      if (k >= BOSS) { const m = minds.get(f.id[i]), c = m && m.run > 0 ? chiefOf(f.id[i]) : null; if (m && c) { m.run -= dt; bx = c.dx * m.v; bz = c.dz * m.v } }
      const j = rank[i]
      let px = gx[j], pz = gz[j]
      // whoever strikes has his feet on the ground
      if (goal[i] && k < BOSS) { px *= 0.5; pz *= 0.5; if (px * px + pz * pz < 1e-4) px = pz = 0 }
      const pl = px * px + pz * pz
      // no more than a stride: otherwise a dense crowd would burst
      if (pl > 0.04) { const q = 0.2 / Math.sqrt(pl); px *= q; pz *= q }
      let mx = bx * sec + px, mz = bz * sec + pz
      if (bushy[c0]) for (let q = -N; q <= N; q += N) for (let p = -1; p <= 1; p++) {
        const t = tree[c0 + q + p]
        if (t === undefined || t < 0) continue
        const o = s.wilds[t]
        if (!o || o.left <= 0) continue
        const ex = x + mx - o.x, ez = z + mz - o.z, e = TRUNK[o.kind] + r * 0.7, d = Math.sqrt(ex * ex + ez * ez)
        // out of it, and round it on the side where it stands
        if (d < e && d > 0.01) { const u = (e - d) * 0.5, by = (wx * ez - wz * ex > 0 ? -1 : 1) * u * 0.8; mx += (ex / d) * u - (ez / d) * by; mz += (ez / d) * u + (ex / d) * by }
      }
      let nx = x + mx, nz = z + mz
      if (solid(c0)) {
        // a house was built over his head, or the crowd pressed him in: out by the shortest way
        const b = works[w.grid.at[c0]]!, ex = x - b.x || 0.1, ez = z - b.z || 0.1, size = WORK[b.kind], q = b.turn & 1
        const ox = b === fire ? 6 - Math.abs(ex) : ((q ? size.d : size.w) * CELL) / 2 - Math.abs(ex), oz = b === fire ? 6 - Math.abs(ez) : ((q ? size.w : size.d) * CELL) / 2 - Math.abs(ez)
        nx = x; nz = z
        if (ox < oz) nx += Math.sign(ex) * 3 * dt; else nz += Math.sign(ez) * 3 * dt
      } else {
        const e = r < 0.85 ? r : 0.85, wet = shut[c0]
        const cx = at(z) * N + at(nx + (mx > 0 ? e : -e))
        if (solid(cx) || (!wet && shut[cx])) { nx = x; vx[i] *= 0.3; kx[i] = 0 }
        const cz = at(nz + (mz > 0 ? e : -e)) * N + at(nx)
        if (solid(cz) || (!wet && shut[cz])) { nz = z; vz[i] *= 0.3; kz[i] = 0 }
      }
      const lim = HALF - 1
      nx = nx < -lim ? -lim : nx > lim ? lim : nx; nz = nz < -lim ? -lim : nz > lim ? lim : nz
      if (!(nx === nx && nz === nz)) { nx = x; nz = z; kx[i] = kz[i] = vx[i] = vz[i] = 0 }
      f.x[i] = nx; f.z[i] = nz
      const y = w.land.y(nx, nz)
      f.y[i] += ((y < WATER - 0.9 ? WATER - 0.9 : y) - f.y[i]) * Math.min(1, dt * 14)
      // the feet show how far it really got; to and fro does not count
      const slip = Math.min(1, dt * 6)
      const more = dt - sec
      gox[i] += ((nx - x + onX[i] * more) / dt - gox[i]) * slip; goz[i] += ((nz - z + onZ[i] * more) / dt - goz[i]) * slip
      f.speed[i] = Math.sqrt(gox[i] * gox[i] + goz[i] * goz[i])
      if (turns) {
        // until the next turn: his own way, but no faster than he really got on; what the others push him does not carry on
        const go = Math.sqrt(vx[i] * vx[i] + vz[i] * vz[i]), u = go > 0.05 ? Math.min(1, f.speed[i] / (go * 0.7)) : 0
        onX[i] = vx[i] * u; onZ[i] = vz[i] * u
      }
      if (v > 0 && f.speed[i] < v * 0.3) jam[i] += dt
      else if (jam[i] > 0) jam[i] = Math.max(0, jam[i] - dt * (goal[i] ? 0.35 : 2))

      // eyes
      let want = NaN
      const g = goal[i]
      if (k >= BOSS && s.chiefs.length) { const c = chiefOf(f.id[i]); if (c && c.act) want = Math.atan2(c.dx, c.dz) }
      if (want !== want) {
        if (g > 0 && g < NHA) want = Math.atan2(menX[g - 1] - nx, menZ[g - 1] - nz)
        else if (g >= NHA) { const b = works[g - NHA]; if (b) want = Math.abs(b.x - nx) + Math.abs(b.z - nz) > 0.1 ? Math.atan2(b.x - nx, b.z - nz) : f.face[i] }
        else if (f.speed[i] > 0.25) want = Math.atan2(wx, wz)
      }
      if (want === want) f.face[i] = wrapAngle(f.face[i] + wrapAngle(want - f.face[i]) * Math.min(1, dt * (r > WIDE ? 4 : 9)))
    }
    dirty = true
    settle()
    if (dirty) sort()
  }

  let cnt = 0, sec = 0
  const countOne = () => { cnt++ }
  const slowOne = (i: number) => { f.slow[i] = Math.max(f.slow[i], f.kind[i] >= BOSS ? sec * 0.4 : sec) }
  const lureOne = (i: number) => { if (f.act[i] === DO.rut || doom[i]) return; lureT[i] = Math.max(lureT[i], f.kind[i] >= BOSS ? sec * 0.5 : sec); lureX[i] = qx; lureZ[i] = qz; if (goal[i] >= NHA) goal[i] = 0 }

  // a save is always of a morning: whoever led the enemy then is gone
  s.chiefs.length = 0

  return {
    start, list, spike, mark, settleIn, moveOut,
    raiders() { if (!roaming) return f.n; let n = 0; for (let i = 0; i < f.n; i++) if (!f.den[i]) n++; return n },
    spawn, step, hurt, blast, lance, nearest, each, rout, shove, stun, sear, thick, ours, burst, finish, ease, adopt, lose, tidy,
    count(x, z, r) { cnt = 0; each(x, z, r, countOne); return cnt },
    row(id) { const i = slot[id & MASK]; return i >= 0 && i < f.n && f.id[i] === id && f.hp[i] > 0 ? i : -1 },
    slow(x, z, r, t) { sec = t; each(x, z, r, slowOne) },
    lure(x, z, r, t) { sec = t; qx = x; qz = z; each(x, z, r, lureOne) },
  }
}
