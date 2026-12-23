/**
 * Small printed pictures of every building and creature, for the cards. They come out of the same shaders as the
 * world, on a second little stage, one at a time: quickly while the title screen is up, and for whoever left it early
 * the ones asked for come first, a few frames apart. Then that stage is thrown away.
 */
import * as THREE from 'three'
import { Stage } from '../render/stage.ts'
import { U, addInstanceAttr, uber } from '../render/uber.ts'
import { buildingModel } from '../models/world.ts'
import { swarmModel } from '../models/swarm.ts'
import { BUILD_ORDER, ENEMY } from '../core/data.ts'
import type { BuildKind, Enemy, EnemyKind } from '../core/types.ts'
import type { Horde } from './horde.ts'

type Kind = BuildKind | EnemyKind
const SIZE = 256
/** the paper of the cards */
const PAPER = [0.945, 0.885, 0.75] as const
/** extra turn, tilt and closeness for the ones that need it */
const POSE: Partial<Record<Kind, { yaw?: number; pitch?: number; zoom?: number }>> = {
  choiNo: { zoom: 1.02 }, baiCoc: { pitch: 0.5, zoom: 1.2 }, ruong: { pitch: 0.62, zoom: 1.2 }, luyTre: { yaw: 0.55, zoom: 1.12 },
  nhaSan: { zoom: 1.12 }, mieu: { zoom: 1.05 }, loDuc: { zoom: 1.12 }, thanCo: { pitch: 0.5, zoom: 1.2 }, chieng: { zoom: 1.12 },
  tom: { yaw: 0.8, zoom: 1.15 }, cua: { zoom: 1.2 }, echNo: { zoom: 1.1 }, maDa: { zoom: 1.2 }, aoAnh: { zoom: 1.1 },
  thuongLuong: { yaw: 0.62, zoom: 1.18 }, hoTinh: { yaw: 0.7, zoom: 1.3 }, mocTinh: { zoom: 1.12 }, nguTinh: { yaw: 0.8, zoom: 1.35 },
}

export class Portraits {
  private done = new Map<Kind, string>()
  private todo: Kind[] = [...BUILD_ORDER, ...(Object.keys(ENEMY) as EnemyKind[])]
  private stage: Stage | null = null
  private horde: Horde
  private rest = 0

  constructor(horde: Horde) { this.horde = horde }
  get(k: Kind) {
    const u = this.done.get(k), i = u ? 0 : this.todo.indexOf(k)
    if (i > 0) this.todo.unshift(...this.todo.splice(i, 1))
    return u ?? null
  }
  /** Makes the next one every few frames. A creature that is `out` on the island cannot sit for its picture now. */
  step(every = 4, out: (k: Kind) => boolean = () => false) {
    if (!this.todo.length || this.rest-- > 0) return
    this.rest = every
    const at = this.todo.findIndex(k => !out(k))
    if (at < 0) return
    const k = this.todo.splice(at, 1)[0]
    this.shoot(k)
    if (!this.todo.length && this.stage) { this.stage.renderer.dispose(); this.stage.renderer.forceContextLoss(); this.stage = null }
  }

  private shoot(k: Kind) {
    const front = U.uFront.value.clone(), water = U.uWaterY.value, time = U.uTime.value, lights = U.uLightCol.value.map(c => c.clone())
    const st = (this.stage ??= this.open())
    U.uFront.value.set(500, 0, 0, 0.35); U.uWaterY.value = -60
    const home = this.thing(k), body = home.object
    const from = body.parent
    body.visible = true
    st.scene.add(body)
    const box = home.box, c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2
    const p = POSE[k] ?? {}, yaw = p.yaw ?? 0.55, pitch = p.pitch ?? 0.34, d = (r / Math.tan((st.camera.fov * Math.PI) / 360) / (p.zoom ?? 1)) * 0.98
    st.camera.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d)
    st.camera.lookAt(c)
    st.render(0)
    this.done.set(k, `url(${st.renderer.domElement.toDataURL('image/webp', 0.9)})`)
    st.scene.remove(body)
    if (home.keep) { body.visible = false; from?.add(body) }
    U.uFront.value.copy(front); U.uWaterY.value = water; U.uTime.value = time
    U.uLightCol.value.forEach((v, i) => v.copy(lights[i]))
  }

  private open() {
    const c = document.createElement('canvas'), st = new Stage(c)
    st.resize(SIZE, SIZE, 1)
    st.camera.fov = 24; st.camera.updateProjectionMatrix()
    st.plain.set(PAPER[0], PAPER[1], PAPER[2], 1)
    st.vignette.value = 0; st.bloom = 0.3
    return st
  }

  private thing(k: Kind): { object: THREE.Object3D; box: THREE.Box3; keep?: boolean } {
    const mat = uber()
    if ((BUILD_ORDER as Kind[]).includes(k)) {
      const m = buildingModel(k as BuildKind, 1), g = new THREE.Group()
      g.add(new THREE.Mesh(m.base, mat))
      if (m.head) { const h = new THREE.Mesh(m.head.geo, mat); h.position.set(...m.head.pivot); g.add(h) }
      return { object: g, box: new THREE.Box3().setFromObject(g) }
    }
    const boss = this.horde.puppet(k as EnemyKind)
    if (boss) {
      const e = stand(k as EnemyKind)
      for (let i = 0; i < 40; i++) { e.age += 0.03; boss.update(0.03, e, 0) }
      boss.group.updateMatrixWorld(true)
      return { object: boss.group, box: new THREE.Box3().setFromObject(boss.group), keep: true }
    }
    const m = new THREE.InstancedMesh(swarmModel(k as 'tom').geo, uber(), 1), a = addInstanceAttr(m)
    m.setMatrixAt(0, new THREE.Matrix4()); a.setXYZW(0, 0, 0.6, 0.001, 0)
    m.frustumCulled = false
    m.geometry.computeBoundingBox()
    return { object: m, box: m.geometry.boundingBox!.clone() }
  }
}

/** A creature standing still on dry land, looking at the reader. */
const stand = (kind: EnemyKind): Enemy => ({
  id: -1, kind, x: 0, y: 0, z: 0, face: 0, speed: 0, hp: 1, maxHp: 1, tile: 0, swim: false, stranded: 0, stun: 0, slow: 0, bound: 0,
  hurtT: 9, attackT: 9, air: 0, vy: 0, seed: 0.3, age: 3, stage: 0, act: '', actT: 0,
})
