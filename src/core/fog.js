// Atmospheric height fog: three's exponential fog plus a low-lying haze that
// pools in valleys and over water. Patched into the shared shader chunks so
// every lit material (terrain, models, water, foliage) picks it up.
import * as THREE from 'three';

const C = THREE.ShaderChunk;
C.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying float vFogHeight;
#endif`;
C.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vec4 fogWP = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    fogWP = instanceMatrix * fogWP;
  #endif
  vFogHeight = ( modelMatrix * fogWP ).y;
#endif`;
C.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying float vFogHeight;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
C.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    float hazeDist = 1.0 - exp( - vFogDepth * fogDensity * 1.1 );
    float hazeHeight = exp( - max( vFogHeight + 1.0, 0.0 ) * 0.5 );
    fogFactor = clamp( max( fogFactor, hazeDist * hazeHeight * 0.9 ), 0.0, 1.0 );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;
