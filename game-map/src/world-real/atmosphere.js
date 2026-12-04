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
  #ifdef HAZE_EDGE
    // Seen from above, the land around the map fades out so the map itself stays in focus.
    if (isOrthographic) {
      vec2 hazeGround = (cameraPosition + vFogEye * mat3(viewMatrix)).xz;
      haze = max(haze, smoothstep(30., 1250., length(max(abs(hazeGround - HAZE_EDGE.xy) - HAZE_EDGE.zw, 0.))) * .97);
    }
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, min(.97, haze));
#endif`;
const haze = THREE.ShaderChunk.fog_fragment;

/** Bounds of the map for the haze around it. Call before the first material compiles. */
export function hazeAround([west, north, east, south]) {
  const edge = [(west + east) / 2, (north + south) / 2, (east - west) / 2, (south - north) / 2].map(value => value.toFixed(1));
  THREE.ShaderChunk.fog_fragment = `#define HAZE_EDGE vec4(${edge.join(',')})\n` + haze;
}

// A last grade on top of the tone curve: deeper shadows, a little more colour and cooler darks. It costs no extra pass.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping(vec3 color) {
  vec3 tone = ACESFilmicToneMapping(color);
  float light = dot(tone, vec3(.2126, .7152, .0722));
  tone = mix(vec3(light), tone, 1.07);
  tone = mix(tone, tone * tone * (3. - 2. * tone), .34);
  return saturate(tone * mix(vec3(.94, .98, 1.06), vec3(1.02, 1.005, .98), smoothstep(.0, .55, light)));
}`);

// The shadow map covers the ground near the camera only, so its border fades out instead of cutting a line.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  'return mix( 1.0, shadow, shadowIntensity );', `
  vec2 shadowEdge = min(shadowCoord.xy, 1. - shadowCoord.xy);
  return mix(1., shadow, shadowIntensity * smoothstep(0., .08, min(shadowEdge.x, shadowEdge.y)));`);
