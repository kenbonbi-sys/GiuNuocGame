// Where one frame of Loa Thành goes: the card pass by pass, the script part by part, with the screen's own limit taken off.
//   node tools/loa-gpu.mjs [url] [1920x1080] [dpr] [slowdown] [scene ...]      scenes: mo ngay q800 q2000 q10000 q24000 dem (as many as the machine is let lead, see drill.ts)
//   --capped at the screen's own pace, where the script never waits for the card; --who which functions take the time (names only on the dev server)
import puppeteer from 'puppeteer-core'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [url = 'http://localhost:3000/loa.html', size = '1920x1080', dpr = '1', slow = '1', ...want] = process.argv.slice(2).filter(a => !a.startsWith('--')), capped = process.argv.includes('--capped'), who = process.argv.includes('--who'), [w, h] = size.split('x').map(Number), touch = w < 600 || h < 500, wait = ms => new Promise(r => setTimeout(r, ms))
const profile = mkdtempSync(join(tmpdir(), 'loa-gpu-'))
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...(capped ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync']), `--window-size=${w},${h}`] })
const HOOK = `(() => {
  const g = loa, r = g.view.stage.renderer, st = g.view.stage, gl = r.getContext(), X = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const T = window.__T = { on: false, open: [], sum: {}, n: 0, js: 0, frames: 0, calls: 0, tris: 0, gaps: [] }
  const free = [], R = r.render.bind(r)
  const name = (scene, cam) => {
    const t = r.getRenderTarget()
    if (scene === st.scene) return t === st.rtS || (t && t.width === t.height && t.width >= 1024) ? 'shadow' : 'land'
    if (scene === st.fx) return 'effects'
    if (scene !== st.quad) return 'other'
    const m = scene.material
    return m.uniforms === st.mComp.uniforms ? 'composite' : m === st.mMerge ? 'merge' : m === st.mFxaa ? 'fxaa' : 'bloom'
  }
  r.render = (scene, cam) => {
    if (window.__soft) { if (!T.clock) return R(scene, cam); const k = name(scene, cam), t = performance.now(); R(scene, cam); const half = r.getRenderTarget()?.texture.type === 1016; gl.readPixels(0, 0, 1, 1, gl.RGBA, half ? gl.FLOAT : gl.UNSIGNED_BYTE, half ? new Float32Array(4) : new Uint8Array(4)); T.sum[k] = (T.sum[k] ?? 0) + performance.now() - t; return }
    if (!T.on || !X) return R(scene, cam)
    const q = free.pop() ?? gl.createQuery(), k = name(scene, cam)
    gl.beginQuery(X.TIME_ELAPSED_EXT, q); R(scene, cam); gl.endQuery(X.TIME_ELAPSED_EXT); T.open.push([k, q])
  }
  const F = g.frame.bind(g)
  g.frame = dt => {
    const t = performance.now(); F(dt)
    if (window.__soft) { r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)) } // wait until it is really drawn
    if (T.on || T.clock) { T.js += performance.now() - t; T.frames++; T.calls += r.info.render.calls; T.tris += r.info.render.triangles; if (T.last) T.gaps.push(t - T.last); T.last = t }
    for (let i = 0; i < T.open.length; ) { const [k, q] = T.open[i]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break; T.sum[k] = (T.sum[k] ?? 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; free.push(q); T.open.shift() }
  }
})()`

// who works in the script, and how long
const PARTS = `(() => {
  const g = loa, P = window.__P = {}, tap = (o, k, n) => { if (!o || typeof o[k] !== 'function' || o[k].tapped) return; const f = o[k].bind(o); o[k] = (...a) => { const t = performance.now(); try { return f(...a) } finally { P[n] = (P[n] ?? 0) + performance.now() - t } }; o[k].tapped = true }
  window.__tap = () => { const v = g.view, s = g.sim; tap(s, 'step', 'rules'); for (const k of ['army', 'fire', 'dead', 'band', 'town', 'grid']) tap(s.w[k], 'step', ' ' + k); tap(v, 'update', 'view'); tap(v.crowd, 'sync', ' crowd'); tap(v.people, 'sync', ' people'); tap(v.works, 'sync', ' works'); tap(v.wilds, 'sync', ' wilds'); tap(v.fx, 'update', ' fx'); tap(v.stage, 'render', ' stage'); tap(g.ui, 'update', 'interface'); tap(g.sound, 'update', 'sound') }
})()`
const HORDE = n => `(() => { const g = loa, w = g.sim.w, s = w.s; window.__want = ${n}; if (window.__keep) return; window.__keep = setInterval(() => { const g = loa, w = g.sim.w, s = w.s; for (const x of s.works) if (!x.ruined) x.hp = x.maxHp; s.self.hp = s.self.maxHp; s.left = Math.max(s.left, 60); const want = Math.min(window.__want, w.army.most ?? 1e9), many = want > 3000; for (let i = 0; i < (many ? 60 : 12) && s.foes.n < want; i++) { const a = Math.random() * 6.3, r = 34 + (many ? Math.sqrt(Math.random()) * 84 : Math.random() * 40); w.army.spawn(i % 5 ? 'bo' : i % 2 ? 'cung' : 'khien', Math.min(60, want - s.foes.n), Math.sin(a) * r, Math.cos(a) * r, 8) } }, 200) })()`
const SCENE = {
  mo: ['', 1500], ngay: ['loa.startAt(10)', 2500],
  q800: [`loa.sim.horn(); ${HORDE(800)}`, 6000], q2000: [HORDE(2000), 6000], q10000: [HORDE(10000), 9000], q24000: [HORDE(24000), 14000],
  dem: [`loa.sim.s.phase = 'dem'; loa.sim.s.t = 0; loa.sim.s.left = 60; loa.sim.w.say({ t: 'pha', phase: 'dem', day: 10 })`, 6000],
}
try {
  const page = await browser.newPage(); page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)))
  await page.setViewport({ width: w, height: h, deviceScaleFactor: +dpr, isMobile: touch, hasTouch: touch })
  await page.goto(url); await page.waitForFunction('window.__ready', { timeout: 60000 })
  await page.evaluate(`if (!${touch}) { loa.settings.quality = 'cao'; loa.applySettings() } else { loa.settings.quality = 'cao'; loa.applySettings(); loa.view.setQuality({ scale: 0.77, shadowEvery: 2, fx: 0.75 }) }`)
  if (+slow > 1) { const c = await page.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: +slow }) }
  await page.evaluate(HOOK); await page.evaluate(PARTS)
  console.log(`${size} x${dpr}, processor ${slow} times slower, drawn at ${await page.evaluate(`loa.view.stage.rtG.width + 'x' + loa.view.stage.rtG.height`)}`)
  for (const k of want.length ? want : ['mo', 'ngay', 'q800', 'q2000', 'dem']) {
    if (SCENE[k][0]) await page.evaluate(SCENE[k][0])
    await wait(SCENE[k][1]); await page.evaluate('__tap()')
    await page.evaluate(`for (const n in __P) __P[n] = 0; Object.assign(__T, { on: false, clock: true, sum: {}, js: 0, frames: 0, calls: 0, tris: 0, gaps: [], last: 0 })`); await wait(3000)
    const c = await page.evaluate(`(() => { const T = __T, g = T.gaps.slice().sort((a, b) => a - b), o = {}; T.clock = false; for (const n in __P) { const v = __P[n] / T.frames; if (v > 0.03) o[n] = +v.toFixed(2) } return { foes: loa.sim.s.foes.n, seen: loa.view.crowd.drawn, look: loa.drill?.level, step: +(loa.drill?.cost ?? 0).toFixed(1), fps: Math.round(T.gaps.length / (T.gaps.reduce((a, b) => a + b, 0) / 1000)), p99: +(g[Math.floor(g.length * .99)] ?? 0).toFixed(1), js: +(T.js / T.frames).toFixed(2), calls: Math.round(T.calls / T.frames), tris: Math.round(T.tris / T.frames / 1000), o } })()`)
    if (who) {
      const d = await page.createCDPSession(); await d.send('Profiler.enable'); await d.send('Profiler.setSamplingInterval', { interval: 200 }); await d.send('Profiler.start'); await wait(3000)
      const { profile: q } = await d.send('Profiler.stop'), own = {}, by = new Map(q.nodes.map(n => [n.id, n]))
      q.samples.forEach((id, i) => { const f = by.get(id).callFrame, n = `${f.functionName || '?'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; own[n] = (own[n] ?? 0) + q.timeDeltas[i] })
      const all = q.endTime - q.startTime; console.log(Object.entries(own).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([n, v]) => `         ${((v / all) * 100).toFixed(1).padStart(5)}% ${n}`).join('\n'))
    }
    await page.evaluate(`Object.assign(__T, { on: true, sum: {}, frames: 0, js: 0 })`); await wait(1500)
    const v = await page.evaluate(`(() => { const T = __T; T.on = false; const o = {}; let s = 0; for (const k in T.sum) { o[k] = +(T.sum[k] / T.frames).toFixed(2); s += T.sum[k] / T.frames } return { all: +s.toFixed(2), ...o } })()`)
    const flat = q => JSON.stringify(q).replace(/"/g, '').replace(/,/g, ', ')
    console.log(`${k.padEnd(6)} ${c.foes} foes, ${c.seen} in the picture | look ${c.look}, a step ${c.step} ms | ${c.fps} fps, slowest 1% ${c.p99} ms | ${c.calls} calls, ${c.tris}k triangles\n       card   ${flat(v)}\n       script ${c.js} ms ${flat(c.o)}`)
  }
  const m = await page.evaluate(`({ heap: Math.round(performance.memory.usedJSHeapSize / 1e6), tex: loa.view.stage.renderer.info.memory.textures, geo: loa.view.stage.renderer.info.memory.geometries })`)
  console.log('memory', JSON.stringify(m))
} finally { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
