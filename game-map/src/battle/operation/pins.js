// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 지도 위의 장소 단추와 출발점 표시.
import { finalColor } from '../argos-plans.js';
import { placeName, say } from '../../shared/copy/index.js';

/** 점마다 누르는 원의 지름. 가장 가까운 점까지의 거리를 넘지 않아 원끼리 겹치지 않고, 원 안에서는 늘 그 점이 가장 가깝다. */
function spreadHits(list, onMap, size) {
  const at = list.map(({ stop }) => onMap(stop.at));
  for (const [i, { button }] of list.entries()) {
    let room = 44;
    for (const [j, [a, b]] of at.entries()) if (j !== i) room = Math.min(room, Math.hypot(a - at[i][0], b - at[i][1]));
    button.style.setProperty('--hit', Math.max(size, Math.floor(room)) + 'px');
  }
}

export function operationPins({ box, marker, candidates, draft, visited, pick }) {
  const pins = candidates.map(stop => {
    const button = document.createElement('button');
    button.type = 'button'; button.dataset.place = stop.id;
    if (stop.final) button.style.setProperty('--final-pin', finalColor);
    button.addEventListener('click', () => pick(stop));
    box.append(button);
    return { button, stop };
  });
  function name() {
    for (const { button, stop } of pins) {
      button.textContent = placeName(stop.name);
      if (stop.final) button.setAttribute('aria-label', say('{NAME} · 최종 목적지', { NAME: placeName(stop.name) }));
    }
  }
  name();
  let screen;
  return {
    name,
    /** 손가락으로 누른 자리에서 22px 안의 가장 가까운 장소. */
    near(a, b) {
      let found, least = 22;
      for (const { stop } of pins) {
        const [left, top] = screen(stop.at), far = Math.hypot(left - a, top - b);
        if (far < least) { least = far; found = stop; }
      }
      return found;
    },
    /** `place(단추, 자리)` 는 지도 위의 자리에 놓는 일, `onMap(자리)` 는 화면의 점, `size` 는 점의 지름이다. */
    draw(place, from, onMap, size) {
      screen = onMap;
      box.style.setProperty('--pin', size + 'px');
      place(marker, from);
      for (const { button, stop } of pins) {
        place(button, stop.at);
        button.classList.toggle('visited', visited(stop.id));
        button.setAttribute('aria-pressed', String(draft.chosen(stop)));
      }
      spreadHits(pins, onMap, size);
    },
  };
}
