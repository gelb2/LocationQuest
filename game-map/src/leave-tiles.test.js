// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as stream from './world-real/tile-stream.js';

/** 조각 하나를 비우는 데 세 프레임이 걸리는 지도. */
function world(count) {
  const tiles = new Map(Array.from({ length: count }, (_, i) => ['t' + i, { id: 't' + i }])), closed = [];
  let left = 0;
  const retire = { get busy() { return left > 0; } };
  const close = (tile, gradual = false) => { tiles.delete(tile.id); closed.push([tile.id, gradual]); if (gradual) left = 3; };
  const frame = (stays, slowly = true) => { left = Math.max(0, left - 1); const before = closed.length; stream.leaveTiles(tiles, stays, () => slowly, retire, close); return closed.length - before; };
  return { tiles, closed, frame };
}

test('구역을 옮기면 떠난 조각을 앞 조각이 다 빈 뒤 하나씩 닫는다', () => {
  const { tiles, closed, frame } = world(9), stays = tile => tile.id === 't4', counts = [];
  while (tiles.size > 1) counts.push(frame(stays));
  assert.equal(Math.max(...counts), 1);
  assert.equal(counts.length, 7 * 3 + 1);
  assert.ok(closed.every(([, gradual]) => gradual));
  assert.deepEqual([...tiles.keys()], ['t4']);
});

test('전투를 준비하는 동안에는 자리를 바로 비운다', () => {
  const { tiles, frame } = world(9);
  assert.equal(frame(() => false, false), 9);
  assert.equal(tiles.size, 0);
});

test('지도는 화면을 그리는 동안 조각을 나눠 닫는다', () => {
  const source = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.match(source, /leaveTiles\(tiles, [\s\S]*?tile => opened \|\| inBattle \|\| fromFlight\.has\(tile\) && !inView\(tile, undefined, true\), retire, close\);/);
  assert.match(source, /close\(spare, opened && !retire\.busy\);/);
});
