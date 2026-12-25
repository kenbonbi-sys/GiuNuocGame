/**
 * The skins of matter: thirteen tiling pictures worked out by the graphics card itself while the page loads, so that
 * nothing has to be downloaded. Each says, for every point of a surface, which way it leans (the normal map), how light
 * or dark it is, and how rough. Models have no unwrapped coordinates; the shader lays the skin on from the side a
 * surface faces (`skinAt`).
 *
 *   r, g   lean of the surface       b   lightness, with the cracks darkened       a   roughness
 *   the last one, water: r, g lean of the ripples, b height, a the net of light they throw on the sea bed
 */
import * as THREE from 'three'

/** soil, grass, sand, stone, wood, straw, clay and paint, cloth, leaf, metal, skin, scales, water */
export const SKINS = ['dat', 'co', 'cat', 'da', 'go', 'rom', 'gom', 'vai', 'la', 'kim', 'thit', 'vay', 'nuoc'] as const
export type Skin = (typeof SKINS)[number]

/** repeats per world unit, depth of the relief, how much the lightness and the roughness wander */
const WEAR: Record<Skin, [number, number, number, number]> = {
  dat: [0.3, 0.75, 0.85, 0.5], co: [0.34, 0.9, 1.1, 0.35], cat: [0.4, 0.55, 0.45, 0.3], da: [0.34, 1.0, 0.8, 0.45],
  go: [0.62, 0.7, 0.8, 0.5], rom: [0.75, 0.95, 0.95, 0.3], gom: [0.55, 0.4, 0.55, 0.65], vai: [1.1, 0.4, 0.4, 0.2],
  la: [0.8, 0.6, 0.5, 0.45], kim: [0.7, 0.4, 0.4, 0.8], thit: [0.9, 0.3, 0.3, 0.4], vay: [0.9, 0.75, 0.55, 0.45], nuoc: [0.1, 1, 0, 0],
}
export const SKIN_GLSL = /* glsl */ `
${SKINS.map((s, i) => `const int S_${s.toUpperCase()} = ${i};`).join('\n')}
const vec4 WEAR[${SKINS.length}] = vec4[](${SKINS.map(s => `vec4(${WEAR[s].map(v => v.toFixed(3)).join(',')})`).join(', ')});
`

const VERT = 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'

/** Height, lightness and roughness. Every pattern repeats after one unit. One small program each: some drivers choke on all of them in one. */
const RELIEF = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
const float TAU = 6.2831853;
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
/** soft noise with \`n\` cells to the unit, each way */
float vn(vec2 p, vec2 n){
  p *= n; vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  vec2 k = n;
  return mix(mix(h1(mod(i,k)), h1(mod(i+vec2(1.,0.),k)), f.x), mix(h1(mod(i+vec2(0.,1.),k)), h1(mod(i+1.,k)), f.x), f.y);
}
float fbm(vec2 p, vec2 n, int k){ float s = 0., a = .5, t = 0.; for(int i=0;i<k;i++){ s += a*vn(p+float(i)*.137, n); t += a; a *= .5; n *= 2.; } return s/t; }
/** nearest and second nearest of scattered points, and the number of the nearest */
vec3 cell(vec2 p, float n){
  p *= n; vec2 i = floor(p), f = fract(p); vec3 r = vec3(9.,9.,0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g = vec2(x,y), c = mod(i+g, n), q = g + h2(c+n) - f; float d = dot(q,q);
    if(d<r.x){ r.y = r.x; r.x = d; r.z = h1(c+91.7); } else if(d<r.y) r.y = d;
  }
  return vec3(sqrt(r.xy), r.z);
}
/** one layer of blades of grass lying about: height and tone */
vec2 blades(vec2 p, float n, float seed, float len, float w){
  p *= n; vec2 i = floor(p), f = fract(p), best = vec2(0.);
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
    vec2 g = vec2(x,y), c = mod(i+g, n), r = h2(c+seed); float a = h1(c+seed*3.1)*TAU, tone = h1(c+seed*5.3);
    vec2 q = f-g-r, d = vec2(cos(a), sin(a)); float t = dot(q,d)/len;
    if(t<0.||t>1.) continue;
    float side = dot(q, vec2(-d.y,d.x)) - .22*len*t*t*(tone-.5)*2., wide = w*(1.-t*.85), k = 1.-abs(side)/wide;
    if(k<=0.) continue;
    float h = (.35+.65*t)*(.55+.45*k)*(.6+.4*tone);
    if(h>best.x) best = vec2(h, tone);
  }
  return best;
}
void main(){
  vec2 p = vUv; float h = .5, v = .5, r = .5;
  #if LAY == 0
  { // packed soil: clods, small stones, hairline cracks
    float big = fbm(p, vec2(4.), 5), fine = fbm(p+.31, vec2(40.), 3);
    vec3 st = cell(p+.02*vec2(vn(p,vec2(9.)),vn(p+.5,vec2(9.))), 15.), sm = cell(p+.37, 38.);
    float stone = step(.74,st.z)*smoothstep(.34,.16,st.x), grit = step(.66,sm.z)*smoothstep(.36,.12,sm.x);
    vec3 ck = cell(p+.06*(fbm(p,vec2(7.),3)-.5), 5.); float crack = smoothstep(.045,.0,ck.y-ck.x)*smoothstep(.52,.72,vn(p+.2,vec2(3.)))*.6, clod = fbm(p+.6, vec2(14.), 4);
    h = big*.50+clod*.50+fine*.24 + stone*.30 + grit*.12 - crack*.4;
    v = .40+.34*(big-.5)+.26*(fine-.5)+.34*(clod-.5) + stone*(.22+.2*(st.z-.86)) + grit*.12 - crack*.26 + .08;
    r = .62+.25*(fine-.5)-stone*.28;
  }
  #elif LAY == 1
  { // grass
    float base = fbm(p, vec2(6.), 4); vec2 a = blades(p, 12., 3., 1.5, .11), b = blades(p+.21, 17., 11., 1.6, .12), c = blades(p+.47, 24., 23., 1.5, .14);
    vec2 t = c*vec2(.72,1.); if(b.x*.86>t.x) t = vec2(b.x*.86,b.y); if(a.x>t.x) t = a;
    h = t.x*.9 + base*.12; v = .12+.62*t.x+.20*(t.y-.5)+.16*(base-.5); r = .66-.3*t.x;
  }
  #elif LAY == 2
  { // sand: grain, and the ripples the wind leaves
    float w = fbm(p, vec2(4.), 3), rip = .5+.5*sin(TAU*(p.y*11.+p.x*2.+1.5*w)), g = vn(p, vec2(170.)), g2 = vn(p+.4, vec2(90.));
    vec3 sh = cell(p, 22.); float shell = step(.93,sh.z)*smoothstep(.25,.1,sh.x);
    h = .4*rip*(.4+.6*w)+.16*g+.10*g2+shell*.3; v = .45+.10*(rip-.5)+.28*(g-.5)+.22*(w-.5)+shell*.3; r = .6+.3*(g-.5)-shell*.3;
  }
  #elif LAY == 3
  { // stone: broken faces, layers, pits, lichen
    vec2 q = p+.045*(vec2(fbm(p,vec2(5.),4),fbm(p+.5,vec2(5.),4))-.5);
    vec3 a = cell(q, 4.), b = cell(q+.3, 9.); float rid = 1.-abs(2.*fbm(q,vec2(5.),5)-1.), fine = fbm(p, vec2(32.), 3);
    float crack = smoothstep(.05,.0,a.y-a.x), hair = smoothstep(.035,.0,b.y-b.x)*.5, lay = .5+.5*sin(TAU*(p.y*7.+1.8*fbm(p,vec2(3.),3)));
    h = a.z*.28+b.z*.10+rid*.34+fine*.22+lay*.08-crack*.5-hair*.25;
    float moss = smoothstep(.56,.72,fbm(p+.7,vec2(5.),5));
    v = .5+.2*(a.z-.5)+.42*(fine-.5)+.2*(rid-.5)-crack*.34-hair*.16-moss*.12; r = .66+.3*(fine-.5)-.12*a.z+moss*.1;
  }
  #elif LAY == 4
  { // wood, grain running up
    float w = fbm(p, vec2(3.,2.), 3), ring = vn(vec2(p.x+.07*w, p.y), vec2(26.,2.)), fib = vn(p+.1, vec2(120.,7.)), fib2 = vn(p+.6, vec2(64.,4.));
    float split = smoothstep(.72,.86,vn(vec2(p.x+.02*w,p.y), vec2(44.,3.)))*smoothstep(.4,.6,vn(p+.3,vec2(5.,3.)));
    vec3 kn = cell(p*vec2(1.,1.), 3.); float knot = step(.7,kn.z)*smoothstep(.2,.04,kn.x);
    h = .5*ring+.25*fib+.2*fib2-split*.55+knot*.15; v = .52+.34*(ring-.5)+.26*(fib-.5)+.2*(w-.5)-split*.34-knot*.28; r = .55+.35*(fib-.5)+split*.2;
  }
  #elif LAY == 5
  { // straw, thatch, fur: strands running up
    float w = fbm(p, vec2(5.,3.), 3); vec2 q = vec2(p.x+.035*(w-.5), p.y);
    float a = vn(q, vec2(74.,5.)), b = vn(q+.37, vec2(48.,4.)), c = vn(q+.71, vec2(130.,9.));
    float s = max(max(a,b*.95), c*.9), row = smoothstep(.0,.12,fract(p.y*4.+.25*(vn(p,vec2(24.,4.))-.5)));
    h = s*.8*(.55+.45*row); v = .16+.62*s+.2*(w-.5)-.18*(1.-row); r = .7-.25*(s-.5);
  }
  #elif LAY == 6
  { // fired clay, glaze and lacquer: nearly smooth, worn, chipped, dusty in patches
    float w = fbm(p, vec2(4.), 5), f = fbm(p+.4, vec2(28.), 3); vec3 c = cell(p+.03*(f-.5), 11.), d = cell(p+.2, 30.);
    float pit = step(.8,d.z)*smoothstep(.2,.08,d.x), chip = smoothstep(.64,.72,w)*smoothstep(.4,.6,f), craze = smoothstep(.03,.0,c.y-c.x)*.35;
    h = .55+.12*(f-.5)-pit*.25-chip*.3-craze*.12; v = .52+.32*(w-.5)+.14*(f-.5)-pit*.2-chip*.12-craze*.14; r = .28+.75*smoothstep(.38,.7,w)+.2*(f-.5)+chip*.25;
  }
  #elif LAY == 7
  { // cloth: over and under, with soft folds
    vec2 q = p*56.*TAU*.5; float over = step(.5, fract(floor(p.x*56.)*.5+floor(p.y*56.)*.5));
    float weave = mix(abs(sin(q.x)), abs(sin(q.y)), over), fold = fbm(p, vec2(3.,2.), 4), thread = vn(p, vec2(56.,6.))*.5+vn(p,vec2(6.,56.))*.5;
    h = weave*.30+fold*.85; v = .44+.16*(weave-.5)+.3*(fold-.5)+.24*(thread-.5)+.06; r = .55+.3*(thread-.5);
  }
  #elif LAY == 8
  { // leaf: ribs, side veins, blotches
    float w = fbm(p, vec2(5.), 4), rib = abs(fract(p.x*6.+.5)-.5)*2., side = abs(fract(p.y*20.+rib*1.6)-.5)*2.;
    float vein = max(smoothstep(.14,.0,rib), smoothstep(.16,.0,side)*.55); vec3 bl = cell(p, 17.);
    h = .5+.35*rib-.32*vein+.14*side; v = .48+.3*(w-.5)+.18*vein+.10*(side-.5)-step(.9,bl.z)*smoothstep(.3,.1,bl.x)*.2; r = .42+.5*(w-.5)+.2*vein;
  }
  #elif LAY == 9
  { // metal: beaten, scratched, tarnished in the hollows
    vec3 d = cell(p, 9.); float dent = smoothstep(.0,.75,d.x), w = fbm(p, vec2(5.), 5), s1 = vn(p, vec2(8.,190.)), s2 = vn(p+.3, vec2(170.,6.));
    float scr = max(smoothstep(.84,.95,s1),smoothstep(.86,.96,s2)), tar = smoothstep(.45,.68,w);
    h = .45*dent-.10*scr+.12*w; v = .58-.38*tar+.12*(d.z-.5)+scr*.1; r = .22+.72*tar+.14*(s1-.5)+scr*.12;
  }
  #elif LAY == 10
  { // skin: pores and creases
    vec3 a = cell(p, 34.), b = cell(p+.2, 12.); float w = fbm(p, vec2(5.), 4);
    h = smoothstep(.0,.6,a.x)*.35+(b.y-b.x)*.2+w*.3; v = .5+.26*(w-.5)+.12*(a.x-.4); r = .5+.5*(w-.5)-.15*(a.x-.4);
  }
  #elif LAY == 11
  { // scales in staggered rows, growth lines, barnacle roughness
    vec2 q = p*vec2(10.,14.); float best = 0., id = 0.;
    for(int k=0;k<3;k++){ float row = floor(q.y)+float(k)-1.; vec2 c = vec2(fract(q.x+.5*mod(row,2.))-.5, (q.y-row)*.62-.52); float d = length(c); if(d<.62 && c.y>-.62){ float hh = (1.-d)*.5+c.y*-.34+.32; if(hh>best){ best = hh; id = h1(vec2(mod(floor(q.x+.5*mod(row,2.)),10.), mod(row,14.))); } } }
    float f = fbm(p, vec2(30.), 3), w = fbm(p, vec2(4.), 4);
    h = best*.9+.12*f; v = .3+.42*best+.22*(id-.5)+.18*(w-.5); r = .4+.4*(w-.5)+.2*(f-.5);
  }
  #else
  { // water: many small waves crossing; and the net of light under them
    float s = 0., t = 0.;
    for(int i=0;i<34;i++){
      float k = float(i); vec2 e = h2(vec2(k+1.,3.7)); float f = mix(2., 26., e.x*e.x), a = e.y*TAU;
      vec2 n = floor(vec2(cos(a),sin(a))*f+.5); float l = max(length(n),1.), amp = 1./pow(l,1.25);
      // crests sharper than troughs
      s += amp*(exp(sin(dot(n,p)*TAU + h1(vec2(k,9.1))*TAU)-1.)-.466); t += amp;
    }
    h = clamp(.5+1.9*s/t, 0., 1.);
    float net = 0.;
    for(int i=0;i<2;i++){
      float k = float(i); vec2 q = p+.035*vec2(sin(TAU*(p.y*3.+k*.37))+.6*sin(TAU*(p.x*2.+p.y*4.)), sin(TAU*(p.x*3.+k*.21))+.6*sin(TAU*(p.y*3.-p.x*4.)));
      vec3 c = cell(q+k*.43, 6.+k*5.); net += pow(clamp(1.-(c.y-c.x)*1.5,0.,1.), 5.)*(1.-.45*k);
    }
    v = h; r = clamp(net*.75, 0., 1.);
  }
  #endif
  o = vec4(clamp(h,0.,1.4), clamp(v,0.,1.), clamp(r,0.,1.), 1.);
}
`

/** Lean out of height; what lies deep is darker, as if light had trouble getting there. */
const LEAN = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D tH; uniform int uLay; uniform float uSize;
void main(){
  float e = 1./uSize; vec4 m = texture(tH, vUv);
  float l = texture(tH, vUv-vec2(e,0.)).r, r = texture(tH, vUv+vec2(e,0.)).r, d = texture(tH, vUv-vec2(0.,e)).r, u = texture(tH, vUv+vec2(0.,e)).r;
  float around = (textureLod(tH, vUv, 4.5).r*.6+textureLod(tH, vUv, 3.).r*.4);
  vec2 s = vec2(l-r, d-u)*uSize/(uLay==12 ? 26. : 46.);
  s /= sqrt(1.+dot(s,s));
  float deep = clamp(1.+(m.r-around)*1.5, .45, 1.25);
  o = vec4(s*.5+.5, uLay==12 ? m.g : clamp(m.g*deep,0.,1.), m.b);
}
`

/** Works them all out. Takes a few milliseconds of the graphics card, once. */
export function bakeSkins(renderer: THREE.WebGLRenderer, size: number) {
  const wrap = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false } as const
  const out = new THREE.WebGLArrayRenderTarget(size, size, SKINS.length, wrap), h = new THREE.WebGLRenderTarget(size, size, { ...wrap, type: THREE.HalfFloatType })
  out.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const make = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending })
  const lay = { value: 0 }, reliefs = SKINS.map((_, i) => { const m = make(RELIEF, {}); m.defines = { LAY: i }; return m }), b = make(LEAN, { uLay: lay, tH: { value: h.texture }, uSize: { value: size } })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), b), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false
  // all handed over at once: the driver then works on several at a time, and only the first has to be waited for in full
  const all = new THREE.Scene()
  for (const m of [...reliefs, b]) all.add(new THREE.Mesh(quad.geometry, m))
  renderer.compile(all, cam)
  for (let i = 0; i < SKINS.length; i++) {
    lay.value = i
    quad.material = reliefs[i]; renderer.setRenderTarget(h); renderer.render(quad, cam)
    quad.material = b; renderer.setRenderTarget(out, i); renderer.render(quad, cam)
  }
  renderer.setRenderTarget(null)
  h.dispose(); for (const m of reliefs) m.dispose(); b.dispose(); quad.geometry.dispose()
  return out
}
