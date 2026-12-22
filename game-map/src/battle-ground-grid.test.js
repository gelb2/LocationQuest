// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import assert from 'node:assert/strict';
import test from 'node:test';
import { groundGrid } from './battle/ground-grid.js';

test('경계를 걸친 다리와 건물 중 마지막 물체를 내릴 때만 24m 칸을 반환한다', () => {
  const grid = groundGrid();
  const deck = { isDeck: true, box: [-1, -1, 24, 12] }, house = { box: [22, 1, 23, 8] };
  grid.place(deck);
  grid.place(house);
  assert.equal(grid.size, 6);
  const shared = grid.cellOf(23, 2);
  assert.deepEqual(shared, [deck, house]);
  assert.deepEqual(grid.near(24, 2), [deck]);
  assert.deepEqual(grid.near(25, 2, 10), [deck, house]);
  grid.unplace(deck);
  grid.unplace(deck);
  assert.equal(grid.size, 1);
  assert.deepEqual(shared, [house]);
  assert.deepEqual(grid.cellOf(-.01, -1), []);
  grid.unplace(house);
  assert.deepEqual(shared, []);
  assert.equal(grid.size, 0);
});

test('다시 올린 물체를 중복 등록하지 않고 이동한 뒤 지난 자리를 비운다', () => {
  const grid = groundGrid(), house = { box: [-24, 0, 0, 0] };
  for (let i = 0; i < 2000; i++) {
    const x = i * 24;
    house.box = [x, 0, x + 24, 0];
    grid.place(house);
    grid.place(house);
    assert.equal(grid.size, 2);
    assert.deepEqual(grid.cellOf(x - .01, 0), []);
    assert.deepEqual(grid.cellOf(x, 0), [house]);
    assert.deepEqual(grid.near(x, 0, 100), [house]);
  }
  grid.unplace(house);
  assert.equal(grid.size, 0);
});

test('같은 물체를 두 장면에 올려도 각 장면에서 원래 순서대로 찾을 수 있다', () => {
  const first = groundGrid(), other = groundGrid();
  const objects = ['a', 'b', 'c'].map(id => ({ id, box: [0, 0, 1, 1] }));
  objects.forEach(first.place);
  objects.forEach(other.place);
  first.unplace(objects[1]);
  assert.deepEqual(first.cellOf(0, 0).map(b => b.id), ['a', 'c']);
  assert.deepEqual(other.cellOf(0, 0).map(b => b.id), ['a', 'b', 'c']);
  objects.forEach(first.unplace);
  assert.equal(first.size, 0);
  assert.equal(other.size, 1);
  assert.doesNotThrow(() => JSON.stringify(objects));
});
