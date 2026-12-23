// The same moments of the game, frozen and photographed, so that two versions can be laid side by side.
//   node tools/look.mjs http://localhost:3000/ .shots/look/moi [desk|phone|film] [scale]
//   python tools/look.py .shots/look/cu .shots/look/moi      compares two folders
import puppeteer from 'puppeteer-core'
import { mkdirSync, writeFileSync } from 'node:fs'

const [url = 'http://localhost:3000/', dir = '.shots/look/moi', set = 'desk', scale = ''] = process.argv.slice(2)
mkdirSync(dir, { recursive: true })
const [w, h, dpr] = set === 'phone' ? [390, 844, 2] : [1280, 720, 1]
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`] })
// everything that differs from one run to the next is held still
const STILL = `(() => {
  const raf = window.requestAnimationFrame.bind(window), now = Date.now.bind(Date); let seed = 1
  window.requestAnimationFrame = f => window.__hold || f.name === 'loop' ? (window.__next = f, 0) : raf(f)   // the game's own loop never starts
  window.__freeze = () => { window.__hold = true; seed = 7; Date.now = () => 1.7e12 }
  // flat: every die shows the same face, so that two versions that throw a different number of dice still agree
  Math.random = ${process.argv.includes('flat')} ? () => window.__hold ? 0.43 : (seed = (seed * 16807) % 2147483647) / 2147483647 : () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
})()`
const GO = `(async () => {
  __freeze(); await new Promise(r => setTimeout(r, 120))
  // the film follows its sound when it has one: here it never has
  g0: { const s = giuNuoc.sound; s.poem = () => -1; Object.defineProperty(s, 'coming', { get: () => false }); s.update = () => {} }
  const { U } = await import('/src/render/uber.ts'), g = giuNuoc, v = g.view
  g.settings.quality = 'cao'; g.applySettings(); v.shakes = false
  if (${scale || 0}) { v.stage.scale = ${scale || 0}; v.resize() }
  window.__run = n => { for (let i = 0; i < n; i++) { g.sim.s.drumHp = g.sim.s.drumMax; g.frame(1 / 60) } }
  window.__shot = () => { g.view.shakes = false; __run(1); return v.stage.renderer.domElement.toDataURL('image/png') }
  window.__zero = () => { U.uTime.value = 100; v.time = 50; __freeze() }
})()`
const SHOTS = {
  desk: [
    ['man-dau', `__zero(); __run(5)`], ['ngay', `giuNuoc.startAt(4); __zero(); __run(150)`],
    ['dat-nha', `giuNuoc.sim.s.res && Object.assign(giuNuoc.sim.s.res, { tre: 400, da: 400, dong: 400, tom: 400 }); giuNuoc.plan('choiNo'); __run(40)`],
    ['hoang-hon', `giuNuoc.plan(null); giuNuoc.sim.strike(); __run(70)`], ['dem', `for (let i = 0; i < 60 * 24; i++) { giuNuoc.sim.s.drumHp = giuNuoc.sim.s.drumMax; giuNuoc.sim.step(1 / 60) } giuNuoc.sim.drain(); __run(60)`],
    ['trum', `giuNuoc.startAt(5); __zero(); giuNuoc.sim.strike(); __run(10); for (let i = 0; i < 60 * 46; i++) { giuNuoc.sim.s.drumHp = giuNuoc.sim.s.drumMax; giuNuoc.sim.step(1 / 60) } giuNuoc.sim.drain(); __run(60)`],
  ],
  film: [['p03', `giuNuoc.start(); __zero(); __run(72 + 180)`], ...[7, 10, 14, 20, 23, 26, 29, 32, 34, 37].map((t, i, a) => [`p${String(t).padStart(2, '0')}`, `__run(${(t - (a[i - 1] ?? 3)) * 60 - 1})`])],
}
SHOTS.phone = [SHOTS.desk[0], SHOTS.desk[1], SHOTS.desk[3], SHOTS.desk[4], SHOTS.desk[5]]
try {
  const p = await browser.newPage(); p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)))
  await p.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: set === 'phone', hasTouch: set === 'phone' }); await p.evaluateOnNewDocument(STILL)
  await p.setRequestInterception(true)
  // the rehearsal behind the loading page leaves the camera and the animals somewhere else each time
  p.on('request', async q => { if (!q.url().includes('/src/game/game.ts')) return q.continue(); const r = await fetch(q.url()); q.respond({ status: 200, contentType: 'text/javascript', body: (await r.text()).replace('await this.rehearse()', '') }) })
  await p.goto(url); await p.waitForFunction('window.__ready', { timeout: 60000 }); await p.evaluate(GO)
  for (const [name, js] of SHOTS[set]) { await p.evaluate(`(() => { ${js} })()`); writeFileSync(`${dir}/${set}-${name}.png`, Buffer.from((await p.evaluate('__shot()')).split(',')[1], 'base64')) }
  console.log(set, SHOTS[set].length, 'pictures in', dir)
} finally { await browser.close() }
