// 정본: [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
// 서울 지도 조각(public/cities/seoul/tiles/index.json) 전부에서 지상 광고판 자리를 정해 지도가 읽는 파일로 쓴다.
// 1) 자료에 있는 광고물: 전광판 목록(seoul-real-screens.json), 구청 옥상간판 허가와 기금조성 광고판(seoul-rooftop-permits.json), OpenStreetMap advertising(seoul-osm-ads.json), 미디어폴(seoul-real-ads.json)
// 2) 백화점마다 대형 전광판 하나, 이름난 장소의 추론 자리, 3) 지도에 있는 정류장 쉘터 광고 상자 앞뒤 면
// 4) 규칙 자리: 교차로를 바라보는 외벽 전광판, 큰 길을 바라보는 옥상 전광판, 빈 평지붕 바닥의 현수막.
// 5) 창 없는 벽의 현수막, 돌출 전광판, 광장 바닥의 현수막, 애드벌룬(big-cloths.mjs).
// node game-map/tools/ads/ground-sites.mjs   → game-map/public/ads/seoul-ground-sites.json
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { containsPoint as containsAt } from '../../src/mapped/polygon-coverage.js';
import { areaIndex } from '../../src/mapped/area-index.js';
import { groundSampler } from '../../src/mapped/spatial.js';
import { stopSites } from '../../src/mapped/stop-sites.js';
import { seat } from '../../src/world-real/scenery.js';
import { tileGrounds } from '../../src/world-real/tile-grounds.js';
import { backGap, lift, liftOf, roofFeet } from '../../src/ads/ground-parts.js';
import { packSites } from '../../src/ads/sites.js';
import { rooftopLists, tiledOver } from '../../src/world-real/building-details.js';
import { isTower } from '../../src/mapped/spatial.js';
import { overRoad as overRoadIn } from '../../src/mapped/over-road.js';
import { clothSites } from './big-cloths.mjs';
import { goodsAround, goodsHit, goodsSpare } from './roof-goods.mjs';
import { boxed, carriageways, drawnBuildings, footOf, hits, standsAlone } from './stand-clear.mjs';
import { designated, frontAt, insideOf, roofAt, sceneOf, settingsOf, tileShapes, topView, wallView } from './real-shapes.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../..');
// LQ_ADS_MAP_ROOT: 다른 작업 폴더의 지도 자료(조각)로 미리 돌려 볼 때. LQ_ADS_OUT: 쓸 파일. LQ_ADS_TILES: 쉼표로 적은 조각만.
const mapRoot = process.env.LQ_ADS_MAP_ROOT ?? root;
const cityRoot = join(mapRoot, 'public/cities/seoul'), settings = settingsOf(cityRoot), tilesBase = join(cityRoot, 'tiles'), output = process.env.LQ_ADS_OUT ?? join(root, 'public/ads/seoul-ground-sites.json');
const index = JSON.parse(readFileSync(join(tilesBase, 'index.json'), 'utf8'));
const osm = JSON.parse(readFileSync(join(here, 'seoul-osm-ads.json'), 'utf8'));
// 점 좌표가 없는 실제 광고 시설(강남대로 미디어폴 등): 길을 따라 늘어선 기둥의 시작·끝과 개수.
const real = JSON.parse(readFileSync(join(here, 'seoul-real-ads.json'), 'utf8'));
const permits = JSON.parse(readFileSync(join(here, 'seoul-rooftop-permits.json'), 'utf8'));
const known = JSON.parse(readFileSync(join(here, 'seoul-real-screens.json'), 'utf8'));
const landmarks = JSON.parse(readFileSync(join(mapRoot, 'geodata/cities/seoul/landmarks.json'), 'utf8'));
const { west, north, size } = index.grid, half = size / 2;
const major = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
// 규칙 값(SKY-ADS-CANON.md 지상 광고판 자리).
export const rule = Object.freeze({
  crossing: 35, wallReach: [12, 45], wallFacing: .6, wallLength: 10, wallHeight: 12, wallBottom: 5, wallsPerCrossing: 2,
  wallSpacing: 80, bigCrossing: 60, bigReach: 70, poleKerb: 1.5, poleReach: 45, poleSide: 1.5, poleRoom: 1.2, pole: [1.35, 2.4], sightStep: 2, frontClear: 5, fitShare: .6, openReach: 40, roofHeight: 20, roofArea: 300, roofRoad: 40, roofsPerTile: 4, roofLook: 30, roofEdge: 6, roofCounted: 70, roofSpacing: 150, screen: [12, 6.75], board: [8, 4], column: [1.2, 2.4],
  // 자료에 있는 광고물: 좌표에서 이 거리 안의 건물에 단다. 규격이 없는 옥상간판은 board2 크기로, 면은 건물마다 넷까지.
  snap: 30, snapFar: 120, faces: 4, board2: [12, 6], fund: [18, 8], notice: [5, 3], bigBottom: 8,
  // 홀로 서는 광고: 위에서 본 네모 전체가 지도가 그리는 건물과 차도에서 standGap m, 다른 판에서 standApart m 떨어져야 한다. 걸리면 가까운 자리부터 옮긴다(기금조성은 길을 따라 fundShift m까지, 나머지는 둘레 standShift m까지).
  standGap: .3, standApart: 1, standShift: 30, fundShift: 90,
  // 규칙으로 세우는 전광판은 가게·사무실·숙박·문화 건물에만 단다(건축물대장 쓰임). 옥상 바닥 현수막은 주차장·공장·창고도 쓴다.
  uses: ['제1종근린생활시설', '제2종근린생활시설', '근린생활시설', '업무시설', '판매시설', '판매및영업시설', '숙박시설', '문화및집회시설', '운동시설', '방송통신시설', '운수시설', '위락시설'], floorUses: ['자동차관련시설', '공장', '창고시설'],
  // 백화점: 길을 보는 가장 긴 벽의 storeShare배, 가로 storeWidth m까지, 다른 대형 전광판에서 storeClear m 안이면 그 전광판과 같은 교차로를 보지 않는 벽을 쓴다.
  storeShare: .6, storeWidth: [8, 20], storeClear: 60,
  // 옥상 바닥 현수막: 높이·바닥 넓이·큰 길까지 거리·조각마다 수·사이 거리·크기·옥상 물건에서 떨어지는 거리·지붕 끝에서 떨어지는 거리.
  // 벽 판은 판 자리에서 가장 앞으로 나온 면(실외기·창턱·모형의 화면)보다 wallGap m 앞에 건다. 판 뒤 면이 wallDeep m보다 뒤로 물러난 몫이 10%를 넘거나, 판 앞 wallFree m 안에 그 건물의 다른 벽이 있거나, 간판에서 signClear m 안이면 그 자리를 쓰지 않고
  // 위아래로 1m씩 wallShift m까지, 좌우로 비켜 보고, 그래도 없으면 다음 벽, 그다음 작은 크기(shrink) 순서로 찾는다.
  wallGap: .35, wallDeep: .9, wallFree: 6, signClear: .3, wallShift: 16, shrink: [1, .8, .6],
  // 옥상 판: 지붕 끝에서 안쪽으로 들어가는 거리. 다리 끝 여섯 곳의 지붕 높이가 roofLevel m 안에서 같아야 하고 가장 낮은 곳에 다리를 맞춘다. 허가받은 간판은 그런 자리가 없으면 roofSlope m까지 봐준다(경사 지붕. 높은 쪽 다리는 지붕 속으로 들어간다).
  // 키가 작아 난간벽에 가리는 간판은 난간벽을 감싸듯 지붕 끝에서 roofRim m 앞으로 내어 세운다.
  roofRim: .2, roofBack: [1, 1.5, 2, 3, 4, 5, 6, 8], roofLevel: .6, roofSlope: 2.5,
  floorHeight: [6, 30], floorArea: 260, floorRoad: 60, floorsPerTile: 3, floorSpacing: 150, floor: [[40, 20], [32, 16], [24, 12], [20, 10], [16, 8], [14, 7], [12, 6], [10, 5], [8, 4]], floorClear: 1.6, floorEdge: 1.2,
  // 창 없는 벽의 현수막: 건물 높이, 큰 길까지 거리, 앞이 트인 거리, 가장 큰 크기와 가장 좁은 폭, 아랫변 높이, 벽 모서리에서 띄우는 거리, 가장 앞으로 나온 면에서 띄우는 거리.
  clothHeight: 18, clothRoad: 120, clothOpen: 20, cloth: [6.4, 16], clothLeast: 3.2, clothBottom: 5, clothCorner: .4, clothGap: .3, clothsPerTile: 4, clothSpacing: 120,
  // 돌출 전광판: 건물 높이, 큰 길까지 거리, 아랫변 높이, 20m 넘는 건물에 다는 크기.
  bladeHeight: 10, bladeRoad: 30, bladeBottom: 4.5, bladeBig: [2.7, 4.8], bladesPerTile: 4, bladeSpacing: 90,
  // 바닥 현수막: 보도 면의 넓이, 크기, 가장자리에서 띄우는 거리, 땅 기울기, 계산한 면과 땅의 차이, 땅에서 띄우는 높이.
  plazaArea: 250, plaza: [[24, 12], [20, 10], [16, 8], [12, 6]], plazaEdge: 2, plazaSlope: .06, plazaFit: .03, plazaLift: .05, plazasPerTile: 3, plazaSpacing: 150,
  // 애드벌룬: 바닥 넓이, 건물 높이.
  balloonArea: 1000, balloonHeight: [10, 70], balloonSpacing: 600,
});

const localOf = ([lon0, lat0], [lon, lat]) => [(lon - lon0) * 111320 * Math.cos(lat0 * Math.PI / 180), (lat0 - lat) * 110574];
const area = ring => Math.abs(ring.reduce((sum, [x, z], i) => { const [nx, nz] = ring[(i + 1) % ring.length]; return sum + x * nz - nx * z; }, 0)) / 2;
const segmentDistance = ([px, pz], [[ax, az], [bx, bz]]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * t - px, az + dz * t - pz);
};
/** 윤곽이 도는 방향. 양수면 (x, z)에서 왼쪽으로 돈다. */
const spin = ring => ring.slice(1).reduce((sum, [x, z], i) => sum + ring[i][0] * z - x * ring[i][1], 0);
/** 판 하나의 자리: 판 가운데 위치(타일 안 m)와 판의 앞쪽 방향각(앞쪽 = (sin a, 0, cos a)). */
const panelAt = (x, y, z, facing) => ({ at: [x, y, z], facing });

const sites = [], screensUsed = new Set(), dropped = {}, unplaced = [];
const drop = reason => { dropped[reason] = (dropped[reason] ?? 0) + 1; };
// 이미 고른 전광판에서 `reach`m 안이면 새 전광판을 세우지 않는다(타일 경계를 넘어 평면 좌표로 견줌).
const plane = (tile, x, z) => { const [east, south] = tile.split('_').map(Number); return [west + size * east + half + x, north - size * south - half - z]; };
const cell = 160, cells = new Map(), cellKey = (e, n) => Math.floor(e / cell) + ',' + Math.floor(n / cell);
const spaced = (tile, [x, z], reach, test) => {
  const [e, n] = plane(tile, x, z);
  const far = Math.ceil(reach / cell);
  for (let i = -far; i <= far; i++) for (let j = -far; j <= far; j++) for (const site of cells.get(cellKey(e + i * cell, n + j * cell)) ?? []) if (test(site) && Math.hypot(site.plane[0] - e, site.plane[1] - n) < reach) return false;
  return true;
};
const add = (tile, kind, basis, source, place, size, extra) => {
  const site = { tile, kind, basis, source, ...place, size, ...extra, plane: plane(tile, place.at[0], place.at[2]) }, key = cellKey(...site.plane);
  sites.push(site);
  (cells.get(key) ?? cells.set(key, []).get(key)).push(site);
  // 두 면 판은 뒷면을 바로 다음 줄에 적는다.
  const gap = backGap[kind];
  if (!gap) return;
  const { at: [x, y, z], facing } = place, nx = Math.sin(facing), nz = Math.cos(facing), [vx, vz] = extra.view, ahead = (vx - x) * nx + (vz - z) * nz;
  add(tile, kind + '-face', basis, source, { ...place, at: [x - nx * gap, y, z - nz * gap], facing: Math.atan2(-nx, -nz) }, size, { ...extra, view: [vx - nx * (2 * ahead + gap), vz - nz * (2 * ahead + gap)] });
};
const only = process.env.LQ_ADS_TILES?.split(','), tiles = Object.entries(index.tiles).filter(([id]) => !only || only.includes(id));
const tileOf = (() => {
  // 좌표가 든 조각. 조각 가운데 위경도에서 잰 자리가 조각 안에 드는 것.
  const all = Object.entries(index.tiles);
  return point => all.find(([, entry]) => { const [x, z] = localOf(entry.center, point); return Math.abs(x) <= half && Math.abs(z) <= half; })?.[0];
})();
const byTile = list => { const out = new Map(); for (const item of list) { const id = item.point && tileOf(item.point); if (!id) { unplaced.push(item.id); continue; } (out.get(id) ?? out.set(id, []).get(id)).push(item); } return out; };
const permitsIn = byTile(permits.items), screensIn = byTile(known.screens), storesIn = byTile(known.stores), landmarksIn = byTile(landmarks.map(([lat, lon, kind, name]) => ({ id: name, point: [lon, lat], kind })));

// 자료에 있는 자리와 백화점을 조각마다 먼저 모두 정하고(한 바퀴), 규칙 자리는 그 뒤에 정한다(두 바퀴). 규칙 전광판이 이웃 조각의 실제 전광판과도 거리를 둔다.
for (const pass of ['자료', '규칙']) {
  for (const [id, entry] of tiles) {
    if (pass === '자료' && ![permitsIn, screensIn, storesIn].some(list => list.has(id)) && !osm.features.some(f => tileOf([f.lon, f.lat]) === id) && !real.lines.some(line => [line.from, line.to].some(p => tileOf(p) === id))) continue;
    const data = sceneOf(cityRoot, index, settings, id), shapes = tileShapes(cityRoot, data);
    const ground = groundSampler(data.elevation), { roadAt, terrainAt } = tileGrounds(data), buildingAt = areaIndex(data.structures.buildings);
    // 앞이 트였는지는 조각 경계 너머의 건물까지 본다. 판을 거는 건물은 이 조각의 것만 쓴다.
    const builtAt = areaIndex([...data.structures.buildings, ...(data.edge?.buildings ?? [])]);
    const onStreet = areaIndex(data.mobility.roads.filter(road => road.ring?.length));
    // 판 앞이 트였는가: 판 가운데와 앞쪽 1m·frontClear/2·frontClear m 지점이 건물 안이 아니다.
    const frontOpen = ({ at: [x, , z], facing }) => {
      const nx = Math.sin(facing), nz = Math.cos(facing);
      return !builtAt(x, z) && [1, rule.frontClear / 2, rule.frontClear].every(d => !builtAt(x + nx * d, z + nz * d));
    };
    // 홀로 서는 광고가 설 자리. `spots`([x, z, 방향각])의 앞에서부터, 판의 폭 전체가 건물(이웃 조각까지)·차도·다른 판에 닿지 않는 첫 자리를 고른다. 옮긴 자리는 물을 피하고 앞이 트여야 한다.
    const onWater = areaIndex(data.surface.water);
    let solid, ways;
    const clearOf = (kind, size, [x, z, facing]) => {
      const foot = footOf({ kind, at: [x, 0, z], facing, size });
      return !hits(ways ??= boxed(carriageways(data)), foot, rule.standGap).length && !hits(solid ??= boxed(drawnBuildings(data, neighbour => index.tiles[neighbour] && sceneOf(cityRoot, index, settings, neighbour), id)), foot, rule.standGap).length;
    };
    const standAt = (kind, size, spots) => spots.find(([x, z, facing], i) => {
      if (Math.max(Math.abs(x), Math.abs(z)) > half || i && (onWater(x, z) || !frontOpen({ at: [x, 0, z], facing }))) return false;
      const [e, n] = plane(id, x, z);
      return !sites.some(site => standsAlone(site.kind) && Math.hypot(site.plane[0] - e, site.plane[1] - n) < (site.size[0] + size[0]) / 2 + rule.standApart) && clearOf(kind, size, [x, z, facing]);
    });
    /** 점과 그 둘레. 가까운 자리부터. */
    const around = (x, z, facing) => [[x, z, facing], ...Array.from({ length: rule.standShift * 16 }, (_, k) => { const far = 1 + Math.floor(k / 16), a = facing + (k % 2 ? 1 : -1) * Math.ceil(k % 16 / 2) * Math.PI / 8; return [x + Math.sin(a) * far, z + Math.cos(a) * far, facing]; })];
    // 길 중심선 위에 걸친 건물 면(역·지하상가 외곽처럼 차도를 덮는 면)은 시야를 가리지 않는 것으로 본다.
    const overRoad = new Set(data.mobility.roads.filter(road => major.has(road.role)).flatMap(road => (road.centerlines ?? []).flat()).map(([x, z]) => buildingAt(x, z)?.id).filter(Boolean));
    for (const id of overRoadIn(data)) overRoad.add(id); // 땅속 상가와 길 위에 뜬 시설
    // 보는 자리에서 판까지 sightStep m마다 짚어, 판 아랫변보다 높은 다른 건물이 가로막지 않는가.
    const sightClear = ([ax, az], [bx, bz], below, own) => {
      const length = Math.hypot(bx - ax, bz - az);
      for (let d = rule.sightStep; d < length - 1; d += rule.sightStep) {
        const hit = buildingAt(ax + (bx - ax) * d / length, az + (bz - az) * d / length);
        if (hit && hit.id !== own && !overRoad.has(hit.id) && hit.baseY + hit.heightM > below) return false;
      }
      return true;
    };
    const lines = road => (road.centerlines ?? []).flatMap(line => line.slice(1).map((b, i) => [line[i], b]));
    const streets = data.mobility.roads.flatMap(lines);
    const roads = data.mobility.roads.filter(road => major.has(road.role)).flatMap(road => (road.centerlines ?? []).flatMap(line => line.slice(1).map((b, i) => [line[i], b])));

    const landmarkBuildings = new Set((landmarksIn.get(id) ?? []).map(item => buildingAt(...localOf(entry.center, item.point))?.id).filter(Boolean));
    const onSegment = ([px, pz], [[ax, az], [bx, bz]]) => { const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1))); return [ax + (bx - ax) * t, az + (bz - az) * t]; };
    const nearestRoad = (point, list = roads) => { let best, reach = Infinity; for (const segment of list) { const d = segmentDistance(point, segment); if (d < reach) { reach = d; best = segment; } } return best && { segment: best, away: reach, at: onSegment(point, best) }; };
    /** 좌표가 든 건물, 없으면 `reach`m 안에서 벽이 가장 가까운 건물. `lowest`m보다 낮은 부속은 보지 않는다. */
    const holderOf = (point, reach, lowest = 6) => {
      const inside = buildingAt(...point);
      if (inside && inside.heightM >= lowest && !shapes.absent.has(inside.id)) return inside;
      let best, near = reach;
      for (const item of data.structures.buildings) if (item.heightM >= lowest && item.ring?.length && !shapes.absent.has(item.id) && Math.hypot(item.point[0] - point[0], item.point[1] - point[1]) < reach + 120) for (let i = 1; i < item.ring.length; i++) {
        const d = segmentDistance(point, [item.ring[i - 1], item.ring[i]]);
        if (d < near) { near = d; best = item; }
      }
      return best;
    };
    /** 건물의 벽. 방향이 8° 안에서 이어지는 변은 한 벽으로 묶고, 바깥쪽 법선과 가장 가까운 큰 길을 바라보는 정도(score)를 준다. 왼쪽 끝 left와 오른쪽 끝 right는 밖에서 본 방향이고, 목록은 밖에서 보아 왼쪽에서 오른쪽으로 돈다. */
    const wallsOf = item => {
      const loop = (spin(item.ring) > 0 ? item.ring.toReversed() : item.ring).slice(0, -1), side = k => { const [ax, az] = loop.at(k - 1), [bx, bz] = loop[k % loop.length]; return { length: Math.hypot(bx - ax, bz - az), turn: Math.atan2(bz - az, bx - ax) }; };
      // 긴 변 둘이 꺾여 만나는 모서리에서 시작한다. 벽 가운데서 시작하면 한 벽이 둘로 나뉜다.
      const start = Math.max(0, loop.findIndex((_, k) => { const p = side(k), q = side((k + 1) % loop.length || loop.length); return p.length > 1.2 && q.length > 1.2 && Math.abs(Math.atan2(Math.sin(q.turn - p.turn), Math.cos(q.turn - p.turn))) > .14; }));
      const ring = [...loop.slice(start), ...loop.slice(0, start), loop[start]], runs = [];
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1], b = ring[i], turn = Math.atan2(b[1] - a[1], b[0] - a[0]), last = runs.at(-1);
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .05) continue;
        if (last && Math.abs(Math.atan2(Math.sin(turn - last.turn), Math.cos(turn - last.turn))) < .14) last.b = b; else runs.push({ a, b, turn });
      }
      // 폭 1.2m가 안 되는 턱을 사이에 두고 같은 쪽을 보는 두 변은 한 벽이다.
      for (let i = 1; i < runs.length - 1;) {
        const [p, q, r] = [runs[i - 1], runs[i], runs[i + 1]];
        if (Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) < 1.2 && Math.abs(Math.atan2(Math.sin(r.turn - p.turn), Math.cos(r.turn - p.turn))) < .14) runs.splice(i - 1, 3, { a: p.a, b: r.b, turn: Math.atan2(r.b[1] - p.a[1], r.b[0] - p.a[0]) }); else i++;
      }
      return runs.map(({ a, b }, order) => ({ order, ...wallAt(item, a, b) }));
    };
    const wallAt = (item, left, right) => {
      const length = Math.hypot(right[0] - left[0], right[1] - left[1]) || 1, mid = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2], n = [-(right[1] - left[1]) / length, (right[0] - left[0]) / length];
      const road = nearestRoad(mid, roads.length ? roads : streets), away = road && (Math.hypot(road.at[0] - mid[0], road.at[1] - mid[1]) || 1);
      let open = 1;
      while (open < rule.openReach) { const hit = builtAt(mid[0] + n[0] * open, mid[1] + n[1] * open); if (hit && hit.id !== item.id && hit.heightM > 5 && !overRoad.has(hit.id)) break; open++; }
      return { left, right, length, mid, n, open: open - 1, road: away ?? Infinity, score: road ? ((road.at[0] - mid[0]) * n[0] + (road.at[1] - mid[1]) * n[1]) / away : 0 };
    };
    // 벽마다 앞에서 본 삼각형. 건물 하나를 다 볼 때까지만 둔다.
    let seenItem, views;
    const viewsOf = (item, { mid, n }) => {
      if (seenItem !== item) { seenItem = item; views = new Map(); }
      const key = [...mid, ...n].map(v => v.toFixed(3)).join();
      if (!views.has(key)) { const shape = shapes.shapeOf(item); views.set(key, shape && { body: wallView(shape.body, mid, n), signs: wallView(shape.signs, mid, n) }); }
      return views.get(key);
    };
    /** 벽 앞 네모 [u0, u1, y0, y1]에 판을 걸 수 있으면 가장 앞으로 나온 면까지의 거리. */
    const frontOf = (view, [u0, u1, y0, y1], deep = rule.wallDeep) => {
      let front = -Infinity;
      for (const [back, most] of insideOf(view.body, [u0, u1, y0, y1])) {
        if (most > 2.5) { if (back < rule.wallFree) return; } else if (most > front) front = most;
      }
      if (front < -1) return;
      const c = rule.signClear;
      for (const [back, most] of insideOf(view.signs, [u0 - c, u1 + c, y0 - c, y1 + c])) if (most > front - 2 && back < 4) return;
      let missing = 0;
      for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) if (frontAt(view.body, u0 + (u1 - u0) * (i + .5) / 9, y0 + (y1 - y0) * (j + .5) / 5, 2.5) < front - deep) missing++;
      return missing <= 4 ? front : undefined;
    };
    /** 판 아랫변 높이 후보: 정한 높이부터 1m씩 위아래로. */
    const heights = (item, tall) => {
      const top = item.heightM - .5 - tall, first = Math.min([rule.bigBottom, rule.wallBottom, 1].find(low => low + tall <= item.heightM - 1) ?? 1, Math.max(top, .5));
      return Array.from({ length: 2 * rule.wallShift + 1 }, (_, k) => first + (k % 2 ? 1 : -1) * Math.ceil(k / 2)).filter(low => low === first || (low >= 1 && low <= top));
    };
    /** 벽에서 판이 붙을 자리: 앞면까지 거리, 아랫변 높이, 벽 가운데에서 오른쪽으로 비킨 거리. */
    const spotOn = (item, wall, [w, h]) => {
      const view = viewsOf(item, wall), spare = Math.max(0, wall.length - w - .4) / 2;
      if (view) for (const low of heights(item, h)) for (const slide of spare > 1 ? [0, spare / 2, -spare / 2, spare, -spare] : [0]) {
        const front = frontOf(view, [slide - w / 2, slide + w / 2, item.baseY + low, item.baseY + low + h]);
        if (front !== undefined) return { front, low, slide };
      }
    };
    const viewOf = wall => [wall.mid[0] + wall.n[0] * Math.max(3, wall.open), wall.mid[1] + wall.n[1] * Math.max(3, wall.open)];
    const usedWalls = new Map();
    const freeWalls = item => wallsOf(item).filter(wall => !(usedWalls.get(item.id) ?? []).some(used => Math.hypot(used.mid[0] - wall.mid[0], used.mid[1] - wall.mid[1]) < 1));
    const useWall = (item, wall) => { (usedWalls.get(item.id) ?? usedWalls.set(item.id, []).get(item.id)).push(wall); screensUsed.add(id + item.id); };
    const onWall = ({ mid, n }, slide, out) => [mid[0] + n[1] * slide + n[0] * out, mid[1] - n[0] * slide + n[1] * out];
    /** 벽 전광판: 정한 크기가 벽과 건물 높이 안에 들게 줄이고, 아랫변은 바닥 8m(낮은 건물은 5m, 1m)에서 찾기 시작한다. */
    const hang = (item, wall, [w, h], basis, source, view, apart = 0) => {
      const wide = Math.min(w, wall.length - 1), room = Math.min(1, (item.heightM - 2) / (h * wide / w)), size = [+(wide * room).toFixed(2), +(h * wide / w * room).toFixed(2)];
      if (size[0] < 2 || size[1] < 1) return 0;
      const spot = spotOn(item, wall, size);
      if (!spot) return 0;
      const [x, z] = onWall(wall, spot.slide, spot.front + rule.wallGap);
      if (apart && !spaced(id, [x, z], apart, site => site.kind === 'wall-screen')) return 0;
      useWall(item, wall);
      add(id, 'wall-screen', basis, source, panelAt(x, item.baseY + spot.low + size[1] / 2, z, Math.atan2(wall.n[0], wall.n[1])), size, { building: item.id, view: view ?? viewOf(wall) });
      return size[0];
    };
    /** 정한 폭의 70%가 들어가는 벽을 차례로 보고, 모두 안 되면 작은 크기로, 그래도 안 되면 좁은 벽까지 본다. */
    const hangAny = (item, walls, [w, h], ...rest) => { for (const share of [.7, 0]) for (const by of rule.shrink) for (const wall of walls) { const wide = wall.length - 1 >= w * by * share && hang(item, wall, [w * by, h * by], ...rest); if (wide) return wide; } return 0; };
    /** 모서리나 둥근 벽을 감싸는 전광판. 벽을 이어 폭을 채우고, 조각마다 그림의 제 몫(share)을 왼쪽부터 나눈다. 모든 조각이 벽에서 같은 거리에 서고 꺾인 곳에서는 그 거리만큼 폭을 늘여 틈을 막는다. */
    const wrapAround = (item, [w, h], basis, source, start, bottom) => {
      const walls = wallsOf(item), count = walls.length, at = k => walls[(k % count + count) % count], pieces = [];
      if (start.corner === undefined) {
        // 고른 벽에서 시작해 남은 폭을 길을 더 바라보는 쪽 벽부터 잇는다.
        const middle = Math.min(w, start.length);
        pieces.push({ wall: start, from: (start.length - middle) / 2, to: (start.length + middle) / 2 });
        for (let rest = w - middle, l = start.order - 1, r = start.order + 1; rest > w * .1 && r - l - 1 < count;) {
          const right = at(r).open < 3 ? undefined : at(r), left = at(l).open < 3 ? undefined : at(l), next = !left || (right && right.score >= left.score) ? right : left;
          if (!next) break;
          const part = Math.min(rest, next.length);
          if (next === right) { pieces.push({ wall: next, from: 0, to: part }); r++; if (part < next.length) rest = 0; } else { pieces.unshift({ wall: next, from: next.length - part, to: next.length }); l--; if (part < next.length) rest = 0; }
          rest -= part;
        }
      } else {
        for (let k = start.corner, rest = w / 2; rest > .1; k++) { const part = Math.min(rest, at(k).length); pieces.push({ wall: at(k), from: 0, to: part }); rest -= part; }
        for (let k = start.corner - 1, rest = w / 2; rest > .1; k--) { const part = Math.min(rest, at(k).length); pieces.unshift({ wall: at(k), from: at(k).length - part, to: at(k).length }); rest -= part; }
      }
      // 폭을 늘이는 몫은 꺾인 각의 절반의 탄젠트다. 120°보다 더 꺾인 곳은 120°로 본다.
      const bend = (p, q) => { const [a, b] = [p.wall.n, q.wall.n]; return Math.tan(Math.max(-2.1, Math.min(2.1, Math.atan2(a[1] * b[0] - a[0] * b[1], a[0] * b[0] + a[1] * b[1]))) / 2); };
      for (const by of rule.shrink) for (const low of bottom === undefined ? heights(item, h * by) : [bottom]) {
        const tall = h * by, y0 = item.baseY + low;
        if (y0 + tall > item.baseY + item.heightM + .5) continue;
        let front = -Infinity, least = Infinity;
        for (const { wall, from, to } of pieces) {
          const view = viewsOf(item, wall), here = view && frontOf(view, [from - wall.length / 2, to - wall.length / 2, y0, y0 + tall]);
          if (here === undefined) { front = undefined; break; }
          front = Math.max(front, here); least = Math.min(least, here);
        }
        // 한 조각만 튀어나온 것에 걸려 나머지 조각이 벽에서 떨어지면 쓰지 않는다.
        if (front === undefined || front - least > rule.wallDeep) continue;
        const out = front + rule.wallGap, placed = [];
        for (const [k, { wall, from, to }] of pieces.entries()) {
          const a = k ? out * bend(pieces[k - 1], pieces[k]) : 0, b = k + 1 < pieces.length ? out * bend(pieces[k], pieces[k + 1]) : 0, wide = to - from + a + b;
          if (wide < .2) continue;
          const [x, z] = onWall(wall, (from + to - wall.length + b - a) / 2, out);
          useWall(item, wall);
          add(id, 'wall-screen', basis, source, panelAt(x, y0 + tall / 2, z, Math.atan2(wall.n[0], wall.n[1])), [+wide.toFixed(2), +tall.toFixed(2)], { building: item.id, view: viewOf(wall) });
          placed.push(sites.at(-1));
        }
        const whole = placed.reduce((sum, site) => sum + site.size[0], 0);
        let done = 0;
        if (placed.length > 1) for (const site of placed) site.share = [done / whole, (done += site.size[0]) / whole];
        return whole;
      }
      return 0;
    };
    /** 옥상 판의 자리. 다리 끝 여섯 곳의 실제 지붕 높이를 재어 가장 낮은 곳에 맞춘다. 지붕이 고르지 않거나 판 자리에 옥상 시설이 있으면 안쪽과 옆으로 옮긴다. */
    const seatOn = (item, wall, [w, h], kind, level = rule.roofLevel) => {
      const shape = shapes.shapeOf(item), spare = Math.max(0, wall.length - w - 1) / 2, goods = goodsAround(item, data.structures.buildings, shapes, goodsSpare);
      if (shape) for (const back of [...rule.roofBack, -rule.roofRim]) for (const slide of spare > 1 ? [0, spare / 2, -spare / 2, spare, -spare] : [0]) {
        const [x, z] = onWall(wall, slide, -back), feet = roofFeet(w).map(([u, d]) => roofAt(shape, x + wall.n[1] * u + wall.n[0] * d, z - wall.n[0] * u + wall.n[1] * d));
        const low = Math.min(...feet);
        if (!(low > item.baseY + 3) || Math.max(...feet) - low > level) continue;
        const bottom = low + liftOf(kind, h), view = viewsOf(item, wall);
        let clear = true;
        for (const [behind, most] of insideOf(view.body, [slide - w / 2, slide + w / 2, bottom, bottom + h])) if (most > (back < 0 ? rule.roofRim - .02 : -back - 1.2) && behind < 4) { clear = false; break; }
        // 다리와 빗대는 판 뒤 3m까지 뻗는다. 계단실이나 물탱크를 뚫는 자리는 쓰지 않는다.
        if (clear && !goodsHit({ kind, size: [w, h], ...panelAt(x, bottom + h / 2, z, Math.atan2(wall.n[0], wall.n[1])) }, goods)) return { x, z, y: bottom + h / 2 };
      }
    };
    const crown = (item, wall, [w, h], kind, basis, source) => {
      for (const level of [rule.roofLevel, rule.roofSlope]) for (const by of rule.shrink) {
        const fit = Math.min(1, (wall.length - 1) / w) * by, size = [+(w * fit).toFixed(2), +(h * fit).toFixed(2)];
        if (size[0] < 1.5 || size[1] < .6) break;
        const seat = seatOn(item, wall, size, kind, level);
        if (!seat) continue;
        useWall(item, wall);
        add(id, kind, basis, source, panelAt(seat.x, seat.y, seat.z, Math.atan2(wall.n[0], wall.n[1])), size, { building: item.id, view: viewOf(wall) });
        return size[0];
      }
      return 0;
    };
    // 길을 바라보고, 걸 판만큼 넓고, 앞이 트인 벽부터.
    const best = (walls, wide = 20) => { const value = wall => wall.score * Math.min(wall.length, wide + 1) * Math.min(1, wall.open / 12) / (1 + Math.min(wall.road, 100) / 50); return walls.sort((a, b) => value(b) - value(a)); };

    if (pass === '자료') {
    // 1) 확인된 전광판과 이름난 장소의 추론 자리.
    for (const screen of screensIn.get(id) ?? []) {
      const point = localOf(entry.center, screen.point), wide = screen.size ?? rule.screen;
      if (screen.type === 'pole') {
        const road = nearestRoad(point, streets), facing = road ? Math.atan2(road.at[0] - point[0], road.at[1] - point[1]) : 0, kind = wide[1] > wide[0] ? 'column' : 'pole-screen';
        const [x, z] = standAt(kind, wide, around(...point, facing)) ?? [];
        if (x === undefined) { unplaced.push(screen.id); continue; }
        add(id, kind, screen.basis, screen.id, panelAt(x, ground(x, z) + liftOf(kind, wide[1]) + wide[1] / 2, z, facing), wide, { view: [x + Math.sin(facing) * 6, z + Math.cos(facing) * 6] });
        continue;
      }
      const open = item => item ? best(freeWalls(item).filter(wall => wall.length >= 3.5 && wall.open >= 5), wide[0]) : [];
      let item = holderOf(point, rule.snap, 8), walls = open(item);
      if (item && shapes.barred(item)) { drop('광고를 걸지 않는 건물의 전광판'); continue; }
      if (!walls.length) { item = holderOf(point, rule.snapFar, 12); walls = open(item); }
      if (item && shapes.barred(item)) { drop('광고를 걸지 않는 건물의 전광판'); continue; }
      if (!walls.length) { unplaced.push(screen.id); continue; }
      let hung = 0;
      if (screen.model) {
        // 지도 모형이 같은 전광판의 화면을 이미 그린 건물: 그 화면을 그대로 덮는다.
        const angle = screen.model.bearing * Math.PI / 180, ends = wallsOf(item), reach = ends.map(({ left: [x, z] }) => x * Math.sin(angle) - z * Math.cos(angle));
        hung = wrapAround(item, screen.model.size, screen.basis, screen.id, { corner: reach.indexOf(Math.max(...reach)) }, screen.model.bottom);
      } else if (screen.wrap) for (const wall of walls) if ((hung = wrapAround(item, wide, screen.basis, screen.id, wall))) break;
      if (!hung) hung = hangAny(item, walls, wide, screen.basis, screen.id);
      if (!hung) unplaced.push(screen.id);
    }
    // 1a) 구청 허가 옥상간판(인쇄 간판), 기금조성 광고판, 서초 LED 전자게시대.
    for (const permit of permitsIn.get(id) ?? []) {
      const point = localOf(entry.center, permit.point);
      if (permit.type === '옥상간판') {
        const item = holderOf(point, rule.snap) ?? holderOf(point, rule.snapFar, 4);
        if (!item) { unplaced.push(permit.id); continue; }
        if (shapes.barred(item)) { drop('광고를 걸지 않는 건물의 옥상간판'); continue; }
        const listed = permit.faces.filter(([w, h]) => w > 1 && h > .5), faces = (listed.length ? listed : [rule.board2]).sort((a, b) => b[0] * b[1] - a[0] * a[1]).slice(0, rule.faces);
        const walls = best(freeWalls(item).filter(wall => wall.length >= 3)), taken = [];
        for (const face of faces) {
          for (const wall of walls) if (!taken.some(used => used.n[0] * wall.n[0] + used.n[1] * wall.n[1] > .5) && crown(item, wall, face, 'roof-board', 'permit', permit.id)) { taken.push(wall); break; }
        }
        if (!taken.length) unplaced.push(permit.id);
        continue;
      }
      const fund = permit.type === '기금조성 광고판', road = nearestRoad(point), size = fund ? rule.fund : rule.notice, kind = fund && !permit.digital ? 'pole-board' : 'pole-screen';
      if (!road) { unplaced.push(permit.id); continue; }
      // 필지 가운데가 길에서 멀거나 길 위면 큰 길 중심선에서 26m 떨어진 자리로 옮긴다(기금조성). 판은 길을 따라 60m 앞을 비스듬히 본다.
      const [[ax, az], [bx, bz]] = road.segment, l = Math.hypot(bx - ax, bz - az) || 1;
      let side = [(point[0] - road.at[0]) / (road.away || 1), (point[1] - road.at[1]) / (road.away || 1)], spot = point;
      if (road.away < 1) side = [-(bz - az) / l, (bx - ax) / l];
      if (fund && (road.away > 40 || road.away < 18 || buildingAt(...point) || onStreet(...point))) spot = [road.at[0] + side[0] * 26, road.at[1] + side[1] * 26];
      if (!fund) for (let d = 0; d < 20 && onStreet(...spot); d++) spot = [road.at[0] + side[0] * (road.away + d), road.at[1] + side[1] * (road.away + d)];
      const facingFrom = ([x, z]) => { const ahead = fund ? [road.at[0] + (bx - ax) / l * 60, road.at[1] + (bz - az) / l * 60] : road.at; return Math.atan2(ahead[0] - x, ahead[1] - z); };
      // 기금조성 광고판은 길을 따라 앞뒤로 6m씩 옮기고, 자리마다 가장 가까운 길에서 26·22·30·36·42·50m 떨어져 본다. 방향은 옮긴 자리의 길을 따른다.
      const along = [(bx - ax) / l, (bz - az) / l], spots = fund ? [[...spot, facingFrom(spot)]] : around(...spot, facingFrom(spot));
      if (fund) for (let d = 0; d <= rule.fundShift; d += 6) for (const way of d ? [d, -d] : [0]) for (const out of [26, 22, 30, 36, 42, 50]) {
        const there = nearestRoad([road.at[0] + along[0] * way, road.at[1] + along[1] * way]), [[px, pz], [qx, qz]] = there.segment, m = Math.hypot(qx - px, qz - pz) || 1, sign = Math.sign((qx - px) * along[0] + (qz - pz) * along[1]) || 1, go = [(qx - px) / m * sign, (qz - pz) / m * sign];
        const beside = Math.sign(-go[1] * side[0] + go[0] * side[1]) || 1, x = there.at[0] - go[1] * beside * out, z = there.at[1] + go[0] * beside * out;
        spots.push([x, z, Math.atan2(there.at[0] + go[0] * 60 - x, there.at[1] + go[1] * 60 - z)]);
      }
      const found = standAt(kind, size, spots);
      if (!found) { unplaced.push(permit.id); continue; }
      const facing = found[2];
      spot = [found[0], found[1]];
      add(id, kind, fund ? 'fund' : 'listed', permit.id, panelAt(spot[0], ground(...spot) + liftOf(kind, size[1]) + size[1] / 2, spot[1], facing), size, { view: [spot[0] + Math.sin(facing) * 25, spot[1] + Math.cos(facing) * 25] });
    }
    // 1b) 백화점마다 대형 전광판 하나. 그 백화점 건물에 확인된 전광판이 있으면 그것으로 채운다.
    for (const store of storesIn.get(id) ?? []) {
      const point = localOf(entry.center, store.point), item = holderOf(point, 60, 12), [e, n] = plane(id, ...point);
      if (store.screen && sites.some(site => site.basis === 'listed' && site.kind === 'wall-screen' && Math.hypot(site.plane[0] - e, site.plane[1] - n) < 130)) { drop('백화점에 확인된 전광판이 있음'); continue; }
      if (!item) { unplaced.push(store.id); continue; }
      if (shapes.barred(item)) { drop('광고를 걸지 않는 건물의 백화점 전광판'); continue; }
      if (sites.some(site => site.tile === id && site.building === item.id && site.kind.endsWith('screen'))) { drop('백화점에 확인된 전광판이 있음'); continue; }
      // 길을 바로 보는 긴 벽이 없는 백화점은 앞이 트인 벽이면 된다.
      const wide = freeWalls(item).filter(wall => wall.length >= 8), facing = wide.filter(wall => wall.score > .3), walls = best(facing.length ? facing : wide.filter(wall => wall.open >= 5));
      const apart = walls.filter(wall => spaced(id, wall.mid, rule.storeClear, site => site.kind === 'wall-screen')), order = [...apart, ...walls.filter(wall => !apart.includes(wall))];
      const wideOn = wall => Math.max(rule.storeWidth[0], Math.min(rule.storeWidth[1], wall.length * rule.storeShare));
      if (!rule.shrink.some(by => order.some(wall => hang(item, wall, [wideOn(wall) * by, wideOn(wall) * by * 9 / 16], 'store', store.id)))) unplaced.push(store.id);
    }

    // 1c) OpenStreetMap 광고물. 방향 태그가 없으면 가장 가까운 큰 길을 본다.
    for (const feature of osm.features) {
      const [x, z] = localOf(entry.center, [feature.lon, feature.lat]);
      if (Math.abs(x) >= half || Math.abs(z) >= half) continue;
      const nearest = roads.map(segment => [segmentDistance([x, z], segment), segment]).sort((a, b) => a[0] - b[0])[0];
      let facing = 0;
      if (feature.tags.direction && !Number.isNaN(Number(feature.tags.direction))) facing = Math.PI - Number(feature.tags.direction) * Math.PI / 180;
      else if (nearest) {
        const [[ax, az], [bx, bz]] = nearest[1], t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
        facing = Math.atan2(ax + (bx - ax) * t - x, az + (bz - az) * t - z);
      }
      const kind = feature.kind === 'column' || feature.kind === 'poster_box' ? 'column' : feature.kind === 'screen' ? 'pole-screen' : 'pole-board';
      const size = kind === 'column' ? rule.column : rule.board, matrix = panelAt(x, ground(x, z) + lift[kind] + size[1] / 2, z, facing);
      const holder = buildingAt(x, z);
      if (holder && shapes.barred(holder)) { drop('광고를 걸지 않는 건물의 OpenStreetMap 광고물'); continue; }
      if (holder && nearest) {
        // 광고물이 지도 건물 안에 있으면(구조물 자체가 건물로 들어온 경우) 그 건물에서 큰 길을 바로 보는 벽에 전광판을 붙인다.
        // 벽 가운데에서 가장 가까운 길(종류 무관) 점이 보는 자리이고, 그 사이를 다른 건물이 가리면 다음 벽을 본다.
        const closest = ([px, pz]) => {
          const [, [[ax, az], [bx, bz]]] = streets.map(segment => [segmentDistance([px, pz], segment), segment]).sort((a, b) => a[0] - b[0])[0];
          const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
          return [ax + (bx - ax) * t, az + (bz - az) * t];
        };
        // 벽 앞으로 다른 건물에 닿을 때까지(최대 openReach m) 트인 거리. 판 가로는 그 거리의 fitShare배를 넘지 않는다(보는 자리 화면 안에 다 들어온다).
        const openRun = (mid, n) => { let d = 1; while (d < rule.openReach && !buildingAt(mid[0] + n[0] * d, mid[1] + n[1] * d)) d += 1; return d - 1; };
        const faces = wallsOf(holder).map(wall => {
          const { mid, n, length } = wall, road = closest(mid), away = Math.hypot(road[0] - mid[0], road[1] - mid[1]) || 1, open = openRun(mid, n);
          return { ...wall, open, width: Math.min(rule.screen[0], length - 1, rule.fitShare * open), score: ((road[0] - mid[0]) * n[0] + (road[1] - mid[1]) * n[1]) / away };
        }).filter(face => face.length >= 3 && face.width >= 2 && face.score >= rule.wallFacing && holder.heightM >= face.width * 9 / 16 + 1.5).sort((a, b) => b.width - a.width || b.score - a.score);
        if (faces.length) {
          if (screensUsed.has(id + holder.id)) { drop('OpenStreetMap 광고물이 전광판 목록과 같은 건물'); continue; }
          if (!rule.shrink.some(by => faces.some(face => hang(holder, face, [face.width * by, face.width * by * 9 / 16], 'listed', feature.id, onWall(face, 0, Math.max(3, face.open)))))) drop('OpenStreetMap 광고물 건물에 판이 붙을 벽이 없음');
          continue;
        }
        drop('OpenStreetMap 광고물 건물에 길을 보는 벽이 없음');
        continue;
      }
      if (!frontOpen(matrix)) { drop('OpenStreetMap 자리 앞이 막힘'); continue; }
      const [px, pz] = standAt(kind, size, around(x, z, facing)) ?? [];
      if (px === undefined) { drop('OpenStreetMap 자리 둘레에 건물과 차도를 피할 곳이 없음'); continue; }
      add(id, kind, 'listed', feature.id, panelAt(px, ground(px, pz) + lift[kind] + size[1] / 2, pz, facing), size, { view: [px + Math.sin(facing) * 8, pz + Math.cos(facing) * 8] });
    }

    // 1d) 길을 따라 선 실제 미디어폴: 시작·끝을 개수로 고르게 나눈 자리에 양쪽 보도를 번갈아 세운다.
    // 기둥은 길 면 바깥 가장자리에서 poleKerb m 나간 보도에 서고, 차도 쪽 면은 길 가운데를, 광고 두 면은 그로부터 ±120°를 본다.
    for (const line of real.lines) {
      const a = localOf(entry.center, line.from), b = localOf(entry.center, line.to), length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const along = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], across = [-along[1], along[0]];
      const named = data.mobility.roads.filter(road => road.name === line.road && road.widthM), onRoad = areaIndex(named.filter(road => road.ring?.length));
      for (let i = 0; i < line.count; i++) {
        const t = (i + .5) / line.count, side = i % 2 ? -1 : 1;
        let mid = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir = across;
        if (Math.abs(mid[0]) >= half || Math.abs(mid[1]) >= half) continue;
        // 역 좌표를 이은 선의 점을 그 길 중심선에 붙이고, 그 자리 중심선 방향으로 보도 쪽을 정한다.
        const snap = named.flatMap(road => (road.centerlines ?? []).flatMap(c => c.slice(1).map((q, j) => [c[j], q]))).map(segment => [segmentDistance(mid, segment), segment]).sort((p, q) => p[0] - q[0])[0];
        if (snap && snap[0] < 40) {
          const [[ax, az], [bx, bz]] = snap[1], l = Math.hypot(bx - ax, bz - az), u = Math.max(0, Math.min(1, ((mid[0] - ax) * (bx - ax) + (mid[1] - az) * (bz - az)) / (l * l || 1)));
          mid = [ax + (bx - ax) * u, az + (bz - az) * u];
          const d = [(bx - ax) / l, (bz - az) / l];
          dir = d[0] * along[0] + d[1] * along[1] >= 0 ? [-d[1], d[0]] : [d[1], -d[0]];
        }
        // 길 면(양방향 차로를 따로 그린 면 포함)이 끝나는 가장 먼 자리까지 나가, 그 바깥 poleKerb m 보도에 세운다.
        let edge = 0;
        for (let d = 0; d <= rule.poleReach; d += .5) if (onRoad(mid[0] + dir[0] * side * d, mid[1] + dir[1] * side * d)) edge = d;
        // 그 자리나 둘레 poleRoom m(기둥 폭)가 건물(길가 매대 포함)에 걸리면 길을 따라 5m씩 앞뒤로 15m까지 옮긴다. 길 중심선도 덮는 건물 면(역·지하상가 외곽)은 막힘으로 치지 않는다.
        const under = buildingAt(...mid), blocked = (px, pz) => [[0, 0], ...Array.from({ length: 8 }, (_, k) => [Math.sin(k * Math.PI / 4) * rule.poleRoom, Math.cos(k * Math.PI / 4) * rule.poleRoom])].some(([dx, dz]) => { const hit = buildingAt(px + dx, pz + dz); return hit && hit !== under; });
        // 도로대장의 차도 면이나 옆길에도 걸리지 않게 보도 안쪽으로 10m까지 더 들여 보고, 원래 자리에서 가까운 것부터 고른다.
        const first = Math.atan2(-dir[0] * side, -dir[1] * side) + 2 * Math.PI / 3, inner = rule.poleSide / (2 * Math.sqrt(3));
        const spot = [0, 5, -5, 10, -10, 15, -15].flatMap(shift => Array.from({ length: 21 }, (_, k) => [shift, k / 2])).sort((p, q) => Math.hypot(...p) - Math.hypot(...q)).map(([shift, more]) => [mid[0] + dir[0] * side * (edge + rule.poleKerb + more) + along[0] * shift, mid[1] + dir[1] * side * (edge + rule.poleKerb + more) + along[1] * shift]).find(([px, pz]) => !blocked(px, pz) && clearOf('media-pole', rule.pole, [px + Math.sin(first) * inner, pz + Math.cos(first) * inner, first]));
        if (!spot) { drop('미디어폴 자리 둘레에 건물과 차도를 피할 곳이 없음'); continue; }
        const [x, z] = spot;
        const roadFace = Math.atan2(-dir[0] * side, -dir[1] * side), centreOut = rule.poleSide / (2 * Math.sqrt(3));
        const y = ground(x, z) + lift['media-pole'] + rule.pole[1] / 2;
        for (const [k, turn] of [[0, 2 * Math.PI / 3], [1, -2 * Math.PI / 3]]) {
          const facing = roadFace + turn;
          add(id, k ? 'media-pole-face' : 'media-pole', 'listed', `${line.id}/${i + 1}`, panelAt(x + Math.sin(facing) * centreOut, y, z + Math.cos(facing) * centreOut, facing), rule.pole,
            { view: [x + Math.sin(facing) * 8, z + Math.cos(facing) * 8] });
        }
      }
    }

    continue;
    }

    // 3) 지도에 있는 광고판: 쉘터 광고 상자 앞뒤 면(bus-stops.js의 `both(1.97, .082, { at: [1.18, -1.58], size: [.98, 1.6] })`).
    // 서울 지도가 정류장을 세울 때와 같은 규칙(true)으로 구한다. 다르면 정류장 없는 자리에 광고 면만 뜬다.
    for (const stop of stopSites(data, true).filter(stop => stop.roofed)) {
      const place = seat(stop, roadAt, { across: 1.2 });
      for (const [offset, turn] of [[2.056, Math.PI / 2], [1.884, -Math.PI / 2]]) {
        const matrix = place.clone().multiply(new THREE.Matrix4().makeTranslation(offset, 1.18, -1.58).multiply(new THREE.Matrix4().makeRotationY(turn))), e = matrix.elements;
        const pose = { at: [e[12], e[13], e[14]], facing: Math.atan2(e[8], e[10]), slope: e[1] / Math.hypot(e[0], e[2]) };
        if (!frontOpen(pose)) { drop('쉘터 광고 면 앞이 건물'); continue; }
        add(id, 'shelter', 'map', 'map/stop', pose, [.98, 1.6], { view: [e[12] + e[8] * 5, e[14] + e[10] * 5] });
      }
    }

    // 4a) 교차로를 바라보는 외벽 전광판: 신호등 기둥을 35m로 묶은 무리의 가운데를 보는 벽, 교차로마다 둘까지.
    const lights = data.street.signals.filter(signal => !signal.role).map(signal => signal.point), crossings = [];
    for (const point of lights) {
      const cluster = crossings.find(c => Math.hypot(c.sum[0] / c.count - point[0], c.sum[1] / c.count - point[1]) < rule.crossing);
      if (cluster) { cluster.sum[0] += point[0]; cluster.sum[1] += point[1]; cluster.count++; }
      else crossings.push({ sum: [...point], count: 1 });
    }
    // 큰 길 두 개(이름이 다른 큰 길 중심선)가 만나는 점도 교차로다. 넓은 사거리는 신호등이 35m 넘게 흩어져 묶이지 않는다.
    // 이런 교차로는 신호등 무리를 대신하고, 벽까지 거리 상한을 bigReach m로 넓힌다.
    const named = data.mobility.roads.filter(road => major.has(road.role) && road.name).flatMap(road => (road.centerlines ?? []).flatMap(line => line.slice(1).map((b, i) => ({ name: road.name, a: line[i], b }))));
    for (let i = 0; i < named.length; i++) for (let j = i + 1; j < named.length; j++) {
      const p = named[i], q = named[j];
      if (p.name === q.name) continue;
      const [[x1, z1], [x2, z2], [x3, z3], [x4, z4]] = [p.a, p.b, q.a, q.b], d = (x2 - x1) * (z4 - z3) - (z2 - z1) * (x4 - x3);
      if (!d) continue;
      const t = ((x3 - x1) * (z4 - z3) - (z3 - z1) * (x4 - x3)) / d, u = ((x3 - x1) * (z2 - z1) - (z3 - z1) * (x2 - x1)) / d;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const point = [x1 + (x2 - x1) * t, z1 + (z2 - z1) * t];
      for (const near of crossings.filter(c => Math.hypot(c.sum[0] / c.count - point[0], c.sum[1] / c.count - point[1]) < rule.bigCrossing)) near.count = 0;
      if (!crossings.some(c => c.big && Math.hypot(c.sum[0] - point[0], c.sum[1] - point[1]) < rule.bigCrossing)) crossings.push({ sum: point, count: 1, big: true });
    }
    for (const crossing of crossings) {
      const centre = crossing.big ? crossing.sum : [crossing.sum[0] / crossing.count, crossing.sum[1] / crossing.count];
      if (!crossing.big && crossing.count < 2) continue;
      const reach = crossing.big ? rule.bigReach : rule.wallReach[1];
      const walls = [];
      for (const item of data.structures.buildings) {
        if (item.heightM < rule.wallHeight || !rule.uses.includes(item.use) || !item.ring?.length || overRoad.has(item.id) || landmarkBuildings.has(item.id) || shapes.absent.has(item.id) || shapes.barred(item) || Math.abs(item.point[0] - centre[0]) > 200 || Math.abs(item.point[1] - centre[1]) > 200) continue;
        const turn = Math.sign(spin(item.ring));
        for (let i = 1; i < item.ring.length; i++) {
          const [a, b] = [item.ring[i - 1], item.ring[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (length < rule.wallLength) continue;
          const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = [(b[1] - a[1]) / length * turn, -(b[0] - a[0]) / length * turn];
          const away = Math.hypot(centre[0] - mid[0], centre[1] - mid[1]), facing = ((centre[0] - mid[0]) * n[0] + (centre[1] - mid[1]) * n[1]) / (away || 1);
          if (away < rule.wallReach[0] || away > reach || facing < rule.wallFacing) continue;
          walls.push({ item, mid, n, length, score: facing * Math.min(length, 20) / away });
        }
      }
      let placed = 0;
      for (const wall of walls.sort((a, b) => b.score - a.score)) {
        if (placed >= rule.wallsPerCrossing || screensUsed.has(id + wall.item.id) || !spaced(id, wall.mid, rule.wallSpacing, site => site.kind === 'wall-screen')) continue;
        const width = Math.min(rule.screen[0], wall.length - 2, rule.fitShare * Math.hypot(centre[0] - wall.mid[0], centre[1] - wall.mid[1])), bottom = wall.item.baseY + rule.wallBottom;
        if (bottom + width * 9 / 16 > wall.item.baseY + wall.item.heightM - 1) continue;
        if (!sightClear(centre, wall.mid, bottom, wall.item.id)) { drop('교차로에서 벽이 가려짐'); continue; }
        if (!hang(wall.item, wall, [width, width * 9 / 16], 'rule', 'rule/crossing', centre, rule.wallSpacing)) { drop('간판이나 튀어나온 것을 피해 판이 붙을 자리가 없는 벽'); continue; }
        placed++;
      }
    }

    // 4b) 큰 길을 바라보는 옥상 전광판: 높이 20m 이상·바닥 300㎡ 이상, 큰 길 중심선에서 40m 안. 타일마다 높은 건물부터 넷까지.
    const roofs = data.structures.buildings.filter(item => item.heightM >= rule.roofHeight && rule.uses.includes(item.use) && item.ring?.length && area(item.ring) >= rule.roofArea && !landmarkBuildings.has(item.id) && !shapes.absent.has(item.id) && !shapes.barred(item))
      .map(item => ({ item, road: roads.map(segment => [segmentDistance(item.point, segment), segment]).sort((a, b) => a[0] - b[0])[0] }))
      .filter(({ road }) => road && road[0] < rule.roofRoad).sort((a, b) => b.item.heightM - a.item.heightM);
    let roofCount = 0;
    for (const { item, road: [, [[ax, az], [bx, bz]]] } of roofs) {
      if (roofCount >= rule.roofsPerTile || screensUsed.has(id + item.id) || !spaced(id, item.point, rule.roofSpacing, site => site.kind === 'roof-screen' || site.kind === 'roof-board')) continue;
      // 판은 지붕 가운데가 아니라 길 쪽 지붕 끝(그 벽에서 1m 안쪽)에 세운다. 가운데에 세우면 아래에서 볼 때 지붕 끝이 판 아랫부분을 가린다.
      const [px, pz] = item.point, t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
      const road = [ax + (bx - ax) * t, az + (bz - az) * t];
      const turn = Math.sign(spin(item.ring));
      const edge = item.ring.slice(1).map((b, k) => {
        const a = item.ring[k], length = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = [(b[1] - a[1]) / (length || 1) * turn, -(b[0] - a[0]) / (length || 1) * turn];
        const away = Math.hypot(road[0] - mid[0], road[1] - mid[1]) || 1;
        return { length, mid, n, score: ((road[0] - mid[0]) * n[0] + (road[1] - mid[1]) * n[1]) / away };
      }).filter(face => face.length >= rule.roofEdge).sort((p, q) => q.score - p.score)[0];
      if (!edge || edge.score < rule.wallFacing) { drop('옥상에 길을 보는 지붕 끝이 없음'); continue; }
      const width = Math.min(rule.screen[0], edge.length - 1), size = [+width.toFixed(2), +(width * 9 / 16).toFixed(2)];
      const seat = seatOn(item, edge, size, 'roof-screen');
      if (!seat) { drop('옥상에 전광판 다리가 설 고른 자리가 없음'); continue; }
      const { x, y, z } = seat, facing = Math.atan2(edge.n[0], edge.n[1]);
      // 길에서 셀 수 있는가: 눈높이에서 판 가운데를 roofLook°로 올려다보는 자리부터 판까지 곧은 거리 roofCounted m 안에서 셀 자리를 찾는다.
      // 볼 자리: 판 앞으로 30°로 올려다보는 거리에서 시작해 5m씩, 판 가운데까지 곧은 거리 70m까지 물러나며, 길 면 위이고 3m 안에 건물이 없고 시선이 트인 첫 자리.
      const rise = y - ground(x, z) - 1.7, nearest = rise / Math.tan(rule.roofLook * Math.PI / 180);
      if (Math.hypot(nearest, rise) > rule.roofCounted) { drop('옥상이 높아 길에서 셀 수 없음'); continue; }
      const bottom = y - size[1] / 2, open = ([vx, vz]) => onStreet(vx, vz) && !builtAt(vx, vz) && Array.from({ length: 8 }, (_, k) => k * Math.PI / 4).every(a => !builtAt(vx + Math.sin(a) * 3, vz + Math.cos(a) * 3));
      const seen = (view, away) => {
        const eyeY = ground(...view) + 1.7;
        for (let d = rule.sightStep; d < away - 1; d += rule.sightStep) {
          const hit = builtAt(view[0] + (x - view[0]) * d / away, view[1] + (z - view[1]) * d / away);
          if (hit && hit.id !== item.id && !overRoad.has(hit.id) && hit.baseY + hit.heightM > eyeY + (bottom - eyeY) * d / away) return false;
        }
        return true;
      };
      let view;
      for (let away = nearest; Math.hypot(away, rise) <= rule.roofCounted && !view; away += 5) {
        const spot = [x + Math.sin(facing) * away, z + Math.cos(facing) * away];
        if (open(spot) && seen(spot, away)) view = spot;
      }
      if (!view) { drop('옥상 전광판을 볼 자리가 막힘'); continue; }
      screensUsed.add(id + item.id);
      roofCount++;
      add(id, 'roof-screen', 'rule', 'rule/roof', panelAt(x, y, z, facing), size, { building: item.id, view });
    }

    // 4c) 빈 평지붕 바닥의 현수막: 큰 길가의 낮은 건물에서 옥상 물건(옥상 물건 배치 함수가 놓는 자리)과 겹치지 않는 네모를 찾는다.
    const clearance = { tower: 4.2, stair: 2.6, cistern: 1.4, unit: .7, condenser: .7, fan: .4 };
    const plains = data.structures.buildings.filter(item => (rule.uses.includes(item.use) || rule.floorUses.includes(item.use)) && item.heightM >= rule.floorHeight[0] && item.heightM <= rule.floorHeight[1] && item.ring?.length && !item.holes?.length && area(item.ring) >= rule.floorArea && !screensUsed.has(id + item.id) && !landmarkBuildings.has(item.id) && !overRoad.has(item.id) && !shapes.absent.has(item.id) && !shapes.barred(item) && !tiledOver(item) && !isTower(item))
      .map(item => ({ item, road: nearestRoad(item.point) })).filter(({ road }) => road && road.away < rule.floorRoad).sort((a, b) => area(b.item.ring) - area(a.item.ring));
    let floors = 0;
    for (const { item, road } of plains) {
      if (floors >= rule.floorsPerTile) break;
      if (!spaced(id, item.point, rule.floorSpacing, site => site.kind === 'roof-floor')) continue;
      const wall = wallsOf(item).sort((a, b) => b.length - a.length)[0], along = [wall.n[1], -wall.n[0]], lists = rooftopLists(item) ?? {}, blocked = [];
      for (const kind in lists) if (clearance[kind]) for (let i = 0; i < lists[kind].length; i += 7) blocked.push([lists[kind][i], lists[kind][i + 2], clearance[kind] * Math.max(1, lists[kind][i + 4]) + rule.floorClear]);
      // 판 아래쪽이 큰 길을 본다. 길 쪽 위에서 내려다본 화면에서 글이 바로 선다.
      const toRoad = Math.sign((road.at[0] - item.point[0]) * wall.n[0] + (road.at[1] - item.point[1]) * wall.n[1]) || 1, face = wall.n.map(v => v * toRoad);
      // 위에서 본 지붕: 판 가로, 판 세로, 높이.
      const over = topView(shapes.shapeOf(item).body, item.point, along, face), shape = shapes.shapeOf(item), goods = goodsAround(item, data.structures.buildings, shapes, goodsSpare);
      let found;
      for (const [w, h] of rule.floor) {
        for (let v = -24; v <= 24 && !found; v += 2) for (let u = -30; u <= 30 && !found; u += 2) {
          const cx = item.point[0] + along[0] * u + face[0] * v, cz = item.point[1] + along[1] * u + face[1] * v, a = w / 2 + rule.floorEdge, b = h / 2 + rule.floorEdge;
          if (![-1, -.5, 0, .5, 1].every(i => [-1, 0, 1].every(j => containsAt(item, [cx + along[0] * a * i + face[0] * b * j, cz + along[1] * a * i + face[1] * b * j])))) continue;
          if (blocked.some(([x, z, r]) => { const du = Math.max(0, Math.abs((x - cx) * along[0] + (z - cz) * along[1]) - w / 2), dv = Math.max(0, Math.abs((x - cx) * face[0] + (z - cz) * face[1]) - h / 2); return Math.hypot(du, dv) < r; })) continue;
          if (Math.max(Math.abs(cx), Math.abs(cz)) > half + 14) continue;
          let top = -Infinity;
          for (const [, high] of insideOf(over, [u - w / 2 - .15, u + w / 2 + .15, v - h / 2 - .15, v + h / 2 + .15])) if (high > top) top = high;
          if ([-.5, -.25, 0, .25, .5].some(i => [-.5, -.17, .17, .5].some(j => roofAt(shape, cx + along[0] * w * i + face[0] * h * j, cz + along[1] * w * i + face[1] * h * j) < top - .1))) continue;
          if (goodsHit({ kind: 'roof-floor', size: [w, h], ...panelAt(cx, top + .16, cz, Math.atan2(...face)) }, goods)) continue;
          found = { at: [cx, cz], size: [w, h], top };
        }
        if (found) break;
      }
      if (!found) { drop('옥상 바닥에 빈 네모가 없음'); continue; }
      floors++;
      screensUsed.add(id + item.id);
      add(id, 'roof-floor', 'rule', 'rule/floor', panelAt(found.at[0], found.top + .16, found.at[1], Math.atan2(...face)), found.size, { building: item.id, view: [found.at[0] + face[0] * 12, found.at[1] + face[1] * 12] });
    }

    // 5) 큰 천과 돌출 전광판, 애드벌룬.
    const stores = (storesIn.get(id) ?? []).map(store => holderOf(localOf(entry.center, store.point), 60, 12)).filter(item => item && !shapes.barred(item));
    clothSites({ id, data, shapes, rule, half, add, drop, spaced, buildingAt, builtAt, nearestRoad, wallAt, viewsOf, frontOf, screensUsed, stores, sites, terrainAt, inZone: (x, z) => designated(plane(id, x, z)), skip: new Set([...landmarkBuildings, ...overRoad]) });
  }
}
const counts = {}, byBasis = {};
for (const site of sites) { counts[site.kind] = (counts[site.kind] ?? 0) + 1; byBasis[site.basis] = (byBasis[site.basis] ?? 0) + 1; }
writeFileSync(output, JSON.stringify({ schemaVersion: 2, city: 'seoul', grid: { west, north, size }, osm: osm.source, rule, dropped, unplaced, ...packSites(sites) }) + '\n');
console.log(JSON.stringify({ output, tiles: tiles.length, sites: sites.length, counts, byBasis, dropped, unplaced }, null, 1));
