/**
 * What happens in Loa Thành, heard. A battle tells of hundreds of blows a second, and nobody can hear hundreds of
 * blows: so nothing of the crowd is played when it is told. It is heaped up by kind until the end of the frame; then
 * the nearest one or two of each kind get a voice, louder for the others behind them, and when a kind comes thick
 * enough one recording of many takes the place of the single ones. There are never more than a couple of dozen voices.
 */
import { clamp } from '../../core/math.ts'
import { db, type Desk } from '../../audio/desk.ts'
import { Loop } from '../../audio/loop.ts'
import { HEROES, type Ev, type EvOf, type FoeKind, type NodeKind, type World } from '../core/types.ts'
import type { Ears, At } from './ears.ts'
import type { Larder } from './larder.ts'
import { NAMES } from './recipes.ts'

/** Distance from the middle of the picture at which a sound is gone; nearer than CLOSE it is at its loudest. */
const EARSHOT = 54, CLOSE = 10
/** voices at once; new voices a second, and at most so many in one frame */
const MOST = 26, MOST_SMALL = 16, RATE = 55, PURSE = 7
/** how many places of one kind are remembered in a frame */
const PER = 2

interface How {
  /** loudness; all recordings read the same before this */
  db: number
  /** recordings of another name */
  take?: string
  /** most at once, and least seconds between two */
  max?: number
  gap?: number
  /** random detuning, as a share of the pitch */
  loose?: number
  /** 0 dry .. 3 far away in the hall */
  wet?: 0 | 1 | 2 | 3
  /** who gives way when the house is full: higher stays. From 4 on it is also not made to wait for its turn */
  rank?: number
  /** more than so many a second: this one is played instead */
  many?: readonly [string, number]
}

const HOW: Record<string, How> = {
  // the interface
  goBam: { db: -9, max: 2, gap: 0.03, rank: 5, wet: 0 }, goChon: { db: -15, max: 2, gap: 0.04, rank: 4, wet: 0 }, goMo: { db: -10, max: 1, rank: 5, wet: 0 }, goDong: { db: -11, max: 1, rank: 5, wet: 0 }, goLoi: { db: -9, max: 1, gap: 0.12, rank: 5, wet: 0, loose: 0 },
  // his own hands
  beCanh: { db: -8, max: 2, gap: 0.05, rank: 4 }, nhatDa: { db: -9, max: 2, gap: 0.05, rank: 4 }, catLua: { db: -10, max: 2, gap: 0.05, rank: 4 }, chatTre: { db: -7, max: 3, gap: 0.05, loose: 0.03, rank: 4 }, doTre: { db: -8, max: 2, rank: 4 },
  chatGo: { db: -6, max: 3, gap: 0.05, loose: 0.05, rank: 4 }, doCay: { db: -3, max: 2, gap: 0.2, rank: 5, wet: 2 }, ducDa: { db: -8, max: 3, gap: 0.05, rank: 4 }, doDa: { db: -8, max: 2, rank: 4 },
  ducDong: { db: -9, max: 3, gap: 0.05, loose: 0.002, rank: 4 }, ducSat: { db: -8, max: 3, gap: 0.05, loose: 0.01, rank: 4 }, truot: { db: -8, max: 1, gap: 0.2, rank: 4 },
  // the same work done by the others
  dan_beCanh: { db: -17, take: 'beCanh', max: 2, gap: 0.1 }, dan_nhatDa: { db: -18, take: 'nhatDa', max: 2, gap: 0.1 }, dan_catLua: { db: -18, take: 'catLua', max: 2, gap: 0.1 }, dan_chatTre: { db: -16, take: 'chatTre', max: 2, gap: 0.1 },
  dan_chatGo: { db: -15, take: 'chatGo', max: 2, gap: 0.1 }, dan_ducDa: { db: -17, take: 'ducDa', max: 2, gap: 0.1 }, dan_ducDong: { db: -18, take: 'ducDong', max: 2, gap: 0.1, loose: 0.002 }, dan_ducSat: { db: -17, take: 'ducSat', max: 2, gap: 0.1 },
  minhNo: { db: -6.5, take: 'no', max: 4, gap: 0.03, rank: 5, loose: 0.05 }, minhLien: { db: -8, take: 'lien', max: 4, gap: 0.03, rank: 5, loose: 0.05 }, minhSung: { db: -2, take: 'sung', max: 2, gap: 0.1, rank: 5, wet: 2 },
  minhTen: { db: -7, take: 'ten', max: 3, gap: 0.03, rank: 4, loose: 0.08 }, dam: { db: -6, max: 3, gap: 0.04, rank: 4, loose: 0.08 }, riuTrung: { db: -8, max: 3, gap: 0.05, rank: 4, loose: 0.06 }, choang: { db: -10, max: 2, gap: 0.1, rank: 4 },
  vungNhe: { db: -12, max: 2, gap: 0.05, rank: 4, loose: 0.08 }, vungRiu: { db: -8, max: 2, gap: 0.05, rank: 4, loose: 0.06 }, lanMinh: { db: -8, take: 'nhacXac', max: 1, rank: 4 }, ngua: { db: -4, max: 1, rank: 5 }, cheo: { db: -9, max: 2, gap: 0.3, loose: 0.08, rank: 4 }, minhHi: { db: -7, take: 'nguaHi', max: 1, gap: 1, loose: 0.04, rank: 5, wet: 2 },
  dau: { db: -6, max: 1, gap: 0.3, rank: 5 }, nga: { db: -2, max: 1, rank: 6 },
  // towers and walls
  thapNo: { db: -12, take: 'no', max: 3, gap: 0.05, loose: 0.07, many: ['loatTen', 12] }, loatTen: { db: -9, max: 3, gap: 0.24, loose: 0.06, rank: 2 }, noLon: { db: -2, max: 3, gap: 0.12, rank: 4, wet: 2 }, mayDa: { db: -6, max: 3, gap: 0.12, rank: 3 },
  phao: { db: -2, max: 3, gap: 0.07, rank: 3, wet: 2 }, sung: { db: -7, max: 2, gap: 0.1, rank: 2 }, giacTen: { db: -16, take: 'no', max: 2, gap: 0.08, loose: 0.08, many: ['loatTen', 8] }, bua: { db: -7, max: 2, gap: 0.12, rank: 3, wet: 2 },
  ten: { db: -13, max: 3, gap: 0.045, loose: 0.1, many: ['muaTen', 14] }, muaTen: { db: -9, max: 3, gap: 0.22, loose: 0.06, rank: 2 }, tenCam: { db: -11, max: 3, gap: 0.05, loose: 0.08, rank: 2, many: ['muaTen', 9] },
  xuyenHang: { db: -4, max: 2, gap: 0.12, rank: 3 }, noPhao: { db: -1, max: 3, gap: 0.07, rank: 3, wet: 2 }, noSung: { db: -4, max: 2, gap: 0.08, rank: 3 }, daRoi: { db: -3, max: 3, gap: 0.1, rank: 3, wet: 2 }, xeo: { db: -12, max: 2, gap: 0.14 }, dapChong: { db: -9, max: 3, gap: 0.06, loose: 0.06, rank: 2 },
  guomTrung: { db: -9, max: 3, gap: 0.06, loose: 0.015, rank: 2 }, vungGuom: { db: -15, max: 2, gap: 0.07, loose: 0.06 }, giacVung: { db: -19, take: 'vungNhe', max: 2, gap: 0.09, loose: 0.1 }, huc: { db: -6, max: 3, gap: 0.06, rank: 3 },
  // those who fall and those who rise
  guc: { db: -10, max: 4, gap: 0.05, loose: 0.08 }, gucKy: { db: -7, max: 2, gap: 0.08, loose: 0.06, rank: 2 }, gucGiap: { db: -7, max: 2, gap: 0.08, loose: 0.05, rank: 2 }, nguaHi: { db: -14, max: 1, gap: 2.2, loose: 0.09, rank: 1, wet: 2 },
  xacTan: { db: -9, max: 4, gap: 0.05, loose: 0.1 }, khongTan: { db: 2, max: 1, rank: 6, wet: 2 }, xacDay: { db: -6, max: 3, gap: 0.45, loose: 0.08, rank: 3, wet: 2 }, khongDay: { db: 1, max: 1, rank: 6, wet: 2 },
  buocKhong: { db: 0, max: 3, gap: 0.2, loose: 0.06, rank: 4, wet: 2 }, banhXe: { db: -13, max: 2, gap: 0.5, loose: 0.1 }, nhacXac: { db: -8, max: 2, gap: 0.08, rank: 3 }, dan_nhacXac: { db: -16, take: 'nhacXac', max: 2, gap: 0.2 },
  thieuLua: { db: -3, max: 2, gap: 0.3, rank: 5, wet: 2 }, xu: { db: -13, max: 3, gap: 0.08, loose: 0.001, rank: 2 }, xuNhieu: { db: -8, max: 2, gap: 0.3, loose: 0.002, rank: 4 },
  // beasts
  soiTru: { db: -7, max: 1, gap: 2.5, loose: 0.05, rank: 5, wet: 3 }, hoGam: { db: -2, max: 1, gap: 2.5, loose: 0.05, rank: 6, wet: 3 }, heoKeu: { db: -7, max: 1, gap: 1.5, loose: 0.07, rank: 4 }, sauKhe: { db: -6, max: 1, gap: 2, loose: 0.05, rank: 4 },
  soiNga: { db: -10, max: 2, gap: 0.1, loose: 0.08, rank: 3 }, heoNga: { db: -8, max: 2, gap: 0.1, loose: 0.08, rank: 3 }, hoNga: { db: -4, max: 1, gap: 0.3, loose: 0.04, rank: 5, wet: 2 },
  // the village
  xay: { db: -5, max: 2, gap: 0.06, rank: 4 }, goBua: { db: -13, max: 3, gap: 0.09, loose: 0.07 }, dongCoc: { db: -5, max: 3, gap: 0.06, rank: 4 }, laTre: { db: -9, max: 2, rank: 3 }, datLen: { db: -4, max: 2, gap: 0.1, rank: 4 }, xepDa: { db: -5, max: 2, gap: 0.1, rank: 4 }, buaDe: { db: -8, max: 2, rank: 5 }, bun: { db: -7, max: 2, rank: 3 },
  thoc: { db: -10, max: 3, gap: 0.12, rank: 3 }, gop: { db: -17, max: 2, gap: 0.2 }, chuong: { db: -13, max: 4, rank: 5, wet: 2, loose: 0 }, congNho: { db: -8, max: 3, gap: 0.2, loose: 0, rank: 3, wet: 2 }, bao: { db: -7, take: 'congNho', max: 3, gap: 0.2, loose: 0, rank: 6, wet: 2 },
  danhNha: { db: -9, max: 3, gap: 0.09, rank: 2 }, nutTre: { db: -10, max: 3, gap: 0.09, rank: 2, loose: 0.08 }, nutLuy: { db: -8, max: 3, gap: 0.1, rank: 2, loose: 0.07 }, sapNha: { db: -1, max: 2, gap: 0.12, rank: 5 }, sapLuy: { db: 0, max: 2, gap: 0.12, rank: 5, wet: 2 },
  // people
  lenCap: { db: -5, max: 1, gap: 0.5, loose: 0, rank: 7, wet: 2 }, lenCapTuong: { db: -11, take: 'lenCap', max: 1, gap: 1.2, loose: 0, rank: 4, wet: 2 }, hocDuoc: { db: -5, max: 2, gap: 0.1, loose: 0, rank: 6, wet: 2 }, theo: { db: -2, max: 1, loose: 0, rank: 8, wet: 2 },
  gap: { db: -8, take: 'congLon', max: 1, loose: 0, rank: 6, wet: 2 }, congLon: { db: -8, max: 2, loose: 0, rank: 5, wet: 2 }, chiengLon: { db: -8, max: 2, loose: 0, rank: 6, wet: 2 }, bau: { db: -11, max: 1, loose: 0, rank: 4, wet: 2 }, noi: { db: -19, take: 'tranhNhe', max: 1, gap: 1.6, loose: 0, rank: 1, wet: 2 },
  do: { db: -4, max: 2, gap: 0.3, loose: 0.02, rank: 5, wet: 2 }, dong: { db: -5, take: 'do', max: 1, gap: 0.8, loose: 0.03, rank: 5, wet: 2 }, reo: { db: -7, max: 1, gap: 6, loose: 0.05, rank: 4, wet: 3 }, guomQuay: { db: -4, max: 2, gap: 0.1, rank: 5 }, voiGam: { db: -3, max: 1, rank: 5, wet: 2 },
  phunNuoc: { db: -3, max: 1, rank: 5, wet: 2 }, dap: { db: 0, max: 2, gap: 0.2, rank: 5, wet: 2 }, hoLua: { db: -5, max: 2, gap: 0.06, rank: 4 },
  // the day
  tuVaDai: { db: -3, max: 1, gap: 3, loose: 0, rank: 9, wet: 3 }, tuVa: { db: -10, max: 2, gap: 0.6, loose: 0, rank: 6, wet: 3 }, kenGiac: { db: -8, max: 1, gap: 7, loose: 0.01, rank: 5, wet: 3 }, trongTroi: { db: 2, max: 2, loose: 0, rank: 9, wet: 2 }, cai: { db: -4, max: 4, gap: 0.05, loose: 0.02, rank: 6, wet: 2 },
  chapChoa: { db: -12, max: 1, rank: 6, wet: 2 }, luaQuet: { db: -9, max: 1, loose: 0, rank: 5, wet: 1 }, gaGay: { db: -8, max: 1, loose: 0.02, rank: 6, wet: 3 }, thuyenCap: { db: -4, max: 2, gap: 0.2, loose: 0.06, rank: 4, wet: 2 },
  thet: { db: -2, max: 1, gap: 0.8, loose: 0.02, rank: 6, wet: 2 }, layDa: { db: -4, max: 2, gap: 0.3, rank: 5 },
  // birds and frogs
  cuGay: { db: -15, max: 2, loose: 0.04, rank: 0, wet: 3 }, chaoMao: { db: -18, max: 2, loose: 0.05, rank: 0, wet: 3 }, chichBong: { db: -21, max: 1, loose: 0.05, rank: 0, wet: 3 }, saoSau: { db: -19, max: 1, loose: 0.05, rank: 0, wet: 3 },
  ech: { db: -15, max: 3, loose: 0.03, rank: 0, wet: 3 }, nhai: { db: -18, max: 2, loose: 0.05, rank: 0, wet: 3 },
}

/** the takes of each name: no0, no1, ... */
const TAKES: Record<string, string[]> = {}
for (const n of NAMES) (TAKES[n.replace(/\d+$/, '')] ??= []).push(n)
TAKES.bau = ['bau1', 'bau2']
// each general has a string of his own when he speaks: one recording, bent to a step of the scale of D
TAKES.tranhNhe = ['tranhNhe5']
const STRING = [0.7492, 0.8909, 1, 1.1225, 1.3348, 1.4983, 1.6818].map(k => (k * 293.66) / 329.6)

/** what they let be heard when they have seen somebody */
const CRY: Partial<Record<FoeKind, string>> = { soi: 'soiTru', heo: 'heoKeu', ho: 'hoGam', casau: 'sauKhe' }
const GUC: Record<FoeKind, string> = {
  bo: 'guc', cung: 'guc', phap: 'guc', ky: 'gucKy', khien: 'gucGiap', xe: 'sapNha', nem: 'sapNha', toaDo: 'gucGiap', oMaNhi: 'gucGiap', thoatHoan: 'gucGiap',
  soi: 'soiNga', heo: 'heoNga', ho: 'hoNga', casau: 'heoNga',
  xac: 'xacTan', xacKy: 'xacTan', xacGiap: 'xacTan', xacKhong: 'khongTan',
}
const WORKED: Record<NodeKind, [blow: string, last: string, rate: number]> = {
  canh: ['beCanh', '', 1], cuoi: ['nhatDa', '', 1], tranh: ['catLua', '', 1], luaMa: ['catLua', '', 1.12], tre: ['chatTre', 'doTre', 1], cay: ['chatGo', 'doCay', 1], lim: ['chatGo', 'doCay', 0.8],
  da: ['ducDa', 'doDa', 1], dong: ['ducDong', 'doDa', 1], sat: ['ducSat', 'doDa', 1],
}

/** One sort of sound within one frame. */
class Pile {
  k: string
  how: How
  /** told this frame, places kept, how thick they come (about twice a second's share), and when that was last worked out */
  n = 0
  used = 0
  flow = 0
  t = 0
  readonly key = new Float32Array(PER)
  readonly x = new Float32Array(PER)
  readonly z = new Float32Array(PER)
  readonly db = new Float32Array(PER)
  readonly rate = new Float32Array(PER)
  readonly after = new Float32Array(PER)
  constructor(k: string, how: How) { this.k = k; this.how = how }
}

export interface Say { x?: number; z?: number; /** louder or softer than usual */ db?: number; rate?: number; /** seconds from now */ after?: number; /** heard wherever it happens; 0..1 = how much of the distance still counts */ far?: number; pan?: number; /** beside the lid that closes on the world while a board is open */ clear?: boolean }
interface Voice { k: string; src: AudioBufferSourceNode; g: GainNode; pan: AudioNode | null; t: number; rank: number; over: boolean }

export class Hits {
  private desk: Desk
  private larder: Larder
  private ears: Ears
  private at: At = { x: 0, z: 0 }
  private w: World | null = null
  private live: Voice[] = []
  private most: number
  private lastT: Record<string, number> = {}
  private lastTake: Record<string, number> = {}
  private heat: Record<string, number> = {}
  private wets: GainNode[]
  private piles: Record<string, Pile> = {}
  private full: Pile[] = []
  private nFull = 0
  private purse = PURSE
  private flame: Loop
  private flameT = 0
  private flameAt = { x: 0, z: 0 }
  private bells = 0
  private bellT = -9
  private hornT = -99
  private alarmT = -99
  private waveT = -99
  private stepT = 0
  private oarT = 0
  private wheelT = 0
  private acts = new Map<number, string>()
  /** told and played since the start; only the lab looks */
  told = 0
  played = 0

  constructor(desk: Desk, larder: Larder, ears: Ears) {
    this.desk = desk; this.larder = larder; this.ears = ears
    this.most = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? MOST_SMALL : MOST
    this.wets = [0.05, 0.14, 0.34, 0.75].map(v => { const g = desk.ctx.createGain(); g.gain.value = v; g.connect(desk.sfxWet); return g })
    this.flame = new Loop(desk.ctx, larder.bank, 'luaPhun', desk.sfx, this.wets[1])
    for (const k in HOW) this.piles[k] = new Pile(k, HOW[k])
  }

  get voices() { return this.live.length }
  get now() { return this.desk.ctx.currentTime }

  /** One of the crowd: weighed at the end of the frame. Positions are where it happens. */
  private heap(k: string, x: number, z: number, more = 0, rate = 1, after = 0) {
    const p = this.piles[k], d = Math.hypot(x - this.at.x, z - this.at.z)
    this.told++
    if (d >= EARSHOT) return
    if (!p.n++) this.full[this.nFull++] = p
    // the nearest first; the second only where it adds another side to the picture
    const key = d - more * 1.3
    let i = 0
    if (p.used && key >= p.key[0]) {
      if (Math.hypot(x - p.x[0], z - p.z[0]) < 6 || (p.used > 1 && key >= p.key[1])) return
      i = 1
    } else if (p.used && Math.hypot(x - p.x[0], z - p.z[0]) >= 6) { p.key[1] = p.key[0]; p.x[1] = p.x[0]; p.z[1] = p.z[0]; p.db[1] = p.db[0]; p.rate[1] = p.rate[0]; p.after[1] = p.after[0]; p.used = 2 }
    p.key[i] = key; p.x[i] = x; p.z[i] = z; p.db[i] = more; p.rate[i] = rate; p.after[i] = after
    if (p.used <= i) p.used = i + 1
  }

  /** The end of the frame: whoever matters most, then whoever is nearest, for as long as there are voices to give away. */
  private pour(dt: number) {
    this.purse = Math.min(PURSE, this.purse + dt * RATE)
    const { full } = this, n = this.nFull, t = this.now, s = this.say
    this.nFull = 0
    for (let i = 1; i < n; i++) {
      const p = full[i], r = p.how.rank ?? 1
      let j = i - 1
      for (; j >= 0; j--) { const q = full[j], o = q.how.rank ?? 1; if (o > r || (o === r && q.key[0] <= p.key[0])) break; full[j + 1] = q }
      full[j + 1] = p
    }
    for (let i = 0; i < n; i++) {
      const p = full[i], { how } = p, lift = p.n > 1 ? Math.min(5, 2 * Math.log2(p.n)) : 0
      p.flow = p.flow * Math.exp(-(t - p.t) / 0.5) + p.n; p.t = t
      const thick = how.many ? (p.flow * 2) / how.many[1] : 0
      s.far = undefined; s.pan = undefined; s.clear = false
      if (thick > 1) {
        s.x = p.x[0]; s.z = p.z[0]; s.rate = p.rate[0]; s.after = p.after[0]; s.db = Math.min(7, 2.4 * Math.log2(thick))
        if (this.hit(how.many![0], s)) this.purse--
      }
      for (let j = 0; j < p.used; j++) {
        if (this.purse < 1 && (how.rank ?? 1) < 4) break
        // among many only those right beside us still stand out
        if (thick > 1 && (j || p.key[0] > 13)) break
        s.x = p.x[j]; s.z = p.z[j]; s.rate = p.rate[j]; s.after = p.after[j] + j * 0.03; s.db = p.db[j] + lift - j * 2 - (thick > 1 ? 3 : 0)
        if (this.hit(p.k, s)) this.purse--
      }
      p.n = p.used = 0
    }
  }
  private say: Say = {}

  /** Play one of the takes of `k` now. Returns its voice, or null when it was not worth one or is still being cooked. */
  hit(k: string, o: Say = {}): Voice | null {
    const how = HOW[k], ctx = this.desk.ctx, t = ctx.currentTime + (o.after ?? 0)
    if (!how) return null
    let g = db(how.db + (o.db ?? 0)), pan = o.pan ?? 0, d = 0
    if (o.x !== undefined && o.z !== undefined) {
      const dx = o.x - this.at.x, dz = o.z - this.at.z
      d = Math.hypot(dx, dz) * (o.far ?? 1)
      if (d >= EARSHOT) return null
      if (d > CLOSE) g *= (1 - (d - CLOSE) / (EARSHOT - CLOSE)) ** 1.6
      pan = clamp(this.ears.side(dx, dz) / 27, -1, 1) * 0.78
    }
    const since = t - (this.lastT[k] ?? -9)
    if (since < (how.gap ?? 0.02)) return null
    const heat = (this.heat[k] = (this.heat[k] ?? 0) * Math.exp(-Math.max(0, since) / 0.4) + 1)
    g *= (1 + 0.3 * (heat - 1)) ** -0.62
    if (g < 0.004) return null
    const rank = how.rank ?? 1
    if (!this.seat(k, how.max ?? 4, rank, t)) return null
    // which take: not the same twice running
    const name = how.take ?? k, all = TAKES[name]
    if (!all) return null
    let i = 0
    if (all.length > 1) { i = Math.floor(Math.random() * (all.length - 1)); if (i >= (this.lastTake[name] ?? all.length)) i++ }
    const buf = this.larder.get(ctx, all[i])
    if (!buf) return null
    this.lastTake[name] = i; this.lastT[k] = t

    const src = ctx.createBufferSource(), gain = ctx.createGain(), loose = how.loose ?? 0.04
    src.buffer = buf
    src.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * loose)
    gain.gain.value = g * db((Math.random() * 2 - 1) * (loose ? 1.4 : 0))
    src.connect(gain)
    const out = o.clear ? this.desk.ui : d > 26 ? this.desk.far : this.desk.sfx
    let p: StereoPannerNode | null = null
    if (Math.abs(pan) > 0.03 && ctx.createStereoPanner) { p = ctx.createStereoPanner(); p.pan.value = pan; gain.connect(p); p.connect(out) } else gain.connect(out)
    if (how.wet !== 0) gain.connect(this.wets[Math.min(3, (how.wet ?? 1) + (d > 22 ? 1 : 0))])
    const v: Voice = { k, src, g: gain, pan: p, t, rank, over: false }
    src.onended = () => this.drop(v)
    src.start(t)
    this.live.push(v); this.played++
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
  private fade(v: Voice, sec: number) {
    if (v.over) return
    const t = Math.max(this.now, v.t)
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
    if (same >= max) { if (!old || t - old.t < 0.06) return false; this.steal(old) }
    else if (this.live.length >= this.most) { if (!low || low.rank > rank) return false; this.steal(low) }
    return true
  }
  private steal(v: Voice) {
    const i = this.live.indexOf(v)
    if (i >= 0) this.live.splice(i, 1)
    this.fade(v, 0.03)
  }

  ui(k: string) { this.hit(k, { clear: true }) }

  // ---- the game

  /** `open`: a board lies over the game, so what is done on it must be heard clearly */
  on(e: Ev, open: boolean) {
    const w = this.w
    if (!w) return
    switch (e.t) {
      case 'ban': return this.shot(e)
      case 'phunLua': this.flameT = 0.26; this.flameAt.x = e.x; this.flameAt.z = e.z; return
      case 'trung': return this.struck(e)
      case 'chem':
        if (e.who === 'self') this.heap(w.s.self.weapon === 'riu' ? 'vungRiu' : 'vungNhe', e.x, e.z)
        else this.heap(e.who === 'foe' ? 'giacVung' : 'vungGuom', e.x, e.z)
        return
      case 'chet': return this.fell(e)
      case 'thay': { const k = CRY[e.kind]; if (k) this.hit(k, { x: e.x, z: e.z, far: 0.3 }); else this.heap(e.kind.startsWith('xac') ? 'xacDay' : 'thet', e.x, e.z, -4); return }
      case 'haO': this.hit('hocDuoc', { clear: open }); return
      case 'xacDay':
        if (!e.big) return this.heap('xacDay', e.x, e.z)
        this.hit('khongDay', { x: e.x, z: e.z, far: 0.35 }); this.desk.duck(0.35, 1.4, 1.8)
        return
      case 'xacGom': return this.heap(e.by === 1 ? 'nhacXac' : 'dan_nhacXac', e.x, e.z)
      case 'xacThieu':
        this.hit('thieuLua', { x: e.x, z: e.z, db: clamp(e.n * 0.4 - 1, -1, 3) })
        if (e.coins > 0) this.hit(e.coins > 9 ? 'xuNhieu' : 'xu', { x: e.x, z: e.z, after: 0.42, db: e.coins > 60 ? 2 : 0, rate: e.coins > 9 ? 1 : 1.0595 })
        return
      case 'roi': return this.heap(e.res === 'tien' ? 'xu' : 'gop', e.x, e.z, Math.min(4, e.n * 0.4), 1, 0.12)
      case 'gat': return this.gather(e)
      case 'cung': this.heap('truot', e.x, e.z); return
      case 'gop': return this.heap('gop', 0, 0)
      case 'thuLua': return this.heap('thoc', e.x, e.z, 0, 1, Math.random() * 0.4)
      case 'xay': return this.raise(e)
      case 'thao': this.hit('sapNha', { x: e.x, z: e.z, db: -9, rate: 1.12 }); return
      case 'sua': return this.heap('goBua', e.x, e.z)
      case 'danhNha': return this.battered(e)
      case 'sapNha': return this.collapse(e)
      case 'dau': this.hit('dau', { db: clamp(e.dmg / 14 - 1, -3, 2) }); return
      case 'nga': this.hit('nga'); this.desk.duck(0.4, 0.5, 1.2); return
      case 'dayLai': this.hit('chuong', { rate: 0.7492, db: 2 }); this.hit('chuong', { after: 0.16, db: 2 }); return
      case 'lan': if (e.horse) this.hit('ngua', { x: e.x, z: e.z }); else { this.hit('lanMinh', { x: e.x, z: e.z, rate: 1.7 }); this.hit('vungNhe', { x: e.x, z: e.z, rate: 0.7 }) } return
      case 'len': if (e.what === 'ngua') { this.hit('minhHi', { x: e.x, z: e.z }); this.hit('lanMinh', { x: e.x, z: e.z, db: -3 }) } else if (e.what === 'thuyen') { this.hit('thuyenCap', { x: e.x, z: e.z, db: -5, rate: 1.15 }); this.hit('cheo', { x: e.x, z: e.z, after: 0.4 }) } else this.hit('lanMinh', { x: e.x, z: e.z, db: -5, rate: 0.9 }); return
      case 'tin':
        if (e.what === 'up') { this.hit('tuVaDai', { db: -2, rate: 1.12 }); this.hit('trongTroi', { after: 0.7, db: -4 }); this.desk.duck(0.3, 2, 2); return }
        this.hit('minhHi', { db: -2 }); this.hit('congLon', { after: 0.5, db: -7 }); if (e.what === 'tuyen') this.hit('trongTroi', { after: 1.3, db: -5 })
        return
      case 'tran':
        if (e.what === 'den') this.phase({ t: 'pha', phase: 'giac', day: 0 }); else if (e.what === 'mat') this.phase({ t: 'pha', phase: 'thua', day: 0 })
        else { this.hit('trongTroi', { db: -3 }); for (let i = 0; i < 2; i++) this.hit('dong', { after: 0.5 + i * 0.7, db: 1 }) }
        return
      case 'thue': this.hit('xuNhieu', { clear: open, db: -5 }); return
      case 'linhMoi': this.hit('dong', { x: e.x, z: e.z, db: -6, rate: 1.26 }); this.heap('vungGuom', e.x, e.z); return
      case 'linhNga': return this.heap('nhacXac', e.x, e.z, 1, 0.8)
      case 'linhChua': return this.heap('chuong', e.x, e.z, -12, 1.5)
      case 'sam': this.hit('hocDuoc', { clear: open }); this.hit('buaDe', { clear: open, db: -4 }); return
      case 'donGop': this.hit('xuNhieu', { clear: open, after: 1.2 }); this.hit('gop', { clear: open, after: 1 }); return
      case 'lenCap': if (e.who === 'self') { this.hit('lenCap', { clear: open }); this.desk.duck(0.55, 0.9, 1.4) } else this.hit('lenCapTuong', { clear: open, rate: 1.1225 }); return
      case 'hoc': this.hit('hocDuoc', { clear: open }); return
      case 'gap': this.hit('gap', { clear: open, rate: 1.3348 }); this.hit('bau', { clear: open, after: 0.5 }); this.desk.duck(0.6, 0.8, 1.6); return
      case 'theo': this.hit('theo', { clear: open }); this.desk.duck(0.35, 2.4, 2.4); return
      case 'ngaTuong': this.hit('nga', { x: e.x, z: e.z, db: -4, far: 0.5 }); this.hit('chiengLon', { rate: 0.8409, db: -5 }); return
      case 'noi': { const i = HEROES.indexOf(e.hero); this.hit('noi', { rate: STRING[i % STRING.length], pan: ((i % 5) - 2) * 0.14 }); return }
      case 'chieu': return this.skill(e)
      case 'dungCu': case 'vuKhi': this.hit('buaDe', { clear: open }); this.hit('buaDe', { clear: open, after: 0.42, rate: 1.1225, db: -2 }); this.hit('hocDuoc', { clear: open, after: 0.7, db: -3 }); return
      case 'moKhoa': return this.gift(open)
      case 'thuyen': this.hit('thuyenCap', { x: e.x, z: e.z, far: 0.42, after: Math.random() * 0.3 }); return
      case 'dot': return this.wave(e)
      case 'bossDen':
        this.hit('chiengLon', { rate: 0.8909, db: 3 }); this.hit('thet', { x: e.x, z: e.z, far: 0.25, after: 0.7, db: 2 }); this.hit('reo', { x: e.x, z: e.z, far: 0.3, after: 1.5, db: 2 })
        this.desk.duck(0.25, 1.8, 2.4)
        return
      case 'bossDon': return this.bossBlow(e)
      case 'tuVa': this.hornT = this.now; this.hit('tuVaDai'); this.desk.duck(0.2, 3.4, 2.4); return
      case 'pha': return this.phase(e)
      case 'khong': this.ui('goLoi'); return
      // experience is seen, not heard: it comes with every fallen man
      case 'kn': return
    }
  }

  private shot(e: EvOf<'ban'>) {
    switch (e.kind) {
      case 'no': return this.heap(e.mine ? 'minhNo' : 'thapNo', e.x, e.z)
      case 'lienChau': return this.heap(e.mine ? 'minhLien' : 'thapNo', e.x, e.z, 0, e.mine ? 1 : 1.2)
      case 'sung': return this.heap(e.mine ? 'minhSung' : 'sung', e.x, e.z)
      case 'phao': return this.heap('phao', e.x, e.z)
      case 'da': return this.heap('mayDa', e.x, e.z)
      case 'daGiac': return this.heap('mayDa', e.x, e.z, -2, 0.9)
      case 'noThan': return this.heap('noLon', e.x, e.z)
      case 'phap': return this.heap('bua', e.x, e.z)
      case 'tenGiac': this.heap('giacTen', e.x, e.z); this.heap('tenCam', e.tx, e.tz, 0, 1, e.dur); return
    }
  }

  private struck(e: EvOf<'trung'>) {
    const { x, z } = e
    switch (e.kind) {
      case 'no': if (e.mine) { this.heap('minhTen', x, z); if (e.crit) this.heap('choang', x, z) } else this.heap('ten', x, z); return
      case 'dam': if (e.mine) this.heap('dam', x, z); else this.heap('buocKhong', x, z, 2, 1.1); return
      case 'riu': this.heap('riuTrung', x, z); if (e.crit) this.heap('choang', x, z); return
      case 'guom': return this.heap('guomTrung', x, z)
      case 'noThan': return this.heap('xuyenHang', x, z)
      case 'sung': return this.heap('noSung', x, z, e.mine ? 2 : 0)
      case 'phao': this.heap('noPhao', x, z, 0, clamp(3.2 / Math.max(2.6, e.r || 3), 0.8, 1.15)); return
      case 'da': return this.heap('daRoi', x, z)
      case 'lua': return this.heap('xeo', x, z)
      case 'chong': return this.heap('dapChong', x, z)
      case 'chieu': case 'dash': return this.heap('huc', x, z, e.mine ? 1 : -2)
    }
  }

  private fell(e: EvOf<'chet'>) {
    const k = GUC[e.kind]
    if (e.kind === 'xacKhong' || e.kind === 'toaDo' || e.kind === 'oMaNhi' || e.kind === 'thoatHoan') {
      this.hit(k, { x: e.x, z: e.z, far: 0.3, db: 3, rate: k === 'khongTan' ? 1 : 0.8 })
      if (k !== 'khongTan') { this.hit('chiengLon', { db: 2 }); this.hit('dong', { after: 1.1, db: 1 }); this.hit('dong', { after: 2, db: 2 }) }
      this.desk.duck(0.3, 1.6, 2)
      return
    }
    this.heap(k, e.x, e.z, e.mine ? 2 : k === 'sapNha' ? -5 : 0, e.kind === 'xacGiap' ? 0.86 : e.kind === 'xacKy' ? 0.92 : 1)
    if (e.kind === 'ky') this.heap('nguaHi', e.x, e.z)
    else if (e.kind === 'xacGiap') this.heap('gucGiap', e.x, e.z, -6)
  }

  private gather(e: EvOf<'gat'>) {
    const [blow, last, rate] = WORKED[e.kind]
    this.heap(e.self ? blow : 'dan_' + blow, e.x, e.z, 0, rate)
    if (e.done && last) this.heap(last, e.x, e.z, e.self ? 0 : -7, rate, 0.07)
  }

  /** Building: what the thing is made of, then one bell for each level above the first. A whole row of wall is one flourish. */
  private raise(e: EvOf<'xay'>) {
    const { x, z } = e, p = { x, z }
    if (e.kind === 'luy' || e.kind === 'chong') {
      if (e.kind === 'luy' && e.level > 1) this.heap(e.level === 2 ? 'datLen' : 'xepDa', x, z)
      else { this.heap('dongCoc', x, z); this.heap('laTre', x, z, -2, 1, 0.05) }
      return
    }
    if (e.kind === 'ruong') this.hit('bun', p)
    else if (e.kind === 'loi' && e.level === 1) { this.hit('thieuLua', { ...p, rate: 1.15 }); this.hit('gap', { after: 0.5, db: -2, rate: 1.3348 }); return }
    else {
      this.hit('xay', p)
      if (e.kind === 'thanCo' || e.kind === 'loRen' || e.kind === 'noThan') this.hit('buaDe', { ...p, after: 0.3 })
      else if (e.kind === 'chieng') this.hit('congNho', { ...p, after: 0.3 })
      else if (e.kind === 'mieu') this.hit('chuong', { ...p, after: 0.28, rate: 1.1225, db: 1 })
      else if (e.kind === 'thieu') this.hit('thieuLua', { ...p, after: 0.3, db: -6, rate: 1.2 })
      else this.hit('goBua', { ...p, after: 0.3, db: 5 })
      if (e.kind === 'loi') { this.hit('congLon', { after: 0.4, rate: 1.3348 }); this.hit('dong', { after: 0.9 }); this.desk.duck(0.5, 1, 1.6) }
    }
    for (let i = 1; i < Math.min(5, e.level); i++) this.hit('chuong', { after: 0.24 + i * 0.11, rate: [1, 1.3348, 1.4983, 2, 2.67][i], db: 1 - i * 0.5 })
  }

  private battered(e: EvOf<'danhNha'>) {
    const w = this.w!, { x, z } = e
    if (e.kind === 'luy' || e.kind === 'cong') { const l = w.town?.get(e.id)?.level ?? 1; return this.heap(e.kind === 'cong' ? 'danhNha' : l > 1 ? 'nutLuy' : 'nutTre', x, z, Math.min(4, e.dmg / 40), l > 2 ? 1.12 : e.kind === 'cong' ? 0.8 : 1) }
    this.heap('danhNha', x, z, Math.min(3, e.dmg / 40))
    // the fire itself is in danger: somebody beats the alarm, wherever we are
    if (e.kind === 'loi' && this.now - this.alarmT > 4.5) { this.alarmT = this.now; for (let i = 0; i < 3; i++) this.hit('bao', { after: i * 0.24, rate: 1.4983, db: i === 1 ? -2 : 0 }) }
  }

  private collapse(e: EvOf<'sapNha'>) {
    const p = { x: e.x, z: e.z }
    if (e.kind === 'luy' && e.level === 1) { this.heap('doTre', e.x, e.z, 2, 0.94); this.heap('nutTre', e.x, e.z, 3) }
    else if (e.kind === 'luy') this.heap('sapLuy', e.x, e.z, -1, e.level === 2 ? 0.9 : 1)
    else if (e.kind === 'chong' || e.kind === 'hoDau') this.heap('nutTre', e.x, e.z)
    else { this.hit('sapNha', { ...p, far: 0.6 }); this.desk.duck(0.6, 0.3, 0.9) }
  }

  private skill(e: EvOf<'chieu'>) {
    const { x, z, skill: q } = e, own = e.who === 'self' ? 1 : -2, p = { x, z, db: own }
    const land = { x: x + e.dx * Math.min(12, q.len || 9), z: z + e.dz * Math.min(12, q.len || 9), db: own }
    switch (q.move) {
      case 'mua': this.hit('loatTen', { ...p, db: own + 4 }); this.hit('muaTen', { ...land, after: 0.5, db: own + 4 }); this.hit('muaTen', { ...land, after: 0.95, db: own + 2 }); break
      case 'lao': this.hit('dong', p); this.hit('guomQuay', { ...p, after: 0.08, rate: 0.85 }); this.hit('cai', { ...p, after: 0.02, db: own - 2 }); break
      case 'quay': this.hit('guomQuay', p); if (q.look === 'nuoc') this.hit('phunNuoc', { ...p, after: 0.1, rate: 1.2 }); break
      case 'xuyen': this.hit('noLon', p); this.hit('chuong', { ...p, rate: 1.4983, db: own + 2 }); break
      case 'giam': this.hit('dap', p); this.hit('congLon', { ...p, rate: 0.7492 }); break
      case 'hich': if (q.look === 'nuoc' || q.look === 'ngoc') this.hit('tuVa', { ...p, far: 0.5, db: own + 3 }); else { this.hit('cai', { ...p, db: own + 3 }); this.hit('cai', { ...p, after: 0.34, db: own + 1 }); this.hit('cai', { ...p, after: 0.51, db: own + 4 }) } this.hit('dong', { ...p, after: 0.75, db: own + 1 }); break
      case 'chua': this.hit('hocDuoc', p); for (let i = 0; i < 3; i++) this.hit('chuong', { ...p, after: 0.3 + i * 0.17, rate: [0.7492, 1, 1.4983][i], db: own + 1 }); break
      case 'khieu': this.hit('congLon', { ...p, db: own + 2 }); this.hit('dong', { ...p, after: 0.2 }); break
      case 'coc': for (let i = 0; i < 3; i++) this.hit('dongCoc', { ...land, after: i * 0.12, rate: 0.92 + i * 0.06, db: own - i }); this.hit('nutTre', { ...land, after: 0.05, db: own + 3 }); break
      case 'lua': this.hit('thieuLua', { ...land, db: own + 3 }); this.hit('hoLua', { ...land, after: 0.06, rate: 0.8 }); break
      case 'song': this.hit('phunNuoc', { ...p, rate: q.look === 'nuoc' ? 0.85 : 0.65, db: own + (q.look === 'nuoc' ? 1 : -3) }); this.hit('guomQuay', { ...p, rate: 0.7 }); break
      case 'goi': if (q.id === 'doanVoi') this.hit('voiGam', { ...p, far: 0.5 }); else this.hit('tuVa', { ...p, far: 0.5, db: own + 3 }); this.hit('dong', { ...p, after: 0.8 }); break
    }
    if (e.who === 'self') this.desk.duck(0.6, 0.35, 0.9)
  }

  private bossBlow(e: EvOf<'bossDon'>) {
    const p = { x: e.x, z: e.z, far: 0.7 }
    if (e.act === 'quay') this.hit('guomQuay', { ...p, rate: 0.76, db: 4 })
    else if (e.act === 'lao') { this.hit('ngua', { ...p, rate: 0.8, db: 3 }); this.hit('dap', { ...p, after: 0.3, db: -4 }) }
    else if (e.act === 'thet') { this.hit('thet', { ...p, far: 0.4, db: 3 }); this.hit('reo', { ...p, after: 0.6, db: 1 }) }
    else if (e.act === 'muaTen') { this.hit('loatTen', { ...p, db: 4 }); for (let i = 0; i < 4; i++) this.hit('muaTen', { ...p, after: 0.45 + i * 0.32, db: 4 }) }
    else this.hit('dap', { ...p, db: 2 })
    if (e.act !== 'muaTen') this.desk.duck(0.6, 0.2, 0.9)
  }

  /** A body of men sets off from the shore or the pass: their horns, their voices, and three slow strokes on our side. Several at once are one alarm. */
  private wave(e: EvOf<'dot'>) {
    const g = this.w!.land?.gates.find(q => q.id === e.gate), p = g ? { x: g.x, z: g.z, far: 0.22 } : {}
    this.hit('kenGiac', { ...p, rate: [1, 0.8909, 1.1225][Math.abs(e.gate) % 3], db: clamp(e.n / 40 - 2, -2, 3) })
    if (e.n > 24) this.hit('reo', { ...p, after: 1.4, db: clamp(e.n / 90 - 3, -3, 3) })
    if (this.now - this.waveT < 9) return
    this.waveT = this.now
    for (let i = 0; i < 3; i++) this.hit('cai', { x: 0, z: 0, far: 0.2, after: 0.9 + i * 0.95, db: i === 2 ? 2 : -1, rate: 0.94 })
  }

  private phase(e: EvOf<'pha'>) {
    this.acts.clear()
    switch (e.phase) {
      case 'sang': if (e.day > 1) this.hit('congLon', { db: -6, rate: 1.3348 }); return
      case 'giac':
        // he may just have blown the horn himself
        if (this.now - this.hornT > 4) { this.hit('tuVaDai', { db: -3 }); this.desk.duck(0.25, 3, 2.4) }
        this.hit('trongTroi', { after: 1.1, db: -4 })
        return
      case 'dem': this.hit('trongTroi', { rate: 0.84, db: -7 }); this.hit('luaQuet', { db: -5, rate: 0.8 }); return
      case 'rangDong': this.hit('gaGay', { after: 0.5, pan: 0.35 }); this.hit('gaGay', { after: 3.4, pan: -0.5, db: -5, rate: 1.06 }); if (this.w!.s.report.rose) this.hit('luaQuet', { rate: 1.1 }); return
      case 'thua': this.hit('trongTroi', { rate: 0.8 }); this.hit('sapNha', { db: 2, rate: 0.8 }); this.hit('thieuLua', { after: 0.5, rate: 0.66 }); this.desk.duck(0.1, 1.6, 3); return
      case 'thang': this.hit('trongTroi', {}); this.hit('chapChoa', {}); for (let i = 0; i < 3; i++) this.hit('dong', { after: 0.6 + i * 0.95, db: 2 }); this.hit('theo', { after: 0.3 }); return
    }
  }

  /** Something new may be built: bells climbing, one for each. */
  private gift(open: boolean) {
    const t = this.now
    if (t - this.bellT > 2) this.bells = 0
    this.bellT = t
    if (this.bells > 6) return
    const i = this.bells++
    this.hit('chuong', { after: 0.6 + i * 0.16, rate: [0.7492, 1, 1.1225, 1.3348, 1.4983][i % 5] * (i > 4 ? 2 : 1), db: 1 - i * 0.6, clear: open })
  }

  // ---- every frame

  /** `still` while the game stands still: nothing new may start. */
  update(dt: number, w: World, at: At, still: boolean) {
    this.w = w; this.at = at
    this.flameT -= dt
    const f = this.flameAt, dx = f.x - at.x, dz = f.z - at.z, on = this.flameT > 0 && !still
    this.flame.set(on ? db(-4) * clamp(1.3 - Math.hypot(dx, dz) / EARSHOT) : 0, on ? 0.035 : 0.09, clamp(this.ears.side(dx, dz) / 27, -1, 1) * 0.7)
    if (still) { for (let i = 0; i < this.nFull; i++) this.full[i].n = this.full[i].used = 0; this.nFull = 0; return }
    const { giant, wheel } = this.ears, s = w.s, h = s.self
    // one pull of the oar after the other, until the sail does the work
    if (h.mount === 'thuyen' && h.speed > 1 && h.speed < 12 && (this.oarT -= dt) <= 0) { this.oarT = 1.43; this.hit('cheo', { x: h.x, z: h.z }) }
    // giants: one foot after the other, quicker when there are more of them
    if (giant.n && (this.stepT -= dt) <= 0) { this.stepT = (0.92 / Math.min(2.2, giant.n ** 0.6)) * (0.9 + Math.random() * 0.2); this.heap('buocKhong', giant.x, giant.z, giant.near > 30 ? 5 : 0) }
    if (wheel.n && (this.wheelT -= dt) <= 0) { this.wheelT = 1.1 + Math.random() * 0.8; this.heap('banhXe', wheel.x, wheel.z) }
    // gong racks are not told of, but they can be seen to swing
    for (const b of s.works) if (b.kind === 'chieng' && b.sinceShot < 0.06 && !b.ruined) this.heap('congNho', b.x, b.z, 0, [1, 0.8909, 1.3348][b.id % 3])
    // a general of theirs gathers himself: whoever listens can get away in time
    if (s.chiefs.length) for (const c of s.chiefs) if (this.acts.get(c.id) !== c.act) {
      this.acts.set(c.id, c.act)
      if (!c.act || c.actT > 0.3) continue
      const n = s.foes.n, id = s.foes.id
      for (let i = 0; i < n; i++) if (id[i] === c.id) { this.hit('layDa', { x: s.foes.x[i], z: s.foes.z[i], far: 0.6, db: c.act === 'thet' ? -4 : 1, rate: c.kind === 'thoatHoan' ? 0.84 : 1 }); break }
    }
    this.pour(dt)
  }

  /** Another game begins, or the title comes back: let everything ring out quickly. */
  hush() { for (const v of [...this.live]) if (v.rank < 7) this.fade(v, 0.3); this.flameT = 0; this.acts.clear(); this.hornT = this.alarmT = this.waveT = -99 }
}
