import * as THREE from 'three';

// A last grade on top of the tone curve: deeper shadows down to black, colour as the scene has it and cooler darks. It costs no extra pass.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping(vec3 color) {
  vec3 tone = ACESFilmicToneMapping(color);
  tone = mix(tone, tone * tone * (3. - 2. * tone), .48);
  tone = max(tone - .005, 0.) / .995;
  float light = dot(tone, vec3(.2126, .7152, .0722));
  tone = saturate(tone * mix(vec3(.90, .98, 1.12), vec3(1.03, 1.005, .96), smoothstep(.02, .50, light)));
  // Brights above 85% of the screen's scale come down by 37%, so white roofs and sunlit concrete keep their grain.
  vec3 shown = pow(tone, vec3(1. / 2.2));
  shown -= max(vec3(0.), shown - .85) * .37;
  return pow(shown, vec3(2.2));
}`);

// The shadow map covers the ground near the camera only, so its border fades out instead of cutting a line.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  'return mix( 1.0, shadow, shadowIntensity );', `
  vec2 shadowEdge = min(shadowCoord.xy, 1. - shadowCoord.xy);
  return mix(1., shadow, shadowIntensity * smoothstep(0., .08, min(shadowEdge.x, shadowEdge.y)));`);
