// 정본: [서울 조각 검사](../../../../design/TERRAIN-DATA-CANON.md#서울-조각-검사)
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { mapZones } from '../zone-tiles.mjs';

const current = fileURLToPath(new URL('../../../public/cities/seoul/tiles/', import.meta.url));

// The run folder may contain just a previous retry. A city audit always reads the game.
// A production candidate overlays only its selected tiles, never unrelated old cache files.
export function zoneStructures(zone, { base = current, candidate, selected } = {}) {
  const keys = mapZones[zone];
  if (!keys?.length) throw Error('지도 구역이 없다 ' + zone);
  const input = JSON.parse(readFileSync(join(base, 'index.json')));
  const staged = candidate && JSON.parse(readFileSync(join(candidate, 'index.json')));
  const use = new Set(candidate ? selected ?? keys : []);
  if ([...use].some(key => !keys.includes(key))) throw Error('구역 밖 조각');
  const tiles = {}, sources = {};
  for (const key of keys) {
    const fresh = use.has(key);
    const tile = (fresh ? staged : input).tiles[key];
    if (!tile?.layers?.structures?.[0]) throw Error('구역의 건물 층이 없다 ' + key);
    tiles[key] = { center: tile.center, structures: tile.layers.structures };
    sources[key] = fresh ? candidate : base;
  }
  return { tiles, buildings(key) {
    const [digest, length] = tiles[key].structures;
    const file = join(sources[key], key, 'structures-' + digest.slice(0, 12) + '.json');
    const raw = existsSync(file + '.gz') ? gunzipSync(readFileSync(file + '.gz')) : readFileSync(file);
    if (raw.length !== length || createHash('sha256').update(raw).digest('hex') !== digest) throw Error('건물 원본 해시 불일치 ' + key);
    const layer = JSON.parse(raw);
    if (layer.layer !== 'structures' || layer.tile !== key) throw Error('조각 주소 불일치 ' + key);
    return layer.data.buildings;
  } };
}

export function candidateTiles() {
  return process.env.LQ_LOOKS_TILES ? { candidate: process.env.LQ_LOOKS_TILES,
    selected: process.env.LQ_LOOKS_SELECTION?.split(',') } : {};
}
