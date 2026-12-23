/** A sound that goes on for as long as it is wanted. It costs nothing while it is silent. */
import type { Bank } from './bank.ts'

export class Loop {
  private ctx: BaseAudioContext
  private bank: Bank
  private name: string
  private out: AudioNode
  private wet: AudioNode | null
  private src: AudioBufferSourceNode | null = null
  private g: GainNode | null = null
  private p: StereoPannerNode | null = null
  private level = 0
  private pan = 0
  private quiet = 0

  constructor(ctx: BaseAudioContext, bank: Bank, name: string, out: AudioNode, wet: AudioNode | null = null) {
    this.ctx = ctx; this.bank = bank; this.name = name; this.out = out; this.wet = wet
  }

  /** Ask for a loudness, every frame if you like; `tc` seconds is how quickly it goes there. */
  set(v: number, tc = 0.5, pan = 0) {
    const t = this.ctx.currentTime
    if (v < 0.0015) v = 0
    if (!this.src) {
      if (!v) return
      const buf = this.bank.get(this.ctx, this.name)
      if (!buf) return
      const src = (this.src = this.ctx.createBufferSource()), g = (this.g = this.ctx.createGain())
      src.buffer = buf; src.loop = true
      g.gain.value = 0
      src.connect(g)
      if (this.ctx.createStereoPanner) { this.p = this.ctx.createStereoPanner(); this.p.pan.value = pan; this.pan = pan; g.connect(this.p); this.p.connect(this.out) } else g.connect(this.out)
      if (this.wet) g.connect(this.wet)
      src.start(t, Math.random() * buf.duration)
      this.level = 0
    }
    if (v ? Math.abs(v - this.level) > 0.03 * v : this.level) { this.level = v; this.g!.gain.setTargetAtTime(v, t, tc) }
    if (this.p && Math.abs(pan - this.pan) > 0.04) { this.pan = pan; this.p.pan.setTargetAtTime(pan, t, 0.08) }
    if (v) this.quiet = 0
    else if (!this.quiet) this.quiet = t + tc * 8
    else if (t > this.quiet) this.stop()
  }

  stop() {
    this.src?.stop(); this.src?.disconnect(); this.g?.disconnect(); this.p?.disconnect()
    this.src = null; this.g = null; this.p = null; this.level = 0; this.quiet = 0
  }
}
