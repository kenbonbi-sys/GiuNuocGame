/** The ground of Loa Thành on a bench: ?seed=3 another land, ?old the drum island instead, to compare what they cost. window.L for tools/shot.mjs. */
import * as THREE from 'three'
import { Stage, Rig } from '../src/render/stage.ts'
import { U, uber, addInstanceAttr } from '../src/render/uber.ts'
import { Sight } from '../src/render/sight.ts'
import { Geo } from '../src/render/geo.ts'
import { weld } from '../src/render/weld.ts'
import { Rng } from '../src/core/math.ts'
import { Ground, sunSpan } from '../src/loa/view/ground.ts'
import { makeLand } from '../src/loa/sim/land.ts'
import { WORK } from '../src/loa/core/data.ts'
import { CELL, HALF, N, type Plan, type Work, type WorkKind } from '../src/loa/core/types.ts'

const q = new URLSearchParams(location.search), g = globalThis as Record<string, unknown>
const stage = new Stage(document.getElementById('c') as HTMLCanvasElement), rig = new Rig(stage.camera)
const t0 = performance.now(), { land, wilds } = makeLand(+(q.get('seed') ?? 1)), t1 = performance.now(), ground = new Ground(land), t2 = performance.now()
stage.scene.add(ground.mesh)
stage.setShore(ground.shoreTex, 0, 0, ground.shoreSide, ground.shoreMax)

// ---- stand-ins for what others make: only here to judge scale, contact and shade
const man = new Geo().cyl(0.22, 0.34, 1.1, 8, 'cham').ball(0.36, 1, 'daNguoi', { p: [0, 1.42, 0], flat: false }).cone(0.5, 0.3, 10, 'rom', { p: [0, 1.62, 0] }).build()
const house = new Geo().box(5, 1.8, 5, 'go', { p: [0, 0.9, 0] }).cone(4.4, 2.4, 4, 'rom', { p: [0, 1.8, 0], r: [0, Math.PI / 4, 0] }).build()
const wall = new Geo().box(2, 2.4, 1.2, 'tre', { p: [0, 1.2, 0] }).build()
const tree = new Geo().cyl(0.18, 0.3, 3, 6, 'go').ball(1.7, 1, 'la', { p: [0, 3.9, 0], s: [1, 0.8, 1] }).build()
const put = (geo: THREE.BufferGeometry, at: [number, number, number?][], s = 1) => {
  const w = weld(geo), m = new THREE.InstancedMesh(w.body, uber({ fade: false }), Math.max(1, at.length)), a = addInstanceAttr(m), M = new THREE.Matrix4()
  at.forEach(([x, z, yaw = 0], i) => { m.setMatrixAt(i, M.makeRotationY(yaw).scale(new THREE.Vector3(s, s, s)).setPosition(x, land.y(x, z), z)); a.setXYZW(i, 0, i, 0, 0) })
  m.count = at.length; m.frustumCulled = false
  const shade = new THREE.BufferGeometry(); for (const k in w.shade.attributes) shade.setAttribute(k, w.shade.attributes[k]); shade.setIndex(w.shade.index); shade.setAttribute('iA', a); m.userData.shade = shade
  stage.scene.add(m)
  return m
}
put(man, [[0, 7], [1.6, 6.4, 1], [-2, 8, 2]])
const trees = put(tree, wilds.filter(w => w.kind === 'cay' || w.kind === 'lim').map(w => [w.x, w.z, w.yaw]))
trees.visible = q.has('trees')

let id = 0
const work = (kind: WorkKind, x: number, z: number, level = 1, turn = 0) => ({ id: id++, kind, level, x, z, turn, hp: 1, maxHp: 1, aim: 0, sinceShot: 9, age: 9, hurtT: 9, ruined: false, t: 0 }) as Work
const shown: THREE.Object3D[] = []
const L = {
  stage, rig, ground, land, U, THREE, wilds, WORK,
  made: { land: +(t1 - t0).toFixed(0), ground: +(t2 - t1).toFixed(0) },
  night(v: number, storm = 0) { U.uFront.value.set(500, v, v, 0.35); stage.vignette.value = 0.2 + v * 0.32; stage.storm.value = storm },
  dusk(v: number) { stage.dusk.value = v },
  cam(x: number, z: number, d = 62, pitch = 0.92, yaw = 0, y = land.y(x, z) + 0.8) { Object.assign(rig, { x, y, z, dist: d, pitch, yaw }) },
  /** the first place of a kind, seen from the heart outward */
  find(b: string, from = 0) { let best = 1e9, out = [0, 0]; for (let cz = 0; cz < N; cz++) for (let cx = 0; cx < N; cx++) { const x = (cx + 0.5) * CELL - HALF, z = (cz + 0.5) * CELL - HALF, r = Math.hypot(x, z); if (r > from && r < best && [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].every(o => land.biomeAt(x + o[0], z + o[1]) === b)) { best = r; out = [x, z] } } return out },
  at(b: string, d = 62, pitch = 0.92, from = 0) { const p = L.find(b, from); L.cam(p[0], p[1], d, pitch); return p },
  town(snap = true) {
    const list = [work('loi', 0, 0, 2), work('lan', 17, 5), work('lan', 21, -7), work('kho', -16, 7), work('thieu', -11, 19), work('choiNo', 25, 17), work('choiNo', -26, -5), work('ruong', 10, -20), work('ruong', 20, -21), work('khach', -14, -15), work('cong', 1, 31)]
    const walls: [number, number, number?][] = []
    for (let x = -27; x <= 29; x += 2) if (x < -2 || x > 4) { list.push(work('luy', x, 31)); walls.push([x, 31]) }
    ground.works(list, snap)
    for (const o of shown) stage.scene.remove(o)
    shown.length = 0
    shown.push(put(house, list.filter(w => ['lan', 'kho', 'khach', 'choiNo', 'thieu'].includes(w.kind)).map(w => [w.x, w.z])), put(wall, walls))
    return list
  },
  plan(kind: WorkKind, x: number, z: number, ok = true) {
    const i = WORK[kind], cells: number[] = [], sx = i.w & 1 ? Math.floor(x / 2) * 2 + 1 : Math.round(x / 2) * 2, sz = i.d & 1 ? Math.floor(z / 2) * 2 + 1 : Math.round(z / 2) * 2
    for (let b = 0; b < i.d; b++) for (let a = 0; a < i.w; a++) cells.push(Math.floor((sz - i.d + 1 + b * 2 + HALF) / 2) * N + Math.floor((sx - i.w + 1 + a * 2 + HALF) / 2))
    ground.plan({ kind, turn: 0, x: sx, z: sz, ok, from: null, n: 1 } as Plan, cells)
  },
  /** n small soldiers walking about, to weigh the shadow pass */
  crowd(n: number) { const rng = new Rng(4), m = put(man, Array.from({ length: n }, () => [rng.range(-28, 28), rng.range(-24, 24), rng.range(0, 6)])); return m },
}
g.L = L
/** time on the card of each pass, as tools/gpu.mjs measures it */
g.gpu = async (ms = 1500) => {
  const r = stage.renderer, gl = r.getContext() as WebGL2RenderingContext, X = gl.getExtension('EXT_disjoint_timer_query_webgl2'), R = r.render.bind(r), sum: Record<string, number> = {}, open: [string, WebGLQuery][] = [], st = stage as unknown as Record<string, unknown>
  if (!X) return 'no timer'
  let frames = 0; const calls = r.info
  r.render = (scene: THREE.Object3D, cam: THREE.Camera) => {
    const t = r.getRenderTarget(), k = scene === stage.scene ? (t === st.rtS ? 'shadow' : t === st.rtM ? 'mirror' : 'land') : scene === stage.fx ? 'fx' : (scene as THREE.Mesh).material === (stage as unknown as { mMerge: unknown }).mMerge ? 'merge' : ((scene as THREE.Mesh).material as THREE.ShaderMaterial).uniforms === (stage as unknown as { mComp: THREE.ShaderMaterial }).mComp.uniforms ? 'composite' : 'other'
    if (k === 'shadow') frames++
    const id_ = gl.createQuery()!; gl.beginQuery(X.TIME_ELAPSED_EXT, id_); R(scene, cam); gl.endQuery(X.TIME_ELAPSED_EXT); open.push([k, id_])
  }
  await new Promise(d => setTimeout(d, ms)); r.render = R
  // the card lags behind when nothing holds the frames back: ask until it has answered for most of them
  const f = frames, seen: Record<string, number> = {}, asked: Record<string, number> = {}
  for (const [k] of open) asked[k] = (asked[k] ?? 0) + 1
  for (let i = 0; i < 40 && !gl.getQueryParameter(open[open.length - 1][1], gl.QUERY_RESULT_AVAILABLE); i++) await new Promise(d => setTimeout(d, 50))
  for (const [k, id_] of open) if (gl.getQueryParameter(id_, gl.QUERY_RESULT_AVAILABLE)) { sum[k] = (sum[k] ?? 0) + gl.getQueryParameter(id_, gl.QUERY_RESULT) / 1e6; seen[k] = (seen[k] ?? 0) + 1 }
  const out: Record<string, number> = { frames: f, calls: calls.render.calls, ktris: Math.round(calls.render.triangles / 1000) }
  for (const k in sum) out[k] = +((sum[k] / seen[k]) * (asked[k] / f)).toFixed(3)
  return out
}

const size = () => stage.resize(innerWidth, innerHeight)
addEventListener('resize', size); size()
L.cam(0, 4)
stage.lamps = [{ x: 0, y: 4, z: 1, r: 15, color: [1, 0.6, 0.25], power: 0.7 }, { x: 17, y: 3.4, z: 9, r: 8, color: [1, 0.66, 0.34], power: 0.55 }]
stage.lampsSeen = Sight.lit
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
  if (acc > 0.5) { g.__stats = { fps: Math.round(n / acc), calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles, water: ground.water, made: L.made }; acc = n = 0 }
  g.__ready = true
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
