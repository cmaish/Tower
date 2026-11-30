// Atmosphere: per-theme weather particles, vehicle track marks and
// animated route chevrons that show where the enemy will come from.
import * as THREE from 'three';
import { ATLAS } from '../core/textures.js';
import { rand, clamp } from '../core/util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------------------
export class Weather {
  constructor(game) {
    this.game = game;
    this.kind = game.level.theme.weather || { temperate: 'motes', arctic: 'snow', night: 'fireflies', wasteland: 'spores' }[game.level.def.theme] || 'motes';
    this.acc = 0;
  }
  /** AFTERLIGHT: shards of the aurora fall as streaks of light and burst where they land. */
  starfall(dt, cx, cz, R) {
    const g = this.game, fx = g.fx, L = g.level;
    const rate = L.theme.starfall || 0;
    if (!rate) return;
    this.sfAcc = (this.sfAcc || 0) + dt * rate * (0.6 + 0.4 * fx.q);
    while (this.sfAcc >= 1) {
      this.sfAcc -= 1;
      const x = cx + rand(-R, R), z = cz + rand(-R * 0.7, R * 0.7);
      const gy = Math.max(L.terrainHeight(x, z), -0.75);
      // start below the RTS camera and come in at a shallow slant, so each streak crosses the view
      const h = rand(9, 15), speed = rand(18, 24);
      const dir = new THREE.Vector3(rand(-1.1, -0.6), -1, rand(-0.35, 0.35)).normalize();
      const t = h / (-dir.y * speed);
      const big = Math.random() < 0.2;
      const start = new THREE.Vector3(x - dir.x * speed * t, gy + h, z - dir.z * speed * t);
      const c = Math.random() < 0.5 ? [3.2, 1.6, 5.5] : [2.2, 2.6, 6];
      fx.p.emit({ additive: true, pos: start, vel: _b.copy(dir).multiplyScalar(speed), size: big ? 0.42 : 0.26, life: t, cell: ATLAS.SOFTDOT, stretch: big ? 0.11 : 0.08, color: [...c, 1], color1: [c[0] * 1.3, c[1] * 1.3, c[2] * 1.3, 1] });
      fx.p.emit({ additive: true, pos: start, vel: _b.copy(dir).multiplyScalar(speed * 0.985), size: big ? 0.9 : 0.6, life: t, cell: ATLAS.SOFTDOT, stretch: 0.03, color: [c[0] * 0.3, c[1] * 0.3, c[2] * 0.3, 0.6], color1: [c[0] * 0.4, c[1] * 0.4, c[2] * 0.4, 0.6] });
      const land = new THREE.Vector3(x, gy + 0.15, z);
      g.weapons?.after(t, () => {
        if (!g.fx) return;
        g.fx.sparks(land, big ? 16 : 8, c, big ? 7 : 5);
        g.dark?.flash(land, big ? 5 : 3, 1.6, '210,160,255');
        g.fx.p.emit({ additive: true, pos: land, size: big ? 1.6 : 1, size1: big ? 4 : 2.6, life: 0.45, cell: ATLAS.SOFTDOT, color: [...c, 1], color1: [c[0] * 0.2, c[1] * 0.2, c[2] * 0.2, 0] });
        if (big) {
          g.fx.shockwave(land, 2.4, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0.8], 0.5);
          g.fx.lights?.flash(land, 0xb08cff, 14, 9, 0.5);
        }
      });
    }
  }

  update(dt) {
    const g = this.game, fx = g.fx, cam = g.cam;
    const R = cam.viewRadius * 1.25;
    const cx = cam.target.x, cz = cam.target.z;
    const L = g.level;
    this.starfall(dt, cx, cz, R);
    const rate = { motes: 22, snow: 190, fireflies: 14, spores: 18, embers: 34, dust: 16, rain: 320 }[this.kind] * fx.q * (g.storm > 0.3 ? 0.3 : 1);
    this.acc += dt * rate;
    while (this.acc >= 1) {
      this.acc -= 1;
      const x = cx + rand(-R, R), z = cz + rand(-R * 0.8, R * 0.8);
      const gy = Math.max(L.terrainHeight(x, z), -0.75);
      switch (this.kind) {
        case 'snow':
          fx.p.emit({ additive: false, pos: _a.set(x - 4, gy + rand(6, 14), z), vel: _b.set(rand(0.6, 1.6), rand(-1.6, -1.0), rand(-0.3, 0.5)), size: rand(0.09, 0.17), life: rand(5, 8), cell: ATLAS.SOFTDOT, color: [1.1, 1.12, 1.15, 0.95], color1: [1, 1, 1.05, 0.7], fadeIn: 0.1, ground: gy + 0.02, drag: 0.1 });
          if (Math.random() < 0.04) fx.p.emit({ additive: false, pos: _a.set(x, gy + 0.15, z), vel: _b.set(rand(1.5, 3), 0.05, rand(-0.5, 0.5)), size: 0.5, size1: 1.8, life: 2.2, cell: ATLAS.DUST, color: [0.95, 0.97, 1, 0.25], color1: [0.95, 0.97, 1, 0], fadeIn: 0.3, drag: 0.4 });
          break;
        case 'fireflies':
          fx.p.emit({ additive: true, pos: _a.set(x, gy + rand(0.3, 1.6), z), vel: _b.set(rand(-0.3, 0.3), rand(-0.1, 0.2), rand(-0.3, 0.3)), size: rand(0.06, 0.1), life: rand(2.5, 4.5), cell: ATLAS.SOFTDOT, color: [2.4, 3.2, 0.8, 1], color1: [0.6, 1.2, 0.1, 0], fadeIn: 0.25 });
          break;
        case 'spores':
          fx.p.emit({ additive: true, pos: _a.set(x, gy + rand(0.1, 0.6), z), vel: _b.set(rand(-0.2, 0.4), rand(0.25, 0.6), rand(-0.2, 0.2)), size: rand(0.04, 0.08), life: rand(4, 7), cell: ATLAS.SOFTDOT, color: [0.6, 2.6, 0.9, 1], color1: [0.2, 1, 0.3, 0], fadeIn: 0.3 });
          if (Math.random() < 0.08) fx.p.emit({ additive: false, pos: _a.set(x, gy + 0.3, z), vel: _b.set(rand(1.5, 3), 0.1, rand(-0.5, 0.5)), size: 0.6, size1: 2.4, life: 3, cell: ATLAS.DUST, color: [0.6, 0.55, 0.42, 0.25], color1: [0.6, 0.55, 0.42, 0], fadeIn: 0.3, drag: 0.3 });
          break;
        case 'embers':
          // sparks lifting off the lava fields and drifting downwind
          fx.p.emit({ additive: true, pos: _a.set(x, gy + rand(0.1, 1.2), z), vel: _b.set(rand(0.2, 0.8), rand(0.5, 1.4), rand(-0.3, 0.3)), size: rand(0.03, 0.07), life: rand(2, 4), cell: ATLAS.SOFTDOT, color: [4, 1.4, 0.3, 1], color1: [1.2, 0.2, 0.02, 0], fadeIn: 0.15 });
          if (Math.random() < 0.06) fx.p.emit({ additive: false, pos: _a.set(x, gy + rand(1, 4), z), vel: _b.set(rand(0.4, 1), rand(-0.2, 0.1), rand(-0.3, 0.3)), size: 1.2, size1: 3, life: 5, cell: ATLAS.DUST, color: [0.16, 0.14, 0.13, 0.22], color1: [0.16, 0.14, 0.13, 0], fadeIn: 0.4, drag: 0.2 });
          break;
        case 'dust':
          // wind-blown grit skimming the mesa
          fx.p.emit({ additive: false, pos: _a.set(x - 3, gy + rand(0.05, 0.5), z), vel: _b.set(rand(2.5, 4.5), rand(0, 0.15), rand(-0.4, 0.4)), size: rand(0.6, 1.2), size1: rand(2, 3.4), life: rand(2.5, 4), cell: ATLAS.DUST, color: [0.78, 0.6, 0.42, 0.22], color1: [0.78, 0.6, 0.42, 0], fadeIn: 0.4, drag: 0.15 });
          if (Math.random() < 0.3) fx.p.emit({ additive: false, pos: _a.set(x, gy + rand(0.2, 2), z), vel: _b.set(rand(3, 5), rand(-0.1, 0.2), rand(-0.3, 0.3)), size: rand(0.03, 0.05), life: rand(1.5, 3), cell: ATLAS.SOFTDOT, color: [0.9, 0.75, 0.55, 0.7], color1: [0.9, 0.75, 0.55, 0], fadeIn: 0.2 });
          break;
        case 'rain': {
          // driving rain: stretched streaks plus a splash where each one lands
          const top = gy + rand(7, 12);
          fx.p.emit({ additive: false, pos: _a.set(x - 1.5, top, z), vel: _b.set(1.8, -16, 0.6), size: 0.035, life: (top - gy) / 16, cell: ATLAS.SOFTDOT, stretch: 0.05, color: [0.75, 0.82, 0.9, 0.55], color1: [0.75, 0.82, 0.9, 0.4], ground: gy + 0.02 });
          if (Math.random() < 0.12) fx.p.emit({ additive: false, pos: _a.set(x, gy + 0.05, z), vel: _b.set(0, 0.3, 0), size: 0.06, size1: 0.35, life: 0.35, cell: ATLAS.SOFTDOT, stretch: -1, color: [0.8, 0.86, 0.95, 0.4], color1: [0.8, 0.86, 0.95, 0] });
          break;
        }
        default:
          fx.p.emit({ additive: true, pos: _a.set(x, gy + rand(0.4, 3), z), vel: _b.set(rand(-0.15, 0.25), rand(0.02, 0.12), rand(-0.15, 0.15)), size: rand(0.03, 0.06), life: rand(4, 7), cell: ATLAS.SOFTDOT, color: [1.6, 1.3, 0.8, 0.7], color1: [1.2, 0.9, 0.5, 0], fadeIn: 0.4 });
      }
    }
  }
}

// ---------------------------------------------------------------------------
function trackTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  for (const x0 of [6, 42]) {
    const grd = g.createLinearGradient(x0, 0, x0 + 16, 0);
    grd.addColorStop(0, 'rgba(20,16,12,0)');
    grd.addColorStop(0.2, 'rgba(20,16,12,0.85)');
    grd.addColorStop(0.8, 'rgba(20,16,12,0.85)');
    grd.addColorStop(1, 'rgba(20,16,12,0)');
    g.fillStyle = grd;
    g.fillRect(x0, 0, 16, 64);
    g.fillStyle = 'rgba(10,8,6,0.9)';
    for (let y = 2; y < 64; y += 8) g.fillRect(x0 + 2, y, 12, 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class TrackMarks {
  constructor(scene, max = 1400) {
    this.max = max;
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iAlpha', this.alpha);
    const mat = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: trackTexture() } },
      vertexShader: `attribute float iAlpha; varying vec2 vUv; varying float vA;
        void main(){ vUv = uv; vA = iAlpha; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tMap; varying vec2 vUv; varying float vA;
        void main(){ vec4 t = texture2D(tMap, vUv); gl_FragColor = vec4(t.rgb, t.a * vA * 0.42); }`,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, max);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.ages = new Float32Array(max).fill(999);
    this.next = 0;
    this.n = 0;
    this.life = 14;
  }
  add(pos, yaw, width, normal) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.n = Math.min(this.max, this.n + 1);
    _q.setFromUnitVectors(_up, normal || _up);
    const r = new THREE.Quaternion().setFromAxisAngle(_up, yaw);
    _q.multiply(r);
    _m.compose(_a.set(pos.x, pos.y + 0.025, pos.z), _q, _s.set(width, 1, 0.6));
    this.mesh.setMatrixAt(i, _m);
    this.ages[i] = 0;
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  update(dt) {
    const a = this.alpha.array;
    for (let i = 0; i < this.n; i++) {
      this.ages[i] += dt;
      a[i] = clamp(1 - this.ages[i] / this.life, 0, 1);
    }
    this.alpha.needsUpdate = true;
  }
  clear() {
    this.n = 0;
    this.mesh.count = 0;
  }
}

// ---------------------------------------------------------------------------
function chevronTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.shadowColor = 'rgba(255,255,255,0.9)';
  g.shadowBlur = 8;
  g.strokeStyle = '#fff';
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(14, 14);
  g.lineTo(32, 36);
  g.lineTo(50, 14);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Glowing chevrons that stream along each enemy route toward the HQ. */
export class RouteMarkers {
  constructor(game) {
    this.game = game;
    const L = game.level;
    this.spacing = 4.5;
    this.items = [];
    for (const r of L.routes) for (let d = 0; d < r.length; d += this.spacing) this.items.push({ r, d0: d });
    const g = new THREE.PlaneGeometry(0.9, 0.9);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: chevronTexture(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, fog: false });
    // open-ground routes change length as the maze grows, so leave room
    this.cap = L.flow ? Math.max(this.items.length * 3, 240) : this.items.length;
    this.mesh = new THREE.InstancedMesh(g, mat, this.cap);
    this.mesh.count = this.items.length;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3);
    game.scene.add(this.mesh);
    this.offset = 0;
    this.vis = 1;
    this.col = new THREE.Color();
  }
  /** routes changed (open ground): restring the chevrons along the new ones */
  rebuild() {
    this.items = [];
    for (const r of this.game.level.routes) for (let d = 0; d < r.length && this.items.length < this.cap; d += this.spacing) this.items.push({ r, d0: d });
    this.mesh.count = this.items.length;
  }
  update(dt) {
    const g = this.game, L = g.level;
    const calm = g.phase === 'battle' && g.spawnQueue.length === 0 && g.nextWave && (g.countdown > 0 || g.waveIdx === 0);
    // on open ground the route is the whole puzzle: keep it faintly visible even mid-wave
    this.vis += ((calm ? 1 : L.flow ? 0.4 : 0.0) - this.vis) * Math.min(1, dt * 2);
    this.mesh.visible = this.vis > 0.01;
    if (!this.mesh.visible) return;
    this.offset = (this.offset + dt * 3.2) % this.spacing;
    const t = performance.now() / 1000;
    this.items.forEach((it, i) => {
      const d = it.d0 + this.offset;
      const r = it.r;
      if (d > r.length - 2) {
        _m.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(i, _m);
        return;
      }
      L.samplePath(r, d, _a, _b);
      const y = r.kind === 'sea' ? -0.67 : L.groundHeight(_a.x, _a.z) + 0.06; // float chevrons on sea lanes
      const yaw = Math.atan2(_b.x, _b.z);
      _q.setFromAxisAngle(_up, yaw);
      _m.compose(_a.setY(y), _q, _s.set(1, 1, 1));
      this.mesh.setMatrixAt(i, _m);
      const fade = clamp(d / 6, 0, 1) * clamp((r.length - d) / 8, 0, 1);
      const pulse = 0.6 + 0.4 * Math.sin(t * 4 - d * 0.6);
      const k = fade * pulse * this.vis;
      this.col.setRGB(1.6 * k, 0.35 * k, 0.15 * k);
      this.mesh.setColorAt(i, this.col);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
/** Night maps: vehicles throw headlight pools onto the ground ahead of them. */
export class Headlights {
  constructor(game, max = 80) {
    this.game = game;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const g = c.getContext('2d');
    // soft elongated pool: bright near the vehicle, feathering out ahead
    g.save();
    g.translate(32, 128);
    g.scale(1, 2.1);
    const grd = g.createRadialGradient(0, -6, 2, 0, -14, 44);
    grd.addColorStop(0, 'rgba(255,245,225,0.95)');
    grd.addColorStop(0.35, 'rgba(255,238,210,0.45)');
    grd.addColorStop(0.7, 'rgba(255,230,200,0.12)');
    grd.addColorStop(1, 'rgba(255,225,190,0)');
    g.fillStyle = grd;
    g.fillRect(-32, -64, 64, 64);
    g.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.42, 0.38, 0.32), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3, fog: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.max = max;
    game.scene.add(this.mesh);
  }
  update() {
    const g = this.game, L = g.level;
    let n = 0;
    const list = [...g.enemies, ...g.friendlies];
    for (const e of list) {
      if (n >= this.max) break;
      if (!e.alive || e.infantry || e.air || !e.rig || e.cloakVisual || e.drop > 0) continue;
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
      const r = e.rig.radius || 1;
      const x = e.pos.x + fx * (r + 1.4), z = e.pos.z + fz * (r + 1.4);
      _q.setFromAxisAngle(_up, e.yaw + Math.PI);
      _m.compose(_a.set(x, L.groundHeight(x, z) + 0.05, z), _q, _s.set(1.8 + r * 0.4, 1, 3.2));
      this.mesh.setMatrixAt(n++, _m);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
