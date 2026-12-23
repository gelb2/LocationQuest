import test from 'node:test';
import assert from 'node:assert/strict';
import { looseChunks, ruinBars, ruinChunks, ruinFrame } from './battle/ruin-frame.js';
import { containsPoint } from './mapped/polygon-coverage.js';

const seeded = start => { let state = start; return () => (state = state * 16807 % 2147483647) / 2147483647; };
const building = (w, d, yaw = .4) => {
  const b = { x: 100, z: -50, w, d, yaw, holes: [] };
  const cos = Math.cos(yaw), sin = Math.sin(yaw), at = (u, v) => [b.x + u * cos + v * sin, b.z - u * sin + v * cos];
  b.ring = [at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2), at(-w / 2, -d / 2)];
  return b;
};
const turned = (b, u, v) => { const cos = Math.cos(b.yaw), sin = Math.sin(b.yaw); return [b.x + u * cos + v * sin, b.z - u * sin + v * cos]; };

for (const [w, d] of [[7, 7], [25, 20], [100, 50]]) test(`${w}×${d}m 건물의 뼈대는 윤곽 안에 서고 잔해 상한을 지킨다`, () => {
  const b = building(w, d), frame = () => ruinFrame(b, 3, seeded(91), turned, () => 2);
  const { columns, beams } = frame();
  assert.ok(columns.length >= 4 && columns.length <= 12);
  assert.ok(beams.length >= 3 && beams.length <= 7);
  for (const [x, z, base, tall] of columns) {
    assert.ok(containsPoint(b, [x, z]));
    assert.ok(base === 2 && tall >= 3 && tall <= 6);
  }
  for (const [p, q] of beams) assert.ok(columns.includes(p) && columns.includes(q) && Math.hypot(p[0] - q[0], p[1] - q[1]) < Math.max(9, Math.sqrt(w * d / 90) * 1.6));
  assert.deepEqual(frame(), { columns, beams });
  const standing = columns.length + beams.length, chunks = ruinChunks(w * d, standing);
  assert.ok(standing <= 19 && standing + chunks <= 110 && standing + chunks + Math.min(ruinBars, chunks * .5) <= 150);
  assert.ok(looseChunks <= 55);
});

test('윤곽이 가늘어 모서리가 모두 밖이면 뼈대를 세우지 않는다', () => {
  const b = building(10, 10);
  b.ring = [[0, 0], [1, 0], [0, 1], [0, 0]];
  assert.deepEqual(ruinFrame(b, 3, seeded(5), turned, () => 0), { columns: [], beams: [] });
});
