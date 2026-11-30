// Shardborn (AFTERLIGHT enemy): machines of glass and light condensed from the falling aurora.
// Magenta / violet crystal (`glass: 1`) grown over a glossy obsidian armature, with white-pink
// glowing cores. They glide, stride or float; fragments orbit them. Forward is +Z, ground is y = 0
// (the air unit, `wisp`, is built centred and lifted by the game).
// Rig: { root, body, turret, muzzles[], recoil[], wheels[], crawlLegs?, radius, height, tick(dt, { speed, t }) }
// Cores use their own MeshStandardMaterial so `tick` can pulse them; everything else is one shared
// model material (one draw call per part group).
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { Mesher } from '../core/modeling.js';
import { UNIT_BUILDERS } from './units.js';

const PI = Math.PI, TAU = PI * 2;

// palette (docs/AFTERLIGHT.md)
const OBS = { c: 0x17121f, m: 0.6, ro: 0.18 }; // obsidian armature
const MAG = { c: 0xd85cff, m: 0.1, ro: 0.1, glass: 1, e: 0.5 }; // magenta crystal
const VIO = { c: 0x8a5cff, m: 0.1, ro: 0.1, glass: 1, e: 0.42 }; // violet crystal
const PALE = { c: 0xffd6f6, m: 0.1, ro: 0.1, glass: 1, e: 0.9 }; // white-pink crystal tips
const DUSK = { c: 0x40256f, m: 0.2, ro: 0.1, glass: 1, e: 0.3 }; // light-swallowing dark violet (Dimmer)
const STUD = { c: 0xffd6f6, m: 0, ro: 0.2, e: 3 }; // tiny core-light studs baked into the hull
const CORE_HEX = 0xffd6f6;

// ---------------------------------------------------------------------------
// geometry helpers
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
  const o = new THREE.Group();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function node(parent, x, y, z) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
const V = (p) => new THREE.Vector3(p[0], p[1], p[2]);
/** Flat-faceted convex hull of points [[x,y,z],...]. Crystal hulls get per-facet tint and glow. */
function hull(m, pts, o) {
  m.add(new ConvexGeometry(pts.map(V)), o);
  if (o.glass && o.facet !== 0) facetTint(m.parts[m.parts.length - 1], o.facet ?? 1);
}
const _hi = new THREE.Color(0xffd6f6);
/** Each flat facet (identified by its normal) is pushed darker or toward white-pink and glows more or less. */
function facetTint(g, k) {
  const n = g.attributes.normal.array, col = g.attributes.color.array, mp = g.attributes.matProps.array;
  for (let i = 0; i < n.length; i += 3) {
    const h = Math.abs(Math.sin(n[i] * 12.9898 + n[i + 1] * 78.233 + n[i + 2] * 37.719) * 43758.5453) % 1;
    for (let c = 0; c < 3; c++) {
      const v = col[i + c], hi = c === 0 ? _hi.r : c === 1 ? _hi.g : _hi.b;
      col[i + c] = h < 0.5 ? v * (1 - (0.5 - h) * 1.2 * k) : v + (hi - v) * (h - 0.5) * 0.5 * k;
    }
    mp[i + 2] *= 1 + (h - 0.45) * 1.2 * k;
  }
}
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _eu = new THREE.Euler();
function rotTo(a, b) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _d.length();
  _eu.setFromQuaternion(_q.setFromUnitVectors(_up, _d.multiplyScalar(1 / len)), 'XYZ');
  return { r3: [_eu.x, _eu.y, _eu.z], len };
}
/** Crystal points along +Y: optional bottom point, an n-gon prism that tapers, a pyramid tip. */
function crystalPts(n, r, len, sh = {}) {
  const R = sh.rnd, jit = sh.jit ?? 0.22;
  const j = () => (R ? 1 + (R() - 0.5) * jit : 1);
  const base = sh.base ?? 0.1, tip = sh.tip ?? 0.3, taper = sh.taper ?? 0.8, ph = sh.ph ?? 0;
  const y1 = len * base, y2 = len * (1 - tip);
  const pts = base > 0 ? [[0, 0, 0]] : [];
  for (let i = 0; i < n; i++) {
    const a = ph + (i / n) * TAU, c = Math.cos(a), s = Math.sin(a);
    const k1 = r * j(), k2 = r * taper * j();
    pts.push([c * k1, y1, s * k1], [c * k2, y2 + (R ? (R() - 0.5) * len * 0.08 : 0), s * k2]);
  }
  pts.push([(sh.lean ?? 0) * r, len, 0]);
  return pts;
}
/** A crystal growing from a (base) to b (tip). */
function shard(m, a, b, r, o, sh = {}) {
  const { r3, len } = rotTo(a, b);
  hull(m, crystalPts(sh.n ?? 6, r, len, sh), { ...o, p: a, r3, s: sh.s });
}
/** Double-pointed gem along +Y centred at the origin of its placement. */
function gemPts(n, r, up, down, ph = 0, R = null) {
  const pts = [[0, up, 0], [0, -down, 0]];
  for (let i = 0; i < n; i++) {
    const a = ph + (i / n) * TAU, k = r * (R ? 0.85 + R() * 0.3 : 1);
    pts.push([Math.cos(a) * k, R ? (R() - 0.5) * r * 0.3 : 0, Math.sin(a) * k]);
  }
  return pts;
}
function gem(m, p, r, up, down, o, r3 = [0, 0, 0], n = 5, R = null, s) {
  hull(m, gemPts(n, r, up, down, 0, R), { ...o, p, r3, s });
}
/** A ring of n tiny gems on a circle of radius R in the XZ plane (one mesh; spun by tick). */
function fragmentRing(m, n, R, size, o, seed = 1, yJit = 0.08) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + r() * 0.4;
    const k = size * (0.7 + r() * 0.6);
    gem(m, [Math.cos(a) * R, (r() - 0.5) * yJit * 2, Math.sin(a) * R], k * 0.55, k * 1.3, k * 0.9, i % 2 ? o : { ...o, c: o === VIO ? MAG.c : VIO.c }, [r() * PI, r() * PI, r() * PI], 4, r);
  }
}
/** Hull points of a polygon [[a,b],...] in a plane, thickened with a bevelled ridge. */
function slabPts(poly, map, edge, ridge, inset = 0.62) {
  let cx = 0, cy = 0;
  for (const [a, b] of poly) {
    cx += a / poly.length;
    cy += b / poly.length;
  }
  const pts = [];
  for (const [a, b] of poly) {
    pts.push(map(a, b, edge), map(a, b, -edge));
    const ia = cx + (a - cx) * inset, ib = cy + (b - cy) * inset;
    pts.push(map(ia, ib, ridge), map(ia, ib, -ridge));
  }
  return pts;
}

// ---------------------------------------------------------------------------
// glowing cores
const CORE_GEO = [new THREE.IcosahedronGeometry(1, 0), new THREE.IcosahedronGeometry(1, 1)];
CORE_GEO.forEach((g) => (g.userData.cached = true));
function coreMat(e = 3) {
  return new THREE.MeshStandardMaterial({ color: CORE_HEX, emissive: CORE_HEX, emissiveIntensity: e, roughness: 0.25, metalness: 0, flatShading: true });
}
/** A pulsing white-pink core (own material). `s` stretches it. */
function addCore(parent, r, p, o = {}) {
  const mat = coreMat(o.e ?? 3);
  PENDING.push(mat);
  const g = o.geo || CORE_GEO[o.detail ?? 1];
  const c = new THREE.Mesh(g, mat);
  c.position.set(p[0], p[1], p[2]);
  c.scale.set(r * (o.s?.[0] ?? 1), r * (o.s?.[1] ?? 1), r * (o.s?.[2] ?? 1));
  if (o.r3) c.rotation.set(o.r3[0], o.r3[1], o.r3[2]);
  c.castShadow = false;
  parent.add(c);
  return { mesh: c, mat, base: o.e ?? 3, f: o.f ?? 3, amp: o.amp ?? 0.2, ph: o.ph ?? Math.random() * TAU };
}
/** Soft additive halo (healer glow). */
function addHalo(parent, r, p, opacity = 0.28) {
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(CORE_HEX).multiplyScalar(1.6), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  PENDING.push(mat);
  const h = new THREE.Mesh(CORE_GEO[1], mat);
  h.position.set(p[0], p[1], p[2]);
  h.scale.setScalar(r);
  h.castShadow = false;
  h.receiveShadow = false;
  parent.add(h);
  return { mesh: h, mat, opacity };
}
/** Pulses cores, dims them once the unit is charred, and restores own materials after a cloak swap. */
function glow(rig, cores, t, k = 1) {
  const ch = rig.material?.userData.uniforms?.uChar.value ?? 0;
  for (const c of cores) {
    if (c.mesh.material === rig.material) c.mesh.material = c.mat;
    const v = c.base * k * (1 + Math.sin(t * c.f + c.ph) * c.amp) * (1 - ch * 0.97);
    if (c.mat.emissiveIntensity !== undefined) c.mat.emissiveIntensity = v;
    else c.mat.opacity = (c.opacity ?? 0.3) * (1 - ch);
  }
}
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
// Per-instance resources (core materials, halos, the wisp's ribbon geometry) created while a builder
// runs; rigOf() hands them to the rig, which frees them when the game removes its root from the scene.
const PENDING = [];
function rigOf(root, body, extra) {
  const own = PENDING.splice(0);
  root.addEventListener('removed', () => own.forEach((r) => r.dispose()));
  // glide: no wheels or tracks (hint for the game: skip tread marks for these)
  return { root, body, turret: null, muzzles: [], recoil: [], wheels: [], glide: !extra.crawlLegs && !extra.air, ...extra };
}

// ---------------------------------------------------------------------------
// Mote: a small swarm crystal. A magenta arrow-crystal and a violet tail-crystal held apart by
// obsidian clasps, with the core shining in the gap. ~0.6 long.
function moteBody(m, k = 1) {
  const R = rng(7);
  // front (magenta) and rear (violet) pyramids, flattened a little
  hull(m, [[0, 0, 0.36 * k], ...gemRing(6, 0.17 * k, 0.04 * k, 0.8, R)], { ...MAG, e: 0.85 });
  hull(m, [[0, 0, -0.27 * k], ...gemRing(6, 0.155 * k, -0.04 * k, 0.8, R)], { ...VIO, e: 0.7 });
  // obsidian clasps bridging the waist, small crystal tail vanes
  for (let i = 0; i < 3; i++) {
    const a = PI / 2 + (i / 3) * TAU, x = Math.cos(a), y = Math.sin(a);
    m.box(0.04 * k, 0.04 * k, 0.15 * k, { ...OBS, p: [x * 0.168 * k, y * 0.138 * k, 0], r3: [0, 0, a], bevel: 0.01 * k });
    hull(m, [[x * 0.08 * k, y * 0.07 * k, -0.08 * k], [x * 0.26 * k, y * 0.22 * k, -0.28 * k], [x * 0.17 * k, y * 0.15 * k, -0.3 * k], [x * 0.07 * k - y * 0.012 * k, y * 0.06 * k + x * 0.012 * k, -0.2 * k], [x * 0.07 * k + y * 0.012 * k, y * 0.06 * k - x * 0.012 * k, -0.2 * k]], i ? { ...MAG, e: 0.6 } : { ...VIO, e: 0.6 });
  }
  gem(m, [0, 0, 0.38 * k], 0.03 * k, 0.07 * k, 0.02 * k, PALE, [PI / 2, 0, 0], 4);
}
function gemRing(n, r, z, fy, R) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + PI / n, k = r * (R ? 0.9 + R() * 0.2 : 1);
    pts.push([Math.cos(a) * k, Math.sin(a) * k * fy, z]);
  }
  return pts;
}

function mote(mat) {
  const root = new THREE.Group(), body = group(root);
  const hover = group(body, 0, 0.42, 0);
  const spin = group(hover);
  spin.add(mesh(geo('sb-mote', (m) => moteBody(m, 1)), mat));
  const core = addCore(spin, 0.1, [0, 0, 0], { detail: 0, s: [1, 0.9, 0.8], f: 5 });
  const orbit = group(hover);
  orbit.rotation.set(0.5, 0, 0.3);
  const ring = group(orbit);
  ring.add(mesh(geo('sb-mote-orbit', (m) => fragmentRing(m, 3, 0.3, 0.06, MAG, 3, 0.02)), mat, false));
  const muzzle = node(hover, 0, 0, 0.36);
  const rig = rigOf(root, body, { muzzles: [muzzle], radius: 0.4, height: 0.62 });
  const ph = Math.random() * TAU;
  let roll = 0;
  rig.tick = (dt, st) => {
    const t = st.t + ph;
    hover.position.y = 0.42 + Math.sin(t * 3.1) * 0.05;
    roll += dt * (2.2 + (st.speed || 0) * 0.8);
    spin.rotation.z = roll;
    spin.rotation.x = Math.sin(t * 2.3) * 0.08;
    ring.rotation.y += dt * 4.5;
    glow(rig, [core], t);
  };
  return rig;
}

// ---------------------------------------------------------------------------
// Glider: a skimming arrowhead. Swept crystal blades on an obsidian dart keel, a core along the
// spine, a V-tail of crystal spikes and two trailing fragments. ~1.2 long.
function glider(mat) {
  const root = new THREE.Group(), body = group(root);
  const hover = group(body, 0, 0.3, 0);
  const bank = group(hover);
  bank.scale.setScalar(0.85);
  bank.add(
    mesh(
      geo('sb-glider', (m) => {
        // the arrowhead: one solid faceted delta with a raised spine (magenta)
        hull(m, [[0, 0.02, 0.66], [0.64, -0.04, -0.44], [-0.64, -0.04, -0.44], [0, 0.0, -0.3], [0, 0.13, 0.04], [0, -0.08, 0.0], [0.3, 0.05, -0.16], [-0.3, 0.05, -0.16]], { ...MAG, e: 0.5 });
        // violet chevron layered over the spine
        hull(m, [[0, 0.12, 0.4], [0.34, 0.04, -0.3], [-0.34, 0.04, -0.3], [0, 0.07, -0.18], [0, 0.17, 0.0], [0.16, 0.1, -0.12], [-0.16, 0.1, -0.12]], { ...VIO, e: 0.55 });
        // obsidian keel along the spine, belly keel underneath
        hull(m, [[0, 0.16, 0.5], [0.05, 0.13, 0.2], [-0.05, 0.13, 0.2], [0.07, 0.14, -0.36], [-0.07, 0.14, -0.36], [0, 0.23, 0.08], [0, 0.22, -0.3], [0, 0.08, -0.46]], OBS);
        hull(m, [[0, -0.02, 0.5], [0.06, -0.05, 0.0], [-0.06, -0.05, 0.0], [0, -0.13, -0.05], [0, -0.06, -0.42]], OBS);
        m.sym((s) => {
          // obsidian leading-edge spars framing the arrow, pale wingtip crystals
          shard(m, [s * 0.03, 0.03, 0.6], [s * 0.6, -0.025, -0.4], 0.026, OBS, { n: 4, base: 0, tip: 0.1, taper: 0.7 });
          shard(m, [s * 0.52, -0.03, -0.32], [s * 0.74, -0.05, -0.6], 0.045, PALE, { n: 4, base: 0, tip: 0.5, ph: PI / 4, s: [1.3, 0.6, 1] });
          // twin tail crystals trailing behind
          shard(m, [s * 0.09, 0.08, -0.3], [s * 0.17, 0.2, -0.74], 0.05, { ...MAG, e: 0.65 }, { n: 5, base: 0.05, tip: 0.4 });
          // glowing slits along the keel
          m.box(0.012, 0.025, 0.22, { ...STUD, e: 2.2, bevel: 0, p: [s * 0.066, 0.17, -0.06] });
        });
        gem(m, [0, 0.02, 0.69], 0.02, 0.06, 0.01, PALE, [PI / 2, 0, 0], 4);
      }),
      mat
    )
  );
  const core = addCore(bank, 0.065, [0, 0.235, -0.1], { detail: 1, s: [1, 0.8, 2.6], f: 6 });
  // trailing fragments
  const trail = group(bank, 0, 0.05, -0.62);
  trail.add(
    mesh(
      geo('sb-glider-trail', (m) => {
        gem(m, [0.12, 0.02, -0.18], 0.035, 0.1, 0.06, MAG, [PI / 2 + 0.2, 0, 0.3], 4);
        gem(m, [-0.12, 0.04, -0.28], 0.03, 0.08, 0.05, VIO, [PI / 2 - 0.2, 0, -0.4], 4);
        gem(m, [0, -0.02, -0.4], 0.025, 0.07, 0.04, MAG, [PI / 2, 0.3, 0], 4);
      }),
      mat,
      false
    )
  );
  const muzzles = [node(bank, 0.16, 0.04, 0.4), node(bank, -0.16, 0.04, 0.4)];
  const rig = rigOf(root, body, { muzzles, radius: 0.62, height: 0.5 });
  const ph = Math.random() * TAU;
  rig.tick = (dt, st) => {
    const t = st.t + ph;
    hover.position.y = 0.3 + Math.sin(t * 2.6) * 0.035;
    bank.rotation.z = Math.sin(t * 1.7) * 0.09;
    bank.rotation.x = -0.04 - Math.min(0.08, (st.speed || 0) * 0.015);
    trail.rotation.y = Math.sin(t * 5) * 0.25;
    trail.rotation.x = Math.sin(t * 3.7) * 0.15;
    trail.position.z = -0.62 - Math.sin(t * 4.2) * 0.04;
    glow(rig, [core], t);
  };
  return rig;
}

// ---------------------------------------------------------------------------
// Prism Walker: an armoured cut-gem body banded in obsidian on four high-kneed obsidian legs with
// crystal shins; a triangular prism cannon on top. ~2.0 long.
function walkerLeg(m, s) {
  const HY = 0.92;
  const knee = [s * 0.5, 0.5, 0], foot = [s * 0.8, -HY + 0.04, 0];
  // hip, thigh, knee spike
  gem(m, [0, 0, 0], 0.12, 0.1, 0.1, OBS, [0, 0, PI / 2], 6);
  shard(m, [0, 0, 0], knee, 0.1, OBS, { n: 5, base: 0, tip: 0.05, taper: 0.7 });
  // crystal armour plate along the thigh
  shard(m, [s * 0.08, 0.15, 0], [s * 0.44, 0.6, 0], 0.09, { ...MAG, e: 0.5 }, { n: 4, base: 0.1, tip: 0.35, taper: 0.8, ph: PI / 4, s: [1.3, 1, 0.55] });
  gem(m, knee, 0.12, 0.1, 0.1, OBS, [0, 0, 0], 6);
  shard(m, [knee[0] - s * 0.02, knee[1] + 0.04, 0], [knee[0] - s * 0.12, knee[1] + 0.42, -0.08], 0.06, MAG, { n: 5, base: 0, tip: 0.4 });
  // crystal shin around an obsidian bone, a claw foot
  shard(m, knee, foot, 0.04, OBS, { n: 5, base: 0, tip: 0.05, taper: 1 });
  shard(m, [knee[0] + s * 0.02, knee[1] - 0.06, 0], [foot[0] - s * 0.04, foot[1] + 0.28, 0], 0.11, VIO, { n: 6, base: 0.15, tip: 0.35, taper: 0.7, ph: 0.3 });
  shard(m, [foot[0] - s * 0.03, foot[1] + 0.16, 0], [foot[0] + s * 0.01, foot[1] - 0.04, 0.0], 0.06, OBS, { n: 4, base: 0, tip: 0.5 });
}
function walker(mat) {
  const root = new THREE.Group(), body = group(root);
  const HY = 0.92;
  body.add(
    mesh(
      geo('sb-walker', (m) => {
        const R = rng(11);
        // cut-gem body: pavilion, girdle, crown table
        const ring = (rx, rz, y, n = 8, ph = PI / 8) => Array.from({ length: n }, (_, i) => {
          const a = ph + (i / n) * TAU;
          return [Math.cos(a) * rx, y, Math.sin(a) * rz];
        });
        hull(m, [...ring(0.5, 0.74, HY + 0.02), ...ring(0.32, 0.5, HY + 0.36), ...ring(0.28, 0.4, HY - 0.2)], { ...MAG, e: 0.55 });
        // obsidian girdle band + belly frame + hip blocks
        hull(m, [...ring(0.54, 0.78, HY + 0.07), ...ring(0.54, 0.78, HY - 0.05)], OBS);
        hull(m, [...ring(0.34, 0.5, HY - 0.08), ...ring(0.24, 0.36, HY - 0.3)], OBS);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.2, 0.18, 0.2, { ...OBS, p: [sx * 0.42, HY - 0.02, sz * 0.4], r3: [0, sx * sz * 0.5, 0], bevel: 0.03 });
        // dorsal crystal ridge sweeping back behind the cannon
        shard(m, [0, HY + 0.3, -0.05], [0, HY + 1.0, -0.5], 0.13, MAG, { n: 6, base: 0, tip: 0.35, rnd: R });
        shard(m, [0.02, HY + 0.28, -0.3], [0.04, HY + 0.8, -0.85], 0.11, VIO, { n: 6, base: 0, tip: 0.35, rnd: R });
        shard(m, [-0.02, HY + 0.22, -0.5], [-0.03, HY + 0.55, -1.0], 0.09, MAG, { n: 5, base: 0, tip: 0.4, rnd: R });
        gem(m, [0, HY + 1.0, -0.5], 0.035, 0.09, 0.02, PALE, [-0.6, 0, 0], 4);
        m.sym((s) => {
          // flank armour crystals splaying outward
          shard(m, [s * 0.36, HY + 0.12, 0.25], [s * 0.78, HY + 0.52, 0.18], 0.09, VIO, { n: 5, base: 0, tip: 0.4, rnd: R });
          shard(m, [s * 0.34, HY + 0.16, -0.25], [s * 0.82, HY + 0.62, -0.45], 0.1, MAG, { n: 5, base: 0, tip: 0.4, rnd: R });
          shard(m, [s * 0.22, HY + 0.3, -0.45], [s * 0.42, HY + 0.7, -0.8], 0.07, VIO, { n: 5, base: 0, tip: 0.4, rnd: R });
          // chest core frame
          m.box(0.05, 0.22, 0.05, { ...OBS, p: [s * 0.13, HY + 0.06, 0.72], r3: [0.2, 0, s * 0.25], bevel: 0.01 });
        });
        // brow plate over the chest core
        hull(m, [[-0.18, HY + 0.2, 0.62], [0.18, HY + 0.2, 0.62], [0, HY + 0.22, 0.82], [-0.12, HY + 0.28, 0.5], [0.12, HY + 0.28, 0.5]], OBS);
      }),
      mat
    )
  );
  const chest = addCore(body, 0.12, [0, HY + 0.04, 0.74], { detail: 1, s: [1.2, 0.9, 0.7], f: 2.2 });
  const crawlLegs = [];
  [[0.42, 0.55], [-0.4, -0.55]].forEach(([z, splay], i) => {
    for (const side of [-1, 1]) {
      const g = group(body, side * 0.46, HY - 0.02, z);
      const inner = group(g);
      inner.rotation.y = -side * splay;
      inner.add(mesh(geo('sb-walker-leg' + side, (m) => walkerLeg(m, side)), mat));
      crawlLegs.push({ g, side, phase: (i + (side > 0 ? 0 : 1)) % 2 ? PI : 0 });
    }
  });
  // prism cannon turret
  const turret = group(body, 0, HY + 0.34, 0.22);
  turret.add(
    mesh(
      geo('sb-walker-gun', (m) => {
        hull(m, [...Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * 0.26, 0, Math.sin((i / 6) * TAU) * 0.26]), ...Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * 0.2, 0.12, Math.sin((i / 6) * TAU) * 0.2])], OBS);
        // triangular prism barrel, apex up, with obsidian cheek clamps
        shard(m, [0, 0.21, -0.1], [0, 0.21, 1.02], 0.17, { ...MAG, e: 0.55 }, { n: 3, base: 0, tip: 0.2, taper: 0.8, ph: PI / 2 });
        m.sym((s) => {
          hull(m, [[s * 0.1, 0.06, -0.14], [s * 0.19, 0.1, -0.12], [s * 0.19, 0.34, 0.0], [s * 0.1, 0.34, 0.05], [s * 0.12, 0.1, 0.5], [s * 0.18, 0.18, 0.34]], OBS);
        });
        m.box(0.36, 0.05, 0.06, { ...OBS, p: [0, 0.12, 0.66], bevel: 0.01 });
        gem(m, [0, 0.21, 1.03], 0.04, 0.1, 0.02, PALE, [PI / 2, 0, 0], 4);
      }),
      mat
    )
  );
  const gunCore = addCore(turret, 0.1, [0, 0.23, -0.17], { detail: 1, f: 4 });
  const orbit = group(turret, 0, 0.22, 0.1);
  orbit.rotation.x = PI / 2;
  const ring = group(orbit);
  ring.add(mesh(geo('sb-walker-orbit', (m) => fragmentRing(m, 4, 0.34, 0.07, MAG, 5, 0.03)), mat, false));
  const muzzle = node(turret, 0, 0.21, 1.08);
  const rig = rigOf(root, body, { turret, muzzles: [muzzle], crawlLegs, radius: 1.15, height: 1.7 });
  rig.tick = (dt, st) => {
    ring.rotation.y += dt * 2.4;
    glow(rig, [chest, gunCore], st.t);
  };
  return rig;
}

// ---------------------------------------------------------------------------
// Refractor: a floating obsidian keel carrying a big triangular prism lens in an obsidian ring;
// the lens turns slowly around its core. ~1.8 tall.
function refractor(mat) {
  const root = new THREE.Group(), body = group(root);
  const hover = group(body);
  hover.add(
    mesh(
      geo('sb-refractor', (m) => {
        const R = rng(21);
        const hex = (r, y, ph = 0) => Array.from({ length: 6 }, (_, i) => [Math.cos(ph + (i / 6) * TAU) * r, y, Math.sin(ph + (i / 6) * TAU) * r]);
        // floating keel: obsidian disc over a downward crystal cluster
        hull(m, [...hex(0.5, 0.42), ...hex(0.4, 0.6), ...hex(0.3, 0.3)], OBS);
        shard(m, [0, 0.42, 0], [0, 0.06, 0.02], 0.2, MAG, { n: 6, base: 0, tip: 0.5, rnd: R });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + PI / 6;
          shard(m, [Math.cos(a) * 0.22, 0.38, Math.sin(a) * 0.22], [Math.cos(a) * 0.4, 0.1, Math.sin(a) * 0.4], 0.09, VIO, { n: 5, base: 0, tip: 0.45, rnd: R });
          shard(m, [Math.cos(a + PI / 3) * 0.38, 0.5, Math.sin(a + PI / 3) * 0.38], [Math.cos(a + PI / 3) * 0.7, 0.78, Math.sin(a + PI / 3) * 0.7], 0.075, MAG, { n: 5, base: 0, tip: 0.4, rnd: R });
        }
        // yoke arms up to the lens ring
        m.sym((s) => {
          shard(m, [s * 0.18, 0.55, -0.12], [s * 0.66, 1.2, -0.26], 0.06, OBS, { n: 5, base: 0, tip: 0.02, taper: 0.8 });
          gem(m, [s * 0.68, 1.22, -0.27], 0.1, 0.1, 0.1, OBS, [0, 0, PI / 2], 6);
        });
        m.cyl(0.12, 0.18, 0.2, { ...OBS, p: [0, 0.66, -0.08], seg: 6 });
      }),
      mat
    )
  );
  // the lens: an obsidian ring frame tilted up toward the sky; the triangular prism turns inside it
  const lensMount = group(hover, 0, 1.22, -0.27);
  lensMount.rotation.x = -0.62;
  lensMount.add(
    mesh(
      geo('sb-refractor-ring', (m) => {
        m.torus(0.66, 0.045, { ...OBS, seg: 36, segT: 6 });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + PI / 6;
          m.box(0.08, 0.13, 0.14, { ...OBS, p: [Math.cos(a) * 0.66, Math.sin(a) * 0.66, 0], r3: [0, 0, a], bevel: 0.02 });
        }
        // spectral fan: three thin rays splitting off the top of the ring
        for (const [a, o] of [[0.22, VIO], [0, MAG], [-0.22, PALE]]) shard(m, [Math.sin(a) * 0.68, Math.cos(a) * 0.68, 0], [Math.sin(a * 2.4) * 1.08, Math.cos(a * 2.4) * 1.08, -0.05], 0.035, { ...o, e: 0.9 }, { n: 4, base: 0, tip: 0.4 });
      }),
      mat
    )
  );
  const lens = group(lensMount);
  lens.add(
    mesh(
      geo('sb-refractor-lens', (m) => {
        const corner = (i, r) => {
          const a = PI / 2 + (i / 3) * TAU;
          return [Math.cos(a) * r, Math.sin(a) * r];
        };
        for (let i = 0; i < 3; i++) {
          const A = corner(i, 0.6), B = corner(i + 1, 0.6), a = corner(i, 0.2), b = corner(i + 1, 0.2);
          const shrink = (p, c, k) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k];
          const c = [(A[0] + B[0] + a[0] + b[0]) / 4, (A[1] + B[1] + a[1] + b[1]) / 4];
          const q = [A, B, b, a].map((p) => shrink(p, c, 0.93));
          const pts = [];
          q.forEach(([x, y], k) => {
            const zt = k < 2 ? 0.07 : 0.15;
            pts.push([x, y, zt], [x, y, -zt]);
          });
          hull(m, pts, i === 0 ? { ...MAG, e: 0.8 } : i === 1 ? { ...VIO, e: 0.7 } : { ...MAG, e: 0.7, c: 0xc070ff });
          gem(m, [A[0] * 1.04, A[1] * 1.04, 0], 0.08, 0.09, 0.09, OBS, [PI / 2, 0, 0], 3);
        }
      }),
      mat
    )
  );
  const core = addCore(lens, 0.17, [0, 0, 0], { detail: 1, f: 2.5, amp: 0.25 });
  const orbit = group(hover, 0, 0.55, 0);
  orbit.add(mesh(geo('sb-refractor-orbit', (m) => fragmentRing(m, 5, 0.82, 0.08, VIO, 9, 0.1)), mat, false));
  const muzzle = node(lens, 0, 0, 0.1);
  const rig = rigOf(root, body, { muzzles: [muzzle], radius: 0.95, height: 1.95 });
  const ph = Math.random() * TAU;
  rig.tick = (dt, st) => {
    const t = st.t + ph;
    hover.position.y = Math.sin(t * 1.8) * 0.06;
    lens.rotation.z += dt * 0.7;
    orbit.rotation.y -= dt * 1.1;
    glow(rig, [core], t);
  };
  return rig;
}

// ---------------------------------------------------------------------------
// Splinter: three motes bound to an obsidian knot by cage rings, bristling with small shards;
// the motes strain outward as if about to burst free. ~1.4 across.
function splinter(mat) {
  const root = new THREE.Group(), body = group(root);
  const hover = group(body, 0, 0.66, 0);
  const cluster = group(hover);
  cluster.scale.setScalar(0.88);
  cluster.add(
    mesh(
      geo('sb-splinter', (m) => {
        const R = rng(31);
        gem(m, [0, 0, 0], 0.17, 0.19, 0.19, OBS, [0.3, 0.2, 0], 6);
        m.torus(0.3, 0.03, { ...OBS, r3: [PI / 2, 0, 0], seg: 18, segT: 5 });
        // bristling small shards between the motes
        const n = 11;
        for (let i = 0; i < n; i++) {
          const y = 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(1 - y * y), a = i * 2.39996;
          const d = [Math.cos(a) * rr, y, Math.sin(a) * rr];
          const L = 0.4 + R() * 0.3;
          shard(m, [d[0] * 0.14, d[1] * 0.14, d[2] * 0.14], [d[0] * L, d[1] * L, d[2] * L], 0.05 + R() * 0.025, i % 3 === 0 ? PALE : i % 2 ? VIO : MAG, { n: 5, base: 0, tip: 0.45, rnd: R });
        }
        for (let i = 0; i < 4; i++) m.sphere(0.03, { ...STUD, p: [Math.cos(i * 1.7) * 0.3, Math.sin(i * 1.7) * 0.06, Math.sin(i * 1.7) * 0.3], seg: 6, segV: 4 });
      }),
      mat
    )
  );
  const motes = [], cores = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + PI / 2;
    const dir = new THREE.Vector3(Math.cos(a), 0.3, Math.sin(a)).normalize();
    const g = group(cluster);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const base = dir.clone().multiplyScalar(0.44);
    g.position.copy(base);
    g.add(mesh(geo('sb-mote-l', (m) => moteBody(m, 1.3)), mat));
    cores.push(addCore(g, 0.13, [0, 0, 0], { detail: 0, s: [1, 0.9, 0.8], f: 7, amp: 0.3 }));
    motes.push({ g, base, dir });
  }
  const muzzle = node(hover, 0, 0.32, 0.18);
  const rig = rigOf(root, body, { muzzles: [muzzle], radius: 0.72, height: 1.2 });
  const ph = Math.random() * TAU;
  rig.tick = (dt, st) => {
    const t = st.t + ph;
    hover.position.y = 0.66 + Math.sin(t * 2.2) * 0.05;
    cluster.rotation.y += dt * 0.9;
    cluster.rotation.x = Math.sin(t * 0.9) * 0.22;
    cluster.rotation.z = Math.cos(t * 0.7) * 0.18;
    motes.forEach((o, i) => {
      const k = 0.035 + 0.035 * Math.max(0, Math.sin(t * 7 + i * 2.1)) + Math.sin(t * 41 + i) * 0.006;
      o.g.position.copy(o.base).addScaledVector(o.dir, k);
    });
    glow(rig, cores, t);
  };
  return rig;
}

// ---------------------------------------------------------------------------
// Wisp: a flying needle-shard with swept crystal wings and three trailing light ribbons that
// ripple (CPU-deformed, one mesh). Built centred. ~1.4 long without ribbons.
function wisp(mat) {
  const root = new THREE.Group(), body = group(root);
  const float = group(body);
  float.add(
    mesh(
      geo('sb-wisp', (m) => {
        // needle: magenta lance, violet tail, obsidian clasp around the core gap
        hull(m, [[0, 0, 0.72], ...gemRing(5, 0.13, 0.07, 0.85, null), ...gemRing(5, 0.1, 0.3, 0.85, null).map(([x, y, z]) => [x * 0.9, y * 0.9, z])], { ...MAG, e: 0.75 });
        hull(m, [[0, 0.0, -0.46], ...gemRing(5, 0.12, -0.07, 0.85, null), ...gemRing(5, 0.08, -0.3, 0.85, null)], { ...VIO, e: 0.6 });
        m.torus(0.135, 0.028, { ...OBS, p: [0, 0, 0.08], seg: 10, segT: 4 });
        m.torus(0.125, 0.028, { ...OBS, p: [0, 0, -0.08], seg: 10, segT: 4 });
        for (let i = 0; i < 3; i++) {
          const a = PI / 2 + (i / 3) * TAU;
          m.box(0.035, 0.035, 0.2, { ...OBS, p: [Math.cos(a) * 0.14, Math.sin(a) * 0.12, 0], bevel: 0.008 });
        }
        gem(m, [0, 0, 0.74], 0.025, 0.08, 0.02, PALE, [PI / 2, 0, 0], 4);
        m.sym((s) => {
          // swallow wings: upswept crystal blades on obsidian roots
          hull(m, [[s * 0.08, 0.02, 0.16], [s * 0.08, 0.0, -0.12], [s * 0.72, 0.16, -0.46], [s * 0.34, 0.08, -0.04], [s * 0.34, 0.0, -0.08], [s * 0.5, 0.11, -0.32]], { ...MAG, e: 0.7 });
          hull(m, [[s * 0.1, 0.04, 0.0], [s * 0.1, 0.02, -0.16], [s * 0.5, 0.1, -0.46], [s * 0.26, 0.08, -0.2]], { ...VIO, e: 0.6 });
          m.box(0.12, 0.05, 0.14, { ...OBS, p: [s * 0.13, 0.02, 0.02], r3: [0, s * 0.2, s * 0.15], bevel: 0.015 });
          gem(m, [s * 0.73, 0.165, -0.47], 0.02, 0.06, 0.02, PALE, [-PI / 2 + 0.3, 0, 0], 4);
          // ventral fins
          hull(m, [[s * 0.05, -0.08, 0.05], [s * 0.05, -0.06, -0.2], [s * 0.22, -0.3, -0.34], [s * 0.1, -0.12, -0.12]], VIO);
        });
      }),
      mat
    )
  );
  const core = addCore(float, 0.1, [0, 0, 0], { detail: 1, s: [1.1, 1, 1], f: 4 });
  // trailing ribbons (per-instance geometry, rippled in tick)
  const RIB = [[0, 0.02, -0.4, 1.05, 0.1], [0.72, 0.16, -0.48, 0.8, 0.07], [-0.72, 0.16, -0.48, 0.8, 0.07]];
  const rm = new Mesher();
  RIB.forEach(([x, y, z, L, w]) => {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n, wd = w * (1 - u0 * 0.75);
      const o = i < 2 ? { ...MAG, e: 0.9 } : i < 4 ? { ...VIO, e: 0.8 } : { ...PALE, e: 0.7, c: 0xe7a8ff };
      rm.add(new THREE.BoxGeometry(wd, 0.014, L / n), { ...o, p: [x, y, z - L * (u0 + u1) * 0.5] });
    }
  });
  const ribGeo = rm.build();
  PENDING.push(ribGeo);
  const pos = ribGeo.attributes.position, rest = Float32Array.from(pos.array);
  const vInfo = new Float32Array(pos.count * 2); // u along the ribbon, ribbon phase
  for (let i = 0; i < pos.count; i++) {
    const x = rest[i * 3], z = rest[i * 3 + 2];
    let k = 0;
    if (x > 0.36) k = 1;
    else if (x < -0.36) k = 2;
    vInfo[i * 2] = Math.max(0, (RIB[k][2] - z) / RIB[k][3]);
    vInfo[i * 2 + 1] = k * 2.1;
  }
  ribGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -0.8), 1.6);
  const ribbons = mesh(ribGeo, mat, false);
  float.add(ribbons);
  const orbit = group(float, 0, 0, 0.05);
  orbit.rotation.x = PI / 2;
  const ring = group(orbit);
  ring.add(mesh(geo('sb-wisp-orbit', (m) => fragmentRing(m, 3, 0.3, 0.06, MAG, 13, 0.02)), mat, false));
  const muzzle = node(float, 0, 0, 0.78);
  const rig = rigOf(root, body, { muzzles: [muzzle], radius: 0.75, height: 0.5, air: true });
  const ph = Math.random() * TAU;
  rig.tick = (dt, st) => {
    const t = st.t + ph;
    float.position.y = Math.sin(t * 2.4) * 0.08;
    float.rotation.z = Math.sin(t * 1.3) * 0.12;
    ring.rotation.y += dt * 3.5;
    const a = pos.array, sp = 1 + Math.min(1, (st.speed || 0) * 0.25);
    for (let i = 0; i < pos.count; i++) {
      const u = vInfo[i * 2], p = vInfo[i * 2 + 1], w = u * u;
      a[i * 3] = rest[i * 3] + Math.sin(t * 5.5 * sp - u * 6 + p) * 0.16 * w;
      a[i * 3 + 1] = rest[i * 3 + 1] + Math.sin(t * 4.1 * sp - u * 5 + p + 1.3) * 0.12 * w - w * 0.08;
      a[i * 3 + 2] = rest[i * 3 + 2] + Math.sin(t * 3 + p) * 0.03 * u;
    }
    pos.needsUpdate = true;
    glow(rig, [core], t);
  };
  return rig;
}

// ---------------------------------------------------------------------------
// Dimmer: drains power. A squat obsidian hull caged by inward-curling dark crystals; above it a
// tilted ring whose crystal teeth all point inward at a black orb rimmed with light. Fragments
// are drawn into the ring and vanish. ~1.6.
function dimmer(mat) {
  const root = new THREE.Group(), body = group(root);
  const hover = group(body);
  const RY = 1.08;
  hover.add(
    mesh(
      geo('sb-dimmer', (m) => {
        const R = rng(41);
        const oct = (r, y, rz = r) => Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * TAU + PI / 8) * r, y, Math.sin((i / 8) * TAU + PI / 8) * rz]);
        hull(m, [...oct(0.62, 0.12, 0.7), ...oct(0.66, 0.24, 0.74), ...oct(0.38, 0.5, 0.42)], OBS);
        // claws of dark crystal curling inward over the hull
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + PI / 6;
          const c = Math.cos(a), s = Math.sin(a);
          shard(m, [c * 0.56, 0.22, s * 0.62], [c * 0.48, 0.72, s * 0.52], 0.1, DUSK, { n: 5, base: 0, tip: 0.1, taper: 0.85, rnd: R });
          shard(m, [c * 0.48, 0.7, s * 0.52], [c * 0.2, 0.98, s * 0.22], 0.085, i % 2 ? VIO : DUSK, { n: 5, base: 0, tip: 0.45, rnd: R });
        }
        // ring supports
        m.sym((s) => {
          shard(m, [s * 0.26, 0.45, -0.1], [s * 0.72, RY - 0.02, -0.1], 0.07, OBS, { n: 5, base: 0, tip: 0.02, taper: 0.8 });
          gem(m, [s * 0.74, RY, -0.1], 0.12, 0.12, 0.12, OBS, [0, 0, PI / 2], 6);
        });
        m.cyl(0.08, 0.14, 0.4, { ...OBS, p: [0, 0.65, -0.1], seg: 6 });
        for (let i = 0; i < 4; i++) m.box(0.05, 0.02, 0.05, { ...STUD, e: 1.6, p: [Math.cos(i * PI / 2 + PI / 4) * 0.5, 0.36, Math.sin(i * PI / 2 + PI / 4) * 0.56], bevel: 0 });
      }),
      mat
    )
  );
  const mount = group(hover, 0, RY, -0.1);
  mount.rotation.x = -0.55;
  const ring = group(mount);
  ring.add(
    mesh(
      geo('sb-dimmer-ring', (m) => {
        const R = rng(43);
        m.torus(0.66, 0.07, { ...OBS, seg: 32, segT: 6 });
        m.torus(0.6, 0.025, { ...DUSK, e: 0.5, seg: 32, segT: 4 });
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU, c = Math.cos(a), s = Math.sin(a), L = i % 2 ? 0.36 : 0.26;
          shard(m, [c * 0.64, s * 0.64, 0], [c * L, s * L, 0], i % 2 ? 0.06 : 0.05, i % 2 ? { ...VIO, e: 0.45 } : DUSK, { n: 4, base: 0, tip: 0.5, rnd: R, s: [1, 1, 0.7] });
        }
      }),
      mat
    )
  );
  // the black orb with its accretion rims (rims are the core light)
  const orb = mesh(geo('sb-dimmer-orb', (m) => m.ico(0.27, { ...OBS, c: 0x0a0810, ro: 0.08, detail: 1 })), mat);
  mount.add(orb);
  const rims = [];
  const torusGeo = new THREE.TorusGeometry(1, 0.075, 6, 28);
  torusGeo.userData.cached = true;
  for (const [tx, s] of [[0.5, 0.32], [-0.6, 0.36]]) {
    const pivot = group(mount);
    pivot.rotation.x = tx;
    const c = addCore(pivot, s, [0, 0, 0], { geo: torusGeo, e: 1.5, f: 1.7, amp: 0.4 });
    c.mesh.scale.z = s * 0.6;
    rims.push({ pivot, c });
  }
  // fragments drawn inward (two rings that shrink and respawn)
  const sinks = [0, 0.5].map((ph0, i) => {
    const g = group(mount);
    g.add(mesh(geo('sb-dimmer-sink' + i, (m) => fragmentRing(m, 7, 0.9, 0.07, i ? VIO : MAG, 47 + i, 0.03)), mat, false));
    return { g, ph0 };
  });
  const rimCores = rims.map((r) => r.c);
  const muzzle = node(mount, 0, 0, 0.05);
  const rig = rigOf(root, body, { muzzles: [muzzle], radius: 0.95, height: 1.75 });
  const ph = Math.random() * TAU;
  rig.tick = (dt, st) => {
    const t = st.t + ph;
    hover.position.y = Math.sin(t * 1.4) * 0.03;
    ring.rotation.z -= dt * 0.5;
    rims.forEach((r, i) => (r.pivot.rotation.y += dt * (i ? -2.2 : 1.6)));
    for (const s of sinks) {
      const u = (t * 0.55 + s.ph0) % 1;
      s.g.scale.setScalar(Math.max(0.02, 1 - u * u));
      s.g.rotation.z = u * 2.4;
    }
    glow(rig, rimCores, t);
  };
  return rig;
}

// ---------------------------------------------------------------------------
// Phaser: a tall swept fin-blade over an obsidian sled with a ground-cutting crystal prow; the
// core glows in the slot under the blade. Dives into the ground (the game sinks it). ~1.6 long.
function phaser(mat) {
  const root = new THREE.Group(), body = group(root);
  const hover = group(body);
  hover.add(
    mesh(
      geo('sb-phaser', (m) => {
        // obsidian sled with a plough-like prow
        hull(m, [[0, 0.04, 0.82], [0.18, 0.1, 0.4], [-0.18, 0.1, 0.4], [0.2, 0.1, -0.4], [-0.2, 0.1, -0.4], [0, 0.12, -0.7], [0.12, 0.3, 0.3], [-0.12, 0.3, 0.3], [0.12, 0.3, -0.42], [-0.12, 0.3, -0.42], [0, 0.04, -0.5]], OBS);
        // core clamps fore and aft of the slot
        m.box(0.12, 0.26, 0.12, { ...OBS, p: [0, 0.42, 0.22], r3: [0.35, 0, 0], bevel: 0.02 });
        m.box(0.12, 0.26, 0.12, { ...OBS, p: [0, 0.42, -0.3], r3: [-0.3, 0, 0], bevel: 0.02 });
        // the blade: a swept fin with bevelled ridges and a forward-hooking scythe tip (magenta)
        const fin = [[0.62, 0.5], [0.3, 1.0], [-0.06, 1.5], [-0.36, 1.3], [-0.48, 0.62], [-0.3, 0.5]];
        hull(m, slabPts(fin, (z, y, x) => [x, y, z], 0.025, 0.13, 0.6), { ...MAG, e: 0.6 });
        const hook = [[-0.06, 1.38], [-0.3, 1.36], [-0.14, 1.66], [0.12, 1.84], [0.38, 1.86], [0.1, 1.64]];
        hull(m, slabPts(hook, (z, y, x) => [x, y, z], 0.02, 0.09, 0.55), { ...MAG, e: 0.7 });
        const aft = [[-0.3, 0.32], [-0.48, 0.9], [-0.68, 1.0], [-0.7, 0.4]];
        hull(m, slabPts(aft, (z, y, x) => [x, y, z], 0.015, 0.06, 0.55), { ...VIO, e: 0.5 });
        // obsidian spine along the blade's trailing edge and blade-foot rail
        shard(m, [0, 0.52, -0.3], [0, 1.4, -0.22], 0.04, OBS, { n: 4, base: 0, tip: 0.2, taper: 0.7 });
        m.box(0.08, 0.05, 0.92, { ...OBS, p: [0, 0.5, 0.15], bevel: 0.015 });
        gem(m, [0, 1.865, 0.4], 0.025, 0.09, 0.02, PALE, [PI / 2 - 0.1, 0, 0], 4);
        // ground-cutting prow crystal + swept side blades angled down into the ground
        shard(m, [0, 0.24, 0.5], [0, -0.02, 1.0], 0.08, MAG, { n: 4, base: 0, tip: 0.55, ph: PI / 4, s: [0.7, 1, 1] });
        m.sym((s) => {
          hull(m, [[s * 0.15, 0.22, 0.42], [s * 0.15, 0.14, 0.1], [s * 0.66, 0.02, -0.34], [s * 0.3, 0.24, 0.02], [s * 0.3, 0.12, 0.02], [s * 0.5, 0.06, -0.08]], { ...VIO, e: 0.6 });
        });
      }),
      mat
    )
  );
  const core = addCore(hover, 0.13, [0, 0.42, -0.04], { detail: 1, s: [0.8, 1, 1.6], f: 3.5 });
  const trail = group(hover, 0, 0.1, -0.7);
  trail.add(
    mesh(
      geo('sb-phaser-trail', (m) => {
        gem(m, [0.1, 0.0, -0.1], 0.04, 0.09, 0.06, MAG, [PI / 2, 0, 0.4], 4);
        gem(m, [-0.12, 0.05, -0.24], 0.035, 0.08, 0.05, VIO, [PI / 2, 0, -0.3], 4);
        gem(m, [0.02, 0.02, -0.38], 0.03, 0.07, 0.04, PALE, [PI / 2, 0.4, 0], 4);
      }),
      mat,
      false
    )
  );
  const muzzle = node(hover, 0, 1.86, 0.42);
  const rig = rigOf(root, body, { muzzles: [muzzle], radius: 0.85, height: 1.9 });
  const ph = Math.random() * TAU;
  rig.tick = (dt, st) => {
    const t = st.t + ph;
    hover.position.y = 0.04 + Math.sin(t * 2.2) * 0.03;
    hover.rotation.z = Math.sin(t * 1.6) * 0.05;
    trail.rotation.y = Math.sin(t * 4.5) * 0.3;
    trail.position.y = 0.1 + Math.sin(t * 3.3) * 0.04;
    glow(rig, [core], t);
  };
  return rig;
}

// ---------------------------------------------------------------------------
// Choir Mender (healer): a floating crystal tuning fork. Two tall crystal tines on an obsidian
// yoke and stem; a soft core sings between them, a crystal halo turns around the fork and rings
// of light pulse outward. ~1.6.
function choirmender(mat) {
  const root = new THREE.Group(), body = group(root);
  const hover = group(body);
  hover.scale.setScalar(0.9);
  const CY = 1.32; // core height (before the 0.9 scale), between the tines
  hover.add(
    mesh(
      geo('sb-mender', (m) => {
        const R = rng(61);
        const oct = (r, y) => Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * TAU) * r, y, Math.sin((i / 8) * TAU) * r]);
        // pod + stem
        hull(m, [[0, 0.1, 0], ...oct(0.32, 0.4), ...oct(0.24, 0.56)], OBS);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + PI / 2;
          shard(m, [Math.cos(a) * 0.2, 0.38, Math.sin(a) * 0.2], [Math.cos(a) * 0.36, 0.06, Math.sin(a) * 0.36], 0.07, VIO, { n: 5, base: 0, tip: 0.45, rnd: R });
        }
        m.cyl(0.07, 0.1, 0.22, { ...OBS, p: [0, 0.64, 0], seg: 6 });
        // yoke (a U) + tine sleeves
        m.torus(0.36, 0.07, { ...OBS, p: [0, 1.04, 0], r3: [0, 0, PI], arc: PI, seg: 16, segT: 6 });
        m.sym((s) => {
          m.cyl(0.13, 0.12, 0.18, { ...OBS, p: [s * 0.36, 1.08, 0], seg: 6 });
          // tines: square crystal bars with pyramid tips
          shard(m, [s * 0.36, 1.02, 0], [s * 0.38, 1.82, 0], 0.11, { ...MAG, e: 0.8 }, { n: 4, base: 0, tip: 0.16, taper: 0.88, ph: PI / 4 });
          gem(m, [s * 0.382, 1.84, 0], 0.035, 0.08, 0.02, PALE, [0, 0, 0], 4);
          // little resonator crystals at the yoke shoulders
          shard(m, [s * 0.3, 0.86, 0.04], [s * 0.6, 1.0, 0.12], 0.05, VIO, { n: 5, base: 0, tip: 0.45 });
        });
        for (let i = 0; i < 3; i++) m.sphere(0.028, { ...STUD, p: [0, 0.6 + i * 0.08, 0.09], seg: 6, segV: 4 });
      }),
      mat
    )
  );
  const core = addCore(hover, 0.13, [0, CY, 0], { detail: 1, e: 2.8, f: 2, amp: 0.25 });
  const halo = addHalo(hover, 0.25, [0, CY, 0], 0.14);
  // a crystal halo crowning the fork
  const haloRing = group(hover, 0, 1.92, 0);
  haloRing.rotation.x = 0.18;
  const spin = group(haloRing);
  spin.add(
    mesh(
      geo('sb-mender-halo', (m) => {
        m.torus(0.42, 0.024, { ...MAG, e: 0.9, r3: [PI / 2, 0, 0], seg: 32, segT: 4 });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU;
          gem(m, [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], 0.045, 0.1, 0.08, i % 2 ? VIO : PALE, [0, -a, 0], 4);
        }
      }),
      mat,
      false
    )
  );
  // expanding light rings
  const pulseGeo = new THREE.TorusGeometry(1, 0.018, 4, 40);
  pulseGeo.userData.cached = true;
  const pulses = [0, 0.5].map((p0) => {
    const pm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff9cf0).multiplyScalar(2.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    PENDING.push(pm);
    const pmsh = new THREE.Mesh(pulseGeo, pm);
    pmsh.rotation.x = PI / 2;
    pmsh.position.y = CY;
    hover.add(pmsh);
    return { mesh: pmsh, mat: pm, p0 };
  });
  const muzzle = node(hover, 0, CY, 0);
  const rig = rigOf(root, body, { muzzles: [muzzle], radius: 0.68, height: 1.85 });
  const ph = Math.random() * TAU;
  rig.tick = (dt, st) => {
    const t = st.t + ph;
    hover.position.y = 0.05 + Math.sin(t * 1.5) * 0.06;
    spin.rotation.y += dt * 0.9;
    haloRing.rotation.z = Math.sin(t * 0.8) * 0.12;
    const ch = rig.material?.userData.uniforms?.uChar.value ?? 0;
    for (const p of pulses) {
      if (p.mesh.material === rig.material) p.mesh.material = p.mat;
      const u = (t * 0.6 + p.p0) % 1;
      p.mesh.scale.setScalar(0.3 + u * 0.7);
      p.mat.opacity = Math.sin(u * PI) * 0.3 * (1 - ch);
    }
    if (halo.mesh.material === rig.material) halo.mesh.material = halo.mat;
    halo.mat.opacity = (0.12 + Math.sin(t * 2) * 0.04) * (1 - ch);
    glow(rig, [core], t);
  };
  return rig;
}

// ---------------------------------------------------------------------------
// Siege Obelisk: a tall crystal spire on an obsidian plinth, banded in obsidian, flanked by
// smaller spires; three anchor legs fold up to travel and drive into the ground to fire. The
// floating capstone (turret) holds the core and fires from the top. ~2.6 tall.
function obelisk(mat) {
  const root = new THREE.Group(), body = group(root);
  const sq = (h, y, ph = 0) => Array.from({ length: 4 }, (_, i) => [Math.cos(ph + PI / 4 + (i / 4) * TAU) * h * Math.SQRT2, y, Math.sin(ph + PI / 4 + (i / 4) * TAU) * h * Math.SQRT2]);
  body.add(
    mesh(
      geo('sb-obelisk', (m) => {
        const R = rng(71);
        const hex = (r, y) => Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * r, y, Math.sin((i / 6) * TAU) * r]);
        // plinth
        hull(m, [...hex(0.6, 0.1), ...hex(0.62, 0.22), ...hex(0.44, 0.5)], OBS);
        // the spire (magenta) with obsidian bands
        const D = PI / 4;
        // chamfered square spire: four broad faces and four narrow bevels that catch the light
        const ch = (h, y) => {
          const cs = [0, 1, 2, 3].map((i) => [Math.cos(PI / 2 + (i * PI) / 2) * h * Math.SQRT2, Math.sin(PI / 2 + (i * PI) / 2) * h * Math.SQRT2]);
          const out = [];
          cs.forEach((c, i) => {
            for (const o of [cs[(i + 3) % 4], cs[(i + 1) % 4]]) out.push([c[0] + (o[0] - c[0]) * 0.2, y, c[1] + (o[1] - c[1]) * 0.2]);
          });
          return out;
        };
        hull(m, [...ch(0.27, 0.45), ...ch(0.17, 2.0), [0, 2.08, 0]], { ...VIO, e: 0.3 });
        for (const [y, h] of [[0.74, 0.275], [1.5, 0.235]]) hull(m, [...sq(h, y - 0.04, D), ...sq(h, y + 0.04, D), ...sq(h - 0.035, y + 0.08, D), ...sq(h - 0.035, y - 0.08, D)], OBS);
        // inset core-light seams on the spire faces
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + PI / 4;
          m.box(0.025, 0.5, 0.02, { ...STUD, e: 1.5, bevel: 0, p: [Math.sin(a) * 0.232, 1.12, Math.cos(a) * 0.232], r3: [-0.065, a, 0], order: 'YXZ' });
        }
        // flanking violet spires
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + PI / 3 + PI / 2;
          const c = Math.cos(a), s = Math.sin(a);
          shard(m, [c * 0.32, 0.4, s * 0.32], [c * 0.42, 1.42, s * 0.42], 0.11, { ...MAG, e: 0.45 }, { n: 5, base: 0, tip: 0.3, rnd: R });
          shard(m, [c * 0.42, 0.42, s * 0.42], [c * 0.62, 0.95, s * 0.62], 0.07, VIO, { n: 5, base: 0, tip: 0.4, rnd: R });
        }
        // spire collar under the capstone
        hull(m, [...sq(0.21, 1.97, PI / 4), ...sq(0.13, 2.12, PI / 4)], OBS);
      }),
      mat
    )
  );
  const seam = addCore(body, 0.1, [0, 2.15, 0], { detail: 0, s: [1.2, 0.5, 1.2], f: 1.8 });
  // anchor legs (fold up to travel, drive into the ground when planted)
  const anchors = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + PI / 2;
    const g = group(body, Math.cos(a) * 0.46, 0.3, Math.sin(a) * 0.46);
    g.rotation.y = -a;
    const hinge = group(g);
    hinge.add(
      mesh(
        geo('sb-obelisk-anchor', (m) => {
          gem(m, [0, 0, 0], 0.1, 0.09, 0.09, OBS, [PI / 2, 0, 0], 6);
          shard(m, [0, 0, 0], [0.56, 0, 0], 0.06, OBS, { n: 5, base: 0, tip: 0.05, taper: 0.85 });
          shard(m, [0.48, 0, 0], [0.98, 0, 0], 0.085, MAG, { n: 5, base: 0.1, tip: 0.55, taper: 0.8 });
          gem(m, [0.5, 0.0, 0], 0.07, 0.07, 0.07, OBS, [0, 0, PI / 2], 6);
        }),
        mat
      )
    );
    anchors.push(hinge);
  }
  // capstone turret
  const turret = group(body, 0, 2.18, 0);
  const apex = group(turret);
  apex.add(
    mesh(
      geo('sb-obelisk-cap', (m) => {
        hull(m, [...sq(0.21, 0.14), [0, 0.64, 0]], { ...MAG, e: 0.8 });
        hull(m, [...sq(0.21, 0.14), ...sq(0.17, 0.08)], OBS);
        hull(m, [...sq(0.12, 0.04), [0, -0.12, 0]], { ...VIO, e: 0.6 });
        gem(m, [0, 0.64, 0], 0.03, 0.1, 0.02, PALE, [0, 0, 0], 4);
      }),
      mat
    )
  );
  const core = addCore(apex, 0.13, [0, 0.0, 0], { detail: 1, f: 2.4, amp: 0.25 });
  const orbit = group(turret, 0, 0.2, 0);
  orbit.add(mesh(geo('sb-obelisk-orbit', (m) => fragmentRing(m, 4, 0.48, 0.08, MAG, 73, 0.12)), mat, false));
  const muzzle = node(apex, 0, 0.66, 0);
  const rig = rigOf(root, body, { turret, muzzles: [muzzle], radius: 0.95, height: 2.8 });
  let plant = 0;
  const ph = Math.random() * TAU;
  rig.tick = (dt, st) => {
    const t = st.t + ph;
    plant = damp(plant, st.sieging ?? (st.speed || 0) < 0.15 ? 1 : 0, 3, dt);
    for (const h of anchors) h.rotation.z = lerp(1.15, -0.62, plant);
    apex.position.y = 0.03 + plant * 0.14 + Math.sin(t * 1.6) * 0.035;
    apex.rotation.y += dt * (0.5 + plant * 1.8);
    orbit.rotation.y -= dt * (1.2 + plant * 1.6);
    orbit.position.y = 0.2 + plant * 0.12;
    glow(rig, [core, seam], t, 1 + plant * 0.4);
  };
  rig.tick(10, { speed: 1, t: 0 });
  return rig;
}

Object.assign(UNIT_BUILDERS, { mote, glider, walker, refractor, splinter, wisp, dimmer, phaser, choirmender, obelisk });
