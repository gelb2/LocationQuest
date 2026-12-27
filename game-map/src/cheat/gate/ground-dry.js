// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [가려진 면을 칠하지 않는다](../../../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// 조각의 땅은 물 자리와 평면도 밖의 화소를 버리는 명령(discard)이 든 재질 하나로 그린다. 명령이 하나라도 있으면 아이폰의 GPU 는 건물에 가려진 땅까지 모두 칠한다.
// 켜면 물에서 8m 안에 든 32m 칸만 그 재질로 그리고, 나머지 칸은 명령만 뺀 쌍둥이로 그린다. 정점과 색인은 그대로이고, 물 칸이 있는 조각만 드로우콜이 하나 는다.
import { everyDiscard, twinOf } from './twins.js';
import { wetCells } from './wet-cells.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:ground-dry');
/** 땅의 재질인가. 게임이 이미 칸을 나눠 그리는 판(열쇠에 `|inside`)에서는 할 일이 없다. */
const divisible = material => { const key = material.isMeshStandardMaterial ? material.customProgramCacheKey() : ''; return key.startsWith('gyeongan-ground-surface') && !key.includes('|inside'); };

/** `tiles()` 는 지금 서 있는 조각이다. */
export function openGroundDry({ renderer, count, tiles = () => [] }) {
  const { renderBufferDirect } = renderer, tables = new WeakMap(), kinds = new WeakMap(), twins = new Map();
  let on = false, waiting;
  /** 도형 하나의 물 칸과 마른 칸. 조각의 물 자료로 한 번만 고른다. */
  function tableOf(geometry) {
    let table = tables.get(geometry);
    if (table) return table;
    const { spans } = geometry.userData, tile = spans && [...tiles()].find(({ slot }) => slot?.groundMesh?.geometry === geometry);
    if (!tile?.data) return;
    const wet = wetCells(spans, tile.data.surface.water);
    tables.set(geometry, table = { wet, dry: wet.map(each => 1 - each), split: wet.includes(1) });
    return table;
  }
  function twinFor(own) {
    let known = twins.get(own);
    if (!known) {
      known = twinOf(own, 'groundDry', text => text.replace(everyDiscard, ''), () => { known.lost = true; });
      // 조각의 재질을 지우면 쌍둥이도 함께 지운다.
      known.gone = () => { twins.delete(own); known.twin.dispose(); own.removeEventListener('dispose', known.gone); };
      own.addEventListener('dispose', known.gone);
      twins.set(own, known);
    }
    known.read();
    return known;
  }
  function isGround(material) {
    let kind = kinds.get(material);
    if (kind === undefined) kinds.set(material, kind = divisible(material));
    return kind;
  }
  const mine = (...given) => {
    const [camera, from, geometry, material, object, group] = given, send = paint => renderBufferDirect.call(renderer, camera, from, geometry, paint, object, group);
    // 그림자는 `from` 이 비어 있다. 셰이더를 준비하는 첫 그림은 삼각형 하나만 그리므로 나누지 않는다. 보낼 구간을 고르는 일(part-spans.js `hang`)이 걸린 메시만 나눌 수 있다.
    const table = (on || waiting) && from && geometry.userData.spans && geometry.drawRange.count === Infinity && Object.hasOwn(object, 'onBeforeRender') && isGround(material) ? tableOf(geometry) : undefined;
    if (!table) { send(material); return; }
    const known = twinFor(material), { twin } = known, { spans } = geometry.userData;
    if (!on) {
      // 켜기 전에 색도 깊이도 적지 않고 한 번 그려 셰이더를 엮는다. 바로 뒤에 원래 재질로 그리므로 화면은 같다.
      if (!waiting.has(material)) { waiting.add(material); twin.colorWrite = twin.depthWrite = false; send(twin); }
      send(material);
      return;
    }
    if (known.lost) { send(material); return; }
    if (!table.split) { send(twin); count(); return; }
    // 쉬는 칸의 표로 한쪽 칸을 빼고, 보낼 구간을 다시 고른다(part-spans.js `chooseSpans`).
    const { asleep } = spans, part = (skipped, paint) => { spans.asleep = skipped; object.onBeforeRender(renderer, from, camera, geometry, paint, group); send(paint); return spans.total; };
    try { if (part(table.wet, twin)) count(); part(table.dry, material); } finally { spans.asleep = asleep; }
  };
  if (renderBufferDirect) renderer.renderBufferDirect = mine;
  const lands = () => [...tiles()].map(({ slot }) => slot?.groundMesh).filter(mesh => mesh?.geometry.userData.spans && isGround(mesh.material));
  return {
    has: () => lands().length > 0,
    ready() { waiting ??= new WeakSet(); for (const { geometry } of lands()) tableOf(geometry); },
    start() { on = true; return () => { on = false; }; },
    close() {
      if (renderer.renderBufferDirect === mine) renderer.renderBufferDirect = renderBufferDirect;
      waiting = undefined;
      for (const { gone } of [...twins.values()]) gone();
    },
  };
}
