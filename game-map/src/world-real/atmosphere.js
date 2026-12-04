import * as THREE from 'three';

// Replaces the flat fog of every fogged material: haze thickens with distance and brightens towards the sun.
// The two vectors are the day and dusk sun of lighting-profile.json. A fog near value under 100 selects dusk.
THREE.ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogEye;
#endif`;
THREE.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogEye = mvPosition.xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogEye;
  uniform float fogNear;
  uniform float fogFar;
#endif`;
THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  float hazeAt = isOrthographic ? max(0., vFogDepth - fogNear) / fogFar * .42 : length(vFogEye) / fogFar;
  float haze = 1. - exp(-pow(hazeAt, 1.35));
  vec3 hazeSun = normalize((viewMatrix * vec4(fogNear < 100. ? vec3(-.868, .403, .292) : vec3(-.721, .635, .277), 0.)).xyz);
  float hazeAim = isOrthographic ? 0. : max(0., dot(normalize(vFogEye), hazeSun));
  vec3 hazeColor = fogColor * (.93 + .30 * pow(hazeAim, 3.)) + vec3(.16, .115, .06) * pow(hazeAim, 6.);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, min(.93, haze));
#endif`;

// The shadow map covers the ground near the camera only, so its border fades out instead of cutting a line.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  'return mix( 1.0, shadow, shadowIntensity );', `
  vec2 shadowEdge = min(shadowCoord.xy, 1. - shadowCoord.xy);
  return mix(1., shadow, shadowIntensity * smoothstep(0., .08, min(shadowEdge.x, shadowEdge.y)));`);
