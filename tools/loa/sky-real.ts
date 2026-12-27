/**
 * The same questions as sky-rules.ts to the project itself, over its own line, and many of them truly at once.
 *   LOA_URL=https://<project>.supabase.co LOA_KEY=<publishable key> node tools/loa/sky-real.ts [rounds]
 * Three players without a name are signed in and their worlds are taken away at the end; the players themselves stay in
 * auth.users until somebody deletes them, their numbers are printed.
 */
import { randomUUID as id } from 'node:crypto'
const url = process.env.LOA_URL!, key = process.env.LOA_KEY!, rounds = +(process.argv[2] ?? 30)
let bad = 0, n = 0; const ok = (name: string, v: unknown, m: unknown = '') => { n++; if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', name, v ? '' : JSON.stringify(m)?.slice(0, 400)) }
type Said = { status: number; body: any }
const ask = async (path: string, token: string | null, body?: unknown, head: Record<string, string> = {}): Promise<Said> => { const r = await fetch(url + path, { method: body === undefined ? 'GET' : 'POST', headers: { apikey: key, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...head }, body: body === undefined ? undefined : JSON.stringify(body) }), t = await r.text(); let b: any = t; try { b = t ? JSON.parse(t) : null } catch { /* as it is */ } return { status: r.status, body: b } }
const call = (token: string | null, fn: string, args: object) => ask('/rest/v1/rpc/' + fn, token, args)
const sign = async () => { const r = await ask('/auth/v1/signup', null, { data: {} }); if (!r.body?.access_token) throw new Error(`no sign-in: ${r.status} ${JSON.stringify(r.body)}`); return { t: r.body.access_token as string, refresh: r.body.refresh_token as string, id: r.body.user.id as string, life: r.body.expires_in, anon: r.body.user.is_anonymous } }
const [A, B, C] = [await sign(), await sign(), await sign()]; console.log('players:', A.id, B.id, C.id)
ok('signed in without a name', A.anon === true && A.life > 0, A.life)
const b64 = (t: string) => Buffer.from(t).toString('base64'), save = (t: string | null, w: string, s: string, term: number | null, base: number, text: string) => call(t, 'tg_put', { p_world: w, p_session: s, p_term: term, p_base: base, p_body: b64(text), p_name: 'Thử', p_fire: 1, p_day: 1, p_hours: 0 }), read = async (t: string, w: string) => { const r = await call(t, 'tg_fetch', { p_world: w }); return r.body?.body ? Buffer.from(r.body.body, 'base64').toString() : r }
const worlds = Array.from({ length: 5 }, id)
try {
  const codes = await Promise.all(worlds.map(async w => (await call(A.t, 'tg_make', { p_id: w, p_name: 'Thử', p_preset: 'lapQuoc' })).body)), W = worlds[0], s = id(); ok('worlds are made', codes.every(c => /^[2-9a-hj-km-np-z]{10}$/.test(c)), codes)
  const t = (await call(A.t, 'tg_take', { p_world: W, p_session: s })).body; ok('the seat is taken', t.term === 1 && t.head === 0, t); ok('and a save put away', (await save(A.t, W, s, 1, 0, 'mot')).body === 1); ok('and read', (await read(A.t, W)) === 'mot')

  console.log('strangers')
  const calls = [['tg_fetch', { p_world: W }], ['tg_take', { p_world: W, p_session: id() }], ['tg_stay', { p_world: W, p_session: s, p_term: 1 }], ['tg_leave', { p_world: W, p_session: s, p_term: 1 }], ['tg_drop', { p_world: W }]] as const
  for (const [fn, a] of calls) { const r = await call(C.t, fn, a); ok(`signed in, but no member: ${fn}`, r.status === 404 && r.body.message === 'khong-co', r) } ok('nor save', (await save(C.t, W, s, 1, 1, 'pha')).status === 404); ok('and an empty list', (await call(C.t, 'tg_mine', { p_session: s })).body.length === 0)
  for (const [fn, a] of [...calls, ['tg_mine', { p_session: s }], ['tg_enter', { p_code: codes[0] }], ['tg_make', { p_id: id(), p_name: 'x', p_preset: 'lapQuoc' }]] as const) { const r = await call(null, fn, a); ok(`only the key, nobody signed in: ${fn}`, r.status === 401 || r.status === 403, r) }
  for (const [who, tok] of [['a member', A.t], ['a stranger', C.t], ['nobody', null]] as const) for (const tb of ['worlds', 'members', 'snapshots', 'leases', 'turns']) { const r = await ask(`/rest/v1/${tb}?select=*`, tok), q = await ask(`/rest/v1/${tb}?select=*`, tok, undefined, { 'accept-profile': 'loa' }); ok(`${who} does not reach the table ${tb}`, r.status >= 400 && q.status >= 400, [r, q]) }
  ok('a made-up token', (await call(A.t.slice(0, -6) + 'AAAAAA', 'tg_mine', { p_session: s })).status === 401); ok('nothing has changed by any of it', (await read(A.t, W)) === 'mot')

  console.log('at once')
  for (const c of codes) await call(B.t, 'tg_enter', { p_code: c }); await call(A.t, 'tg_leave', { p_world: W, p_session: s, p_term: 1 })
  let twoSeats = 0, twoWrites = 0, none = 0, odd = 0, asked = 0; const slow: number[] = [], heads = worlds.map((_, i) => (i ? 0 : 1)), t0 = Date.now()
  await Promise.all(worlds.map(async (w, k) => { for (let i = 0; i < rounds; i++) {
    const six = Array.from({ length: 6 }, (_, j) => ({ s: id(), t: j % 2 ? A.t : B.t })), t1 = Date.now(), r = await Promise.all(six.map(q => call(q.t, 'tg_take', { p_world: w, p_session: q.s }))); slow.push(Date.now() - t1); asked += 6
    if (r.some(q => q.status !== 200)) odd++
    const won = r.map((q, j) => (q.body?.term ? j : -1)).filter(j => j >= 0), term = r[won[0]]?.body.term ?? 0; if (won.length > 1) twoSeats++; if (!won.length) { none++; continue }
    // the losers try as well, under the number of the one who has it
    const p = await Promise.all(six.map((q, j) => save(q.t, w, q.s, term, heads[k], `${i}/${j}`))), wrote = p.map((q, j) => (q.status === 200 ? j : -1)).filter(j => j >= 0)
    if (wrote.length !== 1 || wrote[0] !== won[0]) twoWrites++; else { heads[k]++; if ((await read(A.t, w)) !== `${i}/${wrote[0]}`) odd++ }
    await call(six[won[0]].t, 'tg_leave', { p_world: w, p_session: six[won[0]].s, p_term: term })
  } }))
  slow.sort((a, b) => a - b); console.log(`      ${asked} asked for a seat, six at once in five worlds, ${((Date.now() - t0) / 1000).toFixed(0)} s; six answers took ${slow[slow.length >> 1]} ms in the middle, ${slow[slow.length - 1]} at most`)
  ok('never two in one seat', twoSeats === 0, twoSeats); ok('always one', none === 0, none); ok('only he writes, and only once', twoWrites === 0, twoWrites); ok('and what he wrote is what is read', odd === 0, odd)
  // one and the same seat, the same save sent five times over
  { const w = worlds[1], q = id(), g = (await call(A.t, 'tg_take', { p_world: w, p_session: q })).body, r = await Promise.all(Array.from({ length: 5 }, () => save(A.t, w, q, g.term, g.head, 'nam lan'))); ok('the same save sent five times at once counts once', r.filter(x => x.status === 200).length === 1 && r.filter(x => x.body?.message === 'lech').length === 4, r.map(x => [x.status, x.body])) }
  { const r = await Promise.all(Array.from({ length: 12 }, () => call(C.t, 'tg_make', { p_id: id(), p_name: 'Nhiều', p_preset: 'thaiBinh' }))), more = await Promise.all(Array.from({ length: 4 }, () => call(C.t, 'tg_make', { p_id: id(), p_name: 'Nhiều', p_preset: 'thaiBinh' }))); const all = (await call(C.t, 'tg_mine', { p_session: s })).body; ok('asked for sixteen worlds at once he gets twelve', all.length === 12 && r.every(x => x.status === 200) && more.every(x => x.body?.message === 'day'), [all.length, more.map(x => x.body)]); await Promise.all(all.map((w: any) => call(C.t, 'tg_drop', { p_world: w.id }))) }
  const body = Buffer.from(Array.from({ length: 34000 }, () => Math.floor(Math.random() * 256))).toString('base64'), q = id(), g = (await call(A.t, 'tg_take', { p_world: worlds[2], p_session: q })).body, t2 = Date.now(), r = await call(A.t, 'tg_put', { p_world: worlds[2], p_session: q, p_term: g.term, p_base: g.head, p_body: body, p_name: 'Thử', p_fire: 1, p_day: 1, p_hours: 0 }), t3 = Date.now(), f = await call(A.t, 'tg_fetch', { p_world: worlds[2] }); ok('a citadel of the usual weight goes there and comes back', r.status === 200 && f.body.body === body, r); console.log(`      ${t3 - t2} ms there, ${Date.now() - t3} back`)
  const nw = await ask('/auth/v1/token?grant_type=refresh_token', null, { refresh_token: A.refresh }); ok('a new token for the old one, and it is still him', nw.status === 200 && nw.body.user.id === A.id && (await call(nw.body.access_token, 'tg_mine', { p_session: s })).body.length === 5, nw.status)
} finally { const r = await Promise.all(worlds.map(w => call(A.t, 'tg_drop', { p_world: w }))); ok('and all of it is taken away', r.every(x => x.status < 300) && (await call(B.t, 'tg_mine', { p_session: id() })).body.length === 0, r) }
console.log(bad ? `${bad} of ${n} bad` : `all good, ${n}`); process.exit(bad ? 1 : 0)
