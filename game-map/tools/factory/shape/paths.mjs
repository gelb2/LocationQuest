import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson } from './io.mjs';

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
export const LAYERS = join(F, 'layers');

const grid = readJson(join(GAME_MAP, 'geodata', 'cities.json')).cities.seoul.grid;
export const TILE = { west: grid.west, north: grid.north, size: grid.size };

export const parseTile = (id) => id.split('_').map(Number);
export const tileId = (col, row) => `${col}_${row}`;
export const tileBounds = (col, row) => ({
  west: TILE.west + TILE.size * col, east: TILE.west + TILE.size * (col + 1),
  north: TILE.north - TILE.size * row, south: TILE.north - TILE.size * (row + 1),
});

export function zoneTiles(zone) {
  const manifest = join(PLACES, `${zone}-manifest.json`);
  if (!existsSync(manifest)) throw new Error(`구역 목록이 없습니다: ${zone}`);
  const { tiles_east: east, tiles_south: south } = readJson(manifest).zone;
  const out = [];
  for (let e = east[0]; e <= east[1]; e += 1) for (let s = south[0]; s <= south[1]; s += 1) out.push(tileId(e, s));
  return out;
}

export const factsFile = (tile) => join(FACTS, `${tile}.json.gz`);
export const hasFacts = (tile) => existsSync(factsFile(tile));
export const allFactsTiles = () => readdirSync(FACTS).filter((n) => /^-?\d+_-?\d+\.json\.gz$/.test(n)).map((n) => n.slice(0, -8));

/** 지도 조각 폴더들: 실행기가 만든 것(LQ_TILES_DIRS 또는 F/run/tiles 아래 구역 폴더의 public/tiles)을 먼저, 저장소의 것을 나중에. */
export function tileRoots() {
  const fromEnv = (process.env.LQ_TILES_DIRS ?? '').split(':').filter(Boolean);
  const built = join(F, 'run', 'tiles');
  const found = existsSync(built) ? readdirSync(built).sort().map((n) => join(built, n, 'public', 'tiles')) : [];
  return [...new Set([...fromEnv, ...found, MAP_TILES])].filter((root) => existsSync(join(root, 'index.json')));
}

const indexCache = new Map();
function indexOf(root) {
  if (!indexCache.has(root)) indexCache.set(root, readJson(join(root, 'index.json')).tiles ?? {});
  return indexCache.get(root);
}

/** 지도 조각 층 파일: 제작기가 새로 만든 것(F/layers)을 먼저, 없으면 조각 폴더의 색인이 가리키는 파일. 없으면 null. */
export function layerFile(tile, layer) {
  const fresh = join(LAYERS, tile, `${layer}.json.gz`);
  if (existsSync(fresh)) return fresh;
  for (const root of tileRoots()) {
    const entry = indexOf(root)[tile]?.layers?.[layer];
    if (!entry) continue;
    const file = join(root, tile, `${layer}-${entry[0].slice(0, 12)}.json.gz`);
    if (existsSync(file)) return file;
  }
  return null;
}
