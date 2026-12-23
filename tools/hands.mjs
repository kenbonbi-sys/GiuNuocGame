// Plays the first day and night with real key presses, mouse moves or fingers, and checks that each one did its job.
//   node tools/hands.mjs http://localhost:3000/ .shots/hands key|touch 1280x720 [--dpr 2]
// Only looks at the game's state to know where to go; every order goes through the page like a player's would.
import puppeteer from 'puppeteer-core'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [base, out, mode, size] = process.argv.slice(2), [w, h] = size.split('x').map(Number), touch = mode === 'touch'
const d = process.argv.indexOf('--dpr'), dpr = d > 0 ? Number(process.argv[d + 1]) : touch ? 2 : 1
mkdirSync(out, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'gn-hands-'))
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`],
})
let bad = 0, n = 0
const sleep = ms => new Promise(r => setTimeout(r, ms))
const ok = (what, v, more = '') => { if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', what, more) }
try {
  const page = await browser.newPage()
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: touch, hasTouch: touch })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') { bad++; console.log(`[${m.type()}]`, m.text().slice(0, 600)) } })
  page.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)) })
  await page.goto(base, { waitUntil: 'load', timeout: 45000 })
  await page.waitForFunction('window.__ready === true', { timeout: 20000 })
  const get = f => page.evaluate(`(() => { const g = giuNuoc, s = g.sim.s, h = s.hero; return ${f} })()`)
  const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await get(f)) return true; await sleep(40) } return false }
  const shot = name => page.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${name}.jpg`), type: 'jpeg', quality: 86 })

  /** the middle of the first visible element that matches, and whether a finger there would really hit it */
  const spot = (sel, word = '') => page.evaluate((sel, word) => {
    for (const e of document.querySelectorAll(sel)) {
      const r = e.getBoundingClientRect()
      if (!r.width || !r.height || (word && !e.textContent.toLowerCase().includes(word.toLowerCase()))) continue
      const x = Math.max(4, Math.min(innerWidth - 4, r.left + r.width / 2)), y = r.top + r.height / 2, t = document.elementFromPoint(x, y)
      return { x, y, w: r.width, h: r.height, hit: !!t && (e.contains(t) || t.contains(e)), in: y > 0 && y < innerHeight, under: t && (t.className || t.tagName) }
    }
    return null
  }, sel, word)
  const press = async (sel, word) => {
    const p = await spot(sel, word)
    if (!p || !p.hit || !p.in) { ok(`press ${sel} ${word ?? ''}`, false, JSON.stringify(p)); return false }
    if (touch) { const t = await page.touchscreen.touchStart(p.x, p.y); await sleep(50); await t.end() } else await page.mouse.click(p.x, p.y, { delay: 40 })
    return true
  }

  // ---- legs
  let thumb = null, keys = new Set()
  const sx = w > h ? w * 0.16 : w * 0.24, sy = h * (w > h ? 0.68 : 0.66)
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
  const walk = async (x, z, near = 1.2, ms = 9000) => {
    const t = Date.now()
    while (Date.now() - t < ms) {
      const q = await get(`({ x: h.x, z: h.z })`), dx = x - q.x, dz = z - q.z, l = Math.hypot(dx, dz)
      if (l < near) { await legs(0, 0); return true }
      // walk around the drum and the house
      const c = Math.hypot(q.x, q.z) < 9 && (q.x * dx + q.z * dz) < 0 ? 0.9 : 0
      let mx = dx / l, mz = dz / l
      if (c) { const s = Math.sign(q.x * dz - q.z * dx) || 1; mx += (-q.z / 9) * s * c * 1.4; mz += (q.x / 9) * s * c * 1.4; const m = Math.hypot(mx, mz) || 1; mx /= m; mz /= m }
      await legs(mx, mz)
      await sleep(45)
    }
    await legs(0, 0)
    return false
  }
  const use = async () => { if (touch) return press('.o-nhat'); await page.keyboard.press('KeyE'); return true }
  const gather = async (kind, upTo) => {
    for (let i = 0; i < 16 && (await get(`s.stock.${kind}`)) < upTo; i++) {
      const q = await get(`s.nodes.filter(n => n.kind === '${kind}' && n.left > 0).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0]`)
      if (!q) return
      await walk(q.x, q.z, 1.7)
      if (!(await until(`!!g.near()`, 1500))) continue
      await use()
      await until(`g.sim.task < 0 || s.stock.${kind} >= ${upTo}`, 7000)
    }
  }
  /** choose a card, then press the ground the light falls on */
  const lay = async (kind, key, word) => {
    ok(`the light is on ${word}`, await until(`g.guide.page.includes('the:${kind}')`, 6000), await get(`g.guide.page`))
    await sleep(750); await shot('chon-' + kind)
    if (touch) await press('.the-hang .the', word); else await page.keyboard.press(key)
    ok(`${word} is in hand`, await until(`g.planning() === '${kind}'`, 1500))
    await sleep(1300)
    const p = await get(`(() => { const t = g.sim.board.tiles[g.guide.site]; return { ...g.view.project(t.cx, g.sim.groundY(t.id), t.cz), ok: g.allowed(t.id) } })()`)
    ok('the light has moved to the ground, in sight', p.on && p.ok, JSON.stringify(p))
    if (!touch) { await page.mouse.move(p.x, p.y); await sleep(350) }
    await shot('dat-' + kind)
    if (touch) { const f = await page.touchscreen.touchStart(p.x, p.y); await sleep(60); await f.end() } else await page.mouse.click(p.x, p.y, { delay: 40 })
    return until(`s.buildings.some(b => b.kind === '${kind}')`, 2500)
  }
  const site = kind => get(`(() => { const t = g.sim.board.tiles[g.guide.bot.site('${kind}')]; return { id: t.id, x: t.cx, z: t.cz } })()`)

  // ---- title
  await sleep(1500)
  await shot('mo-dau')
  await press('button, [role=button]', 'Bắt đầu')
  ok('the first button opens the poem', await until(`g.now === 'tho'`))
  await sleep(700); await press('.tho-bo')
  ok('which can be skipped into the first morning', await until(`g.now === 'choi'`))
  await sleep(1800)
  await shot('buoc-1')

  // ---- day 1, following the light
  ok('the light comes on', await until(`!!g.guide.page`, 5000)); await sleep(900); await shot('di')
  const a = await get(`({ x: h.x, z: h.z })`)
  await legs(0.2, 1); await sleep(1100); await legs(0, 0)
  const b = await get(`({ x: h.x, z: h.z })`)
  ok('walking', Math.hypot(b.x - a.x, b.z - a.z) > 4, `moved ${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)}`)
  ok('then to the bamboo', await until(`g.guide.step === 1`)); await sleep(700); await shot('toi-tre')
  const q0 = await get(`s.nodes.filter(n => n.kind === 'tre' && n.left > 0).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0]`), had = await get(`s.stock.tre`)
  await walk(q0.x, q0.z, 1.7); await sleep(900)
  ok('standing near takes nothing by itself', (await get(`s.stock.tre`)) === had)
  await shot('gan-tre')
  await use(); ok('E gathers', await until(`s.stock.tre >= ${had} + 4`, 5000))
  ok('a watchtower goes up', await lay('choiNo', 'Digit1', 'Chòi nỏ'))
  ok('stakes go in', await lay('baiCoc', 'Digit2', 'Bãi cọc'))
  const anywhere = async () => { if (touch) { const f = await page.touchscreen.touchStart(w / 2, h * 0.6); await sleep(50); await f.end() } else await page.mouse.click(w / 2, h * 0.6, { delay: 40 }) }
  ok('the light shows the tide', await until(`g.guide.page.startsWith('nuoc')`, 4000)); await sleep(800); await shot('con-nuoc'); await anywhere()
  ok('and the drum', await until(`g.guide.page.startsWith('trong')`, 3000)); await sleep(800); await shot('gong-trong'); await anywhere()
  ok('then leaves the player alone and the clock runs', await until(`s.dayLeft < 1000 && !g.guide.page`, 2500))
  // a board of its own for what stands already
  const t1 = await get(`(() => { const b = s.buildings[0]; return { x: b.x, z: b.z, id: b.tile } })()`)
  await get(`(s.stock.tre += 12, s.stock.dong += 4, 0)`)
  await walk(t1.x, t1.z, 1.4); await until(`g.near()?.kind === 'nha'`, 2000)
  await use(); ok('E opens the board', await until(`g.opened() === ${t1.id}`, 1500))
  await sleep(500); await shot('nang-cap')
  if (touch) await press('.nha-viec .the.rong'); else await page.keyboard.press('KeyE')
  ok('and again upgrades', await until(`s.buildings[0].level === 2`, 1500))
  if (touch) await press('.nha-dau .dong-x'); else await page.keyboard.press('Escape')
  ok('the board closes', await until(`g.opened() < 0 && g.now === 'choi'`, 1200))
  if (touch) await press('.an'); else await page.keyboard.press('KeyT')
  ok('the drum calls the night', await until(`s.phase !== 'ngay'`, 2500))
  ok('night falls', await until(`s.phase === 'dem'`, 9000))

  // ---- night 1
  await page.evaluate(`(() => { const g = giuNuoc, u = g.input.update.bind(g.input); g.input.update = () => { u(); for (let i = 1; i < (window.fast ?? 1); i++) g.sim.step(1 / 60) } })()`)
  await until(`s.enemies.length > 3`, 14000)
  await get(`(s.linh = 100, 0)`)
  ok('at night the light shows the drum', await until(`g.guide.page.startsWith('ban')`, 25000)); await sleep(800); await shot('giu-trong'); await anywhere()
  ok('then the spell', await until(`g.guide.page.startsWith('nui')`, 15000)); await sleep(900)
  await shot('dem-1')
  const foe = async () => get(`(() => { const e = s.enemies.filter(e => e.tile >= 0)[0] ?? s.enemies[0]; return e ? g.view.project(e.x, e.y + .5, e.z) : null })()`)
  let p = await foe()
  const before = await get(`s.linh`)
  if (touch) {
    const o = await spot('.o-nui')
    ok('the spell button is under the thumb', o?.hit && o?.in, JSON.stringify(o))
    if (o) { const f = await page.touchscreen.touchStart(o.x, o.y); await sleep(120); await f.move(o.x - 30, o.y - 18); await sleep(90); await f.move(o.x - 55, o.y - 34); await sleep(260); await shot('ngam-phep'); await f.end() }
  } else {
    if (p) await page.mouse.move(p.x, p.y)
    await page.keyboard.down('KeyQ'); await sleep(350)
    p = await foe(); if (p) await page.mouse.move(p.x, p.y)
    await sleep(150); await shot('ngam-phep'); await page.keyboard.up('KeyQ')
  }
  ok('Nâng Núi is cast', await until(`s.spells.nui.cd > 0 && s.linh < ${before} - 10`, 2000))
  ok('then the horse', await until(`g.guide.page.startsWith('ngua')`, 12000)); await sleep(700); await shot('ngua')
  if (touch) await press('.o-ngua'); else await page.keyboard.press('Space')
  ok('the iron horse runs', await until(`h.dashCd > 0`, 1200))
  // two thumbs at once
  if (touch) {
    await legs(0, -1); await sleep(200)
    const q = await get(`({ x: h.x, z: h.z })`), o = await spot('.o-ngua')
    await until(`h.dashCd <= 0`, 5000)
    if (o) { const f = await page.touchscreen.touchStart(o.x, o.y); await sleep(60); await f.end() }
    ok('stick and button together', await until(`h.dashCd > 0`, 1200))
    await legs(0, 0)
    ok('the stick kept working', await get(`Math.hypot(h.x - ${q.x}, h.z - ${q.z}) > 1`))
  }
  if (touch) await press('.goc button, button[aria-label*="ừng"], [role=button][aria-label*="ừng"]'); else await page.keyboard.press('Escape')
  ok('pause', await until(`g.now === 'dung'`, 1500))
  await sleep(500); await shot('tam-dung')
  const still = await get(`s.t`); await sleep(400)
  ok('time stands still', (await get(`s.t`)) === still)
  if (touch) await press('button', 'tiếp'); else await page.keyboard.press('Escape')
  ok('and goes on', await until(`g.now === 'choi'`, 1500))
  // nobody leaves the drum alone: go home before the clock runs fast
  ok('back to the plaza', await walk(0, 6, 2.5, 12000))
  await page.evaluate('window.fast = 16')
  if (process.argv.includes('--trace')) for (let i = 0; i < 60; i++) {
    const v = await get(`s.phase + ' t' + s.t.toFixed(0) + ' drum ' + s.drumHp.toFixed(0) + ' foes ' + s.enemies.length + ' near ' + s.enemies.filter(e => Math.hypot(e.x, e.z) < 7).map(e => e.kind + ':' + e.hp.toFixed(0)).join(',') + ' hero ' + h.x.toFixed(1) + ',' + h.z.toFixed(1) + ' hp ' + h.hp.toFixed(0) + ' shot ' + h.sinceShot.toFixed(1) + ' towers ' + s.buildings.filter(b => b.kind === 'choiNo').map(b => b.hp.toFixed(0) + (b.ruined ? 'x' : '') + '/' + b.sinceShot.toFixed(1)).join(' ')`)
    console.log('   ', v); if (!v.startsWith('dem')) break; await sleep(300)
  }
  ok('morning comes', await until(`s.phase === 'ngay' && s.night === 2`, 26000), await get(`s.phase + ' ' + s.night`))
  await page.evaluate('window.fast = 1')
  await sleep(2600)
  await shot('sang-2')
} catch (e) { bad++; console.log(' FAIL ', String(e.stack ?? e).slice(0, 700)) } finally { await browser.close(); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
console.log(bad ? `${mode} ${size}: ${bad} problems` : `${mode} ${size}: all good`)
