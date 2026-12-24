import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listFile, tourList } from '../../scripts/seoul-tour-list.mjs';
import { defaults, openOn, storedTours, tourErrors, toursFrom } from '../../src/shared/seoul-tours/contract.mjs';
import courses from './explore/courses/courses.json' with { type: 'json' };
import { openTours, toursReady } from '../../src/shared/seoul-tours/published.mjs';

const changed = edit => { const list = structuredClone(defaults); edit(list.tours); return list; };
const noon = Date.parse('2026-12-25T03:00:00Z');

test('운영 화면의 코스 목록이 지도의 목록과 같다', async () => {
  assert.equal(readFileSync(listFile, 'utf8'), await tourList(), 'node scripts/seoul-tour-list.mjs 를 다시 돌린다');
  assert.deepEqual(openTours(courses, undefined, noon).map(({ intro, ...course }) => course), courses);
});

test('틀린 칸을 저장하지 않고 칸 이름을 알린다', () => {
  assert.deepEqual(tourErrors(defaults), []);
  for (const [field, edit] of [
    ['tours', rows => rows.pop()], ['tours', rows => { rows[0] = rows[1]; }], ['tours', rows => { rows[0].id = 'busan'; }],
    ['jeongdong.title', rows => { rows[0].title = ''; }], ['jeongdong.title', rows => { rows[0].title = '가'.repeat(41); }], ['jeongdong.title', rows => { rows[0].title = '줄\n바꿈'; }],
    ['jongno.intro', rows => { rows[1].intro = '가'.repeat(81); }], ['jongno.shown', rows => { rows[1].shown = 'yes'; }],
    ['jongno.from', rows => { rows[1].from = '2026-02-30'; }], ['jongno.until', rows => { rows[1].from = '2026-12-25'; rows[1].until = '2026-12-24'; }],
  ]) assert.deepEqual(tourErrors(changed(edit)).map(error => error.field), [field], String(edit));
  for (const nothing of [undefined, null, {}, { tours: [null] }]) assert.equal(tourErrors(nothing)[0].field, 'tours');
  assert.deepEqual(storedTours({ tours: defaults.tours.map(tour => ({ ...tour, later: 1 })) }), defaults);
});

test('순서·이름·소개·숨김을 따르고 장소와 길은 바꾸지 않는다', () => {
  const list = changed(rows => { rows.reverse(); rows[0].title = '고친 이름'; rows[0].intro = '소개'; rows[1].shown = false; });
  const shown = openTours(courses, list, noon);
  assert.equal(shown.length, courses.length - 1);
  assert.deepEqual([shown[0].title, shown[0].intro], ['고친 이름', '소개']);
  assert.equal(shown[0].stops, courses.at(-1).stops);
});

test('기간은 한국 날짜로 시작일과 종료일을 포함한다', () => {
  const tour = { shown: true, from: '2026-12-25', until: '2026-12-26' };
  assert.deepEqual(['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'].map(day => openOn(tour, day)), [false, true, true, false]);
  const list = changed(rows => { Object.assign(rows[0], tour); });
  const has = now => openTours(courses, list, Date.parse(now)).some(course => course.id === courses[0].id);
  assert.deepEqual([has('2026-12-24T14:59:59Z'), has('2026-12-24T15:00:00Z'), has('2026-12-26T14:59:59Z'), has('2026-12-26T15:00:00Z')], [false, true, true, false]);
});

test('판본이 달라도 거절하지 않는다', async () => {
  assert.deepEqual(toursFrom({ tours: [{ id: 'gone' }, { id: 'namsan', title: 3, shown: false }, { id: 'namsan' }] }).tours.map(tour => tour.id).slice(0, 2), ['namsan', 'jeongdong']);
  assert.equal(toursFrom({ tours: [{ id: 'namsan', title: 3, shown: false }] }).tours[0].title, '한양도성 남산구간');
  const newer = [...courses, { id: 'new', title: '새 코스', stops: [] }];
  assert.equal(openTours(newer, defaults, noon).at(-1).id, 'new');
  const live = [...courses];
  await toursReady(live, { fetcher: async () => { throw new Error('끊김'); } });
  assert.deepEqual(live, courses);
});
