/**
 * The one opaque material. Writes two targets:
 *   0: rgb colour (already lit, display space), a = glow (0..1, picked up by bloom)
 *   1: rg = view normal xy, b = region id (lines run where it changes), a = whose line and how heavy:
 *      0..0.32 the land and what stands on it, 0.34..0.66 the enemy, 0.68..1 the hero
 * Every object in the world uses this shader, or the terrain variant of it.
 *
 * It exists in three editions, chosen by LIGHT: 1 day only, 2 night only, 0 both, for the seconds in which one runs
 * over the other. `Light` switches all of them together. FADE is left out where nothing ever dissolves: a shader that
 * may throw pixels away keeps a graphics card from skipping what is hidden.
 */
import * as THREE from 'three'
import { makePaletteTexture, pal } from './palette.ts'
import { bandAtlas, drumFace } from './motif.ts'
import { Rng } from '../core/math.ts'

export const MAX_LIGHTS = 14

/** Tiling noise: r = soft value noise, g = finer, b = white, a = streaks. */
function makeNoise(size = 256) {
  const rng = new Rng(99), data = new Uint8Array(size * size * 4)
  const layer = (cells: number) => {
    const g = Array.from({ length: cells * cells }, () => rng.next())
    return (x: number, y: number) => {
      const fx = (x / size) * cells, fy = (y / size) * cells
      const ix = Math.floor(fx), iy = Math.floor(fy)
      const u = fx - ix, v = fy - iy, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v)
      const at = (a: number, b: number) => g[((b + cells) % cells) * cells + ((a + cells) % cells)]
      return (at(ix, iy) * (1 - su) + at(ix + 1, iy) * su) * (1 - sv) + (at(ix, iy + 1) * (1 - su) + at(ix + 1, iy + 1) * su) * sv
    }
  }
  const a = layer(8), b = layer(16), c = layer(32), d = layer(64), e = layer(128)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4
    data[i] = 255 * (a(x, y) * 0.5 + b(x, y) * 0.3 + c(x, y) * 0.2)
    data[i + 1] = 255 * (c(x, y) * 0.45 + d(x, y) * 0.35 + e(x, y) * 0.2)
    data[i + 2] = 255 * rng.next()
    data[i + 3] = 255 * (layerStreak(x, y))
  }
  function layerStreak(x: number, y: number) { return d((x * 0.12) % size, y * 1) * 0.6 + e((x * 0.2) % size, y) * 0.4 }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

const canvasTex = (c: HTMLCanvasElement, repeat = false) => {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = 8
  t.flipY = false
  if (repeat) t.wrapS = THREE.RepeatWrapping
  return t
}

/** Uniforms shared by every shader in the game. Change `.value`, never replace the object. */
export const U = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  tPal: { value: null as unknown as THREE.Texture },
  tNoise: { value: null as unknown as THREE.Texture },
  tBand: { value: null as unknown as THREE.Texture },
  tFace: { value: null as unknown as THREE.Texture },
  /** direction toward the sun or moon */
  uSun: { value: new THREE.Vector3(-0.55, 0.72, 0.42).normalize() },
  /** colour of shaded paper by day (multiplied) */
  uShade: { value: new THREE.Color(0.80, 0.68, 0.63) },
  /** x radius of the wavefront, y night amount inside, z night amount outside, w softness */
  uFront: { value: new THREE.Vector4(-10, 0, 0, 0.35) },
  uWaterY: { value: 0 },
  uShadowMat: { value: new THREE.Matrix4() },
  tShadow: { value: null as unknown as THREE.DepthTexture },
  uLightPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -99, 0, 1)) },
  uLightCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
  /** which of them reach a square of the ground: one bit each, on a grid of LAMP_CELLS squares over LAMP_SPAN units */
  tLamps: { value: null as unknown as THREE.DataTexture },
}
export const LAMP_CELLS = 32, LAMP_SPAN = 96

/** Writes down which lamps reach which squares. A pixel then asks only the two or three that matter to it, not all. */
export function spreadLamps(n: number) {
  const t = U.tLamps.value, a = t.image.data as Uint16Array, k = LAMP_CELLS / LAMP_SPAN, at = (v: number) => Math.max(0, Math.min(LAMP_CELLS - 1, Math.floor((v + LAMP_SPAN / 2) * k)))
  a.fill(0)
  for (let i = 0; i < n; i++) {
    const p = U.uLightPos.value[i], x1 = at(p.x + p.w), z0 = at(p.z - p.w), z1 = at(p.z + p.w), x0 = at(p.x - p.w)
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      // the nearest point of the square
      const dx = Math.max((x / k - LAMP_SPAN / 2) - p.x, 0, p.x - ((x + 1) / k - LAMP_SPAN / 2)), dz = Math.max((z / k - LAMP_SPAN / 2) - p.z, 0, p.z - ((z + 1) / k - LAMP_SPAN / 2))
      if (dx * dx + dz * dz < p.w * p.w || x === 0 || z === 0 || x === LAMP_CELLS - 1 || z === LAMP_CELLS - 1) a[z * LAMP_CELLS + x] |= 1 << i
    }
  }
  t.needsUpdate = true
}

export function initShared() {
  if (U.tPal.value) return
  U.tPal.value = makePaletteTexture()
  U.tNoise.value = makeNoise()
  const g = (U.tLamps.value = new THREE.DataTexture(new Uint16Array(LAMP_CELLS * LAMP_CELLS), LAMP_CELLS, LAMP_CELLS, THREE.RedIntegerFormat, THREE.UnsignedShortType))
  g.internalFormat = 'R16UI'; g.unpackAlignment = 2; g.needsUpdate = true
  U.tBand.value = canvasTex(bandAtlas(), true)
  U.tFace.value = canvasTex(drumFace(1024))
}

export const GLSL_SHARED = /* glsl */ `
/** the day's value, the night's, or what is between them where both editions are in one shader */
#if LIGHT == 1
  #define BY(d,n) (d)
#elif LIGHT == 2
  #define BY(d,n) (n)
#else
  #define BY(d,n) mix(d,n,nm)
#endif
uniform float uTime;
uniform vec4 uFront;
uniform sampler2D tNoise;
/** 0 = day print, 1 = night lacquer, at a point of the ground plane */
float nightAt(vec2 p){
  if(uFront.y==uFront.z) return uFront.y;
  float n = texture(tNoise, p*.021).r*.6 + texture(tNoise, p*.09).g*.4;
  float d = length(p) + (n-.5)*7.;
  return mix(uFront.z, uFront.y, smoothstep(-uFront.w, uFront.w, uFront.x - d));
}
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
`

const VERT = /* glsl */ `
in float aPal;
in vec4 aAnim;
in float aLine;
#ifdef USE_INSTANCING
  /** x hit flash 0..1, y phase, z wiggle speed, w sink/dissolve 0..1 */
  in vec4 iA;
#else
  uniform vec4 uA;
#endif
uniform float uTime, uWind;
uniform mat4 uShadowMat;
uniform float uId;
flat out float vPal;
flat out float vId;
flat out float vLine;
flat out vec4 vI;
out vec3 vW; out vec3 vN; out vec3 vL; out vec3 vShadow;
#ifdef TERRAIN
  in vec4 aT;               // tile id, angle, radial 0..1, part (0 top, 1 lip, 2 wall)
  uniform highp sampler2D tTiles;
  out vec4 vT; flat out vec4 vS; flat out vec4 vC; out float vDrop;
#endif
void main(){
  vPal = aPal; vLine = aLine;
  #ifdef USE_INSTANCING
    vI = iA;
    // the corner of the matrix that is always nought carries the region number of a batch
    mat4 im = instanceMatrix; vId = uId + im[0].w; im[0].w = 0.;
    mat4 M = modelMatrix * im;
  #else
    vI = uA; vId = uId;
    mat4 M = modelMatrix;
  #endif
  vec3 p = position;
  p += aAnim.xyz * sin(uTime * (vI.z == 0. ? 2.2*uWind : vI.z) + aAnim.w + vI.y);
  vL = p;
  #ifdef TERRAIN
    vS = texelFetch(tTiles, ivec2(int(aT.x+.5), 0), 0);
    vC = texelFetch(tTiles, ivec2(int(aT.x+.5), 1), 0);
    vT = aT; vDrop = -p.y;
    p.y += vS.x;
  #endif
  vec4 w = M * vec4(p, 1.);
  vW = w.xyz;
  vN = normalize(mat3(M) * normal);
  vShadow = (uShadowMat * vec4(w.xyz + vN*.06, 1.)).xyz * .5 + .5;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

const FRAG = /* glsl */ `
precision highp float;
precision highp sampler2DShadow;
#ifdef DEPTH_ONLY
  out vec4 oDepth;
  void main(){ oDepth = vec4(1.); }
#else
layout(location=0) out vec4 oCol;
layout(location=1) out vec4 oInfo;
flat in float vPal; flat in float vLine; flat in vec4 vI; flat in float vId;
in vec3 vW; in vec3 vN; in vec3 vL; in vec3 vShadow;
uniform sampler2D tPal, tBand, tFace;
uniform sampler2DShadow tShadow;
uniform vec3 uSun, uShade;
uniform float uWaterY;
uniform float uWho;
uniform highp usampler2D tLamps;
uniform vec4 uLightPos[${MAX_LIGHTS}];
uniform vec3 uLightCol[${MAX_LIGHTS}];
${GLSL_SHARED}
#ifdef TERRAIN
  in vec4 vT; flat in vec4 vS; flat in vec4 vC; in float vDrop;
  uniform float uHover, uPlan;
#endif

vec3 dayC(float i){ return texelFetch(tPal, ivec2(int(i+.5),0),0).rgb; }
vec3 nightC(float i){ return texelFetch(tPal, ivec2(int(i+.5),1),0).rgb; }

float shadow(float ndl){
  if(vShadow.x<0.||vShadow.x>1.||vShadow.y<0.||vShadow.y>1.||vShadow.z>1.) return 1.;
  float b = mix(.0016, .0004, clamp(ndl,0.,1.));
  float s = 0.;
  const float t = 1./2048.;
  s += textureLod(tShadow, vec3(vShadow.xy+vec2(-t,-t)*.7, vShadow.z-b), 0.);
  s += textureLod(tShadow, vec3(vShadow.xy+vec2( t,-t)*.7, vShadow.z-b), 0.);
  s += textureLod(tShadow, vec3(vShadow.xy+vec2(-t, t)*.7, vShadow.z-b), 0.);
  s += textureLod(tShadow, vec3(vShadow.xy+vec2( t, t)*.7, vShadow.z-b), 0.);
  return smoothstep(.35,.65,s*.25);
}

/** Broken eggshell set in lacquer: pale chips, dark seams. */
float eggshell(vec3 p, vec3 n){
  vec3 a = abs(n);
  vec2 q = a.y>a.x&&a.y>a.z ? p.xz : (a.x>a.z ? p.zy : p.xy);
  q *= 5.5;
  vec2 c = floor(q), f = fract(q);
  float d1=9., d2=9.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 o = vec2(x,y);
    vec2 r = o + vec2(hash21(c+o), hash21(c+o+17.3)) - f;
    float d = dot(r,r);
    if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d;
  }
  float w = fwidth(q.x)+fwidth(q.y);
  float e = sqrt(d2)-sqrt(d1);
  return mix(smoothstep(.04, .04+.10+w*.6, e), .82, clamp(w*.9-.25,0.,1.));
}

void main(){
  vec3 N = normalize(vN);
  if(!gl_FrontFacing) N = -N;
  #if LIGHT == 1
    const float nm = 0.;
  #elif LIGHT == 2
    const float nm = 1.;
  #else
    float nm = nightAt(vW.xz);
  #endif
  float pi = vPal, line = vLine, id = vPal;
  float mask = 0.;          // engraved motif under this pixel
  float soak = 0.;
  vec3 dC, nC; vec4 fl;

  #ifdef TERRAIN
    float part = vT.w, ring = vC.y, rnd = vC.w;
    float r = length(vW.xz);
    pi = vC.x;
    vec3 topD = dayC(pi), topN = nightC(pi);
    // cut-paper patches so a tile is never one dead flat tone
    float pt = texture(tNoise, vW.xz*.045 + rnd).r;
    float patchy = smoothstep(.50,.515, pt + (texture(tNoise, vW.xz*.3).g-.5)*.10);
    topD = mix(topD, topD*vec3(.94,.935,.84), patchy);
    topN = mix(topN, topN*1.35 + vec3(.012,.004,.0), patchy);
    // silt left by last night's flood
    soak = vS.z;
    if(soak>.0){
      float st = smoothstep(.62-.35*soak,.64-.35*soak, texture(tNoise, vec2(vT.y*3., r*.16)).g);
      topD = mix(topD, dayC(PHUSA), st*.75); topN = mix(topN, nightC(PHUSA), st*.8);
    }
    dC = topD; nC = topN;
    fl = vec4(0.);
    if(part<.5){
      if(ring<.5){
        vec2 uv = vW.xz/14. + .5;
        mask = texture(tFace, uv).r;
      } else {
        float bh = ring>4.5 ? .15 : .185;                // band height in v
        float v0 = .775;
        float bv = (vT.z - v0)/bh;
        float edge = 0.;
        float len = (ring>4.5?6.:6.4)*bh;               // band height in world units
        float row = ring<1.5?3.: ring<2.5?1.: ring<3.5?2.: ring<4.5?0.:6.;
        float R0 = ring<1.5?12.: ring<2.5?18.: ring<3.5?24.5: ring<4.5?31.:37.;
        float reps = max(1., floor(6.28318*R0/(len*16.)+.5));
        float u = vT.y/6.28318*reps;
        if(bv>0.&&bv<1.) mask = texture(tBand, vec2(-u, (row + mix(.03,.97,1.-bv))/8.)).r;
        float lw = .018;
        mask = max(mask, 1.-smoothstep(lw, lw+.012, abs(vT.z-(v0-.03))));
        mask = max(mask, 1.-smoothstep(lw, lw+.012, abs(vT.z-(v0+bh+.018))));
      }
      id = 60. + mod(floor(vT.x+.5)*7., 37.);
    } else {
      // cliff: lip, then strata. At night the strata are layers of rubbed lacquer.
      float wob = (texture(tNoise, vec2(vT.y*1.6, vW.y*.02)).r-.5)*.5;
      float h = vDrop + wob;
      float str = texture(tNoise, vec2(vT.y*9., vW.y*.05)).b;
      dC = h<.30 ? topD*.86 : (h<.95 ? dayC(DATSAM) : (h<1.12 ? dayC(DAT) : dayC(DATDAM)));
      nC = h<.30 ? nightC(DAT) : (h<.42 ? nightC(VANG)*.8 : (h<.95 ? nightC(DATSAM) : (h<1.05 ? nightC(VANG)*.45 : nightC(DATDAM))));
      float notch = step(.80, texture(tNoise, vec2(vT.y*5.2, .3+floor(h*3.)*.21)).g + .16*step(.3,h));
      dC *= 1. - .16*notch;
      id = 200. + (h<.30 ? 0. : (h<.95 ? 9. : (h<1.12 ? 18.: 27.)));
      line *= .85;
    }
  #else
    dC = dayC(pi); nC = nightC(pi);
    fl = texelFetch(tPal, ivec2(int(pi+.5),2),0);
  #endif

  // ---- day: two flat tones, shadow cut with parallel strokes like a woodblock
  float ndl = dot(N, uSun);
  // what is turned away from the sun is dark whatever the shadow map says
  float sh = ndl > -.09 ? shadow(ndl) : 0.;
  #if LIGHT != 2
  float grain = texture(tNoise, vW.xz*.7 + vW.y*.31).g;
  float lit = smoothstep(.0,.05, ndl + (grain-.5)*.16) * sh;
  float hatchC = dot(vW, normalize(vec3(.7,-.75,.35)))*3.1 + (texture(tNoise, vW.xz*.12).r-.5)*1.6;
  float hf = fwidth(hatchC);
  float hatch = smoothstep(.62-hf,.62+hf, abs(fract(hatchC)-.5)*2.) * (1.-smoothstep(.35,.8,hf));
  vec3 day = dC * mix(uShade * (1. - .05*hatch), vec3(1.), lit);
  #ifdef TERRAIN
    vec3 inkOnPaper = dC*vec3(.70,.55,.50);
    day = mix(day, inkOnPaper*mix(uShade,vec3(1.),lit), mask*(ring<.5?.6:.2));
  #endif
  #else
  const float lit = 1.;   // the building marks are for the day
  #endif

  // ---- night: dark lacquer, a cold moon, warm lamps, gold that answers the light
  #if LIGHT != 1
  vec3 V = normalize(cameraPosition - vW);
  float moon = smoothstep(.0,.05, ndl) * sh;
  vec3 night = nC * mix(.42, 1., moon);
  float rim = pow(1.-max(dot(N,V),0.), 3.);
  vec3 lamp = vec3(0.);
  uint near = texelFetch(tLamps, clamp(ivec2(floor((vW.xz+${(LAMP_SPAN / 2).toFixed(1)})*${(LAMP_CELLS / LAMP_SPAN).toFixed(6)})), 0, ${LAMP_CELLS - 1}), 0).r;
  for(int i=0; near!=0u; i++, near>>=1){
    if((near&1u)==0u) continue;
    vec4 lp = uLightPos[i];
    vec3 dl = lp.xyz - vW;
    float q = dot(dl,dl)/(lp.w*lp.w);
    if(q<1.){ float a = 1.-q; lamp += uLightCol[i] * a*a * (.55+.45*max(dot(N, normalize(dl)),0.)); }
  }
  night += nC*lamp*2.2 + lamp*.045;
  vec3 H = normalize(uSun + V);
  float spec = pow(max(dot(N,H),0.), 42.);
  #ifndef TERRAIN
  float leaf = texture(tNoise, vL.xz*.55 + vL.y*.4).g;
  // gold leaf: uneven coverage, bright where it faces the moon or a lamp
  vec3 leafC = mix(vec3(.50,.27,.08), vec3(1.,.80,.42), clamp(.25+.75*moon*max(ndl,0.)+rim*.6+length(lamp)*.5, 0., 1.));
  night = mix(night, leafC*(.78+.5*leaf), fl.b * smoothstep(.16,.30,leaf+.12));
  if(fl.a>.0) night *= mix(1., mix(.30, 1.08, eggshell(vL, N)), fl.a);
  #endif
  night += spec*vec3(1.,.86,.62)*.30*sh + rim*vec3(.16,.09,.05)*.55;
  #ifdef TERRAIN
    float wear = smoothstep(.30,.52, texture(tNoise, vW.xz*.13).r*.6 + texture(tNoise, vW.xz*.9).g*.5);
    vec3 gold = mix(vec3(.55,.31,.10), vec3(1.05,.78,.36), clamp(.35+.5*wear+length(lamp)*.8,0.,1.));
    night = mix(night, gold, mask*(.40+.60*wear)*(ring<.5?.8:.34));
    // sprinkled gold dust
    vec2 dc = floor(vW.xz*7.); float dh = hash21(dc);
    float dust = step(.985, dh) * step(length(fract(vW.xz*7.)-.5), .22+.2*fract(dh*91.));
    night += dust*vec3(.85,.56,.2)*(.35+.65*pow(.5+.5*sin(uTime*1.3+dh*400.),4.))*step(part,.5);
  #endif
  #endif

  #if LIGHT == 1
    float glow = fl.r; vec3 col = mix(day, dC, glow);
  #elif LIGHT == 2
    float glow = fl.g; vec3 col = mix(night, nC, glow);
  #else
    vec3 col = mix(day, night, nm);
    float glow = mix(fl.r, fl.g, nm);
    col = mix(col, mix(dC,nC,nm), glow);
  #endif

  #ifdef TERRAIN
    if(part<.5){
      // tonight's flood mark: indigo strokes over every tile that will go under
      if(vS.y>.0){
        float s = dot(vW.xz, vec2(.7071))*1.15; float sf = fwidth(s);
        float stripe = smoothstep(.74-sf,.74+sf, abs(fract(s - uTime*.05)-.5)*2.);
        // strongest at the outer edge, where the water will come from
        float near = mix(.13, .38, smoothstep(.1,.95,vT.z));
        col = mix(col, mix(vec3(.22,.38,.47), vec3(.25,.52,.50), nm), stripe*near*vS.y*(1.-mask*.5)*mix(.38,1.,uPlan));
      }
      if(vS.w>.0){
        float pulse = .5+.5*sin(uTime*5.);
        // 0..1 chosen, 2..3 may be built on, 4..5 may not; red is hatched too, for eyes that cannot tell it from green
        float base = floor(vS.w*.5+.001)*2., k = vS.w-base;
        if(base<1.) col = mix(col, mix(vec3(.80,.24,.14), vec3(1.,.78,.36), nm), k*(.14+.14*pulse));
        else if(base<3.) col = mix(col, vec3(.24,.70,.26)*mix(vec3(.82),vec3(1.12),lit), k*k*(.62+.16*pulse*step(.8,k)));
        else {
          float x = dot(vW.xz, vec2(.7071,-.7071))*.85, xf = fwidth(x);
          float cut = smoothstep(.56-xf,.56+xf, abs(fract(x)-.5)*2.);
          col = mix(col, vec3(.80,.20,.14)*mix(vec3(.84),vec3(1.06),lit), k*k*(.52+.24*cut));
        }
      }
    }
  #endif

  // struck: flash to paper white / gold
  col = mix(col, mix(vec3(1.,.97,.88), vec3(1.,.92,.72), nm), clamp(vI.x,0.,1.)*.85);
  glow = max(glow, vI.x*.6*nm);

  #ifdef FADE
  if(vI.w>0.){
    float k = texture(tNoise, vL.xz*.6 + vL.y*.5).r;
    if(k < vI.w*1.05) discard;
    float e = smoothstep(.12,.0, k - vI.w*1.05);
    col = mix(col, vec3(1.,.72,.30), e); glow = max(glow, e);
  }
  #endif
  vec3 vn = normalize(mat3(viewMatrix)*N);
  oCol = vec4(col, glow);
  oInfo = vec4(vn.xy*.5+.5, mod(floor(id+.5) + vId*13., 255.)/255., uWho*.34 + clamp(line,0.,1.)*.32);
}
#endif
`

/** whose outline: 0 the land and everything on it, 1 the enemy, 2 the hero */
export type Who = 0 | 1 | 2
export interface UberOpts { terrain?: boolean; tiles?: THREE.Texture; side?: THREE.Side; id?: number; who?: Who; /** may dissolve: see FADE */ fade?: boolean }

/** Which edition of the shaders is in use: 0 both lights, 1 day, 2 night. */
export const Light = {
  now: 0 as 0 | 1 | 2,
  all: new Set<THREE.ShaderMaterial>(),
  set(v: 0 | 1 | 2) {
    if (v === this.now) return
    this.now = v
    for (const m of this.all) { m.defines.LIGHT = v; m.needsUpdate = true }
  },
  /** what the front leaves of the two: nothing to choose while it runs */
  fits() { const f = U.uFront.value; return f.y !== f.z ? 0 : f.y === 0 ? 1 : f.y === 1 ? 2 : 0 },
}

let nextId = 1
export const newId = () => nextId++ % 17
function build(o: UberOpts, depth: boolean) {
  initShared()
  const defines: Record<string, unknown> = {}
  if (!depth) defines.LIGHT = Light.now
  if (o.fade !== false) defines.FADE = 1
  if (o.terrain) defines.TERRAIN = 1
  if (depth) defines.DEPTH_ONLY = 1
  const f = (i: number) => i.toFixed(1)
  Object.assign(defines, { DAT: f(pal.dat), DATSAM: f(pal.datSam), DATDAM: f(pal.datDam), PHUSA: f(pal.phuSa), VANG: f(pal.vang) })
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    defines,
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: o.side ?? THREE.DoubleSide,
    uniforms: {
      ...U,
      uA: { value: new THREE.Vector4(0, 0, 0, 0) },
      uId: { value: o.id ?? (nextId++ % 17) },
      uHover: { value: 0 },
      uPlan: { value: 0 },
      uWho: { value: o.who ?? 0 },
      ...(o.tiles ? { tTiles: { value: o.tiles } } : {}),
    },
  })
}

export type UberMaterial = THREE.ShaderMaterial & { userData: { depth: THREE.ShaderMaterial } }

/** Material for one object (or one instanced batch). Has its own uA; shares everything else. */
export function uber(o: UberOpts = {}): UberMaterial {
  const m = build(o, false) as UberMaterial
  const d = build(o, true)
  d.uniforms.uA = m.uniforms.uA
  m.userData.depth = d
  Light.all.add(m)
  m.addEventListener('dispose', () => Light.all.delete(m))
  return m
}

/** Per-instance control vector: x hit flash, y phase, z wiggle speed (0 = wind), w dissolve. */
export function addInstanceAttr(mesh: THREE.InstancedMesh) {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count * 4), 4)
  a.setUsage(THREE.DynamicDrawUsage)
  mesh.geometry.setAttribute('iA', a)
  return a
}
