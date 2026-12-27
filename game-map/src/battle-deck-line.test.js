import assert from 'node:assert/strict';
import test from 'node:test';
import { deckLine } from '../tools/deck-line.mjs';
import { containsPoint } from './mapped/polygon-coverage.js';

const leaves = (deck, line) => {
  let out = 0;
  for (let i = 1; i < line.length; i++) for (let j = 0; j <= 40; j++) {
    const [a, b] = [line[i - 1], line[i]];
    if (!containsPoint(deck, [a[0] + (b[0] - a[0]) * j / 40, a[1] + (b[1] - a[1]) * j / 40])) out++;
  }
  return out;
};

test('연결로가 갈라진 다리에서도 가운데 길은 상판 위에만 난다', () => {
  // 폭 20m 본선이 200m 이어지고, 60m 지점에서 연결로가 갈라져 25m 떨어진 채 끝까지 간다.
  const holes = [], ring = [[0, 0], [200, 0], [200, 20], [80, 20], [100, 45], [200, 45], [200, 57], [95, 57], [60, 20], [0, 20], [0, 0]];
  const line = deckLine({ ring });
  assert.equal(leaves({ ring, holes }, line), 0);
  assert.ok(line[0][0] < 1 && line.at(-1)[0] > 199, '양 끝까지 잇는다');
  assert.ok(line.at(-1)[1] < 20, '더 넓은 본선을 따라간다');
});

test('갈라지지 않는 다리는 가운데를 곧게 지난다', () => {
  const ring = [[0, 0], [300, 0], [300, 24], [0, 24], [0, 0]], line = deckLine({ ring });
  assert.ok(line.every(([, z]) => Math.abs(z - 12) < 1e-6));
  assert.ok(line.length > 10 && line.length < 18);
});

test('넓은 상판에서 갈라진 좁은 상판은 이음이 갈림목에 닿아도 끝까지 잇는다', () => {
  // 폭 30m, 길이 300m인 상판의 오른쪽 끝에서 폭 8m 상판이 150m 더 간다. 월드컵대교 북쪽의 모양이다.
  const ring = [[0, 0], [450, 0], [450, 8], [300, 8], [300, 30], [0, 30], [0, 0]], line = deckLine({ ring }, ([x]) => Math.abs(x - 300) < 30);
  assert.ok(line.at(-1)[0] > 440 || line[0][0] > 440, `좁은 상판의 끝 ${JSON.stringify([line[0], line.at(-1)])}`);
});
