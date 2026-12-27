// How long the picture stands still when a thing is seen for the first time: the horse, the boat, an island, an outpost. The three longest pictures, ms.
//   node tools/loa-first-ride.mjs [url]
import puppeteer from 'puppeteer-core'
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), wait = ms => new Promise(r => setTimeout(r, ms))
try { const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const t0 = Date.now(); await p.goto(process.argv[2] ?? 'http://localhost:3000/loa.html'); await p.waitForFunction('window.__ready', { timeout: 60000 }); console.log('ready in', Date.now() - t0, 'ms'); await wait(500)
  await p.evaluate(`loa.startAt(5); { const { s, w } = loa.sim; for (const m of s.mates) if (m.state === 'theo') w.band.order(m.id, 'theo'); s.marks.tuanMa = s.marks.thuyen = 1 }`); await wait(2500)
  const time = (name, code) => p.evaluate(async code => { const d = []; let l = performance.now(); eval(code); await new Promise(r => { const f = t => { d.push(t - l); l = t; d.length < 200 ? requestAnimationFrame(f) : r() }; requestAnimationFrame(f) }); return d.sort((a, b) => b - a).slice(0, 3).map(v => +v.toFixed(0)) }, code).then(v => console.log(name, v.join(' ')))
  await time('nothing', ''); await time('up on the horse', `loa.cmd.mount()`); await time('down', `loa.cmd.mount()`)
  await time('into the boat', `{ const h = loa.s.self; h.x = 1790; h.z = 3177; h.mount = 'thuyen' }`); await time('at an island', `{ const h = loa.s.self; h.mount = ''; h.x = 3236; h.z = 2562 }`)
  await time('an outpost', `{ const h = loa.s.self, w = loa.sim.w; h.x = 30; h.z = 470; w.roam.settle(); loa.s.works.push({ id: 9999, kind: 'don', level: 1, x: 30, z: 480, turn: 0, hp: 600, maxHp: 600, aim: 0, sinceShot: 9, age: 0, hurtT: 9, ruined: false, t: 0 }) }`)
} finally { await b.close() }
