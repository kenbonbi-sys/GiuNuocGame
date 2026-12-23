/**
 * The last contest: the sea climbs round the summit, and every beat of the drum throws it back.
 *
 * Crests of water stand in three rings about the island, tall behind, low in front, so that they frame
 * the mountain and never hide it. They are carved the way the stone waves at the foot of the Lý pagodas
 * are: one leaning tongue, line within line inside it, a string of ringed dots for foam. A heave
 * sends a band of the drum outward through them and they go down as it passes.
 */
import * as THREE from 'three'
import type { GameState } from '../core/types.ts'
import { TAU, damp, smooth } from '../core/math.ts'
import { U } from '../render/uber.ts'
import { carve, disc, ring, type Cut } from './plates.ts'
import { paint } from './pool.ts'
import { WARM, rnd, type Press } from './press.ts'
import { shoreAt } from './land.ts'

const BEATS = 6

/** foam: dots strung along the back of the wave up to the tip */
const FOAM = [[-0.5, 0.02, 0.05], [-0.4, 0.26, 0.055], [-0.28, 0.47, 0.06], [-0.13, 0.65, 0.065], [0.06, 0.79, 0.07], [0.27, 0.865, 0.07], [0.48, 0.83, 0.066], [0.66, 0.72, 0.058], [0.77, 0.57, 0.05]] as const
const TONGUE: Cut = {
  body: g => {
    g.beginPath(); g.moveTo(-0.97, -0.97)
    g.bezierCurveTo(-0.72, -0.72, -0.66, -0.2, -0.5, 0.16); g.bezierCurveTo(-0.36, 0.5, -0.16, 0.9, 0.24, 0.96)
    g.bezierCurveTo(0.6, 0.98, 0.84, 0.76, 0.86, 0.4); g.bezierCurveTo(0.76, 0.56, 0.6, 0.6, 0.47, 0.5)
    g.bezierCurveTo(0.26, 0.32, 0.18, 0, 0.27, -0.3); g.bezierCurveTo(0.34, -0.06, 0.52, 0.06, 0.74, -0.04)
    g.bezierCurveTo(0.62, -0.16, 0.58, -0.34, 0.66, -0.52); g.bezierCurveTo(0.74, -0.38, 0.84, -0.36, 0.94, -0.44); g.bezierCurveTo(0.86, -0.6, 0.88, -0.84, 0.98, -0.97)
    g.closePath(); g.fill()
    for (const [x, y, r] of [[0.95, 0.62, 0.035], [0.93, 0.16, 0.045], [0.8, 0.2, 0.026]]) disc(g, x, y, r)
  },
  hot: g => { for (const [x, y, r] of FOAM) disc(g, x, y, r) },
  line: g => { for (const [x, y, r] of FOAM) ring(g, x, y, r * 0.62, 0.02) },
}

const VERT = /* glsl */ `
in vec4 aWave;                   // angle, radius, size, lot
uniform vec4 uF;                 // how far the storm is up, rage, time, -
uniform float uBeat[${BEATS}];
out vec2 vQ; out float vZ; flat out vec3 vK;
/** where the band of a beat is after t seconds, and when it passes a radius */
float reach(float t){ return 6.+62.*(1.-exp(-t*2.3)); }
float when(float r){ return -log(max(.02, 1.-(r-6.)/62.))/2.3; }
void main(){
  float a = aWave.x, sd = aWave.w, r = aWave.y, back = .5-.5*sin(a);
  // each one gathers, stands, falls toward the island and gathers again
  float cyc = fract(uF.z*(.17+.08*sd)+sd*7.31), rise_ = smoothstep(0.,.42,cyc)*(1.-smoothstep(.70,.98,cyc)), lean = smoothstep(.2,.95,cyc);
  float down = 0.;
  for(int i=0;i<${BEATS};i++){ float t = uBeat[i]-when(r); if(t>0.) down = max(down, exp(-t*1.7)*min(t*9.,1.)); }
  float h = aWave.z*mix(.34,1.3,back*back)*(.62+.55*uF.y)*(.18+.82*rise_)*(1.-.78*down)*uF.x;
  if(h<.4) GONE
  r += 6.*down-5.*lean;
  vec2 d = vec2(cos(a), sin(a)); vec3 b = vec3(d.x*r, 0., d.y*r); b.y = uWaterY+swell(b.xz)-.12*h;
  vec3 R = normalize(vec3(viewMatrix[0].x, 0., viewMatrix[2].x)), Up = normalize(vec3(0.,1.,0.)+.35*vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y));
  float side = abs(d.x)<.22 ? (sd>.5?1.:-1.) : -sign(d.x);
  float y = position.y*.5+.5, shear = (lean-.35)*.5*y*y;
  vec3 w = b+R*side*(position.x*(.60+.10*sin(uF.z*1.7+sd*20.))+shear)*h+Up*y*h*1.12;
  vec4 vp = viewMatrix*vec4(w,1.); gl_Position = projectionMatrix*vp;
  vQ = position.xy; vZ = -vp.z-1.; vK = vec3(back, sd, nightAt(b.xz));
}
`
const FRAG = /* glsl */ `
in vec2 vQ; in float vZ; flat in vec3 vK;
uniform sampler2D tCut;
void main(){
  // the edge trembles a little, as water does
  vec2 q = vQ+.018*vec2(sin(vQ.y*9.+uTime*3.+vK.y*30.), cos(vQ.x*8.-uTime*2.6+vK.y*50.))*(vQ.y*.5+.5);
  vec4 b = texture(tCut, vec2(q.x*.5+.5, .5-q.y*.5));
  float d = b.a-.5, w = max(fwidth(b.a),.002), in_ = clamp(d/w+.5,0.,1.);
  if(in_<=0.) discard;
  #define LN(at,k) clamp((w*(k)-abs(d-(at)))/w+.5,0.,1.)
  float rim_ = 1.-clamp((d-w*2.1)/w+.5,0.,1.);
  // line within line, each finer than the last
  float lines = max(LN(.085,1.05), max(LN(.17,.85), max(LN(.255,.7), LN(.34,.6))))*smoothstep(-1.,-.55,q.y);
  float foam = smoothstep(.35,.65,b.b), eye_ = smoothstep(.35,.65,b.r)*foam;
  float deep = smoothstep(.05,.42,d), far = vK.x;
  vec3 day = mix(vec3(.31,.56,.63), vec3(.20,.36,.47), deep); day = mix(day, vec3(.95,.93,.84), max(lines*.85,foam)); day = mix(day, vec3(.12,.19,.26), max(rim_,eye_));
  vec3 night = mix(vec3(.030,.170,.175), vec3(.010,.055,.065), deep)*mix(1.25,.8,far); night = mix(night, vec3(.24,.66,.60)*mix(1.,.8,far), lines); night = mix(night, vec3(1.02,1.08,.96)*mix(1.,.82,far), max(rim_,foam)); night = mix(night, vec3(.02,.10,.11), eye_);
  float a = in_*.97*seen(vZ,1.6);
  // goes down into the mist at its foot
  a *= smoothstep(-1.,-.72,q.y+(texture(tNoise,vec2(q.x*.4+vK.y,.3)).g-.5)*.3);
  oCol = vec4(mix(day,night,vK.z)*a, a);
}
`

// the band of gold a heave sends out over the water
const BAND_VERT = /* glsl */ `
in float aBeat;
uniform float uBeat[${BEATS}];
uniform float uTop;
out vec2 vQ; out float vZ; flat out vec3 vK;
void main(){
  float t = uBeat[int(aBeat+.5)]; if(t<0. || t>1.5) GONE
  float R = 6.+62.*(1.-exp(-t*2.3)), W = 3.2+R*.09, r = R-W*(1.-position.y);
  // starts level with the drum and rolls down the mountain on to the sea
  float y = mix(uTop, uWaterY+1.2, smoothstep(4.,30.,r));
  vec3 w = vec3(cos(position.x)*r, y, sin(position.x)*r);
  vec4 vp = viewMatrix*vec4(w,1.); gl_Position = projectionMatrix*vp;
  vQ = position.xy; vZ = -vp.z-1.5; vK = vec3(t/1.5, R, aBeat);
}
`
const BAND_FRAG = /* glsl */ `
in vec2 vQ; in float vZ; flat in vec3 vK;
void main(){
  float v = vQ.y, k = vK.x, R = vK.y, pv = fwidth(v);
  // saw teeth lead, drum birds follow
  float reps = floor(R*.55)+6., row = v>.74 ? 5. : 0., t = v>.74 ? (v-.74)/.26 : v/.70, per = row>.5 ? reps*.8 : max(1.,floor(reps/6.));
  float u = vQ.x/TAU*per, m = 0.;
  if(t>0.&&t<1.) m = smoothstep(.25,.7, textureLod(tBand, vec2(-u-uTime*.03, (row+mix(.04,.96,1.-t))/8.), 1.).r);
  m = max(m, max(clamp((.018-abs(v-.72))/pv+.5,0.,1.), max(clamp((.022-abs(v-.98))/pv+.5,0.,1.), clamp((.016-abs(v-.02))/pv+.5,0.,1.))));
  float n = texture(tNoise, vec2(vQ.x*1.3,v*.4+vK.z*.3)).g; if(n<k*1.25-.25) discard;
  float a = max(m, .16*(1.-k))*seen(vZ,1.5)*(1.-k*k);
  vec3 c = mix(vec3(.90,.62,.18), mix(vec3(.5,.13,.03), vec3(2.2,1.45,.55), m), nightAt(vec2(cos(vQ.x),sin(vQ.x))*R));
  oCol = vec4(c*a, a);
}
`

export class Finale {
  private waves: THREE.Mesh
  private bands: THREE.Mesh
  private uF = new THREE.Vector4()
  private uBeat = new Float32Array(BEATS).fill(-1)
  private uTop = { value: 0 }
  private at = 0
  private up = 0
  private rage = 0
  private spray = 0
  private burst = 0

  constructor(private p: Press) {
    const lots: [number, number, number, number][] = []
    let k = 0.37
    for (const [r, n, size] of [[19, 9, 7.5], [28, 13, 11], [40, 17, 15.5]]) for (let i = 0; i < n; i++) { k = (k * 9.301 + 0.4927) % 1; lots.push([((i + 0.5 * k) / n) * TAU + r, r + (k - 0.5) * 4, size * (0.8 + 0.4 * k), k]) }
    // far ones first
    lots.sort((a, b) => Math.sin(a[0]) * a[1] - Math.sin(b[0]) * b[1])
    const q = new THREE.PlaneGeometry(2, 2, 1, 5), g = new THREE.InstancedBufferGeometry()
    g.index = q.index; g.setAttribute('position', q.attributes.position)
    g.setAttribute('aWave', new THREE.InstancedBufferAttribute(new Float32Array(lots.flat()), 4)); g.instanceCount = lots.length
    this.waves = this.add(g, paint(p.stage, { vert: VERT, frag: FRAG, uniforms: { tCut: { value: carve(TONGUE, 256, 40) }, uF: { value: this.uF }, uBeat: { value: this.uBeat } } }), 1)

    const N = 96, pos: number[] = [], idx: number[] = []
    for (let i = 0; i <= N; i++) for (const v of [0, 1]) pos.push((i / N) * TAU, v, 0)
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) }
    const b = new THREE.InstancedBufferGeometry()
    b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setIndex(idx)
    b.setAttribute('aBeat', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: BEATS }, (_, i) => i)), 1)); b.instanceCount = BEATS
    this.bands = this.add(b, paint(p.stage, { vert: BAND_VERT, frag: BAND_FRAG, uniforms: { uBeat: { value: this.uBeat }, uTop: this.uTop } }), 2)
  }
  private add(g: THREE.BufferGeometry, m: THREE.Material, order: number) {
    const q = new THREE.Mesh(g, m)
    q.frustumCulled = false; q.visible = false; q.renderOrder = order
    this.p.stage.fx.add(q)
    return q
  }

  /** one heave of the mountain */
  heave() {
    const p = this.p, y = p.ground(0, 0)
    this.uBeat[this.at] = 0; this.at = (this.at + 1) % BEATS
    p.gr.put('mat', 0, y, 0, { ink: 'vang', r0: 1, r1: 7, life: 0.6, turn: 0.4, p: [0.12] })
    p.slivers(9, 'vang', 0, y + 2, 0, 17, 0.34, 0.6, 0.5)
    p.glow(0, y + 3, 0, 18, 2.2, 0.5, WARM); p.jolt(0.34)
    // earth shaken off the flanks as the mountain grows
    for (let i = p.n(7); i > 0; i--) { const a = rnd(0, TAU), r = rnd(7, 13), x = Math.cos(a) * r, z = Math.sin(a) * r, h = p.top(x, z); p.sp.stamp('khoi', 'bui', 'bui').at(x, h, z).vel(Math.cos(a) * rnd(2, 4), rnd(-1, 0.5), Math.sin(a) * rnd(2, 4)).grav(3).size(0.4, rnd(1, 1.8)).drag(1.6).life(rnd(0.7, 1.1), 0.3).put() }
  }

  update(dt: number, s: GameState) {
    const p = this.p, f = s.finale, on = !!f && (s.phase === 'dem' || s.phase === 'thua')
    this.up = damp(this.up, on ? 1 : 0, on ? 0.9 : 2.2, dt)
    if (!on && this.up < 0.02) { this.up = 0; this.waves.visible = this.bands.visible = false; return }
    // it rages as it gains on the summit
    const top = p.ground(0, 0), gap = top - U.uWaterY.value
    this.rage = damp(this.rage, f ? Math.max(smooth(0, 1, f.t), 1 - smooth(2, 9, gap)) : 0, 1.5, dt)
    for (let i = 0; i < BEATS; i++) if (this.uBeat[i] >= 0) { this.uBeat[i] += dt; if (this.uBeat[i] > 9) this.uBeat[i] = -1 }
    this.uTop.value = top + 1.5
    this.uF.set(this.up, this.rage, this.uF.z + dt, 0)
    this.waves.visible = true
    this.bands.visible = this.uBeat.some(t => t >= 0 && t < 1.5)
    if (dt > 0 && on) this.whip(dt)
  }

  /** spray torn off the crests and driven across, waves breaking on the flanks */
  private whip(dt: number) {
    const p = this.p, s = p.sp, y = U.uWaterY.value, k = (0.35 + 0.65 * p.quality) * (0.4 + 0.6 * this.rage)
    for (this.spray = Math.min(12, this.spray + dt * 46 * k); this.spray >= 1; this.spray--) {
      const z = rnd(-26, 24), x = rnd(-6, 52), h = y + Math.abs(rnd(-1, 1)) * rnd(1, 16)
      if (Math.random() < 0.6) s.stamp('sang', 'manh', 'net').at(x, h, z).vel(-rnd(30, 52), rnd(-9, 3), rnd(-3, 5)).streak(0.02).wide(0.5).size(0.12, rnd(0.2, 0.42)).life(rnd(0.5, 0.95), -0.7).put()
      else s.stamp('vat', 'giot', 'bot').at(x, h, z).vel(-rnd(16, 30), rnd(0, 9), rnd(-3, 5)).grav(14).streak(0.02).size(rnd(0.12, 0.26)).life(rnd(0.6, 1.1), 0.85).put()
    }
    if ((this.burst -= dt) > 0) return
    this.burst = rnd(0.16, 0.36) / k
    const a = rnd(0, TAU), r = shoreAt(p, a) + 0.8, x = Math.cos(a) * r, z = Math.sin(a) * r, size = rnd(1.8, 3.4)
    p.splash(x, y, z, size)
    s.stamp('nen', 'khoiB', 'suong').at(x, y + 1, z).vel(-3, 1.4, 0).drag(0.7).size(1.4, rnd(3, 5)).life(rnd(1.4, 2.4), 0.25).put()
    if (size > 2.9) p.jolt(0.1)
  }

  clear() { this.up = this.rage = 0; this.uBeat.fill(-1); this.waves.visible = this.bands.visible = false }
}
