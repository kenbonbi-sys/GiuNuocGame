/**
 * Every small thing in the air or on the ground, in one draw call: flames, smoke, spray, sparks and splinters.
 * All come from one sheet of shapes; what a shape is made of (`MATTER`) decides how it is shaded.
 *
 *   fx.stamp('sang', 'sao', 'vang').at(x, y, z).size(.2, .9).life(.25).put()
 *
 * `stamp` starts a new print with plain defaults, the chained calls change them, `put` writes the row.
 * Layers are drawn in this order: nen (mist and what lies on the sea), khoi (smoke), then the three
 * tones of large flames so that many tongues melt into one fire, then vat (solid bits), then sang
 * (light), then xa (petals, birds, fireflies: things that live long and must outlast any fight).
 */
import * as THREE from 'three'
import type { Stage } from '../render/stage.ts'
import { U } from '../render/uber.ts'
import { TAU } from '../core/math.ts'
import { Ring, paint } from './pool.ts'
import { plateTexture, SHAPE, COLS, ROWS, type Shape } from './plates.ts'
import { INK, type InkName } from './inks.ts'

const LAYERS = { nen: 112, khoi: 288, ngoai: 224, giua: 224, trong: 224, vat: 704, sang: 704, xa: 256 }
export type Layer = keyof typeof LAYERS
const LAYER = Object.fromEntries(Object.keys(LAYERS).map((k, i) => [k, i])) as Record<Layer, number>

const enum Move { Free = 0, Still = 10, Home = 20, Swirl = 30 }
const enum Face { Eye = 0, Speed = 1, Axis = 2, Tumble = 3, Flat = 4, Bird = 5 }

/** 1 fire, 2 smoke and dust, 3 water, 4 light; everything else is solid */
const MATTER: Partial<Record<Shape, number>> = {
  luaA: 1, luaB: 1, luaC: 1, cao: 1, tan: 1, khoiA: 2, khoiB: 2, khoiC: 2, bui: 2, may: 2,
  giot: 3, toe: 3, bot: 3, ngon: 3, vongNuoc: 3, song: 3, bong: 3, cham: 4, manh: 4, sao: 4, mat: 4, tia: 4, chop: 4, chem: 4,
}
const KIND = Array.from({ length: COLS * ROWS }, (_, i) => MATTER[Object.keys(SHAPE)[i] as Shape] ?? 0)

const VERT = /* glsl */ `
const float BONG = ${SHAPE.bong.toFixed(1)}, IRON = ${INK.sat.toFixed(1)};
const float KIND[${KIND.length}] = float[](${KIND.map(k => k.toFixed(1)).join(',')});
in vec4 a0;   // birthplace, birth time
in vec4 a1;   // velocity (or axis), life
in vec4 a2;   // size at birth, full size, gravity, drag
in vec4 a3;   // shape, ink, roll, spin
in vec4 a4;   // move + face, floor height, sway, seed
in vec4 a5;   // anchor, stretch, when it starts to go (negative: shrink instead of burning away), width
uniform vec3 uHero, uDrum;
out vec2 vUv, vQ; out float vZ, vY;
flat out vec3 cL, cA, cB, cC; flat out vec4 vP; flat out vec2 vSeed;

vec3 spinAbout(vec3 v, vec3 k, float a){ return v*cos(a) + cross(k,v)*sin(a) + k*dot(k,v)*(1.-cos(a)); }

void main(){
  float t = uTime-a0.w, life = a1.w, k = t/life;
  if(!(k>=0. && k<1.)) GONE
  vec3 p = a0.xyz, v = a1.xyz, vel = v;
  float g = a2.z, dr = a2.w, sd = a4.w, floorY = a4.y, tr = t, down = 0.;
  float mv = floor(a4.x/10.+.01), fc = a4.x-mv*10.;
  if(mv==0. || mv==2.){
    float ex = dr>0. ? exp(-dr*t) : 1., e = dr>0. ? (1.-ex)/dr : t;
    p.xz += v.xz*e; vel.xz = v.xz*ex;
    if(floorY>-90.){
      // falls, bounces once, lies still
      float q = sqrt(max(v.y*v.y+2.*g*(p.y-floorY), 0.)), t1 = (v.y+q)/g, vb = q*.36, t2 = 2.*vb/g;
      if(t<t1){ p.y += v.y*t-.5*g*t*t; vel.y -= g*t; }
      else { float u = min(t-t1, t2); p.y = floorY+vb*u-.5*g*u*u; vel.y = vb-g*u; tr = t1+u; down = smoothstep(t2*.4, t2, t-t1); }
    } else if(dr>0.){ p.y += v.y*e-g/dr*(t-e); vel.y = v.y*ex-g*e; }
    else { p.y += v.y*t-.5*g*t*t; vel.y -= g*t; }
  } else if(mv==3.){
    // round an upright axis: v = radius, its growth, turn rate; drag = climb rate
    float a = a3.z+v.z*t, r = v.x+v.y*t;
    vec2 o = vec2(cos(a), sin(a));
    p += vec3(o.x*r, dr*t, o.y*r);
    vel = vec3(o.x*v.y-o.y*r*v.z, dr, o.y*v.y+o.x*r*v.z);
  }
  p += a4.z*min(t,1.)*vec3(sin(t*2.1+sd*40.), .5*sin(t*1.7+sd*23.), cos(t*1.9+sd*31.));

  float s = mix(a2.x, a2.y, 1.-pow(1.-k,3.)), gone = smoothstep(abs(a5.z), 1., k);
  if(a5.z<0.){ s *= 1.-gone; gone = 0.; }
  // what stays long comes quietly
  if(life>4.) s *= smoothstep(0.,.7,t);
  if(mv==2.){ float h = k*k*k; p = mix(p, a5.y>.5 ? uDrum : uHero, h); s *= 1.-.55*h; }

  vec3 R = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x);
  vec3 Up = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y);
  vec3 F = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
  vec2 c = position.xy*vec2(a5.w,1.); c.y += a5.x;
  float roll = a3.z+a3.w*tr, shade = 1.;
  if(mv==3.) roll = 0.;
  vec3 X = R, Y = Up;
  if(fc==0.){ X = R*cos(roll)+Up*sin(roll); Y = Up*cos(roll)-R*sin(roll); }
  else if(fc==1.){
    vec3 d = vel-F*dot(vel,F); float l = length(d);
    if(l>1e-4) Y = d/l;
    X = cross(Y,F); c.y *= 1.+a5.y*l;
  } else if(fc==2.){
    // stands along a fixed direction, still trembling from the strike
    Y = normalize(v); X = normalize(cross(Y,F));
    float q = a3.z+a3.w*exp(-7.*t)*sin(t*46.); vec3 y0 = Y; Y = Y*cos(q)+X*sin(q); X = X*cos(q)-y0*sin(q);
  } else if(fc==3.){
    vec3 ax = normalize(vec3(fract(sd*7.3)-.5, fract(sd*13.7)-.3, fract(sd*3.1)-.5));
    X = mix(spinAbout(vec3(1.,0.,0.), ax, roll), vec3(cos(sd*6.),0.,sin(sd*6.)), down);
    Y = mix(spinAbout(vec3(0.,1.,0.), ax, roll), vec3(-sin(sd*6.),0.,cos(sd*6.)), down);
    X = normalize(X); Y = normalize(Y-X*dot(X,Y));
    vec3 n = cross(X,Y); if(dot(n,F)<0.) n = -n;
    shade = dot(n, vec3(-.4,.85,.3))>.35 ? 1. : .72;
  } else if(fc==4.){
    X = vec3(cos(roll),0.,sin(roll)); Y = vec3(sin(roll),0.,-cos(roll));
    if(floorY<-98.5) p.y = max(p.y, uWaterY+swell(p.xz)+.05);
  } else {
    // birds: heading along the flight, wings beating, tipped a little toward the eye
    vec3 h = normalize(vec3(vel.x, vel.y*.4, vel.z)+vec3(1e-4,0.,0.));
    vec3 n = normalize(vec3(0.,1.,0.)+F*.55);
    X = h; Y = normalize(cross(n,h)); c.y *= .62+.38*sin(uTime*a3.w+sd*40.);
  }
  vec3 w = p+(X*c.x+Y*c.y)*s;
  vec4 vp = viewMatrix*vec4(w,1.);
  gl_Position = projectionMatrix*vp;
  vZ = -vp.z-(.3+s*.7); vY = fc==4. ? 1e3 : w.y;

  float cell = floor(a3.x+.5);
  vUv = (vec2(mod(cell,${COLS}.), floor(cell/${COLS}.))+vec2(position.x*.5+.5, .5-position.y*.5))/vec2(${COLS}.,${ROWS}.);
  vQ = position.xy*.07+vec2(sd,sd*1.7);
  float nm = nightAt(p.xz), ik = a3.y, kind = KIND[int(cell)];
  if(cell==BONG && ik==IRON) kind = 0.;                           // the same round shape is a bubble or a cannonball
  // fire and light are as bright at noon as at midnight
  if(kind==1. || kind==4.) nm = 1.;
  vec4 d0 = tone(ik,0), n0 = tone(ik,4), n1 = tone(ik,5);
  float fl = shade*(1.-n1.a*nm*(.35+.35*sin(uTime*(21.+sd*13.)+sd*90.)));
  cL = mix(d0.rgb, n0.rgb, nm); cA = mix(tone(ik,1).rgb, n1.rgb, nm)*fl;
  cB = mix(tone(ik,2).rgb, tone(ik,6).rgb, nm)*fl; cC = mix(tone(ik,3).rgb, tone(ik,7).rgb, nm)*fl;
  vP = vec4(gone, mix(d0.a, n0.a, nm), nm, kind); vSeed = vec2(sd, t);
}
`

const FRAG = /* glsl */ `
in vec2 vUv, vQ; in float vZ, vY;
flat in vec3 cL, cA, cB, cC; flat in vec4 vP; flat in vec2 vSeed;
uniform sampler2D tPlate;
void main(){
  float kind = vP.w, eaten = vP.x*(.12+1.05*texture(tNoise,vQ).g), a; vec3 c;
  vec2 cellPx = vec2(${COLS}.,${ROWS}.);
  float front = seen(vZ,.35)*smoothstep(-.3,.05,vY-uWaterY)*vP.y;
  if(kind==2.){
    // smoke and dust: a soft body that boils as it rises, lit from above
    vec2 roll = vec2(texture(tNoise, vQ*2.6+vec2(vSeed.x,-vSeed.y*.10)).g, texture(tNoise, vQ*2.6+vec2(.5,vSeed.y*.08)).g)-.5;
    float b = texture(tPlate, vUv+roll*.16/cellPx).a, up = texture(tPlate, vUv+(roll*.16+vec2(-.05,-.10))/cellPx).a, n = texture(tNoise, vQ*5.5+roll*.3-vec2(0.,vSeed.y*.05)).g;
    a = smoothstep(.20,.86, b-(.48-n)*.62-vP.x*.75); if(a<.004) discard;
    float lit = clamp(.55+(b-up)*2.2+(n-.5)*.9, 0., 1.);
    // even black powder smoke catches some sky
    c = max(mix(cB*.62, mix(cA,cC,.35), lit), mix(vec3(.20,.19,.18), vec3(.10,.11,.14), vP.z)*(.6+.8*lit)); a *= .74*front;
    oCol = vec4(c*a, a); return;
  }
  if(kind==1.){
    // fire: the shape is only where it burns; its tongues tear and run upward
    vec2 lick = vec2(texture(tNoise, vQ*3.+vec2(vSeed.x,vSeed.y*.75)).g, texture(tNoise, vQ*2.2+vec2(.3,vSeed.y*.9)).r)-.5;
    vec4 b = texture(tPlate, vUv+lick*vec2(.20,.26)/cellPx); float d = b.a-.34-eaten*.8, heat = clamp(d*1.5+b.g*.22+b.b*.30+lick.x*.5, 0., 1.);
    a = smoothstep(0.,.22,d); if(a<.004) discard;
    c = mix(cA*vec3(.95,.55,.5), cB, smoothstep(.12,.48,heat)); c = mix(c, cC, smoothstep(.55,.95,heat)); a *= front;
    // mostly light, a little soot
    oCol = vec4(c*a*(.55+.75*heat), a*.42); return;
  }
  vec4 b = texture(tPlate, vUv);
  float d = b.a-.5-eaten, w = clamp(fwidth(b.a), .002, .4), body = clamp(d/w+.5, 0., 1.);
  if(kind==4.){
    // light: a hot core and a breath of glow past its own edge
    float glow = smoothstep(.10,.62,b.a-eaten); if(glow<.004) discard;
    float core = smoothstep(.55,1.,b.a); c = mix(cA, cB, max(core, b.g*.45)); c = mix(c, cC, max(core*core, b.b)); glow *= front;
    oCol = vec4(c*(body*front*.85+glow*glow*.35), body*front*.45); return;
  }
  if(body<=0.) discard;
  float rim = 1.-smoothstep(0.,.22,d), a0 = body*front;
  if(kind==3.){
    // water: clear in the middle, bright at the rim and where it catches the light
    c = mix(cA, cC, .30+.45*rim); c = mix(c, vec3(1.)*mix(1.,.55,vP.z), smoothstep(.35,.65,b.b)*.8+smoothstep(.35,.65,b.g)*.12); a = a0*(.34+.42*rim+.4*b.b);
    oCol = vec4(c*a, a); return;
  }
  // solid bits: two tones of their own matter, a worn face, a darker edge
  c = mix(cA, cB, smoothstep(.3,.7,b.g)*.8); c = mix(c, cC, smoothstep(.3,.7,b.b)*.7);
  c *= .80+.40*texture(tNoise, vQ*4.).g; c = mix(c, cL, max(smoothstep(.35,.65,b.r)*.5, rim*.38));
  oCol = vec4(c*a0, a0);
}
`

export class Sprites {
  readonly mesh: THREE.Mesh
  private ring: Ring
  /** where homing prints fly: the hero's chest and the drum */
  readonly hero = new THREE.Vector3()
  readonly drum = new THREE.Vector3()

  // the print being prepared
  private layer = 0; private shape = 0; private ink = 0; private mode = 0
  private x = 0; private y = 0; private z = 0; private vx = 0; private vy = 0; private vz = 0
  private s0 = 0; private s1 = 0; private g = 0; private dr = 0; private rot = 0; private spin = 0
  private ground = 0; private wob = 0; private anchor = 0; private str = 0; private go = 0; private asp = 0
  private wait = 0; private span = 0; private seed = 0

  constructor(stage: Stage) {
    const quad = new THREE.PlaneGeometry(2, 2)
    const mat = paint(stage, { vert: VERT, frag: FRAG, uniforms: { tPlate: { value: plateTexture() }, uHero: { value: this.hero }, uDrum: { value: this.drum } } })
    this.ring = new Ring(quad, mat, Object.values(LAYERS), 24, 5)
    this.mesh = this.ring.mesh
  }

  stamp(layer: Layer, shape: Shape, ink: InkName) {
    this.layer = LAYER[layer]; this.shape = SHAPE[shape]; this.ink = INK[ink]; this.mode = Move.Free + Face.Eye
    this.x = this.y = this.z = this.vx = this.vy = this.vz = 0
    this.s0 = this.s1 = 0.5; this.g = this.dr = this.rot = this.spin = this.wob = this.anchor = this.str = this.wait = 0
    this.ground = -99; this.go = 0.55; this.asp = 1; this.span = 1; this.seed = Math.random()
    return this
  }
  at(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; return this }
  vel(x: number, y: number, z: number) { this.vx = x; this.vy = y; this.vz = z; return this }
  /** seconds on stage; `go` = share of life after which it burns away (negative: shrinks instead) */
  life(s: number, go = this.go) { this.span = s; this.go = go; return this }
  /** half size at birth and when grown */
  size(a: number, b = a) { this.s0 = a; this.s1 = b; return this }
  grav(g: number) { this.g = g; return this }
  drag(d: number) { this.dr = d; return this }
  roll(a: number, spin = 0) { this.rot = a; this.spin = spin; return this }
  /** start later */
  after(s: number) { this.wait = s; return this }
  /** width as a share of height */
  wide(k: number) { this.asp = k; return this }
  /** 1 stands on its birthplace, -1 hangs from it by the tip */
  foot(k = 1) { this.anchor = k; return this }
  sway(w: number) { this.wob = w; return this }
  /** point along the flight; `stretch` lengthens it with speed */
  streak(stretch = 0) { this.mode = Move.Free + Face.Speed; this.str = stretch; return this }
  /** planted along a direction, trembling at first */
  along(x: number, y: number, z: number, tremble = 0) { this.vx = x; this.vy = y; this.vz = z; this.mode = Move.Still + Face.Axis; this.spin = tremble; return this }
  /** a loose piece of card turning in the air; lands on `floor` if given */
  tumble(spin: number, floor = -99) { this.mode = Move.Free + Face.Tumble; this.rot = Math.random() * TAU; this.spin = spin; this.ground = floor; return this }
  /** lies on the ground, or on the sea if that is higher */
  flat(a = Math.random() * TAU, spin = 0) { this.mode = Move.Free + Face.Flat; this.rot = a; this.spin = spin; return this }
  toHero() { this.mode = Move.Home + Face.Eye; this.str = 0; return this }
  toDrum() { this.mode = Move.Home + Face.Eye; this.str = 1; return this }
  /** circles its birthplace: start angle, radius, growth and turn per second, climb per second */
  swirl(a: number, r: number, dr: number, turn: number, climb = 0) { this.mode = Move.Swirl + Face.Eye; this.rot = a; this.vx = r; this.vy = dr; this.vz = turn; this.dr = climb; return this }
  /** flies like a drum bird, `beat` radians of wing per second. After `vel` or `swirl` */
  bird(beat: number) { this.mode = this.mode - (this.mode % 10) + Face.Bird; this.spin = beat; return this }

  put() {
    const born = U.uTime.value + this.wait, d = this.ring.data, i = this.ring.next(born + this.span, this.layer)
    d[i] = this.x; d[i + 1] = this.y; d[i + 2] = this.z; d[i + 3] = born
    d[i + 4] = this.vx; d[i + 5] = this.vy; d[i + 6] = this.vz; d[i + 7] = this.span
    d[i + 8] = this.s0; d[i + 9] = this.s1; d[i + 10] = this.g; d[i + 11] = this.dr
    d[i + 12] = this.shape; d[i + 13] = this.ink; d[i + 14] = this.rot; d[i + 15] = this.spin
    d[i + 16] = this.mode; d[i + 17] = this.ground; d[i + 18] = this.wob; d[i + 19] = this.seed
    d[i + 20] = this.anchor; d[i + 21] = this.str; d[i + 22] = this.go; d[i + 23] = this.asp
  }

  flush() { this.ring.flush() }
  clear() { this.ring.clear() }
}
