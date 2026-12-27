/**
 * The country as one gets to know it: which of it has been seen, where the generals wait, and the post-horses. Whoever has
 * been to a place with a name finds a horse there the next time, from the fire of Cổ Loa or from any other such place; and
 * from wherever he stands he can ride home.
 */
import { HEROES, HALF, type HeroId, type Roads, type World } from '../core/types.ts'
import { BY_SEA, HOMES, ISLES, PLACES, at } from '../core/viet.ts'
import { THICK, fortName, forts } from './forts.ts'

/** a square of the chart, in units; how far from him it clears */
export const SQUARE = 64, SEE = 92
/** how near one has to be to the fire, or to a post, to mount; no enemy may be so near */
const FIRE = 26, POST = 18, FOE = 15
export const squareOf = (x: number, z: number) => (Math.floor(x / SQUARE) + 256) * 512 + Math.floor(z / SQUARE) + 256

interface Spot { x: number; z: number }
/** Beyond the river the country is the same in every game, so what was found once holds for all of them. */
const found = new Map<string, Spot>()
/** level open ground near a point: spirals outward from it */
function spot(w: World, name: string, x: number, z: number, room: number, off: readonly Spot[] = []): Spot {
  const old = found.get(name)
  if (old) return old
  const { wide } = w.land, dry = (a: number, b: number) => wide.y(a, b) > 0.55 && wide.slope(a, b) < 0.3
  let best = { x, z }
  for (let k = 0; k < 900; k++) {
    const r = 2.6 * Math.sqrt(k), a = k * 2.39996, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
    if (!dry(px, pz) || off.some(o => (o.x - px) ** 2 + (o.z - pz) ** 2 < 24 * 24)) continue
    let ok = true, lo = 99, hi = -99
    for (let q = 0; q < 12 && ok; q++) { const d = q < 6 ? room : room * 2.4, u = px + Math.cos(q * 1.047) * d, v = pz + Math.sin(q * 1.047) * d; ok = dry(u, v); if (q < 6) { const y = wide.y(u, v); lo = Math.min(lo, y); hi = Math.max(hi, y) } }
    if (ok && hi - lo < 0.9) { best = { x: px, z: pz }; break }
  }
  found.set(name, best)
  return best
}

export const isAway = (id: HeroId) => !!HOMES[id]
/** where a general is at home, out in the country; null for those of Cổ Loa itself */
export function homeOf(w: World, id: HeroId): Spot | null {
  const h = HOMES[id]
  if (!h) return null
  const old = found.get(id)
  if (old) return old
  const off: Spot[] = []
  for (const q of HEROES) { if (q === id) break; const o = HOMES[q]; if (o && Math.abs(o.lon - h.lon) < 0.3 && Math.abs(o.lat - h.lat) < 0.3) off.push(homeOf(w, q)!) }
  const [x, z] = at(h.lon, h.lat)
  return spot(w, id, x, z, 3.4, off)
}
/** where the horse of a place stands */
export function postOf(w: World, name: string): Spot | null {
  const p = PLACES.find(q => q.name === name)
  if (!p || name === 'Cổ Loa') return null
  const off: Spot[] = []
  for (const q of HEROES) { const o = HOMES[q]; if (o) { const [x, z] = at(o.lon, o.lat); if (Math.hypot(x - p.x, z - p.z) < 90) off.push(homeOf(w, q)!) } }
  return spot(w, '@' + name, p.x, p.z, 3, off)
}
/** is this near a hearth or a post, so that nothing should grow or live there? In the numbers of the map, which cost nothing to ask */
const KEEP: Spot[] = [...HEROES.flatMap(q => { const o = HOMES[q]; if (!o) return []; const [x, z] = at(o.lon, o.lat); return [{ x, z }] }), ...PLACES]
export const settled = (x: number, z: number, r: number) => KEEP.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < r * r)
export const cleared = (x: number, z: number, r: number) => { for (const o of found.values()) if ((o.x - x) ** 2 + (o.z - z) ** 2 < r * r) return true; return false }

/** a post within a step or two, for those who walk */
export const postNear = (x: number, z: number): Spot | null => { for (const [k, o] of found) if (k[0] === '@' && Math.abs(o.x - x) < 4 && Math.abs(o.z - z) < 4) return o; return null }

export function makeRoads(w: World): Roads {
  const { s } = w, seen = new Set(s.known), been = new Set(s.been), inner = w.land.camps.map(c => ({ x: c.x, z: c.z, yaw: c.yaw }))
  let last = -1, beat = 0

  const look = (x: number, z: number) => {
    const i = Math.floor(x / SQUARE), j = Math.floor(z / SQUARE)
    for (let b = j - 2; b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) {
      const k = (a + 256) * 512 + b + 256
      if (seen.has(k) || Math.hypot((a + 0.5) * SQUARE - x, (b + 0.5) * SQUARE - z) > SEE) continue
      seen.add(k); s.known.push(k)
    }
  }
  // whoever lives here knows the land about
  for (const a of [-96, -32, 32, 96]) for (const b of [-96, -32, 32, 96]) look(a, b)
  /** everybody who still waits, to his place: at home in the country, or inside Cổ Loa while friends play together */
  const settle = () => {
    w.land.camps.forEach((c, i) => {
      const h = w.land.shut ? null : homeOf(w, c.hero), q = inner[i]
      c.x = h ? h.x : q.x; c.z = h ? h.z : q.z; c.yaw = h ? 0.35 : q.yaw
      const m = s.mates.find(o => o.id === c.hero)
      if (m && (m.state === 'xa' || m.state === 'gap')) { m.x = c.x; m.z = c.z; m.y = w.land.y(c.x, c.z); m.face = c.yaw }
    })
  }
  /** an outpost by its call, '#' and its number */
  const fort = (to: string) => (to[0] === '#' ? forts(s).find(b => b.id === +to.slice(1)) : undefined)
  /** the place whose post he stands at; '' at the fire; null anywhere else */
  const mount = (): string | null => {
    const p = s.self
    if (p.x * p.x + p.z * p.z < FIRE * FIRE) return ''
    for (const b of forts(s)) if ((b.x - p.x) ** 2 + (b.z - p.z) ** 2 < POST * POST) return '#' + b.id
    for (const n of been) { const q = PLACES.find(o => o.name === n); if (!q || Math.abs(q.x - p.x) > 90 || Math.abs(q.z - p.z) > 90) continue; const o = postOf(w, n)!; if ((o.x - p.x) ** 2 + (o.z - p.z) ** 2 < POST * POST) return n }
    return null
  }
  const may: Roads['may'] = to => {
    const p = s.self
    if (w.land.shut || w.turn) return 'chung'
    if (p.down > 0 || s.phase === 'thua') return 'nga'
    if (w.army.nearest(p.x, p.z, FOE) >= 0) return 'giac'
    if (!to) return Math.max(Math.abs(p.x), Math.abs(p.z)) < 40 ? 'day' : ''
    if (to[0] === '#' ? !fort(to) : !been.has(to)) return 'la'
    const at = mount()
    return at === null ? 'xa' : at === to ? 'day' : ''
  }

  return {
    settle, may, mount,
    knows: (x, z) => seen.has(squareOf(x, z)),
    been: n => been.has(n),
    post: n => (been.has(n) ? postOf(w, n) : null),
    ride(to) {
      if (may(to)) return false
      const p = s.self, b = fort(to), o = b ?? (to ? postOf(w, to)! : { x: 0, z: 5 }), sea = BY_SEA.has(to) || [...BY_SEA].some(n => been.has(n) && Math.hypot(postOf(w, n)!.x - p.x, postOf(w, n)!.z - p.z) < 160)
      let x = o.x + 3.4, z = o.z + 3.2
      // before the gate of an outpost, or beside it where that is better ground
      if (b) for (let i = 0; i < 12; i++) { const a = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.52, px = b.x + Math.sin(a) * (THICK + 2.2), pz = b.z + Math.cos(a) * (THICK + 2.2); if (w.land.open(px, pz) && w.land.y(px, pz) > 0) { x = px; z = pz; break } }
      const from = { x: p.x, z: p.z }
      p.x = x; p.z = z; p.y = w.land.y(x, z); p.work = -1; p.dash = 0; if (p.mount === 'thuyen') p.mount = ''
      s.mates.forEach((m, i) => { if (m.state === 'theo' && m.order === 'theo' && Math.hypot(m.x - from.x, m.z - from.z) < 60) { const a = i * 1.9; m.x = x + Math.sin(a) * 2.2; m.z = z + Math.cos(a) * 2.2; if (!w.land.open(m.x, m.z)) { m.x = x; m.z = z } } })
      w.roam.settle(); last = -1
      w.say({ t: 'phi', to: b ? fortName(s, b) : to, x, y: p.y, z, sea })
      return true
    },
    step() {
      if (w.land.shut || beat++ % 8) return
      const p = w.crew[0].self
      // the post is chosen before the trees round it come in sight; one at a time, for it takes some looking about
      for (const q of PLACES) if (!found.has('@' + q.name) && q.name !== 'Cổ Loa' && Math.abs(q.x - p.x) < 260 && Math.abs(q.z - p.z) < 260) { postOf(w, q.name); break }
      const k = Math.floor(p.x / 16) * 4096 + Math.floor(p.z / 16)
      if (k === last) return
      last = k
      look(p.x, p.z)
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) < HALF) return
      for (const q of PLACES) {
        if (been.has(q.name) || q.name === 'Cổ Loa' || Math.abs(q.x - p.x) > q.r || Math.abs(q.z - p.z) > q.r) continue
        been.add(q.name); s.been.push(q.name)
        w.say({ t: 'toiNoi', name: q.name, x: p.x, y: p.y, z: p.z })
        // whoever sails so far does not come home with empty hands
        const find = ISLES.some(o => o.name === q.name) ? 200 : BY_SEA.has(q.name) ? 60 : 0
        if (find) { w.town.gain('tien', find); w.say({ t: 'roi', res: 'tien', n: find, x: p.x, y: p.y + 0.6, z: p.z }) }
      }
    },
  }
}
