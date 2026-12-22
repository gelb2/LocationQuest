// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
import { mapBuffers } from './buffer-pool.js';
import { restoreCoordinates } from './coordinate-stream.js';
import { withParkPlots } from './namsan-parks.js';
import { fetchChecked, fetchLayer, readJson, sha256 } from './load-scene.js';
import { checkIndex, tileOf } from './tile-index.js';
import { withHalls } from './halls.js';
import { settleWideWater } from './water-level.js';

export const tileLayers = ['elevation', 'surface', 'mobility', 'structures', 'vegetation', 'street', 'edge'];

/** The list of every tile, its layers' hashes and the frames of the regions. Asked for again whenever the map opens. */
export async function loadTileIndex(base, { fetcher = fetch, signal } = {}) {
  return checkIndex(readJson(await fetchChecked(base + 'tiles/index.json', fetcher, signal, 4_000_000)));
}

/** The names of the neighbourhoods under the tiles (tools/geography/tile_areas.py), or null if they cannot be read. */
export async function loadTileAreas(base, { fetcher = fetch, signal } = {}) {
  try {
    const areas = readJson(await fetchChecked(base + 'tiles/areas.json', fetcher, signal, 1_000_000));
    return areas?.schemaVersion === 1 && Number.isInteger(areas.cells) && Array.isArray(areas.names) && areas.tiles ? areas : null;
  } catch {
    return null;
  }
}

/** One tile's layers, checked against the list. `bytes` keeps what arrived for the worker that draws its ground. */
export async function loadTile(base, index, id, { fetcher = fetch, signal, hash = sha256, packedLayers } = {}) {
  const entry = index.tiles[id];
  const raw = await Promise.all(tileLayers.map(async name => {
    const [digest, size, packedKey] = entry.layers[name];
    const prefix = base + 'tiles/' + id + '/' + name + '-';
    const compact = packedKey && typeof DecompressionStream === 'function';
    const file = compact ? packedKey + '.bin' : digest.slice(0, 12) + '.json';
    const layer = await fetchLayer(prefix + file, fetcher, signal, size, packedLayers);
    const bytes = compact ? restoreCoordinates(layer, size) : layer;
    // 좌표를 푼 뒤 원본 압축본은 칸에 남고, 임시 바이트만 놓는다.
    if (compact) mapBuffers.give(layer.buffer);
    if (bytes.byteLength !== size || await hash(bytes) !== digest) throw new Error('지도 조각의 해시가 목록과 다릅니다.');
    return [name, bytes];
  }));
  return { id, bytes: Object.fromEntries(raw) };
}

/** A tile as a scene: its features in metres from its middle. `edge` holds what neighbours stand near it, for painting its ground only. */
export function tileScene(index, id, layers) {
  const half = index.grid.size / 2, data = {};
  for (const name of tileLayers) {
    const layer = layers[name];
    if (layer.schemaVersion !== 1 || layer.layer !== name || layer.tile !== id) throw new Error('다른 조각의 레이어입니다.');
    data[name] = layer.data;
  }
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
