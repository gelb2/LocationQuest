// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { createFord, dampLife, disturbedLife, fordBlend, fordDepth, fordDepthAt, fordHold, fordLean, fordPhase, fordSpeed, fordSupport, fordTilt, mayFord, restFord, trackSeats } from './battle/ford.js';
import { decodeRoads, encodeRoads, readRoads } from './battle/navigation-data.js';
import { cityGraph, cityRoute } from './battle/navigation-graph.js';
import { overRing } from './battle/navigation-ring.js';
import { avoidBlock, bridgePoint, clearWay, drivenTrail, nearerNode, sampleLeg, sunkRing, supportedHeight } from './battle/bridge-route.js';

test('상판 모서리의 한 접점 때문에 낮은 차로 쪽으로 차체가 기울거나 떨어지지 않는다', () => {
  const slope = { lasting: true, topAt: (_x, z) => 26 + .05 * z };
  assert.equal(supportedHeight(slope, 0, 4, 23, 26), 26.2);
  assert.equal(supportedHeight(slope, 0, 4, 26.4, 26), 26.4);
  assert.equal(supportedHeight({ lasting: true, deckY: 20 }, 0, 0, 0, 20), 20);
  assert.equal(supportedHeight(undefined, 0, 0, 0, 20), 0);
  assert.equal(supportedHeight({ lasting: false, deckY: 20 }, 0, 0, 0, 20), 20);
});

test('도로망의 긴 직선 중간에서 실제 상판 폭을 따라가고 원래 경유지는 유지한다', () => {
  const source = [[0, 0], [0, -960], [24, -1024]];
  const path = sampleLeg(source);
  assert.equal(path[0], source[0]);
  assert.equal(path.at(-1), source.at(-1));
  assert.equal(source.length, 3);
  assert.ok(path.every(([x, z], i) => !i || Math.hypot(x - path[i - 1][0], z - path[i - 1][1]) <= 32.01));
  const span = { state: 'intact', isDeck: true, lasting: true, deck: {}, deckY: 20, dir: [0, -1], holes: [],
    ring: [[-22, -128], [4, -128], [4, -512], [-22, -512], [-22, -128]] };
  const field = { hanAt: () => true, cellOf: () => [span] };
  assert.deepEqual(bridgePoint(path, 8, { x: 0, y: 20, z: -224 }, field), [-9, -256]);
  assert.equal(bridgePoint(path, 8, { x: 0, y: 4, z: -224 }, field), undefined);
  span.state = 'gone';
  assert.equal(bridgePoint(path, 8, { x: 0, y: 20, z: -224 }, field), undefined);
});

test('같은 자리에서 다리 위는 주행하고 다리 아래 물에서는 도하한다', () => {
  const field = { waterDepth: () => 3.5, deckAt: (x, z, y) => y > 24 && Math.abs(x - 3851) < 8 && z < -1540 };
  assert.equal(fordDepthAt(field, 3851, -1558, 26.1), -1);
  assert.equal(fordDepthAt(field, 3851, -1558, 0.5), 3.5);
  assert.equal(fordDepthAt(field, 3821, -1558, 26.1), 3.5);
});
import { gwangjuPresets, destinationQuery, manualSteering, visitOrder } from './battle/navigation-stops.js';

test('긴 길 복귀 때 길 점 옆의 낮은 경사로를 타고 위를 지나는 고가는 고르지 않는다', () => {
  const deck = points => ({
    isDeck: true, lasting: true, state: 'intact',
    rows: points.map(([x, z, y]) => ({ l: [x - 8.5, z], r: [x + 8.5, z], y })),
  });
  const ramp = deck([[3824.97, -1348.02, 20.07], [3829.78, -1387, 22.23], [3830.99, -1396.75, 22.77]]);
  const high = deck([[3818.51, -1430.06, 28.84], [3818.93, -1397.98, 28.97]]);
  const cross = deck([[3790, -1398, 20], [3840, -1398, 20]]);
  const path = [[3813.6, -1349.1], [3818.6, -1398.1], [3824.6, -1436.1], [3949.6, -2396.1]];
  const field = { hanAt: (_, z) => z < -1540, cellOf: () => [high, cross, ramp] };
  const entry = bridgePoint(path, 0, { x: 3805, y: 20, z: -1280 }, field);
  assert.ok(Math.hypot(entry[0] - 3825, entry[1] + 1348) < 1);
  const next = bridgePoint(path, 1, { x: 3825, y: 20, z: -1348 }, field);
  assert.ok(Math.hypot(next[0] - 3831, next[1] + 1397) < 1);
  assert.equal(bridgePoint(path, 0, { x: 3813, y: 6, z: -1347 }, field), undefined);
  assert.equal(bridgePoint(path, 0, { x: 3813, y: 20, z: -1347 }, { ...field, hanAt: () => false }), undefined);
  ramp.state = 'gone';
  assert.equal(bridgePoint(path, 1, { x: 3825, y: 20, z: -1348 }, field), undefined);
});

test('같은 물가에서 다시 막히면 한 자리의 우회 범위만 넓힌다', () => {
  const bans = [];
  avoidBlock(bans, 3, 3, true);
  assert.deepEqual(bans, [[3, 3, 24]]);
  for (let i = 0; i < 5; i++) avoidBlock(bans, 4, 4, true);
  assert.deepEqual(bans, [[4, 4, 42]]);
  for (let i = 1; i < 6; i++) avoidBlock(bans, 100 * i, 4, false);
  assert.equal(bans.length, 4);
  assert.deepEqual(bans[0], [200, 4, 6]);
});
import { bridgeGrade, withBridges } from './mapped/bridge-grade.js';
import { groundSampler } from './mapped/spatial.js';
import { tileFrame } from './mapped/tile-index.js';

const read = url => readFileSync(new URL(url, import.meta.url));
const coords = path => path.map(p => p.map(n => Math.round(n)));
const graph = (nodes, links) => cityGraph({ nodes: nodes.flat(), links: links.flat() });

test('도로망 압축은 음수 좌표, 물 윤곽과 링크 종류를 보존한다', () => {
  const raw = { grid: [210240, 551040], nodes: [-2, 5, -43, 22], links: [0, 1, 3], water: [[-20, 140, -11, -5, 6, 20]] };
  const decoded = decodeRoads(encodeRoads(raw));
  assert.deepEqual(decoded.grid, raw.grid);
  assert.deepEqual([...decoded.nodes], raw.nodes);
  assert.deepEqual([...decoded.links], raw.links);
  assert.deepEqual(decoded.water.map(ring => [...ring]), raw.water);
  assert.throws(() => decodeRoads(new Uint8Array([128])));
});

test('운영에서 압축이 풀린 서울 도로망과 정적 서버의 gzip 파일이 같은 남산 경로를 낸다', async () => {
  const base = '../public/cities/seoul/';
  const packed = read(base + 'navigation/roads.bin.gz');
  const index = JSON.parse(read(base + 'tiles/index.json'));
  const [east, north] = index.regions.namsan;
  const starts = JSON.parse(read('./battle/starts.json'));
  let expected;
  for (const bytes of [packed, gunzipSync(packed)]) {
    const data = await readRoads(new Response(bytes));
    const [west, top] = data.grid, [x, z] = starts.namsan.at;
    const from = [x + east - west, z + top - north];
    const path = cityRoute(cityGraph(data), from, [from[0] + 1200, from[1] - 1300]);
    assert.ok(path.length > 2);
    if (expected) assert.deepEqual(path, expected);
    expected = path;
  }
  await assert.rejects(readRoads(new Response(null, { status: 404 })));
});

test('시작점이 도로에서 600m 밖이면 가장 가까운 마른 도로부터 탄다', () => {
  const net = graph([[0, 0], [100, 0], [200, 0], [0, 800], [100, 800]], [[0, 1, 0], [1, 2, 0], [3, 4, 2]]);
  const path = cityRoute(net, [60, 900], [175, 0]);
  assert.deepEqual(coords(path), [[60, 0], [100, 0], [175, 0]]);
});

test('상·하행이 갈라진 다리에서는 합친 폭이 아니라 타고 있는 갈래의 가운데를 달린다', () => {
  // 북쪽으로 달린다. 너비 8m와 14m인 두 갈래 사이 9m가 물이고, 두 갈래는 z 0 남쪽에서 붙는다.
  const ring = [[-16, 40], [15, 40], [15, -200], [1, -200], [1, 0], [-8, 0], [-8, -200], [-16, -200], [-16, 40]];
  const span = { isDeck: true, lasting: true, state: 'intact', deck: {}, deckY: 20, dir: [0, 1], ring, holes: [] };
  const field = { hanAt: () => true, cellOf: () => [span], deckAt: () => span };
  const [x] = bridgePoint([[2, -60], [2, -90]], 0, { x: 2, y: 20, z: -40 }, field);
  assert.equal(x, 8);
  const [other] = bridgePoint([[-10, -60], [-10, -90]], 0, { x: -10, y: 20, z: -40 }, field);
  assert.equal(other, -12);
});

test('넓은 상판 안쪽의 길 점은 상판에 붙은 연결로로 옮기지 않고, 가장자리의 점만 가운데로 옮긴다', () => {
  // 한남대교 북쪽의 배치. 폭 26m 상판의 동쪽 가장자리 바깥에 폭 6.5m 연결로가 나란하다.
  const span = { isDeck: true, lasting: true, state: 'intact', deck: {}, deckY: 20, dir: [0, 1], holes: [], ring: [[-13, 0], [13, 0], [13, -400], [-13, -400], [-13, 0]] };
  const ramp = { isDeck: true, lasting: true, state: 'intact', rows: [[0], [-400]].map(([z]) => ({ l: [14, z], r: [20.5, z], y: 20 })) };
  const tank = { x: 17, y: 20, z: -80 }, field = { hanAt: () => true, cellOf: () => [span, ramp], deckAt: () => ({ bridge: ramp }) };
  ramp.bridge = ramp;
  assert.equal(bridgePoint([[6, -100], [6, -130]], 0, tank, field), undefined);
  const edge = bridgePoint([[11, -100], [11, -130]], 0, { ...tank, x: 0 }, { ...field, cellOf: () => [span], deckAt: () => span });
  assert.deepEqual(edge, [0, -100]);
  // 연결로가 더 가까운 가장자리의 점도 상판에 남는다.
  assert.deepEqual(bridgePoint([[11, -100], [11, -130]], 0, tank, field), [0, -100]);
});

test('다리 위에 고가가 겹친 자리에서 고가를 따라가는 점은 그대로 두고, 다리의 점은 고가 밑까지 옮기지 않는다', () => {
  // 성수대교 북쪽의 배치. 폭 19m 다리의 동쪽 절반 위로 폭 17m 고가가 3m 높게 겹친다.
  const bridge = { isDeck: true, lasting: true, state: 'intact', deck: {}, deckY: 25, dir: [0, 1], holes: [], ring: [[-9.5, 0], [9.5, 0], [9.5, -400], [-9.5, -400], [-9.5, 0]] };
  const over = { isDeck: true, lasting: true, state: 'intact', bridge: { strip: { id: 1 } }, rows: [0, -400].map(z => ({ l: [-1, z], r: [16, z], y: 28 })) };
  const field = { hanAt: () => true, cellOf: () => [bridge, over], deckAt: () => undefined };
  const [x] = bridgePoint([[7.5, -100], [7.5, -130]], 0, { x: 7.5, y: 28, z: -80 }, field);
  assert.equal(x, 7.5);
  const [lane] = bridgePoint([[-8, -100], [-8, -130]], 0, { x: -8, y: 25, z: -80 }, field);
  assert.equal(lane, -4);
  over.state = 'collapsing';
  assert.deepEqual(bridgePoint([[-8, -100], [-8, -130]], 0, { x: -8, y: 25, z: -80 }, field), [0, -100]);
});

test('다리를 밟고 있어도 고가를 따라가는 길의 점은 다리로 당기지 않고 고가의 가운데에 둔다', () => {
  // 신림동에서 성수동으로 갈 때 성수대교에 선 전차가 동쪽 바깥의 언주로 고가를 따라 오른다.
  const bridge = { isDeck: true, lasting: true, state: 'intact', deck: {}, deckY: 25, dir: [0, 1], holes: [], ring: [[-9.5, 0], [9.5, 0], [9.5, -400], [-9.5, -400], [-9.5, 0]] };
  const over = { isDeck: true, lasting: true, state: 'intact', bridge: { strip: { id: 1 } }, rows: [0, -400].map(z => ({ l: [-1, z], r: [16, z], y: 26 })) };
  const field = { hanAt: () => true, cellOf: () => [bridge, over], deckAt: () => bridge }, tank = { x: 0, y: 25, z: -70 };
  assert.deepEqual(bridgePoint([[10.5, -100], [10.5, -130]], 0, tank, field), [7.5, -100]);
  // 고가가 전차가 오를 수 없게 높으면 다리에 남는다.
  for (const row of over.rows) row.y = 34;
  assert.deepEqual(bridgePoint([[10.5, -100], [10.5, -130]], 0, tank, field), [0, -100]);
});

test('한남대로 남쪽 차로는 상판으로 오르고 옆의 낮은 길은 높이를 유지한다', () => {
  const base = '../public/cities/seoul/', bank = '-10_4', span = '-10_3';
  const index = JSON.parse(read(base + 'tiles/index.json')), frame = tileFrame(index, 'jung');
  const layer = (id, name) => {
    const [hash] = index.tiles[id].layers[name];
    return JSON.parse(gunzipSync(read(base + 'tiles/' + id + '/' + name + '-' + hash.slice(0, 12) + '.json.gz'))).data;
  };
  const deck = layer(span, 'mobility').bridges.find(deck => deck.sourceId === 'bridges/614');
  const mobility = layer(bank, 'mobility'), settled = JSON.parse(read('./world-real/bridges.json'));
  mobility.bridges.push(...layer(bank, 'edge').bridges);
  const plain = groundSampler(layer(bank, 'elevation'));
  const { level: { 'bridges/614': top }, ramps } = settled[bank];
  const road = bridgeGrade(withBridges({ mobility, street: layer(bank, 'street'), surface: layer(bank, 'surface') }, { ...settled[bank], rise: undefined })).over(plain);
  const [x, z] = frame.middle(bank);
  // 공용 지도는 이 다리를 올려 세운다. 진입로도 올린 높이까지 닿아야 전차가 다리 밑으로 들어가지 않는다.
  assert.equal(settled[span].level['bridges/614'], top);
  assert.ok(top > deck.deckY + 5);
  const lanes = ramps.filter(row => Math.abs(row[3] / 100 + .04 - top) < .01);
  assert.equal(lanes.length, 2);
  for (const lane of lanes) {
    const points = Array.from({ length: (lane.length - 1) / 3 }, (_, i) => lane.slice(1 + i * 3, 4 + i * 3).map(v => v / 100));
    assert.ok(Math.abs(road(points[1][0], points[1][1]) - top) < .15);
    assert.ok(road(...points.at(-1)) < top - 8);
    for (let i = 1; i < points.length; i++) assert.ok(Math.abs(road(...points[i]) - road(...points[i - 1])) < 1.2);
  }
  assert.equal(road(2205 - x, 4375 - z), plain(2205 - x, 4375 - z));
});

test('광주의 네 목적지까지 경안천 시작 자리에서 도로망이 이어진다', () => {
  const raw = decodeRoads(gunzipSync(read('../public/navigation/roads.bin.gz'))), net = cityGraph(raw);
  const index = JSON.parse(read('../public/tiles/index.json')), frame = tileFrame(index, 'gyeongan');
  const starts = JSON.parse(read('./battle/starts.json')), [east, north] = index.regions.gyeongan, [west, top] = raw.grid;
  const point = ([x, z]) => [x + east - west, z + top - north];
  for (const { at, name } of gwangjuPresets(frame, starts)) {
    assert.ok(cityRoute(net, point([-3, -120]), point(at))?.length > 4, name);
  }
});

test('지도와 주소는 방문 순서를 지키고 도시 밖 좌표를 거른다', () => {
  const frame = { point: (lon, lat) => [lon, lat] };
  const stops = destinationQuery('37.2,127.2;37.3,127.1;91,127; ,127;37,1;37.1,127.4', frame, lon => lon > 120, lon => String(lon));
  assert.deepEqual(stops.map(stop => stop.at), [[127.2, 37.2], [127.1, 37.3], [127.4, 37.1]]);
  assert.deepEqual(visitOrder(['목적지', '첫 경유지', '둘째 경유지', '셋째 경유지']), ['첫 경유지', '둘째 경유지', '셋째 경유지', '목적지']);
});

test('이동 마지막 입력 뒤 3초에 자동 조종을 잇고 직접 모드를 유지한다', () => {
  const drive = manualSteering(false);
  assert.equal(drive.active(0, false), false);
  assert.equal(drive.active(2, true), true);
  assert.equal(drive.active(4.999, false), true);
  assert.equal(drive.active(5, false), false);
  drive.lock(true, 5);
  assert.equal(drive.active(100, false), true);
  drive.lock(false, 100);
  assert.equal(drive.active(102.99, false), true);
  assert.equal(drive.active(103, false), false);
});

test('A*는 다리, 1.5km 우회 차이, 끊긴 다리와 한강 다리를 구별한다', () => {
  const nodes = [[-20, 0], [0, 0], [100, 0], [120, 0], [0, 700], [100, 700], [0, 800], [100, 800]];
  const edges = [[0, 1, 0], [2, 3, 0], [1, 2, 2]];
  const route = (nodes, links, bans, breaks) => coords(cityRoute(graph(nodes, links), [-20, 0], [120, 0], bans, breaks));
  assert.ok(route(nodes, [...edges, [1, 4, 0], [4, 5, 1], [5, 2, 0]]).some(p => p[1] === 700));
  assert.ok(route(nodes, [...edges, [1, 6, 0], [6, 7, 1], [7, 2, 0]]).every(p => p[1] === 0));
  const broken = (x, half) => [[x - half, -6], [x + half, -6], [x + half, 6], [x - half, 6]];
  const bridge = [[0, 1, 0], [2, 3, 0], [1, 2, 1], [1, 4, 0], [4, 5, 1], [5, 2, 0]];
  assert.ok(route(nodes, bridge, [], [broken(50, 12)]).some(p => p[1] === 700));
  bridge[2][2] = 3;
  assert.ok(route(nodes, bridge, [], [broken(50, 12)]).every(p => p[1] === 0));
  assert.ok(route(nodes, bridge, [[50, 0, 12]]).some(p => p[1] === 700));
  const spur = graph([[0, 0], [200, 0], [100, 35], [150, 35]], [[0, 1, 0], [2, 3, 0]]);
  assert.deepEqual(coords(cityRoute(spur, [0, 0], [110, 35])).at(-1), [110, 0]);
});

test('상판 위에서 돌아서는 길은 100m 안쪽을 더 도는 길이 있으면 고르지 않는다', () => {
  // 상판을 100m 갔다가 돌아서 나란한 상판으로 내려온다(200m). 땅 위 길은 `round` 의 두 배를 돈다.
  const turns = (round, kind) => coords(cityRoute(graph([[0, -60], [0, 0], [100, 5], [0, 10], [0, 70], [-round, 5]], [[0, 1, 0], [1, 2, kind], [2, 3, kind], [3, 4, 0], [1, 5, 0], [5, 3, 0]]), [0, -60], [0, 70])).some(([x]) => x === 100);
  assert.deepEqual([[130, 1], [130, 3], [170, 1], [130, 0]].map(([round, kind]) => turns(round, kind)), [false, false, true, true]);
});

test('넓은 다리가 끊기면 가운데에서 떨어진 차로로도 건너지 않는다', () => {
  // 청계천 삼일교: 물을 건너는 길이 24m, 폭 44m 인 한 칸이다.
  const ring = [[-275, -5330], [-319, -5332], [-320, -5343], [-318, -5354], [-274, -5353], [-273, -5343]];
  const nodes = [-287, -5326, -287, -5332, -286, -5351, -285, -5361, 400, -5326, 400, -5361];
  const net = cityGraph({ nodes, links: [0, 1, 0, 1, 2, 1, 2, 3, 0, 0, 4, 0, 4, 5, 1, 5, 3, 0] });
  const over = breaks => cityRoute(net, [-287, -5320], [-285, -5365], [], breaks).some(([x]) => x === 400);
  assert.equal(over([]), false);
  assert.equal(over([ring]), true);
  assert.equal(over([ring.map(([x, z]) => [x - 60, z])]), false, '옆 다리는 그대로 쓴다');
});

test('무너진 다리는 물 위만 막고 물가의 길 위에 덮인 상판은 막지 않는다', () => {
  // 세운교처럼 상판이 북쪽 물가의 길을 12m 덮는다. 물은 z 0 에서 20 까지다.
  const deck = { dir: [0, 1], ring: [[-15, -12], [15, -12], [15, 32], [-15, 32], [-15, -12]], holes: [], deckY: 20.3 };
  const field = { water: (_x, z) => z > 0 && z < 20 ? 1 : 0, land: (_x, z) => z > 0 && z < 20 ? 18.3 : 20.2 };
  const ring = sunkRing(deck, field), z = ring.map(p => p[1]);
  assert.ok(Math.min(...z) > -2 && Math.min(...z) < 0 && Math.max(...z) > 20 && Math.max(...z) < 22, z.join());
  assert.equal(overRing([-60, -6], [60, -6], ring), false, '물가의 길은 그대로 달린다');
  assert.equal(overRing([-14, -10], [-14, 30], ring), true, '다리 폭 끝의 차로도 끊긴다');
  assert.equal(sunkRing(deck, { water: () => 0, land: () => 18.9 }), null, '길보다 조금 높은 보행데크는 길을 막지 않는다');
  assert.ok(sunkRing(deck, { water: () => 0, land: () => 14 }), '물이 없어도 깊이 꺼지면 막는다');
});

test('물 앞에서 고른 길목은 차체보다 목적지에 가깝다', () => {
  const at = [-268, -5325, 0, -290, -5340, 0, -286, -5352, 0], point = [-285, -5351], tank = { x: -285.6, z: -5326.4 };
  assert.equal(nearerNode({ at, cost: [17, Infinity, Infinity] }, point, tank), -1);
  assert.equal(nearerNode({ at, cost: [17, 20, Infinity] }, point, tank), 1);
  assert.equal(nearerNode({ at, cost: [17, 20, 200] }, point, tank), 1);
});

test('물속에서 절반 속도로 1.5초 동안 3.5m 잠긴다', () => {
  assert.equal(mayFord(true, false, false, false, true), true);
  assert.equal(mayFord(true, true, false, false, true), false);
  assert.equal(mayFord(true, true, false, true, false), true);
  assert.equal(mayFord(true, false, true, true, true), false);
  const middle = fordPhase(0, true, .75);
  assert.equal(fordBlend(middle), .5);
  assert.equal(fordBlend(fordPhase(middle, true, .75)) * fordDepth, 3.5);
  assert.equal(fordPhase(1, false, 1.5), 0);
  assert.equal(fordSpeed, .5);
});

test('물가의 마른 궤도가 차체를 받치고 흙탕물과 자국이 정해진 시간에 가라앉는다', () => {
  const seats = [[-2, 3], [2, 3], [2, -2]];
  const bank = (x, z) => z > 2 ? 10 + x / 2 : -Infinity;
  assert.equal(fordSupport(seats, 0, 0, 0, 0, 0, bank), 10.83);
  assert.ok(fordSupport(seats, 0, 0, 0, -.15, .15, bank) < 10.83);
  assert.equal(fordSupport(seats, 0, -10, 0, 0, 0, bank), -Infinity);
  assert.equal(disturbedLife(0), 3);
  assert.equal(disturbedLife(4.2), 4.55);
  assert.equal(dampLife, 20);
});

test('한쪽 궤도만 물가에 걸리면 물 쪽으로 기울어 떠 있지 않는다', () => {
  // 청계천 세운교: 수면 20m, 둔치는 수면보다 0.3m 높다. `edge` 보다 큰 쪽이 둔치다.
  const over = edge => ({ deckAt: () => undefined, waterDepth: x => x > edge ? -1 : 1.6, height: x => x > edge ? 20.3 : 18.4 });
  const ford = { ...createFord(), phase: 1, wet: true, surface: 20 }, p = { x: 0, y: 16.5, z: 0 };
  const sit = field => { const lean = { ...fordLean(field, ford, trackSeats, p, 0) }; return [lean, fordHold(field, ford, trackSeats, p, 0, lean.pitch, lean.roll) - ford.surface]; };
  const [side, high] = sit(over(3));
  assert.ok(side.roll > .05 && side.roll < .12, `둔치가 낮으면 조금만 기운다: ${side.roll}`);
  assert.equal(side.pitch, 0);
  assert.ok(high < -.2, `차체 가운데가 수면 아래에 있다: ${high}`);
  const wall = { deckAt: () => undefined, waterDepth: x => x > 3 ? -1 : 1.6, height: x => x > 3 ? 22.8 : 18.4 }, [steep, above] = sit(wall);
  assert.ok(steep.roll > .25 && steep.roll <= fordTilt, `둑이 높으면 더 기운다: ${steep.roll}`);
  assert.ok(above - Math.sin(steep.roll) * 5.05 < -.4, '물에 뜬 쪽 궤도는 수면에 잠긴다');
  const [both, straddle] = sit({ deckAt: () => undefined, waterDepth: x => Math.abs(x) > 4 ? -1 : 1.6, height: () => 20.3 });
  assert.equal(both.roll, 0);
  assert.ok(straddle > 0, '양쪽 물가에 걸치면 평평하게 얹힌다');
  assert.deepEqual(sit(over(20))[0], { pitch: 0, roll: 0 }, '물가에 닿지 않으면 기울지 않는다');
  assert.deepEqual({ ...fordLean(over(3), createFord(), trackSeats, p, 0) }, { pitch: 0, roll: 0 }, '물에 들지 않았으면 기울지 않는다');
});

test('둑으로 올라서는 동안 땅의 비탈과 물가 기울이기를 겹쳐 더하지 않는다', () => {
  // 차체 가운데가 막 둑에 올랐다. 물에서 나온 뒤 1.5초 동안은 기울이기가 남아 있다.
  const bank = { deckAt: () => undefined, waterDepth: x => x > -1 ? -1 : 1.6, height: x => x > -1 ? 22.8 : 18.4 };
  const ford = { ...createFord(), phase: .95, wet: false, surface: 20 }, p = { x: 0, y: 20, z: 0 };
  const lean = (pitch, roll) => ({ ...fordLean(bank, ford, trackSeats, p, 0, pitch, roll) }), alone = lean(0, 0).roll;
  assert.ok(alone > .25);
  for (const slope of [.1, alone, .5]) assert.ok(Math.abs(slope + lean(0, slope).roll - Math.max(slope, alone)) < 1e-9, `비탈 ${slope} 에서 둘 가운데 큰 쪽만큼만 기운다`);
  assert.equal(lean(0, -.2).roll, alone, '비탈이 반대쪽이면 그대로 더한다');
  const source = readFileSync(new URL('../../game-mode/src/tank/stance.js', import.meta.url), 'utf8'), seat = readFileSync(new URL('./battle/roads/seat.js', import.meta.url), 'utf8');
  assert.match(source, /field\.fordLean\(slopePitch, slopeRoll, dt\)/);
  assert.match(seat, /fordLean\(field, ford, e\.feet, p, yaw, slopePitch, slopeRoll, dt\)/);
});

test('둑에 닿는 궤도가 바뀌어도 기울이기가 한 장에 튀지 않고, 늦춘 동안에도 비탈과 겹치지 않는다', () => {
  const bank = { deckAt: () => undefined, waterDepth: x => x > 3 ? -1 : 1.6, height: x => x > 3 ? 22.8 : 18.4 }, open = { ...bank, waterDepth: () => 1.6 };
  const ford = { ...createFord(), phase: 1, wet: true, surface: 20 }, p = { x: 0, y: 16.5, z: 0 }, full = fordLean(bank, ford, trackSeats, p, 0).roll;
  restFord(ford); ford.phase = 1;
  const seen = []; for (let i = 0; i < 120; i++) seen.push(fordLean(i < 60 ? bank : open, ford, trackSeats, p, 0, 0, 0, 1 / 60).roll);
  assert.ok(seen.every((v, i) => Math.abs(v - (seen[i - 1] ?? 0)) < full * .06), '한 장에 다 바뀌지 않는다');
  assert.ok(seen[59] > full * .9, '1초면 거의 다 기운다');
  assert.ok(seen[119] < full * .1, '접점이 없어지면 1초에 거의 풀린다');
  ford.leanRoll = full;
  assert.equal(fordLean(open, ford, trackSeats, p, 0, 0, .5, 1 / 60).roll, 0, '비탈이 더 가파르면 남은 기울이기를 더하지 않는다');
  restFord(ford);
  assert.deepEqual([ford.leanPitch, ford.leanRoll], [0, 0], '전차를 새로 놓으면 남지 않는다');
});

test('모의 주행이 떼어 쓰는 stance.js 의 높이 계산은 건네받은 이름만으로 지도 전투에서 돈다', () => {
  // verification/drive/world.mjs 가 같은 두 줄 사이를 잘라 돌린다.
  const source = readFileSync(new URL('../../game-mode/src/tank/stance.js', import.meta.url), 'utf8');
  const part = source.slice(source.indexOf('const sinH = Math.sin(tankRoot.rotation.y)'), source.indexOf('// Subtle grade resistance on steep uphill'));
  const tankRoot = { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 }, userData: {} }, had = 'late' in globalThis;
  if (!had) globalThis.late = {};
  const field = { ready: true, ford: { phase: 1, wet: true }, height: () => 0, fordHeight: y => y, fordLean: () => ({ pitch: 0, roll: .3 }), deckReach: () => 0, tankFalls: () => false, deckAt: () => undefined, supportedHeight: (deck, x, z, seat) => seat };
  try { new Function('field', 'tankRoot', 'sampleSurfaceHeight', 'dt', part)(field, tankRoot, () => 0, 1 / 60); } finally { if (!had) delete globalThis.late; }
  assert.ok(Math.abs(tankRoot.userData.leanDeg - 17.19) < .01);
  assert.ok(tankRoot.userData.surfRoll > 0);
});

test('같은 자리에서 두 번 막히면 지나온 길을 가까운 점부터 되돌아간다', () => {
  const trail = drivenTrail(5, 6);
  for (let x = 0; x <= 40; x++) trail.mark(x, 0);
  assert.equal(trail.retreat(40, 0), undefined, '처음 막힌 자리에서는 길만 다시 찾는다');
  const back = trail.retreat(43, 0);
  assert.deepEqual(back.map(([x]) => x), [40, 35, 30, 25, 20, 15]);
  assert.equal(trail.retreat(43, 0), undefined, '되돌아간 길은 다시 쓰지 않는다');
  for (let x = 0; x <= 40; x++) trail.mark(500 + x, 0);
  trail.retreat(540, 0);
  assert.ok(trail.retreat(540, 0).every(([x]) => x >= 500), '옮겨 놓은 뒤에는 앞의 길을 섞지 않는다');
});

test('자취 없이 다시 막히면 물에 빠지지 않고 가장 멀리 가는 쪽으로 비켜선다', () => {
  const trail = drivenTrail();
  trail.mark(0, 0);
  assert.equal(trail.retreat(0, 0), undefined);
  assert.deepEqual(trail.retreat(0, 0), []);
  const back = clearWay(yaw => Math.cos(yaw) < -.9 ? 24 : 4, 0);
  assert.ok(Math.cos(back) < -.99, '뒤쪽만 이어져 있으면 그 한가운데로 간다');
  assert.ok(Math.abs(clearWay(() => 24, 1) - 1) < 1e-9, '모두 같으면 가려던 쪽이다');
  assert.equal(clearWay(() => 4, 0), null, '어디로도 못 가면 없다');
});
