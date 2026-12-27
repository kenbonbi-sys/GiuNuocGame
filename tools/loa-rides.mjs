// Horse, boat, islands and outposts in pictures, and that keys and buttons do what they say.
//   node tools/loa-rides.mjs [url] [out folder] [ngua,don,thuyen,dao,tay]      the parts can run side by side
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const [url = 'http://localhost:3000/loa.html', out = '.shots/loa/cuoi', parts = 'ngua,don,thuyen,dao,tay'] = process.argv.slice(2), has = k => parts.split(',').includes(k), wait = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(out, { recursive: true })
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
let bad = 0; const ok = (n, v, m = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, m) }
try {
  const page = async (w, h, phone) => {
    const p = await b.newPage(); await p.setViewport({ width: w, height: h, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 })
    p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack).slice(0, 700)) }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; console.log(`[${m.type()}]`, m.text().slice(0, 400)) } })
    await p.goto(url + (url.includes('3000') ? '?shader' : '')); await p.waitForFunction('window.__ready', { timeout: 60000 }); await wait(400)
    await p.evaluate(`loa.startAt(5); loa.s.left = Infinity; for (const r of ['go','tre','rom','da','dong','sat','lua','tien']) loa.s.stock[r] = 110;
      { const { s, w } = loa.sim; let n = 0; for (const id of ['tranHungDao', 'leLoi', 'baTrieu']) { const m = s.mates.find(q => q.id === id); m.state = 'theo'; m.hp = m.maxHp; w.band.order(id, 'theo') } for (const m of s.mates) if (m.state === 'theo' && !['tranHungDao','leLoi','baTrieu'].includes(m.id)) w.band.order(m.id, 'lam') }
      window.hold = setInterval(() => { loa.s.left = Infinity; loa.s.self.hp = loa.s.self.maxHp }, 200)
      window.put = (x, z, face = 0) => { const { s, w } = loa.sim, h = s.self; h.x = x; h.z = z; h.y = w.land.y(x, z); h.face = face; w.roam.settle(); w.roads.step(); for (const m of s.mates) if (m.state === 'theo' && m.order === 'theo') { m.x = x + 2; m.z = z + 2 } loa.view.leap = true }`)
    await wait(1200)
    return p
  }
  const shot = (p, n) => p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 90 }), zoom = (p, z) => p.evaluate(`loa.view.zoom = ${z}`)
  const p = parts === 'tay' ? null : await page(1280, 720, false)
  // ---- the horse
  if (has('ngua')) {
  await p.evaluate(`loa.s.marks.tuanMa = 1; { let best = null; const w = loa.sim.w; for (let k = 0; k < 6000 && !best; k++) { const r = 180 + Math.sqrt(k) * 5, a = k * 2.4, x = Math.sin(a) * r, z = Math.cos(a) * r; let ok = true; for (let i = 0; i < 40 && ok; i += 2) ok = w.land.y(x + i, z) > 0.4 && w.land.slope(x + i, z) < 0.3 && w.land.biomeAt(x + i, z) === 'dong'; if (ok) best = [x, z] } put(...best, Math.PI / 2) } for (const n of loa.s.wilds) if (Math.abs(n.z - loa.s.self.z) < 5 && Math.abs(n.x - loa.s.self.x) < 60) n.left = 0`); await wait(900)
  await p.keyboard.press('KeyN'); await wait(700); ok('N puts him on his horse', await p.evaluate(`loa.s.self.mount === 'ngua'`)); await zoom(p, 0.5); await wait(900); await shot(p, '1-dung')
  await p.keyboard.down('KeyD'); await wait(1300); await shot(p, '2-phi'); ok('fast', await p.evaluate('loa.s.self.speed') > 10, await p.evaluate('loa.s.self.speed.toFixed(1)')); await zoom(p, 1); await wait(900); await shot(p, '3-phi-xa'); await p.keyboard.up('KeyD'); await p.keyboard.press('KeyN'); await wait(500); ok('and down again', await p.evaluate(`!loa.s.self.mount`))
  }
  // ---- an outpost, through the card
  const site = has('don') && await p.evaluate(async () => { const { whyNoFort, fortSpot } = await import('/src/loa/sim/forts.ts').catch(() => ({})), { w, s } = loa.sim; if (!whyNoFort) return null; for (let r = 230; r < 700; r += 14) for (let a = 0.2; a < 6.28; a += 0.13) { const x = fortSpot(Math.sin(a) * r), z = fortSpot(Math.cos(a) * r); if (!w.land.open(x, z) || w.lairs.beyond(x, z) < 0) continue; s.self.x = x; s.self.z = z - 9; w.roam.settle(); w.lairs.clear(); for (let k = 0; k < 30; k++) w.lairs.step(1 / 30); if (!whyNoFort(w, x, z)) { put(x, z - 9, 0); return [x, z] } } return null })
  if (site) {
    await zoom(p, 1); await wait(900); await p.keyboard.press('KeyB'); await wait(500); await shot(p, '4-the-don'); await p.keyboard.press('Digit1'); await wait(700); const at = await p.evaluate(([x, z]) => { const q = loa.view.project(x, loa.sim.w.land.y(x, z), z); return [q.x, q.y] }, site)
    await p.mouse.move(at[0], at[1]); await wait(500); await shot(p, '5-dat-don'); await p.mouse.down(); await p.mouse.up(); await wait(1600); ok('an outpost stands where the hand put it', await p.evaluate(`loa.s.works.some(b => b.kind === 'don')`)); await p.mouse.move(20, 400); await zoom(p, 0.62); await p.evaluate(`{ const b = loa.s.works.find(q => q.kind === 'don'); put(b.x + 3, b.z + 8.5, Math.PI) }`); await wait(1500); await shot(p, '6-don-1')
    await p.evaluate(`loa.open(loa.s.works.find(q => q.kind === 'don').id)`); await wait(700); await shot(p, '7-bang-don'); await p.keyboard.press('Escape')
    for (const l of [2, 3]) { await p.evaluate(`{ const b = loa.s.works.find(q => q.kind === 'don'); b.level = ${l}; b.age = 9 }`); await wait(1200); await shot(p, `8-don-${l}`) }
    await zoom(p, 1.7); await wait(1500); await shot(p, '9-don-xa')
  }
  // ---- the boat, from the bank out to sea
  if (has('thuyen')) {
  await p.evaluate(`loa.s.marks.thuyen = 1; { const w = loa.sim.w; let x = 560, z = 2200; const isle = [1713, 3177]; x = isle[0] + 60; z = isle[1] + 5; for (let k = 0; k < 60 && !(w.land.y(x, z) > -0.05 && w.land.open(x, z)); k++) x -= 0.7; put(x, z, Math.PI / 2) }`); await wait(1200)
  await zoom(p, 0.6); await wait(900); await shot(p, '10-ben'); await p.keyboard.press('KeyN'); await wait(900); ok('before water N is the boat', await p.evaluate(`loa.s.self.mount === 'thuyen'`)); await p.keyboard.down('KeyD'); await wait(900); await shot(p, '11-cheo'); await wait(2600); await shot(p, '12-khoi'); await zoom(p, 1.1); await wait(1200); await shot(p, '13-khoi-xa'); await p.keyboard.up('KeyD')
  }
  // ---- Hoàng Sa, Trường Sa, Phú Quốc
  if (has('dao')) {
  for (const [n, name] of [['14-hoang-sa', 'Hoàng Sa'], ['15-truong-sa', 'Trường Sa'], ['16-phu-quoc', 'Phú Quốc']]) { await p.evaluate(`{ const h = loa.s.self; h.mount = ''; const { x, z } = (() => { const o = loa.sim.w.roads; loa.s.been.includes('${name}'); return { x: ${{ 'Hoàng Sa': 3230.5, 'Trường Sa': 4284.5, 'Phú Quốc': -996 }[name]}, z: ${{ 'Hoàng Sa': 2556, 'Trường Sa': 6271, 'Phú Quốc': 6049.6 }[name]} } })(); put(x + 5, z + 6, Math.PI) }`); await zoom(p, 0.9); await wait(2200); await shot(p, n) }
  await p.keyboard.press('KeyM'); await wait(1200); await p.keyboard.press('Minus'); await wait(300); await p.keyboard.press('Minus'); await wait(300); await p.keyboard.press('Minus'); await wait(1600); await shot(p, '17-ban-do'); await p.keyboard.press('Escape'); await wait(300)
  await p.keyboard.press('KeyM'); await wait(300); ok('home by boat from there', await p.evaluate(`loa.cmd.ride('')`)); await p.evaluate(`loa.show('choi')`); await wait(500); await shot(p, '18-ve'); await wait(1200); await p.keyboard.press('KeyM'); await wait(1500); await shot(p, '19-ban-do-gan')
  }
  await p?.close()
  // ---- a telephone
  if (has('tay')) { const q = await page(390, 844, true); await q.evaluate(`loa.s.marks.tuanMa = 1; put(20, 30, 1)`); await wait(900); const yen = await q.$('.l-yen'), box = await yen?.boundingBox(); ok('the thumb has a button for it', !!box && box.width > 40, JSON.stringify(box)); if (box) { await q.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await wait(600); ok('it works', await q.evaluate(`loa.s.self.mount === 'ngua'`)) } await shot(q, '20-doc'); await q.close() }
} finally { await b.close() }
console.log(bad ? `${bad} bad` : 'all good')
