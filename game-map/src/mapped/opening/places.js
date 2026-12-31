// 정본: [화면 배치](../../../../design/UI-CANON.md#화면-배치)
import { tileFrame } from '../tile-index.js';

/** 다른 구역을 원점으로 열었던 지도의 시점을 이 구역의 좌표로 옮긴다. */
export function movedView(kept, index, opened) {
  if (kept.opened === opened) return kept;
  const [dx, dz] = tileFrame(index, opened).shift(kept.opened), [x, y, z] = kept.view.target;
  return { opened, view: { ...kept.view, target: [x + dx, y, z + dz] } };
}
