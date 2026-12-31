// 정본: [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
// 그리는 끝의 글과, 재질마다 그것을 켜고 끄는 값. 단계 재질(stage-paint.js)도 부르므로 three.js 의 셰이더를 고치는 모듈을 부르지 않는다.
import { Vector3 } from 'three';
import { orShared } from './frame-shared.js';

const cutWhen = when => `
  #include <project_vertex>
  {
    vec4 reachAt = vec4(transformed, 1.);
    #ifdef USE_BATCHING
      reachAt = batchingMatrix * reachAt;
    #endif
    #ifdef USE_INSTANCING
      reachAt = instanceMatrix * reachAt;
    #endif
    // A corner past the end of what is drawn goes behind the far plane. A face with one such corner is lost almost whole,
    // so faces that can reach across the end are built short (world-real/bridges.js longestFace).
    if (${when}distance((modelMatrix * reachAt).xz, drawAim.xz) > drawEnd) gl_Position.z = 2. * gl_Position.w;
  }`;
const head = orShared('uniform vec3 drawAim;\nuniform float drawEnd;'), asked = 'uniform float reachOn;\n';
const always = cutWhen(''), whenAsked = cutWhen('reachOn > .5 && ');
const write = (shader, declared, cut) => { shader.vertexShader = shader.vertexShader.replace('#include <common>', declared).replace('#include <project_vertex>', cut); };
/** 늘 자르는 글. */
export const writeReach = shader => write(shader, head, always);
/** 재질마다 `reachOn` 으로 켜고 끄는 글. 원본의 글에 이미 있으면 다시 적지 않는다. */
export const writeSwitch = shader => { if (!shader.vertexShader.includes(asked)) write(shader, head + asked, whenAsked); };

/** 단계가 있는 재질마다 읽는 값의 자리. 값은 `from` 에서 읽으므로 이미 엮은 셰이더도 그리는 끝을 더한 다음 그림부터 켜진다. 꺼 둔 동안에는 `drawAim` 과 `drawEnd` 를 쓰지 않는다. */
const switches = new WeakMap(), off = { reachOn: { value: 0 }, drawAim: { value: new Vector3() }, drawEnd: { value: 0 } };
function switchOf(material) {
  let own = switches.get(material);
  if (!own) {
    own = { from: off, uniforms: {} };
    for (const name of Object.keys(off)) own.uniforms[name] = { get value() { return own.from[name].value; } };
    switches.set(material, own);
  }
  return own;
}
/** 그리는 끝을 더하기 전에도 같은 글로 엮게 하는 열쇠. 더한 재질과 더하지 않은 재질은 `reachOn` 의 값만 다르다. */
export function reachKey(material, key) { switchOf(material); return key + '|reach'; }
/** `material` 의 셰이더에 꺼 둔 그리는 끝을 적는다. `limitReach`(draw-reach.js)의 `add` 가 켠다. */
export function readyReach(material, shader) {
  writeSwitch(shader);
  Object.assign(shader.uniforms, switchOf(material).uniforms);
}
/** 꺼 둔 그리는 끝을 `on` 의 값으로 켠다. 꺼 둔 것이 없는 재질이면 거짓이다. */
export function turnOnReach(material, on) {
  const own = switches.get(material);
  if (own) own.from = on;
  return Boolean(own);
}
