import assert from 'node:assert/strict';
import test from 'node:test';
import { build, eventTongues } from './pages.mjs';
import { searchFaults } from './search.mjs';
import { keyOf } from './tongues.mjs';
import { aboutText, districtIds, tongues } from './words.mjs';

const origin = 'https://example.test';
const event = { id: 'a1', district: 'jongno', kind: 'festival', title: '<빛> & 축제', place: '광장', start: '2026-12-20', end: '2027-01-02', at: [37.57, 126.98], address: 'https://example.test/?a=1&b=2', fee: 'R석 5만원, S석 30,000원', free: false };
const place = { id: 'sight-x1', kind: 'sight', district: 'jongno', name: { ko: '궁', en: 'Palace', ja: '宮' }, hours: {}, closed: {}, way: {}, address: { en: 'https://example.test/p' }, street: { ko: '서울 종로구 길 1', en: '1 Gil, Jongno-gu, Seoul' } };
const events = [event, { ...event, id: 'a2', start: '2026-12-28', free: true, fee: undefined }, { ...event, id: 'a3', district: 'jung', at: undefined, place: undefined }, { ...event, id: 'a4', district: 'mapo', place: '온라인 ZOOM', fee: '문의' }];
const places = [place, { ...place, id: 'sight-x2', kind: 'luggage', district: 'jung' }];
const make = () => build({ events, places, memory: { [keyOf(event.title, eventTongues)]: { en: 'Light "Festival"', ja: '光の祭り', de: 'Lichterfest' } }, day: '2026-12-26', received: '2026-12-26', origin });
const page = '/en/seoul/jongno.html', dataOf = (files, path) => JSON.parse(/ld\+json">(.*?)<\/script>/su.exec(files.get(path))[1])['@graph'];

test('네 언어 104장과 사이트맵의 검색 정보가 모두 맞다', () => {
  assert.deepEqual(searchFaults(make(), origin), []);
});

test('검색 정보가 틀리면 그 화면을 짚는다', () => {
  for (const [path, from, to, said] of [
    [page, '<title>Jongno-gu', '<title>', /title|CollectionPage/u],
    [page, '<title>', '<title></title><title>', /title 2개/u],
    [page, /name="description" content="[^"]*"/u, 'name="description" content="0 coming up"', /description/u],
    [page, 'rel="canonical" href="https://example.test/en', 'rel="canonical" href="https://example.test/ko', /canonical/u],
    [page, /<link rel="alternate" hreflang="x-default"[^>]*>/u, '', /hreflang/u],
    [page, 'hreflang="de" href="https://example.test/de', 'hreflang="de" href="https://example.test/en', /hreflang/u],
    [page, '<html lang="en">', '<html lang="ko">', /html lang/u],
    [page, 'og:locale" content="en_US', 'og:locale" content="ko_KR', /og/u],
    [page, '<meta name="viewport"', '<meta name="robots" content="noindex"><meta name="viewport"', /robots/u],
    [page, '"startDate":"2026-12-20"', '"startDate":"2026-12-21"', /화면의 날짜와 다름/u],
    [page, '"latitude":37.57', '"latitude":35.1', /서울 밖/u],
    [page, '"@type":"TouristAttraction"', '"@type":"Thing"', /Place 0곳/u],
    [page, '"streetAddress"', '"street"', /도로 주소 없음/u],
    [page, '"lowPrice":30000', '"lowPrice":90000', /요금/u],
    [page, '<li class="event" id="a1"', '<li class="event" id="a9"', /Event 2건/u],
    [page, '{"@context"', '{@context', /읽지 못함/u],
    ['/ja/seoul.html', '/ja/seoul/mapo"', '/ja/seoul/busan"', /없는 화면으로 가는 링크|hasPart/u],
    ['/seoul-events/sitemap.xml', '<lastmod>2026-12-26</lastmod>', '', /사이트맵 주소 103개/u],
    ['/seoul-events/sitemap.xml', 'hreflang="x-default"', 'hreflang="fr"', /사이트맵의 언어 짝/u],
  ]) {
    const files = make(), before = files.get(path); files.set(path, before.replace(from, to));
    assert.notEqual(files.get(path), before, String(from));
    const faults = searchFaults(files, origin);
    assert.ok(faults.some(line => said.test(line)), `${from} → ${faults.join(' / ')}`);
  }
  const files = make(); files.delete('/de/seoul/jung.html');
  assert.ok(searchFaults(files, origin).includes('/de/seoul/jung.html 없음'));
});

test('행사와 가 볼 곳의 구조화 데이터는 아는 것만 적는다', () => {
  const files = make(), [, first, free, sight] = dataOf(files, page);
  assert.equal(first.name, 'Light "Festival"');
  assert.deepEqual([first.offers['@type'], first.offers.lowPrice, first.offers.highPrice, free.offers.price], ['AggregateOffer', 30000, 50000, 0]);
  assert.deepEqual([sight['@type'], sight.name, sight.alternateName, sight.address.streetAddress, sight.address.addressLocality], ['TouristAttraction', 'Palace', '궁', '1 Gil, Jongno-gu, Seoul', 'Jongno-gu']);
  const same = build({ events: [], places: [{ ...place, name: { ko: 'GALLERY', en: 'GALLERY', ja: 'GALLERY' } }], memory: {}, day: '2026-12-26', received: '2026-12-26', origin });
  assert.equal(dataOf(same, page)[1].alternateName, undefined);
  assert.equal(same.get(page).split('>GALLERY<').length, 2);
  const [, online] = dataOf(files, '/en/seoul/mapo.html');
  assert.deepEqual([online.offers, online.eventAttendanceMode], [undefined, undefined]);
  // 여는 자리를 모르는 행사는 화면에만 있다.
  assert.deepEqual(dataOf(files, '/ko/seoul/jung.html').map(item => item['@type']), ['CollectionPage', 'Place']);
});

test('소개 글은 없는 것을 적지 않고 하나일 때의 꼴을 쓴다', () => {
  assert.equal(aboutText('en', 'Mapo-gu', { now: 0, soon: 1, places: 25 }), '1 event coming up in Mapo-gu and 25 places to visit, with dates, venues, prices and directions.');
  assert.equal(aboutText('de', 'Mapo-gu', { now: 1, soon: 0, places: 1 }), '1 laufende Veranstaltung in Mapo-gu und 1 Ort zum Besuchen, mit Terminen, Preisen und Anfahrt.');
  assert.equal(aboutText('ko', '마포구', { now: 0, soon: 0, places: 3 }), '마포구의 가 볼 곳 3곳. 기간, 장소, 요금, 가는 길.');
  for (const tongue of tongues) assert.doesNotMatch(aboutText(tongue, 'X', { now: 0, soon: 0, places: 0 }), /\d/u);
  assert.equal(districtIds.length, 25);
});
