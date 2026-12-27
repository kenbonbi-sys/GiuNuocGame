/**
 * What the model builders hand to the view. Origin on the ground at the middle, y up, FRONT TOWARD +z, a grown person about
 * 1.9 high with a big head, like the villagers of src/models/world/people.ts. Everything is built with `Geo` (src/render/geo.ts)
 * from palette names; no textures, no other materials. The caller caches.
 */
import type * as THREE from 'three'
import type { BuildingModel, Part, SwarmModel, V3 } from '../../models/types.ts'
import type { BossKind } from '../core/types.ts'

export type { BuildingModel, Part, SwarmModel, V3 }

/** A general: the body walks through aAnim (see SwarmModel), the arm with the weapon is a piece of its own that the view swings about its pivot. */
export interface HeroModel {
  body: SwarmModel
  /** right arm and weapon, built round the shoulder; at rest it hangs ready. The view turns it about x: negative raises it overhead */
  arm: Part
  /** 'chem' cuts downward, 'dam' thrusts forward, 'ban' levels and shoots, 'vung' sweeps sideways */
  swing: 'chem' | 'dam' | 'ban' | 'vung'
  /** where shots leave, in the arm's own space, for those who shoot */
  muzzle?: V3
}

/** A foe drawn by the hundred: one shape near, a much lighter one far away, and one lying where it fell. Triangles: near <= 700, far <= 90, fallen <= 220. */
/** `arm`: the right arm with what it holds, made round the shoulder at `pivot`; it is missing from `geo` */
export interface FoeModel extends SwarmModel { arm: { geo: THREE.BufferGeometry; pivot: V3 } | null; far: THREE.BufferGeometry; fallen: THREE.BufferGeometry }

/** What a general of the enemy is doing, for his puppet. */
export interface BossPose { x: number; y: number; z: number; face: number; speed: number; hp: number; maxHp: number; hurtT: number; hitT: number; age: number; act: string; actT: number }
export interface BossFigure {
  group: THREE.Group; height: number
  update(dt: number, b: BossPose, night: number): void
  /** 0..1 while falling */
  die(dt: number, k: number): void
}
export type MakeBoss = (k: BossKind) => BossFigure
