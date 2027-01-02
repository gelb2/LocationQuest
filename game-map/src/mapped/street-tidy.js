// 정본: [해가 다른 거리 기록 맞추기](../../../design/TERRAIN-DATA-CANON.md#해가-다른-거리-기록-맞추기)
// 차선·횡단보도(2021), 가로수(2026), 지금의 OSM 길은 조사한 해가 다르다. 어긋난 표시와 물건을 조각을 열 때 한 번 맞춘다.
import { areaIndex, boxIndex } from './area-index.js';
import { roadIsFootpath } from './road-roles.js';
import { settleAxes } from './signal-clock.js';

const directions = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);

/** 횡단보도 줄무늬(road-marks.js 의 zebra)의 절반 이상이 교통섬·광장 위이고 포장 기록의 차도 밖이면 칠하지 않는다. 길 찾기에는 남는다. */
function onIsland({ center, axis, lengthM }, island, paved) {
  if (!axis || !(lengthM >= 1.5)) return false;
  let stripes = 0, over = 0;
  for (let offset = -lengthM / 2 + .25; offset + .45 <= lengthM / 2; offset += .95) {
    const x = center[0] + axis[0] * (offset + .22), z = center[1] + axis[1] * (offset + .22);
    stripes++;
    if (island(x, z) && !paved(x, z)) over++;
  }
  return over > 0 && over * 2 >= stripes;
}

const lengthOf = points => points.reduce((sum, [x, z], i) => i ? sum + Math.hypot(x - points[i - 1][0], z - points[i - 1][1]) : 0, 0);

/** 선의 시작에서 `run` m 간 자리. */
function pointAt(points, run) {
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], length = Math.hypot(bx - ax, bz - az);
    if (run <= length || i === points.length - 1) {
      const t = length ? Math.max(0, Math.min(1, run / length)) : 0;
      return [ax + (bx - ax) * t, az + (bz - az) * t];
    }
    run -= length;
  }
  return points[0];
}

/** `from` 에서 `to` 까지의 토막. 사이의 꺾인 점은 그대로 둔다. */
function slice(points, from, to) {
  const piece = [pointAt(points, from)];
  let run = 0;
  for (let i = 1; i < points.length - 1; i++) {
    run += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    if (run > from + .01 && run < to - .01) piece.push(points[i]);
  }
  piece.push(pointAt(points, to));
  return piece;
}

const crossed = new Set(['dashed', 'bus', 'median']);
const steep = Math.sin(25 * Math.PI / 180);
const guide = 60, opening = 12;

/** 선분 두 개가 만나는 자리의 첫 선분 위 비율. 25도보다 눕거나 만나지 않으면 undefined. */
function meet(a, b) {
  const ux = a.bx - a.ax, uz = a.bz - a.az, vx = b.bx - b.ax, vz = b.bz - b.az, cross = ux * vz - uz * vx;
  if (Math.abs(cross) < steep * a.length * b.length) return undefined;
  const t = ((b.ax - a.ax) * vz - (b.az - a.az) * vx) / cross, s = ((b.ax - a.ax) * uz - (b.az - a.az) * ux) / cross;
  if (t < 0 || t > 1 || s < 0 || s > 1) return undefined;
  // 끝끼리 이어 놓은 두 선은 가로지르는 것이 아니다.
  const inside = (line, run) => run > .5 && run < line.total - .5;
  return inside(a, a.start + t * a.length) && inside(b, b.start + s * b.length) ? t : undefined;
}

/** 교차로를 가로지르는 유도선(차선과 같은 `dashed` 로 적혀 있다)을 지우고, 긴 차선은 교차하는 자리를 비운다. */
function* dashedCuts(roads, replaced) {
  const segments = [], dashed = [];
  let looked = 0;
  for (const road of roads) for (const mark of road.markings ?? []) {
    if (mark.deck || !crossed.has(mark.type)) continue;
    const total = lengthOf(mark.points), own = [];
    let start = 0;
    for (let i = 1; i < mark.points.length; i++) {
      const [ax, az] = mark.points[i - 1], [bx, bz] = mark.points[i], length = Math.hypot(bx - ax, bz - az);
      const segment = { mark, ax, az, bx, bz, length, start, total };
      start += length;
      segments.push(segment);
      own.push(segment);
    }
    if (mark.type === 'dashed') dashed.push({ mark, total, own });
  }
  const near = boxIndex(segments.map(each => [Math.min(each.ax, each.bx), Math.min(each.az, each.bz), Math.max(each.ax, each.bx), Math.max(each.az, each.bz), each]));
  yield;
  for (const { mark, total, own } of dashed) {
    if (++looked % 8 === 0) yield;
    const at = [];
    for (const segment of own) {
      // 선분이 지나는 칸마다 찾는다. 칸(24m)보다 촘촘한 20m 간격이다.
      const seen = new Set(), steps = Math.max(1, Math.ceil(segment.length / 20));
      for (let step = 0; step <= steps; step++) {
        const t = step / steps;
        for (const [, , , , other] of near(segment.ax + (segment.bx - segment.ax) * t, segment.az + (segment.bz - segment.az) * t)) {
          if (other.mark === mark || seen.has(other)) continue;
          seen.add(other);
          const hit = meet(segment, other);
          if (hit !== undefined) at.push(segment.start + hit * segment.length);
        }
      }
    }
    if (!at.length) continue;
    const pieces = [];
    if (total > guide) {
      let from = 0;
      for (const run of at.sort((a, b) => a - b)) {
        if (run - opening - from >= 1) pieces.push({ ...mark, points: slice(mark.points, from, run - opening) });
        from = Math.max(from, run + opening);
      }
      if (total - from >= 1) pieces.push({ ...mark, points: slice(mark.points, from, total) });
    }
    replaced.set(mark, pieces);
  }
}

/** 노란 연석선은 지금의 차도 가장자리에서 3m(30m를 넘는 기록은 6m) 안에 있어야 한다. 옛 연석을 따라 남은 토막은 지운다. */
function* yellowCuts(roads, carriageway, decks, replaced) {
  let last = 0, looked = 0;
  function edge(x, z, reach) {
    const on = carriageway(x, z);
    for (let turn = 0; turn < 16; turn++) {
      const way = (last + turn) % 16, [dx, dz] = directions[way];
      for (let r = .5; r <= reach; r += .5) if (carriageway(x + dx * r, z + dz * r) !== on) { last = way; return true; }
    }
    return false;
  }
  for (const road of roads) for (const mark of road.markings ?? []) {
    if (mark.deck || mark.type !== 'yellow' || mark.trimmed) continue;
    const total = lengthOf(mark.points), reach = total <= 30 ? 3 : 6, runs = [];
    for (let run = 0; ; run = Math.min(total, run + 2)) {
      if (++looked % 8 === 0) yield;
      const [x, z] = pointAt(mark.points, run);
      runs.push([run, Boolean(decks(x, z)) || edge(x, z, reach)]);
      if (run >= total) break;
    }
    if (runs.every(([, good]) => good)) continue;
    const pieces = [];
    for (let i = 0; i < runs.length; i++) {
      if (!runs[i][1]) continue;
      let end = i;
      while (runs[end + 1]?.[1]) end++;
      // 잘라 낸 토막에는 적어 둔다. 짧아진 토막을 30m 이하의 거리(3m)로 다시 재면 더 잘린다.
      if (runs[end][0] - runs[i][0] >= 6) pieces.push({ ...mark, points: slice(mark.points, runs[i][0], runs[end][0]), trimmed: true });
      i = end;
    }
    replaced.set(mark, pieces);
  }
}

/** 점에서 선분까지의 거리. */
function distance(x, z, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, square = dx * dx + dz * dz, t = square ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / square)) : 0;
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

/** 가로수 한 그루: 그대로(받은 행), 옮긴 행, 없음(undefined). */
function treeAt(row, { painted, pits, carriageway, built, median, inLane }) {
  if (row.source !== 'street_trees') return row;
  const [x, z] = row.point;
  if (painted(x, z)) return undefined;
  if (pits(x, z) || !(carriageway.osm(x, z) || inLane(x, z))) return row;
  let best;
  for (const [dx, dz] of directions) {
    for (let r = .25; r <= 3; r += .25) {
      if (carriageway(x + dx * r, z + dz * r)) continue;
      const point = [Math.round((x + dx * (r + .6)) * 100) / 100, Math.round((z + dz * (r + .6)) * 100) / 100];
      if ((!best || r < best.r) && !carriageway(...point) && !painted(...point) && !built(...point)) best = { r, point };
      break;
    }
  }
  if (best) return { ...row, point: best.point };
  return median(x, z) ? row : undefined;
}

/** 선들에서 `reach` m 안인지 찾는 색인. */
function lineReach(lines, reach) {
  const parts = lines.flatMap(points => points.slice(1).map((b, i) => [points[i], b]));
  const near = boxIndex(parts.map(([a, b]) => [Math.min(a[0], b[0]) - reach, Math.min(a[1], b[1]) - reach, Math.max(a[0], b[0]) + reach, Math.max(a[1], b[1]) + reach, a, b]));
  return (x, z) => near(x, z).some(([, , , , a, b]) => distance(x, z, a, b) <= reach);
}

// 지하철 출입구 모형(street-fixtures.js 의 subwayEntrance)은 길을 따라 6.2m, 길에서 물러나는 쪽으로 3.4m다.
const halfAlong = 3.1, halfAway = 1.7;

function entranceAt(row, { painted, carriageway, built, things }) {
  const [dx, dz] = row.toRoad ?? [0, 1], length = Math.hypot(dx, dz) || 1, away = [dx / length, dz / length], along = [away[1], -away[0]];
  const covers = (slide, test) => {
    for (let u = -halfAlong; u <= halfAlong + .01; u += .62) for (let v = -halfAway; v <= halfAway + .01; v += .68) {
      if (test(row.point[0] + along[0] * (u + slide) + away[0] * v, row.point[1] + along[1] * (u + slide) + away[1] * v)) return true;
    }
    return false;
  };
  if (!covers(0, painted)) return row;
  const taken = (x, z) => painted(x, z) || carriageway(x, z) || built(x, z);
  // 8m 안의 빈자리 가운데 나무·가로등·표지가 가장 적게 겹치는 가장 가까운 곳.
  const overlaps = slide => things.filter(([x, z]) => {
    const dx = x - row.point[0], dz = z - row.point[1];
    return Math.abs(dx * along[0] + dz * along[1] - slide) <= halfAlong && Math.abs(dx * away[0] + dz * away[1]) <= halfAway;
  }).length;
  let best, least = Infinity;
  for (let step = .5; step <= 8 && least; step += .5) for (const slide of [step, -step]) {
    if (covers(slide, taken)) continue;
    const count = overlaps(slide);
    if (count < least) [best, least] = [slide, count];
  }
  return best === undefined ? row : { ...row, point: [0, 1].map(k => Math.round((row.point[k] + along[k] * best) * 100) / 100) };
}

/** 조각의 거리 기록을 서로 맞춘다. 받은 행은 고치지 않고 바뀐 것만 새로 만든다. 두 번 걸어도 결과가 같다. */
export function* tidyStreetSteps(data) {
  const { street, mobility, edge } = data, surfaces = street.roadSurfaces ?? [];
  // 신호의 축은 포장 기록이 없어도 맞춘다. 2D·3D와 교통이 같은 방향을 읽는다.
  if (street.signals) street.signals = settleAxes(street.signals);
  // 포장 기록이 없는 곳에서는 어긋남을 가릴 수 없다.
  if (!surfaces.length) return data;
  const sidewalks = surfaces.filter(({ role }) => role === 'sidewalk');
  const island = areaIndex(sidewalks.filter(({ id }) => id?.includes('/square/')));
  yield;
  const paved = areaIndex(surfaces.filter(({ role }) => role !== 'sidewalk'));
  yield;
  const unpaint = list => list?.map(row => !row.unpainted && onIsland(row, island, paved) ? { ...row, unpainted: true } : row);
  if (street.crosswalks) street.crosswalks = unpaint(street.crosswalks);
  if (edge?.crosswalks) edge.crosswalks = unpaint(edge.crosswalks);
  yield;

  // 차도: 포장 기록의 차도와, 보도 기록이 덮지 않은 OSM 길의 폭. 포장 기록으로만 칠하는 길(recorded)과 블록 골목의 폭은 화면에 차도로 그리지 않는다.
  const lanes = (mobility.roads ?? []).filter(road => road.ring?.length > 3 && !road.recorded && !road.block && !roadIsFootpath(road));
  const ribbon = areaIndex(lanes);
  yield;
  const footway = areaIndex(sidewalks);
  const osm = (x, z) => Boolean(ribbon(x, z)) && !footway(x, z);
  const carriageway = (x, z) => Boolean(paved(x, z)) || osm(x, z);
  carriageway.osm = osm;
  yield;

  const replaced = new Map();
  yield* dashedCuts(mobility.roads ?? [], replaced);
  yield* yellowCuts(mobility.roads ?? [], carriageway, areaIndex(mobility.bridges ?? []), replaced);
  if (replaced.size) {
    for (const road of mobility.roads) {
      if (road.markings?.some(mark => replaced.has(mark))) road.markings = road.markings.flatMap(mark => replaced.get(mark) ?? [mark]);
    }
  }
  yield;

  const painted = areaIndex([...street.crosswalks ?? [], ...edge?.crosswalks ?? []].filter(row => !row.unpainted));
  yield;
  const built = areaIndex([...data.structures.buildings, ...edge?.buildings ?? []]);
  yield;
  const pits = areaIndex(surfaces.filter(({ id }) => id?.startsWith('street_objects/ngii-fill/')));
  const medians = [];
  for (const road of mobility.roads ?? []) for (const mark of road.markings ?? []) {
    if (mark.type === 'median') for (let i = 1; i < mark.points.length; i++) medians.push([mark.points[i - 1], mark.points[i]]);
  }
  const medianNear = boxIndex(medians.map(([a, b]) => [Math.min(a[0], b[0]) - 2.5, Math.min(a[1], b[1]) - 2.5, Math.max(a[0], b[0]) + 2.5, Math.max(a[1], b[1]) + 2.5, a, b]));
  const median = (x, z) => medianNear(x, z).some(([, , , , a, b]) => distance(x, z, a, b) <= 2.5);
  // 포장 기록으로만 칠하는 길(recorded)은 폭이 없으므로, 그 포장(ngii-road)에서는 선에 붙은 가로수만 차로에 선 것으로 본다.
  const recordedPaving = areaIndex(surfaces.filter(({ id, role }) => role !== 'sidewalk' && id?.startsWith('street_objects/ngii-road/')));
  const laneLine = lineReach((mobility.roads ?? []).flatMap(road => (road.markings ?? []).filter(mark => !mark.deck && (mark.type === 'dashed' || mark.type === 'bus')).map(mark => mark.points)), 1);
  yield;
  const centreLine = lineReach((mobility.roads ?? []).filter(road => !roadIsFootpath(road) && !road.block).flatMap(road => road.centerlines ?? []), 1.5);
  const inLane = (x, z) => Boolean(recordedPaving(x, z)) && !footway(x, z) && (laneLine(x, z) || (centreLine(x, z) && !median(x, z)));
  const places = { painted, pits, carriageway, built, median, inLane };
  yield;
  for (const holder of [data.vegetation, edge]) {
    if (!holder?.trees) continue;
    const kept = [];
    let looked = 0, changed = false;
    for (const row of holder.trees) {
      if (++looked % 16 === 0) yield;
      const made = treeAt(row, places);
      changed ||= made !== row;
      if (made) kept.push(made);
    }
    if (changed) holder.trees = kept;
    yield;
  }
  if (street.signals?.some(({ role }) => role === 'subway_entrance')) {
    places.things = [data.vegetation?.trees, edge?.trees, street.lamps, edge?.lamps, street.signals.filter(({ role }) => role !== 'subway_entrance')].flatMap(list => list ?? []).map(({ point }) => point);
    street.signals = street.signals.map(row => row.role === 'subway_entrance' ? entranceAt(row, places) : row);
  }
  return data;
}

/** 한 번에 맞춘다. 평면도 작업자와 2D 지도가 쓴다. */
export function withTidyStreets(data) {
  const steps = tidyStreetSteps(data);
  while (!steps.next().done);
  return data;
}
