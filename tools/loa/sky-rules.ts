/** Who may do what with the worlds that lie on the network: our migrations on a real Postgres.   node tools/loa/sky-rules.ts */
import { randomUUID as id } from 'node:crypto'
import { makeSky } from './sky-server.ts'
let bad = 0, n = 0; const ok = (name: string, v: unknown, m: unknown = '') => { n++; if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', name, v ? '' : JSON.stringify(m)) }
const sky = await makeSky(), { call } = sky, A = await sky.user(), B = await sky.user(), C = await sky.user(), W = id(), a1 = id(), a2 = id(), b1 = id()
const b64 = (t: string) => Buffer.from(t).toString('base64'), save = (who: string | null, ses: string, term: number | null, base: number, t: string, w = W) => call(who, 'tg_put', { p_world: w, p_session: ses, p_term: term, p_base: base, p_body: b64(t), p_name: 'Âu Lạc', p_fire: 2, p_day: 3, p_hours: 0.5 })
const take = (who: string | null, ses: string, w = W) => call(who, 'tg_take', { p_world: w, p_session: ses }), text = async (who: string) => { const r = await call(who, 'tg_fetch', { p_world: W }); return r.body?.body ? Buffer.from(r.body.body, 'base64').toString() : r }
const past = (sec: number) => sky.db.query(`update loa.leases set until = until - $1 * interval '1 second'`, [sec])

console.log('a world is made and saved')
const code = (await call(A, 'tg_make', { p_id: W, p_name: ' Âu Lạc ', p_preset: 'lapQuoc' })).body
ok('it has a code', /^[2-9a-hj-km-np-z]{10}$/.test(code), code); ok('made twice it is the same', (await call(A, 'tg_make', { p_id: W, p_name: 'x', p_preset: 'lapQuoc' })).body === code)
const t1 = await take(A, a1); ok('the first one gets the seat', t1.body.term === 1 && t1.body.head === 0, t1)
ok('and saves', (await save(A, a1, 1, 0, 'mot')).body === 1); ok('and saves again', (await save(A, a1, 1, 1, 'hai')).body === 2); ok('what was saved is there', (await text(A)) === 'hai', await text(A))
const mine = (await call(A, 'tg_mine', { p_session: a1 })).body; ok('and stands in the list', mine.length === 1 && mine[0].name === 'Âu Lạc' && mine[0].head === 2 && mine[0].mine && !mine[0].busy && mine[0].fire === 2, mine)

console.log('strangers')
for (const [who, name, st] of [[B, 'a stranger', 404], [null, 'nobody at all', 403]] as const) {
  ok(`${name} does not see it`, who ? (await call(who, 'tg_mine', { p_session: b1 })).body.length === 0 : (await call(who, 'tg_mine', { p_session: b1 })).status === st)
  for (const [fn, args] of [['tg_fetch', { p_world: W }], ['tg_take', { p_world: W, p_session: b1 }], ['tg_stay', { p_world: W, p_session: a1, p_term: 1 }], ['tg_leave', { p_world: W, p_session: a1, p_term: 1 }], ['tg_drop', { p_world: W }]] as const) { const r = await call(who, fn, args); ok(`${name}: ${fn} is refused`, r.status === st, r) }
  ok(`${name} cannot save, even with the numbers of the one who plays`, (await save(who, a1, 1, 2, 'pha')).status === st)
  for (const t of ['worlds', 'members', 'snapshots', 'leases', 'turns']) ok(`${name} cannot read the table ${t}`, (await sky.sql(who, `select * from loa.${t}`)).status === 403)
  ok(`${name} cannot write himself in`, (await sky.sql(who, `insert into loa.members values ('${W}', '${B}', 'chu')`)).status === 403)
}
ok('nor call what lies behind', (await sky.sql(B, `select loa.role_in('${W}')`)).status === 403 && (await sky.sql(B, `select loa.new_code()`)).status === 403)
ok('a made-up world and one of somebody else look the same', JSON.stringify(await call(B, 'tg_fetch', { p_world: id() })) === JSON.stringify(await call(B, 'tg_fetch', { p_world: W })))
ok('nobody makes a second one under its number', (await call(B, 'tg_make', { p_id: W, p_name: 'x', p_preset: 'lapQuoc' })).status === 404); ok('nor gets in so', (await call(B, 'tg_mine', { p_session: b1 })).body.length === 0)
ok('anon may run none of our functions', (await sky.db.query(`select count(*)::int as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where (s.nspname = 'loa' or p.proname like 'tg\\_%') and has_function_privilege('anon', p.oid, 'execute')`)).rows[0].n === 0)
ok('every table is locked by rows', (await sky.db.query(`select count(*)::int as n from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'loa' and c.relkind = 'r' and not c.relrowsecurity`)).rows[0].n === 0)
ok('what runs with the rights of its owner has its path nailed down', (await sky.db.query(`select count(*)::int as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where p.prosecdef and s.nspname in ('loa', 'public') and not coalesce(array_to_string(p.proconfig, ',') like '%search_path=%', false)`)).rows[0].n === 0)
ok('and none of it lies in public', (await sky.db.query(`select count(*)::int as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where p.prosecdef and s.nspname = 'public'`)).rows[0].n === 0)

console.log('in by the code')
ok('a wrong one opens nothing', (await call(B, 'tg_enter', { p_code: '2222222222' })).status === 404 && (await call(B, 'tg_enter', { p_code: '' })).status === 404 && (await call(B, 'tg_enter', { p_code: null })).status === 404); ok('without a name one has to sign in first', (await call(null, 'tg_enter', { p_code: code })).status === 403)
ok('the right one does, however it is written', (await call(B, 'tg_enter', { p_code: ` ${code.slice(0, 5).toUpperCase()}-${code.slice(5)} ` })).body === W); ok('twice is once', (await call(B, 'tg_enter', { p_code: code })).body === W)
const his = (await call(B, 'tg_mine', { p_session: b1 })).body[0]; ok('now it is in his list, and somebody is in', his.id === W && !his.mine && his.men === 2 && his.busy, his); ok('and he reads it', (await text(B)) === 'hai')

console.log('one seat')
const no = await take(B, b1); ok('while one plays the other waits', no.body.term === null && no.body.head === 2, no); ok('and cannot save under any number', (await save(B, b1, 1, 2, 'x')).body.message === 'khong-giu' && (await save(B, b1, 2, 2, 'x')).body.message === 'khong-giu' && (await save(B, b1, null, 2, 'x')).body.message === 'khong-giu')
ok('nor can a second window of the first', (await take(A, a2)).body.term === null); ok('whoever has it keeps his number', (await take(A, a1)).body.term === 1); ok('and stays', (await call(A, 'tg_stay', { p_world: W, p_session: a1, p_term: 1 })).body === true)
await call(A, 'tg_leave', { p_world: W, p_session: a1, p_term: 1 }); const nb = await take(B, b1); ok('he leaves and the other gets it under a new number', nb.body.term === 2 && nb.body.head === 2, nb); ok('and saves', (await save(B, b1, 2, 2, 'ba')).body === 3)
ok('whoever left writes no more', (await save(A, a1, 1, 3, 'cu')).body.message === 'khong-giu' && (await save(A, a1, 1, 2, 'cu')).body.message === 'khong-giu'); ok('and is told that he is out', (await call(A, 'tg_stay', { p_world: W, p_session: a1, p_term: 1 })).body === false); ok('nothing was written over', (await text(A)) === 'ba')
await past(46); ok('whoever falls silent loses it after 45 seconds', (await take(A, a1)).body.term === 3); ok('and comes back in vain', (await save(B, b1, 2, 3, 'tre')).body.message === 'khong-giu')
ok('what does not follow is refused', (await save(A, a1, 3, 2, 'x')).body.message === 'lech' && (await save(A, a1, 3, 9, 'x')).body.message === 'lech')
await past(46); ok('silent, but nobody came: he may still save', (await save(A, a1, 3, 3, 'bon')).body === 4)
{ const was = async (n: number) => (await call(A, 'tg_take', { p_world: W, p_session: id(), p_was: n })).body.then, w = [await was(1), await was(2), await was(3), await was(99)]
  ok('it is remembered where each turn ended', w.join() === '2,3,4,', w)
  await call(A, 'tg_leave', { p_world: W, p_session: a1, p_term: 3 }); ok('a last save after getting up counts, and the seat stays free', (await save(A, a1, 3, 4, 'nam')).body === 5 && !(await call(A, 'tg_mine', { p_session: id() })).body[0].busy) }
let both = 0, term = 3, head = 5
for (let i = 0; i < 1000; i++) { await past(100); const s = [id(), id()], r = await Promise.all([take(A, s[0]), take(B, s[1])]), won = r.filter(q => q.body.term !== null).length, w = await Promise.all([save(A, s[0], r[0].body.term ?? term + 1, head, 'A' + i), save(B, s[1], r[1].body.term ?? term + 1, head, 'B' + i)]), wrote = w.filter(q => q.status === 200).length; if (won !== 1 || wrote !== 1) both++; term++; head++ }
ok('two ask at once a thousand times: always one gets it and one writes', both === 0, both)

console.log('kept, and kept small')
const seqs = async () => (await sky.db.query(`select seq::int from loa.snapshots where world_id = $1 order by seq`, [W])).rows.map((r: any) => r.seq)
ok('saves of the same ten minutes take one place', (await seqs()).length === 1, await seqs()); await call(A, 'tg_leave', { p_world: W, p_session: a1, p_term: term })
await past(100); const s = id(), T = (await take(A, s)).body.term; for (let i = 0; i < 14; i++) { await sky.db.query(`update loa.snapshots set begun_at = begun_at - interval '11 minutes'`); await save(A, s, T, head++, 'muoi' + i) }
ok('of those further apart the last ten stay', (await seqs()).length === 10 && Math.max(...await seqs()) === head, await seqs()); ok('and the newest is the one that is read', (await text(A)) === 'muoi13')
const big = await save(A, s, T, head, 'x'.repeat(301000)); ok('too large is refused', big.status === 422, big); const junk = await call(A, 'tg_put', { p_world: W, p_session: s, p_term: T, p_base: head, p_body: '***', p_name: 'x', p_fire: 1, p_day: 1, p_hours: 0 }); ok('nonsense as well', junk.status === 422 && junk.body.message === 'sai', junk)
const nameless = await call(A, 'tg_put', { p_world: W, p_session: s, p_term: T, p_base: head, p_body: b64('x'), p_name: '  ', p_fire: 1, p_day: 1, p_hours: 0 }); ok('and a world without a name', nameless.status === 422, nameless); ok('and nothing has changed by it', (await text(A)) === 'muoi13')

console.log('taken away')
const X = id(); for (let i = 0; i < 11; i++) await call(A, 'tg_make', { p_id: i ? id() : X, p_name: 'T' + i, p_preset: 'thaiBinh' }); const over = await call(A, 'tg_make', { p_id: id(), p_name: 'T', p_preset: 'thaiBinh' }); ok('twelve and no more', over.status === 422 && over.body.message === 'day', over)
ok('a kind that is none', (await call(C, 'tg_make', { p_id: id(), p_name: 'T', p_preset: 'motMat' })).body.message === 'sai')
await call(B, 'tg_drop', { p_world: W }); ok('a friend only takes it out of his own list', (await call(B, 'tg_mine', { p_session: b1 })).body.length === 0 && (await text(A)) === 'muoi13'); ok('and is outside again', (await call(B, 'tg_fetch', { p_world: W })).status === 404)
await call(B, 'tg_enter', { p_code: code }); await call(A, 'tg_drop', { p_world: W }); ok('whoever made it takes it away for all', (await call(B, 'tg_fetch', { p_world: W })).status === 404 && (await seqs()).length === 0 && (await sky.db.query('select count(*)::int as n from loa.leases where world_id = $1', [W])).rows[0].n === 0)
await call(A, 'tg_make', { p_id: X, p_name: 'x', p_preset: 'thaiBinh' }); const cx = (await call(A, 'tg_make', { p_id: X, p_name: 'x', p_preset: 'thaiBinh' })).body; await call(B, 'tg_enter', { p_code: cx }); await sky.db.query('delete from auth.users where id = $1', [A]); ok('a player who is gone does not take the world of his friends along', (await call(B, 'tg_mine', { p_session: b1 })).body.length === 1)
console.log(bad ? `${bad} of ${n} bad` : `all good, ${n}`); process.exit(bad ? 1 : 0)
