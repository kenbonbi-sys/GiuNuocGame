/**
 * Frame pipeline:
 *   shadow map -> opaque scene (colour + info + depth) -> composite (ink, water, paper/lacquer)
 *   -> effects scene on top (HDR) -> bloom -> merge -> FXAA -> screen
 * Colours are handled in display space on purpose: this is a print, not a photograph.
 */
import * as THREE from 'three'
import { Light, U, initShared, spreadLamps, type UberMaterial, MAX_LIGHTS } from './uber.ts'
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
  /** tells whether a lamp lights anything in the picture; the others are left out of the sum */
  lampsSeen: ((l: Lamp) => boolean) | null = null
  /** short-lived lamps pushed by effects each frame; cleared after render */
  sparks: Lamp[] = []
  /** how finely the world is drawn against the screen, 0.5..1; the last pass always works in the pixels of the screen and sharpens what it enlarges */
  scale = 1
  /** the horizon can be in the picture */
  sky = true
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
  /** the ink and water pass in all its editions, by light and sky */
  private comps = new Map<string, THREE.ShaderMaterial>()
  private card = false
  private mPre: THREE.ShaderMaterial
  private mDown: THREE.ShaderMaterial
  private mUp: THREE.ShaderMaterial
  private mMerge: THREE.ShaderMaterial
  private mFxaa: THREE.ShaderMaterial
  private depthSwap: [THREE.Mesh, THREE.Material | THREE.Material[], THREE.BufferGeometry][] = []
  private wasLit = false
  private flash = 0
  private flashRate = 3
  shadowEvery = 1
  private frame = 0

  /** uniforms effects can share: scene depth, camera inverse, water */
  fxU: Record<string, THREE.IUniform>

  /** `shadow` is the side of the shadow map; `card` for portraits of single models */
  constructor(canvas: HTMLCanvasElement, shadow = 2048, card = false) {
    this.card = card
    initShared()
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    this.renderer.autoClear = false
    this.renderer.info.autoReset = false
    // matrices are worked out once a frame, below, and not for what is hidden
    for (const s of [this.scene, this.fx]) { s.matrixWorldAutoUpdate = false; s.matrixAutoUpdate = false }

    this.rtS = new THREE.WebGLRenderTarget(shadow, shadow, { depthBuffer: true })
    const sd = new THREE.DepthTexture(shadow, shadow, THREE.UnsignedIntType)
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
    this.mFxaa = full(FXAA, { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uSharp: { value: 0 } })
    this.quad.frustumCulled = false; this.quad.matrixAutoUpdate = false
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
    let k = Math.min(dpr, 2)
    if (cssW * cssH * k * k > cap) k = Math.sqrt(cap / (cssW * cssH))
    const W = Math.max(2, Math.round(cssW * k)), H = Math.max(2, Math.round(cssH * k)), size = this.renderer.getSize(new THREE.Vector2())
    const w = Math.max(2, Math.round(W * this.scale)), h = Math.max(2, Math.round(H * this.scale))
    this.width = cssW; this.height = cssH
    this.renderer.setPixelRatio(1)
    if (size.x !== W || size.y !== H) this.renderer.setSize(W, H, false)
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
    this.mFxaa.uniforms.uSharp.value = w < W ? 0.55 * Math.min(1, (1 - w / W) * 3) : 0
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
    this.swap()
    this.renderer.setRenderTarget(this.rtS)
    this.renderer.clear(true, true, false)
    this.renderer.render(this.scene, c)
    this.unswap()
  }
  private swap() {
    this.depthSwap.length = 0
    this.scene.traverseVisible(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      this.depthSwap.push([m, m.material, m.geometry])
      if (m.userData.shade) m.geometry = m.userData.shade
      const d = (m.material as UberMaterial).userData?.depth
      if (d) m.material = d
    })
  }
  private unswap() { for (const [m, mat, geo] of this.depthSwap) { m.material = mat; m.geometry = geo } }

  /** The edition of the ink and water pass for this light and this view. They share their uniforms. */
  private comp(light: 0 | 1 | 2, sky: boolean) {
    const k = `${light}${sky}`
    let m = this.comps.get(k)
    if (!m) {
      this.comps.set(k, (m = full(COMPOSITE, this.mComp.uniforms)))
      m.uniforms = this.mComp.uniforms
      m.defines = { LIGHT: light, SKY: sky ? 1 : 0, ...(this.card ? { CARD: 1 } : {}) }
    }
    return m
  }

  /**
   * Every shader and every shape is handed to the graphics card before the game begins. What is left for later is left
   * for the moment it is first seen, and that moment then stands still for a tenth of a second or three.
   */
  async warm() {
    const r = this.renderer, hidden: THREE.Object3D[] = [], was = Light.now, sky = this.sky, sun = U.uFront.value.clone()
    for (const s of [this.scene, this.fx]) s.traverse(o => { if (!o.visible) hidden.push(o) })
    const show = (v: boolean) => { for (const o of hidden) o.visible = v }
    const quads = new THREE.Scene(), put = (m: THREE.Material) => quads.add(new THREE.Mesh(this.quad.geometry, m))
    for (const l of [0, 1, 2] as const) for (const s of [true, false]) put(this.comp(l, s))
    for (const m of [this.mPre, this.mDown, this.mUp, this.mMerge, this.mFxaa]) put(m)
    // all of them at once: where the browser can, it compiles on several threads
    show(true)
    for (const l of [0, 1, 2] as const) { Light.set(l); r.compile(this.scene, this.camera) }
    this.swap(); r.compile(this.scene, this.camera); this.unswap()
    r.compile(this.fx, this.camera); r.compile(quads, this.flat)
    show(false)
    const ready = () => (r.info.programs as unknown as { isReady(): boolean }[]).every(p => p.isReady())
    for (const end = performance.now() + 9000; !ready() && performance.now() < end; ) await new Promise(done => setTimeout(done, 12))
    // some drivers finish the work only when a shader first draws into its real target
    for (const l of [0, 1, 2] as const) for (const s of [true, false]) {
      show(s)
      U.uFront.value.set(500, l === 1 ? 0 : 1, l === 2 ? 1 : 0, 0.35); this.sky = s
      this.render(0)
    }
    show(false)
    U.uFront.value.copy(sun); this.sky = sky; Light.set(was)
    r.setRenderTarget(null); r.setClearColor(0x000000, 0); r.clear(true, false, false)
  }

  /** Matrices of what can be seen. A creature waiting for its night costs nothing. */
  private place(o: THREE.Object3D, force: boolean) {
    if (!o.visible) return
    if (o.matrixAutoUpdate) o.updateMatrix()
    if (o.matrixWorldNeedsUpdate || force) {
      if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix)
      o.matrixWorldNeedsUpdate = false; force = true
    }
    const c = o.children
    for (let i = 0; i < c.length; i++) this.place(c[i], force)
  }

  render(dt: number) {
    const r = this.renderer, cam = this.camera
    r.info.reset()
    Light.set(Light.fits())
    this.place(this.scene, false); this.place(this.fx, false)
    U.tShadow.value = this.rtS.depthTexture! // more than one stage may share the materials
    U.uTime.value += dt
    this.flash = Math.max(0, this.flash - dt * this.flashRate * Math.max(this.flash, 0.25))
    this.mComp.uniforms.uFlash.value = clamp(this.flash)
    this.shore.update(dt)

    // brightest lamps win a slot
    const all = this.sparks.length ? [...this.sparks, ...this.lamps] : this.lamps
    let lit = 0
    for (let i = 0; i < Math.min(MAX_LIGHTS, all.length); i++) {
      const l = all[i]
      if (this.lampsSeen && !this.lampsSeen(l)) continue
      U.uLightPos.value[lit].set(l.x, l.y, l.z, l.r)
      U.uLightCol.value[lit++].set(l.color[0], l.color[1], l.color[2]).multiplyScalar(l.power)
    }
    if (lit || this.wasLit) spreadLamps(lit)
    this.wasLit = lit > 0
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
    this.pass(this.comp(Light.now, this.sky), this.rtC)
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
