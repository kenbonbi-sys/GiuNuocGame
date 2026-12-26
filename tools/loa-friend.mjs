// Two browsers, one citadel: the first invites through the page, the second comes in by the link, over the real network.
//   node tools/loa-friend.mjs http://localhost:3000/loa.html .shots/loa/friend [day] [--phone]        --phone: the friend plays on a telephone
import puppeteer from 'puppeteer-core'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [base = 'http://localhost:3000/loa.html', out = '.shots/loa/friend', day = '5'] = process.argv.slice(2).filter(a => !a.startsWith('--')), phone = process.argv.includes('--phone')
mkdirSync(out, { recursive: true })
let bad = 0, n = 0
const sleep = ms => new Promise(r => setTimeout(r, ms)), began = Date.now()
const ok = (what, v, more = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', ((Date.now() - began) / 1000).toFixed(0).padStart(3) + 's', what, more) }
const open = async (name, url, w, h, touch) => {
  const profile = mkdtempSync(join(tmpdir(), 'loa-friend-'))
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`] })
  const p = await b.newPage()
  await p.setViewport({ width: w, height: h, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch })
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; console.log(`[${name} ${m.type()}]`, m.text().slice(0, 500)) } })
  p.on('pageerror', e => { bad++; console.log(`[${name} pageerror]`, String(e.stack ?? e).slice(0, 900)) })
  await p.goto(url, { waitUntil: 'load', timeout: 45000 }); await p.waitForFunction('window.__ready === true', { timeout: 60000 })
  const get = f => p.evaluate(`(() => { const g = loa, s = g.sim.s, h = s.self, o = s.pals[0]; return ${f} })()`)
  return {
    p, get, name,
    until: async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await get(f)) return true; await sleep(50) } return false },
    shot: q => p.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${name}-${q}.jpg`), type: 'jpeg', quality: 86 }),
    click: async word => {
      const at = await p.evaluate(w => { for (const e of document.querySelectorAll('button')) { const r = e.getBoundingClientRect(); if (r.width && r.height && e.textContent.includes(w)) { const x = r.x + r.width / 2, y = r.y + r.height / 2; if (e.contains(document.elementFromPoint(x, y))) return [x, y] } } return null }, word)
      ok(`${name}: button "${word}"`, at); if (at) { if (touch) await p.touchscreen.tap(...at); else await p.mouse.click(...at) }
    },
    end: async () => { await b.close(); try { rmSync(profile, { recursive: true, force: true }) } catch { /* Chrome is slow to let go */ } },
  }
}
let a, b
try {
  a = await open('chu', base, 1280, 720, false)
  await a.click('Chơi cùng bạn')
  ok('the room is open', await a.until(`g.room().state === 'cho'`)); await sleep(300)
  const link = await a.get('g.room().link'); await a.shot('moi')
  b = await open('ban', link, phone ? 844 : 1280, phone ? 390 : 720, phone)
  await b.shot('vao')
  await b.click('Vào với bạn')
  ok('he waits at the gate', await b.until(`g.room().state === 'doi'`), await b.get('g.room().state + g.room().why')); await sleep(300); await b.shot('doi'); await a.shot('bantoi')
  await a.p.evaluate(`loa.startAt(${day})`)
  ok('both are in', await b.until(`g.room().state === 'cung' && g.screen === 'choi'`) && await a.until(`g.room().state === 'cung'`))
  await sleep(2500); await a.shot('cung'); await b.shot('cung')
  // he walks, and the other one sees it
  const x0 = await a.get('o.x')
  if (!phone) { await b.p.keyboard.down('KeyD'); await sleep(1500); await b.p.keyboard.up('KeyD'); await sleep(500); ok('he walks and is seen to walk', Math.abs(await a.get('o.x') - x0) > 3); ok('both agree where he is', Math.hypot(await a.get('o.x') - await b.get('h.x'), await a.get('o.z') - await b.get('h.z')) < 1.5) }
  // he builds and it stands here too
  const built = await b.p.evaluate(`(() => { const g = loa, h = g.sim.s.self; for (let r = 4; r < 40; r += 2) for (let i = 0; i < 12; i++) { const x = h.x + Math.sin(i) * r, z = h.z + Math.cos(i) * r; if (g.w.grid.fits('chong', x, z, 0)) return g.sim.build('chong', x, z, 0) } })()`), cnt = await a.get('s.works.length')
  await sleep(700); ok('what he builds stands on both sides', built && await a.get('s.works.length') === await b.get('s.works.length'), `${cnt} -> ${await a.get('s.works.length')}`)
  // the pause of one does not stop the other
  await a.p.keyboard.press('Escape'); await sleep(400); const t0 = await b.get('s.time'), ta = await a.get('s.time'); await a.shot('dung'); await sleep(1000)
  ok('time goes on while one looks at the menu', await b.get('s.time') > t0 + 0.6 && await a.get('s.time') > ta + 0.6); await a.p.keyboard.press('Escape')
  await a.p.evaluate('loa.sim.horn()')
  ok('the battle comes to both', await b.until(`s.phase === 'giac'`) && await b.until('s.foes.n > 20', 45000))
  await a.p.evaluate(`(() => { const s = loa.sim.s, f = s.foes, p = s.pals[0]; loa.sim.w.army.spawn('bo', 60, p.x + 9, p.z + 6, 5) })()`)
  const hp0 = await b.get('s.killed')
  if (!phone) await b.p.mouse.move(800, 420), await b.p.mouse.down()
  await sleep(2500); await b.shot('tran'); await a.shot('tran'); await sleep(2500)
  if (!phone) await b.p.mouse.up()
  ok('foes fall on both sides', await b.get('s.killed') > hp0, `${await a.get('s.killed')} here, ${await b.get('s.killed')} there`)
  ok('as many foes on both sides', Math.abs(await a.get('s.foes.n') - await b.get('s.foes.n')) < 12, `${await a.get('s.foes.n')} / ${await b.get('s.foes.n')}`)
  // the first looks at another tab
  const other = await a.p.browser().newPage(); await other.bringToFront(); await sleep(600)
  const hid = await a.p.evaluate('document.hidden'), t1 = await b.get('g.sim.s.time'), k1 = await a.get('s.time'); await sleep(2500)
  ok('the game goes on while the first looks elsewhere', await a.get('s.time') > k1 + 1.8, `hidden ${hid}, ${(await a.get('s.time') - k1).toFixed(1)} s in 2.5`); await other.close(); await a.p.bringToFront()
  ok('and for the friend too', await b.get('s.time') > t1 + 1.5)
  // the friend loses the wire and finds back
  await b.p.reload({ waitUntil: 'load' }); await b.p.waitForFunction('window.__ready === true', { timeout: 60000 })
  await b.click('Vào với bạn'); ok('he comes back in', await b.until(`g.room().state === 'cung' && g.screen === 'choi'`, 30000), await b.get('g.room().state + g.room().why'))
  await a.p.evaluate(`loa.sim.s.foes.n && loa.sim.w.army.rout('chay')`); await sleep(1500); await b.shot('lai')
  const fps = await b.p.evaluate(`new Promise(r => { let n = 0, worst = 0, last = performance.now(), t0 = last; const f = t => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 > 3000) r([Math.round(n / 3), Math.round(worst)]); else requestAnimationFrame(f) }; requestAnimationFrame(f) })`)
  console.log('      pictures a second on his side', fps[0], 'longest', fps[1], 'ms')
  await b.end(); b = null
  ok('when he leaves, the first plays on alone', await a.until(`g.room().state === 'cho' && o.gone`, 25000)); await sleep(500); await a.shot('mot')
} catch (e) { bad++; console.log(' FAIL ', String(e.stack ?? e).slice(0, 700)); await a?.shot('loi'); await b?.shot('loi') } finally { await a?.end(); await b?.end() }
console.log(bad ? `${bad} bad` : 'all good')
process.exit(bad ? 1 : 0)
