// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 조각 지도(world-real/tile-world.js)와 전투가 만나는 자리. 전투를 켠 지도만 이 파일을 받는다.
// 조각이 서고 닫히는 것을 알리고, 무너진 건물은 다시 지을 때 빼고, 차의 자리와 사람이 탱크를 피할 자리를 묻는다.
import { ownership } from '../world-real/geometry.js';
import { overRoad } from './over-road.js';

ownership.on = true;

export const hooks = {
  /** 조각 번호 → 무너진 건물의 번호. 조각을 떠났다 돌아와도 무너진 채로 짓는다. */
  fallen: new Map(),
  /** 조각 번호 → 전투에서 잃은 차의 차례. 탐색에서도, 조각을 다시 지어도 달리지 않는다. */
  lostCars: new Map(),
  tiles: new Map(),
  /** 전투가 준비되기 전에 연 조각의 소유권을 넘긴다. 이후에는 전투 쪽에서만 보관한다. */
  takeTiles() {
    const ready = Array.from(this.tiles.values());
    this.tiles.clear();
    return ready;
  },
  /** 세우지 않을 건물의 번호. 서울에서만 묻는다. */
  overRoad,
  /** 따로 만든 모형은 무너질 때 그 모양 그대로 갈라지도록 배열을 모두 들고 있는다. */
  landmark(root) {
    root.traverse(({ geometry, userData }) => {
      if (geometry) { geometry.userData.whole = true; if (!geometry.userData.owners) geometry.userData.kept = true; }
      // 무너질 때 쓰는 모형이 따로 있는 명소(숭례문)는 조각을 세울 때 만들어 둔다.
      userData.collapse?.();
    });
  },
  opened(tile) { this.tiles.set(tile.id, tile); },
  closed(tile) { this.tiles.delete(tile.id); },
  planted() {}, joined() {},
  /** 거리에 선 것의 모형을 받아 둔다. */
  keep() {},
  /** 끊긴 다리 위인가. */
  cutOff: undefined,
  /** 프레임마다 묻는 것. 전투가 화면에 있는 동안에만 끼우고, 물러날 때 뺀다. */
  drive: undefined, avoid: undefined,
};
