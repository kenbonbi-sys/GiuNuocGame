// Every frame that came late, and what the script was doing just then. Plays from the opening of the page into the night at the screen's own pace.
//   node tools/hitch.mjs [url] [1920x1080] [dpr] [slowdown] [part ...]      parts: mo phim ngay dem trum
import puppeteer from 'puppeteer-core'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [url = 'http://localhost:3000/', size = '1920x1080', dpr = '1', slow = '1', ...only] = process.argv.slice(2), [w, h] = size.split('x').map(Number), touch = w < 600 || h < 500
const wait = ms => new Promise(r => setTimeout(r, ms)), profile = mkdtempSync(join(tmpdir(), 'gn-hitch-'))
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`] })
const STEP = {
  mo: [``, 5000],
  phim: [`giuNuoc.start()`, 38500],
  ngay: [`giuNuoc.now === 'tho' ? giuNuoc.begin() : giuNuoc.startAt(1)`, 6000],
  dem: [`giuNuoc.sim.strike()`, 16000],
  trum: [`giuNuoc.startAt(5); setTimeout(() => giuNuoc.sim.strike(), 2500)`, 22000],
}
try {
  const page = await browser.newPage(); page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)))
  await page.setViewport({ width: w, height: h, deviceScaleFactor: +dpr, isMobile: touch, hasTouch: touch })
  await page.goto(url); await page.waitForFunction('window.__ready', { timeout: 60000, polling: 20 })
  const c = await page.createCDPSession(); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 250 })
  if (+slow > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: +slow })
  await page.evaluate(`(() => { const F = giuNuoc.frame.bind(giuNuoc); giuNuoc.frame = dt => { giuNuoc.sim.s.drumHp = giuNuoc.sim.s.drumMax; F(dt) } })()`)
  console.log(`${url.slice(0, 60)} ${size} x${dpr}, processor ${slow} times slower`)
  for (const k of only.length ? only : ['mo', 'phim', 'ngay', 'dem', 'trum']) {
    const events = [], on = e => events.push(...e.value); c.on('Tracing.dataCollected', on)
    await c.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline'] } })
    await c.send('Profiler.start'); await wait(60); if (STEP[k][0]) await page.evaluate(STEP[k][0])
    await wait(STEP[k][1])
    const { profile: P } = await c.send('Profiler.stop'), done = new Promise(r => c.once('Tracing.tracingComplete', r)); await c.send('Tracing.end'); await done; c.off('Tracing.dataCollected', on)
    const by = new Map(P.nodes.map(q => [q.id, q])), up = new Map(); for (const q of P.nodes) for (const j of q.children ?? []) up.set(j, q.id)
    const at = []; let t = P.startTime; P.timeDeltas.forEach((d, i) => { t += d; at.push([t, P.samples[i], d]) })
    const fires = events.filter(e => e.name === 'FireAnimationFrame').map(e => e.ts).sort((a, b) => a - b), uniq = fires.filter((v, i) => !i || v - fires[i - 1] > 900)
    const first = P.startTime + 150000, gaps = uniq.slice(1).map((v, i) => [(v - uniq[i]) / 1000, uniq[i], v]).filter(g => g[1] > first), d = gaps.map(g => g[0]).sort((a, b) => a - b)
    const q = f => d[Math.min(d.length - 1, Math.floor(d.length * f))]?.toFixed(1), limit = Math.max(12, +q(.5) * 1.9), late = gaps.filter(g => g[0] > limit).sort((a, b) => b[0] - a[0])
    console.log(`\n== ${k}: ${Math.round(1000 * d.length / d.reduce((a, b) => a + b, 0))} fps; median ${q(.5)}, 99% ${q(.99)}, worst ${q(1)} ms; ${late.length} late frames (over ${limit.toFixed(0)} ms), ${late.filter(g => g[0] > 33).length} over 33 ms`)
    for (const [ms, a, b] of late.slice(0, 9)) {
      const m = new Map(); let busy = 0
      for (const [t, id, dt] of at) if (t > a && t <= b) {
        let q = by.get(id); if (/^\((idle|root)\)/.test(q.callFrame.functionName)) continue
        busy += dt; const seen = new Set()
        while (q) { const f = q.callFrame, s = f.functionName + (f.url ? ` ${f.url.split('/').pop().split('?')[0]}` : ''); if (f.functionName && !/^\(root|^loop|^frame |^g\.frame|giuNuoc\.frame/.test(s) && !seen.has(s)) { seen.add(s); m.set(s, (m.get(s) ?? 0) + dt) } q = by.get(up.get(q.id)) }
      }
      console.log(`  ${ms.toFixed(0).padStart(4)} ms at ${((a - first) / 1e6).toFixed(1).padStart(5)} s, script ${(busy / 1000).toFixed(0)}: ${[...m].sort((x, y) => y[1] - x[1]).slice(0, 7).map(([s, v]) => `${s} ${(v / 1000).toFixed(0)}`).join(', ')}`)
    }
  }
} finally { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
