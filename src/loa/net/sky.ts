/**
 * The worlds in the browser and on the network at once. The browser comes first: whatever is put away lies here before anything
 * is sent, so a line that breaks costs nothing, and what could not be sent goes out as soon as there is a line again.
 *
 * A world on the network has one seat. Whoever sits there sends his saves, each on top of the one before; if somebody else has
 * gone on with it meanwhile, ours does not follow any more, and then nothing is thrown away: ours becomes a world of its own.
 */
import { HomeShelf, newId, type Drawer, type WorldInfo, type WorldStore } from '../worlds.ts'
import { CloudError, type Cloud, type Taken, type Told } from './cloud.ts'

/** 'ban' somebody else is in it, 'xa' it lies on the network only and there is no line */
export class Shut extends Error { why: 'ban' | 'xa'; constructor(why: 'ban' | 'xa') { super(why); this.why = why } }

/** seconds between two signs of life, after a failure until the next try, that the list from the network is good for */
const STAY = 15, AGAIN = 20, FRESH = 8
/** how long somebody waits at the door of a world he has here as well, ms */
const DOOR = 5000

type Net = NonNullable<WorldInfo['net']>
interface Seat { id: string; net: string; term: number }
interface Job { info: WorldInfo; text: string }

export interface Watch {
  /** the list has changed */
  turn(): void
  /** the world `id` goes on as one of its own, under this name */
  fork(id: string, name: string): void
  /** somebody else has gone on with the one we sit in */
  lost(id: string): void
}

export class SkyShelf implements WorldStore {
  private home: HomeShelf
  private cloud: Cloud
  private drawer: Drawer
  private watch: Watch
  /** this window */
  private session: string = crypto.randomUUID()
  private seat: Seat | null = null
  /** what lies on the network, as far as we were told, and when */
  private told: Told[] = []; private toldAt = 0
  /** waiting to be sent: of each world the newest */
  private jobs = new Map<string, Job>()
  private busy: Promise<void> | null = null
  private timer: ReturnType<typeof setTimeout> | undefined; private beat: ReturnType<typeof setInterval> | undefined
  /** those the network does not want, too many or too large: no use asking again before the page is opened anew */
  private mute = new Set<string>()

  constructor(cloud: Cloud, drawer: Drawer, watch: Watch) { this.cloud = cloud; this.drawer = drawer; this.home = new HomeShelf(drawer); this.watch = watch; this.told = (drawer.get<Told[]>('tg-may') ?? []).map(t => ({ ...t, busy: false })) }

  // ---- the list

  private gone() { return this.drawer.get<string[]>('tg-bo') ?? [] }
  async list(): Promise<WorldInfo[]> {
    const here = await this.home.list(), gone = this.gone(), all = here.map(w => {
      const t = w.net && this.told.find(q => q.id === w.net!.id)
      if (!t) return w
      const newer = t.head > w.net!.base && !w.net!.dirty
      return { ...w, busy: t.busy, men: t.men, mine: t.mine, code: t.code, ...(newer ? { name: t.name, fire: t.fire, day: t.day, hours: t.hours, at: t.at } : {}) }
    })
    for (const t of this.told) if (t.head > 0 && !gone.includes(t.id) && !here.some(w => w.net?.id === t.id)) all.push({ id: free(t.id, here), name: t.name, preset: t.preset, fire: t.fire, day: t.day, hours: t.hours, at: t.at, busy: t.busy, men: t.men, mine: t.mine, code: t.code, away: true })
    return all.sort((a, b) => b.at - a.at)
  }
  /** Asks the network, and sends what it does not have yet. Fails without a word: the list stays as it was. */
  async refresh(now = false): Promise<void> {
    if (!now && Date.now() - this.toldAt < FRESH * 1000) return
    this.toldAt = Date.now()
    // whoever only looks at the page is nobody we need to know
    if (!this.drawer.get('may') && !(await this.home.list()).length) return
    try {
      for (const id of this.gone()) { await this.cloud.drop(id).catch(e => { if ((e as CloudError).why !== 'khong-co') throw e }); this.drawer.set('tg-bo', this.gone().filter(q => q !== id)) }
      await this.hear()
      for (const w of await this.home.list()) if (!this.jobs.has(w.id) && this.seat?.id !== w.id && (!w.net || w.net.dirty)) { const text = await this.home.load(w.id); if (text) this.jobs.set(w.id, { info: w, text }) }
      this.send()
    } catch (e) { this.sigh(e) }
  }
  private async hear() { this.told = await this.cloud.mine(this.session); this.drawer.set('tg-may', this.told); this.watch.turn() }
  /** in by a code; the id of the world in our list */
  async enter(code: string): Promise<string> {
    const net = await this.cloud.enter(code)
    this.drawer.set('tg-bo', this.gone().filter(q => q !== net))
    await this.hear()
    const here = await this.home.list()
    return here.find(w => w.net?.id === net)?.id ?? free(net, here)
  }

  // ---- opening

  /** Takes the seat and gives the newest there is. Without a line: what lies here. */
  async load(id: string): Promise<string | null> {
    const w = (await this.home.list()).find(q => q.id === id), here = w ? await this.home.load(id) : null, net = w ? w.net?.id : plain(id)
    this.rise()
    if (!net) return here
    // Nobody waited for the answer: he plays what lies here. Then nothing of it may be touched any more; his next save will see what has become of it.
    let late = false
    const look = async (): Promise<string | null> => {
      const r0 = await this.sit(net, w?.net), { term, head } = r0, n = w?.net && known(w.net, r0)
      if (late) { if (term !== null && this.seat?.net !== net) void this.cloud.leave(net, this.session, term).catch(() => {}); return null }
      if (term === null) throw new Shut('ban')
      this.hold({ id, net, term })
      if (w && head <= n!.base) { await this.note(id, n); return here }
      const r = await this.cloud.fetch(net), t = this.told.find(q => q.id === net)
      if (late) return null
      // both have gone on: ours is put beside it under a name of its own
      if (w && here && n!.dirty) { this.jobs.delete(id); await this.keep({ ...w, id: newId(), name: beside(w.name), net: undefined }, here) }
      // made, but nothing was ever put into it
      if (!r) return here
      const s = t ?? w!
      await this.keep({ id, name: s.name, preset: s.preset, fire: s.fire, day: s.day, hours: s.hours, at: s.at, net: { id: net, base: r.seq, dirty: false, code: t?.code ?? w?.net?.code } }, r.text)
      return r.text
    }
    // with one's own copy at hand nobody waits long for a poor line; without it there is nothing else to do
    const p = look(); p.catch(() => {})
    try { return await (here ? Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new CloudError('mang', 'slow')), DOOR))]) : p) } catch (e) {
      late = true
      // a seat taken above a save we have not seen would let us write over it
      if (this.seat?.net === net) void this.leave()
      if (e instanceof Shut) throw e
      this.sigh(e)
      // it was taken away by whoever made it: what lies here stays ours
      if ((e as CloudError).why === 'khong-co') this.told = this.told.filter(q => q.id !== net)
      if (w && (e as CloudError).why === 'khong-co') { await this.home.save({ ...w, net: undefined }, here!); return here }
      if (here) return here
      throw new Shut('xa')
    }
  }
  /** as `take`; somebody who has lost his identity gets in again by the code */
  private async sit(net: string, n?: Net): Promise<Taken> {
    try { return await this.cloud.take(net, this.session, n?.term) } catch (e) {
      const code = (await this.home.list()).find(w => w.net?.id === net)?.net?.code
      if ((e as CloudError).why !== 'khong-co' || !code) throw e
      await this.cloud.enter(code)
      return this.cloud.take(net, this.session, n?.term)
    }
  }

  // ---- the seat

  private hold(s: Seat) { this.seat = s; clearInterval(this.beat); this.beat = setInterval(() => void this.stay(), STAY * 1000) }
  private async stay() {
    const s = this.seat
    if (!s || this.busy) return
    try { if (!(await this.cloud.stay(s.net, this.session, s.term)) && this.seat === s) await this.wake() } catch (e) { if ((e as CloudError).why === 'khong-co') this.rise(); else this.sigh(e) }
  }
  private rise() { this.seat = null; clearInterval(this.beat) }
  /** Up from the seat once everything is sent. `last`: the page closes. */
  async leave(last = false) {
    const s = this.seat
    if (!s) return
    // No time to wait for anything. The seat may be given up before the last save is there: that one counts all the same, as long as nobody has sat down.
    if (last) { this.closed = true; clearInterval(this.beat); void this.cloud.leave(s.net, this.session, s.term, true).catch(() => {}); return }
    await this.settled()
    if (this.seat !== s) return
    this.rise()
    await this.cloud.leave(s.net, this.session, s.term).catch(e => this.sigh(e))
  }
  /** the window was away: sits down again, if nobody has gone on with it meanwhile */
  async wake(id = this.seat?.id) {
    this.closed = false
    const w = id && (await this.home.list()).find(q => q.id === id)
    if (!w || !w.net) return
    try {
      const r = await this.sit(w.net.id, w.net), { term, head } = r, n = known(w.net, r)
      await this.note(w.id, n)
      if (term !== null && head <= n.base) this.hold({ id: w.id, net: w.net.id, term }); else { if (term !== null) void this.cloud.leave(w.net.id, this.session, term).catch(() => {}); this.rise(); this.watch.lost(w.id) }
    } catch (e) { this.sigh(e) }
  }

  // ---- putting away

  /** the page is closing: what has begun may end, nothing new is taken */
  private closed = false
  /** the last that was put away, until it lies in the browser */
  private saving: Promise<unknown> = Promise.resolve()
  save(info: WorldInfo, text: string): Promise<boolean> { const p = this.lay(info, text); this.saving = p; return p }
  private async lay(info: WorldInfo, text: string): Promise<boolean> {
    // how it stands on the network only we know, not whoever plays
    const was = (await this.home.list()).find(q => q.id === info.id)?.net, w: WorldInfo = { id: info.id, name: info.name, preset: info.preset, fire: info.fire, day: info.day, hours: info.hours, at: info.at, net: was && { ...was, dirty: true, sent: undefined, term: undefined } }
    const ok = await this.keep(w, text)
    if (ok) { this.jobs.set(w.id, { info: w, text }); this.send() }
    return ok
  }
  /** Into the browser. If there is no room, those give way that lie on the network just as they are here: they can be fetched again. */
  private async keep(w: WorldInfo, text: string): Promise<boolean> {
    if (await this.home.save(w, text)) return true
    for (const q of (await this.home.list()).reverse()) {
      if (q.id === w.id || !q.net?.code || q.net.dirty || this.jobs.has(q.id)) continue
      await this.home.drop(q.id)
      if (await this.home.save(w, text)) return true
    }
    return false
  }
  /** everything that was put away so far has been sent, or has failed to be */
  async settled() { await this.saving; while (this.busy) await this.busy }
  /** the line has just failed: until the clock runs out only something new is tried */
  private failed = false
  private send() {
    this.failed = false
    // something may have come in just as the last round was ending
    this.busy ??= this.run().finally(() => { this.busy = null; if (this.jobs.size && !this.failed) this.send(); else this.watch.turn() })
  }
  private async run() {
    clearTimeout(this.timer)
    for (;;) {
      const id = this.seat && this.jobs.has(this.seat.id) ? this.seat.id : this.jobs.keys().next().value, job = id === undefined ? undefined : this.jobs.get(id)
      if (!id || !job) return
      this.jobs.delete(id)
      if (this.mute.has(id)) continue
      try { await this.push(job) } catch (e) {
        // tried again only for want of a line: what is refused once is refused twice
        if ((e as CloudError).why !== 'mang') this.mute.add(id)
        else { if (!this.jobs.has(id)) this.jobs.set(id, job); this.failed = true; this.timer = setTimeout(() => this.send(), AGAIN * 1000); this.sigh(e); return }
        this.sigh(e)
      }
    }
  }
  private async net(id: string) { return (await this.home.list()).find(q => q.id === id)?.net }
  private async note(id: string, net: Net | undefined, name?: string) { const w = (await this.home.list()).find(q => q.id === id); if (w) this.home.note({ ...w, net, ...(name ? { name } : {}) }) }

  private async push({ info, text }: Job): Promise<void> {
    const old = await this.net(info.id)
    // written down before it is asked for: if no answer comes, the next try finds the same one
    let n: Net = old ?? { id: crypto.randomUUID(), base: 0, dirty: true }
    if (!old) await this.note(info.id, n)
    // thrown away meanwhile
    if (!(await this.net(info.id))) return
    if (!n.code) await this.note(info.id, (n = { ...n, code: await this.cloud.make(n.id, info.name, info.preset) }))
    const mine = this.seat?.id === info.id
    for (let tries = 0; tries < 4; tries++) {
      let term: number | null = this.seat?.net === n.id ? this.seat.term : null
      if (term === null) {
        // it lies here and is known as not sent
        if (this.closed) return
        const r: Taken | null = await this.sit(n.id, n).catch(e => { if ((e as CloudError).why === 'khong-co') return null; throw e })
        // it had arrived the last time, only we did not hear of it
        if (r && (n = known(n, r)) && !n.dirty) { await this.note(info.id, n); if (r.term !== null && r.head <= n.base && this.playing === info.id) this.hold({ id: info.id, net: n.id, term: r.term }); else if (r.term !== null) void this.cloud.leave(n.id, this.session, r.term).catch(() => {}); return }
        // taken away on the network, but it lives on here; or somebody else is in it and has gone on
        if (!r || (r.head > n.base)) { if (r && r.term !== null) void this.cloud.leave(n.id, this.session, r.term).catch(() => {}); return this.fork(info, text) }
        // somebody sits there and has saved nothing yet: ours waits
        if (r.term === null) { if (mine || this.playing === info.id) return this.fork(info, text); return }
        term = r.term
        if (this.playing === info.id) this.hold({ id: info.id, net: n.id, term })
      }
      if (!this.jobs.has(info.id)) await this.note(info.id, (n = { ...n, sent: n.base + 1, term }))
      try {
        const seq = await this.cloud.put(n.id, this.session, term, n.base, text, info, this.closed || (typeof document === 'object' && document.hidden))
        await this.note(info.id, { ...n, base: seq, dirty: this.jobs.has(info.id), sent: undefined, term: undefined })
        if (this.playing !== info.id) await this.cloud.leave(n.id, this.session, term)
        return
      } catch (e) {
        const why = (e as CloudError).why
        if (why === 'khong-giu') { this.rise(); continue }
        if (why !== 'lech') throw e
        // under our own number nobody else can have written: an answer of ours was lost on the way
        const r = await this.cloud.take(n.id, this.session)
        if (r.term !== term || r.head !== n.base + 1) { this.rise(); continue }
        await this.note(info.id, (n = { ...n, base: r.head }))
      }
    }
    throw new CloudError('mang', 'no luck')
  }
  private async fork(info: WorldInfo, text: string) {
    const name = beside(info.name)
    if (this.seat?.id === info.id) this.rise()
    await this.note(info.id, undefined, name)
    if (this.playing === info.id) this.watch.fork(info.id, name)
    return this.push({ info: { ...info, name }, text })
  }
  /** the world on the table; '' none */
  playing = ''

  async drop(id: string) {
    const w = (await this.home.list()).find(q => q.id === id), net = w ? w.net?.id : plain(id)
    this.jobs.delete(id)
    if (this.seat?.id === id) this.rise()
    await this.home.drop(id)
    if (net) { this.drawer.set('tg-bo', [...this.gone(), net]); this.told = this.told.filter(q => q.id !== net); void this.refresh(true) }
  }
  private sigh(e: unknown) { console.info('the network:', e instanceof Error ? e.message : e) }
}
/** One that lies on the network only goes by its number there. Ours that has parted from it may still carry that very number, so a sign is put behind. */
const free = (id: string, here: readonly WorldInfo[]) => { while (here.some(w => w.id === id)) id += '+'; return id }
const plain = (id: string) => id.replace(/\++$/, '')
/** What was sent had arrived, only the answer was lost: then ours follows from it, whoever has gone on since. */
const known = (n: Net, r: Taken): Net => (n.sent !== undefined && r.then !== null && r.then >= n.sent ? { ...n, base: n.sent, dirty: false, sent: undefined, term: undefined } : n)
const beside = (name: string) => { const m = name.match(/^(.*) (\d+)$/); return m ? `${m[1].slice(0, 20)} ${+m[2] + 1}` : `${name.slice(0, 21)} 2` }
