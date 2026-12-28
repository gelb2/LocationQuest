import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from './pages.mjs';
import audit from './place-link-review.json' with { type: 'json' };
import { publicPlaceLinks } from './place-links.mjs';

const good = 'https://example.test/gana-art-center';
const centre = audit.places['sight-002082'];
const locker = audit.places['sight-hp6fgz'];
const from = (row, host) => row.missing.find(url => new URL(url).hostname.startsWith(host));
const art = {
  id: 'sight-002082', kind: 'sight', district: 'jongno', by: 'OA-21050',
  name: { ko: '가나아트센터', en: 'Gana Art Center', ja: 'ガナアートセンター' },
  street: { ko: '서울 종로구 평창30길 28 (가나아트센타)' },
  address: { ko: from(centre, 'korean'), en: good, ja: from(centre, 'japanese') },
  hours: {}, closed: {}, way: {}, at: [37.61, 126.97],
};
const station = {
  id: 'sight-hp6fgz', kind: 'luggage', district: 'jung', by: 'OA-21050',
  name: { ko: '을지로3가역 물품보관소', en: 'Euljiro 3-ga Station Luggage Storage', ja: '「ウルチロサムガ」駅 物品保管箱' },
  street: { ko: '서울 중구 을지로 지하 106 (을지로3가역 2호선)' },
  address: { ko: from(locker, 'korean'), en: from(locker, 'english'), ja: from(locker, 'japanese') },
  hours: {}, closed: {}, way: {}, at: [37.57, 126.99],
};

test('확인한 공식 상세는 같은 항목의 같은 언어 원문만 바꾼다', () => {
  const before = structuredClone(art);
  const open = publicPlaceLinks(art);
  assert.equal(new URL(open.address.ko).pathname.split('/').at(-1), 'KOP002082');
  assert.notEqual(open.address.ko, art.address.ko);
  assert.equal(open.address.en, good);
  assert.equal(open.address.ja, centre.replacements.ja?.url ?? '');
  assert.deepEqual(art, before);
  const changed = { ...art, address: { ko: 'https://example.test/new-official-address' } };
  assert.equal(publicPlaceLinks(changed), changed);
  assert.equal(publicPlaceLinks({ ...art, id: 'sight-duplicate' }).address.ko, art.address.ko);
  assert.equal(publicPlaceLinks({ ...art, street: { ko: '다른 가나아트센터' } }).address.ko, '');
});

test('주소가 모두 사라진 역도 지도와 목록에 그대로 싣는다', () => {
  const date = '2026-12-29';
  const pages = build({ events: [], places: [art, station], memory: {}, day: date, received: date, origin: 'https://example.test' });
  const jongno = pages.get('/ko/seoul/jongno.html');
  const jung = pages.get('/ko/seoul/jung.html');
  const [artPin, stationPin] = JSON.parse(pages.get('/seoul-events/map.json')).places;
  assert.match(jongno, /href="https:\/\/korean\.visitseoul\.net\/attractions\/[^"]+\/KOP002082"/u);
  assert.ok(!jongno.includes(art.address.ko));
  assert.match(jung, /을지로3가역 물품보관소/u);
  for (const url of Object.values(station.address)) assert.ok(!jung.includes(url));
  assert.equal(stationPin.link, undefined);
  assert.deepEqual(stationPin.at, station.at);
  assert.equal(artPin.link.ko, centre.replacements.ko.url);
  assert.equal(artPin.link.en, good);
  assert.equal(artPin.link.de, good);
  assert.equal(artPin.link.ja, centre.replacements.ja?.url ?? '');
});

test('한국어 공식 주소만 확인한 장소도 한국어 지도와 목록에서 연다', () => {
  const day = '2026-12-29';
  const pages = build({
    events: [], places: [{ ...art, address: { ko: art.address.ko } }],
    day, received: day, origin: 'https://example.test', memory: {},
  });
  const [pin] = JSON.parse(pages.get('/seoul-events/map.json')).places;
  assert.deepEqual(pin.link, { ko: centre.replacements.ko.url, en: '', ja: '', de: '' });
  assert.ok(!pages.get('/en/seoul/jongno.html').includes(pin.link.ko));
});

test('대체 기록은 같은 장소에서 응답을 확인한 기존 주소와 근거를 남긴다', () => {
  assert.equal(audit.status, 404);
  for (const place of Object.values(audit.places)) {
    for (const link of Object.values(place.replacements ?? {})) {
      assert.ok(place.missing.includes(link.replaces));
      assert.equal(new URL(link.url).protocol, 'https:');
      assert.ok(link.provider && link.title && link.address && link.street && link.name);
      assert.notEqual(link.url, link.replaces);
    }
  }
});
