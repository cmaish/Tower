// Enemy vehicle / aircraft models (Crimson Legion). Forward is +Z.
// Rig: { root, body, turret, pitch, muzzles[], recoil[], wheels[], rotors[], legs, material, radius, height }
// Naval rigs (Tidebreak) may also carry stacks[] (funnel tops for smoke); their y=0 is the waterline.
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

// ---------------------------------------------------------------------------
// Act II roster + bosses
const BONE = { c: C.bone, m: 0.1, ro: 0.62 };
const VIR = { c: C.viridium, m: 0, ro: 0.25, e: 3 };
const GUN = { c: C.gunmetal, m: 0.75, ro: 0.42 };
const DSTEEL = { c: C.darkSteel, m: 0.8, ro: 0.4 };
const ENGINE = { c: 0xff5a2a, m: 0, ro: 0.3, e: 2.4 };
const BLACK = { c: C.black, m: 0.4, ro: 0.7 };
const _up = new THREE.Vector3(0, 1, 0);
const _sv = new THREE.Vector3();
const _sq = new THREE.Quaternion();
const _se = new THREE.Euler();

/** Placement for a Y-aligned part spanning point a -> b. */
function span(a, b) {
  _sv.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _sv.length();
  _se.setFromQuaternion(_sq.setFromUnitVectors(_up, _sv.normalize()));
  return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r3: [_se.x, _se.y, _se.z], len };
}
/** Square-section strut from a to b. */
function strut(m, a, b, t, o = {}, t2 = t) {
  const s = span(a, b);
  m.box(t, s.len, t2, { bevel: 0, ...o, p: s.p, r3: s.r3 });
}
/** Round rod from a (radius r) to b (radius r2). */
function rod(m, a, b, r, o = {}, r2 = r) {
  const s = span(a, b);
  m.cyl(r2, r, s.len, { seg: 8, ...o, p: s.p, r3: s.r3 });
}
function node(parent, x, y, z) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---------------------------------------------------------------------------
function sapper(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.add(
    mesh(
      geo('sapper', (m) => {
        // spine chassis + crimson cowl over the forks
        m.extrudeX([[-0.52, 0.22], [0.12, 0.24], [0.36, 0.38], [0.3, 0.5], [0.0, 0.47], [-0.3, 0.41], [-0.55, 0.34]], 0.26, { ...H });
        m.extrudeX([[0.06, 0.43], [0.36, 0.44], [0.52, 0.5], [0.42, 0.6], [0.1, 0.57]], 0.32, { ...RED });
        m.box(0.18, 0.04, 0.04, { ...LIGHT, bevel: 0, p: [0, 0.53, 0.5] });
        m.cone(0.035, 0.2, { ...BONE, p: [0, 0.5, 0.62], r3: [Math.PI / 2, 0, 0], seg: 5 });
        // forks, mudguard, handlebars, seat
        m.sym((s) => strut(m, [s * 0.075, 0.17, 0.5], [s * 0.075, 0.5, 0.3], 0.035, DSTEEL));
        m.box(0.14, 0.025, 0.3, { ...H2, p: [0, 0.37, 0.53], r3: [-0.2, 0, 0], bevel: 0.01 });
        m.box(0.46, 0.03, 0.03, { ...DSTEEL, p: [0, 0.63, 0.26], bevel: 0 });
        m.sym((s) => m.box(0.05, 0.05, 0.08, { ...BLACK, p: [s * 0.22, 0.63, 0.24] }));
        m.box(0.18, 0.06, 0.24, { ...BLACK, p: [0, 0.49, 0.02] });
        // swingarm, axle, drum cradle, exhaust
        m.sym((s) => strut(m, [s * 0.1, 0.36, -0.12], [s * 0.26, 0.2, -0.36], 0.04, DSTEEL));
        m.cyl(0.035, 0.035, 0.62, { ...GUN, p: [0, 0.2, -0.36], r3: [0, 0, Math.PI / 2], seg: 6 });
        m.box(0.46, 0.04, 0.42, { ...DSTEEL, p: [0, 0.35, -0.3] });
        m.sym((s) => m.box(0.06, 0.08, 0.34, { ...H2, p: [s * 0.13, 0.4, -0.3] }));
        rod(m, [0.1, 0.26, -0.05], [0.17, 0.3, -0.56], 0.03, GUN);
        // the payload: a big glowing explosive drum across the rear deck
        const DY = 0.57, DZ = -0.3, DR = 0.2;
        const band = (x0, x1, o, r = DR) => m.cyl(r, r, x1 - x0, { seg: 14, ...o, p: [(x0 + x1) / 2, DY, DZ], r3: [0, 0, Math.PI / 2] });
        m.sym((s) => {
          band(s * 0.23, s * 0.27, DSTEEL, DR + 0.015);
          band(s * 0.15, s * 0.23, { c: C.crimsonBright, m: 0.25, ro: 0.4, e: 1.3 });
          band(s * 0.12, s * 0.15, { ...LIGHT, e: 3.5 }, DR + 0.008);
          m.cyl(0.13, 0.13, 0.012, { ...LIGHT, e: 3.5, p: [s * 0.276, DY, DZ], r3: [0, 0, Math.PI / 2], seg: 10 });
        });
        for (let i = 0; i < 6; i++) band(-0.12 + i * 0.04, -0.08 + i * 0.04, i % 2 ? BLACK : { c: C.hazard, m: 0.1, ro: 0.6 });
        // detonator + whip antenna
        m.box(0.13, 0.07, 0.11, { ...GUN, p: [0, DY + DR + 0.025, DZ] });
        m.sphere(0.03, { ...LIGHT, e: 4, p: [0, DY + DR + 0.075, DZ + 0.02], seg: 8, segV: 6 });
        m.cyl(0.008, 0.008, 0.34, { ...BLACK, p: [-0.05, DY + DR + 0.2, DZ - 0.03], seg: 4 });
      }),
      mat
    )
  );
  const wheels = [];
  const wheelGeo = (key, r, w, n) =>
    geo(key, (m) => {
      m.cyl(r, r, w, { r3: [0, 0, Math.PI / 2], c: C.rubber, m: 0.1, ro: 0.95, seg: 14 });
      m.cyl(r * 0.5, r * 0.5, w + 0.01, { r3: [0, 0, Math.PI / 2], ...RED, seg: 6 });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        m.box(w + 0.006, 0.035, 0.05, { c: C.rubber, m: 0.1, ro: 0.95, p: [0, Math.cos(a) * r, Math.sin(a) * r], r3: [a, 0, 0], bevel: 0 });
      }
    });
  for (const [x, y, z, front] of [[0, 0.17, 0.5, true], [0.34, 0.2, -0.36], [-0.34, 0.2, -0.36]]) {
    const w = mesh(front ? wheelGeo('sapper-wheel-f', 0.17, 0.1, 8) : wheelGeo('sapper-wheel-r', 0.2, 0.15, 10), mat);
    w.position.set(x, y, z);
    body.add(w);
    wheels.push(w);
  }
  return { root, body, turret: null, muzzles: [], recoil: [], wheels, radius: 0.6, height: 0.8 };
}

// ---------------------------------------------------------------------------
function jammer(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const MY0 = 0.78, MY1 = 1.66, MZ = -0.08;
  body.add(
    mesh(
      geo('jammer', (m) => {
        treads(m, 1.62, 0.3, 0.32, 0.5);
        m.extrudeX([[-0.84, 0.22], [0.72, 0.22], [0.9, 0.36], [0.6, 0.6], [-0.78, 0.63], [-0.9, 0.45]], 0.8, { ...H2 });
        m.sym((s) => m.extrudeX([[-0.84, 0.25], [0.78, 0.25], [0.88, 0.4], [0.72, 0.5], [-0.84, 0.5]], 0.05, { ...RED, p: [s * 0.67, 0, 0] }));
        m.sym((s) => m.box(0.1, 0.05, 0.05, { ...LIGHT, bevel: 0, p: [s * 0.3, 0.45, 0.86] }));
        m.box(0.5, 0.06, 0.05, { c: C.glass, m: 0.6, ro: 0.1, p: [0, 0.55, 0.74], r3: [-0.7, 0, 0] });
        // signal processors on the rear deck
        m.sym((s) => {
          m.box(0.24, 0.2, 0.5, { ...H, p: [s * 0.25, 0.72, -0.5] });
          for (let i = 0; i < 3; i++) m.box(0.2, 0.02, 0.04, { ...BLACK, p: [s * 0.25, 0.83, -0.66 + i * 0.15], bevel: 0 });
          m.box(0.25, 0.04, 0.12, { ...RED, p: [s * 0.25, 0.83, -0.24], bevel: 0 });
          // the "choir": forward-facing emitter horns
          for (const hx of [0.18, 0.36]) {
            m.cone(0.075, 0.24, { ...DSTEEL, p: [s * hx, 0.72, 0.42], r3: [-Math.PI / 2, 0, 0], seg: 8 });
            m.cyl(0.065, 0.065, 0.015, { c: C.crimsonBright, m: 0, ro: 0.3, e: 2.4, p: [s * hx, 0.72, 0.54], r3: [Math.PI / 2, 0, 0], seg: 8 });
          }
        });
        // lattice mast
        m.cyl(0.24, 0.3, 0.14, { ...H, p: [0, 0.69, MZ], seg: 10 });
        const W0 = 0.19, W1 = 0.07;
        const corner = (t, cx, cz) => {
          const w = W0 + (W1 - W0) * t;
          return [cx * w, MY0 + (MY1 - MY0) * t, MZ + cz * w];
        };
        const CS = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
        const LV = 4;
        for (const [cx, cz] of CS) strut(m, corner(0, cx, cz), corner(1, cx, cz), 0.04, DSTEEL);
        for (let k = 0; k <= LV; k++)
          for (let i = 0; i < 4; i++) strut(m, corner(k / LV, ...CS[i]), corner(k / LV, ...CS[(i + 1) % 4]), 0.025, DSTEEL);
        for (let k = 0; k < LV; k++)
          for (let i = 0; i < 4; i++) strut(m, corner(k / LV, ...CS[i]), corner((k + 1) / LV, ...CS[(i + 1) % 4]), 0.018, GUN);
        m.sym((s) => m.box(0.05, 0.05, 0.05, { ...LIGHT, bevel: 0, p: [s * 0.15, MY0 + 0.45, MZ + 0.15] }));
        rod(m, [0.22, 0.68, -0.4], [0.05, MY0 + 0.5, MZ - 0.1], 0.025, BLACK);
      }),
      mat
    )
  );
  // rotating antenna array (game spins it around Y)
  const dish = new THREE.Group();
  dish.position.set(0, MY1, MZ);
  body.add(dish);
  dish.add(
    mesh(
      geo('jammer-dish', (m) => {
        const GLOW = { c: C.crimsonBright, m: 0.2, ro: 0.3, e: 2.6 };
        m.cyl(0.09, 0.12, 0.12, { ...GUN, p: [0, 0.02, 0], seg: 10 });
        m.cyl(0.03, 0.035, 0.5, { ...DSTEEL, p: [0, 0.3, 0], seg: 6 });
        m.torus(0.46, 0.028, { ...GLOW, p: [0, 0.12, 0], r3: [Math.PI / 2, 0, 0], seg: 24, segT: 5 });
        m.torus(0.28, 0.022, { ...GLOW, p: [0, 0.36, 0], r3: [Math.PI / 2, 0, 0], seg: 20, segT: 5 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
          strut(m, [0, 0.12, 0], [dx * 0.46, 0.12, dz * 0.46], 0.035, DSTEEL);
          strut(m, [0, 0.36, 0], [dx * 0.28, 0.36, dz * 0.28], 0.025, DSTEEL);
          // outward-facing dish with a glowing feed horn
          m.lathe([[0, 0], [0.1, 0.02], [0.17, 0.07], [0.18, 0.09], [0.16, 0.09], [0.09, 0.05], [0, 0.035]], { ...H2, p: [dx * 0.48, 0.2, dz * 0.48], r3: [Math.PI / 2, a, 0], order: 'YXZ', seg: 10 });
          rod(m, [dx * 0.5, 0.2, dz * 0.5], [dx * 0.6, 0.2, dz * 0.6], 0.012, BLACK);
          m.sphere(0.03, { ...LIGHT, p: [dx * 0.61, 0.2, dz * 0.61], seg: 6, segV: 4 });
        }
        m.sphere(0.075, { c: C.red, m: 0, ro: 0.2, e: 3.2, p: [0, 0.58, 0], seg: 10, segV: 8 });
        m.cone(0.025, 0.12, { ...BLACK, p: [0, 0.69, 0], seg: 5 });
      }),
      mat
    )
  );
  const em = node(body, 0, MY1 + 0.58, MZ);
  return { root, body, turret: null, muzzles: [em], recoil: [], wheels: [], dish, radius: 0.9, height: 2.3, treads: true };
}

// ---------------------------------------------------------------------------
function burrower(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const DY = 0.55;
  body.add(
    mesh(
      geo('burrower', (m) => {
        treads(m, 1.75, 0.36, 0.38, 0.6);
        // humped, mole-like armoured hull with overlapping crimson back plates
        m.extrudeX([[-1.0, 0.24], [0.55, 0.24], [0.72, 0.42], [0.66, 0.78], [0.3, 0.93], [-0.45, 0.96], [-0.92, 0.78], [-1.05, 0.5]], 1.0, { ...H });
        for (const [z, y, rx] of [[0.42, 0.89, 0.42], [0.04, 0.97, 0.06], [-0.36, 0.98, -0.06], [-0.74, 0.88, -0.45]]) m.box(1.06, 0.07, 0.42, { ...RED, p: [0, y, z], r3: [rx, 0, 0] });
        m.sym((s) => {
          m.extrudeX([[-0.95, 0.28], [0.6, 0.28], [0.7, 0.44], [0.55, 0.56], [-0.95, 0.56]], 0.06, { ...H2, p: [s * 0.8, 0, 0] });
          // hydraulic rams bracing the drill collar
          rod(m, [s * 0.42, 0.75, -0.1], [s * 0.4, 0.75, 0.62], 0.05, GUN);
          rod(m, [s * 0.42, 0.75, 0.0], [s * 0.4, 0.75, 0.4], 0.075, DSTEEL);
          m.box(0.1, 0.05, 0.05, { ...LIGHT, bevel: 0, p: [s * 0.33, 0.96, 0.66] });
          // exhaust stacks + spoil vents
          m.cyl(0.07, 0.08, 0.36, { ...GUN, p: [s * 0.3, 0.98, -0.82], seg: 8 });
          m.cyl(0.085, 0.085, 0.04, { ...BLACK, p: [s * 0.3, 1.16, -0.82], seg: 8 });
        });
        m.box(0.5, 0.05, 0.04, { c: C.glass, m: 0.6, ro: 0.1, p: [0, 0.9, 0.42], r3: [-0.4, 0, 0] });
        // spoil chute at the rear
        m.box(0.62, 0.08, 0.4, { ...DSTEEL, p: [0, 0.48, -1.12], r3: [-0.6, 0, 0] });
        // drill collar
        m.cyl(0.5, 0.55, 0.24, { ...RED, p: [0, DY, 0.66], r3: [Math.PI / 2, 0, 0], seg: 16 });
        m.torus(0.5, 0.04, { ...DSTEEL, p: [0, DY, 0.78], seg: 20, segT: 6 });
      }),
      mat
    )
  );
  // ribbed conical drill (game spins it around its local Z)
  const drill = new THREE.Group();
  drill.position.set(0, DY, 0.8);
  body.add(drill);
  drill.add(
    mesh(
      geo('burrower-drill', (m) => {
        const L = 1.0, R = 0.45;
        m.cone(R, L, { c: C.darkSteel, m: 0.85, ro: 0.35, p: [0, 0, L / 2], r3: [Math.PI / 2, 0, 0], seg: 16 });
        for (let i = 0; i < 4; i++) {
          const t = 0.12 + i * 0.2;
          m.torus(R * (1 - t) + 0.005, 0.03, { c: C.steel, m: 0.9, ro: 0.3, p: [0, 0, t * L], seg: 16, segT: 5 });
        }
        // three spiral flutes
        const P = (f, t) => {
          const a = (f / 3) * Math.PI * 2 + t * 3.2, r = R * (1 - t) + 0.02;
          return [Math.cos(a) * r, Math.sin(a) * r, t * L];
        };
        for (let f = 0; f < 3; f++) for (let k = 0; k < 8; k++) strut(m, P(f, k / 9), P(f, (k + 1) / 9), 0.06, { c: C.gunmetal, m: 0.85, ro: 0.35 }, 0.05);
        m.cone(0.08, 0.16, { c: C.steel, m: 0.9, ro: 0.25, p: [0, 0, L + 0.04], r3: [Math.PI / 2, 0, 0], seg: 8 });
        // cutting teeth around the base
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          m.cone(0.05, 0.16, { ...BONE, p: [Math.cos(a) * 0.43, Math.sin(a) * 0.43, 0.06], r3: [Math.PI / 2, 0, 0], seg: 5 });
        }
      }),
      mat
    )
  );
  return { root, body, turret: null, muzzles: [], recoil: [], wheels: [], drill, radius: 1.0, height: 1.1, treads: true };
}

// ---------------------------------------------------------------------------
function carrier(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const FANS = [[1.4, 0.5], [-1.4, 0.5], [1.4, -0.62], [-1.4, -0.62]];
  const hornetOutline = [[0, 0.7], [0.65, -0.35], [0.2, -0.2], [0, -0.45], [-0.2, -0.2], [-0.65, -0.35]];
  body.add(
    mesh(
      geo('carrier', (m) => {
        // barge hull + belly
        m.extrudeY([[0, 1.5], [0.45, 1.22], [0.88, 0.75], [0.98, -0.9], [0.72, -1.28], [-0.72, -1.28], [-0.98, -0.9], [-0.88, 0.75], [-0.45, 1.22]], 0.28, { ...H, p: [0, -0.06, 0] });
        m.extrudeY([[0, 1.05], [0.62, 0.6], [0.74, -0.95], [-0.74, -0.95], [-0.62, 0.6]], 0.16, { ...H2, p: [0, -0.2, 0] });
        // command spine, bridge and sensor mast
        m.extrudeX([[-1.18, 0.2], [0.9, 0.2], [1.25, 0.3], [0.95, 0.5], [0.3, 0.58], [-1.0, 0.52]], 0.62, { ...H2 });
        m.box(0.4, 0.1, 0.22, { c: C.glass, m: 0.6, ro: 0.08, p: [0, 0.46, 1.0], r3: [-0.55, 0, 0] });
        m.box(0.34, 0.2, 0.36, { ...H, p: [0, 0.66, -0.55] });
        m.box(0.36, 0.04, 0.05, { ...LIGHT, bevel: 0, p: [0, 0.68, -0.36] });
        m.cyl(0.015, 0.015, 0.3, { ...BLACK, p: [0.08, 0.9, -0.62], seg: 4 });
        m.extrudeY([[0, 1.42], [0.36, 1.12], [-0.36, 1.12]], 0.03, { ...RED, p: [0, 0.22, 0] });
        m.sym((s) => {
          m.box(0.1, 0.03, 1.9, { ...RED, p: [s * 0.86, 0.22, -0.2], bevel: 0 });
          // tail fins + rear thrusters
          m.extrudeX([[-1.32, 0], [-0.82, 0], [-1.05, 0.42], [-1.36, 0.46]], 0.05, { ...RED, p: [s * 0.55, 0.2, 0] });
          m.cyl(0.12, 0.14, 0.3, { ...GUN, p: [s * 0.35, 0.06, -1.28], r3: [Math.PI / 2, 0, 0], seg: 10 });
          m.cyl(0.1, 0.1, 0.02, { ...ENGINE, p: [s * 0.35, 0.06, -1.44], r3: [Math.PI / 2, 0, 0], seg: 10 });
          // docked drones on the launch deck
          for (const z of [0.25, -0.55]) {
            m.box(0.06, 0.04, 0.5, { ...DSTEEL, p: [s * 0.62, 0.23, z], bevel: 0 });
            m.extrudeY(hornetOutline.map(([x, zz]) => [s * 0.62 + x * 0.42, z + zz * 0.42]), 0.07, { ...H2, p: [0, 0.25, 0], bevel: 0.015 });
            m.box(0.05, 0.03, 0.03, { ...LIGHT, bevel: 0, p: [s * 0.62, 0.33, z + 0.12] });
          }
        });
        // underside hangar bay: framed opening, open doors, red bay lights
        m.box(0.72, 0.06, 1.12, { ...BLACK, p: [0, -0.23, -0.15], bevel: 0 });
        m.sym((s) => {
          m.box(0.08, 0.1, 1.24, { ...H2, p: [s * 0.4, -0.24, -0.15], bevel: 0 });
          const hx = s * 0.44, hy = -0.29, a = 0.5;
          m.box(0.03, 0.34, 1.12, { ...H, p: [hx + s * Math.sin(a) * 0.17, hy - Math.cos(a) * 0.17, -0.15], r3: [0, 0, s * a], bevel: 0 });
          for (let i = 0; i < 4; i++) m.box(0.03, 0.03, 0.06, { ...LIGHT, bevel: 0, p: [s * 0.35, -0.29, -0.6 + i * 0.3] });
        });
        for (const z of [0.47, -0.77]) m.box(0.88, 0.1, 0.08, { ...H2, p: [0, -0.24, z], bevel: 0 });
        m.box(0.12, 0.08, 0.3, { ...GUN, p: [0, -0.27, -0.15], bevel: 0 });
        // four ducted lift fans on stub wings
        for (const [x, z] of FANS) {
          m.box(0.7, 0.1, 0.34, { ...H2, p: [Math.sign(x) * 1.0, 0.06, z], bevel: 0 });
          m.lathe([[0.34, -0.1], [0.43, -0.12], [0.47, 0.0], [0.44, 0.12], [0.35, 0.1], [0.34, -0.1]], { ...H2, p: [x, 0.05, z], seg: 16 });
          m.torus(0.46, 0.025, { ...RED, p: [x, 0.06, z], r3: [Math.PI / 2, 0, 0], seg: 16, segT: 4 });
          m.box(0.68, 0.025, 0.04, { ...DSTEEL, p: [x, -0.04, z], bevel: 0 });
          m.box(0.04, 0.025, 0.68, { ...DSTEEL, p: [x, -0.04, z], bevel: 0 });
          m.cyl(0.33, 0.33, 0.02, { ...ENGINE, e: 2, p: [x, -0.07, z], seg: 16 });
          m.box(0.06, 0.04, 0.06, { ...LIGHT, bevel: 0, p: [x + Math.sign(x) * 0.47, 0.06, z] });
        }
      }),
      mat
    )
  );
  const rotors = FANS.map(([x, z]) => {
    const g = new THREE.Group();
    g.position.set(x, 0.04, z);
    body.add(g);
    g.add(
      mesh(
        geo('carrier-fan', (m) => {
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            m.box(0.27, 0.014, 0.085, { ...DSTEEL, p: [Math.cos(a) * 0.19, 0, -Math.sin(a) * 0.19], r3: [0.4, a, 0], order: 'YXZ', bevel: 0 });
          }
          m.cyl(0.07, 0.07, 0.07, { ...GUN, seg: 10 });
          m.cone(0.05, 0.06, { ...RED, p: [0, 0.065, 0], seg: 8 });
        }),
        mat,
        false
      )
    );
    return g;
  });
  const bay = node(body, 0, -0.3, -0.15);
  return { root, body, turret: null, muzzles: [], recoil: [], wheels: [], rotors, bay, radius: 1.8, height: 0.9, air: true };
}

// ---------------------------------------------------------------------------
// Crawler leg (side s = +1 right / -1 left) in the hip's frame; the foot lands `drop` below the hip.
function crawlerLeg(m, s, k, drop) {
  const knee = [s * 0.3 * k, 0.17 * k, 0], foot = [s * 0.52 * k, -drop, 0];
  rod(m, [0, 0, 0], knee, 0.055 * k, { ...RED, seg: 6 }, 0.042 * k);
  m.sphere(0.046 * k, { ...BONE, p: knee, seg: 6, segV: 4 });
  rod(m, knee, foot, 0.042 * k, { ...H, seg: 6 }, 0.016 * k);
  m.cone(0.02 * k, 0.07 * k, { ...BONE, p: [foot[0], foot[1] + 0.03 * k, 0], r3: [Math.PI, 0, 0], seg: 4 });
}

function brood(mat, sc = 1) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.scale.setScalar(sc);
  const HY = 0.3;
  body.add(
    mesh(
      geo('brood', (m) => {
        // bone underbelly
        m.sphere(0.3, { ...BONE, p: [0, HY - 0.06, 0.0], s: [0.8, 0.38, 1.7], seg: 10, segV: 6 });
        // head, eyes, mandibles
        m.sphere(0.16, { ...H, p: [0, HY + 0.01, 0.52], s: [1.05, 0.72, 1.1], seg: 10, segV: 6 });
        m.sym((s) => {
          m.sphere(0.035, { ...VIR, e: 2.4, p: [s * 0.075, HY + 0.07, 0.65], seg: 6, segV: 4 });
          rod(m, [s * 0.06, HY - 0.04, 0.62], [s * 0.1, HY - 0.06, 0.74], 0.03, BONE, 0.022);
          rod(m, [s * 0.1, HY - 0.06, 0.74], [s * 0.03, HY - 0.07, 0.84], 0.022, BONE, 0.008);
        });
        // thorax + segmented abdomen
        m.sphere(0.22, { ...RED, p: [0, HY + 0.06, 0.24], s: [1.05, 0.62, 1.0], seg: 10, segV: 6 });
        m.sphere(0.28, { ...H2, p: [0, HY + 0.04, -0.12], s: [1.08, 0.6, 0.75], seg: 10, segV: 6 });
        m.sphere(0.3, { ...RED, p: [0, HY + 0.08, -0.3], s: [1.0, 0.6, 0.75], seg: 10, segV: 6 });
        m.sphere(0.24, { ...RED, p: [0, HY + 0.05, -0.52], s: [0.95, 0.58, 0.8], seg: 10, segV: 6 });
        // bone dorsal spines
        for (const [z, y] of [[0.26, 0.2], [0.0, 0.2], [-0.28, 0.25], [-0.5, 0.19]]) m.cone(0.03, 0.12, { ...BONE, p: [0, HY + y, z], r3: [-0.4, 0, 0], seg: 4 });
        // glowing Viridium sacs along the flanks
        m.sym((s) => {
          m.sphere(0.085, { ...VIR, e: 1.4, p: [s * 0.24, HY + 0.12, -0.22], seg: 8, segV: 5 });
          m.sphere(0.07, { ...VIR, e: 1.4, p: [s * 0.19, HY + 0.11, -0.47], seg: 8, segV: 5 });
          m.sphere(0.05, { ...VIR, e: 1.4, p: [s * 0.15, HY + 0.17, 0.12], seg: 6, segV: 4 });
        });
      }),
      mat
    )
  );
  const crawlLegs = [];
  [[0.34, 0.6], [0.1, 0.05], [-0.16, -0.55]].forEach(([z, splay], i) => {
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(side * 0.17, HY, z);
      body.add(g);
      const inner = new THREE.Group();
      inner.rotation.y = -side * splay;
      g.add(inner);
      inner.add(mesh(geo('brood-leg' + side, (m) => crawlerLeg(m, side, 1, HY)), mat));
      crawlLegs.push({ g, side, phase: ((i + (side > 0 ? 1 : 0)) % 2) * Math.PI });
    }
  });
  return { root, body, turret: null, muzzles: [], recoil: [], wheels: [], crawlLegs, radius: 0.7 * sc, height: 0.6 * sc };
}

// ---------------------------------------------------------------------------
function colossus(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const hipY = 2.6, hx = 0.98;
  // pelvis / waist (fixed to the body)
  body.add(
    mesh(
      geo('col-pelvis', (m) => {
        m.extrudeX([[-0.6, -0.4], [0.48, -0.4], [0.64, -0.1], [0.46, 0.3], [-0.52, 0.32], [-0.66, 0.0]], 1.3, { ...H2, p: [0, hipY, 0] });
        m.cyl(0.62, 0.72, 0.16, { ...DSTEEL, p: [0, hipY + 0.38, -0.05], seg: 16 });
        m.sym((s) => {
          m.cyl(0.26, 0.26, 0.34, { ...DSTEEL, p: [s * 0.72, hipY, 0], r3: [0, 0, Math.PI / 2], seg: 14 });
          m.box(0.08, 0.05, 0.05, { ...LIGHT, bevel: 0, p: [s * 0.4, hipY + 0.12, 0.62] });
        });
        m.box(0.72, 0.42, 0.12, { ...RED, p: [0, hipY - 0.12, 0.56], r3: [0.22, 0, 0] });
        m.box(0.6, 0.3, 0.3, { ...H, p: [0, hipY - 0.45, -0.1] });
      }),
      mat
    )
  );
  const legs = { l: null, r: null };
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * hx, hipY, 0);
    body.add(hip);
    hip.add(
      mesh(
        geo('col-thigh' + s, (m) => {
          m.cyl(0.36, 0.36, 0.5, { ...DSTEEL, r3: [0, 0, Math.PI / 2], seg: 16 });
          m.cyl(0.2, 0.2, 0.56, { ...GUN, r3: [0, 0, Math.PI / 2], seg: 10 });
          m.box(0.44, 1.2, 0.6, { ...H2, p: [0, -0.68, 0.06] });
          m.box(0.48, 0.8, 0.1, { ...RED, p: [0, -0.55, 0.38], r3: [0.06, 0, 0] });
          m.box(0.1, 0.9, 0.5, { ...H, p: [s * 0.26, -0.62, 0.04] });
          m.box(0.12, 0.05, 0.05, { ...LIGHT, bevel: 0, p: [s * 0.32, -0.3, 0.24] });
          rod(m, [0, -0.2, -0.36], [0, -0.75, -0.33], 0.09, GUN);
          rod(m, [0, -0.7, -0.33], [0, -1.2, -0.3], 0.05, { c: C.steel, m: 0.9, ro: 0.3 });
        }),
        mat
      )
    );
    const knee = new THREE.Group();
    knee.position.set(0, -1.3, 0.1);
    hip.add(knee);
    knee.add(
      mesh(
        geo('col-shin' + s, (m) => {
          m.cyl(0.3, 0.3, 0.48, { ...DSTEEL, r3: [0, 0, Math.PI / 2], seg: 16 });
          m.sphere(0.27, { ...RED, p: [0, 0.04, 0.2], s: [1, 1, 0.62], seg: 12, segV: 8 });
          m.box(0.38, 1.0, 0.46, { ...H, p: [0, -0.62, -0.06] });
          m.box(0.42, 0.62, 0.1, { ...RED, p: [0, -0.52, 0.2] });
          m.box(0.08, 0.72, 0.38, { ...H2, p: [s * 0.22, -0.65, -0.05] });
          rod(m, [0, -0.25, -0.34], [0, -1.05, -0.3], 0.07, GUN);
          m.cyl(0.19, 0.19, 0.44, { ...DSTEEL, p: [0, -1.12, -0.05], r3: [0, 0, Math.PI / 2], seg: 12 });
          // splayed foot: heel block, three clawed toes, rear spur
          m.extrudeX([[-0.55, 0], [0.45, 0], [0.38, 0.2], [-0.1, 0.3], [-0.5, 0.22]], 0.68, { ...H2, p: [0, -1.3, -0.05] });
          for (const tx of [-0.23, 0, 0.23]) {
            m.extrudeX([[0.3, 0], [0.82, 0], [0.88, 0.06], [0.6, 0.18], [0.3, 0.21]], 0.17, { ...H, p: [tx, -1.3, 0] });
            m.cone(0.05, 0.18, { ...BONE, p: [tx, -1.27, 0.94], r3: [Math.PI / 2 + 0.3, 0, 0], seg: 5 });
          }
          m.extrudeX([[-0.88, 0], [-0.45, 0], [-0.45, 0.18], [-0.72, 0.12]], 0.2, { ...H, p: [0, -1.3, 0] });
        }),
        mat
      )
    );
    legs[s < 0 ? 'l' : 'r'] = { hip, knee };
  }
  // armoured cab with shoulder missile pods
  const turret = new THREE.Group();
  turret.position.set(0, hipY + 0.44, -0.05);
  body.add(turret);
  turret.add(
    mesh(
      geo('col-cab', (m) => {
        m.extrudeX([[-1.05, 0], [0.85, 0], [1.25, 0.32], [0.95, 0.95], [-0.85, 1.02], [-1.15, 0.55]], 1.75, { ...H });
        m.extrudeX([[-0.7, 0.95], [0.6, 0.95], [0.75, 1.08], [0.5, 1.2], [-0.62, 1.2]], 1.2, { ...H2 });
        m.box(1.0, 0.06, 0.7, { ...RED, p: [0, 1.22, -0.08] });
        m.box(0.95, 0.09, 0.05, { ...LIGHT, bevel: 0, p: [0, 0.8, 1.04], r3: [-0.45, 0, 0] });
        m.sym((s) => {
          m.extrudeX([[-0.92, 0.12], [0.88, 0.12], [1.05, 0.38], [0.8, 0.82], [-0.85, 0.86]], 0.06, { ...RED, p: [s * 0.9, 0, 0] });
          const px = s * 1.24, py = 0.74, pz = 0.05;
          m.box(0.3, 0.26, 0.5, { ...DSTEEL, p: [s * 0.98, py, pz] });
          m.box(0.6, 0.62, 1.0, { ...H2, p: [px, py, pz] });
          m.box(0.06, 0.5, 0.85, { ...RED, p: [px + s * 0.31, py, pz] });
          m.box(0.62, 0.06, 0.6, { ...RED, p: [px, py + 0.33, pz - 0.12] });
          for (let i = 0; i < 3; i++)
            for (let j = 0; j < 3; j++) {
              const x = px + (i - 1) * 0.17, y = py + (j - 1) * 0.17;
              m.cyl(0.065, 0.065, 0.04, { ...BLACK, p: [x, y, pz + 0.51], r3: [Math.PI / 2, 0, 0], seg: 8 });
              m.cone(0.048, 0.1, { c: C.crimsonBright, m: 0.3, ro: 0.4, p: [x, y, pz + 0.55], r3: [Math.PI / 2, 0, 0], seg: 6 });
            }
          m.cone(0.07, 0.38, { ...BONE, p: [px + s * 0.12, py + 0.5, pz - 0.32], r3: [-0.45, 0, -s * 0.35], seg: 5 });
          // reactor backpack exhausts
          m.cyl(0.12, 0.14, 0.62, { ...GUN, p: [s * 0.36, 1.1, -1.28], seg: 10 });
          m.cyl(0.15, 0.15, 0.06, { ...BLACK, p: [s * 0.36, 1.42, -1.28], seg: 10 });
          m.box(0.08, 0.05, 0.05, { ...LIGHT, bevel: 0, p: [s * 0.6, 1.0, 0.75] });
        });
        m.box(1.15, 0.72, 0.55, { ...H2, p: [0, 0.62, -1.2] });
        for (let i = 0; i < 4; i++) m.box(1.0, 0.04, 0.05, { ...BLACK, p: [0, 0.4 + i * 0.13, -1.49], bevel: 0 });
        m.cyl(0.13, 0.16, 0.14, { ...DSTEEL, p: [0.32, 1.28, 0.2], seg: 10 });
        m.box(0.12, 0.05, 0.05, { ...LIGHT, bevel: 0, p: [0.32, 1.3, 0.34] });
        m.cyl(0.018, 0.018, 0.7, { ...BLACK, p: [-0.45, 1.55, -0.55], seg: 4 });
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.36, 1.06);
  pitch.rotation.x = -0.08;
  turret.add(pitch);
  pitch.add(
    mesh(
      geo('col-mantlet', (m) => {
        m.box(1.05, 0.56, 0.5, { ...H2, p: [0, 0, 0.12] });
        m.box(1.08, 0.08, 0.32, { ...RED, p: [0, 0.29, 0.12] });
        m.sym((s) => m.cyl(0.25, 0.25, 0.12, { ...DSTEEL, p: [s * 0.31, 0, 0.4], r3: [Math.PI / 2, 0, 0], seg: 12 }));
      }),
      mat
    )
  );
  const muzzles = [], recoil = [];
  for (const x of [-0.31, 0.31]) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    g.add(
      mesh(
        geo('col-barrel', (m) => {
          m.cyl(0.21, 0.21, 0.6, { ...DSTEEL, p: [0, 0, 0.62], r3: [Math.PI / 2, 0, 0], seg: 12 });
          m.cyl(0.13, 0.16, 2.0, { c: C.gunmetal, m: 0.8, ro: 0.4, p: [0, 0, 1.6], r3: [Math.PI / 2, 0, 0], seg: 12 });
          for (const z of [1.1, 1.5, 1.9]) m.cyl(0.17, 0.17, 0.07, { ...DSTEEL, p: [0, 0, z], r3: [Math.PI / 2, 0, 0], seg: 12 });
          m.box(0.36, 0.28, 0.38, { ...DSTEEL, p: [0, 0, 2.66], bevel: 0.03 });
          m.sym((s) => m.box(0.02, 0.2, 0.08, { ...BLACK, p: [s * 0.182, 0, 2.62], bevel: 0 }));
          m.box(0.37, 0.03, 0.12, { ...RED, p: [0, 0.145, 2.56], bevel: 0 });
        }),
        mat
      )
    );
    muzzles.push(node(g, 0, 0, 2.88));
    recoil.push(g);
  }
  return { root, body, turret, pitch, muzzles, recoil, wheels: [], legs, radius: 2.0, height: 4.4, walker: true };
}

// ---------------------------------------------------------------------------
function dreadnought(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const HY = 0.4;
  const P = [[0, -2.55], [0.28, -2.42], [0.52, -2.05], [0.7, -1.4], [0.78, -0.5], [0.78, 0.5], [0.72, 1.25], [0.6, 1.8], [0.4, 2.22], [0, 2.5]];
  const R = (z) => {
    for (let i = 1; i < P.length; i++)
      if (z <= P[i][1]) {
        const [r0, z0] = P[i - 1], [r1, z1] = P[i];
        return r0 + ((r1 - r0) * (z - z0)) / (z1 - z0);
      }
    return 0;
  };
  // hull-hugging armour shell between z0..z1, standing `d` proud of the envelope
  const shell = (m, z0, z1, d, o, n = 5) => {
    const prof = [[R(z0), z0]];
    for (let k = 0; k <= n; k++) {
      const z = z0 + ((z1 - z0) * k) / n;
      prof.push([R(z) + d, z]);
    }
    prof.push([R(z1), z1]);
    m.lathe(prof, { ...o, p: [0, HY, 0], r3: [Math.PI / 2, 0, 0], seg: 20 });
  };
  const NAC = [[1.32, -0.02, 0.95], [-1.32, -0.02, 0.95], [1.42, 0.1, -1.05], [-1.42, 0.1, -1.05]];
  const BOMBS = [[0.14, -0.5], [-0.14, -0.5], [0.14, -1.3], [-0.14, -1.3]];
  body.add(
    mesh(
      geo('dreadnought', (m) => {
        m.lathe(P, { ...H2, p: [0, HY, 0], r3: [Math.PI / 2, 0, 0], seg: 20 });
        shell(m, -1.45, 1.35, 0.025, H, 6);
        for (const z of [-1.62, -0.12, 1.42]) shell(m, z, z + 0.2, 0.05, RED, 2);
        shell(m, 2.0, 2.5, 0.02, RED, 4);
        // dorsal spine following the envelope
        const top = [], bot = [];
        for (let k = 0; k <= 10; k++) {
          const z = -1.9 + k * 0.38;
          top.push([z, HY + R(z) + 0.1]);
          bot.unshift([z, HY + R(z) - 0.1]);
        }
        m.extrudeX([...bot, ...top], 0.34, { ...H, bevel: 0.03 });
        // dorsal flak turrets + beacon lights
        for (const z of [1.0, -0.9]) {
          const y = HY + R(z) + 0.12;
          m.cyl(0.17, 0.2, 0.12, { ...DSTEEL, p: [0, y, z], seg: 10 });
          m.sym((s) => m.cyl(0.02, 0.02, 0.36, { ...BLACK, p: [s * 0.06, y + 0.04, z + 0.25], r3: [Math.PI / 2, 0, 0], seg: 5 }));
        }
        for (const z of [1.7, 0.1, -1.6]) m.sphere(0.035, { ...LIGHT, p: [0, HY + R(z) + 0.11, z], seg: 8, segV: 6 });
        // red porthole rows
        m.sym((s) => {
          for (let i = 0; i < 6; i++) {
            const z = -1.1 + i * 0.42;
            m.box(0.03, 0.05, 0.1, { ...LIGHT, bevel: 0, e: 2.2, p: [s * (R(z) + 0.02), HY + 0.05, z], bevel: 0 });
          }
        });
        // tail fins
        m.extrudeX([[-2.5, 0.05], [-1.72, 0.55], [-1.9, 0.75], [-2.2, 1.06], [-2.55, 1.1]], 0.07, { ...RED, p: [0, HY, 0], bevel: 0.02 });
        m.extrudeX([[-2.5, -0.05], [-2.55, -0.82], [-2.25, -0.82], [-1.8, -0.55]], 0.07, { ...RED, p: [0, HY, 0], bevel: 0.02 });
        m.sym((s) => {
          m.extrudeY([[0.1, -1.72], [s * 1.18, -2.28], [s * 1.18, -2.56], [0.1, -2.5]], 0.07, { ...RED, p: [0, HY - 0.035, 0], bevel: 0.02 });
          m.box(0.06, 0.06, 0.12, { ...LIGHT, bevel: 0, p: [s * 1.2, HY, -2.42] });
        });
        m.sphere(0.04, { ...LIGHT, p: [0, HY + 1.12, -2.52], seg: 8, segV: 6 });
        // command gondola
        m.extrudeX([[0.1, 0.0], [1.45, 0.0], [1.75, 0.16], [1.55, 0.4], [0.2, 0.44], [-0.05, 0.22]], 0.56, { ...H, p: [0, HY - 1.0, 0] });
        m.box(0.58, 0.08, 1.0, { c: C.glass, m: 0.6, ro: 0.08, p: [0, HY - 0.78, 0.85], bevel: 0.01 });
        m.box(0.4, 0.12, 0.05, { c: C.glass, m: 0.6, ro: 0.08, p: [0, HY - 0.8, 1.64], r3: [0.6, 0, 0] });
        m.box(0.585, 0.03, 1.1, { ...LIGHT, bevel: 0, e: 2, p: [0, HY - 0.88, 0.85], bevel: 0 });
        m.box(0.28, 0.06, 1.2, { ...RED, p: [0, HY - 1.02, 0.78] });
        m.cyl(0.1, 0.12, 0.1, { ...DSTEEL, p: [0, HY - 1.08, 1.4], seg: 8 });
        m.cyl(0.02, 0.02, 0.32, { ...BLACK, p: [0, HY - 1.1, 1.6], r3: [Math.PI / 2, 0, 0], seg: 5 });
        // open bomb bay
        m.box(0.6, 0.06, 1.4, { ...BLACK, p: [0, HY - 0.74, -0.9] });
        m.sym((s) => {
          m.box(0.08, 0.16, 1.48, { ...H2, p: [s * 0.34, HY - 0.8, -0.9] });
          const a = 0.45, hx = s * 0.38, hy = HY - 0.86;
          m.box(0.035, 0.42, 1.4, { ...H, p: [hx + s * Math.sin(a) * 0.21, hy - Math.cos(a) * 0.21, -0.9], r3: [0, 0, s * a] });
          m.box(0.02, 0.03, 1.3, { ...LIGHT, bevel: 0, p: [s * 0.29, HY - 0.82, -0.9], bevel: 0 });
        });
        for (const z of [-0.18, -1.62]) m.box(0.76, 0.16, 0.08, { ...H2, p: [0, HY - 0.8, z] });
        for (const [x, z] of BOMBS) {
          m.cyl(0.075, 0.075, 0.3, { ...GUN, p: [x, HY - 0.88, z], r3: [Math.PI / 2, 0, 0], seg: 8 });
          m.cone(0.075, 0.12, { ...GUN, p: [x, HY - 0.88, z + 0.21], r3: [Math.PI / 2, 0, 0], seg: 8 });
          m.box(0.16, 0.02, 0.06, { ...RED, p: [x, HY - 0.88, z - 0.17], bevel: 0 });
        }
        // engine nacelles on pylons
        for (const [x, y, z] of NAC) {
          const s = Math.sign(x);
          m.lathe([[0, -0.5], [0.12, -0.46], [0.19, -0.25], [0.2, 0.15], [0.15, 0.38], [0, 0.46]], { ...H2, p: [x, HY + y, z], r3: [Math.PI / 2, 0, 0], seg: 12 });
          m.cyl(0.212, 0.212, 0.08, { ...RED, p: [x, HY + y, z + 0.18], r3: [Math.PI / 2, 0, 0], seg: 12 });
          strut(m, [s * (R(z) - 0.05), HY + y * 0.5, z], [x - s * 0.12, HY + y, z], 0.1, H, 0.34);
          strut(m, [s * (R(z) * 0.8), HY - R(z) * 0.55, z - 0.1], [x - s * 0.08, HY + y - 0.08, z - 0.1], 0.04, DSTEEL);
          m.cyl(0.05, 0.06, 0.16, { ...GUN, p: [x, HY + y + 0.2, z - 0.25], r3: [-0.5, 0, 0], seg: 6 });
          m.cyl(0.045, 0.045, 0.02, { ...ENGINE, p: [x, HY + y + 0.24, z - 0.32], r3: [-0.5, 0, 0], seg: 6 });
          m.box(0.05, 0.05, 0.05, { ...LIGHT, bevel: 0, p: [x + s * 0.2, HY + y, z + 0.1] });
        }
      }),
      mat
    )
  );
  // pusher propellers: each Group is turned so its local Y is the fore-aft prop axis
  const rotors = NAC.map(([x, y, z]) => {
    const g = new THREE.Group();
    g.position.set(x, HY + y, z - 0.56);
    g.rotation.x = Math.PI / 2;
    body.add(g);
    g.add(
      mesh(
        geo('dread-prop', (m) => {
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2;
            m.box(0.36, 0.02, 0.1, { ...DSTEEL, p: [Math.cos(a) * 0.23, 0, -Math.sin(a) * 0.23], r3: [0.4, a, 0], order: 'YXZ', bevel: 0 });
          }
          m.cone(0.08, 0.18, { ...RED, p: [0, -0.06, 0], r3: [Math.PI, 0, 0], seg: 10 });
        }),
        mat,
        false
      )
    );
    return g;
  });
  const muzzles = BOMBS.map(([x, z]) => node(body, x, HY - 0.98, z));
  return { root, body, turret: null, muzzles, recoil: [], wheels: [], rotors, radius: 2.6, height: 1.6, air: true };
}

// ---------------------------------------------------------------------------
function matriarchLeg(m, s) {
  const o = [0, 0, 0], knee = [s * 0.85, 0.62, 0], foot = [s * 1.6, -1.0, 0];
  m.sphere(0.17, { ...H, seg: 10, segV: 8 });
  rod(m, o, knee, 0.19, { ...RED, seg: 8 }, 0.14);
  m.sphere(0.15, { ...BONE, p: knee, seg: 10, segV: 8 });
  rod(m, knee, foot, 0.13, { ...H, seg: 8 }, 0.045);
  for (const t of [0.35, 0.7]) {
    const p = lerp3(o, knee, t);
    m.cone(0.045, 0.24, { ...BONE, p: [p[0] - s * 0.04, p[1] + 0.16, p[2]], r3: [0, 0, s * 0.5], seg: 5 });
  }
  const q = lerp3(knee, foot, 0.3);
  m.cone(0.04, 0.22, { ...BONE, p: [q[0] + s * 0.1, q[1] + 0.03, q[2]], r3: [0, 0, -s * 1.0], seg: 5 });
  m.cone(0.045, 0.16, { ...BONE, p: [foot[0], foot[1] + 0.06, 0], r3: [Math.PI, 0, 0], seg: 5 });
}

function matriarch(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const Y = 1.0;
  const SEGS = [[-0.15, 0.95], [-0.7, 1.0], [-1.25, 0.88], [-1.8, 0.62]];
  body.add(
    mesh(
      geo('matriarch', (m) => {
        // bone underbelly
        m.sphere(0.8, { ...BONE, p: [0, Y - 0.18, -0.35], s: [1.0, 0.42, 2.4], seg: 16, segV: 10 });
        // head: dark skull, crimson crest, eye cluster, huge bone mandibles
        m.sphere(0.5, { ...H, p: [0, Y - 0.05, 1.72], s: [1.05, 0.7, 1.0], seg: 16, segV: 10 });
        m.sphere(0.42, { ...RED, p: [0, Y + 0.1, 1.6], s: [1.12, 0.55, 1.0], seg: 14, segV: 10 });
        m.sym((s) => {
          for (const [x, y, z, r] of [[0.16, 0.12, 2.12, 0.065], [0.3, 0.06, 2.0, 0.055], [0.1, 0.24, 2.02, 0.05]]) m.sphere(r, { ...VIR, e: 2.4, p: [s * x, Y + y, z], seg: 8, segV: 6 });
          const a = [s * 0.22, Y - 0.18, 2.05], b = [s * 0.52, Y - 0.22, 2.45], c = [s * 0.44, Y - 0.25, 2.85], d = [s * 0.14, Y - 0.27, 3.02];
          rod(m, a, b, 0.11, BONE, 0.09);
          m.sphere(0.09, { ...BONE, p: b, seg: 8, segV: 6 });
          rod(m, b, c, 0.09, BONE, 0.06);
          m.sphere(0.06, { ...BONE, p: c, seg: 8, segV: 6 });
          rod(m, c, d, 0.06, BONE, 0.015);
          for (const t of [0.3, 0.7]) {
            const p = lerp3(b, c, t);
            m.cone(0.03, 0.14, { ...BONE, p: [p[0] - s * 0.08, p[1], p[2]], r3: [0, 0, s * Math.PI / 2], seg: 4 });
          }
          // head horns
          m.cone(0.07, 0.4, { ...BONE, p: [s * 0.3, Y + 0.32, 1.45], r3: [-0.9, 0, -s * 0.4], seg: 5 });
        });
        // thorax: dark sides, crimson dorsal shell, bone spines
        m.sphere(0.66, { ...H, p: [0, Y - 0.05, 0.85], s: [1.15, 0.6, 1.0], seg: 16, segV: 10 });
        m.sphere(0.64, { ...RED, p: [0, Y + 0.12, 0.85], s: [1.1, 0.55, 1.0], seg: 16, segV: 10 });
        for (const z of [1.2, 0.85, 0.5]) m.cone(0.07, 0.32, { ...BONE, p: [0, Y + 0.5, z], r3: [-0.35, 0, 0], seg: 5 });
        // segmented abdomen
        SEGS.forEach(([z, r], k) => {
          m.sphere(r, { ...(k % 2 ? H2 : H), p: [0, Y - 0.04, z], s: [1.12, 0.6, 0.62], seg: 16, segV: 10 });
          m.sphere(r, { ...RED, p: [0, Y + 0.12, z], s: [1.05, 0.55, 0.6], seg: 16, segV: 10 });
          m.sym((s) => m.cone(0.05, 0.3, { ...BONE, p: [s * r * 1.12, Y + 0.12, z], r3: [0, 0, -s * 1.1], seg: 5 }));
        });
        // ovipositor
        m.cone(0.24, 0.8, { ...BONE, p: [0, Y - 0.05, -2.35], r3: [-Math.PI / 2 - 0.25, 0, 0], seg: 8 });
      }),
      mat
    )
  );
  // egg sacs (game pulses this Group's scale) centred on the abdomen
  const sacs = new THREE.Group();
  sacs.position.set(0, Y + 0.12, -0.95);
  body.add(sacs);
  sacs.add(
    mesh(
      geo('matriarch-sacs', (m) => {
        const S = (x, y, z, r, e) => m.sphere(r, { ...VIR, e, p: [x, y - (Y + 0.12), z + 0.95], seg: 10, segV: 7 });
        for (const z of [-0.3, -0.85, -1.4]) S(0, 1.56, z, 0.23, 1.4);
        m.sym((s) => {
          for (const z of [-0.12, -0.62, -1.12]) S(s * 0.52, 1.47, z, 0.15, 1.1);
          for (const z of [-0.36, -0.88]) m.cone(0.045, 0.26, { ...BONE, p: [s * 0.3, 1.6 - (Y + 0.12), z + 0.95], r3: [-0.3, 0, -s * 0.5], seg: 5 });
        });
      }),
      mat,
      false
    )
  );
  const crawlLegs = [];
  [[1.25, 0.75], [0.9, 0.25], [0.55, -0.25], [0.2, -0.7]].forEach(([z, splay], i) => {
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(side * 0.55, Y, z);
      body.add(g);
      const inner = new THREE.Group();
      inner.rotation.y = -side * splay;
      g.add(inner);
      inner.add(mesh(geo('matriarch-leg' + side, (m) => matriarchLeg(m, side)), mat));
      crawlLegs.push({ g, side, phase: ((i + (side > 0 ? 1 : 0)) % 2) * Math.PI });
    }
  });
  const mouth = node(body, 0, Y - 0.2, 2.3);
  return { root, body, turret: null, muzzles: [mouth], recoil: [], wheels: [], crawlLegs, sacs, radius: 2.2, height: 1.9 };
}

// ---------------------------------------------------------------------------
function herald(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const RZ = -0.85, CY = 3.42; // reactor axis z, crystal centre height
  body.add(
    mesh(
      geo('herald', (m) => {
        // six tread pods
        for (const s of [-1, 1])
          for (const z of [1.65, 0, -1.65]) {
            const x = s * 1.72;
            m.extrudeX([[-0.72, 0.02], [0.72, 0.02], [0.88, 0.34], [0.7, 0.62], [-0.7, 0.62], [-0.88, 0.34]], 0.6, { c: C.rubber, m: 0.2, ro: 0.9, p: [x, 0, z] });
            for (let i = 0; i < 3; i++) m.cyl(0.17, 0.17, 0.63, { ...DSTEEL, p: [x, 0.24, z - 0.45 + i * 0.45], r3: [0, 0, Math.PI / 2], seg: 10 });
            m.extrudeX([[-0.76, 0.36], [0.76, 0.36], [0.86, 0.52], [0.7, 0.78], [-0.7, 0.78], [-0.86, 0.52]], 0.68, { ...H2, p: [x, 0, z] });
            m.extrudeX([[-0.7, 0.4], [0.72, 0.4], [0.8, 0.52], [0.66, 0.7], [-0.66, 0.7], [-0.78, 0.52]], 0.05, { ...RED, p: [x + s * 0.35, 0, z] });
            m.box(0.1, 0.05, 0.05, { ...LIGHT, bevel: 0, p: [x + s * 0.38, 0.6, z + 0.6] });
            m.box(0.5, 0.26, 0.6, { ...DSTEEL, p: [s * 1.3, 0.72, z] });
          }
        // massive stepped hull
        m.extrudeX([[-2.45, 0.55], [2.25, 0.55], [2.75, 0.95], [2.45, 1.45], [-2.3, 1.5], [-2.6, 1.0]], 2.9, { ...H });
        m.sym((s) => m.extrudeX([[-2.35, 0.78], [2.3, 0.78], [2.58, 0.98], [2.35, 1.36], [-2.25, 1.4], [-2.5, 1.0]], 0.06, { ...RED, p: [s * 1.45, 0, 0] }));
        m.extrudeX([[-2.05, 1.4], [1.75, 1.4], [2.0, 1.65], [1.7, 2.05], [-1.85, 2.1], [-2.15, 1.75]], 2.3, { ...H2 });
        m.box(2.6, 0.06, 0.55, { ...RED, p: [0, 1.48, 2.15] });
        m.sym((s) => {
          m.box(0.1, 0.1, 3.5, { ...RED, p: [s * 1.12, 2.07, -0.12] });
          for (let i = 0; i < 6; i++) m.box(0.04, 0.22, 0.14, { ...VIR, e: 1.4, p: [s * 1.165, 1.74, -1.6 + i * 0.36], bevel: 0 });
          m.box(0.16, 0.06, 0.06, { ...LIGHT, bevel: 0, p: [s * 0.9, 1.25, 2.6] });
          // rear exhaust stacks
          m.cyl(0.16, 0.19, 0.95, { ...GUN, p: [s * 0.95, 1.95, -2.25], seg: 10 });
          m.cyl(0.2, 0.2, 0.07, { ...BLACK, p: [s * 0.95, 2.44, -2.25], seg: 10 });
          m.torus(0.18, 0.025, { ...LIGHT, p: [s * 0.95, 2.2, -2.25], r3: [Math.PI / 2, 0, 0], seg: 12, segT: 4 });
          // Viridium conduits feeding the reactor
          for (const dz of [-0.4, 0.4]) {
            const a = [s * 1.28, 1.48, RZ + dz], b = [s * 1.28, 2.15, RZ + dz], c = [s * 0.92, 2.42, RZ + dz * 0.8];
            rod(m, a, b, 0.065, { ...VIR, e: 1.7 });
            rod(m, b, c, 0.065, { ...VIR, e: 1.7 });
            m.sphere(0.09, { ...DSTEEL, p: b, seg: 8, segV: 6 });
          }
        });
        // bone ram spikes
        for (let i = 0; i < 7; i++) m.cone(0.09, 0.55, { ...BONE, p: [-1.05 + i * 0.35, 0.8, 2.62], r3: [Math.PI / 2 + 0.2, 0, 0], seg: 5 });
        // reactor base (stepped octagon) + cradle with emitter prongs
        m.cyl(0.98, 1.15, 0.45, { ...H, p: [0, 2.3, RZ], r3: [0, Math.PI / 8, 0], seg: 8 });
        m.cyl(0.86, 0.96, 0.16, { ...RED, p: [0, 2.6, RZ], r3: [0, Math.PI / 8, 0], seg: 8 });
        m.cyl(0.6, 0.7, 0.14, { ...DSTEEL, p: [0, 2.74, RZ], seg: 16 });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2, cx = Math.sin(a), cz = Math.cos(a);
          strut(m, [cx * 0.58, 2.78, RZ + cz * 0.58], [cx * 0.42, 3.0, RZ + cz * 0.42], 0.06, DSTEEL);
          m.sphere(0.045, { ...VIR, e: 3.5, p: [cx * 0.41, 3.02, RZ + cz * 0.41], seg: 8, segV: 6 });
        }
        // four buttress pillars rising to the crown
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + (k * Math.PI) / 2, cx = Math.sin(a), cz = Math.cos(a);
          const P0 = [cx * 0.8, 2.62, RZ + cz * 0.8], P1 = [cx * 0.74, 3.45, RZ + cz * 0.74], P2 = [cx * 0.36, 4.2, RZ + cz * 0.36];
          strut(m, P0, P1, 0.2, H2, 0.26);
          strut(m, P1, P2, 0.16, H2, 0.2);
          m.sphere(0.15, { ...RED, p: P1, seg: 10, segV: 8 });
          m.box(0.06, 0.06, 0.06, { ...LIGHT, bevel: 0, p: [cx * 0.92, 3.45, RZ + cz * 0.92] });
          rod(m, lerp3(P0, P1, 0.1), lerp3(P0, P1, 0.9), 0.035, { ...VIR, e: 1.6 });
          m.cone(0.05, 0.3, { ...BONE, p: [cx * 0.5, 4.3, RZ + cz * 0.5], r3: [-cz * 0.6, 0, cx * 0.6], seg: 5 });
        }
        // crown + spire tip
        m.cyl(0.32, 0.46, 0.22, { ...H, p: [0, 4.26, RZ], r3: [0, Math.PI / 8, 0], seg: 8 });
        m.cyl(0.34, 0.34, 0.06, { ...RED, p: [0, 4.38, RZ], r3: [0, Math.PI / 8, 0], seg: 8 });
        m.cone(0.09, 0.22, { ...DSTEEL, p: [0, 4.04, RZ], r3: [Math.PI, 0, 0], seg: 6 });
        m.cone(0.08, 0.22, { ...BLACK, p: [0, 4.52, RZ], seg: 6 });
        m.sphere(0.04, { ...LIGHT, e: 4, p: [0, 4.6, RZ], seg: 8, segV: 6 });
      }),
      mat
    )
  );
  // Viridium crystal core (game slowly rotates it)
  const core = new THREE.Group();
  core.position.set(0, CY, RZ);
  body.add(core);
  core.add(
    mesh(
      geo('herald-core', (m) => {
        const G = { c: C.viridium, m: 0, ro: 0.2, e: 2.8 };
        m.cone(0.42, 0.85, { ...G, p: [0, 0.425, 0], seg: 6 });
        m.cone(0.42, 0.55, { ...G, p: [0, -0.275, 0], r3: [Math.PI, 0, 0], seg: 6 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + 0.5;
          m.ico(0.12, { ...G, e: 2.8, p: [Math.sin(a) * 0.56, -0.12 + i * 0.12, Math.cos(a) * 0.56], s: [0.7, 1.8, 0.7], r3: [0.3, a, 0.25] });
        }
      }),
      mat,
      false
    )
  );
  // floating shield-emitter rings (game spins them)
  const rings = new THREE.Group();
  rings.position.set(0, CY, RZ);
  body.add(rings);
  rings.add(
    mesh(
      geo('herald-rings', (m) => {
        const ring = (r, tilt, roll, nodes) => {
          m.torus(r, 0.055, { ...DSTEEL, r3: [Math.PI / 2 + tilt, 0, roll], seg: 48, segT: 6 });
          m.torus(r - 0.07, 0.025, { ...VIR, e: 2.0, r3: [Math.PI / 2 + tilt, 0, roll], seg: 48, segT: 4 });
          const e = new THREE.Euler(Math.PI / 2 + tilt, 0, roll);
          for (let i = 0; i < nodes; i++) {
            const t = (i / nodes) * Math.PI * 2;
            const v = new THREE.Vector3(Math.cos(t) * r, Math.sin(t) * r, 0).applyEuler(e);
            m.box(0.16, 0.16, 0.16, { ...H2, p: [v.x, v.y, v.z], r3: [0.6, t, 0.6] });
            m.sphere(0.07, { ...VIR, e: 3.4, p: [v.x * 1.06, v.y * 1.06, v.z * 1.06], seg: 8, segV: 6 });
          }
        };
        ring(1.22, 0.32, 0, 4);
        ring(0.98, -0.4, 0.5, 3);
        // three hovering emitter shards
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + 0.6;
          const x = Math.sin(a) * 1.55, z = Math.cos(a) * 1.55;
          m.ico(0.16, { ...H2, p: [x, 0.1, z], s: [0.7, 1.7, 0.7] });
          m.sphere(0.07, { ...VIR, e: 3.6, p: [x * 1.1, 0.1, z * 1.1], seg: 8, segV: 6 });
        }
      }),
      mat,
      false
    )
  );
  // front turret with twin Viridium-coiled cannons
  const turret = new THREE.Group();
  turret.position.set(0, 2.08, 1.3);
  body.add(turret);
  turret.add(
    mesh(
      geo('herald-tur', (m) => {
        m.extrudeX([[-0.75, 0], [0.7, 0], [1.0, 0.24], [0.72, 0.62], [-0.65, 0.66], [-0.82, 0.35]], 1.55, { ...H2 });
        m.box(1.1, 0.06, 0.55, { ...RED, p: [0, 0.67, -0.15] });
        m.sym((s) => {
          m.extrudeX([[-0.65, 0.08], [0.7, 0.08], [0.9, 0.26], [0.68, 0.56], [-0.6, 0.58]], 0.06, { ...RED, p: [s * 0.79, 0, 0] });
          m.box(0.05, 0.05, 0.05, { ...LIGHT, bevel: 0, p: [s * 0.6, 0.6, 0.62] });
        });
        m.box(0.5, 0.07, 0.05, { ...LIGHT, bevel: 0, p: [0, 0.5, 0.8], r3: [-0.6, 0, 0] });
        m.cyl(0.16, 0.2, 0.14, { ...DSTEEL, p: [-0.35, 0.73, -0.25], seg: 10 });
        m.box(0.1, 0.04, 0.04, { ...VIR, p: [-0.35, 0.78, -0.12] });
        for (let i = 0; i < 4; i++) m.box(1.0, 0.03, 0.04, { ...BLACK, p: [0, 0.2 + i * 0.1, -0.79], bevel: 0 });
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.34, 0.78);
  turret.add(pitch);
  pitch.add(
    mesh(
      geo('herald-mantlet', (m) => {
        m.box(1.15, 0.46, 0.42, { ...H, p: [0, 0, 0.1] });
        m.box(1.18, 0.06, 0.3, { ...RED, p: [0, 0.24, 0.12] });
      }),
      mat
    )
  );
  const muzzles = [], recoil = [];
  for (const x of [-0.36, 0.36]) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    g.add(
      mesh(
        geo('herald-barrel', (m) => {
          m.cyl(0.2, 0.2, 0.6, { ...DSTEEL, p: [0, 0, 0.5], r3: [Math.PI / 2, 0, 0], seg: 12 });
          m.cyl(0.13, 0.155, 1.9, { c: C.gunmetal, m: 0.8, ro: 0.4, p: [0, 0, 1.6], r3: [Math.PI / 2, 0, 0], seg: 12 });
          for (const z of [1.0, 1.35, 1.7]) m.torus(0.17, 0.035, { ...VIR, e: 2.0, p: [0, 0, z], seg: 14, segT: 5 });
          m.cyl(0.19, 0.19, 0.3, { ...DSTEEL, p: [0, 0, 2.52], r3: [Math.PI / 2, 0, 0], seg: 12 });
          m.cyl(0.1, 0.1, 0.02, { ...BLACK, p: [0, 0, 2.68], r3: [Math.PI / 2, 0, 0], seg: 10 });
        }),
        mat
      )
    );
    muzzles.push(node(g, 0, 0, 2.74));
    recoil.push(g);
  }
  return { root, body, turret, pitch, muzzles, recoil, wheels: [], core, rings, radius: 2.8, height: 4.6, treads: true };
}

// ---------------------------------------------------------------------------
// Tidebreak: the Black Tide navy (the Legion's sea-borne successor, twenty years on).
// Naval rigs put the WATERLINE at y=0 (the game places the root on the water surface) with the hull
// dipping below it; hover rigs put the skirt bottom at y=0. Forward is +Z.
const PI = Math.PI;
const TH = { c: 0x222428, m: 0.62, ro: 0.42 }; // gunmetal-black hull
const TH2 = { c: 0x393d43, m: 0.66, ro: 0.4 }; // dark-steel superstructure
const TDECK = { c: 0x47494b, m: 0.3, ro: 0.8 }; // non-skid deck
const TRED = { c: 0x9c1d19, m: 0.3, ro: 0.42 }; // crimson bands and markings (Legion lineage)
const TFOUL = { c: 0x3b1714, m: 0.2, ro: 0.7 }; // dark antifouling below the waterline
const RUST = { c: 0x6d3418, m: 0.1, ro: 0.92 };
const TEAL = { c: 0x3e7a6d, m: 0.35, ro: 0.62 }; // corroded verdigris
const TBONE = { c: 0xa9a08a, m: 0.08, ro: 0.66 }; // corroded bone
const SEA = { c: 0x2effc4, m: 0, ro: 0.2, e: 2.4 }; // sickly sea-green running lights
const SEAGLASS = { c: 0x1d6a58, m: 0.4, ro: 0.12, e: 0.9 }; // lit bridge windows
const TGLASS = { c: 0x14201f, m: 0.6, ro: 0.08 };
const RUBBER = { c: 0x1a1a1c, m: 0.1, ro: 0.92 };
const TARP = { c: 0x2e3a37, m: 0, ro: 0.95 };

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

/** Indexed quad grid through rings of points (all rings the same length). Faces point along (ring step) x (station step). */
function gridGeo(rings) {
  const n = rings[0].length, pos = [], idx = [];
  for (const r of rings) for (const p of r) pos.push(p[0], p[1], p[2]);
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Triangle fan closing a loop of points (counter-clockwise loop faces the viewer unless flipped). */
function fanGeo(loop, flip) {
  const n = loop.length, c = [0, 0, 0];
  for (const p of loop) for (let k = 0; k < 3; k++) c[k] += p[k] / n;
  const pos = [...c], idx = [];
  for (const p of loop) pos.push(p[0], p[1], p[2]);
  for (let j = 0; j < n; j++) {
    const a = 1 + j, b = 1 + ((j + 1) % n);
    if (flip) idx.push(0, b, a);
    else idx.push(0, a, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Ship hull lofted through stations (stern -> bow) { z, b: half-beam at the waterline, f: extra flare at the
 * deck edge, t: deck height, k: keel depth (< 0), r: stem rake (z shift per unit of height) }. Waterline y=0:
 * dark antifouling below, a crimson boot-top band just above, black topsides and a cambered deck.
 * Returns { w(z, y): half-width of the hull surface, top(z): deck height on the centreline, draw(m) }.
 */
function hullShape(st, o = {}) {
  const yb = o.band ?? 0.06, cam = o.camber ?? 0.02, U = o.U ?? [0.1, 0.6, 0.86, 0.97, 1];
  const nU = U.length;
  const sec = (s) => {
    const f = s.f || 0, fl = (y) => s.b + f * Math.pow(Math.max(0, y) / s.t, 1.5);
    const q = U.map((u, i) => [s.b * u, s.k * (1 - i / (nU - 1))]);
    const ym = (yb + s.t) / 2;
    q.push([fl(yb), yb], [fl(ym), ym], [s.b + f, s.t]);
    return q;
  };
  const at = (zn) => {
    if (zn <= st[0].z) return st[0];
    for (let i = 1; i < st.length; i++)
      if (zn <= st[i].z) {
        const a = st[i - 1], b = st[i], t = (zn - a.z) / (b.z - a.z);
        const L = (k) => (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * t;
        return { z: zn, b: L('b'), f: L('f'), t: L('t'), k: L('k'), r: L('r') };
      }
    return st[st.length - 1];
  };
  const nominal = (z, y) => {
    let zn = z;
    for (let i = 0; i < 4; i++) zn = z - (at(zn).r || 0) * y;
    return zn;
  };
  const w = (z, y) => {
    const q = sec(at(nominal(z, y)));
    if (y <= q[0][1]) return q[0][0];
    for (let i = 1; i < q.length; i++)
      if (y <= q[i][1]) {
        const [x0, y0] = q[i - 1], [x1, y1] = q[i];
        return x0 + ((x1 - x0) * (y - y0)) / Math.max(1e-6, y1 - y0);
      }
    return q[q.length - 1][0];
  };
  const top = (z) => at(nominal(z, at(z).t)).t + cam;
  const draw = (m) => {
    const P = (s, x, y) => [x, y, s.z + (s.r || 0) * y];
    const S = st.map((s) => [s, sec(s)]);
    const L = (s, q, i) => P(s, -q[i][0], q[i][1]), R = (s, q, i) => P(s, q[i][0], q[i][1]);
    const idx = (a, b) => (a <= b ? Array.from({ length: b - a + 1 }, (_, k) => a + k) : Array.from({ length: a - b + 1 }, (_, k) => a - k));
    const strip = (fn) => S.map(([s, q]) => fn(s, q));
    const under = idx(nU - 1, 0);
    m.add(gridGeo(strip((s, q) => [...under.map((i) => L(s, q, i)), ...idx(0, nU - 1).map((i) => R(s, q, i))])), o.bot || TFOUL);
    m.add(gridGeo(strip((s, q) => [L(s, q, nU), L(s, q, nU - 1)])), TRED);
    m.add(gridGeo(strip((s, q) => [R(s, q, nU - 1), R(s, q, nU)])), TRED);
    m.add(gridGeo(strip((s, q) => [L(s, q, nU + 2), L(s, q, nU + 1), L(s, q, nU)])), o.hull || TH);
    m.add(gridGeo(strip((s, q) => [R(s, q, nU), R(s, q, nU + 1), R(s, q, nU + 2)])), o.hull || TH);
    m.add(gridGeo(strip((s, q) => [R(s, q, nU + 2), P(s, 0, s.t + cam), L(s, q, nU + 2)])), o.deck || TDECK);
    const loop = (s, q) => [...idx(nU + 2, 0).map((i) => L(s, q, i)), ...idx(0, nU + 2).map((i) => R(s, q, i)), P(s, 0, s.t + cam)];
    m.add(fanGeo(loop(...S[0]), true), o.hull || TH);
    const [sb, qb] = S[S.length - 1];
    if (sb.b > 1e-3) m.add(fanGeo(loop(sb, qb), false), o.hull || TH);
  };
  return { w, top, draw, cam };
}

/** Thin plate lying on a hull side (s = +1 starboard / -1 port) centred at (z, y): decals, rust, belts, ports. */
function onHull(m, H, s, z, y, len, h, o, rot = 0, d = 0.012) {
  const x = H.w(z, y);
  const yaw = Math.atan((H.w(z + 0.04, y) - H.w(z - 0.04, y)) / 0.08);
  const lean = Math.atan((H.w(z, y + 0.03) - H.w(z, y - 0.03)) / 0.06);
  m.box(d, h, len, { bevel: 0, ...o, p: [s * (x + d * 0.35), y, z], r3: [rot, s * yaw, -s * lean], order: 'YZX' });
}
/** Crimson sheer stripe along both gunwales between z0..z1. */
function sheerLine(m, H, z0, z1, n, below = 0.035, h = 0.035) {
  const dz = (z1 - z0) / n;
  for (let i = 0; i < n; i++) {
    const z = z0 + dz * (i + 0.5), y = H.top(z) - H.cam - below;
    m.sym((s) => onHull(m, H, s, z, y, dz * 1.02, h, TRED, 0, 0.01));
  }
}
/** Rust streaks running down a hull side below the deck edge. */
function rustStreaks(m, H, n, z0, z1, y0, seed, hMax = 0.18) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const s = r() < 0.5 ? -1 : 1, z = z0 + (z1 - z0) * r(), h = hMax * (0.4 + 0.6 * r());
    onHull(m, H, s, z, y0 - h / 2, 0.012 + r() * 0.02, h, RUST, 0, 0.008);
  }
}

/** Rounded rectangle outline [[x, z], ...] (counter-clockwise seen from below, outward normal = (tz, -tx)). */
function roundRect(hx, hz, rc, n = 5) {
  const pts = [];
  [[hx - rc, hz - rc], [rc - hx, hz - rc], [rc - hx, rc - hz], [hx - rc, rc - hz]].forEach(([cx, cz], k) => {
    for (let i = 0; i <= n; i++) {
      const a = (k + i / n) * (PI / 2);
      pts.push([cx + Math.cos(a) * rc, cz + Math.sin(a) * rc]);
    }
  });
  return pts;
}
/** Sweep a closed cross-section [[n (outward), y], ...] (counter-clockwise) around a closed outline: skirts, bands. */
function tubeLoop(m, loop, prof, o) {
  const n = loop.length, rings = [];
  for (let i = 0; i <= n; i++) {
    const p = loop[i % n], a = loop[(i + n - 1) % n], b = loop[(i + 1) % n];
    const tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1;
    const nx = tz / l, nz = -tx / l;
    rings.push([...prof, prof[0]].map(([q, y]) => [p[0] + nx * q, y, p[1] + nz * q]));
  }
  m.add(gridGeo(rings), o);
}
const circ = (r, n0, y0, k = 6) => Array.from({ length: k }, (_, i) => [n0 + Math.cos((i / k) * PI * 2) * r, y0 + Math.sin((i / k) * PI * 2) * r]);
/** Points spaced ~`step` apart along a closed outline: [x, z, tangent angle]. */
function alongLoop(loop, step) {
  const out = [], n = loop.length;
  let carry = 0;
  for (let i = 0; i < n; i++) {
    const a = loop[i], b = loop[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let d = carry;
    while (d < l) {
      const t = d / l;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])]);
      d += step;
    }
    carry = d - l;
  }
  return out;
}

/** Partial lathe (phi a0..a1) of a profile [[r, y], ...]. */
function latheArc(m, prof, a0, a1, o) {
  const seg = Math.max(2, Math.round(((o.seg ?? 24) * (a1 - a0)) / (PI * 2)));
  m.add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg, a0, a1 - a0), o);
}
/**
 * Submarine pressure hull: profile [[r, z], ...] lathed along Z around (0, yc), scaled sx wide and sy tall.
 * Draws black topsides, a crimson band across the waterline and dark antifouling below.
 */
function subShape(prof, yc, sx, sy) {
  const R = (z) => {
    if (z <= prof[0][1] || z >= prof[prof.length - 1][1]) return 0;
    for (let i = 1; i < prof.length; i++)
      if (z <= prof[i][1]) {
        const [r0, z0] = prof[i - 1], [r1, z1] = prof[i];
        return r0 + ((r1 - r0) * (z - z0)) / (z1 - z0);
      }
    return 0;
  };
  const Rm = Math.max(...prof.map((p) => p[0]));
  const T = { p: [0, yc, 0], r3: [PI / 2, 0, 0], s: [sx, 1, sy] };
  const ang = (y) => Math.acos(THREE.MathUtils.clamp(-(y - yc) / (sy * Rm), -1, 1));
  return {
    R,
    w: (z, y) => sx * Math.sqrt(Math.max(0, R(z) ** 2 - ((y - yc) / sy) ** 2)),
    top: (z) => yc + sy * R(z),
    draw(m, o = {}) {
      const aw = ang(o.lo ?? -0.05), ab = ang(o.hi ?? 0.05), seg = o.seg ?? 28;
      latheArc(m, prof, ab, 2 * PI - ab, { ...TH, ...T, seg });
      latheArc(m, prof, aw, ab, { ...TRED, ...T, seg });
      latheArc(m, prof, 2 * PI - ab, 2 * PI - aw, { ...TRED, ...T, seg });
      latheArc(m, prof, 2 * PI - aw, 2 * PI + aw, { ...TFOUL, ...T, seg });
    },
    /** Hull-hugging armour band between z0..z1 standing d proud, over phi a0..a1 (PI = top). */
    shell(m, z0, z1, d, o, a0 = 0, a1 = 2 * PI, n = 4) {
      const pr = [[R(z0), z0]];
      for (let k = 0; k <= n; k++) {
        const z = z0 + ((z1 - z0) * k) / n;
        pr.push([R(z) + d, z]);
      }
      pr.push([R(z1), z1]);
      latheArc(m, pr, a0, a1, { ...o, ...T, seg: o.seg ?? 28 });
    },
  };
}

/** Mesher proxy placing parts in a frame at (cx, cy, cz) turned by yaw (parts may carry X/Z rotations only). */
function framed(m, cx, cy, cz, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const f = (o) => {
    const p = o.p || [0, 0, 0], r = o.r3 || [0, 0, 0];
    return { ...o, p: [cx + p[0] * c + p[2] * s, cy + p[1], cz - p[0] * s + p[2] * c], r3: [r[0], r[1] + yaw, r[2]], order: 'YXZ' };
  };
  return {
    box: (w, h, d, o = {}) => m.box(w, h, d, f(o)),
    cyl: (a, b, h, o = {}) => m.cyl(a, b, h, f(o)),
    cone: (r, h, o = {}) => m.cone(r, h, f(o)),
    sphere: (r, o = {}) => m.sphere(r, f(o)),
    torus: (r, t, o = {}) => m.torus(r, t, f(o)),
    extrudeX: (pr, w, o = {}) => m.extrudeX(pr, w, f(o)),
    sym(fn) {
      fn(1);
      fn(-1);
    },
  };
}

// ---------------------------------------------------------------------------
// NOTE on extrudeX / extrudeY: the default bevel grows the profile outward by the bevel size (0.05 / 0.04),
// so decals placed on those faces sit that much proud of the numbers in the profiles.
function skiff(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const H = hullShape(
    [
      { z: -0.66, b: 0.23, f: 0.03, t: 0.17, k: -0.11 },
      { z: -0.3, b: 0.25, f: 0.035, t: 0.18, k: -0.14 },
      { z: 0.1, b: 0.235, f: 0.04, t: 0.2, k: -0.13 },
      { z: 0.42, b: 0.15, f: 0.05, t: 0.24, k: -0.08, r: 0.12 },
      { z: 0.64, b: 0.05, f: 0.035, t: 0.28, k: -0.02, r: 0.4 },
      { z: 0.72, b: 0, f: 0, t: 0.3, k: 0.03, r: 0.6 },
    ],
    { U: [0.05, 0.45, 0.72, 0.9, 1], band: 0.045, camber: 0.015 }
  );
  body.add(
    mesh(
      geo('tide-skiff', (m) => {
        H.draw(m);
        const y0 = H.top(-0.15);
        // cockpit sole, helm console, raked windscreen, seats
        m.box(0.34, 0.01, 0.42, { ...BLACK, bevel: 0, p: [0, H.top(-0.38) + 0.004, -0.38] });
        m.box(0.24, 0.14, 0.13, { ...TH2, p: [0, y0 + 0.06, -0.1] });
        m.box(0.28, 0.12, 0.014, { ...TGLASS, bevel: 0, p: [0, y0 + 0.17, -0.04], r3: [-0.55, 0, 0] });
        m.box(0.29, 0.016, 0.02, { ...DSTEEL, bevel: 0, p: [0, y0 + 0.225, -0.07], r3: [-0.55, 0, 0] });
        m.box(0.08, 0.025, 0.03, { ...SEA, bevel: 0, p: [0, y0 + 0.14, -0.03] });
        m.sym((s) => {
          m.box(0.09, 0.06, 0.1, { ...BLACK, p: [s * 0.075, y0 + 0.03, -0.32] });
          m.box(0.09, 0.1, 0.03, { ...BLACK, p: [s * 0.075, y0 + 0.08, -0.38] });
        });
        // razor chevron painted on the foredeck
        m.extrudeY([[0, 0.66], [0.12, 0.34], [0.065, 0.34], [0, 0.51], [-0.065, 0.34], [-0.12, 0.34]], 0.012, { ...TRED, bevel: 0, p: [0, 0.198, 0], r3: [-0.16, 0, 0] });
        // bow light + whip antenna
        m.box(0.04, 0.025, 0.04, { ...SEA, bevel: 0, p: [0, 0.33, 0.85] });
        m.cyl(0.006, 0.006, 0.34, { ...BLACK, p: [0.1, y0 + 0.31, -0.14], seg: 4 });
        m.sphere(0.014, { ...SEA, p: [0.1, y0 + 0.48, -0.14], seg: 6, segV: 4 });
        // twin outboard motors on the transom
        m.sym((s) => {
          const x = s * 0.11;
          m.box(0.05, 0.08, 0.07, { ...DSTEEL, p: [x, 0.17, -0.68] });
          m.box(0.12, 0.17, 0.17, { ...TH2, p: [x, 0.29, -0.76] });
          m.box(0.125, 0.04, 0.175, { ...TRED, p: [x, 0.38, -0.76], bevel: 0.015 });
          m.box(0.05, 0.4, 0.07, { ...TH, p: [x, 0.03, -0.78], bevel: 0.01 });
          m.box(0.12, 0.012, 0.12, { ...DSTEEL, bevel: 0, p: [x, -0.08, -0.78] });
          m.box(0.03, 0.02, 0.012, { ...SEA, bevel: 0, p: [x, 0.33, -0.85] });
          // razor stripe along the topsides, slashes at the bow
          for (const z of [-0.55, -0.35, -0.15, 0.05]) onHull(m, H, s, z, 0.122, 0.205, 0.03, TRED);
          for (const z of [0.3, 0.4]) onHull(m, H, s, z, 0.14, 0.13, 0.025, TRED, 0.55);
          m.box(0.03, 0.02, 0.03, { ...SEA, bevel: 0, p: [s * 0.25, 0.2, 0.02] });
        });
        rustStreaks(m, H, 6, -0.55, 0.3, 0.17, 11, 0.09);
      }),
      mat
    )
  );
  // pintle-mounted machine gun on the foredeck
  const turret = new THREE.Group();
  turret.position.set(0, H.top(0.28), 0.28);
  body.add(turret);
  turret.add(
    mesh(
      geo('tide-skiff-gun', (m) => {
        m.cyl(0.07, 0.08, 0.04, { ...DSTEEL, p: [0, 0.02, 0], seg: 10 });
        m.cyl(0.022, 0.028, 0.18, { ...GUN, p: [0, 0.12, 0], seg: 8 });
        m.box(0.07, 0.07, 0.24, { ...GUN, p: [0, 0.23, 0.02] });
        m.box(0.2, 0.12, 0.016, { ...TH2, bevel: 0, p: [0, 0.25, 0.11], r3: [-0.15, 0, 0] });
        m.box(0.205, 0.025, 0.02, { ...TRED, bevel: 0, p: [0, 0.305, 0.11], r3: [-0.15, 0, 0] });
        m.cyl(0.015, 0.015, 0.3, { ...BLACK, p: [0, 0.23, 0.27], r3: [PI / 2, 0, 0], seg: 6 });
        m.cyl(0.022, 0.022, 0.05, { ...DSTEEL, p: [0, 0.23, 0.42], r3: [PI / 2, 0, 0], seg: 6 });
        m.box(0.06, 0.06, 0.08, { ...TEAL, p: [-0.07, 0.22, 0.0] });
        m.sym((s) => m.box(0.02, 0.06, 0.02, { ...BLACK, bevel: 0, p: [s * 0.05, 0.2, -0.12] }));
      }),
      mat
    )
  );
  const mz = node(turret, 0, 0.23, 0.46);
  return { root, body, turret, muzzles: [mz], recoil: [], wheels: [], radius: 0.65, height: 0.7 };
}

// ---------------------------------------------------------------------------
function gunboat(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const H = hullShape(
    [
      { z: -1.15, b: 0.34, f: 0.03, t: 0.3, k: -0.28 },
      { z: -0.75, b: 0.39, f: 0.04, t: 0.3, k: -0.36 },
      { z: 0.0, b: 0.41, f: 0.05, t: 0.31, k: -0.39 },
      { z: 0.6, b: 0.35, f: 0.07, t: 0.34, k: -0.35 },
      { z: 0.98, b: 0.21, f: 0.08, t: 0.38, k: -0.26, r: 0.12 },
      { z: 1.2, b: 0.06, f: 0.05, t: 0.42, k: -0.12, r: 0.3 },
      { z: 1.28, b: 0, f: 0, t: 0.44, k: -0.02, r: 0.42 },
    ],
    { band: 0.06 }
  );
  const TZ = 0.62;
  body.add(
    mesh(
      geo('tide-gunboat', (m) => {
        H.draw(m);
        sheerLine(m, H, -1.1, 1.15, 9);
        // deckhouse (top ~0.64) + bridge (top ~0.86)
        m.extrudeX([[-0.55, 0], [0.24, 0], [0.3, 0.28], [-0.55, 0.3]], 0.58, { ...TH2, p: [0, 0.3, 0] });
        m.extrudeX([[-0.2, 0], [0.2, 0], [0.28, 0.21], [-0.18, 0.22]], 0.48, { ...TH2, p: [0, 0.59, 0] });
        m.box(0.4, 0.07, 0.015, { ...SEAGLASS, bevel: 0, p: [0, 0.692, 0.3], r3: [0.36, 0, 0] });
        m.box(0.54, 0.025, 0.48, { ...TH, p: [0, 0.872, 0.04] });
        m.box(0.545, 0.012, 0.08, { ...TRED, bevel: 0, p: [0, 0.888, 0.16] });
        m.box(0.58, 0.035, 0.03, { ...TRED, bevel: 0, p: [0, 0.6, 0.345] });
        m.sym((s) => {
          m.box(0.012, 0.055, 0.26, { ...SEAGLASS, bevel: 0, p: [s * 0.245, 0.72, 0.02] });
          m.box(0.04, 0.03, 0.04, { ...SEA, bevel: 0, p: [s * 0.27, 0.8, 0.25] });
          // life-raft canisters on the deckhouse flanks
          m.cyl(0.05, 0.05, 0.16, { ...TEAL, p: [s * 0.34, 0.43, -0.3], r3: [PI / 2, 0, 0], seg: 8 });
          m.box(0.105, 0.105, 0.015, { ...TBONE, bevel: 0, p: [s * 0.34, 0.43, -0.3] });
          // bow chevrons + anchor + scuttles
          onHull(m, H, s, 0.84, 0.25, 0.2, 0.035, TRED, 0.5);
          onHull(m, H, s, 0.84, 0.14, 0.2, 0.035, TRED, -0.5);
          onHull(m, H, s, 1.0, 0.28, 0.07, 0.06, BLACK, 0, 0.02);
          for (const z of [-0.6, -0.35, -0.1, 0.15]) onHull(m, H, s, z, 0.19, 0.04, 0.04, BLACK, 0, 0.008);
          // depth-charge racks on the fantail
          m.box(0.05, 0.05, 0.3, { ...DSTEEL, p: [s * 0.23, 0.33, -0.98] });
          for (const z of [-0.9, -1.04]) m.cyl(0.055, 0.055, 0.09, { ...GUN, p: [s * 0.23, 0.4, z], r3: [0, 0, PI / 2], seg: 8 });
        });
        // mast, yard, radar, masthead light, searchlight
        m.cyl(0.018, 0.026, 0.46, { ...DSTEEL, p: [0, 1.1, -0.05], seg: 6 });
        m.box(0.4, 0.018, 0.018, { ...DSTEEL, bevel: 0, p: [0, 1.16, -0.05] });
        m.box(0.18, 0.035, 0.05, { ...TH2, p: [0, 1.02, -0.05] });
        m.sphere(0.024, { ...SEA, p: [0, 1.33, -0.05], seg: 6, segV: 4 });
        m.sym((s) => m.box(0.025, 0.025, 0.025, { ...SEA, bevel: 0, p: [s * 0.2, 1.18, -0.05] }));
        m.cyl(0.04, 0.045, 0.07, { ...GUN, p: [0.14, 0.92, 0.18], r3: [PI / 2, 0, 0], seg: 8 });
        m.cyl(0.034, 0.034, 0.01, { ...SEA, e: 1.6, p: [0.14, 0.92, 0.22], r3: [PI / 2, 0, 0], seg: 8 });
        // funnel behind the bridge
        m.cyl(0.09, 0.1, 0.32, { ...TH, p: [0, 0.76, -0.4], s: [0.8, 1, 1.3], seg: 10 });
        m.cyl(0.093, 0.093, 0.05, { ...TRED, p: [0, 0.86, -0.4], s: [0.8, 1, 1.3], seg: 10 });
        m.cyl(0.085, 0.085, 0.02, { ...BLACK, p: [0, 0.925, -0.4], s: [0.8, 1, 1.3], seg: 10 });
        // turret barbette + breakwater
        m.cyl(0.21, 0.23, 0.06, { ...DSTEEL, p: [0, H.top(TZ) - 0.01, TZ], seg: 14 });
        m.extrudeY([[0, 1.02], [0.26, 0.86], [0.26, 0.82], [0, 0.97], [-0.26, 0.82], [-0.26, 0.86]], 0.08, { ...TH2, bevel: 0.01, p: [0, H.top(0.92) - 0.02, 0] });
        // aft twin machine-gun mount (fixed, covering the wake)
        m.cyl(0.06, 0.07, 0.12, { ...DSTEEL, p: [0, 0.38, -0.78], seg: 8 });
        m.box(0.12, 0.08, 0.16, { ...GUN, p: [0, 0.48, -0.8] });
        m.sym((s) => m.cyl(0.012, 0.012, 0.26, { ...BLACK, p: [s * 0.035, 0.5, -0.98], r3: [PI / 2 + 0.15, 0, 0], seg: 5 }));
        // deck stripe + stern light
        m.box(0.5, 0.008, 0.06, { ...TRED, bevel: 0, p: [0, H.top(-0.62) + 0.002, -0.62] });
        m.box(0.06, 0.03, 0.02, { ...SEA, bevel: 0, p: [0, 0.27, -1.16] });
        rustStreaks(m, H, 14, -1.0, 1.0, 0.27, 23, 0.14);
      }),
      mat
    )
  );
  const turret = new THREE.Group();
  turret.position.set(0, H.top(TZ) + 0.02, TZ);
  body.add(turret);
  turret.add(
    mesh(
      geo('tide-gunboat-tur', (m) => {
        m.cyl(0.19, 0.21, 0.05, { ...DSTEEL, p: [0, 0.025, 0], seg: 14 });
        m.extrudeX([[-0.24, 0.04], [0.16, 0.04], [0.27, 0.12], [0.18, 0.25], [-0.21, 0.26]], 0.36, { ...TH2 });
        m.box(0.3, 0.02, 0.16, { ...TRED, bevel: 0, p: [0, 0.312, -0.08] });
        m.box(0.05, 0.03, 0.03, { ...SEA, bevel: 0, p: [0.12, 0.2, 0.27] });
        m.cyl(0.04, 0.045, 0.05, { ...DSTEEL, p: [-0.1, 0.33, -0.1], seg: 8 });
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.15, 0.2);
  pitch.rotation.x = -0.05;
  turret.add(pitch);
  const g = new THREE.Group();
  pitch.add(g);
  g.add(
    mesh(
      geo('tide-gunboat-barrel', (m) => {
        m.cyl(0.055, 0.055, 0.1, { ...DSTEEL, p: [0, 0, 0.03], r3: [PI / 2, 0, 0], seg: 10 });
        m.cyl(0.03, 0.037, 0.62, { ...GUN, p: [0, 0, 0.36], r3: [PI / 2, 0, 0], seg: 10 });
        m.cyl(0.048, 0.048, 0.1, { ...DSTEEL, p: [0, 0, 0.7], r3: [PI / 2, 0, 0], seg: 10 });
        m.torus(0.038, 0.01, { ...TRED, p: [0, 0, 0.45], seg: 10, segT: 4 });
      }),
      mat
    )
  );
  const mz = node(g, 0, 0, 0.77);
  return { root, body, turret, pitch, muzzles: [mz], recoil: [g], wheels: [], radius: 1.0, height: 1.3 };
}

// ---------------------------------------------------------------------------
const HOVER_SKIRT = [[0.06, 0.0], [0.16, 0.07], [0.19, 0.17], [0.13, 0.26], [0.0, 0.3], [-0.16, 0.29], [-0.19, 0.12], [-0.08, 0.0]];
function hovercraft(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const DUCTS = [[0.34, 0.66, -0.66], [-0.34, 0.66, -0.66]];
  body.add(
    mesh(
      geo('tide-hover', (m) => {
        const L = roundRect(0.5, 0.8, 0.36, 4);
        tubeLoop(m, L, HOVER_SKIRT, RUBBER);
        tubeLoop(m, L, circ(0.022, 0.1, 0.25), TRED);
        for (const [x, z, a] of alongLoop(L, 0.16)) m.box(0.11, 0.1, 0.02, { ...RUBBER, c: 0x111112, bevel: 0, p: [x + Math.cos(a) * 0.15, 0.06, z - Math.sin(a) * 0.15], r3: [0, a + PI / 2, 0] });
        m.extrudeY(L, 0.12, { ...TH, p: [0, 0.26, 0] });
        m.extrudeY(roundRect(0.46, 0.76, 0.32, 4), 0.02, { ...TDECK, bevel: 0.005, p: [0, 0.37, 0] });
        // cabin (top ~0.72) with raked windscreen
        m.extrudeX([[0.12, 0], [0.5, 0], [0.66, 0.1], [0.56, 0.27], [0.16, 0.29]], 0.7, { ...TH2, p: [0, 0.38, 0] });
        m.box(0.56, 0.07, 0.014, { ...SEAGLASS, bevel: 0, p: [0, 0.59, 0.665], r3: [-0.53, 0, 0] });
        m.box(0.3, 0.012, 0.28, { ...TRED, bevel: 0, p: [0, 0.724, 0.34] });
        m.sym((s) => {
          m.box(0.012, 0.05, 0.22, { ...SEAGLASS, bevel: 0, p: [s * 0.352, 0.56, 0.36] });
          m.box(0.04, 0.03, 0.03, { ...SEA, bevel: 0, p: [s * 0.3, 0.5, 0.715] });
          m.box(0.03, 0.03, 0.03, { ...SEA, bevel: 0, p: [s * 0.55, 0.32, 0.1] });
          m.box(0.012, 0.06, 0.5, { ...TRED, bevel: 0, p: [s * 0.547, 0.32, 0.05] });
        });
        // engine housing, duct pylons, ducts, rudders
        m.box(0.24, 0.2, 0.36, { ...TH2, p: [0, 0.48, -0.5] });
        m.sym((s) => m.cyl(0.025, 0.03, 0.2, { ...GUN, p: [s * 0.08, 0.62, -0.42], seg: 6 }));
        for (const [x, y, z] of DUCTS) {
          m.box(0.08, 0.2, 0.14, { ...TH, p: [x, 0.42, z] });
          m.lathe([[0.26, -0.09], [0.3, -0.1], [0.315, 0], [0.3, 0.09], [0.26, 0.08], [0.26, -0.09]], { ...TH2, p: [x, y, z], r3: [PI / 2, 0, 0], seg: 18 });
          m.cyl(0.318, 0.318, 0.05, { ...TRED, open: true, p: [x, y, z + 0.03], r3: [PI / 2, 0, 0], seg: 18 });
          m.cyl(0.04, 0.05, 0.14, { ...GUN, p: [x, y, z + 0.06], r3: [PI / 2, 0, 0], seg: 8 });
          strut(m, [x, y, z + 0.06], [x, y + 0.27, z + 0.06], 0.02, DSTEEL);
          m.box(0.02, 0.48, 0.12, { ...TH2, p: [x, y, z - 0.18] });
          m.box(0.022, 0.08, 0.125, { ...TRED, bevel: 0, p: [x, y + 0.2, z - 0.18] });
          m.box(0.03, 0.03, 0.03, { ...SEA, bevel: 0, p: [x + Math.sign(x) * 0.3, y + 0.05, z] });
        }
      }),
      mat
    )
  );
  const rotors = DUCTS.map(([x, y, z]) => {
    const g = new THREE.Group();
    g.position.set(x, y, z - 0.02);
    g.rotation.x = PI / 2;
    body.add(g);
    g.add(
      mesh(
        geo('tide-hover-prop', (m) => {
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * PI * 2;
            m.box(0.24, 0.016, 0.075, { ...DSTEEL, p: [Math.cos(a) * 0.13, 0, -Math.sin(a) * 0.13], r3: [0.4, a, 0], order: 'YXZ', bevel: 0 });
          }
          m.cone(0.05, 0.1, { ...TRED, p: [0, -0.05, 0], r3: [PI, 0, 0], seg: 8 });
        }),
        mat,
        false
      )
    );
    return g;
  });
  // twin rocket-pod turret amidships
  const turret = new THREE.Group();
  turret.position.set(0, 0.38, -0.1);
  body.add(turret);
  turret.add(
    mesh(
      geo('tide-hover-tur', (m) => {
        m.cyl(0.16, 0.18, 0.06, { ...DSTEEL, p: [0, 0.03, 0], seg: 12 });
        m.box(0.16, 0.14, 0.2, { ...TH2, p: [0, 0.13, 0] });
        m.box(0.05, 0.03, 0.03, { ...SEA, bevel: 0, p: [0, 0.18, 0.11] });
        m.sym((s) => {
          m.box(0.05, 0.04, 0.08, { ...GUN, bevel: 0, p: [s * 0.1, 0.16, 0] });
          m.box(0.12, 0.13, 0.36, { ...TH2, p: [s * 0.17, 0.17, 0.02] });
          m.box(0.125, 0.02, 0.28, { ...TRED, bevel: 0, p: [s * 0.17, 0.237, -0.01] });
          for (const dx of [-0.028, 0.028])
            for (const dy of [-0.03, 0.03]) {
              m.cyl(0.022, 0.022, 0.02, { ...BLACK, p: [s * 0.17 + dx, 0.17 + dy, 0.2], r3: [PI / 2, 0, 0], seg: 6 });
              m.cone(0.016, 0.035, { ...TRED, p: [s * 0.17 + dx, 0.17 + dy, 0.21], r3: [PI / 2, 0, 0], seg: 5 });
            }
        });
      }),
      mat
    )
  );
  const muzzles = [-1, 1].map((s) => node(turret, s * 0.17, 0.17, 0.24));
  return { root, body, turret, muzzles, recoil: [], wheels: [], rotors, radius: 0.9, height: 1.0 };
}

// ---------------------------------------------------------------------------
// Mudcrab leg (side s) in the hip frame: rises to an armoured knee, kinks, and plants a bone-tipped foot `drop` below the hip.
function crabLeg(m, s, drop) {
  const a = [0, 0, 0], b = [s * 0.3, 0.22, 0], c = [s * 0.58, 0.1, 0], d = [s * 0.7, -drop, 0];
  m.sphere(0.09, { ...DSTEEL, seg: 6, segV: 4 });
  rod(m, a, b, 0.085, { ...TH2, seg: 6 }, 0.07);
  const s1 = span(lerp3(a, b, 0.15), lerp3(a, b, 0.95));
  m.box(0.04, s1.len, 0.15, { ...TRED, bevel: 0, p: [s1.p[0] - s * 0.044, s1.p[1] + 0.06, 0], r3: s1.r3 });
  m.sphere(0.075, { ...TBONE, p: b, seg: 6, segV: 4 });
  m.cone(0.035, 0.14, { ...TBONE, p: [b[0] + s * 0.02, b[1] + 0.1, 0], r3: [0, 0, -s * 0.5], seg: 4 });
  rod(m, b, c, 0.07, { ...TH, seg: 6 }, 0.06);
  m.sphere(0.06, { ...DSTEEL, p: c, seg: 6, segV: 4 });
  rod(m, c, d, 0.06, { ...TH2, seg: 6 }, 0.025);
  const s2 = span(lerp3(c, d, 0.05), lerp3(c, d, 0.6));
  m.box(0.035, s2.len, 0.1, { ...TRED, bevel: 0, p: [s2.p[0] + s * 0.045, s2.p[1], 0], r3: s2.r3 });
  m.cone(0.028, 0.1, { ...TBONE, p: [d[0], d[1] + 0.05, 0], r3: [PI, 0, 0], seg: 4 });
  m.ico(0.03, { ...TEAL, p: [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2 + 0.05, 0.02] });
}

function crab(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const HY = 0.6;
  body.add(
    mesh(
      geo('tide-crab', (m) => {
        // belly, black carapace rim, broad crimson dorsal shell with black seams
        m.sphere(0.5, { ...TH2, p: [0, HY - 0.02, -0.02], s: [1.22, 0.42, 1.08], seg: 12, segV: 6 });
        m.sphere(0.62, { ...TH, p: [0, HY + 0.15, 0], s: [1.34, 0.36, 1.0], seg: 18, segV: 8 });
        m.sphere(0.52, { ...TRED, p: [0, HY + 0.17, -0.03], s: [1.24, 0.5, 0.94], seg: 16, segV: 8 });
        for (const z of [0.16, -0.22]) m.box(1.0, 0.035, 0.05, { ...TH, bevel: 0, p: [0, HY + 0.4, z], r3: [z * 0.9, 0, 0] });
        // serrated bone rim along the front edge
        for (let i = -3; i <= 3; i++) {
          const a = i * 0.24;
          m.cone(0.04, 0.16, { ...TBONE, p: [Math.sin(a) * 0.86, HY + 0.13, Math.cos(a) * 0.66], r3: [PI / 2, a, 0], order: 'YXZ', seg: 4 });
        }
        m.sym((s) => {
          // eye stalks with sea-green eyes, running lights
          rod(m, [s * 0.15, HY + 0.3, 0.36], [s * 0.21, HY + 0.5, 0.47], 0.025, DSTEEL, 0.02);
          m.sphere(0.036, { ...TH2, p: [s * 0.21, HY + 0.5, 0.47], seg: 6, segV: 4 });
          m.sphere(0.032, { ...SEA, e: 3, p: [s * 0.22, HY + 0.515, 0.49], seg: 8, segV: 6 });
          m.box(0.05, 0.03, 0.03, { ...SEA, bevel: 0, p: [s * 0.32, HY + 0.2, 0.57] });
          // snorkel exhausts for wading
          m.cyl(0.045, 0.05, 0.38, { ...GUN, p: [s * 0.26, HY + 0.4, -0.5], r3: [-0.3, 0, 0], seg: 6 });
          m.cyl(0.055, 0.055, 0.04, { ...BLACK, p: [s * 0.26, HY + 0.58, -0.56], r3: [-0.3, 0, 0], seg: 6 });
          // pincers
          const sh = [s * 0.42, HY + 0.02, 0.42], el = [s * 0.7, HY + 0.06, 0.72], wr = [s * 0.5, HY, 0.98];
          rod(m, sh, el, 0.08, { ...TH2, seg: 6 }, 0.07);
          m.sphere(0.08, { ...TBONE, p: el, seg: 6, segV: 4 });
          rod(m, el, wr, 0.07, { ...TH, seg: 6 }, 0.065);
          m.sphere(0.16, { ...TH, p: [wr[0], wr[1], wr[2] + 0.1], s: [0.85, 0.8, 1.4], seg: 10, segV: 6 });
          m.sphere(0.13, { ...TRED, p: [wr[0], wr[1] + 0.05, wr[2] + 0.1], s: [0.85, 0.65, 1.3], seg: 8, segV: 5 });
          m.cone(0.075, 0.36, { ...TH2, p: [wr[0], wr[1] + 0.06, wr[2] + 0.44], r3: [PI / 2 - 0.25, 0, 0], seg: 6 });
          m.cone(0.06, 0.28, { ...TH2, p: [wr[0], wr[1] - 0.08, wr[2] + 0.4], r3: [PI / 2 + 0.3, 0, 0], seg: 6 });
          m.cone(0.028, 0.09, { ...TBONE, p: [wr[0], wr[1] + 0.105, wr[2] + 0.64], r3: [PI / 2 - 0.25, 0, 0], seg: 4 });
          m.cone(0.024, 0.08, { ...TBONE, p: [wr[0], wr[1] - 0.13, wr[2] + 0.55], r3: [PI / 2 + 0.3, 0, 0], seg: 4 });
        });
        // barnacles + corrosion on the rim
        const r = rng(5);
        for (let i = 0; i < 10; i++) {
          const a = r() * PI * 2;
          m.ico(0.025 + r() * 0.025, { ...(i % 3 ? TEAL : TBONE), p: [Math.sin(a) * 0.76, HY + 0.12 + r() * 0.06, Math.cos(a) * 0.54] });
        }
      }),
      mat
    )
  );
  const crawlLegs = [];
  [[0.28, 0.55], [-0.04, 0.05], [-0.36, -0.5]].forEach(([z, splay], i) => {
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(side * 0.52, HY, z);
      body.add(g);
      const inner = new THREE.Group();
      inner.rotation.y = -side * splay;
      g.add(inner);
      inner.add(mesh(geo('tide-crab-leg' + side, (m) => crabLeg(m, side, HY)), mat));
      crawlLegs.push({ g, side, phase: ((i + (side > 0 ? 1 : 0)) % 2) * PI });
    }
  });
  const turret = new THREE.Group();
  turret.position.set(0, HY + 0.38, -0.06);
  body.add(turret);
  turret.add(
    mesh(
      geo('tide-crab-tur', (m) => {
        m.lathe([[0, 0], [0.3, 0], [0.32, 0.06], [0.26, 0.16], [0.12, 0.2], [0, 0.2]], { ...TH2, seg: 12 });
        m.torus(0.305, 0.02, { ...TRED, p: [0, 0.07, 0], r3: [PI / 2, 0, 0], seg: 16, segT: 4 });
        m.box(0.12, 0.08, 0.1, { ...DSTEEL, p: [0.14, 0.2, -0.08] });
        m.box(0.05, 0.025, 0.02, { ...SEA, bevel: 0, p: [0.14, 0.215, -0.025] });
        m.cyl(0.008, 0.008, 0.3, { ...BLACK, p: [-0.15, 0.32, -0.15], seg: 4 });
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.1, 0.22);
  pitch.rotation.x = -0.06;
  turret.add(pitch);
  const g = new THREE.Group();
  pitch.add(g);
  g.add(
    mesh(
      geo('tide-crab-barrel', (m) => {
        m.box(0.16, 0.12, 0.14, { ...TH, p: [0, 0, 0.02] });
        m.cyl(0.04, 0.048, 0.66, { ...GUN, p: [0, 0, 0.4], r3: [PI / 2, 0, 0], seg: 10 });
        m.cyl(0.06, 0.06, 0.12, { ...DSTEEL, p: [0, 0, 0.72], r3: [PI / 2, 0, 0], seg: 10 });
        m.torus(0.05, 0.012, { ...TRED, p: [0, 0, 0.55], seg: 10, segT: 4 });
      }),
      mat
    )
  );
  const mz = node(g, 0, 0, 0.8);
  return { root, body, turret, pitch, muzzles: [mz], recoil: [g], wheels: [], crawlLegs, radius: 1.0, height: 1.3 };
}

// ---------------------------------------------------------------------------
function submarine(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const S = subShape([[0, -1.3], [0.08, -1.22], [0.16, -0.98], [0.25, -0.6], [0.32, -0.15], [0.34, 0.35], [0.33, 0.75], [0.29, 1.02], [0.21, 1.2], [0.1, 1.29], [0, 1.32]], -0.18, 1, 1);
  const HATCH = [-0.14, -0.44];
  body.add(
    mesh(
      geo('tide-sub', (m) => {
        S.draw(m, { seg: 26 });
        // flat-topped deck casing (top 0.19)
        m.extrudeX([[-0.86, -0.09], [0.9, -0.09], [1.0, 0.05], [0.93, 0.14], [-0.8, 0.14], [-0.93, 0.05]], 0.28, { ...TH2 });
        m.box(0.22, 0.012, 1.5, { ...TDECK, bevel: 0, p: [0, 0.196, 0.02] });
        m.box(0.06, 0.006, 1.3, { ...TRED, bevel: 0, p: [0, 0.203, -0.05] });
        m.sym((s) => {
          for (let i = 0; i < 9; i++) m.box(0.006, 0.025, 0.05, { ...BLACK, bevel: 0, p: [s * 0.141, 0.1, -0.7 + i * 0.17] });
          for (const [z, h] of [[-0.62, 0.08], [-0.2, 0.06], [0.18, 0.1], [0.66, 0.07]]) m.box(0.006, h, 0.018, { ...RUST, bevel: 0, p: [s * 0.142, 0.17 - h / 2, z] });
          m.box(0.03, 0.02, 0.03, { ...SEA, bevel: 0, p: [s * 0.08, 0.18, 1.0] });
        });
        // sail / conning tower (outline grows by the 0.04 bevel: half-width ~0.13)
        const SAIL = [[0, 0.36], [0.07, 0.28], [0.09, 0.1], [0.085, -0.18], [0.05, -0.3], [-0.05, -0.3], [-0.085, -0.18], [-0.09, 0.1], [-0.07, 0.28]];
        m.extrudeY(SAIL.map(([x, z]) => [x, z + 0.42]), 0.42, { ...TH2, p: [0, 0.17, 0] });
        m.extrudeY(SAIL.map(([x, z]) => [x * 1.45 + Math.sign(x) * 0.0, z * 1.1 + 0.42]), 0.04, { ...TRED, bevel: 0.01, p: [0, 0.56, 0] });
        m.box(0.6, 0.022, 0.12, { ...TH2, p: [0, 0.45, 0.56] });
        m.sym((s) => {
          m.box(0.06, 0.025, 0.125, { ...TRED, bevel: 0, p: [s * 0.28, 0.45, 0.56] });
          m.box(0.012, 0.025, 0.05, { ...SEA, bevel: 0, p: [s * 0.121, 0.52, 0.62] });
          m.box(0.008, 0.035, 0.16, { ...TRED, bevel: 0, p: [s * 0.133, 0.33, 0.47], r3: [0.5, 0, 0] });
          m.box(0.008, 0.035, 0.16, { ...TRED, bevel: 0, p: [s * 0.133, 0.33, 0.33], r3: [-0.5, 0, 0] });
          m.box(0.006, 0.1, 0.015, { ...RUST, bevel: 0, p: [s * 0.133, 0.5, 0.24] });
        });
        // periscopes, radar mast, masthead light
        m.cyl(0.018, 0.018, 0.28, { ...DSTEEL, p: [0, 0.74, 0.5], seg: 6 });
        m.cyl(0.014, 0.014, 0.24, { ...DSTEEL, p: [0.04, 0.72, 0.36], seg: 6 });
        m.box(0.08, 0.035, 0.03, { ...TH2, p: [0.04, 0.85, 0.36] });
        m.sphere(0.02, { ...SEA, p: [0, 0.89, 0.5], seg: 6, segV: 4 });
        // missile hatches behind the sail (doors swung open, warheads raised)
        for (const z of HATCH) {
          m.box(0.2, 0.03, 0.2, { ...DSTEEL, bevel: 0.01, p: [0, 0.205, z] });
          m.cyl(0.075, 0.075, 0.012, { ...BLACK, p: [0, 0.222, z], seg: 12 });
          m.torus(0.078, 0.01, { ...SEA, e: 1.8, p: [0, 0.224, z], r3: [PI / 2, 0, 0], seg: 14, segT: 3 });
          m.cyl(0.05, 0.05, 0.05, { ...TBONE, p: [0, 0.24, z], seg: 8 });
          m.cone(0.05, 0.09, { ...TRED, p: [0, 0.31, z], seg: 8 });
          m.box(0.16, 0.02, 0.17, { ...TH2, bevel: 0, p: [0.13, 0.295, z], r3: [0, 0, 1.2] });
        }
        // tail: upper rudder (lower rudder, stern planes and pump-jet below the waterline)
        m.extrudeX([[-1.26, 0.0], [-0.98, 0.0], [-1.08, 0.34], [-1.27, 0.36]], 0.035, { ...TH2, bevel: 0.01 });
        m.box(0.04, 0.04, 0.17, { ...TRED, bevel: 0, p: [0, 0.35, -1.17] });
        m.extrudeX([[-1.26, -0.36], [-0.98, -0.36], [-1.08, -0.6], [-1.27, -0.62]], 0.035, { ...TH2, bevel: 0.01 });
        m.box(0.7, 0.025, 0.14, { ...TH2, p: [0, -0.17, -1.08] });
        m.cyl(0.11, 0.12, 0.12, { ...DSTEEL, open: true, p: [0, -0.18, -1.3], r3: [PI / 2, 0, 0], seg: 10 });
        m.box(0.03, 0.02, 0.02, { ...SEA, bevel: 0, p: [0, 0.38, -1.2] });
      }),
      mat
    )
  );
  const muzzles = HATCH.map((z) => node(body, 0, 0.36, z));
  return { root, body, turret: null, muzzles, recoil: [], wheels: [], radius: 1.0, height: 1.0 };
}

// ---------------------------------------------------------------------------
function barge(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const H = hullShape(
    [
      { z: -1.15, b: 0.55, f: 0.02, t: 0.34, k: -0.26 },
      { z: -0.9, b: 0.6, f: 0.02, t: 0.34, k: -0.3 },
      { z: 0.72, b: 0.6, f: 0.02, t: 0.34, k: -0.3 },
      { z: 0.95, b: 0.58, f: 0.02, t: 0.34, k: -0.06, r: 0.45 },
    ],
    { U: [0.82, 0.94, 0.98, 1, 1], band: 0.07, camber: 0 }
  );
  const HZ = 1.04, HYG = 0.36, RA = -1.25, RL = 0.62; // ramp hinge, angle, length
  const rdir = [0, -Math.sin(RA), Math.cos(RA)], rnor = [0, -Math.cos(RA), -Math.sin(RA)]; // along ramp / outer face
  const onRamp = (u, x, out = 0) => [x, HYG + rdir[1] * u * RL + rnor[1] * out, HZ + rdir[2] * u * RL + rnor[2] * out];
  body.add(
    mesh(
      geo('tide-barge', (m) => {
        H.draw(m);
        // wing walls of the well deck (top ~0.68)
        m.sym((s) => {
          m.extrudeX([[-0.78, 0], [0.98, 0], [1.06, 0.28], [-0.78, 0.3]], 0.09, { ...TH2, p: [s * 0.545, 0.33, 0] });
          m.box(0.095, 0.02, 1.86, { ...TRED, bevel: 0, p: [s * 0.545, 0.687, 0.12] });
          for (let i = 0; i < 4; i++) m.box(0.012, 0.18, 0.04, { ...DSTEEL, bevel: 0, p: [s * 0.497, 0.47, -0.5 + i * 0.45] });
          // tyre fenders
          for (const z of [-0.65, 0.0, 0.55]) m.torus(0.07, 0.03, { ...RUBBER, p: [s * 0.63, 0.24, z], r3: [0, PI / 2, 0], seg: 8, segT: 4 });
          // ramp chains
          rod(m, [s * 0.5, 0.68, 0.98], onRamp(0.95, s * 0.46, -0.03), 0.012, DSTEEL);
          m.box(0.04, 0.03, 0.03, { ...SEA, bevel: 0, p: onRamp(1.02, s * 0.45, 0.0) });
          for (const z of [-0.8, -0.3, 0.3]) onHull(m, H, s, z, 0.2, 0.05, 0.05, BLACK, 0, 0.008);
        });
        // bow ramp (raised), ribbed, crimson chevrons
        m.cyl(0.04, 0.04, 1.0, { ...DSTEEL, p: [0, HYG, HZ], r3: [0, 0, PI / 2], seg: 8 });
        m.box(1.0, 0.05, RL, { ...TH2, p: onRamp(0.5, 0), r3: [RA, 0, 0], bevel: 0.015 });
        for (const u of [0.2, 0.5, 0.8]) m.box(0.96, 0.03, 0.04, { ...TH, bevel: 0, p: onRamp(u, 0, 0.035), r3: [RA, 0, 0] });
        for (const x of [-0.18, 0.18]) m.box(0.05, 0.012, 0.3, { ...TRED, bevel: 0, p: onRamp(0.62, x - Math.sign(x) * 0.03, 0.03), r3: [RA, -Math.sign(x) * 0.7, 0] });
        m.box(0.98, 0.012, 0.06, { ...TBONE, bevel: 0, p: onRamp(0.96, 0, 0.028), r3: [RA, 0, 0] });
        // wheelhouse at the stern (top ~0.82)
        m.extrudeX([[-1.1, 0], [-0.58, 0], [-0.62, 0.42], [-1.06, 0.44]], 0.74, { ...TH2, p: [0, 0.33, 0] });
        m.box(0.6, 0.07, 0.012, { ...SEAGLASS, bevel: 0, p: [0, 0.67, -0.555], r3: [-0.1, 0, 0] });
        m.box(0.78, 0.025, 0.56, { ...TH, p: [0, 0.832, -0.84] });
        m.box(0.785, 0.012, 0.08, { ...TRED, bevel: 0, p: [0, 0.848, -0.62] });
        m.sym((s) => {
          m.box(0.012, 0.055, 0.28, { ...SEAGLASS, bevel: 0, p: [s * 0.372, 0.67, -0.82] });
          m.box(0.04, 0.03, 0.03, { ...SEA, bevel: 0, p: [s * 0.39, 0.77, -0.58] });
          m.cyl(0.03, 0.034, 0.32, { ...GUN, p: [s * 0.28, 0.95, -1.0], seg: 6 });
          m.cyl(0.036, 0.036, 0.03, { ...BLACK, p: [s * 0.28, 1.11, -1.0], seg: 6 });
        });
        m.cyl(0.008, 0.008, 0.3, { ...BLACK, p: [-0.2, 0.99, -0.72], seg: 4 });
        m.sphere(0.016, { ...SEA, p: [-0.2, 1.14, -0.72], seg: 6, segV: 4 });
        // cargo: two tarp-covered hovercraft lashed in the well deck, skirts and ducts showing
        for (const z of [0.5, -0.24]) {
          tubeLoop(m, roundRect(0.24, 0.3, 0.16, 3).map(([x, zz]) => [x, zz + z]), HOVER_SKIRT.map(([n, y]) => [n * 0.55, 0.34 + y * 0.55]), RUBBER);
          m.box(0.44, 0.13, 0.5, { ...TARP, p: [0, 0.555, z + 0.04], bevel: 0.05 });
          m.box(0.3, 0.08, 0.2, { ...TARP, p: [0, 0.64, z + 0.12], bevel: 0.035 });
          for (const dz of [-0.12, 0.2]) m.box(0.45, 0.135, 0.03, { ...TRED, bevel: 0, p: [0, 0.556, z + dz] });
          m.box(0.2, 0.08, 0.012, { ...TBONE, bevel: 0, p: [0, 0.56, z + 0.297] });
          m.sym((s) => {
            m.torus(0.085, 0.022, { ...TH2, p: [s * 0.11, 0.62, z - 0.22], seg: 12, segT: 4 });
            m.torus(0.087, 0.008, { ...TRED, p: [s * 0.11, 0.62, z - 0.2], seg: 12, segT: 3 });
            rod(m, [s * 0.22, 0.6, z + 0.27], [s * 0.4, 0.35, z + 0.36], 0.008, DSTEEL);
            rod(m, [s * 0.22, 0.6, z - 0.2], [s * 0.4, 0.35, z - 0.36], 0.008, DSTEEL);
          });
        }
        rustStreaks(m, H, 8, -1.0, 0.85, 0.34, 37, 0.16);
      }),
      mat
    )
  );
  const turret = new THREE.Group();
  turret.position.set(0, 0.845, -0.86);
  body.add(turret);
  turret.add(
    mesh(
      geo('tide-barge-mg', (m) => {
        m.cyl(0.11, 0.12, 0.05, { ...DSTEEL, p: [0, 0.025, 0], seg: 10 });
        m.box(0.07, 0.07, 0.22, { ...GUN, p: [0, 0.12, 0.04] });
        m.box(0.24, 0.12, 0.018, { ...TH2, bevel: 0, p: [0, 0.14, 0.12] });
        m.box(0.245, 0.03, 0.022, { ...TRED, bevel: 0, p: [0, 0.19, 0.12] });
        m.cyl(0.016, 0.016, 0.3, { ...BLACK, p: [0, 0.12, 0.3], r3: [PI / 2, 0, 0], seg: 6 });
        m.cyl(0.022, 0.022, 0.05, { ...DSTEEL, p: [0, 0.12, 0.44], r3: [PI / 2, 0, 0], seg: 6 });
        m.box(0.06, 0.06, 0.08, { ...TEAL, p: [-0.08, 0.11, 0.0] });
      }),
      mat
    )
  );
  const mz = node(turret, 0, 0.12, 0.48);
  return { root, body, turret, muzzles: [mz], recoil: [], wheels: [], radius: 1.2, height: 1.1 };
}

// ---------------------------------------------------------------------------
function frigate(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const H = hullShape(
    [
      { z: -2.0, b: 0.4, f: 0.04, t: 0.42, k: -0.3 },
      { z: -1.5, b: 0.49, f: 0.05, t: 0.42, k: -0.42 },
      { z: -0.2, b: 0.53, f: 0.06, t: 0.43, k: -0.46 },
      { z: 0.8, b: 0.48, f: 0.08, t: 0.47, k: -0.43 },
      { z: 1.45, b: 0.3, f: 0.1, t: 0.53, k: -0.32, r: 0.08 },
      { z: 1.82, b: 0.09, f: 0.07, t: 0.59, k: -0.14, r: 0.28 },
      { z: 1.95, b: 0, f: 0, t: 0.61, k: -0.02, r: 0.4 },
    ],
    { band: 0.07 }
  );
  const TZ = 1.0, MZ = -0.05, MY = 1.83;
  body.add(
    mesh(
      geo('tide-frigate', (m) => {
        H.draw(m);
        sheerLine(m, H, -1.95, 1.75, 12);
        // superstructure block (top ~0.93), bridge (top ~1.22), wings
        m.extrudeX([[-0.95, 0], [0.58, 0], [0.64, 0.44], [-0.9, 0.46]], 0.82, { ...TH2, p: [0, 0.43, 0] });
        m.extrudeX([[0.08, 0], [0.5, 0], [0.62, 0.28], [0.1, 0.3]], 0.72, { ...TH2, p: [0, 0.87, 0] });
        m.box(0.62, 0.08, 0.014, { ...SEAGLASS, bevel: 0, p: [0, 1.02, 0.631], r3: [0.405, 0, 0] });
        m.box(0.72, 0.02, 0.56, { ...TH, p: [0, 1.228, 0.34] });
        m.box(0.725, 0.008, 0.08, { ...TRED, bevel: 0, p: [0, 1.242, 0.52] });
        m.box(1.06, 0.035, 0.14, { ...TH2, p: [0, 0.98, 0.44] });
        m.sym((s) => {
          m.box(0.012, 0.06, 0.34, { ...SEAGLASS, bevel: 0, p: [s * 0.362, 1.05, 0.32] });
          m.box(0.035, 0.03, 0.035, { ...SEA, bevel: 0, p: [s * 0.53, 1.01, 0.44] });
          m.box(0.012, 0.06, 1.3, { ...TRED, bevel: 0, p: [s * 0.412, 0.8, -0.2] });
          for (let i = 0; i < 6; i++) m.box(0.01, 0.04, 0.06, { ...(i % 2 ? SEA : BLACK), e: 1.2, bevel: 0, p: [s * 0.412, 0.62, -0.8 + i * 0.26] });
          // bow chevrons, hawse, scuttles
          onHull(m, H, s, 1.42, 0.38, 0.24, 0.04, TRED, 0.5);
          onHull(m, H, s, 1.42, 0.25, 0.24, 0.04, TRED, -0.5);
          onHull(m, H, s, 1.62, 0.44, 0.08, 0.08, BLACK, 0, 0.02);
          for (let i = 0; i < 9; i++) onHull(m, H, s, -1.6 + i * 0.32, 0.3, 0.04, 0.04, BLACK, 0, 0.008);
          // angled anti-ship missile canisters on the aft deck
          const c = [s * 0.2, 0.6, -1.2], dir = [s * 0.327, 0.296, 0.897];
          m.box(0.26, 0.12, 0.44, { ...TH2, p: c, r3: [-0.3, s * 0.35, 0], order: 'YXZ' });
          m.box(0.262, 0.122, 0.02, { ...TRED, bevel: 0, p: c.map((v, k) => v + dir[k] * 0.22), r3: [-0.3, s * 0.35, 0], order: 'YXZ' });
          m.box(0.22, 0.12, 0.06, { ...DSTEEL, p: [s * 0.2, 0.5, -1.32] });
        });
        // radar mast
        m.cyl(0.07, 0.17, 0.86, { ...TH2, p: [0, 1.3, MZ], r3: [0, PI / 4, 0], seg: 4 });
        m.box(0.38, 0.03, 0.3, { ...TH, p: [0, 1.5, MZ] });
        m.box(0.72, 0.02, 0.02, { ...DSTEEL, bevel: 0, p: [0, 1.62, MZ] });
        m.sym((s) => {
          m.box(0.03, 0.03, 0.03, { ...SEA, bevel: 0, p: [s * 0.36, 1.64, MZ] });
          m.sphere(0.05, { ...TBONE, p: [s * 0.15, 1.56, MZ - 0.06], seg: 8, segV: 6 });
        });
        m.cyl(0.05, 0.06, 0.1, { ...DSTEEL, p: [0, 1.78, MZ], seg: 8 });
        // stealth funnel
        m.extrudeX([[-0.72, 0], [-0.22, 0], [-0.3, 0.44], [-0.66, 0.42]], 0.44, { ...TH, p: [0, 0.87, 0] });
        m.extrudeX([[-0.682, 0.32], [-0.27, 0.32], [-0.281, 0.38], [-0.673, 0.38]], 0.452, { ...TRED, p: [0, 0.87, 0] });
        m.box(0.4, 0.025, 0.36, { ...BLACK, bevel: 0, p: [0, 1.365, -0.48] });
        m.sym((s) => m.cyl(0.06, 0.06, 0.03, { ...DSTEEL, p: [s * 0.09, 1.38, -0.48], seg: 8 }));
        // turret barbette + breakwater + jackstaff
        m.cyl(0.25, 0.27, 0.06, { ...DSTEEL, p: [0, H.top(TZ) - 0.01, TZ], seg: 16 });
        m.extrudeY([[0, 1.5], [0.32, 1.32], [0.32, 1.28], [0, 1.45], [-0.32, 1.28], [-0.32, 1.32]], 0.09, { ...TH2, bevel: 0.01, p: [0, H.top(1.4) - 0.02, 0] });
        m.cyl(0.008, 0.008, 0.3, { ...DSTEEL, p: [0, 0.76, 2.12], seg: 4 });
        m.box(0.005, 0.07, 0.12, { ...TRED, bevel: 0, p: [0, 0.87, 2.06] });
        m.box(0.04, 0.03, 0.03, { ...SEA, bevel: 0, p: [0, 0.64, 2.05] });
        // close-in weapon system on the fantail
        const cy = H.top(-1.65);
        m.cyl(0.1, 0.11, 0.14, { ...DSTEEL, p: [0, cy + 0.07, -1.65], seg: 10 });
        m.sphere(0.1, { ...TBONE, p: [0, cy + 0.2, -1.66], s: [1, 1.15, 1], seg: 10, segV: 8 });
        m.cyl(0.018, 0.018, 0.22, { ...BLACK, p: [0, cy + 0.15, -1.48], r3: [PI / 2, 0, 0], seg: 6 });
        m.box(0.04, 0.03, 0.02, { ...SEA, bevel: 0, p: [0, cy + 0.26, -1.57] });
        for (const z of [-1.86, -1.94]) m.box(0.6, 0.008, 0.04, { ...TRED, bevel: 0, p: [0, H.top(z) + 0.002, z] });
        m.box(0.06, 0.03, 0.02, { ...SEA, bevel: 0, p: [0, 0.39, -2.01] });
        rustStreaks(m, H, 22, -1.85, 1.6, 0.42, 51, 0.24);
      }),
      mat
    )
  );
  // rotating air-search radar (game spins it on Y)
  const dish = new THREE.Group();
  dish.position.set(0, MY, MZ);
  body.add(dish);
  dish.add(
    mesh(
      geo('tide-frigate-radar', (m) => {
        m.cyl(0.05, 0.06, 0.08, { ...GUN, p: [0, 0.04, 0], seg: 8 });
        strut(m, [0, 0.06, 0], [0, 0.2, 0.03], 0.035, DSTEEL);
        m.box(0.66, 0.2, 0.04, { ...TH2, p: [0, 0.2, 0.04], r3: [-0.25, 0, 0] });
        m.box(0.6, 0.03, 0.01, { ...SEA, e: 1.8, bevel: 0, p: [0, 0.206, 0.065], r3: [-0.25, 0, 0] });
        m.box(0.68, 0.025, 0.05, { ...TRED, bevel: 0, p: [0, 0.305, 0.013], r3: [-0.25, 0, 0] });
        m.box(0.46, 0.12, 0.03, { ...TH, p: [0, 0.17, -0.06], r3: [0.2, 0, 0] });
      }),
      mat
    )
  );
  // forward artillery turret, twin barrels raised for indirect fire
  const turret = new THREE.Group();
  turret.position.set(0, H.top(TZ) + 0.02, TZ);
  body.add(turret);
  turret.add(
    mesh(
      geo('tide-frigate-tur', (m) => {
        m.cyl(0.23, 0.25, 0.05, { ...DSTEEL, p: [0, 0.025, 0], seg: 16 });
        m.extrudeX([[-0.3, 0.03], [0.26, 0.03], [0.4, 0.15], [0.24, 0.31], [-0.28, 0.32]], 0.52, { ...TH2 });
        m.box(0.4, 0.015, 0.2, { ...TRED, bevel: 0, p: [0, 0.372, -0.1] });
        m.box(0.06, 0.03, 0.03, { ...SEA, bevel: 0, p: [0.16, 0.24, 0.36] });
        m.box(0.1, 0.06, 0.12, { ...DSTEEL, p: [-0.14, 0.39, -0.12] });
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.17, 0.26);
  pitch.rotation.x = -0.35;
  turret.add(pitch);
  const muzzles = [], recoil = [];
  for (const x of [-0.09, 0.09]) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    g.add(
      mesh(
        geo('tide-frigate-barrel', (m) => {
          m.box(0.08, 0.08, 0.1, { ...DSTEEL, p: [0, 0, 0.02] });
          m.cyl(0.03, 0.037, 0.78, { ...GUN, p: [0, 0, 0.45], r3: [PI / 2, 0, 0], seg: 10 });
          m.cyl(0.045, 0.045, 0.08, { ...DSTEEL, p: [0, 0, 0.86], r3: [PI / 2, 0, 0], seg: 10 });
        }),
        mat
      )
    );
    muzzles.push(node(g, 0, 0, 0.92));
    recoil.push(g);
  }
  return { root, body, turret, pitch, muzzles, recoil, wheels: [], dish, radius: 1.5, height: 2.2 };
}

// ---------------------------------------------------------------------------
// Tidebreaker battleship parts. Gun house: origin at the base ring centre, facing +Z; barrels pivot at (0, 0.27, 0.55).
function bbHouse(m) {
  m.cyl(0.52, 0.54, 0.08, { ...DSTEEL, p: [0, 0.04, 0], seg: 20 });
  m.extrudeX([[-0.6, 0.04], [0.42, 0.04], [0.68, 0.16], [0.5, 0.42], [-0.52, 0.45], [-0.66, 0.26]], 1.12, { ...TH2 });
  m.box(0.9, 0.03, 0.56, { ...TRED, bevel: 0, p: [0, 0.505, -0.12] });
  m.sym((s) => {
    m.cyl(0.07, 0.07, 0.22, { ...DSTEEL, p: [s * 0.62, 0.34, -0.32], r3: [0, 0, PI / 2], seg: 8 });
    m.cyl(0.05, 0.05, 0.02, { ...SEA, p: [s * 0.735, 0.34, -0.32], r3: [0, 0, PI / 2], seg: 8 });
    m.box(0.06, 0.035, 0.035, { ...SEA, bevel: 0, p: [s * 0.4, 0.36, 0.585] });
  });
  m.box(0.18, 0.09, 0.22, { ...DSTEEL, p: [0.26, 0.53, -0.3] });
  for (const x of [-0.26, 0, 0.26]) m.box(0.15, 0.22, 0.02, { ...BLACK, bevel: 0, p: [x, 0.305, 0.653], r3: [-0.61, 0, 0] });
}
/** One main-battery barrel at x, elevation e (negative = raised) about the pivot (py, pz). */
function bbBarrel(m, x, e, py = 0, pz = 0) {
  const P = (zl) => [x, py - Math.sin(e) * zl, pz + Math.cos(e) * zl];
  m.box(0.14, 0.16, 0.16, { c: 0x6d6658, m: 0.05, ro: 0.85, p: P(0.04), r3: [e, 0, 0] });
  m.cyl(0.05, 0.068, 1.5, { ...GUN, p: P(0.85), r3: [PI / 2 + e, 0, 0], seg: 12 });
  m.torus(0.062, 0.012, { ...TRED, p: P(1.2), r3: [e, 0, 0], seg: 12, segT: 4 });
  m.cyl(0.074, 0.074, 0.14, { ...DSTEEL, p: P(1.6), r3: [PI / 2 + e, 0, 0], seg: 12 });
  m.cyl(0.038, 0.038, 0.012, { ...BLACK, p: P(1.675), r3: [PI / 2 + e, 0, 0], seg: 10 });
}
function bbSecondary(m) {
  m.cyl(0.16, 0.17, 0.05, { ...DSTEEL, p: [0, 0.025, 0], seg: 12 });
  m.extrudeX([[-0.17, 0.03], [0.12, 0.03], [0.2, 0.1], [0.12, 0.18], [-0.15, 0.19]], 0.26, { ...TH2, bevel: 0.02 });
  m.box(0.2, 0.012, 0.12, { ...TRED, bevel: 0, p: [0, 0.215, -0.04] });
  m.sym((s) => m.cyl(0.018, 0.024, 0.4, { ...GUN, p: [s * 0.055, 0.13, 0.36], r3: [PI / 2 - 0.08, 0, 0], seg: 6 }));
}
function bbFlak(m) {
  m.box(0.14, 0.06, 0.14, { ...GUN, p: [0, 0.03, 0] });
  m.box(0.08, 0.08, 0.1, { ...DSTEEL, p: [0, 0.1, 0] });
  m.sym((s) => m.cyl(0.01, 0.01, 0.24, { ...BLACK, p: [s * 0.025, 0.16, 0.08], r3: [PI / 2 - 0.6, 0, 0], seg: 4 }));
}

function tidebreaker(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const H = hullShape(
    [
      { z: -3.3, b: 0.6, f: 0.05, t: 0.64, k: -0.42 },
      { z: -2.75, b: 0.78, f: 0.06, t: 0.62, k: -0.58 },
      { z: -1.5, b: 0.87, f: 0.06, t: 0.6, k: -0.64 },
      { z: 0.6, b: 0.89, f: 0.07, t: 0.62, k: -0.65 },
      { z: 1.75, b: 0.78, f: 0.1, t: 0.69, k: -0.6 },
      { z: 2.6, b: 0.48, f: 0.14, t: 0.79, k: -0.46, r: 0.08 },
      { z: 3.1, b: 0.16, f: 0.1, t: 0.88, k: -0.26, r: 0.25 },
      { z: 3.33, b: 0, f: 0, t: 0.93, k: -0.06, r: 0.45 },
    ],
    { band: 0.09, camber: 0.03 }
  );
  const TZ = 2.0, FUN = [-0.8, -1.4], FR = -0.12, FD = [0, Math.cos(FR), Math.sin(FR)];
  const funC = (z, u) => [0, 1.08 + (0.5 + u) * FD[1], z + (0.5 + u) * FD[2]]; // point u along the funnel axis from its middle
  body.add(
    mesh(
      geo('tide-tidebreaker', (m) => {
        H.draw(m);
        sheerLine(m, H, -3.25, 3.2, 18, 0.04, 0.045);
        // armoured ram, bone cutwater
        m.cone(0.2, 0.75, { ...TH2, p: [0, 0.0, 3.52], r3: [PI / 2, 0, 0], s: [0.6, 1, 0.7], seg: 8 });
        strut(m, [0, 0.13, 3.18], [0, 0.015, 3.86], 0.03, TRED, 0.03);
        strut(m, [0, -0.02, 3.32], [0, 0.94, 3.75], 0.05, TBONE, 0.05);
        // shark-mouth nose art, anchors, chains, windlasses
        m.sym((s) => {
          for (let i = 0; i < 7; i++) {
            const z = 2.4 + i * 0.1, h = 0.05 + 0.27 * (i / 6);
            onHull(m, H, s, z, 0.33, 0.105, h, TRED, 0, 0.014);
            if (i > 0)
              for (const dz of [-0.025, 0.025]) {
                m.cone(0.024, 0.07, { ...TBONE, p: [s * (H.w(z + dz, 0.33 + h / 2) + 0.014), 0.33 + h / 2 - 0.035, z + dz], r3: [PI, 0, 0], s: [0.25, 1, 1], seg: 4 });
                m.cone(0.024, 0.07, { ...TBONE, p: [s * (H.w(z + dz, 0.33 - h / 2) + 0.014), 0.33 - h / 2 + 0.035, z + dz], s: [0.25, 1, 1], seg: 4 });
              }
          }
          onHull(m, H, s, 2.88, 0.6, 0.12, 0.13, BLACK, 0, 0.03);
          onHull(m, H, s, 2.88, 0.42, 0.06, 0.28, TH2, 0, 0.03);
          m.cyl(0.06, 0.06, 0.12, { ...DSTEEL, p: [s * 0.18, H.top(2.7) + 0.04, 2.7], r3: [0, 0, PI / 2], seg: 8 });
          m.box(0.04, 0.012, 0.36, { ...BLACK, bevel: 0, p: [s * 0.32, H.top(2.82) + 0.004, 2.84], r3: [0, s * 0.5, 0] });
          // armour belt, scuttles (a few lit), funnel steam pipes
          for (let z = -2.3; z <= 1.5; z += 0.38) onHull(m, H, s, z, 0.19, 0.39, 0.15, TH2, 0, 0.02);
          for (let i = 0; i < 17; i++) onHull(m, H, s, -2.85 + i * 0.32, 0.45, 0.04, 0.04, i % 4 === 1 ? { ...SEA, e: 1.3 } : BLACK, 0, 0.008);
          for (const z of FUN) rod(m, [s * 0.18, 1.08, z - 0.28], [s * 0.18, 2.1, z - 0.4], 0.02, GUN);
        });
        // crimson deck bands, jackstaff + Legion pennant, stern flag
        for (const z of [2.62, 2.75, -2.95, -3.08]) m.box(z > 0 ? 1.15 : 1.25, 0.008, 0.07, { ...TRED, bevel: 0, p: [0, H.top(z) + 0.002, z] });
        m.cyl(0.012, 0.012, 0.42, { ...DSTEEL, p: [0, 1.12, 3.66], seg: 4 });
        m.box(0.006, 0.12, 0.2, { ...TRED, bevel: 0, p: [0, 1.27, 3.56] });
        m.box(0.05, 0.035, 0.035, { ...SEA, bevel: 0, p: [0, 0.97, 3.7] });
        m.cyl(0.012, 0.012, 0.5, { ...DSTEEL, p: [0, 0.92, -3.25], seg: 4 });
        m.box(0.006, 0.16, 0.28, { ...TRED, bevel: 0, p: [0, 1.08, -3.39] });
        m.box(0.08, 0.035, 0.03, { ...SEA, bevel: 0, p: [0, 0.6, -3.34] });
        // main battery: barbette A (rig turret sits on it), superfiring B, aft C
        m.cyl(0.5, 0.52, 0.2, { ...TH2, p: [0, 0.76, TZ], seg: 20 });
        m.cyl(0.46, 0.5, 0.58, { ...TH2, p: [0, 0.93, 1.0], seg: 20 });
        m.cyl(0.465, 0.47, 0.06, { ...TRED, p: [0, 1.12, 1.0], seg: 20 });
        const B = framed(m, 0, 1.22, 1.0, 0);
        bbHouse(B);
        for (const x of [-0.26, 0, 0.26]) bbBarrel(B, x, -0.06, 0.27, 0.55);
        m.cyl(0.5, 0.52, 0.2, { ...TH2, p: [0, 0.75, -2.45], seg: 20 });
        const Cc = framed(m, 0, 0.85, -2.45, PI);
        bbHouse(Cc);
        for (const x of [-0.26, 0, 0.26]) bbBarrel(Cc, x, -0.04, 0.27, 0.55);
        // secondary batteries + flak along the flanks
        for (const s of [-1, 1]) {
          for (const z of [0.05, -0.75, -1.45]) bbSecondary(framed(m, s * 0.74, 0.6, z, s * PI / 2));
          for (const z of [-0.45, -1.05, -1.62]) bbFlak(framed(m, s * 0.42, 1.09, z, s * 0.6));
        }
        // pagoda superstructure
        m.extrudeX([[-1.75, 0], [0.26, 0], [0.32, 0.42], [-1.7, 0.44]], 1.1, { ...TH2, p: [0, 0.6, 0] });
        m.extrudeX([[-0.36, 0], [0.22, 0], [0.28, 0.4], [-0.34, 0.42]], 0.96, { ...TH2, p: [0, 1.03, 0] });
        m.extrudeX([[-0.28, 0], [0.22, 0], [0.28, 0.5], [-0.26, 0.52]], 0.74, { ...TH2, p: [0, 1.44, 0] });
        m.box(0.7, 0.06, 0.012, { ...SEAGLASS, bevel: 0, p: [0, 1.86, 0.335], r3: [0.12, 0, 0] });
        m.box(1.0, 0.22, 0.42, { ...TH2, p: [0, 2.09, 0.08] });
        m.box(0.96, 0.065, 0.012, { ...SEAGLASS, bevel: 0, p: [0, 2.11, 0.292] });
        m.box(1.04, 0.025, 0.46, { ...TH, p: [0, 2.212, 0.08] });
        m.box(1.045, 0.01, 0.08, { ...TRED, bevel: 0, p: [0, 2.228, 0.22] });
        m.box(1.5, 0.03, 0.16, { ...TH2, p: [0, 2.0, 0.2] });
        m.box(0.9, 0.012, 0.3, { ...TRED, bevel: 0, p: [0, 1.112, -1.4] });
        m.sym((s) => {
          m.box(0.012, 0.05, 1.9, { ...TRED, bevel: 0, p: [s * 0.556, 0.96, -0.72] });
          for (let i = 0; i < 8; i++) m.box(0.01, 0.035, 0.05, { ...(i % 3 ? BLACK : { ...SEA, e: 1.4 }), bevel: 0, p: [s * 0.556, 0.8, -1.55 + i * 0.24] });
          m.box(0.012, 0.06, 0.5, { ...SEAGLASS, bevel: 0, p: [s * 0.372, 1.86, 0.0] });
          m.box(0.012, 0.065, 0.34, { ...SEAGLASS, bevel: 0, p: [s * 0.502, 2.11, 0.08] });
          m.box(0.04, 0.035, 0.04, { ...SEA, bevel: 0, p: [s * 0.75, 2.03, 0.2] });
          m.box(0.012, 0.05, 0.6, { ...TRED, bevel: 0, p: [s * 0.482, 1.36, -0.06] });
          m.box(0.012, 0.05, 0.52, { ...TRED, bevel: 0, p: [s * 0.372, 1.7, -0.02] });
        });
        // fire-control top, rangefinder, tripod mast with radar and Legion banner
        m.cyl(0.16, 0.19, 0.14, { ...DSTEEL, p: [0, 2.29, 0.0], seg: 12 });
        m.cyl(0.05, 0.05, 1.24, { ...GUN, p: [0, 2.39, 0.0], r3: [0, 0, PI / 2], seg: 8 });
        m.sym((s) => m.cyl(0.055, 0.055, 0.02, { ...SEA, p: [s * 0.62, 2.39, 0.0], r3: [0, 0, PI / 2], seg: 8 }));
        m.box(0.3, 0.12, 0.22, { ...TH2, p: [0, 2.46, -0.03] });
        m.cyl(0.03, 0.04, 0.95, { ...DSTEEL, p: [0, 2.9, -0.12], seg: 6 });
        m.sym((s) => rod(m, [s * 0.32, 2.21, -0.2], [0, 2.95, -0.12], 0.022, DSTEEL));
        m.box(0.9, 0.025, 0.025, { ...DSTEEL, bevel: 0, p: [0, 3.0, -0.12] });
        m.sym((s) => m.box(0.03, 0.03, 0.03, { ...SEA, bevel: 0, p: [s * 0.45, 3.02, -0.12] }));
        m.box(0.34, 0.07, 0.05, { ...TH2, p: [0, 3.12, -0.12] });
        m.sphere(0.035, { ...SEA, p: [0, 3.37, -0.12], seg: 8, segV: 6 });
        m.box(0.006, 0.12, 0.2, { ...TRED, bevel: 0, p: [0, 3.26, -0.24] });
        // raked funnels with sickly furnace glow
        for (const z of FUN) {
          const sc = [0.85, 1, 1.25];
          m.cyl(0.27, 0.3, 1.0, { ...TH, p: funC(z, 0), s: sc, r3: [FR, 0, 0], seg: 14 });
          m.cyl(0.277, 0.28, 0.1, { ...TRED, p: funC(z, 0.3), s: sc, r3: [FR, 0, 0], seg: 14 });
          m.cyl(0.285, 0.275, 0.07, { ...BLACK, p: funC(z, 0.47), s: sc, r3: [FR, 0, 0], seg: 14 });
          m.cyl(0.22, 0.22, 0.02, { ...SEA, e: 1.3, p: funC(z, 0.5), s: sc, r3: [FR, 0, 0], seg: 12 });
          for (const dz of [-0.1, 0.1]) m.box(0.44, 0.025, 0.03, { ...BLACK, bevel: 0, p: funC(z, 0.515).map((v, k) => v + (k === 2 ? dz : 0)), r3: [FR, 0, 0] });
        }
        // stern crane
        m.cyl(0.07, 0.09, 0.2, { ...DSTEEL, p: [0.45, H.top(-3.05) + 0.08, -3.05], seg: 8 });
        strut(m, [0.45, H.top(-3.05) + 0.16, -3.05], [0.25, 1.35, -2.8], 0.05, TH2);
        rod(m, [0.25, 1.35, -2.8], [0.25, 0.95, -2.8], 0.006, BLACK);
        // barnacles + corrosion along the waterline, rust streaks
        const r = rng(313);
        for (let i = 0; i < 16; i++) {
          const s = r() < 0.5 ? -1 : 1, z = i < 8 ? 2.0 + r() * 1.0 : -3.2 + r() * 0.9, y = 0.05 + r() * 0.12;
          m.ico(0.025 + r() * 0.03, { ...(i % 3 ? TEAL : TBONE), p: [s * (H.w(z, y) + 0.01), y, z] });
        }
        rustStreaks(m, H, 34, -3.1, 3.0, 0.6, 77, 0.32);
      }),
      mat
    )
  );
  // funnel-top emitters (Object3D) for smoke
  const stacks = FUN.map((z) => node(body, ...funC(z, 0.6)));
  // main forward turret: triple barrels
  const turret = new THREE.Group();
  turret.position.set(0, 0.86, TZ);
  body.add(turret);
  turret.add(mesh(geo('tide-bb-house', bbHouse), mat));
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.27, 0.55);
  pitch.rotation.x = -0.05;
  turret.add(pitch);
  const muzzles = [], recoil = [];
  for (const x of [-0.26, 0, 0.26]) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    g.add(mesh(geo('tide-bb-barrel', (m) => bbBarrel(m, 0, 0)), mat));
    muzzles.push(node(g, 0, 0, 1.72));
    recoil.push(g);
  }
  return { root, body, turret, pitch, muzzles, recoil, wheels: [], stacks, radius: 3.0, height: 3.4 };
}

// ---------------------------------------------------------------------------
const BIG_SKIRT = [[0.14, 0.0], [0.36, 0.14], [0.44, 0.33], [0.34, 0.52], [0.1, 0.62], [-0.3, 0.6], [-0.38, 0.25], [-0.16, 0.0]];
function maelstrom(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const FANS = [[1.22, 1.45], [-1.22, 1.45], [1.22, -1.45], [-1.22, -1.45]];
  const DY = 0.98, MAST = [0, 1.97, -0.42];
  body.add(
    mesh(
      geo('tide-maelstrom', (m) => {
        // air cushion: inflated bag, segmented fingers, crimson rim
        const LS = roundRect(2.02, 2.32, 0.97, 6), LP = roundRect(2.0, 2.3, 0.95, 6);
        tubeLoop(m, LS, BIG_SKIRT, RUBBER);
        for (const [x, z, a] of alongLoop(LS, 0.24)) m.box(0.21, 0.22, 0.05, { ...RUBBER, c: 0x101011, bevel: 0, p: [x + Math.cos(a) * 0.3, 0.11, z - Math.sin(a) * 0.3], r3: [0, a + PI / 2, 0] });
        tubeLoop(m, LS, circ(0.045, 0.24, 0.55), TRED);
        // platform hull + deck
        m.extrudeY(LP, 0.32, { ...TH, p: [0, 0.55, 0] });
        tubeLoop(m, LP, [[0.035, 0.62], [0.065, 0.63], [0.065, 0.76], [0.035, 0.77]], TRED);
        m.extrudeY(roundRect(1.92, 2.22, 0.88, 6), 0.03, { ...TDECK, bevel: 0.01, p: [0, 0.86, 0] });
        for (const [x, z] of alongLoop(roundRect(1.9, 2.2, 0.86, 6), 0.95)) m.box(0.05, 0.03, 0.05, { ...SEA, bevel: 0, p: [x, 0.9, z] });
        // bow: bone ram spikes, armoured wedge, painted chevrons
        for (const x of [-0.6, -0.3, 0, 0.3, 0.6]) m.cone(0.07, 0.4, { ...TBONE, p: [x, 0.72, 2.5], r3: [PI / 2, 0, 0], seg: 5 });
        m.extrudeX([[1.85, 0], [2.32, 0], [2.02, 0.2], [1.85, 0.2]], 1.6, { ...TH2, p: [0, 0.86, 0] });
        m.box(1.62, 0.02, 0.1, { ...TRED, bevel: 0, p: [0, 1.115, 1.92] });
        for (const dz of [0, -0.45]) m.extrudeY([[0, 1.62 + dz], [0.42, 1.24 + dz], [0.42, 1.1 + dz], [0, 1.48 + dz], [-0.42, 1.1 + dz], [-0.42, 1.24 + dz]], 0.012, { ...TRED, bevel: 0, p: [0, 0.89, 0] });
        // four lift-fan ducts (fans are the rig rotors) over a sickly glow
        for (const [x, z] of FANS) {
          m.lathe([[0.58, -0.13], [0.67, -0.15], [0.71, 0.0], [0.68, 0.13], [0.59, 0.11], [0.58, -0.13]], { ...TH2, p: [x, DY, z], seg: 24 });
          m.torus(0.69, 0.03, { ...TRED, p: [x, DY + 0.12, z], r3: [PI / 2, 0, 0], seg: 24, segT: 4 });
          m.cyl(0.57, 0.57, 0.02, { ...SEA, c: 0x1f9c78, e: 0.7, p: [x, 0.9, z], seg: 20 });
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * PI * 2 + 0.5;
            strut(m, [x, 0.93, z], [x + Math.cos(a) * 0.6, 0.93, z + Math.sin(a) * 0.6], 0.05, DSTEEL);
          }
          m.cyl(0.08, 0.1, 0.08, { ...GUN, p: [x, 0.94, z], seg: 10 });
          m.box(0.06, 0.04, 0.06, { ...SEA, bevel: 0, p: [x + Math.sign(x) * 0.74, DY + 0.06, z] });
        }
        // central fortress: armoured block, rear bridge, mast base
        m.extrudeX([[-0.74, 0], [0.56, 0], [0.74, 0.26], [0.56, 0.6], [-0.68, 0.62], [-0.78, 0.3]], 2.1, { ...TH2, p: [0, 0.88, 0] });
        m.extrudeX([[-0.72, 0], [-0.14, 0], [-0.08, 0.3], [-0.66, 0.32]], 1.3, { ...TH2, p: [0, 1.49, 0] });
        m.box(1.1, 0.07, 0.014, { ...SEAGLASS, bevel: 0, p: [0, 1.68, -0.04], r3: [0.197, 0, 0] });
        m.box(1.32, 0.02, 0.64, { ...TH, p: [0, 1.87, -0.4] });
        m.cyl(0.26, 0.3, 0.12, { ...DSTEEL, p: [0, 1.92, MAST[2]], seg: 14 });
        m.torus(0.27, 0.025, { ...TRED, p: [0, 1.97, MAST[2]], r3: [PI / 2, 0, 0], seg: 18, segT: 4 });
        m.sym((s) => {
          m.box(0.02, 0.12, 1.3, { ...TRED, bevel: 0, p: [s * 1.055, 1.2, -0.05] });
          for (let i = 0; i < 4; i++) m.box(0.02, 0.04, 0.14, { ...(i % 2 ? BLACK : { ...SEA, e: 1.6 }), bevel: 0, p: [s * 1.055, 1.04, -0.55 + i * 0.34] });
          m.box(0.012, 0.06, 0.4, { ...SEAGLASS, bevel: 0, p: [s * 0.652, 1.68, -0.42] });
          m.box(0.06, 0.04, 0.04, { ...SEA, bevel: 0, p: [s * 0.95, 1.4, 0.68] });
          for (let i = 0; i < 3; i++) m.box(0.16, 0.04, 0.02, { ...BLACK, bevel: 0, p: [s * (0.3 + i * 0.22), 1.1, 0.79], r3: [-0.6, 0, 0] });
          m.cyl(0.01, 0.01, 0.5, { ...BLACK, p: [s * 0.55, 2.07, -0.66], seg: 4 });
          // rear rudders
          m.extrudeX([[-2.32, 0], [-1.85, 0], [-1.95, 0.75], [-2.3, 0.8]], 0.06, { ...TH2, bevel: 0.015, p: [s * 0.36, 0.88, 0] });
          m.box(0.065, 0.1, 0.36, { ...TRED, bevel: 0, p: [s * 0.36, 1.62, -2.13] });
        });
        // Legion emblem on the glacis, rear exhaust grilles
        m.cyl(0.17, 0.17, 0.012, { ...TRED, p: [0, 1.285, 0.72], r3: [1.08, 0, 0], seg: 16 });
        m.cyl(0.08, 0.08, 0.016, { ...TBONE, p: [0, 1.287, 0.722], r3: [1.08, 0, 0], seg: 10 });
        for (const dz of [-0.12, 0.12]) m.box(0.6, 0.02, 0.16, { ...BLACK, bevel: 0, p: [0, 0.895, -1.95 + dz] });
        m.box(0.5, 0.012, 0.04, { ...SEA, e: 1.6, bevel: 0, p: [0, 0.9, -1.95] });
      }),
      mat
    )
  );
  const rotors = FANS.map(([x, z]) => {
    const g = new THREE.Group();
    g.position.set(x, DY + 0.01, z);
    body.add(g);
    g.add(
      mesh(
        geo('tide-maelstrom-fan', (m) => {
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * PI * 2;
            m.box(0.48, 0.02, 0.14, { ...DSTEEL, p: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3], r3: [0.38, a, 0], order: 'YXZ', bevel: 0 });
          }
          m.cyl(0.11, 0.11, 0.08, { ...GUN, seg: 12 });
          m.cone(0.08, 0.1, { ...TRED, p: [0, 0.08, 0], seg: 10 });
        }),
        mat,
        false
      )
    );
    return g;
  });
  // shield-emitter mast (game spins this Group)
  const rings = new THREE.Group();
  rings.position.set(...MAST);
  body.add(rings);
  rings.add(
    mesh(
      geo('tide-maelstrom-mast', (m) => {
        m.cyl(0.07, 0.11, 0.8, { ...TH2, p: [0, 0.4, 0], seg: 8 });
        m.cyl(0.16, 0.18, 0.08, { ...DSTEEL, p: [0, 0.26, 0], seg: 10 });
        m.torus(0.48, 0.045, { ...DSTEEL, p: [0, 0.46, 0], r3: [PI / 2, 0, 0], seg: 28, segT: 5 });
        m.torus(0.44, 0.022, { ...SEA, e: 2.2, p: [0, 0.5, 0], r3: [PI / 2, 0, 0], seg: 28, segT: 4 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * PI * 2, dx = Math.sin(a), dz = Math.cos(a);
          strut(m, [0, 0.28, 0], [dx * 0.48, 0.46, dz * 0.48], 0.05, DSTEEL);
          rod(m, [dx * 0.48, 0.46, dz * 0.48], [dx * 0.55, 0.74, dz * 0.55], 0.04, TH2, 0.015);
          m.sphere(0.05, { ...SEA, e: 3, p: [dx * 0.55, 0.76, dz * 0.55], seg: 8, segV: 6 });
          m.box(0.08, 0.1, 0.03, { ...TRED, p: [dx * 0.49, 0.56, dz * 0.49], r3: [0, a, 0] });
        }
        m.torus(0.16, 0.02, { ...SEA, e: 2.4, p: [0, 0.7, 0], r3: [PI / 2, 0, 0], seg: 14, segT: 4 });
        m.sphere(0.09, { ...SEA, e: 3.2, p: [0, 0.8, 0], seg: 10, segV: 8 });
      }),
      mat,
      false
    )
  );
  // rocket battery turret on the fortress roof: two pods of four tubes
  const turret = new THREE.Group();
  turret.position.set(0, 1.54, 0.32);
  body.add(turret);
  turret.add(
    mesh(
      geo('tide-maelstrom-tur', (m) => {
        m.cyl(0.44, 0.48, 0.1, { ...DSTEEL, p: [0, 0.05, 0], seg: 16 });
        m.box(0.34, 0.26, 0.52, { ...TH2, p: [0, 0.2, -0.02] });
        m.box(0.3, 0.02, 0.3, { ...TRED, bevel: 0, p: [0, 0.335, -0.08] });
        m.box(0.1, 0.05, 0.04, { ...SEA, bevel: 0, p: [0, 0.28, 0.25] });
        m.cyl(0.06, 0.06, 0.42, { ...GUN, p: [0, 0.3, 0.02], r3: [0, 0, PI / 2], seg: 8 });
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.3, 0.02);
  pitch.rotation.x = -0.22;
  turret.add(pitch);
  pitch.add(
    mesh(
      geo('tide-maelstrom-pods', (m) => {
        m.sym((s) => {
          const x = s * 0.38;
          m.box(0.32, 0.34, 0.8, { ...TH2, p: [x, 0, 0.05] });
          m.box(0.33, 0.03, 0.6, { ...TRED, bevel: 0, p: [x, 0.175, -0.02] });
          m.box(0.02, 0.3, 0.62, { ...TH, p: [x + s * 0.17, 0, 0.05] });
          m.box(0.022, 0.03, 0.4, { ...SEA, e: 1.6, bevel: 0, p: [x + s * 0.182, 0.06, 0.05] });
          for (const dx of [-0.08, 0.08])
            for (const dy of [-0.08, 0.08]) {
              m.cyl(0.062, 0.062, 0.03, { ...BLACK, p: [x + dx, dy, 0.452], r3: [PI / 2, 0, 0], seg: 10 });
              m.cone(0.045, 0.1, { ...TRED, p: [x + dx, dy, 0.47], r3: [PI / 2, 0, 0], seg: 8 });
            }
        });
      }),
      mat
    )
  );
  const muzzles = [];
  for (const s of [-1, 1]) for (const dx of [-0.08, 0.08]) muzzles.push(node(pitch, s * 0.38 + dx, 0, 0.55));
  return { root, body, turret, pitch, muzzles, recoil: [], wheels: [], rotors, rings, radius: 2.6, height: 2.8 };
}

// ---------------------------------------------------------------------------
function leviathan(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const S = subShape([[0, -4.35], [0.24, -4.22], [0.48, -3.8], [0.72, -3.1], [0.95, -2.2], [1.12, -1.0], [1.2, 0.2], [1.22, 1.4], [1.2, 2.4], [1.16, 3.2], [1.05, 3.72], [0.84, 4.1], [0.52, 4.34], [0, 4.42]], -0.42, 1.2, 0.9);
  const SILOS = [];
  for (const z of [-0.65, -1.25, -1.85, -2.45]) for (const x of [-0.27, 0.27]) SILOS.push([x, z, z === -0.65 || z === -1.85]);
  const CZ = -3.3, CY = 0.47;
  body.add(
    mesh(
      geo('tide-leviathan', (m) => {
        S.draw(m, { seg: 40, lo: -0.07, hi: 0.07 });
        // armour bands over the back
        for (const [z0, z1, o, d] of [[-3.6, -2.95, TH2, 0.035], [-2.2, -0.5, TH2, 0.03], [2.6, 3.55, TH2, 0.035], [-2.95, -2.82, TRED, 0.05], [-0.5, -0.38, TRED, 0.05], [2.48, 2.6, TRED, 0.05], [3.55, 3.66, TRED, 0.05]])
          S.shell(m, z0, z1, d, { ...o, seg: 40 }, PI - 1.25, PI + 1.25, 3);
        // turtleback silo casing
        m.extrudeX([[-2.85, 0.1], [-0.25, 0.4], [-0.1, 0.6], [-0.3, 0.87], [-2.7, 0.87], [-2.95, 0.58]], 1.15, { ...TH2, bevel: 0.05 });
        m.box(1.0, 0.012, 2.4, { ...TDECK, bevel: 0, p: [0, 0.925, -1.52] });
        m.sym((s) => {
          m.box(0.012, 0.06, 2.3, { ...TRED, bevel: 0, p: [s * 0.578, 0.84, -1.52] });
          for (const z of [-0.35, -2.75]) m.box(0.04, 0.03, 0.04, { ...SEA, bevel: 0, p: [s * 0.55, 0.94, z] });
          for (const z of [-0.9, -1.6, -2.2]) m.box(0.008, 0.22, 0.03, { ...RUST, bevel: 0, p: [s * 0.579, 0.7, z] });
        });
        for (const [x, z, open] of SILOS) {
          const s = Math.sign(x);
          m.box(0.42, 0.04, 0.42, { ...DSTEEL, bevel: 0.01, p: [x, 0.94, z] });
          if (open) {
            m.cyl(0.15, 0.15, 0.012, { ...BLACK, p: [x, 0.962, z], seg: 14 });
            m.torus(0.155, 0.012, { ...SEA, e: 2, p: [x, 0.965, z], r3: [PI / 2, 0, 0], seg: 16, segT: 3 });
            m.cyl(0.1, 0.1, 0.08, { ...TBONE, p: [x, 0.99, z], seg: 10 });
            m.cone(0.1, 0.2, { ...TRED, p: [x, 1.13, z], seg: 10 });
            const b = 1.9, hx = x + s * 0.21;
            m.box(0.34, 0.03, 0.34, { ...TH, bevel: 0.01, p: [hx - s * Math.cos(b) * 0.17, 0.96 + Math.sin(b) * 0.17, z], r3: [0, 0, Math.atan2(Math.sin(b), -s * Math.cos(b))] });
          } else {
            m.cyl(0.17, 0.17, 0.04, { ...TH, p: [x, 0.97, z], seg: 14 });
            m.box(0.3, 0.01, 0.05, { ...TRED, bevel: 0, p: [x, 0.993, z] });
          }
        }
        // the sail: a giant teardrop tower ringed in crimson, crowned by a swept fin
        const TEAR = [[0, 2.55], [0.28, 2.3], [0.38, 1.8], [0.36, 1.0], [0.22, 0.45], [0, 0.3], [-0.22, 0.45], [-0.36, 1.0], [-0.38, 1.8], [-0.28, 2.3]].map(([x, z]) => [x * 1.2, (z - 1.45) * 1.12 + 1.45]);
        m.extrudeY(TEAR, 1.2, { ...TH2, p: [0, 0.45, 0] });
        m.extrudeY(TEAR.map(([x, z]) => [x * 1.1, (z - 1.45) * 1.04 + 1.45]), 0.1, { ...TRED, bevel: 0.01, p: [0, 1.55, 0] });
        m.extrudeY(TEAR.map(([x, z]) => [x * 0.92, (z - 1.45) * 0.96 + 1.45]), 0.06, { ...TH, bevel: 0.02, p: [0, 1.64, 0] });
        m.extrudeX([[0.55, 1.62], [2.4, 1.62], [2.25, 1.9], [1.95, 2.05], [1.1, 2.05], [0.62, 1.84]], 0.56, { ...TH2, bevel: 0.06 });
        m.box(0.012, 0.06, 1.2, { ...TRED, bevel: 0, p: [0.283, 1.98, 1.5] });
        m.box(0.012, 0.06, 1.2, { ...TRED, bevel: 0, p: [-0.283, 1.98, 1.5] });
        m.sym((s) => {
          // Legion sigil, lit bridge ports, rust, diving planes
          m.cyl(0.24, 0.24, 0.012, { ...TRED, p: [s * 0.488, 1.05, 1.4], r3: [0, 0, PI / 2], seg: 18 });
          m.torus(0.24, 0.022, { ...TBONE, p: [s * 0.49, 1.05, 1.4], r3: [0, PI / 2, 0], seg: 18, segT: 4 });
          m.box(0.012, 0.05, 0.22, { ...BLACK, bevel: 0, p: [s * 0.496, 1.08, 1.335], r3: [0.6, 0, 0] });
          m.box(0.012, 0.05, 0.22, { ...BLACK, bevel: 0, p: [s * 0.496, 1.08, 1.465], r3: [-0.6, 0, 0] });
          for (const z of [1.6, 1.78, 1.96, 2.14]) m.box(0.012, 0.05, 0.1, { ...SEA, e: 1.5, bevel: 0, p: [s * 0.283, 1.84, z] });
          for (const [z, x, h] of [[1.1, 0.477, 0.4], [1.8, 0.497, 0.45], [2.1, 0.447, 0.3]]) m.box(0.008, h, 0.03, { ...RUST, bevel: 0, p: [s * x, 1.52 - h / 2, z] });
          m.extrudeY([[s * 0.48, 1.93], [s * 1.25, 1.82], [s * 1.25, 1.62], [s * 0.48, 1.58]], 0.05, { ...TH2, bevel: 0.015, p: [0, 1.25, 0] });
          m.box(0.07, 0.056, 0.22, { ...TRED, bevel: 0, p: [s * 1.23, 1.275, 1.72] });
        });
        m.cyl(0.04, 0.05, 0.28, { ...DSTEEL, p: [0, 2.24, 1.55], seg: 8 });
        m.cyl(0.03, 0.035, 0.22, { ...DSTEEL, p: [0.13, 2.2, 1.25], seg: 8 });
        m.box(0.22, 0.06, 0.05, { ...TH2, p: [0.13, 2.32, 1.25] });
        m.sphere(0.035, { ...SEA, p: [0, 2.4, 1.55], seg: 8, segV: 6 });
        m.cyl(0.008, 0.008, 0.28, { ...BLACK, p: [-0.12, 2.24, 1.1], seg: 4 });
        // head: bone crest spines, glowing eyes, toothed maw, tusk
        for (const z of [2.85, 3.2, 3.55]) m.cone(0.07, 0.3, { ...TBONE, p: [0, S.top(z) + 0.1, z], r3: [-0.5, 0, 0], seg: 5 });
        m.sym((s) => {
          const ze = 3.55, ye = 0.25, xe = S.w(ze, ye);
          m.sphere(0.24, { ...TH2, p: [s * (xe - 0.06), ye, ze], s: [0.6, 0.9, 1.2], seg: 12, segV: 8 });
          m.sphere(0.16, { ...SEA, e: 3.2, p: [s * xe, ye, ze], seg: 12, segV: 8 });
          m.box(0.02, 0.2, 0.035, { ...BLACK, bevel: 0, p: [s * (xe + 0.152), ye, ze] });
          onHull(m, S, s, ze - 0.02, ye + 0.22, 0.5, 0.08, TRED, -0.12, 0.06);
          for (const [dz, dy, r] of [[-0.32, 0.1, 0.06], [-0.55, 0.16, 0.045], [0.25, -0.02, 0.05]]) m.sphere(r, { ...SEA, e: 2.8, p: [s * S.w(ze + dz, ye + dy), ye + dy, ze + dz], seg: 8, segV: 6 });
          for (let z = 3.45; z <= 4.3; z += 0.09) {
            if (S.w(z, 0.16) < 0.05) continue;
            onHull(m, S, s, z, 0.12, 0.095, 0.15, BLACK, 0, 0.01);
            onHull(m, S, s, z, 0.07, 0.095, 0.02, { ...SEA, e: 1.8 }, 0, 0.014);
            m.cone(0.04, 0.14, { ...TBONE, p: [s * (S.w(z, 0.13) + 0.014), 0.13, z], r3: [PI, 0, 0], seg: 4 });
          }
        });
        m.cone(0.1, 0.85, { ...TBONE, p: [0, 0.13, 4.6], r3: [PI / 2 - 0.1, 0, 0], seg: 8 });
        for (const [u, r] of [[0.2, 0.085], [0.42, 0.065], [0.62, 0.045]]) m.torus(r, 0.012, { c: 0x7d7462, m: 0.05, ro: 0.7, p: [0, 0.13 + (u - 0.5) * 0.085, 4.6 + (u - 0.5) * 0.85], r3: [-0.1, 0, 0], seg: 10, segT: 3 });
        // reactor vent housing (the core spins inside it)
        m.cyl(0.5, 0.58, 0.5, { ...TH2, p: [0, 0.2, CZ], seg: 20 });
        m.torus(0.5, 0.04, { ...TRED, p: [0, 0.45, CZ], r3: [PI / 2, 0, 0], seg: 24, segT: 4 });
        m.cyl(0.46, 0.46, 0.01, { ...BLACK, p: [0, 0.452, CZ], seg: 20 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * PI * 2 + PI / 8;
          m.box(0.07, 0.12, 0.02, { ...SEA, e: 1.6, bevel: 0, p: [Math.sin(a) * 0.545, 0.25, CZ + Math.cos(a) * 0.545], r3: [0, a, 0] });
        }
        // tail flukes + upper rudder
        m.extrudeY([[0, -3.9], [0.7, -4.2], [1.5, -4.45], [1.72, -4.72], [1.2, -4.7], [0.55, -4.55], [0, -4.66], [-0.55, -4.55], [-1.2, -4.7], [-1.72, -4.72], [-1.5, -4.45], [-0.7, -4.2]], 0.09, { ...TH2, bevel: 0.02, p: [0, -0.02, 0] });
        m.sym((s) => m.extrudeY([[s * 1.5, -4.45], [s * 1.72, -4.72], [s * 1.45, -4.715], [s * 1.32, -4.52]], 0.1, { ...TRED, bevel: 0.01, p: [0, -0.025, 0] }));
        m.extrudeX([[-4.3, 0.0], [-3.75, 0.0], [-3.95, 0.5], [-4.1, 0.95], [-4.42, 1.0], [-4.38, 0.4]], 0.1, { ...TH2, bevel: 0.02 });
        m.box(0.105, 0.06, 0.3, { ...TRED, bevel: 0, p: [0, 0.93, -4.26] });
        m.box(0.03, 0.03, 0.03, { ...SEA, bevel: 0, p: [0, 1.0, -4.42] });
        // bioluminescent running lights, barnacles, rust
        m.sym((s) => {
          for (let z = -2.8; z <= 2.9; z += 0.62) m.sphere(0.03, { ...SEA, e: 2.2, p: [s * (S.w(z, 0.32) + 0.008), 0.32, z], seg: 6, segV: 4 });
        });
        const r = rng(99);
        for (let i = 0; i < 46; i++) {
          const s = r() < 0.5 ? -1 : 1, z = -3.6 + r() * 6.8, y = 0.03 + r() * 0.36;
          m.ico(0.03 + r() * 0.045, { ...(i % 3 ? TEAL : TBONE), p: [s * (S.w(z, y) + 0.005), y, z] });
        }
        rustStreaks(m, S, 22, -3.5, 3.3, 0.55, 101, 0.3);
      }),
      mat
    )
  );
  // glowing reactor vent (game slowly rotates it)
  const core = new THREE.Group();
  core.position.set(0, CY, CZ);
  body.add(core);
  core.add(
    mesh(
      geo('tide-leviathan-core', (m) => {
        m.cyl(0.44, 0.44, 0.02, { ...SEA, e: 2.2, p: [0, -0.005, 0], seg: 20 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * PI * 2;
          m.box(0.36, 0.03, 0.08, { ...DSTEEL, bevel: 0, p: [Math.cos(a) * 0.24, 0.04, -Math.sin(a) * 0.24], r3: [0.5, a, 0], order: 'YXZ' });
        }
        m.cyl(0.07, 0.09, 0.2, { ...GUN, p: [0, 0.08, 0], seg: 8 });
        m.sphere(0.08, { ...SEA, e: 3.2, p: [0, 0.2, 0], seg: 10, segV: 8 });
        m.torus(0.44, 0.025, { ...DSTEEL, p: [0, 0.02, 0], r3: [PI / 2, 0, 0], seg: 24, segT: 4 });
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * PI * 2;
          m.sphere(0.035, { ...SEA, e: 3, p: [Math.cos(a) * 0.44, 0.05, Math.sin(a) * 0.44], seg: 6, segV: 4 });
        }
      }),
      mat,
      false
    )
  );
  const muzzles = SILOS.filter((q) => q[2]).map(([x, z]) => node(body, x, 1.2, z));
  return { root, body, turret: null, muzzles, recoil: [], wheels: [], core, radius: 3.2, height: 2.4 };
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
  sapper,
  jammer,
  burrower,
  carrier,
  brood: (m) => brood(m, 1),
  broodling: (m) => brood(m, 0.55),
  colossus,
  dreadnought,
  matriarch,
  herald,
  // Tidebreak: the Black Tide navy
  skiff,
  gunboat,
  hovercraft,
  crab,
  submarine,
  barge,
  frigate,
  tidebreaker,
  maelstrom,
  leviathan,
};

export function buildUnitModel(type) {
  const mat = createModelMaterial({ panelScale: 0.3 });
  const rig = UNIT_BUILDERS[type](mat);
  rig.material = mat;
  return rig;
}
