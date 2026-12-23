/** Shared vocabulary. The sim owns and mutates this state; view, fx, ui and audio only read it. */
import type { NodeKind } from '../sim/board.ts'

export type Res = 'tre' | 'da' | 'dong' | 'lua'
export type Stock = Record<Res, number>

export type BuildKind =
  | 'choiNo'   // chòi nỏ: crossbow watchtower
  | 'thanCo'   // ụ thần cơ: bronze cannon
  | 'chieng'   // giàn chiêng: gong rack, slows foes and quickens towers
  | 'baiCoc'   // bãi cọc: Bạch Đằng stakes, kill when the tide falls
  | 'luyTre'   // lũy tre: living bamboo wall
  | 'ruong'    // ruộng lúa: paddy, pays rice each dawn, double when flooded (silt)
  | 'nhaSan'   // nhà sàn: stilt house, two villagers per level
  | 'mieu'     // miếu thờ: shrine, linh khí
  | 'loDuc'    // lò đúc: foundry, raises the hero's weapon

export type EnemyKind =
  | 'tom'         // tôm binh: shrimp soldier, fast swarm
  | 'cua'         // cua đá: armoured crab
  | 'echNo'       // ễnh ương: bullfrog that swells and bursts on buildings
  | 'maDa'        // ma da: drowned ghost, rises from flooded ground, passes walls
  | 'thuongLuong' // thuồng luồng: water serpent, elite
  | 'aoAnh'       // ảo ảnh: Hồ Tinh's illusion
  | 'hoTinh'      // boss, nine-tailed fox of Hồ Tây
  | 'mocTinh'     // boss, thousand-year tree demon
  | 'nguTinh'     // boss, sea monster of the eastern sea

export type SpellKind =
  | 'nui'   // Nâng Núi (Sơn Tinh): lift a tile
  | 'no'    // Mưa Nỏ Thần (Kim Quy): rain of golden bolts
  | 'xich'  // Xích Trống Đồng: drum wheels, golden chains, star burst
  | 'rong'  // Rồng Hút Nước (Lạc Long Quân): the dragon drinks the tide

export type Weapon = 'no' | 'lienChau' | 'hoaHo' | 'sung'

export type Phase =
  | 'ngay'      // Dựng nước: gather and build
  | 'hoangHon'  // drum struck, night sweeps out from the centre (T_DUSK seconds)
  | 'dem'       // Giữ nước: waves and tide
  | 'rangDong'  // dawn sweeps in (T_DAWN seconds)
  | 'thang'     // won
  | 'thua'      // drum lost

export const T_DUSK = 4
export const T_DAWN = 4.5

export interface Hero {
  x: number; y: number; z: number
  /** facing, radians: 0 looks toward +z (the camera), PI/2 toward +x */
  face: number
  speed: number
  hp: number; maxHp: number
  /** seconds until back on their feet; 0 = standing */
  down: number
  /** seconds left of the current iron-horse dash; 0 = not dashing */
  dash: number
  dashCd: number
  weapon: Weapon
  /** depth of water at the feet, world units (0 = dry) */
  wade: number
  /** node being worked right now, or -1 */
  gather: number
  /** counts up from 0 at each shot */
  sinceShot: number
  hurtT: number
}

export interface Building {
  id: number
  tile: number
  kind: BuildKind
  level: 1 | 2 | 3
  hp: number; maxHp: number
  x: number; z: number
  /** base yaw so that the front faces outward */
  yaw: number
  /** where the weapon points: world yaw, same convention as Hero.face */
  aim: number
  sinceShot: number
  /** 0..1 how deep under water; a tower at 1 cannot fire */
  flooded: number
  /** seconds stunned by fox fire or roots */
  disabled: number
  ruined: boolean
  /** seconds since built or upgraded, for the pop-in */
  age: number
  hurtT: number
}

export interface ResNode {
  id: number
  tile: number
  kind: NodeKind
  x: number; z: number
  yaw: number
  variant: number
  left: number; max: number
  /** seconds since last hit, for the shake */
  hitT: number
}

export interface Enemy {
  id: number
  kind: EnemyKind
  x: number; y: number; z: number
  face: number
  speed: number
  hp: number; maxHp: number
  tile: number
  swim: boolean
  /** seconds left of being stranded by a falling tide (slow, takes more damage) */
  stranded: number
  stun: number
  slow: number
  /** seconds left in the golden chains */
  bound: number
  /** seconds since last hurt */
  hurtT: number
  /** seconds since last bite/slam, for the attack pose */
  attackT: number
  /** upward toss when a mountain rises beneath it, world units above the ground */
  air: number
  vy: number
  /** free per-enemy random 0..1 */
  seed: number
  age: number
  /** boss phase 0,1,2 */
  stage: number
  /** boss move in progress, a key of ACT in data.ts, or '' */
  act: string
  /** seconds since that move began */
  actT: number
}

export interface Villager {
  id: number
  x: number; y: number; z: number
  face: number
  state: 'ranh' | 'di' | 'lam' | 've' | 'tron'
  carry: Res | null
  load: number
  target: number
  t: number
}

export interface SpellState { unlocked: boolean; cd: number; maxCd: number; cost: number }

export interface TideKey { t: number; level: number }

/** What the player knows about tonight. */
export interface Forecast {
  night: number
  title: string
  /** the tide script for the night, seconds after dusk ends */
  tide: TideKey[]
  peak: number
  length: number
  /** which rivers bring the enemy: indices into RIVERS */
  rivers: number[]
  foes: { kind: EnemyKind; count: number }[]
  boss: EnemyKind | null
}

export interface TileState {
  id: number
  /** permanent levels added by building the ground up (0..2) */
  raise: number
  /** tonight's magic levels, sink back at dawn */
  temp: number
  /** base + raise + temp */
  level: number
  /** animated world height of the top */
  y: number
  /** silt left by last night's flood: nodes here are richer, paddies pay double */
  silt: boolean
  building: number
  nodes: number[]
}

export interface Finale {
  /** 0..1 progress of the contest between mountain and water */
  t: number
  /** height the player has raised the summit, in levels */
  lift: number
  /** water height in levels right now */
  water: number
}

export interface GameState {
  phase: Phase
  /** 1-based index of the current day/night */
  night: number
  nights: number
  /** seconds into the current phase */
  t: number
  /** seconds left in the day; Infinity while the tutorial holds the clock */
  dayLeft: number
  dayLength: number
  time: number
  stock: Stock
  linh: number
  linhMax: number
  /** the bronze drum at the centre: lose it and the night is lost */
  drumHp: number; drumMax: number; drumHurtT: number
  /** water level now, in levels (see board.ts) */
  water: number
  /** levels per second, negative while the tide falls */
  waterV: number
  hero: Hero
  tiles: TileState[]
  buildings: Building[]
  nodes: ResNode[]
  enemies: Enemy[]
  villagers: Villager[]
  spells: Record<SpellKind, SpellState>
  unlocked: BuildKind[]
  forecast: Forecast
  /** enemies still to come tonight (not yet spawned) */
  toCome: number
  killed: number
  finale: Finale | null
  /** seconds the dragon keeps drinking */
  dragon: number
  endless: boolean
}

/** no, lienChau, sung: hero and towers. phao: cannon ball. troi: a golden bolt from the sky (Mưa Nỏ Thần). hoLua: fox fire. cauNuoc: Ngư Tinh's ball of water */
export type ShotKind = 'no' | 'lienChau' | 'sung' | 'phao' | 'troi' | 'hoLua' | 'cauNuoc'
export type HitKind = 'no' | 'phao' | 'sung' | 'lua' | 'coc' | 'sao' | 'dash' | 'nui' | 'chieng'

/** Things that just happened. Drained once per frame and handed to fx, ui and audio through `on(e)`. */
export type SimEvent =
  /** a shot leaves (x,y,z) and lands at (tx,ty,tz) after `dur` seconds */
  | { t: 'ban'; kind: ShotKind; x: number; y: number; z: number; tx: number; ty: number; tz: number; dur: number }
  /** one puff of the flame lance; dx,dz is the unit direction, about 10 per second */
  | { t: 'phunLua'; x: number; y: number; z: number; dx: number; dz: number; r: number }
  /** something is hit. dmg for numbers, r = blast radius (0 for a single target); mine = by the chieftain's own hand, from the direction dx,dz */
  | { t: 'trung'; kind: HitKind; x: number; y: number; z: number; dmg: number; r: number; crit: boolean; foe?: number; mine?: boolean; dx?: number; dz?: number }
  | { t: 'chet'; kind: EnemyKind; x: number; y: number; z: number; boss: boolean; mine?: boolean }
  /** stakes bite as the tide falls */
  | { t: 'xien'; x: number; y: number; z: number; dmg: number }
  /** a swimmer is left on dry ground */
  | { t: 'macCan'; x: number; y: number; z: number }
  | { t: 'noBung'; x: number; y: number; z: number; r: number }          // bullfrog bursts
  | { t: 'danhNha'; x: number; y: number; z: number; id: number }         // a building is struck
  | { t: 'sapNha'; x: number; y: number; z: number; kind: BuildKind }     // a building falls
  | { t: 'danhTrong'; dmg: number }                                      // the drum is struck by a foe
  | { t: 'tuongDau'; dmg: number } | { t: 'tuongNga' } | { t: 'tuongDay' } // hero hurt / down / up
  | { t: 'lao'; x: number; y: number; z: number; dx: number; dz: number; dur: number } // iron-horse dash
  | { t: 'gat'; res: Res; n: number; x: number; y: number; z: number; done: boolean; byHero: boolean } // gather hit
  | { t: 'gop'; res: Res; n: number }                                    // villager drops a load at the drum
  | { t: 'thuLua'; n: number; x: number; y: number; z: number; silt: boolean } // paddy pays at dawn
  | { t: 'roi'; res: Res; n: number; x: number; y: number; z: number }    // loot from a kill
  | { t: 'xay'; kind: BuildKind; level: number; x: number; y: number; z: number; tile: number }
  | { t: 'suaNha'; x: number; y: number; z: number }                      // ruin rebuilt
  | { t: 'nangDat'; tile: number; x: number; y: number; z: number; magic: boolean }
  | { t: 'phep'; kind: SpellKind; x: number; y: number; z: number; r: number; dur: number }
  | { t: 'chiengVang'; x: number; y: number; z: number; r: number }       // a gong rings
  | { t: 'maHien'; x: number; y: number; z: number }                      // a ghost rises
  | { t: 'bossDen'; kind: EnemyKind; x: number; y: number; z: number }
  | { t: 'bossDon'; kind: EnemyKind; act: string; x: number; y: number; z: number; r: number } // boss attack lands
  | { t: 'nuocDang'; to: number } | { t: 'nuocRut'; to: number }          // the tide turns
  | { t: 'pha'; phase: Phase; night: number }                            // phase changed
  | { t: 'dotQuai'; n: number; river: number }                            // a wave enters from a river (-1 = everywhere)
  | { t: 'moKhoa'; build?: BuildKind; spell?: SpellKind; weapon?: Weapon }
  | { t: 'finaleNhip'; lift: number }                                     // one heave of the mountain
  | { t: 'khong'; why: 'thieu' | 'choPhep' | 'linh' | 'choKhac' | 'hoi' | 'oDo' } // refused: not enough / wrong place / no mana / other / cooldown

export type SimEventOf<K extends SimEvent['t']> = Extract<SimEvent, { t: K }>

/** What the player can ask for. ui/ and input call these; the sim validates. */
export interface Commands {
  build(tile: number, kind: BuildKind): boolean
  upgrade(tile: number): boolean
  /** raise the ground one level, by hand, with stone */
  raise(tile: number): boolean
  sell(tile: number): boolean
  repair(tile: number): boolean
  cast(spell: SpellKind, x: number, z: number): boolean
  dash(dx: number, dz: number): boolean
  /** by day: work the nearest bamboo, stone or ore within reach until it is gone or the hero walks off */
  harvest(): boolean
  /** strike the drum: end the day now, or heave the mountain during the finale */
  strike(): boolean
}

export interface HeroInput { mx: number; mz: number; aimX: number; aimZ: number; hasAim: boolean }
