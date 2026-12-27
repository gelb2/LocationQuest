// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 빌드를 막는 검사는 같은 소스에서 늘 같은 답을 내야 한다. 적과 잔해와 부순 건물을 줄인 작은 전투를 프로세스 셋에서 차례로 연다.
// 작업 스레드는 일마다 무작위 시간을 쉬고 답한다. 답이 늦고 빠른 것과 상관없이 표와 줄이 한 글자도 다르지 않아야 한다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runPart } from './run.mjs';

const small = { device: 'phone', part: 'lap', more: { keep: ['-12_-1'], load: { foes: 3, wrecks: 4, escorts: 4, houses: 4 }, lapSeconds: 3, aways: [9, 90], turns: [0], lag: 25 } };

test('같은 소스의 전투를 세 번 열면 결과가 글자까지 같다', async () => {
  const texts = [];
  for (let i = 0; i < 3; i++) texts.push(JSON.stringify(await runPart(small), null, 1).split('\n'));
  const [first, ...others] = texts;
  assert.ok(first.some(line => line.includes('줌 미는 중')), '구간의 표가 없습니다');
  for (const [i, lines] of others.entries()) assert.deepEqual(lines.filter((line, at) => line !== first[at]).slice(0, 5), [], `${i + 2}번째 결과가 첫 결과와 다릅니다`);
  for (const lines of others) assert.equal(lines.length, first.length);
});
