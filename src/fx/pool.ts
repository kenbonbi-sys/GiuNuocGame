/**
 * Shared machinery of the effect pools.
 *
 * A pool is one draw call: a small base mesh repeated over rows of an interleaved buffer. The CPU
 * writes a row once, when something is born; from then on the vertex shader works everything out from
 * the birth time. Rows are reused in a ring, so nothing is ever allocated during play. A pool may be
 * split into zones that are drawn in order, which is how layers stack without a depth buffer.
 *
 * All effects use premultiplied blending: colour is what is added, alpha is what is covered. A cut
 * shape covers and glows at once, and the same material can print ink on paper and light on lacquer.
 */
import * as THREE from 'three'
import type { Stage } from '../render/stage.ts'
import { U, GLSL_SHARED } from '../render/uber.ts'
import { GLSL_WATER } from '../render/composite.glsl.ts'
import { fxMaterial } from './kit.ts'
import { inkTexture } from './inks.ts'

/** time and sea for vertex shaders, plus the ink table */
export const VERT_HEAD = /* glsl */ `
#define LIGHT 0
${GLSL_SHARED}
${GLSL_WATER}
uniform sampler2D tInk;
vec4 tone(float ink, int i){ return texelFetch(tInk, ivec2(i, int(ink+.5)), 0); }
const float TAU = 6.2831853;
/** where dead rows go: outside the clip volume */
#define GONE { gl_Position = vec4(0.,0.,2.,1.); return; }
`

/** Fragment helpers that every pool uses. */
export const FRAG_HEAD = /* glsl */ `
uniform sampler2D tInk;
uniform mat4 uInvVP;
/** world size of one pixel at distance 1 */
uniform float uPix;
const float TAU = 6.2831853;
vec4 tone(float ink, int i){ return texelFetch(tInk, ivec2(i, int(ink+.5)), 0); }
/** 1 where the scene is behind view depth z, fading over \`soft\` */
float seen(float z, float soft){ return clamp((lin(texture(tDepth, gl_FragCoord.xy*uPx).r)-z)/soft+.02, 0., 1.); }
/** crisp edge: 1 where d > 0, one pixel wide */
float edge(float d){ float w = fwidth(d); return clamp(d/max(w,1e-5)+.5, 0., 1.); }
`

export const pix = { value: 0.001 }

export function paint(stage: Stage, o: { vert: string; frag: string; uniforms?: Record<string, THREE.IUniform>; side?: THREE.Side }) {
  const m = fxMaterial(stage, {
    vert: VERT_HEAD + o.vert, frag: FRAG_HEAD + o.frag, side: o.side, blend: 'mix',
    uniforms: { tInk: { value: inkTexture() }, uPix: pix, ...o.uniforms },
  })
  m.premultipliedAlpha = true
  return m
}

export class Ring {
  readonly mesh: THREE.Mesh
  readonly data: Float32Array
  /** time after which nothing in the pool is alive */
  private until = 0
  private buf: THREE.InstancedInterleavedBuffer
  private start: number[] = []
  private head: number[] = []
  private dirty: number[] = []
  private busy = false

  constructor(base: THREE.BufferGeometry, mat: THREE.Material, private zones: number[], private stride: number, order: number) {
    const n = zones.reduce((a, b) => a + b, 0)
    this.data = new Float32Array(n * stride)
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, stride)
    this.buf.setUsage(THREE.DynamicDrawUsage)
    const g = new THREE.InstancedBufferGeometry()
    g.index = base.index
    for (const k in base.attributes) g.setAttribute(k, base.attributes[k])
    for (let i = 0; i * 4 < stride; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4))
    g.instanceCount = n
    let at = 0
    for (const z of zones) { this.start.push(at); this.head.push(0); this.dirty.push(0); at += z }
    // a row with life 0 is never drawn
    this.data.fill(0)
    this.mesh = new THREE.Mesh(g, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
    this.mesh.visible = false
  }

  /** Take the oldest row of a zone. Returns its first float; `until` is when it dies. */
  next(until: number, zone = 0) {
    const i = this.start[zone] + this.head[zone]
    this.head[zone] = (this.head[zone] + 1) % this.zones[zone]
    this.dirty[zone]++
    if (until > this.until) this.until = until
    return i * this.stride
  }

  /** For rows the owner writes itself and keeps: send the zone, and stay on stage while `busy`. */
  touch(zone: number, busy: boolean) { this.dirty[zone] = this.zones[zone]; this.busy = busy }

  /** Send the rows written since the last call. */
  flush() {
    this.mesh.visible = this.busy || U.uTime.value < this.until
    const s = this.stride
    let any = false
    for (let z = 0; z < this.zones.length; z++) {
      const d = this.dirty[z]
      if (!d) continue
      any = true
      const size = this.zones[z], first = this.start[z], h = this.head[z]
      if (d >= size) this.buf.addUpdateRange(first * s, size * s)
      else if (h >= d) this.buf.addUpdateRange((first + h - d) * s, d * s)
      else {
        this.buf.addUpdateRange(first * s, h * s)
        this.buf.addUpdateRange((first + size - (d - h)) * s, (d - h) * s)
      }
      this.dirty[z] = 0
    }
    if (any) this.buf.needsUpdate = true
  }

  clear() {
    this.data.fill(0)
    this.until = 0
    this.busy = false
    this.buf.clearUpdateRanges()
    this.buf.needsUpdate = true
  }
}
