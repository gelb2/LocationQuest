// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임) · [지도 거리 단계](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
export const lodSeconds = .25;
export const nearLevel = (near, distance, edge) => distance < edge * (near ? 1.075 : .925);
export function unitLevel(level, pixels) {
  if (pixels >= 240 * (level === 0 ? .925 : 1.075)) return 0;
  return pixels >= 80 * (level < 2 ? .925 : 1.075) ? 1 : 2;
}

export function stepLod(state, distance, edge, time) {
  const near = nearLevel(state.near, distance, edge);
  if (state.time === undefined) state.fade = Number(near);
  else if (near === state.near) {
    const step = Math.max(0, time - state.time) / lodSeconds;
    state.fade = near ? Math.min(1, state.fade + step) : Math.max(0, state.fade - step);
  }
  state.near = near;
  state.time = time;
  return state.fade;
}

// 화면의 같은 점을 두 단계가 서로 반대로 선택한다.
export const screenDither = 'float screenDither() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }';

const skipped = [];
/** `run` 이 셰이더를 고치는 동안 `name` 처리만 건너뛴다. 안에서 다른 이름을 또 건너뛰어도 된다. */
export function without(name, run) {
  skipped.push(name);
  try { return run(); } finally { skipped.pop(); }
}

export function patchMaterial(material, name, edit) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) { compile.call(this, shader, renderer); if (!skipped.includes(name)) edit(shader); };
  material.customProgramCacheKey = () => key + '|' + name;
  material.needsUpdate = true;
}

const dithered = new WeakSet();
export function instanceDither(material) {
  if (dithered.has(material)) return;
  dithered.add(material);
  patchMaterial(material, 'instance-dither', shader => {
    shader.vertexShader = 'attribute float lodDither; varying float lodCover;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlodCover = lodDither;');
    const dither = shader.fragmentShader.includes('float screenDither()') ? '' : screenDither;
    shader.fragmentShader = 'varying float lodCover;\n' + dither + '\n' + shader.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      if (lodCover > 0. && screenDither() >= lodCover - 1.) discard;
      if (lodCover < 0. && screenDither() < -lodCover - 1.) discard;`);
  });
}
