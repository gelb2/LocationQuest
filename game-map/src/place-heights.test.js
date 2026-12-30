// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { placeHeights } from './world-real/place-heights.js';

/** 떠난 동네의 땅은 30m, 도착한 동네의 땅은 240m다. 조각이 서기 전에는 떠난 동네의 높이를 답한다. */
function map() {
  const standing = new Set(['old']), idOf = x => x < 1000 ? 'old' : x < 2000 ? 'summit' : 'far';
  const stands = x => standing.has(idOf(x));
  return { standing, heights: placeHeights(x => stands(x) && idOf(x) === 'summit' ? 240 : 30, stands) };
}

test('도착한 조각이 서면 장소의 높이를 그 땅으로 바로잡는다', () => {
  const { standing, heights } = map(), fixed = [];
  const places = [{ id: 'here', point: [100, 0] }, { id: 'tower', point: [1500, 0] }, { id: 'later', point: [2500, 0] }, { id: 'mission' }];
  heights.set(places);
  assert.deepEqual(places.map(place => place.baseY), [30, 30, 30, undefined]);
  const settle = () => heights.settle((place, rise) => fixed.push([place.id, rise]));
  settle();
  assert.deepEqual(fixed, []);
  standing.add('summit');
  settle(); settle();
  assert.deepEqual(fixed, [['tower', 210]]);
  assert.equal(places[1].baseY, 240);
  standing.add('far');
  settle();
  assert.deepEqual(fixed.at(-1), ['later', 0]);
});

test('다른 구역으로 다시 옮기면 앞 구역의 장소는 고치지 않는다', () => {
  const { standing, heights } = map(), tower = { id: 'tower', point: [1500, 0] };
  heights.set([tower]);
  heights.set([{ id: 'here', point: [100, 0] }]);
  standing.add('summit');
  heights.settle(() => assert.fail('떠난 장소'));
  assert.equal(tower.baseY, 30);
});

test('지도를 열 때와 구역을 옮길 때 모두 이 높이를 쓰고, 그릴 때 바로잡는다', () => {
  const source = name => readFileSync(new URL('./world-real/' + name, import.meta.url), 'utf8'), map = source('map.js'), marks = source('map/marks.js');
  assert.doesNotMatch(map + marks, /place\.baseY = ground/);
  assert.match(map, /heights\.set\(data\.places\.landmarks\)/);
  assert.match(marks, /setPins\(next\) \{ heights\?\.set\(next\);/);
  assert.match(marks, /settle\(\) \{ heights\?\.settle\(raised\); signs\?\.settle\(raised\); \}/);
  assert.match(source('map/picture.js'), /if \(!session && !flight\.now\) marks\?\.settle\(\);/);
});
