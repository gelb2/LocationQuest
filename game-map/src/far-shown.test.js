// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as stream from './world-real/tile-stream.js';

test('탐색에서 둘레의 조각이 다 서면 먼 땅과 상자를 끈다', () => {
  // three.js 는 visible 이 false 일 때만 건너뛴다. undefined 면 묵은 가림 값으로 계속 그린다.
  assert.equal(stream.farShown({ far: {}, above: false, missing: false, battle: undefined, since: 0 }), false);
  assert.equal(stream.farShown({ far: undefined, above: true, missing: true, battle: undefined, since: 0 }), false);
});

test('위에서 보거나 조각이 모자라면 먼 땅을 그리고, 전투는 잠깐 더 그린다', () => {
  const at = more => stream.farShown({ far: {}, above: false, missing: false, battle: undefined, since: 9, ...more });
  assert.equal(at({ above: true }), true);
  assert.equal(at({ missing: true }), true);
  assert.equal(at({ battle: {}, since: 1 }), true);
  assert.equal(at({ battle: {}, since: 2 }), false);
});

test('지도는 이 값으로 먼 땅, 한강, 먼 명소를 켜고 끈다', () => {
  const world = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.match(world, /const shown = farShown\(\{ far, above, missing, battle: battleView, since: seconds - farSeen \}\)/);
});
