/**
 * Teaches by doing. One light goes from thing to thing through the first day and night and waits at each for the deed;
 * by day the clock stands still meanwhile, by night the fight all but stops. Later, one line the first time something new matters.
 */
import type { Hint, Lit, Near, Plan, TourPage } from '../ui/host.ts'
import type { GameState, SimEvent } from '../core/types.ts'
import { BUILD, afford } from '../core/data.ts'
import type { Bot } from '../sim/bot.ts'
import type { Sim } from '../sim/sim.ts'
import type { Fx } from '../fx/index.ts'
import { store } from './store.ts'

type Spot = { x: number; z: number } | null
/** what the light shows right now: it follows what the player does */
interface Said { text: string; keys?: string[]; lit: Lit; /** how dark the rest is */ dim?: number; block?: boolean; tap?: boolean; /** where the hero should walk */ go?: Spot }
interface Page { id: string; night?: boolean; /** waits for its moment */ when?(t: number): boolean; done(t: number): boolean; say(touch: boolean): Said }
/** what the guide needs from the page around the game */
export interface GuideHost { hint(h: Hint | null): void; tour(p: TourPage | null): void; planning(): Plan | null; near(): Near | null }

const NOTES: Record<string, { text: (touch: boolean) => string; key?: string }> = {
  ban: { text: t => (t ? 'Thủ lĩnh tự bắn quái gần nhất. Kéo cần để né đòn.' : 'Thủ lĩnh tự bắn. Rê chuột vào con nào thì bắn con đó.') },
  nui: { text: t => (t ? 'Kéo nút Nâng Núi tới chỗ quái đông rồi thả tay.' : 'Giữ phím, rê chuột tới chỗ quái đông rồi thả để nâng đất.'), key: 'Q' },
  rut: { text: () => 'Nước đang rút! Quái mắc cạn sẽ yếu đi, và cọc bắt đầu đâm.' },
  lao: { text: t => (t ? 'Bị vây thì bấm Ngựa Sắt để lao ra.' : 'Bị vây thì lao ngựa sắt ra khỏi đám quái.'), key: 'Space' },
  gop: { text: () => 'Cả làng góp thêm tre, đá, đồng. Giữ lại nào!' },
  veTrong: { text: () => 'Quái đang đánh trống! Chạy về sân đình ngay.' },
  phuSa: { text: () => 'Ô bị ngập đêm qua có phù sa: tre đá mọc dày hơn, ruộng được gấp đôi lúa.' },
  ngap: { text: () => 'Ô gạch xanh sẽ ngập đêm nay. Đắp đất cho cao, hoặc để ngập mà đặt cọc.' },
  no: { text: t => (t ? 'Có phép mới: kéo Mưa Nỏ Thần vào đám đông.' : 'Có phép mới: giữ phím để nhắm Mưa Nỏ Thần.'), key: 'E' },
  xich: { text: t => (t ? 'Xích Trống Đồng gom quái lại một chỗ. Đợi chúng dồn đông rồi hãy dùng.' : 'Xích Trống Đồng gom quái lại một chỗ. Đợi chúng dồn đông rồi hãy dùng.'), key: 'R' },
  nangCoc: { text: t => (t ? 'Quái đang bơi trên bãi cọc! Kéo Nâng Núi vào đó, cọc đâm lên liền.' : 'Quái đang bơi trên bãi cọc! Nâng Núi ngay ô đó, cọc đâm lên liền.'), key: 'Q' },
  rong: { text: () => 'Nước dâng cao nhất thì gọi Rồng Hút Nước, cả đàn sẽ mắc cạn.', key: 'F' },
  danh: { text: t => (t ? 'Gõ trống liên tục! Mỗi nhịp núi cao thêm.' : 'Gõ trống liên tục! Mỗi nhịp núi cao thêm.'), key: 'Space' },
}

export class Guide {
  private sim: Sim
  private bot: Bot
  private fx: Fx
  private host: GuideHost
  /** page of the tour, or -1 when there is none */
  private step = -1
  private stepT = 0
  /** seconds since the last page was turned, open or not */
  private restT = 0
  /** ground the camera should keep in sight */
  look: Spot = null
  /** the fight holds its breath while the light is on something */
  still = false
  private from = { x: 0, z: 0 }
  private wood = 0
  private pressed = false
  private cast = false
  private dashed = false
  private page = ''
  /** the light is on */
  private lit = false
  private note = ''
  private noteT = 0
  private queue: string[] = []
  private seen = new Set<string>(store.get<string[]>('da-hoc') ?? [])
  private touch = false
  private shown = ''
  private lookT = 0
  private over: Spot = null
  private site = -1

  constructor(sim: Sim, bot: Bot, fx: Fx, host: GuideHost) { this.sim = sim; this.bot = bot; this.fx = fx; this.host = host }

  setTouch(on: boolean) { this.touch = on; this.shown = ''; this.page = '' }

  /** Hold the clock and start from the first page. */
  begin() {
    const s = this.sim.s
    s.dayLeft = Infinity
    this.from = { x: s.hero.x, z: s.hero.z }; this.wood = s.stock.tre
    this.turn(0)
  }
  /** the page about the tide is open: the ground should show what it says */
  get onTide() { return this.step >= 0 && this.pages[this.step].id === 'nuoc' }
  get teaching() { return this.step >= 0 }
  /** for the pages that only want to be read */
  next() { this.pressed = true }
  /** the player knows the game, or wants to find out alone */
  skip() {
    const s = this.sim.s
    this.stop()
    if (s.phase === 'ngay' && s.dayLeft === Infinity) s.dayLeft = s.dayLength
  }
  stop() { this.step = -1; this.page = ''; this.lit = false; this.look = null; this.still = false; this.fx.pointer(null); this.host.tour(null) }
  private turn(i: number) {
    if (i >= this.pages.length) { this.stop(); return }
    // from the last page of the day into those of the night: until then the player is left alone, and the clock runs
    if (this.pages[i].night && this.sim.s.phase === 'ngay') { const s = this.sim.s; if (s.dayLeft === Infinity) s.dayLeft = s.dayLength; this.free() }
    this.step = i; this.stepT = 0; this.page = ''; this.restT = 0; this.site = -1; this.pressed = false; this.cast = false; this.dashed = false
  }

  private has(kind: 'choiNo' | 'baiCoc') { return this.sim.s.buildings.some(b => b.kind === kind) }
  private nearest(kind: 'tre'): Spot {
    const h = this.sim.s.hero
    let best: Spot = null, bd = Infinity
    for (const n of this.sim.s.nodes) if (n.kind === kind && n.left > 0) { const d = Math.hypot(n.x - h.x, n.z - h.z); if (d < bd) { bd = d; best = n } }
    return best
  }
  private place(kind: 'choiNo' | 'baiCoc'): Spot {
    if (this.site < 0 || !this.sim.canStand(this.site, kind)) this.site = this.bot.site(kind)
    const t = this.sim.board.tiles[this.site]
    return t ? { x: t.cx, z: t.cz } : null
  }
  private wants(kind: 'choiNo' | 'baiCoc') { return afford(this.sim.s.stock, BUILD[kind].cost[0]) }

  private free() { this.note = 'trong'; this.noteT = 11; this.put('trong', 'Chặt thêm, xây thêm. Sẵn sàng thì gióng trống.', 'T') }

  private ground(p: Spot, r: number): Lit { return p ? { at: { x: p.x, y: this.sim.groundY(this.sim.tileAt(p.x, p.z)) + 0.6, z: p.z, r } } : { hero: true } }
  private chop(touch: boolean, why: string): Said {
    const sim = this.sim, near = this.host.near(), n = sim.task >= 0 ? sim.s.nodes[sim.task] : null
    if (n) return { text: 'Đang chặt…', lit: this.ground(n, 3.6), dim: 0.62 }
    const to = this.nearest('tre')
    if (near?.kind === 'tre') return touch ? { text: 'Bấm nút này để chặt', lit: { mark: '.o-nhat' }, block: true } : { text: 'Bấm E để chặt', keys: ['E'], lit: this.ground(to, 3.6) }
    return { text: why, lit: { hero: true, ...this.ground(to, 3.2) }, dim: 0.5, go: to }
  }
  private lay(kind: 'choiNo' | 'baiCoc', key: string, touch: boolean, pick: string, put: string): Said {
    if (!this.wants(kind)) return this.chop(touch, 'Chưa đủ tre, đi chặt thêm')
    if (this.host.planning() !== kind) return { text: touch ? `Chạm để chọn ${pick}` : `Chọn ${pick}`, keys: [key], lit: { mark: 'the:' + kind }, block: true }
    const at = this.place(kind)
    return { text: put, lit: this.ground(at, 4.4), block: true, go: at }
  }
  /** the thick of the enemy, for the light to fall on */
  private crowd(): Lit {
    const e = this.sim.s.enemies.filter(q => q.tile >= 0)
    if (!e.length) return { mark: '.mat' }
    let best = e[0], top = 0
    for (const a of e) { let n = 0; for (const b of e) if (Math.hypot(a.x - b.x, a.z - b.z) < 5) n++; if (n > top) { top = n; best = a } }
    return { at: { x: best.x, y: best.y + 0.6, z: best.z, r: 5 } }
  }
  private seenAt: Lit | null = null

  private pages: Page[] = [
    {
      id: 'di', when: t => t > 2.3, done: () => Math.hypot(this.sim.s.hero.x - this.from.x, this.sim.s.hero.z - this.from.z) > 4,
      say: t => ({ text: t ? 'Kéo ngón tay ở nửa trái màn hình để đi' : 'Đi thử vài bước', keys: ['W', 'A', 'S', 'D'], lit: { hero: true }, dim: 0.6 }),
    },
    { id: 'chat', done: () => this.sim.s.stock.tre >= this.wood + 4 && this.sim.task < 0, say: t => this.chop(t, 'Đi tới bụi tre') },
    { id: 'xay', done: () => this.has('choiNo'), say: t => this.lay('choiNo', '1', t, 'Chòi nỏ', t ? 'Chạm vào ô xanh này để dựng' : 'Bấm vào ô xanh này để dựng') },
    { id: 'coc', when: t => t > 1.1, done: () => this.has('baiCoc'), say: t => this.lay('baiCoc', '2', t, 'Bãi cọc', t ? 'Chạm vào lòng sông, quái sẽ bơi qua đây' : 'Bấm vào lòng sông, quái sẽ bơi qua đây') },
    { id: 'nuoc', when: t => t > 1.1, done: () => this.pressed, say: () => ({ text: 'Đây là con nước và quái đêm nay', lit: { mark: '.bang' }, tap: true }) },
    { id: 'trong', done: () => this.pressed, say: () => ({ text: 'Gióng trống là trời tối', keys: ['T'], lit: { mark: 'trong' }, tap: true }) },
    { id: 'ban', night: true, when: () => this.sim.s.phase === 'dem' && this.sim.s.enemies.some(e => e.tile >= 0), done: () => this.pressed, say: () => ({ text: 'Giữ con số này. Về 0 là mất làng', lit: { mark: '.mat' }, tap: true }) },
    {
      id: 'nui', night: true, when: t => t > 1.5 && this.sim.s.enemies.filter(e => e.tile >= 0).length > 1 && this.sim.s.linh >= 20, done: t => this.cast || t > 40,
      say: t => (t ? { text: 'Kéo nút này về phía quái rồi thả', lit: { mark: '.o-nui' } } : { text: 'Giữ phím, đưa chuột vào đây rồi thả', keys: ['Q'], lit: (this.seenAt ??= this.crowd()), go: this.seenAt.at }),
    },
    { id: 'ngua', night: true, when: t => t > 5, done: t => this.dashed || t > 25, say: t => ({ text: t ? 'Bị vây thì bấm đây để lao ra' : 'Bị vây thì lao ngựa sắt ra', keys: ['Space'], lit: { mark: '.o-ngua' } }) },
    { id: 'rut', night: true, when: () => this.sim.s.waterV < -0.07 && this.sim.s.enemies.some(e => e.stranded > 0), done: t => this.pressed || t > 6, say: () => ({ text: 'Nước rút, quái mắc cạn. Đánh đi!', lit: (this.seenAt ??= this.crowd()), go: this.seenAt.at, tap: true }) },
  ]

  /** Queue a one-time note. */
  tell(id: keyof typeof NOTES & string) {
    if (this.seen.has(id) || this.queue.includes(id) || this.note === id) return
    this.queue.push(id)
  }

  /** the village chipped in after a lost night: said every time it happens */
  gift() { this.queue.unshift('gop') }

  on(e: SimEvent) {
    const s = this.sim.s
    if (e.t === 'phep') this.cast = true
    else if (e.t === 'lao') this.dashed = true
    if (e.t === 'pha' && e.phase === 'hoangHon') {
      // whatever was left of the day's pages is skipped; the night has its own
      if (this.step >= 0) this.turn(this.pages.findIndex(q => q.night))
      // advice for the day is over with the day
      if (this.note === 'gop' || this.note === 'trong') { this.note = ''; this.put('', '') }
    }
    else if (this.step >= 0) { if (e.t === 'pha' && (e.phase === 'rangDong' || e.phase === 'thua')) this.stop() }
    else if (e.t === 'dotQuai') { this.tell('ban'); if (s.t > 8) this.tell('nui') }
    else if (e.t === 'nuocRut' && s.phase === 'dem' && !s.finale) this.tell('rut')
    else if (e.t === 'tuongDau' && s.hero.hp < 60) this.tell('lao')
    else if (e.t === 'danhTrong' && !s.finale && Math.hypot(s.hero.x, s.hero.z) > 13) this.tell('veTrong')
    else if (e.t === 'pha' && e.phase === 'ngay' && e.night === 2) { this.tell('phuSa'); this.tell('ngap') }
    else if (e.t === 'pha' && e.phase === 'dem') {
      if (s.finale) { this.queue.length = 0; this.note = ''; this.seen.delete('danh'); this.tell('danh') }
      else for (const k of ['no', 'xich', 'rong'] as const) if (s.spells[k].unlocked) this.tell(k)
    }
  }

  private put(id: string, text: string, key?: string) {
    const sig = id + text
    if (sig === this.shown) return
    this.shown = sig
    this.host.hint(id ? { id, text, key: this.touch ? undefined : key } : null)
  }

  update(dt: number, s: GameState) {
    if (this.step >= 0) { this.tour(dt, s); return }
    this.watch(dt, s)
    if (this.note) {
      if ((this.noteT -= dt) <= 0 || (this.note === 'danh' ? !s.finale : s.finale)) { this.note = ''; this.put('', '') }
    } else if (this.queue.length) {
      this.note = this.queue.shift()!
      this.noteT = this.note === 'danh' ? 17 : 6.5
      this.seen.add(this.note); store.set('da-hoc', [...this.seen])
      const n = NOTES[this.note]
      this.put(this.note, n.text(this.touch), n.key)
    }
  }

  /** The best trick in the game is worth pointing at: raise the ground under a crowd that swims over stakes. */
  private watch(dt: number, s: GameState) {
    if (this.note === 'nangCoc') {
      const p = this.over
      this.fx.pointer(p && this.noteT > 0 ? { x: p.x, y: this.sim.groundY(this.sim.tileAt(p.x, p.z)), z: p.z } : null)
      return
    }
    if (this.over) { this.over = null; this.fx.pointer(null) }
    if (this.seen.has('nangCoc') || s.phase !== 'dem' || s.finale || s.night < 2 || this.note || this.queue.length || (this.lookT -= dt) > 0) return
    this.lookT = 0.5
    if (s.linh < s.spells.nui.cost || s.spells.nui.cd > 0) return
    for (const b of s.buildings) {
      if (b.kind !== 'baiCoc' || b.ruined) continue
      let n = 0
      for (const e of s.enemies) if (e.swim && e.tile === b.tile) n++
      if (n >= 3) { this.over = { x: b.x, z: b.z }; this.queue.push('nangCoc'); return }
    }
  }

  private tour(dt: number, s: GameState) {
    const q = this.pages[this.step]
    this.restT += dt
    const open = this.stepT > 0 || !q.when || q.when(this.restT)
    this.still = open && !!q.night
    if (!open) {
      this.page = ''
      if (this.lit) { this.lit = false; this.look = null; this.fx.pointer(null); this.host.tour(null) }
      // between the day and the night the usual line may speak
      if (this.note && (this.noteT -= dt) <= 0) { this.note = ''; this.put('', '') }
      return
    }
    if (this.note) { this.note = ''; this.put('', '') }
    this.stepT += dt
    if (q.done(this.stepT)) {
      // what the tour has shown needs no note later on
      for (const id of [q.id, ...(q.id === 'ngua' ? ['lao'] : [])]) this.seen.add(id)
      this.seenAt = null
      this.turn(this.step + 1)
      if (this.step < 0) store.set('da-hoc', [...this.seen])
      return
    }
    const v = q.say(this.touch), sig = q.id + v.text + JSON.stringify(v.lit)
    if (sig !== this.page) { this.page = sig; this.lit = true; this.host.tour({ id: q.id, text: v.text, keys: v.keys, lit: v.lit, dim: v.dim ?? 0.74, block: v.block, tap: v.tap }) }
    this.look = v.go ?? null
    // the bouncing ball and its trail only where there is a way to walk
    const at = v.lit.hero ? v.go : null
    this.fx.pointer(at && s.phase === 'ngay' ? { x: at.x, y: this.sim.groundY(this.sim.tileAt(at.x, at.z)), z: at.z } : null)
  }
}
