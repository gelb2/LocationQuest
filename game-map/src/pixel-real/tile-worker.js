import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { loadBuildingSettings, publishedBuildingTiles, publishedSettings } from '../mapped/building-settings.js';
import { joinCities } from '../mapped/city-join.js';
import { mapShelf } from '../mapped/map-shelf.js';
import { tileFrame } from '../mapped/tile-index.js';
import { cityPainter } from './city-painter.js';
import { joinedReader } from './city-tiles.js';
import { landmarks } from './landmarks.js';
import { partFiles } from './part-models.js';
import { streetLines } from './preview-streets.js';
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

let sharedShelf;
const getShelf = () => sharedShelf ??= mapShelf();
const settingsCache = new Map();

/** 서울의 건물 설정과, 설정이 이름한 전용 모형. 받는 길은 3D 지도와 같고 목록은 둘이 함께 쓴다. */
function buildingSettings({ base, index, id }, shelf) {
  const list = () => {
    let making = settingsCache.get(base);
    if (!making) {
      making = loadBuildingSettings({ base, fetcher: shelf.fetch, requiredTiles: publishedBuildingTiles({ id }, index, false), published: publishedSettings })
        .catch(error => { settingsCache.delete(base); throw error; });
      settingsCache.set(base, making);
    }
    return making;
  };
  return {
    /** 건물 설정을 받지 못한 조각은 땅 조각에 적힌 외곽과 높이로 그린다. 조각을 다시 받을 때 설정도 다시 받는다. */
    async settings(tile) {
      try {
        const found = await list();
        try { return await found.tileSettings(tile); } finally { found.release(tile); }
      } catch (error) { console.error(error); }
    },
    /** 모형을 받지 못한 건물은 예비 모형이나 자료의 건물로 남는다. */
    async parts(tile, items) {
      try { return await partFiles(await list(), tile, items); } catch (error) { console.error(error); }
    },
  };
}

let turn = 0;
/** 이은 도시들의 땅 조각을 받아 그릴 준비를 한다. 도시가 늦게 이어지면 새 목록으로 다시 부른다. 앞의 화가가 늦게 보내는 것은 버린다. */
function openCities({ cities, region, keep }) {
  const mine = ++turn, { index, ownerOf, holdersOf } = joinCities(cities), frame = tileFrame(index, region), shelf = getShelf(), fetcher = (url, options) => fetchAgain(url, { ...options, fetcher: shelf.fetch });
  function streets(id, roads) {
    if (mine !== turn) return;
    const lines = streetLines(roads);
    if (lines.length) postMessage({ streets: id, lines }, [lines.buffer]);
  }
  const read = joinedReader({ cities, frame, ownerOf, holdersOf }, city => ({ fetcher, records, ...buildingSettings(city, shelf), forget: shelf.forget, landmarks, streets }));
  return cityPainter({ index, frame, keep, read, ownerOf },(message, buffers = []) => { if (mine === turn) postMessage(message, buffers); });
}

addEventListener('message', ({ data: { scene, city, tile, key, near, leave, routes, record, found, failed } }) => {
  if (city) {
    const before = painter;
    painter = openCities(city);
    before?.stop();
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
