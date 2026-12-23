import * as THREE from 'three'
import { lab } from './kit.ts'
import { addInstanceAttr, uber, U } from '../src/render/uber.ts'
import { swarmModel, type SwarmKind } from '../src/models/swarm.ts'
import { makeHero } from '../src/models/hero.ts'
import { DASH, WEAPON } from '../src/core/data.ts'
import { LEVEL_H } from '../src/sim/board.ts'
import type { Hero, Weapon } from '../src/core/types.ts'
import { Rng } from '../src/core/math.ts'

const L = lab()
const only = new URLSearchParams(location.search).get('kinds')?.split(',') as SwarmKind[] | undefined
const KINDS: SwarmKind[] = only ?? ['tom', 'cua', 'echNo', 'maDa', 'aoAnh', 'thuongLuong']

// ---- a clock that can be stopped and stepped, so motion can be judged frame by frame
let frozen = false, owed = 0, follow: (() => void) | null = null
let after: (() => void)[] = []
const tick: ((dt: number) => void)[] = []
const draw = L.stage.render.bind(L.stage)
L.stage.render = dt => {
  const d = frozen ? owed : dt
  owed = 0
  for (let left = d; left > 1e-6; left -= 1 / 60) for (const f of tick) f(Math.min(left, 1 / 60))
  if (follow) { follow(); L.rig.apply(0) }
  draw(d)
  const run = after
  after = []
  for (const f of run) f()
}
const step = (dt: number, then?: () => void) => new Promise<void>(ok => { frozen = true; owed += dt; after.push(() => { then?.(); ok() }) })

/** n frames, dt seconds apart, cropped from the middle of the view into one contact sheet. */
async function sheet(n: number, dt: number, cols = 4, w = 400, h = 300, k = 1, before?: (i: number) => void) {
  const g = paper()
  for (let i = 0; i < n; i++) {
    before?.(i)
    await shoot(g, w, h, (i % cols) * w, Math.floor(i / cols) * h, k, dt)
  }
}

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

// ---- foes
interface Squad { kind: SwarmKind; mesh: THREE.InstancedMesh; attr: THREE.InstancedBufferAttribute }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1)
const squads: Squad[] = []
function squad(kind: SwarmKind, n: number): Squad {
  const mesh = new THREE.InstancedMesh(swarmModel(kind).geo.clone(), uber(), n)
  mesh.frustumCulled = false
  L.stage.scene.add(mesh)
  const s = { kind, mesh, attr: addInstanceAttr(mesh) }
  squads.push(s)
  return s
}
const set = (s: Squad, i: number, x: number, y: number, z: number, yaw: number, speed: number, phase = i * 1.7, k = 1) => {
  s.mesh.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, yaw), ONE.setScalar(k)))
  s.attr.setXYZW(i, 0, phase, speed, 0)
  s.mesh.instanceMatrix.needsUpdate = s.attr.needsUpdate = true
}
function clear() {
  for (const s of squads) { L.stage.scene.remove(s.mesh); s.mesh.geometry.dispose() }
  squads.length = 0
  tick.length = 0
  ;(document.getElementById('sheet') as HTMLElement).style.display = 'none'
  frozen = false
  follow = null
  doll.group.visible = false
}

/** Every kind once, in a row on the plaza. */
function bench(yaw = 0, gap = 3, walk = true) {
  clear()
  KINDS.forEach((k, i) => set(squad(k, 1), 0, (i - (KINDS.length - 1) / 2) * gap, 6.5, 0, yaw, walk ? swarmModel(k).pace : 0))
}
/** One kind from four sides. */
function four(kind: SwarmKind, gap = 3.2, walk = true) {
  clear()
  const s = squad(kind, 4)
  for (let i = 0; i < 4; i++) set(s, i, (i - 1.5) * gap, 6.5, 0, [0, Math.PI / 2, Math.PI, 0.7][i], walk ? swarmModel(kind).pace : 0, 0)
}

/** One page about one kind: four sides by day and by night, then eight of them at true play distance. */
async function review(kind: SwarmKind, d = 14, lift = 0.9) {
  clear()
  const s = squad(kind, 8), p = swarmModel(kind).pace, x = -18.7, z = 13.1, y = L.ground(x, z), g = paper()
  for (const [r, n] of [0, 1].entries()) {
    L.night(n)
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 8; k++) set(s, k, x, k ? -50 : y, z, [0, Math.PI / 2, Math.PI, 0.75][i], p, 0)
      L.cam(x, y + lift, z, d, 0.55)
      await shoot(g, 400, 300, i * 400, r * 300, 1, 0.13)
    }
    for (let k = 0; k < 8; k++) set(s, k, x + ((k % 4) - 1.5) * 3.2, y, z + (k < 4 ? -1.7 : 1.7), Math.PI + k * Math.PI / 4, p)
    L.cam(x, y, z, 62, 0.92)
    await shoot(g, 800, 300, r * 800, 600, 2, 0.1)
  }
}

// ---- the hero, led by hand through every state of the game
interface Play {
  /** units per second, heading, and where to look (the heading if left out) */
  speed?: number; way?: number; face?: number
  weapon?: Weapon
  /** fires at its own pace from the start; seconds before the first shot */
  fire?: number
  chop?: boolean; dash?: boolean; down?: boolean; hurt?: boolean
  /** depth of water */
  wade?: number
  x?: number; z?: number; night?: number
  /** turns per second */
  spin?: number
}
let doll = makeHero()
let H: Hero, night = 0
L.stage.scene.add(doll.group)
doll.group.visible = false
const nightTo = L.night
L.night = v => { night = v; nightTo(v) }
function play(o: Play) {
  clear()
  L.stage.scene.remove(doll.group)
  doll = makeHero()
  L.stage.scene.add(doll.group)
  const x = o.x ?? 0, z = o.z ?? 7, way = o.way ?? o.face ?? 0
  H = { x, y: L.ground(x, z), z, face: o.face ?? way, speed: 0, hp: 5, maxHp: 5, down: 0, dash: 0, dashCd: 0, weapon: o.weapon ?? 'no', wade: 0, gather: -1, sinceShot: 9, hurtT: 9 }
  if (o.night !== undefined) L.night(o.night)
  L.water(o.wade ? (H.y + o.wade) / LEVEL_H : -0.55)
  let t = 0, shots = 0
  tick.push(dt => {
    t += dt
    H.sinceShot += dt; H.hurtT += dt
    H.dash = o.dash ? Math.max(0, 0.2 + DASH.time - t) : 0
    if (H.dash >= DASH.time) H.dash = 0
    H.speed = H.dash > 0 ? DASH.dist / DASH.time : o.speed ?? 0
    H.x += Math.sin(way) * H.speed * dt; H.z += Math.cos(way) * H.speed * dt
    H.face = (o.face ?? way) + (o.spin ?? 0) * Math.PI * 2 * t
    H.wade = o.wade ?? 0
    H.gather = o.chop && t > 0.3 ? 0 : -1
    if (o.hurt && t > 0.3 && t - dt <= 0.3) H.hurtT = 0
    H.down = o.down ? Math.max(0, 6.3 - Math.max(0.3, t)) % 6 : 0
    if (o.down && H.down <= 0.6 && H.down > 0) { H.x = 0; H.z = 4.6 }
    if (o.fire !== undefined && t > o.fire + shots * WEAPON[H.weapon].every) { shots++; H.sinceShot = 0 }
    doll.update(dt, H, night)
  })
}
interface Row { o: Play; n: number; dt: number; lead?: number; dist?: number; pitch?: number; yaw?: number; k?: number; lift?: number }
/** A film of the hero: one row of frames for each act. */
async function reel(rows: Row[], w = 200, h = 200, cols = 6) {
  const g = paper()
  let at = 0
  for (const r of rows) {
    play(r.o)
    follow = () => L.cam(H.x, H.y + (r.lift ?? 1.7), H.z, r.dist ?? 62, r.pitch ?? 0.92, r.yaw ?? 0)
    document.getElementById('sheet')!.style.display = 'block'
    await step(r.lead ?? 0.5)
    for (let i = 0; i < r.n; i++, at++) {
      await shoot(g, w, h, (at % cols) * w, Math.floor(at / cols) * h, r.k ?? 1, i ? r.dt : 0)
    }
  }
}
/** The hero alone, seen from eight sides. */
const turn = (o: Play, dist = 16, pitch = 0.5, k = 1, w = 300, h = 300): Row[] => Array.from({ length: 8 }, (_, i) => ({ o: { ...o, face: i * Math.PI / 4 }, n: 1, dt: 0, dist, pitch, k }))
/** The crowd of a bad night, closing in on the hero. */
function crowd(o: Play = {}, counts: Partial<Record<SwarmKind, number>> = { tom: 60, cua: 12, echNo: 8, maDa: 8 }, near = 3, far = 15) {
  play({ night: 1, x: -18.7, z: 13.1, face: 2.2, ...o })
  follow = () => L.cam(H.x, H.y + 1.6, H.z)
  const r = new Rng(7), all: { s: Squad; i: number; a: number; d: number }[] = []
  for (const [kind, n] of Object.entries(counts) as [SwarmKind, number][]) {
    const s = squad(kind, n)
    for (let i = 0; i < n; i++) all.push({ s, i, a: r.range(0, Math.PI * 2), d: Math.sqrt(r.range(near * near, far * far)) })
  }
  tick.push(dt => {
    for (const f of all) {
      const pace = swarmModel(f.s.kind).pace
      f.d -= dt * 1.2
      if (f.d < near) f.d = far
      const x = H.x + Math.sin(f.a) * f.d, z = H.z + Math.cos(f.a) * f.d
      set(f.s, f.i, x, o.wade ? H.y + o.wade - 0.5 : L.ground(x, z), z, f.a + Math.PI, pace)
    }
  })
}
const weigh = () => {
  let live = 0
  const all: Record<string, number> = {}
  doll.group.traverse(m => { const g = (m as THREE.Mesh).geometry; if (g) { live++; const n = (g.index ? g.index.count : g.attributes.position.count) / 3; all[live] = n } })
  return { meshes: live, tris: Object.values(all).reduce((a, b) => a + b, 0), all }
}

/** Every kind at true play distance, enlarged: one row each, eight headings, walking. */
async function lineup(kinds: SwarmKind[] = KINDS, k = 3, w = 150, h = 130, n = 1) {
  clear()
  L.night(n)
  const g = paper(), x = -18.7, z = 13.1, y = L.ground(x, z)
  for (const [r, kind] of kinds.entries()) {
    clear()
    document.getElementById('sheet')!.style.display = 'block'
    const s = squad(kind, 1)
    for (let i = 0; i < 8; i++) {
      set(s, 0, x, y, z, i * Math.PI / 4, swarmModel(kind).pace, 0)
      L.cam(x, y + 0.7, z)
      await shoot(g, w, h, i * w, r * h, k, 0.09)
    }
  }
}

Object.assign(L, { lineup, play, reel, turn, crowd, weigh, doll: () => doll, hero: () => H, review, U, step, sheet, squad, set, clear, bench, four, freeze: (v = true) => { frozen = v }, tris: () => Object.fromEntries(KINDS.map(k => [k, swarmModel(k).geo.attributes.position.count / 3])) })
bench()
L.cam(0, 7, 0, 22, 0.5)
