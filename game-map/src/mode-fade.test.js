// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
import assert from 'node:assert/strict';
import test from 'node:test';
import { mountModeFade } from './battle/on-page/mode-fade.js';

let played, order;
const veil = { style: {}, setAttribute() {}, animate(_, { duration }) { played.push(duration); order.push(duration); return { finished: Promise.resolve(), cancel() {} }; } };
Object.assign(globalThis, {
  document: { createElement: () => veil, body: { append() {} } },
  matchMedia: () => ({ matches: false }), requestAnimationFrame: run => { order.push('장'); setTimeout(run); },
});
const fade = mountModeFade();
/** 전환 한 번의 밝아짐과 걷힘(ms), 소리를 섞는 시간(초). */
async function change(...rest) {
  played = []; order = [];
  let mixed;
  await fade(() => undefined, false, seconds => { mixed = seconds; }, () => { order.push('바꿈'); }, ...rest);
  return { played, mixed, order };
}

test('세워 둔 첫 화면에서 투입하면 밝아지고 걷히는 시간이 짧다', async () => {
  assert.deepEqual(await change(true, true), { played: [200, 400], mixed: .6, order: [200, '바꿈', '장', '장', 400] });
  assert.equal(veil.hidden, true);
});

test('다른 전환은 0.35초 밝아지고 0.7초 걷힌다', async () => {
  for (const given of [[], [true], [true, false]]) assert.deepEqual((await change(...given)).played, [350, 700]);
  assert.equal((await change()).mixed, 1.05);
});
