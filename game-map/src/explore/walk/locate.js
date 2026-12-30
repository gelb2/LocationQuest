// 정본: [화면 배치](../../../../design/UI-CANON.md#화면-배치)
import { myLocation } from '../../mapped/my-location.js';

/** 내 위치 단추. `move(좌표)` 는 위치를 지도에 적고 지도 안이면 참을 돌려준다. `offstage()` 가 참인 동안(전투와 첫 화면)에는 위치만 적고, 탐색으로 돌아오면 그 자리에 보인다.
 * 처음 잡은 자리는 `found`, 그 뒤로 옮긴 자리는 `moved` 가 받는다. `off` 는 위치를 지우고, `open` 은 못 찾은 까닭을 적은 장소 판을 편다. */
export function locateButton(button, { tell, open, offstage, move, found, moved, off }) {
  const mine = myLocation({
    geolocation: navigator.geolocation, off,
    press(on) { button.setAttribute('aria-pressed', String(on)); },
    tell(line, problem) { tell(line); if (problem && !offstage()) open(); },
    found(coords, first) {
      const here = move(coords);
      if (!here || offstage()) return here;
      if (first) found(); else moved();
      return true;
    },
  });
  button.addEventListener('click', mine.toggle);
  return () => { button.removeEventListener('click', mine.toggle); mine.close(); };
}
