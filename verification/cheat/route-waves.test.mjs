// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import test from 'node:test';
import assert from 'node:assert/strict';
import { quietLimit, watchWaves } from './route-waves.mjs';

const both = (ground, air) => ({ ground: { spawned: ground[0], kills: ground[1] }, air: { spawned: air[0], kills: air[1] } });

test('지상과 공중이 저마다 등장이나 격파를 이어 가면 시간을 새로 잰다', () => {
  const watch = watchWaves();
  watch({ clock: 0, ...both([5, 0], [2, 0]) });
  watch({ clock: quietLimit, ...both([5, 1], [3, 0]) });
  watch({ clock: quietLimit * 2, ...both([6, 1], [3, 1]) });
  assert.equal(watch({ clock: quietLimit * 3, ...both([6, 1], [3, 1]) }), quietLimit);
});

test('적이 남은 채 등장과 격파가 모두 멈추면 실패한다', () => {
  // 짧은 길 3,447초부터 실제로 멈췄던 표본이다.
  const watch = watchWaves(), stalled = { ...both([1000, 920], [662, 621]), alive: 4, wave: 73 };
  watch({ clock: 3447, ...stalled });
  watch({ clock: 3569, ...stalled });
  assert.throws(() => watch({ clock: 3608, ...stalled }), /161초 동안 없음.*"alive":4/);
});

test('공중 적이 계속 나와도 지상 적이 멈추면 실패한다', () => {
  const watch = watchWaves();
  watch({ clock: 5000, ...both([2300, 2200], [1400, 1390]) });
  watch({ clock: 5100, ...both([2300, 2200], [1450, 1440]) });
  assert.throws(() => watch({ clock: 5151, ...both([2300, 2200], [1480, 1470]) }), /^AssertionError.*지상 등장·격파가 151초/);
});

test('지상 적만 나오고 공중 적이 멈춰도 실패한다', () => {
  const watch = watchWaves();
  watch({ clock: 0, ...both([10, 0], [6, 6]) });
  assert.throws(() => watch({ clock: quietLimit + 1, ...both([30, 20], [6, 6]) }), /공중 등장·격파/);
});

test('등장·격파 수를 읽지 못한 표본은 통과시키지 않는다', () => {
  assert.throws(() => watchWaves()({ clock: 10, ...both([undefined, 0], [0, 0]) }), /누락/);
  assert.throws(() => watchWaves()({ clock: 10, ground: { spawned: 0, kills: 0 } }), /공중 등장·격파 수 누락/);
});
