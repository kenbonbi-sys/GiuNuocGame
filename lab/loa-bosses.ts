/**
 * Bench for the three generals of Loa Thành, and for the chieftain with bare hands and with the axe.
 * Left alone it shows all of them at work, each through his moves in turn.
 *
 *   L.pose('toaDo', { act: 'quay', actT: .7 })        freeze one of them in a state
 *   L.walk('oMaNhi', 3.2, 1.5)                        let him walk for 1.5 s
 *   L.move('thoatHoan', 'bua')                        a whole move as a contact sheet
 *   L.blow('toaDo')   L.die('toaDo')   L.round('toaDo')   L.gaits('toaDo')   L.line()   L.play()
 *   L.hits('tay')   L.hits('riu', 2)   L.gather(0)   L.dodge()   L.tools()     the chieftain
 *   L.tris()                                          triangles and meshes
 */
import { lab } from './kit.ts'
import { makeBoss } from '../src/loa/models/bosses.ts'
import { makeHero, type AnyHero, type AnyWeapon } from '../src/models/hero.ts'
import { BOSS_ACT, FOE } from '../src/loa/core/data.ts'
import type { BossKind } from '../src/loa/core/types.ts'
import type { BossFigure, BossPose } from '../src/loa/models/types.ts'

const L = lab(), KINDS: BossKind[] = ['toaDo', 'oMaNhi', 'thoatHoan'], STEP = 1 / 60
/** seconds from the mark in which the rules carry one the length of a charge (sim/army.ts) */
const RUSH = 0.32
const sheet = document.getElementById('sheet') as HTMLCanvasElement
let night = 0
const nightTo = L.night
L.night = v => { night = v; nightTo(v) }

interface Actor { f: BossFigure; b: BossPose; kind: BossKind }
const cast = new Map<BossKind, Actor>()
const at = (x: number, z: number) => L.ground(x, z)
const fresh = (x = 0, z = 6): BossPose => ({ x, y: at(x, z), z, face: 0, speed: 0, hp: 100, maxHp: 100, hurtT: 9, hitT: 9, age: 5, act: '', actT: 0 })
function get(kind: BossKind) {
  let a = cast.get(kind)
  if (!a) { cast.set(kind, (a = { f: makeBoss(kind), b: fresh(), kind })); L.stage.scene.add(a.f.group) }
  return a
}
let tick: (dt: number) => void = () => {}
let hero = makeHero(), H: AnyHero
L.stage.scene.add(hero.group)
const none = () => { for (const a of cast.values()) a.f.group.visible = false; hero.group.visible = false; sheet.style.display = 'none'; tick = () => {} }

/** one step of the clock for a boss, the way the rules would move him */
function step(a: Actor, dt: number) {
  const { b, kind } = a
  b.age += dt; b.hurtT += dt; b.hitT += dt
  if (b.act) {
    const m = BOSS_ACT[kind][b.act]
    b.actT += dt
    if (b.act === 'lao' && b.actT > m.hit && b.actT < m.hit + RUSH) { b.x += (Math.sin(b.face) * m.len * dt) / RUSH; b.z += (Math.cos(b.face) * m.len * dt) / RUSH }
    if (b.actT > m.dur) b.act = ''
  } else { b.x += Math.sin(b.face) * b.speed * dt; b.z += Math.cos(b.face) * b.speed * dt }
  b.y = Math.max(at(b.x, b.z), at(0, 6) - 3)
  a.f.update(dt, b, night)
}
const run = (a: Actor, secs: number) => { for (let i = 0; i < Math.round(secs / STEP); i++) step(a, STEP) }
function set(kind: BossKind, s: Partial<BossPose> = {}) {
  const a = get(kind)
  Object.assign(a.b, fresh(s.x, s.z), s)
  a.f.group.visible = true
  return a
}

// ---- pictures
const cam = { d: 17, pitch: 0.42, yaw: 0.6, lift: 1.9 }
const look = (x: number, y: number, z: number, o: Partial<typeof cam> = {}) => { const c = { ...cam, ...o }; L.cam(x, y + c.lift, z, c.d, c.pitch, c.yaw) }
/** n cells, `f` sets each one up; the middle of the picture is cut out */
function film(n: number, cols: number, f: (i: number) => string | void, crop = 0.62) {
  const src = L.stage.renderer.domElement, rows = Math.ceil(n / cols), g = sheet.getContext('2d')!, k = src.width / innerWidth
  sheet.width = innerWidth; sheet.height = innerHeight; sheet.style.display = 'block'
  const cw = sheet.width / cols, ch = sheet.height / rows, h = innerHeight * crop, w = Math.min(innerWidth, (h * cw) / ch), hh = (w * ch) / cw
  for (let i = 0; i < n; i++) {
    const say = f(i)
    L.rig.apply(0); L.stage.render(STEP)
    g.drawImage(src, ((innerWidth - w) / 2) * k, ((innerHeight - hh) / 2) * k, w * k, hh * k, (i % cols) * cw, Math.floor(i / cols) * ch, cw - 2, ch - 2)
    g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.fillText(say ?? String(i), (i % cols) * cw + 6, Math.floor(i / cols) * ch + 16)
  }
}

Object.assign(L, {
  none, cast, get,
  pose(kind: BossKind, s: Partial<BossPose> = {}, o: Partial<typeof cam> = {}) {
    none()
    const a = set(kind, { ...s, act: '', actT: 0 })
    run(a, 1.2)
    if (s.act) { a.b.act = s.act; a.b.actT = 0; while (a.b.actT < (s.actT ?? 0) - 1e-4) step(a, STEP) }
    look(a.b.x, a.b.y, a.b.z, o)
  },
  walk(kind: BossKind, speed: number, secs: number, o: Partial<typeof cam> = {}) { none(); const a = set(kind, { speed, x: -3 }); run(a, secs); look(a.b.x, a.b.y, a.b.z, o) },
  /** from all sides */
  round(kind: BossKind, o: Partial<typeof cam> = {}, s: Partial<BossPose> = {}) { none(); const a = set(kind, s); run(a, 3); film(8, 4, i => { look(a.b.x, a.b.y, a.b.z, { ...o, yaw: (i * Math.PI) / 4 }) }) },
  /** two steps of a walk, two of a run */
  gaits(kind: BossKind, o: Partial<typeof cam> = {}, v: [number, number] = [FOE[kind].speed, 14]) {
    none()
    const a = set(kind, { face: Math.PI / 2, x: -8, z: 12 })
    let was = -1
    film(16, 8, i => {
      const r = Math.floor(i / 8)
      if (r !== was) { was = r; Object.assign(a.b, fresh(-8, 12), { face: Math.PI / 2, speed: v[r] }); run(a, r ? 0.8 : 1.5) } else run(a, r ? 0.055 : 0.125)
      look(a.b.x, a.b.y, a.b.z, { yaw: 0.25, ...o }); return (r ? 'chạy ' : 'đi ') + v[r]
    }, 0.72)
  },
  move(kind: BossKind, act: string, n = 16, o: Partial<typeof cam> = {}, s: Partial<BossPose> = {}) {
    none()
    const m = BOSS_ACT[kind][act], a = set(kind, { speed: 0, ...s })
    run(a, 1)
    a.b.act = act; a.b.actT = 0
    // the eighth picture is the blow itself
    const mark = Math.round(n * 0.45), times = Array.from({ length: n }, (_, i) => (i <= mark ? (i / mark) * m.hit : m.hit + ((i - mark) / (n - 1 - mark)) * (m.dur + 0.25 - m.hit)))
    let t = 0
    film(n, Math.ceil(n / 2), i => {
      while (t < times[i] - STEP / 2) { step(a, STEP); t += STEP }
      look(a.b.x, a.b.y, a.b.z, o)
      return `${act} ${t.toFixed(2)}${i === mark ? '  TRÚNG' : ''}`
    }, 0.8)
  },
  blow(kind: BossKind, o: Partial<typeof cam> = {}) {
    none()
    const a = set(kind)
    run(a, 1); a.b.hitT = 0; run(a, FOE[kind].gap); let t = 0
    a.b.hitT = 0
    const T = [0, 0.05, 0.1, 0.15, 0.25, 0.5, 0.9, FOE[kind].gap - 0.02]
    film(16, 8, i => { if (i === 8) { a.b.hitT = 0; t = 0 } while (t < T[i % 8] - STEP / 2) { step(a, STEP); t += STEP } look(a.b.x, a.b.y, a.b.z, o); return `đòn ${i < 8 ? 'A' : 'B'} ${t.toFixed(2)}` }, 0.8)
  },
  die(kind: BossKind, o: Partial<typeof cam> = {}, secs = 3) {
    none()
    const a = set(kind)
    run(a, 1); let k = 0
    film(16, 8, i => { while (k < i / 15 - 1e-4) { k = Math.min(1, k + STEP / secs); a.f.die(STEP, k) } look(a.b.x, a.b.y, a.b.z, o); return `ngã ${k.toFixed(2)}` }, 0.86)
  },
  line(o: Partial<typeof cam> = {}) {
    none()
    KINDS.forEach((k, i) => run(set(k, { x: (i - 1) * 5.4 + 1.2, z: 6 }), 2))
    show({ weapon: 'tay', x: -7.2, z: 6.5 }, 1)
    look(-0.4, at(0, 6), 6, { d: 34, yaw: 0, ...o })
  },
  tris() {
    const out: Record<string, string> = {}
    for (const k of KINDS) { let n = 0, m = 0; get(k).f.group.traverse(o => { const g = (o as import('three').Mesh).geometry; if (g) { m++; n += (g.index?.count ?? g.attributes.position.count) / 3 } }); out[k] = `${Math.round(n)} tam giác, ${m} mảnh` }
    return out
  },
  /** seconds it takes to make them, and to move one for a thousand frames */
  cost() {
    const out: Record<string, number> = {}
    for (const k of KINDS) { let t = performance.now(); const f = makeBoss(k); out[k + ' dựng ms'] = Math.round(performance.now() - t); const b = { ...fresh(), speed: 3 }; t = performance.now(); for (let i = 0; i < 1000; i++) f.update(1 / 60, b, 0); out[k + ' ms/khung'] = +((performance.now() - t) / 1000).toFixed(3) }
    return out
  },
})

// ---- the chieftain
interface Play extends Partial<AnyHero> { every?: number; chop?: number; night?: number; way?: number }
function show(o: Play, secs = 0) {
  L.stage.scene.remove(hero.group)
  hero = makeHero(); L.stage.scene.add(hero.group)
  const x = o.x ?? 0, z = o.z ?? 6
  H = { x, y: at(x, z), z, face: 0, speed: 0, hp: 5, maxHp: 5, down: 0, dash: 0, dashCd: 0, weapon: 'tay', wade: 0, gather: -1, sinceShot: 9, hurtT: 9, ...o } as AnyHero
  heroRun(secs, o)
}
function heroRun(secs: number, o: Play) {
  for (let i = 0; i < Math.round(secs / STEP); i++) {
    H.sinceShot += STEP; H.hurtT += STEP
    if (o.every && H.sinceShot >= o.every) H.sinceShot = 0
    if (o.chop) { H.gather = 0; H.beat = o.chop; H.chopT = ((H.chopT ?? 0) + STEP) % o.chop }
    H.x += Math.sin(H.face) * H.speed * STEP; H.z += Math.cos(H.face) * H.speed * STEP; H.y = at(H.x, H.z)
    hero.update(STEP, H, night)
  }
}
const heroLook = (o: Partial<typeof cam> = {}) => look(H.x, H.y, H.z, { d: 15, lift: 1.5, ...o })
function heroFilm(o: Play, lead: number, times: number[], c: Partial<typeof cam> = {}, say = '') {
  none(); show(o, lead)
  let t = 0
  film(times.length, times.length / 2, i => { heroRun(times[i] - t, o); t = times[i]; heroLook(c); return `${say} ${t.toFixed(2)}` }, 0.8)
}
Object.assign(L, {
  hero: () => H, show(o: Play, secs = 1, c: Partial<typeof cam> = {}) { none(); show(o, secs); heroLook(c) },
  /** standing, ready, two blows, running */
  hits(weapon: AnyWeapon, tool = 1, c: Partial<typeof cam> = {}) {
    none(); show({ weapon, tool: tool as 0 }, 0.8)
    const every = weapon === 'tay' ? 0.5 : 0.55, T = [0, 0.04, 0.08, 0.14, 0.22, 0.34, 0.48]
    let t = 0, n = 0
    film(24, 8, i => {
      const r = Math.floor(i / 8), k = i % 8
      if (r < 2) { if (k === 0) return heroLook(c), r ? 'sau đòn' : 'đứng'; if (k === 1) { heroRun(r ? every - t : 0, {}); H.sinceShot = 0; t = 0; n++ } heroRun(T[k - 1] - t, {}); t = T[k - 1]; heroLook(c); return `đòn ${n} ${t.toFixed(2)}` }
      if (k === 0) { H.sinceShot = 9; H.speed = 6.4; H.face = Math.PI / 2; H.x = -8; H.z = 12; heroRun(0.6, {}) } else if (k === 4) { heroRun(0.06, {}); H.sinceShot = 0 } else heroRun(0.06, {})
      heroLook(c); return 'chạy'
    }, 0.8)
  },
  gather(tool = 0, c: Partial<typeof cam> = {}) { heroFilm({ weapon: 'tay', tool: tool as 0, chop: 0.62, chopT: 0 }, 1.24, Array.from({ length: 16 }, (_, i) => i * 0.62 / 8), c, 'gom ' + tool) },
  dodge(c: Partial<typeof cam> = {}) {
    none(); show({ weapon: 'tay', tool: 0, x: -6, z: 12, face: Math.PI / 2, speed: 6, onFoot: true }, 0.5)
    let t = 0
    film(12, 6, i => { const to = i * 0.05; while (t < to - 1e-4) { t += STEP; H.dash = t > 0.1 && t < 0.38 ? 0.38 - t : 0; H.speed = H.dash > 0 ? 19 : t > 0.38 ? 6 : 6; heroRun(STEP, {}) } heroLook(c); return `né ${t.toFixed(2)}` }, 0.8)
  },
  /** the axe of every tier, held ready and at the belt */
  tools(c: Partial<typeof cam> = {}) { none(); film(8, 4, i => { show({ weapon: i < 4 ? 'riu' : 'tay', tool: (i % 4) as 0, alert: true, face: 0.5 }, 1); heroLook(c); return `bậc ${i % 4} ${H.weapon}` }) },
})

/** all three at work, and the chieftain before them. A charge takes one to the other side, where he turns round */
function play() {
  none()
  const all = KINDS.map((k, i) => ({ a: set(k, { x: (i - 1) * 7, z: -4 }), t: i * 0.7, n: i }))
  show({ weapon: 'riu', tool: 2, x: 3.5, z: 14, face: Math.PI }, 0)
  let t = 0
  tick = dt => {
    for (const q of all) {
      const { b, kind } = q.a, list = Object.keys(BOSS_ACT[kind])
      q.t += dt
      if (!b.act && q.t > 3) { b.act = list[q.n++ % list.length]; b.actT = 0; q.t = 0 } else if (!b.act && q.t > 1.6 && Math.abs(b.z) > 3) b.face = b.z > 0 ? Math.PI : 0
      step(q.a, dt)
    }
    t += dt; H.sinceShot += dt; H.hurtT += dt
    if (t % 4 < 2.5 && H.sinceShot > 0.55) H.sinceShot = 0
    hero.update(dt, H, night)
  }
}
L.onFrame.push(dt => tick(dt))
L.cam(0, at(0, 6) + 1, 4, 52, 0.62, 0)
play()
Object.assign(L, { play })
