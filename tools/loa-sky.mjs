// The worlds on the network through the page: two browsers, one world. A small Supabase of our own stands in for the real one.
//   VITE_LOA_URL=http://localhost:3300 VITE_LOA_KEY=thu npx vite --port 3005 &      node tools/loa-sky.mjs [url] [out folder] [1280x720] [sky port]
// Starts tools/loa/sky-server.ts itself unless the port is 0 (then the page talks to whatever it was built for).
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const [url = 'http://localhost:3005/loa.html', out = '.shots/loa/mang', size = '1280x720', port = '3300'] = process.argv.slice(2), [w, h] = size.split('x').map(Number), phone = w < 1000, wait = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(out, { recursive: true })
const net = +port ? await (await import('./loa/sky-server.ts')).serve(+port) : null
let bad = 0, seen = ''; const ok = (n, v, m = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, v ? '' : m) }
const open = async name => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage()
  await p.setViewport({ width: w, height: h, isMobile: phone, hasTouch: phone })
  p.on('pageerror', e => { bad++; console.log(`[${name} pageerror]`, String(e.stack).slice(0, 600)) }); p.on('console', m => { if ((m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) || m.type() === 'warn') { bad++; console.log(`[${name} ${m.type()}]`, m.text().slice(0, 300)) } })
  const get = js => p.evaluate(js), until = async (js, ms = 9000) => { for (let t = 0; t < ms; t += 150) { if (await get(js).catch(() => false)) return true; await wait(150) } return false }
  const go = async (to = url) => { await p.goto('about:blank'); await p.goto(to); await p.waitForFunction('window.__ready', { timeout: 60000 }) }
  const press = async (sel, word) => { const at = await p.evaluate((sel, word) => { const n = [...document.querySelectorAll(sel)].find(e => e.offsetParent && e.textContent.includes(word)); if (!n) return null; n.scrollIntoView({ block: 'nearest' }); const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, sel, word); if (!at) return false; if (phone) await p.touchscreen.tap(...at); else await p.mouse.click(...at); await wait(350); return true }
  return { b, p, get, until, go, press, shot: n => p.screenshot({ path: `${out}/${name}-${n}.jpg`, type: 'jpeg', quality: 88 }), says: t => until(`[...document.querySelectorAll('.mh-tg-tin')].some(n => n.offsetParent && n.textContent.includes(${JSON.stringify(t)}))`) }
}
const A = await open('may1'), B = await open('may2')
try {
  await Promise.all([A.go(), B.go()]); if (net) ok('a page only looked at asks for nothing', net.hold.asked.length === 0, net.hold.asked)
  await A.press('button', 'Bắt đầu'); await A.get(`(document.querySelector('.mh-tg-ten input').value = 'Nước Nam', 0)`); await A.press('button', 'Dựng nước'); ok('a world is begun', await A.until(`loa.screen === 'choi' && !!loa.s.life`))
  await A.get(`(() => { const s = loa.s; for (const r in s.stock) s.stock[r] = 77; loa.sim.build('loi', 0, 0, 0); loa.put() })()`)
  ok('and is on the network', await A.until(`JSON.parse(localStorage.getItem('loa-thanh.the-gioi')).some(q => q.net?.code && q.net.base > 0 && !q.net.dirty)`)); const code = await A.get(`JSON.parse(localStorage.getItem('loa-thanh.the-gioi'))[0].net.code`)
  await B.press('button', 'Bắt đầu'); await B.press('.mh-to-than button, .mh-the-gioi button', '') ; await B.go(url + '#the-gioi=' + code); ok('by the link while the other plays: he is told', await B.says('Đang có người chơi')); await B.shot('1-ban'); ok('the code is gone from the address', !(await B.get('location.hash')))
  await A.get('(loa.toTitle(), 0)'); await wait(900); await A.press('button', 'Thế giới'); await A.press('.mh-tg-moi', 'Mã'); await A.shot('2-ma'); ok('the code is shown', await A.get(`document.querySelector('.mh-tg-ma b').textContent.replace(' ', '').toLowerCase()`) === code)
  ok('now he gets in', await B.press('.mh-tg-vao', 'Nước Nam') && await B.until(`loa.screen === 'choi' && loa.s.life && loa.s.works.some(b => b.kind === 'loi') && loa.s.stock.tre >= 60`), await B.get('loa.screen')); await wait(800); await B.shot('3-vao')
  await B.get(`(() => { loa.s.stock.tien = 1234; loa.put() })()`); await B.until(`!JSON.parse(localStorage.getItem('loa-thanh.the-gioi'))[0].net.dirty`)
  await A.p.reload(); await A.p.waitForFunction('window.__ready', { timeout: 60000 }); await A.press('button', 'Chơi tiếp'); ok('and the first one waits now', await A.says('Đang có người chơi')); await A.shot('4-cho')
  if (net) {
    net.hold.mode = 'cut'; await B.get(`(() => { loa.s.stock.tien = 4321; loa.put() })()`); await wait(700); ok('without a line he plays on', await B.get(`loa.screen === 'choi' && JSON.parse(localStorage.getItem('loa-thanh.the-gioi'))[0].net.dirty`))
    net.hold.mode = ''; await B.get(`(loa.put(), 0)`); ok('and it goes out when there is one', await B.until(`!JSON.parse(localStorage.getItem('loa-thanh.the-gioi'))[0].net.dirty`))
  }
  seen = net ? '' : await B.get(`JSON.parse(atob(JSON.parse(localStorage.getItem('loa-thanh.may')).access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub`)
  await B.get(`(loa.s.stock.tien = 5005, 0)`); await B.p.close({ runBeforeUnload: true }); await wait(1200); ok('the window is closed and the first one goes on where he stopped', await A.press('.mh-tg-vao', 'Nước Nam') && await A.until(`loa.screen === 'choi' && loa.s.stock.tien === 5005`), await A.get(`loa.screen + ' ' + loa.s.stock.tien + ' ' + loa.worlds.note`))
  await A.get('(loa.toTitle(), 0)'); await wait(800); await A.press('button', 'Thế giới'); await A.p.focus('.mh-tg-nhap input'); await A.p.keyboard.type('zzzzz zzzzz'); await A.press('.mh-tg-nhap button', 'Vào'); ok('a wrong code', await A.says('Không có thế giới nào')); await A.shot('5-sai')
  await A.get(`(document.querySelector('.mh-tg-xoa:not(.mh-tg-moi)').click(), 0)`); await wait(200); ok('he is told that others are in it too', await A.get(`document.querySelector('.mh-tg-xoa.chac').textContent.includes('cả 2 người')`)); await A.shot('6-xoa'); await A.get(`(document.querySelector('.mh-tg-xoa.chac').click(), 0)`); ok('and it is gone', await A.until(`loa.worlds.all().length === 0`)); ok('there as well', await A.until(`!JSON.parse(localStorage.getItem('loa-thanh.tg-bo') ?? '[]').length`))
  if (!net) console.log('players:', ...await Promise.all([A].map(q => q.get(`JSON.parse(atob(JSON.parse(localStorage.getItem('loa-thanh.may')).access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub`))), seen)
} catch (e) { bad++; console.log(' FAIL ', String(e.stack).slice(0, 500)) } finally { await Promise.all([A.b.close(), B.b.close()]); net?.close() }
console.log(bad ? `${bad} bad` : 'all good'); process.exit(bad ? 1 : 0)
