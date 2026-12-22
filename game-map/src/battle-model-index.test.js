// 정본: [적 기종과 3면도](../../design/BATTLE-CANON.md#적-기종과-3면도)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferAttribute, BufferGeometry } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { indexModel } from '../../game-mode/src/enemies/factory/model.js';

function compare(positions, normals, texcoords) {
  const source = new BufferGeometry();
  source.setAttribute('position', new BufferAttribute(positions, 3));
  source.setAttribute('normal', new BufferAttribute(normals, 3));
  source.setAttribute('uv', new BufferAttribute(texcoords, 2));
  const expected = mergeVertices(source, 1e-4);
  const actual = indexModel(positions.slice(), normals.slice(), texcoords.slice());
  for (const name of ['position', 'normal', 'uv']) {
    const a = actual.getAttribute(name), b = expected.getAttribute(name);
    assert.equal(a.itemSize, b.itemSize);
    assert.deepEqual(a.array, b.array);
    assert.equal(a.array.buffer.byteLength, a.array.byteLength);
  }
  assert.deepEqual(actual.index.array, expected.index.array);
  return actual;
}

test('같은 위치라도 법선이나 그림 좌표가 다른 모서리를 보존한다', () => {
  const points = [
    [-1, 0, 0, 1, 0, 0, .5, .75], [-1, 0, 0, 0, 1, 0, .5, .75],
    [-1, 0, 0, 1, 0, 0, .5, .25], [-1, 0, 0, 1, 0, 0, .5, .75],
    [-1, 0, 0, 0, 1, 0, .5, .75], [-1, 0, 0, 1, 0, 0, .5, .25],
  ];
  const field = (a, b) => Float32Array.from(points.flatMap(p => p.slice(a, b)));
  const geometry = compare(field(0, 3), field(3, 6), field(6, 8));
  assert.deepEqual([...geometry.index.array], [0, 1, 2, 0, 1, 2]);
});

test('부호와 눈금 경계, 같은 검색 칸에 들어온 서로 다른 정점을 원래 순서로 합친다', () => {
  const samples = [-.000151, -.000149, -.000051, -.000049, -0, 0, .000049, .000051, .000149, .000151];
  const points = [...samples.map(x => [x, 0, 0]), [0, 0, 31], [0, 1, 0]];
  // 마지막 두 점의 검색 칸은 같아도 위치가 다르다.
  const all = [...points, ...points.toReversed()];
  const result = compare(Float32Array.from(all.flat()), new Float32Array(all.length * 3), new Float32Array(all.length * 2));
  assert.notEqual(result.index.getX(10), result.index.getX(11));
  assert.equal(result.index.getX(10), result.index.getX(13));
  compare(new Float32Array(), new Float32Array(), new Float32Array());
});

test('원본 정점 수가 커도 최종 인덱스가 65535에 이르기 전까지는 16비트를 쓴다', () => {
  const count = 65538;
  const normals = new Float32Array(count * 3), texcoords = new Float32Array(count * 2);
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < 65535; i++) positions[i * 3] = i / 1000;
  const small = compare(positions, normals, texcoords);
  assert.equal(small.index.array.constructor, Uint16Array);
  positions[65535 * 3] = 100;
  const large = compare(positions, normals, texcoords);
  assert.equal(large.index.array.constructor, Uint32Array);
  assert.equal(large.index.getX(65535), 65535);
});
