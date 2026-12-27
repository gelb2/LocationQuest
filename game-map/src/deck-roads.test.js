// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { withBridges } from './mapped/bridge-grade.js';
import { deckLanes, parting, standOn, withDeckRoads } from './mapped/deck-roads.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { withTunnels } from './mapped/tunnel-mouths.js';
import { withViaducts } from './mapped/viaducts.js';

const box = (w, n, e, s) => [[w, n], [e, n], [e, s], [w, s], [w, n]];
const long = lines => lines.reduce((sum, line) => sum + line.slice(1).reduce((s, [x, z], i) => s + Math.hypot(x - line[i][0], z - line[i][1]), 0), 0);
// 동서로 200m, 폭 20m인 상판. 높이는 12m다.
const deck = () => ({ id: 'bridges/1:0', ring: box(-100, -10, 100, 10), holes: [], point: [0, 0], widthM: 20, deckY: 12 });
const road = (id, line, points, widthM = 14) => ({ id: `osm/way/${id}:0`, sourceId: `osm/way/${id}`, widthM, centerlines: [line], markings: [{ type: 'dashed', points }] });
const scene = (roads, street = { lamps: [], signals: [] }) => ({ mobility: { roads, bridges: [deck()] }, street, surface: { water: [{ ring: box(-60, -60, 60, 60), holes: [] }] } });
const marks = { 'bridges/1:0': [[140, 0, -1000, 0, 1000, 0]] };
const left = data => data.mobility.roads.flatMap(({ markings }) => markings.map(({ points }) => points));

test('상판이 싣는 길의 차선은 땅에서 걷고, 밑을 가로지르거나 나란히 지나는 땅 위 길의 차선은 남긴다', () => {
  const carried = road(1, [[-150, 0], [150, 0]], [[-150, 3], [150, 3]]), across = road(2, [[0, -80], [0, 80]], [[3, -80], [3, 80]]), beside = road(3, [[-150, 6], [150, 6]], [[-150, 8], [150, 8]], 5);
  const data = withDeckRoads(scene([carried, across, beside]), { marks, over: [1] });
  assert.ok(Math.abs(long(data.mobility.roads[0].markings.map(({ points }) => points)) - 100) < 9, '상판 밖 양쪽 50m만 남는다');
  assert.equal(long(data.mobility.roads[1].markings.map(({ points }) => points)), 160);
  assert.equal(long(data.mobility.roads[2].markings.map(({ points }) => points)), 300);
  // 땅 위 길이라고 적힌 것이 없으면 같은 자리의 차선도 걷힌다.
  assert.ok(long(left(withDeckRoads(scene([road(3, [[-150, 6], [150, 6]], [[-150, 8], [150, 8]], 5)]), { marks, over: [3] }))) < 109);
});

test('구운 차선을 상판의 줄기로 푼다. 목록이 없으면 상판 폭으로 어림한 줄기를 그대로 쓴다', () => {
  const [made] = withDeckRoads(scene([]), { marks: { 'bridges/1:0': [[74, 1, -1000, 0, 1000, 5]] } }).mobility.bridges;
  assert.deepEqual(deckLanes(made), [{ widthM: 7.4, oneway: true, stops: [0, 0], path: [[-100, 0], [100, .5]] }]);
  const middle = { widthM: 15, stops: [0, 0], path: [[-90, 0], [90, 0]] };
  assert.deepEqual(deckLanes({ ...deck(), middles: [middle] }), [middle]);
});

test('적힌 시설만 상판 높이로 올라가고, 난간 밖의 등은 안쪽으로 들어와 차도를 본다', () => {
  const lamp = (x, z, more) => ({ id: `${x} ${z}`, point: [x, z], toRoad: [1, 0], ...more });
  const street = { lamps: [lamp(10, -14, { name: '다리_1' }), lamp(20, 9.9), lamp(30, 5, { name: '강_1' }), lamp(40, -40), lamp(90, -40), lamp(-50, 0)], signals: [lamp(10, -14, { role: 'hydrant' }), lamp(0, 9, { role: 'guide_sign' })] };
  const { street: { lamps, signals } } = withDeckRoads(scene([], street), { marks, stands: { 'bridges/1:0': [100, -140, 200, 99, 0, 90] }, raised: [-500, 0, -500, 10, 105, 0, -100, 80], gone: [400, -400, 900, -400] });
  assert.deepEqual(lamps.map(({ y }) => y), [12, 12, undefined, undefined, 10.5]);
  for (const { point, toRoad } of lamps.slice(0, 2)) { assert.ok(containsPoint(deck(), point)); assert.ok(Math.abs(Math.abs(point[1]) - 9.4) < 1e-6); assert.ok(toRoad[1] * point[1] < 0, '팔이 차도를 본다'); }
  // 물 위의 (40, -40)은 빠지고, 이제 땅이 된 (90, -40)은 남는다.
  assert.deepEqual(lamps[3].point, [90, -40]);
  assert.deepEqual(lamps[4].point, [-50, 1]);
  assert.equal(signals[0].y, undefined);
  assert.equal(signals[1].y, 12);
});

test('차선 안에 선 등은 가까운 난간으로, 난간이 멀면 중앙선으로 간다', () => {
  const wide = { id: 'bridges/2:0', ring: box(-100, -15, 100, 15), holes: [], deckY: 12, laneLines: [{ widthM: 25, oneway: false, path: [[-100, 0], [100, 0]] }] }, stand = z => standOn(wide, { point: [10, z] }).point;
  assert.deepEqual(stand(9).map(value => Math.round(value * 10) / 10), [10, 14.4]);
  assert.deepEqual(stand(-3).map(value => Math.round(value * 10) / 10), [10, 0]);
  assert.deepEqual(stand(.4), [10, .4]);
  assert.deepEqual(stand(13), [10, 13]);
});

test('두 방향의 경계는 차로 수로 나누고, 도로망의 선 위치는 보지 않는다', () => {
  const main = lanes => ({ lanes, link: false }), link = { lanes: 0, link: true };
  assert.equal(parting(-12, 12, [main(4)], [main(4)]), 0);
  assert.equal(parting(-12, 12, [main(0)], [main(0)]), 0);
  assert.equal(parting(-12, 12, [main(4)], [main(2)]), -4);
  // 양쪽에 본선이 있으면 곁에 붙는 연결로는 중앙선을 옮기지 않는다. 연결로만 있는 쪽은 한 차로다.
  assert.equal(parting(-14, 14, [main(3)], [main(0), link]), 0);
  assert.equal(parting(-14, 14, [main(3), link], [main(3)]), 0);
  assert.equal(parting(-14, 14, [main(3)], [link]), -7);
});

test('이웃 조각이 그리는 차선은 자리만 알고 그리지 않는다', () => {
  const [made] = withDeckRoads(scene([]), { marks: { 'bridges/1:0': [[74, 1, -1000, 0, 0, 0], [74, 3, 0, 0, 1000, 0]] } }).mobility.bridges;
  assert.deepEqual(deckLanes(made).map(({ oneway, elsewhere }) => [oneway, elsewhere]), [[true, undefined], [true, true]]);
});

test('상판 가운데의 등은 자리를 옮기지 않는다', () => {
  const item = standOn({ ...deck(), laneLines: [{ widthM: 7, path: [[-100, 5], [100, 5]] }] }, { point: [10, 0], toRoad: [1, 0] });
  assert.deepEqual([item.point, item.toRoad.map(value => Math.round(value * 1e6) / 1e6), item.y], [[10, 0], [0, 1], 12]);
});

const at = path => new URL(path, import.meta.url), json = url => JSON.parse(existsSync(url) ? readFileSync(url) : gunzipSync(readFileSync(new URL(url.href + '.gz'))));
const tiles = '../public/cities/seoul/tiles/', read = name => json(at('./world-real/' + name));
function tile(id, roads = true) {
  const index = json(at(tiles + 'index.json')), made = at(`./world-real/viaducts/${id}.json`);
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, json(at(`${tiles}${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`))])));
  if (existsSync(made)) withViaducts(data, json(made));
  withTunnels(data, read('tunnel-paving.json')[id], read('tunnel-records.json')[id]);
  return withBridges(data, { ...read('bridges.json')[id], ...roads && { roads: read('deck-roads.json')[id] } });
}

test('가양대교의 등은 상판에 서고, 밑을 지나는 강변북로와 올림픽대로의 등은 땅에 남는다', () => {
  const { street: { lamps }, mobility: { bridges } } = tile('-24_-2'), named = start => lamps.filter(({ name }) => name?.startsWith(start));
  const main = bridges.find(({ id }) => id === 'bridges/516:0'), over = named('가양대교').filter(({ point }) => containsPoint(main, point));
  assert.ok(over.length > 60);
  for (const { name, y } of over) assert.equal(y, main.deckY, name);
  // 가양대교 테두리 안팎 20m에 선 두 길의 등. 진출로 고가 위의 등 하나(강_01-20)는 고가 높이를 받는다.
  const under = [...named('강_'), ...named('올_')].filter(({ point: [x, z] }) => containsPoint(main, [x, z]) || main.ring.some((a, i) => { const b = main.ring[i + 1] ?? main.ring[0], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 20; }));
  assert.ok(under.length > 3, `${under.length}개`);
  for (const { name, y } of under) assert.equal(y, undefined, name);
  for (const { name, y } of [...named('강_'), ...named('올_')]) assert.notEqual(y, main.deckY, name);
});

/** 줄기의 노란 선. 양방향이면 한가운데, 한 방향이면 왼쪽 끝이다. */
const yellow = ({ widthM, oneway, path }) => path.map(([x, z], i) => { const [ax, az] = path[Math.max(0, i - 1)], [bx, bz] = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, shift = oneway ? -widthM / 2 : 0; return [x - (bz - az) / l * shift, z + (bx - ax) / l * shift]; });
/** 조각 경계나 폭이 바뀌는 자리에서 나뉜 줄기를 다시 이은 줄. 줄기의 한가운데나 노란 선이 이어지면 한 줄이다. */
const joined = lanes => lanes.reduce((paths, lane) => { const last = paths.at(-1), meets = of => Math.hypot(of(last.lane).at(-1)[0] - of(lane)[0][0], of(last.lane).at(-1)[1] - of(lane)[0][1]) < .2; if (last && (meets(({ path }) => path) || meets(yellow))) { last.path.push(...lane.path.slice(1)); last.lane = lane; } else paths.push({ lane, path: [...lane.path] }); return paths; }, []).map(({ path }) => path);

test('성수대교, 양화대교, 원효대교, 강동대교의 상판에 차선이 있고, 밑의 강변북로 차선은 그대로다', () => {
  for (const [id, name, least] of [['-8_2', '성수대교', 700], ['-20_1', '양화대교', 600], ['-16_3', '원효대교', 900], ['4_-2', '강동대교', 500]]) {
    const { mobility: { bridges } } = tile(id), lanes = bridges.filter(deck => deck.name === name).flatMap(deckLanes);
    assert.ok(long(lanes.map(({ path }) => path)) > least, name);
  }
  // 폭이 바뀌거나 연결로가 붙는 자리에서 차선이 끊기지 않는다.
  for (const [id, deck, least] of [['-8_2', 'bridges/287:0', 800], ['-5_4', 'bridges/135:0', 480], ['-15_5', 'bridges/528:0', 900]]) assert.ok(Math.max(...joined(deckLanes(tile(id).mobility.bridges.find(item => item.id === deck))).map(path => long([path]))) > least, deck);
  const under = data => long(data.mobility.roads.filter(({ name }) => name === '강변북로').flatMap(({ markings = [] }) => markings.filter(({ type, points }) => type !== 'text' && points.every(([x]) => Math.abs(x) < 480)).map(({ points }) => points)));
  const [before, after] = [under(tile('-8_2', false)), under(tile('-8_2'))];
  assert.ok(after > before * .8, `${before}m 가운데 ${after}m`);
});

test('양화대교와 가양대교의 중앙선은 상판 가운데에 있다', () => {
  for (const [id, deck] of [['-20_1', 'bridges/543:0'], ['-24_-2', 'bridges/516:0']]) {
    const lanes = deckLanes(tile(id).mobility.bridges.find(item => item.id === deck)), two = lanes.filter(({ oneway }) => !oneway);
    assert.ok(long(two.map(({ path }) => path)) > long(lanes.map(({ path }) => path)) * .8, deck);
  }
});

test('한남대교의 노란 중앙선은 연결로가 붙는 자리에서도 옆으로 어긋나지 않는다', () => {
  const rows = JSON.parse(readFileSync(new URL('world-real/deck-roads.json', import.meta.url))), size = 960;
  // 상판을 따라가는 곧은 축(도시 격자 좌표). 연결로 둘이 붙는 370m 구간이다.
  const from = [-9145, 3444], to = [-8938, 3755], long = Math.hypot(to[0] - from[0], to[1] - from[1]), d = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  const yellow = Object.entries(rows).flatMap(([id, tile]) => {
    const [east, south] = id.split('_').map(Number), ox = (east + .5) * size, oz = (south + .5) * size;
    return (tile.marks?.['bridges/614:0'] ?? []).filter(([, kind]) => kind < 2).map(([width, kind, ...at]) => {
      const path = Array.from({ length: at.length / 2 }, (_, i) => [ox + at[i * 2] / 10, oz + at[i * 2 + 1] / 10]);
      // 한 방향 차도의 노란 선은 왼쪽 끝에 있다(world-real/roads.js).
      const shift = kind === 1 ? .32 - width / 20 : 0;
      return path.map(([x, z], i) => { const [ax, az] = path[Math.max(0, i - 1)], [bx, bz] = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1; return [x - (bz - az) / l * shift, z + (bx - ax) / l * shift]; });
    });
  });
  const offsets = [];
  for (let along = 0; along <= long; along += 5) {
    const c = [from[0] + d[0] * along, from[1] + d[1] * along], found = [];
    for (const path of yellow) for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]], u = (a[0] - c[0]) * d[0] + (a[1] - c[1]) * d[1], v = (b[0] - c[0]) * d[0] + (b[1] - c[1]) * d[1];
      if (u > 0 === v > 0) continue;
      const t = u / (u - v), s = -(a[0] + (b[0] - a[0]) * t - c[0]) * d[1] + (a[1] + (b[1] - a[1]) * t - c[1]) * d[0];
      if (Math.abs(s) < 15) found.push(s);
    }
    if (!found.length) continue; // 줄기와 줄기 사이의 짧은 끊김
    offsets.push((Math.min(...found) + Math.max(...found)) / 2);
    assert.ok(Math.max(...found) - Math.min(...found) < 2.5, `${along}m: 두 줄이 ${(Math.max(...found) - Math.min(...found)).toFixed(1)}m 벌어졌다`);
  }
  assert.ok(offsets.length > long / 5 * .9, `중앙선을 잰 자리 ${offsets.length}곳`);
  offsets.forEach((s, i) => assert.ok(!i || Math.abs(s - offsets[i - 1]) < 1.5, `${i * 5}m: 중앙선이 ${(s - offsets[i - 1]).toFixed(1)}m 옮겨 간다`));
});
