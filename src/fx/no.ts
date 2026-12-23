/**
 * Mưa Nỏ Thần: Kim Quy, the golden turtle who gave Cổ Loa its crossbow, swims over the target.
 *
 *   0.00  its shell is stamped on the sky plate by plate, from the middle out; feet and head unfold
 *   0.45  twenty-four golden bolts fall through it, and it flares as each one passes
 *   2.10  the plates part, drift and go as gold leaf
 *
 * The plates lie as they do on a real tortoise: five along the spine, four pairs beside them, a rim of
 * small ones. Every plate is a fan of triangles that knows how far its edge is, so all lines are
 * cut in the shader and stay sharp at any size.
 */
import * as THREE from 'three'
import { SPELL_T } from '../core/data.ts'
import type { SimEventOf } from '../core/types.ts'
import { TAU, damp, smooth } from '../core/math.ts'
import { paint } from './pool.ts'
import { WARM, pick, rnd, type Press } from './press.ts'

const { first: FIRST, last: LAST } = SPELL_T.no
const PART = LAST + 0.12, END = PART + 0.95
/** height over the target */
const HIGH = 10.5

type P2 = [number, number]
const enum Part { Plate, Sun, Rim, Limb, Head }

function shell() {
  const pos: number[] = [], mid: number[] = [], edge: number[] = [], key: number[] = [], hinge: number[] = []
  let seed = 0
  /** `order` 0..1 = when it is stamped; `piv` = joint x, z, swing, phase */
  const plate = (pts: P2[], part: Part, order: number, piv = [0, 0, 0, 0]) => {
    let cx = 0, cz = 0
    for (const q of pts) { cx += q[0] / pts.length; cz += q[1] / pts.length }
    seed = (seed * 7.13 + 0.37) % 1
    const lift = part >= Part.Limb ? -0.1 : 0.05
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length], ex = b[0] - a[0], ez = b[1] - a[1]
      const h = Math.abs((a[0] - cx) * ez - (a[1] - cz) * ex) / Math.hypot(ex, ez)
      for (const [q, e] of [[[cx, cz], 1], [a, 0], [b, 0]] as [P2, number][]) {
        const dome = part >= Part.Limb ? 0 : 0.34 * Math.max(0, 1 - q[0] ** 2 - (q[1] / 0.86) ** 2)
        pos.push(q[0], dome + lift * e, q[1]); mid.push(cx, cz); edge.push(e, h); key.push(order, part, seed, dome); hinge.push(...piv)
      }
    })
  }
  const oval = (a: number, b: number, deg: number): P2 => [Math.cos((deg * Math.PI) / 180) * a, Math.sin((deg * Math.PI) / 180) * b]
  const flip = (pts: P2[], k: number): P2[] => pts.map(([x, z]) => [x, z * k])
  // the spine
  const X = [0.79, 0.47, 0.16, -0.16, -0.47, -0.79], M = [0.63, 0.315, 0, -0.315, -0.63], N = 0.14, W = 0.27
  for (let i = 0; i < 5; i++) {
    const a = i ? N : 0.2, b = i < 4 ? N : 0.2
    plate([[X[i], a], [M[i], W], [X[i + 1], b], [X[i + 1], -b], [M[i], -W], [X[i], -a]], i === 2 ? Part.Sun : Part.Plate, Math.abs(i - 2) * 0.16)
  }
  // the ribs
  const inn = (d: number) => oval(0.82, 0.67, d)
  for (const k of [1, -1]) {
    plate(flip([[X[0], 0.2], [M[0], W], [X[1], N], [M[1], W], inn(62), inn(45), inn(30), inn(17)], k), Part.Plate, 0.42)
    plate(flip([[M[1], W], [X[2], N], [M[2], W], inn(91), inn(76), inn(62)], k), Part.Plate, 0.28)
    plate(flip([[M[2], W], [X[3], N], [M[3], W], inn(120), inn(105), inn(91)], k), Part.Plate, 0.33)
    plate(flip([[M[3], W], [X[4], N], [M[4], W], [X[5], 0.2], inn(163), inn(150), inn(135), inn(120)], k), Part.Plate, 0.48)
  }
  // the rim, toothed like the edge of a drum band
  const RIM = 26
  for (let i = 0; i < RIM; i++) {
    const a = (i / RIM) * 360, b = ((i + 1) / RIM) * 360, m = (a + b) / 2
    plate([inn(a), oval(1, 0.85, a), oval(1.075, 0.925, m), oval(1, 0.85, b), inn(b)], Part.Rim, 0.55 + 0.45 * (1 - Math.abs(m - 180) / 180))
  }
  // feet with their claws, head, tail
  const FOOT: P2[] = [[-0.3, 0.1], [-0.08, 0.17], [0.12, 0.19], [0.32, 0.2], [0.25, 0.11], [0.41, 0.09], [0.29, 0.02], [0.43, -0.03], [0.28, -0.07], [0.37, -0.15], [0.2, -0.15], [0.02, -0.15], [-0.18, -0.12], [-0.32, -0.08]]
  const put = (pts: P2[], x: number, z: number, a: number, k: number, m: number): P2[] => pts.map(([u, v]) => { const q = v * m; return [x + (Math.cos(a) * u - Math.sin(a) * q) * k, z + (Math.sin(a) * u + Math.cos(a) * q) * k] })
  for (const k of [1, -1]) {
    plate(put(FOOT, 0.83, k * 0.79, k * 0.72, 1.12, -k), Part.Limb, 0.8, [0.6, k * 0.6, 0.34 * k, 0])
    plate(put(FOOT, -0.84, k * 0.72, k * 2.42, 0.86, k), Part.Limb, 0.9, [-0.62, k * 0.55, -0.3 * k, 2.2])
  }
  plate([[1, 0.13], [1.12, 0.17], [1.27, 0.2], [1.42, 0.14], [1.5, 0.04], [1.5, -0.04], [1.42, -0.14], [1.27, -0.2], [1.12, -0.17], [1, -0.13]], Part.Head, 1, [0.95, 0, 0.12, 1])
  plate([[-0.98, 0.09], [-0.98, -0.09], [-1.16, -0.06], [-1.36, 0.03], [-1.17, 0.05]], Part.Limb, 1, [-0.95, 0, 0.35, 0.6])
  const g = new THREE.BufferGeometry()
  for (const [name, data, n] of [['position', pos, 3], ['aMid', mid, 2], ['aEdge', edge, 2], ['aKey', key, 4], ['aHinge', hinge, 4]] as [string, number[], number][]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, n))
  return g
}

const VERT = /* glsl */ `
in vec2 aMid, aEdge; in vec4 aKey, aHinge;
uniform vec4 uAt;                // middle, half length
uniform vec4 uT;                 // time, heading, heat, time since the plates part
out float vE; out vec2 vQ; out float vZ;
flat out vec4 vK, vS;            // edge distance, part, seed, night; flash, gone, heat, -
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c,s,-s,c); }
void main(){
  float u = uT.x-aKey.x*.38; if(u<0.) GONE
  float in_ = 1.-pow(1.-min(u/.13,1.),2.);
  // stamped down from above
  vec2 q = aMid+(position.xz-aMid)*(1.5-.5*in_); float y = position.y+(1.-in_)*.22;
  if(aHinge.z!=0.) q = aHinge.xy+rot(aHinge.z*sin(uT.x*4.6+aHinge.w))*(q-aHinge.xy)*mix(.35,1.,min(u/.25,1.));
  // and at the end every plate goes its own way
  float f = max(0., uT.w-aKey.z*.2), go = f*f*2.2+f*.35;
  q = aMid+rot((aKey.z-.5)*go*5.)*(q-aMid)+normalize(aMid+vec2(.001))*go*.62;
  y += go*(.5+aKey.z*.5);
  q = rot(uT.y)*q;
  vec3 w = uAt.xyz+vec3(q.x, y, q.y)*uAt.w;
  vec4 vp = viewMatrix*vec4(w,1.); gl_Position = projectionMatrix*vp;
  vE = aEdge.x; vQ = position.xz; vZ = -vp.z;
  vK = vec4(aEdge.y*uAt.w, aKey.y, aKey.z, nightAt(uAt.xz));
  // light runs out over the shell from the middle, again and again
  float wave = exp(-pow((length(aMid)-fract(uT.x*1.5)*1.7)*4.5,2.));
  vS = vec4(max(1.-u/.24,0.)+wave*.35*uT.z, clamp(f*1.5,0.,1.), uT.z, 0.);
}
`
const FRAG = /* glsl */ `
in float vE; in vec2 vQ; in float vZ;
flat in vec4 vK, vS;
uniform vec4 uAt;
void main(){
  float d = vE*vK.x, px = max(fwidth(d), vZ*uPix*.8), kind = vK.y;      // world distance from the edge of the plate
  float n = texture(tNoise, vQ*.31+vK.z).g;
  if(n<vS.y*1.1) discard;
  #define LN(x,w) clamp(((w)-abs(x))/px+.5,0.,1.)
  #define IN(x) clamp((x)/px+.5,0.,1.)
  float rim_ = 1.-IN(d-.075), line = 0., solid = 0.;
  if(kind<.5){ line = max(LN(vE*vK.x-vK.x*.30,.028), LN(vE*vK.x-vK.x*.55,.022)); solid = IN(vE*vK.x-vK.x*.80); }
  else if(kind<1.5){
    // the sun of the drum sits on the middle plate
    vec2 q = vQ*uAt.w; float r = length(q), an = atan(q.y,q.x), sec = abs(fract(an/TAU*14.)-.5)*2., R = vK.x*.86;
    solid = max(IN(.17*R*(1.-r/R)-sin(sec*TAU/28.)*r)*IN(R-r), IN(R*.24-r)); line = LN(r-R*1.02,.02);
  } else if(kind<2.5) solid = max(LN(d-vK.x*.58,.035), IN(d-vK.x*.86));
  else if(kind<3.5){ line = LN(d-vK.x*.34,.02); vec2 g = fract(vQ*uAt.w*1.5+vec2(0.,floor(vQ.x*uAt.w*1.5)*.5))-.5; solid = IN(.10-length(g)/1.5)*IN(d-vK.x*.42); }
  else { line = LN(d-vK.x*.3,.02); vec2 e = vec2(vQ.x-1.33, abs(vQ.y)-.085)*uAt.w; float l = length(e); solid = max(IN(.10-l), LN(l-.17,.022)); }
  line = max(line, rim_);
  float nm = vK.w, hot = clamp(vS.x,0.,1.), a = max(max(line,solid), mix(.60,.46,nm)+hot*.35);
  float leaf = .78+.44*texture(tNoise, vQ*1.7).r+vS.z*.35;
  vec3 day = mix(mix(vec3(.93,.72,.27), vec3(.80,.27,.15), solid), vec3(.17,.12,.085), line); day = mix(day, vec3(1.,.95,.80), hot*.75*(1.-line));
  vec3 night = mix(vec3(.17,.035,.014), mix(vec3(1.55,.95,.34), vec3(1.9,1.35,.6), solid)*leaf, max(line,solid)); night = mix(night, vec3(2.3,1.55,.66), hot*.8);
  vec3 c = mix(day,night,nm);
  float burn = smoothstep(.10,.0,n-vS.y*1.1)*step(.001,vS.y); c = mix(c, mix(vec3(.90,.45,.12),vec3(2.5,1.5,.5),nm), burn);
  a *= seen(vZ,.6);
  oCol = vec4(c*a, a);
}
`

export class No {
  private t0 = -99
  private heat = 0
  private turn = 0
  private x = 0; private y = 0; private z = 0
  private mesh: THREE.Mesh
  private uAt = new THREE.Vector4()
  private uT = new THREE.Vector4()

  constructor(private p: Press) {
    this.mesh = new THREE.Mesh(shell(), paint(p.stage, { vert: VERT, frag: FRAG, uniforms: { uAt: { value: this.uAt }, uT: { value: this.uT } } }))
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5.5
    p.stage.fx.add(this.mesh)
  }

  cast(x: number, y: number, z: number, r: number) {
    const p = this.p
    Object.assign(this, { t0: p.now, heat: 0.4, turn: rnd(-0.5, 0.2), x: x + 1.3, y: y + HIGH, z: z - 1.9 })
    this.uAt.w = r * 0.86
    // the ground takes the pattern of the shell, a ring draws in
    p.gr.put('no', x, y, z, { ink: 'vang', r1: r, life: LAST + 0.5, turn: 0.35, p: [1] })
    p.gr.put('vong', x, y, z, { ink: 'vang', r0: r * 1.7, r1: r, life: FIRST, p: [0.07, 0, 0] })
    p.glow(x, y + 4, z, 14, 1, LAST + 0.6, WARM); p.jolt(0.12)
    p.gr.put('bang', x, y, z, { ink: 'vang', r0: r * 0.8, r1: r * 1.75, life: 1.3, after: LAST + 0.05, turn: -0.3, p: [4, 4, 0.5] })
    p.shock(x, y, z, r * 1.25, 'vang', 0.55, LAST)
    for (let i = p.n(46); i > 0; i--) {
      const a = rnd(0, TAU), q = Math.sqrt(Math.random()) * r * 0.95
      p.sp.stamp('xa', pick(['canh', 'tan', 'manh'] as const), 'vang').at(this.x + Math.cos(a) * q, this.y + rnd(0, 1.5), this.z + Math.sin(a) * q * 0.85).vel(Math.cos(a) * rnd(0.5, 3), rnd(-0.4, 1.8), Math.sin(a) * rnd(0.5, 3))
        .drag(1).grav(1.4).sway(0.6).tumble(rnd(-5, 5)).size(rnd(0.09, 0.24)).life(rnd(1, 2.3), -0.5).after(PART + rnd(0.1, 0.5)).put()
    }
  }

  /** a bolt goes through the shell on its way down */
  bolt(e: SimEventOf<'ban'>) {
    const k = (e.y - this.y) / (e.y - e.ty)
    if (this.p.now - this.t0 > END || k < 0 || k > 1) return
    this.heat = 1
    const x = e.x + (e.tx - e.x) * k, z = e.z + (e.tz - e.z) * k, at = e.dur * k
    this.p.sp.stamp('sang', 'cham', 'vang').at(x, this.y + 0.9, z).flat().size(0.25, 1.35).life(0.3, 0.3).after(at).put()
    this.p.slivers(2, 'vang', x, this.y + 0.6, z, 6, 0.15, 0.3, -0.6, at)
  }

  update(dt: number) {
    const t = this.p.now - this.t0
    this.mesh.visible = t >= 0 && t < END
    if (!this.mesh.visible) return
    this.heat = damp(this.heat, 0, 5, dt)
    this.turn += dt * (0.55 + this.heat * 0.5)
    // it swims: a slow figure over the target, rising as it leaves
    this.uAt.set(this.x + Math.sin(t * 1.1) * 0.5, this.y + 0.35 * Math.sin(t * 2.3) + 1.2 * smooth(PART, END, t), this.z + Math.cos(t * 1.1) * 0.4, this.uAt.w)
    this.uT.set(t, this.turn, this.heat, Math.max(0, t - PART))
  }
  clear() { this.t0 = -99; this.mesh.visible = false }
}
