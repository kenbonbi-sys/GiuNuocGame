/** What has just happened, said shortly and one thing at a time, never in the way of a click. The nodes are made once and only change their words. And the board of the dawn. */
import { FOE, TOOL_NAME, WEAPON, WORK } from '../core/data.ts'
import { HERO } from '../core/heroes.ts'
import type { BossKind, HeroId, State, Tier, Weapon, WorkKind } from '../core/types.ts'
import { el, press, text } from '../../ui/dom.ts'
import { banner, seal, sheet } from '../../ui/paint.ts'
import { Word } from '../../ui/words.ts'
import { BOSS_TITLE } from './hud.ts'
import { TOOL_ICON, WEAPON_ICON, icon, keycap, photo, type IconName } from './icons.ts'
import type { LKit } from './kit.ts'

type Plate = 'chuong' | 'trum' | 'qua' | 'nguoi' | 'moi' | 'dai'
interface Item {
  id: string
  plate: Plate
  /** seconds on show, and how long it is still news while it waits */
  secs: number
  wait: number
  fill(): void
}
const OUT = 0.26

export class News {
  readonly el: HTMLElement
  private kit: LKit
  private plates: Record<Plate, HTMLElement>
  private line: Item[] = []
  private now: Item | null = null
  private t = 0
  private leaving = false
  private last = new Map<string, number>()
  private clock = 0
  private words: { small: (v: string) => void; big: Word; bossPic: HTMLElement; bossName: Word; bossTitle: (v: string) => void; art: HTMLElement; from: (v: string) => void; name: (v: string) => void; what: (v: string) => void; face: HTMLElement; who: Word; does: (v: string) => void; new_: HTMLElement; mark: HTMLElement; say: (v: string) => void }

  constructor(kit: LKit) {
    this.kit = kit
    const { skins } = kit
    this.el = el('div', 'l-tin')
    this.el.setAttribute('role', 'status')
    const plate = (k: Plate) => { const n = el('div', `l-tin-${k}`, this.el); n.hidden = true; return n }
    const P = (this.plates = { chuong: plate('chuong'), trum: plate('trum'), qua: plate('qua'), nguoi: plate('nguoi'), moi: plate('moi'), dai: plate('dai') })

    skins.add(P.chuong, null)
    const small = el('span', 'l-chuong-nho fd', P.chuong)
    skins.add(small, seal({ inset: 99 }))
    const smallT = text(el('span', '', small)), big = new Word(P.chuong, 'l-chuong-to')

    skins.add(P.trum, sheet({ line: 3, inner: 4 }))
    const bossPic = el('span', 'l-anh', P.trum), bt = el('div', '', P.trum), bossName = new Word(bt, 'l-trum-chu', 'start'), bossTitle = text(el('p', 'fd', bt))

    skins.add(P.qua, sheet({ line: 2.8, inner: 3.4 }))
    const art = el('span', 'l-qua-hinh', P.qua), q = el('div', 'l-qua-loi', P.qua)
    const from = text(el('p', 'l-mo', q)), name = text(el('h3', 'fd', q)), what = text(el('p', '', q))

    skins.add(P.nguoi, sheet({ line: 3, inner: 4 }))
    const face = el('span', 'l-anh', P.nguoi), ft = el('div', '', P.nguoi)
    el('p', 'l-mo fd', ft, 'Về với Loa Thành')
    const who = new Word(ft, 'l-nguoi-chu', 'start'), does = text(el('p', '', ft))

    skins.add(P.moi, sheet({ line: 2.8, inner: 3.4 }))
    el('p', 'fd', P.moi, 'Dựng được thêm')
    const new_ = el('div', 'l-moi-hang', P.moi)

    skins.add(P.dai, sheet({ line: 2.3, shape: (x, y, w, h) => banner(x, y, w, h, 8) }))
    const mark = el('span', 'l-dai-hinh', P.dai), say = text(el('span', 'fd', P.dai))
    this.words = { small: smallT, big, bossPic, bossName, bossTitle, art, from, name, what, face, who, does, new_, mark, say }
  }

  // ---- what can be said

  /** A new part of the day. Whatever was being said is old news. */
  chapter(small: string, big: string, secs = 2.1) {
    this.clear()
    this.push({ id: 'chuong' + small + big, plate: 'chuong', secs, wait: 3, fill: () => { this.words.small(small); this.words.big.set(big); this.words.big.el.style.setProperty('--n', String(big.length)) } })
  }
  boss(k: BossKind) {
    this.push({ id: 'trum' + k, plate: 'trum', secs: 2.8, wait: 8, fill: () => { const w = this.words; photo(w.bossPic, k, FOE[k].name); w.bossName.set(FOE[k].name); w.bossTitle(BOSS_TITLE[k]) } }, true)
  }
  joined(id: HeroId) {
    const h = HERO[id]
    this.push({ id: 'theo' + id, plate: 'nguoi', secs: 3.6, wait: 25, fill: () => { const w = this.words; photo(w.face, id, h.name); w.who.set(h.name); w.who.el.style.setProperty('--n', String(h.name.length)); w.does(`${h.skill.name}. ${h.skill.text}`) } }, true)
  }
  weapon(k: Weapon) { const q = WEAPON[k]; this.gift('vk' + k, WEAPON_ICON[k], 'Có vũ khí mới', q.name, q.blurb) }
  tool(t: Tier) { this.gift('rd' + t, TOOL_ICON[(t || 1) as 1 | 2 | 3], 'Có rìu mới', TOOL_NAME[t], ['', 'Chặt được tre, đốn được cây, đập được đá.', 'Đốn được lim, đào được sắt.', 'Nhát nào cũng được nhiều hơn.'][t]) }
  private gift(id: string, art: IconName, from: string, name: string, what: string) {
    this.push({ id, plate: 'qua', secs: 3, wait: 20, fill: () => { const w = this.words; w.art.innerHTML = icon(art); w.from(from); w.name(name); w.what(what) } })
  }
  opened(ks: WorkKind[]) {
    // more than five are not read anyway
    const some = ks.slice(0, 5), rest = ks.length - some.length
    this.push({ id: 'moi', plate: 'moi', secs: 3.4, wait: 25, fill: () => {
      this.words.new_.replaceChildren(...some.map(k => { const n = el('span', 'l-moi-mot'); photo(el('span', 'l-anh', n), k, WORK[k].name); el('b', 'fd', n, WORK[k].name); return n }), ...(rest > 0 ? [el('b', 'l-moi-con fd', undefined, `+${rest}`)] : []))
    } })
  }
  /** A line on a ribbon. The same line is not repeated within `quiet` seconds. */
  ribbon(id: string, art: IconName, say: string, secs = 1.9, wait = 2.4, quiet = 3) {
    if (this.clock - (this.last.get(id) ?? -99) < quiet) return
    this.push({ id, plate: 'dai', secs, wait, fill: () => { this.words.mark.innerHTML = icon(art); this.words.say(say) } })
  }

  // ---- the line

  private push(it: Item, first = false) {
    if (this.now?.id === it.id || this.line.some(q => q.id === it.id)) return
    if (first) { this.line.unshift(it); if (this.now?.plate === 'dai') this.leave() } else this.line.push(it)
  }
  clear() { this.line.length = 0; if (this.now) this.leave() }
  /** Gone at once, for a change of screen. */
  hush() {
    this.line.length = 0
    if (this.now) this.plates[this.now.plate].hidden = true
    this.now = null; this.leaving = false
  }
  private leave() { if (!this.leaving) { this.leaving = true; this.t = OUT; this.plates[this.now!.plate].classList.replace('vao', 'ra') } }

  /** `wait`: somebody is being talked to, so big plates hold back */
  update(dt: number, wait = false) {
    this.clock += dt
    for (let i = this.line.length - 1; i >= 0; i--) if ((this.line[i].wait -= dt) < 0) this.line.splice(i, 1)
    if (this.now) {
      // a full line hurries the ribbons along
      this.t -= this.now.plate === 'dai' && this.line.length ? dt * 1.6 : dt
      if (this.t > 0) return
      if (!this.leaving) { this.leave(); return }
      this.plates[this.now.plate].hidden = true
      this.now = null; this.leaving = false
    }
    if (wait && this.line[0] && this.line[0].plate !== 'dai') { this.line[0].wait += dt; return }
    const it = this.line.shift()
    if (!it) return
    this.now = it; this.t = it.secs
    this.last.set(it.id, this.clock)
    it.fill()
    const n = this.plates[it.plate]
    n.classList.remove('ra'); n.classList.add('vao'); n.hidden = false
  }
}

/** Counted up at first light: what the day brought. */
export class Dawn {
  readonly el: HTMLElement
  private title: (v: string) => void
  private say: (v: string) => void
  private next: (v: string) => void
  private rows: { n: HTMLElement; num: (v: string) => void }[]
  private day = -1

  constructor(kit: LKit) {
    const { skins, host } = kit
    this.el = el('div', 'l-sang-ra')
    this.el.hidden = true
    skins.add(this.el, sheet({ line: 3, inner: 4 }))
    const tag = el('span', 'l-chuong-nho fd', this.el)
    skins.add(tag, seal({ inset: 99 }))
    this.title = text(el('span', '', tag))
    this.say = text(el('h3', 'fd', this.el))
    const list = el('div', 'l-ke', this.el)
    const row = (art: IconName, name: string) => { const n = el('span', '', list, icon(art)), num = text(el('b', 'fd', n)); el('i', '', n, name); return { n, num } }
    this.rows = [row('giac', 'giặc ngã'), row('xac', 'xác gom về'), row('xacDay', 'xác đã dậy'), row('tien', 'tiền'), row('sao', 'kinh nghiệm')]
    const b = press('l-nut-chu to', this.el, 'Sang ngày mới', () => { kit.tap('bam'); host.cmd.next() })
    skins.add(b, seal({ inset: 4, line: 1.6 }))
    this.next = text(el('span', 'fd', b)); keycap(kit, b, 'E')
  }

  update(s: State) {
    const on = s.phase === 'rangDong'
    if (this.el.hidden === on) this.el.hidden = !on
    if (!on) { this.day = -1; return }
    if (this.day === s.day) return
    this.day = s.day
    const r = s.report, v = [r.killed, r.gathered, r.rose, r.coins, r.xp]
    this.title(`Hết ngày ${s.day}`)
    this.say(r.quiet ? 'Gom sạch xác, cả thành ngủ ngon.' : r.rose ? `Trời sáng. ${r.rose} xác bỏ lại đã dậy trong đêm.` : 'Trời sáng. Thành vẫn còn đây.')
    this.rows.forEach((q, i) => { q.n.hidden = i === 2 && !v[i]; q.num((i > 2 ? '+' : '') + Math.round(v[i])) })
    this.next(`Sang ngày ${s.day + 1}`)
  }
}
