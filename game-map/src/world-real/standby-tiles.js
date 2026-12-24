// 정본: [루프 결산 리포트](../../../design/BATTLE-CANON.md#루프-결산-리포트)
// 결산 판이 떠 있는 동안 다음 회차의 출발지 조각을 남는 칸에 짓는다. 재출격을 누른 뒤 새로 받지 않는다.
import { landingArea } from './flyover.js';

/** `reach` 는 전투의 첫 장이 요청하는 거리다. 같은 자리를 다시 부르면 목록을 그대로 둔다. */
export function standbyTiles(frame, index, reach) {
  const ids = new Set();
  let x, z;
  function hold(point) {
    if (point?.[0] === x && point?.[1] === z) return;
    ids.clear();
    x = point?.[0]; z = point?.[1];
    if (!point) return;
    for (const id of landingArea(frame, { x, z })) if (index.tiles[id]) ids.add(id);
    for (const { id } of frame.around(x, z, reach)) if (index.tiles[id]) ids.add(id);
  }
  return { ids, hold, clear: () => hold() };
}
