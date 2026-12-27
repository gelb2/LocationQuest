// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임) · [지도 거리 단계](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
export const lodSeconds = .25;
export const nearLevel = (near, distance, edge) => distance < edge * (near ? 1.075 : .925);
/** 단계마다 화소가 [이 값 이상, 이 값 미만]이면 그 단계에 머문다. */
export const unitSpans = [[240 * .925, Infinity], [80 * .925, 240 * 1.075], [0, 80 * 1.075]];
export function unitLevel(level, pixels) {
  const [near, middle, far] = unitSpans;
  if (pixels >= (level === 0 ? near[0] : middle[1])) return 0;
  return pixels >= (level < 2 ? middle[0] : far[1]) ? 1 : 2;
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

let skipped;
/** `run` 이 셰이더를 고치는 동안 `name` 처리만 건너뛴다. */
export function without(name, run) {
  const before = skipped;
  skipped = name;
  try { return run(); } finally { skipped = before; }
}

export function patchMaterial(material, name, edit) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) { compile.call(this, shader, renderer); if (name !== skipped) edit(shader); };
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
