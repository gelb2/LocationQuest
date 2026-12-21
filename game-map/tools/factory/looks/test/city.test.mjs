// 정본: [명소 잇기](../../../../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countRoster } from '../city.mjs';
import { selectUnits } from '../audit.mjs';
import { stamp } from '../proof.mjs';

const one = { id: 'A', kind: 'building', zone: 'fixture', name: '예시' };
const sample = { key: 'X', ids: ['A'], reasons: [], status: 'passed', photo: 'sha' };
const base = { v: 1, zone: 'fixture', total: 1, lost: [], guided: [], partial: false, status: 'passed', expected: 1, rows: [sample] };
function count(items, edits = {}) {
  const body = { ...base, ...edits };
  return countRoster(items, new Map([['fixture', { ...body, digest: stamp(body) }]]), ['fixture']);
}
test('명소 전체와 건물 수를 따로 세고 사진 외 장소는 제외', () => {
  const r = count([one, { ...one, id: 'B', kind: 'gate' }, { ...one, id: 'tree', kind: 'land' }],
    { total: 2, rows: [{ ...sample, ids: ['A', 'B'] }] });
  assert.equal(r.status, 'passed');
  assert.equal(r.counts.names, 2);
  assert.equal(r.counts.models, 1);
});
test('좌표 없음과 기존 지도 밖 명소가 누락되면 실패', () => {
  const r = count([one, { ...one, id: 'B', zone: 'else' }, { ...one, id: 'C', zone: 'else', lon: 123, lat: 37 }]);
  assert.equal(r.status, 'failed');
  assert.deepEqual(r.unassigned.map(i => i.why), ['좌표 없음', '지도 조각 밖']);
});
test('표본·누락·중복·촬영 근거 없는 결과로 전체 통과 불가', () => {
  for (const body of [{ partial: true }, { total: 2 }, { rows: [] }, { rows: [{ ...sample, ids: ['B'] }] },
    { rows: [{ ...sample, photo: null }] }, { rows: [{ ...sample, reasons: ['미대조'] }] }])
    assert.equal(count([one], body).status, 'failed');
  const r = count([one, { ...one, id: 'B' }], { total: 2, expected: 2, rows: [sample, { ...sample, key: 'Y', ids: ['B'] }] });
  assert.equal(r.status, 'failed');
  assert.match(r.errors[0], /사진을 공유/);
  assert.equal(countRoster([one], new Map(), ['fixture']).status, 'failed');
});
test('수집과 재검사에 같은 표본을 쓴다', () => {
  const units = [4, 1, 3].map(rank => ({ rank, ids: ['id' + rank], key: 'key' + rank, generic: false }));
  assert.equal(selectUnits(units, { limit: '1' })[0].rank, 1);
  assert.deepEqual(selectUnits(units, { only: 'key4,id1' }).map(x => x.rank), [4, 1]);
  for (const options of [{ only: 'bad' }, { limit: 0 }, { limit: 'xyz' }]) assert.throws(() => selectUnits(units, options));
});
