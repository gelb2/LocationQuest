// 코스 검색과 즐겨찾기(explore/courses/find.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { courses } from './explore/courses/catalog.js';
import { findCourses, makeStars, normalise, starsFirst } from './explore/courses/find.js';
import * as de from './shared/copy/explore/de.js';
import * as en from './shared/copy/explore/en.js';
import * as ja from './shared/copy/explore/ja.js';

const labels = pack => ({
  title: course => pack?.ui[course.title] ?? course.title,
  by: course => course.by,
  stop: stop => pack?.names?.[stop.name] ?? pack?.ui?.[stop.name] ?? stop.name,
});

test('네 언어의 코스 이름과 장소 이름으로 찾는다', () => {
  for (const pack of [undefined, en, ja, de]) {
    const named = labels(pack), course = courses.find(item => item.id === 'gangnam') ?? courses[0];
    assert.ok(findCourses(courses, named.title(course), named).some(found => found.course.id === course.id), pack ? '번역 제목' : '한국어 제목');
    const stop = course.stops.find(item => !normalise(named.title(course)).includes(normalise(named.stop(item))));
    const found = findCourses(courses, named.stop(stop), named).find(item => item.course.id === course.id);
    assert.ok(found, named.stop(stop));
  }
});

test('대소문자, 띄어쓰기, 전각 글자를 가리지 않는다', () => {
  assert.equal(normalise(' Ｓeoul  Forest '), 'seoulforest');
  const named = labels(en), course = courses[0];
  assert.ok(findCourses(courses, named.title(course).toUpperCase().replaceAll(' ', ''), named).length);
});

test('빈 글은 모두, 없는 글은 아무것도 돌려주지 않는다', () => {
  assert.equal(findCourses(courses, '  ', labels()).length, courses.length);
  assert.deepEqual(findCourses(courses, '존재하지않는장소이름', labels()), []);
});

test('별을 단 코스가 원래 차례대로 앞에 선다', () => {
  const found = findCourses(courses, '', labels()), [, second, third] = courses;
  const sorted = starsFirst(found, [third.id, second.id]).map(item => item.course.id);
  assert.deepEqual(sorted.slice(0, 2), [second.id, third.id]);
  assert.deepEqual(sorted.slice(2), courses.filter(item => item !== second && item !== third).map(item => item.id));
});

test('별은 저장소에 남고, 저장소가 깨졌거나 막혀도 이번 화면에서는 듣는다', () => {
  const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const stars = makeStars(() => storage);
  stars.toggle('a');
  assert.deepEqual([...makeStars(() => storage).read()], ['a']);
  stars.toggle('a');
  assert.deepEqual([...makeStars(() => storage).read()], []);

  values.set('lq:course-stars', '{깨진 글');
  assert.deepEqual([...makeStars(() => storage).read()], []);

  const blocked = makeStars(() => { throw new Error('SecurityError'); });
  blocked.toggle('b');
  assert.deepEqual([...blocked.read()], ['b']);
});
