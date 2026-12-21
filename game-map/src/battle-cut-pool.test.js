// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { giveBack, piece, spare, stockPieces } from './battle/cut.js';

function part(count, extra) {
  const data = { count, position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2) };
  if (extra) data[extra] = new Float32Array(count * 3);
  return data;
}

test('두 번째 준비와 전량 사용 중 재준비가 원래 절단 버퍼 236개를 늘리지 않는다', () => {
  stockPieces();
  const initial = spare();
  const expected = [
    ['wall', 900, 64], ['painted', 300, 48], ['painted', 4200, 52],
    ['plain', 600, 40], ['plain', 3000, 24], ['plain', 9000, 8],
  ];
  assert.equal(new Set(initial).size, 236);
  assert.deepEqual(initial.map(g => [g.userData.kind, g.userData.room]),
    expected.flatMap(([kind, room, count]) => Array(count).fill([kind, room])));
  const ids = initial.map(g => g.id);
  stockPieces();
  assert.deepEqual(spare().map(g => g.id), ids);

  const inputs = { wall: part(3, 'rim'), painted: part(3, 'color'), plain: part(3) };
  const borrowed = initial.map(({ userData }) => piece(inputs[userData.kind], null));
  assert.deepEqual(borrowed.map(mesh => mesh.geometry.id), ids);
  assert.equal(spare().length, 0);
  stockPieces();
  assert.equal(spare().length, 0);

  // 반납한 조각은 크기가 같을 때 먼저 쓰므로 빌린 역순으로 돌려준다.
  const root = new Group();
  root.add(...borrowed.reverse());
  giveBack(root);
  giveBack(root);
  assert.deepEqual(spare().map(g => g.id), ids);
});

test('가장 큰 버퍼보다 긴 조각은 확장해 재사용하고 전용 속성 조각은 폐기한다', () => {
  stockPieces();
  const count = spare().length;
  const large = part(9003), mesh = piece(large, null);
  assert.equal(mesh.geometry.userData.room, Math.ceil(large.count * 1.2));
  assert.equal(spare().length, count);
  giveBack(mesh);
  stockPieces();
  assert.equal(spare().length, count + 1);
  assert.equal(spare().at(-1), mesh.geometry);
  const reused = piece(large, null);
  assert.equal(reused.geometry, mesh.geometry);
  giveBack(reused);

  const unique = piece(part(3, 'finish'), null);
  let disposed = 0;
  unique.geometry.addEventListener('dispose', () => disposed++);
  giveBack(unique);
  assert.equal(disposed, 1);
  assert.ok(!spare().includes(unique.geometry));
  assert.equal(spare().length, count + 1);
});
