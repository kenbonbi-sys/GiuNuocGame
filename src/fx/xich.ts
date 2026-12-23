/**
 * Xích Trống Đồng, the spirit of the bronze drum.
 *
 *   0.00  bronze spears fall in a ring, the ground inside goes dark
 *   0.15  two drum faces are drawn in light on either side and start to roll in
 *   0.55  chains leap from the middle to every foe and drag it in
 *   ....  drumbeats, faster and faster: at each the drums jump closer and the chains flare
 *   3.50  the two faces clap together into one and its sun bursts
 */
import * as THREE from 'three'
import type { GameState } from '../core/types.ts'
import { SPELL_T } from '../core/data.ts'
import { TAU, damp, lerp, smooth } from '../core/math.ts'
import { paint } from './pool.ts'
import { WARM, rnd, type Press } from './press.ts'

const { bind: BIND, burst: BURST } = SPELL_T.xich
/** drumbeats, and how far out the drums stand after each */
const BEATS = [[0.15, 8.4], [BIND, 7.2], [1.2, 6.1], [1.8, 5.1], [2.35, 4.2], [2.8, 3.4], [3.15, 2.8]] as const
const SLAM = BURST - 0.13
const WHEEL_R = 3.7
/** spears stand off the path of the drums, counted from the right of the screen; four of them hold a chain */
const SPEARS = [45, 90, 135, 225, 270, 315].map(a => (a * Math.PI) / 180), HELD = [0, 2, 3, 5]
const CHAINS = 20, LINKS = 15
/** height of the sun when it bursts */
const HIGH = 3.2
const END = 6

// ---- the two drums

/** outline of the drum from the face backward: radius, depth */
const MANTLE = [[1, 0], [1.045, 0.05], [1.06, 0.13], [0.99, 0.3], [0.9, 0.42]] as const

const WHEEL_VERT = /* glsl */ `
in float aWheel;
uniform vec4 uW[2], uN[2];       // centre and radius, normal and spin
out vec3 vQ; out float vZ, vLit; flat out vec2 vS;
void main(){
  int i = int(aWheel+.5);
  vec3 n = uN[i].xyz, X = normalize(cross(vec3(0.,1.,.0001), n)), Y = cross(n,X);
  vec3 d = X*position.x+Y*position.y;
  vec4 vp = viewMatrix*vec4(uW[i].xyz+(d-n*max(position.z,0.))*uW[i].w, 1.);
  gl_Position = projectionMatrix*vp;
  vQ = position; vZ = -vp.z-.6; vLit = dot(normalize(d+1e-5), normalize(vec3(-.35,.9,.25)));
  vS = vec2(uN[i].w, nightAt(uW[i].xz));
}
`
const WHEEL_FRAG = /* glsl */ `
in vec3 vQ; in float vZ, vLit; flat in vec2 vS;
uniform vec4 uK;                 // how much is drawn 0..1, heat, how much is burnt away
void main(){
  bool face = vQ.z<-.5; vec2 p = vQ.xy;
  float r = length(p), px = fwidth(r); if(face && r>1.) discard;
  float an = atan(p.y,p.x), nm = vS.y, heat = uK.y;
  // a brush lays the drum down in one sweep
  float lead = uK.x*1.06-fract(an/TAU+.3); if(lead<0.) discard;
  float rot = vS.x, ca = cos(rot), sa = sin(rot); vec2 q = mat2(ca,sa,-sa,ca)*p;
  float gone = uK.z*1.5-(1.-r)*.45-texture(tNoise, q*.23+.1).g*.62; if(gone>0.) discard;
  // brushed bronze: two bright fans that stay still while the drum turns under them
  float fan = pow(abs(cos(an-.75)),14.)*.9+pow(abs(cos(an+.5)),40.)*.5;
  vec3 c; float a;
  if(!face){
    float v = vQ.z/${MANTLE[MANTLE.length - 1][1]}, u = (an-rot)/TAU, w = fwidth(v), lit = smoothstep(-.2,.9,vLit);
    float cut_ = smoothstep(.25,.7, textureLod(tBand, vec2(u*5., (4.+mix(.04,.96,(v-.30)/.42))/8.), 1.).r)*step(.30,v)*step(v,.72);
    cut_ = max(cut_, smoothstep(w,0.,abs(v-.27)-.02)+smoothstep(w,0.,abs(v-.75)-.02)+smoothstep(w,0.,v-.05));
    cut_ = max(cut_, step(.5,fract(u*96.))*step(.80,v)*step(v,.94));
    vec3 day = mix(mix(vec3(.45,.28,.13), vec3(.80,.55,.24), lit), vec3(.18,.11,.07), cut_*.9);
    vec3 night = mix(mix(vec3(.07,.02,.012), vec3(.50,.19,.055)*(1.+heat*.8), lit), mix(vec3(.42,.18,.05), vec3(1.7,1.05,.38), lit)*(1.+heat*.35), cut_);
    c = mix(day, night, nm); a = .97;
    float back = smoothstep(w*1.5,0.,1.-v); c = mix(c, mix(vec3(.15,.10,.07), vec3(1.1,.62,.2), nm), back);
  } else {
    float lod = log2(max(1.,1024.*fwidth(q.x)*.5));
    float cut_ = smoothstep(.22,.62, textureLod(tFace, q*.5+.5, lod*.7).r);
    float band = smoothstep(px,0.,abs(r-.985)-.012)+smoothstep(px,0.,abs(r-.41)-.012)+smoothstep(px,0.,abs(r-.81)-.012);
    float line = clamp(cut_+band,0.,1.), sun = smoothstep(.37,.0,r);
    vec3 paper = mix(vec3(.78,.55,.24),vec3(.90,.70,.36),fan*.8+sun*.4);
    vec3 plate = mix(vec3(.085,.022,.012), vec3(.42,.14,.04), fan*.55+sun*(.25+.6*heat));
    vec3 gold = mix(vec3(.98,.60,.20), vec3(2.3,1.55,.62), clamp(fan*.75+heat*.75+sun*.35,0.,1.));
    c = mix(mix(paper, vec3(.20,.12,.075), line*.92), mix(plate, gold, line), nm);
    a = mix(.95, mix(.82,1.,line), nm)*clamp((1.-r)/px,0.,1.);
  }
  // wet edge of the brush, burning edge of the end
  float hot = max(smoothstep(.05,.0,lead)*step(uK.x,.999), smoothstep(-.07,0.,gone));
  c = mix(c, mix(vec3(.85,.27,.12), vec3(2.6,1.5,.5), nm), hot);
  a = max(a,hot)*seen(vZ,.5);
  oCol = vec4(c*a, a);
}
`

/** mantle first, then the face over it; two of them */
function drumGeometry() {
  const N = 60, pos: number[] = [], idx: number[] = []
  for (const [r, d] of MANTLE) for (let i = 0; i <= N; i++) pos.push(Math.cos((i / N) * TAU) * r, Math.sin((i / N) * TAU) * r, d)
  for (let k = 0; k < MANTLE.length - 1; k++) for (let i = 0; i < N; i++) {
    const a = k * (N + 1) + i, b = a + N + 1
    idx.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const k = pos.length / 3
  pos.push(-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1); idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
  g.setAttribute('aWheel', new THREE.InstancedBufferAttribute(new Float32Array([0, 1]), 1))
  g.instanceCount = 2
  return g
}

// ---- chains

const CHAIN_VERT = /* glsl */ `
in vec2 aLink;                   // chain, link counted from the foe; link -1 is the shackle
uniform vec4 uEnd[${CHAINS}];    // foe, moment the chain leaps
uniform vec4 uSize;              // hub, height
uniform vec4 uHub;               // hub place, time
uniform vec4 uBeat;              // time since the last beat, heat, how much is gone, -
uniform float uPitch[${CHAINS}];
out vec2 vP; out float vZ; flat out vec4 vL;
void main(){
  int c = int(aLink.x+.5); float i = aLink.y, e = uHub.w-uEnd[c].w, pitch = uPitch[c];
  if(pitch<=0. || e<0.) GONE
  vec3 F = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
  vec3 H = uHub.xyz, T = uEnd[c].xyz;
  float go = min(e/.16,1.); go = 1.-(1.-go)*(1.-go);
  vec3 tip = mix(H,T,go); float len = max(distance(H,tip),.01); vec3 d = (tip-H)/len;
  float heat = uBeat.y; vec3 w;
  if(i<-.5){
    // the shackle snaps shut round the foe
    float k = smoothstep(.13,.24,e); if(k<=0.) GONE
    float R = pitch*(c<${CHAINS - HELD.length} ? 1.5 : .62)*(1.+1.1*(1.-k));
    w = T+vec3(position.x,0.,position.y)*R*1.35; vP = position.xy*1.35; vL = vec4(-1., 0., nightAt(T.xz), heat+1.4*(1.-smoothstep(.2,.5,e)));
  } else {
    float s = len-(i+.55)*pitch; if(s<pitch*.1) GONE
    float q = s/len, env = sin(q*3.14159);
    vec3 side = normalize(cross(d,F)), P = H+d*s;
    // whips as it flies, then hums like a string
    float whip = 1.5*exp(-7.*e)*sin(q*10.-e*34.)+(.045+.10*exp(-uBeat.x*9.))*sin(e*71.+q*3.);
    P += side*whip*env; P.y -= env*len*.035;
    float dw = (1.5*exp(-7.*e)*cos(q*10.-e*34.)*10./len)*env;
    vec3 X = normalize(d+side*dw*.8), Y = normalize(cross(F,X));
    // links lie crosswise in turn and roll slowly together
    float roll = i*1.5708+e*1.3;
    w = P+(X*position.x*.98+Y*position.y*.62)*pitch;
    vP = position.xy*vec2(.98,.62);
    float run = exp(-pow((uBeat.x*16.-s)/1.3,2.));
    vL = vec4(abs(cos(roll)), aLink.x, nightAt(P.xz), heat+run*1.3+smoothstep(.25,0.,e)*.8);
  }
  vec4 vp = viewMatrix*vec4(w,1.);
  gl_Position = projectionMatrix*vp;
  vZ = -vp.z-.9;
}
`
const CHAIN_FRAG = /* glsl */ `
in vec2 vP; in float vZ; flat in vec4 vL;
uniform vec4 uBeat;
void main(){
  float wire = .135, d, up;
  if(vL.x<0.){ float r = length(vP); d = wire*.8-abs(r-1.); up = (r-1.)*sign(-vP.y); }
  else {
    float rho = .36*vL.x, h = .72-rho; vec2 q = vec2(max(abs(vP.x)-h,0.), vP.y);
    float l = length(q); d = wire-abs(l-rho);
    up = (l-rho)*sign(vP.y+1e-4); if(rho<.05) up = vP.y;
  }
  float px = fwidth(vP.x)+fwidth(vP.y)*.5, a = clamp(d/px+.5,0.,1.);
  if(a<=0.) discard;
  float n = texture(tNoise, vP*.2+vL.y*.37).g; if(n<uBeat.z) discard;
  float line = 1.-clamp((d-max(.03,px*.8))/px+.5,0.,1.), lit = clamp((up-.015)/px+.5,0.,1.)*clamp((.075-up)/px+.5,0.,1.), low = clamp((-up-.045)/px+.5,0.,1.);
  float heat = clamp(vL.w,0.,2.), nm = vL.z;
  vec3 dayC = mix(mix(vec3(.90,.66,.20),vec3(.72,.40,.14),low), vec3(1.,.95,.78), lit); dayC = mix(dayC, vec3(.14,.10,.08), line);
  dayC = mix(dayC, vec3(.86,.27,.13), clamp(heat*.5,0.,.55)*(1.-line));
  vec3 g = mix(vec3(1.05,.62,.20),vec3(.62,.24,.07),low)*(1.+heat*.8), nightC = mix(g, vec3(2.1,1.6,.85)*(1.+heat*.5), lit); nightC = mix(nightC, vec3(.30,.05,.02)+heat*vec3(.5,.12,.02), line);
  a *= seen(vZ,.5);
  oCol = vec4(mix(dayC,nightC,nm)*a, a);
}
`

// ---- the sun: first the knot where the chains cross, at the end the burst

const SUN_VERT = /* glsl */ `
uniform vec4 uAt;                // place, half size
uniform vec4 uSun;               // time since it burst (negative: still a knot), turn, heat, -
out vec2 vQ; out float vZ; flat out float vNm;
void main(){
  vec3 R = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), Up = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y);
  vec3 w = uAt.xyz+(R*position.x+Up*position.y)*uAt.w;
  vec4 vp = viewMatrix*vec4(w,1.); gl_Position = projectionMatrix*vp;
  vQ = position.xy; vZ = -vp.z-3.5; vNm = nightAt(uAt.xz);
}
`
const SUN_FRAG = /* glsl */ `
in vec2 vQ; in float vZ; flat in float vNm;
uniform vec4 uAt, uSun;
void main(){
  float r = length(vQ), u = uSun.x, an = atan(vQ.x,vQ.y)+uSun.y, px = max(fwidth(vQ.x),fwidth(vQ.y))*1.1;
  if(r>1.) discard;
  float seg = an/TAU*14., id = floor(seg+.5), off = (seg-id)*TAU/14.;       // angle from the nearest ray
  float even = mod(id,2.), hand = hash21(vec2(mod(id,14.),3.))-.5;
  off += .012*hand;
  float grow = u<0. ? 1. : 1.-exp(-u*26.), L = (even<.5?.99:.70+.10*hand)*grow;
  // the rays come loose from the middle and fly out as needles
  float from = u<0. ? 0. : smoothstep(.14,.72,u)*1.05, thin = u<0. ? 1. : 1.-smoothstep(.10,.70,u)*.72;
  float t = clamp((r-from)/max(L-from,.001),0.,1.);
  float w = .060*thin*(1.-t)*(u<0.?1.7:1.)*mix(1.,smoothstep(0.,.18,t),step(.01,from));
  float d = w-abs(sin(off))*r, in_ = clamp((L-r)/px,0.,1.)*clamp((r-from)/px+.5,0.,1.)*step(cos(off),2.);
  float ray = clamp(d/px+.5,0.,1.)*in_;
  float mid = clamp((d-w*.36)/px+.5,0.,1.)*in_, core = clamp((d-w*.66)/px+.5,0.,1.)*in_;
  float body = u<0. ? .30 : .20*(1.-smoothstep(.05,.42,u));
  float disc = clamp((body-r)/px+.5,0.,1.), discIn = clamp((body*.72-r)/px+.5,0.,1.);
  // chevrons, nested between the rays, run outward ahead of the fire
  float chev = 0.;
  if(u>=0.){
    float gap = abs(fract(seg)-.5)*TAU/14., k = (r-u*1.35)*13.+gap*r*46.;      // 0 at the middle of a gap
    chev = clamp((.20-abs(fract(k)-.5))/(px*13.)+.5,0.,1.)*step(-3.2,k)*step(k,1.)*step(.09,abs(sin(off)))*(1.-smoothstep(.28,.62,u))*step(.16,r);
  }
  float dots = 0.;
  if(u>=0.){ float R = u*1.9+.12; vec2 g = vec2((fract(seg*2.)-.5)*TAU/28.*r, r-R); float l = length(g); dots = clamp((.0065-abs(l-.031))/px+.5,0.,1.)+clamp((.012-l)/px+.5,0.,1.); dots *= 1.-smoothstep(.36,.60,u); }
  float a = clamp(max(max(ray,disc),max(chev,dots)),0.,1.); if(a<=0.) discard;
  float heat = uSun.z;
  vec3 day = mix(vec3(.80,.24,.13), vec3(.95,.72,.20), mid); day = mix(day, vec3(1.,.96,.82), max(core,discIn)); day = mix(day, vec3(.16,.11,.09), max(chev,dots)*(1.-ray));
  float rim = ray*(1.-clamp((d-px*1.2)/px+.5,0.,1.)); day = mix(day, vec3(.16,.11,.09), rim*(1.-disc));
  vec3 night = mix(vec3(1.15,.30,.09), vec3(1.7,1.05,.34), mid); night = mix(night, vec3(2.9,2.3,1.35), max(core,discIn)); night = mix(night, vec3(1.45,.85,.30), max(chev,dots)*(1.-ray));
  night *= .8+.45*heat;
  a *= mix(1., seen(vZ,1.), .8);
  oCol = vec4(mix(day,night,vNm)*a, a);
}
`

const quadWith = (name: string, data: number[], size: number) => {
  const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry()
  g.index = q.index
  g.setAttribute('position', q.attributes.position)
  g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), size))
  g.instanceCount = data.length / size
  return g
}

export class Xich {
  private t0 = -99
  private last = 0
  private x = 0; private y = 0; private z = 0; private r = 0
  private beat = 0
  private far = 8
  private spin = 0
  private heat = 0
  private floor = [0, 0]
  /** which foe holds each chain (enemy id, -1 a spear, -2 nobody) */
  private who = new Int32Array(CHAINS)
  private spear: number[] = []

  private wheels: THREE.Mesh
  private chains: THREE.Mesh
  private sun: THREE.Mesh
  private uW = [new THREE.Vector4(), new THREE.Vector4()]
  private uN = [new THREE.Vector4(), new THREE.Vector4()]
  private uK = new THREE.Vector4()
  private uEnd = Array.from({ length: CHAINS }, () => new THREE.Vector4())
  private uPitch = new Float32Array(CHAINS)
  private uHub = new THREE.Vector4()
  private uBeat = new THREE.Vector4()
  private uAt = new THREE.Vector4()
  private uSun = new THREE.Vector4()

  constructor(private p: Press) {
    const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => {
      const q = new THREE.Mesh(g, m)
      q.frustumCulled = false; q.visible = false; q.renderOrder = order
      p.stage.fx.add(q)
      return q
    }
    this.wheels = add(drumGeometry(),
      paint(p.stage, { vert: WHEEL_VERT, frag: WHEEL_FRAG, uniforms: { uW: { value: this.uW }, uN: { value: this.uN }, uK: { value: this.uK } } }), 3)
    // every second link lies on top of its neighbours, so the chain looks threaded
    const links: number[] = []
    for (let c = 0; c < CHAINS; c++) {
      links.push(c, -1)
      for (const odd of [0, 1]) for (let i = odd; i < LINKS; i += 2) links.push(c, i)
    }
    this.chains = add(quadWith('aLink', links, 2),
      paint(p.stage, { vert: CHAIN_VERT, frag: CHAIN_FRAG, uniforms: { uEnd: { value: this.uEnd }, uPitch: { value: this.uPitch }, uHub: { value: this.uHub }, uBeat: { value: this.uBeat } } }), 4)
    this.sun = add(new THREE.PlaneGeometry(2, 2), paint(p.stage, { vert: SUN_VERT, frag: SUN_FRAG, uniforms: { uAt: { value: this.uAt }, uSun: { value: this.uSun } } }), 7)
  }

  cast(x: number, y: number, z: number, r: number) {
    const p = this.p
    Object.assign(this, { t0: p.now, last: 0, x, y, z, r, beat: 0, far: 9.6, spin: 0, heat: 0 })
    this.floor[0] = this.floor[1] = y
    this.who.fill(-2); this.uPitch.fill(0)
    this.spear.length = 0
    p.gr.put('san', x, y, z, { ink: 'vang', r1: r * 1.04, life: BURST + 0.1, turn: 0.25 })
    p.shock(x, y, z, r, 'vang', 0.5)
    p.jolt(0.16); p.glow(x, y + 2.5, z, 13, 0.8, 3.8, WARM)
    const cam = p.stage.camera.matrixWorld.elements, a0 = Math.atan2(cam[2], cam[0])
    for (let i = 0; i < SPEARS.length; i++) {
      const a = a0 + SPEARS[i], sx = x + Math.cos(a) * r * 0.94, sz = z + Math.sin(a) * r * 0.94, sy = p.top(sx, sz), at = 0.02 + [0, 4, 2, 3, 1, 5][i] * 0.06, tilt = 0.2
      this.spear.push(sx, sy, sz)
      p.sh.put('giao', sx + Math.cos(a) * 3, sy + 17, sz + Math.sin(a) * 3, sx, sy, sz, 0.17, at)
      const hit = at + 0.17
      p.sp.stamp('vat', 'giao', 'vang').at(sx, sy - 0.4, sz).along(-Math.cos(a) * tilt, -1, -Math.sin(a) * tilt, 0.22).foot(-1).size(2.7).life(BURST - hit + 0.35, 0.9).after(hit).put()
      p.sp.stamp('sang', 'tia', 'vang').at(sx, sy + 0.4, sz).size(2.6, 0.9).life(0.34, 0.4).after(hit).put()
      p.dot(sx, sy, sz, 1.7, 'vang', 0.55, hit)
      p.slivers(6, 'vang', sx, sy + 0.3, sz, 9, 0.2, 0.4, 0.8, hit)
      if (p.wet(sx, sz)) p.splash(sx, sy, sz, 1, hit)
      else p.dust(3, sx, sy, sz, 0.3, 2.6, 0.5, 0.6, 'bui', hit)
    }
  }

  private pulse(n: number) {
    const p = this.p, { x, y, z, r } = this
    this.heat = 1
    p.gr.put('vong', x, y, z, { ink: 'vang', r0: 0.8, r1: r * 0.95, life: 0.5, p: [0.09, 0, 0] })
    p.jolt(0.1 + n * 0.03)
    p.glow(x, y + 2.4, z, 10, 0.9 + n * 0.15, 0.4, WARM)
    for (const k of [-1, 1]) p.slivers(3 + n * 0.5, 'vang', x + k * (this.far - 1), y + 0.4, z + 0.6, 7, 0.17, 0.4, 0.8)
  }

  private burst() {
    const p = this.p, { x, y, z, r } = this, s = p.sp
    p.flash(0.62, [1, 0.88, 0.58], 0.08); p.jolt(1.25)
    p.glow(x, y + 3, z, 24, 3.4, 1.3, WARM); p.glow(x, y + 1.5, z, 13, 2.2, 0.6, [1, 0.4, 0.14])
    p.gr.put('mat', x, y, z, { ink: 'vang', r0: 1, r1: r * 1.2, life: 1.5, angle: 0.22, p: [0.085] })
    p.shock(x, y, z, r * 1.75, 'son', 0.75)
    // the bands of the drum face race outward one behind the other
    for (const [row, reps, r1, late, life] of [[5, 5, 1.5, 0.05, 1.3], [4, 3, 1.95, 0.13, 1.6], [0, 3, 2.5, 0.24, 1.9], [7, 6, 2.75, 0.42, 1.7]] as const) {
      p.gr.put('bang', x, y, z, { ink: 'vang', r0: 1.2, r1: r * r1, life, after: late, turn: row === 0 ? 0.5 : -0.3, p: [row, reps, 0.55] })
    }
    p.gr.put('chay', x, y, z, { ink: 'lua', r0: 0.4, r1: r * 0.55, life: 5, after: 0.1 })
    p.slivers(46, 'vang', x, y + 2.6, z, 30, 0.42, 0.75, 0.25)
    // the chains fly to pieces
    for (let i = p.n(26); i > 0; i--) {
      const a = rnd(0, TAU), v = rnd(6, 15)
      s.stamp('vat', 'mat2', 'dongNong').at(x + Math.cos(a), y + 2, z + Math.sin(a)).vel(Math.cos(a) * v, rnd(5, 14), Math.sin(a) * v).grav(22).drag(0.7).tumble(rnd(-16, 16), y + 0.05).size(rnd(0.3, 0.5)).life(rnd(1.2, 2), 0.7).put()
    }
    for (let i = p.n(110); i > 0; i--) {
      const a = rnd(0, TAU), q = Math.sqrt(Math.random()) * r * 1.15, e = rnd(0.08, 0.2)
      s.stamp('sang', Math.random() < 0.65 ? 'tan' : 'manh', 'tan').at(x + Math.cos(a) * q * 0.7, y + rnd(0.2, 3), z + Math.sin(a) * q * 0.7).vel(Math.cos(a) * rnd(1, 7), rnd(2, 8), Math.sin(a) * rnd(1, 7))
        .drag(1.5).grav(-1.3).sway(0.8).roll(a, rnd(-3, 3)).size(e * 0.6, e).life(rnd(1.3, 3.6), -0.55).after(rnd(0, 0.35)).put()
    }
    p.dust(14, x, y, z, 1.5, 15, 1.2, 1)
  }

  update(dt: number, st: GameState) {
    const p = this.p, t = p.now - this.t0
    const on = t >= 0 && t < END
    if (!on) { this.wheels.visible = this.chains.visible = this.sun.visible = false; return }
    const { x, y, z } = this, before = this.last
    this.last = t
    while (this.beat < BEATS.length && t >= BEATS[this.beat][0]) this.pulse(this.beat++)
    if (before < BURST && t >= BURST) this.burst()
    if (before < SLAM - 0.28 && t >= SLAM - 0.28) this.gather()
    this.heat = damp(this.heat, 0, 7, dt)

    // the drums: they stand on edge half turned to the eye, roll in, then swing round into one
    const cam = p.stage.camera.matrixWorld.elements
    const rx = cam[0], rz = cam[2], n = Math.hypot(rx, rz) || 1, ax = rx / n, az = rz / n        // to the right on screen
    const slam = smooth(SLAM, BURST, t), goal = this.beat ? BEATS[this.beat - 1][1] : 9.6
    const far0 = this.far
    this.far = slam > 0 ? lerp(BEATS[BEATS.length - 1][1], 0, slam * slam) : damp(this.far, goal, 11, dt)
    this.spin += (far0 - this.far) / WHEEL_R + dt * (0.8 + t * 0.9)
    const after = t - BURST, size = WHEEL_R * (0.86 + 0.14 * smooth(0.1, 0.5, t)) * (1 + 0.05 * this.heat) * (after > 0 ? 1 + 1.5 * (1 - Math.exp(-after * 5)) : 1)
    for (const i of [0, 1]) {
      const k = i ? 1 : -1, wx = x + ax * k * this.far, wz = z + az * k * this.far
      this.floor[i] = damp(this.floor[i], p.top(wx, wz), 9, dt)
      const a = lerp(0.92, 0, slam), up = lerp(this.floor[i] + size * 1.02, y + HIGH, slam)
      this.uW[i].set(wx, up, wz, size)
      // toward the eye, then tipped up to face it
      const fx = -az * Math.cos(a) - ax * k * Math.sin(a), fz = ax * Math.cos(a) - az * k * Math.sin(a), tip = slam * 0.72
      this.uN[i].set(fx * Math.cos(tip), Math.sin(tip), fz * Math.cos(tip), this.spin * -k)
    }
    this.uK.set(smooth(0.12, 0.5, t), this.heat * 0.8 + slam + (after > 0 ? 1 : 0), after > 0 ? smooth(0, 0.5, after) : 0, 0)
    this.wheels.visible = t > 0.12 && after < 0.5

    // chains: one for each held foe, the rest go to the spears so that there is always a star of them
    const hub = 2.5 + 0.25 * Math.sin(t * 3)
    this.uHub.set(x, y + hub, z, t)
    this.uBeat.set(this.beat ? t - BEATS[this.beat - 1][0] : 9, 0.15 + this.heat * 0.6 + slam * 1.4, after > 0 ? smooth(0, 0.16, after) : 0, 0)
    this.chains.visible = t > BIND - 0.12 && after < 0.16
    if (this.chains.visible && after < 0) this.hold(st, t)

    // the knot, then the burst
    this.sun.visible = t > BIND - 0.1 && after < 0.8
    if (after < 0) { this.uAt.set(x, y + hub, z, (0.75 + 0.55 * smooth(BIND, SLAM, t) + this.heat * 0.45) * smooth(BIND - 0.1, BIND + 0.1, t) * (1 + slam)); this.uSun.set(-1, t * 1.4 + t * t * 0.3, 0.5 + this.heat, 0) }
    else { this.uAt.set(x, y + HIGH, z, 11.5); this.uSun.set(after, 0.1 + after * 0.12, 1 - smooth(0, 0.5, after), 0) }
  }

  /** light runs back into the middle just before the clap */
  private gather() {
    const p = this.p, { x, y, z, r } = this
    for (let i = p.n(34); i > 0; i--) {
      const a = rnd(0, TAU), q = rnd(0.6, 1.1) * r, T = rnd(0.2, 0.34), h = rnd(-1, 3)
      p.sp.stamp('sang', 'manh', 'vang').at(x + Math.cos(a) * q, y + 2.8 + h, z + Math.sin(a) * q).vel(-Math.cos(a) * q / T, -h / T, -Math.sin(a) * q / T).streak(0.02).wide(0.7).size(0.05, 0.26).life(T, 0.95).put()
    }
  }

  private hold(st: GameState, t: number) {
    const { x, z, r } = this, end = this.uEnd
    let n = 0
    const own = CHAINS - HELD.length
    for (const e of st.enemies) {
      if (n >= own) break
      if (e.bound <= 0 || Math.hypot(e.x - x, e.z - z) > r + 3) continue
      if (this.who[n] !== e.id) { this.who[n] = e.id; end[n].w = t + (t < BIND + 0.1 ? n * 0.012 : 0); this.clank(e.x, e.y + 0.8, e.z, 0.16) }
      const v = end[n]
      v.x = e.x; v.y = e.y + e.air + 0.75; v.z = e.z
      this.uPitch[n] = 0.62
      n++
    }
    for (let i = n; i < own; i++) { this.uPitch[i] = 0; this.who[i] = -2 }
    for (let k = 0; k < HELD.length; k++) {
      const i = own + k, s = HELD[k] * 3
      if (this.who[i] !== -1) { this.who[i] = -1; end[i].w = Math.max(t, BIND + k * 0.03) }
      end[i].x = this.spear[s]; end[i].y = this.spear[s + 1] + 2.6; end[i].z = this.spear[s + 2]
      this.uPitch[i] = 0.84
    }
  }
  private clank(x: number, y: number, z: number, after: number) {
    this.p.sp.stamp('sang', 'sao', 'vang').at(x, y, z).size(0.2, 1).roll(rnd(0, 1)).life(0.2, 0.4).after(after).put()
    this.p.slivers(4, 'vang', x, y, z, 7, 0.18, 0.35, 0.5, after)
  }

  clear() { this.t0 = -99; this.wheels.visible = this.chains.visible = this.sun.visible = false }
}
