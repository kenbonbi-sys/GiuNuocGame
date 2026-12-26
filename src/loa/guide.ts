/**
 * Teaches by doing: one short line at a time and a mark on the thing itself, never a page to read. The first day goes from
 * thing to thing in the order in which one needs them; whatever is already done is passed over in silence. Later a line
 * the first time something new matters. What was said is kept in the marks of the game (`g.<id>`), so nothing is said twice.
 */
import { TOOL_COST, WEAPON, heart } from './core/data.ts'
import { HERO } from './core/heroes.ts'
import type { Cost, Ev, HeroId, Hint, Near, NodeKind, Plan, Res, World, WorkKind } from './core/types.ts'

/** what the guide needs from the page around the game */
export interface GuideHost { hint(h: Hint | null): void; plan(): Plan | null; opened(): number; near(): Near | null; /** the key of a card in the tray, if it has one */ card(k: WorkKind): string | undefined }

interface Line { text: string; key?: string; /** where the mark stands and how high over the ground */ at?: { x: number; z: number } | null; up?: number }
interface Step {
  id: string
  /** its moment has come; `done`: nothing left to say, for good */
  when(): boolean; done(): boolean
  say(touch: boolean): Line
  /** seconds after which it has been said enough */
  life?: number
}

/** how high the mark hangs over what can be gathered */
const UP: Record<NodeKind, number> = { canh: 1.4, cuoi: 1.2, tranh: 1.8, luaMa: 1.8, tre: 6.5, cay: 7, lim: 8, da: 2.8, dong: 2.8, sat: 2.8 }
/** walls and stakes that make a beginning */
const WALLS = 6, STAKES = 3
/** seconds of silence between two lines, so that they do not chase each other; and how long a line stands at least, even when its moment passes */
const PAUSE = 0.7, STAY = 2.6

export class Guide {
  private w: World
  private host: GuideHost
  private touch = false
  private now: Step | null = null
  private nowT = 0
  /** seconds each line with an end has been on show, all its turns together */
  private heard: Record<string, number> = {}
  private hour = ''
  private lookT = 0
  private rest = 0
  private shown = ''
  /** the same object for as long as one line stands: the interface may follow it while it moves */
  private at = { x: 0, y: 0, z: 0 }
  private from: { x: number; z: number }
  /** the thing the mark is on: kept until it is used up, or something much nearer turns up */
  private wild: number = -1
  /** foe under the mark, by id */
  private foe = -1
  private rolled = false
  private cast = false
  private felled = 0
  private front: { x: number; z: number; dx: number; dz: number } | null = null

  constructor(w: World, host: GuideHost) {
    this.w = w; this.host = host
    this.from = { x: w.s.self.x, z: w.s.self.z }
  }

  setTouch(on: boolean) { this.touch = on; this.shown = '' }
  /** the line on show, for the tools */
  get page() { return this.now?.id ?? '' }
  /** says nothing more in this game */
  stop() { this.hush(); this.steps = [] }

  // ---- what the lines ask about

  private get s() { return this.w.s }
  private has(c: Cost) { for (const r in c) if (this.s.stock[r as Res] < c[r as Res]!) return false; return true }
  private number(k: WorkKind) { let n = 0; for (const b of this.s.works) if (b.kind === k && !b.ruined) n++; return n }
  private distance(p: { x: number; z: number }) { return Math.hypot(p.x - this.s.self.x, p.z - this.s.self.z) }
  private nearest(k: NodeKind) {
    const { s } = this, was = this.wild >= 0 ? s.wilds[this.wild] : undefined
    let best = -1, bd = was && was.kind === k && was.left > 0 ? this.distance(was) - 4 : Infinity
    if (bd < Infinity) best = this.wild
    for (let i = 0; i < s.wilds.length; i++) { const n = s.wilds[i]; if (n.kind !== k || n.left <= 0) continue; const d = this.distance(n); if (d < bd) { bd = d; best = i } }
    this.wild = best
    return best >= 0 ? s.wilds[best] : null
  }
  /** The ground before the fire on the side they come from: a good place for the first wall. */
  private way() {
    if (this.front) return this.front
    const { land, grid } = this.w, g = land.gates.find(q => q.id === this.s.forecast.gates[0]) ?? land.gates[0]
    const l = Math.hypot(g.x, g.z) || 1, a = Math.atan2(g.x / l, g.z / l)
    let best = { x: (g.x / l) * 17, z: (g.z / l) * 17, dx: g.x / l, dz: g.z / l }, top = -1
    for (const r of [17, 15, 19, 21]) for (const t of [0, 0.25, -0.25, 0.5, -0.5]) {
      const dx = Math.sin(a + t), dz = Math.cos(a + t), x = dx * r, z = dz * r
      let n = 0
      for (let i = -3; i <= 3; i++) if (grid.fits('luy', x - dz * i * 2, z + dx * i * 2, 0)) n++
      if (n > top) { top = n; best = { x, z, dx, dz } }
    }
    return (this.front = best)
  }
  private fire = { x: 0, z: 0 }
  private spot = { x: 0, z: 0 }
  private out(r: number) { const f = this.way(); this.spot.x = f.x + f.dx * r; this.spot.z = f.z + f.dz * r; return this.spot }
  private hurt() { for (const b of this.s.works) if (b.ruined || b.hp < b.maxHp * 0.7) return b; return null }
  private friend(): { id: HeroId; x: number; z: number } | null {
    let best = null, bd = Infinity
    for (const c of this.w.land.camps) {
      const m = this.s.mates.find(q => q.id === c.hero)
      if (m?.state !== 'xa') continue
      const d = Math.hypot(c.x, c.z)
      if (d < bd) { bd = d; best = { id: c.hero, x: c.x, z: c.z } }
    }
    return best
  }

  // ---- how they are said

  /** the words stay as they are when he gets there: over the thing itself the interface says what E does */
  private gather(k: NodeKind, text: string): Line { return { text, key: 'E', at: this.nearest(k), up: UP[k] } }
  /** goods for something that is made next: whichever is missing is fetched first */
  private fetch(c: Cost, then: () => Line): Line {
    const { stock } = this.s
    // with an axe a tree gives more than all the sticks that lie about
    if (stock.go < (c.go ?? 0)) return this.s.self.tool ? this.gather('cay', 'Đốn cây lấy gỗ') : this.gather('canh', 'Nhặt thêm cành khô')
    if (stock.da < (c.da ?? 0)) return this.gather('cuoi', 'Nhặt thêm đá cuội')
    if (stock.rom < (c.rom ?? 0)) return this.gather('tranh', 'Cắt thêm cỏ tranh')
    if (stock.tre < (c.tre ?? 0)) return this.gather('tre', 'Chặt thêm tre')
    return then()
  }
  private byFire(what: string, pick: string): Line {
    const b = this.s.works.find(q => q.kind === 'loi')
    if (b && this.host.opened() === b.id) return { text: pick }
    return { text: what, key: 'E', at: this.fire, up: 4 }
  }
  private lay(k: WorkKind, pick: string, put: string, at: { x: number; z: number }): Line {
    return this.host.plan()?.kind === k ? { text: put, at, up: 1.5 } : { text: pick, key: this.host.card(k), at, up: 1.5 }
  }

  // ---- the lines

  private steps: Step[] = this.make()
  private make(): Step[] {
    const morning = () => this.s.phase === 'sang', first = () => morning() && this.s.day === 1
    const fight = () => this.s.phase === 'giac' || this.s.phase === 'dem'
    return [
      // the first day, one thing after the other
      {
        id: 'di', when: first, done: () => this.distance(this.from) > 3 || heart(this.s) > 0,
        say: t => (t ? { text: 'Kéo ngón tay bên trái để đi' } : { text: 'Đi thử vài bước', key: 'WASD' }),
      },
      { id: 'canh', when: first, done: () => this.s.stock.go >= 10 || heart(this.s) > 0, say: t => this.gather('canh', t ? 'Tới gần, bấm nút để nhặt cành khô' : 'Tới gần, giữ E để nhặt cành khô') },
      { id: 'cuoi', when: first, done: () => this.s.stock.da >= 7 || heart(this.s) > 0, say: () => this.gather('cuoi', 'Nhặt đá cuội kê bếp') },
      {
        id: 'nhom', when: morning, done: () => heart(this.s) > 0,
        say: () => this.fetch({ go: 6, da: 4 }, () => ({ text: 'Nhóm lửa thiêng ở giữa bãi', key: 'E', at: this.fire, up: 1.6 })),
      },
      { id: 'tranh', when: first, done: () => this.s.stock.rom >= 6 || this.s.self.owned.includes('no'), say: () => this.gather('tranh', 'Cắt cỏ tranh bện dây nỏ') },
      { id: 'riu', when: morning, done: () => this.s.self.tool > 0, say: () => this.fetch(TOOL_COST[1], () => this.byFire('Về bên lửa đẽo rìu đá', 'Chọn rìu đá')) },
      { id: 'tre', when: first, done: () => this.s.stock.tre >= 10 || this.s.self.owned.includes('no') || this.number('luy') > 0, say: () => this.gather('tre', 'Có rìu rồi, chặt tre thôi') },
      { id: 'no', when: first, done: () => this.s.self.owned.includes('no'), say: () => this.fetch(WEAPON.no.cost, () => this.byFire('Về bên lửa chuốt cây nỏ', 'Chọn nỏ')) },
      {
        id: 'luy', when: first, done: () => this.number('luy') >= WALLS,
        say: t => this.fetch({ tre: this.host.plan() ? 2 : Math.max(2, (WALLS - this.number('luy')) * 2) }, () => this.lay('luy', 'Giặc sẽ tới từ phía này. Chọn Lũy', t ? 'Kéo một đường chắn ngang đây rồi bấm Đặt' : 'Kéo chuột một đường chắn ngang đây', this.out(0))),
      },
      { id: 'chong', when: first, done: () => this.number('chong') >= STAKES, say: () => this.fetch({ tre: 2 }, () => this.lay('chong', 'Chọn Bãi chông', 'Cắm chông trước lũy', this.out(4))) },
      { id: 'gian', when: first, done: () => this.number('thieu') > 0, say: () => this.fetch({ go: 10, da: 4 }, () => this.lay('thieu', 'Chọn Giàn thiêu, để đổi xác giặc lấy tiền', 'Dựng giàn thiêu gần lũy', this.out(-5))) },
      { id: 'tu', when: first, done: () => !first(), say: () => ({ text: 'Xong rồi thì thổi tù và, gọi giặc tới', key: 'G' }) },

      // the first fight, dusk and night
      {
        id: 'danh', when: () => this.s.phase === 'giac' && this.s.foes.n > 0 && this.near(26) >= 0, done: () => this.felled >= 3 || (this.s.phase === 'sang' && this.s.day > 1),
        say: t => (this.follow(), { text: t ? 'Tới gần giặc là tự đánh' : 'Trỏ vào giặc, giữ chuột trái để đánh', at: this.spot, up: 2.6 }),
      },
      { id: 'lan', when: () => fight() && this.s.self.hp < this.s.self.maxHp * 0.75 && this.near(5) >= 0, done: () => this.rolled, life: 9, say: () => ({ text: 'Bị vây thì lăn ra ngoài', key: 'Space' }) },
      {
        id: 'xac', when: () => this.s.phase === 'chieu' && this.body() !== null, done: () => this.s.self.load.length > 0 || this.s.report.gathered > 0,
        say: () => ({ text: 'Vác xác giặc về lửa trước khi trời tối', key: 'E', at: this.body(), up: 1.2 }),
      },
      {
        id: 'thieu', when: () => this.s.self.load.length > 0, done: () => this.s.report.coins > 0,
        say: () => ({ text: 'Đưa xác vào lửa đổi lấy tiền', key: 'E', at: this.s.works.find(b => b.kind === 'thieu' && !b.ruined) ?? this.fire, up: 3 }),
      },
      { id: 'gomHet', when: () => this.s.phase === 'chieu' && this.s.report.gathered > 0 && this.body() !== null, done: () => false, life: 8, say: () => ({ text: 'Đêm xuống, xác còn sót sẽ đứng dậy', at: this.body(), up: 1.2 }) },
      { id: 'dem', when: () => this.s.phase === 'dem' && this.s.foes.n > 0, done: () => false, life: 7, say: () => ({ text: 'Xác dậy rồi! Về gần lửa mà đánh', at: this.fire, up: 5 }) },

      // later, when it first matters
      { id: 'hoc', when: () => this.s.self.points > 0 && !fight(), done: () => this.s.self.learnt.length > 0, life: 10, say: t => ({ text: t ? 'Lên cấp rồi. Mở cây kỹ năng mà học' : 'Lên cấp rồi. Mở cây kỹ năng', key: 'K' }) },
      { id: 'nhaDai', when: () => morning() && this.s.day > 1, done: () => heart(this.s) > 1, life: 14, say: () => ({ text: 'Nâng lửa thiêng lên Nhà dài để mở chòi nỏ', key: 'E', at: this.fire, up: 5 }) },
      {
        id: 'ban', when: () => morning() && this.s.day > 1 && this.friend() !== null, done: () => this.s.mates.some(m => m.state !== 'xa'), life: 14,
        say: () => { const f = this.friend(); return { text: f ? `${HERO[f.id].name} đang chờ bên đống lửa đằng kia` : 'Có người đang chờ bên đống lửa đằng kia', at: f, up: 4 } },
      },
      { id: 'sua', when: () => morning() && this.s.day > 1 && this.hurt() !== null, done: () => false, life: 9, say: () => ({ text: 'Lũy hỏng thì lại gần, giữ phím để sửa', key: 'E', at: this.hurt(), up: 3 }) },
      { id: 'chieu', when: () => fight() && this.s.self.keys[0] !== '' && this.near(14) >= 0, done: () => this.cast, life: 9, say: t => ({ text: t ? 'Kéo nút chiêu về chỗ giặc đông rồi thả' : 'Trỏ vào chỗ giặc đông rồi tung chiêu', key: 'Q' }) },
      { id: 've', when: () => morning() && this.s.left < 16 && this.distance(this.fire) > 45, done: () => false, life: 8, say: () => ({ text: 'Giặc sắp tới, về thành thôi', at: this.fire, up: 6 }) },
      { id: 'tuong', when: () => fight() && this.s.chiefs.length > 0, done: () => false, life: 8, say: () => ({ text: 'Tướng giặc vung tay thì tránh khỏi vòng đỏ', key: 'Space' }) },
    ]
  }

  private near(r: number) { return this.w.army.nearest(this.s.self.x, this.s.self.z, r) }
  /** the mark stays on one of them until he falls */
  private follow() {
    const f = this.s.foes
    let i = this.foe >= 0 ? this.w.army.row(this.foe) : -1
    if (i < 0) { i = this.near(40); this.foe = i >= 0 ? f.id[i] : -1 }
    if (i >= 0) { this.spot.x = f.x[i]; this.spot.z = f.z[i] }
  }
  private lying: { x: number; z: number } | null = null
  private body() { return this.lying }

  // ---- what happens

  on(e: Ev) {
    if (e.t === 'lan') this.rolled = true
    else if (e.t === 'chieu' && e.who === 'self') this.cast = true
    else if (e.t === 'chet' && e.mine) this.felled++
    else if (e.t === 'pha') { this.front = null; this.lookT = 0 }
  }

  private put(id: string, l: Line | null) {
    const sig = l ? `${id}|${l.text}|${l.key ?? ''}|${l.at ? 1 : 0}` : ''
    if (l?.at) { this.at.x = l.at.x; this.at.z = l.at.z; this.at.y = Math.max(0, this.w.land.y(l.at.x, l.at.z)) + (l.up ?? 2) }
    if (sig === this.shown) return
    this.shown = sig
    this.host.hint(l ? { id, text: l.text, key: this.touch ? undefined : l.key, at: l.at ? (this.at = { ...this.at }) : undefined } : null)
  }
  private hush() { this.now = null; this.put('', null) }
  private mark(q: Step) { this.s.marks['g.' + q.id] = 1; if (q === this.now) { this.hush(); this.rest = PAUSE } }

  update(dt: number) {
    const q = this.now
    if (q) { this.nowT += dt; if (q.life !== undefined) this.heard[q.id] = (this.heard[q.id] ?? 0) + dt }
    this.rest -= dt
    // the mark goes with a man who runs; all the rest is worth a look a few times a second
    if (q?.id === 'danh') { this.follow(); this.at.x = this.spot.x; this.at.z = this.spot.z }
    if ((this.lookT -= dt) > 0) return
    this.lookT = 0.15
    const { s } = this, m = s.marks
    this.lying = s.phase === 'chieu' ? this.w.dead.near(s.self.x, s.self.z, 200) : null
    const same = this.hour === s.phase
    this.hour = s.phase
    let next: Step | null = null
    for (const p of this.steps) {
      if (m['g.' + p.id]) continue
      const on = p.when() || (p === this.now && same && this.nowT < STAY)
      // something done out of turn needs no line any more. What was said for long enough has been heard
      if (p.done() || (p.life !== undefined && (this.heard[p.id] ?? 0) > p.life)) { this.mark(p); continue }
      if (on && !next) next = p
    }
    if (next !== this.now) {
      if (this.now) this.hush()
      if (!next || this.rest > 0) return
      this.now = next; this.nowT = 0; this.wild = -1; this.foe = -1
    }
    if (this.now) this.put(this.now.id, this.now.say(this.touch))
  }
}
