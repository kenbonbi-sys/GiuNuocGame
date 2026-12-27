import '../fonts.css'
import { Game } from './game.ts'
import { screenPeriod } from '../game/pace.ts'
import wide from './ui/canh-rong.webp'
import tall from './ui/canh-doc.webp'

const boot = document.getElementById('boot')!, say = document.getElementById('boot-text')!
const paint = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)))

async function open() {
  await paint()
  // the damage numbers and the logo are drawn with these
  const fonts = ['700 32px "Phudu Variable"', '400 16px "Be Vietnam Pro"', '700 16px "Be Vietnam Pro"'].map(f => document.fonts.load(f, 'Loa Thành'))
  const [period] = await Promise.all([screenPeriod(), Promise.race([Promise.allSettled(fonts), new Promise(r => setTimeout(r, 2500))])])
  performance.mark('phong chu')
  say.textContent = 'Đang đắp lũy…'
  await paint()
  const game = new Game(document.getElementById('c') as HTMLCanvasElement, document.getElementById('ui')!)
  // a still picture of the same citadel stands in for it, and the buttons answer already
  const still = document.createElement('div')
  still.id = 'canh'; still.style.backgroundImage = `url(${innerWidth < innerHeight ? tall : wide})`
  document.getElementById('c')!.after(still)
  await paint()
  game.waits = () => { say.textContent = 'Đang vào thành…'; boot.classList.remove('done') }
  game.run()
  boot.classList.add('done')
  performance.mark('man dau')
  await paint()
  let last = performance.now()
  await game.ready(async () => { if (performance.now() - last > 30) { await paint(); last = performance.now() } }, period)
  boot.classList.add('done')
  still.classList.add('done')
  performance.mark('xong')
  setTimeout(() => { boot.remove(); still.remove() }, 900)
  Object.assign(globalThis, { loa: game, __ready: true })
}

open().catch(err => {
  console.error(err)
  const gl = document.createElement('canvas').getContext('webgl2')
  say.textContent = gl
    ? 'Game không mở được. Tải lại trang thử xem.'
    : 'Trình duyệt này chưa bật đồ họa 3D (WebGL 2). Mở bằng Chrome, Edge, Safari hoặc Firefox bản mới rồi thử lại.'
})
