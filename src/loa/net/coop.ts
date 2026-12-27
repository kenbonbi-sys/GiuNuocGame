/** Playing with a friend, as the game sees it: a room, who is in it, and the two ends of the wire tied to the running game. */
import type { Ev } from '../core/types.ts'
import type { Sim } from '../sim/sim.ts'
import { Far } from './far.ts'
import { Home } from './home.ts'
import { TONGUE, enterRoom, newCode, openRoom, type Door, type Link, type Why } from './link.ts'
import type { Row } from './wire.ts'

/** nobody; the room is being opened; open and empty; the friend is with us. And for him who comes: on the way; there, but the other one has not begun; it did not work */
export type RoomState = 'khong' | 'mo' | 'cho' | 'cung' | 'vao' | 'doi' | 'hong'
export interface RoomView { state: RoomState; guest: boolean; link: string; why: Why | 'day' | 'cu' | 'dong' | '' }

/** seconds without a letter until he is given up; between two tries to find the way back, and how many */
const SILENCE = 12, AGAIN = 2.5, TRIES = 12

interface Field { play(sim: Sim): void; wait(): void; home(): void; again(): void; tell(v: string): void }

export class Coop {
  readonly view: RoomView = { state: 'khong', guest: false, link: '', why: '' }
  /** counts up whenever `view` has changed */
  turn = 0
  private field: Field
  private door: Door | null = null
  private link: Link | null = null
  private code = ''
  private sim: Sim | null = null
  private home: Home | null = null
  private far: Far | null = null
  private still = 0
  private ping = 0
  private tries = 0
  private last: Why = 'khongNoi'
  private again = 0
  /** rooms opened and left again: an answer to an old question is thrown away */
  private no = 0

  constructor(field: Field) { this.field = field }

  static get able() { return typeof RTCPeerConnection === 'function' && location.protocol.startsWith('http') }
  /** the code in the address, of him who was sent a link */
  static get asked() { return new URLSearchParams(location.search).get('phong')?.toLowerCase().match(/^[a-z0-9]{4,12}$/)?.[0] ?? '' }

  /** both are in the same game now: time does not stand still for one alone */
  get together() { return this.view.state === 'cung' }
  private set(state: RoomState, why: RoomView['why'] = '') { this.view.state = state; this.view.why = why; this.turn++ }

  // ---- the one whose game it is

  open() {
    if (this.view.guest || (this.view.state !== 'khong' && this.view.state !== 'hong')) return
    this.shut()
    const no = this.no
    // the same link holds as long as the page is open
    this.code ||= newCode()
    this.view.guest = false; this.view.link = `${location.origin}${location.pathname}?phong=${this.code}`
    this.set('mo')
    openRoom(this.code, {
      ready: () => { if (no === this.no && this.view.state === 'mo') this.set('cho') },
      come: l => { if (no === this.no) this.come(l); else l.close() },
      fail: w => { if (no === this.no && this.view.state === 'mo') { this.code = ''; this.shut(); this.set('hong', w) } },
    }).then(d => { if (no === this.no) this.door = d; else d.close() }, () => { if (no === this.no) this.set('hong', 'mang') })
  }
  private come(l: Link) {
    l.ears = {
      hear: m => {
        if (m.m !== 'hi') { if (l === this.link) this.hear(m); return }
        if (m.v !== TONGUE) { l.send({ m: 'no', why: 'cu' }); l.close(); return }
        // he himself, back again before we noticed that he was gone
        const back = !!this.link && m.who === this.who
        if (this.link && !back) { l.send({ m: 'no', why: 'day' }); l.close(); return }
        if (back) { this.link!.ears = null; this.link!.close() }
        this.who = String(m.who); this.link = l; this.still = 0
        this.attach(true)
      },
      men: () => {},
      lost: () => { if (l === this.link) this.lose() },
    }
  }
  private who = ''
  private attach(news = false) {
    const l = this.link
    if (!l) return
    this.home = null
    if (!this.sim) { l.send({ m: 'cho' }); this.set('doi'); return }
    // two together keep to Cổ Loa for now: the country beyond is made round one alone
    const { land, s } = this.sim.w, me = s.self
    land.shut = true
    if (!land.open(me.x, me.z)) { me.x = 2; me.z = 7; this.sim.w.roam.settle() }
    this.sim.join()
    this.home = new Home(this.sim, { text: m => l.send(m), men: b => l.men(b), load: () => l.load() })
    this.home.hello()
    this.set('cung')
    if (news) this.field.tell('Người bạn đã vào thành')
  }
  private hear(m: Row) {
    this.still = 0
    if (m.m === 'bye') { this.lose(); return }
    if (m.m === 'again') { this.field.again(); return }
    try { this.home?.take(m) } catch (err) { console.warn(err) }
  }
  /** the friend is gone; the room stays open for him */
  private lose() {
    const l = this.link, was = this.home
    this.link = null; this.home = null
    if (l) { l.ears = null; l.close() }
    if (this.sim) this.sim.w.land.shut = false
    if (was) { this.sim?.leave(); this.field.tell('Người bạn đã rời thành') }
    if (this.door) this.set('cho')
  }

  /** another game is on the table; null: the title */
  table(sim: Sim | null) {
    if (this.view.guest) { if (!(sim instanceof Far)) this.close(); return }
    this.sim = sim
    if (this.link) this.attach()
  }

  // ---- the one who comes

  enter(code = this.code) {
    if (!code) return
    const why = this.again <= 0 && this.tries ? this.view.why : ''
    this.shut(true)
    this.code = code; this.view.guest = true
    this.set('vao', why)
    const no = this.no
    enterRoom(code, {
      open: l => {
        if (no !== this.no) { l.close(); return }
        this.link = l; this.still = 0
        l.ears = { hear: m => this.told(m), men: b => { this.still = 0; this.far?.men(b) }, lost: () => { if (l === this.link) { this.last = 'khongNoi'; this.astray() } } }
        l.send({ m: 'hi', v: TONGUE, who: ME })
      },
      fail: w => { if (no !== this.no) return; this.last = w; if (this.tries > 0 || w === 'khongCo') this.astray(); else this.fail(w) },
    }).then(d => { if (no === this.no) this.door = d; else d.close() }, () => { if (no === this.no) this.fail('mang') })
  }
  private fail(w: RoomView['why']) { this.shut(); this.view.guest = true; this.far = null; this.set('hong', w); this.field.home() }
  private told(m: Row) {
    this.still = 0
    switch (m.m) {
      case 'world': {
        const l = this.link!, first = !this.far
        this.tries = 0
        this.far = new Far(String(m.text), Number(m.time), q => l.send(q))
        this.set('cung')
        this.field.play(this.far)
        if (first) this.field.tell('Bạn đã vào thành')
        break
      }
      case 'd': this.far?.news(m); break
      case 'cho': this.far = null; this.set('doi'); this.field.wait(); break
      case 'no': this.fail(m.why === 'day' ? 'day' : 'cu'); break
      case 'bye': this.fail('dong')
    }
  }
  /** the wire has broken: he looks for the way back for a while */
  private astray() {
    this.shut(true); this.view.guest = true
    if (++this.tries > TRIES) { this.tries = 0; this.fail(this.last); return }
    if (this.tries === 1 && this.far) this.field.tell('Mất kết nối, đang nối lại')
    this.again = AGAIN
    // the other one may just be sending the link and have his page asleep
    this.set('vao', this.far ? '' : this.last)
  }

  // ---- both

  private shut(keep = false) {
    this.no++
    const l = this.link
    this.link = null; this.home = null; this.again = 0
    if (!keep) this.tries = 0
    if (l) { l.ears = null; l.close() }
    this.door?.close(); this.door = null
  }
  close() {
    this.link?.send({ m: 'bye' })
    const guest = this.view.guest
    if (!guest && this.home) this.sim?.leave()
    if (!guest && this.sim) this.sim.w.land.shut = false
    this.shut(); this.far = null; this.view.guest = false
    if (guest) this.code = ''
    if (Coop.asked) history.replaceState(null, '', location.pathname)
    this.set('khong')
  }
  /** for one who has come: the same day once more is for the other to give */
  beg() { this.link?.send({ m: 'again' }) }

  say(e: Ev) { this.home?.hear(e) }
  /** `ran`: how far the rules have gone on, `dt`: how much time has passed */
  step(ran: number, dt: number) {
    if (this.again > 0 && (this.again -= dt) <= 0) { this.enter(); return }
    if (!this.link) return
    this.home?.step(ran)
    if ((this.ping -= dt) <= 0) { this.ping = 1; this.link.send({ m: 'p' }) }
    if ((this.still += Math.min(dt, 0.5)) > SILENCE) { if (this.view.guest) this.astray(); else this.lose() }
  }
}
/** a name for this page, so that he who comes back is known again */
const ME = Math.random().toString(36).slice(2)
