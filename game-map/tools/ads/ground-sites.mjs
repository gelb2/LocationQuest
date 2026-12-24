// 정본: [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
// 서울 지도 조각(public/cities/seoul/tiles/index.json) 전부에서 지상 광고판 자리를 정해 지도가 읽는 파일로 쓴다.
// 1) 자료에 있는 광고물: 전광판 목록(seoul-real-screens.json), 구청 옥상간판 허가와 기금조성 광고판(seoul-rooftop-permits.json), OpenStreetMap advertising(seoul-osm-ads.json), 미디어폴(seoul-real-ads.json)
// 2) 백화점마다 대형 전광판 하나, 이름난 장소의 추론 자리, 3) 지도에 있는 정류장 쉘터 광고 상자 앞뒤 면
// 4) 규칙 자리: 교차로를 바라보는 외벽 전광판, 큰 길을 바라보는 옥상 전광판, 빈 평지붕 바닥의 현수막.
// node game-map/tools/ads/ground-sites.mjs   → game-map/public/ads/seoul-ground-sites.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { containsPoint as containsAt } from '../../src/mapped/polygon-coverage.js';
import { areaIndex } from '../../src/mapped/area-index.js';
import { groundSampler } from '../../src/mapped/spatial.js';
import { stopSites } from '../../src/mapped/stop-sites.js';
import { seat } from '../../src/world-real/scenery.js';
import { tileGrounds } from '../../src/world-real/tile-grounds.js';
import { lift, liftOf } from '../../src/ads/ground-parts.js';
import { packSites } from '../../src/ads/sites.js';
import { rooftopLists, tiledOver } from '../../src/world-real/building-details.js';
import { isTower } from '../../src/mapped/spatial.js';
import { overRoad as overRoadIn } from '../../src/battle/over-road.js';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../..');
// LQ_ADS_MAP_ROOT: 다른 작업 폴더의 지도 자료(조각)로 미리 돌려 볼 때. LQ_ADS_OUT: 쓸 파일. LQ_ADS_TILES: 쉼표로 적은 조각만.
const mapRoot = process.env.LQ_ADS_MAP_ROOT ?? root;
const tilesBase = join(mapRoot, 'public/cities/seoul/tiles'), output = process.env.LQ_ADS_OUT ?? join(root, 'public/ads/seoul-ground-sites.json');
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
  // 규칙으로 세우는 전광판은 가게·사무실·숙박·문화 건물에만 단다(건축물대장 쓰임). 옥상 바닥 현수막은 주차장·공장·창고도 쓴다.
  uses: ['제1종근린생활시설', '제2종근린생활시설', '근린생활시설', '업무시설', '판매시설', '판매및영업시설', '숙박시설', '문화및집회시설', '운동시설', '방송통신시설', '운수시설', '위락시설'], floorUses: ['자동차관련시설', '공장', '창고시설'],
  // 백화점: 길을 보는 가장 긴 벽의 storeShare배, 가로 storeWidth m까지, 다른 대형 전광판에서 storeClear m 안이면 그 전광판과 같은 교차로를 보지 않는 벽을 쓴다.
  storeShare: .6, storeWidth: [8, 20], storeClear: 60,
  // 옥상 바닥 현수막: 높이·바닥 넓이·큰 길까지 거리·조각마다 수·사이 거리·크기·옥상 물건에서 떨어지는 거리·지붕 끝에서 떨어지는 거리.
  floorHeight: [6, 30], floorArea: 260, floorRoad: 60, floorsPerTile: 3, floorSpacing: 150, floor: [[16, 8], [14, 7], [12, 6], [10, 5], [8, 4]], floorClear: 1.6, floorEdge: 1.2,
});

const read = (id, name, digest) => {
  const file = join(tilesBase, id, `${name}-${digest}.json`);
  return JSON.parse(existsSync(file) ? readFileSync(file, 'utf8') : gunzipSync(readFileSync(file + '.gz')).toString('utf8'));
};
const localOf = ([lon0, lat0], [lon, lat]) => [(lon - lon0) * 111320 * Math.cos(lat0 * Math.PI / 180), (lat0 - lat) * 110574];
const area = ring => Math.abs(ring.reduce((sum, [x, z], i) => { const [nx, nz] = ring[(i + 1) % ring.length]; return sum + x * nz - nx * z; }, 0)) / 2;
const segmentDistance = ([px, pz], [[ax, az], [bx, bz]]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * t - px, az + dz * t - pz);
};
/** 판 하나의 자리: 판 가운데 위치(타일 안 m)와 판의 앞쪽 방향각(앞쪽 = (sin a, 0, cos a)). */
const panelAt = (x, y, z, facing) => ({ at: [x, y, z], facing });

const sites = [], screensUsed = new Set(), dropped = {}, unplaced = [];
const drop = reason => { dropped[reason] = (dropped[reason] ?? 0) + 1; };
// 이미 고른 전광판에서 `reach`m 안이면 새 전광판을 세우지 않는다(타일 경계를 넘어 평면 좌표로 견줌).
const plane = (tile, x, z) => { const [east, south] = tile.split('_').map(Number); return [west + size * east + half + x, north - size * south - half - z]; };
const cell = 160, cells = new Map(), cellKey = (e, n) => Math.floor(e / cell) + ',' + Math.floor(n / cell);
const spaced = (tile, [x, z], reach, test) => {
  const [e, n] = plane(tile, x, z);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const site of cells.get(cellKey(e + i * cell, n + j * cell)) ?? []) if (test(site) && Math.hypot(site.plane[0] - e, site.plane[1] - n) < reach) return false;
  return true;
};
const add = (tile, kind, basis, source, place, size, extra) => {
  const site = { tile, kind, basis, source, ...place, size, ...extra, plane: plane(tile, place.at[0], place.at[2]) }, key = cellKey(...site.plane);
  sites.push(site);
  (cells.get(key) ?? cells.set(key, []).get(key)).push(site);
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
    const layers = {};
    for (const name of tileLayers) layers[name] = read(id, name, entry.layers[name][0].slice(0, 12));
    const data = tileScene(index, id, layers);
    const ground = groundSampler(data.elevation), { roadAt } = tileGrounds(data), buildingAt = areaIndex(data.structures.buildings);
    const onStreet = areaIndex(data.mobility.roads.filter(road => road.ring?.length));
    // 판 앞이 트였는가: 판 가운데와 앞쪽 1m·frontClear/2·frontClear m 지점이 건물 안이 아니다.
    const frontOpen = ({ at: [x, , z], facing }) => {
      const nx = Math.sin(facing), nz = Math.cos(facing);
      return !buildingAt(x, z) && [1, rule.frontClear / 2, rule.frontClear].every(d => !buildingAt(x + nx * d, z + nz * d));
    };
    // 길 중심선 위에 걸친 건물 면(역·지하상가 외곽처럼 차도를 덮는 면)은 시야를 가리지 않는 것으로 본다.
    const overRoad = new Set(data.mobility.roads.filter(road => major.has(road.role)).flatMap(road => (road.centerlines ?? []).flat()).map(([x, z]) => buildingAt(x, z)?.id).filter(Boolean));
    for (const id of overRoadIn(data)) overRoad.add(id); // 전투에서 세우지 않는 길 위 건물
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
      if (inside && inside.heightM >= lowest) return inside;
      let best, near = reach;
      for (const item of data.structures.buildings) if (item.heightM >= lowest && item.ring?.length && Math.hypot(item.point[0] - point[0], item.point[1] - point[1]) < reach + 120) for (let i = 1; i < item.ring.length; i++) {
        const d = segmentDistance(point, [item.ring[i - 1], item.ring[i]]);
        if (d < near) { near = d; best = item; }
      }
      return best;
    };
    /** 건물의 벽. 방향이 8° 안에서 이어지는 변은 한 벽으로 묶고, 바깥쪽 법선과 가장 가까운 큰 길을 바라보는 정도(score)를 준다. */
    const wallsOf = item => {
      const ring = item.ring, runs = [];
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1], b = ring[i], turn = Math.atan2(b[1] - a[1], b[0] - a[0]), last = runs.at(-1);
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .05) continue;
        if (last && Math.abs(Math.atan2(Math.sin(turn - last.turn), Math.cos(turn - last.turn))) < .14) last.b = b; else runs.push({ a, b, turn });
      }
      return runs.map(({ a, b }, order) => {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        let n = [(b[1] - a[1]) / (length || 1), -(b[0] - a[0]) / (length || 1)];
        if (containsAt(item, [mid[0] + n[0] * .5, mid[1] + n[1] * .5])) n = n.map(v => -v);
        const road = nearestRoad(mid, roads.length ? roads : streets), away = road && (Math.hypot(road.at[0] - mid[0], road.at[1] - mid[1]) || 1);
        let open = 1;
        while (open < rule.openReach) { const hit = buildingAt(mid[0] + n[0] * open, mid[1] + n[1] * open); if (hit && hit.id !== item.id && hit.heightM > 5 && !overRoad.has(hit.id)) break; open++; }
        return { order, sides: runs.length, along: Math.sign((b[0] - a[0]) * n[1] - (b[1] - a[1]) * n[0]), length, mid, n, open: open - 1, road: away ?? Infinity, score: road ? ((road.at[0] - mid[0]) * n[0] + (road.at[1] - mid[1]) * n[1]) / away : 0 };
      });
    };
    const viewOf = wall => [wall.mid[0] + wall.n[0] * Math.max(3, wall.open), wall.mid[1] + wall.n[1] * Math.max(3, wall.open)];
    const usedWalls = new Map();
    const freeWalls = item => wallsOf(item).filter(wall => !(usedWalls.get(item.id) ?? []).some(used => Math.hypot(used.mid[0] - wall.mid[0], used.mid[1] - wall.mid[1]) < 1));
    const useWall = (item, wall) => { (usedWalls.get(item.id) ?? usedWalls.set(item.id, []).get(item.id)).push(wall); screensUsed.add(id + item.id); };
    /** 벽 전광판: 정한 크기가 벽과 건물 높이 안에 들게 줄이고, 아랫변은 바닥 8m(낮은 건물은 5m, 1m) 위다. 감싸는 전광판(wrap)은 폭을 벽 길이에서 끊는다. */
    const hang = (item, wall, [w, h], basis, source, wrap) => {
      const wide = Math.min(w, wall.length - (wrap ? .06 : 1)), tall = wrap ? h : h * wide / w, bottom = [rule.bigBottom, rule.wallBottom, 1].find(low => low + tall <= item.heightM - 1) ?? 1, room = Math.min(1, (item.heightM - 1 - bottom) / tall);
      const size = [+(wrap ? wide : wide * room).toFixed(2), +(tall * room).toFixed(2)];
      if (size[0] < (wrap ? 1 : 2) || size[1] < 1) return 0;
      useWall(item, wall);
      add(id, 'wall-screen', basis, source, panelAt(wall.mid[0] + wall.n[0] * .35, item.baseY + bottom + size[1] / 2, wall.mid[1] + wall.n[1] * .35, Math.atan2(wall.n[0], wall.n[1])), size, { building: item.id, view: viewOf(wall) });
      return size[0];
    };
    const crown = (item, wall, [w, h], kind, basis, source) => {
      const fit = Math.min(1, (wall.length - 1) / w), size = [+(w * fit).toFixed(2), +(h * fit).toFixed(2)];
      if (size[0] < 1.5 || size[1] < .6) return 0;
      useWall(item, wall);
      add(id, kind, basis, source, panelAt(wall.mid[0] - wall.n[0], item.baseY + item.heightM + liftOf(kind, size[1]) + size[1] / 2, wall.mid[1] - wall.n[1], Math.atan2(wall.n[0], wall.n[1])), size, { building: item.id, view: viewOf(wall) });
      return size[0];
    };
    // 길을 바라보고, 걸 판만큼 넓고, 앞이 트인 벽부터.
    const best = (walls, wide = 20) => { const value = wall => wall.score * Math.min(wall.length, wide + 1) * Math.min(1, wall.open / 12) / (1 + Math.min(wall.road, 100) / 50); return walls.sort((a, b) => value(b) - value(a)); };

    if (pass === '자료') {
    // 1) 확인된 전광판과 이름난 장소의 추론 자리.
    for (const screen of screensIn.get(id) ?? []) {
      const point = localOf(entry.center, screen.point), wide = screen.size ?? rule.screen;
      if (screen.type === 'pole') {
        const road = nearestRoad(point, streets), facing = road ? Math.atan2(road.at[0] - point[0], road.at[1] - point[1]) : 0, kind = wide[1] > wide[0] ? 'column' : 'pole-screen';
        add(id, kind, screen.basis, screen.id, panelAt(point[0], ground(...point) + liftOf(kind, wide[1]) + wide[1] / 2, point[1], facing), wide, { view: [point[0] + Math.sin(facing) * 6, point[1] + Math.cos(facing) * 6] });
        continue;
      }
      const open = item => item ? best(freeWalls(item).filter(wall => wall.length >= 3.5 && wall.open >= 5), wide[0]) : [];
      let item = holderOf(point, rule.snap, 8), walls = open(item);
      if (!walls.length) { item = holderOf(point, rule.snapFar, 12); walls = open(item); }
      if (!walls.length) { unplaced.push(screen.id); continue; }
      let hung = hang(item, walls[0], wide, screen.basis, screen.id, screen.wrap);
      // 모서리나 둥근 벽을 감싸는 전광판: 남은 폭을 양쪽 옆 벽에 번갈아 잇고, 조각마다 그림의 제 몫(share)을 왼쪽부터 나눈다.
      if (screen.wrap && hung) {
        const first = walls[0], pieces = [{ step: 0, site: sites.at(-1) }], around = freeWalls(item), ends = { 1: true, '-1': true };
        for (let k = 1; k <= 14; k++) for (const side of [1, -1]) {
          if (!ends[side] || wide[0] - hung < 1.1) continue;
          const next = around.find(wall => wall.order === ((first.order + side * k) % first.sides + first.sides) % first.sides), w = next && next.length > 1.1 && next.open >= 3 ? hang(item, next, [wide[0] - hung, wide[1]], screen.basis, screen.id, true) : 0;
          if (w) { hung += w; pieces.push({ step: side * k, site: sites.at(-1) }); } else ends[side] = false;
        }
        pieces.sort((a, b) => (a.step - b.step) * (first.along || 1));
        let from = 0;
        if (pieces.length > 1) for (const { site } of pieces) { site.share = [from / hung, (from += site.size[0]) / hung]; }
      }
      if (!hung) unplaced.push(screen.id);
    }
    // 1a) 구청 허가 옥상간판(인쇄 간판), 기금조성 광고판, 서초 LED 전자게시대.
    for (const permit of permitsIn.get(id) ?? []) {
      const point = localOf(entry.center, permit.point);
      if (permit.type === '옥상간판') {
        const item = holderOf(point, rule.snap) ?? holderOf(point, rule.snapFar, 4);
        if (!item) { unplaced.push(permit.id); continue; }
        const listed = permit.faces.filter(([w, h]) => w > 1 && h > .5), faces = (listed.length ? listed : [rule.board2]).sort((a, b) => b[0] * b[1] - a[0] * a[1]).slice(0, rule.faces);
        const walls = best(freeWalls(item).filter(wall => wall.length >= 3)), taken = [];
        for (const face of faces) {
          const wall = walls.find(wall => !taken.some(used => used.n[0] * wall.n[0] + used.n[1] * wall.n[1] > .5));
          if (wall && crown(item, wall, face, 'roof-board', 'permit', permit.id)) taken.push(wall);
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
      const ahead = fund ? [road.at[0] + (bx - ax) / l * 60, road.at[1] + (bz - az) / l * 60] : road.at, facing = Math.atan2(ahead[0] - spot[0], ahead[1] - spot[1]);
      if (Math.abs(spot[0]) > half || Math.abs(spot[1]) > half) { unplaced.push(permit.id); continue; }
      add(id, kind, fund ? 'fund' : 'listed', permit.id, panelAt(spot[0], ground(...spot) + liftOf(kind, size[1]) + size[1] / 2, spot[1], facing), size, { view: [spot[0] + Math.sin(facing) * 25, spot[1] + Math.cos(facing) * 25] });
    }
    // 1b) 백화점마다 대형 전광판 하나. 그 백화점 건물에 확인된 전광판이 있으면 그것으로 채운다.
    for (const store of storesIn.get(id) ?? []) {
      const point = localOf(entry.center, store.point), item = holderOf(point, 60, 12), [e, n] = plane(id, ...point);
      if (store.screen && sites.some(site => site.basis === 'listed' && site.kind === 'wall-screen' && Math.hypot(site.plane[0] - e, site.plane[1] - n) < 130)) { drop('백화점에 확인된 전광판이 있음'); continue; }
      if (!item) { unplaced.push(store.id); continue; }
      if (sites.some(site => site.tile === id && site.building === item.id && site.kind.endsWith('screen'))) { drop('백화점에 확인된 전광판이 있음'); continue; }
      const walls = best(freeWalls(item).filter(wall => wall.length >= 8 && wall.score > .3));
      const apart = walls.find(wall => spaced(id, wall.mid, rule.storeClear, site => site.kind === 'wall-screen')) ?? walls[0];
      if (!apart) { unplaced.push(store.id); continue; }
      const width = Math.max(rule.storeWidth[0], Math.min(rule.storeWidth[1], apart.length * rule.storeShare));
      if (!hang(item, apart, [width, width * 9 / 16], 'store', store.id)) unplaced.push(store.id);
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
        const face = holder.ring.slice(1).map((b, i) => {
          const a = holder.ring[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          let n = [(b[1] - a[1]) / (length || 1), -(b[0] - a[0]) / (length || 1)];
          if ((holder.point[0] - mid[0]) * n[0] + (holder.point[1] - mid[1]) * n[1] > 0) n = n.map(v => -v);
          const road = closest(mid), away = Math.hypot(road[0] - mid[0], road[1] - mid[1]) || 1, open = openRun(mid, n);
          return { length, mid, n, open, width: Math.min(rule.screen[0], length - 1, rule.fitShare * open), score: ((road[0] - mid[0]) * n[0] + (road[1] - mid[1]) * n[1]) / away };
        }).filter(face => face.length >= 3 && face.width >= 2 && face.score >= rule.wallFacing && holder.heightM >= face.width * 9 / 16 + 1.5).sort((a, b) => b.width - a.width || b.score - a.score)[0];
        if (face) {
          const w = face.width, h = w * 9 / 16;
          if (screensUsed.has(id + holder.id)) { drop('OpenStreetMap 광고물이 전광판 목록과 같은 건물'); continue; }
          screensUsed.add(id + holder.id);
          add(id, 'wall-screen', 'listed', feature.id, panelAt(face.mid[0] + face.n[0] * .35, holder.baseY + 1 + h / 2, face.mid[1] + face.n[1] * .35, Math.atan2(face.n[0], face.n[1])), [+w.toFixed(2), +h.toFixed(2)],
            { building: holder.id, view: [face.mid[0] + face.n[0] * face.open, face.mid[1] + face.n[1] * face.open] });
          continue;
        }
        drop('OpenStreetMap 광고물 건물에 길을 보는 벽이 없음');
        continue;
      }
      if (!frontOpen(matrix)) { drop('OpenStreetMap 자리 앞이 막힘'); continue; }
      add(id, kind, 'listed', feature.id, matrix, size, { view: [x + Math.sin(facing) * 8, z + Math.cos(facing) * 8] });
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
        const spot = [0, 5, -5, 10, -10, 15, -15].map(shift => [mid[0] + dir[0] * side * (edge + rule.poleKerb) + along[0] * shift, mid[1] + dir[1] * side * (edge + rule.poleKerb) + along[1] * shift]).find(([px, pz]) => !blocked(px, pz));
        if (!spot) { drop('미디어폴 자리가 건물 안'); continue; }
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
    for (const stop of stopSites(data).filter(stop => stop.roofed)) {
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
        if (item.heightM < rule.wallHeight || !rule.uses.includes(item.use) || !item.ring?.length || overRoad.has(item.id) || landmarkBuildings.has(item.id) || Math.abs(item.point[0] - centre[0]) > 200 || Math.abs(item.point[1] - centre[1]) > 200) continue;
        for (let i = 1; i < item.ring.length; i++) {
          const [a, b] = [item.ring[i - 1], item.ring[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (length < rule.wallLength) continue;
          const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          let n = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
          if ((item.point[0] - mid[0]) * n[0] + (item.point[1] - mid[1]) * n[1] > 0) n = n.map(v => -v);
          const away = Math.hypot(centre[0] - mid[0], centre[1] - mid[1]), facing = ((centre[0] - mid[0]) * n[0] + (centre[1] - mid[1]) * n[1]) / (away || 1);
          if (away < rule.wallReach[0] || away > reach || facing < rule.wallFacing) continue;
          walls.push({ item, mid, n, length, score: facing * Math.min(length, 20) / away });
        }
      }
      let placed = 0;
      for (const wall of walls.sort((a, b) => b.score - a.score)) {
        if (placed >= rule.wallsPerCrossing || screensUsed.has(id + wall.item.id) || !spaced(id, wall.mid, rule.wallSpacing, site => site.kind === 'wall-screen')) continue;
        const width = Math.min(rule.screen[0], wall.length - 2, rule.fitShare * Math.hypot(centre[0] - wall.mid[0], centre[1] - wall.mid[1])), height = width * 9 / 16, bottom = wall.item.baseY + rule.wallBottom;
        if (bottom + height > wall.item.baseY + wall.item.heightM - 1) continue;
        if (!sightClear(centre, wall.mid, bottom, wall.item.id)) { drop('교차로에서 벽이 가려짐'); continue; }
        screensUsed.add(id + wall.item.id);
        placed++;
        add(id, 'wall-screen', 'rule', 'rule/crossing', panelAt(wall.mid[0] + wall.n[0] * .35, bottom + height / 2, wall.mid[1] + wall.n[1] * .35, Math.atan2(wall.n[0], wall.n[1])),
          [+width.toFixed(2), +height.toFixed(2)], { building: wall.item.id, view: centre });
      }
    }

    // 4b) 큰 길을 바라보는 옥상 전광판: 높이 20m 이상·바닥 300㎡ 이상, 큰 길 중심선에서 40m 안. 타일마다 높은 건물부터 넷까지.
    const roofs = data.structures.buildings.filter(item => item.heightM >= rule.roofHeight && rule.uses.includes(item.use) && item.ring?.length && area(item.ring) >= rule.roofArea && !landmarkBuildings.has(item.id))
      .map(item => ({ item, road: roads.map(segment => [segmentDistance(item.point, segment), segment]).sort((a, b) => a[0] - b[0])[0] }))
      .filter(({ road }) => road && road[0] < rule.roofRoad).sort((a, b) => b.item.heightM - a.item.heightM);
    let roofCount = 0;
    for (const { item, road: [, [[ax, az], [bx, bz]]] } of roofs) {
      if (roofCount >= rule.roofsPerTile || screensUsed.has(id + item.id) || !spaced(id, item.point, rule.roofSpacing, site => site.kind === 'roof-screen' || site.kind === 'roof-board')) continue;
      // 판은 지붕 가운데가 아니라 길 쪽 지붕 끝(그 벽에서 1m 안쪽)에 세운다. 가운데에 세우면 아래에서 볼 때 지붕 끝이 판 아랫부분을 가린다.
      const [px, pz] = item.point, t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
      const road = [ax + (bx - ax) * t, az + (bz - az) * t];
      const edge = item.ring.slice(1).map((b, k) => {
        const a = item.ring[k], length = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        let n = [(b[1] - a[1]) / (length || 1), -(b[0] - a[0]) / (length || 1)];
        if ((px - mid[0]) * n[0] + (pz - mid[1]) * n[1] > 0) n = n.map(v => -v);
        const away = Math.hypot(road[0] - mid[0], road[1] - mid[1]) || 1;
        return { length, mid, n, score: ((road[0] - mid[0]) * n[0] + (road[1] - mid[1]) * n[1]) / away };
      }).filter(face => face.length >= rule.roofEdge).sort((p, q) => q.score - p.score)[0];
      if (!edge || edge.score < rule.wallFacing) { drop('옥상에 길을 보는 지붕 끝이 없음'); continue; }
      const width = Math.min(rule.screen[0], edge.length - 1), size = [+width.toFixed(2), +(width * 9 / 16).toFixed(2)];
      const [x, z] = [edge.mid[0] - edge.n[0], edge.mid[1] - edge.n[1]], facing = Math.atan2(edge.n[0], edge.n[1]), y = item.baseY + item.heightM + liftOf('roof-screen', size[1]) + size[1] / 2;
      // 길에서 셀 수 있는가: 눈높이에서 판 가운데를 roofLook°로 올려다보는 자리부터 판까지 곧은 거리 roofCounted m 안에서 셀 자리를 찾는다.
      // 볼 자리: 판 앞으로 30°로 올려다보는 거리에서 시작해 5m씩, 판 가운데까지 곧은 거리 70m까지 물러나며, 길 면 위이고 3m 안에 건물이 없고 시선이 트인 첫 자리.
      const rise = y - ground(x, z) - 1.7, nearest = rise / Math.tan(rule.roofLook * Math.PI / 180);
      if (Math.hypot(nearest, rise) > rule.roofCounted) { drop('옥상이 높아 길에서 셀 수 없음'); continue; }
      const bottom = y - size[1] / 2, open = ([vx, vz]) => onStreet(vx, vz) && !buildingAt(vx, vz) && Array.from({ length: 8 }, (_, k) => k * Math.PI / 4).every(a => !buildingAt(vx + Math.sin(a) * 3, vz + Math.cos(a) * 3));
      const seen = (view, away) => {
        const eyeY = ground(...view) + 1.7;
        for (let d = rule.sightStep; d < away - 1; d += rule.sightStep) {
          const hit = buildingAt(view[0] + (x - view[0]) * d / away, view[1] + (z - view[1]) * d / away);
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
    const plains = data.structures.buildings.filter(item => (rule.uses.includes(item.use) || rule.floorUses.includes(item.use)) && item.heightM >= rule.floorHeight[0] && item.heightM <= rule.floorHeight[1] && item.ring?.length && !item.holes?.length && area(item.ring) >= rule.floorArea && !screensUsed.has(id + item.id) && !landmarkBuildings.has(item.id) && !overRoad.has(item.id) && !tiledOver(item) && !isTower(item))
      .map(item => ({ item, road: nearestRoad(item.point) })).filter(({ road }) => road && road.away < rule.floorRoad).sort((a, b) => area(b.item.ring) - area(a.item.ring));
    let floors = 0;
    for (const { item, road } of plains) {
      if (floors >= rule.floorsPerTile) break;
      if (!spaced(id, item.point, rule.floorSpacing, site => site.kind === 'roof-floor')) continue;
      const wall = wallsOf(item).sort((a, b) => b.length - a.length)[0], along = [wall.n[1], -wall.n[0]], lists = rooftopLists(item) ?? {}, blocked = [];
      for (const kind in lists) if (clearance[kind]) for (let i = 0; i < lists[kind].length; i += 7) blocked.push([lists[kind][i], lists[kind][i + 2], clearance[kind] + rule.floorClear]);
      // 판 아래쪽이 큰 길을 본다. 길 쪽 위에서 내려다본 화면에서 글이 바로 선다.
      const toRoad = Math.sign((road.at[0] - item.point[0]) * wall.n[0] + (road.at[1] - item.point[1]) * wall.n[1]) || 1, face = wall.n.map(v => v * toRoad);
      let found;
      for (const [w, h] of rule.floor) {
        for (let v = -24; v <= 24 && !found; v += 2) for (let u = -30; u <= 30 && !found; u += 2) {
          const cx = item.point[0] + along[0] * u + face[0] * v, cz = item.point[1] + along[1] * u + face[1] * v, a = w / 2 + rule.floorEdge, b = h / 2 + rule.floorEdge;
          if (![-1, -.5, 0, .5, 1].every(i => [-1, 0, 1].every(j => containsAt(item, [cx + along[0] * a * i + face[0] * b * j, cz + along[1] * a * i + face[1] * b * j])))) continue;
          if (blocked.some(([x, z, r]) => { const du = Math.max(0, Math.abs((x - cx) * along[0] + (z - cz) * along[1]) - w / 2), dv = Math.max(0, Math.abs((x - cx) * face[0] + (z - cz) * face[1]) - h / 2); return Math.hypot(du, dv) < r; })) continue;
          found = { at: [cx, cz], size: [w, h] };
        }
        if (found) break;
      }
      if (!found) { drop('옥상 바닥에 빈 네모가 없음'); continue; }
      floors++;
      screensUsed.add(id + item.id);
      add(id, 'roof-floor', 'rule', 'rule/floor', panelAt(found.at[0], item.baseY + item.heightM + .16, found.at[1], Math.atan2(...face)), found.size, { building: item.id, view: [found.at[0] + face[0] * 12, found.at[1] + face[1] * 12] });
    }
  }
}
const counts = {}, byBasis = {};
for (const site of sites) { counts[site.kind] = (counts[site.kind] ?? 0) + 1; byBasis[site.basis] = (byBasis[site.basis] ?? 0) + 1; }
writeFileSync(output, JSON.stringify({ schemaVersion: 2, city: 'seoul', grid: { west, north, size }, osm: osm.source, rule, dropped, unplaced, ...packSites(sites) }) + '\n');
console.log(JSON.stringify({ output, tiles: tiles.length, sites: sites.length, counts, byBasis, dropped, unplaced }, null, 1));
