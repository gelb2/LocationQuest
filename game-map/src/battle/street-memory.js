// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 조각마다 이미 없앤 나무와 시설의 자리. 조각을 다시 열면 그 자리의 것을 뺀다.
import { field } from '../../../game-mode/src/field/hook.js';

export function streetMemory({ take, cutWires }) {
  const fallen = new Map(), again = new Set();
  const remember = (tile, what) => { if (!fallen.has(tile.id)) fallen.set(tile.id, []); fallen.get(tile.id).push(what); };
  const same = gone => (x, z) => gone.some(each => Math.abs(each.x - x) < .05 && Math.abs(each.z - z) < .05);
  return {
    remember,
    plant(tile) {
      const gone = (fallen.get(tile.id) ?? []).filter(each => each.tree);
      if (gone.length) take(tile.planting, 'fell', same(gone));
    },
    /** 조각에 새로 들어온 것 가운데 이미 쓰러뜨린 자리의 것을 뺀다. */
    join(tile, group) {
      if (group.userData.pilotis) tile.pilotis = group.userData.pilotis;
      const gone = fallen.get(tile.id);
      if (!gone?.length) return;
      const hit = same(gone);
      take(tile.details, 'take', hit);
      tile.pilotis?.take(hit);
      cutWires(tile, (x, z) => gone.some(each => Math.hypot(each.x - x, each.z - z) < .4), group);
    },
    /** 끊긴 다리 칸 위에 선 것을 지운다. */
    clear(inside) {
      for (const tile of field.tiles.values()) {
        const [ox, oz] = tile.offset, hit = (a, b) => inside(a + ox, b + oz);
        take(tile.planting, 'fell', hit, undefined, row => remember(tile, { x: row.x, z: row.z, tree: true }));
        take(tile.details, 'take', hit, undefined, (_, at) => remember(tile, { x: at[12], z: at[14] }));
        cutWires(tile, hit);
      }
    },
    reset() { fallen.clear(); },
    /** 되살릴 때 다시 지을 조각. */
    tiles() {
      again.clear();
      for (const id of fallen.keys()) again.add(id);
      return again;
    },
  };
}
