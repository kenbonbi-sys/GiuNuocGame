/**
 * The hours of the day: the moment one turns into the next, and what the air is full of in between. Petals and birds in the
 * morning, embers over the field at dusk, fireflies at night wherever the dead are not, cold breath where they are, and rain
 * when the stage says there is a storm.
 */
import * as THREE from 'three'
import type { EvOf, World } from '../core/types.ts'
import { U } from '../../render/uber.ts'
import { paint } from '../../fx/pool.ts'
import { COLD, TAU, WARM, clamp, pick, rnd, type LoaPress } from './press.ts'
import { GOLD, GRAVE } from './war.ts'
import { flock } from './home.ts'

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
  float w = 1.-pow(abs(vQ.y*.9+.1),1.6), a = clamp((w-abs(vQ.x))/max(fwidth(vQ.x),.001)+.5,0.,1.)*seen(vZ,.3);
  a *= mix(.26,.10+.16*vK.y,vK.x)*(1.-.6*abs(vQ.x));
  if(a<.01) discard;
  oCol = vec4(mix(vec3(.62,.72,.78), vec3(.55,.68,.82), vK.x)*a, a);
}
`

/** The day turns. The light itself is the business of the view; here is what flies up at that moment. */
export function turn(p: LoaPress, e: EvOf<'pha'>) {
  const y = p.ground(0, 0), { look } = p, s = p.sp
  switch (e.phase) {
    case 'sang':
      flock(p, look.x, p.top(look.x, look.z) + 3, look.z, 8, 1, 4.6, 4)
      for (let i = p.n(22); i > 0; i--) { const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * look.r, x = look.x + Math.cos(a) * r, z = look.z + Math.sin(a) * r; s.stamp('xa', 'canh', pick(['hoa', 'canhTrang'] as const)).at(x, p.top(x, z) + rnd(1, 7), z).vel(rnd(0.6, 2), rnd(-0.8, 0.2), rnd(-0.2, 0.4)).sway(1).tumble(rnd(-3, 3)).size(rnd(0.15, 0.26)).life(rnd(4, 6), -0.85).put() }
      break
    case 'giac':
      // the drum of the watch: come in behind the wall
      for (let i = 0; i < 2; i++) p.mark('vong', 0, y, 0, { ink: 'mau', r0: 2, r1: 15 + i * 9, life: 1.4, after: i * 0.26, p: [0.08, 0, 0] })
      p.jolt(0.12)
      break
    case 'chieu':
      p.flash(0.12, [1, 0.7, 0.4], 0.8)
      for (let i = p.n(26); i > 0; i--) { const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * look.r, x = look.x + Math.cos(a) * r, z = look.z + Math.sin(a) * r; s.stamp('xa', 'tan', 'tan').at(x, p.top(x, z) + rnd(0, 1), z).vel(rnd(0.2, 1), rnd(0.8, 2.2), rnd(-0.2, 0.2)).sway(0.7).roll(rnd(0, 6), rnd(-2, 2)).size(0.05, rnd(0.07, 0.14)).life(rnd(2.6, 5), -0.5).after(rnd(0, 1.2)).put() }
      break
    case 'dem':
      // the cold comes in from the edge of the dark
      p.flash(0.1, [0.5, 0.85, 0.85], 0.9)
      for (let i = p.n(44); i > 0; i--) { const a = rnd(0, TAU), r = look.r * rnd(0.55, 1.05), x = look.x + Math.cos(a) * r, z = look.z + Math.sin(a) * r; p.air.put('ma', x, p.top(x, z) + 0.6, z, -Math.cos(a) * 1.8, 0.05, -Math.sin(a) * 1.8, 1.6, rnd(3, 4.6), rnd(4, 6.5), rnd(0, 0.8), 0.35, 0.02, 0, 0.7, 1.6) }
      break
    case 'rangDong':
      // light runs out from the fire over the whole land
      p.flash(0.28, [1, 0.9, 0.66], 0.9); p.jolt(0.2); p.glow(0, y + 4, 0, 26, 1.8, 2, WARM)
      p.mark('mat', 0, y, 0, { ink: 'son', r0: 1, r1: 12, life: 2, turn: 0.18, p: [0.085] }); p.mark('bang', 0, y, 0, { ink: 'vang', r0: 2, r1: 30, life: 2.6, after: 0.1, turn: -0.2, p: [4, 6, 0.3] })
      for (let i = 0; i < 3; i++) p.veil.put('vanh', 0, y + 0.6, 0, 0, GOLD, 0.9 - i * 0.2, 2, [44 - i * 9, 2.4, 3, 0.04], 0, 0, i * 0.16)
      flock(p, 0, y + 2, 0, 12, 1.5, 6.2, 5.6); flock(p, look.x, p.top(look.x, look.z) + 3, look.z, 7, 1, 5, 5, 0.5)
      break
    case 'thua':
      p.flash(0.4, [0.55, 0.85, 0.85], 0.9); p.jolt(0.9); p.glow(0, y + 3, 0, 20, 1.8, 2.4, COLD)
      for (const [r0, r1, at] of [[34, 3, 0], [28, 2, 0.25], [22, 1, 0.5]] as const) p.mark('vong', 0, y, 0, { ink: 'ngoc', r0, r1, life: 1.4, after: at, p: [0.2, 0, 0] })
      p.smoke(16, 'khoiDen', 0, y + 1.4, 0, 3, 4, 2.2, 3.4, 0.6); p.veil.put('cot', 0, y, 0, 0, GRAVE, 0.7, 3, [3, 12, 0.4, 1.4], 2, 0, 0.6); p.breath(14, 0, y, 0, 8, 2.8, 5, 0.8)
      break
    case 'thang':
      p.flash(0.34, [1, 0.9, 0.62], 1); p.jolt(0.3); flock(p, 0, y + 3, 0, 14, 1.7, 6.4, 6.4)
      p.mark('bang', 0, y, 0, { ink: 'vang', r0: 2, r1: 30, life: 2.8, turn: 0.2, p: [4, 6, 0.35] }); p.veil.put('cot', 0, y, 0, 0, GOLD, 0.9, 4, [1.8, 18, 0.5, 0.6], 2.4)
  }
}

export class Day {
  private birds = rnd(5, 12)
  private bolt = 6
  private feast = 0
  private cursor = 0
  private rain: THREE.Mesh
  private uLook = new THREE.Vector4()
  private uWind = new THREE.Vector4(-10, -36, 4, 0)

  constructor(private p: LoaPress) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), at = new Float32Array(DROPS * 4)
    g.index = q.index; g.setAttribute('position', q.attributes.position)
    for (let i = 0; i < DROPS; i++) { at[i * 4] = Math.random(); at[i * 4 + 1] = Math.random(); at[i * 4 + 2] = Math.random(); at[i * 4 + 3] = (i + 0.5) / DROPS }
    g.setAttribute('aDrop', new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = DROPS
    this.rain = new THREE.Mesh(g, paint(p.stage, { vert: RAIN_VERT, frag: RAIN_FRAG, uniforms: { uLook: { value: this.uLook }, uWind: { value: this.uWind } } }))
    this.rain.frustumCulled = false; this.rain.visible = false; this.rain.renderOrder = 8
    p.stage.fx.add(this.rain)
  }

  update(dt: number, w: World) {
    const p = this.p, { look } = p, { s } = w, storm = p.stage.storm.value, night = p.dark(look.x, look.z), day = 1 - night, calm = 1 - storm, peace = s.phase === 'sang' || s.phase === 'rangDong' || s.phase === 'thang' ? 1 : s.phase === 'chieu' ? 0.35 : 0.2
    this.rain.visible = storm > 0.12
    this.uWind.x = -8 - 14 * storm; this.uWind.y = -34 - 6 * storm
    this.uLook.set(look.x, p.top(look.x, look.z) + 11, look.z, clamp((storm - 0.1) * 1.15) * (0.4 + 0.6 * p.quality))
    if (dt <= 0) return

    for (let i = p.due(8 * day * calm * peace, dt); i > 0; i--) {
      spot(p); const leaf = Math.random() < 0.3
      p.sp.stamp('xa', leaf ? 'la' : 'canh', leaf ? 'la' : pick(['hoa', 'canhTrang', 'canhTrang'] as const)).at(X - 5, p.top(X, Z) + rnd(4, 9), Z).vel(rnd(1, 2.3), rnd(-1.25, -0.75), rnd(-0.2, 0.5)).sway(1.1).tumble(rnd(-2.6, 2.6)).size(rnd(0.15, 0.26)).life(rnd(5, 7.5), -0.86).put()
    }
    for (let i = p.due(0.7 * day * calm * peace, dt); i > 0; i--) {
      spot(p)
      p.sp.stamp('xa', 'chuon', 'chuon').at(X, p.top(X, Z) + rnd(1.2, 2.8), Z).swirl(rnd(0, 6), rnd(1.4, 3), rnd(-0.15, 0.2), rnd(0.7, 1.3) * (Math.random() < 0.5 ? -1 : 1), rnd(-0.05, 0.12)).sway(0.5).bird(52).size(rnd(0.26, 0.36)).life(rnd(6, 9), -0.92).put()
    }
    // dusk: what is left of the day drifts up from where they lie
    if (s.phase === 'chieu') for (let i = p.due(13, dt); i > 0; i--) {
      const b = s.bodies.length && Math.random() < 0.6 ? s.bodies[(Math.random() * s.bodies.length) | 0] : null
      if (b) { X = b.x + rnd(-0.6, 0.6); Z = b.z + rnd(-0.6, 0.6) } else spot(p)
      if (!p.sees(X, Z)) continue
      p.sp.stamp('xa', 'tan', 'tan').at(X, p.top(X, Z) + 0.2, Z).vel(rnd(0.1, 0.8), rnd(0.5, 1.5), rnd(-0.2, 0.2)).sway(0.6).roll(rnd(0, 6), rnd(-2, 2)).size(0.04, rnd(0.07, 0.13)).life(rnd(2.4, 4.6), -0.5).put()
    }
    for (let i = p.due(9 * night * calm * calm, dt); i > 0; i--) {
      spot(p)
      if (p.wet(X, Z) || w.army.nearest(X, Z, 7) >= 0) continue
      p.sp.stamp('xa', 'cham', 'dom').at(X, p.top(X, Z) + rnd(0.5, 2.6), Z).swirl(rnd(0, 6), rnd(0.4, 1.5), 0.05, rnd(0.5, 1.5) * (Math.random() < 0.5 ? -1 : 1), rnd(-0.02, 0.16)).sway(0.7).size(rnd(0.055, 0.1)).life(rnd(4.2, 7), -0.8).put()
    }
    const lamps = p.stage.lamps
    if (lamps.length) for (let i = p.due(Math.min(7, lamps.length * 0.7) * night, dt); i > 0; i--) {
      const l = pick(lamps); if (!p.sees(l.x, l.z) || l.power <= 0) continue
      p.sp.stamp('xa', 'tan', 'tan').at(l.x + rnd(-0.3, 0.3), l.y + 0.2, l.z + rnd(-0.3, 0.3)).vel(rnd(0, 0.7) - storm * 3, rnd(0.9, 2.1), rnd(-0.3, 0.3)).sway(0.45).roll(rnd(0, 6), rnd(-3, 3)).size(0.03, rnd(0.05, 0.09)).life(rnd(1.5, 2.8), -0.5).put()
    }
    for (let i = p.due(2 * (0.35 + 0.65 * night), dt); i > 0; i--) {
      spot(p); if (!p.wet(X, Z)) continue
      p.puff('suong', X, U.uWaterY.value + 0.5, Z, rnd(0.3, 0.9) - storm * 2, 0.05, 0, 1.56, (rnd(2, 3.4)) * 1.5, (rnd(5, 8)) * 1.3, 0, 2.4)
    }
    this.host(dt, w, night)
    this.egrets(dt, day * peace, calm)
    if (storm > 0.14) this.storm(dt, storm)
    if (s.phase === 'thang') this.festival(dt)
  }

  /** What clings to them: fire to those that burn, cold breath to the dead, and to the bodies that are about to be. */
  private host(dt: number, w: World, night: number) {
    const p = this.p, f = w.s.foes, n = f.n, look = Math.min(n, 80), share = n / Math.max(1, look)
    if (this.cursor >= n) this.cursor = 0
    p.low(true)
    for (let j = 0; j < look; j++) {
      const i = this.cursor
      this.cursor = i + 1 >= n ? 0 : i + 1
      if (f.burn[i] <= 0 || Math.random() > 7 * dt * share) continue
      const t = p.tier(f.x[i], f.z[i])
      if (!t || !p.may(3, false)) continue
      p.tongue(f.x[i] + rnd(-0.25, 0.25), f.y[i] + rnd(0.3, 1), f.z[i] + 0.1, rnd(-0.3, 0.3), rnd(0.8, 1.8), 0, 0.2, rnd(0.45, 0.8), rnd(0.35, 0.6), 0, true)
      if (Math.random() < 0.4) p.sp.stamp('sang', 'tan', 'tan').at(f.x[i], f.y[i] + 1.4, f.z[i]).vel(rnd(-0.5, 0.5), rnd(1.5, 3), 0).sway(0.5).size(0.04, 0.09).life(rnd(0.6, 1.2), -0.5).put()
    }
    if (w.s.phase === 'dem' && night > 0.4) {
      for (let k = p.due(Math.min(14, n * 0.5), dt); k > 0 && n; k--) {
        const i = (Math.random() * n) | 0
        if (f.kind[i] < 7 || f.kind[i] > 10 || !p.tier(f.x[i], f.z[i])) continue
        p.breath(1, f.x[i], f.y[i], f.z[i], 0.8, f.kind[i] === 10 ? 2.6 : rnd(1, 1.7), 2.8)
      }
      const b = w.s.bodies
      for (let k = p.due(Math.min(7, b.length * 0.35), dt); k > 0 && b.length; k--) {
        const q = b[(Math.random() * b.length) | 0]
        if (!p.tier(q.x, q.z)) continue
        p.air.put('ma', q.x + rnd(-0.4, 0.4), q.y + 0.2, q.z + rnd(-0.3, 0.3), 0, 0.3, 0, 0.2, rnd(0.4, 0.7), rnd(1.4, 2.2), 0, 0.5, 0.35, 0, 0.9, 0.8)
        p.sp.stamp('sang', 'cham', 'ngoc').at(q.x + rnd(-0.5, 0.5), q.y + 0.1, q.z + rnd(-0.4, 0.4)).vel(0, rnd(0.4, 0.9), 0).sway(0.3).size(0.02, 0.05).life(rnd(1, 1.8), -0.4).put()
      }
    }
    p.low(false)
  }

  /** now and then a thin line of egrets, very high, going home */
  private egrets(dt: number, day: number, calm: number) {
    if (day < 0.3 || calm < 0.7 || (this.birds -= dt) > 0) return
    this.birds = rnd(22, 44)
    const p = this.p, { look } = p, n = 3 + ((Math.random() * 4) | 0), vz = rnd(-0.9, 0.3), y = p.top(look.x, look.z) + rnd(9, 13), z0 = look.z + rnd(-14, 6)
    for (let i = 0; i < n; i++) p.sp.stamp('xa', 'co', 'co').at(look.x + look.r + 4 + i * 1.7, y + rnd(-0.3, 0.3), z0 + i * 1.15).vel(-4.6, 0, vz).sway(0.35).bird(6.5).size(0.72).life(15, -0.97).put()
  }

  private storm(dt: number, storm: number) {
    const p = this.p, { look } = p
    for (let i = p.due(46 * (storm - 0.1), dt); i > 0; i--) {
      spot(p); const y = p.top(X, Z)
      if (p.wet(X, Z)) p.sp.stamp('nen', 'vongNuoc', 'net').at(X, y + 0.05, Z).flat().size(0.1, rnd(0.4, 0.75)).life(0.5, 0.35).put()
      else p.sp.stamp('nen', 'toe', 'bot').at(X, y, Z).foot(0.8).size(0.08, 0.2).life(0.18, 0.5).put()
    }
    for (let i = p.due(3.2 * (storm - 0.3), dt); i > 0; i--) p.sp.stamp('xa', 'la', 'la').at(look.x + rnd(6, 30), p.top(look.x, look.z) + rnd(1, 9), look.z + rnd(-16, 16)).vel(-rnd(13, 20), rnd(-2, 1), rnd(-1, 3)).sway(1.4).tumble(rnd(-12, 12)).size(rnd(0.14, 0.24)).life(rnd(1.8, 2.8), -0.8).put()
    if (storm < 0.45 || (this.bolt -= dt) > 0) return
    // far off: the sky opens twice, nothing is struck
    this.bolt = rnd(6, 14); p.flash(0.18, [0.74, 0.95, 0.9], 0.1); p.flash(0.12, [0.74, 0.95, 0.9], 0.24, 0.14)
  }

  /** suns of fire over the citadel, lanterns let go, birds without end */
  private festival(dt: number) {
    const p = this.p, s = p.sp, y = p.ground(0, 0), before = this.feast
    this.feast += dt
    const beat = (every: number, at = 0) => Math.floor((this.feast + at) / every) !== Math.floor((before + at) / every)
    if (beat(0.42)) { const a = rnd(0, TAU), r = rnd(5, 24), x = Math.cos(a) * r, z = Math.sin(a) * r; s.stamp('xa', 'den', 'den').at(x, p.top(x, z) + 0.6, z).vel(0.5, rnd(1.5, 2.3), 0).sway(0.5).size(0.35, rnd(0.45, 0.7)).life(rnd(8, 11), -0.85).put() }
    if (beat(5.2, 2.6)) flock(p, 0, y + 3, 0, 10, 1.4, 5.6, 6)
    if (!beat(1.05)) return
    const a = rnd(0, TAU), r = rnd(4, 17), x = Math.cos(a) * r, z = Math.sin(a) * r * 0.6 - 4, h = y + rnd(9, 17), ink = pick(['vang', 'son', 'vang'] as const)
    s.stamp('sang', 'manh', 'tan').at(x, y + 1, z).vel(0, (h - y - 1) / 0.5, 0).streak(0.02).wide(0.6).size(0.3, 0.42).life(0.5, 0.95).put()
    s.stamp('sang', 'mat', ink).at(x, h, z).roll(rnd(0, 1), 0.3).size(0.7, 3.2).life(0.7, 0.35).after(0.5).put()
    for (let i = 0; i < 14; i++) { const b = (i / 14) * TAU; s.stamp('sang', 'cham', ink === 'vang' ? 'son' : 'vang').at(x, h, z).vel(Math.cos(b) * 8, Math.sin(b) * 8 + 1, 0).drag(1.7).grav(2.6).size(0.12, 0.3).life(1.2, -0.6).after(0.55).put() }
    for (let i = p.n(12); i > 0; i--) { const b = rnd(0, TAU), v = rnd(2, 9); s.stamp('xa', pick(['canh', 'dam'] as const), pick(['hoa', 'vang', 'canhTrang'] as const)).at(x, h, z).vel(Math.cos(b) * v, Math.sin(b) * v + 2, rnd(-3, 3)).drag(1.5).grav(3).sway(0.9).tumble(rnd(-7, 7)).size(rnd(0.12, 0.2)).life(rnd(1.6, 3), -0.8).after(0.5).put() }
    p.glow(x, h, z, 18, 1.5, 0.8, WARM, 0.5)
  }

  clear() { this.birds = rnd(5, 12); this.bolt = 6; this.feast = 0; this.cursor = 0 }
}
let X = 0, Z = 0
/** a place in the picture, into X and Z */
const spot = (p: LoaPress) => { const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * p.look.r; X = p.look.x + Math.cos(a) * r; Z = p.look.z + Math.sin(a) * r }
