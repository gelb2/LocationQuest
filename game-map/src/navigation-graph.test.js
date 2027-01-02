// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { argosPlans } from './battle/argos-plans.js';
import { decodeRoads } from './battle/navigation-data.js';
import { cityGraph, roadOrigin, routeDistanceOnly, routeLegs } from './battle/navigation-graph.js';
import { epsg5186 } from './mapped/tile-index.js';

const graph = (nodes, links) => cityGraph({ nodes: nodes.flat(), links: links.flat() });

function sceneDistance(paths, [dx, dz], from) {
  let metres = 0;
  for (const path of paths) for (const [x, z] of path) {
    const at = [x + dx, z + dz];
    metres += Math.hypot(at[0] - from[0], at[1] - from[1]);
    from = at;
  }
  return metres;
}

test('소수 좌표로 이은 도로의 양 끝과 거리를 보존한다', () => {
  const from = [0.2, 0], to = [0.9, 0];
  const net = graph([from, to], [[0, 1, 0]]);
  assert.deepEqual([...net.nodes], [...from, ...to]);
  const { paths, metres } = routeLegs(net, from, [to]);
  assert.equal(metres, 0.7);
  assert.equal(paths.length, 1);
  assert.equal(paths[0].length, 2);
  const [start, [x, z]] = paths[0];
  assert.deepEqual(start, from);
  assert.ok(Math.hypot(x - to[0], z - to[1]) <= Number.EPSILON);
});

test('공간 검색과 탐색의 동점은 도로 순서를 따르고 금지 원을 돌아간다', () => {
  const parallel = graph([[0, 10], [100, 10], [0, 30], [100, 30]], [[2, 3, 0], [0, 1, 0]]);
  assert.deepEqual(roadOrigin(parallel, [30, 20]), [30, 30]);

  const nodes = [[-40, 0], [0, 0], [50, 30], [50, -30], [100, 0], [140, 0]];
  const north = [[1, 2, 0], [2, 4, 0]], south = [[1, 3, 0], [3, 4, 0]];
  const from = [-30, 0], stops = [[135, 0]];
  const expected = z => ({ paths: [[from, [0, 0], [50, z], [100, 0], [135, 0]]], metres: 181.61903789690598 });
  for (const [first, second, z] of [[north, south, 30], [south, north, -30]]) {
    const net = graph(nodes, [[0, 1, 0], [4, 5, 0], [1, 1, 0], ...first, ...second]);
    assert.deepEqual(routeLegs(net, from, stops), expected(z));
    assert.deepEqual(routeLegs(net, from, stops, [[50, 30, 5]]), expected(-30));
    assert.deepEqual(routeLegs(net, from, stops), expected(z));
  }
});

test('물길의 1500m 비용, 끊긴 다리, 같은 도로의 투영점을 보존한다', () => {
  const nodes = [[-20, 0], [0, 0], [100, 0], [120, 0], [0, 700], [100, 700], [0, 800], [100, 800]];
  const from = [-20, 0], stops = [[120, 0]], ends = [[0, 1, 0], [2, 3, 0]];
  const net = (kind, a, b) => graph(nodes, [...ends, [1, 2, kind], [1, a, 0], [a, b, 1], [b, 2, 0]]);
  const dry = { paths: [[from, [0, 0], [0, 700], [100, 700], [100, 0], [120, 0]]], metres: 1540 };
  const direct = { paths: [[from, [0, 0], [100, 0], [120, 0]]], metres: 140 };
  const ring = [[38, -6], [62, -6], [62, 6], [38, 6]];
  assert.deepEqual(routeLegs(net(2, 4, 5), from, stops), dry);
  assert.deepEqual(routeLegs(net(2, 6, 7), from, stops), direct);
  assert.deepEqual(routeLegs(net(1, 4, 5), from, stops, [], [ring]), dry);
  assert.deepEqual(routeLegs(net(3, 4, 5), from, stops, [], [ring]), direct);
  assert.deepEqual(routeLegs(net(1, 4, 5), [-10.5, 0.25], [[-5.125, -1]]), {
    paths: [[[-10.5, 0], [-5.125, 0]]], metres: 5.625,
  });
});

test('경유지 반경에서 자른 좌표로 다음 구간을 시작하고 거리만 재어도 같은 값을 낸다', () => {
  const net = graph([[0, 0], [100, 0], [180, 60], [260, 60]], [[0, 1, 0], [1, 2, 0], [2, 3, 0]]);
  const from = [11.125, -7.5], stops = [[100, 12, 28], [202, 72, 38], [255, 55], [260, 60, 12]];
  const paths = [
    [[11.125, 0], [75.81322675510437, 0]],
    [[75.81322675510437, 0], [100, 0], [170.38044127961183, 52.78533095970886]],
    [[170.38044127961183, 52.785330959708865], [180, 60], [255, 60]],
    [[255, 60]],
  ];
  assert.deepEqual(routeLegs(net, from, stops), { paths, metres: 271.375 });
  const grid = [500000.75, -201001.2], scene = [from[0] + grid[0], from[1] + grid[1]];
  const distance = order => routeDistanceOnly(net, from, order, [], [], grid, scene);
  assert.equal(distance(stops), sceneDistance(paths, grid, scene));
  assert.equal(distance([...stops, [5000, 5000]]), null);
  assert.equal(distance([]), 0);
  assert.deepEqual(routeLegs(net, from, [...stops, [5000, 5000]]), { paths, metres: null });
});

test('서울 세 길의 모든 좌표와 거리, 반복 탐색에서 같은 작업 배열을 쓴다', () => {
  const file = new URL('../public/cities/seoul/navigation/roads.bin.gz', import.meta.url);
  const roads = decodeRoads(gunzipSync(readFileSync(file))), net = cityGraph(roads), [west, north] = roads.grid;
  const { plans } = argosPlans({ point(lon, lat) {
    const [x, y] = epsg5186(lon, lat);
    return [x - west, north - y];
  } });
  const from = roadOrigin(net, plans[0].stops[0].at);
  assert.deepEqual(from, [-11035.424024162934, -827.5803621719434]);
  assert.equal(net.nodes, roads.nodes);
  assert.equal(net.links, roads.links);
  for (const array of [net.nodes, net.links, net.starts, net.targets, net.edges, net.spatialCells.starts, net.spatialCells.refs]) assert.ok(array instanceof Int32Array);
  assert.ok(net.lengths instanceof Float64Array);
  // 기존 도로망 구현에서 세 경로의 좌표 전체와 실수 거리값을 기록한 값이다. 세 번째 길은 2027-01-02 고가 도형 수정(0.38m 짧아짐)과 합류부·램프 폭 수정(0.57m 길어짐)으로 다시 적었다. 2027-01-03 둑 자리가 없는 고가 끝을 길 높이로 내리고 묻힌 상판 밑을 파서 서쪽 구간이 바뀌어(221.47m 짧아짐) 다시 적었다.
  const golden = [
    [21028.504944012486, '9e4afa2841e75990756537117e59cc64c1bfae5a924e09d96dfcaa49ce7200f4'],
    [24078.98221246731, '61460eb20a083c359fe78ef69c07b4306135fc4cb647847e5c56b6972affdb9e'],
    [77312.46658266282, '2eb99e3135fb3371fdb95f56ff51b5f229c381b6426827da974650e2d43d50c5'],
  ];
  const order = plans.map(({ stops }) => stops.slice(1).map(({ at, tier, radiusM }) => [...at, tier === 'CORE' ? 0 : radiusM]));
  const { search } = net;
  const buffers = () => [search.dist, search.prev, search.seen, search.came, search.chain, search.heap.ids, search.heap.ranks].map(array => array.buffer);
  const check = i => {
    const { paths, metres } = routeLegs(net, from, order[i]);
    const [expected, hash] = golden[i];
    assert.equal(metres, expected);
    assert.equal(createHash('sha256').update(JSON.stringify(paths)).digest('hex'), hash);
    const grid = [21754.25, 912.3], scene = [from[0] + grid[0], from[1] + grid[1]];
    assert.equal(routeDistanceOnly(net, from, order[i], [], [], grid, scene), sceneDistance(paths, grid, scene));
  };
  for (let i = 0; i < order.length; i++) check(i);
  const warm = buffers();
  search.seenStamp = 0xffffffff;
  check(2);
  assert.equal(search.seenStamp, order[2].length * 2);
  for (const i of [1, 0, 2, 0]) check(i);
  buffers().forEach((buffer, i) => assert.equal(buffer, warm[i]));
});
