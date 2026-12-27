/**
 * The worlds somebody has made: a list, and the text of each. Everything is asked for with a promise, so that the shelf may
 * stand anywhere; this one stands in the browser. `sim` and `ui` know nothing of where it is.
 */
import type { Preset } from './core/life.ts'
import { store } from './store.ts'

export interface WorldInfo {
  id: string; name: string; preset: Preset
  /** as it stood when it was last put away: level of the fire, day, hours lived in it; when that was, ms */
  fire: number; day: number; hours: number; at: number
}
export interface WorldStore {
  list(): Promise<WorldInfo[]>
  load(id: string): Promise<string | null>
  /** puts it away, or puts it in for the first time */
  save(info: WorldInfo, text: string): Promise<boolean>
  drop(id: string): Promise<void>
}
/** a browser gives a page some five million letters; a world takes a hundred and fifty thousand */
export const MOST_WORLDS = 12

export class HomeShelf implements WorldStore {
  private read() { return (store.get<WorldInfo[]>('the-gioi') ?? []).filter(q => q && typeof q.id === 'string') }
  async list() { return this.read().sort((a, b) => b.at - a.at) }
  async load(id: string) { return store.get<string>('tg-' + id) }
  async save(info: WorldInfo, text: string) {
    store.set('tg-' + info.id, text)
    // a full shelf says nothing, so one looks whether it is there
    if (!store.deaf && store.get<string>('tg-' + info.id)?.length !== text.length) return false
    const all = this.read(), i = all.findIndex(q => q.id === info.id)
    if (i < 0) all.push(info); else all[i] = info
    store.set('the-gioi', all)
    return true
  }
  async drop(id: string) { store.drop('tg-' + id); store.set('the-gioi', this.read().filter(q => q.id !== id)) }
}
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), v => v.toString(36).padStart(2, '0')).join('').slice(0, 12)
/** names to begin with, the next one nobody has used */
const NAMES = ['Âu Lạc', 'Vạn Xuân', 'Đại Cồ Việt', 'Đại La', 'Mê Linh', 'Phong Châu', 'Hoa Lư', 'Thăng Long', 'Lam Sơn', 'Phú Xuân']
export const freeName = (all: readonly WorldInfo[]) => NAMES.find(n => !all.some(q => q.name === n)) ?? `Thế giới ${all.length + 1}`
