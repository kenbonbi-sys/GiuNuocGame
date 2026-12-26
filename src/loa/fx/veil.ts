/**
 * Things of light, water and wind that have a shape in space: the sweep of a blade, a pillar, a rising halo, the crest of a
 * wave, a shell round a man, the wind before a charge. One small sheet of squares, bent by the card into each of them.
 *
 *   veil.put('chem', x, y, z, yaw, rgb, power, life, p, q)      goes by itself
 *   veil.hold('song', ...)                                     lives one frame; called again as long as it lasts
 */
import * as THREE from 'three'
import type { Stage } from '../../render/stage.ts'
import { U } from '../../render/uber.ts'
import { Ring, paint } from '../../fx/pool.ts'

type Rgb = readonly [number, number, number]
type Four = readonly [number, number, number?, number?]
/**
 * What p (four numbers) and q (three) mean:
 *   chem   radius, span in radians (its sign is the way it goes), width as a share of the radius, tilt   | how high the outer edge rides, the share of its life it takes
 *   cot    radius, height, turn, radius at birth as a share                                             | how fast it climbs
 *   vanh   radius, how high it climbs, thickness, radius at birth as a share
 *   song   half width, height, how far it has come 0..1, matter: 0 light and wind, 1 water, 2 earth
 *   vom    radius, 0..1 how much it is there, 1 = the plates of the turtle
 *   mui    half width, length, height, 0..1 how much it is there
 */
const KIND = { chem: 0, cot: 1, vanh: 2, song: 3, vom: 4, mui: 5 } as const
export type VeilKind = keyof typeof KIND

const VERT = /* glsl */ `
in vec4 a0;   // place, birth time
in vec4 a1;   // kind, life, yaw, power
in vec4 a2;   // p
in vec4 a3;   // colour, seed
in vec4 a4;   // q, -
out vec2 vU; out vec3 vW, vN; out float vZ; flat out vec4 vA, vP, vC, vQ; flat out float vNm;
void main(){
  float t = uTime-a0.w, k = t/a1.y, kind = a1.x;
  if(!(k>=0. && k<1.)) GONE
  float u = position.x, v = position.y, lat = u*2.-1., e = 1.-pow(1.-k,3.);
  vec3 fw = vec3(sin(a1.z),0.,cos(a1.z)), rt = vec3(cos(a1.z),0.,-sin(a1.z)), w = a0.xyz, n = vec3(0.,1.,0.);
  if(kind==0.){
    float a = (u-.5)*a2.y, r = a2.x*(1.-a2.z*(1.-v))*(.93+.07*e);
    w += (fw*cos(a)+rt*sin(a))*r; w.y += sin(a)*r*a2.w+a4.x*(v-.5);
  } else if(kind==1.){
    float a = u*TAU+a2.z*t, r = a2.x*mix(a2.w,1.,e)*(1.-.18*v);
    n = vec3(cos(a),0.,sin(a)); w += n*r; w.y += v*a2.y*min(1.,k*a4.x);
  } else if(kind==2.){
    float a = u*TAU; n = vec3(cos(a),0.,sin(a)); w += n*a2.x*mix(a2.w,1.,e); w.y += a2.y*e+(v-.5)*a2.z;
  } else if(kind==3.){
    // up the long back, over the crest, down inside the curl
    float y, z;
    if(v<.6){ float q = v/.6; z = -2.5+2.5*q; y = pow(q,1.9); }
    else { float q = (v-.6)/.4*2.5; z = .46*sin(q); y = 1.-.40*(1.-cos(q)); }
    float env = smoothstep(0.,.12,a2.z)*(1.-smoothstep(.82,1.,a2.z)), h = a2.y*env*pow(max(1.-lat*lat*.96,0.),.42);
    h *= .84+.22*sin(lat*7.+uTime*3.1)+.12*sin(lat*17.-uTime*5.3);
    w += rt*lat*a2.x*(.94+.06*env)+fw*(z*h*.95-lat*lat*a2.x*.42); w.y += y*h;
  } else if(kind==4.){
    float a = u*TAU, b = v*1.5708; n = vec3(cos(b)*cos(a), sin(b), cos(b)*sin(a));
    w += n*vec3(1.,.86,1.)*a2.x*(.86+.14*a2.y);
  } else {
    float s = abs(lat);
    w += rt*lat*a2.x-fw*pow(s,1.5)*a2.y; w.y += v*a2.z*(1.-.62*s)*(.35+.65*a2.w); n = normalize(rt*lat*1.4+fw+vec3(0.,.3,0.));
  }
  vec4 vp = viewMatrix*vec4(w,1.);
  gl_Position = projectionMatrix*vp;
  vU = vec2(u,v); vW = w; vN = n; vZ = -vp.z-.25; vA = vec4(kind,k,t,a1.w); vP = a2; vC = a3; vQ = a4; vNm = nightAt(a0.xz);
}
`
const FRAG = /* glsl */ `
in vec2 vU; in vec3 vW, vN; in float vZ; flat in vec4 vA, vP, vC, vQ; flat in float vNm;
void main(){
  float kind = vA.x, k = vA.y, t = vA.z, u = vU.x, v = vU.y, sd = vC.w, a = 0., cover = .3;
  vec3 c = vC.rgb, hot = mix(c, vec3(1.7,1.6,1.4), .6), rd = normalize(vW-uCam);
  if(kind==0.){
    // the head runs along the arc, behind it the light tears into threads
    float q = min(k/max(vQ.y,.01),1.), h = (1.-(1.-q)*(1.-q))*1.12, d = h-u; if(d<0.) discard;
    float n = texture(tNoise, vec2(u*.9+sd, v*1.4+sd*3.)).g, fade = 1.-smoothstep(.35,1.,k), tail = exp(-d*(1.6+4.*k))*smoothstep(0.,.05,d);
    // the edge is a hair at the end of the trail and broad where the steel is now
    float m = texture(tNoise, vec2(u*2.6-sd, v*3.1)).g, th = smoothstep(.34,.70, n*.6+m*.35+v*.30-.30*(1.-tail)), thin = mix(.03,.30,tail*tail), edge_ = smoothstep(1.-thin*1.6,1.-thin*.55,v)*smoothstep(1.,1.-thin*.3,v);
    a = tail*fade*(v*v*1.05*th+edge_*(.6+.55*m)); c = mix(c, hot, edge_*tail); cover = .3;
  } else if(kind==1.){
    float n = texture(tNoise, vec2(u*3.+sd, v*.35-t*.55)).g, m = texture(tNoise, vec2(u*8., v*.12-t*.9+sd)).g, face = abs(dot(normalize(vN.xz),normalize(rd.xz)));
    float env = smoothstep(0.,.10,k)*(1.-smoothstep(.42,1.,k));
    a = pow(1.-v,1.7)*env*(.22+.9*smoothstep(.42,.74,n*.6+m*.5))*smoothstep(0.,.55,face)*.62; c = mix(c, hot, pow(1.-v,3.)*.6); cover = .15;
  } else if(kind==2.){
    // a curtain that hangs from a bright lip and is torn into threads below it
    float n = texture(tNoise, vec2(u*3.+sd, t*.25)).g, m = texture(tNoise, vec2(u*9.-sd, v*.25+t*.5)).g, env = smoothstep(0.,.08,k)*(1.-smoothstep(.40,1.,k)), lip = smoothstep(.62,.80,v)*smoothstep(1.,.84,v), face = abs(dot(normalize(vN.xz),normalize(rd.xz)));
    a = (lip*.8*smoothstep(.30,.62,n*.7+m*.4)+smoothstep(0.,.8,v)*step(v,.86)*.5*smoothstep(.42,.72,m*.7+n*.4))*env*(.45+.55*face); c = mix(c,hot,lip*.6); cover = .2;
  } else if(kind==3.){
    float lat = u*2.-1., n = texture(tNoise, vec2(lat*vP.x*.10+sd, v*.42-t*.0-uTime*.55)).g, m = texture(tNoise, vec2(lat*vP.x*.24-sd, v*1.1-uTime*.9)).g;
    float env = smoothstep(0.,.12,vP.z)*(1.-smoothstep(.80,1.,vP.z)), side_ = smoothstep(1.,.80,abs(lat)+(m-.5)*.16), foot = smoothstep(.02,.40,v+(n-.5)*.34);
    float crest = smoothstep(.46,.66, v+(m-.5)*.42);
    if(vP.w>.5 && vP.w<1.5){
      // water: green glass where it is thin, combed with foam, white where it breaks
      float fine_ = texture(tNoise, vec2(lat*vP.x*.55+sd, v*2.2-uTime*1.3)).g, foam = max(crest*smoothstep(.34,.60,m*.6+fine_*.4+.14*smoothstep(.62,1.,v)), smoothstep(.60,.74,n*.7+m*.4)*.8);
      vec3 deep = mix(vec3(.10,.30,.33), vec3(.05,.16,.22), vNm), thin = mix(vec3(.34,.66,.64), vec3(.12,.42,.48), vNm);
      vec3 body = mix(deep, thin, smoothstep(.15,.72,v)*(.6+.6*n)); c = mix(body, mix(vec3(.93,.96,.95), vec3(.50,.76,.90), vNm)*(.72+.42*fine_), foam);
      a = mix(.80,.97,foam)*env*side_*foot; cover = 1.;
    } else if(vP.w>1.5){
      a = smoothstep(.28,.70,n*.6+m*.5+.1*crest)*env*side_*foot*.8; c = c*mix(.7,1.15,m); cover = 1.;
    } else {
      float th = smoothstep(.40,.72, n*.55+m*.55);
      a = (th*.5*foot+crest*smoothstep(.95,.7,v)*.55)*env*side_; c = mix(c,hot,crest*th*.7); cover = .3;
    }
  } else if(kind==4.){
    float f = 1.-abs(dot(normalize(vN),rd)), rim = pow(clamp(f,0.,1.),2.6), n = texture(tNoise, vec2(u*2.+uTime*.05,v*.7-uTime*.12)).g, plates = 0.;
    if(vP.z>.5){
      // six-sided plates, laid over the dome in rings
      vec2 q = vec2(u*18., v*5.2), s = vec2(1.,1.7320508), g = mod(q,s)-s*.5, h = mod(q-s*.5,s)-s*.5; vec2 o = abs(dot(g,g)<dot(h,h)?g:h);
      float d = .5-max(o.x, dot(o, vec2(.5,.8660254))); plates = smoothstep(.075,.02,d)*.75+smoothstep(.13,.5,d)*.10;
    }
    a = (rim*.85+plates*(.35+.65*f)+.05+.10*n*f)*vP.y*smoothstep(0.,.06,v+.02); c = mix(c,hot,rim*.45); cover = .2;
  } else {
    float lat = abs(u*2.-1.), n = texture(tNoise, vec2(lat*.9-uTime*1.6+sd, v*.6)).g;
    a = smoothstep(.34,.74,n+.32*(1.-v)-.18*lat)*(1.-v)*(1.-lat*.8)*vP.w*.85; c = mix(c,hot,pow(1.-v,2.)*(1.-lat)*.8); cover = .3;
  }
  a *= vA.w*seen(vZ,.5);
  if(a<.004) discard;
  oCol = vec4(c*a, a*cover);
}
`

const SU = 40, SV = 7, LOOSE = 84, HELD = 28, STRIDE = 20

export class Veil {
  readonly mesh: THREE.Mesh
  private ring: Ring
  private n = 0
  private was = 0

  constructor(stage: Stage) {
    const pos: number[] = [], idx: number[] = []
    for (let j = 0; j <= SV; j++) for (let i = 0; i <= SU; i++) pos.push(i / SU, j / SV, 0)
    for (let j = 0; j < SV; j++) for (let i = 0; i < SU; i++) { const q = j * (SU + 1) + i; idx.push(q, q + 1, q + SU + 1, q + 1, q + SU + 2, q + SU + 1) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
    this.ring = new Ring(g, paint(stage, { vert: VERT, frag: FRAG }), [LOOSE, HELD], STRIDE, 5.5)
    this.mesh = this.ring.mesh
  }

  private write(i: number, kind: VeilKind, x: number, y: number, z: number, yaw: number, rgb: Rgb, power: number, born: number, life: number, p: Four, q0: number, q1: number, seed: number) {
    const d = this.ring.data
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = born
    d[i + 4] = KIND[kind]; d[i + 5] = life; d[i + 6] = yaw; d[i + 7] = power
    d[i + 8] = p[0]; d[i + 9] = p[1]; d[i + 10] = p[2] ?? 0; d[i + 11] = p[3] ?? 0
    d[i + 12] = rgb[0]; d[i + 13] = rgb[1]; d[i + 14] = rgb[2]; d[i + 15] = seed
    d[i + 16] = q0; d[i + 17] = q1
  }
  put(kind: VeilKind, x: number, y: number, z: number, yaw: number, rgb: Rgb, power: number, life: number, p: Four, q0 = 0, q1 = 0, after = 0) {
    const born = U.uTime.value + after
    this.write(this.ring.next(born + life), kind, x, y, z, yaw, rgb, power, born, life, p, q0, q1, Math.random())
  }

  begin() { this.n = 0 }
  hold(kind: VeilKind, x: number, y: number, z: number, yaw: number, rgb: Rgb, power: number, p0: number, p1: number, p2 = 0, p3 = 0, seed = 0) {
    if (this.n >= HELD) return
    P[0] = p0; P[1] = p1; P[2] = p2; P[3] = p3
    this.write((LOOSE + this.n++) * STRIDE, kind, x, y, z, yaw, rgb, power, 0, 1e7, P, 0, 0, seed)
  }

  flush() {
    if (this.n || this.was) {
      for (let i = this.n; i < this.was; i++) this.ring.data[(LOOSE + i) * STRIDE + 5] = 0
      this.ring.touch(1, this.n > 0); this.was = this.n
    }
    this.ring.flush()
  }
  clear() { this.ring.clear(); this.ring.touch(0, false); this.ring.touch(1, false); this.n = this.was = 0 }
}
const P: [number, number, number, number] = [0, 0, 0, 0]
