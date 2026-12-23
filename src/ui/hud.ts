/** The top of the page: stores, the drum with the hours or its health, tonight's tide and guests, the boss. */
import { BOSS_TITLE, ENEMY, FOE_SAYS, RES, RES_NAME, RES_SAYS } from '../core/data.ts'
import { TAU, clamp } from '../core/math.ts'
import type { Enemy, EnemyKind, GameState, Res, SimEvent } from '../core/types.ts'
import { RIVERS } from '../sim/board.ts'
import { attr, cssNum, el, flag, press, replay, svg, text } from './dom.ts'
import { icon } from './icons.ts'
import type { Kit } from './kit.ts'
import { banner, dial, seal, sheet } from './paint.ts'
import { TideChart, tideTurn } from './tide.ts'
import type { Tips } from './tip.ts'

interface Cell { n: HTMLElement; num: (v: number) => void; last: number }
/** One kind of guest: its picture and how many are still to be beaten. */
interface Stamp { n: HTMLElement; pic: HTMLElement; num: (v: string | number) => void; out: (v: boolean) => void; kind: EnemyKind; left: number; boss: boolean }

/** Where the enemy comes from: the island from above, one arrowhead per river. */
function compass(parent: Element) {
  const s = svg('svg', { class: 'ngasong', viewBox: '-25 -25 50 50', 'aria-hidden': 'true' }, parent)
  s.innerHTML = '<circle class="n-dao" r="12.5"/><circle class="n-vong" r="8.2"/><circle class="n-tam" r="3"/>'
    + RIVERS.map(r => `<g transform="rotate(${((r.a / TAU) * 360).toFixed(1)})"><path class="n-mui" d="M7.5 0 17.5 -7.6 17.5 -3.2 25 -4 25 4 17.5 3.2 17.5 7.6Z"/></g>`).join('')
  const arms = [...s.querySelectorAll('g')].map(g => ({ g, path: g.firstElementChild as SVGPathElement, on: flag(g, 'co') }))
  return {
    show(rivers: number[]) { arms.forEach((a, i) => a.on(rivers.includes(i))) },
    pulse(i: number) { if (arms[i]) replay(arms[i].path, 'vao') },
  }
}

export class Hud {
  readonly el: HTMLElement
  private kit: Kit
  private cells = {} as Record<Res | 'dan', Cell>
  private kho: HTMLElement
  private board: HTMLElement
  private chart: TideChart
  private face: HTMLElement
  private ring: (v: string) => void
  private num: (v: string | number) => void
  private tab: (v: string) => void
  private left: (v: string) => void
  private right: (v: string) => void
  private night: (v: boolean) => void
  private held: (v: boolean) => void
  private urgent: (v: boolean) => void
  private ways: ReturnType<typeof compass>
  private guests: HTMLElement
  private stamps: Stamp[] = []
  private foes: GameState['forecast'] | null = null
  private boss: { n: HTMLElement; pic: HTMLElement; name: (v: string) => void; title: (v: string) => void; hp: (v: number) => void; on: boolean }
  private mute: HTMLButtonElement
  private vol = { music: 0.7, sfx: 0.85 }

  private tips: Tips
  private s: GameState | null = null

  constructor(kit: Kit, tips: Tips, pause: () => void) {
    this.kit = kit; this.tips = tips
    const { skins } = kit
    this.el = el('div', 'tren')

    this.kho = el('div', 'kho', this.el)
    skins.add(this.kho, sheet({ line: 2.4 }))
    for (const r of RES) this.cells[r] = this.cell(r, RES_NAME[r])
    this.cells.dan = this.cell('dan', 'Dân làng')

    const b = (this.board = el('div', 'bang', this.el))
    skins.add(b, sheet({ line: 2.6, inner: 2.4, shape: (x, y, w, h) => banner(x, y, w, h, 9) }))
    const l = el('div', 'canh trai', b), ln = el('div', 'nhan', l)
    this.left = text(ln)
    this.chart = new TideChart(l)
    tips.add(l, () => { const f = this.s?.forecast; return f ? ['Con nước đêm nay', `Dâng cao nhất tới bậc ${Math.ceil(f.peak - 0.05) - 1}. Đất thấp hơn sẽ ngập, nước rút thì cọc đâm.`] : null })

    this.face = el('div', 'mat', b)
    skins.add(this.face, dial(0.37))
    tips.add(this.face, () => (this.s?.phase === 'ngay' ? ['Giờ còn lại của ban ngày', 'Hết giờ là trời tối. Gióng trống để vào đêm sớm.'] : ['Sức của trống đồng', 'Quái đánh vào là tụt. Về 0 là mất làng.']))
    const g = svg('svg', { class: 'vong', viewBox: '-50 -50 100 100', 'aria-hidden': 'true' }, this.face)
    this.ring = attr(svg('circle', { r: 43.6, pathLength: 100, transform: 'rotate(-90)' }, g), 'stroke-dasharray')
    this.num = text(el('b', 'so fd', this.face))
    el('span', 'nang', this.face, icon('mat'))
    const tab = el('div', 'ngay-thu fd', this.face)
    skins.add(tab, seal({ inset: 99 }))
    this.tab = text(el('span', '', tab))

    const r = el('div', 'canh phai', b)
    this.right = text(el('div', 'nhan', r))
    const row = el('div', 'khach', r)
    this.ways = compass(row)
    tips.add(row.firstElementChild as HTMLElement, () => { const f = this.s?.forecast; return f ? ['Hướng quái tới', `Vào từ sông ${f.rivers.map(i => RIVERS[i].name).join(', ')}.`] : null })
    this.guests = el('div', 'tems', row)

    this.night = flag(this.el, 'ban-dem')
    this.held = flag(this.face, 'cho')
    this.urgent = flag(this.face, 'gap')

    const n = el('div', 'nut', this.el)
    this.mute = press('nho-nut', n, 'Tắt tiếng', () => this.toggle())
    skins.add(this.mute, sheet({ line: 2.2 }))
    const p = press('nho-nut', n, 'Tạm dừng', pause)
    p.insertAdjacentHTML('beforeend', icon('dung'))
    skins.add(p, sheet({ line: 2.2 }))
    tips.add(this.mute, () => { const q = this.kit.host.settings; return ['Âm thanh', q.music || q.sfx ? 'Bấm để tắt tiếng.' : 'Bấm để bật tiếng.'] })
    tips.add(p, () => ['Tạm dừng', this.kit.touch ? 'Nghỉ, chơi lại đêm này, cài đặt.' : 'Phím Esc. Nghỉ, chơi lại đêm này, cài đặt.'])
    this.sound()

    const t = el('div', 'trum', this.el)
    skins.add(t, sheet({ line: 2.4, shape: (x, y, w, h) => banner(x, y, w, h, 8) }))
    const pic = el('span', 'tem', t), body = el('div', 'trum-than', t), head = el('div', 'trum-ten', body)
    const name = text(el('b', 'fd', head)), title = text(el('span', '', head)), bar = el('div', 'thanh', body)
    el('i', 'sau', bar); el('i', '', bar)
    t.hidden = true
    this.boss = { n: t, pic, name, title, hp: cssNum(bar, '--v', 0.002), on: false }
  }

  private cell(k: Res | 'dan', name: string): Cell {
    const n = el('span', 'o-kho', this.kho, icon(k))
    this.tips.add(n, () => [name, k === 'dan' ? 'Tự đi nhặt tre, đá, đồng. Dựng nhà sàn để đông thêm.' : RES_SAYS[k]])
    return { n, num: text(el('b', 'fd', n)), last: -1 }
  }

  /** Something costs more than there is. */
  short(list: Res[]) { for (const r of list) replay(this.cells[r].n, 'het') }

  // ---- sound on and off, remembered through the host

  private toggle() {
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

  update(s: GameState, tile: number | null) {
    this.s = s
    for (const r of RES) this.count(this.cells[r], Math.floor(s.stock[r]))
    this.count(this.cells.dan, s.villagers.length)

    if (this.foes !== s.forecast) this.meet(s)
    const night = s.phase !== 'ngay', fight = s.phase === 'dem'
    this.night(night)
    this.tab(`${night ? 'Đêm' : 'Ngày'} ${s.night}`)

    if (night) {
      const hp = clamp(s.drumHp / s.drumMax)
      this.held(false)
      this.ring(`${(Math.ceil(hp * 250) / 2.5).toFixed(1)} 100`)
      this.num(Math.ceil(hp * 100))
      this.urgent(hp < 0.35)
      this.chart.run(fight ? s.t : s.phase === 'rangDong' ? s.forecast.length : 0, s.water)
      this.left(this.sea(s))
      const left = s.toCome + s.enemies.length
      this.right(fight ? (left ? `Còn ${left} con` : 'Hết quái rồi') : s.phase === 'hoangHon' ? s.forecast.title : 'Trời sáng rồi')
    } else {
      const free = s.dayLeft === Infinity
      this.held(free)
      this.ring(free ? '100 100' : `${(clamp(s.dayLeft / s.dayLength) * 100).toFixed(1)} 100`)
      this.num(free ? '' : Math.ceil(s.dayLeft))
      this.urgent(s.dayLeft < 10)
      this.chart.plan(tile)
      this.left(`${this.kit.form === 'rong' ? 'Đêm nay ngập' : 'Ngập'} tới bậc ${Math.ceil(s.forecast.peak - 0.05) - 1}`)
      this.right(s.forecast.title)
    }
    this.watch(s)
  }

  private count(c: Cell, v: number) {
    if (v === c.last) return
    if (v > c.last && c.last >= 0) replay(c.n, 'tang')
    c.last = v
    c.num(v)
  }

  private sea(s: GameState) {
    if (s.phase !== 'dem') return s.phase === 'rangDong' ? 'Nước rút' : 'Nước sắp lên'
    if (s.dragon > 0) return 'Rồng đang hút nước'
    const q = tideTurn(s.forecast, s.t), n = Math.max(1, Math.ceil(q.left))
    if (q.dir) return q.dir > 0 ? 'Nước đang dâng' : 'Nước đang rút'
    return q.next > 0 ? `Dâng sau ${n} giây` : q.next < 0 ? `Rút sau ${n} giây` : 'Nước lặng'
  }

  /** A game was entered: whoever was struck off the list is back on it. */
  fresh() { this.foes = null }

  /** New guests for a new night. */
  private meet(s: GameState) {
    const f = (this.foes = s.forecast), list: [EnemyKind, number][] = f.foes.map(q => [q.kind, q.count])
    if (f.boss) list.push([f.boss, 0])
    this.chart.show(f)
    this.ways.show(f.rivers)
    // when they come from everywhere the little map says nothing, and a phone needs the room
    this.guests.parentElement!.classList.toggle('tu-phia', f.rivers.length === RIVERS.length)
    while (this.stamps.length < list.length) {
      const n = el('span', 'khach-moi', this.guests), pic = el('span', 'tem', n)
      const at = this.stamps.length
      this.tips.add(n, () => { const q = this.stamps[at]; return [ENEMY[q.kind].name, q.left ? FOE_SAYS[q.kind] : 'Đã hạ hết.'] })
      this.stamps.push({ n, pic, num: text(el('b', '', n)), out: flag(n, 'da-ha'), kind: 'tom', left: 0, boss: false })
    }
    this.stamps.forEach((q, i) => {
      const it = list[i]
      q.n.hidden = !it
      q.left = 0
      if (!it) return
      q.kind = it[0]; q.boss = !it[1]; q.left = it[1] || 1
      this.kit.pics.put(q.pic, q.kind)
      q.num(q.boss ? 'trùm' : q.left)
      q.n.classList.toggle('la-trum', q.boss)
      q.out(false)
    })
  }
  /** One guest less. */
  private fell(k: EnemyKind) {
    for (const q of this.stamps) if (q.left && q.kind === k) {
      if (!q.boss) q.num(q.left - 1)
      q.out(!--q.left)
    }
  }

  private watch(s: GameState) {
    let b: Enemy | null = null
    if (s.phase === 'dem') for (const e of s.enemies) if (BOSS_TITLE[e.kind]) { b = e; break }
    const q = this.boss
    if (b) {
      if (!q.on) { this.kit.pics.put(q.pic, b.kind); q.name(ENEMY[b.kind].name); q.title(BOSS_TITLE[b.kind]!) }
      q.hp(clamp(b.hp / b.maxHp))
    }
    if (!!b !== q.on) { q.on = !!b; q.n.hidden = !b }
  }

  on(e: SimEvent) {
    if (e.t === 'chet') this.fell(e.kind)
    else if (e.t === 'danhTrong') replay(this.face, 'dau')
    else if (e.t === 'dotQuai') this.ways.pulse(e.river)
  }
}
