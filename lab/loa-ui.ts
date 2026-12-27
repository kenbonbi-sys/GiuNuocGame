/**
 * The interface of Loa Thành over the real land, fed by a mock host. The rules are real (commands work, refusals are
 * honest) but time stands still unless L.live is set, so every situation can be looked at for as long as needed.
 *
 *   L.go('dau')                      the first morning, bare hands           L.go('nhom')   enough for the fire
 *   L.go('sang', { n, heart, tab })  a morning of day n                      L.go('dat', { kind, line, ok })  something is being placed
 *   L.go('nha', { kind, level, hurt, ruined })  the board of a building      L.go('noi', { hero, state, done })  the talk
 *   L.go('giac', { n, foes, boss })  the invasion      L.go('chieu')   dusk      L.go('dem', { big, quiet })   night
 *   L.go('rangDong')                 the dawn board
 *   L.show('mo' | 'dung' | 'cay' | 'tuong' | 'sach' | 'thang' | 'thua')  the screens; L.s is the state, L.host the host, L.sim the rules
 *   L.say(event), L.hint({...} | null), L.touch(true), L.dress(0..1) paper to lacquer, L.dusk(to, seconds) the real sweep, L.live = true
 *   L.icons() every icon side by side
 */
import * as THREE from 'three'
import { Rig, Stage } from '../src/render/stage.ts'
import { Sight } from '../src/render/sight.ts'
import { U, addInstanceAttr, uber } from '../src/render/uber.ts'
import { Rng, clamp, smooth } from '../src/core/math.ts'
import { Ground, sunSpan } from '../src/loa/view/ground.ts'
import { workModel } from '../src/loa/models/town.ts'
import { wildModel } from '../src/loa/models/wild.ts'
import { foeModel } from '../src/loa/models/foes.ts'
import { heroModel } from '../src/loa/models/heroes.ts'
import { Sim } from '../src/loa/sim/sim.ts'
import { WORK, WORK_ORDER } from '../src/loa/core/data.ts'
import { HERO } from '../src/loa/core/heroes.ts'
import { SELF_TREE } from '../src/loa/core/self.ts'
import { FOES, isBoss, type Ev, type FoeKind, type HeroId, type Hint, type Host, type Level, type Near, type Phase, type Plan, type Screen, type Settings, type Work, type WorkKind } from '../src/loa/core/types.ts'
import { LoaUi } from '../src/loa/ui/index.ts'
import { ICONS, icon } from '../src/loa/ui/icons.ts'

/** Models some of which are still being made: whatever fails is simply left out. */
const attempt = <T>(f: () => T): T | null => { try { return f() } catch { return null } }

const stage = new Stage(document.getElementById('c') as HTMLCanvasElement), rig = new Rig(stage.camera)
const settings: Settings = { music: 0.7, sfx: 0.85, quality: 'auto', shake: true, fps: false }
let sim = new Sim(7), night = 0, now: Screen = 'mo', live = false, save: { day: number } | null = null
let opened = -1, talking: HeroId | null = null, plan: Plan | null = null, near: Near | null | undefined, touch = matchMedia('(pointer: coarse)').matches

const v3 = new THREE.Vector3(), out = { x: 0, y: 0, on: false }
const host: Host = {
  get s() { return sim.s }, get cmd() { return sim }, get w() { return sim.w },
  settings,
  applySettings() { L.settings = { ...settings } },
  get screen() { return now }, set screen(s) { now = s },
  show,
  start() { go('dau') },
  saved: () => save, worlds: { turn: 0, net: false, note: '', look() {}, join() {}, all: () => [], story: () => save, make() { go('dau') }, enter() { go('sang', { n: 3 }) }, drop() {}, here: () => null },
  resume() { go('sang', { n: save?.day ?? 3 }) },
  retry() { go('sang', { n: sim.s.day }) },
  goEndless() { sim.w.days.goEndless(); show('choi') },
  toTitle() { show('mo') },
  room: () => ({ state: 'khong', guest: false, link: '', why: '', turn: 0, able: true, invited: false }), invite() {}, enter() {}, leave() {},
  plan: () => plan,
  choose(k) { plan = k ? { kind: k, turn: 0, x: 11, z: 13, ok: true, from: null, n: 1 } : null; if (k) opened = -1 },
  turn() { if (plan) plan.turn = ((plan.turn + 1) % 4) as 0 | 1 | 2 | 3 },
  place() { if (plan) { if (WORK[plan.kind].line) sim.line(plan.kind, plan.from?.x ?? plan.x, plan.from?.z ?? plan.z, plan.x, plan.z); else if (sim.build(plan.kind, plan.x, plan.z, plan.turn)) plan = null; tell(); dress() } },
  opened: () => opened,
  open(id) { opened = id; if (id >= 0) { talking = null; plan = null } },
  talking: () => talking,
  talk(h) { talking = h; if (h) { opened = -1; plan = null } },
  near: () => (near !== undefined ? near : sim.near()),
  use() { const n = host.near(); if (!n) return; if (n.kind === 'tuong' && n.hero) { if (sim.s.mates.find(m => m.id === n.hero)!.state === 'xa') sim.w.band.talk(n.hero); host.talk(n.hero) } else if (n.kind === 'nha') host.open(n.id); else sim.use(); tell() },
  dash() { sim.dash(0, 1) },
  stick(x, y) { L.stick = [+x.toFixed(2), +y.toFixed(2)] },
  fire(on) { L.fire = on },
  skill(key, ph, dx, dy) { L.lastSkill = [key, ph, Math.round(dx), Math.round(dy)]; if (ph === 'up') sim.cast(key, sim.s.self.x, sim.s.self.z + 6) },
  night: () => night,
  fps: 60,
  get touch() { return touch },
  project(x, y, z) {
    const v = v3.set(x, y, z).project(stage.camera), front = v.z < 1, sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (0.5 - v.y * 0.5) * innerHeight
    out.x = front ? sx : innerWidth - sx; out.y = front ? sy : innerHeight - sy; out.on = front && Math.abs(v.x) < 1 && Math.abs(v.y) < 1
    return { ...out }
  },
}
const taps: string[] = []
const ui = new LoaUi(document.getElementById('ui')!, host, k => { taps.push(k); if (taps.length > 40) taps.shift() })

// ---- the picture behind

let ground: Ground | null = null, seed = -1
let props: THREE.Object3D[] = []
const M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), qt = new THREE.Quaternion(), p3 = new THREE.Vector3()
const geos = new Map<string, THREE.BufferGeometry | null>()
const geo = (k: string, f: () => THREE.BufferGeometry) => { if (!geos.has(k)) geos.set(k, attempt(f)); return geos.get(k)! }
function put(g: THREE.BufferGeometry | null, list: { x: number; y: number; z: number; yaw: number }[]) {
  if (!g || !list.length) return
  // models are shared, and each lot brings its own list of places
  g = g.clone()
  const m = new THREE.InstancedMesh(g, uber(), list.length), a = addInstanceAttr(m)
  list.forEach((p, i) => { m.setMatrixAt(i, M.compose(p3.set(p.x, p.y, p.z), qt.setFromAxisAngle(up, p.yaw), one)); a.setXYZW(i, 0, i * 1.7, 0, 0) })
  m.frustumCulled = false
  stage.scene.add(m); props.push(m)
}
function dress() {
  const { s, w } = sim
  if (seed !== s.seed || !ground) {
    if (ground) stage.scene.remove(ground.mesh)
    seed = s.seed; ground = new Ground(w.land)
    stage.scene.add(ground.mesh)
    stage.setShore(ground.shoreTex, 0, 0, ground.shoreSide, ground.shoreMax)
  }
  for (const p of props) stage.scene.remove(p)
  props = []
  ground.works(s.works, true)
  const at = <T extends { x: number; z: number }>(o: T, yaw: number) => ({ x: o.x, y: w.land.y(o.x, o.z), z: o.z, yaw })
  const by = <T>(list: T[], key: (o: T) => string) => { const m = new Map<string, T[]>(); for (const o of list) { const k = key(o); m.get(k)?.push(o) ?? m.set(k, [o]) } return m }
  for (const [k, l] of by(s.works.filter(b => !b.ruined), b => `${b.kind}|${b.level}`)) {
    const [kind, lv] = k.split('|') as [WorkKind, string], m = attempt(() => workModel(kind as never, +lv as Level))
    if (!m) { if (kind === 'luy') put(geo(k, () => wildModel('tre', 0)), []); continue }
    put(m.base, l.map(b => at(b, b.turn * Math.PI / 2)))
    if (m.head) { const [px, py, pz] = m.head.pivot ?? [0, 0, 0]; put(m.head.geo, l.map(b => { const q = at(b, b.aim); q.x += px; q.y += py; q.z += pz; return q })) }
  }
  const mx = s.self.x, mz = s.self.z
  for (const [k, l] of by(s.wilds.filter(q => q.left > 0 && Math.hypot(q.x - mx, q.z - mz) < 60), q => `${q.kind}|${q.variant}`)) { const [kind, v] = k.split('|'); put(geo('w' + k, () => wildModel(kind as never, +v as 0)), l.map(q => at(q, q.yaw))) }
  const f = s.foes, foes: { k: FoeKind; x: number; z: number; face: number }[] = []
  for (let i = 0; i < f.n; i++) foes.push({ k: FOES[f.kind[i]], x: f.x[i], z: f.z[i], face: f.face[i] })
  for (const [k, l] of by(foes, q => q.k)) put(geo('f' + k, () => foeModel((isBoss(k as FoeKind) ? 'khien' : k) as never).geo), l.map(q => at(q, q.face)))
  for (const [k, l] of by(s.bodies.filter(b => !b.by), b => b.kind)) put(geo('b' + k, () => foeModel(k as never).fallen), l.map(b => at(b, b.face)))
  for (const m of s.mates) if (Math.hypot(m.x - mx, m.z - mz) < 60) { const h = attempt(() => heroModel(m.id)); if (h) { put(h.body.geo, [at(m, m.face)]) } }
  const me = attempt(() => heroModel('leHoan')); if (me) put(me.body.geo, [at(s.self, s.self.face)])
}
function look() {
  stage.resize(innerWidth, innerHeight)
  const s = sim.s.self
  Object.assign(rig, { x: s.x, y: sim.w.land.y(s.x, s.z) + 0.8, z: s.z, dist: 62, pitch: 0.92, yaw: 0, fov: 30 })
}
function wear(v: number) { night = v; U.uFront.value.set(500, v, v, 0.35); stage.vignette.value = 0.2 + v * 0.35 }
function refresh() { dress(); look() }
function show(s: Screen) { now = s; ui.screen(s) }
/** what happened goes to the interface */
function tell() { for (const e of sim.drain()) ui.on(e) }

// ---- situations

interface Opts {
  n?: number; heart?: number; left?: number; stock?: Partial<Record<string, number>>; x?: number; z?: number; hp?: number; mates?: HeroId[]; points?: number; level?: number; learnt?: number
  kind?: WorkKind; line?: number; ok?: boolean; lv?: number; hurt?: number; ruined?: boolean
  hero?: HeroId; state?: 'xa' | 'gap' | 'theo'; done?: number; told?: boolean
  foes?: number; come?: number; boss?: boolean; fire?: number; bodies?: number; big?: boolean; quiet?: boolean; down?: boolean
}
const mate = (id: HeroId) => sim.s.mates.find(m => m.id === id)!
/** builds for nothing, wherever it fits nearest to that place */
function raise(kind: WorkKind, x: number, z: number, level = 1): Work | null {
  const { s, w } = sim
  for (let r = 0; r < 14; r += 2) for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r
    if (kind !== 'loi' && !w.grid.fits(kind, px, pz, 0)) { if (!r) i = 8; continue }
    for (const k in s.stock) s.stock[k as 'go'] = 9999
    if (!s.open.includes(kind)) s.open.push(kind)
    if (!sim.build(kind, px, pz, 0)) continue
    const b = s.works[s.works.length - 1]
    while (b.level < level) { for (const k in s.stock) s.stock[k as 'go'] = 9999; if (!sim.raise(b.id)) break }
    return b
  }
  return null
}
function town(o: Opts) {
  const n = o.n ?? 3, h = o.heart ?? (n >= 8 ? 4 : n >= 5 ? 3 : n >= 2 ? 2 : 1)
  sim = new Sim(7); live = false; opened = -1; talking = null; plan = null; near = undefined
  const { s } = sim
  s.self.x = o.x ?? 3; s.self.z = o.z ?? 9; s.self.face = 0
  raise('loi', 0, 0, h)
  s.open = WORK_ORDER.filter(k => WORK[k].from <= h)
  for (let x = -21; x <= 21; x += 2) if (x < -2 || x > 4) raise('luy', x, 25, h > 3 ? 2 : 1)
  raise('cong', 1, 25); raise('choiNo', 9, 18); raise('choiNo', -11, 18); raise('thieu', 12, 8)
  if (h > 1) { raise('lan', -12, 4); raise('ruong', 14, -8); raise('kho', -14, -7); raise('khach', 0, -14) }
  if (h > 2) { raise('loRen', -4, 14); raise('xuong', 20, 2); raise('mieu', -20, 10); raise('mayDa', 2, 17); raise('cho', -22, -2) }
  if (h > 3) raise('thanCo', 17, 18)
  s.day = n; s.phase = 'sang'; s.forecast = sim.w.days.forecast(n); s.t = 20; s.left = o.left ?? 94; s.length = 150; s.marks.firstDay = 1; s.time = 1300
  s.toCome = s.forecast.foes.reduce((a, q) => a + q.n, 0)
  s.stock = { go: 64, tre: 38, rom: 22, da: 41, dong: n > 3 ? 18 : 0, sat: n > 6 ? 12 : 0, lua: n > 1 ? 16 : 0, tien: n > 1 ? 47 + n * 30 : 0, ...o.stock }
  const me = s.self
  me.tool = n > 5 ? 2 : 1; me.owned = ['tay', 'riu', 'no']; me.weapon = 'no'; me.level = o.level ?? n; me.xp = 40; me.points = o.points ?? 0
  const own = o.mates ?? (n > 5 ? ['caoLo', 'trungTrac', 'phamNguLao'] : n > 2 ? ['caoLo', 'dinhBoLinh'] : []) as HeroId[]
  own.forEach((id, i) => { const m = mate(id); Object.assign(m, { state: 'theo', order: 'theo', x: me.x - 2.4 + i * 2.4, z: me.z + 2.6 + (i & 1), level: 3, cd: i === 1 ? 9 : 0, points: i === 0 ? 1 : 0 }); if (i === 1) { m.hp = m.maxHp * 0.42 } })
  // a branch or two of the tree
  me.points = 99
  for (const t of SELF_TREE.slice(0, 40)) if (me.learnt.length < (o.learnt ?? n)) sim.learn('self', t.id)
  me.points = o.points ?? 0
  sim.w.me.stat('mau', 1); me.hp = (o.hp ?? 1) * me.maxHp
  sim.drain()
  for (const b of s.works) b.age = 9
}
const rng = new Rng(5)
function army(kinds: [FoeKind, number][], from: number[], near = 0.4) {
  const { s, w } = sim
  for (const [k, n] of kinds) from.forEach(g => {
    const q = w.land.gates.find(v => v.id === g)!, t = isBoss(k) ? 0.18 : rng.range(near * 0.5, near)
    w.army.spawn(k, Math.max(1, Math.round(n / from.length)), q.x * t + rng.range(-4, 4), q.z * t + rng.range(-4, 4), isBoss(k) ? 0 : 7)
  })
  for (let i = 0; i < s.foes.n; i++) { s.foes.age[i] = 5; if (i % 5 === 0) { s.foes.hp[i] *= 0.5; s.foes.hurtT[i] = 1 } }
}
function phase(p: Phase, t: number, length: number, v: number) { const { s } = sim; s.phase = p; s.t = t; s.length = length; s.left = length - t; wear(v) }

function go(name: string, o: Opts = {}) {
  const enter = () => { refresh(); show('mo'); show('choi') }
  if (name === 'dau' || name === 'nhom') {
    sim = new Sim(7); live = false; opened = -1; talking = null; plan = null; near = undefined; wear(0)
    if (name === 'nhom') { sim.s.stock.go = 7; sim.s.stock.da = 5; sim.s.stock.rom = 4 }
    enter(); return
  }
  town(o)
  const { s, w } = sim
  if (name === 'sang') wear(0)
  else if (name === 'dat') {
    const kind = o.kind ?? 'luy'
    wear(0); plan = { kind, turn: 0, x: o.x ?? 11, z: o.z ?? 13, ok: o.ok ?? true, from: o.line ? { x: 11 - o.line * 2, z: 13 } : null, n: (o.line ?? 0) + 1 }
  } else if (name === 'nha') {
    wear(0)
    const b = s.works.find(q => q.kind === (o.kind ?? 'choiNo')) ?? raise(o.kind ?? 'choiNo', 6, 14)!
    while (b.level < (o.lv ?? 1)) { for (const k in s.stock) s.stock[k as 'go'] = 9999; if (!sim.raise(b.id)) break }
    if (o.lv) s.stock = { go: 64, tre: 38, rom: 22, da: 41, dong: 18, sat: 4, lua: 16, tien: 137, ...o.stock }
    if (o.hurt) b.hp = b.maxHp * (1 - o.hurt)
    if (o.ruined) { b.ruined = true; b.hp = 0 }
    b.age = 9; s.self.x = b.x + 3; s.self.z = b.z + 5; opened = b.id
  } else if (name === 'noi') {
    wear(0)
    const id = o.hero ?? 'caoLo', m = mate(id)
    m.state = o.state ?? 'gap'; m.done = o.done ?? 0; m.order = 'theo'; if (o.told) s.marks[`nho.${id}`] = 1
    s.self.x = m.x + 2; s.self.z = m.z + 1.5
    if (m.state === 'theo') { m.x = s.self.x - 2; m.z = s.self.z - 1 }
    if (m.state === 'xa') { sim.w.band.talk(id) }
    talking = id
  } else if (name === 'giac') {
    phase('giac', 48, 170, 0)
    s.toCome = o.come ?? Math.round(s.toCome * 0.4)
    const f = s.forecast
    army(f.foes.filter(q => !isBoss(q.kind)).map(q => [q.kind, Math.round(q.n * 0.6 * (o.foes ?? 1))]), f.gates)
    if (o.boss && f.boss) { army([[f.boss, 1]], [f.gates[0]]); const i = s.foes.n - 1; s.foes.hp[i] *= 0.62; s.foes.hurtT[i] = 1; s.chiefs.push({ id: s.foes.id[i], kind: f.boss, act: '', actT: 0, stage: 0, dx: 0, dz: 1 }) }
    const h = s.works[0]; h.hp = h.maxHp * (o.fire ?? 0.82); h.hurtT = 0.5
    for (const b of s.works) if (b.kind === 'choiNo' || b.kind === 'cong') { b.hp *= 0.55; b.hurtT = 1 }
    s.self.keys[0] && (s.self.cds[s.self.keys[0]] = 5.2); s.self.dashCd = 1.2
    s.self.hp *= 0.64; s.self.xp = 22; if (o.down) { s.self.down = 4.4; s.self.hp = 0 }
    for (let i = 0; i < 14; i++) w.dead.fall('bo', rng.range(-14, 14), rng.range(20, 32), rng.range(0, 6))
  } else if (name === 'chieu') {
    phase('chieu', 12, 62, 0.0)
    s.toCome = 0; s.killed = 96
    for (let i = 0; i < (o.bodies ?? 46); i++) w.dead.fall(i % 5 ? 'bo' : 'ky', rng.range(-18, 18), rng.range(14, 34), rng.range(0, 6))
    for (const b of s.bodies.slice(0, 2)) w.dead.take(b, 1)
    s.self.load = s.bodies.slice(0, 2).map(b => b.id); s.report = { ...s.report, killed: 96, gathered: 31, coins: 78 }
  } else if (name === 'dem') {
    if (o.quiet) { phase('dem', 1, 3, 1); s.report.quiet = true } else {
      phase('dem', 30, 110, 1)
      s.report.rose = 44
      army([['xac', 22], ['xacKy', 5], ['xacGiap', 4], ...(o.big ? [['xacKhong', 1] as [FoeKind, number]] : [])], s.forecast.gates, 0.3)
      const h = s.works[0]; h.hp = h.maxHp * (o.fire ?? 0.6)
      s.self.hp *= 0.5
    }
    s.toCome = 0
  } else if (name === 'rangDong') {
    phase('rangDong', 0.5, 6, 0)
    s.report = { day: s.day, killed: 118, gathered: 84, rose: o.quiet ? 0 : 29, coins: 212, xp: 340, quiet: !!o.quiet, early: 0.4 }
  }
  sim.drain()
  enter()
}

const L: Record<string, unknown> = {
  go, ui, host, show, refresh, tell, taps, stage, rig, WORK, HERO,
  say(e: Ev) { ui.on(e) },
  hint(h: Hint | null) { ui.hint(h) },
  touch(on: boolean) { touch = on },
  near(n: Near | null | undefined) { near = n },
  dress(v: number) { wear(v) },
  /** run dusk or dawn in real time */
  dusk(to = 1, secs = 2.2) { return new Promise<void>(done => { let t = 0; const from = 1 - to, f = (dt: number) => { t += dt; wear(from + (to - from) * smooth(0, secs, t)); if (t >= secs) { frames.splice(frames.indexOf(f), 1); done() } }; frames.push(f) }) },
  icons() {
    document.getElementById('hinh')?.remove()
    const n = document.createElement('div'); n.id = 'hinh'; n.className = 'gn'
    n.style.cssText = 'position:fixed;inset:0;z-index:99;background:#f0e2c2;display:flex;flex-wrap:wrap;gap:14px;padding:20px;align-content:flex-start'
    n.innerHTML = ICONS.map(k => `<span style="text-align:center;font-size:46px;width:84px">${icon(k)}<i style="font:500 12px sans-serif">${k}</i> <i style="display:inline-block;font-size:20px;vertical-align:middle">${icon(k)}</i></span>`).join('')
    document.body.append(n)
  },
}
const frames: ((dt: number) => void)[] = []
Object.defineProperties(L, {
  sim: { get: () => sim }, s: { get: () => sim.s }, live: { get: () => live, set: v => { live = v } }, save: { get: () => save, set: v => { save = v } },
  plan: { get: () => plan, set: v => { plan = v } }, now: { get: () => now },
})
;(globalThis as Record<string, unknown>).L = L

addEventListener('resize', look)
ui.warm()
go('sang', { n: 3 })
let last = performance.now(), acc = 0, count = 0, time = 0, uiMs = 0
const loop = (t: number) => {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; time += dt
  for (const f of [...frames]) f(dt)
  if (live) { sim.step(dt); tell() }
  rig.apply(dt)
  const h = Math.cos(rig.pitch) * rig.dist
  Object.assign(stage.sunAt, { x: rig.x - Math.sin(rig.yaw) * h * 0.08, z: rig.z - Math.cos(rig.yaw) * h * 0.08, span: sunSpan(rig.dist) })
  U.uLampAt.value.set(rig.x, rig.z); Sight.look(stage.camera)
  if (ground) { ground.near(rig.x, rig.z, rig.dist / 62, time); ground.see(); stage.mirror = ground.water }
  const a = performance.now()
  ui.update(dt)
  uiMs += performance.now() - a
  stage.render(dt)
  acc += dt; count++
  if (acc > 0.5) { (globalThis as Record<string, unknown>).__stats = { fps: Math.round(count / acc), uiMs: +(uiMs / count).toFixed(3) }; acc = count = uiMs = 0 }
  ;(globalThis as Record<string, unknown>).__ready = true
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
void clamp
