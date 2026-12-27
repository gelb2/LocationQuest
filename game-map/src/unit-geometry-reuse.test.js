// 정본: [적 기종과 3면도](../../design/BATTLE-CANON.md#적-기종과-3면도)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferGeometry } from 'three';
import { Yard, box, outlineOnly, roadWheel, seenAt, sprocket, tyre } from '../../game-mode/src/enemies/factory/kit.js';

// 배치 전 원형과 배치 후의 정점 배열을 따로 센다. 같은 원형도 각 부품에서 독립적으로 회전한다.
function wheel(make, tier, side = 1) {
  const yard = new Yard(tier), sources = [];
  yard.add = function (geo, ...args) {
    sources.push(geo);
    return Yard.prototype.add.call(this, geo, ...args);
  };
  make(yard, { x: 1.2 * side, y: .56, z: .7, width: .32, r: .52, side, teeth: 12, hole: 4 });
  const { parts } = yard;
  for (const key of ['position', 'normal']) {
    const buffers = parts.map(part => part.geo.attributes[key].array.buffer);
    assert.equal(new Set(buffers).size, parts.length);
  }
  return { parts, sources, unique: new Set(sources).size };
}

test('타이어 돌기 52개와 볼트 8개는 원형을 하나씩 쓰고 부품 위치와 재질 순서를 유지한다', () => {
  const { parts, sources, unique } = wheel(tyre, 0);
  assert.equal(parts.length, 63);
  assert.deepEqual(parts.slice(0, 3).map(p => p.mat), ['rubber', 'paint', 'steel']);
  assert.ok(parts.slice(3, 55).every(p => p.mat === 'rubber'));
  assert.ok(parts.slice(55).every(p => p.mat === 'steel'));
  assert.equal(new Set(sources.slice(3, 55)).size, 1);
  assert.equal(new Set(sources.slice(55)).size, 1);
  assert.equal(unique, 5);
  assert.notDeepEqual(parts[3].geo.attributes.position.array, parts[4].geo.attributes.position.array);
  assert.notDeepEqual(parts[55].geo.attributes.position.array, parts[56].geo.attributes.position.array);
});

test('두 겹 바퀴와 구동륜의 볼트·구멍·톱니는 같은 원형을 공유하고 좌우 배치는 독립적이다', () => {
  const road = wheel(roadWheel, 0, -1), drive = wheel(sprocket, 0, -1);
  assert.equal(road.parts.length, 18);
  assert.equal(road.unique, 5);
  assert.equal(road.sources[0], road.sources[1]);
  assert.equal(new Set(road.sources.slice(4, 14)).size, 1);
  assert.equal(new Set(road.sources.slice(14)).size, 1);
  assert.equal(drive.parts.length, 28);
  assert.equal(drive.unique, 4);
  assert.equal(drive.sources[1], drive.sources[14]);
  assert.equal(drive.sources[2], drive.sources[15]);
  assert.notDeepEqual(drive.parts[2].geo.attributes.position.array, drive.parts[15].geo.attributes.position.array);
});

test('중간·먼 모형에서는 가장 크게 그려질 때 3화소가 안 되는 부품만 놓기 전에 뺀다', () => {
  // 길이 7m인 차량이 단계마다 가장 크게 그려질 때다. 타이어의 돌기와 톱니는 중간 모형에 남고 볼트는 빠진다.
  for (const [make, middle, far] of [[tyre, 55, 3], [roadWheel, 7, 3], [sprocket, 28, 4]]) {
    for (const [tier, pixels, count] of [[1, 541, middle], [2, 181, far]]) assert.equal(seenAt(pixels / 7, () => wheel(make, tier)).parts.length, count);
  }
});

test('왼쪽 바퀴의 정점 순서를 뒤집어 오른쪽과 같은 면이 밖을 향한다', () => {
  const left = wheel(roadWheel, 1, -1).parts[0].geo;
  const right = wheel(roadWheel, 1, 1).parts[0].geo;
  for (const name of ['position', 'normal']) {
    const a = left.attributes[name], b = right.attributes[name];
    assert.equal(a.count, b.count);
    for (let i = 0; i < a.count; i++) {
      const j = i + 2 - 2 * (i % 3);
      assert.ok(a.getX(i) === -b.getX(j));
      assert.ok(a.getY(i) === b.getY(j));
      assert.ok(a.getZ(i) === b.getZ(j));
    }
  }
});

test('닫힌 입체의 법선은 한 번만 구하고 외곽선 전용 모드의 위치를 유지한다', t => {
  const normals = t.mock.method(BufferGeometry.prototype, 'computeVertexNormals');
  const cube = box(2, 2, 2, 0);
  assert.equal(cube.attributes.position.count, 36);
  assert.deepEqual([...cube.attributes.position.array.slice(0, 9)], [1, -1, 1, 1, -1, -1, 1, 1, -1]);
  const solid = box(.35, .04, .68, .004);
  assert.equal(normals.mock.callCount(), 0);
  const { position, normal } = solid.attributes;
  assert.equal(position.count, 84);
  assert.equal(normal.count, position.count);
  for (let i = 0; i < normal.count; i++) {
    assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-6);
  }
  try {
    outlineOnly(true);
    const bare = box(.35, .04, .68, .004);
    assert.equal(bare.attributes.normal, bare.attributes.position);
    assert.deepEqual(bare.attributes.position.array, position.array);
  } finally {
    outlineOnly(false);
  }
});
