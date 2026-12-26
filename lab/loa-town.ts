/**
 * The citadel on the bench, on the real ground of the game. For tools/shot.mjs through window.L, `n` = 0 day .. 1 night:
 *   L.rows(kinds, n)               every level of these kinds, a row each; without kinds: all of them
 *   L.citadel(level, n, open)      a ring of rampart with corners, a T, a crossing, a tower at each corner, the gate and the heart
 *   await L.sheet(kinds, n, o)     contact sheet: a row a kind, a column a level, each filling its frame
 *   await L.round(kind, level, n)  one building from eight sides
 *   L.mixed(n, x, z, open)         walls and gates of three levels in one line, also over hills
 *   L.ruins(n) · L.throwing(level) · L.cam(x, z, dist, pitch, yaw, lift) · L.count()
 */
import * as THREE from 'three'
import { Stage, Rig, type Lamp } from '../src/render/stage.ts'
import { U, uber, addInstanceAttr } from '../src/render/uber.ts'
import { Sight } from '../src/render/sight.ts'
import { weld } from '../src/render/weld.ts'
import { Ground, sunSpan } from '../src/loa/view/ground.ts'
import { makeLand } from '../src/loa/sim/land.ts'
import { WORK, WORK_ORDER } from '../src/loa/core/data.ts'
import type { Level, Work, WorkKind } from '../src/loa/core/types.ts'
import { PYRE, gateDoor, mayDaParts, pyreFire, ruin, wall, workModel } from '../src/loa/models/town.ts'

type Kind = Exclude<WorkKind, 'luy'>
const KINDS: Kind[] = ['loi', ...WORK_ORDER.filter((k): k is Kind => k !== 'luy')]
const G = globalThis as Record<string, unknown>
const stage = new Stage(document.getElementById('c') as HTMLCanvasElement), rig = new Rig(stage.camera)
const { land } = makeLand(1), ground = new Ground(land)
stage.scene.add(ground.mesh)
stage.setShore(ground.shoreTex, 0, 0, ground.shoreSide, ground.shoreMax)

// ---- things that stand still: one mesh a shape
type At = [x: number, y: number, z: number, yaw: number, tilt?: number]
const stood: Work[] = []
let want = new Map<THREE.BufferGeometry, At[]>(), shown: THREE.InstancedMesh[] = []
const coat = uber({ fade: false }), welded = new Map<THREE.BufferGeometry, ReturnType<typeof weld>>()
const add = (g: THREE.BufferGeometry, ...p: At) => { const l = want.get(g); l ? l.push(p) : want.set(g, [p]) }
const lamps: Lamp[] = []
function clear() { for (const m of shown) { stage.scene.remove(m); m.dispose() } shown = []; want = new Map(); lamps.length = stood.length = 0; (document.getElementById('sheet') as HTMLElement).style.display = 'none' }
function show() {
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1)
  for (const [geo, list] of want) {
    let w = welded.get(geo); if (!w) welded.set(geo, (w = weld(geo)))
    const m = new THREE.InstancedMesh(w.body, coat, list.length), a = addInstanceAttr(m)
    list.forEach(([x, y, z, yaw, tilt = 0], i) => { m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), q.setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')), one)); a.setXYZW(i, 0, i * 1.7, 0, 0) })
    m.frustumCulled = false
    const s = new THREE.BufferGeometry(); for (const k in w.shade.attributes) s.setAttribute(k, w.shade.attributes[k]); s.setIndex(w.shade.index); s.setAttribute('iA', a); m.userData.shade = s
    stage.scene.add(m); shown.push(m)
  }
  stage.lamps = lamps
  ground.works(stood, true)
}
const turn = (x: number, z: number, yaw: number, p: number[]): [number, number, number] => { const c = Math.cos(yaw), s = Math.sin(yaw); return [x + p[0] * c + p[2] * s, p[1], z - p[0] * s + p[2] * c] }
const note = (kind: WorkKind, level: number, x: number, z: number) => stood.push({ id: stood.length, kind, level, x, z, turn: 0, hp: 1, maxHp: 1, aim: 0, sinceShot: 9, age: 9, hurtT: 9, ruined: false, t: 0 } as Work)
function put(kind: Kind, level: Level, x: number, z: number, yaw = 0, o: { aim?: number; open?: number; y?: number } = {}) {
  const m = workModel(kind, level), y = o.y ?? land.y(x, z)
  add(m.base, x, y, z, yaw)
  note(kind, level, x, z)
  if (m.head) { const p = turn(x, z, yaw, m.head.pivot); add(m.head.geo, p[0], y + p[1], p[2], yaw + (o.aim ?? 0)) }
  m.lamps.forEach((l, i) => { const p = turn(x, z, yaw, l), main = kind === 'loi' && !i; lamps.push({ x: p[0], y: y + p[1], z: p[2], r: main ? 15 : 8, color: [1, 0.6, 0.26], power: main ? 0.75 : 0.5 }) })
  if (kind === 'cong') { const d = gateDoor(Math.min(3, level) as 1), q = o.open ?? 0; for (const s of [-1, 1]) { const p = turn(x, z, yaw, [s * d.span, 0, 0]); add(d.leaf, p[0], y, p[2], yaw + (s < 0 ? q : Math.PI - q)) } }
  return m
}
/** Rampart on these cells; gates count as neighbours, as they do in the game. */
function rampart(cells: [number, number][], level: 1 | 2 | 3 | ((i: number) => 1 | 2 | 3), gates: [number, number][] = [], y?: number) {
  const has = new Set([...cells, ...gates].map(c => c.join()))
  cells.forEach(([x, z], i) => {
    const w = wall(typeof level === 'function' ? level(i) : level), h = y ?? land.y(x, z)
    add(w.post, x, h, z, 0); note('luy', 1, x, z)
    for (const [dx, dz, a] of [[0, 2, 0], [2, 0, Math.PI / 2], [0, -2, Math.PI], [-2, 0, -Math.PI / 2]]) if (has.has([x + dx, z + dz].join())) add(w.arm, x, h, z, a)
  })
}
const night = (v: number) => { U.uFront.value.set(500, v, v, 0.35); stage.vignette.value = 0.2 + v * 0.32 }
const cam = (x: number, z: number, d = 62, pitch = 0.92, yaw = 0, lift = 0.8) => Object.assign(rig, { x, y: land.y(x, z) + lift, z, dist: d, pitch, yaw })

function rows(kinds: Kind[] = KINDS, n = 0, yaw = 0, aim = 0) {
  clear(); night(n)
  const H = kinds.reduce((a, k) => a + WORK[k].d * 2 + 3, 0); let z = -H / 2
  for (const k of kinds) { const N = WORK[k].cost.length, w = WORK[k].w * 2 + 2.5; z += WORK[k].d + 1.5; for (let l = 1; l <= N; l++) put(k, l as Level, (l - (N + 1) / 2) * w, z, yaw, { aim }); z += WORK[k].d + 1.5 }
  show()
}
function citadel(level: 1 | 2 | 3 = 1, n = 0, open = 0, heart: Level = (level + 1) as Level) {
  clear(); night(n)
  const c: [number, number][] = [], R = 17
  for (let x = -R; x <= R; x += 2) { c.push([x, -R]); if (Math.abs(x - 1) > 3) c.push([x, R]) }
  for (let z = -R + 2; z <= R - 2; z += 2) c.push([-R, z], [R, z])
  // a wall that branches off, and one that crosses it
  for (let x = R + 2; x <= R + 10; x += 2) c.push([x, 1]); for (const z of [-3, -1, 3, 5]) c.push([R + 6, z])
  rampart(c, level, [[-1, R], [3, R]]); put('cong', level, 1, R, 0, { open })
  put('loi', heart, 0, 0)
  for (const [k, x, z, a] of [['choiNo', -12, 12, 0.3], ['choiNo', 12, 12, -0.4], ['lan', -12, 3, 0], ['kho', -12, -5, 0], ['thieu', 12, 4, 0], ['khach', 0, -12, 0], ['mayDa', -12, -12.5, 0], ['xuong', 11.5, -4, 0], ['loRen', 11.5, -12, 0]] as [Kind, number, number, number][]) put(k, level, x, z, 0, { aim: a })
  for (let x = -7; x <= 9; x += 2) if (Math.abs(x - 1) > 3) for (const z of [21, 23]) put('chong', level, x, z)
  put('hoDau', level, 2, 24)
  show(); cam(0, 6, 62)
}
/** One rampart whose cells are of three levels, up and down the hills, gates of all levels in it, one of them turned. */
function mixed(n = 0, x0 = 0, z0 = 0, open = 0) {
  clear(); night(n)
  const c: [number, number][] = [], lv: (1 | 2 | 3)[] = [], gates: [number, number][] = []
  for (let i = 0; i < 24; i++) { const x = x0 + (i - 12) * 2 + 1, k = (Math.floor(i / 8) + 1) as 1 | 2 | 3, g = i % 8 - 3; if (g >= 0 && g < 3) { gates.push([x, z0]); if (g === 1) put('cong', k, x, z0, 0, { open }) } else { c.push([x, z0]); lv.push(k) } }
  for (let i = 1; i < 9; i++) { const z = z0 + i * 2; if (i > 2 && i < 6) { gates.push([x0 + 23, z]); if (i === 4) put('cong', 3, x0 + 23, z, Math.PI / 2, { open }) } else { c.push([x0 + 23, z]); lv.push(3) } }
  rampart(c, i => lv[i], gates); show(); cam(x0, z0, 40, 0.6, 0.2)
}
function ruins(n = 0) { clear(); night(n); (['luy', ...KINDS] as WorkKind[]).forEach((k, i) => { const x = ((i % 5) - 2) * 10.5, z = ((i / 5 | 0) - 1.5) * 10; add(ruin(k), x, land.y(x, z), z, 0) }); show(); cam(0, 0, 88) }
/** The beam of the stone thrower on its way, five moments. */
function throwing(level: 1 | 2 | 3 = 1) { clear(); night(0); const p = mayDaParts(level); for (let i = 0; i < 5; i++) { const x = (i - 2) * 6.4, y = land.y(x, 0), q = i / 4; add(workModel('mayDa', level).base, x, y, 0, 0); add(p.frame.geo, x, y + p.frame.pivot[1], 0, 0.5); const b = turn(x, 0, 0.5, p.beam.pivot); add(p.beam.geo, b[0], y + p.frame.pivot[1] + b[1], b[2], 0.5, q * p.thrown) } show(); cam(0, 0, 40, 0.5, 0, 2) }
/** The pyre with its fire grown, which the view adds. */
function burning(n = 0) { clear(); night(n); for (const l of [1, 2, 3] as const) { put('thieu', l, (l - 2) * 8, 0); add(pyreFire(), (l - 2) * 8, land.y((l - 2) * 8, 0) + PYRE[l - 1], 0, 0) } show(); cam(0, 0, 34, 0.7) }

// ---- contact sheets
let after: (() => void)[] = []
const frame = () => new Promise<void>(ok => after.push(() => after.push(ok)))
const paper = () => { const c = document.getElementById('sheet') as HTMLCanvasElement; c.width = innerWidth; c.height = innerHeight; c.style.display = 'block'; const g = c.getContext('2d')!; g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height); g.font = '12px sans-serif'; return g }
const shoot = async (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, word: string) => { await frame(); const gl = document.getElementById('c') as HTMLCanvasElement, k = Math.max(w / gl.width, h / gl.height); g.drawImage(gl, (gl.width - w / k) / 2, (gl.height - h / k) / 2, w / k, h / k, x, y, w - 2, h - 2); g.fillStyle = '#fff'; g.fillText(word, x + 6, y + 15) }
async function sheet(kinds: Kind[], n = 0, o: { yaw?: number; pitch?: number; k?: number; aim?: number; levels?: number[]; cols?: number } = {}) {
  const list = kinds.flatMap(k => (o.levels ?? WORK[k].cost.map((_, i) => i + 1)).filter(l => l <= WORK[k].cost.length).map(l => [k, l] as [Kind, Level]))
  const cols = o.cols ?? (kinds.length === 1 ? Math.min(3, list.length) : Math.max(...kinds.map(k => WORK[k].cost.length))), rows_ = Math.ceil(list.length / cols), w = innerWidth / cols | 0, h = innerHeight / rows_ | 0
  const g = paper()
  for (const [i, [k, l]] of list.entries()) {
    clear(); (document.getElementById('sheet') as HTMLElement).style.display = 'block'; night(n)
    const m = put(k, l, 0, 0, o.yaw ?? 0, { aim: o.aim, open: 0.9 }), s = Math.max(WORK[k].w * 2, m.height * 1.25, 4)
    show(); cam(0, 0, s * 2.9 * (o.k ?? 1) * Math.max(1, (h / w) * 1.2, (h / w) * 1.2), o.pitch ?? 0.6, 0, m.height * 0.42)
    await shoot(g, (i % cols) * w, (i / cols | 0) * h, w, h, `${k} ${l}`)
  }
}
async function round(kind: Kind, level: Level, n = 0, k = 1) {
  const g = paper(), w = innerWidth / 4 | 0, h = innerHeight / 2 | 0
  for (let i = 0; i < 8; i++) { clear(); (document.getElementById('sheet') as HTMLElement).style.display = 'block'; night(n); const m = put(kind, level, 0, 0, i * Math.PI / 4), s = Math.max(WORK[kind].w * 2, m.height * 1.3, 4); show(); cam(0, 0, s * 3.4 * k, i % 2 ? 0.35 : 0.75, 0, m.height * 0.42); await shoot(g, (i % 4) * w, (i >> 2) * h, w, h, i ? '' : `${kind} ${level}`) }
}
const tris = (g: THREE.BufferGeometry) => g.attributes.position.count / 3
const count = () => Object.fromEntries(KINDS.map(k => [k, WORK[k].cost.map((_, i) => { const m = workModel(k, (i + 1) as Level); return tris(m.base) + (m.head ? tris(m.head.geo) : 0) })]))
Object.assign(G, { L: { stage, rig, land, U, rows, citadel, mixed, ruins, throwing, burning, sheet, round, count, cam, night, clear, put, show, rampart } })

const size = () => stage.resize(innerWidth, innerHeight)
addEventListener('resize', size); size()
stage.lampsSeen = Sight.lit
citadel(1)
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
  const run = after; after = []; for (const f of run) f()
  acc += dt; n++
  if (acc > 0.5) { G.__stats = { fps: Math.round(n / acc), calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles }; acc = n = 0 }
  G.__ready = true
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
