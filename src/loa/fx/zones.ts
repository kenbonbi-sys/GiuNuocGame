/**
 * What lies on the ground as long as it lasts: where a great blow is about to land, ground on fire, the ring of a rallying
 * cry. Written anew every frame by whoever knows about it. Drawn like src/fx/ground.ts: a box round the place, and every
 * pixel finds out for itself which point of the land it shows.
 */
import * as THREE from 'three'
import type { Stage } from '../../render/stage.ts'
import { U } from '../../render/uber.ts'
import { Ring, paint } from '../../fx/pool.ts'

/**
 * nguy   a blow is coming: `k` 0..1 how near it is, filled when it lands
 * lan    the same along a lane: dx, dz, length
 * chay   burning ground, `k` how much of it burns
 * hich   the drum band of a rallying cry
 * lanh   rings of healing that run outward
 * khieu  arrows that run inward: come here
 * vach   the way of a great shot, a streak that fades: dx, dz, length
 * mua    where a rain of bolts comes down
 */
const KIND = { nguy: 0, lan: 1, chay: 2, hich: 3, lanh: 4, khieu: 5, vach: 6, mua: 7 } as const
export type ZoneKind = keyof typeof KIND
/**
 * And what goes by itself, once printed. The prints of src/fx/ground.ts, made for bare terraces, for a land where grass stands:
 * vong   a ring that runs outward (or inward): `p` its weight
 * nut    cracks from the middle: `p` how many
 * sem    burnt ground
 * bang   a band of the drum, growing: `p` its row
 * mat    the sun of the drum
 */
const MARK = { vong: 8, nut: 9, sem: 10, bang: 11, mat: 12 } as const
export type MarkKind = keyof typeof MARK

const VERT = /* glsl */ `
in vec4 a0;   // middle, radius or half width
in vec4 a1;   // kind, k, strength, seed
in vec4 a2;   // direction x, z, length, -; of marks: first radius, p, turn a second, birth time
in vec4 a3;   // colour, life of a mark
flat out vec4 v0, v1, v2, v3;
void main(){
  if(a1.z<=0.) GONE
  v0 = a0; v1 = a1; v2 = a2; v3 = a3;
  if(a3.w>0.){ float t = uTime-a2.w; v1.y = t/a3.w; v2.w = t; if(!(v1.y>=0. && v1.y<1.)) GONE v0.w = max(a0.w,a2.x); }
  bool lane = a1.x==1. || a1.x==6.;
  float R = v0.w*1.12+.5; vec3 c = a0.xyz, p = position*vec3(R, v0.w>6.||lane ? 9. : 3.2, R);
  if(lane){ c.xz += a2.xy*a2.z*.5; p.xz = a2.xy*position.z*(a2.z*.5+1.)+vec2(a2.y,-a2.x)*position.x*R; }
  gl_Position = projectionMatrix*viewMatrix*vec4(c+p,1.);
}
`
const FRAG = /* glsl */ `
flat in vec4 v0, v1, v2, v3;
float px;
float ln(float x, float w){ return clamp((w-abs(x))/px+.5, 0., 1.); }
float inn(float x){ return clamp(x/px+.5, 0., 1.); }
float motif(float row, float u, float v, float w){
  if(v<=0.||v>=1.) return 0.;
  float lod = log2(max(1., 128.*px/w));
  return smoothstep(.25,.75, textureLod(tBand, vec2(-u, (row+mix(.03,.97,1.-v))/8.), lod).r);
}
void main(){
  vec2 uv = gl_FragCoord.xy*uPx; float dz = texture(tDepth, uv).r;
  vec4 h = uInvVP*vec4(uv*2.-1., dz*2.-1., 1.); vec3 wp = h.xyz/h.w, rd = normalize(wp-uCam);
  if(rd.y>-.002) discard;
  float lvl = uWaterY; bool wet = dz>=1. || wp.y<lvl;
  if(wet) wp = uCam+rd*((lvl-uCam.y)/rd.y);
  vec3 nn = cross(dFdx(wp), dFdy(wp)); float up = wet ? 1. : smoothstep(.45,.75, abs(nn.y)/max(length(nn),1e-9));
  px = length(wp-uCam)*uPix*1.15;
  float kind = v1.x, k = v1.y, sd = v1.w, R = v0.w; vec2 q = wp.xz-v0.xz; float r = length(q), rr = r/R, an = atan(q.y,q.x), tu = an/TAU;
  bool lane = kind==1. || kind==6.;
  if(abs(wp.y-v0.y)>(R>6.||lane?9.:3.2)) discard;
  float nm = nightAt(wp.xz), n = texture(tNoise, wp.xz*.11+sd).g, m = texture(tNoise, wp.xz*.33-sd).g, a = 0., dark = 0., cover = .55; vec3 c = v3.rgb;
  if(kind==0.){
    if(rr>1.06) discard;
    // the edge stands from the first moment, and the inside fills up to it
    float fill = k*k*(3.-2.*k), edge_ = max(ln(r-R+.09,.10), ln(r-R*.90,.028)), front = smoothstep(.22,.0,abs(rr-fill))*step(rr,fill+.02);
    float teeth = inn(R*.075*(1.-abs(fract(tu*round(R*3.4))-.5)*2.)-(R*.985-r-.12))*inn(R-.12-r);
    a = max(edge_*.95, teeth*.7); a = max(a, step(rr,fill)*(.20+.16*smoothstep(.45,.6,m))+front*.45); dark = step(rr,1.)*.30; c *= mix(.92,1.,nm)*(1.+.5*front+.35*edge_*k);
  } else if(kind==1.){
    float u = dot(q,v2.xy), s = dot(q,vec2(v2.y,-v2.x)), L = v2.z; if(u<-.4||u>L+.4||abs(s)>R*1.05) discard;
    float fill = k*k*(3.-2.*k)*L, ed = max(ln(abs(s)-R+.08,.09), max(ln(u-L,.10), ln(u,.06)))*inn(R-abs(s)+.05);
    float ch = abs(fract((u-abs(s)*.9)/2.6-uTime*1.5)-.5);
    a = max(ed*.9, step(u,fill)*(.18+.12*smoothstep(.45,.6,m))); a = max(a, clamp((.11-ch)*2.6/px+.5,0.,1.)*.55*smoothstep(R,R*.75,abs(s))); a = max(a, smoothstep(1.1,0.,abs(u-fill))*step(u,fill)*.4); dark = .26;
  } else if(kind==2.){
    // charred earth with fire creeping over it
    float e = rr+(n-.5)*.55+(m-.5)*.22; if(e>1.1) discard;
    float in_ = smoothstep(1.02,.82,e), flow = texture(tNoise, wp.xz*.23+vec2(uTime*.10,-uTime*.16)).g*.6+texture(tNoise, wp.xz*.55-vec2(uTime*.13,uTime*.21)).g*.5;
    float hot = smoothstep(.50,.70,flow)*in_*k, edge_ = smoothstep(.22,.0,abs(e-.88))*k*smoothstep(.35,.6,flow+.1);
    a = max(hot*.8, edge_*.72); dark = in_*.72; c = mix(c*vec3(.95,.72,.5), c*1.3+vec3(.25,.24,.05), smoothstep(.55,.76,flow)); cover = .5;
  } else if(kind==3.){
    if(rr>1.05) discard;
    float w = clamp(R*.13,.7,1.3), ba = motif(4., (tu+uTime*.012)*round(TAU*R/(16.*w)), (r-(R-w))/w, w);
    a = max(ba*.8, max(ln(r-R,.05), ln(r-(R-w-.08),.03))*.9); float run = fract(uTime*.55); a = max(a, smoothstep(.10,.0,abs(rr-run))*(1.-run)*.28);
    a = max(a, .05+.10*smoothstep(.25,1.,rr)*step(rr,1.)); dark = smoothstep(.0,.03,rr-(R-w)/R)*step(rr,1.)*.22;
  } else if(kind==4.){
    if(rr>1.05) discard;
    float wv = 0.; for(int i=0;i<3;i++){ float f = fract(uTime*.42+float(i)/3.); wv += smoothstep(.09,.0,abs(rr-f))*(1.-f)*smoothstep(0.,.1,f); }
    a = wv*(.35+.6*smoothstep(.35,.6,n))+(.06+.10*smoothstep(.5,.7,m))*smoothstep(1.,.6,rr)+ln(r-R,.045)*.6;
  } else if(kind==5.){
    if(rr>1.05) discard;
    float N = round(R*2.2), sec = abs(fract(tu*N)-.5)*2., ch = abs(fract(rr*3.2+uTime*.9-sec*.16)-.5);
    a = max(ln(r-R,.07), ln(r-R*.955,.025)); a = max(a, clamp((.12-ch)*R*.3/px+.5,0.,1.)*step(.22,sec)*smoothstep(.22,.5,rr)*step(rr,.93)*.5); dark = step(rr,1.)*.14;
  } else if(kind==6.){
    float u = dot(q,v2.xy), s = dot(q,vec2(v2.y,-v2.x)), L = v2.z; if(u<0.||u>L||abs(s)>R) discard;
    float torn = texture(tNoise, vec2(u*.05-uTime*.15, s*.6/R+sd)).g, go = 1.-k, mid = 1.-abs(s)/R;
    a = (smoothstep(.55,1.,mid)*.6+smoothstep(.32,.66,torn*mid+.12)*.5)*go*smoothstep(0.,1.5,u)*smoothstep(L,L-3.,u); dark = smoothstep(.2,.9,mid)*go*.25;
  } else if(kind==8.){
    // light and dust running over the grass, torn, brightest at its lip
    float e = 1.-pow(1.-k,2.3), at = mix(v2.x,v2.z,e), w = clamp(R*.010+v2.y*.75,.08,.30)*(1.+k);
    float x = r-at, lip = smoothstep(w,0.,abs(x)), wake = smoothstep(-w*7.,0.,x)*step(x,0.), torn = smoothstep(.26,.66, n*.6+m*.5);
    a = (lip*(.30+.75*torn)+wake*.32*torn)*(R>10. ? .72 : 1.)*pow(1.-k,1.25)*smoothstep(0.,.05,k); c *= 1.+.5*lip*(1.-k); cover = .34;
  } else if(kind==9.){
    float N = v2.y, W = (.05+.035*sqrt(R))*(1.-smoothstep(.45,1.,k)*.9), full = R*(1.-pow(1.-min(v2.w/.16,1.),2.)), line = 0., core = 0.;
    for(int i=0;i<2;i++){
      float fi = float(i), se = tu*N*(1.+fi)+fi*.37, id = floor(se);
      for(int j=-1;j<=1;j++){
        float cid = mod(id+float(j), N*(1.+fi)), hh = hash21(vec2(cid, sd*50.+fi*7.));
        float ca = (id+float(j)+.5+(hh-.5)*.7-fi*.37)/(N*(1.+fi))*TAU; ca += (abs(fract(r*(.42+.2*hh)+hh*5.)-.5)-.25)*(1.1+.5*hh)/max(r,.7);
        vec2 dir = vec2(cos(ca), sin(ca)); float al = dot(q,dir), ac = abs(dot(q,vec2(-dir.y,dir.x))), reach = full*(.62+.38*hh)*(fi>.5?.8:1.), from = fi>.5 ? full*.34 : 0., w = W*(1.-al/reach)*(fi>.5?.6:1.);
        if(al>from && al<reach){ line = max(line, clamp((w-ac)/px+.5,0.,1.)); core = max(core, smoothstep(w*3.2,0.,ac)*(1.-al/reach)); }
      }
    }
    float go = 1.-smoothstep(.0,.55,k); a = (line*.9+core*.5)*go; dark = max(line,core*.35)*(1.-smoothstep(.6,1.,k))*.8; cover = .3;
  } else if(kind==10.){
    float e = rr+(n-.5)*.9+(m-.5)*.3; if(e>1.2) discard;
    dark = smoothstep(1.02,.42,e)*(1.-smoothstep(.55,1.,k))*.74;
    a = smoothstep(.56,.70,m*.7+n*.3)*smoothstep(1.,.5,e)*exp(-v2.w*.9)*1.1; c = vec3(1.5,.5,.12); cover = .4;
  } else if(kind==11.){
    float e = 1.-pow(1.-k,3.), at = mix(v2.x,R,e), w = clamp(at*.14,.35,1.5), v = (r-(at-w))/w;
    a = motif(v2.y, (tu+v2.z*v2.w*.16)*max(1.,round(TAU*at/(16.*w))), v, w); a = max(a*.85, max(ln(r-at,.045), ln(r-(at-w),.03)));
    a *= (1.-smoothstep(.35,1.,k))*(.55+.65*smoothstep(.3,.6,n)); dark = smoothstep(.0,.1,v)*smoothstep(1.,.9,v)*.20*(1.-k); cover = .4;
  } else if(kind==12.){
    float e = 1.-pow(1.-k,3.), at = mix(v2.x,R,e), an2 = an+v2.z*v2.w, sec = abs(fract(an2/TAU*14.)-.5)*2., ray = sin(sec*TAU/28.)*r, w = .10*at*(1.-r/at); if(r>at*1.02) discard;
    a = max(smoothstep(w+px,w-px-.02,ray), smoothstep(at*.22,at*.17,r))*(1.-.55*r/at); a = max(a, ln(r-at*.985,.04)*.7); a *= (1.-smoothstep(.3,1.,k))*(.6+.55*smoothstep(.3,.6,n)); cover = .3;
  } else {
    if(rr>1.05) discard;
    a = max(ln(r-R,.055), ln(r-R*.94,.02)); float sp = fract(tu*3.-log(max(rr,.03))*.9-uTime*.35);
    a = max(a, smoothstep(.16,.0,abs(sp-.5))*step(rr,.93)*smoothstep(.1,.4,rr)*.24); a = max(a,.05*step(rr,1.)); dark = step(rr,1.)*.12;
  }
  // it lies on the ground: light still catches a little on who stands in it, soot and cracks do not
  float over = smoothstep(.35,1., wp.y-v0.y-R*.22), s = v1.z*mix(kind==3.||kind==11. ? .3 : .55,1.,up);
  a = clamp(a,0.,1.)*s*(1.-over*(kind==9.||kind==10. ? 1. : kind==2. ? .97 : kind==3.||kind==11. ? .8 : .5)); dark *= v1.z*mix(.7,1.,up)*(1.-over)*(1.-a);
  if(a+dark<.004) discard;
  oCol = vec4(c*a+vec3(.02,.012,.008)*dark, a*cover+dark);
}
`

const HELD = 40, LOOSE = 72, STRIDE = 16

export class Zones {
  readonly mesh: THREE.Mesh
  private ring: Ring
  private n = 0
  private was = 0

  constructor(stage: Stage) {
    this.ring = new Ring(new THREE.BoxGeometry(2, 2, 2), paint(stage, { vert: VERT, frag: FRAG, side: THREE.BackSide }), [HELD, LOOSE], STRIDE, 1)
    this.mesh = this.ring.mesh
  }

  begin() { this.n = 0 }
  put(kind: ZoneKind, x: number, y: number, z: number, r: number, k: number, strength: number, rgb: readonly [number, number, number], dx = 0, dz = 1, len = 0, seed = 0) {
    if (this.n >= HELD || strength <= 0.01) return
    const d = this.ring.data, i = this.n++ * STRIDE
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = r
    d[i + 4] = KIND[kind]; d[i + 5] = k; d[i + 6] = strength; d[i + 7] = seed
    d[i + 8] = dx; d[i + 9] = dz; d[i + 10] = len
    d[i + 12] = rgb[0]; d[i + 13] = rgb[1]; d[i + 14] = rgb[2]; d[i + 15] = 0
  }
  /** once printed it goes by itself */
  mark(kind: MarkKind, x: number, y: number, z: number, rgb: readonly [number, number, number], r0: number, r1: number, life: number, after = 0, p = 0, turn = 0, strength = 1) {
    const born = U.uTime.value + after, d = this.ring.data, i = this.ring.next(born + life, 1)
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = r1
    d[i + 4] = MARK[kind]; d[i + 5] = 0; d[i + 6] = strength; d[i + 7] = Math.random()
    d[i + 8] = r0; d[i + 9] = p; d[i + 10] = kind === 'vong' ? r1 : turn; d[i + 11] = born
    d[i + 12] = rgb[0]; d[i + 13] = rgb[1]; d[i + 14] = rgb[2]; d[i + 15] = life
  }

  flush() {
    if (this.n || this.was) {
      for (let i = this.n; i < this.was; i++) this.ring.data[i * STRIDE + 6] = 0
      this.ring.touch(0, this.n > 0); this.was = this.n
    }
    this.ring.flush()
  }
  clear() { this.ring.clear(); this.ring.touch(0, false); this.ring.touch(1, false); this.n = this.was = 0 }
}
