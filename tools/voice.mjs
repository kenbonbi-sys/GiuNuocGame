// Is the poem read every time a new game is started? Presses the buttons a player presses, again and again, and measures the voice.
//   node tools/voice.mjs [url] [--slow KB/s] [--sfx 0] [--music 0]
import puppeteer from 'puppeteer-core'

const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : +a[i + 1] }
const url = a[0]?.startsWith('--') || !a[0] ? 'http://localhost:3000/' : a[0], slow = opt('slow', 0), sfx = opt('sfx', -1), music = opt('music', -1)
const wait = ms => new Promise(r => setTimeout(r, ms)), name = `${url.slice(0, 26)}${slow ? ' ' + slow + ' KB/s' : ''}${sfx >= 0 ? ' effects ' + sfx : ''}${music >= 0 ? ' music ' + music : ''}`
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=960,540'] })
let bad = 0
try {
  const p = await browser.newPage(); await p.setViewport({ width: 960, height: 540 })
  p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e).slice(0, 300)) })
  if (slow) { const c = await p.createCDPSession(); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 90, downloadThroughput: slow * 1024, uploadThroughput: 1e6 }) }
  await p.goto(url); await p.waitForFunction('window.__ready', { timeout: 60000 }); await wait(1500)
  await p.evaluate(`(() => { const s = giuNuoc.settings; if (${sfx} >= 0) s.sfx = ${sfx}; if (${music} >= 0) s.music = ${music}; giuNuoc.applySettings() })()`)
  const press = async word => {
    const q = await p.evaluate(w => { const b = [...document.querySelectorAll('button')].filter(b => b.getBoundingClientRect().width && b.textContent.trim().startsWith(w))[0]?.getBoundingClientRect(); return b && { x: b.x + b.width / 2, y: b.y + b.height / 2 } }, word)
    if (!q) throw new Error('no button ' + word)
    await p.mouse.click(q.x, q.y, { delay: 40 })
  }
  for (let round = 1; round <= 3; round++) {
    const t0 = Date.now(); await press('Bắt đầu')
    // into the first line, which is spoken from second 2.8 to 6.9
    const on = await p.waitForFunction(`giuNuoc.sound.poem() > 4.2`, { timeout: 25000, polling: 30 }).then(() => true, () => false), took = (Date.now() - t0) / 1000
    const v = await p.evaluate(`(async () => {
      const e = giuNuoc.sound.engine; if (!e) return null
      const a = e.desk.ctx.createAnalyser(); a.fftSize = 16384; e.desk.voice ? e.desk.voice.connect(a) : e.desk.ui.connect(a); await new Promise(r => setTimeout(r, 600))
      const f = new Float32Array(16384); a.getFloatTimeDomainData(f); let s = 0; for (const x of f) s += x * x
      const line = document.querySelector('.tho-bai p').style.getPropertyValue('--v')
      return { db: Math.round(10 * Math.log10(s / 16384 + 1e-12)), poem: +giuNuoc.sound.poem().toFixed(2), line: +line }
    })()`), want = v && Math.max(0, Math.min(1, (v.poem - 2.82 + 0.1) / 4.1))
    const good = on && v && v.db > -45 && Math.abs(want - v.line) < 0.06
    if (!good) bad++
    console.log(good ? '  ok  ' : ' FAIL ', name, `| time ${round}: voice ${v?.db} dB at ${v?.poem}s of the poem, ${took.toFixed(1)}s after the press, words ${v ? Math.round((v.line - want) * 410) / 100 : '?'}s off`)
    // skip, play a little so that the music of the day and the night are fetched, and back to the title
    await press('Bỏ qua'); await p.waitForFunction(`giuNuoc.screen === 'choi'`, { timeout: 5000 }); await wait(2600)
    await p.keyboard.press('Escape'); await wait(400); await press('Về màn đầu'); await wait(900)
  }
} catch (e) { bad++; console.log(' FAIL ', name, String(e).slice(0, 200)) } finally { await browser.close() }
process.exitCode = bad ? 1 : 0
