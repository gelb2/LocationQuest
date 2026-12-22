// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import test from 'node:test';
import { tankMark, tankMarkSize } from './battle/tank-mark.js';

function canvas() {
  const calls = [];
  const context = new Proxy({}, { get: (target, name) => target[name] ?? ((...args) => calls.push([name, ...args])), set: (target, name, value) => { target[name] = value; return true; } });
  return { calls, getContext: () => context };
}

test('전차 표식은 한 번 그려 두고 전차 자리에 차체 방향으로 같은 크기로 찍는다', () => {
  const sprite = canvas(), map = canvas();
  const mark = tankMark(sprite), drawn = sprite.calls.length;
  assert.ok(drawn > 0);
  // 지도는 +z 가 아래다. yaw 0 은 남쪽, π/2 는 동쪽, π 는 북쪽을 본다.
  for (const [yaw, ahead] of [[0, [0, 1]], [Math.PI / 2, [1, 0]], [Math.PI, [0, -1]], [-Math.PI / 2, [-1, 0]]]) {
    map.calls.length = 0;
    mark.draw(map.getContext(), 120, 80, yaw);
    assert.deepEqual(map.calls.find(call => call[0] === 'translate'), ['translate', 120, 80]);
    const turn = map.calls.find(call => call[0] === 'rotate')[1];
    // 그림의 앞 (0, -1) 을 turn 만큼 돌린 방향
    assert.ok(Math.hypot(Math.sin(turn) - ahead[0], -Math.cos(turn) - ahead[1]) < 1e-9, 'yaw ' + yaw);
    assert.deepEqual(map.calls.find(call => call[0] === 'drawImage').slice(1),
      [sprite, -tankMarkSize / 2, -tankMarkSize / 2, tankMarkSize, tankMarkSize]);
  }
  assert.equal(sprite.calls.length, drawn, '찍을 때마다 그림을 다시 만들었다');
});
