// WebGL2 renderer with HDR post-processing chain:
// [N8AO ambient occlusion | RenderPass] -> Unreal bloom -> lens -> ACES output + cinematic grade (one pass) -> SMAA/FXAA
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { N8AOPass } from 'n8ao';
import { LensPass } from './lens.js';

// Touch devices skip MSAA on the HDR target: their tile GPUs use render-to-texture multisampling,
// and the bloom pass blends back onto that target, which is where flicker shows up.
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

// Tone mapping and sRGB encoding (what three's OutputPass does) are folded into the grade, so the
// chain spends one full-resolution pass on them instead of two. Each sample is tone-mapped and
// encoded before grading, exactly as the separate passes did.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    toneMappingExposure: { value: 1 },
    // the lens pass's streak and glow, added here instead of in a pass of their own
    tStreak: { value: null },
    tGlow: { value: null },
    tDirt: { value: null },
    uStreak: { value: 0 },
    uDirt: { value: 0 },
    uStreakTint: { value: new THREE.Color(1, 1, 1) },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uVignette: { value: 0.55 },
    uGrain: { value: 0.035 },
    uCA: { value: 0.0025 },
    uSat: { value: 1.08 },
    uContrast: { value: 1.06 },
    uLift: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1, 0.95, 0.9) },
    uDesat: { value: 0 },
    uDamage: { value: 0 },
    uScan: { value: 0 },
  },
  vertexShader: /* glsl */ `
    precision highp float;
    uniform mat4 modelViewMatrix;
    uniform mat4 projectionMatrix;
    attribute vec3 position;
    attribute vec2 uv;
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    #ifdef LENS
      uniform sampler2D tStreak, tGlow, tDirt;
      uniform float uStreak, uDirt;
      uniform vec3 uStreakTint;
    #endif
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    vec3 outputOf(vec3 c){
      #ifdef ACES_FILMIC_TONE_MAPPING
        c = ACESFilmicToneMapping(c);
      #elif defined( AGX_TONE_MAPPING )
        c = AgXToneMapping(c);
      #elif defined( NEUTRAL_TONE_MAPPING )
        c = NeutralToneMapping(c);
      #elif defined( REINHARD_TONE_MAPPING )
        c = ReinhardToneMapping(c);
      #elif defined( LINEAR_TONE_MAPPING )
        c = LinearToneMapping(c);
      #endif
      #ifdef SRGB_TRANSFER
        c = sRGBTransferOETF(vec4(c, 1.0)).rgb;
      #endif
      return c;
    }
    uniform float uTime, uVignette, uGrain, uCA, uSat, uContrast, uFlash, uDesat, uDamage, uScan;
    uniform vec2 uRes;
    uniform vec3 uLift, uGain, uFlashColor;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 dc = vUv - 0.5;
      float r2 = dot(dc, dc);
      vec2 off = dc * r2 * uCA * 4.0;
      vec3 col;
      vec3 lens = vec3(0.0);
      #ifdef LENS
        lens = texture2D(tStreak, vUv).rgb * uStreakTint * uStreak + texture2D(tGlow, vUv).rgb * (0.15 + texture2D(tDirt, vUv).r * 1.6) * uDirt;
      #endif
      col.r = outputOf(texture2D(tDiffuse, vUv - off).rgb + lens).r;
      col.g = outputOf(texture2D(tDiffuse, vUv).rgb + lens).g;
      col.b = outputOf(texture2D(tDiffuse, vUv + off).rgb + lens).b;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat * (1.0 - uDesat));
      col = (col - 0.5) * uContrast + 0.5;
      col = col * uGain + uLift * (1.0 - col);
      float vig = smoothstep(0.95, 0.18, r2 * 1.7);
      col *= mix(1.0, vig, uVignette);
      // damage pulse (red edges when base is hit)
      col = mix(col, col * vec3(1.4, 0.35, 0.3) + vec3(0.12, 0.0, 0.0), uDamage * smoothstep(0.08, 0.5, r2));
      col += uFlashColor * uFlash;
      if (uScan > 0.0) col *= 1.0 - uScan * 0.08 * step(0.5, fract(gl_FragCoord.y * 0.5));
      col += (hash(vUv * uRes + fract(uTime) * 91.7) - 0.5) * uGrain;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

// shadowEvery: the sun's shadow map covers the whole (fixed) map, so it only needs redrawing when
// something moves; redrawing it every other frame halves the shadow pass for no visible change.
// lights: pooled point lights for muzzle flashes and blasts. Every light is paid for by every lit
// pixel, so the pools stay small.
export const QUALITY = {
  low: { ao: false, bloom: true, lens: false, bloomRes: 0.35, shadow: 1024, shadowEvery: 2, maxDPR: 1, aa: 'fxaa', lights: 2, particles: 0.5 },
  medium: { ao: false, bloom: true, bloomRes: 0.5, shadow: 2048, shadowEvery: 2, maxDPR: 1.25, aa: 'smaa', lights: 3, particles: 0.8 },
  high: { ao: true, aoHalf: true, bloom: true, bloomRes: 0.5, shadow: 2048, shadowEvery: 2, maxDPR: 1.25, aa: 'smaa', lights: 4, particles: 1 },
  ultra: { ao: true, aoHalf: false, bloom: true, bloomRes: 0.5, shadow: 4096, shadowEvery: 1, maxDPR: 2, aa: 'smaa', lights: 6, particles: 1 },
};
const LOWER = { ultra: 'high', high: 'medium', medium: 'low' };

const TONE_DEFINES = {
  [THREE.LinearToneMapping]: 'LINEAR_TONE_MAPPING',
  [THREE.ReinhardToneMapping]: 'REINHARD_TONE_MAPPING',
  [THREE.ACESFilmicToneMapping]: 'ACES_FILMIC_TONE_MAPPING',
  [THREE.AgXToneMapping]: 'AGX_TONE_MAPPING',
  [THREE.NeutralToneMapping]: 'NEUTRAL_TONE_MAPPING',
};

/** Output (tone mapping + colour space) and the cinematic grade in a single full-screen pass. */
class GradeOutputPass extends Pass {
  constructor() {
    super();
    this.uniforms = THREE.UniformsUtils.clone(GradeShader.uniforms);
    this.material = new THREE.RawShaderMaterial({ name: 'GradeOutput', uniforms: this.uniforms, vertexShader: GradeShader.vertexShader, fragmentShader: GradeShader.fragmentShader });
    this.fsQuad = new FullScreenQuad(this.material);
    this.key = null;
    this.lens = false;
  }

  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    const key = renderer.outputColorSpace + '|' + renderer.toneMapping + '|' + this.lens;
    if (this.key !== key) {
      this.key = key;
      const d = {};
      if (THREE.ColorManagement.getTransfer(renderer.outputColorSpace) === THREE.SRGBTransfer) d.SRGB_TRANSFER = '';
      if (TONE_DEFINES[renderer.toneMapping]) d[TONE_DEFINES[renderer.toneMapping]] = '';
      if (this.lens) d.LENS = '';
      this.material.defines = d;
      this.material.needsUpdate = true;
    }
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (!this.renderToScreen && this.clear) renderer.clear();
    this.fsQuad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: false,
    });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    this.qualityName = 'high';
    this.q = QUALITY.high;
    this.dprScale = 1;
    this.frameTimes = [];
    this.adaptTimer = 0;
    this.scene = null;
    this.camera = null;
    this.composer = null;
    this.grade = null;
    this.width = 1;
    this.height = 1;
  }

  get maxAnisotropy() {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  setScene(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.buildComposer();
  }

  setQuality(name) {
    this.qualityName = QUALITY[name] ? name : 'high';
    this.q = QUALITY[this.qualityName];
    this.dprScale = 1;
    this.failScale = 0;
    this.backoff = 0;
    this.raisedFrom = 0;
    this.sizeDirty = false;
    if (this.scene) this.buildComposer();
  }

  get pixelRatio() {
    return Math.min(window.devicePixelRatio || 1, this.q.maxDPR) * this.dprScale;
  }

  buildComposer() {
    const r = this.renderer;
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    r.setPixelRatio(this.pixelRatio);
    r.setSize(this.width, this.height, false);
    if (this.composer) {
      this.composer.passes.forEach((p) => p.dispose && p.dispose());
      this.composer.dispose();
    }
    const pr = this.pixelRatio;
    const w = Math.floor(this.width * pr), h = Math.floor(this.height * pr);
    // MSAA only where it is cheap: no AO pass, pixel ratio <= 1.25, not a touch device. EffectComposer
    // clones the target, so at High/Ultra (DPR up to 2) two 4x half-float targets would cost hundreds
    // of MB of bandwidth a frame; those presets use SMAA alone, as they do with AO.
    const msaa = !(this.q.ao && N8AOPass) && this.q.maxDPR <= 1.25 && !COARSE;
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: msaa ? 4 : 0,
    });
    const composer = new EffectComposer(r, rt);
    composer.setPixelRatio(1);
    composer.setSize(w, h);
    if (this.q.ao && N8AOPass) {
      const ao = new N8AOPass(this.scene, this.camera, w, h);
      ao.configuration.aoRadius = 2.2;
      ao.configuration.distanceFalloff = 1.2;
      ao.configuration.intensity = 2.6;
      ao.configuration.halfRes = !!this.q.aoHalf;
      ao.configuration.gammaCorrection = false;
      ao.configuration.color = new THREE.Color(0.02, 0.025, 0.04);
      ao.configuration.transparencyAware = true;
      ao.setQualityMode(this.q.aoHalf ? 'Low' : 'Medium');
      this.aoPass = ao;
      composer.addPass(ao);
    } else {
      this.aoPass = null;
      composer.addPass(new RenderPass(this.scene, this.camera));
    }
    if (this.q.bloom) {
      const bp = this.bloomParams || { strength: 0.42, radius: 0.5, threshold: 1.0 };
      const bloom = new UnrealBloomPass(new THREE.Vector2(w * this.q.bloomRes, h * this.q.bloomRes), bp.strength, bp.radius, bp.threshold);
      // one invalid (NaN or infinite) pixel from a stray effect would otherwise be smeared across the
      // frame by the blur chain as a black block; drop such pixels before they enter it
      const hp = bloom.materialHighPassFilter;
      hp.fragmentShader = hp.fragmentShader.replace(
        'vec4 texel = texture2D( tDiffuse, vUv );',
        'vec4 texel = texture2D( tDiffuse, vUv );\n\t\t\tif ( any( isnan( texel ) ) || any( isinf( texel ) ) ) texel = vec4( 0.0 );\n\t\t\ttexel = min( texel, vec4( 64.0 ) );'
      );
      hp.needsUpdate = true;
      this.bloom = bloom;
      composer.addPass(bloom);
      // anamorphic streaks and lens-dirt glow (not on the lowest preset)
      this.lens = null;
      if (this.q.lens !== false) {
        this.lens = new LensPass(w, h);
        this.lens.setParams(this.lensParams || {});
        composer.addPass(this.lens);
      }
    }
    const grade = new GradeOutputPass();
    if (this.lens) {
      this.lens.foldInto(grade.uniforms);
      grade.lens = true;
    }
    grade.uniforms.uRes.value.set(w, h);
    if (this.grade) {
      for (const k of ['uVignette', 'uGrain', 'uCA', 'uSat', 'uContrast', 'uDesat']) grade.uniforms[k].value = this.grade.uniforms[k].value;
      grade.uniforms.uLift.value.copy(this.grade.uniforms.uLift.value);
      grade.uniforms.uGain.value.copy(this.grade.uniforms.uGain.value);
    }
    this.grade = grade;
    composer.addPass(grade);
    if (this.q.aa === 'smaa') composer.addPass(new SMAAPass());
    else composer.addPass(new FXAAPass());
    this.composer = composer;
  }

  applySize() {
    const r = this.renderer;
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    const pr = this.pixelRatio;
    r.setPixelRatio(pr);
    r.setSize(this.width, this.height, false);
    const w = Math.floor(this.width * pr), h = Math.floor(this.height * pr);
    this.composer.setSize(w, h);
    this.grade.uniforms.uRes.value.set(w, h);
  }

  resize() {
    if (!this.scene) return;
    const w = window.innerWidth, h = window.innerHeight;
    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    if (this.composer) this.applySize();
    else this.buildComposer();
  }

  setBloom(p) {
    this.bloomParams = { strength: 0.42, radius: 0.5, threshold: 1.0, ...(p || {}) };
    if (this.bloom) {
      this.bloom.strength = this.bloomParams.strength;
      this.bloom.radius = this.bloomParams.radius;
      this.bloom.threshold = this.bloomParams.threshold;
    }
  }

  /** Lens look for the current theme: { streak, dirt, tint: [r,g,b], threshold }. */
  setLens(p) {
    this.lensParams = { streak: 0.35, dirt: 0.6, tint: [0.75, 0.9, 1.15], threshold: 1.6, ...(p || {}) };
    if (this.lens) this.lens.setParams(this.lensParams);
  }

  setGrade(opts) {
    if (!this.grade) return;
    const u = this.grade.uniforms;
    for (const [k, v] of Object.entries(opts)) {
      if (!u[k]) continue;
      if (u[k].value && u[k].value.set && Array.isArray(v)) u[k].value.set(...v);
      else u[k].value = v;
    }
  }

  render(dt, time) {
    if (!this.composer) return;
    // Resizing the canvas clears it, so a pending resolution change is applied before drawing.
    // Applied after drawing, the browser would present a blank (black) frame.
    if (this.sizeDirty) {
      this.sizeDirty = false;
      this.applySize();
    }
    this.renderer.info.reset();
    const sm = this.renderer.shadowMap;
    sm.autoUpdate = false;
    this.shadowFrame = ((this.shadowFrame || 0) + 1) % (this.q.shadowEvery || 1);
    if (this.shadowFrame === 0) sm.needsUpdate = true;
    this.grade.uniforms.uTime.value = time;
    this.composer.render(dt);
    this.adapt(dt);
  }

  /**
   * Dynamic resolution: drop render scale when frames are slow, recover when fast.
   * On a vsync-locked display frame times snap to 16.7 or 33.3 ms, so a scale that just misses
   * 60 fps reads as "slow" and the next one down reads as "fast"; without memory the scale would
   * bounce between them every few seconds. A scale that proved too slow is therefore not retried
   * until a back-off expires, and the back-off doubles each time (15 s up to 4 min).
   * If frames are still slow at the lowest scale, the preset itself steps down (Ultra to High to
   * Medium to Low) for the rest of the session, through onAutoQuality; the saved setting is kept.
   */
  adapt(dt) {
    if (this.lockScale) return;
    this.clock = (this.clock || 0) + dt;
    this.frameTimes.push(dt);
    if (this.frameTimes.length > 90) this.frameTimes.shift();
    this.adaptTimer += dt;
    if (this.adaptTimer < 2.5 || this.frameTimes.length < 60) return;
    this.adaptTimer = 0;
    const sorted = [...this.frameTimes].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length * 0.5)];
    const round = (v) => Math.round(v * 100) / 100;
    let next = this.dprScale;
    if (med > 1 / 48 && this.dprScale <= 0.7 + 1e-3 && LOWER[this.qualityName] && this.onAutoQuality && !this.lockQuality) {
      this.slowAtFloor = (this.slowAtFloor || 0) + 1;
      if (this.slowAtFloor >= 2) {
        this.slowAtFloor = 0;
        this.onAutoQuality(LOWER[this.qualityName]);
        return;
      }
    } else this.slowAtFloor = 0;
    if (med > 1 / 48 && this.dprScale > 0.7) {
      this.failScale = this.dprScale;
      this.backoff = Math.min(240, (this.backoff || 7.5) * 2);
      this.retryAt = this.clock + this.backoff;
      // a raise that failed straight away goes back to the scale that held; otherwise step down
      const raiseFailed = this.raisedFrom && this.clock - this.raisedAt < 8;
      next = raiseFailed ? this.raisedFrom : round(Math.max(0.7, this.dprScale - 0.15));
      this.raisedFrom = 0;
    } else if (med < 1 / 58 && this.dprScale < 1) {
      const up = round(Math.min(1, this.dprScale + 0.1));
      const blocked = this.failScale && this.clock < this.retryAt && up > this.failScale - 0.1 + 1e-3;
      if (!blocked) {
        this.raisedFrom = this.dprScale;
        this.raisedAt = this.clock;
        next = up;
      }
    }
    if (next !== this.dprScale) {
      this.dprScale = next;
      this.frameTimes.length = 0;
      this.sizeDirty = true;
    }
  }
}
