import assert from 'node:assert/strict';
import test from 'node:test';
import { visibleMask } from '../raster.mjs';

test('정면에서 동체 뒤로 가려진 유리 면을 빼고 잰다', () => {
  const plane = (from, to, z) => [from, 0, z, to, 0, z, to, -2, z, from, 0, z, to, -2, z, from, -2, z];
  const glass = plane(0, 3, 1);
  const hull = [...plane(0, 1, 2), ...plane(1, 2, 0)];
  const mesh = Float32Array.from([...hull, ...glass]);
  assert.deepEqual([...visibleMask(mesh, glass, [0, 1, 1, -1], 1, 0, 0, 3, 2)], [0, 1, 1, 0, 1, 1]);
});
