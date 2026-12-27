// Plays the first day and night of Loa Thành with real key presses, mouse moves or fingers, and checks that each one did its job.
//   node tools/loa-hands.mjs http://localhost:3000/loa.html .shots/loa/hands key|touch 1280x720 [--dpr 2] [--seed 7]
// Only looks at the game's state to know where to go; every order goes through the page like a player's would.
import puppeteer from 'puppeteer-core'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [base = 'http://localhost:3000/loa.html', out = '.shots/loa/hands', mode = 'key', size = '1280x720'] = process.argv.slice(2), [w, h] = size.split('x').map(Number), touch = mode === 'touch'
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : Number(process.argv[i + 1]) }, dpr = opt('dpr', touch ? 2 : 1), seed = opt('seed', 7)
mkdirSync(out, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'loa-hands-'))
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`],
})
let bad = 0, n = 0
const sleep = ms => new Promise(r => setTimeout(r, ms)), began = Date.now()
const ok = (what, v, more = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', ((Date.now() - began) / 1000).toFixed(0).padStart(3) + 's', what, more) }
try {
  const page = await browser.newPage()
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: touch, hasTouch: touch })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; console.log(`[${m.type()}]`, m.text().slice(0, 600)) } })
  page.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)) })
  // the same land every time
  await page.evaluateOnNewDocument(`Date.now = () => ${9973 * 100000 + seed - 1} + Math.floor(performance.now()) * 9973`)
  await page.goto(base, { waitUntil: 'load', timeout: 45000 })
  await page.waitForFunction('window.__ready === true', { timeout: 40000 })
  const get = f => page.evaluate(`(() => { const g = loa, s = g.sim.s, h = s.self; return ${f} })()`)
  const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await get(f)) return true; await sleep(40) } return false }
  const shot = name => page.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${name}.jpg`), type: 'jpeg', quality: 86 })
  // the rules run faster while nothing is watched closely, still through the game's own frames
  await page.evaluate(`(() => { const f = loa.sound.update.bind(loa.sound); loa.sound.update = (...a) => { f(...a); for (let i = 1; i < (window.fast ?? 1); i++) loa.sim.step(1 / 30) } })()`)
  const fast = v => page.evaluate(`window.fast = ${v}`)

  /** the middle of the first visible element that matches, and whether a hand there would really hit it */
  const spot = (sel, word = '') => page.evaluate((sel, word) => {
    for (const e of document.querySelectorAll(sel)) {
      const r = e.getBoundingClientRect()
      if (!r.width || !r.height || (word && !(e.textContent + (e.getAttribute('aria-label') ?? '')).toLowerCase().includes(word.toLowerCase()))) continue
      const x = Math.max(4, Math.min(innerWidth - 4, r.left + r.width / 2)), y = r.top + r.height / 2, t = document.elementFromPoint(x, y)
      return { x, y, w: r.width, h: r.height, hit: !!t && (e.contains(t) || t.contains(e)), in: y > 0 && y < innerHeight, under: t && String(t.className || t.tagName) }
    }
    return null
  }, sel, word)
  const tap = async (x, y) => { if (touch) { const t = await page.touchscreen.touchStart(x, y); await sleep(50); await t.end() } else await page.mouse.click(x, y, { delay: 40 }) }
  const press = async (sel, word) => {
    const p = await spot(sel, word)
    if (!p || !p.hit || !p.in) { ok(`press ${sel} ${word ?? ''}`, false, JSON.stringify(p)); return false }
    await tap(p.x, p.y)
    return true
  }
  const key = async (code, ms = 40) => { await page.keyboard.down(code); await sleep(ms); await page.keyboard.up(code) }

  // ---- legs
  let thumb = null
  const keys = new Set(), sx = w * 0.16, sy = h * 0.7
  const legs = async (x, z) => {
    if (touch) {
      if (!x && !z) { if (thumb) { await thumb.end(); thumb = null } return }
      if (!thumb) thumb = await page.touchscreen.touchStart(sx, sy)
      await thumb.move(sx + x * 46, sy + z * 46)
      return
    }
    const want = new Set([x < -0.35 && 'KeyA', x > 0.35 && 'KeyD', z < -0.35 && 'KeyW', z > 0.35 && 'KeyS'].filter(Boolean))
    for (const k of keys) if (!want.has(k)) { await page.keyboard.up(k); keys.delete(k) }
    for (const k of want) if (!keys.has(k)) { await page.keyboard.down(k); keys.add(k) }
  }
  // the way round walls, water and trees as a person sees it at a glance: a few cells ahead on the shortest path
  await page.evaluate(`window.__way = (tx, tz) => {
    const { s, w } = loa.sim, { grid: g, land } = w, h = s.self, N = 128, to = g.cz(tz) * N + g.cx(tx), me = g.cz(h.z) * N + g.cx(h.x), shut = new Uint8Array(N * N), from = new Int32Array(N * N).fill(-1), q = [to]
    const flat = { chong: 1, hoDau: 1, ruong: 1, cong: 1 }
    for (const n of s.wilds) if (n.left > 0 && ['tre', 'cay', 'lim', 'da', 'dong', 'sat'].includes(n.kind)) shut[g.cz(n.z) * N + g.cx(n.x)] = 1
    for (let i = 0; i < N * N; i++) { const b = g.at[i] >= 0 ? w.town.get(g.at[i]) : null; if ((b && !flat[b.kind]) || !land.open(g.wx(i % N), g.wz((i / N) | 0))) shut[i] = 1 }
    shut[me] = shut[to] = 0; from[to] = to
    for (let i = 0; i < q.length && from[me] < 0; i++) { const c = q[i], x = c % N, z = (c / N) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const a = x + dx, b = z + dz, k = b * N + a; if (a < 0 || b < 0 || a >= N || b >= N || from[k] >= 0 || shut[k] || (dx && dz && (shut[z * N + a] || shut[b * N + x]))) continue; from[k] = c; q.push(k) } }
    if (from[me] < 0) return { x: tx, z: tz }
    let c = me; for (let i = 0; i < 2 && c !== to; i++) c = from[c]
    return c === to ? { x: tx, z: tz } : { x: g.wx(c % N), z: g.wz((c / N) | 0) }
  }`)
  const walk = async (x, z, near = 1.6, ms = 25000) => {
    const t = Date.now()
    let px = 1e9, pz = 0, stuck = 0, side = 1
    while (Date.now() - t < ms) {
      const q = await get(`({ x: h.x, z: h.z, to: __way(${x}, ${z}) })`), l = Math.hypot(x - q.x, z - q.z), dx = q.to.x - q.x, dz = q.to.z - q.z, d = Math.hypot(dx, dz) || 1
      if (l < near) { await legs(0, 0); return true }
      stuck = Math.hypot(q.x - px, q.z - pz) < 0.12 ? stuck + 1 : Math.max(0, stuck - 0.34)
      px = q.x; pz = q.z
      if (stuck > 5) { stuck = 0; side = -side; await legs((-dz / d) * side, (dx / d) * side); await sleep(350) }
      await legs(dx / d, dz / d)
      await sleep(40)
    }
    await legs(0, 0)
    return false
  }
  const use = async ms => { if (touch) { const p = await spot('.l-dung'); if (p?.hit) await tap(p.x, p.y); else await get(`(g.use(), 0)`) } else await key('KeyE', ms) }
  const nearest = kind => get(`(() => { const q = s.wilds.filter(n => n.kind === '${kind}' && n.left > 0).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0]; return q && { x: q.x, z: q.z } })()`)
  const gather = async (kind, res, upTo) => {
    const t = Date.now()
    while ((await get(`s.stock.${res}`)) < upTo && Date.now() - t < 70000) {
      const q = await nearest(kind)
      if (!q) return false
      if (!(await walk(q.x, q.z, 2.2, 14000))) { console.log('        could not get to', kind, JSON.stringify(q), await get(`JSON.stringify({ x: h.x, z: h.z, down: h.down, screen: g.screen, board: g.opened(), go: g.input.go, way: __way(${q.x}, ${q.z}) })`)); return false }
      const had = await get(`s.stock.${res}`)
      if (touch) { await use(); await sleep(250); await until(`h.work < 0 || s.stock.${res} >= ${upTo}`, 9000) }
      else { await page.keyboard.down('KeyE'); await until(`s.stock.${res} >= ${upTo} || !s.wilds.some(n => n.kind === '${kind}' && n.left > 0 && Math.hypot(n.x - h.x, n.z - h.z) < 3)`, 9000); await page.keyboard.up('KeyE') }
      if ((await get(`s.stock.${res}`)) === had) await legs(0.4, 0.4), await sleep(250), await legs(0, 0)
    }
    return (await get(`s.stock.${res}`)) >= upTo
  }
  /** what the slip over the fire asks for */
  const slip = name => until(`(q => q.classList.contains('hien') && q.querySelector('b').textContent === '${name}')(document.querySelector('.l-bep'))`, 5000)
  const line = f => until(`g.guide.page === '${f}'`, 5000)
  const at = (x, z) => get(`g.view.project(${x}, g.sim.w.land.y(${x}, ${z}), ${z})`)
  /** a card in the hand, then a press or a line on the ground */
  const lay = async (kind, a, b) => {
    const i = await get(`g.card('${kind}')`)
    if (touch) { if (!(await spot('.l-khay .l-the'))) { await press('.l-bua'); await sleep(350) } await press('.l-khay .l-the', { luy: 'Lũy', chong: 'Bãi chông', thieu: 'Giàn thiêu', choiNo: 'Chòi nỏ' }[kind]) } else await key('Digit' + i)
    ok(`card ${i} takes ${kind} in the hand`, await until(`g.plan()?.kind === '${kind}'`, 1500))
    await sleep(500)
    const p = await at(...a), q = b && await at(...b)
    if (touch) {
      const f = await page.touchscreen.touchStart(p.x, p.y); await sleep(60)
      if (q) for (let k = 1; k <= 8; k++) { await f.move(p.x + (q.x - p.x) * k / 8, p.y + (q.y - p.y) * k / 8); await sleep(30) }
      await f.end(); await sleep(300); await shot('dat-' + kind); await press('.l-dat')
    } else {
      await page.mouse.move(p.x, p.y); await sleep(200)
      await page.mouse.down(); await sleep(60)
      if (q) for (let k = 1; k <= 8; k++) { await page.mouse.move(p.x + (q.x - p.x) * k / 8, p.y + (q.y - p.y) * k / 8); await sleep(30) }
      await sleep(120); await shot('dat-' + kind); await page.mouse.up()
    }
    await sleep(300)
  }
  /** something out of the board of the fire */
  const make = async (name, done) => {
    await walk(0, 6.6, 1.4); await until(`g.near()?.kind === 'nha' || g.opened() >= 0`, 2500)
    await use(); ok('E opens the board of the fire', await until(`g.opened() >= 0`, 1500))
    await sleep(450); await shot('bang-' + name.split(' ')[0])
    await press('.l-nha .l-the', name)
    ok(`${name} is made`, await until(done, 1500))
    if (touch) await press('.l-x'); else await key('Escape')
    ok('the board closes', await until(`g.opened() < 0 && g.screen === 'choi'`, 1200))
  }

  /** out of the hand again; on a touch screen the row of cards then lies over the stick until it is folded away */
  const away = async (how = 'Escape') => {
    if (!touch) { if (how === 'right') await page.mouse.click(w / 2, h * 0.45, { button: 'right' }); else await key('Escape') } else { if (await spot('.l-thoi')) await press('.l-thoi'); await sleep(300); if (await spot('.l-dong-khay')) { await press('.l-dong-khay'); await sleep(200) } }
    return until(`!g.plan()`, 1000)
  }

  // ---- title
  await sleep(1200)
  await shot('mo-dau')
  await press('button', 'Bắt đầu'); await sleep(500); await press('.mh-tg-kieu button', 'Mười ngày giữ thành'); await sleep(200); await press('button', 'Vào trận')
  ok('the first button opens the first morning', await until(`g.screen === 'choi' && s.day === 1 && s.phase === 'sang'`, 2500))
  await sleep(2600); await shot('buoc-1')

  // ---- day 1
  const a = await get(`({ x: h.x, z: h.z })`)
  await legs(0.1, 1); await sleep(700); await legs(0, 0); await sleep(120)
  const b = await get(`({ x: h.x, z: h.z })`)
  ok('walking, down the screen', b.z - a.z > 2, `moved ${(b.x - a.x).toFixed(1)} ${(b.z - a.z).toFixed(1)}`)
  ok('then what the fire needs is shown', await line('nhom') && await slip('Bếp lửa')); await sleep(400); await shot('canh-kho')
  ok('sticks', await gather('canh', 'go', 12)); ok('it still asks for pebbles', await slip('Bếp lửa'))
  ok('pebbles', await gather('cuoi', 'da', 8)); ok('then to the fire', await line('nhom'))
  await walk(0, 4, 1.5); await sleep(200); await shot('nhom-lua'); await use()
  ok('E lights the fire', await until(`s.works.some(b => b.kind === 'loi')`, 2000)); await sleep(700); await shot('lua-chay')
  ok('grass', await gather('tranh', 'rom', 8))
  if ((await get('s.stock.go')) < 5) ok('more sticks', await gather('canh', 'go', 5)); if ((await get('s.stock.da')) < 4) await gather('cuoi', 'da', 4)
  await make('Rìu đá', `h.tool === 1`)
  // the one villager may have fetched enough of it meanwhile, then it is the crossbow already
  ok('then what the crossbow needs', await line('no') && await slip('Nỏ'), await get(`g.guide.page + ', ' + s.stock.tre + ' bamboo'`))
  ok('bamboo', await gather('tre', 'tre', 26))
  await make('Nỏ', `h.owned.includes('no')`)
  if ((await get('s.stock.tre')) < 16) ok('more bamboo', await gather('tre', 'tre', 16))
  const f = await get(`g.guide.way()`), sideX = -f.dz, sideZ = f.dx, on = (r, t) => [f.x + f.dx * r + sideX * t, f.z + f.dz * r + sideZ * t]
  await walk(...on(-5, 0), 2)
  await lay('luy', on(0, -6), on(0, 6))
  ok('a wall in one stroke', (await get(`s.works.filter(b => b.kind === 'luy').length`)) >= 5, await get(`s.works.filter(b => b.kind === 'luy').length + ' pieces, ' + s.stock.tre + ' bamboo left'`))
  ok('it stays in the hand', await get(`g.plan()?.kind === 'luy'`))
  ok('and can be put away', await away('right'))
  if ((await get('s.stock.tre')) < 6) ok('more bamboo', await gather('tre', 'tre', 6))
  await walk(...on(-3, 0), 2)
  await lay('chong', on(4, -2), on(4, 2)); ok('stakes go in', await until(`s.works.some(b => b.kind === 'chong')`, 1500))
  await away()
  if ((await get('s.stock.go')) < 10) ok('a tree', await gather('cay', 'go', 10)); if ((await get('s.stock.da')) < 4) await gather('cuoi', 'da', 4)
  if (await get(`s.phase === 'sang'`)) {
    await walk(...on(-3, 3), 2)
    await lay('thieu', on(-6, -5)); ok('the pyre stands', await until(`s.works.some(b => b.kind === 'thieu')`, 1500))
    if (touch || (await get('!!g.plan()'))) await away()
  }

  // ---- pages over the game
  await page.evaluate('loa.sim.s.self.points++')
  if (!touch) {
    await page.keyboard.down('KeyD'); await key('KeyK'); ok('K opens the tree', await until(`g.screen === 'cay'`, 1000))
    const t0 = await get('s.time'); await sleep(500); ok('time stands still', (await get('s.time')) === t0); await shot('cay')
    await key('KeyK'); ok('and closes it', await until(`g.screen === 'choi'`, 1000)); await sleep(120)
    ok('a key held all the while still walks', await get('g.input.go.x > 0.9')); await page.keyboard.up('KeyD')
    await key('KeyT'); ok('T the generals', await until(`g.screen === 'tuong'`, 1000)); await key('Escape'); await until(`g.screen === 'choi'`, 1000)
    await key('Escape'); ok('Esc is a rest', await until(`g.screen === 'dung'`, 1000)); await sleep(300); await shot('nghi'); await key('Escape'); ok('and again goes on', await until(`g.screen === 'choi'`, 1000))
    await page.keyboard.down('KeyS'); await sleep(120); await page.evaluate(`dispatchEvent(new Event('blur'))`); await sleep(80)
    ok('no key sticks when the window loses its focus', await get(`g.input.go.z === 0`)); await page.keyboard.up('KeyS')
    const cd = await get('h.dashCd'); await until('h.dashCd <= 0', 3000); await key('Space'); ok('Space rolls', await until('h.dashCd > 0', 800), String(cd))
    await key('Period'); await sleep(900); ok('the camera turns', await get('Math.abs(g.view.rig.yaw) > 0.5')); await shot('xoay')
    const p0 = await get('({ x: h.x, z: h.z })'); await page.keyboard.down('KeyW'); await sleep(500); await page.keyboard.up('KeyW')
    ok('and up is still away from it', await get(`(() => { const y = g.view.rig.yaw, dx = h.x - ${p0.x}, dz = h.z - ${p0.z}; return -(dx * Math.sin(y) + dz * Math.cos(y)) > 1.5 })()`))
    await key('Comma'); await sleep(700)
  } else await until('h.dashCd <= 0', 3000), await press('.l-ne'), ok('the dodge rolls', await until('h.dashCd > 0', 800))

  // ---- they come
  if (await get(`s.phase === 'sang'`)) { if (touch) await press('.l-an'); else await key('KeyG') }
  ok('the horn calls them', await until(`s.phase === 'giac'`, 1500)); await sleep(900); await shot('giac-toi')
  await walk(...on(-4, 0), 2.5)
  await fast(4); ok('they arrive', await until(`(() => { for (let i = 0; i < s.foes.n; i++) if (Math.hypot(s.foes.x[i] - h.x, s.foes.z[i] - h.z) < 13) return true })()`, 40000)); await fast(1)
  const foe = () => get(`(() => { const i = g.sim.w.army.nearest(h.x, h.z, 40); return i < 0 ? null : { ...g.view.project(s.foes.x[i], s.foes.y[i] + 0.4, s.foes.z[i]), d: Math.hypot(s.foes.x[i] - h.x, s.foes.z[i] - h.z), wx: s.foes.x[i], wz: s.foes.z[i] } })()`)
  /** holds the attack and stays between three and twelve steps from the nearest of them, until that part of the day is over */
  const battle = async (phase, ms, idle) => {
    const t = Date.now()
    let hand = null
    if (touch) { const p = await spot('.l-danh-nut'); ok('the attack is under the thumb', !!p?.hit, p?.hit ? '' : JSON.stringify(p)); if (p) hand = await page.touchscreen.touchStart(p.x, p.y) } else { const p = await foe(); if (p) await page.mouse.move(p.x, p.y); await page.mouse.down() }
    await sleep(500); await shot('danh-' + phase)
    while (Date.now() - t < ms && (await get(`s.phase === '${phase}'`))) {
      const p = await foe()
      if (p && !touch && p.on) await page.mouse.move(p.x, p.y)
      if (p) { const q = await get('({ x: h.x, z: h.z })'), dx = (p.wx - q.x) / p.d, dz = (p.wz - q.z) / p.d; await legs(...(p.d < 4 ? [-dx, -dz] : p.d > 12 ? [dx, dz] : [0, 0])) } else await legs(0, 0)
      await fast(p ? 1 : idle)
      await sleep(60)
    }
    await legs(0, 0); if (hand) await hand.end(); else if (!touch) await page.mouse.up()
    await fast(1)
  }
  const fell = await get('g.guide.felled')
  await battle('giac', 60000, 5)
  ok('his own hand felled some', (await get('g.guide.felled')) > fell, `${(await get('g.guide.felled')) - fell} of ${await get('s.killed')}`)
  ok('the invasion is over', await until(`s.phase === 'chieu'`, 9000), await get('s.phase')); await sleep(1500); await shot('chieu')

  // ---- the bodies
  const took = await get('s.report.gathered')
  for (let i = 0; i < 6 && (await get(`s.phase === 'chieu'`)); i++) {
    const q = await get(`(() => { const b = g.sim.w.dead.near(h.x, h.z, 60); return b && { x: b.x, z: b.z } })()`)
    if (!q) break
    if (!(await walk(q.x, q.z, 1.5, 12000))) break
    await use(120); await until(`h.load.length > 0`, 1500); await sleep(700); if (!i) await shot('vac')
    const p = await get(`(() => { const b = s.works.find(b => b.kind === 'thieu' && !b.ruined) ?? s.works[0]; return { x: b.x, z: b.z } })()`)
    await walk(p.x, p.z, 5.2, 12000); await until(`g.near()?.kind === 'thieu'`, 600); await use(60); await sleep(250)
  }
  ok('bodies are brought in and paid for', (await get('s.report.gathered')) > took && (await get('s.stock.tien')) > 0, await get(`s.report.gathered + ' in, ' + s.stock.tien + ' coins, ' + s.bodies.length + ' left'`))
  await shot('gom-xong')
  await fast(6)
  ok('night falls', await until(`s.phase === 'dem' || s.phase === 'rangDong' || s.day === 2`, 20000)); await fast(1); await sleep(2500); await shot('dem')
  await walk(0, 7, 2.5, 9000)
  if (await get(`s.phase === 'dem' && s.foes.n > 0`)) await battle('dem', 60000, 8)
  await fast(8); ok('morning comes', await until(`s.day === 2 && s.phase === 'sang'`, 40000), await get(`s.phase + ' ' + s.day`)); await fast(1)
  ok('and is remembered', await until(`!!JSON.parse(localStorage.getItem('loa-thanh.ban-luu'))`, 1000) && (await get('g.saved()?.day')) === 2)
  await sleep(2600); await shot('sang-2')
  await get('(g.toTitle(), 0)'); await sleep(900); await press('button', 'Chơi tiếp'); ok('it can be taken up again from the title', await until(`g.screen === 'choi' && s.day === 2`, 2500)); await sleep(1200); await shot('choi-tiep')
} catch (e) { bad++; console.log(' FAIL ', String(e.stack ?? e).slice(0, 700)) } finally { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
console.log(bad ? `${mode} ${size}: ${bad} problems` : `${mode} ${size}: all good`)
