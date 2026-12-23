/**
 * What the game does, heard. Every sim event picks a recording, a place in the stereo picture and a loudness.
 * There are never more than a couple of dozen voices: each kind has its own limit, a crowd of the same kind
 * plays softer, and the least important voice makes room when the house is full.
 */
import type { EnemyKind, GameState, SimEvent } from '../core/types.ts'
import { SPELL_T } from '../core/data.ts'
import { clamp } from '../core/math.ts'
import { RIVERS } from '../sim/board.ts'
import { NAMES, type Bank } from './bank.ts'
import { db, type Desk } from './desk.ts'
import { Loop } from './loop.ts'

/** Distance from the middle of the picture at which a sound is gone. */
const EARSHOT = 46
const MOST = 24

interface How {
  /** loudness; all recordings read the same before this */
  db: number
  /** most at once, and least seconds between two */
  max?: number
  gap?: number
  /** random detuning, as a share of the pitch */
  loose?: number
  /** 0 dry .. 3 far away in the hall */
  wet?: 0 | 1 | 2 | 3
  /** who gives way when the house is full: higher stays */
  rank?: number
}

/** Every kind of sound: how loud, how many, how often. */
const HOW: Record<string, How> = {
  goBam: { db: -9, max: 2, gap: 0.03, rank: 5, wet: 0 }, goChon: { db: -15, max: 2, gap: 0.04, rank: 4, wet: 0 },
  goMo: { db: -10, max: 1, rank: 5, wet: 0 }, goDong: { db: -11, max: 1, rank: 5, wet: 0 }, goLoi: { db: -9, max: 1, gap: 0.12, rank: 5, wet: 0, loose: 0 },
  no: { db: -8, max: 5, gap: 0.028, loose: 0.05 }, lien: { db: -9, max: 5, gap: 0.03, loose: 0.05 },
  sung: { db: -2, max: 2, gap: 0.1, rank: 3 }, phao: { db: -2, max: 3, gap: 0.06, rank: 3, wet: 2 },
  troi: { db: -10, max: 6, gap: 0.03, loose: 0.002, rank: 2, wet: 2 }, hoLua: { db: -5, max: 3, gap: 0.05, rank: 3 }, cauNuoc: { db: -2, max: 2, rank: 3 },
  ten: { db: -11, max: 5, gap: 0.03, loose: 0.08 }, choang: { db: -9, max: 2, gap: 0.08, rank: 2 },
  noPhao: { db: 0, max: 3, gap: 0.05, rank: 3, wet: 2 }, noSung: { db: -2, max: 2, gap: 0.08, rank: 3 }, huc: { db: -5, max: 3, gap: 0.05, rank: 2 },
  chetTom: { db: -9, max: 4, gap: 0.035, loose: 0.08 }, chetCua: { db: -6, max: 3, gap: 0.05, loose: 0.05, rank: 2 }, chetEch: { db: -7, max: 2, gap: 0.05, rank: 2 },
  hoiMa: { db: -8, max: 3, gap: 0.08, rank: 2, wet: 2 }, chetLuong: { db: -2, max: 2, rank: 3, wet: 2 }, chetAo: { db: -9, max: 2, gap: 0.05, wet: 2 },
  chetHo: { db: 2, max: 1, rank: 5, wet: 2 }, chetMoc: { db: 3, max: 1, rank: 5, wet: 2 }, chetNgu: { db: 3, max: 1, rank: 5, wet: 2 },
  xien: { db: -4, max: 5, gap: 0.045, loose: 0.06, rank: 3 }, macCan: { db: -9, max: 3, gap: 0.09 }, phinh: { db: -7, max: 2, gap: 0.1, rank: 3 }, noBung: { db: -2, max: 3, gap: 0.05, rank: 3 },
  danhNha: { db: -8, max: 3, gap: 0.09, rank: 2 }, sapNha: { db: -1, max: 2, gap: 0.12, rank: 4 }, danhTrong: { db: -2, max: 2, gap: 0.2, rank: 4, loose: 0.02 },
  xay: { db: -5, max: 2, gap: 0.06, rank: 4 }, buaDe: { db: -9, max: 2, rank: 4 }, chuong: { db: -13, max: 4, rank: 4, wet: 2, loose: 0 }, dongCoc: { db: -5, max: 2, rank: 4 },
  laTre: { db: -9, max: 2, rank: 3 }, bun: { db: -7, max: 2, rank: 3 }, datLen: { db: -3, max: 2, rank: 4 }, thoc: { db: -10, max: 3, gap: 0.1, rank: 3 },
  chatTre: { db: -7, max: 3, gap: 0.05, loose: 0.03 }, doTre: { db: -8, max: 2, rank: 2 }, ducDa: { db: -8, max: 3, gap: 0.05, loose: 0.04 }, doDa: { db: -8, max: 2, rank: 2 },
  ducDong: { db: -9, max: 3, gap: 0.05, loose: 0.002 }, catLua: { db: -10, max: 2, gap: 0.05 }, gop: { db: -15, max: 2, gap: 0.15 }, xu: { db: -13, max: 3, gap: 0.08, loose: 0.001, rank: 2 },
  dau: { db: -6, max: 1, gap: 0.3, rank: 4 }, nga: { db: -2, max: 1, rank: 5 }, ngua: { db: -4, max: 1, rank: 4 },
  nuiLen: { db: 1, max: 2, rank: 5, wet: 2 }, giaiNo: { db: -2, max: 1, rank: 5, wet: 2 }, renXich: { db: -1, max: 1, rank: 5, wet: 2 }, cangXich: { db: -7, max: 1, rank: 4 },
  saoNo: { db: 3, max: 1, rank: 6, wet: 2 }, rongGam: { db: 3, max: 1, rank: 6, wet: 3 },
  congNho: { db: -6, max: 3, gap: 0.1, loose: 0, rank: 3, wet: 2 }, congLon: { db: -7, max: 2, loose: 0, rank: 4, wet: 2 },
  maHien: { db: -9, max: 3, gap: 0.14, loose: 0.06, wet: 2 }, hoCuoi: { db: 1, max: 1, rank: 5, wet: 2 }, mocRen: { db: 2, max: 1, rank: 5, wet: 2 }, nguGoi: { db: 2, max: 1, rank: 5, wet: 3 },
  can: { db: -2, max: 1, rank: 4 }, phanThan: { db: -1, max: 1, rank: 4, wet: 2 }, dap: { db: 3, max: 2, gap: 0.2, rank: 5, wet: 2 }, re: { db: 0, max: 3, gap: 0.03, rank: 4 },
  phunNuoc: { db: 1, max: 2, rank: 4, wet: 2 }, hucBo: { db: 4, max: 1, rank: 6, wet: 2 }, vuon: { db: -5, max: 1, rank: 4 }, nuotVao: { db: -4, max: 1, rank: 4 }, nhomLua: { db: -5, max: 1, rank: 4 },
  trongTroi: { db: 5, max: 2, loose: 0, rank: 9, wet: 2 }, luaQuet: { db: -1, max: 1, loose: 0, rank: 8, wet: 1 }, gaGay: { db: -7, max: 1, loose: 0.02, rank: 6, wet: 3 },
  cuGay: { db: -14, max: 2, loose: 0.04, rank: 0, wet: 3 }, chaoMao: { db: -17, max: 2, loose: 0.05, rank: 0, wet: 3 },
  chichBong: { db: -20, max: 1, loose: 0.05, rank: 0, wet: 3 }, saoSau: { db: -18, max: 1, loose: 0.05, rank: 0, wet: 3 },
  ech: { db: -14, max: 3, loose: 0.03, rank: 0, wet: 3 }, nhai: { db: -17, max: 2, loose: 0.05, rank: 0, wet: 3 },
  sam: { db: -1, max: 2, gap: 1, rank: 4, wet: 2 }, samXa: { db: -6, max: 2, gap: 1, rank: 2, wet: 3 },
  tuVa: { db: -7, max: 2, gap: 1.6, loose: 0, rank: 5, wet: 3 }, cai: { db: 2, max: 3, gap: 0.04, loose: 0.02, rank: 7, wet: 2 }, do: { db: -2, max: 3, gap: 0.16, loose: 0.015, rank: 6, wet: 2 },
}
const NONE: How = { db: -10 }

/** the takes of each kind: no0, no1, ... */
const TAKES: Record<string, string[]> = {}
for (const n of NAMES) (TAKES[n.replace(/\d+$/, '')] ??= []).push(n)
// thunder is near or far, not either by chance
TAKES.sam = ['sam0', 'sam2']; TAKES.samXa = ['sam1', 'sam2']

const DEATH: Record<EnemyKind, string> = {
  tom: 'chetTom', cua: 'chetCua', echNo: 'chetEch', maDa: 'hoiMa', thuongLuong: 'chetLuong', aoAnh: 'chetAo', hoTinh: 'chetHo', mocTinh: 'chetMoc', nguTinh: 'chetNgu',
}
const CRY: Partial<Record<EnemyKind, string>> = { hoTinh: 'hoCuoi', mocTinh: 'mocRen', nguTinh: 'nguGoi' }
/** what is heard as a great one gathers itself, so that a listening player can get away */
const WARN: Record<string, string> = { dap: 'vuon', re: 'vuon', phun: 'nuotVao', huc: 'nguGoi', hoaLy: 'nhomLua', phanThan: 'hoCuoi' }
const BLOW: Record<string, string> = { can: 'can', phanThan: 'phanThan', dap: 'dap', re: 're', phun: 'phunNuoc', huc: 'hucBo' }
/** the shower of golden bolts runs down and up the scale: cents from its bell */
const SHOWER = [702, 498, 204, 498, 204, 0, 204, 0, -294, 0, -294, -498, -294, -498, -702, -498, -294, 0, -294, 0, 204, 498, 702, 1200]

interface Say { x?: number; z?: number; /** louder or softer than usual */ db?: number; rate?: number; /** seconds from now */ after?: number; /** heard wherever it happens; 0..1 = how much of the place still counts */ far?: number; pan?: number; long?: number }
interface Voice { k: string; src: AudioBufferSourceNode; g: GainNode; pan: AudioNode | null; t: number; rank: number; over: boolean }

export class Sfx {
  private desk: Desk
  private bank: Bank
  private at = { x: 0, z: 0 }
  private s: GameState | null = null
  private live: Voice[] = []
  private lastT: Record<string, number> = {}
  private lastTake: Record<string, number> = {}
  private heat: Record<string, number> = {}
  private wets: GainNode[]
  private flame: Loop
  private flameT = 0
  private flameAt = { x: 0, z: 0 }
  private drops = 0
  private dropT = 0
  private bells = 0
  private bellT = 0
  private acts = new Map<number, string>()
  private frogs = new Set<number>()

  constructor(desk: Desk, bank: Bank) {
    this.desk = desk; this.bank = bank
    this.wets = [0.05, 0.14, 0.34, 0.75].map(v => { const g = desk.ctx.createGain(); g.gain.value = v; g.connect(desk.sfxWet); return g })
    this.flame = new Loop(desk.ctx, bank, 'luaPhun', desk.sfx, this.wets[1])
  }

  get voices() { return this.live.length }

  /** Play one of the takes of `k`. Returns its voice, or null when it was not worth a voice or is still being cooked. */
  hit(k: string, o: Say = {}): Voice | null {
    const how = HOW[k] ?? NONE, ctx = this.desk.ctx, now = ctx.currentTime, t = now + (o.after ?? 0)
    // where it is
    let g = db(how.db + (o.db ?? 0)), pan = o.pan ?? 0, d = 0
    if (o.x !== undefined && o.z !== undefined) {
      const dx = o.x - this.at.x, keep = o.far === undefined ? 1 : o.far
      d = Math.hypot(dx, o.z - this.at.z) * keep
      if (d >= EARSHOT) return null
      g *= d < 9 ? 1 : (1 - (d - 9) / (EARSHOT - 9)) ** 1.5
      pan = clamp(dx / 27, -1, 1) * 0.78
    }
    // how many are playing already
    if (t - (this.lastT[k] ?? -9) < (how.gap ?? 0.02)) return null
    const heat = (this.heat[k] = (this.heat[k] ?? 0) * Math.exp(-Math.max(0, t - (this.lastT[k] ?? -9)) / 0.4) + 1)
    g *= (1 + 0.3 * (heat - 1)) ** -0.62
    if (g < 0.004) return null
    const rank = how.rank ?? 1
    if (!this.seat(k, how.max ?? 4, rank, t)) return null
    // which take: not the same twice running
    const all = TAKES[k]
    if (!all) return null
    let i = 0
    if (all.length > 1) { i = Math.floor(Math.random() * (all.length - 1)); if (i >= (this.lastTake[k] ?? all.length)) i++ }
    const buf = this.bank.get(ctx, all[i])
    if (!buf) return null
    this.lastTake[k] = i; this.lastT[k] = t

    const src = ctx.createBufferSource(), gain = ctx.createGain(), loose = how.loose ?? 0.04
    src.buffer = buf
    src.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * loose)
    gain.gain.value = g * db((Math.random() * 2 - 1) * (loose ? 1.4 : 0))
    src.connect(gain)
    const out = d > 25 ? this.desk.far : this.desk.sfx
    let p: StereoPannerNode | null = null
    if (Math.abs(pan) > 0.03 && ctx.createStereoPanner) { p = ctx.createStereoPanner(); p.pan.value = pan; gain.connect(p); p.connect(out) } else gain.connect(out)
    gain.connect(this.wets[Math.min(3, (how.wet ?? 1) + (d > 20 ? 1 : 0))])
    const v: Voice = { k, src, g: gain, pan: p, t, rank, over: false }
    src.onended = () => this.drop(v)
    src.start(t)
    this.live.push(v)
    return v
  }

  private drop(v: Voice) {
    if (v.over) return
    v.over = true
    v.src.onended = null
    v.src.disconnect(); v.g.disconnect(); v.pan?.disconnect()
    const i = this.live.indexOf(v)
    if (i >= 0) this.live.splice(i, 1)
  }

  /** Let a voice go without a click. */
  fade(v: Voice | null, sec: number) {
    if (!v || v.over) return
    const t = Math.max(this.desk.ctx.currentTime, v.t)
    v.g.gain.cancelScheduledValues(t)
    v.g.gain.setTargetAtTime(0, t, sec / 4)
    v.src.stop(t + sec)
  }

  /** Find room for one more, taking it from the oldest of its own kind or from the least important voice. */
  private seat(k: string, max: number, rank: number, t: number) {
    let same = 0, old: Voice | null = null, low: Voice | null = null
    for (const v of this.live) {
      if (v.k === k) { same++; if (!old || v.t < old.t) old = v }
      if (!low || v.rank < low.rank || (v.rank === low.rank && v.t < low.t)) low = v
    }
    if (same >= max) {
      if (!old || t - old.t < 0.06) return false
      this.steal(old)
    } else if (this.live.length >= MOST) {
      if (!low || low.rank > rank) return false
      this.steal(low)
    }
    return true
  }
  private steal(v: Voice) {
    const i = this.live.indexOf(v)
    if (i >= 0) this.live.splice(i, 1)
    this.fade(v, 0.03)
  }

  // ---- the interface

  ui(k: string) {
    const v = this.hit(k)
    if (!v) return
    // clear of the lid that closes on the world while paused
    v.g.disconnect(); v.g.connect(this.desk.ui)
  }

  // ---- the game

  on(e: SimEvent) {
    const s = this.s
    switch (e.t) {
      case 'ban': return this.shot(e)
      case 'phunLua': this.flameT = 0.26; this.flameAt.x = e.x; this.flameAt.z = e.z; return
      case 'trung':
        if (e.mine && e.r <= 0 && e.kind !== 'dash') {
          // his own: the bite of the point and the weight behind it
          if (e.kind === 'no') { this.hit(e.crit ? 'choang' : 'ten', { x: e.x, z: e.z, db: 4 }); this.hit('huc', { x: e.x, z: e.z, db: e.crit ? -5 : -12, rate: e.crit ? 1.5 : 2.1 }) }
        } else if (e.kind === 'no') { this.hit(e.crit ? 'choang' : 'ten', { x: e.x, z: e.z, db: e.r ? 2 : 0, rate: e.r ? 0.85 : 1 }) }
        else if (e.kind === 'phao') { this.hit('noPhao', { x: e.x, z: e.z, rate: 3.2 / Math.max(3, e.r) }); this.desk.duck(0.7, 0.12, 0.4) }
        else if (e.kind === 'sung') this.hit('noSung', { x: e.x, z: e.z })
        else if (e.kind === 'lua') { this.hit('hoLua', { x: e.x, z: e.z, rate: 1.35 }); this.hit('noSung', { x: e.x, z: e.z, db: -5, rate: 0.85 }) }
        else if (e.kind === 'dash') this.hit('huc', { x: e.x, z: e.z })
        else if (e.kind === 'sao') { for (const v of this.live) if (v.k === 'cangXich') this.fade(v, 0.05); this.hit('saoNo', { x: e.x, z: e.z, far: 0.4 }); this.desk.duck(0.35, 0.5, 1.4) }
        return
      case 'chet':
        if (e.mine) this.hit('xien', { x: e.x, z: e.z, db: -5, rate: 1.25 })
        this.hit(DEATH[e.kind], { x: e.x, z: e.z, far: e.boss ? 0.2 : undefined })
        if (e.boss) this.desk.duck(0.25, 1.6, 2)
        return
      case 'xien': this.hit('xien', e); return
      case 'macCan': this.hit('macCan', e); return
      case 'noBung': this.hit('noBung', e); return
      case 'danhNha': this.hit('danhNha', e); return
      // by day a fallen house is one the player took down
      case 'sapNha': this.hit('sapNha', { x: e.x, z: e.z, db: s?.phase === 'ngay' ? -6 : 0 }); return
      case 'danhTrong':
        if (this.hit('danhTrong', { x: 0, z: 0, far: 0.5, db: clamp(e.dmg / 12, 0, 3) - (s?.finale ? 6 : 0) })) this.desk.duck(0.62, 0.1, 0.5)
        return
      case 'tuongDau': this.hit('dau', { db: clamp(e.dmg / 14 - 1, -2, 2) }); return
      case 'tuongNga': this.hit('nga'); this.desk.duck(0.4, 0.5, 1.2); return
      case 'tuongDay': this.hit('chuong', { rate: 0.7492, db: 2 }); this.hit('chuong', { after: 0.16, rate: 1, db: 2 }); return
      case 'lao': this.hit('ngua', e); return
      case 'gat': return this.gather(e)
      case 'gop': this.hit('gop', { x: 0, z: 0 }); return
      case 'thuLua': this.hit('thoc', { x: e.x, z: e.z, after: Math.random() * 0.5, far: 0.6 }); if (e.silt) this.hit('xu', { x: e.x, z: e.z, after: 0.5 + Math.random() * 0.4, far: 0.6 }); return
      case 'roi': this.hit('xu', { x: e.x, z: e.z, db: Math.min(4, e.n * 0.6), after: 0.12 }); return
      case 'xay': return this.raise(e)
      case 'suaNha': this.hit('xay', e); this.hit('laTre', { x: e.x, z: e.z, after: 0.1, db: -3 }); return
      case 'nangDat': if (!e.magic) this.hit('datLen', e); return
      case 'phep': return this.magic(e)
      case 'chiengVang': this.hit('congNho', { x: e.x, z: e.z, rate: [1, 0.8909, 1.3348][Math.abs(Math.round(e.x)) % 3] }); return
      case 'maHien': this.hit('maHien', e); return
      case 'bossDen': this.hit(CRY[e.kind] ?? 'mocRen', { x: e.x, z: e.z, far: 0.15 }); this.hit('cai', { db: 2 }); this.desk.duck(0.3, 1.2, 2); return
      case 'bossDon': this.hit(BLOW[e.act] ?? 'dap', { x: e.x, z: e.z, far: 0.55 }); if (e.act !== 'can') this.desk.duck(0.5, 0.25, 0.9); return
      case 'nuocDang': if (!s?.finale) this.hit('congLon', { rate: 0.7492, db: -2 }); return
      case 'nuocRut': return
      case 'pha': return this.phase(e)
      case 'dotQuai': return this.horn(e.n, e.river)
      case 'moKhoa': return this.gift(!!e.weapon)
      case 'finaleNhip':
        this.hit('cai', { rate: 0.92 + 0.012 * Math.min(12, e.lift), db: 2 })
        this.hit('do', { rate: 1 + 0.015 * Math.min(10, e.lift) })
        return
      case 'khong': this.ui('goLoi'); return
    }
  }

  private shot(e: Extract<SimEvent, { t: 'ban' }>) {
    const h = this.s?.hero, mine = !!h && Math.hypot(e.x - h.x, e.z - h.z) < 1.7, p = { x: e.x, z: e.z }
    if (e.kind === 'no') this.hit('no', { ...p, db: mine ? 1.5 : -3, rate: mine ? 1 : 0.93 })
    else if (e.kind === 'lienChau') this.hit('lien', { ...p, db: mine ? 1.5 : -3, rate: mine ? 1 : 0.95 })
    else if (e.kind === 'troi') {
      const t = this.desk.ctx.currentTime
      if (t - this.dropT > 0.9) this.drops = 0
      this.dropT = t
      this.hit('troi', { x: e.tx, z: e.tz, far: 0.6, rate: 2 ** (SHOWER[this.drops++ % SHOWER.length] / 1200) })
    } else this.hit(e.kind, p)
  }

  private gather(e: Extract<SimEvent, { t: 'gat' }>) {
    const k = e.res === 'tre' ? 'chatTre' : e.res === 'da' ? 'ducDa' : e.res === 'dong' ? 'ducDong' : 'catLua', p = { x: e.x, z: e.z, db: e.byHero ? 0 : -8 }
    this.hit(k, p)
    if (e.done) this.hit(e.res === 'tre' ? 'doTre' : e.res === 'lua' ? 'catLua' : 'doDa', { ...p, after: 0.06 })
  }

  /** Building: hammers always, then what the thing is made of, then one bell for each level. */
  private raise(e: Extract<SimEvent, { t: 'xay' }>) {
    const p = { x: e.x, z: e.z }
    if (e.kind === 'baiCoc') this.hit('dongCoc', p)
    else if (e.kind === 'ruong') this.hit('bun', p)
    else if (e.kind === 'luyTre') { this.hit('laTre', p); this.hit('dongCoc', { ...p, db: -4, after: 0.05 }) }
    else {
      this.hit('xay', p)
      if (e.kind === 'loDuc' || e.kind === 'thanCo') this.hit('buaDe', { ...p, after: 0.3 })
      else if (e.kind === 'chieng') this.hit('congNho', { ...p, after: 0.28, db: -3 })
      else if (e.kind === 'mieu') this.hit('chuong', { ...p, after: 0.28, rate: 1.1225, db: 1 })
    }
    for (let i = 1; i < e.level; i++) this.hit('chuong', { after: 0.24 + i * 0.11, rate: [1, 1.3348, 1.4983][i], db: 1 })
  }

  private magic(e: Extract<SimEvent, { t: 'phep' }>) {
    const p = { x: e.x, z: e.z, far: 0.5 }
    if (e.kind === 'nui') this.hit('nuiLen', p)
    else if (e.kind === 'no') { this.hit('giaiNo', p); this.drops = 0; this.dropT = this.desk.ctx.currentTime }
    else if (e.kind === 'xich') { this.hit('renXich', p); this.hit('cangXich', { ...p, after: SPELL_T.xich.bind }) }
    else this.hit('rongGam', { far: 0 })
    this.desk.duck(0.5, e.kind === 'rong' ? 1.6 : 0.5, 1.2)
  }

  private phase(e: Extract<SimEvent, { t: 'pha' }>) {
    if (e.phase === 'hoangHon') { this.hit('trongTroi'); this.hit('luaQuet', { after: 0.08 }) }
    else if (e.phase === 'dem' && this.s?.finale) { this.hit('trongTroi', { rate: 1.06 }); this.hit('nguGoi', { after: 0.7, rate: 0.7, db: 1 }) }
    else if (e.phase === 'rangDong') { this.hit('gaGay', { after: 0.75, pan: 0.35 }); this.hit('luaQuet', { db: -9, rate: 1.1 }) }
    else if (e.phase === 'thua') { this.hit('trongTroi', { rate: 0.8 }); this.hit('danhTrong', { rate: 0.8, db: 4 }); this.hit('phunNuoc', { after: 0.5, rate: 0.6 }) }
    if (e.phase !== 'dem') { this.acts.clear(); this.frogs.clear() }
  }

  /** A buffalo horn from the mouth of the river they come up. */
  private horn(n: number, river: number) {
    const a = river < 0 ? null : RIVERS[river].a
    this.hit('tuVa', { pan: a === null ? 0 : Math.cos(a) * 0.8, rate: [1, 0.8909, 1.1225][Math.max(0, river)], db: clamp(n * 0.3 - 4, -3, 2) })
  }

  /** Something new: bells climbing, one for each thing learned this morning. */
  private gift(weapon: boolean) {
    const t = this.desk.ctx.currentTime
    if (t - this.bellT > 2) this.bells = 0
    this.bellT = t
    const i = this.bells++
    if (weapon) this.hit('buaDe', { db: 2 })
    this.hit('chuong', { after: 0.5 + i * 0.22, rate: [0.7492, 1, 1.1225, 1.3348, 1.4983][i % 5], db: 1 })
  }

  // ---- every frame

  /** `still` while the game is paused: nothing new may start. */
  update(dt: number, s: GameState, at: { x: number; z: number }, still: boolean) {
    this.s = s; this.at.x = at.x; this.at.z = at.z
    this.flameT -= dt
    const f = this.flameAt, d = Math.hypot(f.x - at.x, f.z - at.z)
    this.flame.set(this.flameT > 0 && !still ? db(-4) * clamp(1.3 - d / EARSHOT) : 0, this.flameT > 0 ? 0.035 : 0.09, clamp((f.x - at.x) / 27, -1, 1) * 0.7)
    if (still || s.phase !== 'dem') return
    for (const e of s.enemies) {
      if (e.kind === 'echNo') {
        // it holds its breath for three quarters of a second before it bursts
        if (e.attackT < 0.1 && !this.frogs.has(e.id)) { this.frogs.add(e.id); this.hit('phinh', e) }
      } else if (e.act !== '' || this.acts.has(e.id)) {
        if (e.act !== this.acts.get(e.id)) { this.acts.set(e.id, e.act); if (WARN[e.act] && e.actT < 0.3) this.hit(WARN[e.act], { x: e.x, z: e.z, far: 0.5, db: e.act === 'huc' ? -2 : 0 }) }
      }
    }
  }

  /** The night is over or another game begins: let everything ring out quickly. */
  hush() { for (const v of [...this.live]) if (v.rank < 6) this.fade(v, 0.3); this.flameT = 0; this.acts.clear(); this.frogs.clear() }
}
