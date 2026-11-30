// IRON PERIMETER: AFTERLIGHT — Lantern Corps hardware.
// Player defences (Spark Repeater, Lancer, Halo Battery, Sun Mortar, Arc Prism,
// Sunspear, Beacon), support structures (Lumen Reactor, Relay, Lumen Well) and the
// Lantern Spire headquarters. Registered into TOWER_BUILDERS / VARIANT_B /
// STRUCTURE_BUILDERS on import.
//
// Design language: lacquered porcelain hulls, brushed-gold trim and bezels, graphite
// joints, Lantern-cyan light strips, Lumen-gold energy and glass lighthouse optics.
// Every defence stands on the same round porcelain plinth over a graphite octagon
// with cyan corner lights. Cyan marks Lantern hardware; Lumen gold marks the energy
// that is fired (bores, shells, lenses); the Sun Mortar and Sunspear share a gold
// sunburst, the Arc Prism and Sunspear a crystal or gem held in gold.
// Forward is +Z. All hull parts of one model share the material passed in (one draw
// call); only the glowing cores the game ramps (`orbMat`) get their own material.
import * as THREE from 'three';
import { Mesher } from '../core/modeling.js';
import { TOWER_BUILDERS, VARIANT_B, strut } from './towers.js';
import { STRUCTURE_BUILDERS } from './structures.js';

export const AL = {
  ceramic: 0xe9e6df, // lacquered ceramic (main hull)
  ivory: 0xd8d0bf, // secondary hull
  gold: 0xc9a24a, // brushed gold trim
  graphite: 0x2a2d33, // joints, vents, bores
  cyan: 0x5fe8ff, // Lantern light strips
  lumen: 0xffc24a, // Lumen glow
  lens: 0x9fe9ff, // lens glass
};
// Porcelain runs a touch below the bible's m 0.15: the shared material's panel-seam and grime
// texture scales with m, and at 0.15 the hulls read as riveted plate rather than glaze.
const CER = { c: AL.ceramic, m: 0.08, ro: 0.2 };
const IVO = { c: AL.ivory, m: 0.12, ro: 0.28 };
const GOLD = { c: AL.gold, m: 0.95, ro: 0.28 };
const GRA = { c: AL.graphite, m: 0.7, ro: 0.45 };
const CYAN = { c: AL.cyan, m: 0, ro: 0.25, e: 2.2 };
const LUM = { c: AL.lumen, m: 0, ro: 0.25, e: 2.5 };
const LENS = { c: AL.lens, m: 0, ro: 0.1, e: 0.6, glass: 1 };
const AMBER = { c: AL.lumen, m: 0, ro: 0.1, e: 0.5, glass: 1 }; // raw Lumen crystal

const HALF_PI = Math.PI / 2;
const TAU = Math.PI * 2;
const RZ = [HALF_PI, 0, 0]; // lays a Y-axis primitive along +Z
const RX = [0, 0, -HALF_PI]; // lays a Y-axis primitive along +X
const FLAT = [HALF_PI, 0, 0]; // a torus lying flat (a ring about Y)
const R8 = [0, Math.PI / 8, 0]; // turns an 8-sided lathe so its flats face the axes
const R6 = [0, Math.PI / 6, 0]; // turns a 6-sided lathe so a flat faces +Z
const PAD = 0.225; // top of the shared tower plinth
// Turreted heads are modelled at plinth scale and enlarged as a group, so they hold their
// own against the plinth from the RTS camera (the game only rotates yaw / pitch).
const HEAD = 1.14;

const oct = (s, c) => [[-s + c, -s], [s - c, -s], [s, -s + c], [s, s - c], [s - c, s], [-s + c, s], [-s, s - c], [-s, -s + c]];

const geoCache = new Map();
function cached(key, fn) {
  key = 'al-' + key;
  if (!geoCache.has(key)) {
    const m = new Mesher();
    fn(m);
    const g = m.build();
    g.userData.cached = true;
    geoCache.set(key, g);
  }
  return geoCache.get(key);
}
function mesh(geo, mat, cast = true) {
  const o = new THREE.Mesh(geo, mat);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
}
const glowCache = new Map();
function sharedGeo(key, fn) {
  key = 'al-' + key;
  if (!glowCache.has(key)) {
    const g = fn();
    g.userData.cached = true;
    glowCache.set(key, g);
  }
  return glowCache.get(key);
}
function glowMesh(geo, material, p = [0, 0, 0], s, r) {
  const o = new THREE.Mesh(geo, material);
  o.position.set(p[0], p[1], p[2]);
  if (s) o.scale.set(s[0], s[1], s[2]);
  if (r) o.rotation.set(r[0], r[1], r[2]);
  return o;
}
function anchor(parent, x = 0, y = 0, z = 0) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
/** A glowing core material the game can ramp (emissiveIntensity) and hide while building. */
function coreMat(color, emissive, intensity = 2, flat = true) {
  return new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.1, metalness: 0.1, flatShading: flat });
}
/** Hexagonal crystal about Y: pointed foot, prism waist (radius r), pointed head. */
function crystalGeo(r, up, down, seg = 6) {
  return new THREE.LatheGeometry([new THREE.Vector2(0, -down), new THREE.Vector2(r, -down * 0.4), new THREE.Vector2(r, up * 0.35), new THREE.Vector2(0, up)], seg);
}
/** Octagonal sun gem: a bipyramid about Y (waist radius r, half-height h). */
function gemGeo(r, h) {
  return new THREE.LatheGeometry([new THREE.Vector2(0, -h), new THREE.Vector2(r, -h * 0.12), new THREE.Vector2(r, h * 0.12), new THREE.Vector2(0, h)], 8);
}
/** Flat-shaded copy of a geometry (for faceted crystals baked into the shared mesh). */
function facet(geo) {
  const g = geo.toNonIndexed();
  geo.dispose();
  g.computeVertexNormals();
  return g;
}

// --- small part helpers ------------------------------------------------------
/** Emissive light strip (an unbevelled box). */
function light(m, w, h, d, p, r3, o = CYAN, e) {
  m.box(w, h, d, { p, r3, order: 'YXZ', ...o, e: e ?? o.e, bevel: 0 });
}
/** Horizontal ring about Y. */
function hring(m, r, t, p, o, seg = 24, segT = 3) {
  m.torus(r, t, { p, r3: FLAT, ...o, seg, segT });
}
/** Ring about the Z axis (barrel band). */
function zring(m, r, t, p, o, seg = 18, segT = 4) {
  m.torus(r, t, { p, ...o, seg, segT });
}
/** Small glowing knob. */
function glowDot(m, r, p, o = CYAN) {
  m.ico(r, { p, ...o, e: (o.e ?? 2) * 1.15 });
}
/** Chain of struts through points [[x,y,z],...]. */
function chain(m, pts, r, o, r2) {
  for (let i = 0; i < pts.length - 1; i++) {
    const ra = r2 === undefined ? r : r + ((r2 - r) * i) / (pts.length - 1);
    const rb = r2 === undefined ? r : r + ((r2 - r) * (i + 1)) / (pts.length - 1);
    strut(m, pts[i], pts[i + 1], ra, { seg: 5, open: true, ...o, r2: rb });
  }
}
/** Point at radius r, height y, angle a (about Y, 0 = +Z). */
const polar = (r, y, a) => [Math.sin(a) * r, y, Math.cos(a) * r];

/**
 * The shared Lantern plinth (1 tile, within +-0.97): graphite octagon footing with cyan
 * corner lights, a round lacquered porcelain plinth with a gold inlay ring and four cyan
 * edge lights. Top at y = PAD.
 */
function lanternPad(m) {
  m.extrudeY(oct(0.95, 0.27), 0.08, { ...GRA, bevel: 0.02 });
  m.lathe([[0.86, 0.075], [0.9, 0.1], [0.905, 0.15], [0.87, 0.195], [0.8, PAD], [0, PAD]], { ...CER, seg: 20 });
  hring(m, 0.835, 0.017, [0, 0.212, 0], GOLD, 24, 3);
  hring(m, 0.66, 0.009, [0, PAD, 0], GRA, 20, 3);
  for (let k = 0; k < 4; k++) {
    const a = k * HALF_PI, b = a + Math.PI / 4;
    light(m, 0.22, 0.026, 0.02, polar(0.905, 0.14, a), [0, a, 0]);
    light(m, 0.24, 0.02, 0.02, polar(1.158, 0.045, b), [0, b, 0], CYAN, 1.8);
  }
}

/** Lighthouse-optic sensor head (spun about Y by the game as `radar`): twin bullseye lenses. */
function radarHead(m, k = 1) {
  m.cyl(0.05 * k, 0.065 * k, 0.05 * k, { p: [0, 0.025 * k, 0], ...GRA, seg: 10 });
  m.cyl(0.07 * k, 0.075 * k, 0.13 * k, { p: [0, 0.115 * k, 0], ...CER, seg: 14 });
  hring(m, 0.074 * k, 0.012, [0, 0.18 * k, 0], GOLD, 16, 3);
  m.cone(0.085 * k, 0.09 * k, { p: [0, 0.23 * k, 0], ...GOLD, seg: 14 });
  glowDot(m, 0.022 * k, [0, 0.29 * k, 0], CYAN);
  m.sym((sg) => {
    m.cyl(0.075 * k, 0.05 * k, 0.08 * k, { p: [sg * 0.1 * k, 0.115 * k, 0], r3: [0, 0, -sg * HALF_PI], ...GOLD, seg: 14 });
    m.sphere(0.064 * k, { p: [sg * 0.14 * k, 0.115 * k, 0], s: [0.4, 1, 1], ...LENS, seg: 12, segV: 8 });
  });
}

// =============================================================================
// SPARK REPEATER (vulcan / B flak)
// A lighthouse searchlight head on a swan neck, flanked by rotary light-bolt
// emitters. Mk II lengthens and jackets them; Quad Mount (A) carries four;
// Flak (B) swaps them for two long airburst barrels and a rotating optic sensor.
function sparkBarrel(m, L, nr, jacket) {
  m.cyl(0.1, 0.1, 0.2, { r3: RZ, ...GRA, seg: 10 });
  zring(m, 0.102, 0.018, [0, 0, 0.1], GOLD, 12, 3);
  m.cyl(0.022, 0.022, L, { p: [0, 0, 0.1 + L / 2], r3: RZ, ...GRA, seg: 6, open: true });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + HALF_PI;
    m.box(0.042, 0.042, L, { p: [Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.1 + L / 2], r3: [0, 0, a], ...(k ? CER : GOLD), bevel: 0 });
  }
  if (jacket) {
    m.cyl(0.094, 0.094, 0.24, { p: [0, 0, 0.24], r3: RZ, ...IVO, seg: 12, open: true });
    zring(m, 0.095, 0.014, [0, 0, 0.36], GOLD, 12, 3);
  }
  const z0 = jacket ? 0.46 : 0.24;
  for (let i = 0; i < nr; i++) zring(m, 0.082, 0.016, [0, 0, z0 + (i * (L - z0 + 0.02)) / Math.max(1, nr - 1)], CYAN, 10, 3);
  m.cyl(0.074, 0.09, 0.09, { p: [0, 0, 0.1 + L + 0.035], r3: RZ, ...GOLD, seg: 12 });
  m.cyl(0.05, 0.05, 0.012, { p: [0, 0, 0.1 + L + 0.082], r3: RZ, ...CYAN, seg: 10 });
  return 0.1 + L + 0.1;
}

function sparkRig(tier, mat, spec) {
  const key = spec || tier;
  const T = spec ? 3 : tier;
  const quad = spec === 'a', flak = spec === 'b';
  const hr = quad ? 0.285 : 0.255; // searchlight housing radius
  const ax = quad ? 0.5 : 0.46; // emitter axis offset
  const PY = 0.38; // pitch pivot above the yaw deck
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('spark-base-' + T, (m) => {
        lanternPad(m);
        m.lathe([[0.56, 0.2], [0.55, 0.27], [0.46, 0.35], [0.37, 0.45], [0.34, 0.52], [0, 0.52]], { ...CER, seg: 18 });
        hring(m, 0.345, 0.02, [0, 0.505, 0], GOLD, 20);
        hring(m, 0.512, 0.011, [0, 0.3, 0], CYAN, 22, 3);
        if (T >= 2) {
          // capacitor lanterns on the rear diagonals
          m.sym((sg) => {
            const x = sg * 0.6, z = -0.6;
            m.cyl(0.085, 0.1, 0.24, { p: [x, 0.33, z], ...IVO, seg: 12 });
            m.cyl(0.072, 0.072, 0.1, { p: [x, 0.5, z], ...LUM, seg: 10, open: true });
            hring(m, 0.084, 0.016, [x, 0.45, z], GOLD, 12, 3);
            m.cone(0.095, 0.14, { p: [x, 0.62, z], ...GOLD, seg: 10 });
          });
        }
      }),
      mat
    )
  );
  const yaw = new THREE.Group();
  yaw.position.y = 0.52;
  yaw.scale.setScalar(HEAD);
  root.add(yaw);
  yaw.add(
    mesh(
      cached('spark-yaw-' + key, (m) => {
        m.cyl(0.3, 0.32, 0.07, { p: [0, 0.035, 0], ...GRA, seg: 18 });
        hring(m, 0.31, 0.014, [0, 0.072, 0], GOLD, 20, 3);
        m.lathe([[0.22, 0.07], [0.2, 0.12], [0.15, 0.2], [0.13, PY - 0.04], [0, PY - 0.04]], { ...CER, seg: 12 });
        if (!flak) {
          // swept tail vane, lit along its leading edge
          const s = quad ? 1.12 : 1;
          m.extrudeX([[-0.3, 0.07], [-0.46, 0.07], [-0.7 * s, 0.48 * s], [-0.64 * s, 0.54 * s], [-0.42, 0.3]], 0.045, { ...CER, bevel: 0.012 });
          strut(m, [0, 0.32, -0.41], [0, 0.55 * s, -0.63 * s], 0.014, { ...CYAN, seg: 4 });
          glowDot(m, 0.03, [0, 0.53 * s, -0.69 * s], LUM);
          m.extrudeX([[-0.33, 0.09], [-0.44, 0.09], [-0.55, 0.26], [-0.46, 0.26]], 0.065, { ...GOLD, bevel: 0.006 });
        } else {
          // sensor mast for the rotating optic
          m.box(0.14, 0.12, 0.14, { p: [0, 0.12, -0.46], ...CER, bevel: 0.02 });
          m.cyl(0.024, 0.034, 0.5, { p: [0, 0.42, -0.46], ...GRA, seg: 8 });
          hring(m, 0.04, 0.01, [0, 0.4, -0.46], GOLD, 10, 3);
        }
      }),
      mat
    )
  );
  let radar = null;
  if (flak) {
    radar = new THREE.Group();
    radar.position.set(0, 0.67, -0.46);
    yaw.add(radar);
    radar.add(mesh(cached('radar-1', (m) => radarHead(m, 1)), mat));
  }
  const pitch = new THREE.Group();
  pitch.position.set(0, PY, 0);
  yaw.add(pitch);
  pitch.add(
    mesh(
      cached('spark-head-' + key, (m) => {
        const h = hr;
        // searchlight housing along +Z: rounded tail, lacquered body, gold-bezelled lens
        m.lathe([[0.001, -0.4], [h * 0.5, -0.37], [h * 0.88, -0.28], [h, -0.12], [h, 0.16], [h * 1.07, 0.22], [h * 1.07, 0.28], [h * 0.92, 0.29]], { r3: RZ, ...CER, seg: 16 });
        zring(m, h * 1.07, 0.026, [0, 0, 0.27], GOLD, 20, 3);
        zring(m, h + 0.004, 0.016, [0, 0, -0.1], GOLD, 18, 3);
        m.cyl(h * 0.93, h * 0.93, 0.02, { p: [0, 0, 0.285], r3: RZ, ...GRA, seg: 18 });
        m.sphere(h * 0.78, { p: [0, 0, 0.29], s: [1, 1, 0.38], ...LENS, seg: 16, segV: 6, thetaLen: HALF_PI, r3: RZ });
        light(m, 0.034, 0.02, 0.32, [0, h + 0.006, 0.02]);
        m.sym((sg) => {
          // emitter arms
          const w = ax - h + 0.02;
          m.box(w, quad ? 0.38 : 0.12, 0.18, { p: [sg * (h + w / 2 - 0.02), 0, 0], ...IVO, bevel: 0.025 });
          light(m, w * 0.7, 0.02, 0.02, [sg * (h + w / 2), quad ? 0.13 : 0.035, 0.091]);
          if (quad) light(m, w * 0.7, 0.02, 0.02, [sg * (h + w / 2), -0.13, 0.091]);
        });
        if (T >= 2) {
          // brow fins over the lens
          m.sym((sg) => m.extrudeX([[-0.1, 0], [0.2, 0], [0.32, 0.05], [0.0, 0.07]], 0.03, { p: [sg * h * 0.55, h * 0.86, 0], r3: [0, 0, -sg * 0.5], ...GOLD, bevel: 0.006 }));
        }
        if (quad) {
          // crest: a sunburst blade on the crown of the housing
          m.extrudeX([[-0.3, 0], [0.18, 0], [0.06, 0.12], [-0.22, 0.16]], 0.04, { p: [0, h - 0.02, 0], ...CER, bevel: 0.01 });
          strut(m, [0, h + 0.13, 0.06], [0, h + 0.155, -0.22], 0.012, { ...CYAN, seg: 4 });
        }
      }),
      mat
    )
  );
  const spinners = [], muzzles = [], recoil = [];
  if (!flak) {
    const L = quad ? 0.66 : T >= 2 ? 0.74 : 0.6;
    const slots = quad ? [[-ax, 0.135], [ax, 0.135], [-ax, -0.135], [ax, -0.135]] : [[-ax, 0], [ax, 0]];
    for (const [x, y] of slots) {
      const sp = new THREE.Group();
      sp.position.set(x, y, 0); // recoil drives position.z, so it rests at 0
      pitch.add(sp);
      sp.add(mesh(cached('spark-barrel-' + key, (m) => sparkBarrel(m, L, T >= 2 && !quad ? 4 : 3, T >= 2)), mat));
      muzzles.push(anchor(sp, 0, 0, 0.1 + L + 0.1));
      spinners.push(sp);
      recoil.push(sp);
    }
  } else {
    const L = 0.9;
    for (const x of [-ax, ax]) {
      const g = new THREE.Group();
      g.position.x = x;
      pitch.add(g);
      g.add(
        mesh(
          cached('spark-flak', (m) => {
            m.box(0.17, 0.17, 0.3, { ...GRA, bevel: 0.03 });
            m.cyl(0.055, 0.066, L, { p: [0, 0, 0.15 + L / 2], r3: RZ, ...CER, seg: 12 });
            m.cyl(0.088, 0.088, 0.34, { p: [0, 0, 0.32], r3: RZ, ...IVO, seg: 14 });
            zring(m, 0.09, 0.013, [0, 0, 0.2], CYAN, 14, 3);
            zring(m, 0.09, 0.013, [0, 0, 0.44], CYAN, 14, 3);
            zring(m, 0.062, 0.012, [0, 0, 0.15 + L * 0.72], GOLD, 12, 3);
            // airburst muzzle brake
            m.box(0.15, 0.11, 0.18, { p: [0, 0, 0.15 + L + 0.06], ...GOLD, bevel: 0.02 });
            m.sym((s2) => m.box(0.02, 0.075, 0.1, { p: [s2 * 0.072, 0, 0.15 + L + 0.06], ...GRA, bevel: 0 }));
            m.cyl(0.03, 0.03, 0.01, { p: [0, 0, 0.15 + L + 0.152], r3: RZ, ...LUM, seg: 8 });
          }),
          mat
        )
      );
      muzzles.push(anchor(g, 0, 0, 0.15 + L + 0.2));
      recoil.push(g);
    }
  }
  return { root, yaw, pitch, muzzles, recoil, spinners, radar, topY: flak ? 1.68 : quad ? 1.56 : 1.4, recoilDist: flak ? 0.14 : 0.04 };
}

// =============================================================================
// LANCER (cannon / B rail)
// A low swept porcelain cowl between trunnion cheeks, firing a long tapered lance
// behind a gold vamplate. Twin Heavy (A) mounts two lances; Railgun (B) an open
// pair of gold rails with cyan-lit faces and a Lumen slug in the breech.
function lanceBarrel(m, L, k) {
  m.cyl(0.11 * k, 0.11 * k, 0.32, { r3: RZ, ...GRA, seg: 14 });
  m.cyl(0.09 * k, 0.23 * k, 0.26, { p: [0, 0, 0.27], r3: RZ, ...GOLD, seg: 22 });
  zring(m, 0.232 * k, 0.018, [0, 0, 0.14], GOLD, 22, 3);
  zring(m, 0.13 * k, 0.012, [0, 0, 0.36], CYAN, 16, 3);
  m.cyl(0.05 * k, 0.085 * k, L, { p: [0, 0, 0.38 + L / 2], r3: RZ, ...CER, seg: 14 });
  const n = Math.max(2, Math.round(L / 0.28));
  for (let i = 0; i < n; i++) {
    const z = 0.52 + (i * (L - 0.3)) / (n - 1);
    const r = (0.085 - (0.035 * (z - 0.38)) / L) * k;
    zring(m, r + 0.005, 0.014, [0, 0, z], i % 2 ? CYAN : GOLD, 14, 3);
  }
  const zt = 0.38 + L;
  m.cyl(0.056 * k, 0.062 * k, 0.12, { p: [0, 0, zt + 0.04], r3: RZ, ...GRA, seg: 12 });
  zring(m, 0.058 * k, 0.016, [0, 0, zt + 0.1], GOLD, 14, 3);
  m.cyl(0.03 * k, 0.03 * k, 0.012, { p: [0, 0, zt + 0.1], r3: RZ, ...LUM, seg: 10 });
  return zt + 0.14;
}

function lancerRig(tier, mat, spec) {
  const key = spec || tier;
  const T = spec ? 3 : tier;
  const twin = spec === 'a', rail = spec === 'b';
  const cx = twin ? 0.41 : rail ? 0.3 : 0.27; // trunnion cheek centre
  const PY = 0.3, PZ = 0.08;
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('lancer-base-' + T, (m) => {
        lanternPad(m);
        m.lathe([[0.7, 0.2], [0.72, 0.27], [0.64, 0.4], [0.54, 0.46], [0, 0.46]], { r3: R8, ...CER, seg: 8 });
        m.cyl(0.724, 0.73, 0.035, { p: [0, 0.255, 0], r3: R8, ...GOLD, seg: 8, open: true });
        for (let k = 0; k < 8; k += 2) {
          const a = (k * Math.PI) / 4;
          light(m, 0.24, 0.03, 0.02, polar(0.635, 0.335, a), [-0.55, a, 0]);
        }
        if (T >= 2) {
          // buttress fins on the diagonals, gold-edged
          for (let k = 0; k < 4; k++) {
            const a = Math.PI / 4 + k * HALF_PI;
            m.extrudeX([[0.5, 0.2], [0.86, 0.2], [0.85, 0.27], [0.62, 0.48], [0.5, 0.48]], 0.07, { r3: [0, a, 0], ...CER, bevel: 0.012 });
            strut(m, polar(0.86, 0.27, a), polar(0.62, 0.49, a), 0.014, { ...GOLD, seg: 5 });
          }
        }
      }),
      mat
    )
  );
  const yaw = new THREE.Group();
  yaw.position.y = 0.46;
  yaw.scale.setScalar(HEAD);
  root.add(yaw);
  yaw.add(
    mesh(
      cached('lancer-yaw-' + key, (m) => {
        m.cyl(0.52, 0.54, 0.06, { p: [0, 0.03, 0], ...GRA, seg: 24 });
        hring(m, 0.53, 0.012, [0, 0.062, 0], GOLD, 28, 3);
        // swept rear cowl with gold flank plates and Lumen vents
        const bw = twin ? 0.7 : 0.5;
        m.extrudeX([[-0.62, 0.05], [-0.06, 0.05], [-0.06, 0.36], [-0.28, 0.44], [-0.52, 0.4], [-0.64, 0.22]], bw, { ...CER, bevel: 0.03 });
        m.sym((sg) => m.extrudeX([[-0.56, 0.1], [-0.12, 0.1], [-0.12, 0.32], [-0.3, 0.38], [-0.5, 0.35], [-0.58, 0.22]], 0.012, { p: [sg * (bw / 2 + 0.004), 0, 0], ...GOLD, bevel: 0.004 }));
        for (const y of [0.12, 0.19]) light(m, bw * 0.62, 0.026, 0.02, [0, y, -0.652], null, LUM);
        light(m, 0.03, 0.02, 0.3, [0, 0.43, -0.32], [-0.08, 0, 0]);
        m.sym((sg) => m.box(0.024, 0.03, 0.32, { p: [sg * 0.045, 0.43, -0.32], r3: [-0.08, 0, 0], ...GOLD, bevel: 0 }));
        // trunnion cheeks
        m.sym((sg) => {
          // swept fins rising to the rear
          m.extrudeX([[-0.42, 0.05], [0.34, 0.05], [0.46, 0.14], [0.4, 0.3], [0.18, 0.44], [-0.14, 0.5], [-0.54, 0.6], [-0.6, 0.55], [-0.44, 0.32]], 0.12, { p: [sg * cx, 0, 0], ...CER, bevel: 0.025 });
          m.extrudeX([[-0.34, 0.13], [0.3, 0.13], [0.37, 0.18], [0.33, 0.29], [0.16, 0.38], [-0.14, 0.44], [-0.48, 0.53], [-0.38, 0.34]], 0.02, { p: [sg * (cx + 0.07), 0, 0], ...GOLD, bevel: 0.005 });
          light(m, 0.014, 0.026, 0.3, [sg * (cx + 0.082), 0.22, 0.08]);
          glowDot(m, 0.026, [sg * cx, 0.6, -0.57], LUM);
          m.cyl(0.09, 0.09, 0.05, { p: [sg * (cx + 0.075), PY, PZ], r3: RX, ...GRA, seg: 14 });
          m.cyl(0.05, 0.05, 0.02, { p: [sg * (cx + 0.105), PY, PZ], r3: RX, ...LENS, seg: 12 });
        });
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, PY, PZ);
  yaw.add(pitch);
  pitch.add(mesh(cached('lancer-axle-' + key, (m) => m.cyl(0.06, 0.06, cx * 2, { r3: RX, ...GRA, seg: 10 })), mat));
  const muzzles = [], recoil = [];
  if (!rail) {
    const L = T >= 2 ? 1.28 : 1.08;
    const k = twin ? 0.76 : 1;
    for (const x of twin ? [-0.19, 0.19] : [0]) {
      const g = new THREE.Group();
      g.position.x = x;
      pitch.add(g);
      g.add(mesh(cached('lancer-lance-' + key, (m) => lanceBarrel(m, L, k)), mat));
      muzzles.push(anchor(g, 0, 0, 0.38 + L + 0.14));
      recoil.push(g);
    }
  } else {
    const LR = 1.38;
    const g = new THREE.Group();
    pitch.add(g);
    g.add(
      mesh(
        cached('lancer-rail', (m) => {
          m.box(0.38, 0.3, 0.44, { p: [0, 0, 0.0], ...CER, bevel: 0.05 });
          m.sym((sg) => m.box(0.02, 0.2, 0.3, { p: [sg * 0.19, 0, 0.0], ...GOLD, bevel: 0.005 }));
          light(m, 0.24, 0.03, 0.02, [0, 0.06, -0.222], null, LUM);
          m.sym((sg) => {
            m.box(0.07, 0.15, LR, { p: [sg * 0.1, 0, 0.2 + LR / 2], ...GOLD, bevel: 0.015 });
            light(m, 0.012, 0.09, LR - 0.12, [sg * 0.062, 0, 0.22 + LR / 2]);
          });
          for (let i = 0; i < 4; i++) zring(m, 0.175, 0.026, [0, 0, 0.36 + i * 0.34], CER, 18, 5);
          m.cyl(0.034, 0.034, 0.3, { p: [0, 0, 0.42], r3: RZ, ...LUM, seg: 8 });
          m.cone(0.034, 0.08, { p: [0, 0, 0.61], r3: RZ, ...LUM, seg: 8 });
          zring(m, 0.19, 0.022, [0, 0, 0.2 + LR], GOLD, 20, 4);
        }),
        mat
      )
    );
    muzzles.push(anchor(g, 0, 0, 0.2 + LR + 0.06));
    recoil.push(g);
  }
  return { root, yaw, pitch, muzzles, recoil, topY: 1.25, recoilDist: rail ? 0.12 : twin ? 0.18 : 0.22 };
}

// =============================================================================
// HALO BATTERY (sam / B swarm)
// A gold halo ring held up on a swan neck, light-darts clamped around its rim and
// a glass targeting eye at its hub. The ring is fixed at a launch tilt. Mk I two
// darts, Mk II three, Twin Pods (A) four on a larger halo with a lighthouse sensor;
// Swarm (B) a full crown of eight micro-darts.
function dart(m, k) {
  m.cyl(0.04 * k, 0.04 * k, 0.28 * k, { p: [0, 0, -0.04 * k], r3: RZ, ...IVO, seg: 8, open: true });
  m.cone(0.04 * k, 0.15 * k, { p: [0, 0, 0.175 * k], r3: RZ, ...LENS, seg: 8 });
  zring(m, 0.042 * k, 0.009, [0, 0, 0.08 * k], GOLD, 8, 3);
  m.cyl(0.032 * k, 0.032 * k, 0.02, { p: [0, 0, -0.185 * k], r3: RZ, ...LUM, seg: 8 });
  for (let i = 0; i < 4; i++) {
    const f = Math.PI / 4 + i * HALF_PI;
    m.box(0.012, 0.07 * k, 0.11 * k, { p: [Math.cos(f) * 0.065 * k, Math.sin(f) * 0.065 * k, -0.13 * k], r3: [0, 0, f - HALF_PI], ...GOLD, bevel: 0 });
  }
}

function haloRig(tier, mat, spec) {
  const key = spec || tier;
  const T = spec ? 3 : tier;
  const big = spec === 'a', swarm = spec === 'b';
  const R = swarm || big ? 0.44 : T >= 2 ? 0.38 : 0.34; // halo radius
  const n = swarm ? 8 : big ? 4 : T >= 2 ? 3 : 2;
  const off = n === 3 ? HALF_PI : n === 4 ? Math.PI / 4 : 0;
  const dk = swarm ? 0.86 : 1.2; // dart scale
  const DR = R + (swarm ? 0.07 : 0.095); // dart axis radius
  const P = R + 0.2; // pivot height above the yaw deck
  const TILT = -0.55;
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('halo-base-' + key, (m) => {
        lanternPad(m);
        m.lathe([[0.44, 0.2], [0.43, 0.27], [0.3, 0.38], [0.21, 0.52], [0.2, 0.58], [0.24, 0.62], [0, 0.62]], { ...CER, seg: 18 });
        hring(m, 0.235, 0.016, [0, 0.6, 0], GOLD, 20, 3);
        hring(m, 0.37, 0.011, [0, 0.32, 0], CYAN, 22, 3);
        if (T >= 2) {
          // reserve darts racked on the rear diagonals
          m.sym((sg) => {
            const a = sg * (Math.PI * 0.75);
            const [x, , z] = polar(0.68, 0, a);
            m.box(0.12, 0.08, 0.36, { p: [x, 0.27, z], r3: [0, a + HALF_PI, 0], ...IVO, bevel: 0.02 });
            for (const dy of [-0.045, 0.045]) {
              const [dx, , dz] = polar(dy, 0, a + HALF_PI);
              m.cyl(0.03, 0.03, 0.26, { p: [x + dx, 0.34, z + dz], r3: [HALF_PI, a + HALF_PI, 0], order: 'YXZ', ...CER, seg: 8 });
            }
          });
        }
        if (big) {
          // sensor mast on the rear-left corner
          m.box(0.16, 0.14, 0.16, { p: [-0.62, 0.29, -0.62], r3: [0, Math.PI / 4, 0], ...CER, bevel: 0.02 });
          m.cyl(0.024, 0.034, 0.72, { p: [-0.62, 0.7, -0.62], ...GRA, seg: 8 });
          hring(m, 0.04, 0.01, [-0.62, 0.62, -0.62], GOLD, 10, 3);
        }
      }),
      mat
    )
  );
  let radar = null;
  if (big) {
    radar = new THREE.Group();
    radar.position.set(-0.62, 1.06, -0.62);
    root.add(radar);
    radar.add(mesh(cached('radar-0.85', (m) => radarHead(m, 0.85)), mat));
  }
  const yaw = new THREE.Group();
  yaw.position.y = 0.62;
  yaw.scale.setScalar(HEAD);
  root.add(yaw);
  yaw.add(
    mesh(
      cached('halo-yaw-' + key, (m) => {
        m.cyl(0.25, 0.27, 0.06, { p: [0, 0.03, 0], ...GRA, seg: 18 });
        hring(m, 0.26, 0.012, [0, 0.062, 0], GOLD, 20, 3);
        // swan neck up to the hub
        m.extrudeX([[-0.24, 0.05], [0.12, 0.05], [0.04, 0.16], [-0.06, P - 0.18], [-0.1, P - 0.02], [-0.24, P - 0.0], [-0.3, P - 0.14], [-0.26, 0.22]], 0.1, { ...CER, bevel: 0.03 });
        m.sym((sg) => m.extrudeX([[-0.2, 0.1], [0.04, 0.1], [-0.02, 0.17], [-0.1, P - 0.18], [-0.22, P - 0.12], [-0.22, 0.24]], 0.012, { p: [sg * 0.055, 0, 0], ...GOLD, bevel: 0.003 }));
        light(m, 0.03, P - 0.26, 0.02, [0, P / 2 - 0.02, -0.002 + 0.0], [0.28, 0, 0]);
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, P, 0);
  pitch.rotation.x = TILT;
  yaw.add(pitch);
  const launcher = new THREE.Group(); // rests at z = 0
  pitch.add(launcher);
  launcher.add(
    mesh(
      cached('halo-ring-' + key, (m) => {
        m.cyl(0.1, 0.125, 0.18, { p: [0, 0, -0.07], r3: RZ, ...GRA, seg: 16 });
        zring(m, 0.106, 0.018, [0, 0, 0.02], GOLD, 18, 4);
        m.sphere(0.088, { p: [0, 0, 0.02], s: [1, 1, 0.55], ...LENS, seg: 14, segV: 8 });
        // gold halo with a ceramic backing band and a lit inner seam
        zring(m, R, 0.034, [0, 0, 0], GOLD, 36, 5);
        zring(m, R + 0.002, 0.038, [0, 0, -0.048], CER, 32, 4);
        zring(m, R - 0.046, 0.012, [0, 0, 0.012], CYAN, 32, 3);
        const ns = n === 3 ? 3 : 4;
        for (let i = 0; i < ns; i++) {
          const b = off + ((i + 0.5) * TAU) / ns;
          m.box(R - 0.13, 0.03, 0.03, { p: [(Math.cos(b) * (R + 0.11)) / 2, (Math.sin(b) * (R + 0.11)) / 2, -0.03], r3: [0, 0, b], ...CER, bevel: 0 });
        }
        for (let i = 0; i < n; i++) {
          const a = off + (i * TAU) / n;
          const cr = (R + DR) / 2;
          m.box(0.07 * dk + 0.01, DR - R + 0.06, 0.16 * dk, { p: [Math.cos(a) * cr, Math.sin(a) * cr, -0.02], r3: [0, 0, a - HALF_PI], ...GRA, bevel: 0 });
          if (n < 8) glowDot(m, 0.022, [Math.cos(a + Math.PI / n) * R, Math.sin(a + Math.PI / n) * R, 0.035]);
        }
        if (swarm) zring(m, DR + 0.08, 0.018, [0, 0, -0.06], GOLD, 32, 3);
      }),
      mat
    )
  );
  const muzzles = [], missiles = [];
  for (let i = 0; i < n; i++) {
    const a = off + (i * TAU) / n;
    const x = Math.cos(a) * DR, y = Math.sin(a) * DR;
    const d = mesh(cached('halo-dart-' + dk, (m) => dart(m, dk)), mat, false);
    d.position.set(x, y, 0.06 * dk);
    launcher.add(d);
    missiles.push(d);
    muzzles.push(anchor(launcher, x, y, 0.06 * dk + 0.29 * dk));
  }
  return { root, yaw, pitch, muzzles, missiles, recoil: [launcher], radar, fixedPitch: TILT, topY: n === 2 ? 1.75 : 2.12, recoilDist: 0.06 };
}

// =============================================================================
// SUN MORTAR (howitzer / B cluster)
// A bell-mouthed porcelain mortar on heavy trunnion cheeks, a gold sunburst collar
// around its barrel and a glowing sun-shell in the bore. Twin Battery (A) carries
// two barrels through one great sun; Cluster (B) a fat bore of seven sub-tubes.
function sunburst(m, r0, n, z, len, disc = true) {
  if (disc) m.cyl(r0 + 0.03, r0 + 0.03, 0.05, { p: [0, 0, z - 0.03], r3: RZ, ...IVO, seg: 24 });
  zring(m, r0 + 0.03, 0.026, [0, 0, z], GOLD, 28, 3);
  zring(m, r0 + 0.075, 0.012, [0, 0, z + 0.012], LUM, 28, 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + HALF_PI, l = (i % 2 ? 0.6 : 1) * len;
    m.cone(0.07, l, { p: [Math.cos(a) * (r0 + 0.05 + l / 2), Math.sin(a) * (r0 + 0.05 + l / 2), z], r3: [0, 0, a - HALF_PI], s: [1, 1, 0.3], ...GOLD, seg: 4 });
  }
}
function sunBarrel(m, k, rays, cluster) {
  m.sphere(0.2 * k, { p: [0, 0, -0.04 * k], s: [1, 1, 1.15], ...CER, seg: 12, segV: 7 });
  const sc = (pts) => pts.map(([r, z]) => [r * k, z * k]);
  m.lathe(sc([[0.19, -0.02], [0.2, 0.3], [0.185, 0.52], [0.2, 0.6], [0.25, 0.7], [0.27, 0.78], [0.258, 0.82], [0.215, 0.83]]), { r3: RZ, ...CER, seg: 18 });
  m.lathe(sc([[0.215, 0.83], [0.18, 0.8], [0.16, 0.68], [0.001, 0.66]]), { r3: RZ, ...GRA, seg: 18 });
  zring(m, 0.2 * k, 0.02, [0, 0, 0.6 * k], GOLD, 16, 3);
  zring(m, 0.203 * k, 0.013, [0, 0, 0.2 * k], CYAN, 16, 3);
  zring(m, 0.272 * k, 0.018, [0, 0, 0.78 * k], GOLD, 18, 3);
  if (cluster) {
    // seven sub-tubes, each holding a Lumen bomblet
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * TAU, r = i === 6 ? 0 : 0.105 * k;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      m.cyl(0.045 * k, 0.045 * k, 0.16 * k, { p: [x, y, 0.74 * k], r3: RZ, ...GRA, seg: 8 });
      m.cyl(0.03 * k, 0.03 * k, 0.012, { p: [x, y, 0.82 * k + 0.002], r3: RZ, ...LUM, seg: 8 });
    }
  } else m.sphere(0.13 * k, { p: [0, 0, 0.66 * k], ...LUM, seg: 10, segV: 6 });
  if (rays) sunburst(m, 0.24 * k, rays, 0.42 * k, 0.3 * k);
  return 0.9 * k;
}

function sunMortarRig(tier, mat, spec) {
  const key = spec || tier;
  const T = spec ? 3 : tier;
  const twin = spec === 'a', cluster = spec === 'b';
  const cx = twin ? 0.53 : cluster ? 0.4 : 0.36; // trunnion cheek centre
  const PY = 0.4;
  const Rd = T >= 2 ? 0.68 : 0.74; // drum radius
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('mortar-base-' + T, (m) => {
        lanternPad(m);
        m.lathe([[Rd, 0.2], [Rd + 0.02, 0.27], [Rd - 0.06, 0.4], [Rd - 0.16, 0.45], [0, 0.45]], { ...CER, seg: 22 });
        m.cyl(Rd + 0.012, Rd + 0.018, 0.05, { p: [0, 0.3, 0], ...GRA, seg: 22, open: true });
        hring(m, Rd - 0.15, 0.016, [0, 0.448, 0], GOLD, 22, 3);
        for (let k = 0; k < 8; k++) light(m, 0.12, 0.024, 0.02, polar(Rd + 0.012, 0.3, (k * TAU) / 8 + Math.PI / 8), [0, (k * TAU) / 8 + Math.PI / 8, 0]);
        if (T >= 2) {
          // sun-shell lanterns on the rear corners
          m.sym((sg) => {
            const x = sg * 0.7, z = -0.7;
            m.cyl(0.07, 0.09, 0.18, { p: [x, 0.3, z], ...CER, seg: 12 });
            hring(m, 0.075, 0.012, [x, 0.4, z], GOLD, 14, 3);
            m.sphere(0.07, { p: [x, 0.47, z], ...LUM, seg: 10, segV: 6 });
            for (let i = 0; i < 4; i++) {
              const a = (i / 4) * TAU + Math.PI / 4;
              strut(m, [x + Math.sin(a) * 0.075, 0.4, z + Math.cos(a) * 0.075], [x + Math.sin(a) * 0.04, 0.56, z + Math.cos(a) * 0.04], 0.009, { ...GOLD, seg: 3, open: true });
            }
            m.cone(0.06, 0.1, { p: [x, 0.6, z], ...GOLD, seg: 12 });
          });
        }
      }),
      mat
    )
  );
  const yaw = new THREE.Group();
  yaw.position.y = 0.45;
  yaw.scale.setScalar(HEAD);
  root.add(yaw);
  yaw.add(
    mesh(
      cached('mortar-yaw-' + key, (m) => {
        m.cyl(0.56, 0.58, 0.06, { p: [0, 0.03, 0], ...GRA, seg: 20 });
        hring(m, 0.57, 0.012, [0, 0.062, 0], GOLD, 24, 3);
        m.sym((sg) => {
          m.extrudeX([[-0.34, 0.05], [0.3, 0.05], [0.26, 0.26], [0.14, PY + 0.12], [-0.14, PY + 0.12], [-0.3, 0.28]], 0.13, { p: [sg * cx, 0, 0], ...CER, bevel: 0.03 });
          m.extrudeX([[-0.26, 0.12], [0.22, 0.12], [0.19, 0.26], [0.1, PY + 0.05], [-0.1, PY + 0.05], [-0.22, 0.27]], 0.02, { p: [sg * (cx + 0.07), 0, 0], ...GOLD, bevel: 0.005 });
          m.cyl(0.12, 0.12, 0.05, { p: [sg * (cx + 0.08), PY, 0], r3: RX, ...GRA, seg: 16 });
          m.cyl(0.06, 0.06, 0.02, { p: [sg * (cx + 0.11), PY, 0], r3: RX, ...LUM, seg: 12 });
          light(m, 0.014, 0.024, 0.3, [sg * (cx + 0.083), 0.16, 0]);
        });
        // rear counterweight
        m.box(cx * 2 - 0.16, 0.22, 0.22, { p: [0, 0.17, -0.42], ...GRA, bevel: 0.04 });
        m.box(cx * 2 - 0.2, 0.02, 0.18, { p: [0, 0.285, -0.42], ...GOLD, bevel: 0.005 });
        light(m, cx * 1.2, 0.03, 0.02, [0, 0.18, -0.532]);
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, PY, 0);
  pitch.rotation.x = -0.6;
  yaw.add(pitch);
  pitch.add(
    mesh(
      cached('mortar-axle-' + key, (m) => {
        m.cyl(0.075, 0.075, cx * 2, { r3: RX, ...GRA, seg: 12 });
        if (twin) {
          // one great sun around both barrels
          sunburst(m, 0.46, 18, 0.36, 0.24, false);
          m.box(0.86, 0.06, 0.06, { p: [0, 0, 0.36], ...GOLD, bevel: 0 });
          m.box(0.06, 0.9, 0.06, { p: [0, 0, 0.36], ...GOLD, bevel: 0 });
          glowDot(m, 0.05, [0, 0, 0.4], LUM);
        }
      }),
      mat
    )
  );
  const muzzles = [], recoil = [];
  const k = twin ? 0.8 : cluster ? 1.14 : T >= 2 ? 1.06 : 0.96;
  const rays = twin ? 0 : cluster ? 14 : T >= 2 ? 14 : 10;
  for (const x of twin ? [-0.22, 0.22] : [0]) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    g.add(mesh(cached('mortar-barrel-' + key, (m) => sunBarrel(m, k, rays, cluster)), mat));
    muzzles.push(anchor(g, 0, 0, 0.9 * k));
    recoil.push(g);
  }
  return { root, yaw, pitch, muzzles, recoil, lob: true, topY: twin ? 1.95 : cluster ? 2.2 : T >= 2 ? 2.1 : 2.0, recoilDist: twin ? 0.18 : 0.22 };
}

// =============================================================================
// ARC PRISM (arc / B emp)
// A hexagonal porcelain obelisk with gold insulator collars; gold claw tines cradle
// a floating cyan crystal. Storm Emitter (A) adds a six-tine crown and three outrider
// lightning rods; EMP (B) sets the crystal in a flared dish inside spinning gimbals.
function prismRig(tier, mat, spec) {
  const key = spec || tier;
  const T = spec ? 3 : tier;
  const storm = spec === 'a', emp = spec === 'b';
  const H = emp ? 2.05 : storm ? 2.5 : T >= 2 ? 2.3 : 2.05; // crystal centre
  const cs = storm ? 1.25 : emp ? 0.9 : T >= 2 ? 1.1 : 1;
  const top = H - 0.44 * cs; // mast top
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('prism-' + key, (m) => {
        lanternPad(m);
        m.lathe([[0.62, 0.2], [0.64, 0.27], [0.52, 0.4], [0.36, 0.5], [0, 0.5]], { r3: R6, ...CER, seg: 6 });
        m.cyl(0.612, 0.62, 0.035, { p: [0, 0.31, 0], r3: R6, ...GOLD, seg: 6, open: true });
        for (let k = 0; k < 3; k++) {
          const a = (k * TAU) / 3;
          light(m, 0.26, 0.03, 0.02, polar(0.505, 0.36, a), [-0.75, a, 0]);
        }
        // cyan crystal shards growing out of the plinth between the lights
        const ns = T >= 2 ? 6 : 3;
        for (let k = 0; k < ns; k++) {
          const a = (k * TAU) / ns + Math.PI / 3 + (k % 2) * 0.35, h = 0.16 + (k % 3) * 0.06;
          m.add(facet(crystalGeo(0.045, h, 0.05)), { p: polar(0.44, 0.42, a), r3: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], c: AL.cyan, m: 0, ro: 0.1, e: 0.8, glass: 1 });
        }
        // tapering hex obelisk with gold insulator collars and cyan lines up three faces
        m.cyl(0.11, 0.19, top - 0.5, { p: [0, (top + 0.5) / 2, 0], r3: R6, ...CER, seg: 6 });
        const nIns = T + 1;
        for (let i = 0; i < nIns; i++) {
          const f = (i + 1) / (nIns + 1), y = 0.5 + f * (top - 0.5), r = 0.19 - f * 0.08;
          m.cyl(r + 0.055, r + 0.055, 0.04, { p: [0, y, 0], r3: R6, ...GOLD, seg: 6 });
          m.cyl(r + 0.03, r + 0.03, 0.025, { p: [0, y - 0.035, 0], r3: R6, ...GRA, seg: 6 });
        }
        for (let k = 0; k < 3; k++) {
          const a = (k * TAU) / 3 + Math.PI / 3;
          strut(m, polar(0.19 * 0.87 + 0.004, 0.52, a), polar(0.11 * 0.87 + 0.004, top - 0.04, a), 0.011, { ...CYAN, seg: 4 });
        }
        // cradle collar
        m.cyl(0.2, 0.13, 0.14, { p: [0, top + 0.02, 0], ...GRA, seg: 14 });
        hring(m, 0.2, 0.018, [0, top + 0.09, 0], GOLD, 18, 4);
        if (!emp) {
          const nt = storm ? 6 : T >= 2 ? 4 : 3;
          for (let i = 0; i < nt; i++) {
            const a = (i / nt) * TAU + Math.PI / nt;
            const tall = !storm || i % 2 === 0;
            const pts = [polar(0.16, top + 0.08, a), polar(0.36 * cs, H - 0.12 * cs, a), polar(0.3 * cs, H + 0.26 * cs, a), polar(0.2 * cs, H + (tall ? 0.5 : 0.36) * cs, a)];
            chain(m, pts, 0.032, GOLD, 0.016);
            m.sphere(0.042, { p: pts[1], ...CER, seg: 8, segV: 6 });
            glowDot(m, 0.036, pts[3]);
          }
          if (storm) {
            // outrider lightning rods on the pad
            for (let i = 0; i < 3; i++) {
              const a = (i / 3) * TAU + Math.PI / 3;
              const [x, , z] = polar(0.72, 0, a);
              m.cyl(0.07, 0.09, 0.12, { p: [x, 0.28, z], ...GRA, seg: 6 });
              m.cyl(0.035, 0.065, 0.5, { p: [x, 0.59, z], r3: R6, ...CER, seg: 6 });
              m.cyl(0.07, 0.07, 0.03, { p: [x, 0.62, z], r3: R6, ...GOLD, seg: 6 });
              m.add(facet(crystalGeo(0.05, 0.2, 0.06)), { p: [x, 0.9, z], c: AL.cyan, m: 0, ro: 0.1, e: 0.9, glass: 1 });
            }
          }
        } else {
          // flared emitter dish with three gimbal posts
          m.lathe([[0.12, top + 0.06], [0.3, top + 0.14], [0.48, top + 0.24], [0.5, top + 0.28], [0.46, top + 0.28], [0.28, top + 0.18], [0.001, top + 0.14]], { ...CER, seg: 24 });
          hring(m, 0.49, 0.018, [0, top + 0.28, 0], GOLD, 30, 4);
          hring(m, 0.36, 0.011, [0, top + 0.215, 0], CYAN, 26, 3);
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * TAU + Math.PI / 3;
            m.box(0.05, 0.18, 0.05, { p: polar(0.47, top + 0.36, a), ...GOLD, bevel: 0.01 });
          }
        }
      }),
      mat
    )
  );
  const orbMat = coreMat(0x9aeaff, 0x2cc0e8, 1.6);
  const orb = new THREE.Group();
  orb.position.y = H;
  root.add(orb);
  orb.add(glowMesh(sharedGeo('prism-crystal', () => crystalGeo(0.17, 0.46, 0.34)), orbMat, [0, 0, 0], [cs, cs, cs]));
  if (T >= 2 && !emp) {
    const sat = sharedGeo('prism-shard', () => crystalGeo(0.045, 0.13, 0.09));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      orb.add(glowMesh(sat, orbMat, polar(0.13 * cs, -0.2 * cs, a), null, [Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45]));
    }
  }
  const rig = { root, yaw: null, pitch: null, muzzles: [anchor(root, 0, H, 0)], recoil: [], orb, orbMat, topY: H + 0.55 * cs };
  if (emp) {
    orbMat.color.set(0xc8f4ff);
    const spinRings = new THREE.Group();
    spinRings.position.y = H;
    root.add(spinRings);
    spinRings.add(
      mesh(
        cached('prism-gimbals', (m) => {
          for (const [r, rx, rz] of [[0.46, 0, 0], [0.38, 0.95, 0], [0.31, 0, 0.95]]) {
            m.torus(r, 0.022, { r3: [HALF_PI + rx, 0, rz], ...GOLD, seg: 32, segT: 5 });
            m.torus(r - 0.03, 0.009, { r3: [HALF_PI + rx, 0, rz], ...CYAN, seg: 30, segT: 3 });
          }
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * TAU;
            m.box(0.05, 0.06, 0.09, { p: polar(0.46, 0, a), r3: [0, a, 0], ...CER, bevel: 0.01 });
          }
        }),
        mat,
        false
      )
    );
    rig.spinRings = spinRings;
  }
  return rig;
}

// =============================================================================
// SUNSPEAR (lance / B prism)
// Three swept porcelain blades rise and close into a spear point over a Lumen lens
// carousel; the beam leaves from the lens. Twin Lens (A) widens the cage around two
// great lenses; Prism Splitter (B) holds a tall prism with three refracting satellites.
function sunspearRig(tier, mat, spec) {
  const key = spec || tier;
  const T = spec ? 3 : tier;
  const twin = spec === 'a', split = spec === 'b';
  const H = twin ? 2.05 : split ? 2.1 : T >= 2 ? 1.95 : 1.75; // lens centre
  const cr = twin ? 0.5 : 0.37; // cage inner radius at the lens
  const tipY = H + (twin ? 1.0 : 0.92);
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('sunspear-' + key, (m) => {
        lanternPad(m);
        m.lathe([[0.6, 0.2], [0.61, 0.28], [0.5, 0.36], [0.4, 0.44], [0, 0.44]], { ...CER, seg: 24 });
        hring(m, 0.41, 0.016, [0, 0.44, 0], GOLD, 24);
        hring(m, 0.565, 0.011, [0, 0.32, 0], CYAN, 26);
        // spear shaft: a slender porcelain column with gold collars and Lumen veins
        const shR = (y) => 0.15 - ((y - 0.6) / (H - 1.0)) * 0.05;
        m.lathe([[0.17, 0.44], [0.15, 0.6], [0.1, H - 0.4], [0.001, H - 0.4]], { ...CER, seg: 12 });
        for (let k = 0; k < 3; k++) {
          const a = (k * TAU) / 3;
          strut(m, polar(0.152, 0.6, a), polar(0.102, H - 0.44, a), 0.012, { ...LUM, seg: 4, open: true });
        }
        for (let i = 0; i < T; i++) {
          const y = 0.78 + i * 0.3;
          hring(m, shR(y) + 0.012, 0.02, [0, y, 0], GOLD, 14);
        }
        // lens cup
        m.cyl(0.21, 0.09, 0.16, { p: [0, H - 0.32, 0], ...GOLD, seg: 16 });
        hring(m, 0.21, 0.018, [0, H - 0.24, 0], GOLD, 20);
        // three swept ribs closing into the spear point
        for (let k = 0; k < 3; k++) {
          const a = Math.PI + (k * TAU) / 3;
          const pts = [polar(0.52, 0.4, a), polar(cr + 0.07, 0.95, a), polar(cr + 0.1, H - 0.2, a), polar(cr + 0.07, H + 0.2, a), polar(0.22, H + 0.62, a), polar(0.07, tipY - 0.12, a)];
          chain(m, pts, 0.052, CER, 0.026);
          chain(m, [polar(cr + 0.12, 0.98, a), polar(cr + 0.145, H - 0.2, a), polar(cr + 0.11, H + 0.22, a), polar(0.25, H + 0.64, a)], 0.014, GOLD);
          strut(m, polar(cr + 0.025, 1.0, a), polar(cr + 0.05, H - 0.22, a), 0.013, { ...CYAN, seg: 4, open: true });
          m.cyl(0.08, 0.1, 0.1, { p: polar(0.52, 0.27, a), ...GOLD, seg: 10 });
          m.sphere(0.06, { p: pts[1], ...GOLD, seg: 8, segV: 6 });
        }
        // the sun belt: a gold corona at lens height, rayed outward
        const cR = cr + 0.085;
        hring(m, cR, 0.03, [0, H, 0], GOLD, 32, 4);
        hring(m, cR - 0.04, 0.011, [0, H, 0], LUM, 30);
        const nr = twin ? 16 : 12;
        for (let i = 0; i < nr; i++) {
          const a = (i / nr) * TAU + Math.PI / nr, l = i % 2 ? 0.1 : 0.17;
          m.cone(0.055, l, { p: polar(cR + 0.02 + l / 2, H, a), r3: [HALF_PI, a, 0], order: 'YXZ', s: [1, 1, 0.3], ...GOLD, seg: 4 });
        }
        // spear point
        hring(m, 0.085, 0.024, [0, tipY - 0.1, 0], GOLD, 14, 4);
        m.cone(0.055, 0.42, { p: [0, tipY + 0.13, 0], ...GOLD, seg: 8 });
        glowDot(m, 0.032, [0, tipY - 0.03, 0], LUM);
        if (T >= 2) {
          // focusing vanes on the plinth between the ribs
          for (let k = 0; k < 3; k++) {
            const a = (k * TAU) / 3;
            m.extrudeX([[0.42, 0.42], [0.62, 0.28], [0.66, 0.34], [0.46, 0.62], [0.4, 0.6]], 0.035, { r3: [0, a, 0], ...IVO, bevel: 0.008 });
            glowDot(m, 0.026, polar(0.45, 0.64, a), LUM);
          }
        }
      }),
      mat
    )
  );
  const orbMat = coreMat(0xffd59a, 0xd88a1c, 1.6);
  const orb = new THREE.Group(); // the lens carousel (the game turns it)
  orb.position.y = H;
  root.add(orb);
  if (twin) {
    orb.add(
      mesh(
        cached('sunspear-twin', (m) => {
          m.box(0.74, 0.05, 0.1, { ...GOLD, bevel: 0.015 });
          m.sym((sg) => hring(m, 0.15, 0.018, [sg * 0.26, 0, 0], GOLD, 18));
        }),
        mat,
        false
      )
    );
    const big = sharedGeo('sungem-0.13', () => gemGeo(0.13, 0.2));
    orb.add(glowMesh(big, orbMat, [-0.26, 0, 0]));
    orb.add(glowMesh(big, orbMat, [0.26, 0, 0]));
    orb.add(glowMesh(sharedGeo('sungem-0.07', () => gemGeo(0.07, 0.11)), orbMat, [0, 0.06, 0]));
  } else if (split) {
    orbMat.color.set(0xffe8c0);
    orb.add(
      mesh(
        cached('sunspear-refractor', (m) => {
          hring(m, 0.27, 0.016, [0, -0.06, 0], GOLD, 28, 4);
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * TAU + Math.PI / 3;
            m.box(0.27, 0.022, 0.03, { p: polar(0.135, -0.06, a), r3: [0, a + HALF_PI, 0], ...GOLD, bevel: 0 });
          }
        }),
        mat,
        false
      )
    );
    orb.add(glowMesh(sharedGeo('prism-0.15', () => new THREE.OctahedronGeometry(0.15, 0)), orbMat, [0, 0.04, 0], [1, 1.9, 1]));
    const sat = sharedGeo('prism-0.07', () => new THREE.OctahedronGeometry(0.07, 0));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      orb.add(glowMesh(sat, orbMat, polar(0.27, 0.02, a), [1, 1.8, 1], [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35]));
    }
  } else {
    orb.add(
      mesh(
        cached('sunspear-carousel-' + tier, (m) => {
          hring(m, 0.25, 0.015, [0, 0, 0], GOLD, 28, 4);
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * TAU + Math.PI / 3;
            m.box(0.25, 0.02, 0.026, { p: polar(0.125, 0, a), r3: [0, a + HALF_PI, 0], ...GOLD, bevel: 0 });
          }
        }),
        mat,
        false
      )
    );
    orb.add(glowMesh(sharedGeo('sungem-0.17', () => gemGeo(0.17, 0.24)), orbMat));
    const sr = T >= 2 ? 0.06 : 0.05;
    const sat = sharedGeo('sungem-' + sr, () => gemGeo(sr, sr * 1.5));
    for (let i = 0; i < 3; i++) orb.add(glowMesh(sat, orbMat, polar(0.25, 0, (i / 3) * TAU)));
  }
  return { root, yaw: null, pitch: null, muzzles: [anchor(root, 0, H, 0)], recoil: [], orb, orbMat, topY: tipY + 0.4 };
}

// =============================================================================
// BEACON (aura)
// A porcelain lighthouse: flared skirt, concave tapering tower banded in gold with
// cyan windows spiralling up it, a railed gallery and a gold-roofed lantern room. A
// faceted Fresnel lens burns inside (the `lamp` sits at its heart); bullseye panels
// circle it (`spinRings`). Lighthouse (A) stands taller with four panels; Stillfield
// (B) is lower and throws a broad spinning field halo around its tower.
function beaconRig(tier, mat, spec) {
  const key = spec || tier;
  const T = spec ? 3 : tier;
  const tall = spec === 'a', field = spec === 'b';
  const G = tall ? 2.45 : field ? 1.9 : T >= 2 ? 2.15 : 1.85; // gallery deck
  const LC = G + 0.32; // lamp centre
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('beacon-' + key, (m) => {
        lanternPad(m);
        const rb = 0.36, rt = 0.2, y0 = 0.5, y1 = G - 0.14;
        const rAt = (f) => rt + (rb - rt) * Math.pow(1 - f, 1.5);
        const prof = [[0.58, 0.2], [0.57, 0.28], [0.46, 0.36], [rb, y0]];
        for (let i = 1; i <= 6; i++) prof.push([rAt(i / 6), y0 + (i / 6) * (y1 - y0)]);
        prof.push([0.27, G - 0.1], [0.36, G - 0.04], [0.43, G], [0.001, G]);
        m.lathe(prof, { ...CER, seg: 18 });
        hring(m, 0.465, 0.014, [0, 0.36, 0], GOLD, 26, 3);
        for (const f of tall ? [0.02, 0.36, 0.68, 0.98] : [0.02, 0.5, 0.98]) {
          const y = y0 + f * (y1 - y0);
          hring(m, rAt(f) + 0.004, 0.016, [0, y, 0], GOLD, 22, 3);
        }
        // cyan windows spiralling up the tower
        const nw = tall ? 6 : T >= 2 ? 5 : 4;
        for (let i = 0; i < nw; i++) {
          const f = 0.12 + (i * 0.8) / nw, a = Math.PI + i * 2.2, r = rAt(f);
          light(m, 0.06, 0.11, 0.02, polar(r + 0.004, y0 + f * (y1 - y0), a), [0, a, 0]);
        }
        // door
        m.box(0.16, 0.2, 0.05, { p: [0, 0.4, 0.43], r3: [-0.6, 0, 0], ...GRA, bevel: 0.01 });
        // gallery deck, railing and posts
        m.cyl(0.45, 0.43, 0.05, { p: [0, G + 0.02, 0], ...IVO, seg: 22 });
        hring(m, 0.44, 0.014, [0, G + 0.17, 0], GOLD, 26);
        for (let k = 0; k < 8; k++) m.box(0.02, 0.15, 0.02, { p: polar(0.44, G + 0.1, (k * TAU) / 8), ...GOLD, bevel: 0 });
        // lantern room
        m.cyl(0.26, 0.27, 0.1, { p: [0, G + 0.09, 0], ...GRA, seg: 16 });
        for (let k = 0; k < 6; k++) {
          const a = (k * TAU) / 6 + Math.PI / 6;
          strut(m, polar(0.245, G + 0.13, a), polar(0.245, G + 0.55, a), 0.016, { ...GOLD, seg: 4, open: true });
        }
        hring(m, 0.255, 0.024, [0, G + 0.555, 0], GOLD, 20, 4);
        m.lathe([[0.31, G + 0.56], [0.29, G + 0.62], [0.2, G + 0.73], [0.09, G + 0.81], [0.001, G + 0.83]], { ...GOLD, seg: 16 });
        m.sphere(0.05, { p: [0, G + 0.86, 0], ...CER, seg: 10, segV: 6 });
        m.cone(0.026, 0.24, { p: [0, G + 1.0, 0], ...GOLD, seg: 6 });
        glowDot(m, 0.022, [0, G + 1.13, 0], LUM);
        if (T >= 2) {
          // field pickets on the pad diagonals
          for (let k = 0; k < 4; k++) {
            const a = Math.PI / 4 + k * HALF_PI;
            const [x, , z] = polar(0.75, 0, a);
            m.cyl(0.035, 0.05, 0.3, { p: [x, 0.36, z], ...CER, seg: 8 });
            hring(m, 0.042, 0.01, [x, 0.46, z], GOLD, 10, 3);
            m.add(facet(crystalGeo(0.04, 0.14, 0.05)), { p: [x, 0.55, z], ...LENS, e: 0.9 });
          }
        }
        if (field) {
          // bearing collar for the field halo
          const fy = G - 0.62;
          m.cyl(rAt((fy - y0) / (y1 - y0)) + 0.05, rAt((fy - y0) / (y1 - y0)) + 0.05, 0.1, { p: [0, fy, 0], ...GRA, seg: 18 });
        }
      }),
      mat
    )
  );
  const orbMat = coreMat(0xfff6e2, 0xe0b060, 1.6);
  const orb = new THREE.Group();
  orb.position.y = LC;
  root.add(orb);
  const ls = tall ? 1.3 : 1.18;
  orb.add(
    glowMesh(
      sharedGeo('beacon-lens', () => new THREE.LatheGeometry([[0, -0.2], [0.09, -0.185], [0.14, -0.12], [0.165, -0.04], [0.165, 0.04], [0.14, 0.12], [0.09, 0.185], [0, 0.2]].map(([r, y]) => new THREE.Vector2(r, y)), 8)),
      orbMat,
      [0, 0, 0],
      [ls, ls, ls]
    )
  );
  const spinRings = new THREE.Group();
  spinRings.position.y = LC;
  root.add(spinRings);
  spinRings.add(
    mesh(
      cached('beacon-optic-' + key, (m) => {
        const np = tall ? 4 : 2, pr = 0.35;
        hring(m, 0.3, 0.016, [0, -0.2, 0], GOLD, 26, 3);
        for (let i = 0; i < np; i++) {
          const a = (i / np) * TAU;
          strut(m, polar(0.3, -0.2, a), polar(pr, -0.1, a), 0.013, { ...GOLD, seg: 4, open: true });
          m.cyl(0.11, 0.11, 0.024, { p: polar(pr, 0, a), r3: [HALF_PI, a, 0], order: 'YXZ', ...GRA, seg: 14 });
          m.torus(0.112, 0.018, { p: polar(pr + 0.01, 0, a), r3: [0, a, 0], ...GOLD, seg: 16, segT: 3 });
          m.sphere(0.095, { p: polar(pr + 0.014, 0, a), r3: [0, a, 0], s: [1, 1, 0.38], ...LENS, seg: 12, segV: 6 });
        }
        if (field) {
          // Stillfield: a broad louvred halo of field vanes around the tower
          const dy = G - 0.62 - LC, rr = 0.82;
          hring(m, 0.32, 0.022, [0, dy, 0], GOLD, 20, 3);
          hring(m, rr, 0.016, [0, dy - 0.04, 0], CYAN, 40, 3);
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU + Math.PI / 8;
            m.box(0.14, 0.018, rr - 0.32, { p: polar((rr + 0.32) / 2, dy - 0.02, a), r3: [0.08, a, 0.4], order: 'YXZ', ...CER, bevel: 0 });
            m.box(0.03, 0.12, 0.03, { p: polar(rr, dy + 0.02, a), ...GOLD, bevel: 0 });
            glowDot(m, 0.026, polar(rr, dy + 0.1, a));
          }
        }
      }),
      mat,
      false
    )
  );
  const lamp = anchor(root, 0, LC, 0);
  return { root, yaw: null, pitch: null, muzzles: [anchor(root, 0, LC, 0)], recoil: [], orb, orbMat, spinRings, lamp, topY: G + 1.18 };
}

// =============================================================================
// SUPPORT STRUCTURES
// -----------------------------------------------------------------------------
/**
 * Lumen Reactor (2x2 tiles, within +-1.97). A raw gold Lumen crystal cluster grows
 * in a porcelain containment ring; gold gimbal rings (`spin`) turn around it; slim
 * lantern-topped porcelain vent spires stand on the rear corners (`smoke` at their
 * mouths). Each tier grows the ring, the cluster and the vents; tier 2 adds a second
 * gimbal and Lumen accumulators, tier 3 three porcelain arches over the core, a third
 * gimbal and orbiting shards.
 */
function lumenReactor(tier, mat) {
  const root = new THREE.Group();
  const R = 1.0 + 0.05 * (tier - 1); // containment ring
  const ry = 0.66; // ring centre
  const vents = [[-1.42, -1.42], [1.42, -1.42]];
  const vh = 1.35 + tier * 0.35; // vent height
  const cH = 0.75 + tier * 0.3; // crystal height
  root.add(
    mesh(
      cached('reactor-' + tier, (m) => {
        m.extrudeY(oct(1.94, 0.55), 0.1, { ...GRA, bevel: 0.025 });
        m.lathe([[1.76, 0.095], [1.81, 0.13], [1.8, 0.2], [1.72, 0.25], [0, 0.25]], { ...CER, seg: 24 });
        hring(m, 1.6, 0.018, [0, 0.255, 0], GOLD, 28);
        for (let k = 0; k < 4; k++) {
          const a = k * HALF_PI, b = a + Math.PI / 4;
          light(m, 0.42, 0.03, 0.02, polar(1.805, 0.165, a), [0, a, 0]);
          light(m, 0.4, 0.025, 0.02, polar(2.358, 0.055, b), [0, b, 0], CYAN, 1.8);
        }
        // containment: graphite cradle, porcelain ring, gold equator, lit ports
        m.cyl(R + 0.12, R + 0.26, 0.16, { p: [0, 0.32, 0], ...GRA, seg: 28, open: true });
        m.torus(R, 0.26, { p: [0, ry, 0], r3: FLAT, s: [1, 1, 1.32], ...CER, seg: 32, segT: 8 });
        hring(m, R + 0.262, 0.028, [0, ry, 0], GOLD, 32);
        hring(m, R - 0.262, 0.02, [0, ry, 0], GOLD, 28);
        // gold clamp bands wrapped round the ring, lit ports between them
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU + Math.PI / 6;
          m.torus(0.27, 0.03, { p: polar(R, ry, a), r3: [0, a + HALF_PI, 0], s: [1, 1.32, 1], ...GOLD, seg: 10, segT: 3 });
          light(m, 0.18, 0.035, 0.02, polar(R + 0.232, ry + 0.16, a + Math.PI / 6), [-0.55, a + Math.PI / 6, 0]);
        }
        // core cradle and the Lumen cluster
        m.cyl(0.46, 0.56, 0.14, { p: [0, 0.32, 0], ...GRA, seg: 18 });
        hring(m, 0.47, 0.016, [0, 0.39, 0], GOLD, 20);
        m.add(facet(crystalGeo(0.2, cH, 0.12)), { p: [0, 0.42, 0], ...AMBER });
        const nc = 4 + tier;
        for (let i = 0; i < nc; i++) {
          const a = (i / nc) * TAU + 0.4, r = 0.24 + (i % 2) * 0.08, h = cH * (0.45 + (i % 3) * 0.12);
          m.add(facet(crystalGeo(0.09 + (i % 2) * 0.03, h, 0.08)), { p: polar(r, 0.4, a), r3: [Math.cos(a) * 0.38, 0, -Math.sin(a) * 0.38], ...AMBER, e: 0.4 });
        }
        // vent spires and gold conduits from the ring
        vents.forEach(([x, z]) => {
          // a lantern-topped vent spire: tapering porcelain, a Lumen-lit band, a gold crown
          m.cyl(0.22, 0.26, 0.14, { p: [x, 0.3, z], ...GRA, seg: 12, open: true });
          m.lathe([[0.19, 0.36], [0.16, 0.6], [0.12, vh - 0.36], [0.15, vh - 0.28], [0.15, vh - 0.12], [0.17, vh], [0.11, vh], [0.1, vh - 0.06]], { p: [x, 0, z], ...CER, seg: 12 });
          hring(m, 0.13, 0.018, [x, vh - 0.36, z], GOLD, 12);
          m.cyl(0.152, 0.152, 0.1, { p: [x, vh - 0.2, z], ...LUM, e: 1.8, seg: 12, open: true });
          hring(m, 0.172, 0.02, [x, vh, z], GOLD, 14);
          for (let i = 0; i < 4; i++) m.cone(0.03, 0.12, { p: [x + Math.sin((i * TAU) / 4) * 0.16, vh + 0.06, z + Math.cos((i * TAU) / 4) * 0.16], ...GOLD, seg: 4 });
          m.cyl(0.1, 0.1, 0.02, { p: [x, vh - 0.05, z], ...GRA, seg: 10 });
          light(m, 0.04, 0.3, 0.02, [x, 1.0, z + Math.sign(z) * 0.148], [0, z > 0 ? 0 : Math.PI, 0]);
          const a = Math.atan2(x, z);
          strut(m, polar(R + 0.22, 0.42, a), [x * 0.88, 0.42, z * 0.88], 0.05, { ...GOLD, seg: 8, open: true });
          glowDot(m, 0.04, polar(R + 0.42, 0.48, a), CYAN);
        });
        // control lectern (front left)
        m.extrudeX([[-0.22, 0.25], [0.2, 0.25], [0.2, 0.45], [-0.12, 0.62], [-0.22, 0.62]], 0.5, { p: [-1.18, 0, 1.18], r3: [0, -Math.PI / 4, 0], ...IVO, bevel: 0.03 });
        light(m, 0.36, 0.14, 0.02, [-1.18 + 0.05, 0.54, 1.18 + 0.05], [0.9, -Math.PI / 4, 0]);
        if (tier >= 2) {
          // Lumen accumulators on the front right
          for (const [x, z] of [[1.25, 1.0], [1.0, 1.25]]) {
            m.cyl(0.12, 0.14, 0.12, { p: [x, 0.31, z], ...GRA, seg: 10 });
            m.cyl(0.1, 0.1, 0.34, { p: [x, 0.54, z], ...LUM, e: 1.6, seg: 10, open: true });
            hring(m, 0.105, 0.016, [x, 0.54, z], GOLD, 10);
            m.cone(0.11, 0.1, { p: [x, 0.76, z], ...GOLD, seg: 10 });
          }
        }
        if (tier >= 3) {
          // three porcelain arches over the core, a gold crown at their meeting
          for (let i = 0; i < 3; i++) m.torus(R * 0.98, 0.065, { p: [0, ry, 0], r3: [0, (i * Math.PI) / 3, 0], arc: Math.PI, ...CER, seg: 12, segT: 4 });
          hring(m, 0.16, 0.04, [0, ry + R * 0.98, 0], GOLD, 14, 4);
          m.cone(0.07, 0.4, { p: [0, ry + R * 0.98 + 0.22, 0], ...GOLD, seg: 8 });
          glowDot(m, 0.05, [0, ry + R * 0.98 + 0.03, 0], LUM);
        }
      }),
      mat
    )
  );
  const spin = new THREE.Group();
  root.add(spin);
  spin.add(
    mesh(
      cached('reactor-spin-' + tier, (m) => {
        const cy = 0.45 + cH * 0.45;
        const rings = [[0.56, 0.38, 0]];
        if (tier >= 2) rings.push([0.68, -0.32, 0.5]);
        if (tier >= 3) rings.push([0.46, 0.2, -0.9]);
        rings.forEach(([r, tx, tz], i) => {
          m.torus(r, 0.028, { p: [0, cy, 0], r3: [HALF_PI + tx, 0, tz], ...GOLD, seg: 30, segT: 3 });
          if (i === 0) m.torus(r - 0.038, 0.011, { p: [0, cy, 0], r3: [HALF_PI + tx, 0, tz], ...CYAN, seg: 28, segT: 3 });
          else m.sym((sg) => m.box(0.06, 0.06, 0.07, { p: [sg * r, cy, 0], r3: [0, 0, sg * tz], ...CER, bevel: 0 }));
        });
        if (tier >= 3) {
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * TAU;
            m.add(facet(crystalGeo(0.06, 0.18, 0.12)), { p: polar(0.78, cy + 0.15 * Math.sin(a * 2), a), ...AMBER, e: 0.8 });
          }
        }
      }),
      mat
    )
  );
  const smoke = vents.map(([x, z]) => new THREE.Vector3(x, vh + 0.08, z));
  const archTop = tier >= 3 ? ry + R * 0.98 + 0.45 : 0;
  return { root, spin, smoke, topY: Math.max(vh + 0.2, 0.42 + cH + 0.2, archTop) };
}

/**
 * Relay (1 tile). A slim porcelain pylon on a tripod with gold collars; a glass node
 * glows at its head in a gold claw cradle (`node`, where the grid conduits attach),
 * with a small tilted gimbal ring turning around it (`spin`).
 */
function relayPylon(tier, mat) {
  const root = new THREE.Group();
  const H = 1.9 + tier * 0.35; // node centre
  root.add(
    mesh(
      cached('relay-' + tier, (m) => {
        m.extrudeY(oct(0.62, 0.18), 0.07, { ...GRA, bevel: 0.015 });
        m.lathe([[0.5, 0.065], [0.52, 0.1], [0.49, 0.16], [0.42, 0.19], [0, 0.19]], { ...CER, seg: 22 });
        hring(m, 0.4, 0.012, [0, 0.19, 0], GOLD, 24, 3);
        for (let k = 0; k < 4; k++) light(m, 0.16, 0.022, 0.02, polar(0.515, 0.125, k * HALF_PI + Math.PI / 4), [0, k * HALF_PI + Math.PI / 4, 0]);
        // tripod legs
        for (let k = 0; k < 3; k++) {
          const a = (k * TAU) / 3 + Math.PI;
          strut(m, polar(0.4, 0.18, a), polar(0.085, 0.95 + tier * 0.1, a), 0.035, { r2: 0.022, ...CER, seg: 6 });
          m.cyl(0.055, 0.065, 0.06, { p: polar(0.4, 0.21, a), ...GOLD, seg: 8 });
          strut(m, polar(0.37, 0.3, a), polar(0.17, 0.76, a), 0.009, { ...CYAN, seg: 4 });
        }
        // mast with gold collars
        m.cyl(0.05, 0.095, H - 0.42, { p: [0, 0.19 + (H - 0.42) / 2, 0], ...CER, seg: 10 });
        for (let i = 0; i <= tier; i++) {
          const y = 0.95 + i * 0.4;
          m.cyl(0.095 - i * 0.01, 0.1 - i * 0.01, 0.05, { p: [0, y, 0], ...GOLD, seg: 10 });
        }
        light(m, 0.02, 0.36, 0.02, [0, H - 0.7, 0.062], [-0.03, 0, 0]);
        // head: gold cup and claw prongs round the node lens
        m.cyl(0.13, 0.055, 0.12, { p: [0, H - 0.2, 0], ...GOLD, seg: 12 });
        for (let k = 0; k < 3; k++) {
          const a = (k * TAU) / 3;
          chain(m, [polar(0.1, H - 0.15, a), polar(0.15, H - 0.02, a), polar(0.1, H + 0.1, a)], 0.018, GOLD, 0.01);
        }
        m.sphere(0.1, { p: [0, H, 0], ...LENS, e: 1.2, seg: 14, segV: 10 });
      }),
      mat
    )
  );
  const spin = new THREE.Group();
  spin.position.y = H;
  root.add(spin);
  spin.add(
    mesh(
      cached('relay-spin', (m) => {
        m.torus(0.2, 0.013, { r3: [HALF_PI + 0.35, 0, 0], ...GOLD, seg: 26, segT: 4 });
        m.torus(0.2, 0.006, { r3: [HALF_PI + 0.35, 0, 0], ...CYAN, seg: 26, segT: 3, p: [0, 0.012, 0] });
        m.sym((sg) => m.box(0.035, 0.035, 0.05, { p: [sg * 0.2, 0, 0], ...CER, bevel: 0 }));
      }),
      mat,
      false
    )
  );
  const node = anchor(root, 0, H, 0);
  return { root, spin, node, topY: H + 0.25 };
}

/**
 * Lumen Well (1 tile, income). Gold Lumen breaks through the ground around a porcelain
 * well-head; three arched porcelain legs carry the drive housing over it. `drill`
 * (an auger with gold flights) turns about Y; the game sets drill.position.y to
 * 0.2 + bob, so the drill's local origin is the pad top. Tier 2 adds a Lumen
 * refinery tank, tier 3 a second tank and a taller derrick.
 */
function lumenWell(tier, mat) {
  const root = new THREE.Group();
  const Hd = 1.5 + tier * 0.25; // drive housing centre
  root.add(
    mesh(
      cached('well-' + tier, (m) => {
        m.extrudeY(oct(0.95, 0.27), 0.08, { ...GRA, bevel: 0.02 });
        for (let k = 0; k < 4; k++) light(m, 0.24, 0.02, 0.02, polar(1.158, 0.045, k * HALF_PI + Math.PI / 4), [0, k * HALF_PI + Math.PI / 4, 0], CYAN, 1.8);
        // the deposit breaking through the ground
        const shards = [[0.62, 0.3, 0.3, 0.6], [0.7, 0.05, 0.22, 0.5], [0.5, 2.3, 0.26, 0.55], [0.72, 2.7, 0.18, 0.4], [0.6, 4.1, 0.24, 0.5], [0.45, 3.5, 0.16, 0.34]];
        for (const [r, a, h, w] of shards) m.add(facet(crystalGeo(0.07 * (w / 0.5), h, 0.06)), { p: polar(r, 0.05, a), r3: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], ...AMBER, e: 0.6 });
        // porcelain well-head over the bore, Lumen glowing below
        m.lathe([[0.44, 0.07], [0.46, 0.14], [0.42, 0.21], [0.32, 0.23], [0.23, 0.21], [0.2, 0.12]], { ...CER, seg: 22 });
        hring(m, 0.44, 0.016, [0, 0.16, 0], GOLD, 26, 3);
        m.cyl(0.21, 0.21, 0.02, { p: [0, 0.12, 0], ...LUM, seg: 16 });
        // three arched legs to the drive housing
        for (let k = 0; k < 3; k++) {
          const a = (k * TAU) / 3 + Math.PI / 6;
          const pts = [polar(0.74, 0.08, a), polar(0.68, 0.55, a), polar(0.44, Hd * 0.62, a), polar(0.2, Hd - 0.12, a)];
          chain(m, pts, 0.05, CER, 0.032);
          m.cyl(0.075, 0.09, 0.08, { p: polar(0.74, 0.11, a), ...GOLD, seg: 10 });
          m.sphere(0.05, { p: pts[1], ...GOLD, seg: 8, segV: 6 });
          m.sphere(0.042, { p: pts[2], ...GOLD, seg: 8, segV: 6 });
          strut(m, polar(0.715, 0.6, a), polar(0.48, Hd * 0.6, a), 0.011, { ...CYAN, seg: 4 });
        }
        // drive housing
        m.cyl(0.21, 0.23, 0.3, { p: [0, Hd, 0], ...CER, seg: 18 });
        hring(m, 0.225, 0.018, [0, Hd - 0.14, 0], GOLD, 22, 3);
        hring(m, 0.215, 0.018, [0, Hd + 0.14, 0], GOLD, 22, 3);
        m.cyl(0.233, 0.233, 0.05, { p: [0, Hd, 0], ...CYAN, e: 1.8, seg: 18, open: true });
        m.lathe([[0.22, Hd + 0.15], [0.16, Hd + 0.25], [0.06, Hd + 0.3], [0.001, Hd + 0.31]], { ...GOLD, seg: 18 });
        m.cyl(0.02, 0.025, 0.2, { p: [0, Hd + 0.4, 0], ...GRA, seg: 6 });
        glowDot(m, 0.035, [0, Hd + 0.52, 0], LUM);
        if (tier >= 2) {
          const tanks = tier >= 3 ? [[-0.56, 0.56], [0.66, -0.05]] : [[-0.56, 0.56]];
          for (const [x, z] of tanks) {
            m.cyl(0.18, 0.2, 0.08, { p: [x, 0.12, z], ...GRA, seg: 14 });
            m.cyl(0.14, 0.14, 0.42, { p: [x, 0.37, z], ...AMBER, e: 0.9, seg: 14 });
            for (const y of [0.18, 0.58]) hring(m, 0.15, 0.022, [x, y, z], GOLD, 16, 4);
            for (let i = 0; i < 3; i++) {
              const a = (i / 3) * TAU;
              m.box(0.025, 0.42, 0.025, { p: [x + Math.sin(a) * 0.155, 0.38, z + Math.cos(a) * 0.155], ...GOLD, bevel: 0 });
            }
            m.lathe([[0.16, 0.6], [0.12, 0.66], [0.04, 0.7], [0.001, 0.7]], { p: [x, 0, z], ...CER, seg: 14 });
            strut(m, [x, 0.66, z], [x * 0.3, 0.3, z * 0.3], 0.025, { ...GOLD, seg: 6 });
          }
        }
      }),
      mat
    )
  );
  const drill = new THREE.Group();
  drill.position.set(0, 0.2, 0);
  root.add(drill);
  drill.add(
    mesh(
      cached('well-drill-' + tier, (m) => {
        const top = Hd - 0.35;
        m.cyl(0.045, 0.045, top + 0.1, { p: [0, (top - 0.1) / 2, 0], ...GRA, seg: 8 });
        m.cone(0.08, 0.16, { p: [0, -0.12, 0], r3: [Math.PI, 0, 0], ...GOLD, seg: 8 });
        const nf = Math.floor((top - 0.15) / 0.075);
        for (let i = 0; i < nf; i++) {
          const a = i * 0.7;
          m.box(0.2, 0.02, 0.045, { p: [Math.sin(a) * 0.05, 0.02 + i * 0.075, Math.cos(a) * 0.05], r3: [0.35, a + HALF_PI, 0], order: 'YXZ', ...GOLD, bevel: 0 });
        }
        m.cyl(0.085, 0.085, 0.1, { p: [0, top - 0.1, 0], ...CER, seg: 12 });
        hring(m, 0.088, 0.012, [0, top - 0.1, 0], CYAN, 14, 3);
      }),
      mat
    )
  );
  return { root, drill, topY: Hd + 0.6 };
}

/**
 * The Lantern Spire (3x3 tiles, within +-2.9): the Lantern Corps headquarters. Two
 * porcelain terraces over a graphite octagon, four corner lantern turrets tied in by
 * flying buttresses, and a tall concave spire opened at mid-height into a ribbed cage
 * around the Lumen heart (`orb` / `orbMat`). Above: a railed gallery, a gold-roofed
 * lantern room with a great glass lens (`lamp` at its centre) and a needle finial.
 * `spin` holds the heart's gimbal rings and the lantern's bullseye panels.
 */
function lanternSpire(tier, mat) {
  const T = tier || 1;
  const root = new THREE.Group();
  const hy = 2.75 + T * 0.1; // heart centre
  const H = 6.4 + T * 0.5; // lamp centre
  const cageB = hy - 0.86, cageT = hy + 0.86; // open heart cage
  const corners = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
  const tH = 1.35 + T * 0.25; // corner turret height
  root.add(
    mesh(
      cached('spire-' + T, (m) => {
        // footing and two octagonal porcelain terraces
        m.extrudeY(oct(2.86, 0.85), 0.12, { ...GRA, bevel: 0.03 });
        m.lathe([[2.62, 0.11], [2.66, 0.16], [2.62, 0.3], [2.5, 0.36], [2.04, 0.36], [2.02, 0.42], [1.98, 0.62], [1.88, 0.68], [0.001, 0.68]], { r3: R8, ...CER, seg: 8 });
        m.cyl(2.67, 2.68, 0.04, { p: [0, 0.2, 0], r3: R8, ...GOLD, seg: 8, open: true });
        m.cyl(2.02, 2.03, 0.04, { p: [0, 0.45, 0], r3: R8, ...GOLD, seg: 8, open: true });
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          light(m, 0.9, 0.035, 0.02, polar(2.48 + 0.02, 0.27, a), [-0.4, a, 0]);
          light(m, 0.6, 0.03, 0.02, polar(1.86, 0.53, a), [-0.2, a, 0]);
        }
        // corner lights on the footing chamfers
        for (let k = 0; k < 4; k++) {
          const b = Math.PI / 4 + k * HALF_PI;
          light(m, 0.8, 0.035, 0.02, polar(3.447, 0.06, b), [0, b, 0], CYAN, 1.8);
        }
        // the spire: lower drum
        m.lathe([[1.5, 0.66], [1.46, 0.86], [1.24, 1.22], [1.06, 1.6], [0.98, cageB - 0.2], [1.03, cageB - 0.08], [1.06, cageB], [0.001, cageB]], { ...CER, seg: 24 });
        hring(m, 1.05, 0.032, [0, cageB - 0.06, 0], GOLD, 30);
        hring(m, 1.25, 0.026, [0, 1.2, 0], GOLD, 30);
        hring(m, 1.47, 0.02, [0, 0.86, 0], CYAN, 32);
        // a Lumen pool glowing in the cage floor
        m.cyl(0.9, 0.9, 0.02, { p: [0, cageB + 0.005, 0], ...LUM, e: 1.4, seg: 24 });
        // entrance porch: an ivory portico, a graphite door under a gold arch and a Lumen fanlight
        m.extrudeX([[1.0, 0.66], [1.66, 0.66], [1.66, 1.2], [1.56, 1.3], [1.0, 1.46]], 0.8, { ...IVO, bevel: 0.03 });
        m.box(0.36, 0.44, 0.04, { p: [0, 0.9, 1.7], ...GRA, bevel: 0 });
        m.cyl(0.18, 0.18, 0.02, { p: [0, 1.12, 1.694], r3: RZ, ...LUM, e: 1.8, seg: 16 });
        m.sym((sg) => m.box(0.05, 0.46, 0.05, { p: [sg * 0.205, 0.89, 1.715], ...GOLD, bevel: 0 }));
        m.torus(0.205, 0.025, { p: [0, 1.12, 1.715], arc: Math.PI, ...GOLD, seg: 12, segT: 3 });
        light(m, 0.5, 0.025, 0.02, [0, 1.27, 1.665], [0, 0, 0]);
        // heart cage ribs
        const nr = 8;
        for (let i = 0; i < nr; i++) {
          const a = (i / nr) * TAU + Math.PI / nr;
          chain(m, [polar(0.98, cageB, a), polar(1.12, hy - 0.3, a), polar(1.06, hy + 0.35, a), polar(0.8, cageT, a)], 0.065, CER, 0.05);
          glowDot(m, 0.045, polar(1.15, hy, a), LUM);
        }
        hring(m, 0.82, 0.035, [0, cageT, 0], GOLD, 28);
        // upper shaft
        const r0 = 0.82, r1 = 0.42, u0 = cageT, u1 = H - 0.95;
        const rAt = (f) => r1 + (r0 - r1) * Math.pow(1 - f, 1.4);
        const prof = [[0.001, u0 - 0.02], [r0, u0]];
        for (let i = 1; i <= 7; i++) prof.push([rAt(i / 7), u0 + (i / 7) * (u1 - u0)]);
        prof.push([0.5, H - 0.88], [0.62, H - 0.82], [0.7, H - 0.8], [0.001, H - 0.8]);
        m.lathe(prof, { ...CER, seg: 22 });
        for (const f of [0.22, 0.5, 0.78]) hring(m, rAt(f) + 0.006, 0.026, [0, u0 + f * (u1 - u0), 0], GOLD, 24);
        // cyan light lines up four faces of the shaft
        for (let k = 0; k < 4; k++) {
          const a = k * HALF_PI + Math.PI / 4;
          const pts = [];
          for (let i = 0; i <= 4; i++) {
            const f = 0.04 + i * 0.22;
            pts.push(polar(rAt(f) + 0.008, u0 + f * (u1 - u0), a));
          }
          chain(m, pts, 0.016, { ...CYAN, seg: 4 });
        }
        // gallery
        m.cyl(0.74, 0.7, 0.06, { p: [0, H - 0.79, 0], ...IVO, seg: 26 });
        hring(m, 0.72, 0.018, [0, H - 0.56, 0], GOLD, 32, 3);
        for (let k = 0; k < 12; k++) m.box(0.026, 0.22, 0.026, { p: polar(0.72, H - 0.66, (k * TAU) / 12), ...GOLD, bevel: 0 });
        // lantern room
        m.cyl(0.47, 0.49, 0.16, { p: [0, H - 0.68, 0], ...GRA, seg: 22 });
        for (let k = 0; k < 8; k++) {
          const a = (k * TAU) / 8 + Math.PI / 8;
          strut(m, polar(0.44, H - 0.6, a), polar(0.44, H + 0.42, a), 0.026, { ...GOLD, seg: 5, open: true });
        }
        hring(m, 0.45, 0.035, [0, H + 0.43, 0], GOLD, 26, 4);
        m.lathe([[0.55, H + 0.44], [0.52, H + 0.55], [0.38, H + 0.72], [0.18, H + 0.84], [0.001, H + 0.87]], { ...GOLD, seg: 22 });
        m.sphere(0.09, { p: [0, H + 0.92, 0], ...CER, seg: 12, segV: 8 });
        m.cone(0.05, 0.7, { p: [0, H + 1.3, 0], ...GOLD, seg: 8 });
        glowDot(m, 0.04, [0, H + 1.68, 0], LUM);
        // the great lens
        m.add(facet(new THREE.LatheGeometry([[0, -0.46], [0.2, -0.43], [0.31, -0.28], [0.35, -0.09], [0.35, 0.09], [0.31, 0.28], [0.2, 0.43], [0, 0.46]].map(([r, y]) => new THREE.Vector2(r, y)), 10)), { p: [0, H, 0], c: 0xfff0c0, m: 0, ro: 0.1, e: 1.6, glass: 1 });
        // corner lantern turrets and flying buttresses
        for (const [sx, sz] of corners) {
          const x = sx * 2.0, z = sz * 2.0;
          m.lathe([[0.3, 0.36], [0.28, 0.44], [0.2, 0.56], [0.15, tH - 0.3], [0.19, tH - 0.22], [0.2, tH - 0.18], [0.001, tH - 0.18]], { p: [x, 0, z], ...CER, seg: 10 });
          hring(m, 0.2, 0.018, [x, tH - 0.2, z], GOLD, 12);
          for (let k = 0; k < 4; k++) {
            const a = (k * TAU) / 4 + Math.PI / 4;
            strut(m, [x + Math.sin(a) * 0.15, tH - 0.18, z + Math.cos(a) * 0.15], [x + Math.sin(a) * 0.15, tH + 0.1, z + Math.cos(a) * 0.15], 0.014, { ...GOLD, seg: 4, open: true });
          }
          m.sphere(0.1, { p: [x, tH - 0.04, z], c: AL.lens, m: 0, ro: 0.1, e: 1.2, glass: 1, seg: 10, segV: 6 });
          m.lathe([[0.21, tH + 0.1], [0.16, tH + 0.2], [0.06, tH + 0.28], [0.001, tH + 0.3]], { p: [x, 0, z], ...GOLD, seg: 10 });
          m.cone(0.02, 0.2, { p: [x, tH + 0.4, z], ...GOLD, seg: 6 });
          // flying buttress from the turret to the drum
          const a = Math.atan2(sx, sz);
          chain(m, [[x * 0.93, tH - 0.45, z * 0.93], polar(1.75, tH * 0.78 + 0.35, a), polar(1.2, cageB - 0.25, a)], 0.07, IVO, 0.055);
          strut(m, [x * 0.91, tH - 0.4, z * 0.91], polar(1.22, cageB - 0.2, a), 0.012, { ...CYAN, seg: 4 });
          if (T >= 2) {
            // Lumen braziers between the turrets
            const [bx, , bz] = polar(2.1, 0, a + Math.PI / 4);
            m.cyl(0.12, 0.16, 0.12, { p: [bx, 0.42, bz], ...GRA, seg: 10 });
            m.add(facet(crystalGeo(0.08, 0.32, 0.06)), { p: [bx, 0.52, bz], ...AMBER, e: 0.8 });
          }
        }
        if (T >= 3) {
          // a second gold band and an upper crown of spikes under the gallery
          for (let k = 0; k < 8; k++) {
            const a = (k * TAU) / 8;
            strut(m, polar(0.5, H - 1.2, a), polar(0.74, H - 0.8, a), 0.03, { r2: 0.02, ...GOLD, seg: 5 });
          }
        }
      }),
      mat
    )
  );
  const orbMat = coreMat(0xffe7b0, 0xffb02e, 2.4);
  const orb = new THREE.Group();
  orb.position.y = hy;
  root.add(orb);
  orb.add(glowMesh(sharedGeo('spire-heart', () => crystalGeo(0.46, 0.8, 0.62)), orbMat));
  const shard = sharedGeo('spire-shard', () => crystalGeo(0.1, 0.3, 0.2));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + Math.PI / 5;
    orb.add(glowMesh(shard, orbMat, polar(0.44, -0.38, a), null, [Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55]));
  }
  const spin = new THREE.Group();
  root.add(spin);
  spin.add(
    mesh(
      cached('spire-spin-' + T, (m) => {
        for (const [r, tx, tz] of [[0.86, 0.35, 0], [0.74, -0.3, 0.55]]) {
          m.torus(r, 0.034, { p: [0, hy, 0], r3: [HALF_PI + tx, 0, tz], ...GOLD, seg: 36, segT: 4 });
          m.torus(r - 0.045, 0.012, { p: [0, hy, 0], r3: [HALF_PI + tx, 0, tz], ...CYAN, seg: 30, segT: 3 });
        }
        // the lantern's bullseye panels
        const np = 4, pr = 0.58;
        hring(m, 0.52, 0.02, [0, H - 0.5, 0], GOLD, 30, 3);
        for (let i = 0; i < np; i++) {
          const a = (i / np) * TAU;
          strut(m, polar(0.52, H - 0.5, a), polar(pr, H - 0.24, a), 0.02, { ...GOLD, seg: 4 });
          m.cyl(0.2, 0.2, 0.04, { p: polar(pr, H, a), r3: [HALF_PI, a, 0], order: 'YXZ', ...GRA, seg: 18 });
          m.torus(0.2, 0.03, { p: polar(pr + 0.02, H, a), r3: [0, a, 0], ...GOLD, seg: 16, segT: 3 });
          m.sphere(0.17, { p: polar(pr + 0.03, H, a), r3: [0, a, 0], s: [1, 1, 0.36], ...LENS, seg: 12, segV: 6 });
        }
      }),
      mat,
      false
    )
  );
  const lamp = anchor(root, 0, H, 0);
  return { root, orb, orbMat, spin, lamp, topY: H + 1.75 };
}

// =============================================================================
Object.assign(TOWER_BUILDERS, {
  spark: (tier, mat) => sparkRig(tier, mat, tier >= 3 ? 'a' : undefined),
  lancer: (tier, mat) => lancerRig(tier, mat, tier >= 3 ? 'a' : undefined),
  halo: (tier, mat) => haloRig(tier, mat, tier >= 3 ? 'a' : undefined),
  sunmortar: (tier, mat) => sunMortarRig(tier, mat, tier >= 3 ? 'a' : undefined),
  prism: (tier, mat) => prismRig(tier, mat, tier >= 3 ? 'a' : undefined),
  sunspear: (tier, mat) => sunspearRig(tier, mat, tier >= 3 ? 'a' : undefined),
  beacon: (tier, mat) => beaconRig(tier, mat, tier >= 3 ? 'a' : undefined),
});
Object.assign(VARIANT_B, {
  spark: (mat) => sparkRig(3, mat, 'b'),
  lancer: (mat) => lancerRig(3, mat, 'b'),
  halo: (mat) => haloRig(3, mat, 'b'),
  sunmortar: (mat) => sunMortarRig(3, mat, 'b'),
  prism: (mat) => prismRig(3, mat, 'b'),
  sunspear: (mat) => sunspearRig(3, mat, 'b'),
  beacon: (mat) => beaconRig(3, mat, 'b'),
});
Object.assign(STRUCTURE_BUILDERS, {
  lumenreactor: lumenReactor,
  relay: relayPylon,
  lumenwell: lumenWell,
  lanternspire: lanternSpire,
});
