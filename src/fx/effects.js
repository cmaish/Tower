// High level visual effects: explosions, muzzle flashes, tracers, beams, lightning,
// shockwaves, scorch decals, pooled dynamic lights and screen feedback.
import * as THREE from 'three';
import { Particles } from './particles.js';
import { TrackMarks } from './ambient.js';
import { ATLAS } from '../core/textures.js';
import { rand, clamp } from '../core/util.js';

const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _d = V(), _side = V(), _toCam = V();

// ---------------------------------------------------------------------------
// Ribbons: camera-facing quads between points (beams, tracers, lightning)
// ---------------------------------------------------------------------------
class Ribbons {
  constructor(scene, atlas, maxQuads = 3000) {
    this.max = maxQuads;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(maxQuads * 4 * 3);
    this.uv = new Float32Array(maxQuads * 4 * 2);
    this.col = new Float32Array(maxQuads * 4 * 4);
    const idx = new Uint32Array(maxQuads * 6);
    for (let i = 0; i < maxQuads; i++) {
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      uniforms: { tAtlas: { value: atlas } },
      vertexShader: `attribute vec4 color; varying vec2 vUv; varying vec4 vC;
        void main(){ vUv = uv; vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tAtlas; varying vec2 vUv; varying vec4 vC;
        void main(){
          float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
          float core = pow(across, 1.6);
          float hot = pow(across, 6.0);
          vec3 c = vC.rgb * core + vec3(1.0) * hot * vC.a * 0.9;
          gl_FragColor = vec4(c * vC.a, 0.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 25;
    scene.add(this.mesh);
    this.items = [];
    this.q = 0;
  }
  add(item) {
    this.items.push(item);
    return item;
  }
  quad(a, b, width, color, alpha, camPos) {
    if (this.q >= this.max) return;
    _toCam.copy(camPos).sub(a);
    _side.copy(b).sub(a).cross(_toCam).normalize().multiplyScalar(width * 0.5);
    const i = this.q++;
    const p = this.pos, o = i * 12;
    p[o] = a.x - _side.x; p[o + 1] = a.y - _side.y; p[o + 2] = a.z - _side.z;
    p[o + 3] = a.x + _side.x; p[o + 4] = a.y + _side.y; p[o + 5] = a.z + _side.z;
    p[o + 6] = b.x - _side.x; p[o + 7] = b.y - _side.y; p[o + 8] = b.z - _side.z;
    p[o + 9] = b.x + _side.x; p[o + 10] = b.y + _side.y; p[o + 11] = b.z + _side.z;
    const u = this.uv, uo = i * 8;
    u[uo] = 0; u[uo + 1] = 0; u[uo + 2] = 0; u[uo + 3] = 1; u[uo + 4] = 1; u[uo + 5] = 0; u[uo + 6] = 1; u[uo + 7] = 1;
    const c = this.col, co = i * 16;
    for (let k = 0; k < 4; k++) {
      c[co + k * 4] = color.r;
      c[co + k * 4 + 1] = color.g;
      c[co + k * 4 + 2] = color.b;
      c[co + k * 4 + 3] = alpha;
    }
  }
  update(dt, camPos) {
    this.q = 0;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      it.age += dt;
      if (it.age >= it.life) {
        this.items[i] = this.items[this.items.length - 1];
        this.items.pop();
        i--;
        continue;
      }
      it.draw(this, it.age / it.life, camPos, dt);
    }
    this.geo.setDrawRange(0, this.q * 6);
    for (const k of ['position', 'uv', 'color']) {
      const a = this.geo.attributes[k];
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.q * 4 * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

// ---------------------------------------------------------------------------
// Decals (scorch marks) – instanced ground quads
// ---------------------------------------------------------------------------
class Decals {
  constructor(scene, tex, max = 160) {
    this.max = max;
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iAlpha', this.alpha);
    const mat = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: tex }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
      vertexShader: `attribute float iAlpha; varying vec2 vUv; varying float vA; varying float vD;
        void main(){ vUv = uv; vA = iAlpha; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D tMap; uniform vec3 fogColor; uniform float fogDensity; varying vec2 vUv; varying float vA; varying float vD;
        void main(){ vec4 t = texture2D(tMap, vUv); float f = 1.0 - exp(-fogDensity*fogDensity*vD*vD);
          vec3 c = mix(t.rgb, fogColor, f); gl_FragColor = vec4(c, t.a * vA * 0.92); }`,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, max);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.items = [];
    this.next = 0;
    this.scene = scene;
  }
  add(pos, size, normal, life = 40) {
    const i = this.items.length < this.max ? this.items.length : this.next++ % this.max;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal || new THREE.Vector3(0, 1, 0));
    const r = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
    q.multiply(r);
    m.compose(new THREE.Vector3(pos.x, pos.y + 0.03, pos.z), q, new THREE.Vector3(size, 1, size));
    this.mesh.setMatrixAt(i, m);
    this.items[i] = { age: 0, life };
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  update(dt) {
    const a = this.alpha.array;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      it.age += dt;
      a[i] = clamp(Math.min(it.age * 8, 1) * (1 - Math.max(0, (it.age - it.life * 0.7) / (it.life * 0.3))), 0, 1);
    }
    this.alpha.needsUpdate = true;
    const f = this.scene.fog;
    if (f) {
      this.mesh.material.uniforms.fogColor.value.copy(f.color);
      this.mesh.material.uniforms.fogDensity.value = f.density;
    }
  }
  clear() {
    this.items.length = 0;
    this.mesh.count = 0;
  }
}

// ---------------------------------------------------------------------------
// Pooled point lights
// ---------------------------------------------------------------------------
class LightPool {
  constructor(scene, n) {
    this.lights = [];
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight(0xffaa55, 0, 10, 2);
      l.userData = { age: 0, life: 0, peak: 0 };
      scene.add(l);
      this.lights.push(l);
    }
  }
  flash(pos, color, intensity, range, life) {
    this.onFlash?.(pos, range, life);
    if (!this.lights.length) return;
    // choose free or weakest
    let best = this.lights[0], bestScore = Infinity;
    for (const l of this.lights) {
      const u = l.userData;
      const remain = u.life > 0 ? (1 - u.age / u.life) * u.peak : 0;
      if (remain < bestScore) {
        bestScore = remain;
        best = l;
      }
    }
    best.position.copy(pos);
    best.color.set(color);
    best.distance = range;
    best.userData.age = 0;
    best.userData.life = life;
    best.userData.peak = intensity;
    best.intensity = intensity;
  }
  update(dt) {
    for (const l of this.lights) {
      const u = l.userData;
      if (u.life <= 0) continue;
      u.age += dt;
      const t = u.age / u.life;
      if (t >= 1) {
        u.life = 0;
        l.intensity = 0;
      } else l.intensity = u.peak * (1 - t) * (1 - t);
    }
  }
}

// ---------------------------------------------------------------------------
export class Effects {
  constructor(scene, atlas, scorchTex, camera, opts = {}) {
    this.scene = scene;
    this.camera = camera;
    this.p = new Particles(scene, atlas, opts.particles ?? 1);
    this.ribbons = new Ribbons(scene, atlas);
    this.decals = new Decals(scene, scorchTex);
    this.lights = new LightPool(scene, opts.lights ?? 6);
    this.debris = new Debris(scene);
    this.tracks = new TrackMarks(scene);
    this.fireballs = new Fireballs(scene);
    this.waterLevel = -0.75;
    this.lingering = [];
    this.groundAt = () => 0;
    this.shake = () => {};
    this.flash = () => {};
    this.q = opts.particles ?? 1;
  }

  update(dt) {
    this.p.update(dt);
    this.ribbons.update(dt, this.camera.position);
    this.decals.update(dt);
    this.lights.update(dt);
    this.debris.update(dt, this);
    this.tracks.update(dt);
    this.fireballs.update(dt);
    // small fires left burning around big explosions
    for (let i = 0; i < this.lingering.length; i++) {
      const f = this.lingering[i];
      f.t -= dt;
      if (f.t <= 0) {
        this.lingering.splice(i--, 1);
        continue;
      }
      const k = Math.min(1, f.t / 1.5);
      if (Math.random() < dt * 14 * this.q) this.fire(_a.copy(f.pos).add(_b.set(rand(-0.15, 0.15), 0, rand(-0.15, 0.15))), f.size * k);
      if (Math.random() < dt * 3 * this.q) this.smokePuff(_a.copy(f.pos).setY(f.pos.y + 0.4), 0.6 * f.size, [0.1, 0.09, 0.08, 0.45], 2.4);
    }
  }

  clear() {
    this.p.clear();
    this.ribbons.items.length = 0;
    this.decals.clear();
    this.debris.clear();
    this.tracks.clear();
    this.lingering.length = 0;
    this.fireballs.items.length = 0;
  }

  n(count) {
    return Math.max(1, Math.round(count * this.q));
  }

  // ---------------------------------------------------------------- primitives
  muzzle(pos, dir, scale = 1, color = [1, 0.75, 0.35]) {
    const p = this.p;
    p.emit({ additive: true, pos, size: 0.55 * scale, size1: 0.25 * scale, life: 0.07, cell: ATLAS.MUZZLE, color: [color[0] * 6, color[1] * 6, color[2] * 6, 1], color1: [color[0] * 2, color[1], color[2] * 0.5, 0] });
    p.emit({ additive: true, pos: _a.copy(pos).addScaledVector(dir, 0.25 * scale), vel: _b.copy(dir).multiplyScalar(6 * scale), size: 0.3 * scale, life: 0.08, cell: ATLAS.FLAME, stretch: 0.05, color: [4, 2.4, 0.8, 1], color1: [1, 0.3, 0.05, 0] });
    if (Math.random() < scale * 0.6) p.emit({ additive: false, pos: _a.copy(pos).addScaledVector(dir, 0.3 * scale), vel: _b.copy(dir).multiplyScalar(1.2).add(_c.set(0, 0.4, 0)), size: 0.25 * scale, size1: 0.9 * scale, life: 0.6, cell: ATLAS.SMOKE, color: [0.32, 0.31, 0.3, 0.28], color1: [0.3, 0.3, 0.3, 0], drag: 2 });
    if (scale > 0.6) this.lights.flash(pos, 0xffb060, 6 * scale, 6 * scale, 0.09);
  }

  tracer(from, to, color = new THREE.Color(5, 3.2, 1.2), width = 0.05, speed = 80) {
    const dist = from.distanceTo(to);
    const seg = Math.min(dist, 1.6);
    const life = Math.max(0.04, dist / speed);
    const a = from.clone(), b = to.clone();
    this.ribbons.add({
      age: 0,
      life,
      draw(r, t, cam) {
        const head = Math.min(1, t * 1.05 + seg / dist);
        const tail = Math.max(0, head - seg / dist);
        _c.copy(a).lerp(b, tail);
        _d.copy(a).lerp(b, head);
        r.quad(_c, _d, width, color, 1, cam);
      },
    });
  }

  beam(from, to, color, width, life, opts = {}) {
    const a = from.clone(), b = to.clone();
    const jitter = opts.jitter ?? 0;
    this.ribbons.add({
      age: 0,
      life,
      draw(r, t, cam) {
        const fade = Math.pow(1 - t, 1.5);
        const w = width * (0.6 + 0.4 * fade) * (1 + (Math.random() - 0.5) * jitter);
        r.quad(a, b, w * 3.2, color, fade * 0.25, cam);
        r.quad(a, b, w, color, fade, cam);
      },
    });
  }

  /** Jagged electric arc between two points. */
  lightning(from, to, color = new THREE.Color(1.6, 2.6, 5.0), width = 0.16, life = 0.22, branches = 2) {
    const a = from.clone(), b = to.clone();
    const len = a.distanceTo(b);
    const segs = Math.max(4, Math.floor(len * 2.2));
    let pts = [];
    let rebuildT = 0;
    const rebuild = () => {
      pts = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const p = a.clone().lerp(b, t);
        const amp = Math.sin(t * Math.PI) * Math.min(1.2, len * 0.12);
        if (i > 0 && i < segs) p.add(_c.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(amp));
        pts.push(p);
      }
    };
    rebuild();
    const self = this;
    this.ribbons.add({
      age: 0,
      life,
      draw(r, t, cam, dt) {
        rebuildT += dt;
        if (rebuildT > 0.035) {
          rebuildT = 0;
          rebuild();
        }
        const fade = 1 - t;
        for (let i = 0; i < pts.length - 1; i++) {
          r.quad(pts[i], pts[i + 1], width * 4, color, fade * 0.18, cam);
          r.quad(pts[i], pts[i + 1], width, color, fade, cam);
        }
      },
    });
    for (let k = 0; k < branches; k++) {
      const s = a.clone().lerp(b, rand(0.2, 0.7));
      const e = s.clone().add(_c.set(rand(-1, 1), rand(-0.6, 0.6), rand(-1, 1)).multiplyScalar(len * 0.25));
      const bp = [s];
      for (let i = 1; i <= 3; i++) bp.push(s.clone().lerp(e, i / 3).add(_d.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.2)));
      this.ribbons.add({
        age: 0,
        life: life * 0.6,
        draw(r, t, cam) {
          for (let i = 0; i < bp.length - 1; i++) r.quad(bp[i], bp[i + 1], width * 0.6, color, (1 - t) * 0.8, cam);
        },
      });
    }
  }

  sparks(pos, n = 6, color = [5, 3.5, 1.5], speed = 6, dir = null) {
    for (let i = 0; i < this.n(n); i++) {
      const v = _b.set(rand(-1, 1), rand(0.2, 1.2), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.4, 1));
      if (dir) v.addScaledVector(dir, speed * 0.6);
      this.p.emit({ additive: true, pos, vel: v, size: 0.06, life: rand(0.2, 0.5), cell: ATLAS.SPARK, stretch: 0.05, gravity: 14, drag: 1.5, color: [color[0], color[1], color[2], 1], color1: [color[0] * 0.6, color[1] * 0.3, color[2] * 0.1, 0], ground: this.groundAt(pos.x, pos.z) + 0.05 });
    }
  }

  impact(pos, kind = 'bullet') {
    if (kind === 'bullet') {
      this.sparks(pos, 3, [5, 3.5, 1.5], 4);
      this.p.emit({ additive: true, pos, size: 0.35, size1: 0.1, life: 0.08, cell: ATLAS.STAR, color: [4, 3, 1.5, 1], color1: [1, 0.5, 0.2, 0] });
    } else if (kind === 'dirt') {
      this.p.emit({ additive: false, pos, vel: _b.set(0, 1.2, 0), size: 0.4, size1: 1.2, life: 0.8, cell: ATLAS.DUST, color: [0.55, 0.47, 0.38, 0.6], color1: [0.5, 0.45, 0.38, 0], drag: 2 });
    }
  }

  smokePuff(pos, size = 1, color = [0.25, 0.24, 0.23, 0.6], life = 2.5, vel = null) {
    this.p.emit({ additive: false, pos, vel: vel || _b.set(rand(-0.3, 0.3), rand(0.6, 1.4), rand(-0.3, 0.3)), size: size * 0.5, size1: size * 1.8, life, cell: [ATLAS.SMOKE, ATLAS.SMOKE2, ATLAS.SMOKE3][(Math.random() * 3) | 0], color, color1: [color[0] * 1.3, color[1] * 1.3, color[2] * 1.3, 0], drag: 0.6, rotV: rand(-0.5, 0.5), fadeIn: 0.1 });
  }

  fire(pos, size = 1) {
    this.p.emit({ additive: true, pos, vel: _b.set(rand(-0.3, 0.3), rand(1, 2.2), rand(-0.3, 0.3)), size: size * 0.5, size1: size * 0.15, life: rand(0.35, 0.6), cell: Math.random() < 0.5 ? ATLAS.FLAME : ATLAS.FLAME2, color: [4.5, 2.2, 0.6, 1], color1: [1.5, 0.25, 0.05, 0], drag: 1, rotV: rand(-2, 2) });
  }

  dust(pos, size = 1, color = [0.5, 0.44, 0.36, 0.45]) {
    this.p.emit({ additive: false, pos, vel: _b.set(rand(-0.4, 0.4), rand(0.2, 0.6), rand(-0.4, 0.4)), size: size * 0.4, size1: size * 1.4, life: rand(0.8, 1.4), cell: ATLAS.DUST, color, color1: [color[0], color[1], color[2], 0], drag: 1.5, fadeIn: 0.2 });
  }

  shockwave(pos, radius = 3, color = [3, 2, 1, 0.8], life = 0.45) {
    // ground-aligned ring via additive billboard is fine from top-down camera
    this.p.emit({ additive: true, pos: _a.copy(pos).setY(pos.y + 0.12), size: radius * 0.2, size1: radius * 2.2, life, cell: ATLAS.SHOCK, stretch: -1, color, color1: [color[0] * 0.5, color[1] * 0.5, color[2] * 0.5, 0] });
  }

  /** Main explosion preset. size ~ 0.5 (small) .. 1 (vehicle) .. 3 (huge). */
  splash(pos, size = 1) {
    const p = this.p;
    const y = this.waterLevel + 0.02;
    for (let i = 0; i < this.n(14 * size); i++) {
      const v = _b.set(rand(-1, 1) * 1.2, rand(3, 7), rand(-1, 1) * 1.2).multiplyScalar(Math.sqrt(size));
      p.emit({ additive: false, pos: _c.set(pos.x + rand(-0.3, 0.3), y, pos.z + rand(-0.3, 0.3)), vel: v, size: 0.35 * size, size1: 0.9 * size, life: rand(0.7, 1.2), cell: ATLAS.DUST, gravity: 9, drag: 0.6, color: [0.9, 0.95, 1, 0.75], color1: [0.85, 0.9, 0.95, 0], ground: y });
    }
    p.emit({ additive: false, pos: _c.set(pos.x, y + 0.04, pos.z), size: 0.5 * size, size1: 3.2 * size, life: 1.2, cell: ATLAS.RING, stretch: -1, color: [0.9, 0.95, 1, 0.6], color1: [0.9, 0.95, 1, 0] });
    p.emit({ additive: false, pos: _c.set(pos.x, y + 0.04, pos.z), size: 0.3 * size, size1: 2.0 * size, life: 1.6, cell: ATLAS.RING, stretch: -1, color: [0.9, 0.95, 1, 0.4], color1: [0.9, 0.95, 1, 0] });
    p.emit({ additive: false, pos: _c.set(pos.x, y + 0.4, pos.z), vel: _b.set(0, 0.6, 0), size: 1.0 * size, size1: 2.6 * size, life: 1.6, cell: ATLAS.SMOKE2, color: [0.85, 0.9, 0.95, 0.4], color1: [0.85, 0.9, 0.95, 0], drag: 1 });
  }

  explosion(pos, size = 1, opts = {}) {
    const p = this.p;
    const g = this.groundAt(pos.x, pos.z);
    if (g <= this.waterLevel + 0.05 && pos.y - g < 1.2) {
      this.splash(pos, size);
      this.lights.flash(_c.copy(pos).setY(g + 0.8), 0xffa050, 12 * Math.min(size, 1.6), 6 * size, 0.2);
      if (size >= 0.9) this.shake(Math.min(0.4, 0.08 * size));
      return;
    }
    const base = _a.copy(pos);
    if (size >= 0.5) this.fireballs.spawn(base, size * 0.9);
    if (size >= 1.0 && pos.y - g < 1.5) this.onBlast?.(pos, size * 1.6);
    // flash
    p.emit({ additive: true, pos: base, size: 1.4 * size, size1: 3.2 * size, life: 0.12, cell: ATLAS.GLOW, color: [6 / Math.max(1, size * 0.6), 4.5 / Math.max(1, size * 0.6), 3 / Math.max(1, size * 0.6), 1], color1: [3, 1.2, 0.3, 0] });
    p.emit({ additive: true, pos: base, size: 1.2 * size, size1: 2.4 * size, life: 0.18, cell: ATLAS.STAR, rot: rand(0, 6), color: [6, 4, 2, 1], color1: [2, 0.6, 0.1, 0] });
    // fireballs
    for (let i = 0; i < this.n(7 * size + 3); i++) {
      const v = _b.set(rand(-1, 1), rand(0.3, 1.4), rand(-1, 1)).normalize().multiplyScalar(rand(1.2, 3.5) * size);
      p.emit({ additive: true, pos: _c.copy(base).addScaledVector(v, 0.08), vel: v, size: rand(0.5, 0.9) * size, size1: rand(1.0, 1.8) * size, life: rand(0.35, 0.7) * Math.sqrt(size), cell: Math.random() < 0.5 ? ATLAS.FLAME : ATLAS.FLAME2, rotV: rand(-2, 2), drag: 3.2, gravity: -1.5, color: [5, 2.6, 0.9, 1], color1: [1.2, 0.18, 0.02, 0] });
    }
    // smoke column
    for (let i = 0; i < this.n(6 * size + 2); i++) {
      const v = _b.set(rand(-1, 1), rand(0.4, 1.6), rand(-1, 1)).multiplyScalar(rand(0.6, 1.6) * size);
      const d = rand(0.08, 0.22);
      p.emit({ additive: false, pos: _c.copy(base).addScaledVector(v, 0.2), vel: v, size: rand(0.6, 1.0) * size, size1: rand(2.0, 3.2) * size, life: rand(2.2, 4.2) * Math.sqrt(size), cell: [ATLAS.SMOKE, ATLAS.SMOKE2, ATLAS.SMOKE3][i % 3], rotV: rand(-0.4, 0.4), drag: 1.4, gravity: -0.35, fadeIn: 0.06, color: [d, d * 0.95, d * 0.9, 0.85], color1: [d * 2.4, d * 2.3, d * 2.2, 0] });
    }
    // sparks / embers
    this.sparks(_c.copy(base).setY(base.y + 0.2), Math.floor(10 * size), [6, 3, 1], 9 * Math.sqrt(size));
    // dust ring on ground
    if (pos.y - g < 1.5) {
      for (let i = 0; i < this.n(8 * size); i++) {
        const a = (i / (8 * size)) * Math.PI * 2;
        const v = _b.set(Math.cos(a), 0.1, Math.sin(a)).multiplyScalar(rand(3, 5) * size);
        p.emit({ additive: false, pos: _c.set(pos.x, g + 0.2, pos.z), vel: v, size: 0.5 * size, size1: 1.8 * size, life: rand(0.8, 1.3), cell: ATLAS.DUST, drag: 3.5, color: [0.5, 0.44, 0.36, 0.55], color1: [0.5, 0.45, 0.38, 0], fadeIn: 0.05 });
      }
      if (size >= 0.8) this.shockwave(_c.set(pos.x, g, pos.z), 2.2 * size, [2.5, 1.6, 0.8, 0.7], 0.4 + size * 0.1);
      if (opts.scorch !== false) this.decals.add(_c.set(pos.x, g, pos.z), 1.6 * size + rand(0, 0.6), opts.normal);
    }
    if (opts.debris !== false && size >= 0.7) this.debris.burst(base, Math.floor(5 * size), size);
    if (size >= 0.9 && pos.y - g < 1.5 && this.lingering.length < 40) {
      for (let i = 0; i < Math.min(4, Math.round(size * 2)); i++) {
        const a = rand(0, 6.28), r = rand(0.3, 1.2) * size;
        const x = pos.x + Math.cos(a) * r, z = pos.z + Math.sin(a) * r;
        this.lingering.push({ pos: new THREE.Vector3(x, this.groundAt(x, z) + 0.05, z), t: rand(1.5, 4.5), size: rand(0.4, 0.8) });
      }
    }
    this.lights.flash(_c.copy(base).setY(base.y + 0.8), 0xff9040, 24 * Math.min(size, 1.6), 9 * size, 0.35 + size * 0.15);
    if (size >= 0.9) this.shake(Math.min(0.6, 0.12 * size));
  }

  /** Energy/electric burst (arc coil impacts, EMP). */
  energyBurst(pos, color = [1.5, 2.6, 5], size = 1) {
    this.p.emit({ additive: true, pos, size: 0.8 * size, size1: 2.2 * size, life: 0.25, cell: ATLAS.GLOW, color: [color[0], color[1], color[2], 1], color1: [color[0] * 0.2, color[1] * 0.2, color[2] * 0.2, 0] });
    this.sparks(pos, 8, [color[0] * 1.5, color[1] * 1.5, color[2] * 1.5], 6);
    this.lights.flash(pos, new THREE.Color(color[0], color[1], color[2]).multiplyScalar(0.3), 10 * size, 6, 0.2);
  }

  /** Burning wreck smoke (call per frame from entity). */
  burning(pos, intensity = 1, dt) {
    if (Math.random() < dt * 6 * intensity * this.q) this.smokePuff(pos, 0.9 * intensity, [0.12, 0.11, 0.1, 0.55], 3);
    if (Math.random() < dt * 10 * intensity * this.q) this.fire(_a.copy(pos).add(_b.set(rand(-0.2, 0.2), 0, rand(-0.2, 0.2))), 0.8 * intensity);
  }
}

// ---------------------------------------------------------------------------
// Volumetric fireballs: noise-displaced spheres with a temperature ramp.
class Fireballs {
  constructor(scene, max = 24) {
    this.max = max;
    const geo = new THREE.IcosahedronGeometry(1, 3);
    this.age = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    this.seed = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    geo.setAttribute('iAge', this.age);
    geo.setAttribute('iSeed', this.seed);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute float iAge; attribute float iSeed; varying float vAge; varying vec3 vN; varying vec3 vV; varying float vNoise;
        float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y),
                     mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){
          vAge = iAge;
          float n = n3(position * 2.3 + iSeed * 7.0 + vec3(0.0, iAge * 2.0, 0.0)) * 0.6 + n3(position * 5.1 + iSeed * 3.0) * 0.4;
          vNoise = n;
          vec3 p = position * (1.0 + (n - 0.5) * 0.65);
          vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
          vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `varying float vAge; varying vec3 vN; varying vec3 vV; varying float vNoise;
        void main(){
          if (vAge >= 1.0) discard;
          float facing = abs(dot(normalize(vN), vV));
          float temp = clamp(facing * 1.2 - vAge * 1.1 + vNoise * 0.4, 0.0, 1.0);
          vec3 c = mix(vec3(0.5, 0.06, 0.0), vec3(2.2, 0.8, 0.12), smoothstep(0.1, 0.55, temp));
          c = mix(c, vec3(4.0, 3.2, 2.0), smoothstep(0.65, 1.0, temp));
          float a = smoothstep(0.0, 0.35, facing) * (1.0 - smoothstep(0.35, 1.0, vAge)) * (0.55 + vNoise * 0.6);
          gl_FragColor = vec4(c * a, a);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 22;
    this.mesh.count = max;
    this.items = [];
    for (let i = 0; i < max; i++) {
      this.age.array[i] = 1;
      this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    }
    scene.add(this.mesh);
    this.next = 0;
    this.m = new THREE.Matrix4();
  }
  spawn(pos, size) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.items[i] = { pos: pos.clone(), size, age: 0, life: 0.45 + size * 0.15, rise: rand(0.6, 1.2) };
    this.seed.array[i] = Math.random() * 10;
    this.seed.needsUpdate = true;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const it = this.items[i];
      if (!it) continue;
      it.age += dt;
      const t = Math.min(1, it.age / it.life);
      this.age.array[i] = t;
      const s = it.size * (0.35 + 0.9 * (1 - Math.pow(1 - t, 3)));
      this.m.makeScale(s, s * 0.85, s).setPosition(it.pos.x, it.pos.y + t * it.rise * it.size, it.pos.z);
      this.mesh.setMatrixAt(i, this.m);
      if (t >= 1) this.items[i] = null;
    }
    this.age.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
// Physical debris chunks (instanced, bounce on terrain, smoke trails)
// ---------------------------------------------------------------------------
class Debris {
  constructor(scene, max = 220) {
    const g = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.8, metalness: 0.4 });
    this.mesh = new THREE.InstancedMesh(g, mat, max);
    this.mesh.count = 0;
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.items = [];
    this.max = max;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
  }
  burst(pos, n, size = 1) {
    for (let i = 0; i < n; i++) {
      if (this.items.length >= this.max) this.items.shift();
      this.items.push({
        p: pos.clone().add(new THREE.Vector3(rand(-0.3, 0.3), rand(0.1, 0.4), rand(-0.3, 0.3))),
        v: new THREE.Vector3(rand(-1, 1), rand(1.2, 2.2), rand(-1, 1)).normalize().multiplyScalar(rand(4, 9) * Math.sqrt(size)),
        r: new THREE.Vector3(rand(0, 6), rand(0, 6), rand(0, 6)),
        w: new THREE.Vector3(rand(-12, 12), rand(-12, 12), rand(-12, 12)),
        s: new THREE.Vector3(rand(0.08, 0.22), rand(0.05, 0.14), rand(0.08, 0.25)).multiplyScalar(Math.sqrt(size)),
        age: 0,
        life: rand(2.5, 4),
        smoke: Math.random() < 0.6,
        rest: false,
      });
    }
  }
  update(dt, fx) {
    let k = 0;
    for (let i = 0; i < this.items.length; i++) {
      const d = this.items[i];
      d.age += dt;
      if (d.age > d.life) {
        this.items.splice(i, 1);
        i--;
        continue;
      }
      if (!d.rest) {
        d.v.y -= 22 * dt;
        d.p.addScaledVector(d.v, dt);
        d.r.addScaledVector(d.w, dt);
        const g = fx.groundAt(d.p.x, d.p.z);
        if (d.p.y < g + d.s.y * 0.5) {
          d.p.y = g + d.s.y * 0.5;
          if (Math.abs(d.v.y) < 1.5) {
            d.rest = true;
          }
          d.v.y = -d.v.y * 0.3;
          d.v.x *= 0.5;
          d.v.z *= 0.5;
          d.w.multiplyScalar(0.5);
        }
        if (d.smoke && Math.random() < dt * 25 * fx.q && d.age < 1.2) fx.smokePuff(d.p, 0.35, [0.1, 0.1, 0.1, 0.5], 1.0, _b.set(0, 0.3, 0));
      }
      const sink = Math.max(0, d.age - (d.life - 0.8)) * 0.3;
      this.e.set(d.r.x, d.r.y, d.r.z);
      this.q.setFromEuler(this.e);
      this.m.compose(_a.copy(d.p).setY(d.p.y - sink), this.q, d.s);
      this.mesh.setMatrixAt(k++, this.m);
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() {
    this.items.length = 0;
    this.mesh.count = 0;
  }
}
