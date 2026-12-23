// How smooth the game is when the processor is several times slower, on the busiest nights, with the bot playing.
//   node tools/perf.mjs http://localhost:3000/ 390x844 [slowdown] [night] [--mobile]
import puppeteer from 'puppeteer-core'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [base, size, slow = '4', night = '5'] = process.argv.slice(2), [w, h] = size.split('x').map(Number), mobile = process.argv.includes('--mobile')
const profile = mkdtempSync(join(tmpdir(), 'gn-perf-'))
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`],
})
try {
  const page = await browser.newPage()
  await page.setViewport({ width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile })
  const t0 = Date.now()
  await page.goto(base, { waitUntil: 'load', timeout: 45000 })
  await page.waitForFunction('window.__ready === true', { timeout: 40000 })
  const open = Date.now() - t0
  await page.evaluate(`giuNuoc.startAt(${night}); giuNuoc.sim.strike()`)
  await page.waitForFunction(`giuNuoc.sim.s.phase === 'dem'`, { timeout: 30000 })
  // straight to the crowd: the drum cannot fall while the clock is being read
  await page.evaluate(`(() => { const g = giuNuoc; for (let i = 0; i < 60 * 44; i++) { g.sim.s.drumHp = g.sim.s.drumMax; g.sim.step(1 / 60) } g.sim.drain() })()`)
  const cdp = await page.createCDPSession()
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) })
  const v = await page.evaluate(`new Promise(done => {
    const g = giuNuoc, gaps = []; let last = 0, work = 0
    const f = g.frame.bind(g); g.frame = dt => { const t = performance.now(); g.sim.s.drumHp = g.sim.s.drumMax; f(dt); work += performance.now() - t }
    const tick = t => { if (last) gaps.push(t - last); last = t; if (gaps.length && t - start > 9000) { gaps.sort((a, b) => a - b); done({ frames: gaps.length, fps: +(gaps.length / 9).toFixed(1), median: +gaps[gaps.length >> 1].toFixed(1), p95: +gaps[Math.floor(gaps.length * .95)].toFixed(1), worst: +gaps.at(-1).toFixed(0), jsPerFrame: +(work / gaps.length).toFixed(1), quality: g.level, foes: g.sim.s.enemies.length }) } else requestAnimationFrame(tick) }
    const start = performance.now(); requestAnimationFrame(tick)
  })`)
  console.log(`${size} x${slow} night ${night}: opens in ${open} ms,`, JSON.stringify(v))
} finally { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
