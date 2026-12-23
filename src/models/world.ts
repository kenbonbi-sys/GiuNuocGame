/** The village and the land. Every function builds a fresh result; the caller caches. */
import type { BufferGeometry } from 'three'
import type { BuildKind } from '../core/types.ts'
import type { BuildingModel, SwarmModel, V3 } from './types.ts'
import type { Geo } from '../render/geo.ts'
import { dinhLang, trongDong } from './world/heart.ts'
import { baiCoc, luyTre, ruong } from './world/earth.ts'
import { loDuc, mieu, nhaSan } from './world/houses.ts'
import { nodeModel, nodeStump } from './world/nodes.ts'
import { chieng, choiNo, thanCo } from './world/towers.ts'
import { cau, chuoi, coDai, da, gao, hoaDong, lau, sen } from './world/plants.ts'
import { cayNeu, cayRom, chum, gieng, thuyen } from './world/things.ts'
import { co, gaMai, gaTrong, lon, trau } from './world/critters.ts'
import { bundleModel, villagerModel } from './world/folk.ts'
import { ruinModel } from './world/ruins.ts'

export { bundleModel, dinhLang, nodeModel, nodeStump, ruinModel, trongDong, villagerModel }

const BUILDERS: Record<BuildKind, (l: 1 | 2 | 3) => BuildingModel> = { choiNo, thanCo, chieng, baiCoc, luyTre, ruong, nhaSan, mieu, loDuc }
export function buildingModel(kind: BuildKind, level: 1 | 2 | 3): BuildingModel {
  return BUILDERS[kind](level)
}

export type Decor = 'cau' | 'chuoi' | 'gao' | 'da' | 'cayNeu' | 'coDai' | 'hoaDong' | 'lau' | 'sen' | 'thuyen' | 'cayRom' | 'gieng' | 'chum'
export interface DecorModel { geo: BufferGeometry; height: number; lamps: V3[] }
const PLANTS = { cau: [cau, 6.4], chuoi: [chuoi, 3.8], gao: [gao, 8.3], da: [da, 7.0], coDai: [coDai, 0.9], hoaDong: [hoaDong, 0.7], lau: [lau, 3], sen: [sen, 1.1], cayRom: [cayRom, 3.7], gieng: [gieng, 0.9], chum: [chum, 1.9] } as const
/** Trees, flowers and village furniture. `sen` and `thuyen` float: y = 0 is the water surface. */
export function decorModel(name: Decor): DecorModel {
  const lit = (m: { geo: Geo; lamps: V3[] }, height: number) => ({ geo: m.geo.build(), height, lamps: m.lamps })
  if (name === 'cayNeu') return lit(cayNeu(), 9.2)
  if (name === 'thuyen') return lit(thuyen(), 1.4)
  const [make, height] = PLANTS[name]
  return { geo: make().build(), height, lamps: [] }
}

export type Critter = 'trau' | 'lon' | 'gaTrong' | 'gaMai' | 'co'
const HERD: Record<Critter, () => SwarmModel> = { trau, lon, gaTrong, gaMai, co }
/** Legs, tails and wings move through `anim` at `pace`. The egret is always flying. */
export function critterModel(name: Critter): SwarmModel {
  return HERD[name]()
}
