import assert from 'node:assert/strict';
import { test } from 'node:test';
import { translateDay } from './daily.mjs';
import { factsOf, freeOf, periodOf } from './facts.mjs';
import { detail, fakeSite, plainSource, post } from './fixture.test.mjs';
import { gather } from './gather.mjs';
import { listed, listedJson } from './page.mjs';
import { build } from './pages.mjs';
import { guOf } from './posts.mjs';
import config from './sources.json' with { type: 'json' };

const day = '2026-12-27', wide = id => config.citywide.find(source => source.id === id);
const card = (path, name, more = '') => `<div class="swiper-slide"><a href="${path}"><strong>${name}</strong>${more}</a></div>`;
const dated = '<em class="date">2026.12.11 ~ 2027.01.31</em> <em>청계천</em>';

test('배너가 아니라 날짜가 적힌 행사 칸에서 이름을 읽고 공식 외국어 이름을 잇는다', async () => {
  const page = '<h2>2026 서울빛초롱축제</h2>'.padStart(500) + '<p>행사 기간 2026.12.11 ~ 2027.01.31</p><p>장소 청계천</p><p>이용시간 매일 18:00~23:00</p><p>이용요금 무료</p><p>주소 04520 서울 중구 태평로1가 1</p>';
  const texts = { 'https://korean.visitseoul.net/calendar': card('/events/lantern/KOPab1', '2026 서울빛초롱축제', dated), 'https://english.visitseoul.net/calendar': card('/events/lantern/ENPab1', '') + '<strong>Guidebooks & Maps</strong>'.repeat(2) + card('/events/x/ENPzz9', 'Other', dated) + card('/events/lantern/ENPab1', '2026 Seoul Lantern Festival', dated),
    'https://japanese.visitseoul.net/calendar': card('/events/lantern/JPPab1', '서울 축제', dated) + card('/events/other/JPPcc2', '冬の祭り', dated), 'https://korean.visitseoul.net/events/lantern/KOPab1': page };
  const web = fakeSite([wide('wide-visitseoul')]);
  Object.assign(web.pages, texts); assert.equal((await web.day(day)).run.status, 'succeeded');
  const { title, district, start, end, place, hours, free, names, links } = web.rows(day).ab1;
  assert.deepEqual([title, district, start, end, place, hours, free], ['2026 서울빛초롱축제', 'jung', '2026-12-11', '2027-01-31', '청계천', '18:00~23:00', true]);
  assert.deepEqual([names, links], [{ en: '2026 Seoul Lantern Festival' }, { en: 'https://english.visitseoul.net/events/lantern/ENPab1' }]);
});

test('자리 이름과 주소로 구를 정하고 서울 밖은 싣지 않는다', () => {
  assert.equal(guOf({ 덕수궁: 'jung', 서울: 'jongno' }, '국립현대미술관 과천 1전시실', ''), undefined);
  assert.equal(guOf('address', '', '서울 중구 이야기 … 주소 04524 서울특별시 종로구 세종대로 1'), 'jongno');
  assert.equal(guOf('address', '', '주소 13829 경기 과천시'), undefined);
});

test('박물관 자료의 자리와 요금을 자른 글 없이 읽는다', async () => {
  const source = wide('wide-mmca'), row = { exhId: '7', exhTitle: '이방인', exhStDt: '2026-12-17', exhEdDt: '2027-05-09', exhPlaNm: '덕수궁', exhPlaDtl: '1전시실', exhAdm: '2,000원(덕수궁 입장료 1,000원 별도)' };
  const text = JSON.stringify({ exhibitionsList: [row, { ...row, exhId: '8', exhPlaNm: '과천' }] });
  assert.equal(listedJson(text, source)[0].address, 'https://www.mmca.go.kr/exhibitions/exhibitionsDetail.do?exhId=7');
  const web = fakeSite([source]);
  for (const list of [source.list, ...source.more]) web.pages[list] = text;
  await web.day(day);
  const rows = web.rows(day);
  assert.deepEqual([rows[7].district, rows[7].place, rows[7].fee, rows[7].free], ['jung', '국립현대미술관 덕수궁 1전시실', '2,000원(덕수궁 입장료 1,000원 별도)', false]);
  assert.equal(rows[8], undefined);
});

test('여러 가지로 적은 기간과 요금을 읽는다', () => {
  assert.deepEqual(periodOf("'26.11.3.~'27.3.28."), { start: '2026-11-03', end: '2027-03-28' });
  assert.deepEqual(periodOf('2026-12-08 - 2027-03-01'), { start: '2026-12-08', end: '2027-03-01' });
  assert.equal(factsOf('기간 : 2026.12.1. 장소 : 덕수궁 돈덕전 자세히보기').place, '덕수궁 돈덕전');
  assert.equal(freeOf('성인 3,000 / 미취학 무료'), false);
});

const row = more => ({ title: '서울빛초롱축제', kind: 'festival', start: '2026-12-11', end: '2027-01-31', place: '청계천', address: 'https://example.org/1', ...more });
test('이웃한 구로 적힌 같은 축제를 하나로 묶고 다른 해의 축제는 묶지 않는다', () => {
  const state = more => ({ sources: { 'jongno-fac': { rows: { 1: row() } }, 'wide-visitseoul': { rows: { ab1: row({ title: '2026 서울빛초롱축제', district: 'jung', names: { en: 'Lantern', ja: 'ランタン' }, ...more }) } } } });
  const { events } = gather(state({}), [], day);
  assert.deepEqual(events.map(({ district, names }) => [district, names?.en]), [['jongno', 'Lantern']]);
  assert.equal(gather(state({ start: '2026-12-20' }), [], day).events.length, 2);
  assert.equal(gather({ sources: {} }, [], day, { extra: [row({ id: 'hangang-1', district: 'mapo' })] }).events[0].id, 'hangang-1');
});

test('공식 이름과 그 언어의 화면을 싣고 출처를 적으며 독일어만 옮긴다', async () => {
  const event = row({ id: 'wide-1', district: 'jung', wide: true, by: { ko: '비짓서울', en: 'Visit Seoul', ja: 'Visit Seoul', de: 'Visit Seoul' }, names: { en: 'Lantern Festival', ja: '提灯祭り' }, links: { en: 'https://example.org/en' } }), memory = {}, asked = [];
  await translateDay({ events: [event], places: [], memory, askApp: async (prompt, orders) => { const list = JSON.parse(prompt); asked.push(...list); return { said: list.map(() => orders.includes('into English') ? { en: 'Cheonggyecheon', ja: '清渓川', de: 'Cheonggyecheon' } : { de: 'Laternenfest' }) }; } });
  assert.deepEqual(asked.sort(), ['Lantern Festival', '청계천']);
  const files = build({ events: [event], places: [], memory, day, received: day, origin: 'https://example.test' });
  assert.match(files.get('/en/seoul/jung.html'), /<a href="https:\/\/example\.org\/en"[^>]*>Lantern Festival<\/a>.*<footer>.*Visit Seoul/su);
  assert.match(files.get('/de/seoul/jung.html'), />Laternenfest<\/a>/u);
  assert.match(files.get('/ja/seoul/jung.html'), />提灯祭り<\/a>/u);
  assert.doesNotMatch(files.get('/en/seoul/jongno.html'), /Visit Seoul/u);
});

test('상세를 받지 못한 행사는 다음 날 다시 읽는다', async () => {
  const web = fakeSite([plainSource]);
  web.list(post(1, '겨울 전시 하나')); web.pages['https://example.org/v?no=1'] = { failed: 'HTTP 503', outcome: 'http_error', status: 503, transient: true };
  assert.equal((await web.day(day)).run.status, 'partial');
  web.pages['https://example.org/v?no=1'] = detail('겨울 전시 하나', '2026.12.20 ~ 2026.12.31');
  await web.day('2026-12-28');
  assert.equal(web.rows('2026-12-28')[1].start, '2026-12-20');
});
