// 구역의 땅 조각과 건물을 읽는다(브라우저 없이). 서울·광주가 같은 코드를 쓴다.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { epsg5186, tileOf } from '../../../src/mapped/tile-index.js';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { root } from './lib.mjs';

const g = join(root, 'game-map');
const json = path => JSON.parse(readFileSync(path, 'utf8'));

/** 도시 설정: 조각 폴더, 구역 목록, 장소 목록 폴더. */
/** 새 구역 조각이 있는 폴더(run이 만든 것): `<캐시>/seoul/factory/run/tiles/<이름>`. */
export const areaDirOf = name => join(process.env.FACTORY_DIR ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory'), 'run/tiles', name);

export function city(id, { area, settingsDir } = {}) {
  const seoul = id === 'seoul';
  const base = seoul ? join(g, 'public/cities/seoul/') : join(g, 'public/');
  const c = {
    id, title: seoul ? '서울' : '광주', base, index: json(base + 'tiles/index.json'),
    regions: json(join(g, seoul ? 'geodata/cities/seoul/regions.json' : 'geodata/regions.json')),
    placesDir: seoul ? join(root, 'db/places/seoul') : join(root, 'db/places'),
  };
  // 새 구역: 지금 조각 목록에 새 조각을 이어 붙인다(같은 번호는 지금 것이 먼저). 구역 정보는 새 폴더의 register/<이름>.json.
  if (area && seoul) {
    const dir = areaDirOf(area), more = json(join(dir, 'public/tiles/index.json'));
    c.areaDir = join(dir, 'public/tiles');
    c.areaIds = new Set(Object.keys(more.tiles).filter(tile => !c.index.tiles[tile]));
    c.index = { ...c.index, tiles: { ...more.tiles, ...c.index.tiles }, regions: { ...more.regions, ...c.index.regions } };
    const region = json(join(dir, 'register', area + '.json'));
    if (!c.regions.some(r => r.id === region.id)) c.regions = [...c.regions, { id: region.id, title: region.title, bbox: region.bbox }];
  }
  return c;
}

export const regionOf = (c, id) => { const r = c.regions.find(item => item.id === id); if (!r) throw new Error(`${c.id} 구역 없음: ${id}`); return r; };

/** 구역 범위를 EPSG:5186 사각형으로. margin은 미터. */
export function regionBox(c, region, margin = 0) {
  const [w, s, e, n] = region.bbox, pts = [[w, s], [w, n], [e, s], [e, n]].map(([x, y]) => epsg5186(x, y));
  return [Math.min(...pts.map(p => p[0])) - margin, Math.min(...pts.map(p => p[1])) - margin, Math.max(...pts.map(p => p[0])) + margin, Math.max(...pts.map(p => p[1])) + margin];
}

/** 구역 범위와 만나는 조각 번호들. */
export function regionTiles(c, region, margin = 0) {
  const { west, north, size } = c.index.grid, [e0, n0, e1, n1] = regionBox(c, region, margin);
  const out = [];
  for (const id of Object.keys(c.index.tiles)) {
    const [x, y] = tileOf(id), tw = west + x * size, te = tw + size, tn = north - y * size, ts = tn - size;
    if (te > e0 && tw < e1 && ts < n1 && tn > n0) out.push(id);
  }
  return out;
}

export function readLayer(c, id, name) {
  const dir = c.areaIds?.has(id) ? join(c.areaDir, id) : join(c.base, 'tiles', id), digest = c.index.tiles[id].layers[name][0].slice(0, 12);
  const file = readdirSync(dir).find(f => f.startsWith(name + '-' + digest));
  const raw = readFileSync(join(dir, file));
  return JSON.parse(file.endsWith('.gz') ? gunzipSync(raw) : raw);
}

// 새 건물 설정(1.6 형식)을 조각에 거는 함수는 mapuse 담당의 `mapped/building-settings.js`가 가진다. 같은 함수를 그대로 쓴다.
const MAPUSE = process.env.MAPUSE_SRC ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/src');
const settingsModule = existsSync(join(g, 'src/mapped/building-settings.js')) ? await import(join(g, 'src/mapped/building-settings.js')) : existsSync(MAPUSE + '/mapped/building-settings.js') ? await import(MAPUSE + '/mapped/building-settings.js') : null;
const settingsLists = new Map();

/** 설정 폴더(current.json과 tiles/<조각>-<해시>.json.gz)에서 조각의 설정 `{건물키: 설정}`. 없으면 {}. */
export function tileSettings(c, id) {
  if (!c.settingsDir) return {};
  if (!settingsLists.has(c.settingsDir)) settingsLists.set(c.settingsDir, existsSync(join(c.settingsDir, 'current.json')) ? JSON.parse(readFileSync(join(c.settingsDir, 'current.json'), 'utf8')) : { tiles: {} });
  const hash = settingsLists.get(c.settingsDir).tiles?.[id], file = hash && join(c.settingsDir, 'tiles', `${id}-${hash}.json.gz`);
  return file && existsSync(file) ? JSON.parse(gunzipSync(readFileSync(file))).buildings ?? {} : {};
}

/** 조각 하나의 장면(건물·거리·이동 등)과 층별 크기. 설정 폴더가 있으면 지도와 같은 함수로 건물 값에 건다. */
export function loadTileScene(c, id) {
  const layers = Object.fromEntries(tileLayers.map(name => [name, readLayer(c, id, name)]));
  const data = tileScene(c.index, id, layers);
  if (c.settingsDir && settingsModule) data.appliedSettings = settingsModule.applyBuildingSettings(data, tileSettings(c, id));
  return data;
}

/** 공장 모양 결정(F/shape/<조각>.json.gz)의 조각 설정을 발행 폴더 모양으로 모은다. 반환: 폴더 경로. */
export function makeSettingsDir(shapeDir, ids, dir) {
  const tiles = {};
  mkdirSync(join(dir, 'tiles'), { recursive: true });
  for (const id of ids) {
    const file = join(shapeDir, id + '.json.gz');
    if (!existsSync(file)) continue;
    const raw = readFileSync(file), hash = createHash('sha256').update(raw).digest('hex').slice(0, 12);
    tiles[id] = hash;
    writeFileSync(join(dir, 'tiles', `${id}-${hash}.json.gz`), raw);
  }
  writeFileSync(join(dir, 'current.json'), JSON.stringify({ v: 1, revision: createHash('sha256').update(JSON.stringify(tiles)).digest('hex').slice(0, 12), tiles }));
  return dir;
}

/** 건물 한 채의 EPSG:5186 위치. */
export function worldPoint(c, id, [x, z]) {
  const { west, north, size } = c.index.grid, [east, south] = tileOf(id);
  return [west + size * east + size / 2 + x, north - (size * south + size / 2 + z)];
}

/** 구역 안의 건물만 담은 조각들: [{ id, data, buildings }]. 건물은 구역 범위 안에 점이 있는 것. */
export function regionScenes(c, region) {
  const [e0, n0, e1, n1] = regionBox(c, region);
  return regionTiles(c, region).map(id => {
    const data = loadTileScene(c, id);
    const inside = data.structures.buildings.filter(b => { const [e, n] = worldPoint(c, id, b.point); return e >= e0 && e <= e1 && n >= n0 && n <= n1; });
    return { id, data, inside };
  }).filter(t => t.inside.length);
}

/** 구역 안에 있는 사진 찍는 장소(db/places). */
export function regionPlaces(c, region) {
  const [w, s, e, n] = region.bbox, out = [];
  const files = c.id === 'seoul' ? readdirSync(c.placesDir).filter(f => f.endsWith('.json')).map(f => join(c.placesDir, f))
    : readdirSync(c.placesDir).filter(f => f.endsWith('.json')).map(f => join(c.placesDir, f));
  const seen = new Set();
  for (const file of files) for (const p of json(file).places) {
    if (p.longitude < w || p.longitude > e || p.latitude < s || p.latitude > n) continue;
    const key = p.name + p.latitude + p.longitude;
    if (seen.has(key)) continue;
    seen.add(key); out.push({ ...p, list: file.split('/').pop() });
  }
  return out;
}

export const placePicture = (c, p) => {
  const name = (p.osm ?? p.record).replace(/\W/g, '-');
  return (c.id === 'seoul' ? 'seoul-' : '') + name + (/[^\x00-\x7f]/.test(p.osm ?? p.record) ? '' : '');
};

/** EPSG:5186 미터 좌표를 경위도로(앞 변환을 뉴턴법으로 뒤집는다). */
export function toLonLat(E, N) {
  let lon = 127 + (E - 200000) / 88800, lat = 38 + (N - 600000) / 111100;
  for (let i = 0; i < 6; i++) {
    const [e, n] = epsg5186(lon, lat), [e2] = epsg5186(lon + 1e-5, lat), [, n2] = epsg5186(lon, lat + 1e-5);
    lon += (E - e) / ((e2 - e) / 1e-5); lat += (N - n) / ((n2 - n) / 1e-5);
  }
  return [lon, lat];
}

/** 조각 안 장면 좌표를 경위도로. */
export const sceneToLonLat = (c, id, point) => toLonLat(...worldPoint(c, id, point));
