// 정본: [화면 배치](../../../../design/UI-CANON.md#화면-배치)
import { areaNamer } from '../../mapped/tile-index.js';

/** 조각을 그리는 지도의 카메라가 보는 동네를 0.5초마다 찾아 `tell` 로 알린다. `showing()` 이 거짓이면 다른 지도를 보는 중이다.
 * `areas` 는 도시 하나의 동네 자료나 이은 도시들의 목록이다. 앞 도시에 이름이 없는 자리는 다음 도시에서 찾는다. */
export function watchArea({ areas, frame, looking, showing, outside, tell, signal }) {
  let named;
  const look = () => {
    if (!showing() || !named) return;
    tell(named(...looking()) || outside);
  };
  areas.then(found => {
    const namers = [found].flat().filter(Boolean).map(one => areaNamer(one, frame()));
    if (!namers.length || signal.aborted) return;
    named = (x, z) => { for (const namer of namers) { const name = namer(x, z); if (name) return name; } return ''; };
    look();
  });
  const timer = setInterval(look, 500);
  signal.addEventListener('abort', () => clearInterval(timer), { once: true });
}
