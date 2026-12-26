// The ends of playing together: both lose and try again, both win and go on, a third knocks, the first leaves. Needs the dev server.
//   node tools/loa-friend-end.mjs [look]        look: only pictures of the pages in three shapes
import puppeteer from 'puppeteer-core'
import { mkdtempSync, mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
const out = '.shots/loa/friend-end'; mkdirSync(out, { recursive: true })
const open = async (url, w = 1280, h = 720, t = false) => { const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: mkdtempSync(join(tmpdir(), 'loa-end-')), args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: t, hasTouch: t }); p.on('pageerror', e => console.log('PAGEERROR', String(e.stack).slice(0, 500))); await p.goto(url); await p.waitForFunction('window.__ready', { timeout: 60000 }); return p }
const wait = (p, f, ms = 20000) => p.waitForFunction(f, { timeout: ms }).then(() => true, () => false), ok = (n, v) => console.log(v ? '  ok  ' : ' FAIL ', n), sleep = ms => new Promise(r => setTimeout(r, ms))
const click = (p, w) => p.evaluate(w => { const b = [...document.querySelectorAll('button')].find(e => e.offsetParent && e.textContent.includes(w)); b?.click(); return !!b }, w)
const U = process.argv.find(q => q.startsWith('http')) ?? 'http://localhost:3000/loa.html'
if (process.argv[2] === 'look') {
  await Promise.all([['rong', 1280, 720, false], ['doc', 390, 844, true], ['ngang', 844, 390, true]].map(async ([n, w, h, t]) => {
    const p = await open(U, w, h, t)
    // with a game kept, when there are the most buttons
    await p.evaluate("localStorage.setItem('loa-thanh.ban-luu', JSON.stringify({ day: 4, text: '' })); loa.toTitle()"); await sleep(1200); await p.screenshot({ path: `${out}/dau-${n}.jpg`, type: 'jpeg' })
    if (n === 'rong') console.log('      ways to be found', await p.evaluate(async () => { const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }), s = new Set(); pc.createDataChannel('x'); pc.onicecandidate = e => { if (e.candidate) s.add(e.candidate.type) }; await pc.setLocalDescription(await pc.createOffer()); await new Promise(r => setTimeout(r, 3000)); return [...s].join(' ') }))
    await click(p, 'Chơi cùng bạn'); ok(n + ' room', await wait(p, "loa.room().state === 'cho'")); await sleep(500); await p.screenshot({ path: `${out}/moi-${n}.jpg`, type: 'jpeg' }); await p.browser().close()
  }))
  process.exit(0)
}
const a = await open(U)
await a.evaluate('loa.invite()'); await wait(a, "loa.room().state === 'cho'")
const link = await a.evaluate('loa.room().link'); await a.evaluate('loa.startAt(4)')
const b = await open(link); await click(b, 'Vào với bạn'); ok('in', await wait(b, "loa.screen === 'choi' && loa.room().state === 'cung'"))
await a.evaluate("loa.sim.horn()"); await sleep(1500)
await a.evaluate("(() => { const w = loa.w, b = w.s.works.find(q => q.kind === 'loi'); w.town.hurt(b.id, 1e6, b.x, b.z) })()")
ok('both lose', await wait(a, "loa.screen === 'thua'") && await wait(b, "loa.screen === 'thua'")); await sleep(600); await b.screenshot({ path: out + '/thua.jpg', type: 'jpeg' })
ok('he asks for another try', await click(b, 'Chơi lại từ sáng nay')); ok('both stand in the same morning', await wait(b, "loa.screen === 'choi' && loa.s.phase === 'sang'") && await wait(a, "loa.screen === 'choi' && loa.s.phase === 'sang'"))
await a.evaluate("(() => { const w = loa.w; w.s.phase = 'thang'; w.s.left = Infinity; w.say({ t: 'pha', phase: 'thang', day: w.s.day }) })()")
ok('both win', await wait(b, "loa.screen === 'thang'") && await wait(a, "loa.screen === 'thang'")); ok('he goes on', await click(b, 'Đi tiếp mãi')); ok('and the first with him', await wait(a, "loa.screen === 'choi' && loa.s.endless") && await wait(b, "loa.screen === 'choi' && loa.s.endless"))
const c = await open(link); await click(c, 'Vào với bạn'); ok('a third is told there is no room', await wait(c, "loa.room().why === 'day'")); await c.browser().close()
await a.evaluate("loa.toTitle()"); ok('he waits when the first goes to the title', await wait(b, "loa.room().state === 'doi' && loa.screen === 'mo'"))
await a.evaluate("loa.startAt(4)"); ok('and is in again', await wait(b, "loa.screen === 'choi' && loa.room().state === 'cung'"))
await a.evaluate("loa.leave()"); ok('the room is shut and he is told', await wait(b, "loa.screen === 'mo' && loa.room().why === 'dong'")); await sleep(400); await b.screenshot({ path: out + '/dong.jpg', type: 'jpeg' })
await a.browser().close(); await b.browser().close()
