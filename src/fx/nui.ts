/**
 * Nâng Núi: the water rises a span, the mountain rises a span.
 *
 *   0.00  cracks of gold run through the tile
 *   0.06  it bursts: slabs thrown high, a ring of rock teeth, dust pouring off the rim
 *   0.10  over it a hand draws Ba Vì in gold line, foot to summit: three peaks, the middle one
 *         waisted and spread like a parasol, which is what Tản Viên means
 *   1.05  the drawing comes off as gold leaf, while the last stones are still raining down
 */
import * as THREE from 'three'
import { LEVEL_H } from '../sim/board.ts'
import { TAU, smooth } from '../core/math.ts'
import { blade, carve, disc, spiral, vein, type Cut, type G } from './plates.ts'
import { paint } from './pool.ts'
import { WARM, pick, rnd, type Press } from './press.ts'
import { rim, tileAt } from './land.ts'

const END = 1.75

/** the three peaks, left to right */
function ridge(g: G) {
  g.beginPath(); g.moveTo(-0.99, -0.9)
  g.bezierCurveTo(-0.86, -0.72, -0.84, -0.4, -0.72, -0.2); g.bezierCurveTo(-0.66, -0.08, -0.62, 0.06, -0.55, 0.07)
  g.bezierCurveTo(-0.47, 0.07, -0.42, -0.12, -0.35, -0.2); g.bezierCurveTo(-0.26, -0.05, -0.2, 0.18, -0.13, 0.33)
  g.bezierCurveTo(-0.11, 0.42, -0.17, 0.47, -0.27, 0.53); g.bezierCurveTo(-0.3, 0.62, -0.2, 0.68, -0.13, 0.76); g.bezierCurveTo(-0.09, 0.84, -0.05, 0.9, 0.01, 0.9)
  g.bezierCurveTo(0.08, 0.89, 0.1, 0.81, 0.17, 0.75); g.bezierCurveTo(0.27, 0.68, 0.31, 0.6, 0.27, 0.53); g.bezierCurveTo(0.17, 0.48, 0.1, 0.43, 0.13, 0.33)
  g.bezierCurveTo(0.2, 0.16, 0.26, 0.02, 0.35, -0.08); g.bezierCurveTo(0.42, 0.02, 0.46, 0.2, 0.55, 0.21); g.bezierCurveTo(0.64, 0.2, 0.68, -0.02, 0.76, -0.2)
  g.bezierCurveTo(0.86, -0.42, 0.88, -0.72, 0.99, -0.9); g.closePath()
}
const cloud = (g: G, x: number, y: number, k: number) => {
  disc(g, x - 0.1 * k, y, 0.075 * k); disc(g, x + 0.03 * k, y + 0.035 * k, 0.1 * k); disc(g, x + 0.15 * k, y - 0.01 * k, 0.065 * k)
  blade(g, x, y - 0.03 * k, 0.44 * k, 3.2, -0.1 * k, 0.035 * k, 0.9); blade(g, x + 0.1 * k, y - 0.03 * k, 0.4 * k, -0.06, 0.1 * k, 0.03 * k, 0.9)
}
const CLOUDS = [[-0.5, -0.38, 1], [0.34, -0.5, 1.15], [0.08, 0.2, 0.8], [-0.12, -0.74, 0.9]] as const
const BA_VI: Cut = {
  body: g => { ridge(g); g.fill() },
  // the side away from the light
  tone: g => {
    g.save(); ridge(g); g.clip()
    for (const [x, top, w] of [[-0.55, 0.07, 0.4], [0.01, 0.9, 0.5], [0.55, 0.21, 0.5]]) { g.beginPath(); g.moveTo(x, top); g.bezierCurveTo(x - 0.02, top - 0.4, x + 0.1, top - 0.7, x - 0.02, -0.95); g.lineTo(x + w, -0.95); g.lineTo(x + w * 0.75, top - 0.35); g.lineTo(x + w * 0.56, top + 0.1); g.fill() }
    g.restore()
  },
  hot: g => { for (const [x, y, k] of CLOUDS) cloud(g, x, y, k) },
  // folds of rock, cut from each summit downhill, and the curls of the clouds
  line: g => {
    g.save(); ridge(g); g.clip()
    const fold = (x: number, y: number, len: number, lean: number, w: number) => vein(g, [x, y, x + lean * 0.35, y - len * 0.34, x + lean * 0.5, y - len * 0.66, x + lean, y - len], w)
    for (const [x, y, l, d, w] of [[-0.55, 0, 0.8, 0.05, 0.03], [-0.62, -0.12, 0.6, -0.12, 0.024], [-0.47, -0.1, 0.62, 0.14, 0.024], [-0.72, -0.34, 0.46, -0.08, 0.02], [-0.38, -0.32, 0.5, 0.1, 0.02],
      [0.0, 0.8, 0.42, 0.0, 0.03], [-0.1, 0.68, 0.2, 0.03, 0.022], [0.1, 0.68, 0.2, -0.03, 0.022], [0.0, 0.3, 1.1, 0.03, 0.03], [-0.08, 0.24, 0.9, -0.16, 0.024], [0.08, 0.22, 0.95, 0.16, 0.024], [-0.18, 0, 0.7, -0.13, 0.02], [0.2, -0.05, 0.7, 0.12, 0.02],
      [0.55, 0.12, 0.95, 0.04, 0.03], [0.47, 0, 0.7, -0.1, 0.024], [0.63, 0, 0.75, 0.14, 0.024], [0.74, -0.28, 0.5, 0.1, 0.02]]) fold(x, y, l, d, w)
    g.restore()
    for (const [x, y, k] of CLOUDS) { spiral(g, x + 0.03 * k, y + 0.035 * k, 0.07 * k, 1.2, 2.8, 0.018); spiral(g, x - 0.1 * k, y, 0.05 * k, 1.1, 0.6, 0.016) }
  },
}

const VERT = /* glsl */ `
uniform vec4 uAt;                // foot of the mountain, half size
uniform float uRise;
out vec2 vQ; out float vZ; flat out float vNm;
void main(){
  vec3 R = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), Up = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y);
  vec3 Y = normalize(vec3(0.,1.,0.)+Up*.8);
  // shoots up a little too far and settles
  vec3 w = uAt.xyz+(R*position.x*(.82+.18*uRise)+Y*(position.y+.9)*uRise)*uAt.w;
  vec4 vp = viewMatrix*vec4(w,1.); gl_Position = projectionMatrix*vp;
  vQ = position.xy; vZ = -vp.z-4.; vNm = nightAt(uAt.xz);
}
`
const FRAG = /* glsl */ `
in vec2 vQ; in float vZ; flat in float vNm;
uniform sampler2D tCut;
uniform vec4 uK;                 // drawn 0..1, gone 0..1, heat, time
void main(){
  vec4 b = texture(tCut, vec2(vQ.x*.5+.5, .5-vQ.y*.5));
  float d = b.a-.5, w = max(fwidth(b.a), .003), n = texture(tNoise, vQ*.23+.31).g, n2 = texture(tNoise, vQ*.9+.13).r;
  // drawn from the foot up, by a hand that is not quite steady
  float lead = uK.x*2.3-1.1-vQ.y-(n-.5)*.5; if(lead<0.) discard;
  // comes away from the foot up too, leaf by leaf
  float gone = uK.y*1.9-.5-(vQ.y*.35+.35)-n*.55; if(gone>0.) discard;
  float in_ = clamp(d/w+.5,0.,1.), hot = smoothstep(.35,.65,b.b), cut_ = smoothstep(.3,.6,b.r)*max(in_,hot);
  float edge_ = clamp((w*1.7-abs(d))/w+.5,0.,1.)*(1.-hot);
  float echo = clamp((w*.75-abs(d+.235))/w+.5,0.,1.)*(1.-hot);
  float line = max(max(edge_, echo), cut_*(1.-hot));
  float curl = cut_*hot, rim_ = hot*(1.-smoothstep(.52,.8,b.b));
  float shade = smoothstep(.35,.65,b.g);
  // by day a wash of ochre and red under ink; by night bare gold on a breath of lacquer
  vec3 day = mix(mix(vec3(.93,.75,.42), vec3(.80,.36,.20), shade), vec3(.99,.94,.80), hot); day = mix(day, vec3(.16,.11,.085), max(line, max(curl,rim_)));
  float leaf = .72+.56*n2+uK.z*.8;
  vec3 night = mix(mix(vec3(.20,.045,.018), vec3(.09,.02,.012), shade), vec3(1.9,1.2,.45)*leaf, max(line,hot)); night = mix(night, vec3(.25,.05,.02), max(curl,rim_*.7));
  float a = max(max(line,hot), in_*mix(.62, .42, vNm));
  float fire_ = max(smoothstep(.16,.0,lead)*step(uK.x,.999), smoothstep(-.10,0.,gone))*max(line,in_*.6);
  vec3 c = mix(day, night, vNm); c = mix(c, mix(vec3(.93,.60,.14), vec3(2.8,1.9,.8), vNm), fire_);
  a = max(a, fire_)*seen(vZ,1.5);
  if(a<.004) discard;
  oCol = vec4(c*a, a);
}
`

export class Nui {
  private t0 = -99
  private mesh: THREE.Mesh
  private uAt = new THREE.Vector4()
  private uK = new THREE.Vector4()
  private uRise = { value: 0 }

  constructor(private p: Press) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), paint(p.stage, { vert: VERT, frag: FRAG,
      uniforms: { tCut: { value: carve(BA_VI, 256, 22) }, uAt: { value: this.uAt }, uK: { value: this.uK }, uRise: this.uRise } }))
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 7
    p.stage.fx.add(this.mesh)
  }

  cast(x: number, y: number, z: number, r: number) {
    const p = this.p, s = p.sp, tile = tileAt(x, z), y1 = y + 2 * LEVEL_H
    this.t0 = p.now; this.uAt.set(x, y1 - 0.4, z - 0.5, 4.7)
    p.gr.put('nut', x, y, z, { ink: 'vang', r1: r * 1.3, life: 1.5, p: [9, 0.24] })
    p.jolt(0.2); p.jolt(0.62, 0.07)
    p.glow(x, y + 3, z, 13, 2.2, 0.9, WARM)
    p.shock(x, y, z, r * 1.7, 'son', 0.55, 0.07)
    p.gr.put('bang', x, y, z, { ink: 'vang', r0: r * 0.7, r1: r * 2, life: 1.1, after: 0.12, turn: 0.2, p: [5, 3, 0.45] })
    // slabs, thrown so that the picture stays open in the middle
    for (let i = p.n(15); i > 0; i--) {
      const a = rnd(0, TAU), v = rnd(4.5, 10), up = rnd(11, 20), at = 0.06 + rnd(0, 0.07), size = rnd(0.42, 1) * (up > 16 ? 0.75 : 1)
      this.stone(x + Math.cos(a) * 1.4, y + 1, z + Math.sin(a) * 1.4, Math.cos(a) * v, up, Math.sin(a) * v, size, at)
    }
    // loose stones, thrown high, coming down long after
    for (let i = p.n(16); i > 0; i--) { const a = rnd(0, TAU), v = rnd(0.5, 3.6); this.stone(x, y1, z, Math.cos(a) * v, rnd(17, 25), Math.sin(a) * v, rnd(0.13, 0.32), 0.1 + rnd(0, 0.25)) }
    p.slivers(16, 'vang', x, y + 1, z, 17, 0.3, 0.5, 0.9, 0.07)
    if (!tile) return
    // rock teeth all round the foot, and earth pouring off the rim
    const n = p.n(20)
    for (let i = 0; i < n; i++) {
      const q = rim(tile, (i + rnd(0.1, 0.9)) / n), ex = q.x + q.nx * 0.5, ez = q.z + q.nz * 0.5, foot = p.top(ex, ez), wet = p.wet(ex, ez), at = 0.05 + rnd(0, 0.09)
      s.stamp('vat', 'phien', i % 3 ? 'da' : 'dat').at(ex, foot - 0.2, ez).foot(0.85).wide(rnd(0.45, 0.75) * (i % 2 ? 1 : -1)).roll(-q.nx * rnd(0.25, 0.6)).size(0.25, rnd(0.8, 1.55)).life(rnd(0.6, 1), -0.5).after(at).put()
      s.stamp('khoi', Math.random() < 0.6 ? 'bui' : 'khoiB', 'bui').at(q.x, y1 - 0.3, q.z).vel(q.nx * rnd(2, 4.6), rnd(-0.6, 0.8), q.nz * rnd(2, 4.6)).grav(3).size(0.3, rnd(0.8, 1.35)).drag(1.9).wide(q.nx < 0 ? -1 : 1).life(rnd(0.8, 1.3), 0.3).after(0.1 + rnd(0, 0.25)).put()
      if (i % 2) s.stamp('vat', pick(['daA', 'daB'] as const), 'dat').at(q.x, y1, q.z).vel(q.nx * rnd(0.8, 2), rnd(0, 2), q.nz * rnd(0.8, 2)).grav(20).tumble(rnd(-9, 9), foot + 0.05).size(rnd(0.12, 0.24)).life(rnd(0.9, 1.4), 0.8).after(rnd(0.3, 0.9)).put()
      if (wet && i % 4 === 0) p.splash(ex, foot, ez, rnd(1.1, 1.9), at)
    }
    // the drawing leaves as gold leaf
    for (let i = p.n(30); i > 0; i--) {
      const u = rnd(-1, 1), h = (1 - Math.abs(u)) * rnd(0.1, 1) * 7.5, cam = p.stage.camera.matrixWorld.elements
      s.stamp('xa', pick(['tan', 'canh', 'manh'] as const), 'vang').at(x + cam[0] * u * 4.4, y1 + h * 0.9, z + cam[2] * u * 4.4 - h * 0.35).vel(rnd(-0.8, 1.6), rnd(0.6, 2.6), rnd(-0.6, 0.6)).drag(0.8).sway(0.5).tumble(rnd(-5, 5)).size(rnd(0.08, 0.2)).life(rnd(0.8, 1.9), -0.4).after(1.02 + h * 0.045 + rnd(0, 0.15)).put()
    }
  }

  /** one stone, and the puff where it lands */
  private stone(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, at: number) {
    const p = this.p, G = 24, tx = x + vx * 1.1, tz = z + vz * 1.1, floor = p.top(tx, tz), T = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * (y - floor)))) / G
    p.sp.stamp('vat', size > 0.4 ? 'phien' : pick(['daA', 'daB'] as const), Math.random() < 0.7 ? 'da' : 'dat').at(x, y, z).vel(vx, vy, vz).grav(G).tumble(rnd(-9, 9), floor + size * 0.3).size(size).life(T + rnd(0.5, 1), 0.85).after(at).put()
    const lx = x + vx * T, lz = z + vz * T
    if (p.wet(lx, lz)) p.splash(lx, floor, lz, 0.5 + size * 1.3, at + T)
    else p.dust(1 + size * 2.4, lx, floor, lz, 0.1, 1.5, 0.22 + size * 0.42, 0.6, 'bui', at + T)
  }

  update() {
    const t = this.p.now - this.t0
    this.mesh.visible = t > 0.08 && t < END
    if (!this.mesh.visible) return
    const u = Math.min(1, (t - 0.08) / 0.34)
    this.uRise.value = 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2
    this.uK.set(smooth(0.06, 0.46, t), smooth(1, END, t), 1 - smooth(0.2, 0.75, t), t)
  }
  clear() { this.t0 = -99; this.mesh.visible = false }
}
