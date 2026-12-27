// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
import { crushedWrecks, enemyGroup } from '../../../../game-mode/src/enemies/assets.js';
import { scene } from '../../battle/scene.js';

/** 화면의 한 부분을 빼고 되돌린다. */
export function openHiding(lifetime, renderer) {
  // 그리는 층을 비워 화면과 그림자에서만 뺀다. 움직임과 사격의 계산은 그대로다. 풀에 넣어 둔 유닛도 함께 숨긴다.
  const effectNames = new Set(['Battle dust', 'Battle grit', 'Battle flames', 'Battle flak', 'Battle sprites', 'Battle cracks', 'Rod cloud', 'Rod beam', 'Salvo smoke', 'Salvo flames']);
  const rootsOf = {
    escorts: () => scene.children.filter(child => child.name === 'Battle escorts'),
    enemies: () => [enemyGroup],
    // 부서진 적은 같은 묶음 안에서 모형을 그대로 쓴다.
    wrecks: () => crushedWrecks.map(wreck => wreck.root),
    effects: () => scene.children.filter(child => effectNames.has(child.name) || effectNames.has(child.material?.name)),
    pieces: () => scene.children.filter(child => child.name === 'Battle batch'),
  };
  const masks = new Map();
  let part, hidden, dimmed = false;
  /** 숨긴 뒤에 새로 들어온 것까지 숨긴다. */
  function hideMore() {
    // 잔해는 거둔 뒤 새 적으로 다시 나온다. 그때마다 되돌리고 지금 있는 잔해만 다시 숨긴다.
    if (part === 'wrecks') { back(); hidden = rootsOf.wrecks(); }
    if (hidden) for (const root of hidden) root.traverse(object => { if (object.layers.mask) { masks.set(object, object.layers.mask); object.layers.mask = 0; } });
    return masks.size;
  }
  function back() {
    for (const [object, mask] of masks) object.layers.mask = mask;
    masks.clear();
  }
  /** `name` 을 화면에서 뺀다. 값이 없으면 모두 되돌린다. */
  function hide(name) {
    part = name;
    back();
    hidden = part && rootsOf[part]();
    dimmed = part === 'effects';
    // 묶어 그리는 잔해(wreck-acts.js)는 원래 물체의 층을 읽지 않는다. 적을 숨기면 잔해도 함께 숨는다.
    const grouping = globalThis.__battle?.units?.grouping;
    if (grouping) Object.assign(grouping.hidden, { enemies: part === 'enemies', wrecks: part === 'enemies' || part === 'wrecks' });
    return hideMore();
  }
  // 그림자 맵을 새로 그리는 일만 멈춘다. 앞에 그린 맵은 그대로 읽으므로 셰이더는 바뀌지 않는다.
  let plainShadows;
  function shadows(on, missed = () => {}) {
    const { shadowMap } = renderer;
    if (!on && !plainShadows) { plainShadows = shadowMap.render; shadowMap.render = lights => { if (lights.length) missed(); }; }
    else if (on && plainShadows) { shadowMap.render = plainShadows; plainShadows = undefined; }
  }
  /** 전투 위에 얹은 글자와 단추. 자리는 그대로 두고 그리지 않는다. */
  function words(on) { for (const id of ['battle-hud', 'touch-ui']) { const part = document.getElementById(id); if (part) part.style.visibility = on ? '' : 'hidden'; } }
  lifetime.defer(() => { hide(); shadows(true); words(true); });
  return { hide, hideMore, shadows, words, wrecks: () => crushedWrecks.length, dimmed: () => dimmed };
}
