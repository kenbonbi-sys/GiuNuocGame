/** What the parts of the interface share: the page they live on, pictures, prices and key caps. */
import { RES, type Cost } from '../core/data.ts'
import type { BuildKind, EnemyKind, Res, Stock } from '../core/types.ts'
import { cutOut } from './cutout.ts'
import { el, flag, text } from './dom.ts'
import type { UiHost } from './host.ts'
import { icon } from './icons.ts'
import { cap } from './paint.ts'
import type { Skins } from './skin.ts'

/** wide window, tall phone, low phone */
export type Form = 'rong' | 'doc' | 'thap'

export interface Kit {
  root: HTMLElement
  host: UiHost
  skins: Skins
  pics: Pics
  w: number; h: number
  /** CSS pixels per design pixel */
  u: number
  form: Form
  touch: boolean
}

type Kind = BuildKind | EnemyKind

/** Pictures of buildings and creatures. The host makes them one by one while the title is up; here each is cut out once and handed to whoever asked. */
export class Pics {
  private done = new Map<Kind, string>()
  private wait = new Map<HTMLElement, Kind>()
  private busy = false
  private host: UiHost
  constructor(host: UiHost) { this.host = host }

  put(n: HTMLElement, k: Kind) {
    n.classList.add('anh')
    if (n.dataset.k === k) return
    n.dataset.k = k
    const u = this.done.get(k)
    n.style.backgroundImage = u ?? ''
    if (u) this.wait.delete(n)
    else this.wait.set(n, k)
  }
  /** One pair of scissors: at most one picture at a time. */
  update() {
    if (this.busy || !this.wait.size) return
    for (const k of new Set(this.wait.values())) {
      const src = this.host.portrait(k)
      if (!src) continue
      this.busy = true
      void cutOut(src).then(u => {
        this.busy = false
        this.done.set(k, u)
        for (const [n, w] of this.wait) if (w === k) { n.style.backgroundImage = u; this.wait.delete(n) }
      })
      return
    }
  }
}

/** A row of prices. What is missing from the store turns red. */
export class Price {
  readonly el: HTMLElement
  private cells = {} as Record<Res, { n: HTMLElement; num: (v: string | number) => void; lack: (v: boolean) => void }>
  constructor(parent: Element) {
    this.el = el('span', 'gia', parent)
    for (const r of RES) {
      const n = el('span', 'g', this.el, icon(r))
      this.cells[r] = { n, num: text(el('b', '', n)), lack: flag(n, 'thieu') }
      n.hidden = true
    }
  }
  /** `have` marks what is short; `gain` writes it as something that comes back */
  set(c: Cost, have: Stock | null, gain = false) {
    for (const r of RES) {
      const q = this.cells[r], need = c[r] ?? 0
      if (q.n.hidden !== !need) q.n.hidden = !need
      if (!need) continue
      q.num(gain ? '+' + need : need)
      q.lack(!!have && have[r] < need)
    }
  }
}

/** A key as it stands on the keyboard. Not shown on touch screens. */
export function keycap(kit: Kit, parent: Element, label: string, cls = '') {
  const n = el('kbd', `cap ${cls}`, parent), t = el('span', '', n, label)
  kit.skins.add(n, cap)
  return { n, set: text(t) }
}

export const lack = (have: Stock, c: Cost) => RES.filter(r => have[r] < (c[r] ?? 0)).map(r => ({ r, n: (c[r] ?? 0) - Math.floor(have[r]) }))
