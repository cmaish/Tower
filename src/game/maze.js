// Open Ground (Act III): no roads. Shardborn walk across open tiles toward the spire, taking the
// shortest way the defences leave them. A distance field is grown outward from the spire over
// walkable tiles (8-way, no corner cutting); every walker follows it downhill, with its route
// string-pulled into straight runs and rounded corners. Whenever a building goes up or comes
// down the field is regrown and every walker re-plans from where it stands. Nothing may be built
// that would seal every way through.
import { T } from '../world/level.js';

const SQ2 = Math.SQRT2;
const N8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2],
];

export class FlowField {
  constructor(level) {
    this.L = level;
    this.dist = new Float32Array(level.W * level.H);
    this.version = 0;
  }

  /** open ground a walker can cross (buildings and `extra` tile ids block it) */
  open(i, j, extra) {
    const L = this.L;
    if (!L.inside(i, j)) return false;
    const id = L.idx(i, j);
    const t = L.type[id];
    if (t !== T.GRASS && t !== T.ROAD && t !== T.BRIDGE) return false;
    if (L.elev[id] !== 0 || L.occupant[id]) return false;
    return !(extra && extra.has(id));
  }

  /** grow the distance field from the spire; returns the field (Infinity = cut off) */
  compute(extra = null, out = this.dist) {
    const L = this.L, W = L.W, H = L.H;
    out.fill(Infinity);
    // a tiny binary heap of [cost, id]
    const heap = [];
    const push = (c, id) => {
      heap.push([c, id]);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heap[p][0] <= heap[k][0]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const a = 2 * k + 1, b = a + 1;
          let m = k;
          if (a < heap.length && heap[a][0] < heap[m][0]) m = a;
          if (b < heap.length && heap[b][0] < heap[m][0]) m = b;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      }
      return top;
    };
    const [hx, hy] = L.def.hq;
    for (let j = hy; j < hy + 3; j++) for (let i = hx; i < hx + 3; i++) if (L.inside(i, j)) {
      out[L.idx(i, j)] = 0;
      push(0, L.idx(i, j));
    }
    while (heap.length) {
      const [c, id] = pop();
      if (c > out[id] + 1e-3) continue; // the field is float32: compare with a tolerance
      const i = id % W, j = (id / W) | 0;
      for (const [di, dj, w] of N8) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        if (!this.open(ni, nj, extra)) continue;
        // diagonal steps may not squeeze between two blocked tiles
        if (di && dj && (!this.passable(i + di, j, extra) || !this.passable(i, j + dj, extra))) continue;
        const nid = nj * W + ni, nc = c + w;
        if (nc < out[nid]) {
          out[nid] = nc;
          push(nc, nid);
        }
      }
    }
    if (out === this.dist) this.version++;
    return out;
  }

  passable(i, j, extra) {
    const L = this.L;
    if (!L.inside(i, j)) return false;
    return L.type[L.idx(i, j)] === T.HQ || this.open(i, j, extra);
  }

  /** the in-map tile next to an off-map entry tile */
  entryTile(e) {
    const L = this.L;
    return [Math.min(L.W - 1, Math.max(0, e[0])), Math.min(L.H - 1, Math.max(0, e[1]))];
  }

  /**
   * Would blocking these tiles still leave every entry and every walker a way through?
   * `tiles` is a list of [i, j].
   */
  allowsBlock(tiles, walkers = []) {
    const L = this.L;
    const extra = new Set(tiles.map(([i, j]) => L.idx(i, j)));
    this.scratch = this.scratch || new Float32Array(L.W * L.H);
    const f = this.compute(extra, this.scratch);
    for (const e of L.def.entries) {
      const [i, j] = this.entryTile(e);
      if (!isFinite(f[L.idx(i, j)])) return false;
    }
    for (const w of walkers) {
      const [i, j] = L.worldToTile(w.pos.x, w.pos.z);
      if (!L.inside(i, j)) continue;
      const id = L.idx(i, j);
      if (extra.has(id)) return false; // standing on it
      if (!isFinite(f[id]) && isFinite(this.dist[id])) return false;
    }
    return true;
  }

  /** downhill tile walk from (i, j) to the spire, as tile coordinates */
  descend(i, j) {
    const L = this.L, f = this.dist, W = L.W;
    const out = [[i, j]];
    let guard = L.W * L.H;
    while (guard-- > 0) {
      const here = f[L.idx(i, j)];
      if (here === 0) break;
      let best = null, bd = here;
      for (const [di, dj, w] of N8) {
        const ni = i + di, nj = j + dj;
        if (!L.inside(ni, nj)) continue;
        if (di && dj && (!this.passable(i + di, j) || !this.passable(i, j + dj))) continue;
        const v = f[nj * W + ni];
        if (v < bd - 1e-4) {
          bd = v;
          best = [ni, nj];
        }
      }
      if (!best) break;
      i = best[0];
      j = best[1];
      out.push([i, j]);
    }
    return out;
  }

  /** a clear straight walk between two world points (every sample on open ground, with clearance) */
  clear(a, b) {
    const L = this.L;
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.3);
    for (let s = 1; s < n; s++) {
      const x = a.x + ((b.x - a.x) * s) / n, z = a.z + ((b.z - a.z) * s) / n;
      for (const [ox, oz] of [[0, 0], [0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]]) {
        const [i, j] = L.worldToTile(x + ox, z + oz);
        if (!this.passable(i, j)) return false;
      }
    }
    return true;
  }

  /** world-space route from a point to the spire: tile descent, string-pulled */
  route(from, head = []) {
    const L = this.L;
    let [i, j] = L.worldToTile(from.x, from.z);
    if (!L.inside(i, j) || !isFinite(this.dist[L.idx(i, j)])) {
      // off the field (an entry, or knocked astray): start from the nearest reachable tile
      const near = this.nearestReachable(i, j);
      if (!near) return null;
      [i, j] = near;
    }
    const tiles = this.descend(i, j);
    const raw = [from.clone(), ...tiles.slice(1).map(([a, b]) => L.tileCenter(a, b))];
    raw[raw.length - 1] = L.hqCenter.clone();
    // string pulling: from each kept point, jump to the farthest point still in clear sight
    const pts = [raw[0]];
    let k = 0;
    while (k < raw.length - 1) {
      let m = raw.length - 1;
      while (m > k + 1 && !this.clear(raw[k], raw[m])) m--;
      pts.push(raw[m]);
      k = m;
    }
    return [...head, ...pts];
  }

  nearestReachable(i, j) {
    const L = this.L;
    let best = null, bd = Infinity;
    for (let r = 0; r < 6 && !best; r++)
      for (let y = j - r; y <= j + r; y++)
        for (let x = i - r; x <= i + r; x++) {
          if (!L.inside(x, y) || !isFinite(this.dist[L.idx(x, y)]) || this.dist[L.idx(x, y)] === 0) continue;
          const d = Math.hypot(x - i, y - j);
          if (d < bd) {
            bd = d;
            best = [x, y];
          }
        }
    return best;
  }

  /** the route a new arrival from entry e takes: in from off the map, then the field */
  entryRoute(e) {
    const L = this.L;
    const off = L.tileCenter(e[0], e[1]);
    const [i, j] = this.entryTile(e);
    const first = L.tileCenter(i, j);
    return this.route(first, [off]);
  }
}
