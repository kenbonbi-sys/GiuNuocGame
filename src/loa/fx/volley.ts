/**
 * Everything that flies from one point to another, several hundred at a time: the way of src/fx/shots.ts (a ribbon laid along
 * the path behind a printed head, all of it worked out by the card from the moment it left) with the weapons of this war.
 */
import * as THREE from 'three'
import type { Stage } from '../../render/stage.ts'
import { U } from '../../render/uber.ts'
import { Ring, paint } from '../../fx/pool.ts'
import { plateTexture, SHAPE, COLS, ROWS, type Shape } from '../../fx/plates.ts'
import { INK, type InkName } from '../../fx/inks.ts'
import type { ShotKind } from '../core/types.ts'

interface Look {
  /** pattern of the ribbon: 0 arrow, 1 slug, 2 powder smoke, 3 great bolt, 4 stone, 5 curse */
  trail: number
  /** height of the arc as a share of the distance; half width of the ribbon; seconds of flight it covers */
  arc: number; w: number; tail: number
  head: Shape; size: number; headInk: InkName; ink: InkName
  /** sideways weave */
  weave?: number
}
/** how high stones go, as a share of how far; props.ts draws the stone itself */
export const LOB = 0.3
const LOOK: Record<ShotKind, Look> = {
  no: { trail: 0, arc: 0.035, w: 0.26, tail: 0.17, head: 'ten', size: 0.8, headInk: 'dongNong', ink: 'vang' },
  lienChau: { trail: 0, arc: 0.05, w: 0.24, tail: 0.15, head: 'ten', size: 0.72, headInk: 'son', ink: 'son' },
  sung: { trail: 1, arc: 0, w: 0.5, tail: 0.12, head: 'bong', size: 0.28, headInk: 'lua', ink: 'son' },
  phao: { trail: 2, arc: 0.1, w: 0.8, tail: 0.8, head: 'bong', size: 0.42, headInk: 'sat', ink: 'khoi' },
  da: { trail: 4, arc: LOB, w: 0.55, tail: 0.42, head: 'daA', size: 0, headInk: 'da', ink: 'bui' },
  noThan: { trail: 3, arc: 0, w: 0.75, tail: 0.42, head: 'giao', size: 2.5, headInk: 'vang', ink: 'vang' },
  tenGiac: { trail: 0, arc: 0.13, w: 0.17, tail: 0.13, head: 'ten', size: 0.68, headInk: 'bac', ink: 'bac' },
  daGiac: { trail: 4, arc: LOB, w: 0.5, tail: 0.4, head: 'daB', size: 0, headInk: 'da', ink: 'khoi' },
  phap: { trail: 5, arc: 0.1, w: 0.5, tail: 0.36, head: 'cao', size: 0.5, headInk: 'hoLua', ink: 'hoLua', weave: 0.8 },
}
const SEG = 14, ROOM = 560

const VERT = /* glsl */ `
in vec4 a0;   // from, birth time
in vec4 a1;   // to, seconds of flight
in vec4 a2;   // pattern, arc, ribbon half width, tail seconds
in vec4 a3;   // ribbon ink, head ink, head shape, head size
in vec4 a4;   // weave, seed, -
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
  bool dart = a2.x==0. || a2.x==3.;
  vec3 w;
  if(part<.5){
    float s = position.x*position.x*.6+position.x*.4, tv = t-s*tail, u = clamp(tv/T,0.,1.);
    vec3 p = path(u), g = path(min(u+.02,1.))-path(max(u-.02,0.));
    vec3 side = cross(g,F); float l = length(side);
    side = l>1e-5 ? side/l : vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x);
    w = p+side*position.y*a2.z*(a2.x==3. ? .45+.9*s : a2.x==4. ? .55+.8*s : 1.);
    // head distance, across, distance flown, age of this bit of trail
    vR = vec4((min(t/T,1.)-u)*len, position.y*a2.z, u*len, tv<0.||tv>T ? 9. : s);
    vUv = vec2(s, position.y);
  } else {
    float u = t/T;
    if(u>=1.) GONE
    vec3 p = path(u), g = path(min(u+.02,1.))-path(max(u-.02,0.));
    vec3 d = g-F*dot(g,F); float l = length(d), full = length(g);
    vec3 Y = l>1e-5 ? d/l : vec3(0.,1.,0.), X = cross(Y,F);
    float squash = dart ? max(.35,l/max(full,1e-5)) : 1.;
    vec2 c = position.xy; if(a2.x==5.) c.y = -c.y;
    // the tip rides on the path, the shaft follows
    if(dart) c.y -= .84;
    w = p+(X*c.x+Y*c.y*squash)*a3.w;
    vR = vec4(0.);
    float cell = floor(a3.z+.5);
    vUv = (vec2(mod(cell,${COLS}.), floor(cell/${COLS}.))+vec2(position.x*.5+.5, .5-position.y*.5))/vec2(${COLS}.,${ROWS}.);
  }
  vec4 vp = viewMatrix*vec4(w,1.);
  gl_Position = projectionMatrix*vp;
  vZ = -vp.z-.5;
  float nm = nightAt(w.xz);
  // what glows by itself glows at noon too
  if(a2.x==1. || a2.x==3. || a2.x==5. || (a2.x==0. && part<.5)) nm = 1.;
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
  float kind = vP.x, D = vR.x, y = vR.y, s = vUv.x, nm = vP.y, q = abs(vUv.y);
  if(kind==9.){
    vec4 b = texture(tPlate, vUv);
    float d = b.a-.5, w = clamp(fwidth(b.a),.002,.4);
    a = clamp(d/w+.5,0.,1.);
    c = mix(mix(cA,cB,smoothstep(.35,.65,b.g)), cC, smoothstep(.35,.65,b.b));
    c = mix(c, cL, max(smoothstep(.35,.65,b.r), 1.-smoothstep(0.,.2,d))*.6);
  } else if(vR.w>1.5) discard;
  else if(kind==0.){
    // air torn by a shaft: a hair of light that thins out
    float m = (1.-s)*(1.-s)*smoothstep(1.,.15,q)*smoothstep(0.,.16,s+.02);
    a = m*.85; c = mix(cA, cC, (1.-s)*.8*smoothstep(.6,.0,q));
  } else if(kind==1.){
    // a slug still burning: three tongues torn by the wind
    float n = texture(tNoise, vec2(D*.10+vP.z, y*.12)).g-.5, ay = abs(y+n*.35*s);
    float b = .42*pow(1.-s,.7)*smoothstep(-.02,.10,s+.03);
    a = cut(b-ay); c = mix(cL, cA, cut(b*.82-ay)); c = mix(c,cB,cut(b*.55-ay-.05*s)); c = mix(c,cC,cut(b*.3-ay-.1*s));
  } else if(kind==2.){
    // powder smoke left standing in the air, burnt orange near the ball
    float n = texture(tNoise, vec2(vR.z*.16+vP.z*7., y*.22-uTime*.05)).g*.65+texture(tNoise, vec2(vR.z*.05-vP.z*3., y*.10)).r*.45;
    float wide = .30+.70*min(1.,s*1.5+vP.w*.5), thin = 1.-smoothstep(.25,1.,s+vP.w*.35);
    a = smoothstep(.28,.72, n*1.1*(1.-(q/wide)*(q/wide)))*thin*.72;
    c = mix(cB*.8, cC, clamp(.35+vUv.y*.5+(n-.5),0.,1.));
    float fire = 1.-smoothstep(.0,.12,s); c = mix(c, vec3(1.9,.75,.2), fire*smoothstep(.7,.1,q)); a = max(a, fire*smoothstep(.6,.1,q));
  } else if(kind==3.){
    // the bronze bolt of Cổ Loa: a white needle, two rails that twist round it, a sheath of torn light
    float ay = q, n = texture(tNoise, vec2(vR.z*.05-uTime*.3, y*.5+vP.z)).g, k = 1.-s;
    float core = smoothstep(.16*k,.0,ay)*k, sheath = smoothstep(1.,.1,ay)*k*k*smoothstep(.25,.7,n+.25*k);
    float tw = sin(vR.z*1.5+vP.z*6.)*.55*smoothstep(0.,.2,s), rail = smoothstep(.13,.02,abs(vUv.y-tw))*k*smoothstep(0.,.1,s)+smoothstep(.13,.02,abs(vUv.y+tw))*k*smoothstep(0.,.1,s)*.7;
    a = max(max(core, rail*.7), sheath*.5); c = mix(cA, cB, clamp(rail+core,0.,1.)); c = mix(c, cC, core);
  } else if(kind==4.){
    // a stone drags a little dust and a great deal of wind
    float n = texture(tNoise, vec2(vR.z*.12+vP.z*5., y*.3)).g;
    a = smoothstep(.35,.8,n*(1.-q)+.25*(1.-s))*(1.-s)*.5; c = mix(cB, cC, .5);
  } else {
    // a curse: cold flame combed into hairs
    float sw = sin(s*7.-uTime*16.+vP.z*9.)*.16*s, ay = abs(y+sw), n = texture(tNoise, vec2(s*.24-uTime*.35+vP.z, y*.18)).g;
    float b = (.34+.12*sin(s*3.1416))*pow(1.-s,.55), d = b*(.55+.75*n)-ay;
    a = smoothstep(-.02,.12,d); c = mix(cA, cB, smoothstep(.04,.18,d)); c = mix(c,cC,smoothstep(.16,.3,d));
  }
  a *= seen(vZ,.4);
  if(a<.004) discard;
  oCol = vec4(c*a, kind==9. || kind==2. || kind==4. ? a : a*.45);
}
`

export class Volley {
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
    this.ring = new Ring(g, paint(stage, { vert: VERT, frag: FRAG, uniforms: { tPlate: { value: plateTexture() } } }), [ROOM], 20, 6)
    this.mesh = this.ring.mesh
  }

  /** `ink`: another colour than that of the weapon; `size`: larger or smaller than usual */
  put(kind: ShotKind, x: number, y: number, z: number, tx: number, ty: number, tz: number, dur: number, after = 0, ink?: InkName, size = 1) {
    const L = LOOK[kind], born = U.uTime.value + after, d = this.ring.data, i = this.ring.next(born + dur + L.tail)
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = born
    d[i + 4] = tx; d[i + 5] = ty; d[i + 6] = tz; d[i + 7] = dur
    d[i + 8] = L.trail; d[i + 9] = L.arc; d[i + 10] = L.w * size; d[i + 11] = L.tail
    d[i + 12] = INK[ink ?? L.ink]; d[i + 13] = INK[ink ?? L.headInk]; d[i + 14] = SHAPE[L.head]; d[i + 15] = L.size * size
    d[i + 16] = L.weave ?? 0; d[i + 17] = Math.random()
  }

  flush() { this.ring.flush() }
  clear() { this.ring.clear(); this.ring.touch(0, false) }
}
