// How evenly the picture goes while he rides over land and sails over the sea, three with him. Real riding, steered from place to place.
//   node tools/loa-pace.mjs [url] [seconds each]        SLOW=4: a processor that many times slower
import puppeteer from 'puppeteer-core'
const [url = 'http://localhost:3000/loa.html', sec = '20'] = process.argv.slice(2), wait = ms => new Promise(r => setTimeout(r, ms))
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
try {
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); let bad = 0
  p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack).slice(0, 500)) }); p.on('console', m => { if (m.type() === 'error') { bad++; console.log('[error]', m.text().slice(0, 300)) } })
  await p.goto(url); await p.waitForFunction('window.__ready', { timeout: 60000 }); await wait(400)
  await p.evaluate(`loa.startAt(5); loa.settings.quality = 'cao'; loa.applySettings(); { const { s, w } = loa.sim; for (const m of s.mates) if (m.state === 'theo') w.band.order(m.id, 'theo'); s.marks.tuanMa = s.marks.thuyen = 1 }`); await wait(1200)
  if (process.env.SLOW) await (await p.createCDPSession()).send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW })
  for (const [name, how, x0, z0, legs] of [['horse', 'ngua', 20, 460, [[-60, 520], [40, 640], [-120, 560], [60, 420]]], ['boat', 'thuyen', 1790, 3177, [[2400, 2900], [3150, 2600], [2400, 3200]]]]) {
    const r = await p.evaluate(async (how, x0, z0, legs, sec) => {
      const g = loa, { s, w } = g.sim, h = s.self, d = []; let last = performance.now(), leg = 0, way = 0, px = x0, pz = z0, stuck = 0; const t0 = last
      let x = x0, z = z0; if (how === 'ngua') for (let r = 0; r < 60 && !(w.land.open(x, z) && w.land.y(x, z) > 0.3); r += 2) { x = x0 + Math.cos(r) * r; z = z0 + Math.sin(r) * r }
      h.x = px = x; h.z = pz = z; h.mount = how; w.roam.settle(); g.view.leap = true
      await new Promise(done => { const f = t => {
        d.push(t - last); last = t; s.left = Infinity; h.hp = h.maxHp; if (!h.mount) h.mount = how
        const q = legs[leg % legs.length], dx = q[0] - h.x, dz = q[1] - h.z, l = Math.hypot(dx, dz) || 1, m = Math.hypot(h.x - px, h.z - pz); way += m; px = h.x; pz = h.z; stuck = m < 0.005 ? stuck + 1 : 0
        if (l < 12 || stuck > 240) { leg++; stuck = 0 }
        g.input.setStick(dx / l, dz / l); t - t0 < sec * 1000 ? requestAnimationFrame(f) : done()
      }; requestAnimationFrame(f) })
      g.input.setStick(0, 0); h.mount = ''
      // the jump there is not part of it
      const v = d.slice(60).sort((a, b) => a - b); return { way: way | 0, fps: Math.round(1000 * v.length / v.reduce((a, b) => a + b, 0)), p99: +v[Math.floor(v.length * 0.99)].toFixed(1), worst: v.slice(-5).map(q => +q.toFixed(0)), over33: v.filter(q => q > 33).length }
    }, how, x0, z0, legs, +sec)
    console.log(name, JSON.stringify(r))
  }
  console.log(bad ? `${bad} problems` : 'no problems')
} finally { await b.close() }
