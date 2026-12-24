// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 지도 위의 장소 단추와 출발점 표시.
import { finalColor } from '../argos-plans.js';
import { placeName, say } from '../../shared/copy/index.js';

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
  return {
    name,
    /** `place(단추, 자리)` 는 지도 위의 자리에 놓는 일이다. */
    draw(place, from) {
      place(marker, from);
      for (const { button, stop } of pins) {
        place(button, stop.at);
        button.classList.toggle('visited', visited(stop.id));
        button.setAttribute('aria-pressed', String(draft.chosen(stop)));
      }
    },
  };
}
