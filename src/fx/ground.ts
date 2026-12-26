/**
 * Prints on the ground: shock rings, engraved bands, cracks, scorches, ripples, aiming circles.
 *
 * Each is a box around the spot; the shader works out which point of the island (or of the sea
 * surface) every pixel shows and draws the pattern there, so a ring runs down the terraces and out
 * over the water by itself. By night light also catches the things it passes; by day ink stays on
 * the ground.
 */
import * as THREE from 'three'
import type { Stage } from '../render/stage.ts'
import { U } from '../render/uber.ts'
import { Ring, paint } from './pool.ts'
import { INK, type InkName } from './inks.ts'

/** Patterns. `p` are the four free numbers of each. */
export const MARK = {
  /** shock ring. p: weight, teeth, tooth length */
  vong: 0,
  /** engraved band of the drum, growing. p: atlas row, repeats, backing 0..1 */
  bang: 1,
  /** ringed dot. p: weight */
  cham: 2,
  /** cracks from the middle. p: how many, weight */
  nut: 3,
  /** the 14-ray sun. p: ray width */
  mat: 4,
  /** scorched ground with an ember edge */
  chay: 5,
  /** ripples on water. p: rings */
  gon: 6,
  /** whirlpool. p: arms, turn rate, strength while held */
  xoay: 7,
  /** foam line along the shore. p: from, to (distance from the shore) */
  bo: 8,
  /** burning track. p: dir x, dir z, length, seconds to draw */
  vet: 9,
  /** aiming circles, one per spell. p: allowed 0..1 */
  nui: 10, no: 11, xich: 12, rong: 13,
  /** tower reach */
  tam: 14,
  /** the marker of the tutorial */
  day: 16,
  /** arena: the ground goes dark inside a ring of tangent circles, laid down by one turn of a brush */
  san: 15,
} as const
export type Mark = keyof typeof MARK

const VERT = /* glsl */ `
in vec4 a0;   // centre, birth time
in vec4 a1;   // first radius, last radius, life, pattern
in vec4 a2;   // ink, seed, angle, turn per second
in vec4 a3;   // free
flat out vec4 v0, v1, v2, v3;
void main(){
  float t = uTime-a0.w, k = t/a1.z;
  if(!(k>=0. && k<1.)) GONE
  float e = a1.w==1. ? 1.-pow(1.-k,1.7) : 1.-pow(1.-k,3.);
  float R = mix(a1.x, a1.y, e);
  if(a1.w==5.) R = a1.y*min(1., a1.x+t*6.);
  if(a1.w==3.) R = a1.y*(1.-pow(1.-min(t/.16,1.),2.));
  if(a1.w>=7.) R = a1.y;
  v0 = vec4(a0.xyz,t); v1 = vec4(R, k, a1.y, a1.w); v2 = vec4(a2.x, a2.y, a2.z+a2.w*t, a1.z); v3 = a3;
  float reach = a1.w==9. ? a3.z*.5+1.5 : R*1.25+.4;
  vec3 c = a0.xyz;
  if(a1.w==9.) c.xz += a3.xy*a3.z*.5;
  float tall = reach>7. ? 14. : 2.6;
  gl_Position = projectionMatrix*viewMatrix*vec4(c+position*vec3(reach,tall,reach), 1.);
}
`

const FRAG = /* glsl */ `
flat in vec4 v0, v1, v2, v3;
uniform sampler2D tShore;
uniform vec4 uShore;
float px;
float ln(float x, float w){ return clamp((w-abs(x))/px+.5, 0., 1.); }   // stroke of half width w
float inn(float x){ return clamp(x/px+.5, 0., 1.); }                    // 1 where x > 0
/** a motif row of the drum: u in turns, v 0..1 across; w = its height in world units */
float motif(float row, float u, float v, float w){
  if(v<=0.||v>=1.) return 0.;
  float lod = log2(max(1., 128.*px/w));
  return smoothstep(.25,.75, textureLod(tBand, vec2(-u, (row+mix(.03,.97,1.-v))/8.), lod).r);
}
float hexDist(vec2 p){ p = abs(p); return max(p.y, dot(p, vec2(.8660254,.5))); }

void main(){
  vec2 uv = gl_FragCoord.xy*uPx;
  float dz = texture(tDepth, uv).r;
  vec4 h = uInvVP*vec4(uv*2.-1., dz*2.-1., 1.);
  vec3 wp = h.xyz/h.w, rd = normalize(wp-uCam);
  vec3 ws = uCam+rd*((uWaterY-uCam.y)/min(rd.y,-.002));
  float lvl = uWaterY+swell(ws.xz);
  bool wet = dz>=1. || wp.y<lvl;
  if(wet) wp = uCam+rd*((lvl-uCam.y)/min(rd.y,-.002));
  vec3 nn = cross(dFdx(wp), dFdy(wp));
  float up = wet ? 1. : step(.88, abs(nn.y)/max(length(nn),1e-9));
  px = length(wp-uCam)*uPix*1.15;

  float kind = v1.w, R = v1.x, k = v1.y, t = v0.w, sd = v2.y;
  vec2 q = wp.xz-v0.xz;
  float r = length(q), an = atan(q.y,q.x), tu = an/TAU+v2.z/TAU;
  if(rd.y>-.002 || abs(wp.y-v0.y)>(R>5.5?14.:2.6)) discard;
  float nm = nightAt(wp.xz);
  float nz = texture(tNoise, wp.xz*.11+sd).g, nl = texture(tNoise, wp.xz*.035+sd).r;
  // a print goes by being rubbed away along the grain
  float wear = 1.-smoothstep(-.03,.03, smoothstep(.45,1.,k)*1.05-nz);
  float m = 0., m2 = 0., m3 = 0., back = 0., water = 1., everywhere = .75;   // body, tone, hot, dark backing

  if(kind==0.){
    float W = v3.x*(1.-.65*k), T = v3.z*(1.-.4*k), x = r-R;
    float saw = 1.-abs(fract(tu*v3.y)-.5)*2.;
    m = max(ln(x,W), inn(W+T*saw-x)*inn(x)*step(.01,v3.z));
    m = max(m, ln(x+W*2.8, W*.3));
    m2 = ln(x,W*.62); m3 = ln(x+W*.2, W*.22);
    m *= wear;
  } else if(kind==1.){
    float w = R*TAU/(16.*v3.y), v = (r-(R-w))/w;
    m = motif(v3.x, tu*v3.y, v, w);
    m = max(m, max(ln(r-R, .035+w*.02), ln(r-(R-w), .035+w*.02)));
    m2 = m; back = inn(r-(R-w))*inn(R-r)*v3.z;
    m *= wear; back *= wear;
  } else if(kind==2.){
    float W = v3.x*(1.-.7*k);
    m = max(ln(r-R,W), max(ln(r-R*.58,W*.6), inn(R*.24*(1.-k)-r)));
    m2 = max(ln(r-R*.58,W*.6), inn(R*.24*(1.-k)-r)); m3 = inn(R*.15*(1.-k)-r);
    m *= wear;
  } else if(kind==3.){
    float n = v3.x, W = v3.y*(1.-smoothstep(.35,1.,k)*.95), full = v1.z;
    for(int i=0;i<2;i++){
      float fi = float(i), se = tu*n*(1.+fi)+fi*.37, id = floor(se);
      for(int j=-1;j<=1;j++){
        float cid = mod(id+float(j), n*(1.+fi)), hh = hash21(vec2(cid, sd*50.+fi*7.));
        float ca = (id+float(j)+.5+(hh-.5)*.7-fi*.37)/(n*(1.+fi))*TAU-v2.z;
        ca += (abs(fract(r*(.42+.2*hh)+hh*5.)-.5)-.25)*(1.1+.5*hh)/max(r,.7);
        vec2 dir = vec2(cos(ca), sin(ca));
        float al = dot(q,dir), ac = abs(dot(q,vec2(-dir.y,dir.x)));
        float reach = R*(.62+.38*hh)*(fi>.5?.8:1.), from = fi>.5 ? full*.34 : 0.;
        float w = W*(1.-al/reach)*(fi>.5?.55:1.);
        if(al>from && al<reach){ m = max(m, clamp((w-ac)/px+.5,0.,1.)); m2 = max(m2, clamp((w*.6-ac)/px+.5,0.,1.)); m3 = max(m3, clamp((w*.28-ac)/px+.5,0.,1.)); }
      }
    }
    everywhere = .5;
  } else if(kind==4.){
    float sec = abs(fract(tu*14.)-.5)*2., half_ = sec*TAU/28.;           // 0 on a ray's spine
    float d = sin(half_)*r, w = v3.x*R*(1.-r/R);
    m = max(clamp((w-d)/px+.5,0.,1.)*inn(R-r), inn(R*.2-r));
    m2 = max(clamp((w*.62-d)/px+.5,0.,1.)*inn(R*.84-r), inn(R*.15-r)); m3 = max(clamp((w*.3-d)/px+.5,0.,1.)*inn(R*.66-r), inn(R*.1-r));
    // nested chevrons between the rays, as on every drum
    float c = (r-R*.42)/(R*.085)-(1.-sec)*2.2;
    if(c>0.&&c<4.&&sec>.42) m = max(m, inn(.2*R*.085-abs(fract(c)-.5)*R*.085));
    m *= wear;
  } else if(kind==5.){
    float e = r+(nl-.5)*R*1.1+(nz-.5)*R*.35, fade = 1.-smoothstep(.6,1.,k);
    float in_ = inn(R*.72-e);
    back = in_*fade*(nm>.5?.8:.62);
    float hot = (1.-smoothstep(0.,.55,k))*step(.5,nm);
    m = clamp((.09-abs(R*.72-e))/px+.5,0.,1.)*hot; m2 = m;
    m = max(m, in_*step(.70,nz)*hot);
    everywhere = 0.;
  } else if(kind==6.){
    float n = v3.x;
    for(int i=0;i<4;i++){
      float fi = float(i); if(fi>=n) break;
      float rr = R*(1.-fi*.24), br = step(.36, texture(tNoise, vec2(tu*1.7+fi*.21+sd, .3+fi*.17)).g);
      m = max(m, ln(r-rr-(nl-.5)*.3, .05*(1.-k)+.016)*br*step(0.,rr));
    }
    m *= 1.-smoothstep(.5,1.,k); m2 = m; everywhere = 0.; water = wet ? 1. : .0;
  } else if(kind==7.){
    float env = v2.w>1e5 ? v3.z : smoothstep(0.,.12,k)*(1.-smoothstep(.84,1.,k)), rr = r/R;
    float sp = fract((an/TAU)*v3.x-log(max(rr,.03))*1.25+t*v3.y), wd = mix(.10,.30,rr)*env;
    float arm = smoothstep(px/r+.02,0., abs(sp-.5)-wd)*step(.32, texture(tNoise, vec2(sp*.4+floor(sp)*.1, rr*1.3-t*.22)).g);
    float lim = 1.-smoothstep(.72,1.,rr+(nz-.5)*.5);
    m = arm*step(.02,lim)*step(nz*.7, lim); m2 = step(wd*.35, abs(sp-.5))*m;
    back = (1.-smoothstep(.0,.62,rr))*.75*env;
    m = max(m, ln(rr-.16-.03*sin(an*5.+t*9.), .02)*env); everywhere = 0.; water = wet?1.:0.;
  } else if(kind==8.){
    float sdist = texture(tShore, (wp.xz-uShore.xy)/uShore.z+.5).r*uShore.w, at = mix(v3.x, v3.y, k*k*(3.-2.*k));
    float jag = (nl-.5)*1.6+.34*abs(fract(an*22.)-.5);
    float x = sdist-at+jag, env = smoothstep(0.,.1,k)*(1.-smoothstep(.75,1.,k));
    m = clamp((.30*env-abs(x))/px+.5,0.,1.);
    m = max(m, clamp((.07*env-abs(x+.75))/px+.5,0.,1.)*step(.42,nz)); m = max(m, clamp((.05*env-abs(x+1.25))/px+.5,0.,1.)*step(.52,nz));
    m2 = 0.; everywhere = 0.; water = wet?1.:0.;
  } else if(kind==9.){
    float u = dot(q, v3.xy), s = dot(q, vec2(-v3.y,v3.x)), L = v3.z, front = L*min(1.,t/v3.w);
    float w = R*(.7+.6*nz)*smoothstep(-.4,.5,u)*(1.-smoothstep(front-1.6,front,u));
    float left = 1.-smoothstep(.35,1.,k);
    float x = abs(s)-w*left;
    back = inn(-x)*.72*left; m = clamp((.085*left-abs(x))/px+.5,0.,1.)*step(.001,w)*step(0.,left-.02);
    m = max(m, inn(-x)*step(.70-.14*nm,texture(tNoise,vec2(u*.11-t*.10,s*.13)).g)*left);
    m2 = m*step(.5,nz); everywhere = 0.;
  } else if(kind==15.){
    float env = 1.-smoothstep(.95,1.,k), w = R*.105, lead = t*2.9-fract(an/TAU+.25);
    m = max(motif(4., tu*round(TAU*R/(16.*w)), (r-R*.86)/w, w), max(ln(r-R,.07), max(ln(r-R*.845,.045), ln(r-R*.80,.02))));
    m = max(m, ln(r-R*.46,.03)); m2 = m;
    m *= step(0.,lead)*env; m3 = smoothstep(.12,0.,lead);
    back = inn(R*(1.+.05*(nl-.5))-r)*min(t*3.,1.)*mix(.30,.62,nm)*env;
  } else {
    // aiming circles: steady lines, slowly turning, breathing
    float ok = v3.x, breath = .5+.5*sin(uTime*4.2), rr = r/R;
    everywhere = 0.;
    m = max(ln(r-R,.075), ln(r-R*.955,.025));
    if(kind==10.){
      // a ring of peaks pushing outward, the tile about to rise
      float n = 11., saw = 1.-abs(fract(tu*n)-.5)*2., saw2 = 1.-abs(fract(tu*n+.5)-.5)*2.;
      float hgt = R*(.13+.03*breath);
      float peak = R*.955-hgt+hgt*saw, small = R*.955-hgt+hgt*.55*saw2;
      m = max(m, ln((r-peak)*.6,.034)*step(r,R*.95)); m = max(m, inn(small-r)*inn(r-(R*.955-hgt)));
      m = max(m, ln(r-(R*.955-hgt),.03));
      float c = abs(fract((r/R)*3.-uTime*.55)-.5); float ax = min(abs(sin(an*2.)),1.);
      m2 = m; m = max(m, step(rr,.66)*step(.18,rr)*step(ax,.30)*clamp((.10-c)*R*.33/px+.5,0.,1.));
    } else if(kind==11.){
      // the shell of Kim Quy
      vec2 p = mat2(cos(v2.z),-sin(v2.z),sin(v2.z),cos(v2.z))*q; float cs = R*.30;
      vec2 s = vec2(1.7320508,1.)*cs; vec2 a = mod(p,s)-s*.5, b = mod(p-s*.5,s)-s*.5; vec2 g = dot(a,a)<dot(b,b)?a:b;
      float hd = cs*.5-hexDist(g.yx);
      float inside = inn(R*.93-r);
      m = max(m, max(ln(hd-.03,.035), ln(hd-cs*.16,.018))*inside);
      m2 = m; m3 = inn(cs*.09*(1.+breath)-length(g))*inside; m = max(m,m3);
    } else if(kind==12.){
      // the drum face, and a ring of chain
      float n = 26., cu = fract(tu*n)-.5, cl = TAU*R*.87/n;
      vec2 l = vec2(cu*cl, r-R*.87); float link = length(l-vec2(clamp(l.x,-cl*.22,cl*.22),0.));
      m = max(m, ln(link-cl*.24,.035));
      float R2 = R*.76; m = max(m, ln(r-R2,.03));
      float sec = abs(fract(tu*14.)-.5)*2., d = sin(sec*TAU/28.)*r, w = .1*R2*(1.-r/(R2*.92));
      m = max(m, clamp((w-d)/px+.5,0.,1.)*(1.-.5*clamp((w*.55-d)/px+.5,0.,1.))); m2 = m;
    } else if(kind==16.){
      // here: tangent circles walk round a ring of chevrons that point at the middle
      float n = 8., w = R*.27, saw = abs(fract(tu*n)-.5)*2., c = r/(R*.17)+saw*.95+uTime*1.7;
      m = max(ln(r-R,.07), motif(4., tu*round(TAU*R/(16.*w)), (r-(R-w))/w, w));
      m = max(m, inn(r-R*.20)*inn(R*.64-r)*inn(.036*R-abs(fract(c)-.5)*R*.17)*step(.16,saw)); m2 = m;
    } else if(kind==13.){
      float w = 1.6, v = (r-(R-w-.25))/w;
      m = max(m, motif(6., tu*round(TAU*R/(16.*w)), v, w)); m = max(m, ln(r-(R-w-.4),.05)); m2 = m;
      float sp = fract(tu*3.-log(max(rr,.02))*1.1); m = max(m, clamp((.05-abs(sp-.5))*r/px+.5,0.,1.)*step(rr,.72)*step(.12,rr)*step(.4,nz));
    } else {
      float n = floor(TAU*R/1.5); m = max(ln(r-R,.045), inn(.38*(1.-abs(fract(tu*n)-.5)*2.)-(R-r))*inn(R-r));
      m *= .8; m2 = m;
    }
    // refused: the print breaks into hatching and goes cold
    if(ok<.5) m *= step(.45, fract(dot(wp.xz,vec2(.7071))*1.6));
    m *= smoothstep(0.,.12,t)*(1.-step(nz, smoothstep(.8,1.,k)*1.1));
  }

  vec4 d0 = tone(v2.x,0), n0 = tone(v2.x,4);
  vec3 cL = mix(d0.rgb,n0.rgb,nm), cA = mix(tone(v2.x,1).rgb,tone(v2.x,5).rgb,nm), cB = mix(tone(v2.x,2).rgb,tone(v2.x,6).rgb,nm), cC = mix(tone(v2.x,3).rgb,tone(v2.x,7).rgb,nm);
  vec3 c = mix(mix(cA,cB,m2),cC,m3);
  // what glows warm on the ground is molten metal: it flows, brightens and cools
  if(kind<9.5 && cA.r>cA.b){
    float melt = smoothstep(.30,.68, texture(tNoise, wp.xz*.34+vec2(uTime*.13,-uTime*.09)).g*.6+texture(tNoise, wp.xz*.12-uTime*.05).r*.4);
    c = mix(c, mix(c*vec3(.92,.42,.14), c*vec3(1.55,1.32,1.05), melt), nm);
  }
  float keep = mix(mix(0.,everywhere,nm), 1., up)*water;
  float a = clamp(m,0.,1.)*mix(d0.a,n0.a,nm)*keep;
  float b = clamp(back,0.,1.)*(1.-a)*keep;
  vec3 dark = mix(kind==7.?cL:vec3(.16,.11,.085), kind==7.?vec3(.01,.03,.035):vec3(.028,.012,.008), nm);
  if(a+b<.004) discard;
  oCol = vec4(c*a+dark*b, a+b);
}
`

export interface MarkOpts {
  /** ink */
  ink?: InkName
  /** first and last radius */
  r0?: number
  r1: number
  life?: number
  after?: number
  angle?: number
  turn?: number
  p?: readonly [number, number?, number?, number?]
}

const LOOSE = 72, HELD = 4

export class Ground {
  readonly mesh: THREE.Mesh
  private ring: Ring
  private on: boolean[] = Array(HELD).fill(false)

  constructor(stage: Stage, order = 0) {
    // back faces only: every pixel once, even with the camera inside the box
    const mat = paint(stage, { vert: VERT, frag: FRAG, side: THREE.BackSide, uniforms: { tShore: stage.tShore, uShore: U.uShore } })
    this.ring = new Ring(new THREE.BoxGeometry(2, 2, 2), mat, [LOOSE, HELD], 16, order)
    this.mesh = this.ring.mesh
  }

  private write(i: number, kind: Mark, x: number, y: number, z: number, o: MarkOpts, born: number, life: number) {
    const d = this.ring.data, p = o.p
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = born
    d[i + 4] = o.r0 ?? 0; d[i + 5] = o.r1; d[i + 6] = life; d[i + 7] = MARK[kind]
    d[i + 8] = INK[o.ink ?? 'vang']; d[i + 10] = o.angle ?? 0; d[i + 11] = o.turn ?? 0
    d[i + 12] = p?.[0] ?? 0; d[i + 13] = p?.[1] ?? 0; d[i + 14] = p?.[2] ?? 0; d[i + 15] = p?.[3] ?? 0
  }

  put(kind: Mark, x: number, y: number, z: number, o: MarkOpts) {
    const born = U.uTime.value + (o.after ?? 0), life = o.life ?? 0.5, i = this.ring.next(born + life)
    this.write(i, kind, x, y, z, o, born, life)
    this.ring.data[i + 9] = Math.random()
  }

  /** A mark that stays until moved or dropped: 0 the aiming circle, 1 a tower's reach, 2 the dragon's whirlpool, 3 the tutorial marker. */
  hold(slot: 0 | 1 | 2 | 3, kind: Mark, x: number, y: number, z: number, o: MarkOpts, since: number) {
    this.write((LOOSE + slot) * 16, kind, x, y, z, o, since, 1e6)
    this.on[slot] = true
    this.ring.touch(1, true)
  }
  drop(slot: 0 | 1 | 2 | 3) {
    if (!this.on[slot]) return
    this.on[slot] = false
    this.ring.data[(LOOSE + slot) * 16 + 6] = 0
    this.ring.touch(1, this.on.includes(true))
  }

  flush() { this.ring.flush() }
  clear() { this.ring.clear(); this.on.fill(false) }
}
