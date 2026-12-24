import assert from 'node:assert/strict';
import test from 'node:test';
import { GeometryBatch } from './world-real/geometry.js';

const ring = [[0, 0], [12, 0], [12, 9], [0, 9], [0, 0]], box = { ring, holes: [] };
const wallBytes = (seed, apartment) => {
  const batch = new GeometryBatch();
  batch.walls(box, 0, 9.6, { base: 0, height: 3.2, tone: .5, seed, skin: [1, 1, 20, apartment], tint: [1, 2, 3, 4], trim: [5, 6, 7, 8] });
  const bytes = [];
  for (let at = 0; at < batch.skins.length; at += 24) bytes.push([...new Set(Array.from({ length: 6 }, (_, corner) => batch.skins.array[at + corner * 4 + 3]))]);
  return bytes;
};

test('벽마다 다른 번호를 싣고 아파트 표시는 그대로 둔다', () => {
  for (const apartment of [0, 1]) {
    const walls = wallBytes(41, apartment);
    assert.equal(walls.length, 4);
    assert.ok(walls.every(values => values.length === 1), '한 벽의 꼭짓점은 같은 번호를 싣는다');
    assert.ok(walls.every(([value]) => value % 2 === apartment));
    assert.equal(new Set(walls.map(([value]) => value >> 1)).size, 4);
  }
  assert.notDeepEqual(wallBytes(41, 0), wallBytes(42, 0));
});
