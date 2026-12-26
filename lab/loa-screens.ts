/**
 * The screens of Loa Thành on the bench: a mock host over the real rules (commands work and refuse honestly), time stands still.
 *
 *   L.go('mo' | 'dung' | 'sach' | 'cay' | 'tuong' | 'thang' | 'thua')      L.night(0..1)
 *   L.make({ day, level, points, learnt, mates, coins, saved })             another situation
 *   L.key('KeyQ')    a key, the way the page passes it on                  L.say: what the screens asked for
 *   lab/loa-screens.html?night=1            by lamp light; ?nen=name another picture behind (.shots/loa/manHinh/name.jpg)
 */
import '../src/fonts.css'
import { clamp } from '../src/core/math.ts'
import { Skins } from '../src/ui/skin.ts'
import { el } from '../src/ui/dom.ts'
import type { Form, LKit } from '../src/loa/ui/kit.ts'
import { makeScreens } from '../src/loa/ui/screens.ts'
import { HEROES, type HeroId, type Host, type Screen, type Settings } from '../src/loa/core/types.ts'
import { SELF_TREE } from '../src/loa/core/self.ts'
import { HERO } from '../src/loa/core/heroes.ts'
import { Sim } from '../src/loa/sim/sim.ts'

const q = new URLSearchParams(location.search)
const L: Record<string, unknown> = { say: [] as string[] }
;(globalThis as Record<string, unknown>).L = L
const log = (v: string) => { (L.say as string[]).push(v) }

let sim = new Sim(7), night = +(q.get('night') ?? 0), saved: { day: number } | null = null
const settings: Settings = { music: 0.7, sfx: 0.85, quality: 'auto', shake: true, fps: false }

interface Made { day?: number; level?: number; points?: number; /** how many talents he has, in an order that is allowed */ learnt?: number; /** those with us, those met; the rest unknown */ ours?: number; met?: number; coins?: number; saved?: number }
function make(o: Made = {}) {
  sim = new Sim(7)
  const s = sim.s, me = s.self
  s.day = o.day ?? 6; s.killed = 1284; s.stock.tien = o.coins ?? 128
  me.level = o.level ?? 9; me.xp = 260; me.x = 6; me.z = 9
  me.points = 99
  const learn = (pts: number, list: typeof SELF_TREE, got: string[], f: (id: string) => boolean) => { for (let i = 0; i < pts;) { const t = list.find(t => !got.includes(t.id) && t.need.every(n => got.includes(n)) && t.icon !== 'sao' && t.col < 4.2); if (!t || !f(t.id)) break; i++ } }
  learn(o.learnt ?? 9, SELF_TREE, me.learnt, id => sim.learn('self', id))
  me.points = o.points ?? 3
  s.mates.forEach((m, i) => {
    const h = HERO[m.id]
    if (i < (o.ours ?? 7)) {
      Object.assign(m, { state: i === 4 ? 'nga' : 'theo', level: 2 + ((i * 3) % 6), xp: 20 + i * 9, points: 99, hp: h.base.hp * (0.5 + (i % 4) * 0.16), maxHp: h.base.hp })
      learn(2 + (i % 4), h.tree, m.learnt, id => sim.learn(m.id, id))
      m.points = i % 3 === 0 ? 2 : 0; m.order = (['theo', 'giu', 'lam'] as const)[i % 3]; m.done = h.wish.n
      m.hp = m.maxHp * (0.55 + (i % 4) * 0.15)
    } else if (i < (o.ours ?? 7) + (o.met ?? 3)) Object.assign(m, { state: 'gap', done: Math.floor(h.wish.n * 0.4) })
  })
  s.seats = 8; saved = o.saved ? { day: o.saved } : null
  sim.drain()
}
make()

let kit: LKit, now: Screen = 'choi'
const show = (s: Screen) => { now = s; log('show ' + s); ui.screen(s) }
const no = () => {}
const host = {
  get s() { return sim.s }, get cmd() { return sim }, get w() { return sim.w },
  settings, applySettings() { log('settings') },
  get screen() { return now }, show,
  start() { log('start') }, saved: () => saved, resume() { log('resume') }, retry() { log('retry') }, goEndless() { log('goEndless') }, toTitle() { log('toTitle'); show('mo') },
  plan: () => null, choose: no, turn: no, place: no, opened: () => -1, open: no, talking: () => null, talk: no, near: () => null, use: no, dash: no, stick: no, fire: no, skill: no,
  night: () => night, fps: 60, get touch() { return kit.touch }, project: () => ({ x: 0, y: 0, on: false }),
} as unknown as Host

const root = el('div', 'gn', document.getElementById('ui')!), skins = new Skins(root)
kit = { root, host, skins, w: 0, h: 0, u: 1, form: 'rong', touch: matchMedia('(pointer: coarse)').matches, tap: k => log('tap ' + k) }
const fit = () => {
  const w = (kit.w = innerWidth), h = (kit.h = innerHeight), form: Form = h < 500 && w > h ? 'thap' : w < 640 ? 'doc' : 'rong'
  kit.form = form; kit.u = form === 'rong' ? clamp(Math.min(w / 1440, h / 810), 0.86, 2.4) : 1
  root.style.setProperty('--u', kit.u.toFixed(3) + 'px')
}
addEventListener('resize', fit); fit()
skins.night(night)
const ui = makeScreens(kit)
root.append(ui.el)
addEventListener('keydown', e => log(`key ${e.code} ${ui.key(e)}`))

L.go = (s: Screen, who?: HeroId) => (who ? ui.general(who) : show(s))
L.night = (v: number) => { night = v }
L.make = (o: Made) => { make(o); show(now) }
L.key = (code: string) => dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }))
L.kit = kit; L.ui = ui; L.HEROES = HEROES
Object.defineProperty(L, 'sim', { get: () => sim })
document.getElementById('nen')!.style.backgroundImage = `url(../.shots/loa/manHinh/${q.get('nen') ?? 'nen'}.jpg)`

let last = performance.now(), n = 0, t = 0
const loop = (at: number) => {
  const dt = Math.min(0.05, (at - last) / 1000); last = at
  skins.night(night)
  const a = performance.now()
  ui.update(dt)
  for (const e of sim.drain()) ui.on(e)
  t += performance.now() - a; n++
  if (n === 60) { (globalThis as Record<string, unknown>).__stats = { msPerFrame: +(t / n).toFixed(3) }; n = t = 0 }
  ;(globalThis as Record<string, unknown>).__ready = true
  requestAnimationFrame(loop)
}
void document.fonts.load(`900 40px 'Phudu Variable'`, 'Loa Thành').then(() => requestAnimationFrame(loop))
