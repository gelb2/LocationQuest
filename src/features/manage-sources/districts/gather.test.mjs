import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alike, gather } from './gather.mjs';
import { eventOf, placesOf, spotOf } from './seoul-open.mjs';
import { fakeSite, post } from './fixture.test.mjs';

const ms = day => Date.parse(day + 'T00:00:00+09:00');
const row = more => ({ guname: '마포구', title: '2027 신년음악회', strtdate: ms('2027-01-21'), end_date: ms('2027-01-21'), place: '마포아트센터 아트홀맥', lat: '37.5499~2', lot: '126.9456', codename: '클래식', is_free: '유료', use_fee: 'R석 35,000원', pro_time: '19:30', org_link: 'https://example.org/1', hmpg_addr: 'https://culture.seoul.go.kr/view.do?cultcode=9&menuNo=1', ...more });

test('문화행사 정보의 한 행을 우리 칸으로 옮긴다', () => {
  assert.deepEqual(eventOf(row()), { id: 'seoul-9', refs: [{ source: 'OA-15486', external: '9' }], district: 'mapo', title: '2027 신년음악회', kind: 'performance', start: '2027-01-21', end: '2027-01-21', place: '마포아트센터 아트홀맥', at: [37.5499, 126.9456], fee: 'R석 35,000원', free: false, hours: '19:30', address: 'https://example.org/1', by: '서울특별시 문화행사 정보' });
  assert.equal(eventOf(row({ end_date: ms('2087-01-21') })).reason, '기간이 세 해보다 김');
  assert.equal(eventOf(row({ guname: '과천시' })).reason, '서울 자치구가 아님');
  assert.equal(spotOf('35.1', '129.0'), undefined);
});

test('두 곳에 실린 행사는 한 번만 싣고 빈칸만 채운다', () => {
  const state = { sources: { 'mapo-fac': { rows: { 5: { title: '2027 마포문화재단 신년음악회', kind: 'performance', start: '2027-01-21', end: '2027-01-21', place: '아트홀맥', fee: 'R석 30,000원', address: 'https://example.org/5' } } } } };
  const { events, dropped } = gather(state, [row(), row({ title: '다른 전시', codename: '전시/미술', hmpg_addr: 'cultcode=10' }), row({ strtdate: ms('2026-01-01'), end_date: ms('2026-01-02') })], '2026-12-26');
  assert.equal(events.length, 2);
  const [merged] = events.filter(event => event.id === 'mapo-fac-5');
  assert.equal(merged.fee, 'R석 30,000원');
  assert.deepEqual(merged.at, [37.5499, 126.9456]);
  assert.equal(merged.hours, '19:30');
  assert.equal(dropped['같은 행사'], 1);
  assert.ok(alike('제2회 겨울 사진전', '여름 물놀이') < 0.3);
});

test('세 언어가 모두 있는 장소만 남긴다', () => {
  const place = (lang_code_id, code, post_sj, new_address) => ({ lang_code_id, post_sj, new_address, post_url: `https://x.visitseoul.net/nature/a/${code}001?utm=1` });
  const all = [place('ko', 'KOP', '남산', '04340 서울 용산구 남산공원길 105'), place('en', 'ENP', 'Namsan', ''), place('ja', 'JPP', '南山', '')];
  assert.deepEqual(placesOf({ nature: all }).map(({ id, district, name }) => [id, district, name]), [['nature-001', 'yongsan', { ko: '남산', en: 'Namsan', ja: '南山', de: 'Namsan' }]]);
  assert.equal(placesOf({ nature: all.slice(0, 2) }).length, 0);
});

test('목록이 고장 나면 앞서 받은 것을 남기고, 날짜를 알던 글이 점검 화면이면 앞의 날짜를 쓴다', async () => {
  const web = fakeSite(), day = '2026-12-28', view = 'https://example.org/v?no=1', page = '<p>겨울 전시 하나</p>'.padStart(500) + '<p>기간: 2026.12.20 ~ 2026.12.31</p><p>장소: 전시실</p>';
  web.list(post(1, '겨울 전시 하나')); web.pages[view] = page;
  await web.day('2026-12-26');
  assert.deepEqual([web.rows(day)[1].start, web.rows(day)[1].place, web.asked.length], ['2026-12-20', '전시실', 2]);
  web.pages[view] = '<p>점검 중입니다</p>'; assert.equal((await web.day('2026-12-27')).run.status, 'partial');
  assert.equal(web.rows(day)[1].start, '2026-12-20');
  web.pages['https://example.org/list'] = '<p>점검 중</p>'; await web.day(day);
  assert.deepEqual([web.rows(day)[1].start, web.store.get('SELECT message FROM run_sources ORDER BY run_id DESC').message], ['2026-12-20', '목록이 비었거나 모양이 바뀜 (1건)']);
  web.list(post(1, '겨울 전시 하나'), post(2, '제목이 다른 전시')); web.pages[view] = page; web.pages['https://example.org/v?no=2'] = '<p>전혀 다른 이름</p>';
  for (const next of ['2026-12-29', '2026-12-30']) assert.equal((await web.day(next)).run.status, 'succeeded', next);
});
