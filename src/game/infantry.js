// Instanced, procedurally animated infantry. Every soldier is 3 instanced parts
// (body w/ arms+weapon, left leg, right leg) so hundreds render in a few draw calls.
import * as THREE from 'three';
import { Mesher, PAL } from '../core/modeling.js';
import { createModelMaterial } from '../core/materials.js';

const HIP = 0.36;

function bodyGeo(variant) {
  const m = new Mesher();
  const uni = variant === 'rocketeer' ? 0x4a2a2a : 0x3a3a40;
  const armor = variant === 'rocketeer' ? PAL.crimsonBright : PAL.crimson;
  // torso
  m.box(0.24, 0.26, 0.15, { p: [0, HIP + 0.15, 0], c: uni, m: 0.1, ro: 0.8, bevel: 0.04 });
  m.box(0.26, 0.14, 0.17, { p: [0, HIP + 0.2, 0.005], c: armor, m: 0.3, ro: 0.6, bevel: 0.04 });
  // belt
  m.box(0.25, 0.04, 0.16, { p: [0, HIP + 0.03, 0], c: 0x202022, m: 0.2, ro: 0.7, bevel: 0.01 });
  // head + helmet + visor
  m.sphere(0.075, { p: [0, HIP + 0.36, 0], c: 0xb08c70, m: 0, ro: 0.7, seg: 8, segV: 6 });
  m.sphere(0.092, { p: [0, HIP + 0.39, -0.005], c: armor, m: 0.4, ro: 0.45, seg: 10, segV: 6, thetaLen: Math.PI * 0.55 });
  m.box(0.12, 0.03, 0.04, { p: [0, HIP + 0.36, 0.065], c: PAL.red, m: 0, ro: 0.2, e: 3, bevel: 0 });
  // backpack
  m.box(0.17, 0.18, 0.08, { p: [0, HIP + 0.17, -0.11], c: 0x2a2a2e, m: 0.2, ro: 0.7, bevel: 0.025 });
  // arms (holding weapon forward)
  m.box(0.07, 0.07, 0.22, { p: [0.15, HIP + 0.2, 0.07], r3: [0.35, -0.2, 0], c: uni, m: 0.1, ro: 0.8, bevel: 0.02 });
  m.box(0.07, 0.07, 0.22, { p: [-0.13, HIP + 0.18, 0.09], r3: [0.5, 0.35, 0], c: uni, m: 0.1, ro: 0.8, bevel: 0.02 });
  if (variant === 'rocketeer') {
    m.cyl(0.055, 0.055, 0.6, { p: [0.12, HIP + 0.34, 0.02], r3: [Math.PI / 2, 0, 0], c: 0x3c4038, m: 0.5, ro: 0.5, seg: 8 });
    m.cyl(0.065, 0.065, 0.06, { p: [0.12, HIP + 0.34, 0.33], r3: [Math.PI / 2, 0, 0], c: PAL.black, m: 0.5, ro: 0.5, seg: 8 });
    m.box(0.04, 0.02, 0.02, { p: [0.12, HIP + 0.4, -0.25], c: PAL.red, m: 0, ro: 0.2, e: 3, bevel: 0 });
  } else {
    m.box(0.035, 0.05, 0.42, { p: [0.02, HIP + 0.2, 0.2], c: 0x1b1b1d, m: 0.6, ro: 0.45, bevel: 0.01 });
    m.box(0.03, 0.08, 0.05, { p: [0.02, HIP + 0.15, 0.12], c: 0x1b1b1d, m: 0.6, ro: 0.45, bevel: 0.01 });
  }
  return m.build();
}

function legGeo() {
  const m = new Mesher();
  m.box(0.09, 0.34, 0.1, { p: [0, -0.17, 0], c: 0x34343a, m: 0.1, ro: 0.8, bevel: 0.03 });
  m.box(0.1, 0.06, 0.15, { p: [0, -0.33, 0.02], c: 0x1c1c1e, m: 0.2, ro: 0.7, bevel: 0.02 });
  m.box(0.1, 0.08, 0.04, { p: [0, -0.12, 0.05], c: PAL.crimson, m: 0.3, ro: 0.6, bevel: 0.015 });
  return m.build();
}

const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _t = new THREE.Matrix4(), _l = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler(), _c = new THREE.Color();

export class InfantryRenderer {
  constructor(scene, cap = 320) {
    this.cap = cap;
    this.mat = createModelMaterial({ panelScale: 0 });
    this.mat.userData.uniforms.uPanelScale.value = 0;
    this.mat.userData.uniforms.uRim.value = 0.22;
    this.mat.userData.uniforms.uRimColor.value.setRGB(1.0, 0.25, 0.15);
    const leg = legGeo();
    this.variants = {};
    for (const v of ['conscript', 'rocketeer']) {
      const body = new THREE.InstancedMesh(bodyGeo(v), this.mat, cap);
      const lL = new THREE.InstancedMesh(leg, this.mat, cap);
      const lR = new THREE.InstancedMesh(leg, this.mat, cap);
      for (const im of [body, lL, lR]) {
        im.count = 0;
        im.castShadow = true;
        im.receiveShadow = true;
        im.frustumCulled = false;
        im.setColorAt(0, new THREE.Color(1, 1, 1));
        scene.add(im);
      }
      this.variants[v] = { body, lL, lR, n: 0 };
    }
  }

  /** Write instance transforms for every soldier in `list` (enemies with .inf data). */
  update(list) {
    for (const v of Object.values(this.variants)) v.n = 0;
    for (const e of list) {
      const V = this.variants[e.type === 'rocketeer' ? 'rocketeer' : 'conscript'];
      if (!V || V.n >= this.cap) continue;
      const i = V.n++;
      const s = e.scale || 1.15;
      const fall = e.fall || 0;
      const sink = e.sink || 0;
      // root: T * Ry * Rx(fall)
      _e.set(-fall * (Math.PI / 2) * (e.fallDir || 1), e.yaw, 0, 'YXZ');
      _q.setFromEuler(_e);
      _m.compose(_p.set(e.pos.x, e.pos.y - sink, e.pos.z), _q, _s.set(s, s, s));
      const bob = fall > 0 ? 0 : Math.abs(Math.sin(e.walk)) * 0.035;
      _t.makeTranslation(0, bob, 0);
      _l.multiplyMatrices(_m, _t);
      V.body.setMatrixAt(i, _l);
      const sw = fall > 0 ? 0.3 : Math.sin(e.walk) * 0.6;
      _r.makeRotationX(sw);
      _t.makeTranslation(-0.065, HIP + bob, 0);
      _l.multiplyMatrices(_m, _t).multiply(_r);
      V.lL.setMatrixAt(i, _l);
      _r.makeRotationX(-sw);
      _t.makeTranslation(0.065, HIP + bob, 0);
      _l.multiplyMatrices(_m, _t).multiply(_r);
      V.lR.setMatrixAt(i, _l);
      const ch = e.char || 0, fl = e.flash || 0;
      _c.setRGB(1 - ch * 0.9 + fl * 2, 1 - ch * 0.9 + fl * 2, 1 - ch * 0.9 + fl * 2);
      V.body.setColorAt(i, _c);
      V.lL.setColorAt(i, _c);
      V.lR.setColorAt(i, _c);
    }
    for (const V of Object.values(this.variants)) {
      for (const im of [V.body, V.lL, V.lR]) {
        im.count = V.n;
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
    }
  }
}
