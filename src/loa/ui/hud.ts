/**
 * The top of the page: what is in the store, the medallion of the day with who comes next or who is left, the general of
 * the enemy. Nothing is shown before it means something: a good never owned has no place, and until the first fire burns
 * the medallion hangs there alone.
 */
import { atWar, coming, danger, gathering, haunted } from '../core/life.ts'
import { FOE, PHASE_NAME, RES_NAME } from '../core/data.ts'
import { clamp } from '../../core/math.ts'
import { FOES, RES, isBoss, isDead, type BossKind, type Ev, type FoeKind, type Gate, type Phase, type Res, type State, type Work } from '../core/types.ts'
import { attr, cssNum, el, flag, press, replay, svg, text } from '../../ui/dom.ts'
import { banner, dial, seal, sheet } from '../../ui/paint.ts'
import type { Tips } from '../../ui/tip.ts'
import { icon, keycap, photo, resIcon } from './icons.ts'
import type { LKit } from './kit.ts'

const RES_SAYS: Record<Res, string> = {
  go: 'Nhặt cành khô, đốn cây.', tre: 'Chặt ở bụi tre.', rom: 'Cắt ngoài đồng cỏ.', da: 'Nhặt đá cuội, đập tảng đá.', dong: 'Đào ở mỏ trên đồi.', sat: 'Đào trên đồi, cần rìu đồng.',
  lua: 'Gặt lúa hoang, làm ruộng. Nuôi dân và kết giao.', tien: 'Khiêng xác giặc về lửa là có tiền.',
}
export const FOE_SAYS: Record<FoeKind, string> = {
  bo: 'Đông, yếu, đi thẳng vào cổng.', cung: 'Đứng xa bắn tới.', ky: 'Rất nhanh, sợ bãi chông.', khien: 'Khiên dày, đi chậm.', xe: 'Húc sập cổng và lũy.', nem: 'Ném đá từ rất xa.', phap: 'Gọi xác dậy giữa ban ngày.',
  soi: 'Đi bầy, cắn rồi lùi.', heo: 'Lao thẳng, tránh sang bên.', ho: 'Rình xa, vồ một cú đau.', casau: 'Nằm im bên bờ nước.',
  xac: 'Chậm, nhưng không biết sợ.', xacKy: 'Vẫn chạy nhanh như lúc sống.', xacGiap: 'Giáp còn nguyên, đánh lâu mới ngã.', xacKhong: 'Cả đống xác dậy thành một.',
  toaDo: 'Tướng giặc. Quay đao và lao tới.', oMaNhi: 'Tướng thủy quân. Gọi mưa tên.', thoatHoan: 'Cầm đầu đại quân.',
}
export const BOSS_TITLE: Record<BossKind, string> = { toaDo: 'Tướng tiên phong', oMaNhi: 'Tướng thủy quân', thoatHoan: 'Trấn Nam Vương' }
const SAYS: Record<Phase, string> = {
  sang: 'Gom, xây, đi tìm bạn. Hết giờ là giặc tới.', giac: 'Giữ lấy lửa. Hết giờ thì giặc rút.', chieu: 'Gom xác về lửa đổi tiền. Bỏ lại bao nhiêu, đêm dậy bấy nhiêu.', dem: 'Xác chưa gom đã dậy. Trời sáng thì chúng tan.',
  rangDong: 'Một ngày mới sắp bắt đầu.', thua: 'Lửa tắt rồi.', thang: 'Giặc lui hết rồi.',
}

interface Cell { n: HTMLElement; num: (v: number) => void; last: number; full: (v: boolean) => void }
interface Stamp { n: HTMLElement; pic: HTMLElement; num: (v: string | number) => void; big: (v: boolean) => void; kind: FoeKind | null }

/** Where they come from: the heart in the middle, one arrowhead per gate. */
function compass(parent: Element) {
  const s = svg('svg', { class: 'l-huong', viewBox: '-25 -25 50 50', 'aria-hidden': 'true' }, parent)
  let arms: { id: number; g: SVGGElement; path: SVGPathElement; on: (v: boolean) => void }[] = []
  return {
    lay(gates: Gate[]) {
      s.innerHTML = '<circle class="l-h-dat" r="12.5"/><circle class="l-h-vong" r="8.2"/><circle class="l-h-tam" r="3"/>'
      arms = gates.map(q => {
        const g = svg('g', { transform: `rotate(${(Math.atan2(q.z, q.x) * 57.296).toFixed(1)})` }, s), path = svg('path', { class: 'l-h-mui', d: 'M7.5 0 17.5 -7.6 17.5 -3.2 25 -4 25 4 17.5 3.2 17.5 7.6Z' }, g)
        return { id: q.id, g, path, on: flag(g, 'co') }
      })
    },
    show(ids: number[]) { for (const a of arms) a.on(ids.includes(a.id)) },
    pulse(id: number) { const a = arms.find(q => q.id === id); if (a) replay(a.path, 'vao') },
  }
}
/** seconds as they are read at a glance */
export const clock = (t: number) => { const n = Math.ceil(t); return n < 100 ? String(n) : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` }

export class Hud {
  readonly el: HTMLElement
  private kit: LKit
  private s: State | null = null
  private cells = {} as Record<Res | 'dan' | 'quan', Cell>
  private store: HTMLElement
  private purse: HTMLElement
  private room: (v: number) => void
  // the medallion
  private bare: (v: boolean) => void
  private face: HTMLElement
  private ring: (v: string) => void
  private num: (v: string) => void
  private long: (v: boolean) => void
  private held: (v: boolean) => void
  private urgent: (v: boolean) => void
  private tab: (v: string) => void
  private left: (v: string) => void
  private right: (v: string) => void
  private fight: (v: boolean) => void
  private steps: ((v: boolean) => void)[]
  private fire: { bar: (v: number) => void; num: (v: number) => void; low: (v: boolean) => void; n: HTMLElement; work: Work | null }
  private ways: ReturnType<typeof compass>
  private way: HTMLElement
  private many: (v: boolean) => void
  private stamps: Stamp[] = []
  private dusk: { n: HTMLElement; load: (v: string) => void; coins: (v: string) => void }
  private count = new Int32Array(FOES.length)
  private tick = 0
  private shown = ''
  private land: unknown = null
  private boss: { n: HTMLElement; pic: HTMLElement; name: (v: string) => void; title: (v: string) => void; hp: (v: number) => void; id: number }
  private mute: HTMLButtonElement
  private people: HTMLButtonElement
  private chart: HTMLButtonElement
  private due: (v: boolean) => void
  private vol = { music: 0.7, sfx: 0.85 }

  constructor(kit: LKit, tips: Tips) {
    this.kit = kit
    const { skins, host } = kit
    this.el = el('div', 'l-tren')

    // ---- goods, and coins on a slip of their own
    const west = el('div', 'l-tay', this.el)
    this.store = el('div', 'l-kho', west)
    skins.add(this.store, sheet({ line: 2.4 }))
    this.purse = el('div', 'l-tui', west)
    skins.add(this.purse, sheet({ line: 2.2, shape: (x, y, w, h) => banner(x, y, w, h, 7) }))
    for (const r of RES) this.cells[r] = this.cell(tips, r, r === 'tien' ? this.purse : this.store)
    this.cells.dan = this.cell(tips, 'dan', this.purse)
    this.cells.quan = this.cell(tips, 'quan', this.purse)
    this.store.hidden = this.purse.hidden = true
    this.room = cssNum(this.store, '--room', 1)

    // ---- the medallion with its two wings
    const b = el('div', 'l-bang', this.el)
    skins.add(b, sheet({ line: 2.6, inner: 2.4, shape: (x, y, w, h) => banner(x, y, w, h, 9) }))
    this.bare = flag(b, 'l-tran')
    const l = el('div', 'l-canh', b)
    this.left = text(el('div', 'l-nhan', l))
    const day = el('div', 'l-buoi', l)
    this.steps = (['mat', 'giac', 'xac', 'trang'] as const).map((k, i) => { if (i) el('i', '', day); const n = el('span', '', day, icon(k)); return flag(n, 'nay') })
    const fire = el('div', 'l-lua', l, icon('lua_')), bar = el('div', 'l-thanh', fire)
    el('i', 'sau', bar); el('i', '', bar)
    this.fire = { n: fire, bar: cssNum(bar, '--v', 0.004), num: text(el('b', 'fd', fire)) as (v: number) => void, low: flag(fire, 'yeu'), work: null }
    tips.add(l, () => { const s = this.s; return !s ? null : danger(s) ? ['Lửa thiêng', 'Lửa tắt là mất thành. Đứng cạnh, bấm E để nhen lại.'] : [PHASE_NAME[s.phase], SAYS[s.phase]] })

    this.face = el('div', 'l-mat', b)
    skins.add(this.face, dial(0.37))
    tips.add(this.face, () => { const s = this.s; return s ? [PHASE_NAME[s.phase], isFinite(s.left) ? SAYS[s.phase] : 'Chưa có gì phải vội.'] : null })
    const g = svg('svg', { class: 'l-vong', viewBox: '-50 -50 100 100', 'aria-hidden': 'true' }, this.face)
    this.ring = attr(svg('circle', { r: 43.6, pathLength: 100, transform: 'rotate(-90)' }, g), 'stroke-dasharray')
    const so = el('b', 'l-so fd', this.face)
    this.num = text(so) as (v: string) => void; this.long = flag(so, 'dai')
    el('span', 'l-nang', this.face, icon('mat'))
    const tab = el('div', 'l-ngay fd', this.face)
    skins.add(tab, seal({ inset: 99 }))
    this.tab = text(el('span', '', tab))
    this.held = flag(this.face, 'cho'); this.urgent = flag(this.face, 'gap')

    const r = el('div', 'l-canh phai', b)
    this.right = text(el('div', 'l-nhan', r))
    const row = el('div', 'l-khach', r)
    this.way = el('span', 'l-loi-vao', row)
    this.ways = compass(this.way); this.many = flag(row, 'nhieu')
    tips.add(this.way, () => { const f = this.s?.forecast; return f ? ['Giặc tới từ', this.names(f.gates)] : null })
    for (let i = 0; i < 9; i++) {
      const n = el('span', 'l-tem', row), pic = el('span', 'l-anh', n), q: Stamp = { n, pic, num: text(el('b', '', n)), big: flag(n, 'l-to'), kind: null }
      n.hidden = true
      tips.add(n, () => (q.kind ? [FOE[q.kind].name, FOE_SAYS[q.kind]] : null))
      this.stamps.push(q)
    }
    const dusk = el('div', 'l-gom', row), a = el('span', '', dusk, icon('xac')), c = el('span', '', dusk, icon('tien'))
    dusk.hidden = true
    this.dusk = { n: dusk, load: text(el('b', 'fd', a)), coins: text(el('b', 'fd', c)) }
    tips.add(a, () => ['Trên vai', 'Đem về giàn thiêu hoặc bếp lửa.']); tips.add(c, () => ['Tiền hôm nay', 'Từ những xác đã gom.'])
    this.fight = flag(b, 'l-danh')

    // ---- pages and sound
    const n = el('div', 'l-nut', this.el)
    const small = (name: string, art: string, f: () => void, say: () => [string, string]) => {
      const q = press('l-nho', n, name, f)
      q.insertAdjacentHTML('beforeend', art)
      skins.add(q, sheet({ line: 2.2 })); tips.add(q, say)
      return q
    }
    this.people = small('Danh tướng', icon('co'), () => host.show('tuong'), () => ['Danh tướng', 'Ai ở đâu, nhờ việc gì, học được gì.'])
    keycap(kit, this.people, 'T'); this.people.hidden = true; this.due = flag(this.people, 'l-sang')
    this.chart = small('Bản đồ', icon('banDo'), () => { kit.tap('mo'); host.show('banDo') }, () => ['Bản đồ', 'Nơi đã tới, ai đợi ở đâu, ngựa trạm.'])
    keycap(kit, this.chart, 'M'); this.chart.hidden = true
    this.mute = small('Tắt tiếng', '', () => this.toggle(), () => ['Âm thanh', host.settings.music || host.settings.sfx ? 'Bấm để tắt tiếng.' : 'Bấm để bật tiếng.'])
    // a small page leaves this one out: there it is in the pause
    this.mute.classList.add('l-tieng')
    small('Tạm dừng', icon('dung'), () => host.show('dung'), () => ['Tạm dừng', kit.touch ? 'Nghỉ, cách chơi, cài đặt.' : 'Phím Esc. Nghỉ, cách chơi, cài đặt.'])
    this.sound()

    // ---- a general of the enemy
    const t = el('div', 'l-trum', this.el)
    skins.add(t, sheet({ line: 2.4, shape: (x, y, w, h) => banner(x, y, w, h, 8) }))
    const pic = el('span', 'l-anh', t), body = el('div', 'l-trum-than', t), head = el('div', 'l-trum-ten', body)
    const name = text(el('b', 'fd', head)), title = text(el('span', '', head)), tb = el('div', 'l-thanh', body)
    el('i', 'sau', tb); el('i', '', tb)
    t.hidden = true
    this.boss = { n: t, pic, name, title, hp: cssNum(tb, '--v', 0.002), id: -1 }
  }

  private cell(tips: Tips, k: Res | 'dan' | 'quan', parent: Element): Cell {
    const n = el('span', 'l-o-kho', parent, k === 'dan' ? icon('dan') : k === 'quan' ? icon('kiem') : resIcon(k))
    n.hidden = true
    tips.add(n, () => {
      const s = this.s
      if (k === 'dan') return ['Dân làng', 'Tự đi gom và khiêng xác. Dựng lán thợ để đông thêm.']
      if (k === 'quan') return ['Quân ta', 'Luyện ở trại luyện binh. Lính theo tướng của mình ra trận.']
      return [RES_NAME[k], s && k !== 'tien' && s.stock[k] >= s.room ? `Đầy rồi, kho chỉ chứa ${s.room}. Dựng thêm kho.` : RES_SAYS[k]]
    })
    return { n, num: text(el('b', 'fd', n)), last: -1, full: flag(n, 'day') }
  }
  private names(ids: number[]) { const { gates } = this.kit.host.w.land; return ids.map(i => gates.find(q => q.id === i)?.name ?? '').filter(Boolean).join(', ') + '.' }

  /** Something costs more than there is. */
  lacks(list: Res[]) { for (const r of list) { this.show(r); replay(this.cells[r].n, 'het') } }
  /** what is asked for has a place from then on, even at 0 */
  private show(r: Res | 'dan' | 'quan') {
    const c = this.cells[r]
    if (!c.n.hidden) return
    c.n.hidden = false
    ;(c.n.parentElement as HTMLElement).hidden = false
    if (c.last < 0) { c.last = 0; c.num(0) }
  }

  // ---- sound on and off, remembered through the host

  private toggle() {
    this.kit.tap('bam')
    const q = this.kit.host.settings
    if (q.music || q.sfx) { this.vol = { music: q.music, sfx: q.sfx }; q.music = q.sfx = 0 } else Object.assign(q, this.vol)
    this.kit.host.applySettings()
    this.sound()
  }
  sound() {
    const q = this.kit.host.settings, on = !!(q.music || q.sfx)
    this.mute.querySelector('.ic')?.remove()
    this.mute.insertAdjacentHTML('beforeend', icon(on ? 'loa' : 'loaTat'))
    this.mute.setAttribute('aria-label', on ? 'Tắt tiếng' : 'Bật tiếng')
  }

  // ---- every frame

  /** Another game: everything owned is found out anew. */
  fresh() {
    for (const k in this.cells) { const c = this.cells[k as Res]; c.n.hidden = true; c.last = -1 }
    this.store.hidden = this.purse.hidden = true
    this.shown = ''; this.tick = 0; this.fire.work = null
  }

  update(s: State, dt: number) {
    this.s = s
    const { w } = this.kit.host
    if (this.land !== w.land) { this.land = w.land; this.ways.lay(w.land.gates) }
    let n = 0
    for (const r of RES) { this.tell(this.cells[r], r, Math.floor(s.stock[r]), r !== 'tien' && s.stock[r] >= s.room); if (r !== 'tien' && !this.cells[r].n.hidden) n++ }
    this.tell(this.cells.dan, 'dan', s.folk.length, false); this.tell(this.cells.quan, 'quan', s.troops.length, false)
    this.room(Math.min(4, n))

    // the counting of thousands and whatever else may wait goes four times a second
    if ((this.tick -= dt) <= 0) { this.tick = 0.25; this.slow(s) }

    const L = s.life, eta = coming(s), fight = danger(s), night = s.phase === 'dem', h = this.fire.work
    this.bare(!h && s.day === 1); this.fight(fight)
    this.tab(`${night ? 'Đêm' : 'Ngày'} ${s.day}`)
    const free = L ? !isFinite(eta) : !isFinite(s.left)
    this.held(free)
    // in a living world the ring is the day that goes by, and as soon as they are known to come, the time until then
    this.ring(L ? `${(clamp(free ? s.left / (s.length || 1) : eta / Math.max(60, L.raid?.word ?? 60)) * 100).toFixed(1)} 100` : free ? '100 100' : `${(clamp(s.left / (s.length || 1)) * 100).toFixed(1)} 100`)
    const c = free ? '' : clock(L ? eta : s.left)
    this.num(c); this.long(c.length > 2)
    this.urgent(L ? eta < 20 : s.phase === 'sang' && s.left < 10)
    this.left(fight ? 'Lửa thiêng' : L ? (night ? 'Đêm yên' : PHASE_NAME[s.phase]) : s.phase === 'chieu' ? 'Chiều, gom xác' : PHASE_NAME[s.phase])
    if (h) { this.fire.bar(clamp(h.hp / h.maxHp)); this.fire.num(Math.max(0, Math.ceil(h.hp))); this.fire.low(h.hp < h.maxHp * 0.35) }
    const at = L ? (atWar(s) ? 1 : night ? 3 : gathering(s) ? 2 : 0) : s.phase === 'sang' || s.phase === 'rangDong' ? 0 : s.phase === 'giac' ? 1 : s.phase === 'chieu' ? 2 : 3
    for (let i = 0; i < 4; i++) this.steps[i](i === at)
    this.guests(s)
    this.watch(s)
  }

  private tell(c: Cell, k: Res | 'dan' | 'quan', v: number, full: boolean) {
    if (v !== c.last) {
      if (v > 0) this.show(k)
      if (v > c.last && c.last >= 0) replay(c.n, 'tang')
      if (c.last >= 0 || v > 0) { c.last = v; c.num(v) }
    }
    c.full(full)
  }

  private slow(s: State) {
    this.fire.work = s.works.find(b => b.kind === 'loi' && !b.ruined) ?? null
    const f = s.foes, c = this.count
    c.fill(0)
    for (let i = 0; i < f.n; i++) c[f.kind[i]]++
    let met = false, due = false
    for (const m of s.mates) if (m.state !== 'xa') { met = true; if (m.state !== 'gap' && m.points > 0) due = true }
    if (this.people.hidden === met) this.people.hidden = !met
    // nobody needs a chart before there is a fire to come home to
    const roam = this.fire.work !== null || s.known.length > 60
    if (this.chart.hidden === roam) this.chart.hidden = !roam
    this.due(due)
  }

  /** The right wing: by morning who comes, by day who is left, at dusk what still lies there, by night who walks. */
  private guests(s: State) {
    // in a living world: a fight, the dead, news of the enemy, bodies, and mostly nothing at all
    const phase = !s.life ? s.phase : atWar(s) ? 'giac' : haunted(s) ? 'dem' : s.forecast.title ? 'sang' : gathering(s) ? 'chieu' : 'yen', day = phase === 'sang', dusk = phase === 'chieu'
    if (this.dusk.n.hidden === dusk) this.dusk.n.hidden = !dusk
    if (this.way.hidden !== !(day || phase === 'giac')) this.way.hidden = !this.way.hidden
    if (day) this.right(s.forecast.title)
    else if (phase === 'giac') { const n = s.toCome + this.kit.host.w.army.raiders(); this.right(n ? `Còn ${n} tên` : 'Hết giặc rồi') }
    else if (dusk) {
      const n = s.bodies.length
      this.right(n ? `Còn ${n} xác nằm lại` : 'Gom sạch rồi')
      this.dusk.load(String(s.self.load.length)); this.dusk.coins('+' + Math.round(s.report.coins))
    } else if (phase === 'dem') this.right(s.report.quiet ? 'Đêm nay yên' : this.kit.host.w.army.raiders() ? `Còn ${this.kit.host.w.army.raiders()} xác sống` : 'Lặng im')
    else this.right(phase === 'yen' ? 'Yên bình' : phase === 'rangDong' ? 'Trời sáng rồi' : phase === 'thang' ? 'Giặc lui hết rồi' : '')

    // a new list of pictures only when it is another list
    let sig: string = phase
    if (day) sig += s.day + s.forecast.title + (s.life ? s.forecast.foes.map(q => q.n).join() + s.forecast.gates.join() : '')
    else for (let i = 0; i < this.count.length; i++) if (this.count[i]) sig += i + ':' + this.count[i] + ' '
    if (sig === this.shown) return
    this.shown = sig
    let i = 0
    const put = (k: FoeKind, n: number) => {
      const q = this.stamps[i++]
      if (!q) return
      if (q.n.hidden) q.n.hidden = false
      if (q.kind !== k) { q.kind = k; photo(q.pic, k, FOE[k].name); q.big(isBoss(k)) }
      q.num(isBoss(k) ? '' : n)
    }
    const list: { kind: FoeKind; n: number }[] = []
    if (day) list.push(...s.forecast.foes)
    else if (phase === 'giac' || phase === 'dem') for (let j = 0; j < FOES.length; j++) if (this.count[j] && (phase === 'giac' || isDead(FOES[j]))) list.push({ kind: FOES[j], n: this.count[j] })
    // a small page has room for five: a general before all, then the most numerous
    if ((this.kit.form !== 'rong' || this.kit.w / this.kit.u < 1330) && list.length > 5) { list.sort((a, b) => +isBoss(b.kind) - +isBoss(a.kind) || b.n - a.n); list.length = 5 }
    for (const q of list) put(q.kind, q.n)
    this.many(list.length > 6)
    this.ways.show(s.forecast.gates)
    for (; i < this.stamps.length; i++) if (!this.stamps[i].n.hidden) this.stamps[i].n.hidden = true
  }

  private watch(s: State) {
    const b = this.boss, c = s.chiefs[0], row = c ? this.kit.host.w.army.row(c.id) : -1
    if (row >= 0) {
      if (b.id !== c.id) { b.id = c.id; photo(b.pic, c.kind, FOE[c.kind].name); b.name(FOE[c.kind].name); b.title(BOSS_TITLE[c.kind]) }
      b.hp(clamp(s.foes.hp[row] / s.foes.maxHp[row]))
    }
    if (b.n.hidden === row >= 0) b.n.hidden = row < 0
  }

  on(e: Ev) {
    if (e.t === 'danhNha') { if (e.kind === 'loi') replay(this.face, 'dau') }
    else if (e.t === 'thuyen' || e.t === 'dot') this.ways.pulse(e.gate)
    else if (e.t === 'pha') { this.tick = 0; this.shown = '' }
  }
}
