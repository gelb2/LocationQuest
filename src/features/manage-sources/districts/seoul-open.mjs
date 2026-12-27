// 정본: [서울 전체 행사와 장소](../../../../SOURCE-PIPELINE-CANON.md#서울-전체-행사와-장소)
// 서울 열린데이터광장의 표를 화면의 'JSON 내려받기' 단추와 같은 요청으로 받아 우리 칸으로 옮긴다. CSV는 CP949라 일본어가 깨진다.
import { calledOff, factsOf, kindOf, titleOf } from './facts.mjs';
import { onlyHours } from './opening.mjs';
import config from './sources.json' with { type: 'json' };

const agent = 'Mozilla/5.0 (compatible; seoul-events-reader/1.0)', year = 86_400_000 * 366;
const districts = new Map(config.districts.map(({ id, ko }) => [ko, id]));

/** 표 하나. 받은 것이 표가 아니거나 행이 `least`보다 적으면 오류다. */
export async function sheet(id, least) {
  const body = new URLSearchParams({ srvType: 'S', infId: id, serviceKind: '1', pageNo: '1', gridTotalCnt: '', ssUserId: 'SAMPLE_VIEW', strWhere: '', strOrderby: '' });
  const answer = await fetch('https://datafile.seoul.go.kr/bigfile/iot/sheet/json/download.do', { method: 'POST', body, headers: { 'user-agent': agent }, signal: AbortSignal.timeout(120_000) });
  if (!answer.ok) throw new Error(`${id} HTTP ${answer.status}`);
  const { DATA } = JSON.parse((await answer.text()).replace(/^\uFEFF/u, ''));
  if (!Array.isArray(DATA) || DATA.length < least) throw new Error(`${id} 행 ${DATA?.length ?? 0}개, 적어도 ${least}개여야 한다`);
  return DATA;
}

const number = said => /^\s*-?\d+(?:\.\d+)?/u.test(said ?? '') ? Number(/-?\d+(?:\.\d+)?/u.exec(said)[0]) : undefined;
/** 서울 안의 좌표만 쓴다. */
export function spotOf(latitude, longitude) {
  const at = [number(latitude), number(longitude)];
  return at[0] > 37.41 && at[0] < 37.72 && at[1] > 126.76 && at[1] < 127.19 ? at.map(value => Number(value.toFixed(6))) : undefined;
}
const seoulDay = ms => new Date(ms + 9 * 3_600_000).toISOString().slice(0, 10);
const kinds = { '전시/미술': 'exhibition', '교육/체험': 'event', '기타': 'event', '영화': 'performance' };

/** 문화행사 정보(OA-15486) 한 행. 방문객이 갈 수 없거나 기간이 이상한 행은 이유를 돌려준다. */
export function eventOf(row) {
  const district = districts.get(row.guname?.trim()), off = calledOff(row.title ?? '') ? /취소/u.test(row.title) ? 'cancelled' : 'postponed' : undefined;
  const title = titleOf(off ? row.title.replace(/[[(<【]?\s*(?:행사|공연|전시|축제)?\s*(?:취소|연기)(?:됨|되었습니다|합니다)?\s*(?:안내|공지|알림)?\s*[\])>】]?/gu, ' ') : row.title ?? '');
  if (!district) return { reason: '서울 자치구가 아님' };
  if (!title || !row.strtdate || !row.end_date) return { reason: '날짜 없음' };
  if (row.end_date < row.strtdate) return { reason: '끝나는 날이 앞섬' };
  if (row.end_date - row.strtdate > 3 * year) return { reason: '기간이 세 해보다 김' };
  // 서울시 분류는 스케이트장도 축제로 묶는다.
  const kind = row.codename?.startsWith('축제') ? (/스케이트장|눈썰매장|물놀이장/u.test(row.title) ? 'event' : 'festival') : kinds[row.codename] ?? 'performance';
  if (!kindOf(title, kind)) return { reason: '방문객이 갈 행사가 아님' };
  const said = factsOf(`시간: ${row.pro_time ?? ''}`), fee = row.use_fee?.replace(/\s+/gu, ' ').trim();
  const external = /cultcode=(\d+)/u.exec(row.hmpg_addr)?.[1] ?? /products\/(\d+)/u.exec(row.org_link)?.[1] ?? title;
  return {
    id: 'seoul-' + external, refs: [{ source: 'OA-15486', external }], district, title, kind,
    start: seoulDay(row.strtdate), end: seoulDay(row.end_date), place: row.place?.replace(/\s+/gu, ' ').trim() || undefined, at: spotOf(row.lat, row.lot),
    fee: fee && fee.length <= 80 ? fee : undefined, free: row.is_free === '무료' ? true : row.is_free === '유료' ? false : undefined, hours: said.hours,
    address: /^https?:/u.test(row.org_link) ? row.org_link : row.hmpg_addr, by: '서울특별시 문화행사 정보', ...(off && { off }),
  };
}

// 정본: [공공서비스예약](../../../../SOURCE-PIPELINE-CANON.md#공공서비스예약). 관광객이 혼자 예약해 볼 수 있는 해설, 관람, 투어, 공연, 전통공예만 고른다.
const wanted = /해설(?!사)|도슨트|투어|공개관람|전시관람|야간개장|입장예약|전통공예|콘서트|음악회|연주회|공연|축제/u;
const lessons = /모집|단체\s*(?:관람|예약|용)|\(단체|유아|어린이|초등|키즈|학교|학급|교육|교실|수강|강좌|클리닉|워크숍|워크샵|돌봄|치유|기관|전시\s*연계\s*프로그램|자율감상/u;
const month = /[[(【〔]?\s*(?:(?:20)?\d\d\s*[년.]\s*)?\d{1,2}월(?:\s*[~∼]\s*(?:(?:20)?\d\d\s*[년.]\s*)?\d{1,2}월)?(?:\s*(?:주말|평일))?\s*[\])】〕]?/gu;
/** 다달이 새로 올라오는 같은 해설을 묶는 이름. 달과 해, 예약 말을 뗀다. */
export function bookingTitle(said) {
  const bare = said.replace(/\[([^\]]*)\]/gu, (all, inside) => `[${inside.split('/').filter(part => !/^\s*\d{1,2}월\s*$/u.test(part)).join('/')}]`).replace(month, ' ').replace(/\[\s*\]|\(\s*\)|★[^★]*★/gu, ' ');
  const open = bare.replace(/\[[^\]]*\]/gu, ' ').replace(/^\s*\((?:평일|주말|[월화수목금토일,]+)\)/u, ' ').trim();
  const name = open.length > 3 ? open : [...bare.matchAll(/\[([^\]]*)\]/gu)].map(([, inside]) => inside.trim()).filter(inside => /[가-힣]/u.test(inside)).reverse().join(' ');
  return name.replace(/(?:^|\s)20\d\d년?(?=\s|$)|\(20\d\d년?\)/gu, ' ').replace(/\s*(?<!입장)(?:사전\s*예약|예약\s*안내|예약|운영\s*안내|운영)\s*(?=$|\()/gu, ' ').replace(/\([A-Za-z][A-Za-z ,&'-]{11,}\)|\s*\/\s*문화체험\s*$/gu, ' ').replace(/\(\s*\)/gu, ' ').replace(/\s+/gu, ' ').trim();
}

/** 공공서비스예약(OA-2269)의 행을 행사로 바꾼다. 같은 자리의 같은 이름은 하나로 묶고 먼저 열리는 것의 주소를 단다. */
export function bookingsOf(rows, day, drop = () => {}) {
  const found = new Map();
  for (const row of rows) {
    if (!row.svcopnenddt || seoulDay(row.svcopnenddt) < day) continue;
    const district = districts.get(row.areanm?.trim()), who = row.usetgtinfo ?? '', said = row.svcnm ?? '';
    if (!district) { drop('예약: 서울 자치구가 아님'); continue; }
    if (!wanted.test(said) || lessons.test(said) || /키움센터|키즈카페|도서관/u.test(row.placenm ?? '')) { drop('예약: 관광객이 볼 것이 아님'); continue; }
    if (!/제한없음|성인/u.test(who) || /내국인/u.test(who)) { drop('예약: 이용 대상이 정해짐'); continue; }
    if (!/접수중|안내중/u.test(row.svcstatnm ?? '')) { drop('예약: 마감됨'); continue; }
    const place = row.placenm?.split('>').at(-1).replace(/\s+/gu, ' ').trim() || undefined, name = bookingTitle(said);
    const title = place && /^(?:전시\s*)?(?:해설|관람)$/u.test(name) ? `${place} ${name}` : name, key = [district, title, place].join('/');
    const span = [row.v_min, row.v_max].every(time => /^(?:[01]\d|2[0-3]):[0-5][05]$/u.test(time ?? '')) && row.v_min < row.v_max ? `${row.v_min}~${row.v_max}` : undefined;
    const event = { id: 'yeyak-' + row.svcid, district, title, kind: /콘서트|음악회|연주회|공연/u.test(title) ? 'performance' : /축제/u.test(title) ? 'festival' : 'event', start: seoulDay(row.svcopnbgndt), end: seoulDay(row.svcopnenddt), place, at: spotOf(row.y, row.x),
      free: row.payatnm === '무료' ? true : row.payatnm?.startsWith('유료') ? false : undefined, hours: span, address: row.svcurl, by: '서울특별시 공공서비스예약', rolling: true, refs: [{ source: 'OA-2269', external: String(row.svcid) }] };
    const twin = found.get(key);
    if (!twin) { found.set(key, event); continue; }
    drop('예약: 같은 해설의 다른 달');
    const [first, next] = twin.start <= event.start ? [twin, event] : [event, twin];
    found.set(key, { ...first, end: first.end > next.end ? first.end : next.end, refs: [...first.refs, ...next.refs] });
  }
  return [...found.values()];
}

const bare = text => (text ?? '').replace(/[\s()（）[\]·,.\-_'’"“”<>〈〉《》]/gu, '');
/** 장소 이름으로 좌표를 찾는 사전. 같은 구에서 같은 이름의 좌표가 150m 안에 모인 것만 쓴다. */
export function venues(rows) {
  const seen = new Map();
  for (const row of rows) {
    const at = spotOf(row.lat, row.lot), name = bare(row.place), district = districts.get(row.guname?.trim());
    if (at && district && name.length > 2) seen.set(district + '/' + name, [...seen.get(district + '/' + name) ?? [], at]);
  }
  const known = new Map();
  for (const [name, spots] of seen) {
    const [lat, lon] = spots[0];
    if (spots.every(([a, b]) => Math.hypot((a - lat) * 111_000, (b - lon) * 88_000) < 150)) known.set(name, spots[0]);
  }
  return (district, place) => {
    const name = bare(place);
    if (name.length < 3) return undefined;
    if (known.has(district + '/' + name)) return known.get(district + '/' + name);
    let best;
    for (const [key, at] of known) {
      const other = key.slice(district.length + 1);
      if (key.startsWith(district + '/') && other.length >= 4 && (name.startsWith(other) || other.startsWith(name) && name.length >= 4) && other.length > (best?.[0] ?? 0)) best = [other.length, at];
    }
    return best?.[1];
  };
}

const tongues = { ko: 'ko', en: 'en', ja: 'ja' }, sources = { sight: 'OA-21050', nature: 'OA-21051', culture: 'OA-21052' };
/** 관광 자료(OA-21050·21051·21052)를 장소마다 모은다. 세 언어가 모두 있고 자치구를 아는 곳만 쓴다. */
export function placesOf(sheets) {
  const places = new Map();
  for (const [kind, rows] of Object.entries(sheets)) for (const row of rows) {
    const id = /visitseoul\.net\/[a-z-]+\/.*\/(?:KO|EN|JP)[PN](\w+)(?:\?|$)/u.exec(row.post_url ?? '')?.[1], tongue = tongues[row.lang_code_id];
    if (!id || !tongue) continue;
    const place = places.get(kind + id) ?? { id: `${kind}-${id}`, kind, by: sources[kind], name: {}, hours: {}, closed: {}, way: {}, address: {}, street: {}, lot: undefined };
    const put = (key, value) => { const said = value?.replace(/\s+/gu, ' ').replace(/^[\s*]+/u, '').trim(); if (said) place[key][tongue] = said; };
    put('name', row.post_sj); put('hours', onlyHours(row.cmmn_use_time?.replace(/\s+/gu, ' '))); put('closed', row.cmmn_rstde); put('way', row.subway_info);
    put('street', (row.new_address || row.address || '').replace(/^\s*\d{3}-?\d{2,3}\s+/u, '')); put('address', row.post_url.replace(/\?.*$/su, ''));
    if (tongue === 'ko') place.lot = row.address?.replace(/\s+/gu, ' ').trim() || undefined;
    places.set(kind + id, place);
  }
  const found = [];
  for (const place of places.values()) {
    const district = districts.get(/(?:^|\s)(\S+구)(?=\s|$)/u.exec(place.street.ko ?? '')?.[1]);
    if (district && place.name.ko && place.name.en && place.name.ja) found.push({ ...place, name: { ...place.name, de: place.name.en }, kind: /보관[소함]|스토리지|러기지/u.test(place.name.ko) ? 'luggage' : place.kind, district });
  }
  return found;
}
