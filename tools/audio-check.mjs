/**
 * Listens to src/audio with a ruler: renders music, instruments, effects and a whole night offline in Chrome,
 * prints loudness, peaks, spectrum and pitch, and saves spectrogram sheets to .shots/audio/.
 *   node tools/audio-check.mjs <music|pitch|fx|night|js> [args] [--url=http://localhost:3000]
 */
import puppeteer from 'puppeteer-core'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const args = process.argv.slice(2).filter(a => !a.startsWith('--')), opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')))
const [what = 'music', ...rest] = args, OUT = '.shots/audio/'
mkdirSync(OUT, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'gn-audio-'))
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, protocolTimeout: 580000, args: ['--mute-audio', '--window-size=900,600'] })
const save = (name, url) => { writeFileSync(OUT + name + '.jpg', Buffer.from(url.split(',')[1], 'base64')); console.log('saved', OUT + name + '.jpg') }
const table = rows => console.log(rows.map(r => r.join('')).join('\n'))
const cell = (v, n = 8) => String(v ?? '').padStart(n)
let bad = 0
try {
  const page = await browser.newPage()
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; console.log(`[${m.type()}]`, m.text().slice(0, 600)) } })
  page.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)) })
  await page.goto((opt.url ?? 'http://localhost:3000') + '/lab/audio.html', { waitUntil: 'load', timeout: 45000 })
  await page.waitForFunction('window.__ready === true', { timeout: 60000 })

  if (what === 'music') {
    const names = rest.length ? rest : await page.evaluate(() => Object.keys(A.SCENES)), sec = +(opt.sec ?? 36)
    const r = await page.evaluate(async (names, sec, solo) => {
      const pics = [], rows = []
      for (const n of names) {
        const a = await A.music(n, sec, solo ? { solo } : {})
        rows.push({ n, ...A.meter(a), bands: A.bands(a), v: a.peakVoices, js: a.js, dsp: a.dsp, log: a.log })
        pics.push({ label: n + '  0-' + sec + ' s', a, hi: 12000 })
      }
      const cols = names.length > 9 ? 4 : names.length > 4 ? 3 : names.length > 1 ? 2 : 1
      return { rows, img: A.sheet(pics, cols, 1400, names.length > 6 ? 900 : 700) }
    }, names, sec, opt.solo?.split(','))
    table([[cell('scene', 9), ...['peak', 'lufs', 'moment', 'short', 'low', 'dc', 'voices', 'js ms/s', 'dsp ms/s'].map(v => cell(v, 9)), '  <150 -600 -2k4 -7k  above'], ...r.rows.map(q => [cell(q.n, 9), ...[q.peak, q.lufs, q.moment, q.short, q.low, q.dc, q.v, (q.js * 1000 / sec).toFixed(1), (q.dsp * 1000 / sec).toFixed(1)].map(v => cell(v, 9)), '  ', q.bands.map(v => cell(v, 4)).join(' '), q.log.length ? '\n' + q.log.join('\n') : ''])])
    save(opt.out ?? 'music', r.img)
  } else if (what === 'js') {
    // any experiment: a file with the body of an async function of A; it may return { print, sheets: { name: dataURL } }
    const r = await page.evaluate(`(async () => { ${readFileSync(rest[0], 'utf8')} })()`)
    if (r?.print !== undefined) console.log(typeof r.print === 'string' ? r.print : JSON.stringify(r.print, null, 1))
    for (const [n, u] of Object.entries(r?.sheets ?? {})) save(n, u)
  } else if (what === 'night') {
    const [night = '4', sec = '120', skill = '0.6'] = rest
    const r = await page.evaluate(async (night, sec, skill, from) => {
      const g = await A.game(night, sec, { skill, from }), a = g.a
      return { ...A.meter(a), bands: A.bands(a), v: a.peakVoices, js: a.js, dsp: a.dsp, log: a.log, count: g.count, heat: g.heat, marks: g.marks, img: A.sheet([0, 1, 2, 3].map(i => ({ label: `night ${night}, ${(i * sec) / 4}-${((i + 1) * sec) / 4} s`, a, from: (i * sec) / 4, to: ((i + 1) * sec) / 4 })), 1, 1400, 900) }
    }, +night, +sec, +skill, opt.from)
    const { img, ...n } = r
    console.log(JSON.stringify(n)); save('night' + night, img)
  }
} finally { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch { /* Windows keeps it a moment */ } }
console.log(bad ? `${bad} console problems` : 'console clean')
