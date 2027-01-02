// 정본: [자치구 소식 번역](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-번역)
import assert from 'node:assert/strict';
import test from 'node:test';
import { koreanTexts, placeTexts } from './daily.mjs';
import guideWords from './guide-words.json' with { type: 'json' };
import { handWords, mendMap, mendPage } from './mend.mjs';
import nameWords from './name-words.json' with { type: 'json' };
import { build, eventTongues, fieldOf } from './pages.mjs';
import { keyOf, wrong } from './tongues.mjs';

const hangul = /[가-힣ㄱ-ㅎㅏ-ㅣ]/u;
const day = '2026-12-26';
const place = (id, ko, more = {}) => ({ id, district: 'jongno', kind: 'market', name: { ko }, address: {}, street: {}, hours: {}, closed: {}, way: {}, at: [37.57, 126.98], ...more });
const mapOf = (places, memory = {}) => JSON.parse(build({ events: [], places, memory, day, received: day, origin: 'https://example.test' }).get('/seoul-events/map.json'));

test('손으로 적은 이름은 번역 검사를 통과하고 지도에 그대로 실린다', () => {
  for (const [source, said] of Object.entries(nameWords)) {
    for (const [tongue, text] of Object.entries(said)) assert.equal(wrong(source, text, tongue), '', source + ' ' + tongue);
  }
  const { places } = mapOf(Object.keys(nameWords).map((ko, at) => place('p' + at, ko)));
  for (const { name } of places) {
    for (const [tongue, text] of Object.entries(nameWords[name.ko])) {
      assert.equal(name[tongue], text);
      assert.doesNotMatch(text, hangul);
    }
  }
});

test('전시장은 시장 이름의 꼴을 요구하지 않는다', () => {
  assert.equal(wrong('DDP 이간수문전시장', 'DDP Igansumun Exhibition Hall', 'en'), '');
  assert.equal(wrong('망원시장', 'Mangwon Hall', 'en'), '시장 이름의 꼴이 다름');
});

test('영어 안내가 없거나 한글이 섞인 칸은 한국어에서 옮긴다', () => {
  const spot = place('p1', '서울숲', { name: { ko: '서울숲', en: 'Seoul Forest' }, hours: { ko: '상시 개방' }, closed: { ko: '월요일 휴관', en: '월요일 휴관' }, way: { ko: '2번 출구', en: 'Exit 2' } });
  assert.deepEqual(koreanTexts([spot]), ['상시 개방', '월요일 휴관']);
  assert.deepEqual(placeTexts([spot]), ['Exit 2']);
  const memory = {
    [keyOf('상시 개방', eventTongues)]: { en: 'Always open', ja: '常時開放', de: 'Durchgehend geöffnet' },
    [keyOf('월요일 휴관', eventTongues)]: { en: 'Closed Mondays', ja: '月曜休館', de: 'Montags geschlossen' },
  };
  const [{ hours, closed }] = mapOf([spot], memory).places;
  assert.deepEqual(hours, { ko: '상시 개방', en: 'Always open', ja: '常時開放', de: 'Durchgehend geöffnet' });
  assert.deepEqual(closed, { ko: '월요일 휴관', en: 'Closed Mondays', ja: '月曜休館', de: 'Montags geschlossen' });
  assert.equal(fieldOf(spot.closed, 'en', {}), undefined);
  assert.equal(mapOf([spot]).places[0].hours.en, '상시 개방');
});

test('운영 시간과 쉬는 날의 표는 세 언어를 모두 갖고 화면에 실리는 길이다', () => {
  assert.equal(Object.keys(handWords).length, Object.keys(nameWords).length + Object.keys(guideWords).length);
  for (const [source, said] of Object.entries(guideWords)) {
    assert.deepEqual(Object.keys(said), ['en', 'ja', 'de'], source);
    for (const text of Object.values(said)) {
      assert.doesNotMatch(text, hangul);
      assert.ok(text.length < 400, source + ' ' + text.length);
    }
  }
});

test('받은 지도와 화면에 남은 한국어를 표로 바꾸고 한국어 원문 자리는 그대로 둔다', () => {
  const mixed = '第4週の土曜日, 일요일';
  const closed = { ko: '일요일, 공휴일, 근로자의 날(5.1), 국회개원기념일(5.31), 넷째 주 토요일, 다섯째 주 토요일', en: 'Sundays', ja: mixed, de: 'Sonntags' };
  const { map, swaps } = mendMap(JSON.stringify({ events: [], places: [{ name: { ko: '대조시장', ja: '대조시장' }, closed }] }));
  const [spot] = JSON.parse(map).places;
  assert.deepEqual([spot.name.ja, spot.closed.ja, spot.closed.ko], ['テジョ市場', handWords[closed.ko].ja, closed.ko]);
  const page = `<div>대조시장<span class="first" lang="ko">대조시장</span></div><dd>${mixed}</dd>`;
  assert.equal(mendPage(page, 'ja', swaps), `<div>テジョ市場<span class="first" lang="ko">대조시장</span></div><dd>${handWords[closed.ko].ja}</dd>`);
  assert.equal(mendPage(page, 'ko', swaps), page);
});
