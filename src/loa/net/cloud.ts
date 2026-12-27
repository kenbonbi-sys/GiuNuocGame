/**
 * The line to Supabase: who we are there, and the few functions of supabase/migrations. Plain fetch: what is asked is so little
 * that a library would weigh more than all of this. Nothing here knows of the game.
 *
 * Whoever plays is signed in without a name the first time something is asked. That identity lives in this browser and nowhere
 * else, so another machine gets in by the code of a world.
 */
import { gzipSync, strToU8 } from 'three/examples/jsm/libs/fflate.module.js'

export interface Place { /** https://<project>.supabase.co */ url: string; /** the publishable key; the secret one has no business in a page */ key: string }
export interface Drawer { get<T>(k: string): T | null; set(k: string, v: unknown): void }

/** 'mang' no answer, 'khong-co' no such world for us, 'khong-giu' somebody else plays it, 'lech' it does not follow, 'day' too many, 'to' too large, 'khac' anything else */
export type Why = 'mang' | 'khong-co' | 'khong-giu' | 'lech' | 'day' | 'to' | 'khac'
export class CloudError extends Error {
  why: Why
  constructor(why: Why, text = '') { super(text || why); this.why = why }
}
const WORDS: readonly string[] = ['khong-co', 'khong-giu', 'lech', 'day', 'to']

export interface Told { id: string; name: string; preset: 'lapQuoc' | 'thaiBinh' | 'bienAi'; code: string; head: number; fire: number; day: number; hours: number; at: number; mine: boolean; men: number; busy: boolean }
export interface Taken { term: number | null; head: number; then: number | null }
interface Pass { access: string; refresh: string; /** ms */ until: number }

const WAIT = 12000

/** text to gzip to base64 and back; a world shrinks to a fifth */
export const pack = async (text: string) => letters(new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()))
/** at once, while everybody waits: a page that closes has no other moment left */
const packNow = (text: string) => letters(gzipSync(strToU8(text)))
function letters(b: Uint8Array): string {
  let s = ''
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192))
  return btoa(s)
}
export const unpack = (body: string) => new Response(new Blob([Uint8Array.from(atob(body), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text()

export class Cloud {
  private place: Place
  private drawer: Drawer
  private asking: Promise<Pass> | null = null
  constructor(place: Place, drawer: Drawer) { this.place = { url: place.url.replace(/\/+$/, ''), key: place.key }; this.drawer = drawer }

  private async post(path: string, body: unknown, access = '', last = false): Promise<{ status: number; body: any }> {
    try {
      const r = await fetch(this.place.url + path, {
        method: 'POST', body: JSON.stringify(body), keepalive: last, signal: AbortSignal.timeout(WAIT),
        headers: { 'content-type': 'application/json', apikey: this.place.key, ...(access ? { authorization: `Bearer ${access}` } : {}) },
      })
      const t = await r.text()
      return { status: r.status, body: t ? JSON.parse(t) : null }
    } catch (e) { throw new CloudError('mang', String(e)) }
  }

  /** a token that is still good; `stale`: the one that has just been refused */
  private pass(stale = ''): Promise<Pass> {
    const p = this.drawer.get<Pass>('may')
    if (p && p.access !== stale && p.until > Date.now() + 60000) return Promise.resolve(p)
    // an old token can be changed for a new one only once, so neither two questions nor two windows do it at the same time
    const locks = typeof navigator === 'object' ? navigator.locks : undefined, go = () => this.renew(stale)
    return (this.asking ??= (locks ? (locks.request('loa-thanh.may', go) as Promise<Pass>) : go()).finally(() => { this.asking = null }))
  }
  private async renew(stale: string): Promise<Pass> {
    const p = this.drawer.get<Pass>('may')
    // another window was faster
    if (p && p.access !== stale && p.until > Date.now() + 60000) return p
    let r = p ? await this.post('/auth/v1/token?grant_type=refresh_token', { refresh_token: p.refresh }) : null
    if (r && r.status !== 200 && (r.status >= 500 || r.status === 429)) throw new CloudError('mang', `token ${r.status}`)
    // Refused: that identity is gone for good. As somebody new we get in again by the codes we have written down.
    if (r?.status !== 200) r = await this.post('/auth/v1/signup', { data: {} })
    if (r.status !== 200 || !r.body?.access_token) throw new CloudError(r.status >= 500 || r.status === 429 ? 'mang' : 'khac', `sign-in ${r.status} ${r.body?.msg ?? r.body?.message ?? ''}`)
    const n: Pass = { access: r.body.access_token, refresh: r.body.refresh_token, until: Date.now() + (r.body.expires_in ?? 3600) * 1000 }
    this.drawer.set('may', n)
    return n
  }

  private async ask<T>(fn: string, args: object, last = false): Promise<T> {
    let p = await this.pass(), r = await this.post('/rest/v1/rpc/' + fn, args, p.access, last)
    if (r.status === 401) { p = await this.pass(p.access); r = await this.post('/rest/v1/rpc/' + fn, args, p.access, last) }
    if (r.status >= 200 && r.status < 300) return r.body as T
    const m = String(r.body?.message ?? '')
    throw new CloudError(WORDS.includes(m) ? (m as Why) : r.status >= 500 || r.status === 429 ? 'mang' : 'khac', `${fn} ${r.status} ${m}`)
  }

  make(id: string, name: string, preset: string) { return this.ask<string>('tg_make', { p_id: id, p_name: name, p_preset: preset }) }
  enter(code: string) { return this.ask<string>('tg_enter', { p_code: code }) }
  mine(session: string) { return this.ask<Told[]>('tg_mine', { p_session: session }) }
  /** `was`: a turn of ours before; `then` is the newest save when it was over, null if nobody remembers */
  take(world: string, session: string, was?: number) { return this.ask<Taken>('tg_take', { p_world: world, p_session: session, p_was: was ?? null }) }
  stay(world: string, session: string, term: number) { return this.ask<boolean>('tg_stay', { p_world: world, p_session: session, p_term: term }) }
  /** `last`: the page is closing, the question must outlive it */
  leave(world: string, session: string, term: number, last = false) { return this.ask<null>('tg_leave', { p_world: world, p_session: session, p_term: term }, last) }
  async fetch(world: string) { const r = await this.ask<{ seq: number; body: string } | null>('tg_fetch', { p_world: world }); return r ? { seq: r.seq, text: await unpack(r.body) } : null }
  async put(world: string, session: string, term: number, base: number, text: string, w: { name: string; fire: number; day: number; hours: number }, last = false) {
    const body = last ? packNow(text) : await pack(text)
    // a window that is being closed takes its questions along, but for those marked to outlive it, and they may weigh 64 KB
    return this.ask<number>('tg_put', { p_world: world, p_session: session, p_term: term, p_base: base, p_body: body, p_name: w.name, p_fire: w.fire, p_day: w.day, p_hours: w.hours }, last && body.length < 60000)
  }
  drop(world: string) { return this.ask<null>('tg_drop', { p_world: world }) }
}
