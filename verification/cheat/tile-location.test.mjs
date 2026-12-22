import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { eachDongCell, shotLocations, checkAim } from './tile-location.mjs';

test('50m 칸의 중심으로 음수 경계의 조각 번호를 구하고 빈 칸을 제외한다', () => {
  const data = { box: [-2, -1, 3, 1], cells: 'AQAAAAAB', pitch: 50 };
  const cells = [];
  eachDongCell(data, 50, (...row) => cells.push(row));
  assert.deepEqual(cells, [['-2_-1', 1], ['0_-1', 256]]);
  assert.throws(() => eachDongCell({ ...data, cells: '' }, 50, () => {}));
});

test('조각 중심의 동과 조각에 걸친 동을 구분해 중림동과 신길동을 모두 찾는다', () => {
  const base = '../../game-map/public/cities/seoul/';
  const { grid, tiles } = JSON.parse(readFileSync(new URL(base+'tiles/index.json', import.meta.url)));
  const data = JSON.parse(gunzipSync(readFileSync(new URL(base+'navigation/dongs.json.gz', import.meta.url))));
  const locate = shotLocations(data, grid.size);
  const names = Object.keys(tiles).map(key => ({ key, ...locate(key) }));
  const find = name => names.filter(p => p.dongs.includes(name)).map(p => p.key).sort();
  assert.deepEqual(find('중림동'), ['-14_-1', '-14_0', '-15_-1', '-15_0']);
  assert.equal(find('신길동').length, 10);
  assert.deepEqual(find('영등포동7가'), ['-19_3','-19_4','-20_3','-20_4']);
  assert.equal(locate('-19_5').center, '신길동');
  assert.ok(names.some(p => p.dongs.includes('중림동') && p.center !== '중림동'));
});

test('다른 조각에 있거나 조각 중심을 벗어난 촬영 결과를 통과시키지 않는다', () => {
  const key = '-14_-1';
  checkAim(key, { frameKey: key, distance: .01 });
  assert.throws(() => checkAim(key, { frameKey: '-14_0', distance: .1 }));
  for (const distance of [NaN, -1, 1, 30]) assert.throws(() => checkAim(key, { frameKey: key, distance }));
});
