// Where one frame goes: time on the graphics card for every pass, time in the script, and frames per second with the screen's own limit taken off.
//   node tools/gpu.mjs [url] [1920x1080] [dpr] [scene ...] [--soft]      scenes: mo phim ngay dem trum
// --77: as coarse as a telephone starts. --soft draws without a graphics card at all: slow in the way a weak telephone is slow, so it shows what really got lighter.
import puppeteer from 'puppeteer-core'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [url = 'http://localhost:3000/', size = '1920x1080', dpr = '1', ...want] = process.argv.slice(2).filter(a => !a.startsWith('--')), soft = process.argv.includes('--soft'), coarse = process.argv.includes('--77'), [w, h] = size.split('x').map(Number), touch = w < 600 || h < 500
const scenes = want.length ? want : ['mo', 'phim', 'ngay', 'dem', 'trum'], wait = ms => new Promise(r => setTimeout(r, ms))
const profile = mkdtempSync(join(tmpdir(), 'gn-gpu-'))
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile,
  args: [...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu']), '--ignore-gpu-blocklist', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync', `--window-size=${w},${h}`],
})
const HOOK = `(() => {
  const g = giuNuoc, r = g.view.stage.renderer, st = g.view.stage, gl = r.getContext(), X = gl.getExtension('EXT_disjoint_timer_query_webgl2')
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
    const t = performance.now(); g.sim.s.drumHp = g.sim.s.drumMax; F(dt)
    if (window.__soft) { r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)) } // wait until it is really drawn
    if (T.on || T.clock) { T.js += performance.now() - t; T.frames++; T.calls += r.info.render.calls; T.tris += r.info.render.triangles; if (T.last) T.gaps.push(t - T.last); T.last = t }
    for (let i = 0; i < T.open.length; ) { const [k, q] = T.open[i]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break; T.sum[k] = (T.sum[k] ?? 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; free.push(q); T.open.shift() }
  }
})()`
const SCENE = {
  mo: ['', `giuNuoc.now === 'mo'`],
  phim: [`giuNuoc.start()`, `giuNuoc.film`],
  ngay: [`giuNuoc.startAt(4)`, `giuNuoc.sim.s.phase === 'ngay'`],
  dem: [`giuNuoc.startAt(4); giuNuoc.sim.strike(); for (let i = 0; i < 400; i++) giuNuoc.sim.step(1 / 60)`, `giuNuoc.sim.s.phase === 'dem'`],
  trum: [`giuNuoc.startAt(5); giuNuoc.sim.strike(); for (let i = 0; i < 400; i++) giuNuoc.sim.step(1 / 60)`, `giuNuoc.sim.s.phase === 'dem'`],
}
const CROWD = n => `(() => { const g = giuNuoc; for (let i = 0; i < 60 * ${n}; i++) { g.sim.s.drumHp = g.sim.s.drumMax; g.sim.step(1 / 60) } g.sim.drain(); g.view.stage.mComp.uniforms.uTime.value += 8 })()`
try {
  const page = await browser.newPage(); page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)))
  await page.setViewport({ width: w, height: h, deviceScaleFactor: +dpr, isMobile: touch, hasTouch: touch })
  await page.goto(url); await page.waitForFunction('window.__ready', { timeout: 40000 }); await page.evaluate(`giuNuoc.settings.quality = 'cao'; giuNuoc.applySettings(); if (${coarse}) giuNuoc.view.setQuality({ scale: 0.77, shadowEvery: 2, fx: 0.75 })`); await wait(1500); await page.evaluate(`window.__soft = ${soft}`); await page.evaluate(HOOK)
  console.log(`${url}  ${size} x${dpr}  drawn at ${await page.evaluate(`giuNuoc.view.stage.rtG.width + 'x' + giuNuoc.view.stage.rtG.height`)}`)
  for (const k of scenes) {
    if (SCENE[k][0]) await page.evaluate(SCENE[k][0])
    await page.waitForFunction(SCENE[k][1], { timeout: 20000, polling: 50 })
    if (k === 'dem' || k === 'trum') await page.evaluate(CROWD(k === 'dem' ? 26 : 44))
    if (k === 'phim') await wait(5500)
    await wait(1500)
    await page.evaluate(`Object.assign(__T, { on: false, clock: true, sum: {}, js: 0, frames: 0, calls: 0, tris: 0, gaps: [], last: 0 })`); await wait(soft ? 5000 : 1800)
    const c = await page.evaluate(`(() => { const T = __T, g = T.gaps.slice().sort((a, b) => a - b); T.clock = false; return { fps: +(T.gaps.length / (T.gaps.reduce((a, b) => a + b, 0) / 1000)).toFixed(2), p99: +(g[Math.floor(g.length * .99)] ?? 0).toFixed(1), js: +(T.js / T.frames).toFixed(2), calls: Math.round(T.calls / T.frames), tris: Math.round(T.tris / T.frames / 1000) } })()`)
    if (soft) { console.log(k.padEnd(5), `${(1000 / c.fps).toFixed(0)} ms a frame, ${c.calls} calls, ${c.tris}k triangles |`, await page.evaluate(`Object.entries(__T.sum).map(([k, v]) => k + ' ' + (v / __T.frames).toFixed(0)).join(', ')`)); continue }
    await page.evaluate(`Object.assign(__T, { on: true, sum: {}, frames: 0, js: 0 })`); await wait(1500)
    const v = await page.evaluate(`(() => { const T = __T; T.on = false; const o = {}; let s = 0; for (const k in T.sum) { o[k] = +(T.sum[k] / T.frames).toFixed(2); s += T.sum[k] / T.frames } return { gpu: +s.toFixed(2), ...o } })()`)
    console.log(k.padEnd(5), `${c.fps} fps, slowest 1% ${c.p99} ms | script ${c.js} ms, ${c.calls} calls, ${c.tris}k triangles | card`, JSON.stringify(v).replace(/"/g, ''))
  }
} finally { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
