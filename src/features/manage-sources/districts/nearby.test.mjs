import assert from 'node:assert/strict';
import test from 'node:test';
import { centresOf, few, nearTo } from './nearby.mjs';
import { build } from './pages.mjs';
import { searchFaults } from './search.mjs';
import { lasting, yearlyOf } from './yearly.mjs';

const day = '2026-12-27', origin = 'https://example.test', names = ['달빛 산책', '겨울 정원', '도시의 기억', '파도 소리', '종이 조각', '느린 우체통', '오래된 사진', '푸른 유리', '한지 공예', '바람개비'];
const event = (no, district, at, more) => ({ id: `${district}-${no}`, district, kind: 'exhibition', title: names[no], place: `${district} 전시실 ${no}`, at, start: '2026-12-20', end: '2027-01-10', address: origin + '/' + no, by: '서울특별시 문화행사 정보', ...more });
const centres = { dongjak: [37.5, 126.95], gwanak: [37.48, 126.95], jongno: [37.6, 126.98], yongsan: [37.53, 126.97] };

test('행사가 적은 구에만 가까운 행사를 가까운 차례로 싣는다', () => {
  const close = event(1, 'gwanak', [37.49, 126.95]), far = event(2, 'jongno', [37.6, 126.98]), across = event(3, 'yongsan', [37.53, 126.97]);
  assert.deepEqual(nearTo('dongjak', [far, across, close], centres).map(({ id }) => id), ['gwanak-1', 'yongsan-3']);
  const own = Array.from({ length: few }, (_, no) => event(no, 'dongjak', [37.5, 126.95]));
  assert.deepEqual(nearTo('dongjak', [...own, close], centres), []);
  assert.deepEqual(centresOf([event(1, 'jung', [37.1, 127]), event(2, 'jung', [37.5, 127.1]), event(3, 'jung', [37.6, 127.2]), event(4, 'jung')]), { jung: [37.5, 127.1] });
});

test('한 구나 한 자리의 행사만 늘어서지 않고 이름이 같은 행사는 한 번만 나온다', () => {
  const many = Array.from({ length: 6 }, (_, no) => event(no, 'gwanak', [37.49, 126.95])), hall = [6, 7, 8].map(no => event(no, 'yongsan', [37.53, 126.97], { place: '한 전시실' }));
  const twin = [event(1, 'gwanak', [37.49, 126.95], { title: '뮤지컬 《열일곱, 첫사랑》' }), event(2, 'yongsan', [37.53, 126.97], { title: '뮤지컬《열일곱, 첫사랑》' })];
  assert.deepEqual(nearTo('dongjak', [...many, ...hall], centres).map(({ district }) => district), ['gwanak', 'gwanak', 'gwanak', 'yongsan', 'yongsan']);
  assert.equal(nearTo('dongjak', twin, centres).length, 1);
});

const ms = said => Date.parse(said + 'T00:00:00+09:00');
const row = (title, start, end, more) => ({ guname: '관악구', title, strtdate: ms(start), end_date: ms(end), place: '낙성대공원', codename: '축제-문화/예술', org_link: 'https://example.org/1', hmpg_addr: 'cultcode=' + start.replaceAll('-', ''), ...more });
test('두 해 넘게 열린 축제만 지난번 날짜와 함께 싣고, 올해 것이 실려 있으면 뺀다', () => {
  const rows = [row('2025 관악 강감찬축제', '2025-10-17', '2025-10-19'), row('제10회 관악강감찬축제', '2026-10-16', '2026-10-18'), row('2026 한 번 열린 축제', '2026-05-01', '2026-05-02'), row('2023 옛 마을축제', '2023-05-01', '2023-05-02'), row('2024 옛 마을축제', '2024-05-01', '2024-05-02')];
  assert.equal(lasting('제10회 2026년 관악강감찬축제 (가을)'), '관악강감찬축제');
  assert.deepEqual(yearlyOf(rows, day).map(({ title, start, end }) => [title, start, end]), [['관악강감찬축제', '2026-10-16', '2026-10-18']]);
  assert.deepEqual(yearlyOf(rows, day, [{ title: '2027 관악강감찬축제' }]), []);
});

test('가까운 행사와 해마다 열리는 축제는 화면에만 있고 건수·지도·구조화 데이터에는 들지 않는다', () => {
  const near = event(1, 'gwanak', [37.49, 126.95]), yearly = [{ id: 'yearly-1', district: 'dongjak', title: '<동작> 봄꽃축제', place: '현충원', start: '2026-04-01', end: '2026-04-05', address: origin + '/y' }];
  const files = build({ events: [near], yearly, centres, places: [], memory: {}, day, received: day, origin }), page = files.get('/ko/seoul/dongjak.html');
  assert.match(page, /가까운 구의 행사 <span>1<.*id="near-gwanak-1".*<a href="\/ko\/seoul\/gwanak">관악구<\/a>/su);
  assert.match(page, /해마다 열리는 축제 <span>1<.*다음 날짜는 주최 쪽 안내에서 확인하세요.*지난번 2026년 4월 1일 – 5일.*&lt;동작&gt; 봄꽃축제/su);
  assert.match(files.get('/en/seoul/dongjak.html'), /Last held 1 – 5 Apr 2026/u);
  assert.doesNotMatch(page, /"@type":"Event"/u); assert.match(page, /지금 알려진 행사가 없습니다/u);
  assert.doesNotMatch(files.get('/seoul-events/map.json'), /yearly/u);
  assert.deepEqual(searchFaults(files, origin).filter(line => /dongjak|gwanak/u.test(line) && !/description|title/u.test(line)), []);
});
