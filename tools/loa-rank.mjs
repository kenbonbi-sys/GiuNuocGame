// What the chieftain wears at each level of the fire, from before and behind and as one plays; and the three axes as the interface draws them.
//   node tools/loa-rank.mjs [out folder]        needs the dev server
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const out = process.argv[2] ?? '.shots/loa/ao'; mkdirSync(out, { recursive: true })
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
try {
  const p = await b.newPage(); await p.setViewport({ width: 900, height: 700 })
  p.on('pageerror', e => console.log('[pageerror]', String(e.stack).slice(0, 500))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') console.log(`[${m.type()}]`, m.text().slice(0, 400)) })
  await p.goto('http://localhost:3000/loa.html'); await p.waitForFunction('window.__ready', { timeout: 60000 })
  await p.evaluate(`(() => { const g = loa, v = g.view; g.settings.quality = 'cao'; g.applySettings(); window.__cam = null; const aim = v.aim.bind(v); v.aim = (...a) => { aim(...a); if (__cam) Object.assign(v.rig, __cam) } })()`)
  await p.addStyleTag({ content: '.off #ui, .off #ui * { visibility: hidden !important }' }); await p.evaluate(`document.body.classList.add('off')`)
  const wait = ms => new Promise(r => setTimeout(r, ms))
  await p.evaluate(`loa.startAt(1); (() => { const s = loa.sim.s; for (const r in s.stock) s.stock[r] = 99; loa.sim.build('loi', 0, 0, 0); s.left = s.length = 9999; s.self.x = 14; s.self.z = 14 })()`); await wait(1500)
  for (const l of [1, 2, 3, 4, 5]) {
    await p.evaluate(`(() => { const s = loa.sim.s; s.works[0].level = ${l}; s.self.face = 0; s.self.weapon = ['riu', 'riu', 'no', 'lienChau', 'lienChau'][${l} - 1]; s.self.tool = Math.min(3, ${l}) })()`)
    for (const [n, yaw] of [['truoc', 0.35], ['sau', 3.5]]) { await p.evaluate(`__cam = { x: loa.s.self.x, y: loa.s.self.y + 1.25, z: loa.s.self.z, dist: 9, pitch: 0.42, yaw: ${yaw} }`); await wait(700); await p.screenshot({ path: `${out}/${l}-${n}.jpg`, type: 'jpeg', quality: 90, clip: { x: 250, y: 100, width: 400, height: 500 } }) }
  }
  await p.evaluate(`document.body.innerHTML += '<div id="tam" style="position:fixed;inset:0;z-index:99;background:#8fae57;display:flex;gap:20px;align-items:center;justify-content:center"></div>'`)
  await p.evaluate(async () => { const { icon } = await import('/src/loa/ui/icons.ts'), g = document.querySelector('.gn').cloneNode(false), t = document.getElementById('tam'); g.style.cssText += ';position:static;display:flex;gap:24px;align-items:center'; t.append(g); g.innerHTML = ['riuDa', 'riuDong', 'riuSat'].map(k => `<span style="font-size:190px">${icon(k)}</span>`).join('') + ['riuDa', 'riuDong', 'riuSat'].map(k => `<span style="font-size:44px">${icon(k)}</span>`).join('') })
  await wait(300); await p.addStyleTag({ content: '#tam, #tam * { visibility: visible !important }' }); await wait(200); await p.screenshot({ path: `${out}/riu.png`, clip: { x: 0, y: 230, width: 900, height: 240 } })
} finally { await b.close() }
