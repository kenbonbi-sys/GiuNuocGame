/**
 * "Here": the marker of the tutorial. A đá cầu, the feathered shuttlecock of every schoolyard, kept in
 * the air over the spot, with a ring on the ground and a trail of dots leading from the hero.
 */
import * as THREE from 'three'
import type { GameState } from '../core/types.ts'
import { COLS, ROWS, SHAPE, plateTexture } from './plates.ts'
import { paint } from './pool.ts'
import { INK } from './inks.ts'
import { rnd, type Press } from './press.ts'

const BEAT = 0.92, HEIGHT = 2.5, SIZE = 1.75

const VERT = /* glsl */ `
uniform vec4 uAt;                // place, half size
uniform vec4 uPose;              // squash, lean, -, -
out vec2 vUv, vQ; flat out float vNm;
void main(){
  vec3 R = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), Up = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y);
  vec2 c = vec2(position.x*(1.+uPose.x*.5), (position.y+.8)*(1.-uPose.x*.42));
  float ca = cos(uPose.y), sa = sin(uPose.y); c = vec2(c.x*ca+c.y*sa, c.y*ca-c.x*sa);
  gl_Position = projectionMatrix*viewMatrix*vec4(uAt.xyz+(R*c.x+Up*c.y)*uAt.w, 1.);
  vUv = (vec2(${SHAPE.cau % COLS}.,${Math.floor(SHAPE.cau / COLS)}.)+vec2(position.x*.5+.5,.5-position.y*.5))/vec2(${COLS}.,${ROWS}.);
  vQ = position.xy; vNm = nightAt(uAt.xz);
}
`
const FRAG = /* glsl */ `
in vec2 vUv, vQ; flat in float vNm;
uniform sampler2D tPlate;
void main(){
  vec4 b = texture(tPlate, vUv);
  float d = b.a-.5, w = max(fwidth(b.a),.002);
  // a white cut edge outside the ink, so that it reads on anything
  float out_ = clamp((d+.34)/w+.5,0.,1.); if(out_<=0.) discard;
  float body = clamp(d/w+.5,0.,1.), line = max(1.-clamp((d-w*2.2)/w+.5,0.,1.), smoothstep(.35,.65,b.r));
  #define T(i) mix(tone(${INK.cau}.,i).rgb, tone(${INK.cau}.,i+4).rgb, vNm)
  vec3 c = mix(mix(T(1),T(2),smoothstep(.35,.65,b.g)), T(3), smoothstep(.35,.65,b.b));
  c = mix(vec3(1.,.96,.84)*mix(1.,1.08,vNm), mix(c, vec3(.13,.09,.07), line), body);
  oCol = vec4(c*out_, out_);
}
`

export class Pointer {
  private mesh: THREE.Mesh
  private uAt = new THREE.Vector4()
  private uPose = new THREE.Vector4()
  private spot = { x: 0, y: 0, z: 0 }
  private since = -1
  private beat = 0
  private trail = 0

  constructor(private p: Press) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), paint(p.stage, { vert: VERT, frag: FRAG, uniforms: { tPlate: { value: plateTexture() }, uAt: { value: this.uAt }, uPose: { value: this.uPose } } }))
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 19
    p.stage.fx.add(this.mesh)
  }

  set(q: { x: number; y: number; z: number } | null) {
    const p = this.p
    if (!q) { if (this.since >= 0) { this.since = -1; p.gr.drop(3) } return }
    const moved = Math.hypot(q.x - this.spot.x, q.z - this.spot.z) > 1.2
    if (this.since < 0 || moved) { this.since = p.now; this.beat = -1; this.trail = 0 }
    this.spot.x = q.x; this.spot.y = q.y; this.spot.z = q.z
  }

  update(dt: number, s: GameState) {
    const p = this.p, on = this.since >= 0
    this.mesh.visible = on
    if (!on) return
    const t = p.now - this.since, { x, z } = this.spot, y = Math.max(this.spot.y, p.top(x, z))
    const f = (t / BEAT) % 1, n = Math.floor(t / BEAT), up = 4 * f * (1 - f)
    // drops in from high, then keeps bouncing; flattens where it is kicked
    const fall = Math.max(0, 1 - t / 0.3), kick = Math.exp(-f * 16) + Math.exp(-(1 - f) * 22) * 0.6
    this.uAt.set(x, y + 0.9 + up * HEIGHT + fall * fall * 9, z, SIZE * Math.min(1, 0.4 + t * 3))
    this.uPose.set(kick * 0.75 - up * 0.1, Math.sin(t * 2.1) * 0.16 * up, 0, 0)
    p.gr.hold(3, 'day', x, y, z, { ink: 'son', r1: 2.7, turn: 0.35, p: [1] }, this.since)
    if (dt <= 0) return
    if (n !== this.beat) {
      this.beat = n
      if (n > 0) { p.gr.put('vong', x, y, z, { ink: 'vang', r0: 0.3, r1: 3.6, life: 0.55, p: [0.09, 0, 0] }); p.slivers(3, 'vang', x, y + 0.5, z, 5, 0.16, 0.35, 0.6) }
    }
    // the way there
    const h = s.hero, dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz)
    if ((this.trail -= dt) > 0 || d < 5) return
    this.trail = 1.5
    for (let k = 2.4, i = 0; k < d - 2.8; k += 1.9, i++) {
      const px = h.x + (dx / d) * k, pz = h.z + (dz / d) * k
      p.sp.stamp('sang', 'cham', 'son').at(px, p.top(px, pz) + 0.12, pz).flat(rnd(0, 6)).size(0.18, 0.46).life(0.75, -0.55).after(i * 0.075).put()
    }
  }
  clear() { this.since = -1; this.mesh.visible = false }
}
