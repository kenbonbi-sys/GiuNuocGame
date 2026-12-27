/**
 * The country as the game makes it, drawn as a map:  node tools/loa-map.ts x z half-width pixels out.ppm      half-width 0 = all of it
 */
import { makeWorld } from '../src/loa/sim/world.ts'
import { BOX } from '../src/loa/core/viet.ts'
import { writeFileSync } from 'node:fs'
const w = makeWorld({ y: () => 1.8, biomeAt: () => 'dong' }, [0.7, 2.4, -0.8, -2.4])
const [cx, cz, span, px] = process.argv.slice(2).map(Number), out = process.argv[6]
const X0 = span ? cx - span : BOX.x0, Z0 = span ? cz - span : BOX.z0, X1 = span ? cx + span : BOX.x1, Z1 = span ? cz + span : BOX.z1, st = (Z1 - Z0) / px, W = Math.floor((X1 - X0) / st), H = px
const C: Record<string, number[]> = { nuoc: [60, 100, 130], bai: [225, 205, 150], dong: [150, 180, 90], tre: [110, 170, 70], rung: [50, 110, 55], doi: [150, 135, 110], dam: [100, 140, 110] }
const buf = Buffer.alloc(W * H * 3), t0 = performance.now()
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = X0 + i * st, z = Z0 + j * st, y = w.y(x, z), c = C[w.biomeAt(x, z)], k = y < 0 ? 0.6 + 0.4 * Math.max(0, 1 + y / 4) : 0.75 + Math.min(0.6, y / 40) + (w.y(x + 1, z + 1) - y) * -0.35; for (let q = 0; q < 3; q++) buf[(j * W + i) * 3 + q] = Math.max(0, Math.min(255, c[q] * k)) }
console.log(W, H, 'pieces', w.made(), ((performance.now() - t0) / w.made()).toFixed(3), 'ms a piece')
writeFileSync(out, Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), buf]))
