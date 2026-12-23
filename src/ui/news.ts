/** Announcements: one at a time, quick, never in the way of a click. The nodes are made once and only change their words. */
import { BOSS_TITLE, BUILD, ENEMY, SPELL, WEAPON } from '../core/data.ts'
import type { BuildKind, EnemyKind, SpellKind, Weapon } from '../core/types.ts'
import { el, text } from './dom.ts'
import { icon, type IconName } from './icons.ts'
import { keycap, type Kit } from './kit.ts'
import { banner, seal, sheet } from './paint.ts'
import { Word } from './words.ts'

type Plate = 'chuong' | 'trum' | 'qua' | 'nha' | 'dai'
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
  private kit: Kit
  private plates: Record<Plate, HTMLElement>
  private line: Item[] = []
  private now: Item | null = null
  private t = 0
  private leaving = false
  private last = new Map<string, number>()
  private clock = 0
  private words: { small: (v: string) => void; big: Word; bossPic: HTMLElement; bossName: Word; bossTitle: (v: string) => void; art: HTMLElement; from: (v: string) => void; name: (v: string) => void; what: (v: string) => void; key: (v: string) => void; keyN: HTMLElement; news: HTMLElement; mark: HTMLElement; say: (v: string) => void }

  constructor(kit: Kit) {
    this.kit = kit
    const { skins } = kit
    this.el = el('div', 'tin')
    this.el.setAttribute('role', 'status')
    const plate = (k: Plate) => { const n = el('div', `tin-${k}`, this.el); n.hidden = true; return n }
    const P = (this.plates = { chuong: plate('chuong'), trum: plate('trum'), qua: plate('qua'), nha: plate('nha'), dai: plate('dai') })

    skins.add(P.chuong, null)
    const small = el('span', 'chuong-nho fd', P.chuong)
    skins.add(small, seal({ inset: 99 }))
    const smallT = text(el('span', '', small)), big = new Word(P.chuong, 'chuong-to')

    skins.add(P.trum, sheet({ line: 3, inner: 4 }))
    const bossPic = el('span', 'tem', P.trum), bt = el('div', '', P.trum), bossName = new Word(bt, 'trum-chu', 'start')
    const bossTitle = text(el('p', 'fd', bt))

    skins.add(P.qua, sheet({ line: 2.8, inner: 3.4 }))
    const art = el('span', 'qua-hinh', P.qua), q = el('div', 'qua-loi', P.qua)
    const from = text(el('p', 'qua-tu', q)), name = text(el('h3', 'fd', q)), what = text(el('p', '', q)), { n: keyN, set: key } = keycap(kit, P.qua, '', 'to')
    skins.add(P.nha, sheet({ line: 2.8, inner: 3.4 }))
    el('p', 'fd', P.nha, 'Dựng được thêm')
    const news = el('div', 'nha-moi', P.nha)

    skins.add(P.dai, sheet({ line: 2.3, shape: (x, y, w, h) => banner(x, y, w, h, 8) }))
    const mark = el('span', 'dai-hinh', P.dai), say = text(el('span', 'fd', P.dai))
    this.words = { small: smallT, big, bossPic, bossName, bossTitle, art, from, name, what, key, keyN, news, mark, say }
  }

  // ---- what can be said

  /** A new day or a new night. Whatever was being said is old news. */
  chapter(small: string, big: string, secs = 2.3) {
    this.clear()
    this.push({ id: 'chuong' + small, plate: 'chuong', secs, wait: 3, fill: () => { this.words.small(small); this.words.big.set(big); this.words.big.el.style.setProperty('--n', String(big.length)) } })
  }
  boss(k: EnemyKind) {
    this.push({ id: 'trum' + k, plate: 'trum', secs: 2.8, wait: 8, fill: () => { const w = this.words; this.kit.pics.put(w.bossPic, k); w.bossName.set(ENEMY[k].name); w.bossTitle(BOSS_TITLE[k] ?? '') } }, true)
  }
  spell(k: SpellKind) { const q = SPELL[k]; this.gift(k, k, `${q.god} trao phép`, q.name, q.blurb, q.key) }
  weapon(k: Weapon) { const q = WEAPON[k]; this.gift(k, ({ no: 'wNo', lienChau: 'wLienChau', hoaHo: 'wHoaHo', sung: 'wSung' } as const)[k], 'Lò đúc rèn xong', q.name, q.blurb, '') }
  private gift(id: string, art: IconName, from: string, name: string, what: string, key: string) {
    this.push({ id, plate: 'qua', secs: 4, wait: 25, fill: () => { const w = this.words; w.art.innerHTML = icon(art); w.from(from); w.name(name); w.what(what); w.key(key); w.keyN.hidden = !key } })
  }
  buildings(ks: BuildKind[]) {
    this.push({ id: 'nha', plate: 'nha', secs: 3.6, wait: 25, fill: () => {
      this.words.news.replaceChildren(...ks.map(k => { const n = el('span', 'nha-mot'); this.kit.pics.put(el('span', 'tem', n), k); el('b', 'fd', n, BUILD[k].name); return n }))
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

  update(dt: number) {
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
    const it = this.line.shift()
    if (!it) return
    this.now = it; this.t = it.secs
    this.last.set(it.id, this.clock)
    it.fill()
    const n = this.plates[it.plate]
    n.classList.remove('ra'); n.classList.add('vao'); n.hidden = false
  }
}
