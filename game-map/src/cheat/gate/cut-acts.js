// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [가려진 면을 칠하지 않는다](../../../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// 화면을 넓게 덮으면서 화소를 버리는 명령(discard)이 든 재질을, 그 명령만 뺀 쌍둥이로 그린다. 색 계산은 같다.
// 물체와 재질은 건드리지 않고 그리기 명령을 보낼 때 재질만 바꿔 건넨다. 끄면 다음 그리기부터 원래 재질이다.
import { solidOf } from '../../world-real/cover-split.js';
import { mapKind } from '../parts/kinds.js';
import { everyDiscard, twinOf } from './twins.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:cut-acts');
/** terrain-shader.js 에서 평면도 밖의 화소를 버리는 줄. */
const planEdge = 'if (any(lessThan(farUv, -spill)) || any(greaterThan(farUv, 1. + spill))) discard;';
const all = text => text.replace(everyDiscard, '');
/** 마른 칸의 땅(terrainSolid)에 물 자리를 버리는 줄을 되돌려 놓는다. 물 칸처럼 이미 그 줄이 있는 재질은 그대로다. */
const wetSpot = 'if (layer.r > .68 && terrainHeight > .02) discard;', dryMark = 'float paved = yard.r;';
const wetAgain = text => text.includes(wetSpot) ? text : text.replace(dryMark, dryMark + '\n        ' + wetSpot);
/** 일마다 [재질의 무리, 셰이더 글을 고치는 법]. 고치는 법이 없는 둘은 게임이 만들어 둔 쌍둥이(cover-split.js)를 쓴다. */
export const cuts = {
  cutEdge: ['ground', text => text.replace(planEdge, '')], cutBoth: ['ground', all], cutOld: ['ground', wetAgain], cutBank: ['bank', all],
  cutConcrete: ['concrete'], cutWalls: ['walls'], cutWater: ['water', all], cutFar: ['far', all], cutRidge: ['ridge', all],
};
const names = Object.keys(cuts), namesOf = Map.groupBy(names, name => cuts[name][0]);
const byKey = [['gyeongan-ground-surface', 'ground'], ['gyeongan-bank-surface', 'bank'], ['far-ground', 'far'], ['far-bridge', 'far'], ['far-ridge', 'ridge']];
const byName = new Map([['GyeonganSurveyWater', 'water'], ['Far Han River', 'far']]);
/** 가림 점묘가 붙었지만 게임이 쌍둥이로 바꾸지 않는 메시. 다리와 고가는 건물 기초와 재질을 함께 쓸 뿐 옅어지는 일이 없고, 담장과 옹벽은 한 묶음이라 cover-split.js 가 나누지 않는다. */
const coveredFamily = name => name === 'Street walls' ? 'walls' : mapKind(name) === 'bridges' ? 'concrete' : '';
const keyOf = material => material.isMeshStandardMaterial ? material.customProgramCacheKey() : '';

/** 버리는 명령을 뺄 수 있는 재질의 무리. 없으면 빈 글이다. */
export function cutFamily(material, object) {
  const key = keyOf(material);
  if (key.includes('|battle-cover')) return coveredFamily(object.name);
  return byKey.find(([head]) => key.startsWith(head))?.[1] ?? (material.isShaderMaterial ? byName.get(object.name) ?? byName.get(material.name) : undefined) ?? '';
}

/** `ready(이름들)` 은 켜기 전에 미리 엮을 일, `changed()` 는 `acts` 가 바뀌었다는 알림이다. */
export function openCutActs(renderer, acts, count) {
  const { renderBufferDirect } = renderer, families = new WeakMap(), byObject = new Map(), waiting = new Map(), made = new Map(names.map(name => [name, new Map()]));
  let on = [];
  /** 재질의 열쇠는 한 번만 읽는다. 다리와 담장은 다른 물체도 같은 재질을 써서 물체의 이름으로 가른다. */
  function familyOf(material, object) {
    let family = families.get(material);
    if (family === undefined) families.set(material, family = keyOf(material).includes('|battle-cover') ? byObject : cutFamily(material, object));
    if (family !== byObject) return family;
    if (!byObject.has(object.name)) byObject.set(object.name, coveredFamily(object.name));
    return byObject.get(object.name);
  }
  function twinFor(name, material) {
    const cut = cuts[name][1], kept = made.get(name);
    if (!cut) return solidOf(material);
    let known = kept.get(material);
    if (!known) {
      const found = { lost: false };
      known = twinOf(material, name, cut, () => { found.lost = true; });
      if (!known) return;
      known.found = found;
      // 조각이 떠나며 재질을 지우면 쌍둥이도 함께 지운다.
      known.gone = () => { kept.delete(material); known.twin.dispose(); material.removeEventListener('dispose', known.gone); };
      material.addEventListener('dispose', known.gone);
      kept.set(material, known);
    }
    // 조각의 땅은 평면도 밖을 버리는 줄이 없고 마른 칸은 하나도 없다. 뺄 줄이 없는 재질은 엮어 본 뒤 원래대로 그리고 세지 않는다.
    if (known.found.lost) return;
    known.read();
    return known.twin;
  }
  const send = (material, [camera, from, geometry, , object, group]) => renderBufferDirect.call(renderer, camera, from, geometry, material, object, group);
  /** 색도 깊이도 적지 않고 한 번 그려 셰이더를 엮는다. 바로 뒤에 원래 재질로 그리므로 화면은 같다. */
  function warm(name, given) {
    const [, , , material, object] = given, done = waiting.get(name);
    if (!done || done.has(object)) return;
    done.add(object);
    const twin = twinFor(name, material);
    if (!twin) return;
    twin.colorWrite = twin.depthWrite = false;
    try { send(twin, given); } finally { twinFor(name, material); }
  }
  // 그림자는 `from` 이 비어 있고 깊이 재질로 그린다.
  renderer.renderBufferDirect = (...given) => {
    const [, from, , material, object] = given, family = from && (on.length || waiting.size) ? familyOf(material, object) : undefined;
    if (!family) return send(material, given);
    for (const name of namesOf.get(family)) if (!on.includes(name)) warm(name, given);
    const name = on.find(each => cuts[each][0] === family), twin = name && twinFor(name, material);
    send(twin || material, given);
    if (twin && !made.get(name).get(material)?.found.lost) count(name);
  };
  return {
    ready(wanted) { for (const name of names) if (wanted.has(name) && !waiting.has(name)) waiting.set(name, new WeakSet()); },
    changed() { on = names.filter(name => acts.has(name)); },
    close() {
      renderer.renderBufferDirect = renderBufferDirect;
      on = []; waiting.clear();
      for (const kept of made.values()) for (const { gone } of [...kept.values()]) gone();
    },
  };
}
