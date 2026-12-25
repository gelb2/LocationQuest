// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { mapBuffers } from './buffer-pool.js';
import { restoreCoordinates } from './coordinate-stream.js';
import { withParkPlots } from './namsan-parks.js';
import { fetchChecked, fetchPacked, readJson, sha256, unpacked } from './load-scene.js';
import { checkIndex, tileOf } from './tile-index.js';
import { withHalls } from './halls.js';
import { settleWideWater } from './water-level.js';

export const tileLayers = ['elevation', 'surface', 'mobility', 'structures', 'vegetation', 'street', 'edge'];

/** The list of every tile, its layers' hashes and the frames of the regions. Asked for again whenever the map opens. */
export async function loadTileIndex(base, { fetcher = fetchAgain, signal } = {}) {
  return checkIndex(readJson(await fetchChecked(base + 'tiles/index.json', fetcher, signal, 4_000_000)));
}

/** 조각을 지금 이름으로 받는다. 지도를 연 채 새 배포가 나가 옛 이름이 404가 되면 목록을 서버에 다시 물어 새 이름으로 한 번 더 받는다.
 * 함께 404를 받은 조각들은 목록 하나를 나눠 쓴다. 받은 새 이름은 `index` 에 적어 뒤에 여는 조각도 쓴다.
 * `load(entry)` 가 실제로 받는 일이고, 이미 연 조각은 `held` 로 처음 받은 이름을 이어 쓴다. */
export function tileNames(base, index, { fetcher = fetchAgain, signal } = {}) {
  let asking;
  async function renew() {
    // 브라우저가 간직한 옛 목록이 아니라 서버의 목록을 받는다.
    const fresh = await loadTileIndex(base, { fetcher: (url, options) => fetcher(url, { ...options, cache: 'no-cache' }), signal });
    if (['size', 'west', 'north'].some(key => fresh.grid[key] !== index.grid[key])) return;
    for (const id of Object.keys(index.tiles)) if (fresh.tiles[id]) index.tiles[id] = fresh.tiles[id];
  }
  return async function names(id, load, held = index.tiles[id]) {
    try { return await load(held); } catch (error) {
      if (error?.status !== 404 || signal?.aborted) throw error;
      // 기다리는 동안 다른 조각이 이미 새 목록을 받았으면 그것을 쓴다.
      if (index.tiles[id] === held) {
        asking ??= renew().finally(() => { asking = undefined; });
        await asking;
      }
      const entry = index.tiles[id];
      if (JSON.stringify(entry.layers) === JSON.stringify(held.layers)) throw error;
      return load(entry);
    }
  };
}

/** The names of the neighbourhoods under the tiles (tools/geography/tile_areas.py), or null if they cannot be read. */
export async function loadTileAreas(base, { fetcher = fetchAgain, signal } = {}) {
  try {
    const areas = readJson(await fetchChecked(base + 'tiles/areas.json', fetcher, signal, 1_000_000));
    return areas?.schemaVersion === 1 && Number.isInteger(areas.cells) && Array.isArray(areas.names) && areas.tiles ? areas : null;
  } catch {
    return null;
  }
}

/** 받은 층 하나를 풀고 목록의 크기·해시와 맞춘다. 페이지와 평면도 작업자가 함께 쓴다. 받은 `packed`는 그대로 남는다. */
export async function unpackLayer({ packed, compact, size, digest }, hash = sha256) {
  const layer = await unpacked(packed), bytes = compact ? restoreCoordinates(layer, size) : layer;
  if (bytes !== layer && layer !== packed) mapBuffers.give(layer.buffer);
  if (bytes.byteLength !== size || await hash(bytes) !== digest) throw new Error('지도 조각의 해시가 목록과 다릅니다.');
  return bytes;
}

/** One tile's layers, checked against the list. `bytes` keeps what arrived for the worker that draws its ground.
 * `unpack` does the unpacking elsewhere; the map hands it to the plan worker so that no frame waits for it. */
export async function loadTile(base, index, id, { fetcher = fetch, signal, hash = sha256, packedLayers, unpack = layer => unpackLayer(layer, hash) } = {}) {
  const entry = index.tiles[id];
  const raw = await Promise.all(tileLayers.map(async name => {
    const [digest, size, packedKey] = entry.layers[name];
    const prefix = base + 'tiles/' + id + '/' + name + '-';
    const compact = Boolean(packedKey && typeof DecompressionStream === 'function');
    const file = compact ? packedKey + '.bin' : digest.slice(0, 12) + '.json';
    const packed = await fetchPacked(prefix + file, fetcher, signal, size, packedLayers);
    const bytes = await unpack({ packed, compact, size, digest });
    // 칸이 압축본을 붙들고 있으면 평면도 작업자에게는 다른 배열을 넘긴다.
    if (bytes === packed) return [name, packedLayers ? packed.slice() : packed];
    if (!packedLayers) mapBuffers.recycle(packed);
    return [name, bytes];
  }));
  if (signal?.aborted) {
    for (const [, bytes] of raw) mapBuffers.give(bytes.buffer);
    signal.throwIfAborted();
  }
  return { id, entry, bytes: Object.fromEntries(raw) };
}

// 정본: [자료값과 표현값](../../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
const turnOf = ring => { let sum = 0; for (let i = 1; i < ring.length; i++) sum += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1]; return sum; };
const turned = (ring, sign) => turnOf(ring) * sign < 0 ? ring.toReversed() : ring;
/** 건물 윤곽은 한 방향으로, 마당은 반대 방향으로 돈다. 창틀·문·기둥은 이 방향으로 벽의 바깥쪽을 안다. OSM과 수치지도에서 온 윤곽에는 거꾸로 도는 것이 섞여 있다. */
export const outward = building => {
  const ring = turned(building.ring, 1), holes = building.holes?.map(hole => turned(hole, -1));
  return ring === building.ring && !holes?.some((hole, i) => hole !== building.holes[i]) ? building : { ...building, ring, ...(holes && { holes }) };
};

/** A tile as a scene: its features in metres from its middle. `edge` holds what neighbours stand near it, for painting its ground only. */
export function tileScene(index, id, layers) {
  const half = index.grid.size / 2, data = {};
  for (const name of tileLayers) {
    const layer = layers[name];
    if (layer.schemaVersion !== 1 || layer.layer !== name || layer.tile !== id) throw new Error('다른 조각의 레이어입니다.');
    data[name] = layer.data;
  }
  data.structures = { ...data.structures, buildings: data.structures.buildings.map(outward) };
  return settleWideWater(withHalls(withParkPlots({ manifest: tileManifest(index, id), ...data, places: { landmarks: [] } })));
}

/** What a tile's scene says about itself. `anchor` is its middle in metres east and south of the grid's corner. */
export function tileManifest(index, id) {
  const { size } = index.grid, half = size / 2, [east, south] = tileOf(id);
  return { id, tile: [east, south], originWgs84: index.tiles[id].center, bounds: [-half, -half, half, half], anchor: [east * size + half, south * size + half], projection: 'EPSG:5186' };
}

/** A tile with its neighbours' buildings, trees, bridges, lots and crossings near its edge: what its ground is painted from. */
export function paintedTile(scene) {
  const { edge = {} } = scene, more = (list, name) => [...list, ...(edge[name] ?? [])];
  return { ...scene, structures: { ...scene.structures, buildings: more(scene.structures.buildings, 'buildings') }, vegetation: { ...scene.vegetation, trees: more(scene.vegetation.trees, 'trees') },
    mobility: { ...scene.mobility, bridges: more(scene.mobility.bridges, 'bridges') },
    street: { ...scene.street, parkingLots: more(scene.street.parkingLots, 'parkingLots'), crosswalks: more(scene.street.crosswalks, 'crosswalks') } };
}
