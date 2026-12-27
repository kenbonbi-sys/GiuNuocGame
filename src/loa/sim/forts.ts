/**
 * Outposts: small forts of our own out in the country. The land about one is ours: no lair keeps there, whoever is chased
 * into it is shot at from its tower, wounds heal beside it, horses wait at its gate, and every morning it sends home what
 * grows round about. An outpost is a `Work` like any other, only that it stands beyond the grid of Cổ Loa.
 */
import { WORK, heart } from '../core/data.ts'
import { CELL, HALF, RES, type Biome, type Cost, type Res, type State, type Work, type World } from '../core/types.ts'
import { PLACES } from '../core/viet.ts'
import { NODE } from '../core/data.ts'
import { cleared } from './roads.ts'

/** how far its land reaches, by its level */
export const LAND = [72, 100, 135]
/** as many can be held as the fire is strong, by its level */
export const HOLD = [0, 0, 1, 2, 4, 6]
/** half the side of the ground it takes, and what is solid of it, as a circle */
export const YARD = (WORK.don.w * CELL) / 2, THICK = 5.1
/** two of them, or one and the border of the home land, lie at least so far apart; so near no lair may still be held */
const APART = 90, LAIR = 40

const same = (a: { kind: string; ruined: boolean }) => a.kind === 'don' && !a.ruined
export const forts = (s: State): Work[] => s.works.filter(same)
/** the outpost whose yard covers a point, `more` wider */
export const fortNear = (s: State, x: number, z: number, more = 0): Work | null => {
  for (const b of s.works) if (b.kind === 'don' && Math.abs(b.x - x) < YARD + more && Math.abs(b.z - z) < YARD + more) return b
  return null
}
/** how far outside the land of the nearest outpost, negative inside; far away when there is none */
export const outside = (s: State, x: number, z: number) => { let d = 1e9; for (const b of s.works) if (same(b)) d = Math.min(d, Math.hypot(b.x - x, b.z - z) - LAND[b.level - 1]); return d }

const near = (x: number, z: number) => { let name = '', bd = 1e9; for (const p of PLACES) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; name = p.name } } return name }
/** called after the place it lies nearest to; the second one there is told apart */
export const fortName = (s: State, b: Work) => {
  const name = near(b.x, b.z)
  let n = 1
  for (const o of s.works) { if (o === b) break; if (o.kind === 'don' && near(o.x, o.z) === name) n++ }
  return `Đồn ${name}${n > 1 ? ' ' + n : ''}`
}

const GIVES: Partial<Record<Biome, [Res, number][]>> = { dong: [['lua', 0.7], ['rom', 0.3]], rung: [['go', 1]], tre: [['tre', 1]], doi: [['da', 0.6], ['dong', 0.25], ['sat', 0.15]], dam: [['lua', 1]], bai: [['da', 0.6], ['lua', 0.4]], nuoc: [['lua', 0.5]] }
/** goods of a morning in all, by level; and coins from the people round about */
const SUM = [42, 72, 115], TAX = [10, 22, 40]
const known = new Map<string, Partial<Record<Res, number>>>()
/** what it sends home each morning: from the ground round about, so it pays to choose the place */
export function fortGives(w: World, b: { x: number; z: number; level: number }): Cost {
  const k = `${b.x},${b.z}`
  let share = known.get(k)
  if (!share) {
    share = {}
    for (let i = 0; i < 48; i++) { const a = i * 2.39996, r = 8 + 60 * Math.sqrt(i / 48); for (const [q, v] of GIVES[w.land.biomeAt(b.x + Math.cos(a) * r, b.z + Math.sin(a) * r)] ?? []) share[q] = (share[q] ?? 0) + v }
    const all = Object.values(share).reduce((p, q) => p + q, 0) || 1
    for (const q in share) share[q as Res]! /= all
    known.set(k, share); if (known.size > 200) known.delete(known.keys().next().value!)
  }
  const out: Cost = { tien: TAX[b.level - 1] }
  for (const r of RES) { const n = Math.round((share[r] ?? 0) * SUM[b.level - 1]); if (n >= 2) out[r] = n }
  return out
}

/** Why no outpost may stand there, in words for the player; '' when it may. */
export function whyNoFort(w: World, x: number, z: number): string {
  const { land, s } = w
  if (land.shut) return 'Chơi chung thì ở trong Cổ Loa'
  if (Math.max(Math.abs(x), Math.abs(z)) < HALF + 14) return 'Ra khỏi Cổ Loa mới dựng đồn'
  if (s.works.filter(b => b.kind === 'don').length >= HOLD[heart(s)]) return 'Lửa thiêng lên bậc mới giữ thêm được đồn'
  if (w.lairs.beyond(x, z) < 0) return 'Đất này đã là của mình'
  for (const b of s.works) if (b.kind === 'don' && Math.hypot(b.x - x, b.z - z) < APART) return 'Gần đồn kia quá'
  let lo = 1e9, hi = -1e9
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const y = land.y(x + i * YARD * 0.55, z + j * YARD * 0.55); lo = Math.min(lo, y); hi = Math.max(hi, y) }
  if (lo < 0.4) return 'Chỗ này ngập nước'
  if (hi - lo > 1.9) return 'Đất dốc quá'
  if (cleared(x, z, YARD + 7)) return 'Vướng nhà người ta'
  for (const L of s.lairs) if (L.left > 0 && Math.hypot(L.x - x, L.z - z) < LAIR) return L.kind === 'trai' ? 'Dẹp trại giặc gần đây đã' : L.kind === 'mo' ? 'Dẹp bãi tha ma gần đây đã' : 'Dẹp thú dữ gần đây đã'
  if (w.army.nearest(x, z, 18) >= 0) return 'Còn giặc quanh đây'
  for (const n of s.wilds) if (n.left > 0 && NODE[n.kind].solid && Math.abs(n.x - x) < YARD + 0.6 && Math.abs(n.z - z) < YARD + 0.6) return NODE[n.kind].res === 'go' || n.kind === 'tre' ? 'Vướng cây' : 'Vướng đá'
  return ''
}
/** outposts stand on even ground of their own measure */
export const fortSpot = (v: number) => Math.round(v / CELL) * CELL
