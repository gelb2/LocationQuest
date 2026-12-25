// 정본: [화면 배치](../../../../design/UI-CANON.md#화면-배치)
import { areaNamer } from '../../mapped/tile-index.js';

/** 조각 지도의 카메라가 보는 동네를 0.5초마다 찾아 `tell` 로 알린다. `showing()` 이 거짓이면 다른 지도를 보는 중이다. */
export function watchArea({ areas, frame, looking, showing, outside, tell, signal }) {
  let named;
  const look = () => {
    if (!showing() || !named) return;
    tell(named(...looking()) || outside);
  };
  areas.then(found => {
    if (!found || signal.aborted) return;
    named = areaNamer(found, frame());
    look();
  });
  const timer = setInterval(look, 500);
  signal.addEventListener('abort', () => clearInterval(timer), { once: true });
}
