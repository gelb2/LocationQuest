// 정본: 메모리와 끊김 · 남산 근접 화면의 평면도 처리
import test from 'node:test';
import assert from 'node:assert/strict';
import { closePlanWorker, drawTilePlan, keepNamsanPlanWorker } from './world-real/plan-textures.js';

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
