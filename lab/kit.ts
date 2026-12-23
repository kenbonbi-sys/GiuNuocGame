/**
 * Shared bench for lab pages: stage, island, camera, day/night switch.
 * window.L exposes everything to tools/shot.mjs.
 */
import * as THREE from 'three'
import { Stage, Rig, type Lamp } from '../src/render/stage.ts'
import { Terrain } from '../src/render/terrain.ts'
import { Board, LEVEL_H, WATER_DAY } from '../src/sim/board.ts'
import { U, uber, addInstanceAttr } from '../src/render/uber.ts'

export interface Lab {
  stage: Stage; rig: Rig; board: Board; terrain: Terrain; THREE: typeof THREE
  water(level: number): void
  /** 0 day .. 1 night everywhere */
  night(v: number): void
  cam(x: number, y: number, z: number, dist?: number, pitch?: number, yaw?: number, fov?: number): void
  /** put one instanced copy of a geometry in the world; returns the mesh and its control attribute */
  put(geo: THREE.BufferGeometry, at: [number, number, number][], o?: { yaw?: number | ((i: number) => number); scale?: number; speed?: number }): THREE.InstancedMesh
  /** ground height at a point */
  ground(x: number, z: number): number
  onFrame: ((dt: number, t: number) => void)[]
  [k: string]: unknown
}

export function lab(canvas = document.getElementById('c') as HTMLCanvasElement): Lab {
  const stage = new Stage(canvas), rig = new Rig(stage.camera)
  const board = new Board(), terrain = new Terrain(board)
  stage.scene.add(terrain.mesh)
  stage.shore.bind((x, z) => board.tileAt(x, z)?.id ?? -1)
  const L: Lab = {
    stage, rig, board, terrain, THREE, onFrame: [],
    water(l) { U.uWaterY.value = l * LEVEL_H; stage.shore.rebuild(id => terrain.y(id) > l * LEVEL_H, true) },
    night(v) { U.uFront.value.set(500, v, v, 0.35); stage.vignette.value = 0.2 + v * 0.35 },
    cam(x, y, z, d = 62, pitch = 0.92, yaw = 0, fov = 30) { Object.assign(rig, { x, y, z, dist: d, pitch, yaw, fov }) },
    ground(x, z) { const t = board.tileAt(x, z); return t ? terrain.y(t.id) : -3 },
    put(geo, at, o = {}) {
      const m = new THREE.InstancedMesh(geo, uber(), at.length), a = addInstanceAttr(m)
      const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = o.scale ?? 1
      at.forEach((p, i) => {
        const yaw = typeof o.yaw === 'function' ? o.yaw(i) : o.yaw ?? 0
        m.setMatrixAt(i, M.compose(new THREE.Vector3(...p), q.setFromAxisAngle(up, yaw), new THREE.Vector3(s, s, s)))
        a.setXYZW(i, 0, i * 1.7, o.speed ?? 0, 0)
      })
      m.frustumCulled = false
      stage.scene.add(m)
      return m
    },
  }
  L.water(WATER_DAY)
  const lamps: Lamp[] = [{ x: 0, y: 9, z: 2, r: 18, color: [1, 0.62, 0.26], power: 0.75 }]
  stage.lamps = lamps
  const size = () => stage.resize(innerWidth, innerHeight)
  addEventListener('resize', size); size()
  L.cam(0, 3, 8)
  ;(globalThis as Record<string, unknown>).L = L
  let last = performance.now(), acc = 0, n = 0, t = 0
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt
    for (const f of L.onFrame) f(dt, t)
    rig.apply(dt); stage.render(dt)
    acc += dt; n++
    if (acc > 0.5) { (globalThis as Record<string, unknown>).__stats = { fps: Math.round(n / acc), calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles }; acc = n = 0 }
    ;(globalThis as Record<string, unknown>).__ready = true
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  return L
}
