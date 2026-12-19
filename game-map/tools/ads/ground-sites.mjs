// 정본: [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
// 서울 구역(geodata/cities/seoul/regions.json)마다 지상 광고판 자리를 정해 지도가 읽는 파일로 쓴다.
// 1) 실제 광고물: OpenStreetMap advertising(tools/ads/seoul-osm-ads.json), 2) 지도에 있는 광고판: 정류장 쉘터 광고 상자 앞뒤 면,
// 3) 새 자리: 교차로를 바라보는 외벽 전광판, 큰 길을 바라보는 옥상 전광판.
// node game-map/tools/ads/ground-sites.mjs   → game-map/public/ads/seoul-ground-sites.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { areaIndex } from '../../src/mapped/area-index.js';
import { groundSampler } from '../../src/mapped/spatial.js';
import { stopSites } from '../../src/mapped/stop-sites.js';
import { seat } from '../../src/world-real/scenery.js';
import { tileGrounds } from '../../src/world-real/tile-grounds.js';
import { lift } from '../../src/ads/ground-parts.js';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../..');
// LQ_ADS_MAP_ROOT: 다른 작업 폴더의 지도 자료(조각·구역 목록)로 미리 돌려 볼 때. LQ_ADS_OUT: 쓸 파일.
const mapRoot = process.env.LQ_ADS_MAP_ROOT ?? root;
const tilesBase = join(mapRoot, 'public/cities/seoul/tiles'), output = process.env.LQ_ADS_OUT ?? join(root, 'public/ads/seoul-ground-sites.json');
const index = JSON.parse(readFileSync(join(tilesBase, 'index.json'), 'utf8'));
// 서울 구역 목록(geodata/cities/seoul/regions.json)의 모든 구역. 구역이 늘면 이 명령을 다시 돌려 자리 파일을 새로 쓴다(이미 있는 구역의 자리는 같게 나온다).
const regions = JSON.parse(readFileSync(join(mapRoot, 'geodata/cities/seoul/regions.json'), 'utf8'));
const osm = JSON.parse(readFileSync(join(here, 'seoul-osm-ads.json'), 'utf8'));
// 점 좌표가 없는 실제 광고 시설(강남대로 미디어폴 등): 길을 따라 늘어선 기둥의 시작·끝과 개수.
const real = JSON.parse(readFileSync(join(here, 'seoul-real-ads.json'), 'utf8'));
const { west, north, size } = index.grid, half = size / 2;
const major = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
// 규칙 값(SKY-ADS-CANON.md 지상 광고판 자리).
export const rule = Object.freeze({
  margin: 300, crossing: 35, wallReach: [12, 45], wallFacing: .6, wallLength: 10, wallHeight: 12, wallBottom: 5, wallsPerCrossing: 2,
  wallSpacing: 80, bigCrossing: 60, bigReach: 70, poleKerb: 1.5, poleReach: 45, poleSide: 1.5, poleRoom: 1.2, pole: [1.35, 2.4], sightStep: 2, frontClear: 5, fitShare: .6, openReach: 40, roofHeight: 20, roofArea: 300, roofRoad: 40, roofsPerTile: 4, roofLook: 30, roofEdge: 6, roofCounted: 70, roofSpacing: 150, screen: [12, 6.75], board: [8, 4], column: [1.2, 2.4],
});

const read = (id, name, digest) => {
  const file = join(tilesBase, id, `${name}-${digest}.json`);
  return JSON.parse(existsSync(file) ? readFileSync(file, 'utf8') : gunzipSync(readFileSync(file + '.gz')).toString('utf8'));
};
const wgs = ([lon, lat], [x, z]) => [lon + x / (111320 * Math.cos(lat * Math.PI / 180)), lat - z / 110574];
const localOf = ([lon0, lat0], [lon, lat]) => [(lon - lon0) * 111320 * Math.cos(lat0 * Math.PI / 180), (lat0 - lat) * 110574];
const area = ring => Math.abs(ring.reduce((sum, [x, z], i) => { const [nx, nz] = ring[(i + 1) % ring.length]; return sum + x * nz - nx * z; }, 0)) / 2;
const segmentDistance = ([px, pz], [[ax, az], [bx, bz]]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * t - px, az + dz * t - pz);
};
const near = (box, [lon, lat], metres) => {
  const dLon = metres / (111320 * Math.cos(lat * Math.PI / 180)), dLat = metres / 110574;
  return lon > box[0] - dLon && lon < box[2] + dLon && lat > box[1] - dLat && lat < box[3] + dLat;
};
/** 판 하나의 자리: 판 가운데 위치(타일 안 m)와 판의 앞쪽 방향각(앞쪽 = (sin a, 0, cos a)), 크기. */
const panelAt = (x, y, z, facing) => new THREE.Matrix4().makeRotationY(facing).setPosition(x, y, z);
const round = values => values.map(value => +value.toFixed(3));

const sites = [], screensUsed = new Set(), dropped = {};
const drop = reason => { dropped[reason] = (dropped[reason] ?? 0) + 1; };
// 이미 고른 전광판에서 `reach`m 안이면 새 전광판을 세우지 않는다(타일 경계를 넘어 평면 좌표로 견줌).
const plane = (tile, x, z) => { const [east, south] = tile.split('_').map(Number); return [west + size * east + half + x, north - size * south - half - z]; };
const spaced = (tile, [x, z], reach, kind) => {
  const [e, n] = plane(tile, x, z);
  return !sites.some(site => { if (site.kind !== kind) return false; const [se, sn] = plane(site.tile, site.matrix[12], site.matrix[14]); return Math.hypot(se - e, sn - n) < reach; });
};
// 자리 번호는 구역 안에서 센다. 다른 구역이 더해져도 이미 있는 구역의 번호는 그대로다.
const perRegion = {};
const add = (tile, region, kind, source, matrix, size, extra = {}) => {
  perRegion[region] = (perRegion[region] ?? -1) + 1;
  sites.push({ id: `${region}/${kind}/${perRegion[region]}`, region, kind, source, tile, matrix: round(matrix.elements), size, ...extra });
};

for (const region of regions) {
  const box = region.bbox;
  const tiles = Object.entries(index.tiles).filter(([, entry]) => near(box, entry.center, size));
  for (const [id, entry] of tiles) {
    const layers = {};
    for (const name of tileLayers) layers[name] = read(id, name, entry.layers[name][0].slice(0, 12));
    const data = tileScene(index, id, layers), inside = point => near(box, wgs(entry.center, point), rule.margin);
    const ground = groundSampler(data.elevation), { roadAt } = tileGrounds(data), buildingAt = areaIndex(data.structures.buildings);
    const onStreet = areaIndex(data.mobility.roads.filter(road => road.ring?.length));
    // 판 앞이 트였는가: 판 가운데와 앞쪽 1m·frontClear/2·frontClear m 지점이 건물 안이 아니다.
    const frontOpen = matrix => {
      const e = matrix.elements, [x, z, nx, nz] = [e[12], e[14], e[8], e[10]];
      return !buildingAt(x, z) && [1, rule.frontClear / 2, rule.frontClear].every(d => !buildingAt(x + nx * d, z + nz * d));
    };
    // 길 중심선 위에 걸친 건물 면(역·지하상가 외곽처럼 차도를 덮는 면)은 시야를 가리지 않는 것으로 본다.
    const overRoad = new Set(data.mobility.roads.filter(road => major.has(road.role)).flatMap(road => (road.centerlines ?? []).flat()).map(([x, z]) => buildingAt(x, z)?.id).filter(Boolean));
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

    // 1) OpenStreetMap 광고물. 방향 태그가 없으면 가장 가까운 큰 길을 본다.
    for (const feature of osm.features) {
      const [x, z] = localOf(entry.center, [feature.lon, feature.lat]);
      if (Math.abs(x) >= half || Math.abs(z) >= half || !near(box, [feature.lon, feature.lat], rule.margin)) continue;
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
          add(id, region.id, 'wall-screen', feature.id, panelAt(face.mid[0] + face.n[0] * .35, holder.baseY + 1 + h / 2, face.mid[1] + face.n[1] * .35, Math.atan2(face.n[0], face.n[1])), [+w.toFixed(2), +h.toFixed(2)],
            { lit: true, building: holder.id, view: round([face.mid[0] + face.n[0] * face.open, face.mid[1] + face.n[1] * face.open]) });
          continue;
        }
        drop('OpenStreetMap 광고물 건물에 길을 보는 벽이 없음');
        continue;
      }
      if (!frontOpen(matrix)) { drop('OpenStreetMap 자리 앞이 막힘'); continue; }
      add(id, region.id, kind, feature.id, matrix, size, { lit: feature.tags.lit === 'yes' || kind === 'pole-screen', view: round([x + Math.sin(facing) * 8, z + Math.cos(facing) * 8]) });
    }

    // 1b) 길을 따라 선 실제 미디어폴: 시작·끝을 개수로 고르게 나눈 자리에 양쪽 보도를 번갈아 세운다.
    // 기둥은 길 면 바깥 가장자리에서 poleKerb m 나간 보도에 서고, 차도 쪽 면은 길 가운데를, 광고 두 면은 그로부터 ±120°를 본다.
    for (const line of real.lines.filter(line => line.region === region.id)) {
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
          add(id, region.id, k ? 'media-pole-face' : 'media-pole', `${line.id}/${i + 1}`, panelAt(x + Math.sin(facing) * centreOut, y, z + Math.cos(facing) * centreOut, facing), rule.pole,
            { lit: true, view: round([x + Math.sin(facing) * 8, z + Math.cos(facing) * 8]) });
        }
      }
    }

    // 2) 지도에 있는 광고판: 쉘터 광고 상자 앞뒤 면(bus-stops.js의 `both(1.97, .082, { at: [1.18, -1.58], size: [.98, 1.6] })`).
    for (const stop of stopSites(data).filter(stop => stop.roofed && inside(stop.point))) {
      const place = seat(stop, roadAt, { across: 1.2 });
      for (const [offset, turn] of [[2.056, Math.PI / 2], [1.884, -Math.PI / 2]]) {
        const matrix = place.clone().multiply(new THREE.Matrix4().makeTranslation(offset, 1.18, -1.58).multiply(new THREE.Matrix4().makeRotationY(turn))), e = matrix.elements;
        if (!frontOpen(matrix)) { drop('쉘터 광고 면 앞이 건물'); continue; }
        add(id, region.id, 'shelter', 'map/' + (stop.id ?? 'stop'), matrix, [.98, 1.6], { view: round([e[12] + e[8] * 5, e[14] + e[10] * 5]) });
      }
    }

    // 3a) 교차로를 바라보는 외벽 전광판: 신호등 기둥을 35m로 묶은 무리의 가운데를 보는 벽, 교차로마다 둘까지.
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
      if ((!crossing.big && crossing.count < 2) || !inside(centre)) continue;
      const reach = crossing.big ? rule.bigReach : rule.wallReach[1];
      const walls = [];
      for (const item of data.structures.buildings) {
        if (item.heightM < rule.wallHeight || !item.ring?.length || overRoad.has(item.id)) continue;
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
        if (placed >= rule.wallsPerCrossing || screensUsed.has(id + wall.item.id) || !spaced(id, wall.mid, rule.wallSpacing, 'wall-screen')) continue;
        const width = Math.min(rule.screen[0], wall.length - 2, rule.fitShare * Math.hypot(centre[0] - wall.mid[0], centre[1] - wall.mid[1])), height = width * 9 / 16, bottom = wall.item.baseY + rule.wallBottom;
        if (bottom + height > wall.item.baseY + wall.item.heightM - 1) continue;
        if (!sightClear(centre, wall.mid, bottom, wall.item.id)) { drop('교차로에서 벽이 가려짐'); continue; }
        screensUsed.add(id + wall.item.id);
        placed++;
        add(id, region.id, 'wall-screen', 'rule/crossing', panelAt(wall.mid[0] + wall.n[0] * .35, bottom + height / 2, wall.mid[1] + wall.n[1] * .35, Math.atan2(wall.n[0], wall.n[1])),
          [+width.toFixed(2), +height.toFixed(2)], { lit: true, building: wall.item.id, view: round(centre) });
      }
    }

    // 3b) 큰 길을 바라보는 옥상 전광판: 높이 20m 이상·바닥 300㎡ 이상, 큰 길 중심선에서 40m 안. 타일마다 높은 건물부터 넷까지.
    const roofs = data.structures.buildings.filter(item => item.heightM >= rule.roofHeight && item.ring?.length && area(item.ring) >= rule.roofArea && inside(item.point))
      .map(item => ({ item, road: roads.map(segment => [segmentDistance(item.point, segment), segment]).sort((a, b) => a[0] - b[0])[0] }))
      .filter(({ road }) => road && road[0] < rule.roofRoad).sort((a, b) => b.item.heightM - a.item.heightM);
    let roofCount = 0;
    for (const { item, road: [, [[ax, az], [bx, bz]]] } of roofs) {
      if (roofCount >= rule.roofsPerTile || screensUsed.has(id + item.id) || !spaced(id, item.point, rule.roofSpacing, 'roof-screen')) continue;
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
      const [x, z] = [edge.mid[0] - edge.n[0], edge.mid[1] - edge.n[1]], facing = Math.atan2(edge.n[0], edge.n[1]), y = item.baseY + item.heightM + lift['roof-screen'] + size[1] / 2;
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
      add(id, region.id, 'roof-screen', 'rule/roof', panelAt(x, y, z, facing), size, { lit: true, building: item.id, view: round(view) });
    }
  }
}
const counts = {};
for (const site of sites) counts[site.region + ' ' + site.kind] = (counts[site.region + ' ' + site.kind] ?? 0) + 1;
writeFileSync(output, JSON.stringify({ schemaVersion: 1, city: 'seoul', grid: { west, north, size }, osm: osm.source, rule, dropped, sites }) + '\n');
console.log(JSON.stringify({ output, sites: sites.length, counts, dropped }));
