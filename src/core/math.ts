export const TAU = Math.PI * 2
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** Frame-rate independent damping: moves a toward b, `rate` is roughly 1/seconds. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt))
export const wrapAngle = (a: number) => {
  a = (a + Math.PI) % TAU
  if (a < 0) a += TAU
  return a - Math.PI
}
export const pos = (a: number) => ((a % TAU) + TAU) % TAU
export const dist2 = (ax: number, az: number, bx: number, bz: number) => (ax - bx) ** 2 + (az - bz) ** 2
export const hypot = Math.hypot

/** Small seeded generator (mulberry32). Same seed, same sequence: the sim must only use this. */
export class Rng {
  private s: number
  constructor(seed = 1) { this.s = seed >>> 0 }
  /** for save games */
  get state() { return this.s }
  set state(v: number) { this.s = v >>> 0 }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  range(a: number, b: number) { return a + (b - a) * this.next() }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)) }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)] }
  chance(p: number) { return this.next() < p }
  sign() { return this.next() < 0.5 ? -1 : 1 }
}

export const hash1 = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
export const hash2 = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
