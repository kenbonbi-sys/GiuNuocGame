/**
 * Who lives out in the country: beasts by the kind of ground, camps of the Nguyên, old battlefields that wake at night. A lot
 * of 64 by 64 units holds one lair or none, always the same one; only those near the chieftain are there at all. What he has
 * done to a lair is remembered by its number. Inside the territory of the citadel, which grows with its fire, it is quiet.
 *
 * Those of a lair stand in the same columns as the invaders, marked by `Foes.den`, so that every weapon knows them; how they
 * think is in army.ts. Nothing here touches the dice of the game: the days at home go on as if nobody lived out here.
 */
import { age } from '../core/life.ts'
import { Rng } from '../../core/math.ts'
import { heart } from '../core/data.ts'
import { settled } from './roads.ts'
import { outside } from './forts.ts'
import { HALF, type FoeKind, type Lair, type LairKind, type Lairs, type Res, type World } from '../core/types.ts'

const LOT = 64
/** a lair is there from so near on, and is left alone again from so far on */
const COME = 92, GO = 128
/** days until somebody lives there again */
const BACK: Record<LairKind, number> = { soi: 2, heo: 2, ho: 3, casau: 3, trai: 4, mo: 3 }
/** how far the quiet reaches from the fire, by its level: at first to the river */
export const TERRITORY = [HALF + 4, HALF + 4, 165, 210, 265, 330]
/** share of the lots where somebody lives */
const FULL = 0.56
/** at most so many of theirs at once */
const MOST = 90

type Say = [LairKind, number][]
const WHO: Record<string, Say> = {
  rung: [['soi', 0.42], ['heo', 0.26], ['ho', 0.32]], tre: [['heo', 0.5], ['soi', 0.25], ['trai', 0.25]], doi: [['soi', 0.5], ['ho', 0.4], ['trai', 0.1]],
  dong: [['heo', 0.32], ['trai', 0.34], ['mo', 0.26], ['soi', 0.08]], dam: [['casau', 0.85], ['mo', 0.15]], bai: [['casau', 0.5], ['trai', 0.5]],
}
export const LAIR_NAME: Record<LairKind, string> = { soi: 'Bầy sói', heo: 'Bầy lợn rừng', ho: 'Hang cọp', casau: 'Bến cá sấu', trai: 'Trại giặc', mo: 'Bãi tha ma' }

/** what lives in a lot, or null; the same every time it is asked */
export function lairAt(w: World, i: number, j: number): Omit<Lair, 'left' | 'mad' | 'tired' | 'awake' | 'props'> | null {
  const { land } = w, mx = (i + 0.5) * LOT, mz = (j + 0.5) * LOT
  // Cổ Loa itself and the near bank belong to the citadel
  if (Math.max(Math.abs(mx), Math.abs(mz)) < HALF + 8 + LOT / 2) return null
  const rng = new Rng((Math.imul(i + 911, 83492791) ^ Math.imul(j + 577, 27644437)) >>> 0)
  if (!rng.chance(FULL)) return null
  for (let t = 0; t < 14; t++) {
    const x = i * LOT + rng.range(10, LOT - 10), z = j * LOT + rng.range(10, LOT - 10), pick = rng.next(), yaw = rng.range(-Math.PI, Math.PI)
    // a day's quiet round every hearth and every post
    if (settled(x, z, 46)) continue
    if (!land.open(x, z) || land.y(x, z) < 0.5 || land.slope(x, z) > 0.3) continue
    let room = true
    for (let a = 0; a < 8 && room; a++) room = land.open(x + Math.sin(a * 0.785) * 5, z + Math.cos(a * 0.785) * 5)
    if (!room) continue
    const list = WHO[land.biomeAt(x, z)]
    if (!list) continue
    let q = pick, k = 0
    while (k < list.length - 1 && (q -= list[k][1]) > 0) k++
    const level = Math.min(9, 1 + Math.floor(Math.max(0, Math.hypot(x, z) - 170) / 140))
    let kind = list[k][0]
    // nobody meets a tiger on his first walk
    if (kind === 'ho' && level < 2) kind = 'heo'
    const most = kind === 'soi' ? Math.min(8, 2 + level) : kind === 'heo' ? Math.min(5, 1 + Math.ceil(level / 2)) : kind === 'ho' ? (level > 4 ? 2 : 1) : kind === 'casau' ? Math.min(4, 1 + Math.ceil(level / 3)) : kind === 'trai' ? Math.min(18, 4 + level * 2) : Math.min(16, 4 + level * 2)
    return { id: (i + 256) * 512 + j + 257, kind, x, z, yaw, level, most }
  }
  return null
}

/** tents in a ring, graves in crooked rows, a den in the middle */
function furnish(w: World, q: { id: number; kind: LairKind; x: number; z: number; yaw: number; level: number }): Lair['props'] {
  const rng = new Rng(q.id * 7 + 3), out: Lair['props'] = []
  const put = (what: Lair['props'][number]['what'], x: number, z: number, yaw: number, s: number, r: number) => { if (w.land.open(x, z) && w.land.slope(x, z) < 0.42) out.push({ what, x, z, yaw, s, r: r * s }) }
  if (q.kind === 'trai') { const n = Math.min(5, 2 + (q.level >> 1)); for (let k = 0; k < n; k++) { const a = q.yaw + (k / n) * 6.283, r = 7.6 + rng.range(-0.4, 0.8); put('leuGiac', q.x + Math.sin(a) * r, q.z + Math.cos(a) * r, a + Math.PI, rng.range(0.92, 1.05), 2.3) } }
  else if (q.kind === 'mo') { const n = Math.min(10, 4 + q.level), c = Math.cos(q.yaw), s = Math.sin(q.yaw); for (let k = 0; k < n; k++) { const u = ((k % 4) - 1.5) * 3 + rng.range(-0.5, 0.5), v = (Math.floor(k / 4) - 0.8) * 4.6 + rng.range(-0.6, 0.6); put('moDat', q.x + u * c + v * s, q.z - u * s + v * c, q.yaw + rng.range(-0.25, 0.25), rng.range(0.9, 1.15), 0.75) } }
  else if (q.kind === 'heo') put('cayDo', q.x, q.z, q.yaw, 1.1, 0.7)
  else if (q.kind !== 'casau') put('hangThu', q.x - Math.sin(q.yaw * 0.3) * 4.5, q.z - Math.cos(q.yaw * 0.3) * 4.5, q.yaw * 0.3, 1.05, 2.3)
  return out
}

/** who stands guard in a camp */
const guards = (n: number, level: number): FoeKind[] => Array.from({ length: n }, (_, k) => (k === 0 && level > 2 ? 'khien' : k % 4 === 3 ? 'cung' : level > 3 && k % 5 === 2 ? 'ky' : level > 5 && k % 7 === 1 ? 'khien' : 'bo'))

export function makeLairs(w: World): Lairs & { quiet(r: number): void } {
  const { s } = w, near = new Map<number, Lair>(), rng = new Rng(s.seed * 31 + 17)
  let li = 1e9, lj = 1e9, beat = 0
  /** lots within sight; those still to be asked, one a step, because asking makes the land there */
  let ask: [number, number][] = []
  let lots: NonNullable<ReturnType<typeof lairAt>>[] = []
  let told = 0
  const reach = () => told || TERRITORY[heart(s)]
  const beyond = (x: number, z: number) => Math.min(Math.hypot(x, z) - reach(), outside(s, x, z))
  const share = (L: Lair) => 0.75 + 0.32 * (L.level - 1)

  /** they stand about; `far`: not under his eyes */
  const people = (L: Lair) => {
    const kinds: FoeKind[] = L.kind === 'trai' ? guards(L.most, L.level).slice(0, L.left) : L.kind === 'mo' ? Array.from({ length: L.left }, (_, k) => (L.level > 3 && k % 6 === 5 ? 'xacGiap' : 'xac')) : Array.from({ length: L.left }, () => L.kind as FoeKind)
    kinds.forEach((kind, k) => {
      const a = rng.range(0, 6.283), r = L.kind === 'trai' ? rng.range(3, 6.5) : L.kind === 'ho' ? rng.range(1.5, 3) : rng.range(1.5, 7)
      let x = L.x + Math.sin(a) * r, z = L.z + Math.cos(a) * r
      if (!w.land.open(x, z)) { x = L.x; z = L.z }
      w.army.settleIn(L.id, kind, x, z, share(L), rng.next(), rng.range(-3.1, 3.1), k)
    })
  }
  const store = (L: Lair) => { if (L.left < L.most) s.dens[L.id] = [L.left, L.left ? age(s) : (s.dens[L.id]?.[1] ?? age(s))]; else delete s.dens[L.id] }
  const leave = (L: Lair) => { store(L); w.army.moveOut(L.id); near.delete(L.id); s.lairs = [...near.values()] }

  const asked = new Set<number>()
  const question = () => { const q = ask.pop(); if (!q) return; asked.add(q[0] * 4096 + q[1]); const l = lairAt(w, q[0], q[1]); if (l) lots.push(l) }

  const look = () => {
    const p = w.crew[0].self
    const i = Math.floor(p.x / LOT), j = Math.floor(p.z / LOT)
    if (i !== li || j !== lj) {
      const here = (id: number) => Math.abs(Math.floor(id / 512) - 256 - i) <= 2 && Math.abs(((id - 1) % 512) - 256 - j) <= 2, jump = Math.abs(i - li) > 2 || Math.abs(j - lj) > 2
      lots = jump ? [] : lots.filter(q => here(q.id)); ask = []
      for (let b = j - 2; b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) if (jump || !asked.has(a * 4096 + b)) ask.push([a, b])
      if (jump) asked.clear()
      else for (const k of asked) { const b = ((k + 2048) % 4096) - 2048, a = Math.round((k - b) / 4096); if (Math.abs(a - i) > 2 || Math.abs(b - j) > 2) asked.delete(k) }
      ask.sort((p, q) => Math.hypot(q[0] - i, q[1] - j) - Math.hypot(p[0] - i, p[1] - j))
      li = i; lj = j
      // after a jump the nearest at once
      if (jump) for (let k = 0; k < 9; k++) question()
    }
    for (const L of near.values()) if (w.land.shut || Math.hypot(L.x - p.x, L.z - p.z) > GO || beyond(L.x, L.z) < 0) leave(L)
    if (w.land.shut) return
    let n = 0
    for (const L of near.values()) n += L.left
    for (const q of lots) {
      if (near.has(q.id) || n >= MOST || Math.hypot(q.x - p.x, q.z - p.z) > COME || beyond(q.x, q.z) < 0) continue
      const was = s.dens[q.id]
      let left = q.most
      if (was) {
        const days = age(s) - was[1]
        if (days >= (was[0] ? 1 : BACK[q.kind])) delete s.dens[q.id]; else left = was[0]
      }
      const L: Lair = { ...q, left, mad: 0, tired: 0, awake: false, props: furnish(w, q) }
      near.set(q.id, L); s.lairs = [...near.values()]; n += left
      if (left && q.kind !== 'mo') { L.awake = true; people(L) }
    }
  }

  const prize = (L: Lair) => {
    const k = L.level, coins = { soi: 10, heo: 12, ho: 40, casau: 30, trai: 34, mo: 26 }[L.kind] + 9 * k
    const goods: [Res, number][] = L.kind === 'trai' ? [['go', 10 + 5 * k], ['lua', 12 + 5 * k], ['sat', 3 + 3 * k]] : L.kind === 'mo' ? [['dong', 5 + 3 * k]] : L.kind === 'casau' || L.kind === 'heo' ? [['lua', 8 + 4 * k]] : []
    const y = w.land.y(L.x, L.z)
    w.town.gain('tien', coins); s.report.coins += coins
    w.say({ t: 'roi', res: 'tien', n: coins, x: L.x, y: y + 0.6, z: L.z })
    goods.forEach(([r, n], i) => { w.town.gain(r, n); w.say({ t: 'roi', res: r, n, x: L.x + 1.2 * (i + 1), y: y + 0.4, z: L.z + 0.6 }) })
    w.say({ t: 'haO', kind: L.kind, x: L.x, y, z: L.z, coins })
  }

  return {
    reach, beyond, of: id => near.get(id),
    /** for the tools: a territory of that size whatever the fire says */
    quiet(r: number) { told = r },
    fell(id) {
      const L = near.get(id)
      if (!L || !L.left) return
      L.left--; L.mad = 8
      if (L.left) return
      s.dens[L.id] = [0, age(s)]; L.awake = false
      prize(L)
    },
    note() { for (const L of near.values()) store(L) },
    clear() { for (const L of [...near.values()]) leave(L); li = lj = 1e9 },
    step(dt) {
      if (!near.size && Math.max(Math.abs(w.crew[0].self.x), Math.abs(w.crew[0].self.z)) < HALF - COME + 8) return
      for (const L of near.values()) {
        if (L.mad > 0) L.mad -= dt
        if (L.tired > 0) L.tired -= dt
        if (L.kind !== 'mo') continue
        // at night it is enough to come by; by day one has to walk over them, and left alone they lie down again
        const p = w.crew[0].self
        const d = Math.hypot(p.x - L.x, p.z - L.z), night = s.phase === 'dem'
        if (!L.awake && L.left && s.phase !== 'rangDong' && p.down <= 0 && d < (night ? 30 : 8)) {
          L.awake = true; L.mad = 9; people(L)
          w.say({ t: 'thay', kind: 'xac', x: L.x, y: w.land.y(L.x, L.z), z: L.z, n: L.left })
        } else if (L.awake && s.phase === 'rangDong') L.awake = false
        else if (L.awake && !night && L.mad <= 0 && d > 40) { L.awake = false; w.army.moveOut(L.id) }
      }
      question()
      if (beat++ % 10 === 0) look()
    },
  }
}
