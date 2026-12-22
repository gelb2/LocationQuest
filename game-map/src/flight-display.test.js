// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { getEventListeners } from 'node:events';
import { prepareFlightDisplay } from './world-real/flight-display.js';

function screen() {
  const pending = new Map();
  let id = 0;
  return {
    requestAnimationFrame(callback) { pending.set(++id, callback); return id; },
    cancelAnimationFrame(id) { pending.delete(id); },
    get size() { return pending.size; },
    display(time) {
      const current = Array.from(pending.values());
      pending.clear();
      for (const callback of current) callback(time);
    },
  };
}

test('서로 다른 화면 갱신에 그린 뒤 마지막 GPU 제출이 끝날 때까지 메뉴를 닫아 둔다', async () => {
  const clock = screen(), events = [];
  const { signal } = new AbortController();
  const gpu = Promise.withResolvers();
  const result = prepareFlightDisplay(t => events.push(t), () => {
    events.push('제출');
    return gpu.promise;
  }, signal, clock).then(times => { events.push('메뉴'); return times; });
  for (const t of [12, 30, 128]) {
    assert.equal(clock.size, 1);
    clock.display(t);
  }
  await Promise.resolve();
  assert.deepEqual(events, [12, 30, 128, '제출']);
  gpu.resolve();
  assert.deepEqual(await result, [12, 30, 128]);
  assert.equal(events.at(-1), '메뉴');
  assert.equal(clock.size, 0);
  assert.equal(getEventListeners(signal, 'abort').length, 0);
});

test('화면을 닫으면 다음 갱신이 없는 숨은 탭에서도 대기를 끝낸다', async () => {
  for (let n = 0; n <= 3; n++) {
    const clock = screen(), controller = new AbortController();
    const result = prepareFlightDisplay(() => {}, assert.fail, controller.signal, clock);
    for (let i = 0; i < n; i++) clock.display(i * 16);
    controller.abort();
    await assert.rejects(result, { name: 'AbortError' });
    assert.equal(clock.size, 0);
    assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  }
});

test('그리기와 GPU 완료 확인 중 어느 쪽이 실패해도 준비 완료를 보고하지 않는다', async () => {
  for (const when of ['화면', 'GPU']) {
    const clock = screen(), { signal } = new AbortController();
    const fail = () => { throw new Error(when); };
    const result = prepareFlightDisplay(when === '화면' ? fail : () => {}, fail, signal, clock);
    for (let i = 0; i < 3; i++) clock.display(i * 16);
    await assert.rejects(result, { message: when });
    assert.equal(clock.size, 0);
    assert.equal(getEventListeners(signal, 'abort').length, 0);
  }
});
