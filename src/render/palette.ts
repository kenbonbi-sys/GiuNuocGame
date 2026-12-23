/**
 * One palette, two paintings.
 *  - day:   Đông Hồ woodblock print. Few flat plant-and-shell pigments on giấy điệp.
 *  - night: sơn mài lacquer. Black and cánh gián grounds, son red, gold leaf, eggshell.
 *
 * Geometry never stores a colour. It stores a palette index, and the shader looks up
 * the day and the night colour, so the whole world can change medium at a wavefront.
 *
 * Reading rule at night: friends are warm (gold, son). Enemies are cold (eggshell, silver, jade).
 */
import * as THREE from 'three'

interface Entry {
  d: string
  n: string
  /** glow by day / by night, 0..1 */
  ed?: number
  en?: number
  /** gold leaf at night, 0..1 */
  gold?: number
  /** eggshell crackle at night, 0..1 */
  egg?: number
}

export const PAL = {
  muc:       { d: '#231d18', n: '#0b0605' },
  giay:      { d: '#f3e6c8', n: '#e6dcc2', egg: 0.6 },
  // ground
  dat:       { d: '#ecc987', n: '#2a120b' },
  datSam:    { d: '#b9793f', n: '#5b1710' },
  datDam:    { d: '#8d5530', n: '#1d0b07' },
  cat:       { d: '#f4e6c2', n: '#33190e' },
  co:        { d: '#b9c464', n: '#1c1a0d' },
  coSam:     { d: '#86ab5e', n: '#15170c' },
  san:       { d: '#f3dcaa', n: '#37140c' },
  phuSa:     { d: '#b5653a', n: '#4a1a0f' },
  // plants
  tre:       { d: '#86a955', n: '#5c4a16', gold: 0.35 },
  treNon:    { d: '#b9cb66', n: '#8a6a1f', gold: 0.5 },
  la:        { d: '#4f9464', n: '#1d3a2a' },
  laSam:     { d: '#3a7560', n: '#122a22' },
  luaNon:    { d: '#8fb04e', n: '#3f3d14', gold: 0.2 },
  luaChin:   { d: '#e6ae33', n: '#c98a26', gold: 0.8 },
  hoa:       { d: '#cf4328', n: '#c3241a' },
  sen:       { d: '#e2917d', n: '#a8463a' },
  // things people make
  go:        { d: '#a9683a', n: '#5e2412' },
  goSam:     { d: '#6f4027', n: '#2f110a' },
  rom:       { d: '#e3b04c', n: '#a8741f', gold: 0.35 },
  romSam:    { d: '#c08836', n: '#6d4212' },
  ngoi:      { d: '#c4472b', n: '#a81a12' },
  ngoiSam:   { d: '#96331f', n: '#6b0f0b' },
  vai:       { d: '#f1dfbd', n: '#d9c9a2' },
  da:        { d: '#b9b09b', n: '#4a4137' },
  daSam:     { d: '#8f8877', n: '#2c2620' },
  daNguoi:   { d: '#d99a69', n: '#c07a45' },
  // metal and paint
  dong:      { d: '#b5823a', n: '#d49a3a', gold: 0.9 },
  dongRi:    { d: '#5f9584', n: '#2f6f62' },
  vang:      { d: '#eab32f', n: '#f3c765', gold: 1, en: 0.12 },
  son:       { d: '#cb3f26', n: '#d42a1c' },
  sonSam:    { d: '#8f2a1b', n: '#7a130d' },
  cham:      { d: '#3a5a72', n: '#17323b' },
  chamNhat:  { d: '#7fa3a6', n: '#3d6a68' },
  sat:       { d: '#56524d', n: '#6d655a' },
  // water folk
  tomVo:     { d: '#dd7a4e', n: '#d8cdb2', egg: 1 },
  tomSam:    { d: '#a94a2f', n: '#6f8f86' },
  cuaVo:     { d: '#4f7f86', n: '#5f9c92' },
  cuaSam:    { d: '#2f5560', n: '#23524d' },
  ma:        { d: '#cfe0d2', n: '#cfe6d8', egg: 0.4, en: 0.10 },
  maSam:     { d: '#8db3a8', n: '#5d8f88' },
  vay:       { d: '#6fa39a', n: '#a9c4b2', egg: 0.7 },
  vaySam:    { d: '#3f6e70', n: '#2f6a66' },
  caoLong:   { d: '#e8d3b0', n: '#efe5cc', egg: 1 },
  caoSam:    { d: '#cf7f4a', n: '#b7a98a', egg: 0.5 },
  moc:       { d: '#6b5a46', n: '#3a4a40' },
  mocSam:    { d: '#453a30', n: '#1d2a26' },
  ech:       { d: '#a59a3e', n: '#6f8f6a' },
  echBung:   { d: '#f0dc9a', n: '#cfd8b8', egg: 0.6 },
  ca:        { d: '#4b6f86', n: '#2c5560' },
  caBung:    { d: '#d9dcc4', n: '#c9d2be', egg: 0.8 },
  nuoc:      { d: '#4f98a8', n: '#1f6a72', en: 0.08 },
  bot:       { d: '#fbf6e6', n: '#e9ecdc', egg: 0.5 },
  // living things
  toc:       { d: '#2b2320', n: '#1a0e0a' },
  trang:     { d: '#fbf3df', n: '#efe6cf', egg: 0.5 },
  trau:      { d: '#6d625c', n: '#3b302b' },
  // light
  mat:       { d: '#d8321f', n: '#ff4a2a', ed: 0.35, en: 1 },
  matXanh:   { d: '#2f9c8c', n: '#7dffe0', ed: 0.35, en: 1 },
  lua:       { d: '#f08a24', n: '#ffa63a', ed: 0.6, en: 1 },
  den:       { d: '#f6cf6a', n: '#ffd27a', ed: 0.3, en: 1 },
  linh:      { d: '#43a99a', n: '#6ff0d4', ed: 0.5, en: 1 },
} satisfies Record<string, Entry>

export type PalName = keyof typeof PAL
const names = Object.keys(PAL) as PalName[]
export const PAL_COUNT = names.length
/** Palette index by name: `pal.ngoi` is what goes in a vertex. */
export const pal = Object.fromEntries(names.map((n, i) => [n, i])) as Record<PalName, number>

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
export const dayRgb = (n: PalName) => rgb(PAL[n].d).map(v => v / 255) as [number, number, number]
export const nightRgb = (n: PalName) => rgb(PAL[n].n).map(v => v / 255) as [number, number, number]

/** 64 x 3 texture: day colour, night colour, flags (glow day, glow night, gold, eggshell). */
export function makePaletteTexture() {
  const W = 64
  if (PAL_COUNT > W) throw new Error('palette is full')
  const data = new Uint8Array(W * 3 * 4)
  names.forEach((name, i) => {
    const e: Entry = PAL[name]
    data.set([...rgb(e.d), 255], i * 4)
    data.set([...rgb(e.n), 255], (W + i) * 4)
    data.set([(e.ed ?? 0) * 255, (e.en ?? 0) * 255, (e.gold ?? 0) * 255, (e.egg ?? 0) * 255], (W * 2 + i) * 4)
  })
  const t = new THREE.DataTexture(data, W, 3, THREE.RGBAFormat)
  t.minFilter = t.magFilter = THREE.NearestFilter
  t.needsUpdate = true
  return t
}
