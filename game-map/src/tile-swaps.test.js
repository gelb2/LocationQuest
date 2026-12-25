// 정본: [웹 구조](../../WEB-ARCHITECTURE-CANON.md)
// 편집기가 건물을 거듭 바꿔도 지도의 자리와 자리의 그림이 늘거나 버려지지 않는지 본다. 데스크톱 16칸과 휴대폰 11칸에서 같은 일을 한다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';

const run = new URL('../../verification/tile-world/swaps.mjs', import.meta.url);
for (const [device, slots] of [['desktop', 16], ['phone', 11]]) test(`${device}: 칸이 다 찬 채 서른 번 바꿔도 자리와 그림이 늘지 않는다`, () => {
  const { before, first, last, drawn, people, twice, closed, errors } = JSON.parse(execFileSync(process.execPath, [run.pathname, device], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').at(-1));
  assert.deepEqual([before.open, before.slots, before.grounds], [slots, slots, slots], '플레이 중에는 여벌 자리를 만들지 않는다');
  assert.deepEqual([first.slots, first.grounds], [slots, slots + 1], '처음 바꿀 때 여벌 자리를 하나만 만든다');
  assert.deepEqual([last.slots, last.grounds, last.pictures, last.lost], [slots, slots + 1, first.pictures, 0]);
  assert.equal(first.pictures, before.pictures + 3);
  assert.deepEqual([drawn, errors], [33, []]);
  assert.deepEqual([people, twice], [[1, 1], []], '가까이에서 바꿔도 걷는 사람이 두 벌이 되지 않는다');
  assert.equal(closed.lost, closed.grounds * 2, '지도를 닫을 때 자리마다 땅과 물가 재질을 한 번씩 버린다');
});
