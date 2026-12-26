// Every frame of Loa Thành that came late, and what the script was doing just then, at the screen's own pace.
//   node tools/loa-hitch.mjs [url] [1920x1080] [dpr] [slowdown] [part ...]      parts: mo sang di giac chieu dem trum cuoi
//   mo the title; sang the first morning; di a run across the land; giac, chieu, dem a day with a citadel; trum Ô Mã Nhi; cuoi the great army
import puppeteer from 'puppeteer-core'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [url = 'http://localhost:3000/loa.html', size = '1920x1080', dpr = '1', slow = '1', ...only] = process.argv.slice(2), [w, h] = size.split('x').map(Number), touch = w < 600 || h < 500
const wait = ms => new Promise(r => setTimeout(r, ms)), profile = mkdtempSync(join(tmpdir(), 'loa-hitch-'))
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`] })
// the citadel stands whatever happens, and somebody holds the button down: the fight has to be seen, not won
const HOLD = `(() => { const F = loa.frame.bind(loa); loa.frame = dt => {
  const { s, w } = loa.sim, f = s.works.find(b => b.kind === 'loi'); if (f && loa.screen === 'choi') { f.hp = f.maxHp; s.self.hp = s.self.maxHp }
  if (window.__walk) loa.input.setStick(Math.cos(s.time * 0.16), Math.sin(s.time * 0.16))
  if (window.__fight) { const i = w.army.nearest(s.self.x, s.self.z, 30); loa.input.setFire(i >= 0); if (s.self.keys[0] && !(s.self.cds[s.self.keys[0]] > 0)) loa.input.skill(0, 'down', 0, 0), loa.input.skill(0, 'up', 0, 0) }
  F(dt) } })()`
const day = (n, more = '') => `loa.startAt(${n}); window.__fight = true; loa.sim.s.self.points += 9; for (const t of ['v_cung', 'v_muaTen']) loa.sim.learn('self', t); ${more}`
const STEP = {
  mo: [``, 5000],
  sang: [`loa.startAt(1)`, 6000],
  di: [`loa.startAt(1); window.__walk = true`, 12000],
  giac: [`window.__walk = false; ${day(4, 'setTimeout(() => loa.sim.horn(), 800)')}`, 26000],
  chieu: [`(() => { const { s, w } = loa.sim; w.army.rout('rut'); for (let i = 0; i < 160; i++) w.dead.fall(i % 6 ? 'bo' : 'ky', Math.sin(i * 2.4) * (12 + i * .12), Math.cos(i * 2.4) * (24 + i * .1), i); s.left = 0; s.toCome = 0 })()`, 9000],
  dem: [`loa.sim.s.left = Math.min(loa.sim.s.left, 0.1)`, 16000],
  trum: [day(8, 'setTimeout(() => loa.sim.horn(), 800)'), 34000],
  cuoi: [day(10, 'setTimeout(() => loa.sim.horn(), 800)'), 45000],
}
try {
  const page = await browser.newPage(); page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)))
  await page.setViewport({ width: w, height: h, deviceScaleFactor: +dpr, isMobile: touch, hasTouch: touch })
  await page.goto(url); await page.waitForFunction('window.__ready', { timeout: 60000, polling: 20 })
  const c = await page.createCDPSession(); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 250 })
  if (+slow > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: +slow })
  await page.evaluate(HOLD)
  console.log(`${url.slice(0, 60)} ${size} x${dpr}, processor ${slow} times slower`)
  for (const k of only.length ? only : ['mo', 'sang', 'di', 'giac', 'chieu', 'dem', 'trum']) {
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
    console.log(`\n== ${k}: ${Math.round(1000 * d.length / d.reduce((a, b) => a + b, 0))} fps; median ${q(.5)}, 99% ${q(.99)}, worst ${q(1)} ms; ${await page.evaluate('loa.sim.s.foes.n')} foes, step ${await page.evaluate('loa.pacer.level')}; ${late.length} late frames (over ${limit.toFixed(0)} ms), ${late.filter(g => g[0] > 33).length} over 33 ms`)
    for (const [ms, a, b] of late.slice(0, 9)) {
      const m = new Map(); let busy = 0
      for (const [t, id, dt] of at) if (t > a && t <= b) {
        let q = by.get(id); if (/^\((idle|root)\)/.test(q.callFrame.functionName)) continue
        busy += dt; const seen = new Set()
        while (q) { const f = q.callFrame, s = f.functionName + (f.url ? ` ${f.url.split('/').pop().split('?')[0]}` : ''); if (f.functionName && !/^\(root|^loop|^frame |^g\.frame|loa\.frame|loa\.sound/.test(s) && !seen.has(s)) { seen.add(s); m.set(s, (m.get(s) ?? 0) + dt) } q = by.get(up.get(q.id)) }
      }
      console.log(`  ${ms.toFixed(0).padStart(4)} ms at ${((a - first) / 1e6).toFixed(1).padStart(5)} s, script ${(busy / 1000).toFixed(0)}: ${[...m].sort((x, y) => y[1] - x[1]).slice(0, 7).map(([s, v]) => `${s} ${(v / 1000).toFixed(0)}`).join(', ')}`)
    }
  }
} finally { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
