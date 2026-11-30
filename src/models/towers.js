// Player defence towers. Each builder returns an articulated rig:
// { root, yaw, pitch, recoil[], muzzles[], spin, glow[], topY, parts }
// Forward is +Z. All meshes of one tower share a single material instance
// (so the construction / hit-flash effects apply to the whole structure).
import * as THREE from 'three';
import { Mesher, PAL } from '../core/modeling.js';
import { createModelMaterial } from '../core/materials.js';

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
function mesh(geo, mat, cast = true) {
  const o = new THREE.Mesh(geo, mat);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
}

const oct = (s, c) => [[-s + c, -s], [s - c, -s], [s, -s + c], [s, s - c], [s - c, s], [-s + c, s], [-s, s - c], [-s, -s + c]];

/** Shared foundation slab with hazard trim and corner bolts. */
function foundation(m, size = 1.86, h = 0.2, color = PAL.concrete) {
  const s = size / 2;
  m.extrudeY(oct(s, s * 0.28), h, { c: color, m: 0.02, ro: 0.88, bevel: 0.035 });
  m.extrudeY(oct(s * 0.86, s * 0.24), 0.05, { p: [0, h, 0], c: PAL.concreteDark, m: 0.05, ro: 0.8, bevel: 0.015 });
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    m.cyl(0.05, 0.06, 0.06, { p: [x * s * 0.62, h + 0.03, z * s * 0.62], c: PAL.darkSteel, m: 0.9, ro: 0.4, seg: 6 });
  }
  m.hazardStrip(size * 0.42, 0.06, 0.02, { p: [0, h * 0.5, s + 0.01], axis: 'x' });
  m.hazardStrip(size * 0.42, 0.06, 0.02, { p: [0, h * 0.5, -s - 0.01], axis: 'x' });
}

function sandbagRing(m, r, n, y = 0.2) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (Math.abs(Math.sin(a * 0.5)) < 0.12) continue; // gap at front
    for (let l = 0; l < 2; l++) {
      const aa = a + (l ? Math.PI / n : 0);
      m.box(0.34, 0.15, 0.2, { p: [Math.sin(aa) * r, y + 0.07 + l * 0.14, Math.cos(aa) * r], r3: [0, aa, 0], c: l ? 0x7d6d4e : 0x8b7a58, m: 0, ro: 1, bevel: 0.065 });
    }
  }
}

// ---------------------------------------------------------------------------
export function buildVulcan(tier, mat) {
  const root = new THREE.Group();
  const base = mesh(
    cached('vulcan-base-' + tier, (m) => {
      foundation(m);
      sandbagRing(m, 0.82, 12, 0.22);
      m.cyl(0.42, 0.5, 0.35, { p: [0, 0.42, 0], c: PAL.gunmetal, m: 0.7, ro: 0.45, seg: 12 });
      m.torus(0.42, 0.04, { p: [0, 0.6, 0], r3: [Math.PI / 2, 0, 0], c: PAL.darkSteel, m: 0.9, ro: 0.35 });
      if (tier >= 2) {
        // ammo crates
        m.box(0.3, 0.2, 0.22, { p: [0.62, 0.35, -0.45], r3: [0, 0.4, 0], c: PAL.olive, m: 0.3, ro: 0.6 });
        m.box(0.3, 0.2, 0.22, { p: [-0.58, 0.35, -0.5], r3: [0, -0.3, 0], c: PAL.olive, m: 0.3, ro: 0.6 });
      }
    }),
    mat
  );
  root.add(base);
  const yaw = new THREE.Group();
  yaw.position.y = 0.62;
  root.add(yaw);
  const turret = mesh(
    cached('vulcan-turret-' + tier, (m) => {
      // angular armoured housing
      m.extrudeX([[-0.42, 0], [0.32, 0], [0.48, 0.18], [0.36, 0.42], [-0.3, 0.46], [-0.46, 0.3]], 0.62, { c: PAL.olive, m: 0.45, ro: 0.55, bevel: 0.04 });
      m.box(0.66, 0.06, 0.55, { p: [0, 0.47, -0.05], c: PAL.oliveDark, m: 0.5, ro: 0.5 });
      // sensor eye
      m.box(0.18, 0.08, 0.06, { p: [0, 0.34, 0.42], c: PAL.cyan, m: 0, ro: 0.2, e: 2.2 });
      m.box(0.26, 0.14, 0.04, { p: [0, 0.34, 0.4], c: PAL.black, m: 0.5, ro: 0.3 });
      // ammo feed boxes
      m.sym((s) => m.box(0.16, 0.24, 0.36, { p: [s * 0.4, 0.2, -0.1], c: PAL.gunmetal, m: 0.6, ro: 0.5 }));
      m.hazardStrip(0.5, 0.05, 0.02, { p: [0, 0.07, 0.44], axis: 'x' });
      if (tier >= 2) {
        m.sym((s) => m.extrudeX([[-0.3, 0], [0.3, 0], [0.38, 0.4], [-0.2, 0.44]], 0.06, { p: [s * 0.52, 0.02, 0], c: PAL.oliveDark, m: 0.5, ro: 0.5, bevel: 0.015 }));
      }
      if (tier >= 3) {
        m.cyl(0.03, 0.03, 0.5, { p: [-0.2, 0.7, -0.3], c: PAL.darkSteel, m: 0.8, ro: 0.4, seg: 6 });
        m.sphere(0.04, { p: [-0.2, 0.96, -0.3], c: PAL.red, m: 0, ro: 0.3, e: 3 });
        m.cyl(0.18, 0.12, 0.05, { p: [0.12, 0.56, -0.25], c: PAL.steel, m: 0.8, ro: 0.3 });
      }
    }),
    mat
  );
  yaw.add(turret);
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.25, 0.2);
  yaw.add(pitch);
  const barrels = tier >= 3 ? [-0.25, 0.25, -0.25, 0.25] : [-0.25, 0.25];
  const spinners = [], muzzles = [], recoil = [];
  barrels.forEach((x, i) => {
    const y = tier >= 3 ? (i < 2 ? 0.06 : -0.08) : 0;
    const spin = new THREE.Group();
    spin.position.set(x, y, 0.15);
    pitch.add(spin);
    const cluster = mesh(
      cached('vulcan-barrel', (m) => {
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          m.cyl(0.022, 0.022, 0.62, { p: [Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0.31], r3: [Math.PI / 2, 0, 0], c: PAL.darkSteel, m: 0.9, ro: 0.35, seg: 6 });
        }
        m.cyl(0.085, 0.085, 0.12, { p: [0, 0, 0.05], r3: [Math.PI / 2, 0, 0], c: PAL.gunmetal, m: 0.8, ro: 0.4, seg: 10 });
        m.cyl(0.08, 0.08, 0.05, { p: [0, 0, 0.5], r3: [Math.PI / 2, 0, 0], c: PAL.black, m: 0.8, ro: 0.4, seg: 10 });
        m.cyl(0.07, 0.07, 0.04, { p: [0, 0, 0.62], r3: [Math.PI / 2, 0, 0], c: PAL.black, m: 0.8, ro: 0.4, seg: 10 });
      }),
      mat
    );
    spin.add(cluster);
    const mz = new THREE.Object3D();
    mz.position.set(0, 0, 0.7);
    spin.add(mz);
    spinners.push(spin);
    muzzles.push(mz);
    recoil.push(spin);
  });
  return { root, yaw, pitch, muzzles, recoil, spinners, topY: 1.3, recoilDist: 0.04 };
}

// ---------------------------------------------------------------------------
export function buildCannon(tier, mat) {
  const root = new THREE.Group();
  const base = mesh(
    cached('cannon-base-' + tier, (m) => {
      foundation(m, 1.9, 0.18);
      // sloped bunker
      const s = 0.82;
      m.extrudeX([[-s, 0], [s, 0], [s * 0.72, 0.5], [-s * 0.72, 0.5]], 1.64, { p: [0, 0.18, 0], c: PAL.concrete, m: 0.02, ro: 0.85, bevel: 0.05 });
      m.extrudeY(oct(0.62, 0.18), 0.1, { p: [0, 0.68, 0], c: PAL.concreteDark, m: 0.1, ro: 0.7 });
      // vision slits
      m.sym((sg) => m.box(0.5, 0.05, 0.02, { p: [sg * 0.4, 0.5, 0.67], c: PAL.black, m: 0.2, ro: 0.4 }));
      if (tier >= 2) {
        m.sym((sg) => m.box(0.12, 0.5, 1.4, { p: [sg * 0.88, 0.42, 0], r3: [0, 0, sg * 0.25], c: PAL.oliveDark, m: 0.5, ro: 0.55 }));
      }
    }),
    mat
  );
  root.add(base);
  const yaw = new THREE.Group();
  yaw.position.y = 0.78;
  root.add(yaw);
  const big = tier >= 3 ? 1.12 : 1;
  const turret = mesh(
    cached('cannon-turret-' + tier, (m) => {
      m.lathe(
        [[0, 0], [0.66 * big, 0], [0.7 * big, 0.1], [0.62 * big, 0.32], [0.44 * big, 0.48], [0, 0.52]],
        { c: PAL.tan, m: 0.4, ro: 0.55, seg: 18 }
      );
      // mantlet
      m.box(0.56, 0.36, 0.3, { p: [0, 0.26, 0.55 * big], c: PAL.olive, m: 0.5, ro: 0.5, bevel: 0.06 });
      // commander hatch + periscope
      m.cyl(0.14, 0.15, 0.08, { p: [-0.22, 0.54, -0.15], c: PAL.gunmetal, m: 0.6, ro: 0.5 });
      m.box(0.1, 0.07, 0.05, { p: [-0.22, 0.6, -0.04], c: PAL.cyan, m: 0, ro: 0.2, e: 2 });
      m.box(0.3, 0.2, 0.28, { p: [0.0, 0.25, -0.62 * big], c: PAL.oliveDark, m: 0.4, ro: 0.6 });
      m.hazardStrip(0.6, 0.05, 0.02, { p: [0, 0.12, 0.69 * big], axis: 'x' });
      if (tier >= 3) {
        for (let i = 0; i < 6; i++) {
          const a = -0.9 + i * 0.36;
          m.box(0.22, 0.14, 0.08, { p: [Math.sin(a) * 0.68 * big, 0.2, Math.cos(a) * 0.68 * big - 0.05], r3: [0, a, 0], c: PAL.oliveDark, m: 0.5, ro: 0.5 });
        }
      }
    }),
    mat
  );
  yaw.add(turret);
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.27, 0.6 * big);
  yaw.add(pitch);
  const xs = tier >= 2 ? [-0.14, 0.14] : [0];
  const muzzles = [], recoil = [];
  for (const x of xs) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    const len = tier >= 3 ? 1.45 : 1.3;
    g.add(
      mesh(
        cached('cannon-barrel-' + tier, (m) => {
          m.cyl(0.07, 0.085, len, { p: [0, 0, len / 2], r3: [Math.PI / 2, 0, 0], c: PAL.gunmetal, m: 0.85, ro: 0.35, seg: 12 });
          m.cyl(0.1, 0.1, 0.22, { p: [0, 0, 0.2], r3: [Math.PI / 2, 0, 0], c: PAL.darkSteel, m: 0.85, ro: 0.4, seg: 12 });
          // muzzle brake
          m.box(0.2, 0.12, 0.2, { p: [0, 0, len + 0.05], c: PAL.darkSteel, m: 0.85, ro: 0.35, bevel: 0.03 });
          m.box(0.24, 0.04, 0.06, { p: [0, 0, len + 0.02], c: PAL.black, m: 0.8, ro: 0.4, bevel: 0 });
        }),
        mat
      )
    );
    const mz = new THREE.Object3D();
    mz.position.set(0, 0, len + 0.18);
    g.add(mz);
    muzzles.push(mz);
    recoil.push(g);
  }
  return { root, yaw, pitch, muzzles, recoil, topY: 1.4, recoilDist: 0.28 };
}

// ---------------------------------------------------------------------------
export function buildSam(tier, mat) {
  const root = new THREE.Group();
  const base = mesh(
    cached('sam-base-' + tier, (m) => {
      foundation(m);
      m.box(1.1, 0.24, 1.1, { p: [0, 0.32, 0], c: PAL.concreteDark, m: 0.1, ro: 0.8 });
      m.cyl(0.32, 0.4, 0.3, { p: [0, 0.58, 0], c: PAL.gunmetal, m: 0.7, ro: 0.45, seg: 12 });
      // radar mast
      m.cyl(0.04, 0.05, 0.9, { p: [0.62, 0.7, -0.62], c: PAL.darkSteel, m: 0.8, ro: 0.4, seg: 6 });
      m.box(0.22, 0.2, 0.22, { p: [0.62, 0.32, -0.62], c: PAL.olive, m: 0.4, ro: 0.6 });
      m.sphere(0.04, { p: [0.62, 1.17, -0.62], c: PAL.red, m: 0, ro: 0.3, e: 3 });
      // missile reload rack
      for (let i = 0; i < (tier >= 2 ? 4 : 2); i++) {
        m.cyl(0.05, 0.05, 0.6, { p: [-0.62 + (i % 2) * 0.12, 0.36 + Math.floor(i / 2) * 0.11, 0.5], r3: [Math.PI / 2, 0, 0], c: PAL.bone, m: 0.3, ro: 0.5, seg: 8 });
      }
    }),
    mat
  );
  root.add(base);
  const radar = new THREE.Group();
  radar.position.set(0.62, 1.12, -0.62);
  root.add(radar);
  radar.add(
    mesh(
      cached('sam-radar', (m) => {
        m.box(0.42, 0.18, 0.04, { p: [0, 0, 0.05], c: PAL.steel, m: 0.7, ro: 0.4, bevel: 0.01 });
        m.box(0.36, 0.12, 0.02, { p: [0, 0, 0.08], c: PAL.black, m: 0.3, ro: 0.3, bevel: 0 });
      }),
      mat
    )
  );
  const yaw = new THREE.Group();
  yaw.position.y = 0.74;
  root.add(yaw);
  yaw.add(
    mesh(
      cached('sam-yaw-' + tier, (m) => {
        m.box(0.5, 0.2, 0.5, { c: PAL.olive, m: 0.5, ro: 0.5, p: [0, 0.08, 0] });
        m.sym((s) => m.box(0.08, 0.42, 0.3, { p: [s * 0.28, 0.3, 0], c: PAL.gunmetal, m: 0.7, ro: 0.45 }));
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.42, 0);
  pitch.rotation.x = -0.35;
  yaw.add(pitch);
  const cols = tier >= 2 ? 4 : 3, rows = 2;
  const pods = tier >= 3 ? [-0.36, 0.36] : [0];
  const muzzles = [], recoil = [], missiles = [];
  for (const px of pods) {
    const pod = new THREE.Group();
    pod.position.x = px;
    pitch.add(pod);
    pod.add(
      mesh(
        cached('sam-pod-' + tier, (m) => {
          const w = cols * 0.14 + 0.1, h = rows * 0.14 + 0.1;
          m.box(w, h, 0.85, { p: [0, 0, 0.1], c: PAL.olive, m: 0.45, ro: 0.55, bevel: 0.04 });
          m.box(w + 0.02, h + 0.02, 0.06, { p: [0, 0, 0.5], c: PAL.oliveDark, m: 0.5, ro: 0.5, bevel: 0.01 });
          for (let r = 0; r < rows; r++)
            for (let c = 0; c < cols; c++) {
              const x = (c - (cols - 1) / 2) * 0.14, y = (r - (rows - 1) / 2) * 0.14;
              m.cyl(0.05, 0.05, 0.04, { p: [x, y, 0.54], r3: [Math.PI / 2, 0, 0], c: PAL.black, m: 0.4, ro: 0.5, seg: 8 });
            }
          m.hazardStrip(w * 0.9, 0.04, 0.02, { p: [0, h / 2 + 0.005, 0.3], axis: 'x' });
        }),
        mat
      )
    );
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * 0.14, y = (r - (rows - 1) / 2) * 0.14;
        const mz = new THREE.Object3D();
        mz.position.set(x, y, 0.56);
        pod.add(mz);
        muzzles.push(mz);
        const tip = mesh(
          cached('sam-tip', (m) => m.cone(0.045, 0.12, { r3: [Math.PI / 2, 0, 0], c: PAL.red, m: 0.2, ro: 0.4, seg: 8 })),
          mat,
          false
        );
        tip.position.set(x, y, 0.52);
        pod.add(tip);
        missiles.push(tip);
      }
    recoil.push(pod);
  }
  return { root, yaw, pitch, muzzles, recoil, missiles, radar, topY: 1.4, recoilDist: 0.06, fixedPitch: -0.35 };
}

// ---------------------------------------------------------------------------
export function buildArc(tier, mat) {
  const root = new THREE.Group();
  const H = 2.4 + tier * 0.35;
  const base = mesh(
    cached('arc-base-' + tier, (m) => {
      foundation(m, 1.86, 0.2, PAL.concreteDark);
      // stepped plinth
      m.extrudeY(oct(0.7, 0.22), 0.25, { p: [0, 0.2, 0], c: PAL.gunmetal, m: 0.7, ro: 0.45, bevel: 0.03 });
      m.extrudeY(oct(0.5, 0.15), 0.22, { p: [0, 0.45, 0], c: PAL.darkSteel, m: 0.8, ro: 0.4, bevel: 0.03 });
      // ceramic insulator legs
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62;
        for (let k = 0; k < 4; k++) m.cyl(0.08 - k * 0.005, 0.1, 0.06, { p: [x, 0.25 + k * 0.08, z], c: 0xcfc6b0, m: 0.1, ro: 0.25, seg: 10 });
        m.cyl(0.02, 0.02, 0.6, { p: [x * 0.6, 0.8, z * 0.6], r3: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], c: PAL.copper, m: 0.9, ro: 0.35, seg: 5 });
      }
      // central column
      m.cyl(0.16, 0.24, H - 0.6, { p: [0, 0.67 + (H - 0.6) / 2 - 0.05, 0], c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 12 });
      // copper coil rings
      const rings = 5 + tier * 2;
      for (let i = 0; i < rings; i++) {
        const t = i / (rings - 1);
        const r = 0.42 - t * 0.18;
        m.torus(r, 0.05, { p: [0, 0.8 + t * (H - 1.4), 0], r3: [Math.PI / 2, 0, 0], c: PAL.copper, m: 0.95, ro: 0.3, seg: 20, segT: 6 });
      }
      // top electrode cradle
      m.cyl(0.32, 0.14, 0.18, { p: [0, H - 0.05, 0], c: PAL.gunmetal, m: 0.8, ro: 0.35, seg: 12 });
      if (tier >= 2) {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          m.cyl(0.025, 0.03, 0.7, { p: [Math.cos(a) * 0.38, H + 0.05, Math.sin(a) * 0.38], r3: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], c: PAL.copper, m: 0.9, ro: 0.35, seg: 5 });
          m.sphere(0.07, { p: [Math.cos(a) * 0.5, H + 0.4, Math.sin(a) * 0.5], c: 0xbfefff, m: 0.2, ro: 0.2, e: 1.6 });
        }
      }
      m.hazardStrip(0.9, 0.05, 0.02, { p: [0, 0.3, 0.71], axis: 'x' });
    }),
    mat
  );
  root.add(base);
  const orbMat = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x4fc8ff, emissiveIntensity: 2.2, roughness: 0.15, metalness: 0.2 });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), orbMat);
  orb.position.y = H + 0.22;
  root.add(orb);
  const mz = new THREE.Object3D();
  mz.position.y = H + 0.22;
  root.add(mz);
  return { root, yaw: null, pitch: null, muzzles: [mz], recoil: [], orb, orbMat, topY: H + 0.5 };
}

// ---------------------------------------------------------------------------
export function buildLance(tier, mat) {
  const root = new THREE.Group();
  const H = 3.0 + tier * 0.4;
  const base = mesh(
    cached('lance-base-' + tier, (m) => {
      foundation(m, 1.9, 0.2, PAL.concreteDark);
      // angular tapered spire (hexagonal lathe w/ few segments)
      m.lathe([[0, 0.2], [0.78, 0.2], [0.72, 0.55], [0.46, 0.75], [0.36, H * 0.55], [0.22, H - 0.35], [0.14, H - 0.1], [0, H - 0.1]], { c: PAL.charcoal2, m: 0.75, ro: 0.38, seg: 6 });
      // gold accent bands
      m.lathe([[0.47, 0.74], [0.49, 0.78], [0.45, 0.86], [0.43, 0.82]], { c: PAL.hazard, m: 0.95, ro: 0.3, seg: 6 });
      m.lathe([[0.31, H * 0.66], [0.33, H * 0.68], [0.3, H * 0.72], [0.29, H * 0.7]], { c: PAL.hazard, m: 0.95, ro: 0.3, seg: 6 });
      // energy conduits running up the faces
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        m.box(0.05, H * 0.42, 0.03, { p: [Math.cos(a) * 0.36, H * 0.42, Math.sin(a) * 0.36], r3: [0, -a + Math.PI / 2, 0.06 * (i % 2 ? 1 : -1)], c: 0xffb04a, m: 0, ro: 0.3, e: 1.4 });
      }
      // side fins
      const fins = tier >= 2 ? 3 : 0;
      for (let i = 0; i < fins; i++) {
        const a = (i / fins) * Math.PI * 2;
        m.extrudeX([[-0.05, 0], [0.5, 0], [0.12, H * 0.55], [-0.05, H * 0.5]], 0.06, { p: [Math.cos(a) * 0.4, 0.3, Math.sin(a) * 0.4], r3: [0, -a + Math.PI / 2, 0], c: PAL.charcoal, m: 0.8, ro: 0.4, bevel: 0.01 });
      }
      // lens cradle
      m.torus(0.2, 0.04, { p: [0, H, 0], r3: [Math.PI / 2, 0, 0], c: PAL.hazard, m: 0.95, ro: 0.3, seg: 16 });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        m.box(0.05, 0.4, 0.05, { p: [Math.cos(a) * 0.2, H + 0.1, Math.sin(a) * 0.2], r3: [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3], c: PAL.darkSteel, m: 0.9, ro: 0.3 });
      }
    }),
    mat
  );
  root.add(base);
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xff7a1a, emissiveIntensity: 1.2, roughness: 0.1, metalness: 0.1 });
  const lens = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), lensMat);
  lens.scale.set(1, 1.5, 1);
  lens.position.y = H + 0.22;
  root.add(lens);
  const mz = new THREE.Object3D();
  mz.position.y = H + 0.22;
  root.add(mz);
  return { root, yaw: null, pitch: null, muzzles: [mz], recoil: [], orb: lens, orbMat: lensMat, topY: H + 0.6 };
}

// ---------------------------------------------------------------------------
export function buildHowitzer(tier, mat) {
  const root = new THREE.Group();
  const base = mesh(
    cached('how-base-' + tier, (m) => {
      foundation(m, 1.92, 0.18);
      m.cyl(0.78, 0.84, 0.16, { p: [0, 0.26, 0], c: PAL.concreteDark, m: 0.1, ro: 0.8, seg: 20 });
      m.torus(0.7, 0.04, { p: [0, 0.35, 0], r3: [Math.PI / 2, 0, 0], c: PAL.darkSteel, m: 0.9, ro: 0.35, seg: 24 });
      // shell racks
      for (let i = 0; i < 5; i++) m.cyl(0.05, 0.05, 0.3, { p: [-0.75 + i * 0.1, 0.42, -0.7], c: PAL.hazard, m: 0.8, ro: 0.4, seg: 8 });
      m.box(0.6, 0.12, 0.18, { p: [-0.55, 0.3, -0.7], c: PAL.olive, m: 0.4, ro: 0.6 });
    }),
    mat
  );
  root.add(base);
  const yaw = new THREE.Group();
  yaw.position.y = 0.36;
  root.add(yaw);
  yaw.add(
    mesh(
      cached('how-yaw-' + tier, (m) => {
        m.cyl(0.6, 0.66, 0.14, { p: [0, 0.07, 0], c: PAL.tan, m: 0.4, ro: 0.55, seg: 18 });
        // trunnion cheeks
        m.sym((s) => m.extrudeX([[-0.4, 0], [0.35, 0], [0.2, 0.62], [-0.15, 0.62]], 0.12, { p: [s * 0.3, 0.14, 0], c: PAL.olive, m: 0.45, ro: 0.55, bevel: 0.02 }));
        // gun shield
        m.extrudeX([[0.3, 0.14], [0.44, 0.14], [0.6, 0.62], [0.48, 0.66]], 0.9, { c: PAL.oliveDark, m: 0.45, ro: 0.55, bevel: 0.02 });
        // stabiliser legs
        m.sym((s) => m.box(0.08, 0.06, 0.8, { p: [s * 0.55, 0.06, -0.55], r3: [0, s * 0.5, 0], c: PAL.darkSteel, m: 0.8, ro: 0.45 }));
        m.box(0.3, 0.26, 0.4, { p: [0, 0.3, -0.42], c: PAL.gunmetal, m: 0.6, ro: 0.5 });
        m.box(0.1, 0.06, 0.04, { p: [0.18, 0.5, 0.36], c: PAL.cyan, m: 0, ro: 0.2, e: 2 });
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.6, 0.05);
  yaw.add(pitch);
  const xs = tier >= 3 ? [-0.13, 0.13] : [0];
  const muzzles = [], recoil = [];
  const len = 1.7 + tier * 0.15;
  for (const x of xs) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    g.add(
      mesh(
        cached('how-barrel-' + tier, (m) => {
          m.box(0.26, 0.24, 0.7, { p: [0, 0, 0.0], c: PAL.gunmetal, m: 0.7, ro: 0.45, bevel: 0.04 });
          m.cyl(0.03, 0.03, 0.6, { p: [0.1, 0.13, 0.15], r3: [Math.PI / 2, 0, 0], c: PAL.steel, m: 0.9, ro: 0.3, seg: 6 });
          m.cyl(0.03, 0.03, 0.6, { p: [-0.1, 0.13, 0.15], r3: [Math.PI / 2, 0, 0], c: PAL.steel, m: 0.9, ro: 0.3, seg: 6 });
          m.cyl(0.075, 0.095, len, { p: [0, 0, len / 2], r3: [Math.PI / 2, 0, 0], c: PAL.olive, m: 0.6, ro: 0.45, seg: 12 });
          m.cyl(0.11, 0.11, 0.3, { p: [0, 0, len], r3: [Math.PI / 2, 0, 0], c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 12 });
          m.cyl(0.13, 0.13, 0.04, { p: [0, 0, len - 0.08], r3: [Math.PI / 2, 0, 0], c: PAL.black, m: 0.8, ro: 0.4, seg: 12 });
        }),
        mat
      )
    );
    const mz = new THREE.Object3D();
    mz.position.set(0, 0, len + 0.18);
    g.add(mz);
    muzzles.push(mz);
    recoil.push(g);
  }
  pitch.rotation.x = -0.7;
  return { root, yaw, pitch, muzzles, recoil, topY: 1.8, recoilDist: 0.4, lob: true };
}

// ---------------------------------------------------------------------------
export function buildFlame(tier, mat) {
  const root = new THREE.Group();
  const base = mesh(
    cached('flame-base-' + tier, (m) => {
      foundation(m, 1.86, 0.2);
      // fuel tanks
      m.sym((s) => {
        m.cyl(0.2, 0.2, 0.9, { p: [s * 0.55, 0.45, -0.45], r3: [Math.PI / 2, 0, 0], c: PAL.crimsonBright, tint: 0.9, m: 0.5, ro: 0.45, seg: 14 });
        m.sphere(0.2, { p: [s * 0.55, 0.45, -0.9], c: PAL.crimsonBright, tint: 0.9, m: 0.5, ro: 0.45 });
        m.sphere(0.2, { p: [s * 0.55, 0.45, 0.0], c: PAL.crimsonBright, tint: 0.9, m: 0.5, ro: 0.45 });
        m.box(0.42, 0.06, 0.06, { p: [s * 0.55, 0.45, -0.45], c: PAL.hazard, m: 0.3, ro: 0.5, bevel: 0 });
      });
      m.cyl(0.36, 0.44, 0.4, { p: [0, 0.4, 0.2], c: PAL.gunmetal, m: 0.7, ro: 0.45, seg: 12 });
      // pipes
      m.sym((s) => m.cyl(0.035, 0.035, 0.7, { p: [s * 0.3, 0.6, -0.15], r3: [1.2, 0, s * 0.4], c: PAL.copper, m: 0.9, ro: 0.35, seg: 6 }));
    }),
    mat
  );
  root.add(base);
  const yaw = new THREE.Group();
  yaw.position.set(0, 0.62, 0.2);
  root.add(yaw);
  yaw.add(
    mesh(
      cached('flame-yaw-' + tier, (m) => {
        m.extrudeX([[-0.35, 0], [0.3, 0], [0.42, 0.15], [0.3, 0.34], [-0.3, 0.36]], 0.5, { c: PAL.olive, m: 0.45, ro: 0.55, bevel: 0.03 });
        m.box(0.12, 0.06, 0.04, { p: [0.12, 0.3, 0.32], c: PAL.amber, m: 0, ro: 0.2, e: 2 });
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.18, 0.3);
  yaw.add(pitch);
  const muzzles = [];
  const xs = tier >= 3 ? [-0.12, 0.12] : [0];
  for (const x of xs) {
    pitch.add(
      (() => {
        const o = mesh(
          cached('flame-nozzle', (m) => {
            m.cyl(0.06, 0.08, 0.7, { p: [0, 0, 0.35], r3: [Math.PI / 2, 0, 0], c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 10 });
            m.cyl(0.09, 0.07, 0.12, { p: [0, 0, 0.72], r3: [Math.PI / 2, 0, 0], c: PAL.black, m: 0.8, ro: 0.4, seg: 10 });
            m.cyl(0.02, 0.02, 0.08, { p: [0, -0.07, 0.72], c: PAL.amber, m: 0, ro: 0.2, e: 3, seg: 5 });
          }),
          mat
        );
        o.position.x = x;
        return o;
      })()
    );
    const mz = new THREE.Object3D();
    mz.position.set(x, 0, 0.82);
    pitch.add(mz);
    muzzles.push(mz);
  }
  return { root, yaw, pitch, muzzles, recoil: [], topY: 1.2, recoilDist: 0 };
}

export const TOWER_BUILDERS = {
  vulcan: buildVulcan,
  cannon: buildCannon,
  sam: buildSam,
  arc: buildArc,
  lance: buildLance,
  howitzer: buildHowitzer,
  flame: buildFlame,
};

// ---------------------------------------------------------------------------
// Branch-B specialisation variants: built on top of the max-tier rig.
function vulcanFlak(mat) {
  const rig = buildVulcan(3, mat);
  for (const sp of rig.spinners) rig.pitch.remove(sp);
  const muzzles = [], recoil = [];
  for (const x of [-0.2, 0.2]) {
    const g = new THREE.Group();
    g.position.set(x, 0.02, 0.15);
    rig.pitch.add(g);
    g.add(
      mesh(
        cached('flak-barrel', (m) => {
          m.cyl(0.05, 0.06, 1.05, { p: [0, 0, 0.5], r3: [Math.PI / 2, 0, 0], c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 10 });
          m.cyl(0.085, 0.085, 0.2, { p: [0, 0, 0.08], r3: [Math.PI / 2, 0, 0], c: PAL.olive, m: 0.5, ro: 0.5, seg: 10 });
          m.box(0.13, 0.13, 0.16, { p: [0, 0, 1.06], c: PAL.black, m: 0.8, ro: 0.4, bevel: 0.02 });
          m.box(0.16, 0.03, 0.05, { p: [0, 0, 1.03], c: PAL.darkSteel, m: 0.8, ro: 0.4, bevel: 0 });
        }),
        mat
      )
    );
    const mz = new THREE.Object3D();
    mz.position.set(0, 0, 1.18);
    g.add(mz);
    muzzles.push(mz);
    recoil.push(g);
  }
  rig.yaw.add(
    mesh(
      cached('flak-radar', (m) => {
        m.cyl(0.03, 0.03, 0.35, { p: [-0.32, 0.62, -0.3], c: PAL.darkSteel, m: 0.8, ro: 0.4, seg: 6 });
        m.lathe([[0, 0], [0.12, 0.02], [0.2, 0.07], [0.22, 0.08]], { p: [-0.32, 0.8, -0.3], r3: [-0.8, 0, 0], c: 0xd5d2c8, m: 0.4, ro: 0.4, seg: 14 });
        m.hazardStrip(0.5, 0.04, 0.02, { p: [0, 0.47, 0.25], axis: 'x' });
      }),
      mat
    )
  );
  return { ...rig, muzzles, recoil, spinners: null, recoilDist: 0.14 };
}

function cannonRail(mat) {
  const rig = buildCannon(3, mat);
  for (const r of rig.recoil) rig.pitch.remove(r);
  const g = new THREE.Group();
  rig.pitch.add(g);
  g.add(
    mesh(
      cached('rail-barrel', (m) => {
        const L = 1.9;
        m.box(0.3, 0.22, 0.4, { p: [0, 0, 0.12], c: PAL.gunmetal, m: 0.7, ro: 0.4, bevel: 0.04 });
        m.sym((s) => m.box(0.06, 0.16, L, { p: [s * 0.09, 0, L / 2 + 0.2], c: PAL.darkSteel, m: 0.9, ro: 0.3, bevel: 0.015 }));
        for (let i = 0; i < 5; i++) m.torus(0.13, 0.025, { p: [0, 0, 0.55 + i * 0.3], c: 0x59d8ff, m: 0, ro: 0.2, e: 2.2, seg: 16, segT: 5 });
        m.box(0.2, 0.08, 0.3, { p: [0, 0.14, 0.2], c: 0x59d8ff, m: 0, ro: 0.2, e: 1.4, bevel: 0.01 });
      }),
      mat
    )
  );
  const mz = new THREE.Object3D();
  mz.position.set(0, 0, 2.15);
  g.add(mz);
  return { ...rig, muzzles: [mz], recoil: [g], recoilDist: 0.35 };
}

function samSwarm(mat) {
  const rig = buildSam(2, mat);
  for (const r of rig.recoil) rig.pitch.remove(r);
  const pod = new THREE.Group();
  rig.pitch.add(pod);
  const N = 4;
  pod.add(
    mesh(
      cached('swarm-pod', (m) => {
        m.box(0.78, 0.66, 0.8, { p: [0, 0, 0.08], c: PAL.olive, m: 0.45, ro: 0.55, bevel: 0.05 });
        m.box(0.82, 0.7, 0.06, { p: [0, 0, 0.48], c: PAL.oliveDark, m: 0.5, ro: 0.5, bevel: 0.01 });
        for (let r = 0; r < N; r++)
          for (let c = 0; c < N; c++) m.cyl(0.055, 0.055, 0.04, { p: [(c - 1.5) * 0.17, (r - 1.5) * 0.14, 0.52], r3: [Math.PI / 2, 0, 0], c: PAL.black, m: 0.4, ro: 0.5, seg: 6 });
        m.hazardStrip(0.7, 0.04, 0.02, { p: [0, 0.34, 0.3], axis: 'x' });
        m.sym((s) => m.box(0.05, 0.4, 0.5, { p: [s * 0.43, 0, 0.05], c: PAL.gunmetal, m: 0.6, ro: 0.5 }));
      }),
      mat
    )
  );
  const muzzles = [], missiles = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const x = (c - 1.5) * 0.17, y = (r - 1.5) * 0.14;
      const mz = new THREE.Object3D();
      mz.position.set(x, y, 0.56);
      pod.add(mz);
      muzzles.push(mz);
      const tip = mesh(cached('swarm-tip', (m) => m.cone(0.04, 0.09, { r3: [Math.PI / 2, 0, 0], c: PAL.amber, m: 0.2, ro: 0.4, seg: 6 })), mat, false);
      tip.position.set(x, y, 0.53);
      pod.add(tip);
      missiles.push(tip);
    }
  return { ...rig, muzzles, missiles, recoil: [pod] };
}

function flameNapalm(mat) {
  const rig = buildFlame(3, mat);
  for (const c of [...rig.pitch.children]) rig.pitch.remove(c);
  const g = new THREE.Group();
  rig.pitch.add(g);
  g.add(
    mesh(
      cached('napalm-tube', (m) => {
        m.cyl(0.13, 0.15, 0.85, { p: [0, 0, 0.32], r3: [Math.PI / 2, 0, 0], c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 14 });
        m.cyl(0.16, 0.16, 0.12, { p: [0, 0, 0.72], r3: [Math.PI / 2, 0, 0], c: PAL.black, m: 0.8, ro: 0.4, seg: 14 });
        m.torus(0.15, 0.025, { p: [0, 0, 0.5], c: PAL.amber, m: 0, ro: 0.2, e: 2.2, seg: 16, segT: 5 });
        m.box(0.36, 0.2, 0.28, { p: [0, -0.12, -0.05], c: PAL.crimsonBright, tint: 0.9, m: 0.5, ro: 0.45, bevel: 0.04 });
        m.hazardStrip(0.34, 0.04, 0.02, { p: [0, -0.02, 0.1], axis: 'x' });
      }),
      mat
    )
  );
  const mz = new THREE.Object3D();
  mz.position.set(0, 0, 0.82);
  g.add(mz);
  rig.pitch.rotation.x = -0.9;
  return { ...rig, muzzles: [mz], recoil: [g], recoilDist: 0.15, lob: true };
}

function howitzerCluster(mat) {
  const rig = buildHowitzer(2, mat);
  rig.recoil[0].add(
    mesh(
      cached('cluster-drum', (m) => {
        m.cyl(0.2, 0.2, 0.22, { p: [0.26, 0, -0.05], r3: [0, 0, Math.PI / 2], c: PAL.gunmetal, m: 0.7, ro: 0.45, seg: 12 });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          m.cyl(0.04, 0.04, 0.26, { p: [0.26, Math.cos(a) * 0.12, -0.05 + Math.sin(a) * 0.12], r3: [0, 0, Math.PI / 2], c: PAL.red, m: 0.3, ro: 0.5, seg: 6 });
        }
        m.cyl(0.12, 0.12, 0.08, { p: [0, 0, 1.4], r3: [Math.PI / 2, 0, 0], c: PAL.red, m: 0.3, ro: 0.5, seg: 12 });
      }),
      mat
    )
  );
  rig.yaw.add(
    mesh(
      cached('cluster-rack', (m) => {
        for (let i = 0; i < 4; i++) {
          m.cyl(0.06, 0.06, 0.3, { p: [-0.4, 0.28, -0.3 + i * 0.13], c: PAL.olive, m: 0.4, ro: 0.5, seg: 8 });
          m.cyl(0.062, 0.062, 0.05, { p: [-0.4, 0.36, -0.3 + i * 0.13], c: PAL.red, m: 0.3, ro: 0.5, seg: 8 });
        }
      }),
      mat
    )
  );
  return rig;
}

function arcEmp(mat) {
  const rig = buildArc(3, mat);
  rig.orbMat.color.set(0x8ab8ff);
  rig.orbMat.emissive.set(0x2a6aff);
  rig.orb.scale.setScalar(0.75);
  const y = rig.orb.position.y;
  const rings = mesh(
    cached('emp-rings', (m) => {
      for (let i = 0; i < 3; i++) m.torus(0.32 + i * 0.1, 0.03, { p: [0, (i - 1) * 0.16, 0], r3: [Math.PI / 2, 0, 0], c: 0x6aa0ff, m: 0, ro: 0.2, e: 1.8, seg: 24, segT: 5 });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        m.box(0.04, 0.6, 0.12, { p: [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5], r3: [0, -a, 0], c: PAL.darkSteel, m: 0.85, ro: 0.35 });
      }
    }),
    mat,
    false
  );
  rings.position.y = y;
  rig.root.add(rings);
  return { ...rig, spinRings: rings };
}

function lancePrism(mat) {
  const rig = buildLance(3, mat);
  rig.orbMat.color.set(0xe8b0ff);
  rig.orbMat.emissive.set(0xa040ff);
  const prism = new THREE.Group();
  prism.position.copy(rig.orb.position);
  rig.root.remove(rig.orb);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), rig.orbMat);
  core.scale.set(1, 1.9, 1);
  prism.add(core);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), rig.orbMat);
    c.position.set(Math.cos(a) * 0.36, -0.05, Math.sin(a) * 0.36);
    c.scale.set(1, 1.8, 1);
    prism.add(c);
  }
  rig.root.add(prism);
  return { ...rig, orb: prism };
}

export const VARIANT_B = { vulcan: vulcanFlak, cannon: cannonRail, sam: samSwarm, flame: flameNapalm, howitzer: howitzerCluster, arc: arcEmp, lance: lancePrism };

// ===========================================================================
// Tidebreak: Perimeter Maritime Command hardware, twenty years on.
// Same lineage as the towers above (octagonal pads, wedge housings, cyan optics)
// but a newer naval generation: haze-grey and off-white hulls, dark navy panels,
// teal lights, small hazard-orange accents, radomes and masts.
// Each builder takes `spec`: undefined for tiers 1-2, 'a' or 'b' at max tier.
export const NAV = {
  hull: 0xb3bec6, // haze grey
  hullLight: 0xdde3e5, // cool off-white
  hullDark: 0x85919a,
  navy: 0x26364e,
  navyDark: 0x172234,
  deck: 0x4d5862,
  pad: 0x9ea5a8, // sea-fort concrete, cooler than the old sand slabs
  teal: 0x2ee8d8,
  cyan: 0x5ae2ff,
  orange: 0xff6a1f,
  radome: 0xf0eee6,
  glass: 0x0f1d28,
  magenta: 0xff3ad2,
  ceramic: 0xd9dbd4,
};
const HALF_PI = Math.PI / 2;
const RZ = [HALF_PI, 0, 0]; // lays a Y-axis primitive along +Z
const R8 = [0, Math.PI / 8, 0]; // turns an 8-sided lathe so its flats face the axes

/** Orange / navy hazard stripes (the maritime successor of hazardStrip). */
export function navStrip(m, len, h, d, o = {}) {
  const n = Math.max(2, Math.round(len / (o.stripe ?? h * 1.3)));
  const seg = len / n;
  for (let i = 0; i < n; i++) {
    const p = [...(o.p || [0, 0, 0])];
    const off = -len / 2 + seg * (i + 0.5);
    if (o.axis === 'z') p[2] += off;
    else p[0] += off;
    const dims = o.axis === 'z' ? [d, h, seg] : [seg, h, d];
    m.box(dims[0], dims[1], dims[2], { p, bevel: 0, c: i % 2 ? NAV.navyDark : NAV.orange, m: 0.1, ro: 0.6 });
  }
}

/** Unlit-looking emissive light panel. */
export function lamp(m, w, h, d, p, o = {}) {
  m.box(w, h, d, { p, r3: o.r3, order: o.order, c: o.c ?? NAV.teal, m: 0, ro: 0.25, e: o.e ?? 2, bevel: 0 });
}

const _sq = new THREE.Quaternion(), _se = new THREE.Euler(), _sa = new THREE.Vector3(), _sy = new THREE.Vector3(0, 1, 0);
/** Cylinder strut between two points (o.r2 = radius at b). */
export function strut(m, a, b, r, o = {}) {
  _sa.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _sa.length();
  _sq.setFromUnitVectors(_sy, _sa.normalize());
  _se.setFromQuaternion(_sq, 'XYZ');
  m.cyl(o.r2 ?? r, r, len, { seg: 6, ...o, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r3: [_se.x, _se.y, _se.z], order: 'XYZ' });
}

/** Naval foundation: cool concrete pad, navy deck inset, mooring bollards, orange trim, teal edge lights. */
function navalPad(m, { size = 1.84, h = 0.18, bollards = [[1, 1], [-1, 1], [1, -1], [-1, -1]], light } = {}) {
  const s = size / 2;
  m.extrudeY(oct(s, s * 0.3), h, { c: NAV.pad, m: 0.04, ro: 0.86, bevel: 0.035 });
  m.extrudeY(oct(s * 0.85, s * 0.26), 0.04, { p: [0, h, 0], c: NAV.deck, m: 0.35, ro: 0.65, bevel: 0.012 });
  for (const [x, z] of bollards) {
    const px = x * s * 0.7, pz = z * s * 0.7;
    m.cyl(0.038, 0.048, 0.1, { p: [px, h + 0.09, pz], c: NAV.navyDark, m: 0.7, ro: 0.45, seg: 8 });
    m.cyl(0.06, 0.06, 0.025, { p: [px, h + 0.15, pz], c: NAV.navyDark, m: 0.7, ro: 0.45, seg: 8 });
  }
  navStrip(m, size * 0.34, 0.05, 0.02, { p: [0, h * 0.5, s + 0.045] });
  navStrip(m, size * 0.34, 0.05, 0.02, { p: [0, h * 0.5, -s - 0.045] });
  m.sym((sg) => lamp(m, 0.02, 0.035, size * 0.3, [sg * (s + 0.045), h * 0.55, 0], { c: light }));
}

const geoShared = new Map();
function sharedGeo(key, fn) {
  if (!geoShared.has(key)) {
    const g = fn();
    g.userData.cached = true;
    geoShared.set(key, g);
  }
  return geoShared.get(key);
}
function glowMesh(geo, material, p = [0, 0, 0], s) {
  const o = new THREE.Mesh(geo, material);
  o.position.set(p[0], p[1], p[2]);
  if (s) o.scale.set(s[0], s[1], s[2]);
  return o;
}

// ---------------------------------------------------------------------------
/** Coilgun Turret: magnetic accelerators with glowing coil rings (vulcan / flak). */
function coilRig(tier, mat, spec) {
  const key = spec || tier;
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('tb-coil-base-' + tier, (m) => {
        navalPad(m);
        m.lathe([[0, 0.2], [0.5, 0.2], [0.53, 0.27], [0.46, 0.46], [0.3, 0.5], [0, 0.5]], { c: NAV.hull, m: 0.45, ro: 0.5, seg: 16 });
        m.cyl(0.515, 0.53, 0.07, { p: [0, 0.32, 0], c: NAV.navy, m: 0.5, ro: 0.5, seg: 16 });
        m.torus(0.42, 0.016, { p: [0, 0.475, 0], r3: [HALF_PI, 0, 0], c: NAV.teal, m: 0, ro: 0.3, e: 2, seg: 20, segT: 4 });
        if (tier >= 2) {
          // capacitor banks
          m.sym((sg) => {
            const x = sg * 0.42, z = -0.56;
            m.cyl(0.11, 0.12, 0.44, { p: [x, 0.44, z], c: NAV.hullLight, m: 0.35, ro: 0.45, seg: 12 });
            m.cyl(0.122, 0.122, 0.035, { p: [x, 0.36, z], c: NAV.teal, m: 0, ro: 0.3, e: 2, seg: 12 });
            m.cyl(0.122, 0.122, 0.035, { p: [x, 0.52, z], c: NAV.teal, m: 0, ro: 0.3, e: 2, seg: 12 });
            m.cyl(0.08, 0.112, 0.06, { p: [x, 0.69, z], c: NAV.navy, m: 0.6, ro: 0.4, seg: 12 });
            m.box(0.07, 0.05, 0.26, { p: [sg * 0.3, 0.25, -0.44], r3: [0, sg * 0.9, 0], c: NAV.navyDark, m: 0.5, ro: 0.5, bevel: 0 });
          });
        }
      }),
      mat
    )
  );
  const yaw = new THREE.Group();
  yaw.position.y = 0.5;
  root.add(yaw);
  yaw.add(
    mesh(
      cached('tb-coil-turret-' + key, (m) => {
        m.extrudeX([[-0.4, 0], [0.3, 0], [0.45, 0.13], [0.4, 0.31], [-0.2, 0.4], [-0.42, 0.26]], 0.6, { c: NAV.hullLight, m: 0.35, ro: 0.5, bevel: 0.04 });
        m.sym((sg) => m.extrudeX([[-0.34, 0.04], [0.26, 0.04], [0.37, 0.14], [0.33, 0.27], [-0.2, 0.33], [-0.36, 0.22]], 0.04, { p: [sg * 0.315, 0, 0], c: NAV.navy, m: 0.5, ro: 0.45, bevel: 0.008 }));
        m.box(0.24, 0.03, 0.2, { p: [0.08, 0.435, -0.2], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.01 });
        // optic window + teal eye
        m.box(0.34, 0.1, 0.03, { p: [0, 0.24, 0.462], r3: [-0.27, 0, 0], c: NAV.glass, m: 0.4, ro: 0.2, bevel: 0 });
        lamp(m, 0.18, 0.035, 0.02, [0, 0.245, 0.478], { r3: [-0.27, 0, 0], e: 2.4 });
        navStrip(m, 0.4, 0.045, 0.02, { p: [0, 0.07, 0.43] });
        if (tier >= 2) {
          m.sym((sg) => {
            m.box(0.1, 0.2, 0.36, { p: [sg * 0.39, 0.19, -0.1], c: NAV.hull, m: 0.45, ro: 0.45, bevel: 0.02 });
            lamp(m, 0.012, 0.03, 0.26, [sg * 0.442, 0.23, -0.1]);
          });
          m.sphere(0.1, { p: [-0.13, 0.415, -0.2], c: NAV.radome, m: 0.1, ro: 0.5, seg: 12, segV: 6, thetaLen: HALF_PI });
        }
        if (spec === 'a') {
          // flechette magazine drum + whip antenna
          m.cyl(0.17, 0.17, 0.14, { p: [-0.42, 0.22, -0.12], r3: [0, 0, HALF_PI], c: NAV.hull, m: 0.45, ro: 0.45, seg: 14 });
          m.cyl(0.175, 0.175, 0.03, { p: [-0.42, 0.22, -0.12], r3: [0, 0, HALF_PI], c: NAV.orange, m: 0.1, ro: 0.6, seg: 14 });
          m.cyl(0.012, 0.018, 0.55, { p: [0.2, 0.68, -0.3], c: NAV.navyDark, m: 0.7, ro: 0.4, seg: 5 });
          m.sphere(0.03, { p: [0.2, 0.96, -0.3], c: NAV.teal, m: 0, ro: 0.3, e: 3, seg: 6, segV: 4 });
        }
        if (spec === 'b') {
          // radar mast (the head spins separately) + orange proximity-fuse band
          m.cyl(0.022, 0.03, 0.36, { p: [0.18, 0.58, -0.26], c: NAV.navy, m: 0.6, ro: 0.4, seg: 6 });
          m.box(0.12, 0.1, 0.12, { p: [0.18, 0.44, -0.26], c: NAV.hull, m: 0.45, ro: 0.45, bevel: 0.02 });
        }
      }),
      mat
    )
  );
  let radar = null;
  if (spec === 'b') {
    radar = new THREE.Group();
    radar.position.set(0.18, 0.78, -0.26);
    yaw.add(radar);
    radar.add(
      mesh(
        cached('tb-coil-radar', (m) => {
          m.box(0.36, 0.08, 0.04, { p: [0, 0.02, 0.025], c: NAV.radome, m: 0.2, ro: 0.45, bevel: 0.01 });
          m.box(0.3, 0.05, 0.02, { p: [0, 0.02, 0.05], c: NAV.navy, m: 0.4, ro: 0.4, bevel: 0 });
          m.cyl(0.03, 0.03, 0.05, { c: NAV.navyDark, m: 0.7, ro: 0.4, seg: 8 });
        }),
        mat
      )
    );
  }
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.22, 0.34);
  yaw.add(pitch);
  const spinners = [], muzzles = [], recoil = [];
  if (!spec) {
    // twin accelerators: the three-rail armature spins up like a rotary
    const L = tier >= 2 ? 0.74 : 0.62;
    for (const x of [-0.2, 0.2]) {
      const spin = new THREE.Group();
      spin.position.x = x; // recoil drives position.z, so keep it at 0
      pitch.add(spin);
      spin.add(
        mesh(
          cached('tb-coil-acc-' + tier, (m) => {
            m.box(0.15, 0.15, 0.18, { p: [0, 0, 0.02], c: NAV.navy, m: 0.6, ro: 0.45, bevel: 0.03 });
            m.cyl(0.02, 0.02, L, { p: [0, 0, L / 2 + 0.08], r3: RZ, c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 6 });
            for (let k = 0; k < 3; k++) {
              const a = (k / 3) * Math.PI * 2;
              m.box(0.032, 0.032, L, { p: [Math.cos(a) * 0.055, Math.sin(a) * 0.055, L / 2 + 0.1], r3: [0, 0, a], c: NAV.hullLight, m: 0.6, ro: 0.35, bevel: 0 });
            }
            const n = tier >= 2 ? 4 : 3;
            for (let i = 0; i < n; i++) m.torus(0.08, 0.018, { p: [0, 0, 0.22 + (i * (L - 0.26)) / (n - 1)], c: NAV.teal, m: 0, ro: 0.3, e: 2.2, seg: 12, segT: 4 });
            m.cyl(0.072, 0.072, 0.05, { p: [0, 0, L + 0.12], r3: RZ, c: NAV.navyDark, m: 0.6, ro: 0.4, seg: 10 });
          }),
          mat
        )
      );
      const mz = new THREE.Object3D();
      mz.position.set(0, 0, L + 0.17);
      spin.add(mz);
      spinners.push(spin);
      muzzles.push(mz);
      recoil.push(spin);
    }
  } else if (spec === 'a') {
    // Gatling Coil: one heavy four-rail rotary accelerator
    const L = 0.92;
    pitch.add(
      mesh(
        cached('tb-coil-gatling-feed', (m) => {
          m.sym((sg) => {
            m.box(0.12, 0.2, 0.3, { p: [sg * 0.25, 0, -0.04], c: NAV.hull, m: 0.45, ro: 0.45, bevel: 0.025 });
            lamp(m, 0.012, 0.03, 0.22, [sg * 0.312, 0.04, -0.04]);
          });
        }),
        mat
      )
    );
    const spin = new THREE.Group();
    spin.position.y = 0.02;
    pitch.add(spin);
    spin.add(
      mesh(
        cached('tb-coil-gatling', (m) => {
          m.cyl(0.15, 0.15, 0.2, { p: [0, 0, 0.04], r3: RZ, c: NAV.navy, m: 0.6, ro: 0.45, seg: 12 });
          m.cyl(0.03, 0.03, L, { p: [0, 0, L / 2 + 0.1], r3: RZ, c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 6 });
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
            m.box(0.042, 0.042, L, { p: [Math.cos(a) * 0.09, Math.sin(a) * 0.09, L / 2 + 0.12], r3: [0, 0, a], c: NAV.hullLight, m: 0.6, ro: 0.35, bevel: 0 });
          }
          for (let i = 0; i < 5; i++) m.torus(0.132, 0.022, { p: [0, 0, 0.26 + (i * (L - 0.3)) / 4], c: NAV.teal, m: 0, ro: 0.3, e: 2.4, seg: 14, segT: 4 });
          m.cyl(0.125, 0.125, 0.04, { p: [0, 0, L + 0.1], r3: RZ, c: NAV.navyDark, m: 0.6, ro: 0.4, seg: 12 });
        }),
        mat
      )
    );
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const mz = new THREE.Object3D();
      mz.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, L + 0.16);
      spin.add(mz);
      muzzles.push(mz);
      recoil.push(spin);
    }
    spinners.push(spin);
  } else {
    // Airburst Coil: two long single-stage accelerators with proximity-fused shells
    const L = 1.05;
    for (const x of [-0.19, 0.19]) {
      const g = new THREE.Group();
      g.position.set(x, 0.02, 0);
      pitch.add(g);
      g.add(
        mesh(
          cached('tb-coil-burst', (m) => {
            m.box(0.15, 0.15, 0.26, { p: [0, 0, 0.04], c: NAV.navy, m: 0.6, ro: 0.45, bevel: 0.03 });
            m.box(0.095, 0.095, L, { p: [0, 0, L / 2 + 0.12], c: NAV.hullLight, m: 0.5, ro: 0.4, bevel: 0.02 });
            for (let i = 0; i < 4; i++) m.box(0.135, 0.135, 0.045, { p: [0, 0, 0.3 + i * 0.2], c: NAV.teal, m: 0, ro: 0.3, e: 2, bevel: 0.01 });
            m.box(0.13, 0.13, 0.03, { p: [0, 0, L + 0.04], c: NAV.orange, m: 0.1, ro: 0.6, bevel: 0 });
            m.box(0.125, 0.125, 0.12, { p: [0, 0, L + 0.13], c: NAV.navyDark, m: 0.6, ro: 0.4, bevel: 0.02 });
          }),
          mat
        )
      );
      const mz = new THREE.Object3D();
      mz.position.set(0, 0, L + 0.22);
      g.add(mz);
      muzzles.push(mz);
      recoil.push(g);
    }
  }
  return { root, yaw, pitch, muzzles, recoil, spinners: spec === 'b' ? null : spinners, radar, topY: 1.35, recoilDist: spec === 'b' ? 0.14 : 0.04 };
}

// ---------------------------------------------------------------------------
/** Torpedo tube along +Z around the group origin (Lf ahead, Lb behind). */
function torpedoTube(m, R, Lf, Lb, bands) {
  const mid = (Lf - Lb) / 2, len = Lf + Lb;
  m.cyl(R, R, len, { p: [0, 0, mid], r3: RZ, c: NAV.hull, m: 0.45, ro: 0.45, seg: 16 });
  for (let i = 0; i < bands; i++) m.cyl(R + 0.014, R + 0.014, 0.06, { p: [0, 0, -Lb + 0.2 + (i * (len - 0.5)) / (bands - 1)], r3: RZ, c: NAV.navy, m: 0.55, ro: 0.45, seg: 16 });
  m.cyl(R + 0.03, R + 0.02, 0.09, { p: [0, 0, Lf - 0.02], r3: RZ, c: NAV.navyDark, m: 0.6, ro: 0.4, seg: 16 });
  m.cyl(R + 0.032, R + 0.032, 0.03, { p: [0, 0, Lf - 0.09], r3: RZ, c: NAV.orange, m: 0.1, ro: 0.6, seg: 16 });
  m.cyl(R - 0.012, R - 0.012, 0.012, { p: [0, 0, Lf + 0.026], r3: RZ, c: PAL.black, m: 0.3, ro: 0.6, seg: 14 });
  m.cyl(R + 0.02, R + 0.02, 0.07, { p: [0, 0, -Lb], r3: RZ, c: NAV.navyDark, m: 0.6, ro: 0.4, seg: 16 });
  m.box(0.07, 0.05, len * 0.7, { p: [0, R + 0.015, mid], c: NAV.hullLight, m: 0.3, ro: 0.5, bevel: 0.012 });
  m.box(0.11, 0.09, 0.12, { p: [0, R * 0.55, -Lb - 0.07], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.02 });
}

/** Spare torpedo lying along X. */
function spareTorpedo(m, p, r, len) {
  m.cyl(r, r, len, { p, r3: [0, 0, HALF_PI], c: NAV.hull, m: 0.4, ro: 0.45, seg: 10 });
  m.sphere(r, { p: [p[0] + len / 2, p[1], p[2]], c: NAV.orange, m: 0.1, ro: 0.55, seg: 10, segV: 6 });
  m.cyl(r + 0.006, r + 0.006, 0.04, { p: [p[0] + len * 0.25, p[1], p[2]], r3: [0, 0, HALF_PI], c: NAV.navy, m: 0.5, ro: 0.45, seg: 10 });
  m.cone(r, 0.12, { p: [p[0] - len / 2 - 0.06, p[1], p[2]], r3: [0, 0, HALF_PI], c: NAV.navyDark, m: 0.5, ro: 0.5, seg: 10 });
  m.box(0.08, r * 3.2, 0.012, { p: [p[0] - len / 2 + 0.02, p[1], p[2]], c: NAV.navyDark, m: 0.5, ro: 0.5, bevel: 0 });
  m.box(0.08, 0.012, r * 3.2, { p: [p[0] - len / 2 + 0.02, p[1], p[2]], c: NAV.navyDark, m: 0.5, ro: 0.5, bevel: 0 });
}

/** Torpedo Battery: angled tubes on a rotating deck mount (mode `torpedo`). */
function torpedoRig(tier, mat, spec) {
  const key = spec || tier;
  const twin = spec === 'a', big = spec === 'b';
  const R = big ? 0.21 : twin ? 0.12 : 0.13;
  const Lf = big ? 0.95 : tier >= 2 ? 0.82 : 0.76, Lb = big ? 0.72 : 0.55;
  const cx = twin ? 0.39 : R + 0.09;
  const pivotY = big ? 0.5 : 0.42;
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('tb-torp-base-' + key, (m) => {
        navalPad(m, { bollards: [[1, 1], [-1, 1], [1, -1]] });
        m.cyl(0.6, 0.66, 0.1, { p: [0, 0.27, 0], c: NAV.navy, m: 0.5, ro: 0.5, seg: 20 });
        m.torus(0.6, 0.022, { p: [0, 0.32, 0], r3: [HALF_PI, 0, 0], c: PAL.darkSteel, m: 0.9, ro: 0.35, seg: 24, segT: 4 });
        // reload cradle with spare torpedoes across the back edge
        m.sym((sg) => m.box(0.07, 0.08, 0.2, { p: [sg * 0.2, 0.26, -0.79], c: NAV.navyDark, m: 0.5, ro: 0.5, bevel: 0.01 }));
        for (let i = 0; i < (tier >= 2 ? 2 : 1); i++) spareTorpedo(m, [-0.02, 0.33 + i * 0.125, -0.79], 0.06, 0.52);
        if (tier >= 2) {
          // sonar dome on its pedestal
          m.cyl(0.09, 0.12, 0.16, { p: [-0.62, 0.3, -0.62], c: NAV.navy, m: 0.5, ro: 0.5, seg: 10 });
          m.sphere(0.19, { p: [-0.62, 0.5, -0.62], s: [1, 0.9, 1], c: NAV.radome, m: 0.1, ro: 0.45, seg: 14, segV: 10 });
          m.cyl(0.182, 0.182, 0.035, { p: [-0.62, 0.43, -0.62], c: NAV.orange, m: 0.1, ro: 0.6, seg: 14 });
          m.sphere(0.025, { p: [-0.62, 0.68, -0.62], c: NAV.teal, m: 0, ro: 0.3, e: 3, seg: 6, segV: 4 });
        }
      }),
      mat
    )
  );
  const yaw = new THREE.Group();
  yaw.position.y = 0.32;
  root.add(yaw);
  yaw.add(
    mesh(
      cached('tb-torp-mount-' + key, (m) => {
        m.cyl(0.6, 0.6, 0.05, { p: [0, 0.025, 0], c: NAV.navyDark, m: 0.5, ro: 0.5, seg: 20 });
        m.cyl(0.54, 0.58, 0.06, { p: [0, 0.08, 0], c: NAV.hull, m: 0.4, ro: 0.5, seg: 20 });
        m.box(twin ? 0.6 : R * 2 + 0.06, pivotY - R - 0.06, 0.5, { p: [0, 0.11 + (pivotY - R - 0.06) / 2, -0.04], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.03 });
        // cradle cheeks
        m.sym((sg) => {
          m.extrudeX([[-0.32, 0], [0.34, 0], [0.2, pivotY - 0.1], [-0.22, pivotY - 0.1]], 0.06, { p: [sg * cx, 0.1, 0], c: NAV.hullLight, m: 0.35, ro: 0.5, bevel: 0.015 });
          lamp(m, 0.012, 0.03, 0.2, [sg * (cx + 0.04), 0.24, 0.02]);
        });
        // fire-control cab
        m.box(0.22, 0.2, 0.22, { p: [-0.34, 0.21, -0.4], c: NAV.hullLight, m: 0.35, ro: 0.5, bevel: 0.03 });
        m.box(0.16, 0.06, 0.02, { p: [-0.34, 0.25, -0.285], c: NAV.glass, m: 0.4, ro: 0.2, bevel: 0 });
        lamp(m, 0.1, 0.02, 0.01, [-0.34, 0.25, -0.272]);
        m.cyl(0.01, 0.014, 0.4, { p: [-0.4, 0.5, -0.46], c: NAV.navyDark, m: 0.7, ro: 0.4, seg: 5 });
        navStrip(m, 0.44, 0.04, 0.02, { p: [0, 0.08, 0.59] });
        if (tier >= 2) m.box(0.08, 0.05, 0.5, { p: [0.36, 0.135, -0.1], c: NAV.navyDark, m: 0.5, ro: 0.5, bevel: 0 }); // cable run
        if (big) {
          // gas-generator blocks for the rocket motor
          m.sym((sg) => {
            m.box(0.12, 0.22, 0.4, { p: [sg * 0.44, 0.22, -0.2], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.03 });
            navStrip(m, 0.3, 0.03, 0.02, { p: [sg * 0.505, 0.26, -0.2], axis: 'z' });
          });
        }
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, pivotY, 0.02);
  pitch.rotation.x = big ? 0.08 : 0.13; // tubes angled down at the water
  yaw.add(pitch);
  const xs = twin ? [-0.19, 0.19] : [0];
  const muzzles = [], recoil = [], torpedoes = [];
  if (twin) {
    pitch.add(
      mesh(
        cached('tb-torp-clamps', (m) => {
          for (const z of [0.18, -0.3]) m.box(0.66, 0.29, 0.06, { p: [0, 0, z], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.02 });
        }),
        mat
      )
    );
  }
  for (const x of xs) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    g.add(
      mesh(
        cached('tb-torp-tube-' + key, (m) => {
          torpedoTube(m, R, Lf, Lb, big ? 4 : 3);
          if (tier >= 2 && !big) m.sym((sg) => {
            m.cyl(0.03, 0.03, 0.28, { p: [sg * (R + 0.03), -0.05, Lf - 0.28], r3: RZ, c: NAV.hullLight, m: 0.3, ro: 0.5, seg: 8 });
            m.sphere(0.03, { p: [sg * (R + 0.03), -0.05, Lf - 0.14], c: NAV.teal, m: 0, ro: 0.3, e: 2.2, seg: 6, segV: 4 });
          });
          if (big) m.cyl(R - 0.02, R + 0.07, 0.2, { p: [0, 0, -Lb - 0.12], r3: RZ, c: PAL.darkSteel, m: 0.85, ro: 0.4, seg: 16 }); // rocket nozzle flare
        }),
        mat
      )
    );
    // the loaded weapon, visible in the tube mouth
    const nose = mesh(
      cached('tb-torp-nose-' + (big ? 'b' : R), (m) => {
        if (big) {
          m.cone(R - 0.045, 0.32, { p: [0, 0, 0.06], r3: RZ, c: NAV.hull, m: 0.4, ro: 0.45, seg: 14 });
          m.cyl(R - 0.04, R - 0.04, 0.04, { p: [0, 0, -0.08], r3: RZ, c: NAV.orange, m: 0.1, ro: 0.6, seg: 14 });
          m.cyl(0.045, 0.045, 0.02, { p: [0, 0, 0.22], r3: RZ, c: NAV.navyDark, m: 0.6, ro: 0.4, seg: 8 });
        } else m.sphere(R - 0.03, { r3: RZ, thetaLen: HALF_PI, c: NAV.hullLight, m: 0.3, ro: 0.45, seg: 12, segV: 5 });
      }),
      mat,
      false
    );
    nose.position.z = Lf;
    g.add(nose);
    torpedoes.push(nose);
    const mz = new THREE.Object3D();
    mz.position.set(0, 0, Lf + (big ? 0.3 : 0.08));
    g.add(mz);
    muzzles.push(mz);
    recoil.push(g);
  }
  return { root, yaw, pitch, muzzles, recoil, torpedoes, topY: big ? 1.35 : 1.2, recoilDist: big ? 0.2 : 0.12, fixedPitch: true };
}

// ---------------------------------------------------------------------------
/** Harpoon Launcher: angled box cells with sleek naval missiles (sam / swarm). */
function harpoonRig(tier, mat, spec) {
  const key = spec || tier;
  const swarm = spec === 'b', skim = spec === 'a';
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('tb-harp-base-' + tier, (m) => {
        navalPad(m, { bollards: [[1, 1], [-1, 1], [-1, -1]] });
        m.extrudeY(oct(0.52, 0.15), 0.16, { p: [0, 0.22, 0], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.02 });
        m.cyl(0.3, 0.36, 0.26, { p: [0, 0.5, 0], c: NAV.hull, m: 0.45, ro: 0.5, seg: 14 });
        m.torus(0.315, 0.012, { p: [0, 0.6, 0], r3: [HALF_PI, 0, 0], c: NAV.teal, m: 0, ro: 0.3, e: 2, seg: 16, segT: 4 });
        // radar mast (rear right)
        m.box(0.2, 0.22, 0.2, { p: [0.62, 0.33, -0.62], r3: [0, Math.PI / 4, 0], c: NAV.hullLight, m: 0.35, ro: 0.5, bevel: 0.025 });
        m.cyl(0.028, 0.04, 0.82, { p: [0.62, 0.85, -0.62], c: NAV.navy, m: 0.6, ro: 0.4, seg: 8 });
        m.box(0.26, 0.02, 0.02, { p: [0.62, 1.0, -0.62], r3: [0, -Math.PI / 4, 0], c: NAV.navy, m: 0.6, ro: 0.4, bevel: 0 });
        m.sphere(0.025, { p: [0.53, 1.0, -0.71], c: NAV.orange, m: 0, ro: 0.3, e: 2.5, seg: 6, segV: 4 });
        // reload canisters stowed on the left edge
        for (let i = 0; i < (tier >= 2 ? 2 : 1); i++) {
          m.box(0.15, 0.15, 0.6, { p: [-0.72, 0.3 + i * 0.16, 0], c: NAV.hullLight, m: 0.3, ro: 0.5, bevel: 0.015 });
          m.box(0.16, 0.16, 0.04, { p: [-0.72, 0.3 + i * 0.16, 0.29], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0 });
          m.box(0.16, 0.16, 0.04, { p: [-0.72, 0.3 + i * 0.16, -0.29], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0 });
        }
      }),
      mat
    )
  );
  const radar = new THREE.Group();
  radar.position.set(0.62, 1.27, -0.62);
  root.add(radar);
  radar.add(
    mesh(
      cached('tb-harp-radar', (m) => {
        m.box(0.38, 0.11, 0.035, { p: [0, 0.03, 0.03], c: NAV.radome, m: 0.2, ro: 0.45, bevel: 0.01 });
        m.box(0.32, 0.07, 0.02, { p: [0, 0.03, 0.055], c: NAV.navy, m: 0.4, ro: 0.4, bevel: 0 });
        m.cyl(0.03, 0.035, 0.07, { c: NAV.navyDark, m: 0.7, ro: 0.4, seg: 8 });
      }),
      mat
    )
  );
  // cell layout: [x, y, live]
  const c = swarm ? 0.15 : 0.17, Lc = skim ? 1.1 : 0.95;
  let pods;
  if (skim) pods = [{ x: -0.31, cells: [[0, -0.09, 1], [0, 0.09, 1]] }, { x: 0.31, cells: [[0, -0.09, 1], [0, 0.09, 1]] }];
  else if (tier >= 2 && !swarm) pods = [{ x: 0, cells: [[-0.09, -0.09, 1], [0.09, -0.09, 1], [-0.09, 0.09, 1], [0.09, 0.09, 0]] }];
  else pods = [{ x: 0, cells: [[-0.09, 0, 1], [0.09, 0, 1]] }];
  const podW = swarm ? 0.72 : skim ? c + 0.02 : 0.38;
  const yaw = new THREE.Group();
  yaw.position.y = 0.63;
  root.add(yaw);
  const pivotY = swarm ? 0.5 : 0.4;
  yaw.add(
    mesh(
      cached('tb-harp-yaw-' + key, (m) => {
        m.box(0.48, 0.18, 0.48, { p: [0, 0.09, 0], c: NAV.hull, m: 0.45, ro: 0.5, bevel: 0.04 });
        if (skim) {
          // central pylon carrying both pods + fire-control radome
          m.box(0.18, pivotY, 0.3, { p: [0, pivotY / 2 + 0.1, -0.02], c: NAV.hullLight, m: 0.35, ro: 0.5, bevel: 0.03 });
          m.box(0.5, 0.08, 0.14, { p: [0, pivotY, 0], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.02 });
          m.cyl(0.05, 0.06, 0.12, { p: [0, pivotY + 0.14, -0.1], c: NAV.navy, m: 0.5, ro: 0.5, seg: 8 });
          m.sphere(0.13, { p: [0, pivotY + 0.28, -0.1], c: NAV.radome, m: 0.1, ro: 0.45, seg: 14, segV: 10 });
          m.cyl(0.133, 0.133, 0.025, { p: [0, pivotY + 0.22, -0.1], c: NAV.orange, m: 0.1, ro: 0.6, seg: 14 });
        } else {
          const ax = podW / 2 + 0.045;
          m.sym((sg) => {
            m.extrudeX([[-0.2, 0], [0.18, 0], [0.1, pivotY + 0.02], [-0.1, pivotY + 0.02]], 0.07, { p: [sg * ax, 0.1, 0], c: NAV.hullLight, m: 0.35, ro: 0.5, bevel: 0.015 });
            lamp(m, 0.012, 0.12, 0.03, [sg * (ax + 0.04), 0.26, 0.0]);
          });
        }
        m.box(0.3, 0.16, 0.14, { p: [0, 0.2, -0.3], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.02 });
        lamp(m, 0.18, 0.025, 0.01, [0, 0.24, -0.375]);
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, pivotY, 0);
  pitch.rotation.x = swarm ? -0.6 : -0.35;
  yaw.add(pitch);
  const muzzles = [], recoil = [], missiles = [];
  if (swarm) {
    // Swarm Cells: a 4x4 vertical-launch block of micro-missiles
    const pod = new THREE.Group();
    pitch.add(pod);
    pod.add(
      mesh(
        cached('tb-harp-vls', (m) => {
          m.box(0.7, 0.7, 0.68, { c: NAV.hullLight, m: 0.3, ro: 0.5, bevel: 0.04 });
          m.box(0.73, 0.73, 0.05, { p: [0, 0, 0.33], c: NAV.navy, m: 0.5, ro: 0.45, bevel: 0.01 });
          for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) m.box(0.13, 0.13, 0.012, { p: [(k - 1.5) * 0.165, (r - 1.5) * 0.165, 0.36], c: PAL.black, m: 0.3, ro: 0.5, bevel: 0 });
          m.sym((sg) => m.box(0.04, 0.5, 0.5, { p: [sg * 0.37, 0, -0.04], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.01 }));
          navStrip(m, 0.56, 0.012, 0.05, { p: [0, 0.356, 0.2], stripe: 0.07 });
          m.box(0.5, 0.1, 0.06, { p: [0, -0.2, -0.36], c: PAL.darkSteel, m: 0.8, ro: 0.45, bevel: 0.01 });
        }),
        mat
      )
    );
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) {
        const x = (k - 1.5) * 0.165, y = (r - 1.5) * 0.165;
        const mz = new THREE.Object3D();
        mz.position.set(x, y, 0.42);
        pod.add(mz);
        muzzles.push(mz);
        const tip = mesh(
          cached('tb-harp-micro', (m) => {
            m.cone(0.04, 0.1, { r3: RZ, c: NAV.hullLight, m: 0.3, ro: 0.45, seg: 6 });
            m.cone(0.018, 0.03, { p: [0, 0, 0.04], r3: RZ, c: NAV.orange, m: 0.1, ro: 0.5, seg: 6 });
          }),
          mat,
          false
        );
        tip.position.set(x, y, 0.4);
        pod.add(tip);
        missiles.push(tip);
      }
    recoil.push(pod);
  } else {
    const front = 0.05 + Lc / 2;
    const podList = [];
    for (const pd of pods) {
      const pod = new THREE.Group();
      pod.position.x = pd.x;
      pitch.add(pod);
      pod.add(
        mesh(
          cached('tb-harp-pod-' + key, (m) => {
            for (const [x, y, live] of pd.cells) {
              m.box(c, c, Lc, { p: [x, y, 0.05], c: NAV.hullLight, m: 0.3, ro: 0.5, bevel: 0.014 });
              m.box(c + 0.014, c + 0.014, 0.045, { p: [x, y, front - 0.03], c: NAV.navy, m: 0.5, ro: 0.45, bevel: 0 });
              m.box(c + 0.014, c + 0.014, 0.05, { p: [x, y, 0.08 - Lc / 2], c: NAV.navy, m: 0.5, ro: 0.45, bevel: 0 });
              if (live) m.box(c - 0.04, c - 0.04, 0.01, { p: [x, y, front + 0.002], c: PAL.black, m: 0.3, ro: 0.5, bevel: 0 });
              else {
                m.box(c - 0.02, c - 0.02, 0.02, { p: [x, y, front], c: NAV.navyDark, m: 0.5, ro: 0.45, bevel: 0 });
                lamp(m, 0.05, 0.014, 0.01, [x, y, front + 0.014], { c: NAV.orange, e: 1.5 });
              }
            }
            const top = Math.max(...pd.cells.map((q) => q[1])) + c / 2 + 0.007;
            const w = skim ? c : 0.34;
            navStrip(m, w * 0.85, 0.012, 0.05, { p: [0, top, front - 0.2], stripe: 0.05 });
            if (skim) m.box(c + 0.04, 0.03, 0.26, { p: [0, Math.min(...pd.cells.map((q) => q[1])) - c / 2 - 0.02, -0.25], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.01 });
          }),
          mat
        )
      );
      podList.push({ pod, pd });
      recoil.push(pod);
    }
    // muzzles / visible missiles, alternating pods so a salvo ripples left-right
    const nCells = Math.max(...pods.map((p) => p.cells.length));
    for (let i = 0; i < nCells; i++)
      for (const { pod, pd } of podList) {
        const cell = pd.cells[i];
        if (!cell || !cell[2]) continue;
        const [x, y] = cell;
        const mz = new THREE.Object3D();
        mz.position.set(x, y, front + 0.06);
        pod.add(mz);
        muzzles.push(mz);
        const tip = mesh(
          cached('tb-harp-missile', (m) => {
            m.lathe([[0.055, -0.12], [0.055, 0], [0.052, 0.05], [0.04, 0.105], [0.022, 0.15], [0, 0.172]], { r3: RZ, c: NAV.hullLight, m: 0.3, ro: 0.4, seg: 10 });
            m.cone(0.025, 0.05, { p: [0, 0, 0.15], r3: RZ, c: 0x2a3644, m: 0.4, ro: 0.4, seg: 8 });
            m.cyl(0.057, 0.057, 0.02, { p: [0, 0, 0.0], r3: RZ, c: NAV.orange, m: 0.1, ro: 0.5, seg: 10 });
          }),
          mat,
          false
        );
        tip.position.set(x, y, front - 0.07);
        pod.add(tip);
        missiles.push(tip);
      }
  }
  return { root, yaw, pitch, muzzles, recoil, missiles, radar, topY: 1.45, recoilDist: 0.06, fixedPitch: pitch.rotation.x };
}

// ---------------------------------------------------------------------------
/** Plasma Mortar: short fat containment barrel with magenta/cyan rings (howitzer / cluster). */
function plasmaRig(tier, mat, spec) {
  const key = spec || tier;
  const twin = spec === 'a', scatter = spec === 'b';
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('tb-plas-base-' + tier, (m) => {
        navalPad(m, { bollards: [[1, 1], [-1, 1]] });
        m.cyl(0.74, 0.8, 0.12, { p: [0, 0.28, 0], c: NAV.navy, m: 0.5, ro: 0.5, seg: 20 });
        m.torus(0.73, 0.028, { p: [0, 0.345, 0], r3: [HALF_PI, 0, 0], c: PAL.darkSteel, m: 0.9, ro: 0.35, seg: 24, segT: 5 });
        // plasma cell rack (rear right)
        for (let i = 0; i < 3; i++) {
          const a = (3 * Math.PI) / 4 + (i - 1) * 0.17;
          const x = Math.sin(a) * 0.88, z = Math.cos(a) * 0.88;
          m.cyl(0.055, 0.055, 0.24, { p: [x, 0.34, z], c: NAV.hullLight, m: 0.3, ro: 0.5, seg: 10 });
          m.cyl(0.058, 0.058, 0.04, { p: [x, 0.37, z], c: NAV.magenta, m: 0, ro: 0.3, e: 2, seg: 10 });
          m.cyl(0.045, 0.056, 0.03, { p: [x, 0.475, z], c: NAV.navy, m: 0.5, ro: 0.5, seg: 10 });
        }
        if (tier >= 2) {
          // magnetic bottle (rear left)
          const bx = -0.61, bz = -0.61;
          m.cyl(0.1, 0.13, 0.1, { p: [bx, 0.27, bz], c: NAV.navy, m: 0.5, ro: 0.5, seg: 12 });
          m.cyl(0.018, 0.018, 0.34, { p: [bx, 0.47, bz], c: NAV.hullLight, m: 0.6, ro: 0.4, seg: 6 });
          m.sphere(0.085, { p: [bx, 0.47, bz], c: NAV.magenta, m: 0, ro: 0.3, e: 2.2, seg: 12, segV: 8 });
          m.torus(0.13, 0.016, { p: [bx, 0.47, bz], r3: [HALF_PI, 0, 0], c: NAV.cyan, m: 0, ro: 0.3, e: 2, seg: 16, segT: 4 });
          m.torus(0.13, 0.016, { p: [bx, 0.47, bz], r3: [0, Math.PI / 4, 0], c: NAV.cyan, m: 0, ro: 0.3, e: 2, seg: 16, segT: 4 });
          m.cyl(0.07, 0.09, 0.05, { p: [bx, 0.665, bz], c: NAV.navy, m: 0.5, ro: 0.5, seg: 12 });
        }
      }),
      mat
    )
  );
  const yaw = new THREE.Group();
  yaw.position.y = 0.35;
  root.add(yaw);
  const cx = twin ? 0.45 : 0.31;
  yaw.add(
    mesh(
      cached('tb-plas-yaw-' + key, (m) => {
        m.cyl(0.6, 0.64, 0.12, { p: [0, 0.06, 0], c: NAV.hull, m: 0.4, ro: 0.5, seg: 18 });
        m.sym((sg) => {
          m.extrudeX([[-0.36, 0], [0.3, 0], [0.18, 0.54], [-0.12, 0.54]], 0.1, { p: [sg * cx, 0.12, 0], c: NAV.hullLight, m: 0.35, ro: 0.5, bevel: 0.02 });
          m.extrudeX([[-0.3, 0.04], [0.24, 0.04], [0.14, 0.42], [-0.1, 0.42]], 0.02, { p: [sg * (cx + 0.062), 0.12, 0], c: NAV.navy, m: 0.5, ro: 0.45, bevel: 0.006 });
          lamp(m, 0.012, 0.14, 0.03, [sg * (cx + 0.078), 0.36, 0.04]);
          strut(m, [sg * 0.12, 0.3, -0.3], [sg * (cx - 0.06), 0.5, -0.06], 0.025, { c: NAV.hullLight, m: 0.6, ro: 0.4 });
        });
        m.box(0.38, 0.26, 0.3, { p: [0, 0.27, -0.43], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.04 });
        lamp(m, 0.22, 0.03, 0.02, [0, 0.34, -0.585], { c: NAV.magenta });
        navStrip(m, 0.5, 0.04, 0.02, { p: [0, 0.08, 0.645] });
        if (scatter) {
          // droplet canister rack on the mount
          for (let i = 0; i < 3; i++) {
            m.cyl(0.05, 0.05, 0.24, { p: [0.45, 0.24, -0.38 + i * 0.12], c: NAV.hullLight, m: 0.3, ro: 0.5, seg: 8 });
            m.cyl(0.052, 0.052, 0.04, { p: [0.45, 0.3, -0.38 + i * 0.12], c: NAV.cyan, m: 0, ro: 0.3, e: 2, seg: 8 });
          }
        }
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.62, 0.02);
  pitch.rotation.x = -0.7;
  yaw.add(pitch);
  const R = twin ? 0.16 : 0.2;
  const L = twin ? 1.0 : scatter ? 0.9 : tier >= 2 ? 0.95 : 0.85;
  const xs = twin ? [-0.2, 0.2] : [0];
  const muzzles = [], recoil = [];
  for (const x of xs) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    g.add(
      mesh(
        cached('tb-plas-barrel-' + key, (m) => {
          m.box(R * 2 + 0.06, R * 2 + 0.06, 0.5, { p: [0, 0, -0.06], c: NAV.navy, m: 0.55, ro: 0.45, bevel: 0.05 });
          lamp(m, 0.07, 0.025, 0.32, [0, R + 0.035, -0.06], { c: NAV.magenta, e: 1.6 });
          m.cyl(R, R + 0.025, L, { p: [0, 0, 0.12 + L / 2], r3: RZ, c: NAV.hullLight, m: 0.35, ro: 0.45, seg: 16 });
          const nr = twin || tier >= 2 ? 3 : 2;
          for (let i = 0; i < nr; i++) {
            const z = 0.38 + (i * (L - 0.46)) / Math.max(1, nr - 1);
            m.torus(R + 0.028, 0.03, { p: [0, 0, z], c: i % 2 ? NAV.cyan : NAV.magenta, m: 0, ro: 0.3, e: 1.7, seg: 18, segT: 5 });
          }
          if (scatter) {
            // flared scatter nozzle with splitter prongs + revolving droplet magazine on top
            m.cyl(R + 0.12, R + 0.03, 0.2, { p: [0, 0, 0.12 + L + 0.08], r3: RZ, c: NAV.navyDark, m: 0.6, ro: 0.4, seg: 16 });
            m.torus(R + 0.11, 0.022, { p: [0, 0, 0.12 + L + 0.17], c: NAV.cyan, m: 0, ro: 0.3, e: 1.7, seg: 18, segT: 4 });
            m.cyl(R + 0.06, R + 0.06, 0.012, { p: [0, 0, 0.12 + L + 0.18], r3: RZ, c: PAL.black, m: 0.3, ro: 0.6, seg: 14 });
            m.cyl(R * 0.6, R * 0.6, 0.02, { p: [0, 0, 0.12 + L + 0.185], r3: RZ, c: NAV.magenta, m: 0, ro: 0.3, e: 1.5, seg: 12 });
            for (let k = 0; k < 6; k++) {
              const a = (k / 6) * Math.PI * 2;
              m.box(0.035, 0.035, 0.14, { p: [Math.cos(a) * (R + 0.1), Math.sin(a) * (R + 0.1), 0.12 + L + 0.24], c: NAV.hull, m: 0.6, ro: 0.4, bevel: 0 });
            }
            m.cyl(0.14, 0.14, 0.3, { p: [0, R + 0.18, -0.02], r3: RZ, c: NAV.navy, m: 0.55, ro: 0.45, seg: 12 });
            for (let k = 0; k < 6; k++) {
              const a = (k / 6) * Math.PI * 2;
              m.cyl(0.032, 0.032, 0.32, { p: [Math.cos(a) * 0.09, R + 0.18 + Math.sin(a) * 0.09, -0.02], r3: RZ, c: NAV.magenta, m: 0, ro: 0.3, e: 1.8, seg: 6 });
            }
          } else {
            m.cyl(R + 0.045, R + 0.03, 0.15, { p: [0, 0, 0.12 + L + 0.02], r3: RZ, c: NAV.navyDark, m: 0.6, ro: 0.4, seg: 16 });
            m.cyl(R - 0.02, R - 0.02, 0.012, { p: [0, 0, 0.12 + L + 0.094], r3: RZ, c: PAL.black, m: 0.3, ro: 0.6, seg: 14 });
            m.cyl(R * 0.5, R * 0.5, 0.02, { p: [0, 0, 0.12 + L + 0.1], r3: RZ, c: NAV.magenta, m: 0, ro: 0.3, e: 1.5, seg: 12 });
          }
        }),
        mat
      )
    );
    const mz = new THREE.Object3D();
    mz.position.set(0, 0, 0.12 + L + (scatter ? 0.32 : 0.2));
    g.add(mz);
    muzzles.push(mz);
    recoil.push(g);
  }
  return { root, yaw, pitch, muzzles, recoil, topY: 1.75, recoilDist: twin ? 0.26 : 0.3, lob: true };
}

// ---------------------------------------------------------------------------
/** Storm Pylon: lightning mast on a buoy-like hull (arc / emp). */
function teslaRig(tier, mat, spec) {
  const key = spec || tier;
  const T = Math.min(tier, 3);
  const H = 2.22 + T * 0.32;
  const legTop = H - 0.25;
  const legR = (y) => 0.3 - ((y - 0.86) / (legTop - 0.86)) * 0.2;
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('tb-tesla-' + key, (m) => {
        navalPad(m, { bollards: tier >= 2 ? [] : undefined });
        // buoy hull: off-white with navy and orange day-mark bands, rubber fender
        m.lathe([[0, 0.2], [0.5, 0.2], [0.6, 0.27], [0.645, 0.4], [0.6, 0.6], [0.48, 0.76], [0.3, 0.88], [0.16, 0.93], [0, 0.94]], { c: NAV.hullLight, m: 0.3, ro: 0.45, seg: 18 });
        m.cyl(0.626, 0.652, 0.12, { p: [0, 0.46, 0], c: NAV.navy, m: 0.5, ro: 0.45, seg: 18 });
        m.cyl(0.4, 0.492, 0.07, { p: [0, 0.79, 0], c: NAV.orange, m: 0.1, ro: 0.6, seg: 18 });
        m.torus(0.62, 0.04, { p: [0, 0.3, 0], r3: [HALF_PI, 0, 0], c: PAL.rubber, m: 0.1, ro: 0.9, seg: 20, segT: 4 });
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          lamp(m, 0.09, 0.04, 0.02, [Math.sin(a) * 0.565, 0.66, Math.cos(a) * 0.565], { r3: [0, a, 0] });
        }
        // lattice mast around a ceramic insulator column
        m.cyl(0.06, 0.08, H - 0.9, { p: [0, 0.9 + (H - 0.9) / 2, 0], c: NAV.navy, m: 0.6, ro: 0.4, seg: 8 });
        const nd = Math.floor((H - 1.35) / 0.13);
        for (let i = 0; i < nd; i++) m.cyl(0.1, 0.125, 0.055, { p: [0, 1.0 + i * 0.13, 0], c: NAV.ceramic, m: 0.05, ro: 0.25, seg: 8 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          strut(m, [Math.sin(a) * 0.3, 0.86, Math.cos(a) * 0.3], [Math.sin(a) * 0.1, legTop, Math.cos(a) * 0.1], 0.028, { r2: 0.02, c: NAV.hull, m: 0.6, ro: 0.4 });
        }
        const nc = 2 + T;
        for (let i = 0; i < nc; i++) {
          const y = 1.0 + ((i + 0.5) / nc) * (legTop - 1.15);
          m.torus(legR(y) + 0.03, 0.026, { p: [0, y, 0], r3: [HALF_PI, 0, 0], c: NAV.teal, m: 0, ro: 0.3, e: 2, seg: 16, segT: 4 });
        }
        // electrode cradle
        m.cyl(0.24, 0.1, 0.16, { p: [0, H - 0.14, 0], c: NAV.navy, m: 0.6, ro: 0.4, seg: 12 });
        if (tier >= 2) {
          // seawater grounding: electrodes on the pad corners, straps to the hull, secondary emitters
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
            const ex = Math.sin(a) * 0.86, ez = Math.cos(a) * 0.86;
            m.cyl(0.04, 0.05, 0.2, { p: [ex, 0.32, ez], c: NAV.ceramic, m: 0.05, ro: 0.25, seg: 8 });
            m.sphere(0.035, { p: [ex, 0.45, ez], c: 0xbff6ff, m: 0.2, ro: 0.2, e: 1.8, seg: 8, segV: 5 });
            strut(m, [Math.sin(a) * 0.5, 0.72, Math.cos(a) * 0.5], [ex, 0.4, ez], 0.014, { c: PAL.rubber, m: 0.1, ro: 0.8, seg: 5 });
          }
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
            const y = 1.0 + (legTop - 1.0) * 0.6;
            strut(m, [Math.sin(a) * 0.12, y, Math.cos(a) * 0.12], [Math.sin(a) * 0.4, y + 0.12, Math.cos(a) * 0.4], 0.018, { c: NAV.hull, m: 0.6, ro: 0.4 });
            m.sphere(0.045, { p: [Math.sin(a) * 0.42, y + 0.13, Math.cos(a) * 0.42], c: 0xbff6ff, m: 0.2, ro: 0.2, e: 1.6, seg: 8, segV: 5 });
          }
        }
        if (spec === 'b') {
          // pulse dish under the core
          m.cyl(0.46, 0.12, 0.14, { p: [0, H - 0.01, 0], c: NAV.navy, m: 0.55, ro: 0.4, seg: 18 });
          m.torus(0.4, 0.02, { p: [0, H + 0.065, 0], r3: [HALF_PI, 0, 0], c: 0x6aa8ff, m: 0, ro: 0.25, e: 2, seg: 22, segT: 4 });
        } else {
          const np = spec === 'a' ? 4 : 3, pr = spec === 'a' ? 0.46 : 0.3;
          for (let i = 0; i < np; i++) {
            const a = (i / np) * Math.PI * 2 + Math.PI / 6;
            strut(m, [Math.sin(a) * 0.16, H - 0.08, Math.cos(a) * 0.16], [Math.sin(a) * pr, H + 0.24, Math.cos(a) * pr], 0.022, { r2: 0.014, c: NAV.hullDark, m: 0.7, ro: 0.35 });
            m.sphere(0.03, { p: [Math.sin(a) * pr, H + 0.25, Math.cos(a) * pr], c: 0xbff6ff, m: 0.2, ro: 0.2, e: 2, seg: 6, segV: 4 });
          }
          if (spec === 'a') {
            // Tempest halo ring + extra hull band + whip antenna
            m.torus(0.46, 0.022, { p: [0, H + 0.24, 0], r3: [HALF_PI, 0, 0], c: NAV.teal, m: 0, ro: 0.3, e: 2.2, seg: 26, segT: 4 });
            m.cyl(0.6, 0.62, 0.05, { p: [0, 0.6, 0], c: NAV.navy, m: 0.5, ro: 0.45, seg: 18 });
            m.cyl(0.012, 0.018, 0.7, { p: [0.36, 1.1, -0.36], c: NAV.navyDark, m: 0.7, ro: 0.4, seg: 5 });
            m.sphere(0.03, { p: [0.36, 1.46, -0.36], c: NAV.orange, m: 0, ro: 0.3, e: 3, seg: 6, segV: 4 });
          }
        }
      }),
      mat
    )
  );
  const orbMat = new THREE.MeshStandardMaterial({ color: 0xb0f2ff, emissive: 0x3cd2ff, emissiveIntensity: 2.2, roughness: 0.15, metalness: 0.2 });
  const r = spec === 'a' ? 0.31 : tier >= 2 ? 0.28 : 0.26;
  const orb = glowMesh(sharedGeo('tb-orb-' + r, () => new THREE.SphereGeometry(r, 20, 14)), orbMat, [0, H + 0.24, 0]);
  root.add(orb);
  const mz = new THREE.Object3D();
  mz.position.y = H + 0.24;
  root.add(mz);
  const rig = { root, yaw: null, pitch: null, muzzles: [mz], recoil: [], orb, orbMat, topY: H + 0.6 };
  if (spec === 'b') {
    orbMat.color.set(0x8ab8ff);
    orbMat.emissive.set(0x2a6aff);
    orb.scale.setScalar(0.78);
    // gyroscopic pulse rings (the game spins them)
    const rings = mesh(
      cached('tb-tesla-pulse-rings', (m) => {
        m.torus(0.5, 0.026, { r3: [HALF_PI, 0, 0], c: 0x6aa8ff, m: 0, ro: 0.25, e: 1.8, seg: 28, segT: 4 });
        m.torus(0.36, 0.022, { r3: [HALF_PI + 0.75, 0, 0], c: 0x6aa8ff, m: 0, ro: 0.25, e: 1.8, seg: 22, segT: 4 });
        m.torus(0.36, 0.022, { r3: [HALF_PI - 0.75, 0, 0], c: 0x6aa8ff, m: 0, ro: 0.25, e: 1.8, seg: 22, segT: 4 });
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          m.box(0.04, 0.22, 0.12, { p: [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5], r3: [0, -a, 0], c: NAV.navy, m: 0.6, ro: 0.4, bevel: 0.01 });
        }
      }),
      mat,
      false
    );
    rings.position.y = H + 0.24;
    root.add(rings);
    rig.spinRings = rings;
  }
  return rig;
}

// ---------------------------------------------------------------------------
/** Pulse Laser: compact armoured turret with a rotating lens cluster (lance / prism). */
function pulseRig(tier, mat, spec) {
  const key = spec || tier;
  const T = spec ? 3 : tier;
  const H = spec ? 1.62 : 1.26 + tier * 0.12;
  const w = T >= 3 ? 1.06 : 1;
  const cy = H - 0.22;
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('tb-pulse-' + key, (m) => {
        navalPad(m);
        // faceted armoured drum
        m.lathe([[0, 0.2], [0.7 * w, 0.2], [0.72 * w, 0.3], [0.64 * w, 0.6], [0.5 * w, 0.72], [0, 0.72]], { r3: R8, c: NAV.hullLight, m: 0.3, ro: 0.45, seg: 8 });
        m.cyl(0.668 * w, 0.699 * w, 0.12, { p: [0, 0.46, 0], r3: R8, c: NAV.navy, m: 0.5, ro: 0.45, seg: 8 });
        for (let k = 0; k < 8; k += 2) {
          const a = (k * Math.PI) / 4;
          lamp(m, 0.2, 0.03, 0.02, [Math.sin(a) * 0.648 * w, 0.46, Math.cos(a) * 0.648 * w], { r3: [0, a, 0] });
        }
        for (let k = 0; k < 8; k++) {
          const a = Math.PI / 8 + (k * Math.PI) / 4;
          m.box(0.03, 0.3, 0.11, { p: [Math.sin(a) * 0.72 * w, 0.42, Math.cos(a) * 0.72 * w], r3: [0, a, 0], c: NAV.hull, m: 0.6, ro: 0.4, bevel: 0 });
        }
        navStrip(m, 0.5, 0.04, 0.02, { p: [0, 0.25, 0.7 * w + 0.015] });
        // upper housing + emitter throat
        m.lathe([[0, 0.72], [0.46, 0.72], [0.44, 0.9], [0.32, 1.02], [0, 1.04]], { r3: R8, c: NAV.hull, m: 0.4, ro: 0.45, seg: 8 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
          strut(m, [Math.sin(a) * 0.26, 0.97, Math.cos(a) * 0.26], [Math.sin(a) * 0.17, cy + 0.02, Math.cos(a) * 0.17], 0.025, { c: NAV.navy, m: 0.6, ro: 0.4 });
        }
        m.torus(0.37, 0.014, { p: [0, 1.1, 0], r3: [HALF_PI, 0, 0], c: NAV.hullLight, m: 0.5, ro: 0.4, seg: 24, segT: 3 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          m.box(0.02, 0.13, 0.02, { p: [Math.sin(a) * 0.37, 1.035, Math.cos(a) * 0.37], c: NAV.hullLight, m: 0.5, ro: 0.4, bevel: 0 });
        }
        m.cyl(0.12, 0.2, 0.1, { p: [0, cy, 0], c: NAV.navyDark, m: 0.6, ro: 0.4, seg: 12 });
        m.torus(0.13, 0.015, { p: [0, cy + 0.06, 0], r3: [HALF_PI, 0, 0], c: NAV.teal, m: 0, ro: 0.3, e: 2.2, seg: 14, segT: 4 });
        m.cyl(0.045, 0.045, 0.2, { p: [0, cy + 0.12, 0], c: NAV.navy, m: 0.6, ro: 0.4, seg: 8 });
        // rear radome
        m.cyl(0.05, 0.06, 0.12, { p: [0, 1.02, -0.36], c: NAV.navy, m: 0.5, ro: 0.5, seg: 8 });
        m.sphere(0.1, { p: [0, 1.12, -0.36], c: NAV.radome, m: 0.1, ro: 0.45, seg: 12, segV: 8 });
        if (T >= 2) {
          // free-electron undulators + coolant feeds
          m.sym((sg) => {
            for (let i = 0; i < 6; i++) m.box(0.1, 0.11, 0.1, { p: [sg * 0.8, 0.31, -0.3 + i * 0.12], c: i % 2 ? NAV.teal : NAV.navy, m: i % 2 ? 0 : 0.5, ro: 0.35, e: i % 2 ? 1.6 : 0, bevel: 0.01 });
            m.box(0.14, 0.04, 0.76, { p: [sg * 0.8, 0.245, 0], c: NAV.navyDark, m: 0.5, ro: 0.5, bevel: 0 });
            strut(m, [sg * 0.8, 0.37, 0], [sg * 0.42, 0.86, 0], 0.03, { c: NAV.hullLight, m: 0.6, ro: 0.4 });
          });
        }
        if (spec === 'a') {
          // heat exchanger stacks for the twin emitters
          m.sym((sg) => {
            m.cyl(0.08, 0.1, 0.5, { p: [sg * 0.56, 0.47, -0.56], c: NAV.hull, m: 0.5, ro: 0.45, seg: 10 });
            m.cyl(0.085, 0.085, 0.04, { p: [sg * 0.56, 0.68, -0.56], c: NAV.orange, m: 0.1, ro: 0.6, seg: 10 });
          });
        }
        if (spec === 'b') {
          // refractor ring on three posts
          m.torus(0.5, 0.03, { p: [0, H + 0.08, 0], r3: [HALF_PI, 0, 0], c: NAV.hullLight, m: 0.5, ro: 0.4, seg: 26, segT: 5 });
          m.torus(0.5, 0.012, { p: [0, H + 0.115, 0], r3: [HALF_PI, 0, 0], c: 0xc890ff, m: 0, ro: 0.3, e: 2, seg: 26, segT: 3 });
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            strut(m, [Math.sin(a) * 0.4, 0.86, Math.cos(a) * 0.4], [Math.sin(a) * 0.5, H + 0.06, Math.cos(a) * 0.5], 0.025, { c: NAV.navy, m: 0.6, ro: 0.4 });
          }
        }
      }),
      mat
    )
  );
  const orbMat = new THREE.MeshStandardMaterial({ color: 0xffe2b8, emissive: 0xff8a2a, emissiveIntensity: 1.2, roughness: 0.1, metalness: 0.1 });
  const orb = new THREE.Group(); // the lens carousel turns slowly (the game spins `orb`)
  orb.position.y = H;
  root.add(orb);
  let mzY = H;
  if (spec === 'a') {
    orb.add(
      mesh(
        cached('tb-pulse-twin', (m) => {
          m.box(0.86, 0.07, 0.14, { c: NAV.navy, m: 0.55, ro: 0.45, bevel: 0.02 });
          m.sym((sg) => {
            m.cyl(0.13, 0.1, 0.2, { p: [sg * 0.36, 0.05, 0], c: NAV.hullLight, m: 0.35, ro: 0.45, seg: 12 });
            m.torus(0.12, 0.014, { p: [sg * 0.36, 0.15, 0], r3: [HALF_PI, 0, 0], c: NAV.teal, m: 0, ro: 0.3, e: 2.2, seg: 14, segT: 4 });
          });
          m.cyl(0.08, 0.1, 0.08, { p: [0, 0.05, 0], c: NAV.navyDark, m: 0.6, ro: 0.4, seg: 10 });
        }),
        mat
      )
    );
    const big = sharedGeo('tb-lens-0.12', () => new THREE.IcosahedronGeometry(0.12, 0));
    orb.add(glowMesh(big, orbMat, [-0.36, 0.2, 0], [1, 1.2, 1]));
    orb.add(glowMesh(big, orbMat, [0.36, 0.2, 0], [1, 1.2, 1]));
    orb.add(glowMesh(sharedGeo('tb-lens-0.09', () => new THREE.IcosahedronGeometry(0.09, 0)), orbMat, [0, 0.14, 0]));
    mzY = H + 0.14;
  } else if (spec === 'b') {
    orbMat.color.set(0xe8b0ff);
    orbMat.emissive.set(0xa040ff);
    orb.add(
      mesh(
        cached('tb-pulse-refractor', (m) => {
          m.torus(0.34, 0.018, { p: [0, -0.02, 0], r3: [HALF_PI, 0, 0], c: NAV.navy, m: 0.6, ro: 0.4, seg: 20, segT: 4 });
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            m.box(0.3, 0.025, 0.035, { p: [Math.sin(a) * 0.17, -0.02, Math.cos(a) * 0.17], r3: [0, a + HALF_PI, 0], c: NAV.hull, m: 0.6, ro: 0.4, bevel: 0 });
          }
        }),
        mat
      )
    );
    orb.add(glowMesh(sharedGeo('tb-prism-0.2', () => new THREE.OctahedronGeometry(0.2, 0)), orbMat, [0, 0.12, 0], [1, 1.9, 1]));
    const sat = sharedGeo('tb-prism-0.09', () => new THREE.OctahedronGeometry(0.09, 0));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const s = glowMesh(sat, orbMat, [Math.sin(a) * 0.34, 0.06, Math.cos(a) * 0.34], [1, 1.8, 1]);
      s.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35);
      orb.add(s);
    }
    mzY = H + 0.12;
  } else {
    const n = tier >= 2 ? 4 : 3;
    orb.add(
      mesh(
        cached('tb-pulse-carousel-' + tier, (m) => {
          m.torus(0.33, 0.022, { p: [0, -0.04, 0], r3: [HALF_PI, 0, 0], c: NAV.navy, m: 0.6, ro: 0.4, seg: 22, segT: 4 });
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            m.box(0.3, 0.025, 0.035, { p: [Math.sin(a) * 0.165, -0.05, Math.cos(a) * 0.165], r3: [0, a + HALF_PI, 0], c: NAV.hull, m: 0.6, ro: 0.4, bevel: 0 });
            m.cyl(0.085, 0.055, 0.07, { p: [Math.sin(a) * 0.33, -0.03, Math.cos(a) * 0.33], c: NAV.navyDark, m: 0.6, ro: 0.4, seg: 8 });
          }
        }),
        mat
      )
    );
    orb.add(glowMesh(sharedGeo('tb-lens-0.2', () => new THREE.IcosahedronGeometry(0.2, 0)), orbMat, [0, 0.04, 0], [1, 1.15, 1]));
    const sr = tier >= 2 ? 0.1 : 0.09;
    const sat = sharedGeo('tb-lens-' + sr, () => new THREE.IcosahedronGeometry(sr, 0));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      orb.add(glowMesh(sat, orbMat, [Math.sin(a) * 0.33, 0.04, Math.cos(a) * 0.33]));
    }
  }
  const mz = new THREE.Object3D();
  mz.position.y = mzY;
  root.add(mz);
  return { root, yaw: null, pitch: null, muzzles: [mz], recoil: [], orb, orbMat, topY: H + (spec === 'b' ? 0.6 : 0.45) };
}

// ---------------------------------------------------------------------------
/** Rail Battery: low armoured coastal turret with twin-rail accelerators (cannon / rail). */
function railRig(tier, mat, spec) {
  const key = spec || tier;
  const T = spec ? 3 : tier;
  const spinal = spec === 'b';
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('tb-rail-base-' + T, (m) => {
        navalPad(m, { bollards: [[1, 1], [-1, 1]] });
        // faceted sea-fort casemate
        m.lathe([[0, 0.2], [0.8, 0.2], [0.8, 0.27], [0.66, 0.46], [0, 0.46]], { r3: R8, c: 0x9da2a1, m: 0.05, ro: 0.82, seg: 8 });
        m.torus(0.56, 0.028, { p: [0, 0.465, 0], r3: [HALF_PI, 0, 0], c: PAL.darkSteel, m: 0.9, ro: 0.35, seg: 24, segT: 5 });
        for (const k of [0, 2, 6]) {
          const a = (k * Math.PI) / 4;
          lamp(m, 0.26, 0.025, 0.02, [Math.sin(a) * 0.69, 0.365, Math.cos(a) * 0.69], { r3: [-0.635, a, 0], order: 'YXZ' });
        }
        if (T >= 2) {
          // capacitor cabinets on the rear diagonals
          m.sym((sg) => {
            m.box(0.24, 0.3, 0.24, { p: [sg * 0.66, 0.37, -0.66], r3: [0, Math.PI / 4, 0], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.03 });
            lamp(m, 0.12, 0.03, 0.02, [sg * 0.748, 0.42, -0.748], { r3: [0, sg * ((3 * Math.PI) / 4), 0] });
            m.box(0.2, 0.03, 0.2, { p: [sg * 0.66, 0.535, -0.66], r3: [0, Math.PI / 4, 0], c: NAV.hull, m: 0.5, ro: 0.5, bevel: 0.01 });
          });
        }
      }),
      mat
    )
  );
  const yaw = new THREE.Group();
  yaw.position.y = 0.47;
  root.add(yaw);
  const w = T >= 3 ? 1.0 : 0.9, L = T >= 3 ? 1.08 : 1.0;
  yaw.add(
    mesh(
      cached('tb-rail-turret-' + key, (m) => {
        m.extrudeX([[-0.6 * L, 0], [0.46 * L, 0], [0.62 * L, 0.12], [0.5 * L, 0.3], [-0.36 * L, 0.34], [-0.62 * L, 0.18]], w, { c: NAV.hullLight, m: 0.35, ro: 0.5, bevel: 0.04 });
        m.sym((sg) => m.extrudeX([[-0.52 * L, 0.04], [0.42 * L, 0.04], [0.54 * L, 0.13], [0.44 * L, 0.25], [-0.32 * L, 0.28], [-0.54 * L, 0.16]], 0.04, { p: [sg * (w / 2 + 0.015), 0, 0], c: NAV.navy, m: 0.5, ro: 0.45, bevel: 0.008 }));
        m.box(w * 0.55, 0.035, 0.34, { p: [0, 0.385, -0.12], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.01 });
        m.box(spinal ? 0.48 : T >= 2 ? 0.64 : 0.44, 0.24, 0.16, { p: [0, 0.19, 0.5 * L + 0.04], c: NAV.hull, m: 0.45, ro: 0.45, bevel: 0.04 });
        navStrip(m, w * 0.6, 0.04, 0.02, { p: [0, 0.07, 0.56 * L + 0.04] });
        // periscope
        m.box(0.12, 0.08, 0.1, { p: [0.26, 0.42, 0.1], c: NAV.navyDark, m: 0.5, ro: 0.45, bevel: 0.015 });
        lamp(m, 0.08, 0.03, 0.02, [0.26, 0.43, 0.155]);
        if (T >= 2) {
          m.cyl(0.025, 0.03, 0.3, { p: [-0.26, 0.52, -0.26], c: NAV.navy, m: 0.6, ro: 0.4, seg: 6 });
          m.sphere(0.085, { p: [-0.26, 0.7, -0.26], c: NAV.radome, m: 0.1, ro: 0.45, seg: 12, segV: 8 });
          m.sphere(0.02, { p: [-0.26, 0.8, -0.26], c: NAV.teal, m: 0, ro: 0.3, e: 3, seg: 6, segV: 4 });
        }
        if (T >= 3) m.sym((sg) => m.extrudeX([[-0.5, 0], [0.5, 0], [0.42, 0.22], [-0.42, 0.22]], 0.04, { p: [sg * (w / 2 + 0.07), 0.03, 0], c: NAV.hull, m: 0.45, ro: 0.45, bevel: 0.01 }));
        if (spinal) {
          // rear capacitor bank feeding the spinal rail
          m.box(0.64, 0.2, 0.3, { p: [0, 0.44, -0.42], c: NAV.navy, m: 0.5, ro: 0.5, bevel: 0.03 });
          for (let i = 0; i < 3; i++) {
            m.cyl(0.065, 0.065, 0.14, { p: [-0.2 + i * 0.2, 0.6, -0.42], c: NAV.hullLight, m: 0.35, ro: 0.45, seg: 10 });
            m.cyl(0.068, 0.068, 0.03, { p: [-0.2 + i * 0.2, 0.62, -0.42], c: NAV.teal, m: 0, ro: 0.3, e: 2, seg: 10 });
          }
        }
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, 0.2, 0.5 * L + 0.1);
  yaw.add(pitch);
  const muzzles = [], recoil = [];
  const xs = spinal ? [0] : spec === 'a' ? [-0.18, 0.18] : T >= 2 ? [-0.15, 0.15] : [0];
  for (const x of xs) {
    const g = new THREE.Group();
    g.position.x = x;
    pitch.add(g);
    let Lg;
    if (spinal) {
      Lg = 1.95;
      g.add(
        mesh(
          cached('tb-rail-spinal', (m) => {
            m.box(0.34, 0.28, 0.46, { p: [0, 0, 0.05], c: NAV.navy, m: 0.55, ro: 0.45, bevel: 0.04 });
            lamp(m, 0.2, 0.03, 0.3, [0, 0.145, 0.05], { e: 1.6 });
            m.sym((sg) => m.box(0.07, 0.17, Lg, { p: [sg * 0.08, 0, Lg / 2 + 0.2], c: NAV.hull, m: 0.75, ro: 0.3, bevel: 0.015 }));
            lamp(m, 0.03, 0.06, Lg - 0.2, [0, 0, Lg / 2 + 0.22]);
            for (let i = 0; i < 5; i++) m.torus(0.17, 0.024, { p: [0, 0, 0.5 + i * 0.33], c: NAV.teal, m: 0, ro: 0.25, e: 2.2, seg: 14, segT: 4 });
            for (const z of [0.34, 1.0, 1.66]) m.box(0.26, 0.22, 0.05, { p: [0, 0, z], c: NAV.hullLight, m: 0.4, ro: 0.45, bevel: 0.012 });
            m.box(0.27, 0.225, 0.025, { p: [0, 0, Lg + 0.05], c: NAV.orange, m: 0.1, ro: 0.6, bevel: 0 });
            m.sym((sg) => m.box(0.08, 0.19, 0.1, { p: [sg * 0.08, 0, Lg + 0.22], c: NAV.navyDark, m: 0.6, ro: 0.4, bevel: 0.015 }));
          }),
          mat
        )
      );
    } else {
      Lg = spec === 'a' ? 1.35 : T >= 2 ? 1.2 : 1.1;
      const heavy = spec === 'a';
      g.add(
        mesh(
          cached('tb-rail-gun-' + key, (m) => {
            m.box(0.22, 0.2, 0.32, { p: [0, 0, 0.02], c: NAV.navy, m: 0.55, ro: 0.45, bevel: 0.03 });
            m.sym((sg) => m.box(0.045, 0.11, Lg, { p: [sg * 0.052, 0, Lg / 2 + 0.1], c: NAV.hull, m: 0.75, ro: 0.3, bevel: 0.01 }));
            lamp(m, 0.022, 0.04, Lg - 0.12, [0, 0, Lg / 2 + 0.12], { e: 1.8 });
            for (let i = 0; i < 3; i++) m.box(0.17, 0.15, 0.05, { p: [0, 0, 0.34 + (i * (Lg - 0.42)) / 2], c: NAV.hullLight, m: 0.4, ro: 0.45, bevel: 0.012 });
            m.box(0.175, 0.155, 0.025, { p: [0, 0, Lg - 0.02], c: NAV.orange, m: 0.1, ro: 0.6, bevel: 0 });
            m.sym((sg) => m.box(0.055, 0.13, 0.08, { p: [sg * 0.055, 0, Lg + 0.12], c: NAV.navyDark, m: 0.6, ro: 0.4, bevel: 0.012 }));
            if (heavy) m.box(0.19, 0.035, Lg * 0.55, { p: [0, 0.075, 0.1 + Lg * 0.3], c: NAV.hullLight, m: 0.4, ro: 0.45, bevel: 0.01 });
          }),
          mat
        )
      );
    }
    const mz = new THREE.Object3D();
    mz.position.set(0, 0, Lg + (spinal ? 0.32 : 0.2));
    g.add(mz);
    muzzles.push(mz);
    recoil.push(g);
  }
  return { root, yaw, pitch, muzzles, recoil, topY: 1.25, recoilDist: spinal ? 0.35 : 0.22 };
}

Object.assign(TOWER_BUILDERS, {
  coil: (tier, mat) => coilRig(tier, mat, tier >= 3 ? 'a' : undefined),
  torpedo: (tier, mat) => torpedoRig(tier, mat, tier >= 3 ? 'a' : undefined),
  harpoon: (tier, mat) => harpoonRig(tier, mat, tier >= 3 ? 'a' : undefined),
  plasma: (tier, mat) => plasmaRig(tier, mat, tier >= 3 ? 'a' : undefined),
  tesla: (tier, mat) => teslaRig(tier, mat, tier >= 3 ? 'a' : undefined),
  pulse: (tier, mat) => pulseRig(tier, mat, tier >= 3 ? 'a' : undefined),
  rail: (tier, mat) => railRig(tier, mat, tier >= 3 ? 'a' : undefined),
});
Object.assign(VARIANT_B, {
  coil: (mat) => coilRig(3, mat, 'b'),
  torpedo: (mat) => torpedoRig(3, mat, 'b'),
  harpoon: (mat) => harpoonRig(3, mat, 'b'),
  plasma: (mat) => plasmaRig(3, mat, 'b'),
  tesla: (mat) => teslaRig(3, mat, 'b'),
  pulse: (mat) => pulseRig(3, mat, 'b'),
  rail: (mat) => railRig(3, mat, 'b'),
});

// ===========================================================================
// Counter-resonance hardware (Acts IV and V). Built on the naval chassis once the
// Choir was understood: porcelain housings, violet-black damping panels and pale
// violet "silence" light where the fleet used teal. The enemy's Viridium green
// never appears on these.
const CR = {
  porcelain: 0xe6e8ee,
  pearl: 0xbfc2cf,
  ink: 0x2a2b4a, // violet-black damping panels
  inkDark: 0x181a2d,
  glow: 0xa890ff, // pale violet light panels
  white: 0xe4dcff, // white-violet lens light
  core: 0xb9a8ff, // core emissive
};
const LIT = { c: CR.glow, m: 0, ro: 0.25, e: 2 };
const TAU = Math.PI * 2;

/** Horizontal damping ring set around the Y axis: structural ring, inner light ring, radial paddles. */
function dampRing(m, y, r, n, off = 0) {
  m.torus(r, 0.02, { p: [0, y, 0], r3: [HALF_PI, 0, 0], c: CR.ink, m: 0.6, ro: 0.4, seg: 24, segT: 4 });
  m.torus(r - 0.045, 0.011, { p: [0, y, 0], r3: [HALF_PI, 0, 0], ...LIT, seg: 24, segT: 3 });
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * TAU, s = Math.sin(a), c = Math.cos(a);
    m.box(0.028, 0.17, 0.11, { p: [s * (r + 0.035), y, c * (r + 0.035)], r3: [0, a, 0], c: CR.porcelain, m: 0.5, ro: 0.4, bevel: 0 });
    lamp(m, 0.034, 0.012, 0.07, [s * (r + 0.04), y + 0.088, c * (r + 0.04)], { r3: [0, a, 0], c: CR.glow });
  }
}

/** Herald-core crystal: a hexagonal bipyramid around Y (waist radius r). */
function crystalGeo(r, up, down) {
  return new THREE.LatheGeometry([new THREE.Vector2(0, -down), new THREE.Vector2(r, 0), new THREE.Vector2(0, up)], 6);
}

/** Small glowing indicator knob (a 20-triangle icosahedron). */
function glowDot(m, r, p, e = 2.4) {
  m.ico(r, { p, ...LIT, e });
}

// ---------------------------------------------------------------------------
/**
 * Silencer: counter-resonance emitter. No turret; the core projects a field that
 * slows and weakens everything nearby. Inverted-bell plinth, damping-plate mast,
 * a crown of tuning tines around the core and a spinning damping-ring set.
 * Spec A (Dirge Field) adds a broad spinning vane array; spec B (Shatter Pulse)
 * is a great tuning fork with solenoid strikers poised at its tines.
 */
function silencerRig(tier, mat, spec) {
  const key = spec || tier;
  const T = spec ? 3 : tier;
  const wide = spec === 'a', fork = spec === 'b';
  const H = fork ? 2.22 : wide ? 2.5 : T >= 2 ? 2.32 : 2.02; // core centre
  const cupY = H - 0.25;
  const py = 1.62; // Dirge Field vane array height
  const fr = 0.32, yokeY = 1.62, tTop = 2.72; // Shatter Pulse fork: tine offset, U-bend centre, tine top
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('cr-sil-' + key, (m) => {
        navalPad(m, { bollards: wide ? [] : undefined, light: CR.glow });
        // inverted bell plinth with a damping band
        m.lathe([[0, 0.2], [0.66, 0.2], [0.67, 0.26], [0.6, 0.32], [0.48, 0.39], [0.4, 0.5], [0.36, 0.66], [0.32, 0.78], [0.24, 0.86], [0.12, 0.9], [0, 0.91]], { c: CR.porcelain, m: 0.3, ro: 0.45, seg: 16 });
        m.cyl(0.668, 0.676, 0.07, { p: [0, 0.245, 0], c: CR.ink, m: 0.5, ro: 0.45, seg: 16, open: true });
        m.torus(0.475, 0.014, { p: [0, 0.395, 0], r3: [HALF_PI, 0, 0], ...LIT, seg: 20, segT: 3 });
        m.cyl(0.365, 0.385, 0.09, { p: [0, 0.62, 0], c: CR.ink, m: 0.5, ro: 0.45, seg: 16, open: true });
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU;
          lamp(m, 0.1, 0.03, 0.02, [Math.sin(a) * 0.38, 0.62, Math.cos(a) * 0.38], { r3: [0, a, 0], c: CR.glow });
        }
        if (T >= 2) {
          // tuned emitter fins on the diagonals, lit along their leading edge
          for (let i = 0; i < 4; i++) {
            const a = Math.PI / 4 + (i / 4) * TAU, s = Math.sin(a), c = Math.cos(a);
            m.extrudeX([[0.3, 0.5], [0.64, 0.28], [0.72, 0.33], [0.44, 0.95], [0.2, 1.3], [0.09, 1.26], [0.09, 0.9]], 0.04, { r3: [0, a, 0], c: CR.pearl, m: 0.45, ro: 0.4, bevel: 0.008 });
            strut(m, [s * 0.725, 0.34, c * 0.725], [s * 0.445, 0.96, c * 0.445], 0.013, { ...LIT, seg: 4 });
            strut(m, [s * 0.445, 0.96, c * 0.445], [s * 0.2, 1.31, c * 0.2], 0.013, { ...LIT, seg: 4 });
          }
        }
        if (!fork) {
          // damping-plate mast, emitter cup and a crown of tuning tines around the core
          m.cyl(0.07, 0.1, cupY - 0.86, { p: [0, (cupY + 0.86) / 2, 0], c: CR.ink, m: 0.6, ro: 0.4, seg: 10 });
          const plates = wide ? [1.08, 1.34, 1.98] : T >= 2 ? [1.08, 1.34, 1.8] : [1.1, 1.42];
          for (const y of plates) {
            m.cyl(0.2, 0.2, 0.035, { p: [0, y, 0], c: CR.pearl, m: 0.45, ro: 0.4, seg: 12 });
            m.cyl(0.205, 0.205, 0.012, { p: [0, y, 0], ...LIT, e: 1.6, seg: 12, open: true });
          }
          m.cyl(0.25, 0.11, 0.14, { p: [0, cupY, 0], c: CR.ink, m: 0.55, ro: 0.4, seg: 12 });
          m.torus(0.245, 0.016, { p: [0, cupY + 0.07, 0], r3: [HALF_PI, 0, 0], ...LIT, seg: 16, segT: 3 });
          const nt = T >= 2 ? 4 : 3, L = 0.5, tilt = 0.22, r0 = 0.21, y0 = cupY + 0.04;
          const at = (f) => [r0 + L * f * Math.sin(tilt), y0 + L * f * Math.cos(tilt)];
          for (let i = 0; i < nt; i++) {
            const a = (i / nt) * TAU + Math.PI / nt, s = Math.sin(a), c = Math.cos(a);
            const [rc, yc] = at(0.5), [rw, yw] = at(0.62), [rt, yt] = at(1);
            m.box(0.06, L, 0.035, { p: [s * rc, yc, c * rc], r3: [tilt, a, 0], order: 'YXZ', c: CR.porcelain, m: 0.5, ro: 0.35, bevel: 0 });
            m.box(0.085, 0.07, 0.06, { p: [s * rw, yw, c * rw], r3: [tilt, a, 0], order: 'YXZ', c: CR.ink, m: 0.5, ro: 0.4, bevel: 0 });
            glowDot(m, 0.032, [s * rt, yt + 0.02, c * rt]);
          }
          if (wide) {
            // bearing collar for the vane array + field pickets on the pad corners
            m.cyl(0.14, 0.14, 0.1, { p: [0, py, 0], c: CR.ink, m: 0.55, ro: 0.4, seg: 14 });
            m.torus(0.142, 0.012, { p: [0, py + 0.03, 0], r3: [HALF_PI, 0, 0], ...LIT, seg: 16, segT: 3 });
            for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
              const px = x * 0.64, pz = z * 0.64;
              m.cyl(0.03, 0.045, 0.36, { p: [px, 0.4, pz], c: CR.ink, m: 0.55, ro: 0.4, seg: 8 });
              m.cyl(0.06, 0.06, 0.03, { p: [px, 0.26, pz], c: CR.porcelain, m: 0.4, ro: 0.45, seg: 8 });
              m.cyl(0.045, 0.03, 0.05, { p: [px, 0.56, pz], c: CR.porcelain, m: 0.4, ro: 0.45, seg: 8 });
              glowDot(m, 0.036, [px, 0.62, pz]);
            }
          }
        } else {
          // Shatter Pulse: a great tuning fork on a heavy collar
          m.cyl(0.085, 0.1, 0.52, { p: [0, 1.12, 0], c: CR.ink, m: 0.6, ro: 0.4, seg: 10 });
          m.cyl(0.17, 0.19, 0.13, { p: [0, 1.0, 0], c: CR.porcelain, m: 0.4, ro: 0.4, seg: 16 });
          m.torus(0.185, 0.013, { p: [0, 1.0, 0], r3: [HALF_PI, 0, 0], ...LIT, seg: 18, segT: 3 });
          m.cyl(0.1, 0.12, 0.1, { p: [0, yokeY - fr - 0.03, 0], c: CR.ink, m: 0.55, ro: 0.4, seg: 12 });
          m.torus(fr, 0.065, { p: [0, yokeY, 0], r3: [0, 0, Math.PI], arc: Math.PI, c: CR.porcelain, m: 0.5, ro: 0.35, seg: 14, segT: 8 });
          m.sym((sg) => {
            const x = sg * fr;
            m.box(0.13, tTop - yokeY, 0.13, { p: [x, (yokeY + tTop) / 2, 0], c: CR.porcelain, m: 0.5, ro: 0.35, bevel: 0.02 });
            lamp(m, 0.012, 0.6, 0.045, [x + sg * 0.067, 2.02, 0], { c: CR.glow });
            // adjustable tuning weight and a shattered tip
            m.box(0.17, 0.14, 0.17, { p: [x, 2.44, 0], c: CR.ink, m: 0.5, ro: 0.4, bevel: 0.02 });
            lamp(m, 0.012, 0.03, 0.12, [x + sg * 0.087, 2.44, 0], { c: CR.glow });
            m.cone(0.08, 0.22, { p: [x, tTop + 0.11, 0], r3: [0, Math.PI / 4, 0], c: CR.ink, m: 0.5, ro: 0.4, seg: 4 });
            glowDot(m, 0.03, [x, tTop + 0.22, 0], 2.6);
            // solenoid striker on its gantry, head a hair off the tine
            m.box(0.54, 0.08, 0.1, { p: [sg * 0.44, 1.0, 0], c: CR.ink, m: 0.5, ro: 0.45, bevel: 0 });
            m.box(0.08, 0.98, 0.1, { p: [sg * 0.67, 1.45, 0], c: CR.pearl, m: 0.45, ro: 0.4, bevel: 0.015 });
            m.cyl(0.078, 0.078, 0.24, { p: [sg * 0.66, 1.98, 0], r3: [0, 0, HALF_PI], c: CR.ink, m: 0.55, ro: 0.4, seg: 12 });
            m.torus(0.082, 0.014, { p: [sg * 0.6, 1.98, 0], r3: [0, HALF_PI, 0], ...LIT, seg: 14, segT: 3 });
            m.torus(0.082, 0.014, { p: [sg * 0.72, 1.98, 0], r3: [0, HALF_PI, 0], ...LIT, seg: 14, segT: 3 });
            m.cyl(0.024, 0.024, 0.1, { p: [sg * 0.5, 1.98, 0], r3: [0, 0, HALF_PI], c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 6 });
            m.cyl(0.085, 0.085, 0.07, { p: [sg * 0.435, 1.98, 0], r3: [0, 0, HALF_PI], c: CR.porcelain, m: 0.5, ro: 0.35, seg: 12 });
            m.cyl(0.07, 0.07, 0.012, { p: [sg * 0.396, 1.98, 0], r3: [0, 0, HALF_PI], c: CR.white, m: 0, ro: 0.2, e: 2, seg: 12 });
          });
        }
      }),
      mat
    )
  );
  // the field core (the game turns it slowly; the tilted band makes the turn read)
  const orbMat = new THREE.MeshStandardMaterial({ color: 0xe2dbff, emissive: CR.core, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.1 });
  const r = fork ? 0.18 : wide ? 0.19 : T >= 2 ? 0.18 : 0.16;
  const orb = new THREE.Group();
  orb.position.y = H;
  root.add(orb);
  orb.add(glowMesh(sharedGeo('cr-sil-core-' + r, () => new THREE.SphereGeometry(r, 16, 12)), orbMat));
  orb.add(
    mesh(
      cached('cr-sil-band-' + r, (m) => {
        m.torus(r + 0.03, 0.013, { r3: [HALF_PI + 0.35, 0, 0], c: CR.ink, m: 0.6, ro: 0.4, seg: 20, segT: 3 });
        m.sym((sg) => m.box(0.03, 0.05, 0.05, { p: [sg * (r + 0.03), 0, 0], c: CR.porcelain, m: 0.5, ro: 0.4, bevel: 0 }));
      }),
      mat,
      false
    )
  );
  // damping rings (the game spins this group about Y)
  const spinRings = new THREE.Group();
  root.add(spinRings);
  spinRings.add(
    mesh(
      cached('cr-sil-rings-' + key, (m) => {
        if (fork) {
          // two serrated shock rings around the core
          for (const [y, rr, n, off] of [[H, 0.52, 8, 0], [H + 0.34, 0.46, 6, 0.3]]) {
            m.torus(rr, 0.02, { p: [0, y, 0], r3: [HALF_PI, 0, 0], c: CR.white, m: 0, ro: 0.25, e: 2.2, seg: 28, segT: 3 });
            for (let i = 0; i < n; i++) {
              const a = off + (i / n) * TAU, s = Math.sin(a), c = Math.cos(a);
              m.box(0.05, 0.05, 0.05, { p: [s * rr, y, c * rr], r3: [0, a, 0], c: CR.ink, m: 0.6, ro: 0.4, bevel: 0 });
              m.cone(0.032, 0.14, { p: [s * (rr + 0.09), y, c * (rr + 0.09)], r3: [HALF_PI, a, 0], order: 'YXZ', c: CR.porcelain, m: 0.5, ro: 0.35, seg: 4 });
            }
          }
          return;
        }
        dampRing(m, H, 0.42, T >= 2 ? 4 : 3);
        if (T >= 2 && !wide) dampRing(m, 1.56, 0.36, 4, Math.PI / 4);
        if (wide) {
          // Dirge Field: a broad louvred vane array, tips tied by a lit rim
          const droop = 0.1, rr = 0.86, yAt = (x) => py - (x - 0.2) * Math.tan(droop);
          m.torus(0.2, 0.024, { p: [0, py, 0], r3: [HALF_PI, 0, 0], c: CR.ink, m: 0.6, ro: 0.4, seg: 16, segT: 3 });
          m.torus(0.3, 0.01, { p: [0, yAt(0.3), 0], r3: [HALF_PI, 0, 0], ...LIT, seg: 24, segT: 3 });
          m.torus(rr, 0.014, { p: [0, yAt(rr), 0], r3: [HALF_PI, 0, 0], ...LIT, e: 2.2, seg: 40, segT: 3 });
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU, s = Math.sin(a), c = Math.cos(a);
            m.box(0.15, 0.018, 0.66, { p: [s * 0.53, yAt(0.53), c * 0.53], r3: [droop, a, 0.42], order: 'YXZ', c: CR.porcelain, m: 0.45, ro: 0.4, bevel: 0 });
            m.box(0.03, 0.14, 0.03, { p: [s * rr, yAt(rr) + 0.06, c * rr], c: CR.ink, m: 0.5, ro: 0.45, bevel: 0 });
            glowDot(m, 0.03, [s * rr, yAt(rr) + 0.14, c * rr]);
          }
        }
      }),
      mat,
      false
    )
  );
  const mz = new THREE.Object3D();
  mz.position.y = H;
  root.add(mz);
  return { root, yaw: null, pitch: null, muzzles: [mz], recoil: [], orb, orbMat, spinRings, topY: fork ? tTop + 0.26 : H + 0.36 };
}

// ---------------------------------------------------------------------------
/**
 * Requiem Cannon: a salvaged Herald core, caged on the trunnion axis and re-tuned
 * to fire a white-violet beam through a long emitter barrel. Heavy octagonal
 * plinth, armoured trunnion cheeks, the crystal heart visible through the cage.
 * Spec A (Overture) carries a revolving four-lens drum that spins up while
 * charging; spec B (Crescendo) one enormous lens behind stacked capacitor rings.
 */
function requiemRig(tier, mat, spec) {
  const key = spec || tier;
  const T = spec ? 3 : tier;
  const drum = spec === 'a', great = spec === 'b';
  const cx = great ? 0.5 : 0.47; // trunnion cheek centre (x)
  const PY = great ? 0.68 : 0.62; // pitch pivot height above the yaw deck
  const ch = great ? 0.38 : 0.32, cw = great ? 0.33 : 0.29; // cage half-height, waist radius
  const zs = great ? 0.3 : 0.26; // barrel socket rear face
  const sz = great ? 0.46 : 0.36; // barrel sleeve rear face (clears the turning core at full recoil)
  const root = new THREE.Group();
  root.add(
    mesh(
      cached('cr-req-base-' + T, (m) => {
        navalPad(m, { bollards: T >= 2 ? [[1, 1], [-1, 1]] : undefined, light: CR.glow });
        // heavy octagonal plinth
        m.lathe([[0, 0.2], [0.8, 0.2], [0.8, 0.27], [0.7, 0.43], [0.62, 0.48], [0, 0.48]], { r3: R8, c: CR.pearl, m: 0.25, ro: 0.6, seg: 8 });
        m.cyl(0.806, 0.806, 0.06, { p: [0, 0.235, 0], r3: R8, c: CR.ink, m: 0.5, ro: 0.45, seg: 8 });
        m.torus(0.58, 0.026, { p: [0, 0.485, 0], r3: [HALF_PI, 0, 0], c: PAL.darkSteel, m: 0.9, ro: 0.35, seg: 24, segT: 4 });
        for (const k of [0, 2, 4, 6]) {
          const a = (k * Math.PI) / 4;
          lamp(m, 0.3, 0.026, 0.02, [Math.sin(a) * 0.705, 0.35, Math.cos(a) * 0.705], { r3: [-0.56, a, 0], order: 'YXZ', c: CR.glow });
        }
        if (T >= 2) {
          // capacitor columns on the rear diagonals, cabled into the plinth
          m.sym((sg) => {
            const x = sg * 0.64, z = -0.64;
            m.cyl(0.115, 0.125, 0.46, { p: [x, 0.43, z], c: CR.porcelain, m: 0.35, ro: 0.45, seg: 12 });
            for (const y of [0.36, 0.52]) m.cyl(0.128, 0.128, 0.03, { p: [x, y, z], ...LIT, seg: 12, open: true });
            m.cyl(0.07, 0.115, 0.07, { p: [x, 0.69, z], c: CR.ink, m: 0.55, ro: 0.4, seg: 12 });
            glowDot(m, 0.034, [x, 0.745, z]);
            strut(m, [x * 0.82, 0.62, z * 0.82], [sg * 0.44, 0.47, -0.44], 0.016, { c: PAL.rubber, m: 0.1, ro: 0.8, seg: 5 });
          });
        }
      }),
      mat
    )
  );
  const yaw = new THREE.Group();
  yaw.position.y = 0.5;
  root.add(yaw);
  yaw.add(
    mesh(
      cached('cr-req-yaw-' + key, (m) => {
        m.cyl(0.58, 0.62, 0.12, { p: [0, 0.06, 0], c: CR.porcelain, m: 0.35, ro: 0.5, seg: 16 });
        // armoured trunnion cheeks with lit bearing bosses
        m.sym((sg) => {
          m.extrudeX([[-0.44, 0.08], [0.38, 0.08], [0.3, 0.42], [0.16, PY + 0.13], [-0.14, PY + 0.14], [-0.32, PY + 0.0], [-0.44, 0.36]], 0.1, { p: [sg * cx, 0, 0], c: CR.porcelain, m: 0.35, ro: 0.5, bevel: 0.02 });
          m.extrudeX([[-0.36, 0.14], [0.3, 0.14], [0.23, 0.42], [0.1, PY + 0.06], [-0.1, PY + 0.07], [-0.26, PY - 0.04], [-0.36, 0.34]], 0.02, { p: [sg * (cx + 0.06), 0, 0], c: CR.ink, m: 0.5, ro: 0.45, bevel: 0.006 });
          m.cyl(0.11, 0.11, 0.05, { p: [sg * (cx + 0.08), PY, 0], r3: [0, 0, HALF_PI], c: CR.inkDark, m: 0.6, ro: 0.4, seg: 12 });
          m.cyl(0.06, 0.07, 0.04, { p: [sg * (cx + 0.12), PY, 0], r3: [0, 0, -sg * HALF_PI], c: CR.porcelain, m: 0.5, ro: 0.35, seg: 10 });
          lamp(m, 0.012, 0.03, 0.34, [sg * (cx + 0.075), 0.2, -0.04], { c: CR.glow });
          strut(m, [sg * 0.2, 0.36, -0.5], [sg * (cx - 0.03), PY - 0.12, -0.14], 0.02, { ...LIT, e: 1.4, seg: 5 });
        });
        navStrip(m, 0.5, 0.04, 0.02, { p: [0, 0.06, 0.625] });
        // rear power block (Crescendo: a wider capacitor bank)
        const bw = great ? 0.62 : 0.5;
        m.box(bw, 0.26, 0.3, { p: [0, 0.25, -0.46], c: CR.ink, m: 0.5, ro: 0.5, bevel: 0.04 });
        lamp(m, bw * 0.6, 0.03, 0.02, [0, 0.3, -0.615], { c: CR.glow });
        if (T >= 2) {
          const xs = great ? [-0.2, 0, 0.2] : [-0.15, 0.15];
          for (const x of xs) {
            m.cyl(0.065, 0.07, 0.22, { p: [x, 0.48, -0.52], c: CR.porcelain, m: 0.35, ro: 0.45, seg: 10 });
            m.cyl(0.072, 0.072, 0.025, { p: [x, 0.52, -0.52], ...LIT, seg: 10, open: true });
            m.cyl(0.04, 0.065, 0.04, { p: [x, 0.61, -0.52], c: CR.ink, m: 0.55, ro: 0.4, seg: 10 });
          }
        }
      }),
      mat
    )
  );
  const pitch = new THREE.Group();
  pitch.position.set(0, PY, 0);
  yaw.add(pitch);
  // the cage, centred on the trunnion axis so it turns in place as the barrel pitches
  pitch.add(
    mesh(
      cached('cr-req-cage-' + key, (m) => {
        m.sym((sg) => m.cyl(0.085, 0.085, cx - 0.22, { p: [(sg * (cx + 0.22)) / 2, 0, 0], r3: [0, 0, HALF_PI], c: CR.ink, m: 0.6, ro: 0.4, seg: 12 }));
        m.cyl(0.22, 0.16, 0.08, { p: [0, -ch, 0], c: CR.ink, m: 0.55, ro: 0.4, seg: 12 });
        m.cone(0.07, 0.12, { p: [0, -ch - 0.1, 0], r3: [Math.PI, 0, 0], c: CR.inkDark, m: 0.6, ro: 0.4, seg: 6 });
        // open crown ring with spokes and a lit finial
        m.torus(0.2, 0.026, { p: [0, ch, 0], r3: [HALF_PI, 0, 0], c: CR.porcelain, m: 0.5, ro: 0.35, seg: 16, segT: 4 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + Math.PI;
          m.box(0.028, 0.028, 0.2, { p: [Math.sin(a) * 0.1, ch, Math.cos(a) * 0.1], r3: [0, a, 0], c: CR.ink, m: 0.6, ro: 0.4, bevel: 0 });
        }
        m.cyl(0.045, 0.055, 0.06, { p: [0, ch + 0.01, 0], c: CR.inkDark, m: 0.6, ro: 0.4, seg: 8 });
        m.cone(0.03, 0.13, { p: [0, ch + 0.1, 0], c: CR.porcelain, m: 0.5, ro: 0.35, seg: 6 });
        glowDot(m, 0.026, [0, ch + 0.17, 0], 2.6);
        // six bowed bars (none at the front, where the barrel socket sits)
        for (let k = 0; k < 6; k++) {
          const a = Math.PI / 6 + (k * Math.PI) / 3, s = Math.sin(a), c = Math.cos(a);
          const P0 = [s * 0.19, -ch + 0.02, c * 0.19], P1 = [s * cw, 0, c * cw], P2 = [s * 0.2, ch, c * 0.2];
          strut(m, P0, P1, 0.02, { c: CR.porcelain, m: 0.55, ro: 0.35, seg: 5 });
          strut(m, P1, P2, 0.02, { c: CR.porcelain, m: 0.55, ro: 0.35, seg: 5 });
          m.ico(0.034, { p: P1, c: CR.ink, m: 0.6, ro: 0.4 });
        }
        // barrel socket + rear feed
        const sr = great ? 0.17 : 0.15;
        m.cyl(sr, sr, 0.2, { p: [0, 0, zs + 0.1], r3: RZ, c: CR.ink, m: 0.55, ro: 0.4, seg: 14 });
        m.torus(sr, 0.015, { p: [0, 0, zs + 0.2], ...LIT, seg: 16, segT: 3 });
        m.box(0.16, 0.18, 0.1, { p: [0, 0, -0.3], c: CR.ink, m: 0.5, ro: 0.45, bevel: 0 });
        lamp(m, 0.1, 0.02, 0.02, [0, 0.05, -0.355], { c: CR.glow });
        if (spec) {
          // fixed containment rings (the spinning set lives on the barrel for A / B)
          for (const y of [0.2, -0.2]) m.torus(cw + 0.07, 0.016, { p: [0, y, 0], r3: [HALF_PI, 0, 0], ...LIT, seg: 20, segT: 3 });
        }
      }),
      mat
    )
  );
  // the Herald core (its own material; the game ramps it while charging and turns it)
  const orbMat = new THREE.MeshStandardMaterial({ color: 0xe0d6ff, emissive: CR.core, emissiveIntensity: 1.4, roughness: 0.12, metalness: 0.1, flatShading: true });
  const cs = great ? 1.35 : T >= 2 ? 1.22 : 1.15;
  const orb = new THREE.Group();
  pitch.add(orb);
  orb.add(glowMesh(sharedGeo('cr-req-crystal', () => crystalGeo(0.13, 0.27, 0.2)), orbMat, [0, 0.02, 0], [cs, cs, cs]));
  if (T >= 2) {
    const sat = sharedGeo('cr-req-shard', () => crystalGeo(0.035, 0.08, 0.06));
    // three shards held in the waist clamp, between its blocks
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 3;
      const o = glowMesh(sat, orbMat, [Math.sin(a) * 0.15 * cs, 0.03, Math.cos(a) * 0.15 * cs]);
      o.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35);
      orb.add(o);
    }
  }
  orb.add(
    mesh(
      cached('cr-req-clamp-' + cs, (m) => {
        // re-tuning clamp around the crystal's waist
        m.torus(0.15 * cs, 0.014, { p: [0, 0.02, 0], r3: [HALF_PI, 0, 0], c: CR.inkDark, m: 0.6, ro: 0.4, seg: 16, segT: 3 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU;
          m.box(0.04, 0.06, 0.04, { p: [Math.sin(a) * 0.15 * cs, 0.02, Math.cos(a) * 0.15 * cs], r3: [0, a, 0], c: CR.porcelain, m: 0.5, ro: 0.4, bevel: 0 });
        }
      }),
      mat,
      false
    )
  );
  // barrel (recoil group, rests at z = 0)
  const g = new THREE.Group();
  pitch.add(g);
  let spinRings, mzZ;
  /** A group whose local Y runs along the barrel (+Z), so the game's Y spin turns it about the bore. */
  const boreSpinner = (geoMesh) => {
    const axis = new THREE.Group();
    axis.rotation.x = HALF_PI;
    g.add(axis);
    const sp = new THREE.Group();
    axis.add(sp);
    geoMesh.rotation.x = -HALF_PI;
    sp.add(geoMesh);
    return sp;
  };
  if (drum) {
    // Overture: a revolving drum of four lens tubes converging on a focus ring
    g.add(
      mesh(
        cached('cr-req-drum-frame', (m) => {
          m.cyl(0.105, 0.105, 0.2, { p: [0, 0, sz + 0.1], r3: RZ, c: CR.inkDark, m: 0.6, ro: 0.4, seg: 12 });
          m.cyl(0.2, 0.16, 0.14, { p: [0, 0, 0.57], r3: RZ, c: CR.ink, m: 0.55, ro: 0.4, seg: 16 });
          m.torus(0.195, 0.014, { p: [0, 0, 0.64], ...LIT, seg: 18, segT: 3 });
          m.cyl(0.035, 0.035, 0.96, { p: [0, 0, 1.12], r3: RZ, c: PAL.darkSteel, m: 0.85, ro: 0.35, seg: 8 });
          m.cyl(0.075, 0.05, 0.1, { p: [0, 0, 1.56], r3: RZ, c: CR.ink, m: 0.55, ro: 0.4, seg: 12 });
          m.torus(0.1, 0.02, { p: [0, 0, 1.6], ...LIT, e: 2.4, seg: 16, segT: 4 });
          for (let i = 0; i < 3; i++) {
            const a = HALF_PI + (i / 3) * TAU;
            m.box(0.02, 0.05, 0.02, { p: [Math.cos(a) * 0.085, Math.sin(a) * 0.085, 1.6], r3: [0, 0, a - HALF_PI], c: CR.ink, m: 0.6, ro: 0.4, bevel: 0 });
          }
          m.cyl(0.06, 0.06, 0.02, { p: [0, 0, 1.615], r3: RZ, c: CR.white, m: 0, ro: 0.15, e: 2.2, seg: 12 });
        }),
        mat
      )
    );
    spinRings = boreSpinner(
      mesh(
        cached('cr-req-drum', (m) => {
          for (const z of [0.7, 1.04]) m.cyl(0.215, 0.215, 0.04, { p: [0, 0, z], r3: RZ, c: CR.ink, m: 0.55, ro: 0.4, seg: 12 });
          m.cyl(0.07, 0.07, 0.4, { p: [0, 0, 0.87], r3: RZ, c: CR.ink, m: 0.55, ro: 0.4, seg: 10 });
          for (let k = 0; k < 4; k++) {
            const a = Math.PI / 4 + (k * Math.PI) / 2, x = Math.cos(a) * 0.14, y = Math.sin(a) * 0.14;
            m.cyl(0.048, 0.055, 0.76, { p: [x, y, 1.06], r3: RZ, c: CR.porcelain, m: 0.4, ro: 0.4, seg: 8 });
            m.torus(0.062, 0.013, { p: [x, y, 1.2], ...LIT, seg: 8, segT: 3 });
            m.cyl(0.062, 0.05, 0.06, { p: [x, y, 1.45], r3: RZ, c: CR.ink, m: 0.55, ro: 0.4, seg: 8 });
            m.cyl(0.045, 0.045, 0.012, { p: [x, y, 1.483], r3: RZ, c: CR.white, m: 0, ro: 0.15, e: 1.8, seg: 8 });
          }
        }),
        mat
      )
    );
    mzZ = 1.68;
  } else if (great) {
    // Crescendo: one enormous faceted lens behind a stack of capacitor rings
    const zl = 1.72, LR = 0.27, LH = 0.3;
    g.add(
      mesh(
        cached('cr-req-great', (m) => {
          m.cyl(0.135, 0.135, 0.22, { p: [0, 0, sz + 0.11], r3: RZ, c: CR.inkDark, m: 0.6, ro: 0.4, seg: 14 });
          m.cyl(0.12, 0.14, zl - 0.6, { p: [0, 0, (zl + 0.6) / 2], r3: RZ, c: CR.porcelain, m: 0.4, ro: 0.4, seg: 14 });
          m.sym((sg) => m.box(0.035, 0.07, zl - 0.7, { p: [sg * 0.15, 0, (zl + 0.66) / 2], c: CR.ink, m: 0.5, ro: 0.45, bevel: 0 }));
          lamp(m, 0.03, 0.02, zl - 0.75, [0, 0.135, (zl + 0.7) / 2], { c: CR.glow, e: 1.6 });
          m.cyl(LR + 0.05, 0.15, LH, { p: [0, 0, zl + LH / 2], r3: RZ, c: CR.ink, m: 0.55, ro: 0.4, seg: 16 });
          m.torus(LR + 0.05, 0.026, { p: [0, 0, zl + LH], c: CR.porcelain, m: 0.5, ro: 0.35, seg: 20, segT: 3 });
          m.ico(LR, { p: [0, 0, zl + LH - 0.01], s: [1, 1, 0.32], c: CR.white, m: 0, ro: 0.15, e: 1.2, detail: 1 });
          for (let k = 0; k < 4; k++) {
            const phi = Math.PI / 4 + (k * Math.PI) / 2, rp = LR + 0.08;
            m.box(0.14, 0.025, 0.26, { p: [Math.cos(phi) * rp, Math.sin(phi) * rp, zl + LH - 0.06], r3: [-0.4, 0, phi - HALF_PI], order: 'ZXY', c: CR.porcelain, m: 0.45, ro: 0.4, bevel: 0 });
          }
        }),
        mat
      )
    );
    spinRings = boreSpinner(
      mesh(
        cached('cr-req-stack', (m) => {
          for (let i = 0; i < 5; i++) {
            const z = 0.74 + i * 0.22;
            m.cyl(0.235, 0.235, 0.07, { p: [0, 0, z], r3: RZ, c: CR.ink, m: 0.55, ro: 0.4, seg: 14 });
            m.cyl(0.24, 0.24, 0.022, { p: [0, 0, z], r3: RZ, ...LIT, e: 1.8 + i * 0.15, seg: 14, open: true });
            for (let k = 0; k < 4; k++) {
              const a = (k / 4) * TAU + i * 0.4;
              m.box(0.06, 0.06, 0.1, { p: [Math.cos(a) * 0.25, Math.sin(a) * 0.25, z], r3: [0, 0, a], c: CR.porcelain, m: 0.45, ro: 0.4, bevel: 0 });
            }
          }
        }),
        mat
      )
    );
    mzZ = zl + LH + 0.09;
  } else {
    const zl = tier >= 2 ? 1.3 : 1.18, LR = tier >= 2 ? 0.18 : 0.13, LH = tier >= 2 ? 0.22 : 0.17;
    g.add(
      mesh(
        cached('cr-req-barrel-' + tier, (m) => {
          m.cyl(0.105, 0.105, 0.22, { p: [0, 0, sz + 0.11], r3: RZ, c: CR.inkDark, m: 0.6, ro: 0.4, seg: 12 });
          m.cyl(0.085, 0.1, zl - 0.5, { p: [0, 0, (zl + 0.5) / 2], r3: RZ, c: CR.porcelain, m: 0.4, ro: 0.4, seg: 12 });
          m.box(0.05, 0.04, zl - 0.62, { p: [0, 0.1, (zl + 0.58) / 2], c: CR.ink, m: 0.5, ro: 0.45, bevel: 0 });
          const nc = tier >= 2 ? 4 : 2;
          for (let i = 0; i < nc; i++) {
            const z = 0.66 + (i * (zl - 0.86)) / Math.max(1, nc - 1);
            m.torus(0.122, 0.024, { p: [0, 0, z], ...LIT, seg: 14, segT: 3 });
            for (const dz of [-0.045, 0.045]) m.cyl(0.118, 0.118, 0.025, { p: [0, 0, z + dz], r3: RZ, c: CR.ink, m: 0.55, ro: 0.4, seg: 10 });
          }
          m.cyl(LR + 0.04, 0.11, LH, { p: [0, 0, zl + LH / 2], r3: RZ, c: CR.ink, m: 0.55, ro: 0.4, seg: 16 });
          m.torus(LR + 0.035, 0.02, { p: [0, 0, zl + LH], c: CR.porcelain, m: 0.5, ro: 0.35, seg: 16, segT: 3 });
          if (tier >= 2) {
            // Herald-core lens: a faceted crystal lens flanked by three re-tuned shards
            m.ico(LR, { p: [0, 0, zl + LH - 0.01], s: [1, 1, 0.34], c: CR.white, m: 0, ro: 0.15, e: 1.4 });
            for (let i = 0; i < 3; i++) {
              const a = HALF_PI + (i / 3) * TAU;
              m.ico(0.045, { p: [Math.cos(a) * (LR + 0.075), Math.sin(a) * (LR + 0.075), zl + LH - 0.02], s: [0.6, 0.6, 2.4], c: CR.white, m: 0, ro: 0.2, e: 1.8 });
            }
          } else m.cyl(LR, LR, 0.02, { p: [0, 0, zl + LH + 0.004], r3: RZ, c: CR.white, m: 0, ro: 0.15, e: 1.5, seg: 16 });
        }),
        mat
      )
    );
    // containment rings around the cage (spin about the cage's vertical axis)
    spinRings = new THREE.Group();
    pitch.add(spinRings);
    spinRings.add(
      mesh(
        cached('cr-req-rings-' + tier, (m) => {
          for (const y of tier >= 2 ? [0.2, -0.2] : [0.2]) {
            m.torus(0.36, 0.018, { p: [0, y, 0], r3: [HALF_PI, 0, 0], ...LIT, seg: 24, segT: 3 });
            for (let i = 0; i < 3; i++) {
              const a = (i / 3) * TAU + (y < 0 ? Math.PI / 3 : 0), s = Math.sin(a), c = Math.cos(a);
              m.box(0.05, 0.05, 0.08, { p: [s * 0.36, y, c * 0.36], r3: [0, a, 0], c: CR.ink, m: 0.6, ro: 0.4, bevel: 0 });
              m.cone(0.018, 0.05, { p: [s * 0.31, y, c * 0.31], r3: [-HALF_PI, a, 0], order: 'YXZ', ...LIT, e: 2.4, seg: 4 });
            }
          }
        }),
        mat,
        false
      )
    );
    mzZ = zl + LH + 0.07;
  }
  const mz = new THREE.Object3D();
  mz.position.z = mzZ;
  g.add(mz);
  return { root, yaw, pitch, muzzles: [mz], recoil: [g], orb, orbMat, spinRings, topY: 0.5 + PY + ch + 0.24, recoilDist: drum ? 0.06 : great ? 0.2 : 0.14 };
}

Object.assign(TOWER_BUILDERS, {
  silencer: (tier, mat) => silencerRig(tier, mat, tier >= 3 ? 'a' : undefined),
  requiem: (tier, mat) => requiemRig(tier, mat, tier >= 3 ? 'a' : undefined),
});
Object.assign(VARIANT_B, {
  silencer: (mat) => silencerRig(3, mat, 'b'),
  requiem: (mat) => requiemRig(3, mat, 'b'),
});

export function buildTowerModel(type, tier, variant) {
  const mat = createModelMaterial();
  const rig = tier >= 3 && variant === 'b' ? VARIANT_B[type](mat) : TOWER_BUILDERS[type](tier, mat);
  rig.material = mat;
  rig.root.traverse((o) => {
    if (o.isMesh && o.material === mat) o.castShadow = true;
  });
  return rig;
}
