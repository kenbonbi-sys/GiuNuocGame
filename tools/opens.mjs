// Does the music begin by itself when the page is opened, and if the browser refuses, at the very first press?
//   node tools/opens.mjs [url]
import puppeteer from 'puppeteer-core'

const url = process.argv[2] ?? 'http://localhost:3000/', wait = ms => new Promise(r => setTimeout(r, ms))
let bad = 0
// puppeteer's own evaluate counts as a touch and would unlock the sound, so the page is asked in a way that does not
const ask = async (c, js) => (await c.send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true, userGesture: false })).result.value
const loud = c => ask(c, `(async () => {
  const e = giuNuoc.sound.engine; if (!e) return { state: giuNuoc.sound.ctx?.state ?? 'none', db: -120 }
  const a = e.desk.ctx.createAnalyser(); a.fftSize = 16384; e.desk.music.connect(a); await new Promise(r => setTimeout(r, 700))
  const f = new Float32Array(16384); a.getFloatTimeDomainData(f); let s = 0; for (const x of f) s += x * x
  return { state: e.desk.ctx.state, db: Math.round(10 * Math.log10(s / 16384 + 1e-12)), piece: e.tracks?.on?.name }
})()`)
const run = async allowed => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=960,540', `--autoplay-policy=${allowed ? 'no-user-gesture-required' : 'document-user-activation-required'}`] })
  const name = allowed ? 'browser allows sound ' : 'browser refuses sound'
  try {
    const p = await b.newPage(), c = await p.createCDPSession(); await p.setViewport({ width: 960, height: 540 }); const said = []
    p.on('pageerror', e => said.push(String(e).slice(0, 200))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || m.type() === 'warn') said.push(m.text().slice(0, 200)) })
    await p.goto(url); for (let i = 0; i < 100 && !(await ask(c, '!!window.__ready')); i++) await wait(100)
    await wait(4500)
    const a = await loud(c), touched = await ask(c, 'navigator.userActivation.hasBeenActive'); let good = !touched && (allowed ? a.db > -60 : a.db <= -100), after = ''
    if (!allowed) { await p.mouse.click(480, 60, { delay: 40 }); await wait(2500); const l = await loud(c); good &&= l.db > -60; after = `| one press on the empty sky: ${JSON.stringify(l)}` }
    if (!good || said.length) bad++
    console.log(good && !said.length ? '  ok  ' : ' FAIL ', url.slice(0, 24), name, '| untouched:', JSON.stringify(a), after, said.length ? said : '')
  } catch (e) { bad++; console.log(' FAIL ', name, String(e).slice(0, 200)) } finally { await b.close() }
}
await Promise.all([run(true), run(false)])
process.exitCode = bad ? 1 : 0
