import assert from 'node:assert/strict';
import test from 'node:test';
import { growing, growingKinds } from './growth.mjs';

const rounds = (...counts) => counts.map(count => new Map(Object.entries(count)));

test('회차마다 느는 이름을 많이 는 것부터 고른다', () => {
  const found = growing(rounds({ 간판: 0, 벽: 9 }, { 간판: 5, 벽: 10 }, { 간판: 10, 벽: 11 }, { 간판: 15, 벽: 12 }));
  assert.deepEqual(found, [{ name: '간판', counts: [5, 10, 15] }, { name: '벽', counts: [10, 11, 12] }]);
});
test('찼다 비었다 하는 것과 첫 회차에만 는 것은 고르지 않는다', () => {
  assert.deepEqual(growing(rounds({ a: 0, b: 0 }, { a: 8, b: 8 }, { a: 20, b: 8 }, { a: 9, b: 8 })), []);
});
test('나중에 처음 생겨 계속 느는 것도 고른다', () => {
  assert.deepEqual(growing(rounds({}, {}, { 새것: 2 }, { 새것: 4 })).map(({ name }) => name), ['새것']);
});
test('세 회차가 안 되면 판정하지 않는다', () => assert.throws(() => growing(rounds({}, {}, {})), /세 회차/));
test('자리마다는 오르내려도 합계가 회차마다 늘면 종류와 많이 는 자리를 준다', () => {
  const totals = rounds({ Texture: 9, Map: 4 }, { Texture: 10, Map: 4 }, { Texture: 13, Map: 4 }, { Texture: 15, Map: 4 });
  const places = rounds({}, { 'Texture 가 | letters.js': 6, 'Texture 나 | letters.js': 4 }, { 'Texture 가 | letters.js': 5, 'Texture 나 | letters.js': 8 }, { 'Texture 가 | letters.js': 8, 'Texture 나 | letters.js': 7, 'Map  | a.js': 9 });
  assert.deepEqual(growing(places), []);
  assert.deepEqual(growingKinds(totals, places), [{ name: 'Texture', counts: [10, 13, 15], places: [{ place: 'Texture 나 | letters.js', more: 3 }, { place: 'Texture 가 | letters.js', more: 2 }] }]);
});
