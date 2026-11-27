// Enemy vehicle / aircraft models (Crimson Legion). Forward is +Z.
// Rig: { root, body, turret, pitch, muzzles[], recoil[], wheels[], rotors[], legs, material, radius, height }
import * as THREE from 'three';
import { Mesher, PAL } from '../core/modeling.js';
import { createModelMaterial } from '../core/materials.js';

const cache = new Map();
function geo(key, fn) {
  if (!cache.has(key)) {
    const m = new Mesher();
    fn(m);
    const g = m.build();
    g.userData.cached = true;
    cache.set(key, g);
  }
  return cache.get(key);
}
function mesh(g, mat, cast = true) {
  const o = new THREE.Mesh(g, mat);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
}
const C = PAL;
const H = { c: C.charcoal, m: 0.62, ro: 0.36 };
const H2 = { c: C.charcoal2, m: 0.62, ro: 0.4 };
const RED = { c: C.crimson, m: 0.3, ro: 0.38 };
const LIGHT = { c: C.red, m: 0, ro: 0.2, e: 3 };

function treads(m, len, w, h, x, y = 0) {
  m.sym((s) => {
    m.extrudeX([[-len / 2, 0.02], [len / 2, 0.02], [len / 2 + 0.12, h * 0.6], [len / 2 - 0.04, h], [-len / 2 + 0.04, h], [-len / 2 - 0.12, h * 0.6]], w, { p: [s * x, y, 0], c: C.rubber, m: 0.2, ro: 0.9, bevel: 0.02 });
    // track link ridges
    for (let i = 0; i < 9; i++) m.box(w + 0.02, 0.025, 0.04, { p: [s * x, y + h + 0.005, -len / 2 + 0.1 + i * (len - 0.2) / 8], c: 0x2a2a2a, m: 0.6, ro: 0.6, bevel: 0 });
    // road wheels visible through skirt gap
    for (let i = 0; i < 4; i++) m.cyl(h * 0.36, h * 0.36, w + 0.03, { p: [s * x, y + h * 0.42, -len / 2 + 0.22 + i * (len - 0.44) / 3], r3: [0, 0, Math.PI / 2], c: C.darkSteel, m: 0.8, ro: 0.45, seg: 10 });
  });
}

// ---------------------------------------------------------------------------
function buggy(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(
    mesh(
      geo('buggy', (m) => {
        m.extrudeX([[-0.6, 0.18], [0.55, 0.18], [0.72, 0.3], [0.35, 0.42], [-0.25, 0.48], [-0.62, 0.4]], 0.62, { ...H, p: [0, 0, 0] });
        m.extrudeX([[0.0, 0.42], [0.36, 0.42], [0.1, 0.6], [-0.15, 0.6]], 0.5, { c: C.glass, m: 0.6, ro: 0.1 });
        m.box(0.66, 0.05, 0.3, { ...RED, p: [0, 0.47, -0.3] });
        m.sym((s) => {
          m.box(0.05, 0.05, 1.1, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [s * 0.34, 0.2, 0] });
          m.box(0.08, 0.05, 0.04, { ...LIGHT, p: [s * 0.2, 0.32, 0.7] });
        });
        // roll cage
        m.sym((s) => m.box(0.04, 0.3, 0.04, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [s * 0.27, 0.62, -0.2], r3: [0.3, 0, 0] }));
        m.box(0.58, 0.04, 0.04, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [0, 0.76, -0.15] });
        m.cone(0.05, 0.2, { ...RED, p: [0, 0.3, 0.78], r3: [Math.PI / 2, 0, 0], seg: 4 });
      }),
      mat
    )
  );
  const wheels = [];
  for (const [x, z] of [[0.4, 0.42], [-0.4, 0.42], [0.42, -0.42], [-0.42, -0.42]]) {
    const w = mesh(geo('buggy-wheel', (m) => {
      m.cyl(0.19, 0.19, 0.16, { r3: [0, 0, Math.PI / 2], c: C.rubber, m: 0.1, ro: 0.95, seg: 12 });
      m.cyl(0.1, 0.1, 0.17, { r3: [0, 0, Math.PI / 2], c: C.steel, m: 0.8, ro: 0.4, seg: 6 });
    }), mat);
    w.position.set(x, 0.19, z);
    body.add(w);
    wheels.push(w);
  }
  const turret = new THREE.Group();
  turret.position.set(0, 0.62, -0.25);
  body.add(turret);
  turret.add(mesh(geo('buggy-gun', (m) => {
    m.cyl(0.06, 0.08, 0.12, { c: C.darkSteel, m: 0.8, ro: 0.4 });
    m.box(0.1, 0.1, 0.3, { c: C.gunmetal, m: 0.7, ro: 0.45, p: [0, 0.08, 0.1] });
    m.cyl(0.02, 0.02, 0.35, { c: C.black, m: 0.8, ro: 0.4, p: [0, 0.08, 0.38], r3: [Math.PI / 2, 0, 0], seg: 6 });
  }), mat));
  const mz = new THREE.Object3D();
  mz.position.set(0, 0.08, 0.58);
  turret.add(mz);
  return { root, body, turret, muzzles: [mz], recoil: [], wheels, radius: 0.7, height: 0.8 };
}

// ---------------------------------------------------------------------------
function apc(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(
    mesh(
      geo('apc', (m) => {
        m.extrudeX([[-0.85, 0.22], [0.7, 0.22], [0.95, 0.42], [0.62, 0.72], [-0.85, 0.75]], 0.92, { ...H2 });
        m.box(0.96, 0.08, 1.2, { ...RED, p: [0, 0.78, -0.15] });
        m.sym((s) => {
          m.extrudeX([[-0.8, 0.3], [0.65, 0.3], [0.62, 0.66], [-0.8, 0.66]], 0.05, { ...H, p: [s * 0.5, 0, 0] });
          m.box(0.08, 0.04, 0.04, { ...LIGHT, p: [s * 0.3, 0.55, 0.92] });
          for (let i = 0; i < 3; i++) m.box(0.03, 0.08, 0.12, { c: C.black, m: 0.5, ro: 0.5, p: [s * 0.53, 0.55, -0.5 + i * 0.3] });
        });
        m.box(0.5, 0.06, 0.05, { c: C.glass, m: 0.6, ro: 0.1, p: [0, 0.6, 0.86], r3: [-0.6, 0, 0] });
        m.box(0.6, 0.5, 0.06, { c: C.gunmetal, m: 0.7, ro: 0.45, p: [0, 0.5, -0.88] });
        // spikes
        for (let i = 0; i < 3; i++) m.cone(0.05, 0.25, { ...RED, p: [-0.3 + i * 0.3, 0.38, 1.02], r3: [Math.PI / 2, 0, 0], seg: 4 });
      }),
      mat
    )
  );
  const wheels = [];
  for (const z of [0.55, 0, -0.55])
    for (const x of [0.52, -0.52]) {
      const w = mesh(geo('apc-wheel', (m) => {
        m.cyl(0.23, 0.23, 0.18, { r3: [0, 0, Math.PI / 2], c: C.rubber, m: 0.1, ro: 0.95, seg: 12 });
        m.cyl(0.12, 0.12, 0.19, { r3: [0, 0, Math.PI / 2], c: C.darkSteel, m: 0.8, ro: 0.4, seg: 6 });
      }), mat);
      w.position.set(x, 0.23, z);
      body.add(w);
      wheels.push(w);
    }
  const turret = new THREE.Group();
  turret.position.set(0, 0.82, 0.2);
  body.add(turret);
  turret.add(mesh(geo('apc-tur', (m) => {
    m.cyl(0.2, 0.24, 0.14, { ...H, seg: 8 });
    m.box(0.12, 0.12, 0.5, { c: C.gunmetal, m: 0.7, ro: 0.45, p: [0, 0.06, 0.25] });
    m.cyl(0.03, 0.03, 0.4, { c: C.black, m: 0.8, ro: 0.4, p: [0, 0.06, 0.6], r3: [Math.PI / 2, 0, 0], seg: 6 });
  }), mat));
  const mz = new THREE.Object3D();
  mz.position.set(0, 0.06, 0.82);
  turret.add(mz);
  return { root, body, turret, muzzles: [mz], recoil: [], wheels, radius: 0.95, height: 1.0 };
}

// ---------------------------------------------------------------------------
function tank(mat, heavy = false) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const s = heavy ? 1.32 : 1;
  body.add(
    mesh(
      geo('tank-' + heavy, (m) => {
        treads(m, 1.7 * s, 0.32 * s, 0.34 * s, 0.5 * s);
        // wedge hull
        m.extrudeX([[-0.85 * s, 0.22 * s], [0.75 * s, 0.22 * s], [0.95 * s, 0.38 * s], [0.6 * s, 0.56 * s], [-0.8 * s, 0.6 * s], [-0.9 * s, 0.45 * s]], 0.78 * s, { ...H });
        // side skirts crimson
        m.sym((sg) => m.extrudeX([[-0.85 * s, 0.25 * s], [0.8 * s, 0.25 * s], [0.9 * s, 0.4 * s], [0.75 * s, 0.5 * s], [-0.85 * s, 0.5 * s]], 0.05, { ...RED, p: [sg * 0.68 * s, 0, 0] }));
        m.sym((sg) => m.box(0.1, 0.05, 0.05, { ...LIGHT, p: [sg * 0.3 * s, 0.46 * s, 0.86 * s] }));
        // engine deck grille
        for (let i = 0; i < 5; i++) m.box(0.5 * s, 0.03, 0.05, { c: C.black, m: 0.6, ro: 0.5, p: [0, 0.61 * s, -0.4 * s - i * 0.08 * s], bevel: 0 });
        if (heavy) {
          m.sym((sg) => {
            m.cyl(0.08, 0.08, 0.5, { c: C.gunmetal, m: 0.7, ro: 0.45, p: [sg * 0.45, 0.75, -0.7], r3: [Math.PI / 2, 0, 0], seg: 8 });
            m.box(0.25, 0.2, 0.5, { ...H2, p: [sg * 0.55, 0.75, -0.45] });
          });
          for (let i = 0; i < 4; i++) m.cone(0.05, 0.28, { ...RED, p: [-0.45 + i * 0.3, 0.42, 1.3], r3: [Math.PI / 2, 0, 0], seg: 4 });
        }
      }),
      mat
    )
  );
  const turret = new THREE.Group();
  turret.position.set(0, 0.6 * s, heavy ? 0.05 : -0.05);
  body.add(turret);
  turret.add(
    mesh(
      geo('tank-tur-' + heavy, (m) => {
        m.extrudeX([[-0.45 * s, 0], [0.38 * s, 0], [0.52 * s, 0.12 * s], [0.3 * s, 0.3 * s], [-0.4 * s, 0.32 * s]], 0.66 * s, { ...H2 });
        m.box(0.5 * s, 0.05, 0.25 * s, { ...RED, p: [0, 0.33 * s, -0.15 * s] });
        m.box(0.1, 0.06, 0.04, { ...LIGHT, p: [0.2 * s, 0.24 * s, 0.42 * s] });
        m.cyl(0.08, 0.1, 0.08, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [-0.15 * s, 0.36 * s, -0.1 * s] });
        m.cyl(0.015, 0.015, 0.6, { c: C.black, m: 0.6, ro: 0.5, p: [-0.25 * s, 0.6 * s, -0.35 * s], seg: 4 });
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.16 * s, 0.4 * s);
  turret.add(pitch);
  const xs = heavy ? [-0.15, 0.15] : [0];
  const muzzles = [], recoil = [];
  for (const x of xs) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    g.add(mesh(geo('tank-barrel-' + heavy, (m) => {
      const L = heavy ? 1.15 : 0.95;
      m.cyl(0.045 * s, 0.055 * s, L, { c: C.gunmetal, m: 0.8, ro: 0.4, p: [0, 0, L / 2], r3: [Math.PI / 2, 0, 0], seg: 10 });
      m.cyl(0.075 * s, 0.075 * s, 0.14, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [0, 0, L], r3: [Math.PI / 2, 0, 0], seg: 10 });
    }), mat));
    const mz = new THREE.Object3D();
    mz.position.set(0, 0, heavy ? 1.3 : 1.08);
    g.add(mz);
    muzzles.push(mz);
    recoil.push(g);
  }
  return { root, body, turret, pitch, muzzles, recoil, wheels: [], radius: heavy ? 1.25 : 0.95, height: heavy ? 1.2 : 0.95, treads: true };
}

// ---------------------------------------------------------------------------
function phantom(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(
    mesh(
      geo('phantom', (m) => {
        treads(m, 1.5, 0.26, 0.26, 0.48);
        m.extrudeX([[-0.8, 0.2], [0.8, 0.2], [1.0, 0.3], [0.2, 0.48], [-0.75, 0.46]], 0.8, { c: 0x1b1d22, m: 0.75, ro: 0.3 });
        m.sym((s) => {
          m.box(0.22, 0.2, 0.7, { c: 0x26282e, m: 0.7, ro: 0.35, p: [s * 0.32, 0.56, -0.15] });
          for (let i = 0; i < 2; i++) m.cyl(0.05, 0.05, 0.04, { c: C.red, m: 0, ro: 0.2, e: 2.5, p: [s * 0.32 + (i - 0.5) * 0.1, 0.56, 0.21], r3: [Math.PI / 2, 0, 0], seg: 8 });
        });
        m.box(0.7, 0.03, 0.04, { ...LIGHT, p: [0, 0.32, 0.92] });
      }),
      mat
    )
  );
  const turret = new THREE.Group();
  turret.position.set(0, 0.56, -0.1);
  body.add(turret);
  const muzzles = [new THREE.Vector3(0.32, 0, 0.3), new THREE.Vector3(-0.32, 0, 0.3)].map((p) => {
    const o = new THREE.Object3D();
    o.position.copy(p);
    turret.add(o);
    return o;
  });
  return { root, body, turret, muzzles, recoil: [], wheels: [], radius: 0.95, height: 0.7, treads: true };
}

// ---------------------------------------------------------------------------
function skimmer(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(
    mesh(
      geo('skimmer', (m) => {
        m.extrudeX([[-0.8, 0.2], [0.7, 0.2], [0.95, 0.35], [0.3, 0.55], [-0.7, 0.55], [-0.85, 0.4]], 0.9, { ...H });
        m.sym((s) => {
          m.cyl(0.26, 0.3, 0.2, { ...H2, p: [s * 0.58, 0.28, -0.45], seg: 14 });
          m.cyl(0.2, 0.2, 0.05, { c: 0xff5a2a, m: 0, ro: 0.3, e: 2.2, p: [s * 0.58, 0.17, -0.45], seg: 14 });
          m.cyl(0.2, 0.24, 0.18, { ...H2, p: [s * 0.58, 0.28, 0.45], seg: 14 });
          m.cyl(0.16, 0.16, 0.05, { c: 0xff5a2a, m: 0, ro: 0.3, e: 2.2, p: [s * 0.58, 0.17, 0.45], seg: 14 });
        });
        m.box(0.92, 0.05, 0.7, { ...RED, p: [0, 0.56, -0.1] });
        m.box(0.4, 0.12, 0.25, { c: C.glass, m: 0.6, ro: 0.1, p: [0, 0.58, 0.45], r3: [-0.4, 0, 0] });
        m.sym((s) => m.box(0.08, 0.04, 0.04, { ...LIGHT, p: [s * 0.3, 0.36, 0.92] }));
      }),
      mat
    )
  );
  const turret = new THREE.Group();
  turret.position.set(0, 0.6, -0.2);
  body.add(turret);
  turret.add(mesh(geo('skim-tur', (m) => {
    m.box(0.36, 0.14, 0.4, { ...H2 });
    m.sym((s) => m.box(0.1, 0.1, 0.45, { c: C.gunmetal, m: 0.7, ro: 0.45, p: [s * 0.14, 0.02, 0.32] }));
  }), mat));
  const muzzles = [-0.14, 0.14].map((x) => {
    const o = new THREE.Object3D();
    o.position.set(x, 0.02, 0.58);
    turret.add(o);
    return o;
  });
  return { root, body, turret, muzzles, recoil: [], wheels: [], radius: 0.95, height: 0.8, hover: 0.35 };
}

// ---------------------------------------------------------------------------
function strider(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const hipY = 1.25;
  const legs = { l: null, r: null };
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * 0.36, hipY, 0);
    body.add(hip);
    hip.add(mesh(geo('str-thigh', (m) => {
      m.box(0.18, 0.62, 0.24, { ...H2, p: [0, -0.3, 0.05] });
      m.cyl(0.13, 0.13, 0.26, { c: C.darkSteel, m: 0.8, ro: 0.4, r3: [0, 0, Math.PI / 2], seg: 10 });
    }), mat));
    const knee = new THREE.Group();
    knee.position.set(0, -0.62, 0.08);
    hip.add(knee);
    knee.add(mesh(geo('str-shin', (m) => {
      m.cyl(0.1, 0.1, 0.24, { c: C.darkSteel, m: 0.8, ro: 0.4, r3: [0, 0, Math.PI / 2], seg: 10 });
      m.box(0.15, 0.6, 0.18, { ...H, p: [0, -0.3, -0.05] });
      m.box(0.16, 0.2, 0.06, { ...RED, p: [0, -0.2, 0.06] });
      m.extrudeX([[-0.2, 0], [0.28, 0], [0.2, 0.08], [-0.15, 0.1]], 0.24, { ...H2, p: [0, -0.62, 0] });
    }), mat));
    legs[s < 0 ? 'l' : 'r'] = { hip, knee };
  }
  const turret = new THREE.Group();
  turret.position.set(0, hipY + 0.05, 0);
  body.add(turret);
  turret.add(mesh(geo('str-cab', (m) => {
    m.extrudeX([[-0.45, 0], [0.35, 0], [0.55, 0.2], [0.3, 0.5], [-0.4, 0.48]], 0.7, { ...H });
    m.box(0.72, 0.06, 0.5, { ...RED, p: [0, 0.5, -0.1] });
    m.box(0.36, 0.08, 0.04, { ...LIGHT, p: [0, 0.3, 0.52] });
    m.sym((s) => {
      m.box(0.16, 0.2, 0.55, { c: C.gunmetal, m: 0.7, ro: 0.45, p: [s * 0.47, 0.18, 0.15] });
      m.cyl(0.035, 0.035, 0.4, { c: C.black, m: 0.8, ro: 0.4, p: [s * 0.47, 0.18, 0.6], r3: [Math.PI / 2, 0, 0], seg: 6 });
    });
    m.cyl(0.02, 0.02, 0.5, { c: C.black, m: 0.6, ro: 0.5, p: [-0.2, 0.75, -0.3], seg: 4 });
  }), mat));
  const muzzles = [-0.47, 0.47].map((x) => {
    const o = new THREE.Object3D();
    o.position.set(x, 0.18, 0.82);
    turret.add(o);
    return o;
  });
  return { root, body, turret, muzzles, recoil: [], wheels: [], legs, radius: 0.9, height: 1.9, walker: true };
}

// ---------------------------------------------------------------------------
function gunship(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(
    mesh(
      geo('gunship', (m) => {
        m.extrudeX([[-0.4, -0.15], [0.55, -0.12], [0.85, 0.05], [0.45, 0.3], [-0.5, 0.25]], 0.62, { ...H });
        m.box(0.3, 0.14, 1.2, { ...H2, p: [0, 0.08, -0.95] });
        m.box(0.05, 0.4, 0.3, { ...RED, p: [0, 0.3, -1.45] });
        m.box(0.8, 0.04, 0.18, { ...RED, p: [0, 0.12, -1.45] });
        m.box(0.42, 0.1, 0.3, { c: C.glass, m: 0.6, ro: 0.08, p: [0, 0.22, 0.45], r3: [-0.5, 0, 0] });
        // stub wings w/ rocket pods
        m.box(1.5, 0.05, 0.3, { ...H2, p: [0, 0.0, -0.05] });
        m.sym((s) => {
          m.cyl(0.08, 0.08, 0.45, { c: C.gunmetal, m: 0.7, ro: 0.45, p: [s * 0.65, -0.1, 0.0], r3: [Math.PI / 2, 0, 0], seg: 8 });
          m.box(0.06, 0.04, 0.04, { ...LIGHT, p: [s * 0.76, 0.0, -0.05] });
        });
        m.cyl(0.05, 0.06, 0.25, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [0, 0.38, 0], seg: 8 });
      }),
      mat
    )
  );
  const rotor = new THREE.Group();
  rotor.position.set(0, 0.52, 0);
  body.add(rotor);
  rotor.add(mesh(geo('rotor', (m) => {
    for (let i = 0; i < 4; i++) m.box(2.0, 0.02, 0.1, { c: C.darkSteel, m: 0.6, ro: 0.5, r3: [0, (i / 4) * Math.PI, 0], bevel: 0 });
    m.cyl(0.1, 0.1, 0.08, { c: C.gunmetal, m: 0.7, ro: 0.4, seg: 8 });
  }), mat, false));
  const tail = new THREE.Group();
  tail.position.set(0.08, 0.15, -1.5);
  body.add(tail);
  tail.add(mesh(geo('tailrotor', (m) => {
    for (let i = 0; i < 3; i++) m.box(0.02, 0.45, 0.06, { c: C.darkSteel, m: 0.6, ro: 0.5, r3: [(i / 3) * Math.PI, 0, 0], bevel: 0 });
  }), mat, false));
  const muzzles = [0.65, -0.65].map((x) => {
    const o = new THREE.Object3D();
    o.position.set(x, -0.1, 0.25);
    body.add(o);
    return o;
  });
  return { root, body, turret: null, muzzles, recoil: [], wheels: [], rotors: [rotor], tailRotor: tail, radius: 1.0, height: 0.8, air: true };
}

function hornet(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(mesh(geo('hornet', (m) => {
    m.extrudeY([[0, 0.7], [0.65, -0.35], [0.2, -0.2], [0, -0.45], [-0.2, -0.2], [-0.65, -0.35]], 0.14, { ...H });
    m.extrudeY([[0, 0.5], [0.22, -0.1], [-0.22, -0.1]], 0.06, { ...RED, p: [0, 0.14, 0] });
    m.cone(0.08, 0.3, { c: C.glass, m: 0.6, ro: 0.1, p: [0, 0.18, 0.15], r3: [Math.PI / 2, 0, 0], seg: 6 });
    m.sym((s) => {
      m.cyl(0.07, 0.09, 0.3, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [s * 0.25, 0.07, -0.42], r3: [Math.PI / 2, 0, 0], seg: 8 });
      m.cyl(0.06, 0.06, 0.03, { c: 0xff6a2a, m: 0, ro: 0.3, e: 3, p: [s * 0.25, 0.07, -0.58], r3: [Math.PI / 2, 0, 0], seg: 8 });
      m.box(0.06, 0.03, 0.03, { ...LIGHT, p: [s * 0.62, 0.08, -0.33] });
    });
  }), mat));
  const mz = new THREE.Object3D();
  mz.position.set(0, 0.0, 0.7);
  body.add(mz);
  return { root, body, turret: null, muzzles: [mz], recoil: [], wheels: [], radius: 0.7, height: 0.3, air: true };
}

// ---------------------------------------------------------------------------
function behemoth(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(
    mesh(
      geo('behemoth', (m) => {
        // four tread pods
        for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          m.extrudeX([[-0.75, 0.02], [0.75, 0.02], [0.9, 0.4], [0.7, 0.65], [-0.7, 0.65], [-0.9, 0.4]], 0.55, { c: C.rubber, m: 0.2, ro: 0.9, p: [x * 1.05, 0, z * 0.9] });
          m.extrudeX([[-0.75, 0.3], [0.75, 0.3], [0.85, 0.5], [0.7, 0.72], [-0.7, 0.72], [-0.85, 0.5]], 0.6, { ...RED, p: [x * 1.05, 0.02, z * 0.9] });
        }
        // massive hull
        m.extrudeX([[-1.9, 0.6], [1.6, 0.6], [2.1, 0.9], [1.7, 1.45], [-1.7, 1.5], [-2.0, 1.1]], 1.9, { ...H });
        m.extrudeX([[-1.5, 1.45], [1.1, 1.45], [1.3, 1.6], [0.9, 1.85], [-1.4, 1.85]], 1.5, { ...H2 });
        // ram plates + spikes
        for (let i = 0; i < 6; i++) m.cone(0.1, 0.5, { ...RED, p: [-0.75 + i * 0.3, 0.85, 2.15], r3: [Math.PI / 2, 0, 0], seg: 4 });
        m.sym((s) => {
          for (let i = 0; i < 5; i++) m.box(0.06, 0.25, 0.5, { c: C.black, m: 0.6, ro: 0.5, p: [s * 0.98, 1.1, -1.3 + i * 0.55] });
          m.box(0.16, 0.08, 0.06, { ...LIGHT, p: [s * 0.6, 1.2, 1.95] });
          m.cyl(0.14, 0.16, 0.9, { c: C.gunmetal, m: 0.7, ro: 0.45, p: [s * 0.7, 2.0, -1.4], seg: 10 });
          m.cyl(0.17, 0.17, 0.1, { c: C.black, m: 0.6, ro: 0.5, p: [s * 0.7, 2.45, -1.4], seg: 10 });
        });
        m.box(1.9, 0.08, 0.5, { ...RED, p: [0, 1.5, 0.9] });
      }),
      mat
    )
  );
  const turret = new THREE.Group();
  turret.position.set(0, 1.85, 0.1);
  body.add(turret);
  turret.add(mesh(geo('beh-tur', (m) => {
    m.extrudeX([[-0.8, 0], [0.7, 0], [0.9, 0.25], [0.5, 0.6], [-0.75, 0.6]], 1.3, { ...H2 });
    m.box(1.0, 0.06, 0.6, { ...RED, p: [0, 0.62, -0.2] });
    m.box(0.4, 0.08, 0.05, { ...LIGHT, p: [0, 0.4, 0.82] });
  }), mat));
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.32, 0.75);
  turret.add(pitch);
  const muzzles = [], recoil = [];
  for (const x of [-0.28, 0.28]) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    g.add(mesh(geo('beh-barrel', (m) => {
      m.cyl(0.09, 0.11, 1.7, { c: C.gunmetal, m: 0.8, ro: 0.4, p: [0, 0, 0.85], r3: [Math.PI / 2, 0, 0], seg: 12 });
      m.cyl(0.14, 0.14, 0.25, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [0, 0, 1.7], r3: [Math.PI / 2, 0, 0], seg: 12 });
    }), mat));
    const mz = new THREE.Object3D();
    mz.position.set(0, 0, 1.9);
    g.add(mz);
    muzzles.push(mz);
    recoil.push(g);
  }
  return { root, body, turret, pitch, muzzles, recoil, wheels: [], radius: 2.2, height: 2.6, treads: true };
}

// ---------------------------------------------------------------------------
function mender(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(
    mesh(
      geo('mender', (m) => {
        m.extrudeX([[-0.75, 0.22], [0.6, 0.22], [0.82, 0.4], [0.55, 0.62], [-0.75, 0.62]], 0.86, { ...H2 });
        m.box(0.88, 0.06, 0.7, { ...RED, p: [0, 0.65, -0.3] });
        // repair crane + emitter
        m.cyl(0.08, 0.1, 0.3, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [0, 0.8, -0.35], seg: 8 });
        m.box(0.08, 0.08, 0.7, { c: C.gunmetal, m: 0.7, ro: 0.45, p: [0, 1.0, -0.15], r3: [-0.5, 0, 0] });
        m.sphere(0.12, { c: 0x5dff8a, m: 0, ro: 0.2, e: 2.4, p: [0, 1.2, 0.15] });
        m.torus(0.16, 0.025, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [0, 1.2, 0.15], r3: [Math.PI / 2, 0, 0], seg: 14 });
        m.sym((s) => {
          m.box(0.08, 0.04, 0.04, { ...LIGHT, p: [s * 0.3, 0.5, 0.86] });
          m.box(0.05, 0.12, 0.12, { c: 0x5dff8a, m: 0, ro: 0.2, e: 2, p: [s * 0.45, 0.5, -0.5] });
        });
        m.box(0.5, 0.06, 0.05, { c: C.glass, m: 0.6, ro: 0.1, p: [0, 0.55, 0.72], r3: [-0.6, 0, 0] });
      }),
      mat
    )
  );
  const wheels = [];
  for (const z of [0.45, -0.45])
    for (const x of [0.48, -0.48]) {
      const w = mesh(geo('apc-wheel', (m) => {
        m.cyl(0.23, 0.23, 0.18, { r3: [0, 0, Math.PI / 2], c: C.rubber, m: 0.1, ro: 0.95, seg: 12 });
        m.cyl(0.12, 0.12, 0.19, { r3: [0, 0, Math.PI / 2], c: C.darkSteel, m: 0.8, ro: 0.4, seg: 6 });
      }), mat);
      w.position.set(x, 0.23, z);
      body.add(w);
      wheels.push(w);
    }
  const em = new THREE.Object3D();
  em.position.set(0, 1.2, 0.15);
  body.add(em);
  return { root, body, turret: null, muzzles: [em], recoil: [], wheels, radius: 0.85, height: 1.25 };
}

function aegis(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(
    mesh(
      geo('aegis', (m) => {
        treads(m, 1.6, 0.3, 0.32, 0.52);
        m.extrudeX([[-0.85, 0.22], [0.75, 0.22], [0.92, 0.36], [0.55, 0.6], [-0.8, 0.62]], 0.86, { ...H });
        m.sym((sg) => m.extrudeX([[-0.85, 0.25], [0.8, 0.25], [0.9, 0.4], [0.75, 0.5], [-0.85, 0.5]], 0.05, { ...RED, p: [sg * 0.7, 0, 0] }));
        // projector mast
        m.cyl(0.18, 0.26, 0.35, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [0, 0.8, -0.15], seg: 10 });
        m.cyl(0.05, 0.06, 0.6, { c: C.gunmetal, m: 0.7, ro: 0.4, p: [0, 1.2, -0.15], seg: 8 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          m.box(0.05, 0.5, 0.05, { c: C.darkSteel, m: 0.8, ro: 0.4, p: [Math.cos(a) * 0.22, 1.25, -0.15 + Math.sin(a) * 0.22], r3: [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3] });
        }
        m.sphere(0.13, { c: 0xff6a4a, m: 0, ro: 0.2, e: 2.6, p: [0, 1.55, -0.15] });
        m.sym((sg) => m.box(0.1, 0.05, 0.05, { ...LIGHT, p: [sg * 0.3, 0.45, 0.9] }));
      }),
      mat
    )
  );
  const em = new THREE.Object3D();
  em.position.set(0, 1.55, -0.15);
  body.add(em);
  return { root, body, turret: null, muzzles: [em], recoil: [], wheels: [], radius: 0.95, height: 1.6, treads: true };
}

function mortar(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(
    mesh(
      geo('mortar', (m) => {
        treads(m, 1.8, 0.34, 0.36, 0.55);
        m.extrudeX([[-0.95, 0.22], [0.8, 0.22], [0.98, 0.4], [0.7, 0.62], [-0.9, 0.66]], 0.9, { ...H2 });
        m.box(0.92, 0.06, 1.0, { ...RED, p: [0, 0.68, -0.25] });
        // stabiliser spades
        m.sym((sg) => m.box(0.06, 0.3, 0.4, { c: C.darkSteel, m: 0.8, ro: 0.45, p: [sg * 0.55, 0.3, -0.95], r3: [0.5, 0, 0] }));
        m.sym((sg) => m.box(0.08, 0.04, 0.04, { ...LIGHT, p: [sg * 0.3, 0.48, 0.97] }));
      }),
      mat
    )
  );
  const turret = new THREE.Group();
  turret.position.set(0, 0.68, -0.15);
  body.add(turret);
  turret.add(mesh(geo('mortar-tur', (m) => {
    m.cyl(0.36, 0.42, 0.2, { ...H, seg: 10 });
    m.sym((s) => m.box(0.08, 0.35, 0.3, { c: C.gunmetal, m: 0.7, ro: 0.45, p: [s * 0.25, 0.25, 0] }));
  }), mat));
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.35, 0);
  pitch.rotation.x = -0.95;
  turret.add(pitch);
  const g = new THREE.Group();
  pitch.add(g);
  g.add(mesh(geo('mortar-tube', (m) => {
    m.cyl(0.17, 0.2, 1.1, { c: C.gunmetal, m: 0.8, ro: 0.4, p: [0, 0, 0.35], r3: [Math.PI / 2, 0, 0], seg: 12 });
    m.cyl(0.21, 0.21, 0.12, { c: C.black, m: 0.6, ro: 0.5, p: [0, 0, 0.88], r3: [Math.PI / 2, 0, 0], seg: 12 });
    m.torus(0.2, 0.03, { ...RED, p: [0, 0, 0.55], seg: 14 });
  }), mat));
  const mz = new THREE.Object3D();
  mz.position.set(0, 0, 0.95);
  g.add(mz);
  return { root, body, turret, pitch, muzzles: [mz], recoil: [g], wheels: [], radius: 1.0, height: 1.3, treads: true };
}

// Friendly (Perimeter Command) units for the Armoured Support power ----------
function guardian(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const P = PAL;
  body.add(
    mesh(
      geo('guardian', (m) => {
        treads(m, 1.75, 0.32, 0.34, 0.52);
        m.extrudeX([[-0.88, 0.22], [0.72, 0.22], [0.98, 0.42], [0.66, 0.6], [-0.85, 0.62]], 0.82, { c: P.tan, m: 0.4, ro: 0.5 });
        m.sym((sg) => m.box(0.06, 0.24, 1.5, { c: P.olive, m: 0.45, ro: 0.5, p: [sg * 0.7, 0.4, 0] }));
        m.hazardStrip(0.7, 0.05, 0.02, { p: [0, 0.56, 0.78], axis: 'x' });
        m.sym((sg) => m.box(0.1, 0.05, 0.05, { c: P.cyan, m: 0, ro: 0.2, e: 2.5, p: [sg * 0.3, 0.46, 0.92] }));
        for (let i = 0; i < 4; i++) m.box(0.55, 0.03, 0.05, { c: P.black, m: 0.6, ro: 0.5, p: [0, 0.63, -0.4 - i * 0.09], bevel: 0 });
      }),
      mat
    )
  );
  const turret = new THREE.Group();
  turret.position.set(0, 0.62, -0.05);
  body.add(turret);
  turret.add(mesh(geo('guardian-tur', (m) => {
    m.lathe([[0, 0], [0.46, 0], [0.5, 0.08], [0.42, 0.26], [0.26, 0.34], [0, 0.36]], { c: P.olive, m: 0.45, ro: 0.5, seg: 14 });
    m.box(0.12, 0.06, 0.04, { c: P.cyan, m: 0, ro: 0.2, e: 2, p: [0.18, 0.24, 0.4] });
    m.cyl(0.09, 0.1, 0.08, { c: P.gunmetal, m: 0.6, ro: 0.5, p: [-0.15, 0.38, -0.1] });
  }), mat));
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.17, 0.35);
  turret.add(pitch);
  const g = new THREE.Group();
  pitch.add(g);
  g.add(mesh(geo('guardian-barrel', (m) => {
    m.cyl(0.05, 0.06, 1.0, { c: P.gunmetal, m: 0.8, ro: 0.4, p: [0, 0, 0.5], r3: [Math.PI / 2, 0, 0], seg: 10 });
    m.box(0.13, 0.1, 0.16, { c: P.darkSteel, m: 0.8, ro: 0.4, p: [0, 0, 1.0], bevel: 0.02 });
  }), mat));
  const mz = new THREE.Object3D();
  mz.position.set(0, 0, 1.12);
  g.add(mz);
  return { root, body, turret, pitch, muzzles: [mz], recoil: [g], wheels: [], radius: 0.95, height: 1.0, treads: true };
}

function dropship(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const P = PAL;
  body.add(
    mesh(
      geo('dropship', (m) => {
        m.extrudeX([[-1.6, 0.2], [1.3, 0.2], [1.9, 0.55], [1.2, 1.0], [-1.4, 1.0], [-1.8, 0.6]], 1.4, { c: P.olive, m: 0.45, ro: 0.5 });
        m.box(0.8, 0.25, 0.5, { c: P.glass, m: 0.6, ro: 0.08, p: [0, 0.95, 1.2], r3: [-0.5, 0, 0] });
        m.sym((s) => {
          m.box(1.4, 0.12, 0.8, { c: P.oliveDark, m: 0.5, ro: 0.5, p: [s * 1.3, 0.75, -0.2] });
          m.cyl(0.38, 0.42, 0.9, { c: P.gunmetal, m: 0.7, ro: 0.45, p: [s * 2.0, 0.75, -0.2], r3: [Math.PI / 2, 0, 0], seg: 14 });
          m.cyl(0.3, 0.3, 0.06, { c: 0x7fd6ff, m: 0, ro: 0.2, e: 3, p: [s * 2.0, 0.75, -0.66], r3: [Math.PI / 2, 0, 0], seg: 14 });
          m.box(0.1, 0.05, 0.05, { c: P.red, m: 0, ro: 0.2, e: 3, p: [s * 2.0, 1.2, -0.2] });
        });
        m.box(0.15, 0.7, 0.6, { c: P.olive, m: 0.45, ro: 0.5, p: [0, 1.35, -1.4] });
        m.hazardStrip(1.2, 0.08, 0.02, { p: [0, 0.6, 1.62], axis: 'x' });
        // cargo clamps
        m.sym((s) => m.box(0.08, 0.3, 1.6, { c: P.darkSteel, m: 0.8, ro: 0.4, p: [s * 0.62, 0.05, 0] }));
      }),
      mat
    )
  );
  return { root, body, turret: null, muzzles: [], recoil: [], wheels: [], radius: 2.2, height: 1.4, air: true };
}

export const UNIT_BUILDERS = {
  mender,
  aegis,
  mortar,
  guardian,
  dropship,
  buggy,
  apc,
  tank: (m) => tank(m, false),
  juggernaut: (m) => tank(m, true),
  phantom,
  skimmer,
  strider,
  gunship,
  hornet,
  behemoth,
};

export function buildUnitModel(type) {
  const mat = createModelMaterial({ panelScale: 0.3 });
  const rig = UNIT_BUILDERS[type](mat);
  rig.material = mat;
  return rig;
}
