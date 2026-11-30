// Shared material factories. All hard-surface models use a single PBR material
// driven by per-vertex color + per-vertex (metalness, roughness, emissive) and a
// triplanar procedural panel/grime detail map, so a whole vehicle hull renders
// in a single draw call while still reading as multi-material.
import * as THREE from 'three';

let PANEL_TEX = null;
export function setPanelTexture(t) {
  PANEL_TEX = t;
}

export const globalUniforms = {
  uTime: { value: 0 },
  // The Long Night: a world-space light mask (r = lit) over uDarkRect (minX, minZ, sizeX, sizeZ)
  tDark: { value: null },
  uDark: { value: 0 },
  uDarkRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  uDarkFloor: { value: 0.2 },
  uDarkLamp: { value: 1.0 },
};

/** GLSL: dim everything outside the light mask, leaving self-lit (emissive) light untouched */
export const DARK_PARS = /* glsl */ `
uniform sampler2D tDark;
uniform float uDark, uDarkFloor, uDarkLamp;
uniform vec4 uDarkRect;
`;
export const darkApply = (wpos, gain = '1.0') => /* glsl */ `
if (uDark > 0.0) {
  vec3 litC = texture2D(tDark, (${wpos}.xz - uDarkRect.xy) / uDarkRect.zw).rgb;
  float litD = max(litC.r, max(litC.g, litC.b));
  float kD = mix(1.0, uDarkFloor + (1.0 - uDarkFloor) * litD, uDark);
  // pools of coloured lamplight: what the light falls on is lit by it
  outgoingLight = (outgoingLight - totalEmissiveRadiance) * kD + totalEmissiveRadiance + diffuseColor.rgb * litC * litD * uDarkLamp * ${gain} * uDark;
}
`;

const MODEL_VERT_PARS = /* glsl */ `
attribute vec3 matProps;
attribute float aGlass;
varying vec3 vMatProps;
varying float vGlass;
varying vec3 vObjPos;
varying vec3 vObjNrm;
varying vec3 vWPos;
`;
const MODEL_VERT_MAIN = /* glsl */ `
vMatProps = matProps;
vGlass = aGlass;
vObjPos = position;
vObjNrm = normal;
#ifdef USE_INSTANCING
  vWPos = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
#else
  vWPos = (modelMatrix * vec4(position, 1.0)).xyz;
#endif
`;

const MODEL_FRAG_PARS = /* glsl */ `
uniform sampler2D uPanel;
uniform float uPanelScale;
uniform float uFlash;
uniform vec3 uFlashColor;
uniform vec3 uBuild;      // x: cut height (world y), y: enabled, z: glow width
uniform vec3 uBuildColor;
uniform float uEmissiveBoost;
uniform float uChar;      // 0..1 charred wreck
uniform float uRim;
uniform vec3 uRimColor;
uniform float uTime;
varying vec3 vMatProps;
varying float vGlass;
varying vec3 vObjPos;
varying vec3 vObjNrm;
varying vec3 vWPos;

vec4 triplanarPanel(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0));
  w /= (w.x + w.y + w.z + 1e-4);
  vec4 a = texture2D(uPanel, p.yz * uPanelScale);
  vec4 b = texture2D(uPanel, p.xz * uPanelScale + 0.37);
  vec4 c = texture2D(uPanel, p.xy * uPanelScale + 0.71);
  return a * w.x + b * w.y + c * w.z;
}
vec3 bumpPerturb(vec3 surfPos, vec3 surfNorm, float h, float scale) {
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * scale * r1 + dFdy(h) * scale * r2);
  return normalize(abs(det) * surfNorm - grad);
}
`;

export function createModelMaterial({
  metalnessScale = 1,
  roughnessScale = 1,
  panelScale = 0.32,
  envIntensity = 1.0,
  side = THREE.FrontSide,
  wind = 0,
} = {}) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 1,
    roughness: 1,
    envMapIntensity: envIntensity,
    side,
  });
  const u = {
    uPanel: { value: PANEL_TEX },
    uPanelScale: { value: panelScale },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1, 0.85, 0.7) },
    uBuild: { value: new THREE.Vector3(0, 0, 0.25) },
    uBuildColor: { value: new THREE.Color(0.4, 1.6, 2.4) },
    uEmissiveBoost: { value: 1 },
    uChar: { value: 0 },
    uRim: { value: 0 },
    uRimColor: { value: new THREE.Color(1, 0.9, 0.75) },
    uTime: globalUniforms.uTime,
    tDark: globalUniforms.tDark,
    uDark: globalUniforms.uDark,
    uDarkRect: globalUniforms.uDarkRect,
    uDarkFloor: globalUniforms.uDarkFloor,
    uDarkLamp: globalUniforms.uDarkLamp,
  };
  mat.userData.uniforms = u;
  mat.userData.metalnessScale = metalnessScale;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + MODEL_VERT_PARS)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n' +
          (wind
            ? `#ifdef USE_INSTANCING
                 vec2 wOff = instanceMatrix[3].xz;
               #else
                 vec2 wOff = vec2(0.0);
               #endif
               float wAmt = ${wind.toFixed(3)} * position.y * position.y;
               transformed.x += sin(uTime * 1.3 + wOff.x * 0.3 + wOff.y * 0.2) * wAmt;
               transformed.z += cos(uTime * 1.1 + wOff.x * 0.25) * wAmt * 0.6;
`
            : '') +
          MODEL_VERT_MAIN
      );
    if (wind) shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + MODEL_FRAG_PARS + DARK_PARS)
      .replace('#include <opaque_fragment>', darkApply('vWPos', '0.9') + '#include <opaque_fragment>')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (uBuild.y > 0.5 && vWPos.y > uBuild.x) discard;
        vec4 pnl = uPanelScale > 0.0 ? triplanarPanel(vObjPos, vObjNrm) : vec4(0.787, 0.0, 0.5, 0.0);`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float pw = smoothstep(0.04, 0.3, vMatProps.x);
        diffuseColor.rgb *= mix(1.0, pnl.r * 1.27, mix(0.1, 0.4, pw));
        diffuseColor.rgb *= 1.0 - pnl.g * 0.14;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7), pnl.a * 0.12 * vMatProps.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.022, 0.02), uChar * 0.92);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = clamp(vMatProps.y * ${roughnessScale.toFixed(3)} + pnl.g * 0.15 - pnl.a * 0.2 * vMatProps.x + uChar * 0.5, 0.06, 1.0);
        roughnessFactor = mix(roughnessFactor, 0.07, vGlass);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `float metalnessFactor = clamp(smoothstep(0.55, 0.95, vMatProps.x) * ${metalnessScale.toFixed(3)} * (1.0 - uChar), 0.0, 1.0);
        metalnessFactor = mix(metalnessFactor, 0.35, vGlass);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        normal = bumpPerturb(-vViewPosition, normal, pnl.b, 0.22 * (1.0 - vMatProps.z) * pw * (1.0 - vGlass));`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vColor.rgb * vMatProps.z * uEmissiveBoost * (1.0 - uChar);
        if (vGlass > 0.001) {
          // crystal: a lit rim, a thin-film colour shift with view angle, an inner depth gradient and
          // slow-moving glints; reads as glass and light without a transmission pass
          vec3 Vv = normalize(vViewPosition);
          float ndv = clamp(abs(dot(normal, Vv)), 0.0, 1.0);
          float fres = pow(1.0 - ndv, 2.6);
          vec3 film = 0.55 + 0.45 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + fres * 1.4 + vObjPos.y * 0.35 + uTime * 0.05));
          float depth = 0.45 + 0.55 * smoothstep(-0.4, 1.2, vObjPos.y);
          vec3 q = floor(vObjPos * 24.0);
          float glint = step(0.985, fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453 + uTime * 0.07));
          vec3 crystal = vColor.rgb * (0.1 + 0.32 * depth) + vColor.rgb * fres * 1.5 + film * fres * 0.55 + glint * 1.2;
          totalEmissiveRadiance += crystal * vGlass * uEmissiveBoost * (1.0 - uChar);
        }
        totalEmissiveRadiance += uFlash * uFlashColor;
        if (uRim > 0.0) {
          float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
          totalEmissiveRadiance += uRimColor * fres * uRim * (1.0 - uChar);
        }
        if (uChar > 0.01) {
          float ember = smoothstep(0.62, 0.9, pnl.g) * (0.6 + 0.4 * sin(uTime * 3.0 + vObjPos.x * 5.0));
          totalEmissiveRadiance += vec3(1.6, 0.35, 0.05) * ember * uChar * 0.6;
        }
        if (uBuild.y > 0.5) {
          float edge = 1.0 - smoothstep(0.0, uBuild.z, uBuild.x - vWPos.y);
          totalEmissiveRadiance += uBuildColor * edge * 2.5;
          float scan = step(0.5, fract(vWPos.y * 6.0 - uTime * 2.0));
          totalEmissiveRadiance += uBuildColor * 0.15 * scan;
        }`
      );
  };
  mat.customProgramCacheKey = () => `model-${roughnessScale}-${metalnessScale}-${wind}`;
  return mat;
}

/** Holographic placement ghost. */
export function createHologramMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(0.3, 1.0, 0.6) },
      uTime: globalUniforms.uTime,
    },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){
        vec4 wp = modelMatrix * vec4(position,1.0);
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), vV)), 2.0);
        float scan = 0.55 + 0.45 * sin(vW.y * 18.0 - uTime * 6.0);
        float flick = 0.9 + 0.1 * sin(uTime * 37.0);
        float a = (0.2 + f * 0.9) * scan * flick;
        gl_FragColor = vec4(uColor * a * 1.6, a);
      }`,
  });
}

/** Cloaked unit shimmer (stealth tanks). */
export function createCloakMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: globalUniforms.uTime,
      uReveal: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      uniform float uTime;
      void main(){
        vec3 p = position + normal * 0.03 * sin(uTime * 8.0 + position.y * 20.0);
        vec4 wp = modelMatrix * vec4(p,1.0);
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uReveal;
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), vV)), 3.0);
        float wave = 0.5 + 0.5 * sin(vW.x * 3.0 + vW.z * 2.0 + uTime * 4.0);
        float a = f * (0.25 + 0.35 * wave) + uReveal * 0.25;
        vec3 c = mix(vec3(0.55, 0.75, 1.0), vec3(1.0, 0.3, 0.25), uReveal);
        gl_FragColor = vec4(c * a, a);
      }`,
  });
}

/** Emissive additive material for beams, glows, energy fields. */
export function createGlowMaterial(color = 0xffffff, intensity = 3, opts = {}) {
  const c = new THREE.Color(color).multiplyScalar(intensity);
  return new THREE.MeshBasicMaterial({
    color: c,
    transparent: true,
    opacity: opts.opacity ?? 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: opts.side ?? THREE.FrontSide,
    toneMapped: true,
  });
}
