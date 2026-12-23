/**
 * Bench for the great creatures. Left alone it walks one boss through all its moves on a timer.
 *
 *   L.boss('hoTinh', { act: 'hoaLy', actT: 0.7 })   freeze a boss in a state (settled pose)
 *   L.run('nguTinh', { swim: true, speed: 4 }, 2)   let two seconds pass from that state, then freeze
 *   L.play('mocTinh')                                loop through every move
 *   L.die('hoTinh', 0.5)   L.dragon(0.4)   L.lord(1, 0.5, 0)   L.none()
 *   L.film(n, cols, i => ..., [x, y, w, h])          contact sheet: one cell per call, cropped from the frame
 */
import { lab } from './kit.ts'
import { makeBoss, makeDragon, makeThuyTinh, type BossKind } from '../src/models/bosses.ts'
import { ACT, type ActName } from '../src/core/data.ts'
import { U } from '../src/render/uber.ts'
import { LEVEL_H } from '../src/sim/board.ts'
import type { Enemy } from '../src/core/types.ts'
import type { BossPuppet, DragonPuppet, ThuyTinhPuppet } from '../src/models/types.ts'

const L = lab()
const MOVES: Record<BossKind, ActName[]> = { hoTinh: ['can', 'hoaLy', 'phanThan'], mocTinh: ['dap', 're'], nguTinh: ['phun', 'huc'] }
const DRAFT: Record<BossKind, number> = { hoTinh: 1.2, mocTinh: 3.4, nguTinh: 2.4 }
const rest = (kind: BossKind): Enemy => ({
  id: 1, kind, x: 0, y: 5 * LEVEL_H, z: 0, face: 0, speed: 0, hp: 100, maxHp: 100, tile: 0, swim: false, stranded: 0, stun: 0, slow: 0,
  bound: 0, hurtT: 9, attackT: 9, air: 0, vy: 0, seed: 0.3, age: 0, stage: 0, act: '', actT: 0,
})

const pups = new Map<BossKind, { p: BossPuppet; e: Enemy }>()
let dragon: DragonPuppet | null = null, lord: ThuyTinhPuppet | null = null
let tick: (dt: number) => void = () => {}
const night = () => U.uFront.value.z

function get(kind: BossKind) {
  let b = pups.get(kind)
  if (!b) { b = { p: makeBoss(kind), e: rest(kind) }; pups.set(kind, b); L.stage.scene.add(b.p.group) }
  return b
}
const none = () => {
  for (const b of pups.values()) b.p.group.visible = false
  if (dragon) dragon.group.visible = false
  if (lord) lord.group.visible = false
  tick = () => {}
}
/** put a boss in a state; a height that is not given follows the ground and the tide */
function set(kind: BossKind, s: Partial<Enemy>) {
  none()
  const b = get(kind)
  Object.assign(b.e, rest(kind), s)
  const g = L.ground(b.e.x, b.e.z), w = U.uWaterY.value
  if (s.y === undefined) b.e.y = Math.max(g, w - DRAFT[kind])
  if (s.swim === undefined) b.e.swim = w - g > 0.3
  b.p.group.visible = true
  return b
}
const step = (b: { p: BossPuppet; e: Enemy }, dt: number, frozen = false) => {
  b.e.age += dt; b.e.hurtT += dt
  if (!frozen && b.e.act) b.e.actT += dt
  b.p.update(dt, b.e, night())
}

Object.assign(L, {
  none, pups, U,
  tide: (l: number) => L.water(l),
  boss(kind: BossKind, s: Partial<Enemy> = {}) {
    const b = set(kind, s)
    for (let i = 0; i < 90; i++) step(b, 1 / 60, true)
    b.e.hurtT = s.hurtT ?? 9
    b.p.update(0, b.e, night())
  },
  run(kind: BossKind, s: Partial<Enemy>, secs: number) {
    const b = set(kind, s)
    for (let i = 0; i < Math.round(secs * 60); i++) step(b, 1 / 60)
  },
  /** carry on from where it is */
  more(kind: BossKind, secs: number, s: Partial<Enemy> = {}) {
    const b = get(kind)
    Object.assign(b.e, s)
    for (let i = 0; i < Math.round(secs * 60); i++) step(b, 1 / 60)
  },
  die(kind: BossKind, k: number) {
    const b = set(kind, {})
    for (let i = 0; i < 60; i++) step(b, 1 / 60)
    for (let q = 0; q < k; q += 1 / 180) b.p.die(1 / 60, q)
  },
  play(kind: BossKind) {
    const b = set(kind, {}), moves = MOVES[kind]
    let t = 0, n = 0
    tick = dt => {
      t += dt
      if (!b.e.act && t > 2.6) { b.e.act = moves[n % moves.length]; b.e.actT = 0; b.e.stage = Math.floor(n / moves.length) % 3; n++; t = 0 }
      if (b.e.act && b.e.actT > ACT[b.e.act as ActName].total) { b.e.act = ''; t = 0 }
      b.e.speed = b.e.act || t < 0.4 ? 0 : 3
      step(b, dt)
    }
  },
  dragon(k: number, dt = 0) {
    none()
    if (!dragon) { dragon = makeDragon(); L.stage.scene.add(dragon.group) }
    dragon.group.visible = true
    dragon.update(dt, k, U.uWaterY.value)
    return { mouth: dragon.mouth.toArray().map(v => +v.toFixed(1)), drink: +dragon.drink.toFixed(2) }
  },
  flyDragon(secs = 7) { let k = 0; tick = dt => { k = (k + dt / secs) % 1; (L.dragon as (k: number, dt: number) => void)(k, dt); tick = again }; const again = tick },
  lord(rise = 1, rage = 0, hurt = 0, x = 0, z = -62) {
    none()
    if (!lord) { lord = makeThuyTinh(); L.stage.scene.add(lord.group) }
    lord.group.visible = true
    lord.group.position.set(x, 0, z)
    const go = (dt: number) => lord!.update(dt, rise, rage, hurt, U.uWaterY.value)
    for (let i = 0; i < 60; i++) go(1 / 60)
    tick = go
  },
  film(n: number, cols: number, f: (i: number) => void, crop: [number, number, number, number]) {
    const c = document.getElementById('sheet') as HTMLCanvasElement, src = L.stage.renderer.domElement
    const rows = Math.ceil(n / cols), g = c.getContext('2d')!, k = src.width / innerWidth
    c.width = innerWidth; c.height = innerHeight; c.style.display = 'block'
    const cw = c.width / cols, ch = c.height / rows
    for (let i = 0; i < n; i++) {
      f(i)
      L.rig.apply(0); L.stage.render(1 / 60)
      g.drawImage(src, crop[0] * k, crop[1] * k, crop[2] * k, crop[3] * k, (i % cols) * cw, Math.floor(i / cols) * ch, cw - 2, ch - 2)
      g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(String(i), (i % cols) * cw + 6, Math.floor(i / cols) * ch + 18)
    }
  },
  unfilm() { (document.getElementById('sheet') as HTMLCanvasElement).style.display = 'none' },
  /** triangles of every mesh of a boss, biggest first */
  parts(kind: BossKind) {
    const out: number[][] = []
    let n = 0
    get(kind).p.group.traverse(q => { const m = q as import('three').InstancedMesh; if (m.isMesh) out.push([n++, m.geometry.attributes.position.count / 3, m.isInstancedMesh ? m.count : 1]) })
    return out
  },
  tris() {
    const out: Record<string, number> = {}
    const count = (o: import('three').Object3D) => { let t = 0; o.traverse(q => { const m = q as import('three').InstancedMesh; if (m.isMesh) t += (m.geometry.attributes.position.count / 3) * (m.isInstancedMesh ? m.count : 1) }); return Math.round(t) }
    const meshes = (o: import('three').Object3D) => { let t = 0; o.traverse(q => { if ((q as import('three').Mesh).isMesh) t++ }); return t }
    for (const [k, b] of pups) out[k] = count(b.p.group) + meshes(b.p.group) / 1000
    if (dragon) out.dragon = count(dragon.group) + meshes(dragon.group) / 1000
    if (lord) out.lord = count(lord.group) + meshes(lord.group) / 1000
    return out
  },
})
L.onFrame.push(dt => tick(dt))
;(L.play as (k: BossKind) => void)('hoTinh')
