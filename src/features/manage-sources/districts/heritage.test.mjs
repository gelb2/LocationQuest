import assert from 'node:assert/strict';
import test from 'node:test';
import { fakeSite } from './fixture.test.mjs';
import { gather } from './gather.mjs';
import { heritage, heritageOf, readMonth } from './heritage.mjs';
import { showsOf } from './standard.mjs';

const item = more => ({ id: '10', site: '02', title: '간송의 밤', start: '20261030', end: '20261030', place: '간송옛집', link: 'www.example.org', who: '누구나', fee: '무료', city: '서울특별시', gu: '도봉구', when: '10월 30일 / 18:00~19:00', ...more });
const names = { id: 'seqNo', site: 'siteCode', title: 'subTitle', start: 'sDate', end: 'eDate', place: 'subDesc', link: 'subPath', who: 'subDesc_2', fee: 'subDesc_3', city: 'sido', gu: 'gugun', when: 'subDate' };
const month = (...items) => `<?xml version="1.0"?>\n<result>${items.map(one => `<item><contact><![CDATA[010-0000-0000]]></contact>${Object.entries(names).map(([key, name]) => `<${name}><![CDATA[${one[key]}]]></${name}>`).join('')}</item>`).join('')}</result>\n`;

test('국가유산청 목록에서 서울 행만 읽고 연락처는 남기지 않는다. 끊긴 목록은 버린다', async () => {
  const rows = readMonth(month(item(), item({ city: '인천광역시', gu: '중구' }), item({ gu: '서귀포시' })));
  assert.deepEqual(rows, [item()]);
  assert.throws(() => readMonth(month(item()).slice(0, -12)), /끊겼거나/u);
  const asked = [], get = async address => { asked.push(address.split('?')[1]); return { ok: true, text: async () => month(item()) }; };
  assert.equal((await heritage('2026-12-27', { get, sleep: async () => {} })).length, 2);
  assert.deepEqual(asked, ['searchYear=2026&searchMonth=12', 'searchYear=2027&searchMonth=1']);
});

test('날마다 한 행인 행사는 가장 가까운 날부터 이어지는 날까지 묶고, 정해진 사람만 가는 것은 뺀다', () => {
  const dropped = [], days = [['20261016', '20261016'], ['20261017', '20261017'], ['20261018', '20261018'], ['20261023', '20261023']].map(([start, end]) => item({ start, end })), of = (rows, day) => heritageOf(rows, day, why => dropped.push(why)).map(({ start, end }) => [start, end]);
  assert.deepEqual([of(days, '2026-10-01'), of(days, '2026-10-18'), of(days, '2026-10-19'), of(days, '2026-10-24')], [[['2026-10-16', '2026-10-18']], [['2026-10-18', '2026-10-18']], [['2026-10-23', '2026-10-23']], []]);
  assert.deepEqual(of([item({ title: '도시농부학교', who: '지역주민(20명)' }), item({ title: '소년 탐험대', who: '중학생 20명' }), item({ title: '주민해설사 양성', who: '일반인' })], '2026-10-01'), []);
  assert.equal(dropped.length, 3);
  const [night] = heritageOf([item({ id: '5', site: '01', title: '정동 국가유산 야행', gu: '중구', start: '20261023', end: '20261024', who: '', link: '' }), item({ id: '9', site: '01', title: '정동 국가유산 야행', gu: '중구', start: '20261030', end: '20261031', who: '', when: '26.10.30.(금)~31(토). 18~22시' })], '2026-10-01');
  assert.deepEqual([night.start, night.kind, night.hours, night.address], ['2026-10-30', 'festival', '18:00~22:00', 'http://www.example.org/']);
  const [paid] = heritageOf([item({ fee: '유료(재료비 3천원)', link: '해당 없음' })], '2026-10-01');
  assert.deepEqual([paid.free, paid.fee, paid.address], [false, '재료비 3,000원', 'https://www.khs.go.kr/']);
});

const show = more => ({ 행사명: '가을 음악회', 장소: '구민회관', 행사시작일자: '2026-10-10', 행사종료일자: '2026-10-10', 행사시작시각: '19:30', 행사종료시각: '21:00', 요금정보: '무료', 소재지도로명주소: '서울특별시 관악구 관악로 1', 위도: '37.478', 경도: '126.951', ...more });
test('표준데이터의 행사에서 여는 날을 모르는 행과 다른 도시의 행을 빼고, 채워 넣은 시각은 쓰지 않는다', () => {
  const of = rows => showsOf('15013106', rows, '2026-10-01');
  assert.deepEqual(of([show(), show({ 행사종료일자: '2026-12-31' }), show({ 장소: '남원 광한루원' }), show({ 행사종료일자: '2026-09-30', 행사시작일자: '2026-09-30' })]).map(({ title, hours, free, district }) => [title, hours, free, district]), [['가을 음악회', '19:30~21:00', true, 'gwanak']]);
  assert.equal(of([show({ 행사명: '기획전 봄', 행사종료일자: '2027-02-01' })])[0].kind, 'exhibition');
  assert.deepEqual(of(Array.from({ length: 5 }, (_, i) => show({ 행사명: `음악회 ${'가나다라마'[i]}` }))).map(({ hours }) => hours), Array(5).fill(undefined));
});

test('미리 적어 낸 목록의 날짜가 다른 원천과 다르면 다른 원천의 날짜를 쓴다', () => {
  const rows = [{ title: '강남페스티벌', codename: '축제-문화/예술', guname: '강남구', place: '코엑스', strtdate: Date.parse('2026-10-08T00:00+09:00'), end_date: Date.parse('2026-10-10T00:00+09:00'), hmpg_addr: 'https://example.org/1', org_link: '', is_free: '무료' }];
  const early = { id: 'std-1', district: 'gangnam', title: '강남페스티벌', kind: 'festival', start: '2026-10-03', end: '2026-10-05', address: 'https://example.org/2', weak: true };
  const { events, dropped } = gather({}, rows, '2026-10-01', { extra: [early, { ...early, id: 'std-2', title: '도산공원 음악회' }] });
  assert.deepEqual([events.map(({ title, start, weak }) => [title, start, weak]), dropped], [[['도산공원 음악회', '2026-10-03', undefined], ['강남페스티벌', '2026-10-08', undefined]], { '다른 원천의 날짜를 씀': 1 }]);
});

test('겨울에 비는 목록은 비어도 온전하다고 본다', async () => {
  const saved = [], feeds = [{ id: 'heritage', name: '국가유산청', list: 'https://heritage.test/list', empty: true, read: async () => saved.length ? [] : [1, 2, 3], save: async rows => saved.push(rows) }];
  const web = fakeSite([]);
  for (const day of ['2026-11-30', '2026-12-01']) { const { run } = await web.day(day, { feeds }); assert.equal(run.status, 'succeeded'); }
  assert.deepEqual(saved, [[1, 2, 3], []]);
});
