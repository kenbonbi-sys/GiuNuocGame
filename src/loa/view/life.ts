/**
 * Weight and breath for people whose body is one piece. Each has a few springs of his own: he leans into a run and rocks
 * back when he stops, rolls from foot to foot, looks about when he stands, and what hangs on his shoulder follows late.
 */
import { clamp, wrapAngle } from '../../core/math.ts'

const { sin, cos, abs, exp, min, max } = Math

/** what one of them adds to where he stands */
export interface Pose { up: number; pitch: number; roll: number; sy: number; yaw: number; /** the load: how far it hangs back, and up or down */ sway: number; bob: number }

export class Life {
  /** spring of the lean (place, speed), spring of the load (place, speed), pace he had, way he faced, roll in a turn */
  private s: Float32Array
  readonly out: Pose = { up: 0, pitch: 0, roll: 0, sy: 1, yaw: 0, sway: 0, bob: 0 }
  constructor(n: number) { this.s = new Float32Array(n * 9) }

  /** `phase` of his steps, `seed` a number of his own, `calm`: he has nothing to do and may look round */
  step(i: number, speed: number, face: number, phase: number, seed: number, time: number, dt: number, calm: boolean): Pose {
    const s = this.s, j = i * 9, o = this.out, h = min(dt, 1 / 30)
    if (h > 0) {
      const push = clamp((speed - s[j + 4]) / h, -40, 40), turn = clamp(wrapAngle(face - s[j + 5]) / h, -7, 7)
      s[j + 4] = speed; s[j + 5] = face
      // the lean wants to be where his pace puts it, and every change of pace throws it past
      s[j + 1] += ((speed * 0.03 - s[j]) * 150 - s[j + 1] * 11 + push * 0.055) * h; s[j] += s[j + 1] * h
      s[j + 3] += (-s[j + 2] * 90 - s[j + 3] * 5 - push * 0.09) * h; s[j + 2] += s[j + 3] * h
      s[j + 6] += (clamp(turn * speed * -0.012, -0.2, 0.2) - s[j + 6]) * (1 - exp(-8 * h))
    }
    const go = clamp(speed / 2.6), step = abs(sin(phase))
    o.up = step * 0.085 * go
    o.pitch = clamp(s[j], -0.3, 0.42)
    o.roll = s[j + 6] + sin(phase) * 0.055 * go
    // heavy when the foot comes down, long in the middle of the step
    o.sy = 1 + (step - 0.55) * 0.075 * go
    o.yaw = 0
    o.sway = clamp(s[j + 2], -0.35, 0.35); o.bob = -cos(phase * 2 - 0.9) * 0.05 * go
    if (go < 0.1) {
      o.sy += 0.014 * sin(time * 2 + seed * 2.1)
      o.roll += 0.02 * sin(time * 0.9 + seed)
      if (calm) {
        // a glance to one side, held a while, and back
        const g = sin(time * 0.55 + seed * 5.3) + 0.6 * sin(time * 0.31 + seed * 2.7)
        o.yaw = 0.55 * (clamp((g - 0.5) * 4) - clamp((-g - 0.5) * 4))
      }
    }
    return o
  }
  forget() { this.s.fill(0) }
}

/** One stroke of work: `u` 0..1 from blow to blow, it lands at 0. How far he bends, how he is stretched, and where the tool is (0 at rest before him, below 0 raised, above 0 driven in). */
export interface Stroke { pitch: number; sy: number; up: number; tool: number; arm: number }
const S: Stroke = { pitch: 0, sy: 1, up: 0, tool: 0, arm: 0 }
export function stroke(u: number): Stroke {
  // the blow rings in him and dies away; then slowly up, a short wait at the top, and down in no time
  const ring = exp(-u * 11), lift = smoother(clamp((u - 0.22) / 0.5)), fall = clamp((u - 0.86) / 0.14) ** 2.2, high = lift * (1 - fall)
  S.pitch = 0.2 + 0.36 * ring * cos(u * 26) + 0.05 * ring - 0.42 * high + 0.36 * fall
  S.sy = 1 - 0.15 * ring * cos(u * 30) + 0.075 * high - 0.05 * fall
  S.up = 0.07 * high * (1 - fall)
  S.tool = 1.05 * max(ring, fall) + 0.12 * ring * sin(u * 40) - 2.0 * high
  S.arm = high - max(ring, fall)
  return S
}
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
