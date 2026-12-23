import type * as THREE from 'three'
import { lab } from './kit.ts'
import * as W from '../src/models/world.ts'
import type { BuildKind, Res } from '../src/core/types.ts'

const L = lab()
let shown: THREE.Object3D[] = []
const clear = () => { for (const m of shown) L.stage.scene.remove(m); shown = []; L.onFrame.length = 0 }
const put = (geo: THREE.BufferGeometry, x: number, z: number, yaw = 0, o: { y?: number; scale?: number; speed?: number } = {}) => {
  const m = L.put(geo, [[x, o.y ?? L.ground(x, z), z]], { yaw, scale: o.scale, speed: o.speed })
  shown.push(m)
  return m
}
const house = (kind: BuildKind, level: 1 | 2 | 3, x: number, z: number, yaw = 0, aim = 0) => {
  const b = W.buildingModel(kind, level), y = 6.5, s = Math.sin(yaw), c = Math.cos(yaw)
  put(b.base, x, z, yaw, { y })
  if (b.head) { const [px, py, pz] = b.head.pivot; put(b.head.geo, x + px * c + pz * s, z - px * s + pz * c, yaw + aim, { y: y + py }) }
  return b
}

const DINH_Z = -4.85
function heart() {
  const d = W.trongDong(), h = W.dinhLang(), y = L.ground(0, 0)
  put(d.stand, 0, 0); put(d.drum.geo, 0, 0, 0, { y: y + d.drum.pivot[1] }); put(h.geo, 0, DINH_Z)
}
const count = (g: THREE.BufferGeometry) => g.attributes.position.count / 3

const api = {
  /** drum and communal house alone on the plaza */
  heart() { clear(); heart() },
  /** three variants and the stump of every resource */
  nodes() { clear(); (['tre', 'da', 'dong'] as const).forEach((k, j) => { for (const v of [0, 1, 2] as const) put(W.nodeModel(k, v), (v - 1.5) * 3.2, (j - 1) * 4.2, v); put(W.nodeStump(k), 4.8, (j - 1) * 4.2) }) },
  sizes() { const d = W.trongDong(); return { stand: count(d.stand), drum: count(d.drum.geo), dinh: count(W.dinhLang().geo), nodes: (['tre', 'da', 'dong'] as const).map(k => [k, ...[0, 1, 2].map(v => count(W.nodeModel(k, v as 0))), count(W.nodeStump(k))]) } },
  /** three levels side by side on the plaza */
  row(kind: BuildKind, yaw = 0, aim = 0) { clear(); ([1, 2, 3] as const).forEach(l => house(kind, l, (l - 2) * 5.6, 0, yaw, aim)) },
  /** one building seen from four sides */
  turn(kind: BuildKind, l: 1 | 2 | 3) { clear(); [0, 1, 2, 3].forEach(i => house(kind, l, (i - 1.5) * 5.2, 0, i * Math.PI / 2 + 0.3)) },
  tris(kind: BuildKind) { return ([1, 2, 3] as const).map(l => { const b = W.buildingModel(kind, l); return b.base.attributes.position.count / 3 + (b.head ? b.head.geo.attributes.position.count / 3 : 0) }) },
}
const more = {
  /** one thing seen from `n` sides, in a row; speed drives the limbs */
  spin(geo: THREE.BufferGeometry, n = 4, gap = 3, speed = 0) { clear(); for (let i = 0; i < n; i++) put(geo.clone(), (i - (n - 1) / 2) * gap, 0, i * Math.PI * 2 / n + 0.4, { speed }) },
  trees() { clear(); (['cau', 'chuoi', 'gao', 'da', 'cayNeu'] as const).forEach((k, i) => put(W.decorModel(k).geo, [-9.5, -5.2, 0, 6, 10.6][i], [0, 1.5, 0, 0, 1][i], 0.5, { y: 6.5 })) },
  small() { clear(); (['chum', 'gieng', 'cayRom', 'hoaDong', 'coDai', 'lau', 'sen', 'thuyen'] as const).forEach((k, i) => put(W.decorModel(k).geo, ((i % 4) - 1.5) * 3.4, (i >> 2) * 3.6 - 1.6, 0.6, { y: 6.5 + (k === 'thuyen' ? 0.3 : 0) })) },
  herd(speed = 0) { clear(); (['trau', 'lon', 'gaTrong', 'gaMai', 'co'] as const).forEach((k, i) => { const m = W.critterModel(k), x = [-4.4, -0.8, 1.7, 3.6, 5.6][i]; for (const [z, yaw] of [[-1.9, 0.7], [1.9, Math.PI + 0.9]]) put(m.geo.clone(), x, z, yaw, { y: 6.5 + (k === 'co' ? 1.6 : 0), speed: speed ? m.pace : 0.0001 }) }) },
  folk(speed = 0, loads = true) {
    clear()
    const R: (Res | null)[] = [null, 'tre', 'da', 'dong', 'lua']
    for (const v of [0, 1, 2, 3] as const) R.forEach((r, j) => {
      const m = W.villagerModel(v), x = (j - 2) * 2.5, z = (v - 1.5) * 2.6, yaw = j === 0 ? 0 : j === 1 ? 2.6 : 0.7 * j
      put(m.geo, x, z, yaw, { y: 6.5, speed: speed ? m.pace : 0.0001 }); if (r && loads) put(W.bundleModel(r), x, z, yaw, { y: 6.5 })
    })
  },
  ruins() { clear(); (['choiNo', 'thanCo', 'chieng', 'baiCoc', 'luyTre', 'ruong', 'nhaSan', 'mieu', 'loDuc'] as const).forEach((k, i) => put(W.ruinModel(k), ((i % 5) - 2) * 5.6 + (i > 4 ? 2.8 : 0), (i > 4 ? 3.2 : -2.6), 0, { y: 6.5 })) },
  counts() {
    const o: Record<string, number> = {}
    for (const k of ['cau', 'chuoi', 'gao', 'da', 'cayNeu', 'coDai', 'hoaDong', 'lau', 'sen', 'thuyen', 'cayRom', 'gieng', 'chum'] as const) o[k] = count(W.decorModel(k).geo)
    for (const k of ['trau', 'lon', 'gaTrong', 'gaMai', 'co'] as const) o[k] = count(W.critterModel(k).geo)
    for (const v of [0, 1, 2, 3] as const) o['folk' + v] = count(W.villagerModel(v).geo)
    for (const r of ['tre', 'da', 'dong', 'lua'] as const) o['load_' + r] = count(W.bundleModel(r))
    for (const k of ['choiNo', 'thanCo', 'chieng', 'baiCoc', 'luyTre', 'ruong', 'nhaSan', 'mieu', 'loDuc'] as const) o['ruin_' + k] = count(W.ruinModel(k))
    return o
  },
  /** three kinds down, three levels across, as they stand in the game */
  levels(...kinds: BuildKind[]) { clear(); kinds.forEach((k, j) => ([1, 2, 3] as const).forEach(l => house(k, l, (l - 2) * 7.4, (j - 1) * 7.6, 0, 0))) },
  W,
}
Object.assign(L, api, more)
api.row('choiNo')
