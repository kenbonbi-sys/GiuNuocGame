/**
 * Checks the twenty generals and the tree of the chieftain: node tools/loa/heroes.ts [-v]
 * Every id there, trees that can be climbed, texts that fit their cards, numbers inside the agreed bounds, effects that
 * mean something to the one who learns them. `-v` prints all that is said, to be read aloud. Ends with 1 when something is wrong.
 */
import { HERO, tellSkill } from '../../src/loa/core/heroes.ts'
import { BRANCHES, SELF_SKILLS, SELF_TREE } from '../../src/loa/core/self.ts'
import { FOE, NEXT_XP, NEXT_XP_MATE, WORK, NODE, RES_NAME } from '../../src/loa/core/data.ts'
import { HEROES, RES, type Effect, type HeroInfo, type MoveKind, type Skill, type Stat, type Talent } from '../../src/loa/core/types.ts'

const bad: string[] = []
const ok = (c: unknown, what: string) => { if (!c) bad.push(what) }
const len = (s: string) => [...s.normalize('NFC')].length
const words = (s: string) => s.trim().split(/\s+/).length

const ICONS = new Set('kiem no khien tim gio lua nuoc dat sam co sao tay bua voi sach mat la coc trong xac'.split(' '))
const MOVES: MoveKind[] = ['mua', 'lao', 'quay', 'xuyen', 'giam', 'hich', 'chua', 'khieu', 'coc', 'lua', 'song', 'goi']
const LOOKS = new Set(['vang', 'lua', 'nuoc', 'ngoc', 'son', 'la'])
const STATS = new Set<Stat>(['satThuong', 'tocDo', 'tam', 'mau', 'hoiMau', 'giap', 'chay', 'chiMang', 'xuyen', 'no', 'hoiChieu', 'gom', 'vac', 'giaXay', 'thapSat', 'thapNhanh', 'luyMau', 'dan', 'tinh', 'tien', 'kinhNghiem', 'diet', 'tuong'])
/** what a general's own learning can change; the rest belongs to the village and would do nothing in his tree */
const OWN = new Set<Stat>(['satThuong', 'tocDo', 'tam', 'mau', 'hoiMau', 'giap', 'chay', 'chiMang', 'xuyen', 'diet'])
/** bounds of one gain: [least, most], for `add` and for `mul` */
const ADD: Partial<Record<Stat, [number, number]>> = { giap: [0.03, 0.1], chiMang: [0.05, 0.12], xuyen: [1, 1], hoiMau: [0.5, 3], vac: [1, 1], tam: [0.2, 2] }

function text(s: string, most: number, where: string) {
  ok(s && s === s.trim(), `${where}: empty or untrimmed`)
  ok(s === s.normalize('NFC'), `${where}: not NFC`)
  ok(len(s) <= most, `${where}: ${len(s)} > ${most}: ${s}`)
  ok(!/ {2}|\.\.\.\.|undefined|NaN|\[object/.test(s), `${where}: odd text: ${s}`)
}

const talentIds = new Set<string>(), skillIds = new Set<string>()
function effects(list: Effect[], where: string, own?: HeroInfo) {
  for (const e of list) {
    ok(STATS.has(e.stat), `${where}: no such stat ${e.stat}`)
    ok((e.add === undefined) !== (e.mul === undefined), `${where}: ${e.stat} needs add or mul`)
    ok(e.add !== 0 && e.mul !== 0, `${where}: ${e.stat} is nothing`)
    if (e.add !== undefined) { const b = ADD[e.stat]; ok(b && e.add >= b[0] && e.add <= b[1], `${where}: ${e.stat} add ${e.add}`) }
    if (e.mul !== undefined) {
      ok(!(e.stat in ADD) || e.stat === 'tam', `${where}: ${e.stat} should be added, not multiplied`)
      const down = e.stat === 'giaXay' || e.stat === 'hoiChieu', m = down ? -e.mul : e.mul
      ok(m >= 0.04 && m <= 0.35, `${where}: ${e.stat} mul ${e.mul}`)
    }
    if (own) { ok(OWN.has(e.stat), `${where}: ${e.stat} is not his to change`); if (e.stat === 'xuyen') ok(own.way === 'xa', `${where}: xuyen for one who does not shoot`) }
  }
}

function skill(s: Skill, where: string) {
  ok(!skillIds.has(s.id), `${where}: skill id ${s.id} twice`); skillIds.add(s.id)
  text(s.name, 22, `${where} skill name`); text(s.text, 110, `${where} skill text`)
  ok(MOVES.includes(s.move), `${where}: move ${s.move}`); ok(LOOKS.has(s.look), `${where}: look ${s.look}`)
  ok(s.cd >= 14 && s.cd <= 40, `${where}: cd ${s.cd}`); ok(s.r >= 3 && s.r <= 9, `${where}: r ${s.r}`)
  if (s.move === 'hich') ok(s.power >= 0.2 && s.power <= 0.6, `${where}: share ${s.power}`)
  else ok(s.power >= 20 && s.power <= 160, `${where}: power ${s.power}`)
  const line = ['lao', 'xuyen', 'song', 'coc'].includes(s.move), lasts = ['mua', 'giam', 'hich', 'khieu', 'coc', 'lua', 'goi'].includes(s.move), many = ['mua', 'coc', 'goi'].includes(s.move)
  ok(line || (s.move === 'goi' && s.len) ? s.len >= 10 && s.len <= 30 : s.len === 0, `${where}: len ${s.len} for ${s.move}`)
  ok(lasts ? s.dur > 0 && s.dur <= 15 : s.dur === 0, `${where}: dur ${s.dur} for ${s.move}`)
  ok(many ? s.count > 1 : s.count === 1, `${where}: count ${s.count} for ${s.move}`)
}

function tree(list: Talent[], skills: Skill[], where: string, own?: HeroInfo) {
  const by = new Map(list.map(t => [t.id, t])), spot = new Set<string>()
  for (const t of list) {
    const at = `${where}/${t.id}`
    ok(!talentIds.has(t.id), `${at}: id twice`); talentIds.add(t.id)
    text(t.name, 22, `${at} name`); text(t.text, 90, `${at} text`)
    ok(ICONS.has(t.icon), `${at}: icon ${t.icon}`)
    ok([1, 2, 3].includes(t.cost), `${at}: cost ${t.cost}`)
    ok(t.col * 2 === Math.round(t.col * 2) && t.row === Math.round(t.row), `${at}: spot ${t.col},${t.row}`)
    const k = `${t.col},${t.row}`; ok(!spot.has(k), `${at}: two on ${k}`); spot.add(k)
    for (const o of list) if (o !== t && o.row === t.row) ok(Math.abs(o.col - t.col) >= 1, `${at}: too near ${o.id}`)
    ok(t.row === 0 ? !t.need.length : t.need.length, `${at}: roots, and only roots, need nothing`)
    for (const n of t.need) { const o = by.get(n); ok(o, `${at}: needs ${n}, which is not there`); if (o) ok(o.row < t.row, `${at}: needs ${n}, which is not lower`) }
    effects(t.effects ?? [], at, own)
    ok(t.effects?.length || t.skill, `${at}: does nothing`)
    if (t.skill) {
      const s = skills.find(x => x.id === t.skill!.id)
      ok(s, `${at}: no skill ${t.skill.id}`)
      const p = t.skill.plus
      if (p && s) {
        ok(Object.values(p).every(v => v), `${at}: an empty plus`)
        // the rules take no damage from drawing them near, and no width from a fence
        if (s.move === 'khieu') ok(!p.power, `${at}: power does nothing for khieu`)
        if (s.move === 'coc') ok(!p.r && !p.len, `${at}: a fence grows by its stakes`)
        if (p.cd) ok(p.cd < 0, `${at}: cd must shrink`)
        if (p.dur) ok(s.dur > 0, `${at}: dur for a move that does not last`); if (p.len) ok(s.len > 0, `${at}: len for a move without`); if (p.count) ok(s.count > 1, `${at}: count for a single move`)
      }
      // for the chieftain: the talent that opens a skill must come before those that improve it, and tell its numbers truly
      if (!own && s) {
        const above = (id: string): boolean => { const o = by.get(id)!; return (o.skill?.id === s.id && !o.skill.plus) || o.need.some(above) }
        if (p) ok(t.need.some(above), `${at}: improves ${s.id} before it is opened`)
        else for (const m of t.text.match(/\d+(,\d+)?/g) ?? []) ok([s.power, s.power * 100, s.count, s.dur, s.r].some(v => Math.abs(v - Number(m.replace(',', '.'))) < 1e-6), `${at}: ${m} is not a number of ${s.id}`)
      }
    }
  }
  // no line of the picture may run through a third talent
  for (const t of list) for (const n of t.need) {
    const o = by.get(n); if (!o) continue
    for (const q of list) if (q !== t && q !== o && q.row > o.row && q.row < t.row) ok(Math.abs(o.col + (t.col - o.col) * (q.row - o.row) / (t.row - o.row) - q.col) >= 0.45, `${where}: the line ${n} - ${t.id} runs through ${q.id}`)
  }
  // the skill with all that improves it
  for (const s of skills) {
    const full = { ...s }
    for (const t of list) if (t.skill?.id === s.id && t.skill.plus) for (const [k, v] of Object.entries(t.skill.plus)) (full as unknown as Record<string, number>)[k] += v
    ok(full.cd >= 8, `${where}: ${s.id} ends at cd ${full.cd}`)
    ok(full.r <= 12, `${where}: ${s.id} ends at r ${full.r}`)
  }
}
/** points for a talent with all below it */
const price = (list: Talent[], id: string) => { const s = new Set<string>(), go = (i: string) => { if (!s.has(i)) { s.add(i); list.find(t => t.id === i)?.need.forEach(go) } }; go(id); return [...s].reduce((n, i) => n + list.find(t => t.id === i)!.cost, 0) }

// ------------------------------------------------------------------ the generals
ok(Object.keys(HERO).length === 20 && HEROES.every(h => HERO[h]?.id === h), 'not all twenty are here')
const wishes: Record<string, number> = {}, moves: Record<string, number> = {}, far = [0, 0, 0]
const said = new Map<string, string>()
const rows: string[][] = []
for (const id of HEROES) {
  const h = HERO[id]; if (!h) continue
  far[h.far]++; wishes[h.wish.t] = (wishes[h.wish.t] ?? 0) + 1; moves[h.skill.move] = (moves[h.skill.move] ?? 0) + 1
  text(h.name, 22, `${id} name`); text(h.title, 48, `${id} title`); text(h.story, 320, `${id} story`)
  ok(len(h.story) > 160, `${id}: a very short story`)
  const { gap, nho, cho, theo, chieu, nga, dem, thang } = h.say
  ok(gap.length >= 2 && gap.length <= 3, `${id}: gap ${gap.length}`); ok(chieu.length === 3, `${id}: chieu`); ok(dem.length === 2, `${id}: dem`); ok(thang.length === 2, `${id}: thang`)
  for (const s of [...gap, cho, theo, nga, ...dem, ...thang]) text(s, 70, `${id} says`)
  text(nho, 90, `${id} asks`)
  for (const s of chieu) { text(s, 30, `${id} cries`); ok(words(s) <= 6, `${id}: a cry of ${words(s)} words: ${s}`); ok(/!$/.test(s), `${id}: a cry without a voice: ${s}`) }
  for (const s of [...gap, nho, cho, theo, ...chieu, nga, ...dem, ...thang]) { ok(!said.has(s), `${id}: said by ${said.get(s)} too: ${s}`); said.set(s, id) }
  // the wish must be plain from what is said: the number, and the name of the thing
  const w = h.wish, low = nho.toLowerCase()
  ok(new RegExp(`(^|\\D)${w.n}(\\D|$)`).test(nho), `${id}: the number ${w.n} is not said`)
  const thing = w.t === 'gop' ? RES_NAME[w.res] : w.t === 'xay' ? WORK[w.kind].name.split(' ')[0] : w.t === 'diet' ? (w.foe ? FOE[w.foe].name : 'giặc') : w.t === 'gomXac' ? 'xác' : w.t === 'giu' ? 'trận' : 'cấp'
  ok(low.includes(thing.toLowerCase()), `${id}: does not name "${thing}": ${nho}`)
  if (w.t === 'gop') ok(RES.includes(w.res), `${id}: res`)
  if (w.t === 'xay') ok(w.level <= WORK[w.kind].cost.length && (!WORK[w.kind].most || w.n <= WORK[w.kind].most!), `${id}: cannot be built`)
  if (w.t === 'diet' && w.foe) ok(FOE[w.foe], `${id}: foe`)
  const b = h.base
  ok(b.hp >= 160 && b.hp <= 340, `${id}: hp`); ok(b.dmg >= 12 && b.dmg <= 34, `${id}: dmg`); ok(b.rate >= 0.7 && b.rate <= 1.6, `${id}: rate`)
  ok(h.way === 'gan' ? b.range >= 1.6 && b.range <= 2.4 : b.range >= 11 && b.range <= 16, `${id}: range`); ok(b.speed >= 5.4 && b.speed <= 6.6, `${id}: speed`); ok(b.armor >= 0 && b.armor <= 0.3, `${id}: armor`)
  text(h.craft.text, 90, `${id} craft`); ok(h.craft.effects.length >= 1 && h.craft.effects.length <= 2, `${id}: craft`)
  effects(h.craft.effects, `${id} craft`)
  for (const e of h.craft.effects) { const v = Math.abs(e.mul ?? 0); ok(v >= 0.06 && v <= 0.2, `${id}: craft ${e.stat} ${v}`); ok(h.craft.text.includes(`${Math.round(v * 100)}%`), `${id}: craft does not say ${v}`) }
  skill(h.skill, id); tree(h.tree, [h.skill], id, h)
  ok(h.tree.length >= 8 && h.tree.length <= 10, `${id}: ${h.tree.length} talents`)
  const top = h.tree.filter(t => t.row === 4); ok(top.length === 1, `${id}: tops`); ok(h.tree.filter(t => t.row === 0).length === 1, `${id}: roots`)
  ok(h.tree.every(t => t.col >= 0 && t.col <= 6 && t.row >= 0 && t.row <= 4), `${id}: out of the picture`)
  const sum = (s: Stat, k: 'add' | 'mul') => h.tree.reduce((n, t) => n + (t.effects?.filter(e => e.stat === s).reduce((m, e) => m + (e[k] ?? 0), 0) ?? 0), 0)
  ok(b.armor + sum('giap', 'add') <= 0.5, `${id}: armour ends at ${b.armor + sum('giap', 'add')}`)
  rows.push([id, String(h.far), h.way, (b.dmg * b.rate).toFixed(0), String(b.hp), h.skill.move, `${h.tree.length}`, String(price(h.tree, top[0]?.id)), String(h.tree.reduce((n, t) => n + t.cost, 0)), ((1 + sum('satThuong', 'mul')) * (1 + sum('tocDo', 'mul'))).toFixed(2), (1 + sum('mau', 'mul')).toFixed(2)])
}
ok(far[0] === 7 && far[1] === 7 && far[2] === 6, `near, middle, far: ${far}`)
ok(['gop', 'diet', 'xay', 'giu', 'gomXac', 'cap'].every(k => wishes[k]), 'a kind of wish is missing')
ok(MOVES.every(m => moves[m]), `moves not used: ${MOVES.filter(m => !moves[m])}`)
ok(HERO.caoLo.far === 0 && HERO.caoLo.wish.t === 'gop' && HERO.caoLo.wish.res === 'tre' && NODE.tre.n > HERO.caoLo.wish.n, 'Cao Lỗ is the first and easy one')

// ------------------------------------------------------------------ the chieftain
for (const s of SELF_SKILLS) skill(s, 'self')
tree(SELF_TREE, SELF_SKILLS, 'self')
ok(SELF_TREE.every(t => t.id.startsWith('v_')), 'self: ids begin with v_')
ok(SELF_TREE.every(t => t.row >= 0 && t.row <= 6), 'self: rows')
ok(SELF_TREE.length >= 24 && SELF_TREE.length <= 30, `self: ${SELF_TREE.length} talents`)
for (const s of SELF_SKILLS) ok(SELF_TREE.filter(t => t.skill?.id === s.id && !t.skill.plus).length === 1, `self: ${s.id} is opened by one talent`)
for (const b of BRANCHES) {
  const own = SELF_TREE.filter(t => t.col >= b.from && t.col <= b.to)
  ok(own.every(t => t.need.every(n => own.some(o => o.id === n))), `self: ${b.name} leans on another branch`)
  const top = own.reduce((a, t) => (t.row > a.row ? t : a), own[0])
  rows.push([b.name, '-', '-', '-', '-', own.filter(t => t.skill && !t.skill.plus).map(t => t.skill!.id).join('+'), String(own.length), String(price(SELF_TREE, top.id)), String(own.reduce((n, t) => n + t.cost, 0)), '', ''])
}
ok(SELF_TREE.every(t => BRANCHES.filter(b => t.col >= b.from && t.col <= b.to).length === 1), 'self: a talent outside the branches')

// ------------------------------------------------------------------ the picture of it
console.log(['who', 'far', 'way', 'dps', 'hp', 'move', 'talents', 'to top', 'whole', 'x blow', 'x hp'].map((s, i) => s.padEnd(i ? (i === 5 ? 20 : 8) : 16)).join(''))
for (const r of rows) console.log(r.map((s, i) => s.padEnd(i ? (i === 5 ? 20 : 8) : 16)).join(''))
const upTo = (f: (l: number) => number, n: number) => { let s = 0; for (let l = 1; l < n; l++) s += f(l); return s }
console.log(`\nwishes ${JSON.stringify(wishes)}  moves ${JSON.stringify(moves)}`)
console.log(`experience to level 4, 8, 11: chieftain ${[4, 8, 11].map(n => upTo(NEXT_XP, n))}, general ${[4, 8, 11].map(n => upTo(NEXT_XP_MATE, n))}`)
if (process.argv.includes('-v')) for (const id of HEROES) {
  const h = HERO[id]
  console.log(`\n=== ${h.name} · ${h.title} · ${len(h.story)}\n${h.story}\n  gặp    ${h.say.gap.join(' / ')}\n  nhờ    ${h.say.nho}\n  chờ    ${h.say.cho}\n  theo   ${h.say.theo}\n  chiêu  ${h.say.chieu.join(' / ')}\n  ngã    ${h.say.nga}\n  đêm    ${h.say.dem.join(' / ')}\n  thắng  ${h.say.thang.join(' / ')}\n  làng   ${h.craft.text}\n  ${h.skill.name}: ${h.skill.text} [${tellSkill(h.skill).join(' · ')}]`)
  for (const t of h.tree) console.log(`   ${t.row}/${t.col} ${t.cost}đ ${t.name}: ${t.text}`)
}
if (process.argv.includes('-v')) for (const t of SELF_TREE) console.log(`   ${t.row}/${t.col} ${t.cost}đ ${t.name}: ${t.text}`)
for (const b of bad) console.log('  X', b)
console.log(bad.length ? `\n${bad.length} wrong` : `\nall well: 20 generals, ${talentIds.size} talents, ${skillIds.size} skills`)
process.exit(bad.length ? 1 : 0)
