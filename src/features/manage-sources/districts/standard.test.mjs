import assert from 'node:assert/strict';
import test from 'node:test';
import { closedOf, onlyHours } from './opening.mjs';
import { build } from './pages.mjs';
import { readRoyal, withRoyal } from './royal.mjs';
import { searchFaults } from './search.mjs';
import { hallsOf, marketsOf, samePlace, standard, withStandard } from './standard.mjs';

const hall = more => ({ 시설명: '종이박물관', 소재지도로명주소: '서울특별시 종로구 작은길 3', 소재지지번주소: '서울특별시 종로구 세종로 2', 위도: '37.5710', 경도: '126.9750', 평일관람시작시각: '10:00', 평일관람종료시각: '18:00', 공휴일관람시작시각: '10:00', 공휴일관람종료시각: '17:00', 휴관정보: '매주 월요일+1월1일+설날+추석 연휴', 어른관람료: '3000', 운영홈페이지: 'www.example.org', 데이터기준일자: '2026-06-01', ...more });
const market = (name, more) => ({ 시장명: name, 소재지도로명주소: '서울특별시 중구 시장길 3', 위도: '37.56', 경도: '127.0', 데이터기준일자: '2026-06-01', ...more });
const tour = more => ({ id: 'sight-1', kind: 'sight', district: 'jongno', by: 'OA-21050', name: { ko: '종이 박물관', en: 'Paper Museum' }, hours: {}, closed: {}, way: {}, address: { en: 'https://example.org/p' }, street: { ko: '서울 종로구 작은길 3', en: '3 Small-gil' }, ...more });

test('쉬는 날을 네 언어의 문형으로 적고, 다 읽지 못한 글은 한국어 원문만 둔다', () => {
  assert.deepEqual(closedOf('매주 월요일+1월1일+설날+추석 연휴'), { ko: '월요일, 1월 1일, 설날, 추석 연휴', en: 'Mondays, 1 January, Lunar New Year, Chuseok holidays', ja: '月曜日、1月1日、旧正月、秋夕(チュソク)連休', de: 'montags, 1. Januar, koreanisches Neujahr, Chuseok-Feiertage' });
  assert.equal(closedOf('토, 일, 공휴일').en, 'Saturdays, Sundays, public holidays');
  assert.equal(closedOf('연중무휴').en, 'Open all year');
  assert.deepEqual([closedOf('토, 일, 공휴일, 방학기간').ko, closedOf('토, 일, 공휴일, 방학기간').en], ['토, 일, 공휴일, 방학기간', 'Saturdays, Sundays, public holidays, and some other days']);
  assert.deepEqual(closedOf('공휴일, 1·3 주 수요일'), { ko: '공휴일, 1·3 주 수요일' });
  assert.deepEqual(closedOf(undefined), {});
});

test('여는 시간 글에서 안내 문장만 뺀다', () => {
  assert.equal(onlyHours('11월 ~ 12월 : 09:00~17:00(입장마감 16:00) ※ 기관 사정에 따라 관람시간 단축 및 조정이 있을 수 있습니다.'), '11월 ~ 12월 : 09:00~17:00(입장마감 16:00)');
  assert.equal(onlyHours('주말 10:00~23:00 * 마감시간 30분 전까지 입장 가능 * 레스토랑 운영시간은 매장마다 상이하므로 홈페이지 참고'), '주말 10:00~23:00 * 마감시간 30분 전까지 입장 가능');
  assert.equal(onlyHours('Tue–Sat 10:00 AM–5:00 PM Hours may vary depending on worship schedules.'), 'Tue–Sat 10:00 AM–5:00 PM');
  assert.equal(onlyHours('Daily 09:00 - 18:00 *Closed Mondays*'), 'Daily 09:00 - 18:00 *Closed Mondays*');
  assert.equal(onlyHours('행사에 따라 다르므로 홈페이지 확인 바랍니다.'), '행사에 따라 다르므로 홈페이지 확인 바랍니다.');
});

test('박물관은 오래된 행과 휴관 중인 곳, 철이 아닌 행을 빼고 무료라고 적은 곳만 무료로 둔다', () => {
  const names = rows => hallsOf(rows, '2026-12-27').map(({ name }) => name.ko);
  assert.deepEqual(names([hall(), hall({ 데이터기준일자: '2024-01-01' }), hall({ 휴관정보: '현재 휴관중' }), hall({ 시설명: '겨울관(11월~2월)' }), hall({ 시설명: '여름관(3월~10월)' })]), ['종이박물관', '겨울관']);
  const [one] = hallsOf([hall()], '2026-12-27');
  assert.deepEqual([one.district, one.hours.en, one.fee, one.address.ko, one.at, one.spot], ['jongno', '10:00–18:00, public holidays 10:00–17:00', 3000, 'http://www.example.org/', [37.571, 126.975], 'source']);
  assert.equal(hallsOf([hall({ 휴관정보: '월, 공휴일' })], '2026-12-27')[0].hours.en, '10:00–18:00');
  assert.deepEqual(hallsOf([hall({ 어른관람료: '0' }), hall({ 어른관람료: '0', 관람료기타정보: '무료' }), hall({ 어른관람료: '0', 관람료기타정보: '전시마다 다름' })], '2026-12-27').map(({ fee }) => fee), [undefined, 0, undefined]);
});

test('관광 자료에 이미 있는 곳은 빈칸과 자리만 채우고, 이름이 비슷한 이웃 시장은 따로 둔다', () => {
  const [first, ...rest] = withStandard([tour({ hours: { en: '9 to 6' }, at: [37.5713, 126.9751], spot: 'road' })], hallsOf([hall()], '2026-12-27'));
  assert.deepEqual([rest.length, first.id, first.hours.en, first.closed.en.slice(0, 7), first.fee, first.at, first.spot], [0, 'sight-1', '9 to 6', 'Mondays', 3000, [37.571, 126.975], 'source']);
  const markets = marketsOf([market('평화시장'), market('신평화시장(건물형)')]);
  assert.equal(withStandard([], markets).length, 2);
  assert.deepEqual([markets[0].kind, markets[0].hours], ['market', {}]);
  assert.equal(markets[1].name.ko, '신평화시장');
  const near = (one, other) => samePlace({ district: 'jung', at: [37.56, 127], name: { ko: one } }, { district: 'jung', at: [37.561, 127], name: { ko: other } });
  assert.deepEqual([near('서대문자연사박물관', '서대문 자연사박물관 별관'), near('국립중앙박물관', '국립한글박물관'), near('북촌박물관', '북촌동양문화박물관')], [true, false, false]);
});

const table = `<h4>월요일 창덕궁, 창경궁, 덕수궁 화요일 경복궁, 종묘 ※ 공휴일이면 그다음 날</h4><h3>일반관람시간 안내 테이블</h3><table>
<tr><td rowspan="2">경복궁</td><td>11월~2월</td><td>09:00~17:00(입장마감16:00)</td></tr><tr><td>3월~10월</td><td>09:00~18:00(입장마감17:00)</td></tr>
<tr><td>창경궁(율곡로 출입문)</td><td>1월~12월</td><td>09:00~16:00</td></tr><tr><td>종묘</td><td>11월~1월</td><td>09:00~17:30(입장마감16:30)</td></tr>
<tr><td>구리 동구릉</td><td>1월~12월</td><td>06:00~18:00</td></tr></table><h3>특별관람시간 안내 테이블</h3>`;
test('궁의 여는 시간은 그달의 행과 궁마다 다른 쉬는 요일로 바꾼다', () => {
  const rows = readRoyal(table), palace = tour({ name: { ko: '경복궁' }, hours: { ko: '1월 ~ 2월 …' } }), shrine = tour({ name: { ko: '종묘' } }), other = tour({ name: { ko: '창경궁' }, hours: { ko: '그대로' } });
  assert.deepEqual(rows.map(({ name, months }) => [name, months.length]), [['경복궁', 4], ['경복궁', 8], ['종묘', 3]]);
  const [winter, tours, kept] = withRoyal([palace, shrine, other], rows, '2026-12-27'), [summer] = withRoyal([palace], rows, '2026-07-01');
  assert.deepEqual([winter.hours.en, summer.hours.en, winter.closed.de, tours.hours.en, kept.hours.ko], ['09:00–17:00 (last entry 16:00)', '09:00–18:00 (last entry 17:00)', 'dienstags (fällt der Tag auf einen Feiertag, geöffnet und am nächsten Werktag geschlossen)', '09:00–17:30 (last entry 16:30). Mondays, Thursdays and Fridays by guided tour at set times only', '그대로']);
  assert.throws(() => readRoyal('<html>점검 중</html>'), /모양이 바뀜/u);
});

test('표준데이터를 쪽마다 받아 서울 행만 남기고 전화번호는 버린다', async () => {
  const asked = [], answers = [{ tableVO: { colNmList: ['a', 'b', 'c'], svcTableNm: 't' }, columList: [{ columCode: 'a', columNm: '시장명' }, { columCode: 'b', columNm: '소재지도로명주소' }, { columCode: 'c', columNm: '전화번호' }], totalCount: 3 }, [{ a: '시장', b: '서울특별시 중구 시장길 3', c: '02-000-0000' }, { a: '시장', b: '부산광역시 중구 시장길 3' }, { a: '빈 주소' }]];
  const get = async address => { asked.push(address); return { ok: true, json: async () => answers[Math.min(asked.length - 1, 1)] }; }, sleep = async () => {};
  assert.deepEqual(await standard('1', 1, { get, sleep }), [{ 시장명: '시장', 소재지도로명주소: '서울특별시 중구 시장길 3' }]);
  assert.equal(asked.length, 2);
  asked.length = 0;
  await assert.rejects(standard('1', 5, { get, sleep }), /서울 행 1개/u);
});

test('누리집과 외국어 이름이 없는 곳도 화면과 지도에 싣고 관람료를 적는다', () => {
  const origin = 'https://example.test', files = build({ events: [], places: [...hallsOf([hall({ 운영홈페이지: '' })], '2026-12-27'), ...marketsOf([market('평화시장')])], memory: {}, day: '2026-12-27', received: '2026-12-27', origin }), page = files.get('/en/seoul/jongno.html'), map = JSON.parse(files.get('/seoul-events/map.json'));
  assert.match(page, /<div class="name">종이박물관<\/div>.*<dt>Admission<\/dt><dd>Adults ₩3,000<\/dd>.*<dd lang="ko">서울특별시 종로구 작은길 3<\/dd>.*at=37\.571%2C126\.975/u);
  assert.match(files.get('/de/seoul/jung.html'), /<h3>Traditionelle Märkte<\/h3>/u);
  assert.deepEqual([map.places[0].link, map.places[0].closed.de, map.places[1].kind], [undefined, 'montags, 1. Januar, koreanisches Neujahr, Chuseok-Feiertage', 'market']);
  assert.deepEqual(searchFaults(files, origin).filter(line => line.includes('Place')), []);
});
