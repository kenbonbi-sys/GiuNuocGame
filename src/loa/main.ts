import '../fonts.css'
import { Game } from './game.ts'
import { screenPeriod } from '../game/pace.ts'

const boot = document.getElementById('boot')!, say = document.getElementById('boot-text')!
const paint = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)))

async function open() {
  await paint()
  // the damage numbers and the logo are drawn with these
  const fonts = ['700 32px "Phudu Variable"', '400 16px "Be Vietnam Pro"', '700 16px "Be Vietnam Pro"'].map(f => document.fonts.load(f, 'Loa Thành'))
  const [period] = await Promise.all([screenPeriod(), Promise.race([Promise.allSettled(fonts), new Promise(r => setTimeout(r, 2500))])])
  say.textContent = 'Đang đắp lũy…'
  await paint()
  const game = new Game(document.getElementById('c') as HTMLCanvasElement, document.getElementById('ui')!)
  let last = performance.now()
  // now and then a breath, so that the citadel on the waiting page keeps turning
  await game.ready(async () => { if (performance.now() - last > 60) { await paint(); last = performance.now() } }, period)
  game.frame(0.016)
  await paint()
  game.run()
  boot.classList.add('done')
  setTimeout(() => boot.remove(), 800)
  Object.assign(globalThis, { loa: game, __ready: true })
}

open().catch(err => {
  console.error(err)
  const gl = document.createElement('canvas').getContext('webgl2')
  say.textContent = gl
    ? 'Game không mở được. Tải lại trang thử xem.'
    : 'Trình duyệt này chưa bật đồ họa 3D (WebGL 2). Mở bằng Chrome, Edge, Safari hoặc Firefox bản mới rồi thử lại.'
})
