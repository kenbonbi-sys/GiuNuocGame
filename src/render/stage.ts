/**
 * Frame pipeline:
 *   shadow map -> opaque scene (colour + info + depth) -> composite (ink, water, paper/lacquer)
 *   -> effects scene on top (HDR) -> bloom -> merge -> FXAA -> screen
 * Colours are handled in display space on purpose: this is a print, not a photograph.
 */
import * as THREE from 'three'
import { U, initShared, type UberMaterial, MAX_LIGHTS } from './uber.ts'
import { COMPOSITE, FULL_VERT, BLOOM_PRE, BLOOM_DOWN, BLOOM_UP, MERGE, FXAA } from './composite.glsl.ts'
import { Shore } from './shore.ts'
import { clamp, damp } from '../core/math.ts'

THREE.ColorManagement.enabled = false

export interface Lamp { x: number; y: number; z: number; r: number; color: [number, number, number]; power: number }

const full = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, vertexShader: FULL_VERT, fragmentShader: frag, uniforms,
  depthTest: false, depthWrite: false, blending: THREE.NoBlending,
})

export class Stage {
  renderer: THREE.WebGLRenderer
  /** opaque world: uber materials only */
  scene = new THREE.Scene()
  /** transparent, glowing things. Their shaders must read U.tSceneDepth themselves (see fx/) */
  fx = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(30, 1, 4, 900)
  shore = new Shore()
  /** permanent lamps, refreshed by the view each frame */
  lamps: Lamp[] = []
  /** short-lived lamps pushed by effects each frame; cleared after render */
  sparks: Lamp[] = []
  /** 0.5..1, dropped automatically on slow devices */
  scale = 1
  bloom = 0.9
  width = 1
  height = 1

  private rtG!: THREE.WebGLRenderTarget
  private rtC!: THREE.WebGLRenderTarget
  private rtL!: THREE.WebGLRenderTarget
  private mips: THREE.WebGLRenderTarget[] = []
  private rtS: THREE.WebGLRenderTarget
  private sunCam = new THREE.OrthographicCamera(-46, 46, 46, -46, 1, 190)
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private mComp: THREE.ShaderMaterial
  private mPre: THREE.ShaderMaterial
  private mDown: THREE.ShaderMaterial
  private mUp: THREE.ShaderMaterial
  private mMerge: THREE.ShaderMaterial
  private mFxaa: THREE.ShaderMaterial
  private depthSwap: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []
  private flash = 0
  private flashRate = 3
  shadowEvery = 1
  private frame = 0

  /** uniforms effects can share: scene depth, camera inverse, water */
  fxU: Record<string, THREE.IUniform>

  constructor(canvas: HTMLCanvasElement) {
    initShared()
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    this.renderer.autoClear = false
    this.renderer.info.autoReset = false

    this.rtS = new THREE.WebGLRenderTarget(2048, 2048, { depthBuffer: true })
    const sd = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType)
    sd.compareFunction = THREE.LessEqualCompare
    sd.minFilter = sd.magFilter = THREE.LinearFilter
    this.rtS.depthTexture = sd
    U.tShadow.value = sd

    this.mComp = full(COMPOSITE, {
      uTime: U.uTime, uFront: U.uFront, tNoise: U.tNoise, uWaterY: U.uWaterY, uSun: U.uSun,
      uStorm: { value: 0 }, tCol: { value: null }, tInfo: { value: null }, tDepth: { value: null },
      tShore: { value: this.shore.tex }, uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() },
      uPx: { value: new THREE.Vector2() }, uInk: { value: 1.5 }, uFlash: { value: 0 },
      uFlashCol: { value: new THREE.Vector3(1, 0.95, 0.8) }, uDusk: { value: 0 },
      uDisc: { value: new THREE.Vector3(0.2, 0.2, 0.075) },
      uPlain: { value: new THREE.Vector4(0, 0, 0, 0) },
      uGrade: { value: new THREE.Vector3(1, 1, 1) },
    })
    const u = this.mComp.uniforms
    this.fxU = {
      uTime: U.uTime, uFront: U.uFront, tNoise: U.tNoise, uWaterY: U.uWaterY, uStorm: u.uStorm, tDepth: u.tDepth,
      uInvVP: u.uInvVP, uCam: u.uCam, uPx: u.uPx, tBand: U.tBand, tFace: U.tFace,
    }
    this.mPre = full(BLOOM_PRE, { tIn: { value: null }, uPx: { value: new THREE.Vector2() } })
    this.mDown = full(BLOOM_DOWN, { tIn: { value: null }, uPx: { value: new THREE.Vector2() } })
    this.mUp = full(BLOOM_UP, { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } })
    this.mUp.blending = THREE.CustomBlending
    this.mUp.blendSrc = this.mUp.blendDst = THREE.OneFactor
    this.mMerge = full(MERGE, { tIn: { value: null }, tBloom: { value: null }, uBloom: { value: 0.9 }, uVig: { value: 0.2 }, uRes: { value: new THREE.Vector2() } })
    this.mFxaa = full(FXAA, { tIn: { value: null }, uPx: { value: new THREE.Vector2() } })
    this.quad.frustumCulled = false
  }

  get storm() { return this.mComp.uniforms.uStorm }
  get dusk() { return this.mComp.uniforms.uDusk }
  get vignette() { return this.mMerge.uniforms.uVig }
  /** sun or moon on the horizon view: azimuth, elevation, radius (radians) */
  get disc() { return this.mComp.uniforms.uDisc.value as THREE.Vector3 }

  /** light on the land, on the hero, in the sky */
  get grade() { return this.mComp.uniforms.uGrade.value as THREE.Vector3 }

  /** rgb backdrop with w = 1: no sea, no sky, for pictures of single models */
  get plain() { return this.mComp.uniforms.uPlain.value as THREE.Vector4 }

  /** Tint the whole frame for a moment. */
  hit(strength: number, color: [number, number, number] = [1, 0.95, 0.8], seconds = 0.35) {
    this.flash = Math.max(this.flash, strength)
    this.flashRate = 1 / seconds
    this.mComp.uniforms.uFlashCol.value.set(...color)
  }

  resize(cssW: number, cssH: number, dpr = window.devicePixelRatio || 1) {
    const cap = 2560 * 1440
    let k = Math.min(dpr, 2) * this.scale
    if (cssW * cssH * k * k > cap) k = Math.sqrt(cap / (cssW * cssH))
    const w = Math.max(2, Math.round(cssW * k)), h = Math.max(2, Math.round(cssH * k))
    this.width = cssW; this.height = cssH
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = cssW / cssH
    this.camera.updateProjectionMatrix()
    for (const r of [this.rtG, this.rtC, this.rtL, ...this.mips]) r?.dispose()
    const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
    this.rtG = new THREE.WebGLRenderTarget(w, h, { count: 2, depthBuffer: true, type: THREE.UnsignedByteType, ...near })
    this.rtG.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType)
    this.rtG.textures[0].minFilter = this.rtG.textures[0].magFilter = THREE.LinearFilter
    this.rtC = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType })
    this.rtL = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false })
    this.mips = []
    let mw = w, mh = h
    for (let i = 0; i < 5; i++) {
      mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1)
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { depthBuffer: false, type: THREE.HalfFloatType }))
    }
    const c = this.mComp.uniforms
    c.tCol.value = this.rtG.textures[0]; c.tInfo.value = this.rtG.textures[1]; c.tDepth.value = this.rtG.depthTexture
    c.uPx.value.set(1 / w, 1 / h)
    c.uInk.value = Math.max(0.9, (h / 1080) * 1.45)
    this.mFxaa.uniforms.uPx.value.set(1 / w, 1 / h)
    this.mMerge.uniforms.uRes.value.set(w, h)
  }

  private pass(m: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = m
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.quad, this.flat)
  }

  private shadows() {
    const s = U.uSun.value, c = this.sunCam
    c.position.copy(s).multiplyScalar(95)
    c.up.set(0, 1, 0)
    c.lookAt(0, 2, 0)
    c.updateMatrixWorld()
    U.uShadowMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    this.depthSwap.length = 0
    this.scene.traverseVisible(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      this.depthSwap.push([m, m.material])
      const d = (m.material as UberMaterial).userData?.depth
      if (d) m.material = d
    })
    this.renderer.setRenderTarget(this.rtS)
    this.renderer.clear(true, true, false)
    this.renderer.render(this.scene, c)
    for (const [m, mat] of this.depthSwap) m.material = mat
  }

  render(dt: number) {
    const r = this.renderer, cam = this.camera
    r.info.reset()
    U.tShadow.value = this.rtS.depthTexture! // more than one stage may share the materials
    U.uTime.value += dt
    this.flash = Math.max(0, this.flash - dt * this.flashRate * Math.max(this.flash, 0.25))
    this.mComp.uniforms.uFlash.value = clamp(this.flash)
    this.shore.update(dt)

    // brightest lamps win a slot
    const all = this.sparks.length ? [...this.sparks, ...this.lamps] : this.lamps
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const l = all[i], p = U.uLightPos.value[i], c = U.uLightCol.value[i]
      if (l) { p.set(l.x, l.y, l.z, l.r); c.set(l.color[0], l.color[1], l.color[2]).multiplyScalar(l.power) }
      else c.set(0, 0, 0)
    }
    this.sparks.length = 0

    cam.updateMatrixWorld()
    if (this.frame++ % this.shadowEvery === 0) this.shadows()

    r.setRenderTarget(this.rtG)
    r.setClearColor(0x000000, 0)
    r.clear(true, true, false)
    r.render(this.scene, cam)

    const c = this.mComp.uniforms
    c.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert()
    c.uCam.value.copy(cam.position)
    this.pass(this.mComp, this.rtC)
    if (this.fx.children.length) { r.setRenderTarget(this.rtC); r.render(this.fx, cam) }

    // bloom
    const m = this.mips
    this.mPre.uniforms.tIn.value = this.rtC.texture
    this.mPre.uniforms.uPx.value.set(1 / this.rtC.width, 1 / this.rtC.height)
    this.pass(this.mPre, m[0])
    for (let i = 1; i < m.length; i++) {
      this.mDown.uniforms.tIn.value = m[i - 1].texture
      this.mDown.uniforms.uPx.value.set(1 / m[i - 1].width, 1 / m[i - 1].height)
      this.pass(this.mDown, m[i])
    }
    for (let i = m.length - 1; i > 0; i--) {
      this.mUp.uniforms.tIn.value = m[i].texture
      this.mUp.uniforms.uPx.value.set(1 / m[i].width, 1 / m[i].height)
      this.mUp.uniforms.uK.value = 0.85
      this.pass(this.mUp, m[i - 1])
    }
    this.mMerge.uniforms.tIn.value = this.rtC.texture
    this.mMerge.uniforms.tBloom.value = m[0].texture
    this.mMerge.uniforms.uBloom.value = this.bloom
    this.pass(this.mMerge, this.rtL)
    this.mFxaa.uniforms.tIn.value = this.rtL.texture
    this.pass(this.mFxaa, null)
  }
}

/** Follow camera with shake. Pitch and field of view are fixed so the map always reads the same way. */
export class Rig {
  x = 0; y = 3; z = 0
  dist = 62
  pitch = 0.92
  yaw = 0
  fov = 30
  private shakeT = 0
  private shakeA = 0
  /** snap = true jumps instead of easing */
  constructor(private cam: THREE.PerspectiveCamera) {}
  shake(a: number) { this.shakeA = Math.min(1.6, Math.max(this.shakeA, a)) }
  follow(x: number, y: number, z: number, dt: number, rate = 5) {
    this.x = damp(this.x, x, rate, dt); this.y = damp(this.y, y, rate, dt); this.z = damp(this.z, z, rate, dt)
  }
  apply(dt: number) {
    const c = this.cam
    this.shakeT += dt * 34
    this.shakeA = Math.max(0, this.shakeA - dt * 2.6 * (0.3 + this.shakeA))
    const s = this.shakeA * this.shakeA
    const ox = Math.sin(this.shakeT * 1.3) * s, oy = Math.sin(this.shakeT * 1.7 + 2) * s
    const h = Math.cos(this.pitch) * this.dist, v = Math.sin(this.pitch) * this.dist
    c.position.set(this.x + Math.sin(this.yaw) * h + ox, this.y + v + oy, this.z + Math.cos(this.yaw) * h)
    c.lookAt(this.x + ox * 0.5, this.y + oy * 0.5, this.z)
    if (c.fov !== this.fov) { c.fov = this.fov; c.updateProjectionMatrix() }
  }
}
