import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { openBook, partsOf } from './addresses.mjs';
import { detail, fakeSite, post } from './fixture.test.mjs';
import { gather } from './gather.mjs';
import { build } from './pages.mjs';
import { located, readEvents, readPlaces, saveEvents, savePlaces } from './records.mjs';
import { openStore } from './store.mjs';

const plain = value => JSON.parse(JSON.stringify(value));
const event = more => ({ id: 'a-1', district: 'mapo', title: '겨울 전시', kind: 'exhibition', start: '2026-12-20', end: '2026-12-31', place: '전시실', at: [37.55, 126.94], fee: '무료', free: true, hours: '10:00~18:00', address: 'https://example.org/1', by: { ko: '재단', en: 'Foundation' }, wide: true, names: { en: 'Winter' }, links: { en: 'https://example.org/en/1' }, ...more });
const place = more => ({ id: 'sight-1', kind: 'sight', district: 'jongno', by: 'OA-21050', name: { ko: '궁', en: 'Palace', ja: '宮', de: 'Palace' }, hours: { ko: '09:00~18:00', en: '09:00~18:00' }, closed: {}, way: {}, address: { en: 'https://example.org/p' }, street: { ko: '서울 종로구 사직로 161' }, lot: '서울 종로구 세종로 1-1', ...more });

test('행사를 표에 넣고 그대로 읽는다. 내용이 바뀔 때만 판본을 덧붙이고 판본은 고치지 못한다', () => {
  const store = openStore(':memory:'), versions = () => store.all('SELECT number, day, data FROM event_versions ORDER BY id').map(row => [row.number, row.day, JSON.parse(row.data).end]);
  const moved = event({ end: '2027-01-10', before: { start: '2026-12-20', end: '2026-12-31' } });
  assert.deepEqual(saveEvents(store, [event()], [event({ id: 'a-2', off: 'postponed', at: undefined, free: undefined })], '2026-12-26'), { new: 2, changed: 0, same: 0 });
  assert.deepEqual(plain(readEvents(store)), plain({ events: [event()], off: [event({ id: 'a-2', off: 'postponed', at: undefined, free: undefined })] }));
  assert.equal(saveEvents(store, [event()], [], '2026-12-27').same, 1);
  assert.equal(saveEvents(store, [moved], [], '2026-12-28').changed, 1);
  // 앞의 날짜를 이레 뒤에 거두는 것은 내용이 바뀐 것이 아니다.
  assert.equal(saveEvents(store, [event({ end: '2027-01-10' })], [], '2027-01-04').same, 1);
  assert.deepEqual(versions().filter(([, day]) => day !== '2026-12-26'), [[2, '2026-12-28', '2027-01-10']]);
  const row = store.get(`SELECT first_day, last_day, version, state FROM events WHERE id = 'a-1'`);
  assert.deepEqual({ ...row }, { first_day: '2026-12-26', last_day: '2027-01-04', version: 2, state: 'open' });
  assert.throws(() => store.run('UPDATE event_versions SET day = 1'), /덧붙이기만/u);
});

test('기간이 지난 행사는 끝난 것으로, 그 전에 없어진 행사는 없어진 것으로 남는다', () => {
  const store = openStore(':memory:'), states = () => Object.fromEntries(store.all('SELECT id, state, last_day FROM events').map(row => [row.id, row.state + ' ' + row.last_day]));
  saveEvents(store, [event(), event({ id: 'a-2', end: '2027-02-01' })], [], '2026-12-31'); saveEvents(store, [], [], '2027-01-01');
  assert.deepEqual(states(), { 'a-1': 'ended 2026-12-31', 'a-2': 'gone 2026-12-31' });
  assert.deepEqual(readEvents(store), { events: [], off: [] });
  saveEvents(store, [event({ id: 'a-2', end: '2027-02-01' })], [], '2027-01-02');
  assert.deepEqual(states(), { 'a-1': 'ended 2026-12-31', 'a-2': 'open 2027-01-02' });
});

test('여러 글이 한 행사가 되면 그 글과 판본을 모두 잇는다', async () => {
  const web = fakeSite(), row = { guname: '마포구', codename: '전시/미술', title: '겨울 전시 하나', strtdate: Date.parse('2026-12-20T00:00:00+09:00'), end_date: Date.parse('2026-12-31T00:00:00+09:00'), place: '1전시실', lat: '37.55', lot: '126.94', is_free: '무료', hmpg_addr: 'cultcode=77', org_link: 'https://example.org/9' };
  web.list(post(1, '겨울 전시 하나')); web.pages['https://example.org/v?no=1'] = detail('겨울 전시 하나', '2026.12.20 ~ 2026.12.31');
  await web.day('2026-12-26');
  const { events } = gather({ sources: { 'mapo-fac': { rows: web.rows('2026-12-26') } } }, [row], '2026-12-26');
  assert.equal(events.length, 1); saveEvents(web.store, events, [], '2026-12-26');
  const refs = web.store.all('SELECT source_id, external_id, item_id, version_id, detail_version_id FROM event_sources').map(one => Object.values(one));
  assert.deepEqual(refs, [['OA-15486', '77', null, null, null], ['x', '1', 1, 1, 1]]);
  assert.equal(JSON.parse(web.store.get('SELECT sources FROM event_versions').sources).length, 2);
});

test('취소된 행사로 합쳐진 글도 잇는다', () => {
  const rows = { 1: { title: '겨울 전시 하나', kind: 'exhibition', start: '2026-12-20', end: '2026-12-31', address: 'a', ref: { source: 'mapo-fac', external: '1' } }, 2: { title: '겨울 전시 하나', kind: 'exhibition', start: '2026-12-20', end: '2026-12-31', address: 'b', off: 'cancelled', ref: { source: 'mapo-fac', external: '2' } } };
  const { events, off } = gather({ sources: { 'mapo-fac': { rows } } }, [], '2026-12-26');
  assert.deepEqual([events.length, off.length, off[0].refs.map(ref => ref.external)], [0, 1, ['2', '1']]);
});

test('주소에서 길과 번지를 읽는다', () => {
  const { gu, roads, lots, buildings } = partsOf('서울 종로구 돈화문로6나길 45-2 (봉익동, 어느빌딩, 3호선)', '110-230 서울 종로구 세종로 산 1-68');
  assert.deepEqual([gu, roads[0], lots.at(-1), buildings], ['종로구', { road: '돈화문로6나길', main: 45, sub: 2 }, { dong: '세종로', tail: '200010068' }, ['어느빌딩']]);
  assert.deepEqual(partsOf('서울 중구 을지로 지하 214').roads, [{ road: '을지로', main: 214, sub: 0 }]);
});

test('장소의 자리를 주소록에서 찾고, 넓은 땅은 이름까지 맞아야 하며, 주소록이 없으면 앞의 자리를 지킨다', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'book-')), file = join(folder, 'book.sqlite'), db = new DatabaseSync(file);
  db.exec(`CREATE TABLE parcels (pnu, lat, lon, area); CREATE TABLE dongs (gu, dong, code, lat, lon); CREATE TABLE roads (gu, road, main, sub, pnu); CREATE TABLE names (name, lat, lon, span, kind);
    INSERT INTO dongs VALUES ('종로구', '세종로', '1111011900', 37.57, 126.97);
    INSERT INTO parcels VALUES ('1111011900100010001', 37.58, 126.977, 300000), ('1111011900100020000', 37.571, 126.975, 400), ('1111011900100030000', 37.6, 126.975, 400);
    INSERT INTO roads VALUES ('종로구', '사직로', 161, 0, '1111011900100010001'), ('종로구', '작은길', 3, 0, '1111011900100020000');
    INSERT INTO names VALUES ('경복궁', 37.5798, 126.9769, 866, 'tourism'), ('경복궁', 37.4, 126.8, 0, 'amenity'), ('북악산', 37.593, 126.9738, 0, 'natural')`); db.close();
  const book = openBook(file);
  assert.deepEqual(book.find('경복궁', '서울 종로구 사직로 161', ''), { at: [37.5798, 126.9769], by: 'name' });
  assert.equal(book.find('이름 없는 찻집', '서울 종로구 사직로 161', ''), undefined);
  assert.deepEqual(book.find('찻집', '서울 종로구 작은길 3', ''), { at: [37.571, 126.975], by: 'road' });
  assert.deepEqual(book.find('찻집', '', '서울 종로구 세종로 2'), { at: [37.571, 126.975], by: 'lot' });
  assert.equal(book.find('찻집', '서울 종로구 작은길 3', '서울 종로구 세종로 3'), undefined);
  assert.equal(book.find('북악산', '서울 종로구 세종로 일대', '').by, 'name');
  assert.equal(openBook(join(folder, 'none.sqlite')), undefined);

  const store = openStore(':memory:'), here = place({ name: { ko: '경복궁', en: 'Palace', ja: '宮', de: 'Palace' } });
  savePlaces(store, located(store, [here], book), '2026-12-26'); book.close();
  assert.deepEqual(savePlaces(store, located(store, [here]), '2026-12-27'), { new: 0, changed: 0, same: 1 });
  assert.deepEqual(readPlaces(store)[0].at, [37.5798, 126.9769]);
  savePlaces(store, [], '2026-12-28');
  assert.deepEqual([readPlaces(store).length, store.get('SELECT state, last_day FROM places').state, store.get('SELECT COUNT(*) AS n FROM place_versions').n], [0, 'gone', 1]);
  await rm(folder, { recursive: true });
});

test('지도 파일의 장소는 없는 언어를 영어로 채우고, 모르는 여는 시간과 자리 모르는 곳은 뺀다', () => {
  const files = build({ events: [event()], places: [place({ at: [37.58, 126.97] }), place({ id: 'sight-2' })], memory: {}, day: '2026-12-27', received: '2026-12-27', origin: 'https://example.test' }), map = JSON.parse(files.get('/seoul-events/map.json'));
  assert.equal(map.events[0].kind, 'exhibition');
  assert.deepEqual(map.places, [{ id: 'sight-1', district: 'jongno', kind: 'sight', name: { ko: '궁', en: 'Palace', ja: '宮', de: 'Palace' }, at: [37.58, 126.97], hours: { ko: '09:00~18:00', en: '09:00~18:00', ja: '09:00~18:00', de: '09:00~18:00' }, link: { ko: 'https://example.org/p', en: 'https://example.org/p', ja: 'https://example.org/p', de: 'https://example.org/p' } }]);
});
