/**
 * What the model builders hand to the view. Shared by every file in src/models.
 *
 * Every model: origin on the ground at its centre, y up, FRONT TOWARD +z.
 * A yaw of `face` turns +z to (sin face, 0, cos face).
 */
import type * as THREE from 'three'
import type { Enemy, Hero } from '../core/types.ts'

export type V3 = [number, number, number]

/** A turning or tilting piece. The geometry is built around the pivot, so it rotates about its own origin. */
export interface Part { geo: THREE.BufferGeometry; pivot: V3 }

export interface BuildingModel {
  base: THREE.BufferGeometry
  /** the weapon: yaws toward its target, front toward +z */
  head?: Part
  height: number
  /** where flames, lanterns or glowing vents sit (local space); the view puts warm lamps there at night */
  lamps: V3[]
  /** where shots leave, in the head's own space if there is a head, else local */
  muzzle?: V3[]
}

/** Geometry drawn many times with InstancedMesh. Limbs move only through aAnim. */
export interface SwarmModel {
  geo: THREE.BufferGeometry
  height: number
  /** wiggle speed (radians per second) at its normal walking pace */
  pace: number
  /** how deep the body sits when it swims, world units below the surface */
  draft: number
}

/** A jointed figure made of several meshes, for the hero, bosses, the dragon and Thủy Tinh. */
export interface HeroPuppet {
  group: THREE.Group
  height: number
  /** poses and places the figure from the state, including `group.position` and rotation */
  update(dt: number, h: Hero, night: number): void
  /** world position of the weapon's mouth in the current pose */
  muzzle(out: THREE.Vector3): THREE.Vector3
  /** forges every weapon now, not when it is first carried */
  build(): void
}

export interface BossPuppet {
  group: THREE.Group
  height: number
  /** poses and places the figure from the state, including `group.position` and rotation */
  update(dt: number, e: Enemy, night: number): void
  /** 0..1 while dying: collapse and dissolve. The view calls it instead of update once the boss is dead */
  die(dt: number, k: number): void
}

export interface DragonPuppet {
  group: THREE.Group
  /** k runs 0..1 over the whole visit: arrive, coil over the island, drink, leave. waterY is the sea surface */
  update(dt: number, k: number, waterY: number): void
  /** world position of the open mouth */
  mouth: THREE.Vector3
  /** 0..1 how hard it is drinking right now */
  drink: number
}

export interface ThuyTinhPuppet {
  group: THREE.Group
  /**
   * rise 0..1 out of the sea; rage 0..1 how hard he pushes the water up; hurt 0..1 recoil, set to 1 at each
   * heave of the mountain and fading; waterY is the sea surface
   */
  update(dt: number, rise: number, rage: number, hurt: number, waterY: number): void
}
