import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gather } from './gather.mjs';
import { hangangOf, hangangRows } from './hangang.mjs';
import { build } from './pages.mjs';
import { searchFaults } from './search.mjs';

const day = '2026-12-27', market = '2026 로맨틱한강 크리스마스 마켓';
const span = '2026-12-24(목) ~ 2026-12-27(일)', venue = '뚝섬한강공원 한강플플(자벌레) & 청담대교 하부';
const field = (name, value) => '<dl><dt>' + name + '</dt><dd>' + value + '</dd></dl>';
function card(id, title, place = venue, period = span) {
  return '<li class="list-item"><div class="event-poster"><a href="javascript:goDetail(\'' + id + '\')"><img src="poster.jpg"></a></div>'
    + '<div class="event-info"><a href="javascript:goDetail(\'' + id + '\')" class="event-tit"><strong>' + title + '</strong></a>'
    + field('기간', period) + field('시간', '13:00~21:00') + field('참여', '예약 12월 20일 10:00') + field('장소', place)
    + '<div class="event-btns"><a data-lot="127.0654146442" data-lat="37.5300562788"></a></div></div></li>';
}
const board = (total, cards, pages = 1) => '<div class="board-total-count">총<span>' + total + '</span>개의 결과가 검색되었습니다.</div>'
  + '<div class="board-list type-event"><ul>' + cards + '</ul></div>'
  + '<a onclick="pagingUtil.pageSubmit(\'' + pages + '\')" class="last-page">마지막</a>';
const detail = '<div class="event-info">' + field('이용요금', '무료') + '</div><div>상세내용과 연락처</div>';
const facility = (name, address, period, id) => '<div class="facility-items"><div class="facility-info"><strong>' + name + '</strong>'
  + field('시설주소', address) + field('이용요금', '유료') + field('이용기간', period)
  + '<a onclick="goFcltMap(\'www\',\'srchCd=' + id + '\')">자세히보기</a></div></div>';
const pool = facility('양화 물놀이장', '영등포구 양화동', '2026.6.19.(금)~8.30.(일)', 71);
const snow = '<h1>뚝섬·잠원·여의도 눈썰매장</h1><p>개장일 변경: 12월 24일(목) → 12월 31일(목)</p>'
  + '<p>운영기간: 2026년 12월 31일(목) ~ 2027년 2월 14일(일)</p><p>운영시간: 오전 9시 ~ 오후 5시</p>'
  + '<p>운영장소: 뚝섬, 여의도 한강공원 수영장 부지</p><p>입장료: 모든 연령 6,000원</p>'
  + facility('뚝섬 눈썰매장', '광진구 자양동', '운영 예정', 9020) + facility('여의도 눈썰매장', '영등포구 여의도동', '운영 예정', 9969);

const listing = board(1, card(495, market + ' - 2026 겨울 한강페스티벌'));
function visit(pages = [listing], calls = [], sled = snow, water = pool) {
  return async address => {
    const url = new URL(address);
    assert.equal(url.origin, 'https://hangang.seoul.go.kr');
    calls.push(url);
    if (url.pathname.endsWith('/757.do')) return { text: sled };
    if (url.pathname.endsWith('/774.do')) return { text: water };
    if (url.pathname.endsWith('/detail.do')) return { text: detail };
    assert.equal(url.pathname, '/www/eventMng/list.do');
    assert.equal(url.searchParams.get('opt14'), 'Y,B');
    const text = pages[+(url.searchParams.get('pageNo') ?? 1) - 1];
    return text === undefined ? { failed: 'HTTP 503' } : { text };
  };
}
const active = rows => hangangOf(rows, day).filter(event => event.start <= day && !event.off);

test('두 쪽의 글번호와 사실만 남기고 같은 글의 상세와 포스터를 다시 받지 않는다', async () => {
  const pages = [board(2, card(495, market + ' - 2026 겨울 한강페스티벌'), 2),
    board(2, card(492, '서울함공원 겨울 특별전시 - 2026 겨울 한강페스티벌', '서울함공원').replace('37.5300562788', '35.1'), 2)];
  const got = await hangangRows(visit(pages), {}, day);
  const events = active(got);
  assert.equal(events.length, 2);
  const item = events.find(e => e.id === 'hangang-495'), exhibition = events.find(e => e.id === 'hangang-492');
  assert.deepEqual([item.title, item.kind, item.place, item.district, item.start, item.end, item.hours, item.free],
    [market, 'festival', venue, 'gwangjin', '2026-12-24', day, '13:00~21:00', true]);
  assert.deepEqual(item.at, [37.530056, 127.065415]);
  assert.equal(item.address, 'https://hangang.seoul.go.kr/www/eventMng/detail.do?mid=538&evntSn=495');
  assert.equal(item.by, '서울특별시 미래한강본부');
  assert.deepEqual([exhibition.kind, exhibition.district, exhibition.at], ['exhibition', 'mapo', undefined]);
  assert.doesNotMatch(JSON.stringify(got), /상세내용|포스터|poster\.jpg|연락처|예약 12월|<dl>/u);
  const calls = [];
  assert.deepEqual(active(await hangangRows(visit(pages, calls), got, day)), events);
  assert.equal(calls.filter(url => url.pathname.endsWith('/detail.do')).length, 0);
});

test('중간 쪽 실패·반복·틀이 바뀐 응답은 앞 자료를 덮지 않고 끝난 날 다음 날부터 뺀다', async () => {
  const old = await hangangRows(visit(), {}, day);
  const first = board(2, card(495, market), 2);
  await assert.rejects(hangangRows(visit([first]), old, day), /503/u);
  await assert.rejects(hangangRows(visit([first, first]), old, day));
  await assert.rejects(hangangRows(visit(['<html>접근 불가</html>']), old, day));
  assert.equal(active(old).length, 1);
  assert.ok(!hangangOf(old, '2026-12-28').some(row => row.id === 'hangang-495'));
  await assert.rejects(hangangRows(visit([board(0, '')]), old, day), /목록이 비었음/u);
  assert.equal(active(await hangangRows(visit([board(0, '')]), old, '2026-12-28')).length, 0);
});

test('한강페스티벌은 공원별로, 같은 기간에 열리는 개별 프로그램은 따로 남긴다', async () => {
  const cards = card(491, '2026 겨울 한강페스티벌 (Hangang River Festival Winter)', '여의도·반포·뚝섬·망원한강공원 및 한강 수상')
    + card(496, '봄ON한강 - 2026 겨울 한강페스티벌', '여의도한강공원 이벤트 광장')
    + card(499, '한강바람축제  -2026 겨울 한강페스티벌', '여의도한강공원 선착장');
  const extra = active(await hangangRows(visit([board(3, cards)]), {}, day));
  const parent = extra.filter(e => e.title.includes('페스티벌'));
  assert.deepEqual(parent.map(e => e.district).sort(), ['gwangjin', 'mapo', 'seocho', 'yeongdeungpo']);
  assert.equal(parent.filter(e => e.at).length, 1);
  assert.equal(new Set(extra.map(e => e.id)).size, 6);
  const seoul = { title: '[미래한강본부] 2026 한강페스티벌-겨울 [Hangang River Festival-Winter]', guname: '영등포구',
    strtdate: Date.parse('2026-12-24'), end_date: Date.parse(day), hmpg_addr: 'https://culture.seoul.go.kr/?cultcode=123', codename: '축제' };
  const { events, dropped } = gather({}, [seoul], day, { extra });
  assert.equal(dropped['같은 행사'], 1);
  assert.deepEqual(events.filter(e => e.district === 'yeongdeungpo').map(e => e.id).sort(), ['hangang-496', 'hangang-499', 'seoul-123']);
});

test('눈썰매장 두 곳은 변경된 개장일부터, 수영장은 각 시설에 적힌 기간만 싣는다', async () => {
  const result = await hangangRows(visit(), {}, day);
  const sleds = hangangOf(result, day).filter(e => e.title.includes('눈썰매장'));
  assert.deepEqual(sleds.map(e => e.district).sort(), ['gwangjin', 'yeongdeungpo']);
  for (const e of sleds) {
    assert.deepEqual([e.start, e.end, e.fee, e.free, e.hours], ['2026-12-31', '2027-02-14', '모든 연령 6,000원', false, '09:00~17:00']);
    assert.deepEqual(e.at, { gwangjin: [37.52962, 127.067365], yeongdeungpo: [37.53347, 126.920092] }[e.district]);
  }
  assert.equal(hangangOf(result, day).filter(e => e.title.includes('물놀이장')).length, 0);
  const water = hangangOf(result, '2026-08-30').find(e => e.title === '양화 물놀이장');
  assert.deepEqual([water.district, water.start, water.end, water.free], ['yeongdeungpo', '2026-06-19', '2026-08-30', false]);
  assert.deepEqual(hangangOf(result, '2027-02-15'), []);
});

test('행사일과 구를 알 수 없거나 취소·연기·모집한 글은 지도에 싣지 않는다', async () => {
  const cards = card(1, '겨울 그림전').replace('<div class="event-info">', '<div class="event-info"><li class="status off">취소</li>')
    + card(2, '축제 연기') + card(3, '강사 모집') + card(4, '전시', '구 불명') + card(5, '연주회', venue, '2026-12-27(월)');
  const dropped = [], rows = await hangangRows(visit([board(5, cards)]), {}, day);
  const extra = hangangOf(rows, day, why => dropped.push(why));
  assert.deepEqual(extra.filter(e => e.off).map(e => e.off), ['cancelled', 'postponed']);
  assert.equal(dropped.length, 3);
  assert.deepEqual(gather({}, [], day, { extra }).events.map(e => e.title), ['뚝섬 눈썰매장', '여의도 눈썰매장']);
});

test('마켓을 광진구 네 언어 화면과 지도에 한 번씩 싣고 공식 공지를 연결한다', async () => {
  const extra = hangangOf(await hangangRows(visit(), {}, day), day);
  const { events } = gather({}, [], day, { extra });
  const origin = 'https://example.org';
  const place = { id: 'nature-1', district: 'gwangjin', kind: 'nature', name: { ko: '뚝섬', en: 'Ttukseom', ja: 'トゥクソム' },
    hours: {}, closed: {}, way: {}, street: { ko: '서울 광진구 강변북로 2273', en: '2273 Gangbyeonbuk-ro, Gwangjin-gu, Seoul' },
    address: { ko: 'https://example.org/park', en: 'https://example.org/park/en' } };
  const hall = { ...place, id: 'culture-2', kind: 'culture', name: { ko: '자벌레', en: 'Jabeolle', ja: 'チャボルレ' },
    street: { ko: '서울 광진구 강변북로 2202', en: '2202 Gangbyeonbuk-ro, Gwangjin-gu, Seoul' }, address: { en: 'https://example.org/hall' } };
  const files = build({ events, places: [place, hall], memory: {}, day, received: day, origin });
  const pins = JSON.parse(files.get('/seoul-events/map.json')).events, points = pins.filter(({ id }) => !id.includes('-snow-'));
  assert.equal(pins.length, 3);
  assert.equal(points.length, 1);
  assert.equal(points[0].id, 'hangang-495');
  assert.equal(points[0].link, extra[0].address);
  for (const lang of ['ko', 'en', 'ja', 'de']) {
    const html = files.get('/' + lang + '/seoul/gwangjin.html');
    assert.equal(html.split('id="hangang-495"').length, 2);
    assert.ok(html.includes('detail.do?mid=538&amp;evntSn=495'));
    assert.equal(points[0].title[lang], market);
  }
  assert.deepEqual(searchFaults(files, origin), []);
});

test('상세가 바뀌면 다시 읽고, 한 시설표만 못 받으면 그 시설의 지난 자료만 쓴다', async () => {
  const old = await hangangRows(visit(), {}, day);
  const later = board(1, card(495, market, '뚝섬한강공원', '2026-12-31(목) ~ 2027-01-03(일)'));
  const page = visit([later], [], '점검 중');
  const read = address => address.includes('/detail.do') ? { failed: 'HTTP 503' } : page(address);
  const changed = await hangangRows(read, old, day);
  assert.deepEqual(changed.snow, old.snow);
  assert.equal(changed.problems.length, 2);
  const item = hangangOf(changed, day).find(e => e.id === 'hangang-495');
  assert.deepEqual([item.start, item.end, item.place, item.fee], ['2026-12-31', '2027-01-03', '뚝섬한강공원', undefined]);
  const calls = [];
  const fixed = await hangangRows(visit([later], calls), changed, day);
  assert.equal(calls.filter(url => url.pathname.endsWith('/detail.do')).length, 1);
  assert.equal(hangangOf(fixed, day).find(e => e.id === 'hangang-495').free, true);
  assert.deepEqual(fixed.problems, []);
});

test('두 공원이 한 구에 있어도 두 위치를 살리고, 주소가 있으면 공원 이름보다 먼저 쓴다', async () => {
  const cards = card(111, '강변 독서 축제', '여의도·양화한강공원')
    + card(112, '여름 산책', '서울특별시 서초구 잠원한강공원')
    + card(113, '자전거 여행', '강서한강공원 양화대교 방향');
  const extra = active(await hangangRows(visit([board(3, cards)]), {}, day));
  const { events } = gather({}, [], day, { extra });
  assert.deepEqual(events.filter(e => e.district === 'yeongdeungpo').map(e => e.place).sort(), ['양화한강공원', '여의도한강공원']);
  assert.equal(events.find(e => e.id === 'hangang-112').district, 'seocho');
  assert.equal(events.find(e => e.id === 'hangang-113').district, 'gangseo');
});

test('같은 행사 취소가 서울시 문화행사 표에 반영되기 전에도 이미 취소된 행사를 싣지 않는다', async () => {
  const changed = card(495, market).replace('<div class="event-info">', '<div class="event-info"><li class="status off">취소</li>');
  const extra = hangangOf(await hangangRows(visit([board(1, changed)]), {}, day), day);
  const city = { title: market, guname: '광진구', strtdate: Date.parse('2026-12-24'), end_date: Date.parse(day), codename: '축제' };
  assert.ok(!gather({}, [city], day, { extra }).events.some(e => e.title === market));
});

test('안내 첫머리의 변경일이 예전 운영표에 앞서고 노면 정비 시간에는 썰매를 탈 수 없다', async () => {
  const changed = snow.replace('2026년 12월 31일(목)', '2026년 12월 24일(목)')
    .replace('오후 5시', '오후 5시 (노면정비 시간: 오후 12시 ~ 오후 1시에는 슬로프 이용 불가)')
    + facility('잠원 눈썰매장', '서초구 잠원동', '운영 예정', 9999);
  const rows = await hangangRows(visit([listing], [], changed), {}, day);
  const sleds = hangangOf(rows, day).filter(e => e.title.includes('눈썰매장'));
  assert.equal(sleds.length, 2);
  for (const e of sleds) {
    assert.equal(e.start, '2026-12-31');
    assert.equal(e.hours, '09:00~12:00, 13:00~17:00');
    assert.ok(e.place.includes('한강공원 수영장'));
  }
});

test('시즌 공지에서 확정되지 않은 날짜나 요금을 미리 만들지 않는다', async () => {
  const tentative = facility('여의도 수영장', '영등포구 여의도동', '2027년 여름 예정', 90);
  const page = visit([listing], [], facility('뚝섬 눈썰매장', '광진구 자양동', '운영 예정', 9020), tentative);
  const cached = await hangangRows(url => url.includes('/detail.do')
    ? { text: '<div class="event-info">' + field('이용요금', '상세 안내 참조') + '</div>' } : page(url), {}, day);
  const events = hangangOf(cached, day);
  assert.equal(events.length, 1);
  assert.equal(events[0].free, undefined);
  assert.equal(events[0].fee, undefined);
});

test('여러 공원의 축제는 공원마다 남고, 한 공원의 취소는 그 공원만 뺀다', () => {
  const day = '2026-12-27', festival = { title: '한강행사', start: '2026-12-20', end: day, kind: 'festival', district: 'yeongdeungpo' }, wide = { ...festival, id: 'citywide', wide: true };
  const [yeouido, yanghwa, ttukseom] = [['여의도'], ['양화'], ['뚝섬', 'gwangjin']].map(([park, district = 'yeongdeungpo']) => ({ ...festival, id: park, park, district }));
  const seen = (...extra) => gather({}, [], day, { extra }).events, parks = list => list.map(event => event.park).sort();
  const all = seen(wide, yeouido, yanghwa, ttukseom);
  assert.deepEqual([parks(all), all.find(({ park }) => park === '여의도').id], [['뚝섬', '양화', '여의도'], 'citywide']);
  assert.deepEqual(parks(seen(wide, yeouido, { ...yanghwa, off: 'cancelled' }, ttukseom)), ['뚝섬', '여의도']);
  assert.equal(seen(wide, { ...festival, id: 'local', district: 'gwangjin' }).length, 1);
});
