import assert from 'node:assert/strict';
import test from 'node:test';
import { build, eventTongues } from './pages.mjs';
import { keyOf } from './tongues.mjs';
import { amounts, districtIds, feeText, hoursText, periodText, tongues } from './words.mjs';

const event = { id: 'a1', district: 'jongno', kind: 'festival', title: '<빛>축제', place: '광장', start: '2026-12-20', end: '2027-01-02', at: [37.57, 126.98], address: 'https://example.test/?a=1&b=2', fee: '전석 20,000원', free: false };
const make = (events, extra = {}) => build({ events, places: [], memory: { [keyOf('<빛>축제', eventTongues)]: { en: 'Light </script> Festival' } }, day: '2026-12-26', received: '2026-12-26', origin: 'https://example.test', ...extra });

test('네 언어의 첫 화면과 25개 구, 지도 목록, 사이트맵을 만든다', () => {
  const files = make([event]);
  assert.equal(files.size, tongues.length * (districtIds.length + 1) + 4);
  const index = JSON.parse(files.get('/seoul-events/reader-index.json')), directory = JSON.parse(files.get('/seoul-events/reader-directory.json'));
  assert.equal(index.records['/ko/seoul/jongno#a1'], event.address);
  assert.equal(directory.districts.a1, 'jongno');
  assert.equal(files.get('/seoul-events/sitemap.xml').match(/<loc>/gu).length, 104);
  for (const tongue of tongues) for (const [path, text] of files) if (path.startsWith(`/${tongue}/`)) {
    assert.match(text, new RegExp(`<html lang="${tongue}">`, 'u'), path);
    assert.equal(text.match(/rel="alternate" hreflang/gu).length, 5, path);
    assert.deepEqual(text.match(/<link rel="icon"[^>]*>/gu), ['<link rel="icon" href="/favicon.ico">'], path);
    assert.match(text, /<script type="module" src="\/source-reader\/district\.mjs"><\/script>/u, path);
    assert.doesNotMatch(text, /undefined|NaN|\{[A-Z]+\}|<footer>/u, path);
  }
});

test('바깥에서 온 글이 화면의 태그나 스크립트가 되지 않는다', () => {
  const files = make([event]);
  assert.match(files.get('/ko/seoul/jongno.html'), /&lt;빛&gt;축제/u);
  assert.equal(files.get('/en/seoul/jongno.html').match(/<\/script>/gu).length, 3);
});

test('좌표가 없는 행사는 화면에만 싣고 지도에는 찍지 않는다', () => {
  const [shown] = JSON.parse(make([event]).get('/seoul-events/map.json')).events;
  assert.deepEqual([shown.title.en, shown.title.ja, shown.fee, shown.at], ['Light </script> Festival', '<빛>축제', [20000, 20000], [37.57, 126.98]]);
  const files = make([{ ...event, at: undefined }]);
  assert.match(files.get('/ko/seoul/jongno.html'), /축제/u);
  assert.deepEqual(JSON.parse(files.get('/seoul-events/map.json')).events, []);
});

test('끝난 행사는 싣지 않고 앞으로 열릴 행사는 곧 열림에 둔다', () => {
  assert.doesNotMatch(make([{ ...event, end: '2026-12-25' }]).get('/ko/seoul/jongno.html'), /축제<\/a>/u);
  assert.match(make([{ ...event, start: '2026-12-27' }]).get('/ko/seoul/jongno.html'), /<ul id="now"><\/ul>.*<ul id="soon"><li/su);
});

test('기간과 요금을 언어의 관례로 적는다', () => {
  assert.equal(periodText('2026-12-05', '2026-12-28', 'en'), '5 – 28 Dec 2026');
  assert.equal(periodText('2026-12-20', '2027-01-02', 'de'), '20. Dez. 2026 – 2. Jan. 2027');
  assert.equal(periodText('2026-11-20', '2026-12-02', 'ja'), '2026年11月20日 – 12月2日');
  assert.equal(periodText('2026-12-05', '2026-12-05', 'ko'), '2026년 12월 5일');
  assert.equal(hoursText('10:00~17:30, 17:00, 10:00~21:00'), '10:00–17:30, 10:00–21:00');
  assert.equal(hoursText('14:00, 19:30'), '14:00, 19:30');
  assert.equal(hoursText(undefined), '');
  assert.deepEqual(amounts('R석 5만원, S석 30,000원'), [50000, 30000]);
  assert.deepEqual(amounts('2만 5천원'), []);
  assert.equal(feeText({ free: false, fee: 'R석 5만원, S석 30,000원' }, 'en'), '₩30,000 – ₩50,000');
  assert.equal(feeText({ free: undefined, fee: '문의' }, 'en'), '');
});
