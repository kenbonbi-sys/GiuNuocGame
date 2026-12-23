// Photographs every building and creature for the cards and cuts them out. Run it again when a model has changed.
//   node tools/pictures.mjs [url]      writes src/ui/pics/*.webp (needs npm run dev)
import puppeteer from 'puppeteer-core'
import { mkdirSync, writeFileSync } from 'node:fs'

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
try {
  const p = await browser.newPage(); p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)))
  await p.goto(process.argv[2] ?? 'http://localhost:3000/lab/none.html')
  await p.setContent('<title>pictures</title>')
  const all = await p.evaluate(async () => {
    const [{ Portraits, SITTERS }, { cutOut }, { Horde }, THREE] = await Promise.all(['/src/view/portrait.ts', '/src/ui/cutout.ts', '/src/view/horde.ts', '/src/render/stage.ts'].map(f => import(f)))
    const who = new Portraits(new Horde({ add() {}, remove() {} })), out = []
    for (const k of SITTERS) {
      const url = (await cutOut(who.take(k))).replace(/^url\(["']?|["']?\)$/g, ''), im = new Image(); im.src = url; await im.decode()
      const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0)
      out.push([k, c.toDataURL('image/webp', 0.92)])
    }
    return out
  })
  mkdirSync('src/ui/pics', { recursive: true }); let sum = 0
  for (const [k, u] of all) { const b = Buffer.from(u.split(',')[1], 'base64'); sum += b.length; writeFileSync(`src/ui/pics/${k}.webp`, b) }
  console.log(all.length, 'pictures,', Math.round(sum / 1024), 'KB')
} finally { await browser.close() }
