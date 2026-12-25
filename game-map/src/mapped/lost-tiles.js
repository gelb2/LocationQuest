// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
import { sayBoth } from '../shared/copy/index.js';

/** 탐색 지도에서 조각을 끝내 받지 못했음을 알리는 줄. 지도를 덮지 않는다. 돌려주는 함수에 지도의 상태('' · 'lost' · 'asking')를 준다. */
export function lostTilesNotice(after, refetch) {
  const box = document.createElement('div'), line = document.createElement('p'), button = document.createElement('button');
  box.className = 'lost-tiles';
  box.setAttribute('role', 'status');
  button.type = 'button';
  for (const [part, text] of [[line, '일부 건물을 받지 못했습니다'], [button, '다시 받기']]) Object.assign(part.dataset, { say: text, both: '' });
  button.onclick = () => { if (!button.disabled) refetch(); };
  after.after(box);
  return state => {
    button.disabled = state === 'asking';
    if (!state) box.replaceChildren();
    else if (!box.firstChild) {
      for (const part of [line, button]) part.textContent = sayBoth(part.dataset.say);
      box.append(line, button);
    }
  };
}
