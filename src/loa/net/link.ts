/**
 * The wire itself. Two browsers find each other through the public meeting place of PeerJS, which only passes the first
 * greeting on; after that they talk to each other directly. One channel is sure and in order, the other may lose things and
 * never waits: that one carries the pictures of the enemy.
 */
import type { DataConnection, Peer } from 'peerjs'
import type { Row } from './wire.ts'

/** both sides must speak the same language; a page left open since last week does not */
export const TONGUE = 1
const NAME = 'loa-thanh-vn-'
/** a long letter is cut, or the browser refuses it */
const PIECE = 60_000

export interface Ears { hear(m: Row): void; men(b: ArrayBuffer): void; lost(): void }
export interface Link { send(m: Row): void; men(b: ArrayBuffer): void; load(): number; close(): void; ears: Ears | null }
export type Why = 'mang' | 'khongCo' | 'khongNoi'

/** six letters that nobody mixes up */
export function newCode(): string {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(r, v => abc[v % abc.length]).join('')
}

function tie(conn: DataConnection): Link {
  const pc = conn.peerConnection, quick = pc.createDataChannel('giac', { negotiated: true, id: 9, ordered: false, maxRetransmits: 0 })
  quick.binaryType = 'arraybuffer'
  let parts: string[] = [], over = false
  const end = () => { if (over) return; over = true; link.ears?.lost() }
  const link: Link = {
    ears: null,
    send(m) {
      if (over || !conn.open) return
      const t = JSON.stringify(m)
      if (t.length <= PIECE) { conn.send(t); return }
      const n = Math.ceil(t.length / PIECE)
      for (let i = 0; i < n; i++) conn.send(`~${i === n - 1 ? 1 : 0}${t.slice(i * PIECE, (i + 1) * PIECE)}`)
    },
    men(b) { if (!over && quick.readyState === 'open') try { quick.send(b) } catch { /* full: the next one will do */ } },
    load: () => (conn.dataChannel?.bufferedAmount ?? 0) + quick.bufferedAmount,
    // what was said last still goes out
    close() { over = true; setTimeout(() => conn.close(), 200) },
  }
  conn.on('data', d => {
    if (typeof d !== 'string' || over) return
    let t = d
    if (t[0] === '~') { parts.push(t.slice(2)); if (parts.length > 200) { parts = []; return } if (t[1] !== '1') return; t = parts.join(''); parts = [] }
    // nothing that is ever told has a mark of the page in it
    if (t.includes('<')) return
    let m: Row
    try { m = JSON.parse(t) as Row } catch { return }
    link.ears?.hear(m)
  })
  quick.onmessage = e => { if (!over && e.data instanceof ArrayBuffer) link.ears?.men(e.data) }
  conn.on('close', end); conn.on('error', end)
  pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') end() })
  return link
}

const make = async (id?: string): Promise<Peer> => { const { Peer } = await import('peerjs'); return id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 }) }

export interface Door { close(): void }
/** Opens a room under that code and waits for whoever comes. */
export async function openRoom(code: string, on: { ready(): void; come(l: Link): void; fail(w: Why): void }): Promise<Door> {
  const peer = await make(NAME + code)
  let shut = false, timer = 0
  peer.on('open', () => on.ready())
  peer.on('connection', c => { c.on('open', () => { if (shut) c.close(); else on.come(tie(c)) }) })
  // the meeting place hangs up now and then; those who are talking already do not notice
  const back = () => { if (!shut && !peer.destroyed && peer.disconnected) peer.reconnect() }
  peer.on('disconnected', () => { clearTimeout(timer); timer = window.setTimeout(back, 2500) })
  // a telephone puts the page to sleep while the link is being sent
  const woke = () => { if (!document.hidden) back() }
  document.addEventListener('visibilitychange', woke)
  peer.on('error', e => { if (!shut && (e.type === 'unavailable-id' || e.type === 'browser-incompatible')) on.fail('mang') })
  return { close() { shut = true; clearTimeout(timer); document.removeEventListener('visibilitychange', woke); setTimeout(() => peer.destroy(), 300) } }
}

/** Knocks at the room of that code. */
export async function enterRoom(code: string, on: { open(l: Link): void; fail(w: Why): void }): Promise<Door> {
  const peer = await make()
  let done = false, shut = false
  const fail = (w: Why) => { if (done || shut) return; done = true; peer.destroy(); on.fail(w) }
  const late = setTimeout(() => fail(peer.open ? 'khongNoi' : 'mang'), 20_000)
  peer.on('open', () => {
    const c = peer.connect(NAME + code, { serialization: 'raw', reliable: true })
    c.on('open', () => { if (shut || done) return; done = true; clearTimeout(late); on.open(tie(c)) })
    c.on('error', () => fail('khongNoi'))
  })
  peer.on('error', e => { clearTimeout(late); fail(e.type === 'peer-unavailable' ? 'khongCo' : e.type === 'webrtc' ? 'khongNoi' : 'mang') })
  return { close() { shut = true; clearTimeout(late); setTimeout(() => peer.destroy(), 300) } }
}
