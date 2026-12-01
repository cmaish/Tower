// Night lighting: real spotlights for the lamps nearest the camera (a few casting
// shadows), volumetric light cones in the haze, bulb halos with a soft lens
// streak, flickering sodium lamps with moths, floodlight masts, HQ floods and
// vehicle headlights (beams, halos, ground pools and real spots for nearby units).
import * as THREE from 'three';
import { globalUniforms } from '../core/materials.js';
import { ATLAS } from '../core/textures.js';
import { rand, clamp } from '../core/util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0);

const SODIUM = new THREE.Color(1.0, 0.56, 0.22);
const COOL = new THREE.Color(0.62, 0.78, 1.0);
const HEAD = new THREE.Color(1.0, 0.93, 0.8);

const NOISE = /* glsl */ `
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

/** Volumetric light cone: brightest through the core, fading along its length, with drifting dust. */
function coneMaterial(fog) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    uniforms: { uTime: globalUniforms.uTime, fogColor: { value: fog.color }, fogDensity: { value: fog.density } },
    vertexShader: /* glsl */ `
      attribute vec3 iTint;
      varying float vAlong; varying vec3 vN; varying vec3 vV; varying vec3 vTint; varying vec3 vW; varying float vD;
      void main(){
        vAlong = -position.y;
        mat4 m = modelMatrix * instanceMatrix;
        vec4 wp = m * vec4(position, 1.0);
        vW = wp.xyz;
        vN = normalize(mat3(m) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        vTint = iTint;
        vec4 mv = viewMatrix * wp;
        vD = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float fogDensity;
      varying float vAlong; varying vec3 vN; varying vec3 vV; varying vec3 vTint; varying vec3 vW; varying float vD;
      ${NOISE}
      void main(){
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float core = pow(facing, 2.4);
        float a = clamp(vAlong, 0.0, 1.0);
        float fall = pow(1.0 - a, 1.7) * smoothstep(0.0, 0.08, a);
        float dust = 0.62 + 0.38 * n3(vW * 1.6 + vec3(0.0, -uTime * 0.35, uTime * 0.12)) + 0.15 * n3(vW * 5.0 - uTime * 0.6);
        float fogK = exp(-fogDensity * fogDensity * vD * vD * 0.6);
        vec3 c = vTint * core * fall * dust * fogK;
        gl_FragColor = vec4(c, 0.0);
      }`,
  });
}

/** Camera-facing glow + anamorphic streak around each bulb. */
class Halos {
  constructor(scene, fog, cap) {
    this.cap = cap;
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.attributes.position = quad.attributes.position;
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.pos);
    g.setAttribute('iCol', this.col);
    g.instanceCount = 0;
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      uniforms: { fogDensity: { value: fog.density } },
      vertexShader: /* glsl */ `
        attribute vec3 iPos; attribute vec4 iCol;
        varying vec2 vUv; varying vec3 vC; varying float vD;
        void main(){
          vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
          mv.xyz += normalize(-mv.xyz) * 0.35;
          vD = -mv.z;
          float size = iCol.a;
          mv.xy += position.xy * vec2(size * 2.6, size);
          vUv = position.xy;
          vC = iCol.rgb;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float fogDensity;
        varying vec2 vUv; varying vec3 vC; varying float vD;
        void main(){
          vec2 d = vec2(vUv.x * 2.6, vUv.y);
          float r = length(d) * 2.0;
          float glow = exp(-r * r * 6.0) * 0.9 + exp(-r * 2.6) * 0.22;
          float streak = exp(-abs(vUv.y) * 55.0) * exp(-abs(vUv.x) * 6.0) * 0.55;
          float core = exp(-r * r * 90.0) * 2.4;
          float fogK = exp(-fogDensity * fogDensity * vD * vD * 0.5);
          vec3 c = vC * (glow + core) + vec3(0.55, 0.7, 1.0) * length(vC) * streak * 0.6;
          gl_FragColor = vec4(c * fogK, 0.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 30;
    scene.add(this.mesh);
    this.n = 0;
  }
  begin() {
    this.n = 0;
  }
  push(p, c, k, size) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.pos.array.set([p.x, p.y, p.z], i * 3);
    this.col.array.set([c.r * k, c.g * k, c.b * k, size], i * 4);
  }
  end() {
    this.geo.instanceCount = this.n;
    for (const a of [this.pos, this.col]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

export class NightLights {
  constructor(game, quality) {
    this.game = game;
    const scene = game.scene, L = game.level;
    // [lamp spotlights, vehicle spotlights, of which cast shadows]: every real light is paid for by
    // every lit pixel; the volumetric cones, halos and ground pools carry the look on their own
    const Q = { low: [0, 0, 0], medium: [2, 0, 0], high: [3, 0, 0], ultra: [6, 1, 1] }[quality] || [2, 0, 0];
    [this.nSpots, this.nVeh, this.nShadow] = Q;
    // ---------------------------------------------------------------- lamp list
    this.lamps = [];
    for (const l of game.props.lampHeads || []) this.lamps.push({ ...l, color: SODIUM, power: 20, angle: 0.85, range: 10, size: 0.55, cone: [1.9, 2.6] });
    for (const l of game.props.mastHeads || []) this.lamps.push({ ...l, color: COOL, power: 62, angle: 0.6, range: 18, size: 0.7, cone: [3.2, 6.4] });
    // HQ floodlights on the four corner posts
    const hq = game.hq.root;
    hq.updateMatrixWorld(true);
    for (const [x, z] of [[2.5, 2.5], [-2.5, 2.5], [2.5, -2.5], [-2.5, -2.5]]) {
      const head = new THREE.Vector3(x, 1.43, z).applyMatrix4(hq.matrixWorld);
      const tgt = new THREE.Vector3(x * 1.9, 0, z * 1.9).applyMatrix4(hq.matrixWorld);
      tgt.y = L.groundHeight(tgt.x, tgt.z);
      this.lamps.push({ head, target: tgt, color: COOL, power: 22, angle: 0.95, range: 9, size: 0.45, cone: [2.0, 2.2] });
    }
    const rng = Math.random;
    for (const l of this.lamps) {
      l.flickers = l.color === SODIUM && rng() < 0.18;
      l.flickT = rand(2, 9);
      l.flickOn = 1;
      l.k = 1;
      l.dir = l.target.clone().sub(l.head).normalize();
    }
    // ---------------------------------------------------------------- real spotlights (pooled)
    this.spots = [];
    for (let i = 0; i < this.nSpots; i++) {
      const s = new THREE.SpotLight(0xffffff, 0, 12, 0.8, 0.75, 2);
      if (i < this.nShadow) {
        s.castShadow = true;
        s.shadow.mapSize.set(512, 512);
        s.shadow.bias = -0.0006;
        s.shadow.normalBias = 0.03;
        s.shadow.camera.near = 0.3;
        s.shadow.camera.far = 22;
      }
      scene.add(s);
      scene.add(s.target);
      this.spots.push({ light: s, lamp: null, fade: 0 });
    }
    this.vehSpots = [];
    for (let i = 0; i < this.nVeh; i++) {
      const s = new THREE.SpotLight(HEAD, 0, 12, 0.48, 0.8, 2);
      scene.add(s);
      scene.add(s.target);
      this.vehSpots.push(s);
    }
    // ---------------------------------------------------------------- volumetric cones
    const cone = new THREE.ConeGeometry(1, 1, 28, 6, true);
    cone.translate(0, -0.5, 0);
    const coneMat = coneMaterial(scene.fog);
    this.coneTint = new THREE.InstancedBufferAttribute(new Float32Array(this.lamps.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const lampCone = cone.clone();
    lampCone.setAttribute('iTint', this.coneTint);
    this.cones = new THREE.InstancedMesh(lampCone, coneMat, Math.max(1, this.lamps.length));
    this.cones.frustumCulled = false;
    this.cones.renderOrder = 26;
    this.lamps.forEach((l, i) => {
      const len = l.cone[1];
      _q.setFromUnitVectors(DOWN, l.dir);
      _m.compose(l.head, _q, _s.set(l.cone[0], len, l.cone[0]));
      this.cones.setMatrixAt(i, _m);
    });
    this.cones.count = this.lamps.length;
    scene.add(this.cones);
    // vehicle beams
    this.maxVeh = 48;
    this.beamTint = new THREE.InstancedBufferAttribute(new Float32Array(this.maxVeh * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const beamGeo = cone.clone();
    beamGeo.setAttribute('iTint', this.beamTint);
    this.beams = new THREE.InstancedMesh(beamGeo, coneMat, this.maxVeh * 2);
    this.beams.frustumCulled = false;
    this.beams.renderOrder = 26;
    this.beams.count = 0;
    scene.add(this.beams);
    // ---------------------------------------------------------------- halos + ground pools
    this.halos = new Halos(scene, scene.fog, this.lamps.length + this.maxVeh * 2 + 8);
    this.pools = this.makePools(scene);
    this.t = 0;
    this.assignT = 0;
  }

  /** Soft ground pools under every lamp (fills in where no real light is assigned). */
  makePools(scene) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grd.addColorStop(0.6, 'rgba(255,255,255,0.16)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3, fog: false, vertexColors: false });
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, this.lamps.length));
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.lamps.length * 3 || 3), 3);
    const L = this.game.level;
    this.lamps.forEach((l, i) => {
      const r = l.range * 0.42;
      _m.compose(_a.set(l.target.x, L.groundHeight(l.target.x, l.target.z) + 0.05, l.target.z), _q.identity(), _s.set(r * 2, 1, r * 2));
      im.setMatrixAt(i, _m);
    });
    im.count = this.lamps.length;
    im.frustumCulled = false;
    im.renderOrder = 3;
    scene.add(im);
    return im;
  }

  assign() {
    const cam = this.game.cam;
    const tx = cam.target.x, tz = cam.target.z;
    const R = cam.viewRadius * 1.45;
    const ranked = this.lamps
      .map((l) => ({ l, d: Math.hypot(l.target.x - tx, l.target.z - tz) }))
      .filter((o) => o.d < R)
      .sort((a, b) => a.d - b.d);
    const chosen = ranked.slice(0, this.spots.length).map((o) => o.l);
    // shadow casters always take the lamps nearest the view centre
    for (let i = 0; i < this.nShadow; i++) {
      const sp = this.spots[i];
      const want = chosen[i] || null;
      if (sp.lamp !== want) {
        sp.lamp = want;
        sp.fade = 0;
      }
    }
    const taken = new Set(this.spots.slice(0, this.nShadow).map((s) => s.lamp));
    const rest = chosen.filter((l) => !taken.has(l));
    const free = [];
    for (let i = this.nShadow; i < this.spots.length; i++) {
      const sp = this.spots[i];
      if (sp.lamp && rest.includes(sp.lamp)) rest.splice(rest.indexOf(sp.lamp), 1);
      else free.push(sp);
    }
    for (const sp of free) {
      const l = rest.shift() || null;
      if (sp.lamp !== l) {
        sp.lamp = l;
        sp.fade = 0;
      }
    }
  }

  update(dt) {
    const g = this.game, L = g.level, fx = g.fx;
    this.t += dt;
    // flicker: occasional failing sodium lamps
    for (const l of this.lamps) {
      if (!l.flickers) continue;
      l.flickT -= dt;
      if (l.flickT < 0) {
        l.flickOn = Math.random() < 0.45 ? 0.08 : 1;
        l.flickT = l.flickOn < 1 ? rand(0.04, 0.16) : Math.random() < 0.15 ? rand(3, 9) : rand(0.05, 0.3);
      }
      l.k += (l.flickOn - l.k) * Math.min(1, dt * 30);
    }
    this.assignT -= dt;
    if (this.assignT <= 0) {
      this.assignT = 0.2;
      this.assign();
    }
    for (const sp of this.spots) {
      const s = sp.light, l = sp.lamp;
      if (!l) {
        s.intensity = 0;
        continue;
      }
      sp.fade = Math.min(1, sp.fade + dt * 2.5);
      s.color.copy(l.color);
      s.position.copy(l.head);
      s.target.position.copy(l.target);
      s.angle = l.angle;
      s.distance = l.range;
      s.intensity = l.power * sp.fade * l.k;
    }
    // lamp cones, pools and halos
    const T = this.coneTint.array;
    const poolCol = new THREE.Color();
    this.halos.begin();
    const cam = g.cam.target;
    this.lamps.forEach((l, i) => {
      const lit = this.spots.some((s) => s.lamp === l);
      const k = l.k;
      const ck = (l.color === COOL ? 0.3 : 0.55) * k;
      T[i * 3] = l.color.r * ck;
      T[i * 3 + 1] = l.color.g * ck;
      T[i * 3 + 2] = l.color.b * ck;
      // fake pool only where no real light is doing the work
      const pk = (lit ? 0.03 : 0.16) * k;
      poolCol.setRGB(l.color.r * pk, l.color.g * pk, l.color.b * pk);
      this.pools.setColorAt(i, poolCol);
      this.halos.push(l.head, l.color, (l.color === COOL ? 0.9 : 1.15) * k, l.size);
      // moths around nearby lamps
      if (lit && Math.random() < dt * 4 * fx.q && Math.hypot(l.head.x - cam.x, l.head.z - cam.z) < 30) {
        fx.p.emit({ additive: true, pos: _a.copy(l.head).add(_b.set(rand(-0.5, 0.5), rand(-0.6, 0.1), rand(-0.5, 0.5))), vel: _c.set(rand(-1.2, 1.2), rand(-0.5, 0.8), rand(-1.2, 1.2)), size: 0.035, life: rand(0.5, 1.1), cell: ATLAS.SOFTDOT, drag: 2.5, color: [1.6, 1.3, 0.9, 1], color1: [1.2, 0.9, 0.6, 0] });
      }
    });
    this.coneTint.needsUpdate = true;
    this.pools.instanceColor.needsUpdate = true;
    this.updateVehicles(dt);
    this.halos.end();
  }

  updateVehicles(dt) {
    const g = this.game, L = g.level;
    const list = [];
    for (const e of g.enemies) if (e.alive && !e.infantry && !e.air && e.rig && !(e.cloaked && e.revealT <= 0)) list.push(e);
    for (const f of g.friendlies) if (f.alive && f.rig && !(f.drop > 0)) list.push(f);
    const B = this.beamTint.array;
    let n = 0;
    const cam = g.cam.target;
    list.sort((a, b) => Math.hypot(a.pos.x - cam.x, a.pos.z - cam.z) - Math.hypot(b.pos.x - cam.x, b.pos.z - cam.z));
    const fwd = new THREE.Vector3(), right = new THREE.Vector3(), dir = new THREE.Vector3();
    list.slice(0, this.maxVeh).forEach((e, vi) => {
      const r = e.rig?.radius || 1;
      fwd.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));
      right.set(fwd.z, 0, -fwd.x);
      dir.copy(fwd).multiplyScalar(0.97).add(_c.set(0, -0.22, 0)).normalize();
      const stunned = e.stunT > 0 ? (Math.random() < 0.5 ? 0.1 : 0.6) : 1;
      for (const side of [-1, 1]) {
        const p = _a.copy(e.pos).addScaledVector(fwd, r * 0.88).addScaledVector(right, side * r * 0.3);
        p.y += 0.42 * (e.boss ? 2 : 1);
        _q.setFromUnitVectors(DOWN, dir);
        const len = 4.2 * (e.boss ? 1.6 : 1);
        _m.compose(p, _q, _s.set(0.75, len, 0.75));
        this.beams.setMatrixAt(n, _m);
        const k = 0.3 * stunned;
        B[n * 3] = HEAD.r * k;
        B[n * 3 + 1] = HEAD.g * k;
        B[n * 3 + 2] = HEAD.b * k;
        n++;
        this.halos.push(p, HEAD, 1.1 * stunned, 0.3);
      }
      // real headlight for the units nearest the view centre
      if (vi < this.vehSpots.length) {
        const s = this.vehSpots[vi];
        s.position.copy(e.pos).addScaledVector(fwd, r * 0.9).setY(e.pos.y + 0.55);
        s.target.position.copy(e.pos).addScaledVector(fwd, r + 5);
        s.target.position.y = L.groundHeight(s.target.position.x, s.target.position.z);
        s.intensity = 16 * stunned;
      }
    });
    for (let i = Math.min(list.length, this.maxVeh); i < this.vehSpots.length; i++) this.vehSpots[i].intensity = 0;
    this.beams.count = n;
    this.beams.instanceMatrix.needsUpdate = true;
    this.beamTint.needsUpdate = true;
  }
}
