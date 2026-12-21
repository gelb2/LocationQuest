import { zoneTileIds } from '../zone-tiles.mjs';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson } from './io.mjs';
import { mapRoots } from '../map-roots.mjs';
import { checkedLayer } from '../run/publication.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const GAME_MAP = resolve(here, '../../..');
export const CACHE = process.env.LQ_FACTORY_CACHE ?? process.env.FACTORY_CACHE ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache');
export const SEOUL = join(CACHE, 'seoul');
export const F = join(SEOUL, 'factory');
export const FACTS = process.env.FACTORY_FACTS_DIR ?? join(F, 'facts');
export const OUT = process.env.FACTORY_SHAPE_OUT ?? join(F, 'shape');
export const LANDMARKS = join(F, 'landmarks', 'list.json');
export const PLACES = join(SEOUL, 'places');
export const MAP_TILES = join(GAME_MAP, 'public', 'cities', 'seoul', 'tiles');

const grid = readJson(join(GAME_MAP, 'geodata', 'cities.json')).cities.seoul.grid;
export const TILE = { west: grid.west, north: grid.north, size: grid.size };

export const parseTile = (id) => id.split('_').map(Number);
export const tileId = (col, row) => `${col}_${row}`;
export const tileBounds = (col, row) => ({
  west: TILE.west + TILE.size * col, east: TILE.west + TILE.size * (col + 1),
  north: TILE.north - TILE.size * row, south: TILE.north - TILE.size * (row + 1),
});

export const zoneTiles = zone => zoneTileIds(zone, PLACES);

export const factsFile = (tile) => join(FACTS, `${tile}.json.gz`);
export const hasFacts = (tile) => existsSync(factsFile(tile));
export const allFactsTiles = () => readdirSync(FACTS).filter((n) => /^-?\d+_-?\d+\.json\.gz$/.test(n)).map((n) => n.slice(0, -8));

export function tileRoots() {
  return mapRoots(join(F, 'run', 'tiles'), MAP_TILES);
}

const indexCache = new Map();
function indexOf(root) {
  if (!indexCache.has(root)) indexCache.set(root, readJson(join(root, 'index.json')).tiles ?? {});
  return indexCache.get(root);
}

/** 다른 작업이 쓰는 F/layers 대신 이 실행에서 선택한 조각 목록의 해시와 주소를 확인한다. */
export function mapLayer(tile, layer, inputs, roots = tileRoots()) {
  for (const root of roots) {
    const record = indexOf(root)[tile];
    if (!record) continue;
    const entry = record.layers[layer];
    if (!entry) throw Error('지도 층 누락 ' + tile + '/' + layer);
    const { value } = checkedLayer(root, tile, layer, entry);
    inputs['map/' + tile + '/' + layer] = entry[0].slice(0, 12);
    return value.data;
  }
  return null;
}
