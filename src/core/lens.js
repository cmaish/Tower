// Afterlight lens: anamorphic streaks and lens-dirt glow, composited after bloom in linear HDR.
// Bright pixels are extracted at a quarter of the resolution, smeared horizontally into long
// streaks over two passes, and added back tinted; a soft wide glow, masked by a procedural
// lens-dirt texture, adds the smudged-glass look of a camera pointed at bright lights.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BRIGHT = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, uThreshold: { value: 1.6 }, uTexel: { value: new THREE.Vector2() } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uThreshold; uniform vec2 uTexel; varying vec2 vUv;
    vec3 pick(vec2 uv){
      vec3 c = texture2D(tDiffuse, uv).rgb;
      if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
      c = min(c, vec3(40.0));
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      return c * smoothstep(uThreshold, uThreshold * 2.2, l);
    }
    void main(){
      // 4-tap box downsample keeps small lights from flickering in and out
      vec3 c = pick(vUv + uTexel * vec2(-0.5, -0.5)) + pick(vUv + uTexel * vec2(0.5, -0.5))
             + pick(vUv + uTexel * vec2(-0.5, 0.5)) + pick(vUv + uTexel * vec2(0.5, 0.5));
      gl_FragColor = vec4(c * 0.25, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
});

const STREAK = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, uStep: { value: new THREE.Vector2() }, uV: { value: new THREE.Vector2() } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uStep, uV; varying vec2 vUv;
    vec3 tap(vec2 uv){ return texture2D(tDiffuse, uv).rgb * 0.5 + (texture2D(tDiffuse, uv + uV).rgb + texture2D(tDiffuse, uv - uV).rgb) * 0.25; }
    void main(){
      vec3 s = tap(vUv);
      float wsum = 1.0;
      for (int i = 1; i <= 8; i++) {
        float w = exp(-float(i) * 0.5);
        s += (tap(vUv + uStep * float(i)) + tap(vUv - uStep * float(i))) * w;
        wsum += 2.0 * w;
      }
      gl_FragColor = vec4(s / wsum, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
});

const GLOW = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, uStep: { value: new THREE.Vector2() } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uStep; varying vec2 vUv;
    void main(){
      vec3 s = vec3(0.0);
      for (int x = -3; x <= 3; x++) for (int y = -3; y <= 3; y++) s += texture2D(tDiffuse, vUv + uStep * vec2(float(x), float(y))).rgb;
      gl_FragColor = vec4(s / 49.0, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
});

const COMPOSITE = new THREE.ShaderMaterial({
  uniforms: {
    tDiffuse: { value: null },
    tStreak: { value: null },
    tGlow: { value: null },
    tDirt: { value: null },
    uStreak: { value: 0.35 },
    uStreakTint: { value: new THREE.Color(0.75, 0.9, 1.15) },
    uDirt: { value: 0.6 },
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tStreak, tGlow, tDirt; uniform float uStreak, uDirt; uniform vec3 uStreakTint; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 streak = texture2D(tStreak, vUv).rgb;
      vec3 glow = texture2D(tGlow, vUv).rgb;
      float dirt = texture2D(tDirt, vUv).r;
      c += streak * uStreakTint * uStreak;
      c += glow * (0.15 + dirt * 1.6) * uDirt;
      gl_FragColor = vec4(c, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
});

/** A procedural lens-dirt mask: soft smudges and a few rings, mostly near the edges of the frame. */
function makeDirtTexture(size = 256) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const x = cv.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, size, size);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const px = rnd() * size, py = rnd() * size;
    const edge = Math.min(1, Math.hypot(px / size - 0.5, py / size - 0.5) * 2.2);
    const r = 4 + rnd() * size * 0.09;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const a = (0.08 + rnd() * 0.25) * (0.35 + edge);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(px, py, r, 0, Math.PI * 2);
    x.fill();
  }
  x.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    const px = rnd() * size, py = rnd() * size, r = 10 + rnd() * 30;
    x.strokeStyle = `rgba(255,255,255,${0.06 + rnd() * 0.08})`;
    x.beginPath();
    x.arc(px, py, r, 0, Math.PI * 2);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export class LensPass extends Pass {
  constructor(w, h) {
    super();
    const opts = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rtBright = new THREE.WebGLRenderTarget(1, 1, opts);
    this.rtA = new THREE.WebGLRenderTarget(1, 1, opts);
    this.rtB = new THREE.WebGLRenderTarget(1, 1, opts);
    this.rtGlow = new THREE.WebGLRenderTarget(1, 1, opts);
    this.bright = BRIGHT.clone();
    this.streak = STREAK.clone();
    this.glow = GLOW.clone();
    this.comp = COMPOSITE.clone();
    this.comp.uniforms.tDirt.value = makeDirtTexture();
    this.quad = new FullScreenQuad(null);
    this.setSize(w, h);
  }

  /** streak and dirt strengths, streak tint and the brightness that starts to streak */
  setParams({ streak, dirt, tint, threshold } = {}) {
    if (streak !== undefined) this.comp.uniforms.uStreak.value = streak;
    if (dirt !== undefined) this.comp.uniforms.uDirt.value = dirt;
    if (tint) this.comp.uniforms.uStreakTint.value.set(tint[0], tint[1], tint[2]);
    if (threshold !== undefined) this.bright.uniforms.uThreshold.value = threshold;
  }

  setSize(w, h) {
    this.w = Math.max(4, Math.floor(w / 4));
    this.h = Math.max(4, Math.floor(h / 4));
    for (const rt of [this.rtBright, this.rtA, this.rtB]) rt.setSize(this.w, this.h);
    this.rtGlow.setSize(Math.max(2, this.w >> 1), Math.max(2, this.h >> 1));
  }

  /**
   * Fold the composite into a later full-screen pass (the grade): that pass adds the streak and
   * glow itself, so this pass only does its quarter-resolution work and passes the frame through.
   */
  foldInto(uniforms) {
    this.fold = uniforms;
    this.needsSwap = false;
  }

  render(renderer, writeBuffer, readBuffer) {
    const q = this.quad;
    const run = (mat, target) => {
      q.material = mat;
      renderer.setRenderTarget(target);
      q.render(renderer);
    };
    this.bright.uniforms.tDiffuse.value = readBuffer.texture;
    this.bright.uniforms.uTexel.value.set(1 / readBuffer.width, 1 / readBuffer.height);
    run(this.bright, this.rtBright);
    // two horizontal passes, the second four times wider: one long, smooth streak
    this.streak.uniforms.tDiffuse.value = this.rtBright.texture;
    this.streak.uniforms.uStep.value.set(2.5 / this.w, 0);
    this.streak.uniforms.uV.value.set(0, 1 / this.h);
    run(this.streak, this.rtA);
    this.streak.uniforms.tDiffuse.value = this.rtA.texture;
    this.streak.uniforms.uStep.value.set(9 / this.w, 0);
    this.streak.uniforms.uV.value.set(0, 0.5 / this.h);
    run(this.streak, this.rtB);
    this.glow.uniforms.tDiffuse.value = this.rtBright.texture;
    this.glow.uniforms.uStep.value.set(3 / this.w, 3 / this.h);
    run(this.glow, this.rtGlow);
    if (this.fold) {
      const f = this.fold, c = this.comp.uniforms;
      f.tStreak.value = this.rtB.texture;
      f.tGlow.value = this.rtGlow.texture;
      f.tDirt.value = c.tDirt.value;
      f.uStreak.value = c.uStreak.value;
      f.uDirt.value = c.uDirt.value;
      f.uStreakTint.value.copy(c.uStreakTint.value);
      return;
    }
    this.comp.uniforms.tDiffuse.value = readBuffer.texture;
    this.comp.uniforms.tStreak.value = this.rtB.texture;
    this.comp.uniforms.tGlow.value = this.rtGlow.texture;
    q.material = this.comp;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    q.render(renderer);
  }

  dispose() {
    for (const rt of [this.rtBright, this.rtA, this.rtB, this.rtGlow]) rt.dispose();
    for (const m of [this.bright, this.streak, this.glow, this.comp]) m.dispose();
    this.comp.uniforms.tDirt.value.dispose();
    this.quad.dispose();
  }
}
