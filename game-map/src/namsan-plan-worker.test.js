// 정본: 메모리와 끊김 · 남산 근접 화면의 평면도 처리
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { closePlanWorker, drawTilePlan, inflateInWorker, keepNamsanPlanWorker, planWorkers, releasePlanBuffers, retainTilePlanWorker } from './world-real/plan-textures.js';

test('메뉴와 전투에서 같은 지면 작업자를 쓰고 마지막 지도가 닫힐 때 한 번 종료한다', async t => {
  const saved = [globalThis.Worker, globalThis.OffscreenCanvas];
  let created = 0, closed = 0;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    constructor() { created++; }
    postMessage({ id }) { this.onmessage({ data: { id, levels: { data: new Uint8Array(4), width: 1 } } }); }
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
  const all = planWorkers();
  assert.deepEqual([created, closed], [all, 0], '함께 일할 작업자까지 첫 조각에서 띄우고 다시 만들지 않는다');
  next();
  next();
  assert.deepEqual([created, closed], [all, all]);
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
  let owner = 'old';
  const town = { own: new Set(['hall']), gates: [] };
  const draw = key => drawTilePlan(slot, { manifest: {} }, {}, [], [], false, {}, false, () => owner === key, key === 'new' ? town : undefined);
  const old = draw(owner);
  owner = 'new';
  const current = draw(owner);
  const levels = () => ({ data: new Uint8Array(65536), width: 1 }), fresh = levels(), stale = levels();
  assert.deepEqual(requests, [undefined, town]);
  const wall = new Float32Array(8192), previous = new Uint8Array(65536), shared = new Uint8Array(65536);
  const later = new Uint8Array(32768);
  const view = wall.subarray(100);
  replies[1]({ levels: fresh, pixels: 'new surface', built: 'new road', shapes: { town: ['new hall'], wall, shared }, buffers: [wall.buffer] });
  assert.deepEqual((await current).shapes.town, ['new hall']);
  replies[0]({ levels: stale, pixels: 'old surface', built: 'old road', shapes: { town: ['old hall'] }, buffers: [previous.buffer, stale.data.buffer] });
  assert.equal(await old, undefined);
  assert.equal(stale.data.length, 0);
  assert.equal(slot.plan.image.data, fresh.data);
  assert.deepEqual(slot.plan.mipmaps.map(({ width }) => width), [1]);
  assert.equal(slot.texture.image.data, 'new surface');
  assert.equal(slot.paved.image.data, 'new road');
  // 아직 지도에 서 있는 건물의 좌표는 무너지는 순간까지 쓸 수 있다.
  view[7] = -42;
  assert.equal(wall[107], -42);
  assert.equal(previous.byteLength, 0);
  releasePlanBuffers(slot);
  releasePlanBuffers(slot);
  assert.equal(wall.byteLength, 0);
  assert.equal(view.byteLength, 0);
  assert.equal(shared.byteLength, 65536);
  owner = 'later';
  const next = draw(owner);
  replies[2]({ levels: levels(), pixels: later, buffers: [later.buffer] });
  await next;
  assert.equal(slot.texture.image.data.byteLength, 32768);
  releasePlanBuffers(slot);
  assert.equal(later.byteLength, 0);
});

test('남산 근접 건물을 그리는 동안 평면도 작업자를 재사용하고 유휴 상태가 되면 종료한다', async t => {
  const saved = [globalThis.Worker, globalThis.OffscreenCanvas];
  const threads = [];
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    constructor() { threads.push(this); }
    postMessage({ id }) { this.onmessage({ data: { id, levels: { data: new Uint8Array(4), width: 1 } } }); }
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

test('지면 작업자가 죽으면 다음 조각에서 새로 만들고, 이어서 두 번 죽으면 그만 만든다', async t => {
  const saved = [globalThis.Worker, globalThis.OffscreenCanvas], made = [];
  let dies = true;
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    constructor() { made.push(this); }
    postMessage({ id }) { queueMicrotask(() => dies ? this.onerror({ preventDefault() {} }) : this.onmessage({ data: { id, bytes: new Uint8Array(1) } })); }
    terminate() {}
  };
  const leave = retainTilePlanWorker();
  t.after(() => {
    leave();
    for (const [i, key] of ['Worker', 'OffscreenCanvas'].entries()) {
      if (saved[i] === undefined) delete globalThis[key];
      else globalThis[key] = saved[i];
    }
  });
  const read = () => inflateInWorker(gzipSync('{}')), firsts = () => made.length - (planWorkers() - 1);
  await read();
  dies = false;
  await read();
  assert.equal(firsts(), 2, '죽은 뒤 다시 만들지 않았다');
  dies = true;
  await read();
  await read();
  assert.equal(firsts(), 3);
  await read();
  await read();
  assert.equal(firsts(), 3, '이어서 두 번 죽었는데 또 만들었다');
});
