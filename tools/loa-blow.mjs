// One soldier of each kind striking the chieftain, as a strip of moments; then a fight with its splints and blood, and a fire behind a crown one can see through.
//   node tools/loa-blow.mjs [out folder]        needs the dev server
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const out = process.argv.slice(2).find(a => !a.startsWith('--')) ?? '.shots/loa/dam'; mkdirSync(out, { recursive: true })
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
try {
  const p = await b.newPage(); await p.setViewport({ width: 1000, height: 700 })
  p.on('pageerror', e => console.log('[pageerror]', String(e.stack).slice(0, 600))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') console.log(`[${m.type()}]`, m.text().slice(0, 600)) })
  await p.goto('http://localhost:3000/loa.html?shader'); await p.waitForFunction('window.__ready', { timeout: 60000 })
  await p.evaluate(`(() => { const g = loa, v = g.view, F = g.frame.bind(g); g.settings.quality = 'cao'; g.applySettings(); window.__cam = null
    const aim = v.aim.bind(v); v.aim = (...a) => { aim(...a); if (__cam) Object.assign(v.rig, __cam) }; window.__run = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) F(dt) }; g.frame = () => {} })()`)
  await p.addStyleTag({ content: '.off #ui, .off #ui * { visibility: hidden !important }' })
  const shot = (n, clip) => p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 90, clip, captureBeyondViewport: false })
  await p.evaluate(`loa.startAt(1); (() => { const s = loa.sim.s; for (const r in s.stock) s.stock[r] = 99; loa.sim.build('loi', 0, 0, 0); s.left = 999; s.self.x = 12; s.self.z = 12 })(); __run(200); document.body.classList.add('off')`)
  for (const k of process.argv.includes('--fight') ? [] : ['bo', 'khien', 'ky', 'xac', 'xacGiap']) {
    await p.evaluate(`(() => { const s = loa.sim.s, f = s.foes, w = loa.sim.w; for (let i = 0; i < f.n; i++) f.hp[i] = 0; s.phase = '${k.startsWith('xac') ? 'dem' : 'giac'}'; s.t = 9; __run(8); w.army.spawn('${k}', 1, s.self.x + 1.4, s.self.z, 0); s.self.maxHp = s.self.hp = 9999 })()`)
    // until he has just begun a blow
    await p.evaluate(`(() => { const f = loa.sim.s.foes; for (let i = 0; i < 600; i++) { __run(1); loa.sim.s.self.hurtT = 9; if (f.n && f.hitT[0] < 0.02) break } })()`)
    for (let i = 0; i < 6; i++) { await p.evaluate(`(() => { const f = loa.sim.s.foes, h = loa.sim.s.self; __cam = { x: (f.x[0] + h.x) / 2, y: h.y + 1.1, z: (f.z[0] + h.z) / 2, dist: 9, pitch: 0.35, yaw: Math.atan2(f.x[0] - h.x, f.z[0] - h.z) + 1.5 }; __run(${i ? 6 : 1}) })()`); await shot(`${k}-${i}`, { x: 250, y: 150, width: 500, height: 420 }) }
  }
  // a fight, from where one plays
  await p.evaluate(`document.body.classList.remove('off'); __cam = null; (() => { const s = loa.sim.s, f = s.foes, w = loa.sim.w; w.army.rout('chay'); f.hp.fill(0, 0, f.n); s.bodies.length = 0; s.phase = 'giac'; s.self.weapon = 'riu'; s.self.owned.push('riu'); s.self.maxHp = 140; s.self.hp = 90; s.self.x = -16; s.self.z = 20; s.phase = 'sang'; s.left = 999; __run(320); s.phase = 'giac'; s.t = 0; s.left = 999; s.toCome = 99; w.army.spawn('bo', 6, s.self.x + 3, s.self.z, 2); w.army.spawn('khien', 6, s.self.x - 3, s.self.z, 2) })(); __run(40)`)
  await p.evaluate(`(() => { const { s, w } = loa.sim; s.phase = 'giac'; for (let i = 0; i < s.foes.n; i++) w.army.hurt(i, s.foes.maxHp[i] * (0.15 + (i % 5) * 0.14), 'riu', true, 1, 0, false); __run(55); s.self.hurtT = 1; __run(1) })()`)
  await shot('tran', { x: 330, y: 200, width: 340, height: 240 })
  console.log('splints', await p.evaluate(`(() => { const m = loa.ui.marks, c = m.cv, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; const r = c.getBoundingClientRect(), s = loa.s; return JSON.stringify({ seen: m.scars.size, dots: n, hidden: c.hidden, box: [r.width, r.height], style: getComputedStyle(c).visibility, screen: loa.screen, hurt: Array.from(s.foes.hurtT.subarray(0, 4)), hp: s.self.hp, max: s.self.maxHp, ht: s.self.hurtT }) })()`))
} finally { await b.close() }
