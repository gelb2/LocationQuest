// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { standingWatch } from './world-real/tile-stream.js';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');

test('보이는 조각이 모두 설 때까지 세고, 한 단계 나아갈 때마다 알린다', () => {
  const tiles = new Map([['0_0', { state: 'built', up: true }]]), count = standingWatch(tiles, tile => tile.up === true), ids = ['0_0', '1_0'];
  assert.deepEqual(count(ids), { left: 1, moved: true });
  assert.deepEqual(count(ids), { left: 1, moved: false });
  const next = { state: 'fetching', packedLayers: new Map(), tasks: [] };
  tiles.set('1_0', next);
  assert.equal(count(ids).moved, true);
  // 느린 통신에서는 파일 하나가 올 때마다 나아간 것이다.
  next.packedLayers.set('roads', 1);
  assert.equal(count(ids).moved, true);
  next.state = 'built'; next.tasks.push(1, 2);
  count(ids);
  next.tasks.pop();
  assert.deepEqual(count(ids), { left: 1, moved: true });
  next.up = true;
  assert.equal(count(ids).left, 0);
});

test('끝내 받지 못하거나 읽지 못한 조각은 기다리지 않고, 다시 받기 시작해도 막을 붙들지 않는다', () => {
  const lost = { state: 'failed', retryDelay: 500 }, bad = { state: 'built', broken: true }, tiles = new Map([['0_0', lost], ['1_0', bad]]);
  const count = standingWatch(tiles, () => false), ids = ['0_0', '1_0'];
  assert.equal(count(ids).left, 1, '다시 받는 동안은 기다린다');
  lost.retryDelay = 8000;
  assert.equal(count(ids).left, 0);
  lost.state = 'fetching';
  assert.equal(count(ids).left, 0);
});

test('탐색을 처음 열 때와 2D에서 돌아올 때 모두 조각이 선 뒤에 막을 걷는다', () => {
  const explorer = read('./mapped/explorer.js'), opened = explorer.split('overlay.hidden=true;').slice(0, -1);
  assert.equal(opened.length, 2);
  for (const before of opened) assert.match(before.slice(-700), /await seeWhole\(/);
  const map = read('./world-real/map.js'), body = map.slice(map.indexOf('async prepareExplore(waits)'), map.indexOf('stageBattle(center, progress'));
  assert.match(body, /veil\(true\)[\s\S]*prepareExploreView[\s\S]*firstFrame[\s\S]*finally[\s\S]*veil\(false\)/);
  assert.match(map, /else if \(veiledAt === undefined\) cameras\.update\(now\)/, '도착하는 움직임은 막이 걷힌 뒤에 시작한다');
});
