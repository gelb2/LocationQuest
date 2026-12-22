// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { arrivalAssets } from './battle/arrival-assets.js';
import { carKinds, packCars, unpackCar } from './battle/arrival-cars.js';
import { billowPixels } from './battle/billows.js';
import { carModel } from './world-real/car-model.js';
import { crumple, ways } from './battle/flat-car.js';

test('작업 스레드에서 넘긴 먼지와 차량 12개가 기존 계산과 같다', () => {
  const dust = billowPixels(), transfer = [dust.buffer];
  const cars = packCars(transfer);
  const received = structuredClone({ dust, cars }, { transfer });
  assert.ok(transfer.every(buffer => buffer.byteLength === 0));
  assert.equal(createHash('sha256').update(received.dust).digest('hex'), '669a1af76b971a0d212097e47850fac676f359e35e6280000be6f6f01b4a1743');
  for (const [n, kind] of carKinds.entries()) for (const [i, way] of ways.entries()) {
    const expected = crumple(carModel(kind), way, { seed: n * 5 + i + 1 });
    const actual = unpackCar(received.cars[n][i]);
    assert.deepEqual(actual.boundingSphere, expected.boundingSphere);
    assert.deepEqual(actual.userData, expected.userData);
    assert.deepEqual(Object.keys(actual.attributes), Object.keys(expected.attributes));
    for (const [name, attribute] of Object.entries(expected.attributes)) {
      assert.equal(actual.attributes[name].itemSize, attribute.itemSize);
      assert.deepEqual(actual.attributes[name].array, attribute.array);
    }
  }
});

test('정상 수신·오류·취소 뒤에 작업 스레드를 닫고 실패하면 동기 계산을 허용한다', async t => {
  const original = globalThis.Worker;
  t.after(() => { if (original) globalThis.Worker = original; else delete globalThis.Worker; });
  let worker, ended = 0;
  globalThis.Worker = class {
    constructor() { worker = this; }
    terminate() { ended++; }
  };
  for (const result of ['message', 'error', 'messageerror', 'abort']) {
    const controller = new AbortController(), pending = arrivalAssets(controller.signal);
    if (result === 'abort') controller.abort();
    else worker['on' + result]({ data: 12, preventDefault() {} });
    assert.equal(await pending, result === 'message' ? 12 : undefined);
    controller.abort();
  }
  assert.equal(ended, 4);
  globalThis.Worker = class { constructor() { throw new Error('스레드 없음'); } };
  assert.equal(await arrivalAssets(), undefined);
});

test('먼지와 차체 응답이 없으면 대기를 멈추고 스레드를 한 번만 종료한다', async t => {
  const original = globalThis.Worker;
  t.after(() => { if (original) globalThis.Worker = original; else delete globalThis.Worker; });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let opened = 0, ended = 0;
  globalThis.Worker = class {
    constructor() { opened++; }
    terminate() { ended++; }
  };
  const controller = new AbortController();
  const loading = arrivalAssets(controller.signal);
  t.mock.timers.tick(9999);
  assert.equal(ended, 0);
  t.mock.timers.tick(1);
  assert.equal(await loading, undefined);
  controller.abort();
  assert.equal(await arrivalAssets(controller.signal), undefined);
  assert.deepEqual([opened, ended], [1, 1]);
});
