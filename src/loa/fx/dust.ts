/**
 * Dust, powder smoke, soot and mist: soft bodies that take the light of the hour. Each is one square turned to the eye; the
 * shader makes a lump of it, lights it from the side of the sun or the moon, and lets it thin out from its own hollows.
 * There are two purses of them, so that the dust of a thousand feet never takes the smoke of a cannon away.
 */
import * as THREE from 'three'
import type { Stage } from '../../render/stage.ts'
import { U } from '../../render/uber.ts'
import { Ring, paint } from '../../fx/pool.ts'

/** colour (linear), how thick it can get, how fast its lumps roll */
const MATTER = {
  bui: [0.56, 0.41, 0.25, 0.66], khoi: [0.6, 0.585, 0.56, 0.72], den: [0.075, 0.066, 0.06, 0.7], suong: [0.42, 0.58, 0.58, 0.34], dat: [0.2, 0.14, 0.088, 0.8], ma: [0.5, 0.8, 0.7, 0.42], bot: [0.7, 0.8, 0.82, 0.62],
} as const
export type Matter = keyof typeof MATTER

const VERT = /* glsl */ `
in vec4 a0;   // birthplace, birth time
in vec4 a1;   // velocity, life
in vec4 a2;   // size at birth, full size, drag, how fast it rises by itself
in vec4 a3;   // colour, thickness
in vec4 a4;   // heat, seed, width, weight
out vec2 vQ; out float vZ; flat out vec4 vA, vC, vB; flat out vec2 vS; flat out vec3 vKey, vSky;
uniform vec3 uSun, uKeyD, uKeyN, uSkyD, uSkyN;
void main(){
  float t = uTime-a0.w, k = t/a1.w;
  if(!(k>=0. && k<1.)) GONE
  float dr = a2.z, e = dr>0. ? (1.-exp(-dr*t))/dr : t;
  vec3 p = a0.xyz+a1.xyz*e; p.y += a2.w*t-.5*a4.w*t*t;
  float s = mix(a2.x, a2.y, 1.-pow(1.-k,2.6)), r = (a4.y-.5)*5.+(a4.y>.5?1.:-1.)*t*.25;
  vec3 R = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), Up = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y);
  vec4 vp = viewMatrix*vec4(p+(R*position.x*a4.z+Up*position.y)*s,1.);
  gl_Position = projectionMatrix*vp;
  vQ = position.xy; vZ = -vp.z-s*.35;
  float nm = nightAt(p.xz);
  vA = vec4(k, t, a4.y, a4.x); vC = a3; vB = vec4(cos(r),sin(r),s,nm);
  vec3 L = nm>.5 ? normalize(uSun*vec3(-1.,1.,1.)) : uSun; vS = normalize(vec2(dot(L,R),dot(L,Up))+vec2(1e-4));
  // by moonlight smoke is grey before it is blue
  vec3 moon = mix(uKeyN, vec3(dot(uKeyN,vec3(.33))), .55), dim = mix(uSkyN, vec3(dot(uSkyN,vec3(.33))), .45);
  vKey = mix(uKeyD, moon, nm); vSky = mix(uSkyD, dim, nm);
}
`
const FRAG = /* glsl */ `
in vec2 vQ; in float vZ; flat in vec4 vA, vC, vB; flat in vec2 vS; flat in vec3 vKey, vSky;
void main(){
  float r2 = dot(vQ,vQ); if(r2>1.) discard;
  float k = vA.x, t = vA.y, sd = vA.z; vec2 q = vec2(vQ.x*vB.x-vQ.y*vB.y, vQ.x*vB.y+vQ.y*vB.x), u = q*.085+vec2(sd*7.31,sd*3.17), s = vec2(vS.x*vB.x-vS.y*vB.y, vS.x*vB.y+vS.y*vB.x);
  float a1 = texture(tNoise, u+t*.006).g, a2 = texture(tNoise, u*2.3-t*.014).g, b1 = texture(tNoise, u+s*.020+t*.006).g;
  float n = a1*.7+a2*.3, d = (1.-r2)*1.25+(n-.5)*1.7-.22-k*.55;
  float a = smoothstep(0.,.8,d)*vC.a*smoothstep(0.,.06,k)*(1.-k*k)*seen(vZ,.5+vB.z*.5); if(a<.006) discard;
  float lit = clamp(.46+.42*dot(vQ,vS)+(a1-b1)*3.4+(a2-.5)*.5, 0., 1.);
  vec3 L = vC.rgb*(vSky*.42+vKey*(.10+.40*lit));
  // what is born in fire glows from within for a moment
  float h = vA.w*exp(-k*8.)*smoothstep(.25,1.1,d+n*.4); L += vec3(3.2,1.05,.22)*h;
  float kk = max(a,.25); oCol = vec4(pow(L*a/kk, vec3(1./2.2))*kk, a);
}
`

const GOOD = 300, POOR = 260

export class Dust {
  readonly mesh: THREE.Mesh
  private ring: Ring
  /** 1 while the crowd is being drawn */
  low: 0 | 1 = 0

  constructor(stage: Stage) {
    this.ring = new Ring(new THREE.PlaneGeometry(2, 2), paint(stage, { vert: VERT, frag: FRAG, uniforms: { uSun: U.uSun, uKeyD: U.uKeyD, uKeyN: U.uKeyN, uSkyD: U.uSkyD, uSkyN: U.uSkyN } }), [GOOD, POOR], 20, 3)
    this.mesh = this.ring.mesh
  }

  put(m: Matter, x: number, y: number, z: number, vx: number, vy: number, vz: number, s0: number, s1: number, life: number, after = 0, drag = 2.4, lift = 0, heat = 0, thick = 1, wide = 1, fall = 0) {
    const c = MATTER[m], born = U.uTime.value + after, d = this.ring.data, i = this.ring.next(born + life, this.low)
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = born
    d[i + 4] = vx; d[i + 5] = vy; d[i + 6] = vz; d[i + 7] = life
    d[i + 8] = s0; d[i + 9] = s1; d[i + 10] = drag; d[i + 11] = lift
    d[i + 12] = c[0]; d[i + 13] = c[1]; d[i + 14] = c[2]; d[i + 15] = c[3] * thick
    d[i + 16] = heat; d[i + 17] = Math.random(); d[i + 18] = wide; d[i + 19] = fall
  }

  flush() { this.ring.flush() }
  clear() { this.ring.clear(); this.ring.touch(0, false); this.ring.touch(1, false) }
}
