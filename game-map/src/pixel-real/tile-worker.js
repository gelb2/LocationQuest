import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { loadBuildingSettings, publishedBuildingTiles, publishedSettings } from '../mapped/building-settings.js';
import { mapShelf } from '../mapped/map-shelf.js';
import { tileFrame } from '../mapped/tile-index.js';
import { cityPainter } from './city-painter.js';
import { cityReader } from './city-tiles.js';
import { pixelRoutes } from './routes.js';
import { drawTile } from './tile.js';
import { pixelWorld } from './world.js';

let data, world, painter;
const asked = new Map();

/** 고가와 다리의 기록은 3D 지도와 같은 묶음에 있어 페이지가 읽어 준다. */
const records = id => new Promise((resolve, reject) => {
  asked.set(id, [...asked.get(id) ?? [], { resolve, reject }]);
  postMessage({ records: id });
});

/** 도시의 땅 조각을 받아 그릴 준비를 한다. 받는 길과 건물 설정은 3D 지도와 같다. */
function openCity({ base, index, region, id, keep }) {
  const frame = tileFrame(index, region), shelf = mapShelf(), seoul = id === 'seoul', fetcher = (url, options) => fetchAgain(url, { ...options, fetcher: shelf.fetch });
  let making;
  const list = () => making ??= loadBuildingSettings({ base, fetcher: shelf.fetch, requiredTiles: publishedBuildingTiles({ id }, index, false), published: publishedSettings }).catch(error => { making = undefined; throw error; });
  /** 건물 설정을 받지 못한 조각은 땅 조각에 적힌 외곽과 높이로 그린다. 조각을 다시 받을 때 설정도 다시 받는다. */
  const settings = async tile => {
    try {
      const found = await list();
      try { return await found.tileSettings(tile); } finally { found.release(tile); }
    } catch (error) { console.error(error); }
  };
  return cityPainter({ index, frame, keep, read: cityReader({ base, index, frame, seoul, fetcher, records, settings, forget: shelf.forget }) }, (message, buffers = []) => postMessage(message, buffers));
}

addEventListener('message', ({ data: { scene, city, tile, key, near, leave, routes, record, found, failed } }) => {
  if (city) {
    painter = openCity(city);
    postMessage({ ready: true });
  } else if (record) {
    for (const { resolve, reject } of asked.get(record) ?? []) if (failed) reject(new Error(failed)); else resolve(found);
    asked.delete(record);
  } else if (near) painter.want(near);
  else if (leave) painter.leave(leave);
  else if (routes) postMessage({ of: routes, routes: painter.routesOf(routes) });
  else if (scene) {
    data = scene;
    world = pixelWorld(data);
    postMessage({ ready: true });
  } else if (tile) {
    if (painter) { painter.paint(key, tile); return; }
    const drawn = drawTile(world, tile);
    postMessage({ key, ...drawn }, [drawn.pixels.buffer, drawn.cover.buffer, drawn.ripples.buffer]);
  } else postMessage({ routes: pixelRoutes(data, world.ground) });
});
