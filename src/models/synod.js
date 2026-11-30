// IRON PERIMETER: AFTERLIGHT. Cantor Synod and Shardborn hardware: the Act V enemy defences,
// the Synod Core (the enemy headquarters in offense mode) and the Afterlight world props
// (Lumen clusters, shard scars, Dimlands ruins, Lantern Corps street lamps).
//
// Cantor work is lacquered bone-white plate over rust-red iron, trimmed in brass and hung with
// bells and chimes; Shardborn crystal (magenta / violet glass with white-pink cores) grows through
// it, over glossy obsidian. Cathedral meets crystal cave. Forward is +Z; towers sit on a 1-tile pad
// (base within ±0.98), the Crown and the Synod Core on a 3x3 pad (±2.9).
import * as THREE from 'three';
import { Mesher, PAL } from '../core/modeling.js';
import { createModelMaterial } from '../core/materials.js';
import { RNG } from '../core/util.js';
import { TOWER_BUILDERS, VARIANT_B, strut } from './towers.js';
import { STRUCTURE_BUILDERS } from './structures.js';

const HALF_PI = Math.PI / 2;
const TAU = Math.PI * 2;
const RZ = [HALF_PI, 0, 0]; // lays a Y-axis primitive along +Z
const R8 = [0, Math.PI / 8, 0]; // turns an 8-sided lathe so its flats face the axes
const R4 = [0, Math.PI / 4, 0]; // turns a 4-sided lathe so its flats face the axes
const oct = (s, c) => [[-s + c, -s], [s - c, -s], [s, -s + c], [s, s - c], [s - c, s], [-s + c, s], [-s, s - c], [-s, -s + c]];

/** Synod palette (sRGB hex). */
export const SYNOD = {
  bone: 0xd9cbb0,
  boneDark: 0xb9a98b,
  rust: 0x9a3b2a,
  rustDark: 0x5e2219,
  brass: 0xb08a4a,
  obsidian: 0x17121f,
  magenta: 0xd85cff,
  violet: 0x8a5cff,
  core: 0xffd6f6,
  lumen: 0xffc24a,
};
const SY = SYNOD;
const BONE = { c: SY.bone, m: 0.1, ro: 0.5 };
const BONE2 = { c: SY.boneDark, m: 0.1, ro: 0.55 };
const RUST = { c: SY.rust, m: 0.5, ro: 0.5 };
const RUST2 = { c: SY.rustDark, m: 0.55, ro: 0.48 };
const BRASS = { c: SY.brass, m: 0.9, ro: 0.3 };
const OBS = { c: SY.obsidian, m: 0.6, ro: 0.16 };
const GLOW = { c: SY.magenta, m: 0, ro: 0.25, e: 2.2 }; // lit seams and lancet windows
const CORE = { c: SY.core, m: 0, ro: 0.2, e: 3 };
const XM = { c: SY.magenta, m: 0.2, ro: 0.1, glass: 1, e: 0.8 }; // magenta shard crystal
const XV = { c: SY.violet, m: 0.2, ro: 0.1, glass: 1, e: 0.7 }; // violet shard crystal

// ---------------------------------------------------------------------------
// caches and small helpers
const geoCache = new Map();
function cached(key, fn) {
  if (!geoCache.has(key)) {
    const m = new Mesher();
    fn(m);
    const g = m.build();
    g.userData.cached = true;
    geoCache.set(key, g);
  }
  return geoCache.get(key);
}
const rawCache = new Map();
function shared(key, fn) {
  if (!rawCache.has(key)) {
    const g = fn();
    g.userData.cached = true;
    rawCache.set(key, g);
  }
  return rawCache.get(key);
}
function mesh(geo, mat, cast = true) {
  const o = new THREE.Mesh(geo, mat);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
}
function glowMesh(geo, material, p = [0, 0, 0], r3) {
  const o = new THREE.Mesh(geo, material);
  o.position.set(p[0], p[1], p[2]);
  if (r3) o.rotation.set(r3[0], r3[1], r3[2]);
  return o;
}

const _q = new THREE.Quaternion(), _eu = new THREE.Euler(), _dv = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
/** Euler (XYZ) that turns +Y toward direction d. */
function dirEuler(d) {
  _dv.set(d[0], d[1], d[2]).normalize();
  _q.setFromUnitVectors(_up, _dv);
  _eu.setFromQuaternion(_q, 'XYZ');
  return [_eu.x, _eu.y, _eu.z];
}

const _fa = new THREE.Vector3(), _fb = new THREE.Vector3(), _fn = new THREE.Vector3();
/** Flat-shaded geometry from triangles of a convex solid; each is wound to face away from `center`. */
function facetGeo(tris, center) {
  const pos = new Float32Array(tris.length * 9);
  tris.forEach(([a, b, c], i) => {
    _fa.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _fb.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _fn.crossVectors(_fa, _fb);
    const cx = (a[0] + b[0] + c[0]) / 3 - center[0], cy = (a[1] + b[1] + c[1]) / 3 - center[1], cz = (a[2] + b[2] + c[2]) / 3 - center[2];
    if (_fn.x * cx + _fn.y * cy + _fn.z * cz < 0) [b, c] = [c, b];
    pos.set(a, i * 9);
    pos.set(b, i * 9 + 3);
    pos.set(c, i * 9 + 6);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Faceted crystal along +Y: an n-sided prism (radius r, height h, top tapered by `taper`) with a
 * pointed termination of length `tip` (apex offset sideways by `lean`) and a short root point.
 * 4n triangles, flat facets so the crystal shading glints per face.
 */
function crystalGeo(r, h, tip, { n = 6, taper = 0.8, root = r * 0.5, twist = 0, lean = 0 } = {}) {
  const B = [], U = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + twist, c = Math.cos(a), s = Math.sin(a);
    B.push([c * r, 0, s * r]);
    U.push([c * r * taper, h, s * r * taper]);
  }
  const top = [lean, h + tip, 0], bot = [0, -root, 0];
  const tris = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tris.push([B[i], B[j], U[j]], [B[i], U[j], U[i]], [U[i], U[j], top], [B[j], B[i], bot]);
  }
  return facetGeo(tris, [lean * 0.3, h * 0.5, 0]);
}
/** Add a crystal whose base sits at p and which points along dir. */
function xtal(m, p, dir, r, h, tip, o, opts) {
  m.add(crystalGeo(r, h, tip, opts), { ...o, p, r3: dirEuler(dir) });
}

/** A burst of shards out of one point: a near-upright leader and smaller crystals leaning outward. */
function shardBurst(m, p, size, seed, { n = 4, spread = 0.55, cols = [XM, XV], e, yaw0 = 0, lead = 1 } = {}) {
  const rng = new RNG(seed);
  for (let i = 0; i < n; i++) {
    const a = yaw0 + (i / n) * TAU + rng.float(-0.35, 0.35);
    const first = i === 0 && lead;
    const tilt = first ? rng.float(0.05, 0.2) : spread * rng.float(0.7, 1.25);
    const h = size * (first ? 1 : rng.float(0.42, 0.75));
    const r = h * rng.float(0.15, 0.2);
    const o = cols[i % cols.length];
    m.add(crystalGeo(r, h * 0.68, h * 0.32, { n: 6, twist: rng.float(0, 1), lean: r * rng.float(-0.3, 0.3) }), {
      ...o,
      e: e ?? o.e,
      p: [p[0] + Math.sin(a) * r * 0.7, p[1], p[2] + Math.cos(a) * r * 0.7],
      r3: [Math.cos(a) * tilt, 0, -Math.sin(a) * tilt],
    });
  }
}

// bell profiles [r, y] (unit mouth radius), lathed mouth-down
const BELL = [[0, 0.1], [0.8, 0.03], [1, 0], [0.97, 0.1], [0.8, 0.3], [0.65, 0.6], [0.6, 0.88], [0.5, 1.06], [0.28, 1.16], [0, 1.18]];
const BELL_S = [[0, 0.1], [1, 0], [0.82, 0.3], [0.62, 0.78], [0.42, 1.06], [0, 1.13]];
/** Bell hanging by its crown from p, mouth radius r; a glowing clapper bead under the lip. */
function bell(m, r, p, { small = false, clapper = true, seg, o = BRASS } = {}) {
  const prof = (small ? BELL_S : BELL).map(([x, y]) => [x * r, y * r]);
  const top = prof[prof.length - 1][1];
  m.lathe(prof, { p: [p[0], p[1] - top, p[2]], ...o, seg: seg ?? (small ? 8 : 12) });
  if (!small) m.torus(r * 0.15, r * 0.05, { p: [p[0], p[1] + r * 0.1, p[2]], ...o, seg: 6, segT: 3 });
  if (clapper) m.ico(r * 0.26, { p: [p[0], p[1] - top - r * 0.1, p[2]], ...CORE, e: 2.6 });
}

/** Pointed (lancet) arch panel facing direction a (radians about Y); bottom at p, springing at h. */
function lancet(m, w, h, depth, p, a, o) {
  const k = w * 1.25;
  m.extrudeX([[-w, 0], [w, 0], [w, h], [w * 0.62, h + k * 0.62], [0, h + k], [-w * 0.62, h + k * 0.62], [-w, h]], depth, { p, r3: [0, a - HALF_PI, 0], bevel: 0, ...o });
}

/** Gothic pinnacle: square shaft, four-sided spire, brass knop. */
function pinnacle(m, p, s = 1, o = BONE) {
  m.box(0.09 * s, 0.14 * s, 0.09 * s, { p: [p[0], p[1] + 0.07 * s, p[2]], ...o, bevel: 0 });
  m.cone(0.068 * s, 0.32 * s, { p: [p[0], p[1] + 0.3 * s, p[2]], r3: R4, ...o, seg: 4 });
  m.ico(0.024 * s, { p: [p[0], p[1] + 0.47 * s, p[2]], ...BRASS });
}

/** Organ pipe standing on (x, y, z): conical foot, brass body, a dark mouth facing `face` (+1 = +Z). */
function organPipe(m, x, y, z, h, r, face = 1, lit = false) {
  m.cone(r, r * 2, { p: [x, y + r, z], r3: [Math.PI, 0, 0], ...BRASS, seg: 8 });
  m.cyl(r, r, h, { p: [x, y + r * 2 + h / 2, z], ...BRASS, seg: 8 });
  m.box(r * 1.1, r * 0.9, 0.012, { p: [x, y + r * 3.4, z + face * r * 0.96], ...(lit ? GLOW : OBS), bevel: 0 });
  if (lit) m.torus(r * 0.92, r * 0.22, { p: [x, y + r * 2 + h, z], r3: [HALF_PI, 0, 0], ...GLOW, seg: 8, segT: 3 });
}

/** Obsidian-and-bone tower pad (1 tile): glossy obsidian slab, brass lip, bone deck, magenta seams, bone thorns. */
function synodPad(m, { s = 0.94, h = 0.16, thorns = true } = {}) {
  m.extrudeY(oct(s, s * 0.29), h, { ...OBS, bevel: 0.03 });
  m.extrudeY(oct(s * 0.94, s * 0.27), 0.03, { p: [0, h, 0], ...BRASS, bevel: 0.008 });
  m.extrudeY(oct(s * 0.87, s * 0.25), 0.045, { p: [0, h + 0.025, 0], ...BONE, bevel: 0.012 });
  for (let k = 0; k < 4; k++) {
    const a = k * HALF_PI;
    m.box(s * 0.62, 0.03, 0.02, { p: [Math.sin(a) * (s + 0.028), h * 0.5, Math.cos(a) * (s + 0.028)], r3: [0, a, 0], ...GLOW, bevel: 0 });
  }
  if (thorns) {
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * HALF_PI, sn = Math.sin(a), cs = Math.cos(a), x = sn * 0.84, z = cs * 0.84;
      m.cyl(0.05, 0.065, 0.06, { p: [x, h + 0.09, z], ...BRASS, seg: 6 });
      m.cone(0.045, 0.24, { p: [x * 1.03, h + 0.24, z * 1.03], r3: [cs * 0.32, 0, -sn * 0.32], ...BONE, seg: 5 });
    }
  }
}
const PAD_TOP = 0.23;

/** Bipyramid crystal (waist radius r, band half-height w) for the glowing cores. */
function prismGeo(r, up, down, n = 6, w = 0.05) {
  return new THREE.LatheGeometry([new THREE.Vector2(0, -down), new THREE.Vector2(r, -w), new THREE.Vector2(r, w), new THREE.Vector2(0, up)], n);
}
function coreMaterial(color = SY.core, emissive = SY.magenta, intensity = 1.5) {
  return new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.12, metalness: 0.1, flatShading: true });
}

// ===========================================================================
// Thorn Spire (vulcan): a fixed bone spire crowned by a great crystal thorn; a turning rust collar
// at its waist carries two bone reliquary pods, each firing a spinning cluster of crystal needles.
function thornRig(tier, mat) {
  const T = tier >= 2 ? 2 : 1;
  const Y0 = T >= 2 ? 0.9 : 0.84; // yaw collar
  const S1 = Y0 + (T >= 2 ? 1.0 : 0.8); // top of the spire shaft (thorn socket)
  const tH = T >= 2 ? 0.62 : 0.5, tT = T >= 2 ? 0.44 : 0.36; // great thorn body / tip
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('sy-thorn-base-' + T, (m) => {
        synodPad(m, { thorns: false });
        const y0 = PAD_TOP;
        // gothic octagonal plinth with a rust foot and lit lancets
        m.lathe([[0, y0], [0.62, y0], [0.64, y0 + 0.07], [0.55, y0 + 0.15], [0.47, y0 + 0.2], [0.46, 0.6], [0.36, 0.7], [0, 0.7]], { r3: R8, ...BONE, seg: 8 });
        m.cyl(0.655, 0.655, 0.05, { p: [0, y0 + 0.03, 0], r3: R8, ...RUST, seg: 8 });
        m.cyl(0.475, 0.475, 0.035, { p: [0, 0.6, 0], r3: R8, ...BRASS, seg: 8 });
        for (let k = 0; k < 4; k++) {
          const a = k * HALF_PI;
          lancet(m, 0.05, 0.08, 0.02, [Math.sin(a) * 0.43, 0.42, Math.cos(a) * 0.43], a, GLOW);
        }
        // flying buttresses on the diagonals, each with a pinnacle and a hanging bell
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + k * HALF_PI, sn = Math.sin(a), cs = Math.cos(a);
          m.extrudeX([[0.36, 0.64], [0.44, y0 + 0.05], [0.7, y0], [0.79, y0], [0.79, 0.42], [0.56, 0.62], [0.42, 0.84]], 0.08, { r3: [0, a, 0], ...BONE2, bevel: 0.012 });
          pinnacle(m, [sn * 0.745, 0.42, cs * 0.745], 0.75);
          m.box(0.025, 0.025, 0.2, { p: [sn * 0.74, 0.585, cs * 0.74], r3: [0, a, 0], ...BRASS, bevel: 0 });
          bell(m, T >= 2 ? 0.085 : 0.075, [sn * 0.82, 0.585, cs * 0.82], { small: true });
        }
        // the fixed spire, rising through the collar
        m.cyl(0.12, 0.15, Y0 + 0.3 - 0.66, { p: [0, (Y0 + 0.3 + 0.66) / 2, 0], ...OBS, seg: 8 });
        m.lathe([[0, Y0 + 0.26], [0.18, Y0 + 0.26], [0.205, Y0 + 0.32], [0.15, Y0 + 0.4], [0.12, S1 - 0.12], [0.17, S1 - 0.05], [0.16, S1], [0, S1]], { r3: R8, ...BONE, seg: 8 });
        m.cyl(0.21, 0.21, 0.03, { p: [0, Y0 + 0.31, 0], r3: R8, ...BRASS, seg: 8 });
        m.cyl(0.14, 0.14, 0.035, { p: [0, (Y0 + S1) / 2 + 0.2, 0], r3: R8, ...RUST, seg: 8 });
        for (let k = 0; k < 4; k++) {
          const a = k * HALF_PI;
          lancet(m, 0.026, 0.16, 0.014, [Math.sin(a) * 0.128, Y0 + 0.46, Math.cos(a) * 0.128], a, GLOW);
        }
        // thorns jutting from the shaft: bone below, crystal above
        const ty = T >= 2 ? Y0 + 0.74 : Y0 + 0.58;
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + k * HALF_PI, sn = Math.sin(a), cs = Math.cos(a);
          const d = [sn, 0.75, cs], n = Math.hypot(sn, 0.75, cs), h = 0.24;
          m.cone(0.035, h, { p: [sn * 0.12 + (sn / n) * h * 0.5, ty + (0.75 / n) * h * 0.5, cs * 0.12 + (cs / n) * h * 0.5], r3: dirEuler(d), ...BONE, seg: 5 });
          const b = a + Math.PI / 4;
          xtal(m, [Math.sin(b) * 0.1, ty + 0.17, Math.cos(b) * 0.1], [Math.sin(b), 1.1, Math.cos(b)], 0.028, 0.12, 0.08, XM, { n: 4, root: 0.02 });
        }
        // thorn socket and the great thorn
        m.cyl(0.2, 0.12, 0.12, { p: [0, S1 + 0.03, 0], r3: R8, ...BRASS, seg: 8 });
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + k * HALF_PI;
          m.cone(0.025, 0.14, { p: [Math.sin(a) * 0.19, S1 + 0.13, Math.cos(a) * 0.19], r3: [Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4], ...BRASS, seg: 4 });
        }
        m.add(crystalGeo(0.12, tH, tT, { n: 6, taper: 0.72, root: 0.05, lean: 0.02 }), { p: [0, S1 + 0.07, 0], ...XM, e: 1.0 });
        if (T >= 2) {
          for (let k = 0; k < 3; k++) {
            const a = (k / 3) * TAU + 0.5;
            xtal(m, [Math.sin(a) * 0.12, S1 + 0.08, Math.cos(a) * 0.12], [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5], 0.05, 0.22, 0.14, XV);
          }
          shardBurst(m, [-0.66, PAD_TOP - 0.02, 0.62], 0.42, 31, { n: 3 });
          shardBurst(m, [0.64, PAD_TOP - 0.02, -0.66], 0.36, 37, { n: 3, cols: [XV, XM] });
        }
      }),
      mat
    )
  );
  // turning collar
  const yaw = new THREE.Group();
  yaw.position.y = Y0;
  root.add(yaw);
  const PY = 0.05, PX = 0.47;
  yaw.add(
    mesh(
      cached('sy-thorn-yaw-' + T, (m) => {
        m.lathe([[0.15, -0.12], [0.3, -0.12], [0.37, -0.05], [0.37, 0.06], [0.28, 0.17], [0.15, 0.2], [0.15, -0.12]], { r3: R8, ...RUST, seg: 8 });
        m.torus(0.36, 0.018, { p: [0, 0.075, 0], r3: [HALF_PI, 0, 0], ...BRASS, seg: 16, segT: 4 });
        m.sym((sg) => {
          // bone cheek carrying the trunnion
          m.extrudeX([[-0.26, -0.1], [0.2, -0.1], [0.26, 0.02], [0.16, 0.2], [-0.08, 0.3], [-0.28, 0.12]], 0.06, { p: [sg * 0.33, 0, 0], ...BONE, bevel: 0.012 });
          m.cyl(0.075, 0.075, 0.05, { p: [sg * 0.37, PY, 0], r3: [0, 0, HALF_PI], ...BRASS, seg: 10 });
        });
        m.box(0.08, 0.03, 0.02, { p: [0, 0.0, 0.37], ...GLOW, bevel: 0 });
        if (T >= 2) {
          // organ pipes on the collar's back
          for (const [x, h] of [[-0.17, 0.36], [-0.06, 0.52], [0.06, 0.52], [0.17, 0.36]]) organPipe(m, x, 0.1, -0.29, h, 0.034, -1, true);
        } else {
          // a curved bone horn rising behind the spire
          m.extrudeX([[-0.37, 0.02], [-0.2, 0.12], [-0.24, 0.3], [-0.4, 0.5], [-0.34, 0.24]], 0.05, { ...BONE2, bevel: 0.01 });
        }
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.y = PY;
  yaw.add(pitch);
  pitch.add(
    mesh(
      cached('sy-thorn-pods-' + T, (m) => {
        m.sym((sg) => {
          const x = sg * PX;
          m.cyl(0.04, 0.04, 0.16, { p: [sg * 0.38, 0, 0], r3: [0, 0, HALF_PI], ...BRASS, seg: 8 });
          // reliquary housing: bone shell, rust belly, a brass dorsal fin, magenta sight slit
          m.extrudeX([[-0.36, -0.08], [0.02, -0.13], [0.15, -0.08], [0.17, 0.07], [0.08, 0.14], [-0.18, 0.16], [-0.38, 0.05]], 0.2, { p: [x, 0, 0], ...BONE, bevel: 0.02 });
          m.box(0.16, 0.05, 0.3, { p: [x, -0.12, -0.12], ...RUST, bevel: 0.012 });
          m.box(0.02, 0.026, 0.26, { p: [x + sg * 0.112, 0.02, -0.12], ...GLOW, bevel: 0 });
          m.extrudeX([[-0.34, 0.12], [0.04, 0.12], [-0.16, 0.34]], 0.035, { p: [x, 0, 0], ...BRASS, bevel: 0.006 });
          m.torus(0.1, 0.024, { p: [x, 0, 0.17], ...BRASS, seg: 14, segT: 4 });
          m.cone(0.03, 0.2, { p: [x, 0.08, -0.44], r3: [-1.9, 0, 0], ...BONE, seg: 5 });
          if (T >= 2) {
            // side armour with brass studs and a crystal breaking through the hood
            m.box(0.03, 0.18, 0.34, { p: [x + sg * 0.12, -0.01, -0.1], ...RUST2, bevel: 0.01 });
            for (const z of [-0.22, 0.02]) m.ico(0.02, { p: [x + sg * 0.14, 0.04, z], ...BRASS });
            xtal(m, [x, 0.12, -0.26], [sg * 0.35, 1, -0.5], 0.04, 0.16, 0.1, XM);
          }
        });
      }),
      mat
    )
  );
  const nN = T >= 2 ? 6 : 5, L = T >= 2 ? 0.62 : 0.54;
  const gat = cached('sy-thorn-gat-' + T, (m) => {
    m.cyl(0.085, 0.09, 0.1, { p: [0, 0, 0.03], r3: RZ, ...BRASS, seg: 10 });
    m.cyl(0.028, 0.028, L * 0.9, { p: [0, 0, L * 0.45], r3: RZ, ...OBS, seg: 6 });
    m.ico(0.05, { p: [0, 0, 0.1], ...CORE });
    for (let i = 0; i < nN; i++) {
      const a = (i / nN) * TAU, x = Math.cos(a) * 0.062, y = Math.sin(a) * 0.062;
      m.add(crystalGeo(0.026, L * 0.76, L * 0.22, { n: 5, root: 0.02, twist: a }), { p: [x, y, 0.05], r3: RZ, ...XM, e: 1.1 });
    }
    for (const z of [0.22, L * 0.62]) m.torus(0.088, 0.014, { p: [0, 0, z], ...BRASS, seg: 12, segT: 3 });
  });
  const muzzles = [], recoil = [], spinners = [];
  for (const sg of [-1, 1]) {
    const mount = new THREE.Group();
    mount.position.set(sg * PX, 0, 0.17);
    pitch.add(mount);
    const spin = new THREE.Group(); // recoil + spin group, rests at z = 0
    mount.add(spin);
    spin.add(mesh(gat, mat));
    const mz = new THREE.Object3D();
    mz.position.z = L + 0.1;
    spin.add(mz);
    spinners.push(spin);
    recoil.push(spin);
    muzzles.push(mz);
  }
  return { root, yaw, pitch, muzzles, recoil, spinners, topY: S1 + 0.07 + tH + tT + 0.08, recoilDist: 0.04 };
}

// ===========================================================================
// Refraction Tower (lance): a monstrance. A hexagonal bone stem lit by lancet windows carries a
// brass chalice and a sunburst of brass and crystal rays; the prism above it (the orb) turns,
// flanked by three splitter crystals held out on bone tines.
function refractRig(tier, mat) {
  const T = tier >= 2 ? 2 : 1;
  const H = T >= 2 ? 3.0 : 2.55; // prism centre
  const cupY = H - 0.55;
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('sy-refr-' + T, (m) => {
        synodPad(m, { thorns: false });
        const y0 = PAD_TOP;
        // hexagonal gothic stem
        m.lathe([[0, y0], [0.6, y0], [0.6, y0 + 0.08], [0.46, y0 + 0.2], [0.36, 0.6], [0.345, 1.12], [0.3, 1.2], [0.22, 1.34], [0.19, cupY - 0.18], [0, cupY - 0.18]], { ...BONE, seg: 6 });
        m.cyl(0.62, 0.62, 0.06, { p: [0, y0 + 0.035, 0], ...RUST, seg: 6 });
        m.cyl(0.37, 0.37, 0.04, { p: [0, 0.6, 0], ...BRASS, seg: 6 });
        m.cyl(0.33, 0.33, 0.07, { p: [0, 1.17, 0], ...BRASS, seg: 6 });
        m.cyl(0.215, 0.215, 0.05, { p: [0, 1.5, 0], ...RUST, seg: 6 });
        m.cyl(0.205, 0.205, 0.04, { p: [0, cupY - 0.34, 0], ...BRASS, seg: 6 });
        for (let k = 0; k < 6; k++) {
          const a = Math.PI / 6 + (k / 6) * TAU;
          lancet(m, 0.045, 0.3, 0.02, [Math.sin(a) * 0.3, 0.66, Math.cos(a) * 0.3], a, GLOW);
        }
        // three buttress fins with pinnacles
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * TAU, sn = Math.sin(a), cs = Math.cos(a);
          m.extrudeX([[0.26, 0.62], [0.4, y0 + 0.06], [0.68, y0], [0.76, y0], [0.76, 0.36], [0.34, 1.26], [0.24, 1.4]], 0.08, { r3: [0, a, 0], ...BONE2, bevel: 0.012 });
          pinnacle(m, [sn * 0.715, 0.36, cs * 0.715], 0.75);
        }
        // chalice and sunburst (long brass rays alternate with short crystal ones)
        m.lathe([[0.19, cupY - 0.24], [0.13, cupY - 0.12], [0.2, cupY], [0.34, cupY + 0.1], [0.4, cupY + 0.16], [0.37, cupY + 0.19], [0, cupY + 0.19]], { ...BRASS, seg: 12 });
        m.cyl(0.3, 0.3, 0.02, { p: [0, cupY + 0.195, 0], ...OBS, seg: 12 });
        m.torus(0.3, 0.012, { p: [0, cupY + 0.2, 0], r3: [HALF_PI, 0, 0], ...GLOW, seg: 16, segT: 3 });
        const nR = T >= 2 ? 16 : 12;
        for (let i = 0; i < nR; i++) {
          const a = (i / nR) * TAU + Math.PI / nR, long = i % 2 === 0;
          const len = long ? (T >= 2 ? 0.58 : 0.5) : 0.42, rc = 0.36 + len / 2;
          m.cone(long ? 0.042 : 0.034, len, { p: [Math.sin(a) * rc, cupY + 0.13 + len * 0.08, Math.cos(a) * rc], r3: [HALF_PI - 0.16, a, 0], order: 'YXZ', ...(long ? BRASS : { ...XM, e: 1.2 }), seg: 4 });
        }
        m.torus(0.6, 0.016, { p: [0, cupY + 0.17, 0], r3: [HALF_PI, 0, 0], ...BRASS, seg: 32, segT: 3 });
        const nb = T >= 2 ? 6 : 3;
        for (let i = 0; i < nb; i++) {
          const a = (i / nb) * TAU;
          bell(m, 0.055, [Math.sin(a) * 0.6, cupY + 0.15, Math.cos(a) * 0.6], { small: true });
        }
        // bone tines holding the splitter crystals
        for (let k = 0; k < 3; k++) {
          const a = Math.PI / 3 + (k / 3) * TAU, sn = Math.sin(a), cs = Math.cos(a);
          const P0 = [sn * 0.32, cupY + 0.18, cs * 0.32], P1 = [sn * 0.47, H - 0.06, cs * 0.47], P2 = [sn * 0.33, H + 0.44, cs * 0.33];
          strut(m, P0, P1, 0.032, { r2: 0.026, ...BONE, seg: 5 });
          strut(m, P1, P2, 0.026, { r2: 0.012, ...BONE, seg: 5 });
          m.ico(0.036, { p: P1, ...BRASS });
          m.ico(0.03, { p: P2, ...BRASS });
          xtal(m, [sn * 0.49, H - 0.06, cs * 0.49], [sn, 0.12, cs], 0.05, 0.1, 0.1, XV, { n: 4, root: 0.06 });
        }
        for (let k = 0; k < 3; k++) {
          const a = Math.PI / 3 + (k / 3) * TAU;
          pinnacle(m, [Math.sin(a) * 0.3, 1.2, Math.cos(a) * 0.3], 0.5);
        }
        if (T < 2) shardBurst(m, [0.62, PAD_TOP - 0.02, 0.6], 0.34, 47, { n: 3 });
        if (T >= 2) {
          shardBurst(m, [0.3, 1.0, -0.26], 0.4, 41, { n: 3, spread: 0.9, lead: 0, yaw0: 2.3 });
          shardBurst(m, [-0.66, PAD_TOP - 0.02, -0.6], 0.4, 43, { n: 3, cols: [XV, XM] });
        }
      }),
      mat
    )
  );
  const orbMat = coreMaterial(SY.core, SY.magenta, 1.4);
  const orb = new THREE.Group(); // the game turns it about Y
  orb.position.y = H;
  root.add(orb);
  orb.add(glowMesh(shared('sy-prism-main', () => prismGeo(0.24, 0.52, 0.4, 6, 0.08)), orbMat));
  const ns = T >= 2 ? 3 : 2;
  const sat = shared('sy-prism-sat', () => prismGeo(0.055, 0.12, 0.1, 4, 0.02));
  for (let i = 0; i < ns; i++) {
    const a = (i / ns) * TAU + 0.4;
    orb.add(glowMesh(sat, orbMat, [Math.sin(a) * 0.35, i % 2 ? 0.12 : -0.08, Math.cos(a) * 0.35], [Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4]));
  }
  const mz = new THREE.Object3D();
  mz.position.y = H;
  root.add(mz);
  return { root, yaw: null, pitch: null, muzzles: [mz], recoil: [], orb, orbMat, topY: H + 0.56 };
}

// ===========================================================================
// Hymn Pylon (aura): a square bone bell tower. Its belfry holds a great crystal bell (the orb);
// a carillon ring of small bells turns around the tower's waist (spinRings).
function hymnRig(tier, mat) {
  const T = tier >= 2 ? 2 : 1;
  const Ht = T >= 2 ? 1.95 : 1.68; // belfry floor
  const ringY = T >= 2 ? 1.02 : 0.92; // carillon
  const yoke = Ht + 0.72;
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('sy-hymn-' + T, (m) => {
        synodPad(m);
        const y0 = PAD_TOP;
        m.lathe([[0, y0], [0.7, y0], [0.7, y0 + 0.08], [0.56, y0 + 0.18], [0.46, 0.55], [0.44, Ht - 0.2], [0.5, Ht - 0.1], [0.5, Ht], [0, Ht]], { r3: R4, ...BONE, seg: 4 });
        m.cyl(0.72, 0.72, 0.05, { p: [0, y0 + 0.03, 0], r3: R4, ...RUST, seg: 4 });
        // rust face panels with tall lancets; brass bearing under the carillon
        const hw = (y) => (y < 0.55 ? 0.46 : 0.46 - ((y - 0.55) / (Ht - 0.75)) * 0.02) * Math.SQRT1_2;
        for (let k = 0; k < 4; k++) {
          const a = k * HALF_PI, sn = Math.sin(a), cs = Math.cos(a);
          const pa = 0.62, pb = Ht - 0.28, d = hw((pa + pb) / 2) + 0.008;
          m.box(0.34, pb - pa, 0.03, { p: [sn * d, (pa + pb) / 2, cs * d], r3: [0, a, 0], ...RUST, bevel: 0.01 });
          lancet(m, 0.05, pb - pa - 0.22, 0.02, [sn * (d + 0.02), pa + 0.05, cs * (d + 0.02)], a, GLOW);
        }
        m.cyl(0.5, 0.5, 0.05, { p: [0, ringY - 0.07, 0], ...BRASS, seg: 16 });
        // belfry: floor, two posts, a gable with a crystal finial, brass yoke and headstock
        m.extrudeY(oct(0.52, 0.15), 0.06, { p: [0, Ht, 0], ...BRASS, bevel: 0.01 });
        for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) pinnacle(m, [x * 0.38, Ht + 0.06, z * 0.38], 0.7);
        m.sym((sg) => {
          m.box(0.12, 0.88, 0.16, { p: [sg * 0.36, Ht + 0.5, 0], ...BONE, bevel: 0.02 });
          lancet(m, 0.022, 0.4, 0.012, [sg * 0.36, Ht + 0.2, 0.08], 0, GLOW);
          m.box(0.46, 0.08, 0.13, { p: [sg * 0.18, Ht + 1.06, 0], r3: [0, 0, -sg * 0.66], ...BONE, bevel: 0.015 });
          m.box(0.5, 0.03, 0.15, { p: [sg * 0.18, Ht + 1.11, 0], r3: [0, 0, -sg * 0.66], ...RUST, bevel: 0 });
          for (const t of [0.3, 0.62]) m.cone(0.026, 0.11, { p: [sg * 0.36 * (1 - t), Ht + 0.95 + 0.28 * t + 0.08, 0], r3: [0, 0, -sg * 0.5], ...BRASS, seg: 4 });
        });
        m.box(0.74, 0.07, 0.1, { p: [0, yoke + 0.04, 0], ...BRASS, bevel: 0.015 });
        m.box(0.16, 0.08, 0.14, { p: [0, yoke - 0.01, 0], ...RUST2, bevel: 0.01 });
        m.cyl(0.07, 0.09, 0.08, { p: [0, Ht + 1.22, 0], ...BRASS, seg: 8 });
        m.add(crystalGeo(0.075, 0.24, 0.2, { n: 6, root: 0.03 }), { p: [0, Ht + 1.25, 0], ...XM, e: 1.0 });
        if (T >= 2) {
          // crystal growths at the pad corner and from the tower face
          shardBurst(m, [-0.68, PAD_TOP - 0.02, 0.64], 0.42, 51, { n: 3 });
          shardBurst(m, [0.32, 1.38, -0.3], 0.3, 53, { n: 3, spread: 0.9, lead: 0, yaw0: 2.4 });
        }
      }),
      mat
    )
  );
  // the great crystal bell (the game turns it and ramps its glow)
  const bellR = T >= 2 ? 0.28 : 0.25;
  const orbMat = coreMaterial(SY.core, SY.magenta, 1.6);
  const orb = new THREE.Group();
  orb.position.y = yoke - 0.04;
  root.add(orb);
  const bTop = 1.18 * bellR;
  orb.add(glowMesh(shared('sy-cbell-' + bellR, () => new THREE.LatheGeometry(BELL.map(([x, y]) => new THREE.Vector2(x * bellR, y * bellR)), 8)), orbMat, [0, -bTop, 0]));
  orb.add(glowMesh(shared('sy-clapper', () => new THREE.IcosahedronGeometry(0.075, 0)), orbMat, [0, -bTop - 0.04, 0]));
  // carillon (spun about Y)
  const spinRings = new THREE.Group();
  root.add(spinRings);
  spinRings.add(
    mesh(
      cached('sy-hymn-ring-' + T, (m) => {
        m.torus(0.63, 0.026, { p: [0, ringY, 0], r3: [HALF_PI, 0, 0], ...BRASS, seg: 32, segT: 4 });
        m.torus(0.51, 0.03, { p: [0, ringY, 0], r3: [HALF_PI, 0, 0], ...RUST, seg: 24, segT: 4 });
        m.torus(0.57, 0.01, { p: [0, ringY + 0.02, 0], r3: [HALF_PI, 0, 0], ...GLOW, seg: 28, segT: 3 });
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + (k * HALF_PI);
          m.box(0.03, 0.03, 0.14, { p: [Math.sin(a) * 0.57, ringY, Math.cos(a) * 0.57], r3: [0, a, 0], ...BRASS, bevel: 0 });
        }
        const nb = T >= 2 ? 8 : 6;
        for (let i = 0; i < nb; i++) {
          const a = (i / nb) * TAU, b = a + Math.PI / nb;
          bell(m, 0.075, [Math.sin(a) * 0.63, ringY - 0.02, Math.cos(a) * 0.63], { small: true });
          xtal(m, [Math.sin(b) * 0.63, ringY + 0.02, Math.cos(b) * 0.63], [Math.sin(b) * 0.3, 1, Math.cos(b) * 0.3], 0.03, 0.1, 0.09, i % 2 ? XV : XM, { n: 4, root: 0.02 });
        }
        if (T >= 2) {
          // upper ring of tubular chimes
          const cy = Ht - 0.4;
          m.torus(0.53, 0.02, { p: [0, cy, 0], r3: [HALF_PI, 0, 0], ...BRASS, seg: 28, segT: 3 });
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU + 0.3, len = 0.2 + (i % 3) * 0.06;
            m.cyl(0.018, 0.018, len, { p: [Math.sin(a) * 0.53, cy - 0.02 - len / 2, Math.cos(a) * 0.53], ...BRASS, seg: 6 });
            m.ico(0.016, { p: [Math.sin(a) * 0.53, cy - 0.04 - len, Math.cos(a) * 0.53], ...CORE, e: 2 });
          }
        }
      }),
      mat,
      false
    )
  );
  const mz = new THREE.Object3D();
  mz.position.y = yoke - 0.04 - bTop * 0.5;
  root.add(mz);
  return { root, yaw: null, pitch: null, muzzles: [mz], recoil: [], orb, orbMat, spinRings, topY: Ht + 1.25 + 0.48 };
}

// ===========================================================================
// Cantor Bunker (cannon): a sloped rust casemate plated in bone; the turret is a bone reliquary
// helm under a mitre crest, firing bell-mouthed brass cannon with a glowing crystal throat.
function bunkerRig(tier, mat) {
  const T = tier >= 2 ? 2 : 1;
  const YY = 0.6; // yaw deck
  const k = T >= 2 ? 1.08 : 1; // turret scale
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('sy-bunker-base-' + T, (m) => {
        synodPad(m, { thorns: T < 2 });
        const y0 = PAD_TOP;
        m.lathe([[0, y0], [0.84, y0], [0.84, y0 + 0.07], [0.7, 0.5], [0.62, 0.55], [0.6, YY], [0, YY]], { r3: R8, ...RUST, seg: 8 });
        // bone armour on the eight sloped faces; firing slits on the diagonals, brass studs on the axes
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          m.box(0.44, 0.2, 0.035, { p: [Math.sin(a) * 0.725, 0.4, Math.cos(a) * 0.725], r3: [-0.57, a, 0], order: 'YXZ', ...BONE, bevel: 0.012 });
          if (i % 2) m.box(0.22, 0.03, 0.02, { p: [Math.sin(a) * 0.748, 0.425, Math.cos(a) * 0.748], r3: [-0.57, a, 0], order: 'YXZ', ...GLOW, bevel: 0 });
          else for (const s of [-1, 1]) m.ico(0.022, { p: [Math.sin(a) * 0.75 + Math.cos(a) * s * 0.15, 0.4, Math.cos(a) * 0.75 - Math.sin(a) * s * 0.15], ...BRASS });
        }
        m.torus(0.575, 0.024, { p: [0, YY, 0], r3: [HALF_PI, 0, 0], ...BRASS, seg: 24, segT: 4 });
        if (T >= 2) {
          shardBurst(m, [0.62, PAD_TOP - 0.02, 0.62], 0.48, 61, { n: 4 });
          shardBurst(m, [-0.64, PAD_TOP - 0.02, -0.6], 0.42, 67, { n: 3, cols: [XV, XM] });
          shardBurst(m, [-0.7, PAD_TOP - 0.02, 0.56], 0.26, 69, { n: 3 });
        }
      }),
      mat
    )
  );
  const yaw = new THREE.Group();
  yaw.position.y = YY;
  root.add(yaw);
  const mzc = -0.16; // mitre crest plane (z)
  yaw.add(
    mesh(
      cached('sy-bunker-yaw-' + T, (m) => {
        m.lathe([[0, 0], [0.56 * k, 0], [0.6 * k, 0.07], [0.54 * k, 0.28], [0.4 * k, 0.42], [0.2 * k, 0.46], [0, 0.46]], { r3: R8, ...BONE, seg: 8 });
        m.cyl(0.606 * k, 0.606 * k, 0.05, { p: [0, 0.07, 0], r3: R8, ...RUST, seg: 8 });
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          m.ico(0.02, { p: [Math.sin(a) * 0.565 * k, 0.07, Math.cos(a) * 0.565 * k], ...BRASS });
        }
        // bone ribs over the helm (sides and rear diagonals), lit lancets on the front diagonals
        const prof = [[0.6, 0.1], [0.545, 0.28], [0.41, 0.42], [0.2, 0.465]];
        for (const a of [HALF_PI, -HALF_PI, 0.75 * Math.PI, -0.75 * Math.PI]) {
          const sn = Math.sin(a), cs = Math.cos(a), P = prof.map(([r, y]) => [sn * (r * 0.924 + 0.02) * k, y, cs * (r * 0.924 + 0.02) * k]);
          for (let i = 0; i < 3; i++) strut(m, P[i], P[i + 1], 0.028, { ...BONE2, seg: 5 });
          m.ico(0.03, { p: P[0], ...BRASS });
        }
        for (const a of [Math.PI / 4, -Math.PI / 4]) lancet(m, 0.04, 0.08, 0.02, [Math.sin(a) * 0.53 * k, 0.12, Math.cos(a) * 0.53 * k], a, GLOW);
        // the mitre: a pointed bone crest with a brass edge and a lit lancet
        m.extrudeX([[-0.27, 0], [0.27, 0], [0.25, 0.22], [0, 0.5], [-0.25, 0.22]], 0.1, { p: [0, 0.34, mzc], r3: [0, HALF_PI, 0], ...BONE, bevel: 0.015 });
        m.extrudeX([[-0.31, -0.02], [0.31, -0.02], [0.29, 0.23], [0, 0.56], [-0.29, 0.23]], 0.06, { p: [0, 0.34, mzc - 0.005], r3: [0, HALF_PI, 0], ...BRASS, bevel: 0.01 });
        lancet(m, 0.045, 0.12, 0.02, [0, 0.44, mzc + 0.065], 0, GLOW);
        m.ico(0.035, { p: [0, 0.9, mzc], ...BRASS });
        if (T >= 2) {
          // censers on brass arms, organ-pipe exhausts, a crystal through the mitre
          m.sym((sg) => {
            m.box(0.22, 0.035, 0.035, { p: [sg * 0.6, 0.4, -0.05], ...BRASS, bevel: 0 });
            m.cyl(0.008, 0.008, 0.14, { p: [sg * 0.7, 0.33, -0.05], ...BRASS, seg: 4 });
            m.ico(0.07, { p: [sg * 0.7, 0.2, -0.05], ...BRASS, detail: 1 });
            m.torus(0.07, 0.012, { p: [sg * 0.7, 0.2, -0.05], r3: [HALF_PI, 0, 0], ...GLOW, seg: 12, segT: 3 });
          });
          for (const [x, h] of [[-0.14, 0.34], [0, 0.48], [0.14, 0.34]]) organPipe(m, x, 0.16, -0.42, h, 0.04, -1, true);
          xtal(m, [0.08, 0.74, mzc], [0.4, 1, -0.3], 0.05, 0.18, 0.14, XM);
          xtal(m, [-0.34, 0.26, -0.3], [-0.6, 1, -0.6], 0.06, 0.2, 0.14, XV);
        }
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.27, 0.44 * k);
  yaw.add(pitch);
  // pointed-arch mantlet (moves with the guns)
  pitch.add(
    mesh(
      cached('sy-bunker-mantlet-' + T, (m) => {
        const w = T >= 2 ? 0.36 : 0.24;
        lancet(m, w, 0.18, 0.1, [0, -0.2, 0.02], 0, BONE);
        lancet(m, w + 0.035, 0.18, 0.06, [0, -0.215, -0.005], 0, BRASS);
      }),
      mat
    )
  );
  const xs = T >= 2 ? [-0.19, 0.19] : [0];
  const L = T >= 2 ? 0.92 : 1.0, br = T >= 2 ? 0.074 : 0.092, lip = T >= 2 ? 0.17 : 0.235;
  const barrel = cached('sy-bunker-barrel-' + T, (m) => {
    m.cyl(br * 1.65, br * 1.65, 0.3, { p: [0, 0, -0.05], r3: RZ, ...RUST, seg: 10 });
    for (const z of [-0.17, 0.07]) m.torus(br * 1.65, 0.018, { p: [0, 0, z], ...BRASS, seg: 12, segT: 3 });
    m.cyl(br, br * 1.2, L, { p: [0, 0, 0.1 + L / 2], r3: RZ, ...OBS, seg: 12 });
    for (const f of [0.3, 0.55, 0.8]) m.torus(br * (1.2 - f * 0.2) + 0.004, 0.016, { p: [0, 0, 0.1 + L * f], ...BRASS, seg: 12, segT: 3 });
    const mouth = [[br, 0], [br * 1.25, 0.08], [lip * 0.7, 0.17], [lip, 0.24], [lip * 1.03, 0.27], [lip * 0.86, 0.265], [lip * 0.55, 0.2], [br * 0.9, 0.12]];
    m.lathe(mouth, { p: [0, 0, 0.08 + L], r3: RZ, ...BRASS, seg: 14 });
    m.cyl(br * 0.95, br * 0.95, 0.01, { p: [0, 0, 0.08 + L + 0.12], r3: RZ, ...CORE });
    m.box(0.03, 0.03, 0.2, { p: [0, br * 1.65, -0.05], ...BRASS, bevel: 0 });
  });
  const muzzles = [], recoil = [];
  for (const x of xs) {
    const g = new THREE.Group(); // recoil group, rests at z = 0
    g.position.x = x;
    pitch.add(g);
    g.add(mesh(barrel, mat));
    const mz = new THREE.Object3D();
    mz.position.z = 0.08 + L + 0.32;
    g.add(mz);
    muzzles.push(mz);
    recoil.push(g);
  }
  return { root, yaw, pitch, muzzles, recoil, topY: YY + 0.34 + 0.6 + (T >= 2 ? 0.2 : 0), recoilDist: 0.22 };
}

// ===========================================================================
// The Crown (arc, 3x3 pad): where the Afterlight touches the ground. A violet crystal spire bound
// by the Cantors in rust straps and braced by eight bone flying buttresses (each hung with a bell)
// rises from an obsidian dais; a brass cup lifts the heart (the orb), caged in bone ribs; above it
// the magenta upper spire and three prongs reach about nine units up. A levitating crown of crystal
// points and tilted halo rings turns around the heart (spinRings). muzzles[0] is the spire tip,
// muzzles[1..2] two of the prong tips.
function crownRig(tier, mat) {
  const T = tier >= 2 ? 2 : 1;
  const HY = 4.9; // heart
  const yT = 0.52; // dais deck
  const sp0 = 0.95, spH = 2.75, spR = 0.98, spTaper = 0.72; // lower spire
  const spR_at = (y) => spR * (1 - (1 - spTaper) * ((y - sp0) / spH));
  const uY = 5.68, uR = 0.46, uH = 2.3, uTip = 1.15; // upper spire
  const prongs = [0, 1, 2].map((i) => {
    const a = Math.PI / 6 + (i / 3) * TAU;
    const dir = [Math.sin(a) * 0.56, 1, Math.cos(a) * 0.56];
    const len = Math.hypot(dir[0], dir[1], dir[2]);
    const base = [Math.sin(a) * 0.42, uY + 0.12, Math.cos(a) * 0.42];
    const L = T >= 2 ? 2.3 : 2.05;
    return { a, dir, base, tip: base.map((v, j) => v + (dir[j] / len) * L), L };
  });
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('sy-crown-' + T, (m) => {
        // tiered obsidian dais, brass lip, bone deck inlaid with a glowing sigil
        m.extrudeY(oct(2.84, 0.84), 0.3, { ...OBS, bevel: 0.04 });
        m.extrudeY(oct(2.72, 0.8), 0.04, { p: [0, 0.3, 0], ...BRASS, bevel: 0.01 });
        m.extrudeY(oct(2.56, 0.75), 0.18, { p: [0, 0.34, 0], ...BONE, bevel: 0.03 });
        for (let k = 0; k < 4; k++) {
          const a = k * HALF_PI;
          m.box(3.0, 0.04, 0.02, { p: [Math.sin(a) * 2.89, 0.15, Math.cos(a) * 2.89], r3: [0, a, 0], ...GLOW, bevel: 0 });
        }
        m.torus(2.05, 0.035, { p: [0, yT, 0], r3: [HALF_PI, 0, 0], ...GLOW, seg: 48, segT: 3 });
        for (let k = 0; k < 8; k++) {
          const a = Math.PI / 8 + (k / 8) * TAU;
          m.box(0.05, 0.02, 0.62, { p: [Math.sin(a) * 1.86, yT, Math.cos(a) * 1.86], r3: [0, a, 0], ...GLOW, bevel: 0 });
        }
        // altar drum
        m.lathe([[0, yT], [1.6, yT], [1.64, yT + 0.08], [1.5, yT + 0.2], [1.34, yT + 0.3], [1.3, sp0], [0, sp0]], { r3: R8, ...OBS, seg: 8 });
        m.cyl(1.655, 1.655, 0.06, { p: [0, yT + 0.04, 0], r3: R8, ...RUST, seg: 8 });
        m.torus(1.24, 0.03, { p: [0, sp0, 0], r3: [HALF_PI, 0, 0], ...BRASS, seg: 32, segT: 4 });
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * TAU;
          m.box(0.05, 0.02, 0.22, { p: [Math.sin(a) * 1.42, yT + 0.255, Math.cos(a) * 1.42], r3: [-0.6, a, 0], order: 'YXZ', ...GLOW, bevel: 0 });
        }
        // eight piers with pinnacles, lancets and bells; flying buttresses lean onto the spire
        const R = 2.22;
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * TAU, sn = Math.sin(a), cs = Math.cos(a);
          m.box(0.34, 1.5, 0.42, { p: [sn * R, yT + 0.75, cs * R], r3: [0, a, 0], ...BONE2, bevel: 0.03 });
          m.box(0.42, 0.12, 0.5, { p: [sn * R, yT + 0.06, cs * R], r3: [0, a, 0], ...RUST, bevel: 0 });
          m.box(0.4, 0.08, 0.48, { p: [sn * R, yT + 1.5, cs * R], r3: [0, a, 0], ...BRASS, bevel: 0 });
          pinnacle(m, [sn * R, yT + 1.54, cs * R], 1.7);
          lancet(m, 0.07, 0.42, 0.02, [sn * (R + 0.21), yT + 0.42, cs * (R + 0.21)], a, GLOW);
          m.extrudeX([[R - 0.12, yT + 1.22], [R - 0.12, yT + 1.48], [1.62, 2.78], [0.88, 3.34], [0.66, 3.3], [0.66, 3.0], [1.5, 2.46]], 0.14, { r3: [0, a, 0], ...BONE, bevel: 0.02 });
          m.box(0.06, 0.06, 0.36, { p: [sn * (R + 0.34), yT + 1.32, cs * (R + 0.34)], r3: [0, a, 0], ...BRASS, bevel: 0 });
          bell(m, 0.15, [sn * (R + 0.45), yT + 1.27, cs * (R + 0.45)], { seg: 10 });
        }
        // the bound spire: violet crystal in rust straps
        m.add(crystalGeo(spR, spH, 0.3, { n: 6, taper: spTaper, root: 0.1 }), { p: [0, sp0, 0], ...XV, e: 0.55 });
        for (const y of [1.75, 2.95]) {
          const r = spR_at(y) + 0.03;
          m.cyl(r, r * 1.01, 0.16, { p: [0, y, 0], r3: [0, HALF_PI, 0], ...RUST, seg: 6 });
          for (let i = 0; i < 6; i++) {
            const a = HALF_PI + Math.PI / 6 + (i / 6) * TAU;
            m.ico(0.035, { p: [Math.sin(a) * r * 0.87, y, Math.cos(a) * r * 0.87], ...BRASS });
          }
        }
        // crystal mass at the spire's foot, between the buttresses
        const rng = new RNG(T * 101 + 7);
        for (let k = 0; k < 8; k++) {
          const a = Math.PI / 8 + (k / 8) * TAU + rng.float(-0.08, 0.08);
          const big = k % 2 === 0;
          const h = big ? rng.float(2.0, 2.9) : rng.float(1.1, 1.6), r = h * rng.float(0.13, 0.16);
          const tilt = big ? rng.float(0.32, 0.45) : rng.float(0.5, 0.7);
          const d = 0.95 + rng.float(0, 0.15);
          xtal(m, [Math.sin(a) * d, sp0 - 0.05, Math.cos(a) * d], [Math.sin(a) * Math.tan(tilt), 1, Math.cos(a) * Math.tan(tilt)], r, h * 0.7, h * 0.3, big ? XM : XV, { twist: rng.float(0, 1), root: r });
        }
        // shard growths breaking through the deck
        const bursts = T >= 2 ? 8 : 4;
        for (let k = 0; k < bursts; k++) {
          const a = Math.PI / 8 + (k / bursts) * TAU + 0.2;
          shardBurst(m, [Math.sin(a) * 1.85, yT - 0.02, Math.cos(a) * 1.85], T >= 2 ? 0.7 : 0.6, 70 + k, { n: 3, cols: k % 2 ? [XV, XM] : [XM, XV] });
        }
        if (T >= 2) {
          for (let k = 0; k < 4; k++) {
            const a = Math.PI / 4 + k * HALF_PI;
            shardBurst(m, [Math.sin(a) * 3.0, 0.28, Math.cos(a) * 3.0], 0.75, 90 + k, { n: 4, yaw0: a });
          }
        }
        // the cup that lifts the heart, its bone ribs, the collar of the upper spire
        m.lathe([[0.6, 3.52], [0.8, 3.62], [0.86, 3.84], [0.96, 4.0], [0.92, 4.06], [0.62, 3.98], [0.3, 4.02], [0, 4.02]], { ...BRASS, seg: 16 });
        m.torus(0.9, 0.02, { p: [0, 3.92, 0], r3: [HALF_PI, 0, 0], ...GLOW, seg: 24, segT: 3 });
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU, sn = Math.sin(a), cs = Math.cos(a);
          const P0 = [sn * 0.9, 4.02, cs * 0.9], P1 = [sn * 0.98, 4.85, cs * 0.98], P2 = [sn * 0.58, uY - 0.08, cs * 0.58];
          strut(m, P0, P1, 0.065, { r2: 0.055, ...BONE, seg: 6 });
          strut(m, P1, P2, 0.055, { r2: 0.045, ...BONE, seg: 6 });
          m.ico(0.075, { p: P1, ...BRASS });
          m.cone(0.04, 0.22, { p: [sn * 1.08, 4.85, cs * 1.08], r3: [cs * HALF_PI, 0, -sn * HALF_PI], ...BONE, seg: 4 });
        }
        m.lathe([[0.4, uY - 0.12], [0.6, uY - 0.08], [0.62, uY + 0.06], [0.52, uY + 0.16], [0, uY + 0.16]], { ...BRASS, seg: 12 });
        m.lathe([[0, uY - 0.3], [0.36, uY - 0.14], [0.4, uY - 0.12], [0, uY - 0.12]], { ...BRASS, seg: 12 });
        // upper spire and the three prongs
        m.add(crystalGeo(uR, uH, uTip, { n: 6, taper: 0.7, root: 0.1, lean: 0.03 }), { p: [0, uY + 0.06, 0], ...XM, e: 0.9 });
        for (const pr of prongs) xtal(m, pr.base, pr.dir, T >= 2 ? 0.17 : 0.15, pr.L * 0.74, pr.L * 0.26, XV, { root: 0.1, twist: pr.a });
        if (T >= 2) {
          for (let i = 0; i < 3; i++) {
            const a = Math.PI / 6 + Math.PI / 3 + (i / 3) * TAU;
            xtal(m, [Math.sin(a) * 0.36, uY + 0.14, Math.cos(a) * 0.36], [Math.sin(a) * 0.9, 1, Math.cos(a) * 0.9], 0.09, 0.7, 0.3, XM, { root: 0.06 });
          }
        }
      }),
      mat
    )
  );
  // the heart
  const orbMat = coreMaterial(SY.core, 0xffa8f4, 1.6);
  const orb = new THREE.Group();
  orb.position.y = HY;
  root.add(orb);
  // a faceted crystal heart (kept inside the rib cage: up 0.48, down 0.5, out 0.8)
  orb.add(glowMesh(shared('sy-crown-heart', () => new THREE.IcosahedronGeometry(0.5, 1)), orbMat));
  orb.add(glowMesh(shared('sy-crown-heart-main', () => prismGeo(0.36, 0.48, 0.5, 6, 0.08)), orbMat));
  const shard = shared('sy-crown-heart-shard', () => prismGeo(0.12, 0.4, 0.12, 5, 0.03));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3, t = i % 2 ? 1.05 : 1.4;
    orb.add(glowMesh(shard, orbMat, [Math.sin(a) * 0.36, i % 2 ? 0.14 : -0.06, Math.cos(a) * 0.36], [Math.cos(a) * t, 0, -Math.sin(a) * t]));
  }
  // the levitating crown and halo rings (spun about Y)
  const spinRings = new THREE.Group();
  root.add(spinRings);
  spinRings.add(
    mesh(
      cached('sy-crown-rings-' + T, (m) => {
        const cy = HY - 0.15;
        m.torus(1.52, 0.06, { p: [0, cy, 0], r3: [HALF_PI, 0, 0], ...BRASS, seg: 48, segT: 6 });
        m.torus(1.52, 0.02, { p: [0, cy - 0.065, 0], r3: [HALF_PI, 0, 0], ...GLOW, seg: 48, segT: 3 });
        const np = T >= 2 ? 12 : 9;
        for (let i = 0; i < np; i++) {
          const a = (i / np) * TAU, b = a + Math.PI / np;
          xtal(m, [Math.sin(a) * 1.52, cy + 0.03, Math.cos(a) * 1.52], [Math.sin(a) * 0.22, 1, Math.cos(a) * 0.22], 0.08, i % 3 ? 0.2 : 0.34, 0.24, i % 2 ? XV : XM, { n: 4, root: 0.05, twist: Math.PI / 4 });
          m.ico(0.055, { p: [Math.sin(b) * 1.52, cy + 0.05, Math.cos(b) * 1.52], ...BRASS });
          if (i % 3 === 1 || T >= 2) bell(m, 0.085, [Math.sin(b) * 1.52, cy - 0.07, Math.cos(b) * 1.52], { small: true });
        }
        m.torus(1.24, 0.035, { p: [0, HY, 0], r3: [HALF_PI + 0.38, 0, 0.12], c: SY.magenta, m: 0, ro: 0.25, e: 1.8, seg: 40, segT: 4 });
        if (T >= 2) {
          const tilt = new THREE.Euler(HALF_PI - 0.34, 0, -0.3), q = new THREE.Vector3();
          m.torus(1.32, 0.03, { p: [0, HY + 0.04, 0], r3: [tilt.x, tilt.y, tilt.z], ...BRASS, seg: 40, segT: 4 });
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU;
            q.set(Math.cos(a) * 1.32, Math.sin(a) * 1.32, 0).applyEuler(tilt);
            m.ico(0.05, { p: [q.x, HY + 0.04 + q.y, q.z], ...CORE, e: 2.4 });
          }
        }
      }),
      mat,
      false
    )
  );
  const tipY = uY + 0.06 + uH + uTip;
  const mzs = [[0, tipY, 0], prongs[0].tip, prongs[1].tip].map((p) => {
    const o = new THREE.Object3D();
    o.position.set(p[0], p[1], p[2]);
    root.add(o);
    return o;
  });
  return { root, yaw: null, pitch: null, muzzles: mzs, recoil: [], orb, orbMat, spinRings, topY: tipY + 0.25, radius: 2.9, height: tipY };
}

// ===========================================================================
// Synod Core (enemy headquarters, 3x3): a Cantor cathedral-reactor. An octagonal rotunda of bone
// and lancet light under an open rib lantern that cages the crystal heart (the orb, with a turning
// armillary: `spin`); a gabled portal with a rose window faces +Z between two bell towers; a bank
// of organ-pipe stacks vents at the rear; crystal growths break through the dais.
export function buildSynodCore(tier = 1, mat) {
  mat = mat || createModelMaterial();
  const T = tier >= 2 ? 2 : 1;
  const yT = 0.48; // deck
  const RR = 1.3; // rotunda (corner radius)
  const rTop = 2.5;
  const HY = 3.28; // heart
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('sy-core-' + T, (m) => {
        m.extrudeY(oct(2.84, 0.84), 0.28, { ...OBS, bevel: 0.04 });
        m.extrudeY(oct(2.72, 0.8), 0.04, { p: [0, 0.28, 0], ...BRASS, bevel: 0.01 });
        m.extrudeY(oct(2.58, 0.76), 0.16, { p: [0, 0.32, 0], ...BONE2, bevel: 0.03 });
        for (let k = 0; k < 4; k++) {
          const a = k * HALF_PI;
          m.box(2.6, 0.04, 0.02, { p: [Math.sin(a) * 2.89, 0.14, Math.cos(a) * 2.89], r3: [0, a, 0], ...GLOW, bevel: 0 });
        }
        // front steps
        for (let i = 0; i < 2; i++) m.box(1.2 - i * 0.2, 0.1, 0.3, { p: [0, 0.33 + i * 0.1, 2.68 - i * 0.22], ...OBS, bevel: 0.015 });
        // conduits across the deck: rotunda to towers and to the pipe bank
        for (const [x0, z0, x1, z1] of [[0.9, 0.9, 1.45, 1.45], [-0.9, 0.9, -1.45, 1.45], [0, -1.45, 0, -1.75], [1.2, -0.6, 1.9, -0.95], [-1.2, -0.6, -1.9, -0.95]]) {
          const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0);
          m.box(0.07, 0.025, len, { p: [(x0 + x1) / 2, yT + 0.005, (z0 + z1) / 2], r3: [0, a, 0], ...GLOW, e: 1.8, bevel: 0 });
        }
        // rotunda: bone drum, rust foot, brass cornice, eight lancets, corner ribs
        m.lathe([[0, yT], [RR + 0.2, yT], [RR + 0.2, yT + 0.12], [RR + 0.04, yT + 0.24], [RR, rTop - 0.2], [RR + 0.12, rTop - 0.12], [RR + 0.12, rTop], [0, rTop]], { r3: R8, ...BONE, seg: 8 });
        m.cyl(RR + 0.215, RR + 0.215, 0.07, { p: [0, yT + 0.04, 0], r3: R8, ...RUST, seg: 8 });
        m.cyl(RR + 0.14, RR + 0.14, 0.05, { p: [0, rTop - 0.06, 0], r3: R8, ...BRASS, seg: 8 });
        m.cyl(RR - 0.05, RR - 0.05, 0.03, { p: [0, rTop + 0.01, 0], r3: R8, ...OBS, seg: 8 });
        m.torus(0.9, 0.03, { p: [0, rTop + 0.02, 0], r3: [HALF_PI, 0, 0], ...GLOW, seg: 32, segT: 3 });
        const flat = RR * Math.cos(Math.PI / 8);
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * TAU, sn = Math.sin(a), cs = Math.cos(a);
          if (k === 0) continue; // the portal covers the front face
          lancet(m, 0.12, 0.82, 0.03, [sn * (flat + 0.01), yT + 0.42, cs * (flat + 0.01)], a, GLOW);
          lancet(m, 0.16, 0.82, 0.02, [sn * (flat - 0.002), yT + 0.38, cs * (flat - 0.002)], a, RUST2);
        }
        for (let k = 0; k < 8; k++) {
          const a = Math.PI / 8 + (k / 8) * TAU;
          m.box(0.12, rTop - yT - 0.35, 0.16, { p: [Math.sin(a) * (RR + 0.02), (rTop + yT + 0.2) / 2, Math.cos(a) * (RR + 0.02)], r3: [0, a, 0], ...BONE2, bevel: 0.02 });
        }
        // rib lantern caging the heart, its crown ring and the crystal finial
        for (let k = 0; k < 8; k++) {
          const a = Math.PI / 8 + (k / 8) * TAU, sn = Math.sin(a), cs = Math.cos(a);
          const P = [[RR - 0.05, rTop], [RR + 0.05, 3.2], [0.88, 3.98], [0.34, 4.42]].map(([r, y]) => [sn * r, y, cs * r]);
          strut(m, P[0], P[1], 0.075, { r2: 0.07, ...BONE, seg: 6 });
          strut(m, P[1], P[2], 0.07, { r2: 0.06, ...BONE, seg: 6 });
          strut(m, P[2], P[3], 0.06, { r2: 0.045, ...BONE, seg: 6 });
          m.ico(0.07, { p: P[1], ...BRASS });
          m.ico(0.06, { p: P[2], ...BRASS });
          m.cone(0.045, 0.26, { p: [sn * (RR + 0.2), 3.22, cs * (RR + 0.2)], r3: [cs * HALF_PI, 0, -sn * HALF_PI], ...BONE, seg: 4 });
        }
        m.torus(0.34, 0.05, { p: [0, 4.42, 0], r3: [HALF_PI, 0, 0], ...BRASS, seg: 20, segT: 5 });
        m.lathe([[0, 4.32], [0.3, 4.4], [0.34, 4.5], [0.2, 4.6], [0, 4.6]], { ...BRASS, seg: 10 });
        m.add(crystalGeo(0.17, 0.62, 0.48, { n: 6, taper: 0.75, root: 0.05 }), { p: [0, 4.58, 0], ...XM, e: 1.0 });
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * TAU + 0.6;
          xtal(m, [Math.sin(a) * 0.14, 4.58, Math.cos(a) * 0.14], [Math.sin(a) * 0.6, 1, Math.cos(a) * 0.6], 0.07, 0.28, 0.18, XV);
        }
        // nave and portal: a gabled bone hall with a rose window and a lit pointed door
        const zf = 2.3, zb = 0.9, nw = 0.66;
        m.extrudeX([[-nw, 0], [nw, 0], [nw, 1.1], [0, 1.82], [-nw, 1.1]], zf - zb, { p: [0, yT, (zf + zb) / 2], r3: [0, HALF_PI, 0], ...BONE, bevel: 0.03 });
        const rl = Math.hypot(nw, 0.72), ra = Math.atan2(0.72, nw);
        m.sym((sg) => {
          m.box(rl + 0.12, 0.07, zf - zb + 0.12, { p: [sg * nw * 0.5, yT + 1.1 + 0.36 + 0.05, (zf + zb) / 2], r3: [0, 0, -sg * ra], ...RUST, bevel: 0.015 });
          m.box(0.14, 1.1, 0.14, { p: [sg * (nw + 0.02), yT + 0.55, zf], ...BONE2, bevel: 0.02 });
          pinnacle(m, [sg * (nw + 0.02), yT + 1.1, zf], 1.1);
        });
        m.cone(0.05, 0.3, { p: [0, yT + 1.97, zf], ...BRASS, seg: 4 });
        // rose window
        const ry = yT + 1.12, rz = zf + 0.035;
        m.cyl(0.36, 0.36, 0.03, { p: [0, ry, rz - 0.015], r3: RZ, ...GLOW, e: 1.7, seg: 16 });
        m.torus(0.37, 0.035, { p: [0, ry, rz], ...BRASS, seg: 20, segT: 4 });
        m.torus(0.15, 0.025, { p: [0, ry, rz], ...BRASS, seg: 12, segT: 3 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          m.box(0.025, 0.22, 0.02, { p: [Math.sin(a) * 0.26, ry + Math.cos(a) * 0.26, rz], r3: [0, 0, -a], ...BRASS, bevel: 0 });
        }
        m.ico(0.07, { p: [0, ry, rz + 0.02], ...CORE });
        // portal
        lancet(m, 0.3, 0.42, 0.04, [0, yT, zf + 0.005], 0, GLOW);
        lancet(m, 0.25, 0.4, 0.05, [0, yT, zf + 0.012], 0, OBS);
        lancet(m, 0.36, 0.42, 0.03, [0, yT, zf - 0.005], 0, BRASS);
        // two bell towers flanking the portal
        m.sym((sg) => {
          const x = sg * 1.75, z = 1.75, top = 2.62;
          m.lathe([[0, yT], [0.6, yT], [0.6, yT + 0.1], [0.5, yT + 0.2], [0.46, top - 0.1], [0.53, top - 0.04], [0.53, top], [0, top]], { p: [x, 0, z], r3: R4, ...BONE, seg: 4 });
          m.cyl(0.62, 0.62, 0.05, { p: [x, yT + 0.03, z], r3: R4, ...RUST, seg: 4 });
          for (let k = 0; k < 4; k++) {
            const a = k * HALF_PI;
            lancet(m, 0.05, 0.55, 0.02, [x + Math.sin(a) * 0.335, yT + 0.75, z + Math.cos(a) * 0.335], a, GLOW);
          }
          for (const [px, pz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) m.box(0.09, 0.66, 0.09, { p: [x + px * 0.27, top + 0.33, z + pz * 0.27], ...BONE2, bevel: 0.015 });
          m.extrudeY(oct(0.36, 0.1), 0.06, { p: [x, top + 0.64, z], ...BRASS, bevel: 0.01 });
          m.cone(0.46, 1.15, { p: [x, top + 0.7 + 0.575, z], r3: R4, ...RUST, seg: 4 });
          m.cone(0.2, 0.5, { p: [x, top + 1.6 + 0.25, z], r3: R4, ...BONE, seg: 4 });
          m.ico(0.05, { p: [x, top + 2.12, z], ...BRASS });
          bell(m, 0.19, [x, top + 0.6, z], { seg: 10 });
          m.extrudeY(oct(0.33, 0.1), 0.05, { p: [x, top - 0.01, z], ...BRASS, bevel: 0.01 });
        });
        // organ-pipe reactor stacks at the rear
        m.box(2.3, 1.3, 0.24, { p: [0, yT + 0.65, -2.25], ...BONE2, bevel: 0.03 });
        m.box(2.42, 0.08, 0.32, { p: [0, yT + 1.32, -2.25], ...BRASS, bevel: 0.01 });
        for (const x of [-0.77, 0, 0.77]) {
          const w = x ? 0.34 : 0.42;
          m.extrudeX([[-w, 0], [w, 0], [0, w * 1.3]], 0.2, { p: [x, yT + 1.36, -2.25], r3: [0, HALF_PI, 0], ...BONE, bevel: 0.015 });
          lancet(m, 0.09, 0.62, 0.02, [x, yT + 0.25, -2.375], Math.PI, GLOW);
          lancet(m, 0.13, 0.62, 0.015, [x, yT + 0.22, -2.37], Math.PI, RUST2);
        }
        m.sym((sg) => pinnacle(m, [sg * 1.16, yT + 1.36, -2.25], 1.2));
        const pipes = [2.0, 2.6, 3.2, 3.7, 3.2, 2.6, 2.0];
        pipes.forEach((h, i) => organPipe(m, -0.93 + i * 0.31, yT, -1.98, h - 0.3, 0.12, -1, true));
        // side piers with flying buttresses onto the rotunda
        m.sym((sg) => {
          for (const z of [-0.6, 0.5]) {
            m.box(0.32, 1.45, 0.3, { p: [sg * 2.25, yT + 0.72, z], ...BONE2, bevel: 0.03 });
            pinnacle(m, [sg * 2.25, yT + 1.45, z], 1.3);
            m.extrudeX([[2.1, 1.55], [2.1, 1.82], [1.45, 2.34], [1.2, 2.36], [1.2, 2.12], [1.4, 2.06]], 0.13, { p: [0, 0, z], r3: [0, sg * HALF_PI, 0], ...BONE, bevel: 0.02 });
            lancet(m, 0.05, 0.4, 0.02, [sg * 2.415, yT + 0.4, z], sg * HALF_PI, GLOW);
          }
        });
        // crystal growths breaking through the dais
        shardBurst(m, [-2.2, yT - 0.02, 1.05], 1.25, 201, { n: 5 });
        shardBurst(m, [1.92, yT - 0.02, -1.62], 1.45, 203, { n: 5, cols: [XV, XM] });
        shardBurst(m, [-1.95, yT - 0.02, -1.7], 0.85, 205, { n: 4 });
        shardBurst(m, [1.1, yT - 0.02, 1.0], 0.6, 207, { n: 3, cols: [XV, XM] });
        // crystal breaking out through the rotunda wall and over a bell-tower roof
        shardBurst(m, [-1.18, 1.5, -0.45], 0.8, 213, { n: 3, spread: 1.0, lead: 0, yaw0: -1.9 });
        shardBurst(m, [1.18, 1.25, -0.5], 0.6, 215, { n: 3, spread: 1.0, lead: 0, yaw0: 1.3, cols: [XV, XM] });
        shardBurst(m, [1.95, 3.55, 1.6], 0.45, 217, { n: 3, spread: 0.7, lead: 0, yaw0: 0.8 });
        if (T >= 2) {
          shardBurst(m, [2.55, 0.2, 1.1], 0.8, 209, { n: 4 });
          shardBurst(m, [-0.6, yT - 0.02, -1.6], 0.55, 211, { n: 3 });
        }
      }),
      mat
    )
  );
  const orbMat = coreMaterial(SY.core, 0xff9cf2, 1.3);
  const orb = new THREE.Group();
  orb.position.y = HY;
  root.add(orb);
  // a faceted crystal heart: a cluster of bipyramids around a core, points kept inside the armillary
  orb.add(glowMesh(shared('sy-core-heart', () => new THREE.IcosahedronGeometry(0.46, 0)), orbMat));
  orb.add(glowMesh(shared('sy-core-heart-main', () => prismGeo(0.3, 0.78, 0.5, 6, 0.06)), orbMat, [0, 0.05, 0]));
  const sh = shared('sy-core-heart-shard', () => prismGeo(0.13, 0.34, 0.14, 5, 0.03));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.2, t = i % 2 ? 1.0 : 1.35;
    orb.add(glowMesh(sh, orbMat, [Math.sin(a) * 0.36, i % 2 ? 0.16 : -0.08, Math.cos(a) * 0.36], [Math.cos(a) * t, 0, -Math.sin(a) * t]));
  }
  const spin = new THREE.Group(); // armillary around the heart (the game turns it about Y)
  spin.position.y = HY;
  root.add(spin);
  spin.add(
    mesh(
      cached('sy-core-spin', (m) => {
        m.torus(0.98, 0.04, { r3: [HALF_PI + 0.36, 0, 0], ...BRASS, seg: 36, segT: 4 });
        m.torus(0.98, 0.04, { r3: [HALF_PI - 0.36, 0, 0], ...BRASS, seg: 36, segT: 4 });
        m.torus(1.02, 0.014, { r3: [HALF_PI, 0, 0], c: SY.magenta, m: 0, ro: 0.25, e: 2, seg: 36, segT: 3 });
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + Math.PI / 4;
          m.ico(0.05, { p: [Math.cos(a) * 1.02, 0, Math.sin(a) * 1.02], ...CORE, e: 2.4 });
        }
      }),
      mat,
      false
    )
  );
  return { root, orb, orbMat, spin, material: mat, topY: 5.4, radius: 2.9 };
}

// ===========================================================================
// registration
const DEFENCES = { thornspire: thornRig, refractower: refractRig, hymnpylon: hymnRig, cantorbunker: bunkerRig, crown: crownRig };
Object.assign(TOWER_BUILDERS, DEFENCES);
// no Mk III masteries for enemy defences: a tier-3 'b' request falls back to the tier-2 rig
for (const [k, fn] of Object.entries(DEFENCES)) if (!VARIANT_B[k]) VARIANT_B[k] = (mat) => fn(2, mat);
Object.assign(STRUCTURE_BUILDERS, { synodcore: buildSynodCore });

// ===========================================================================
// Afterlight props. One shared material per prop family; geometry cached per seed.
const propMats = {};
function propMat(kind) {
  if (!propMats[kind]) {
    const flat = kind === 'lumen' || kind === 'shard';
    const pm = createModelMaterial(flat ? { panelScale: 0 } : {});
    if (flat) pm.userData.uniforms.uPanelScale.value = 0;
    propMats[kind] = pm;
  }
  return propMats[kind];
}
/** The shared prop materials ({ lumen, shard, ruin, lantern }), e.g. to pulse uEmissiveBoost. */
export function synodPropMaterials() {
  for (const k of ['lumen', 'shard', 'ruin', 'lantern']) propMat(k);
  return propMats;
}
const propGeoCache = new Map();
function propGeo(key, fn) {
  if (!propGeoCache.has(key)) {
    const m = new Mesher();
    const extra = fn(m);
    const g = m.build();
    g.userData.cached = true;
    propGeoCache.set(key, { g, extra });
  }
  return propGeoCache.get(key);
}
function propMesh(geo, mat, scale = 1, cast = true) {
  const o = new THREE.Mesh(geo, mat);
  o.scale.setScalar(scale);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
}

/** Flat-shaded boulder: a displaced icosahedron squashed by sy (half of it sits below y = 0). */
function rockGeo(seed, r, { sy = 0.55, amt = 0.3, detail = 1, sx = 1, sz = 1 } = {}) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 3.1 / r + seed * 1.7) * Math.cos(v.z * 2.7 / r - seed) + Math.sin(v.y * 4.3 / r + seed * 0.37) * 0.5;
    v.multiplyScalar(1 + n * amt * 0.5);
    p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
  }
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

const LUMEN = { c: SY.lumen, m: 0.2, ro: 0.1, glass: 1, e: 1.0 };
const AMBER = { c: 0xf09a2c, m: 0.2, ro: 0.1, glass: 1, e: 0.85 };
const DARKROCK = { c: 0x2a2530, m: 0.1, ro: 0.62 };
const DARKROCK2 = { c: 0x3a3236, m: 0.1, ro: 0.7 };

/**
 * Lumen crystal cluster on a dark rock base (replaces the old green crystal fields). The seed picks
 * one of four shapes (seed % 4: spire, seam, geode, twins) and varies it. About 1.4 units across.
 */
export function buildLumenCluster(seed = 1, scale = 1) {
  const { g } = propGeo('lumen-' + seed, (m) => {
    const v = ((seed % 4) + 4) % 4, rng = new RNG(seed * 7919 + 13);
    const gold = (i) => (i % 3 === 2 ? AMBER : LUMEN);
    const cr = (p, dir, h, r, o, extra = {}) => xtal(m, p, dir, r, h * 0.72, h * 0.28, o, { n: 6, twist: rng.float(0, 1), lean: r * rng.float(-0.4, 0.4), root: r, ...extra });
    if (v === 0) {
      // spire: one tall leader and a ring of leaning satellites
      m.add(rockGeo(seed, 0.58, { sx: 1.1 }), { ...DARKROCK });
      m.add(rockGeo(seed + 3, 0.3, { detail: 0 }), { p: [0.45, 0, -0.3], ...DARKROCK2 });
      cr([0, 0.12, 0], [rng.float(-0.1, 0.1), 1, rng.float(-0.1, 0.1)], rng.float(1.25, 1.5), 0.17, LUMEN, { taper: 0.78 });
      const n = rng.int(5, 6);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rng.float(-0.3, 0.3), t = rng.float(0.35, 0.75), d = rng.float(0.16, 0.3);
        cr([Math.sin(a) * d, 0.08, Math.cos(a) * d], [Math.sin(a) * t, 1, Math.cos(a) * t], rng.float(0.42, 0.85), rng.float(0.07, 0.11), gold(i));
      }
    } else if (v === 1) {
      // seam: crystals erupting along a split in a long rock, fanning to both sides
      m.add(rockGeo(seed, 0.55, { sx: 1.55, sz: 0.85, sy: 0.5 }), { ...DARKROCK });
      const n = rng.int(6, 8);
      for (let i = 0; i < n; i++) {
        const x = -0.6 + (1.2 * i) / (n - 1) + rng.float(-0.05, 0.05), side = i % 2 ? 1 : -1;
        const h = (1 - Math.abs(x) * 0.7) * rng.float(0.65, 1.05);
        cr([x, 0.1, rng.float(-0.06, 0.06)], [x * 0.5, 1, side * rng.float(0.2, 0.6)], h, rng.float(0.08, 0.13), gold(i));
      }
    } else if (v === 2) {
      // geode: a broken rock bowl ringed with outward-pointing crystals around a glowing heart
      m.add(rockGeo(seed, 0.62, { sy: 0.42 }), { ...DARKROCK });
      const n = rng.int(7, 9);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rng.float(-0.2, 0.2), t = rng.float(0.9, 1.4), d = rng.float(0.22, 0.32);
        cr([Math.sin(a) * d, 0.14, Math.cos(a) * d], [Math.sin(a) * t, 1, Math.cos(a) * t], rng.float(0.38, 0.62), rng.float(0.07, 0.1), gold(i));
      }
      cr([0, 0.16, 0], [0.1, 1, -0.05], rng.float(0.55, 0.75), 0.13, LUMEN);
      cr([0.1, 0.16, 0.08], [0.6, 1, 0.4], 0.4, 0.08, AMBER);
    } else {
      // twins: two great crystals crossing out of a split boulder, shards at their feet
      m.add(rockGeo(seed, 0.42, {}), { p: [-0.25, 0, 0.05], ...DARKROCK });
      m.add(rockGeo(seed + 5, 0.38, {}), { p: [0.28, 0, -0.08], ...DARKROCK2 });
      cr([-0.05, 0.08, 0], [-0.5, 1, rng.float(-0.15, 0.15)], rng.float(1.2, 1.45), 0.16, LUMEN, { taper: 0.75 });
      cr([0.08, 0.08, 0.02], [0.55, 1, rng.float(-0.2, 0.2)], rng.float(0.95, 1.15), 0.14, AMBER, { taper: 0.75 });
      for (let i = 0; i < 4; i++) {
        const a = rng.float(0, TAU), d = rng.float(0.3, 0.45);
        cr([Math.sin(a) * d, 0.04, Math.cos(a) * d], [Math.sin(a) * 0.8, 1, Math.cos(a) * 0.8], rng.float(0.3, 0.5), rng.float(0.06, 0.08), gold(i + 1));
      }
    }
    // gold flakes catching light on the rock
    for (let i = 0; i < 3; i++) {
      const a = rng.float(0, TAU), d = rng.float(0.42, 0.55);
      cr([Math.sin(a) * d, 0.02, Math.cos(a) * d], [Math.sin(a), 1.2, Math.cos(a)], rng.float(0.14, 0.22), 0.04, LUMEN);
    }
  });
  return propMesh(g, propMat('lumen'), scale);
}

/** A magenta crystal growth where the Afterlight fell: a fused-glass crater bursting with shards (about 2.6 across). */
export function buildShardScar(seed = 1, scale = 1) {
  const { g } = propGeo('scar-' + seed, (m) => {
    const rng = new RNG(seed * 4241 + 7);
    // fused-glass crater: an irregular faceted ring of obsidian with a raised rim
    const prof = [[1.08, -0.07], [0.96, 0.0], [0.86, 0.065], [0.75, 0.055], [0.52, 0.0], [0.26, -0.03], [0, -0.04]];
    const lg = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 11);
    const pp = lg.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pp.count; i++) {
      v.fromBufferAttribute(pp, i);
      const a = Math.atan2(v.x, v.z), k = 1 + Math.sin(a * 3 + seed) * 0.12 + Math.sin(a * 5 - seed * 2) * 0.07;
      pp.setXYZ(i, v.x * k, v.y * (0.7 + 0.6 * Math.abs(Math.sin(a * 2 + seed))), v.z * k);
    }
    const flat = lg.toNonIndexed();
    flat.deleteAttribute('normal');
    flat.deleteAttribute('uv');
    flat.computeVertexNormals();
    m.add(flat, { c: 0x3b2756, m: 0.6, ro: 0.08 });
    // jagged rim: dark glass slivers splayed outward, and lit cracks running out over the ground
    const nr = rng.int(8, 11);
    for (let i = 0; i < nr; i++) {
      const a = (i / nr) * TAU + rng.float(-0.2, 0.2), d = rng.float(0.78, 0.92), t = rng.float(1.0, 2.4);
      xtal(m, [Math.sin(a) * d, 0.0, Math.cos(a) * d], [Math.sin(a) * t, 1, Math.cos(a) * t], 0.05, rng.float(0.12, 0.26), 0.08, { c: 0x4a2a6a, m: 0.5, ro: 0.08, glass: 1, e: 0.15 }, { n: 4, root: 0.03 });
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + rng.float(-0.4, 0.4), len = rng.float(0.45, 0.8), d = 0.92 + len / 2;
      m.box(0.03, 0.03, len, { p: [Math.sin(a) * d, 0.0, Math.cos(a) * d], r3: [0, a + rng.float(-0.25, 0.25), 0], ...GLOW, e: 1.6, bevel: 0 });
    }
    // glowing veins in the crater floor and a buried core
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + rng.float(-0.3, 0.3), len = rng.float(0.5, 0.85);
      m.box(0.035, 0.03, len, { p: [Math.sin(a) * (0.2 + len / 2), 0.0, Math.cos(a) * (0.2 + len / 2)], r3: [0, a, 0], ...GLOW, e: 1.8, bevel: 0 });
    }
    m.ico(0.2, { p: [0, -0.02, 0], ...CORE, e: 2.6, detail: 1 });
    // the central growth: tall leaders and a radial burst, some lying almost flat
    const nl = rng.int(2, 3);
    for (let i = 0; i < nl; i++) {
      const a = rng.float(0, TAU), t = i ? rng.float(0.25, 0.5) : rng.float(0, 0.15);
      xtal(m, [Math.sin(a) * 0.08, -0.05, Math.cos(a) * 0.08], [Math.sin(a) * t, 1, Math.cos(a) * t], i ? 0.12 : 0.18, rng.float(0.9, 1.3) * (i ? 0.7 : 1), rng.float(0.35, 0.5), i ? XV : XM, { root: 0.05, twist: rng.float(0, 1), lean: 0.03 });
    }
    const nb = rng.int(7, 9);
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * TAU + rng.float(-0.25, 0.25), t = rng.float(0.9, 2.2), d = rng.float(0.12, 0.22);
      const h = rng.float(0.45, 0.85);
      xtal(m, [Math.sin(a) * d, -0.03, Math.cos(a) * d], [Math.sin(a) * t, 1, Math.cos(a) * t], h * rng.float(0.14, 0.18), h * 0.72, h * 0.28, i % 3 === 1 ? XV : XM, { root: 0.04, twist: rng.float(0, 1) });
    }
    // small shards thrown onto the rim, and a few white-pink splinters
    for (let i = 0; i < 6; i++) {
      const a = rng.float(0, TAU), d = rng.float(0.75, 1.05);
      const o = i % 3 === 0 ? { c: SY.core, m: 0.1, ro: 0.1, glass: 1, e: 1.6 } : i % 2 ? XV : XM;
      xtal(m, [Math.sin(a) * d, 0.08, Math.cos(a) * d], [Math.sin(a) * rng.float(0.4, 1.2), 1, Math.cos(a) * rng.float(0.4, 1.2)], 0.05, rng.float(0.14, 0.26), 0.1, o, { n: 5, root: 0.03 });
    }
  });
  return propMesh(g, propMat('shard'), scale);
}

const RUSTY = { c: 0x6e3b24, m: 0.45, ro: 0.85 };
const RUSTY2 = { c: 0x4c2a1c, m: 0.5, ro: 0.8 };
const OLDCON = { c: 0x8a8478, m: 0.02, ro: 0.92 };
const OLDCON2 = { c: 0x5a564e, m: 0.02, ro: 0.92 };
const OLIVE = { c: 0x5f6148, m: 0.4, ro: 0.75 };
const DEADV = { c: 0x4c5a4e, m: 0.15, ro: 0.4 }; // dead Viridium: grey-green, unlit

/**
 * A ruined Perimeter-era pylon or tower stump for the Dimlands: rusted, tilted, half-buried
 * (geometry runs below y = 0; place it at ground height). seed % 3 picks a lattice power-pylon
 * stump, a toppled Vulcan turret on its sunken pad, or a broken tower drum with a fallen mast.
 */
export function buildRuinPylon(seed = 1) {
  const { g } = propGeo('ruin-' + seed, (m) => {
    const v = ((seed % 3) + 3) % 3, rng = new RNG(seed * 6151 + 3);
    if (v === 0) {
      // lattice pylon stump: four legs snapped at different heights, broken bracing, a hanging crossarm
      const tilt = [rng.float(-0.12, 0.12), 0, rng.float(-0.12, 0.12)];
      const tp = (p) => {
        const c = Math.cos(tilt[0]), s = Math.sin(tilt[0]), c2 = Math.cos(tilt[2]), s2 = Math.sin(tilt[2]);
        const y1 = p[1] * c - p[2] * s, z1 = p[1] * s + p[2] * c;
        return [p[0] * c2 - y1 * s2, p[0] * s2 + y1 * c2, z1];
      };
      const legs = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
      const hs = legs.map(() => rng.float(1.0, 2.6));
      legs.forEach(([x, z], i) => {
        m.box(0.36, 0.5, 0.36, { p: [x * 0.5, -0.05, z * 0.5], r3: [rng.float(-0.1, 0.1), rng.float(0, 1), rng.float(-0.1, 0.1)], ...OLDCON2, bevel: 0.04 });
        const top = 0.1 + hs[i], f = hs[i] / 3.2;
        strut(m, tp([x * 0.5, 0.1, z * 0.5]), tp([x * (0.5 - 0.3 * f), top, z * (0.5 - 0.3 * f)]), 0.055, { ...(i % 2 ? RUSTY : RUSTY2), seg: 4 });
      });
      for (const y of [0.7, 1.5]) {
        for (let i = 0; i < 4; i++) {
          if (rng.chance(0.35)) continue;
          const [ax, az] = legs[i], [bx, bz] = legs[(i === 0 ? 1 : i === 1 ? 3 : i === 3 ? 2 : 0)];
          if (hs[i] < y || hs[(i === 0 ? 1 : i === 1 ? 3 : i === 3 ? 2 : 0)] < y + 0.4) continue;
          const f0 = y / 3.2, f1 = (y + 0.5) / 3.2;
          strut(m, tp([ax * (0.5 - 0.3 * f0), y, az * (0.5 - 0.3 * f0)]), tp([bx * (0.5 - 0.3 * f1), y + 0.5, bz * (0.5 - 0.3 * f1)]), 0.025, { ...RUSTY, seg: 4 });
        }
      }
      // the crossarm, fallen and leaning on the stump, with a dead insulator string
      m.box(1.7, 0.09, 0.09, { p: [0.35, 0.55, 0.55], r3: [0.1, 0.5, -0.45], ...RUSTY2, bevel: 0 });
      for (let i = 0; i < 4; i++) m.cyl(0.07, 0.07, 0.045, { p: [1.0, 0.75 - i * 0.07, 0.15], ...OLDCON, c: 0xa9a49a, seg: 8 });
      m.ico(0.06, { p: [0.9, 0.05, 0.3], ...OLDCON2 });
      // a faded hazard sign hanging askew on one leg
      const sp = tp([0.42, 0.85, 0.62]);
      m.box(0.34, 0.26, 0.02, { p: sp, r3: [0.05, 0.3, 0.32], c: 0xa08a3c, m: 0.2, ro: 0.85, bevel: 0 });
      for (let i = 0; i < 3; i++) m.box(0.06, 0.3, 0.022, { p: [sp[0] - 0.1 + i * 0.1, sp[1], sp[2] + 0.004], r3: [0.05, 0.3, 0.32 + 0.6], c: 0x2a2622, m: 0.1, ro: 0.9, bevel: 0 });
    } else if (v === 1) {
      // toppled Vulcan: a sunken octagonal pad, the olive housing knocked onto its side, drooping barrels
      const pt = [rng.float(0.08, 0.16), rng.float(0, TAU), rng.float(-0.12, 0.12)];
      m.extrudeY(oct(0.9, 0.26), 0.24, { p: [0, -0.16, 0], r3: pt, ...OLDCON, bevel: 0.03 });
      m.cyl(0.45, 0.5, 0.3, { p: [0.05, 0.12, -0.05], r3: [pt[0], 0, pt[2]], ...RUSTY2, seg: 10 });
      m.extrudeX([[-0.42, 0], [0.32, 0], [0.48, 0.18], [0.36, 0.42], [-0.3, 0.46], [-0.46, 0.3]], 0.62, { p: [0.35, 0.05, 0.25], r3: [0.2, 0.9, 1.15], ...OLIVE, bevel: 0.04 });
      m.box(0.6, 0.06, 0.5, { p: [0.5, 0.42, 0.1], r3: [0.2, 0.9, 1.15], ...RUSTY, bevel: 0.01 });
      for (const k of [0, 1]) {
        const z = 0.45 + k * 0.18;
        for (let i = 0; i < 3; i++) m.cyl(0.022, 0.022, 0.6, { p: [0.65 + k * 0.1, 0.18 - i * 0.04, z + i * 0.03], r3: [1.3 + k * 0.2, 0.2, 0.3], ...RUSTY2, seg: 5 });
      }
      // faded hazard band and sandbag remnants
      for (let i = 0; i < 4; i++) m.box(0.16, 0.06, 0.02, { p: [-0.25 + i * 0.16, 0.02, 0.92], r3: [pt[0], 0, 0], c: i % 2 ? 0x2a2622 : 0x8a7a3a, m: 0.1, ro: 0.9, bevel: 0 });
      for (let i = 0; i < 3; i++) m.box(0.34, 0.15, 0.2, { p: [-0.7 + i * 0.12, 0.05, -0.55 + i * 0.32], r3: [0.1, 0.4 + i * 0.5, 0.05], c: 0x6b5d44, m: 0, ro: 1, bevel: 0.06 });
    } else {
      // broken tower drum: a concrete stump with a jagged crown, rebar, a fallen mast in the dirt
      m.cyl(0.52, 0.6, 1.0, { p: [0, 0.3, 0], r3: [rng.float(-0.06, 0.06), 0, rng.float(-0.06, 0.06)], ...OLDCON, seg: 10 });
      m.cyl(0.62, 0.62, 0.1, { p: [0, 0.2, 0], ...OLIVE, seg: 10 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + rng.float(-0.2, 0.2), h = rng.float(0.15, 0.7);
        if (rng.chance(0.25)) continue;
        m.box(0.36, h, 0.14, { p: [Math.sin(a) * 0.46, 0.8 + h / 2, Math.cos(a) * 0.46], r3: [rng.float(-0.15, 0.15), a, rng.float(-0.15, 0.15)], ...OLDCON2, bevel: 0.02 });
      }
      for (let i = 0; i < 5; i++) {
        const a = rng.float(0, TAU);
        m.cyl(0.015, 0.015, rng.float(0.4, 0.8), { p: [Math.sin(a) * 0.4, 1.05, Math.cos(a) * 0.4], r3: [Math.cos(a) * rng.float(0.2, 0.7), 0, -Math.sin(a) * rng.float(0.2, 0.7)], ...RUSTY, seg: 4 });
      }
      m.cyl(0.08, 0.1, 2.2, { p: [0.9, 0.05, 0.5], r3: [HALF_PI - 0.08, rng.float(0.6, 1.2), 0], ...RUSTY2, seg: 6 });
      m.box(0.5, 0.7, 0.06, { p: [-0.62, 0.25, 0.3], r3: [0.1, 0.9, 0.35], ...OLIVE, bevel: 0.01 });
      m.add(rockGeo(seed, 0.25, { detail: 0 }), { p: [0.55, 0, -0.55], ...OLDCON2 });
      m.add(rockGeo(seed + 1, 0.18, { detail: 0 }), { p: [-0.4, 0, -0.65], ...OLDCON });
    }
    // husks of dead Viridium at the foot (some seeds), and on some a first sprout of Lumen
    if (v !== 1 || rng.chance(0.5)) {
      for (let i = 0; i < 3; i++) {
        const a = rng.float(0, TAU), d = rng.float(0.65, 0.9);
        xtal(m, [Math.sin(a) * d, -0.05, Math.cos(a) * d], [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5], 0.06, rng.float(0.2, 0.4), 0.12, DEADV, { root: 0.04 });
      }
    }
    if (rng.chance(0.45)) {
      const a = rng.float(0, TAU), d = 0.75;
      for (let i = 0; i < 3; i++) {
        const b = a + rng.float(-0.5, 0.5);
        xtal(m, [Math.sin(a) * d, -0.02, Math.cos(a) * d], [Math.sin(b) * 0.6, 1, Math.cos(b) * 0.6], 0.05, rng.float(0.16, 0.3), 0.1, LUMEN, { root: 0.03 });
      }
    }
  });
  return propMesh(g, propMat('ruin'), 1);
}

const PORC = { c: 0xe9e6df, m: 0.15, ro: 0.22 };
const GOLDT = { c: 0xc9a24a, m: 0.95, ro: 0.28 };
const GRAPH = { c: 0x2a2d33, m: 0.7, ro: 0.45 };
const CYANL = { c: 0x5fe8ff, m: 0, ro: 0.2, e: 2.2 };
const LENS = { c: 0x7fe6ff, m: 0.1, ro: 0.1, glass: 1, e: 0.7 };

/**
 * An elegant Lantern Corps street lamp: porcelain column, gold rings, a cyan lantern. seed % 2
 * picks a shepherd's-crook post (lantern hangs at +X) or a crowned post (lantern on top).
 * Returns a Group; `group.lamp` is an Object3D at the light's centre (for a point/spot light).
 */
export function buildLanternPost(seed = 1) {
  const { g, extra } = propGeo('lantern-' + seed, (m) => {
    const v = ((seed % 2) + 2) % 2, rng = new RNG(seed * 31 + 5);
    const H = 2.45 + rng.float(-0.1, 0.15);
    m.cyl(0.2, 0.22, 0.08, { p: [0, 0.03, 0], ...GRAPH, seg: 8 });
    m.lathe([[0, 0.07], [0.18, 0.07], [0.18, 0.14], [0.14, 0.2], [0.11, 0.36], [0.075, 0.44], [0.062, H - 0.24], [0.08, H - 0.18], [0.07, H - 0.12], [0, H - 0.12]], { ...PORC, seg: 8 });
    for (const y of [0.42, H * 0.58, H - 0.2]) m.torus(y < 0.5 ? 0.082 : 0.068, 0.016, { p: [0, y, 0], r3: [HALF_PI, 0, 0], ...GOLDT, seg: 10, segT: 3 });
    m.box(0.014, 0.5, 0.014, { p: [0, 0.95, 0.068], ...CYANL, bevel: 0 });
    let lamp;
    if (v === 0) {
      // shepherd's crook, lantern hanging at +X
      const R = 0.21;
      m.torus(R, 0.022, { p: [R, H - 0.12, 0], arc: Math.PI, ...GOLDT, seg: 10, segT: 4 });
      m.torus(0.08, 0.014, { p: [R * 2 - 0.05, H + 0.02, 0], arc: Math.PI * 1.2, r3: [0, 0, 1.6], ...GOLDT, seg: 6, segT: 3 });
      const lx = R * 2, ly = H - 0.38;
      m.cyl(0.01, 0.01, 0.06, { p: [lx, H - 0.15, 0], ...GOLDT, seg: 4 });
      m.cone(0.12, 0.09, { p: [lx, ly + 0.15, 0], ...PORC, seg: 6 });
      m.cyl(0.09, 0.07, 0.2, { p: [lx, ly, 0], ...LENS, seg: 6 });
      m.cyl(0.04, 0.04, 0.15, { p: [lx, ly, 0], ...CYANL, seg: 6 });
      m.cone(0.05, 0.1, { p: [lx, ly - 0.15, 0], r3: [Math.PI, 0, 0], ...GOLDT, seg: 6 });
      lamp = [lx, ly, 0];
    } else {
      // crowned post: gold cradle, lantern and a finial on top
      const ly = H + 0.1;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI / 4;
        m.box(0.02, 0.16, 0.02, { p: [Math.sin(a) * 0.07, H - 0.04, Math.cos(a) * 0.07], r3: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], ...GOLDT, bevel: 0 });
      }
      m.cyl(0.1, 0.08, 0.24, { p: [0, ly, 0], ...LENS, seg: 6 });
      m.cyl(0.045, 0.045, 0.18, { p: [0, ly, 0], ...CYANL, seg: 6 });
      m.cone(0.13, 0.12, { p: [0, ly + 0.18, 0], ...PORC, seg: 6 });
      m.torus(0.1, 0.012, { p: [0, ly - 0.12, 0], r3: [HALF_PI, 0, 0], ...GOLDT, seg: 8, segT: 3 });
      m.cone(0.025, 0.16, { p: [0, ly + 0.32, 0], ...GOLDT, seg: 5 });
      lamp = [0, ly, 0];
    }
    return { lamp };
  });
  const root = new THREE.Group();
  root.add(propMesh(g, propMat('lantern'), 1));
  const lamp = new THREE.Object3D();
  lamp.position.set(extra.lamp[0], extra.lamp[1], extra.lamp[2]);
  root.add(lamp);
  root.lamp = lamp;
  root.userData.lamp = lamp;
  return root;
}
