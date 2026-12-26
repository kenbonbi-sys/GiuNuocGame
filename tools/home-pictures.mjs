// Photographs both games and their names for the page where one is chosen (home.html). Run it again when a title screen has changed.
//   node tools/home-pictures.mjs [http://localhost:3000]      writes src/home/*.webp (needs npm run dev)
import puppeteer from 'puppeteer-core'
import { writeFileSync } from 'node:fs'

const base = process.argv[2] ?? 'http://localhost:3000'
await Promise.all([['giu-nuoc', '/index.html', '.logo'], ['loa-thanh', '/loa.html', '.mh-mo canvas']].map(async ([name, path, logo]) => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
  try {
    const p = await b.newPage(), wait = ms => new Promise(r => setTimeout(r, ms))
    p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)))
    await p.setViewport({ width: 1440, height: 810 }); await p.goto(base + path); await p.waitForFunction('window.__ready', { timeout: 60000 }); await wait(2500)
    // the name, cut close
    const cut = await p.evaluate(sel => {
      const c = document.querySelector(sel), g = c.getContext('2d'), { width: w, height: h } = c, d = g.getImageData(0, 0, w, h).data
      let x0 = w, y0 = h, x1 = 0, y1 = 0
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
      const k = Math.min(1, 1000 / (x1 - x0 + 1)), o = document.createElement('canvas'); o.width = Math.round((x1 - x0 + 1) * k); o.height = Math.round((y1 - y0 + 1) * k)
      const q = o.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, o.width, o.height)
      return o.toDataURL('image/webp', 0.9)
    }, logo)
    // the world without the interface; a square serves a wide screen and a tall one
    await p.addStyleTag({ content: '#ui{visibility:hidden!important}' }); await p.setViewport({ width: 1100, height: 1100 }); await wait(5000)
    const view = await p.screenshot({ type: 'webp', quality: 82 }), name_ = Buffer.from(cut.split(',')[1], 'base64')
    writeFileSync(`src/home/${name}.webp`, view); writeFileSync(`src/home/${name}-ten.webp`, name_)
    console.log(name, Math.round(view.length / 1024), 'KB, name', Math.round(name_.length / 1024), 'KB')
  } finally { await b.close() }
}))
