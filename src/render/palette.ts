/**
 * What everything in the world is made of.
 *
 * Geometry never stores a colour. It stores a palette index, and the shader looks up what light finds there: the colour
 * of the matter itself, which skin it wears (skins.ts), how rough it is, whether it is metal, whether light leaks
 * through it, and whether it burns. Day and night are the same matter under another light.
 *
 * `n` is only for effects (fx/inks.ts): the tone in which they glow at night.
 * Reading rule at night: friends are warm (gold, son). Enemies are cold (silver, jade).
 */
import * as THREE from 'three'
import { SKINS, type Skin } from './skins.ts'

interface Entry {
  /** colour of the matter in plain white light */
  d: string
  /** the tone of effects at night */
  n: string
  m: Skin
  /** 0 polished .. 1 dusty */
  rough: number
  metal?: number
  /** how much light comes through from behind */
  thin?: number
  /** 1 = burns */
  fire?: number
  /** glow by day / by night, 0..1 */
  ed?: number
  en?: number
}

export const PAL = {
  muc:       { d: '#1c1916', m: 'gom', rough: 0.55, n: '#0b0605' },
  giay:      { d: '#e6dbc2', m: 'vai', rough: 0.8, thin: 0.5, n: '#e6dcc2' },
  // ground
  dat:       { d: '#94714a', m: 'dat', rough: 0.95, n: '#2a120b' },
  datSam:    { d: '#79552f', m: 'dat', rough: 0.95, n: '#5b1710' },
  datDam:    { d: '#584129', m: 'da', rough: 0.9, n: '#1d0b07' },
  cat:       { d: '#cbb489', m: 'cat', rough: 0.92, n: '#33190e' },
  co:        { d: '#748a35', m: 'co', rough: 0.8, n: '#1c1a0d' },
  coSam:     { d: '#4f6f2b', m: 'co', rough: 0.8, n: '#15170c' },
  san:       { d: '#b2936a', m: 'dat', rough: 0.88, n: '#37140c' },
  phuSa:     { d: '#6b472b', m: 'dat', rough: 0.5, n: '#4a1a0f' },
  // plants
  tre:       { d: '#73913b', m: 'go', rough: 0.42, n: '#5c4a16' },
  treNon:    { d: '#98aa48', m: 'la', rough: 0.48, n: '#8a6a1f' },
  la:        { d: '#447a38', m: 'la', rough: 0.5, thin: 0.55, n: '#1d3a2a' },
  laSam:     { d: '#2f5c30', m: 'la', rough: 0.5, thin: 0.45, n: '#122a22' },
  luaNon:    { d: '#86a53a', m: 'la', rough: 0.6, thin: 0.5, n: '#3f3d14' },
  luaChin:   { d: '#cc9e36', m: 'rom', rough: 0.75, thin: 0.4, n: '#c98a26' },
  hoa:       { d: '#c42e1c', m: 'la', rough: 0.6, thin: 0.6, n: '#c3241a' },
  sen:       { d: '#de8c88', m: 'la', rough: 0.5, thin: 0.6, n: '#a8463a' },
  // things people make
  go:        { d: '#8c5b35', m: 'go', rough: 0.68, n: '#5e2412' },
  goSam:     { d: '#533623', m: 'go', rough: 0.62, n: '#2f110a' },
  rom:       { d: '#c39c52', m: 'rom', rough: 0.92, n: '#a8741f' },
  romSam:    { d: '#93703b', m: 'rom', rough: 0.92, n: '#6d4212' },
  ngoi:      { d: '#a8462c', m: 'gom', rough: 0.42, n: '#a81a12' },
  ngoiSam:   { d: '#76311f', m: 'gom', rough: 0.5, n: '#6b0f0b' },
  vai:       { d: '#dccfb2', m: 'vai', rough: 0.85, thin: 0.3, n: '#d9c9a2' },
  da:        { d: '#99938a', m: 'da', rough: 0.85, n: '#4a4137' },
  daSam:     { d: '#6e6a65', m: 'da', rough: 0.88, n: '#2c2620' },
  daNguoi:   { d: '#bd8157', m: 'thit', rough: 0.5, thin: 0.25, n: '#c07a45' },
  // metal and paint
  dong:      { d: '#b98545', m: 'kim', rough: 0.34, metal: 1, n: '#d49a3a' },
  dongRi:    { d: '#4f8573', m: 'kim', rough: 0.65, metal: 0.4, n: '#2f6f62' },
  vang:      { d: '#e9b440', m: 'kim', rough: 0.26, metal: 1, n: '#f3c765', en: 0.12 },
  son:       { d: '#b4281a', m: 'gom', rough: 0.34, n: '#d42a1c' },
  sonSam:    { d: '#731e14', m: 'gom', rough: 0.4, n: '#7a130d' },
  cham:      { d: '#2e4b69', m: 'vai', rough: 0.8, n: '#17323b' },
  chamNhat:  { d: '#7098a3', m: 'vai', rough: 0.8, n: '#3d6a68' },
  sat:       { d: '#5e5b58', m: 'kim', rough: 0.42, metal: 0.9, n: '#6d655a' },
  // water folk
  tomVo:     { d: '#db673b', m: 'vay', rough: 0.3, n: '#d8cdb2' },
  tomSam:    { d: '#94412b', m: 'vay', rough: 0.35, n: '#6f8f86' },
  cuaVo:     { d: '#4e7f87', m: 'vay', rough: 0.28, n: '#5f9c92' },
  cuaSam:    { d: '#2f5661', m: 'vay', rough: 0.32, n: '#23524d' },
  ma:        { d: '#bfd9d2', m: 'thit', rough: 0.3, thin: 0.7, n: '#cfe6d8', en: 0.10 },
  maSam:     { d: '#7ba79f', m: 'thit', rough: 0.35, thin: 0.5, n: '#5d8f88' },
  vay:       { d: '#6aa195', m: 'vay', rough: 0.25, n: '#a9c4b2' },
  vaySam:    { d: '#39676a', m: 'vay', rough: 0.3, n: '#2f6a66' },
  caoLong:   { d: '#dcc096', m: 'rom', rough: 0.9, n: '#efe5cc' },
  caoSam:    { d: '#c0713d', m: 'rom', rough: 0.9, n: '#b7a98a' },
  moc:       { d: '#604e3b', m: 'go', rough: 0.92, n: '#3a4a40' },
  mocSam:    { d: '#3b3129', m: 'go', rough: 0.95, n: '#1d2a26' },
  ech:       { d: '#858331', m: 'thit', rough: 0.3, n: '#6f8f6a' },
  echBung:   { d: '#dfcc8c', m: 'thit', rough: 0.35, thin: 0.2, n: '#cfd8b8' },
  ca:        { d: '#42667d', m: 'vay', rough: 0.26, n: '#2c5560' },
  caBung:    { d: '#cbcfbb', m: 'vay', rough: 0.28, n: '#c9d2be' },
  nuoc:      { d: '#3f8999', m: 'gom', rough: 0.12, n: '#1f6a72', en: 0.08 },
  bot:       { d: '#f2f0e6', m: 'vai', rough: 0.7, thin: 0.4, n: '#e9ecdc' },
  // living things
  toc:       { d: '#1e1916', m: 'rom', rough: 0.5, n: '#1a0e0a' },
  trang:     { d: '#ece4d2', m: 'vai', rough: 0.8, n: '#efe6cf' },
  trau:      { d: '#504944', m: 'thit', rough: 0.7, n: '#3b302b' },
  // the citadel, the invaders and their dead (src/loa)
  lim:       { d: '#4a2417', m: 'go', rough: 0.6, n: '#2a1008' },
  daOng:     { d: '#a4532f', m: 'da', rough: 0.95, n: '#5b2412' },
  datNen:    { d: '#a67a4c', m: 'dat', rough: 0.96, n: '#4a2a14' },
  lam:       { d: '#2b4f8c', m: 'vai', rough: 0.8, n: '#1a3566' },
  lamSam:    { d: '#1b2f57', m: 'vai', rough: 0.8, n: '#101e3c' },
  thep:      { d: '#8c939b', m: 'kim', rough: 0.32, metal: 1, n: '#9aa6b2' },
  dai:       { d: '#5a3a26', m: 'thit', rough: 0.7, n: '#2f1a10' },
  tham:      { d: '#5c1f3a', m: 'vai', rough: 0.8, n: '#3b1024' },
  xacThit:   { d: '#8fa08a', m: 'thit', rough: 0.6, n: '#7f9a86' },
  xacVai:    { d: '#4c5650', m: 'vai', rough: 0.95, n: '#2c3a36' },
  xanhLa:    { d: '#2f7a4c', m: 'vai', rough: 0.8, n: '#1c5334' },
  tim:       { d: '#6b4a8c', m: 'vai', rough: 0.8, n: '#46306a' },
  // beasts of the country: fur, and the hide of the crocodile
  longXam:   { d: '#837c72', m: 'rom', rough: 0.85, n: '#5a5f66' },
  longSam:   { d: '#453f3a', m: 'rom', rough: 0.85, n: '#262a30' },
  longNau:   { d: '#5a4330', m: 'rom', rough: 0.9, n: '#33241a' },
  longCam:   { d: '#c8752c', m: 'rom', rough: 0.8, n: '#a0541c' },
  longTrang: { d: '#e2d5b8', m: 'rom', rough: 0.85, n: '#cfc3a6' },
  sauVo:     { d: '#5f6a3c', m: 'vay', rough: 0.5, n: '#3d4a34' },
  sauSam:    { d: '#424a2c', m: 'vay', rough: 0.55, n: '#262f20' },
  // light
  mat:       { d: '#d8321f', m: 'gom', rough: 0.2, n: '#ff4a2a', ed: 0.35, en: 1 },
  matXanh:   { d: '#2fae9b', m: 'gom', rough: 0.2, n: '#7dffe0', ed: 0.35, en: 1 },
  lua:       { d: '#ff7a18', m: 'gom', rough: 0.6, fire: 1, n: '#ffa63a', ed: 0.6, en: 1 },
  den:       { d: '#ffc163', m: 'vai', rough: 0.7, n: '#ffd27a', ed: 0.3, en: 1 },
  linh:      { d: '#48b8a6', m: 'gom', rough: 0.3, n: '#6ff0d4', ed: 0.5, en: 1 },
} satisfies Record<string, Entry>

export type PalName = keyof typeof PAL
const names = Object.keys(PAL) as PalName[]
export const PAL_COUNT = names.length
/** Palette index by name: `pal.ngoi` is what goes in a vertex. */
export const pal = Object.fromEntries(names.map((n, i) => [n, i])) as Record<PalName, number>

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
export const dayRgb = (n: PalName) => rgb(PAL[n].d).map(v => v / 255) as [number, number, number]
export const nightRgb = (n: PalName) => rgb(PAL[n].n).map(v => v / 255) as [number, number, number]

/** 96 x 3 texture: colour; skin, roughness, metal, thinness; glow by day, glow by night, fire. */
export function makePaletteTexture() {
  const W = 96
  if (PAL_COUNT > W) throw new Error('palette is full')
  const data = new Uint8Array(W * 3 * 4)
  names.forEach((name, i) => {
    const e: Entry = PAL[name]
    data.set([...rgb(e.d), 255], i * 4)
    data.set([SKINS.indexOf(e.m) * 16, e.rough * 255, (e.metal ?? 0) * 255, (e.thin ?? 0) * 255], (W + i) * 4)
    data.set([(e.ed ?? 0) * 255, (e.en ?? 0) * 255, (e.fire ?? 0) * 255, 0], (W * 2 + i) * 4)
  })
  const t = new THREE.DataTexture(data, W, 3, THREE.RGBAFormat)
  t.minFilter = t.magFilter = THREE.NearestFilter
  t.needsUpdate = true
  return t
}
