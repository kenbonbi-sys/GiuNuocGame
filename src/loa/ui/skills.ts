/**
 * The chieftain and those who walk with him: weapon, health, level, what he can learn, his skills on Q R F and the dodge;
 * the faces of the followers with their own skills on Z X C. On touch screens the skill buttons stand under the right thumb.
 */
import { NEXT_XP, SELF, TOOL_NAME, WEAPON } from '../core/data.ts'
import { HERO, tellSkill } from '../core/heroes.ts'
import type { Ev, HeroId, Mate, Skill, State, Weapon } from '../core/types.ts'
import { clamp } from '../../core/math.ts'
import { cssNum, el, flag, press, replay, text } from '../../ui/dom.ts'
import { coin, seal, sheet } from '../../ui/paint.ts'
import type { Tips } from '../../ui/tip.ts'
import { WEAPON_ICON, icon, keycap, photo, skillIcon } from './icons.ts'
import type { LKit } from './kit.ts'

/** a thumb that comes back this close to where it began has changed its mind */
const BACK = 20, AWAY = 44
const KEYS = ['Q', 'R', 'F'], MATES = ['Z', 'X', 'C']

interface Slot {
  n: HTMLElement; art: HTMLElement
  /** 1 = ready, 0 = just used */
  sweep: (v: number) => void
  secs: (v: string | number) => void
  lit: (v: boolean) => void
  was: boolean
  id: string
}
interface Friend { n: HTMLButtonElement; pic: HTMLElement; hp: (v: number) => void; sweep: (v: number) => void; secs: (v: string | number) => void; lit: (v: boolean) => void; down: (v: boolean) => void; low: (v: boolean) => void; id: HeroId | null; pain: number; was: boolean }

export class Skills {
  /** the corner of the chieftain */
  readonly el: HTMLElement
  /** the row of buttons in the middle; under the thumb on touch screens */
  readonly row: HTMLElement
  private kit: LKit
  private slots: Slot[] = []
  private leg: Slot
  private leap = SELF.dashCd
  private horse = false
  private friends: Friend[] = []
  private side: HTMLElement
  private me: { n: HTMLElement; art: HTMLElement; arm: (v: string) => void; hp: (v: number) => void; num: (v: number) => void; xp: (v: number) => void; level: (v: string) => void; down: (v: boolean) => void; low: (v: boolean) => void; weapon: Weapon | null; pain: number }
  private grow: HTMLButtonElement
  private points: (v: string) => void
  private had = 0

  constructor(kit: LKit, tips: Tips) {
    this.kit = kit
    const { skins, host } = kit, fine = !matchMedia('(pointer: coarse)').matches

    // ---- his corner
    this.el = el('div', 'l-minh')
    this.side = el('div', 'l-ban', this.el)
    // under a finger a tap is an order and not a question
    MATES.forEach((k, i) => this.friends.push(this.friend(k, i, fine ? tips : null)))
    const h = el('div', 'l-ta', this.el)
    skins.add(h, sheet({ line: 2.4 }))
    const art = press('l-vu-khi', h, 'Đổi vũ khí', () => this.swap()), body = el('div', 'l-ta-than', h)
    const head = el('div', 'l-ta-ten', body), arm = text(el('b', 'fd', head)), lv = el('span', 'l-cap fd', head)
    skins.add(lv, seal({ inset: 99 }))
    const hb = el('div', 'l-mau', body, icon('tim')), bar = el('div', 'l-thanh', hb)
    el('i', 'sau', bar); el('i', '', bar)
    const num = text(el('b', 'fd', hb)) as (v: number) => void, xb = el('div', 'l-kn', body)
    el('i', '', xb)
    this.me = { n: h, art, arm, hp: cssNum(bar, '--v', 0.004), num, xp: cssNum(xb, '--v', 0.004), level: text(el('span', '', lv)), down: flag(h, 'nga'), low: flag(h, 'yeu'), weapon: null, pain: 9 }
    tips.add(art, () => {
      const s = host.s.self, more = s.owned.filter(w => w !== 'tay').length > 1
      return [WEAPON[s.weapon].name, `${WEAPON[s.weapon].blurb} ${TOOL_NAME[s.tool]}.${more ? (kit.touch ? ' Chạm để đổi.' : ' Bấm hoặc phím V để đổi.') : ''}`]
    })
    tips.add(hb, () => ['Sức', 'Đứng yên một lúc thì tự lành. Hết sức thì ngã, rồi lại dậy.'])
    tips.add(xb, () => { const s = host.s.self; return ['Kinh nghiệm', `${Math.floor(s.xp)}/${NEXT_XP(s.level)} để lên cấp ${s.level + 1}.`] })
    this.grow = press('l-diem', this.el, 'Học kỹ năng', () => host.show('cay'))
    skins.add(this.grow, seal({ inset: 4, line: 1.6 }))
    this.grow.insertAdjacentHTML('beforeend', icon('sao'))
    this.points = text(el('span', 'fd', this.grow))
    keycap(kit, this.grow, 'K')
    this.grow.hidden = true
    if (fine) tips.add(this.grow, () => ['Điểm kỹ năng', 'Lên cấp được một điểm. Bấm để chọn điều muốn học.'])

    // ---- the row
    this.row = el('div', 'l-chieu')
    KEYS.forEach((k, i) => {
      const q = this.slot('l-c' + i, k)
      this.slots.push(q); this.aim(q.n, i as 0 | 1 | 2)
      q.n.hidden = true
      if (fine) tips.add(q.n, () => { const s = this.skill(q.id); return s ? [s.name, `${s.text} ${tellSkill(s).slice(0, 2).map((q, i) => (i ? q.charAt(0).toLowerCase() + q.slice(1) : q)).join(', ')}.`] : null })
    })
    this.leg = this.slot('l-ne', 'Space')
    this.leg.art.innerHTML = icon('gio')
    this.leg.n.setAttribute('aria-label', 'Né')
    this.leg.n.addEventListener('pointerdown', e => { e.preventDefault(); replay(this.leg.n, 'nhan'); host.dash() })
    if (fine) tips.add(this.leg.n, () => (this.horse ? ['Ngựa sắt', 'Lao xuyên đám giặc.'] : ['Né', 'Lăn một vòng, không ai đánh trúng.']))
  }

  private friend(key: string, i: number, tips: Tips | null): Friend {
    const { kit } = this, { host } = kit, n = press('l-mat-ban', this.side, '', () => this.call(i)), pic = el('span', 'l-anh', n)
    kit.skins.add(n, coin)
    el('i', 'l-vong-mau', n); el('i', 'l-quet', n)
    const secs = text(el('b', 'l-giay fd', n))
    keycap(kit, n, key)
    n.hidden = true
    const q: Friend = { n, pic, hp: cssNum(n, '--v', 0.01), sweep: cssNum(n, '--q', 0.01), secs, lit: flag(n, 'sang'), down: flag(n, 'nga'), low: flag(n, 'yeu'), id: null, pain: 9, was: true }
    tips?.add(n, () => {
      const m = q.id && host.s.mates.find(o => o.id === q.id)
      if (!m) return null
      const s = host.w.band.skill(m.id)
      return [HERO[m.id].name, m.state === 'nga' ? 'Được cáng về nghỉ, sáng mai lại dậy.' : `${s.name}: ${s.text}`]
    })
    return q
  }

  private slot(cls: string, key: string): Slot {
    const n = el('div', `l-o ${cls}`, this.row)
    n.setAttribute('role', 'button')
    this.kit.skins.add(n, coin)
    const art = el('span', 'l-o-hinh', n)
    el('i', 'l-quet', n)
    const secs = text(el('b', 'l-giay fd', n))
    keycap(this.kit, n, key)
    return { n, art, sweep: cssNum(n, '--q', 0.005), secs, lit: flag(n, 'sang'), was: true, id: '' }
  }

  /** Press and let go: the best target near him. Press and drag: aim. Drag back: never mind. */
  private aim(n: HTMLElement, k: 0 | 1 | 2) {
    const { host } = this.kit
    let id = -1, x = 0, y = 0, far = false
    n.addEventListener('pointerdown', e => {
      if (id >= 0 || e.button) return
      e.preventDefault()
      id = e.pointerId; x = e.clientX; y = e.clientY; far = false
      n.setPointerCapture(id)
      n.classList.add('ngam')
      host.skill(k, 'down', 0, 0)
    })
    n.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return
      const dx = e.clientX - x, dy = e.clientY - y, d = Math.hypot(dx, dy)
      if (d > AWAY) far = true
      n.classList.toggle('thoi', far && d < BACK)
      host.skill(k, 'move', dx, dy)
    })
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = -1
      const dx = e.clientX - x, dy = e.clientY - y, no = e.type === 'pointercancel' || (far && Math.hypot(dx, dy) < BACK)
      n.classList.remove('ngam', 'thoi')
      host.skill(k, no ? 'cancel' : 'up', dx, dy)
    }
    n.addEventListener('pointerup', end); n.addEventListener('pointercancel', end)
  }

  private skill(id: string): Skill | null { for (const k of this.kit.host.w.me.skills()) if (k.id === id) return k; return null }

  /** the next weapon he owns; bare hands only while there is nothing else */
  swap() {
    const { host } = this.kit, s = host.s.self, own: Weapon[] = s.owned.filter(w => w !== 'tay')
    if (own.length < 2) return
    if (host.cmd.wield(own[(own.indexOf(s.weapon) + 1) % own.length])) { this.kit.tap('chon'); replay(this.me.art, 'nhan') }
  }
  /** the i-th follower does what he is known for */
  call(i: number) {
    const q = this.friends[i]
    if (!q?.id || q.n.hidden) return
    replay(q.n, this.kit.host.cmd.order(q.id, 'chieu') ? 'nhan' : 'lac')
  }

  fresh() { this.had = 0; this.leap = SELF.dashCd; for (const q of this.friends) q.id = null }

  update(s: State) {
    const h = s.self, q = this.me, down = h.down > 0
    if (h.weapon !== q.weapon) { q.weapon = h.weapon; q.art.innerHTML = icon(WEAPON_ICON[h.weapon]) }
    q.down(down)
    q.arm(down ? `Dậy sau ${Math.ceil(h.down)} giây` : WEAPON[h.weapon].name)
    q.hp(clamp(h.hp / h.maxHp)); q.num(Math.max(0, Math.ceil(h.hp))); q.low(!down && h.hp < h.maxHp * 0.35)
    q.xp(clamp(h.xp / NEXT_XP(h.level))); q.level(`Cấp ${h.level}`)
    if (h.hurtT < q.pain) replay(q.n, 'dau')
    q.pain = h.hurtT
    if (this.grow.hidden === h.points > 0) this.grow.hidden = !(h.points > 0)
    if (h.points > 0) this.points(`${h.points} điểm`)
    if (h.points > this.had) replay(this.grow, 'xong')
    this.had = h.points

    for (let i = 0; i < 3; i++) {
      const o = this.slots[i], id = h.keys[i]
      if (o.id !== id) {
        o.id = id; o.was = true
        const k = id ? this.skill(id) : null
        o.n.hidden = !k
        if (k) { o.art.innerHTML = skillIcon(k); o.n.setAttribute('aria-label', k.name) }
      }
      if (id) this.tick(o, h.cds[id] ?? 0, this.skill(id)?.cd ?? 1, !down)
    }
    if (h.dashCd > this.leap || h.dashCd <= 0) this.leap = Math.max(h.dashCd, 0.1)
    if (!!s.marks.ngua !== this.horse) { this.horse = !this.horse; this.leg.art.innerHTML = icon(this.horse ? 'ngua' : 'gio') }
    this.tick(this.leg, h.dashCd, this.leap, !down)

    let n = 0
    for (const m of s.mates) if (n < 3 && (m.state === 'theo' || m.state === 'nga') && m.order === 'theo') this.face(this.friends[n++], m)
    for (; n < 3; n++) { const f = this.friends[n]; if (!f.n.hidden) { f.n.hidden = true; f.id = null } }
  }

  private face(q: Friend, m: Mate) {
    if (q.id !== m.id) {
      q.id = m.id; q.was = true; q.pain = 9
      photo(q.pic, m.id, HERO[m.id].name)
      q.n.setAttribute('aria-label', HERO[m.id].name); q.n.hidden = false
    }
    const lies = m.state === 'nga', ready = m.cd <= 0, max = this.kit.host.w.band.skill(m.id).cd
    q.hp(clamp(m.hp / m.maxHp)); q.down(lies); q.low(!lies && m.hp < m.maxHp * 0.35)
    q.sweep(lies || ready ? 1 : clamp(1 - m.cd / max)); q.lit(!lies && ready); q.secs(!lies && m.cd > 0.95 ? Math.ceil(m.cd) : '')
    if (ready && !q.was) replay(q.n, 'xong')
    q.was = ready
    if (m.hurtT < q.pain && m.hurtT < 0.1) replay(q.n, 'dau')
    q.pain = m.hurtT
  }

  private tick(o: Slot, cd: number, max: number, able: boolean) {
    const ready = cd <= 0
    o.sweep(ready ? 1 : clamp(1 - cd / max)); o.lit(ready && able)
    o.secs(cd > 0.95 ? Math.ceil(cd) : '')
    if (ready && !o.was) replay(o.n, 'xong')
    o.was = ready
  }

  on(e: Ev) { if (e.t === 'lenCap' && e.who === 'self') replay(this.me.n, 'xong') }
}
