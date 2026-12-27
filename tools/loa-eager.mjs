// Somebody who presses the first button as soon as he sees it: how long he waits, whether he gets in, and whether the game then runs evenly. And one who asks for a room at once.
//   node tools/loa-eager.mjs [url] [--phone]
import puppeteer from 'puppeteer-core'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const url = process.argv.slice(2).find(a => a.startsWith('http')) ?? 'http://localhost:4173/loa.html', phone = process.argv.includes('--phone')
let bad = 0; const ok = (n, v, m = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, m) }, sleep = ms => new Promise(r => setTimeout(r, ms))
for (const what of ['Bắt đầu', 'Chơi cùng bạn']) {
  const profile = mkdtempSync(join(tmpdir(), 'loa-eager-')), b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
  try {
    const p = await b.newPage(); p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack).slice(0, 400)) })
    await p.setViewport(phone ? { width: 844, height: 390, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true } : { width: 1280, height: 720 })
    if (phone) { const c = await p.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 }) }
    const t = Date.now(); await p.goto(url); await p.waitForSelector('#boot.done', { timeout: 40000 }); const up = Date.now() - t
    const at = await p.evaluate(w => { const e = [...document.querySelectorAll('button')].find(e => e.offsetParent && e.textContent.includes(w)), r = e?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2] }, what)
    ok(`button "${what}" is there`, at, `${(up / 1000).toFixed(1)} s`); await p.mouse.click(...at)
    if (what === 'Bắt đầu') {
      await sleep(300); await p.evaluate(`[...document.querySelectorAll('button')].find(e => e.offsetParent && e.textContent.includes('Dựng nước')).click()`); await sleep(300); ok('he is told to wait', await p.evaluate(`!document.getElementById('boot').classList.contains('done')`)); await p.screenshot({ path: '.shots/loa/gan/cho.jpg', type: 'jpeg' })
      await p.waitForFunction(`window.__ready && loa.screen === 'choi'`, { timeout: 60000 }); ok('he is in', true, `${((Date.now() - t - up) / 1000).toFixed(1)} s after the press`)
      const run = () => p.evaluate(`new Promise(r => { const d = []; let last = performance.now(), t0 = last; const f = t => { d.push(t - last); last = t; t - t0 < 5000 ? requestAnimationFrame(f) : r(d.slice(3).filter(v => v > 40).map(Math.round)) }; requestAnimationFrame(f) })`)
      console.log('      late frames in his first five seconds', JSON.stringify(await run()))
      await p.evaluate(`loa.startAt(6); loa.sim.horn()`); console.log('      late frames when a fight begins', JSON.stringify(await run()))
      await p.evaluate(`(() => { const s = loa.sim.s; s.phase = 'dem'; s.t = 0; s.left = 60; loa.sim.w.say({ t: 'pha', phase: 'dem', day: 6 }) })()`); console.log('      late frames when night falls', JSON.stringify(await run()))
    } else { await sleep(200); ok('the room is said to open', await p.evaluate(`[...document.querySelectorAll('.mh-ban-cau')].some(e => e.offsetParent && e.textContent.includes('Đang mở phòng'))`)); ok('and does', await p.waitForFunction(`window.__ready && loa.room().state === 'cho'`, { timeout: 60000 }).then(() => true, () => false)) }
  } finally { await b.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
}
console.log(bad ? `${bad} bad` : 'all good')
