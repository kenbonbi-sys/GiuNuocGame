// Photographs every building, general and foe of Loa Thành for the cards and cuts them out. Run it again when a model has changed.
//   node tools/loa-pictures.mjs [names,separated,by,commas] [--sheet .shots/loa/pics.jpg] [--dry] [--base http://localhost:3000]
// Writes src/loa/ui/pics/<name>.webp (needs npm run dev). Without names it takes all of them. A model that is not there yet, or
// that breaks, is left out with a note. --sheet also lays all cards side by side, large and as small as in the game; --dry writes only that.
import puppeteer from 'puppeteer-core'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] }
const only = a[0] && !a[0].startsWith('--') ? a[0].split(',') : null, dry = a.includes('--dry'), paper = opt('sheet', ''), base = opt('base', 'http://localhost:3000')
const OUT = 'src/loa/ui/pics', LIMIT = 900 * 1024
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
try {
  const p = await browser.newPage(); p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)))
  p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) console.log('[error]', m.text().slice(0, 300)) })
  // an empty page on the server's own address: an address that is not there would open the old game
  await p.setRequestInterception(true)
  p.on('request', r => (r.url().endsWith('/loa-pictures') ? r.respond({ contentType: 'text/html', body: '<!doctype html><title>pictures</title>' }) : r.continue()))
  await p.goto(base + '/loa-pictures')
  const { pics, notes, sitters } = await p.evaluate(async only => {
    const notes = [], load = async (f, ...names) => { try { const m = await import(f); for (const n of names) if (!m[n]) notes.push(`${f}: no ${n}`); return m } catch (e) { notes.push(`${f}: ${String(e).slice(0, 160)}`); return {} } }
    const { Portraits, SITTERS } = await import('/src/loa/view/portrait.ts')
    const [town, all, foes, bosses, men] = [await load('/src/loa/models/town.ts', 'workModel', 'wall'), await load('/src/loa/models/heroes.ts', 'heroModel'), await load('/src/loa/models/foes.ts', 'foeModel'), await load('/src/loa/models/bosses.ts', 'makeBoss'), await load('/src/loa/models/troops.ts', 'troopModel')]
    let hero = all.heroModel
    if (!hero) {
      // one of the three teams is late: take whoever is ready
      const make = {}
      for (const k of ['A', 'B', 'C']) Object.assign(make, (await load(`/src/loa/models/heroes${k}.ts`, `heroes${k}`))[`heroes${k}`])
      hero = id => make[id]?.()
    }
    const who = new Portraits({ work: town.workModel, wall: town.wall, hero, foe: foes.foeModel, troop: men.troopModel, boss: bosses.makeBoss }), pics = []
    for (const k of only ?? SITTERS) {
      try { const c = who.take(k); if (c) {
          // there are many soldiers and their cards are small
          let q = c
          if (k.startsWith('q-')) { q = document.createElement('canvas'); q.width = q.height = 148; const x = q.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, 148, 148) }
          pics.push([k, q.toDataURL('image/webp', 0.88)])
        } else notes.push(`${k}: no model yet`) } catch (e) { notes.push(`${k}: ${String(e.stack ?? e).slice(0, 240)}`) }
      await new Promise(r => setTimeout(r))
    }
    return { pics, notes, sitters: SITTERS }
  }, only)
  for (const n of notes) console.log('left out', n)
  if (!dry) {
    mkdirSync(OUT, { recursive: true })
    for (const [k, u] of pics) writeFileSync(`${OUT}/${k}.webp`, Buffer.from(u.split(',')[1], 'base64'))
  }
  let sum = 0; const there = new Set()
  try { for (const f of readdirSync(OUT)) { sum += readFileSync(`${OUT}/${f}`).length; there.add(f.replace('.webp', '')) } } catch {}
  console.log(pics.length, 'taken;', there.size, 'of', sitters.length, 'cards on file,', Math.round(sum / 1024), 'KB' + (sum > LIMIT ? ' TOO MUCH' : ''), sitters.filter(k => !there.has(k)).length ? 'missing: ' + sitters.filter(k => !there.has(k)).join(' ') : '')
  if (paper) {
    // both dresses of the interface behind them: paper by day, lacquer by night
    await p.setViewport({ width: 1400, height: 900 })
    await p.setContent(`<style>body{margin:8px;font:11px sans-serif;background:#c9b48c}.r{display:grid;grid-template-columns:repeat(auto-fill,132px);gap:6px}.c{text-align:center}.c div{width:132px;height:132px;background-size:contain}.c:nth-child(even) div{background-color:#2b120c}.c:nth-child(odd) div{background-color:#efe0bd}.s{margin-top:8px;display:flex;flex-wrap:wrap;gap:4px}.s i{width:48px;height:48px;background-size:contain;background-color:#efe0bd}</style><div class=r>${pics.map(([k, u]) => `<div class=c><div style="background-image:url(${u})"></div>${k}</div>`).join('')}</div><div class=s>${pics.map(([, u]) => `<i style="background-image:url(${u})"></i>`).join('')}</div>`)
    mkdirSync(dirname(paper), { recursive: true })
    await p.screenshot({ path: paper, fullPage: true, type: 'jpeg', quality: 90 }); console.log('saved', paper)
  }
} finally { await browser.close() }
