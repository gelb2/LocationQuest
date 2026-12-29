// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 외벽 셰이더(world-real/factory/facade-skin.js)는 꼭짓점이 준 벽 색과 창틀 색을 화소마다 거듭제곱(2.2)해 밝기로 바꾼다. 한 벽의 꼭짓점은 모두 같은 색이라 화소마다 답이 같다.
// 켜면 같은 셈을 꼭짓점에서 한 번 하고, 화소는 넘어온 값을 그대로 쓴다. 넘기는 값의 수는 늘지 않는다.
import { Material } from 'three';
import { mirrorOf, readMirror } from '../../world-real/material-mirror.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:wall-pow');
const vertex = 'vTint = tint; vTrim = trim;', tint = 'pow(vTint.rgb / 255., vec3(2.2))', trim = 'pow(vTrim.rgb / 255., vec3(2.2))';
const once = (text, from) => text.split(from).length === 2;
/** 세 곳을 모두 찾았고 색을 다른 곳에서 읽지 않을 때만 고친다. 네 번째 값(마모와 때)은 그대로 넘긴다. */
export function liftPow(shader) {
  const { vertexShader, fragmentShader } = shader, moved = fragmentShader.replace(tint, 'vTint.rgb').replace(trim, 'vTrim.rgb');
  if (!once(vertexShader, vertex) || !once(fragmentShader, tint) || !once(fragmentShader, trim) || moved.match(/\bv(?:Tint|Trim)\.(?!a\b)/g).length !== 2) return false;
  shader.vertexShader = vertexShader.replace(vertex, 'vTint = vec4(pow(tint.rgb / 255., vec3(2.2)), tint.a); vTrim = vec4(pow(trim.rgb / 255., vec3(2.2)), trim.a);');
  shader.fragmentShader = moved;
  return true;
}

export function openWallPow({ renderer, count }) {
  const { renderBufferDirect } = renderer, made = new Map();
  let on = false, waiting, lost = false;
  function twinFor(own) {
    let known = made.get(own);
    if (!known) {
      const { id, uuid } = new Material(), twin = mirrorOf(own, { id, uuid,
        onBeforeCompile(shader, from) { own.onBeforeCompile(shader, from); if (!liftPow(shader)) lost = true; },
        customProgramCacheKey: () => own.customProgramCacheKey() + '|lq-cheat wallPow' });
      // 조각이 떠나며 재질을 지우면 쌍둥이도 함께 지운다.
      known = { twin, gone() { made.delete(own); twin.dispose(); own.removeEventListener('dispose', known.gone); } };
      own.addEventListener('dispose', known.gone);
      made.set(own, known);
    }
    readMirror(known.twin, own);
    return known.twin;
  }
  // 그림자는 장면이 비어 있고 깊이 재질로 그린다.
  const mine = (camera, from, geometry, material, object, group) => {
    if (!(on || waiting) || !from || group?.stage || object?.sheaves || geometry?.userData?.cutSlot || !material.isMeshStandardMaterial || !material.userData.skinned) { renderBufferDirect.call(renderer, camera, from, geometry, material, object, group); return; }
    if (on) {
      renderBufferDirect.call(renderer, camera, from, geometry, twinFor(material), object, group);
      if (!lost) count();
      return;
    }
    // 켜기 전에 색도 깊이도 적지 않고 한 번 그려 셰이더를 엮는다. 바로 뒤에 원래 재질로 그리므로 화면은 같다.
    if (!waiting.has(material)) {
      waiting.add(material);
      const twin = twinFor(material);
      twin.colorWrite = twin.depthWrite = false;
      renderBufferDirect.call(renderer, camera, from, geometry, twin, object, group);
    }
    renderBufferDirect.call(renderer, camera, from, geometry, material, object, group);
  };
  if (renderBufferDirect) renderer.renderBufferDirect = mine;
  return {
    has: () => !lost,
    ready() { waiting ??= new WeakSet(); },
    start() { on = true; return () => { on = false; }; },
    close() {
      if (renderer.renderBufferDirect === mine) renderer.renderBufferDirect = renderBufferDirect;
      waiting = undefined;
      for (const { gone } of [...made.values()]) gone();
    },
  };
}
