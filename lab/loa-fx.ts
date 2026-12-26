/**
 * Bench for the effects of Loa Thành: the real rules on flat ground, with a shore to the right.
 *   L.ev('trung', { kind: 'phao', r: 3 })   one event at the spot, with sensible defaults
 *   L.skill('song', 'nuoc')                 a move in a dress, thrown by the chieftain through sim/fire.ts
 *   L.boss('oMaNhi', 'bua')                 a move of a general, with its warning
 *   L.crowd(300) / L.crowd(300, true)       invaders or the dead, walking in
 *   L.hold() / L.go() / L.step(.5)          the clock
 *   await L.sheet(fn, [0, .1, .3], { cols, crop, cx, cy })      one effect at those times
 *   await L.grid({ name: fn, ... }, .2, { cols, crop })         many effects at the same age
 *   L.time('ngay' | 'chieu' | 'dem')        light and phase
 *   ?buttons shows a button for everything
 */
import * as THREE from 'three'
import '@fontsource-variable/phudu'
import { Stage, Rig } from '../src/render/stage.ts'
import { U } from '../src/render/uber.ts'
import { Sight } from '../src/render/sight.ts'
import { Geo } from '../src/render/geo.ts'
import { Batches } from '../src/view/batch.ts'
import { Ground, sunSpan } from '../src/loa/view/ground.ts'
import { Sim, STEP } from '../src/loa/sim/sim.ts'
import { LoaFx } from '../src/loa/fx/fx.ts'
import { foeModel } from '../src/loa/models/foes.ts'
import { BOSS_ACT, FOE, WORK } from '../src/loa/core/data.ts'
import { HERO } from '../src/loa/core/heroes.ts'
import { FOES, HALF, N, isBoss, type BossKind, type Ev, type EvOf, type FoeKind, type MoveKind, type Phase, type Skill, type Work, type WorkKind } from '../src/loa/core/types.ts'

const g = globalThis as Record<string, unknown>
const stage = new Stage(document.getElementById('c') as HTMLCanvasElement), rig = new Rig(stage.camera)
const sim = new Sim(1), { w } = sim, { s } = w
{
  // flat, and a beach that runs into the river east of x = 26
  const h = w.land.h, M = N + 1
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = i * 2 - HALF; h[j * M + i] = x < 26 ? 1.2 : Math.max(-3.4, 1.2 - (x - 26) * 0.28) }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * 2 - HALF; w.land.biome[j * N + i] = x < 24 ? 2 : x < 31 ? 1 : 0 }
  s.wilds.length = 0
}
const ground = new Ground(w.land)
stage.scene.add(ground.mesh); stage.setShore(ground.shoreTex, 0, 0, ground.shoreSide, ground.shoreMax)
const fx = new LoaFx(stage, (x, z) => w.land.y(x, z))

// ---- stand-ins
const man = (coat: 'son' | 'cham' | 'lam', big = 1) => { const q = new Geo(); q.at([0, 0, 0], () => q.cyl(0.24, 0.36, 1.15, 9, coat, { flat: false }).ball(0.36, 1, 'daNguoi', { p: [0, 1.45, 0], flat: false }).cone(0.46, 0.34, 10, 'rom', { p: [0, 1.66, 0], flat: false }).box(0.08, 1.5, 0.08, 'thep', { p: [0.42, 0.8, 0.1] }), [0, 0, 0], big); return q.build() }
const house = new Geo().box(5, 2.2, 5, 'go', { p: [0, 1.1, 0] }).cone(4.3, 2.6, 4, 'rom', { p: [0, 2.2, 0], r: [0, Math.PI / 4, 0] })
type Key = 'self' | 'mate' | 'boss' | 'house' | 'wall' | `${FoeKind}` | `${FoeKind} fallen`
const all = new Batches<Key>(stage.scene, k => {
  if (k === 'self') return man('son', 1.1)
  if (k === 'mate') return man('cham', 1.1)
  if (k === 'boss') return man('lam', 2.4)
  if (k === 'house') return house.build()
  if (k === 'wall') return new Geo().box(2, 2.6, 1, 'tre', { p: [0, 1.3, 0] }).build()
  const [a, b] = k.split(' ') as [Exclude<FoeKind, BossKind>, string?]
  return b ? foeModel(a).fallen : foeModel(a).geo
}, 0)

// ---- the clock
let held = false, owed = 0, hour: Phase = 'sang'
const evs: Record<string, number> = {}
const tick = (dt: number) => {
  owed += dt
  // the hour stands still here: the rules may not turn the day
  for (; owed >= STEP; owed -= STEP) { sim.step(STEP); s.phase = hour; s.left = Infinity; s.t = 1; for (const e of sim.drain()) { if (e.t === 'pha') continue; evs[e.t] = (evs[e.t] ?? 0) + 1; fx.on(e) } }
  s.self.y = w.land.y(s.self.x, s.self.z)
}
const place = () => {
  const h = Math.cos(rig.pitch) * rig.dist
  Object.assign(stage.sunAt, { x: rig.x - Math.sin(rig.yaw) * h * 0.08, z: rig.z - Math.cos(rig.yaw) * h * 0.08, span: sunSpan(rig.dist) })
  U.uLampAt.value.set(rig.x, rig.z)
  Sight.look(stage.camera)
  ground.near(rig.x, rig.z, rig.dist / 62, U.uTime.value); ground.see(); stage.mirror = ground.water
  all.begin()
  if (s.self.down <= 0) all.get('self').push(s.self.x, s.self.y, s.self.z, s.self.face)
  for (const m of s.mates) if (m.state === 'theo') all.get('mate').push(m.x, w.land.y(m.x, m.z), m.z, m.face)
  const f = s.foes
  for (let i = 0; i < f.n; i++) { const k = FOES[f.kind[i]]; all.get(isBoss(k) ? 'boss' : k).push(f.x[i], f.y[i], f.z[i], f.face[i], 1, 1, 1, Math.max(0, 1 - f.hurtT[i] * 7), f.seed[i] * 9, isBoss(k) ? 0 : foeModel(k).pace * Math.min(1, f.speed[i])) }
  for (const b of s.bodies) if (!b.by && !isBoss(b.kind)) all.get(`${b.kind} fallen`).push(b.x, b.y, b.z, b.face)
  for (const b of s.works) if (!b.ruined) { const i = WORK[b.kind]; all.get(b.kind === 'luy' ? 'wall' : 'house').push(b.x, w.land.y(b.x, b.z), b.z, b.turn * Math.PI / 2, b.kind === 'luy' ? 1 : i.w / 3) }
  all.end()
}
const raw = stage.render.bind(stage)
const film = stage as unknown as { flash: number; flashRate: number }
const at = () => ({ x: rig.x, z: rig.z, r: rig.dist * 0.56 })
let worst = 0, spent = 0, frames = 0
const update = (dt: number) => { const t = performance.now(); fx.update(dt, w, at()); const d = performance.now() - t; spent += d; frames++; if (d > worst) worst = d; rig.shake(fx.shake); fx.shake = 0 }
const step = (t: number) => { for (let left = t; left > 1e-6; left -= 1 / 60) { const dt = Math.min(1 / 60, left); tick(dt); update(dt); U.uTime.value += dt; film.flash = Math.max(0, film.flash - dt * film.flashRate * Math.max(film.flash, 0.25)) } }

// ---- what can be fired
const SPOT = { x: 4, z: 6 }
const Y = (x: number, z: number) => Math.max(w.land.y(x, z), 0)
type Any = Record<string, unknown>
/** an event with what it usually says, at the spot */
const event = (t: Ev['t'], o: Any = {}): Ev => {
  const x = (o.x as number) ?? SPOT.x, z = (o.z as number) ?? SPOT.z, y = Y(x, z), p = { x, y, z }
  const D: Record<string, Any> = {
    ban: { kind: 'no', x: x - 9, y: y + 2.6, z: z - 2, tx: x, ty: y + 1, tz: z, dur: 0.3 }, phunLua: { x: x - 4, y: y + 1.2, z, dx: 1, dz: 0, r: 8 },
    trung: { ...p, y: y + ((o.r as number) > 0 ? 0 : 1.3), kind: 'no', dmg: 24, r: 0, crit: false, foe: -1, mine: false, dx: 1, dz: 0 }, chem: { ...p, y: y + 1.2, who: 'self', face: 0.6, r: 2.3 },
    chet: { ...p, kind: 'bo', mine: false, body: true }, xacDay: { ...p, big: false }, xacGom: { ...p, by: 1 }, xacThieu: { ...p, n: 3, coins: 9 }, roi: { ...p, res: 'tien', n: 5 },
    gat: { ...p, kind: 'cay', res: 'go', n: 4, done: false, self: true }, cung: { ...p, need: 2 }, gop: { res: 'go', n: 4 }, xay: { ...p, kind: 'choiNo', level: 1, id: 0 }, thao: { ...p, kind: 'choiNo' }, sua: p,
    danhNha: { ...p, y: y + 1.2, id: 0, kind: 'luy', dmg: 20 }, sapNha: { ...p, id: 0, kind: 'choiNo', level: 1 }, thuLua: { ...p, n: 14 }, dau: { dmg: 14 }, lan: { x: s.self.x, y, z: s.self.z, dx: 1, dz: 0, dur: 0.28, horse: false },
    kn: { ...p, n: 9 }, lenCap: { who: 'self', level: 3 }, hoc: { who: 'self', talent: '' }, gap: { hero: 'leLoi' }, theo: { hero: 'leLoi' }, ngaTuong: { ...p, hero: 'leLoi' }, noi: { hero: 'leLoi', text: '' },
    dungCu: { tier: 2 }, vuKhi: { weapon: 'sung' }, moKhoa: { kind: 'luy' }, thuyen: { gate: 0, x: 27, z: 4, yaw: -Math.PI / 2 }, dot: { n: 60, gate: 0 }, bossDen: { ...p, kind: 'toaDo' },
    bossDon: { ...p, kind: 'oMaNhi', act: 'bua', r: 5, dx: 0, dz: 1 }, tuVa: { early: 0.5 }, pha: { phase: 'dem', day: 1 }, khong: { why: 'thieu' },
  }
  return { t, ...(D[t] ?? {}), ...o } as Ev
}
const ev = (t: Ev['t'], o: Any = {}) => fx.on(event(t, o))
const MOVES: Record<MoveKind, Partial<Skill>> = {
  mua: { r: 5, dur: 2.2, count: 14 }, lao: { r: 3, len: 12 }, quay: { r: 4.8 }, xuyen: { r: 3, len: 24 }, giam: { r: 6, dur: 2 }, hich: { r: 8, dur: 5, power: 0.3 }, chua: { r: 7 }, khieu: { r: 7, dur: 4 },
  coc: { r: 4, len: 11, count: 8, dur: 5 }, lua: { r: 5, dur: 5 }, song: { r: 5, len: 18 }, goi: { r: 3, len: 18, count: 3, dur: 9 },
}
const LOOKS: Skill['look'][] = ['vang', 'lua', 'nuoc', 'ngoc', 'son', 'la']
/** thrown by the chieftain from left of the spot toward the right */
const skill = (move: MoveKind, look: Skill['look'] = 'vang', o: Partial<Skill> & { x?: number; z?: number; dx?: number; dz?: number } = {}) => {
  const far = ['lao', 'xuyen', 'song', 'goi', 'mua', 'lua', 'coc'].includes(move), k: Skill = { id: 't', name: '', text: '', move, cd: 1, power: 20, r: 4, len: 0, dur: 0, count: 1, look, ...MOVES[move], ...o }
  const x = o.x ?? (far ? SPOT.x - 8 : SPOT.x), z = o.z ?? SPOT.z, dx = o.dx ?? 0.94, dz = o.dz ?? 0.34
  Object.assign(s.self, { x, z, y: Y(x, z), face: Math.atan2(dx, dz) })
  fx.on({ t: 'chieu', who: 'self', skill: k, x, y: Y(x, z), z, dx, dz })
  w.fire.cast('self', k, x, z, x + dx * 9, z + dz * 9, 1)
}
/** one of theirs, standing still where he is put, drawing back for this move */
const boss = (kind: BossKind, act: string, dx = -0.8, dz = 0.6) => {
  clearFoes(); w.army.spawn(kind, 1, SPOT.x, SPOT.z, 0)
  const c = s.chiefs[s.chiefs.length - 1]
  if (c) Object.assign(c, { act, actT: 0, dx, dz })
}
const clearFoes = () => { while (s.foes.n) { s.foes.hp[0] = 0; s.foes.n--; const i = s.foes.n; for (const k of Object.values(s.foes)) if (ArrayBuffer.isView(k)) (k as unknown as number[])[0] = (k as unknown as number[])[i] } s.chiefs.length = 0; s.bodies.length = 0 }
const crowd = (n = 200, dead = false, x = SPOT.x, z = SPOT.z - 6, spread = 11) => { const k: [FoeKind, number][] = dead ? [['xac', 0.8], ['xacGiap', 0.12], ['xacKy', 0.08]] : [['bo', 0.62], ['cung', 0.18], ['khien', 0.12], ['ky', 0.08]]; for (const [a, q] of k) w.army.spawn(a, Math.round(n * q), x, z, spread) }
const bodies = (n = 60, x = SPOT.x, z = SPOT.z, r = 9) => { for (let i = 0; i < n; i++) { const a = i * 2.4, d = r * Math.sqrt((i + 0.5) / n); w.dead.fall(i % 7 ? 'bo' : 'ky', x + Math.cos(a) * d, z + Math.sin(a) * d, a) } }
const work = (kind: WorkKind, x: number, z: number, level = 1): Work => { const b = { id: s.works.length, kind, level, x, z, turn: 0, hp: 200, maxHp: 200, aim: 0, sinceShot: 9, age: 9, hurtT: 9, ruined: false, t: 0 } as Work; s.works.push(b); return b }
const friend = (id: keyof typeof HERO, x: number, z: number) => { const m = s.mates.find(q => q.id === id)!; Object.assign(m, { state: 'theo', x, z, y: Y(x, z), hp: 200, maxHp: 200, order: 'giu', postX: x, postZ: z }); return m }
/** a small citadel that shoots, and a crowd that comes at it from above; the chieftain stands before it with his bow */
const battle = (n = 300, dead = false, weapon: typeof s.self.weapon = 'lienChau') => {
  if (!s.works.length) { for (let x = -15; x <= 21; x += 2) if (x < 1 || x > 5) work('luy', x, 5); for (const [k, x, l] of [['choiNo', -10, 1], ['choiNo', 0, 3], ['thanCo', 8, 2], ['mayDa', 16, 2], ['noThan', -17, 1], ['choiNo', 22, 2]] as const) work(k, x, 10, l); for (const b of s.works) w.grid.put(b) }
  for (const b of s.works) b.hp = b.maxHp = 1e6
  crowd(n, dead, 3, -16, 13)
  Object.assign(s.self, { x: 4, z: 3, weapon, face: Math.PI }); w.input.fire = true; s.marks.touch = 1
  friend('leLoi', 7, 2); friend('phamNguLao', 0, 2); friend('nguyenHue', 11, 2)
}
/** the worst there can be: two thousand of them, all skills going, for the price of a frame */
const siege = (n = 2000) => {
  battle(0); for (const [x, z] of [[3, -14], [-22, -10], [24, -12], [0, -30]] as const) crowd(n / 4, false, x, z, 15)
  const again = () => { if (!s.foes.n) return; const m = Object.keys(MOVES) as MoveKind[]; skill(m[(Math.random() * m.length) | 0], LOOKS[(Math.random() * 6) | 0], { x: 4, z: 0, dx: rng(), dz: -0.8 }); setTimeout(again, 260) }
  again()
}
const rng = () => Math.random() * 1.2 - 0.6
const time = (t: 'ngay' | 'chieu' | 'dem', storm = 0) => {
  const v = t === 'dem' ? 1 : 0
  U.uFront.value.set(500, v, v, 0.35); stage.vignette.value = 0.2 + v * 0.32; stage.dusk.value = t === 'chieu' ? 0.85 : 0; stage.storm.value = storm
  s.phase = hour = t === 'dem' ? 'dem' : t === 'chieu' ? 'chieu' : 'sang'
}
const phase = (p: Phase) => { s.phase = hour = p }
const cam = (x: number, z: number, d = 40, pitch = 0.92, yaw = 0) => Object.assign(rig, { x, y: Y(x, z) + 0.8, z, dist: d, pitch, yaw })

// ---- contact sheets
const sheetEl = document.createElement('canvas')
sheetEl.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;background:#111;z-index:5'
document.body.append(sheetEl)
interface Cut { cols?: number; crop?: number; cx?: number; cy?: number }
const draw = () => { rig.apply(0); place(); raw(0) }
const paste = (q: CanvasRenderingContext2D, i: number, cols: number, rows: number, o: Cut, label: string) => {
  const src = stage.renderer.domElement, cw = sheetEl.width / cols, ch = sheetEl.height / rows, crop = o.crop ?? 1, sw = src.width * crop, sh = Math.min(src.height, sw * ch / cw), sx = src.width * (o.cx ?? 0.5) - sw / 2, sy = Math.max(0, Math.min(src.height - sh, src.height * (o.cy ?? 0.5) - sh / 2))
  q.drawImage(src, sx, sy, sw, sh, (i % cols) * cw, Math.floor(i / cols) * ch, cw - 2, ch - 2)
  q.fillStyle = '#fff'; q.font = '17px sans-serif'; q.shadowColor = '#000'; q.shadowBlur = 4; q.fillText(label, (i % cols) * cw + 6, Math.floor(i / cols) * ch + 19); q.shadowBlur = 0
}
const open = () => { held = true; const src = stage.renderer.domElement; sheetEl.width = src.width; sheetEl.height = src.height; sheetEl.style.display = 'block'; return sheetEl.getContext('2d')! }
const wipe = () => { fx.clear(); (w.fire as unknown as { fields: unknown[] }).fields.length = 0; fx.update(0.0001, w, at()); film.flash = 0; rig.apply(9) }
const sheet = (f: () => void, times: number[], o: Cut = {}) => {
  const q = open(), cols = o.cols ?? Math.ceil(Math.sqrt(times.length)), rows = Math.ceil(times.length / cols)
  wipe(); step(0.05); f()
  let t = 0
  times.forEach((a, i) => { step(a - t); t = a; draw(); paste(q, i, cols, rows, o, a.toFixed(2)) })
}
const grid = (list: Record<string, () => void>, age: number | number[], o: Cut = {}) => {
  const q = open(), names = Object.keys(list), cols = o.cols ?? Math.ceil(Math.sqrt(names.length)), rows = Math.ceil(names.length / cols)
  names.forEach((k, i) => { wipe(); step(0.05); list[k](); step(Array.isArray(age) ? age[i % age.length] : age); draw(); paste(q, i, cols, rows, o, k) })
}
const L = {
  battle, siege, stage, rig, fx, sim, w, s, U, THREE, ev, skill, boss, crowd, bodies, work, friend, phase, clearFoes, time, cam, sheet, grid, step, wipe, LOOKS, MOVES, SPOT, evs, BOSS_ACT, FOE,
  hold() { held = true }, go() { held = false; sheetEl.style.display = 'none' },
  /** milliseconds in fx.update: mean and worst since last asked */
  cost() { const o = { mean: +(spent / Math.max(1, frames)).toFixed(3), worst: +worst.toFixed(2), frames, pools: stage.fx.children.filter(c => c.visible).length, foes: s.foes.n, evs: { ...evs } }; spent = frames = worst = 0; for (const k in evs) delete evs[k]; return o },
}
g.L = L

if (location.search.includes('buttons')) {
  const box = document.getElementById('nut')!, add = (n: string, f: () => void) => { const b = document.createElement('button'); b.textContent = n; b.onclick = f; box.append(b) }
  for (const t of ['ngay', 'chieu', 'dem'] as const) add(t, () => time(t))
  add('mua gio', () => { stage.storm.value = stage.storm.value ? 0 : 0.6 }); add('quan', () => crowd(200)); add('xac', () => crowd(200, true)); add('don san', clearFoes)
  let look = 0
  add('ao: vang', function (this: HTMLElement) { look = (look + 1) % 6; box.querySelectorAll('button')[7].textContent = 'ao: ' + LOOKS[look] } as () => void)
  for (const m of Object.keys(MOVES) as MoveKind[]) add(m, () => skill(m, LOOKS[look]))
  for (const t of ['ban', 'phunLua', 'trung', 'chem', 'chet', 'xacDay', 'xacGom', 'xacThieu', 'roi', 'gat', 'cung', 'gop', 'xay', 'thao', 'sua', 'danhNha', 'sapNha', 'thuLua', 'dau', 'nga', 'dayLai', 'lan', 'lenCap', 'hoc', 'gap', 'theo', 'ngaTuong', 'dungCu', 'vuKhi', 'thuyen', 'dot', 'bossDen', 'tuVa'] as Ev['t'][]) add(t, () => ev(t))
  for (const k of ['sung', 'phao', 'da', 'noThan', 'tenGiac', 'daGiac', 'phap'] as EvOf<'ban'>['kind'][]) add('ban ' + k, () => ev('ban', { kind: k, dur: k === 'da' || k === 'daGiac' ? 1.4 : 0.5 }))
  for (const k of ['sang', 'giac', 'chieu', 'dem', 'rangDong', 'thua', 'thang']) add('pha ' + k, () => ev('pha', { phase: k }))
  for (const [k, acts] of Object.entries(BOSS_ACT)) for (const a of Object.keys(acts)) add(k + ' ' + a, () => boss(k as BossKind, a))
}

const size = () => stage.resize(innerWidth, innerHeight)
addEventListener('resize', size); size()
Object.assign(s.self, { x: SPOT.x - 3, z: SPOT.z + 2, weapon: 'riu', hp: 1e6, maxHp: 1e6 })
friend('leLoi', SPOT.x, SPOT.z)
cam(SPOT.x, SPOT.z)
stage.lampsSeen = Sight.lit
let last = performance.now(), acc = 0, n = 0
const loop = (t: number) => {
  const dt = Math.min(0.05, (t - last) / 1000); last = t
  if (!held) { tick(dt); update(dt); rig.apply(dt); place(); raw(dt) }
  acc += dt; n++
  if (acc > 0.5) { g.__stats = { fps: Math.round(n / acc), calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles, foes: s.foes.n }; acc = n = 0 }
  g.__ready = true
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
