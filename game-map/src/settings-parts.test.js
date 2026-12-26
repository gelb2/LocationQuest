// 정본: 메모리와 끊김 · 조각의 건물 설정을 나누어 보내기
import test from 'node:test';
import assert from 'node:assert/strict';
import { closePlanWorker, drawTilePlan, sendSettingsSteps } from './world-real/plan-textures.js';
import { earlySettings } from './world-real/settings-parts.js';

const settings = count => Object.fromEntries(Array.from({ length: count }, (_, index) => ['osm/way/' + index, { v: 1, wall: { tone: index } }]));

test('건물 설정은 100채씩 나누어 보내고, 평면도 요청에는 번호만 실린다', async t => {
  const saved = [globalThis.Worker, globalThis.OffscreenCanvas], sent = [];
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    postMessage(message) { sent.push(message); if (message.tile) this.onmessage({ data: { id: message.id, levels: { data: new Uint8Array(4), width: 1 } } }); }
    terminate() {}
  };
  t.after(() => { closePlanWorker(); [globalThis.Worker, globalThis.OffscreenCanvas] = saved; });
  const entries = settings(250), steps = sendSettingsSteps(entries), worker = earlySettings();
  let step, rests = 0;
  while (!(step = steps.next()).done) rests++;
  assert.equal(rests, 2);
  assert.deepEqual(sent.map(({ settings }) => Object.keys(settings).length), [100, 100, 50]);
  await drawTilePlan({ width: 512, texture: {}, paved: {}, plan: {} }, { manifest: {} }, {}, [], [], false, step.value);
  assert.equal(typeof sent.at(-1).tile.settings, 'number');
  for (const { id, settings } of sent.slice(0, 3)) worker.keep(id, settings);
  const got = worker.take(sent.at(-1).tile.settings);
  assert.deepEqual(got, entries);
  assert.deepEqual(Object.keys(got), Object.keys(entries));
});

test('설정이 섞여 와도 조각마다 제 것을 받고, 받지 못한 설정은 오류로 알린다', () => {
  const worker = earlySettings();
  worker.keep(1, { a: 1 }); worker.keep(2, { b: 1 }); worker.keep(1, { c: 1 });
  assert.deepEqual(worker.take(1), { a: 1, c: 1 });
  assert.deepEqual(worker.take(2), { b: 1 });
  assert.throws(() => worker.take(1), /설정이 평면도 작업자에 없습니다/u);
  assert.deepEqual(worker.take({ d: 1 }), { d: 1 });
  assert.equal(worker.take(undefined), undefined);
  for (let id = 10; id < 19; id++) worker.keep(id, { [id]: 1 });
  assert.throws(() => worker.take(10));
  assert.deepEqual(worker.take(11), { 11: 1 });
});
