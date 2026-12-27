import assert from 'node:assert/strict';
import test from 'node:test';
import { visitorAnswer } from './serve.mjs';

test('치트 서버는 지도가 부르는 운영 주소에 저장된 것이 없을 때의 답을 준다', () => {
  for (const city of ['seoul', 'gwangju']) assert.deepEqual(JSON.parse(visitorAnswer(`/api/map/buildings/${city}/edits`)), { v: 1, city, revision: 0, edits: {} });
  assert.deepEqual(JSON.parse(visitorAnswer('/api/me/places')), { places: [] });
  assert.ok(Object.keys(JSON.parse(visitorAnswer('/api/map/argos-copy'))).length);
  for (const course of ['argos-course', 'tours']) assert.deepEqual(JSON.parse(visitorAnswer('/api/map/' + course)), { v: 1, revision: 0, content: {} });
  assert.equal(visitorAnswer('/api/failures'), undefined);
  assert.equal(visitorAnswer('/game-map/index.html'), undefined);
});
