// Uniforms shared BY REFERENCE by every patched material. Write .value once per frame; never replace the objects.
import * as THREE from 'three';
export const MAX_HL = 12;
export const G = {
  uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 },
  uLamp: { value: 0 }, // street lamps / windows / signs: 0 off (day) .. 1 on (night)
  uFogColor: { value: new THREE.Color(0.1, 0.13, 0.2) }, uFogGlow: { value: new THREE.Color(0.3, 0.2, 0.1) }, // glow: warm city light scattered into low haze
  uFogDensity: { value: 0.0004 }, uFogFalloff: { value: 0.012 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) },
  uHLPos: { value: Array.from({ length: MAX_HL }, () => new THREE.Vector4()) }, // xyz + range (0 = unused)
  uHLDir: { value: Array.from({ length: MAX_HL }, () => new THREE.Vector4()) }, // xyz + cos outer
  uHLCol: { value: Array.from({ length: MAX_HL }, () => new THREE.Vector3()) },
  uHLN: { value: 0 }, // beams in use (loops stop here)
  uHLOcc: { value: Array.from({ length: MAX_HL }, () => new THREE.Vector4(1e4, 0, 0, 0)) }, // nearest car in each beam: distance, lateral, half width, roof height above the lamp
  uSunOn: { value: 1 }, // 0 = no direct sun/moon in this preset, 1 = sun without shadows, 2 = sun with shadows
  uLite: { value: 0 }, // 1 while a mirror pass renders: patched materials drop lamp highlights and vehicle beams
  uLampI: { value: 1 }, // street-lamp LIGHT multiplier (uLamp also drives windows and signs)
  uAmbI: { value: 1 }, // extra diffuse sky fill (presets)
  uHLBox: { value: new THREE.Vector4() }, // xz bounds of all active beams: min x, min z, max x, max z
  uBounce: { value: new THREE.Vector3() }, // light bounced between facades and road at street level (irradiance)
  uAmbE: { value: 0.3 }, // luminance of the open-sky irradiance, for shadow/ambient ratios
  uSkyMap: { value: null }, // graded equirect sky (linear HDR, no haze); sample with SKY_GLSL from materials.js
  uRoadRefl: { value: null }, uRoadReflMat: { value: new THREE.Matrix4() }, uRoadReflOn: { value: 0 },
  uWaterRefl: { value: null }, uWaterReflMat: { value: new THREE.Matrix4() }, uWaterReflOn: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) },
};
