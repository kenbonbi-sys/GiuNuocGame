/**
 * The wilds of Loa Thành on the real ground: every kind and variant in rows, the props, and the whole land as it is sown,
 * by day and by night. ?seed=3 another land. window.L for tools/shot.mjs:
 *   L.rows()  L.loose()  L.big()  L.stumps()  L.props()  L.one('bia', 9)  L.sown(x, z)  L.edge()  L.night(1)  L.counts()
 */
import * as THREE from 'three'
import { Stage, Rig } from '../src/render/stage.ts'
import { U, uber, addInstanceAttr } from '../src/render/uber.ts'
import { Sight } from '../src/render/sight.ts'
import { weld } from '../src/render/weld.ts'
import { Geo } from '../src/render/geo.ts'
import { Ground, sunSpan } from '../src/loa/view/ground.ts'
import { makeLand } from '../src/loa/sim/land.ts'
import { NODE } from '../src/loa/core/data.ts'
import type { NodeKind } from '../src/loa/core/types.ts'
import { PROPS, propModel, wildModel, wildStump, type Prop } from '../src/loa/models/wild.ts'

type V = 0 | 1 | 2
const KINDS = Object.keys(NODE) as NodeKind[]
const q = new URLSearchParams(location.search), g = globalThis as Record<string, unknown>
const stage = new Stage(document.getElementById('c') as HTMLCanvasElement), rig = new Rig(stage.camera)
const { land, wilds } = makeLand(+(q.get('seed') ?? 1)), ground = new Ground(land)
stage.scene.add(ground.mesh)
stage.setShore(ground.shoreTex, 0, 0, ground.shoreSide, ground.shoreMax)

type At = [x: number, z: number, yaw?: number, y?: number, size?: number]
const shown: THREE.Object3D[] = [], cache = new Map<string, ReturnType<typeof weld>>()
const put = (key: string, make: () => THREE.BufferGeometry, at: At[]) => {
  if (!at.length) return
  let w = cache.get(key); if (!w) cache.set(key, (w = weld(make())))
  const m = new THREE.InstancedMesh(w.body, uber({ fade: false }), at.length), a = addInstanceAttr(m), M = new THREE.Matrix4()
  at.forEach(([x, z, yaw = 0, y, size = 1], i) => { m.setMatrixAt(i, M.makeRotationY(yaw).scale(new THREE.Vector3(size, size, size)).setPosition(x, y ?? land.y(x, z), z)); a.setXYZW(i, 0, i * 1.7, 0, 0) })
  m.frustumCulled = false
  const shade = new THREE.BufferGeometry(); for (const k in w.shade.attributes) shade.setAttribute(k, w.shade.attributes[k]); shade.setIndex(w.shade.index); shade.setAttribute('iA', a); m.userData.shade = shade
  stage.scene.add(m); shown.push(m)
}
/** a person, to judge size by */
const man = () => new Geo().cyl(0.22, 0.34, 1.1, 8, 'cham').ball(0.36, 1, 'daNguoi', { p: [0, 1.42, 0], flat: false }).cone(0.5, 0.3, 10, 'rom', { p: [0, 1.62, 0] }).build()
const wild = (k: NodeKind, v: number, at: At[]) => put(k + v, () => wildModel(k, v as V), at)
const prop = (k: Prop, at: At[]) => put(k, () => propModel(k).geo, at)
let fires: { x: number; y: number; z: number; r: number; color: [number, number, number]; power: number }[] = []
const lamp = (k: Prop, x: number, z: number, yaw = 0, y = land.y(x, z)) => { const s = Math.sin(yaw), c = Math.cos(yaw); for (const [a, b, d] of propModel(k).lamps) fires.push({ x: x + a * c + d * s, y: y + b, z: z - a * s + d * c, r: 8, color: [1, 0.6, 0.26], power: 0.75 }) }
const clear = () => { for (const m of shown) stage.scene.remove(m); shown.length = 0; fires = []; stage.lamps = [] }
const size = (b: THREE.BufferGeometry) => { b.computeBoundingBox(); const c = b.boundingBox!; return [b.attributes.position.count / 3, ...[c.max.x - c.min.x, c.max.y, c.max.z - c.min.z, c.min.y].map(v => +v.toFixed(2))] }

const L = {
  stage, rig, land, wilds, U, KINDS, PROPS, clear,
  night(v: number, storm = 0) { U.uFront.value.set(500, v, v, 0.35); stage.vignette.value = 0.2 + v * 0.32; stage.storm.value = storm },
  cam(x: number, z: number, d = 62, pitch = 0.92, yaw = 0, up = 0.8) { Object.assign(rig, { x, z, y: land.y(x, z) + up, dist: d, pitch, yaw }) },
  /** kinds down, variants across, a person beside */
  grid(kinds: NodeKind[], dx: number, dz: number, stumps = false) {
    clear(); const at: At[] = []
    kinds.forEach((k, j) => { const z = (j - (kinds.length - 1) / 2) * dz; for (const v of [0, 1, 2]) wild(k, v, [[(v - (stumps ? 1.5 : 1)) * dx, z, v * 0.9]]); const s = stumps && wildStump(k); if (s) put(k + 'stump', () => s, [[1.5 * dx, z]]); at.push([-(stumps ? 2.2 : 1.7) * dx, z, 0.4]) })
    put('man', man, at)
  },
  loose() { L.grid(['canh', 'cuoi', 'tranh', 'luaMa'], 3.4, 2.7) },
  big() { L.grid(['tre', 'cay', 'lim'], 8, 8) },
  stones() { L.grid(['da', 'dong', 'sat'], 4.4, 4.4, true) },
  stumps() { clear(); (['tre', 'cay', 'lim', 'da', 'dong', 'sat'] as NodeKind[]).forEach((k, i) => put(k + 'stump', () => wildStump(k)!, [[(i - 2.5) * 3.4, 0]])) },
  small() { clear(); PROPS.filter(p => !['thuyenGiac', 'ai', 'trai'].includes(p)).forEach((k, i) => { const x = ((i % 5) - 2) * 4.2, z = Math.floor(i / 5) * 4 - 4; prop(k, [[x, z, 0.35]]); lamp(k, x, z, 0.35) }); put('man', man, [[-10.8, -4], [-10.8, 0]]); stage.lamps = fires },
  one(k: Prop, d = 9, n = 3, pitch = 0.6) { clear(); const w = d * 0.36; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w, a = (i * Math.PI * 2) / n + 0.35; prop(k, [[x, 0, a]]); lamp(k, x, 0, a) } stage.lamps = fires; L.cam(0, 0, d, pitch) },
  /** some props in a row, close by */
  row(list: Prop[], gap = 3, d = 13, pitch = 0.55) { clear(); list.forEach((k, i) => { const x = (i - (list.length - 1) / 2) * gap; prop(k, [[x, 0, 0.35]]); lamp(k, x, 0, 0.35) }); stage.lamps = fires; L.cam(0, 0, d, pitch) },
  /** a landing with its boats, as the invaders come */
  landing(i = 0, d = 50, pitch = 0.92) { clear(); const o = land.gates[i], s = Math.sin(o.yaw), c = Math.cos(o.yaw); for (const [a, b] of [[-7.5, -8], [0, -6.5], [7.8, -8.6]]) { const x = o.x + a * c + b * s, z = o.z - a * s + b * c; prop('thuyenGiac', [[x, z, o.yaw + a * 0.02, 0]]); lamp('thuyenGiac', x, z, o.yaw + a * 0.02, 0) } put('man', man, [[o.x + s * 3, o.z + c * 3], [o.x + s * 5 + 2, o.z + c * 5]]); stage.lamps = fires; L.cam(o.x - s * 3, o.z - c * 3, d, pitch) },
  pass(d = 44, pitch = 0.92) { clear(); const o = land.gates[3]; prop('ai', [[o.x, o.z, o.yaw]]); lamp('ai', o.x, o.z, o.yaw); L.sow(o.x, o.z); put('man', man, [[o.x, o.z + 2], [o.x - 2, o.z + 4]]); stage.lamps = fires; L.cam(o.x, o.z + 1, d, pitch) },
  camp(i = 0, d = 36, pitch = 0.92) { clear(); const o = land.camps[i]; L.sow(o.x, o.z); prop('trai', [[o.x, o.z, o.yaw]]); lamp('trai', o.x, o.z, o.yaw); put('man', man, [[o.x, o.z, o.yaw]]); stage.lamps = fires; L.cam(o.x, o.z, d, pitch) },
  /** everything that was sown within `r` of a place */
  sow(x: number, z: number, r = 60) { for (const k of KINDS) for (const v of [0, 1, 2]) wild(k, v, wilds.filter(w => w.kind === k && w.variant % 3 === v && Math.hypot(w.x - x, w.z - z) < r).map(w => [w.x, w.z, w.yaw])) },
  sown(x: number, z: number, d = 62, pitch = 0.92) { clear(); L.sow(x, z); put('man', man, [[x, z]]); L.cam(x, z, d, pitch) },
  /** the thickest spot of a kind; `off` steps from there toward the heart, to stand at the edge */
  thick(k: NodeKind, off = 0, d = 62, pitch = 0.92) { let best = -1, bx = 0, bz = 0; for (const w of wilds) if (w.kind === k) { let n = 0; for (const o of wilds) if (o.kind === k && Math.hypot(o.x - w.x, o.z - w.z) < 11) n++; if (n > best) { best = n; bx = w.x; bz = w.z } } const l = Math.hypot(bx, bz); L.sown(bx - (bx / l) * off, bz - (bz / l) * off, d, pitch); return [best, Math.round(bx), Math.round(bz)] },
  counts() { const o: Record<string, number[]> = {}; for (const k of KINDS) { for (const v of [0, 1, 2]) o[k + v] = size(wildModel(k, v as V)); const s = wildStump(k); if (s) o[k + 'Stump'] = size(s) } for (const p of PROPS) o[p] = size(propModel(p).geo); return o },
}
g.L = L

const fit = () => stage.resize(innerWidth, innerHeight)
addEventListener('resize', fit); fit()
stage.lampsSeen = Sight.lit
L.big(); L.cam(0, 0)
let last = performance.now(), acc = 0, n = 0, time = 0
const loop = (t: number) => {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; time += dt
  rig.apply(dt)
  const h = Math.cos(rig.pitch) * rig.dist
  Object.assign(stage.sunAt, { x: rig.x - Math.sin(rig.yaw) * h * 0.08, z: rig.z - Math.cos(rig.yaw) * h * 0.08, span: sunSpan(rig.dist) })
  U.uLampAt.value.set(rig.x, rig.z)
  Sight.look(stage.camera)
  ground.near(rig.x, rig.z, rig.dist / 62, time); ground.see()
  stage.mirror = ground.water
  stage.render(dt)
  acc += dt; n++
  if (acc > 0.5) { g.__stats = { fps: Math.round(n / acc), calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles }; acc = n = 0 }
  g.__ready = true
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
