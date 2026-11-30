// Scenery: instanced trees/rocks/crystals, ruins, bridges, barricades and the HQ.
// Afterlight: crystal fields are gold Lumen, and the road lamps are Lantern posts.
import * as THREE from 'three';
import { buildLumenCluster, buildLanternPost, synodPropMaterials } from '../models/synod.js';
import { Mesher, PAL, geoFrom } from '../core/modeling.js';
import { createModelMaterial } from '../core/materials.js';
import { RNG, fbm2, clamp } from '../core/util.js';
import { T, TILE, MARGIN, WATER_LEVEL } from './level.js';
import { leafMaterial, leafTreeTrunk, leafCanopy } from './foliage.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();

function displaceRock(geo, seed, amt = 0.35) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm2(v.x * 1.7 + seed, v.z * 1.7 + v.y, { octaves: 3, seed });
    v.multiplyScalar(1 + n * amt);
    v.y *= 0.65;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Tree / rock / crystal geometry variants
// ---------------------------------------------------------------------------
function treeGeo(kind, theme, seed) {
  const rng = new RNG(seed);
  return geoFrom((m) => {
    if (kind === 'pine') {
      const h = rng.float(3.2, 4.6);
      m.cyl(0.09, 0.16, h * 0.45, { p: [0, h * 0.22, 0], c: 0x3b2a1e, m: 0, ro: 0.9, seg: 6 });
      const layers = 4;
      for (let i = 0; i < layers; i++) {
        const t = i / layers;
        const r = (1.25 - t * 0.85) * rng.float(0.9, 1.1);
        const y = h * (0.3 + t * 0.55);
        const c = new THREE.Color(theme.treeColor).lerp(new THREE.Color(theme.treeColor2), rng.next());
        m.cone(r, h * 0.42, { p: [0, y, 0], c: c.getHex(), m: 0, ro: 0.85, seg: 7, r3: [0, rng.float(0, 3), 0] });
        if (theme.snow) m.cone(r * 0.82, h * 0.2, { p: [0, y + h * 0.13, 0], c: 0xe8eef4, m: 0, ro: 0.7, seg: 7, r3: [0, rng.float(0, 3), 0] });
      }
    } else if (kind === 'dead') {
      const h = rng.float(2.2, 3.6);
      m.cyl(0.07, 0.17, h, { p: [0, h / 2, 0], c: theme.treeColor, m: 0, ro: 0.95, seg: 6 });
      for (let i = 0; i < 4; i++) {
        const a = rng.float(0, Math.PI * 2), y = h * rng.float(0.45, 0.85), L = rng.float(0.6, 1.2);
        m.cyl(0.03, 0.07, L, {
          p: [Math.cos(a) * L * 0.35, y + L * 0.3, Math.sin(a) * L * 0.35],
          r3: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9],
          c: theme.treeColor2,
          m: 0,
          ro: 0.95,
          seg: 5,
        });
      }
      if (rng.chance(0.5)) {
        // viridium growth at the base
        for (let i = 0; i < 3; i++) {
          const a = rng.float(0, 6.28);
          m.cyl(0.0, 0.12, rng.float(0.4, 0.8), { p: [Math.cos(a) * 0.25, 0.25, Math.sin(a) * 0.25], r3: [rng.float(-0.4, 0.4), 0, rng.float(-0.4, 0.4)], c: PAL.viridium, m: 0.1, ro: 0.2, e: 1.4, seg: 6 });
        }
      }
    } else {
      const h = rng.float(2.4, 3.4);
      m.cyl(0.11, 0.2, h * 0.6, { p: [0, h * 0.3, 0], c: 0x3d2c20, m: 0, ro: 0.9, seg: 6 });
      const blobs = rng.int(2, 3);
      for (let i = 0; i < blobs; i++) {
        const r = rng.float(0.85, 1.25);
        const g = displaceRock(new THREE.IcosahedronGeometry(r, 1), seed + i, 0.25);
        g.scale(1, 1.5, 1);
        const c = new THREE.Color(theme.treeColor).lerp(new THREE.Color(theme.treeColor2), rng.next() * 0.8);
        m.add(g, { p: [rng.float(-0.5, 0.5), h * 0.7 + rng.float(-0.2, 0.5), rng.float(-0.5, 0.5)], c: c.getHex(), m: 0, ro: 0.9 });
      }
    }
  });
}

function rockGeo(theme, seed, size = 1) {
  return geoFrom((m) => {
    const g = displaceRock(new THREE.IcosahedronGeometry(size, 1), seed, 0.4);
    m.add(g, { c: new THREE.Color(theme.rock).multiplyScalar(1.1).getHex(), m: 0.05, ro: 0.85 });
    if (theme.snow) {
      const s = displaceRock(new THREE.IcosahedronGeometry(size * 0.8, 1), seed + 3, 0.3);
      m.add(s, { p: [0, size * 0.3, 0], s: [1, 0.5, 1], c: 0xe9eef3, m: 0, ro: 0.7 });
    }
  });
}

function crystalGeo(seed, blue = false) {
  const rng = new RNG(seed);
  const core = blue ? 0x4fb4ff : PAL.viridium;
  const dark = blue ? 0x1d4f8a : 0x1a7a35;
  return geoFrom((m) => {
    const n = rng.int(4, 7);
    for (let i = 0; i < n; i++) {
      const h = rng.float(0.5, 1.5) * (i === 0 ? 1.4 : 1);
      const r = rng.float(0.09, 0.2) * (i === 0 ? 1.4 : 1);
      const a = rng.float(0, Math.PI * 2), d = i === 0 ? 0 : rng.float(0.15, 0.5);
      const tilt = i === 0 ? rng.float(-0.15, 0.15) : rng.float(0.25, 0.7);
      const rot = [Math.sin(a) * tilt, rng.float(0, 3), -Math.cos(a) * tilt];
      const base = [Math.cos(a) * d, 0, Math.sin(a) * d];
      // prism body + pointed tip
      const body = new THREE.CylinderGeometry(r, r * 0.8, h, 6);
      body.translate(0, h / 2, 0);
      const tip = new THREE.ConeGeometry(r, r * 2.2, 6);
      tip.translate(0, h + r * 1.1, 0);
      const c = new THREE.Color(core).lerp(new THREE.Color(dark), rng.float(0, 0.5)).getHex();
      m.add(body, { p: base, r3: rot, c, m: 0.2, ro: 0.12, e: rng.float(0.25, 0.6) });
      m.add(tip, { p: base, r3: rot, c: core, m: 0.2, ro: 0.1, e: 1.1 });
    }
    // dark rocky base
    const g = displaceRock(new THREE.IcosahedronGeometry(0.45, 0), seed, 0.3);
    m.add(g, { p: [0, 0.02, 0], s: [1.2, 0.45, 1.2], c: 0x1f2a1c, m: 0.1, ro: 0.8 });
  });
}

// ---------------------------------------------------------------------------
// Instanced scatter helper
// ---------------------------------------------------------------------------
class Scatter {
  constructor(geos, material, cast = true) {
    this.geos = geos;
    this.material = material;
    this.cast = cast;
    this.items = geos.map(() => []);
  }
  add(variant, x, y, z, rotY, scale, tilt = 0) {
    const v = variant % this.geos.length;
    const rec = [x, y, z, rotY, scale, tilt];
    this.items[v].push(rec);
    return { v, i: this.items[v].length - 1, rec };
  }
  build(group) {
    this.meshes = [];
    this.geos.forEach((g, vi) => {
      const list = this.items[vi];
      if (!list.length) return;
      const im = new THREE.InstancedMesh(g, this.material, list.length);
      list.forEach(([x, y, z, ry, s, tilt], i) => {
        _e.set(tilt, ry, tilt * 0.5);
        _q.setFromEuler(_e);
        _m.compose(_p.set(x, y, z), _q, _s.set(s, s, s));
        im.setMatrixAt(i, _m);
      });
      im.castShadow = this.cast;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im);
      this.meshes.push(im);
      this.byVariant ||= [];
      this.byVariant[vi] = im;
    });
  }
}

export class Props {
  constructor(level) {
    this.level = level;
    this.group = new THREE.Group();
    this.group.name = 'props';
    this.crystals = []; // {x,z,amount}
    const L = level, th = L.theme, rng = new RNG(L.def.seed + 77);
    this.treeMat = createModelMaterial({ wind: 0.012, panelScale: 0 });
    this.treeMat.userData.uniforms.uPanelScale.value = 0.0;
    this.rockMat = createModelMaterial({ panelScale: 0 });
    this.crystalMat = createModelMaterial({ panelScale: 0 });
    this.crystalMat.userData.uniforms.uPanelScale.value = 0.0;
    this.structMat = createModelMaterial();

    const leafy = th.tree === 'broadleaf';
    const heights = [3.0, 3.4, 2.7, 3.8];
    const treeGeos = [0, 1, 2, 3].map((i) => (leafy ? leafTreeTrunk(L.def.seed * 10 + i, heights[i]) : treeGeo(th.tree, th, L.def.seed * 10 + i)));
    const rockGeos = [0, 1, 2].map((i) => rockGeo(th, i * 13 + 5, 0.6 + i * 0.25));
    const crystalGeos = [0, 1, 2, 3].map((i) => crystalGeo(L.def.seed + i * 7));
    const blueGeos = [crystalGeo(L.def.seed + 99, true)];
    const trunks = new Scatter(treeGeos, this.treeMat);
    let canopies = null;
    if (leafy) {
      this.leafMat = leafMaterial();
      canopies = new Scatter([0, 1, 2, 3].map((i) => leafCanopy(L.def.seed * 31 + i, heights[i], th)), this.leafMat);
    }
    this.treeList = [];
    const trees = {
      add: (v, x, y, z, r, sc) => {
        const a = trunks.add(v, x, y, z, r, sc);
        const b = canopies?.add(v, x, y, z, r, sc);
        this.treeList.push({ x, y, z, r, sc, parts: [a, b].filter(Boolean), state: 0 });
      },
      build: (grp) => {
        trunks.build(grp);
        canopies?.build(grp);
        this.treeScatters = [trunks, canopies].filter(Boolean);
        // pre-create instance colours so scorching later doesn't force a shader recompile
        const white = new THREE.Color(1, 1, 1);
        for (const sc of this.treeScatters) for (const im of sc.meshes) for (let i = 0; i < im.count; i++) im.setColorAt(i, white);
      },
    };
    const rocks = new Scatter(rockGeos, this.rockMat);
    // Lumen: four cluster shapes, in the prop family's own glowing material
    const lumenMat = synodPropMaterials().lumen;
    this.lumenMat = lumenMat;
    const lumenGeos = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => buildLumenCluster(L.def.seed * 8 + i).geometry);
    const crystals = new Scatter(lumenGeos, lumenMat);

    const H = (x, z) => L.terrainHeight(x, z);
    // in-map tiles
    for (let j = 0; j < L.H; j++)
      for (let i = 0; i < L.W; i++) {
        const t = L.getType(i, j);
        const c = L.tileCenter(i, j);
        if (t === T.TREE) {
          const n = rng.int(1, 2);
          for (let k = 0; k < n; k++) {
            const x = c.x + rng.float(-0.8, 0.8), z = c.z + rng.float(-0.8, 0.8);
            trees.add(rng.int(0, 3), x, H(x, z) - 0.1, z, rng.float(0, 6.28), rng.float(0.8, 1.2));
          }
        } else if (t === T.CRYSTAL) {
          const n = rng.int(1, 2);
          for (let k = 0; k < n; k++) {
            const x = c.x + rng.float(-0.55, 0.55), z = c.z + rng.float(-0.55, 0.55);
            crystals.add(rng.int(0, 7), x, H(x, z) - 0.08, z, rng.float(0, 6.28), rng.float(0.8, 1.15), rng.float(-0.08, 0.08));
          }
          this.crystals.push({ x: c.x, z: c.z });
        } else if (t === T.MOUNTAIN && rng.chance(0.35)) {
          const x = c.x + rng.float(-0.6, 0.6), z = c.z + rng.float(-0.6, 0.6);
          rocks.add(rng.int(0, 2), x, H(x, z) - 0.25, z, rng.float(0, 6.28), rng.float(0.7, 1.25));
        } else if (t === T.GRASS && L.elev[L.idx(i, j)] === 0 && rng.chance(0.04)) {
          const x = c.x + rng.float(-0.8, 0.8), z = c.z + rng.float(-0.8, 0.8);
          rocks.add(rng.int(0, 2), x, H(x, z) - 0.15, z, rng.float(0, 6.28), rng.float(0.25, 0.45));
        }
      }
    // cliff edge boulders
    for (let j = 0; j < L.H; j++)
      for (let i = 0; i < L.W; i++) {
        if (L.elev[L.idx(i, j)] !== 1) continue;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + di, nj = j + dj;
          if (!L.inside(ni, nj) || L.elev[L.idx(ni, nj)] !== 0 || L.getType(ni, nj) === T.ROAD) continue;
          if (!rng.chance(0.55)) continue;
          const c = L.tileCenter(i, j);
          const x = c.x + di * 1.05 + rng.float(-0.6, 0.6) * (dj ? 1 : 0.2);
          const z = c.z + dj * 1.05 + rng.float(-0.6, 0.6) * (di ? 1 : 0.2);
          rocks.add(rng.int(0, 2), x, H(x, z) - 0.3, z, rng.float(0, 6.28), rng.float(0.45, 0.8));
        }
      }
    // outskirts scatter
    const minX = L.hfMinX, minZ = L.hfMinZ, maxX = -minX, maxZ = -minZ;
    const b = L.bounds;
    for (let k = 0; k < 900; k++) {
      const x = rng.float(minX + 4, maxX - 4), z = rng.float(minZ + 4, maxZ - 4);
      const out = Math.max(b.minX - x, x - b.maxX, b.minZ - z, z - b.maxZ);
      if (out < 1.5) continue;
      const fi = Math.floor((x - L.hfMinX) / L.hfStep), fj = Math.floor((z - L.hfMinZ) / L.hfStep);
      const rd = L.roadDist[fj * L.hfNX + fi];
      if (rd < 2.2) continue;
      const y = H(x, z);
      if (y < WATER_LEVEL + 0.2) continue;
      const dens = fbm2(x * 0.06, z * 0.06, { octaves: 2, seed: 12 }) * 0.5 + 0.5;
      if (rng.next() < dens * 0.95) trees.add(rng.int(0, 3), x, y - 0.1, z, rng.float(0, 6.28), rng.float(0.9, 1.5));
      else if (rng.chance(0.3)) rocks.add(rng.int(0, 2), x, y - 0.2, z, rng.float(0, 6.28), rng.float(0.5, 1.6));
    }
    trees.build(this.group);
    rocks.build(this.group);
    crystals.build(this.group);
    for (const im of crystals.meshes) im.castShadow = false;

    this.buildGrass(rng);
    this.buildRuins(rng);
    this.buildBridges();
    this.buildBarricades(rng);
    if (th.lamps) this.buildLamps(rng);
  }

  buildLamps(rng) {
    const L = this.level;
    const post = geoFrom((m) => {
      m.cyl(0.05, 0.07, 2.6, { p: [0, 1.3, 0], c: PAL.darkSteel, m: 0.85, ro: 0.4, seg: 6 });
      m.box(0.7, 0.06, 0.08, { p: [0.3, 2.6, 0], c: PAL.darkSteel, m: 0.85, ro: 0.4 });
      m.box(0.34, 0.12, 0.2, { p: [0.6, 2.56, 0], c: PAL.gunmetal, m: 0.7, ro: 0.4 });
      m.box(0.26, 0.03, 0.14, { p: [0.6, 2.49, 0], c: 0xffc27a, m: 0, ro: 0.2, e: 6 });
      m.box(0.18, 0.3, 0.18, { p: [0, 0.15, 0], c: PAL.concreteDark, m: 0, ro: 0.9 });
      m.box(0.1, 0.14, 0.06, { p: [0, 1.0, 0.07], c: PAL.olive, m: 0.3, ro: 0.6 });
    });
    // a Lantern Corps crook post: the lamp hangs out over the road (+X)
    const lp = buildLanternPost(2).children[0];
    const sc = new Scatter([lp.geometry], lp.material);
    this.lampHeads = [];
    const seen = new Set();
    for (const r of L.routes) {
      if (r.kind === 'sea') continue;
      for (let d = 4; d < r.length - 4; d += 7.5) {
        const p = new THREE.Vector3(), dir = new THREE.Vector3();
        L.samplePath(r, d, p, dir);
        const side = (Math.floor(d / 7.5) % 2) * 2 - 1;
        const x = p.x - dir.z * side * 1.35, z = p.z + dir.x * side * 1.35;
        if (L.flow && Math.abs(x) < L.halfW && Math.abs(z) < L.halfH) continue; // open ground: lamps only on the approaches
        const key = `${Math.round(x / 3)},${Math.round(z / 3)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const [ti, tj] = L.worldToTile(x, z);
        const t = L.getType(ti, tj);
        if (t === T.WATER || t === T.BRIDGE || t === T.HQ) continue;
        // local +X (the lamp arm) points back toward the road centre
        const rot = Math.atan2(dir.x * side, dir.z * side);
        const y0 = L.terrainHeight(x, z) - 0.05;
        sc.add(0, x, y0, z, rot, 1);
        const c = Math.cos(rot), sn = Math.sin(rot);
        const head = new THREE.Vector3(x + c * 0.42, y0 + 2.2, z - sn * 0.42);
        const tx = x + c * 1.5, tz = z - sn * 1.5;
        this.lampHeads.push({ head, target: new THREE.Vector3(tx, L.groundHeight(tx, tz), tz) });
      }
    }
    sc.build(this.group);
    this.buildMasts();
  }

  /** Tall floodlight masts over the depot (cool white). */
  buildMasts() {
    const L = this.level;
    this.mastHeads = [];
    const spots = L.def.masts || [];
    if (!spots.length) return;
    const H = 5.4;
    const mast = geoFrom((m) => {
      m.box(0.7, 0.35, 0.7, { p: [0, 0.17, 0], c: PAL.concreteDark, m: 0, ro: 0.9 });
      for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) m.box(0.05, H, 0.05, { p: [x * 0.16, H / 2, z * 0.16], r3: [z * 0.02, 0, -x * 0.02], c: PAL.darkSteel, m: 0.85, ro: 0.4, bevel: 0 });
      for (let i = 0; i < 7; i++) {
        const y = 0.6 + i * 0.7;
        m.box(0.34, 0.04, 0.04, { p: [0, y, 0.16], r3: [0, 0, i % 2 ? 0.5 : -0.5], c: PAL.darkSteel, m: 0.85, ro: 0.4, bevel: 0 });
        m.box(0.34, 0.04, 0.04, { p: [0, y, -0.16], r3: [0, 0, i % 2 ? -0.5 : 0.5], c: PAL.darkSteel, m: 0.85, ro: 0.4, bevel: 0 });
      }
      m.box(1.5, 0.08, 0.12, { p: [0, H, 0.05], c: PAL.darkSteel, m: 0.85, ro: 0.4 });
      for (const x of [-0.55, 0, 0.55]) {
        m.box(0.36, 0.26, 0.2, { p: [x, H + 0.05, 0.16], r3: [-0.55, 0, 0], c: PAL.gunmetal, m: 0.7, ro: 0.4 });
        m.box(0.3, 0.2, 0.03, { p: [x, H + 0.0, 0.27], r3: [-0.55, 0, 0], c: 0xe8f0ff, m: 0, ro: 0.2, e: 7 });
      }
      m.box(0.08, 0.06, 0.08, { p: [0.2, H + 0.4, -0.05], c: PAL.red, m: 0, ro: 0.3, e: 4 });
    });
    const sc = new Scatter([mast], this.structMat);
    for (const [i, j] of spots) {
      const c = L.tileCenter(i, j);
      const x = c.x + 0.55, z = c.z + 0.55;
      // face the nearest road
      let best = null, bd = Infinity;
      for (const r of L.routes)
        for (let k = 0; k < r.points.length; k += 3) {
          const q = r.points[k];
          const d = Math.hypot(q.x - x, q.z - z);
          if (d < bd) {
            bd = d;
            best = q;
          }
        }
      const yaw = Math.atan2(best.x - x, best.z - z);
      const y0 = L.terrainHeight(x, z) - 0.05;
      sc.add(0, x, y0, z, yaw, 1);
      const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
      for (const side of [-1, 1]) {
        const head = new THREE.Vector3(x + rx * side * 0.45 + fx * 0.3, y0 + H, z + rz * side * 0.45 + fz * 0.3);
        const reach = Math.min(bd + 1.5, 9);
        const tx = x + fx * reach + rx * side * 3.2, tz = z + fz * reach + rz * side * 3.2;
        this.mastHeads.push({ head, target: new THREE.Vector3(tx, L.groundHeight(tx, tz), tz) });
      }
    }
    sc.build(this.group);
  }


  buildGrass(rng) {
    const L = this.level, th = L.theme;
    const density = this.grassDensity ?? 1;
    // tuft geometry: a fan of thin blades with up-facing normals (shades like the ground)
    const pos = [], col = [];
    const blades = 9;
    for (let b = 0; b < blades; b++) {
      const a = (b / blades) * Math.PI * 2 + Math.sin(b * 7.1) * 0.6;
      const r = 0.05 + (b % 3) * 0.06;
      const h = 0.22 + ((b * 37) % 5) * 0.045;
      const lean = 0.12 + (b % 2) * 0.1;
      const bx = Math.cos(a) * r, bz = Math.sin(a) * r;
      const px = -Math.sin(a) * 0.035, pz = Math.cos(a) * 0.035;
      pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, bx + Math.cos(a) * lean, h, bz + Math.sin(a) * lean);
      col.push(0.62, 0.62, 0.6, 0.62, 0.62, 0.6, 1.25, 1.22, 1.05);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const n = pos.length / 3;
    const nrm = new Float32Array(n * 3);
    const mp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      nrm[i * 3 + 1] = 1;
      mp[i * 3] = 0;
      mp[i * 3 + 1] = 0.9;
    }
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('matProps', new THREE.BufferAttribute(mp, 3));
    const mat = createModelMaterial({ wind: 0.9, panelScale: 0, side: THREE.DoubleSide });
    mat.userData.uniforms.uPanelScale.value = 0;
    const spots = [];
    const tryAdd = (x, z, s) => {
      const fi = Math.floor((x - L.hfMinX) / L.hfStep), fj = Math.floor((z - L.hfMinZ) / L.hfStep);
      if (fi < 0 || fj < 0 || fi >= L.hfNX || fj >= L.hfNZ) return;
      if (L.roadDist[fj * L.hfNX + fi] < 1.35) return;
      const y = L.terrainHeight(x, z);
      if (y < WATER_LEVEL + 0.35) return;
      const nrmv = L.terrainNormal(x, z);
      if (nrmv.y < 0.86) return;
      if (Math.abs(x - L.hqCenter.x) < 3.6 && Math.abs(z - L.hqCenter.z) < 3.6) return;
      const [ti, tj] = L.worldToTile(x, z);
      const t = L.getType(ti, tj);
      if (t === T.CRYSTAL || t === T.WATER || t === T.BRIDGE || t === T.ROAD) return;
      spots.push([x, y, z, s]);
    };
    const snowy = th.snow > 0.5;
    const base = snowy ? 0.15 : th.tree === 'dead' ? 0.45 : 1;
    const count = Math.floor((L.W * L.H) * 9 * base * density);
    const minX = L.hfMinX + 6, minZ = L.hfMinZ + 6;
    const spanX = L.hfNX * L.hfStep - 12, spanZ = L.hfNZ * L.hfStep - 12;
    const b = L.bounds;
    for (let k = 0; k < count * 2.2; k++) {
      let x, z;
      if (k < count) {
        x = rng.float(b.minX, b.maxX);
        z = rng.float(b.minZ, b.maxZ);
      } else {
        x = minX + rng.next() * spanX;
        z = minZ + rng.next() * spanZ;
        if (Math.abs(x) > b.maxX + 24 || Math.abs(z) > b.maxZ + 24) continue;
      }
      const clump = fbm2(x * 0.15, z * 0.15, { octaves: 2, seed: 44 }) * 0.5 + 0.5;
      if (rng.next() > clump * 1.3) continue;
      tryAdd(x, z, rng.float(0.6, 1.1) * (0.7 + clump * 0.5));
    }
    if (!spots.length) return;
    const im = new THREE.InstancedMesh(g, mat, spots.length);
    const cA = new THREE.Color(snowy ? 0x8a8a6a : th.baseA), cB = new THREE.Color(snowy ? 0xa09a7a : th.baseB);
    const tmp = new THREE.Color();
    spots.forEach(([x, y, z, s], i) => {
      _e.set(0, rng.float(0, 6.28), 0);
      _q.setFromEuler(_e);
      _m.compose(_p.set(x, y - 0.02, z), _q, _s.set(s, s * rng.float(0.8, 1.3), s));
      im.setMatrixAt(i, _m);
      tmp.copy(cA).lerp(cB, rng.next()).multiplyScalar(rng.float(0.85, 1.2));
      im.setColorAt(i, tmp);
    });
    im.castShadow = false;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    this.group.add(im);
    this.grass = im;
  }

  buildRuins(rng) {
    const L = this.level;
    const ruinGeos = [0, 1, 2].map((v) =>
      geoFrom((m) => {
        const r = new RNG(v * 31 + 3);
        const conc = PAL.concrete, dark = PAL.concreteDark;
        if (v === 0) {
          // broken corner walls
          m.box(1.7, r.float(0.9, 1.6), 0.22, { p: [0, 0.6, -0.7], c: conc, m: 0, ro: 0.9 });
          m.box(0.22, r.float(0.6, 1.3), 1.4, { p: [-0.75, 0.5, 0], c: conc, m: 0, ro: 0.9 });
          m.box(0.5, 0.25, 0.4, { p: [0.4, 0.12, 0.3], c: dark, m: 0, ro: 0.9, r3: [0.2, 0.5, 0.1] });
          m.box(0.35, 0.2, 0.5, { p: [-0.2, 0.1, 0.5], c: dark, m: 0, ro: 0.9, r3: [0.1, 1.2, 0.3] });
          for (let i = 0; i < 4; i++) m.cyl(0.02, 0.02, 0.5, { p: [-0.6 + i * 0.4, 1.2, -0.7], c: PAL.copper, m: 0.6, ro: 0.6, r3: [r.float(-0.4, 0.4), 0, r.float(-0.4, 0.4)], seg: 4 });
        } else if (v === 1) {
          // collapsed silo / tank
          m.cyl(0.7, 0.75, 1.2, { p: [0, 0.6, 0], c: PAL.steel, tint: 0.6, m: 0.7, ro: 0.6, seg: 14, open: true });
          m.cyl(0.78, 0.78, 0.1, { p: [0, 1.2, 0], c: PAL.darkSteel, m: 0.7, ro: 0.5, seg: 14 });
          m.box(1.2, 0.08, 0.5, { p: [0.4, 0.1, 0.8], c: PAL.darkSteel, m: 0.7, ro: 0.6, r3: [0, 0.4, 0.15] });
        } else {
          // pillars + slab
          m.box(0.3, 1.5, 0.3, { p: [-0.6, 0.75, -0.5], c: conc, m: 0, ro: 0.9 });
          m.box(0.3, 0.9, 0.3, { p: [0.6, 0.45, -0.5], c: conc, m: 0, ro: 0.9 });
          m.box(1.6, 0.18, 1.0, { p: [0, 0.35, 0.1], c: dark, m: 0, ro: 0.9, r3: [0.28, 0, 0.1] });
        }
      })
    );
    const sc = new Scatter(ruinGeos, this.structMat);
    for (const [i, j] of L.def.ruins || []) {
      const c = L.tileCenter(i, j);
      sc.add(rng.int(0, 2), c.x, L.terrainHeight(c.x, c.z) - 0.05, c.z, rng.int(0, 3) * Math.PI / 2 + rng.float(-0.2, 0.2), 1);
    }
    sc.build(this.group);
  }

  buildBridges() {
    const L = this.level;
    if (!L.bridgeTiles.length) return;
    const deckY = L.bridgeDeck;
    const geo = geoFrom((m) => {
      for (const [i, j] of L.bridgeTiles) {
        const c = L.tileCenter(i, j);
        const horiz = L.getType(i - 1, j) === T.ROAD || L.getType(i + 1, j) === T.ROAD || L.getType(i - 1, j) === T.BRIDGE || L.getType(i + 1, j) === T.BRIDGE;
        const ry = horiz ? Math.PI / 2 : 0;
        const along = (a, b) => (horiz ? [c.x + b, c.z + a] : [c.x + a, c.z + b]);
        m.box(2.6, 0.3, 2.05, { p: [c.x, deckY - 0.15, c.z], r3: [0, ry, 0], c: PAL.concreteDark, m: 0, ro: 0.85, bevel: 0.05 });
        for (const s of [-1, 1]) {
          const [x, z] = along(s * 1.22, 0);
          m.box(0.12, 0.35, 2.05, { p: [x, deckY + 0.15, z], r3: [0, ry, 0], c: PAL.steel, tint: 0.7, m: 0.8, ro: 0.5, bevel: 0.02 });
          const [px, pz] = along(s * 1.0, 0);
          m.box(0.4, 2.2, 0.4, { p: [px, deckY - 1.25, pz], c: PAL.concrete, tint: 0.7, m: 0, ro: 0.9 });
        }
        m.hazardStrip(2.0, 0.06, 0.08, { p: [c.x, deckY + 0.01, c.z], axis: horiz ? 'x' : 'z', r3: [0, 0, 0] });
      }
    });
    const mesh = new THREE.Mesh(geo, this.structMat);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  buildBarricades(rng) {
    // Afterlight: inert shard debris on the outskirts, porcelain Lantern barriers and lit bollards near the base
    const L = this.level;
    const hedge = geoFrom((m) => {
      // a dead cluster of fallen shard glass, dark violet with a faint inner light
      const spikes = [[0, 0.62, 0, 0.13, 0.05, 0.1], [0.16, 0.42, 0.08, 0.09, 0.6, -0.4], [-0.14, 0.38, -0.06, 0.08, -0.5, 0.5], [0.04, 0.3, -0.18, 0.07, 0.3, 0.7]];
      for (const [x, h, z, r, rx, rz] of spikes) {
        m.cyl(r * 0.2, r, h * 2, { p: [x, h * 0.85, z], r3: [rx * 0.5, 0, rz * 0.5], c: 0x3a2350, m: 0.3, ro: 0.12, e: 0.25, glass: 1, seg: 5 });
      }
      m.cyl(0.32, 0.38, 0.12, { p: [0, 0.03, 0], c: 0x17121f, m: 0.6, ro: 0.2, seg: 7 });
    });
    const barrier = geoFrom((m) => {
      m.extrudeX([[-0.35, 0], [0.35, 0], [0.12, 0.7], [-0.12, 0.7]], 1.4, { c: 0xe9e6df, m: 0.1, ro: 0.25, bevel: 0.03 });
      m.box(1.3, 0.05, 0.02, { p: [0, 0.45, 0.21], c: 0x5fe8ff, m: 0, ro: 0.3, e: 2.2 });
      m.box(1.42, 0.05, 0.62, { p: [0, 0.025, 0], c: 0xc9a24a, m: 0.95, ro: 0.28 });
    });
    const sandbag = geoFrom((m) => {
      // three Lantern bollards: porcelain posts, gold bands, lit caps
      for (const x of [-0.8, 0, 0.8]) {
        m.cyl(0.1, 0.12, 0.62, { p: [x, 0.31, 0], c: 0xe9e6df, m: 0.1, ro: 0.22, seg: 10 });
        m.cyl(0.125, 0.125, 0.05, { p: [x, 0.44, 0], c: 0xc9a24a, m: 0.95, ro: 0.28, seg: 10 });
        m.cyl(0.075, 0.09, 0.07, { p: [x, 0.66, 0], c: 0x5fe8ff, m: 0, ro: 0.3, e: 2.4, seg: 10 });
      }
    });
    const sc = new Scatter([hedge, barrier, sandbag], this.structMat);
    // near HQ entrance
    const hq = L.hqCenter;
    for (let k = 0; k < (L.haulPath ? 0 : 10); k++) {
      const a = (k / 10) * Math.PI * 2 + rng.float(-0.2, 0.2);
      const x = hq.x + Math.cos(a) * 4.4, z = hq.z + Math.sin(a) * 4.4;
      const [ti, tj] = L.worldToTile(x, z);
      const t = L.getType(ti, tj);
      if (t === T.ROAD || t === T.BRIDGE) continue;
      sc.add(2, x, L.terrainHeight(x, z), z, -a + Math.PI / 2, 1);
    }
    // outskirts roadside clutter
    for (const r of L.routes) {
      if (r.kind === 'sea') continue;
      for (let d = 2; d < 26; d += rng.float(3, 6)) {
        const p = new THREE.Vector3(), dir = new THREE.Vector3();
        L.samplePath(r, d, p, dir);
        const side = rng.chance(0.5) ? 1 : -1;
        const x = p.x - dir.z * side * rng.float(1.8, 3), z = p.z + dir.x * side * rng.float(1.8, 3);
        const [ti, tj] = L.worldToTile(x, z);
        if (L.inside(ti, tj)) continue;
        sc.add(rng.int(0, 1), x, L.terrainHeight(x, z) - 0.05, z, rng.float(0, 6.28), rng.float(0.9, 1.2));
      }
    }
    sc.build(this.group);
  }

  /** Explosions scorch, ignite and topple nearby trees. */
  blast(pos, radius, fx) {
    for (const t of this.treeList) {
      if (t.state) continue;
      const d = Math.hypot(t.x - pos.x, t.z - pos.z);
      if (d > radius) continue;
      t.state = 1;
      t.t = 0;
      t.burn = 2.5 + Math.random() * 3;
      t.fall = d < radius * 0.6 && Math.random() < 0.75;
      t.axis = new THREE.Vector3(t.z - pos.z, 0, -(t.x - pos.x)).normalize();
      if (!t.axis.lengthSq()) t.axis.set(1, 0, 0);
      (this.burning ||= []).push(t);
    }
  }

  updateTrees(dt, fx) {
    if (!this.burning?.length) return;
    const col = new THREE.Color();
    for (let k = 0; k < this.burning.length; k++) {
      const t = this.burning[k];
      t.t += dt;
      const fallK = t.fall ? Math.min(1, Math.pow(t.t / 1.4, 2)) : 0;
      const charK = Math.min(1, t.t / 1.2);
      for (const part of t.parts) {
        const sc = this.treeScatters.find((s) => s.items[part.v] && s.items[part.v][part.i] === part.rec);
        const im = sc?.byVariant?.[part.v];
        if (!im) continue;
        _e.set(0, t.r, 0);
        _q.setFromEuler(_e);
        const tilt = new THREE.Quaternion().setFromAxisAngle(t.axis, fallK * 1.45);
        tilt.multiply(_q);
        _m.compose(_p.set(t.x, t.y, t.z), tilt, _s.set(t.sc, t.sc, t.sc));
        im.setMatrixAt(part.i, _m);
        im.instanceMatrix.needsUpdate = true;
        const c = 1 - charK * 0.85;
        col.setRGB(c, c * 0.95, c * 0.9);
        im.setColorAt(part.i, col);
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
      if (t.t < t.burn && fx) {
        const h = 2.2 * t.sc * (1 - fallK * 0.7);
        if (Math.random() < dt * 10 * fx.q) fx.fire(_p.set(t.x + (Math.random() - 0.5) * 0.8, t.y + h * Math.random(), t.z + (Math.random() - 0.5) * 0.8), 0.9);
        if (Math.random() < dt * 4 * fx.q) fx.smokePuff(_p.set(t.x, t.y + h, t.z), 0.8, [0.1, 0.09, 0.08, 0.5], 3);
      }
      if (t.t > Math.max(t.burn, 1.5)) this.burning.splice(k--, 1);
    }
  }

  update(dt, time) {
    const u = this.crystalMat.userData.uniforms;
    u.uEmissiveBoost.value = 0.85 + Math.sin(time * 1.8) * 0.2;
    const lu = this.lumenMat?.userData.uniforms;
    if (lu) lu.uEmissiveBoost.value = 0.9 + Math.sin(time * 1.3) * 0.15;
  }
}
