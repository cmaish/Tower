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

const VARIANT_B = { vulcan: vulcanFlak, cannon: cannonRail, sam: samSwarm, flame: flameNapalm, howitzer: howitzerCluster, arc: arcEmp, lance: lancePrism };

// Tidebreak (maritime) towers. Placeholders map to the original hardware until their own models land.
Object.assign(TOWER_BUILDERS, { coil: buildVulcan, torpedo: buildCannon, harpoon: buildSam, plasma: buildHowitzer, tesla: buildArc, pulse: buildLance, rail: buildCannon });
Object.assign(VARIANT_B, { coil: vulcanFlak, torpedo: cannonRail, harpoon: samSwarm, plasma: howitzerCluster, tesla: arcEmp, pulse: lancePrism, rail: cannonRail });

export function buildTowerModel(type, tier, variant) {
  const mat = createModelMaterial();
  const rig = tier >= 3 && variant === 'b' ? VARIANT_B[type](mat) : TOWER_BUILDERS[type](tier, mat);
  rig.material = mat;
  rig.root.traverse((o) => {
    if (o.isMesh && o.material === mat) o.castShadow = true;
  });
  return rig;
}
