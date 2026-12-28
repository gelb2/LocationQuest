// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임) · [지도 거리 단계](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
import { drawRules, fadeSeconds, hold, nearer, stageOf } from '../shared/draw-rules.js';
import { touch } from './picture-size.js';

/** 두 단계를 점묘로 섞어 넘기는 시간(초). */
export const lodSeconds = fadeSeconds;
// 전투가 장마다 부른다. 경계를 적는 자리 하나를 다시 써서 새 객체를 만들지 않는다.
const line = { m: 0 };
/** `edge` m보다 가까운 단계인가. 아직 고른 적이 없으면 먼 쪽에 있던 것으로 본다. */
export function nearLevel(near, distance, edge) {
  line.m = edge;
  return nearer(line, Boolean(near), distance);
}
/** 전투의 유닛이 읽는 조건. */
export const rules = drawRules({ battle: true, touch });
/** 유닛의 단계. 0, 1, 2는 모형이고, 3은 그림판, 4는 그리지 않음이다. 그림판이 준비되지 않았으면(`carded` 가 거짓) 끝까지 모형으로 그린다. `pixels` 는 유닛의 길이가 그림에서 차지하는 화소, `away` 는 카메라에서 잰 거리(m), `rule` 은 그 종류의 조건이다. */
export function unitStage(rule, level, pixels, away = 1, carded = false) {
  const next = stageOf(rule, level, away, pixels * Math.max(1, away), 1);
  return next === rule.picture && !carded ? rule.picture - 1 : next;
}
/** 호위전차의 단계. */
export const unitLevel = (level, pixels) => unitStage(rules.escort, level, pixels);
/** 카메라가 이만큼(m) 움직이기 전에는 단계가 바뀌지 않는다. `reach` 는 1m 앞에서의 화소다. */
export function unitRoom(rule, level, reach, away, carded = false) {
  const { edges, picture, gone } = rule, end = edges[picture];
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
