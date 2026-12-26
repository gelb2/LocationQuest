// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lostWatch } from './world-real/tile-view.js';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');

test('끝내 받지 못한 조각만 알리고, 누르면 그 조각만 다시 받는다', () => {
  const tiles = new Map([['a', { state: 'built' }], ['b', { state: 'failed', retryDelay: 500 }], ['c', { state: 'fetching' }]]), told = [], renewed = [];
  const watch = lostWatch(tiles, id => { renewed.push(id); tiles.delete(id); }, state => told.push(state)), ids = ['a', 'b', 'c'];
  watch.look(ids);
  assert.deepEqual(told, [], '아직 다시 받는 동안에는 알리지 않는다');
  tiles.get('b').retryDelay = 8000;
  watch.look(ids); watch.look(ids);
  assert.deepEqual(told, ['lost'], '상태가 바뀔 때만 알린다');
  Object.assign(tiles.get('b'), { state: 'fetching' });
  watch.look(ids);
  Object.assign(tiles.get('b'), { state: 'failed' });
  watch.look(ids);
  assert.deepEqual(told, ['lost'], '저절로 다시 받는 동안 안내가 깜박이지 않는다');
  watch.refetch();
  assert.deepEqual(renewed, ['b']);
  assert.deepEqual(told, ['lost', 'asking']);
  watch.look(ids);
  tiles.set('b', { state: 'fetching' });
  watch.look(ids);
  tiles.set('b', { state: 'failed', retryDelay: 1000 });
  watch.look(ids);
  assert.deepEqual(told, ['lost', 'asking'], '다시 받는 동안에는 단추를 잠가 둔다');
  tiles.set('b', { state: 'failed', retryDelay: 8000 });
  watch.look(ids);
  assert.deepEqual(told, ['lost', 'asking', 'lost'], '또 실패하면 안내가 남는다');
  watch.refetch();
  tiles.set('b', { state: 'built' });
  watch.look(ids);
  assert.deepEqual(told.slice(3), ['asking', ''], '다 받으면 안내가 사라진다');
});

test('누르지 않아도 저절로 다 받으면 안내가 사라진다', () => {
  const tiles = new Map([['b', { state: 'failed', retryDelay: 8000 }]]), told = [];
  const watch = lostWatch(tiles, () => assert.fail('누르지 않았다'), state => told.push(state));
  for (const state of ['failed', 'fetching', 'built']) { tiles.get('b').state = state; watch.look(['b']); }
  assert.deepEqual(told, ['lost', '']);
});

test('못 받은 자리를 떠나면 안내를 거두고, 돌아오면 다시 띄운다', () => {
  const tiles = new Map([['b', { state: 'failed', retryDelay: 8000 }]]), told = [];
  const watch = lostWatch(tiles, () => {}, state => told.push(state));
  watch.look(['b']);
  watch.refetch();
  watch.look(['z']);
  watch.look(['b']);
  assert.deepEqual(told, ['lost', 'asking', '', 'lost']);
});

test('안내는 탐색의 3D 지도에만 띄운다', () => {
  const world = read('./world-real/tile-world.js');
  assert.match(world, /if \(!fighting\) exploring\.look\(/);
  assert.match(read('./explore.css'), /\.lost-tiles:empty, \.overlay:not\(\[hidden\]\) ~ \.lost-tiles, #scene:not\(\[data-mode="3d"\]\) ~ \.lost-tiles, body:is\(\[data-battle\],\[data-boot\]\) \.lost-tiles \{ display:none \}/);
});
