// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 첫 화면·탐색·2D·전투를 여는 스물두 가지에서 장소·구역·시각·위치·모드·뒤로 가기·고장을 돌린 차례가 같은지 본다. 일부러 바꿨으면 node verification/explore-page/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/explore-page/record.mjs';

test('지도 화면을 여는 스물두 가지에서 지도·작전 화면을 부르는 차례와 주소·저장·화면의 글이 같다', async () => {
  const known = (await readFile(new URL('../../verification/explore-page/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  assert.equal(now.length, known.length);
  for (let i = 0; i < known.length; i++) assert.equal(now[i], known[i], known[i].split(' |')[0] + ' 부터 다르다');
});
