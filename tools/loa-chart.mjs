// The chart and the homelands in pictures: the chart at first and after some travels, near and far, on a telephone; two hearths, a post.
//   node tools/loa-chart.mjs [url] [out folder]
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const [url = 'http://localhost:3000/loa.html', out = '.shots/loa/bando'] = process.argv.slice(2), wait = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(out, { recursive: true })
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
let bad = 0; const ok = (n, v, m = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, m) }
try {
  const page = async (w, h, phone) => {
    const p = await b.newPage(); await p.setViewport({ width: w, height: h, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 })
    p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack).slice(0, 700)) }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; console.log(`[${m.type()}]`, m.text().slice(0, 400)) } })
    await p.goto(url + (url.includes('3000') ? '?shader' : '')); await p.waitForFunction('window.__ready', { timeout: 60000 })
    await p.evaluate(() => { loa.startAt(3); loa.s.left = Infinity }); await wait(700); return p
  }
  // along a way, as if he had walked it
  const walk = (p, to) => p.evaluate(to => { const { w, s } = loa.sim, me = s.self; let x = me.x, z = me.z; for (const [a, b] of to) { const n = Math.ceil(Math.hypot(a - x, b - z) / 14); for (let i = 1; i <= n; i++) { me.x = x + (a - x) * i / n; me.z = z + (b - z) * i / n; for (let k = 0; k < 8; k++) w.roads.step() } x = a; z = b } w.roam.settle() }, to)
  const p = await page(1440, 810, false), shot = (q, n) => q.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88 })
  await p.keyboard.press('KeyM'); await wait(900); await shot(p, '1-dau')
  ok('M opens the chart', await p.evaluate(() => loa.screen === 'banDo')); await p.keyboard.press('Escape'); await wait(200); ok('and Escape closes it', await p.evaluate(() => loa.screen === 'choi'))
  await walk(p, [[58, 172], [40, 230], [158, 377], [21, 455], [-248, 654], [-121, 793], [-195, 1336], [-121, 793], [21, 455], [216, 133], [264, -11], [505, 150], [350, -300], [-140, -230], [-211, -22]]); await wait(1200); await shot(p, '2-duong-lam')
  await p.keyboard.press('KeyM'); await wait(1500); await shot(p, '3-da-di')
  for (let i = 0; i < 5; i++) await p.keyboard.press('Minus'); await wait(1500); await shot(p, '4-ca-nuoc')
  await p.keyboard.press('Equal'); await wait(700); await p.evaluate(() => loa.show('choi')); await wait(200); await p.keyboard.press('KeyM'); await wait(700)
  // press on Hoa Lư: a slip with a horse, for he stands at a post? no: he has to go home first
  const tap = async name => { const m = await p.evaluate(name => { const c = loa.ui.screens.chart; return c.marks.filter(q => q.name === name).map(q => [q.px, q.py])[0] }, name); if (m) await p.mouse.click(m[0], m[1]); await wait(250); return m }
  await p.evaluate(() => { const c = loa.ui.screens.chart; c.x = 0; c.z = 300; c.k = 0.6 }); await wait(400); await tap('Hoa Lư'); await shot(p, '5-the')
  const words = await p.evaluate(() => [...document.querySelectorAll('.mh-do-the b, .mh-do-the .mh-do-loi span, .mh-do .mh-nut')].filter(n => n.offsetParent).map(n => n.textContent)); console.log(words.join(' | '))
  await p.evaluate(() => [...document.querySelectorAll('.mh-do .mh-nut')].find(n => n.offsetParent && n.textContent === 'Về Cổ Loa').click()); await wait(150); await shot(p, '6-man'); await wait(1600)
  ok('the button brings him home', await p.evaluate(() => Math.hypot(loa.s.self.x, loa.s.self.z) < 30 && loa.screen === 'choi'))
  await p.keyboard.press('KeyM'); await wait(400); await p.evaluate(() => { const c = loa.ui.screens.chart; c.x = 0; c.z = 300; c.k = 0.6 }); await wait(300); await tap('Đinh Bộ Lĩnh'); await shot(p, '7-the-tuong')
  await p.evaluate(() => [...document.querySelectorAll('.mh-do-the .mh-nut')].find(n => n.offsetParent && n.textContent === 'Phi ngựa tới')?.click()); await wait(2200); await shot(p, '8-hoa-lu')
  ok('and the horse to Hoa Lư', await p.evaluate(() => loa.s.self.z > 380), await p.evaluate(() => [loa.s.self.x | 0, loa.s.self.z | 0].join())); await p.close()
  const q = await page(390, 844, true); await walk(q, [[58, 172], [21, 455], [264, -11], [0, 20]]); await q.evaluate(() => loa.show('banDo')); await wait(1200); await shot(q, '9-doc'); await q.evaluate(() => { const c = loa.ui.screens.chart, m = c.marks.find(q => q.name === 'Hoa Lư') ?? c.marks[0]; c.choose(m) }); await wait(300); await shot(q, '10-doc-the')
} finally { await b.close() }
console.log(bad ? `${bad} bad` : 'all good')
