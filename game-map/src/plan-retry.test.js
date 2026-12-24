// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as stream from './world-real/tile-stream.js';

function world() {
  const tiles = new Map(), opened = [];
  const open = id => { const slot = {}, tile = { id, slot, controller: new AbortController(), state: 'fetching' }; slot.tile = tile; tiles.set(id, tile); opened.push(id); return tile; };
  const again = id => { const tile = tiles.get(id); tile.state = 'gone'; tile.controller.abort(); tile.slot.tile = null; open(id); };
  return { tiles, opened, open, plans: stream.planRetry(again) };
}

test('평면도를 그리지 못한 조각은 한 번 다시 짓는다', () => {
  const { tiles, opened, open, plans } = world(), first = open('1_1');
  assert.equal(plans.failed(first), true);
  assert.deepEqual(opened, ['1_1', '1_1']);
  assert.notEqual(tiles.get('1_1'), first);
  // 또 실패하면 되풀이하지 않고 먼 땅에 맡긴다.
  assert.equal(plans.failed(tiles.get('1_1')), false);
  assert.equal(opened.length, 2);
});

test('다시 지어 그린 조각은 뒤에 또 실패하면 다시 짓는다', () => {
  const { tiles, opened, open, plans } = world();
  plans.failed(open('1_1'));
  plans.drawn(tiles.get('1_1'));
  assert.equal(plans.failed(tiles.get('1_1')), true);
  assert.equal(opened.length, 3);
});

test('떠난 조각의 늦은 실패는 새 조각을 건드리지 않는다', () => {
  const { opened, open, plans } = world(), left = open('1_1');
  left.state = 'gone'; left.slot.tile = null;
  assert.equal(plans.failed(left), false);
  assert.equal(opened.length, 1);
});

test('지도는 평면도 실패를 이 규칙으로 넘긴다', () => {
  const source = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.match(source, /error => \{ console\.error\(error\); if \(plans\.failed\(tile\)\) return; woods = \[\]; applyRelief\(\); \}/);
  assert.match(source, /plans\.drawn\(tile\);/);
});
