/**
 * The mixing desk. Faders for music, effects and ambience, one yard with hills behind it for everything to ring
 * in, a lid that closes while the game is paused, and a master that glues the sum together and lets no peak out.
 * Runs on any BaseAudioContext, so the lab can render it faster than time.
 */
import type { Take } from './instruments.ts'

/** What the faders read at the default settings; the balance of the whole game is tuned there. */
const MUSIC_AT = 0.7, SFX_AT = 0.85
const curve = (v: number, at: number) => (v <= 0.001 ? 0 : (v / at) ** 1.7)
export const db = (v: number) => 10 ** (v / 20)

export class Desk {
  readonly ctx: BaseAudioContext
  /** dry and wet inputs. Wet goes to the reverb only; send as much of a sound there as its distance asks for */
  readonly music: GainNode; readonly musicWet: GainNode
  readonly sfx: GainNode; readonly sfxWet: GainNode
  readonly air: GainNode; readonly airWet: GainNode
  /** the interface stays clear while the world is muffled */
  readonly ui: GainNode
  /** somebody speaking: clear of the world, and heard as long as either the music or the effects are on */
  readonly voice: GainNode
  /** effects from far away lose their edge here */
  readonly far: BiquadFilterNode
  private lid: BiquadFilterNode
  private world: GainNode
  private dips: GainNode[]
  private room: ConvolverNode | null = null
  private wet: GainNode
  private shut = false

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx
    const gain = (v: number, ...to: AudioNode[]) => { const g = ctx.createGain(); g.gain.value = v; for (const n of to) g.connect(n); return g }
    const squeeze = (threshold: number, knee: number, ratio: number, attack: number, release: number, to: AudioNode) => {
      const c = ctx.createDynamicsCompressor()
      c.threshold.value = threshold; c.knee.value = knee; c.ratio.value = ratio; c.attack.value = attack; c.release.value = release
      c.connect(to)
      return c
    }
    // master, from the loudspeaker back. Compressor nodes add make-up gain of their own; the gains here allow for it
    const clip = ctx.createWaveShaper(), n = 2049, c = new Float32Array(n)
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 4 - 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.17 * Math.tanh((a - 0.8) / 0.17)) }
    clip.curve = c
    clip.connect(ctx.destination)
    // the shaper reads -1..1, so the signal goes in at half size
    const limit = squeeze(-5, 0, 20, 0.002, 0.09, gain(0.5 * db(-1.4), clip))
    const glue = squeeze(-20, 14, 2.2, 0.018, 0.24, gain(db(1), limit))
    this.ui = gain(1, limit)
    this.voice = gain(1, limit)

    this.world = gain(1, glue)
    this.lid = ctx.createBiquadFilter()
    this.lid.type = 'lowpass'; this.lid.frequency.value = 20000; this.lid.Q.value = 0.5
    this.lid.connect(this.world)
    this.wet = gain(1, this.lid)

    const dip = gain(1, this.lid), dipWet = gain(1, this.wet)
    this.dips = [dip, dipWet]
    this.music = gain(1, dip); this.musicWet = gain(1, dipWet)
    // drums, waves and blows are heavy by nature: beside slow, quiet music their weight has to be held back
    const thin = (to: AudioNode) => { const f = ctx.createBiquadFilter(); f.type = 'lowshelf'; f.frequency.value = 190; f.gain.value = -10; f.connect(to); return f }
    this.sfx = gain(0.86, thin(this.lid)); this.sfxWet = gain(1, thin(this.wet))
    this.air = gain(1, thin(this.lid)); this.airWet = gain(1, thin(this.wet))
    this.far = ctx.createBiquadFilter()
    this.far.type = 'lowpass'; this.far.frequency.value = 2400; this.far.Q.value = 0.4
    this.far.connect(this.sfx)
  }

  /** Hang the reverb in, once its recording is ready. The convolver insists on the context's own rate. */
  hall(t: Take) {
    if (this.room) return
    const { ctx } = this, k = t.sr / ctx.sampleRate, n = Math.floor((t.ch[0].length - 2) / k)
    const buf = ctx.createBuffer(t.ch.length, n, ctx.sampleRate)
    t.ch.forEach((src, i) => {
      const out = buf.getChannelData(i), g = Math.sqrt(k)
      for (let j = 0; j < n; j++) { const p = j * k, q = p | 0; out[j] = (src[q] + (src[q + 1] - src[q]) * (p - q)) * g }
    })
    const room = ctx.createConvolver()
    room.normalize = false
    room.buffer = buf
    this.wet.disconnect()
    this.wet.connect(room)
    room.connect(this.lid)
    this.room = room
  }
  get hasHall() { return !!this.room }

  private asked: [number, number] = [MUSIC_AT, SFX_AT]
  private soft = 1
  /** The world speaks lower while somebody is speaking. The interface channel, where the voice is, does not. */
  hush(v: number) { if (v !== this.soft) { this.soft = v; this.volume(...this.asked) } }

  volume(music: number, sfx: number) {
    this.asked = [music, sfx]
    const t = this.ctx.currentTime, m = curve(music, MUSIC_AT), full = curve(sfx, SFX_AT), s = full * this.soft
    const to = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, t, 0.03)
    to(this.music, m); to(this.musicWet, m)
    to(this.sfx, s); to(this.sfxWet, s); to(this.air, s); to(this.airWet, s); to(this.ui, full); to(this.voice, Math.min(1.25, Math.max(m, full)))
  }

  /** The music steps back for a moment so that something important can be heard. */
  duck(to: number, hold: number, back: number, at = this.ctx.currentTime) {
    for (const g of this.dips) {
      g.gain.cancelScheduledValues(at)
      g.gain.setTargetAtTime(to, at, 0.025)
      g.gain.setTargetAtTime(1, at + hold, back / 3)
    }
  }

  /** Paused: everything goes on behind a closed door. */
  close(on: boolean) {
    if (on === this.shut) return
    this.shut = on
    const t = this.ctx.currentTime
    this.lid.frequency.cancelScheduledValues(t)
    this.lid.frequency.setTargetAtTime(on ? 420 : 20000, t, on ? 0.09 : 0.16)
    this.world.gain.setTargetAtTime(on ? 0.5 : 1, t, 0.12)
  }
}
