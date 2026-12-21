// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { fordBlend, fordDepth, fordPhase, fordSpeed, fordSupport, mayFord, disturbedLife, dampLife } from './battle/ford.js';
import { decodeRoads, encodeRoads, readRoads } from './battle/navigation-data.js';
import { cityGraph, cityRoute } from './battle/navigation-graph.js';
import { gwangjuPresets, destinationQuery, manualSteering, visitOrder } from './battle/navigation-stops.js';
import { bridgeGrade } from './mapped/bridge-grade.js';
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

test('한남대로 남쪽 차로는 상판으로 오르고 옆의 낮은 길은 높이를 유지한다', () => {
  const base = '../public/cities/seoul/', bank = '-10_4', span = '-10_3';
  const index = JSON.parse(read(base + 'tiles/index.json')), frame = tileFrame(index, 'jung');
  const layer = (id, name) => {
    const [hash] = index.tiles[id].layers[name];
    return JSON.parse(gunzipSync(read(base + 'tiles/' + id + '/' + name + '-' + hash.slice(0, 12) + '.json.gz'))).data;
  };
  const deck = layer(span, 'mobility').bridges.find(deck => deck.sourceId === 'bridges/614');
  const mobility = layer(bank, 'mobility');
  mobility.bridges.push(...layer(bank, 'edge').bridges);
  const plain = groundSampler(layer(bank, 'elevation'));
  const road = bridgeGrade({ mobility, street: layer(bank, 'street'), surface: layer(bank, 'surface') }).over(plain);
  const [x, z] = frame.middle(bank);
  const before = road(2260 - x, 4450 - z);
  const top = road(2233 - x, 4412 - z);
  assert.ok(before < top - 3 && Math.abs(deck.deckY - top) < .15);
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
  const bridge = [[0, 1, 0], [2, 3, 0], [1, 2, 1], [1, 4, 0], [4, 5, 1], [5, 2, 0]];
  assert.ok(route(nodes, bridge, [], [[50, 0, 12]]).some(p => p[1] === 700));
  bridge[2][2] = 3;
  assert.ok(route(nodes, bridge, [], [[50, 0, 12]]).every(p => p[1] === 0));
  assert.ok(route(nodes, bridge, [[50, 0, 12]]).some(p => p[1] === 700));
  const spur = graph([[0, 0], [200, 0], [100, 35], [150, 35]], [[0, 1, 0], [2, 3, 0]]);
  assert.deepEqual(coords(cityRoute(spur, [0, 0], [110, 35])).at(-1), [110, 0]);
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
