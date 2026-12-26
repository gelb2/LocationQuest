import assert from 'node:assert/strict';
import test from 'node:test';
import { follow } from './changes.mjs';
import { readSource } from './collect.mjs';
import { gather } from './gather.mjs';
import { build } from './pages.mjs';
import { searchFaults } from './search.mjs';
import { bookingTitle, bookingsOf } from './seoul-open.mjs';

const source = { id: 'x', list: 'https://example.org/list', link: 'no=(\\d+)', kind: 'exhibition' };
const post = (no, title) => `<li><a href="v?no=${no}">${title}</a></li>`;
const detail = (title, period) => ({ text: '<p>누리집 차림표</p>'.repeat(60) + `<p>${title}</p><p>기간: ${period}</p><p>장소: 1전시실</p>` });
/** 목록과 상세를 손으로 바꿔 가며 하루씩 돌린다. */
function site() {
  const pages = {}, asked = [];
  return { asked, set: (list, details = {}) => { pages[source.list] = { text: `<ul>${list.join('')}</ul>` }; for (const [no, page] of Object.entries(details)) pages['https://example.org/v?no=' + no] = page; },
    read: (before, day, more) => { asked.length = 0; return readSource({ ...source, ...more }, async address => { asked.push(address); return pages[address] ?? { failed: 'HTTP 404' }; }, before, day); } };
}
const winter = '겨울 정원 사진 전시', spring = '봄날의 기록 전시';

test('목록 뒤쪽으로 밀린 행사는 글이 남아 있으면 끝나는 날까지 싣는다', async () => {
  const web = site();
  web.set([post(1, winter)], { 1: detail(winter, '2026.12.20 ~ 2027.01.10') });
  const first = await web.read({}, '2026-12-26');
  web.set([post(2, spring)], { 2: detail(spring, '2027.03.01 ~ 2027.03.31') });
  const pushed = await web.read(first, '2026-12-27');
  assert.equal(pushed.rows[1]?.end, '2027-01-10');
  assert.equal(pushed.rows[2].start, '2027-03-01');
  assert.equal((await web.read(pushed, '2027-01-11')).rows[1], undefined, '끝난 행사는 다시 읽지 않고 뺀다');
  assert.equal(web.asked.some(address => address.endsWith('no=1')), false);
});

test('글이 지워졌거나 다른 글이 나오면 그날 뺀다', async () => {
  for (const [gone, kept] of [[{ failed: 'HTTP 404' }, false], [{ text: '<p>없는 글입니다</p>' }, false], [{ failed: '응답 없음' }, true]]) {
    const web = site();
    web.set([post(1, winter)], { 1: detail(winter, '2026.12.20 ~ 2027.01.10') });
    const first = await web.read({}, '2026-12-26');
    web.set([post(2, spring)], { 1: gone, 2: detail(spring, '2027.03.01 ~ 2027.03.31') });
    const next = await web.read(first, '2026-12-27');
    assert.equal(Boolean(next.rows[1]), kept, JSON.stringify(gone));
    if (!kept) assert.equal(next.dropped['원천에서 사라짐'], 1);
  }
});

test('해가 바뀌어 목록이 비어도 아직 열리는 행사는 남는다', async () => {
  const web = site();
  web.set([post(1, winter)], { 1: detail(winter, '2026.12.20 ~ 2027.01.10') });
  const first = await web.read({}, '2026-12-31');
  web.set([]);
  assert.equal((await web.read(first, '2027-01-01', { empty: true })).rows[1]?.end, '2027-01-10');
});

test('취소 글이 따로 올라오면 원래 글이 그대로여도 취소로 적고, 다시 연다는 글은 살린다', async () => {
  const web = site();
  web.set([post(1, winter)], { 1: detail(winter, '2027.01.05 ~ 2027.01.10') });
  const first = await web.read({}, '2026-12-26');
  web.set([post(2, winter + ' 취소 안내'), post(1, winter)]);
  const called = await web.read(first, '2026-12-27');
  assert.deepEqual([called.rows[1].off, called.rows[1].start], ['cancelled', '2027-01-05']);
  web.set([post(1, winter)]);
  assert.equal((await web.read(called, '2026-12-28')).rows[1].off, 'cancelled', '취소 글이 밀려나도 취소다');
  web.set([post(3, winter), post(2, winter + ' 연기 안내'), post(1, winter)], { 3: detail(winter, '2027.02.05 ~ 2027.02.10') });
  const again = await web.read(first, '2026-12-28');
  assert.deepEqual([again.rows[1].off, again.rows[3].off, again.rows[3].start], ['postponed', undefined, '2027-02-05']);
  web.set([post(1, `[취소] ${winter}`)]);
  const marked = await web.read(first, '2026-12-28');
  assert.equal(marked.rows[1].off, 'cancelled');
  web.set([post(1, winter)]);
  assert.equal((await web.read(marked, '2026-12-29')).rows[1].off, undefined, '제목에서 취소를 떼면 다시 싣는다');
});

test('상세에만 적힌 날짜가 바뀌면 이레 안에 읽는다', async () => {
  const web = site();
  web.set([post(1, winter)], { 1: detail(winter, '2027.01.05 ~ 2027.01.10') });
  const first = await web.read({}, '2026-12-20');
  web.set([post(1, winter)], { 1: detail(winter, '2027.01.12 ~ 2027.01.17') });
  const soon = await web.read(first, '2026-12-22');
  assert.deepEqual([soon.rows[1].start, web.asked.length], ['2027-01-05', 1], '날마다 다시 읽지는 않는다');
  assert.equal((await web.read(soon, '2026-12-27')).rows[1].start, '2027-01-12');
});

test('바뀐 날짜는 이레 동안 앞의 날짜와 함께 보인다', () => {
  const event = { id: 'a', start: '2027-01-05', end: '2027-01-10' }, later = { ...event, start: '2027-01-12', end: '2027-01-17' };
  const first = follow([event], {}, '2026-12-20');
  assert.equal(first.events[0].before, undefined);
  const moved = follow([later], first.past, '2026-12-21');
  assert.deepEqual(moved.events[0].before, { start: '2027-01-05', end: '2027-01-10' });
  assert.ok(follow([later], moved.past, '2026-12-27').events[0].before);
  assert.equal(follow([later], moved.past, '2026-12-28').events[0].before, undefined);
  assert.equal(follow([event], moved.past, '2026-12-22').events[0].before, undefined, '되돌아온 날짜');
  assert.equal(follow([{ ...later, rolling: true }], first.past, '2026-12-21').events[0].before, undefined, '다달이 늘어나는 예약');
  assert.deepEqual(Object.keys(follow([], moved.past, '2027-01-18').past), [], '끝난 행사는 잊는다');
});

const ms = day => Date.parse(day + 'T00:00:00+09:00');
const seoul = more => ({ guname: '마포구', title: '한강 불빛 음악회', strtdate: ms('2027-01-21'), end_date: ms('2027-01-22'), place: '노을공원', codename: '클래식', is_free: '무료', org_link: 'https://example.org/1', hmpg_addr: 'cultcode=9', ...more });
test('취소되거나 미뤄진 행사는 따로 두고, 다른 자료에 남은 같은 행사도 뺀다', () => {
  const one = gather({}, [seoul({ title: '[취소] 한강 불빛 음악회' }), seoul({ hmpg_addr: 'cultcode=10' })], '2026-12-26');
  assert.deepEqual([one.events.length, one.off.map(({ title, off }) => [title, off])], [0, [['한강 불빛 음악회', 'cancelled']]]);
  const state = { sources: { 'mapo-fac': { rows: { 5: { title: '한강 불빛 음악회', kind: 'performance', start: '2027-01-21', end: '2027-01-22', off: 'postponed' } } } } };
  const two = gather(state, [seoul(), seoul({ title: '겨울 연기력 공연', hmpg_addr: 'cultcode=11' })], '2026-12-26');
  assert.deepEqual([two.events.map(({ title }) => title), two.off.length], [['겨울 연기력 공연'], 1]);
});

test('취소와 바뀐 날짜를 화면에 적고 지도와 건수에서는 뺀다', () => {
  const event = { id: 'a', district: 'mapo', title: '한강 불빛 음악회', kind: 'performance', place: '노을공원', at: [37.57, 126.88], start: '2027-01-21', end: '2027-01-22', address: 'https://example.org/1' };
  const files = build({ events: [{ ...event, before: { start: '2027-01-14', end: '2027-01-15' } }], off: [{ ...event, id: 'b', off: 'cancelled' }, { ...event, id: 'c', off: 'postponed' }], places: [], memory: {}, day: '2026-12-26', received: '2026-12-26', origin: 'https://example.test' });
  const [ko, en] = ['ko', 'en'].map(tongue => files.get(`/${tongue}/seoul/mapo.html`));
  assert.match(ko, /날짜가 바뀌었습니다\. 원래 2027년 1월 14일 – 15일/u);
  assert.match(ko, /<ul id="off">.*취소되었습니다\..*미뤄졌습니다\. 새 날짜는 아직 발표되지 않았습니다\./su);
  assert.match(en, /EventCancelled.*EventPostponed/su); assert.match(en, /"eventStatus":"https:\/\/schema\.org\/EventRescheduled","previousStartDate":"2027-01-14"/u);
  assert.match(ko, /곧 열리는 행사 1건/u);
  assert.deepEqual(JSON.parse(files.get('/seoul-events/map.json')).events.map(({ id }) => id), ['a']);
  assert.deepEqual(searchFaults(files, 'https://example.test').filter(fault => /mapo/u.test(fault)), []);
});

const booking = more => ({ svcid: 'S1', areanm: '종로구', svcnm: '딜쿠샤 전시해설 사전예약 (12월)', placenm: '딜쿠샤', usetgtinfo: ' 제한없음', svcstatnm: '접수중', svcopnbgndt: ms('2026-12-01'), svcopnenddt: ms('2026-12-31'), v_min: '10:00', v_max: '17:00', payatnm: '무료', svcurl: 'https://yeyak.seoul.go.kr/1', x: '126.96', y: '37.57', ...more });
test('공공서비스예약에서 관광객이 볼 해설과 투어만 고른다', () => {
  const take = more => bookingsOf([booking(more)], '2026-12-27').length;
  for (const svcnm of ['서울월드컵경기장 스타디움 투어 예약안내', '12월 전통공예체험 : 나만의 자개 소품 만들기', '「탑골공원 및 원각사지 십층석탑」공개관람', '북촌전통공예체험관 프로그램']) assert.equal(take({ svcnm }), 1, svcnm);
  for (const svcnm of ['구로 반려식물 클리닉 (26년 12월)', '마포구 심폐소생술 교육', '[단체예약]2027년 어린이체험실 관람 단체 예약', '1월 백련산숲속치유센터 [백련활력]', '전시연계 어린이(가족) 대상 자율감상 프로그램 해설 12월 모집', '서울역사박물관(본관) 단체관람', '2027 Filming(Day time)-Jamwon']) assert.equal(take({ svcnm }), 0, svcnm);
  assert.equal(take({ usetgtinfo: ' 가족(초등학생 동반)' }), 0); assert.equal(take({ usetgtinfo: '제한없음(내국인 가능)' }), 0);
  assert.equal(take({ svcstatnm: '예약마감' }), 0); assert.equal(take({ areanm: '과천시' }), 0); assert.equal(take({ placenm: '거점 7호 우리동네키움센터' }), 0);
});

test('다달이 올라오는 같은 해설은 하나로 묶고, 코스가 다른 해설은 따로 둔다', () => {
  const rows = [booking({ svcid: 'S2', svcnm: '딜쿠샤 전시해설 사전예약 (1월)', svcopnbgndt: ms('2027-01-02'), svcopnenddt: ms('2027-01-31') }), booking()];
  const [one, ...rest] = bookingsOf(rows, '2026-12-27');
  assert.deepEqual([rest.length, one.id, one.title, one.start, one.end, one.hours, one.free], [0, 'yeyak-S1', '딜쿠샤 전시해설', '2026-12-01', '2027-01-31', '10:00~17:00', true]);
  assert.equal(bookingTitle('[1월/서울식물원 기획전]《다정한 균형》전시해설 프로그램'), '《다정한 균형》전시해설 프로그램');
  assert.equal(bookingTitle('[12월] [상설 전시관람] [RAIM] [서울로봇인공지능과학관]'), '서울로봇인공지능과학관 상설 전시관람');
  assert.equal(bookingTitle('길동생태공원 입장예약(2026년)'), '길동생태공원 입장예약');
  assert.equal(bookingsOf([booking({ svcnm: '[공평도시유적전시관] 전시 해설 운영', placenm: '공평도시유적전시관' })], '2026-12-27')[0].title, '공평도시유적전시관 전시 해설');
  const walks = ['겸재정선미술관코스', '허준박물관코스'].map((course, at) => booking({ svcid: 'W' + at, areanm: '강서구', svcnm: `문화관광해설 강서뚜벅이여행(${course})`, placenm: course.slice(0, -2) }));
  assert.equal(gather({}, [], '2026-12-27', { bookings: walks }).events.length, 2);
});
