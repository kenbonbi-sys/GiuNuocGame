/**
 * The builder in geo.ts gives every triangle three corners of its own. Here corners that are the same in every respect
 * become one, and for the shadow map, which only asks where things are, a second and much smaller edition is made.
 */
import * as THREE from 'three'

type Name = 'position' | 'normal' | 'aPal' | 'aAnim' | 'aLine'

/** For every corner the first one equal to it in all of `names`, numbered without gaps. */
function same(geo: THREE.BufferGeometry, names: Name[]) {
  const n = geo.attributes.position.count, cols = names.map(k => geo.attributes[k]), width = cols.reduce((a, c) => a + c.itemSize, 0)
  const rows = new Float32Array(n * width), bits = new Int32Array(rows.buffer)
  let o = 0
  for (const c of cols) { const a = c.array, k = c.itemSize; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) rows[i * width + o + j] = Math.round(a[i * k + j] * 8192) / 8192 + 0; o += k }
  let size = 64; while (size < n * 2) size *= 2
  const slot = new Int32Array(size).fill(-1), to = new Uint32Array(n), first: number[] = []
  for (let i = 0; i < n; i++) {
    let h = 17
    for (let j = 0; j < width; j++) h = Math.imul(h ^ bits[i * width + j], 0x5bd1e995) ^ (h >>> 15)
    for (h = (h ^ (h >>> 13)) & (size - 1); ; h = (h + 1) & (size - 1)) {
      const s = slot[h]
      if (s < 0) { slot[h] = first.length; to[i] = first.length; first.push(i); break }
      const q = first[s]; let eq = true
      for (let j = 0; j < width && eq; j++) eq = bits[q * width + j] === bits[i * width + j]
      if (eq) { to[i] = s; break }
    }
  }
  return { to, first }
}

function pick(src: THREE.BufferAttribute, first: number[], small?: (v: number) => number) {
  const k = src.itemSize, a = src.array, out = small ? new Int16Array(first.length * 4) : new Float32Array(first.length * k), w = small ? 4 : k
  first.forEach((i, o) => { for (let j = 0; j < k; j++) out[o * w + j] = small ? small(a[i * k + j]) : a[i * k + j] })
  return small ? new THREE.BufferAttribute(out, 4, true) : new THREE.BufferAttribute(out, k)
}

function made(geo: THREE.BufferGeometry, names: Name[], keep: Name[]) {
  const { to, first } = same(geo, names), g = new THREE.BufferGeometry(), idx: number[] = []
  for (const k of keep) g.setAttribute(k, pick(geo.attributes[k] as THREE.BufferAttribute, first, k === 'normal' ? v => Math.round(Math.max(-1, Math.min(1, v)) * 32767) : undefined))
  for (let i = 0; i < to.length; i += 3) if (to[i] !== to[i + 1] && to[i + 1] !== to[i + 2] && to[i] !== to[i + 2]) idx.push(to[i], to[i + 1], to[i + 2])
  g.setIndex(first.length > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1))
  return g
}

/** The shape for the picture and the shape for its shadow. Only for shapes that nobody bends afterwards. */
export function weld(geo: THREE.BufferGeometry) {
  if (geo.index) return { body: geo, shade: geo }
  const sways = (geo.attributes.aAnim.array as Float32Array).some(v => v !== 0)
  const move: Name[] = sways ? ['aAnim'] : []
  return { body: made(geo, ['position', 'normal', 'aPal', 'aLine', ...move], ['position', 'normal', 'aPal', 'aLine', ...move]), shade: made(geo, ['position', ...move], ['position', ...move]) }
}
