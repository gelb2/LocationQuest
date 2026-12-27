// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import test from 'node:test';
import { groundSampler } from './mapped/spatial.js';
import { terrainMesh } from './world-real/terrain-mesh.js';
import { tileEdge, tileSkirt } from './world-real/tile-shapes.js';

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

// 한강 조각의 실제 높이다. 강 안의 땅은 5.00m, 수면은 4.00m다(조각 -19_2). 물은 x 50m 서쪽이고 조각의 변에서 끝난다.
test('물 안에서 자른 변의 벽은 수면보다 3m 넘게 아래에서 시작하고 뭍의 벽은 땅에 닿는다', () => {
  const span = 96, level = 4, river = { ...grid, heights: grid.heights.map(() => 5) };
  const data = {
    manifest: { anchor: [0, 0], bounds: [0, 0, span, span] }, elevation: { ...river, waterY: level },
    surface: { water: [{ ring: [[0, 0], [50, 0], [50, span], [0, span], [0, 0]], holes: [] }] },
  };
  const { geometry } = terrainMesh(data.elevation, undefined, { surface: groundSampler(river) }, undefined, () => true, tileEdge(data));
  const { array } = geometry.attributes.position, walls = { wet: [], dry: [] };
  for (let first = 9 * 9; first * 3 < array.length; first += 4) {
    const [x, other] = [array[first * 3], array[first * 3 + 3]];
    // 벽은 어느 자리에서나 같은 깊이까지 내려가 조각 밖의 낮은 땅을 가린다.
    assert.deepEqual([array[first * 3 + 7], array[first * 3 + 10]], [5 - tileSkirt, 5 - tileSkirt]);
    walls[Math.max(x, other) <= 48 ? 'wet' : 'dry'].push(array[first * 3 + 1], array[first * 3 + 4]);
  }
  assert.deepEqual([walls.wet.length, walls.dry.length], [32, 32]);
  assert.ok(walls.wet.every(top => top < level - 2.9 && top > level - 8), '물 커튼이 닿는 8m 안에서 시작한다');
  assert.ok(walls.dry.every(top => top === 5));
});
