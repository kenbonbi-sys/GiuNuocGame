/** Tiny DOM kit. Everything that runs per frame goes through a cached writer, so an unchanged value costs nothing. */

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: Element | null, html?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html !== undefined) e.innerHTML = html
  parent?.append(e)
  return e
}

const NS = 'http://www.w3.org/2000/svg'
export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element | null): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag)
  for (const k in attrs) e.setAttribute(k, String(attrs[k]))
  parent?.append(e)
  return e
}

/** Writes text only when it changes. */
export const text = (n: Node) => {
  let last: string | number | null = null
  return (v: string | number) => { if (v !== last) { last = v; n.textContent = String(v) } }
}
/** Toggles a class only when it changes. */
export const flag = (n: Element, cls: string) => {
  let last: boolean | null = null
  return (v: boolean) => { if (v !== last) { last = v; n.classList.toggle(cls, v) } }
}
/** Sets a numeric custom property, rounded to `step`, only when the rounded value changes. */
export const cssNum = (n: HTMLElement | SVGElement, name: string, step = 0.01, unit = '') => {
  let last = NaN
  return (v: number) => {
    const q = Math.round(v / step)
    if (q !== last) { last = q; n.style.setProperty(name, +(q * step).toFixed(4) + unit) }
  }
}
/** Sets an attribute only when the string changes. */
export const attr = (n: Element, name: string) => {
  let last: string | null = null
  return (v: string) => { if (v !== last) { last = v; n.setAttribute(name, v) } }
}

/** Plays a one-shot CSS animation class again even if it is still on. */
export function replay(n: HTMLElement | SVGElement, cls: string) {
  n.classList.remove(cls)
  for (const a of n.getAnimations?.({ subtree: true }) ?? []) if ((a as CSSAnimation).animationName) a.cancel()
  requestAnimationFrame(() => n.classList.add(cls))
}

/** A button for the game view: it never takes keyboard focus, so Space and Enter stay with the game. */
export function press(cls: string, parent: Element | null, label: string, f: (e: PointerEvent) => void) {
  const b = el('button', cls, parent)
  b.type = 'button'
  b.tabIndex = -1
  b.setAttribute('aria-label', label)
  b.addEventListener('pointerdown', e => e.preventDefault())
  b.addEventListener('click', e => { f(e as PointerEvent); b.blur() })
  return b
}

const still = matchMedia('(prefers-reduced-motion: reduce)')
export const calm = () => still.matches
