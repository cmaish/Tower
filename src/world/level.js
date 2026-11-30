// Level: tile grid, roads, enemy routes and the terrain heightfield.
import * as THREE from 'three';
import { fbm2, smoothstep, clamp, RNG, lerp } from '../core/util.js';
import { THEMES } from './maps.js';
import { FlowField } from '../game/maze.js';

export const TILE = 2;
export const T = {
  GRASS: 0,
  ROAD: 1,
  WATER: 2,
  CRYSTAL: 3,
  TREE: 4,
  HQ: 5,
  BRIDGE: 6,
  MOUNTAIN: 7,
  RUIN: 8,
};
export const PLATEAU_H = 2.0;
export const WATER_LEVEL = -0.75;
export const MARGIN = 16; // tiles of scenic terrain beyond the playable area
export const RES = 4; // heightfield samples per tile

export class Level {
  constructor(def) {
    this.def = def;
    this.theme = THEMES[def.theme] || THEMES.lamplands;
    this.W = def.w;
    this.H = def.h;
    this.rng = new RNG(def.seed);
    this.halfW = (this.W * TILE) / 2;
    this.halfH = (this.H * TILE) / 2;
    const n = this.W * this.H;
    this.type = new Uint8Array(n);
    this.elev = new Uint8Array(n); // 0 ground, 1 plateau, 2 mountain
    this.occupant = new Array(n).fill(null);
    this.crystalTiles = [];
    this.buildGrid();
    this.buildRoutes();
    this.buildHeightfield();
  }

  idx(i, j) {
    return j * this.W + i;
  }
  inside(i, j) {
    return i >= 0 && j >= 0 && i < this.W && j < this.H;
  }
  tileCenter(i, j, out = new THREE.Vector3()) {
    return out.set((i + 0.5) * TILE - this.halfW, 0, (j + 0.5) * TILE - this.halfH);
  }
  worldToTile(x, z) {
    return [Math.floor((x + this.halfW) / TILE), Math.floor((z + this.halfH) / TILE)];
  }
  getType(i, j) {
    return this.inside(i, j) ? this.type[this.idx(i, j)] : -1;
  }

  buildGrid() {
    const d = this.def;
    // the Long Haul: the base parks at the first stop of the haul road
    if (d.mode === 'convoy') d.hq = [d.stops[0][0] - 1, d.stops[0][1] - 1];
    const fill = (rects, t, elev) => {
      for (const [x, y, w, h] of rects || []) {
        for (let j = y; j < y + h; j++)
          for (let i = x; i < x + w; i++) {
            if (!this.inside(i, j)) continue;
            if (t !== null) this.type[this.idx(i, j)] = t;
            if (elev !== undefined) this.elev[this.idx(i, j)] = elev;
          }
      }
    };
    fill(d.plateaus, null, 1);
    fill(d.mountains, T.MOUNTAIN, 2);
    fill(d.water, T.WATER, 0);
    // islands: dry land raised out of open water (with their own plateaus)
    fill(d.islands, T.GRASS, 0);
    if (d.islands) for (const [x, y, w, h] of d.plateaus || []) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (this.inside(i, j) && this.type[this.idx(i, j)] !== T.WATER) this.elev[this.idx(i, j)] = 1;
    fill(d.crystals, T.CRYSTAL);
    fill(d.trees, T.TREE);
    for (const [i, j] of d.ruins || []) if (this.inside(i, j)) this.type[this.idx(i, j)] = T.RUIN;
    // roads (override)
    this.roadTiles = new Set();
    for (const road of d.roads) {
      for (let k = 0; k < road.length - 1; k++) {
        const [x0, y0] = road[k], [x1, y1] = road[k + 1];
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let s = 0; s <= steps; s++) {
          const i = Math.round(x0 + ((x1 - x0) * s) / steps);
          const j = Math.round(y0 + ((y1 - y0) * s) / steps);
          if (!this.inside(i, j)) continue;
          const id = this.idx(i, j);
          const wasWater = this.type[id] === T.WATER;
          this.type[id] = wasWater ? T.BRIDGE : T.ROAD;
          this.elev[id] = 0;
          this.roadTiles.add(id);
        }
      }
    }
    // the haul road: three tiles wide, for the Ark-Crawler
    if (d.haul) {
      for (let k = 0; k < d.haul.length - 1; k++) {
        const [x0, y0] = d.haul[k], [x1, y1] = d.haul[k + 1];
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let s = 0; s <= steps; s++) {
          const ci = Math.round(x0 + ((x1 - x0) * s) / steps), cj = Math.round(y0 + ((y1 - y0) * s) / steps);
          for (let dj = -1; dj <= 1; dj++)
            for (let di = -1; di <= 1; di++) {
              const i = ci + di, j = cj + dj;
              if (!this.inside(i, j)) continue;
              const id = this.idx(i, j);
              this.type[id] = this.type[id] === T.WATER ? T.BRIDGE : T.ROAD;
              this.elev[id] = 0;
              this.roadTiles.add(id);
            }
        }
      }
    }
    // sea lanes (override): channels of open water that ships sail along
    this.laneTiles = new Set();
    const laneR = d.laneWidth ?? 1;
    for (const lane of d.lanes || []) {
      for (let k = 0; k < lane.length - 1; k++) {
        const [x0, y0] = lane[k], [x1, y1] = lane[k + 1];
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let s = 0; s <= steps; s++) {
          const ci = Math.round(x0 + ((x1 - x0) * s) / steps);
          const cj = Math.round(y0 + ((y1 - y0) * s) / steps);
          for (let dj = -laneR; dj <= laneR; dj++)
            for (let di = -laneR; di <= laneR; di++) {
              const i = ci + di, j = cj + dj;
              if (!this.inside(i, j)) continue;
              const id = this.idx(i, j);
              this.type[id] = this.roadTiles.has(id) ? T.BRIDGE : T.WATER;
              this.elev[id] = 0;
              this.laneTiles.add(id);
            }
        }
      }
    }
    // HQ footprint 3x3
    const [hx, hy] = d.hq;
    for (let j = hy; j < hy + 3; j++)
      for (let i = hx; i < hx + 3; i++) {
        if (!this.inside(i, j)) continue;
        this.type[this.idx(i, j)] = T.HQ;
        this.elev[this.idx(i, j)] = 0;
      }
    this.hqCenter = new THREE.Vector3((hx + 1.5) * TILE - this.halfW, 0, (hy + 1.5) * TILE - this.halfH);
    // tidy: plateau tiles adjacent to road are kept, but crystals on plateau are ground level
    for (let j = 0; j < this.H; j++)
      for (let i = 0; i < this.W; i++) {
        const t = this.type[this.idx(i, j)];
        if (t === T.CRYSTAL) this.crystalTiles.push([i, j]);
        if (t === T.WATER || t === T.BRIDGE || t === T.CRYSTAL) this.elev[this.idx(i, j)] = 0;
      }
  }

  isBuildable(i, j) {
    if (!this.inside(i, j)) return false;
    const id = this.idx(i, j);
    return this.type[id] === T.GRASS && this.elev[id] <= 1 && !this.occupant[id];
  }
  isHighGround(i, j) {
    return this.inside(i, j) && this.elev[this.idx(i, j)] === 1;
  }
  /** Tiles adjacent (8-neighbourhood) to open water (bridges do not count). */
  nearWater(i, j, w = 1, h = 1) {
    for (let y = j - 1; y <= j + h; y++)
      for (let x = i - 1; x <= i + w; x++) if (this.getType(x, y) === T.WATER) return true;
    return false;
  }
  /** Tiles adjacent (8-neighbourhood) to a crystal field. */
  nearCrystal(i, j, w = 1, h = 1) {
    for (let y = j - 1; y <= j + h; y++)
      for (let x = i - 1; x <= i + w; x++) if (this.getType(x, y) === T.CRYSTAL) return true;
    return false;
  }

  // -------------------------------------------------------------------------
  // Enemy routes
  // -------------------------------------------------------------------------
  buildRoutes() {
    if (this.def.haul) this.buildHaul();
    if (this.def.mode === 'maze' || this.def.mode === 'convoy') return this.buildMazeRoutes();
    const land = this.chainRoutes(this.def.roads || []).map((t) => Object.assign(this.makePath(t), { kind: 'land' }));
    const sea = this.chainRoutes(this.def.lanes || []).map((t) => Object.assign(this.makePath(t), { kind: 'sea' }));
    this.routes = [...land, ...sea];
    this.buildAirRoutes();
  }

  /** the Crawler's road as a world polyline, and where along it each stop lies */
  buildHaul() {
    const d = this.def;
    this.haulPath = this.pathFromPoints(d.haul.map(([i, j]) => this.tileCenter(i, j)));
    this.haulStops = d.stops.map(([ci, cj]) => {
      const c = this.tileCenter(ci, cj);
      let best = 0, bd = Infinity;
      this.haulPath.points.forEach((p, k) => {
        const dd = Math.hypot(p.x - c.x, p.z - c.z);
        if (dd < bd) {
          bd = dd;
          best = this.haulPath.dist[k];
        }
      });
      return { d: best, hq: [ci - 1, cj - 1] };
    });
  }

  /** Open ground: routes come from the flow field, one per entry, and change as defences go up. */
  buildMazeRoutes() {
    this.flow = new FlowField(this);
    this.refreshMazeRoutes();
    this.buildAirRoutes();
  }
  refreshMazeRoutes() {
    this.flow.compute();
    this.routes = this.def.entries.map((e) => Object.assign(this.pathFromPoints(this.flow.entryRoute(e)), { kind: 'land', entry: e }));
  }

  /** Follow each off-map polyline through junctions with others in the same network to the HQ. */
  chainRoutes(roads) {
    const onSegment = (p, a, b) =>
      (a[0] === b[0] && p[0] === a[0] && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1])) ||
      (a[1] === b[1] && p[1] === a[1] && p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0]));
    const routes = [];
    for (let r = 0; r < roads.length; r++) {
      const start = roads[r][0];
      const offMap = !this.inside(start[0], start[1]);
      if (!offMap) continue;
      const pts = [];
      let road = roads[r], k = 0, guard = 0;
      while (guard++ < 20) {
        for (; k < road.length; k++) pts.push(road[k]);
        const end = pts[pts.length - 1];
        // find another road containing `end` on a segment (junction)
        let next = null;
        for (let q = 0; q < roads.length && !next; q++) {
          if (roads[q] === road) continue;
          for (let s = 0; s < roads[q].length - 1; s++) {
            if (onSegment(end, roads[q][s], roads[q][s + 1])) {
              next = { road: roads[q], k: s + 1 };
              break;
            }
          }
        }
        if (!next) break;
        road = next.road;
        k = next.k;
      }
      routes.push(pts);
    }
    return routes;
  }

  buildAirRoutes() {
    // Air lanes: a heavily smoothed version of each ground route. Aircraft cut
    // corners and fly over open ground, but still pass near road-side defences.
    this.airRoutes = this.routes.map((p) => {
      const src = p.points;
      const win = 22; // samples (0.5u each) => ~11u smoothing radius
      const pts = [];
      for (let i = 0; i < src.length; i += 4) {
        const acc = new THREE.Vector3();
        let n = 0;
        for (let k = Math.max(0, i - win); k <= Math.min(src.length - 1, i + win); k++) {
          acc.add(src[k]);
          n++;
        }
        pts.push(acc.divideScalar(n));
      }
      pts[0] = src[0].clone();
      pts.push(this.hqCenter.clone());
      return this.densify(pts, false);
    });
  }

  /** Convert tile waypoints to a smoothed world-space polyline with arc-length table. */
  makePath(tiles) {
    const raw = tiles.map(([i, j]) => this.tileCenter(i, j));
    raw.push(this.hqCenter.clone());
    return this.pathFromPoints(raw);
  }

  /** world waypoints -> corners filleted, densified, with an arc-length table */
  pathFromPoints(raw) {
    raw = raw.map((p) => new THREE.Vector3(p.x, 0, p.z));
    if (raw.length < 2) raw.push(this.hqCenter.clone());
    // dedupe collinear points
    const pts = [raw[0]];
    for (let i = 1; i < raw.length - 1; i++) {
      const a = pts[pts.length - 1], b = raw[i], c = raw[i + 1];
      const d1 = b.clone().sub(a).normalize(), d2 = c.clone().sub(b).normalize();
      if (d1.dot(d2) < 0.999) pts.push(b);
    }
    pts.push(raw[raw.length - 1]);
    // fillet corners with quadratic beziers
    const R = 1.6;
    const out = [pts[0].clone()];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      const lin = Math.min(R, a.distanceTo(b) / 2), lout = Math.min(R, b.distanceTo(c) / 2);
      const p0 = b.clone().add(a.clone().sub(b).normalize().multiplyScalar(lin));
      const p2 = b.clone().add(c.clone().sub(b).normalize().multiplyScalar(lout));
      out.push(p0);
      for (let s = 1; s < 8; s++) {
        const t = s / 8;
        const q = new THREE.Vector3()
          .addScaledVector(p0, (1 - t) * (1 - t))
          .addScaledVector(b, 2 * (1 - t) * t)
          .addScaledVector(p2, t * t);
        out.push(q);
      }
      out.push(p2);
    }
    out.push(pts[pts.length - 1].clone());
    return this.densify(out, true);
  }

  densify(pts, ground) {
    const points = [], dist = [], step = 0.5;
    let total = 0;
    points.push(pts[0].clone());
    dist.push(0);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const L = a.distanceTo(b);
      const n = Math.max(1, Math.ceil(L / step));
      for (let s = 1; s <= n; s++) {
        const q = a.clone().lerp(b, s / n);
        total += L / n;
        points.push(q);
        dist.push(total);
      }
    }
    return { points, dist, length: total, ground };
  }

  /** Sample a path at arc length d: writes position and returns tangent angle. */
  samplePath(path, d, outPos, outDir) {
    const { points, dist } = path;
    if (d <= 0) {
      outPos.copy(points[0]);
      outDir && outDir.copy(points[1]).sub(points[0]).normalize();
      return;
    }
    if (d >= path.length) {
      const n = points.length;
      outPos.copy(points[n - 1]);
      outDir && outDir.copy(points[n - 1]).sub(points[n - 2]).normalize();
      return;
    }
    // binary search
    let lo = 0, hi = dist.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (dist[mid] < d) lo = mid;
      else hi = mid;
    }
    const t = (d - dist[lo]) / (dist[hi] - dist[lo] || 1);
    outPos.copy(points[lo]).lerp(points[hi], t);
    if (outDir) outDir.copy(points[hi]).sub(points[lo]).normalize();
  }

  // -------------------------------------------------------------------------
  // Heightfield
  // -------------------------------------------------------------------------
  buildHeightfield() {
    const M = MARGIN;
    const NX = (this.W + M * 2) * RES + 1;
    const NZ = (this.H + M * 2) * RES + 1;
    this.hfNX = NX;
    this.hfNZ = NZ;
    this.hfMinX = -this.halfW - M * TILE;
    this.hfMinZ = -this.halfH - M * TILE;
    this.hfStep = TILE / RES;
    const seed = this.def.seed;
    const plat = new Float32Array(NX * NZ);
    const mount = new Float32Array(NX * NZ);
    const water = new Float32Array(NX * NZ);
    const flat = new Float32Array(NX * NZ); // road/HQ flattening
    const outside = new Float32Array(NX * NZ);
    for (let z = 0; z < NZ; z++) {
      for (let x = 0; x < NX; x++) {
        const wx = this.hfMinX + x * this.hfStep, wz = this.hfMinZ + z * this.hfStep;
        const wxp = wx + fbm2(wx * 0.35, wz * 0.35, { octaves: 2, seed: seed + 1 }) * 0.55;
        const wzp = wz + fbm2(wx * 0.35 + 40, wz * 0.35, { octaves: 2, seed: seed + 2 }) * 0.55;
        const [i, j] = this.worldToTile(wxp, wzp);
        const id = z * NX + x;
        if (this.inside(i, j)) {
          const t = this.type[this.idx(i, j)], e = this.elev[this.idx(i, j)];
          plat[id] = e >= 1 ? 1 : 0;
          mount[id] = e >= 2 ? 1 : 0;
          water[id] = t === T.WATER || t === T.BRIDGE ? 1 : 0;
        } else {
          // outskirts: distance outside playable rect
          const dx = Math.max(0, Math.abs(wx) - this.halfW), dz = Math.max(0, Math.abs(wz) - this.halfH);
          outside[id] = Math.hypot(dx, dz);
          // extend water bodies that touch the edge
          const ci = clamp(i, 0, this.W - 1), cj = clamp(j, 0, this.H - 1);
          const t = this.type[this.idx(ci, cj)];
          water[id] = (t === T.WATER || t === T.BRIDGE) && outside[id] < 30 ? 1 : 0;
        }
      }
    }
    // Road corridors flatten terrain (including off-map approach roads)
    this.roadDist = new Float32Array(NX * NZ).fill(99);
    this.roadLat = new Float32Array(NX * NZ);
    const segs = [];
    // (open ground has no roads on the field itself, only the approaches from beyond its edge)
    const offField = (p) => Math.abs(p.x) > this.halfW - 0.5 || Math.abs(p.z) > this.halfH - 0.5;
    for (const r of this.routes) if (r.kind !== 'sea') for (let k = 0; k < r.points.length - 1; k += 1) if (!this.flow || offField(r.points[k])) segs.push([r.points[k], r.points[k + 1]]);
    // the haul road is three tiles wide: paint it as three parallel lanes
    if (this.haulPath) {
      const P = this.haulPath.points;
      for (const off of [-1.7, 0, 1.7])
        for (let k = 0; k < P.length - 1; k++) {
          const dx = P[k + 1].x - P[k].x, dz = P[k + 1].z - P[k].z, l = Math.hypot(dx, dz) || 1;
          const ox = (-dz / l) * off, oz = (dx / l) * off;
          segs.push([new THREE.Vector3(P[k].x + ox, 0, P[k].z + oz), new THREE.Vector3(P[k + 1].x + ox, 0, P[k + 1].z + oz)]);
        }
    }
    // spatial bucket for speed
    const B = 4, bx = Math.ceil((NX * this.hfStep) / B), bz = Math.ceil((NZ * this.hfStep) / B);
    const buckets = new Map();
    segs.forEach((s, si) => {
      const minx = Math.min(s[0].x, s[1].x) - 3, maxx = Math.max(s[0].x, s[1].x) + 3;
      const minz = Math.min(s[0].z, s[1].z) - 3, maxz = Math.max(s[0].z, s[1].z) + 3;
      for (let gx = Math.floor((minx - this.hfMinX) / B); gx <= Math.floor((maxx - this.hfMinX) / B); gx++)
        for (let gz = Math.floor((minz - this.hfMinZ) / B); gz <= Math.floor((maxz - this.hfMinZ) / B); gz++) {
          const key = gz * bx + gx;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(si);
        }
    });
    for (let z = 0; z < NZ; z++)
      for (let x = 0; x < NX; x++) {
        const wx = this.hfMinX + x * this.hfStep, wz = this.hfMinZ + z * this.hfStep;
        const key = Math.floor((wz - this.hfMinZ) / B) * bx + Math.floor((wx - this.hfMinX) / B);
        const list = buckets.get(key);
        if (!list) continue;
        let best = 99, lat = 0;
        for (const si of list) {
          const [a, b] = segs[si];
          const abx = b.x - a.x, abz = b.z - a.z;
          const L2 = abx * abx + abz * abz || 1;
          const t = clamp(((wx - a.x) * abx + (wz - a.z) * abz) / L2, 0, 1);
          const px = a.x + abx * t, pz = a.z + abz * t;
          const d = Math.hypot(wx - px, wz - pz);
          if (d < best) {
            best = d;
            // signed lateral distance
            lat = (abx * (wz - a.z) - abz * (wx - a.x)) / Math.sqrt(L2);
          }
        }
        const id = z * NX + x;
        this.roadDist[id] = best;
        this.roadLat[id] = lat;
      }
    // HQ pad flatten
    for (let z = 0; z < NZ; z++)
      for (let x = 0; x < NX; x++) {
        const wx = this.hfMinX + x * this.hfStep, wz = this.hfMinZ + z * this.hfStep;
        const dh = Math.max(Math.abs(wx - this.hqCenter.x), Math.abs(wz - this.hqCenter.z));
        const id = z * NX + x;
        flat[id] = Math.max(1 - smoothstep(1.05, 1.5, this.roadDist[id]), 1 - smoothstep(3.2, 4.4, dh));
      }
    const pB = blur(plat, NX, NZ, 1.1);
    const mB = blur(mount, NX, NZ, 1.6);
    const wB = blur(water, NX, NZ, 1.8);
    const h = new Float32Array(NX * NZ);
    for (let z = 0; z < NZ; z++)
      for (let x = 0; x < NX; x++) {
        const id = z * NX + x;
        const wx = this.hfMinX + x * this.hfStep, wz = this.hfMinZ + z * this.hfStep;
        const n1 = fbm2(wx * 0.08, wz * 0.08, { octaves: 4, seed: seed + 5 });
        const n2 = fbm2(wx * 0.3, wz * 0.3, { octaves: 3, seed: seed + 6 });
        const cliff = smoothstep(0.3, 0.7, pB[id]);
        const mnt = smoothstep(0.2, 0.8, mB[id]);
        const wat = smoothstep(0.05, 0.9, wB[id]);
        let height = cliff * PLATEAU_H + mnt * (3.2 + n1 * 1.5 + n2 * 0.4);
        height += n1 * 0.35 + n2 * 0.12;
        // outskirts: rising ridges framing the valley
        const o = outside[id];
        if (o > 0) {
          const ridge = smoothstep(2, 20, o) * (4 + fbm2(wx * 0.05, wz * 0.05, { octaves: 4, seed: seed + 9 }) * 5);
          height += ridge + Math.abs(n1) * smoothstep(0, 10, o) * 2;
        }
        height = lerp(height, -1.7 + n2 * 0.1, wat);
        const f = flat[id];
        height = lerp(height, 0.02 + n2 * 0.04, f * (1 - wat * 0.0));
        // bridges: keep riverbed under road
        if (wat > 0.5 && f > 0.5) height = lerp(-1.7, height, 1 - wat);
        h[id] = height;
      }
    this.heights = h;
    // Bridge deck heights
    this.bridgeTiles = [];
    for (let j = 0; j < this.H; j++)
      for (let i = 0; i < this.W; i++) if (this.type[this.idx(i, j)] === T.BRIDGE) this.bridgeTiles.push([i, j]);
    this.bridgeDeck = 0.32;
    // tile base heights for building (sample at tile center)
    this.tileHeight = new Float32Array(this.W * this.H);
    for (let j = 0; j < this.H; j++)
      for (let i = 0; i < this.W; i++) {
        const c = this.tileCenter(i, j);
        this.tileHeight[this.idx(i, j)] = this.terrainHeight(c.x, c.z);
      }
  }

  /** Raw terrain height (bilinear). */
  terrainHeight(x, z) {
    const fx = (x - this.hfMinX) / this.hfStep, fz = (z - this.hfMinZ) / this.hfStep;
    const x0 = clamp(Math.floor(fx), 0, this.hfNX - 2), z0 = clamp(Math.floor(fz), 0, this.hfNZ - 2);
    const tx = clamp(fx - x0, 0, 1), tz = clamp(fz - z0, 0, 1);
    const N = this.hfNX, h = this.heights;
    const a = h[z0 * N + x0], b = h[z0 * N + x0 + 1], c = h[(z0 + 1) * N + x0], d = h[(z0 + 1) * N + x0 + 1];
    return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
  }

  /** Height for ground units (bridges count as deck). */
  groundHeight(x, z) {
    const h = this.terrainHeight(x, z);
    const [i, j] = this.worldToTile(x, z);
    if (this.getType(i, j) === T.BRIDGE) return Math.max(h, this.bridgeDeck);
    return Math.max(h, WATER_LEVEL - 0.1);
  }

  terrainNormal(x, z, out = new THREE.Vector3()) {
    const e = 0.4;
    const hl = this.terrainHeight(x - e, z), hr = this.terrainHeight(x + e, z);
    const hd = this.terrainHeight(x, z - e), hu = this.terrainHeight(x, z + e);
    return out.set(hl - hr, 2 * e, hd - hu).normalize();
  }

  get bounds() {
    return { minX: -this.halfW, maxX: this.halfW, minZ: -this.halfH, maxZ: this.halfH };
  }
}

/** Separable gaussian blur on a float grid. */
function blur(src, NX, NZ, sigma) {
  const r = Math.ceil(sigma * 2.5);
  const k = [];
  let sum = 0;
  for (let i = -r; i <= r; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    k.push(v);
    sum += v;
  }
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const tmp = new Float32Array(NX * NZ), out = new Float32Array(NX * NZ);
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += src[z * NX + clamp(x + i, 0, NX - 1)] * k[i + r];
      tmp[z * NX + x] = s;
    }
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += tmp[clamp(z + i, 0, NZ - 1) * NX + x] * k[i + r];
      out[z * NX + x] = s;
    }
  return out;
}
