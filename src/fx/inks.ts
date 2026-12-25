/**
 * Colours of the effects. Each is four tones (edge, body, second tone, hottest tone) given twice, by day and by
 * night. Tones are palette names, so an effect always matches the thing it comes from. A number after a night tone
 * pushes it above 1.0, which is what makes it glow; fire and light glow by day too, in their night tones (sprites.ts).
 * Nothing has a black line round it: an edge named 'muc' becomes a darker shade of the body.
 */
import * as THREE from 'three'
import { dayRgb, nightRgb, type PalName } from '../render/palette.ts'

type Tone = PalName | [PalName, number]
interface Ink {
  /** line, body, tone, hot */
  d: [Tone, Tone, Tone, Tone]
  n: [Tone, Tone, Tone, Tone]
  /** opacity by day, by night (default 1) */
  a?: [number, number]
  /** 0..1 how much the night colours flicker like something burning */
  live?: number
}

const INKS = {
  // ---- friendly light: gold, son, orange
  vang:    { d: ['muc', 'vang', 'lua', 'giay'], n: ['ngoiSam', ['lua', 1.3], ['den', 1.5], ['trang', 2.4]] },
  /** gold with son in it, for heavier blows */
  son:     { d: ['muc', 'son', 'vang', 'giay'], n: ['ngoiSam', ['mat', 1.15], ['lua', 1.6], ['den', 2.4]] },
  /** the three flat layers of a large flame, printed back to front */
  luaNgoai: { d: ['sonSam', 'son', 'son', 'son'], n: ['ngoiSam', ['son', 1.05], ['son', 1.05], ['son', 1.05]], live: 0.2 },
  luaGiua: { d: ['son', 'lua', 'lua', 'lua'], n: [['mat', 1.1], ['lua', 1.25], ['lua', 1.25], ['lua', 1.25]], live: 0.2 },
  luaTrong: { d: ['lua', 'den', 'giay', 'giay'], n: [['lua', 1.6], ['den', 1.7], ['trang', 2.2], ['trang', 2.4]], live: 0.2 },
  /** a small flame in one print */
  lua:     { d: ['muc', 'son', 'lua', 'den'], n: ['ngoiSam', ['son', 1.3], ['lua', 1.6], ['den', 2.3]], live: 0.3 },
  tan:     { d: ['sonSam', 'son', 'lua', 'vang'], n: [['son', 0.8], ['lua', 1.9], ['den', 2.2], ['trang', 2.6]], live: 0.75 },
  dongNong: { d: ['muc', 'dong', 'vang', 'giay'], n: ['datSam', 'dong', ['lua', 1.2], ['den', 1.8]] },
  // ---- hostile light: jade, eggshell, blood
  hoLua:   { d: ['cham', 'matXanh', 'linh', 'bot'], n: ['maSam', ['linh', 0.72], ['matXanh', 1.25], ['bot', 2.1]], live: 0.35 },
  ngoc:    { d: ['cham', 'nuoc', 'chamNhat', 'bot'], n: ['cuaSam', ['maSam', 1.1], ['matXanh', 1.05], ['bot', 1.7]] },
  mau:     { d: ['muc', 'sonSam', 'son', 'giay'], n: ['ngoiSam', ['mat', 1.2], ['mat', 1.7], ['trang', 2]] },
  bac:     { d: ['cham', 'chamNhat', 'ma', 'bot'], n: ['maSam', 'ma', ['bot', 1.15], ['bot', 1.6]] },
  // ---- water
  nuoc:    { d: ['cham', 'nuoc', 'chamNhat', 'bot'], n: ['chamNhat', 'nuoc', ['chamNhat', 1.5], ['bot', 1.15]] },
  bot:     { d: ['chamNhat', 'bot', 'chamNhat', 'trang'], n: ['nuoc', 'bot', 'maSam', 'trang'] },
  /** carved white strokes on the sea: a line that is all one tone */
  net:     { d: ['bot', 'bot', 'bot', 'bot'], n: ['bot', 'bot', 'bot', 'bot'], a: [0.9, 0.85] },
  // ---- smoke and dust
  khoi:    { d: ['daSam', 'vai', 'da', 'giay'], n: ['romSam', 'goSam', 'datSam', 'go'], a: [0.94, 0.9] },
  khoiDen: { d: ['muc', 'da', 'daSam', 'giay'], n: ['dong', 'muc', 'goSam', 'go'], a: [0.95, 0.92] },
  bui:     { d: ['datSam', 'dat', 'datSam', 'giay'], n: ['romSam', 'datSam', 'datDam', 'go'], a: [0.95, 0.9] },
  // ---- matter
  da:      { d: ['muc', 'daSam', 'da', 'giay'], n: ['romSam', 'daSam', 'da', 'sat'] },
  dat:     { d: ['muc', 'datDam', 'datSam', 'dat'], n: ['romSam', 'datDam', 'datSam', 'phuSa'] },
  /** iron ball, still hot from the barrel */
  sat:     { d: ['muc', 'sat', 'muc', 'giay'], n: [['lua', 1.5], 'sat', 'muc', ['den', 1.5]] },
  go:      { d: ['muc', 'goSam', 'go', 'rom'], n: ['romSam', 'goSam', 'go', 'rom'] },
  tre:     { d: ['muc', 'tre', 'treNon', 'treNon'], n: ['goSam', 'tre', 'treNon', 'vang'] },
  la:      { d: ['muc', 'laSam', 'la', 'treNon'], n: ['treNon', 'laSam', 'la', 'treNon'] },
  rom:     { d: ['goSam', 'romSam', 'rom', 'vang'], n: ['goSam', 'romSam', 'rom', 'vang'] },
  ngoi:    { d: ['muc', 'ngoi', 'ngoiSam', 'son'], n: ['romSam', 'ngoi', 'ngoiSam', 'son'] },
  lua1:    { d: ['muc', 'luaChin', 'vang', 'giay'], n: ['datSam', 'luaChin', ['vang', 1.2], ['den', 1.5]] },
  // ---- what the water folk are made of
  tom:     { d: ['muc', 'tomVo', 'tomSam', 'giay'], n: ['tomSam', 'tomVo', 'caoSam', 'trang'] },
  cua:     { d: ['muc', 'cuaVo', 'cuaSam', 'tomVo'], n: ['cuaSam', 'cuaVo', 'tomVo', 'trang'] },
  ech:     { d: ['muc', 'ech', 'echBung', 'giay'], n: ['cuaSam', 'ech', 'echBung', 'trang'] },
  ma:      { d: ['maSam', 'ma', 'maSam', 'bot'], n: ['maSam', ['ma', 1.05], 'maSam', ['bot', 1.3]], a: [0.92, 0.9] },
  vay:     { d: ['muc', 'vay', 'vaySam', 'caBung'], n: ['vaySam', 'vay', 'vaySam', 'caBung'] },
  long:    { d: ['muc', 'caoLong', 'caoSam', 'giay'], n: ['caoSam', 'caoLong', 'caoSam', ['matXanh', 1.1]] },
  moc:     { d: ['muc', 'mocSam', 'moc', 'treNon'], n: ['chamNhat', 'mocSam', 'moc', 'matXanh'] },
  ca:      { d: ['muc', 'ca', 'caBung', 'giay'], n: ['chamNhat', 'ca', 'caBung', 'trang'] },
  // ---- living air
  hoa:     { d: ['ngoi', 'sen', 'hoa', 'giay'], n: ['ngoiSam', 'sen', 'hoa', 'sen'] },
  canhTrang: { d: ['daSam', 'trang', 'sen', 'giay'], n: ['romSam', 'trang', 'sen', 'trang'] },
  /** drum birds: engraved red-brown on paper, gold leaf on lacquer */
  lac:     { d: ['goSam', 'datDam', 'giay', 'giay'], n: ['datSam', ['vang', 1.12], 'datSam', 'trang'] },
  co:      { d: ['muc', 'trang', 'chamNhat', 'lua'], n: ['romSam', 'trang', 'maSam', 'lua'] },
  chuon:   { d: ['muc', 'son', 'giay', 'giay'], n: ['ngoiSam', 'son', 'trang', 'trang'] },
  dom:     { d: ['vang', 'vang', 'giay', 'giay'], n: [['treNon', 1.1], ['den', 1.5], ['den', 2.2], ['trang', 2.8]], live: 0.4 },
  /** the marker of the tutorial: red, gold and white, the same bold toy by day and by night */
  cau:     { d: ['muc', 'son', 'vang', 'trang'], n: ['goSam', ['son', 1.15], ['vang', 1.1], ['trang', 1.12]] },
  /** paper with a flame behind it */
  den:     { d: ['ngoiSam', 'son', 'lua', 'den'], n: ['ngoiSam', ['son', 1.05], ['lua', 1.45], ['den', 2.2]], live: 0.18 },
  /** breath on the water: barely there, without a key line */
  suong:   { d: ['bot', 'bot', 'chamNhat', 'trang'], n: ['maSam', 'maSam', 'chamNhat', 'ma'], a: [0.42, 0.2] },
  may:     { d: ['chamNhat', 'bot', 'chamNhat', 'trang'], n: ['maSam', 'chamNhat', 'maSam', 'ma'], a: [0.8, 0.62] },
  long2:   { d: ['muc', 'trang', 'vang', 'giay'], n: ['datSam', ['vang', 1.05], 'son', 'trang'] },
} satisfies Record<string, Ink>

export type InkName = keyof typeof INKS
export const INK = Object.fromEntries(Object.keys(INKS).map((k, i) => [k, i])) as Record<InkName, number>

let tex: THREE.DataTexture | null = null
/** 8 x n, float: four day tones, four night tones. Alpha holds opacity (texel 0 day, 4 night) and `live` (texel 5). */
export function inkTexture() {
  if (tex) return tex
  const list = Object.values(INKS) as Ink[], data = new Float32Array(8 * list.length * 4)
  list.forEach((k, j) => {
    const put = (i: number, t: Tone, of: (n: PalName) => [number, number, number], a = 1) => {
      const [name, p] = typeof t === 'string' ? [t, 1] as const : t
      const c = of(name)
      data.set([c[0] * p, c[1] * p, c[2] * p, a], (j * 8 + i) * 4)
    }
    k.d.forEach((t, i) => put(i, i || t !== 'muc' ? t : [k.d[1] as PalName, 0.5], dayRgb, i ? 1 : k.a?.[0]))
    k.n.forEach((t, i) => put(4 + i, t, nightRgb, i === 0 ? k.a?.[1] : i === 1 ? k.live ?? 0 : 1))
  })
  tex = new THREE.DataTexture(data, 8, list.length, THREE.RGBAFormat, THREE.FloatType)
  tex.needsUpdate = true
  return tex
}
