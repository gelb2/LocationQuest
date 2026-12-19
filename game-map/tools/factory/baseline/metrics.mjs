// 구역 하나의 숫자 기준(브라우저 없이 재는 것). 광주·서울이 같은 식을 쓴다.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { areaIndex } from '../../../src/mapped/area-index.js';
import { gable } from '../../../src/world-real/residential-roofs.js';
import { tiledRoof } from '../../../src/world-real/buildings.js';
import { buildingStyle, districtPalette, isTower } from '../../../src/mapped/spatial.js';
import { storeys } from '../../../src/mapped/facade-grid.js';
import { tileLayers } from '../../../src/mapped/load-tiles.js';
import { epsg5186, tileOf } from '../../../src/mapped/tile-index.js';
import { streetWalls } from '../../../src/world-real/ground-floor.js';
import { streetIndex } from '../../../src/world-real/facade-props.js';
import { wallFrame } from '../../../src/world-real/street-buildings/exterior-geometry.js';
import { root } from './lib.mjs';
import { city, regionOf, regionPlaces, regionScenes, regionTiles, worldPoint } from './data.mjs';
import { countParts, partKinds } from './parts.mjs';
import { replacedIn } from './replaced.mjs';

const g = join(root, 'game-map');
const mean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
const cv = list => { const m = mean(list); return list.length > 1 && m ? Math.sqrt(mean(list.map(v => (v - m) ** 2))) / m : 0; };
const ratio = (n, d) => d ? n / d : 0;
const round = (v, k = 4) => Math.round(v * 10 ** k) / 10 ** k;

/** capture.mjs의 장소 그림 이름 규칙 그대로. */
export const pictureName = record => record.replace(/\W/g, '-') + (/[^\x00-\x7f]/.test(record) ? '-' + createHash('sha1').update(record).digest('hex').slice(0, 10) : '');
export const pictureFile = (cityId, place) => (cityId === 'seoul' ? 'seoul-' : '') + pictureName(place.osm ?? place.record);

/** 지도가 쓰는 촬영 지점 줄: 광주 코스 장소와 서울 명소 줄. shots.js와 같은 파일을 읽는다. */
export function shotRows() {
  const json = path => JSON.parse(readFileSync(path, 'utf8')), seoul = join(g, 'geodata/cities/seoul/');
  return [...json(join(g, 'src/mapped/shots.json')), ...json(seoul + 'landmarks.json'),
    ...readdirSync(seoul + 'landmarks').filter(f => f.endsWith('.json')).flatMap(f => json(seoul + 'landmarks/' + f))]
    .map(([latitude, longitude, kind, name, number]) => ({ latitude, longitude, kind, name, number }));
}
export const shotsInRegion = region => { const [w, s, e, n] = region.bbox; return shotRows().filter(r => r.longitude >= w && r.longitude <= e && r.latitude >= s && r.latitude <= n); };

const notBuilding = new Set(['버스정류장', '공원', '다리', '바위']);

/** 조각 층별 자료량: 구역과 만나는 조각 하나당 평균 바이트(층마다)와 그 조각 수. */
export function tileVolume(c, region) {
  const ids = regionTiles(c, region), layers = {};
  for (const name of tileLayers) layers[name] = Math.round(mean(ids.map(id => c.index.tiles[id].layers[name][1])));
  return { tiles: ids.length, bytesPerTile: layers, totalPerTile: Object.values(layers).reduce((a, b) => a + b, 0) };
}

/** 건물 항목 채움 비율. */
export function buildingFill(buildings) {
  const n = buildings.length, has = (b, f) => b[f] !== undefined && b[f] !== null && b[f] !== '' && !(Array.isArray(b[f]) && !b[f].length);
  const fields = {
    floors: ratio(buildings.filter(b => b.floors > 0).length, n),
    year: ratio(buildings.filter(b => b.year > 0).length, n),
    use: ratio(buildings.filter(b => has(b, 'use')).length, n),
    structure: ratio(buildings.filter(b => has(b, 'structure')).length, n),
    role: ratio(buildings.filter(b => b.role && b.role !== 'yes').length, n),
    registeredHeight: ratio(buildings.filter(b => /^register|^source/.test(b.heightQuality ?? '')).length, n),
    name: ratio(buildings.filter(b => has(b, 'name')).length, n),
    shops: ratio(buildings.filter(b => has(b, 'shops')).length, n),
  };
  const core = mean(['floors', 'year', 'use', 'structure', 'role', 'registeredHeight'].map(k => fields[k]));
  return { buildings: n, fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, round(v)])), core: round(core) };
}

/** 구역의 모든 숫자(브라우저 없이). `scenes`는 regionScenes 결과를 다시 쓸 때 넘긴다. */
export function measureRegion(cityId, regionId, scenes) {
  const c = city(cityId), region = regionOf(c, regionId);
  scenes ??= regionScenes(c, region);
  const all = scenes.flatMap(t => t.inside);
  const partTable = new Map(), replacedIds = new Set(), modelNames = new Map();
  for (const t of scenes) {
    const { ids, names } = replacedIn(t.data, { grid: c.index.grid, seoulCity: cityId === 'seoul' });
    for (const id of ids) replacedIds.add(id);
    for (const [id, name] of names) modelNames.set(id, name);
    for (const [id, row] of countParts(t.data, t.inside, ids)) partTable.set(id, row);
  }
  // 부품: 종류마다 건물당 평균과 하나 이상 가진 건물의 비율.
  // 전용 모형이 그리는 건물(replaced)은 일반 부품을 달지 않으므로 부품 비율의 분모에서 뺀다. 그 몫은 namedModels가 잰다.
  const eligible = all.filter(b => !replacedIds.has(b.id)), rows = eligible.map(b => partTable.get(b.id)), n = rows.length, parts = {};
  for (const kind of partKinds) parts[kind] = { perBuilding: round(mean(rows.map(r => r[kind])), 3), share: round(ratio(rows.filter(r => r[kind] > 0).length, n)) };
  const groundFloor = round(ratio(rows.filter(r => r.shopBay > 0 || r.door > 0).length, n));
  parts.groundFloor = { perBuilding: round(mean(rows.map(r => r.shopBay + r.door)), 3), share: groundFloor };
  parts.perBuildingTotal = round(mean(rows.map(r => partKinds.reduce((s, k) => s + r[k], 0))), 2);
  parts.kindsPerBuilding = round(mean(rows.map(r => ['windowFrame', 'door', 'groundFloor', 'roofFixture', 'sign', 'unit'].filter(k => k === 'groundFloor' ? r.shopBay + r.door > 0 : r[k] > 0).length)), 3);
  // 재질 종류: 외벽 양식(12종 가운데 쓰인 수), 지붕 종류, 길·땅 종류.
  const styles = new Set(all.map(b => buildingStyle(b))), patterns = new Set([...styles].map(s => districtPalette[s].pattern));
  const roofs = new Set(all.map(b => b.roof ?? 'flat'));
  const ground = new Set();
  for (const t of scenes) {
    for (const [k, v] of Object.entries(t.data.surface)) if (Array.isArray(v) && v.length) ground.add('surface.' + k);
    for (const road of t.data.mobility.roads ?? []) ground.add('road.' + (road.kind ?? road.highway ?? road.class ?? 'road'));
    for (const [k, v] of Object.entries(t.data.street)) if (Array.isArray(v) && v.length) ground.add('street.' + k);
    for (const [k, v] of Object.entries(t.data.vegetation)) if (Array.isArray(v) && v.length) ground.add('vegetation.' + k);
  }
  const materials = { wallStyles: styles.size, wallPatterns: patterns.size, roofKinds: roofs.size, groundKinds: ground.size, total: styles.size + roofs.size + ground.size };
  // 무늬 크기 편차: 층고와 가게 칸 너비의 변동계수.
  const heights = [], bays = [];
  for (const t of scenes) {
    const built = areaIndex(t.data.structures.buildings), street = streetIndex(t.data);
    for (const item of t.inside) {
      if (item.heightM >= 2.6) heights.push(storeys(item).height);
      if ((item.shops?.length ?? 0) > 0 || /근린|판매|업무|의료|숙박|위락|문화|운동|자동차/.test(item.use ?? '') || ['retail', 'commercial'].includes(item.role)) {
        const front = streetWalls(item, street, built)[0];
        if (!front) continue;
        const first = (item.floors ?? 1) > 1 && front.wall.length > 7 ? 2.3 : 0, span = front.wall.length - first, count = Math.max(1, Math.round(span / 4.5));
        bays.push(span / count);
      }
    }
  }
  const pattern = { storeyHeightCv: round(cv(heights)), shopBayWidthCv: round(cv(bays)), storeyHeightMean: round(mean(heights), 2), shopBayWidthMean: round(mean(bays), 2), samples: [heights.length, bays.length] };
  pattern.cv = round(mean([pattern.storeyHeightCv, pattern.shopBayWidthCv]));
  // 원인 후보를 찾을 진단 비율(분모는 부품 대상 건물). 광주 값과 견줘 어느 조건이 많은지 본다.
  const diag = { eligible: n, replaced: all.length - n };
  {
    const flags = { tooLow: 0, noStreetWall: 0, trading: 0, tradingWithoutShopRecord: 0, tower: 0, glassRibbon: 0, tiledRoof: 0, over10Floors: 0, noUseRecord: 0 };
    for (const t of scenes) {
      const built = areaIndex(t.data.structures.buildings), street = streetIndex(t.data);
      for (const item of t.inside) {
        if (replacedIds.has(item.id)) continue;
        const trading = (item.shops?.length ?? 0) > 0 || /근린|판매|업무|의료|숙박|위락|문화|운동|자동차/.test(item.use ?? '') || ['retail', 'commercial'].includes(item.role);
        if (item.heightM < 2.6) flags.tooLow++;
        if (!streetWalls(item, street, built).length) flags.noStreetWall++;
        if (trading) { flags.trading++; if (!(item.shops?.length)) flags.tradingWithoutShopRecord++; }
        if (isTower(item)) flags.tower++;
        if (districtPalette[buildingStyle(item)].pattern === 'glass') flags.glassRibbon++;
        if (gable(item) || tiledRoof(item)) flags.tiledRoof++;
        if ((item.floors ?? 0) > 10) flags.over10Floors++;
        if (!item.use) flags.noUseRecord++;
      }
    }
    diag.share = Object.fromEntries(Object.entries(flags).map(([k, v]) => [k, round(ratio(v, n))]));
  }
  // 이름 있는 건물의 전용 모형 비율: 건물 자료의 이름 + 장소·명소 이름이 놓인 건물 중 전용 모형(replaced)이 그리는 것.
  const named = new Map(), { west, north, size } = c.index.grid, places = regionPlaces(c, region), shots = shotsInRegion(region);
  for (const t of scenes) {
    const built = areaIndex(t.data.structures.buildings), [east, south] = tileOf(t.id), inside = new Set(t.inside.map(b => b.id));
    for (const item of t.inside) { if (item.name) named.set(item.id, item.name); if (modelNames.has(item.id)) named.set(item.id, modelNames.get(item.id)); }
    for (const place of [...places.filter(p => !notBuilding.has(p.kind)), ...shots.filter(p => !notBuilding.has(p.kind))]) {
      const [E, N] = epsg5186(place.longitude, place.latitude), x = E - (west + size * east + size / 2), z = north - N - size * south - size / 2;
      // 장소 점이 놓인 건물, 없으면 30m 안에서 가장 가까운 건물.
      let hit = built(x, z);
      if (!hit) {
        let best = 30;
        for (const b of t.inside) { const d = Math.hypot(b.point[0] - x, b.point[1] - z); if (d < best) { best = d; hit = b; } }
      }
      if (hit && inside.has(hit.id)) named.set(hit.id, place.name);
    }
  }
  // 이름마다 한 번 센다(경복궁처럼 건물이 여러 동인 모형은 한 곳).
  const allNames = new Set(named.values()), modelled = new Set([...named].filter(([id]) => replacedIds.has(id)).map(([, name]) => name));
  const namedModels = { named: allNames.size, dedicated: modelled.size, share: round(ratio(modelled.size, allNames.size)), dedicatedNames: [...modelled].slice(0, 60), namedBuildings: named.size };
  // 장소 그림: db/places 장소마다 public/places/<이름>.webp가 있는 비율.
  const pictureDir = join(root, 'public/places');
  const missing = places.filter(p => !existsSync(join(pictureDir, pictureFile(cityId, p) + '.webp')));
  const pictures = { places: places.length, present: places.length - missing.length, share: round(ratio(places.length - missing.length, places.length)), missing: missing.slice(0, 20).map(p => p.name) };
  return {
    city: cityId, region: regionId, title: region.title, tiles: tileVolume(c, region), fill: buildingFill(all), parts, diag, materials, pattern, namedModels, pictures,
    shots: shots.length, buildings: all.length,
  };
}
