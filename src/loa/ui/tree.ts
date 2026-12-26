/**
 * The skill trees. One tree of bronze and cinnabar on paper: bare limbs of bronze, which turn to gold and break into leaf
 * where something was learnt. The chieftain's grows from the back of the Golden Turtle, those of the generals from a bronze
 * drum; both are drawn by the same hand (class Tree). Also here: the signs of the talents (`sign`), the medallions they sit
 * in, and the card that tells about one talent.
 */
import { Rng, TAU, clamp, smooth } from '../../core/math.ts'
import { el, flag, press, text } from '../../ui/dom.ts'
import { icon } from '../../ui/icons.ts'
import { DAY, DEM, canvas, cap, ctx, face, mat, seal, sheet, toUrl, type Ctx, type Pt } from '../../ui/paint.ts'
import { NEXT_XP } from '../core/data.ts'
import { tellSkill } from '../core/heroes.ts'
import { BRANCHES, SELF_SKILLS, SELF_TREE } from '../core/self.ts'
import type { Ev, Skill, Talent, UiPart } from '../core/types.ts'
import { icon as mine, skillIcon } from './icons.ts'
import type { LKit } from './kit.ts'

// ------------------------------------------------------------------ signs, in the hand of ui/icons.ts: a 48 grid, one pigment, ink

const A = (d: string) => `<path class="a" d="${d}"/>`, B = (d: string) => `<path class="b" d="${d}"/>`, C = (d: string) => `<path class="c" d="${d}"/>`
const D = (d: string) => `<path class="d" d="${d}"/>`, P = (d: string) => `<path class="p" d="${d}"/>`
const O = (cls: string, x: number, y: number, r: number) => `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"/>`
/** a star of n points round (24, 24) */
const star = (n: number, r0: number, r1: number) => 'M' + Array.from({ length: n * 2 }, (_, i) => { const a = (i / n) * Math.PI - Math.PI / 2, r = i % 2 ? r0 : r1; return `${(24 + Math.cos(a) * r).toFixed(1)} ${(24 + Math.sin(a) * r).toFixed(1)}` }).join('L') + 'Z'

const SIGN: Record<string, [svg: string, tone: string]> = {
  kiem: [A('M45 3 42.8 15.4 20.4 37.8 10.2 27.6 32.6 5.2Z') + D('M39.6 8.4 16.4 31.6') + B('M5.6 24.4 23.6 42.4 20 46 2 28Z') + P('M9.4 34 14 38.6 7.4 45.2 2.8 40.6Z'), 'sat'],
  khien: [O('a', 24, 24, 21.4) + O('d', 24, 24, 15.4) + B(star(8, 4.4, 12)) + [0, 1, 2, 3, 4, 5, 6, 7].map(i => O('b', +(24 + Math.cos(i * TAU / 8 + 0.39) * 18.3).toFixed(1), +(24 + Math.sin(i * TAU / 8 + 0.39) * 18.3).toFixed(1), 1.5)).join(''), 'dong'],
  gio: [C('M2 18.6H28.6C38 18.6 38.6 5.4 29.4 5.4 23.4 5.4 22 12.4 26.8 13.6M5.4 27.4H37.4C47.4 27.4 47.6 41 38.2 41 32.2 41 31.2 34 36 32.8M2.4 36.2H20C27.4 36.2 27 46 20.4 46 16.4 46 15.2 41.6 18 40.4') + A('M3 9.6C6.4 3.8 12.4 2.4 18 4.4 15 10.6 9 12.6 3 9.6Z'), 'tre'],
  lua: [A('M24 46.4C12 46.4 5.4 38.8 6.4 29.2 7.2 22.8 11.6 19.6 12.4 13.2 16.8 15.6 18.4 18.8 18 23 23.2 17.8 24 9.4 20.8 1.6 32.4 6.2 37.6 15.4 35.8 24.2 38 23.2 39 21 39 18.4 43.2 23.6 44 30.2 41.4 35.8 38.4 42.6 32 46.4 24 46.4Z') + P('M24.4 43C18.2 43 15 38.8 16.4 33.6 17.6 29.6 21.6 27.6 22.6 22.6 29 26.4 33.2 32.2 31.8 37.4 30.8 41 28 43 24.4 43Z'), 'son'],
  nuoc: [A('M2 45.6C1.4 26 11.4 8.8 28.4 6 40.4 4.2 48 12 46 21.4 44.4 29 35 31 31.4 25.4 29 21.4 31.6 17.4 35 18.4 31.4 13.6 22.4 17.4 22 26.6 21.6 34.4 30.4 38.6 46.4 36V45.6Z') + D('M8 40.6C8.4 28.6 13 18 22 11.6M15 41C14.6 34 15.6 28 18 23.4M22.4 41.6C27.4 43 34 43.2 41.6 41.4'), 'nuoc'],
  dat: [A('M1.8 44.6C4.4 38.6 5.8 32.6 6.4 27.4L12.6 26.8C13.6 21.6 14.4 17 14.8 12.6L19.4 12.2V6.6H28.6V12.2L33.2 12.6C33.6 17 34.4 21.6 35.4 26.8L41.6 27.4C42.2 32.6 43.6 38.6 46.2 44.6Z') + D('M12.6 26.8 35.4 26.4M8 35.4H18M22 35.4H40M16.6 19.4H24M28 19.4H32') + B('M20.4 44.6V36.4C20.4 31.4 27.6 31.4 27.6 36.4V44.6Z'), 'go'],
  sam: [A('M29.4 1.6 7.4 26.8H20L14.4 46.6 40.8 19H27L35.4 1.6Z') + B('M30.6 4.6 15.4 23.6 22.6 14ZM24.6 25.4 20.4 38.6 27.8 25.4Z'), 'vang'],
  co: [C('M8.6 2V46.6') + A('M10 5.4 42.6 5 38 9.8 44.4 14.6 38.4 19.6 44.4 24.8 38 29.6 42.6 34.8 10 34.4Z') + P('M16.8 12H30.6V27.6H16.8Z') + B('M23.7 14.4 28.4 19.8 23.7 25.2 19 19.8Z'), 'son'],
  sao: [A(star(12, 11.4, 22.8)) + O('p', 24, 24, 7.4) + O('b', 24, 24, 2.8), 'vang'],
  voi: [A('M2.6 44.6C1 32 1.6 20.6 8.4 13.6 14 7.8 21.6 7.4 26.6 9.4 32.4 3.6 42 7 43.8 16.2 45 23.4 42.6 29.6 43.6 37.4 44 40.6 45.6 41.6 47 40.8 47 45 43 47.2 40 45.2 36.6 42.8 37 35.4 35.6 30.6 33.6 31.6 31.4 31.8 29.4 31.4L29.8 44.6H21.6L20.4 34.4H13.2L12.4 44.6Z') + P('M24.4 12.6C18.6 12 14.8 17 16.6 23.4 17.8 27.4 22.4 29.4 26 27.2 30 24.4 30.2 14.4 24.4 12.6Z') + O('b', 36.4, 16.4, 2.1) + B('M33.6 25.8C34.6 30.4 38 33.4 46.6 32.4 41.4 30.6 39.4 28.4 38.8 24.8Z'), 'da'],
  sach: [A('M3.4 7.4 10.8 6.6 11.4 41.6 4 42.4Z') + A('M11 6.6 18.6 6 19 41 11.4 41.6Z') + A('M18.8 6 26.4 5.8 26.6 40.8 19 41Z') + A('M26.6 5.8 34.2 6 34.2 41 26.8 40.8Z') + A('M34.4 6 42 6.8 41.6 41.8 34.4 41Z') + C('M2 15.6C14 13.6 31 13.6 43.6 15.6M2.4 32.4C14 30.4 31 30.4 43 32.4L46 45'), 'tre'],
  mat: [P('M1.6 25C9 13.4 16.4 9.4 24 9.4 31.6 9.4 39 13.4 46.4 25 39 36 31.6 40 24 40 16.4 40 9 36 1.6 25Z') + O('a', 24, 24.4, 9.8) + O('b', 24, 24.4, 4.4) + C('M8.6 9.4 12.4 14.6M24 2V7M39.4 9.4 35.6 14.6'), 'linh'],
  la: [A('M24 46.4C22.6 39.8 6.4 36.8 4.8 23 3.8 13.4 14.4 8.6 24 1.6 33.6 8.6 44.2 13.4 43.2 23 41.6 36.8 25.4 39.8 24 46.4Z') + D('M24 9V40M24 18.6 13.4 14.6M24 18.6 34.6 14.6M24 27.4 9.8 23.4M24 27.4 38.2 23.4M24 35.4 14 32.4M24 35.4 34 32.4'), 'tre'],
  coc: [A('M9.6 18 17.8 17.4 18.6 45.6H7.6Z') + A('M29.4 18.4 37.6 19 40.4 45.6H29Z') + A('M19 14.4 28.2 14.4 29.2 45.6H18.2Z') + B('M13.4 3.6 18.8 19.4H8.2ZM34.4 5 39 20.6 28.4 19.8ZM23.6 .4 29.4 16.2H17.8Z') + C('M3 36.4C16 33.4 32 33.4 45 36.4'), 'go'],
  xac: [C('M1.6 40.6 46.4 32.4M1.6 30.4 46.4 22.2') + A('M6.4 23.4C5.6 18.4 9.6 14.8 14.4 14L37.4 9.6C42.8 8.8 45.4 12.8 45.2 17.4 45 21.8 42.6 24.2 38.6 25L15 29.6C10.4 30.4 7 27.8 6.4 23.4Z') + D('M14.4 14C18.4 17 19 25.6 15 29.6M22.8 12.4C26.8 15.6 27.4 24 23.4 28M31 10.8C35 14 35.6 22.4 31.6 26.4') + O('p', 11.6, 22, 3.2), 'vang'],
}
/** those of the old game that say the same */
const OLD = { tim: 'tim', trong: 'trong', tay: 'dam', bua: 'bua', no: 'wNo' } as const
/** The sign of a talent: kiem no khien tim gio lua nuoc dat sam co sao tay bua voi sach mat la coc trong xac. */
export function sign(name: string): string {
  if (name in OLD) return mine(OLD[name as keyof typeof OLD])
  const [d, tone] = SIGN[name] ?? SIGN.sao
  return `<svg class="ic" viewBox="0 0 48 48" aria-hidden="true" style="--a:var(--t-${tone})">${d}</svg>`
}
export const SIGNS = [...Object.keys(OLD), ...Object.keys(SIGN)]

/** What stands on an active skill, here and on its button during play. */
export function skillSign(s: Skill | string): string {
  const k = typeof s === 'string' ? SELF_SKILLS.find(q => q.id === s) : s
  return k ? skillIcon(k) : sign('sao')
}

// ------------------------------------------------------------------ medallions: painted once in both dresses, worn as CSS backgrounds

export type Got = 'hoc' /* learnt */ | 'mo' /* can be learnt */ | 'khoa' /* not yet */
/** A bronze boss. Those that open a skill have a rim of flames, so the eye finds them among the quiet ones. */
function boss(got: Got, ray: boolean, night: boolean) {
  const S = 168, c = canvas(S, S), g = ctx(c), R = S / 2 - 3, r = new Rng(ray ? 8 : 3)
  g.translate(S / 2, S / 2)
  const disc = (k: number, style: string | CanvasPattern, wob = 0.006) => { g.beginPath(); for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, q = k * R * (1 + r.range(-wob, wob)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q) } g.closePath(); g.fillStyle = style; g.fill() }
  const rays = (k0: number, k1: number, n: number, style: string | CanvasPattern) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / n) * Math.PI - Math.PI / 2, q = (i % 2 ? k0 : k1) * R; g.lineTo(Math.cos(a) * q, Math.sin(a) * q) } g.closePath(); g.fillStyle = style; g.fill() }
  const gold = () => mat(g, 'vang', r)
  const ink = night ? '#0f0503' : got === 'khoa' ? '#7d6748' : DAY.muc
  const rim = got === 'hoc' ? (night ? gold() : '#eab23a') : got === 'mo' ? (night ? '#a86f28' : '#c98e3c') : night ? '#4d2f1c' : '#c9b184'
  const mark = got === 'hoc' ? (night ? '#6b130c' : '#8f2a1b') : got === 'mo' ? (night ? '#ffd98a' : '#6d3a1a') : night ? '#2b1710' : '#a08a62'
  const heart = got === 'hoc' ? (night ? '#a81f15' : DAY.son) : got === 'mo' ? (night ? '#2a120b' : mat(g, 'giay', r)) : night ? '#1c0d08' : '#ddcba0'
  if (ray) { rays(0.78, 1, 16, ink); rays(0.74, 0.93, 16, rim); disc(0.76, ink); disc(0.715, rim) } else { disc(0.92, ink); disc(0.86, rim); rays(0.75, 0.84, 30, mark) }
  disc(0.735, ink, 0.004); disc(ray ? 0.665 : 0.69, heart, 0.005)
  if (got === 'hoc') { g.save(); g.beginPath(); g.arc(0, 0, 0.67 * R, 0, TAU); g.clip(); g.globalAlpha = night ? 0.3 : 0.22; g.fillStyle = mat(g, 'hut', r); g.globalCompositeOperation = 'source-atop'; g.fillRect(-R, -R, R * 2, R * 2); g.restore() }
  if (got !== 'khoa') { g.lineWidth = 2; g.strokeStyle = got === 'hoc' ? (night ? '#f3c766' : '#f6d27a') : night ? '#8a5a1f' : '#c9a36c'; g.beginPath(); g.arc(0, 0, 0.6 * R, 0, TAU); g.stroke() }
  return c
}
let pressed = false
const kept: HTMLImageElement[] = []
/** Strike all twelve and hang them on the page as --mh-<state><r|t><0|1>. */
export function strikeMedals(root: HTMLElement) {
  if (pressed) return
  pressed = true
  for (const got of ['hoc', 'mo', 'khoa'] as const) for (const ray of [false, true]) for (const night of [false, true]) void toUrl(boss(got, ray, night)).then(u => {
    root.style.setProperty(`--mh-${got}${ray ? 't' : 'r'}${night ? 1 : 0}`, u)
    // unpacked and kept, or the first look at the tree would show bare limbs for a moment
    const im = new Image()
    im.src = u.slice(4, -1); kept.push(im); im.decode().catch(() => {})
  })
}

// ------------------------------------------------------------------ the drawing

interface Knot { t: Talent; n: HTMLElement; x: number; y: number; got: Got | ''; grow: number }

/** A ribbon that changes width along points. `a`, `b`: how much of it, 0..1. */
function ribbon(g: Ctx, p: Pt[], w: (t: number) => number, b = 1) {
  const L: Pt[] = [], R: Pt[] = [], n = p.length - 1, end = Math.max(1, Math.ceil(n * b))
  for (let i = 0; i <= end; i++) {
    const q = p[Math.max(0, i - 1)], s = p[Math.min(n, i + 1)], dx = s[0] - q[0], dy = s[1] - q[1], l = Math.hypot(dx, dy) || 1, o = w(i / n) / 2
    L.push([p[i][0] - (dy / l) * o, p[i][1] + (dx / l) * o]); R.push([p[i][0] + (dy / l) * o, p[i][1] - (dx / l) * o])
  }
  g.beginPath()
  for (const [x, y] of L) g.lineTo(x, y)
  for (const [x, y] of R.reverse()) g.lineTo(x, y)
  g.closePath(); g.fill()
}
const curve = (a: Pt, b: Pt, c: Pt, d: Pt, n = 22): Pt[] => Array.from({ length: n + 1 }, (_, i): Pt => {
  const t = i / n, u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t
  return [a[0] * k0 + b[0] * k1 + c[0] * k2 + d[0] * k3, a[1] * k0 + b[1] * k1 + c[1] * k2 + d[1] * k3]
})
/** The bodhi leaf of the Lý towers, its stalk at (0, 0), pointing along +x, 1 long. */
function leaf(g: Ctx) {
  g.beginPath(); g.moveTo(0, 0)
  g.bezierCurveTo(0.02, -0.5, 0.5, -0.56, 0.68, -0.22); g.quadraticCurveTo(0.8, -0.06, 1.08, 0)
  g.quadraticCurveTo(0.8, 0.06, 0.68, 0.22); g.bezierCurveTo(0.5, 0.56, 0.02, 0.5, 0, 0)
  g.closePath()
}

/** The Golden Turtle from the side, carrying what grows on her. Feet on y = 0, back at y = -62, 190 long. */
function turtle(g: Ctx, night: boolean, r: Rng) {
  const ink = night ? '#0f0503' : DAY.muc, gold = night ? mat(g, 'vang', r) : '#eab23a', cutLine = night ? '#6b3a10' : '#7a3a12'
  g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = ink
  const both = (f: () => void) => { f(); g.stroke(); g.fillStyle = gold; f(); g.fill() }
  // tail, feet, neck and head
  both(() => { g.beginPath(); g.moveTo(74, -16); g.quadraticCurveTo(92, -14, 102, -4); g.quadraticCurveTo(84, -4, 72, -6); g.closePath() })
  for (const x of [-52, 46]) both(() => { g.beginPath(); g.moveTo(x - 14, -18); g.lineTo(x - 17, -1); g.lineTo(x + 15, -1); g.lineTo(x + 14, -18); g.closePath() })
  both(() => { g.beginPath(); g.moveTo(-66, -14); g.bezierCurveTo(-80, -18, -86, -28, -88, -36); g.bezierCurveTo(-108, -34, -112, -50, -99, -57); g.bezierCurveTo(-86, -63, -74, -54, -72, -42); g.bezierCurveTo(-71, -36, -66, -32, -60, -30); g.closePath() })
  // the shell
  both(() => { g.beginPath(); g.moveTo(-82, -14); g.bezierCurveTo(-70, -48, -38, -64, 0, -64); g.bezierCurveTo(38, -64, 70, -48, 82, -14); g.quadraticCurveTo(0, -4, -82, -14); g.closePath() })
  g.strokeStyle = cutLine; g.lineWidth = 3
  g.beginPath(); g.moveTo(-74, -21); g.quadraticCurveTo(0, -12, 74, -21); g.stroke()
  g.beginPath()
  for (const x of [-34, 0, 34]) { const k = 1 - Math.abs(x) / 150, y = -39 + Math.abs(x) * 0.13; for (let i = 0; i <= 6; i++) { const a = (i / 6) * TAU + Math.PI / 6, px = x + Math.cos(a) * 15 * k, py = y + Math.sin(a) * 13 * k; i ? g.lineTo(px, py) : g.moveTo(px, py) } }
  for (const s of [-1, 1]) { g.moveTo(s * 47, -35); g.lineTo(s * 62, -37); g.moveTo(s * 46, -27); g.lineTo(s * 52, -19); g.moveTo(s * 17, -27); g.lineTo(s * 17, -16); g.moveTo(s * 17, -50); g.lineTo(s * 20, -61) }
  g.stroke()
  g.fillStyle = cutLine; g.beginPath(); g.arc(-98, -48, 2.8, 0, TAU); g.fill()
  g.beginPath(); g.moveTo(-110, -44); g.quadraticCurveTo(-102, -40, -95, -41); g.stroke()
}
/** A bronze drum of Đông Sơn from the side: face at y = -50, foot on y = 0, 140 wide. Round shoulders, a waist, a flared foot. */
function drum(g: Ctx, night: boolean, r: Rng) {
  const ink = night ? '#0f0503' : DAY.muc, body = night ? '#7a4a1a' : '#c98e3c', cutLine = night ? '#ecc063' : '#6d3a1a'
  const shape = () => {
    g.beginPath(); g.moveTo(-57, -49)
    for (const s of [1, -1]) {
      const p = (x: number) => x * -s
      if (s > 0) { g.bezierCurveTo(p(72), -47, p(72), -33, p(58), -29); g.bezierCurveTo(p(46), -26, p(44), -20, p(45), -14); g.bezierCurveTo(p(46), -8, p(54), -5, p(60), 0); g.lineTo(60, 0) }
      else { g.bezierCurveTo(54, -5, 46, -8, 45, -14); g.bezierCurveTo(44, -20, 46, -26, 58, -29); g.bezierCurveTo(72, -33, 72, -47, 57, -49) }
    }
    g.closePath()
  }
  g.lineJoin = 'round'; g.lineWidth = 6.5; g.strokeStyle = ink; shape(); g.stroke(); g.fillStyle = body; shape(); g.fill()
  // handles
  g.lineWidth = 3
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 57, -30); g.quadraticCurveTo(s * 63, -22, s * 47, -18); g.stroke() }
  g.strokeStyle = cutLine; g.lineWidth = 2
  g.beginPath(); g.moveTo(-62, -40); g.quadraticCurveTo(0, -31, 62, -40); g.moveTo(-59, -34); g.quadraticCurveTo(0, -25, 59, -34)
  for (let x = -40; x <= 40; x += 10) { g.moveTo(x, -23); g.lineTo(x, -12) }
  g.moveTo(-49, -7); g.quadraticCurveTo(0, -3, 49, -7)
  g.stroke()
  g.fillStyle = ink; g.beginPath(); g.ellipse(0, -50, 60, 11.4, 0, 0, TAU); g.fill()
  g.fillStyle = night ? mat(g, 'vang', r) : '#eab23a'; g.beginPath(); g.ellipse(0, -50, 56, 8.8, 0, 0, TAU); g.fill()
  g.strokeStyle = night ? '#6b3a10' : '#7a3a12'; g.lineWidth = 1.6
  for (const k of [0.8, 0.62]) { g.beginPath(); g.ellipse(0, -50, 56 * k, 8.8 * k, 0, 0, TAU); g.stroke() }
}

export interface TreeOpts {
  /** what it grows on */
  base: 'rua' | 'trong'
  crowns?: { name: string; from: number; to: number }[]
  pick(id: string, loud: boolean): void
  /** pressed twice, or Enter */
  ask(id: string): void
  /** the pointer rests on one, or on none */
  over?(id: string): void
  /** a learnt skill is taken by hand */
  grab?(id: string, e: PointerEvent): void
}

/** A tree of talents. Put `el` into a box with a size; it fills it. */
export class Tree {
  readonly el: HTMLElement
  private kit: LKit
  private o: TreeOpts
  private cv: HTMLCanvasElement
  private back: HTMLCanvasElement
  private knots = new Map<string, Knot>()
  private list: Talent[] = []
  private crowns: HTMLElement[] = []
  private w = 0; private h = 0; private d = 0
  private foot: Pt = [0, 0]
  private scale = 1
  private night = false
  private dirty = true
  private moving = false
  chosen = ''

  constructor(kit: LKit, o: TreeOpts) {
    this.kit = kit; this.o = o
    this.el = el('div', 'mh-cay')
    this.back = el('canvas', '', this.el); this.cv = el('canvas', '', this.el)
    for (const c of o.crowns ?? []) this.crowns.push(el('span', 'mh-ngon fd', this.el, c.name))
    // a finger is wider than a small medallion: beside one still counts
    this.el.addEventListener('click', e => {
      if (e.target !== this.el) return
      const b = this.el.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top
      let best = '', least = this.d
      for (const k of this.knots.values()) { const q = Math.hypot(k.x - x, k.y - y); if (q < least) { least = q; best = k.t.id } }
      if (best && best !== this.chosen) this.o.pick(best, true)
    })
    new ResizeObserver(() => this.fit()).observe(this.el)
  }

  /** other talents */
  show(list: Talent[]) {
    if (list === this.list) return
    this.list = list; this.chosen = ''
    for (const k of this.knots.values()) k.n.remove()
    this.knots.clear()
    for (const t of list) {
      const n = press(`mh-nut-cay${t.skill && !t.skill.plus ? ' chieu' : ''}${t.icon === 'sao' ? ' dinh' : ''}`, this.el, t.name, () => { if (this.chosen === t.id) return; this.o.pick(t.id, true) })
      n.innerHTML = `<i></i>${t.skill && !t.skill.plus ? skillSign(t.skill.id) : sign(t.icon)}`
      n.addEventListener('dblclick', () => this.o.ask(t.id))
      n.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') this.o.over?.(t.id) }); n.addEventListener('pointerleave', () => this.o.over?.(''))
      if (this.o.grab && t.skill && !t.skill.plus) { n.classList.add('keo-duoc'); n.addEventListener('pointerdown', e => { if (this.knots.get(t.id)!.got === 'hoc') this.o.grab!(t.skill!.id, e) }) }
      this.knots.set(t.id, { t, n, x: 0, y: 0, got: '', grow: 0 })
    }
    this.place()
  }

  /** what is learnt and what could be. `still`: no growing, the page was only just opened */
  state(learnt: string[], points: number, still = false) {
    for (const k of this.knots.values()) {
      const got: Got = learnt.includes(k.t.id) ? 'hoc' : k.t.need.every(q => learnt.includes(q)) && points >= k.t.cost ? 'mo' : 'khoa'
      if (still) k.grow = got === 'hoc' ? 1 : 0
      if (got === k.got) continue
      k.n.classList.remove('hoc', 'mo', 'khoa'); k.n.classList.add(got)
      if (k.got && got === 'hoc' && !still) { k.n.classList.add('vua'); setTimeout(() => k.n.classList.remove('vua'), 900) }
      k.got = got; this.dirty = true
    }
    if (still) this.dirty = true
  }
  got(id: string) { return this.knots.get(id)?.got || 'khoa' }
  choose(id: string) {
    if (id === this.chosen) return
    this.knots.get(this.chosen)?.n.classList.remove('chon')
    this.chosen = id
    this.knots.get(id)?.n.classList.add('chon')
  }
  /** The nearest one in a direction: along it counts once, across it twice. */
  toward(dx: number, dy: number): string {
    const a = this.knots.get(this.chosen)
    if (!a) return this.list[0]?.id ?? ''
    let best = '', least = Infinity
    for (const k of this.knots.values()) {
      const x = k.x - a.x, y = k.y - a.y, on = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx)
      if (k === a || on < this.d * 0.3) continue
      const q = on + off * 2.1
      if (q < least) { least = q; best = k.t.id }
    }
    return best || this.chosen
  }

  // ---- places

  private fit() {
    const w = this.el.clientWidth, h = this.el.clientHeight
    if (!w || !h || (w === this.w && h === this.h)) return
    this.w = w; this.h = h
    this.place()
  }
  private place() {
    const { w, h, list } = this
    if (!w || !list.length) return
    let c0 = 9, c1 = 0, rows = 0
    for (const t of list) { c0 = Math.min(c0, t.col); c1 = Math.max(c1, t.col); rows = Math.max(rows, t.row) }
    const crown = this.crowns.length ? clamp(h * 0.05, 17, 40) : 4, self = this.o.base === 'rua'
    // the stand takes its share of the height, then a gap for the trunk to fork in
    const k = (this.scale = clamp(h / (self ? 720 : 520), 0.5, 1.7)), stand = (self ? 62 : 46) * k, fork = (self ? 92 : 60) * k
    const gap = Math.min((w - 8) / (c1 - c0 + 0.9), 190 * k), top = (h - stand - fork - crown) / (rows + 0.55)
    const d = (this.d = Math.round(clamp(Math.min(gap * 0.9, top * 0.8), 32, 104)))
    this.el.style.setProperty('--d', d + 'px')
    const mid = self ? (c0 + c1) / 2 : 3, x = (c: number) => w / 2 + (c - mid) * gap, y = (r: number) => h - stand - fork - r * top
    this.foot = [w / 2, h - 5 * k]
    for (const q of this.knots.values()) { q.x = x(q.t.col); q.y = y(q.t.row) - (q.t.row ? 0 : self && q.t.col !== mid ? 6 * k : 0); q.n.style.transform = `translate(${(q.x - d / 2).toFixed(1)}px, ${(q.y - d / 2).toFixed(1)}px)` }
    this.crowns.forEach((n, i) => { const c = this.o.crowns![i]; n.style.left = `${x((c.from + c.to) / 2).toFixed(1)}px`; n.style.top = `${Math.max(crown / 2, y(rows) - d * 0.62 - crown / 2).toFixed(1)}px` })
    const dpr = Math.min(2, devicePixelRatio || 1)
    for (const c of [this.cv, this.back]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr) }
    this.dirty = true
    this.ground()
  }

  /** what never changes: the stand, and the face of a drum far behind */
  private ground() {
    const g = ctx(this.back), dpr = this.back.width / this.w, { w, h, night, scale: k } = this, r = new Rng(21)
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h)
    const s = Math.min(w, h) * (this.o.base === 'rua' ? 0.98 : 0.9)
    g.globalAlpha = night ? 0.13 : 0.085
    g.drawImage(face(night ? DEM.vang : DAY.nau, false, 512), w / 2 - s / 2, (h - s) * 0.42, s, s)
    g.globalAlpha = 1
    g.save(); g.translate(...this.foot); g.scale(k, k)
    // the ground she stands on: a few cuts
    g.fillStyle = night ? '#8a5a1f' : DAY.muc
    for (const [x, y, l] of [[-150, 1, 300], [-190, 4.6, 70], [120, 4.6, 84]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.4, y + 2.6, x + l, y + 0.6); g.quadraticCurveTo(x + l * 0.5, y - 1, x, y); g.fill() }
    this.o.base === 'rua' ? turtle(g, night, r) : drum(g, night, r)
    g.restore()
  }

  /** The way of a limb from what it grows out of. */
  private limb(k: Knot, i: number): { p: Pt[]; w0: number; w1: number }[] {
    const s = this.scale, out: { p: Pt[]; w0: number; w1: number }[] = [], fat = (row: number) => Math.max(4, (19 - row * 2.1) * s)
    if (!k.t.need.length) {
      const [fx, fy] = this.foot, self = this.o.base === 'rua', y0 = fy - (self ? 58 : 49) * s, dx = k.x - fx
      if (!self) return [{ p: curve([fx, y0], [fx - 7 * s, y0 - (y0 - k.y) * 0.4], [k.x + 5 * s, k.y + (y0 - k.y) * 0.3], [k.x, k.y], 26), w0: 26 * s, w1: fat(0) }]
      // one trunk that leans a little, and then each its own way: the outer two swing out like the arms of a lamp
      const up = (y0 - k.y) * 0.3, a: Pt = [fx + clamp(dx, -7 * s, 7 * s), y0 - up], root = curve([fx - 3 * s, y0 + 8 * s], [fx - 6 * s, y0 - up * 0.4], [a[0], y0 - up * 0.5], a, 8)
      const way = Math.abs(dx) < 60 * s ? curve(a, [a[0], a[1] - (a[1] - k.y) * 0.5], [k.x + 6 * s, k.y + (a[1] - k.y) * 0.45], [k.x, k.y], 24)
        : curve(a, [fx + dx * 0.1, a[1] - (a[1] - k.y) * 0.95], [k.x - dx * 0.12, a[1] + 26 * s], [k.x, k.y], 36)
      return [{ p: [...root, ...way.slice(1)], w0: 38 * s, w1: fat(0) }]
    }
    for (const q of k.t.need) {
      const a = this.knots.get(q)
      if (!a) continue
      const dx = k.x - a.x, dy = a.y - k.y, sway = (i % 2 ? 1 : -1) * 7 * s
      out.push({ p: curve([a.x, a.y], [a.x + sway * (dx ? 0 : 1), a.y - dy * 0.62], [k.x - sway * (dx ? 0.4 : 1), k.y + dy * 0.6], [k.x, k.y]), w0: fat(a.t.row), w1: fat(k.t.row) })
    }
    return out
  }

  private paint() {
    const g = ctx(this.cv), dpr = this.cv.width / this.w, { w, h, night, scale: s } = this, r = new Rng(5)
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h)
    const ink = night ? '#0f0503' : DAY.muc, bare = night ? '#6d4520' : '#b07a3c', gouge = night ? '#a9742f' : '#6d3f1c'
    const all: { k: Knot; p: Pt[]; w: (t: number) => number }[] = []
    let i = 0
    for (const k of this.knots.values()) { for (const b of this.limb(k, i)) all.push({ k, p: b.p, w: t => b.w0 + (b.w1 - b.w0) * t }); i++ }
    // ink first and under everything, so that limbs which meet become one
    g.fillStyle = ink
    for (const { p, w } of all) ribbon(g, p, t => w(t) + 5.4 * Math.max(0.62, s))
    if (this.o.base === 'rua') this.roots(g, ink, 5.4 * s)
    g.fillStyle = bare
    for (const { p, w } of all) ribbon(g, p, w)
    if (this.o.base === 'rua') this.roots(g, bare, 0)
    // the grain of old bronze
    g.strokeStyle = gouge; g.lineCap = 'round'; g.lineWidth = Math.max(1, 1.5 * s)
    for (const { p, w } of all) for (let q = 2; q < p.length - 4; q += 3) {
      const o = (r.next() - 0.5) * w(q / p.length) * 0.5, a = p[q], b = p[q + 2]
      g.beginPath(); g.moveTo(a[0] + o, a[1]); g.lineTo(b[0] + o, b[1]); g.stroke()
    }
    // gold runs up what was learnt
    const gold = night ? mat(g, 'vang', r) : '#f0b838', lit = night ? '#fff0c0' : '#fbe3a0'
    for (const { k, p, w } of all) if (k.grow > 0) {
      g.fillStyle = gold; ribbon(g, p, w, k.grow)
      g.fillStyle = lit; ribbon(g, p.map(([x, y]): Pt => [x - w(0) * 0.16, y]), t => w(t) * 0.2, k.grow)
    }
    // leaves
    for (const { k, p, w } of all) {
      const n = p.length - 1, len = (Math.abs(p[n][0] - p[0][0]) + Math.abs(p[n][1] - p[0][1])), many = clamp(Math.round(len / (27 * s)), 2, 12)
      for (let j = 0; j < many; j++) {
        const t = (k.t.need.length ? 0.2 : 0.3) + (0.58 * (j + r.range(0.1, 0.9))) / many, q = Math.floor(t * n), a = p[q], b = p[Math.min(n, q + 1)], side = j % 2 ? 1 : -1, tilt = r.range(0.7, 1.15), z = r.range(12, 18) * s, tone = r.next()
        const grown = smooth(t, t + 0.22, k.grow * 1.25), along = Math.atan2(b[1] - a[1], b[0] - a[0])
        g.save(); g.translate(a[0], a[1]); g.rotate(along + side * tilt); g.translate(w(t) * 0.42, 0)
        if (grown > 0) {
          g.scale(z * grown, z * grown); leaf(g)
          g.lineWidth = 3.4 / z; g.strokeStyle = ink; g.lineJoin = 'round'; g.stroke()
          g.fillStyle = tone < 0.6 ? (night ? '#d8301f' : DAY.son) : tone < 0.86 ? (night ? '#7f9a3c' : '#6b9a4a') : gold; g.fill()
          g.lineWidth = 1.5 / z; g.strokeStyle = night ? '#ffd98a' : '#fbe9c4'; g.beginPath(); g.moveTo(0.14, 0); g.lineTo(0.72, 0); g.stroke()
        } else if (j % 2 === 0) {
          // a sleeping bud
          g.scale(z * 0.42, z * 0.36); leaf(g); g.fillStyle = ink; g.fill()
        }
        g.restore()
      }
    }
  }
  /** The tree holds on to the shell. */
  private roots(g: Ctx, style: string, more: number) {
    const s = this.scale, [x, y] = this.foot
    g.fillStyle = style
    for (const [dx, dy, w] of [[-44, -41, 9], [-20, -36, 11], [16, -34, 11], [42, -42, 9]]) ribbon(g, curve([x + dx * 0.12 * s, y - 72 * s], [x + dx * 0.3 * s, y - 60 * s], [x + dx * 0.8 * s, y - 60 * s], [x + dx * s, y + dy * s], 12), t => (w * (1 - t * 0.86)) * s + more * (1 - t * 0.6))
  }

  update(dt: number) {
    const night = this.kit.host.night() >= 0.5
    if (night !== this.night) { this.night = night; this.dirty = true; if (this.w) this.ground() }
    this.moving = false
    for (const k of this.knots.values()) if (k.got === 'hoc' && k.grow < 1) { k.grow = Math.min(1, k.grow + dt / 0.7); this.moving = true }
    if (!this.w || (!this.dirty && !this.moving)) return
    this.dirty = false
    this.paint()
  }
}

// ------------------------------------------------------------------ the card

export interface About {
  t: Talent; got: Got; points: number
  /** talents that must come first and are not there yet */
  first: Talent[]
  /** the skill it opens, as it is now */
  skill?: Skill
}
export class Card {
  readonly el: HTMLElement
  readonly go: HTMLButtonElement
  private medal: HTMLElement
  private name: (v: string) => void
  private says: (v: string) => void
  private facts: HTMLElement
  private why: HTMLElement
  private price: (v: string) => void
  private shown = ''
  private first = ''
  constructor(kit: LKit, parent: Element, learn: () => void, jump: (id: string) => void) {
    this.el = el('div', 'mh-the', parent)
    const h = el('div', 'mh-the-dau', this.el)
    this.medal = el('span', 'mh-huy', h)
    this.name = text(el('h3', 'fd', h))
    this.says = text(el('p', 'mh-the-loi', this.el))
    this.facts = el('ul', 'mh-so-chieu', this.el)
    this.why = el('p', 'mh-vi-sao', this.el)
    this.why.addEventListener('click', () => { if (this.first) jump(this.first) })
    this.go = el('button', 'mh-hoc fd', this.el)
    this.go.type = 'button'
    el('span', '', this.go, 'Học'); this.price = text(el('small', '', this.go))
    kit.skins.add(this.go, seal({ inset: 4, line: 1.8 }))
    this.go.addEventListener('click', () => { this.go.blur(); learn() })
  }
  set(a: About) {
    const key = [a.t.id, a.got, a.points, a.first.map(q => q.id), a.skill && tellSkill(a.skill)].join()
    if (key === this.shown) return
    this.shown = key
    this.medal.className = `mh-huy ${a.got === 'khoa' ? 'khoa' : a.got}${a.t.skill && !a.t.skill.plus ? ' chieu' : ''}`
    this.medal.innerHTML = a.skill ? skillSign(a.skill) : sign(a.t.icon)
    this.name(a.t.name); this.says(a.t.text)
    this.facts.innerHTML = a.skill ? tellSkill(a.skill).map(q => `<li>${q}</li>`).join('') : ''
    this.facts.hidden = !a.skill
    this.go.hidden = a.got !== 'mo'
    this.price(`${a.t.cost} điểm`)
    this.first = a.first[0]?.id ?? ''
    this.why.classList.toggle('bam', !!this.first)
    this.why.hidden = a.got === 'mo'
    if (a.got === 'hoc') this.why.innerHTML = `${icon('dau')}Đã học`
    else if (a.first.length) this.why.innerHTML = `${icon('khoa')}<span>Học <b>${a.first.map(q => q.name).join('</b> và <b>')}</b> trước</span>`
    else this.why.innerHTML = `${icon('khoa')}<span>Cần ${a.t.cost} điểm</span>`
  }
}
export const about = (list: Talent[], id: string, learnt: string[], points: number, got: Got, skill?: Skill): About | null => {
  const t = list.find(q => q.id === id)
  return t ? { t, got, points, skill, first: t.need.filter(q => !learnt.includes(q)).map(q => list.find(o => o.id === q)!).filter(Boolean) } : null
}

/** A bar that shows how far to the next level. */
export function meter(parent: Element, cls = '') {
  const n = el('span', `mh-vach ${cls}`, parent)
  el('i', '', n)
  let last = -1
  return { n, set(v: number) { const q = Math.round(clamp(v) * 200) / 200; if (q !== last) { last = q; n.style.setProperty('--v', String(q)) } } }
}

// ------------------------------------------------------------------ the tree of the chieftain

const KEYS = ['Q', 'R', 'F'] as const
const CODES = ['KeyQ', 'KeyR', 'KeyF']

export class SkillTree implements UiPart {
  readonly el: HTMLElement
  private kit: LKit
  private tree: Tree
  private card: Card
  private slots: { n: HTMLElement; id: string; pic: HTMLElement; put: (v: boolean) => void }[] = []
  private level: (v: string) => void
  private points: (v: string) => void
  private rich: (v: boolean) => void
  private xp: ReturnType<typeof meter>
  private over = ''
  private seen = ''
  private open = false
  private put: HTMLElement
  private lift: { id: string; ghost: HTMLElement | null; x: number; y: number; pid: number } | null = null
  private dropped = 0

  constructor(kit: LKit, close: () => void) {
    this.kit = kit
    this.el = el('section', 'mh-phong mh-ky')
    const box = el('div', 'mh-to', this.el)
    kit.skins.add(box, sheet({ line: 3, inner: 4 }))
    this.tree = new Tree(kit, { base: 'rua', crowns: BRANCHES, pick: id => { this.choose(id) }, ask: () => this.learn(), over: id => { this.over = id; this.refresh(true) }, grab: (id, e) => this.grab(id, e) })
    box.append(this.tree.el)
    const side = el('div', 'mh-ben', box), top = el('header', '', side)
    el('h2', 'fd', top, 'Kỹ năng')
    el('span', 'mh-chim', top)
    const lv = el('div', 'mh-cap', top)
    this.level = text(el('b', 'fd', lv)); this.xp = meter(lv)
    const pt = el('div', 'mh-diem', top)
    kit.skins.add(pt, seal({ inset: 3, line: 1.4 }))
    this.points = text(el('b', 'fd', pt)); el('span', '', pt, 'điểm')
    this.rich = flag(pt, 'con')
    closer(top, close)
    this.card = new Card(kit, side, () => this.learn(), id => this.choose(id))
    const keys = el('div', 'mh-phim', side)
    this.put = keys
    for (const n of [keys, this.tree.el]) n.addEventListener('touchmove', e => this.still(e), { passive: false })
    KEYS.forEach((k, i) => {
      const n = press('mh-o-phim', keys, `Phím ${k}`, () => this.slot(i as 0 | 1 | 2))
      const pic = el('span', 'mh-huy', n)
      el('kbd', 'fd', n, k)
      n.addEventListener('pointerdown', e => { const id = this.slots[i].id; if (id) this.grab(id, e) })
      this.slots.push({ n, id: '?', pic, put: flag(n, 'trong') })
    })
  }

  /** What is carried must not drag the page along: a page that glides swallows the next tap. */
  private still = (e: TouchEvent) => { if (this.lift && e.cancelable) e.preventDefault() }
  private get me() { return this.kit.host.s.self }
  /** the skill a talent opens, with everything learnt so far; the bare one while it is only a wish */
  private skillOf(t: Talent | undefined): Skill | undefined {
    if (!t?.skill || t.skill.plus) return undefined
    return this.kit.host.w.me.skills().find(q => q.id === t.skill!.id) ?? SELF_SKILLS.find(q => q.id === t.skill!.id)
  }

  screen(s: string) {
    this.open = s === 'cay'
    if (!this.open) { this.drop(false); return }
    strikeMedals(this.kit.root)
    this.tree.show(SELF_TREE)
    this.over = ''; this.seen = ''
    this.tree.state(this.me.learnt, this.me.points, true)
    // begin with something that can be had
    if (!this.tree.chosen) this.tree.choose((SELF_TREE.find(t => this.tree.got(t.id) === 'mo') ?? SELF_TREE.find(t => t.id === this.me.learnt[this.me.learnt.length - 1]) ?? SELF_TREE[0]).id)
    this.refresh(true)
  }
  private choose(id: string) {
    if (!id || id === this.tree.chosen) return
    this.over = ''
    this.kit.tap('chon'); this.tree.choose(id); this.refresh(true)
  }
  private learn() {
    const id = this.tree.chosen
    if (this.tree.got(id) !== 'mo') { this.kit.tap('loi'); this.card.el.classList.remove('mh-lac'); void this.card.el.offsetWidth; this.card.el.classList.add('mh-lac'); return }
    if (this.kit.host.cmd.learn('self', id)) this.kit.tap('mo')
    this.refresh(true)
  }

  // ---- skills on their keys: press one and then its place, or carry it there

  private slot(i: 0 | 1 | 2) {
    // a drag that ended here has done its work already
    if (performance.now() - this.dropped < 120) return
    const t = SELF_TREE.find(q => q.id === this.tree.chosen), k = t?.skill && !t.skill.plus && this.me.learnt.includes(t.id) ? t.skill.id : ''
    if (k && this.me.keys[i] !== k) { this.kit.host.cmd.setKey(i, k); this.kit.tap('bam'); this.refresh(true); return }
    const on = SELF_TREE.find(q => q.skill?.id === this.me.keys[i] && !q.skill.plus)
    if (on) this.choose(on.id)
  }
  private grab(id: string, e: PointerEvent) {
    if (e.button) return
    this.drop(false)
    this.lift = { id, ghost: null, x: e.clientX, y: e.clientY, pid: e.pointerId }
    addEventListener('pointermove', this.carry); addEventListener('pointerup', this.release); addEventListener('pointercancel', this.release)
  }
  private carry = (e: PointerEvent) => {
    const l = this.lift
    if (!l || e.pointerId !== l.pid) return
    if (!l.ghost) {
      if (Math.hypot(e.clientX - l.x, e.clientY - l.y) < 9) return
      l.ghost = el('span', 'mh-huy mh-bong hoc chieu', this.el, skillSign(l.id))
      this.put.classList.add('moi')
    }
    const b = this.el.getBoundingClientRect()
    l.ghost.style.transform = `translate(${e.clientX - b.left}px, ${e.clientY - b.top}px)`
    const i = this.under(e)
    this.slots.forEach((q, j) => q.n.classList.toggle('tren', i === j))
  }
  private under(e: PointerEvent) {
    // a thumb covers what it aims at, so the places are a little larger than they look
    return this.slots.findIndex(q => { const b = q.n.getBoundingClientRect(); return e.clientX > b.left - 14 && e.clientX < b.right + 14 && e.clientY > b.top - 14 && e.clientY < b.bottom + 14 })
  }
  private release = (e: PointerEvent) => {
    const l = this.lift
    if (!l || e.pointerId !== l.pid) return
    const i = e.type === 'pointerup' && l.ghost ? this.under(e) : -1
    if (l.ghost) this.dropped = performance.now()
    if (i >= 0) { this.kit.host.cmd.setKey(i as 0 | 1 | 2, l.id); this.kit.tap('bam') }
    this.drop(true)
  }
  private drop(fresh: boolean) {
    removeEventListener('pointermove', this.carry); removeEventListener('pointerup', this.release); removeEventListener('pointercancel', this.release)
    this.lift?.ghost?.remove(); this.lift = null
    this.put.classList.remove('moi'); for (const q of this.slots) q.n.classList.remove('tren')
    if (fresh) this.refresh(true)
  }

  key(e: KeyboardEvent) {
    const d = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[e.code]
    if (d) { this.choose(this.tree.toward(...d)); e.preventDefault(); return true }
    if (e.repeat) return true
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { this.learn(); return true }
    const i = CODES.indexOf(e.code)
    if (i >= 0) { this.slot(i as 0 | 1 | 2); return true }
    return false
  }

  private refresh(now = false) {
    const { me } = this, id = this.over || this.tree.chosen, key = `${me.level} ${Math.floor(me.xp)} ${me.points} ${me.learnt.length} ${me.keys.join()}`
    if (!now && key === this.seen) return
    this.seen = key
    this.level(`Cấp ${me.level}`); this.xp.set(me.xp / NEXT_XP(me.level)); this.points(String(me.points)); this.rich(me.points > 0)
    this.tree.state(me.learnt, me.points)
    const t = SELF_TREE.find(q => q.id === id), a = about(SELF_TREE, id, me.learnt, me.points, this.tree.got(id), this.skillOf(t))
    if (a) this.card.set(a)
    const mine = t?.skill && !t.skill.plus && me.learnt.includes(t.id) ? t.skill.id : ''
    this.put.classList.toggle('cho', !!mine && !me.keys.includes(mine))
    this.slots.forEach((q, i) => {
      const k = me.keys[i]
      q.n.classList.toggle('nay', !!k && k === mine)
      if (q.id === k) return
      q.id = k; q.put(!k)
      q.pic.className = `mh-huy ${k ? 'hoc chieu' : ''}`; q.pic.innerHTML = k ? skillSign(k) : ''
    })
  }
  update(dt: number) {
    if (!this.open) return
    this.refresh()
    this.tree.update(dt)
  }
  on(e: Ev) { if (this.open && (e.t === 'hoc' || e.t === 'lenCap')) this.refresh(true) }
}

/** A key as it stands on the keyboard. Not shown on touch screens. */
export function keycap(kit: LKit, parent: Element, label: string) {
  const n = el('kbd', 'cap', parent)
  el('span', '', n, label)
  kit.skins.add(n, cap)
  return n
}
/** The cross in the corner of a sheet. */
export function closer(parent: Element, close: () => void) {
  const x = el('button', 'mh-dong', parent, icon('dong_'))
  x.type = 'button'; x.setAttribute('aria-label', 'Đóng')
  x.addEventListener('click', () => { x.blur(); close() })
  return x
}
