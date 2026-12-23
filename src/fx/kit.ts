/**
 * Base for every transparent effect. Effects draw after the ink and paper pass, straight into the
 * HDR frame, so anything brighter than 1.0 blooms. There is no depth buffer at that point: the
 * fragment header below reads the scene depth itself and fades where geometry is in front.
 *
 *   const m = fxMaterial(stage, { frag: `void main(){ float v = vis(.4); oCol = vec4(col, a*v); }`, blend: 'add' })
 *
 * Provided to the fragment shader: uTime, uFront, tNoise, uWaterY, uStorm, tBand, tFace, uCam, uPx,
 *   nightAt(vec2 xz)   0 day .. 1 night at a ground point
 *   vis(float soft)    1 where nothing covers this fragment, fading over `soft` world units
 *   swell(vec2 xz)     extra height of the sea surface
 *   hash21(vec2)
 * Write premultiplied-free colour to `oCol`. 'add' multiplies rgb by a and adds; 'mix' is normal alpha.
 */
import * as THREE from 'three'
import type { Stage } from '../render/stage.ts'
import { GLSL_SHARED } from '../render/uber.ts'
import { GLSL_WATER } from '../render/composite.glsl.ts'

export const FX_FRAG_HEAD = /* glsl */ `
precision highp float;
layout(location=0) out vec4 oCol;
uniform sampler2D tDepth, tBand, tFace;
uniform vec2 uPx; uniform vec3 uCam;
#define LIGHT 0
${GLSL_SHARED}
${GLSL_WATER}
const float NEAR = 4., FAR = 900.;
float lin(float d){ return NEAR*FAR/(FAR-d*(FAR-NEAR)); }
float vis(float soft){
  float s = lin(texture(tDepth, gl_FragCoord.xy*uPx).r), f = lin(gl_FragCoord.z);
  return clamp((s-f)/max(soft,.001)+.02, 0., 1.);
}
`

/** Plain vertex stage: passes uv and world position. Instanced meshes work as is. */
export const FX_VERT = /* glsl */ `
out vec2 vUv; out vec3 vW;
void main(){
  vUv = uv;
  #ifdef USE_INSTANCING
    vec4 w = modelMatrix * instanceMatrix * vec4(position,1.);
  #else
    vec4 w = modelMatrix * vec4(position,1.);
  #endif
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export function fxMaterial(stage: Stage, o: {
  frag: string
  vert?: string
  uniforms?: Record<string, THREE.IUniform>
  blend?: 'add' | 'mix'
  side?: THREE.Side
  defines?: Record<string, unknown>
}) {
  const vert = o.vert ?? FX_VERT
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vert,
    fragmentShader: FX_FRAG_HEAD + (vert === FX_VERT ? 'in vec2 vUv; in vec3 vW;\n' : '') + o.frag,
    uniforms: { ...stage.fxU, ...(o.uniforms ?? {}) },
    defines: o.defines ?? {},
    transparent: true, depthTest: false, depthWrite: false, side: o.side ?? THREE.DoubleSide,
    blending: o.blend === 'mix' ? THREE.NormalBlending : THREE.AdditiveBlending,
  })
}
