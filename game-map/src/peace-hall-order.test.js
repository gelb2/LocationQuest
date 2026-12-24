// 정본: [3D 에셋 생성·적층·조립](../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 평화의전당 모형의 꼭짓점이 적어 둔 값과 같은지 본다. 일부러 바꿨으면 node verification/landmark-models/peace-hall.mjs 로 다시 적는다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { shapes } from '../../verification/landmark-models/peace-hall.mjs';

test('평화의전당의 가까운 모형과 먼 모형이 꼭짓점까지 같다', async () => {
  const known = (await readFile(new URL('../../verification/landmark-models/peace-hall.txt', import.meta.url), 'utf8')).split('\n'), now = shapes().split('\n');
  assert.equal(now.length, known.length);
  now.forEach((line, i) => assert.equal(line, known[i]));
});
