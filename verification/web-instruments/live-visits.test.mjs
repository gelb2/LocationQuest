// 정본: [방문 통계](../../OPERATOR-SECURITY-CANON.md#방문-통계)
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { courseErrors, defaults as argos, storedCourse } from '../../src/shared/argos-course/own.mjs';
import { defaults as tours } from '../../src/shared/seoul-tours/contract.mjs';
import { publicTours, savedErrors, savedTours } from '../../src/shared/seoul-tours/route.mjs';
import { Visits } from '../../src/shared/server/visits/store.mjs';
import { bannedValues, missedVisit, wrongBetween, wrongCounts, wrongCourse, wrongSignal } from '../live-visits-report.mjs';

const noon = Date.UTC(2026, 11, 25, 3);
let now = noon;
function open() {
  const db = new DatabaseSync(':memory:');
  return new Visits({ exec(query, ...values) {
    const statement = db.prepare(query), rows = statement.columns().length ? statement.all(...values) : (statement.run(...values), []);
    return { toArray: () => rows, rowsRead: rows.length };
  } }, () => now);
}
const seen = (browser, step, more) => ({ browser: String(browser), step, device: 'phone', source: 'direct', country: 'KR', auto: '', network: 'a', ...more });
/** 저장소의 합계를 화면이 보이는 모양으로 옮긴다. */
const screen = ({ days, active, browsers, devices, sources, countries, autos }) => ({ dau: active.day, wau: active.week, mau: active.month, browsers, opens: days.reduce((all, row) => all + row.opens, 0),
  heavy: days.reduce((all, row) => all + row.heavy, 0), ...autos, shares: [devices, sources, countries].map(rows => rows.map(row => row.opens)), days: days.toReversed().map(row => ({ ...row })) });

function filled() {
  const store = open();
  for (let back = 80; back >= 0; back -= 1) {
    now = noon - back * 86_400_000;
    for (let i = 0; i < 4 + back % 5; i++) { store.visit(seen((i * 7 + back) % 23, 'open', { device: i % 2 ? 'desktop' : 'phone' })); if (i % 3) store.visit(seen((i * 7 + back) % 23, i % 2 ? 'explore' : 'battle')); }
  }
  for (let i = 0; i < 55; i++) store.visit(seen('often', 'open'));
  store.visit(seen('robot', 'open', { auto: 'driver' }));
  return store;
}

test('저장소가 낸 합계는 어느 기간이나 맞다', () => {
  const store = filled(), reports = [7, 30, 90].map(count => [count, screen(store.summary(count))]);
  for (const [count, report] of reports) assert.deepEqual(wrongCounts(report, count, noon), []);
  assert.deepEqual(wrongBetween(reports), []);
});

test('자정을 넘겨 모드에 들어간 브라우저가 있어도 맞다', () => {
  const store = open();
  now = noon - 86_400_000; store.visit(seen(1, 'open')); now = noon; store.visit(seen(1, 'explore'));
  assert.deepEqual(wrongCounts(screen(store.summary(7)), 7, noon), []);
});

test('한 칸이라도 어긋나면 알린다', () => {
  const base = screen(filled().summary(30));
  for (const [name, edit] of Object.entries({
    opens: report => { report.opens++; }, dau: report => { report.dau++; }, wau: report => { report.wau = report.mau + 1; }, mau: report => { report.mau = 10_000; }, browsers: report => { report.browsers = 0; },
    device: report => { report.shares[0][0]++; }, country: report => { report.shares[2] = []; }, players: report => { report.days[3].players = 99; }, heavy: report => { report.days[4].heavy = 2; report.heavy += 2; },
    missing: report => { report.days.splice(5, 1); }, zone: report => { for (const row of report.days) row.day = new Date(Date.parse(row.day) - 86_400_000).toISOString().slice(0, 10); },
  })) {
    const report = structuredClone(base); edit(report);
    assert.notDeepEqual(wrongCounts(report, 30, noon), [], name);
  }
  const other = structuredClone(base); other.days[2].battle++;
  assert.equal(wrongBetween([[7, base], [30, other]]).length, 1);
});

test('한 번 들어간 방문이 네 값에 모두 더해졌는지 본다', () => {
  const store = open(), before = screen(store.summary(7));
  assert.equal(missedVisit(before, before).length, 4);
  store.visit(seen(1, 'open')); store.visit(seen(1, 'explore')); now += 600_000;
  assert.deepEqual(missedVisit(before, screen(store.summary(7))), []);
  now = noon;
});

test('방문 신호에 정한 칸만 받는다', () => {
  const sent = { id: '3f0c9b1e-6a55-4d0e-9c53-0a4f3d2b1c00', auto: false, device: 'phone', source: 'search', step: 'open' };
  assert.deepEqual(wrongSignal(JSON.stringify(sent)), []);
  assert.equal(wrongSignal(JSON.stringify({ ...sent, referrer: 'https://example.com/' })).length, 1);
  assert.equal(wrongSignal(JSON.stringify({ ...sent, source: 'https://example.com/' })).length, 1);
});

test('게임모드의 새 코스와 장소, 숨긴 코스, 구간 거리 및 관광코스의 삭제 목록을 받는다', () => {
  const landmark = { id: 'own_stop0001', name: '시험 장소', tier: 'CORE',
    coords: { lat: 37.55, lng: 126.97 }, radiusM: 300, roadM: 40, scanSec: 4 };
  const [start, ...rest] = argos.plans.short;
  const course = { id: 'own_line0001', name: '시험 코스', shown: true, stops: [start, landmark.id, ...rest] };
  const edited = { ...argos, places: [landmark], courses: [course], hidden: ['long'], legs: { [course.id]: [20000, 20000, 20000, 20000] } };
  assert.deepEqual(courseErrors(edited), []);
  const argosFile = storedCourse(edited);
  assert.deepEqual([argosFile.places, argosFile.courses, argosFile.hidden, argosFile.legs], [edited.places, edited.courses, edited.hidden, edited.legs]);
  assert.deepEqual(wrongCourse('argos', { v: 1, revision: 1, content: argosFile }), []);

  const [gone, ...kept] = tours.tours;
  const list = { tours: kept, removed: [gone.id] };
  assert.deepEqual(savedErrors(list), []);
  const toursFile = publicTours(savedTours(list));
  assert.deepEqual(toursFile.removed, list.removed);
  assert.deepEqual(wrongCourse('tours', { v: 1, revision: 1, content: toursFile }), []);
});

test('빈 응답과 선택 필드가 없는 예전 공개 파일을 읽는다', () => {
  for (const name of ['argos', 'tours', 'sights']) assert.deepEqual(wrongCourse(name, { v: 1, revision: 0, content: {} }), []);
  assert.deepEqual(wrongCourse('argos', { v: 1, revision: 1, content: storedCourse(argos) }), []);
  assert.deepEqual(wrongCourse('tours', { v: 1, revision: 1, content: publicTours(savedTours(tours)) }), []);
  assert.deepEqual(wrongCourse('sights', { v: 1, revision: 1, content: { events: [], places: [] } }), []);
});

test('공개 파일의 다른 종류 필드, 내부 정보와 틀린 값의 형식을 알린다', () => {
  assert.equal(wrongCourse('tours', { v: 1, revision: 3, content: { tours: [] }, actorName: '운영자' }).length, 1);
  assert.equal(wrongCourse('argos', { v: 1, revision: 1, content: { removed: [] } }).length, 1);
  assert.equal(wrongCourse('sights', { v: 1, revision: 1, content: { events: [], places: [], actorId: 'test' } }).length, 1);
  for (const [name, content] of [
    ['argos', { places: '장소' }], ['argos', { courses: [null] }], ['argos', { hidden: [1] }],
    ['argos', { legs: [] }], ['argos', { legs: { short: ['100'] } }], ['tours', { removed: 'course' }], ['tours', { removed: [false] }],
  ]) assert.equal(wrongCourse(name, { v: 1, revision: 1, content }).length, 1, JSON.stringify(content));
  for (const body of [null, { v: 2, revision: 1, content: {} }, { v: 1, revision: -1, content: {} },
    { v: 1, revision: 1, content: null }, { v: 1, revision: 1, content: [] }]) {
    assert.equal(wrongCourse('argos', body).length, 1);
  }
});

test('저장하지 않기로 한 값을 화면의 글에서 찾는다', () => {
  assert.deepEqual(bannedValues('방문 1,204 · 2026-12-25 · 12.5% · 판본 1.0.61 · 대한민국 · 오후 3:05'), []);
  assert.deepEqual(['203.0.113.7', '2001:db8:0:0:1:2:3:4', 'Mozilla/5.0 (iPhone)', '3f0c9b1e-6a55-4d0e-9c53-0a4f3d2b1c00', 'a'.repeat(32), '37.56631'].map(text => bannedValues(text).length), [1, 1, 1, 1, 1, 1]);
});
