/** Pictures arrive printed on a square of paper. Here they are cut out along their outline, with a thin margin of paper left on, like a sheet of hand-cut stickers. */
import { TAU } from '../core/math.ts'
import { canvas, ctx, toUrl } from './paint.ts'

const SIZE = 224, MARGIN = 5
/** how unlike the paper a pixel must be to belong to the picture: from the border inward, and anywhere */
const LOOSE = 60, TIGHT = 20

export async function cutOut(src: string) {
  const im = new Image()
  im.src = src.slice(src.indexOf('(') + 1, src.lastIndexOf(')')).replace(/^["']|["']$/g, '')
  await im.decode()
  const S = im.naturalWidth, a = canvas(S, S), g = ctx(a)
  g.drawImage(im, 0, 0)
  const px = g.getImageData(0, 0, S, S), p = px.data, off = new Uint8Array(S * S), line: number[] = []
  const pr = p[0], pg = p[1], pb = p[2]
  const far = (i: number) => Math.abs(p[i * 4] - pr) + Math.abs(p[i * 4 + 1] - pg) + Math.abs(p[i * 4 + 2] - pb)
  const take = (i: number) => { if (!off[i] && far(i) < LOOSE) { off[i] = 1; line.push(i) } }
  for (let i = 0; i < S; i++) { take(i); take(S * (S - 1) + i); take(i * S); take(i * S + S - 1) }
  while (line.length) {
    const i = line.pop()!, x = i % S
    if (x) take(i - 1)
    if (x < S - 1) take(i + 1)
    if (i >= S) take(i - S)
    if (i < S * (S - 1)) take(i + S)
  }
  let x0 = S, y0 = S, x1 = 0, y1 = 0
  for (let i = 0; i < S * S; i++) {
    if (off[i] || far(i) < TIGHT) { p[i * 4 + 3] = 0; continue }
    const x = i % S, y = (i / S) | 0
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  g.putImageData(px, 0, 0)

  // as large as the square allows, standing on its lower edge
  const w = x1 - x0 + 1, h = y1 - y0 + 1, k = (SIZE - MARGIN * 2) / Math.max(w, h), out = canvas(SIZE, SIZE), o = ctx(out)
  const X = (SIZE - w * k) / 2, Y = SIZE - MARGIN - h * k
  o.imageSmoothingQuality = 'high'
  const lay = (dx: number, dy: number) => o.drawImage(a, x0, y0, w, h, X + dx, Y + dy, w * k, h * k)
  for (let i = 0; i < 20; i++) lay(Math.cos((i / 20) * TAU) * MARGIN, Math.sin((i / 20) * TAU) * MARGIN)
  o.globalCompositeOperation = 'source-in'; o.fillStyle = '#f6ead0'; o.fillRect(0, 0, SIZE, SIZE)
  o.globalCompositeOperation = 'source-over'
  lay(0, 0)
  return toUrl(out)
}
