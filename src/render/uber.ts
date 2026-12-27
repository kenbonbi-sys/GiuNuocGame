/**
 * The one opaque material. Writes two targets:
 *   0: rgb light that leaves the surface (linear, may be far above 1), a = how much of it the surface makes itself
 *   1: rg = view normal xy, b = the part of the light that comes straight from sun, moon and lamps (what lies in a
 *      corner is only darkened in the rest), a = whose: 0..0.33 the land and what stands on it, 0.34 the enemy, 0.68 the hero
 * Every object in the world uses this shader, or one of its variants: TERRAIN for the drum island, LAND for a wide open
 * land made of heights, TUFT for the grass and small stones that stand on it (src/loa/view/ground.ts).
 *
 * It exists in three editions, chosen by LIGHT: 1 day only, 2 night only, 0 both, for the seconds in which one runs
 * over the other. `Light` switches all of them together. FADE is left out where nothing ever dissolves: a shader that
 * may throw pixels away keeps a graphics card from skipping what is hidden. LITE is the edition for telephones.
 */
import * as THREE from 'three'
import { makePaletteTexture, pal } from './palette.ts'
import { SKIN_GLSL } from './skins.ts'
import { bandAtlas, drumFace } from './motif.ts'
import { Rng } from '../core/math.ts'

export const MAX_LIGHTS = 14
/** a telephone: fewer samples everywhere, the same light */
export const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
/** half the side of the square the sun's shadow map covers, and how deep it reaches, world units */
export const SUN_SPAN = 46, SUN_NEAR = 1, SUN_FAR = 190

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
  uSun: { value: new THREE.Vector3(-0.74, 0.66, 0.2).normalize() },
  /** strength and colour of what lights the world, by day and by night: the sun or moon, the sky above, what the ground throws back */
  uKeyD: { value: new THREE.Vector3(3, 2.5, 1.9) }, uKeyN: { value: new THREE.Vector3(0.4, 0.55, 0.9) },
  uSkyD: { value: new THREE.Vector3(0.6, 0.8, 1.1) }, uSkyN: { value: new THREE.Vector3(0.08, 0.13, 0.25) },
  uLowD: { value: new THREE.Vector3(0.34, 0.3, 0.22) }, uLowN: { value: new THREE.Vector3(0.04, 0.045, 0.06) },
  uStorm: { value: 0 },
  /** the skins of matter, see skins.ts; each stage puts its own here before it draws */
  tSkin: { value: null as unknown as THREE.Texture },
  /** x radius of the wavefront, y night amount inside, z night amount outside, w softness */
  uFront: { value: new THREE.Vector4(-10, 0, 0, 0.35) },
  /** where day and night set out from: the citadel, or he who is far away from it */
  uFrontAt: { value: new THREE.Vector2(0, 0) },
  uWaterY: { value: 0 },
  uShadowMat: { value: new THREE.Matrix4() },
  tShadow: { value: null as unknown as THREE.DepthTexture },
  /** the same depths as plain numbers, to measure how far off a shadow is thrown from */
  tShade: { value: null as unknown as THREE.Texture },
  /** SUN_SPAN against the half side the map covers now: a penumbra is so wide on the land, not on the map */
  uSunK: { value: 1 },
  /** the square the distance to dry land is known for: middle x, z, side; and the distance that full white stands for */
  uShore: { value: new THREE.Vector4(0, 0, 160, 20) }, uShoreAt: { value: new THREE.Vector3(0, 0, 0) },
  uLightPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, -99, 0, 1)) },
  uLightCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
  /** which of them reach a square of the ground: one bit each, on a grid of LAMP_CELLS squares over LAMP_SPAN units */
  tLamps: { value: null as unknown as THREE.DataTexture },
  /** the middle of that grid */
  uLampAt: { value: new THREE.Vector2(0, 0) },
}
export const LAMP_CELLS = 32, LAMP_SPAN = 96

/** Writes down which lamps reach which squares. A pixel then asks only the two or three that matter to it, not all. */
export function spreadLamps(n: number) {
  const t = U.tLamps.value, mid = U.uLampAt.value, a = t.image.data as Uint16Array, k = LAMP_CELLS / LAMP_SPAN, at = (v: number) => Math.max(0, Math.min(LAMP_CELLS - 1, Math.floor((v + LAMP_SPAN / 2) * k)))
  a.fill(0)
  for (let i = 0; i < n; i++) {
    const p = U.uLightPos.value[i], px = p.x - mid.x, pz = p.z - mid.y, x1 = at(px + p.w), z0 = at(pz - p.w), z1 = at(pz + p.w), x0 = at(px - p.w)
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      // the nearest point of the square
      const dx = Math.max((x / k - LAMP_SPAN / 2) - px, 0, px - ((x + 1) / k - LAMP_SPAN / 2)), dz = Math.max((z / k - LAMP_SPAN / 2) - pz, 0, pz - ((z + 1) / k - LAMP_SPAN / 2))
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
uniform vec4 uFront; uniform vec2 uFrontAt;
uniform sampler2D tNoise;
/** 0 = day print, 1 = night lacquer, at a point of the ground plane */
float nightAt(vec2 p){
  if(uFront.y==uFront.z) return uFront.y;
  float n = texture(tNoise, p*.021).r*.6 + texture(tNoise, p*.09).g*.4;
  float d = length(p-uFrontAt) + (n-.5)*7.;
  return mix(uFront.z, uFront.y, smoothstep(-uFront.w, uFront.w, uFront.x - d));
}
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
/** from the colours of the screen to amounts of light */
vec3 toLight(vec3 c){ return c*(c*(c*.305306+.682171)+.012523); }
`

/** The light of the world and its shadows; shared with the pass that draws sea, sky and air. */
export const GLSL_LIGHT = /* glsl */ `
uniform vec3 uSun, uKeyD, uKeyN, uSkyD, uSkyN, uLowD, uLowN;
uniform float uStorm;
/** a restless number for every pixel, evenly spread among neighbours */
float grain(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
`

const TAPS = LITE ? 5 : 12
const DISC = Array.from({ length: TAPS }, (_, i) => { const r = Math.sqrt((i + 0.5) / TAPS), a = i * 2.39996323; return `vec2(${(Math.cos(a) * r).toFixed(4)},${(Math.sin(a) * r).toFixed(4)})` })

/**
 * What grows and lies on a wide land, asked by the ground itself and by every blade that stands on it, so that both have
 * one colour. The maps, each over the whole square of side uSide:
 *   tBio   r sand, g how much is covered by growth, b litter of bamboo leaves, a forest
 *   tBio2  r stony hill, g marsh, b shade of trees, a spare
 *   tWorn  r trodden bare, g tilled, b burnt, a spare
 */
const GROWTH = /* glsl */ `
uniform sampler2D tBio, tBio2, tWorn;
uniform float uSide;
/** the noise of a place, from wide to fine, and how far beside itself it looks at the maps */
struct Tones { float broad, mid, small, far_, patchy; vec2 off; };
Tones tones(vec2 g){
  // this noise is made in squares, and they show when they all lie the same way: so each is turned by itself
  vec2 h = mat2(.819,.574,-.574,.819)*g, k = mat2(.927,-.375,.375,.927)*g;
  Tones t; t.broad = textureLod(tNoise, h*.023+.13, 0.).r; t.mid = textureLod(tNoise, k*.095, 0.).g; t.small = textureLod(tNoise, h*.37, 0.).g; t.far_ = textureLod(tNoise, k*.031+.57, 0.).r;
  t.patchy = t.broad*.5+t.mid*.35+t.small*.15; t.off = (vec2(t.broad, t.far_)-.5)*9.+(vec2(t.mid,t.small)-.5)*2.2;
  return t;
}
/** Brings the soft borders of the maps to a ragged edge. What is nought stays nought. */
void fray(inout vec4 A, inout vec4 B, Tones t){
  float n = (t.mid-.5)*.62+(t.small-.5)*.42;
  A.ba = smoothstep(.33,.67, A.ba+vec2(n,-n)); B.rg = smoothstep(.28,.72, B.rg+vec2(-n,n)*.8);
}
/** How much grows here. Above \`patchy\` it covers the soil; a little below, the soil shows through. */
float lushAt(vec4 A, float over, Tones t){ return A.g+(t.far_-.5)*.62*(1.-.7*max(A.a,A.b))-.03-.36*smoothstep(.75,.15, over+(t.mid-.5)*.7+(t.broad-.5)*1.1); }
/** fresh, dark and dry grass; pale leaves under bamboo; mould and moss under trees; olive slime in the marsh */
vec3 growth(vec4 A, vec4 B, Tones t){
  vec3 c = mix(colourOf(COSAM), colourOf(CO), smoothstep(.36,.62, t.mid*.6+t.small*.4+(t.far_-.5)*.55-.03));
  c = mix(c, vec3(.33,.26,.095), smoothstep(.55,.72, t.broad*.7+t.small*.3)*.55);
  c = mix(c, mix(vec3(.30,.27,.085), vec3(.17,.20,.055), smoothstep(.40,.60,t.mid)), B.r*.75);
  c = mix(c, mix(vec3(.47,.36,.155), vec3(.26,.24,.07), smoothstep(.44,.60, t.mid*.5+t.broad*.5)), A.b*.92);
  c = mix(c, mix(vec3(.125,.088,.046), vec3(.066,.112,.028), smoothstep(.45,.58, t.broad*.45+t.mid*.55)), A.a*.9);
  c = mix(c, mix(vec3(.105,.12,.03), vec3(.16,.21,.045), smoothstep(.42,.6,t.mid)), B.g*.9);
  return c*mix(vec3(.60,.64,.56), vec3(1.10,1.07,1.0), smoothstep(.36,.62,t.patchy*.6+t.far_*.4));
}
`

const VERT = /* glsl */ `
#if defined(LAND)
  uniform mat4 uShadowMat;
  flat out vec2 vF; flat out vec4 vI; out vec4 vW; out vec3 vN; out vec3 vShadow; out vec4 vP;
  void main(){
    vF = vec2(DAT, 0.); vI = vec4(0.); vP = vec4(position, 0.);
    vec4 w = modelMatrix * vec4(position, 1.);
    vW = vec4(w.xyz, 0.); vN = normal;
    vShadow = (uShadowMat * vec4(w.xyz + vN*.05, 1.)).xyz * .5 + .5;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
#elif defined(TUFT)
  // One small square of copies is all there is. It is laid out again and again like tiles, and each copy is drawn in the
  // tile that lies nearest to the camera, so walking costs nothing. A copy that has no business where it falls is folded away.
  in vec4 aP;               // place in the square x, z; chance; turn
  in vec2 aB;               // which part of the plant, its own number 0..1
  uniform mat4 uShadowMat;
  uniform float uTime, uWind, uWaterY;
  uniform vec4 uPatch;      // middle x, z, side of the square, size of the copies: 0 none .. 1
  uniform sampler2D tNoise, tPal, tHigh, tCells;
  uniform vec4 uHand;
  flat out vec2 vF; flat out vec4 vI; out vec4 vW; out vec3 vN; out vec3 vShadow; out vec4 vP; flat out vec4 vTint;
  vec3 toLight(vec3 c){ return c*(c*(c*.305306+.682171)+.012523); }
  vec3 colourOf(float i){ return toLight(texelFetch(tPal, ivec2(int(i+.5),0),0).rgb); }
  ${GROWTH}
  uniform vec2 uMid;
  float high(vec2 p){ return texture(tHigh, p/uSide+.5+.5/float(textureSize(tHigh,0).x)).r; }
  #define GONE { gl_Position = vec4(0.,0.,2.,1.); return; }
  void main(){
    vF = vec2(DAT,0.); vI = vec4(0.); vW = vec4(0.); vN = vec3(0.,1.,0.); vShadow = vec3(0.); vP = vec4(0.); vTint = vec4(0.);
    vec2 p = aP.xy + uPatch.z*floor((uPatch.xy-aP.xy)/uPatch.z+.5), away = abs(p-uPatch.xy)/(uPatch.z*.5);
    float size = uPatch.w*smoothstep(1.,.84,max(away.x,away.y));
    if(size<.02 || max(abs(p.x-uMid.x),abs(p.y-uMid.y))>uSide*.5-1.) GONE
    float y = high(p), rnd = aP.z, own = fract(rnd*57.31), kin = fract(rnd*913.7);
    vec3 up = normalize(vec3(high(p-vec2(1.,0.))-high(p+vec2(1.,0.)), 2., high(p-vec2(0.,1.))-high(p+vec2(0.,1.))));
    Tones t = tones(p);
    vec4 A = textureLod(tBio, (p+t.off)/uSide+.5, 0.), B = textureLod(tBio2, (p+t.off)/uSide+.5, 0.), W = textureLod(tWorn, p/uSide+.5, 0.);
    fray(A,B,t);
    float bare = max(max(W.r, W.g), W.b), dry = y-uWaterY;
    vec3 q = position, n = normal;
    float cs = cos(aP.w), sn = sin(aP.w); mat2 turn = mat2(cs,-sn,sn,cs);
    #ifdef STONE
      // stones: many on the hills and the shore, few in the meadow, none where people walk
      float many = .07+.75*B.r+.40*A.r*smoothstep(1.4,.3,dry)+.12*A.a+.10*smoothstep(1.,.2,dry);
      if(rnd>many || bare>.35 || dry<-.8) GONE
      size *= (.10+.34*own*own*own+.10*B.r)*(1.-bare);
      q.xz = turn*(q.xz*vec2(1.+.5*kin,1.)); n.xz = turn*n.xz; q *= size; q.y -= size*.22;
      vTint = vec4(mix(mix(colourOf(DA), colourOf(DASAM), kin), colourOf(CAT)*.8, A.r*.6)*(.72+.5*own), 1.);
      vN = n; vP = vec4(position*size*2.+rnd*9., 0.);
    #else
      float reed = B.g*step(.55,kin);
      float many = smoothstep(-.10,.10, lushAt(A,dry,t)-t.patchy)*(1.-A.r)*(1.-.74*A.b)*(1.-.62*A.a)*(1.-.45*B.r)+.09*A.r*smoothstep(.5,1.4,dry);
      many = max(many, reed*.8);
      if(rnd>many || bare>.7 || up.y<.80 || dry<(reed>0.?-.35:.16)) GONE
      float tall = (.30+.26*own)*(1.+.35*A.g-.30*B.r)*(1.+.25*A.a)+reed*(.75+.5*own);
      // trodden down where people pass
      float lie = smoothstep(.05,.55,bare); tall *= 1.-.8*lie;
      // and it bows out of the way of what is about to be built
      if(uHand.w>.01 && max(abs(p.x),abs(p.y))<uSide*.5 && texelFetch(tCells, clamp(ivec2(floor(p*.5+uSide*.25)),ivec2(0),textureSize(tCells,0)-1), 0).r>0.) tall *= 1.-.85*uHand.w;
      if(aB.x>.5 && (kin<.90 || A.a+A.b+B.g+A.r+bare>.35 || B.r>.7)) GONE            // most tufts carry no flower
      float bend = q.y*q.y;
      q = vec3(q.x*(1.+lie*.6), q.y*tall, q.z*(1.+lie*.6))*size; q.xz = turn*q.xz*(1.-.35*reed);
      float gust = textureLod(tNoise, p*.017-uTime*vec2(.055,.021), 0.).r;
      q.xz += bend*tall*size*(vec2(.55,.22)*(gust-.38)*1.5+.10*vec2(sin(uTime*2.3+p.x*.8+aB.y*6.),cos(uTime*1.9+p.y*.9+aB.y*5.)))*uWind;
      vec3 c = growth(A,B,t);
      // what stands is a little fresher than what lies
      c = mix(c, mix(colourOf(COSAM),colourOf(CO),own)*(.8+.5*kin), .30*(1.-B.r*.6)); c = mix(c, vec3(.19,.24,.06)*(.7+.6*own), reed*.8);
      c = mix(c, vec3(.40,.34,.15), A.r*.8);
      vTint = vec4(mix(c, vec3(.022,.018,.014), smoothstep(.06,.30,W.b))*(.86+.3*aB.y), 0.);
      if(aB.x>.5) vTint = vec4(kin>.97 ? vec3(.80,.10,.045) : kin>.945 ? vec3(.86,.55,.06) : vec3(.82,.80,.70), 1.);
      vN = normalize(up+vec3(turn*n.xz*.42,0.).xzy);
      vP = vec4(0., position.y, 0., 0.);
      q.y -= .03;
    #endif
    vec4 w = vec4(p.x+q.x, y+q.y, p.y+q.z, 1.);
    vW = vec4(w.xyz, 0.);
    vShadow = (uShadowMat * vec4(w.xyz + vN*.05, 1.)).xyz * .5 + .5;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
#else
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
flat out vec2 vF;           // palette index, line
flat out vec4 vI;
out vec4 vW;                // the world; w: depth below the edge of a tile
out vec3 vN; out vec3 vShadow;
out vec4 vP;                // the place on the model before it sways; w: how much it sways
#ifdef TERRAIN
  in vec4 aT;               // tile id, angle, radial 0..1, part (0 top, 1 lip, 2 wall)
  uniform highp sampler2D tTiles;
  out vec4 vT; flat out vec4 vS; flat out vec4 vC;
#else
  out vec3 vNl; flat out mat3 vR;
#endif
void main(){
  vF = vec2(aPal, aLine);
  #ifdef USE_INSTANCING
    vI = iA;
    // the corner of the matrix that is always nought carries the number of a batch
    mat4 im = instanceMatrix; im[0].w = 0.;
    mat4 M = modelMatrix * im;
  #else
    vI = uA;
    mat4 M = modelMatrix;
  #endif
  vec3 p = position;
  vP = vec4(p, length(aAnim.xyz));
  p += aAnim.xyz * sin(uTime * (vI.z == 0. ? 2.2*uWind : vI.z) + aAnim.w + vI.y);
  float drop = 0.;
  #ifdef TERRAIN
    vS = texelFetch(tTiles, ivec2(int(aT.x+.5), 0), 0);
    vC = texelFetch(tTiles, ivec2(int(aT.x+.5), 1), 0);
    vT = aT; drop = -p.y;
    p.y += vS.x;
  #endif
  vec4 w = M * vec4(p, 1.);
  vW = vec4(w.xyz, drop);
  vN = normalize(mat3(M) * normal);
  #ifndef TERRAIN
    vNl = normal; vR = mat3(normalize(M[0].xyz), normalize(M[1].xyz), normalize(M[2].xyz));
  #endif
  vShadow = (uShadowMat * vec4(w.xyz + vN*.05, 1.)).xyz * .5 + .5;
  gl_Position = projectionMatrix * viewMatrix * w;
}
#endif
`

const FRAG = /* glsl */ `
precision highp float;
precision highp sampler2DShadow;
precision highp sampler2DArray;
#ifdef DEPTH_ONLY
  out vec4 oDepth;
  void main(){
    #ifdef LITE
      oDepth = vec4(1.);
    #else
      vec3 k = fract(gl_FragCoord.z*vec3(1.,255.,65025.)); k -= k.yzz*vec3(1./255.,1./255.,0.); oDepth = vec4(k, 1.);
    #endif
  }
#else
layout(location=0) out vec4 oCol;
layout(location=1) out vec4 oInfo;
flat in vec2 vF; flat in vec4 vI;
in vec4 vW; in vec3 vN; in vec3 vShadow; in vec4 vP;
uniform sampler2D tPal, tBand, tFace, tShade;
uniform sampler2DShadow tShadow;
uniform sampler2DArray tSkin;
uniform float uWaterY;
uniform float uWho;
uniform highp usampler2D tLamps;
uniform vec2 uLampAt;
uniform float uSunK;
uniform vec4 uLightPos[${MAX_LIGHTS}];
uniform vec3 uLightCol[${MAX_LIGHTS}];
${GLSL_SHARED}
${GLSL_LIGHT}
${SKIN_GLSL}
#ifdef TERRAIN
  in vec4 vT; flat in vec4 vS; flat in vec4 vC;
  uniform float uHover, uPlan;
#elif defined(LAND)
  uniform sampler2D tCells;
  uniform vec4 uHand;       // where the hand is: x, z; how far the lines of the cells reach; how plainly all of it shows
#elif defined(TUFT)
  flat in vec4 vTint;
#else
  in vec3 vNl; flat in mat3 vR;
#endif

vec3 colourOf(float i){ return toLight(texelFetch(tPal, ivec2(int(i+.5),0),0).rgb); }

// ---- shadow: sharp where the thing stands on the ground, softer the further it falls
const vec2 DISC[${TAPS}] = vec2[](${DISC.join(', ')});
float shadow(float ndl, float extra){
  if(vShadow.x<0.||vShadow.x>1.||vShadow.y<0.||vShadow.y>1.||vShadow.z>1.) return 1.;
  float slope = min(sqrt(max(1.-ndl*ndl,0.))/max(ndl,.05), 2.5), z = vShadow.z - .00028/uSunK - extra;
  float a = grain(gl_FragCoord.xy)*6.2831853; mat2 turn = mat2(cos(a),sin(a),-sin(a),cos(a));
  #ifdef LITE
    float wide = .0011*uSunK;
  #else
    // how far above does the shade begin?
    float sum = 0., n = 0.;
    for(int i=0;i<${TAPS};i+=2){
      // the first look is straight up: a pixel that lies in the shade always knows it
      float d = dot(textureLod(tShade, vShadow.xy + (i==0 ? vec2(0.) : turn*DISC[i]*.0052*uSunK), 0.).rgb, vec3(1.,1./255.,1./65025.));
      // a slope is not above itself: over the width of the search it falls this much
      if(d < z - (i==0 ? .0004/uSunK : .0027)*slope){ sum += d; n += 1.; }
    }
    if(n<.5) return 1.;
    float wide = clamp((z - sum/n)*${((SUN_FAR - SUN_NEAR) * 0.075 / (2 * SUN_SPAN)).toFixed(4)}*uSunK, .00045, .0062*uSunK);
  #endif
  float s = 0., b = z - (wide+.0007)*slope*${((2 * SUN_SPAN) / (SUN_FAR - SUN_NEAR)).toFixed(4)}/uSunK;
  ${DISC.map(d => `s += textureLod(tShadow, vec3(vShadow.xy + turn*${d}*wide, b), 0.);`).join('\n  ')}
  return s/${TAPS}.;
}

// ---- skins
/** The skin \`l\` seen from the two sides a surface faces most. \`lean\`: which way the relief tips it, in the space of p. */
vec4 skinAt(vec3 p, vec3 n, int l, out vec3 lean){
  vec4 k = WEAR[l]; p *= k.x;
  vec3 gx = dFdx(p), gy = dFdy(p), a = abs(n);
  float f = float(l); vec2 e; vec4 s;
  #ifdef LITE
    if(a.y>a.x&&a.y>a.z){ s = textureGrad(tSkin, vec3(p.xz,f), gx.xz, gy.xz); e = s.rg*2.-1.; lean = vec3(e.x,0.,e.y); }
    else if(a.x>a.z){ s = textureGrad(tSkin, vec3(p.zy,f), gx.zy, gy.zy); e = s.rg*2.-1.; lean = vec3(0.,e.y,e.x); }
    else { s = textureGrad(tSkin, vec3(p.xy,f), gx.xy, gy.xy); e = s.rg*2.-1.; lean = vec3(e.x,e.y,0.); }
  #else
    // the least of the three sides is left out
    vec3 w = max(a - min(a.x,min(a.y,a.z)) - .08, 0.); w *= w; w /= w.x+w.y+w.z+1e-5;
    s = vec4(0.); lean = vec3(0.); float all = 1e-4;
    if(w.y>.02){ vec4 t = textureGrad(tSkin, vec3(p.xz,f), gx.xz, gy.xz); e = t.rg*2.-1.; s += t*w.y; lean += vec3(e.x,0.,e.y)*w.y; all += w.y; }
    if(w.x>.02){ vec4 t = textureGrad(tSkin, vec3(p.zy,f), gx.zy, gy.zy); e = t.rg*2.-1.; s += t*w.x; lean += vec3(0.,e.y,e.x)*w.x; all += w.x; }
    if(w.z>.02){ vec4 t = textureGrad(tSkin, vec3(p.xy,f), gx.xy, gy.xy); e = t.rg*2.-1.; s += t*w.z; lean += vec3(e.x,e.y,0.)*w.z; all += w.z; }
    s /= all; lean /= all;
  #endif
  lean *= k.y;
  return s;
}
/** On flat ground, laid twice at different sizes and turns so that the eye finds no repeat. */
vec4 groundSkin(vec2 g, int l, float mixer, out vec2 lean){
  vec4 k = WEAR[l]; float f = float(l);
  vec4 a = texture(tSkin, vec3(g*k.x, f));
  #ifndef LITE
    vec2 q = mat2(.829,.559,-.559,.829)*g*k.x*.61; vec4 b = texture(tSkin, vec3(q+.37, f));
    vec2 eb = (b.rg*2.-1.)*mat2(.829,.559,-.559,.829); a.rg = a.rg*2.-1.;
    float m = smoothstep(.35,.65, mixer + (b.b-a.b)*.35);
    a = vec4(mix(a.rg, eb, m), mix(a.ba, b.ba, m));
    lean = a.rg*k.y; return a;
  #else
    lean = (a.rg*2.-1.)*k.y; return a;
  #endif
}

#ifdef LAND
${GROWTH}
/** groundSkin once more, told how fast the picture runs so that it may stand inside a branch */
vec4 laid(vec2 g, vec4 d, int l, float mixer, out vec2 lean){
  vec4 k = WEAR[l]; float f = float(l);
  vec4 a = textureGrad(tSkin, vec3(g*k.x, f), d.xy*k.x, d.zw*k.x); a.rg = a.rg*2.-1.;
  #ifndef LITE
    const mat2 T = mat2(.829,.559,-.559,.829);
    vec4 b = textureGrad(tSkin, vec3(T*g*k.x*.61+.37, f), T*d.xy*k.x*.61, T*d.zw*k.x*.61);
    vec2 eb = (b.rg*2.-1.)*T; float m = smoothstep(.35,.65, mixer + (b.b-a.b)*.35);
    a = vec4(mix(a.rg, eb, m), mix(a.ba, b.ba, m));
  #endif
  lean = a.rg*k.y; return a;
}
#endif

/** Light thrown back by a surface that is not polished: the usual microscopic mirrors. */
float mirrors(float ndh, float ndv, float ndl, float ldh, float a){
  float a2 = a*a, d = ndh*ndh*(a2-1.)+1.;
  return min(a2/(d*d) * .25/max(mix(ndl*ndv*2., ndl+ndv, a)*.5, .04), 24.);
}

void main(){
  #if defined(TUFT) && !defined(STONE)
    vec3 N = normalize(vN); const float face = 1.;            // a blade is lit like the ground it stands on, from both sides
  #else
  vec3 N = normalize(vN); float face = gl_FrontFacing ? 1. : -1.; N *= face;
  #endif
  vec3 at = vW.xyz;
  #if LIGHT == 1
    const float nm = 0.;
  #elif LIGHT == 2
    const float nm = 1.;
  #else
    float nm = nightAt(at.xz);
  #endif
  vec3 alb, own = vec3(0.); float rough, metal = 0., thin = 0., cav = 1., glow = 0.;

  #ifdef TERRAIN
    float part = vT.w, ring = vC.y, rnd = vC.w, pi = vC.x, r = length(at.xz);
    float broad = texture(tNoise, at.xz*.023+.13).r, mid = texture(tNoise, at.xz*.095).g, small = texture(tNoise, at.xz*.37).g;
    float patchy = broad*.5+mid*.35+small*.15, soak = vS.z;
    if(part<.5){
      bool sand = pi>DATDAM+.5 && pi<CO-.5;
      // ---- how green: grass creeps over the soil and is worn away again, never along a line
      float lush = pi>CO-.5 && pi<COSAM+.5 ? .72 : sand ? -.25 : pi<DAT+.5 ? .44 : .30;
      if(ring<.5) lush = .16;
      lush -= .25*smoothstep(.10,.0,min(vT.z,1.-vT.z));
      vec2 eS, eG; vec4 s = groundSkin(at.xz, sand?S_CAT:S_DAT, broad, eS), g = vec4(.5); eG = vec2(0.);
      float green = smoothstep(-.07,.07, lush-patchy + (.5-s.b)*.18);
      if(green>.0){ g = groundSkin(at.xz+rnd*3., S_CO, mid, eG); green = smoothstep(.25,.75, green + (g.b-.42)*.9*(1.-abs(green*2.-1.))); }
      vec3 earth = colourOf(pi>CO-.5 && pi<COSAM+.5 ? DAT : pi);
      earth *= mix(vec3(.72,.70,.68), vec3(1.16,1.12,1.06), patchy) * (.38+1.25*s.b);
      vec3 grass = mix(colourOf(COSAM), colourOf(CO), smoothstep(.36,.62, mid*.6+small*.4 + (pi>COSAM-.5?-.10:.06)));
      grass = mix(grass, vec3(.40,.31,.10), smoothstep(.56,.74,broad*.7+small*.3)*.55);     // dry patches
      grass *= .30+1.55*g.b;
      alb = mix(earth, grass, green); rough = mix(sand ? .92 : .90+.2*(s.a-.5), .72+.3*(g.a-.5), green);
      N = normalize(vec3(mix(eS, eG*1.1, green).x, 1., mix(eS, eG*1.1, green).y));
      cav = mix(1., .45+.9*g.b, green*.8); thin = green*.22;
      // ---- silt left by last night's flood: a wet brown skin that cracks as it dries
      if(soak>0.){
        float st = smoothstep(.60-.42*soak,.72-.42*soak, mid*.6+small*.4);
        alb = mix(alb, colourOf(PHUSA)*(.55+.9*s.b), st*.9); rough = mix(rough, .26+.35*s.a, st); N = normalize(mix(N, vec3(0.,1.,0.), st*.45)); thin *= 1.-st;
      }
      // ---- the engraving: bronze let into the ground, bright where feet have polished it, green where rain has stood
      float mask = 0.; vec2 dip = vec2(0.);
      if(ring<.5){
        vec2 uv = at.xz/14.+.5; const float e = .0011;
        mask = texture(tFace, uv).r;
        dip = vec2(texture(tFace, uv+vec2(e,0.)).r-texture(tFace, uv-vec2(e,0.)).r, texture(tFace, uv+vec2(0.,e)).r-texture(tFace, uv-vec2(0.,e)).r);
        // slabs of pale stone carry it
        vec3 lean; vec4 k = skinAt(at*vec3(.8,1.,.8), vec3(0.,1.,0.), S_DA, lean);
        float bare = 1.-green*.75, joint = 0.;
        float ra = r-3.55, seam = min(abs(ra), min(abs(r-5.6), abs(fract(atan(at.z,at.x)*12./6.2831853)-.5)*r*.52)); joint = smoothstep(.045,.015,seam)*step(3.5,r)*(1.-mask);
        vec3 slab = vec3(.50,.435,.34)*(.45+1.05*k.b)*mix(.8,1.12,patchy); slab *= 1.-.5*joint;
        alb = mix(alb, slab, bare*.86); rough = mix(rough, .55+.5*k.a, bare*.8); N = normalize(mix(N, vec3(lean.x,1.,lean.z)*vec3(.8,1.,.8), bare*.8)); cav = mix(cav, 1.-.35*joint, bare); thin *= 1.-bare;
      } else {
        float bh = ring>4.5 ? .15 : .185, v0 = .775, bv = (vT.z-v0)/bh, len = (ring>4.5?6.:6.4)*bh;
        float row = ring<1.5?3.: ring<2.5?1.: ring<3.5?2.: ring<4.5?0.:6., R0 = ring<1.5?12.: ring<2.5?18.: ring<3.5?24.5: ring<4.5?31.:37.;
        float reps = max(1., floor(6.28318*R0/(len*16.)+.5)), u = vT.y/6.28318*reps;
        if(bv>0.&&bv<1.){
          vec2 uv = vec2(-u, (row+mix(.03,.97,1.-bv))/8.); const vec2 e = vec2(.0009,.0018);
          mask = texture(tBand, uv).r;
          float du = texture(tBand, uv+vec2(e.x,0.)).r-texture(tBand, uv-vec2(e.x,0.)).r, dv = texture(tBand, uv+vec2(0.,e.y)).r-texture(tBand, uv-vec2(0.,e.y)).r;
          vec2 out_ = at.xz/max(r,.1); dip = vec2(-out_.y,out_.x)*-du + out_*-dv;
        }
        float lw = .012;
        mask = max(mask, 1.-smoothstep(lw, lw+.010, abs(vT.z-(v0-.03))));
        mask = max(mask, 1.-smoothstep(lw, lw+.010, abs(vT.z-(v0+bh+.018))));
      }
      if(mask>0.01){
        // soil and grass have grown over much of it
        float kept = smoothstep(.30,.62, texture(tNoise, at.xz*.11+.4).r*.55+small*.45 + (ring<.5?.35:BY(-.03,.10)) - green*.10);
        float in_ = mask*kept, tar = smoothstep(.40,.66, mid*.55+small*.45);
        vec3 metalC = mix(colourOf(DONG), colourOf(DONGRI), tar*.75);
        alb = mix(alb, metalC, in_); metal = in_*(1.-tar*.7); rough = mix(rough, mix(.26,.7,tar), in_); cav = mix(cav, 1., in_); thin *= 1.-in_;
        N = normalize(N*vec3(1.-in_*.7,1.,1.-in_*.7) - vec3(dip.x,0.,dip.y)*(.65*kept));
        // at night it remembers the fire it was cast in
        own += vec3(1.,.40,.09)*in_*(1.-tar*.6)*BY(0.,(ring<.5?.34:.20)*(.75+.25*sin(uTime*.8+r*.35)));
      }
    } else {
      // ---- the cut edge of the land: turf hanging over, dark earth, clay, then rock
      vec3 lean; float wob = (texture(tNoise, vec2(vT.y*2.6, at.y*.05)).r-.5)*.5 + (texture(tNoise, vec2(vT.y*11., at.y*.21)).g-.5)*.22, h = vW.w+wob;
      float stone = smoothstep(.62,1.05,h+(texture(tNoise, vec2(vT.y*7., at.y*.4)).g-.5)*.8);
      vec4 s = skinAt(at*vec3(1.35,1.35,1.35), N, stone>.5?S_DA:S_DAT, lean); s.b = mix(.5,s.b,.72); lean *= mix(.55,1.,stone);
      vec3 top = colourOf(pi>CO-.5 && pi<COSAM+.5 ? COSAM : pi);
      alb = mix(colourOf(DATDAM)*.70, mix(colourOf(DATSAM),colourOf(DAT),.35)*.80, smoothstep(.10,.5,h)); alb = mix(alb, mix(colourOf(DATDAM),colourOf(DA),.45)*.85, stone);
      alb = mix(alb, colourOf(DA)*.62, smoothstep(1.6,2.6,h));
      alb *= (.35+1.3*s.b)*mix(.78,1.15, texture(tNoise, vec2(vT.y*4., at.y*.55)).g);
      alb = mix(alb, top*(.5+.9*s.b), smoothstep(.16,.02,h)); rough = .8+.25*(s.a-.5);
      N = normalize(N + lean*1.15); cav = mix(1., .62, smoothstep(.0,.35,h)*smoothstep(1.1,.3,h));
      // weed and wet where the tide has been
      float weed = smoothstep(1.1,.1, at.y-uWaterY)*smoothstep(.42,.6,mid);
      alb = mix(alb, vec3(.045,.075,.028), weed*.7);
    }
  #elif defined(LAND)
    vec2 g = at.xz; vec4 dg = vec4(dFdx(g), dFdy(g)); vec3 lie = N;
    Tones t = tones(g); float broad = t.broad, mid = t.mid, small = t.small, far_ = t.far_;
    // no border on this land runs along a line: each is looked up a little beside itself, and the skins fray it once more
    vec2 u = (g+t.off)/uSide+.5; vec4 A = texture(tBio,u), B = texture(tBio2,u), W = texture(tWorn, (g+(vec2(mid,small)-.5)*1.5)/uSide+.5);
    float over = at.y-uWaterY, steep = 1.-lie.y, level = smoothstep(.030,.006,steep);
    fray(A,B,t);
    // first the grass grows thin and short, then it is gone
    float tread = W.r*(.40+mid*.75+small*.45), thinned = smoothstep(.04,.42,tread), worn = smoothstep(.36,.66,tread), tilled = smoothstep(.3,.6, W.g*(.6+small*.8));
    // ---- earth or sand
    float sand = smoothstep(.38,.62, A.r+(small-.5)*.5+(mid-.5)*.3)*(1.-worn*.6);
    vec2 eS = vec2(0.), eC = vec2(0.), eG = vec2(0.); vec4 s = vec4(.5), c = vec4(.5), k = vec4(.5);
    if(sand<.99) s = laid(g, dg, S_DAT, broad, eS);
    if(sand>.01) c = laid(g, dg, S_CAT, broad, eC);
    vec3 earth = mix(colourOf(DAT), colourOf(DATSAM), clamp(A.a+A.b*.5+.35*B.r,0.,1.));
    earth = mix(earth, mix(vec3(.20,.165,.115), vec3(.33,.27,.19), far_), B.r*.6);
    earth = mix(earth, mix(vec3(.082,.066,.040), vec3(.120,.098,.058), far_), B.g*.92);
    // packed by many feet: paler, smoother, drained of colour toward the middle of the way
    float middle = smoothstep(.50,.92,tread+(far_-.5)*.25); earth = mix(earth, mix(colourOf(DATSAM)*.95, mix(colourOf(DATNEN), colourOf(SAN), .6)*.86, middle), worn*.8);
    earth = mix(earth, colourOf(PHUSA)*mix(.50,.80, smoothstep(.2,.8,abs(fract(g.y*.85+mid*.35)-.5)*2.)), tilled);
    earth *= mix(vec3(.72,.70,.68), vec3(1.16,1.12,1.06), t.patchy)*(.38+1.25*mix(s.b,.5,middle*worn*.35));
    vec3 dune = colourOf(CAT)*mix(vec3(.80,.78,.75), vec3(1.10,1.07,1.02), t.patchy)*(.38+1.25*c.b);
    alb = mix(earth, dune, sand); rough = mix(.90+.2*(s.a-.5), .92+.2*(c.a-.5), sand)-worn*.10;
    vec2 e = mix(eS*(1.-middle*worn*.4), eC, sand);
    // ---- what grows on it: creeps over the soil, thins out toward the water, is trodden away
    float lush = lushAt(A,over,t)-thinned*.26-worn*.8-tilled*.9-sand*.55*(1.-A.g*.4)-smoothstep(.10,.26,steep)*.5;
    float green = smoothstep(-.07,.07, lush-t.patchy+(.5-mix(s.b,c.b,sand))*.18);
    if(green>.002){
      vec4 q = laid(g+7.3, dg, S_CO, mid, eG); green = smoothstep(.25,.75, green+(q.b-.42)*.9*(1.-abs(green*2.-1.)));
      // litter lies flat, grass stands: the one is all lightness, the other all shade
      float flat_ = clamp(A.b+A.a*.8,0.,1.);
      vec3 leaf = growth(A,B,t); leaf = mix(leaf, vec3(.27,.23,.085), thinned*.45)*mix(.30+1.55*q.b, .34+1.42*q.b, flat_);
      alb = mix(alb, leaf, green); rough = mix(rough, .72+.3*(q.a-.5), green); e = mix(e, eG*mix(1.1,.75,flat_), green);
      cav = mix(1., .45+.9*q.b, green*.8); thin = green*.22*(1.-flat_*.8);
    }
    // ---- bare rock where it is steep, and here and there on the hills
    float rock = smoothstep(.13,.23, steep+(mid-.5)*.12+(small-.5)*.05)+B.r*smoothstep(.565,.625, broad*.45+mid*.35+far_*.2+B.r*.05+steep*.9);
    rock = clamp(rock*(1.-worn)*(1.-tilled),0.,1.);
    if(rock>.01){
      vec3 lean; k = skinAt(at*vec3(.62,.80,.62), lie, S_DA, lean);
      float edge_ = smoothstep(.15,.75, rock+(k.b-.45)*.7*(1.-abs(rock*2.-1.)));
      vec3 stone = mix(colourOf(DA), mix(colourOf(DASAM), vec3(.33,.235,.145), .5), smoothstep(.40,.62,far_*.5+mid*.5))*(.34+1.32*k.b)*mix(.74,1.10,broad);
      stone = mix(stone, vec3(.085,.115,.035)*(.5+k.b), smoothstep(.52,.68, mid*.5+small*.5)*smoothstep(.6,.9,lie.y)*.6);           // moss on its shoulders
      alb = mix(alb, stone, edge_); rough = mix(rough, .74+.4*(k.a-.5), edge_); e *= 1.-edge_; N = normalize(N+lean*edge_*.95); cav = mix(cav, 1., edge_); thin *= 1.-edge_;
    }
    #ifndef LITE
      // no ground is as smooth as its heights are far apart: a hand's breadth up and down
      e += (vec2(texture(tNoise, (g+vec2(.7,0.))*.047).r, texture(tNoise, (g+vec2(0.,.7))*.047).r)-texture(tNoise, g*.047).r)*-1.5*(1.-sand*.6)*(1.-tilled);
    #endif
    N = normalize(N+vec3(e.x,0.,e.y));
    // the foot of trees keeps the light of the sky away
    cav *= 1.-.30*B.b;
    // ---- burnt: soot, a rim of ash, and for a while embers in it
    float burnt = smoothstep(.10,.55, W.b*(.5+mid*.6+small*.5));
    if(burnt>.002){
      float ash = smoothstep(.55,.72, small*.6+mid*.4);
      alb = mix(alb, mix(vec3(.014,.012,.011), vec3(.15,.14,.13), ash*.6)*(.5+s.b), burnt*.93); rough = mix(rough,.96,burnt); thin *= 1.-burnt;
      float hot = smoothstep(.80,1.,W.b)*smoothstep(.60,.72, small*.55+mid*.45); own += vec3(3.2,.62,.05)*hot*burnt*BY(.12,.55)*(.7+.3*sin(uTime*3.+mid*40.));
    }
  #elif defined(TUFT)
    #ifdef STONE
      vec3 lean; vec4 s = skinAt(vP.xyz, N, S_DA, lean); N = normalize(N+lean*.6);
      alb = vTint.rgb*(.36+1.28*s.b); rough = .8+.4*(s.a-.5); alb = mix(alb, vec3(.08,.105,.03), smoothstep(.45,.9,N.y)*smoothstep(.5,.66,texture(tNoise,at.xz*.6).g)*.5);
    #else
      alb = vTint.rgb*mix(mix(.42,1.28,vP.y), 1., vTint.a); rough = .60; thin = .42; cav = mix(.55,1.05,vP.y);
    #endif
  #else
    alb = colourOf(vF.x);
    vec4 mt = texelFetch(tPal, ivec2(int(vF.x+.5),1),0), fl = texelFetch(tPal, ivec2(int(vF.x+.5),2),0);
    int lay = int(mt.x*15.9375+.5); vec4 k = WEAR[lay];
    if(lay==S_CO && vP.w>.0005){ lay = S_LA; k = WEAR[lay]; }        // green that sways is a leaf, not turf
    rough = mt.y; metal = mt.z; thin = mt.w;
    if(lay==S_LA && vP.w<.0005 && uWho<.5){ lay = S_GOM; k = WEAR[lay]; thin *= .3; }      // and green that never stirs is glazed tile or rind
    // what sways in the wind and is not timber is thin: flags, banners, leaves
    if(uWho<.5 && lay!=S_GO && lay!=S_KIM) thin = max(thin, .62*smoothstep(.004,.03,vP.w));
    vec3 lean; vec4 s = skinAt(vP.xyz, normalize(vNl)*face, lay, lean);
    if(uWho>1.5) lean *= lay==S_THIT ? .22 : .7;
    N = normalize(N + vR*lean);
    float age = texture(tNoise, vP.xz*.21+vP.y*.17+.3).r;
    alb *= mix(1., .32+1.36*s.b, k.z); rough = clamp(rough+(s.a-.5)*k.w, .07, 1.);
    alb *= .86+.28*age;
    if(metal>.5){ float tar = smoothstep(.62,.22,s.b)*(uWho>1.5 ? .22 : .65); alb = mix(alb, colourOf(DONGRI)*.8, tar*step(.3,alb.r-alb.b)); metal *= 1.-tar*.7; }
    // dust settles on what faces up and is seldom touched
    float dust = smoothstep(.50,.78, age*.6+s.a*.4)*max(N.y,0.)*(1.-uStorm*nm)*(uWho>.5?.25:1.);
    alb = mix(alb, vec3(.42,.33,.22), dust*.30); rough = mix(rough, .95, dust*.6); metal *= 1.-dust*.5;
    glow = BY(fl.r, fl.g);
    if(glow>0.){
      if(fl.b>.5){
        // fire: hot at heart, tongues that run upward and tear
        float t = uTime*1.15+vI.y, a = texture(tNoise, vec2(vP.x*.9+vP.z*.7, vP.y*.55-t*.62)).r, b = texture(tNoise, vec2(vP.z*1.9-vP.x*1.4, vP.y*1.1-t*1.25)).g, heat = clamp((a*.6+b*.6-.22)*1.55, 0., 1.);
        own = mix(vec3(.95,.055,.004), vec3(2.6,.55,.035), smoothstep(.10,.60,heat)); own = mix(own, vec3(5.2,2.1,.32), smoothstep(.62,1.,heat));
        glow = max(glow, .85);
      } else own = alb*(uWho>.5 ? 5.5 : 3.2)*(.9+.1*sin(uTime*7.+vP.x*3.+vI.y));
      own *= glow;
    }
  #endif

  // ---- wet: dark and shining by the waterline and under it, and in the rain
  float wet = smoothstep(.62,.05, at.y-uWaterY + .35*(texture(tNoise, at.xz*.3).r-.5));
  #if LIGHT != 1
    float rain = uStorm*nm*smoothstep(.15,.8,N.y); wet = max(wet, rain*.65);
    #ifdef TERRAIN
      if(part<.5){ float pool = smoothstep(.56,.64, broad*.45+mid*.55)*smoothstep(.12,.5,uStorm)*nm; wet = max(wet, pool); rough = mix(rough, .05, pool*.9); N = normalize(mix(N, vec3(0.,1.,0.), pool*.93)); metal *= 1.-pool*.5; }
    #endif
  #endif
  #ifdef LAND
  {
    // rain stands where it is level, longest on the trodden ways; the marsh never dries
    float pool = B.g*smoothstep(.515,.575, broad*.35+mid*.65)*(1.-worn);
    #if LIGHT != 1
      pool = max(pool, smoothstep(.56,.64, broad*.45+mid*.55+worn*.05)*smoothstep(.12,.5,uStorm)*nm);
    #endif
    pool *= level*(1.-rock); wet = max(max(wet, pool), B.g*.35); alb *= 1.-pool*.55; own += BY(uSkyD,uSkyN)*vec3(.080,.074,.050)*pool*B.g;   // seen from above still water is dark, with a breath of sky in it
    rough = mix(rough, .05, pool*.9); N = normalize(mix(N, vec3(0.,1.,0.), pool*.93)); thin *= 1.-pool;
  }
  #endif
  alb *= mix(vec3(1.), vec3(.66,.60,.55), wet*(1.-metal)*smoothstep(.2,.7,rough+.2)); rough = mix(rough, rough*.38+.05, wet);

  // ---- light
  vec3 V = normalize(cameraPosition-at), key = BY(uKeyD,uKeyN), sky = BY(uSkyD,uSkyN), low = BY(uLowD,uLowN);
  float ndv = clamp(dot(N,V), .03, 1.), flatN = dot(normalize(vN)*face, uSun), ndl = dot(N,uSun), a = max(rough*rough, .006);
  float sh = flatN>-.03 || thin>0. ? shadow(max(flatN,.05), flatN<.02 ? .0032 : 0.) : 0.;
  float lay_ = smoothstep(-.03,.10,flatN);                      // the relief cannot catch sun on a side turned away from it
  vec3 dif = alb*(1.-metal), f0 = mix(vec3(.04+.02*wet), alb, metal), H = normalize(uSun+V);
  // flesh lets a little red round the corner
  vec3 wrap = vec3(.30,.13,.08)*step(.001,thin)*(1.-metal), soft = max((ndl+wrap)/(1.+wrap),0.)*lay_;
  float nl = max(ndl,0.)*lay_, ldh = max(dot(uSun,H),0.);
  vec3 F = f0+(1.-f0)*pow(1.-ldh,5.);
  vec3 direct = key*sh*(dif*soft + F*mirrors(max(dot(N,H),0.), ndv, nl, ldh, a)*nl);
  // ---- the sun behind a leaf, a flag, an ear: it comes through, coloured by what it passed
  if(thin>0.){
    float back = clamp(-ndl*.75+.25,0.,1.)*.75 + pow(clamp(dot(-V,uSun)*.5+.5,0.,1.),5.)*.9;
    vec3 hue = alb*alb/(dot(alb,vec3(.3,.55,.15))+.03)*.55+alb*.45;
    direct += key*hue*(thin*back*1.25)*mix(sh,1.,.12);
  }
  // ---- sky above, ground below, and what both look like in a polished surface
  vec3 amb = dif*mix(low, sky, N.y*.5+.5)*cav, R = reflect(-V,N);
  float dull = 1.-rough; vec3 Fe = f0+(max(vec3(dull),f0)-f0)*pow(1.-ndv,5.);
  vec3 seen = mix(low*.8, sky*1.25, smoothstep(-.28,.30,R.y)); seen = mix(seen, vec3(dot(seen,vec3(.3,.6,.1)))*vec3(1.22,1.02,.80), metal*.8); seen += (sky*.5+key*.10)*exp(-abs(R.y)*7.)*dull;
  amb += seen*Fe*cav*mix(1.,.55,rough);
  // ---- light caught by every edge that turns away from the eye, most of all against the sun
  float rim = pow(1.-ndv, 4.)*(1.-.6*rough*step(.5,1.-uWho));
  #if defined(TERRAIN) || defined(LAND) || defined(TUFT)
    rim *= .22;
  #endif
  float toward = clamp(.5-.5*dot(V,uSun),0.,1.);
  direct += key*rim*(.16+1.25*toward)*clamp(ndl*.8+.45,0.,1.)*mix(.18,1.,sh)*(.35+.65*alb+.35*metal);
  amb += sky*rim*.45*clamp(N.y*.5+.6,0.,1.);
  // the water folk carry a cold light of their own at night, the chieftain a warm one
  if(uWho>.5) own += pow(1.-ndv,3.)*(uWho>1.5 ? BY(vec3(.30,.20,.08),vec3(.62,.30,.09)) : BY(vec3(.02,.05,.05),vec3(.07,.42,.40)));

  // ---- lamps and fires
  #if LIGHT != 1
  uint near = texelFetch(tLamps, clamp(ivec2(floor((at.xz-uLampAt+${(LAMP_SPAN / 2).toFixed(1)})*${(LAMP_CELLS / LAMP_SPAN).toFixed(6)})), 0, ${LAMP_CELLS - 1}), 0).r;
  for(int i=0; near!=0u; i++, near>>=1){
    if((near&1u)==0u) continue;
    vec4 lp = uLightPos[i]; vec3 dl = lp.xyz-at; float q = dot(dl,dl)/(lp.w*lp.w);
    if(q>=1.) continue;
    vec3 L = normalize(dl); float fall = 1.-q; fall *= fall*(1.+1.6*exp(-q*14.));
    float nd = dot(N,L); vec3 h = normalize(L+V), c = uLightCol[i]*uLightCol[i]*fall*nm;
    float d = max(nd*.86+.14,0.);
    direct += c*(dif*d*4.6 + dif*thin*max(-nd,0.)*2.6 + f0*mirrors(max(dot(N,h),0.), ndv, max(nd,.0), max(dot(L,h),0.), max(a,.03))*max(nd,0.)*3.2);
  }
  #endif

  vec3 col = direct+amb; float straight = dot(direct,vec3(.3,.6,.1))/(dot(col,vec3(.3,.6,.1))+1e-4);
  col = mix(col, vec3(0.), glow)+own;

  #ifdef TERRAIN
    if(part<.5){
      float bright = BY(1.5,.42); bool sandy = pi>DATDAM+.5 && pi<CO-.5;       // pale ground needs a stronger mark
      // tonight's flood mark: the shine of water already lying on every tile that will go under
      if(vS.y>.0){
        float s = dot(at.xz, vec2(.7071))*.9+mid*1.6, sf = fwidth(s), stripe = smoothstep(.62-sf,.72+sf, abs(fract(s-uTime*.06)-.5)*2.);
        float near_ = mix(.16,.42, smoothstep(.1,.95,vT.z));
        col = mix(col, vec3(.05,.24,.34)*bright, (stripe*.75+.25)*near_*vS.y*mix(.42,1.,uPlan));
      }
      if(vS.w>.0){
        float pulse = .5+.5*sin(uTime*5.), lit = .55+.45*sh;
        // 0..1 chosen, 2..3 may be built on, 4..5 may not; red is hatched too, for eyes that cannot tell it from green
        float base = floor(vS.w*.5+.001)*2., k = vS.w-base;
        if(base<1.) col = mix(col, vec3(1.,.46,.09)*bright*1.2, k*(.16+.14*pulse));
        else if(base<3.) col = mix(col, vec3(.035,.46,.05)*bright*lit, k*k*(.58+.16*pulse*step(.8,k))+(sandy ? .22*k : 0.));
        else {
          float x = dot(at.xz, vec2(.7071,-.7071))*.85, xf = fwidth(x);
          float cut = smoothstep(.56-xf,.56+xf, abs(fract(x)-.5)*2.);
          col = mix(col, vec3(.62,.035,.02)*bright*lit, k*k*(.48+.26*cut)+(sandy ? .12*k : 0.));
        }
      }
    }
  #endif

  #ifdef LAND
    if(uHand.w>.003){
      // while something is being placed: the cells round the hand, and those it would stand on
      float bright = BY(1.5,.42), lit = .55+.45*sh, px = max(length(dg.xz),length(dg.yw));
      vec2 q = (.5-abs(fract(g*.5)-.5))*2.; float line_ = smoothstep(.035+px*1.3,.015+px*.3, min(q.x,q.y)), near_ = smoothstep(uHand.z,uHand.z*.3, length(g-uHand.xy));
      // pale ground gets a dark line, dark ground a pale one
      float pale = smoothstep(.10,.26, dot(alb,vec3(.3,.6,.1)));
      col = mix(col, mix(vec3(1.,.86,.55)*bright*.62, vec3(.05,.03,.015)*bright, pale), line_*near_*mix(.34,.46,pale)*uHand.w);
      float is = max(abs(g.x),abs(g.y))>uSide*.5 ? 0. : floor(texelFetch(tCells, clamp(ivec2(floor(g*.5+uSide*.25)),ivec2(0),textureSize(tCells,0)-1), 0).r*255.+.5);
      if(is>.5){
        float rim_ = smoothstep(.17+px,.17, min(q.x,q.y))*.5, pulse = .5+.5*sin(uTime*5.);
        if(is<1.5) col = mix(col, vec3(.035,.50,.06)*bright*lit, (.60+.10*pulse)*uHand.w)+vec3(.05,.55,.09)*bright*rim_*uHand.w;
        else {
          float x = dot(g, vec2(.7071,-.7071))*.85, xf = fwidth(x), cut = smoothstep(.56-xf,.56+xf, abs(fract(x)-.5)*2.);
          col = mix(col, vec3(.62,.035,.02)*bright*lit, (.56+.26*cut)*uHand.w)+vec3(.55,.05,.03)*bright*rim_*uHand.w;
        }
      }
    }
  #endif

  // struck: white hot for a moment
  float hit = clamp(vI.x,0.,1.);
  col = mix(col, BY(vec3(2.6,2.3,1.7), vec3(2.4,1.5,.65)), hit*.8);
  glow = max(glow, hit*.7);
  // below nought: wounded, red
  col = mix(col, BY(vec3(.80,.035,.02), vec3(.85,.05,.03)), clamp(-vI.x,0.,1.)*.72);

  #ifdef FADE
  if(vI.w>0.){
    float k = texture(tNoise, vP.xz*.6 + vP.y*.5).r;
    if(k < vI.w*1.05) discard;
    float e = smoothstep(.12,.0, k - vI.w*1.05);
    col = mix(col, vec3(5.,1.7,.30), e*e); glow = max(glow, e);
  }
  #endif
  vec3 vn = normalize(mat3(viewMatrix)*N);
  oCol = vec4(min(col, vec3(40.)), glow);
  oInfo = vec4(vn.xy*.5+.5, max(straight, glow), uWho*.34 + clamp(vF.y,0.,1.)*.32);
}
#endif
`

/** 0 the land and everything on it, 1 the enemy, 2 the hero */
export type Who = 0 | 1 | 2
export interface UberOpts { terrain?: boolean; tiles?: THREE.Texture; side?: THREE.Side; id?: number; who?: Who; /** may dissolve: see FADE */ fade?: boolean; /** LAND, with its maps and the marks of the hand */ land?: Record<string, THREE.IUniform>; /** TUFT, with the same maps, `tHigh` and `uPatch` */ tuft?: Record<string, THREE.IUniform>; stone?: boolean }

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
  if (o.land) defines.LAND = 1
  if (o.tuft) defines.TUFT = 1
  if (o.stone) defines.STONE = 1
  if (depth) defines.DEPTH_ONLY = 1
  if (LITE) defines.LITE = 1
  const f = (i: number) => i.toFixed(1)
  Object.assign(defines, { DAT: f(pal.dat), DATSAM: f(pal.datSam), DATDAM: f(pal.datDam), PHUSA: f(pal.phuSa), CO: f(pal.co), COSAM: f(pal.coSam), DA: f(pal.da), DONG: f(pal.dong), DONGRI: f(pal.dongRi) })
  if (o.land || o.tuft) Object.assign(defines, { CAT: f(pal.cat), SAN: f(pal.san), DATNEN: f(pal.datNen), DASAM: f(pal.daSam) })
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
      ...o.land, ...o.tuft,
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
