// Plays the real game in headless Chrome, step by step, and takes pictures.
//   node tools/drive.mjs http://localhost:3000/ .shots/x 1280x720 steps.json [--mobile] [--dpr 2]
// steps.json: [{ "name": "n3", "js": "giuNuoc.startAt(3); await auto(8)", "until": "giuNuoc.sim.s.phase==='dem'", "timeout": 60000, "wait": 500 }]
//   js     runs in the page (await works, a returned value is printed);  until  waits for an expression;  wait  milliseconds
//   a picture <name>.jpg is saved after each step unless the name starts with "_"
//   auto(speed, skill) lets the bot play; window.botOn = false hands the controls back
import puppeteer from 'puppeteer-core'
import { mkdirSync, mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [base, out, size, script] = process.argv.slice(2), [w, h] = size.split('x').map(Number)
const mobile = process.argv.includes('--mobile'), d = process.argv.indexOf('--dpr'), dpr = d > 0 ? Number(process.argv[d + 1]) : mobile ? 2 : 1
mkdirSync(out, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'gn-drive-'))
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required', `--window-size=${w},${h}`],
})
let bad = 0
const note = (...a) => { if (++bad < 25) console.log(...a) }
const AUTO = `window.auto = async (speed = 6, skill = 0.6) => {
  const { Bot } = await import('/src/sim/bot.ts'), g = giuNuoc, upd = g.input.update.bind(g.input)
  let sim = g.sim, bot = new Bot(sim, skill)
  g.input.update = () => {
    if (g.sim !== sim) { sim = g.sim; bot = new Bot(sim, skill) }
    if (!window.botOn) return upd()
    for (let i = 1; i < speed; i++) { bot.update(1 / 60); sim.step(1 / 60) }
    bot.update(1 / 60)
  }
  window.botOn = true
}`
try {
  const page = await browser.newPage()
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') note(`[${m.type()}]`, m.text().slice(0, 1500)) })
  page.on('pageerror', e => note('[pageerror]', String(e.stack ?? e).slice(0, 1500)))
  await page.goto(base, { waitUntil: 'load', timeout: 45000 })
  // a page that failed to load says so at once instead of waiting out the clock
  let broken = false
  page.on('pageerror', () => { broken = true })
  for (let i = 0; i < 200 && !(await page.evaluate('window.__ready === true')); i++) { if (broken && i > 8) break; await new Promise(r => setTimeout(r, 200)) }
  if (!(await page.evaluate('window.__ready === true'))) throw new Error('the page did not open')
  await page.evaluate(AUTO)
  for (const s of JSON.parse(readFileSync(script, 'utf8'))) {
    if (s.js) { const v = await page.evaluate(`(async()=>{ ${s.js} })()`).catch(e => note('[do]', s.name, String(e).slice(0, 500))); if (v !== undefined) console.log(s.name, '=>', JSON.stringify(v).slice(0, 3000)) }
    if (s.until) await page.waitForFunction(s.until, { timeout: s.timeout ?? 60000, polling: 50 }).catch(() => note('[timeout]', s.name, s.until))
    if (s.wait) await new Promise(r => setTimeout(r, s.wait))
    if (s.name && !s.name.startsWith('_')) { await page.screenshot({ path: join(out, s.name + '.jpg'), type: 'jpeg', quality: 86 }); console.log('saved', s.name) }
  }
} finally { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
console.log(bad ? `${bad} console problems` : 'console clean')
