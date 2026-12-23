/** The engraved bands of the drums as CSS masks: --b-chim (birds), --b-rang (saw teeth), --b-vong (ringed dots), --b-xoan (running scrolls). */
import { BAND_ASPECT, bandAtlas } from '../render/motif.ts'
import { canvas, ctx, toUrl } from './paint.ts'

const ROWS: Record<string, number> = { '--b-chim': 0, '--b-vong': 4, '--b-rang': 5, '--b-xoan': 6 }

export function layBands(root: HTMLElement) {
  const h = 64, atlas = bandAtlas(h)
  for (const k in ROWS) {
    const c = canvas(h * BAND_ASPECT, h)
    ctx(c).drawImage(atlas, 0, -ROWS[k] * h)
    void toUrl(c).then(u => root.style.setProperty(k, u))
  }
}
