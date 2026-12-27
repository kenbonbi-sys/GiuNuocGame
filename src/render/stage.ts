/**
 * Frame pipeline:
 *   shadow map -> opaque scene (light + info + depth) -> the same scene mirrored in the sea, at half size
 *   -> air (corners, mist, halos of lamps, at half size) -> composite (sea, sky, air laid over the scene)
 *   -> effects scene on top -> bloom -> film curve -> FXAA -> screen
 * Everything up to the film curve is an amount of light, linear and without a ceiling; only the curve turns it into colours.
 */
import * as THREE from 'three'
import { LITE, Light, SUN_FAR, SUN_NEAR, SUN_SPAN, U, initShared, spreadLamps, type UberMaterial, MAX_LIGHTS } from './uber.ts'
import { bakeSkins } from './skins.ts'
import { AIR, AIR_SMOOTH, COMPOSITE, FULL_VERT, BLOOM_PRE, BLOOM_DOWN, BLOOM_UP, MERGE, FXAA } from './composite.glsl.ts'
import { Shore } from './shore.ts'
import { clamp, damp } from '../core/math.ts'

THREE.ColorManagement.enabled = false

/** how much the square of the sun's shadows grows at a time */
const STEP = 1.15

type V3 = [number, number, number]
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
  /** the horizon can be in the picture; found out every frame */
  private sky = true
  bloom = 0.55
  /** the sea shows the world upside down. Say false while no water is in the picture: the whole pass is left out */
  mirror = true
  /** the middle and half the side of the square on which the sun throws shadows. Over a wide land it goes along with the camera; wider is coarser, and beyond 80 the light no longer reaches its corners */
  sunAt = { x: 0, z: 0, span: SUN_SPAN }
  /** distance to dry land, for the sea and for what fx/ prints on it; see `setShore` */
  readonly tShore: { value: THREE.Texture } = { value: this.shore.tex }
  width = 1
  height = 1

  private rtG!: THREE.WebGLRenderTarget
  private rtC!: THREE.WebGLRenderTarget
  private rtL!: THREE.WebGLRenderTarget
  /** corners, mist and halos; the same made smooth; the mirrored world */
  private rtA!: THREE.WebGLRenderTarget
  private rtB!: THREE.WebGLRenderTarget
  private rtM!: THREE.WebGLRenderTarget
  private skins: THREE.WebGLArrayRenderTarget
  private below = new THREE.PerspectiveCamera()
  private mips: THREE.WebGLRenderTarget[] = []
  private rtS: THREE.WebGLRenderTarget
  private sunCam = new THREE.OrthographicCamera(-SUN_SPAN, SUN_SPAN, SUN_SPAN, -SUN_SPAN, SUN_NEAR, SUN_FAR)
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private mComp: THREE.ShaderMaterial
  /** the ink and water pass in all its editions, by light and sky */
  private comps = new Map<string, THREE.ShaderMaterial>()
  private card = false
  private mAir: THREE.ShaderMaterial
  private mSmooth: THREE.ShaderMaterial
  private mPre: THREE.ShaderMaterial
  private mDown: THREE.ShaderMaterial
  private mUp: THREE.ShaderMaterial
  private mMerge: THREE.ShaderMaterial
  private mFxaa: THREE.ShaderMaterial
  /** what wears another coat while the shadows are drawn: the thing, its own material, shape and number of copies */
  private swapped: { m: THREE.Mesh[]; mat: (THREE.Material | THREE.Material[])[]; geo: THREE.BufferGeometry[]; n: number[] } = { m: [], mat: [], geo: [], n: [] }
  /** what is left out of one pass */
  private away: THREE.Object3D[] = []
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
    // asking every shader for its complaints holds up the first visit by seconds: only when they are wanted, with ?shader in the address
    this.renderer.debug.checkShaderErrors = location.search.includes('shader')
    this.renderer.autoClear = false
    this.renderer.info.autoReset = false
    // matrices are worked out once a frame, below, and not for what is hidden
    for (const s of [this.scene, this.fx]) { s.matrixWorldAutoUpdate = false; s.matrixAutoUpdate = false }

    this.skins = bakeSkins(this.renderer, LITE ? 256 : 512)
    this.rtS = new THREE.WebGLRenderTarget(shadow, shadow, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    const sd = new THREE.DepthTexture(shadow, shadow, THREE.UnsignedIntType)
    sd.compareFunction = THREE.LessEqualCompare
    sd.minFilter = sd.magFilter = THREE.LinearFilter
    this.rtS.depthTexture = sd
    U.tShadow.value = sd

    const light = { uTime: U.uTime, uFront: U.uFront, uFrontAt: U.uFrontAt, tNoise: U.tNoise, uWaterY: U.uWaterY, uSun: U.uSun, uKeyD: U.uKeyD, uKeyN: U.uKeyN, uSkyD: U.uSkyD, uSkyN: U.uSkyN, uLowD: U.uLowD, uLowN: U.uLowN, uStorm: U.uStorm }
    const scene = { tInfo: { value: null }, tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uReach: { value: new THREE.Vector2() } }
    this.mComp = full(COMPOSITE, {
      ...light, ...scene, tSkin: U.tSkin, tCol: { value: null }, tAir: { value: null }, tHalo: { value: null }, tMirror: { value: null },
      tShore: this.tShore, uShore: U.uShore, uShoreAt: U.uShoreAt, uMirVP: { value: new THREE.Matrix4() }, uMirror: { value: 0 },
      uPx: { value: new THREE.Vector2() }, uAirPx: { value: new THREE.Vector2() }, uInk: { value: 1.5 }, uFlash: { value: 0 },
      uFlashCol: { value: new THREE.Vector3(1, 0.95, 0.8) }, uDusk: { value: 0 },
      uDisc: { value: new THREE.Vector3(0.2, 0.2, 0.075) },
      uPlain: { value: new THREE.Vector4(0, 0, 0, 0) },
      uGrade: { value: new THREE.Vector3(1, 1, 1) },
    })
    const u = this.mComp.uniforms
    this.mAir = full(AIR, { ...light, ...scene, uEye: { value: new THREE.Matrix3() }, uShadowMat: U.uShadowMat, tShadow: U.tShadow, uLightPos: U.uLightPos, uLightCol: U.uLightCol, uLit: { value: 0 }, uDamp: { value: 0.0065 } })
    this.mAir.defines = { LIGHT: 0 }
    this.mSmooth = full(AIR_SMOOTH, { tIn: { value: null }, uPx: u.uAirPx })
    this.fxU = {
      uTime: U.uTime, uFront: U.uFront, uFrontAt: U.uFrontAt, tNoise: U.tNoise, uWaterY: U.uWaterY, uStorm: U.uStorm, tDepth: u.tDepth,
      uInvVP: u.uInvVP, uCam: u.uCam, uPx: u.uPx, tBand: U.tBand, tFace: U.tFace,
    }
    this.mPre = full(BLOOM_PRE, { tIn: { value: null }, uPx: { value: new THREE.Vector2() } })
    this.mDown = full(BLOOM_DOWN, { tIn: { value: null }, uPx: { value: new THREE.Vector2() } })
    this.mUp = full(BLOOM_UP, { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } })
    this.mUp.blending = THREE.CustomBlending
    this.mUp.blendSrc = this.mUp.blendDst = THREE.OneFactor
    this.mMerge = full(MERGE, { tIn: { value: null }, tBloom: { value: null }, uBloom: { value: 0.9 }, uVig: { value: 0.2 }, uLit: { value: 1 }, uRes: { value: new THREE.Vector2() } })
    if (card) this.mMerge.defines = { CARD: 1 }
    this.mFxaa = full(FXAA, { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uSharp: { value: 0 } })
    this.quad.frustumCulled = false; this.quad.matrixAutoUpdate = false
  }

  get storm() { return U.uStorm }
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
    for (const r of [this.rtG, this.rtC, this.rtL, this.rtA, this.rtB, this.rtM, ...this.mips]) r?.dispose()
    const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
    this.rtG = new THREE.WebGLRenderTarget(w, h, { count: 2, depthBuffer: true, type: THREE.HalfFloatType, ...near })
    this.rtG.textures[1].type = THREE.UnsignedByteType
    this.rtG.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType)
    this.rtG.textures[0].minFilter = this.rtG.textures[0].magFilter = THREE.LinearFilter
    this.rtC = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType })
    this.rtL = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false })
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1), mk = LITE ? 3 : 2
    this.rtA = new THREE.WebGLRenderTarget(hw, hh, { count: 2, depthBuffer: false, type: THREE.HalfFloatType, ...near })
    this.rtA.textures[1].minFilter = this.rtA.textures[1].magFilter = THREE.LinearFilter
    this.rtB = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false, type: THREE.HalfFloatType })
    this.rtM = new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / mk)), Math.max(2, Math.round(h / mk)), { count: 2, depthBuffer: true, type: THREE.HalfFloatType })
    // its second half is never read. It is there because some drivers build every shader anew for a target of another make
    this.rtM.textures[1].type = THREE.UnsignedByteType
    this.mips = []
    let mw = w, mh = h
    for (let i = 0; i < 5; i++) {
      mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1)
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { depthBuffer: false, type: THREE.HalfFloatType }))
    }
    const c = this.mComp.uniforms
    c.tCol.value = this.rtG.textures[0]; c.tInfo.value = this.rtG.textures[1]; c.tDepth.value = this.rtG.depthTexture
    c.uPx.value.set(1 / w, 1 / h); c.uAirPx.value.set(1 / hw, 1 / hh)
    c.tAir.value = this.rtB.texture; c.tHalo.value = this.rtA.textures[1]; c.tMirror.value = this.rtM.textures[0]
    this.mSmooth.uniforms.tIn.value = this.rtA.textures[0]
    c.uInk.value = Math.max(0.9, (h / 1080) * 1.45)
    this.mFxaa.uniforms.uPx.value.set(1 / w, 1 / h)
    this.mFxaa.uniforms.uSharp.value = w < W ? 0.55 * Math.min(1, (1 - w / W) * 3) : 0
    this.mMerge.uniforms.uRes.value.set(w, h)
  }

  /**
   * The distance to dry land comes from elsewhere and over another square: its middle, its side, and the distance that
   * full white stands for. null: back to the stage's own. It is one square for all stages.
   */
  setShore(tex: THREE.Texture | null, x = 0, z = 0, side = 160, max = 20) {
    this.tShore.value = tex ?? this.shore.tex
    U.uShore.value.set(x, z, side, max); U.uShoreAt.value.set(0, 0, 0)
  }

  private pass(m: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = m
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.quad, this.flat)
  }

  private shadows() {
    const s = U.uSun.value, c = this.sunCam, a = this.sunAt
    // under a gliding zoom every edge would crawl: the square grows in steps
    const span = SUN_SPAN * STEP ** Math.ceil(Math.log(a.span / SUN_SPAN) / Math.log(STEP) - 0.02)
    if (c.right !== span) { c.right = c.top = span; c.left = c.bottom = -span; c.updateProjectionMatrix() }
    U.uSunK.value = SUN_SPAN / span
    c.position.copy(s).multiplyScalar(95)
    c.up.set(0, 1, 0)
    c.lookAt(0, 2, 0)
    c.updateMatrixWorld()
    if (a.x || a.z) {
      // it moves by whole texels, counted along its own two sides, so that a shadow keeps its outline
      const e = c.matrixWorld.elements, t = (2 * span) / this.rtS.width, r = a.x * e[0] + a.z * e[2], u = a.x * e[4] + a.z * e[6], dr = Math.round(r / t) * t - r, du = Math.round(u / t) * t - u
      c.position.x += a.x + e[0] * dr + e[4] * du; c.position.y += e[1] * dr + e[5] * du; c.position.z += a.z + e[2] * dr + e[6] * du
      c.updateMatrixWorld()
    }
    U.uShadowMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    this.swap()
    this.renderer.setRenderTarget(this.rtS)
    this.renderer.clear(true, true, false)
    this.renderer.render(this.scene, c)
    this.unswap()
  }
  /**
   * Things may say in their userData how they throw a shadow: `shade` a simpler shape for it, `noShade` none at all, and
   * `shadeMax`, for crowds, only the first so many copies (put the nearest first).
   */
  private swap(o: THREE.Object3D = this.scene) {
    if (!o.visible) return
    const d = o.userData, m = o as THREE.InstancedMesh, s = this.swapped
    if (d.noShade) { o.visible = false; this.away.push(o); return }
    if (m.isMesh) {
      s.m.push(m); s.mat.push(m.material); s.geo.push(m.geometry); s.n.push(m.count)
      if (d.shade) m.geometry = d.shade
      if (d.shadeMax < m.count) m.count = d.shadeMax
      const k = (m.material as UberMaterial).userData?.depth
      if (k) m.material = k
    }
    const c = o.children
    for (let i = 0; i < c.length; i++) this.swap(c[i])
  }
  private unswap() {
    const s = this.swapped
    for (let i = 0; i < s.m.length; i++) { const m = s.m[i] as THREE.InstancedMesh; m.material = s.mat[i]; m.geometry = s.geo[i]; if (m.isInstancedMesh) m.count = s.n[i] }
    s.m.length = s.mat.length = s.geo.length = s.n.length = 0
    this.back()
  }
  /** Leaves out of the mirror what says `noMirror`. */
  private blind(o: THREE.Object3D) {
    if (!o.visible) return
    if (o.userData.noMirror) { o.visible = false; this.away.push(o); return }
    const c = o.children
    for (let i = 0; i < c.length; i++) this.blind(c[i])
  }
  private back() { const a = this.away; for (let i = 0; i < a.length; i++) a[i].visible = true; a.length = 0 }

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
   * `slow`: one thing after the other with a breath in between, for when somebody is looking at the page meanwhile.
   */
  async warm(slow = false) {
    const r = this.renderer, hidden: THREE.Object3D[] = [], was = Light.now, sun = U.uFront.value.clone()
    for (const s of [this.scene, this.fx]) s.traverse(o => { if (!o.visible) hidden.push(o) })
    const show = (v: boolean) => { for (const o of hidden) o.visible = v }
    const quads = new THREE.Scene(), put = (m: THREE.Material) => quads.add(new THREE.Mesh(this.quad.geometry, m))
    for (const l of [0, 1, 2] as const) for (const s of [true, false]) put(this.comp(l, s))
    for (const m of [this.mAir, this.mSmooth, this.mPre, this.mDown, this.mUp, this.mMerge, this.mFxaa]) put(m)
    // all of them at once: where the browser can, it compiles on several threads
    show(true)
    for (const l of [0, 1, 2] as const) { Light.set(l); r.compile(this.scene, this.camera) }
    this.swap(); r.compile(this.scene, this.camera); this.unswap()
    r.compile(this.fx, this.camera); r.compile(quads, this.flat)
    show(false)
    const ready = () => (r.info.programs as unknown as { isReady(): boolean }[]).every(p => p.isReady())
    for (const end = performance.now() + 9000; !ready() && performance.now() < end; ) await new Promise(done => setTimeout(done, 12))
    performance.mark('bien dich nen')
    if (slow) await this.singly()
    // some drivers finish the work only when a shader first draws into its real target
    for (const l of [0, 1, 2] as const) for (const s of [true, false]) {
      show(s)
      U.uFront.value.set(500, l === 1 ? 0 : 1, l === 2 ? 1 : 0, 0.35)
      this.render(0, s)
    }
    show(false)
    await this.drawn()
    U.uFront.value.copy(sun); Light.set(was)
    r.setRenderTarget(null); r.setClearColor(0x000000, 0); r.clear(true, false, false)
  }

  /**
   * On Windows a shader that paints into two pictures at once is built a second time when it first does so, and never two
   * at a time. Here every such first time gets a frame of its own, so that the page can still answer in between.
   */
  private async singly() {
    const r = this.renderer, all: [THREE.Object3D, boolean][] = [], done = new Set<unknown>(), one: THREE.Mesh[] = []
    this.scene.traverse(o => { all.push([o, o.visible]); const m = o as THREE.InstancedMesh; if (m.isMesh && (!m.isInstancedMesh || m.count > 0)) one.push(m) })
    for (const [o] of all) o.visible = !(o as THREE.Mesh).isMesh
    // what the shaders read has to be there, or the card refuses to draw at all
    for (const t of [this.rtS, this.rtM, this.rtG]) { r.setRenderTarget(t); r.clear(true, true, false) }
    for (const l of [0, 1, 2] as const) {
      Light.set(l)
      for (const m of one) {
        const k = (r.properties.get(m.material as THREE.Material) as { programs?: Map<string, unknown> }).programs
        const key = `${l} ${(m.material as THREE.Material).uuid} ${(m as unknown as THREE.InstancedMesh).isInstancedMesh ?? false}`
        if (!k || done.has(key)) continue
        done.add(key)
        m.visible = true
        r.setRenderTarget(this.rtG); r.render(this.scene, this.camera)
        m.visible = false
        await this.drawn()
      }
    }
    for (const [o, v] of all) o.visible = v
  }

  /** Waits until the card has really finished all it was given: a shader it is still building would otherwise hold up the game later. */
  private async drawn() {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!mark) return
    gl.flush()
    for (const end = performance.now() + 9000; gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() < end; ) await new Promise(done => setTimeout(done, 8))
    gl.deleteSync(mark)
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

  /** What the hour and the weather make of the light, and of the air it goes through. */
  private light() {
    const dusk = this.dusk.value, storm = U.uStorm.value, mix = (v: THREE.Vector3, a: V3, b: V3, k: number) => v.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k)
    mix(U.uKeyD.value, [3.05, 2.5, 1.78], [3.3, 1.42, 0.5], dusk); mix(U.uSkyD.value, [0.5, 0.68, 0.96], [0.5, 0.44, 0.66], dusk); mix(U.uLowD.value, [0.36, 0.31, 0.22], [0.3, 0.19, 0.13], dusk)
    const f = U.uFront.value, night = f.x > 60 ? f.y : f.z
    this.mAir.uniforms.uDamp.value = 0.0026 + 0.0042 * Math.max(dusk, night) + 0.003 * night * storm
    mix(U.uKeyN.value, [0.6, 0.86, 1.42], [0.42, 0.61, 0.96], storm); mix(U.uSkyN.value, [0.1, 0.165, 0.31], [0.08, 0.125, 0.215], storm); mix(U.uLowN.value, [0.055, 0.062, 0.082], [0.045, 0.05, 0.064], storm)
  }

  /** The world as the sea sees it: the camera mirrored in the surface, and nothing drawn that lies under it. */
  private reflect() {
    const cam = this.camera, m = this.below, y = U.uWaterY.value, e = cam.matrixWorld.elements, c = this.mComp.uniforms
    this.eye.set(e[12], e[13], e[14])
    c.uMirror.value = 0
    if (!this.mirror || this.card || this.eye.y < y + 0.2) return
    m.position.set(e[12], 2 * y - e[13], e[14])
    m.up.set(e[4], -e[5], e[6])
    m.lookAt(e[12] - e[8], 2 * y - e[13] + e[9], e[14] - e[10])
    m.updateMatrixWorld()
    m.projectionMatrix.copy(cam.projectionMatrix)
    c.uMirVP.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse)
    // the near side of what is drawn is laid along the water (E. Lengyel)
    this.plane.set(this.up, -(y - 0.06)).applyMatrix4(m.matrixWorldInverse)
    const p = this.plane, P = m.projectionMatrix.elements, q = this.corner.set((Math.sign(p.normal.x) + P[8]) / P[0], (Math.sign(p.normal.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14])
    const k = 2 / (p.normal.x * q.x + p.normal.y * q.y + p.normal.z * q.z + p.constant * q.w)
    P[2] = p.normal.x * k; P[6] = p.normal.y * k; P[10] = p.normal.z * k + 1; P[14] = p.constant * k
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert()
    const r = this.renderer
    r.setRenderTarget(this.rtM)
    // an amount of light is never below nought, so this says: nothing here
    r.setClearColor(0x000000, -1); r.clear(true, true, false)
    this.blind(this.scene)
    r.render(this.scene, m)
    this.back()
    c.uMirror.value = 1
  }
  private eye = new THREE.Vector3()
  private up = new THREE.Vector3(0, 1, 0)
  private plane = new THREE.Plane()
  private corner = new THREE.Vector4()

  /** `sky`: only for warming up; otherwise the camera tells */
  render(dt: number, sky?: boolean) {
    const r = this.renderer, cam = this.camera
    r.info.reset()
    Light.set(Light.fits())
    this.place(this.scene, false); this.place(this.fx, false)
    // more than one stage may share the materials
    U.tShadow.value = this.rtS.depthTexture!; U.tShade.value = this.rtS.texture; U.tSkin.value = this.skins.texture
    this.light()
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
    if (this.frame % (LITE ? 2 : 1) === 0 || sky !== undefined) this.reflect()

    const c = this.mComp.uniforms, w = cam.matrixWorld.elements
    // the top of the picture against the horizon
    this.sky = sky ?? Math.asin(clamp(-w[9], -1, 1)) + (cam.fov * Math.PI) / 360 > -0.03
    c.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert()
    c.uCam.value.copy(cam.position)
    c.uReach.value.set(cam.projectionMatrix.elements[0] / 2, cam.projectionMatrix.elements[5] / 2)
    if (!this.card) {
      const a = this.mAir.uniforms
      a.uEye.value.setFromMatrix4(cam.matrixWorld); a.uLit.value = lit
      this.pass(this.mAir, this.rtA); this.pass(this.mSmooth, this.rtB)
    }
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
