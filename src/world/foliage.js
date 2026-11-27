// Leaf-card foliage: alpha-tested leaf-cluster cards arranged in a volumetric
// canopy with spherical normals (soft, believable lighting) and wind sway.
import * as THREE from 'three';
import { RNG } from '../core/util.js';
import { globalUniforms } from '../core/materials.js';
import { geoFrom } from '../core/modeling.js';

let LEAF_TEX = null;

/** 2x2 atlas of leaf clusters painted on canvas. */
export function leafTexture() {
  if (LEAF_TEX) return LEAF_TEX;
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const g = c.getContext('2d');
  const rng = new RNG(4242);
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * S, oy = Math.floor(cell / 2) * S;
    g.save();
    g.beginPath();
    g.rect(ox, oy, S, S);
    g.clip();
    // twigs
    g.strokeStyle = 'rgba(120,96,70,1)';
    g.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.moveTo(ox + S / 2, oy + S * 0.95);
      g.quadraticCurveTo(ox + rng.float(0.2, 0.8) * S, oy + S * 0.5, ox + rng.float(0.15, 0.85) * S, oy + rng.float(0.1, 0.4) * S);
      g.stroke();
    }
    // leaves: denser in the middle, lighter toward the top
    const n = 230;
    for (let k = 0; k < n; k++) {
      const a = rng.float(0, Math.PI * 2), r = Math.pow(rng.next(), 0.6) * S * 0.44;
      const x = ox + S / 2 + Math.cos(a) * r, y = oy + S / 2 + Math.sin(a) * r * 0.9;
      const light = 0.55 + 0.45 * (1 - (y - oy) / S) + rng.float(-0.15, 0.15);
      const hue = rng.float(65, 100), sat = rng.float(18, 34), lum = 46 + light * 34;
      g.fillStyle = `hsl(${hue},${sat}%,${lum}%)`;
      g.save();
      g.translate(x, y);
      g.rotate(rng.float(0, Math.PI * 2));
      const L = rng.float(9, 15);
      g.beginPath();
      g.ellipse(0, 0, L, L * 0.45, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = `hsla(${hue},${sat}%,${lum + 10}%,0.6)`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(-L, 0);
      g.lineTo(L, 0);
      g.stroke();
      g.restore();
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  LEAF_TEX = t;
  return t;
}

export function leafMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    map: leafTexture(),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0,
    envMapIntensity: 0.7,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 wo = instanceMatrix[3].xz;
        #else
          vec2 wo = vec2(0.0);
        #endif
        float sway = position.y * 0.035;
        transformed.x += sin(uTime * 1.4 + wo.x * 0.31 + wo.y * 0.17) * sway + sin(uTime * 4.1 + position.z * 3.0 + wo.x) * 0.015;
        transformed.z += cos(uTime * 1.1 + wo.y * 0.27) * sway * 0.7 + sin(uTime * 3.7 + position.x * 3.0 + wo.y) * 0.015;`
      );
    // subtle translucency: back-lit leaves glow a little toward the sun
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       totalEmissiveRadiance += diffuseColor.rgb * 0.13;`
    );
  };
  mat.customProgramCacheKey = () => 'leaf-v1';
  return mat;
}

/** Trunk + branches (uses the shared model material). */
export function leafTreeTrunk(seed, h) {
  const rng = new RNG(seed);
  return geoFrom((m) => {
    m.cyl(0.1, 0.2, h * 0.75, { p: [0, h * 0.37, 0], c: 0x3d2c20, m: 0, ro: 0.92, seg: 7 });
    for (let i = 0; i < 4; i++) {
      const a = rng.float(0, Math.PI * 2), L = rng.float(0.6, 1.0);
      m.cyl(0.04, 0.08, L, {
        p: [Math.cos(a) * L * 0.3, h * rng.float(0.5, 0.72) + L * 0.3, Math.sin(a) * L * 0.3],
        r3: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9],
        c: 0x3d2c20,
        m: 0,
        ro: 0.92,
        seg: 5,
      });
    }
  });
}

/** Canopy of leaf cards. */
export function leafCanopy(seed, h, theme) {
  const rng = new RNG(seed);
  const pos = [], nrm = [], uv = [], col = [], idx = [];
  const center = new THREE.Vector3(0, h * 0.78, 0);
  const rad = new THREE.Vector3(rng.float(1.15, 1.45), rng.float(0.95, 1.2), rng.float(1.15, 1.45));
  const cA = new THREE.Color(theme.treeColor), cB = new THREE.Color(theme.treeColor2);
  const N = 42;
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let k = 0; k < N; k++) {
    // point inside an ellipsoid shell, biased outward
    const dir = new THREE.Vector3(rng.float(-1, 1), rng.float(-0.7, 1), rng.float(-1, 1)).normalize();
    const r = rng.float(0.45, 1.0);
    const p = dir.clone().multiply(rad).multiplyScalar(r).add(center);
    const s = rng.float(0.85, 1.35) * (0.8 + r * 0.3);
    e.set(rng.float(0, Math.PI), rng.float(0, Math.PI * 2), rng.float(0, Math.PI));
    q.setFromEuler(e);
    const cell = rng.int(0, 3);
    const u0 = (cell % 2) * 0.5, v0 = cell < 2 ? 0.5 : 0;
    // spherical normal, nudged up for sky light
    n.copy(dir).add(new THREE.Vector3(0, 0.35, 0)).normalize();
    const shade = 0.62 + 0.38 * ((dir.y + 1) / 2);
    const c = cA.clone().lerp(cB, rng.next() * 0.7).multiplyScalar(shade * rng.float(0.9, 1.15) * 1.6);
    const base = pos.length / 3;
    for (const [cx, cy, uu, vv] of [[-0.5, -0.5, 0, 0], [0.5, -0.5, 0.5, 0], [0.5, 0.5, 0.5, 0.5], [-0.5, 0.5, 0, 0.5]]) {
      v.set(cx * s, cy * s, 0).applyQuaternion(q).add(p);
      pos.push(v.x, v.y, v.z);
      nrm.push(n.x, n.y, n.z);
      uv.push(u0 + uu * 0.98 + 0.005, v0 + vv * 0.98 + 0.005);
      col.push(c.r, c.g, c.b);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}
