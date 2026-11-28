// Support structures + HQ command center.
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
const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const oct = (s, c) => [[-s + c, -s], [s - c, -s], [s, -s + c], [s, s - c], [s - c, s], [-s + c, s], [-s, s - c], [-s, -s + c]];

function slab(m, w, d, h = 0.2) {
  m.extrudeY(oct(w / 2, Math.min(w, d) * 0.12), h, { c: PAL.concrete, m: 0.02, ro: 0.88, bevel: 0.04 });
  m.hazardStrip(w * 0.6, 0.06, 0.02, { p: [0, h * 0.5, d / 2 + 0.01], axis: 'x' });
}

// ---------------------------------------------------------------------------
/** Power plant (2x2 tiles = 4x4 units). Cooling tower + reactor hall. */
export function buildPowerPlant(tier, mat) {
  const root = new THREE.Group();
  root.add(
    mesh(
      geo('pp-' + tier, (m) => {
        slab(m, 3.8, 3.8);
        // reactor hall with sloped roof
        m.extrudeX([[-0.9, 0], [0.9, 0], [0.9, 0.9], [0.4, 1.25], [-0.9, 1.25]], 2.0, { p: [-0.7, 0.2, 0.75], c: PAL.tan, m: 0.25, ro: 0.65, bevel: 0.05 });
        m.box(2.04, 0.12, 1.2, { p: [-0.7, 1.48, 0.55], c: PAL.oliveDark, m: 0.5, ro: 0.5 });
        // glowing reactor windows
        for (let i = 0; i < 4; i++) m.box(0.28, 0.32, 0.04, { p: [-1.45 + i * 0.5, 0.65, 1.66], c: 0x9ff0ff, m: 0, ro: 0.2, e: 1.6 });
        m.box(1.9, 0.08, 0.06, { p: [-0.7, 0.95, 1.66], c: PAL.hazard, m: 0.4, ro: 0.5 });
        // door
        m.box(0.6, 0.6, 0.06, { p: [0.0, 0.5, 1.66], c: PAL.gunmetal, m: 0.7, ro: 0.45 });
        // cooling tower (hyperboloid)
        const prof = [];
        for (let i = 0; i <= 10; i++) {
          const t = i / 10;
          const r = 0.95 - Math.sin(t * Math.PI * 0.85) * 0.38 + t * 0.1;
          prof.push([r, 0.2 + t * 2.6]);
        }
        m.lathe(prof, { p: [0.85, 0, -0.85], c: PAL.concrete, m: 0.02, ro: 0.85, seg: 24 });
        m.torus(0.86, 0.06, { p: [0.85, 0.5, -0.85], r3: [Math.PI / 2, 0, 0], c: PAL.concreteDark, m: 0.1, ro: 0.8, seg: 24 });
        m.hazardStrip(1.0, 0.12, 0.02, { p: [0.85, 2.3, -0.85 + 0.72], axis: 'x' });
        // smoke stacks
        m.cyl(0.14, 0.16, 1.7 + tier * 0.2, { p: [-1.5, 1.05 + tier * 0.1, -1.3], c: PAL.gunmetal, m: 0.7, ro: 0.5, seg: 10 });
        m.cyl(0.17, 0.17, 0.12, { p: [-1.5, 1.9 + tier * 0.2, -1.3], c: PAL.black, m: 0.6, ro: 0.5, seg: 10 });
        // transformers + pylons
        for (let i = 0; i < 2 + tier; i++) {
          m.box(0.32, 0.4, 0.32, { p: [-1.5 + i * 0.42, 0.4, -0.45], c: PAL.olive, m: 0.4, ro: 0.6 });
          m.cyl(0.04, 0.04, 0.25, { p: [-1.5 + i * 0.42, 0.72, -0.45], c: 0xcfc6b0, m: 0.1, ro: 0.3, seg: 6 });
          m.sphere(0.035, { p: [-1.5 + i * 0.42, 0.86, -0.45], c: PAL.cyan, m: 0, ro: 0.2, e: 2.5 });
        }
        // pipes between hall and tower
        m.cyl(0.08, 0.08, 1.4, { p: [0.3, 0.45, -0.1], r3: [0, 0.8, Math.PI / 2], c: PAL.steel, m: 0.85, ro: 0.35, seg: 8 });
        m.cyl(0.08, 0.08, 1.4, { p: [0.4, 0.75, -0.0], r3: [0, 0.8, Math.PI / 2], c: PAL.steel, m: 0.85, ro: 0.35, seg: 8 });
        if (tier >= 2) {
          // turbine block
          m.box(0.9, 0.7, 0.8, { p: [1.05, 0.55, 1.1], c: PAL.gunmetal, m: 0.6, ro: 0.5 });
          m.cyl(0.3, 0.3, 0.12, { p: [1.05, 0.95, 1.1], c: PAL.darkSteel, m: 0.8, ro: 0.4, seg: 14 });
          m.box(0.5, 0.06, 0.04, { p: [1.05, 0.55, 1.52], c: PAL.cyan, m: 0, ro: 0.2, e: 2 });
        }
      }),
      mat
    )
  );
  const fan = new THREE.Group();
  fan.position.set(1.05, 1.03, 1.1);
  if (tier >= 2) {
    fan.add(
      mesh(
        geo('pp-fan', (m) => {
          for (let i = 0; i < 5; i++) m.box(0.5, 0.02, 0.09, { p: [0.22 * Math.cos((i / 5) * 6.28), 0, 0.22 * Math.sin((i / 5) * 6.28)], r3: [0.4, -(i / 5) * 6.28, 0], c: PAL.steel, m: 0.8, ro: 0.4, bevel: 0 });
        }),
        mat,
        false
      )
    );
    root.add(fan);
  }
  const smoke = [new THREE.Vector3(-1.5, 2.0 + tier * 0.2, -1.3), new THREE.Vector3(0.85, 2.85, -0.85)];
  return { root, fan, smoke, topY: 3.0 };
}

// ---------------------------------------------------------------------------
/** Viridium extractor (1 tile). Drill derrick + glowing processing tanks. */
export function buildExtractor(tier, mat) {
  const root = new THREE.Group();
  root.add(
    mesh(
      geo('ext-' + tier, (m) => {
        m.extrudeY(oct(0.93, 0.25), 0.2, { c: PAL.concrete, m: 0.02, ro: 0.88, bevel: 0.035 });
        // derrick lattice
        const H = 2.0 + tier * 0.2;
        for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          m.box(0.06, H, 0.06, { p: [x * 0.22, 0.2 + H / 2, z * 0.22 - 0.2], r3: [z * 0.08, 0, -x * 0.08], c: PAL.hazard, m: 0.6, ro: 0.5, bevel: 0.01 });
        }
        for (let i = 0; i < 4; i++) {
          const y = 0.5 + i * (H / 4.5);
          const w = 0.48 - i * 0.07;
          m.box(w, 0.04, 0.04, { p: [0, y, w / 2 - 0.2], c: PAL.hazard, m: 0.6, ro: 0.5, bevel: 0 });
          m.box(w, 0.04, 0.04, { p: [0, y, -w / 2 - 0.2], c: PAL.hazard, m: 0.6, ro: 0.5, bevel: 0 });
          m.box(0.04, 0.04, w, { p: [w / 2, y, -0.2], c: PAL.hazard, m: 0.6, ro: 0.5, bevel: 0 });
          m.box(0.04, 0.04, w, { p: [-w / 2, y, -0.2], c: PAL.hazard, m: 0.6, ro: 0.5, bevel: 0 });
        }
        m.box(0.28, 0.12, 0.28, { p: [0, 0.2 + H, -0.2], c: PAL.gunmetal, m: 0.7, ro: 0.4 });
        m.sphere(0.04, { p: [0, 0.32 + H, -0.2], c: PAL.red, m: 0, ro: 0.3, e: 3 });
        // processing tank with viridium window
        m.cyl(0.26, 0.26, 0.6, { p: [0.45, 0.5, 0.4], c: PAL.steel, m: 0.8, ro: 0.35, seg: 14 });
        m.cyl(0.27, 0.27, 0.2, { p: [0.45, 0.55, 0.4], c: PAL.viridium, m: 0.1, ro: 0.15, e: 1.3, seg: 14 });
        m.sphere(0.26, { p: [0.45, 0.8, 0.4], c: PAL.steel, m: 0.8, ro: 0.35, thetaLen: Math.PI / 2 });
        m.box(0.4, 0.35, 0.35, { p: [-0.45, 0.38, 0.45], c: PAL.olive, m: 0.4, ro: 0.6 });
        m.box(0.2, 0.06, 0.02, { p: [-0.45, 0.45, 0.63], c: PAL.viridium, m: 0, ro: 0.2, e: 2 });
        m.cyl(0.05, 0.05, 0.7, { p: [0.0, 0.35, 0.4], r3: [0, 0, Math.PI / 2], c: PAL.copper, m: 0.9, ro: 0.35, seg: 6 });
        m.cyl(0.05, 0.05, 0.6, { p: [0.45, 0.35, 0.05], r3: [Math.PI / 2, 0, 0], c: PAL.copper, m: 0.9, ro: 0.35, seg: 6 });
        if (tier >= 2) m.cyl(0.18, 0.18, 0.45, { p: [-0.5, 0.45, -0.5], c: PAL.steel, m: 0.8, ro: 0.35, seg: 12 });
      }),
      mat
    )
  );
  const drill = new THREE.Group();
  drill.position.set(0, 0.2, -0.2);
  drill.add(
    mesh(
      geo('ext-drill', (m) => {
        m.cyl(0.05, 0.05, 1.6, { p: [0, 0.8, 0], c: PAL.darkSteel, m: 0.9, ro: 0.3, seg: 8 });
        m.cyl(0.14, 0.04, 0.3, { p: [0, 0.12, 0], c: PAL.steel, m: 0.9, ro: 0.3, seg: 8 });
        for (let i = 0; i < 3; i++) m.box(0.22, 0.03, 0.03, { p: [0, 0.5 + i * 0.35, 0], r3: [0, i, 0], c: PAL.hazard, m: 0.5, ro: 0.5, bevel: 0 });
      }),
      mat
    )
  );
  root.add(drill);
  return { root, drill, topY: 2.5 };
}

// ---------------------------------------------------------------------------
/** Orbital uplink (2x2 tiles). Giant dish aimed skyward. */
export function buildUplink(tier, mat) {
  const root = new THREE.Group();
  root.add(
    mesh(
      geo('up-base', (m) => {
        slab(m, 3.8, 3.8, 0.22);
        m.extrudeY(oct(1.4, 0.4), 0.4, { p: [0, 0.22, 0], c: PAL.concreteDark, m: 0.05, ro: 0.8, bevel: 0.05 });
        m.cyl(0.55, 0.75, 0.9, { p: [0, 1.05, 0], c: PAL.gunmetal, m: 0.7, ro: 0.45, seg: 16 });
        // control bunkers
        m.extrudeX([[-0.5, 0], [0.5, 0], [0.3, 0.5], [-0.3, 0.5]], 0.9, { p: [-1.3, 0.22, 1.2], c: PAL.tan, m: 0.2, ro: 0.7, bevel: 0.04 });
        m.box(0.5, 0.08, 0.03, { p: [-1.3, 0.5, 1.72], c: PAL.cyan, m: 0, ro: 0.2, e: 2 });
        // cable trunks
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          m.cyl(0.07, 0.07, 1.2, { p: [Math.cos(a) * 0.95, 0.55, Math.sin(a) * 0.95], r3: [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2], c: PAL.black, m: 0.3, ro: 0.6, seg: 6 });
        }
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          m.box(0.18, 0.06, 0.06, { p: [Math.cos(a) * 1.35, 0.64, Math.sin(a) * 1.35], r3: [0, -a, 0], c: PAL.amber, m: 0, ro: 0.2, e: 1.5 });
        }
      }),
      mat
    )
  );
  const dishPivot = new THREE.Group();
  dishPivot.position.y = 1.55;
  root.add(dishPivot);
  const tilt = new THREE.Group();
  tilt.rotation.x = -0.45;
  dishPivot.add(tilt);
  tilt.add(
    mesh(
      geo('up-dish', (m) => {
        const prof = [];
        for (let i = 0; i <= 10; i++) {
          const r = (i / 10) * 1.55;
          prof.push([r, r * r * 0.22]);
        }
        prof.push([1.55, 0.6]);
        prof.push([0.01, 0.12]);
        m.lathe(prof, { p: [0, 0.2, 0], c: 0xd5d2c8, m: 0.35, ro: 0.4, seg: 28 });
        m.box(0.5, 0.35, 0.5, { c: PAL.gunmetal, m: 0.7, ro: 0.45 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          m.cyl(0.03, 0.03, 1.5, { p: [Math.cos(a) * 0.55, 0.95, Math.sin(a) * 0.55], r3: [Math.sin(a) * 0.38, 0, -Math.cos(a) * 0.38], c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 6 });
        }
        m.cyl(0.12, 0.08, 0.3, { p: [0, 1.65, 0], c: PAL.darkSteel, m: 0.8, ro: 0.35, seg: 10 });
      }),
      mat
    )
  );
  const emitterMat = new THREE.MeshStandardMaterial({ color: 0xbfe9ff, emissive: 0x5fd0ff, emissiveIntensity: 1.5, roughness: 0.2 });
  const emitter = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), emitterMat);
  emitter.position.y = 1.85;
  tilt.add(emitter);
  return { root, dish: dishPivot, emitter, emitterMat, topY: 3.6 };
}

// ---------------------------------------------------------------------------
/** HQ Command Center (3x3 tiles = 6x6 units). */
export function buildHQ() {
  const mat = createModelMaterial();
  const root = new THREE.Group();
  root.add(
    mesh(
      geo('hq', (m) => {
        // tiered foundation
        m.extrudeY(oct(2.95, 0.7), 0.25, { c: PAL.concrete, m: 0.02, ro: 0.9, bevel: 0.05 });
        m.extrudeY(oct(2.6, 0.6), 0.15, { p: [0, 0.25, 0], c: PAL.concreteDark, m: 0.05, ro: 0.85, bevel: 0.03 });
        m.hazardStrip(2.6, 0.08, 0.02, { p: [0, 0.12, 2.96], axis: 'x' });
        m.hazardStrip(2.6, 0.08, 0.02, { p: [0, 0.12, -2.96], axis: 'x' });
        m.hazardStrip(2.6, 0.08, 0.02, { p: [2.96, 0.12, 0], axis: 'z' });
        m.hazardStrip(2.6, 0.08, 0.02, { p: [-2.96, 0.12, 0], axis: 'z' });
        // main armoured block with sloped walls
        m.extrudeX([[-1.9, 0], [1.9, 0], [1.5, 1.4], [-1.5, 1.4]], 3.4, { p: [0, 0.4, -0.3], c: PAL.tan, m: 0.25, ro: 0.65, bevel: 0.06 });
        m.extrudeX([[-1.5, 0], [1.5, 0], [1.3, 0.25], [-1.3, 0.25]], 3.0, { p: [0, 1.8, -0.3], c: PAL.oliveDark, m: 0.45, ro: 0.55, bevel: 0.03 });
        // side wings
        m.sym((s) => {
          m.extrudeX([[-1.2, 0], [1.2, 0], [0.9, 0.9], [-0.9, 0.9]], 1.0, { p: [s * 2.1, 0.4, 0.2], c: PAL.tan, tint: 0.92, m: 0.25, ro: 0.65, bevel: 0.05 });
          for (let i = 0; i < 3; i++) m.box(0.22, 0.12, 0.03, { p: [s * 2.1 - 0.3 + i * 0.3, 0.85, 1.28], c: 0x9ff0ff, m: 0, ro: 0.2, e: 1.4 });
          // vents
          for (let i = 0; i < 4; i++) m.box(0.6, 0.03, 0.08, { p: [s * 2.1, 1.0 + i * 0.0, -0.4 + i * 0.2], c: PAL.black, m: 0.5, ro: 0.5, bevel: 0 });
        });
        // front windows band
        for (let i = 0; i < 6; i++) m.box(0.34, 0.16, 0.03, { p: [-1.0 + i * 0.4, 1.25, 1.42], r3: [-0.27, 0, 0], c: 0x9ff0ff, m: 0, ro: 0.2, e: 1.3 });
        // main gate
        m.box(1.2, 0.8, 0.1, { p: [0, 0.8, 1.52], c: PAL.gunmetal, m: 0.7, ro: 0.45, bevel: 0.03 });
        m.hazardStrip(1.2, 0.08, 0.03, { p: [0, 1.25, 1.56], axis: 'x' });
        for (let i = 0; i < 4; i++) m.box(1.1, 0.03, 0.02, { p: [0, 0.55 + i * 0.15, 1.58], c: PAL.darkSteel, m: 0.8, ro: 0.4, bevel: 0 });
        // command tower
        m.cyl(0.55, 0.75, 1.2, { p: [0.6, 2.6, -0.6], c: PAL.concrete, m: 0.05, ro: 0.8, seg: 8 });
        m.cyl(0.78, 0.6, 0.45, { p: [0.6, 3.4, -0.6], c: PAL.olive, m: 0.5, ro: 0.5, seg: 8 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          m.box(0.32, 0.14, 0.03, { p: [0.6 + Math.cos(a) * 0.72, 3.42, -0.6 + Math.sin(a) * 0.72], r3: [0, -a + Math.PI / 2, 0], c: 0x9ff0ff, m: 0, ro: 0.2, e: 1.6 });
        }
        m.cyl(0.6, 0.78, 0.12, { p: [0.6, 3.68, -0.6], c: PAL.oliveDark, m: 0.5, ro: 0.5, seg: 8 });
        // antenna mast
        m.cyl(0.04, 0.06, 2.2, { p: [-1.2, 3.0, -1.2], c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 6 });
        for (let i = 0; i < 3; i++) m.box(0.5 - i * 0.12, 0.03, 0.03, { p: [-1.2, 2.6 + i * 0.4, -1.2], c: PAL.darkSteel, m: 0.85, ro: 0.35, bevel: 0 });
        m.sphere(0.07, { p: [-1.2, 4.12, -1.2], c: PAL.red, m: 0, ro: 0.3, e: 4 });
        // helipad on rear wing
        m.cyl(0.9, 0.9, 0.08, { p: [-0.9, 2.1, -1.15], c: PAL.concreteDark, m: 0.1, ro: 0.8, seg: 20 });
        m.box(0.12, 0.02, 0.6, { p: [-1.1, 2.15, -1.15], c: 0xe6e1d2, m: 0, ro: 0.7, bevel: 0 });
        m.box(0.12, 0.02, 0.6, { p: [-0.7, 2.15, -1.15], c: 0xe6e1d2, m: 0, ro: 0.7, bevel: 0 });
        m.box(0.3, 0.02, 0.12, { p: [-0.9, 2.15, -1.15], c: 0xe6e1d2, m: 0, ro: 0.7, bevel: 0 });
        // lamp posts at corners
        for (const [x, z] of [[2.5, 2.5], [-2.5, 2.5], [2.5, -2.5], [-2.5, -2.5]]) {
          m.cyl(0.04, 0.05, 1.2, { p: [x, 0.85, z], c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 6 });
          m.box(0.18, 0.08, 0.12, { p: [x, 1.48, z], c: PAL.gunmetal, m: 0.7, ro: 0.4 });
          m.box(0.14, 0.03, 0.08, { p: [x, 1.43, z], c: 0xffe2a8, m: 0, ro: 0.2, e: 3 });
        }
        // fuel tanks
        m.sym((s) => m.cyl(0.3, 0.3, 0.9, { p: [s * 2.35, 0.75, -1.85], c: PAL.steel, m: 0.8, ro: 0.4, seg: 14 }));
      }),
      mat
    )
  );
  const radar = new THREE.Group();
  radar.position.set(0.6, 3.75, -0.6);
  root.add(radar);
  radar.add(
    mesh(
      geo('hq-radar', (m) => {
        m.cyl(0.08, 0.1, 0.3, { p: [0, 0.15, 0], c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 8 });
        const prof = [];
        for (let i = 0; i <= 6; i++) {
          const r = (i / 6) * 0.75;
          prof.push([r, r * r * 0.35]);
        }
        prof.push([0.75, 0.24]);
        const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 18, 0, Math.PI * 2);
        m.add(g, { p: [0, 0.5, 0.05], r3: [-1.25, 0, 0], s: [1, 1, 0.6], c: 0xd5d2c8, m: 0.4, ro: 0.4 });
        m.cyl(0.02, 0.02, 0.45, { p: [0, 0.55, 0.3], r3: [1.3, 0, 0], c: PAL.darkSteel, m: 0.8, ro: 0.4, seg: 5 });
      }),
      mat
    )
  );
  return { root, radar, material: mat, topY: 4.3 };
}

/** Support-structure model builders by building type: (tier, material) -> rig. */
export const STRUCTURE_BUILDERS = {
  power: buildPowerPlant,
  extractor: buildExtractor,
  uplink: buildUplink,
  // Tidebreak placeholders until their own models land
  reactor: buildPowerPlant,
  tidal: buildExtractor,
};
