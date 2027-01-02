// 정본: [지도 거리 단계](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 탐색 지도에서 움직이는 것의 길을 src/mapped/moving-routes.json 에 적는다: 12·23분수의 노즐, 지상 전동차가 다니는 고가 선로, 한강 유람선의 항로.
// 좌표는 EPSG:5186의 동거·북거와 높이(m)다. 실행: node game-map/tools/geography/moving-routes.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { epsg5186 } from '../../src/mapped/tile-index.js';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { withBridges } from '../../src/mapped/bridge-grade.js';
import { sections } from '../../src/mapped/viaducts.js';
import { groundSampler } from '../../src/mapped/spatial.js';
import { hanRiver, hanWaterY } from '../../src/mapped/water-level.js';
import { supportSteps } from '../../src/world-real/bridge-supports.js';
import { nozzlesOf } from '../../src/world-real/jongno/plaza.js';
import { index, sceneOf } from '../courses/scenes.mjs';

const { west, north, size } = index.grid, source = new URL('../../src/', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, source)));
const tileAt = (east, northing) => Math.floor((east - west) / size) + '_' + Math.floor((north - northing) / size);
const middleOf = id => { const [col, row] = id.split('_').map(Number); return [west + size * col + size / 2, north - size * row - size / 2]; };
const round = value => Math.round(value * 10) / 10;

/** 광화문광장 12·23분수(OSM r5672804). 3D 바닥 분수(world-real/jongno/landmarks.js)와 같은 윤곽, 같은 가운데다. */
function fountain() {
  const ring = read('world-real/jongno/outlines.json').r5672804.ring.map(([lon, lat]) => epsg5186(lon, lat));
  const open = ring.slice(0, -1), east = open.reduce((sum, point) => sum + point[0], 0) / open.length, northing = open.reduce((sum, point) => sum + point[1], 0) / open.length;
  const id = tileAt(east, northing), [mx, my] = middleOf(id), y = groundSampler(sceneOf(id).elevation)(east - mx, my - northing);
  // 노즐은 가운데에서 동쪽 x, 남쪽 z 다.
  return { tile: id, at: [round(east), round(northing), round(y)], nozzles: nozzlesOf(ring.map(([e, n]) => [e - east, northing - n])).map(([x, z]) => [round(x), round(z)]) };
}

/** 지상 선로. 조각마다 잘린 상판(world-real/rail-decks)을 노선 번호마다 이어 붙인다. 600m보다 긴 것 가운데 긴 차례로 15개다. */
function trains() {
  const lines = new Map();
  for (const file of readdirSync(new URL('world-real/rail-decks/', source))) {
    const [mx, my] = middleOf(file.slice(0, -5));
    for (const strip of read('world-real/rail-decks/' + file).strips ?? []) {
      if (!strip.rail) continue;
      const [, line, order] = strip.id.split('/'), rows = sections(strip);
      if (!lines.has(line)) lines.set(line, []);
      lines.get(line).push({ order: Number(order), width: Math.hypot(rows[0].r[0] - rows[0].l[0], rows[0].r[1] - rows[0].l[1]), points: rows.map(({ l, r, y }) => [mx + (l[0] + r[0]) / 2, my - (l[1] + r[1]) / 2, y]) });
    }
  }
  const chains = [], length = points => points.reduce((sum, point, i) => i ? sum + Math.hypot(point[0] - points[i - 1][0], point[1] - points[i - 1][1]) : 0, 0);
  for (const [line, runs] of [...lines].sort((a, b) => a[0] - b[0])) {
    let chain;
    for (const run of runs.sort((a, b) => a.order - b.order)) {
      const end = chain?.points.at(-1);
      if (end && Math.hypot(run.points[0][0] - end[0], run.points[0][1] - end[1]) < 1) { chain.points.push(...run.points.slice(1)); chain.widths.push(run.width); }
      else chains.push(chain = { line: Number(line), points: [...run.points], widths: [run.width] });
    }
  }
  return chains.map(chain => ({ ...chain, metres: length(chain.points) })).filter(chain => chain.metres > 600).sort((a, b) => b.metres - a.metres).slice(0, 15).map(({ line, points, widths }) => {
    const width = widths.reduce((sum, value) => sum + value, 0) / widths.length, aside = width >= 8 ? 2 : 0;
    // 복선 상판은 진행 방향 오른쪽 선로에 편성을 놓는다.
    return { line, width: round(width), points: points.map((point, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], run = Math.hypot(dx, dy) || 1;
      return [round(point[0] + dy / run * aside), round(point[1] - dx / run * aside), round(point[2])];
    }) };
  });
}

// 유람선: 잠수교 서쪽의 여의도에서 반포까지. 두 척이 한 고리를 돌며, 동쪽으로 갈 때는 남쪽, 서쪽으로 갈 때는 북쪽 뱃길이다.
const reach = [epsg5186(126.936, 37.52)[0], epsg5186(126.991, 37.52)[0]], step = 20, lane = 35, beam = 4;
const scenes = new Map();
/** 조각의 물과 교각. 교각은 3D가 세우는 것과 같은 함수로 얻는다. */
function tileOfRiver(id) {
  if (scenes.has(id)) return scenes.get(id);
  let found;
  if (index.tiles[id]) {
    const data = withBridges(structuredClone(sceneOf(id)), read('world-real/bridges.json')), group = new THREE.Group(), material = new THREE.MeshBasicMaterial();
    for (const _ of supportSteps(group, data, groundSampler(data.elevation), data.mobility.bikePaths, { bridge: material, span: material }));
    const [mx, my] = middleOf(id);
    const piers = [...(group.userData.piers ?? []).flatMap(({ at, r }) => at.map(([x, z]) => [mx + x, my - z, r])),
      ...(data.viaducts?.piers ?? []).map(([x, z, , , wide]) => [mx + x / 100, my - z / 100, (wide ?? 200) / 200])];
    found = { river: data.surface.water.filter(item => item.id === hanRiver || item.id.startsWith(hanRiver + ':')), middle: [mx, my], piers };
  }
  scenes.set(id, found);
  return found;
}
export const wet = (east, northing) => {
  const tile = tileOfRiver(tileAt(east, northing));
  return Boolean(tile?.river.some(water => containsPoint(water, [east - tile.middle[0], tile.middle[1] - northing])));
};
/** 뱃전에서 가장 가까운 교각까지 남는 거리(m). */
export function clearance(east, northing) {
  let least = Infinity;
  const [col, row] = tileAt(east, northing).split('_').map(Number);
  for (let c = col - 1; c <= col + 1; c++) for (let r = row - 1; r <= row + 1; r++) for (const [e, n, radius] of tileOfRiver(c + '_' + r)?.piers ?? []) {
    least = Math.min(least, Math.hypot(e - east, n - northing) - radius - beam);
  }
  return least;
}
/** 그 동거에서 남북으로 가장 넓게 이어진 물의 가운데와 폭. */
function channel(east) {
  let best = { width: 0 }, from;
  const south = epsg5186(126.963, 37.495)[1], top = epsg5186(126.963, 37.545)[1];
  for (let northing = south; northing <= top; northing += 5) {
    if (wet(east, northing)) from ??= northing;
    else if (from !== undefined) {
      if (northing - from > best.width) best = { width: northing - from, middle: (from + northing - 5) / 2 };
      from = undefined;
    }
  }
  return best;
}
const smooth = (values, span) => values.map((_, i) => { const part = values.slice(Math.max(0, i - span), i + span + 1); return part.reduce((a, b) => a + b, 0) / part.length; });
/** 교각에 걸리는 자리는 남북으로 비켜 간다. 20m마다 비키는 거리를 8m까지만 바꾸며, 비키는 거리와 꺾임의 합이 가장 작은 길을 고른다. */
function clearOfPiers(points) {
  const shifts = Array.from({ length: 91 }, (_, i) => i * 2 - 90);
  let cost;
  const back = points.map(([east, northing], i) => {
    const from = [], next = shifts.map((shift, k) => {
      if (clearance(east, northing + shift) < 3 || !wet(east, northing + shift)) return Infinity;
      if (!i) return Math.abs(shift);
      let best = Infinity;
      for (let j = Math.max(0, k - 4); j <= Math.min(shifts.length - 1, k + 4); j++) {
        const value = cost[j] + Math.abs(shifts[j] - shift) * 5;
        // 점 사이의 뱃길도 교각에서 떨어져야 한다.
        const [before, was] = points[i - 1];
        if (value < best && [.25, .5, .75].every(part => clearance(before + (east - before) * part, was + shifts[j] + (northing + shift - was - shifts[j]) * part) >= 2.5)) [best, from[k]] = [value, j];
      }
      return best + Math.abs(shift);
    });
    if (next.every(value => value === Infinity)) throw new Error('교각을 피할 뱃길이 없습니다. ' + east + ' ' + northing);
    cost = next;
    return from;
  });
  let k = cost.indexOf(Math.min(...cost));
  const found = [];
  for (let i = points.length - 1; i >= 0; i--) { found[i] = [points[i][0], points[i][1] + shifts[k]]; k = back[i][k]; }
  return found;
}
function boats() {
  const easts = [];
  for (let east = reach[0]; east <= reach[1]; east += step) easts.push(east);
  const middle = smooth(easts.map(east => channel(east).middle), 10);
  const line = side => clearOfPiers(easts.map((east, i) => [east, middle[i] + side * lane]));
  const points = [...line(-1), ...line(1).reverse()];
  return { points: [...points, points[0]].map(([east, northing]) => [round(east), round(northing), round(hanWaterY(east))]) };
}

export function movingRoutes() {
  return { fountain: fountain(), trains: trains(), boat: boats() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const made = movingRoutes();
  const blocked = made.boat.points.filter(([east, northing]) => !wet(east, northing) || clearance(east, northing) < 2);
  if (blocked.length) throw new Error('물 밖이거나 교각에 닿는 점 ' + blocked.length + '개: ' + JSON.stringify(blocked.slice(0, 5)));
  writeFileSync(new URL('mapped/moving-routes.json', source), JSON.stringify(made) + '\n');
  console.log('노즐', made.fountain.nozzles.length, made.fountain.tile, made.fountain.at, '선로', made.trains.map(({ line, points, width }) => line + ':' + points.length + ':' + width).join(' '), '뱃길', made.boat.points.length,
    '교각 여유', round(Math.min(...made.boat.points.map(([east, northing]) => clearance(east, northing)))));
}
