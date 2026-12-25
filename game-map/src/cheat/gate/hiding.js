// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
import { enemyGroup } from '../../../../game-mode/src/enemies/assets.js';
import { scene } from '../../battle/scene.js';

/** 화면의 한 부분을 빼고 되돌린다. */
export function openHiding(lifetime) {
  // 그리는 층을 비워 화면과 그림자에서만 뺀다. 움직임과 사격의 계산은 그대로다. 풀에 넣어 둔 유닛도 함께 숨긴다.
  const effectNames = new Set(['Battle dust', 'Battle grit', 'Battle flames', 'Battle flak', 'Battle sprites', 'Battle cracks', 'Rod cloud', 'Rod beam']);
  const rootsOf = {
    escorts: () => scene.children.filter(child => child.name === 'Battle escorts'),
    enemies: () => [enemyGroup],
    effects: () => scene.children.filter(child => effectNames.has(child.name) || effectNames.has(child.material?.name)),
    pieces: () => scene.children.filter(child => child.name === 'Battle batch'),
  };
  const masks = new Map();
  let hidden, dimmed = false;
  /** 숨긴 뒤에 새로 들어온 것까지 숨긴다. */
  function hideMore() {
    if (hidden) for (const root of hidden) root.traverse(object => { if (object.layers.mask) { masks.set(object, object.layers.mask); object.layers.mask = 0; } });
    return masks.size;
  }
  /** `part` 를 화면에서 뺀다. 값이 없으면 모두 되돌린다. */
  function hide(part) {
    for (const [object, mask] of masks) object.layers.mask = mask;
    masks.clear();
    hidden = part && rootsOf[part]();
    dimmed = part === 'effects';
    return hideMore();
  }
  lifetime.defer(() => hide());
  return { hide, hideMore, dimmed: () => dimmed };
}
