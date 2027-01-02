// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 조각 지도(world-real/tile-world.js)와 전투가 만나는 자리. 전투를 켠 지도만 이 파일을 받는다.
// 조각이 서고 닫히는 것을 알리고, 무너진 건물은 다시 지을 때 빼고, 차의 자리와 사람이 탱크를 피할 자리를 묻는다.
import { gateRuin } from '../world-real/gate-ruin.js';
import { ownership } from '../world-real/geometry.js';

ownership.on = true;

// 게임의 난수 차례를 바꾸지 않도록 시각과 차례로 짓는다.
let named = 0;
const newName = () => Date.now().toString(36) + '-' + named++;

export const hooks = {
  /** 조각 번호 → 무너진 건물의 번호. 조각을 떠났다 돌아와도 무너진 채로 짓는다. */
  fallen: new Map(),
  /** 무너진 건물 목록의 이름. 목록은 앱을 내릴 때만 기기에 적으므로, 그 뒤에 되돌린 옛 목록인지 이 이름으로 가린다(on-page/kept.js). */
  name: newName(),
  /** 앞 화면에서 받은 무너진 건물의 열쇠 → 따로 만든 모형이 서 있던 자리인지. */
  carried: new Map(),
  /** 앞 화면에서 무너진 건물. 조각을 짓기 전에 넣으면 그 건물을 짓지 않고 잔해를 놓는다. 덜 적힌 것은 건너뛴다. */
  recall(saved) {
    if (typeof saved?.name === 'string') this.name = saved.name;
    const text = list => Array.isArray(list) ? list.filter(id => typeof id === 'string') : [];
    const models = new Set(text(saved?.models));
    for (const [tile, list] of Object.entries(saved?.tiles ?? {})) {
      const ids = text(list);
      if (ids.length) this.fallen.set(tile, new Set(ids));
      for (const id of ids) this.carried.set(tile + '|' + id, models.has(tile + '|' + id));
    }
    return this;
  },
  /** 되돌리기. 앞에서 받은 것을 잊고 목록의 이름을 바꾼다. */
  forget() { this.carried.clear(); this.name = newName(); },
  /** 조각 번호 → 전투에서 잃은 차의 차례. 탐색에서도, 조각을 다시 지어도 달리지 않는다. */
  lostCars: new Map(),
  tiles: new Map(),
  /** 전투가 준비되기 전에 연 조각의 소유권을 넘긴다. 이후에는 전투 쪽에서만 보관한다. */
  takeTiles() {
    const ready = Array.from(this.tiles.values());
    this.tiles.clear();
    return ready;
  },
  /** 따로 만든 모형은 무너질 때 그 모양 그대로 갈라지도록 배열을 모두 들고 있는다. */
  landmark(root) {
    root.traverse(({ geometry, userData }) => {
      if (geometry) { geometry.userData.whole = true; if (!geometry.userData.owners) geometry.userData.kept = true; }
      // 무너질 때 쓰는 모형이 따로 있는 명소(숭례문)는 조각을 세울 때 만들어 둔다.
      userData.collapse?.(gateRuin);
    });
  },
  /** 조각을 열기 전에 건물 기록을 나누어 만든다. 전투가 준비되기 전에는 할 일이 없다. */
  *readySteps() {},
  opened(tile) { this.tiles.set(tile.id, tile); },
  closed(tile) { this.tiles.delete(tile.id); },
  planted() {}, joined() {},
  /** 조각의 한 칸(`box`)에 벽에 달린 것이 들어왔다. */
  propped() {},
  /** 거리에 선 것의 모형을 받아 둔다. */
  keep() {},
  /** 끊긴 다리 위인가. */
  cutOff: undefined,
  /** 프레임마다 묻는 것. 전투가 화면에 있는 동안에만 끼우고, 물러날 때 뺀다. */
  drive: undefined, avoid: undefined,
};
