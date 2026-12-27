// Out into the country with a picture: walks from Cổ Loa toward places and photographs them; then runs on for a while and counts late frames and memory.
//   node tools/loa-go.mjs [url] [out folder] [--run seconds]        without --run only pictures
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const arg = process.argv.slice(2), at = arg.indexOf('--run'), run = at >= 0 ? +arg.splice(at, 2)[1] : 0, [url = 'http://localhost:3000/loa.html', out = '.shots/loa/di'] = arg; mkdirSync(out, { recursive: true })
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc'], protocolTimeout: 900000 }), wait = ms => new Promise(r => setTimeout(r, ms))
try {
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); let bad = 0
  p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack).slice(0, 600)) }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; if (bad < 6) console.log(`[${m.type()}]`, m.text().slice(0, 500)) } })
  await p.goto(url + (url.includes('3000') ? '?shader' : '')); await p.waitForFunction('window.__ready', { timeout: 60000 }); await wait(500); await p.screenshot({ path: `${out}/0-man-dau.jpg`, type: 'jpeg', quality: 88 })
  await p.evaluate(`loa.startAt(1); loa.settings.quality = 'cao'; loa.applySettings(); loa.s.left = Infinity`); await wait(1500)
  // set down somewhere: for pictures only
  const drop = async (name, x, z) => { await p.evaluate(`(() => { const { s, w } = loa.sim, h = s.self; let x = ${x}, z = ${z}; for (let r = 0; r < 60 && !(w.land.open(x, z) && w.land.y(x, z) > 0.3); r += 2) { x = ${x} + Math.cos(r) * r; z = ${z} + Math.sin(r) * r } h.x = x; h.z = z; s.left = Infinity; w.roam.settle() })()`); await wait(2600); await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 }) }
  const list = process.env.AT ? process.env.AT.split(';').map(q => { const [n, x, z, zoom = 1, phase] = q.split(','); return [n, +x, +z, +zoom, phase] }) : [['1-de', 108, 62], ['2-qua-song', 150, 92], ['3-tam-dao', -150, -215], ['4-bien', 505, 150], ['5-hoang-lien', -1100, -480], ['6-trang-an', -60, 440], ['7-tay-nguyen', 1190, 4300], ['8-mien-tay', 20, 6050], ['9-dong-van', -270, -1180]]
  // AT="name,x,z[,zoom[,phase]];..."
  if (!run) for (const [n, x, z, zoom = 1, phase] of list) { await p.evaluate(`loa.view.zoom = ${zoom}; ${phase ? `loa.s.phase = '${phase}'; loa.s.t = 0` : ''}`); await drop(n, x, z); if (phase) { await wait(5000); await p.screenshot({ path: `${out}/${n}-sau.jpg`, type: 'jpeg', quality: 88 }) } }
  else {
    // straight on over plain, hill, river and sea, twice as fast as anybody runs: down to the Mekong, or round the north when the time is short
    const r = await p.evaluate(async run => {
      const g = loa, { s, w } = g.sim, d = [], mem = [], sizes = []; let last = performance.now(), t0 = last, leg = 0, way = 0, calls = 0
      const legs = run > 300 ? [[505, 150], [-60, 440], [150, 1500], [1190, 4300], [20, 6050], [1190, 4300], [150, 1500], [0, 40]] : [[505, 150], [350, -300], [-140, -230], [-1100, -480], [-60, 440]]
      s.self.x = 92; s.self.z = 50; let x = 92, z = 50
      await new Promise(done => { const f = t => {
        const dt = Math.min(t - last, 50) / 1000; d.push([t - last, x | 0, z | 0]); last = t; s.left = Infinity; s.self.hp = s.self.maxHp
        const [gx, gz] = legs[leg % legs.length], dx = gx - x, dz = gz - z, l = Math.hypot(dx, dz), v = 16 * dt
        if (l < 2) leg++; else { x += dx / l * v; z += dz / l * v; way += v }
        s.self.x = x; s.self.z = z; g.input.setStick(dx / (l || 1), dz / (l || 1))
        if (d.length % 1800 === 0) { globalThis.gc?.(); mem.push(Math.round(performance.memory.usedJSHeapSize / 1e6)); sizes.push(g.view.stage.renderer.info.memory.geometries) }
        t - t0 < run * 1000 ? requestAnimationFrame(f) : done()
      }; requestAnimationFrame(f) })
      g.input.setStick(0, 0)
      const all = d.slice(5), v = all.map(q => q[0]).sort((a, b) => a - b)
      return { seconds: run, way: way | 0, legs: leg, at: [x | 0, z | 0], fps: Math.round(1000 * v.length / v.reduce((a, b) => a + b, 0)), p99: +v[Math.floor(v.length * 0.99)].toFixed(1), worst: v.slice(-6).map(q => +q.toFixed(0)), over33: v.filter(q => q > 33).length, late: all.filter(q => q[0] > 25).slice(0, 8), mem, geometries: sizes, owing: g.view.ground.owing, cut: Object.keys(s.cut).length }
    }, run)
    console.log(JSON.stringify(r)); await p.screenshot({ path: `${out}/cuoi.jpg`, type: 'jpeg', quality: 88 })
  }
  console.log(bad ? `${bad} problems` : 'no problems')
} finally { await b.close() }
