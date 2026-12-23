import { Board, LEVEL_H, WATER_DAY, type NodeKind } from './board.ts'
import { Rng, TAU } from '../core/math.ts'
import type { GameState, Hero, ResNode, TileState, Villager } from '../core/types.ts'
import { SPELL, SPELL_ORDER } from '../core/data.ts'
import { NIGHTS, forecastFor } from './nights.ts'

/** Units each node holds when full, and how many nodes stand on one resource tile. */
export const NODE_AMOUNT: Record<NodeKind, number> = { tre: 4, da: 4, dong: 3 }
const NODES_PER_TILE: Record<NodeKind, number> = { tre: 4, da: 3, dong: 3 }

export const newHero = (): Hero => ({
  x: 0, y: 5 * LEVEL_H, z: 4, face: 0, speed: 0, hp: 100, maxHp: 100, down: 0, dash: 0, dashCd: 0,
  weapon: 'no', wade: 0, gather: -1, sinceShot: 9, hurtT: 9,
})

export const newVillager = (id: number, k: number): Villager => ({
  id, x: Math.cos(k * 2.4) * 4.4, y: 5 * LEVEL_H, z: Math.sin(k * 2.4) * 3.2 + 1, face: k, state: 'ranh', carry: null, load: 0, target: -1, t: k * 0.3,
})

export function newGame(board: Board, seed = 11): GameState {
  const rng = new Rng(seed)
  const tiles: TileState[] = board.tiles.map(t => ({
    id: t.id, raise: 0, temp: 0, level: t.base, y: t.base * LEVEL_H, silt: false, building: -1, nodes: [],
  }))
  const nodes: ResNode[] = []
  for (const t of board.tiles) {
    if (!t.node) continue
    const n = NODES_PER_TILE[t.node], a0 = rng.range(0, TAU)
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + rng.range(-0.3, 0.3)
      // spread along the tile (tangent) more than across it
      const u = Math.cos(a) * rng.range(2.0, 2.9), v = Math.sin(a) * rng.range(1.0, 1.6) - 0.25
      const ca = Math.cos(t.am), sa = Math.sin(t.am)
      tiles[t.id].nodes.push(nodes.length)
      nodes.push({
        id: nodes.length, tile: t.id, kind: t.node, x: t.cx - sa * u + ca * v, z: t.cz + ca * u + sa * v,
        yaw: rng.range(0, TAU), variant: rng.int(0, 2), left: NODE_AMOUNT[t.node], max: NODE_AMOUNT[t.node], hitT: 9,
      })
    }
  }
  const spells = {} as GameState['spells']
  for (const k of SPELL_ORDER) spells[k] = { unlocked: SPELL[k].from <= 1, cd: 0, maxCd: SPELL[k].cd, cost: SPELL[k].cost }
  return {
    phase: 'ngay', night: 1, nights: NIGHTS, t: 0, dayLeft: Infinity, dayLength: 75, time: 0,
    stock: { tre: 14, da: 4, dong: 0, lua: 6 }, linh: 40, linhMax: 100,
    drumHp: 1000, drumMax: 1000, drumHurtT: 9, water: WATER_DAY, waterV: 0,
    hero: newHero(), tiles, buildings: [], nodes, enemies: [],
    villagers: [0, 1, 2].map(k => newVillager(k, k)),
    spells, unlocked: ['choiNo', 'baiCoc', 'ruong'], forecast: forecastFor(1), toCome: 0, killed: 0,
    finale: null, dragon: 0, endless: false,
  }
}
