/** The small foes. One geometry per kind, built once and drawn by the dozen; limbs move through aAnim only. */
import type { EnemyKind } from '../core/types.ts'
import type { SwarmModel } from './types.ts'
import { tom } from './swarm/tom.ts'
import { cua } from './swarm/cua.ts'
import { echNo } from './swarm/echNo.ts'
import { maDa } from './swarm/maDa.ts'
import { aoAnh } from './swarm/aoAnh.ts'
import { thuongLuong } from './swarm/thuongLuong.ts'

export type SwarmKind = Exclude<EnemyKind, 'hoTinh' | 'mocTinh' | 'nguTinh'>

const make: Record<SwarmKind, () => SwarmModel> = { tom, cua, echNo, maDa, aoAnh, thuongLuong }
const done = new Map<SwarmKind, SwarmModel>()

/**
 * Weight of the lines inside a body. At night ink is gold, and on something thirty pixels wide full weight would gild
 * the cold shell. The outline takes its weight from the ground and stays.
 */
const INK = 0.3

export function swarmModel(kind: SwarmKind): SwarmModel {
  let m = done.get(kind)
  if (!m) {
    done.set(kind, (m = make[kind]()))
    const a = m.geo.attributes.aLine.array
    for (let i = 0; i < a.length; i++) a[i] *= INK
  }
  return m
}
