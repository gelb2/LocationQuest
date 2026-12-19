// 지도 조각의 건물 윤곽(structures 층). 입구의 벽 번호는 지도가 그리는 이 윤곽의 변 번호로 적는다.
// 지도는 건물을 한 조각에만 두므로 조각 경계에 걸친 건물은 이웃 조각의 윤곽일 수 있다. 이웃 것도 읽어 이 조각 좌표로 옮긴다(꼭짓점 순서는 그대로).
import { fileHash, readJson } from './io.mjs';
import { layerFile, parseTile, tileBounds } from './paths.mjs';

const centerOf = (tile) => {
  const [col, row] = parseTile(tile);
  const b = tileBounds(col, row);
  return [(b.west + b.east) / 2, (b.north + b.south) / 2];
};

/** sourceId → 윤곽들(`tile` 좌표 미터의 닫힌 윤곽). 이 조각의 지도 조각이 없으면 null. */
export function loadMapRings(tile, neighbours, inputs) {
  const own = layerFile(tile, 'structures');
  if (!own) return null;
  const [cx, cy] = centerOf(tile);
  const out = new Map();
  for (const id of [tile, ...neighbours]) {
    const file = id === tile ? own : layerFile(id, 'structures');
    if (!file) continue;
    inputs[`map/${id}/structures`] = fileHash(file);
    const [ox, oy] = centerOf(id);
    for (const item of readJson(file).data.buildings ?? []) {
      if (!Array.isArray(item.ring) || item.ring.length < 4) continue;
      const ring = id === tile ? item.ring : item.ring.map(([x, z]) => [+(ox + x - cx).toFixed(2), +(cy - (oy - z)).toFixed(2)]);
      const list = out.get(item.sourceId) ?? [];
      list.push(ring);
      out.set(item.sourceId, list);
    }
  }
  return out;
}
