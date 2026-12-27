// Loa Thành from close by: fires by day and night, and people at work as a strip of moments.
//   node tools/loa-close.mjs [out folder] [lua|nguoi ...]        needs the dev server
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const [out = '.shots/loa/gan', ...want] = process.argv.slice(2); mkdirSync(out, { recursive: true })
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
try {
  const p = await b.newPage(); await p.setViewport({ width: 1000, height: 700 })
  p.on('pageerror', e => console.log('[pageerror]', String(e.stack).slice(0, 500))); p.on('console', m => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 900)) })
  await p.goto('http://localhost:3000/loa.html?shader'); await p.waitForFunction('window.__ready', { timeout: 60000 })
  await p.addStyleTag({ content: '#ui, #ui *{visibility:hidden!important}' })
  // the camera stands where it is told to; time goes only when asked
  await p.evaluate(`(() => { const g = loa, v = g.view, F = g.frame.bind(g); g.settings.quality = 'cao'; g.applySettings(); window.__cam = null
    const aim = v.aim.bind(v); v.aim = (...a) => { aim(...a); if (__cam) Object.assign(v.rig, __cam) }
    window.__run = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) F(dt) }; g.frame = () => {} })()`)
  const shot = async (n, clip) => { await p.evaluate('__run(1, 0.0001)'); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 90, clip }) }
  const night = `(() => { const s = loa.sim.s; s.phase = 'dem'; s.t = 6; s.left = 60; loa.sim.w.army.spawn('xac', 3, 100, 100, 1); setInterval(() => {}, 1e6); loa.sim.w.say({ t: 'pha', phase: 'dem', day: s.day }) })()`
  if (!want.length || want.includes('lua')) {
    await p.evaluate(`loa.startAt(1); (() => { const s = loa.sim.s; for (const r in s.stock) s.stock[r] = 99; loa.sim.build('loi', 0, 0, 0); s.self.x = 6 })(); __run(120); __cam = { x: 0, y: 1.2, z: 1, dist: 13, pitch: 0.62, yaw: 0.2 }; __run(60)`); await shot('lua-ngay-1')
    await p.evaluate('__run(20)'); await shot('lua-ngay-2', { x: 300, y: 200, width: 400, height: 400 })
    await p.evaluate(night + '; __run(300)'); await shot('lua-dem')
    await p.evaluate(`loa.startAt(9); __run(60); (() => { const s = loa.sim.s, W = () => s.works.find(q => q.kind === 'thieu'); for (let x = 20; !W() && x < 60; x += 3) { for (const r in s.stock) s.stock[r] = 999; loa.sim.build('thieu', x, 24, 0) } const t = W(); __run(60); loa.view.works.heat = 1; __cam = { x: t.x, y: 2, z: t.z, dist: 20, pitch: 0.7, yaw: 0.3 } })(); __run(2)`); await shot('lua-thieu')
    await p.evaluate(`__cam = { x: 0, y: 2, z: 6, dist: 26, pitch: 0.85, yaw: 0 }; __run(60)`); await shot('lua-thanh-ngay'); await p.evaluate(night + '; __run(300)'); await shot('lua-thanh-dem')
  }
  if (!want.length || want.includes('nguoi')) {
    // the page over it is not wanted here, whatever it shows
    await p.addStyleTag({ content: '#ui, #ui *{visibility:hidden!important}' })
    await p.evaluate(`loa.startAt(4); (() => { loa.sim.s.left = 999 })(); __cam = null; __run(400)`)
    for (const [name, pick] of [['lam', `v.state === 'lam' && v.job === 'gom' && v.carry && v.id % 4 !== 2`], ['vac', `v.carry && v.carry !== 'xac' && v.speed > 1`], ['be', `v.carry && v.speed > 1 && v.id % 4 === 3`]]) {
      const ok = await p.evaluate(`(() => { for (let i = 0; i < 1500; i++) { const v = loa.sim.s.folk.find(v => ${pick}); if (v) { window.__who = v.id; return true } __run(2) } return false })()`)
      if (!ok) { console.log('nobody', name); continue }
      for (let i = 0; i < 8; i++) { await p.evaluate(`(() => { const v = loa.sim.s.folk.find(v => v.id === __who); __cam = { x: v.x, y: v.y + 0.9, z: v.z, dist: 8, pitch: 0.5, yaw: v.face + 1.2 }; __run(4) })()`); await shot(`${name}-${i}`, { x: 300, y: 150, width: 400, height: 400 }) }
    }
  }
} finally { await b.close() }
