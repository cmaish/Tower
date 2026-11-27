// GPU-instanced billboard particle system (CPU simulated, struct-of-arrays).
// Two layers: additive (fire, sparks, glows) and alpha (smoke, dust, debris).
import * as THREE from 'three';
import { globalUniforms } from '../core/materials.js';

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iColor;
attribute vec4 iParams;   // size, rotation, cell, stretch
attribute vec3 iVel;
varying vec2 vUv;
varying vec4 vColor;
varying float vFog;
uniform float uAspect;
void main(){
  float size = iParams.x;
  float rot = iParams.y;
  float cell = iParams.z;
  float stretch = iParams.w;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  vec2 corner = position.xy;
  if (stretch < 0.0) {
    // ground-aligned quad (shockwaves, ripples)
    float c = cos(rot), s = sin(rot);
    vec2 r = vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y) * size;
    mv = modelViewMatrix * vec4(iPos + vec3(r.x, 0.0, r.y), 1.0);
  } else if (stretch > 0.0) {
    vec3 vv = (modelViewMatrix * vec4(iVel, 0.0)).xyz;
    vec2 d = vv.xy;
    float len = length(d);
    vec2 dir = len > 1e-4 ? d / len : vec2(1.0, 0.0);
    vec2 perp = vec2(-dir.y, dir.x);
    float L = size * 0.5 + len * stretch;
    mv.xy += dir * corner.x * L + perp * corner.y * size * 0.5;
  } else {
    float c = cos(rot), s = sin(rot);
    vec2 r = vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y);
    mv.xy += r * size;
  }
  gl_Position = projectionMatrix * mv;
  float cx = mod(cell, 4.0), cy = floor(cell / 4.0);
  vUv = (vec2(cx, 3.0 - cy) + (position.xy + 0.5)) / 4.0;
  vColor = iColor;
  vFog = -mv.z;
}`;

const FRAG_ADD = /* glsl */ `
uniform sampler2D tAtlas;
uniform vec3 fogColor; uniform float fogDensity;
varying vec2 vUv; varying vec4 vColor; varying float vFog;
void main(){
  vec4 t = texture2D(tAtlas, vUv);
  float f = 1.0 - exp(-fogDensity * fogDensity * vFog * vFog);
  vec3 c = vColor.rgb * t.rgb * t.a * vColor.a * (1.0 - f * 0.85);
  gl_FragColor = vec4(c, 0.0);
}`;

const FRAG_ALPHA = /* glsl */ `
uniform sampler2D tAtlas;
uniform vec3 fogColor; uniform float fogDensity;
varying vec2 vUv; varying vec4 vColor; varying float vFog;
void main(){
  vec4 t = texture2D(tAtlas, vUv);
  float a = t.a * vColor.a;
  if (a < 0.004) discard;
  vec3 c = vColor.rgb * t.rgb;
  float f = 1.0 - exp(-fogDensity * fogDensity * vFog * vFog);
  c = mix(c, fogColor, f);
  gl_FragColor = vec4(c, a);
}`;

class Layer {
  constructor(cap, additive, atlas, scene) {
    this.cap = cap;
    this.n = 0;
    // simulation state
    this.px = new Float32Array(cap * 3);
    this.vel = new Float32Array(cap * 3);
    this.life = new Float32Array(cap);
    this.age = new Float32Array(cap);
    this.s0 = new Float32Array(cap);
    this.s1 = new Float32Array(cap);
    this.c0 = new Float32Array(cap * 4);
    this.c1 = new Float32Array(cap * 4);
    this.rot = new Float32Array(cap);
    this.rotV = new Float32Array(cap);
    this.cell = new Float32Array(cap);
    this.stretch = new Float32Array(cap);
    this.grav = new Float32Array(cap);
    this.drag = new Float32Array(cap);
    this.fadeIn = new Float32Array(cap);
    this.ground = new Float32Array(cap);
    // gpu
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.attributes.position = quad.attributes.position;
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aPar = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aVel = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos);
    g.setAttribute('iColor', this.aCol);
    g.setAttribute('iParams', this.aPar);
    g.setAttribute('iVel', this.aVel);
    g.instanceCount = 0;
    this.geo = g;
    this.uniforms = {
      tAtlas: { value: atlas },
      fogColor: { value: new THREE.Color() },
      fogDensity: { value: 0 },
      uAspect: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: additive ? FRAG_ADD : FRAG_ALPHA,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.CustomBlending : THREE.NormalBlending,
    });
    if (additive) {
      mat.blendSrc = THREE.OneFactor;
      mat.blendDst = THREE.OneFactor;
      mat.blendEquation = THREE.AddEquation;
    }
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 20 : 10;
    scene.add(this.mesh);
  }

  spawn(o) {
    let i;
    if (this.n < this.cap) i = this.n++;
    else {
      // overwrite oldest-ish (random) to stay within budget
      i = Math.floor(Math.random() * this.cap);
    }
    const p = o.pos, v = o.vel;
    this.px[i * 3] = p.x;
    this.px[i * 3 + 1] = p.y;
    this.px[i * 3 + 2] = p.z;
    this.vel[i * 3] = v ? v.x : 0;
    this.vel[i * 3 + 1] = v ? v.y : 0;
    this.vel[i * 3 + 2] = v ? v.z : 0;
    this.life[i] = o.life ?? 1;
    this.age[i] = 0;
    this.s0[i] = o.size ?? 1;
    this.s1[i] = o.size1 ?? this.s0[i];
    const c0 = o.color ?? [1, 1, 1, 1], c1 = o.color1 ?? c0;
    for (let k = 0; k < 4; k++) {
      this.c0[i * 4 + k] = c0[k] ?? 1;
      this.c1[i * 4 + k] = c1[k] ?? 0;
    }
    this.rot[i] = o.rot ?? Math.random() * 6.28;
    this.rotV[i] = o.rotV ?? 0;
    this.cell[i] = o.cell ?? 0;
    this.stretch[i] = o.stretch ?? 0;
    this.grav[i] = o.gravity ?? 0;
    this.drag[i] = o.drag ?? 0;
    this.fadeIn[i] = o.fadeIn ?? 0;
    this.ground[i] = o.ground ?? -999;
  }

  kill(i) {
    const j = --this.n;
    if (i === j) return;
    const c3 = (a) => {
      a[i * 3] = a[j * 3];
      a[i * 3 + 1] = a[j * 3 + 1];
      a[i * 3 + 2] = a[j * 3 + 2];
    };
    const c4 = (a) => {
      a[i * 4] = a[j * 4];
      a[i * 4 + 1] = a[j * 4 + 1];
      a[i * 4 + 2] = a[j * 4 + 2];
      a[i * 4 + 3] = a[j * 4 + 3];
    };
    c3(this.px);
    c3(this.vel);
    c4(this.c0);
    c4(this.c1);
    for (const a of [this.life, this.age, this.s0, this.s1, this.rot, this.rotV, this.cell, this.stretch, this.grav, this.drag, this.fadeIn, this.ground]) a[i] = a[j];
  }

  update(dt, fog) {
    const P = this.aPos.array, C = this.aCol.array, Q = this.aPar.array, V = this.aVel.array;
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        this.kill(i);
        i--;
        continue;
      }
      const t = this.age[i] / this.life[i];
      const dr = Math.exp(-this.drag[i] * dt);
      const i3 = i * 3;
      this.vel[i3] *= dr;
      this.vel[i3 + 1] = this.vel[i3 + 1] * dr - this.grav[i] * dt;
      this.vel[i3 + 2] *= dr;
      this.px[i3] += this.vel[i3] * dt;
      this.px[i3 + 1] += this.vel[i3 + 1] * dt;
      this.px[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.px[i3 + 1] < this.ground[i]) {
        this.px[i3 + 1] = this.ground[i];
        this.vel[i3 + 1] *= -0.35;
        this.vel[i3] *= 0.6;
        this.vel[i3 + 2] *= 0.6;
      }
      this.rot[i] += this.rotV[i] * dt;
    }
    for (let i = 0; i < this.n; i++) {
      const t = this.age[i] / this.life[i];
      const i3 = i * 3, i4 = i * 4;
      P[i3] = this.px[i3];
      P[i3 + 1] = this.px[i3 + 1];
      P[i3 + 2] = this.px[i3 + 2];
      V[i3] = this.vel[i3];
      V[i3 + 1] = this.vel[i3 + 1];
      V[i3 + 2] = this.vel[i3 + 2];
      const fi = this.fadeIn[i] > 0 ? Math.min(1, t / this.fadeIn[i]) : 1;
      C[i4] = this.c0[i4] + (this.c1[i4] - this.c0[i4]) * t;
      C[i4 + 1] = this.c0[i4 + 1] + (this.c1[i4 + 1] - this.c0[i4 + 1]) * t;
      C[i4 + 2] = this.c0[i4 + 2] + (this.c1[i4 + 2] - this.c0[i4 + 2]) * t;
      C[i4 + 3] = (this.c0[i4 + 3] + (this.c1[i4 + 3] - this.c0[i4 + 3]) * t) * fi;
      // ease-out growth
      const g = 1 - (1 - t) * (1 - t);
      Q[i4] = this.s0[i] + (this.s1[i] - this.s0[i]) * g;
      Q[i4 + 1] = this.rot[i];
      Q[i4 + 2] = this.cell[i];
      Q[i4 + 3] = this.stretch[i];
    }
    this.geo.instanceCount = this.n;
    for (const a of [this.aPos, this.aCol, this.aPar, this.aVel]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
    if (fog) {
      this.uniforms.fogColor.value.copy(fog.color);
      this.uniforms.fogDensity.value = fog.density;
    }
  }
}

export class Particles {
  constructor(scene, atlas, budget = 1) {
    this.scene = scene;
    this.add = new Layer(Math.floor(5000 * budget), true, atlas, scene);
    this.alpha = new Layer(Math.floor(4000 * budget), false, atlas, scene);
    this.budget = budget;
  }
  emit(o) {
    (o.additive ? this.add : this.alpha).spawn(o);
  }
  update(dt) {
    this.add.update(dt, this.scene.fog);
    this.alpha.update(dt, this.scene.fog);
  }
  clear() {
    this.add.n = 0;
    this.alpha.n = 0;
  }
  get count() {
    return this.add.n + this.alpha.n;
  }
}
