/**
 * A Supabase small enough for a test: a real Postgres in this process (PGlite) with our own migrations, and in front of it the few
 * addresses the page asks: sign-in without a name, a new token for an old one, the functions of `public`.
 *   node tools/loa/sky-server.ts [port]        then VITE_LOA_URL=http://localhost:<port> VITE_LOA_KEY=thu npx vite ...
 * PGlite is no part of the project: npm i --no-save @electric-sql/pglite, or its folder in LOA_PGLITE.
 */
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'

const where = process.env.LOA_PGLITE
const lib = await (where ? import(pathToFileURL(where + '/dist/index.js').href) : import('@electric-sql/pglite' as string)).catch(() => { console.log('PGlite is missing: npm i --no-save @electric-sql/pglite'); process.exit(2) })
const DIR = new URL('../../supabase/migrations/', import.meta.url)

type Said = { status: number; body: any }
export interface Sky {
  db: any
  user(): Promise<string>
  /** as `who` (null: nobody signed in, only the key) */
  call(who: string | null, fn: string, args: Record<string, unknown>): Promise<Said>
  sql(who: string | null, q: string): Promise<Said>
}
export async function makeSky(): Promise<Sky> {
  const db = new lib.PGlite()
  // what a project of Supabase has before the first migration, as far as ours lean on it; and what it gives away by itself
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
    create table auth.users (id uuid primary key, is_anonymous boolean default true);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub', '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`)
  for (const f of readdirSync(DIR).sort()) await db.exec(readFileSync(new URL(f, DIR), 'utf8'))
  const as = (who: string | null, q: string, p: unknown[] = []): Promise<Said> => db.transaction(async (t: any) => {
    await t.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(who ? { sub: who, role: 'authenticated' } : { role: 'anon' })])
    await t.exec(`set local role ${who ? 'authenticated' : 'anon'}`)
    return { status: 200, body: (await t.query(q, p)).rows }
  }).catch((e: any) => { const c = String(e.code ?? ''); return { status: /^PT\d{3}$/.test(c) ? +c.slice(2) : c === '42501' ? 403 : c === '42883' ? 404 : 400, body: { code: c, message: e.message } } })
  return {
    db,
    async user() { const id = randomUUID(); await db.query('insert into auth.users (id) values ($1)', [id]); return id },
    async call(who, fn, args) {
      if (!/^[a-z_]+$/.test(fn)) return { status: 404, body: null }
      const k = Object.keys(args), r = await as(who, `select public.${fn}(${k.map((q, i) => `${q} => $${i + 1}`).join(', ')}) as v`, k.map(q => args[q]))
      // numbers of 64 bits go over the line as numbers
      return r.status === 200 ? { status: 200, body: typeof r.body[0].v === 'bigint' ? Number(r.body[0].v) : r.body[0].v } : r
    },
    sql: (who, q) => as(who, q),
  }
}

/** `hold`: what a test may do to the line: say 'cut' to let nothing through, 'deaf' to do what is asked and lose the answer */
export async function serve(port: number) {
  const sky = await makeSky(), tokens = new Map<string, { id: string; until: number }>(), fresh = new Map<string, string>()
  const hold = { mode: '' as '' | 'cut' | 'deaf', life: 3600, asked: [] as string[] }
  const session = (id: string) => { const a = 'a.' + randomUUID(), r = randomUUID(); tokens.set(a, { id, until: Date.now() + hold.life * 1000 }); fresh.set(r, id); return { access_token: a, token_type: 'bearer', expires_in: hold.life, expires_at: Math.floor(Date.now() / 1000) + hold.life, refresh_token: r, user: { id, is_anonymous: true } } }
  const srv = createServer(async (q, s) => {
    const head = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*', 'content-type': 'application/json' }
    if (q.method === 'OPTIONS') { s.writeHead(204, head); s.end(); return }
    const u = new URL(q.url!, 'http://x'); let t = ''; for await (const c of q) t += c
    const say = (r: Said) => { if (hold.mode === 'deaf') { s.destroy(); return } s.writeHead(r.status, head); s.end(JSON.stringify(r.body ?? null)) }
    if (u.pathname === '/hold') { Object.assign(hold, JSON.parse(t || '{}')); s.writeHead(200, head); s.end(JSON.stringify(hold)); return }
    if (hold.mode === 'cut') { s.destroy(); return }
    if (!q.headers.apikey) { say({ status: 401, body: { message: 'No API key found in request' } }); return }
    const b = t ? JSON.parse(t) : {}
    hold.asked.push(u.pathname.split('/').pop()!)
    if (u.pathname === '/auth/v1/signup') { say({ status: 200, body: session(await sky.user()) }); return }
    if (u.pathname === '/auth/v1/token') { const id = fresh.get(b.refresh_token); fresh.delete(b.refresh_token); say(id ? { status: 200, body: session(id) } : { status: 400, body: { error_code: 'refresh_token_not_found' } }); return }
    const fn = u.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/)?.[1], bearer = q.headers.authorization?.replace('Bearer ', ''), who = bearer ? tokens.get(bearer) : null
    if (bearer && (!who || who.until < Date.now())) { say({ status: 401, body: { code: 'PGRST303', message: 'JWT expired' } }); return }
    say(fn ? await sky.call(who?.id ?? null, fn, b) : { status: 404, body: null })
  })
  await new Promise<void>(r => srv.listen(port, () => r()))
  return { sky, hold, port: (srv.address() as { port: number }).port, close: () => { srv.closeAllConnections(); srv.close() } }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const s = await serve(+(process.argv[2] ?? 3300)); console.log(`http://localhost:${s.port}`) }
