// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 지도 화면을 열고 비행·투입·돌아오기·재출격·무장고를 돌린 차례가 같은지 본다. 일부러 바꿨으면 node verification/map-page/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/map-page/record.mjs';

test('지도를 여는 스무 가지에서 지도·전투·광고를 부르는 차례와 카메라가 같다', async () => {
  const known = (await readFile(new URL('../../verification/map-page/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  assert.equal(now.length, known.length);
  for (let i = 0; i < known.length; i++) assert.equal(now[i], known[i], known[i].split(' |')[0] + ' 부터 다르다');
});
