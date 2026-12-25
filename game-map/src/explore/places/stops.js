// 정본: [화면 배치](../../../../design/UI-CANON.md#화면-배치)
import { placeName, say, written } from '../../shared/copy/index.js';

/** 장소 판의 단추. 고른 장소의 번호를 들고 있다. `tell` 은 고른 언어로 적는 상태 줄이다. */
export function stopList({ box, status, tell, choose }) {
  let buttons = [], selected = -1;
  const clear = () => { box.replaceChildren(); buttons = []; };
  return {
    get selected() { return selected; },
    print(landmarks) {
      if (buttons.length) return;
      buttons = landmarks.map((place, index) => {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'stop'; button.dataset.landmark = place.id;
        const icon = document.createElement('span'); icon.className = 'node'; icon.setAttribute('aria-hidden', 'true');
        const labels = written(document.createElement('span'), at => {
          at.textContent = placeName(place.title);
          if (!place.source) {
            const note = document.createElement('small'); note.textContent = say(place.done ? '다녀온 곳' : '지금 받은 미션'); at.append(note);
          }
        });
        button.append(icon, labels); box.append(button); button.hidden = Boolean(place.live || place.unnamed);
        button.addEventListener('click', () => choose(index)); return button;
      });
    },
    clear,
    /** 다른 자료의 장소로 바꾼다. */
    drop() { clear(); selected = -1; },
    pick(index) { selected = index; },
    /** 아무 장소도 고르지 않은 것으로 되돌린다. */
    unpick() { selected = -1; for (const button of buttons) button.setAttribute('aria-pressed', 'false'); },
    /** 고른 장소를 단추와 상태 줄에 적는다. */
    mark(place) {
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)));
      if (place.live) tell('내 위치를 표시합니다.');
      else written(status, at => { at.textContent = say('{NAME} 위치를 표시합니다.', { NAME: placeName(place.title) }); });
    },
    enable(on) { for (const button of buttons) button.disabled = !on; },
  };
}
