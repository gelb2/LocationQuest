import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listFile, tourList } from '../../scripts/seoul-tour-list.mjs';
import { blankTour, defaults, limits, openOn, storedBytes, storedTours, tourErrors, toursFrom } from '../../src/shared/seoul-tours/contract.mjs';
import courses from './explore/courses/courses.json' with { type: 'json' };
import { openTours, toursReady } from '../../src/shared/seoul-tours/published.mjs';
import { builtWalk, publicTours, routeOf, savedErrors, savedTours, tourPlaces } from '../../src/shared/seoul-tours/route.mjs';
import { far, walkError } from '../../src/shared/seoul-tours/walk.mjs';

const changed = edit => { const list = structuredClone(defaults); edit(list.tours); return list; };
const noon = Date.parse('2026-12-25T03:00:00Z');

test('운영 화면의 코스 목록이 지도의 목록과 같다', async () => {
  assert.equal(readFileSync(listFile, 'utf8'), await tourList(), 'node scripts/seoul-tour-list.mjs 를 다시 돌린다');
  assert.deepEqual(openTours(courses, undefined, noon).map(({ intro, ...course }) => course), courses);
});

test('틀린 칸을 저장하지 않고 칸 이름을 알린다', () => {
  assert.deepEqual(tourErrors(defaults), []);
  for (const [field, edit] of [
    ['tours', rows => { rows[0] = rows[1]; }], ['tours', rows => { rows[0].id = 'busan'; }], ['tours', rows => { rows[0].id = 'own-A'; }], ['tours', rows => { rows.length = 0; rows.push(...Array.from({ length: limits.tours + 1 }, (_, i) => blankTour('own-' + String(i).padStart(6, '0')))); }],
    ['jeongdong.title', rows => { rows[0].title = ''; }], ['jeongdong.title', rows => { rows[0].title = '가'.repeat(41); }], ['jeongdong.title', rows => { rows[0].title = '줄\n바꿈'; }],
    ['jongno.intro', rows => { rows[1].intro = '가'.repeat(81); }], ['jongno.shown', rows => { rows[1].shown = 'yes'; }],
    ['jongno.stops', rows => { rows[1].stops.length = 1; }], ['jongno.stops', rows => { rows[1].stops[0] = rows[1].stops[1]; }], ['jongno.stops', rows => { rows[1].stops[0] = '없는 장소'; }],
    ['jongno.words', rows => { rows[1].words = { en: { title: 'a'.repeat(limits.title * 2 + 1) } }; }], ['jongno.words', rows => { rows[1].words = 'en'; }], ['jongno.stops', rows => { delete rows[1].stops; }],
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

// 아래 시험은 코스와 장소를 만들고 지우기 전의 코드에서 실패한다. 그때는 `own-` 코스와 `removed`, 이름과 자리를 든 장소를 모두 모르는 값으로 거절했고, 장소를 빼면 목록 전체를 저장하지 않았다.
const [a, b, c] = courses[0].stops, spot = ({ name, at }) => ({ name, at });
/** 두 장소 사이를 60m마다 끊고 가운데에서 옆으로 비킨 길. 실제 길의 모양만 흉내 낸다. */
function leg(from, to, aside = .0003) {
  const parts = Math.ceil(far(from.at, to.at) / 60) + 1, middle = Array.from({ length: parts - 1 }, (_, i) => (i + 1) / parts).map(t => [from.at[0] + (to.at[0] - from.at[0]) * t + aside * Math.sin(Math.PI * t), from.at[1] + (to.at[1] - from.at[1]) * t]);
  const near = (one, other) => { const share = 5 / far(one.at, other.at); return [0, 1].map(axis => one.at[axis] + (other.at[axis] - one.at[axis]) * share); };
  const path = [near(from, to), ...middle, near(to, from)], line = [from.at, ...path, to.at];
  return { path, metres: Math.round(line.slice(1).reduce((sum, here, i) => sum + far(line[i], here), 0) / 10) * 10 };
}
const fresh = { name: '시험 자리', at: [37.5712, 126.9769] };
const own = (stops, more) => ({ ...blankTour('own-abc123'), title: '시험 코스', stops, ...more });

test('만든 코스는 저장소 장소끼리는 만들어 둔 길을, 새 장소에는 함께 온 길을 쓴다', () => {
  const list = { tours: [own([spot(a), spot(b), { ...fresh, ...leg(b, fresh) }], { by: '중구', words: { en: { title: 'Test walk', intro: '' }, ja: {} } }), ...defaults.tours] };
  assert.deepEqual(savedErrors(list), []);
  const kept = savedTours(list), [made] = openTours(courses, publicTours(kept), noon);
  assert.deepEqual(kept.tours[0].words, { en: { title: 'Test walk' } }, '비운 언어는 저장하지 않는다');
  assert.equal(kept.tours[0].stops[1].path, undefined, '저장소에 있는 길은 판본에 담지 않는다');
  assert.deepEqual([made.id, made.title, made.by, made.made, made.words], ['own-abc123', '시험 코스', '중구', true, { en: { title: 'Test walk' } }]);
  assert.deepEqual(made.stops.map(stop => stop.name), [a.name, b.name, fresh.name]);
  assert.deepEqual([made.stops[0].path, made.stops[1].path], [undefined, routeOf('jeongdong', [a.name, b.name])[1].path]);
  assert.ok(made.stops.slice(1).every(stop => stop.path.length && stop.metres > 0));
  assert.deepEqual(toursFrom(kept), kept, '저장한 값을 다시 읽어도 같다');
});

test('길이 없거나 온전하지 않으면 저장을 막고 어느 두 곳인지 알린다', () => {
  const good = leg(b, fresh), whole = [b.at, ...good.path, fresh.at], broken = {
    '길이 없음': {}, '한 줄로 이음': { path: [], metres: Math.round(far(b.at, fresh.at)) }, '점 하나만 둠': { path: [whole[Math.floor(whole.length / 2)]], metres: good.metres },
    '앞 장소에 닿지 않음': { ...good, path: good.path.slice(1) }, '뒤 장소에 닿지 않음': { ...good, path: good.path.slice(0, -1) }, '가운데가 벌어짐': { ...good, path: [...good.path.slice(0, 3), ...good.path.slice(-2)] },
    '서울 밖을 지남': { ...good, path: good.path.with(2, [35.1, 129]) }, '거리가 다름': { ...good, metres: good.metres * 2 }, '거리가 숫자가 아님': { ...good, metres: '300' },
    '곧은 선을 잘게 나눔': leg(b, fresh, 0),
  };
  assert.ok(far(b.at, fresh.at) > 500 && good.path.length > 6);
  for (const [name, walk] of Object.entries(broken)) {
    const errors = savedErrors({ tours: [own([spot(a), spot(b), { ...fresh, ...walk }])] });
    assert.deepEqual(errors.map(error => error.field), ['own-abc123.stops'], name);
    assert.ok(errors[0].message.startsWith(`${b.name}에서 ${fresh.name}까지 `), name + ' ' + errors[0].message);
  }
  assert.equal(walkError(b, { ...fresh, ...good }), undefined);
});

test('장소는 지도의 번호 표식만큼만 넣고, 넘으면 까닭을 알린다', () => {
  const css = readFileSync(new URL('./explore/courses/courses.css', import.meta.url), 'utf8');
  assert.equal(Math.max(...[...css.matchAll(/:nth-child\((\d+)\)::after/g)].map(([, number]) => Number(number))), limits.stops);
  const names = courses.flatMap(course => course.stops).filter((stop, index, all) => all.findIndex(({ name }) => name === stop.name) === index);
  const [error] = tourErrors({ tours: [own(names.slice(0, limits.stops + 1).map(spot))] }, () => true);
  assert.equal(error.field, 'own-abc123.stops');
  assert.match(error.message, /12곳까지.*번호 표식/);
  assert.deepEqual(tourErrors({ tours: [own(names.slice(0, limits.stops).map(spot))] }, () => true), []);
});

test('장소를 빼면 이름만 남긴 옛 모양으로 저장하고, 남은 장소를 잇는 길을 받는다', () => {
  const list = { tours: [{ ...defaults.tours[0], stops: [spot(a), spot(c)] }, ...defaults.tours.slice(1)] }, kept = savedTours(list);
  assert.deepEqual(savedErrors(list), []);
  assert.deepEqual(kept.tours[0].stops, [a.name, c.name]);
  const [course] = openTours(courses, publicTours(kept), noon);
  assert.deepEqual(course.stops, routeOf('jeongdong', [a.name, c.name]));
  assert.equal(course.date, courses[0].date);
  assert.deepEqual(builtWalk(c, a).path, builtWalk(a, c).path.toReversed());
  assert.equal(builtWalk(a, { ...c, at: fresh.at }), undefined, '이름만 같고 자리가 다르면 만들어 둔 길을 쓰지 않는다');
});

test('저장소 코스에 장소를 더하면 그 코스의 출처를 이어 쓴다', () => {
  const list = { tours: [{ ...defaults.tours[0], stops: [spot(a), { ...fresh, ...leg(a, fresh), words: { en: 'Test spot' } }] }] };
  assert.deepEqual(savedErrors(list), []);
  const [course] = openTours(courses, publicTours(savedTours(list)), noon);
  assert.deepEqual([course.by, course.date, course.made, course.stops[1].words], [courses[0].by, courses[0].date, true, { en: 'Test spot' }]);
});

test('지운 저장소 코스는 빠지고, 지운 목록에서 빼면 되살아난다', () => {
  const list = { tours: defaults.tours.slice(1), removed: ['jeongdong'] };
  assert.deepEqual(savedErrors(list), []);
  assert.deepEqual(openTours(courses, publicTours(savedTours(list)), noon).map(({ id }) => id), courses.slice(1).map(({ id }) => id));
  assert.equal(openTours(courses, { tours: list.tours }, noon).at(-1).id, 'jeongdong');
  assert.deepEqual(toursFrom({ removed: ['jeongdong', 'gone', 'jeongdong'] }).removed, ['jeongdong']);
  for (const removed of [['gone'], ['jongno'], 'jeongdong']) assert.equal(savedErrors({ ...list, removed })[0]?.field, 'tours', String(removed));
});

test('틀린 코스 하나 때문에 목록을 버리지 않는다', () => {
  const good = own([spot(a), spot(b)]), wrong = [own([spot(a)]), own([spot(a), spot(b)], { id: 'own-zzzzzz', title: '' }), { id: 'own-yyyyyy' }, null, 7];
  const read = toursFrom({ tours: [...wrong, { ...good, id: 'own-good00', later: 1 }, { id: 'namsan', title: '고친 이름', stops: 3 }], removed: 'x' });
  assert.deepEqual(read.tours.slice(0, 2).map(tour => [tour.id, tour.title]), [['own-good00', '시험 코스'], ['namsan', '고친 이름']]);
  assert.equal(read.tours[0].later, undefined);
  assert.deepEqual(read.tours[1].stops, defaults.tours.find(tour => tour.id === 'namsan').stops);
  // 길이 깨진 만든 코스는 게임 목록에서 그 코스만 빠지고, 저장소 코스는 지도의 순서로 돌아간다.
  const sent = publicTours(savedTours({ tours: [good, { ...defaults.tours[0], stops: [spot(a), { ...fresh, ...leg(a, fresh) }] }] }));
  sent.tours[0].stops[1].path = [[0, 0]]; delete sent.tours[1].stops[1].metres;
  const shown = openTours(courses, sent, noon);
  assert.deepEqual(shown.map(({ id }) => id), courses.map(({ id }) => id));
  assert.equal(shown[0].stops, courses[0].stops);
});

test('크기는 DB가 세는 바이트로 재고, 넘으면 저장하지 않는다', () => {
  // `SELECT octet_length('{"a": [1, 2], "b": "가, 나: 다"}'::jsonb::text)` 는 35다.
  assert.equal(storedBytes({ a: [1, 2], b: '가, 나: 다' }), new TextEncoder().encode('{"a": [1, 2], "b": "가, 나: 다"}').length);
  const heavy = { ...fresh, path: Array.from({ length: 999 }, () => [37.571234, 126.976543]), metres: 0 }, rows = Array.from({ length: 12 }, (_, i) => own([spot(a), heavy], { id: 'own-' + String(i).padStart(6, '0') }));
  assert.ok(storedBytes(storedTours({ tours: rows })) > limits.bytes);
  assert.ok(tourPlaces().every(({ stops }) => stops.every(stop => Object.keys(stop).length === 2)), '운영 화면에는 이름과 자리만 보낸다');
});
