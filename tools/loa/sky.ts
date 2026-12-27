/** The worlds in two browsers and on the network between them: gone on with elsewhere, a broken line, lost answers, a full browser.   node tools/loa/sky.ts */
import { serve } from './sky-server.ts'
import { Cloud, pack, unpack } from '../../src/loa/net/cloud.ts'
import { Shut, SkyShelf } from '../../src/loa/net/sky.ts'
import type { WorldInfo } from '../../src/loa/worlds.ts'
let bad = 0, n = 0; const ok = (name: string, v: unknown, m: unknown = '') => { n++; if (!v) bad++; console.log(v ? '  ok  ' : ' FAIL ', name, v ? '' : JSON.stringify(m)) }
if (!process.argv.includes('-v')) console.info = () => {}
const { sky, hold, port, close } = await serve(0), place = { url: `http://localhost:${port}`, key: 'thu' }
/** one browser; `room`: letters it holds */
const browser = (room = Infinity) => {
  const kept = new Map<string, string>(), drawer = {
    deaf: false, get<T>(k: string): T | null { const v = kept.get(k); return v === undefined ? null : JSON.parse(v) },
    set(k: string, v: unknown) { const t = JSON.stringify(v); let sum = t.length; for (const [q, w] of kept) if (q !== k) sum += w.length; if (sum <= room) kept.set(k, t) }, drop(k: string) { kept.delete(k) },
  }
  const heard: string[] = []
  /** a window of it */
  const open = () => { const s = new SkyShelf(new Cloud(place, drawer), drawer, { turn() {}, fork: (_, name) => { heard.push('fork ' + name) }, lost: () => { heard.push('lost') } }); return s }
  return { kept, drawer, heard, open }
}
let clock = 1000; const info = (id: string, name: string, hours = 0): WorldInfo => ({ id, name, preset: 'lapQuoc', fire: 1, day: 1, hours, at: ++clock })
const till = async (f: () => unknown, ms = 3000) => { for (let t = 0; t < ms; t += 10) { if (await f()) return true; await new Promise(r => setTimeout(r, 10)) } return false }
const past = (sec = 60) => sky.db.query(`update loa.leases set until = until - $1 * interval '1 second'`, [sec]), refuse = async (p: Promise<unknown>) => { try { await p; return '' } catch (e) { return e instanceof Shut ? e.why : String(e) } }
const names = async (s: SkyShelf) => (await s.list()).map(w => w.name).sort().join(', ')
{ const t = JSON.stringify({ a: 'Âu Lạc '.repeat(30000) }), p = await pack(t); ok('packed and unpacked it is the same', (await unpack(p)) === t && p.length < t.length / 20) }

console.log('on this machine and on the other')
const A = browser(), a = A.open(), B = browser(), b = B.open()
await a.refresh(true); ok('whoever only looks at the page is no user', (await sky.db.query('select count(*)::int as n from auth.users')).rows[0].n === 0)
a.playing = 'w1'; ok('put away', await a.save(info('w1', 'Âu Lạc'), 'mot')); await a.settled(); const code = (await a.list())[0].net!.code!; ok('and sent, with a code', code?.length === 10 && !(await a.list())[0].net!.dirty)
await a.save(info('w1', 'Âu Lạc', 1), 'hai'); await a.save(info('w1', 'Âu Lạc', 2), 'ba'); await a.settled()
const id = await b.enter(code); ok('by the code it is in the other list', (await names(b)) === 'Âu Lạc' && (await b.list())[0].away && (await b.list())[0].hours === 2, await b.list())
ok('while one is in it the other stays out', (await b.list())[0].busy && (await refuse(b.load(id))) === 'ban')
a.playing = ''; await a.leave(); ok('he goes and the other goes on where it stood', (await b.load(id)) === 'ba'); b.playing = id; await b.save(info(id, 'Âu Lạc', 3), 'bon'); await b.settled(); b.playing = ''; await b.leave()
await a.refresh(true); ok('the first one sees how far it has come', (await a.list())[0].hours === 3); ok('and goes on from there', (await a.load('w1')) === 'bon'); ok('one world still, on both', (await names(a)) === 'Âu Lạc' && (await names(b)) === 'Âu Lạc'); await a.leave()
const a2 = A.open(); a2.playing = 'w1'; ok('another window of the same browser', (await a2.load('w1')) === 'bon'); ok('counts as somebody else', (await refuse(a.load('w1'))) === 'ban'); a2.playing = ''; await a2.leave()

console.log('without a line')
ok('opened', (await a.load('w1')) === 'bon'); a.playing = 'w1'; hold.mode = 'cut'; ok('put away all the same', await a.save(info('w1', 'Âu Lạc', 4), 'nam')); await a.settled(); ok('and known as not sent', (await a.list())[0].net!.dirty)
const a3 = A.open(); ok('opened without a line it stands where it stood', (await a3.load('w1')) === 'nam'); ok('what lies only there stays shut', (await b.enter(code).catch(e => e.why)) === 'mang')
hold.mode = ''; await a.refresh(true); await a.save(info('w1', 'Âu Lạc', 5), 'sau'); await a.settled(); ok('with a line it goes out', !(await a.list())[0].net!.dirty && (await sky.db.query('select head::int as h, hours from loa.worlds')).rows[0].hours === 5); a.playing = ''; await a.leave()
await a.load('w1'); a.playing = 'w1'; hold.mode = 'deaf'; await a.save(info('w1', 'Âu Lạc', 6), 'bay'); await a.settled(); hold.mode = ''; await a.save(info('w1', 'Âu Lạc', 7), 'tam'); await a.settled()
ok('an answer lost on the way makes no second world', (await names(a)) === 'Âu Lạc' && !A.heard.length && !(await a.list())[0].net!.dirty, [await a.list(), A.heard]); a.playing = ''; await a.leave(); ok('and the last word counts', (await b.load(id)) === 'tam'); await b.leave()

console.log('gone on with on both')
await a.load('w1'); a.playing = 'w1'; hold.mode = 'cut'; await a.save(info('w1', 'Âu Lạc', 8), 'A8'); await a.settled(); hold.mode = ''; await past()
ok('the other one takes it over once he is silent', (await b.load(id)) === 'tam'); b.playing = id; await b.save(info(id, 'Âu Lạc', 9), 'B9'); await b.settled()
await a.save(info('w1', 'Âu Lạc', 10), 'A10'); await a.settled(); ok('back again he plays on, in a world beside it', A.heard.join() === 'fork Âu Lạc 2' && (await names(a)).includes('Âu Lạc 2'), [A.heard, await names(a)]); a.playing = ''; await a.leave(); b.playing = ''; await b.leave(); await a.refresh(true); await a.settled()
ok('and has both', (await names(a)) === 'Âu Lạc, Âu Lạc 2', await names(a)); const one = (await a.list()).find(w => w.name === 'Âu Lạc')!, two = (await a.list()).find(w => w.name === 'Âu Lạc 2')!; ok('each with what is his', (await a.load(one.id)) === 'B9' && (await a.load(two.id)) === 'A10'); await a.leave()
ok('two codes', two.code !== one.code && two.code?.length === 10)
// the page was closed with something unsent, and the other went on meanwhile
await a.load(one.id); a.playing = one.id; hold.mode = 'cut'; await a.save(info(one.id, 'Âu Lạc', 11), 'A11'); await a.settled(); hold.mode = ''; await past(); await b.load(id); b.playing = id; await b.save(info(id, 'Âu Lạc', 12), 'B12'); await b.settled(); b.playing = ''; await b.leave()
const a4 = A.open(); ok('opened anew it gives what is newest', (await a4.load(one.id)) === 'B12'); await a4.settled(); const texts = [...A.kept].filter(([k]) => k.startsWith('tg-') && k !== 'tg-may').map(([, v]) => v); ok('and has thrown nothing away', texts.some(v => v.includes('A11')), await names(a4)); await a4.leave()
hold.mode = ''; const slow = Cloud.prototype.fetch; Cloud.prototype.fetch = async function (w) { await new Promise(r => setTimeout(r, 6000)); return slow.call(this, w) }
await b.load(id).catch(() => {}); Cloud.prototype.fetch = slow; b.playing = id; await b.save(info(id, 'Âu Lạc', 13), 'B13'); await b.settled(); b.playing = ''; await b.leave()
Cloud.prototype.fetch = async function (w) { await new Promise(r => setTimeout(r, 6000)); return slow.call(this, w) }; const got = await a4.load(one.id); Cloud.prototype.fetch = slow; ok('an answer that takes too long is not waited for', got === 'B12', got); a4.playing = one.id; await new Promise(r => setTimeout(r, 1300)); await a4.save(info(one.id, 'Âu Lạc', 14), 'A14'); await a4.settled(); a4.playing = ''; await a4.leave()
ok('and what the other had done is not written over', (await b.load(id)) === 'B13'); await b.leave()

console.log('asleep')
await a.load(two.id); a.playing = two.id; A.heard.length = 0; await a.leave(); await a.wake(two.id); ok('away for a moment: the seat is his again', !A.heard.length && (await b.enter(two.code!)) && (await refuse(b.load(two.net!.id))) === 'ban')
await a.leave(); const bt = (await b.list()).find(w => w.name === 'Âu Lạc 2')!.id; await b.load(bt); b.playing = bt; await b.save(info(bt, 'Âu Lạc 2', 20), 'B20'); await b.settled(); await a.wake(two.id); ok('away for long, and somebody has gone on with it: he hears of it', A.heard.join() === 'lost', A.heard); b.playing = ''; await b.leave(); a.playing = ''

for (const arrives of [true, false]) {
  const G = browser(), g = G.open(), H = browser(), k = H.open(); g.playing = 'g'; await g.save(info('g', 'Phong Châu'), 'dau'); await g.settled(); const c = (await g.list())[0].net!.code!
  // the last save goes out while the page closes, and no answer is heard any more
  hold.mode = arrives ? 'deaf' : 'cut'; void g.save(info('g', 'Phong Châu', 1), 'cuoi'); void g.leave(true); await new Promise(r => setTimeout(r, 300)); hold.mode = ''
  await past(); const e = await k.enter(c); ok(arrives ? 'closed while saving: the other finds the last word' : 'and if it did not get out, the one before', (await k.load(e)) === (arrives ? 'cuoi' : 'dau')); k.playing = e; await k.save(info(e, 'Phong Châu', 2), 'tiep'); await k.settled(); k.playing = ''; await k.leave()
  const g2 = G.open(); await g2.refresh(true); await g2.settled(); const got = await g2.load((await g2.list()).find(w => w.name === 'Phong Châu')!.id), all = await names(g2); ok(arrives ? 'and the first goes on from the other without a second world' : 'and then what he had is kept beside it', got === 'tiep' && all === (arrives ? 'Phong Châu' : 'Phong Châu, Phong Châu 2'), [got, all]); await g2.leave()
}
console.log('who we are')
const old = A.drawer.get<any>('may'); A.drawer.set('may', { ...old, until: 0 }); await a.refresh(true); ok('an old token is changed for a new one', A.drawer.get<any>('may').access !== old.access && A.drawer.get<any>('may').refresh !== old.refresh && (await names(a)).includes('Âu Lạc'))
A.drawer.set('may', { access: 'x', refresh: 'x', until: Date.now() + 1e7 }); ok('one who has lost his name gets in again by the code', (await a.load(two.id)) === 'B20', A.kept.size); await a.leave()
{ const users = (await sky.db.query('select count(*)::int as n from auth.users')).rows[0].n, C = browser(), c = C.open(); await Promise.all([c.enter(code), c.enter(code), c.enter(two.code!)]); ok('asked for many things at once we are one and the same', (await sky.db.query('select count(*)::int as n from auth.users')).rows[0].n === users + 1 && (await c.list()).length === 2) }

console.log('taken away')
hold.mode = 'cut'; await b.drop(id); ok('out of the list at once', !(await b.list()).some(w => w.id === id)); hold.mode = ''; await b.refresh(true); ok('and there as well, later', !(await b.list()).some(w => (w.net?.id ?? w.id) === (one.net?.id ?? one.id)) && B.drawer.get<string[]>('tg-bo')!.length === 0)
{ const D = browser(), d = D.open(); d.playing = 'd'; await d.save(info('d', 'Hoa Lư'), 'x'); await d.settled(); d.playing = ''; await d.leave(); const c = (await d.list())[0].net!.code!, e = await b.enter(c); await b.load(e); await b.leave(); await d.drop('d'); await till(() => !(D.drawer.get<string[]>('tg-bo') ?? []).length)
  ok('whoever has it here keeps it when it is taken away there', (await b.load(e)) === 'x'); b.playing = e; await b.save(info(e, 'Hoa Lư', 1), 'y'); await b.settled(); const w = (await b.list()).find(q => q.id === e)!; ok('as a world of his own', w.name.startsWith('Hoa Lư') && w.net!.id !== e && !w.net!.dirty && w.net!.code !== c, w); b.playing = ''; await b.leave(); const all = (await b.list()).map(q => q.id); ok('and no two in the list go by one number', new Set(all).size === all.length, all) }

console.log('a full browser')
{ const E = browser(5200), e = E.open(); for (let i = 0; i < 4; i++) { e.playing = 'e' + i; ok(`world ${i + 1} is kept`, await e.save(info('e' + i, 'E' + i), String(i).repeat(1500))); await e.settled(); e.playing = ''; await e.leave() } await e.refresh(true)
  const l = await e.list(); ok('the oldest gave way and is still in the list', l.length === 4 && l.filter(w => w.away).length >= 1 && l.some(w => !w.away), l.map(w => [w.name, w.away])); const far = l.find(w => w.away)!; ok('and is fetched when it is wanted', (await e.load(far.id)) === far.name[1].repeat(1500)); await e.leave() }
{ const F = browser(), f = F.open(); f.playing = 'f'; const junk = Array.from({ length: 600000 }, () => String.fromCharCode(33 + Math.random() * 90)).join(''); ok('too large for the network, kept here', await f.save(info('f', 'To'), junk)); await f.settled(); const asked = hold.asked.length; await f.save(info('f', 'To', 1), junk); await f.settled(); ok('and not asked again and again', hold.asked.length === asked && (await f.load('f')) === junk) }
console.log(bad ? `${bad} of ${n} bad` : `all good, ${n}`); close(); process.exit(bad ? 1 : 0)
