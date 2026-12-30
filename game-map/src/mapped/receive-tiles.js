// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { mapBuffers } from './buffer-pool.js';
import { fetchPacked } from './load-scene.js';
import { layerFile, tileLayers } from './load-tiles.js';

/** 조각의 파일을 받아 브라우저에 간직한다. 풀거나 짓지 않는다. 한 번에 조각 셋씩 받는다. */
export async function receiveTiles(base, index, ids, { signal, progress, fetcher = fetchAgain } = {}) {
  const waiting = [...ids];
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let id; (id = waiting.shift());) {
      await Promise.all(tileLayers.map(async name => {
        const layer = index.tiles[id].layers[name];
        mapBuffers.recycle(await fetchPacked(base + 'tiles/' + id + '/' + name + '-' + layerFile(layer), fetcher, signal, layer[1]));
      }));
      progress?.();
    }
  }));
}
