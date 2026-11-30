// IRON PERIMETER: AFTERLIGHT — Lantern Corps player models.
//   warden      the hero walker frame (IK walk cycle, aim, recoil, Flare / Bulwark poses)
//   crawler     the Ark-Crawler land-ship carrying the Lantern Core (Act II)
//   ranger, bastion, breaker, mendrone, aegisplate   the Act V assault squads
// Lacquered ceramic, brushed gold, graphite joints, Lantern-cyan strips, Lumen-gold glow.
// Forward is +Z, ground y = 0. Every builder is registered into UNIT_BUILDERS.
import * as THREE from 'three';
import { Mesher } from '../core/modeling.js';
import { UNIT_BUILDERS } from './units.js';

const PI = Math.PI;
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
function node(parent, x, y, z) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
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
function strut(m, a, b, t, o = {}, t2 = t) {
  const s = span(a, b);
  m.box(t, s.len, t2, { bevel: 0, ...o, p: s.p, r3: s.r3 });
}
function rod(m, a, b, r, o = {}, r2 = r) {
  const s = span(a, b);
  m.cyl(r2, r, s.len, { seg: 8, ...o, p: s.p, r3: s.r3 });
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);

// ---------------------------------------------------------------------------
// Lantern Corps palette (see docs/AFTERLIGHT.md)
const CER = { c: 0xe9e6df, m: 0.1, ro: 0.18 }; // lacquered ceramic (low m keeps the panel relief faint: a smooth lacquer)
const IVO = { c: 0xd8d0bf, m: 0.12, ro: 0.26 }; // ivory
const GOLD = { c: 0xc9a24a, m: 0.95, ro: 0.26 }; // brushed gold
const GRAPH = { c: 0x2a2d33, m: 0.7, ro: 0.45 }; // graphite joints
const DARK = { c: 0x17191d, m: 0.55, ro: 0.5 };
const CYAN = { c: 0x5fe8ff, m: 0, ro: 0.2, e: 2.2 }; // Lantern light strip
const LUMEN = { c: 0xffc24a, m: 0, ro: 0.2, e: 2.5 }; // Lumen glow
const LENS = { c: 0x9fe9ff, m: 0.2, ro: 0.1, glass: 1, e: 0.6 }; // lens glass
const LGLASS = { c: 0xffc24a, m: 0.2, ro: 0.1, glass: 1, e: 0.9 }; // Lumen crystal
const WINDOW = { c: 0xffd68a, m: 0, ro: 0.2, e: 1.7 }; // lit windows
const RUBBER = { c: 0x1b1c1f, m: 0.2, ro: 0.85 };

function glowMaterial(color, emissive, intensity, flat = false) {
  return new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.16, metalness: 0.1, flatShading: flat });
}

// ===========================================================================
// 1. THE WARDEN — hero walker frame, ~2.6 tall
// ===========================================================================
const W = {
  ANK: 0.15, // ankle pivot above the sole
  L1: 0.56, // thigh
  L2: 0.56, // shin
  H0: 1.19, // standing hip height (slight knee bend)
  HX: 0.2, // hip joint half-spacing
  SH: [0.43, 0.57, 0], // shoulder pivot (torso frame, x mirrored)
  UA: 0.36, // upper arm
  FA: 0.33, // elbow -> hand
};

function wardenPelvis(m) {
  m.box(0.34, 0.2, 0.26, { ...GRAPH, p: [0, 0.03, -0.01] });
  m.sym((s) => m.sphere(0.095, { ...GRAPH, p: [s * W.HX, 0, 0], seg: 8, segV: 6 }));
  // gold war-belt with a Lumen buckle
  m.box(0.46, 0.075, 0.31, { ...GOLD, p: [0, 0.14, 0], bevel: 0.028 });
  m.box(0.1, 0.07, 0.03, { ...LUMEN, p: [0, 0.14, 0.16], bevel: 0 });
  // codpiece under the tabard, back fauld
  m.extrudeX([[0.1, 0.12], [0.15, 0.1], [0.15, -0.08], [0.1, -0.14]], 0.13, { ...GRAPH, bevel: 0.015 });
  m.extrudeX([[-0.12, 0.12], [-0.19, 0.1], [-0.21, -0.12], [-0.12, -0.05]], 0.22, { ...CER, bevel: 0.02 });
}

// Tabard plate hanging from the belt between the legs (its own group, swings with the gait).
function wardenTabard(m) {
  m.extrudeX([[-0.015, 0.02], [0.03, 0.02], [0.045, -0.2], [0.035, -0.47], [0.0, -0.54], [-0.015, -0.46]], 0.15, { ...CER, bevel: 0.012 });
  m.extrudeX([[-0.03, 0.03], [0.02, 0.03], [0.034, -0.2], [0.024, -0.49], [-0.01, -0.575], [-0.03, -0.48]], 0.185, { ...GOLD, bevel: 0.008 });
  m.box(0.022, 0.3, 0.012, { ...LUMEN, p: [0, -0.25, 0.058], r3: [0.03, 0, 0], bevel: 0 });
  m.box(0.1, 0.022, 0.014, { ...GOLD, p: [0, -0.07, 0.056], bevel: 0 });
  m.cone(0.03, 0.06, { ...GOLD, p: [0, -0.58, 0.0], r3: [PI, 0, 0], seg: 4 });
}

function wardenThigh(m, s) {
  const { L1 } = W;
  m.cyl(0.08, 0.08, 0.2, { ...GRAPH, r3: [0, 0, PI / 2], seg: 8 });
  m.cyl(0.07, 0.058, L1, { ...GRAPH, p: [0, -L1 / 2, 0], seg: 8 });
  // cuisse (thigh armour)
  m.extrudeX([[0.125, -0.08], [0.14, -0.3], [0.1, -0.45], [-0.05, -0.45], [-0.115, -0.3], [-0.1, -0.08], [0.0, -0.03]], 0.22, { ...CER, bevel: 0.025 });
  m.box(0.014, 0.3, 0.03, { ...GOLD, p: [s * 0.135, -0.26, 0.07], bevel: 0 });
  m.box(0.014, 0.16, 0.02, { ...CYAN, p: [s * 0.136, -0.26, -0.01], bevel: 0 });
  // tasset hanging over the hip
  m.box(0.04, 0.24, 0.28, { ...CER, p: [s * 0.15, -0.1, 0.0], r3: [0, 0, s * 0.12], bevel: 0.012 });
  m.box(0.046, 0.03, 0.285, { ...GOLD, p: [s * 0.165, -0.225, 0], r3: [0, 0, s * 0.12], bevel: 0 });
  m.cyl(0.07, 0.07, 0.15, { ...GRAPH, p: [0, -L1, 0], r3: [0, 0, PI / 2], seg: 8 });
}

function wardenShin(m, s) {
  // knee cop: rounded with a gold rim and a gold point
  m.sphere(0.11, { ...GOLD, p: [0, 0.0, 0.07], s: [1.0, 1.1, 0.75], seg: 10, segV: 7 });
  m.torus(0.095, 0.017, { ...CER, p: [0, 0, 0.105], s: [1, 1.1, 1], seg: 12, segT: 3 });
  m.cone(0.04, 0.11, { ...GOLD, p: [0, 0.14, 0.1], r3: [0.25, 0, 0], seg: 4 });
  // greave with a calf
  m.extrudeX([[0.1, -0.06], [0.105, -0.3], [0.08, -0.48], [-0.07, -0.48], [-0.125, -0.3], [-0.155, -0.14], [-0.08, -0.04]], 0.21, { ...CER, bevel: 0.03 });
  m.box(0.028, 0.25, 0.012, { ...CYAN, p: [0, -0.26, 0.137], bevel: 0 });
  m.box(0.235, 0.035, 0.2, { ...GOLD, p: [0, -0.47, 0.0], bevel: 0 });
  rod(m, [0, -0.08, -0.13], [0, -0.42, -0.1], 0.025, GRAPH);
  m.cyl(0.06, 0.06, 0.14, { ...GRAPH, p: [0, -W.L2, 0], r3: [0, 0, PI / 2], seg: 8 });
}

function wardenFoot(m) {
  const y0 = -W.ANK;
  m.extrudeX([[-0.13, y0 + 0.02], [0.27, y0 + 0.02], [0.31, y0 + 0.06], [0.2, y0 + 0.12], [0.06, y0 + 0.17], [-0.1, y0 + 0.16], [-0.15, y0 + 0.08]], 0.2, { ...CER, bevel: 0.025 });
  m.extrudeX([[0.17, y0 + 0.02], [0.32, y0 + 0.02], [0.33, y0 + 0.05], [0.22, y0 + 0.1]], 0.22, { ...GOLD, bevel: 0.015 });
  m.box(0.23, 0.035, 0.5, { ...DARK, p: [0, y0 + 0.018, 0.07], bevel: 0 });
  m.sphere(0.065, { ...GRAPH, seg: 6, segV: 4 });
  m.cone(0.03, 0.08, { ...GOLD, p: [0, y0 + 0.07, -0.18], r3: [-PI / 2, 0, 0], seg: 5 });
}

function wardenTorso(m) {
  // abdomen: graphite core with two ceramic bands
  m.cyl(0.14, 0.14, 0.2, { ...GRAPH, p: [0, 0.08, 0], seg: 10, open: true });
  m.cyl(0.165, 0.18, 0.05, { ...CER, p: [0, 0.03, 0], s: [1, 1, 0.8], seg: 12 });
  m.cyl(0.18, 0.195, 0.05, { ...IVO, p: [0, 0.1, 0], s: [1, 1, 0.8], seg: 12 });
  // breastplate: a V-tapered lathe, flattened front to back
  m.lathe([[0.15, 0.12], [0.2, 0.19], [0.27, 0.29], [0.32, 0.41], [0.335, 0.52], [0.3, 0.61], [0.2, 0.68], [0.09, 0.71]], { ...CER, s: [1, 1, 0.72], seg: 16 });
  // gold V trim framing the lamp, keel ridge
  m.sym((s) => {
    strut(m, [s * 0.24, 0.6, 0.17], [s * 0.06, 0.33, 0.235], 0.03, { ...GOLD }, 0.02);
    strut(m, [s * 0.27, 0.3, 0.17], [s * 0.1, 0.22, 0.165], 0.022, { ...CYAN }, 0.012);
    m.sphere(0.1, { ...GRAPH, p: [s * 0.35, 0.57, 0], seg: 8, segV: 5 });
  });
  m.box(0.03, 0.12, 0.03, { ...GOLD, p: [0, 0.27, 0.205], r3: [0.35, 0, 0], bevel: 0 });
  // lamp housing (the glowing lens itself uses lampMat)
  m.cyl(0.105, 0.115, 0.07, { ...IVO, p: [0, 0.44, 0.215], r3: [PI / 2, 0, 0], seg: 16 });
  m.torus(0.09, 0.02, { ...GOLD, p: [0, 0.44, 0.252], seg: 16, segT: 4 });
  // gorget + neck
  m.torus(0.12, 0.035, { ...GOLD, p: [0, 0.69, 0], r3: [PI / 2, 0, 0], s: [1, 0.85, 1], seg: 14, segT: 4 });
  m.cyl(0.07, 0.08, 0.14, { ...GRAPH, p: [0, 0.76, 0], seg: 8, open: true });
  // back: lantern pack
  m.box(0.38, 0.38, 0.15, { ...CER, p: [0, 0.45, -0.24], r3: [0.08, 0, 0] });
  m.box(0.4, 0.04, 0.17, { ...GOLD, p: [0, 0.27, -0.235], bevel: 0 });
  m.sym((s) => {
    m.box(0.03, 0.22, 0.012, { ...CYAN, p: [s * 0.12, 0.46, -0.322], r3: [0.08, 0, 0], bevel: 0 });
    m.cyl(0.04, 0.05, 0.1, { ...GRAPH, p: [s * 0.13, 0.25, -0.3], seg: 8, open: true });
    m.cyl(0.035, 0.035, 0.012, { ...CYAN, p: [s * 0.13, 0.196, -0.3], seg: 8 });
    // swept lantern vanes
    m.box(0.035, 0.44, 0.15, { ...CER, p: [s * 0.24, 0.72, -0.34], r3: [-0.3, 0, -s * 0.55], bevel: 0.012 });
    m.box(0.04, 0.44, 0.03, { ...GOLD, p: [s * 0.24, 0.72, -0.265], r3: [-0.3, 0, -s * 0.55], bevel: 0 });
    m.box(0.012, 0.26, 0.04, { ...CYAN, p: [s * 0.259, 0.72, -0.34], r3: [-0.3, 0, -s * 0.55], bevel: 0 });
  });
  // the lantern: gold base, four bars, cap, finial (crystal uses lampMat)
  m.cyl(0.1, 0.11, 0.05, { ...GOLD, p: [0, 0.66, -0.3], seg: 12 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4;
    m.box(0.02, 0.26, 0.02, { ...GOLD, p: [Math.cos(a) * 0.085, 0.8, -0.3 + Math.sin(a) * 0.085], bevel: 0 });
  }
  m.cone(0.11, 0.09, { ...GOLD, p: [0, 0.975, -0.3], seg: 12 });
  m.sphere(0.025, { ...GOLD, p: [0, 1.03, -0.3], seg: 6, segV: 4 });
}

// Keeled faceplate: two plates angled back from a central ridge at z = KEEL.z. faceAt(s, x, y, z) maps a point
// in a half-plate's frame (x across, z out of the face) into head space.
const KEEL = { z: 0.205, a: 0.46, w: 0.12 };
function faceAt(s, x, y, z) {
  const th = s * KEEL.a, c = Math.cos(th), sn = Math.sin(th);
  const lx = -s * KEEL.w / 2, lz = 0.045; // the inner front edge of the half-plate
  const px = -(lx * c + lz * sn), pz = KEEL.z - (-lx * sn + lz * c);
  return { p: [px + x * c + z * sn, y, pz - x * sn + z * c], r3: [0, th, 0] };
}
function wardenHead(m) {
  // great helm: tall rounded shell, a keeled ivory faceplate with a glowing T-visor, a swept gold crest
  m.sphere(0.15, { ...CER, p: [0, 0.13, -0.015], s: [0.88, 1.12, 1.0], seg: 14, segV: 9 });
  m.sym((s) => {
    const F = faceAt(s, 0, 0, 0);
    m.extrudeX([[-0.03, -0.0], [0.03, 0.03], [0.03, 0.21], [0.0, 0.265], [-0.03, 0.275]], KEEL.w, { ...IVO, bevel: 0.015, ...F });
    const D = faceAt(s, s * 0.005, 0.15, 0.04);
    m.box(0.1, 0.042, 0.02, { ...DARK, bevel: 0, ...D });
    m.box(0.04, 0.13, 0.13, { ...CER, p: [s * 0.122, 0.07, 0.04], r3: [0.08, s * 0.3, 0], bevel: 0.01 });
    m.cyl(0.045, 0.045, 0.03, { ...GOLD, p: [s * 0.13, 0.15, -0.03], r3: [0, 0, PI / 2], seg: 8 });
    m.cyl(0.022, 0.022, 0.034, { ...CYAN, p: [s * 0.134, 0.15, -0.03], r3: [0, 0, PI / 2], seg: 8 });
  });
  m.box(0.034, 0.1, 0.03, { ...DARK, p: [0, 0.075, KEEL.z - 0.005], bevel: 0 });
  m.box(0.026, 0.1, 0.03, { ...GOLD, p: [0, 0.225, KEEL.z - 0.01], r3: [-0.3, 0, 0], bevel: 0 });
  m.extrudeX([[0.17, 0.25], [0.05, 0.35], [-0.12, 0.365], [-0.3, 0.21], [-0.12, 0.27], [0.0, 0.29]], 0.04, { ...GOLD, bevel: 0.012 });
}

/** Dome cap of a sphere (radius r, scale sc, cut at polar angle th) tilted about Z, with a gold rim torus. */
function domeRim(m, r, sc, th, c, tilt, o, rim, segs = [14, 7]) {
  m.sphere(r, { ...o, p: c, s: sc, r3: [0, 0, tilt], thetaLen: th, seg: segs[0], segV: segs[1] });
  const y = r * Math.cos(th) * sc[1], rr = r * Math.sin(th);
  m.torus(rr, rim.t, { ...rim.o, p: [c[0] - y * Math.sin(tilt), c[1] + y * Math.cos(tilt), c[2]], s: [sc[0], sc[2], 1], r3: [PI / 2, 0, tilt], order: 'ZXY', seg: segs[0] + 2, segT: 3 });
}
function wardenPauldron(m, s) {
  // big layered shoulder shell, tilted outward, gold-rimmed
  const tilt = -s * 0.32;
  domeRim(m, 0.23, [1.12, 0.9, 1.1], 1.75, [s * 0.035, -0.01, 0], tilt, CER, { t: 0.026, o: GOLD });
  domeRim(m, 0.19, [1.0, 0.8, 1.0], 1.5, [s * 0.11, -0.12, 0], -s * 0.75, IVO, { t: 0.018, o: GOLD }, [12, 5]);
  m.sphere(0.03, { ...CYAN, p: [s * 0.215, 0.08, 0.0], seg: 6, segV: 4 });
  m.box(0.016, 0.035, 0.22, { ...GOLD, p: [s * 0.12, 0.17, 0], r3: [0, 0, tilt], bevel: 0 });
}

function wardenUpperArm(m, s) {
  m.sphere(0.085, { ...GRAPH, seg: 8, segV: 6 });
  m.cyl(0.085, 0.075, 0.24, { ...CER, p: [0, -0.18, 0], seg: 10 });
  m.cyl(0.08, 0.08, 0.03, { ...GOLD, p: [0, -0.3, 0], seg: 10, open: true });
  m.sphere(0.068, { ...GRAPH, p: [0, -W.UA, 0], seg: 8, segV: 6 });
  m.sphere(0.05, { ...GOLD, p: [0, -W.UA, -0.05], s: [1, 1, 0.7], seg: 6, segV: 4 });
}

function wardenForearm(m, s) {
  m.cyl(0.072, 0.088, 0.27, { ...CER, p: [0, -0.15, 0], seg: 10 });
  m.cyl(0.092, 0.092, 0.035, { ...GOLD, p: [0, -0.28, 0], seg: 10, open: true });
  m.box(0.022, 0.17, 0.012, { ...CYAN, p: [0, -0.15, 0.084], bevel: 0 });
  m.box(0.1, 0.1, 0.12, { ...GRAPH, p: [0, -W.FA, 0], bevel: 0.015 });
}

// Light-lance, built along +Z from the grip (z = 0). Muzzle at z = 1.5.
function wardenLance(m) {
  m.cyl(0.034, 0.034, 0.38, { ...GRAPH, p: [0, 0, -0.07], r3: [PI / 2, 0, 0], seg: 8 });
  m.sphere(0.05, { ...GOLD, p: [0, 0, -0.28], seg: 8, segV: 5 });
  // gold vamplate (the hand guard), flared back toward the hand
  m.lathe([[0.035, 0], [0.18, 0.03], [0.185, 0.07], [0.075, 0.25], [0.05, 0.27]], { ...GOLD, p: [0, 0, 0.11], r3: [PI / 2, 0, 0], seg: 14 });
  // shaft, collars and cyan rails
  m.cyl(0.045, 0.075, 0.86, { ...CER, p: [0, 0, 0.75], r3: [PI / 2, 0, 0], seg: 10 });
  for (const [z, r] of [[0.44, 0.08], [0.8, 0.066], [1.14, 0.054]]) m.cyl(r, r, 0.04, { ...GOLD, p: [0, 0, z], r3: [PI / 2, 0, 0], seg: 10, open: true });
  m.sym((s) => m.box(0.02, 0.02, 0.62, { ...CYAN, p: [s * 0.062, 0, 0.78], r3: [0, s * 0.03, 0], bevel: 0 }));
  m.box(0.02, 0.02, 0.62, { ...CYAN, p: [0, 0.062, 0.78], r3: [-0.03, 0, 0], bevel: 0 });
  // emitter crown + crystal spearhead
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + PI / 2;
    m.cone(0.026, 0.2, { ...GOLD, p: [Math.cos(a) * 0.062, Math.sin(a) * 0.062, 1.24], r3: [PI / 2, 0, 0], seg: 4 });
  }
  m.cone(0.06, 0.36, { ...LENS, p: [0, 0, 1.36], r3: [PI / 2, 0, 0], seg: 6 });
  m.cone(0.06, 0.08, { ...LENS, p: [0, 0, 1.14], r3: [-PI / 2, 0, 0], seg: 6 });
}

// Heater shield, canonical frame: face +X, top +Y, width along Z.
const SHIELD_OUTLINE = [[-0.3, 0.44], [0.3, 0.44], [0.315, 0.06], [0.26, -0.2], [0.15, -0.4], [0, -0.56], [-0.15, -0.4], [-0.26, -0.2], [-0.315, 0.06]];
function wardenShield(m) {
  m.extrudeX(SHIELD_OUTLINE, 0.06, { ...CER, bevel: 0.025 });
  m.extrudeX(SHIELD_OUTLINE.map(([z, y]) => [z * 1.1, y * 1.07 - 0.006]), 0.045, { ...GOLD, p: [-0.015, 0, 0], bevel: 0.015 });
  // raised ivory centre panel framed in gold + gold lantern sigil (the emblem glass uses shieldMat)
  m.extrudeX(SHIELD_OUTLINE.map(([z, y]) => [z * 0.68, y * 0.73 + 0.02]), 0.02, { ...GOLD, p: [0.038, 0, 0], bevel: 0.008 });
  m.extrudeX(SHIELD_OUTLINE.map(([z, y]) => [z * 0.62, y * 0.68 + 0.02]), 0.02, { ...IVO, p: [0.046, 0, 0], bevel: 0.01 });
  m.torus(0.1, 0.022, { ...GOLD, p: [0.07, 0.12, 0], r3: [0, PI / 2, 0], seg: 16, segT: 3 });
  m.box(0.02, 0.5, 0.035, { ...GOLD, p: [0.068, -0.08, 0], bevel: 0 });
  m.box(0.02, 0.035, 0.36, { ...GOLD, p: [0.068, 0.12, 0], bevel: 0 });
  // ivory back plate, straps / mount
  m.extrudeX(SHIELD_OUTLINE.map(([z, y]) => [z * 0.98, y * 0.98]), 0.02, { ...IVO, p: [-0.05, 0, 0], bevel: 0.01 });
  m.box(0.08, 0.16, 0.36, { ...GRAPH, p: [-0.09, 0.0, 0] });
}

function wardenEmblem(m) {
  m.cyl(0.075, 0.075, 0.02, { c: 0xffffff, p: [0.073, 0.12, 0], r3: [0, 0, PI / 2], seg: 16 });
  m.sym((s) => m.box(0.012, 0.16, 0.022, { c: 0xffffff, p: [0.066, -0.17, s * 0.06], r3: [s * 0.25, 0, 0], bevel: 0 }));
}

function wardenLampGlow(m) {
  m.sphere(0.075, { c: 0xffffff, p: [0, 0.44, 0.252], s: [1, 1, 0.6], seg: 14, segV: 10 });
}
function wardenVisor(m) {
  m.sym((s) => m.box(0.1, 0.024, 0.012, { c: 0xffffff, bevel: 0, ...faceAt(s, s * 0.008, 0.15, 0.048) }));
  m.box(0.02, 0.085, 0.012, { c: 0xffffff, p: [0, 0.08, KEEL.z + 0.008], bevel: 0 });
}
function wardenLanternCrystal(m) {
  m.add(new THREE.OctahedronGeometry(0.075, 0), { c: 0xffffff, p: [0, 0.81, -0.3], s: [0.85, 1.6, 0.85] });
}

// Arm poses: flex (rotation.x, - = forward), twist (rotation.y), abd (outward), elbow (rotation.x), shield roll.
const recoilKick = (r) => r * r;
const POSE = {
  lanceCarry: { flex: -0.12, twist: 0, abd: 0.12, elbow: -1.95 },
  lanceAim: { flex: -0.42, twist: 0, abd: 0.08, elbow: -1.15 },
  lanceBrace: { flex: 0.15, twist: 0.1, abd: 0.15, elbow: -2.35 },
  lanceFlare: { flex: -0.3, twist: 0.35, abd: 1.6, elbow: -0.4 },
  shieldCarry: { flex: -0.25, twist: 0, abd: 0.2, elbow: -1.25, roll: 0 },
  shieldBulwark: { flex: -1.23, twist: -1.71, abd: -0.45, elbow: -1.38, roll: 0.63 }, // fitted numerically: face forward, upright
  shieldFlare: { flex: -0.3, twist: -0.35, abd: 1.6, elbow: -0.4, roll: 0.5 },
};

function warden(mat) {
  const root = new THREE.Group();
  const hips = group(root, 0, W.H0, 0);
  hips.add(mesh(geo('al-w-pelvis', wardenPelvis), mat));
  const tabard = group(hips, 0, 0.1, 0.165);
  tabard.add(mesh(geo('al-w-tabard', wardenTabard), mat));
  const legs = [];
  for (const side of [1, -1]) {
    const thigh = group(hips, side * W.HX, 0, 0);
    thigh.add(mesh(geo('al-w-thigh' + side, (m) => wardenThigh(m, side)), mat));
    const shin = group(thigh, 0, -W.L1, 0);
    shin.add(mesh(geo('al-w-shin' + side, (m) => wardenShin(m, side)), mat));
    const foot = group(shin, 0, -W.L2, 0);
    foot.add(mesh(geo('al-w-foot', wardenFoot), mat));
    legs.push({ thigh, shin, foot, side });
  }
  const lampMat = glowMaterial(0xfff1cf, 0xffc24a, 2.5);
  const shieldMat = glowMaterial(0xd8fbff, 0x5fe8ff, 1.6);

  const body = group(hips, 0, 0.12, 0);
  const torso = group(body);
  torso.add(mesh(geo('al-w-torso', wardenTorso), mat));
  torso.add(mesh(geo('al-w-lampglow', wardenLampGlow), lampMat, false));
  torso.add(mesh(geo('al-w-lantern', wardenLanternCrystal), lampMat, false));
  // where the game hangs the hero PointLight: high and ~1.6 ahead of the chest (like a lantern held out), so the
  // light pools on the ground in front without blowing out the lacquered armour it would otherwise sit against
  const lamp = node(torso, 0, 1.5, 1.6);
  const head = group(torso, 0, 0.8, 0.01);
  head.add(mesh(geo('al-w-head', wardenHead), mat));
  head.add(mesh(geo('al-w-visor', wardenVisor), lampMat, false));

  const arms = {};
  for (const side of [1, -1]) {
    const cap = group(torso, side * W.SH[0], W.SH[1], W.SH[2]);
    cap.add(mesh(geo('al-w-pauldron' + side, (m) => wardenPauldron(m, side)), mat));
    const upper = group(cap);
    upper.add(mesh(geo('al-w-upper' + side, (m) => wardenUpperArm(m, side)), mat));
    const elbow = group(upper, 0, -W.UA, 0);
    elbow.add(mesh(geo('al-w-fore' + side, (m) => wardenForearm(m, side)), mat));
    arms[side > 0 ? 'l' : 'r'] = { side, cap, upper, elbow };
  }
  // right hand (-X): the light-lance
  const lance = group(arms.r.elbow, 0, -W.FA, 0);
  lance.rotation.x = PI / 2;
  lance.add(mesh(geo('al-w-lance', wardenLance), mat));
  const muzzle = node(lance, 0, 0, 1.56);
  // left forearm (+X): the shield
  const shield = group(arms.l.elbow, 0.13, -0.17, 0);
  shield.rotation.order = 'YXZ';
  shield.rotation.x = PI / 2;
  shield.add(mesh(geo('al-w-shield', wardenShield), mat));
  shield.add(mesh(geo('al-w-emblem', wardenEmblem), shieldMat, false));

  // --- animation state
  const st = { phase: 0, walk: 0, aim: 0, rec: 0, flare: 9, bulwark: 9, prevAbility: null, hipY: W.H0, t: 0 };
  const tgt = { z: 0, y: 0, psi: 0 };
  const DUTY = 0.6;

  function footTarget(ph, S, lift, w) {
    let z, y = 0, psi = 0;
    if (ph < DUTY) {
      const u = ph / DUTY;
      z = S * (0.5 - u);
      if (u < 0.14) psi = -0.2 * (1 - u / 0.14) * w;
      else if (u > 0.76) psi = 0.5 * ((u - 0.76) / 0.24) ** 2 * w;
    } else {
      const v = (ph - DUTY) / (1 - DUTY);
      z = S * (-0.5 + v - Math.sin(2 * PI * v) / (2 * PI));
      y = lift * Math.sin(PI * Math.pow(v, 0.8));
      psi = lerp(0.5, -0.2, smooth(0, 0.9, v)) * w;
    }
    if (psi > 0) {
      y += 0.24 * Math.sin(psi);
      z += 0.24 * (1 - Math.cos(psi));
    } else {
      y += 0.13 * Math.sin(-psi);
    }
    tgt.z = z;
    tgt.y = y;
    tgt.psi = psi;
    return tgt;
  }

  function solveLeg(L, z, ay, psi, hipY) {
    // 2-bone IK in the sagittal plane of the hips; knee bends forward
    const dz = z, dy = ay - hipY;
    let d = Math.hypot(dz, dy);
    const dmax = (W.L1 + W.L2) * 0.999;
    d = clamp(d, 0.2, dmax);
    const a = Math.atan2(dz, -dy);
    const b = Math.acos(clamp((W.L1 * W.L1 + d * d - W.L2 * W.L2) / (2 * W.L1 * d), -1, 1));
    const p1 = a + b;
    const kz = W.L1 * Math.sin(p1), ky = -W.L1 * Math.cos(p1);
    const tz = Math.sin(a) * d, ty = -Math.cos(a) * d;
    const p2 = Math.atan2(tz - kz, -(ty - ky));
    L.thigh.rotation.x = -p1;
    L.shin.rotation.x = -(p2 - p1);
    L.foot.rotation.x = psi + p2;
  }

  function setArm(A, P, swing) {
    const s = A.side;
    const fx = P.flex + swing;
    A.cap.rotation.set(fx * 0.3, 0, s * P.abd * 0.45);
    A.upper.rotation.set(fx * 0.7, P.twist * s, s * P.abd * 0.55);
    A.elbow.rotation.x = P.elbow;
  }
  const mixPose = (a, b, t, out) => {
    for (const k in a) out[k] = lerp(a[k], b[k] ?? a[k], t);
    return out;
  };
  const pl = {}, pr = {}, tmpA = {}, tmpB = {};

  function tick(dt, state = {}) {
    dt = Math.min(dt, 0.1);
    st.t = state.t ?? st.t + dt;
    const t = st.t;
    const speed = Math.max(0, state.speed || 0);
    // abilities trigger on their cast frame
    if (state.ability && state.ability !== st.prevAbility) {
      if (state.ability === 'flare') st.flare = 0;
      if (state.ability === 'bulwark') st.bulwark = 0;
    }
    st.prevAbility = state.ability || null;
    st.flare += dt;
    st.bulwark += dt;
    if (state.shielding) st.bulwark = Math.min(st.bulwark, 0.5);
    const fw = st.flare < 0.1 ? smooth(0, 0.1, st.flare) : 1 - smooth(0.55, 1.4, st.flare);
    const bw = st.bulwark < 0.22 ? smooth(0, 0.22, st.bulwark) : 1 - smooth(1.9, 2.5, st.bulwark);
    if (state.firing) st.rec = 1;
    st.rec = damp(st.rec, 0, 9, dt);
    st.aim = damp(st.aim, state.aiming || state.firing ? 1 : 0, 7, dt);

    // --- gait
    st.walk = damp(st.walk, smooth(0.05, 0.6, speed), 6, dt);
    const w = st.walk;
    const f = clamp(0.55 + 0.34 * speed, 0.55, 2.4); // cycles per second
    st.phase = (st.phase + f * dt * smooth(0.0, 0.15, w)) % 1;
    const S = Math.min(speed * DUTY / f, 1.25) * w;
    const lift = (0.1 + 0.06 * Math.min(speed / 3, 1)) * w;
    const crouch = 0.1 * bw + 0.05 * fw * (st.flare < 0.25 ? 1 : 0);
    let hipT = W.H0 - crouch;
    const foot = [];
    for (const L of legs) {
      const ph = (st.phase + (L.side > 0 ? 0 : 0.5)) % 1;
      const F = footTarget(ph, S, lift, w);
      const r = { z: F.z, y: F.y + W.ANK, psi: F.psi, stance: ph < DUTY };
      foot.push(r);
      if (r.stance) hipT = Math.min(hipT, Math.sqrt(Math.max(0, (0.985 * (W.L1 + W.L2)) ** 2 - r.z * r.z)) + r.y);
    }
    const breathe = Math.sin(t * 1.7) * 0.012 * (1 - w);
    st.hipY = damp(st.hipY, hipT, 20, dt);
    const ph0 = st.phase * 2 * PI;
    const sway = 0.035 * Math.sin(ph0 + 0.4) * w;
    hips.position.set(sway, st.hipY + breathe * 0.4, 0);
    hips.rotation.set(0, -0.07 * Math.cos(ph0) * w, 0);
    tabard.rotation.x = -0.1 * w - 0.06 * Math.sin(ph0 * 2) * w - 0.05 * recoilKick(st.rec) + 0.15 * fw;
    for (let i = 0; i < legs.length; i++) {
      const L = legs[i], r = foot[i];
      solveLeg(L, r.z, r.y, r.psi, st.hipY + breathe * 0.4);
      L.thigh.rotation.z = -sway / 1.05;
      L.foot.rotation.z = sway / 1.05;
    }
    // --- upper body
    const recoil = st.rec;
    torso.position.set(0, breathe + 0.01 * Math.cos(ph0 * 2) * w, 0);
    torso.rotation.set(
      0.07 * w + 0.12 * bw - 0.2 * fw - 0.04 * recoil,
      0.07 * Math.cos(ph0) * w * 0.85 - 0.08 * recoil,
      -0.025 * Math.sin(ph0 + 0.4) * w
    );
    head.rotation.set(-0.06 * w - 0.12 * bw + 0.3 * fw * -1 + 0.03 * Math.sin(t * 0.9), 0.18 * Math.sin(t * 0.37) * (1 - st.aim) * (1 - w) * (1 - bw), 0);
    // arms: walk swing opposite to the legs, damped while aiming / posing
    const swing = Math.cos(ph0) * 0.32 * w;
    mixPose(POSE.lanceCarry, POSE.lanceAim, st.aim, tmpA);
    mixPose(tmpA, POSE.lanceBrace, bw, tmpB);
    mixPose(tmpB, POSE.lanceFlare, fw, pr);
    pr.flex += recoil * 0.22;
    pr.elbow -= recoil * 0.28;
    setArm(arms.r, pr, swing * 0.5 * (1 - st.aim) * (1 - bw) * (1 - fw) + 0.015 * Math.sin(t * 1.7));
    mixPose(POSE.shieldCarry, POSE.shieldBulwark, bw, tmpA);
    mixPose(tmpA, POSE.shieldFlare, fw, pl);
    setArm(arms.l, pl, -swing * 0.6 * (1 - bw) * (1 - fw) + 0.015 * Math.sin(t * 1.7 + 1));
    shield.rotation.y = pl.roll;
    lance.position.y = -W.FA + recoil * 0.13;
    // glow
    const flash = st.flare < 1.5 ? Math.exp(-st.flare * 3.2) : 0;
    lampMat.emissiveIntensity = 2.5 + 0.25 * Math.sin(t * 2.3) + 3.2 * bw + 9 * flash + 1.2 * recoil;
    shieldMat.emissiveIntensity = 1.6 + 4.5 * bw + 0.4 * Math.sin(t * 3.1) * bw;
  }
  tick(0, {});

  return {
    root,
    hips,
    tabard,
    body,
    torso,
    head,
    legs,
    arms,
    lance,
    turret: null,
    muzzles: [muzzle],
    recoil: [],
    shield,
    shieldMat,
    lampMat,
    lamp,
    radius: 0.62,
    height: 2.6,
    topY: 2.6,
    tick,
  };
}

// ===========================================================================
// shared vehicle helpers
// ===========================================================================
/** Stadium (racetrack) side profile [[z,y]] for a tread belt: straights from z0 to z1, end radius r about y = yc. */
function stadium(z0, z1, r, yc, n = 7) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = -PI / 2 + (i / n) * PI;
    pts.push([z1 + Math.cos(a) * r, yc + Math.sin(a) * r]);
  }
  for (let i = 0; i <= n; i++) {
    const a = PI / 2 + (i / n) * PI;
    pts.push([z0 + Math.cos(a) * r, yc + Math.sin(a) * r]);
  }
  return pts;
}
/** Tread cleats on the outer face of both belts' lower run (one mesh; shifted by tick to show motion). */
function cleatRun(m, x, z0, z1, sp, y, w, h) {
  m.sym((s) => {
    for (let z = z0; z <= z1 + 1e-6; z += sp) m.box(w, h, sp * 0.42, { ...GRAPH, c: 0x3a3e45, p: [s * x, y, z], bevel: 0 });
  });
}
/** A small Lantern lens gun: twin barrels along +Z with gold collars and cyan lens tips (local frame). */
function lensBarrels(m, x, y, z0, len, r, n = 2, gap = 0.08) {
  for (let i = 0; i < n; i++) {
    const bx = x + (n > 1 ? (i - (n - 1) / 2) * gap : 0);
    m.cyl(r, r * 1.15, len, { ...CER, p: [bx, y, z0 + len / 2], r3: [PI / 2, 0, 0], seg: 8 });
    m.cyl(r * 1.45, r * 1.45, len * 0.12, { ...GOLD, p: [bx, y, z0 + len * 0.86], r3: [PI / 2, 0, 0], seg: 8 });
    m.cyl(r * 0.9, r * 0.9, 0.03, { ...LENS, e: 1.4, p: [bx, y, z0 + len + 0.01], r3: [PI / 2, 0, 0], seg: 8 });
  }
}

// ===========================================================================
// 2. THE ARK-CRAWLER — tracked land-ship carrying the Lantern Core (Act II)
//    ~6.6 long x 3.7 wide x 3.9 tall. Forward +Z (the bridge end).
// ===========================================================================
const CRW = { TX: 1.46, TW: 0.62, TZ: 2.42, TR: 0.53, TY: 0.56, CZ: -0.85, CY: 2.22, SPZ: 0.42, CSP: 0.36 };

function crawlerHull(m) {
  const { TX, TW, TZ, TR, TY, CZ } = CRW;
  // belly between the tracks
  m.box(2.3, 0.78, 5.5, { ...GRAPH, p: [0, 0.8, 0] });
  m.sym((s) => {
    const x = s * TX;
    // tread belt, road-wheel discs, skirt
    m.extrudeX(stadium(-TZ, TZ, TR, TY), TW, { ...RUBBER, p: [x, 0, 0], bevel: 0.03 });
    for (let i = 0; i < 7; i++) {
      const z = -2.1 + i * 0.7;
      m.cyl(0.27, 0.27, 0.05, { ...GRAPH, c: 0x3a3e45, p: [s * (TX + TW / 2 + 0.02), 0.38, z], r3: [0, 0, PI / 2], seg: 12 });
      m.cyl(0.12, 0.12, 0.07, { ...GOLD, p: [s * (TX + TW / 2 + 0.03), 0.38, z], r3: [0, 0, PI / 2], seg: 8 });
    }
    m.extrudeX([[-2.85, 0.66], [2.6, 0.66], [3.0, 0.98], [2.95, 1.32], [-3.0, 1.32], [-3.12, 0.98]], 0.07, { ...CER, p: [s * 1.82, 0, 0], bevel: 0.025 });
    m.box(0.09, 0.05, 5.4, { ...GOLD, p: [s * 1.83, 0.67, -0.07], bevel: 0 });
    m.box(0.02, 0.045, 4.6, { ...CYAN, p: [s * 1.868, 1.02, -0.1], bevel: 0 });
    for (const z of [-2.2, -0.75, 0.75, 2.2]) m.box(0.03, 0.4, 0.05, { ...GOLD, p: [s * 1.866, 1.0, z], bevel: 0 });
  });
  // ship hull: pointed bow (top-down), raised forecastle, broad gold sheer band, ivory deck
  const HULL = [[-1.66, -3.02], [1.66, -3.02], [1.72, -1.0], [1.7, 1.75], [1.28, 2.75], [0.0, 3.42], [-1.28, 2.75], [-1.7, 1.75], [-1.72, -1.0]];
  const grow = (o, dx, dz) => o.map(([x, z]) => [x + Math.sign(x) * dx, z + (z > 0 ? dz : -dz) * (Math.abs(z) > 1 ? 1 : 0)]);
  m.extrudeX([[2.4, 0.5], [2.9, 0.6], [3.42, 1.2], [2.4, 1.2]], 2.3, { ...IVO, bevel: 0.04 });
  m.extrudeY(HULL, 0.78, { ...CER, p: [0, 1.15, 0], bevel: 0.06 });
  m.extrudeY(grow(HULL, 0.04, 0.03), 0.1, { ...GOLD, p: [0, 1.83, 0], bevel: 0.02 });
  m.extrudeY(grow(HULL, -0.1, -0.08), 0.04, { ...IVO, p: [0, 1.95, 0], bevel: 0.015 });
  const FORE = [[-1.5, 1.0], [1.5, 1.0], [1.56, 1.75], [1.15, 2.65], [0.0, 3.2], [-1.15, 2.65], [-1.56, 1.75]];
  m.extrudeY(FORE, 0.3, { ...CER, p: [0, 1.97, 0], bevel: 0.04 });
  m.extrudeY(grow(FORE, 0.03, 0.02), 0.06, { ...GOLD, p: [0, 2.22, 0], bevel: 0.015 });
  const hx = (z) => {
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = HULL[i === 0 ? 1 : i], [x1, z1] = HULL[i + 1] || HULL[4];
      if (i >= 1 && z >= z0 && z <= z1) return x0 + (x1 - x0) * ((z - z0) / (z1 - z0));
    }
    return 1.66;
  };
  m.sym((s) => {
    // ivory armour belt along the waterline, gold pilasters between the port groups
    m.box(0.05, 0.2, 4.5, { ...IVO, p: [s * 1.765, 1.29, -0.55], bevel: 0.015 });
    m.box(0.022, 0.035, 4.4, { ...CYAN, p: [s * 1.795, 1.3, -0.55], bevel: 0 });
    for (const z of [-2.75, -1.37, -0.05, 0.95]) m.box(0.03, 0.5, 0.06, { ...GOLD, p: [s * (hx(z) + 0.06), 1.55, z], bevel: 0 });
    // lit ports along the hull
    for (let z = -2.6; z <= 1.6; z += 0.34) {
      if (z > CRW.SPZ - 0.45 && z < CRW.SPZ + 0.45) continue;
      m.box(0.024, 0.15, 0.19, { ...WINDOW, p: [s * (hx(z) + 0.058), 1.57, z], bevel: 0 });
    }
    // bow: angled cyan chines, prow lamps
    const bz = 2.25, bx = 1.5;
    m.box(0.022, 0.035, 1.05, { ...CYAN, p: [s * (bx - 0.02), 1.3, 2.35], r3: [0, s * 0.68, 0], bevel: 0 });
    m.cyl(0.11, 0.13, 0.08, { ...GOLD, p: [s * 0.62, 1.52, 3.15], r3: [PI / 2 - 0.3, s * 0.5, 0], order: 'YXZ', seg: 10 });
    m.cyl(0.085, 0.085, 0.03, { ...LUMEN, p: [s * 0.645, 1.535, 3.19], r3: [PI / 2 - 0.3, s * 0.5, 0], order: 'YXZ', seg: 10 });
    // stern: exhaust lenses + tail lights
    m.cyl(0.2, 0.24, 0.14, { ...GOLD, p: [s * 0.75, 1.55, -3.12], r3: [PI / 2, 0, 0], seg: 12 });
    m.cyl(0.15, 0.15, 0.03, { ...LENS, e: 1.6, p: [s * 0.75, 1.55, -3.2], r3: [PI / 2, 0, 0], seg: 12 });
    m.box(0.3, 0.06, 0.03, { ...LUMEN, e: 1.8, p: [s * 1.3, 1.62, -3.09], bevel: 0 });
    // lantern posts ringing the core dais
    for (const dz of [-1.0, 1.0]) {
      const px = s * 1.32, pz = CZ + dz;
      m.cyl(0.03, 0.04, 0.78, { ...GOLD, p: [px, 2.37, pz], seg: 6 });
      m.cyl(0.08, 0.06, 0.05, { ...GOLD, p: [px, 2.78, pz], seg: 8 });
      m.add(new THREE.OctahedronGeometry(0.07, 0), { ...LUMEN, e: 2.8, p: [px, 2.88, pz], s: [1, 1.5, 1] });
      m.cone(0.08, 0.1, { ...GOLD, p: [px, 3.03, pz], seg: 8 });
    }
  });
  // gold ram keel and the Lantern sigil on the bow
  m.extrudeX([[2.6, 1.12], [3.55, 1.25], [3.5, 1.5], [2.9, 1.5]], 0.2, { ...GOLD, bevel: 0.02 });
  m.torus(0.17, 0.035, { ...GOLD, p: [0, 1.62, 3.42], r3: [-0.25, 0, 0], seg: 16, segT: 4 });
  m.sphere(0.1, { ...LUMEN, e: 2.8, p: [0, 1.62, 3.43], s: [1, 1, 0.6], seg: 10, segV: 6 });
  // bridge on the forecastle with a raked windscreen, lit side ports
  const BY = 0.28;
  m.extrudeX([[1.15, 1.97 + BY], [2.15, 1.97 + BY], [2.55, 2.25 + BY], [2.38, 2.7 + BY], [1.45, 2.8 + BY], [1.1, 2.55 + BY]], 1.9, { ...IVO, bevel: 0.05 });
  m.box(1.72, 0.5, 0.02, { ...GOLD, p: [0, 2.475 + BY, 2.52], r3: [-0.36, 0, 0], bevel: 0 });
  m.box(1.6, 0.4, 0.03, { ...WINDOW, e: 1.8, p: [0, 2.48 + BY, 2.54], r3: [-0.36, 0, 0], bevel: 0 });
  for (const x of [-0.4, 0.4]) m.box(0.04, 0.44, 0.04, { ...GOLD, p: [x, 2.48 + BY, 2.555], r3: [-0.36, 0, 0], bevel: 0 });
  m.sym((s) => {
    for (const z of [1.45, 1.75, 2.05]) m.box(0.02, 0.18, 0.2, { ...WINDOW, p: [s * 0.972, 2.5 + BY, z], bevel: 0 });
    m.box(0.02, 0.04, 1.2, { ...CYAN, p: [s * 0.972, 2.27 + BY, 1.75], bevel: 0 });
  });
  m.box(1.5, 0.06, 1.1, { ...GOLD, p: [0, 2.82 + BY, 1.75], bevel: 0.02 });
  // beacon mast (Kestrel's beacon)
  m.cyl(0.035, 0.05, 0.62, { ...GRAPH, p: [0, 3.45, 1.6], seg: 8 });
  m.box(0.5, 0.03, 0.03, { ...GRAPH, p: [0, 3.55, 1.6], bevel: 0 });
  m.sym((s) => m.sphere(0.04, { ...CYAN, p: [s * 0.25, 3.57, 1.6], seg: 6, segV: 4 }));
  m.sphere(0.09, { ...LUMEN, e: 3, p: [0, 3.84, 1.6], seg: 10, segV: 8 });
  m.cyl(0.11, 0.11, 0.03, { ...GOLD, p: [0, 3.75, 1.6], seg: 10 });
  // core cradle: drum, cyan ring, the cage of gold ribs and its crown
  m.cyl(1.12, 1.18, 0.14, { ...CER, p: [0, 2.07, CZ], seg: 24 });
  m.cyl(0.98, 1.04, 0.26, { ...GOLD, p: [0, 2.22, CZ], seg: 24 });
  m.torus(1.06, 0.035, { ...CYAN, p: [0, 2.15, CZ], r3: [PI / 2, 0, 0], seg: 28, segT: 4 });
  const RIB = [[0.94, 2.3], [1.08, 2.72], [1.0, 3.15], [0.7, 3.52], [0.34, 3.72]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + PI / 6;
    const P = RIB.map(([r, y]) => [Math.cos(a) * r, y, CZ + Math.sin(a) * r]);
    for (let k = 0; k < P.length - 1; k++) rod(m, P[k], P[k + 1], 0.06, { ...GOLD, seg: 6 }, 0.052);
    m.sphere(0.06, { ...GOLD, p: P[1], seg: 6, segV: 4 });
  }
  m.torus(1.04, 0.035, { ...GOLD, p: [0, 2.82, CZ], r3: [PI / 2, 0, 0], seg: 28, segT: 4 });
  m.torus(0.34, 0.05, { ...GOLD, p: [0, 3.72, CZ], r3: [PI / 2, 0, 0], seg: 16, segT: 4 });
  m.cone(0.1, 0.24, { ...GOLD, p: [0, 3.86, CZ], seg: 8 });
  // stern engine house with cyan radiator louvres
  m.extrudeX([[-3.0, 1.97], [-2.05, 1.97], [-1.95, 2.35], [-2.15, 2.5], [-2.9, 2.45]], 2.4, { ...CER, bevel: 0.04 });
  for (let i = 0; i < 6; i++) m.box(1.9, 0.02, 0.05, { ...CYAN, e: 1.6, p: [0, 2.52, -2.85 + i * 0.13], bevel: 0 });
  m.box(2.46, 0.05, 0.05, { ...GOLD, p: [0, 2.04, -2.0], bevel: 0 });
  // deck rails
  m.sym((s) => {
    for (let z = -1.9; z <= 0.9; z += 0.7) m.cyl(0.015, 0.015, 0.3, { ...GOLD, p: [s * 1.55, 2.17, z], seg: 4 });
    m.box(0.03, 0.03, 2.85, { ...GOLD, p: [s * 1.55, 2.32, -0.5], bevel: 0 });
  });
  // sponson rings for the two turrets
  m.sym((s) => {
    m.cyl(0.36, 0.4, 0.22, { ...GRAPH, p: [s * 1.5, 2.05, CRW.SPZ], seg: 14 });
    m.torus(0.37, 0.025, { ...GOLD, p: [s * 1.5, 2.16, CRW.SPZ], r3: [PI / 2, 0, 0], seg: 18, segT: 3 });
  });
}

function crawlerSprocket(m) {
  m.cyl(0.47, 0.47, CRW.TW + 0.06, { ...GRAPH, r3: [0, 0, PI / 2], seg: 12 });
  m.sym((s) => {
    m.cyl(0.2, 0.2, 0.04, { ...GOLD, p: [s * (CRW.TW / 2 + 0.04), 0, 0], r3: [0, 0, PI / 2], seg: 10 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2;
      m.box(0.035, 0.08, 0.3, { ...IVO, p: [s * (CRW.TW / 2 + 0.035), Math.sin(a) * 0.3, Math.cos(a) * 0.3], r3: [-a, 0, 0], bevel: 0 });
    }
  });
}

function crawlerCoreCrystal(m) {
  // a cluster of hexagonal Lumen prisms (own glowing material, flat-shaded facets)
  m.lathe([[0.001, 0], [0.36, 0.28], [0.4, 1.0], [0.001, 1.48]], { c: 0xffffff, seg: 6 });
  m.lathe([[0.001, 0], [0.2, 0.16], [0.22, 0.6], [0.001, 0.9]], { c: 0xffffff, seg: 6, p: [0.3, 0.12, 0.08], r3: [0.15, 0, -0.45] });
  m.lathe([[0.001, 0], [0.17, 0.14], [0.19, 0.5], [0.001, 0.76]], { c: 0xffffff, seg: 6, p: [-0.26, 0.1, -0.14], r3: [-0.2, 0.5, 0.5] });
  m.lathe([[0.001, 0], [0.13, 0.1], [0.14, 0.36], [0.001, 0.55]], { c: 0xffffff, seg: 6, p: [-0.05, 0.08, 0.3], r3: [0.55, 0, 0.1] });
}
function crawlerCoreShards(m) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    const r = 0.5, h = 0.32 + (i % 2) * 0.14;
    m.cone(0.09, h, { ...LGLASS, p: [Math.cos(a) * r, 0.12 + h / 2, Math.sin(a) * r], r3: [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45], seg: 5 });
  }
  m.torus(0.62, 0.02, { ...GOLD, p: [0, 0.7, 0], r3: [PI / 2 + 0.2, 0, 0], seg: 24, segT: 3 });
}

function crawlerTurret(m) {
  m.sphere(0.3, { ...CER, s: [1, 0.72, 1.1], thetaLen: 1.62, seg: 14, segV: 6 });
  m.torus(0.3, 0.025, { ...GOLD, p: [0, 0.0, 0], r3: [PI / 2, 0, 0], s: [1, 1.1, 1], seg: 16, segT: 3 });
  m.box(0.34, 0.12, 0.3, { ...IVO, p: [0, 0.12, 0.22], bevel: 0.03 });
  m.box(0.2, 0.03, 0.02, { ...CYAN, p: [0, 0.2, 0.375], bevel: 0 });
  lensBarrels(m, 0, 0.12, 0.3, 0.52, 0.04, 2, 0.15);
}

function crawler(mat) {
  const root = new THREE.Group();
  const body = group(root);
  body.add(mesh(geo('al-crawler', crawlerHull), mat));
  // tread cleats (shifted by tick) and the four sprockets
  const cleats = group(body);
  cleats.add(mesh(geo('al-crawler-cleats', (m) => cleatRun(m, CRW.TX + CRW.TW / 2 + 0.012, -CRW.TZ + 0.1, CRW.TZ - 0.1, CRW.CSP, 0.13, 0.03, 0.2)), mat, false));
  const sprockets = [];
  for (const s of [-1, 1])
    for (const z of [-CRW.TZ, CRW.TZ]) {
      const g = group(body, s * CRW.TX, CRW.TY, z);
      g.add(mesh(geo('al-crawler-sprocket', crawlerSprocket), mat));
      sprockets.push(g);
    }
  // the Lantern Core
  const coreMat = glowMaterial(0xffc764, 0xffae34, 1.6, true);
  const core = group(body, 0, CRW.CY, CRW.CZ);
  core.add(mesh(geo('al-crawler-crystal', crawlerCoreCrystal), coreMat, false));
  core.add(mesh(geo('al-crawler-shards', crawlerCoreShards), mat, false));
  const coreLight = node(core, 0, 0.75, 0);
  // the two defensive turrets on sponsons
  const turrets = [];
  for (const s of [1, -1]) {
    const yaw = group(body, s * 1.5, 2.16, CRW.SPZ);
    yaw.rotation.y = s * 0.12;
    yaw.add(mesh(geo('al-crawler-turret', crawlerTurret), mat));
    const muzzle = node(yaw, 0, 0.12, 0.86);
    turrets.push({ yaw, muzzle, side: s });
  }
  const st = { d: 0, t: 0 };
  function tick(dt, state = {}) {
    dt = Math.min(dt, 0.1);
    st.t = state.t ?? st.t + dt;
    const v = state.speed || 0;
    st.d += v * dt;
    cleats.position.z = -(st.d % CRW.CSP);
    for (const g of sprockets) g.rotation.x = st.d / 0.5;
    core.rotation.y += dt * (0.22 + 0.05 * v);
    const pulse = 0.5 + 0.5 * Math.sin(st.t * 2.1);
    coreMat.emissiveIntensity = 1.15 + 0.95 * pulse * pulse;
    core.position.y = CRW.CY + 0.04 * Math.sin(st.t * 1.05);
  }
  tick(0, {});
  return {
    root,
    body,
    core,
    coreMat,
    coreLight,
    turrets,
    turret: null,
    muzzles: turrets.map((t) => t.muzzle),
    recoil: [],
    wheels: [],
    sprockets,
    cleats,
    treads: true,
    radius: 3.2,
    height: 3.9,
    topY: 3.98,
    tick,
  };
}

// ===========================================================================
// 3. ASSAULT SQUADS (Act V)
// ===========================================================================
// --- Ranger: fast hover-bike scout, ~1.45 long
function rangerBike(m) {
  // fuselage, nose cowl, tail fin
  m.extrudeX([[-0.62, 0.3], [0.32, 0.27], [0.74, 0.36], [0.56, 0.47], [0.12, 0.5], [-0.28, 0.58], [-0.64, 0.5]], 0.3, { ...CER, bevel: 0.035 });
  m.box(0.08, 0.025, 0.66, { ...GOLD, p: [0, 0.52, 0.18], r3: [0.16, 0, 0], bevel: 0 });
  m.extrudeX([[-0.42, 0.56], [-0.62, 0.56], [-0.74, 0.78], [-0.6, 0.78]], 0.035, { ...CER, bevel: 0.01 });
  m.box(0.04, 0.025, 0.18, { ...GOLD, p: [0, 0.79, -0.67], bevel: 0 });
  m.box(0.02, 0.12, 0.03, { ...CYAN, p: [0, 0.68, -0.62], r3: [0.5, 0, 0], bevel: 0 });
  m.box(0.2, 0.03, 0.02, { ...CYAN, p: [0, 0.38, 0.775], r3: [0.4, 0, 0], bevel: 0 });
  // windscreen
  m.box(0.22, 0.12, 0.012, { ...LENS, p: [0, 0.57, 0.33], r3: [-0.9, 0, 0], bevel: 0 });
  m.sym((s) => {
    // hover nacelles: intake ring, thruster glow, under-pad
    m.cyl(0.11, 0.09, 0.95, { ...CER, p: [s * 0.25, 0.28, -0.05], r3: [PI / 2, 0, 0], seg: 10 });
    m.cyl(0.118, 0.118, 0.06, { ...GOLD, p: [s * 0.25, 0.28, 0.42], r3: [PI / 2, 0, 0], seg: 10, open: true });
    m.cyl(0.085, 0.085, 0.02, { ...DARK, p: [s * 0.25, 0.28, 0.43], r3: [PI / 2, 0, 0], seg: 10 });
    m.cone(0.035, 0.06, { ...GOLD, p: [s * 0.25, 0.28, 0.45], r3: [PI / 2, 0, 0], seg: 6 });
    m.cyl(0.075, 0.075, 0.02, { ...CYAN, e: 2.6, p: [s * 0.25, 0.28, -0.53], r3: [PI / 2, 0, 0], seg: 10 });
    m.box(0.12, 0.012, 0.6, { ...CYAN, p: [s * 0.25, 0.185, -0.05], bevel: 0 });
    m.box(0.012, 0.03, 0.6, { ...GOLD, p: [s * 0.36, 0.3, -0.05], bevel: 0 });
    // nose guns
    m.cyl(0.024, 0.03, 0.34, { ...GRAPH, p: [s * 0.12, 0.27, 0.62], r3: [PI / 2, 0, 0], seg: 6 });
    m.cyl(0.02, 0.02, 0.02, { ...CYAN, p: [s * 0.12, 0.27, 0.8], r3: [PI / 2, 0, 0], seg: 6 });
    // rider: arms to the bars
    rod(m, [s * 0.11, 0.78, -0.12], [s * 0.15, 0.62, 0.14], 0.03, { ...CER, seg: 6 });
    m.box(0.07, 0.05, 0.06, { ...GRAPH, p: [s * 0.15, 0.6, 0.17] });
  });
  // rider: hunched torso, helmet with a gold visor
  m.box(0.22, 0.26, 0.16, { ...CER, p: [0, 0.72, -0.2], r3: [0.75, 0, 0], bevel: 0.04 });
  m.box(0.16, 0.1, 0.06, { ...IVO, p: [0, 0.79, -0.3], r3: [0.75, 0, 0], bevel: 0.02 });
  m.sphere(0.085, { ...CER, p: [0, 0.86, -0.04], s: [0.95, 1, 1.1], seg: 10, segV: 7 });
  m.box(0.12, 0.03, 0.04, { ...LUMEN, e: 2.2, p: [0, 0.865, 0.04], bevel: 0 });
  m.box(0.02, 0.05, 0.16, { ...GOLD, p: [0, 0.94, -0.05], bevel: 0 });
  m.sym((s) => m.box(0.06, 0.12, 0.18, { ...GRAPH, p: [s * 0.13, 0.48, -0.25], r3: [0.5, 0, 0] }));
}
function ranger(mat) {
  const root = new THREE.Group(), body = group(root), chassis = group(body);
  chassis.add(mesh(geo('al-ranger', rangerBike), mat));
  const muzzles = [-1, 1].map((s) => node(chassis, s * 0.12, 0.27, 0.82));
  const st = { t: Math.random() * 10 };
  function tick(dt, state = {}) {
    st.t = state.t ?? st.t + dt;
    const v = clamp((state.speed || 0) / 5, 0, 1);
    chassis.position.y = 0.035 * Math.sin(st.t * 3.1) + 0.02;
    chassis.rotation.x = damp(chassis.rotation.x, 0.07 * v, 4, Math.min(dt, 0.1));
    chassis.rotation.z = 0.025 * Math.sin(st.t * 1.7);
  }
  tick(0, {});
  return { root, body, chassis, turret: null, muzzles, recoil: [], wheels: [], radius: 0.55, height: 0.95, topY: 0.98, tick };
}

// --- Bastion: heavy shielded hover-tank, ~2.25 long, turret
function bastionHull(m) {
  // hover skirt + glow
  m.box(1.42, 0.2, 2.06, { ...GRAPH, p: [0, 0.22, 0], bevel: 0.08 });
  m.box(1.2, 0.02, 1.8, { ...CYAN, e: 2.4, p: [0, 0.115, 0], bevel: 0 });
  // hull
  m.extrudeX([[-1.02, 0.28], [0.86, 0.28], [1.12, 0.44], [0.86, 0.68], [-0.92, 0.72], [-1.08, 0.54]], 1.24, { ...CER, bevel: 0.05 });
  m.box(1.0, 0.03, 1.2, { ...IVO, p: [0, 0.745, -0.2], bevel: 0.01 });
  m.sym((s) => {
    // flank shield panels: ivory, gold frame, cyan emitter edge
    m.box(0.07, 0.42, 1.5, { ...GOLD, p: [s * 0.69, 0.5, -0.05], bevel: 0.02 });
    m.box(0.06, 0.36, 1.42, { ...IVO, p: [s * 0.715, 0.5, -0.05], bevel: 0.02 });
    m.box(0.02, 0.04, 1.2, { ...CYAN, p: [s * 0.748, 0.6, -0.05], bevel: 0 });
    // frontal aegis plates (the plough)
    m.box(0.66, 0.46, 0.07, { ...GOLD, p: [s * 0.35, 0.47, 1.12], r3: [-0.35, s * 0.42, 0], bevel: 0.02 });
    m.box(0.6, 0.4, 0.06, { ...CER, p: [s * 0.355, 0.475, 1.135], r3: [-0.35, s * 0.42, 0], bevel: 0.02 });
    m.box(0.44, 0.03, 0.02, { ...CYAN, p: [s * 0.37, 0.56, 1.17], r3: [-0.35, s * 0.42, 0], bevel: 0 });
    m.box(0.08, 0.04, 0.03, { ...LUMEN, p: [s * 0.45, 0.37, 1.24], bevel: 0 });
    // stern thrusters
    m.cyl(0.1, 0.12, 0.1, { ...GOLD, p: [s * 0.35, 0.5, -1.1], r3: [PI / 2, 0, 0], seg: 10 });
    m.cyl(0.075, 0.075, 0.02, { ...CYAN, e: 2.6, p: [s * 0.35, 0.5, -1.16], r3: [PI / 2, 0, 0], seg: 10 });
  });
  m.cyl(0.42, 0.46, 0.08, { ...GOLD, p: [0, 0.76, -0.12], seg: 18 });
}
function bastionTurret(m) {
  m.extrudeX([[-0.5, 0.0], [0.34, 0.0], [0.5, 0.12], [0.36, 0.32], [-0.42, 0.33], [-0.55, 0.16]], 0.78, { ...CER, bevel: 0.04 });
  m.box(0.6, 0.03, 0.5, { ...IVO, p: [0, 0.35, -0.08], bevel: 0.01 });
  m.box(0.4, 0.03, 0.02, { ...CYAN, p: [0, 0.22, 0.52], r3: [0.6, 0, 0], bevel: 0 });
  m.sym((s) => m.box(0.02, 0.03, 0.5, { ...GOLD, p: [s * 0.4, 0.2, -0.02], bevel: 0 }));
  // main lens cannon
  m.cyl(0.075, 0.09, 0.85, { ...CER, p: [0, 0.16, 0.78], r3: [PI / 2, 0, 0], seg: 10 });
  for (const [z, r] of [[0.48, 0.11], [0.95, 0.1], [1.18, 0.12]]) m.cyl(r, r, 0.05, { ...GOLD, p: [0, 0.16, z], r3: [PI / 2, 0, 0], seg: 10 });
  m.sym((s) => m.box(0.014, 0.014, 0.55, { ...CYAN, p: [s * 0.083, 0.16, 0.8], bevel: 0 }));
  m.cyl(0.085, 0.085, 0.04, { ...LENS, e: 1.4, p: [0, 0.16, 1.22], r3: [PI / 2, 0, 0], seg: 10 });
  m.box(0.2, 0.08, 0.2, { ...GRAPH, p: [0, 0.16, 0.38] });
}
function bastion(mat) {
  const root = new THREE.Group(), body = group(root), chassis = group(body);
  chassis.add(mesh(geo('al-bastion', bastionHull), mat));
  const turret = group(chassis, 0, 0.8, -0.12);
  turret.add(mesh(geo('al-bastion-tur', bastionTurret), mat));
  const mz = node(turret, 0, 0.16, 1.28);
  const st = { t: Math.random() * 10 };
  function tick(dt, state = {}) {
    st.t = state.t ?? st.t + dt;
    chassis.position.y = 0.03 * Math.sin(st.t * 2.2) + 0.02;
    chassis.rotation.z = 0.012 * Math.sin(st.t * 1.4);
  }
  tick(0, {});
  return { root, body, chassis, turret, muzzles: [mz], recoil: [], wheels: [], radius: 1.1, height: 1.15, topY: 1.18, tick };
}

// --- Breaker: long-range siege walker with a large lens cannon, ~2.4 tall, four crawlLegs
const BRK = { HY: 1.2 };
function breakerHull(m) {
  const y = BRK.HY;
  m.extrudeX([[-0.62, y - 0.22], [0.5, y - 0.22], [0.68, y - 0.02], [0.5, y + 0.25], [-0.55, y + 0.3], [-0.72, y + 0.05]], 0.9, { ...CER, bevel: 0.05 });
  m.box(0.98, 0.05, 1.0, { ...GOLD, p: [0, y + 0.02, -0.03], bevel: 0.01 });
  m.box(0.5, 0.25, 0.5, { ...GRAPH, p: [0, y - 0.3, 0] });
  m.sym((s) => {
    m.box(0.02, 0.035, 0.8, { ...CYAN, p: [s * 0.462, y + 0.12, -0.05], bevel: 0 });
    for (const z of [0.4, -0.4]) m.sphere(0.13, { ...GRAPH, p: [s * 0.42, y - 0.08, z], seg: 8, segV: 6 });
    m.box(0.14, 0.04, 0.04, { ...LUMEN, p: [s * 0.25, y, 0.66], bevel: 0 });
  });
  m.cyl(0.36, 0.4, 0.1, { ...GOLD, p: [0, y + 0.33, -0.05], seg: 16 });
}
function breakerLeg(m, sx) {
  // in the hip frame: thigh rises out to a gold-capped knee, the shin drops to a clawed foot on the ground
  const knee = [sx * 0.42, 0.32, 0], foot = [sx * 0.78, -BRK.HY + 0.16, 0];
  strut(m, [0, 0, 0], knee, 0.16, { ...CER, bevel: 0.03 }, 0.2);
  m.box(0.02, 0.3, 0.03, { ...CYAN, ...span([sx * 0.06, 0.12, 0.105], [sx * 0.36, 0.33, 0.105]), bevel: 0 });
  m.sphere(0.11, { ...GOLD, p: knee, seg: 10, segV: 7 });
  rod(m, knee, lerp3(knee, foot, 0.45), 0.09, { ...CER, seg: 8 }, 0.075);
  rod(m, lerp3(knee, foot, 0.45), foot, 0.06, { ...GRAPH, seg: 8 }, 0.045);
  m.cyl(0.085, 0.085, 0.05, { ...GOLD, p: lerp3(knee, foot, 0.45), r3: span(knee, foot).r3, seg: 8 });
  m.cyl(0.12, 0.16, 0.08, { ...IVO, p: [foot[0], foot[1] - 0.04, 0], seg: 8 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    m.cone(0.035, 0.12, { ...GOLD, p: [foot[0] + Math.cos(a) * 0.14, foot[1] - 0.05, Math.sin(a) * 0.14], r3: [Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3], seg: 4 });
  }
}
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function breakerCannon(m) {
  // trunnion housing, long barrel elevated by the pitch group, the great lens
  m.box(0.5, 0.34, 0.62, { ...CER, p: [0, 0.2, -0.05], bevel: 0.05 });
  m.box(0.54, 0.04, 0.5, { ...GOLD, p: [0, 0.38, -0.05], bevel: 0.01 });
  m.box(0.36, 0.26, 0.3, { ...IVO, p: [0, 0.2, -0.48], bevel: 0.04 });
  m.sym((s) => {
    m.cyl(0.09, 0.09, 0.06, { ...GOLD, p: [s * 0.27, 0.2, 0], r3: [0, 0, PI / 2], seg: 10 });
    m.box(0.015, 0.03, 0.5, { ...CYAN, p: [s * 0.255, 0.28, -0.05], bevel: 0 });
  });
  m.cyl(0.09, 0.12, 1.15, { ...CER, p: [0, 0.22, 0.8], r3: [PI / 2, 0, 0], seg: 10 });
  for (const z of [0.42, 0.8, 1.15]) m.cyl(0.13, 0.13, 0.05, { ...GOLD, p: [0, 0.22, z], r3: [PI / 2, 0, 0], seg: 10, open: true });
  m.sym((s) => m.box(0.016, 0.016, 0.85, { ...CYAN, p: [s * 0.105, 0.22, 0.82], bevel: 0 }));
  // the lens head
  m.cyl(0.24, 0.17, 0.2, { ...CER, p: [0, 0.22, 1.42], r3: [PI / 2, 0, 0], seg: 16 });
  m.torus(0.24, 0.035, { ...GOLD, p: [0, 0.22, 1.53], seg: 18, segT: 4 });
  m.cyl(0.21, 0.21, 0.05, { ...LENS, e: 0.5, p: [0, 0.22, 1.53], r3: [PI / 2, 0, 0], seg: 16 });
  m.cyl(0.07, 0.07, 0.06, { ...CYAN, e: 1.6, p: [0, 0.22, 1.55], r3: [PI / 2, 0, 0], seg: 10 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4;
    m.cone(0.03, 0.18, { ...GOLD, p: [Math.cos(a) * 0.25, 0.22 + Math.sin(a) * 0.25, 1.6], r3: [PI / 2, 0, 0], seg: 4 });
  }
}
function breaker(mat) {
  const root = new THREE.Group(), body = group(root);
  body.add(mesh(geo('al-breaker', breakerHull), mat));
  const crawlLegs = [];
  [[0.4, 0.62], [-0.4, -0.62]].forEach(([z, splay], i) => {
    for (const side of [-1, 1]) {
      const g = group(body, side * 0.42, BRK.HY - 0.08, z);
      const inner = group(g);
      inner.rotation.y = -side * splay;
      inner.add(mesh(geo('al-breaker-leg' + side, (m) => breakerLeg(m, side)), mat));
      crawlLegs.push({ g, side, phase: ((i + (side > 0 ? 1 : 0)) % 2) * PI });
    }
  });
  const turret = group(body, 0, BRK.HY + 0.38, -0.05);
  const pitch = group(turret, 0, 0.0, 0);
  pitch.rotation.x = -0.14;
  pitch.add(mesh(geo('al-breaker-gun', breakerCannon), mat));
  const mz = node(pitch, 0, 0.22, 1.62);
  return { root, body, turret, pitch, muzzles: [mz], recoil: [], wheels: [], crawlLegs, radius: 1.1, height: 2.3, topY: 2.32 };
}

// --- Mendrone: flying repair drone, built centred on y = 0, four ducted rotors
const MD_ROT = [[0.44, 0.34], [-0.44, 0.34], [0.44, -0.34], [-0.44, -0.34]];
function mendroneBody(m) {
  m.sphere(0.26, { ...CER, s: [1.05, 0.62, 1.25], seg: 14, segV: 9 });
  m.torus(0.27, 0.025, { ...GOLD, r3: [PI / 2, 0, 0], s: [1.04, 1.24, 1], seg: 20, segT: 3 });
  m.sphere(0.16, { ...IVO, p: [0, 0.1, -0.04], s: [1, 0.6, 1.2], seg: 10, segV: 6 });
  m.box(0.025, 0.015, 0.3, { ...CYAN, e: 1.6, p: [0, 0.2, -0.04], bevel: 0 });
  // sensor lens up front, Lumen repair emitter underneath with a gold claw ring
  m.sphere(0.07, { ...LENS, e: 1.0, p: [0, 0.0, 0.31], seg: 10, segV: 7 });
  m.cyl(0.09, 0.07, 0.08, { ...GOLD, p: [0, -0.17, 0.06], seg: 12 });
  m.sphere(0.065, { ...LUMEN, e: 3, p: [0, -0.22, 0.06], seg: 10, segV: 7 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    rod(m, [Math.cos(a) * 0.08, -0.18, 0.06 + Math.sin(a) * 0.08], [Math.cos(a) * 0.11, -0.29, 0.06 + Math.sin(a) * 0.11], 0.014, { ...GOLD, seg: 4 });
  }
  // rotor arms + ducts
  for (const [x, z] of MD_ROT) {
    strut(m, [x * 0.3, 0, z * 0.3], [x * 0.88, 0.02, z * 0.88], 0.05, { ...GRAPH }, 0.07);
    m.cyl(0.19, 0.19, 0.08, { ...CER, p: [x, 0.03, z], seg: 18, open: true });
    m.torus(0.19, 0.022, { ...GOLD, p: [x, 0.07, z], r3: [PI / 2, 0, 0], seg: 18, segT: 3 });
    m.torus(0.185, 0.012, { ...CYAN, p: [x, -0.01, z], r3: [PI / 2, 0, 0], seg: 18, segT: 3 });
    m.cyl(0.035, 0.035, 0.08, { ...GRAPH, p: [x, 0.03, z], seg: 6 });
  }
}
function mendroneRotor(m) {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    m.box(0.16, 0.012, 0.05, { ...IVO, p: [Math.cos(a) * 0.09, 0, -Math.sin(a) * 0.09], r3: [0.35, a, 0], order: 'YXZ', bevel: 0 });
  }
  m.cone(0.03, 0.04, { ...GOLD, p: [0, 0.02, 0], seg: 6 });
}
function mendrone(mat) {
  const root = new THREE.Group(), body = group(root), chassis = group(body);
  chassis.add(mesh(geo('al-mendrone', mendroneBody), mat));
  const rotors = MD_ROT.map(([x, z]) => {
    const g = group(chassis, x, 0.04, z);
    g.add(mesh(geo('al-mendrone-rotor', mendroneRotor), mat, false));
    return g;
  });
  const mz = node(chassis, 0, -0.26, 0.06);
  const st = { t: Math.random() * 10 };
  function tick(dt, state = {}) {
    st.t = state.t ?? st.t + dt;
    chassis.position.y = 0.05 * Math.sin(st.t * 2.4);
    chassis.rotation.z = 0.04 * Math.sin(st.t * 1.3);
  }
  tick(0, {});
  return { root, body, chassis, turret: null, muzzles: [mz], recoil: [], wheels: [], rotors, radius: 0.7, height: 0.5, topY: 0.25, air: true, tick };
}

// --- Aegis Plate: tracked shield carrier with a dome emitter
const AG = { TX: 0.56, TW: 0.3, TZ: 0.66, TR: 0.2, TY: 0.21, CSP: 0.16, DY: 1.0, DZ: -0.12 };
function aegisHull(m) {
  const { TX, TW, TZ, TR, TY } = AG;
  m.box(0.86, 0.3, 1.5, { ...GRAPH, p: [0, 0.3, 0] });
  m.sym((s) => {
    m.extrudeX(stadium(-TZ, TZ, TR, TY, 5), TW, { ...RUBBER, p: [s * TX, 0, 0], bevel: 0.02 });
    for (let i = 0; i < 4; i++) m.cyl(0.13, 0.13, 0.03, { ...IVO, p: [s * (TX + TW / 2 + 0.01), 0.16, -0.5 + i * 0.33], r3: [0, 0, PI / 2], seg: 10 });
    m.extrudeX([[-0.85, 0.24], [0.8, 0.24], [0.95, 0.4], [0.9, 0.5], [-0.88, 0.5], [-0.95, 0.38]], 0.05, { ...CER, p: [s * 0.735, 0, 0], bevel: 0.015 });
    m.box(0.06, 0.03, 1.6, { ...GOLD, p: [s * 0.74, 0.25, 0], bevel: 0 });
    m.box(0.015, 0.03, 1.3, { ...CYAN, p: [s * 0.765, 0.4, 0], bevel: 0 });
    // the folded shield plates carried on the flanks
    m.box(0.07, 0.5, 0.9, { ...GOLD, p: [s * 0.62, 0.78, -0.05], r3: [0, 0, s * 0.22], bevel: 0.02 });
    m.box(0.06, 0.44, 0.84, { ...IVO, p: [s * 0.635, 0.78, -0.05], r3: [0, 0, s * 0.22], bevel: 0.02 });
    m.box(0.015, 0.36, 0.03, { ...CYAN, p: [s * 0.672, 0.79, -0.05], r3: [0, 0, s * 0.22], bevel: 0 });
    m.box(0.1, 0.04, 0.03, { ...LUMEN, p: [s * 0.3, 0.52, 0.93], bevel: 0 });
  });
  m.extrudeX([[-0.9, 0.45], [0.62, 0.45], [0.94, 0.55], [0.7, 0.8], [-0.8, 0.82], [-0.92, 0.6]], 1.0, { ...CER, bevel: 0.04 });
  m.box(0.6, 0.025, 0.02, { ...CYAN, p: [0, 0.64, 0.86], r3: [0.9, 0, 0], bevel: 0 });
  // dome emitter: gold drum, prongs, glass dome, crown
  m.cyl(0.36, 0.4, 0.12, { ...GOLD, p: [0, 0.86, AG.DZ], seg: 18 });
  m.torus(0.33, 0.02, { ...CYAN, p: [0, 0.93, AG.DZ], r3: [PI / 2, 0, 0], seg: 20, segT: 3 });
  m.sphere(0.3, { ...LENS, e: 0.25, p: [0, 0.92, AG.DZ], thetaLen: PI / 2, seg: 16, segV: 6 });
  m.cyl(0.08, 0.1, 0.2, { ...GOLD, p: [0, 1.0, AG.DZ], seg: 10 });
  m.sphere(0.07, { ...CYAN, e: 2.0, p: [0, 1.12, AG.DZ], seg: 8, segV: 6 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4;
    const P = [[0.37, 0.9], [0.38, 1.08], [0.24, 1.24], [0.08, 1.3]].map(([r, y]) => [Math.cos(a) * r, y, AG.DZ + Math.sin(a) * r]);
    for (let k = 0; k < P.length - 1; k++) rod(m, P[k], P[k + 1], 0.03, { ...GOLD, seg: 5 }, 0.025);
  }
  m.sphere(0.05, { ...CYAN, e: 2.2, p: [0, 1.32, AG.DZ], seg: 8, segV: 6 });
  m.cone(0.04, 0.12, { ...GOLD, p: [0, 1.42, AG.DZ], seg: 6 });
}
function aegisplate(mat) {
  const root = new THREE.Group(), body = group(root);
  body.add(mesh(geo('al-aegis', aegisHull), mat));
  const cleats = group(body);
  cleats.add(mesh(geo('al-aegis-cleats', (m) => cleatRun(m, AG.TX + AG.TW / 2 + 0.008, -AG.TZ + 0.05, AG.TZ - 0.05, AG.CSP, 0.06, 0.02, 0.1)), mat, false));
  const bubbleAnchor = node(body, 0, AG.DY, AG.DZ);
  const st = { d: 0 };
  function tick(dt, state = {}) {
    st.d += (state.speed || 0) * Math.min(dt, 0.1);
    cleats.position.z = -(st.d % AG.CSP);
  }
  return { root, body, turret: null, muzzles: [bubbleAnchor], recoil: [], wheels: [], cleats, bubbleAnchor, treads: true, radius: 1.0, height: 1.45, topY: 1.48, tick };
}

Object.assign(UNIT_BUILDERS, { warden, crawler, ranger, bastion, breaker, mendrone, aegisplate });
