// Support structures + HQ command center.
import * as THREE from 'three';
import { Mesher, PAL } from '../core/modeling.js';
import { createModelMaterial } from '../core/materials.js';
import { NAV, navStrip, lamp, strut } from './towers.js';

const HALF_PI = Math.PI / 2;
const RZ = [HALF_PI, 0, 0]; // lays a Y-axis primitive along +Z
const R8 = [0, Math.PI / 8, 0]; // turns an 8-sided lathe so its flats face the axes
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

// ---------------------------------------------------------------------------
// Tidebreak (Perimeter Maritime Command) support structures. Same naval palette
// as the Tidebreak towers: haze grey / off-white hulls, navy panels, teal lights.

/** Fusion reactor (2x2 tiles = 4x4 units). Containment dome, tokamak ring (tier 2), zero-point core (tier 3). */
export function buildReactor(tier, mat) {
  const root = new THREE.Group();
  const R = tier >= 3 ? 1.08 : 1.0; // containment drum radius
  const Hd = tier >= 3 ? 0.72 : 0.62; // drum height
  const top = 0.46 + Hd; // drum top
  // vent stacks: back corners (twin stacks at tier 3), smoke at their mouths
  const stacks = [[-1.36, -1.36], [1.36, -1.36]];
  if (tier >= 3) stacks.push([-1.0, -1.62], [1.0, -1.62]);
  const stackH = (k) => (k < 2 ? 1.75 + tier * 0.2 : 1.6);
  root.add(
    mesh(
      geo('tb-reactor-' + tier, (m) => {
        // sea-fort slab
        m.extrudeY(oct(1.9, 0.5), 0.22, { c: NAV.pad, m: 0.04, ro: 0.86, bevel: 0.04 });
        m.extrudeY(oct(1.72, 0.44), 0.04, { p: [0, 0.22, 0], c: NAV.deck, m: 0.35, ro: 0.65, bevel: 0.012 });
        navStrip(m, 1.4, 0.07, 0.02, { p: [0, 0.11, 1.96] });
        navStrip(m, 1.4, 0.07, 0.02, { p: [0, 0.11, -1.96] });
        m.sym((sg) => lamp(m, 0.02, 0.05, 1.4, [sg * 1.96, 0.12, 0]));
        // containment hall: hull-grey plinth, navy drum with a window band, off-white dome
        m.cyl(R + 0.08, R + 0.16, 0.2, { p: [0, 0.36, 0], c: NAV.hull, m: 0.4, ro: 0.5, seg: 28 });
        m.cyl(R, R, Hd, { p: [0, 0.46 + Hd / 2, 0], c: NAV.navy, m: 0.45, ro: 0.5, seg: 28 });
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          lamp(m, 0.2, 0.11, 0.03, [Math.sin(a) * (R + 0.005), 0.46 + Hd * 0.58, Math.cos(a) * (R + 0.005)], { r3: [0, a, 0], c: NAV.cyan, e: 1.6 });
        }
        m.cyl(R + 0.02, R + 0.02, 0.05, { p: [0, top - 0.03, 0], c: NAV.hull, m: 0.4, ro: 0.5, seg: 28 });
        if (tier < 3) {
          const prof = [];
          for (let i = 0; i <= 8; i++) {
            const t = i / 8;
            prof.push([Math.max(0.001, R * Math.cos((t * Math.PI) / 2)), top + R * 0.75 * Math.sin((t * Math.PI) / 2)]);
          }
          m.lathe(prof, { c: NAV.hullLight, m: 0.25, ro: 0.45, seg: 28 });
          // dome rib
          m.torus(R * 0.745, 0.02, { p: [0, top + R * 0.5, 0], r3: [HALF_PI, 0, 0], c: NAV.hull, m: 0.4, ro: 0.5, seg: 28, segT: 3 });
          m.cyl(0.2, 0.26, 0.1, { p: [0, top + R * 0.75 + 0.02, 0], c: NAV.navy, m: 0.5, ro: 0.5, seg: 14 });
        } else {
          // zero-point core: low shoulder dome, blazing core sphere in a rib cage, crown cap
          const prof = [];
          for (let i = 0; i <= 5; i++) {
            const t = (i / 5) * 0.55;
            prof.push([R * Math.cos((t * Math.PI) / 2), top + R * 0.75 * Math.sin((t * Math.PI) / 2)]);
          }
          prof.push([0.001, prof[prof.length - 1][1]]);
          m.lathe(prof, { c: NAV.hullLight, m: 0.25, ro: 0.45, seg: 28 });
          const sy = top + 0.62 + 0.55;
          m.cyl(0.62, 0.7, 0.12, { p: [0, top + 0.6, 0], c: NAV.navy, m: 0.5, ro: 0.5, seg: 20 });
          m.sphere(0.55, { p: [0, sy, 0], c: 0x9ff3ff, m: 0, ro: 0.2, e: 1.5, seg: 18, segV: 12 });
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const pts = [[0.66, top + 0.64], [0.72, sy - 0.2], [0.68, sy + 0.25], [0.3, sy + 0.62]];
            for (let k = 0; k < pts.length - 1; k++) strut(m, [Math.sin(a) * pts[k][0], pts[k][1], Math.cos(a) * pts[k][0]], [Math.sin(a) * pts[k + 1][0], pts[k + 1][1], Math.cos(a) * pts[k + 1][0]], 0.045, { c: NAV.hullLight, m: 0.4, ro: 0.45 });
          }
          m.cyl(0.24, 0.34, 0.16, { p: [0, sy + 0.66, 0], c: NAV.navy, m: 0.5, ro: 0.5, seg: 14 });
          m.cyl(0.03, 0.04, 0.5, { p: [0, sy + 0.95, 0], c: NAV.navyDark, m: 0.7, ro: 0.4, seg: 6 });
          m.sphere(0.045, { p: [0, sy + 1.22, 0], c: NAV.orange, m: 0, ro: 0.3, e: 3, seg: 8, segV: 5 });
        }
        // vent stacks
        stacks.forEach(([x, z], k) => {
          const h = stackH(k), r = k < 2 ? 0.17 : 0.12;
          m.cyl(r + 0.06, r + 0.1, 0.2, { p: [x, 0.36, z], c: NAV.navy, m: 0.5, ro: 0.5, seg: 12 });
          m.cyl(r, r + 0.03, h, { p: [x, 0.26 + h / 2, z], c: NAV.hullLight, m: 0.3, ro: 0.5, seg: 12 });
          m.cyl(r + 0.012, r + 0.012, 0.08, { p: [x, 0.26 + h - 0.16, z], c: NAV.orange, m: 0.1, ro: 0.6, seg: 12 });
          m.cyl(r + 0.02, r + 0.01, 0.06, { p: [x, 0.26 + h, z], c: NAV.navyDark, m: 0.6, ro: 0.45, seg: 12 });
          m.sphere(0.03, { p: [x + r + 0.02, 0.26 + h - 0.05, z], c: NAV.teal, m: 0, ro: 0.3, e: 3, seg: 6, segV: 4 });
        });
        // coolant pipes from the drum to the stacks
        m.sym((sg) => {
          strut(m, [sg * R * 0.72, 0.5, -R * 0.72], [sg * 1.25, 0.5, -1.25], 0.07, { c: NAV.hull, m: 0.6, ro: 0.4, seg: 8 });
          strut(m, [sg * R * 0.72, 0.72, -R * 0.72], [sg * 1.25, 0.72, -1.25], 0.05, { c: NAV.hull, m: 0.6, ro: 0.4, seg: 8 });
        });
        // control block (front left) with a teal window band and mast
        m.extrudeX([[-0.32, 0], [0.32, 0], [0.32, 0.42], [0.18, 0.56], [-0.32, 0.56]], 0.9, { p: [-1.2, 0.24, 1.18], c: NAV.hullLight, m: 0.3, ro: 0.5, bevel: 0.04 });
        m.box(0.9, 0.05, 0.6, { p: [-1.2, 0.82, 1.12], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.01 });
        m.box(0.7, 0.09, 0.03, { p: [-1.2, 0.62, 1.53], c: NAV.glass, m: 0.4, ro: 0.2, bevel: 0 });
        lamp(m, 0.62, 0.04, 0.02, [-1.2, 0.62, 1.548], { c: NAV.cyan, e: 1.6 });
        m.box(0.24, 0.32, 0.03, { p: [-0.92, 0.42, 1.53], c: NAV.navyDark, m: 0.6, ro: 0.45, bevel: 0 });
        m.cyl(0.022, 0.03, 0.9, { p: [-1.5, 1.28, 1.0], c: NAV.navyDark, m: 0.7, ro: 0.4, seg: 6 });
        m.box(0.3, 0.02, 0.02, { p: [-1.5, 1.5, 1.0], c: NAV.navyDark, m: 0.7, ro: 0.4, bevel: 0 });
        m.sphere(0.03, { p: [-1.5, 1.75, 1.0], c: NAV.orange, m: 0, ro: 0.3, e: 3, seg: 6, segV: 4 });
        // heat exchanger (front right): finned block + pipe into the drum
        m.box(0.8, 0.46, 0.56, { p: [1.2, 0.49, 1.2], c: NAV.hull, m: 0.45, ro: 0.5, bevel: 0.04 });
        for (let i = 0; i < 6; i++) m.box(0.035, 0.4, 0.6, { p: [0.9 + i * 0.12, 0.52, 1.2], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0 });
        m.box(0.6, 0.05, 0.4, { p: [1.2, 0.745, 1.2], c: NAV.navyDark, m: 0.5, ro: 0.5, bevel: 0.01 });
        strut(m, [R * 0.7, 0.58, R * 0.7], [1.0, 0.58, 1.0], 0.08, { c: NAV.hullLight, m: 0.5, ro: 0.45, seg: 8 });
        navStrip(m, 0.7, 0.05, 0.02, { p: [1.2, 0.33, 1.5] });
        if (tier >= 2) {
          // tokamak ring supports (the ring itself spins)
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
            m.box(0.16, 0.54, 0.16, { p: [Math.sin(a) * (R + 0.36), 0.52, Math.cos(a) * (R + 0.36)], r3: [0, a, 0], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0 });
            m.box(0.22, 0.05, 0.22, { p: [Math.sin(a) * (R + 0.36), 0.8, Math.cos(a) * (R + 0.36)], r3: [0, a, 0], c: NAV.hull, m: 0.5, ro: 0.5, bevel: 0 });
          }
        }
      }),
      mat
    )
  );
  // the spinning element: a sensor crown on the dome (tier 1), the tokamak ring (tier 2+)
  const spin = new THREE.Group();
  root.add(spin);
  spin.add(
    mesh(
      geo('tb-reactor-spin-' + tier, (m) => {
        if (tier < 3) {
          const cy = top + R * 0.75 + 0.1;
          m.cyl(0.14, 0.18, 0.1, { p: [0, cy, 0], c: NAV.hull, m: 0.5, ro: 0.45, seg: 12 });
          m.box(0.6, 0.06, 0.06, { p: [0, cy + 0.09, 0], c: NAV.navy, m: 0.5, ro: 0.45, bevel: 0.01 });
          m.sym((sg) => m.sphere(0.035, { p: [sg * 0.3, cy + 0.13, 0], c: NAV.teal, m: 0, ro: 0.3, e: 3, seg: 6, segV: 4 }));
        }
        if (tier >= 2) {
          const tr = R + 0.36, y = 0.96;
          m.torus(tr, 0.12, { p: [0, y, 0], r3: [HALF_PI, 0, 0], c: NAV.hullLight, m: 0.35, ro: 0.45, seg: 32, segT: 6 });
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            m.box(0.32, 0.34, 0.16, { p: [Math.sin(a) * tr, y, Math.cos(a) * tr], r3: [0, a + HALF_PI, 0], c: NAV.navy, m: 0.5, ro: 0.45, bevel: 0 });
            const b = a + Math.PI / 10;
            lamp(m, 0.14, 0.03, 0.12, [Math.sin(b) * tr, y + 0.12, Math.cos(b) * tr], { r3: [0, b + HALF_PI, 0], c: NAV.teal, e: 2.2 });
          }
          if (tier >= 3) {
            // second, tilted plasma ring around the core
            const sy = top + 0.62 + 0.55;
            m.torus(0.9, 0.05, { p: [0, sy, 0], r3: [HALF_PI + 0.35, 0, 0], c: NAV.teal, m: 0, ro: 0.3, e: 2.2, seg: 32, segT: 5 });
          }
        }
      }),
      mat
    )
  );
  const smoke = stacks.map(([x, z], k) => new THREE.Vector3(x, 0.26 + stackH(k) + 0.08, z));
  return { root, spin, smoke, topY: tier >= 3 ? 3.7 : Math.max(top + R * 0.75 + 0.3, 0.32 + stackH(0)) };
}

// ---------------------------------------------------------------------------
/**
 * Tidal generator (1 tile, shoreline). A pylon on the quay with a boom reaching out
 * over the water (+Z) to a strut-mounted turbine. `rotor` spins about its local Z.
 * The water side is +Z: the game should turn `root` so +Z faces the adjacent water.
 */
export function buildTidalGen(tier, mat) {
  const root = new THREE.Group();
  const Hp = 1.75 + tier * 0.15; // pylon height
  const reach = tier >= 3 ? 1.82 : 1.72; // turbine strut, out over the water
  const ny = -0.3; // nacelle axis height: the lower blades dip below the waterline on a typical shore tile
  const Rb = tier >= 3 ? 0.7 : 0.62; // rotor radius
  const by = Hp + 0.06;
  root.add(
    mesh(
      geo('tb-tidal-' + tier, (m) => {
        // quay pad
        m.extrudeY(oct(0.93, 0.22), 0.2, { c: NAV.pad, m: 0.04, ro: 0.86, bevel: 0.035 });
        m.extrudeY(oct(0.8, 0.2), 0.04, { p: [0, 0.2, 0], c: NAV.deck, m: 0.35, ro: 0.65, bevel: 0.012 });
        m.box(1.5, 0.08, 0.14, { p: [0, 0.22, 0.87], c: NAV.navyDark, m: 0.5, ro: 0.5, bevel: 0.02 });
        navStrip(m, 1.0, 0.06, 0.02, { p: [0, 0.1, 0.98] });
        m.sym((sg) => {
          m.cyl(0.045, 0.055, 0.12, { p: [sg * 0.62, 0.3, 0.72], c: NAV.navyDark, m: 0.7, ro: 0.45, seg: 8 });
          m.cyl(0.07, 0.07, 0.025, { p: [sg * 0.62, 0.37, 0.72], c: NAV.navyDark, m: 0.7, ro: 0.45, seg: 8 });
          lamp(m, 0.02, 0.04, 0.4, [sg * 0.975, 0.11, -0.2]);
        });
        // pylon
        m.lathe([[0.36, 0.2], [0.34, 0.34], [0.26, Hp * 0.55], [0.22, Hp], [0.001, Hp]], { p: [0, 0, -0.3], r3: R8, c: NAV.hullLight, m: 0.3, ro: 0.5, seg: 8 });
        m.cyl(0.345, 0.36, 0.1, { p: [0, 0.42, -0.3], r3: R8, c: NAV.navy, m: 0.5, ro: 0.5, seg: 8 });
        m.cyl(0.235, 0.245, 0.08, { p: [0, Hp * 0.78, -0.3], r3: R8, c: NAV.orange, m: 0.1, ro: 0.6, seg: 8 });
        // access door
        m.box(0.18, 0.3, 0.03, { p: [0, 0.46, 0.04], c: NAV.navyDark, m: 0.6, ro: 0.45, bevel: 0 });
        // generator house on top
        m.box(0.6, 0.38, 0.74, { p: [0, Hp + 0.17, -0.24], c: NAV.hull, m: 0.4, ro: 0.5, bevel: 0.04 });
        m.sym((sg) => m.box(0.03, 0.26, 0.6, { p: [sg * 0.31, Hp + 0.18, -0.24], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0 }));
        m.box(0.62, 0.05, 0.76, { p: [0, Hp + 0.38, -0.24], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.01 });
        lamp(m, 0.4, 0.04, 0.02, [0, Hp + 0.24, 0.135]);
        for (let i = 0; i < 4; i++) m.box(0.5, 0.025, 0.05, { p: [0, Hp + 0.06 + i * 0.07, -0.62], c: NAV.navyDark, m: 0.5, ro: 0.5, bevel: 0 });
        m.cyl(0.015, 0.02, 0.5, { p: [0.22, Hp + 0.65, -0.5], c: NAV.navyDark, m: 0.7, ro: 0.4, seg: 5 });
        m.sphere(0.03, { p: [0.22, Hp + 0.91, -0.5], c: NAV.orange, m: 0, ro: 0.3, e: 3, seg: 6, segV: 4 });
        // boom reaching out over the water
        const z0 = 0.1, z1 = reach + 0.12;
        m.sym((sg) => m.box(0.09, 0.13, z1 - z0, { p: [sg * 0.14, by, (z0 + z1) / 2], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.015 }));
        for (let i = 0; i < 5; i++) {
          const zz = z0 + ((i + 0.5) * (z1 - z0)) / 5;
          m.box(0.26, 0.03, 0.03, { p: [0, by - 0.04, zz], c: NAV.hull, m: 0.5, ro: 0.5, bevel: 0 });
        }
        m.box(0.3, 0.02, z1 - z0 - 0.1, { p: [0, by + 0.065, (z0 + z1) / 2 + 0.04], c: NAV.hull, m: 0.5, ro: 0.5, bevel: 0 });
        m.sym((sg) => strut(m, [sg * 0.13, Hp * 0.55, -0.12], [sg * 0.13, by - 0.05, 0.95], 0.03, { c: NAV.hull, m: 0.6, ro: 0.4 }));
        // turbine strut down to the nacelle
        m.cyl(0.085, 0.1, by - ny, { p: [0, (by + ny) / 2, reach], c: NAV.hullLight, m: 0.3, ro: 0.5, seg: 10 });
        m.cyl(0.105, 0.105, 0.08, { p: [0, 0.12, reach], c: NAV.orange, m: 0.1, ro: 0.6, seg: 10 });
        m.cyl(0.13, 0.13, 0.14, { p: [0, by - 0.02, reach], c: NAV.navy, m: 0.5, ro: 0.5, seg: 10 });
        // nacelle
        m.cyl(0.155, 0.155, 0.62, { p: [0, ny, reach], r3: RZ, c: NAV.hull, m: 0.4, ro: 0.45, seg: 14 });
        m.cyl(0.16, 0.16, 0.04, { p: [0, ny, reach + 0.18], r3: RZ, c: NAV.navy, m: 0.5, ro: 0.45, seg: 14 });
        if (tier < 2) m.cone(0.155, 0.24, { p: [0, ny, reach - 0.43], r3: [-HALF_PI, 0, 0], c: NAV.hull, m: 0.4, ro: 0.45, seg: 14 });
        if (tier >= 2) {
          // second power train: transformer and cable reel on the quay, cable tray along the boom
          m.box(0.34, 0.36, 0.3, { p: [-0.55, 0.42, -0.55], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.03 });
          for (let i = 0; i < 3; i++) m.cyl(0.025, 0.03, 0.16, { p: [-0.65 + i * 0.1, 0.68, -0.55], c: NAV.ceramic, m: 0.05, ro: 0.3, seg: 6 });
          m.cyl(0.18, 0.18, 0.2, { p: [0.55, 0.42, -0.55], r3: [0, 0, HALF_PI], c: NAV.hull, m: 0.45, ro: 0.5, seg: 14 });
          m.cyl(0.12, 0.12, 0.22, { p: [0.55, 0.42, -0.55], r3: [0, 0, HALF_PI], c: PAL.rubber, m: 0.1, ro: 0.9, seg: 12 });
          m.box(0.1, 0.05, z1 - 0.3, { p: [0.21, by + 0.02, (z1 + 0.3) / 2], c: NAV.navyDark, m: 0.5, ro: 0.5, bevel: 0 });
        }
        if (tier >= 3) {
          // deep-current duct around the front rotor + gantry winch over the boom
          m.torus(Rb + 0.08, 0.05, { p: [0, ny, reach + 0.34], c: NAV.hullLight, m: 0.35, ro: 0.45, seg: 28, segT: 6 });
          m.torus(Rb + 0.08, 0.052, { p: [0, ny, reach + 0.3], s: [1, 1, 0.5], c: NAV.orange, m: 0.1, ro: 0.6, seg: 28, segT: 4 });
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2 + HALF_PI;
            strut(m, [Math.cos(a) * 0.12, ny + Math.sin(a) * 0.12, reach + 0.2], [Math.cos(a) * (Rb + 0.06), ny + Math.sin(a) * (Rb + 0.06), reach + 0.34], 0.025, { c: NAV.navy, m: 0.5, ro: 0.5 });
          }
          m.sym((sg) => strut(m, [sg * 0.2, by + 0.06, 0.55], [sg * 0.06, by + 0.55, 1.0], 0.03, { c: NAV.orange, m: 0.3, ro: 0.5 }));
          m.sym((sg) => strut(m, [sg * 0.2, by + 0.06, 1.45], [sg * 0.06, by + 0.55, 1.0], 0.03, { c: NAV.orange, m: 0.3, ro: 0.5 }));
          m.box(0.22, 0.14, 0.2, { p: [0, by + 0.6, 1.0], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.02 });
          m.cyl(0.012, 0.012, 0.5, { p: [0, by + 0.3, 1.0], c: PAL.darkSteel, m: 0.8, ro: 0.4, seg: 4 });
        }
      }),
      mat
    )
  );
  // turbine: three-bladed rotor at the nacelle nose (tier 2+: contra-mounted second rotor at the tail)
  const rotor = new THREE.Group();
  rotor.position.set(0, ny, reach);
  root.add(rotor);
  rotor.add(
    mesh(
      geo('tb-tidal-rotor-' + tier, (m) => {
        const sets = tier >= 2 ? [[0.36, 0], [-0.36, Math.PI / 3]] : [[0.36, 0]];
        for (const [z, rot] of sets) {
          const dir = z > 0 ? 1 : -1;
          m.cyl(0.12, 0.14, 0.08, { p: [0, 0, z], r3: RZ, c: NAV.navy, m: 0.5, ro: 0.45, seg: 12 });
          m.cone(0.12, 0.22, { p: [0, 0, z + dir * 0.15], r3: [dir * HALF_PI, 0, 0], c: NAV.hullLight, m: 0.3, ro: 0.45, seg: 12 });
          for (let i = 0; i < 3; i++) {
            const a = rot + (i / 3) * Math.PI * 2;
            const th = a - HALF_PI;
            const cx = Math.cos(a), cy = Math.sin(a);
            m.box(0.15, Rb * 0.55, 0.035, { p: [cx * (0.08 + Rb * 0.275), cy * (0.08 + Rb * 0.275), z], r3: [0, 0.35, th], order: 'ZYX', c: NAV.hullLight, m: 0.3, ro: 0.45, bevel: 0.012 });
            m.box(0.11, Rb * 0.3, 0.03, { p: [cx * (Rb * 0.7 + 0.02), cy * (Rb * 0.7 + 0.02), z], r3: [0, 0.25, th], order: 'ZYX', c: NAV.hullLight, m: 0.3, ro: 0.45, bevel: 0.01 });
            m.box(0.1, 0.1, 0.032, { p: [cx * (Rb - 0.02), cy * (Rb - 0.02), z], r3: [0, 0.25, th], order: 'ZYX', c: NAV.orange, m: 0.1, ro: 0.6, bevel: 0.01 });
          }
        }
      }),
      mat
    )
  );
  return { root, rotor, topY: Hp + 0.55 };
}

/** Support-structure model builders by building type: (tier, material) -> rig. */
export const STRUCTURE_BUILDERS = {
  power: buildPowerPlant,
  extractor: buildExtractor,
  uplink: buildUplink,
  reactor: buildReactor,
  tidal: buildTidalGen,
};
