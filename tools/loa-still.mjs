// The still pictures that stand in for the title of Loa Thành while the game gets ready. Run it again when the title has changed.
//   node tools/loa-still.mjs [http://localhost:3000/loa.html]      writes src/loa/ui/canh-rong.webp and canh-doc.webp
import puppeteer from 'puppeteer-core'
import { writeFileSync } from 'node:fs'
const url = process.argv[2] ?? 'http://localhost:3000/loa.html'
await Promise.all([['rong', 1600, 900, 74], ['doc', 480, 1040, 76]].map(async ([name, width, height, quality]) => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
  try {
    const p = await b.newPage(); p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)))
    await p.setViewport({ width, height }); await p.goto(url); await p.waitForFunction('window.__ready', { timeout: 60000 })
    await p.addStyleTag({ content: '#ui, #boot, #canh { display: none !important }' })
    await p.evaluate("loa.settings.quality = 'cao'; loa.applySettings()"); await new Promise(r => setTimeout(r, 1500))
    // the very first moment of it
    await p.evaluate('loa.view.begin(); new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
    const v = await p.screenshot({ type: 'webp', quality }); writeFileSync(`src/loa/ui/canh-${name}.webp`, v); console.log(name, Math.round(v.length / 1024), 'KB')
  } finally { await b.close() }
}))
