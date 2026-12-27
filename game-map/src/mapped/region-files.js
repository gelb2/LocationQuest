// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { holdScene, loadMappedRing, loadMappedScene, loadRegionPlaces } from './load-scene.js';
import { loadTileAreas, loadTileIndex } from './load-tiles.js';

/** 도시 하나의 지도 자료를 받아 둔다. 3D 조각 지도는 도시 전체의 조각 목록과 구역의 장소만, 2D 지도는 구역 하나의 자료와 둘레를 쓴다. 받지 못한 것은 기억하지 않는다. `shelf` 는 모든 구역의 목록을 묶음으로 받아 둔 저장소다. */
export function regionFiles(base, shelf) {
  const lite = {}, fetcher = (url, options) => fetchAgain(url, { ...options, fetcher: shelf.fetch });
  let indexing, areas, loaded, ring, held;
  const of = id => base + 'data/' + id + '/';
  const load = () => indexing ??= loadTileIndex(base).catch(error => { indexing = undefined; throw error; });
  /** 들고 있는 구역이면 그 파일로 읽는다. */
  const source = async id => ({ fetcher: held?.id === id && await held.done || fetcher });
  return {
    /** 2D 지도와 걷는 길이 쓸 구역 하나의 자료를 압축된 채 받아 든다. 다른 구역을 부르면 앞의 것은 놓는다. 받지 못하면 쓸 때 다시 받는다. */
    keep(id, signal) {
      if (held?.id !== id) {
        const mine = held = { id };
        mine.done = holdScene(of(id), { fetcher, signal }).catch(error => {
          if (held === mine) held = undefined;
          if (!signal?.aborted) console.error(error);
        }).finally(() => { mine.ended = true; });
      }
      return held.done;
    },
    /** 구역의 자료를 받는 중이면 그것이 끝나는 때다. */
    get keeping() { return held?.ended ? undefined : held?.done; },
    /** 조각 목록. 받지 못하면 까닭을 던지고, 다음에 쓸 때 다시 받는다. */
    load,
    /** 받지 못하면 null 이다. */
    index: () => load().catch(error => { console.error(error); return null; }),
    areas: () => areas ??= loadTileAreas(base),
    scene(id) {
      if (loaded?.id !== id) {
        const promise = source(id).then(from => loadMappedScene(of(id), from)).catch(error => {
          if (loaded?.promise === promise) loaded = undefined;
          throw error;
        });
        loaded = { id, promise };
      }
      return loaded.promise;
    },
    /** 구역의 장소와 틀. 지도가 받은 목록에 참가자의 장소를 더하므로 받아 둔 것은 그대로 두고 목록만 새로 만든다. */
    async places(id) {
      lite[id] ??= loadRegionPlaces(of(id), { fetcher }).catch(error => { delete lite[id]; throw error; });
      const found = await lite[id];
      return { ...found, places: { ...found.places, landmarks: [...found.places.landmarks] } };
    },
    /** 구역의 둘레. 읽지 못하면 둘레 없이 구역을 보인다. */
    ring: (id, scene) => ring ??= source(id).then(from => loadMappedRing(of(id), scene, from)).catch(() => null),
    /** 2D 지도가 장소를 더해 둔 자료를 버린다. */
    dropScene() { loaded = undefined; },
    dropRing() { ring = undefined; },
  };
}
