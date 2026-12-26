// Packs the whole website into dist-site/, as Vercel does on every push: the page where a game is chosen (/), Giữ Nước (/giu-nuoc.html), Loa Thành (/loa.html).
//   node tools/site.mjs
import { build } from 'vite'
import { cpSync, mkdirSync, renameSync, rmSync } from 'node:fs'

// tells both games that there is a page to go back to
process.env.VITE_HOME = '1'
const out = 'dist-site', part = m => `${out}/_${m}`
rmSync(out, { recursive: true, force: true }); mkdirSync(out)
for (const mode of ['web', 'loa-web', 'home']) await build({ mode, logLevel: 'warn', build: { outDir: part(mode), emptyOutDir: true } })
renameSync(`${part('web')}/index.html`, `${part('web')}/giu-nuoc.html`)
renameSync(`${part('home')}/home.html`, `${part('home')}/index.html`)
for (const mode of ['web', 'loa-web', 'home']) { cpSync(part(mode), out, { recursive: true }); rmSync(part(mode), { recursive: true }) }
console.log('dist-site: / , /giu-nuoc.html , /loa.html')
