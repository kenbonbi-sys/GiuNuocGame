/**
 * The interface over the real stage, fed by a mock host. The rules are real (commands work, refusals are honest) but
 * time stands still unless L.live is set, so every situation can be looked at for as long as needed.
 *
 *   L.go('mo' | 'chon' | 'cach' | 'caidat' | 'dung' | 'thua' | 'thang')
 *   L.go('ngay', { n, tile, rich, left })      a day, standing on a tile: dat song bai tre da dong san nha nha3 do
 *   L.go('dem', { n, t, foes, boss, down })    a night, t seconds in
 *   L.go('danh', { t, lift })                  the last contest
 *   L.say(event)                               an announcement; L.dress(v) 0..1 day to night, L.dusk() the real sweep
 */
import * as THREE from 'three'
import { lab } from './kit.ts'
import { Ui } from '../src/ui/index.ts'
import type { Screen, Settings, UiHost } from '../src/ui/host.ts'
import { Sim, DRAFT, type Foe } from '../src/sim/sim.ts'
import { Bot } from '../src/sim/bot.ts'
import { tideAt } from '../src/sim/nights.ts'
import { LEVEL_H, RIVERS } from '../src/sim/board.ts'
import { BUILD_ORDER } from '../src/core/data.ts'
import type { BuildKind, EnemyKind, SimEvent, Weapon } from '../src/core/types.ts'
import { Rng, clamp, smooth } from '../src/core/math.ts'
import { Portraits } from '../src/view/portrait.ts'
import type { Horde } from '../src/view/horde.ts'
import { buildingModel } from '../src/models/world.ts'
import { swarmModel, type SwarmKind } from '../src/models/swarm.ts'
import { makeBoss, type BossKind } from '../src/models/bosses.ts'
import { Geo } from '../src/render/geo.ts'
import { leafHat, person } from '../src/models/world/people.ts'
import { U } from '../src/render/uber.ts'

const L = lab()
const BOSSES = ['hoTinh', 'mocTinh', 'nguTinh']
const SPENT = [
  { tre: 90, da: 22, dong: 8, lua: 10 }, { tre: 170, da: 62, dong: 40, lua: 24 }, { tre: 262, da: 122, dong: 104, lua: 50 }, { tre: 370, da: 178, dong: 190, lua: 84 },
]

let sim = new Sim(7), night = 0, chosen = 0, now: Screen = 'mo', live = false, save: { night: number; endless: boolean } | null = null
const settings: Settings = { music: 0.7, sfx: 0.85, quality: 'auto', shake: true }

/** Models some of which are still being made: whatever fails is simply left out. */
const attempt = <T>(f: () => T): T | null => { try { return f() } catch { return null } }
const puppets = new Map<string, ReturnType<typeof makeBoss> | null>()
const puppet = (k: EnemyKind) => {
  if (!BOSSES.includes(k)) return null
  if (!puppets.has(k)) puppets.set(k, attempt(() => makeBoss(k as BossKind)))
  const p = puppets.get(k)
  if (!p) throw new Error('not made yet')
  return p
}
const pictures = new Portraits({ puppet } as unknown as Horde)
let pictured = 0

const v3 = new THREE.Vector3()
const host: UiHost = {
  get cmd() { return sim },
  settings,
  applySettings() { L.settings = { ...settings } },
  start() { go('ngay', { n: 1 }) },
  startAt(n) { go('ngay', { n }) },
  saved: () => save,
  resumeSaved() { go('ngay', { n: save?.night ?? 2 }) },
  retry() { go('ngay', { n: sim.s.night }) },
  goEndless() { go('ngay', { n: 6 }) },
  toTitle() { go('mo') },
  pause(on) { show(on ? 'dung' : 'choi') },
  tile: () => (sim.s.phase === 'ngay' && now === 'choi' ? chosen : -1),
  aimed: () => -1, planning: () => null, plan() {}, allowed: t => t > 0, placeHere() {}, opened: () => (sim.s.phase === 'ngay' && now === 'choi' && sim.buildingOn(chosen) ? chosen : -1), open(t) { chosen = t }, near: () => null, use() {}, begin() { go('ngay', { n: 1 }) }, tourNext() {}, tourSkip() {},
  stats: () => ({ nights: sim.s.night, killed: 412, built: 37, impaled: 96, time: 1284 }),
  stick(x, y) { L.stick = [x, y] },
  dash() { sim.dash(0, 1) },
  spell(k, ph, dx, dy) { L.lastSpell = [k, ph, Math.round(dx), Math.round(dy)]; if (ph === 'up') sim.cast(k, sim.s.hero.x, sim.s.hero.z + 6) },
  night: () => night,
  portrait: k => pictures.get(k),
  project(x, y, z) {
    const v = v3.set(x, y, z).project(L.stage.camera), front = v.z < 1, sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (0.5 - v.y * 0.5) * innerHeight
    return { x: front ? sx : innerWidth - sx, y: front ? sy : innerHeight - sy, on: front && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 }
  },
}
const ui = new Ui(document.getElementById('ui')!, host)

// ---- the picture behind

let props: THREE.Object3D[] = []
const put = (geo: THREE.BufferGeometry, x: number, y: number, z: number, yaw = 0, speed = 0) => { props.push(L.put(geo, [[x, y, z]], { yaw, speed })) }
const chief = attempt(() => { const g = new Geo(); person(g, { shirt: 'son', low: 'vang', sash: 'muc' }); leafHat(g); return g.build() })
function dress() {
  for (const p of props) L.stage.scene.remove(p)
  props = []
  const s = sim.s
  for (const t of s.tiles) { t.y = t.level * LEVEL_H; L.terrain.setY(t.id, t.y); L.terrain.setFlood(t.id, s.phase === 'ngay' && s.forecast.peak > t.level + 0.05 ? 1 : 0); L.terrain.setHighlight(t.id, s.phase === 'ngay' && t.id === chosen && now === 'choi' ? 1 : 0) }
  for (const b of s.buildings) {
    const m = attempt(() => buildingModel(b.kind, b.level)), y = s.tiles[b.tile].y
    if (!m) continue
    put(m.base, b.x, y, b.z, b.yaw)
    if (m.head) { const [px, py, pz] = m.head.pivot, a = Math.sin(b.yaw), c = Math.cos(b.yaw); put(m.head.geo, b.x + px * c + pz * a, y + py, b.z - px * a + pz * c, b.yaw) }
  }
  for (const e of s.enemies) {
    if (BOSSES.includes(e.kind)) { const p = attempt(() => puppet(e.kind)); if (p) { p.update(0.1, e, night); L.stage.scene.add(p.group); props.push(p.group) } } else { const m = attempt(() => swarmModel(e.kind as SwarmKind)); if (m) put(m.geo, e.x, e.y, e.z, e.face, 4) }
  }
  if (chief && now !== 'mo') put(chief, s.hero.x, s.hero.y, s.hero.z, s.hero.face)
  L.stage.shore.rebuild(id => s.tiles[id].y > s.water * LEVEL_H + 0.03, true)
}
function look() {
  const h = sim.s.hero, a = innerWidth / innerHeight, wide = clamp(1.15 / a, 1, 1.72), low = clamp(1.3 / a, 1, 2.1), s = sim.s
  if (now === 'mo') {
    // the same frame as src/view/view.ts
    const side = 15 * clamp((a - 1.1) / 0.6), tall = 1 - clamp((a - 0.6) / 0.7), yaw = 0.16
    L.cam(-side * Math.cos(yaw), 11 + tall * 11, side * Math.sin(yaw), 84 * clamp(1.3 / a, 1, 1.75), 0.14 + tall * 0.05, yaw)
  }
  else if (s.finale) { const lift = s.tiles[0].y - 5 * LEVEL_H; L.cam(0, 8 + lift * 0.62, 0, (95 + lift * 1.4) * low, 0.33) } else if (now === 'thang') L.cam(0, 8, 0, 66 * low, 0.25, 0.2)
  else if (now === 'thua') L.cam(0, 7.5, 0, 78 * low, 0.26, 0.1)
  else L.cam(h.x, h.y + 0.8, h.z, 62 * wide, 0.92)
}
/** Everything the picture needs after the state was changed by hand. */
function refresh() { U.uWaterY.value = sim.s.water * LEVEL_H; dress(); look(); ui.update(sim.s, 0.016); for (const e of sim.drain()) if (now !== 'mo') ui.on(e) }

function wear(v: number) {
  night = v
  // the same circle of fire the game sends out from the drum
  if (v > 0 && v < 1) U.uFront.value.set(6 + 54 * v, 1, 0, 0.35)
  else U.uFront.value.set(500, v, v, 0.35)
  L.stage.vignette.value = 0.2 + v * 0.32
}
function show(s: Screen) { now = s; ui.screen(s); refresh() }

// ---- situations

function village(n: number) {
  sim = new Sim(7)
  const s = sim.s
  if (n > 1) {
    s.night = Math.min(n, 5) - 1; sim.openDay()
    attempt(() => Bot.raise(sim, SPENT[Math.min(n, 5) - 2]))
    s.night = n; sim.openDay()
    for (const b of s.buildings) b.age = 9
  }
  sim.drain()
}
type Spot = 'dat' | 'thap' | 'song' | 'bai' | 'tre' | 'da' | 'dong' | 'san' | 'nha' | 'nha2' | 'nha3' | 'do'
function find(spot: Spot) {
  const s = sim.s, b = sim.board.tiles, free = (i: number) => s.tiles[i].building < 0
  if (spot === 'san') return 0
  if (spot === 'tre' || spot === 'da' || spot === 'dong') return b.find(t => t.node === spot && t.cz > 4)?.id ?? b.find(t => t.node === spot)!.id
  // the free tile nearest the camera, on the ring asked for if there is one
  const near = (ok: (t: (typeof b)[number]) => boolean, ring = 0) => { const all = b.filter(t => ok(t) && !t.node && free(t.id)), on = all.filter(t => t.ring === ring); return (on.length ? on : all).sort((p, q) => q.cz - p.cz)[0]?.id ?? 0 }
  if (spot === 'dat' || spot === 'thap') return near(t => t.kind === 'dat', spot === 'dat' ? 2 : 4)
  if (spot === 'song' || spot === 'bai') return near(t => t.kind === spot)
  let h = s.buildings.filter(x => x.kind === 'choiNo').sort((p, q) => q.z - p.z)[0]
  if (!h) { const t = find('dat'); s.unlocked.includes('choiNo') && sim.place(t, 'choiNo', 1); h = s.buildings[s.buildings.length - 1] }
  h.level = spot === 'nha3' ? 3 : spot === 'nha2' ? 2 : 1
  h.ruined = spot === 'do'
  return h.tile
}
interface Opts { n?: number; tile?: Spot; rich?: boolean; left?: number; stock?: Partial<Record<'tre' | 'da' | 'dong' | 'lua', number>>; t?: number; foes?: number; boss?: boolean; down?: boolean; hp?: number; drum?: number; linh?: number; weapon?: Weapon; lift?: number; at?: [number, number] }
function stand(tile: number, at?: [number, number]) {
  const t = sim.board.tiles[tile], h = sim.s.hero
  chosen = tile
  h.x = at ? at[0] : t.cx; h.z = at ? at[1] : t.cz + (tile ? 1.6 : 4)
  h.y = sim.groundY(sim.tileAt(h.x, h.z))
}
const rng = new Rng(5)
/** A crowd on its way up the rivers. */
function horde(n: number, boss: boolean) {
  const s = sim.s
  for (let i = 0; i < n; i++) {
    const f = s.forecast.foes[i % s.forecast.foes.length], river = s.forecast.rivers[i % s.forecast.rivers.length]
    const e = sim.spawn(f.kind, river), d = rng.range(12, 46), a = RIVERS[river].a + rng.range(-0.22, 0.22)
    place(e, Math.cos(a) * d, Math.sin(a) * d)
    if (i % 4 === 0) { e.hp *= rng.range(0.3, 0.8); e.hurtT = 1 }
  }
  if (boss && s.forecast.boss) { const e = sim.spawn(s.forecast.boss, s.forecast.rivers[0]); place(e, -9, 22); e.hp *= 0.62; e.hurtT = 1; e.age = 5 }
}
function place(e: Foe, x: number, z: number) {
  e.x = x; e.z = z; e.tile = sim.tileAt(x, z); e.age = 3
  const g = sim.groundY(e.tile), w = sim.waterY() - DRAFT[e.kind]
  e.y = Math.max(g, w); e.swim = w > g; e.face = Math.atan2(-x, -z)
}

function go(name: string, o: Opts = {}) {
  live = false
  if (name === 'mo' || name === 'chon' || name === 'cach' || name === 'caidat') {
    village(4); now = 'mo'; stand(0); refresh(); show('mo')
    if (name !== 'mo') document.querySelector<HTMLElement>(`[data-mo="${name}"]`)?.click()
    return
  }
  const n = o.n ?? 2
  if (name === 'dung') { if (now !== 'choi') go('ngay', o); show('dung'); return }
  village(n)
  const s = sim.s
  if (name === 'ngay') {
    wear(0)
    s.dayLeft = o.left ?? 41
    s.stock = { tre: 23, da: 9, dong: 4, lua: 12, ...(o.rich ? { tre: 180, da: 90, dong: 60, lua: 70 } : {}), ...o.stock }
    stand(find(o.tile ?? 'dat'), o.at)
    show('choi')
  } else if (name === 'dem') {
    wear(1)
    s.phase = 'dem'; s.t = o.t ?? 14
    s.water = tideAt(s.forecast.tide, s.t); s.waterV = tideAt(s.forecast.tide, s.t + 0.5) - s.water
    s.stock = { tre: 23, da: 9, dong: 4, lua: 12 }
    horde(o.foes ?? 14, o.boss ?? false)
    s.toCome = 31
    s.drumHp = (o.drum ?? 0.86) * s.drumMax
    s.linh = o.linh ?? 52
    if (s.spells.nui) s.spells.nui.cd = 2.1
    const h = s.hero
    h.hp = o.hp ?? 74; h.down = o.down ? 3.6 : 0; h.dashCd = 1.3; h.weapon = o.weapon ?? h.weapon
    stand(find('dat'), o.at)
    show('choi')
  } else if (name === 'danh') {
    wear(1)
    s.night = 5; s.phase = 'dem'; s.drumHp = 700
    s.finale = { t: o.t ?? 0.45, lift: o.lift ?? 2.4, water: 0 }
    s.finale.water = 3.2 + 11.5 * clamp((s.finale.t - 0.08) / 0.84) ** 1.25
    for (const t of sim.board.tiles) s.tiles[t.id].level = t.base + s.finale.lift * [1, 0.72, 0.5, 0.32, 0.16, 0.04][t.ring]
    s.water = s.finale.water
    stand(0)
    show('choi')
  } else if (name === 'thua') {
    wear(1)
    s.phase = 'dem'; s.t = 40; horde(9, o.boss ?? false); s.phase = 'thua'; s.t = 5; s.drumHp = 0; s.water = 6.6
    stand(0)
    show('thua')
  } else if (name === 'thang') {
    wear(0)
    s.phase = 'thang'; s.night = 5
    stand(0)
    show('thang')
  }
}

Object.assign(L, {
  go, ui, host, show, refresh,
  get sim() { return sim }, get s() { return sim.s },
  set save(v: typeof save) { save = v }, get save() { return save },
  say(e: SimEvent) { ui.on(e) },
  dress(v: number) { wear(v) },
  /** run dusk or dawn in real time */
  dusk(to = 1, secs = 2.2) { return new Promise<void>(done => { let t = 0; const from = 1 - to, f = (dt: number) => { t += dt; wear(from + (to - from) * smooth(0, secs, t)); if (t >= secs) { L.onFrame.splice(L.onFrame.indexOf(f), 1); done() } }; L.onFrame.push(f) }) },
  set live(v: boolean) { live = v }, get live() { return live },
  pictured: () => pictured,
  kinds: BUILD_ORDER as BuildKind[],
})

L.onFrame.push(dt => {
  if (pictured < 18) { pictured++; attempt(() => { for (let i = 0; i < 5; i++) pictures.step() }) }
  if (live) {
    sim.step(dt)
    for (const e of sim.drain()) ui.on(e)
    U.uWaterY.value = sim.s.water * LEVEL_H
  }
  ui.update(sim.s, dt)
})
addEventListener('resize', look)
go('mo')
