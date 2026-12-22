// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { bindPiece, cutCounts, eachPiece, giveBack, piece, spare, stockPieces } from './battle/cut.js';

function part(count, extra) {
  const data = { count, position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2) };
  if (extra) data[extra] = new Float32Array(count * 3);
  return data;
}

test('기본 236개와 큰 조각·전용 속성용 46개를 전부 빌려도 재준비로 늘어나지 않는다', () => {
  stockPieces();
  const initial = spare();
  const expected = [
    ['wall', 900, 64], ['painted', 300, 48], ['painted', 4200, 52],
    ['plain', 600, 40], ['plain', 3000, 24], ['plain', 9000, 8],
  ];
  const extra = [
    ['wall', 4200, 20], ['wall', 24000, 2], ['painted', 24000, 4],
    ['plain', 30000, 4], ['detail', 1200, 12], ['detail', 18000, 4],
  ];
  assert.equal(expected.reduce((n, bin) => n + bin[2], 0), 236);
  assert.equal(new Set(initial).size, 282);
  for (const [kind, room, count] of [...expected, ...extra])
    assert.equal(initial.filter(g => g.userData.kind === kind && g.userData.room === room).length, count);
  const ids = initial.map(g => g.id);
  stockPieces();
  assert.deepEqual(spare().map(g => g.id), ids);

  const inputs = { wall: part(3, 'rim'), painted: part(3, 'color'), plain: part(3), detail: part(3, 'finish') };
  const root = new Group();
  const borrowed = initial.map(({ userData }) => piece(inputs[userData.kind], null));
  for (const mesh of borrowed) bindPiece(mesh, root);
  assert.deepEqual(borrowed.map(mesh => mesh.geometry.id), ids);
  assert.equal(spare().length, 0);
  stockPieces();
  assert.equal(spare().length, 0);
  giveBack(root);
  giveBack(root);
  assert.deepEqual(spare().map(g => g.id), ids);
});

test('9003개 정점·전용 속성은 준비한 칸을 재사용하고 30003개 정점은 경계에서 나눈다', () => {
  stockPieces();
  const initial = spare(), large = part(9003), mesh = piece(large, null);
  assert.equal(mesh.geometry.userData.room, 30000);
  assert.ok(initial.includes(mesh.geometry));
  giveBack(mesh);
  stockPieces();
  const reused = piece(large, null);
  assert.equal(reused, mesh);
  giveBack(reused);

  const unique = piece(part(3, 'finish'), null);
  let disposed = 0;
  unique.geometry.addEventListener('dispose', () => disposed++);
  giveBack(unique);
  assert.equal(disposed, 0);
  assert.ok(spare().includes(unique.geometry));

  const long = part(30003), root = new Group();
  long.position.set([31, 32, 33], 30000 * 3);
  long.uv.set([.25, .75], 30000 * 2);
  eachPiece(long, null, [1, 2, 3], chunk => bindPiece(chunk, root));
  const { cuts } = root.userData;
  assert.deepEqual(cuts.map(chunk => chunk.geometry.drawRange.count), [30000, 3]);
  assert.deepEqual(Array.from(cuts[1].geometry.attributes.position.array.slice(0, 3)), [30, 30, 30]);
  assert.deepEqual(Array.from(cuts[1].geometry.attributes.uv.array.slice(0, 2)), [.25, .75]);
  assert.ok(cutCounts().every(bin => !bin.overflow));
  giveBack(root);
  assert.deepEqual(spare().map(g => g.id), initial.map(g => g.id));
});
