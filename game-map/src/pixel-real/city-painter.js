// 정본: [2D 지도와 핀](../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
import { roofGrid } from '../mapped/roof-grid.js';
import { cityTiles } from './city-tiles.js';
import { MissingTiles, cityWorld } from './city-world.js';
import { pixelRoutes } from './routes.js';
import { drawTile } from './tile.js';

/** 도시 전체의 그림을 그리는 작업 스레드의 일. `read(id, signal)` 이 땅 조각을 가져오고 `send` 가 페이지로 보낸다.
 * 그림 한 장이 읽는 땅 조각이 모자라면 받아서 다시 그린다. 모자란 채로 그린 그림은 보내지 않는다. */
export function cityPainter({ index, frame, keep, read, ownerOf }, send) {
  const tiles = cityTiles({ read, keep, opened: (id, tile) => send({ opened: id, elevation: { ...tile.elevation, roofs: roofGrid(tile, frame) } }), closed: id => send({ closed: id }) });
  let drawing;

  async function paint(key, tile) {
    const { signal } = drawing = Object.assign(new AbortController(), { key });
    try {
      for (;;) {
        const world = cityWorld(index, frame, tiles.loaded, ownerOf);
        let drawn;
        try { drawn = drawTile(world, tile); } catch (error) {
          if (!(error instanceof MissingTiles)) throw error;
          await tiles.need(error.ids, signal);
          continue;
        }
        tiles.touch(world.used);
        send({ key, ...drawn }, [drawn.pixels.buffer, drawn.cover.buffer, drawn.ripples.buffer]);
        return;
      }
    } catch (error) {
      if (!signal.aborted) console.error(error);
      send({ key, missed: signal.aborted ? 'left' : 'failed' });
    } finally {
      tiles.release();
    }
  }

  /** 조각 하나에서 차와 사람이 다니는 길. 조각 안의 좌표로 찾은 뒤 도시의 자리로 옮긴다. */
  function routesOf(id) {
    const tile = tiles.loaded.get(id);
    if (!tile) return { drives: [], walks: [] };
    const { data, world, shift: [dx, dz] } = tile, found = pixelRoutes(data, (x, z) => world.ground(x + dx, z + dz));
    const moved = lines => lines.map(line => line.map(([x, z, ...more]) => [x + dx, z + dz, ...more]));
    return { drives: moved(found.drives), walks: moved(found.walks) };
  }

  return {
    paint, routesOf,
    want: tiles.want,
    /** 화면을 떠난 그림이 땅 조각을 기다리고 있으면 그만둔다. */
    leave(key) { if (drawing?.key === key) drawing.abort(); },
    /** 다른 화가가 이어받는다. 그리던 것과 받던 것을 모두 끊는다. */
    stop() { drawing?.abort(); tiles.want([]); },
  };
}
