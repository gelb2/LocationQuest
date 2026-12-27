// 정본: [서울 전체 행사와 장소](../../../../SOURCE-PIPELINE-CANON.md#서울-전체-행사와-장소)
import { calledOff, factsOf, freeOf, kindOf, periodOf, titleOf } from './facts.mjs';
import { plain, visible } from './page.mjs';
import { spotOf } from './seoul-open.mjs';
import config from './sources.json' with { type: 'json' };

const home = 'https://hangang.seoul.go.kr/www/', by = '서울특별시 미래한강본부';
const parks = {
  광나루: 'gangdong', 잠실: 'songpa', 뚝섬: 'gwangjin', 잠원: 'gangnam', 반포: 'seocho', 이촌: 'yongsan',
  여의도: 'yeongdeungpo', 양화: 'yeongdeungpo', 난지: 'mapo', 망원: 'mapo', 강서: 'gangseo',
};
/** 눈썰매장은 수영장 터에 연다. 안내 글에 좌표가 없어 OpenStreetMap의 수영장 자리를 쓴다. */
const pools = { 뚝섬: [37.52962, 127.067365], 여의도: [37.53347, 126.920092] };
const districtOf = place => config.districts.find(gu => place.includes(gu.ko))?.id;
const namesOf = place => [...new Set(place.replace(/한강플플|자벌레/gu, '뚝섬').replace(/서울함\s*공원/gu, '망원')
  .replace(/(?:잠실|양화|반포|이촌|망원)\s*대교/gu, '').match(/광나루|잠실|뚝섬|잠원|반포|이촌|여의도|양화|난지|망원|강서/gu) ?? [])];
const line = text => plain(text).replace(/\s+/gu, ' ');
const fields = html => Object.fromEntries([...html.matchAll(/<dt\b[^>]*>(.*?)<\/dt>\s*<dd\b[^>]*>(.*?)<\/dd>/gsu)]
  .map(([, label, value]) => [line(label).replace(/\s/gu, ''), line(value)]));
const known = values => Object.fromEntries(Object.entries(values).filter(([, value]) => value != null && value !== ''));
const charge = value => value?.length <= 80 && freeOf(value) !== undefined ? value : undefined;
const change = text => calledOff(text) ? (/취소/u.test(text) ? 'cancelled' : 'postponed') : undefined;

async function get(page, path) {
  const { text, failed } = await page(home + path);
  if (failed) throw new Error(path + ' ' + failed);
  return visible(text);
}

// 안내 그림에도 같은 글번호가 있다. 행사 이름이 붙은 링크와 그 글의 기간·시간·장소만 읽는다.
function card(html) {
  const link = /<a\b([^>]*\bclass="event-tit"[^>]*)>(.*?)<\/a>/su.exec(html);
  const id = /goDetail\('(\d+)'\)/u.exec(link?.[1])?.[1];
  const title = link && line(link[2]);
  const status = /<li class="status[^"]*">([^<]+)<\/li>/u.exec(html)?.[1];
  const data = fields(html);
  if (!id || !title || !data.기간 || !data.장소) throw new Error('한강 행사 목록에서 글번호·이름·기간·장소를 확인하지 못함');
  const pin = /<a\b[^>]*\bdata-lat="[^"]*"[^>]*>/u.exec(html)?.[0];
  const at = spotOf(/data-lat="([\d.]+)"/u.exec(pin)?.[1], /data-lot="([\d.]+)"/u.exec(pin)?.[1]);
  return known({ id, title, period: data.기간, time: data.시간, place: data.장소, at, off: change(title) ?? change(status ?? '') });
}

/** 진행 중이거나 앞으로 열릴 행사의 목록. */
export const list = home + 'eventMng/list.do?mid=538&opt14=Y%2CB&pageNo=1';
async function listings(page) {
  const seen = new Map();
  let total;
  for (let number = 1; ; number++) {
    const html = await get(page, 'eventMng/list.do?mid=538&opt14=Y%2CB&pageNo=' + number);
    const count = /총\s*<span>\s*([\d,]+)\s*<\/span>\s*개의 결과/u.exec(html);
    if (!count) throw new Error('한강 행사 검색 건수를 확인하지 못함');
    const found = Number(count[1].replaceAll(',', ''));
    total ??= found;
    if (found !== total) throw new Error('한강 행사 수집 중 목록 건수가 바뀜');
    const board = html.split('<div class="board-list type-event">')[1];
    if (!board && total) throw new Error('한강 행사 목록의 형식이 바뀜');
    const items = (board ?? '').split(/<li\b[^>]*class="list-item"[^>]*>/u).slice(1);
    for (const item of items) {
      const row = card(item);
      if (seen.has(row.id)) throw new Error('한강 행사 목록에 글번호가 반복됨');
      seen.set(row.id, row);
    }
    if (seen.size === total) return [...seen.values()];
    const last = /pageSubmit\('(\d+)'\)[^>]*class="last-page"/u.exec(html);
    if (!items.length || !last || number >= +last[1] || seen.size > total) throw new Error('한강 행사 목록의 쪽수와 글 수가 다름');
  }
}

const detailPath = id => 'eventMng/detail.do?mid=538&evntSn=' + id;
async function complete(page, item, old) {
  if (old?.detail && ['title', 'period', 'time', 'place'].every(key => old[key] === item[key])) return old.detail;
  const html = await get(page, detailPath(item.id));
  const info = html.split(/<div class="event-info">/u)[1]?.split(/<dt[^>]*>\s*참가방법|상세내용/u)[0];
  if (!info) throw new Error('한강 행사 상세 ' + item.id + '의 형식이 바뀜');
  const data = fields(info);
  return known({ park: data.공원, fee: charge(data.이용요금) });
}

// 날짜 변경 공지의 옛 개장일이 운영표와 일치할 때만 변경일을 적용한다.
function winter(intro) {
  let period = /운영\s*기간\s*[:：]\s*([^\n]+)/u.exec(intro)?.[1]?.replace(/\s+\([^)]{2,}\).*$/u, '');
  const change = /개장일\s*변경\s*[:：]\s*(\d+)월\s*(\d+)일[^\n→]*→\s*(\d+월\s*\d+일(?:\([일월화수목금토]\))?)/u.exec(intro);
  if (period && change) {
    const { start, end } = periodOf(period);
    if (start && +start.slice(5, 7) === +change[1] && +start.slice(8) === +change[2]) {
      const moved = periodOf(start + ' ~ ' + change[3]).end;
      if (!moved || moved > end) throw new Error('한강 눈썰매장 변경일을 확인하지 못함');
      period = moved + ' ~ ' + end;
    }
  }
  const open = /운영\s*장소\s*[:：]\s*([^\n]+)/u.exec(intro)?.[1];
  const hours = /운영\s*시간\s*[:：]\s*([^\n(]+)/u.exec(intro)?.[1];
  const repair = /노면\s*정비\s*시간\s*[:：]\s*([^\n)]*?)\s*슬로프 이용 불가/u.exec(intro)?.[1];
  const range = value => factsOf('시간: ' + (value ?? '')).hours?.split('~') ?? [];
  const [from, until] = range(hours), [stop, resume] = range(repair);
  const time = from < stop && stop < resume && resume < until ? from + '~' + stop + ', ' + resume + '~' + until : hours?.trim();
  const price = /입장료\s*[:：]\s*([^\n(]{1,60})/u.exec(intro)?.[1];
  return { period, open, time, price: charge(price?.trim()) };
}

// 겨울 안내의 머리말에는 이번에 열지 않는 곳도 있다. 운영장소에 적힌 시설과 각 시설의 주소를 맞춘다.
function season(html, snow) {
  const [intro, ...cards] = html.split('<div class="facility-items">');
  if (!cards.length) throw new Error('한강 시설표를 찾지 못함');
  const { period, open, time, price } = snow ? winter(plain(intro)) : {};
  const rows = [];
  for (const part of cards) {
    const info = part.split('<div class="facility-info">')[1]?.split('<div class="info-links">')[0];
    const name = info && /<strong>(.*?)<\/strong>/su.exec(info)?.[1];
    const id = /srchCd=(\d+)/u.exec(part)?.[1];
    if (!id || !name) throw new Error('한강 시설표의 이름 또는 번호를 확인하지 못함');
    const data = fields(info), title = line(name);
    const park = open && namesOf(open).find(park => title.includes(park));
    if (open && !park) continue;
    const dates = period || data.이용기간;
    if (!dates || !/20\d\d\s*[.년/-]\s*\d/u.test(dates)) continue;
    const place = park && /수영장/u.test(open) ? park + '한강공원 수영장' : data.시설주소;
    rows.push(known({ id, title, period: dates, place, at: place === park + '한강공원 수영장' ? pools[park] : undefined, time, district: districtOf(data.시설주소 ?? ''), fee: price ?? charge(data.이용요금) }));
  }
  return rows;
}

const guides = { snow: 'contents/757.do?mid=506', water: 'contents/774.do?mid=505' };

/** 진행 중이거나 앞으로 열릴 행사만 받는다. 상세나 시설 하나가 빠져도 다른 행사의 새 날짜를 반영한다. */
export async function hangangRows(page, before = {}, day) {
  const events = await listings(page), problems = [];
  if (!events.length && before.events?.some(row => !row.off && periodOf(row.period).end >= day)) {
    throw new Error('아직 끝나지 않은 한강 행사가 있는데 목록이 비었음');
  }
  const previous = new Map(before.events?.map(row => [row.id, row]));
  for (const item of events) {
    if (item.off) continue;
    try { item.detail = await complete(page, item, previous.get(item.id)); }
    catch (error) { problems.push(error.message); }
  }
  const result = { checked: day, events, problems };
  for (const [key, path] of Object.entries(guides)) {
    try { result[key] = season(await get(page, path), key === 'snow'); }
    catch (error) { result[key] = before[key] ?? []; problems.push(path + ' ' + error.message); }
  }
  return result;
}

// 축제 이름이 뒤에 붙어도 개별 프로그램은 별개다. 행사 시간에 예약 접수 시각을 넣지 않는다.
function eventOf(row, day, drop, guide) {
  const title = titleOf(row.title.replace(/\s*[-–]\s*(?:20\d\d\s*(?:봄|여름|가을|겨울)\s*한강페스티벌|사전신청)\s*$/u, ''));
  const kind = kindOf(row.off ? title.replace(/취소|연기/gu, '') : title, 'event');
  if (!title || !kind) { drop('방문객이 갈 행사가 아님'); return []; }
  const { start, end, reason } = periodOf(row.period, Number(day.slice(0, 4)));
  if (reason) { drop(reason); return []; }
  if (end < day) return [];
  if (Date.parse(end) - Date.parse(start) > 3 * 366 * 86_400_000) { drop('기간이 세 해보다 김'); return []; }
  const place = row.place ?? '', district = row.district ?? districtOf(place);
  const declared = namesOf(row.detail?.park ?? '');
  const names = declared.length ? declared : namesOf(guide ? title : place);
  if (!district && !names.length) { drop('한강 행사 자치구 미확인'); return []; }
  const { hours } = factsOf('시간: ' + (row.time ?? ''));
  const fee = row.fee ?? row.detail?.fee, free = freeOf(fee);
  const id = 'hangang-' + (guide ? guide + '-' : '') + row.id, address = home + (guides[guide] ?? detailPath(row.id));
  const data = known({ title, kind, start, end, hours, fee, free, address, by, off: row.off, refs: [{ source: 'hangang', external: (guide ? guide + '-' : '') + row.id }] });
  if (names.length <= 1) return [known({ ...data, id, district: district ?? parks[names[0]], place, at: row.at })];
  // 한쪽 공원의 대표 핀을 다른 공원에 복제하지 않는다.
  const first = namesOf(place)[0];
  return names.map(park => known({ ...data, id: id + '-' + park, district: parks[park], park, place: park + '한강공원', at: park === first ? row.at : undefined }));
}

/** 처음 받은 날과 다시 쓰는 날에 똑같이 기간을 확인한다. */
export function hangangOf(rows, day, drop = () => {}) {
  return [...(rows.events ?? []).flatMap(row => eventOf(row, day, drop)),
    ...Object.keys(guides).flatMap(key => (rows[key] ?? []).flatMap(row => eventOf(row, day, drop, key)))];
}
