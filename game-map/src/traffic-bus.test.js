// 정본: SKY-ADS-CANON.md#시내버스
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { lanesOf } from './battle/driver-lanes.js';
import { busRoutes } from './mapped/bus-routes.js';
import { busModel, busPaints, busSize } from './world-real/bus-model.js';
import { drain } from './world-real/steps.js';
import { busName, trafficSteps } from './world-real/traffic.js';
import { sceneOf, settingsOf } from '../tools/ads/real-shapes.mjs';

const pen = new Proxy({}, { get: (_, name) => name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
const flat = Object.assign(() => 0, { levels: () => [0] });
const scene = roads => ({ manifest: { bounds: [-480, -480, 480, 480], tile: [3, 4] }, surface: { water: [] }, mobility: { roads, bridges: [] } });
const line = (id, role, ...points) => ({ id, name: id, role, centerlines: [points] });
/** 동서로 지나는 큰길(차로가 둘로 나뉨)과 남북으로 건너는 길. */
const crossing = () => scene([line('큰길', 'primary', [-480, 7], [480, 7]), line('큰길', 'primary', [480, -7], [-480, -7]), line('골목', 'secondary', [0, -480], [0, 0], [0, 480])]);

function laid(t, data, { battle, buses } = {}) {
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  t.after(() => { globalThis.document = before; });
  const group = new THREE.Group(), traffic = drain(trafficSteps(group, data, flat, battle, buses));
  const at = new THREE.Matrix4(), list = mesh => Array.from({ length: mesh.count }, (_, i) => { mesh.getMatrixAt(i, at); return at.clone(); });
  return { group, traffic, list, bus: group.children.find(mesh => mesh.name === busName), cars: () => group.children.filter(mesh => mesh.instanceColor && mesh.name !== busName).flatMap(list) };
}

test('버스 길: 넓은 길만 끝에서 끝까지, 오른쪽 차로로, 마주 오는 차로와 짝을 이룬다', () => {
  const routes = busRoutes(crossing());
  assert.equal(routes.length, 4);
  const [east, back] = routes;
  assert.ok(east.points[0][0] < -470 && east.points.at(-1)[0] > 470);
  assert.ok(east.points.every(([, z]) => Math.abs(z - 10.2) < 1e-6), '동쪽으로 가는 버스는 남쪽(오른쪽) 차로다');
  assert.ok(routes[2].points.every(([, z]) => Math.abs(z + 10.2) < 1e-6));
  // 차로가 나뉜 길에서는 거슬러 달리는 버스를 세우지 않는다. 나뉘지 않은 길에서는 두 방향 모두 세운다.
  assert.ok(back.empty && routes[3].empty);
  assert.deepEqual(busRoutes(scene([line('길', 'primary', [-480, 0], [480, 0])])).map(({ empty }) => Boolean(empty)), [false, false]);
  // 좁은 길과 조각 안에서 끊긴 길에는 버스가 없다.
  for (const role of ['secondary', 'tertiary', 'residential', 'service', 'trunk']) assert.deepEqual(busRoutes(scene([line('길', role, [-480, 0], [480, 0])])), []);
  assert.deepEqual(busRoutes(scene([line('길', 'primary', [-480, 0], [100, 0])])), []);
});

test('을지로 조각의 버스 길은 실제 을지로와 삼일대로를 지난다', () => {
  const root = new URL('../public/cities/seoul', import.meta.url).pathname, index = JSON.parse(readFileSync(root + '/tiles/index.json', 'utf8'));
  const data = sceneOf(root, index, settingsOf(root), '-12_-1'), wide = data.mobility.roads.filter(road => road.role === 'primary').flatMap(road => road.centerlines ?? []);
  const away = ([x, z]) => Math.min(...wide.flatMap(points => points.slice(1).map((to, i) => { const [ax, az] = points[i], dx = to[0] - ax, dz = to[1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); })));
  const routes = busRoutes(data);
  assert.ok(routes.filter(({ empty }) => !empty).length >= 4);
  for (const { points } of routes) for (const point of points) assert.ok(away(point) < 5, point.join());
});

test('버스를 켜지 않으면 차와 묶음이 그대로다', t => {
  const plain = laid(t, crossing()), off = laid(t, crossing(), { buses: false });
  assert.equal(plain.bus, undefined);
  assert.deepEqual(off.group.children.map(mesh => mesh.name), plain.group.children.map(mesh => mesh.name));
  for (const { traffic } of [plain, off]) traffic.update(31);
  assert.deepEqual(off.cars().map(({ elements }) => elements), plain.cars().map(({ elements }) => elements));
});

test('버스는 간격을 두고 달리고, 앞뒤 바퀴가 길 위에 있으며, 겹치는 승용차는 보이지 않는다', t => {
  const { traffic, bus, list, cars } = laid(t, crossing(), { buses: true }), spot = new THREE.Vector3(), nose = new THREE.Vector3();
  assert.equal(bus.userData.places.length / 16, 6);
  assert.deepEqual(bus.userData.tile, [3, 4]);
  let hidden = 0, whole = 0;
  for (let second = 0; second < 120; second++) {
    traffic.update(second);
    const buses = list(bus), here = cars();
    assert.equal(buses.length, 6);
    whole = Math.max(whole, here.length);
    for (const [i, one] of buses.entries()) {
      spot.setFromMatrixPosition(one); nose.setFromMatrixColumn(one, 0);
      assert.ok(Math.abs(Math.abs(spot.z) - 10.2) < 1e-3 && nose.x * Math.sign(spot.z) > .99, '달리는 쪽을 본다');
      for (const other of buses.slice(i + 1)) if (Math.sign(other.elements[14]) === Math.sign(spot.z)) assert.ok(Math.abs(other.elements[12] - spot.x) > 100);
      for (const { elements } of here) assert.ok(Math.abs(elements[12] - spot.x) > busSize.half + .9 || Math.abs(elements[14] - spot.z) > busSize.wide + 2.2, `${second}초`);
    }
    if (here.length < whole) hidden++;
  }
  assert.ok(hidden > 0, '건널목에서 만난 차가 없다');
});

test('전투는 버스를 준비된 차종으로 받고, 이웃한 번호의 두 길은 서로 반대로 간다', t => {
  let made;
  const { bus } = laid(t, crossing(), { buses: true, battle: { meet: value => { made = value; }, drive: () => undefined, lost: () => false } });
  assert.ok(bus);
  const long = made.cars.flatMap((car, i) => car.long ? [i] : []);
  assert.equal(long.length, 6);
  for (const i of long) {
    assert.equal(made.kindOf(i), 'bus');
    assert.ok(busPaints.includes(made.cars[i].paint));
  }
  assert.equal(made.routes.length % 2, 0);
  const lanes = lanesOf([0, 0], made.routes), way = ({ points }) => Math.sign(points.at(-1)[0] - points[0][0]) || Math.sign(points.at(-1)[1] - points[0][1]);
  for (const lane of lanes) assert.equal(way(lane), -way(lane.back));
});

test('버스 모형: 길이 11.6m, 폭 2.5m, 높이 3.3m 안이고 삼각형은 900개 안이다', () => {
  {
    const model = busModel(), size = new THREE.Vector3();
    model.computeBoundingBox(); model.boundingBox.getSize(size);
    assert.ok(Math.abs(size.x - 11.6) < .1 && size.y < 3.4 && size.y > 3 && size.z < 3.1, size.toArray().join());
    const count = model.attributes.position.count / 3;
    assert.ok(count < 900, String(count));
    assert.deepEqual(Object.keys(model.attributes).sort(), ['color', 'normal', 'paint', 'position']);
  }
});
