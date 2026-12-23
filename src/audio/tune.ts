/**
 * Modes, notation and the tunes themselves. All melodies were written for this game.
 *
 * A tune is only a skeleton (lòng bản), as in the old music: every player knows it and dresses it in their own
 * way, differently each time. So nothing here is played twice alike, and nobody has to compose a thousand bars.
 */
import { Rng, clamp } from '../core/math.ts'

/** How a step of the mode is sounded: straight, lightly shaken, deeply shaken, pressed up from the step below, tapped. */
export type Touch = 'thang' | 'rung' | 'sau' | 'nhan' | 'mo'
/** Five steps to the octave, in cents above hò. The bent steps are what tells one mode from another. */
export interface Mode { digits: string; cents: readonly number[]; touch: readonly Touch[] }

/** Điệu Bắc: hò xự xang xê cống. Clear and friendly; xự and cống tremble a little. */
export const BAC: Mode = { digits: '12456', cents: [0, 204, 498, 702, 906], touch: ['thang', 'rung', 'mo', 'thang', 'rung'] }
/** Hơi Xuân: the same steps, but xang sits a little high and is shaken slowly. Calm, with a shadow. */
export const XUAN: Mode = { digits: '12456', cents: [0, 204, 516, 702, 900], touch: ['rung', 'thang', 'sau', 'thang', 'rung'] }
/** Hơi oán: a third that is neither major nor minor, pressed up from below, a sixth that leans back to xê, a deep shake on xang. */
export const OAN: Mode = { digits: '13456', cents: [0, 337, 506, 702, 868], touch: ['rung', 'nhan', 'sau', 'thang', 'nhan'] }

const mod5 = (p: number) => ((p % 5) + 5) % 5
export const cents = (m: Mode, p: number) => m.cents[mod5(p)] + 1200 * Math.floor(p / 5)
export const touch = (m: Mode, p: number) => m.touch[mod5(p)]

/** One note of a line. `b` beats from the start, `d` beats long, `p` steps of the mode above hò, `tie` = no new stroke. */
export interface Note { b: number; d: number; p: number; tie: boolean }

/**
 * Digits are degrees (1 hò, 2 xự, 3 the bent third, 4 xang, 5 xê, 6 cống), ' and , move the last one an octave,
 * - holds it, . rests, + slurs into the next. Every character is one `unit` of a beat; spaces are for the eye.
 */
export function line(m: Mode, text: string, unit = 0.5): Note[] {
  const out: Note[] = []
  let at = 0, tie = false
  for (const ch of text) {
    const last = out[out.length - 1], i = m.digits.indexOf(ch)
    if (i >= 0) { out.push({ b: at, d: unit, p: i, tie }); at += unit; tie = false }
    else if (ch === '-') { last.d += unit; at += unit }
    else if (ch === '.') at += unit
    else if (ch === "'") last.p += 5
    else if (ch === ',') last.p -= 5
    else if (ch === '+') tie = true
  }
  return out
}
/** strips the spaces and bar lines of a written rhythm */
export const beats = (s: string) => s.replace(/[\s|]/g, '')

// ---- the tunes. Four bars of four to a line

/** Dựng nước: the working day. Pairs of question and answer; the last tone falls on the strong beat, as it should. */
export const DAY = [
  "1'--65-61' 5---456- 542-4-54 2-----..", "245-654- 5-61'6-5- 45421-24 1-----..",
  "561'-2'-1'6 1'---6545 6-1'65-42 5-----..", "6-545-6- 1'65-4-24 542-124- 2--41-..",
  "5.56.545 6.61'.65- 1'.65.456 542-4---", "2.24.212 4.56.54- 51'654524 1-----..",
  "1-242-1- 6,-1-5,--- 12454-2- 1--25,---", "5,6,1-2-4- 5-424--- 56542-42 1-----..",
  "1245-2-4 5645-6-- 1'-2'1'6-5- 6-1'-5-..", "2'-1'-61'5- 6-545--- 4-5-2421 1-----..",
  "2--45-42 1-6,-1--- 2-4-5-65 4-----..", "5-6545-2 4--21-6,- 1-2-4-21 5,-----..",
].map(s => line(BAC, s))
/** who carries each line: f flute, t zither, b monochord */
export const LEAD = ['t', 'f', 'f', 'f', 't', 'f', 'b', 'b', 'f', 'f', 'b', 't']

/** The title: one string over still water. The fourth bar is left to the gongs. */
export const TITLE = [
  '5,-1--+2-- 4----+5+4- +2----... ........', '5--+6+5-4- +5----+4+2- 1------. ........',
  "1'---+6-5- +6+5-4--+2- 4-+5----. ........", "5-+1'---+2'+1' 6--+5-4-- 5,-+6,-1--- -.......",
  '2-+4-5--+4 +2+1-2---- 1-+6,-5,--- -.......', "5-4+5+6-5- 1'----+6+5- 4--+2-+4-- +5-----..",
].map(s => line(XUAN, s))

/** The dark before the fight: short sentences, each ending on a tone that will not lie still. */
export const DARK = [
  '5--+6+5--- 4-+3-1--- ....1-+3- 4---+5+4--', "1'---+6-+5- 4+5+4-+3--- 1-+3-+4--- 5,------.",
  '....1+3+4- 5-----+6+5 4--+3+4--- 3-+1-----', '5,--+6,+1--- 3---+4+3-- 1-----+3+1 6,-+5,-----',
].map(s => line(OAN, s))
/** Calls over the war drums, two bars long. */
export const CALLS = ["5-+65453- 4------.", "1'--+61'-65 5------.", "3-+4-5-61' 5------.", '5-+45654- 3-+1----.', "1'-3'1'61'5- 6-+5----."].map(s => line(OAN, s))
/** The low strings under the drums: eight quavers to the bar. */
export const RUN = ['1135,1431', "11'3'1'5431", '15,134543', '11341541', '1131435,4', "151'51'653"].map(s => line(OAN, s))

/** The mountain climbs: each pair of bars begins a step higher than the last. The end is left open; the dawn answers it. */
export const RISE = line(BAC, "1-1245-- 6-545--- 2-2456-- 1'-656--- 5-561'2'-- 4'-2'1'2'--- 5'-5'4'2'1'61' 2'---5---")
export const DAWN = line(BAC, "56+1'---2'+1' +6+5------")
export const LOST = [
  "5---+6+5-- 4--+3-+4-- 1-----+3+1 6,-+5,-----", '........ 1--+3+4--- 3-+1--6,-- 5,-------', "1'----+6+5- 4---+5+4-- +3-+1----- ........", '........ 5,--+6,1--- +3+4-+3--1- 1-------',
].map(s => line(OAN, s))

// ---- how each player dresses the skeleton

/** a plucked note: `v` 0..1 how hard, `how` its touch, `sweep` = a strum of that many strings runs into it (negative: from above) */
export interface Pluck { b: number; d: number; p: number; v: number; how: Touch; sweep?: number }

/**
 * Đàn tranh. The tune with its octave (song thanh), a strum into the heads of phrases, and the empty beats
 * filled with small runs toward the next tone. `busy` 0..1 is how much it fills in.
 */
export function zither(sk: Note[], m: Mode, busy: number, r: Rng): Pluck[] {
  const out: Pluck[] = []
  sk.forEach((n, i) => {
    const next = sk[i + 1], strong = n.b % 2 === 0, head = i === 0 || (n.b % 4 === 0 && n.d >= 1.5)
    out.push({ b: n.b, d: Math.max(n.d, 0.9), p: n.p, v: strong ? r.range(0.82, 0.95) : r.range(0.62, 0.78), how: n.d >= 1 ? touch(m, n.p) : r.chance(0.2) ? 'mo' : 'thang', sweep: head && r.chance(0.35 + busy * 0.3) ? (r.chance(0.6) ? -1 : 1) * r.int(4, 8) : 0 })
    if (n.d >= 1 && r.chance(0.55)) out.push({ b: n.b + (r.chance(0.7) ? 0 : 0.25), d: n.d, p: n.p - 5, v: 0.46, how: 'thang' })
    // what to do with the time left before the next tone
    let at = n.b + 0.5
    const end = n.b + n.d
    while (at < end - 0.01) {
      const left = end - at, u = r.next()
      if (next && left <= 0.5 && Math.abs(next.p - n.p) >= 2 && u < 0.3 + busy * 0.45) {
        // two quick steps toward where the tune is going
        const s = Math.sign(next.p - n.p)
        out.push({ b: at, d: 0.6, p: n.p + s, v: 0.5, how: 'thang' })
        if (Math.abs(next.p - n.p) > 2) out.push({ b: at + 0.25, d: 0.6, p: n.p + 2 * s, v: 0.55, how: 'thang' })
      } else if (u < 0.22 + busy * 0.4) out.push({ b: at, d: 0.8, p: n.p + (r.chance(0.6) ? -5 : r.chance(0.5) ? -2 : 5), v: r.range(0.36, 0.52), how: 'thang' })
      at += 0.5
    }
  })
  return out
}

/** Đàn nguyệt: the bones of the tune an octave down, with a skip in its step. */
export function lute(sk: Note[], m: Mode, bars: number, busy: number, r: Rng): Pluck[] {
  const out: Pluck[] = [], at = (b: number) => { let p = sk[0].p; for (const n of sk) if (n.b <= b + 0.01) p = n.p; else break; return p }
  for (let bar = 0; bar < bars; bar++) {
    const b = bar * 4, low = (q: number) => { let p = at(q); while (p > 5) p -= 5; return p }
    const a = low(b), c = low(b + 2), last = bar === bars - 1
    out.push({ b, d: 1.4, p: a, v: 0.85, how: 'thang' })
    if (busy > 0.3 && r.chance(0.7)) out.push({ b: b + 1.5, d: 0.5, p: a + (r.chance(0.5) ? 0 : a > 0 ? -5 : 3), v: 0.5, how: 'thang' })
    out.push({ b: b + 2, d: 1.4, p: c, v: 0.72, how: r.chance(0.3) ? touch(m, c) : 'thang' })
    if (!last && busy > 0.15) { const e = low(b + 4); out.push({ b: b + 3.5, d: 0.5, p: clamp(e + (r.chance(0.5) ? 1 : -1), -4, 7), v: 0.48, how: 'thang' }) }
    if (busy > 0.6 && r.chance(0.5)) out.push({ b: b + 3, d: 0.5, p: a, v: 0.42, how: 'thang' })
  }
  return out
}

/** a note of the flute; `grace` = a flick of another step just before it */
export interface Blow extends Note { grace: number; how: Touch }
/** Sáo trúc: whole breaths, slurred in pairs, a flick of the finger into the tones that matter. */
export function flute(sk: Note[], m: Mode, r: Rng): Blow[][] {
  const out: Blow[][] = []
  let breath: Blow[] = []
  sk.forEach((n, i) => {
    const prev = sk[i - 1], gap = prev ? n.b - (prev.b + prev.d) : 0, near = prev && Math.abs(n.p - prev.p) === 1
    const q: Blow = { ...n, tie: n.tie || (!!near && n.b % 1 !== 0 && r.chance(0.65)), grace: n.d >= 1 && r.chance(0.55) ? (r.chance(0.7) ? 1 : -1) : 0, how: touch(m, n.p) }
    if (breath.length && (gap > 0 || (prev.d >= 1.5 && breath.length >= 5))) {
      if (!gap) breath[breath.length - 1].d -= 0.3
      out.push(breath); breath = []; q.tie = false
    }
    breath.push(q)
    // a long tone may turn once around its neighbour before it goes
    if (n.d >= 2 && r.chance(0.4)) {
      q.d = n.d - 1
      breath.push({ b: n.b + n.d - 1, d: 0.25, p: n.p + 1, tie: true, grace: 0, how: 'thang' }, { b: n.b + n.d - 0.75, d: 0.75, p: n.p, tie: true, grace: 0, how: q.how })
    }
  })
  if (breath.length) out.push(breath)
  return out
}

/** Đàn bầu: one stroke for each group of slurred notes. */
export function strokes(sk: Note[], m: Mode): Blow[][] {
  const out: Blow[][] = []
  for (const n of sk) {
    const q: Blow = { ...n, grace: 0, how: touch(m, n.p) }
    if (n.tie && out.length) out[out.length - 1].push(q); else out.push([q])
  }
  return out
}
