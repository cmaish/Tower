// Sky dome, image-based lighting, sun + shadows, water/ice surface.
import * as THREE from 'three';
import { globalUniforms, DARK_PARS, darkApply } from '../core/materials.js';
import { WATER_LEVEL } from './level.js';

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const SKY_FRAG = /* glsl */ `
uniform vec3 uTop, uHorizon, uGround, uSunDir, uSunColor, uAuroraA, uAuroraB;
uniform float uTime, uStorm, uAurora;
varying vec3 vDir;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*n2(p); p*=2.03; a*=0.5;} return s; }
void main(){
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 col = y > 0.0 ? mix(uHorizon, uTop, pow(clamp(y, 0.0, 1.0), 0.55)) : mix(uHorizon, uGround, pow(clamp(-y * 3.0, 0.0, 1.0), 0.5));
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunColor * (pow(sd, 900.0) * 30.0 + pow(sd, 12.0) * 0.45 + pow(sd, 3.0) * 0.12);
  // streaky clouds
  if (y > 0.0) {
    vec2 cp = d.xz / (y + 0.12) * 1.6 + vec2(uTime * 0.01, 0.0);
    float c = smoothstep(0.45, 0.85, fbm(cp));
    vec3 cc = mix(uHorizon * 1.1, uSunColor * 0.8 + uHorizon * 0.4, pow(sd, 4.0));
    col = mix(col, cc * (1.0 - uStorm * 0.6), c * 0.55 * smoothstep(0.0, 0.25, y));
  }
  // the Afterlight: curtains of light, folded by noise, streaked vertically, brightest low in the sky
  if (uAurora > 0.0 && y > 0.0) {
    vec2 p = d.xz / (y + 0.22);
    float t = uTime * 0.035;
    float glow = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      vec2 q = p * (0.32 + fi * 0.07) + vec2(t * (1.0 + fi * 0.35), fi * 1.9);
      float fold = sin(q.x * 1.6 + fbm(q * 0.6 + t) * 4.2 + fi);
      float curtain = exp(-abs(q.y * 1.2 - fold * 0.7 - fi * 0.35) * 2.6);
      float rays = 0.45 + 0.55 * fbm(vec2(q.x * 9.0, q.y * 0.4 + t * 2.0));
      glow += curtain * rays * (1.0 - fi * 0.18);
    }
    float elev = smoothstep(0.02, 0.18, y) * (1.0 - smoothstep(0.55, 1.0, y) * 0.75);
    vec3 ac = mix(uAuroraA, uAuroraB, smoothstep(0.05, 0.45, y + fbm(p * 0.5) * 0.15));
    col += ac * glow * elev * uAurora;
    // stars where the sky is dark
    vec2 sp = d.xz / (y + 0.6) * 140.0;
    float st = step(0.996, h(floor(sp))) * smoothstep(0.1, 0.4, y) * (0.6 + 0.4 * sin(uTime * 2.0 + h(floor(sp) + 3.0) * 30.0));
    col += vec3(0.9, 0.92, 1.0) * st * uAurora * 0.6;
  }
  col *= 1.0 - uStorm * 0.55;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Environment {
  constructor(renderer, scene, theme, bounds) {
    this.scene = scene;
    this.theme = theme;
    const th = theme;
    // Sun direction from elevation/azimuth
    const el = THREE.MathUtils.degToRad(th.sunElev), az = THREE.MathUtils.degToRad(th.sunAzim);
    this.sunDir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();

    // --- Sky dome
    this.skyUniforms = {
      uTop: { value: new THREE.Color(th.skyTop) },
      uHorizon: { value: new THREE.Color(th.skyHorizon) },
      uGround: { value: new THREE.Color(th.skyGround) },
      uSunDir: { value: this.sunDir.clone() },
      uSunColor: { value: new THREE.Color(th.sunColor) },
      uTime: globalUniforms.uTime,
      uStorm: { value: 0 },
      uAurora: { value: th.aurora?.sky ?? 0 },
      uAuroraA: { value: new THREE.Color(th.aurora?.a ?? 0x8a5cff) },
      uAuroraB: { value: new THREE.Color(th.aurora?.b ?? 0x3fe0c8) },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    scene.add(this.sky);

    // --- Environment map (PMREM of a tone-neutral version of the sky)
    const envScene = new THREE.Scene();
    const envMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', ''),
      side: THREE.BackSide,
      depthWrite: false,
    });
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), envMat));
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = pmrem.fromScene(envScene, 0.02);
    scene.environment = this.envRT.texture;
    scene.environmentIntensity = th.envIntensity;
    pmrem.dispose();
    envMat.dispose();

    // --- Fog
    scene.fog = new THREE.FogExp2(th.fog, th.fogDensity);
    this.fogBase = new THREE.Color(th.fog);

    // --- Lights
    this.hemi = new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemiIntensity);
    scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(th.sunColor, th.sunIntensity);
    this.sunBase = th.sunIntensity;
    sun.castShadow = true;
    const ext = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) * 0.5 + 8;
    sun.shadow.camera.left = -ext;
    sun.shadow.camera.right = ext;
    sun.shadow.camera.top = ext;
    sun.shadow.camera.bottom = -ext;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 260;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    sun.shadow.radius = 2.5;
    sun.position.copy(this.sunDir).multiplyScalar(120);
    sun.target.position.set(0, 0, 0);
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;
    // the lightning light is added on the first strike: an unlit light still costs every pixel
    this.flashLight = null;
    this.storm = 0;
    this.lightning = 0;
  }

  setShadowSize(size) {
    const s = this.sun.shadow;
    if (s.mapSize.x === size) return;
    s.mapSize.set(size, size);
    if (s.map) {
      s.map.dispose();
      s.map = null;
    }
  }

  /** Storm intensity 0..1 darkens sky/sun, adds fog. */
  setStorm(v) {
    this.storm = v;
    this.skyUniforms.uStorm.value = v;
    this.sun.intensity = this.sunBase * (1 - v * 0.6);
    this.hemi.intensity = this.theme.hemiIntensity * (1 - v * 0.3);
    const f = this.fogBase.clone().lerp(new THREE.Color(0x2a3033), v * 0.6);
    this.scene.fog.color.copy(f);
    this.scene.fog.density = this.theme.fogDensity * (1 + v * 0.8);
  }

  strike(intensity = 1) {
    if (!this.flashLight) {
      this.flashLight = new THREE.DirectionalLight(0xbcd6ff, 0);
      this.flashLight.position.set(10, 80, -20);
      this.scene.add(this.flashLight);
    }
    this.lightning = Math.max(this.lightning, intensity);
  }

  update(dt) {
    if (!this.flashLight) return;
    if (this.lightning > 0) {
      this.lightning = Math.max(0, this.lightning - dt * 3.5);
      const flick = this.lightning * (0.6 + Math.random() * 0.4);
      this.flashLight.intensity = flick * 6;
    } else this.flashLight.intensity = 0;
  }
}

/** Water / ice plane. Depth from terrain heightmap gives shore foam + transparency. */
export function createWater(level, terrain, detailTex) {
  const th = level.theme;
  const U = {
    tDetail: { value: detailTex },
    tHeight: { value: terrain.heightTex },
    uHF: terrain.uniforms.uHF,
    uTime: globalUniforms.uTime,
    uShallow: { value: new THREE.Color(th.water) },
    uDeep: { value: new THREE.Color(th.waterDeep) },
    uWaterLevel: { value: WATER_LEVEL },
    uFrozen: { value: th.frozen ? 1 : 0 },
    uBump: { value: th.waterBump ?? 0.38 },
    uLava: { value: th.lava ? 1 : 0 },
    // the Long Night: dark water reflects nothing it is not lit by
    tDark: globalUniforms.tDark,
    uDark: globalUniforms.uDark,
    uDarkRect: globalUniforms.uDarkRect,
    uDarkFloor: globalUniforms.uDarkFloor,
    uDarkLamp: globalUniforms.uDarkLamp,
  };
  const mat = new THREE.MeshStandardMaterial({
    color: th.water,
    roughness: th.lava ? 0.75 : th.frozen ? 0.28 : th.waterRough ?? 0.05,
    metalness: 0,
    transparent: true,
    envMapIntensity: th.lava ? 0.3 : th.waterEnv ?? (th.frozen ? 0.9 : 1.4),
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWW = (modelMatrix * vec4(transformed,1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D tDetail, tHeight; uniform vec4 uHF; uniform float uTime, uWaterLevel, uFrozen, uBump, uLava;
        uniform vec3 uShallow, uDeep; varying vec3 vWW;
        ${DARK_PARS}
        vec3 wBump(vec3 surfPos, vec3 surfNorm, float h, float scale) {
          vec3 sx = dFdx(surfPos); vec3 sy = dFdy(surfPos);
          vec3 r1 = cross(sy, surfNorm); vec3 r2 = cross(surfNorm, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(h) * scale * r1 + dFdy(h) * scale * r2);
          return normalize(abs(det) * surfNorm - grad);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `vec2 huv = (vWW.xz - uHF.xy) / uHF.zw;
         float ground = texture2D(tHeight, huv).r;
         float depth = uWaterLevel - ground;
         if (depth < -0.02) discard;
         vec2 p = vWW.xz;
         float w1 = texture2D(tDetail, p * 0.05 + vec2(uTime * 0.010, uTime * 0.005)).g;
         float w2 = texture2D(tDetail, p * 0.083 - vec2(uTime * 0.007, -uTime * 0.009)).g;
         float w3 = texture2D(tDetail, p * 0.21 + vec2(uTime * 0.02, -uTime * 0.013)).r;
         float waveH = (w1 + w2) * 0.4 + w3 * 0.035;
         float foamN = texture2D(tDetail, p * 0.35 + vec2(uTime * 0.03, 0.0)).g;
         vec3 wc = mix(uShallow, uDeep, smoothstep(0.0, 1.1, depth));
         float foam = (1.0 - smoothstep(0.0, 0.16 + foamN * 0.12, depth)) * (0.5 + 0.5 * sin(uTime * 1.5 + depth * 40.0 + foamN * 6.0));
         float alpha = clamp(0.35 + depth * 0.9, 0.0, 0.93);
         float roughW = 0.0;
         vec3 lavaE = vec3(0.0);
         if (uLava > 0.5) {
           // slow-moving molten rock: a cooling crust over bright seams, crusted at the banks
           float fl = texture2D(tDetail, p * 0.07 + vec2(uTime * 0.012, uTime * 0.006)).g;
           float fl2 = texture2D(tDetail, p * 0.16 - vec2(uTime * 0.02, uTime * 0.008)).r;
           float n = fl * 0.6 + fl2 * 0.4;
           float crust = max(smoothstep(0.36, 0.58, n), (1.0 - smoothstep(0.0, 0.4, depth)) * 0.85);
           vec3 hot = mix(vec3(1.0, 0.28, 0.03), vec3(1.0, 0.72, 0.22), 1.0 - smoothstep(0.0, 0.12, abs(n - 0.4)));
           wc = mix(hot * 0.3, vec3(0.05, 0.035, 0.03), crust);
           lavaE = hot * (1.0 - crust) * (1.15 + 0.35 * sin(uTime * 1.3 + n * 12.0));
           alpha = 1.0;
           foam = 0.0;
           waveH = crust * 0.6 + n * 0.25;
           roughW = 0.25 * crust;
         }
         if (uFrozen > 0.5) {
           float crack = smoothstep(0.86, 0.97, texture2D(tDetail, p * 0.06).b);
           float frost = texture2D(tDetail, p * 0.2).g;
           wc = mix(uShallow * (0.9 + frost * 0.2), uDeep, smoothstep(0.2, 1.5, depth) * 0.6);
           wc = mix(wc, vec3(0.92, 0.96, 1.0), crack * 0.6 + (1.0 - smoothstep(0.0, 0.3, depth)) * 0.6);
           alpha = 0.92;
           foam = 0.0;
           waveH = frost * 0.3 + crack * 0.5;
           roughW = frost * 0.25;
         }
         float caus = smoothstep(0.55, 0.9, texture2D(tDetail, p * 0.3 + vec2(uTime * 0.03, uTime * 0.02)).a) * (1.0 - smoothstep(0.1, 0.9, depth));
         wc += uShallow * caus * 0.6 * (1.0 - uFrozen) * (1.0 - uLava);
         wc = mix(wc, vec3(0.85, 0.9, 0.9), foam * 0.8);
         diffuseColor.rgb = wc;
         diffuseColor.a = max(alpha, foam);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = clamp(roughness + foam * 0.6 + roughW, 0.02, 1.0);`
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += lavaE;')
      .replace('#include <opaque_fragment>', darkApply('vWW', '1.2') + '#include <opaque_fragment>')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         normal = wBump(-vViewPosition, normal, waveH, uFrozen > 0.5 ? 0.4 : uBump);`
      );
  };
  mat.customProgramCacheKey = () => 'water-v3';
  const w = level.hfNX * level.hfStep, h = level.hfNZ * level.hfStep;
  const geo = new THREE.PlaneGeometry(w, h, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(level.hfMinX + w / 2, WATER_LEVEL, level.hfMinZ + h / 2);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.name = 'water';
  return mesh;
}
