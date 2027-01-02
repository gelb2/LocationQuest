// 정본: [계절](../../../design/GRAPHICS-RENDERING-CANON.md#계절)
/** The season the map shows: 0 spring, 1 summer, 2 autumn, 3 winter. The address chooses it (`season=winter`); summer without it. */
export const seasons = ['spring', 'summer', 'autumn', 'winter'];
const asked = seasons.indexOf(new URLSearchParams(globalThis.location?.search).get('season'));
/** Shared by every material that changes with the season. */
export const seasonUniform = { value: asked < 0 ? 1 : asked };
const listeners = new Set();

/** Calls `fn(season)` whenever the season changes. Returns the call that stops it. */
export function onSeason(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Shows `name` (a season's name or number). */
export function setSeason(name) {
  const index = typeof name === 'number' ? name : seasons.indexOf(name);
  if (!(index >= 0 && index < 4) || index === seasonUniform.value) return;
  seasonUniform.value = index;
  for (const fn of listeners) fn(index);
}

// The switch for checking the seasons by hand in the developer tools, besides the season buttons of the explore panel.
if (globalThis.window) globalThis.window.lqSeason = setSeason;

/** Fresh snow, linear. */
export const snowColor = 'vec3(.80, .84, .89)';

/** Lets snow lie on the upward faces of `material` in winter (roofs). Keeps whatever the material already changes in its shader. */
export function snowOn(material, cover = .92) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.season = seasonUniform;
    shader.fragmentShader = 'uniform float season;\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (season > 2.5) diffuseColor.rgb = mix(diffuseColor.rgb, ${snowColor}, smoothstep(.5, .88, inverseTransformDirection(normal, viewMatrix).y) * ${cover.toFixed(2)});`);
  };
  material.customProgramCacheKey = () => key.call(material) + ':snow';
  return material;
}
