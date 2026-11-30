// Terrain mesh + procedural splat-mapped PBR material with in-shader overlays.
import * as THREE from 'three';
import { DataUtils } from 'three';
import { clamp, smoothstep } from '../core/util.js';
import { globalUniforms, DARK_PARS, darkApply } from '../core/materials.js';
import { T, TILE, WATER_LEVEL } from './level.js';

const BUMP_FN = /* glsl */ `
vec3 tBump(vec3 surfPos, vec3 surfNorm, float h, float scale) {
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * scale * r1 + dFdy(h) * scale * r2);
  return normalize(abs(det) * surfNorm - grad);
}`;

export class Terrain {
  constructor(level, detailTex) {
    this.level = level;
    const L = level;
    const NX = L.hfNX, NZ = L.hfNZ;
    // --- geometry
    const pos = new Float32Array(NX * NZ * 3);
    const nrm = new Float32Array(NX * NZ * 3);
    for (let z = 0; z < NZ; z++)
      for (let x = 0; x < NX; x++) {
        const id = z * NX + x;
        pos[id * 3] = L.hfMinX + x * L.hfStep;
        pos[id * 3 + 1] = L.heights[id];
        pos[id * 3 + 2] = L.hfMinZ + z * L.hfStep;
        const hl = L.heights[z * NX + Math.max(0, x - 1)], hr = L.heights[z * NX + Math.min(NX - 1, x + 1)];
        const hd = L.heights[Math.max(0, z - 1) * NX + x], hu = L.heights[Math.min(NZ - 1, z + 1) * NX + x];
        const nx = hl - hr, ny = 2 * L.hfStep, nz = hd - hu;
        const len = Math.hypot(nx, ny, nz);
        nrm[id * 3] = nx / len;
        nrm[id * 3 + 1] = ny / len;
        nrm[id * 3 + 2] = nz / len;
      }
    const idx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
    let k = 0;
    for (let z = 0; z < NZ - 1; z++)
      for (let x = 0; x < NX - 1; x++) {
        const a = z * NX + x, b = a + 1, c = a + NX, d = c + 1;
        // alternate diagonal along slope for nicer cliffs
        if (Math.abs(L.heights[a] - L.heights[d]) < Math.abs(L.heights[b] - L.heights[c])) {
          idx[k++] = a; idx[k++] = c; idx[k++] = d;
          idx[k++] = a; idx[k++] = d; idx[k++] = b;
        } else {
          idx[k++] = a; idx[k++] = c; idx[k++] = b;
          idx[k++] = b; idx[k++] = c; idx[k++] = d;
        }
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();

    // --- mask texture (road, lateral, blight, dirt)
    const mask = new Uint8Array(NX * NZ * 4);
    const crystal = new Float32Array(NX * NZ);
    for (let z = 0; z < NZ; z++)
      for (let x = 0; x < NX; x++) {
        const wx = L.hfMinX + x * L.hfStep, wz = L.hfMinZ + z * L.hfStep;
        const [i, j] = L.worldToTile(wx, wz);
        const t = L.getType(i, j);
        if (t === T.CRYSTAL) crystal[z * NX + x] = 1;
      }
    const cb = blurGrid(crystal, NX, NZ, 3.5 * (L.theme.blightBoost ? 1.4 : 1));
    for (let z = 0; z < NZ; z++)
      for (let x = 0; x < NX; x++) {
        const id = z * NX + x;
        const wx = L.hfMinX + x * L.hfStep, wz = L.hfMinZ + z * L.hfStep;
        const [i, j] = L.worldToTile(wx, wz);
        const t = L.getType(i, j);
        const d = L.roadDist[id];
        let road = 1 - smoothstep(0.7, 1.2, d);
        if (t === T.BRIDGE || L.heights[id] < WATER_LEVEL - 0.2) road = 0;
        const lat = clamp(L.roadLat[id] / 2.4 + 0.5, 0, 1);
        const blight = clamp(cb[id] * 2.2 * (L.theme.blightBoost || 1), 0, 1);
        const hqd = Math.max(Math.abs(wx - L.hqCenter.x), Math.abs(wz - L.hqCenter.z));
        const dirt = Math.max((1 - smoothstep(1.0, 2.2, d)) * 0.38, (1 - smoothstep(3, 5.5, hqd)) * 0.9);
        mask[id * 4] = road * 255;
        mask[id * 4 + 1] = lat * 255;
        mask[id * 4 + 2] = blight * 255;
        mask[id * 4 + 3] = dirt * 255;
      }
    this.maskTex = new THREE.DataTexture(mask, NX, NZ, THREE.RGBAFormat);
    this.maskTex.magFilter = THREE.LinearFilter;
    this.maskTex.minFilter = THREE.LinearFilter;
    this.maskTex.needsUpdate = true;

    // --- tile state texture (buildable / occupied / high ground)
    this.tileData = new Uint8Array(L.W * L.H * 4);
    this.tileTex = new THREE.DataTexture(this.tileData, L.W, L.H, THREE.RGBAFormat);
    this.tileTex.magFilter = THREE.NearestFilter;
    this.tileTex.minFilter = THREE.NearestFilter;
    this.refreshTiles();

    // --- height texture (for water depth)
    const hdata = new Uint16Array(NX * NZ);
    for (let i = 0; i < NX * NZ; i++) hdata[i] = DataUtils.toHalfFloat(L.heights[i]);
    this.heightTex = new THREE.DataTexture(hdata, NX, NZ, THREE.RedFormat, THREE.HalfFloatType);
    this.heightTex.magFilter = THREE.LinearFilter;
    this.heightTex.minFilter = THREE.LinearFilter;
    this.heightTex.needsUpdate = true;

    // --- material
    const th = L.theme;
    const col = (h) => new THREE.Color(h);
    const b = L.bounds;
    this.uniforms = {
      tDetail: { value: detailTex },
      tMask: { value: this.maskTex },
      tTiles: { value: this.tileTex },
      uHF: { value: new THREE.Vector4(L.hfMinX, L.hfMinZ, (NX - 1) * L.hfStep, (NZ - 1) * L.hfStep) },
      uPlay: { value: new THREE.Vector4(b.minX, b.minZ, b.maxX, b.maxZ) },
      uTileCount: { value: new THREE.Vector2(L.W, L.H) },
      cBaseA: { value: col(th.baseA) },
      cBaseB: { value: col(th.baseB) },
      cDirt: { value: col(th.dirt) },
      cRock: { value: col(th.rock) },
      cRoad: { value: col(th.road) },
      cSand: { value: col(th.sand) },
      cBlight: { value: col(th.blight) },
      cVein: { value: col(th.vein) },
      uSnow: { value: th.snow },
      uRough: { value: th.roughness },
      uWaterLevel: { value: WATER_LEVEL },
      uTime: globalUniforms.uTime,
      uGrid: { value: 0 },
      uCursor: { value: new THREE.Vector2() },
      uFoot: { value: new THREE.Vector4(0, 0, 0, 0) },
      uFootColor: { value: new THREE.Color(0.3, 0.9, 1.2) },
      uRange: { value: new THREE.Vector4(0, 0, 0, 0) },
      uRangeColor: { value: new THREE.Color(0.35, 1, 0.55) },
      uRange2: { value: new THREE.Vector4(0, 0, 0, 0) },
      uRange2Color: { value: new THREE.Color(1, 0.4, 0.2) },
      uCloud: { value: 0.32 },
      uStorm: { value: 0 },
      // Afterlight: rain-wet ground and aurora light moving across it
      uWet: { value: th.wet || 0 },
      uAurora: { value: th.aurora?.ground ?? 0 },
      cAuroraA: { value: col(th.aurora?.a ?? 0x8a5cff) },
      cAuroraB: { value: col(th.aurora?.b ?? 0x3fe0c8) },
      // the power grid's fields (x, z, radius), drawn while building
      uFields: { value: Array.from({ length: 32 }, () => new THREE.Vector3()) },
      uFieldN: { value: 0 },
      uFieldShow: { value: 0 },
      tDark: globalUniforms.tDark,
      uDark: globalUniforms.uDark,
      uDarkRect: globalUniforms.uDarkRect,
      uDarkFloor: globalUniforms.uDarkFloor,
      uDarkLamp: globalUniforms.uDarkLamp,
    };
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: th.envIntensity * (0.8 + (th.wet || 0) * 0.9) });
    const U = this.uniforms;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, U);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTWorld; varying vec3 vTNormal;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vTWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
           vTNormal = normalize(mat3(modelMatrix) * objectNormal);`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D tDetail, tMask, tTiles;
          uniform vec4 uHF, uPlay, uFoot, uRange, uRange2;
          uniform vec2 uTileCount, uCursor;
          uniform vec3 cBaseA, cBaseB, cDirt, cRock, cRoad, cSand, cBlight, cVein, uFootColor, uRangeColor, uRange2Color;
          uniform float uSnow, uRough, uWaterLevel, uTime, uGrid, uCloud, uStorm, uWet, uAurora;
          uniform vec3 cAuroraA, cAuroraB;
          ${DARK_PARS}
          uniform vec3 uFields[32];
          uniform int uFieldN;
          uniform float uFieldShow;
          varying vec3 vTWorld; varying vec3 vTNormal;
          ${BUMP_FN}
          vec3 rangeRing(vec2 p, vec4 R, vec3 c) {
            if (R.w <= 0.0) return vec3(0.0);
            vec2 dv = p - R.xy;
            float d = length(dv);
            float ring = exp(-pow((d - R.z) / 0.085, 2.0));
            float ang = atan(dv.y, dv.x);
            float seg = floor(R.z * 3.0);
            float dash = step(0.4, fract(ang / 6.2831853 * seg + uTime * 0.05));
            float fill = (1.0 - smoothstep(R.z - 0.1, R.z, d)) * (0.05 + 0.035 * smoothstep(R.z * 0.6, R.z, d));
            return c * (ring * (0.35 + 0.65 * dash) * 2.2 + fill) * R.w;
          }`
        )
        .replace(
          '#include <color_fragment>',
          `
          vec2 wxz = vTWorld.xz;
          vec2 muv = (wxz - uHF.xy) / uHF.zw;
          vec4 mk = texture2D(tMask, muv);
          vec4 dA = texture2D(tDetail, wxz * 0.09);
          vec4 dB = texture2D(tDetail, wxz * 0.021 + vec2(0.37, 0.11));
          vec4 dC = texture2D(tDetail, wxz * 0.37 + vec2(0.5, 0.2));
          vec3 Nw = normalize(vTNormal);
          float slope = 1.0 - Nw.y;
          float vari = smoothstep(0.25, 0.75, dB.g + (dA.g - 0.5) * 0.25);
          float vari2 = smoothstep(0.4, 0.8, texture2D(tDetail, wxz * 0.0085 + vec2(0.71, 0.13)).g);
          vec3 col = mix(cBaseA, cBaseB, vari);
          col = mix(col, col * vec3(0.82, 0.9, 0.78), vari2 * (1.0 - uSnow));
          col *= 0.88 + 0.2 * dA.r + 0.1 * (dC.r - 0.5);
          col *= mix(0.92 + 0.14 * dC.a, 0.97 + 0.05 * dC.a, uSnow);
          float tRough = uRough;
          float bumpAmt = 0.07;
          // dirt patches
          float dirtW = smoothstep(0.38, 0.56, dB.r * 0.6 + dA.g * 0.55 + mk.a * 0.9 - 0.55);
          vec3 dirtCol = cDirt * (0.75 + 0.45 * dC.r) * (0.88 + 0.24 * dA.a);
          col = mix(col, dirtCol, dirtW);
          // shoreline
          float shore = 1.0 - smoothstep(uWaterLevel + 0.05, uWaterLevel + 0.3 + dA.g * 0.25, vTWorld.y);
          col = mix(col, cSand * (0.85 + 0.25 * dC.r), shore);
          float wet = 1.0 - smoothstep(uWaterLevel - 0.05, uWaterLevel + 0.25, vTWorld.y);
          col *= 1.0 - wet * 0.45;
          tRough = mix(tRough, 0.32, wet);
          // viridium blight
          float bl = smoothstep(0.12, 0.6, mk.b + (dA.g - 0.5) * 0.45);
          col = mix(col, cBlight * (0.65 + 0.55 * dA.r), bl * 0.92);
          float vein = smoothstep(0.80, 0.95, dA.b) * smoothstep(0.3, 0.85, mk.b);
          float pulse = 0.55 + 0.45 * sin(uTime * 1.7 + wxz.x * 0.35 + wxz.y * 0.25);
          vec3 tEm = cVein * vein * pulse * 1.4;
          col = mix(col, cVein * 0.25, vein * 0.5);
          tRough = mix(tRough, 0.55, bl * 0.5);
          // road
          float roadW = smoothstep(0.35, 0.65, mk.r + (dA.g - 0.5) * 0.3 + (dC.r - 0.5) * 0.16);
          float lat = (mk.g - 0.5) * 2.4;
          float rut = exp(-pow((abs(lat) - 0.52) / 0.15, 2.0));
          vec3 roadCol = cRoad * (0.8 + 0.32 * dC.r) * (0.9 + 0.18 * dC.a);
          roadCol *= 1.0 - rut * 0.3;
          roadCol = mix(roadCol, cDirt * 0.8, smoothstep(0.55, 0.9, abs(lat)) * 0.5);
          col = mix(col, roadCol, roadW);
          tRough = mix(tRough, 0.86 - rut * 0.2, roadW);
          bumpAmt = mix(bumpAmt, 0.05, roadW);
          // rock on slopes with triplanar strata
          vec3 tw = pow(abs(Nw), vec3(4.0));
          tw /= (tw.x + tw.y + tw.z);
          float sX = texture2D(tDetail, vTWorld.zy * vec2(0.11, 0.42)).b;
          float sZ = texture2D(tDetail, vTWorld.xy * vec2(0.11, 0.42) + 0.3).b;
          float strata = sX * tw.x + sZ * tw.z + dA.b * tw.y;
          float rockW = smoothstep(0.2, 0.4, slope + (dA.g - 0.5) * 0.22);
          vec3 rockCol = cRock * (0.5 + 0.8 * strata) * (0.85 + 0.3 * dC.r);
          col = mix(col, rockCol, rockW);
          tRough = mix(tRough, 0.8, rockW);
          bumpAmt = mix(bumpAmt, 0.12, rockW);
          // snow dusting on rock tops for arctic
          col = mix(col, vec3(0.86, 0.9, 0.95), uSnow * smoothstep(0.55, 0.85, Nw.y + dA.r * 0.2) * rockW);
          // rain puddles: darker, mirror-smooth, flat; damp everywhere else
          // low-frequency blobs, broken up a little at the edges, so puddles read as puddles
          float pm = texture2D(tDetail, wxz * 0.041 + vec2(0.13, 0.71)).g * 0.75 + texture2D(tDetail, wxz * 0.11 + vec2(0.57, 0.29)).r * 0.35;
          float puddle = smoothstep(0.62, 0.7, pm + dA.g * 0.05) * uWet * (1.0 - rockW) * (1.0 - bl);
          col = mix(col * (1.0 - uWet * 0.18), col * 0.5, puddle);
          tRough = mix(tRough * (1.0 - uWet * 0.4), 0.04, puddle);
          bumpAmt = mix(bumpAmt, 0.0, puddle);
          // soft shroud outside the playable area
          vec2 od = max(vec2(0.0), max(uPlay.xy - wxz, wxz - uPlay.zw));
          float outside = length(od);
          col *= 1.0 - smoothstep(2.0, 26.0, outside) * 0.45;
          diffuseColor.rgb = col;
          `
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
           {
            float e = 0.05;
            vec2 px = wxz + vec2(e, 0.0), pz = wxz + vec2(0.0, e);
            float h0 = dA.r * 0.45 + dC.r * 0.55;
            float hx = texture2D(tDetail, px * 0.09).r * 0.45 + texture2D(tDetail, px * 0.37 + vec2(0.5, 0.2)).r * 0.55;
            float hz = texture2D(tDetail, pz * 0.09).r * 0.45 + texture2D(tDetail, pz * 0.37 + vec2(0.5, 0.2)).r * 0.55;
            vec2 g = vec2(hx - h0, hz - h0) / e;
            vec3 nW = normalize(Nw + vec3(-g.x, 0.0, -g.y) * bumpAmt);
            normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
          }`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += tEm;
          if (uAurora > 0.0) {
            // aurora light drifting over the ground: slow coloured bands, lit by albedo like real light
            vec2 ap = wxz * 0.017 + vec2(uTime * 0.011, -uTime * 0.006);
            float a1 = texture2D(tDetail, ap).g;
            float a2 = texture2D(tDetail, ap * 1.7 + vec2(0.31, 0.57) - uTime * 0.004).b;
            float band = smoothstep(0.5, 0.86, a1 * 0.62 + a2 * 0.52);
            totalEmissiveRadiance += diffuseColor.rgb * mix(cAuroraA, cAuroraB, a2) * band * uAurora;
          }
          vec3 ov = rangeRing(wxz, uRange, uRangeColor) + rangeRing(wxz, uRange2, uRange2Color) * 0.7;
          if (uFieldShow > 0.002) {
            // the union of every powered field: a faint lit floor, tile lines, a bright rim
            float sd = 1e4;
            for (int i = 0; i < 32; i++) {
              if (i >= uFieldN) break;
              sd = min(sd, length(wxz - uFields[i].xy) - uFields[i].z);
            }
            float inside = 1.0 - smoothstep(-0.05, 0.05, sd);
            float rim = exp(-sd * sd / 0.012) * 0.55 + exp(-sd * sd / 0.5) * 0.12;
            vec2 fq = abs(fract(wxz / ${TILE.toFixed(1)}) - 0.5);
            float tl = smoothstep(0.45, 0.5, max(fq.x, fq.y));
            float wave = pow(0.5 + 0.5 * sin(sd * 1.6 + uTime * 2.4), 6.0);
            ov += vec3(0.3, 1.25, 1.75) * (inside * (0.012 + 0.035 * tl + 0.025 * wave * smoothstep(-6.0, 0.0, sd)) + rim) * uFieldShow;
          }
          if (uGrid > 0.0) {
            vec2 tc = (wxz - uPlay.xy) / ${TILE.toFixed(1)};
            vec2 ti = floor(tc);
            vec2 f = fract(tc);
            float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
            float line = 1.0 - smoothstep(0.0, 0.04, edge);
            if (ti.x >= 0.0 && ti.y >= 0.0 && ti.x < uTileCount.x && ti.y < uTileCount.y) {
              vec4 tt = texture2D(tTiles, (ti + 0.5) / uTileCount);
              float near = 1.0 - smoothstep(3.0, 11.0, length(wxz - uCursor));
              float free = tt.r * (1.0 - tt.g);
              ov += vec3(0.3, 0.9, 1.25) * (line * 0.16 * free + free * 0.008 + tt.b * free * 0.012) * near * uGrid;
            }
            if (wxz.x > uFoot.x && wxz.x < uFoot.z && wxz.y > uFoot.y && wxz.y < uFoot.w) {
              ov += uFootColor * (0.14 + line * 0.9) * uGrid;
            }
          }
          totalEmissiveRadiance += ov;`
        )
        .replace(
          '#include <opaque_fragment>',
          `float cloud = smoothstep(0.42, 0.78, texture2D(tDetail, wxz * 0.0065 + uTime * vec2(0.0036, 0.0014)).g);
           outgoingLight *= 1.0 - cloud * uCloud;
           ${darkApply('vTWorld', '2.6')}
           #include <opaque_fragment>`
        );
    };
    mat.customProgramCacheKey = () => 'terrain-v1';
    this.material = mat;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    this.mesh.name = 'terrain';
  }

  refreshTiles() {
    const L = this.level;
    for (let j = 0; j < L.H; j++)
      for (let i = 0; i < L.W; i++) {
        const id = L.idx(i, j);
        const buildable = L.type[id] === T.GRASS && L.elev[id] <= 1;
        this.tileData[id * 4] = buildable ? 255 : 0;
        this.tileData[id * 4 + 1] = L.occupant[id] ? 255 : 0;
        this.tileData[id * 4 + 2] = L.elev[id] === 1 ? 255 : 0;
        this.tileData[id * 4 + 3] = 255;
      }
    this.tileTex.needsUpdate = true;
  }

  setRange(x, z, r, color, alpha = 1) {
    this.uniforms.uRange.value.set(x, z, r, alpha);
    if (color !== undefined) this.uniforms.uRangeColor.value.set(color);
  }
  setRange2(x, z, r, color, alpha = 1) {
    this.uniforms.uRange2.value.set(x, z, r, alpha);
    if (color !== undefined) this.uniforms.uRange2Color.value.set(color);
  }
  clearRange() {
    this.uniforms.uRange.value.w = 0;
    this.uniforms.uRange2.value.w = 0;
  }
  setGrid(v) {
    this.uniforms.uGrid.value = v;
  }
  setCursor(x, z) {
    this.uniforms.uCursor.value.set(x, z);
  }
  setFootprint(i, j, w, h, ok) {
    const L = this.level;
    const x0 = i * TILE - L.halfW, z0 = j * TILE - L.halfH;
    this.uniforms.uFoot.value.set(x0, z0, x0 + w * TILE, z0 + h * TILE);
    this.uniforms.uFootColor.value.set(ok ? 0x5fe8ff : 0xff4f8b);
  }
  clearFootprint() {
    this.uniforms.uFoot.value.set(0, 0, 0, 0);
  }
}

function blurGrid(src, NX, NZ, sigma) {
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
