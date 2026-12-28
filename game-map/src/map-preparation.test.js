// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { pictureGate } from './world-real/map/gate.js';
import { mapPreparation } from './world-real/map/preparation.js';

test('돌아온 작전 화면은 화면 갱신 없이 출발지를 준비하고 오프닝은 화면 갱신을 따른다', async t => {
  const gate = pictureGate(), guest = {}, frames = [], timers = [];
  t.mock.method(performance, 'now', () => 1000);
  const frame = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame');
  Object.defineProperty(globalThis, 'requestAnimationFrame', { configurable: true, value: work => frames.push(work) });
  t.after(() => {
    if (frame) Object.defineProperty(globalThis, 'requestAnimationFrame', frame);
    else delete globalThis.requestAnimationFrame;
  });
  t.mock.method(globalThis, 'setTimeout', (work, delay) => {
    assert.equal(delay, 1);
    timers.push(work);
  });
  const { prepare } = mapPreparation(gate, () => guest, () => false);
  gate.veil(true, 'home');
  gate.veil(true, 'panel');
  const plan = prepare(() => '출발지');
  assert.deepEqual([timers.length, frames.length], [1, 0]);
  timers.shift()();
  assert.equal(await plan, '출발지');

  guest.calm = true;
  gate.veil(true, 'sortie');
  const opening = prepare(() => '첫 시야');
  assert.deepEqual([timers.length, frames.length], [0, 1]);
  frames.shift()();
  assert.equal(await opening, '첫 시야');

  guest.calm = false;
  gate.veil(false, 'sortie');
  gate.veil(false, 'panel');
  const menu = prepare(() => '메뉴');
  assert.deepEqual([timers.length, frames.length], [0, 1]);
  frames.shift()();
  assert.equal(await menu, '메뉴');
});
