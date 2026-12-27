/** Recipes for the village and its people: gathering, building, losing, the pyre, those who come and those who grow. */
import { CELL, type EvOf, type Level, type NodeKind, type Res, type WorkKind } from '../core/types.ts'
import { WORK } from '../core/data.ts'
import { DRESS, RED, TAU, WARM, pick, rnd, type Dress, type InkName, type LoaPress, type Shape } from './press.ts'
import { GOLD, WHITE, blood, slam } from './war.ts'

/** the picture that stands for a good, and what flies off when it is worked */
const GOODS: Record<Res, { icon: Shape; ink: InkName; size: number; bits: readonly Shape[]; bitInk: InkName }> = {
  go: { icon: 'van', ink: 'go', size: 0.34, bits: ['dam', 'dam', 'van'], bitInk: 'go' },
  tre: { icon: 'tre', ink: 'tre', size: 0.4, bits: ['dam', 'tre'], bitInk: 'tre' },
  rom: { icon: 'rom', ink: 'rom', size: 0.42, bits: ['rom', 'dam'], bitInk: 'rom' },
  da: { icon: 'daA', ink: 'da', size: 0.28, bits: ['daA', 'daB'], bitInk: 'da' },
  dong: { icon: 'daB', ink: 'dongNong', size: 0.28, bits: ['daA', 'daB'], bitInk: 'dongNong' },
  sat: { icon: 'daA', ink: 'sat', size: 0.28, bits: ['daA', 'daB'], bitInk: 'sat' },
  lua: { icon: 'lua', ink: 'lua1', size: 0.42, bits: ['canh', 'dam'], bitInk: 'lua1' },
  tien: { icon: 'cham', ink: 'dongNong', size: 0.22, bits: ['manh'], bitInk: 'vang' },
}
/** how high on it the blow lands */
const HIGH: Partial<Record<NodeKind, number>> = { canh: 0.25, cuoi: 0.2, tranh: 0.45, luaMa: 0.5 }

/** goods leap out of a point and fly to the chieftain, or up to the counters of the page */
function send(p: LoaPress, res: Res, n: number, x: number, y: number, z: number, to: 'hero' | 'purse', life = 0.65, after = 0) {
  const g = GOODS[res]
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), v = rnd(1.2, 3.4)
    const q = p.sp.stamp('sang', g.icon, g.ink).at(x, y, z).vel(Math.cos(a) * v, rnd(5, 8), Math.sin(a) * v).drag(1.4).grav(6).roll(rnd(-0.4, 0.4), rnd(-3, 3)).size(g.size * 0.5, g.size)
    ;(to === 'hero' ? q.toHero() : q.toDrum()).life(life * rnd(0.9, 1.15), 0.97).after(after + i * 0.05).put()
  }
}

export function gather(p: LoaPress, e: EvOf<'gat'>) {
  const { kind, res, x, z, self, done } = e
  if (!p.tier(x, z, 2) || !p.may(self ? 0 : 6, false)) return
  const s = p.sp, h = s.hero, y = p.top(x, z), g = GOODS[res], up = HIGH[kind] ?? 1.05, soft = up < 1, k = self ? 1 : 0.5
  // the blow lands on the side the worker stands
  const dx = self ? h.x - x : rnd(-1, 1), dz = self ? h.z - z : rnd(-1, 1), d = Math.hypot(dx, dz) || 1, out = soft ? 0.1 : kind === 'cay' || kind === 'lim' ? 0.45 : 0.95, hx = x + (dx / d) * out, hz = z + (dz / d) * out
  p.low(!self)
  if (self && !soft) s.stamp('sang', 'sao', 'vang').at(hx, y + up, hz).size(0.1, 0.5).roll(rnd(0, 1.5)).life(0.12, 0.45).put()
  if (soft) p.chips(3 * k, g.bits, g.bitInk, hx, y + up, hz, 1.6, 3.4, 0.13, 0.7)
  else {
    // chips fly back at who strikes
    for (let i = p.n(6 * k); i > 0; i--) { const a = Math.atan2(dz, dx) + rnd(-1.1, 1.1), v = rnd(1.4, 4.2); p.sp.stamp('vat', pick(g.bits), g.bitInk).at(hx, y + up, hz).vel(Math.cos(a) * v, rnd(2.4, 6), Math.sin(a) * v).size(rnd(0.09, 0.19)).grav(20).drag(0.8).tumble(rnd(-14, 14), y + 0.05).life(rnd(0.7, 1.1), 0.75).put() }
    if (res === 'go' && (kind === 'cay' || kind === 'lim') || res === 'tre') for (let i = p.n(4 * k); i > 0; i--) p.sp.stamp('vat', 'la', 'la').at(x + rnd(-1.1, 1.1), y + rnd(2.6, 4.6), z + rnd(-1.1, 1.1)).vel(rnd(-0.8, 0.8), rnd(-0.4, 0.6), rnd(-0.8, 0.8)).drag(1.4).grav(2.6).sway(0.5).tumble(rnd(-6, 6)).size(rnd(0.12, 0.22)).life(rnd(1, 1.8), -0.7).put()
    if (res === 'da' || res === 'dong' || res === 'sat') { p.slivers(4 * k, res === 'dong' ? 'vang' : 'tan', hx, y + up, hz, 7, 0.11, 0.28, 0.5); p.dust(2, hx, y + up * 0.6, hz, 0.1, 1.2, 0.3, 0.6) }
  }
  p.low(false)
  if (self) send(p, res, Math.min(3, Math.max(1, Math.ceil(e.n / 2))), hx, y + up + 0.1, hz, 'hero', 0.55, 0.04)
  if (!done) return
  if (soft) { p.dust(2, x, y, z, 0.2, 1.2, 0.3, 0.5); return }
  // worked out: the last of it comes down
  p.dust(8, x, y, z, 0.7, 3.4, 0.7, 0.95); p.chips(8, g.bits, g.bitInk, x, y + 1.2, z, 4, 7, 0.2, 1.1); p.jar(self ? 0.12 : 0.05, x, z)
  if (res === 'tre' || res === 'go') for (let i = p.n(12); i > 0; i--) s.stamp('vat', 'la', 'la').at(x + rnd(-1, 1), y + rnd(1.5, 4), z + rnd(-1, 1)).vel(rnd(-3, 3), rnd(0, 3), rnd(-3, 3)).drag(1.6).grav(2.6).sway(0.6).tumble(rnd(-6, 6)).size(rnd(0.14, 0.28)).life(rnd(1.1, 2), -0.7).put()
  if (self) p.dot(x, y, z, 1.6, 'vang', 0.45)
}

/** the tool is too soft: it springs back, one cold spark, and nothing comes off */
export function tooSoft(p: LoaPress, e: EvOf<'cung'>) {
  const s = p.sp, h = s.hero, y = p.top(e.x, e.z), dx = h.x - e.x, dz = h.z - e.z, d = Math.hypot(dx, dz) || 1, x = e.x + (dx / d) * 0.9, z = e.z + (dz / d) * 0.9
  s.stamp('sang', 'tia', 'bac').at(x, y + 1.1, z).size(0.25, 1).roll(0.5).life(0.2, 0.35).put()
  for (let i = 0; i < 5; i++) s.stamp('sang', 'manh', i % 2 ? 'bac' : 'tan').at(x, y + 1.1, z).vel((dx / d) * rnd(3, 7) + rnd(-2.5, 2.5), rnd(1, 4.5), (dz / d) * rnd(3, 7) + rnd(-2.5, 2.5)).size(0.12).streak(0.03).wide(0.6).drag(3).grav(9).life(rnd(0.2, 0.36), -0.4).put()
  p.jolt(0.06)
}

/** a villager sets a load down by the fire */
export function deliver(p: LoaPress, e: EvOf<'gop'>) {
  const a = rnd(0.1, 0.9) * Math.PI, x = Math.cos(a) * 5, z = Math.sin(a) * 5
  if (!p.tier(x, z) || !p.may(2, false)) return
  send(p, e.res, 1, x, p.top(x, z) + 0.8, z, 'purse', 0.8)
}

export function loot(p: LoaPress, e: EvOf<'roi'>) {
  const { x, z } = e
  if (!p.tier(x, z) || !p.may(4, true)) return
  const y = p.top(x, z), near = Math.hypot(x - p.sp.hero.x, z - p.sp.hero.z) < 14
  p.sp.stamp('sang', 'cham', 'vang').at(x, y + 0.2, z).flat().size(0.2, 0.7).life(0.3, 0.3).put()
  send(p, e.res, Math.min(4, Math.ceil(e.n / 3)), x, y + 0.5, z, near ? 'hero' : 'purse', 0.95, 0.06)
}

export function harvest(p: LoaPress, e: EvOf<'thuLua'>) {
  const { x, z } = e, y = p.top(x, z), n = Math.min(8, Math.ceil(e.n / 3) + 2)
  if (!p.tier(x, z, 4)) return
  p.mark('bang', x, y, z, { ink: 'vang', r0: 0.6, r1: 4.4, life: 1.1, turn: 0.5, p: [4, 2, 0.3] })
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, r = rnd(0.6, 3), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
    p.sp.stamp('sang', 'lua', 'lua1').at(px, y + 0.3, pz).vel(Math.cos(a) * 1.2, rnd(6, 9), Math.sin(a) * 1.2).drag(1.1).grav(4).roll(rnd(-0.3, 0.3), rnd(-1.5, 1.5)).toDrum().size(0.25, 0.5).life(rnd(1.1, 1.5), 0.97).after(i * 0.07).put()
    p.sp.stamp('vat', 'canh', 'lua1').at(px, y + 0.8, pz).vel(rnd(-1.5, 1.5), rnd(2, 5), rnd(-1.5, 1.5)).drag(1.2).grav(7).tumble(rnd(-8, 8)).size(0.09, 0.13).life(0.9, -0.6).after(i * 0.07).put()
  }
}

// ---------------------------------------------------------------- bodies

/** Lifted with respect: something pale and soft that rises a little way and is gone. */
export function pickUp(p: LoaPress, e: EvOf<'xacGom'>) {
  const { x, z } = e, t = p.tier(x, z)
  if (!t || !p.may(e.by === 1 ? 0 : 4, false)) return
  const y = p.top(x, z)
  p.low(e.by !== 1)
  for (let i = 0; i < 2; i++) p.air.put('bot', x + rnd(-0.3, 0.3), y + 0.3, z + rnd(-0.2, 0.2), rnd(-0.2, 0.2), 0.7, 0, 0.35, rnd(0.8, 1.15), 1.5, i * 0.12, 0.6, 0.55, 0, 0.55, 0.8)
  for (let i = 0; i < 5; i++) p.sp.stamp('sang', 'cham', 'bac').at(x + rnd(-0.7, 0.7), y + rnd(0.1, 0.5), z + rnd(-0.4, 0.4)).vel(0, rnd(0.9, 2), 0).drag(0.5).sway(0.35).size(0.03, rnd(0.06, 0.11)).life(rnd(0.9, 1.5), -0.4).after(i * 0.06).put()
  p.low(false)
  if (e.by === 1) p.puff('bui', x, y + 0.2, z, 0, 0.5, 0, 0.26, 0.9, 0.78, 0, 2.4)
}

/** Given to the fire: it takes them, a long line of sparks goes up, and coins come down to the counters. */
export function pyre(p: LoaPress, e: EvOf<'xacThieu'>) {
  const { x, z } = e, y = p.top(x, z), s = p.sp, k = Math.min(1, 0.45 + e.n * 0.12)
  send(p, 'tien', Math.min(10, Math.ceil(e.coins / 2)), x, y + 1.8, z, 'purse', 1.15, 0.15)
  if (!p.tier(x, z, 4)) return
  for (let i = p.n(7 * k); i > 0; i--) p.tongue(x + rnd(-0.8, 0.8), y + 0.7, z + rnd(-0.6, 0.6), 0, rnd(1.4, 3.4), 0, 0.4, rnd(1.1, 1.9) * k, rnd(0.6, 1.1), rnd(0, 0.2), true)
  for (let i = p.n(16 * k); i > 0; i--) s.stamp('sang', 'tan', 'tan').at(x + rnd(-0.7, 0.7), y + rnd(0.8, 1.6), z + rnd(-0.5, 0.5)).vel(rnd(-0.5, 0.9), rnd(2.4, 6), rnd(-0.5, 0.5)).drag(0.5).sway(0.8).roll(rnd(0, 6), rnd(-4, 4)).size(0.05, rnd(0.07, 0.14)).life(rnd(1.4, 3), -0.5).after(rnd(0, 0.5)).put()
  p.puff('khoi', x, y + 2, z, 0.5, 2.2, 0, 0.52, 2.4, 2.86, 0.2, 0.6)
  p.mark('vong', x, y, z, { ink: 'vang', r0: 1, r1: 3.4, life: 0.7, p: [0.07, 0, 0] })
  p.glow(x, y + 2.2, z, 10, 1.8 * k, 1, WARM)
}

// ---------------------------------------------------------------- building

/** half the longer side of what a building stands on */
const wide = (k: WorkKind) => (Math.max(WORK[k].w, WORK[k].d) * CELL) / 2
/** chips by what it is made of at that level */
const stuff = (k: WorkKind, l: number): readonly [Shape, InkName][] =>
  k === 'luy' ? (l < 2 ? [['tre', 'tre'], ['dam', 'tre']] : l < 3 ? [['daB', 'dat'], ['dam', 'go']] : [['daA', 'da'], ['daB', 'ngoi']])
  : k === 'chong' ? [['coc', 'go'], ['dam', 'tre']] : k === 'ruong' ? [['lua', 'lua1'], ['daB', 'dat']] : k === 'thanCo' || k === 'noThan' || k === 'chieng' ? [['voA', 'dongNong'], ['dam', 'go'], ['daB', 'da']]
  : k === 'mieu' ? [['voA', 'ngoi'], ['daA', 'da'], ['dam', 'go']] : l > 2 ? [['voA', 'ngoi'], ['dam', 'go'], ['daA', 'da']] : [['dam', 'go'], ['rom', 'rom'], ['tre', 'tre']]

const LINE = new Set<WorkKind>(['luy', 'chong'])

export function build(p: LoaPress, e: EvOf<'xay'>) {
  const { kind, level, x, z } = e, y = p.top(x, z), s = p.sp, R = wide(kind), h = WORK[kind].h
  if (kind === 'loi') { hearth(p, x, y, z, level); return }
  if (!p.tier(x, z, 3)) return
  if (LINE.has(kind)) {
    // a whole wall is put down at once: each cell a thud of dust and a line of light that runs along with the others
    if (!p.may(6, true)) return
    p.dust(3, x, y, z, 0.7, 2, 0.5, 0.75)
    for (const [sh, ink] of stuff(kind, level)) p.chips(1, [sh], ink, x, y + 0.6, z, 2.4, 5, 0.16, 0.8)
    p.veil.put('vanh', x, y + 0.2, z, 0, GOLD, 0.55, 0.55, [1.15, h * 0.9, 0.5, 0.9])
    if (level > 1) s.stamp('sang', 'mui', 'vang').at(x, y + h, z).vel(0, 2.6, 0).drag(2).size(0.2, 0.42).life(0.6, 0.45).after(0.1).put()
    p.jar(0.05, x, z)
    return
  }
  p.dust(12, x, y, z, R * 0.8, 4, 0.8, 0.95)
  for (const [sh, ink] of stuff(kind, level)) p.chips(3, [sh], ink, x, y + 0.8, z, 5, 7, 0.22, 1)
  // a sweep of gold from the ground to the ridge
  p.veil.put('vanh', x, y + 0.2, z, 0, GOLD, 0.95, 0.75, [R * 1.18, h * 0.95, 0.9, 0.98], 0, 0, 0.06)
  p.mark('vong', x, y, z, { ink: 'vang', r0: R * 0.7, r1: R * 1.6, life: 0.55, p: [0.09, 0, 0] })
  for (let i = p.n(7 + level * 3); i > 0; i--) { const a = rnd(0, TAU), v = rnd(2, 5); s.stamp('vat', pick(['canh', 'dam', 'manh'] as const), pick(['son', 'vang', 'hoa'] as const)).at(x, y + h * 0.5, z).vel(Math.cos(a) * v, rnd(5, 9), Math.sin(a) * v).drag(1.7).grav(8).sway(0.4).tumble(rnd(-10, 10)).size(rnd(0.09, 0.15)).life(rnd(1, 1.7), -0.75).after(0.12).put() }
  p.jar(0.12 + level * 0.03, x, z); p.glow(x, y + h * 0.6, z, R + 5, 0.9 + level * 0.2, 0.7, WARM, 0.1)
  if (level < 2) return
  for (let i = 0; i < level; i++) s.stamp('sang', 'mui', i % 2 ? 'son' : 'vang').at(x, y + h * 0.4 + i * 0.4, z).vel(0, 6, 0).drag(2.1).size(0.4, 0.95).life(0.85, 0.5).after(0.18 + i * 0.13).put()
  p.mark('bang', x, y, z, { ink: 'vang', r0: R * 0.6, r1: R * 2.1, life: 1.2, after: 0.12, turn: 0.4, p: [4, 3, 0.35] })
  p.veil.put('vanh', x, y + 0.2, z, 0, WHITE, 0.7, 0.8, [R * 1.18, h * 1.1, 0.6, 0.98], 0, 0, 0.26)
  if (level > 2) p.veil.put('cot', x, y, z, 0, GOLD, 0.6, 1.5, [R * 0.9, h * 2.2, 0.4, 0.9], 3, 0, 0.1)
}

/** The sacred fire is lit, or its house grows: this is what the whole game is about, so all the land feels it. */
function hearth(p: LoaPress, x: number, y: number, z: number, level: Level) {
  const s = p.sp, k = 0.8 + level * 0.18
  p.flash(level > 1 ? 0.24 : 0.14, [1, 0.8, 0.45], 0.5); p.jolt(0.14 + level * 0.08); p.glow(x, y + 2.4, z, 16 + level * 2, 2.4, 1.6, WARM)
  p.fire(8, x, y + 0.5, z, 3.4, 6, 1.5 * k, 0.8)
  for (let i = p.n(9); i > 0; i--) p.tongue(x + rnd(-0.6, 0.6), y + 0.2, z + rnd(-0.5, 0.5), 0, rnd(1, 3), 0, 0.4, rnd(1.2, 2.1) * k, rnd(0.6, 1.1), rnd(0, 0.35), true)
  p.motes(26, 'tan', x, y + 0.6, z, 1.2, 6, 0.13, 2.2)
  p.mark('mat', x, y, z, { ink: 'vang', r0: 0.6, r1: 5 + level, life: 1.5, turn: 0.35, p: [0.1] })
  p.mark('bang', x, y, z, { ink: 'vang', r0: 1.5, r1: 11 + level * 3, life: 1.9, after: 0.12, turn: -0.25, p: [4, 4, 0.35] })
  p.mark('vong', x, y, z, { ink: 'vang', r0: 1, r1: 20 + level * 3, life: 1.6, after: 0.1, p: [0.14, 0, 0] })
  p.veil.put('vanh', x, y + 0.4, z, 0, GOLD, 0.8, 1.3, [17 + level * 3, 1.8, 1.8, 0.06], 0, 0, 0.1)
  if (level < 2) return
  p.dust(18, x, y, z, 4.4, 6, 1.4, 1.3); p.veil.put('vanh', x, y + 0.3, z, 0, WHITE, 1, 1.1, [6, 7, 1.4, 0.98], 0, 0, 0.1)
  p.veil.put('cot', x, y, z, 0, GOLD, 1, 2.6, [3.6, 14, 0.3, 0.7], 3, 0, 0.05)
  for (let i = 0; i < level; i++) s.stamp('sang', 'mui', i % 2 ? 'son' : 'vang').at(x, y + 4 + i * 0.5, z).vel(0, 7, 0).drag(1.9).size(0.7, 1.6).life(1, 0.5).after(0.2 + i * 0.15).put()
  flock(p, x, y + 3, z, 5 + level * 2, 1.2, 4.6, 3)
}

/** drum birds let go from a point, climbing as they wheel out, always the way they fly on the drums */
export function flock(p: LoaPress, x: number, y: number, z: number, n: number, size: number, out: number, life = 1.9, after = 0) {
  const a0 = rnd(0, TAU)
  for (let i = 0; i < n; i++) p.sp.stamp('xa', 'lac', 'lac').at(x, y, z).swirl(a0 + (i / n) * TAU, 0.6, out, -0.85, 1.7).bird(15).size(size * 0.45, size).life(life * rnd(0.92, 1.08), -0.7).after(after + i * 0.035).put()
}

export function mend(p: LoaPress, e: EvOf<'sua'>) {
  const { x, z } = e
  if (!p.tier(x, z) || !p.may(6, false)) return
  const a = rnd(0, TAU), hx = x + Math.cos(a) * 0.9, hz = z + Math.sin(a) * 0.7, y = p.top(x, z) + rnd(0.7, 1.7)
  p.low(true)
  p.sp.stamp('sang', 'sao', 'vang').at(hx, y, hz).size(0.12, 0.55).roll(a).life(0.15, 0.45).put()
  p.chips(2, ['dam'], 'go', hx, y, hz, 2.6, 4, 0.12, 0.6)
  p.puff('bui', hx, y - 0.4, hz, 0, 0.5, 0, 0.16, 0.6, 0.65, 0, 2.4)
  p.low(false)
}

/** taken down by its own people: everything goes back to the store */
export function takeDown(p: LoaPress, e: EvOf<'thao'>) {
  const { kind, x, z } = e, y = p.top(x, z), R = wide(kind), st = stuff(kind, 1), s = p.sp, n = LINE.has(kind) ? 2 : 7
  if (!p.tier(x, z, 2)) return
  p.dust(4 + R * 2, x, y, z, R * 0.7, 2.8, 0.55, 0.8); p.jar(0.06, x, z)
  for (let i = 0; i < n; i++) { const [sh, ink] = st[i % st.length], a = (i / n) * TAU; s.stamp('sang', sh, ink).at(x, y + 1, z).vel(Math.cos(a) * 3.4, rnd(5, 8), Math.sin(a) * 3.4).drag(1.2).grav(5).roll(a, rnd(-4, 4)).toDrum().size(0.2, 0.34).life(rnd(0.85, 1.15), 0.97).after(i * 0.05).put() }
}

export function struck(p: LoaPress, e: EvOf<'danhNha'>) {
  const { x, z, y } = e, t = p.tier(x, z), k = Math.min(1.6, 0.6 + e.dmg / 60)
  if (!t || !p.may(6, t === 2)) return
  const [sh, ink] = stuff(e.kind, 1)[0], s = p.sp
  s.stamp('sang', 'sao', 'bac').at(x, y, z).size(0.1, 0.42 * k).roll(rnd(0, 1)).life(0.12, 0.45).put()
  p.chips(3 * k, [sh, 'dam'], ink, x, y, z, 3.6, 5, 0.16 * k, 0.8); p.dust(2 * k, x, y - 0.6, z, 0.3, 1.8, 0.42 * k, 0.65)
  if (k > 1.3) p.jar(0.16, x, z)
}

/** The posts give, it hangs a moment, then all of it comes down. */
export function collapse(p: LoaPress, e: EvOf<'sapNha'>) {
  const { kind, level, x, z } = e, y = p.top(x, z), s = p.sp, R = wide(kind), st = stuff(kind, level), h = WORK[kind].h, small = LINE.has(kind), k = small ? 0.7 : Math.min(1.5, R / 3)
  if (kind === 'loi') { slam(p, x, y, z, 9, [1.3, 0.4, 0.2], 'mau', 1); p.flash(0.3, [1, 0.45, 0.25], 0.5) }
  if (!p.tier(x, z, 4)) return
  p.mark('nut', x, y, z, { ink: 'bui', r1: R * 1.3 + 0.5, life: 2.2, after: 0.08, p: [8, 0.12] })
  for (const [sh, ink] of st) for (let i = p.n(small ? 4 : 8); i > 0; i--) {
    const a = rnd(0, TAU), v = rnd(1.6, 6) * k, fx = x + Math.cos(a) * v * 0.6, fz = z + Math.sin(a) * v * 0.6
    s.stamp('vat', sh, ink).at(x + Math.cos(a) * R * 0.4, y + rnd(0.3, h * 0.8), z + Math.sin(a) * R * 0.4).vel(Math.cos(a) * v, rnd(2, 9) * Math.sqrt(k), Math.sin(a) * v).grav(22).drag(0.7).tumble(rnd(-11, 11), p.top(fx, fz) + 0.06).size(rnd(0.18, 0.42)).life(rnd(1.4, 2.6), 0.72).after(0.06).put()
  }
  p.dust(small ? 8 : 16, x, y, z, R * 0.5, 6 * k, 1.2 * k, 1.4, 'bui', 0.1); p.smoke(small ? 3 : 8, 'bui', x, y + h * 0.3, z, 2.4, 2.4, 1.3 * k, 1.9, 0.12)
  p.jar(small ? 0.2 : 0.42, x, z, 0.08)
  if (!small) { p.glow(x, y + 2, z, 9, 1.3, 0.7, RED, 0.1); p.motes(9, 'tan', x, y + 0.4, z, R, 3, 0.12, 1.8, 0.2) }
}

// ---------------------------------------------------------------- the chieftain and his friends

export function hurt(p: LoaPress, e: EvOf<'dau'>) {
  const { x, y, z } = p.sp.hero, s = p.sp, k = Math.min(1.4, 0.6 + e.dmg / 30)
  s.stamp('sang', 'chem', 'mau').at(x, y, z).size(0.35, 1 * k).roll(rnd(0, TAU)).life(0.18, 0.35).put()
  p.slivers(4 * k, 'mau', x, y, z, 7, 0.15, 0.28); blood(p, x, y + 0.1, z, 0, 0, 0.9 * k)
  p.jolt(0.1 + 0.09 * k)
}
export function down(p: LoaPress) {
  const { x, y, z } = p.sp.hero, foot = p.top(x, z), s = p.sp
  p.flash(0.26, [1, 0.42, 0.26], 0.35); p.jolt(0.5)
  p.mark('vong', x, foot, z, { ink: 'mau', r0: 0.5, r1: 4.6, life: 0.65, p: [0.13, 0, 0] }); p.dust(9, x, foot, z, 0.5, 3.6, 0.7, 1)
  for (let i = p.n(11); i > 0; i--) { const a = rnd(0, TAU), v = rnd(2, 5); s.stamp('vat', 'long', 'long2').at(x, y + 0.6, z).vel(Math.cos(a) * v, rnd(4, 8), Math.sin(a) * v).drag(2).grav(4.5).sway(0.8).tumble(rnd(-5, 5)).size(rnd(0.2, 0.36)).life(rnd(1.4, 2.4), -0.75).put() }
  // his spirit flies home to the fire as a chim Lạc
  s.stamp('xa', 'lac', 'lac').at(x, y + 0.5, z).vel(-x * 0.3, 5, -z * 0.3).drag(0.6).bird(13).size(0.4, 1.2).life(2.2, -0.7).after(0.3).put()
}
export function rise(p: LoaPress) {
  const { x, z } = p.sp.hero, y = p.top(x, z)
  pillar(p, x, y, z, DRESS.vang, 1)
  p.mark('mat', x, y, z, { ink: 'vang', r0: 0.4, r1: 4.2, life: 1.3, turn: 0.4, p: [0.11] }); flock(p, x, y + 1.6, z, 6, 0.8, 3.6)
  p.flash(0.14, [1, 0.86, 0.5], 0.3); p.jolt(0.16)
}

/** a short pillar of light in somebody's colours, with a ring under it */
export function pillar(p: LoaPress, x: number, y: number, z: number, d: Dress, k: number, after = 0) {
  p.veil.put('cot', x, y, z, 0, d.rgb, 0.95 * k, 1.35, [1.25 * k, 6.5 * k, 1.2, 0.35], 4.5, 0, after); p.veil.put('cot', x, y, z, 0, WHITE, 0.7 * k, 1, [0.5 * k, 5 * k, -1.6, 0.5], 5, 0, after)
  p.veil.put('vanh', x, y + 0.2, z, 0, d.rgb, 0.8 * k, 0.7, [2.6 * k, 0.9, 0.9, 0.15], 0, 0, after + 0.05)
  p.motes(12 * k, d.light, x, y, z, 1.1 * k, 4.4, 0.13, 1, after); p.bits(7 * k, d, x, y + 1.4, z, 3.4, 7, 0.17, 1.1, after + 0.08)
  p.glow(x, y + 2, z, 8 * k, 1.8 * k, 0.9, d.lamp, after)
}

export function levelUp(p: LoaPress, x: number, z: number, d: Dress, self: boolean) {
  const y = p.top(x, z)
  if (!self && !p.tier(x, z)) return
  pillar(p, x, y, z, d, self ? 1.15 : 0.75)
  for (let i = 0; i < (self ? 3 : 2); i++) p.sp.stamp('sang', 'mui', i % 2 ? 'son' : 'vang').at(x, y + 1.6 + i * 0.35, z).vel(0, 5, 0).drag(2.1).size(0.3, self ? 0.8 : 0.5).life(0.8, 0.5).after(0.08 + i * 0.12).put()
  if (!self) return
  p.mark('bang', x, y, z, { ink: 'vang', r0: 0.7, r1: 5.4, life: 1.3, turn: 0.4, p: [4, 3, 0.35] }); p.flash(0.1, [1, 0.88, 0.55], 0.3)
}

/** One more joins: a warm column in his colours, the drum band runs out, and a few lights go over to the chieftain. */
export function joined(p: LoaPress, x: number, z: number, d: Dress) {
  const y = p.top(x, z), s = p.sp
  pillar(p, x, y, z, d, 1.35); pillar(p, x, y, z, DRESS.vang, 0.8, 0.22)
  p.mark('mat', x, y, z, { ink: 'vang', r0: 0.6, r1: 5.2, life: 1.7, turn: 0.3, p: [0.1] }); p.mark('bang', x, y, z, { ink: d.light, r0: 1, r1: 8.5, life: 1.8, after: 0.15, turn: -0.3, p: [0, 3, 0.35] })
  for (let i = 0; i < 9; i++) s.stamp('sang', 'cham', d.light).at(x, y + 1.4, z).vel(rnd(-4, 4), rnd(3, 7), rnd(-4, 4)).drag(1.5).toHero().size(0.08, 0.2).life(rnd(1.1, 1.6), 0.96).after(0.25 + i * 0.06).put()
  flock(p, x, y + 2, z, 7, 0.9, 4, 2.4, 0.2)
  p.flash(0.12, [1, 0.88, 0.6], 0.4); p.jolt(0.14)
}
/** met for the first time: a quiet ring, two glints */
export function met(p: LoaPress, x: number, z: number, d: Dress) {
  const y = p.top(x, z)
  p.mark('mat', x, y, z, { ink: d.light, r0: 0.4, r1: 3, life: 1.2, turn: 0.3, p: [0.1] }); p.motes(9, d.light, x, y, z, 1.4, 2.4, 0.11, 1.4)
  for (let i = 0; i < 2; i++) p.sp.stamp('sang', 'tia', 'vang').at(x + rnd(-0.6, 0.6), y + rnd(1.6, 2.5), z).size(0.25, 1.05).life(0.4, 0.3).after(0.1 + i * 0.16).put()
  p.glow(x, y + 2, z, 7, 1, 0.9, d.lamp)
}
/** brought down, and carried off by his own: his colours sink, nothing breaks */
export function mateDown(p: LoaPress, x: number, z: number, d: Dress) {
  const y = p.top(x, z)
  if (!p.tier(x, z)) return
  p.dust(8, x, y, z, 0.5, 2.8, 0.65, 1); p.mark('vong', x, y, z, { ink: 'mau', r0: 3.4, r1: 0.4, life: 0.8, p: [0.1, 0, 0] })
  p.bits(8, d, x, y + 1.6, z, 2.6, 5, 0.19, 1.5); p.veil.put('cot', x, y, z, 0, d.rgb, 0.5, 1.3, [1, 4, -0.6, 1.3], 6); p.glow(x, y + 1.5, z, 6, 1.1, 0.8, d.lamp); p.jar(0.2, x, z)
}
/** a talent learnt: a turn of light round him, no more */
export function learnt(p: LoaPress, x: number, z: number, d: Dress) {
  const y = p.top(x, z)
  for (let i = 0; i < 7; i++) p.sp.stamp('sang', 'cham', d.light).at(x, y + 0.2, z).swirl((i / 7) * TAU, 1.3, -0.7, 4.2, 2.4).size(0.06, 0.16).life(0.95, -0.5).after(i * 0.03).put()
  p.veil.put('vanh', x, y + 0.1, z, 0, d.rgb, 0.7, 0.7, [1.2, 2.2, 0.5, 1])
}
/** a new tool or weapon in his hands */
export function armed(p: LoaPress, strong: boolean) {
  const { x, y, z } = p.sp.hero, foot = p.top(x, z)
  p.mark('mat', x, foot, z, { ink: 'vang', r0: 0.4, r1: strong ? 4 : 2.8, life: 1.1, turn: 0.5, p: [0.12] })
  if (strong) p.mark('bang', x, foot, z, { ink: 'vang', r0: 0.8, r1: 5.4, life: 1.2, after: 0.1, turn: 0.4, p: [4, 3, 0.35] })
  for (let i = 0; i < 3; i++) p.sp.stamp('sang', 'tia', 'vang').at(x + rnd(-0.6, 0.6), y + rnd(0, 1.2), z).size(0.3, 1.4).life(0.36, 0.3).after(i * 0.1).put()
  p.slivers(10, 'vang', x, y, z, 8, 0.18, 0.45, 0.7); p.glow(x, y + 1, z, 8, 1.6, 0.6)
}

/** dodge: a puff where he stood and the wind behind him; on the iron horse the ground burns */
export function dodge(p: LoaPress, e: EvOf<'lan'>) {
  const { x, z, dx, dz } = e, y = p.top(x, z), yaw = Math.atan2(dx, dz), s = p.sp
  p.dust(e.horse ? 9 : 5, x, y, z, 0.3, 3, e.horse ? 0.8 : 0.5, 0.7)
  if (e.horse) { s.stamp('sang', 'mat', 'son').at(x, y + 1.1, z).size(0.6, 2).roll(rnd(0, 1)).life(0.2, 0.4).put(); p.fire(6, x, y + 0.6, z, 6, 4, 0.9, 0.4); p.jolt(0.24); return }
  for (let i = 0; i < 5; i++) { const w = rnd(-0.6, 0.6); s.stamp('sang', 'manh', 'bac').at(x - dz * w, y + rnd(0.4, 1.7), z + dx * w).vel(dx * 11, 0, dz * 11).size(rnd(0.2, 0.36)).streak(0.05).wide(0.35).drag(4).life(0.26, 0.2).after(i * 0.02).put() }
  p.veil.put('mui', x + dx * 1.8, y + 0.2, z + dz * 1.8, yaw, WHITE, 0.4, 0.2, [0.7, 1.8, 1.5, 0.8])
}

// ---------------------------------------------------------------- they come

/** keels on the sand: spray along the whole line of boats, foam that runs up the beach */
export function landing(p: LoaPress, e: EvOf<'thuyen'>) {
  const { x, z, yaw } = e, fx = Math.sin(yaw), fz = Math.cos(yaw)
  if (!p.tier(x, z, 16)) return
  for (let i = -3; i <= 3; i++) {
    const w = i * 2.6 + rnd(-0.6, 0.6)
    // back from the landing until there is water
    let px = x + fz * w, pz = z - fx * w
    for (let k = 0; k < 12 && !p.wet(px, pz); k++) { px -= fx; pz -= fz }
    const at = 0.7 + Math.abs(i) * 0.09 + rnd(0, 0.1), y = p.top(px, pz)
    if (p.wet(px, pz)) { p.splash(px, y, pz, rnd(2.4, 3.6), at); p.splash(px + fx * 1.4, y, pz + fz * 1.4, rnd(1, 1.7), at + 0.12) }
  }
  p.jar(0.3, x, z, 0.75)
}
/** a body of men sets off: dust stands over them */
export function march(p: LoaPress, x: number, z: number, yaw: number, n: number) {
  if (!p.tier(x, z, 10)) return
  const R = 2.5 + Math.sqrt(n) * 0.45, m = Math.min(16, 5 + n / 8), y = p.top(x, z)
  p.dust(m, x, y, z, R * 0.5, 3.4, 1.1, 1.6)
  for (let i = 0; i < 4; i++) p.sp.stamp('sang', 'mui', 'mau').at(x + Math.sin(yaw) * (2 + i * 2.4), y + 0.12, z + Math.cos(yaw) * (2 + i * 2.4)).vel(Math.sin(yaw) * 2, 0, Math.cos(yaw) * 2).flat(Math.atan2(Math.sin(yaw), -Math.cos(yaw))).size(0.6, 1.3 - i * 0.12).life(0.95, 0.5).after(i * 0.13).put()
}
/** the horn: come and try. Its voice runs out over the whole land */
export function horn(p: LoaPress) {
  const h = p.sp.hero, x = h.x, z = h.z, y = p.top(x, z)
  p.flash(0.14, [1, 0.78, 0.45], 0.5); p.jolt(0.3); p.glow(x, y + 2, z, 14, 1.8, 1.1, WARM)
  for (let i = 0; i < 4; i++) { p.mark('vong', x, y, z, { ink: i % 2 ? 'son' : 'vang', r0: 0.6, r1: 12 + i * 7, life: 1.3 + i * 0.15, after: i * 0.2, p: [0.12, 0, 0] }); p.veil.put('vanh', x, y + 1.6, z, 0, GOLD, 0.6 - i * 0.1, 1.2, [10 + i * 6, 0.8, 1.5, 0.05], 0, 0, i * 0.2) }
  p.mark('bang', x, y, z, { ink: 'vang', r0: 1, r1: 16, life: 1.9, after: 0.1, turn: 0.2, p: [4, 5, 0.3] }); p.slivers(12, 'vang', x, y + 2, z, 12, 0.24, 0.6, 0.5)
}
