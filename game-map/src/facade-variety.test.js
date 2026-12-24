import assert from 'node:assert/strict';
import test from 'node:test';
import { GeometryBatch } from './world-real/geometry.js';
import { bayOf, exteriorOf, skinOf, windows } from './world-real/factory/exterior.js';

const ring = [[0, 0], [12, 0], [12, 9], [0, 9], [0, 0]], box = { ring, holes: [] };
const wallBytes = (seed, apartment) => {
  const batch = new GeometryBatch();
  batch.walls(box, 0, 9.6, { base: 0, height: 3.2, tone: .5, seed, skin: [1, 1, 20, apartment], tint: [1, 2, 3, 4], trim: [5, 6, 7, 8] });
  const bytes = [];
  for (let at = 0; at < batch.skins.length; at += 24) bytes.push([...new Set(Array.from({ length: 6 }, (_, corner) => batch.skins.array[at + corner * 4 + 3]))]);
  return bytes;
};

test('벽마다 다른 번호를 싣고 아파트 표시는 그대로 둔다', () => {
  for (const apartment of [0, 1]) {
    const walls = wallBytes(41, apartment);
    assert.equal(walls.length, 4);
    assert.ok(walls.every(values => values.length === 1), '한 벽의 꼭짓점은 같은 번호를 싣는다');
    assert.ok(walls.every(([value]) => value % 2 === apartment));
    assert.equal(new Set(walls.map(([value]) => value >> 1)).size, 4);
  }
  assert.notDeepEqual(wallBytes(41, 0), wallBytes(42, 0));
});

const home = id => ({ id, source: 'gis_buildings', use: '단독주택', floors: 3, heightM: 9.6, ring, holes: [], settings: { facade: { preset: 'brick-red' } } });
const many = Array.from({ length: 400 }, (_, i) => home('gis_buildings/11140000' + (i * 37 + 100000)));

test('쌍창 건물은 네 가지 창과 다섯 가지 간격으로 갈리고, 그림 자리와 창틀 자리가 같은 값을 쓴다', () => {
  const kinds = new Map(), bays = new Set();
  for (const item of many) {
    const { exterior, skin, window } = skinOf(item);
    kinds.set(exterior.window, (kinds.get(exterior.window) ?? 0) + 1);
    bays.add(skin[2]);
    assert.equal(windows[window].id, exterior.window);
    assert.equal(skin[2], Math.round(bayOf(item) * 20));
  }
  assert.deepEqual([...kinds.keys()].sort(), ['pair', 'pair-low', 'pair-step', 'pair-wide']);
  assert.ok(Math.max(...kinds.values()) < many.length * .5);
  assert.deepEqual([...bays].sort((a, b) => a - b), [19, 20, 21, 22, 23]);
});

test('자료가 정한 창과 간격, 높은 단지와 광주 건물의 창은 바꾸지 않는다', () => {
  const [item] = many, set = facade => ({ ...item, settings: { facade } });
  assert.equal(bayOf(set({ preset: 'brick-red', bay: 1.1 })), 1.1);
  assert.equal(bayOf(set({ preset: 'hanok-plaster' })), .85);
  assert.equal(bayOf(set({ preset: 'curtain-blue' })), 1);
  for (const each of many.slice(0, 40)) {
    assert.equal(exteriorOf({ ...each, settings: { facade: { preset: 'brick-red', window: 'pair' } } }).window, 'pair');
    assert.equal(exteriorOf({ ...each, floors: 15, settings: { facade: { preset: 'apt-white' } } }).window, 'pair');
    assert.ok(!exteriorOf({ ...each, settings: undefined }).window.startsWith('pair-'));
  }
});
