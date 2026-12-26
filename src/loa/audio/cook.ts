/** The kitchen on a thread of its own: cooks every recording and hands each one over as soon as it is done. A name sent here is cooked next. */
import { Larder } from './larder.ts'

const page = self as unknown as { postMessage(m: unknown, move: Transferable[]): void; onmessage: ((e: MessageEvent<string>) => void) | null }
const larder = new Larder()
larder.ready = (name, t) => page.postMessage({ name, ch: t.ch, sr: t.sr }, [...new Set(t.ch.map(c => c.buffer as ArrayBuffer))])
page.onmessage = e => larder.next(e.data)
const go = () => { larder.work(30); if (!larder.done) setTimeout(go, 0) }
go()
