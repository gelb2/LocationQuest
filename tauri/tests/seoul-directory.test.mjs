// 정본: [자치구 화면](../../WEB-ARCHITECTURE-CANON.md#자치구-화면)
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { pull } from '../../scripts/pull-seoul-directory.mjs';
import { districtPages, eventFile, seoulDirectory, seoulDirectoryData } from '../../scripts/seoul-directory.mjs';
import { serveCheat } from '../../verification/cheat/serve.mjs';
import { build, eventTongues } from '../../src/features/manage-sources/districts/pages.mjs';
import { keyOf } from '../../src/features/manage-sources/districts/tongues.mjs';
import { sourceLink } from '../../game-map/src/explore/events/list.js';

function published(t) {
  const folder = mkdtempSync(join(tmpdir(), 'seoul-directory-'));
  t.after(() => rmSync(folder, { force: true, recursive: true }));
  const day = '2026-12-26', at = [37.57, 126.98], district = 'jongno';
  const events = [{ id: 'a1', district, kind: 'festival', title: '<빛>축제', names: { en: 'Light Festival', ja: '光の祭り' }, place: '광장', start: day, end: '2027-01-02', at, address: 'https://example.test/?a=1&b=2', links: { en: 'https://example.test/en/event', ja: 'https://example.test/ja/event' }, free: true }];
  const places = [{ id: 'p1', district, kind: 'luggage', name: { ko: '서울역', en: 'Seoul Station' }, address: {}, street: {}, hours: {}, closed: {}, way: {}, at }];
  const online = { ...events[0], id: 'online', at: undefined, title: '온라인 <전시>', place: '온라인', names: { en: 'Online exhibition' }, start: '2027-02-02', end: '2027-02-02', hours: '10:00~11:00' };
  const cancelled = { ...online, id: 'cancelled', off: 'cancelled' };
  const listPlace = { ...places[0], id: 'p2', at: undefined, name: { ko: '보관소' }, hours: { ko: '10:00–11:00' } };
  const memory = Object.fromEntries([['광장', 'Plaza', '広場', 'Platz'], ['온라인', 'Online', 'オンライン', 'Online'], ['온라인 <전시>', 'Online <exhibition>', 'オンライン<展示>', 'Online-<Ausstellung>'], ['보관소', 'Storage', '保管所', 'Gepäckdepot']]
    .map(([ko, en, ja, de]) => [keyOf(ko, eventTongues), { en, ja, de }]));
  const pages = build({ events: [...events, online], off: [cancelled], places: [...places, listPlace], day, received: day, memory, origin: 'https://example.test' });
  const map = JSON.parse(pages.get('/' + eventFile));
  for (const entry of [...map.events, ...map.places]) delete entry.district;
  pages.set('/' + eventFile, JSON.stringify(map));
  for (const [name, text] of pages) {
    const path = join(folder, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  return folder;
}

test('앱 창의 허용 주소와 자치구 발행 주소가 일치한다', () => {
  const host = readFileSync(new URL('../src-tauri/src/web.rs', import.meta.url), 'utf8');
  const list = name => JSON.parse(host.split('const ' + name + ':')[1].split('=')[1].split(';')[0].replace(/,\s*\]/u, ']'));
  const paths = list('TONGUES').flatMap(lang => ['', ...list('DISTRICTS').map(id => '/' + id)].map(end => lang + '/seoul' + end));
  assert.deepEqual(paths, districtPages);
});

test('서울 네 언어의 구별 화면과 지도를 한 날짜의 자료로 묶고 웹에서 받은 지도 원문을 보존한다', t => {
  const folder = published(t), files = seoulDirectory(folder);
  assert.equal(files.size, 109);
  assert.equal(files.get(eventFile), readFileSync(join(folder, eventFile), 'utf8'));
  // 앱에 넣는 색인과 원문 주소 목록은 발행한 파일과 같다.
  for (const name of ['seoul-events/reader-directory.json', 'seoul-events/reader-index.json']) assert.equal(files.get(name), readFileSync(join(folder, name), 'utf8'), name);
  assert.equal(districtPages.length, 104);
  for (const path of districtPages) {
    const page = files.get(path + '.html');
    assert.match(page, /<link rel="stylesheet" href="\/seoul-events\/districts\.css">/u);
    assert.match(page, /<script src="\/seoul-events\/districts\.js"><\/script>/u);
    assert.match(page, /<script type="module" src="\/source-reader\/district\.mjs"><\/script>/u);
    assert.doesNotMatch(page, /<script>|<style>|Content-Security-Policy|href="\/\?/u);
    assert.match(page, /href="\/game-map\/index\.html\?city=seoul/u);
  }
  for (const lang of ['ko', 'en', 'de', 'ja']) {
    const index = files.get(lang + '/seoul.html');
    assert.doesNotMatch(index, /매일 새로 고칩니다|updated daily|毎日更新|täglich aktualisiert/u);
  }
  const jongno = files.get('ko/seoul/jongno.html');
  assert.doesNotMatch(jongno, /행사 자료를 마지막으로 받은 날|data-received/u);
  const index = JSON.parse(files.get('seoul-events/reader-index.json'));
  const directory = JSON.parse(files.get('seoul-events/reader-directory.json'));
  assert.equal(index.origin, 'https://example.test');
  assert.equal(index.records['/ko/seoul/jongno#a1'], 'https://example.test/?a=1&b=2');
  assert.equal(index.records['/en/seoul/jongno#p1'], null);
  const [event] = JSON.parse(files.get(eventFile)).events;
  assert.equal(event.link, 'https://example.test/?a=1&b=2');
  assert.deepEqual(event.links, {
    ko: event.link, en: 'https://example.test/en/event', ja: 'https://example.test/ja/event', de: 'https://example.test/en/event',
  });
  for (const lang of ['ko', 'en', 'ja', 'de']) {
    assert.equal(sourceLink(event, lang), index.records['/' + lang + '/seoul/jongno#a1']);
  }
  assert.deepEqual(directory.districts, { a1: 'jongno', online: 'jongno', cancelled: 'jongno', p1: 'jongno', p2: 'jongno' });
  assert.match(jongno, /&lt;빛&gt;축제/u);
  assert.match(jongno, /region=jongno-gu&amp;at=37\.57%2C126\.98&amp;event=a1/u);
  assert.match(jongno, /region=jongno-gu&amp;at=37\.57%2C126\.98"/u);
  assert.ok(files.get('seoul-events/districts.css') && files.get('seoul-events/districts.js'));
  assert.equal(files.has('seoul-events/sitemap.xml'), false);
});

test('Atlas exports only map and reader data, with the same checked sources as legacy', t => {
  const folder = published(t), data = seoulDirectoryData(folder), legacy = seoulDirectory(folder);
  assert.deepEqual([...data.keys()], [eventFile, 'seoul-events/reader-directory.json', 'seoul-events/reader-index.json']);
  for (const [name, text] of data) assert.equal(text, legacy.get(name));
  const map = JSON.parse(data.get(eventFile)), directory = JSON.parse(data.get('seoul-events/reader-directory.json'));
  assert.deepEqual(map.events.map(({ id }) => id), ['a1']);
  assert.deepEqual(map.places.map(({ id }) => id), ['p1']);
  assert.ok([...map.events, ...map.places].every(entry => !Object.hasOwn(entry, 'district')));
  assert.deepEqual(directory.events.map(({ id }) => id), ['online']);
  const [online] = directory.events;
  assert.equal(online.at, undefined);
  assert.equal(online.title.ko, '온라인 <전시>');
  assert.equal(online.title.en, 'Online exhibition');
  assert.equal(online.start, '2027-02-02');
  assert.equal(online.place.ko, '온라인');
  assert.equal(online.hours, '10:00–11:00');
  assert.deepEqual(online.fee, []);
  assert.equal(sourceLink(online, 'en'), 'https://example.test/en/event');
  assert.deepEqual(directory.places.map(({ id, at, name }) => [id, at, name.ko]), [['p2', undefined, '보관소']]);
});

test('화면 누락, 수집 날짜가 다른 자료, 알 수 없는 스크립트와 빈 핀 목록은 설치판에 넣지 않는다', t => {
  const folder = published(t), file = join(folder, 'ko/seoul.html'), html = readFileSync(file, 'utf8');
  rmSync(file);
  assert.throws(() => seoulDirectory(folder), /찾을 수 없습니다/u);
  writeFileSync(file, html.replace('data-received="2026-12-26"', 'data-received="2026-12-27"'));
  assert.throws(() => seoulDirectory(folder), /날짜나 화면 구성/u);
  writeFileSync(file, html.replace('</head>', '<script src="/other.js"></script></head>'));
  assert.throws(() => seoulDirectory(folder), /넣을 수 없는/u);
  writeFileSync(file, html);
  const raw = JSON.parse(readFileSync(join(folder, eventFile), 'utf8'));
  for (const part of [{ events: [] }, { places: [] }, { events: [{ id: 'a1', title: { ko: '축제' }, at: [1, null] }] }]) {
    writeFileSync(join(folder, eventFile), JSON.stringify({ ...raw, ...part }));
    assert.throws(() => seoulDirectory(folder), /이름·날짜·좌표/u);
  }
});

test('시험 서버에서 자치구 주소를 누르면 같은 판의 화면과 핀을 연다', async t => {
  const directory = published(t);
  mkdirSync(join(directory, 'game-map'));
  writeFileSync(join(directory, 'game-map/index.html'), '지도');
  const { server, port } = await serveCheat({ from: directory, directory });
  t.after(() => server.close());
  const read = path => fetch('http://127.0.0.1:' + port + path);
  const page = await read('/ko/seoul/jongno?view=1');
  assert.match(page.headers.get('Content-Type'), /text\/html/u);
  assert.match(await page.text(), /event=a1/u);
  assert.equal((await read('/ja/seoul')).status, 200);
  assert.equal((await read('/ko/seoul/unknown')).status, 404);
  assert.equal((await read('/seoul-events/districts.js')).headers.get('Content-Type'), 'text/javascript');
  const pins = await (await read('/' + eventFile)).json();
  assert.deepEqual([pins.events[0].id, pins.places[0].id], ['a1', 'p1']);
});

test('외국어 글에 한국어가 하나라도 남은 자료는 설치판에 넣지 않는다', t => {
  const folder = published(t), raw = JSON.parse(readFileSync(join(folder, eventFile), 'utf8'));
  const leaks = [['events', 'title'], ['events', 'place'], ['places', 'name'], ['places', 'hours'], ['places', 'closed']];
  for (const [list, key] of leaks) for (const lang of ['en', 'ja', 'de']) {
    const data = structuredClone(raw);
    data[list][0][key] = { ko: '옮기지 않은 글', en: 'x', ja: 'x', de: 'x', [lang]: '옮기지 않은 글' };
    writeFileSync(join(folder, eventFile), JSON.stringify(data));
    assert.throws(() => seoulDirectory(folder), new RegExp(`${lang} 1건`, 'u'), `${list}.${key} ${lang}`);
  }
});

test('표에 있는 글은 받은 자료에 한국어로 남아 있어도 바꿔 담는다', t => {
  const folder = published(t), raw = JSON.parse(readFileSync(join(folder, eventFile), 'utf8'));
  raw.places[0].hours = { ko: '24시간', en: '24시간', ja: '24時間', de: '24시간' };
  raw.places[0].closed = { ko: '연중무휴' };
  writeFileSync(join(folder, eventFile), JSON.stringify(raw));
  const page = join(folder, 'ko/seoul/jongno.html');
  writeFileSync(page, readFileSync(page, 'utf8').replace('<dd>10:00–11:00</dd>', '<dd>24시간</dd>'));
  const files = seoulDirectory(folder);
  const [listOnly] = JSON.parse(files.get('seoul-events/reader-directory.json')).places;
  assert.equal(listOnly.hours.de, 'Rund um die Uhr geöffnet');
  const [{ hours, closed }] = JSON.parse(files.get(eventFile)).places;
  assert.deepEqual(hours, { ko: '24시간', en: 'Open 24 hours', ja: '24時間', de: 'Rund um die Uhr geöffnet' });
  assert.equal(closed.de, 'Ganzjährig geöffnet');
});

test('받기는 검사를 통과한 자료로만 바꾸고, 실패하면 앞 자료를 남긴다', async t => {
  const source = published(t), folder = join(mkdtempSync(join(tmpdir(), 'seoul-pull-')), 'districts-public');
  t.after(() => rmSync(dirname(folder), { force: true, recursive: true }));
  const fetcher = async url => {
    const path = new URL(url).pathname.slice(1);
    return new Response(readFileSync(join(source, path === eventFile ? path : path + '.html')));
  };
  await pull(folder, { from: 'https://example.test', fetcher });
  assert.equal(seoulDirectory(folder).size, 109);
  const kept = readFileSync(join(folder, eventFile), 'utf8');
  await assert.rejects(pull(folder, { from: 'https://example.test', fetcher: async () => new Response('', { status: 500 }) }), /HTTP 500/u);
  assert.equal(readFileSync(join(folder, eventFile), 'utf8'), kept);
  assert.deepEqual(readdirSync(dirname(folder)), ['districts-public']);
});
