/**
 * Every fire of the land: hearth, torch, camp, pyre, burning oil. Whoever draws a thing with a fire on it says so with
 * `Fires.add`, each frame anew; one small sheet a tongue is then painted by the card: soft, always moving, white where it
 * is hottest, torn off at the top, with sparks above and its light on the ground.
 */
import * as THREE from 'three'
import type { Stage } from '../../render/stage.ts'
import { Ring, paint } from '../../fx/pool.ts'

const MOST = 72, STRIDE = 8, ROWS = 3

/** the fires of this frame: place, height, a number of its own */
export const Fires = {
  n: 0,
  at: new Float32Array(MOST * 5),
  begin() { this.n = 0 },
  add(x: number, y: number, z: number, k: number, seed: number) {
    if (this.n >= MOST || k < 0.04) return
    const i = this.n++ * 5, a = this.at
    a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = k; a[i + 4] = seed
  },
}

const VERT = /* glsl */ `
in vec4 a0;   // foot, height
in vec4 a1;   // seed, 0 back 1 front 2 light on the ground, -, alive
out vec2 vU; out float vZ; flat out vec3 vS; flat out float vNm;
void main(){
  if(a1.w<.5) GONE
  float k = a0.w, kind = a1.y;
  vec3 rt = vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up = vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]), w = a0.xyz;
  vec2 q = position.xy;
  if(kind>1.5) w += vec3(q.x*2.3*k+.0, .07, (q.y*2.-1.)*2.3*k);
  else {
    // it stands upright, but leans back a little toward the eye, or from above only its foot would be seen
    up = normalize(mix(vec3(0.,1.,0.), up, .45));
    float s = kind>.5 ? .68 : 1.;
    vec3 to = normalize(cameraPosition-w); to.y = 0.;
    w += rt*(q.x*.95*k*s+(kind>.5 ? sin(a1.x*7.)*.16*k : 0.))+up*(q.y*2.5*k*s-.10*k)+to*(kind>.5 ? .22*k : 0.);
  }
  vec4 vp = viewMatrix*vec4(w,1.);
  gl_Position = projectionMatrix*vp;
  vU = q; vZ = -vp.z-(kind>1.5 ? .5 : .12*k); vS = vec3(a1.x,kind,k); vNm = nightAt(a0.xz);
}
`
const FRAG = /* glsl */ `
in vec2 vU; in float vZ; flat in vec3 vS; flat in float vNm;
/** How much of the fire is really in sight. A crown that lets one see the man behind it is full of holes, and through each of
    them so bright a thing would shine as if no leaf were there: so the holes are counted, and what is mostly covered is covered. */
float open_(float z, float soft){
  float s = 0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) s += clamp((lin(texture(tDepth, (gl_FragCoord.xy+vec2(x,y)*1.5)*uPx).r)-z)/soft+.02, 0., 1.);
  return smoothstep(.30,.95,s/9.);
}
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
void main(){
  float sd = vS.x*.37, t = uTime+vS.x*3.1, x = vU.x, a, cover; vec3 c;
  float flick = .86+.10*sin(t*9.)+.07*sin(t*15.7+1.)+.06*sin(t*23.3);
  if(vS.y>1.5){
    float d = length(vec2(x, vU.y*2.-1.));
    a = pow(max(1.-d,0.),2.2)*flick*mix(.34,.20,vNm); c = vec3(1.5,.52,.13); cover = 0.;
  } else {
    // the sheet is two and a half times as high as the fire is said to be: the upper part is for sparks and torn tips
    float y = vU.y*1.55, sp = 1.+.35*vS.y;
    // the air it drags along bends everything, the more the higher
    float w1 = texture(tNoise, vec2(sd+x*.16, y*.22-t*.34*sp)).g-.5, w2 = texture(tNoise, vec2(sd*2.3-x*.40, y*.50-t*.62*sp)).g-.5;
    float bx = x+(w1*1.5+w2*.75)*y*.85+sin(t*2.1+y*2.6)*.05*y;
    float n = texture(tNoise, vec2(bx*.42+sd, y*.40-t*.80*sp)).g, m = texture(tNoise, vec2(bx*.95-sd, y*.85-t*1.35*sp)).g;
    // a drop: narrow at the foot, full above it, drawn out to nothing
    float wide = .60*smoothstep(-.10,.26,y)*pow(max(1.12-y,0.),.72)+.10, body = 1.-abs(bx)/wide;
    float heat = body*.92+(n*.95+m*.75-.92)*(.45+1.35*y)-y*.52+.30;
    heat *= smoothstep(-.02,.07,y);
    a = smoothstep(.03,.30,heat);
    // red smoke-edge, orange, yellow, nearly white
    c = mix(vec3(.62,.09,.012), vec3(1.55,.44,.04), smoothstep(.05,.26,heat));
    c = mix(c, vec3(1.95,1.05,.13), smoothstep(.22,.52,heat));
    c = mix(c, vec3(2.3,1.85,.72), smoothstep(.55,.95,heat));
    // at the very foot the gas burns thin
    a *= mix(.55,1.,smoothstep(.0,.16,y))*mix(1.,.72,vS.y);
    c *= flick*mix(1.,.66,vNm);
    cover = mix(.88,.50,vNm);
    if(vS.y<.5) for(int i=0;i<5;i++){
      float h = hash(float(i)+vS.x*1.7), q = fract(t*(.32+.25*h)+h*7.), r = hash(floor(t*(.32+.25*h)+h*7.)+float(i)*3.1);
      vec2 p = vec2((r-.5)*.5+sin(q*9.+h*20.)*.13*q+(r-.5)*q*.7, .35+q*1.35), d = (vec2(x,y)-p)*vec2(1.,1.45);
      float s = smoothstep(.022,.006,length(d))*(1.-q)*smoothstep(0.,.12,q);
      c = mix(c, vec3(3.2,1.3,.25), s*step(a,.6)); a = max(a, s); 
    }
  }
  a *= open_(vZ, .22*vS.z+.05);
  if(a<.004) discard;
  oCol = vec4(c*a, a*cover);
}
`

export class Blaze {
  readonly mesh: THREE.Mesh
  private ring: Ring
  private was = 0

  constructor(stage: Stage) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.ring = new Ring(g, paint(stage, { vert: VERT, frag: FRAG, side: THREE.DoubleSide }), [MOST * ROWS], STRIDE, 4.5)
    this.mesh = this.ring.mesh
  }

  /** after everything that burns has been put in its place */
  flush() {
    const d = this.ring.data, { n, at } = Fires, rows = n * ROWS
    // light on the ground first, then the back of every fire, then its front
    for (let r = 0; r < ROWS; r++) for (let i = 0; i < n; i++) {
      const j = (r * n + i) * STRIDE, q = i * 5
      d[j] = at[q]; d[j + 1] = at[q + 1]; d[j + 2] = at[q + 2]; d[j + 3] = at[q + 3]
      d[j + 4] = (at[q + 4] % 97) + r * 5.3; d[j + 5] = r === 0 ? 2 : r - 1; d[j + 7] = 1
    }
    for (let i = rows; i < this.was; i++) d[i * STRIDE + 7] = 0
    if (rows || this.was) this.ring.touch(0, rows > 0)
    this.was = rows
    this.ring.flush()
  }
  clear() { Fires.begin(); this.ring.clear(); this.was = 0 }
}
