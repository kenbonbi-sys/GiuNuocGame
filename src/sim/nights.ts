/**
 * The five nights. Tide levels: 0.45 calm; 1.5 floods ring 4; 2.5 ring 3; 3.5 ring 2; 4.5 ring 1; 5.5 the summit.
 * A falling tide is the player's moment: stakes bite and swimmers are stranded.
 */
import type { EnemyKind, Forecast, TideKey } from '../core/types.ts'
import { WATER_DAY } from './board.ts'

export const NIGHTS = 5

export interface Wave { t: number; kind: EnemyKind; n: number; river: number; gap?: number }
export interface Night {
  title: string
  tide: TideKey[]
  waves: Wave[]
  rivers: number[]
  boss: EnemyKind | null
  /** if the boss outlives the script, the tide repeats from this second on */
  loop?: number
}

const W = WATER_DAY
const k = (t: number, level: number): TideKey => ({ t, level })

/**
 * The big waves are timed to be crossing the flooded terraces just as the tide turns, about ten seconds
 * after they enter, so that every ebb is a harvest for whoever planted stakes in the right place.
 */
const SCRIPT: Night[] = [
  {
    title: 'Nước lên',
    tide: [k(0, W), k(3, W), k(9, 1.5), k(23, 1.5), k(29, W), k(40, W), k(47, 1.5), k(63, 1.5), k(70, W)],
    waves: [
      { t: 2, kind: 'tom', n: 5, river: 0 }, { t: 12, kind: 'tom', n: 10, river: 0, gap: 0.35 },
      { t: 33, kind: 'tom', n: 4, river: 0 }, { t: 36, kind: 'cua', n: 1, river: 0 },
      { t: 48, kind: 'tom', n: 9, river: 0, gap: 0.3 }, { t: 51, kind: 'cua', n: 3, river: 0, gap: 1.2 }, { t: 53, kind: 'tom', n: 6, river: 0, gap: 0.35 },
    ],
    rivers: [0], boss: null,
  },
  {
    title: 'Hai ngả sông',
    tide: [k(0, W), k(2, W), k(8, 1.5), k(21, 1.5), k(27, W), k(34, W), k(43, 2.5), k(59, 2.5), k(67, W)],
    waves: [
      { t: 2, kind: 'tom', n: 8, river: 0 }, { t: 5, kind: 'cua', n: 2, river: 1, gap: 1.6 }, { t: 10, kind: 'tom', n: 12, river: 1, gap: 0.3 },
      { t: 13, kind: 'echNo', n: 3, river: 0, gap: 0.9 }, { t: 28, kind: 'echNo', n: 4, river: 1, gap: 0.8 }, { t: 34, kind: 'tom', n: 10, river: 0, gap: 0.35 },
      { t: 43, kind: 'tom', n: 14, river: 1, gap: 0.25 }, { t: 45, kind: 'cua', n: 5, river: 0, gap: 0.9 }, { t: 48, kind: 'tom', n: 10, river: 0, gap: 0.3 },
      { t: 50, kind: 'echNo', n: 5, river: 1, gap: 0.6 },
    ],
    rivers: [0, 1], boss: null,
  },
  {
    title: 'Cáo chín đuôi',
    tide: [k(0, W), k(5, 1.5), k(17, 1.5), k(23, W), k(26, W), k(34, 2.5), k(48, 2.5), k(55, 0.6), k(63, 0.6), k(71, 2.5), k(88, 2.5), k(96, W)],
    waves: [
      { t: 1, kind: 'tom', n: 12, river: 2, gap: 0.35 }, { t: 5, kind: 'echNo', n: 5, river: 0, gap: 0.7 }, { t: 8, kind: 'cua', n: 3, river: 1, gap: 1.2 },
      { t: 21, kind: 'hoTinh', n: 1, river: 1 }, { t: 24, kind: 'tom', n: 10, river: 0, gap: 0.4 }, { t: 35, kind: 'tom', n: 14, river: 2, gap: 0.25 },
      { t: 37, kind: 'cua', n: 5, river: 0, gap: 0.8 }, { t: 39, kind: 'maDa', n: 8, river: -1, gap: 0.5 }, { t: 56, kind: 'echNo', n: 6, river: 1, gap: 0.6 },
      { t: 61, kind: 'tom', n: 12, river: 0, gap: 0.35 }, { t: 71, kind: 'maDa', n: 10, river: -1, gap: 0.4 }, { t: 74, kind: 'tom', n: 16, river: 1, gap: 0.22 },
      { t: 77, kind: 'cua', n: 5, river: 2, gap: 0.8 }, { t: 79, kind: 'echNo', n: 6, river: 0, gap: 0.5 },
    ],
    rivers: [0, 1, 2], boss: 'hoTinh',
  },
  {
    title: 'Rừng đi trong nước',
    tide: [k(0, W), k(5, 2.5), k(19, 2.5), k(27, W), k(34, W), k(44, 3.5), k(60, 3.5), k(69, 0.8), k(78, 0.8), k(87, 3.5), k(104, 3.5), k(113, W)],
    waves: [
      { t: 1, kind: 'tom', n: 14, river: 0, gap: 0.25 }, { t: 5, kind: 'cua', n: 5, river: 2, gap: 0.8 }, { t: 8, kind: 'maDa', n: 8, river: -1, gap: 0.5 },
      { t: 11, kind: 'tom', n: 10, river: 1, gap: 0.3 }, { t: 24, kind: 'mocTinh', n: 1, river: 0 }, { t: 28, kind: 'thuongLuong', n: 1, river: 1 },
      { t: 31, kind: 'echNo', n: 8, river: 2, gap: 0.5 }, { t: 45, kind: 'tom', n: 18, river: 1, gap: 0.2 }, { t: 48, kind: 'cua', n: 6, river: 0, gap: 0.7 },
      { t: 51, kind: 'maDa', n: 10, river: -1, gap: 0.4 }, { t: 67, kind: 'thuongLuong', n: 2, river: 2, gap: 3 }, { t: 73, kind: 'echNo', n: 8, river: 1, gap: 0.5 },
      { t: 87, kind: 'tom', n: 20, river: 0, gap: 0.2 }, { t: 91, kind: 'maDa', n: 12, river: -1, gap: 0.3 }, { t: 94, kind: 'cua', n: 7, river: 1, gap: 0.7 },
    ],
    rivers: [0, 1, 2], boss: 'mocTinh',
  },
  {
    title: 'Thủy Tinh dâng nước',
    tide: [k(0, W), k(4, 2.5), k(17, 2.5), k(24, W), k(30, W), k(39, 3.5), k(54, 3.5), k(62, 0.8), k(72, 0.8), k(82, 4.4), k(100, 4.4), k(109, 0.8), k(119, 0.8), k(128, 4.4), k(149, 4.4), k(158, 0.8)],
    waves: [
      { t: 1, kind: 'tom', n: 16, river: 0, gap: 0.25 }, { t: 4, kind: 'tom', n: 14, river: 2, gap: 0.25 }, { t: 8, kind: 'cua', n: 6, river: 1, gap: 0.8 },
      { t: 12, kind: 'maDa', n: 8, river: -1, gap: 0.5 }, { t: 20, kind: 'thuongLuong', n: 2, river: 0, gap: 4 }, { t: 27, kind: 'nguTinh', n: 1, river: 2 },
      { t: 37, kind: 'tom', n: 20, river: 1, gap: 0.2 }, { t: 41, kind: 'maDa', n: 12, river: -1, gap: 0.35 }, { t: 44, kind: 'echNo', n: 9, river: 0, gap: 0.5 },
      { t: 58, kind: 'cua', n: 8, river: 2, gap: 0.7 }, { t: 63, kind: 'tom', n: 20, river: 0, gap: 0.2 }, { t: 82, kind: 'thuongLuong', n: 3, river: 1, gap: 3 },
      { t: 86, kind: 'tom', n: 22, river: 2, gap: 0.18 }, { t: 90, kind: 'maDa', n: 14, river: -1, gap: 0.3 }, { t: 108, kind: 'echNo', n: 10, river: 1, gap: 0.45 },
      { t: 114, kind: 'tom', n: 22, river: 0, gap: 0.18 }, { t: 130, kind: 'cua', n: 9, river: 2, gap: 0.6 }, { t: 135, kind: 'tom', n: 24, river: 1, gap: 0.16 },
      { t: 139, kind: 'maDa', n: 14, river: -1, gap: 0.3 },
    ],
    rivers: [0, 1, 2], boss: 'nguTinh', loop: 119,
  },
]

/** Nights past the fifth repeat the later scripts with more of everything. */
export function nightScript(n: number): Night {
  if (n <= NIGHTS) return SCRIPT[n - 1]
  const base = SCRIPT[2 + ((n - NIGHTS - 1) % 3)], grow = 1 + (n - NIGHTS) * 0.3
  return {
    ...base, title: 'Năm sau nước lại dâng',
    waves: base.waves.map(w => ({ ...w, n: w.n === 1 ? 1 + Math.floor((n - NIGHTS) / 4) : Math.round(w.n * grow), gap: (w.gap ?? 0.45) / Math.sqrt(grow) })),
  }
}

/** Enemy health for a night. The fourth is kept gentler than the curve: it already brings the first deep flood and a walking tree. */
const TOUGH = [1, 1.25, 1.62, 1.95, 2.7]
export const toughness = (n: number) => TOUGH[n - 1] ?? 1 + (n - 1) * 0.18 + (n - 1) ** 2 * 0.075
export const ferocity = (n: number) => 1 + (n - 1) * 0.12

export function forecastFor(n: number): Forecast {
  const s = nightScript(n), count = new Map<EnemyKind, number>()
  for (const w of s.waves) count.set(w.kind, (count.get(w.kind) ?? 0) + w.n)
  return {
    night: n, title: s.title, tide: s.tide, peak: Math.max(...s.tide.map(q => q.level)), length: s.tide[s.tide.length - 1].t,
    rivers: s.rivers, boss: s.boss,
    foes: [...count].filter(([q]) => q !== s.boss).map(([kind, c]) => ({ kind, count: c })),
  }
}

export function tideAt(tide: TideKey[], t: number) {
  if (t <= tide[0].t) return tide[0].level
  for (let i = 1; i < tide.length; i++) {
    const a = tide[i - 1], b = tide[i]
    if (t <= b.t) {
      const u = (t - a.t) / Math.max(b.t - a.t, 1e-6)
      return a.level + (b.level - a.level) * u * u * (3 - 2 * u)
    }
  }
  return tide[tide.length - 1].level
}
