// 정본: 메모리와 끊김 · 남산 근접 화면의 평면도 처리
import test from 'node:test';
import assert from 'node:assert/strict';
import { closePlanWorker, drawTilePlan, keepNamsanPlanWorker, retainTilePlanWorker } from './world-real/plan-textures.js';

test('메뉴와 전투에서 같은 지면 작업자를 쓰고 마지막 지도가 닫힐 때 한 번 종료한다', async t => {
  const saved = [globalThis.Worker, globalThis.OffscreenCanvas];
  let created = 0, closed = 0;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    constructor() { created++; }
    postMessage({ id }) { this.onmessage({ data: { id } }); }
    terminate() { closed++; }
  };
  const leave = retainTilePlanWorker(), next = retainTilePlanWorker();
  t.after(() => {
    leave();
    next();
    for (const [i, key] of ['Worker', 'OffscreenCanvas'].entries()) {
      if (saved[i] === undefined) delete globalThis[key];
      else globalThis[key] = saved[i];
    }
  });
  assert.equal(created, 0);
  const draw = () => drawTilePlan({ width: 512, texture: {}, paved: {}, plan: {} }, { manifest: {} }, {}, [], []);
  await draw();
  t.mock.timers.tick(30000);
  closePlanWorker();
  leave();
  leave();
  await draw();
  assert.deepEqual([created, closed], [1, 0]);
  next();
  next();
  assert.deepEqual([created, closed], [1, 1]);
});

test('칸을 돌려쓴 뒤에 도착한 옛 조각은 새 그림과 지면 버퍼를 바꾸지 않는다', async t => {
  const saved = [globalThis.Worker, globalThis.OffscreenCanvas];
  const replies = [], requests = [];
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    postMessage({ id, tile }) {
      requests.push(structuredClone(tile.town));
      replies.push(data => this.onmessage({ data: { id, ...data } }));
    }
    terminate() {}
  };
  t.after(() => {
    closePlanWorker();
    for (const [i, key] of ['Worker', 'OffscreenCanvas'].entries()) {
      if (saved[i] === undefined) delete globalThis[key];
      else globalThis[key] = saved[i];
    }
  });
  const slot = { width: 512, texture: {}, paved: {}, plan: {} };
  let owner = 'old', closed = 0;
  const town = { own: new Set(['hall']), gates: [] };
  const draw = key => drawTilePlan(slot, { manifest: {} }, {}, [], [], false, {}, false, () => owner === key, key === 'new' ? town : undefined);
  const old = draw(owner);
  owner = 'new';
  const current = draw(owner);
  const plan = { close: () => assert.fail('새 그림 해제') };
  assert.deepEqual(requests, [undefined, town]);
  replies[1]({ plan, pixels: 'new surface', built: 'new road', shapes: { town: ['new hall'] } });
  assert.deepEqual((await current).shapes.town, ['new hall']);
  replies[0]({ plan: { close: () => closed++ }, pixels: 'old surface', built: 'old road', shapes: { town: ['old hall'] } });
  assert.equal(await old, undefined);
  assert.equal(closed, 1);
  assert.equal(slot.plan.image, plan);
  assert.equal(slot.texture.image.data, 'new surface');
  assert.equal(slot.paved.image.data, 'new road');
});

test('남산 근접 건물을 그리는 동안 평면도 작업자를 재사용하고 유휴 상태가 되면 종료한다', async t => {
  const saved = [globalThis.Worker, globalThis.OffscreenCanvas];
  const threads = [];
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    constructor() { threads.push(this); }
    postMessage({ id }) { this.onmessage({ data: { id } }); }
    terminate() { this.closed = true; }
  };
  t.after(() => {
    closePlanWorker();
    for (const [i, key] of ['Worker', 'OffscreenCanvas'].entries()) {
      if (saved[i] === undefined) delete globalThis[key];
      else globalThis[key] = saved[i];
    }
  });
  const draw = width => drawTilePlan({ width, texture: {}, paved: {}, plan: {} }, { manifest: {} }, {}, [], [], true);
  keepNamsanPlanWorker();
  assert.equal(threads.length, 0);
  await draw(512);
  t.mock.timers.tick(9200);
  keepNamsanPlanWorker();
  t.mock.timers.tick(1800);
  assert.ok(!threads[0].closed);
  await draw(1024);
  assert.equal(threads.length, 1);
  t.mock.timers.tick(10000);
  assert.ok(threads[0].closed);
  await draw(512);
  closePlanWorker();
  assert.equal(threads.length, 2);
  assert.ok(threads[1].closed);
});
