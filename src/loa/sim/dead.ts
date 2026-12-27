/** The fallen: where they lie, who has them on the shoulder, what the pyre pays, and which of them get up at night. */
import { EARLY, FOE, HEAP, HOST, MAX_BODIES, MAX_FOES, WORK } from '../core/data.ts'
import { bounty } from '../core/life.ts'
import { HALF, isDead, type Body, type Dead, type FoeKind, type Work, type World } from '../core/types.ts'

/** bodies that lie closer than this to one of them get up as one */
const PILE = 4.5
/** all are up after so many seconds; no more giants than this in one night, and no more than this in one giant */
const RISE = 25, GIANTS = 10, CROWD = 60
/** what a body brings, by the level of the pyre; without one, at the heart */
const PYRE = [1, 1.35, 1.7], BARE = 0.6
/** how far from the middle of a pyre one may stand */
const REACH = 6
/** share of the bodies round a shrine that stay down, by its level */
const HOLD = [0.45, 0.75, 1]
/** side of a drawer of the index, drawers per side */
const DRAWER = 8, M = Math.ceil((HALF * 2) / DRAWER)
/** fewer of everything on a telephone, and when a friend has to be told of each */
export const fieldMax = (w: World) => Math.min(w.s.marks.lite ? 500 : w.s.pals.some(p => !p.gone) ? MAX_FOES : HOST, w.army.most ?? HOST)

const shrines = (w: World) => w.s.works.filter(b => b.kind === 'mieu' && !b.ruined)
const held = (b: Body, by: Work[]) => by.some(m => (m.x - b.x) ** 2 + (m.z - b.z) ** 2 < WORK.mieu.reach![m.level - 1] ** 2 && b.seed < HOLD[m.level - 1])

/** how many of those still lying about would get up tonight */
export function risers(w: World): number {
  const by = shrines(w)
  let n = 0
  for (const b of w.s.bodies) if (FOE[b.kind].rises && !held(b, by)) n++
  return n
}

/** One thing that gets up: a body, or a heap of them. */
interface Riser { t: number; far: number; who: Body[] }

/** `rise` is an extra for the sorcerers: this one gets up here and now. */
export function makeDead(w: World): Dead & { rise(b: Body): boolean; again(): void } {
  const { s } = w
  const drawers: Body[][] = Array.from({ length: M * M }, () => [])
  let known = 0, nextId = 1, owed = 0
  let queue: Riser[] = [], qi = 0, clock = 0, awake = false

  const slot = (v: number) => { const i = Math.floor((v + HALF) / DRAWER); return i < 0 ? 0 : i >= M ? M - 1 : i }
  // where each was filed is written down, so that one that has been moved about by others is still found
  const place = new Map<Body, number>()
  const file = (b: Body) => { const i = slot(b.z) * M + slot(b.x); drawers[i].push(b); place.set(b, i) }
  const unfile = (b: Body) => {
    const p = place.get(b)
    if (p === undefined) return
    const d = drawers[p], i = d.indexOf(b)
    place.delete(b)
    if (i >= 0) { d[i] = d[d.length - 1]; d.pop() }
  }
  /** from the list itself: after loading, and when somebody else has taken one out of it */
  const refile = () => {
    for (const d of drawers) d.length = 0
    place.clear()
    for (const b of s.bodies) { if (!b.by) file(b); if (b.id >= nextId) nextId = b.id + 1 }
    known = s.bodies.length
  }
  refile()

  const remove = (b: Body) => {
    const i = s.bodies.indexOf(b)
    if (i < 0) return false
    unfile(b)
    s.bodies[i] = s.bodies[s.bodies.length - 1]; s.bodies.pop()
    known = s.bodies.length
    return true
  }
  const unload = (id: number) => { for (const { self: p } of w.crew) if (p.load.includes(id)) p.load = p.load.filter(q => q !== id) }
  /** the chieftain who has it on his shoulder */
  const bearer = (b: Body) => { for (const { self: p } of w.crew) if (p.load.includes(b.id)) return p; return s.self }

  /** gets up as what its kind gets up as; `n` in one body when it is a heap */
  const raise = (b: Body, kind: FoeKind, n: number, x: number, z: number) => {
    const f = s.foes, was = f.n
    w.army.spawn(kind, 1, x, z, 0)
    if (f.n > was) {
      const i = f.n - 1
      f.face[i] = b.face
      if (n > HEAP) f.hp[i] = f.maxHp[i] = f.maxHp[i] * (1 + (n - HEAP) / 40)
    }
    s.report.rose += n
    w.say({ t: 'xacDay', x, y: w.land.y(x, z), z, big: n > 1 })
  }
  const rise = (b: Body) => {
    const kind = FOE[b.kind].rises
    if (!kind || b.by || s.foes.n >= fieldMax(w) || !remove(b)) return false
    raise(b, kind, 1, b.x, b.z)
    return true
  }

  const drop = (b: Body, x: number, z: number) => {
    if (b.by) unload(b.id)
    unfile(b)
    b.by = 0; b.x = x; b.z = z; b.y = w.land.y(x, z)
    file(b)
  }

  return {
    rise, drop,
    /** for a list that was changed from outside, see net/far.ts */
    again: refile,

    fall(kind, x, z, face) {
      // the walking dead leave nothing behind, they only drop what they had
      if (isDead(kind) || !FOE[kind].coin) return
      if (s.bodies.length !== known) refile()
      if (s.bodies.length >= (s.marks.lite ? 500 : MAX_BODIES)) {
        let old: Body | null = null, best = -1
        for (const b of s.bodies) if (!b.by) { const v = b.t + Math.hypot(b.x, b.z) * 1.5; if (v > best) { best = v; old = b } }
        if (old) remove(old)
      }
      const b: Body = { id: nextId++, kind, x, y: w.land.y(x, z), z, face, t: 0, by: 0, seed: w.rng.next() }
      s.bodies.push(b); file(b); known = s.bodies.length
      if (awake && FOE[kind].rises && !held(b, shrines(w))) queue.push({ t: clock + 4 + b.seed * 4, far: 0, who: [b] })
    },

    near(x, z, r) {
      if (s.bodies.length !== known) refile()
      let best: Body | null = null, bd = r * r
      const look = (list: Body[]) => {
        for (let i = 0; i < list.length; i++) {
          const b = list[i], d = (b.x - x) ** 2 + (b.z - z) ** 2
          if (d < bd && !b.by) { bd = d; best = b }
        }
      }
      const x0 = slot(x - r), x1 = slot(x + r), z0 = slot(z - r), z1 = slot(z + r)
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > known) look(s.bodies)
      else for (let q = z0; q <= z1; q++) for (let p = x0; p <= x1; p++) look(drawers[q * M + p])
      return best
    },

    take(b, by) {
      if (b.by) return
      unfile(b)
      b.by = by
      w.say({ t: 'xacGom', x: b.x, y: b.y, z: b.z, by })
    },

    burn(ids, x, z) {
      let level = 0, n = 0, worth = 0
      for (const p of s.works) if (p.kind === 'thieu' && !p.ruined && p.level > level && (p.x - x) ** 2 + (p.z - z) ** 2 < REACH * REACH) level = p.level
      // the list may be the shoulder of the chieftain itself, which changes under our hands
      for (const id of [...ids]) {
        const b = s.bodies.find(q => q.id === id)
        if (!b) continue
        worth += FOE[b.kind].coin; n++
        remove(b); unload(id)
      }
      if (!n) return 0
      owed += worth * (level ? PYRE[level - 1] : BARE) * w.best('tien', 1) * (1 + EARLY * s.report.early) * bounty(s)
      const coins = Math.floor(owed + 1e-6)
      owed -= coins
      if (coins) w.town.gain('tien', coins)
      s.report.gathered += n; s.report.coins += coins
      w.say({ t: 'xacThieu', n, coins, x, y: w.land.y(x, z), z })
      return coins
    },

    wake() {
      if (s.bodies.length !== known) refile()
      queue = []; qi = 0; clock = 0; awake = true
      // nobody walks about with a dead man on the shoulder at night
      let k = 0
      for (const b of s.bodies) if (b.by) {
        const at = b.by === 1 ? bearer(b) : b, a = k++ * 2.4
        drop(b, at.x + Math.sin(a) * 0.9, at.z + Math.cos(a) * 0.9)
      }
      for (const { self: p } of w.crew) p.load = []
      const by = shrines(w), up = s.bodies.filter(b => FOE[b.kind].rises && !held(b, by)), free = new Set(up)
      const around = (b: Body) => {
        const out: Body[] = []
        for (let q = slot(b.z - PILE); q <= slot(b.z + PILE); q++) for (let p = slot(b.x - PILE); p <= slot(b.x + PILE); p++)
          for (const o of drawers[q * M + p]) if (free.has(o) && (o.x - b.x) ** 2 + (o.z - b.z) ** 2 < PILE * PILE) out.push(o)
        return out
      }
      // thickest heaps first, so that each giant stands where most of them lie
      const thick = up.map(b => ({ b, n: around(b).length })).filter(q => q.n >= HEAP).sort((p, q) => q.n - p.n)
      let giants = 0
      for (const { b } of thick) {
        if (giants >= GIANTS) break
        if (!free.has(b)) continue
        const who = around(b)
        if (who.length < HEAP) continue
        who.length = Math.min(who.length, CROWD)
        for (const o of who) free.delete(o)
        queue.push({ t: 0, far: Math.hypot(b.x, b.z), who }); giants++
      }
      for (const b of free) queue.push({ t: 0, far: Math.hypot(b.x, b.z), who: [b] })
      // the far ones first: they have the longest way, and those by the wall come last, when one thinks it is over
      queue.sort((p, q) => q.far - p.far)
      const groups = Math.min(12, Math.max(1, Math.ceil(queue.length / 6)))
      queue.forEach((r, i) => { r.t = 1.5 + (Math.floor((i / queue.length) * groups) / Math.max(1, groups - 1)) * (RISE - 3) + w.rng.next() * 1.2 })
      queue.sort((p, q) => p.t - q.t)
    },

    step(dt) {
      if (s.bodies.length !== known) refile()
      for (const b of s.bodies) {
        b.t += dt
        if (b.by === 1) { const p = bearer(b); b.x = p.x; b.z = p.z; b.y = p.y }
      }
      if (!awake) return
      if (s.phase !== 'dem') { awake = false; queue = []; qi = 0; return }
      clock += dt
      while (qi < queue.length && queue[qi].t <= clock && s.foes.n < fieldMax(w)) {
        const r = queue[qi++]
        // some may have been brought to the fire in the meantime, or are being carried right now
        const who = r.who.length > 1 ? r.who.filter(b => !b.by && s.bodies.includes(b)) : r.who
        if (who.length >= HEAP) {
          let x = 0, z = 0
          for (const b of who) { x += b.x / who.length; z += b.z / who.length; remove(b) }
          if (!w.land.open(x, z)) { x = who[0].x; z = who[0].z }
          raise(who[0], 'xacKhong', who.length, x, z)
        } else for (const b of who) {
          if (b.by) queue.push({ t: clock + 2, far: 0, who: [b] })
          else rise(b)
        }
      }
    },
  }
}
