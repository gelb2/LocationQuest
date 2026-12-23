// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import test from 'node:test';
import assert from 'node:assert/strict';
import { quietLimit, watchWaves } from './route-waves.mjs';

test('등장이나 격파가 하나라도 이어지면 시간을 새로 잰다', () => {
  const watch = watchWaves();
  watch({ clock: 0, spawned: 5, kills: 0 });
  watch({ clock: quietLimit, spawned: 5, kills: 1 });
  watch({ clock: quietLimit * 2, spawned: 6, kills: 1 });
  assert.equal(watch({ clock: quietLimit * 3, spawned: 6, kills: 1 }), quietLimit);
});

test('적이 남은 채 등장과 격파가 모두 멈추면 실패한다', () => {
  // 짧은 길 3,447초부터 실제로 멈췄던 표본이다.
  const watch = watchWaves(), stalled = { spawned: 1662, kills: 1541, alive: 4, wave: 73 };
  watch({ clock: 3387, ...stalled, kills: 1540 });
  watch({ clock: 3447, ...stalled });
  watch({ clock: 3569, ...stalled });
  assert.throws(() => watch({ clock: 3608, ...stalled }), /161초 동안 없음.*"alive":4/);
});

test('등장·격파 수를 읽지 못한 표본은 통과시키지 않는다', () => {
  assert.throws(() => watchWaves()({ clock: 10, spawned: undefined, kills: 0 }), /누락/);
});
