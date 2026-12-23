// Makes a video file of the opening film. Not a screen recording: the game is stepped one sixtieth of a second at a time
// and photographed at each, and the sound is rendered from the same steps, so nothing stutters and both agree.
//   node tools/intro-video.mjs video/intro.mp4 [--size 1920x1080] [--fps 60] [--workers 4] [--stills 2 dir]
// Needs the dev server on http://localhost:3000. --stills only saves that many pictures a second, to look at the shots.
import puppeteer from 'puppeteer-core'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] }
const out = a[0], [W, H] = opt('size', '1920x1080').split('x').map(Number), fps = +opt('fps', 60), workers = +opt('workers', 4), base = 'http://localhost:3000/'
const stills = a.includes('--stills') ? +opt('stills', 2) : 0, dir = stills ? a[a.indexOf('--stills') + 2] : mkdtempSync(join(tmpdir(), 'gn-film-'))
mkdirSync(dir, { recursive: true }); if (!stills) mkdirSync(dirname(out), { recursive: true })
const poem = JSON.parse(readFileSync('src/audio/rec/poem.json', 'utf8')), END = poem.hit + 4.4
// how often the film itself is moved on: 60 times a second, or as often as pictures are asked for
const RATE = Math.max(60, fps), N = Math.floor(END * RATE)
const t0 = Date.now(), say = (...m) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...m)

async function open(w, h) {
  const profile = mkdtempSync(join(tmpdir(), 'gn-iv-'))
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, protocolTimeout: 580000,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--window-size=${w},${h}`] })
  const page = await browser.newPage()
  page.on('pageerror', e => say('[pageerror]', String(e.stack ?? e).slice(0, 500)))
  await page.setViewport({ width: w, height: h })
  await page.goto(base, { waitUntil: 'load' }); await page.waitForFunction('window.__ready === true', { timeout: 40000 })
  return { page, close: async () => { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} } }
}

/** Photographs frames [from, to) of the film; the ones before are only played. */
async function shoot(from, to, step) {
  const { page, close } = await open(W, H)
  try {
    await page.evaluate(`(async () => {
      const { villageAt } = await import('/src/sim/village.ts'), g = giuNuoc
      g.settings.quality = 'cao'; g.applySettings()
      document.getElementById('boot')?.remove()
      const f = g.frame.bind(g); g.frame = () => {}
      g.sim = villageAt(4, 7); g.view.reset(g.sim); g.view.shakes = true
      let t = 0; g.sound.poem = () => t
      g.start(); document.querySelector('.tho-bo').style.display = 'none'
      const born = new Map()
      window.play = (a, b) => { for (let i = a; i < b; i++) {
        t = i / ${RATE}; f(1 / ${RATE})
        // the page's own transitions keep the film's time, not the clock on the wall
        for (const q of document.getAnimations()) { if (!born.has(q)) { born.set(q, i); q.pause() } q.currentTime = Math.min((i - born.get(q)) * 1000 / ${RATE}, (q.effect?.getComputedTiming().endTime ?? 1e9) - 0.01) }
      } return giuNuoc.now }
    })()`)
    for (let i = 0; i < from; i += 60) await page.evaluate(`play(${i}, ${Math.min(i + 60, from)})`)
    let at = from
    for (let i = from; i < to; i += step) {
      await page.evaluate(`play(${at}, ${i + 1})`); at = i + 1
      await page.screenshot({ path: join(dir, `f${String(Math.round(i / step)).padStart(5, '0')}.jpg`), type: 'jpeg', quality: stills ? 82 : 95, optimizeForSpeed: true })
    }
  } finally { await close() }
}

/** The same film without a picture, played into an offline audio context. */
async function listen(file) {
  const { page, close } = await open(640, 360)
  try {
    const r = await page.evaluate(`(async () => {
      giuNuoc.frame = () => {}
      const [{ Film }, { Engine }, { Bank }, { villageAt }] = await Promise.all(['/src/game/film.ts', '/src/audio/engine.ts', '/src/audio/bank.ts', '/src/sim/village.ts'].map(u => import(u)))
      const SR = 48000, HOP = 768 / SR, sec = ${END} + 0.6, ctx = new OfflineAudioContext(2, Math.ceil(sec * SR), SR), bank = new Bank()
      while (!bank.done) bank.work(200)
      const e = new Engine(ctx, bank, 5, true); e.volume(0.7, 0.85); e.screen('tho')
      for (let i = 0; i < 400 && !(e.tracks.have.has('tho') && e.tracks.have.has('voice')); i++) await new Promise(r => setTimeout(r, 25))
      const sim = villageAt(4, 7), view = { setShot() {}, fx: {}, film: null }, film = new Film(sim, view)
      let n = 0, wrong = 0
      for (let i = 0; i * HOP < sec; i++) void ctx.suspend(i * HOP).then(() => {
        try {
          const now = e.tracks.poem()
          for (; now >= 0 && n / ${RATE} <= now && n < ${N}; n++) { film.update(n / ${RATE}, 1 / ${RATE}); sim.step(film.pace / ${RATE}); for (const q of sim.drain()) e.on(q) }
          e.update(HOP, sim.s, { x: view.film?.x ?? 0, z: view.film?.z ?? 0 })
        } catch (err) { if (!wrong++) console.error(err) }
        void ctx.resume()
      })
      const b = await ctx.startRendering(), skip = Math.round(e.tracks.since * SR), len = Math.min(b.length - skip, Math.round(${END} * SR)), p = new Int16Array(len * 2), L = b.getChannelData(0), R = b.getChannelData(1)
      for (let i = 0; i < len; i++) { p[i * 2] = Math.max(-1, Math.min(1, L[i + skip])) * 32767; p[i * 2 + 1] = Math.max(-1, Math.min(1, R[i + skip])) * 32767 }
      const u = new Uint8Array(p.buffer); let s = ''
      for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768))
      return { pcm: btoa(s), wrong, frames: n, killed: sim.s.killed }
    })()`)
    writeFileSync(file, Buffer.from(r.pcm, 'base64')); say('sound ready', JSON.stringify({ frames: r.frames, killed: r.killed, wrong: r.wrong }))
  } finally { await close() }
}

const step = stills ? Math.round(RATE / stills) : Math.round(RATE / fps), part = Math.ceil(N / step / workers) * step
const jobs = Array.from({ length: workers }, (_, i) => shoot(i * part, Math.min(N, (i + 1) * part), step).then(() => say('pictures', i + 1, 'of', workers)))
if (stills) { await Promise.all(jobs); say('stills in', dir) } else {
  const pcm = join(dir, 'sound.pcm')
  await Promise.all([...jobs, listen(pcm)])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(RATE / step), '-i', join(dir, 'f%05d.jpg'), '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', pcm,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-af', `afade=t=out:st=${(END - 0.9).toFixed(2)}:d=0.9`, '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-shortest', out])
  rmSync(dir, { recursive: true, force: true }); say('done', out)
}
