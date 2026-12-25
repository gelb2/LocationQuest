import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listFile, tourList } from '../../scripts/seoul-tour-list.mjs';
import { defaults, openOn, storedTours, tourErrors, toursFrom } from '../../src/shared/seoul-tours/contract.mjs';
import courses from './explore/courses/courses.json' with { type: 'json' };
import { openTours, toursReady } from '../../src/shared/seoul-tours/published.mjs';
import { publicTours, routeOf } from '../../src/shared/seoul-tours/route.mjs';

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
    ['jongno.stops', rows => { rows[1].stops.pop(); }], ['jongno.stops', rows => { rows[1].stops[0] = rows[1].stops[1]; }], ['jongno.stops', rows => { delete rows[1].stops; }],
    ['jongno.from', rows => { rows[1].from = '2026-02-30'; }], ['jongno.until', rows => { rows[1].from = '2026-12-25'; rows[1].until = '2026-12-24'; }],
  ]) assert.deepEqual(tourErrors(changed(edit)).map(error => error.field), [field], String(edit));
  for (const nothing of [undefined, null, {}, { tours: [null] }]) assert.equal(tourErrors(nothing)[0].field, 'tours');
  assert.deepEqual(storedTours({ tours: defaults.tours.map(tour => ({ ...tour, later: 1 })) }), defaults);
});

test('장소의 순서를 바꾸면 그 순서로 걷는 길을 함께 받는다', () => {
  const list = changed(rows => { rows[0].stops.reverse(); }), sent = publicTours(list), [course, next] = openTours(courses, sent, noon), before = courses[0].stops;
  assert.deepEqual(sent.tours.filter(tour => tour.route).map(tour => tour.id), ['jeongdong']);
  assert.deepEqual(course.stops.map(stop => stop.name), before.map(stop => stop.name).reverse());
  assert.equal(course.reordered, true);
  assert.equal(next.stops, courses[1].stops);
  assert.equal(course.stops[0].path, undefined);
  // 거꾸로 걸으면 같은 길을 뒤집어 쓰므로 거리의 합이 같다.
  const metres = stops => stops.reduce((sum, stop) => sum + (stop.metres ?? 0), 0);
  assert.equal(metres(course.stops), metres(before));
  assert.deepEqual(course.stops[1].path, before.at(-1).path.toReversed());
  assert.deepEqual(routeOf('jeongdong', before.map(stop => stop.name)), before);
  // 지도의 장소가 바뀌었거나 길이 깨졌으면 지도의 순서로 돌아간다.
  for (const harm of [route => route.pop(), route => { route[1].path[0] = [0, 0]; }, route => { route[2].at = [37.5, 127]; }, route => { route[0] = null; }, route => { delete route[1].metres; }]) {
    const broken = structuredClone(sent);
    harm(broken.tours[0].route);
    assert.equal(openTours(courses, broken, noon)[0].stops, before, String(harm));
  }
  assert.equal(openTours(courses, list, noon)[0].stops, before);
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
