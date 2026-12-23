// What the script spends its time on, function by function, what the browser does besides, and where the long frames come from.
//   node tools/cpu.mjs [url] [390x844] [dpr] [scene] [seconds] [slowdown]      scenes as in gpu.mjs, and chieu: nightfall
import puppeteer from 'puppeteer-core'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [url = 'http://localhost:3000/', size = '390x844', dpr = '3', scene = 'trum', sec = '4', slow = '1'] = process.argv.slice(2), [w, h] = size.split('x').map(Number), touch = w < 600 || h < 500
const wait = ms => new Promise(r => setTimeout(r, ms)), profile = mkdtempSync(join(tmpdir(), 'gn-cpu-'))
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`] })
try {
  const page = await browser.newPage(); await page.setViewport({ width: w, height: h, deviceScaleFactor: +dpr, isMobile: touch, hasTouch: touch })
  await page.goto(url); await page.waitForFunction('window.__ready', { timeout: 40000 }); await wait(1200)
  if (scene === 'ngay') await page.evaluate(`giuNuoc.startAt(4)`)
  if (scene === 'dem' || scene === 'trum') {
    await page.evaluate(`giuNuoc.startAt(${scene === 'dem' ? 4 : 5}); giuNuoc.sim.strike()`); await page.waitForFunction(`giuNuoc.sim.s.phase === 'dem'`, { timeout: 20000 })
    await page.evaluate(`(() => { const g = giuNuoc; for (let i = 0; i < 60 * ${scene === 'dem' ? 26 : 44}; i++) { g.sim.s.drumHp = g.sim.s.drumMax; g.sim.step(1 / 60) } g.sim.drain(); const F = g.frame.bind(g); g.frame = dt => { g.sim.s.drumHp = g.sim.s.drumMax; F(dt) } })()`)
  }
  if (scene === 'chieu') { await page.evaluate(`giuNuoc.startAt(4)`); await wait(3000); await page.evaluate(`giuNuoc.sim.strike()`) } else await wait(1500)
  await page.evaluate(`window.__f = 0; (function k() { __f++; requestAnimationFrame(k) })()`)
  const c = await page.createCDPSession(); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 100 })
  const events = []; c.on('Tracing.dataCollected', e => events.push(...e.value))
  await c.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'blink.user_timing'] } })
  if (+slow > 1) await page.emulateCPUThrottling(+slow)
  await c.send('Profiler.start'); const f0 = await page.evaluate('__f'); await wait(+sec * 1000); const f1 = await page.evaluate('__f')
  const { profile: P } = await c.send('Profiler.stop'); const done = new Promise(r => c.once('Tracing.tracingComplete', r)); await c.send('Tracing.end'); await done
  const n = f1 - f0, by = new Map(P.nodes.map(q => [q.id, q])), self = new Map(), all = new Map(), up = new Map()
  for (const q of P.nodes) for (const k of q.children ?? []) up.set(k, q.id)
  P.samples.forEach((id, i) => {
    const d = P.timeDeltas[i] / 1000, seen = new Set(), nm = q => `${q.callFrame.functionName || '?'} ${q.callFrame.url.split('/').pop().split('?')[0]}:${q.callFrame.lineNumber + 1}`
    let q = by.get(id); self.set(nm(q), (self.get(nm(q)) ?? 0) + d)
    while (q) { const k = nm(q); if (!seen.has(k)) { seen.add(k); all.set(k, (all.get(k) ?? 0) + d) } q = by.get(up.get(q.id)) }
  })
  const top = (m, k) => [...m].filter(([s]) => !/^\((idle|root|program)\)/.test(s)).sort((a, b) => b[1] - a[1]).slice(0, k).map(([s, v]) => `  ${(v / n).toFixed(3).padStart(7)}  ${s}`).join('\n')
  console.log(`${scene} ${size}: ${n} frames in ${sec} s; milliseconds per frame\n-- with everything inside`); console.log(top(all, 46)); console.log('-- alone'); console.log(top(self, 26))
  // the page's own thread
  const main = events.find(e => e.name === 'FunctionCall')?.tid, pid = events.find(e => e.name === 'FunctionCall')?.pid, sum = {}
  for (const e of events) if (e.ph === 'X' && e.tid === main && e.pid === pid) (sum[e.name] ??= [0, 0, 0], sum[e.name][0] += e.dur / 1000, sum[e.name][1]++, sum[e.name][2] = Math.max(sum[e.name][2], e.dur / 1000))
  console.log('-- the browser, same thread: ms per frame, times per frame, longest'); console.log(Object.entries(sum).sort((a, b) => b[1][0] - a[1][0]).slice(0, 20).map(([k, v]) => `  ${(v[0] / n).toFixed(3).padStart(7)} ${(v[1] / n).toFixed(1).padStart(6)} ${v[2].toFixed(1).padStart(7)}  ${k}`).join('\n'))
} finally { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
