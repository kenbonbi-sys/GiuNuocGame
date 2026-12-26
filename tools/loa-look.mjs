// Fixed moments of Loa Thành, frozen and photographed, so that two versions can be laid side by side.
//   node tools/loa-look.mjs [http://localhost:3000/loa.html] [.shots/loa/look/moi] [desk|phone|low] [--only dem,trum] [--world]
//   python tools/look.py .shots/loa/look/cu .shots/loa/look/moi      compares two folders
// --world: only the world as it was drawn, without the interface over it
import puppeteer from 'puppeteer-core'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const a = process.argv.slice(2), flag = k => a.includes('--' + k), opt = k => (a.includes('--' + k) ? a[a.indexOf('--' + k) + 1] : '')
const [url = 'http://localhost:3000/loa.html', dir = '.shots/loa/look/moi', set = 'desk'] = a.filter((v, i) => !v.startsWith('--') && a[i - 1] !== '--only')
mkdirSync(dir, { recursive: true })
const [w, h, dpr] = { phone: [390, 844, 2], low: [844, 390, 2] }[set] ?? [1280, 720, 1], touch = set !== 'desk', only = opt('only').split(',').filter(Boolean)
const profile = mkdtempSync(join(tmpdir(), 'loa-look-'))
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`] })
// everything that differs from one run to the next is held still
const STILL = `(() => {
  const raf = window.requestAnimationFrame.bind(window), now = Date.now.bind(Date); let seed = 1
  window.requestAnimationFrame = f => f.name === 'loop' ? (window.__next = f, 0) : raf(f)   // the game's own loop never starts
  window.__freeze = () => { seed = 7; Date.now = () => 1.7e12 }
  Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
})()`
const GO = `(async () => {
  __freeze(); await new Promise(r => setTimeout(r, 300))
  const { U } = await import('/src/render/uber.ts'), { STEP } = await import('/src/loa/core/data.ts'), g = loa, v = g.view
  g.sound.update = () => {}
  g.settings.quality = 'cao'; g.applySettings(); v.shakes = false
  const keep = () => { const f = g.sim.s.works.find(b => b.kind === 'loi'); if (f) f.hp = f.maxHp; g.sim.s.self.hp = g.sim.s.self.maxHp }
  // the picture goes on, frame by frame
  window.__run = n => { for (let i = 0; i < n; i++) { keep(); g.frame(1 / 60) } }
  // only the rules go on, until something is so
  window.__until = (f, most = 400) => { for (let i = 0; i < most * 30 && !f(g.sim.s, g.sim); i++) { keep(); g.sim.step(STEP) } for (const e of g.sim.drain()) if (e.t === 'pha') g.ui.on(e) }
  window.__zero = () => { U.uTime.value = 100; v.time = 50; __freeze() }
})()`
// where the enemy is thickest within sight of the citadel, and the chieftain a little on this side of it; the news of the hour has gone by
const STAND = `(() => { const { s, w } = loa.sim, f = s.foes; let best = -1, top = 0; for (let i = 0; i < f.n; i += 3) if (Math.hypot(f.x[i], f.z[i]) < 40) { const n = w.army.count(f.x[i], f.z[i], 7); if (n > top) { top = n; best = i } } if (best >= 0) { const x = f.x[best], z = f.z[best], l = Math.hypot(x, z) || 1, r = Math.max(9, l - 9); s.self.x = x / l * r; s.self.z = z / l * r; s.self.face = Math.atan2(x, z) } loa.view.setShot('choi', true) })()`
const come = n => `__until(s => { let n = 0; for (let i = 0; i < s.foes.n; i++) if (Math.hypot(s.foes.x[i], s.foes.z[i]) < 34) n++; return n > ${n} })`
const SHOTS = [
  ['man-dau', `__zero(); __run(60)`],
  ['sang-1', `loa.startAt(1); __zero(); __run(200)`],
  ['ngay-4', `loa.startAt(4); __zero(); __run(200)`],
  ['dat-luy', `loa.choose('choiNo'); __run(30)`],
  ['giac', `loa.choose(null); loa.sim.horn(); __run(200); ${come(14)}; ${STAND}; __run(50)`],
  ['chieu', `__until(s => s.phase === 'chieu'); __run(230)`],
  ['dem', `(() => { const { w, s } = loa.sim; for (let i = 0; i < 60; i++) w.dead.fall(i % 6 ? 'bo' : 'ky', Math.sin(i * 2.4) * (10 + i * .4), 26 + Math.cos(i * 2.4) * (6 + i * .2), i) })(); loa.sim.next(); if (loa.sim.s.phase === 'chieu') loa.sim.next(); __run(230); ${come(9)}; ${STAND}; __run(40)`],
  ['rang-dong', `__until(s => s.phase === 'rangDong'); __run(100)`],
  ['trum', `loa.startAt(8); __zero(); loa.sim.horn(); __run(200); __until(s => { const i = s.chiefs.length ? loa.sim.w.army.row(s.chiefs[0].id) : -1; return i >= 0 && Math.hypot(s.foes.x[i], s.foes.z[i]) < 38 }); ${STAND}; __run(70)`],
  ['cay', `loa.startAt(6); __run(20); loa.show('cay'); __run(20)`],
  ['tuong', `loa.show('tuong'); __run(20)`],
]
try {
  const p = await browser.newPage(); p.on('pageerror', e => console.log('[pageerror]', String(e.stack ?? e).slice(0, 500)))
  p.on('console', m => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 300)) })
  await p.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: touch, hasTouch: touch }); await p.evaluateOnNewDocument(STILL)
  await p.setRequestInterception(true)
  // the rehearsal behind the waiting page leaves the camera and the animals somewhere else each time
  p.on('request', async q => { if (!q.url().includes('/src/loa/game.ts')) return q.continue(); const r = await fetch(q.url()); q.respond({ status: 200, contentType: 'text/javascript', body: (await r.text()).replace('await this.rehearse(breathe)', '') }) })
  await p.goto(url); await p.waitForFunction('window.__ready', { timeout: 60000 }); await p.evaluate(GO)
  let n = 0
  for (const [name, js] of SHOTS) {
    // a moment may build on the one before it
    await p.evaluate(`(() => { ${js} })()`).catch(e => console.log('[do]', name, String(e).slice(0, 400)))
    if (only.length && !only.includes(name)) continue
    n++
    const file = `${dir}/${set}-${name}.png`
    if (flag('world')) writeFileSync(file, Buffer.from((await p.evaluate(`(__run(1), loa.view.stage.renderer.domElement.toDataURL('image/png'))`)).split(',')[1], 'base64'))
    else { await p.evaluate('__run(1)'); await new Promise(r => setTimeout(r, 450)); await p.evaluate('__run(1)'); await p.screenshot({ path: file }) }
  }
  console.log(set, n, 'pictures in', dir)
} finally { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
