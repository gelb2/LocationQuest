// 정본: design/GRAPHICS-RENDERING-CANON.md#신호와-차량
// 3D 지도가 조각을 여는 차례대로 기록을 맞춘 실제 서울 조각에서 달린다. 세 곳은 10분 동안 신호까지 보고, 나머지는 겹침과 서 있는 차만 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { red, signalAt } from './mapped/signal-clock.js';
import { roadHeight } from './mapped/road-height.js';
import { withRailDecks } from './mapped/viaducts.js';
import { drain } from './world-real/steps.js';
import { tileGrounds } from './world-real/tile-grounds.js';
import { tileRecordSteps } from './world-real/tile-records.js';
import { trafficFlowSteps } from './world-real/traffic-flow.js';
import { trafficSteps } from './world-real/traffic.js';
import { sceneOf, settingsOf } from '../tools/ads/real-shapes.mjs';

const pen = new Proxy({}, { get: (_, name) => name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
const root = new URL('../public/cities/seoul', import.meta.url).pathname, index = JSON.parse(readFileSync(root + '/tiles/index.json', 'utf8')), settings = settingsOf(root);

// world-real/viaduct-files.js 는 Vite 의 묶음 읽기를 써서 node 가 못 읽는다. 같은 기록을 파일에서 읽는다.
const here = new URL('./world-real/', import.meta.url);
const record = name => { try { return JSON.parse(readFileSync(new URL(name, here))); } catch (error) { if (error.code === 'ENOENT') return undefined; throw error; } };
const [bridges, deckRoads, roadPaving, tunnelPaving, tunnels] = ['bridges', 'deck-roads', 'road-paving', 'tunnel-paving', 'tunnel-records'].map(name => record(name + '.json'));
const files = {
  loadViaducts: id => withRailDecks(record(`viaducts/${id}.json`), record(`rail-decks/${id}.json`)),
  loadTunnelPaving: id => tunnelPaving[id], loadTunnelRecords: id => tunnels[id], loadRoadPaving: id => roadPaving[id],
  loadBridges: id => ({ ...bridges[id], roads: deckRoads[id] }),
};

// 고가, 다리, 포장 기록을 맞춘 뒤의 길 높이를 쓴다. 높이가 다른 길은 만나지 않는다.
function laid(t, id, buses = true) {
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  t.after(() => { globalThis.document = before; });
  const data = sceneOf(root, index, settings, id);
  drain(tileRecordSteps({ id, data, entries: {} }, { files, grid: index.grid, draft: () => undefined }));
  let made;
  drain(trafficSteps(new THREE.Group(), data, roadHeight(data, tileGrounds(data).roadAt), { meet: value => { made = value; }, drive: () => undefined, lost: () => false }, buses));
  if (!made) return;
  const copy = () => made.cars.map(car => ({ ...car }));
  const signals = data.street.signals.filter(row => !row.role);
  return { routes: made.routes, copy, signals, flow: cars => drain(trafficFlowSteps({ routes: made.routes, cars, signals })) };
}

function placeOf({ route: { points, marks }, s }) {
  let part = 1;
  while (part < marks.length - 1 && marks[part] < s) part++;
  const a = points[part - 1], b = points[part], t = (s - marks[part - 1]) / (marks[part] - marks[part - 1] || 1), run = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, (b.x - a.x) / run, (b.z - a.z) / run, a.y + (b.y - a.y) * t];
}
/** 두 차체(길이와 폭의 절반)가 겹치는가. */
function overlap(a, al, aw, b, bl, bw) {
  const dx = b[0] - a[0], dz = b[1] - a[1], along = Math.abs(a[2] * b[2] + a[3] * b[3]), aside = Math.abs(a[2] * b[3] - a[3] * b[2]);
  return Math.abs(dx * a[2] + dz * a[3]) < al + bl * along + bw * aside && Math.abs(dx * a[3] - dz * a[2]) < aw + bl * aside + bw * along
    && Math.abs(dx * b[2] + dz * b[3]) < bl + al * along + aw * aside && Math.abs(dx * b[3] - dz * b[2]) < bw + al * aside + aw * along;
}
const body = car => car.long ? [5.6, 1.1] : [2.1, .8];
/** 길 위의 차 가운데 겹친 두 대. 길 밖에서 기다리는 차(`off`)는 그리지 않는다. */
function overlapping(cars) {
  const spots = cars.map(car => car.off ? undefined : placeOf(car));
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = spots[i], b = spots[j];
    if (!a || !b || Math.abs(a[4] - b[4]) >= 3 || Math.hypot(a[0] - b[0], a[1] - b[1]) >= 14) continue;
    if (overlap(a, ...body(cars[i]), b, ...body(cars[j]))) return `${i}번과 ${j}번`;
  }
}

for (const id of ['-12_-1', '-7_6', '-5_5']) {
  test(`조각 ${id}: 10분 동안 차가 겹치지 않고, 빨간불을 넘지 않고, 2분 넘게 서 있지 않는다`, t => {
    const { routes, copy, flow } = laid(t, id), cars = copy(), traffic = flow(cars);
    const total = cars.map(() => 0), marked = cars.map(() => 0);
    const all = new Map(cars.map(car => [car.route, traffic.stops[routes.indexOf(car.route)]]));
    let before, crossings = 0;
    assert.ok(cars.length > 10);
    for (let tick = 0; tick <= 1200; tick++) {
      const seconds = tick / 2;
      traffic.step(seconds);
      const pair = overlapping(cars);
      assert.ok(!pair, `${seconds}초 ${pair}이 겹쳤다`);
      if (before) for (const [i, car] of cars.entries()) {
        // 길의 처음으로 돌아간 차는 정지선을 넘은 것이 아니다.
        if (car.off || car.s < before[i] - car.route.length / 2) { total[i] += 6; continue; }
        const length = car.route.length, moved = (car.s - before[i] + length) % length;
        total[i] += moved;
        for (const line of all.get(car.route) ?? []) {
          const far = (line.at - (car.long ? 5.8 : 2.3) - before[i] + length * 2) % length;
          if (far >= length / 2 || moved <= far + .05) continue;
          crossings++;
          // 0.5초 사이에 넘었으면 그 사이의 어느 때에는 빨강이 아니었다.
          assert.ok([seconds - .5, seconds - .4, seconds - .3, seconds - .2, seconds - .1, seconds].some(at => signalAt(at, line.axis) !== red), `${seconds}초 ${i}번이 빨간불을 넘었다`);
        }
      }
      before = cars.map(car => car.s);
      if (tick && tick % 240 === 0) total.forEach((run, i) => { assert.ok(run - marked[i] > 5, `${seconds}초까지 ${i}번이 서 있다`); marked[i] = run; });
    }
    assert.ok(crossings > 0, '지난 정지선이 없다');
  });
}

// 길을 함께 쓰는 긴 구간이 있는 조각(-17_1, -5_-12, -25_-1)과 서울 전역에서 고른 조각.
const ids = Object.keys(index.tiles).sort(), swept = [...new Set(['-17_1', '-5_-12', '-25_-1', ...ids.filter((_, i) => i % 6 === 0)])];
test(`서울 조각 ${swept.length}곳: 4분 동안 차가 겹치지 않고, 2분 넘게 서 있지 않고, 길에서 빼는 차가 8대를 넘지 않는다`, t => {
  let driven = 0, removed = 0;
  const wrong = [];
  for (const id of swept) {
    const made = laid(t, id);
    if (!made) continue;
    const cars = made.copy(), traffic = made.flow(cars), marked = cars.map(() => 0), total = cars.map(() => 0);
    let before;
    driven++;
    for (let tick = 0; tick <= 480; tick++) {
      traffic.step(tick / 2);
      const pair = overlapping(cars);
      if (pair) { wrong.push(`${id}: ${tick / 2}초 ${pair}이 겹쳤다`); break; }
      if (before) cars.forEach((car, i) => { total[i] += (car.s - before[i] + car.route.length) % car.route.length; });
      before = cars.map(car => car.s);
      if (tick && tick % 240 === 0) total.forEach((run, i) => { if (run - marked[i] <= 5) wrong.push(`${id}: ${tick / 2}초까지 ${i}번이 서 있다`); marked[i] = run; });
    }
    removed += traffic.removed;
  }
  // 교착은 빼서 푸는 마지막 수단이다. 늘면 구간이나 정지 자리를 잘못 잡은 것이다.
  assert.ok(removed <= 8, `길에서 뺀 차 ${removed}`);
  assert.ok(driven > 80, `${driven}곳`);
  assert.deepEqual(wrong.slice(0, 10), []);
});

// 머리핀 길(-22_9)은 제 길끼리 막아 12분에 54대를 빼던 조각이다.
test('조각 -22_9: 12분 동안 머리핀에서 서로 막지 않아 길에서 빼는 차가 없다', t => {
  const { copy, flow } = laid(t, '-22_9'), cars = copy(), traffic = flow(cars);
  for (let tick = 0; tick <= 1440; tick++) {
    traffic.step(tick / 2);
    const pair = overlapping(cars);
    assert.ok(!pair, `${tick / 2}초 ${pair}이 겹쳤다`);
  }
  assert.ok(traffic.removed <= 2, `길에서 뺀 차 ${traffic.removed}`);
});

test('같은 시각의 차례는 같은 자리를 내고, 시각을 되돌리면 시각에서 다시 선다', t => {
  const { copy, flow } = laid(t, '-7_6'), [a, b] = [copy(), copy()], [one, two] = [flow(a), flow(b)];
  for (const seconds of [10, 10.3, 11, 40, 41.7]) { one.step(seconds); two.step(seconds); assert.deepEqual(a.map(car => car.s), b.map(car => car.s)); }
  one.step(10);
  const again = copy();
  flow(again).step(10);
  assert.deepEqual(a.map(car => car.s), again.map(car => car.s));
});
