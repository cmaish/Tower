// Procedural hard-surface modeling toolkit. Parts are baked into one merged
// geometry with per-vertex color and material properties (metal, rough, emissive).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createModelMaterial } from './materials.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Color();

// Common palette (sRGB hex). Kept here so every model shares a design language.
export const PAL = {
  // Perimeter Command (player): weathered tan/olive concrete + gunmetal, hazard yellow, cyan lights
  concrete: 0x9c968a,
  concreteDark: 0x6c675e,
  sand: 0xc2b08a,
  tan: 0xb8a37a,
  olive: 0x76785a,
  oliveDark: 0x50533c,
  gunmetal: 0x50555b,
  steel: 0x9aa0a6,
  darkSteel: 0x34373c,
  black: 0x141516,
  hazard: 0xd8a420,
  rubber: 0x1c1c1c,
  cyan: 0x39d7ff,
  amber: 0xffa830,
  glass: 0x1d2b33,
  // Crimson Legion (enemy): charcoal + crimson, red lights
  charcoal: 0x2e2e33,
  charcoal2: 0x3e3e45,
  crimson: 0xa31d1d,
  crimsonBright: 0xc42a20,
  red: 0xff2a1a,
  bone: 0xb5ad9c,
  // misc
  copper: 0xb06a3a,
  viridium: 0x3dff6e,
};

export class Mesher {
  constructor() {
    this.parts = [];
  }

  /** Bake a geometry with transform + material properties. */
  add(geo, o = {}) {
    let g = geo;
    if (!g.index) g = mergeVertices(g, 1e-4);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = o.p || [0, 0, 0];
    const r = o.r3 || [0, 0, 0];
    const s = o.s || [1, 1, 1];
    _e.set(r[0], r[1], r[2], o.order || 'XYZ');
    _q.setFromEuler(_e);
    _m.compose(new THREE.Vector3(p[0], p[1], p[2]), _q, new THREE.Vector3(s[0], s[1], s[2]));
    g.applyMatrix4(_m);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const mat = new Float32Array(n * 3);
    _c.set(o.c ?? 0x888888);
    if (o.tint) _c.multiplyScalar(o.tint);
    const metal = o.m ?? 0.5, rough = o.ro ?? 0.55, emis = o.e ?? 0;
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r;
      col[i * 3 + 1] = _c.g;
      col[i * 3 + 2] = _c.b;
      mat[i * 3] = metal;
      mat[i * 3 + 1] = rough;
      mat[i * 3 + 2] = emis;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('matProps', new THREE.BufferAttribute(mat, 3));
    // crystal shading (glossy, fresnel-lit, iridescent, self-glowing): `glass: 0..1`
    g.setAttribute('aGlass', new THREE.BufferAttribute(new Float32Array(n).fill(o.glass ?? 0), 1));
    this.parts.push(g);
    return this;
  }

  box(w, h, d, o = {}) {
    const bev = o.bevel ?? Math.min(w, h, d) * 0.12;
    const geo = bev > 0.001 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(bev, Math.min(w, h, d) * 0.45)) : new THREE.BoxGeometry(w, h, d);
    return this.add(geo, o);
  }
  cyl(rt, rb, h, o = {}) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 14, 1, o.open ?? false), o);
  }
  sphere(r, o = {}) {
    return this.add(new THREE.SphereGeometry(r, o.seg ?? 14, o.segV ?? 10, 0, Math.PI * 2, 0, o.thetaLen ?? Math.PI), o);
  }
  cone(r, h, o = {}) {
    return this.add(new THREE.ConeGeometry(r, h, o.seg ?? 12), o);
  }
  torus(r, t, o = {}) {
    return this.add(new THREE.TorusGeometry(r, t, o.segT ?? 8, o.seg ?? 20, o.arc ?? Math.PI * 2), o);
  }
  ico(r, o = {}) {
    return this.add(new THREE.IcosahedronGeometry(r, o.detail ?? 0), o);
  }

  /** Side profile [[z,y],...] extruded across X with chamfered edges. Forward is +Z. */
  extrudeX(profile, width, o = {}) {
    const bev = o.bevel ?? 0.05;
    const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y)));
    const depth = Math.max(0.001, width - bev * 2);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bev > 0,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 1,
      curveSegments: 6,
    });
    // (sx,sy,sz) -> (w/2 - sz - bev, sy, sx)  (det +1)
    const m = new THREE.Matrix4().set(0, 0, -1, depth / 2, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
    geo.applyMatrix4(m);
    return this.add(geo, o);
  }

  /** Top-down outline [[x,z],...] extruded upward along Y. */
  extrudeY(outline, height, o = {}) {
    const bev = o.bevel ?? 0.04;
    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    const depth = Math.max(0.001, height - bev * 2);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bev > 0,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 1,
      curveSegments: 8,
    });
    // (sx,sy,sz) -> (sx, sz + bev, -sy)
    const m = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, bev, 0, -1, 0, 0, 0, 0, 0, 1);
    geo.applyMatrix4(m);
    return this.add(geo, o);
  }

  /** Lathe a profile [[r,y],...] around Y. */
  lathe(profile, o = {}) {
    const geo = new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      o.seg ?? 16
    );
    return this.add(geo, o);
  }

  /** Mirror helper: calls fn(sign) for sign = 1 and -1 (X axis symmetry). */
  sym(fn) {
    fn(1);
    fn(-1);
    return this;
  }

  /** Alternating hazard stripes on a thin plate. */
  hazardStrip(len, h, d, o = {}) {
    const n = Math.max(2, Math.round(len / (h * 1.2)));
    const seg = len / n;
    const axis = o.axis ?? 'x';
    for (let i = 0; i < n; i++) {
      const off = -len / 2 + seg * (i + 0.5);
      const p = [...(o.p || [0, 0, 0])];
      if (axis === 'x') p[0] += off;
      else p[2] += off;
      const dims = axis === 'x' ? [seg, h, d] : [d, h, seg];
      this.box(dims[0], dims[1], dims[2], { ...o, p, bevel: 0, c: i % 2 ? PAL.black : PAL.hazard, m: 0.1, ro: 0.7 });
    }
    return this;
  }

  build() {
    if (!this.parts.length) return new THREE.BufferGeometry();
    const g = mergeGeometries(this.parts, false);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }
}

/** Convenience: build a mesh from a Mesher callback with a shared or new material. */
export function meshFrom(fn, material, { cast = true, receive = true } = {}) {
  const m = new Mesher();
  fn(m);
  const mesh = new THREE.Mesh(m.build(), material || createModelMaterial());
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/** Geometry-only variant (for caching / instancing). */
export function geoFrom(fn) {
  const m = new Mesher();
  fn(m);
  return m.build();
}
