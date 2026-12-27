/**
 * Loa Thành: the contract between all parts. The rules (src/loa/sim) own and change this state; view, fx, ui and audio
 * only read it and listen to events. Units: 1 = about half a person; a person is about 2 tall. y up, x right, +z toward
 * the camera. A yaw of 0 looks toward +z, PI/2 toward +x, as everywhere in this project.
 */
import type { Rng } from '../../core/math.ts'
import type { Troop, TroopId } from './troops.ts'
import type { Might } from '../sim/troops.ts'
import type { Life, Preset } from './life.ts'
import type { WorldInfo } from '../worlds.ts'

// ------------------------------------------------------------------ the land

/** side of the square of Cổ Loa, side of one building cell, cells per side. The square runs from -HALF to +HALF; the heart of the citadel is always at (0, 0). Beyond it lies the country, see sim/world.ts. */
export const SIZE = 256, HALF = 128, CELL = 2, N = 128
/** the sea and the rivers stand at this height */
export const WATER = 0

export type Biome = 'nuoc' | 'bai' | 'dong' | 'tre' | 'rung' | 'doi' | 'dam'
/** order of the numbers in Land.biome: water, beach, meadow, bamboo groves, forest, stony hills, marsh */
export const BIOMES: Biome[] = ['nuoc', 'bai', 'dong', 'tre', 'rung', 'doi', 'dam']

/** Things of the wild that can be worked. The first four need only hands. */
export type NodeKind = 'canh' /* dry branch */ | 'cuoi' /* pebbles */ | 'tranh' /* thatch grass */ | 'luaMa' /* wild rice */
  | 'tre' /* bamboo clump */ | 'cay' /* tree */ | 'lim' /* ironwood */ | 'da' /* boulder */ | 'dong' /* copper ore */ | 'sat' /* iron ore */

export interface Wild {
  id: number; kind: NodeKind
  x: number; z: number; yaw: number; variant: number
  /** what is left of it, and how much there was; at 0 only a stump shows */
  left: number; max: number
  /** seconds since the last blow, for the shake */
  hitT: number
  /** days until it stands again, once it is gone */
  back: number
}

/** Where a general waits to be found. */
export interface Camp { hero: HeroId; x: number; z: number; yaw: number }
/** Where the invaders come from: a landing on the river or the northern pass. `yaw` looks inland. */
export interface Gate { id: number; name: string; x: number; z: number; yaw: number; boats: boolean }

import type { World3 } from '../sim/world.ts'
export interface Land {
  seed: number
  /** heights at the corners of the cells, row by row from (-HALF, -HALF), (N+1)*(N+1) */
  h: Float32Array
  /** biome number of each cell, N*N */
  biome: Uint8Array
  camps: Camp[]
  gates: Gate[]
  /** height of the ground at a point (the bed, where there is water) */
  y(x: number, z: number): number
  /** rise per unit of distance, 0 = level */
  slope(x: number, z: number): number
  /** the whole country, Cổ Loa included */
  wide: World3
  /** true: nobody leaves the square of Cổ Loa, as when two play together */
  shut: boolean
  /** can be walked: not deep water, not a cliff */
  open(x: number, z: number): boolean
  biomeAt(x: number, z: number): Biome
}

// ------------------------------------------------------------------ goods

export type Res = 'go' | 'tre' | 'rom' | 'da' | 'dong' | 'sat' | 'lua' | 'tien'
export const RES: Res[] = ['go', 'tre', 'rom', 'da', 'dong', 'sat', 'lua', 'tien']
export type Stock = Record<Res, number>
export type Cost = Partial<Stock>
/** bare hands, stone, bronze, iron: what the chieftain can cut and break */
export type Tier = 0 | 1 | 2 | 3

// ------------------------------------------------------------------ what is built

export type WorkKind =
  | 'loi'      // the sacred fire, later a hall, later the palace: lose it and the day is lost. Always at (0,0). 5 levels
  | 'luy'      // wall, one cell; bamboo, rammed earth, laterite
  | 'cong'     // gate in a wall: friends pass, foes must break it
  | 'chong'    // spike trap, one cell, foes walk over it
  | 'hoDau'    // oil pit, one cell: burns when crowded
  | 'choiNo'   // crossbow tower
  | 'noThan'   // the great crossbow of Cao Lỗ: pierces a whole file
  | 'mayDa'    // stone thrower: far, slow, wide
  | 'thanCo'   // bronze cannon
  | 'chieng'   // gong rack: slows foes, quickens towers
  | 'lan'      // worker's hut: two villagers a level
  | 'ruong'    // rice field
  | 'kho'      // storehouse: raises what can be kept
  | 'xuong'    // workshop: tools of the next tier
  | 'loRen'    // forge: weapons of the chieftain
  | 'thieu'    // funeral pyre: bodies are brought here and paid for
  | 'cho'      // market: coins for goods
  | 'khach'    // guest house: room for more generals
  | 'mieu'     // shrine: heals whoever stands near, slows the rising of the dead
  | 'binh'     // training camp: our own soldiers, see core/troops.ts and sim/troops.ts
  | 'don'      // outpost: the only thing built outside Cổ Loa. Makes the land about it ours, sends goods home, see sim/forts.ts
export type Level = 1 | 2 | 3 | 4 | 5

export interface Work {
  id: number; kind: WorkKind; level: Level
  /** middle of its footprint, world units, and quarter turns clockwise seen from above */
  x: number; z: number; turn: 0 | 1 | 2 | 3
  hp: number; maxHp: number
  /** world yaw of the weapon, for towers */
  aim: number
  sinceShot: number
  /** seconds since built or raised, for the pop-in */
  age: number
  /** seconds since last struck */
  hurtT: number
  ruined: boolean
  /** towers: seconds until the next shot. Fields: share of the crop, 0..1. Pyre: bodies waiting. Oil pit: seconds it still burns */
  t: number
  /** camps: who is being trained and who waits after him; how far the first has got, in seconds of a camp of the first level */
  q?: TroopId[]; qt?: number
}

// ------------------------------------------------------------------ foes: thousands, so in columns and not in objects

export type FoeKind =
  | 'bo' /* foot soldier */ | 'cung' /* archer */ | 'ky' /* horseman */ | 'khien' /* heavy shield */ | 'xe' /* ram crew */ | 'nem' /* stone thrower */ | 'phap' /* sorcerer: raises bodies early */
  | 'xac' /* walking dead */ | 'xacKy' /* dead rider */ | 'xacGiap' /* dead in armour */ | 'xacKhong' /* the great one, made of a heap */
  | 'soi' /* wolf */ | 'heo' /* wild boar */ | 'ho' /* tiger */ | 'casau' /* crocodile */
  | 'toaDo' | 'oMaNhi' | 'thoatHoan'
/** order of the numbers in Foes.kind */
export const FOES: FoeKind[] = ['bo', 'cung', 'ky', 'khien', 'xe', 'nem', 'phap', 'xac', 'xacKy', 'xacGiap', 'xacKhong', 'soi', 'heo', 'ho', 'casau', 'toaDo', 'oMaNhi', 'thoatHoan']
export const isDead = (k: FoeKind) => k.startsWith('xac')
export const isBoss = (k: FoeKind): k is BossKind => k === 'toaDo' || k === 'oMaNhi' || k === 'thoatHoan'
export type BeastKind = 'soi' | 'heo' | 'ho' | 'casau'
export const isBeast = (k: FoeKind): k is BeastKind => k === 'soi' || k === 'heo' || k === 'ho' || k === 'casau'
export type BossKind = 'toaDo' | 'oMaNhi' | 'thoatHoan'

/** What a foe is doing: walking, striking what stands before it, shooting, stunned, rising out of the ground, running away. */
export const DO = { di: 0, danh: 1, ban: 2, choang: 3, day: 4, rut: 5 } as const

/** Columns of equal length; the living are the first `n`. A row is given away when its owner falls, so remember foes by `id`, never by row. */
export interface Foes {
  n: number; cap: number
  id: Int32Array; kind: Uint8Array; act: Uint8Array
  x: Float32Array; y: Float32Array; z: Float32Array; face: Float32Array
  /** speed over the ground just now, units per second */
  speed: Float32Array
  hp: Float32Array; maxHp: Float32Array
  /** seconds since: came into the world, last hurt, last struck out */
  age: Float32Array; hurtT: Float32Array; hitT: Float32Array
  /** seconds left of being slowed, of burning */
  slow: Float32Array; burn: Float32Array
  /** 0..1, its own for life */
  seed: Float32Array
  /** the lair it belongs to, 0 for the invaders and those they leave behind */
  den: Int32Array
}

export type LairKind = BeastKind | 'trai' /* camp of the Nguyên */ | 'mo' /* old battlefield, wakes at night */
/** One place where somebody lives out in the country, see sim/lairs.ts. */
export interface Lair {
  id: number; kind: LairKind; x: number; z: number; yaw: number
  /** 1..9, the farther from Cổ Loa the harder */
  level: number
  most: number; left: number
  /** seconds for which they are after somebody; for which they have had enough of it; they are up and about */
  mad: number; tired: number; awake: boolean
  /** what stands there: nobody walks through it. `r`: how wide */
  props: { what: 'leuGiac' | 'moDat' | 'hangThu' | 'cayDo'; x: number; z: number; yaw: number; s: number; r: number }[]
}
/** Knowing the country, see sim/roads.ts. A place is called by its name, home by ''. */
export interface Roads {
  /** puts the generals who still wait where they belong */
  settle(): void
  /** '' when he may ride there now; else why not: together, down, enemies near, there already, never been there, no horse here */
  may(to: string): '' | 'chung' | 'nga' | 'giac' | 'day' | 'la' | 'xa'
  /** the post or outpost he stands at, '' at the fire, null elsewhere */
  mount(): string | null
  knows(x: number, z: number): boolean
  been(name: string): boolean
  post(name: string): { x: number; z: number } | null
  ride(to: string): boolean
  step(): void
}
export interface Lairs {
  /** how far the territory reaches from the fire */
  reach(): number
  /** how far outside our land a point lies, that of the outposts counted; negative inside */
  beyond(x: number, z: number): number
  of(id: number): Lair | undefined
  /** one of theirs was felled */
  fell(id: number): void
  /** what was done to those near by is written down, for a save */
  note(): void
  /** all of them go: after a jump, or when friends come */
  clear(): void
  step(dt: number): void
}

/** What a general of the enemy is up to, beside his row in the columns. `act` is a key of BOSS_ACT in data.ts or ''. */
export interface Chief { id: number; kind: BossKind; act: string; actT: number; /** 0, 1, 2: angrier as he weakens */ stage: number; /** toward which he strikes */ dx: number; dz: number }

/** A soldier that fell and has not been brought in. */
export interface Body {
  id: number; kind: FoeKind
  x: number; y: number; z: number; face: number
  /** seconds since it fell */
  t: number
  /** being carried by: 0 nobody, 1 the chieftain, 2 a villager, 3 a general */
  by: 0 | 1 | 2 | 3
  /** 0..1, its own for life */
  seed: number
}

// ------------------------------------------------------------------ friends

export type HeroId =
  | 'caoLo' | 'trungTrac' | 'trungNhi' | 'baTrieu' | 'trieuQuangPhuc' | 'maiThucLoan' | 'phungHung'
  | 'ngoQuyen' | 'dinhBoLinh' | 'leHoan' | 'lyThuongKiet' | 'tranHungDao' | 'phamNguLao' | 'yetKieu'
  | 'tranQuocToan' | 'tranBinhTrong' | 'leLoi' | 'nguyenTrai' | 'nguyenHue' | 'buiThiXuan'
export const HEROES: HeroId[] = ['caoLo', 'trungTrac', 'trungNhi', 'baTrieu', 'trieuQuangPhuc', 'maiThucLoan', 'phungHung', 'ngoQuyen', 'dinhBoLinh', 'leHoan', 'lyThuongKiet', 'tranHungDao', 'phamNguLao', 'yetKieu', 'tranQuocToan', 'tranBinhTrong', 'leLoi', 'nguyenTrai', 'nguyenHue', 'buiThiXuan']

/** Numbers that skills change. `add` is added first, then everything is multiplied by 1 + the sum of `mul`. */
export type Stat =
  | 'satThuong' /* damage */ | 'tocDo' /* attacks per second */ | 'tam' /* reach */ | 'mau' /* health */ | 'hoiMau' /* health per second */ | 'giap' /* share of damage kept off */
  | 'chay' /* walking speed */ | 'chiMang' /* chance of a critical blow */ | 'xuyen' /* foes a shot goes through */ | 'no' /* radius of blasts */ | 'hoiChieu' /* recharge of skills */
  | 'gom' /* goods per blow */ | 'vac' /* bodies carried */ | 'giaXay' /* price of buildings: use negative mul */ | 'thapSat' /* tower damage */ | 'thapNhanh' /* tower rate */ | 'luyMau' /* wall health */
  | 'dan' /* speed of villagers */ | 'tinh' /* friendship gained */ | 'tien' /* coins gained */ | 'kinhNghiem' /* experience gained */ | 'diet' /* damage to the dead */ | 'tuong' /* damage and health of all generals */
export interface Effect { stat: Stat; add?: number; mul?: number }

/** The moves behind every active skill. A skill is one of these with its own numbers, name and colours. */
export type MoveKind =
  | 'mua'    // rain on a circle: `count` strikes over `dur` seconds
  | 'lao'    // charge along a line, everyone in the way is thrown aside
  | 'quay'   // a sweep all round
  | 'xuyen'  // one great shot through everything on a line
  | 'giam'   // stamp: a blast round the hero that stuns for `dur`
  | 'hich'   // rallying cry: friends within `r` strike harder and faster for `dur`
  | 'chua'   // heals friends and buildings within `r`
  | 'khieu'  // draws all foes within `r` upon himself and takes less damage for `dur`
  | 'coc'    // plants `count` stakes across the way for `dur`
  | 'lua'    // burning ground for `dur`
  | 'song'   // a wave that runs forward and pushes back
  | 'goi'    // calls `count` helpers for `dur` (elephants, militia)
export interface Skill {
  id: string; name: string; text: string
  move: MoveKind
  /** seconds between uses, damage of each strike (heal for `chua`, share for `hich`), radius or half width, length for lines, seconds it lasts, how many */
  cd: number; power: number; r: number; len: number; dur: number; count: number
  /** colours of the effect: gold light, fire, water, jade, blood red banners, leaves */
  look: 'vang' | 'lua' | 'nuoc' | 'ngoc' | 'son' | 'la'
}
export interface Talent {
  id: string; name: string; text: string
  /** points it costs, and talents that must come first */
  cost: number; need: string[]
  /** place in the picture of the tree: column (0..6, may be halves) and row (0 at the root) */
  col: number; row: number
  icon: string
  effects?: Effect[]
  /** opens or improves an active skill: numbers here are added to those of the skill */
  skill?: { id: string; plus?: Partial<Pick<Skill, 'cd' | 'power' | 'r' | 'len' | 'dur' | 'count'>> }
}

/** What a general asks before he follows. `n` is how much of it. */
export type Wish =
  | { t: 'gop'; res: Res; n: number }        // bring goods
  | { t: 'diet'; foe?: FoeKind; n: number }  // fell foes, counted from the first meeting
  | { t: 'xay'; kind: WorkKind; level: Level; n: number } // have so many standing
  | { t: 'giu'; n: number }                  // live through so many invasions
  | { t: 'gomXac'; n: number }               // bring in bodies
  | { t: 'cap'; n: number }                  // chieftain's level

export interface HeroInfo {
  id: HeroId; name: string
  /** a line under the name: title and years; who he or she was, two or three sentences; how far from the heart he waits: near, middle, far */
  title: string; story: string; far: 0 | 1 | 2
  /** what is said: at the first meeting, when the wish is told, while it is unfinished, on joining, at a skill, when brought down, by night, on a victory */
  say: { gap: string[]; nho: string; cho: string; theo: string; chieu: string[]; nga: string; dem: string[]; thang: string[] }
  wish: Wish
  /** 'gan' strikes by hand, 'xa' shoots */
  way: 'gan' | 'xa'
  base: { hp: number; dmg: number; rate: number; range: number; speed: number; armor: number }
  /** what he or she adds when set to village work */
  craft: { text: string; effects: Effect[] }
  skill: Skill
  tree: Talent[]
}

/** One general. */
export interface Mate {
  id: HeroId
  /** not met; met and waiting for the wish; with us; with us but carried off the field until tomorrow */
  state: 'xa' | 'gap' | 'theo' | 'nga'
  /** how much of the wish is done, 0..wish.n */
  done: number
  level: number; xp: number; points: number; learnt: string[]
  /** follow the chieftain, hold a spot, help the village */
  order: 'theo' | 'giu' | 'lam'
  /** the seat of the chieftain he follows; none = the first */
  lead?: number
  postX: number; postZ: number
  x: number; y: number; z: number; face: number; speed: number
  hp: number; maxHp: number
  /** seconds until the skill is ready; seconds since the last blow, the last wound, the last skill */
  cd: number; hitT: number; hurtT: number; skillT: number
}

export type Weapon = 'tay' /* bare fists */ | 'riu' /* axe */ | 'no' /* crossbow */ | 'lienChau' /* repeating crossbow */ | 'hoaHo' /* fire lance */ | 'sung' /* hand cannon */
export interface Self {
  /** his seat in the crew: 0 whose game it is, 1 the friend who came to help */
  who: number
  /** the friend has left; he stands nowhere until he comes back */
  gone?: boolean
  x: number; y: number; z: number; face: number; speed: number
  hp: number; maxHp: number
  /** seconds until up again; 0 = standing */
  down: number
  /** seconds left of a dodge or a charge on the iron horse, and until the next */
  dash: number; dashCd: number
  weapon: Weapon; owned: Weapon[]
  tool: Tier
  /** wild thing being worked, or -1 */
  work: number
  sinceShot: number; hurtT: number
  level: number; xp: number; points: number; learnt: string[]
  /** skills on the keys Q, R, F ('' = empty) and seconds until each is ready */
  keys: [string, string, string]; cds: Record<string, number>
  /** bodies on the shoulder: ids */
  load: number[]
  /** what carries him: his horse, his boat; nothing, or left out = his own feet */
  mount?: '' | 'ngua' | 'thuyen'
}

export interface Folk {
  id: number
  x: number; y: number; z: number; face: number; speed: number
  /** idle, going, working, coming back, hiding */
  state: 'ranh' | 'di' | 'lam' | 've' | 'tron'
  job: 'gom' | 'xac' | 'sua' | 'ruong'
  carry: Res | 'xac' | null; load: number
  target: number; t: number
}

// ------------------------------------------------------------------ the day

export type Phase = 'sang' | 'giac' | 'chieu' | 'dem' | 'rangDong' | 'thua' | 'thang'

/** What the scouts know of the next invasion. */
export interface Forecast { day: number; title: string; foes: { kind: FoeKind; n: number }[]; gates: number[]; boss: BossKind | null }
/** What the dawn board shows. */
export interface Report { day: number; killed: number; gathered: number; rose: number; coins: number; xp: number; quiet: boolean; early: number }

export interface State {
  seed: number
  /** a living world, see core/life.ts; left out in the ten days of the story */
  life?: Life
  phase: Phase
  /** 1, 2, 3...; ten to win, then without end */
  day: number; endless: boolean
  /** seconds into the phase; seconds left of it, Infinity while nothing hurries */
  t: number; left: number; length: number
  time: number
  stock: Stock
  /** the most that can be kept of each */
  room: number
  self: Self
  /** the other chieftains, when friends play together */
  pals: Self[]
  mates: Mate[]
  /** generals that can be with us at once (guest houses), and those that may follow */
  seats: number
  folk: Folk[]
  /** our soldiers */
  troops: Troop[]
  wilds: Wild[]
  /** what was taken out in the country, by the number of the thing: how much is left, and the day it was last touched */
  cut: Record<number, [number, number]>
  works: Work[]
  /** what was done to lairs, by number: how many are left, and the day */
  dens: Record<number, [number, number]>
  /** those near by just now */
  lairs: Lair[]
  /** squares of the chart that have been seen, places with a name that have been visited; where he means to go */
  known: number[]; been: string[]; goal: { name: string; x: number; z: number } | null
  foes: Foes
  chiefs: Chief[]
  bodies: Body[]
  forecast: Forecast
  /** foes of today still to come */
  toCome: number
  killed: number
  report: Report
  /** what has been opened for building */
  open: WorkKind[]
  /** steps of the first day already done, and other marks of the story */
  marks: Record<string, number>
}

// ------------------------------------------------------------------ what happens

export type ShotKind = 'no' | 'lienChau' | 'sung' | 'phao' | 'da' /* stone from a thrower */ | 'noThan' | 'tenGiac' /* arrow of theirs */ | 'daGiac' /* stone of theirs */ | 'phap' /* curse */
export type HitKind = 'dam' /* fist */ | 'riu' | 'no' | 'noThan' | 'sung' | 'phao' | 'da' | 'lua' | 'chong' | 'guom' /* sword of a general */ | 'chieu' /* skill */ | 'dash'

/** Things that just happened; drained once a frame and handed to fx, ui and audio. With thousands on the field the rules may merge or thin out `trung` and `chet`. */
export type Ev = (
  | { t: 'ban'; kind: ShotKind; x: number; y: number; z: number; tx: number; ty: number; tz: number; dur: number; mine?: boolean }
  | { t: 'phunLua'; x: number; y: number; z: number; dx: number; dz: number; r: number }
  | { t: 'trung'; kind: HitKind; x: number; y: number; z: number; dmg: number; r: number; crit: boolean; foe: number; mine: boolean; dx?: number; dz?: number }
  | { t: 'chem'; who: HeroId | 'self' | 'pal' | 'foe' | 'linh'; x: number; y: number; z: number; face: number; r: number } // a swing of a blade or a fist
  | { t: 'chet'; kind: FoeKind; x: number; y: number; z: number; mine: boolean; body: boolean }
  | { t: 'xacDay'; x: number; y: number; z: number; big: boolean }                 // a body gets up
  | { t: 'xacGom'; x: number; y: number; z: number; by: 1 | 2 | 3 }                // picked up
  | { t: 'xacThieu'; n: number; coins: number; x: number; y: number; z: number }   // given to the fire
  | { t: 'roi'; res: Res; n: number; x: number; y: number; z: number }             // drops from a foe
  | { t: 'gat'; kind: NodeKind; res: Res; n: number; x: number; y: number; z: number; done: boolean; self: boolean }
  | { t: 'cung'; need: Tier; x: number; y: number; z: number }                     // the tool is too soft for this
  | { t: 'gop'; res: Res; n: number }                                             // a villager brings a load home
  | { t: 'xay'; kind: WorkKind; level: Level; x: number; y: number; z: number; id: number }
  | { t: 'thao'; kind: WorkKind; x: number; y: number; z: number }                 // taken down by its owner
  | { t: 'sua'; x: number; y: number; z: number }
  | { t: 'danhNha'; id: number; kind: WorkKind; x: number; y: number; z: number; dmg: number }
  | { t: 'sapNha'; id: number; kind: WorkKind; level: Level; x: number; y: number; z: number }
  | { t: 'thuLua'; n: number; x: number; y: number; z: number }
  | { t: 'dau'; dmg: number } | { t: 'nga' } | { t: 'dayLai' }                     // the chieftain hurt, down, up
  | { t: 'lan'; x: number; y: number; z: number; dx: number; dz: number; dur: number; horse: boolean } // dodge, or a charge on the iron horse
  | { t: 'kn'; n: number; x: number; y: number; z: number } | { t: 'lenCap'; who: HeroId | 'self'; level: number }
  | { t: 'hoc'; who: HeroId | 'self'; talent: string }
  | { t: 'gap'; hero: HeroId } | { t: 'theo'; hero: HeroId } | { t: 'ngaTuong'; hero: HeroId; x: number; y: number; z: number }
  | { t: 'noi'; hero: HeroId; text: string }                                       // something said aloud
  | { t: 'chieu'; who: HeroId | 'self'; skill: Skill; x: number; y: number; z: number; dx: number; dz: number }
  | { t: 'dungCu'; tier: Tier } | { t: 'vuKhi'; weapon: Weapon } | { t: 'moKhoa'; kind: WorkKind }
  | { t: 'thuyen'; gate: number; x: number; z: number; yaw: number }               // boats touch the shore
  | { t: 'dot'; n: number; gate: number }                                          // a body of men sets off
  | { t: 'bossDen'; kind: BossKind; x: number; y: number; z: number } | { t: 'bossDon'; kind: BossKind; act: string; x: number; y: number; z: number; r: number; dx: number; dz: number }
  | { t: 'thay'; kind: FoeKind; x: number; y: number; z: number; n: number }          // those of a lair have seen somebody
  | { t: 'haO'; kind: LairKind; x: number; y: number; z: number; coins: number }     // a lair is empty
  | { t: 'toiNoi'; name: string; x: number; y: number; z: number }                  // a place seen for the first time
  | { t: 'phi'; to: string; x: number; y: number; z: number; sea?: boolean }        // ridden there; '' is home; over the sea by boat
  | { t: 'len'; what: 'ngua' | 'thuyen' | ''; x: number; y: number; z: number }      // on horseback, into the boat, down again
  | { t: 'sam'; what: 'ngua' | 'thuyen'; x: number; y: number; z: number }           // his own from now on
  | { t: 'donGop'; n: number; goods: Cost }                                          // what the outposts sent this morning
  | { t: 'linhMoi'; of: TroopId; x: number; y: number; z: number }                   // one of ours has learnt his trade
  | { t: 'linhNga'; of: TroopId; x: number; y: number; z: number; face: number }     // one of ours has fallen
  | { t: 'linhChua'; x: number; y: number; z: number }                               // somebody's wound was dressed
  | { t: 'tin'; what: 'tin' | 'tuyen' | 'up'; n: number; sure: boolean; title: string; gates: number[]; left: number; boss: BossKind | null } // news of the enemy: a rumour, a declaration, an ambush
  | { t: 'tran'; what: 'den' | 'thang' | 'thoat' | 'mat'; n: number; title: string; gates: number[]; ambush: boolean; boss: BossKind | null; killed: number; coins: number } // a raid is here; beaten; turned back; the fire is out
  | { t: 'thue'; n: number; folk: number }                                          // taxes of a beat
  | { t: 'tuVa'; early: number }                                                   // the horn: come and try
  | { t: 'pha'; phase: Phase; day: number }
  | { t: 'khong'; why: 'thieu' | 'cho' | 'cung' | 'day' | 'diem' | 'hoi' | 'xa' | 'khac' | 'bo' /* no shore here */ | 'ngua' /* he has no horse yet */ | 'giac' /* the enemy is too near */ } // refused: too poor, bad place, tool too soft, full, no points, not ready, too far, other
) & { /** the seat of the chieftain it comes from */ by?: number }
export type EvOf<K extends Ev['t']> = Extract<Ev, { t: K }>

// ------------------------------------------------------------------ what the player can ask for

export interface Input {
  /** direction of travel in the world, length 0..1 */
  mx: number; mz: number
  /** where the hand points on the ground */
  aimX: number; aimZ: number; hasAim: boolean
  /** the attack is held down */
  fire: boolean
  /** plays with a finger: he fights by himself when somebody comes near */
  touch?: boolean
}

export interface Commands {
  /** E: work, pick up, give, talk, whatever `near` offers. Held or pressed again it goes on */
  use(): boolean
  build(kind: WorkKind, x: number, z: number, turn: 0 | 1 | 2 | 3): boolean
  /** a line of walls or traps from cell to cell; returns how many could be placed and paid for */
  line(kind: WorkKind, x0: number, z0: number, x1: number, z1: number): number
  raise(id: number): boolean
  sell(id: number): boolean
  repair(id: number): boolean
  dash(dx: number, dz: number): boolean
  /** skill on key 0, 1 or 2 toward a point */
  cast(key: 0 | 1 | 2, x: number, z: number): boolean
  /** a general uses his skill now */
  order(hero: HeroId, what: 'theo' | 'giu' | 'lam' | 'chieu', x?: number, z?: number): boolean
  learn(who: HeroId | 'self', talent: string): boolean
  setKey(key: 0 | 1 | 2, skill: string): void
  /** coins into a general's experience */
  train(hero: HeroId, coins: number): boolean
  wield(w: Weapon): boolean
  /** at the workshop or forge: the next tool, a weapon */
  craft(what: 'dungCu' | Weapon): boolean
  /** at the market: negative n sells */
  trade(res: Res, n: number): boolean
  /** at a camp: n > 0 one more soldier of that kind, n < 0 one fewer in the line, his price comes back */
  recruit(id: number, of: TroopId, n: number): boolean
  /** the chieftain's own men: true, they stay at the camp; false, they walk with him */
  guard(on: boolean): boolean
  /** by post-horse to a place he knows, '' home, '#' and its number for an outpost */
  ride(to: string): boolean
  /** up on his own horse, or into the boat when he stands before water; down again */
  mount(): boolean
  /** the horn: let them come now */
  horn(): boolean
  /** straight on from a finished dusk or a quiet night */
  next(): boolean
}

/** What E would do here and now. */
export interface Near { kind: 'gom' | 'xac' | 'thieu' | 'tuong' | 'nha' | 'sua' | 'nhom' /* light the first fire */ | 'ngua' /* buy a horse */ | 'dongThuyen' /* build a boat */ | 'thuyen' /* get in, or ashore */; say: string; x: number; y: number; z: number; id: number; hero?: HeroId; /** shown but not possible yet, with the reason in `say` */ no?: boolean }

// ------------------------------------------------------------------ the parts of the rules. Each file in sim/ exports one maker: (w: World) => Part

/** Cells: what stands where, and the way to the heart. */
export interface Grid {
  /** id of the work on a cell, or -1; N*N, index cz*N+cx */
  at: Int32Array
  cx(x: number): number; cz(z: number): number
  /** middle of a cell */
  wx(cx: number): number; wz(cz: number): number
  /** cells a building covers when its middle is at x, z: the snapped middle and the list. Even sizes snap to corners, odd ones to middles */
  cover(kind: WorkKind, x: number, z: number, turn: number): { x: number; z: number; cells: number[] }
  /** may it stand here (level, dry, free, not on a wild thing, not under somebody)? */
  fits(kind: WorkKind, x: number, z: number, turn: number): boolean
  put(w: Work): void
  clear(w: Work): void
  /** call every step; works the way out again when the map has changed, a slice at a time */
  step(dt: number): void
  /**
   * Which way to walk from here, as a unit vector into `out`; the length of `out` is 0 on the spot. Foes: toward the
   * heart by the cheapest way, where walls and buildings cost what it takes to break them (so an open gate draws them,
   * and a sealed ring is broken where it is weakest). `prey`: the work that stands in the way, or -1.
   */
  flow(x: number, z: number, out: { x: number; z: number; prey: number }): void
  /** friends: a straight walk that slides round buildings and water; passes gates. Moves the point in place */
  walk(p: { x: number; z: number }, dx: number, dz: number, r: number): void
  /** nothing solid between two points (walls stop men, not arrows; `low` asks for men) */
  clearWay(ax: number, az: number, bx: number, bz: number): boolean
}

export interface Army {
  /** no more than so many at once, when the machine cannot lead more: see drill.ts */
  most?: number
  /** how many of the enemy proper are on the field; `s.foes.n` counts beasts and camps too */
  raiders(): number
  /** one of a lair: harder by `k`, `seed` 0..1 its own */
  settleIn(den: number, kind: FoeKind, x: number, z: number, k: number, seed: number, face: number, late: number): void
  /** all of a lair are gone without a trace */
  moveOut(den: number): void
  /** bring n foes of a kind in round a point */
  spawn(kind: FoeKind, n: number, x: number, z: number, spread: number): void
  step(dt: number): void
  /** hurt one foe by row; true when it falls */
  hurt(row: number, dmg: number, kind: HitKind, mine: boolean, dx?: number, dz?: number, crit?: boolean): boolean
  /** hurt all within r; pushes them away with `push`; returns how many were hit */
  blast(x: number, z: number, r: number, dmg: number, kind: HitKind, mine: boolean, push?: number, stun?: number): number
  /** hurt all on a line of half width w */
  lance(x: number, z: number, dx: number, dz: number, len: number, w: number, dmg: number, kind: HitKind, mine: boolean, push?: number): number
  /** row of the nearest foe within r, or -1; `ground` leaves out nothing yet */
  nearest(x: number, z: number, r: number): number
  /** calls f for every foe within r; stop by returning true */
  each(x: number, z: number, r: number, f: (row: number) => boolean | void): void
  count(x: number, z: number, r: number): number
  row(id: number): number
  slow(x: number, z: number, r: number, sec: number): void
  /** draw everyone within r toward a point for some seconds */
  lure(x: number, z: number, r: number, sec: number): void
  /** everybody runs for the boats (end of the invasion), or burns (dawn) */
  /** 'rut' the living run, 'chay' and the dead burn, 'xac' only the dead burn */
  rout(how: 'rut' | 'chay' | 'xac'): void
}

/** Shots of towers, of the chieftain and the generals, traps, burning ground. */
export interface Fire {
  /** a shot that flies and then hurts: at a foe (leading it) or at a spot */
  shoot(o: { kind: ShotKind; x: number; y: number; z: number; row?: number; tx?: number; tz?: number; dmg: number; r?: number; pierce?: number; crit?: number; mine?: boolean }): void
  /** the move of an active skill */
  cast(who: HeroId | 'self', s: Skill, x: number, z: number, tx: number, tz: number, power: number): void
  /** rallied: how much harder and faster friends strike at this spot, 1 = as always */
  zeal(x: number, z: number): number
  step(dt: number): void
}

export interface Dead {
  fall(kind: FoeKind, x: number, z: number, face: number): void
  /** nearest body nobody carries, or null */
  near(x: number, z: number, r: number): Body | null
  take(b: Body, by: 1 | 2 | 3): void
  drop(b: Body, x: number, z: number): void
  /** give bodies to the fire: pays coins, returns them */
  burn(ids: number[], x: number, z: number): number
  /** some of what lies about gets up, a few at a time, from now on */
  wake(): void
  step(dt: number): void
}

export interface Town {
  /** 0 where nothing is missing */
  lack(c: Cost): Cost | null
  pay(c: Cost): boolean
  gain(res: Res, n: number): void
  price(kind: WorkKind, level: Level): Cost
  can(kind: WorkKind): boolean
  build: Commands['build']; line: Commands['line']; raise: Commands['raise']; sell: Commands['sell']; repair: Commands['repair']; craft: Commands['craft']; trade: Commands['trade']
  get(id: number): Work | null
  /** damage to a building; true when it falls */
  hurt(id: number, dmg: number, x: number, z: number): boolean
  /** a blow at a wild thing; returns what came off */
  chop(id: number, power: number, self: boolean): number
  /** once each dawn: crops, regrowth, repairs */
  dawn(): void
  step(dt: number): void
}

export interface Band {
  mate(id: HeroId): Mate
  /** those with us and on their feet */
  field(): Mate[]
  talk(id: HeroId): void
  order: Commands['order']; learn(id: HeroId, talent: string): boolean; train: Commands['train']
  stat(id: HeroId, s: Stat, base: number): number
  /** the skill as his learning has made it */
  skill(id: HeroId): Skill
  hurt(id: HeroId, dmg: number, x: number, z: number): void
  xp(n: number, x: number, z: number): void
  /** progress of wishes */
  on(e: Ev): void
  dawn(): void
  step(dt: number): void
}

/** Our soldiers, see sim/troops.ts. */
export interface Troops {
  recruit: Commands['recruit']; guard: Commands['guard']
  /** beds in all camps, and those taken by soldiers and by whoever waits to become one */
  beds(): number; used(): number
  /** his general is with us */
  may(of: TroopId): boolean
  /** what one of that kind is worth today */
  might(of: TroopId): Might
  count(of: TroopId): number
  /** by the number of his seat */
  hurt(seat: number, dmg: number): void
  dawn(): void
  step(dt: number): void
}

export interface Me {
  /** a number of the chieftain and the whole village after skills, helpers at work and levels */
  stat(s: Stat, base: number): number
  hurt(dmg: number, x: number, z: number): void
  xp(n: number, x: number, z: number): void
  near(): Near | null
  mount: Commands['mount']
  use: Commands['use']; dash: Commands['dash']; cast: Commands['cast']; learn(talent: string): boolean; setKey: Commands['setKey']; wield: Commands['wield']
  skills(): Skill[]
  step(dt: number): void
}

export interface Days {
  forecast(day: number): Forecast
  horn: Commands['horn']; next: Commands['next']
  goEndless(): void
  /** the fire has gone out: true when that is not the end */
  fireOut?(): boolean
  /** the fire was raised to that level */
  raised?(level: number): void
  step(dt: number): void
}

/** One chieftain with all that is his. */
export interface Seat { self: Self; me: Me; input: Input }

/** Everything the parts share. */
export interface World {
  roam: { step(): void; settle(): void; note(): void }
  /** All chieftains. `s.self`, `me` and `input` are those of the seat whose turn it is, so every rule written for one works for each. */
  crew: Seat[]
  /** whose turn it is; 0 except inside `as` */
  turn: number
  /** does something in the place of that chieftain */
  as<T>(seat: number, f: () => T): T
  /** the best number any of the chieftains has: for what belongs to the whole village */
  best(s: Stat, base: number): number
  /** the chieftain nearest to a spot, of those who are here */
  close(x: number, z: number): Self
  s: State
  land: Land
  rng: Rng
  input: Input
  grid: Grid; army: Army; fire: Fire; dead: Dead; town: Town; band: Band; troops: Troops; me: Me; days: Days; lairs: Lairs; roads: Roads
  say(e: Ev): void
}

// ------------------------------------------------------------------ what the page gives the interface

export type Screen = 'banDo' /* the chart */ | 'mo' /* title */ | 'choi' /* playing */ | 'dung' /* paused */ | 'cay' /* skill tree */ | 'tuong' /* generals */ | 'sach' /* how to play */ | 'thang' | 'thua'
export interface Settings { music: number; sfx: number; quality: 'auto' | 'thap' | 'cao'; shake: boolean; fps: boolean }

/** what is being placed: kind, quarter turns, where the hand is, whether it may stand there, the first cell of a line being drawn */
export interface Plan { kind: WorkKind; turn: 0 | 1 | 2 | 3; x: number; z: number; ok: boolean; from: { x: number; z: number } | null; n: number }

export interface Host {
  /** the running game; may be swapped for another when a game is started or loaded */
  readonly s: State
  readonly cmd: Commands
  readonly w: World
  settings: Settings
  applySettings(): void
  screen: Screen
  show(s: Screen): void
  start(): void
  /** the worlds that were made; `turn` counts up when the list has changed. 'truyen' is the ten days */
  readonly worlds: {
    turn: number
    all(): readonly WorldInfo[]; story(): { day: number } | null
    make(name: string, kind: Preset | 'truyen'): void; enter(id: string): void; drop(id: string): void
    /** they lie on the network as well, and others get in by a code */
    readonly net: boolean
    /** what there is to say about it, '' nothing: a world that is taken, no line, a wrong code */
    note: string
    /** asks the network what is new; in by a code */
    look(): void; join(code: string): void
    /** the one being played, null in the ten days or as a guest */
    here(): WorldInfo | null
  }
  /** what would be gone on with: the last world, or the ten days */
  saved(): { day: number; name?: string } | null
  resume(): void
  /** the same day again from its morning */
  retry(): void
  goEndless(): void
  toTitle(): void
  plan(): Plan | null
  /** choose a card, or null to put it back */
  choose(k: WorkKind | null): void
  turn(): void
  /** put it down where the plan stands (for the thumb's button) */
  place(): void
  /** the building whose board is open, or -1; the general being talked to, or null */
  opened(): number
  open(id: number): void
  talking(): HeroId | null
  talk(h: HeroId | null): void
  near(): Near | null
  use(): void
  dash(): void
  /** touch: the stick (x right, y down, 0..1), the attack held, a skill button pressed or dragged (dx, dy in CSS pixels) */
  stick(x: number, y: number): void
  fire(on: boolean): void
  skill(key: 0 | 1 | 2, ph: 'down' | 'move' | 'up' | 'cancel', dx: number, dy: number): void
  /** 0 day .. 1 night */
  night(): number
  readonly fps: number
  readonly touch: boolean
  project(x: number, y: number, z: number): { x: number; y: number; on: boolean }
  /** playing with a friend: the room as it is, `turn` counts its changes; `invited` when the page was opened from a link */
  room(): { state: 'khong' | 'mo' | 'cho' | 'cung' | 'vao' | 'doi' | 'hong'; guest: boolean; link: string; why: string; turn: number; able: boolean; invited: boolean }
  invite(): void
  enter(): void
  leave(): void
}

/** One line of guidance. */
/** `goal`: something to be made next and what it takes; it is shown with its numbers over the fire, and then `text` may be empty. */
export interface Hint { id: string; text: string; goal?: { name: string; cost: Cost }; key?: string; at?: { x: number; y: number; z: number } }

export interface UiPart {
  screen(s: Screen): void
  /** every frame; touch the page only when a shown value changed */
  update(dt: number): void
  on(e: Ev): void
}
