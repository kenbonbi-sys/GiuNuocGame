/**
 * Headless screenshots of any page on the dev server, using the installed Chrome with the real GPU
 * and a throwaway profile.
 *
 *   node tools/shot.mjs lab/look.html <outDir> [--size 1600x900] [--dpr 1] [--mobile] [--wait 1200]
 *        [--do "name: js expression" ...]
 *
 * Each --do runs JS in the page (await allowed), waits --gap ms (default 350) and saves <name>.jpg.
 * With no --do it saves shot.jpg. Prints console errors and window.__stats if the page sets it.
 */
import puppeteer from 'puppeteer-core'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const a = process.argv.slice(2)
// Git Bash rewrites a leading slash into a Windows path, so pages are given without one: lab/look.html
const path = a[0] ?? '', out = a[1] ?? '.shots'
const opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] }
const all = k => a.flatMap((v, i) => (v === '--' + k ? [a[i + 1]] : []))
const [w, h] = opt('size', '1600x900').split('x').map(Number)
const dpr = +opt('dpr', 1), wait = +opt('wait', 1200), gap = +opt('gap', 350)
const mobile = a.includes('--mobile')
const base = opt('base', 'http://localhost:3000')
mkdirSync(out, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'gn-shot-'))
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true, userDataDir: profile,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required', `--window-size=${w},${h}`],
})
let bad = 0
try {
  const page = await browser.newPage()
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; if (bad < 25) console.log(`[${m.type()}]`, m.text().slice(0, 1800)) } })
  page.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack ?? e).slice(0, 1800)) })
  await page.goto(/^(https?|file):/.test(path) ? path : base + '/' + path.replace(/^\//, ''), { waitUntil: 'load', timeout: 45000 })
  await page.waitForFunction('window.__ready === true', { timeout: 40000 }).catch(() => console.log('[note] window.__ready never became true'))
  await new Promise(r => setTimeout(r, wait))
  const steps = all('do')
  for (const s of steps.length ? steps : ['shot:']) {
    const i = s.indexOf(':'), name = s.slice(0, i).trim(), js = s.slice(i + 1).trim()
    if (js) {
      const v = await page.evaluate(`(async()=>{ ${/\breturn\b/.test(js) ? js : js} })()`).catch(e => { bad++; console.log('[do]', name, String(e).slice(0, 600)) })
      if (v !== undefined) console.log(name, '=>', JSON.stringify(v).slice(0, 3000))
      await new Promise(r => setTimeout(r, gap))
    }
    if (name && !name.startsWith('_')) { await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 88 }); console.log('saved', join(out, name + '.jpg')) }
  }
  const st = await page.evaluate('window.__stats ?? null').catch(() => null)
  if (st) console.log('stats', JSON.stringify(st))
} finally {
  await browser.close()
  try { rmSync(profile, { recursive: true, force: true }) } catch {}
}
console.log(bad ? `${bad} console problems` : 'console clean')
