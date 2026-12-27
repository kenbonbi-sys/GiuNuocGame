/**
 * Icons of Loa Thành, cut by the same knife as those of Giữ Nước (src/ui/icons.ts): a 48 grid, one flat pigment, a heavy
 * ink contour, a few gouges. What the older set has already is taken from there. Below them the small things every panel
 * needs: a key cap, a row of prices, a photograph on a card.
 */
import { icon as old, ICONS as OLD, type IconName as OldName } from '../../ui/icons.ts'
import { el, flag, text } from '../../ui/dom.ts'
import { cap } from '../../ui/paint.ts'
import { RES, type Cost, type FoeKind, type HeroId, type MoveKind, type Res, type Skill, type Stock, type Weapon, type WorkKind } from '../core/types.ts'
import type { TroopId } from '../core/troops.ts'
import { pic, type LKit } from './kit.ts'

const A = (d: string) => `<path class="a" d="${d}"/>`
const B = (d: string) => `<path class="b" d="${d}"/>`
const C = (d: string) => `<path class="c" d="${d}"/>`
const D = (d: string) => `<path class="d" d="${d}"/>`
const P = (d: string) => `<path class="p" d="${d}"/>`
const at = (x: number, y: number, r: number, s: string, k = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})">${s}</g>`
/** a star of n points round (24, 24) */
const star = (n: number, r0: number, r1: number, x = 24, y = 24) => 'M' + Array.from({ length: n * 2 }, (_, i) => {
  const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? r0 : r1
  return `${(x + Math.cos(a) * r).toFixed(1)} ${(y + Math.sin(a) * r).toFixed(1)}`
}).join(' ') + 'Z'
const dart = C('M0 -17V6') + B('M-5.6 3H5.6L0 15.4ZM-4.4 -19 0 -13 4.4 -19V-13.6L0 -8 -4.4 -13.6Z')
const stake = (x: number, top: number, w = 4.6) => A(`M${x - w} 46.4V${top + 11}L${x} ${top} ${x + w} ${top + 11}V46.4Z`)

/** an axe: a wooden handle, and a head that spreads wide to its edge */
const WOOD = 'style="fill:#a86a3a"', haft = `<path class="a" ${WOOD} d="M-2.8 -19.6C-1 -21 1.4 -21 3 -19.6L3.4 6C3.8 13 5 17 6.4 21.4L0.4 23.4C-1.6 18 -2.6 12 -2.8 5Z"/>`
const axe = (head: string, more = '') => at(26, 28.6, 30, haft + head + more, 0.8)
const steel = (more = '') => axe(A('M4.4 -16.6 9 -17.4V-5.4L4.4 -6.2 -4.6 -5C-11 -3.6 -15 .6 -17.6 6.4 -25.6 -3 -25.8 -18.6 -18.4 -28.4 -15.6 -22.6 -11 -18.4 -4.6 -17.4Z') + P('M-17.6 6.4C-25.6 -3 -25.8 -18.6 -18.4 -28.4 -20.6 -17 -20.4 -5 -17.6 6.4Z'), more)

const SET = {
  riuDa: axe(A('M5.6 -17.4 7.4 -10.6 4.6 -4.8 -5.4 -4.2C-11 -2.8 -14.6 1.4 -18.4 4.6 -24.4 -2.4 -25 -14.6 -19.4 -24.6 -14 -21.6 -10.4 -18.6 -4.6 -18.2Z') + D('M-19.4 -24.6 -13.4 -13.6 -18.4 4.6M-13.4 -13.6 -6.6 -10.6'), C('M-4.4 -17.4 4.8 -5M4.8 -17.4 -4.4 -5')),
  riuDong: steel(D('M-3.6 -13.4V-9')),
  riuSat: steel(D('M-12.4 -15.4 -12.8 -6.4M-3.6 -13.4V-9')),
  // ---- goods
  go: A('M3.4 27.6 28.6 4.4C35 1 46.6 12 43.6 19.6L19.6 44.4Z') + D('M17.6 21.4 33.6 6.8M28.4 31.4 42 17.4') + A('M31 9.6 33.6 1.6 40.4 3.4 38 13Z')
    + `<ellipse class="p" cx="11.4" cy="36" rx="8" ry="11.4" transform="rotate(-43 11.4 36)"/>` + `<ellipse class="d" cx="11.4" cy="36" rx="3.6" ry="5.8" transform="rotate(-43 11.4 36)"/>`,
  rom: A('M6.4 5.4 13.4 8.4 17.6 2.4 24 7 30.4 2.4 34.6 8.4 41.6 5.4 30.4 24.6 39.8 45.6H8.2L17.6 24.6Z') + D('M13.8 9 21.6 22M24 7.6V21M34.2 9 26.4 22M14 45 21.6 29.4M24 45V30M34 45 26.4 29.4') + B('M15.8 21.6 32.2 21 32.4 28.2 16 28.6Z'),
  sat: A('M4.6 22.4 14.4 11H37L44.4 22.4Z') + P('M4.6 22.4H44.4L41.4 38.6H8Z') + '<path class="e" d="M7 24.6H42L39.6 36.6H9.8Z"/>' + D('M17 14.6 13.4 19M25 14.6V19M33.4 14.6 36.6 19') + B('M11.6 33.2 26 32 12.2 36ZM30 27.4 38.6 26.8 30.4 29.6Z'),
  tien: '<circle class="a" cx="31.6" cy="31.6" r="14.4"/>' + D('M37 24.6A9.4 9.4 0 0 1 36.6 39.6') + '<circle class="a" cx="18.6" cy="18.6" r="16.4"/><circle class="d" cx="18.6" cy="18.6" r="12.2"/>' + P('M13.8 13.8H23.4V23.4H13.8Z'),
  // ---- the fallen and the foe
  xac: C('M1.6 8 46.4 10.6') + D('M12.4 8.6V16.4M36 10V21') + A('M3 21.6C3 16.4 7.4 13.8 12 14.8L39.6 20.4C44.4 21.4 46 25.8 45 30.4 44 35.2 40.4 37.8 36 37L8.2 31.4C4.6 30.6 3 26.8 3 21.6Z') + B('M10.6 13.6 14.8 14.4 12.6 33.2 8.4 32.2ZM33.4 18.4 37.6 19.2 35.4 38 31.2 37Z') + D('M40.6 25.4C38.6 25 37.4 27 37.8 29.2'),
  giac: A('M7.8 25.4H15L13.4 41 6 36.4Z') + A('M40.2 25.4H33L34.6 41 42 36.4Z') + P('M12.8 25H35.2V34.6C35.2 41 30.4 45.8 24 45.8 17.6 45.8 12.8 41 12.8 34.6Z') + A('M6.4 27.4C6.4 15.4 14 8.4 24 8.4 34 8.4 41.6 15.4 41.6 27.4 30 24.4 18 24.4 6.4 27.4Z')
    + B('M24 -.6 28 9.4H20ZM15.6 31 22.4 33.6 16 35.2ZM32.4 31 25.6 33.6 32 35.2ZM18.6 40.6 29.4 40.6 24 43Z') + D('M24 9V24.6'),
  xacDay: P('M12.8 23H35.2V33.6L31.4 37.4V45.4H16.6V37.4L12.8 33.6Z') + A('M5.6 26.4C5.6 14 13.6 7.4 24 7.4 34.4 7.4 42.4 14 42.4 26.4 35 22.8 30.6 26.6 24 23.4 17.4 26.6 13 22.8 5.6 26.4Z') + '<circle class="b" cx="18.4" cy="31" r="4"/><circle class="b" cx="29.6" cy="31" r="4"/>' + D('M21 39.6V45M24 39.6V45M27 39.6V45') + B('M24 -.6 27 8H21ZM33 9 37.6 18 31.4 14.6Z'),
  // ---- what one does and with what
  // a buffalo horn: thin where the lips are, wide where the voice comes out, bound with bronze and hung on a cord
  tuVa: C('M13.6 39.4C16 48.6 30.4 47.6 35.4 32.4') + A('M29.4 5.6C31 18.6 24 30.4 5.4 33.4L2.4 34.2 3.6 40.6 7 40.2C27.6 41.8 42.6 32.6 44.4 15.4Z') + '<ellipse class="p" cx="36.9" cy="10.4" rx="9.4" ry="5.2" transform="rotate(33 36.9 10.4)"/><ellipse class="b" cx="37.2" cy="10" rx="5.4" ry="2.5" transform="rotate(33 37.2 10)"/>'
    + P('M11 32.4 14.8 31.4 17 40.6 12.6 40.8ZM27.8 21.6 30.2 17.6 40.6 25.4 37.4 29.8Z') + D('M19.4 36.6C23.4 35.6 26.6 33.8 29.2 31.4'),
  lua_: A('M25.4 1.6C27.6 11.4 39.6 17 39.6 31.4 39.6 40.4 32.8 46.4 24 46.4 15 46.4 8.4 40.4 8.4 31.6 8.4 24.6 12 20.4 15.4 16.4 16 20.8 17.8 23.4 20.6 24.4 19.4 16.4 20.6 8.6 25.4 1.6Z') + B('M24 44C18 44 15.8 38.6 18 34 19.6 30.6 22.8 29.4 23.8 24.6 28.4 28.8 31.6 33.4 30.6 38.2 29.8 42 27.6 44 24 44Z'),
  trang: A('M30.6 3.4C17 4.4 6.6 13.6 6.6 25.6 6.6 37.4 16 45.6 27.6 45.6 34.8 45.6 40.4 42.4 43.6 37.2 31 39.4 21.4 32.6 21.4 21.6 21.4 13.8 25 7.2 30.6 3.4Z') + B(star(4, 2.2, 7, 37, 17)),
  chieu: A('M8.6 33C8.6 23.6 15.4 16.8 24 16.8 32.6 16.8 39.4 23.6 39.4 33Z') + B('M21.8 3H26.2L24 12.6ZM6.6 11.6 10 8.2 14.6 16.4ZM41.4 11.6 38 8.2 33.4 16.4ZM.8 27.4V23L8 26.6ZM47.2 27.4V23L40 26.6Z') + C('M1.6 36.6H46.4M8 43.4H40'),
  sao: A(star(8, 11.4, 22.6)) + '<circle class="p" cx="24" cy="24" r="5.4"/>',
  kiem: A('M44.6 1.8 46 14.4 21.8 35 13 26.2 33.6 3.2Z') + D('M40.6 7 19.4 28.6') + C('M8.6 23.6 24.4 39.4') + C('M14.4 33.6 4.6 43.4') + B('M1.2 42.6 5.4 46.8 8 44.2 3.8 40Z'),
  khien: '<circle class="a" cx="24" cy="24" r="21"/><circle class="d" cx="24" cy="24" r="16"/>' + B(star(8, 4.6, 12.4)),
  gio: C('M1.6 17H28.4C35.6 17 36.6 6.8 29.4 6.4 24.8 6.2 23 10.6 25.2 13.2M1.6 25.6H37.4C46.4 25.6 47 37.8 38.8 38 34 38.2 32.2 33.6 34.6 31M1.6 34.2H20.4C26.6 34.2 27.2 43 21.2 43.4 17.4 43.6 16 40 17.8 38'),
  sam: A('M29.4 1.4 8.6 27.4 20.8 27.6 16 46.6 39.6 18.4 27 18Z') + D('M26.4 9.4 16 23.6'),
  la: A('M43.6 3.6C20.4 3.4 5.2 15.6 8.2 37.4 29.6 40.4 44.4 27 43.6 3.6Z') + D('M37 10.4 8.6 37M29.6 17.4 28.4 28.4M22 24.6 20.6 34M27.4 19.6 17.4 19.8') + C('M9.6 36.4 2.6 45'),
  banDo: P('M2.6 9.4 16.6 4.4 31.4 9.4 45.4 4.4V38.6L31.4 43.6 16.6 38.6 2.6 43.6Z') + D('M16.6 4.4V38.6M31.4 9.4V43.6') + C('M8.4 34.6C14 28 18.6 33.4 23.4 27.4 26.6 23.4 29.4 24.4 32.6 21.4') + A('M36.4 23.6C31.4 17.6 30.6 15 32 11.8 33.6 8.4 39.2 8.4 40.8 11.8 42.2 15 41.4 17.6 36.4 23.6Z'),
  // a horse's head under its bridle; a boat under sail; a watchtower behind stakes
  ngua: A('M10.4 46.4C9.4 35 12.4 27.4 18.4 21.6 14.8 24.4 9.6 28.8 5.6 28 2 27.2 1.4 23.4 3.8 20.4L14.6 9.4 16.4 2.4 22 7.2C33.6 7.6 41.6 16.4 42.6 29.4L43.4 46.4Z') + B('M22 7.2C33.6 7.6 41.6 16.4 42.6 29.4L43.4 46.4H36.4C37 32 33.4 19.6 20.6 12.6Z') + D('M6.4 21.4 12.6 26.4M13.6 13.6 20.4 21.4M20.4 21.4 31 31.6') + C('M5 24.4 6.6 24.6'),
  thuyen: C('M22.6 2.4V35') + A('M25.4 4.6C36.4 9.6 41.4 18 41.6 28.6L25.4 30.6Z') + D('M25.4 13.4 34.6 13M25.4 21.6 40 20.6') + B('M19.6 9.4 19.6 29.4 8.6 28.6C10.4 20.6 14 14 19.6 9.4Z') + P('M1.6 33.4C15 37.4 33 37.4 46.4 32.4L40.6 44C31 46.8 17 46.8 8 44Z') + D('M6 38.6C18 41.6 31 41.6 42.8 38'),
  don: P('M17 14.6H31V38H17Z') + A('M12 15.4 24 4.6 36 15.4Z') + D('M17 24.6H31M20.6 14.6V24.4M27.4 14.6V24.4') + stake(6, 25, 4.4) + stake(15, 22, 4.4) + stake(33, 22, 4.4) + stake(42, 25, 4.4) + C('M1.4 37.4H46.6') + C('M24 4.6V1'),
  co: C('M9.6 1.6V46.6') + A('M11.4 5C21.4 .2 30.4 10 45.6 4.4L40.6 15.6 45.6 27C31 32.4 21.4 22 11.4 27Z') + D('M17.6 9.4V20M24.4 11V22.6M31.6 12.4V24'),
  voi: A('M3 44.6V27C3 16.6 10.6 11 21.4 11 24.2 5.4 32 3.2 38 6.8 44 10.4 45 18 44.4 26 44 31.6 44.8 34.6 47.4 35.8L44.6 41C39 39.6 37 35 37.2 28.4L34.2 27V44.6H26V35H13.4V44.6Z') + D('M24.4 11.6C22 17.6 24 24.6 30 27 34 22.4 34 15.4 30.4 11') + B('M36.4 13.6 39.8 13.8 37.8 17ZM36.6 26.6 43.4 21.6 37 30Z'),
  coc: stake(8.4, 14) + stake(24, 4, 5) + stake(39.6, 11) + B('M8.4 14 12.4 24H4.4ZM24 4 28.4 14.6H19.6ZM39.6 11 43.6 21H35.6Z') + C('M1.6 45.4H46.4'),
  sach: P('M24 11.4C18 6.6 10 5.6 2.6 7.6V40C10 38 18 39 24 43.8 30 39 38 38 45.4 40V7.6C38 5.6 30 6.6 24 11.4Z') + D('M24 11.4V43M8 14.4C12 14 16 14.8 19.4 17M8 21.4C12 21 16 21.8 19.4 24M8 28.4C12 28 16 28.8 19.4 31M40 14.4C36 14 32 14.8 28.6 17M40 21.4C36 21 32 21.8 28.6 24') + A('M30.4 26.4 38.4 25.4V42L34.4 38 30.4 42.4Z'),
  chan: A('M9 26.4C4.6 20 5.4 9.4 11.6 9 18 8.6 19.6 18.4 17 26.8Z') + A('M9.4 30.6 16.8 31C17.4 36.4 10.4 37 9.4 30.6Z') + A('M30.6 36C26.4 29.6 28 19.4 34.2 19.4 40.4 19.4 41.6 29 38.6 37Z') + A('M30.8 40.4 38.2 41C38.4 46.4 31.4 46.4 30.8 40.4Z'),
  luy: stake(6.6, 9) + stake(18, 4) + stake(30, 7) + stake(41.4, 3) + C('M.8 24.6 47.2 22.8M.8 37 47.2 35.6'),
  nha: P('M9.4 26H38.6V45.4H9.4Z') + B('M19.6 31.6H28.4V45.4H19.6Z') + A('M1 23.4C10.4 20.4 18.6 12.6 24 3 29.4 12.6 37.6 20.4 47 23.4L42.6 30C31 27.2 17 27.2 5.4 30Z') + D('M24 5V26.4M17 14.4 15.4 27M31 14.4 32.6 27'),
  can: C('M24 5V44M7.4 13.4 40.6 11M15 45H33') + D('M8 13.6 2.6 29.4M8 13.6 14.4 29.4M40 11.4 33.6 27M40 11.4 45.6 27') + A('M.8 28.6H16.2C15.4 34.6 1.6 34.6.8 28.6Z') + A('M31.8 26.2H47.2C46.4 32.2 32.6 32.2 31.8 26.2Z') + B(star(4, 3, 6.4, 24, 6)),
  dam: P('M8 20.4C8 15.4 12.4 14.6 14.6 17.4V13C14.6 8 21.4 7.6 22 12.4 22.6 7.8 29.4 7.8 30 12.6 31 8.6 37.4 9.2 37.4 14.2V17C41.4 16.6 43 20 42 24.4L39 37.4V46H17.4L16.4 38.4C11.4 34.4 8 28 8 20.4Z') + D('M14.6 17V24M22 12.6V22M30 12.8V22M37.4 16V23') + A('M8 25C14 21.6 24 24.6 24.4 29.4 24.6 32.8 18 32.6 15.4 31'),
  // ---- the moves of the skills
  mua: at(10.6, 22, 12, dart, 1.02) + at(25.6, 26.6, 12, dart, 1.12) + at(40.2, 20.4, 12, dart, 1.02),
  lao: A('M17 6.4 46.6 24 17 41.6 24.4 24Z') + C('M1.6 14.6H12.6M4.6 24H18M1.6 33.4H12.6'),
  quay: C('M41.4 26.6C40 37 30.4 43.4 20.4 41M6.6 21.4C8 11 17.6 4.6 27.6 7') + B('M26.4 47.6 9.4 36.4 27.6 32.6ZM21.6 .4 38.6 11.6 20.4 15.4Z') + '<circle class="a" cx="24" cy="24" r="6.4"/>',
  xuyen: P('M12 9.4H18.6V38.6H12Z') + P('M24 9.4H30.6V38.6H24Z') + C('M.8 24H36') + A('M32.6 14 47.4 24 32.6 34 36.6 24Z'),
  giam: A(star(11, 13.4, 23, 24, 24)) + P(star(7, 6.4, 11.4, 24, 24)),
}
type NewName = keyof typeof SET
export type IconName = NewName | OldName

const TONE: Record<NewName, string> = {
  banDo: 'son', ngua: 'giay2', thuyen: 'son', don: 'go', riuDa: 'da', riuDong: 'dong', riuSat: 'sat', go: 'go', rom: 'lua', sat: 'sat', tien: 'vang', xac: 'giay2', giac: 'sat', xacDay: 'linh', tuVa: 'go', lua_: 'son', trang: 'vang', chieu: 'son', sao: 'vang', kiem: 'sat', khien: 'dong', gio: 'giay2', sam: 'vang', la: 'tre', co: 'son',
  voi: 'da', coc: 'go', sach: 'son', chan: 'go', luy: 'tre', nha: 'son', can: 'dong', dam: 'giay2', mua: 'go', lao: 'son', quay: 'son', xuyen: 'son', giam: 'vang',
}
export const icon = (k: IconName, cls = '') => (k in SET
  ? `<svg class="ic ${cls}" viewBox="0 0 48 48" aria-hidden="true" style="--a:var(--t-${TONE[k as NewName]})">${SET[k as NewName]}</svg>`
  : old(k as OldName, cls))
export const ICONS = [...(Object.keys(SET) as NewName[]), ...OLD.filter(k => !(k in SET))]

/** goods; `lua` is rice here */
export const resIcon = (r: Res) => icon(r)
/** the word in `Talent.icon`; `lua` is fire there, `no` a crossbow and `nuoc` water */
const TALENT: Record<string, IconName> = { lua: 'lua_', no: 'wNo', nuoc: 'song', tay: 'dam' }
export const talentIcon = (k: string) => icon(TALENT[k] ?? (k in SET || (OLD as string[]).includes(k) ? (k as IconName) : 'sao'))
const MOVE: Record<MoveKind, IconName> = { mua: 'mua', lao: 'lao', quay: 'quay', xuyen: 'xuyen', giam: 'giam', hich: 'trong', chua: 'tim', khieu: 'khien', coc: 'coc', lua: 'lua_', song: 'song', goi: 'dan' }
/** what stands on the button of a skill. Helpers with a length to run are elephants */
export const skillIcon = (s: Skill) => icon(s.move === 'goi' && s.len ? 'voi' : MOVE[s.move])
/** the axe of each tier */
export const TOOL_ICON = { 1: 'riuDa', 2: 'riuDong', 3: 'riuSat' } as const
export const WEAPON_ICON: Record<Weapon, IconName> = { tay: 'dam', riu: 'riuDong', no: 'wNo', lienChau: 'wLienChau', hoaHo: 'wHoaHo', sung: 'wSung' }

/** A photograph of a building, a general or a foe. As long as there is none, two letters stand in for it. */
export function photo(n: HTMLElement, k: WorkKind | HeroId | FoeKind | `q-${TroopId}`, name: string) {
  if (n.dataset.k === k) return
  n.dataset.chu = name.split(' ').map(q => q[0]).slice(-2).join('')
  pic(n, k)
}

/** A key as it stands on the keyboard. Not shown on touch screens. */
export function keycap(kit: LKit, parent: Element, label: string, cls = '') {
  const n = el('kbd', `cap ${cls}`, parent), t = el('span', '', n, label)
  kit.skins.add(n, cap)
  return { n, set: text(t) }
}

/** A row of prices. What is missing from the store turns red. */
export class Price {
  readonly el: HTMLElement
  private many: (v: boolean) => void
  private cells = {} as Record<Res, { n: HTMLElement; num: (v: string | number) => void; lack: (v: boolean) => void }>
  constructor(parent: Element) {
    this.el = el('span', 'gia', parent); this.many = flag(this.el, 'nhieu')
    for (const r of RES) {
      const n = el('span', 'g', this.el, resIcon(r))
      this.cells[r] = { n, num: text(el('b', '', n)), lack: flag(n, 'thieu') }
      n.hidden = true
    }
  }
  /** `have` marks what is short; `gain` writes it as something that comes back */
  set(c: Cost, have: Stock | null, gain = false) {
    let n = 0
    for (const r of RES) {
      const q = this.cells[r], need = c[r] ?? 0
      if (q.n.hidden !== !need) q.n.hidden = !need
      if (!need) continue
      n++
      q.num(gain ? '+' + need : need)
      q.lack(!!have && have[r] < need)
    }
    this.many(n > 2)
  }
}
export const short = (have: Stock, c: Cost) => { for (const r in c) if (have[r as Res] < (c[r as Res] ?? 0)) return true; return false }
export const missing = (have: Stock, c: Cost) => RES.filter(r => have[r] < (c[r] ?? 0)).map(r => ({ r, n: Math.ceil((c[r] ?? 0) - have[r]) }))
