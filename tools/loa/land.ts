// The land and the ways of Loa Thành: checks both without a page and draws maps.
//   node tools/loa/land.ts            all checks on eight seeds, and of the ways
//   node tools/loa/land.ts from 10 25  the same on seeds 10 to 34
//   node tools/loa/land.ts map 1 2 3  only maps of those seeds, .shots/loa/gioi/<seed>.png
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { makeLand, WADE, CLIFF } from '../../src/loa/sim/land.ts'
import { NODE, WORK } from '../../src/loa/core/data.ts'
import { BIOMES, CELL, HALF, N, type Land, type Level, type NodeKind, type Wild, type Work, type WorkKind, type World } from '../../src/loa/core/types.ts'
import { HERO } from '../../src/loa/core/heroes.ts'
import { makeGrid } from '../../src/loa/sim/grid.ts'
import { alone } from './alone.ts'

const OUT = '.shots/loa/gioi/'
mkdirSync(OUT, { recursive: true })

// ------------------------------------------------------------------ a picture without any library
export class Pic {
  w: number; h: number; d: Uint8ClampedArray
  constructor(w: number, h: number) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 3) }
  set(x: number, y: number, c: number[], k = 1) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 3; for (let j = 0; j < 3; j++) this.d[i + j] = this.d[i + j] * (1 - k) + c[j] * k }
  disc(x: number, y: number, r: number, c: number[], k = 1) { for (let b = -Math.ceil(r); b <= r; b++) for (let a = -Math.ceil(r); a <= r; a++) if (a * a + b * b <= r * r) this.set(x + a, y + b, c, k) }
  line(x0: number, y0: number, x1: number, y1: number, c: number[], k = 1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / (n || 1), y0 + ((y1 - y0) * i) / (n || 1), c, k) }
  save(file: string) {
    const raw = Buffer.alloc((this.w * 3 + 1) * this.h)
    for (let y = 0; y < this.h; y++) raw.set(this.d.subarray(y * this.w * 3, (y + 1) * this.w * 3), y * (this.w * 3 + 1) + 1)
    const crc = (b: Buffer) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
    const part = (t: string, b: Buffer) => { const o = Buffer.alloc(12 + b.length); o.writeUInt32BE(b.length); o.write(t, 4); b.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + b.length)), 8 + b.length); return o }
    const head = Buffer.alloc(13); head.writeUInt32BE(this.w); head.writeUInt32BE(this.h, 4); head.set([8, 2, 0, 0, 0], 8)
    writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]))
  }
}
const K = 4, px = (v: number) => (v + HALF) * K
const TINT: Record<string, number[]> = { nuoc: [70, 120, 140], bai: [214, 196, 146], dong: [140, 168, 88], tre: [98, 152, 74], rung: [58, 104, 62], doi: [150, 138, 116], dam: [122, 142, 96] }
const DOT: Record<NodeKind, number[]> = { canh: [110, 70, 30], cuoi: [240, 240, 240], tranh: [235, 215, 90], luaMa: [255, 170, 40], tre: [20, 200, 60], cay: [10, 60, 20], lim: [90, 10, 60], da: [90, 90, 90], dong: [230, 110, 40], sat: [170, 40, 40] }
export function draw(land: Land, wilds: Wild[]) {
  const p = new Pic(256 * K, 256 * K)
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) {
    const x = (i + 0.5) / K - HALF, z = (j + 0.5) / K - HALF, y = land.y(x, z), lit = 1 + (land.y(x - 0.8, z - 0.8) - land.y(x + 0.8, z + 0.8)) * -0.5
    let c = TINT[land.biomeAt(x, z)].map(v => v * Math.max(0.45, Math.min(1.4, lit)) * (0.92 + y * 0.02))
    if (y < 0) { const k = Math.min(1, 0.35 - y * 0.25); c = c.map((v, q) => v * (1 - k) + [32, 78, 108][q] * k) }
    if (y > WADE && !land.open(x, z)) c = c.map(v => v * 0.6)
    const f = y / 1; if (y > 0 && Math.abs(f - Math.round(f)) < land.slope(x, z) * 0.12) c = c.map(v => v * 0.86)
    p.set(i, j, c)
  }
  for (const w of wilds) p.disc(px(w.x), px(w.z), NODE[w.kind].solid ? 2 + NODE[w.kind].solid * 2.2 : 2.4, DOT[w.kind])
  for (const c of land.camps) { p.disc(px(c.x), px(c.z), 9, [255, 255, 255]); p.disc(px(c.x), px(c.z), 7, [150, 30, 30]) }
  for (const g of land.gates) { p.disc(px(g.x), px(g.z), 12, [0, 0, 0]); p.disc(px(g.x), px(g.z), 9, g.boats ? [60, 160, 255] : [255, 80, 220]); p.line(px(g.x), px(g.z), px(g.x + Math.sin(g.yaw) * 10), px(g.z + Math.cos(g.yaw) * 10), [0, 0, 0]) }
  for (const r of [26, 40]) for (let a = 0; a < 720; a++) p.set(px(Math.cos(a / 114.6) * r), px(Math.sin(a / 114.6) * r), [255, 255, 255], 0.5)
  p.disc(px(0), px(0), 8, [255, 230, 120])
  return p
}

// ------------------------------------------------------------------ checks
let bad = 0
const ok = (good: boolean, what: string) => { if (!good) { bad++; console.log(' FAIL ', what) } return good }

function checkLand(seed: number) {
  const t0 = performance.now(), { land, wilds } = makeLand(seed), ms = performance.now() - t0, again = makeLand(seed)
  ok(again.land.h.every((v, i) => v === land.h[i]) && JSON.stringify(again.wilds) === JSON.stringify(wilds) && JSON.stringify(again.land.camps) === JSON.stringify(land.camps), `${seed}: not the same twice`)
  // on foot from the heart
  const free = new Uint8Array(N * N), seen = new Uint8Array(N * N), mid = (c: number) => (c + 0.5) * CELL - HALF, q = [(N / 2) * N + N / 2]
  for (let i = 0; i < N * N; i++) free[i] = land.open(mid(i % N), mid((i / N) | 0)) ? 1 : 0
  seen[q[0]] = 1
  for (let c = q.pop(); c !== undefined; c = q.pop()) for (const n of [c - 1, c + 1, c - N, c + N]) if (n >= 0 && n < N * N && free[n] && !seen[n]) { seen[n] = 1; q.push(n) }
  let dry = 0, cut = 0, cliff = 0, steep = 0, plain = 0, lo = 9, hi = -9, worst = 0
  const count: Record<string, number> = {}
  for (let i = 0; i < N * N; i++) {
    const x = mid(i % N), z = mid((i / N) | 0), y = land.y(x, z), b = BIOMES[land.biome[i]]; count[b] = (count[b] ?? 0) + 1
    lo = Math.min(lo, y); hi = Math.max(hi, y)
    if (y > 0) { dry++; if (free[i] && !seen[i]) cut++; if (!free[i]) cliff++; if (b !== 'doi') { plain++; const s = land.slope(x, z); worst = Math.max(worst, s); if (s > 0.35) steep++ } }
  }
  ok(cut / dry < 0.012, `${seed}: ${cut} of ${dry} dry cells cannot be reached`); ok(steep / plain < 0.03, `${seed}: ${steep} of ${plain} cells of plain are steep`)
  ok(lo >= -4.01 && hi < 14.5, `${seed}: heights ${lo.toFixed(1)}..${hi.toFixed(1)}`)
  // the edge of the world is water
  let rim = -9; for (let k = 0; k <= N; k++) for (const i of [k, N * (N + 1) + k, k * (N + 1), k * (N + 1) + N]) rim = Math.max(rim, land.h[i])
  ok(rim < 0.9, `${seed}: high land at the edge of the square, ${rim.toFixed(2)}`)
  let a = 9, b = -9; for (let z = -34; z <= 34; z += 2) for (let x = -34; x <= 34; x += 2) if (Math.hypot(x, z) < 34) { a = Math.min(a, land.y(x, z)); b = Math.max(b, land.y(x, z)); ok(land.slope(x, z) < 0.1, `${seed}: the plateau is not level at ${x},${z}: ${land.slope(x, z).toFixed(2)}`) }
  ok(a > 1.35 && b < 2.25, `${seed}: plateau ${a.toFixed(2)}..${b.toFixed(2)}`)
  const within = (k: NodeKind, r: number) => wilds.filter(w => w.kind === k && Math.hypot(w.x, w.z) < r).length, n = (k: NodeKind) => wilds.filter(w => w.kind === k).length
  for (const [k, r, m] of [['canh', 26, 12], ['cuoi', 26, 12], ['tranh', 26, 12], ['tre', 40, 12], ['cay', 40, 14], ['da', 40, 6]] as const) ok(within(k, r) >= m, `${seed}: only ${within(k, r)} ${k} within ${r}`)
  ok(within('dong', 55) === 0 && within('sat', 75) === 0 && within('lim', 75) === 0, `${seed}: ore too near`); ok(n('dong') >= 20 && n('sat') >= 14 && n('lim') >= 20 && within('dong', 75) >= 5, `${seed}: ore ${n('dong')} ${n('sat')} lim ${n('lim')}, near copper ${within('dong', 75)}`)
  ok(wilds.length >= 700 && wilds.length <= 900, `${seed}: ${wilds.length} wilds`)
  wilds.forEach((w, i) => {
    ok(w.id === i && Math.hypot(w.x, w.z) >= 9 && land.y(w.x, w.z) > 0 && land.slope(w.x, w.z) < 0.45 && seen[Math.floor((w.z + HALF) / 2) * N + Math.floor((w.x + HALF) / 2)] === 1, `${seed}: ${w.kind} ${i} stands badly`)
    for (let k = 0; k < i; k++) if (Math.hypot(wilds[k].x - w.x, wilds[k].z - w.z) < 1.6) ok(false, `${seed}: ${w.kind} and ${wilds[k].kind} overlap`)
  })
  let near = 99
  for (const c of land.camps) {
    ok(land.open(c.x, c.z) && land.y(c.x, c.z) > 0.4 && land.slope(c.x, c.z) < 0.3 && seen[Math.floor((c.z + HALF) / 2) * N + Math.floor((c.x + HALF) / 2)] === 1, `${seed}: camp of ${c.hero}`)
    for (const o of [...land.camps, ...land.gates]) if (o !== c) near = Math.min(near, Math.hypot(o.x - c.x, o.z - c.z))
  }
  for (const c of land.camps) { const r = Math.hypot(c.x, c.z), [a, b] = [[38, 55], [60, 85], [90, 115]][HERO[c.hero].far]; ok(r >= a && r <= b, `${seed}: ${c.hero} at ${r.toFixed(0)}`) }
  ok(new Set(land.camps.map(c => c.hero)).size === 20 && near > 13, `${seed}: camps ${near.toFixed(1)} apart`)
  for (const g of land.gates) { const r = Math.hypot(g.x, g.z), out = land.y(g.x - Math.sin(g.yaw) * 9, g.z - Math.cos(g.yaw) * 9), inn = land.y(g.x + Math.sin(g.yaw) * 9, g.z + Math.cos(g.yaw) * 9); ok(r >= 85 && r <= 115 && land.open(g.x, g.z) && inn > 0.3 && (g.boats ? out < -0.7 && land.y(g.x, g.z) < 0.7 : out > 0.3), `${seed}: ${g.name} r ${r.toFixed(0)} y ${land.y(g.x, g.z).toFixed(2)} out ${out.toFixed(2)} in ${inn.toFixed(2)}`) }
  console.log(`seed ${seed}: ${ms.toFixed(0)} ms, heights ${lo.toFixed(1)}..${hi.toFixed(1)}, ${cut}/${dry} cut off, ${cliff} cliff, steep ${steep}/${plain} (${worst.toFixed(2)}), plateau ${a.toFixed(2)}..${b.toFixed(2)}, ${wilds.length} wilds, camps ${near.toFixed(1)} apart, rim ${rim.toFixed(1)}`)
  if (seed < 4) console.log('    camps:', land.camps.map(c => c.hero + ' ' + land.biomeAt(c.x, c.z)).join(', '))
  console.log('   ', Object.entries(count).map(([k, v]) => k + ' ' + Math.round((v / N / N) * 100) + '%').join('  '), ' | ', (Object.keys(NODE) as NodeKind[]).map(k => k + ' ' + n(k)).join('  '))
  return { land, wilds }
}


// ------------------------------------------------------------------ the ways
/** as much of a world as the grid looks at */
function mock(seed: number) {
  const { land, wilds } = makeLand(seed), works: Work[] = []
  const w = alone({ land, s: { wilds, works, mates: [], lairs: [], foes: { n: 0 }, self: { x: 0, z: 60, down: 0 } } } as unknown as World), grid = makeGrid(w)
  let id = 100
  const build = (kind: WorkKind, x: number, z: number, level: Level = 1, turn: 0 | 1 = 0) => {
    const c = grid.cover(kind, x, z, turn), b: Work = { id: id++, kind, level, x: c.x, z: c.z, turn, hp: WORK[kind].hp[level - 1], maxHp: WORK[kind].hp[level - 1], aim: 0, sinceShot: 9, age: 9, hurtT: 9, ruined: false, t: 0 }
    works.push(b); grid.put(b); return b
  }
  return { w, land, wilds, grid, build, works }
}
type Mock = ReturnType<typeof mock>
const o = { x: 0, z: 0, prey: -1 }
/** a square ring of walls, half side r (odd number of cells), leaving out what `skip` says */
const ring = (m: Mock, r: number, level: Level, skip: (x: number, z: number) => boolean = () => false) => { for (let a = -r; a <= r; a += CELL) for (const [x, z] of [[a, -r], [a, r], [-r, a], [r, a]]) if (m.grid.at[m.grid.cz(z) * N + m.grid.cx(x)] < 0 && !skip(x, z)) m.build('luy', x, z, level) }
/** one man walks the field until he meets something to break or the heart; the way he took */
function march(m: Mock, x: number, z: number, most = 5000) {
  const way = [[x, z]]; let len = 0
  for (let k = 0; k < most; k++) { m.grid.flow(x, z, o); if (o.prey >= 0 || (!o.x && !o.z)) return { way, len, prey: o.prey, x, z }; x += o.x * 0.1; z += o.z * 0.1; len += 0.1; if (k % 5 === 0) way.push([x, z]) }
  return { way, len, prey: -2, x, z }
}
const kindOf = (m: Mock, id: number) => m.works.find(b => b.id === id)?.kind ?? 'nothing'

function checkWays(seed: number, picture: boolean) {
  const m = mock(seed), { grid, land } = m
  const heart = m.build('loi', 0, 0); grid.settle()
  ok(heart.x === 0 && heart.z === 0, 'the heart is not at 0,0')
  const p = picture ? draw(land, m.wilds) : null, show = (q: Pic | null, way: number[][], c: number[]) => { if (q) for (let i = 1; i < way.length; i++) q.line(px(way[i - 1][0]), px(way[i - 1][1]), px(way[i][0]), px(way[i][1]), c, 0.9) }
  // from every gate and from everywhere on land the heart is found
  for (const g of land.gates) for (let k = -4; k <= 4; k++) { const r = march(m, g.x + Math.cos(g.yaw) * k * 1.6, g.z - Math.sin(g.yaw) * k * 1.6); ok(r.prey === heart.id, `${seed}: from ${g.name} to ${kindOf(m, r.prey)} at ${r.x.toFixed(0)},${r.z.toFixed(0)}`); show(p, r.way, [255, 40, 40]) }
  let lost = 0, wet = 0; for (let k = 0; k < 500; k++) { const x = ((k * 73) % 230) - 115, z = ((k * 151) % 230) - 115; if (!land.open(x, z) || !(grid.toll(x, z) < 400)) continue; const r = march(m, x, z); if (r.prey !== heart.id) lost++; if (land.y(x, z) > 0.3) for (const q of r.way) if (land.y(q[0], q[1]) < WADE - 0.3) { wet++; break } }
  ok(!lost, `${seed}: ${lost} lost their way`); ok(!wet, `${seed}: ${wet} went through deep water`)
  p?.save(OUT + 'ways-' + seed + '.png')

  // a closed ring of mixed walls: the weakest side is attacked, wherever they come from
  const R = 23, far = land.gates.map(g => [g.x, g.z])
  ring(m, R, 3, x => x === -R); ring(m, R, 1); grid.settle()
  for (const [x, z] of far) { const r = march(m, x, z), b = m.works.find(b => b.id === r.prey); ok(b?.kind === 'luy' && b.level === 1, `${seed}: sealed ring attacked at ${b?.kind} ${b?.level}`) }
  // battered down to nothing at one place, that is where they go
  const weak = m.works.find(b => b.kind === 'luy' && b.x === R && b.z === 5)!; weak.hp = 20
  for (let k = 0; k < 40; k++) grid.step(1 / 30)
  { const r = march(m, land.gates[0].x, land.gates[0].z); ok(r.prey === weak.id, `${seed}: the battered wall is not chosen but ${kindOf(m, r.prey)} at ${r.x.toFixed(0)},${r.z.toFixed(0)}`) }
  // it falls: straight through the hole
  grid.clear(weak); weak.ruined = true; for (let k = 0; k < 20; k++) grid.step(1 / 30)
  for (const [x, z] of far.slice(0, 1)) ok(march(m, x, z).prey === heart.id, `${seed}: the breach is not used`)

  // a ring with a gap in the south: how do they come from the north, wall by wall
  const said: string[] = []
  for (const lv of [1, 2, 3] as Level[]) {
    const q = mock(seed); q.build('loi', 0, 0); ring(q, R, lv, (x, z) => z === R && x > -2 && x < 4); q.grid.settle()
    said.push(q.land.gates.map(g => { const r = march(q, g.x, g.z); return g.name + ' ' + (kindOf(q, r.prey) === 'loi' ? 'gap' : 'breaks') }).join(', '))
    if (lv === 2) { const d = picture ? draw(q.land, []) : null; for (const b of q.works) d?.disc(px(b.x), px(b.z), 3, [60, 30, 10]); for (const g of q.land.gates) for (let k = -4; k <= 4; k++) show(d, march(q, g.x + Math.cos(g.yaw) * k * 1.6, g.z - Math.sin(g.yaw) * k * 1.6).way, [255, 40, 40]); d?.save(OUT + 'gap-' + seed + '.png'); ok(!said[1].includes('breaks'), `${seed}: gap in rammed earth: ${said[1]}`) }
    // the gap closed with a gate
    const g = q.build('cong', 0, R, lv); q.grid.settle()
    const north = march(q, q.land.gates[3].x, q.land.gates[3].z), south = march(q, q.land.gates[2].x, q.land.gates[2].z)
    ok(south.prey === g.id, `${seed}: level ${lv}, from the south to ${kindOf(q, south.prey)} and not to the gate`); said.push(`gate shut: from the north ${kindOf(q, north.prey)}`)
  }
  if (picture) console.log('    gap in the south, by level of the walls:', said.join(' | '))
}

function checkWalk(seed: number) {
  const m = mock(seed), { grid, land } = m, inside = (x: number, z: number, r: number) => { for (const b of m.works) { if (WORK[b.kind].flat || b.kind === 'cong' || b.kind === 'loi') continue; const t = b.turn % 2, hx = WORK[b.kind][t ? 'd' : 'w'], hz = WORK[b.kind][t ? 'w' : 'd']; if (Math.hypot(Math.max(0, Math.abs(x - b.x) - hx), Math.max(0, Math.abs(z - b.z) - hz)) < r - 0.02) return b } return null }
  m.build('loi', 0, 0, 2); ring(m, 17, 2, (x, z) => z === 17 && x > -2 && x < 4); m.build('cong', 0, 17); m.build('choiNo', 10, 10); m.build('choiNo', -8, 10); m.build('kho', 10, -8, 1, 1); grid.settle()
  const p = { x: 0, z: 9 }, go = (x: number, z: number, dx: number, dz: number, n: number, v: number, r = 0.5) => { p.x = x; p.z = z; let hit = 0; for (let k = 0; k < n; k++) { grid.walk(p, (dx * v) / 30, (dz * v) / 30, r); if (inside(p.x, p.z, r)) hit++ } ok(!hit, `${seed}: in a wall ${hit} times from ${x},${z}`); return p }
  // at a wall at 20 a second, straight and slanting: neither through nor stuck
  for (const v of [6.4, 20, 40]) for (let a = 0; a < 64; a++) { const c = Math.cos(a * 0.0982), s = Math.sin(a * 0.0982); go(0, 9, c, s, 60, v); const gate = p.z > 15.9; ok(gate || (Math.abs(p.x) < 15.6 && Math.abs(p.z) < 15.6), `${seed}: tunnelled to ${p.x.toFixed(1)},${p.z.toFixed(1)}`) }
  go(-14, -14.5, 0.7, -0.7, 40, 6.4); ok(p.x > -14 + 5.5, `${seed}: does not slide along a wall, ${p.x.toFixed(2)}`)
  go(12, -13, 1, -1, 30, 6.4); ok(p.x > 15 && p.z < -15, `${seed}: corner ${p.x.toFixed(2)},${p.z.toFixed(2)}`); const cx = p.x; go(p.x, p.z, -1, 0.2, 20, 6.4); ok(p.x < cx - 3, `${seed}: stuck in the corner`)
  go(0, 9, 0, 1, 60, 6.4); ok(p.z > 20, `${seed}: the gate is shut for friends, ${p.z.toFixed(1)}`)
  // into the river, along the shore, never drowned
  let drowned = 0, still = 0, n = 0
  for (let a = 0; a < 200; a++) { const c = Math.cos(a * 0.0314), s = Math.sin(a * 0.0314); p.x = c * 26; p.z = s * 26; if (grid.at[grid.cz(p.z) * N + grid.cx(p.x)] >= 0) continue; let slow = 0; for (let k = 0; k < 600; k++) { const x = p.x, z = p.z; grid.walk(p, (c * 6.4) / 30, (s * 6.4) / 30, 0.5); if (!land.open(p.x, p.z)) drowned++; if (Math.hypot(p.x - x, p.z - z) < 0.02) slow++ } n++; if (Math.hypot(p.x, p.z) < 45 && slow > 300) still++ }
  ok(!drowned, `${seed}: ${drowned} steps in deep water or on a cliff`); ok(still < 4, `${seed}: ${still} of ${n} straight walks end among the trees`)
  // a house goes up on somebody
  m.build('choiNo', 30, 0); p.x = 30.4; p.z = 0.7; for (let k = 0; k < 20; k++) grid.walk(p, 0, 0, 0.5); ok(!inside(p.x, p.z, 0.4), `${seed}: walled in`)
  // seen from inside
  ok(grid.clearWay(0, 9, 0, 14) && !grid.clearWay(0, 9, 0, 30) && !grid.clearWay(6, 14, 6, 30) && grid.clearWay(4, 5, 10, 10), `${seed}: clearWay`)
  // where one may build
  const free = mock(seed), f = free.grid
  ok(f.fits('loi', 0, 0, 0) && !f.fits('loi', 9, 0, 0) && f.fits('choiNo', 12, 3, 0) && f.fits('luy', 14, 3, 0), `${seed}: fits on the plateau`); free.build('loi', 0, 0)
  ok(!f.fits('luy', 5, 1, 0) && f.fits('luy', 7, 1, 0) && !f.fits('choiNo', 7, 0, 0) && f.fits('choiNo', 8, 0, 0), `${seed}: fits beside the heart`)
  ok(!f.fits('luy', free.land.gates[0].x, free.land.gates[0].z, 0) && !f.fits('luy', 200, 0, 0), `${seed}: fits at a landing or outside`)
  for (const n of free.wilds) if (NODE[n.kind].solid && f.fits('luy', n.x, n.z, 0)) { ok(false, `${seed}: fits on a ${n.kind}`); break }
  const e = f.cover('cho', 10.2, 20.7, 1); ok(e.cells.length === 12 && e.x === 11 && e.z === 20, `${seed}: cover ${e.x},${e.z}`); const g = f.cover('khach', 10.2, 20.7, 0); ok(g.x === 10 && g.z === 21, `${seed}: cover ${g.x},${g.z}`)
  let yes = 0, all = 0; for (let z = -33; z <= 33; z += 2) for (let x = -33; x <= 33; x += 2) if (Math.hypot(x, z) < 34 && Math.hypot(x, z) > 9) { all++; if (f.fits('choiNo', x, z, 0)) yes++ }
  ok(yes / all > 0.6, `${seed}: only ${Math.round((yes / all) * 100)}% of the plateau takes a tower`)
  return Math.round((yes / all) * 100)
}

function clock() {
  const m = mock(3), { grid, land } = m; m.build('loi', 0, 0); ring(m, 23, 2)
  const line = (a: number[]) => { a.sort((x, y) => x - y); return `middle ${a[a.length >> 1].toFixed(2)}, worst ${a[a.length - 1].toFixed(2)} ms` }
  const steps: number[] = []; let n = 0
  for (let k = 0; k < 400; k++) { if (k % 20 === 0) { const b = m.works[5 + (k / 20) % 30]; grid.clear(b); grid.put(b); n++ } const t = performance.now(); grid.step(1 / 30); const d = performance.now() - t; if (d > 0.02) steps.push(d) }
  const t = performance.now(); grid.settle(); const whole: number[] = []; for (let k = 0; k < 12; k++) { m.build('chong', 41 + k * 2, 3); const q = performance.now(); grid.settle(); whole.push(performance.now() - q) }
  const xs = new Float32Array(2400), zs = new Float32Array(2400); for (let i = 0; i < 2400; i++) { const g = land.gates[i % 4], a = i * 2.4, r = Math.sqrt(i) * 0.5; xs[i] = g.x * (1 - (i % 60) / 80) + Math.cos(a) * r * 0.4; zs[i] = g.z * (1 - (i % 60) / 80) + Math.sin(a) * r * 0.4 }
  const fl: number[] = []; let sum = 0; for (let k = 0; k < 60; k++) { const q = performance.now(); for (let i = 0; i < 2400; i++) { grid.flow(xs[i], zs[i], o); sum += o.x } fl.push(performance.now() - q) }
  const wl: number[] = [], p = { x: 0, z: 0 }; for (let k = 0; k < 40; k++) { const q = performance.now(); for (let i = 0; i < 300; i++) { p.x = xs[i * 8]; p.z = zs[i * 8]; grid.walk(p, 0.1, 0.15, 0.5) } wl.push(performance.now() - q) }
  const ft: number[] = []; for (let k = 0; k < 40; k++) { const q = performance.now(); for (let i = 0; i < 100; i++) grid.fits('choiNo', -30 + (i % 10) * 6, -30 + i * 0.6, 0); ft.push(performance.now() - q) }
  const whole_ = line(whole)
  console.log(`the field: ${n} times anew in ${steps.length} slices, each ${line(steps)}; in one go ${whole_}\n2400 x flow: ${line(fl)}\n300 x walk: ${line(wl)}\n100 x fits: ${line(ft)}${sum > 1e9 ? t : ''}`)
}

const only = process.argv[2] === 'map' ? process.argv.slice(3).map(Number) : null
const from = process.argv[2] === 'from' ? +process.argv[3] : 0
const seeds = only ?? (from ? Array.from({ length: +(process.argv[4] ?? 10) }, (_, i) => from + i) : [1, 2, 3, 4, 5, 77, 1234, 987654])
for (const s of seeds) { const { land, wilds } = checkLand(s); if (only || s < 4) draw(land, wilds).save(OUT + s + '.png') }
if (!only) { for (const s of seeds) { checkWays(s, s < 4); console.log(`seed ${s}: ways and walks looked at, a tower can stand on ${checkWalk(s)}% of the plateau`) } clock() }
console.log(bad ? `${bad} faults` : 'all good')
process.exitCode = bad ? 1 : 0
