// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 땅과 서울 벽을 색과 거칠기, 섞는 비율만 mediump 로 낮춘 쌍둥이로 그린다. 무엇을 낮추는지는 parts/precision-colour.js 에 있다.
// 물체와 재질은 건드리지 않고 그리기 명령을 보낼 때 재질만 바꿔 건넨다. 끄면 다음 그리기부터 원래 재질이다.
import { stageKind } from '../../world-real/stage-paint.js';
import { lowerColours, paints } from '../parts/precision-colour.js';
import { twinOf } from './twins.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:precision-colour-acts');
const ground = /^gyeongan-(?:ground|bank)-surface/;
/** 먼 두 단계의 벽도 원본과 userData를 공유한다. 가까운 벽과 그 가림용 사본만 원본 단계가 등록돼 있다. */
export function paintOf(material) {
  if (!material.isMeshStandardMaterial) return '';
  if (material.userData.skinned) return stageKind(material) === 'wall' ? 'walls' : '';
  return ground.test(material.customProgramCacheKey()) ? 'ground' : '';
}

const opener = (paint, name) => ({ renderer, count }) => {
  const { renderBufferDirect } = renderer, kinds = new WeakMap(), made = new Map();
  let on = false, waiting, lost = false;
  function mine(material) {
    let kind = kinds.get(material);
    if (kind === undefined) kinds.set(material, kind = paintOf(material));
    return kind === paint;
  }
  function twinFor(own) {
    let known = made.get(own);
    if (!known) {
      known = twinOf(own, name, text => lowerColours(text, paints[paint]), () => { lost = true; });
      // 조각이 떠나며 재질을 지우면 쌍둥이도 함께 지운다.
      known.gone = () => { made.delete(own); known.twin.dispose(); own.removeEventListener('dispose', known.gone); };
      own.addEventListener('dispose', known.gone);
      made.set(own, known);
    }
    known.read();
    return known.twin;
  }
  /** 이 재질로 이 물체를 처음 보내는가. */
  function first(material, object) {
    if (!waiting.has(material)) waiting.set(material, new WeakSet());
    const seen = waiting.get(material);
    return !seen.has(object) && Boolean(seen.add(object));
  }
  // 그림자는 장면이 비어 있고 깊이 재질로 그린다.
  const send = (camera, from, geometry, material, object, group) => {
    const draw = each => renderBufferDirect.call(renderer, camera, from, geometry, each, object, group);
    if (!(on || waiting) || !from || (paint === 'walls' && (group?.stage || object?.sheaves || geometry?.userData?.cutSlot)) || !mine(material)) return draw(material);
    if (on) { draw(twinFor(material)); if (!lost) count(); return; }
    // 켜기 전에 색도 깊이도 적지 않고 한 번 그려 셰이더를 엮는다. 바로 뒤에 원래 재질로 그리므로 화면은 같다.
    if (first(material, object)) { const twin = twinFor(material); twin.colorWrite = twin.depthWrite = false; draw(twin); }
    draw(material);
  };
  if (renderBufferDirect) renderer.renderBufferDirect = send;
  return {
    has: () => !lost,
    ready() { waiting ??= new WeakMap(); },
    start() { on = true; return () => { on = false; }; },
    close() {
      if (renderer.renderBufferDirect === send) renderer.renderBufferDirect = renderBufferDirect;
      waiting = undefined;
      for (const { gone } of [...made.values()]) gone();
    },
  };
};
export const openLowGround = opener('ground', 'lowGround'), openLowWalls = opener('walls', 'lowWalls');
