import assert from 'node:assert/strict';
import test from 'node:test';
import { weigh } from './pairs.mjs';
const session = (side, gpu, cpu = 3) => ({ side, errors: [], rows: [{ scene: '거리', gpu, cpu }] }), group = (a, b, noise = .1) => [session('운영', a), session('새', b), session('새', b + noise), session('운영', a + noise)];
const gpu = groups => weigh(groups, '운영', '새').find(r => r.key === 'gpu');
test('0.5ms 넘게 느려진 판을 잡는다', () => { const r = gpu([group(5, 5.8), group(5, 5.8)]); assert.equal(r.verdict, '느려짐'); assert.equal(r.runs.length, 4); });
test('같은 판끼리는 느려졌다고 하지 않는다', () => assert.equal(gpu([group(5, 5.05), group(5.1, 5)]).verdict, '가릴 수 없음'));
test('같은 판을 다시 잰 폭이 1ms를 넘은 묶음은 버리고, 남은 묶음이 둘이 안 되면 안 잰 것으로 둔다', () => {
  const bad = [session('운영', 5), session('새', 5), session('새', 9), session('운영', 5)];
  assert.equal(gpu([group(5, 5), bad]).verdict, '안 잼'); const r = gpu([group(5, 5), bad, group(5, 5)]); assert.equal(r.verdict, '가릴 수 없음'); assert.equal(r.dropped[0][0], 2); assert.equal(r.runs.length, 4);
});
test('빨라진 것은 폭보다 클 때만 적는다', () => { assert.equal(gpu([group(5, 4), group(5, 4)]).verdict, '빨라짐'); assert.equal(gpu([group(5, 4.95), group(5, 4.95)]).verdict, '가릴 수 없음'); });
