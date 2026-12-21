// node --test tools/factory/looks/test/looks.test.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

process.env.LQ_LOOKS_DIR = mkdtempSync(join(tmpdir(), 'looks-test-'));
const lib = await import('../lib.mjs'), S = await import('../sources.mjs'), sc = await import('../schema.mjs'), L = await import('../ladder.mjs'), A = await import('../ask.mjs'), R = await import('../read.mjs');

test('위키데이터 응답: 항목마다 사진과 공식 누리집을 모은다', () => {
  const rows = S.parseSparql({ results: { bindings: [
    { i: { value: 'http://www.wikidata.org/entity/Q1' }, c: { value: 'Point(127.05 37.59)' }, img: { value: 'http://commons.wikimedia.org/wiki/Special:FilePath/A%20b.jpg' }, l: { value: '경희대' } },
    { i: { value: 'http://www.wikidata.org/entity/Q1' }, c: { value: 'Point(127.05 37.59)' }, site: { value: 'https://www.khu.ac.kr' } }] } });
  assert.equal(rows.length, 1); assert.deepEqual(rows[0].images, ['A b.jpg']); assert.equal(rows[0].site, 'https://www.khu.ac.kr'); assert.equal(rows[0].lat, 37.59);
});
test('공용 응답: 좌표 검색, 이름 검색, 파일 정보(저작자·이용허락)', () => {
  assert.equal(S.parseGeo({ query: { geosearch: [{ title: 'File:a.jpg', lat: 1, lon: 2, dist: 30 }, { title: 'File:logo.svg', lat: 1, lon: 2, dist: 3 }] } }).length, 1);
  assert.equal(S.parseSearch({ query: { search: [{ title: 'File:x.png' }, { title: 'File:map.png' }] } }).length, 1);
  const info = S.parseInfo({ query: { pages: { 1: { title: 'File:a.jpg', imageinfo: [{ thumburl: 'https://t/a.jpg', url: 'https://u/a.jpg', descriptionurl: 'https://c/File:a.jpg', mime: 'image/jpeg', thumbwidth: 1280, thumbheight: 900, extmetadata: { Artist: { value: '<a href="x">홍길동</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, DateTimeOriginal: { value: '2020-01-01' } } }] } } } });
  assert.equal(info['File:a.jpg'].author, '홍길동'); assert.equal(info['File:a.jpg'].license, 'CC BY-SA 4.0'); assert.equal(info['File:a.jpg'].url, 'https://t/a.jpg');
});
test('위키백과 응답: 대표 사진 파일', () => {
  const r = S.parseWikipedia({ query: { pages: { 1: { title: '동대문구청', pageimage: 'Dongdaemun.jpg', coordinates: [{ lat: 37.57, lon: 127.04 }] }, 2: { title: '없음' } } } });
  assert.equal(r.length, 1); assert.equal(r[0].image, 'File:Dongdaemun.jpg');
});
test('길 사진: Panoramax·KartaView 응답을 읽고 건물 쪽을 보는 것을 고른다', () => {
  const unit = { lat: 37.59, lon: 127.05, facing: 0 };
  const pano = S.parsePanoramax({ features: [
    { geometry: { coordinates: [127.05, 37.59 + 30 / 111000] }, assets: { sd: { href: 'https://p/1.jpg' } }, properties: { 'view:azimuth': 180, datetime: '2021-01-01' }, links: [{ rel: 'license', title: 'CC-BY-SA-4.0' }], providers: [{ name: 'a' }] },
    { geometry: { coordinates: [127.05, 37.59 + 30 / 111000] }, assets: { sd: { href: 'https://p/2.jpg' } }, properties: { 'view:azimuth': 0 }, links: [] }] });
  const karta = S.parseKarta({ result: { data: [{ fileurlProc: 'https://k/1.jpg', lat: '37.59', lng: '127.0504', heading: '270', autoImgProcessingResult: 'OK' }, { fileurlProc: 'https://k/2.jpg', lat: '37.59', lng: '127.0504', heading: '270', autoImgProcessingResult: 'BLURRED' }] } });
  assert.equal(karta.length, 1); const pick = S.facingPhotos(unit, [...pano, ...karta]);
  assert.deepEqual(pick.map(p => p.url), ['https://p/1.jpg', 'https://k/1.jpg']);
});
test('공식 누리집: og:image와 전경·시설 큰 사진, 시설 안내 쪽 링크', () => {
  const html = '<meta property="og:image" content="/img/main.jpg"><img src="/img/logo.png" alt="logo"><img src="/img/campus_view.jpg" alt="캠퍼스 전경"><a href="/facility">시설안내</a><a href="/x">공지</a>';
  const r = S.parseOfficialPage(html, 'https://x.ac.kr/');
  assert.deepEqual(r.images.map(i => i.url), ['https://x.ac.kr/img/main.jpg', 'https://x.ac.kr/img/campus_view.jpg']); assert.deepEqual(r.links, ['https://x.ac.kr/facility']);
});
test('robots.txt: * 묶음의 Disallow만 읽는다', () => { assert.deepEqual(lib.parseRobots('User-agent: bot\nDisallow: /a\nUser-agent: *\nDisallow: /search # 검색\nAllow: /'), ['/search']); });

test('HTTP: 429면 Retry-After만큼 쉬었다가 같은 요청을 다시 한다', async () => {
  const sleeps = [], calls = []; let n = 0;
  const fetch = async url => { calls.push(url); return ++n === 1 ? new Response('slow', { status: 429, headers: { 'retry-after': '7' } }) : new Response('{"ok":1}', { status: 200 }); };
  const body = await lib.http('https://test.example/a', { deps: { fetch, sleep: async ms => { sleeps.push(ms); }, noCache: true } });
  assert.deepEqual(body, { ok: 1 }); assert.equal(calls.length, 2); assert.ok(sleeps.includes(7000), '쉬는 시간: ' + sleeps);
});
test('HTTP: Retry-After가 없으면 기다림이 늘어나고, 끝내 막히면 던진다', async () => {
  const sleeps = []; const fetch = async () => new Response('', { status: 429 });
  await assert.rejects(lib.http('https://test.example/b', { retries: 2, deps: { fetch, sleep: async ms => { sleeps.push(ms); }, noCache: true } }), /429/);
  const waits = sleeps.filter(ms => ms >= 5000); assert.ok(Math.max(...waits) > Math.min(...waits));
});
test('HTTP: 같은 호스트는 1초 간격, 응답은 캐시해 다시 받지 않는다', async () => {
  let n = 0; const times = [], fetch = async () => { n++; return new Response('{"v":' + n + '}', { status: 200 }); };
  let clock = 1e9; const deps = { fetch, now: () => clock, sleep: async ms => { times.push(ms); clock += ms; } };
  const a = await lib.http('https://gap.example/1', { deps }), b = await lib.http('https://gap.example/2', { deps }), again = await lib.http('https://gap.example/1', { deps });
  assert.equal(n, 2); assert.deepEqual(a, again); assert.ok(times.some(ms => ms > 0 && ms <= 1000)); assert.notDeepEqual(a, b);
});

test('형식: 항목 값은 범위를 지켜야 하고 어긋난 값은 버린다', () => {
  assert.deepEqual(sc.cleanItem('window', { kind: 'pair', perFloor: 6 }).value, { kind: 'pair', perFloor: 6 });
  assert.equal(sc.cleanItem('window', { kind: 'bay' }).value, null); assert.equal(sc.cleanItem('floors', 200).value, null); assert.equal(sc.cleanItem('wallColor', { wall: 'red' }).value, null);
  assert.equal(sc.cleanItem('wallFinish', 'brick').value, 'brick'); assert.equal(sc.cleanItem('sign', { text: '' }).value, null);
  assert.equal(sc.cleanItem('wallColor', { wall: '#aabbcc', bands: [{ from: .5, to: .2, color: '#000000' }] }).value.bands, undefined);
});
test('특징 부위: 부품 60개·범위 한도', () => {
  const op = { op: 'bevel', at: [1, 2, 3], size: [1, 1, 1], color: '#aabbcc' }, many = Array.from({ length: 80 }, () => op);
  assert.equal(sc.cleanExtra(many).extra.length, 60); const bad = sc.cleanExtra([{ op: 'bevel', at: [999, 2, 3], size: [1, 1, 1] }, { op: 'wall', u0: 3, u1: 1, y0: 0, y1: 1 }, { op: 'teleport' }, { op: 'turn', at: [0, 0, 0], profile: [[1, 0]] }]);
  assert.equal(bad.extra.length, 0); assert.equal(bad.drop.length, 4);
});
test('look 만들기: 본 값만 넣고 클래스 값(7단계)은 넣지 않는다', () => {
  const items = { wallFinish: { value: 'brick', step: 1 }, wallColor: { value: { wall: '#aa5533', trim: '#cccccc' }, step: 2 }, window: { value: { kind: 'pair', perFloor: 5 }, step: 3 }, floors: { value: 16, step: 1 }, ground: { value: { class: 'hospital' }, step: 7 } };
  items.ground = { value: null, step: 7 }; const look = sc_look(items); assert.equal(look.finish, 'brick'); assert.equal(look.wall, '#aa5533'); assert.equal(look.floors, 16); assert.equal(look.base, undefined);
  assert.equal(sc.lookFromItems({ ...items, floors: { value: 5, step: 5 } }, { mapFloors: 5 }).floors, undefined);
});
const sc_look = items => sc.lookFromItems(items, { mapFloors: 5 });

const mk = (id, extra = {}) => ({ id, kind: 'university', group: 'inst:x', year: 2000, heightM: 20, lat: 37.5, lon: 127, floors: 5, name: id, ...extra });
test('폴백 사다리: 단계마다 빈 항목만 채우고 마지막에 빈 항목이 없다', () => {
  const peerA = { unit: mk('a'), record: { items: { wallFinish: { value: 'brick', step: 1 }, wallColor: { value: { wall: '#aa5533' }, step: 2 }, window: { value: { kind: 'pair' }, step: 1 } } } };
  const unit = mk('b', { structureText: '철근콘크리트구조', generic: false }), record = { items: { wallColor: { value: { wall: '#101010' }, step: 1 } } };
  assert.deepEqual(L.fromGroup(unit, record, [peerA]).sort(), ['wallFinish', 'window']); assert.equal(record.items.wallColor.step, 1, '위 단계 값은 그대로');
  L.fromLedger(unit, record, { roofColor: '#aaaaaa', roofShape: 'flat', entrance: { wall: 1, canopy: true, steps: 0 } });
  assert.equal(record.items.floors.step, 5); assert.equal(record.items.roof.step, 4); assert.equal(record.items.entrance.value.kind, 'canopy'); assert.equal(record.items.sign.step, 5);
  L.fromNeighbors(unit, record, [peerA]); assert.equal(record.items.ground, undefined);
  L.fromClass(unit, record); for (const name of sc.ITEMS) assert.ok(record.items[name], name + ' 빈 항목'); assert.equal(record.items.ground.step, 7); assert.equal(record.items.feature.step, 7);
});
test('폴백 사다리: 6단계는 1~4단계에서 본 값만, 같은 종류·비슷한 해·높이만 가져온다', () => {
  const seen = { unit: mk('n1', { group: null, lon: 127.001 }), record: { items: { wallFinish: { value: 'stone', step: 1 }, window: { value: { kind: 'punch' }, step: 5 } } } };
  const wrongKind = { unit: mk('n2', { group: null, kind: 'school', lon: 127.0001 }), record: { items: { wallFinish: { value: 'tile', step: 1 } } } };
  const unit = mk('c', { group: null }), record = { items: {} }; L.fromNeighbors(unit, record, [wrongKind, seen]);
  assert.equal(record.items.wallFinish.value, 'stone'); assert.equal(record.items.wallFinish.step, 6); assert.equal(record.items.window, undefined);
});
test('다시 돌리기: 단계 표는 항목마다 어느 단계에서 채웠는지 센다', () => {
  const table = L.stepTable([{ items: { floors: { step: 5 }, sign: { step: 1 } } }, { items: { floors: { step: 5 } } }]); assert.equal(table.floors[5], 2); assert.equal(table.sign[1], 1); assert.equal(table.sign.빈칸, 1);
});

test('읽기: 건물이 아니라고 본 사진의 값은 버리고, 정면 사진은 1단계, 다른 면은 2단계', () => {
  const photos = [{ file: '01.jpg', source: 'commons', page: 'p1' }, { file: '02.jpg', source: 'web', page: 'p2' }, { file: '03.jpg', source: 'web', page: 'p3' }];
  const raw = { key: 'k', photos: [{ index: 0, same: 'yes', role: 'front', evidence: '간판' }, { index: 1, same: 'yes', role: 'rendering', evidence: '조감도' }, { index: 2, same: 'no', role: 'front', evidence: '다른 건물' }], items: { wallFinish: { value: 'brick', photo: 0 }, floors: { value: 16, photo: 1 }, roof: { value: { shape: 'flat' }, photo: 2 }, window: { value: { kind: 'nope' }, photo: 0 } } };
  const got = R.interpret(raw, photos); assert.equal(got.items.wallFinish.step, 1); assert.equal(got.items.floors.step, 2); assert.equal(got.items.floors.from.kind, '조감도'); assert.equal(got.items.roof, undefined); assert.equal(got.items.window, undefined); assert.ok(got.dropped.length >= 2);
});
test('호출: 한도에 걸리면 쉬었다가 같은 호출을 다시 한다', async () => {
  const { CallError } = await import('../../agents/lib/claude.mjs'); let n = 0, slept = 0;
  const callClaude = async () => { if (++n === 1) throw new CallError('usage-limit', '사용 한도', { resumeAt: new Date(Date.now() + 90e3).toISOString() }); return { output: { ok: 1 } }; };
  const out = await A.ask({ role: 'read', schema: {}, tools: ['Read'], prompt: 'x', label: 'test', deps: { callClaude, sleep: async ms => { slept = ms; } } });
  assert.deepEqual(out, { ok: 1 }); assert.equal(n, 2); assert.ok(slept >= 60e3);
});
test('이어 하기: 이미 받은 사진은 다시 받지 않는다', async () => {
  const { download, metaOf, folder } = await import('../find.mjs'); const unit = { id: 'resume-1', ids: ['resume-1'], name: 'r' }; let hits = 0;
  const sipsOk = (await import('node:child_process')).spawnSync('sips', ['--help']).status !== null; if (!sipsOk) return;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAZAAAAGQCAIAAAAP3aGbAAAAbUlEQVR4nO3BAQ0AAADCoPdPbQ8HFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIA3A0kKAAGU1vS4AAAAAElFTkSuQmCC', 'base64');
  const deps = { fetch: async () => { hits++; return new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }); }, sleep: async () => {} };
  const list = [{ source: 'web', url: 'https://img.example/resume.png', page: 'https://img.example/' }];
  await download(unit, list, [], deps); const first = hits; await download(unit, list, [], deps);
  assert.equal(hits, first, '두 번째는 받지 않는다'); assert.equal(metaOf(unit).photos.length, existsSync(join(folder(unit), '01.jpg')) ? 1 : 0);
});

test('지붕색: 사진에서 읽은 값(1~3단계)만 look에 넣고 항공·기록 값은 넣지 않는다', () => {
  const photo = sc.lookFromItems({ roof: { value: { shape: 'flat', color: '#cc3344' }, step: 1 } }, {}), aerial = sc.lookFromItems({ roof: { value: { shape: 'flat', color: '#888888' }, step: 4 } }, {});
  assert.equal(photo.roof, '#cc3344'); assert.equal(aerial.roof, undefined);
});
test('공용 좌표 상자 질의 주소', () => { assert.match(S.bboxUrl('37.5', '127.0', '37.49', '127.01'), /gsbbox=37.5\|127.0\|37.49\|127.01/); assert.match(S.searchInfoUrl('잠실 호텔'), /generator=search.*prop=imageinfo/); });
