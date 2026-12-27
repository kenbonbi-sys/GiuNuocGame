// He falls far out in the country and wakes at the fire: is the ground there in the first picture, and how long does the jump take?
//   node tools/loa-far-home.mjs [url] [out folder]
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const [url = 'http://localhost:4173/loa.html', out = '.shots/loa/ve-nha'] = process.argv.slice(2), wait = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(out, { recursive: true })
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
let bad = 0; const ok = (n, v, m = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', n, m) }
try {
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack).slice(0, 500)) })
  await p.goto(url); await p.waitForFunction('window.__ready', { timeout: 60000 })
  await p.evaluate(`loa.startAt(3); loa.s.left = Infinity; loa.s.self.x = 460; loa.s.self.z = 0; loa.sim.w.roam.settle()`); await wait(1500); await p.screenshot({ path: `${out}/1-xa.jpg`, type: 'jpeg', quality: 85 })
  const r = await p.evaluate(async () => {
    const g = loa, s = g.s, d = []; let last = performance.now(), jump = 0, owed = 0
    s.self.hp = 0; s.self.down = 0.8
    await new Promise(done => { const t0 = last, f = t => { d.push(Math.round(t - last)); last = t; if (!jump && Math.hypot(s.self.x, s.self.z) < 60) { jump = d.length; requestAnimationFrame(() => { owed = g.view.ground.owing }) } t - t0 < 4000 ? requestAnimationFrame(f) : done() }; requestAnimationFrame(f) })
    return { jump, around: d.slice(jump - 2, jump + 6), owed, rig: [g.view.rig.x | 0, g.view.rig.z | 0], self: [s.self.x | 0, s.self.z | 0], hp: s.self.hp }
  })
  await p.screenshot({ path: `${out}/2-nha.jpg`, type: 'jpeg', quality: 85 })
  ok('he wakes at home', r.jump > 0 && r.hp > 0, JSON.stringify(r)); ok('no piece of ground is missing after the jump', r.owed === 0); ok('the eye is with him', Math.hypot(r.rig[0] - r.self[0], r.rig[1] - r.self[1]) < 12)
} finally { await b.close() }
console.log(bad ? `${bad} bad` : 'all good')
