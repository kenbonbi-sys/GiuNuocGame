/**
 * Before the first morning: Nam quốc sơn hà, the poem said to have been read aloud by the river at night to an army
 * about to fight. The film behind it is src/game/film.ts; the words stand small in the lower left corner, each line
 * uncovered as it is spoken.
 */
import poem from '../audio/rec/poem.json'
import { clamp } from '../core/math.ts'
import { cssNum, el, flag } from './dom.ts'
import type { Kit } from './kit.ts'
import { seal } from './paint.ts'

const TEXT = [
  ['Nam quốc sơn hà Nam đế cư', 'Tuyệt nhiên định phận tại thiên thư', 'Như hà nghịch lỗ lai xâm phạm', 'Nhữ đẳng hành khan thủ bại hư'],
  ['Sông núi nước Nam vua Nam ở', 'Rành rành định phận tại sách trời', 'Cớ sao lũ giặc sang xâm phạm', 'Chúng bay sẽ bị đánh tơi bời'],
]
/** seconds from the first note to the first morning */
export const POEM_END = poem.hit + 4.4

export class Poem {
  readonly el: HTMLElement
  private last: HTMLCanvasElement
  private flash: HTMLElement
  private veil: HTMLElement
  private sheets: { on: (v: boolean) => void; lines: ((v: number) => void)[] }[]

  constructor(kit: Kit, skip: () => void) {
    this.el = el('section', 'tho')
    this.el.hidden = true
    this.last = el('canvas', 'tho-chong', this.el)
    this.flash = el('div', 'tho-chop', this.el)
    this.veil = el('div', 'tho-man', this.el)
    el('i', 'tho-vach tren-vach', this.el); el('i', 'tho-vach', this.el)
    const both = el('div', 'tho-hai', this.el)
    this.sheets = TEXT.map(four => {
      const n = el('div', 'tho-bai', both)
      return { on: flag(n, 'hien'), lines: four.map(t => cssNum(el('p', 'fd', n, t), '--v', 0.01)) }
    })
    const b = el('button', 'nut-chu fd tho-bo', this.el, '<span>Bỏ qua</span>')
    b.type = 'button'
    kit.skins.add(b, seal({ inset: 4, line: 2 }))
    b.addEventListener('click', () => { b.blur(); skip() })
  }
  /** keep what the game shows right now */
  hold(from: HTMLCanvasElement) {
    const c = this.last
    if (c.width !== from.width || c.height !== from.height) { c.width = from.width; c.height = from.height }
    c.getContext('2d', { alpha: false })!.drawImage(from, 0, 0)
  }
  /** t = seconds into the reading, below zero while it has not begun; how much of the last scene still shows, and the flash */
  update(t: number, mix = 0, flash = 0) {
    this.last.style.opacity = mix.toFixed(3); this.last.style.display = mix > 0.002 ? '' : 'none'
    this.flash.style.opacity = flash.toFixed(3)
    // out of the dark at the first note, and into the light at the end
    this.veil.style.opacity = String(Math.max(1 - clamp((t - 0.1) / 0.9), clamp((t - POEM_END + 0.7) / 0.6)))
    this.veil.classList.toggle('sang', t > 5)
    const second = t > poem.lines[4][0] - 0.55
    this.sheets[0].on(!second); this.sheets[1].on(second)
    poem.lines.forEach(([a, b], i) => this.sheets[i >> 2].lines[i & 3](clamp((t - a + 0.1) / (b - a))))
  }
}
