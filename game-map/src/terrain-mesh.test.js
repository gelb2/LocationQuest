// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import test from 'node:test';
import { groundSampler } from './mapped/spatial.js';
import { terrainMesh } from './world-real/terrain-mesh.js';

const size = 9, pitch = 12;
const grid = { cols: size, rows: size, pitch, origin: [0, 0], heights: Array.from({ length: size * size }, (_, i) => (i * 37 % 11) * .7) };
const bare = groundSampler(grid);
const mound = (x, z) => bare(x, z) + Math.max(0, 5 - Math.hypot(x - 40, z - 52)) * .6;
const faces = ({ index }) => Array.from({ length: index.count / 3 }, (_, i) => [0, 1, 2].map(k => index.array[i * 3 + k]));

test('원래 땅과 높이가 같은 칸은 상자 안에 있어도 삼각형 둘로 그린다', () => {
  const whole = [[0, 0, 96, 96]];
  assert.equal(faces(terrainMesh(grid, undefined, { surface: bare, boxes: whole }).geometry).length, 8 * 8 * 2);
  const shaped = faces(terrainMesh(grid, undefined, { surface: mound, boxes: whole }).geometry).length;
  assert.ok(shaped > 8 * 8 * 2 && shaped < 8 * 8 * 128 / 4, String(shaped));
});

test('잘게 나눈 칸과 큰 칸이 만나는 변에 틈이 없고 모든 점이 땅 높이에 있다', () => {
  const { geometry } = terrainMesh(grid, undefined, { surface: mound, boxes: [[0, 0, 96, 96]] });
  const { array } = geometry.attributes.position, edges = new Map();
  let area = 0;
  for (const [a, b, c] of faces(geometry)) {
    const [ax, az, bx, bz, cx, cz] = [a, b, c].flatMap(i => [array[i * 3], array[i * 3 + 2]]);
    const twice = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    assert.ok(twice > 0, '삼각형이 위를 본다');
    area += twice / 2;
    for (const [from, to] of [[a, b], [b, c], [c, a]]) {
      const key = Math.min(from, to) + ' ' + Math.max(from, to);
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  assert.ok(Math.abs(area - 96 * 96) < 1e-3);
  for (const [key, count] of edges) {
    if (count === 2) continue;
    const [a, b] = key.split(' ').map(Number);
    assert.ok([0, 2].some(axis => array[a * 3 + axis] === array[b * 3 + axis] && [0, 96].includes(array[a * 3 + axis])), '안쪽 변은 두 삼각형이 함께 쓴다');
  }
  for (let i = 0; i < array.length; i += 3) assert.ok(Math.abs(array[i + 1] - mound(array[i], array[i + 2])) < 1e-4);
});
