// 정본: [지도 전투](../../design/BATTLE-CANON.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { arrivalAssets } from './battle/arrival-assets.js';
import { carKinds, coachTones, crushedCoach, packCars, unpackCar } from './battle/arrival-cars.js';
import { atlas, billowPixels } from './battle/billows.js';
import { sizes } from './world-real/picture-size.js';
import { busModel, busSize } from './world-real/bus-model.js';
import { carModel } from './world-real/car-model.js';
import { crumple, ways } from './battle/flat-car.js';

test('작업 스레드에서 넘긴 먼지와 달리던 차 다섯 종류의 잔해가 직접 계산한 것과 같다', () => {
  const dust = billowPixels(), transfer = [dust.buffer];
  const cars = packCars(transfer);
  const received = structuredClone({ dust, cars }, { transfer });
  assert.ok(transfer.every(buffer => buffer.byteLength === 0));
  assert.equal(createHash('sha256').update(received.dust).digest('hex'), '669a1af76b971a0d212097e47850fac676f359e35e6280000be6f6f01b4a1743');
  for (const [n, kind] of carKinds.entries()) for (const [i, way] of ways.entries()) {
    const seed = n * 5 + i + 1, bus = kind === 'bus', source = bus ? busModel() : carModel(kind);
    const expected = crumple(source, way, bus ? { edge: .85, wheel: busSize.radius, seed } : { seed });
    source.dispose();
    const actual = unpackCar(received.cars[n][i]);
    if (bus) assert.ok(actual.attributes.position.count / 3 < 4_800);
    assert.deepEqual(actual.boundingSphere, expected.boundingSphere);
    assert.deepEqual(actual.userData, expected.userData);
    assert.deepEqual(Object.keys(actual.attributes), Object.keys(expected.attributes));
    for (const [name, attribute] of Object.entries(expected.attributes)) {
      assert.equal(actual.attributes[name].itemSize, attribute.itemSize);
      assert.equal(actual.attributes[name].normalized, attribute.normalized);
      assert.equal(Boolean(actual.attributes[name].isFloat16BufferAttribute), Boolean(attribute.isFloat16BufferAttribute));
      assert.deepEqual(actual.attributes[name].array, attribute.array);
    }
    assert.ok(actual.attributes.normal.array instanceof Int8Array && actual.attributes.normal.normalized);
    assert.ok(actual.attributes.color.array instanceof Uint8Array && actual.attributes.color.normalized && actual.attributes.color.itemSize === 4);
    assert.ok(actual.attributes.paint.array instanceof Float32Array && !actual.attributes.paint.normalized && actual.attributes.paint.itemSize === 1);
  }
  for (const [n, tone] of coachTones.entries()) {
    const expected = crushedCoach(tone);
    expected.forEach((exp, i) => {
      const actual = unpackCar(received.cars[carKinds.length + n][i]);
      assert.ok(actual.attributes.finish.isFloat16BufferAttribute && actual.attributes.finish.itemSize === 4);
      assert.equal(actual.attributes.finish.array[3], 0x3c00);
      assert.deepEqual(actual.attributes.finish.array, exp.attributes.finish.array);
    });
  }
});

test('작은 먼지 그림은 큰 그림을 줄인 것과 같다', () => {
  const large = billowPixels(256), small = billowPixels(128), wide = 256 * atlas.across, off = [0, 0, 0, 0];
  assert.equal(small.length * 4, large.length);
  for (let y = 0; y < 128 * atlas.down; y++) for (let x = 0; x < wide / 2; x++) for (let c = 0; c < 4; c++) {
    const at = (y * 2 * wide + x * 2) * 4 + c, mean = (large[at] + large[at + 4] + large[at + wide * 4] + large[at + wide * 4 + 4]) / 4;
    off[c] += Math.abs(mean - small[(y * wide / 2 + x) * 4 + c]);
  }
  // 네 칸 모두 평균 차이가 255 단계의 3 아래다.
  off.forEach((sum, c) => assert.ok(sum * 4 / small.length < 3, `${c}: ${sum * 4 / small.length}`));
});

test('정상 수신·오류·취소 뒤에 작업 스레드를 닫고 실패하면 동기 계산을 허용한다', async t => {
  const original = globalThis.Worker;
  t.after(() => { if (original) globalThis.Worker = original; else delete globalThis.Worker; });
  let worker, asked, ended = 0;
  globalThis.Worker = class {
    constructor() { worker = this; }
    postMessage(side) { asked = side; }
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
  assert.equal(asked, sizes.cloud);
  globalThis.Worker = class { constructor() { throw new Error('스레드 없음'); } };
  assert.equal(await arrivalAssets(), undefined);
});

test('먼지와 차체 응답이 없으면 대기를 멈추고 스레드를 한 번만 종료한다', async t => {
  const original = globalThis.Worker;
  t.after(() => { if (original) globalThis.Worker = original; else delete globalThis.Worker; });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let opened = 0, ended = 0, asked;
  globalThis.Worker = class {
    constructor() { opened++; }
    postMessage(side) { asked = side; }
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
  assert.deepEqual([opened, ended, asked], [1, 1, sizes.cloud]);
});
