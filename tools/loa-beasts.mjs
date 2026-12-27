// The life out in the country in pictures: goes to the nearest lair of each kind, stands off, then comes near.
//   node tools/loa-beasts.mjs [url] [out folder] [day]
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const [url = 'http://localhost:3000/loa.html', out = '.shots/loa/quai', day = '1'] = process.argv.slice(2), wait = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(out, { recursive: true })
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
let bad = 0
try {
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 })
  p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack).slice(0, 700)) }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; if (bad < 6) console.log(`[${m.type()}]`, m.text().slice(0, 600)) } })
  await p.goto(url + (url.includes('3000') ? '?shader' : '')); await p.waitForFunction('window.__ready', { timeout: 60000 })
  await p.evaluate(d => { loa.startAt(+d); loa.settings.quality = 'cao'; loa.applySettings(); loa.s.left = Infinity; loa.sim.w.lairs.quiet(132); setInterval(() => { if (loa.s.self.down <= 0) loa.s.self.hp = loa.s.self.maxHp }, 30) }, day)
  const seen = {}, shot = n => p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88 })
  for (const kind of ['soi', 'heo', 'ho', 'casau', 'trai', 'mo']) {
    // farther and farther out, until such a lair is near
    const at = await p.evaluate(kind => {
      const { w, s } = loa.sim, me = s.self
      for (let r = 170; r < 1500; r += 50) for (let a = 0; a < 6.28; a += 60 / r) {
        me.x = Math.cos(a) * r; me.z = Math.sin(a) * r; for (let i = 0; i < 11; i++) w.lairs.step(0)
        const L = s.lairs.find(q => q.kind === kind)
        if (L) { me.x = L.x + 3; me.z = L.z + 19; for (let i = 0; i < 40 && !w.land.open(me.x, me.z); i++) { me.x = L.x + Math.sin(i) * 18; me.z = L.z + Math.cos(i) * 18 } w.roam.settle(); return [L.x | 0, L.z | 0, L.level, L.most] }
      }
      return null
    }, kind)
    if (!at) { console.log('none of', kind); bad++; continue }
    seen[kind] = at
    if (kind === 'mo') await p.evaluate(() => { const L = loa.s.lairs.find(q => q.kind === 'mo'); loa.s.self.x = L.x + 10; loa.s.self.z = L.z + 9 })
    await wait(1300); await shot(`${kind}-1`)
    await p.evaluate(kind => { const L = loa.s.lairs.find(q => q.kind === kind); if (L) { loa.s.self.x = L.x + 1; loa.s.self.z = L.z + 6 } }, kind); await wait(2600); await shot(`${kind}-2`)
    await p.evaluate(kind => { const L = loa.s.lairs.find(q => q.kind === kind), f = loa.s.foes; if (L) for (let i = 0; i < f.n; i++) if (f.den[i] === L.id) loa.sim.w.army.hurt(i, 1e6, 'riu', true) }, kind); await wait(1500); await shot(`${kind}-3`)
  }
  // the border of a greater territory
  await p.evaluate(() => { loa.sim.w.lairs.quiet(210); loa.s.self.x = 150; loa.s.self.z = 142; loa.sim.w.roam.settle() }); await wait(1500); await shot('bien')
  console.log(JSON.stringify(seen))
} finally { await b.close() }
console.log(bad ? `${bad} problems` : 'no problems')
