/**
 * Damage counters: few, small, for blows worth reading and for every blow of the chieftain himself. What lands on one foe within half a
 * second runs up in a single number that rides over its head, jumps with every blow, and slips away
 * when the blows stop.
 */
import * as THREE from 'three'
import type { Enemy } from '../core/types.ts'
import type { Stage } from '../render/stage.ts'
import { U } from '../render/uber.ts'
import { Ring, paint } from './pool.ts'

const W = 96, H = 128
const FACE = "900 104px 'Phudu Variable', 'Phudu', 'Arial Black', sans-serif"
/** seconds without a blow that end a count, longest a count may run, how long it takes to go */
const QUIET = 0.5, LONGEST = 2.2, GO = 0.4
/** smallest sum worth ink; how many may show; how many are added up unseen */
const WORTH = 30, SHOWN = 14, COUNTS = 40, DIGITS = 4

const VERT = /* glsl */ `
in vec4 a0;   // place, last blow
in vec4 a1;   // digit, offset in digits, size, crit
in vec4 a2;   // when it goes, -, -, -
out vec2 vUv; flat out vec2 vP;
void main(){
  float go = (uTime-a2.x)/${GO};
  if(a1.z<=0. || go>=1.) GONE
  go = max(go,0.);
  vec3 R = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), Up = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y);
  float s = a1.z*(1.+.55*exp(-(uTime-a0.w)*15.))*(1.-go*go);
  vec3 p = a0.xyz+Up*go*1.1+(R*(position.x*.42+a1.y*.60)+Up*position.y*.56)*s;
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
  float d = floor(a1.x+.5);
  vUv = vec2((mod(d,5.)+position.x*.5+.5)/5., (floor(d/5.)+.5-position.y*.5)/2.);
  vP = vec2(a1.w, nightAt(a0.xz));
}
`
const FRAG = /* glsl */ `
in vec2 vUv; flat in vec2 vP;
uniform sampler2D tDigit;
void main(){
  vec4 b = texture(tDigit, vUv);
  float rim = smoothstep(.35,.65,b.g), ink = smoothstep(.35,.65,b.r);
  if(rim<.01) discard;
  vec3 day = mix(vec3(.13,.10,.08), vP.x>.5 ? vec3(.86,.25,.14) : vec3(.98,.93,.79), ink);
  vec3 night = mix(vec3(.10,.025,.015), vP.x>.5 ? vec3(1.5,.62,.22) : vec3(1.08,.86,.50), ink);
  oCol = vec4(mix(day,night,vP.y)*rim, rim);
}
`

interface Count { id: number; x: number; y: number; z: number; sum: number; born: number; last: number; crit: boolean; mine: boolean; shown: boolean }

export class Numbers {
  readonly mesh: THREE.Mesh
  private ring: Ring
  private tex: THREE.CanvasTexture
  private counts: Count[] = Array.from({ length: COUNTS }, () => ({ id: -1, x: 0, y: 0, z: 0, sum: 0, born: 0, last: 0, crit: false, mine: false, shown: false }))

  constructor(stage: Stage) {
    const c = document.createElement('canvas')
    c.width = W * 5; c.height = H * 2
    this.tex = new THREE.CanvasTexture(c)
    this.tex.flipY = false
    this.draw(c)
    // the display face may still be loading: cut the digits again once it is here
    document.fonts?.load(FACE, '0123456789').then(() => this.draw(c), () => {})
    this.ring = new Ring(new THREE.PlaneGeometry(2, 2), paint(stage, { vert: VERT, frag: FRAG, uniforms: { tDigit: { value: this.tex } } }), [SHOWN * DIGITS], 12, 20)
    this.mesh = this.ring.mesh
  }

  private draw(c: HTMLCanvasElement) {
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    g.font = FACE; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'
    g.globalCompositeOperation = 'lighter'
    for (let d = 0; d < 10; d++) {
      const x = ((d % 5) + 0.5) * W, y = Math.floor(d / 5) * H + H * 0.79
      g.lineWidth = 18; g.strokeStyle = g.fillStyle = '#0f0'
      g.strokeText(String(d), x, y); g.fillText(String(d), x, y)
      g.fillStyle = '#f00'; g.fillText(String(d), x, y)
    }
    this.tex.needsUpdate = true
  }

  /** `id` of the foe, or -1 when it is already gone: then the nearest running count takes it */
  add(id: number, x: number, y: number, z: number, dmg: number, crit: boolean, mine = false) {
    const now = U.uTime.value
    let free: Count | null = null, own: Count | null = null
    for (const c of this.counts) {
      if (c.sum <= 0) { free ??= c; continue }
      if (now - c.last > QUIET || now - c.born > LONGEST) continue
      if (id >= 0 ? c.id === id : Math.abs(c.x - x) + Math.abs(c.z - z) < 1.8) { own = c; break }
    }
    const c = own ?? free
    if (!c) return
    if (!own) { c.id = id; c.sum = 0; c.born = now; c.crit = c.mine = c.shown = false }
    c.x = x; c.y = y; c.z = z; c.sum += dmg; c.last = now; c.crit ||= crit; c.mine ||= mine
  }

  update(foes: readonly Enemy[]) {
    const now = U.uTime.value, d = this.ring.data
    let shown = 0, any = false
    for (const c of this.counts) if (c.sum > 0 && c.shown) shown++
    for (const c of this.counts) {
      if (c.sum <= 0) continue
      if (now - Math.min(c.last + QUIET, c.born + LONGEST) > GO) { c.sum = 0; c.shown = false; continue }
      if (!c.shown && (c.mine || c.sum >= WORTH) && shown < SHOWN) { c.shown = true; shown++ }
      if (c.shown && c.id >= 0) for (const e of foes) if (e.id === c.id) { c.x = e.x; c.y = e.y + e.air + (e.kind === 'thuongLuong' ? 2.4 : 0.6); c.z = e.z; break }
    }
    let k = 0
    for (const c of this.counts) {
      if (!c.shown || c.sum <= 0) continue
      any = true
      const n = Math.min(9999, Math.round(c.sum)), len = n > 999 ? 4 : n > 99 ? 3 : n > 9 ? 2 : 1, size = (c.crit ? 1.02 : c.mine ? 0.84 : 0.6) + Math.min(0.42, n / 700)
      for (let i = 0, v = n; i < DIGITS; i++, v = Math.floor(v / 10), k += 12) {
        d[k] = c.x; d[k + 1] = c.y + 3.1; /* clear of the bar */ d[k + 2] = c.z; d[k + 3] = c.last
        d[k + 4] = v % 10; d[k + 5] = (len - 1) / 2 - i; d[k + 6] = i < len ? size : 0; d[k + 7] = c.crit ? 1 : 0
        d[k + 8] = Math.min(c.last + QUIET, c.born + LONGEST)
      }
    }
    if (!any && !this.mesh.visible) return
    for (; k < d.length; k += 12) d[k + 6] = 0
    this.ring.touch(0, any)
    this.ring.flush()
  }
  clear() { this.ring.clear(); for (const c of this.counts) { c.sum = 0; c.shown = false } }
}
