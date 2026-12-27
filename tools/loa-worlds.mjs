// The living world through the page: a world is made, news comes in on horseback, they come, the fire goes out and is lit again, the world is found again after the page was closed.
//   node tools/loa-worlds.mjs [url] [out folder] [1600x900]
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const [url = 'http://localhost:3000/loa.html', out = '.shots/loa/the-gioi', size = '1600x900'] = process.argv.slice(2), [w, h] = size.split('x').map(Number), phone = w < 1000, wait = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(out, { recursive: true })
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
let bad = 0; const ok = (n, v, m = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, m) }
try {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 })
  p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack).slice(0, 700)) }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; console.log(`[${m.type()}]`, m.text().slice(0, 400)) } })
  const open = async () => { await p.goto(url); await p.waitForFunction('window.__ready', { timeout: 60000 }); await wait(700) }
  const shot = n => p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 90 }), get = js => p.evaluate(js), until = async (js, ms = 8000) => { for (let t = 0; t < ms; t += 200) { if (await get(js)) return true; await wait(200) } return false }
  const press = async (sel, word) => { const at = await p.evaluate((sel, word) => { const n = [...document.querySelectorAll(sel)].find(e => e.offsetParent && e.textContent.includes(word)); if (!n) return null; n.scrollIntoView({ block: 'nearest' }); const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, sel, word); if (!at) return false; if (phone) await p.touchscreen.tap(...at); else await p.mouse.click(...at); await wait(500); return true }
  await open(); await shot('1-dau')
  ok('the first button leads to the making of a world', await press('button', 'Bắt đầu') && await get(`!!document.querySelector('.mh-tg-kieu')?.offsetParent`)); await shot('2-tao')
  await get(`(document.querySelector('.mh-tg-ten input').value = 'Nước Nam', 0)`); ok('a kind is chosen', await press('.mh-tg-kieu button', 'Biên ải')); ok('and it begins', await press('button', 'Dựng nước') && await until(`loa.screen === 'choi' && loa.s.life?.preset === 'bienAi'`)); await wait(1500); await shot('3-bat-dau')
  // a small realm, by hand of the tool
  await get(`(() => { const g = loa, w = g.sim.w, s = w.s; for (const r in s.stock) s.stock[r] = 110; g.sim.build('loi', 0, 0, 0); s.self.tool = 2; s.self.x = 3; s.self.z = 9; const f = s.works[0]; f.level = 3; f.hp = f.maxHp = 1400; let n = 0; for (let r = 9; r < 30 && n < 9; r += 3) for (let a = 0.2; a < 6.2 && n < 9; a += 0.7) { for (const q in s.stock) s.stock[q] = 110; const k = n < 6 ? 'choiNo' : 'lan'; if (!s.open.includes(k)) s.open.push(k); if (w.grid.fits(k, Math.sin(a) * r, Math.cos(a) * r, 0) && g.sim.build(k, Math.sin(a) * r, Math.cos(a) * r, 0)) n++ } for (const q in s.stock) s.stock[q] = 80; s.marks.firstDay = 1 })()`)
  await wait(1200); ok('somebody will come', await until('!!loa.s.life.raid'))
  await get(`(() => { const r = loa.s.life.raid; r.size = 'lon'; r.ambush = false; r.hint = 0; r.word = 520; r.at = loa.s.time + 519; loa.view.zoom = 1.25 })()`)
  ok('a rider sets out', await until('!!loa.s.life.rider')); await until('loa.s.life.rider && Math.hypot(loa.s.life.rider.x, loa.s.life.rider.z) < 17', 20000); await shot('4-dua-tin'); ok('and tells', await until(`loa.s.life.raid.stage === 'tuyen'`, 20000)); await wait(1300); await shot('5-tuyen-chien'); await wait(2600); await shot('6-tuyen-chien')
  if (!phone) { await p.keyboard.press('KeyM'); await wait(1500); await get(`(loa.s.life.raid.at -= 260, 0)`); await wait(900); await shot('7-ban-do'); await p.keyboard.press('Escape'); await wait(500) } else await get(`(loa.s.life.raid.at -= 260, 0)`)
  const text = await get(`localStorage.getItem('loa-thanh.the-gioi')`); ok('it was put away meanwhile', !!text && text.includes('Nước Nam'))
  await get(`(loa.s.life.raid.at = loa.s.time + 1, 0)`); ok('they come', await until(`loa.s.life.raid.stage === 'danh'`)); await wait(1600); await shot('8-giac-toi'); await wait(4000); await shot('9-danh')
  await get(`(loa.sim.w.town.hurt(loa.s.works.find(b => b.kind === 'loi').id, 1e9, 0, 0), 0)`); await wait(1700); await shot('10-lua-tat'); ok('the fire is out and the game goes on', await get(`loa.screen === 'choi' && loa.s.phase !== 'thua'`)); await wait(4500); await shot('11-yen')
  await get(`(() => { const s = loa.s; s.stock.go = s.stock.da = 9; s.self.x = 0; s.self.z = 7.5; s.self.down = 0; for (let k = 0; k < s.foes.n; k++) loa.sim.w.army.hurt(k, 1e9, 'no', false); s.bodies.length = 0 })()`); await wait(900); await get('(loa.cmd.use(), 0)'); await wait(900); ok('it burns again', await get(`loa.s.works.some(b => b.kind === 'loi' && !b.ruined)`))
  await wait(6000)
  // night
  await get(`(() => { const s = loa.s; s.phase = 'chieu'; s.left = 0.1 })()`); await wait(5000); await shot('12-dem'); ok('a quiet night', await get(`loa.s.phase === 'dem' && loa.s.life.dead === 0`))
  await get('(loa.toTitle(), 0)'); await wait(1200); await shot('13-dau'); ok('the title offers to go on', await get(`[...document.querySelectorAll('.mh-mo-nut button')].some(b => b.offsetParent && b.textContent.includes('Chơi tiếp') && b.textContent.includes('Nước Nam'))`))
  await open(); ok('after the page was closed it is still there', await press('button', 'Thế giới') && await get(`[...document.querySelectorAll('.mh-tg')].some(n => n.textContent.includes('Nước Nam'))`)); await shot('14-danh-sach'); ok('and opens where it was', await press('.mh-tg-vao', 'Nước Nam') && await until(`loa.screen === 'choi' && loa.s.life?.preset === 'bienAi' && loa.s.works.length > 5`)); await wait(1200); await shot('15-tiep')
  await get('(loa.toTitle(), 0)'); await wait(900); await press('button', 'Thế giới'); await get(`(document.querySelector('.mh-tg-xoa:not(.mh-tg-moi)').click(), 0)`); await wait(300); ok('one touch does not take it away', await get('loa.worlds.all().length') === 1); await get(`(document.querySelector('.mh-tg-xoa:not(.mh-tg-moi)').click(), 0)`); await wait(500); ok('the second does', await get('loa.worlds.all().length') === 0)
} finally { await b.close() }
console.log(bad ? `${bad} bad` : 'all good')
