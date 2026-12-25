// 정본: [걷는 사람](../../../design/GRAPHICS-RENDERING-CANON.md#걷는-사람)
// 조각을 여닫을 때 걷는 사람을 지도 전체의 한 묶음에 넣고 뺀다.
import { markMoving } from './static-cache.js';
import { makeCrowd, standingRing, walkSteps } from './walkers.js';

export function tileCrowd({ renderer, scene, lifetime, battle, streets }) {
  const crowd = makeCrowd(), standing = new WeakMap();
  scene.add(markMoving(crowd.mesh));
  lifetime.defer(crowd.dispose);
  return {
    mesh: crowd.mesh, remove: crowd.remove,
    /** 걸음을 옮기고, 바뀐 자리와 색을 그 장의 첫 그리기 앞에서 올린다. */
    update(seconds, camera) { crowd.update(seconds, camera); crowd.upload(renderer, scene, camera); },
    /** `place`가 놓은 거리 모형을 전투에 알리고, 사람이 비켜 갈 자리로 적는다. */
    *placeSteps(tile, group, place) {
      const before = new Set(group.children), rings = [];
      place();
      const stood = group.children.filter(each => !before.has(each));
      if (battle) for (const each of stood) battle.landmark(each);
      yield;
      for (const each of stood) if (each.isInstancedMesh) { const ring = standingRing(each); if (ring) rings.push(ring); yield; }
      standing.set(tile, rings);
    },
    /** 나무와 거리 모형을 놓은 뒤에 부른다. `onStage(tile, work)` 는 조각이 화면에 선 뒤에 할 일을 맡는다. */
    *addSteps(tile, data, ground, { pavilion, terrain, blocked, onStage }) {
      const walks = yield* walkSteps(data, ground, { pavilion, terrain, streets, blocked, trees: tile.trunks, shut: standing.get(tile) });
      tile.trunks = undefined;
      if (tile.state === 'gone' || !walks.length) return;
      onStage(tile, () => crowd.add(tile, tile.offset, walks, ground, battle && ((x, z, out) => {
        if (!battle.cutOff?.(tile, x, z)) return battle.avoid?.(tile, x, z, out);
        out[0] = 1e6; out[1] = 0; out[2] = 0;
        return true;
      })));
    },
  };
}
