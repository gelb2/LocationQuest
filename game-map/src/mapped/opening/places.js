// 정본: [화면 배치](../../../../design/UI-CANON.md#화면-배치)
import { addFinishedPlaces, livePlaces } from '../live-places.js';
import { addSpots } from '../next-step.js';
import { tileFrame } from '../tile-index.js';

/** 받은 장소 목록에 내 위치, 미션, 찾을 곳을 더한다. 조각을 그리는 지도(`tiled`)에서는 조각이 있는 어디든 놓고, 구역 하나만 그리는 지도에서는 구역 안에만 놓는다. 다녀온 곳은 `finished` 가 서버에 물어 더한다. */
export function ownPlaces(data, step, { index, opened, tiled, configuration, aimed, inCity }) {
  const { spot } = step;
  if (spot && !aimed && !configuration.has('spot') && inCity(spot)) { configuration.set('spot', spot.latitude + ',' + spot.longitude); configuration.set('name', step.title); }
  const frame = tiled ? tileFrame(index, opened) : undefined, onTiles = frame && { point: frame.point, holds: (x, z) => Boolean(index.tiles[frame.at(x, z)]) };
  const live = livePlaces(data, configuration, onTiles);
  addSpots(data, step, onTiles);
  return { live, finished: () => addFinishedPlaces(data, undefined, onTiles) };
}

/** 다른 구역을 원점으로 열었던 지도의 시점을 이 구역의 좌표로 옮긴다. */
export function movedView(kept, index, opened) {
  if (kept.opened === opened) return kept;
  const [dx, dz] = tileFrame(index, opened).shift(kept.opened), [x, y, z] = kept.view.target;
  return { opened, view: { ...kept.view, target: [x + dx, y, z + dz] } };
}
