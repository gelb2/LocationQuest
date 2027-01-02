// 광주 탐색의 걷기 코스 목록(explore/courses/courses-gwangju.json).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ids, listFile, gwangjuCourses, textOf } from '../tools/courses/gwangju.mjs';
import { coursesFor } from './explore/courses/catalog.js';

const list = coursesFor('gwangju');
const metres = line => line.slice(1).reduce((sum, b, i) => sum + Math.hypot((b[0] - line[i][0]) * 111000, (b[1] - line[i][1]) * 111000 * Math.cos(b[0] * Math.PI / 180)), 0);

test('광주 코스는 여덟이고 서울 코스와 따로다', () => {
  assert.deepEqual(list.map(course => course.id), ids);
  assert.ok(coursesFor('seoul').every(course => !ids.includes(course.id)));
});

test('파일은 등록 파일(db/places)에서 만든 것과 같다', () => {
  assert.equal(readFileSync(listFile, 'utf8'), textOf(gwangjuCourses()));
});

test('장소는 12곳 이하이고 거리는 적힌 길과 같으며, 버스정류장은 셋에 하나를 넘지 않는다', () => {
  for (const { id, stops } of list) {
    assert.ok(stops.length >= 2 && stops.length <= 12, id);
    assert.equal(new Set(stops.map(stop => stop.name)).size, stops.length, id);
    stops.slice(1).forEach((stop, i) => assert.ok(Math.abs(stop.metres - metres([stops[i].at, ...stop.path, stop.at])) <= 5, `${id} ${stop.name}`));
    assert.ok(stops.filter(stop => /정류장|정류소/.test(stop.name)).length * 3 <= stops.length, id);
  }
});
