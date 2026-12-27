/** What the parts of the interface of Loa Thành share. ui/index.ts makes one and keeps its sizes; hud and screens only read it. */
import type { Skins } from '../../ui/skin.ts'
import type { Cost, Host, Res } from '../core/types.ts'

/** wide window, tall phone, low phone */
export type Form = 'rong' | 'doc' | 'thap'
export interface LKit {
  root: HTMLElement
  host: Host
  skins: Skins
  w: number; h: number
  /** CSS pixels per design pixel, also `--u` on the root */
  u: number
  form: Form
  touch: boolean
  /** a sound of the interface */
  tap(kind: 'bam' | 'chon' | 'mo' | 'dong' | 'loi'): void
}

/** Photographs of buildings, generals and foes, taken from the game's own models by tools/loa-pictures.mjs: pics/<kind>.webp */
const FILES = import.meta.glob<string>('./pics/*.webp', { eager: true, query: '?url', import: 'default' })
export const hasPic = (k: string) => `./pics/${k}.webp` in FILES
export const picUrl = (k: string) => FILES[`./pics/${k}.webp`] ?? ''
/** Puts a photograph on an element as its background; without one the element gets the class `khong-anh` and its first letters show. */
export function pic(n: HTMLElement, k: string) {
  if (n.dataset.k === k) return
  n.dataset.k = k
  const f = FILES[`./pics/${k}.webp`]
  n.classList.add('anh'); n.classList.toggle('khong-anh', !f)
  n.style.backgroundImage = f ? `url("${f}")` : ''
}
export type { Cost, Res }
