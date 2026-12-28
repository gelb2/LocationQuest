// 정본: [행사와 명소 고치기](../../OPERATOR-SECURITY-CANON.md#행사와-명소-고치기)
import assert from 'node:assert/strict';
import test from 'node:test';
import { kinds, limits, rowErrors, sightErrors, sightsFrom, storedBytes } from '../../src/shared/seoul-sights/contract.mjs';
import { withOverlay } from '../../src/shared/seoul-sights/overlay.mjs';
import { drawings } from './explore/events/marks.js';
import { sourceLink } from './explore/events/list.js';

const event = (id, more) => ({ id, kind: 'event', title: { ko: id, en: id + ' en' }, start: '2026-12-01', end: '2026-12-31', hours: '10:00', fee: [], at: [37.5, 127], link: 'https://example.test/', ...more });
const place = (id, more) => ({ id, kind: 'sight', name: { ko: id }, at: [37.5, 127], ...more });
const own = (set = {}) => ({ id: 'own-checkcheck1', own: true, set: { kind: 'event', title: { ko: '넣은 것' }, start: '2026-12-01', end: '2026-12-31', at: [37.5, 127], ...set } });
const book = { received: '2026-12-27', events: [event('가'), event('나')], places: [place('궁')] };
const laid = (...events) => withOverlay(book, { events, places: [] }).events;

test('고친 목록이 없으면 받은 책을 그대로 준다', () => {
  assert.equal(withOverlay(book, undefined), book);
  assert.deepEqual(withOverlay(book, {}), book, '저장한 적이 없는 공개 답은 빈 칸이다');
});

test('고친 칸과 고친 언어만 바꾸고, 빈 글은 그 칸이나 언어를 비운다', () => {
  const [first, second] = laid({ id: '가', set: { title: { ko: '새 이름' }, hours: '', fee: null } });
  assert.deepEqual(first.title, { ko: '새 이름', en: '가 en' });
  assert.deepEqual(['hours' in first, first.fee, first.link], [false, null, 'https://example.test/']);
  assert.equal(second, book.events[1], '고치지 않은 항목은 받은 그대로다');
  assert.deepEqual(laid({ id: '가', set: { title: { en: '' }, fee: '' } })[0].title, { ko: '가' });
  assert.equal('fee' in laid({ id: '가', set: { fee: '' } })[0], false, '요금을 비우면 무료나 유료로 보이지 않는다');
  assert.deepEqual(book.events[0], event('가'), '받은 책은 바꾸지 않는다');
});

test('지도에서 운영자가 고친 원문은 모은 언어별 주소보다 먼저 적용한다', () => {
  const english = 'https://example.test/english', edited = 'https://example.test/edited';
  const received = { ...book, events: [event('가', { links: { en: english } })] };
  const opened = set => sourceLink(withOverlay(received, { events: [{ id: '가', set }] }).events[0], 'en');
  assert.equal(opened({ hours: '14:00' }), english);
  assert.equal(opened({ link: edited }), edited);
  assert.equal(opened({ link: '' }), undefined);
  assert.equal(sourceLink(received.events[0], 'en'), english);
});

test('숨긴 것은 빠지고 직접 넣은 것은 뒤에 붙고, 모은 자료에 없는 항목의 고침은 건너뛴다', () => {
  assert.deepEqual(laid({ id: '가', hidden: true, set: {} }, own(), { id: '사라짐', set: { title: { ko: '남은 고침' } } }).map(({ id }) => id), ['나', 'own-checkcheck1']);
  assert.deepEqual(laid({ ...own(), hidden: true }).map(({ id }) => id), ['가', '나']);
  assert.deepEqual(withOverlay(book, { events: [], places: [{ id: '궁', set: { name: { ko: '새 궁' } } }] }).places.map(({ name }) => name.ko), ['새 궁']);
});

test('틀린 칸이 있으면 그 항목만 고치지 않거나 넣지 않는다. 모르는 칸은 건너뛴다', () => {
  for (const set of [{ link: 'javascript:alert(1)' }, { at: ['37.5', 127] }, { at: [37.5] }, { end: '2026-02-30' }, { end: '2026-11-30' }, { title: '글' }, { title: { ko: '' } }, { fee: [5000, 1000] }, { fee: [1] }]) {
    assert.deepEqual(laid({ id: '가', set: { hours: '고침', ...set } }, { id: '나', set: { hours: '고침' } }).map(({ hours }) => hours), ['10:00', '고침'], JSON.stringify(set));
    assert.deepEqual(laid(own(set)).map(({ id }) => id), ['가', '나'], JSON.stringify(set));
  }
  assert.equal(laid({ id: '가', later: 1, set: { hours: '고침', later: { a: 1 } } })[0].hours, '고침');
  for (const content of [{ events: '글', places: 3 }, { events: [null, 3, {}, { id: 4 }, { id: '가' }, { id: '나', set: null }] }]) assert.deepEqual(withOverlay(book, content), book);
});

const fields = (...events) => sightErrors({ events, places: [] }).map(({ field }) => field);

test('저장하기 전에 틀린 칸을 알리고, 한국어만 적어도 받는다', () => {
  assert.deepEqual(fields(own(), { id: '가', hidden: true, set: {} }, { id: '나', set: { title: { en: 'only' }, place: { ko: '' } } }), []);
  const name = 'events.own-checkcheck1.';
  assert.deepEqual(fields({ id: 'own-checkcheck1', own: true, set: {} }), ['kind', 'title', 'start', 'end', 'at'].map(field => name + field));
  for (const [field, value] of [['title', { en: 'only' }], ['title', { ko: '가'.repeat(limits.name + 1) }], ['title', { ko: '가', fr: 'x' }], ['place', { en: 'only' }], ['kind', '없는 종류'], ['at', [35.1, 129]], ['at', '37.5'], ['link', 'javascript:alert(1)'], ['hours', '한\n줄'], ['fee', [-1, 5]], ['end', '2026-11-30']]) {
    assert.deepEqual(fields(own({ [field]: value })), [name + field], field + JSON.stringify(value));
  }
  assert.deepEqual(fields({ id: '가', set: { title: { ko: '' } } }), ['events.가.title']);
  assert.deepEqual(rowErrors('events', { id: '가', set: { end: '2026-11-30' } }, event('가')).map(({ field }) => field), ['events.가.end'], '화면은 모은 시작일과 견준다');
});

test('줄의 모양이 틀리면 목록을 받지 않는다', () => {
  for (const rows of [undefined, [{ id: '가' }], [{ id: '', set: {} }], [{ id: '가', own: true, set: {} }], [{ id: 'own-checkcheck1', set: {} }], [{ id: '가', hidden: 'yes', set: {} }], [{ id: '가', set: {} }, { id: '가', set: {} }]]) assert.deepEqual(sightErrors({ events: rows, places: [] }).map(({ field }) => field), ['events'], JSON.stringify(rows));
});

test('저장하는 모양은 앞뒤 빈칸과 모르는 칸, 고침이 없는 줄을 뺀다', () => {
  assert.deepEqual(sightsFrom({ events: [{ id: '가', later: 1, set: { title: { ko: ' 새 이름 ' }, later: 1, at: '틀림' } }, { id: '나', set: {} }], more: 1 }), { events: [{ id: '가', set: { title: { ko: '새 이름' } } }], places: [] });
  assert.deepEqual(sightsFrom(undefined), { events: [], places: [] });
});

test('한 판본의 크기를 DB가 jsonb를 글로 쓴 크기로 센다', () => {
  assert.equal(storedBytes({ a: [1, 2], b: { c: '가' }, d: [], e: {} }), Buffer.byteLength('{"a": [1, 2], "b": {"c": "가"}, "d": [], "e": {}}'));
  const rows = Array.from({ length: 700 }, (_, i) => ({ id: '행사' + i, set: { title: { ko: '가'.repeat(100) } } }));
  assert.deepEqual(fields(...rows), ['list']);
  assert.deepEqual(fields(...rows.slice(0, 400)), []);
});

test('운영 화면에서 고를 수 있는 종류마다 지도의 그림이 있다', () => {
  assert.deepEqual([...kinds.events, ...kinds.places], Object.keys(drawings));
});
