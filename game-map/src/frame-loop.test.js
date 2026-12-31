import assert from 'node:assert/strict';
import test from 'node:test';
import { observeFrames } from './shared/visit-frames.js';
import { runFrames } from './mapped/frame-loop.js';

function fixture(t, draw, onError) {
  const errors = t.mock.method(console, 'error', () => {});
  const page = Object.assign(new EventTarget(), { hidden: false });
  const frames = new Map();
  let ticket = 0;
  const stop = runFrames(draw, page,
    callback => { frames.set(++ticket, callback); return ticket; }, id => frames.delete(id), onError);
  t.after(stop);
  return {
    page, stop, frames, errors,
    deliver(time) {
      assert.equal(frames.size, 1);
      const [id, callback] = frames.entries().next().value;
      frames.delete(id);
      callback(time);
    },
    hide(hidden) {
      page.hidden = hidden;
      page.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

for (const stage of ['step', 'draw']) {
  test(stage + ' 예외는 같은 오류를 노출하고 다음 프레임을 한 번 예약한다', t => {
    const failure = Error(stage), times = [], reports = [];
    function step() { if (stage === 'step' && times.length === 2) throw failure; }
    function draw() { if (stage === 'draw' && times.length === 2) throw failure; }
    const f = fixture(t, time => { times.push(time); step(); draw(); }, (...args) => reports.push(args));
    f.deliver(100);
    assert.throws(() => f.deliver(116), error => error === failure);
    f.deliver(132);
    f.deliver(148);
    assert.deepEqual(times, [0, 16, 32, 48]);
    assert.deepEqual(reports, [[failure, undefined]]);
    assert.equal(f.errors.mock.calls.length, 1);
    assert.equal(f.errors.mock.calls[0].arguments[0], failure);
  });
}

test('브라우저 시각이 거꾸로 가도 흐른 시간은 줄지 않는다', t => {
  const times = [], f = fixture(t, time => times.push(time));
  for (const at of [5000, 5016, 3000, 3016, 3032]) f.deliver(at);
  assert.deepEqual(times, [0, 16, 16, 32, 48]);
});

test('정상 프레임은 연속 실패 횟수를 초기화하고 재시도는 한 번만 작동한다', t => {
  const retries = [], times = [];
  const f = fixture(t, time => {
    times.push(time);
    if (times.length !== 3) throw Error('frame');
  }, (_, retry) => { if (retry) retries.push(retry); });
  const fail = time => assert.throws(() => f.deliver(time), /frame/);
  fail(0);
  fail(16);
  f.deliver(32);
  fail(48);
  fail(64);
  assert.equal(retries.length, 0);
  fail(80);
  assert.equal(f.frames.size, 0);
  assert.equal(retries.length, 1);
  f.hide(true);
  f.hide(false);
  assert.equal(f.frames.size, 0);
  retries[0]();
  retries[0]();
  fail(10000);
  assert.equal(times.at(-1), 80);
  fail(10016);
  fail(10032);
  assert.equal(retries.length, 2);
  retries[0]();
  assert.equal(f.frames.size, 0);
  f.stop();
  f.stop();
  retries[1]();
  f.hide(false);
  assert.equal(f.frames.size, 0);
});

test('숨긴 동안 재시도하면 보일 때 한 번만 재개하고 비활성 시간은 빼 준다', t => {
  let resume, count = 0, elapsed;
  const f = fixture(t, now => {
    if (++count <= 3) throw Error('frame');
    elapsed = now;
  }, (_, retry) => { resume = retry; });
  for (const time of [0, 16, 32]) assert.throws(() => f.deliver(time), /frame/);
  f.hide(true);
  resume();
  resume();
  assert.equal(f.frames.size, 0);
  f.hide(false);
  f.deliver(20000);
  assert.equal(elapsed, 32);
  f.deliver(20016);
  assert.equal(elapsed, 48);
  f.stop();
  assert.equal(f.frames.size, 0);
});

test('실패한 콜백이 직접 종료하면 다시 예약하지 않는다', t => {
  const f = fixture(t, () => { f.stop(); throw Error('disposed'); });
  assert.throws(() => f.deliver(30), /disposed/);
  assert.equal(f.frames.size, 0);
});

test('별도 복구 버튼이 없는 지도는 새 입력 한 번에 재시도한다', t => {
  const f = fixture(t, () => { throw Error('draw'); });
  for (const time of [0, 16, 32]) assert.throws(() => f.deliver(time), /draw/);
  f.page.dispatchEvent(Object.assign(new Event('keydown'), { repeat: true }));
  assert.equal(f.frames.size, 0);
  f.page.dispatchEvent(new Event('pointerdown'));
  f.page.dispatchEvent(new Event('keydown'));
  for (const time of [48, 64, 80]) assert.throws(() => f.deliver(time), /draw/);
  f.stop();
  f.page.dispatchEvent(new Event('pointerdown'));
  assert.equal(f.frames.size, 0);
});

test('오류를 알리는 코드가 실패해도 원래 오류가 보이고 재시도할 수 있다', t => {
  const failure = Error('draw'), report = Error('report');
  const f = fixture(t, () => { throw failure; }, () => { throw report; });
  for (const time of [0, 16, 32]) assert.throws(() => f.deliver(time), error => error === failure);
  assert.equal(f.errors.mock.calls.length, 6);
  assert.equal(f.errors.mock.calls.at(-1).arguments[0], report);
  assert.equal(f.frames.size, 0);
  f.page.dispatchEvent(new Event('keydown'));
  assert.equal(f.frames.size, 1);
});

test('기존 프레임 사이의 간격만 더하고 숨긴 시간과 25ms 이하는 느린 프레임에서 뺀다', t => {
  const f = fixture(t, () => {}), sample = { frames: 0, ms: 0, slow: 0 };
  observeFrames(sample);
  t.after(() => observeFrames(undefined));
  f.deliver(0); f.deliver(25); f.deliver(51); f.hide(true); f.hide(false);
  f.deliver(2000); f.deliver(2015);
  observeFrames(undefined); f.deliver(2050);
  assert.deepEqual(sample, { frames: 3, ms: 66, slow: 1 });
});
