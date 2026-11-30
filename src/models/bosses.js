// IRON PERIMETER: AFTERLIGHT — the Cantor Synod machines and the Shardborn bosses. Forward is +Z, ground y = 0.
// Registered into UNIT_BUILDERS. Rig: { root, body, turret, muzzles[], recoil[], wheels[], radius, height, ... }
// plus an optional tick(dt, { speed, t, phase }) for custom animation (phase = boss phase 0/1/2).
import * as THREE from 'three';
import { Mesher } from '../core/modeling.js';
import { UNIT_BUILDERS } from './units.js';

const PI = Math.PI, TAU = PI * 2;

// ---------------------------------------------------------------------------------------------- helpers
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
function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function node(parent, x, y, z) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

const _up = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _eu = new THREE.Euler();
/** Euler that turns +Y onto `dir`, after spinning `twist` about the part's own axis. */
function orient(dir, twist = 0) {
  _v.set(dir[0], dir[1], dir[2]).normalize();
  _q.setFromUnitVectors(_up, _v);
  if (twist) _q.multiply(_q2.setFromAxisAngle(_up, twist));
  _eu.setFromQuaternion(_q);
  return [_eu.x, _eu.y, _eu.z];
}
function span(a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r3: orient(d), len: Math.hypot(...d) };
}
/** Round rod from a (radius r) to b (radius r2). */
function rod(m, a, b, r, o = {}, r2 = r) {
  const s = span(a, b);
  m.cyl(r2, r, s.len, { seg: 8, ...o, p: s.p, r3: s.r3 });
}
/** Square strut from a to b. */
function strut(m, a, b, t, o = {}, t2 = t) {
  const s = span(a, b);
  m.box(t, s.len, t2, { bevel: 0, ...o, p: s.p, r3: s.r3 });
}
const dirOf = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** Faceted crystal (flat-shaded lathe): short foot, faceted shaft, pointed tip; base at the origin, along +Y. */
function crystalGeo(r, len, n = 6, tip = 0.32, foot = 0.06) {
  const pts = [[0, -len * foot], [r * 0.78, 0], [r, len * 0.12], [r * 0.86, len * (1 - tip)], [0, len]];
  const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n).toNonIndexed();
  g.computeVertexNormals();
  return g;
}
/** Crystal growing from `base` along `dir`. o.flat squashes it into a blade, o.twist turns the facets. */
function shard(m, base, dir, len, r, o = {}) {
  const { flat = 1, twist = 0, tip = 0.32, n = 6, foot = 0.06, ...rest } = o;
  m.add(crystalGeo(r, len, n, tip, foot), { ...rest, p: base, r3: orient(dir, twist), s: [1, 1, flat] });
}
/** Double-terminated crystal centred at p along dir (motes, orbiting fragments). */
function gem(m, p, dir, len, r, o = {}) {
  const { flat = 1, twist = 0, n = 5, ...rest } = o;
  const pts = [[0, -len / 2], [r, -len * 0.12], [r * 0.9, len * 0.12], [0, len / 2]];
  const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n).toNonIndexed();
  g.computeVertexNormals();
  m.add(g, { ...rest, p, r3: orient(dir, twist), s: [1, 1, flat] });
}
/** Flat-shade any geometry (crisp facets). */
function flat(g) {
  const n = g.toNonIndexed();
  n.computeVertexNormals();
  g.dispose();
  return n;
}
/** Flat-shaded icosahedron (faceted rock / core). */
function facet(m, r, o = {}) {
  m.ico(r, o);
}
/** Spray of crystals from point c around axis `ax` within cone `spread` (rad). */
function cluster(m, c, ax, n, R, o = {}) {
  const r = R.rnd;
  const [l0, l1] = o.len || [0.4, 0.9], [w0, w1] = o.rad || [0.06, 0.12];
  const spread = o.spread ?? 0.7;
  const a = new THREE.Vector3(...ax).normalize();
  const t1 = new THREE.Vector3(1, 0, 0);
  if (Math.abs(a.x) > 0.9) t1.set(0, 0, 1);
  const t2 = new THREE.Vector3().crossVectors(a, t1).normalize();
  t1.crossVectors(t2, a).normalize();
  for (let i = 0; i < n; i++) {
    const az = r() * TAU, el = (i === 0 ? 0 : 0.25 + r() * 0.75) * spread;
    const d = new THREE.Vector3().copy(a).multiplyScalar(Math.cos(el)).addScaledVector(t1, Math.sin(el) * Math.cos(az)).addScaledVector(t2, Math.sin(el) * Math.sin(az));
    const k = i === 0 ? 1 : 0.55 + r() * 0.45;
    const cols = o.cols || [SHARD, VIOLET];
    shard(m, add3(c, [d.x, d.y, d.z], o.inset ?? -0.02), [d.x, d.y, d.z], lerp(l0, l1, r()) * k, lerp(w0, w1, r()) * (0.7 + 0.3 * k), { ...cols[i % cols.length], twist: r() * PI, n: o.n ?? 6, flat: o.flat ?? 1 });
  }
}

// palette (AFTERLIGHT bible)
const SHARD = { c: 0xd85cff, m: 0, ro: 0.1, glass: 1, e: 0.55 }; // magenta crystal
const VIOLET = { c: 0x8a5cff, m: 0, ro: 0.1, glass: 1, e: 0.5 }; // violet crystal
const PALE = { c: 0xf0b8ff, m: 0, ro: 0.1, glass: 1, e: 0.7 }; // pale pink crystal (inner cores)
const CORE = { c: 0xffd6f6, m: 0, ro: 0.2, e: 3 }; // white-pink core
const GLOW = { c: 0xd85cff, m: 0, ro: 0.3, e: 2.6 }; // magenta lamp / seam
const OBS = { c: 0x17121f, m: 0.6, ro: 0.18 }; // obsidian
const OBS2 = { c: 0x2a2036, m: 0.6, ro: 0.2 }; // lighter obsidian for layering
const BONE = { c: 0xd9cbb0, m: 0.1, ro: 0.6 }; // Cantor bone plating
const BONE2 = { c: 0xbfae8e, m: 0.1, ro: 0.66 }; // aged bone
const RUST = { c: 0x9a3b2a, m: 0.5, ro: 0.5 }; // Cantor rust red
const RUST2 = { c: 0x6e2a1f, m: 0.45, ro: 0.6 }; // darker rust
const BRASS = { c: 0xb08a4a, m: 0.9, ro: 0.35 }; // Cantor brass
const IRON = { c: 0x2b2627, m: 0.7, ro: 0.5 }; // running gear
const TRACK = { c: 0x1c191a, m: 0.25, ro: 0.85 };
const DARK = { c: 0x0c0a0e, m: 0.3, ro: 0.7 };

/** A core light that pulses on its own material (dimmed when the hull chars on death). */
function coreMat(color = 0xffd6f6, intensity = 3) {
  return new THREE.MeshStandardMaterial({ color: 0x241826, emissive: color, emissiveIntensity: intensity, roughness: 0.25, metalness: 0 });
}
function charOf(mat) {
  return mat.userData?.uniforms?.uChar?.value || 0;
}

// ============================================================================================ CANTOR SYNOD
/** Hanging chime: a brass bar with a little striker bead. */
function chime(m, x, y, z, len, r = 0.012) {
  m.cyl(r, r, len, { ...BRASS, p: [x, y - len / 2, z], seg: 4 });
}
/** Lancet (pointed-arch) window on a side wall: brass frame + crystal pane. */
function lancet(m, x, y, z, w, h, s) {
  const o = (k, d) => [[z - w * k, y - d], [z + w * k, y - d], [z + w * k, y + h * 0.62], [z, y + h + d * 1.6], [z - w * k, y + h * 0.62]];
  m.extrudeX(o(1.45, 0.03), 0.03, { ...BRASS, bevel: 0, p: [x, 0, 0] });
  m.extrudeX(o(1, 0), 0.03, { ...SHARD, e: 1.1, bevel: 0, p: [x + s * 0.012, 0, 0] });
  m.box(0.035, 0.012, w * 2, { ...BRASS, bevel: 0, p: [x + s * 0.02, y + h * 0.45, z] });
}

// ---------------------------------------------------------------------------------------------- Hymnal
function hymnal(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const TX = 0.5, TW = 0.3, TL = 2.5, TH = 0.44; // tracks
  const SPIRE = [0, 1.98, 0.18];
  body.add(
    mesh(
      geo('hymnal', (m) => {
        // --- running gear
        m.sym((s) => {
          const x = s * TX;
          m.extrudeX([[-TL / 2, 0.03], [TL / 2, 0.03], [TL / 2 + 0.17, TH * 0.5], [TL / 2 - 0.02, TH], [-TL / 2 + 0.02, TH], [-TL / 2 - 0.17, TH * 0.5]], TW, { ...TRACK, p: [x, 0, 0], bevel: 0 });
          for (let i = 0; i < 9; i++) m.box(TW + 0.02, 0.028, 0.06, { ...IRON, bevel: 0, p: [x, TH + 0.008, -TL / 2 + 0.08 + (i * (TL - 0.16)) / 8] });
          for (let i = 0; i < 3; i++) m.cyl(0.15, 0.15, TW + 0.05, { ...BRASS, p: [x, 0.18, -0.62 + i * 0.62], r3: [0, 0, PI / 2], seg: 8 });
          // rust skirt with a bone trim and brass rivets
          m.extrudeX([[-1.12, 0.3], [1.1, 0.3], [1.2, 0.44], [1.12, 0.6], [-1.12, 0.6], [-1.2, 0.44]], 0.05, { ...RUST, p: [s * 0.67, 0, 0], bevel: 0 });
          m.box(0.06, 0.035, 2.2, { ...BONE, bevel: 0, p: [s * 0.68, 0.6, 0] });
        });
        // --- chassis deck
        m.box(1.3, 0.14, 2.5, { ...RUST2, p: [0, 0.6, -0.02], bevel: 0 });
        // cowcatcher: brass ribbed plough
        m.extrudeX([[1.18, 0.12], [1.5, 0.12], [1.36, 0.42], [1.2, 0.5]], 0.9, { ...IRON, bevel: 0.02 });
        for (const x of [-0.3, 0, 0.3]) m.extrudeX([[1.32, 0.13], [1.53, 0.12], [1.4, 0.42], [1.3, 0.44]], 0.04, { ...BRASS, p: [x, 0, 0], bevel: 0.006 });
        // --- narthex (cab) up front
        m.extrudeX([[0.62, 0.66], [1.32, 0.66], [1.36, 0.82], [1.12, 1.05], [0.62, 1.08]], 1.0, { ...BONE });
        m.extrudeX([[1.1, 1.04], [1.37, 0.81], [1.4, 0.83], [1.13, 1.09]], 1.04, { ...RUST, bevel: 0.01 });
        for (const x of [-0.3, 0, 0.3]) m.box(0.16, 0.05, 0.03, { ...GLOW, e: 2.2, bevel: 0, p: [x, 0.86, 1.355], r3: [-0.12, 0, 0] });
        m.box(1.02, 0.04, 0.04, { ...BRASS, bevel: 0, p: [0, 0.7, 1.33] });
        // --- nave: bone walls, brass banding, gable roof
        const NZ0 = -0.8, NZ1 = 0.82, NC = (NZ0 + NZ1) / 2, NL = NZ1 - NZ0;
        m.box(1.12, 0.72, NL, { ...BONE, p: [0, 1.03, NC], bevel: 0.03 });
        m.box(1.15, 0.05, NL + 0.02, { ...BRASS, bevel: 0, p: [0, 0.7, NC] });
        m.box(1.16, 0.06, NL + 0.04, { ...BRASS, bevel: 0, p: [0, 1.38, NC] });
        const gable = (hw, h, y) => [[-hw, y], [hw, y], [hw, y + 0.05], [0, y + h], [-hw, y + 0.05]];
        // roof: rust tiles with brass ribs and ridge
        m.add(new THREE.ExtrudeGeometry(new THREE.Shape(gable(0.68, 0.5, 0).map(([x, y]) => new THREE.Vector2(x, y))), { depth: NL + 0.16, bevelEnabled: false }), { ...RUST, p: [0, 1.38, NZ0 - 0.08] });
        for (let i = 0; i <= 3; i++) {
          const z = NZ0 - 0.04 + (i * (NL + 0.08)) / 3;
          m.sym((s) => strut(m, [s * 0.7, 1.4, z], [0, 1.9, z], 0.035, BRASS, 0.04));
        }
        m.box(0.07, 0.07, NL + 0.24, { ...BRASS, bevel: 0, p: [0, 1.89, NC] });
        // front gable face (rose window)
        const RZ = NZ1 + 0.005, RY = 1.42;
        m.extrudeX(gable(0.6, 0.5, 1.32).map(([x, y]) => [x, y]), 0.06, { ...BONE, r3: [0, PI / 2, 0], p: [0, 0, RZ - 0.03], bevel: 0.01 });
        m.torus(0.25, 0.04, { ...BRASS, p: [0, RY, RZ + 0.03], seg: 16, segT: 4 });
        m.cyl(0.23, 0.23, 0.03, { ...SHARD, e: 1.2, p: [0, RY, RZ + 0.02], r3: [PI / 2, 0, 0], seg: 16 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          m.box(0.02, 0.22, 0.02, { ...BRASS, bevel: 0, p: [Math.sin(a) * 0.11, RY + Math.cos(a) * 0.11, RZ + 0.045], r3: [0, 0, -a] });
        }
        m.cyl(0.05, 0.05, 0.05, { ...BRASS, p: [0, RY, RZ + 0.05], r3: [PI / 2, 0, 0], seg: 8 });
        m.cone(0.04, 0.22, { ...BRASS, p: [0, 1.98, NZ1 + 0.02], seg: 6 });
        // side lancets, buttresses with brass pinnacles
        m.sym((s) => {
          for (const z of [-0.5, 0.0, 0.5]) lancet(m, s * 0.565, 0.82, z, 0.09, 0.42, s);
          for (const z of [-0.78, -0.25, 0.25, 0.78]) {
            m.box(0.1, 0.62, 0.11, { ...BONE2, bevel: 0, p: [s * 0.62, 1.0, z], r3: [0, 0, s * 0.08] });
            m.box(0.13, 0.06, 0.14, { ...BRASS, bevel: 0, p: [s * 0.65, 0.72, z] });
            m.cone(0.05, 0.2, { ...BRASS, p: [s * 0.6, 1.42, z], seg: 4 });
          }
          // lamps on brass brackets
          strut(m, [s * 0.5, 1.0, 1.32], [s * 0.6, 1.12, 1.42], 0.025, BRASS);
          m.sphere(0.065, { ...GLOW, e: 3, p: [s * 0.6, 1.08, 1.44], seg: 6, segV: 4 });
          m.cone(0.07, 0.08, { ...BRASS, p: [s * 0.6, 1.17, 1.44], seg: 6 });
          // banners from the front gable eaves: rust cloth, bone sigil
          m.box(0.02, 0.5, 0.2, { ...RUST, bevel: 0, p: [s * 0.72, 1.14, 0.62] });
          m.cone(0.1, 0.12, { ...RUST, p: [s * 0.72, 0.83, 0.62], r3: [PI, 0, 0], s: [0.2, 1, 1], seg: 4 });
          m.torus(0.05, 0.014, { ...BONE, p: [s * 0.735, 1.2, 0.62], r3: [0, PI / 2, 0], seg: 8, segT: 3 });
          m.box(0.05, 0.04, 0.26, { ...BRASS, bevel: 0, p: [s * 0.72, 1.4, 0.62] });
        });
        // --- apse at the rear with the organ façade
        m.box(1.08, 0.5, 0.62, { ...BONE, bevel: 0, p: [0, 0.92, -1.08] });
        m.box(1.12, 0.06, 0.66, { ...BRASS, bevel: 0, p: [0, 1.2, -1.08] });
        m.box(1.0, 0.08, 0.5, { ...RUST2, bevel: 0, p: [0, 1.25, -1.06] });
        // rear doors (motes are released here)
        m.box(0.56, 0.44, 0.04, { ...RUST, bevel: 0, p: [0, 0.9, -1.4] });
        m.box(0.012, 0.42, 0.05, { ...DARK, bevel: 0, p: [0, 0.9, -1.405] });
        m.box(0.62, 0.05, 0.06, { ...BRASS, bevel: 0, p: [0, 1.13, -1.4] });
        m.sym((s) => m.box(0.05, 0.46, 0.06, { ...BRASS, bevel: 0, p: [s * 0.3, 0.9, -1.4] }));
        m.box(0.12, 0.04, 0.05, { ...GLOW, bevel: 0, p: [0, 1.06, -1.43] });
        // organ pipes: two ranks, tallest in the middle
        for (let row = 0; row < 2; row++) {
          const n = row ? 4 : 5;
          for (let i = 0; i < n; i++) {
            const u = n === 1 ? 0 : i / (n - 1) - 0.5;
            const x = u * (row ? 0.76 : 0.9), h = 0.48 + (1 - Math.abs(u) * 2) * 0.42 + row * 0.18;
            const r = 0.055 - row * 0.008, z = -0.96 - row * 0.15;
            m.cyl(r, r, h, { ...BRASS, p: [x, 1.29 + h / 2, z], seg: 6, open: true });
            m.cone(r, r * 2.4, { ...BRASS, p: [x, 1.29 + 0.04, z], r3: [PI, 0, 0], seg: 5 });
            m.box(r * 1.3, r * 1.1, 0.01, { ...GLOW, e: 2, bevel: 0, p: [x, 1.42 + row * 0.05, z + r * 0.95] });
          }
        }
        m.box(1.0, 0.05, 0.08, { ...RUST, bevel: 0, p: [0, 1.66, -0.93] });
        // bell tower over the nave
        const [sx, sy, sz] = SPIRE;
        m.box(0.42, 0.5, 0.42, { ...BONE, bevel: 0, p: [sx, sy - 0.26, sz] });
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) m.extrudeX([[-0.07, sy - 0.36], [0.07, sy - 0.36], [0.07, sy - 0.18], [0, sy - 0.1], [-0.07, sy - 0.18]], 0.02, { ...SHARD, e: 1.2, bevel: 0, p: [sx + dx * 0.212, 0, sz + dz * 0.212], r3: [0, dz ? PI / 2 : 0, 0] });
        m.sym((s) => {
          for (const dz of [-1, 1]) {
            m.box(0.06, 0.56, 0.06, { ...BRASS, bevel: 0, p: [sx + s * 0.21, sy - 0.25, sz + dz * 0.21] });
            m.cone(0.045, 0.16, { ...BRASS, p: [sx + s * 0.21, sy + 0.1, sz + dz * 0.21], seg: 4 });
          }
        });
        m.box(0.48, 0.05, 0.48, { ...BRASS, bevel: 0, p: [sx, sy, sz] });
        // the Afterlight grows through their machines: crystal growths on the hull
        const R = { rnd: rng(7) };
        cluster(m, [0.42, 1.24, -1.32], [0.5, 0.6, -0.6], 3, R, { len: [0.18, 0.34], rad: [0.035, 0.06], n: 5 });
        cluster(m, [-0.5, 0.66, 1.1], [-0.5, 0.8, 0.3], 2, R, { len: [0.14, 0.3], rad: [0.03, 0.05], n: 5 });
        cluster(m, [-0.46, 1.24, -1.3], [-0.4, 0.8, -0.4], 2, R, { len: [0.12, 0.24], rad: [0.03, 0.05], n: 5 });
      }),
      mat
    )
  );
  // drive sprockets turn with the tracks
  const wheels = [];
  for (const s of [-1, 1])
    for (const z of [TL / 2 + 0.02, -TL / 2 - 0.02]) {
      const w = mesh(
        geo('hymnal-sprocket', (m) => {
          m.cyl(0.17, 0.17, TW + 0.06, { ...BRASS, r3: [0, 0, PI / 2], seg: 10 });
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU;
            m.box(TW + 0.04, 0.08, 0.07, { ...IRON, bevel: 0, p: [0, Math.cos(a) * 0.19, Math.sin(a) * 0.19], r3: [-a, 0, 0] });
          }
          m.cyl(0.06, 0.06, TW + 0.1, { ...RUST, r3: [0, 0, PI / 2], seg: 6 });
        }),
        mat
      );
      w.position.set(s * TX, 0.24, z);
      body.add(w);
      wheels.push(w);
    }
  // resonator spire (aims like a turret)
  const turret = group(body, ...SPIRE);
  turret.add(
    mesh(
      geo('hymnal-spire', (m) => {
        m.cyl(0.25, 0.27, 0.07, { ...BRASS, p: [0, 0.035, 0], seg: 14 });
        m.torus(0.25, 0.022, { ...RUST, p: [0, 0.075, 0], r3: [PI / 2, 0, 0], seg: 16, segT: 3 });
        // brass reliquary cage around the crystal
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + PI / 4, dx = Math.sin(a), dz = Math.cos(a);
          rod(m, [dx * 0.22, 0.07, dz * 0.22], [dx * 0.2, 0.5, dz * 0.2], 0.018, { ...BRASS, seg: 5 });
          rod(m, [dx * 0.2, 0.5, dz * 0.2], [0, 0.86, 0], 0.018, { ...BRASS, seg: 5 }, 0.01);
        }
        m.torus(0.2, 0.016, { ...BRASS, p: [0, 0.5, 0], r3: [PI / 2, 0, 0], seg: 16, segT: 3 });
        m.cone(0.03, 0.08, { ...BRASS, p: [0, 0.9, 0], seg: 4 });
        // the resonator crystal and its seed crystals
        shard(m, [0, 0.06, 0], [0, 1, 0], 0.78, 0.1, { ...SHARD, e: 0.9 });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + 0.3;
          shard(m, [Math.sin(a) * 0.07, 0.07, Math.cos(a) * 0.07], [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5], 0.26, 0.045, { ...(i % 2 ? VIOLET : SHARD), twist: a, n: 4 });
        }
        // phonograph horn (the resonance weapon)
        m.lathe([[0.035, 0], [0.04, 0.2], [0.07, 0.36], [0.13, 0.46], [0.2, 0.5], [0.205, 0.52]], { ...BRASS, p: [0, 0.18, 0.12], r3: [PI / 2, 0, 0], seg: 10 });
        m.lathe([[0.19, 0.51], [0.12, 0.45], [0.062, 0.35], [0.03, 0.2]], { ...RUST2, p: [0, 0.18, 0.12], r3: [PI / 2, 0, 0], seg: 10 });
        m.cyl(0.03, 0.03, 0.04, { ...GLOW, e: 3, p: [0, 0.18, 0.32], r3: [PI / 2, 0, 0], seg: 8 });
        m.box(0.08, 0.1, 0.16, { ...RUST, bevel: 0, p: [0, 0.14, 0.08] });
        // hanging chimes
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + 0.2;
          chime(m, Math.sin(a) * 0.24, 0.0, Math.cos(a) * 0.24, 0.12 + (i % 3) * 0.06);
        }
      }),
      mat
    )
  );
  const ring = group(turret, 0, 0.32, 0);
  ring.add(
    mesh(
      geo('hymnal-ring', (m) => {
        m.torus(0.3, 0.012, { ...BRASS, r3: [PI / 2, 0, 0], seg: 16, segT: 3 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU;
          gem(m, [Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3], [0, 1, 0], 0.16, 0.04, { ...SHARD, e: 1 });
        }
      }),
      mat,
      false
    )
  );
  // chime clusters under the eaves sway with motion
  const chimes = [];
  for (const s of [-1, 1])
    for (const z of [-0.5, 0.5]) {
      const g = group(body, s * 0.72, 1.36, z);
      g.add(
        mesh(
          geo('hymnal-chimes', (m) => {
            m.box(0.03, 0.02, 0.22, { ...BRASS, bevel: 0 });
            for (let i = 0; i < 4; i++) chime(m, 0, 0, -0.09 + i * 0.06, 0.14 + (i % 2) * 0.08, 0.01);
          }),
          mat,
          false
        )
      );
      chimes.push(g);
    }
  const muzzles = [node(turret, 0, 0.18, 0.66)];
  const bay = node(body, 0, 0.75, -1.6);
  let k = 0;
  const tick = (dt, st = {}) => {
    const t = st.t ?? (k += dt);
    ring.rotation.y += dt * (1.2 + (st.speed || 0) * 0.6);
    ring.position.y = 0.32 + Math.sin(t * 2.1) * 0.04;
    chimes.forEach((g, i) => {
      g.rotation.z = Math.sin(t * 3.1 + i * 1.7) * (0.08 + (st.speed || 0) * 0.08);
      g.rotation.x = Math.sin(t * 2.3 + i) * 0.06;
    });
  };
  return { root, body, turret, muzzles, recoil: [], wheels, bay, radius: 1.4, height: 2.2, treads: true, tick };
}

// ---------------------------------------------------------------------------------------------- Zealot
function zealot(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const HIP = 1.0, HX = 0.27;
  body.add(
    mesh(
      geo('zealot-pelvis', (m) => {
        m.box(0.46, 0.2, 0.34, { ...IRON, p: [0, HIP, 0] });
        m.box(0.36, 0.12, 0.3, { ...RUST2, bevel: 0, p: [0, HIP + 0.13, -0.01] });
        m.sym((s) => m.cyl(0.1, 0.1, 0.12, { ...BRASS, p: [s * 0.22, HIP, 0], r3: [0, 0, PI / 2], seg: 10 }));
        // tabard front and back: rust cloth, brass hem, bone sigil
        for (const dz of [1, -1]) {
          m.box(0.3, 0.52, 0.025, { ...RUST, bevel: 0, p: [0, HIP - 0.2, dz * 0.19], r3: [dz * 0.1, 0, 0] });
          m.box(0.31, 0.04, 0.03, { ...BRASS, bevel: 0, p: [0, HIP - 0.45, dz * 0.215], r3: [dz * 0.1, 0, 0] });
        }
        m.torus(0.06, 0.012, { ...BONE, p: [0, HIP - 0.16, 0.21], r3: [0.1, 0, 0], seg: 10, segT: 3 });
        m.box(0.012, 0.16, 0.012, { ...BONE, bevel: 0, p: [0, HIP - 0.17, 0.212] });
        // fauld: bone plates hanging at the hips
        m.sym((s) => m.box(0.16, 0.2, 0.3, { ...BONE, bevel: 0.015, p: [s * 0.25, HIP - 0.06, 0.0], r3: [0, 0, s * 0.25] }));
      }),
      mat
    )
  );
  const legs = { l: null, r: null };
  for (const s of [-1, 1]) {
    const hip = group(body, s * HX, HIP, 0);
    hip.add(
      mesh(
        geo('zealot-thigh' + s, (m) => {
          m.cyl(0.09, 0.09, 0.16, { ...IRON, r3: [0, 0, PI / 2], seg: 10 });
          m.box(0.19, 0.44, 0.24, { ...BONE, p: [s * 0.02, -0.25, 0.02] });
          m.box(0.2, 0.05, 0.25, { ...BRASS, bevel: 0, p: [s * 0.02, -0.08, 0.02] });
          rod(m, [-s * 0.04, -0.1, -0.13], [-s * 0.04, -0.44, -0.1], 0.03, RUST2);
        }),
        mat
      )
    );
    const knee = group(hip, 0, -0.5, 0.03);
    knee.add(
      mesh(
        geo('zealot-shin' + s, (m) => {
          m.sphere(0.085, { ...BRASS, seg: 8, segV: 6 });
          m.cone(0.07, 0.16, { ...BONE, p: [0, 0.02, 0.1], r3: [PI / 2, 0, 0], seg: 5 });
          m.box(0.15, 0.4, 0.18, { ...RUST, p: [0, -0.24, -0.01] });
          m.box(0.17, 0.34, 0.04, { ...BONE, p: [0, -0.22, 0.09], r3: [-0.05, 0, 0] });
          m.cyl(0.06, 0.06, 0.14, { ...IRON, p: [0, -0.45, 0], r3: [0, 0, PI / 2], seg: 8 });
          // clawed foot
          m.extrudeX([[-0.16, 0], [0.24, 0], [0.28, 0.04], [0.12, 0.1], [-0.13, 0.1]], 0.2, { ...BONE2, p: [0, -0.5, 0] });
          for (const dx of [-0.06, 0.06]) m.cone(0.025, 0.09, { ...BRASS, p: [dx, -0.48, 0.3], r3: [PI / 2 + 0.3, 0, 0], seg: 4 });
          m.cone(0.025, 0.1, { ...BRASS, p: [0, -0.48, -0.2], r3: [-PI / 2 - 0.3, 0, 0], seg: 4 });
        }),
        mat
      )
    );
    legs[s < 0 ? 'l' : 'r'] = { hip, knee };
  }
  // torso: a reliquary cuirass with a mitred head (turns to aim)
  const turret = group(body, 0, HIP + 0.12, -0.02);
  turret.add(
    mesh(
      geo('zealot-torso', (m) => {
        m.cyl(0.11, 0.13, 0.12, { ...IRON, p: [0, 0.02, 0], seg: 10 });
        m.extrudeX([[-0.2, 0.06], [0.16, 0.06], [0.24, 0.3], [0.2, 0.6], [-0.18, 0.62], [-0.24, 0.32]], 0.6, { ...BONE });
        m.extrudeX([[-0.16, 0.6], [0.16, 0.6], [0.14, 0.7], [-0.14, 0.7]], 0.36, { ...RUST });
        // stole and chest sigil
        m.sym((s) => m.box(0.07, 0.5, 0.02, { ...RUST, bevel: 0, p: [s * 0.13, 0.33, 0.215], r3: [-0.15, 0, 0] }));
        m.torus(0.085, 0.018, { ...BRASS, p: [0, 0.4, 0.225], r3: [-0.15, 0, 0], seg: 12, segT: 4 });
        gem(m, [0, 0.4, 0.235], [0, 1, 0], 0.14, 0.05, { ...SHARD, e: 1.4 });
        m.box(0.6, 0.04, 0.42, { ...BRASS, bevel: 0, p: [0, 0.08, -0.02] });
        // head: dark face, magenta visor slit, bone mitre with brass trim
        m.box(0.22, 0.2, 0.22, { ...IRON, bevel: 0.02, p: [0, 0.8, 0.02] });
        m.box(0.17, 0.035, 0.02, { ...GLOW, e: 3, bevel: 0, p: [0, 0.83, 0.135] });
        // bishop's mitre: two pointed bone plates with a slit between
        const MITRE = [[-0.15, 0.86], [0.15, 0.86], [0.16, 1.1], [0.0, 1.38], [-0.16, 1.1]];
        m.extrudeX(MITRE, 0.12, { ...BONE, bevel: 0.01, r3: [0, PI / 2, 0], p: [0, 0, 0.06] });
        m.extrudeX(MITRE.map(([x, y]) => [x * 0.94, 0.86 + (y - 0.86) * 0.9]), 0.12, { ...BONE2, bevel: 0.01, r3: [0, PI / 2, 0], p: [0, 0, -0.08] });
        m.extrudeX([[-0.15, 0.84], [0.16, 0.84], [0.165, 0.92], [-0.155, 0.92]], 0.29, { ...RUST, bevel: 0 });
        m.extrudeX([[-0.15, 0.92], [0.17, 0.92], [0.17, 0.95], [-0.15, 0.95]], 0.3, { ...BRASS, bevel: 0 });
        m.box(0.04, 0.4, 0.02, { ...BRASS, bevel: 0, p: [0, 1.08, 0.125] });
        m.box(0.26, 0.035, 0.02, { ...BRASS, bevel: 0, p: [0, 1.14, 0.125] });
        gem(m, [0, 1.14, 0.14], [0, 1, 0.2], 0.18, 0.055, { ...SHARD, e: 1.6 });
        shard(m, [0, 1.32, 0.06], [0, 1, 0.1], 0.18, 0.03, { ...SHARD, e: 1, n: 4 });
        m.sym((s) => m.box(0.05, 0.22, 0.03, { ...RUST, bevel: 0, p: [s * 0.08, 0.68, -0.15] }));
        // pauldrons with brass rims and hanging chimes
        m.sym((s) => {
          m.sphere(0.17, { ...BONE, p: [s * 0.36, 0.55, 0], s: [1.05, 0.7, 1.15], seg: 10, segV: 6, thetaLen: PI * 0.62 });
          m.torus(0.16, 0.018, { ...BRASS, p: [s * 0.36, 0.5, 0], r3: [PI / 2, 0, 0], s: [1.05, 1.15, 1], seg: 14, segT: 3 });
          for (let i = 0; i < 3; i++) chime(m, s * 0.48, 0.48, -0.08 + i * 0.08, 0.12 + i * 0.03, 0.009);
        });
        // crystal resonator caged on the cannon-side pauldron
        m.cyl(0.07, 0.08, 0.05, { ...BRASS, p: [-0.38, 0.65, -0.04], seg: 6 });
        shard(m, [-0.38, 0.66, -0.04], [-0.2, 1, 0], 0.34, 0.055, { ...SHARD, e: 1.1 });
        shard(m, [-0.36, 0.66, 0.0], [-0.6, 1, 0.4], 0.2, 0.035, { ...VIOLET, n: 4 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU;
          rod(m, [-0.38 + Math.sin(a) * 0.07, 0.67, -0.04 + Math.cos(a) * 0.07], [-0.42, 1.0, -0.04], 0.01, { ...BRASS, seg: 4 });
        }
        // back: organ pipes, a little bell and a banner pole
        m.sym((s) => {
          for (let i = 0; i < 2; i++) {
            const x = s * (0.08 + i * 0.09), h = 0.62 - i * 0.16;
            m.cyl(0.035, 0.035, h, { ...BRASS, p: [x, 0.5 + h / 2, -0.24], r3: [-0.12, 0, -s * 0.08], seg: 8 });
            m.box(0.04, 0.03, 0.01, { ...DARK, bevel: 0, p: [x, 0.62, -0.2] });
          }
        });
        m.box(0.46, 0.4, 0.12, { ...RUST2, bevel: 0, p: [0, 0.38, -0.24] });
        m.extrudeY([[-0.3, -0.24], [0.3, -0.24], [0.36, -0.36], [0.2, -0.42], [0, -0.38], [-0.2, -0.42], [-0.36, -0.36]], 0.03, { ...RUST, bevel: 0, p: [0, 0.6, 0] });
        m.box(0.62, 0.62, 0.025, { ...RUST, bevel: 0, p: [0, 0.3, -0.36], r3: [0.12, 0, 0] });
        m.box(0.64, 0.04, 0.03, { ...BRASS, bevel: 0, p: [0, 0.0, -0.4], r3: [0.12, 0, 0] });
        m.torus(0.09, 0.016, { ...BONE, p: [0, 0.34, -0.375], r3: [0.12, 0, 0], seg: 10, segT: 3 });
        rod(m, [0.2, 0.3, -0.3], [0.24, 1.38, -0.34], 0.015, IRON);
        m.box(0.02, 0.42, 0.22, { ...RUST, bevel: 0, p: [0.24, 1.1, -0.46] });
        m.cone(0.11, 0.1, { ...RUST, p: [0.24, 0.84, -0.46], r3: [PI, 0, 0], s: [0.2, 1, 1], seg: 4 });
        m.torus(0.05, 0.01, { ...BONE, p: [0.252, 1.16, -0.46], r3: [0, PI / 2, 0], seg: 10, segT: 3 });
        m.box(0.03, 0.04, 0.28, { ...BRASS, bevel: 0, p: [0.24, 1.32, -0.42] });
        gem(m, [0.24, 1.44, -0.34], [0, 1, 0], 0.14, 0.035, { ...SHARD, e: 1.2 });
        // left arm: forearm down to the censer hand
        rod(m, [0.4, 0.46, 0.02], [0.46, 0.2, 0.12], 0.05, IRON);
        m.box(0.12, 0.22, 0.12, { ...BONE, bevel: 0, p: [0.46, 0.18, 0.14], r3: [0.4, 0, 0] });
        m.sphere(0.05, { ...BRASS, p: [0.47, 0.06, 0.22], seg: 6, segV: 4 });
      }),
      mat
    )
  );
  // crystal cannon on the right arm (recoils)
  const arm = group(turret, -0.44, 0.38, 0.04);
  const gun = group(arm, 0, 0, 0);
  gun.add(
    mesh(
      geo('zealot-cannon', (m) => {
        m.cyl(0.1, 0.1, 0.16, { ...IRON, r3: [0, 0, PI / 2], seg: 10 });
        m.box(0.2, 0.22, 0.66, { ...RUST, p: [0, -0.02, 0.18], bevel: 0.02 });
        m.box(0.22, 0.06, 0.62, { ...BONE, p: [0, 0.1, 0.18], bevel: 0 });
        for (const z of [-0.05, 0.2, 0.45]) m.box(0.23, 0.25, 0.04, { ...BRASS, bevel: 0, p: [0, -0.02, z] });
        // crystal battery on top in a brass cradle
        m.box(0.16, 0.04, 0.34, { ...BRASS, bevel: 0, p: [0, 0.15, 0.12] });
        shard(m, [0, 0.16, -0.06], [0, 0.5, 1], 0.55, 0.085, { ...SHARD, e: 0.9 });
        shard(m, [0.05, 0.16, 0.04], [0.5, 1, 0.25], 0.34, 0.055, { ...VIOLET });
        shard(m, [-0.05, 0.16, 0.12], [-0.45, 1, 0.45], 0.38, 0.06, { ...SHARD });
        shard(m, [0.0, 0.16, 0.22], [0.1, 1, 0.9], 0.26, 0.045, { ...PALE, n: 4 });
        // tuning-fork tines clamp the crystal barrel
        m.sym((s) => {
          strut(m, [s * 0.08, -0.02, 0.5], [s * 0.08, -0.02, 1.0], 0.035, BRASS, 0.05);
          m.cone(0.025, 0.08, { ...BRASS, p: [s * 0.08, -0.02, 1.04], r3: [PI / 2, 0, 0], seg: 4 });
        });
        m.cyl(0.09, 0.1, 0.06, { ...BRASS, p: [0, -0.02, 0.52], r3: [PI / 2, 0, 0], seg: 10 });
        shard(m, [0, -0.02, 0.5], [0, 0, 1], 0.6, 0.065, { ...SHARD, e: 1.2, tip: 0.4 });
        m.sphere(0.04, { ...CORE, p: [0, -0.02, 0.56], seg: 6, segV: 4 });
      }),
      mat
    )
  );
  // censer on a chain (swings)
  const censer = group(turret, 0.47, 0.05, 0.22);
  censer.add(
    mesh(
      geo('zealot-censer', (m) => {
        m.cyl(0.008, 0.008, 0.3, { ...BRASS, p: [0, -0.15, 0], seg: 4 });
        m.sphere(0.075, { ...BRASS, p: [0, -0.36, 0], seg: 8, segV: 6 });
        m.cone(0.07, 0.1, { ...BRASS, p: [0, -0.28, 0], seg: 8 });
        m.torus(0.075, 0.012, { ...GLOW, e: 3, p: [0, -0.36, 0], r3: [PI / 2, 0, 0], seg: 12, segT: 3 });
        m.cone(0.025, 0.06, { ...BRASS, p: [0, -0.46, 0], r3: [PI, 0, 0], seg: 5 });
      }),
      mat,
      false
    )
  );
  const muzzles = [node(gun, 0, -0.02, 1.12)];
  let k = 0, sw = 0;
  const tick = (dt, st = {}) => {
    const t = st.t ?? (k += dt);
    sw = damp(sw, (st.speed || 0) > 0.05 ? 1 : 0.35, 2, dt);
    censer.rotation.x = Math.sin(t * 3.4) * 0.5 * sw;
    censer.rotation.z = Math.cos(t * 3.4) * 0.18 * sw;
  };
  return { root, body, turret, muzzles, recoil: [gun], wheels: [], legs, walker: true, radius: 0.75, height: 2.2, tick };
}

// ============================================================================================ SHARDBORN BOSSES
/** Flat-shaded lathe (faceted obsidian / crystal bodies). */
function facetLathe(m, prof, seg, o = {}) {
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg, o.phi0 ?? 0, o.phiLen ?? TAU).toNonIndexed();
  g.computeVertexNormals();
  m.add(g, o);
}
/** Partial lathe (phi a0..a1) of a profile [[r, y], ...]. */
function latheArc(m, prof, a0, a1, o, seg = 24) {
  m.add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg, a0, a1 - a0), o);
}
/** Glowing fracture line: a zig-zag of thin emissive bars from a to b, pushed out along `n`. */
function crack(m, a, b, n, R, o = {}) {
  const k = o.k ?? 4, j = o.j ?? 0.08, w = o.w ?? 0.03;
  let p = a;
  for (let i = 1; i <= k; i++) {
    const t = i / k;
    const q = i === k ? b : [lerp(a[0], b[0], t) + (R.rnd() - 0.5) * j, lerp(a[1], b[1], t) + (R.rnd() - 0.5) * j, lerp(a[2], b[2], t) + (R.rnd() - 0.5) * j];
    const s = span(add3(p, n, 0.01), add3(q, n, 0.01));
    m.box(w, s.len + w, w, { ...GLOW, e: o.e ?? 3, c: o.c ?? 0xff7ae8, bevel: 0, p: s.p, r3: s.r3 });
    p = q;
  }
}
/** Shared phase response: glow multiplier and spin multiplier. */
const PHASE_GLOW = [1, 1.3, 1.65];
const PHASE_SPIN = [1, 1.7, 2.6];

/**
 * Yaw-swinging leg mount. The game's crawlLegs drive `g.rotation.x`; the mount turns that axis vertical so legs
 * sweep fore and aft about the hip (feet stay on the ground). Returns { g, az, thigh, knee } groups; the leg is
 * built along local +X (outward) inside `az`.
 */
function sweepLeg(parent, x, y, z, a) {
  const mount = group(parent, x, y, z);
  mount.rotation.z = PI / 2;
  const g = group(mount);
  const un = group(g);
  un.rotation.z = -PI / 2;
  const az = group(un);
  az.rotation.y = a - PI / 2;
  const thigh = group(az);
  return { g, az, thigh };
}

// ---------------------------------------------------------------------------------------------- Choirmother
function choirmother(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const HY = 2.3; // the chalice (pelvis) that cradles the womb
  const W = [0, HY + 0.58, 0.18]; // womb centre
  const KNEE = [1.12, 0.78, 0], FOOT = [1.95, -(HY - 0.15), 0];
  const LEGS = [[0.85, 0], [-0.85, 0], [2.3, PI], [-2.3, PI]]; // azimuth from +Z, gait phase
  // torso axis: rises from the back of the chalice and leans over the womb
  const TB = [0, HY + 0.05, -0.88], LEAN = 0.2;
  const tp = (u, dz = 0, dx = 0) => [dx, TB[1] + u * Math.cos(LEAN) - dz * Math.sin(LEAN), TB[2] + u * Math.sin(LEAN) + dz * Math.cos(LEAN)];
  const SH = tp(1.95);
  const R = { rnd: rng(31) };
  body.add(
    mesh(
      geo('choirmother', (m) => {
        // the chalice: a faceted obsidian bowl rimmed in violet light, crystal petals rising round it
        facetLathe(m, [[0.18, HY - 0.5], [0.72, HY - 0.42], [1.1, HY - 0.18], [1.3, HY + 0.12], [1.22, HY + 0.2], [0.95, HY + 0.02], [0.5, HY - 0.08], [0.0, HY - 0.1]], 12, { ...OBS });
        m.torus(1.26, 0.03, { ...VIOLET, e: 1.6, p: [0, HY + 0.16, 0], r3: [PI / 2, 0, 0], seg: 28, segT: 3 });
        m.torus(0.92, 0.025, { ...SHARD, e: 1.6, p: [0, HY - 0.26, 0], r3: [PI / 2, 0, 0], seg: 24, segT: 3 });
        for (let i = 0; i < 9; i++) {
          const a = PI * 0.42 + (i / 8) * PI * 1.16;
          const back = -Math.cos(a);
          const len = 1.05 - back * 0.35 + (i % 2) * 0.18;
          shard(m, [Math.sin(a) * 1.12, HY + 0.08, Math.cos(a) * 1.12], [Math.sin(a) * 0.62, 1, Math.cos(a) * 0.62], len, 0.22, { ...(i % 2 ? VIOLET : SHARD), flat: 0.36, twist: a + PI / 2, tip: 0.5 });
        }
        for (const [a] of LEGS) m.sphere(0.27, { ...OBS2, p: [Math.sin(a) * 1.0, HY - 0.15, Math.cos(a) * 1.0], seg: 8, segV: 6 });
        // the gown: crystal shards hanging beneath the chalice, a great stalactite at its heart
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU + 0.26;
          const len = 0.9 + Math.abs(Math.sin(i * 2.3)) * 0.5;
          shard(m, [Math.sin(a) * 0.95, HY - 0.25, Math.cos(a) * 0.95], [Math.sin(a) * 0.3, -1, Math.cos(a) * 0.3], len, 0.14, { ...(i % 2 ? SHARD : VIOLET), flat: 0.5, twist: a + PI / 2, tip: 0.45 });
        }
        shard(m, [0, HY - 0.4, 0], [0, -1, 0], 1.3, 0.3, { ...VIOLET, tip: 0.55, n: 7 });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU;
          shard(m, [Math.sin(a) * 0.4, HY - 0.38, Math.cos(a) * 0.4], [Math.sin(a) * 0.35, -1, Math.cos(a) * 0.35], 0.85, 0.12, { ...SHARD, twist: a });
        }
        // torso: an obsidian hourglass rising from the back of the chalice
        facetLathe(m, [[0.55, 0], [0.44, 0.55], [0.32, 0.9], [0.38, 1.25], [0.54, 1.62], [0.62, 1.86], [0.34, 2.02], [0.0, 2.04]], 8, { ...VIOLET, e: 0.25, p: TB, r3: [LEAN, 0, 0] });
        facetLathe(m, [[0.47, 0.02], [0.37, 0.55], [0.27, 0.9], [0.31, 1.25], [0.45, 1.6]], 8, { ...OBS, p: TB, r3: [LEAN, 0, 0], s: [1.08, 1, 1.08] });
        // violet bands of light round the torso, a crystal sternum and ribcage round the heart
        for (const [u, r] of [[0.3, 0.48], [0.62, 0.4], [1.62, 0.53]]) m.torus(r, 0.022, { ...VIOLET, e: 1.8, p: tp(u), r3: [PI / 2 + LEAN, 0, 0], seg: 16, segT: 3 });
        for (let i = 0; i < 4; i++) shard(m, tp(0.75 + i * 0.27, 0.28), [0, -0.35, 1], 0.38 - i * 0.03, 0.08, { ...(i % 2 ? VIOLET : PALE), flat: 0.5, n: 4 });
        for (let i = 0; i < 4; i++) {
          const u = 1.0 + i * 0.2, len = 0.62 + Math.sin((i / 3) * PI) * 0.28;
          m.sym((s) => shard(m, tp(u, -0.12, s * 0.22), [s * 0.85, 0.3 - i * 0.05, 0.85], len, 0.065, { ...(i % 2 ? VIOLET : SHARD), flat: 0.5, twist: s * 0.6 }));
        }
        // shoulders, cradling arms with crystal-bladed forearms
        m.sphere(0.52, { ...OBS, p: SH, s: [1.7, 0.48, 0.88], r3: [LEAN, 0, 0], seg: 10, segV: 6 });
        m.torus(0.5, 0.025, { ...VIOLET, e: 1.6, p: add3(SH, [0, 0.12, 0]), r3: [PI / 2 + LEAN, 0, 0], s: [1.7, 0.9, 1], seg: 24, segT: 3 });
        m.sym((s) => {
          const sh = [s * 0.78, SH[1] - 0.04, SH[2]], el = [s * 1.5, 3.25, -0.2], hd = [s * 0.5, HY + 0.38, 1.0];
          m.sphere(0.22, { ...OBS2, p: sh, seg: 8, segV: 6 });
          rod(m, sh, el, 0.15, { ...OBS, seg: 6 }, 0.11);
          m.sphere(0.14, { ...OBS2, p: el, seg: 8, segV: 5 });
          shard(m, el, [s * 0.3, 1, -0.2], 0.5, 0.07, { ...SHARD, twist: 0.4 });
          shard(m, add3(el, dirOf(el, hd), 0.02), dirOf(el, hd), 1.75, 0.14, { ...VIOLET, flat: 0.45, twist: s * 0.5, tip: 0.45 });
          rod(m, el, add3(el, dirOf(el, hd), 0.6), 0.1, { ...OBS, seg: 6 }, 0.075);
          // great crystal wings rising from the back of the shoulders
          const wb = add3(SH, [s * 0.45, 0.05, -0.28]);
          shard(m, wb, [s * 0.4, 1, -0.3], 1.85, 0.2, { ...SHARD, flat: 0.4, twist: s * 0.3, tip: 0.5 });
          shard(m, add3(wb, [s * 0.14, -0.08, 0]), [s * 0.95, 0.72, -0.32], 1.55, 0.17, { ...VIOLET, flat: 0.4, twist: s * 0.3, tip: 0.5 });
          shard(m, add3(wb, [s * 0.22, -0.16, 0.05]), [s * 1, 0.18, -0.18], 1.1, 0.13, { ...SHARD, flat: 0.4, twist: s * 0.2, tip: 0.5 });
          m.torus(0.22, 0.022, { ...VIOLET, e: 1.6, p: sh, r3: [0, PI / 2, 0], seg: 12, segT: 3 });
          // crystal pauldron spikes
          shard(m, add3(sh, [0, 0.12, 0]), [s * 0.45, 1, 0.1], 0.7, 0.09, { ...SHARD, twist: s });
          shard(m, add3(sh, [s * 0.1, 0.05, 0.12]), [s * 0.9, 0.6, 0.35], 0.45, 0.07, { ...VIOLET, twist: s * 2 });
        });
        // head: a tall faceted mask with a weeping slit of light
        rod(m, tp(1.98), tp(2.22), 0.1, { ...OBS2, seg: 6 });
        const HB = tp(2.14);
        facetLathe(m, [[0, 0], [0.19, 0.08], [0.25, 0.32], [0.22, 0.6], [0.12, 0.78], [0, 0.84]], 7, { ...OBS, p: HB, r3: [LEAN, 0, 0], s: [0.9, 1, 1] });
        // a hood of crystal, open at the face
        facetLathe(m, [[0.34, -0.06], [0.37, 0.3], [0.33, 0.62], [0.18, 0.92], [0.0, 1.04]], 9, { ...SHARD, e: 0.45, p: add3(HB, [0, 0, -0.03]), r3: [LEAN, 0, 0], phi0: 0.62, phiLen: TAU - 1.24 });
        facetLathe(m, [[0.0, 1.04], [0.18, 0.92], [0.33, 0.62], [0.37, 0.3], [0.34, -0.06]], 9, { ...OBS2, p: add3(HB, [0, 0, -0.03]), r3: [LEAN, 0, 0], phi0: 0.62, phiLen: TAU - 1.24, s: [0.97, 0.98, 0.97] });
        m.box(0.045, 0.4, 0.03, { ...CORE, bevel: 0, p: add3(tp(2.52, 0.235), [0, 0, 0.01]), r3: [LEAN - 0.08, 0, 0] });
        // tiara of small spikes round the brow
        for (let i = 0; i < 7; i++) {
          const a = -1.2 + (i / 6) * 2.4, d = [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5 + 0.2];
          shard(m, tp(3.0, Math.cos(a) * 0.2 - 0.05, Math.sin(a) * 0.24), d, i === 3 ? 0.55 : 0.28 + (i % 2) * 0.08, 0.05, { ...(i % 2 ? VIOLET : SHARD), n: 4 });
        }
        m.sym((s) => m.box(0.02, 0.24, 0.02, { ...GLOW, e: 3, bevel: 0, p: tp(2.3, 0.2, s * 0.09), r3: [LEAN - 0.2, 0, s * 0.08] }));
        // a geode of pale crystal round the womb
        for (let i = 0; i < 8; i++) {
          const a = i * 0.785 + 0.4, el = (i % 2 ? 0.55 : -0.15);
          const d = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)];
          shard(m, add3(W, d, 0.35), d, 0.55 + (i % 3) * 0.12, 0.09, { ...PALE, e: 0.8, twist: a });
        }
        // motes gestating round the womb (crystal eggs)
        for (let i = 0; i < 10; i++) {
          const a = i * 2.4, el = -0.6 + (i / 9) * 1.3;
          const d = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)];
          gem(m, add3(W, d, 0.7), d, 0.3, 0.08, { ...PALE, e: 1.1 });
        }
      }),
      mat
    )
  );
  // the womb-cluster: a lumpy core of white-pink light on its own pulsing material
  const coreM = coreMat(0xffd6f6, 2.0);
  const womb = group(body, ...W);
  womb.add(
    mesh(
      geo('choirmother-womb', (m) => {
        m.ico(0.5, { ...CORE, detail: 1 });
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9, el = Math.sin(i * 1.7) * 0.7;
          m.ico(0.24 + (i % 3) * 0.05, { ...CORE, p: [Math.sin(a) * Math.cos(el) * 0.48, Math.sin(el) * 0.48, Math.cos(a) * Math.cos(el) * 0.48] });
        }
      }),
      coreM,
      false
    )
  );
  const heart = group(body, ...tp(1.32, 0.12));
  heart.add(mesh(geo('choirmother-heart', (m) => m.ico(0.2, { ...CORE })), coreM, false));
  // front petals hinged on the chalice rim: they lean over the womb, and are thrown open as she weakens
  const petals = [];
  for (let i = 0; i < 4; i++) {
    const a = -0.75 + (i / 3) * 1.5;
    const piv = group(body, Math.sin(a) * 1.1, HY + 0.1, Math.cos(a) * 1.1);
    piv.rotation.y = a;
    const p = group(piv);
    p.add(mesh(geo('choirmother-petal', (m) => shard(m, [0, 0, 0], [0, 1, 0], 1.2, 0.2, { ...SHARD, flat: 0.34, tip: 0.5, e: 0.75 })), mat));
    petals.push(p);
  }
  // halo of shards behind the head
  const haloPiv = group(body, ...tp(2.55, -0.42));
  haloPiv.rotation.x = LEAN - 0.15;
  const halo = group(haloPiv);
  halo.add(
    mesh(
      geo('choirmother-halo', (m) => {
        m.torus(0.66, 0.035, { ...VIOLET, e: 1.4, seg: 28, segT: 4 });
        m.torus(0.5, 0.02, { ...SHARD, e: 1.6, seg: 24, segT: 3 });
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU;
          const d = [Math.cos(a), Math.sin(a), 0];
          shard(m, add3([0, 0, 0], d, 0.64), d, i % 2 ? 0.32 : 0.62, 0.05, { ...(i % 2 ? VIOLET : SHARD), flat: 0.5, n: 4 });
        }
      }),
      mat,
      false
    )
  );
  // orbiting fragments round the chalice (two counter-rotating rings)
  const orbits = [];
  for (const [r, n, tilt, y, seed] of [[1.8, 10, 0.16, HY + 0.7, 3], [2.25, 8, -0.2, HY + 1.25, 5]]) {
    const piv = group(body, 0, y, 0);
    piv.rotation.x = tilt;
    piv.rotation.z = tilt * 0.6;
    const o = group(piv);
    const rr = rng(seed);
    o.add(
      mesh(
        geo('choirmother-orbit' + seed, (m) => {
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + rr() * 0.4;
            gem(m, [Math.sin(a) * r, (rr() - 0.5) * 0.3, Math.cos(a) * r], [rr() - 0.5, 1, rr() - 0.5], 0.26 + rr() * 0.24, 0.07 + rr() * 0.03, { ...(i % 2 ? SHARD : VIOLET), e: 0.9 });
          }
        }),
        mat,
        false
      )
    );
    orbits.push(o);
  }
  // motes being born: they rise out of the womb, arc outward and fall away (looped by tick)
  const motes = [];
  for (let i = 0; i < 4; i++) {
    const mo = group(body, ...W);
    mo.add(mesh(geo('choirmother-mote', (m) => {
      gem(m, [0, 0, 0], [0, 1, 0], 0.32, 0.1, { ...SHARD, e: 1.1 });
      m.ico(0.06, { ...CORE });
    }), mat, false));
    motes.push({ o: mo, a: i * 1.6 + 0.4, t: i / 4 });
  }
  // cracks (phase 1+) and shoulder shells that break away (phase 2)
  const cracks = mesh(
    geo('choirmother-cracks', (m) => {
      const C = { rnd: rng(77) };
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.3;
        crack(m, [Math.sin(a) * 0.6, HY - 0.43, Math.cos(a) * 0.6], [Math.sin(a) * 1.26, HY + 0.1, Math.cos(a) * 1.26], [Math.sin(a) * 0.06, -0.03, Math.cos(a) * 0.06], C, { k: 3 });
      }
      for (let i = 0; i < 3; i++) {
        const a = -0.9 + i * 0.9;
        crack(m, tp(0.1, 0.5, Math.sin(a) * 0.4), tp(1.5, 0.36, Math.sin(a) * 0.3), [0, 0.02, 0.06], C, { k: 5, j: 0.1 });
      }
      m.sym((s) => crack(m, add3(SH, [s * 0.1, 0.2, 0.25]), add3(SH, [s * 0.82, 0.05, 0.05]), [0, 0.06, 0.08], C, { k: 4 }));
      crack(m, tp(2.78, 0.1), tp(2.3, 0.2), [0, 0, 0.02], C, { k: 3, w: 0.02 });
    }),
    mat,
    false
  );
  cracks.visible = false;
  body.add(cracks);
  const shells = [];
  for (const s of [-1, 1]) {
    const sh = group(body, ...add3(SH, [s * 0.66, 0.16, -0.06]));
    sh.rotation.x = LEAN;
    sh.add(mesh(geo('choirmother-shell' + s, (m) => {
      m.sphere(0.38, { ...OBS2, s: [1.2, 0.42, 1.1], seg: 8, segV: 5, thetaLen: PI * 0.5 });
      m.torus(0.38, 0.022, { ...VIOLET, e: 1.4, r3: [PI / 2, 0, 0], s: [1.2, 1.1, 1], seg: 14, segT: 3 });
      shard(m, [s * 0.18, 0.1, -0.05], [s * 0.6, 1, -0.2], 0.55, 0.065, { ...SHARD, flat: 0.6 });
    }), mat));
    shells.push({ o: sh, s, home: sh.position.clone() });
  }
  // legs
  const crawlLegs = [], legRigs = [];
  const SHIN = [FOOT[0] - KNEE[0], FOOT[1] - KNEE[1], 0], ANK = [SHIN[0] * 0.76, SHIN[1] * 0.76, 0];
  for (const [a, ph] of LEGS) {
    const L = sweepLeg(body, Math.sin(a) * 1.0, HY - 0.15, Math.cos(a) * 1.0, a);
    L.thigh.add(
      mesh(
        geo('choirmother-thigh', (m) => {
          rod(m, [0, 0, 0], KNEE, 0.24, { ...OBS, seg: 6 }, 0.16);
          shard(m, [0.15, 0.22, 0], dirOf([0, 0, 0], KNEE), 1.05, 0.11, { ...VIOLET, flat: 0.35, twist: PI / 2, tip: 0.6 });
          m.sphere(0.18, { ...OBS2, p: KNEE, seg: 8, segV: 6 });
          shard(m, add3(KNEE, [0, 0.08, 0]), [0.3, 1, 0], 0.75, 0.08, { ...SHARD, flat: 0.55 });
          shard(m, add3(KNEE, [-0.1, 0.05, 0]), [-0.5, 1, 0.3], 0.42, 0.055, { ...VIOLET, flat: 0.6 });
        }),
        mat
      )
    );
    const knee = group(L.thigh, ...KNEE);
    knee.add(
      mesh(
        geo('choirmother-shin', (m) => {
          rod(m, [0, 0, 0], ANK, 0.17, { ...OBS, seg: 6 }, 0.08);
          shard(m, [0.08, -0.1, 0], [SHIN[0] + 0.25, SHIN[1], 0], Math.hypot(...SHIN) * 0.62, 0.14, { ...SHARD, flat: 0.3, twist: PI / 2, tip: 0.7 });
          shard(m, add3(ANK, SHIN, -0.05), SHIN, Math.hypot(...SHIN) * 0.3, 0.1, { ...SHARD, e: 0.9, tip: 0.55 });
          m.torus(0.09, 0.018, { ...VIOLET, e: 1.8, p: ANK, r3: [PI / 2, 0, 0.25], seg: 10, segT: 3 });
        }),
        mat
      )
    );
    crawlLegs.push({ g: L.g, side: Math.sign(Math.sin(a)), phase: ph });
    legRigs.push({ g: L.g, thigh: L.thigh, knee, sx: Math.sign(Math.sin(a)), prev: 0, lift: 0 });
  }
  const muzzles = [node(body, ...tp(1.32, 0.5)), node(body, 0.5, HY + 0.38, 1.1), node(body, -0.5, HY + 0.38, 1.1), node(body, ...tp(2.5, 0.3))];
  const bay = node(body, W[0], W[1] - 0.1, W[2] + 0.8);
  let k = 0, glow = 1, spin = 1, open = 0, brk = 0;
  const tick = (dt, st = {}) => {
    const t = st.t ?? (k += dt), ph = Math.min(2, st.phase | 0);
    glow = damp(glow, PHASE_GLOW[ph], 2, dt);
    spin = damp(spin, PHASE_SPIN[ph], 2, dt);
    open = damp(open, ph * 0.5, 1.5, dt);
    brk = damp(brk, ph >= 2 ? 1 : 0, 1.2, dt);
    const ch = 1 - charOf(mat);
    // heartbeat: a double pulse, faster when angry
    const hb = t * (0.9 + ph * 0.45);
    const beat = Math.pow(Math.max(0, Math.sin(hb * TAU)), 6) + 0.6 * Math.pow(Math.max(0, Math.sin(hb * TAU - 0.9)), 6);
    coreM.emissiveIntensity = ((1.5 + beat * 1.3) * glow + (ph >= 2 ? Math.random() * 0.6 : 0)) * ch;
    womb.scale.setScalar(1 + beat * 0.07 + open * 0.1);
    womb.rotation.y += dt * 0.3 * spin;
    if (mat.userData.uniforms) mat.userData.uniforms.uEmissiveBoost.value = lerp(1, glow, 0.35) * (0.95 + beat * 0.08);
    halo.rotation.z += dt * 0.35 * spin;
    orbits[0].rotation.y += dt * 0.5 * spin;
    orbits[1].rotation.y -= dt * 0.34 * spin;
    petals.forEach((p, i) => (p.rotation.x = -0.32 + open * 1.0 - Math.sin(t * 1.1 + i) * 0.05 - beat * 0.06));
    cracks.visible = ph >= 1;
    for (const S of shells) {
      S.o.position.set(S.home.x + S.s * brk * (0.4 + Math.sin(t * 0.9) * 0.06), S.home.y + brk * (0.35 + Math.sin(t * 1.3 + S.s) * 0.1), S.home.z - brk * 0.15);
      S.o.rotation.z = S.s * brk * (0.55 + Math.sin(t * 0.7) * 0.12);
    }
    // motes: born from the womb, they rise, arc outward and fall away, shrinking to nothing
    for (const M of motes) {
      M.t += dt * (0.24 + ph * 0.14);
      if (M.t > 1) {
        M.t -= 1;
        M.a += 2.4;
      }
      const u = M.t, r = 0.3 + u * 2.4;
      M.o.position.set(W[0] + Math.sin(M.a) * r, W[1] + 0.5 + Math.sin(u * PI) * 1.1 - u * u * (W[1] + 0.3), W[2] + Math.cos(M.a) * r);
      M.o.scale.setScalar(Math.min(1, u * 6) * (u > 0.8 ? (1 - u) * 5 : 1) * 1.15 + 0.001);
      M.o.rotation.y += dt * 3;
      M.o.rotation.z = Math.sin(u * 6) * 0.5;
    }
    // stride: lift each leg while it swings forward (the game sweeps the hips through crawlLegs)
    for (const L of legRigs) {
      const th = L.g.rotation.x, dth = (th - L.prev) / Math.max(dt, 1e-3);
      L.prev = th;
      L.lift = damp(L.lift, clamp01(-L.sx * dth * 2.2), 8, dt);
      L.thigh.rotation.z = L.lift * 0.3;
      L.knee.rotation.z = -L.lift * 0.4;
    }
  };
  return { root, body, turret: null, muzzles, recoil: [], wheels: [], crawlLegs, bay, radius: 2.6, height: 5.2, tick };
}

// ---------------------------------------------------------------------------------------------- Glass Leviathan
function glassleviathan(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const yS = (z) => 1.86 - 0.032 * z * z; // spine height
  const hw = (z) => 1.62 * Math.sqrt(Math.max(0, 1 - (z / 4.3) ** 2)); // half-beam of the ribcage
  const RIBS = [1.75, 0.9, 0.05, -0.8, -1.65, -2.5];
  const SAILS = [[-1.5, 1.6], [0.02, 2.35], [1.45, 1.6]];
  const HEART = [0, 1.08, 0.1];
  const OUT = 1.5; // outrigger keels
  // the keels stay on the ground; everything above floats on them (the hull breathes and bobs)
  body.add(
    mesh(
      geo('glassleviathan-keels', (m) => {
        m.extrudeX([[-3.2, 0.04], [2.8, 0.04], [3.45, 0.34], [3.75, 0.8], [3.48, 0.76], [2.62, 0.44], [-3.0, 0.44], [-3.45, 0.24]], 0.18, { ...VIOLET, e: 0.7, bevel: 0.03 });
        m.box(0.05, 0.03, 6.0, { ...GLOW, e: 3, bevel: 0, p: [0, 0.035, -0.1] });
        m.box(0.22, 0.06, 5.8, { ...OBS, bevel: 0, p: [0, 0.46, -0.15] });
        m.sym((s) => {
          m.extrudeX([[-2.3, 0.04], [1.8, 0.04], [2.35, 0.3], [2.6, 0.68], [2.36, 0.64], [1.62, 0.38], [-2.1, 0.38], [-2.5, 0.2]], 0.15, { ...SHARD, e: 0.7, p: [s * OUT, 0, 0], bevel: 0.025 });
          m.box(0.04, 0.03, 4.1, { ...GLOW, e: 3, bevel: 0, p: [s * OUT, 0.035, -0.2] });
          m.box(0.18, 0.05, 3.9, { ...OBS, bevel: 0, p: [s * OUT, 0.4, -0.2] });
        });
      }),
      mat
    )
  );
  const hull = group(body);
  hull.add(
    mesh(
      geo('glassleviathan', (m) => {
        // keel struts
        m.sym((s) => {
          for (const z of [-1.7, 0.5]) rod(m, [s * OUT, 0.4, z], [s * hw(z) * 0.96, 0.95, z - 0.2], 0.08, { ...OBS, seg: 5 }, 0.06);
        });
        for (const z of [-2.6, -1.2, 1.3]) rod(m, [0, 0.46, z], [0, yS(z) - 0.1, z], 0.09, { ...OBS, seg: 5 }, 0.07);
        // the backbone: a continuous obsidian ridge with a violet dorsal line and spines
        const top = [], bot = [], line = [];
        for (let z = -3.7; z <= 2.45; z += 0.35) {
          top.push([z, yS(z) + 0.17]);
          bot.unshift([z, yS(z) - 0.15]);
          line.push([z, yS(z) + 0.165]);
        }
        m.extrudeX([...top, ...bot], 0.36, { ...OBS, bevel: 0.05 });
        m.extrudeX([...line, ...line.slice().reverse().map(([z, y]) => [z, y + 0.04])], 0.1, { ...VIOLET, e: 1.8, bevel: 0 });
        for (let z = -3.5; z <= 2.2; z += 0.42) {
          shard(m, [0, yS(z) + 0.18, z], [0, 1, -0.6], 0.38, 0.07, { ...OBS2, flat: 0.35, twist: PI / 2, n: 4 });
          m.sym((s) => m.box(0.02, 0.04, 0.16, { ...VIOLET, e: 1.8, bevel: 0, p: [s * 0.19, yS(z), z] }));
        }
        // the ribcage: chains of crystal shards arching from the spine down toward the keels
        for (const z of RIBS) {
          const w = hw(z), y = yS(z);
          m.sym((s) => {
            const P = [[s * 0.15, y, z], [s * 0.86 * w, y - 0.04, z - 0.1], [s * w, 0.98, z - 0.2], [s * 0.86 * w, 0.44, z - 0.2]];
            for (let i = 0; i < 3; i++) {
              const d = dirOf(P[i], P[i + 1]), l = Math.hypot(...d);
              shard(m, P[i], d, l * 1.16, 0.1 - i * 0.012, { ...(i % 2 ? SHARD : VIOLET), n: 5, tip: 0.3, twist: z });
            }
            shard(m, P[1], [s * 0.7, 1, -0.25], 0.5, 0.06, { ...SHARD, n: 4 });
            m.sphere(0.07, { ...OBS2, p: P[1], seg: 6, segV: 4 });
          });
        }
        // glass hull strakes along the flanks, below the ribs
        m.sym((s) => {
          for (const [z, y, l] of [[-2.9, 0.68, 1.7], [-1.3, 0.66, 1.8], [0.4, 0.66, 1.7], [-2.1, 0.94, 1.5], [-0.5, 0.95, 1.6], [1.0, 0.92, 1.3]]) {
            shard(m, [s * hw(z + l / 2) * 0.93, y, z], [s * 0.04, 0.02, 1], l, 0.2, { ...(y > 0.8 ? SHARD : VIOLET), flat: 0.28, twist: PI / 2, tip: 0.4, foot: 0.15, e: 0.5 });
          }
        });
        // the heart hangs in the ribcage on obsidian tendons
        for (const [x, y, z] of [[0, yS(-0.6), -0.6], [0, yS(0.7), 0.7], [0.55, 0.5, 0.2], [-0.55, 0.5, 0.2]]) rod(m, HEART, [x, y, z], 0.05, { ...OBS, seg: 5 }, 0.035);
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9, d = [Math.sin(a), Math.cos(a * 1.3) * 0.6, Math.cos(a)];
          shard(m, add3(HEART, d, 0.36), d, 0.42, 0.08, { ...PALE, e: 0.9, n: 5 });
        }
        // the skull: a faceted obsidian wedge with a crystal crest and swept horns
        facetLathe(m, [[0, 0], [0.62, 0.14], [0.78, 0.55], [0.7, 1.05], [0.48, 1.45], [0.16, 1.7], [0, 1.75]], 8, { ...OBS, p: [0, 1.36, 2.2], r3: [PI / 2, 0, 0], s: [1, 1, 0.66] });
        m.torus(0.76, 0.03, { ...VIOLET, e: 1.8, p: [0, 1.36, 2.78], s: [1, 0.66, 1], seg: 16, segT: 3 });
        m.torus(0.62, 0.025, { ...VIOLET, e: 1.8, p: [0, 1.36, 3.3], s: [1, 0.66, 1], seg: 16, segT: 3 });
        for (let i = 0; i < 5; i++) shard(m, [0, 1.74 - i * 0.03, 3.4 - i * 0.3], [0, 1, -0.8], 1.05 - i * 0.12, 0.1, { ...(i % 2 ? VIOLET : SHARD), flat: 0.38, twist: PI / 2 });
        m.sym((s) => {
          shard(m, [s * 0.4, 1.62, 3.0], [s * 0.6, 0.62, -1], 1.7, 0.14, { ...VIOLET, tip: 0.5, twist: s });
          shard(m, [s * 0.55, 1.42, 2.65], [s * 0.95, 0.25, -0.8], 1.0, 0.1, { ...SHARD, tip: 0.5 });
          for (const [z, y] of [[3.45, 1.47], [3.15, 1.53], [2.85, 1.56], [2.55, 1.53]]) m.box(0.035, 0.06, 0.2, { ...CORE, e: 3.2, bevel: 0, p: [s * (0.035 + Math.sqrt(Math.max(0, 0.5 - (z - 3.0) ** 2 * 0.3)) * 0.82), y, z], r3: [0, s * 0.3, 0] });
          // flank emitters: lantern crystals on the forward ribs
          shard(m, [s * hw(1.75) * 0.98, 1.15, 1.55], [s, 0.4, 0.5], 0.6, 0.12, { ...PALE, e: 1.3 });
        });
        // upper jaw: a broad crystal blade with fangs
        shard(m, [0, 1.22, 3.72], [0, -0.1, 1], 0.85, 0.44, { ...SHARD, flat: 0.32, tip: 0.6, e: 0.8 });
        m.sym((s) => {
          for (let i = 0; i < 5; i++) shard(m, [s * (0.4 - i * 0.07), 1.14, 3.55 + i * 0.17], [s * 0.1, -1, 0.15], 0.3 - i * 0.03, 0.04, { ...PALE, n: 4 });
        });
        // dorsal sails: crystal junk-sails on obsidian masts, with dark battens
        for (const [z, h] of SAILS) {
          const b = [0, yS(z) + 0.12, z], d = [0, 1, -0.42];
          shard(m, b, d, h, 0.72, { ...(z > 0.5 || z < -1 ? VIOLET : SHARD), flat: 0.13, twist: PI / 2, tip: 0.55, foot: 0, e: 0.65 });
          rod(m, add3(b, [0, 0, 0.42]), add3(b, [0, h * 0.95, 0.42 - h * 0.4]), 0.05, { ...OBS, seg: 5 }, 0.02);
          for (const u of [0.26, 0.5, 0.72]) {
            const c = add3(b, [0, h * u, -h * u * 0.42]), wz = 0.72 * (u < 0.6 ? 1 : (1 - u) * 2.6) * 0.95;
            m.box(0.13, 0.04, wz * 2, { ...OBS2, bevel: 0, p: c, r3: [0.06, 0, 0] });
          }
        }
        // tail: a fan of glass flukes and a tall rudder shard
        for (const [s, a, l] of [[0, 0, 0.95], [1, 0.34, 0.85], [-1, 0.34, 0.85], [1, 0.7, 0.65], [-1, 0.7, 0.65]]) shard(m, [s * 0.06, yS(-3.6), -3.6], [s * Math.sin(a), 0.03, -Math.cos(a)], l, 0.15, { ...(s ? SHARD : VIOLET), flat: 0.3, tip: 0.5 });
        shard(m, [0, yS(-3.4) + 0.12, -3.4], [0, 1, -0.9], 1.1, 0.28, { ...SHARD, flat: 0.15, twist: PI / 2, tip: 0.55 });
      }),
      mat
    )
  );
  // the heart and the maw glow on their own pulsing material
  const coreM = coreMat(0xffd6f6, 2.2);
  const heart = group(hull, ...HEART);
  heart.add(mesh(geo('glassleviathan-heart', (m) => {
    m.ico(0.44, { ...CORE });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      m.ico(0.2 + (i % 2) * 0.05, { ...CORE, p: [Math.sin(a) * 0.36, Math.cos(a * 1.7) * 0.24, Math.cos(a) * 0.36] });
    }
  }), coreM, false));
  hull.add(mesh(geo('glassleviathan-maw', (m) => m.ico(0.28, { ...CORE, p: [0, 1.04, 3.62] })), coreM, false));
  // lower jaw (opens wider as the hunt turns desperate)
  const jaw = group(hull, 0, 1.0, 3.2);
  jaw.add(
    mesh(
      geo('glassleviathan-jaw', (m) => {
        m.box(0.8, 0.14, 0.8, { ...OBS, p: [0, -0.03, 0.3], bevel: 0.03 });
        m.torus(0.38, 0.022, { ...VIOLET, e: 1.8, p: [0, 0.0, 0.32], r3: [PI / 2, 0, 0], s: [1, 1.15, 1], seg: 12, segT: 3 });
        shard(m, [0, -0.05, 0.62], [0, -0.2, 1], 0.72, 0.36, { ...VIOLET, flat: 0.32, tip: 0.6, e: 0.8 });
        m.sym((s) => {
          for (let i = 0; i < 5; i++) shard(m, [s * (0.34 - i * 0.06), 0.03, 0.3 + i * 0.17], [s * 0.1, 1, 0.1], 0.26 - i * 0.03, 0.04, { ...PALE, n: 4 });
        });
      }),
      mat
    )
  );
  // side fins row like oars
  const fins = [];
  for (const [z, i] of [[1.3, 0], [-0.25, 1], [-1.8, 2]])
    for (const s of [-1, 1]) {
      const f = group(hull, s * hw(z) * 0.99, 1.0, z - 0.2);
      f.add(mesh(geo('glassleviathan-fin' + s, (m) => shard(m, [0, 0, 0], [s * 0.85, -0.5, -0.6], 1.35, 0.19, { ...(s > 0 ? SHARD : VIOLET), flat: 0.28, tip: 0.6, twist: s * 0.5 })), mat));
      fins.push({ f, s, i });
    }
  // dorsal scutes: obsidian shells over the spine that break away in the last phase
  const scutes = [];
  for (const z of [-2.5, -0.75, 0.78, 2.1]) {
    const g = group(hull, 0, yS(z) + 0.16, z);
    g.add(mesh(geo('glassleviathan-scute', (m) => {
      facetLathe(m, [[0.5, -0.02], [0.44, 0.08], [0.24, 0.17], [0.0, 0.2]], 6, { ...OBS2, s: [1.15, 1, 0.8], phi0: PI / 6 });
      m.torus(0.5, 0.024, { ...VIOLET, e: 1.8, r3: [PI / 2, 0, PI / 6], s: [1.15, 0.8, 1], seg: 6, segT: 3 });
      shard(m, [0, 0.12, 0], [0, 1, -0.5], 0.4, 0.08, { ...SHARD, n: 4 });
    }), mat));
    scutes.push({ g, z, home: g.position.clone() });
  }
  // orbiting and trailing fragments
  const orbitPiv = group(hull, 0, 2.4, -0.4);
  orbitPiv.rotation.x = 0.12;
  const orbit = group(orbitPiv);
  orbit.add(mesh(geo('glassleviathan-orbit', (m) => {
    const rr = rng(12);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + rr() * 0.3;
      gem(m, [Math.sin(a) * 2.5, (rr() - 0.5) * 0.6, Math.cos(a) * 3.2], [rr() - 0.5, 1, rr() - 0.5], 0.3 + rr() * 0.22, 0.08 + rr() * 0.03, { ...(i % 2 ? SHARD : VIOLET), e: 0.9 });
    }
  }), mat, false));
  const trail = [];
  for (let i = 0; i < 5; i++) {
    const g = group(hull, 0, 1.3, -4.3 - i * 0.35);
    g.add(mesh(geo('glassleviathan-trail', (m) => gem(m, [0, 0, 0], [0.3, 1, 0.2], 0.34, 0.09, { ...SHARD, e: 1 })), mat, false));
    trail.push(g);
  }
  // cracks (phase 1+)
  const cracks = mesh(
    geo('glassleviathan-cracks', (m) => {
      const C = { rnd: rng(9) };
      m.sym((s) => {
        crack(m, [s * 0.12, 1.86, 2.4], [s * 0.6, 1.4, 3.55], [s * 0.05, 0.05, 0], C, { k: 4 });
        crack(m, [s * 0.66, 1.58, 2.35], [s * 0.72, 1.15, 2.95], [s * 0.07, 0, 0], C, { k: 3 });
        crack(m, [s * 0.2, yS(-2) + 0.1, -2.4], [s * 0.2, yS(1) + 0.1, 1.2], [s * 0.03, 0.02, 0], C, { k: 7, j: 0.1 });
      });
      crack(m, [0.06, 0.1, 0.62], [-0.05, 0.02, 1.25], [0, 0.07, 0], C, { k: 3 });
    }),
    mat,
    false
  );
  cracks.visible = false;
  hull.add(cracks);
  const muzzles = [node(hull, 0, 1.04, 4.25), node(hull, 1.75, 1.42, 1.8), node(hull, -1.75, 1.42, 1.8)];
  let k = 0, glow = 1, spin = 1, brk = 0, gape = 0;
  const tick = (dt, st = {}) => {
    const t = st.t ?? (k += dt), ph = Math.min(2, st.phase | 0), spd = st.speed ?? 1;
    glow = damp(glow, PHASE_GLOW[ph], 2, dt);
    spin = damp(spin, PHASE_SPIN[ph], 2, dt);
    brk = damp(brk, ph >= 2 ? 1 : 0, 1.2, dt);
    gape = damp(gape, ph * 0.12, 2, dt);
    const ch = 1 - charOf(mat);
    const beat = Math.pow(Math.max(0, Math.sin(t * (1.0 + ph * 0.5) * TAU)), 4);
    coreM.emissiveIntensity = ((1.3 + beat * 1.1) * glow + (ph >= 2 ? Math.random() * 0.5 : 0)) * ch;
    heart.scale.setScalar(1 + beat * 0.08);
    heart.rotation.y += dt * 0.4 * spin;
    if (mat.userData.uniforms) mat.userData.uniforms.uEmissiveBoost.value = lerp(1, glow, 0.35) * (0.96 + beat * 0.06);
    // the hull rides its keels: a slow swell and breath
    hull.position.y = 0.05 + Math.sin(t * 1.3) * 0.05;
    hull.rotation.x = Math.sin(t * 0.9) * 0.012;
    jaw.rotation.x = 0.06 + gape + Math.max(0, Math.sin(t * (0.8 + ph * 0.6))) * (0.08 + ph * 0.06);
    for (const F of fins) F.f.rotation.y = F.s * Math.sin(t * (2.2 + spd * 0.8) - F.i * 0.9) * 0.32;
    orbit.rotation.y += dt * 0.3 * spin;
    trail.forEach((g, i) => {
      g.position.set(Math.sin(t * 1.4 + i * 1.3) * (0.25 + i * 0.12), 1.25 + Math.sin(t * 2 + i) * 0.18 + i * 0.05, -4.3 - i * 0.38);
      g.rotation.y += dt * (1.5 + i * 0.3) * spin;
      g.scale.setScalar(1 - i * 0.12);
    });
    cracks.visible = ph >= 1;
    for (const S of scutes) {
      S.g.position.set(S.home.x + Math.sin(t * 0.8 + S.z) * 0.12 * brk, S.home.y + brk * (0.55 + Math.sin(t * 1.1 + S.z * 2) * 0.12), S.home.z);
      S.g.rotation.z = brk * Math.sin(t * 0.6 + S.z) * 0.4;
      S.g.rotation.x = brk * 0.25;
    }
  };
  return { root, body, turret: null, muzzles, recoil: [], wheels: [], radius: 3.3, height: 3.6, tick };
}

// ---------------------------------------------------------------------------------------------- Swarm-Queen
/** Fibonacci-sphere directions. */
function sphereDirs(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    out.push([Math.sin(a) * r, y, Math.cos(a) * r]);
  }
  return out;
}
function swarmqueen(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const C = [0, 2.45, -0.15], HR = 1.05; // hive centre and radius
  const TY = 1.05; // thorax height
  const KNEE = [0.78, 0.5, 0], FOOT = [1.7, -TY, 0];
  const LEGS = [[0.62, 0], [1.57, PI], [2.5, 0], [-0.62, 0], [-1.57, PI], [-2.5, 0]];
  const dirs = sphereDirs(60);
  const R = rng(21);
  const cells = [], loose = [];
  for (const d of dirs) {
    if (d[1] < -0.55) continue; // the stalk joins underneath
    const front = d[2] > 0.35 && d[1] < 0.55 && d[1] > -0.35;
    const roll = R();
    if (front && roll < 0.42) continue; // open cells show the core
    if (!front && roll < 0.12) continue;
    const top = d[1] > 0.55 && d[2] > -0.2;
    (top && loose.length < 6 ? loose : cells).push({ d, len: 0.38 + R() * 0.42, egg: R() < 0.2, v: R() < 0.4 });
  }
  const cell = (m, base, d, len, egg, v) => {
    m.add(flat(new THREE.CylinderGeometry(0.22, 0.16, len, 6)), { ...OBS2, p: add3(base, d, len / 2), r3: orient(d) });
    m.add(flat(new THREE.CylinderGeometry(0.16, 0.2, 0.1, 6)), { ...(egg ? PALE : v ? VIOLET : SHARD), e: egg ? 0.9 : 0.45, p: add3(base, d, len + 0.02), r3: orient(d) });
    if (egg) gem(m, add3(base, d, len + 0.12), d, 0.26, 0.08, { ...PALE, e: 1.1 });
  };
  body.add(
    mesh(
      geo('swarmqueen', (m) => {
        // thorax: a faceted obsidian carapace with violet seams, a head with crystal mandibles
        m.sphere(0.82, { ...OBS, p: [0, TY, 0], s: [1.25, 0.55, 1.45], seg: 10, segV: 6 });
        m.torus(0.9, 0.03, { ...VIOLET, e: 1.8, p: [0, TY + 0.05, 0], r3: [PI / 2, 0, 0], s: [1.15, 1.35, 1], seg: 24, segT: 3 });
        for (const [a] of LEGS) m.sphere(0.17, { ...OBS2, p: [Math.sin(a) * 0.82, TY, Math.cos(a) * 0.95], seg: 7, segV: 5 });
        m.sphere(0.36, { ...OBS, p: [0, TY - 0.02, 1.25], s: [1.15, 0.75, 1], seg: 8, segV: 6 });
        m.sym((s) => {
          shard(m, [s * 0.2, TY - 0.12, 1.45], [s * 0.35, -0.15, 1], 0.6, 0.07, { ...SHARD, flat: 0.5, tip: 0.6 });
          shard(m, [s * 0.18, TY - 0.08, 1.85], [-s * 0.6, -0.1, 0.6], 0.32, 0.05, { ...SHARD, flat: 0.5, n: 4 });
          for (const [x, y, z] of [[0.16, 0.1, 1.5], [0.25, 0.06, 1.4], [0.08, 0.14, 1.55]]) m.sphere(0.04, { ...CORE, p: [s * x, TY + y, z], seg: 6, segV: 4 });
        });
        // the stalk that carries the hive
        m.cyl(0.42, 0.62, 0.7, { ...OBS, p: [0, TY + 0.52, -0.1], seg: 8 });
        m.torus(0.48, 0.03, { ...VIOLET, e: 1.8, p: [0, TY + 0.6, -0.1], r3: [PI / 2, 0, 0], seg: 16, segT: 3 });
        // the hive: a honeycomb of crystal-capped obsidian cells round the core
        for (const c of cells) cell(m, add3(C, c.d, HR - 0.18), c.d, c.len, c.egg, c.v);
        // shards erupt between the cells: a hive of glass spines
        const U = rng(8);
        for (let i = 0; i < 14; i++) {
          const d = dirs[(i * 11 + 5) % dirs.length];
          if (d[1] < -0.45) continue;
          shard(m, add3(C, d, HR + 0.05), add3(d, [U() - 0.5, U() * 0.3, U() - 0.5], 0.4), 0.7 + U() * 0.6, 0.09 + U() * 0.04, { ...(i % 2 ? SHARD : VIOLET), twist: U() * 3, tip: 0.45 });
        }
        // crown of spines
        const CR = add3(C, [0, HR + 0.2, 0]);
        shard(m, CR, [0, 1, 0.05], 1.55, 0.15, { ...PALE, tip: 0.5, e: 0.9 });
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU + 0.2, rr = 0.55;
          const b = add3(CR, [Math.sin(a) * rr, -0.12, Math.cos(a) * rr]);
          const mid = add3(b, [Math.sin(a) * 0.32, 0.62, Math.cos(a) * 0.32]);
          const l2 = 0.65 + (i % 2) * 0.35;
          shard(m, b, dirOf(b, mid), 0.78, 0.12, { ...(i % 2 ? SHARD : VIOLET), twist: a });
          shard(m, mid, [Math.sin(a) * 0.85, 1, Math.cos(a) * 0.85], l2, 0.085, { ...(i % 2 ? VIOLET : SHARD), twist: a, tip: 0.5 });
        }
        m.torus(0.62, 0.035, { ...OBS2, p: add3(CR, [0, -0.1, 0]), r3: [PI / 2, 0, 0], seg: 18, segT: 4 });
        m.torus(0.62, 0.018, { ...VIOLET, e: 2, p: add3(CR, [0, -0.06, 0]), r3: [PI / 2, 0, 0], seg: 18, segT: 3 });
        // brood sacs hang under the hive
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + 0.5;
          const p = add3(C, [Math.sin(a) * 0.95, -HR * 0.62, Math.cos(a) * 0.95]);
          rod(m, add3(p, [0, 0.3, 0]), p, 0.03, { ...OBS, seg: 4 });
          gem(m, add3(p, [0, -0.12, 0]), [0, 1, 0], 0.36, 0.13, { ...PALE, e: 1.2, n: 6 });
        }
      }),
      mat
    )
  );
  // the core, seen through the open cells
  const coreM = coreMat(0xffd6f6, 1.6);
  const core = group(body, ...C);
  core.add(mesh(geo('swarmqueen-core', (m) => {
    m.ico(0.72, { ...CORE });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      m.ico(0.3, { ...CORE, p: [Math.sin(a) * 0.6, Math.cos(i * 2.1) * 0.4, Math.cos(a) * 0.6] });
    }
  }), coreM, false));
  // loose cells at the top of the hive (blown outward in the last phase)
  const looseG = loose.map((c) => {
    const g = group(body, ...C);
    g.add(mesh(geo('swarmqueen-loose' + c.d.map((v) => v.toFixed(2)).join(','), (m) => cell(m, add3([0, 0, 0], c.d, HR - 0.18), c.d, c.len, c.egg, c.v)), mat));
    return { g, d: c.d };
  });
  // two tilted rings of orbiting shards: the swarm
  const rings = [];
  for (const [r, n, rx, rz, seed, dir] of [[2.2, 12, 0.42, 0.1, 41, 1], [2.6, 10, -0.18, -0.4, 43, -1]]) {
    const piv = group(body, ...C);
    piv.rotation.set(rx, 0, rz);
    const o = group(piv);
    const rr = rng(seed);
    o.add(mesh(geo('swarmqueen-ring' + seed, (m) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rr() * 0.25;
        gem(m, [Math.sin(a) * r, (rr() - 0.5) * 0.25, Math.cos(a) * r], [Math.cos(a), (rr() - 0.5) * 0.6, -Math.sin(a)], 0.34 + rr() * 0.2, 0.08 + rr() * 0.03, { ...(i % 3 ? SHARD : VIOLET), e: 1.0 });
      }
    }), mat, false));
    rings.push({ o, dir });
  }
  // motes shed from the hive: they spill out of the cells, tumble outward and fade (looped by tick)
  const motes = [];
  for (let i = 0; i < 9; i++) {
    const g = group(body, ...C);
    g.add(mesh(geo('swarmqueen-mote', (m) => {
      gem(m, [0, 0, 0], [0, 1, 0], 0.3, 0.09, { ...SHARD, e: 1.2 });
      m.ico(0.05, { ...CORE });
    }), mat, false));
    motes.push({ g, t: i / 9, d: dirs[(i * 7 + 3) % 30] });
  }
  // cracks (phase 1+)
  const cracks = mesh(
    geo('swarmqueen-cracks', (m) => {
      const Q = { rnd: rng(5) };
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.4;
        crack(m, [Math.sin(a) * 0.35, TY + 0.42, Math.cos(a) * 0.4], [Math.sin(a) * 0.98, TY + 0.06, Math.cos(a) * 1.15], [Math.sin(a) * 0.04, 0.06, Math.cos(a) * 0.04], Q, { k: 3 });
      }
      m.sym((s) => crack(m, [s * 0.1, TY + 0.25, 1.35], [s * 0.36, TY - 0.05, 1.42], [0, 0.04, 0.05], Q, { k: 3, w: 0.025 }));
    }),
    mat,
    false
  );
  cracks.visible = false;
  body.add(cracks);
  // legs: six crystal-tipped crawlers on a yaw-sweeping hip
  const crawlLegs = [], legRigs = [];
  const SHIN = [FOOT[0] - KNEE[0], FOOT[1] - KNEE[1], 0];
  for (const [a, ph] of LEGS) {
    const L = sweepLeg(body, Math.sin(a) * 0.82, TY, Math.cos(a) * 0.95, a);
    L.thigh.add(mesh(geo('swarmqueen-thigh', (m) => {
      rod(m, [0, 0, 0], KNEE, 0.13, { ...OBS, seg: 6 }, 0.1);
      m.sphere(0.12, { ...OBS2, p: KNEE, seg: 7, segV: 5 });
      shard(m, add3(KNEE, [0, 0.05, 0]), [0.2, 1, 0], 0.45, 0.06, { ...SHARD, flat: 0.6 });
    }), mat));
    const knee = group(L.thigh, ...KNEE);
    knee.add(mesh(geo('swarmqueen-shin', (m) => {
      rod(m, [0, 0, 0], [SHIN[0] * 0.62, SHIN[1] * 0.62, 0], 0.1, { ...OBS, seg: 6 }, 0.06);
      shard(m, [SHIN[0] * 0.55, SHIN[1] * 0.55, 0], SHIN, Math.hypot(...SHIN) * 0.5, 0.085, { ...SHARD, e: 0.9, tip: 0.6 });
      m.torus(0.075, 0.016, { ...VIOLET, e: 1.8, p: [SHIN[0] * 0.58, SHIN[1] * 0.58, 0], r3: [PI / 2, 0, 0.5], seg: 10, segT: 3 });
    }), mat));
    crawlLegs.push({ g: L.g, side: Math.sign(Math.sin(a)), phase: ph });
    legRigs.push({ g: L.g, thigh: L.thigh, knee, sx: Math.sign(Math.sin(a)), prev: 0, lift: 0 });
  }
  const muzzles = [node(body, 0, C[1], C[2] + HR + 0.5), node(body, 0, C[1] + HR + 1.75, C[2]), node(body, 0, TY - 0.1, 1.95)];
  const bay = node(body, 0, C[1] - 0.3, C[2] + HR + 0.3);
  let k = 0, glow = 1, spin = 1, brk = 0;
  const tick = (dt, st = {}) => {
    const t = st.t ?? (k += dt), ph = Math.min(2, st.phase | 0);
    glow = damp(glow, PHASE_GLOW[ph], 2, dt);
    spin = damp(spin, PHASE_SPIN[ph], 2, dt);
    brk = damp(brk, ph >= 2 ? 1 : 0, 1.2, dt);
    const ch = 1 - charOf(mat);
    const beat = 0.5 + 0.5 * Math.sin(t * (2.2 + ph * 1.4));
    coreM.emissiveIntensity = ((1.1 + beat * 0.7) * glow + (ph >= 2 ? Math.random() * 0.4 : 0)) * ch;
    core.rotation.y += dt * 0.5 * spin;
    core.scale.setScalar(1 + beat * 0.05);
    if (mat.userData.uniforms) mat.userData.uniforms.uEmissiveBoost.value = lerp(1, glow, 0.35) * (0.96 + beat * 0.05);
    for (const Rg of rings) Rg.o.rotation.y += dt * 0.6 * spin * Rg.dir;
    cracks.visible = ph >= 1;
    for (const Lc of looseG) {
      const off = brk * (0.55 + Math.sin(t * 1.2 + Lc.d[0] * 5) * 0.12);
      Lc.g.position.set(C[0] + Lc.d[0] * off, C[1] + Lc.d[1] * off + brk * 0.15, C[2] + Lc.d[2] * off);
      Lc.g.rotation.set(brk * Math.sin(t * 0.7 + Lc.d[2] * 4) * 0.2, brk * t * 0.3, 0);
    }
    // shedding motes
    for (const M of motes) {
      M.t += dt * (0.32 + ph * 0.16);
      if (M.t > 1) M.t -= 1;
      const u = M.t, d = M.d, r = HR + 0.3 + u * 2.0;
      M.g.position.set(C[0] + d[0] * r, C[1] + d[1] * r * 0.6 + Math.sin(u * PI) * 0.5 - u * u * (C[1] - 0.2), C[2] + d[2] * r);
      M.g.scale.setScalar(Math.min(1, u * 5) * (u > 0.8 ? (1 - u) * 5 : 1) + 0.001);
      M.g.rotation.x += dt * 4;
      M.g.rotation.y += dt * 2;
    }
    for (const L of legRigs) {
      const th = L.g.rotation.x, dth = (th - L.prev) / Math.max(dt, 1e-3);
      L.prev = th;
      L.lift = damp(L.lift, clamp01(-L.sx * dth * 2.2), 10, dt);
      L.thigh.rotation.z = L.lift * 0.35;
      L.knee.rotation.z = -L.lift * 0.3;
    }
  };
  return { root, body, turret: null, muzzles, recoil: [], wheels: [], crawlLegs, bay, radius: 2.5, height: 4.4, tick };
}

// ---------------------------------------------------------------------------------------------- Umbra (flying)
function umbra(mat) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const RIM = 2.25, NP = 6, GAP = 0.05;
  const sunRim = coreMat(0xffd6f6, 2.6); // the diamond-ring corona round the black sun
  const haloRim = coreMat(0xa070ff, 2.2); // the black sun halo's violet edge
  const blackM = new THREE.MeshBasicMaterial({ color: 0x000000 }); // a hole in the light
  body.add(
    mesh(
      geo('umbra', (m) => {
        // lower half of the eclipse lens and the glowing layer beneath the top plates
        facetLathe(m, [[0, -0.36], [0.6, -0.32], [1.4, -0.21], [2.1, -0.07], [RIM, 0]], 24, { ...OBS });
        facetLathe(m, [[2.02, -0.05], [1.4, 0.04], [0.7, 0.1]], 24, { ...SHARD, e: 2.2 });
        facetLathe(m, [[0.7, 0.1], [0.62, 0.0]], 24, { ...SHARD, e: 2.2 });
        m.torus(RIM - 0.02, 0.03, { ...VIOLET, e: 2, r3: [PI / 2, 0, 0], p: [0, -0.01, 0], seg: 48, segT: 3 });
        m.torus(1.5, 0.025, { ...VIOLET, e: 1.6, r3: [PI / 2, 0, 0], p: [0, -0.2, 0], seg: 36, segT: 3 });
        // violet crystal edge: blades all round the rim, four great emitter prisms
        for (let i = 0; i < 32; i++) {
          const a = (i / 32) * TAU, d = [Math.sin(a), -0.05, Math.cos(a)];
          if (i % 8 === 4) continue;
          shard(m, [Math.sin(a) * (RIM - 0.12), 0, Math.cos(a) * (RIM - 0.12)], d, i % 2 ? 0.45 : 0.8, 0.12, { ...(i % 2 ? SHARD : VIOLET), flat: 0.3, twist: PI / 2, tip: 0.55, n: 5 });
        }
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + PI / 4, d = [Math.sin(a), 0, Math.cos(a)];
          shard(m, [Math.sin(a) * (RIM - 0.2), 0, Math.cos(a) * (RIM - 0.2)], d, 1.05, 0.17, { ...PALE, e: 1.2, n: 6, tip: 0.45 });
          m.torus(0.17, 0.03, { ...OBS2, p: [Math.sin(a) * (RIM + 0.05), 0, Math.cos(a) * (RIM + 0.05)], r3: [0, a, 0], seg: 10, segT: 3 });
        }
        // underside: an inverted crown of dark crystal
        shard(m, [0, -0.3, 0], [0, -1, 0], 1.2, 0.22, { ...VIOLET, e: 0.6, n: 7, tip: 0.5 });
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + 0.3, r = 0.55 + (i % 2) * 0.35;
          shard(m, [Math.sin(a) * r, -0.28 + r * 0.06, Math.cos(a) * r], [Math.sin(a) * 0.35, -1, Math.cos(a) * 0.35], 0.75 - (i % 2) * 0.2, 0.12, { ...(i % 2 ? SHARD : VIOLET), e: 0.5, twist: a });
        }
        // the corona round the black sun
        m.torus(0.8, 0.07, { ...SHARD, e: 1.6, r3: [PI / 2, 0, 0], p: [0, 0.3, 0], seg: 28, segT: 5 });
        m.torus(0.92, 0.03, { ...OBS2, r3: [PI / 2, 0, 0], p: [0, 0.27, 0], seg: 28, segT: 3 });
      }),
      mat
    )
  );
  // the black sun: a sphere that reflects nothing, ringed by a white-hot corona
  const sun = group(body, 0, 0.3, 0);
  sun.add(mesh(geo('umbra-sun', (m) => m.sphere(0.66, { ...DARK, seg: 24, segV: 16 })), blackM, false));
  sun.add(mesh(geo('umbra-sunrim', (m) => {
    m.torus(0.69, 0.035, { ...CORE, r3: [PI / 2, 0, 0], seg: 32, segT: 4 });
    m.torus(0.69, 0.02, { ...CORE, r3: [PI / 2, 0, 0.9], seg: 32, segT: 3 });
  }), sunRim, false));
  // light spiralling into it
  const accretion = group(body, 0, 0.32, 0);
  accretion.add(mesh(geo('umbra-accretion', (m) => {
    // six curved arms of light spiralling in (log spiral, tapering)
    for (let arm = 0; arm < 6; arm++) {
      let prev = null;
      for (let j = 0; j <= 7; j++) {
        const u = j / 7, r = 2.0 * Math.pow(0.36, u), a = (arm / 6) * TAU + u * 2.4;
        const p = [Math.sin(a) * r, 0.02 + u * 0.06, Math.cos(a) * r];
        if (prev) strut(m, prev, p, 0.05 * (1 - u * 0.6), { ...(arm % 2 ? VIOLET : SHARD), e: 1.2 + u * 1.6 }, 0.012);
        prev = p;
      }
    }
  }), mat, false));
  // the upper lens: six obsidian plates that crack and lift away in the last phase
  const plateGeo = geo('umbra-plate', (m) => {
    const a0 = GAP / 2, a1 = TAU / NP - GAP / 2;
    facetLathe(m, [[RIM, 0], [2.1, 0.07], [1.4, 0.21], [0.95, 0.27], [0.9, 0.16], [1.4, 0.09], [2.1, -0.02], [RIM, 0]], 6, { ...OBS, phi0: a0, phiLen: a1 - a0 });
    for (const [r, y] of [[1.2, 0.25], [1.8, 0.145]]) m.torus(r, 0.022, { ...VIOLET, e: 2.2, arc: a1 - a0 - 0.08, r3: [PI / 2, 0, PI / 2 - a1 + 0.04], p: [0, y + 0.015, 0], seg: 10, segT: 3 });
    const am = TAU / NP / 2;
    strut(m, [Math.sin(am) * 1.0, 0.27, Math.cos(am) * 1.0], [Math.sin(am) * 2.1, 0.1, Math.cos(am) * 2.1], 0.035, { ...VIOLET, e: 2.2 }, 0.01);
    shard(m, [Math.sin(am) * 1.55, 0.18, Math.cos(am) * 1.55], [Math.sin(am) * 0.4, 1, Math.cos(am) * 0.4], 0.42, 0.07, { ...SHARD, n: 4 });
  });
  const crackGeo = geo('umbra-cracks', (m) => {
    const Q = { rnd: rng(3) }, am = TAU / NP / 2;
    crack(m, [Math.sin(am - 0.25) * 1.0, 0.28, Math.cos(am - 0.25) * 1.0], [Math.sin(am + 0.15) * 2.1, 0.08, Math.cos(am + 0.15) * 2.1], [0, 0.03, 0], Q, { k: 5, j: 0.12 });
    crack(m, [Math.sin(am + 0.3) * 1.3, 0.22, Math.cos(am + 0.3) * 1.3], [Math.sin(am + 0.42) * 1.9, 0.13, Math.cos(am + 0.42) * 1.9], [0, 0.03, 0], Q, { k: 3 });
  });
  const plates = [];
  for (let i = 0; i < NP; i++) {
    const pg = group(body);
    pg.rotation.y = (i / NP) * TAU;
    const lift = group(pg);
    lift.add(mesh(plateGeo, mat));
    const cr = mesh(crackGeo, mat, false);
    cr.visible = false;
    lift.add(cr);
    plates.push({ lift, cr, i });
  }
  // the black sun halo: a tilted ring of dark glass with a violet corona and streamers
  const haloPiv = group(body, 0, 0.1, 0);
  haloPiv.rotation.x = 0.38;
  const halo = group(haloPiv);
  halo.add(mesh(geo('umbra-halo', (m) => {
    m.torus(2.62, 0.15, { c: 0x07050b, m: 0.85, ro: 0.08, seg: 56, segT: 6 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU, d = [Math.cos(a), Math.sin(a), 0];
      shard(m, add3([0, 0, 0], d, 2.7), d, i % 2 ? 0.32 : 0.6, 0.06, { ...(i % 3 ? VIOLET : SHARD), flat: 0.4, n: 4, e: 1 });
    }
  }), mat));
  halo.add(mesh(geo('umbra-halorim', (m) => {
    m.torus(2.79, 0.03, { ...CORE, seg: 56, segT: 3 });
    m.torus(2.46, 0.022, { ...CORE, seg: 56, segT: 3 });
  }), haloRim, false));
  // a second, thinner ring of violet glass, tilted the other way (the eclipse's gyroscope)
  const gyroPiv = group(body, 0, 0.1, 0);
  gyroPiv.rotation.set(-0.3, 0, 0.5);
  const gyro = group(gyroPiv);
  gyro.add(mesh(geo('umbra-gyro', (m) => {
    m.torus(2.3, 0.035, { ...VIOLET, e: 1.4, seg: 48, segT: 4 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU, d = [Math.cos(a), Math.sin(a), 0];
      gem(m, add3([0, 0, 0], d, 2.3), [-Math.sin(a), Math.cos(a), 0], 0.34, 0.07, { ...SHARD, e: 1.2 });
    }
  }), mat, false));
  // dark shards circling close over the lens
  const orbit = group(body, 0, 0.75, 0);
  orbit.add(mesh(geo('umbra-orbit', (m) => {
    const rr = rng(66);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + rr() * 0.3;
      gem(m, [Math.sin(a) * 1.4, (rr() - 0.5) * 0.3, Math.cos(a) * 1.4], [rr() - 0.5, 1, rr() - 0.5], 0.34 + rr() * 0.2, 0.08, { ...(i % 2 ? OBS2 : VIOLET), e: i % 2 ? 0 : 1 });
    }
  }), mat, false));
  const muzzles = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI / 4;
    muzzles.push(node(body, Math.sin(a) * (RIM + 0.95), 0, Math.cos(a) * (RIM + 0.95)));
  }
  muzzles.push(node(body, 0, -1.5, 0));
  let k = 0, glow = 1, spin = 1, brk = 0;
  const _ax = new THREE.Vector3();
  const tick = (dt, st = {}) => {
    const t = st.t ?? (k += dt), ph = Math.min(2, st.phase | 0);
    glow = damp(glow, PHASE_GLOW[ph], 2, dt);
    spin = damp(spin, PHASE_SPIN[ph], 2, dt);
    brk = damp(brk, ph >= 2 ? 1 : 0, 1.0, dt);
    const ch = 1 - charOf(mat);
    const pulse = 0.5 + 0.5 * Math.sin(t * (1.6 + ph));
    sunRim.emissiveIntensity = (2.2 + pulse * 1.2) * glow * ch;
    haloRim.emissiveIntensity = (1.6 + Math.sin(t * 0.7) * 0.4) * glow * ch;
    if (mat.userData.uniforms) mat.userData.uniforms.uEmissiveBoost.value = lerp(1, glow, 0.35);
    halo.rotation.z += dt * 0.22 * spin;
    haloPiv.rotation.y += dt * 0.12 * spin;
    haloPiv.rotation.x = 0.38 + Math.sin(t * 0.4) * 0.06;
    accretion.rotation.y -= dt * 0.9 * spin;
    gyro.rotation.z -= dt * 0.35 * spin;
    gyroPiv.rotation.y -= dt * 0.08 * spin;
    orbit.rotation.y += dt * 0.6 * spin;
    orbit.position.y = 0.75 + Math.sin(t * 1.3) * 0.08;
    sun.scale.setScalar(1 + ph * 0.08 + Math.sin(t * 3) * 0.01 * ph);
    for (const P of plates) {
      P.cr.visible = ph >= 1;
      const am = TAU / NP / 2 + P.i * 0.7, o = brk * (0.55 + Math.sin(t * 1.1 + P.i) * 0.08);
      P.lift.position.set(Math.sin(TAU / NP / 2) * o, brk * (0.55 + Math.sin(t * 1.4 + P.i * 1.3) * 0.1), Math.cos(TAU / NP / 2) * o);
      _ax.set(Math.cos(TAU / NP / 2), 0, -Math.sin(TAU / NP / 2));
      P.lift.quaternion.setFromAxisAngle(_ax, -brk * (0.55 + Math.sin(t * 0.9 + am) * 0.08));
    }
  };
  return { root, body, turret: null, muzzles, recoil: [], wheels: [], radius: 3.0, height: 1.2, air: true, tick };
}

Object.assign(UNIT_BUILDERS, {
  hymnal,
  zealot,
  choirmother,
  glassleviathan,
  swarmqueen,
  umbra,
});
