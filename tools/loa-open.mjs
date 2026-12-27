// How long Loa Thành keeps people waiting, step by step: a first visit (nothing kept) and a second one.
//   node tools/loa-open.mjs [url] [--phone]        --phone: a processor four times slower and a 10 Mbit line
import puppeteer from 'puppeteer-core'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const url = process.argv.slice(2).find(a => a.startsWith('http')) ?? 'http://localhost:4173/loa.html', phone = process.argv.includes('--phone'), profile = mkdtempSync(join(tmpdir(), 'loa-open-'))
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
try {
  for (const visit of ['first', 'again']) {
    const p = await b.newPage(); p.on('pageerror', e => console.log('[pageerror]', String(e.stack).slice(0, 400)))
    let warns = 0; p.on('console', m => { if (m.type() === 'warn' || m.type() === 'error') { if (!warns++) console.log('[' + m.type() + ']', m.text().slice(0, 300)) } })
    await p.setViewport(phone ? { width: 844, height: 390, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true } : { width: 1280, height: 720 })
    if (phone) { const c = await p.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 1250000, uploadThroughput: 500000 }) }
    // every frame that came late once the title was up
    await p.evaluateOnNewDocument(() => { window.__late = []; let last = 0; const f = t => { if (window.__ready && last && t - last > 40) window.__late.push([Math.round(t), Math.round(t - last)]); last = t; requestAnimationFrame(f) }; requestAnimationFrame(f) })
    await p.goto(url); await p.waitForFunction('window.__ready', { timeout: 60000, polling: 30 })
    await p.waitForFunction('!window.loa.busy', { timeout: 60000, polling: 100 })
    const m = await p.evaluate(() => performance.getEntriesByType('mark').map(e => [e.name, e.startTime]))
    let t = 0; console.log(`${phone ? 'phone' : 'desk '} ${visit}:`, m.map(([n, v]) => { const s = `${n} +${((v - t) / 1000).toFixed(2)}`; t = v; return s }).join(' | '), `= ${(t / 1000).toFixed(1)} s`)
    const late = await p.evaluate('__late'); if (late.length) console.log('      late frames on the title (at, ms):', late.map(q => q.join(':')).join(' '))
    if (warns) console.log('      warnings', warns)
    await p.close()
  }
} finally { await b.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
