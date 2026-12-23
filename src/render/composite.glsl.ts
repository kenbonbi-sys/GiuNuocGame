import { GLSL_SHARED } from './uber.ts'

export const FULL_VERT = /* glsl */ `
out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`

/** World-space helpers shared by the composite and by effects that need the sea. */
export const GLSL_WATER = /* glsl */ `
uniform float uWaterY, uStorm;
float swell(vec2 p){
  float a = texture(tNoise, p*.018 + vec2(uTime*.010, uTime*.006)).r;
  float b = texture(tNoise, p*.05 - vec2(uTime*.020, 0.)).r;
  return (a-.5)*(.34+.7*uStorm) + (b-.5)*(.14+.35*uStorm);
}
`

/**
 * LIGHT as in uber.ts. SKY 0 where the camera looks down and nothing above the horizon can be in the picture.
 * CARD is for portraits of single models: no sea, no sky, the ink a hair off the colour.
 */
export const COMPOSITE = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 oCol;
uniform sampler2D tCol, tInfo, tDepth, tShore;
uniform mat4 uInvVP;
uniform vec3 uCam, uSun;
uniform vec2 uPx;
uniform float uInk;
uniform vec3 uFlashCol; uniform float uFlash;
uniform float uDusk;
uniform vec4 uPlain;
uniform vec3 uGrade;   // how much light on the land, on the hero, in the sky; 1 = as it is
${GLSL_SHARED}
${GLSL_WATER}

vec3 worldAt(vec2 uv, float d){ vec4 h = uInvVP*vec4(uv*2.-1., d*2.-1., 1.); return h.xyz/h.w; }

float stroke(float d, float w, float aa){ return 1.-smoothstep(w-aa, w+aa, abs(d)); }

/** Water the way Đông Hồ carvers cut it: clusters of three parallel wavy strokes. */
float waveCut(vec2 p, float t, float thick){
  float row = floor(p.y), fy = fract(p.y), h = hash21(vec2(row, 7.));
  float wav = .13*sin(p.x*1.25 + h*40. + t*.7) + .05*sin(p.x*2.9 - t + h*9.);
  float seg = p.x*.115 + h*7. + t*.018*(h>.5?1.:-1.);
  float cell = floor(seg), fs = fract(seg), hc = hash21(vec2(cell, row));
  float len = .35 + .5*hc;
  float on = smoothstep(.02,.10,fs)*(1.-smoothstep(len-.10,len,fs))*step(.16,hc);
  float aa = fwidth(p.y)*1.1;
  float l = 0.;
  for(int k=0;k<3;k++){
    float fk = float(k);
    float shift = .06*fk;                             // the inner strokes start later: a cut comb
    float o2 = smoothstep(.02+shift,.10+shift,fs)*(1.-smoothstep(len-.10-shift,len-shift,fs));
    l = max(l, stroke(fy-.28-fk*.19-wav, thick*(.6+.4*o2), aa)*o2);
  }
  return l*on;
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
uniform vec3 uDisc;   // azimuth, elevation, radius of the sun or moon
vec3 sky(vec3 rd, float nm){
  float az = atan(rd.x, -rd.z), el = rd.y;
  vec3 dayC = mix(vec3(.965,.895,.75), vec3(.955,.80,.60), clamp(el*1.7,0.,1.));
  // brushed powder in the empty paper
  dayC *= .975+.05*texture(tNoise, vec2(az*.35, el*3.2)).a;
  vec3 nightC = mix(vec3(.150,.050,.034), vec3(.034,.015,.013), smoothstep(0.,.45,el));
  vec2 sp = vec2((az-uDisc.x)*cos(el), el-uDisc.y);
  float sr = length(sp), aa = fwidth(sr)*1.2;
  float disc = smoothstep(uDisc.z+aa, uDisc.z-aa, sr);
  float ringD = smoothstep(aa*1.6,0.,abs(sr-uDisc.z*1.16));
  dayC = mix(dayC, vec3(.86,.29,.17), disc); dayC = mix(dayC, vec3(.86,.29,.17), ringD*.55);
  // moon of broken eggshell
  vec2 q = sp/uDisc.z*4.6; vec2 c = floor(q), f = fract(q); float d1=9., d2=9.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y); vec2 r=o+vec2(hash21(c+o),hash21(c+o+9.1))-f; float d=dot(r,r); if(d<d1){d2=d1;d1=d;} else if(d<d2) d2=d; }
  float seam = smoothstep(.03,.11,sqrt(d2)-sqrt(d1));
  nightC = mix(nightC, vec3(1.02,.95,.78)*mix(.34,1.,seam), disc);
  nightC += vec3(.85,.55,.22)*ringD*.6 + vec3(.30,.13,.05)*exp(-max(sr-uDisc.z,0.)*7.)*(1.-disc);
  // gold dust stars
  vec2 g = vec2(az,el)*46.; vec2 gc = floor(g); float gh = hash21(gc);
  float star = step(.90,gh)*smoothstep(.10+.14*fract(gh*57.),.04, length(fract(g)-.5-(vec2(fract(gh*13.),fract(gh*31.))-.5)*.6));
  nightC += star*vec3(1.,.72,.34)*(.45+.55*sin(uTime*.9+gh*200.))*(1.-disc)*smoothstep(.02,.12,el);
  // three sheets of cut paper mountains, mist at their feet
  for(int i=0;i<3;i++){
    float k = float(i), x = az*(3.1+k*1.5)+k*5.3+.7;
    float jag = (texture(tNoise, vec2(x*.32,.6+k*.1)).g-.5)*.016;
    float top = .010 + karst(x, 4.+k*11.)*(.205-.052*k) + jag;
    float w = fwidth(el-top)*1.3;
    float m = smoothstep(w,-w, el-top);
    float mist = smoothstep(.0,.075-.012*k, el);
    vec3 cD = mix(vec3(.80,.80,.68), vec3(.36,.56,.53), k*.5);
    vec3 cN = mix(vec3(.20,.075,.045), vec3(.050,.040,.036), k*.5);
    // slashes of shade down one flank, the way a block cutter models rock
    float sl = step(.62, texture(tNoise, vec2(x*1.9+el*2.2, el*1.5+k*.3)).g)*smoothstep(.0,.05,top-el);
    cD *= 1.-.13*sl; cN += vec3(.10,.055,.02)*sl;
    float ln = smoothstep(w*2.4,0.,abs(el-top));
    dayC = mix(dayC, mix(vec3(.945,.88,.74), cD, mist), m); dayC = mix(dayC, dayC*.82, ln*.6*mist);
    nightC = mix(nightC, mix(vec3(.13,.045,.031), cN, mist), m); nightC = mix(nightC, vec3(.98,.70,.31), ln*(.14+.12*k)*mist);
  }
  return BY(dayC, nightC);
}
#endif

void main(){
  vec2 uv = vUv;
  float d0 = texture(tDepth, uv).r;
  vec4 i0 = texture(tInfo, uv);
  vec3 wp = worldAt(uv, d0);
  vec3 rd = normalize(wp-uCam);
  float tS = d0>=1. ? 1e6 : length(wp-uCam);

  // ---- sea level against the scene, no water mesh needed
  float tW = 1e7; vec3 ws = vec3(0.); float lvl = uWaterY;
  if(rd.y<-.0005){
    tW = (uWaterY-uCam.y)/rd.y; ws = uCam+rd*tW;
    lvl = uWaterY + swell(ws.xz)*smoothstep(220.,60.,tW);
    tW = (lvl-uCam.y)/rd.y; ws = uCam+rd*tW;
  }
  #ifdef CARD
  const bool wet = false;
  #else
  bool wet = tW<tS && tW<1e6;
  #endif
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

  // ---- ink: depth, normal and region breaks, with a line that swells like a carved one
  float hand = texture(tNoise, gp.xz*.11 + gp.y*.17).g;
  float t = uInk*(.62+.85*hand);
  vec2 wob = (vec2(texture(tNoise, gp.xz*.21).r, texture(tNoise, gp.zx*.21+.37).r)-.5)*uPx*uInk*2.2;
  vec2 eU = uv+wob;
  float dc = texture(tDepth, eU).r; vec4 ic = texture(tInfo, eU);
  float outline=0., inner=0., wEdge=0., lineW=ic.a;
  float yc = worldAt(eU,dc).y;
  // depth alone tells where one thing ends before another. All the rest is only asked for along such an edge, on the
  // hero, and where the land meets the sea: a small part of the picture
  vec2 o0 = vec2(uPx.x,0.)*t, o1 = vec2(0.,uPx.y)*t, o2 = uPx*t*.707, o3 = vec2(o2.x,-o2.y);
  vec4 dA = vec4(textureLod(tDepth,eU+o0,0.).r, textureLod(tDepth,eU+o1,0.).r, textureLod(tDepth,eU+o2,0.).r, textureLod(tDepth,eU+o3,0.).r);
  vec4 dB = vec4(textureLod(tDepth,eU-o0,0.).r, textureLod(tDepth,eU-o1,0.).r, textureLod(tDepth,eU-o2,0.).r, textureLod(tDepth,eU-o3,0.).r);
  vec4 laps = smoothstep(vec4(.006),vec4(.014), abs(dA+dB-2.*dc)/(1.-min(vec4(dc),min(dA,dB))+1e-6));
  outline = max(max(laps.x,laps.y),max(laps.z,laps.w));
  #ifdef CARD
  const bool asked = true;
  #else
  bool asked = outline>0. || ic.a>.66;
  #endif
  if(asked){
    for(int i=0;i<4;i++){
      vec2 o = i==0?o0: i==1?o1: i==2?o2: o3;
      vec4 ia = textureLod(tInfo,eU+o,0.), ib = textureLod(tInfo,eU-o,0.);
      vec2 nd = abs(ia.rg-ic.rg)+abs(ib.rg-ic.rg);
      inner = max(inner, smoothstep(.30,.58,nd.x+nd.y));
      inner = max(inner, step(.0025,abs(ia.b-ic.b)+abs(ib.b-ic.b)));
      lineW = max(lineW, max(ia.a, ib.a));
    }
  }
  if(asked || abs(yc-lvl)<2.){
    // a white line where land dips into water, not round a treetop that happens to stand before the sea
    float y0 = dc>=1. ? -99. : yc; bool w0 = y0<lvl;
    for(int i=0;i<2;i++){
      vec2 o = i==0?o0:o1; float da = i==0?dA.x:dA.y, db = i==0?dB.x:dB.y;
      float ya = da>=1. ? -99. : worldAt(eU+o,da).y, yb = db>=1. ? -99. : worldAt(eU-o,db).y;
      bool wa = ya<lvl, wb = yb<lvl;
      if((wa!=w0 || wb!=w0) && max(y0,max(ya,yb))<lvl+.7) wEdge = 1.;
    }
  }
  // only the hero is drawn with a pen; pictures on the cards are too. Everything else is cut paper: an edge of its own colour
  #ifdef CARD
  const float who = 2.;
  #else
  float who = floor(lineW/.34+.02);
  #endif
  float hero = step(1.5,who), foe = step(.5,who)*(1.-hero);
  lineW = clamp((lineW-floor(lineW/.34+.02)*.34)/.32, 0., 1.);
  float edge = outline*lineW;
  float ink = max(outline, inner*.82)*lineW*hero;

  // ---- colour plate, on the cards printed a hair off the key block
  #ifdef CARD
  vec2 mis = uPx*vec2(1.5,-1.1)*uInk*(1.-nm);
  vec4 c0 = texture(tCol, uv+mis);
  if(texture(tDepth,uv+mis).r>=1. && d0<1.) c0 = texture(tCol,uv);
  #else
  vec4 c0 = texture(tCol, uv);
  #endif
  vec3 col = c0.rgb; float glow = c0.a;

  #ifdef CARD
  if(d0>=1.){ col = uPlain.rgb; ink=0.; glow=0.; }
  #elif SKY
  if(d0>=1. && !wet){ col = sky(rd,nm); ink=0.; glow=0.; }
  #endif

  // ---- water
  float foam = 0.;
  if(wet){
    float vd = d0>=1. ? 30. : lvl-wp.y;
    vec2 q = ws.xz;
    float sd = texture(tShore, q/160.+.5).r*20.;
    float n1 = texture(tNoise, q*.05+uTime*.008).r, n2 = texture(tNoise, q*.17-uTime*.012).g;
    float a = mix(.46,.985, smoothstep(.1,3.2,vd));
    float band = sd + (n1-.5)*5.;
    float aa = fwidth(band)*1.2;
    // day: four flat indigos
    vec3 wD = vec3(.74,.84,.72);
    wD = mix(wD, vec3(.53,.74,.68), smoothstep(1.6-aa,1.6+aa,band));
    wD = mix(wD, vec3(.36,.60,.61), smoothstep(5.5-aa,5.5+aa,band));
    wD = mix(wD, vec3(.26,.48,.54), smoothstep(12.-aa,12.+aa,band));
    // night: black lacquer, a breath of jade in the shallows, moon on the polish
    vec3 wN = mix(vec3(.070,.150,.140), vec3(.022,.040,.042), smoothstep(0.,9.,band));
    wN = mix(wN, vec3(.016,.012,.014), smoothstep(8.,24.,band));
    vec3 nW = normalize(vec3((n1-.5)*.5+(n2-.5)*.35, 1., (n2-.5)*.5));
    vec3 rf = reflect(rd,nW);
    float sheen = pow(max(dot(rf, normalize(uSun*vec3(1.,.8,1.))),0.), 26.);
    wN += sheen*vec3(.80,.62,.36)*.55;
    // contour strokes that walk toward the shore
    float ph = sd*.72 + uTime*(.22+.3*uStorm) + (n1-.5)*2.4;
    float cw = stroke(fract(ph)-.5, .055+.03*uStorm, fwidth(ph)*1.1)*step(.30,n2+.25*uStorm)*smoothstep(6.5,2.,sd)*smoothstep(.25,.8,sd);
    // open water strokes
    vec2 wq = q*vec2(.62,.50); wq.y += .25*sin(q.x*.13);
    float cut = waveCut(wq, uTime*(1.+uStorm), .036+.02*uStorm)*smoothstep(3.2,6.5,sd)*smoothstep(170.,70.,tW);
    float lines = max(cw,cut);
    vec3 lineD = vec3(.93,.92,.80);
    float rubW = smoothstep(.25,.6,n2);
    vec3 lineN = mix(vec3(.50,.32,.12), vec3(1.10,.82,.40), rubW);
    vec3 wcol = BY(mix(wD,lineD,lines*.72), mix(wN,lineN,lines*(.55+.45*rubW)));
    // eggshell foam hugging the land, and a waterline round everything standing in the sea
    float lap2 = .34+.22*sin(uTime*1.1+n1*14.)+.3*uStorm*n2;
    foam = smoothstep(lap2,lap2-.10,sd+(n2-.5)*.5);
    foam = max(foam, smoothstep(.16,.02,vd)*step(vd,.16));
    vec3 foamC = BY(vec3(.97,.95,.86), vec3(.90,.86,.74)*(.72+.28*step(.40,texture(tNoise,q*1.3).b)));
    col = mix(col, wcol, a);
    col = mix(col, foamC, foam*.92);
    glow *= 1.-a*.7;
    ink *= mix(1., .12, smoothstep(.2,2.6,vd));
    ink = max(ink, 0.);
  }
  // haze to the paper edge
  if(wet){ float hz = smoothstep(90.,520.,length(ws.xz)); hz *= hz*(3.-2.*hz); col = mix(col, BY(vec3(.945,.88,.74), vec3(.13,.045,.031)), hz); ink*=1.-hz; }

  // ---- medium
  vec2 pq = gp.xz + gp.y*.35;
  // giấy điệp: brushed shell powder, dry-ink flecks
  #if LIGHT != 2
  float brush = texture(tNoise, pq*vec2(.05,.42)).a;
  float fleck = texture(tNoise, pq*.9).b;
  float dry = texture(tNoise, pq*.33).g;
  vec3 paperC = vec3(.965,.905,.775);
  vec3 dayOut = col*(.985+.08*brush);
  dayOut = mix(dayOut, paperC, step(.955,fleck)*.42*smoothstep(.45,.62,dry));
  dayOut += step(.990,fleck)*.10;
  vec3 inkC = vec3(.125,.098,.082);
  float inkDay = ink*smoothstep(.10,.30,dry+.12);
  dayOut = mix(dayOut, dayOut*vec3(.74,.66,.62), edge*(1.-hero)*(wet?.25:.62));
  dayOut = mix(dayOut, inkC, inkDay*.94);
  if(wEdge>0. && far<1e5) dayOut = mix(dayOut, wet?vec3(.97,.95,.86):dayOut*.86, .8);
  #endif
  // lacquer: gold leaf lines rubbed back until they break
  #if LIGHT != 1
  float rub = texture(tNoise, pq*.27).g*.65 + texture(tNoise, pq*.07).r*.45;
  vec3 gold = mix(vec3(.55,.31,.10), vec3(1.12,.83,.40), smoothstep(.36,.68,rub));
  float inkN = mix(outline*(.20+.50*foe), max(outline*.95, inner*.55), hero)*lineW*smoothstep(.27,.42,rub);
  if(wet) inkN *= mix(1.,.15, smoothstep(.2,2.6, d0>=1.?30.:lvl-wp.y));
  if(d0>=1.) inkN = 0.;
  vec3 nightOut = col;
  float under = texture(tNoise, pq*.016).r;
  nightOut += (smoothstep(.55,.8,under)*vec3(.055,.012,.004) + smoothstep(.62,.9,rub)*vec3(.018,.007,.002))*(wet?.4:1.);
  nightOut = mix(nightOut, gold, inkN*.88);
  if(wEdge>0. && far<1e5) nightOut = mix(nightOut, vec3(.92,.86,.70), .45);
  #endif
  #if LIGHT == 1
  vec3 outC = dayOut;
  #elif LIGHT == 2
  vec3 outC = nightOut;
  #else
  vec3 outC = mix(dayOut, nightOut, nm);
  #endif
  outC *= 1.+glow*mix(.25,1.5,nm);

  // ---- the wavefront itself burns: paper turning to lacquer
  #if LIGHT == 0
  if(uFront.x>0. && uFront.x<420. && uFront.y!=uFront.z && !afar){
    float n = texture(tNoise, gp.xz*.021).r*.6 + texture(tNoise, gp.xz*.09).g*.4;
    float fd = uFront.x-(length(gp.xz)+(n-.5)*7.);
    float thin = 1./(1.+max(uFront.x-60.,0.)*.03);         // far away a metre is less than a pixel
    float hot = exp(-fd*fd*3.5*thin*thin), wide = exp(-abs(fd)*.55*thin);
    outC = mix(outC, vec3(2.6,1.5,.50), hot*.95);
    outC += vec3(1.,.42,.10)*wide*.30*(.5+n);
    float sp = step(.985, hash21(floor(gp.xz*4.)+floor(uTime*14.)))*exp(-abs(fd)*.8);
    outC += sp*vec3(2.4,1.5,.6);
  }
  #ifndef CARD
  if(afar && uFront.y!=uFront.z) outC = mix(outC, vec3(2.4,1.35,.45), exp(-climb*climb*26000.)*.9) + vec3(.8,.32,.08)*exp(-abs(climb)*34.)*.4;
  #endif
  #endif
  // dusk and dawn wash
  outC = mix(outC, outC*vec3(1.08,.80,.62)+vec3(.045,.008,.0), uDusk*(1.-nm));
  if(uGrade.x+uGrade.y+uGrade.z<2.999){
    float own = step(.66, i0.a), up = d0>=1. && !wet ? 1. : 0.;
    outC *= mix(mix(uGrade.x, uGrade.z, up), uGrade.y, own);
    // a figure against the light keeps a thin burning edge
    outC += vec3(1.05,.52,.20)*outline*hero*(1.-uGrade.y)*uGrade.z*.75;
  }
  outC = mix(outC, uFlashCol, uFlash);
  oCol = vec4(outC, 1.);
}
`

export const BLOOM_PRE = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx;
vec3 g(vec2 u){ vec3 c = min(texture(tIn,u).rgb, vec3(6.)); return max(c-1.02,0.); }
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
export const MERGE = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn, tBloom; uniform float uBloom, uVig; uniform vec2 uRes;
void main(){
  vec3 c = texture(tIn,vUv).rgb + texture(tBloom,vUv).rgb*uBloom;
  // soft shoulder so gold stays gold instead of clipping to white
  vec3 x = max(c-.82,0.); c = min(c,.82) + .18*(1.-exp(-x*2.6));
  vec2 q = (vUv-.5)*vec2(min(uRes.x/uRes.y,1.6)/1.6,1.);
  c *= 1.-uVig*smoothstep(.28,.82,length(q));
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
