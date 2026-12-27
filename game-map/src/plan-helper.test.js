// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { mapBuffers } from './mapped/buffer-pool.js';
import { closePlanWorker, drawTilePlan, emptyPools, helpersFor, planHelper } from './world-real/plan-textures.js';

/** 맡긴 일을 쌓아 두고 `answer()` 할 때 답하는 작업자들. `cores` 는 기기의 코어 수다. */
function workers(t, cores = 4) {
  const saved = [globalThis.Worker, globalThis.OffscreenCanvas], made = [];
  t.mock.getter(navigator, 'hardwareConcurrency', () => cores);
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    constructor() { made.push(this); this.jobs = []; }
    postMessage({ id, empty }) { if (empty) this.emptied = (this.emptied ?? 0) + 1; else this.jobs.push(id); }
    answer() { this.onmessage({ data: { id: this.jobs.shift(), levels: { data: new Uint8Array(4), width: 1 } } }); }
    terminate() { this.closed = true; }
  };
  t.after(() => {
    closePlanWorker();
    for (const [i, key] of ['Worker', 'OffscreenCanvas'].entries()) if (saved[i] === undefined) delete globalThis[key]; else globalThis[key] = saved[i];
  });
  return made;
}
const draw = () => drawTilePlan({ width: 512, texture: {}, paved: {}, plan: {} }, { manifest: {} }, {}, [], []);

test('지도가 가려진 동안에는 두 작업자가 조각을 나눠 그리고, 걷히면 둘째를 닫는다', async t => {
  const made = workers(t), help = planHelper();
  help(true);
  const plans = [draw()];
  assert.equal(made.length, 1, '첫 작업자가 놀고 있으면 둘째를 만들지 않는다');
  plans.push(draw(), draw(), draw());
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [2, 2]);
  made[1].answer();
  plans.push(draw());
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [2, 2], '덜 맡은 쪽이 다음 조각을 그린다');
  help(false);
  assert.ok(!made[1].closed, '맡은 조각을 다 그릴 때까지 둔다');
  made[1].answer(); made[1].answer();
  assert.ok(made[1].closed && !made[0].closed);
  made[0].answer(); made[0].answer();
  await Promise.all(plans);
});

test('함께 일할 작업자는 휴대폰에서 하나, 코어가 여덟 개 이상인 데스크톱에서 둘까지다', async t => {
  assert.deepEqual([helpersFor(true, 8), helpersFor(false, 2), helpersFor(false, 4), helpersFor(false, 8), helpersFor(false, 16), helpersFor(false)], [1, 1, 1, 2, 2, 1]);
  const made = workers(t, 8), help = planHelper();
  help(true);
  const plans = Array.from({ length: 7 }, draw);
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [3, 2, 2]);
  help(false);
  for (const each of [made[1], made[2], made[0]]) while (each.jobs.length) each.answer();
  assert.deepEqual(made.map(({ closed }) => Boolean(closed)), [false, true, true], '걷히면 첫 작업자만 남긴다');
  await Promise.all(plans);
});

test('지도가 보이는 동안에는 작업자 하나가 차례로 그린다', async t => {
  const made = workers(t), plans = [draw(), draw(), draw()];
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [3]);
  for (let i = 0; i < 3; i++) made[0].answer();
  await Promise.all(plans);
});

test('전투 화면을 열기 전에 이 스레드와 살아 있는 작업자 모두의 빈 배열을 비우고, 맡긴 일은 그대로 이어진다', async t => {
  const made = workers(t), help = planHelper();
  emptyPools();
  assert.equal(made.length, 0, '비우려고 작업자를 만들지 않는다');
  help(true);
  const plans = [draw(), draw()], lent = mapBuffers.array(Uint8Array, 40_000).fill(5);
  mapBuffers.recycle(mapBuffers.array(Uint8Array, 90_000));
  assert.ok(mapBuffers.held > 0);
  emptyPools();
  assert.equal(mapBuffers.held + mapBuffers.surplusHeld, 0);
  assert.ok(lent.length === 40_000 && lent.every(value => value === 5), '빌려 간 배열은 끊지 않는다');
  assert.deepEqual(made.map(({ emptied, jobs }) => [emptied, jobs.length]), [[1, 1], [1, 1]]);
  help(false);
  made[1].answer(); made[0].answer();
  await Promise.all(plans);
  emptyPools();
  assert.deepEqual(made.map(({ emptied }) => emptied), [2, 1], '닫은 작업자에는 보내지 않는다');
});

test('둘째 작업자가 죽으면 첫 작업자만으로 잇고 다시 만들지 않는다', async t => {
  const made = workers(t), help = planHelper(), said = console.error;
  help(true);
  console.error = () => {};
  t.after(() => { console.error = said; help(false); });
  const kept = draw(), lost = draw().catch(() => {});
  made[1].onerror({ preventDefault() {} });
  assert.ok(made[1].closed && !made[0].closed);
  draw(); draw();
  assert.deepEqual([made.length, made[0].jobs.length], [2, 3], '첫 작업자가 맡은 일은 그대로다');
  for (let i = 0; i < 3; i++) made[0].answer();
  await Promise.all([kept, lost]);
});
