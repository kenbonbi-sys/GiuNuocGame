/**
 * Every screen that is not play: the title, pause and settings, how to play (menus.ts), the skill tree (tree.ts), the
 * generals (generals.ts), defeat and victory. This file puts them on the page, opens one at a time, and hands the keys round.
 *
 *   const s = makeScreens(kit); root.append(s.el)
 *   s.screen(x) whenever host.show(x) was called, s.update(dt) every frame, s.on(e) for every event
 *   s.key(e) for every keydown: true when the key was used, and then nobody else should have it
 */
import '../../ui/base.css'
import './screens.css'
import type { Ev, HeroId, Screen, UiPart } from '../core/types.ts'
import { layBands } from '../../ui/bands.ts'
import { el } from '../../ui/dom.ts'
import { wordShop } from '../../ui/words.ts'
import { Chart } from './chart.ts'
import { Generals } from './generals.ts'
import type { LKit } from './kit.ts'
import { Menus } from './menus.ts'
import { SkillTree, strikeMedals } from './tree.ts'

export { SIGNS, sign, skillSign } from './tree.ts'
export { COIN, wishText } from './generals.ts'

export type Screens = UiPart & { el: HTMLElement; chart: Chart; key(e: KeyboardEvent): boolean; /** show the generals, this one first */ general(id: HeroId): void; /** the page about playing together */ friend(): void; warm(): void }

export function makeScreens(kit: LKit): Screens {
  const { host } = kit, box = el('div', 'mh')
  let now: Screen = 'choi', from: Screen = 'choi', since = 0, form = '', w = 0, first: HeroId | null = null
  // back to the page this one was opened from; how to play can lie over the title and over the pause
  const back = () => { kit.tap('dong'); host.show(from) }
  const menus = new Menus(kit, box, back), tree = new SkillTree(kit, back), men = new Generals(kit, back), chart = new Chart(kit, back)
  box.append(tree.el, men.el, chart.el)
  tree.el.hidden = men.el.hidden = chart.el.hidden = true

  const fit = () => {
    if (kit.form !== form) { if (form) box.classList.remove(form); form = kit.form; box.classList.add(form) }
    w = kit.w
    // the design is 1440 wide; narrower windows close up, and below that the generals turn pages
    const wide = kit.form === 'rong' ? kit.w / kit.u : 1440
    box.classList.toggle('hep', wide < 1250); box.classList.toggle('cot', wide < 1000)
    box.classList.toggle('tay', kit.touch)
    menus.resize()
  }
  // the medallions take a moment to dry, so they are struck while nobody needs them
  const warm = () => { strikeMedals(kit.root); if (!document.getElementById('gn-dao')) wordShop(kit.root)(); if (!kit.root.style.getPropertyValue('--b-chim')) layBands(kit.root) }

  setTimeout(warm, 2500)

  /** Enter on a button that was reached with Tab or the arrows. The page may keep the key from the browser, so it is pressed here. */
  const push = (e: KeyboardEvent) => {
    const at = document.activeElement
    if ((e.code !== 'Enter' && e.code !== 'NumpadEnter') || !(at instanceof HTMLButtonElement) || !box.contains(at) || at.classList.contains('mh-mat')) return false
    e.preventDefault()
    if (!e.repeat) at.click()
    return true
  }

  return {
    el: box, chart,
    screen(s) {
      if (s !== now) {
        // whoever opens a page makes the sound of it
        if (s === 'sach') from = now === 'mo' || now === 'dung' ? now : 'choi'
        else if (s === 'cay' || s === 'tuong' || s === 'banDo' || s === 'dung') from = 'choi'
        since = performance.now()
      }
      now = s
      if (s === 'mo') setTimeout(warm, 600)
      else if (s !== 'choi') warm()
      if (s !== 'choi' && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur()
      fit()
      box.classList.toggle('mh-mo-ra', s !== 'choi')
      tree.el.hidden = s !== 'cay'; men.el.hidden = s !== 'tuong'; chart.el.hidden = s !== 'banDo'; chart.screen(s)
      menus.screen(s); tree.screen(s); men.screen(s, first ?? (s === 'tuong' ? host.talking() : null))
      first = null
    },
    update(dt) {
      if (now === 'choi') return
      if (kit.form !== form || kit.w !== w || box.classList.contains('tay') !== kit.touch) fit()
      menus.update(dt); tree.update(dt); men.update(dt); chart.update(dt)
    },
    on(e: Ev) { tree.on(e); men.on(e) },
    key(e) {
      // a key that has just opened this page does not close it again
      if (now === 'choi' || e.timeStamp <= since) return false
      if (e.ctrlKey || e.metaKey || e.altKey) return false
      const esc = e.code === 'Escape'
      if (push(e)) return true
      if (now === 'cay') {
        if (!e.repeat && (esc || e.code === 'KeyK')) { back(); return true }
        return tree.key(e)
      }
      if (now === 'banDo') {
        if (!e.repeat && (esc || e.code === 'KeyM')) { back(); return true }
        return chart.key(e)
      }
      if (now === 'tuong') {
        if (!e.repeat && esc) { if (!men.back()) back(); return true }
        if (!e.repeat && (e.code === 'KeyT' || e.code === 'KeyC')) { back(); return true }
        return men.key(e)
      }
      if (menus.key(e)) return true
      if (now === 'sach' && !e.repeat && (esc || e.code === 'Enter')) { back(); return true }
      if (now === 'dung' && !e.repeat && (esc || e.code === 'KeyP')) { kit.tap('dong'); host.show('choi'); return true }
      return false
    },
    friend() { menus.showFriend() },
    general(id) { first = id; host.show('tuong') },
    warm,
  }
}
