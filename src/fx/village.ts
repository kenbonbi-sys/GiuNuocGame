/** Recipes for the village and its chieftain: gathering, building, losing, the gong, the iron horse. */
import type { BuildKind, Res, SimEventOf } from '../core/types.ts'
import { TAU } from '../core/math.ts'
import { COLD, RED, WARM, pick, rnd, type Press } from './press.ts'
import type { Shape } from './plates.ts'
import type { InkName } from './inks.ts'
import { rim, tileAt } from './land.ts'

/** the picture that stands for a resource, and what flies off when it is worked */
const GOODS: Record<Res, { icon: Shape; ink: InkName; size: number; bits: readonly Shape[]; bitInk: InkName }> = {
  tre:  { icon: 'tre', ink: 'tre', size: 0.52, bits: ['dam', 'tre'], bitInk: 'tre' },
  da:   { icon: 'daA', ink: 'da', size: 0.36, bits: ['daA', 'daB'], bitInk: 'da' },
  dong: { icon: 'dong', ink: 'dongNong', size: 0.42, bits: ['daA', 'daB'], bitInk: 'dongNong' },
  lua:  { icon: 'lua', ink: 'lua1', size: 0.5, bits: ['lua', 'canh'], bitInk: 'lua1' },
}

/** goods leap out of a point and home in on the hero or the drum */
function send(p: Press, res: Res, n: number, x: number, y: number, z: number, to: 'hero' | 'drum', life = 0.7, after = 0) {
  const g = GOODS[res]
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), v = rnd(1.5, 4), at = after + i * 0.055
    const q = p.sp.stamp('sang', g.icon, g.ink).at(x, y, z).vel(Math.cos(a) * v, rnd(6, 9), Math.sin(a) * v).drag(1.4).grav(6).roll(rnd(-0.4, 0.4), rnd(-3, 3)).size(g.size * 0.5, g.size)
    ;(to === 'hero' ? q.toHero() : q.toDrum()).life(life * rnd(0.9, 1.15), 0.97).after(at).put()
  }
}

export function gather(p: Press, e: SimEventOf<'gat'>) {
  const { x, y, z, res, byHero, done } = e, g = GOODS[res], s = p.sp, h = p.sp.hero, k = byHero ? 1 : 0.55
  // the blow lands on the side the worker stands
  const dx = byHero ? h.x - x : rnd(-1, 1), dz = byHero ? h.z - z : rnd(-1, 1), d = Math.hypot(dx, dz) || 1, hx = x + (dx / d) * 0.9, hz = z + (dz / d) * 0.9
  if (byHero) {
    s.stamp('sang', 'sao', 'vang').at(hx, y + 1.1, hz).size(0.12, 0.62).roll(rnd(0, 1.5)).life(0.13, 0.45).put()
    send(p, res, Math.min(3, e.n), hx, y + 1.2, hz, 'hero', 0.62)
  }
  p.chips(5 * k, g.bits, g.bitInk, hx, y + 1.1, hz, 3.4, 6.5, 0.17 * (0.6 + 0.4 * k), 0.8)
  if (res === 'tre') for (let i = p.n(4 * k); i > 0; i--) s.stamp('vat', 'la', 'la').at(x + rnd(-0.9, 0.9), y + rnd(2.4, 4.2), z + rnd(-0.9, 0.9)).vel(rnd(-0.8, 0.8), rnd(-0.4, 0.8), rnd(-0.8, 0.8)).drag(1.4).grav(2.6).sway(0.5).tumble(rnd(-6, 6)).size(rnd(0.16, 0.26)).life(rnd(0.9, 1.6), -0.7).put()
  else {
    p.slivers(3 * k, res === 'dong' ? 'vang' : 'tan', hx, y + 1.1, hz, 7, 0.13, 0.28, 0.5)
    if (byHero) p.dust(2, hx, y, hz, 0.2, 1.4, 0.32, 0.6)
  }
  if (!done) return
  // worked out: the last of it comes down
  p.dust(8, x, y, z, 0.7, 3.4, 0.6, 0.85)
  p.chips(9, g.bits, g.bitInk, x, y + 1.4, z, 4.6, 8, 0.24, 1.1)
  if (res === 'tre') for (let i = p.n(12); i > 0; i--) s.stamp('vat', 'la', 'la').at(x, y + rnd(1.5, 4), z).vel(rnd(-3, 3), rnd(0, 3), rnd(-3, 3)).drag(1.6).grav(2.6).sway(0.6).tumble(rnd(-6, 6)).size(rnd(0.18, 0.32)).life(rnd(1.1, 2), -0.7).put()
  if (byHero) p.dot(x, y, z, 2, 'vang', 0.5)
}

/** a villager sets a load down by the drum */
export function deliver(p: Press, e: SimEventOf<'gop'>) {
  const a = rnd(0.1, 0.9) * Math.PI, x = Math.cos(a) * 3.6, z = Math.sin(a) * 3.6, g = GOODS[e.res]
  p.sp.stamp('sang', g.icon, g.ink).at(x, p.ground(x, z) + 0.8, z).vel(0, 5, 0).drag(2.4).toDrum().size(g.size * 0.6, g.size * 0.85).life(0.7, 0.97).put()
}

/** dawn: a paddy pays, twice over where the flood has left silt */
export function harvest(p: Press, e: SimEventOf<'thuLua'>) {
  const { x, y, z, silt } = e, n = Math.min(silt ? 9 : 6, Math.ceil(e.n / 2) + 2), late = Math.hypot(x, z) * 0.02
  p.gr.put('bang', x, y, z, { ink: 'vang', r0: 0.6, r1: silt ? 4.4 : 3.4, life: 1.1, after: late, turn: 0.5, p: [4, 2, 0.35] })
  if (silt) p.gr.put('mat', x, y, z, { ink: 'son', r0: 0.4, r1: 3.6, life: 1, after: late, turn: 0.4, p: [0.12] })
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, r = rnd(0.5, 2.2), at = late + i * 0.07, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
    p.sp.stamp('sang', 'lua', 'lua1').at(px, y + 0.3, pz).vel(Math.cos(a) * 1.2, rnd(7, 10), Math.sin(a) * 1.2).drag(1.1).grav(4).roll(rnd(-0.3, 0.3), rnd(-1.5, 1.5)).toDrum().size(0.3, 0.68).life(rnd(1.15, 1.5), 0.97).after(at).put()
    p.sp.stamp('vat', 'canh', 'lua1').at(px, y + 0.8, pz).vel(rnd(-1.5, 1.5), rnd(2, 5), rnd(-1.5, 1.5)).drag(1.2).grav(7).tumble(rnd(-8, 8)).size(0.1, 0.15).life(0.9, -0.6).after(at).put()
  }
  p.dot(0, p.ground(0, 0), 0, 3.4, 'vang', 0.5, late + 1.35)
}

export function loot(p: Press, e: SimEventOf<'roi'>) {
  const { x, z } = e, y = Math.max(e.y, p.top(x, z))
  p.sp.stamp('sang', 'cham', 'vang').at(x, y + 0.2, z).flat().size(0.2, 0.9).life(0.35, 0.3).put()
  send(p, e.res, Math.min(3, Math.ceil(e.n / 2)), x, y + 0.5, z, 'hero', 0.95, 0.06)
}

// ---- building

export function build(p: Press, e: SimEventOf<'xay'>) {
  const { x, y, z, level } = e, s = p.sp
  p.dust(10, x, y, z, 1.7, 4.2, 0.72, 0.85)
  p.chips(6, ['dam', 'manh'], 'go', x, y + 0.5, z, 6, 8, 0.24, 1)
  p.gr.put('mat', x, y, z, { ink: 'vang', r0: 0.6, r1: 3.5 + level * 0.5, life: 1, turn: 0.4, angle: rnd(0, 1), p: [0.1] })
  p.shock(x, y, z, 3.6 + level * 0.5, 'son', 0.45, 0.05)
  p.jolt(0.14 + level * 0.04); p.glow(x, y + 2.4, z, 8, 0.9 + level * 0.25, 0.6, WARM, 0.12)
  // bits of red and gold paper, as at any house-raising
  for (let i = p.n(9 + level * 4); i > 0; i--) {
    const a = rnd(0, TAU), v = rnd(2, 5.5)
    s.stamp('vat', pick(['canh', 'dam', 'manh'] as const), pick(['son', 'vang', 'hoa'] as const)).at(x, y + 1.6, z).vel(Math.cos(a) * v, rnd(6, 11), Math.sin(a) * v).drag(1.7).grav(8).sway(0.4).tumble(rnd(-10, 10)).size(rnd(0.12, 0.2)).life(rnd(1, 1.7), -0.75).after(0.14).put()
  }
  for (let i = 0; i < 1 + level; i++) { const a = rnd(0, TAU); s.stamp('sang', 'tia', 'vang').at(x + Math.cos(a) * 1.3, y + rnd(1.6, 3.6), z + Math.sin(a) * 0.8).size(0.3, 1.25).life(0.34, 0.3).after(0.32 + i * 0.11).put() }
  if (level < 2) return
  // each new storey: one more chevron climbs, one more band of the drum runs out
  for (let i = 0; i < level; i++) s.stamp('sang', 'mui', i % 2 ? 'son' : 'vang').at(x, y + 1 + i * 0.4, z).vel(0, 6.5, 0).drag(2.1).size(0.5, 1.15).life(0.85, 0.5).after(0.16 + i * 0.13).put()
  p.gr.put('bang', x, y, z, { ink: 'vang', r0: 1, r1: 5.4, life: 1.1, after: 0.12, turn: 0.4, p: [4, 2, 0.4] })
  if (level > 2) { p.gr.put('bang', x, y, z, { ink: 'vang', r0: 1.4, r1: 8, life: 1.5, after: 0.26, turn: -0.35, p: [0, 1, 0.4] }); flock(p, x, y + 2, z, 6, 1, 3.4) }
}

/** a ruin put right: three knocks of the mallet and it stands */
export function mend(p: Press, e: SimEventOf<'suaNha'>) {
  const { x, y, z } = e, s = p.sp
  for (let i = 0; i < 3; i++) {
    const a = 0.6 + i * 2.2, at = i * 0.13, kx = x + Math.cos(a) * 1.1, kz = z + Math.sin(a) * 0.9
    s.stamp('sang', 'sao', 'vang').at(kx, y + 0.8 + i * 0.7, kz).size(0.2, 0.95).roll(a).life(0.17, 0.45).after(at).put()
    p.chips(3, ['dam'], 'go', kx, y + 0.8 + i * 0.7, kz, 3.5, 5, 0.17, 0.7, at)
  }
  p.dust(8, x, y, z, 1.6, 3.6, 0.62, 0.8)
  p.gr.put('bang', x, y, z, { ink: 'vang', r0: 0.8, r1: 4.8, life: 1, after: 0.36, turn: 0.4, p: [4, 2, 0.4] })
  p.glow(x, y + 2, z, 7, 1.1, 0.5, WARM, 0.36); p.jolt(0.12, 0.36)
}

/** ground raised by hand: earth and stone, no magic */
export function raise(p: Press, e: SimEventOf<'nangDat'>) {
  if (e.magic) return // the spell draws its own
  const { x, y, z } = e, t = tileAt(x, z), s = p.sp
  p.gr.put('vong', x, y, z, { ink: 'son', r0: 0.6, r1: 4.6, life: 0.55, p: [0.1, 0, 0] })
  p.jolt(0.16)
  for (let i = 0; i < 2; i++) s.stamp('sang', 'mui', 'son').at(x, y + 0.6, z).vel(0, 5, 0).drag(2).size(0.5, 1.05).life(0.75, 0.5).after(i * 0.13).put()
  if (!t) return
  const n = p.n(16)
  for (let i = 0; i < n; i++) {
    const q = rim(t, (i + rnd(0, 0.8)) / n)
    s.stamp('khoi', 'bui', 'bui').at(q.x, y - 0.5, q.z).vel(q.nx * rnd(1, 2.6), rnd(0.2, 0.9), q.nz * rnd(1, 2.6)).size(0.25, rnd(0.55, 0.9)).drag(2.2).wide(q.nx < 0 ? -1 : 1).life(rnd(0.6, 0.95), 0.3).after(rnd(0, 0.12)).put()
    if (i % 2) s.stamp('vat', pick(['daA', 'daB'] as const), i % 4 === 1 ? 'da' : 'dat').at(q.x, y, q.z).vel(q.nx * rnd(1, 2.6), rnd(2, 5), q.nz * rnd(1, 2.6)).grav(20).tumble(rnd(-9, 9), p.top(q.x + q.nx, q.z + q.nz) + 0.05).size(rnd(0.13, 0.24)).life(rnd(0.8, 1.3), 0.8).put()
  }
}

// ---- losing it

/** what a building is made of, in the order it flies */
const STUFF: Record<BuildKind, [Shape, InkName][]> = {
  choiNo:  [['dam', 'go'], ['vay', 'rom'], ['tre', 'tre']],
  thanCo:  [['dam', 'go'], ['daB', 'da'], ['voA', 'dongNong']],
  chieng:  [['dam', 'go'], ['voA', 'dongNong'], ['dam', 'ngoi']],
  baiCoc:  [['coc', 'go'], ['dam', 'go']],
  luyTre:  [['tre', 'tre'], ['la', 'la'], ['dam', 'tre']],
  ruong:   [['lua', 'lua1'], ['la', 'la'], ['daB', 'dat']],
  nhaSan:  [['dam', 'go'], ['vay', 'rom'], ['dam', 'ngoi']],
  mieu:    [['voA', 'ngoi'], ['dam', 'ngoi'], ['daA', 'da']],
  loDuc:   [['voA', 'dongNong'], ['daA', 'da'], ['dam', 'go']],
}

export function struck(p: Press, e: SimEventOf<'danhNha'>) {
  const { x, z } = e, y = e.y, a = rnd(0, TAU), hx = x + Math.cos(a) * 1.2, hz = z + Math.sin(a) * 0.9 + 0.5, hy = y + rnd(0.8, 1.6)
  p.sp.stamp('sang', 'chem', 'bac').at(hx, hy, hz).size(0.4, 1.05).roll(rnd(0, TAU)).life(0.19, 0.35).put()
  p.sp.stamp('sang', 'sao', 'mau').at(hx, hy, hz).size(0.15, 0.6).roll(rnd(0, 1)).life(0.13, 0.45).put()
  p.chips(4, ['dam', 'manh'], 'go', hx, hy, hz, 4.4, 6, 0.2, 0.8)
  p.dust(2, hx, y, hz, 0.3, 1.8, 0.42, 0.6)
}

export function collapse(p: Press, e: SimEventOf<'sapNha'>, sold: boolean) {
  const { x, y, z } = e, s = p.sp, stuff = STUFF[e.kind]
  if (sold) {
    // taken down by its own people: everything goes back to the drum
    p.dust(9, x, y, z, 1.4, 3, 0.6, 0.8); p.jolt(0.08)
    p.dot(x, y, z, 3, 'vang', 0.5)
    for (let i = 0; i < 7; i++) { const [sh, ink] = stuff[i % stuff.length], a = (i / 7) * TAU; s.stamp('sang', sh, ink).at(x, y + 1, z).vel(Math.cos(a) * 3.4, rnd(6, 9), Math.sin(a) * 3.4).drag(1.2).grav(5).roll(a, rnd(-4, 4)).toDrum().size(0.25, 0.42).life(rnd(0.85, 1.15), 0.97).after(i * 0.05).put() }
    return
  }
  // the posts give, it hangs a moment, then all of it comes down
  for (let i = 0; i < 3; i++) s.stamp('sang', 'chem', 'mau').at(x + rnd(-1, 1), y + 1.4, z + 0.6).size(0.6, 1.9).roll(i * 2.1 + rnd(0, 0.5)).life(0.2, 0.35).after(i * 0.04).put()
  p.shock(x, y, z, 5.6, 'mau', 0.6, 0.1)
  p.gr.put('nut', x, y, z, { ink: 'mau', r1: 3.6, life: 1.4, after: 0.08, p: [8, 0.15] })
  for (const [sh, ink] of stuff) for (let i = p.n(8); i > 0; i--) {
    const a = rnd(0, TAU), v = rnd(2.5, 8), fx = x + Math.cos(a) * v * 0.6, fz = z + Math.sin(a) * v * 0.6
    s.stamp('vat', sh, ink).at(x + Math.cos(a) * 0.8, y + rnd(0.6, 3), z + Math.sin(a) * 0.8).vel(Math.cos(a) * v, rnd(5, 13), Math.sin(a) * v).grav(22).drag(0.7).tumble(rnd(-11, 11), p.top(fx, fz) + 0.06).size(rnd(0.26, 0.6)).life(rnd(1.3, 2.3), 0.72).after(0.1).put()
  }
  p.dust(16, x, y, z, 1, 7.5, 1.25, 1.35, 'bui', 0.12)
  p.smoke(8, 'khoiDen', x, y + 1.2, z, 2.6, 2.4, 1.15, 1.7, 0.12)
  for (let i = p.n(12); i > 0; i--) s.stamp('sang', 'tan', 'tan').at(x + rnd(-1.4, 1.4), y + rnd(0.2, 2), z + rnd(-1, 1)).vel(rnd(-1, 1), rnd(1.4, 4), rnd(-1, 1)).drag(0.8).sway(0.6).size(0.05, rnd(0.08, 0.15)).life(rnd(1.2, 2.6), -0.5).after(rnd(0.15, 0.7)).put()
  p.jolt(0.5, 0.1); p.glow(x, y + 2, z, 9, 1.5, 0.7, RED, 0.1)
}

/** a foe reaches the drum: the whole face of it cries out */
export function drumHurt(p: Press, _e: SimEventOf<'danhTrong'>) {
  const y = p.ground(0, 0), a = rnd(0, TAU), s = p.sp
  p.gr.put('vong', 0, y, 0, { ink: 'mau', r0: 2, r1: 8.5, life: 0.6, p: [0.17, 28, 0.5] })
  p.gr.put('bang', 0, y, 0, { ink: 'mau', r0: 1.6, r1: 6.4, life: 0.8, after: 0.06, turn: -0.4, p: [7, 3, 0.4] })
  s.stamp('sang', 'chem', 'bac').at(Math.cos(a) * 1.6, y + 1.8, Math.sin(a) * 1.6 + 0.6).size(0.7, 2).roll(rnd(0, TAU)).life(0.24, 0.35).put()
  s.stamp('sang', 'sao', 'mau').at(Math.cos(a) * 1.4, y + 1.9, Math.sin(a) * 1.4 + 0.6).size(0.4, 1.5).roll(rnd(0, 1)).life(0.18, 0.4).put()
  p.slivers(8, 'mau', 0, y + 2, 0, 9, 0.22, 0.4, 0.6)
  p.glow(0, y + 3, 0, 10, 1.6, 0.45, RED); p.jolt(0.3)
}

// ---- the chieftain

const plume = (p: Press, n: number, x: number, y: number, z: number, out: number, up: number, after = 0) => {
  for (let i = p.n(n); i > 0; i--) { const a = rnd(0, TAU), v = rnd(0.4, 1) * out; p.sp.stamp('vat', 'long', 'long2').at(x, y, z).vel(Math.cos(a) * v, rnd(0.5, 1) * up, Math.sin(a) * v).drag(2).grav(4.5).sway(0.8).tumble(rnd(-5, 5)).size(rnd(0.28, 0.46)).life(rnd(1.2, 2.2), -0.75).after(after).put() }
}
/** drum birds let go from a point, climbing as they wheel out, always the way they fly on the drums */
export function flock(p: Press, x: number, y: number, z: number, n: number, size: number, out: number, life = 1.9, after = 0) {
  const a0 = rnd(0, TAU)
  for (let i = 0; i < n; i++) p.sp.stamp('xa', 'lac', 'lac').at(x, y, z).swirl(a0 + (i / n) * TAU, 0.6, out, -0.85, 1.7).bird(15).size(size * 0.45, size).life(life * rnd(0.92, 1.08), -0.7).after(after + i * 0.035).put()
}

export function heroHurt(p: Press, _e: SimEventOf<'tuongDau'>) {
  const { x, y, z } = p.sp.hero, s = p.sp
  s.stamp('sang', 'chem', 'mau').at(x, y, z).size(0.5, 1.35).roll(rnd(0, TAU)).life(0.2, 0.35).put()
  p.slivers(5, 'mau', x, y, z, 8, 0.2, 0.3)
  plume(p, 1.6, x, y + 0.8, z, 3, 5)
  p.jolt(0.2)
}
/** down: the feathers scatter, his spirit flies home to the drum as a chim Lạc */
export function heroDown(p: Press) {
  const { x, y, z } = p.sp.hero, foot = p.top(x, z), s = p.sp
  p.flash(0.3, [1, 0.35, 0.2], 0.3); p.jolt(0.6)
  for (const r of [0.4, 2]) s.stamp('sang', 'chem', 'mau').at(x, y, z).size(0.8, 2.3).roll(r).life(0.3, 0.35).after(r * 0.02).put()
  p.shock(x, foot, z, 5, 'mau', 0.65)
  plume(p, 13, x, y + 0.6, z, 6, 9)
  p.dust(9, x, foot, z, 0.5, 4, 0.75, 1)
  s.stamp('xa', 'lac', 'lac').at(x, y + 0.5, z).vel(0, 7, 0).drag(1.6).toDrum().size(0.5, 1.5).life(1.7, 0.96).after(0.35).put()
  for (let i = 0; i < 8; i++) s.stamp('sang', 'cham', 'vang').at(x, y, z).vel(rnd(-2, 2), rnd(3, 7), rnd(-2, 2)).drag(1.6).toDrum().size(0.1, 0.22).life(1.7, 0.95).after(0.4 + i * 0.05).put()
}
/** up again beside the drum */
export function heroUp(p: Press) {
  const { x, z } = p.sp.hero, y = p.top(x, z), s = p.sp
  p.gr.put('mat', x, y, z, { ink: 'vang', r0: 0.4, r1: 4.6, life: 1.3, turn: 0.4, p: [0.11] })
  p.shock(x, y, z, 6, 'son', 0.6)
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; s.stamp('sang', 'manh', 'vang').at(x + Math.cos(a) * 1.1, y, z + Math.sin(a) * 1.1).along(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3).foot(1).wide(0.45).size(0.5, rnd(1.6, 2.6)).life(0.55, 0.35).after(i * 0.02).put() }
  plume(p, 7, x, y + 2, z, 3.5, 7, 0.1)
  flock(p, x, y + 1.6, z, 7, 1, 4.2)
  p.flash(0.2, [1, 0.86, 0.5], 0.3); p.glow(x, y + 2, z, 11, 2, 0.9); p.jolt(0.25)
}

/** Thánh Gióng's iron horse breathes fire: a burning track, hoof prints, sparks */
export function dash(p: Press, e: SimEventOf<'lao'>) {
  const { x, z } = e, y0 = p.top(x, z)
  p.sp.stamp('sang', 'mat', 'son').at(x, y0 + 1.1, z).size(0.6, 2.3).roll(rnd(0, 1)).life(0.2, 0.4).put()
  p.fire(6, x, y0 + 0.6, z, 6, 4, 1, 0.4); p.dust(6, x, y0, z, 0.4, 4.5, 0.7, 0.8); p.jolt(0.28)
}
/** The burning road behind the iron horse. It is laid hoof by hoof where the horse really goes, for the rider may turn. */
export class Hoofs {
  private on = false
  private x = 0; private z = 0
  /** ground still owed to the fire, and hoofs so far */
  private owed = 0
  private n = 0
  constructor(private p: Press) {}
  update(h: { x: number; z: number; dash: number }) {
    const { p } = this, s = p.sp
    if (h.dash > 0 && !this.on) { this.on = true; this.x = h.x; this.z = h.z; this.owed = 0; this.n = 0; return }
    if (!this.on) return
    const step = 0.62, dx = h.x - this.x, dz = h.z - this.z, d = Math.hypot(dx, dz)
    if (d > 6) { this.on = false; return } // carried somewhere else
    if (d > 0.001) {
      const ux = dx / d, uz = dz / d
      for (this.owed += d; this.owed >= step; this.owed -= step, this.n++) {
        const back = this.owed - step, i = this.n, w = (i % 2 ? 1 : -1) * rnd(0.25, 0.6), cx = h.x - ux * back, cz = h.z - uz * back, px = cx - uz * w, pz = cz + ux * w, y = p.top(px, pz)
        if (p.wet(px, pz)) { if (i % 3 === 0) p.splash(px, y, pz, 1.1); continue }
        p.gr.put('vet', cx - ux * step, p.top(cx, cz), cz - uz * step, { ink: 'son', r1: 0.95, life: 3, p: [ux, uz, step * 1.9, 0.05] })
        p.tongue(px, y, pz, 0, rnd(0.2, 0.8), 0, 0.35, rnd(0.75, 1.35), rnd(0.55, 1.25), 0, true)
        if (i % 2) s.stamp('sang', 'tan', 'tan').at(px, y + 0.3, pz).vel(rnd(-1, 1) - ux * 2, rnd(2, 5), rnd(-1, 1) - uz * 2).drag(1).sway(0.5).size(0.06, rnd(0.09, 0.17)).life(rnd(0.8, 1.6), -0.5).put()
        if (i % 2 === 0) s.stamp('sang', 'mong', 'lua').at(px, p.ground(px, pz) + 0.07, pz).flat(Math.atan2(ux, -uz)).size(0.62, 0.5).life(rnd(1.6, 2.4), 0.5).put()
        if (i % 5 === 2) p.glow(cx, y + 1.4, cz, 8, 1.7, 0.4, WARM)
      }
      this.x = h.x; this.z = h.z
    }
    if (h.dash > 0) return
    this.on = false
    const y = p.top(h.x, h.z)
    p.shock(h.x, y, h.z, 3.2, 'son', 0.45); p.dust(7, h.x, y, h.z, 0.3, 4, 0.7, 0.8, 'bui')
  }
  clear() { this.on = false }
}

/** a better weapon from the foundry */
export function armed(p: Press) {
  const { x, y, z } = p.sp.hero, foot = p.top(x, z)
  p.gr.put('mat', x, foot, z, { ink: 'vang', r0: 0.4, r1: 4, life: 1.2, turn: 0.5, p: [0.12] })
  p.gr.put('bang', x, foot, z, { ink: 'vang', r0: 0.8, r1: 6, life: 1.2, after: 0.1, turn: 0.4, p: [4, 2, 0.4] })
  for (let i = 0; i < 3; i++) p.sp.stamp('sang', 'tia', 'vang').at(x + rnd(-0.6, 0.6), y + rnd(0, 1.4), z).size(0.4, 1.9).life(0.36, 0.3).after(i * 0.1).put()
  p.slivers(14, 'vang', x, y, z, 10, 0.24, 0.5, 0.7)
  p.glow(x, y + 1, z, 9, 1.8, 0.7)
}

/** the gong: engraved bands run out as far as it is heard */
export function gong(p: Press, e: SimEventOf<'chiengVang'>) {
  const { x, y, z, r } = e, foot = p.top(x, z)
  p.gr.put('bang', x, foot, z, { ink: 'vang', r0: 0.8, r1: r, life: 1.25, turn: 0.25, p: [4, 4, 0.22] })
  p.gr.put('bang', x, foot, z, { ink: 'vang', r0: 0.4, r1: r * 0.74, life: 1.15, after: 0.14, turn: -0.3, p: [7, 5, 0.18] })
  for (let i = 0; i < 2; i++) p.sp.stamp('sang', 'cham', 'vang').at(x, y + 1.6, z).size(0.35, 1.5).life(0.42, 0.25).after(i * 0.13).put()
  p.glow(x, y + 1.5, z, 7, 0.9, 0.4)
}

/** a drowned one comes up through flooded ground: a ripple, eyes, then the shape of it */
export function haunt(p: Press, e: SimEventOf<'maHien'>) {
  const { x, z } = e, y = p.top(x, z), s = p.sp
  if (p.wet(x, z)) p.gr.put('gon', x, y, z, { ink: 'net', r0: 0.2, r1: 3, life: 1.3, p: [4] })
  else p.gr.put('nut', x, y, z, { ink: 'ngoc', r1: 2, life: 1.1, p: [6, 0.09] })
  p.dot(x, y, z, 1.9, 'bac', 0.7)
  s.stamp('sang', 'mats', 'mau').at(x, y + 0.5, z).vel(0, 1.7, 0).drag(1).size(0.3, 0.52).life(1.15, 0.7).after(0.1).put()
  s.stamp('sang', 'hon', 'ma').at(x, y - 0.2, z).vel(0, 2.5, 0).drag(1).sway(0.35).foot(0.4).size(0.35, 1.25).life(1.05, 0.35).after(0.16).put()
  p.smoke(4, 'suong', x, y + 0.3, z, 1.4, 0.7, 0.95, 1.5)
  for (let i = p.n(5); i > 0; i--) s.stamp('vat', 'bong', 'bac').at(x + rnd(-0.7, 0.7), y, z + rnd(-0.7, 0.7)).vel(0, rnd(1, 2.4), 0).sway(0.3).size(0.05, rnd(0.1, 0.2)).life(rnd(0.6, 1.1), 0.9).after(rnd(0, 0.4)).put()
  p.glow(x, y + 1, z, 5, 0.8, 0.8, COLD)
}
