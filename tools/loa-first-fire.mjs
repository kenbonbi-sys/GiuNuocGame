// The place of the first fire: pale before it is lit, with what it needs written over it. Pictures, and that it all goes away once it burns.
//   node tools/loa-first-fire.mjs [url] [out folder]
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const [url = 'http://localhost:3000/loa.html', out = '.shots/loa/bep'] = process.argv.slice(2); mkdirSync(out, { recursive: true })
let bad = 0; const ok = (n, v, m = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, m) }, sleep = ms => new Promise(r => setTimeout(r, ms))
await Promise.all([['rong', 1280, 720, false], ['doc', 390, 844, true]].map(async ([k, w, h, touch]) => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
  try {
    const p = await b.newPage(); await p.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1 })
    p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack).slice(0, 400)) }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; console.log(`[${m.type()}]`, m.text().slice(0, 300)) } })
    await p.goto(url); await p.waitForFunction('window.__ready', { timeout: 60000 })
    const shot = n => p.screenshot({ path: `${out}/${k}-${n}.jpg`, type: 'jpeg', quality: 88 }), slip = () => p.evaluate(`(() => { const e = document.querySelector('.l-bep'); return e && e.classList.contains('hien') ? [e.querySelector('b').textContent, ...[...e.querySelectorAll('.l-bep-mot')].map(q => q.textContent.trim())].join(' ') : '' })()`)
    await p.evaluate('loa.startAt(1)'); await sleep(2500); await shot('1-dau'); ok(k + ': says what it needs from the start', (await slip()) === 'Bếp lửa 0/6 0/4', await slip())
    await p.evaluate('Object.assign(loa.s.stock, { go: 6, da: 1 })'); await sleep(400); await shot('2-dang'); ok(k + ': counts what he has', (await slip()) === 'Bếp lửa 6/6 1/4', await slip())
    await p.evaluate('loa.s.stock.da = 5; loa.s.self.x = 3; loa.s.self.z = 4'); await sleep(900); await shot('3-du'); ok(k + ': never more than it needs', (await slip()) === 'Bếp lửa 6/6 4/4', await slip())
    await p.evaluate('loa.use()'); await sleep(1600); await shot('4-chay'); ok(k + ': then the axe', (await slip()) === 'Rìu đá 0/4 1/3', await slip())
    ok(k + ': no line of words over the foot of the page', await p.evaluate(`document.querySelector('.l-mach').hidden`))
    await p.evaluate(`Object.assign(loa.s.stock, { go: 9, da: 9 }); loa.sim.craft('dungCu')`); await sleep(1400); ok(k + ': then the crossbow', (await slip()).startsWith('Nỏ 0/'), await slip()); await sleep(2500); await shot('6-no')
    await p.evaluate(`loa.s.self.x = 40; loa.s.self.z = 30`); await sleep(1500); await shot('7-xa'); ok(k + ': still in sight from afar', await p.evaluate(`(() => { const r = document.querySelector('.l-bep').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight })()`))
  } finally { await b.close() }
}))
console.log(bad ? `${bad} bad` : 'all good')
