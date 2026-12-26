// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
// 상판에 그릴 차선과 상판에 설 가로등·표지판을 상판 높이로 옮긴다. 어느 길이 상판 위의 길인지는 도로망의 층 정보로 미리 가려 적었다(tools/geography/deck-roads.mjs).
import { drain } from '../world-real/steps.js';
import { areaIndex, boxIndex, boxOf } from './area-index.js';
import { deckMarks } from './deck-marks.js';
import { containsPoint } from './polygon-coverage.js';

const inset = .6, aligned = Math.cos(Math.PI / 9), dm = value => Math.round(value * 10), key = ([x, z]) => dm(x) + ',' + dm(z);

/** 상판에 그릴 차선 줄기. 도로망에서 만든 것이 있으면 그것을, 없으면 상판 폭으로 어림한 것을 쓴다. */
export const deckLanes = deck => deck.laneLines ??= deckMarks(deck.middles);

// 갈래 2와 3은 이웃 조각이 그리는 줄기다. 자리만 알고 그리지 않는다.
const unpack = ([width, kind, ...at]) => ({ widthM: width / 10, oneway: kind % 2 === 1, ...kind > 1 && { elsewhere: true }, stops: [0, 0], path: Array.from({ length: at.length / 2 }, (_, i) => [at[i * 2] / 10, at[i * 2 + 1] / 10]) });

/** 두 방향이 함께 지나는 상판에서 두 방향의 경계. 상판의 폭 [low, high]를 차로 수로 나눈다. 가는 방향이 오른쪽(high)이다.
 * 도로망의 선은 상판과 몇 m 어긋나 있어 선의 위치로 정하지 않는다. 차로 수가 없는 본선은 곁의 본선과 같다고 보고, 연결로는 한 차로로 센다(한쪽에 연결로만 있을 때). */
export function parting(low, high, ours, theirs) {
  const through = list => list.filter(({ link }) => !link);
  // 양쪽에 본선이 있으면 곁에 붙는 연결로는 세지 않는다. 연결로의 차로는 바깥에 붙어 중앙선을 옮기지 않는다.
  if (through(ours).length && through(theirs).length) [ours, theirs] = [through(ours), through(theirs)];
  const main = Math.max(0, ...[...ours, ...theirs].filter(({ link }) => !link).map(({ lanes }) => lanes)) || 3, count = list => list.reduce((sum, { lanes, link }) => sum + (lanes || (link ? 1 : main)), 0);
  const a = count(ours), b = count(theirs);
  return a && b ? low + (high - low) * b / (a + b) : (low + high) / 2;
}

/** 꺾은선에서 점에 가장 가까운 자리: 거리, 그 자리, 구간의 방향. */
function nearest(path, x, z, best = { away: Infinity }) {
  for (let i = 1; i < path.length; i++) {
    const ax = path[i - 1][0], az = path[i - 1][1], bx = path[i][0], bz = path[i][1];
    // 구간의 상자가 이미 찾은 자리보다 멀면 거리를 재지 않는다.
    const outX = Math.max(Math.min(ax, bx) - x, 0, x - Math.max(ax, bx)), outZ = Math.max(Math.min(az, bz) - z, 0, z - Math.max(az, bz));
    if (outX * outX + outZ * outZ > best.away * best.away * (1 + 1e-9)) continue;
    const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
    if (!length) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length ** 2)), px = ax + dx * t, pz = az + dz * t, away = Math.hypot(x - px, z - pz);
    if (away < best.away) best = { away, x: px, z: pz, dx: dx / length, dz: dz / length };
  }
  return best;
}

/** 차선 안에 선 시설인지. 두 방향의 가운데 1m는 분리대 자리다. */
const inLanes = (deck, x, z) => deckLanes(deck).some(({ path, widthM, oneway }) => { const { away } = nearest(path, x, z); return away < widthM / 2 - .3 && (oneway || away > 1); });

/** 상판에 설 시설의 자리와 방향. 기록이 상판 테두리 밖이거나 난간에 걸리거나 차선 안이면 난간 안쪽으로 옮긴다. 차선 안이고 난간이 8m보다 먼데 5m 안에 중앙선이 있으면 중앙선으로 옮긴다. 팔은 차도를 본다. */
export function standOn(deck, item) {
  let [x, z] = item.point;
  const edge = [deck.ring, ...deck.holes ?? []].reduce((best, ring) => nearest(ring, x, z, best), undefined), within = containsPoint(deck, [x, z]), amid = within && edge.away >= inset && inLanes(deck, x, z);
  const middle = amid && edge.away >= 8 ? deckLanes(deck).reduce((best, { path, oneway }) => oneway ? best : nearest(path, x, z, best), { away: Infinity }) : undefined;
  if (middle?.away < 5) ({ x, z } = middle);
  else if (!within || edge.away < inset || amid) {
    const side = [1, -1].find(sign => containsPoint(deck, [edge.x - edge.dz * sign * inset, edge.z + edge.dx * sign * inset]));
    if (side) { x = edge.x - edge.dz * side * inset; z = edge.z + edge.dx * side * inset; }
  }
  const road = deckLanes(deck).reduce((best, { path }) => nearest(path, x, z, best), { away: Infinity });
  let toRoad = item.toRoad;
  if (road.away > 1 && road.away < Infinity) toRoad = [(road.x - x) / road.away, (road.z - z) / road.away];
  return { ...item, point: [x, z], y: deck.deckY, across: deck.widthM, ...toRoad && { toRoad } };
}

/** 상판이 싣는 차선을 땅에서 걷는다. 상판 밑을 나란히 지나는 땅 위 길의 차선은 남긴다. */
function* liftPaintSteps(roads, decks, carried) {
  const over = areaIndex(decks), boxes = decks.map(deck => boxOf(deck));
  // 상판 밑을 지나는 구간만 본다.
  const ground = boxIndex(roads.filter(road => !carried.has(road)).flatMap(({ centerlines = [], widthM = 6 }) => centerlines.flatMap(line => line.slice(1).map((b, i) => { const a = line[i], half = widthM / 2 + 1.5; return [Math.min(a[0], b[0]) - half, Math.min(a[1], b[1]) - half, Math.max(a[0], b[0]) + half, Math.max(a[1], b[1]) + half, [a, b], half]; }))).filter(([w, n, e, s]) => boxes.some(box => w <= box[2] && e >= box[0] && n <= box[3] && s >= box[1])));
  const lifted = (a, b) => {
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, deck = over(x, z);
    if (!deck) return false;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, along = ({ dx, dz }) => Math.abs((b[0] - a[0]) * dx + (b[1] - a[1]) * dz) / length > aligned;
    // 폭의 절반에 견준 거리. 상판의 줄기와 땅 위 길이 겹쳐 보이면 가운데에 더 가까운 길의 차선이다.
    const share = deckLanes(deck).reduce((best, { path, widthM }) => { const at = nearest(path, x, z), half = widthM / 2 + 2; return at.away < half && along(at) ? Math.min(best, at.away / half) : best; }, Infinity);
    if (share === Infinity) return false;
    return !ground(x, z).some(([, , , , line, half]) => { const at = nearest(line, x, z); return at.away < half && at.away / half <= share && along(at); });
  };
  /** 상판에 오르지 않은 부분만 남긴 줄들. 그대로면 원래 줄이다. */
  const kept = points => {
    const pieces = [];
    let run, whole = true;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)), at = k => k === n ? b : k ? [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n] : a;
      for (let k = 0; k < n; k++) {
        if (lifted(at(k), at(k + 1))) { run = undefined; whole = false; continue; }
        if (!run) pieces.push(run = [at(k)]);
        else if (k) run.pop();
        run.push(at(k + 1));
      }
    }
    return whole ? [points] : pieces;
  };
  /** 줄의 상자가 상판의 상자와 겹치는지. */
  const touched = points => { const [w, n, e, s] = boxOf({ ring: points }); return boxes.some(box => w <= box[2] && e >= box[0] && n <= box[3] && s >= box[1]); };
  yield;
  let looked = 0;
  const liftMark = mark => {
    if (!touched(mark.points)) return [mark];
    looked += 8;
    if (mark.type === 'fill' || mark.type === 'text') { const [a, b] = [mark.points[0], mark.points[mark.type === 'fill' ? mark.points.length >> 1 : 1]]; return b && lifted(a, b) ? [] : [mark]; }
    const pieces = kept(mark.points);
    return pieces[0] === mark.points ? [mark] : pieces.map(points => ({ ...mark, points }));
  };
  for (const road of roads) {
    if (road.markings?.length) {
      const left = [];
      for (const mark of road.markings) {
        left.push(...liftMark(mark));
        // 긴 다리의 길 하나에는 상판에 걸친 줄이 수백 개다.
        if (++looked > 200) { looked = 0; yield; }
      }
      road.markings = left;
    }
    if (road.middles?.length) road.middles = road.middles.flatMap(middle => {
      const pieces = touched(middle.path) ? kept(middle.path) : [middle.path];
      return pieces[0] === middle.path ? [middle] : pieces.map(path => ({ ...middle, path, stops: [path[0] === middle.path[0] ? middle.stops[0] : 0, path.at(-1) === middle.path.at(-1) ? middle.stops[1] : 0] }));
    });
  }
}

/** 조각의 다리를 정리한 다음에 부른다(withBridges). */
export const withDeckRoads = (...args) => drain(deckRoadSteps(...args));

export function* deckRoadSteps(data, { marks = {}, over = [], stands = {}, raised = [], gone = [] } = {}) {
  for (const deck of data.mobility.bridges.concat(data.edge?.bridges ?? [])) if (marks[deck.id]) deck.laneLines = marks[deck.id].map(unpack);
  const decks = data.mobility.bridges.concat(data.edge?.bridges ?? []).filter(deck => deck.ring?.length > 3 && deckLanes(deck).length);
  const ids = new Set(over.map(id => 'osm/way/' + id)), carried = new Set(data.mobility.roads.filter(road => ids.has(road.sourceId ?? String(road.id).replace(/:\d+$/, ''))));
  yield;
  if (decks.length) yield* liftPaintSteps(data.mobility.roads, decks, carried);
  const spots = new Map(), byId = new Map(data.mobility.bridges.concat(data.edge?.bridges ?? []).map(deck => [deck.id, deck])), lost = new Set();
  for (const [id, at] of Object.entries(stands)) for (let i = 0; i < at.length; i += 2) spots.set(at[i] + ',' + at[i + 1], byId.get(id));
  for (let i = 0; i < gone.length; i += 2) lost.add(gone[i] + ',' + gone[i + 1]);
  const high = new Map();
  for (let i = 0; i < raised.length; i += 8) { const [x, z, px, pz, y, dx, dz, across] = raised.slice(i, i + 8); high.set(x + ',' + z, { point: [px / 10, pz / 10], y: y / 10, toRoad: [dx / 100, dz / 100], across: across / 10 }); }
  if (!spots.size && !lost.size && !high.size) return data;
  // 물 면을 다시 만들어 땅이 된 자리의 것은 지우지 않는다.
  const wet = lost.size ? areaIndex(data.surface.water) : undefined;
  const settle = list => list?.flatMap(item => {
    if (item.role && !item.role.endsWith('sign')) return [item];
    const at = key(item.point), deck = spots.get(at);
    return deck ? [standOn(deck, item)] : high.has(at) ? [{ ...item, ...high.get(at) }] : lost.has(at) && wet(...item.point) ? [] : [item];
  });
  if (data.street) { data.street.lamps = settle(data.street.lamps); data.street.signals = settle(data.street.signals); }
  return data;
}
