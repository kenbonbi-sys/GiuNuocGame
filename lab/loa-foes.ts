/**
 * The invaders and their dead on the bench: a parade of each, near, far and fallen, contact sheets from every side, and a
 * crowd of 1500 under the camera of the game. Everything is driven from tools/shot.mjs through window.L.
 */
import { lab } from './kit.ts'
import { Batches } from '../src/view/batch.ts'
import { Sight } from '../src/render/sight.ts'
import { Rng } from '../src/core/math.ts'
import { foeModel } from '../src/loa/models/foes.ts'
import { FOE } from '../src/loa/core/data.ts'
import type { BossKind, FoeKind } from '../src/loa/core/types.ts'

type Kind = Exclude<FoeKind, BossKind>
type Lod = 'geo' | 'far' | 'fallen'
const LIVING: Kind[] = ['bo', 'cung', 'ky', 'khien', 'xe', 'nem', 'phap'], DEAD: Kind[] = ['xac', 'xacKy', 'xacGiap', 'xacKhong'], BEAST: Kind[] = ['soi', 'heo', 'ho', 'casau'], KINDS = [...LIVING, ...DEAD]
const L = lab()
const all = new Batches<`${Kind} ${Lod}`>(L.stage.scene, k => { const [a, b] = k.split(' ') as [Kind, Lod]; return foeModel(a)[b] }, 1)

interface One { k: Kind; lod: Lod; x: number; y: number; z: number; yaw: number; pace: number; seed: number; go: number }
let men: One[] = [], from = 0
const put = (k: Kind, lod: Lod, x: number, z: number, yaw = 0, o: Partial<One> = {}) => { men.push({ k, lod, x, z, y: L.ground(x, z), yaw, pace: lod === 'fallen' ? 0 : foeModel(k).pace, seed: men.length * 1.7, go: 0, ...o }) }

// a clock that can be stopped and stepped, so that motion can be judged frame by frame
let frozen = false, owed = 0, after: (() => void)[] = []
const draw = L.stage.render.bind(L.stage)
L.stage.render = dt => {
  const d = frozen ? owed : dt
  owed = 0
  Sight.look(L.stage.camera)
  all.begin()
  for (const m of men) {
    if (m.go) { m.x += Math.sin(m.yaw) * m.go * d; m.z += Math.cos(m.yaw) * m.go * d; if (Math.hypot(m.x, m.z) > 34) { m.x = -m.x; m.z = -m.z }; m.y = L.ground(m.x, m.z) }
    const lod = m.lod === 'geo' && from && Math.hypot(m.x - L.rig.x, m.z - L.rig.z) > from ? 'far' : m.lod
    all.get(`${m.k} ${lod}`).push(m.x, m.y, m.z, m.yaw, 1, 1, 1, 0, m.seed, m.pace || 0.0001)
  }
  all.end()
  draw(d)
  const run = after
  after = []
  for (const f of run) f()
}
const step = (dt: number, then?: () => void) => new Promise<void>(ok => { frozen = true; owed += dt; after.push(() => { then?.(); ok() }) })
const paper = () => {
  const c = document.getElementById('sheet') as HTMLCanvasElement
  c.width = innerWidth; c.height = innerHeight; c.style.display = 'block'
  const g = c.getContext('2d')!
  g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height)
  return g
}
const shoot = (g: CanvasRenderingContext2D, w: number, h: number, x: number, y: number, k = 1, dt = 0) => step(dt, () => {
  const gl = document.getElementById('c') as HTMLCanvasElement
  g.drawImage(gl, (gl.width - w / k) / 2, (gl.height - h / k) / 2, w / k, h / k, x, y, w - 2, h - 2)
})
function clear() { men = []; from = 0; frozen = false; (document.getElementById('sheet') as HTMLElement).style.display = 'none' }

const X = -18.7, Z = 13.1
/** Every kind in a row: whole, light, fallen, one behind the other. */
function parade(kinds: Kind[] = KINDS, yaw = 0, walk = true) {
  clear()
  const wide = (k: Kind) => (k === 'xe' || k === 'nem' ? 4 : k === 'xacKhong' ? 5.5 : BEAST.includes(k) ? 3.6 : k.endsWith('ky') || k === 'xacKy' ? 3.4 : 2.2)
  let x = -kinds.reduce((a, k) => a + wide(k), 0) / 2
  for (const k of kinds) {
    x += wide(k) / 2
    ;(['geo', 'far', 'fallen'] as const).forEach((lod, i) => put(k, lod, x, 5.5 - i * 5.5, yaw, { y: 6.5, pace: walk && lod !== 'fallen' ? foeModel(k).pace : 0 }))
    x += wide(k) / 2
  }
}
/** One kind from four sides, in two moments of its step, then the light and the fallen one; then at the distance of play, twice as large. */
async function review(k: Kind, n = 0, d = 12, lift = 0.95) {
  clear()
  L.night(n)
  const g = paper(), y = L.ground(X, Z), YAW = [0, Math.PI / 2, Math.PI, 0.7]
  for (const [r, lod] of (['geo', 'far', 'fallen'] as const).entries()) for (let i = 0; i < 4; i++) {
    men = []; put(k, lod, X, Z, YAW[i], { seed: 0 })
    L.cam(X, y + (lod === 'fallen' ? 0.2 : lift), Z, d, lod === 'fallen' ? 0.8 : 0.5)
    await shoot(g, 320, 240, i * 320, r * 240, 1, 0.17)
  }
}
/** Every kind at true distance, enlarged k times: a row each, near and far by turns, eight headings, walking. */
async function lineup(kinds: Kind[] = KINDS, n = 0, k = 2, w = 128, h = 100) {
  clear()
  L.night(n)
  const g = paper(), y = L.ground(X, Z)
  for (const [r, kind] of kinds.entries()) for (let i = 0; i < 10; i++) {
    men = []; put(kind, i > 8 ? 'fallen' : i % 2 ? 'far' : 'geo', X, Z, (i >> 1) * Math.PI / 2 + 0.3, { seed: 0 })
    L.cam(X, y + 0.8, Z)
    await shoot(g, w, h, i * w, r * h, k, 0.09)
  }
}
/** One step in eight frames, seen from the side. */
async function steps(kinds: Kind[], n = 0, d = 14, w = 160, h = 180) {
  clear()
  L.night(n)
  const g = paper(), y = L.ground(X, Z)
  for (const [r, kind] of kinds.entries()) for (let i = 0; i < 8; i++) {
    men = []; put(kind, 'geo', X, Z, Math.PI / 2, { seed: 0 })
    L.cam(X, y + 1, Z, d, 0.25)
    await shoot(g, w, h, i * w, r * h, 1, Math.PI / 4 / foeModel(kind).pace)
  }
}
/** The army on the march, or the night after it. */
function crowd(count = 1500, dead = false, near = 18, still = false) {
  clear()
  from = near
  const r = new Rng(5), share: [Kind, number][] = dead ? [['xac', 0.74], ['xacKy', 0.11], ['xacGiap', 0.145], ['xacKhong', 0.005]] : [['bo', 0.55], ['cung', 0.2], ['ky', 0.11], ['khien', 0.1], ['xe', 0.01], ['nem', 0.01], ['phap', 0.02]]
  for (let i = 0; i < count; i++) {
    let q = r.next(), k: Kind = share[0][0]
    for (const [a, p] of share) { if (q < p) { k = a; break } q -= p }
    const a = r.range(0, Math.PI * 2), d = 33 * Math.sqrt(r.next()), x = Math.sin(a) * d, z = Math.cos(a) * d
    put(k, 'geo', x, z, 0.5 + r.range(-0.3, 0.3), { go: still ? 0 : FOE[k].speed, seed: r.next() * 60 })
  }
}
/** The field in the afternoon. */
function field(count = 300) {
  clear()
  const r = new Rng(9), from: Kind[] = ['bo', 'bo', 'bo', 'bo', 'cung', 'cung', 'ky', 'khien', 'phap']
  for (let i = 0; i < count; i++) { const a = r.range(0, Math.PI * 2), d = 28 * Math.sqrt(r.next()); put(from[i % 9], 'fallen', Math.sin(a) * d, Math.cos(a) * d, r.range(0, Math.PI * 2)) }
  put('xe', 'fallen', X + 5, Z - 4, 0.6); put('nem', 'fallen', X - 5, Z + 3, 2)
}
const count = () => Object.fromEntries(KINDS.map(k => [k, (['geo', 'far', 'fallen'] as const).map(l => foeModel(k)[l].attributes.position.count / 3)]))

Object.assign(L, { parade, review, lineup, steps, crowd, field, clear, count, freeze: (v = true) => { frozen = v }, step, at: () => men })
parade()
L.cam(0, 7, 0, 40, 0.6)
