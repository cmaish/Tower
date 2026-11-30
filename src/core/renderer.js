// WebGL2 renderer with HDR post-processing chain:
// [N8AO ambient occlusion | RenderPass] -> Unreal bloom -> ACES output -> cinematic grade -> SMAA/FXAA
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { N8AOPass } from 'n8ao';
import { LensPass } from './lens.js';

// Touch devices skip MSAA on the HDR target: their tile GPUs use render-to-texture multisampling,
// and the bloom pass blends back onto that target, which is where flicker shows up.
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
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
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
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
      col.r = texture2D(tDiffuse, vUv - off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv + off).b;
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

export const QUALITY = {
  low: { ao: false, bloom: true, lens: false, bloomRes: 0.35, shadow: 1024, maxDPR: 1, aa: 'fxaa', lights: 2, particles: 0.5 },
  medium: { ao: false, bloom: true, bloomRes: 0.5, shadow: 2048, maxDPR: 1.25, aa: 'smaa', lights: 4, particles: 0.8 },
  high: { ao: true, aoHalf: true, bloom: true, bloomRes: 0.5, shadow: 4096, maxDPR: 1.5, aa: 'smaa', lights: 6, particles: 1 },
  ultra: { ao: true, aoHalf: false, bloom: true, bloomRes: 0.5, shadow: 4096, maxDPR: 2, aa: 'smaa', lights: 8, particles: 1 },
};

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
    composer.addPass(new OutputPass());
    const grade = new ShaderPass(GradeShader);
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
    if (med > 1 / 40 && this.dprScale > 0.55) {
      this.failScale = this.dprScale;
      this.backoff = Math.min(240, (this.backoff || 7.5) * 2);
      this.retryAt = this.clock + this.backoff;
      // a raise that failed straight away goes back to the scale that held; otherwise step down
      const raiseFailed = this.raisedFrom && this.clock - this.raisedAt < 8;
      next = raiseFailed ? this.raisedFrom : round(Math.max(0.55, this.dprScale - 0.15));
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
