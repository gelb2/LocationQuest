import test from 'node:test';
import assert from 'node:assert/strict';
import { assertAccepted, failures } from './accept.mjs';

const summary = { total: 1, 통과: 1, '뒤로 보냄': 0, fail: {}, tiles: ['-18_5'], hashes: { '-18_5': 'abc' }, factsHash: { changed: false }, duplicateModels: [] };
test('누락, 반려, 중복 모형, 바뀐 입력은 검사 명령 실패다', () => {
  assert.deepEqual(failures(summary), []);
  for (const diff of [{ 통과: 0 }, { '뒤로 보냄': 1 }, { fail: { V1: 1 } }, { duplicateModels: [['a', 'b']] },
    { errors: ['broken'] }, { factsHash: { changed: true } }, { hashes: {} }]) assert.ok(failures({ ...summary, ...diff }).length);
  assert.ok(failures(summary, ['-18_5', '-18_6']).length);
  assert.ok(failures(summary, ['-18_5'], ['missing']).length);
});

test('선택 검사를 전체 통과로 인정하지 않고 누락과 실패 기록을 확인한다', () => {
  const item = { sig: 'abc', state: '통과', checks: { V1: { ok: true } } };
  const file = { tile: '-18_5', buildings: { a: item }, partial: true };
  assertAccepted(file.tile, file, ['a'], { partial: true });
  assert.throws(() => assertAccepted(file.tile, file, ['a']));
  file.partial = false;
  assert.throws(() => assertAccepted(file.tile, file, ['b']));
  assert.throws(() => assertAccepted(file.tile, file, ['a', 'b']));
  item.checks.V1.ok = false;
  assert.throws(() => assertAccepted(file.tile, file, ['a']));
  item.state = '뒤로 보냄'; item.checks.V1.ok = true;
  assert.throws(() => assertAccepted(file.tile, file, ['a']));
});
