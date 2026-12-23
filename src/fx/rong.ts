/**
 * Rồng Hút Nước. The dragon is a model; this is what it does to the sea.
 *
 * A column of water twists up from a whirlpool to the dragon's mouth, bulging with every gulp. It is
 * jade where it leaves the sea and turns to gold as it reaches the dragon. The view moves the mouth and
 * says how hard it drinks; everything here follows from that.
 */
import * as THREE from 'three'
import { U } from '../render/uber.ts'
import { TAU, clamp, damp, lerp } from '../core/math.ts'
import { paint } from './pool.ts'
import { COLD, pick, rnd, type Press } from './press.ts'

export interface Mouth { x: number; y: number; z: number; k: number }

const CURVE = /* glsl */ `
uniform vec4 uA;                 // foot, how far up the water has climbed
uniform vec4 uB;                 // mouth, how much of the lower end has come away
uniform vec4 uC;                 // strength, length, -, -
vec3 column(float v){
  vec3 a = uA.xyz, b = uB.xyz, c = vec3(mix(a.x,b.x,.10), mix(a.y,b.y,.70), mix(a.z,b.z,.10));
  vec3 p = mix(mix(a,c,v), mix(c,b,v), v);
  p.xz += sin(v*3.14159)*vec2(sin(v*6.5-uTime*2.9), cos(v*5.6-uTime*2.4))*(.35+uC.y*.025);
  return p;
}
`
const VERT = /* glsl */ `
${CURVE}
out vec2 vQ; out float vZ, vNm; flat out float vLen;
void main(){
  float v = position.y;
  vec3 p = column(v), d = normalize(column(v+.01)-column(v-.01)), F = normalize(vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z));
  vec3 side = normalize(cross(d,F));
  // a wide skirt on the sea, a waist, and gulps running up to the mouth
  float w = 3.1*exp(-v*10.)+mix(1.25,.72,v)+.42*pow(max(0.,sin(v*13.-uTime*10.)),3.)*smoothstep(.05,.3,v);
  w *= (.45+.55*uC.x)*smoothstep(0.,.16,uA.w-v)*mix(1., smoothstep(-.02,.2,v-uB.w), step(.001,uB.w));
  p += side*position.x*w;
  vec4 vp = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*vp;
  vQ = position.xy; vZ = -vp.z-w; vNm = nightAt(p.xz); vLen = uC.y;
}
`
const FRAG = /* glsl */ `
in vec2 vQ; in float vZ, vNm; flat in float vLen;
uniform vec4 uA, uB;
void main(){
  float v = vQ.y, S = v*vLen, t = uTime;
  // torn edges
  float rag = .30*texture(tNoise, vec2(S*.055-t*.62, step(0.,vQ.x)*.37+.1)).g*smoothstep(0.,.08,v)+.04;
  float u = vQ.x/(1.-rag); if(abs(u)>=1.) discard;
  float px = fwidth(vQ.x)*1.2, e = (1.-abs(u))*(1.-rag);
  // strands wound round the column; asin bends them the way they bend on something round
  float n = texture(tNoise, vec2(S*.04-t*.45, u*.12+.5)).g;
  float a = asin(u)/3.14159*1.6+S*.21-t*2.1+(n-.5)*.35, f = fract(a), id = floor(a);
  float w = fwidth(a)+1e-4, h = hash21(vec2(id,3.));
  #define BAND(c,r) clamp(((r)-abs(f-(c)))/w+.5,0.,1.)
  float mid_ = BAND(.42,.26+.06*h), lite = BAND(.30+.05*h,.075*(.4+n)), thin = BAND(.70,.028), cut_ = BAND(.93,.05);
  float line = max(cut_, clamp(1.6-e/px,0.,1.));
  float gold = smoothstep(.30,.95,v+(n-.5)*.35);
  vec3 dA = mix(vec3(.25,.45,.55),vec3(.80,.32,.16),gold), dB = mix(vec3(.36,.66,.70),vec3(.94,.62,.18),gold), dC = mix(vec3(.99,.97,.90),vec3(1.,.93,.66),gold), dL = mix(vec3(.13,.22,.30),vec3(.20,.12,.08),gold);
  vec3 nA = mix(vec3(.022,.13,.14),vec3(.42,.075,.03),gold), nB = mix(vec3(.07,.40,.40),vec3(1.05,.45,.10),gold), nC = mix(vec3(.93,1.,.92),vec3(2.1,1.45,.65),gold), nL = mix(vec3(.006,.03,.035),vec3(.10,.02,.01),gold);
  vec3 day = mix(mix(mix(dA,dB,mid_),dC,max(lite,thin)),dL,line), night = mix(mix(mix(nA,nB,mid_),nC,max(lite,thin)),nL,line*.85);
  // it thins to strands where it tears away
  float loose = max(smoothstep(.12,0.,uA.w-v), smoothstep(.22,0.,v-uB.w)*step(.001,uB.w));
  if(n<loose*.9) discard;
  float al = clamp(e/px,0.,1.)*mix(.95,.90,vNm)*seen(vZ,.8);
  oCol = vec4(mix(day,night,vNm)*al, al);
}
`

export class Rong {
  private mesh: THREE.Mesh
  private uA = new THREE.Vector4()
  private uB = new THREE.Vector4()
  private uC = new THREE.Vector4()
  /** where the column stands on the sea */
  private fx = 0; private fz = 0
  private grow = 0
  private gone = 0
  private pull = 0
  private on = false
  private owed = 0
  private drips = 0

  constructor(private p: Press) {
    const strip = new THREE.PlaneGeometry(2, 1, 1, 56).translate(0, 0.5, 0)
    this.mesh = new THREE.Mesh(strip, paint(p.stage, { vert: VERT, frag: FRAG, uniforms: { uA: { value: this.uA }, uB: { value: this.uB }, uC: { value: this.uC } } }))
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4.5
    p.stage.fx.add(this.mesh)
  }

  /** the call goes out from the drum before the dragon comes */
  cast() {
    const p = this.p, y = p.ground(0, 0)
    p.gr.put('bang', 0, y, 0, { ink: 'vang', r0: 2, r1: 40, life: 2.4, turn: 0.3, p: [6, 5, 0.4] })
    p.gr.put('bang', 0, y, 0, { ink: 'vang', r0: 1, r1: 31, life: 2.2, after: 0.18, turn: -0.2, p: [0, 4, 0.4] })
    p.gr.put('mat', 0, y, 0, { ink: 'vang', r0: 0.5, r1: 9, life: 1.1, turn: 0.2, p: [0.1] })
    p.jolt(0.35); p.glow(0, y + 3, 0, 16, 1.8, 1)
  }

  /** nearest open water to the mouth, straight down or outward from there */
  private sea(m: Mouth) {
    const r0 = Math.hypot(m.x, m.z) || 1, cx = m.x / r0, cz = m.z / r0
    for (let r = r0; r < 60; r += 1.2) if (this.p.ground(cx * r, cz * r) < U.uWaterY.value - 0.9) return r + (r > r0 ? 2.5 : 0)
    return Math.max(r0, 42)
  }

  update(dt: number, m: Mouth) {
    const p = this.p
    if (m.k > 0.02) {
      const r = this.sea(m), r0 = Math.hypot(m.x, m.z) || 1, x = (m.x / r0) * r, z = (m.z / r0) * r
      if (!this.on) { this.on = true; this.grow = this.gone = this.pull = 0; this.fx = x; this.fz = z; this.begin(x, z) }
      // the foot drags behind the dragon
      this.fx = damp(this.fx, x, 1.6, dt); this.fz = damp(this.fz, z, 1.6, dt)
      this.grow = Math.min(1.2, this.grow + dt / 0.55); this.pull = damp(this.pull, m.k, 5, dt)
      this.uB.set(m.x, m.y, m.z, 0)
    } else if (this.on) {
      if (this.gone === 0) this.end()
      this.gone += dt / 0.8; this.pull = damp(this.pull, 0.25, 3, dt)
      this.uB.w = this.gone * 1.1
      if (this.gone >= 1) this.on = false
    }
    this.mesh.visible = this.on
    if (!this.on) { p.gr.drop(2); return }
    const y = U.uWaterY.value, { fx, fz } = this, rise = this.uB.y - y
    this.uA.set(fx, y - 0.3, fz, this.grow)
    this.uC.set(this.pull, Math.hypot(this.uB.x - fx, rise, this.uB.z - fz), 0, 0)
    p.gr.hold(2, 'xoay', fx, y, fz, { ink: 'net', r1: 10.5, turn: 0.6, p: [5, 1.2, Math.min(1, this.grow) * (1 - this.gone)] }, 0)
    if (dt > 0) this.spray(dt, y, rise)
  }

  private begin(x: number, z: number) {
    const p = this.p, y = U.uWaterY.value
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; p.splash(x + Math.cos(a) * 3, y, z + Math.sin(a) * 3, rnd(1.4, 2.6), i * 0.02) }
    p.gr.put('gon', x, y, z, { ink: 'net', r0: 1, r1: 15, life: 1.8, p: [4] })
    p.jolt(0.45); p.glow(x, y + 3, z, 14, 1.2, 1, COLD)
  }

  /** all the time it drinks: foam and drops at the foot, water dragged in over the sea, drops falling back */
  private spray(dt: number, y: number, rise: number) {
    const p = this.p, s = p.sp, { fx, fz, pull } = this, stay = 1 - this.gone
    for (this.owed += dt * 34 * pull * stay * (0.35 + 0.65 * p.quality); this.owed >= 1; this.owed--) {
      const a = rnd(0, TAU), q = Math.random()
      if (q < 0.34) s.stamp('vat', 'giot', Math.random() < 0.6 ? 'nuoc' : 'bot').at(fx, y + rnd(0, 0.6), fz).swirl(a, rnd(2.4, 4.4), rnd(-1.6, -0.6), rnd(3, 5), rnd(3, 8)).size(rnd(0.16, 0.34)).life(rnd(0.7, 1.2), -0.5).put()
      else if (q < 0.6) {
        const r = rnd(9, 17), T = rnd(0.7, 1), x = fx + Math.cos(a) * r, z = fz + Math.sin(a) * r
        if (p.wet(x, z)) s.stamp('nen', 'manh', 'net').at(x, y + 0.15, z).vel((-Math.cos(a) * r * 0.8 - Math.sin(a) * 5) / T, 0, (-Math.sin(a) * r * 0.8 + Math.cos(a) * 5) / T).streak(0.09).wide(0.42).size(0.1, rnd(0.35, 0.6)).life(T, -0.75).put()
      } else if (q < 0.78) s.stamp('vat', 'toe', Math.random() < 0.5 ? 'nuoc' : 'bot').at(fx + Math.cos(a) * rnd(2, 3.4), y - 0.1, fz + Math.sin(a) * rnd(2, 3.4)).foot(0.8).roll(-Math.cos(a) * 0.5).wide(Math.random() < 0.5 ? 1 : -1).size(0.5, rnd(1.1, 2)).life(rnd(0.3, 0.5), 0.4).put()
      else if (q < 0.9) s.stamp('nen', pick(['khoiA', 'khoiB'] as const), 'suong').at(fx + Math.cos(a) * 3, y + rnd(0.2, 1), fz + Math.sin(a) * 3).vel(Math.cos(a) * rnd(1.5, 4), rnd(0.3, 1.4), Math.sin(a) * rnd(1.5, 4)).drag(1.2).size(0.8, rnd(1.8, 3)).life(rnd(1.4, 2.4), 0.2).put()
      else s.stamp('sang', 'cham', 'vang').at(this.uB.x, this.uB.y - rnd(0.5, 2), this.uB.z).swirl(a, 1.3, -1.1, 6, 1.4).size(0.08, 0.26).life(0.8, -0.5).put()
    }
    // drops torn off the column rain back on the sea
    for (this.drips += dt * 20 * Math.min(1, this.grow) * (0.4 + 0.6 * p.quality); this.drips >= 1; this.drips--) this.drop(rnd(0.12, 0.9), 2.6, y, rise)
  }

  private drop(v: number, out: number, y: number, rise: number) {
    const p = this.p, b = this.uB, a = rnd(0, TAU), k = v * v * 0.9 + 0.1 * v, x = lerp(this.fx, b.x, k) + Math.cos(a) * 0.9, z = lerp(this.fz, b.z, k) + Math.sin(a) * 0.9
    const h = y + rise * clamp(v * 1.35 - 0.35 * v * v), up = rnd(0, 3), T = (up + Math.sqrt(up * up + 2 * 16 * Math.max(0.1, h - y))) / 16
    p.sp.stamp('vat', 'giot', v > 0.72 ? 'vang' : Math.random() < 0.7 ? 'nuoc' : 'bot').at(x, h, z).vel(Math.cos(a) * rnd(0.5, out), up, Math.sin(a) * rnd(0.5, out)).grav(16).streak(0.012).size(rnd(0.14, 0.3)).life(T, 0.96).put()
  }

  /** it lets go: what is left of the column falls */
  private end() {
    const p = this.p, y = U.uWaterY.value, rise = this.uB.y - y
    for (let i = p.n(60); i > 0; i--) this.drop(Math.random(), 4.5, y, rise)
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; p.splash(this.fx + Math.cos(a) * 2, y, this.fz + Math.sin(a) * 2, rnd(1.5, 3), 0.35 + i * 0.06) }
    p.gr.put('gon', this.fx, y, this.fz, { ink: 'net', r0: 2, r1: 16, life: 2.2, after: 0.3, p: [4] })
    p.jolt(0.35)
  }

  clear() { this.on = false; this.mesh.visible = false; this.grow = this.gone = 0 }
}
