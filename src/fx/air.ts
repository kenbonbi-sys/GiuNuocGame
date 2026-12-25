/**
 * What the air is full of when nothing happens: blossom and dragonflies by day, fireflies and embers by
 * night, breath on the water, and from the third night on the storm Thủy Tinh sends ahead of himself.
 * Day or night is read from the burning front, so the title screen, which has no days, lives too.
 */
import * as THREE from 'three'
import type { GameState } from '../core/types.ts'
import { clamp } from '../core/math.ts'
import { U } from '../render/uber.ts'
import { paint } from './pool.ts'
import { COLD, pick, rnd, type Press } from './press.ts'

const DROPS = 460

const RAIN_VERT = /* glsl */ `
in vec4 aDrop;                   // where in the box, by lot
uniform vec4 uLook;              // middle of the box, amount of rain
uniform vec4 uWind;              // speed, -
uniform float uPix;
out vec2 vQ; out float vZ; flat out vec2 vK;
void main(){
  if(aDrop.w>uLook.w) GONE
  const vec3 B = vec3(66.,30.,56.);
  vec3 v = uWind.xyz*(.85+.3*fract(aDrop.w*37.)), p = aDrop.xyz*B+v*uTime;
  p = uLook.xyz+mod(p-uLook.xyz+B*.5, B)-B*.5;
  if(p.y<uWaterY-1.) GONE
  vec3 F = normalize(cameraPosition-p), Y = normalize(v), X = normalize(cross(Y,F));
  float d = distance(cameraPosition,p), len = .9+.9*fract(aDrop.w*91.);
  vec3 w = p+Y*position.y*len+X*position.x*max(.026, d*uPix*.95);
  vec4 vp = viewMatrix*vec4(w,1.); gl_Position = projectionMatrix*vp;
  vQ = position.xy; vZ = -vp.z; vK = vec2(nightAt(p.xz), fract(aDrop.w*53.));
}
`
const RAIN_FRAG = /* glsl */ `
in vec2 vQ; in float vZ; flat in vec2 vK;
void main(){
  // a drop drawn long by its own speed: barely there, and bright only where it catches light
  float w = 1.-pow(abs(vQ.y*.9+.1),1.6), a = clamp((w-abs(vQ.x))/max(fwidth(vQ.x),.001)+.5,0.,1.)*seen(vZ,.3);
  a *= mix(.26,.10+.16*vK.y,vK.x)*(1.-.6*abs(vQ.x));
  if(a<.01) discard;
  oCol = vec4(mix(vec3(.62,.72,.78), vec3(.55,.68,.82), vK.x)*a, a);
}
`

/** kinds of slow emission, each with its own running count */
const enum Run { Petal, Dragonfly, Firefly, Ember, Mist, Ring, Leaf, Runs }

export class Air {
  private owed = new Float32Array(Run.Runs)
  private birds = rnd(6, 16)
  private bolt = 5
  private rain: THREE.Mesh
  private uLook = new THREE.Vector4()
  private uWind = new THREE.Vector4(-10, -36, 4, 0)

  constructor(private p: Press) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), at = new Float32Array(DROPS * 4)
    g.index = q.index; g.setAttribute('position', q.attributes.position)
    for (let i = 0; i < DROPS; i++) { at[i * 4] = Math.random(); at[i * 4 + 1] = Math.random(); at[i * 4 + 2] = Math.random(); at[i * 4 + 3] = (i + 0.5) / DROPS }
    g.setAttribute('aDrop', new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = DROPS
    this.rain = new THREE.Mesh(g, paint(p.stage, { vert: RAIN_VERT, frag: RAIN_FRAG, uniforms: { uLook: { value: this.uLook }, uWind: { value: this.uWind } } }))
    this.rain.frustumCulled = false; this.rain.visible = false; this.rain.renderOrder = 8
    p.stage.fx.add(this.rain)
  }

  /** how many are due now at `rate` a second */
  private due(k: Run, rate: number, dt: number) {
    const v = Math.min(4, this.owed[k] + rate * dt * (0.35 + 0.65 * this.p.quality)), n = Math.floor(v)
    this.owed[k] = v - n
    return n
  }

  update(dt: number, s: GameState) {
    const p = this.p, { look } = p, storm = p.stage.storm.value, night = p.dark(look.x, look.z), calm = 1 - storm, wild = s.finale ? 1.5 : 1
    this.rain.visible = storm > 0.12
    // by the last night it comes down in sheets, leaning on the wind
    this.uWind.x = -8 - 14 * storm * wild; this.uWind.y = -34 - 6 * storm
    this.uLook.set(look.x, U.uWaterY.value + (s.finale ? 13 : 11), look.z, clamp((storm - 0.1) * 1.15) * (0.4 + 0.6 * p.quality))
    if (dt <= 0) return

    const spot = (far = look.r) => { const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * far; X = look.x + Math.cos(a) * r; Z = look.z + Math.sin(a) * r }
    const day = 1 - night
    for (let i = this.due(Run.Petal, 5.5 * day * calm, dt); i > 0; i--) {
      spot(); const leaf = Math.random() < 0.3
      p.sp.stamp('xa', leaf ? 'la' : 'canh', leaf ? 'la' : pick(['hoa', 'canhTrang', 'hoa'] as const)).at(X - 5, p.top(X, Z) + rnd(4, 9), Z).vel(rnd(1, 2.3), rnd(-1.25, -0.75), rnd(-0.2, 0.5)).sway(1.1).tumble(rnd(-2.6, 2.6)).size(rnd(0.15, 0.25)).life(rnd(5, 7.5), -0.86).put()
    }
    for (let i = this.due(Run.Dragonfly, 0.7 * day * calm, dt); i > 0; i--) {
      spot(); if (p.ground(X, Z) < -1) continue
      p.sp.stamp('xa', 'chuon', 'chuon').at(X, p.top(X, Z) + rnd(1.2, 2.8), Z).swirl(rnd(0, 6), rnd(1.4, 3), rnd(-0.15, 0.2), rnd(0.7, 1.3) * (Math.random() < 0.5 ? -1 : 1), rnd(-0.05, 0.12)).sway(0.5).bird(52).size(rnd(0.34, 0.46)).life(rnd(6, 9), -0.92).put()
    }
    for (let i = this.due(Run.Firefly, 8 * night * calm * calm, dt); i > 0; i--) {
      spot(); if (p.wet(X, Z)) continue
      p.sp.stamp('xa', 'cham', 'dom').at(X, p.top(X, Z) + rnd(0.5, 2.6), Z).swirl(rnd(0, 6), rnd(0.4, 1.5), 0.05, rnd(0.5, 1.5) * (Math.random() < 0.5 ? -1 : 1), rnd(-0.02, 0.16)).sway(0.7).size(rnd(0.08, 0.135)).life(rnd(4.2, 7), -0.8).put()
    }
    const lamps = p.stage.lamps
    if (lamps.length) for (let i = this.due(Run.Ember, Math.min(7, lamps.length * 0.7) * night, dt); i > 0; i--) {
      const l = pick(lamps); if (!p.sees(l.x, l.z) || l.power <= 0) continue
      p.sp.stamp('xa', 'tan', 'tan').at(l.x + rnd(-0.3, 0.3), l.y + 0.2, l.z + rnd(-0.3, 0.3)).vel(rnd(0, 0.7) - storm * 3, rnd(0.9, 2.1), rnd(-0.3, 0.3)).sway(0.45).roll(rnd(0, 6), rnd(-3, 3)).size(0.04, rnd(0.06, 0.12)).life(rnd(1.5, 2.8), -0.5).put()
    }
    for (let i = this.due(Run.Mist, 1.5 * (0.35 + 0.65 * night), dt); i > 0; i--) {
      spot(); if (!p.wet(X, Z)) continue
      p.sp.stamp('nen', pick(['bui', 'khoiB'] as const), 'suong').at(X, U.uWaterY.value + 0.5, Z).vel(rnd(0.3, 0.9) - storm * 2, 0.05, 0).size(1.2, rnd(2, 3.4)).wide((Math.random() < 0.5 ? 1 : -1) * 1.7).life(rnd(5, 8), 0.45).put()
    }
    this.flock(dt, day, calm)
    if (storm > 0.14) this.storm(dt, storm, wild, s)
  }

  /** now and then a thin line of egrets, very high, going home */
  private flock(dt: number, day: number, calm: number) {
    if (day < 0.5 || calm < 0.7 || (this.birds -= dt) > 0) return
    this.birds = rnd(26, 48)
    const p = this.p, { look } = p, n = 3 + ((Math.random() * 3) | 0), vx = -4.6, vz = rnd(-0.9, 0.3), y = p.ground(0, 0) + rnd(9, 13), z0 = look.z + rnd(-14, 6)
    for (let i = 0; i < n; i++) p.sp.stamp('xa', 'co', 'co').at(look.x + 34 + i * 1.7, y + rnd(-0.3, 0.3), z0 + i * 1.15).vel(vx, 0, vz).sway(0.35).bird(6.5).size(0.85).life(15, -0.97).put()
  }

  private storm(dt: number, storm: number, wild: number, s: GameState) {
    const p = this.p, { look } = p
    for (let i = this.due(Run.Ring, 46 * (storm - 0.1), dt); i > 0; i--) {
      const a = rnd(0, 6.28), r = Math.sqrt(Math.random()) * look.r, x = look.x + Math.cos(a) * r, z = look.z + Math.sin(a) * r, y = p.top(x, z)
      if (p.wet(x, z)) p.sp.stamp('nen', 'vongNuoc', 'net').at(x, y + 0.05, z).flat().size(0.1, rnd(0.4, 0.75)).life(0.5, 0.35).put()
      else p.sp.stamp('nen', 'toe', 'bot').at(x, y, z).foot(0.8).size(0.1, 0.24).life(0.18, 0.5).put()
    }
    for (let i = this.due(Run.Leaf, 3.2 * (storm - 0.3) * wild, dt); i > 0; i--) p.sp.stamp('xa', 'la', 'la').at(look.x + rnd(6, 30), p.ground(0, 0) + rnd(1, 9), look.z + rnd(-16, 16)).vel(-rnd(13, 20), rnd(-2, 1), rnd(-1, 3)).sway(1.4).tumble(rnd(-12, 12)).size(rnd(0.18, 0.3)).life(rnd(1.8, 2.8), -0.8).put()
    if (storm < 0.34 || (this.bolt -= dt) > 0) return
    this.bolt = rnd(5, 12) / (0.4 + storm * wild * 1.5)
    this.strike(s.finale ? 1 : 0)
  }

  /** far lightning: the sky opens twice; where the sea is in the picture the stroke itself is seen */
  private strike(finale: 0 | 1) {
    const p = this.p, { look } = p, k = finale ? 1 : 0.7
    p.flash(0.26 * k, [0.74, 0.95, 0.9], 0.1); p.flash(0.17 * k, [0.74, 0.95, 0.9], 0.22, 0.13)
    const x = finale ? rnd(-62, 62) : look.x + rnd(-24, 24), z = finale ? rnd(-85, -45) : look.z - rnd(17, 27)
    if (p.ground(x, z) > U.uWaterY.value - 0.2) return
    const y = U.uWaterY.value, size = finale ? rnd(13, 21) : rnd(6, 8)
    p.sp.stamp('sang', 'chop', 'bac').at(x, y - 0.3, z).foot(0.98).wide(Math.random() < 0.5 ? 0.8 : -0.8).size(size * 0.92, size).life(0.34, 0.25).put()
    if (finale) return
    p.splash(x, y, z, 2.4, 0.03); p.glow(x, y + 3, z, 16, 2, 0.3, COLD)
    p.gr.put('gon', x, y, z, { ink: 'net', r0: 0.5, r1: 7, life: 1.2, p: [4] })
  }

  clear() { this.owed.fill(0); this.bolt = 5 }
}
let X = 0, Z = 0
