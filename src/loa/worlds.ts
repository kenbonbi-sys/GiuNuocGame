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
  /** where it lies on the network: its number there, the save ours follows from, whether ours has gone on since, the code others get in by; what lies here has been sent as number `sent` in the turn `term`, and no answer has come yet */
  net?: { id: string; base: number; dirty: boolean; code?: string; sent?: number; term?: number }
  /** only in the list, from the network: somebody else is in it now, how many may enter, whether it is ours to take away, its code, that it does not lie here yet */
  busy?: boolean; men?: number; mine?: boolean; code?: string; away?: boolean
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

/** where things are kept in a browser; a test has one of its own for every machine */
export type Drawer = typeof store
export class HomeShelf implements WorldStore {
  private drawer: Drawer
  constructor(drawer: Drawer = store) { this.drawer = drawer }
  private read() { return (this.drawer.get<WorldInfo[]>('the-gioi') ?? []).filter(q => q && typeof q.id === 'string') }
  async list() { return this.read().sort((a, b) => b.at - a.at) }
  async load(id: string) { return this.drawer.get<string>('tg-' + id) }
  async save(info: WorldInfo, text: string) {
    this.drawer.set('tg-' + info.id, text)
    // a full shelf says nothing, so one looks whether it is there
    if (!this.drawer.deaf && this.drawer.get<string>('tg-' + info.id)?.length !== text.length) return false
    const all = this.read(), i = all.findIndex(q => q.id === info.id)
    if (i < 0) all.push(info); else all[i] = info
    this.drawer.set('the-gioi', all)
    return true
  }
  /** what is written on it, not what is in it */
  note(info: WorldInfo) { const all = this.read(), i = all.findIndex(q => q.id === info.id); if (i >= 0) { all[i] = info; this.drawer.set('the-gioi', all) } }
  async drop(id: string) { this.drawer.drop('tg-' + id); this.drawer.set('the-gioi', this.read().filter(q => q.id !== id)) }
}
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), v => v.toString(36).padStart(2, '0')).join('').slice(0, 12)
/** names to begin with, the next one nobody has used */
const NAMES = ['Âu Lạc', 'Vạn Xuân', 'Đại Cồ Việt', 'Đại La', 'Mê Linh', 'Phong Châu', 'Hoa Lư', 'Thăng Long', 'Lam Sơn', 'Phú Xuân']
export const freeName = (all: readonly WorldInfo[]) => NAMES.find(n => !all.some(q => q.name === n)) ?? `Thế giới ${all.length + 1}`
