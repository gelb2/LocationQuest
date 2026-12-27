// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 지도의 재질을 화소 셰이더의 글만 고친 쌍둥이로 바꿔 보낸다. 무엇을 고칠지는 고침마다 한 파일이고(far-walls.js, far-ground.js), 여러 고침을 함께 켜면 쌍둥이 하나에 차례로 넣는다.
import { Material } from 'three';
import { mirrorOf, readMirror } from '../../world-real/material-mirror.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:repaint');
/** 카메라에서 60m보다 먼 화소는 1, 56m보다 가까우면 0이다. 직교로 내려다보는 지도는 늘 가까운 식을 쓴다. */
export const farShare = '(isOrthographic ? 0. : smoothstep(56. * 56., 60. * 60., dot(vViewPosition, vViewPosition)))';
/** 차례대로 바꾼다. 하나라도 꼭 한 번 나오지 않으면 아무것도 고치지 않고 undefined 다. */
export function rewrite(text, pairs) {
  for (const [from, to] of pairs) {
    if (text.split(from).length !== 2) return undefined;
    text = text.replace(from, () => to);
  }
  return text;
}

/** `edits` 는 이름 → `{ takes(재질), edit(셰이더 글) }` 이다. `edit` 이 undefined 를 주면 그 이름은 이 판에 없는 것이 된다. */
export function openRepaint({ renderer, acts, count }, edits) {
  const send = renderer.renderBufferDirect, names = Object.keys(edits), made = new Map(), fits = new WeakMap(), lost = new Set();
  let on = [], waiting, warmed = new WeakMap();
  const fitting = material => { let list = fits.get(material); if (!list) fits.set(material, list = names.filter(name => edits[name].takes(material))); return list; };
  function twinFor(own, wanted) {
    let known = made.get(own);
    if (!known) {
      known = { twins: new Map(), gone() { made.delete(own); for (const { twin } of known.twins.values()) twin.dispose(); own.removeEventListener('dispose', known.gone); } };
      // 조각이 떠나며 재질을 지우면 쌍둥이도 함께 지운다.
      own.addEventListener('dispose', known.gone);
      made.set(own, known);
    }
    const key = wanted.join(' ');
    let each = known.twins.get(key);
    if (!each) {
      const { id, uuid } = new Material();
      each = { frame: undefined, twin: mirrorOf(own, { id, uuid,
        onBeforeCompile(shader, from) {
          own.onBeforeCompile(shader, from);
          for (const name of wanted) { const next = edits[name].edit(shader.fragmentShader); if (next === undefined) lost.add(name); else shader.fragmentShader = next; }
        },
        customProgramCacheKey: () => own.customProgramCacheKey() + '|lq-cheat ' + key }) };
      known.twins.set(key, each);
    }
    // 값은 한 장에 한 번만 옮긴다. 같은 재질을 여러 조각이 나눠 쓴다.
    const { frame } = renderer.info.render;
    if (each.frame !== frame || frame === undefined) { readMirror(each.twin, own); each.frame = frame; }
    return each;
  }
  // 그림자는 장면이 비어 있고 깊이 재질로 그린다.
  const mine = (camera, from, geometry, material, object, group) => {
    const list = (on.length || waiting) && from && material.isMeshStandardMaterial ? fitting(material) : undefined;
    if (!list?.length) { send.call(renderer, camera, from, geometry, material, object, group); return; }
    // 켜기 전에 색도 깊이도 적지 않고 한 번 그려 셰이더를 엮는다. 바로 뒤에 제대로 그리므로 화면은 같다. 하나씩 켠 것과 모두 켠 것을 엮어 둔다.
    if (waiting) {
      let done = warmed.get(material);
      if (!done) warmed.set(material, done = new Set());
      const all = list.filter(name => waiting.has(name));
      for (const set of [...all.map(name => [name]), all]) {
        const key = set.join(' ');
        if (!key || done.has(key)) continue;
        done.add(key);
        const each = twinFor(material, set);
        each.twin.colorWrite = each.twin.depthWrite = false; each.frame = null;
        send.call(renderer, camera, from, geometry, each.twin, object, group);
      }
    }
    const wanted = list.filter(name => on.includes(name));
    if (!wanted.length) { send.call(renderer, camera, from, geometry, material, object, group); return; }
    send.call(renderer, camera, from, geometry, twinFor(material, wanted).twin, object, group);
    for (const name of wanted) if (!lost.has(name)) count(name);
  };
  if (send) renderer.renderBufferDirect = mine;
  return {
    has: name => names.includes(name) ? !lost.has(name) : undefined,
    ready(wanted) { for (const name of names) if (wanted.has(name)) (waiting ??= new Set()).add(name); },
    changed() { on = names.filter(name => acts.has(name)); },
    close() {
      if (renderer.renderBufferDirect === mine) renderer.renderBufferDirect = send;
      waiting = undefined; on = [];
      for (const { gone } of [...made.values()]) gone();
    },
  };
}
