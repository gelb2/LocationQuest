// 정본: 메모리와 끊김 · 꼭짓점이 많은 외곽에서 점의 안팎을 가리기
import test from 'node:test';
import assert from 'node:assert/strict';
import { containsAt } from './mapped/polygon-coverage.js';

/** 규칙 그대로 모든 변을 세는 셈. */
function plain(ring, x, z) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], [bx, bz] = ring[i];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}
function river(corners, seed) {
  let state = seed;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647;
  const ring = Array.from({ length: corners }, (_, index) => { const turn = index / corners * Math.PI * 2, reach = 200 + random() * 180; return [Math.round(Math.cos(turn) * reach * 10) / 10, Math.round(Math.sin(turn) * reach * .4 * 10) / 10]; });
  return { ring: [...ring, ring[0]], random };
}

test('꼭짓점이 많은 외곽의 안팎은 모든 변을 세는 셈과 같다', () => {
  for (const corners of [130, 700, 4000]) {
    const { ring, random } = river(corners, corners), hole = ring.map(([x, z]) => [x / 3, z / 3]), lake = { ring, holes: [hole] };
    for (let i = 0; i < 4000; i++) {
      // 꼭짓점과 같은 높이, 외곽의 남북 끝도 묻는다.
      const corner = ring[Math.floor(random() * ring.length)], x = (random() - .5) * 900, z = i % 3 ? (random() - .5) * 400 : corner[1];
      assert.equal(containsAt(lake, x, z), plain(ring, x, z) && !plain(hole, x, z), `${corners} ${x},${z}`);
    }
  }
  assert.equal(containsAt({ ring: Array(200).fill([3, 4]), holes: [] }, 3, 4), false);
});

test('외곽의 꼭짓점이 늘거나 줄면 다시 센다', () => {
  const { ring } = river(400, 9), lake = { ring, holes: [] };
  for (let i = 0; i < 10; i++) assert.equal(containsAt(lake, 0, 0), true);
  ring.splice(1, 199);
  for (let i = 0; i < 10; i++) for (const z of [-60, -5, 5, 60]) assert.equal(containsAt(lake, 0, z), plain(ring, 0, z));
});

test('같은 강을 여러 번 물으면 꼭짓점 4,000개를 다시 읽지 않는다', () => {
  const { ring } = river(4000, 5);
  let read = 0;
  const lake = { ring: new Proxy(ring, { get: (list, key) => { if (typeof key === 'string' && /^\d+$/u.test(key)) read++; return Reflect.get(list, key); } }), holes: [] };
  for (let i = 0; i < 6; i++) containsAt(lake, i, i);
  read = 0;
  for (let i = 0; i < 100; i++) containsAt(lake, i, i / 2);
  assert.ok(read < 100 * 200, `점 하나에 꼭짓점 ${read / 100}개를 읽었다`);
});
