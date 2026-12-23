import * as THREE from 'three'
import { Stage, Rig } from '../src/render/stage.ts'
import { Terrain } from '../src/render/terrain.ts'
import { Board, LEVEL_H, WATER_DAY } from '../src/sim/board.ts'
import { U, uber, addInstanceAttr } from '../src/render/uber.ts'
import { Geo } from '../src/render/geo.ts'
import { Rng, TAU } from '../src/core/math.ts'

const canvas = document.getElementById('c') as HTMLCanvasElement
const stage = new Stage(canvas), rig = new Rig(stage.camera)
const board = new Board(), terrain = new Terrain(board)
stage.scene.add(terrain.mesh)
stage.shore.bind((x, z) => board.tileAt(x, z)?.id ?? -1)
let water = WATER_DAY
const setWater = (l: number, snap = true) => {
  water = l
  U.uWaterY.value = l * LEVEL_H
  stage.shore.rebuild(id => terrain.y(id) > l * LEVEL_H, snap)
}
setWater(WATER_DAY)

// stand-in props, only here to judge line and colour
const rng = new Rng(5)
const bamboo = new Geo()
for (let i = 0; i < 9; i++) {
  const a = rng.range(0, TAU), r = rng.range(0, 1.0), h = rng.range(3.2, 5.2), lx = Math.cos(a) * 0.9, lz = Math.sin(a) * 0.9
  const sway = (_x: number, y: number) => [0.10 * (y / 5) ** 2, 0, 0.05 * (y / 5) ** 2, i * 0.6] as [number, number, number, number]
  bamboo.tube([[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r + lx * 0.15, h * 0.5, Math.sin(a) * r + lz * 0.15], [Math.cos(a) * r + lx, h, Math.sin(a) * r + lz]], t => 0.12 - 0.07 * t, i % 3 ? 'tre' : 'treNon', { seg: 6, rad: 5, anim: sway })
  for (let k = 0; k < 5; k++) {
    const t = 0.55 + k * 0.1, x = Math.cos(a) * r + lx * t * t, z = Math.sin(a) * r + lz * t * t, y = h * t
    bamboo.add(new THREE.ConeGeometry(0.42, 1.0, 3), k % 2 ? 'la' : 'laSam', { p: [x, y, z], r: [rng.range(1.2, 2), rng.range(0, 6), rng.range(-0.4, 0.4)], s: [1, 1, 0.25], line: 0.8, anim: (px, py) => [0.12 * (y / 5) ** 2, 0.03, 0.06 * (y / 5) ** 2, i * 0.6] })
  }
}
const house = new Geo()
for (const x of [-1.5, 1.5]) for (const z of [-1, 1]) house.cyl(0.11, 0.13, 1.1, 6, 'goSam', { p: [x, 0, z] })
house.box(3.6, 0.16, 2.6, 'go', { p: [0, 1.1, 0] })
house.box(3.0, 1.1, 2.0, 'rom', { p: [0, 1.7, 0] }).box(0.7, 0.9, 0.06, 'goSam', { p: [0, 1.62, 1.02] })
for (const s of [-1, 1]) {
  // boat-shaped drum roof
  const seg = 8, t: number[] = []
  const ridge = (u: number): [number, number, number] => [u * 2.7, 3.5 + 0.75 * u * u, 0]
  const eave = (u: number): [number, number, number] => [u * 2.05, 2.05 + 0.1 * u * u, s * 1.65]
  for (let i = 0; i < seg; i++) {
    const u0 = (i / seg) * 2 - 1, u1 = ((i + 1) / seg) * 2 - 1
    const a = ridge(u0), b = ridge(u1), c = eave(u0), d = eave(u1)
    s > 0 ? t.push(...a, ...c, ...b, ...b, ...c, ...d) : t.push(...a, ...b, ...c, ...b, ...d, ...c)
  }
  house.tris(t, 'ngoi')
}
house.tube([[-2.8, 4.35, 0], [-1.4, 3.72, 0], [0, 3.55, 0], [1.4, 3.72, 0], [2.8, 4.35, 0]], 0.09, 'vang', { seg: 12, rad: 5 })
const rock = new Geo()
rock.ball(1.1, 1, 'da', { p: [0, 0.4, 0], s: [1.2, 1, 1] }).ball(0.7, 0, 'daSam', { p: [1.1, 0.2, 0.4] })
const guy = new Geo()
guy.cone(0.55, 1.2, 8, 'son').ball(0.34, 1, 'daNguoi', { p: [0, 1.35, 0], flat: false })
for (let i = -3; i <= 3; i++) guy.cone(0.09, 1.0, 4, i % 2 ? 'vang' : 'trang' as never, { p: [i * 0.1, 1.55, 0], r: [0.15, 0, -i * 0.16] })

const crab = new Geo()
crab.sphere(0.8, 10, 7, 'cuaVo', { p: [0, 0.6, 0], s: [1.25, 0.55, 1] })
for (const s of [-1, 1]) {
  crab.sphere(0.34, 8, 6, 'tomVo', { p: [s * 1.1, 0.75, 0.75], s: [1, 0.8, 1.3], anim: () => [0, 0.12, 0.1, s] })
  crab.ball(0.12, 1, 'mat', { p: [s * 0.3, 1.1, 0.7] })
  for (let k = 0; k < 3; k++) crab.tube([[s * 0.7, 0.55, -0.5 + k * 0.45], [s * 1.3, 0.8, -0.6 + k * 0.5], [s * 1.6, 0, -0.65 + k * 0.55]], 0.08, 'cuaSam', { seg: 5, rad: 4, anim: (x) => [0, 0.12 * Math.max(0, Math.abs(x) - 0.7), 0, k * 2 + s] })
}

const place = (g: Geo, pts: [number, number, number, number][], speed = 0) => {
  const m = new THREE.InstancedMesh(g.build(), uber(), pts.length), a = addInstanceAttr(m)
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
  pts.forEach(([x, z, r, s], i) => {
    const t = board.tileAt(x, z)
    M.compose(new THREE.Vector3(x, t ? terrain.y(t.id) : 0, z), q.setFromAxisAngle(up, r), new THREE.Vector3(s, s, s))
    m.setMatrixAt(i, M); a.setXYZW(i, 0, i * 1.7, speed, 0)
  })
  m.frustumCulled = false
  stage.scene.add(m)
  return m
}
const at = (k: string | null) => board.tiles.filter(t => t.node === k)
place(bamboo, at('tre').flatMap(t => [0, 1, 2].map(i => [t.cx + rng.range(-2, 2), t.cz + rng.range(-2, 2), rng.range(0, 6), rng.range(0.8, 1.1)] as [number, number, number, number])))
place(rock, at('da').flatMap(t => [0, 1].map(i => [t.cx + rng.range(-1.6, 1.6), t.cz + rng.range(-1.6, 1.6), rng.range(0, 6), rng.range(0.8, 1.3)] as [number, number, number, number])))
place(house, board.tiles.filter(t => t.ring === 1 || (t.ring === 3 && !t.node && t.kind === 'dat' && t.id % 3 === 0)).map(t => [t.cx, t.cz, -t.am + Math.PI / 2, 0.95]))
place(guy, [[3, 9, 0, 1.4], [0, 3, 0, 1.4], [-9, 14, 1, 1.0]])
place(crab, [[2, 27, 0, 1], [6, 29, 0, 1], [-3, 33, 0, 1.1], [4, 36, 0.3, 1], [9, 33, 0.5, 1]], 9)

const size = () => stage.resize(innerWidth, innerHeight)
addEventListener('resize', size); size()
rig.follow(0, 3, 8, 1, 999)
stage.lamps = [
  { x: 0, y: 8, z: 0, r: 17, color: [1, 0.62, 0.26], power: 0.75 },
  { x: 3, y: 7.5, z: 9, r: 7, color: [1, 0.7, 0.35], power: 0.8 },
]
const g = globalThis as Record<string, unknown>
g.L = {
  stage, rig, terrain, board, U, setWater, THREE,
  night(v: number) { U.uFront.value.set(500, v, v, 0.35); stage.vignette.value = 0.2 + v * 0.35 },
  front(r: number, inside = 1, outside = 0) { U.uFront.value.set(r, inside, outside, 0.35) },
  cam(x: number, y: number, z: number, d = 62, pitch = 0.92, yaw = 0, fov = 30) { rig.x = x; rig.y = y; rig.z = z; rig.dist = d; rig.pitch = pitch; rig.yaw = yaw; rig.fov = fov },
}
let last = performance.now(), acc = 0, n = 0
const loop = (t: number) => {
  const dt = Math.min(0.05, (t - last) / 1000); last = t
  rig.apply(dt); stage.render(dt)
  acc += dt; n++
  if (acc > 0.5) { g.__stats = { fps: Math.round(n / acc), calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles }; acc = 0; n = 0 }
  g.__ready = true
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
