/**
 * The whole picture of Loa Thành on a bench, over the real rules: a citadel with one of everything, an army before it.
 * ?seed=2 another land, ?bare the first morning with nothing built. window.L for tools/shot.mjs; L.gpu() and L.cpu() measure.
 */
import * as THREE from 'three'
import { View } from '../src/loa/view/view.ts'
import { Sim } from '../src/loa/sim/sim.ts'
import { STEP, WORK } from '../src/loa/core/data.ts'
import { HEROES, N, type FoeKind, type HeroId, type Level, type Phase, type Work, type WorkKind } from '../src/loa/core/types.ts'

const q = new URLSearchParams(location.search), g = globalThis as Record<string, unknown>
const sim = new Sim(+(q.get('seed') ?? 1)), w = sim.w, s = sim.s, t0 = performance.now()
const view = new View(document.getElementById('c') as HTMLCanvasElement, w), t1 = performance.now()
for (const _ of view.build()) { /* all at once */ }
const t2 = performance.now()

let id = 5000
const put = (kind: WorkKind, x: number, z: number, level = 1, turn = 0) => {
  const c = w.grid.cover(kind, x, z, turn)
  for (const o of s.wilds) if (o.left > 0 && Math.abs(o.x - c.x) < WORK[kind].w + 1.5 && Math.abs(o.z - c.z) < WORK[kind].d + 1.5) o.left = 0
  if (c.cells.some(k => w.grid.at[k] >= 0)) return null
  const hp = WORK[kind].hp[level - 1], b: Work = { id: id++, kind, level: level as Level, x: c.x, z: c.z, turn: turn as 0, hp, maxHp: hp, aim: Math.atan2(c.x, c.z), sinceShot: 9, age: 9, hurtT: 9, ruined: false, t: kind === 'ruong' ? 0.8 : 0 }
  s.works.push(b); w.grid.put(b)
  return b
}
/** a ring of wall with a gate to every side, and one of everything inside */
function citadel(l = 2, half = 13) {
  put('loi', 0, 0, Math.min(5, l + 2))
  for (const [x, z, t] of [[0, half, 0], [half, 0, 1], [0, -half, 2], [-half, 0, 3]] as const) put('cong', x * 2 + 1, z * 2 + 1, l, t)
  for (let i = -half; i <= half; i++) for (const [x, z] of [[i, half], [i, -half], [half, i], [-half, i]]) if (w.grid.at[(z + N / 2) * N + x + N / 2] < 0) put('luy', x * 2 + 1, z * 2 + 1, l)
  const list: [WorkKind, number, number, number?][] = [
    ['choiNo', -9, 21], ['choiNo', 11, 21], ['choiNo', 21, 11], ['choiNo', -19, 11], ['thanCo', -17, 21], ['thanCo', 19, 21], ['mayDa', 21, -9], ['mayDa', -19, -9], ['noThan', 21, 3], ['chieng', -19, 3], ['mieu', -13, -19],
    ['lan', 13, 3], ['lan', 13, -5], ['kho', -11, 3], ['khach', -12, -5], ['xuong', 5, -13], ['loRen', -5, -13], ['cho', 14, -14], ['thieu', 11, 13], ['ruong', 0, -20], ['ruong', -12, 13], ['lan', -19, -19], ['choiNo', 21, -19],
  ]
  for (const [k, x, z, t] of list) put(k, x, z, Math.min(WORK[k].cost.length, l), t ?? 0)
  for (let i = -6; i <= 6; i++) put('chong', i * 2 + 1, 33, l)
  put('hoDau', 12, 36, l); put('hoDau', -12, 36, l)
}
/** so many of the enemy, on the march from the south */
const army = (n: number, x = 0, z = 60, spread = 24) => { const mix: [FoeKind, number][] = [['bo', 0.6], ['cung', 0.16], ['khien', 0.09], ['ky', 0.1], ['phap', 0.02], ['xe', 0.015], ['nem', 0.015]]; for (const [k, p] of mix) w.army.spawn(k, Math.max(1, Math.round(n * p)), x, z, spread) }
const dead = (n: number, x = 0, z = 45, spread = 20) => { for (const [k, p] of [['xac', 0.75], ['xacKy', 0.12], ['xacGiap', 0.12], ['xacKhong', 0.004]] as [FoeKind, number][]) w.army.spawn(k, Math.max(1, Math.round(n * p)), x, z, spread) }
const bodies = (n: number, x = 0, z = 42, r = 12) => { const k: FoeKind[] = ['bo', 'bo', 'bo', 'cung', 'khien', 'ky', 'phap']; for (let i = 0; i < n; i++) { const a = i * 2.4, d = r * Math.sqrt((i + 0.5) / n); w.dead.fall(k[i % k.length], x + Math.sin(a) * d, z + Math.cos(a) * d, a * 3) } }
const join = (ids: HeroId[], x = 0, z = 12) => ids.forEach((h, i) => { const m = s.mates.find(o => o.id === h)!; m.state = 'theo'; m.order = 'giu'; m.x = m.postX = x + (i % 7 - 3) * 2.4; m.z = m.postZ = z + ((i / 7) | 0) * 2.6; m.y = w.land.y(m.x, m.z) })
const phase = (p: Phase, t = 0, length = 100) => { s.phase = p; s.t = t; s.length = length; s.left = length - t; s.marks.firstDay = 1 }

let run = true, hand = 1, js = 0, frames = 0, at: { x: number; z: number } | null = null
const L = {
  sim, w, s, view, THREE, put, citadel, army, dead, bodies, join, phase,
  made: { view: Math.round(t1 - t0), build: Math.round(t2 - t1) },
  /** the rules stand still, or run so many times as fast */
  run(v: boolean, speed = 1) { run = v; hand = speed },
  skip(sec: number) { for (let i = 0; i < sec / STEP; i++) { const h = s.works.find(b => b.kind === 'loi'); if (h) h.hp = h.maxHp; s.self.hp = s.self.maxHp; sim.step(STEP); for (const e of sim.drain()) if (i > sec / STEP - 8) view.on(e) } },
  cam(x: number, z: number, zoom = 1, turn = 0) { s.self.x = x; s.self.z = z; s.self.y = w.land.y(x, z); view.zoom = zoom; view.turn = turn; view.setShot('choi', true) },
  /** keeps the chieftain where he was put */
  pin(x: number, z: number) { at = { x, z } }, free() { at = null },
  title() { view.setShot('tua', true) },
  /** milliseconds of script a frame, over the last `ms` */
  async cpu(ms = 1500) { js = frames = 0; const a = performance.now(); await new Promise(d => setTimeout(d, ms)); return { script: +(js / frames).toFixed(2), fps: Math.round((frames / (performance.now() - a)) * 1000), calls: view.stage.renderer.info.render.calls, ktris: Math.round(view.stage.renderer.info.render.triangles / 1000), foes: s.foes.n, drawn: view.crowd.drawn } },
  /** time on the card for each pass */
  async gpu(ms = 1500) {
    const st = view.stage as unknown as Record<string, unknown>, r = view.stage.renderer, gl = r.getContext() as WebGL2RenderingContext, X = gl.getExtension('EXT_disjoint_timer_query_webgl2'), R = r.render.bind(r), open: [string, WebGLQuery][] = []
    if (!X) return 'no timer'
    let n = 0
    r.render = (scene: THREE.Object3D, cam: THREE.Camera) => {
      const t = r.getRenderTarget(), k = scene === view.stage.scene ? (t === st.rtS ? 'shadow' : t === st.rtM ? 'mirror' : 'land') : scene === view.stage.fx ? 'fx' : 'screen'
      if (k === 'shadow') n++
      const z = gl.createQuery()!; gl.beginQuery(X.TIME_ELAPSED_EXT, z); R(scene, cam); gl.endQuery(X.TIME_ELAPSED_EXT); open.push([k, z])
    }
    await new Promise(d => setTimeout(d, ms)); r.render = R; await new Promise(d => setTimeout(d, 400))
    const sum: Record<string, number> = {}; let all = 0
    for (const [k, z] of open) if (gl.getQueryParameter(z, gl.QUERY_RESULT_AVAILABLE)) { const v = gl.getQueryParameter(z, gl.QUERY_RESULT) / 1e6 / n; sum[k] = (sum[k] ?? 0) + v; all += v }
    for (const k in sum) sum[k] = +sum[k].toFixed(2)
    return { all: +all.toFixed(2), ...sum, frames: n }
  },
  heroes: HEROES,
}
g.L = L
addEventListener('resize', () => view.resize())
if (!q.has('bare')) citadel(+(q.get('level') ?? 2))
view.setShot('choi', true)
let last = performance.now(), acc = 0
const loop = (t: number) => {
  const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t
  if (run) {
    acc += dt * hand
    while (acc >= STEP) { acc -= STEP; if (at) { s.self.x = at.x; s.self.z = at.z } sim.step(STEP) }
    for (const e of sim.drain()) view.on(e)
  }
  const a = performance.now()
  view.update(run ? dt * hand : 0, dt)
  js += performance.now() - a; frames++
  g.__stats = { fps: Math.round(1 / Math.max(dt, 0.001)), calls: view.stage.renderer.info.render.calls, ktris: Math.round(view.stage.renderer.info.render.triangles / 1000), made: L.made }
  g.__ready = true
  requestAnimationFrame(loop)
}
if (q.has('warm')) await view.stage.warm()
requestAnimationFrame(loop)
