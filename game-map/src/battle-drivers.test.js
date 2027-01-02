// 정본: [민간 차량](../../design/BATTLE-CANON.md#민간-차량)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// 전차와 전장만 따로 두고 운전과 차체 기록은 실제 코드를 쓴다.
const data = source => 'data:text/javascript,' + encodeURIComponent(source);
const stubs = {
  'enemies/assets.js': data('export const enemies = []'),
  'field/hook.js': data('export const field = { clock: 0, seed: 3 }'),
  'tank/hull.js': data('export const tankRoot = { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } }'),
};
const alias = registerHooks({ resolve(id, context, next) {
  const key = context.parentURL?.includes('/src/battle/') && Object.keys(stubs).find(end => id.endsWith(end));
  return key ? { shortCircuit: true, url: stubs[key] } : next(id, context);
} });
const { hooks } = await import('./battle/hooks.js');
const { wireDrivers } = await import('./battle/drivers.js').finally(() => alias.deregister());
const { field } = await import(stubs['field/hook.js']);

test('차체 자리를 다시 쓰면 옛 기록이 빠지고, 조각을 닫아도 서 있는 차체의 기록은 남는다', () => {
  const before = hooks.drive, meshes = [{}, {}, {}];
  let laid = 0;
  // 남길 수 있는 차체는 셋이다. 넷째부터는 가장 오래된 것을 다시 쓴다(streets.js 의 풀).
  Object.assign(field, { cellOf: () => [], land: () => 0, water: () => 0, gap: () => 9, puff() {}, under: () => true, flattenCar: () => meshes[laid++ % meshes.length] });
  wireDrivers();
  // 차는 투입한 뒤에 태운다.
  field.startDrivers();
  try {
    const points = [{ x: 0, y: 0, z: 0 }, { x: 200, y: 0, z: 0 }], routes = [0, 1].map(turn => ({ points: turn ? points.toReversed() : points, marks: [0, 200], length: 200 }));
    for (let i = 0; i < 5; i++) {
      const tile = { id: 't' + i, offset: [0, 0], data: { street: { fences: [] } }, traffic: { routes, cars: [{ route: routes[0], start: 2, speed: 0, color: 0 }], kindOf: () => 'sedan' } };
      field.joinDrivers(tile);
      hooks.drive(tile);
      field.updateDrivers(field.drivers.rules.step * 1.01);
      field.closeDrivers(tile);
      assert.equal(laid, i + 1, '차를 밟지 않았다');
    }
    const { wrecks } = field.drivers;
    assert.equal(wrecks.length, meshes.length);
    assert.equal(new Set(wrecks.map(({ mesh }) => mesh)).size, meshes.length);
  } finally { hooks.drive = before; }
});

test('탐색에서 길 밖에 기다리던 차는 전투에 태우지 않는다', () => {
  const before = hooks.drive;
  Object.assign(field, { cellOf: () => [], land: () => 0, water: () => 0, gap: () => 9, puff() {}, under: () => false });
  wireDrivers();
  field.startDrivers();
  try {
    // 전차에서 먼 길이라 겁먹지 않는다.
    const points = [{ x: 100, y: 0, z: 0 }, { x: 300, y: 0, z: 0 }], routes = [{ points, marks: [0, 200], length: 200 }];
    // 첫 차는 길 위를 달리고, 둘째 차는 길의 처음이 비기를 기다린다.
    const cars = [{ route: routes[0], start: 2, speed: 8, color: 0, s: 3, v: 0, off: false }, { route: routes[0], start: 90, speed: 8, color: 0, s: 0, v: 0, off: true }];
    const tile = { id: 'off', offset: [0, 0], data: { street: { fences: [] } }, traffic: { routes, cars, kindOf: () => 'sedan' } };
    const crew = hooks.drive(tile), model = { position: { set() {} }, rotation: { set() {} } };
    assert.deepEqual([crew.pose(0, model), crew.pose(1, model)], [true, false]);
    field.updateDrivers(field.drivers.rules.step * 1.01);
    assert.deepEqual(field.drivers.active().map(car => car.index), [0]);
    field.closeDrivers(tile);
  } finally { hooks.drive = before; }
});
