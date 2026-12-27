// The camp through the page itself: put down by the hand, soldiers ordered by touch, followed into a fight; and how smooth it all is.
//   node tools/loa-camp.mjs [url] [out folder] [phim,tay,dong]      keys, a telephone, crowds; the parts can run side by side, the last best alone
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const [url = 'http://localhost:3000/loa.html', out = '.shots/loa/trai', parts = 'phim,tay,dong'] = process.argv.slice(2), has = k => parts.split(',').includes(k), wait = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(out, { recursive: true })
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
let bad = 0; const ok = (n, v, m = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, m) }
try {
  const page = async (w, h, phone) => {
    const p = await b.newPage(); await p.setViewport({ width: w, height: h, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 })
    p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack).slice(0, 700)) }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; console.log(`[${m.type()}]`, m.text().slice(0, 400)) } })
    await p.goto(url + (url.includes('3000') ? '?shader' : '')); await p.waitForFunction('window.__ready', { timeout: 60000 }); await wait(400)
    await p.evaluate(`loa.startAt(5); loa.s.left = Infinity; for (const r of ['go','tre','rom','da','dong','sat','lua','tien']) loa.s.stock[r] = 110; if (!loa.s.open.includes('binh')) loa.s.open.push('binh')
      window.hold = setInterval(() => { if (loa.s.phase === 'sang') loa.s.left = Infinity; loa.s.self.hp = loa.s.self.maxHp }, 200)
      window.lot = () => { const { w } = loa.sim; for (let r = 10; r < 40; r += 2) for (let a = 0; a < 6.28; a += 0.2) { const x = Math.round(Math.sin(a) * r), z = Math.round(Math.cos(a) * r); if (w.grid.fits('binh', x, z, 0)) return [x, z] } return null }
      window.go = (x, z) => { const h = loa.s.self; h.x = x; h.z = z; loa.sim.w.grid.walk(h, 0.01, 0.01, 0.5); h.y = loa.sim.w.land.y(h.x, h.z) }`)
    await wait(1200)
    return p
  }
  const shot = (p, n) => p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 90 })
  const spot = (p, x, z) => p.evaluate(([x, z]) => { const q = loa.view.project(x, loa.sim.w.land.y(x, z), z); return [q.x, q.y] }, [x, z])
  const middle = async (p, sel, n = 0) => { const e = (await p.$$(sel))[n], q = await e?.boundingBox(); return q ? [q.x + q.width / 2, q.y + q.height / 2] : null }

  if (has('phim')) {
    const p = await page(1280, 720, false), at = await p.evaluate('lot()')
    ok('there is a place for a camp', !!at)
    await p.evaluate(([x, z]) => go(x, z + 9), at); await wait(1200)
    await p.keyboard.press('KeyB'); await wait(500)
    for (let i = 0; i < 4 && !(await middle(p, '.l-the[aria-label^="Trại luyện binh"]:not([hidden])')); i++) { await p.keyboard.press('Tab'); await wait(250) }
    const card = await middle(p, '.l-the[aria-label^="Trại luyện binh"]:not([hidden])'); ok('its card lies in the tray', !!card); await shot(p, '1-the')
    await p.mouse.click(...card); await wait(400); await p.mouse.move(...await spot(p, ...at)); await wait(500); await shot(p, '2-dat'); await p.mouse.down(); await p.mouse.up(); await wait(1500)
    ok('it stands where the hand put it', await p.evaluate(`loa.s.works.some(b => b.kind === 'binh')`)); await p.keyboard.press('Escape'); await wait(200)
    await p.evaluate(() => { const c = loa.s.works.find(b => b.kind === 'binh'); go(c.x, c.z + 5.6) }); await wait(700); await p.keyboard.press('KeyE'); await wait(700)
    ok('E opens its board', await p.evaluate(`!document.querySelector('.l-linh').hidden`)); await shot(p, '3-bang')
    for (let i = 0; i < 3; i++) { await p.mouse.click(...await middle(p, '.l-linh-the:not([hidden])')); await wait(150) }
    ok('three touches, three in the line', await p.evaluate(`loa.s.works.find(b => b.kind === 'binh').q.length`) === 3)
    await p.mouse.click(...await middle(p, '.l-linh-cho:not([hidden])', 2)); await wait(200); ok('a touch on the last takes him out again', await p.evaluate(`loa.s.works.find(b => b.kind === 'binh').q.length`) === 2)
    await wait(8200); ok('the first is ready', await p.evaluate('loa.s.troops.length') === 1); await shot(p, '4-xong'); await p.keyboard.press('Escape')
    await wait(7200); ok('and the second', await p.evaluate('loa.s.troops.length') === 2)
    await p.evaluate(`loa.s.phase = 'giac'; loa.s.left = 99; loa.sim.w.army.spawn('khien', 10, loa.s.self.x - 6, loa.s.self.z + 3, 2)`); await wait(1500); await shot(p, '5-danh'); await wait(2500); ok('they fight', await p.evaluate(`loa.s.troops.some(t => t.hitT < 4)`)); await p.close()
  }
  if (has('tay')) {
    const p = await page(844, 390, true), at = await p.evaluate('lot()')
    await p.evaluate(([x, z]) => { loa.sim.build('binh', x, z, 0); go(x, z + 6) }, at); await wait(900); await p.evaluate(`loa.open(loa.s.works.find(b => b.kind === 'binh').id)`); await wait(900)
    const c = await middle(p, '.l-linh-the:not([hidden])'); await p.touchscreen.tap(...c); await wait(300); ok('a thumb orders one', await p.evaluate(`loa.s.works.find(b => b.kind === 'binh').q.length`) === 1)
    const q = await middle(p, '.l-linh-cho:not([hidden])'); await p.touchscreen.tap(...q); await wait(300); ok('and sends him home', await p.evaluate(`loa.s.works.find(b => b.kind === 'binh').q.length`) === 0); await shot(p, '6-tay'); await p.close()
  }
  if (has('dong')) {
    const p = await page(1920, 1080, false)
    const run = async (name, js) => {
      await p.evaluate(js); await wait(2500)
      const v = await p.evaluate(() => new Promise(done => { const t = []; let last = performance.now(); const f = now => { t.push(now - last); last = now; if (t.length < 400 && now - t0 < 4000) requestAnimationFrame(f); else { t.sort((a, b) => a - b); done({ fps: Math.round(1000 / (t.reduce((a, b) => a + b, 0) / t.length)), slow: +t[Math.floor(t.length * 0.99)].toFixed(1), men: loa.s.troops.length, foes: loa.s.foes.n, step: +loa.drill.cost.toFixed(1) }) } }, t0 = performance.now(); requestAnimationFrame(f) }))
      ok(name, v.fps > 55, JSON.stringify(v)); await shot(p, '7-' + name.replace(/\W+/g, '-'))
    }
    await p.evaluate(`{ const { s, w } = loa.sim; s.troops.length = 0; const at = lot(); loa.sim.build('binh', at[0], at[1], 0); const c = s.works.at(-1); c.level = 3; window.camp = c; for (const m of s.mates) { m.state = 'theo'; m.hp = m.maxHp }
      window.men = n => { const k = ['vua', 'leLoi', 'trungTrac', 'yetKieu', 'tranHungDao', 'nguyenHue', 'buiThiXuan', 'phungHung']; for (let i = 0; i < 400 && s.troops.length < n; i++) { c.q = [k[i % k.length]]; c.qt = 1e6; w.troops.step(1 / 30) } }
      window.foes = n => setInterval(() => { for (const x of s.works) x.hp = x.maxHp; for (const t of s.troops) t.hp = t.maxHp; s.left = 99; for (let i = 0; i < 40 && s.foes.n < Math.min(n, w.army.most ?? 1e9); i++) { const a = Math.random() * 6.3, r = 34 + Math.random() * 70; w.army.spawn(i % 5 ? 'bo' : 'cung', 60, Math.sin(a) * r, Math.cos(a) * r, 8) } }, 200) }`)
    await run('nobody', `1`); await run('a hundred men', `men(100); go(0, 8)`); await run('a hundred men, two thousand foes', `loa.s.phase = 'giac'; window.q1 = foes(2000)`); await run('a hundred men, twenty thousand foes', `clearInterval(q1); foes(20000)`)
    await p.close()
  }
} finally { await b.close() }
console.log(bad ? `${bad} bad` : 'all good')
