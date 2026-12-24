import assert from 'node:assert/strict';
import test from 'node:test';
import { answerFor } from './serve.mjs';

test('치트 서버는 지도가 부르는 운영 주소에 저장된 것이 없을 때의 답을 준다', () => {
  assert.deepEqual(JSON.parse(answerFor('/api/map/buildings/seoul/edits')), { v: 1, city: 'seoul', revision: 0, edits: {} });
  assert.deepEqual(JSON.parse(answerFor('/api/me/places')), { places: [] });
  assert.ok(Object.keys(JSON.parse(answerFor('/api/map/argos-copy'))).length);
  for (const course of ['argos-course', 'tours']) assert.deepEqual(JSON.parse(answerFor('/api/map/' + course)), { v: 1, revision: 0, content: {} });
  assert.equal(answerFor('/api/failures'), undefined);
  assert.equal(answerFor('/game-map/index.html'), undefined);
});
