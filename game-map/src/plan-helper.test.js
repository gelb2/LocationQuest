// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { mapBuffers } from './mapped/buffer-pool.js';
import { pictureGate } from './world-real/map/gate.js';
import { closePlanWorker, drawTilePlan, emptyPools, helpersFor, planHelper, retainTilePlanWorker, sendSettingsSteps } from './world-real/plan-textures.js';

/** 맡긴 일을 쌓아 두고 `answer()` 할 때 답하는 작업자들. `cores` 는 기기의 코어 수다. */
function workers(t, cores = 4) {
  const saved = [globalThis.Worker, globalThis.OffscreenCanvas], made = [];
  t.mock.getter(navigator, 'hardwareConcurrency', () => cores);
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    constructor() { made.push(this); this.jobs = []; }
    postMessage({ id, empty, settings }) { if (empty === 'buffers') this.swept = (this.swept ?? 0) + 1; else if (empty) this.emptied = (this.emptied ?? 0) + 1; else if (settings) (this.settings ??= new Set()).add(id); else this.jobs.push(id); }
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

const finish = made => { for (const each of made) while (each.jobs.length) each.answer(); };

test('지도가 가려진 동안에는 두 작업자가 조각을 나눠 그리고, 걷히면 둘째를 비워 재웠다가 다시 쓴다', async t => {
  const made = workers(t), help = planHelper();
  help(true);
  const plans = [draw(), draw(), draw(), draw()];
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [2, 2]);
  made[1].answer();
  plans.push(draw());
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [2, 2], '덜 맡은 쪽이 다음 조각을 그린다');
  help(false);
  assert.equal(made[1].emptied, undefined, '맡은 조각을 다 그릴 때까지 비우지 않는다');
  finish([made[1], made[0]]);
  assert.deepEqual(made.map(({ emptied, closed }) => [emptied, closed]), [[undefined, undefined], [1, undefined]], '한 번 비우고 없애지 않는다');
  for (let again = 2; again < 4; again++) {
    help(true);
    plans.push(draw(), draw());
    assert.deepEqual(made.map(({ jobs }) => jobs.length), [1, 1], '재운 작업자를 다시 쓴다');
    help(false);
    finish(made);
    assert.equal(made[1].emptied, again);
  }
  assert.equal(made.length, 2, '스크립트를 다시 받지 않는다');
  await Promise.all(plans);
});

test('돌아온 메뉴 위에서 작전 화면을 열면 쉬던 작업자도 평면도를 나눠 그린다', async t => {
  const made = workers(t, 8), leave = retainTilePlanWorker(), help = planHelper(), gate = pictureGate(), veil = (on, by) => { gate.veil(on, by); help(gate.awaited); };
  t.after(() => { help(false); leave(); });
  const plans = [draw()];
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [1, 0, 0]);
  plans.push(draw());
  veil(true, 'home');
  plans.push(draw(), draw());
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [4, 0, 0], '돌아온 메뉴에서는 하나로 잇는다');
  veil(true, 'panel');
  plans.push(draw(), draw(), draw());
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [4, 2, 1], '출발지를 고르는 동안에는 나눠 그린다');
  veil(true, 'sortie');
  veil(false, 'panel');
  assert.equal(gate.awaited, true, '작전 화면을 걷어도 투입 준비는 이어진다');
  veil(false, 'sortie');
  plans.push(draw());
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [5, 2, 1], '메뉴로 돌아오면 새 조각은 첫 작업자만 맡는다');
  finish(made);
  assert.deepEqual(made.map(({ emptied, closed }) => [emptied, closed]), [[undefined, undefined], [1, undefined], [1, undefined]]);
  assert.equal(made.length, 3);
  await Promise.all(plans);
});

const send = () => { const steps = sendSettingsSteps({ hall: { height: 30 } }); let step; while (!(step = steps.next()).done); return step.value; };
const drawWith = settings => drawTilePlan({ width: 512, texture: {}, paved: {}, plan: {} }, { manifest: {} }, {}, [], [], false, settings);

test('건물 설정은 그 조각을 그릴 작업자에게 보낸다', async t => {
  const made = workers(t), help = planHelper(), plans = [];
  t.after(() => help(false));
  help(true);
  for (const each of [0, 1]) {
    plans.push(drawWith(send()));
    assert.deepEqual([made[each].settings.size, made[each].jobs.length], [1, 1]);
    assert.ok(made[each].settings.has(made[each].jobs[0] - 1));
  }
  finish(made);
  await Promise.all(plans);
});

test('함께 일할 작업자는 휴대폰에서 하나, 코어가 여덟 개 이상인 데스크톱에서 둘까지다', async t => {
  assert.deepEqual([helpersFor(true, 8), helpersFor(false, 2), helpersFor(false, 4), helpersFor(false, 8), helpersFor(false, 16), helpersFor(false)], [1, 1, 1, 2, 2, 1]);
  const made = workers(t, 8), help = planHelper();
  help(true);
  const plans = Array.from({ length: 7 }, draw);
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [3, 2, 2]);
  help(false);
  finish(made);
  await Promise.all(plans);
});

test('지도가 보이는 동안에는 작업자 하나가 차례로 그린다', async t => {
  const made = workers(t), plans = [draw(), draw(), draw()];
  assert.deepEqual(made.map(({ jobs }) => jobs.length), [3]);
  for (let i = 0; i < 3; i++) made[0].answer();
  await Promise.all(plans);
});

test('전투를 열 때 빈 배열만 비우고, 진행 중인 작업과 휴면 작업자를 유지한다', async t => {
  const made = workers(t, 8), help = planHelper();
  t.after(() => { help(false); mapBuffers.clear(); });
  emptyPools();
  assert.equal(made.length, 0, '비우려고 작업자를 만들지 않는다');
  help(true);
  const plans = [draw(), draw(), draw()], lent = mapBuffers.array(Uint8Array, 40_000).fill(5);
  mapBuffers.recycle(mapBuffers.array(Uint8Array, 90_000));
  assert.ok(mapBuffers.held > 0);
  emptyPools();
  assert.equal(mapBuffers.held + mapBuffers.surplusHeld, 0);
  assert.ok(lent.length === 40_000 && lent.every(value => value === 5));
  assert.deepEqual(made.map(w => [w.swept, w.emptied, w.jobs.length]), [[1, undefined, 1], [1, undefined, 1], [1, undefined, 1]]);
  help(false);
  finish(made);
  await Promise.all(plans);
  emptyPools();
  assert.deepEqual(made.map(w => [w.swept, w.emptied]), [[2, undefined], [1, 1], [1, 1]]);
  closePlanWorker();
  emptyPools();
  assert.deepEqual(made.map(w => w.swept), [2, 1, 1]);
});

test('둘째 작업자가 죽으면 첫 작업자만으로 잇고 다시 만들지 않는다. 그 작업자에 보낸 설정은 통째로 다시 싣는다', async t => {
  const made = workers(t), help = planHelper(), said = console.error;
  help(true);
  console.error = () => {};
  t.after(() => { console.error = said; help(false); });
  const kept = draw(), sent = send(), lost = draw().catch(() => {});
  assert.deepEqual(made.map(({ settings }) => settings?.size), [undefined, 1]);
  made[1].onerror({ preventDefault() {} });
  assert.ok(made[1].closed && !made[0].closed);
  let whole;
  const post = made[0].postMessage;
  made[0].postMessage = function (message) { whole ??= message.tile?.settings; post.call(this, message); };
  const moved = drawWith(sent), more = draw();
  assert.deepEqual(whole, { hall: { height: 30 } });
  assert.deepEqual([made.length, made[0].jobs.length], [2, 3], '첫 작업자가 맡은 일은 그대로다');
  finish([made[0]]);
  await Promise.all([kept, lost, moved, more]);
});
