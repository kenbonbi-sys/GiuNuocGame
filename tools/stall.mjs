// What the browser's graphics process was busy with when a frame came late though the script was idle: shaders being compiled, the interface being painted.
//   node tools/stall.mjs [url] "<what to do in the page>" [ms to watch] ["<what to do 4 s before>"]
import puppeteer from 'puppeteer-core'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [url, js, ms = '3000', before = ''] = process.argv.slice(2), profile = mkdtempSync(join(tmpdir(), 'gn-stall-')), wait = t => new Promise(r => setTimeout(r, t))
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1920,1080'] })
try {
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 }); await p.goto(url); await p.waitForFunction('window.__ready', { timeout: 60000 }); await wait(1200)
  if (before) { await p.evaluate(before); await wait(4000) }
  const c = await b.target().createCDPSession(), ev = []; c.on('Tracing.dataCollected', e => { for (const q of e.value) if (q.ph === 'X' && q.dur > 6000) ev.push(q) })
  await c.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['gpu', 'gpu.angle', 'viz', 'skia', 'disabled-by-default-skia.gpu', 'disabled-by-default-gpu.service', 'toplevel', 'devtools.timeline'] } })
  await wait(100); await p.evaluate(`performance.mark('go'); ${js}`); await wait(+ms)
  const done = new Promise(r => c.once('Tracing.tracingComplete', r)); await c.send('Tracing.end'); await done
  const first = ev.reduce((a, e) => Math.min(a, e.ts), Infinity)
  for (const e of ev.filter(e => /D3DCompile|CommandBuffer::addRenderPass|FunctionCall|MajorGC|MinorGC|glTexImage|CreateBuffer/.test(e.name)).sort((a, q) => q.dur - a.dur).slice(0, 24)) {
    const src = String(e.args?.source ?? ''), words = [...new Set(src.match(/_(?:u|t|v|a|o|i)[A-Z][A-Za-z]*/g) ?? [])].slice(0, 16).join(' ')
    console.log(`${(e.dur / 1000).toFixed(0).padStart(5)} ms at ${((e.ts - first) / 1e6).toFixed(2)} s  ${e.name.replace(/^.*?(\w+::\w+)\(.*$/, '$1')}  ${words}`)
  }
} finally { await b.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
