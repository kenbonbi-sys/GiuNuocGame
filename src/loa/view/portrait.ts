/**
 * Photographs for the cards: every building, all twenty generals, every foe. They come out of the same shaders as the world,
 * on a little stage of their own, and are cut out like stickers with a thin margin of paper. Not part of the game:
 * tools/loa-pictures.mjs takes them and keeps them in src/loa/ui/pics.
 */
import * as THREE from 'three'
import { Stage } from '../../render/stage.ts'
import { U, addInstanceAttr, uber } from '../../render/uber.ts'
import { Geo } from '../../render/geo.ts'
import { TAU } from '../../core/math.ts'
import { WORK } from '../core/data.ts'
import { FOES, HEROES, isBoss, type FoeKind, type HeroId, type Level, type WorkKind } from '../core/types.ts'
import { TROOPS, type TroopId } from '../core/troops.ts'
import type { BossPose, BuildingModel, FoeModel, HeroModel, MakeBoss } from '../models/types.ts'

/** soldiers by the name of whom they follow, with `q-` before it */
export type Sitter = WorkKind | HeroId | FoeKind | `q-${TroopId}`
/** Where the models come from. They are handed in, so that the camera also works while a model is missing. */
export interface Models {
  work?(k: WorkKind, level: Level): BuildingModel
  /** a rampart comes in pieces: the post of a cell, and an arm toward +z for each neighbour */
  wall?(level: 1 | 2 | 3): { post: THREE.BufferGeometry; arm: THREE.BufferGeometry }
  hero?(id: HeroId): HeroModel
  foe?(k: FoeKind): FoeModel
  troop?(k: TroopId): FoeModel
  boss?: MakeBoss
}
export const WORKS = Object.keys(WORK) as WorkKind[]
export const SITTERS: Sitter[] = [...WORKS, ...HEROES, ...FOES, ...TROOPS.map(k => `q-${k}` as const)]

/** side of the photograph, of the card, and the paper left on round the outline */
const SHOT = 672, SIZE = 224, MARGIN = 5
/** The same thing is taken before two papers. What the change of paper does not touch is the thing itself; so no colour in the world can make a hole in it. */
const PAPERS = [[0.86, 0.78, 0.62], [0.4, 0.34, 0.24]] as const
/** how the light falls in the studio: over the left shoulder of the photographer */
const SUN = new THREE.Vector3(-0.42, 0.62, 0.66).normalize()

interface Pose {
  /** turn, tilt, closeness */
  yaw?: number; pitch?: number; zoom?: number
  /** how high the weapon arm is turned up, radians (negative raises it) */
  arm?: number
  /** part of the height that is in the picture, 0..1. What is cut off runs out of the card at the bottom */
  from?: number; to?: number
  /** middle of a bust, sideways */
  x?: number
}
const POSE: Partial<Record<Sitter, Pose>> = {
  ruong: { pitch: 0.62 }, chong: { pitch: 0.42 }, hoDau: { pitch: 0.66 }, luy: { yaw: -0.5, pitch: 0.4 }, thanCo: { pitch: 0.45, yaw: 1.3 }, mayDa: { yaw: 1.05 },
  loi: { yaw: 0.1, pitch: 0.4 }, noThan: { yaw: 0.8, pitch: 0.45 }, thieu: { yaw: 0.8, pitch: 0.45 }, cho: { yaw: 0.35 },
  ky: { yaw: 0.75 }, xacKy: { yaw: 0.75 }, xe: { yaw: 0.8 }, nem: { yaw: 0.8 }, khien: { yaw: -0.85 }, xacGiap: { yaw: -0.4 },
  toaDo: { from: 0.42, to: 1, yaw: 0.35, pitch: 0.12 }, oMaNhi: { from: 0.42, to: 1, yaw: 0.35, pitch: 0.12 }, thoatHoan: { from: 0.42, to: 0.97, yaw: 0.8, pitch: 0.08 },
  // the shield is on his left: he is met from the side of the sword
  tranBinhTrong: { yaw: -0.5, x: 0.06 }, tranQuocToan: { yaw: 0.38, zoom: 0.92, x: 0.12 },
}

export class Portraits {
  private stage: Stage | null = null
  private models: Models
  constructor(models: Models) { this.models = models }

  /** The card, SIZE x SIZE, or null when there is no such model yet. */
  take(k: Sitter, pose: Pose = {}): HTMLCanvasElement | null {
    const thing = this.thing(k, { ...POSE[k], ...pose })
    if (!thing) return null
    const st = (this.stage ??= this.open()), p: Pose = { ...POSE[k], ...pose }
    const kept = [U.uFront.value.clone(), U.uSun.value.clone()] as const, water = U.uWaterY.value, time = U.uTime.value
    U.uFront.value.set(500, 0, 0, 0.35); U.uSun.value.copy(SUN); U.uWaterY.value = -60
    const { object, box, bust } = thing
    st.scene.add(object)
    object.updateMatrixWorld(true)
    const yaw = p.yaw ?? (bust ? 0.5 : 0.55), pitch = p.pitch ?? (bust ? 0.16 : 0.34), c = box.getCenter(new THREE.Vector3())
    if (p.x !== undefined) c.x = p.x
    // stands far off with a long lens, so that a big head does not bulge
    const half = bust ? (box.max.y - box.min.y) / 2 : reach(object, c, yaw, pitch)
    const d = (half / Math.tan((st.camera.fov * Math.PI) / 360) / (p.zoom ?? 1)) * 1.04
    st.camera.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d)
    st.camera.near = Math.max(0.5, d - half * 6); st.camera.far = d + half * 8
    st.camera.updateProjectionMatrix()
    st.camera.lookAt(c)
    st.sunAt.span = Math.max(9, half * 1.6)
    const takes = PAPERS.map(q => {
      st.plain.set(q[0], q[1], q[2], 1)
      st.render(0)
      const a = sheet(SHOT)
      a.drawImage(st.renderer.domElement, 0, 0)
      return a.getImageData(0, 0, SHOT, SHOT)
    })
    st.scene.remove(object)
    U.uFront.value.copy(kept[0]); U.uSun.value.copy(kept[1]); U.uWaterY.value = water; U.uTime.value = time
    return cut(takes[0], takes[1], bust)
  }

  private open() {
    const c = document.createElement('canvas'), st = new Stage(c, 2048, true)
    st.resize(SHOT, SHOT, 1)
    st.camera.fov = 16
    st.vignette.value = 0; st.bloom = 0.25
    return st
  }

  private thing(k: Sitter, p: Pose): { object: THREE.Object3D; box: THREE.Box3; bust: boolean } | null {
    const m = this.models, whole = (object: THREE.Object3D) => ({ object, box: new THREE.Box3().setFromObject(object), bust: false })
    if ((WORKS as Sitter[]).includes(k)) {
      const g = new THREE.Group(), put = (geo: THREE.BufferGeometry, x = 0, z = 0, yaw = 0) => { const o = new THREE.Mesh(level(geo), uber()); o.position.set(x, 0, z); o.rotation.y = yaw; g.add(o) }
      if (k === 'luy') {
        const w = m.wall?.(1)
        if (!w) return null
        // three cells and a corner
        for (const [x, z] of [[-2, 0], [0, 0], [2, 0], [2, -2]]) put(w.post, x, z)
        for (const [x, z, yaw] of [[-2, 0, 1], [0, 0, -1], [0, 0, 1], [2, 0, -1], [2, 0, 2], [2, -2, 0]]) put(w.arm, x, z, (yaw * Math.PI) / 2)
        return whole(g)
      }
      const b = m.work?.(k as WorkKind, 1)
      if (!b) return null
      put(b.base)
      if (k === 'chong') put(earth(1.15))
      if (b.head) { const h = new THREE.Mesh(b.head.geo, uber()); h.position.set(...b.head.pivot); g.add(h) }
      return whole(g)
    }
    if ((HEROES as Sitter[]).includes(k)) {
      const h = m.hero?.(k as HeroId)
      if (!h) return null
      const g = new THREE.Group(), arm = still(h.arm.geo), joint = new THREE.Group()
      joint.position.set(...h.arm.pivot); joint.rotation.x = p.arm ?? 0
      joint.add(arm); g.add(still(h.body.geo), joint)
      // head and shoulders, from the breast to the top of whatever is worn; no closer than MAN, so that a boy stays smaller than a giant
      const tall = h.arm.pivot[1] / 0.985, low = tall * 0.8, top = Math.max(crownOf(h.body.geo) + 0.05, low + MAN)
      return { object: g, box: new THREE.Box3(new THREE.Vector3(-0.5, low, -0.4), new THREE.Vector3(0.5, top, 0.4)), bust: true }
    }
    if (k.startsWith('q-')) {
      const h = m.troop?.(k.slice(2) as TroopId)
      if (!h) return null
      const g = new THREE.Group()
      g.add(still(h.geo))
      if (h.arm) { const a = still(h.arm.geo); a.position.set(...h.arm.pivot); g.add(a) }
      return whole(g)
    }
    if (isBoss(k as FoeKind)) {
      const b = m.boss?.(k as 'toaDo')
      if (!b) return null
      const s: BossPose = { x: 0, y: 0, z: 0, face: 0, speed: 0, hp: 1, maxHp: 1, hurtT: 9, hitT: 9, age: 3, act: '', actT: 0 }
      for (let i = 0; i < 60; i++) { s.age += 1 / 30; b.update(1 / 30, s, 0) }
      b.group.updateMatrixWorld(true)
      if (p.from === undefined) return whole(b.group)
      const h = b.height, side = 0.5
      return { object: b.group, box: new THREE.Box3(new THREE.Vector3(-side, h * p.from, -side), new THREE.Vector3(side, h * (p.to ?? 1), side)), bust: true }
    }
    const f = m.foe?.(k as FoeKind)
    return f ? whole(still(f.geo)) : null
  }
}

/** Foundations go deep, for land that falls away. In a picture they end just below the ground. */
function level(geo: THREE.BufferGeometry) {
  const g = geo.clone(), p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.14) p.setY(i, -0.14)
  return g
}
/** A patch of ground for what would otherwise hang in the air. */
const earth = (r: number) => new Geo().lathe([[r * 1.04, -0.14], [r, 0], [0.001, 0.02]], 14, 'dat').build()

/** the least height a bust shows */
const MAN = 1.26
/** Top of the hat: the highest point above the head itself, poles and banners beside it do not count. */
function crownOf(g: THREE.BufferGeometry) {
  const p = g.attributes.position
  let y = 0
  for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 0.26) y = Math.max(y, p.getY(i))
  return y
}

/** One copy that does not move: a phase, and a pace of next to nothing. */
function still(geo: THREE.BufferGeometry) {
  const m = new THREE.InstancedMesh(geo.clone(), uber(), 1), a = addInstanceAttr(m)
  m.setMatrixAt(0, new THREE.Matrix4()); a.setXYZW(0, 0, 0, 0.0001, 0)
  m.frustumCulled = false
  return m
}

const P = new THREE.Vector3(), M = new THREE.Matrix4()
/** Half the side of the smallest square, round `c` as the camera sees it, that holds the whole thing; `c` is moved to its middle. */
function reach(o: THREE.Object3D, c: THREE.Vector3, yaw: number, pitch: number) {
  const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
  M.lookAt(back, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).invert()
  const b = new THREE.Box3()
  o.traverse(n => {
    const g = (n as THREE.Mesh).geometry
    if (!g || !n.visible) return
    const a = g.attributes.position
    for (let i = 0; i < a.count; i++) b.expandByPoint(P.fromBufferAttribute(a, i).applyMatrix4(n.matrixWorld).applyMatrix4(M))
  })
  const m = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3())
  c.copy(m).applyMatrix4(M.clone().invert())
  return Math.max(s.x, s.y) / 2
}

const sheet = (s: number) => { const c = document.createElement('canvas'); c.width = c.height = s; return c.getContext('2d', { willReadFrequently: true })! }

/** Lifts the thing off its two papers, lays it on the card as large as it goes, and leaves a thin margin of paper round it. */
function cut(one: ImageData, two: ImageData, bust: boolean) {
  const S = one.width, a = one.data, b = two.data, n = S * S, [p, q] = PAPERS, full = 255 * (p[0] - q[0] + p[1] - q[1] + p[2] - q[2])
  let x0 = S, y0 = S, x1 = 0, y1 = 0
  const pr = p[0] * 255, pg = p[1] * 255, pb = p[2] * 255
  for (let i = 0; i < n; i++) {
    const j = i * 4, d = Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]), k = Math.min(1, Math.max(0, (1 - d / full) * 1.06 - 0.03))
    // what shines through at the rim is taken out of the colour again
    if (k > 0.01) { a[j] = (a[j] - pr * (1 - k)) / k; a[j + 1] = (a[j + 1] - pg * (1 - k)) / k; a[j + 2] = (a[j + 2] - pb * (1 - k)) / k }
    a[j + 3] = k * 255
    if (k < 0.3) continue
    const x = i % S, y = (i / S) | 0
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  const src = sheet(S)
  src.putImageData(one, 0, 0)
  const w = x1 - x0 + 1, h = y1 - y0 + 1
  // a bust keeps the scale it was taken in and runs out of the card at the bottom; anything else stands on the lower edge
  const k = bust ? SIZE / S : (SIZE - MARGIN * 2) / Math.max(w, h)
  const X = bust ? 0 : (SIZE - w * k) / 2 - x0 * k, Y = bust ? 0 : SIZE - MARGIN - h * k - y0 * k
  const out = sheet(SIZE)
  out.imageSmoothingQuality = 'high'
  // halved first: from there on the browser averages well
  const mid = sheet(S >> 1)
  mid.imageSmoothingQuality = 'high'
  mid.drawImage(src.canvas, 0, 0, S >> 1, S >> 1)
  const lay = (dx: number, dy: number) => out.drawImage(mid.canvas, X + dx, Y + dy, S * k, S * k)
  for (let i = 0; i < 24; i++) lay(Math.cos((i / 24) * TAU) * MARGIN * 0.8, Math.sin((i / 24) * TAU) * MARGIN * 0.8)
  if (bust) for (let i = 0; i < 4; i++) lay(((i % 2) * 2 - 1) * MARGIN * 0.8, MARGIN * 2)
  out.globalCompositeOperation = 'source-in'; out.fillStyle = '#f6ead0'; out.fillRect(0, 0, SIZE, SIZE)
  out.globalCompositeOperation = 'source-over'
  lay(0, 0)
  return out.canvas
}
