// 정본: [웹 구조](../../WEB-ARCHITECTURE-CANON.md)
// 건물의 이름으로 조각과 자리를, 자리로 건물의 이름을 찾는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildingLookup } from './world-real/tile-lookup.js';

const ring = [[-5, -5], [5, -5], [5, 5], [-5, 5]];
const house = (sourceId, point) => ({ sourceId, point, baseY: 3, heightM: 10, ring: ring.map(([x, z]) => [x + point[0], z + point[1]]), holes: [] });
const tiles = new Map([
  ['0_0', { id: '0_0', offset: [0, 0], drawnAs: () => ['가의 설정'], data: { structures: { buildings: [house('가', [10, 20])] } } }],
  ['1_0', { id: '1_0', offset: [100, 0], data: { structures: { buildings: [house('나', [-10, 0])] } } }],
  ['2_0', { id: '2_0', offset: [200, 0] }],
]);

test('이름과 자리로 열린 조각의 건물을 찾는다', () => {
  const find = buildingLookup(tiles, 50);
  assert.deepEqual([find.holder('나').id, find.tileOf('가'), find.tileOf('없음')], ['1_0', '0_0', undefined]);
  assert.deepEqual([find.buildingAt(10, 20), find.buildingAt(90, 0), find.buildingAt(40, 40), find.buildingAt(200, 0)], ['가', '나', undefined, undefined]);
  assert.deepEqual([find.buildingPoint('나'), find.buildingPoint('없음')], [[90, 8, 0], undefined]);
  assert.deepEqual(find.buildings(), ['가의 설정']);
});

test('조각에서 전용 모형으로 선 건물의 자리를 장면의 미터로 준다', () => {
  const plain = house('다', [1, 2]), parts = house('라', [-30, 4]), stadium = { ...house('마', [20, -8]), id: '마' };
  const find = buildingLookup(new Map([
    ['0_0', { id: '0_0', offset: [100, 200], partModels: [{ item: parts, made: {} }], tops: new Map([['마', 40]]), data: { structures: { buildings: [plain, parts, stadium] } } }],
    ['1_0', { id: '1_0', offset: [1060, 200], partModels: [], tops: new Map(), data: { structures: { buildings: [plain] } } }],
    ['2_0', { id: '2_0', offset: [2020, 200] }],
  ]), 480);
  assert.deepEqual(find.ownModels('0_0'), [[70, 204], [120, 192]]);
  assert.deepEqual([find.ownModels('1_0'), find.ownModels('2_0'), find.ownModels('없음')], [[], [], []]);
});
