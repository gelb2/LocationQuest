// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 건물의 이름으로 조각과 자리를, 자리로 건물의 이름을 찾는다. 편집기와 측정이 쓰고 조각을 바꾸지 않는다.
import { containsPoint } from '../mapped/polygon-coverage.js';

/** `tiles` 는 열린 조각이고 `half` 는 조각 한 변의 절반이다. */
export function buildingLookup(tiles, half) {
  const stands = tile => tile.data?.structures.buildings ?? [];
  const holder = key => [...tiles.values()].find(tile => stands(tile).some(item => item.sourceId === key));
  return {
    holder,
    /** The tile that holds a building key, if it is open. */
    tileOf: key => holder(key)?.id,
    /** What each open tile drew its buildings with, for the editor's measure (window.__buildings). */
    buildings: () => [...tiles.values()].flatMap(tile => tile.data && tile.drawnAs?.() || []),
    /** The key of the building that holds a scene point. */
    buildingAt(x, z) {
      const tile = [...tiles.values()].find(each => each.data && Math.abs(x - each.offset[0]) <= half && Math.abs(z - each.offset[1]) <= half);
      return tile && stands(tile).find(each => each.ring && containsPoint(each, [x - tile.offset[0], z - tile.offset[1]]))?.sourceId;
    },
    /** The middle of a building by its key, in scene metres with the ground under it. */
    buildingPoint(key) {
      const tile = holder(key), item = tile && stands(tile).find(each => each.sourceId === key);
      if (item) return [item.point[0] + tile.offset[0], item.baseY + item.heightM / 2, item.point[1] + tile.offset[1]];
    },
    /** 그 조각에서 전용 모형으로 선 건물의 자리들. 부품 모형과, 터미널이나 경기장처럼 코드로 지은 건물이다. */
    ownModels(id) {
      const tile = tiles.get(id), parts = tile?.partModels?.map(({ item }) => item) ?? [], coded = tile?.tops?.size ? stands(tile).filter(item => tile.tops.has(item.id)) : [];
      return [...parts, ...coded].map(({ point: [x, z] }) => [x + tile.offset[0], z + tile.offset[1]]);
    },
  };
}
