/**
 * Bench for the effects. Everything can be fired from the console or from tools/shot.mjs:
 *   L.fire('xich')                 one effect, at its own spot
 *   L.fire('boom', { x: 3, z: 12 })
 *   L.hold() / L.go()              stop and start the clock;  L.step(0.5) walks it forward
 *   L.sheet('xich', [0, .3, .6])   contact sheet of one effect at those times, drawn over the page
 *   L.stress(true)                 a dense fight, with frame times in window.__stats
 */
import * as THREE from 'three'
import '@fontsource-variable/phudu'
import { lab } from './kit.ts'
import { Fx } from '../src/fx/index.ts'
import { newGame } from '../src/sim/state.ts'
import { Geo } from '../src/render/geo.ts'
import { U, uber, addInstanceAttr } from '../src/render/uber.ts'
import { Rng, TAU, damp } from '../src/core/math.ts'
import { SPELL, SPELL_T } from '../src/core/data.ts'
import { LEVEL_H, RIVERS } from '../src/sim/board.ts'
import type { Enemy, EnemyKind, SimEvent, SpellKind } from '../src/core/types.ts'

const L = lab(), { stage, board, terrain } = L
const fx = new Fx(stage, (x, z) => L.ground(x, z))
const s = newGame(board)
L.fx = fx; L.s = s; L.U = U

// ---- the clock: it can be stopped, so that an effect can be studied at an exact moment
let held = false, clock = 0
const timers: { at: number; f: () => void }[] = []
const later = (t: number, f: () => void) => { timers.push({ at: clock + t, f }) }
const raw = stage.render.bind(stage)
stage.render = dt => raw(held ? 0 : dt)

// ---- stand-ins
const rng = new Rng(5)
const place = (g: Geo, pts: [number, number, number, number][]) => L.put(g.build(), pts.map(([x, z]) => [x, L.ground(x, z), z] as [number, number, number]), { yaw: i => pts[i][2], scale: pts[0][3] })
{
  const house = new Geo()
  for (const x of [-1.5, 1.5]) for (const z of [-1, 1]) house.cyl(0.11, 0.13, 1.1, 6, 'goSam', { p: [x, 0, z] })
  house.box(3.6, 0.16, 2.6, 'go', { p: [0, 1.1, 0] }).box(3, 1.1, 2, 'rom', { p: [0, 1.7, 0] })
  for (const sd of [-1, 1]) {
    const t: number[] = [], n = 8
    const rid = (u: number) => [u * 2.7, 3.5 + 0.75 * u * u, 0], eave = (u: number) => [u * 2.05, 2.05 + 0.1 * u * u, sd * 1.65]
    for (let i = 0; i < n; i++) { const a = rid(i / n * 2 - 1), b = rid((i + 1) / n * 2 - 1), c = eave(i / n * 2 - 1), d = eave((i + 1) / n * 2 - 1); sd > 0 ? t.push(...a, ...c, ...b, ...b, ...c, ...d) : t.push(...a, ...b, ...c, ...b, ...d, ...c) }
    house.tris(t, 'ngoi')
  }
  place(house, board.tiles.filter(t => t.ring === 1 && t.idx % 2 === 0 || (t.ring === 3 && !t.node && t.kind === 'dat' && t.id % 5 === 0)).map(t => [t.cx, t.cz, -t.am + Math.PI / 2, 0.95]))
  const rock = new Geo().ball(1.1, 1, 'da', { p: [0, 0.4, 0], s: [1.2, 1, 1] })
  place(rock, board.tiles.filter(t => t.node === 'da').map(t => [t.cx, t.cz, t.id, 1]))
  const guy = new Geo().cone(0.55, 1.2, 8, 'son').ball(0.34, 1, 'daNguoi', { p: [0, 1.35, 0], flat: false })
  for (let i = -3; i <= 3; i++) guy.cone(0.09, 1, 4, i % 2 ? 'vang' : 'muc', { p: [i * 0.1, 1.55, 0], r: [0.15, 0, -i * 0.16] })
  L.heroMesh = place(guy, [[0, 4, 0, 1.3]])
}
const crab = new Geo().sphere(0.8, 10, 7, 'cuaVo', { p: [0, 0.6, 0], s: [1.25, 0.55, 1] })
for (const k of [-1, 1]) {
  crab.sphere(0.34, 8, 6, 'tomVo', { p: [k * 1.1, 0.75, 0.75], s: [1, 0.8, 1.3], anim: () => [0, 0.12, 0.1, k] }).ball(0.12, 1, 'mat', { p: [k * 0.3, 1.1, 0.7] })
  for (let j = 0; j < 3; j++) crab.tube([[k * 0.7, 0.55, -0.5 + j * 0.45], [k * 1.3, 0.8, -0.6 + j * 0.5], [k * 1.6, 0, -0.65 + j * 0.55]], 0.08, 'cuaSam', { seg: 5, rad: 4, anim: x => [0, 0.12 * Math.max(0, Math.abs(x) - 0.7), 0, j * 2 + k] })
}
const FOES = 40
const foeMesh = new THREE.InstancedMesh(crab.build(), uber(), FOES), foeA = addInstanceAttr(foeMesh)
foeMesh.frustumCulled = false; stage.scene.add(foeMesh)

const enemy = (id: number, kind: EnemyKind, x: number, z: number): Enemy => ({
  id, kind, x, y: 0, z, face: rng.range(-0.5, 0.5), speed: 2, hp: 100, maxHp: 100, tile: -1, swim: false, stranded: 0, stun: 0, slow: 0,
  bound: 0, hurtT: 9, attackT: 9, air: 0, vy: 0, seed: rng.next(), age: 0, stage: 0, act: '', actT: 0,
})
/** stand a crowd of foes round a point */
function crowd(x: number, z: number, n = 9, r = 6) {
  s.enemies.length = 0
  for (let i = 0; i < n; i++) { const a = i * 2.4 + 0.4, d = r * Math.sqrt((i + 0.6) / n); s.enemies.push(enemy(i, 'cua', x + Math.cos(a) * d, z + Math.sin(a) * d)) }
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), One = new THREE.Vector3(1, 1, 1), Yup = new THREE.Vector3(0, 1, 0)
function tick(dt: number) {
  clock += dt; s.time += dt; s.t += dt
  for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= clock) { const f = timers[i].f; timers.splice(i, 1); f() }
  for (const e of s.enemies) {
    e.age += dt; e.hurtT += dt; e.bound = Math.max(0, e.bound - dt)
    if (e.air > 0 || e.vy > 0) { e.air += e.vy * dt; e.vy -= 22 * dt; if (e.air <= 0) e.air = e.vy = 0 }
    e.y = Math.max(L.ground(e.x, e.z), U.uWaterY.value - 0.5)
  }
  for (let i = 0; i < FOES; i++) {
    const e = s.enemies[i]
    if (!e) { foeMesh.setMatrixAt(i, M.makeScale(0, 0, 0)); continue }
    const j = e.bound > 0 ? Math.sin(clock * 40 + i) * 0.05 : 0
    foeMesh.setMatrixAt(i, M.compose(P.set(e.x + j, e.y + e.air, e.z), Q.setFromAxisAngle(Yup, e.face), One))
    foeA.setXYZW(i, Math.max(0, 1 - e.hurtT * 7), i, e.bound > 0 ? 24 : 9, 0)
  }
  foeMesh.instanceMatrix.needsUpdate = foeA.needsUpdate = true
  for (const f of frame) f(dt)
  fx.update(dt, s)
}
const frame: ((dt: number) => void)[] = []
L.onFrame.push(dt => { if (!held) tick(dt) })

// ---- the effects by name
const on = (e: SimEvent) => fx.on(e)
const y = (x: number, z: number) => Math.max(L.ground(x, z), U.uWaterY.value)
type At = { x?: number; z?: number; [k: string]: unknown }
/** where things happen by default: a dry terrace right of the middle, in front of the camera */
const SPOT = { x: 6, z: 17 }

function cast(kind: SpellKind, x: number, z: number) {
  const r = SPELL[kind].r
  if (kind === 'nui') {
    const t = board.tileAt(x, z)!; x = t.cx; z = t.cz
    const y0 = terrain.y(t.id), y1 = y0 + 2 * LEVEL_H
    on({ t: 'phep', kind, x, y: y0, z, r, dur: SPELL_T.nui.up }); on({ t: 'nangDat', tile: t.id, x, y: y1, z, magic: true })
    let k = 0
    const rise = (dt: number) => { k += dt; const u = Math.min(1, Math.max(0, (k - 0.12) / 0.38)); terrain.setY(t.id, y0 + (y1 - y0) * (1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2)); if (u >= 1) frame.splice(frame.indexOf(rise), 1) }
    frame.push(rise)
    later(SPELL_T.nui.hit, () => { for (const e of s.enemies) if (Math.hypot(e.x - x, e.z - z) < r) { e.vy = 10; e.air = 0.05 } })
    return
  }
  const { first, last, bolts, fall } = SPELL_T.no
  on({ t: 'phep', kind, x, y: y(x, z), z, r, dur: kind === 'no' ? last : kind === 'xich' ? SPELL_T.xich.burst : SPELL_T.rong.end })
  if (kind === 'no') for (let i = 0; i < bolts; i++) later(first - fall + ((last - first) * i) / (bolts - 1), () => {
    const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * r, tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d, ty = y(tx, tz)
    on({ t: 'ban', kind: 'troi', x: tx + (x - tx) * 0.35 + 2, y: ty + 17, z: tz + (z - tz) * 0.35 - 3, tx, ty, tz, dur: fall })
    later(fall, () => on({ t: 'trung', kind: 'no', x: tx, y: ty, z: tz, dmg: 24, r: 1.3, crit: false }))
  })
  if (kind === 'xich') {
    const { bind, burst } = SPELL_T.xich
    let k = 0
    const pull = (dt: number) => {
      k += dt
      if (k > bind) for (const e of s.enemies) { const d = Math.hypot(e.x - x, e.z - z); if (d > r + 0.5) continue; e.bound = burst - k; if (d > 1.8) { e.x += (x - e.x) / d * 5.2 * dt; e.z += (z - e.z) / d * 5.2 * dt } }
      if (k >= burst) { frame.splice(frame.indexOf(pull), 1); for (const e of s.enemies) if (Math.hypot(e.x - x, e.z - z) < r) { e.vy = 7; e.air = 0.05; e.hurtT = 0 } on({ t: 'trung', kind: 'sao', x, y: y(x, z), z, dmg: 170, r, crit: true }) }
    }
    frame.push(pull)
  }
  if (kind === 'rong') { s.dragon = SPELL_T.rong.end; dragonT = 0 }
}
let dragonT = -1

const shot = (kind: 'no' | 'lienChau' | 'sung' | 'phao' | 'hoLua' | 'cauNuoc', a: [number, number, number], b: [number, number], speed: number) => {
  const ty = y(...b) + (kind === 'phao' || kind === 'cauNuoc' ? 0 : 0.6), dur = Math.hypot(b[0] - a[0], b[1] - a[2]) / speed
  on({ t: 'ban', kind, x: a[0], y: a[1], z: a[2], tx: b[0], ty, tz: b[1], dur })
  later(dur, () => {
    if (kind === 'cauNuoc') return on({ t: 'bossDon', kind: 'nguTinh', act: 'phun', x: b[0], y: ty, z: b[1], r: 3.8 })
    on({ t: 'trung', kind: kind === 'phao' ? 'phao' : kind === 'sung' ? 'sung' : kind === 'hoLua' ? 'lua' : 'no', x: b[0], y: ty, z: b[1], dmg: kind === 'phao' ? 88 : kind === 'sung' ? 74 : kind === 'hoLua' ? 0 : 13, r: kind === 'phao' ? 3.6 : kind === 'sung' ? 2.8 : kind === 'hoLua' ? 1.8 : 0, crit: rng.chance(0.12) })
  })
}
const FIRE: Record<string, (x: number, z: number, o: At) => void> = {
  no: (x, z) => cast('no', x, z), nui: (x, z) => cast('nui', x, z), xich: (x, z) => cast('xich', x, z), rong: (x, z) => cast('rong', x, z),
  ten: (x, z) => shot('no', [x - 8, y(x - 8, z - 4) + 1.4, z - 4], [x, z], 38),
  lien: (x, z) => [0, 0.07, 0.14].forEach(d => later(d, () => shot('lienChau', [x - 8, y(x - 8, z - 4) + 1.4, z - 4], [x + d * 6, z], 38))),
  sung: (x, z) => shot('sung', [x - 9, y(x - 9, z - 3) + 1.4, z - 3], [x, z], 40),
  phao: (x, z) => shot('phao', [x - 12, y(x - 12, z - 8) + 1.8, z - 8], [x, z], 15),
  hoLua: (x, z) => shot('hoLua', [x + 12, y(x + 12, z + 4) + 4, z + 4], [x, z], 14),
  cauNuoc: (x, z) => shot('cauNuoc', [x + 14, y(x + 14, z + 12) + 4.5, z + 12], [x, z], 15),
  lance: (x, z, o) => { const a = Number(o.a ?? 0.6); for (let i = 0; i < 14; i++) later(i * 0.1, () => on({ t: 'phunLua', x: x - 5, y: y(x - 5, z) + 1.35, z, dx: Math.sin(a + i * 0.05), dz: Math.cos(a + i * 0.05), r: 8 })) },
  hitNo: (x, z) => on({ t: 'trung', kind: 'no', x, y: y(x, z) + 0.6, z, dmg: 13, r: 0, crit: false }),
  crit: (x, z) => on({ t: 'trung', kind: 'no', x, y: y(x, z) + 0.6, z, dmg: 26, r: 0, crit: true }),
  boom: (x, z) => on({ t: 'trung', kind: 'phao', x, y: y(x, z), z, dmg: 88, r: 3.6, crit: false }),
  hitSung: (x, z) => on({ t: 'trung', kind: 'sung', x, y: y(x, z) + 0.6, z, dmg: 74, r: 2.8, crit: false }),
  hitDash: (x, z) => on({ t: 'trung', kind: 'dash', x, y: y(x, z) + 0.6, z, dmg: 25, r: 0, crit: false }),
  xien: (x, z) => on({ t: 'xien', x, y: L.ground(x, z), z, dmg: 120 }),
  macCan: (x, z) => on({ t: 'macCan', x, y: L.ground(x, z), z }),
  noBung: (x, z) => on({ t: 'noBung', x, y: y(x, z), z, r: 3 }),
  chet: (x, z, o) => on({ t: 'chet', kind: (o.kind as EnemyKind) ?? 'tom', x, y: y(x, z), z, boss: ['hoTinh', 'mocTinh', 'nguTinh'].includes(String(o.kind)) }),
  bossDon: (x, z, o) => on({ t: 'bossDon', kind: 'mocTinh', act: String(o.act ?? 'dap'), x, y: y(x, z), z, r: Number(o.r ?? 4.6) }),
  bossDen: (x, z, o) => on({ t: 'bossDen', kind: (o.kind as EnemyKind) ?? 'hoTinh', x, y: y(x, z), z }),
}
L.on = on
L.fire = (name: string, o: At = {}) => {
  const f = FIRE[name]
  if (!f) throw new Error(`no effect "${name}": ${Object.keys(FIRE).join(' ')}`)
  f(o.x ?? SPOT.x, o.z ?? SPOT.z, o)
}
L.crowd = crowd; L.later = later
L.hold = () => { held = true }
L.go = () => { held = false }
const STEP = 1 / 60
const film = stage as unknown as { flash: number; flashRate: number }
L.step = (t: number) => {
  for (let left = t; left > 1e-6; left -= STEP) {
    const dt = Math.min(STEP, left)
    tick(dt); U.uTime.value += dt
    // what stage.render does to the flash when time runs
    film.flash = Math.max(0, film.flash - dt * film.flashRate * Math.max(film.flash, 0.25))
  }
}

// ---- contact sheets
const sheet = document.createElement('canvas')
sheet.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;background:#111;z-index:5'
document.body.append(sheet)
/**
 * Runs `name` and lays the frames at `times` side by side. crop = share of the picture kept (1 = all),
 * cx, cy = where its middle is.
 */
L.sheet = (name: string | (() => void), times: number[], o: At & { cols?: number; crop?: number; cx?: number; cy?: number } = {}) => {
  held = true
  const src = stage.renderer.domElement, cols = o.cols ?? Math.ceil(Math.sqrt(times.length)), rows = Math.ceil(times.length / cols), crop = o.crop ?? 1
  sheet.width = src.width; sheet.height = src.height; sheet.style.display = 'block'
  const g = sheet.getContext('2d')!, w = sheet.width / cols, h = sheet.height / rows
  let t = 0
  typeof name === 'string' ? (L.fire as (n: string, o: At) => void)(name, o) : name()
  times.forEach((at, i) => {
    (L.step as (t: number) => void)(at - t); t = at
    fxShake()
    L.rig.apply(0); raw(0)
    // keep the frame's own proportions, cut to the cell
    const sw = src.width * crop, sh = Math.min(src.height, sw * h / w), sx = src.width * (o.cx ?? 0.5) - sw / 2, sy = Math.max(0, Math.min(src.height - sh, src.height * (o.cy ?? 0.5) - sh / 2))
    g.drawImage(src, sx, sy, sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w - 2, h - 2)
    g.fillStyle = '#fff'; g.font = '20px sans-serif'; g.fillText(at.toFixed(2), (i % cols) * w + 8, Math.floor(i / cols) * h + 24)
  })
}
L.unsheet = () => { sheet.style.display = 'none'; held = false }
const fxShake = () => { L.rig.shake(fx.shake); fx.shake = 0 }
frame.push(fxShake)

// ---- a dense fight
let stress = false, owed = 0
const times: number[] = []
frame.push(dt => {
  if (!stress) return
  owed += dt * 40
  for (; owed > 1; owed--) {
    const a = rng.range(0, TAU), r = rng.range(16, 30), x = Math.cos(a) * r * 0.8, z = Math.sin(a) * r * 0.5 + 12, k = rng.next()
    shot(k < 0.55 ? 'no' : k < 0.8 ? 'lienChau' : k < 0.88 ? 'sung' : k < 0.96 ? 'phao' : 'hoLua', [x * 0.4, y(x * 0.4, z * 0.4) + 3, z * 0.4], [x, z], 30)
    if (rng.chance(0.2)) on({ t: 'chet', kind: rng.pick(['tom', 'cua', 'maDa', 'echNo'] as const), x, y: y(x, z), z, boss: false })
    if (rng.chance(0.08)) on({ t: 'xien', x, y: y(x, z), z, dmg: 75 })
    if (rng.chance(0.25)) on({ t: 'phunLua', x: 2, y: y(2, 14) + 1.3, z: 14, dx: Math.sin(clock), dz: Math.cos(clock), r: 8 })
  }
})
L.stress = (v: boolean) => { stress = v; times.length = 0 }
let lastFrame = performance.now()
L.onFrame.push(() => { const n = performance.now(); times.push(n - lastFrame); lastFrame = n; if (times.length > 240) times.shift() })
/** frame times over the last seconds, and what the effects cost */
L.cost = () => { const q = [...times].sort((a, b) => a - b); const at = (k: number) => +(q[Math.floor(q.length * k)] ?? 0).toFixed(1); return { median: at(0.5), p95: at(0.95), worst: at(0.999), fxCalls: stage.fx.children.filter(c => c.visible).length, fxMeshes: stage.fx.children.length } }
void RIVERS; void damp; void dragonT
