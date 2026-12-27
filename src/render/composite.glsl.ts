import { GLSL_LIGHT, GLSL_SHARED, LITE } from './uber.ts'

export const FULL_VERT = /* glsl */ `
out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`

/** World-space helpers shared by the composite and by effects that need the sea. */
export const GLSL_WATER = /* glsl */ `
uniform float uWaterY;
#ifndef HAS_STORM
  uniform float uStorm;
#endif
float swell(vec2 p){
  float a = texture(tNoise, p*.018 + vec2(uTime*.010, uTime*.006)).r;
  float b = texture(tNoise, p*.05 - vec2(uTime*.020, 0.)).r;
  return (a-.5)*(.34+.7*uStorm) + (b-.5)*(.14+.35*uStorm);
}
`

/** The camera and what the first pass left behind; for the passes that read it. */
const GLSL_SCENE = /* glsl */ `
uniform sampler2D tInfo, tDepth;
uniform mat4 uInvVP;
uniform vec3 uCam;
/** how large a world unit is on the picture at distance 1 */
uniform vec2 uReach;
vec3 worldAt(vec2 uv, float d){ vec4 h = uInvVP*vec4(uv*2.-1., d*2.-1., 1.); return h.xyz/h.w; }
`

/**
 * What hangs between things and the eye, worked out at half size:
 *   0: r how open a corner is to the sky (ambient occlusion), g how much light gets through the mist, b sun caught in
 *      the mist where nothing shades it, a distance
 *   1: rgb the halo of every lamp in the damp air
 */
export const AIR = /* glsl */ `
precision highp float;
precision highp sampler2DShadow;
in vec2 vUv;
layout(location=0) out vec4 oAir;
layout(location=1) out vec4 oLamp;
${GLSL_SCENE}
uniform mat3 uEye;
uniform mat4 uShadowMat;
uniform sampler2DShadow tShadow;
uniform vec4 uLightPos[14];
uniform vec3 uLightCol[14];
uniform int uLit;
uniform float uDamp;
${GLSL_SHARED}
${GLSL_LIGHT}
#define HAS_STORM
${GLSL_WATER}
const int CORNERS = ${LITE ? 5 : 11}, STEPS = ${LITE ? 0 : 9}, HALOS = ${LITE ? 4 : 14};
void main(){
  float d = texture(tDepth, vUv).r, g = grain(gl_FragCoord.xy);
  vec3 P = worldAt(vUv, min(d,.99999)), rd = normalize(P-uCam);
  float tS = d>=1. ? 1e5 : length(P-uCam), open_ = 1.;

  // ---- corners: how much of the half sphere over this point is blocked by what stands close by
  if(d<1.){
    vec2 e = texture(tInfo, vUv).rg*2.-1.; vec3 N = uEye*vec3(e, sqrt(max(1.-dot(e,e),0.)));
    const float R = 1.7; float z = tS*dot(rd,-uEye[2]), sum = 0.;
    vec2 reach = min(uReach*R/z, vec2(.10,.16)); P += N*.02;
    for(int i=0;i<CORNERS;i++){
      float k = (float(i)+g)/float(CORNERS), a = float(i)*2.39996+g*6.2831853;
      vec2 u = vUv + vec2(cos(a),sin(a))*(.04+.96*k*k)*reach; vec3 v = worldAt(u, textureLod(tDepth,u,0.).r)-P;
      float vv = dot(v,v), vn = dot(v,N)-.0007*z;
      sum += max(vn,0.)/sqrt(vv+.01)*clamp(1.-vv/(R*R),0.,1.);
    }
    open_ = pow(clamp(1.-sum*1.75/float(CORNERS),0.,1.), 1.35);
  }

  // ---- mist: thick on the water, thin above the roofs, and a little everywhere, so that far is far
  float tW = rd.y<-.0005 ? (uWaterY-uCam.y)/rd.y : 1e5, D = min(min(tS,tW), 300.);
  vec3 hit = uCam+rd*D; float H = 4.2, a = rd.y/H, e0 = exp(-max(uCam.y-uWaterY,0.)/H), e1 = exp(-max(hit.y-uWaterY,0.)/H);
  float drift = texture(tNoise, hit.xz*.011+uTime*vec2(.0035,.0015)).r*.65+texture(tNoise, hit.xz*.037-uTime*.004).r*.35;
  float tau = uDamp*(.2+1.6*smoothstep(.3,.7,drift))*(abs(a)<1e-3 ? D*e0 : (e0-e1)/a) + uDamp*.020*D;
  float beam = 0.;
  if(STEPS>0){
    // walk the last stretch before the thing and ask the shadow map at every step
    float from = max(D-64.,0.), dt = (D-from)/float(max(STEPS,1));
    for(int i=0;i<STEPS;i++){
      vec3 p = uCam+rd*(from+(float(i)+g)*dt), s = (uShadowMat*vec4(p,1.)).xyz*.5+.5;
      float seen = s.x<0.||s.x>1.||s.y<0.||s.y>1. ? .75 : textureLod(tShadow, vec3(s.xy, s.z-.001), 0.);
      beam += seen*exp(-max(p.y-uWaterY-1.,0.)/8.5);
    }
    beam *= dt*uDamp*.55;
  } else beam = uDamp*.4*min(D,40.)*(e0+e1)*.5;
  oAir = vec4(open_, exp(-tau), beam, min(tS,tW));

  vec3 halo = vec3(0.);
  for(int i=0;i<HALOS;i++){
    if(i>=uLit) break;
    vec4 L = uLightPos[i]; vec3 q = uCam-L.xyz; float b = dot(rd,q), s = 1./sqrt(max(dot(q,q)-b*b,.12)), l = s*(atan((min(tS,tW)+b)*s)-atan(b*s));
    halo += uLightCol[i]*uLightCol[i]*max(l-2.2/L.w,0.);
  }
  oLamp = vec4(halo*(.035+.05*uStorm), 1.);
}
`
/** Irons out the grain, but never across the edge of a thing. */
export const AIR_SMOOTH = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx;
void main(){
  vec4 m = texture(tIn, vUv), s = m; float n = 1.;
  for(int y=-${LITE ? 1 : 2};y<${LITE ? 1 : 2};y++) for(int x=-${LITE ? 1 : 2};x<${LITE ? 1 : 2};x++){
    vec4 t = texture(tIn, vUv+(vec2(x,y)+.5)*uPx); float w = step(abs(t.a-m.a), .25+m.a*.018); s += t*w; n += w;
  }
  o = vec4(s.rgb/n, m.a);
}
`

/**
 * LIGHT as in uber.ts. SKY 0 where the camera looks down and nothing above the horizon can be in the picture.
 * CARD is for portraits of single models: no sea, no sky, no air.
 */
export const COMPOSITE = /* glsl */ `
precision highp float;
precision highp sampler2DArray;
in vec2 vUv;
out vec4 oCol;
uniform sampler2D tCol, tShore, tAir, tHalo, tMirror;
uniform sampler2DArray tSkin;
uniform mat4 uMirVP;
uniform vec2 uPx, uAirPx;
uniform float uInk, uMirror;
uniform vec3 uFlashCol; uniform float uFlash;
uniform float uDusk;
uniform vec4 uPlain;
uniform vec3 uGrade;   // how much light on the land, on the hero, in the sky; 1 = as it is
uniform vec3 uDisc;    // azimuth, elevation, radius of the sun or moon
uniform vec3 uShoreAt; // a map that goes round and round: the middle of the square it is good for just now, and 1
uniform vec4 uShore;   // the square tShore covers: middle x, z, side; and the distance that full white stands for
${GLSL_SCENE}
${GLSL_SHARED}
${GLSL_LIGHT}
#define HAS_STORM
${GLSL_WATER}
const float WATER = 12.;

// ---- the sky
vec3 discDir(){ float c = cos(uDisc.y); return vec3(sin(uDisc.x)*c, sin(uDisc.y), -cos(uDisc.x)*c); }
/** clear air, by height above the horizon */
vec3 dome(float el, float nm){
  float k = sqrt(clamp(el,0.,1.));
  vec3 d = mix(vec3(.33,.52,.70), vec3(.060,.195,.52), k), n = mix(vec3(.040,.066,.108), vec3(.006,.013,.034), k)*(1.-.45*uStorm);
  d = mix(d, mix(vec3(1.30,.60,.27), vec3(.24,.24,.42), k), uDusk);
  return BY(d, n);
}
/** the light round the sun or moon */
vec3 aura(vec3 rd, float nm){
  float c = max(dot(rd, discDir()), 0.);
  vec3 d = mix(vec3(1.,.80,.52), vec3(1.25,.52,.18), max(uDusk, smoothstep(.05,.13,uDisc.z)))*(pow(c,6.)*.28+pow(c,60.)*.55)*(1.+1.4*smoothstep(.05,.13,uDisc.z)), n = vec3(.34,.42,.60)*(pow(c,14.)*.10+pow(c,160.)*.40)*(1.-.5*uStorm);
  return BY(d, n);
}
/** One sheet of limestone towers: steep sides, blunt tops, like Hạ Long. Returns its height at x. */
float karst(float x, float seed){
  float h = 0.;
  for(int i=-1;i<=1;i++){
    float c = floor(x)+float(i);
    float r1 = hash21(vec2(c,seed)), r2 = hash21(vec2(c,seed+3.7)), r3 = hash21(vec2(c,seed+8.1));
    float w = .30+.42*r2, dx = (x-c-.5-(r1-.5)*.7)/w;
    float dome = pow(max(1.-dx*dx,0.), .38);
    h = max(h, dome*(.22+.78*r3*r3));
  }
  return h;
}
#if SKY
float ridge(float x, float k){
  return .008 + karst(x, 4.+k*11.)*(.185-.045*k)*(.86+.28*texture(tNoise, vec2(x*.23,k*.31)).r) + (texture(tNoise, vec2(x*.55,.6+k*.1)).g-.5)*.022 + (texture(tNoise, vec2(x*2.3,.2+k*.1)).g-.5)*.008;
}
vec3 heaven(vec3 rd, float nm){
  float az = atan(rd.x,-rd.z), el = rd.y;
  vec3 col = dome(el,nm)+aura(rd,nm), sd = discDir();
  vec2 sp = vec2((az-uDisc.x)*cos(el), el-uDisc.y); float sr = length(sp), aa = fwidth(sr)*1.3, disc = smoothstep(uDisc.z+aa, uDisc.z-aa, sr);
  // stars
  #if LIGHT != 1
    vec2 g = vec2(az,el)*70.; vec2 gc = floor(g); float gh = hash21(gc);
    float star = step(.86,gh)*smoothstep(.16,.02, length(fract(g)-.5-(vec2(fract(gh*13.),fract(gh*31.))-.5)*.7))*(.3+1.6*pow(fract(gh*57.),6.));
    col += nm*star*mix(vec3(.75,.85,1.1),vec3(1.1,.85,.6),fract(gh*91.))*(.75+.25*sin(uTime*2.+gh*200.))*(1.-disc)*smoothstep(.02,.2,el)*(1.-uStorm);
  #endif
  // the sun through morning haze: the larger it is drawn, the lower and redder it stands; the moon with its seas
  float big = smoothstep(.05,.13,uDisc.z), edge = sqrt(max(1.-sr*sr/(uDisc.z*uDisc.z),0.));
  vec3 sun = mix(vec3(14.,11.,7.), mix(vec3(2.3,.40,.045), vec3(3.6,1.35,.22), smoothstep(-1.,1.,sp.y/uDisc.z)), big)*(.72+.28*edge);
  vec2 mq = sp/uDisc.z; float seas = smoothstep(.42,.62, texture(tNoise, mq*.11+.31).r*.7+texture(tNoise, mq*.36+.1).g*.3), pits = texture(tNoise, mq*.9).g;
  vec3 moon = vec3(1.75,1.66,1.45)*(.62+.38*edge)*mix(1.,.55,seas)*(.86+.28*pits);
  col = mix(col, BY(sun, moon), disc);
  // clouds
  if(el>0.){
    vec2 cp = rd.xz/(el+.10)*.040+uTime*vec2(.0011,.0004), to = normalize(sd.xz+1e-4)*.022;
    #define CLOUD(p) (texture(tNoise,p).r*.52+texture(tNoise,(p)*2.7+.2).r*.26+texture(tNoise,(p)*6.1).g*.14+texture(tNoise,(p)*13.).g*.08)
    float n = CLOUD(cp), m = CLOUD(cp+to), lift = .12*uStorm*nm, cover = smoothstep(.475-lift,.70-lift,n)*smoothstep(.0,.14,el), lit = clamp((n-m)*4.5+.55,0.,1.)*(1.-.45*cover);
    vec3 cd = mix(mix(vec3(.50,.56,.66),vec3(.42,.30,.36),uDusk), mix(vec3(1.45,1.34,1.18),vec3(1.9,.86,.38),uDusk), lit), cn = mix(vec3(.013,.020,.034), vec3(.085,.105,.15), lit)*(1.-.35*uStorm);
    col = mix(col, BY(cd,cn), cover*.86*(1.-disc*(1.-nm*.45)*(1.-big*.55)));
  }
  // three ranges of limestone towers, jungle on their backs, each paler than the one before it
  vec3 haze = dome(0.,nm)+aura(vec3(rd.x,.02,rd.z),nm)*.7;
  for(int i=0;i<3;i++){
    float k = float(i), x = az*(3.1+k*1.5)+k*5.3+.7, top = ridge(x,k), w = fwidth(el-top)*1.2, m = smoothstep(w,-w,el-top);
    float slope = (ridge(x+.03,k)-top)/.03, side = sign(uDisc.x-az+.0001);
    float rough_ = texture(tNoise, vec2(x*1.7, el*8.+k)).g, streak = texture(tNoise, vec2(el*2.2, x*2.6+k*.3)).a, tree = texture(tNoise, vec2(x*4.1, el*26.)).g;
    float lit = clamp(.42+slope*side*-1.6+(rough_-.5)*1.7+(tree-.5)*.6, .06, 1.), green = smoothstep(.40,.58, texture(tNoise, vec2(x*.9+k,el*6.)).r*.6+tree*.4-.10*clamp(abs(slope)*2.,0.,1.)+.06);
    vec3 rock = mix(vec3(.36,.335,.29)*(.55+.9*streak), vec3(.055,.105,.035)*(.6+.9*tree), green);
    vec3 c = rock*(BY(uKeyD,uKeyN)*lit*.75+BY(uSkyD,uSkyN)*.8);
    float veil = 1.-(1.-(.80-.22*k))*smoothstep(-.005,.085-.012*k,el);
    col = mix(col, mix(c, haze, veil), m);
  }
  return col;
}
#endif

void main(){
  vec2 uv = vUv;
  float d0 = texture(tDepth, uv).r;
  vec4 i0 = texture(tInfo, uv);
  vec3 wp = worldAt(uv, d0);
  vec3 rd = normalize(wp-uCam);
  float tS = d0>=1. ? 1e6 : length(wp-uCam);

  #ifdef CARD
    if(d0>=1.){ oCol = vec4(uPlain.rgb, 0.); return; }
    float edge = 0.;
    for(int i=0;i<8;i++){ float a = float(i)*.7853982; edge = max(edge, step(1., textureLod(tDepth, uv+vec2(cos(a),sin(a))*uPx*1.3, 0.).r)); }
    vec3 c = texture(tCol,uv).rgb*.92; oCol = vec4(mix(c, c*.10+vec3(.006,.004,.003), edge*.85), 1.); return;
  #else

  // ---- sea level against the scene, no water mesh needed
  float tW = 1e7; vec3 ws = vec3(0.); float lvl = uWaterY;
  if(rd.y<-.0005){
    tW = (uWaterY-uCam.y)/rd.y; ws = uCam+rd*tW;
    lvl = uWaterY + swell(ws.xz)*smoothstep(220.,60.,tW);
    tW = (lvl-uCam.y)/rd.y; ws = uCam+rd*tW;
  }
  bool wet = tW<tS && tW<1e6;
  vec3 gp = wet ? ws : wp;                       // the point this pixel shows
  float far = min(tS,tW);
  // near the camera the front runs outward over land and sea; past 400 m it is an angle that climbs over the
  // horizon and up the sky, so the two halves of the picture never change out of order
  #if LIGHT == 1
  const float nm = 0.;
  #elif LIGHT == 2
  const float nm = 1.;
  #else
  bool afar = far>1e5 || (wet && tW>380.);
  float climb = -uCam.y/400. + (uFront.x-400.)/900. - rd.y + (texture(tNoise, vec2(atan(rd.x,-rd.z)*.9, rd.y*2.)).g-.5)*.07*smoothstep(0.,.08,rd.y);
  float nm = afar ? mix(uFront.z,uFront.y, smoothstep(-.004,.004,climb)) : nightAt(gp.xz);
  #endif
  vec3 key = BY(uKeyD,uKeyN), sky = BY(uSkyD,uSkyN);

  // ---- the air of this pixel, from half size: where the neighbours do not agree, the one at the right distance
  vec4 air = texture(tAir, uv);
  if(abs(air.a-far)>.3+far*.03){
    float best = 1e9;
    for(int i=0;i<4;i++){ vec4 t = textureLod(tAir, (floor(uv/uAirPx-.5)+vec2(float(i&1),float(i>>1))+.5)*uAirPx, 0.); float e = abs(t.a-far); if(e<best){ best = e; air = t; } }
  }

  vec3 col; float straight = i0.b, glow = 0.;
  if(!wet){
    if(d0>=1.){
      #if SKY
        col = heaven(rd,nm);
      #else
        col = dome(max(rd.y,0.),nm);
      #endif
    } else {
      vec4 c0 = texture(tCol, uv); glow = c0.a;
      // what lies in a corner misses the light of the sky, not that of the sun; and corners are warm, light has been round them twice
      vec3 shut = pow(vec3(air.r), vec3(.88,1.,1.08));
      col = c0.rgb*mix(shut, vec3(1.), straight*.72);
    }
  } else {
    // ---- water
    // r: how far from dry land; g, where a map has it: water that stands still, as between reeds
    vec2 q = ws.xz, co = texture(tShore, (q-uShore.xy)/uShore.z+.5).rg; if(uShoreAt.z>.5 && max(abs(q.x-uShoreAt.x),abs(q.y-uShoreAt.y))>uShore.z*.5) co = vec2(1.,0.); float sd = co.r*uShore.w, still = co.g, t = uTime;
    vec4 a = texture(tSkin, vec3(q*.080+t*vec2(.0105,.0070), WATER)), b = texture(tSkin, vec3(mat2(.8,.6,-.6,.8)*q*.19+t*vec2(-.017,.012), WATER)), c = texture(tSkin, vec3(q*.027-t*vec2(.0035,.0052), WATER));
    float calm = mix(.40,1.,smoothstep(.5,7.,sd))*(1.-.75*still), n1 = texture(tNoise, q*.05+t*.008).r, n2 = texture(tNoise, q*.17-t*.012).g;
    vec2 tilt = ((a.rg-.5)*1.0+(b.rg-.5)*mat2(.8,.6,-.6,.8)*.8+(c.rg-.5)*1.2)*(.30+.55*uStorm)*calm/(1.+tW*.0035);
    vec3 nW = normalize(vec3(tilt.x,1.,tilt.y));
    float ndv = clamp(dot(nW,-rd),0.,1.);
    // what lies under it, bent by the ripples
    float vd0 = d0>=1. ? 30. : lvl-wp.y;
    vec2 ru = uv+tilt*vec2(1.,-1.)*uReach*.9*clamp(vd0,0.,2.2)/tW; float rz = texture(tDepth, ru).r; vec3 rp = worldAt(ru, rz);
    if(rz<1. && rp.y>lvl-.02){ ru = uv; rz = d0; rp = wp; }
    float vd = rz>=1. ? 30. : max(lvl-rp.y,0.), path = rz>=1. ? 40. : length(rp-ws);
    vec4 cu = texture(tCol, ru); float su = texture(tInfo, ru).b;
    vec3 bed = rz>=1. ? vec3(0.) : cu.rgb; glow = rz>=1. ? 0. : cu.a;
    // caustics: every ripple is a lens, and the net it throws on the bed runs along with it
    vec2 cq = rp.xz+uSun.xz/uSun.y*vd+tilt*1.5;
    float net = min(texture(tSkin, vec3(cq*.150+t*vec2(.013,.008), WATER)).a, texture(tSkin, vec3(mat2(.6,.8,-.8,.6)*cq*.197-t*vec2(.010,.014), WATER)).a);
    bed *= .84+net*BY(2.0,2.6)*su*smoothstep(.02,.45,vd)*exp(-vd*.30);
    // red goes first, then green; what is left is the colour of depth, and of the silt the rivers carry
    vec3 thru = exp(-vec3(.50,.150,.120)*(1.+.8*uStorm)*(path*.8+vd*.4));
    vec3 body = BY(mix(vec3(.022,.215,.205), vec3(.006,.085,.135), smoothstep(2.,16.,sd))*(key.g*.36+sky.g*.30), mix(vec3(.020,.105,.115), vec3(.006,.026,.046), smoothstep(1.,12.,sd))*(key.g*.5+sky.g*2.0));
    body *= .82+.36*(a.b*.6+b.b*.4);
    if(still>0.){ thru = mix(thru, exp(-vec3(3.2,2.7,4.2)*path), still); body = mix(body, vec3(.050,.058,.026)*(key.g*.30+sky.g*.6), still); }
    col = bed*thru+body*(1.-thru);
    // the mirror: the world drawn once more from under the water, shaken by the same ripples
    vec3 R = reflect(rd,nW); R.y = abs(R.y)+.004; R = normalize(R);
    vec3 mir = dome(R.y+.10*(1.-R.y),nm)+aura(R,nm)*.5;      // rough water looks higher up the sky than a pond
    #if SKY
      float ma = atan(R.x,-R.z)*4.6+6.0, mt = ridge(ma,1.); mir = mix(mir, mix(vec3(.05,.08,.04)*(key*.4+sky), dome(0.,nm), .55), smoothstep(.012,-.012,R.y-mt)*.8);
    #endif
    if(uMirror>0.){
      vec4 h = uMirVP*vec4(ws.x,uWaterY,ws.z,1.); vec2 mu = h.xy/h.w*.5+.5+tilt*vec2(.62,.95)*min(uReach*2.2/tW, vec2(.12));
      vec4 m = texture(tMirror, clamp(mu,vec2(.002),vec2(.998))); vec2 rim = smoothstep(vec2(0.),vec2(.04),mu)*smoothstep(vec2(1.),vec2(.96),mu);
      mir = mix(mir, m.rgb, clamp(1.+m.a,0.,1.)*rim.x*rim.y*uMirror);
    }
    float fr = .045+.955*pow(1.-ndv,5.); fr = min(fr*mix(1.6,.78,smoothstep(.5,.1,ndv)), .70);
    col = mix(col, mir, fr);
    // sparks of sun and moon on the ripples
    #if SKY
      vec3 L = mix(uSun, discDir(), .85);
    #else
      vec3 L = uSun;
    #endif
    vec2 fine = tilt*1.5+((texture(tSkin, vec3(q*.47+t*vec2(.03,.022), WATER)).rg-.5)*.5)*(1.-smoothstep(60.,260.,tW));
    float gl = max(dot(normalize(vec3(fine.x,1.,fine.y)), normalize(normalize(L)-rd)),0.), ga = .0016+.012*smoothstep(50.,300.,tW), gd = gl*gl*(ga-1.)+1.;
    col += key*min(ga/(gd*gd)*.0026/(ga*8.+.05), BY(4.,2.2))*mix(.12,1.,smoothstep(0.,7.,sd))*(.10+fr)*BY(1.,1.6);
    // foam: lace along the land, long rollers behind it, white crests in a storm, a ring round whatever stands in the sea
    float lace = texture(tSkin, vec3(q*.21+t*vec2(.006,-.004)+tilt*.3, WATER)).a*.75+texture(tSkin, vec3(q*.43-t*.007, WATER)).a*.55, froth = texture(tNoise, q*.9).g*.5+texture(tNoise, q*2.3).g*.5;
    float lap = .75+.35*sin(t*.9+n1*13.)+.4*uStorm, shore = smoothstep(lap+.7,lap-.5, sd+(n2-.5)*1.1);
    float roll = fract(sd*.17+t*(.045+.03*uStorm)+(n1-.5)*1.1), wave = smoothstep(.80,.97,roll)*smoothstep(1.,.985,roll)*smoothstep(8.5,2.5,sd)*smoothstep(.35,.6,n2+.15);
    float foam = shore*smoothstep(.12,.75,lace+froth*.55*shore)+wave*smoothstep(.2,.8,lace+.25)*.75+smoothstep(.66,.86,a.b*.55+b.b*.45)*uStorm*smoothstep(.2,.7,lace+.2)*smoothstep(2.,9.,sd)*.7;
    foam = clamp(max(foam, smoothstep(.20,.03,vd0)*.75*(.5+froth)), 0., 1.)*(.55+.5*froth)*(1.-still);
    col = mix(col, (key*.42*max(uSun.y,0.)+sky*.75)*vec3(.86,.89,.88), clamp(foam,0.,.92)*smoothstep(340.,120.,tW));
    glow *= dot(thru,vec3(.33)); straight = 1.;
    // the far sea melts into the sky
    float hz = smoothstep(110.,620.,length(ws.xz-uShoreAt.xy)); col = mix(col, dome(0.,nm)+aura(vec3(rd.x,.02,rd.z),nm)*.7, hz*hz*(3.-2.*hz));
  }

  // ---- only the chieftain keeps a line, fine and soft, so that he is never lost in the crowd
  float hero = step(.67,i0.a), line = 0.;
  {
    vec2 o0 = vec2(uPx.x,0.)*uInk*.8, o1 = vec2(0.,uPx.y)*uInk*.8;
    float s = step(.67,textureLod(tInfo,uv+o0,0.).a)+step(.67,textureLod(tInfo,uv-o0,0.).a)+step(.67,textureLod(tInfo,uv+o1,0.).a)+step(.67,textureLod(tInfo,uv-o1,0.).a);
    line = hero>.5 ? 1.-s*.25 : s*.25; line = smoothstep(.05,.6,line);
    if(wet) line *= smoothstep(2.6,.2, d0>=1. ? 30. : lvl-wp.y);
  }
  col = mix(col, col*.12+vec3(.004,.003,.002), line*.62*min(1.,uGrade.y));

  // ---- through the air to the eye
  float c = dot(rd,normalize(mix(uSun,discDir(),float(SKY)*.6))), phase = .35+1.5*pow(max(c*.5+.5,0.),6.);
  vec3 mist = dome(.05,nm)*BY(.96,1.15)+aura(vec3(rd.x,max(rd.y,.02),rd.z),nm)*.5;
  float clear = d0>=1. && !wet ? mix(1.,air.g,.55) : air.g;
  col = col*clear + mist*(1.-clear) + key*air.b*phase*BY(.34,.80)*(1.-glow*.5);
  #if LIGHT != 1
    col += texture(tHalo, uv).rgb*nm;
  #endif

  // ---- the wavefront itself burns: day catching fire and going out as night
  #if LIGHT == 0
  if(uFront.x>0. && uFront.x<420. && uFront.y!=uFront.z && !afar){
    float n = texture(tNoise, gp.xz*.021).r*.6 + texture(tNoise, gp.xz*.09).g*.4, lick = texture(tNoise, gp.xz*.16+vec2(uTime*.35,-uTime*.22)).g;
    float fd = uFront.x-(length(gp.xz-uFrontAt)+(n-.5)*7.);
    float thin = 1./(1.+max(uFront.x-60.,0.)*.03);         // far away a metre is less than a pixel
    float hot = exp(-fd*fd*3.5*thin*thin), wide = exp(-abs(fd)*.5*thin)*smoothstep(.25,.7,lick);
    col = mix(col, vec3(13.,4.6,.75), hot*.95);
    col += vec3(2.6,.52,.05)*wide*(.5+n);
    float sp = step(.985, hash21(floor(gp.xz*4.)+floor(uTime*14.)))*exp(-abs(fd)*.8);
    col += sp*vec3(10.,3.8,.8);
  }
  if(afar && uFront.y!=uFront.z) col = mix(col, vec3(10.,3.4,.5), exp(-climb*climb*26000.)*.9) + vec3(.8,.18,.02)*exp(-abs(climb)*34.)*.5;
  #endif

  if(uGrade.x+uGrade.y+uGrade.z<2.999){
    float up = d0>=1. && !wet ? 1. : 0.; vec3 g = uGrade*uGrade;
    col *= mix(mix(g.x, g.z, up), g.y, hero);
    // a figure against the light keeps a thin burning edge
    col += vec3(2.2,.72,.14)*line*(1.-uGrade.y)*uGrade.z;
  }
  col = mix(col, toLight(uFlashCol)*1.5, uFlash);
  oCol = vec4(max(col,0.), 1.);
  #endif
}
`

export const BLOOM_PRE = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx;
/** only what is brighter than sunlit ground spills over, and it begins softly; one wild pixel cannot flicker */
vec3 g(vec2 u){ vec3 c = max(texture(tIn,u).rgb, 0.); float l = max(c.r,max(c.g,c.b)), k = clamp(l-1.35, 0., 1.3); return c*max(k*k/2.6, l-2.)/max(l,1e-4)/(1.+l*.045); }
void main(){ vec2 e=uPx; o = vec4((g(vUv)*2.+g(vUv+e)+g(vUv-e)+g(vUv+vec2(e.x,-e.y))+g(vUv+vec2(-e.x,e.y)))/6.,1.); }
`
export const BLOOM_DOWN = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx;
void main(){ vec2 e=uPx; o = (texture(tIn,vUv)*4.+texture(tIn,vUv+e)+texture(tIn,vUv-e)+texture(tIn,vUv+vec2(e.x,-e.y))+texture(tIn,vUv+vec2(-e.x,e.y)))/8.; }
`
export const BLOOM_UP = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx; uniform float uK;
void main(){ vec2 e=uPx*.5;
  vec4 s = texture(tIn,vUv+vec2(-e.x*2.,0.))+texture(tIn,vUv+vec2(e.x*2.,0.))+texture(tIn,vUv+vec2(0.,e.y*2.))+texture(tIn,vUv+vec2(0.,-e.y*2.));
  s += 2.*(texture(tIn,vUv+e)+texture(tIn,vUv-e)+texture(tIn,vUv+vec2(e.x,-e.y))+texture(tIn,vUv+vec2(-e.x,e.y)));
  o = s/12.*uK; }
`
/** Light becomes picture: the glow is laid over, then everything goes through the curve of cinema film (ACES, fitted by S. Hill), which holds on to colour in the brightest places instead of clipping them. */
export const MERGE = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn, tBloom; uniform float uBloom, uVig, uLit; uniform vec2 uRes;
vec3 film(vec3 c){
  c = mat3(.59719,.07600,.02840, .35458,.90834,.13383, .04823,.01566,.83777)*c;
  c = (c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
  return clamp(mat3(1.60475,-.10208,-.00327, -.53108,1.10813,-.07276, -.07367,-.00605,1.07602)*c, 0., 1.);
}
void main(){
  vec4 raw = texture(tIn,vUv);
  vec3 c = max(raw.rgb,0.) + texture(tBloom,vUv).rgb*uBloom;
  vec2 q = (vUv-.5)*vec2(min(uRes.x/uRes.y,1.6)/1.6,1.);
  c *= 1.-uVig*smoothstep(.28,.82,length(q));
  c = film(c*uLit);
  c = mix(c*12.92, 1.055*pow(max(c,1e-5),vec3(1./2.4))-.055, step(.0031308,c));
  #ifdef CARD
    c = mix(raw.rgb, c, raw.a);
  #endif
  // half a step of noise, so that sky and fog show no bands
  c += (fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))))-.5)/255.;
  o = vec4(c, dot(c, vec3(.299,.587,.114)));
}
`
/** Smooths the stairs, and where the picture is being enlarged (uSharp) puts the bite back into its edges, never beyond what lies around them. */
export const FXAA = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx; uniform float uSharp;
void main(){
  vec4 m = texture(tIn,vUv);
  float nw=texture(tIn,vUv+uPx*vec2(-1.,-1.)).a, ne=texture(tIn,vUv+uPx*vec2(1.,-1.)).a, sw=texture(tIn,vUv+uPx*vec2(-1.,1.)).a, se=texture(tIn,vUv+uPx).a;
  float mn=min(m.a,min(min(nw,ne),min(sw,se))), mx=max(m.a,max(max(nw,ne),max(sw,se)));
  if(mx-mn<max(.03,mx*.07)){ o=vec4(m.rgb,1.); return; }
  vec2 dir=vec2(-((nw+ne)-(sw+se)), (nw+sw)-(ne+se));
  float red=max((nw+ne+sw+se)*.03125,.0078);
  float inv=1./(min(abs(dir.x),abs(dir.y))+red);
  dir=clamp(dir*inv,-6.,6.)*uPx;
  vec3 a=.5*(texture(tIn,vUv+dir*(1./3.-.5)).rgb+texture(tIn,vUv+dir*(2./3.-.5)).rgb);
  vec3 b=a*.5+.25*(texture(tIn,vUv-dir*.5).rgb+texture(tIn,vUv+dir*.5).rgb);
  float lb=dot(b,vec3(.299,.587,.114));
  o=vec4((lb<mn||lb>mx)?a:b,1.);
  if(uSharp>0.){
    vec3 n=texture(tIn,vUv+uPx*vec2(0.,-1.)).rgb, s=texture(tIn,vUv+uPx*vec2(0.,1.)).rgb, w=texture(tIn,vUv+uPx*vec2(-1.,0.)).rgb, e=texture(tIn,vUv+uPx*vec2(1.,0.)).rgb;
    vec3 lo=min(m.rgb,min(min(n,s),min(w,e))), hi=max(m.rgb,max(max(n,s),max(w,e)));
    o.rgb=clamp(o.rgb+(o.rgb-(n+s+w+e)*.25)*uSharp, lo, hi);
  }
}
`
