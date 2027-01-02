// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 지도 화면을 열고 비행·투입·돌아오기·재출격·무장고를 돌린 차례가 같은지 본다. 일부러 바꿨으면 node verification/map-page/record.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sessions } from '../../verification/map-page/record.mjs';

// 기록을 다시 써도 무장고와 복귀의 회귀를 놓치지 않는다.
function checkTransitions(lines) {
  let previews = 0, returns = 0;
  for (const line of lines) {
    const [step, result, , calls] = line.split(' | ');
    assert.doesNotMatch(calls ?? '', /광고\.measure/, step);
    if (calls?.includes('무장고.frame')) {
      const count = pattern => {
        const part = calls.match(pattern);
        return part ? Number(part[1] ?? 1) : 0;
      };
      const frames = count(/ 무장고\.frame(?:×(\d+))?(?: |$)/);
      assert.ok(frames > 0, step);
      assert.equal(count(/ 그린 수\.begin(?:×(\d+))?(?: |$)/), frames, step);
      assert.equal(count(/ 그린 수\.end(?:×(\d+))?(?: |$)/), frames, step);
      previews++;
    }
    if (step.endsWith(' · 돌아옴')) {
      assert.match(result, /지도 닫음 · 남은 그림 0/, step);
      assert.match(calls, /전투\.destroy(?: |$)/, step);
      assert.doesNotMatch(calls, /prepareExploreDetails|prepareExploreView|warmExplore/, step);
      if (result.includes('전투.destroy 고장')) {
        assert.match(calls, /렌더러 놓음/, step);
        returns++;
      }
    }
  }
  assert.ok(previews > 0, '무장고 미리보기를 그린 구간이 없다');
  assert.ok(returns > 0, '전투 종료 오류를 거쳐 복귀한 구간이 없다');
}

test('지도를 여는 스무 가지에서 지도·전투·광고를 부르는 차례와 카메라가 같다', async () => {
  const known = (await readFile(new URL('../../verification/map-page/golden.txt', import.meta.url), 'utf8')).split('\n'), now = (await sessions()).split('\n');
  checkTransitions(now);
  assert.equal(now.length, known.length);
  for (let i = 0; i < known.length; i++) assert.equal(now[i], known[i], known[i].split(' |')[0] + ' 부터 다르다');
});
