// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { expecting } from '../../../game-mode/src/arrivals.js';
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { fetchPacked } from '../mapped/load-scene.js';
import { layerFile, tileLayers } from '../mapped/load-tiles.js';
import { tileFrame } from '../mapped/tile-index.js';
import { touch } from './picture-size.js';
import { landingArea } from './flyover.js';
import { battleAhead, openingRoads, tileReach } from './tile-stream.js';

/** 전투의 카메라는 전차에서 조금 비켜난 곳을 본다(`camPresets`). 그 자리에서 재는 둘레에 드는 조각까지 받는다(m). */
const sideways = 12;

/** 기본 출발지와 처음 달릴 길의 조각. `operation` 은 작전 지도가 준비한 자료이고 자리는 격자 북서쪽 모서리에서 잰 미터다. */
export function launchTiles(index, region, { origin: [x, z], defaults }, reach = tileReach(touch, { battle: true }).open) {
  const frame = tileFrame(index, region), { west, north } = index.grid, [east0, north0] = index.regions[region];
  const shift = [west - east0, north0 - north], at = { x: x + shift[0], z: z + shift[1] };
  return [...new Set([
    ...landingArea(frame, at),
    ...frame.around(at.x, at.z, reach + sideways).map(tile => tile.id),
    ...openingRoads(frame, defaults.snapped, defaults.routes, shift, frame.size * battleAhead),
  ])].filter(id => index.tiles[id]);
}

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

/** 지도와 전투가 쓰는 스크립트와 스타일을 모두 받는다. 하나라도 못 받으면 실패로 끝난다. */
export async function receiveModules(root, { signal, progress, fetcher = fetchAgain, page = document } = {}) {
  const answer = await fetcher(root + 'battle-prefetch.json', { signal });
  if (!answer.ok) throw new Error('전투 파일 목록을 받지 못했습니다.');
  await Promise.all((await answer.json()).map(path => expecting(new Promise((resolve, reject) => {
    const link = page.createElement('link');
    // 작업 스레드의 파일과 스타일, 그리고 미리 받기를 모르는 브라우저(load 를 알리지 않는다)는 받아 간직하게만 한다.
    if (/-worker-[^/]+$|\.css$/.test(path) || !link.relList?.supports?.('modulepreload')) {
      fetcher(root + path, { signal }).then(file => file.arrayBuffer()).then(() => { progress?.(); resolve(); }).catch(reject);
      return;
    }
    link.rel = 'modulepreload'; link.href = root + path;
    link.onload = () => { progress?.(); resolve(); };
    link.onerror = () => reject(new Error('전투 파일을 받지 못했습니다.'));
    page.head.append(link);
  }))));
}
