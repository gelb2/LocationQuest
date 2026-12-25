// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
import { loadMappedRing, loadMappedScene, loadRegionPlaces } from './load-scene.js';
import { loadTileAreas, loadTileIndex } from './load-tiles.js';

/** 도시 하나의 지도 자료를 받아 둔다. 3D 조각 지도는 도시 전체의 조각 목록과 구역의 장소만, 2D 지도는 구역 하나의 자료와 둘레를 쓴다. 받지 못한 것은 기억하지 않는다. */
export function regionFiles(base) {
  const lite = {};
  let indexing, areas, loaded, ring;
  const of = id => base + 'data/' + id + '/';
  const load = () => indexing ??= loadTileIndex(base).catch(error => { indexing = undefined; throw error; });
  return {
    /** 조각 목록. 받지 못하면 까닭을 던지고, 다음에 쓸 때 다시 받는다. */
    load,
    /** 받지 못하면 null 이다. */
    index: () => load().catch(error => { console.error(error); return null; }),
    areas: () => areas ??= loadTileAreas(base),
    scene(id) {
      if (loaded?.id !== id) {
        const promise = loadMappedScene(of(id)).catch(error => {
          if (loaded?.promise === promise) loaded = undefined;
          throw error;
        });
        loaded = { id, promise };
      }
      return loaded.promise;
    },
    /** 구역의 장소와 틀. 지도가 받은 목록에 참가자의 장소를 더하므로 받아 둔 것은 그대로 두고 목록만 새로 만든다. */
    async places(id) {
      lite[id] ??= loadRegionPlaces(of(id)).catch(error => { delete lite[id]; throw error; });
      const found = await lite[id];
      return { ...found, places: { ...found.places, landmarks: [...found.places.landmarks] } };
    },
    /** 구역의 둘레. 읽지 못하면 둘레 없이 구역을 보인다. */
    ring: (id, scene) => ring ??= loadMappedRing(of(id), scene).catch(() => null),
    /** 2D 지도가 장소를 더해 둔 자료를 버린다. */
    dropScene() { loaded = undefined; },
    dropRing() { ring = undefined; },
  };
}
