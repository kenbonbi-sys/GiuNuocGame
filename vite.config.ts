import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// dev: no HMR, so a page being tested never reloads under a running screenshot.
// build: one file that plays from a disk, music and all (dist/). --mode web: the same page with the music beside it, so it opens sooner (dist-web/).
export default defineConfig(({ command, mode }) => {
  const web = mode === 'web'
  return {
    base: './',
    server: { port: 3000, strictPort: true, hmr: false },
    build: {
      target: 'es2022',
      outDir: web ? 'dist-web' : 'dist',
      assetsInlineLimit: web ? (file: string) => !file.endsWith('.mp3') : 100_000_000,
      assetsDir: 'nhac',
      chunkSizeWarningLimit: 20000,
      cssCodeSplit: false,
      // plain names, so that a new version replaces the old files; the script is written into the page, so it counts paths from there
      rollupOptions: web ? { output: { entryFileNames: '[name].js', assetFileNames: 'nhac/[name][extname]' } } : {},
    },
    plugins: command === 'build' ? [viteSingleFile(web ? { useRecommendedBuildConfig: false } : undefined)] : [],
  }
})
