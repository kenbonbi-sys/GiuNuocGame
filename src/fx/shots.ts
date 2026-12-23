/**
 * Everything that flies from one point to another. One shot is one row: a ribbon that the vertex
 * shader lays along the flight path behind the head, and a head printed from the plates.
 * The ribbon outlives the head, so a trail runs into its target and smoke hangs where the ball went.
 */
import * as THREE from 'three'
import type { Stage } from '../render/stage.ts'
import { U } from '../render/uber.ts'
import type { ShotKind } from '../core/types.ts'
import { Ring, paint } from './pool.ts'
import { plateTexture, SHAPE, COLS, ROWS, type Shape } from './plates.ts'
import { INK, type InkName } from './inks.ts'

interface Look {
  /** ribbon pattern */
  trail: number
  /** height of the arc as a share of the distance */
  arc: number
  /** half width of the ribbon, world units */
  w: number
  /** seconds of flight the ribbon covers */
  tail: number
  head: Shape
  size: number
  headInk: InkName
  ink: InkName
  /** sideways weave, world units */
  weave?: number
}
/** what the sim fires, plus the spears of the drum spirit */
export type Flight = ShotKind | 'giao'
const LOOK: Record<Flight, Look> = {
  no:       { trail: 0, arc: 0.03, w: 0.30, tail: 0.11, head: 'ten', size: 0.85, headInk: 'dongNong', ink: 'vang' },
  lienChau: { trail: 1, arc: 0.05, w: 0.30, tail: 0.13, head: 'ten', size: 0.7, headInk: 'son', ink: 'son' },
  sung:     { trail: 2, arc: 0.0, w: 0.55, tail: 0.13, head: 'bong', size: 0.34, headInk: 'lua', ink: 'son' },
  phao:     { trail: 3, arc: 0.24, w: 0.95, tail: 0.95, head: 'bong', size: 0.52, headInk: 'sat', ink: 'khoiDen' },
  troi:     { trail: 4, arc: 0, w: 0.42, tail: 0.16, head: 'ten', size: 1.5, headInk: 'vang', ink: 'vang' },
  hoLua:    { trail: 5, arc: 0.1, w: 0.62, tail: 0.34, head: 'cao', size: 0.8, headInk: 'hoLua', ink: 'hoLua', weave: 1.5 },
  giao:     { trail: 4, arc: 0, w: 0.62, tail: 0.2, head: 'giao', size: 2.7, headInk: 'vang', ink: 'vang' },
  cauNuoc:  { trail: 6, arc: 0.3, w: 1.0, tail: 0.42, head: 'bong', size: 1.15, headInk: 'nuoc', ink: 'nuoc' },
}
const SEG = 18

const VERT = /* glsl */ `
in vec4 a0;   // from, birth time
in vec4 a1;   // to, seconds of flight
in vec4 a2;   // pattern, arc, ribbon half width, tail seconds
in vec4 a3;   // ribbon ink, head ink, head shape, head size
in vec4 a4;   // weave, seed
out vec2 vUv; out vec4 vR; out float vZ;
flat out vec3 cL, cA, cB, cC; flat out vec4 vP;

vec3 path(float u){
  vec3 d = a1.xyz-a0.xyz, p = a0.xyz+d*u;
  p.y += a2.y*length(d)*4.*u*(1.-u);
  if(a4.x>0.){
    vec3 s = normalize(vec3(-d.z,.001,d.x)); float env = sin(u*3.14159);
    p += s*sin(u*11.+a4.y*TAU)*a4.x*env; p.y += abs(cos(u*9.+a4.y*9.))*a4.x*.5*env;
  }
  return p;
}
void main(){
  float t = uTime-a0.w, T = a1.w, tail = a2.w;
  if(!(t>=0. && t<T+tail) || T<=0.) GONE
  vec3 F = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
  float part = position.z, len = distance(a0.xyz,a1.xyz), ik = part>.5 ? a3.y : a3.x;
  vec3 w;
  if(part<.5){
    float s = position.x*position.x*.6+position.x*.4, tv = t-s*tail, u = clamp(tv/T,0.,1.);
    vec3 p = path(u), g = path(min(u+.02,1.))-path(max(u-.02,0.));
    vec3 side = cross(g,F); float l = length(side);
    side = l>1e-5 ? side/l : vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x);
    w = p+side*position.y*a2.z;
    // head distance, across, distance flown, age of this bit of trail
    vR = vec4((min(t/T,1.)-u)*len, position.y*a2.z, u*len, tv<0.||tv>T ? 9. : s);
    vUv = vec2(s, position.y);
  } else {
    float u = t/T;
    if(u>=1.) GONE
    vec3 p = path(u), g = path(min(u+.02,1.))-path(max(u-.02,0.));
    vec3 d = g-F*dot(g,F); float l = length(d), full = length(g);
    vec3 Y = l>1e-5 ? d/l : vec3(0.,1.,0.), X = cross(Y,F);
    float squash = a2.x<=1.||a2.x==4. ? max(.35,l/max(full,1e-5)) : 1.;
    vec2 c = position.xy; if(a2.x==5.) c.y = -c.y;
    // the tip rides on the path, the shaft follows
    if(a2.x<=1.||a2.x==4.) c.y -= .84;
    w = p+(X*c.x+Y*c.y*squash)*a3.w;
    vR = vec4(0.);
    float cell = floor(a3.z+.5);
    vUv = (vec2(mod(cell,${COLS}.), floor(cell/${COLS}.))+vec2(position.x*.5+.5, .5-position.y*.5))/vec2(${COLS}.,${ROWS}.);
  }
  vec4 vp = viewMatrix*vec4(w,1.);
  gl_Position = projectionMatrix*vp;
  vZ = -vp.z-.5;
  float nm = nightAt(w.xz);
  vec4 d0 = tone(ik,0), n0 = tone(ik,4);
  cL = mix(d0.rgb,n0.rgb,nm); cA = mix(tone(ik,1).rgb,tone(ik,5).rgb,nm); cB = mix(tone(ik,2).rgb,tone(ik,6).rgb,nm); cC = mix(tone(ik,3).rgb,tone(ik,7).rgb,nm);
  vP = vec4(part>.5?9.:a2.x, nm, a4.y, max(0.,t-T)/tail);
}
`

const FRAG = /* glsl */ `
in vec2 vUv; in vec4 vR; in float vZ;
flat in vec3 cL, cA, cB, cC; flat in vec4 vP;
uniform sampler2D tPlate;
float cut(float d){ float w = max(fwidth(d),1e-4); return clamp(d/w+.5,0.,1.); }
void main(){
  float a = 0.; vec3 c = cA;
  float kind = vP.x, D = vR.x, y = vR.y, s = vUv.x, nm = vP.y;
  if(kind==9.){
    vec4 b = texture(tPlate, vUv);
    float d = b.a-.5, w = clamp(fwidth(b.a),.002,.4);
    a = clamp(d/w+.5,0.,1.);
    float px = min(1.25/(900.*uPx.y), .075/w), line = 1.-clamp((d-px*w)/w+.5,0.,1.);
    c = mix(mix(cA,cB,smoothstep(.35,.65,b.g)), cC, smoothstep(.35,.65,b.b));
    c = mix(c, cL, max(smoothstep(.35,.65,b.r),line));
  } else if(vR.w>1.5) discard;
  else if(kind<=1.){
    // three carved speed lines, the middle one longest; the repeater's are twisted into a rope
    float yy = kind==1. ? y+.09*sin(D*3.2-uTime*30.)*s : y, ay = abs(yy);
    float m = cut(.055*(1.-s)-ay);
    m = max(m, cut(.026*(1.-s*1.5)-abs(ay-.15*(kind==1.?abs(cos(D*2.4)):1.)))*step(.12,s)*step(s,.62));
    a = m; c = mix(cB, cA, smoothstep(.0,.5,s)); c = mix(c, cC, cut(.02*(1.-s*1.6)-ay)); c = mix(c, mix(cL,c,nm), smoothstep(.25,.7,s));
  } else if(kind==2.){
    // incandescent slug: three nested tongues torn by the wind
    float n = texture(tNoise, vec2(D*.10+vP.z, y*.12)).g-.5, ay = abs(y+n*.35*s);
    float b = .46*pow(1.-s,.7)*smoothstep(-.02,.10,s+.03);
    a = cut(b-ay); c = mix(cL, cA, cut(b*.82-ay)); c = mix(c,cB,cut(b*.55-ay-.05*s)); c = mix(c,cC,cut(b*.3-ay-.1*s));
  } else if(kind==3.){
    // gunpowder: a string of cut-paper puffs left standing in the air, burnt orange near the ball
    float cell = .62, x = vR.z/cell, best = -9., id = 0.; vec2 bp = vec2(0.);
    for(int j=-1;j<=1;j++){
      float i = floor(x)+float(j), h = hash21(vec2(i,vP.z*77.)), grow = .30+.52*min(1.,s*1.4+vP.w*.5);
      vec2 o = vec2((x-i-.5-(h-.5)*.4)*cell, y-(fract(h*17.)-.5)*.5*(.3+s));
      float d = grow*(.72+.5*fract(h*31.))-length(o); if(d>best){ best = d; bp = o; id = h; }
    }
    float rot = smoothstep(.35,1.,s+vP.w*.4), nz = texture(tNoise, vec2(x*.05+id, y*.09+id*3.)).g;
    float d = best-rot*.95*nz-rot*.12;
    a = cut(d); c = mix(cL, cA, cut(d-.05));
    c = mix(c, cB, cut(best-.05-.16-dot(bp,vec2(.35,-.35))-.16)*step(.05,d));
    float sw = fract(atan(bp.y,bp.x)/6.2831+length(bp)*2.6+id); c = mix(c, cL, step(abs(sw-.5),.055)*step(.10,d)*step(length(bp),.34));
    float fire = 1.-smoothstep(.0,.16,s); c = mix(c, vec3(1.7,.62,.16)*mix(.62,1.,nm), fire*cut(d-.12)); a *= .95;
  } else if(kind==4.){
    // needle of light from the sky
    float ay = abs(y), b = .20*(1.-s)*smoothstep(0.,.05,s+.01);
    a = cut(b-ay); c = mix(cA, cB, cut(b*.62-ay)); c = mix(c, cC, cut(b*.3-ay));
    float rail = cut(.022*(1.-s)-abs(ay-.27*(1.-s*.6)))*step(.1,s); a = max(a, rail); c = mix(c, cB, rail);
  } else if(kind==5.){
    // fox fire: brush tail of cold flame, combed into hairs
    float sw = sin(s*7.-uTime*16.+vP.z*9.)*.16*s, ay = abs(y+sw), n = texture(tNoise, vec2(s*.24-uTime*.35+vP.z, y*.18)).g;
    float b = (.44+.16*sin(s*3.1416))*pow(1.-s,.55), d = b*(.55+.75*n)-ay;
    a = cut(d); c = mix(cL, cA, cut(d-.06)); c = mix(c, cB, cut(d-.17-.1*s)); c = mix(c,cC,cut(d-.30-.1*s));
    c = mix(c, cL, step(.86, abs(fract((y+sw)*5.)-.5)*2.)*step(.25,s));
  } else {
    // rope of water shedding drops
    float ay = abs(y), n = texture(tNoise, vec2(vR.z*.07, y*.12+vP.z)).g, d = .85*pow(1.-s,.8)*(.35+.9*n)-ay-.05;
    a = cut(d); c = mix(cL, cA, cut(d-.07));
    c = mix(c, cC, step(.80, abs(fract(y*2.1+n*1.5-vR.z*.08)-.5)*2.)*cut(d-.1));
    a *= step(s*.75, n+.28);
  }
  a *= seen(vZ,.4);
  if(a<.004) discard;
  oCol = vec4(c*a, a);
}
`

export class Shots {
  readonly mesh: THREE.Mesh
  private ring: Ring

  constructor(stage: Stage) {
    const pos: number[] = [], idx: number[] = []
    for (let i = 0; i <= SEG; i++) pos.push(i / SEG, -1, 0, i / SEG, 1, 0)
    for (let i = 0; i < SEG; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    const k = pos.length / 3
    pos.push(-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1); idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
    this.ring = new Ring(g, paint(stage, { vert: VERT, frag: FRAG, uniforms: { tPlate: { value: plateTexture() } } }), [96], 20, 6)
    this.mesh = this.ring.mesh
  }

  put(kind: Flight, x: number, y: number, z: number, tx: number, ty: number, tz: number, dur: number, after = 0) {
    const L = LOOK[kind], born = U.uTime.value + after, d = this.ring.data, i = this.ring.next(born + dur + L.tail)
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = born
    d[i + 4] = tx; d[i + 5] = ty; d[i + 6] = tz; d[i + 7] = dur
    d[i + 8] = L.trail; d[i + 9] = L.arc; d[i + 10] = L.w; d[i + 11] = L.tail
    d[i + 12] = INK[L.ink]; d[i + 13] = INK[L.headInk]; d[i + 14] = SHAPE[L.head]; d[i + 15] = L.size
    d[i + 16] = L.weave ?? 0; d[i + 17] = Math.random()
  }

  flush() { this.ring.flush() }
  clear() { this.ring.clear() }
}
