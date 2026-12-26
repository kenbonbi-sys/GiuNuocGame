/**
 * The generals on the bench, for whoever draws them: lab/loa-heroes.html?ids=caoLo,trungTrac (without ids: all that are made).
 * Sheets for tools/shot.mjs through window.L, `n` = 0 day .. 1 night everywhere:
 *   await L.review('caoLo', n)     one general large: four sides, the face, the back, eight moments of the blow
 *   await L.faces(ids, n)          portraits side by side
 *   await L.lineup(ids, n, k)      at the distance of play, enlarged k times: eight headings, then walking and striking
 *   await L.strikes(ids, n)        the blow in ten frames, one general a row
 *   L.parade(ids)                  all in a row, walking on the spot and striking now and then; L.field(ids) spread out as in play
 *   L.count()                      triangles of body and arm
 */
import { lab } from './kit.ts'
import { Batches } from '../src/view/batch.ts'
import { Sight } from '../src/render/sight.ts'
import { swingAt, type Swing } from '../src/loa/models/figure.ts'
import { HEROES, type HeroId } from '../src/loa/core/types.ts'
import type { HeroModel } from '../src/loa/models/types.ts'

// the three teams finish at different times: whatever file is there is taken
const make: Partial<Record<HeroId, () => HeroModel>> = {}
for (const k of ['A', 'B', 'C']) {
  const url = '/src/loa/models/heroes' + k + '.ts'
  try { const m = await import(/* @vite-ignore */ url); Object.assign(make, m[`heroes${k}`]) } catch (e) { console.info(`heroes${k}: ${String(e).slice(0, 200)}`) }
}
const made = new Map<HeroId, HeroModel>()
const model = (id: HeroId) => { let m = made.get(id); if (!m) made.set(id, (m = make[id]!())); return m }
const asked = new URLSearchParams(location.search).get('ids')?.split(',') as HeroId[] | undefined
const ALL = (asked ?? HEROES).filter(id => make[id])

const L = lab()
const all = new Batches<`${HeroId} ${'body' | 'arm'}`>(L.stage.scene, k => { const [a, b] = k.split(' ') as [HeroId, 'body' | 'arm']; return b === 'body' ? model(a).body.geo : model(a).arm.geo }, 0)

interface One { id: HeroId; x: number; y: number; z: number; yaw: number; walk: boolean; go: number; /** 0..1 of the blow, or -1; `auto` strikes by itself every so many seconds */ hit: number; auto: number; t: number; hot: number }
let men: One[] = []
const put = (id: HeroId, x: number, z: number, yaw = 0, o: Partial<One> = {}) => { men.push({ id, x, z, y: L.ground(x, z), yaw, walk: true, go: 0, hit: -1, auto: 0, t: men.length * 0.37, hot: 0, ...o }) }

// a clock that can be stopped and stepped, so that motion can be judged frame by frame
let frozen = false, owed = 0, after: (() => void)[] = []
const sw: Swing = { x: 0, y: 0, z: 0, push: 0 }
const draw = L.stage.render.bind(L.stage)
L.stage.render = dt => {
  const d = frozen ? owed : dt
  owed = 0
  Sight.look(L.stage.camera)
  all.begin()
  for (const m of men) {
    m.t += d
    if (m.go) { m.x += Math.sin(m.yaw) * m.go * d; m.z += Math.cos(m.yaw) * m.go * d; if (Math.hypot(m.x, m.z) > 30) { m.x = -m.x; m.z = -m.z }; m.y = L.ground(m.x, m.z) }
    const h = model(m.id), pace = m.walk ? h.body.pace : 0.0001, c = Math.cos(m.yaw), s = Math.sin(m.yaw)
    swingAt(h.swing, m.auto ? (m.t % m.auto) / 0.45 : m.hit, sw)
    all.get(`${m.id} body`).push(m.x, m.y, m.z, m.yaw, 1, 1, 1, m.hot, 0, pace)
    const [px, py, pz] = h.arm.pivot, z = pz + sw.push
    all.get(`${m.id} arm`).push(m.x + px * c + z * s, m.y + py, m.z - px * s + z * c, m.yaw + sw.y, 1, 1, 1, m.hot, 0, pace, 0, sw.x, sw.z)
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
  g.font = '12px sans-serif'
  return g
}
const shoot = (g: CanvasRenderingContext2D, w: number, h: number, x: number, y: number, k = 1, dt = 0, word = '') => step(dt, () => {
  const gl = document.getElementById('c') as HTMLCanvasElement
  g.drawImage(gl, (gl.width - w / k) / 2, (gl.height - h / k) / 2, w / k, h / k, x, y, w - 2, h - 2)
  if (word) { g.fillStyle = '#fff'; g.fillText(word, x + 5, y + 14) }
})
function clear() { men = []; frozen = false; (document.getElementById('sheet') as HTMLElement).style.display = 'none' }

/** the flat middle of the island */
const X = -18.7, Z = 13.1
async function review(id: HeroId, n = 0) {
  clear(); L.night(n)
  const g = paper(), y = L.ground(X, Z), W = innerWidth / 4 | 0, H = innerHeight * 0.44 | 0
  for (const [i, yaw] of [0.45, Math.PI / 2, Math.PI + 0.5, -1.2].entries()) { men = []; put(id, X, Z, yaw); L.cam(X, y + 1.15, Z, 11, 0.42); await shoot(g, W, H, i * W, 0, 1, 0.13, i ? '' : id) }
  // the face, then three quarters from above
  const S = innerHeight * 0.31 | 0
  for (const [i, [yaw, pitch, at, dist]] of ([[0.3, 0.1, 1.45, 5.2], [-0.5, 0.3, 1.35, 6], [0.6, 0.92, 1.1, 9], [2.6, 0.7, 1.1, 9]] as const).entries()) { men = []; put(id, X, Z, yaw, { walk: false }); L.cam(X, y + at, Z, dist, pitch); await shoot(g, W, S, i * W, H, 1, 0.01) }
  const w = innerWidth / 8 | 0, h = innerHeight - H - S
  for (let i = 0; i < 8; i++) { men = []; put(id, X, Z, 0.9, { walk: false, hit: (i + 0.4) / 9 }); L.cam(X, y + 1.2, Z, 22, 0.35); await shoot(g, w, h, i * w, H + S, 1, 0.01) }
}
async function faces(ids: HeroId[] = ALL, n = 0, yaw = 0.35, pitch = 0.12) {
  clear(); L.night(n)
  const g = paper(), y = L.ground(X, Z), cols = Math.ceil(Math.sqrt(ids.length * 1.6)), rows = Math.ceil(ids.length / cols), w = innerWidth / cols | 0, h = innerHeight / rows | 0
  for (const [i, id] of ids.entries()) { men = []; put(id, X, Z, yaw, { walk: false }); L.cam(X, y + 1.42, Z, 5.2 * innerHeight / 720 * 330 / Math.min(h, w * 1.1), pitch); await shoot(g, w, h, (i % cols) * w, (i / cols | 0) * h, 1, 0.01, id) }
}
/** Every general at true distance, enlarged k times: a row each, eight headings, then two of the blow. */
async function lineup(ids: HeroId[] = ALL, n = 0, k = 2, w = 128, h = 100) {
  clear(); L.night(n)
  const g = paper(), y = L.ground(X, Z)
  for (const [r, id] of ids.entries()) for (let i = 0; i < 10; i++) {
    men = []; put(id, X, Z, i > 7 ? 0.7 : i * Math.PI / 4, { hit: i > 7 ? [0.22, 0.42][i - 8] : -1 })
    L.cam(X, y + 1, Z)
    await shoot(g, w, h, i * w, r * h, k, 0.09, i ? '' : id)
  }
}
async function strikes(ids: HeroId[] = ALL, n = 0, w = 128, h = 120, yaw = 1.2) {
  clear(); L.night(n)
  const g = paper(), y = L.ground(X, Z)
  for (const [r, id] of ids.entries()) for (let i = 0; i < 10; i++) { men = []; put(id, X, Z, yaw, { walk: false, hit: i / 10 }); L.cam(X, y + 1.2, Z, 22, 0.4); await shoot(g, w, h, i * w, r * h, 1, 0.01, i ? '' : id) }
}
function parade(ids: HeroId[] = ALL, yaw = 0, auto = 2.2, gap = 2.6) {
  clear()
  ids.forEach((id, i) => put(id, X + (i - (ids.length - 1) / 2) * gap, Z, yaw, { auto }))
}
/** Spread over the island as in play, some walking, all striking. */
function field(ids: HeroId[] = ALL, copies = 1) {
  clear()
  for (let c = 0; c < copies; c++) ids.forEach((id, i) => { const a = i * 2.4 + c, d = 4 + 2.6 * Math.sqrt(i + c * ids.length) * 1.6; put(id, Math.sin(a) * d, Math.cos(a) * d + 6, a * 1.3, { go: i % 2 ? 2.5 : 0, walk: i % 2 === 1, auto: 1.3 + i * 0.1 }) })
}
const count = () => Object.fromEntries(ALL.map(id => { const m = model(id), b = m.body.geo.attributes.position.count / 3, a = m.arm.geo.attributes.position.count / 3; return [id, { body: b, arm: a, all: a + b, high: +m.body.height.toFixed(2), swing: m.swing, muzzle: m.muzzle?.map(v => +v.toFixed(2)) }] }))

Object.assign(L, { review, faces, lineup, strikes, parade, field, clear, count, step, model, ids: ALL, freeze: (v = true) => { frozen = v }, at: () => men })
parade()
L.cam(X, L.ground(X, Z) + 1.2, Z, 26, 0.5)
