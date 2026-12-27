// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임) · [지도 거리 단계](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
import { drawRules, hold, stageOf } from '../shared/draw-rules.js';
import { touch } from './picture-size.js';

export const lodSeconds = .25;
export const nearLevel = (near, distance, edge) => distance < edge * (near ? 1.075 : .925);
const { enemy: unitRule } = drawRules({ battle: true, touch }), { edges, picture, gone } = unitRule, end = edges[picture];
/** 유닛의 단계. 0, 1, 2는 모형이고, 3은 그림판, 4는 그리지 않음이다. 그림판이 준비되지 않았으면(`carded` 가 거짓) 끝까지 모형으로 그린다. `pixels` 는 유닛의 길이가 그림에서 차지하는 화소, `away` 는 카메라에서 잰 거리(m)다. */
export function unitLevel(level, pixels, away = 1, carded = false) {
  const next = stageOf(unitRule, level, away, pixels * Math.max(1, away), 1);
  return next === picture && !carded ? picture - 1 : next;
}
/** 카메라가 이만큼(m) 움직이기 전에는 단계가 바뀌지 않는다. `reach` 는 1m 앞에서의 화소다. */
export function unitRoom(level, reach, away, carded = false) {
  const nearest = level === 0 ? 0 : level === gone ? end.m * (1 - hold) : reach / (edges[level - 1].px * (1 + hold));
  const farthest = level === gone ? Infinity : level < (carded ? picture : picture - 1) ? reach / (edges[level].px * (1 - hold)) : end.m * (1 + hold);
  return Math.min(away - nearest, farthest - away);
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
