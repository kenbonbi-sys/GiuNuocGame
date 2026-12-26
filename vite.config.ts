import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// dev: no HMR, so a page being tested never reloads under a running screenshot.
// build: one file that plays from a disk, music and all (dist/). --mode web: the same page with the music beside it, so it opens sooner (dist-web/).
// Loa Thành is a page of its own, loa.html: --mode loa makes one file (dist-loa/), --mode loa-web the one with the music beside it (dist-loa-web/).
// The website, with home.html to choose between the two, is put together by tools/site.mjs.
export default defineConfig(({ command, mode }) => {
  const loa = mode === 'loa' || mode === 'loa-web', web = mode === 'web' || mode === 'loa-web'
  return {
    base: './',
    server: { port: 3000, strictPort: true, hmr: false },
    build: {
      target: 'es2022',
      outDir: (loa ? 'dist-loa' : 'dist') + (web ? '-web' : ''),
      assetsInlineLimit: web ? (file: string) => !file.endsWith('.mp3') : 100_000_000,
      assetsDir: 'nhac',
      chunkSizeWarningLimit: 20000,
      cssCodeSplit: false,
      // all of the script in one piece: a part that is loaded later would not come along into the page
      // plain names, so that a new version replaces the old files; the script is written into the page, so it counts paths from there
      rollupOptions: { ...(loa ? { input: 'loa.html' } : mode === 'home' ? { input: 'home.html' } : {}), ...(web ? { output: { codeSplitting: false, entryFileNames: '[name].js', assetFileNames: 'nhac/[name][extname]' } } : {}) },
    },
    plugins: command === 'build' ? [viteSingleFile(web ? { useRecommendedBuildConfig: false } : undefined)]
      // on the website Giữ Nước lives at /giu-nuoc.html; here it is index.html
      : [{ name: 'giu-nuoc', configureServer: s => { s.middlewares.use((q, _, next) => { if (q.url?.startsWith('/giu-nuoc.html')) q.url = q.url.replace('giu-nuoc', 'index'); next() }) } }],
  }
})
