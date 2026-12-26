// 정본: [서울 전체 행사와 장소](../../../../SOURCE-PIPELINE-CANON.md#서울-전체-행사와-장소)
// 서울 열린데이터광장의 표를 화면의 'JSON 내려받기' 단추와 같은 요청으로 받아 우리 칸으로 옮긴다. CSV는 CP949라 일본어가 깨진다.
import { factsOf, kindOf, titleOf } from './facts.mjs';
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
  const district = districts.get(row.guname?.trim()), title = titleOf(row.title ?? '');
  if (!district) return { reason: '서울 자치구가 아님' };
  if (!title || !row.strtdate || !row.end_date) return { reason: '날짜 없음' };
  if (row.end_date < row.strtdate) return { reason: '끝나는 날이 앞섬' };
  if (row.end_date - row.strtdate > 3 * year) return { reason: '기간이 세 해보다 김' };
  // 서울시 분류는 스케이트장도 축제로 묶는다.
  const kind = row.codename?.startsWith('축제') ? (/스케이트장|눈썰매장|물놀이장/u.test(row.title) ? 'event' : 'festival') : kinds[row.codename] ?? 'performance';
  if (!kindOf(title, kind)) return { reason: '방문객이 갈 행사가 아님' };
  const said = factsOf(`시간: ${row.pro_time ?? ''}`), fee = row.use_fee?.replace(/\s+/gu, ' ').trim();
  return {
    id: 'seoul-' + (/cultcode=(\d+)/u.exec(row.hmpg_addr)?.[1] ?? /products\/(\d+)/u.exec(row.org_link)?.[1] ?? title), district, title, kind,
    start: seoulDay(row.strtdate), end: seoulDay(row.end_date), place: row.place?.replace(/\s+/gu, ' ').trim() || undefined, at: spotOf(row.lat, row.lot),
    fee: fee && fee.length <= 80 ? fee : undefined, free: row.is_free === '무료' ? true : row.is_free === '유료' ? false : undefined, hours: said.hours,
    address: /^https?:/u.test(row.org_link) ? row.org_link : row.hmpg_addr, by: '서울특별시 문화행사 정보',
  };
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

const tongues = { ko: 'ko', en: 'en', ja: 'ja' };
/** 관광 자료(OA-21050·21051·21052)를 장소마다 모은다. 세 언어가 모두 있고 자치구를 아는 곳만 쓴다. */
export function placesOf(sheets) {
  const places = new Map();
  for (const [kind, rows] of Object.entries(sheets)) for (const row of rows) {
    const id = /visitseoul\.net\/[a-z-]+\/.*\/(?:KO|EN|JP)[PN](\w+)(?:\?|$)/u.exec(row.post_url ?? '')?.[1], tongue = tongues[row.lang_code_id];
    if (!id || !tongue) continue;
    const place = places.get(kind + id) ?? { id: `${kind}-${id}`, kind, name: {}, hours: {}, closed: {}, way: {}, address: {}, street: {} };
    const put = (key, value) => { const said = value?.replace(/\s+/gu, ' ').replace(/^[\s*]+/u, '').trim(); if (said) place[key][tongue] = said; };
    put('name', row.post_sj); put('hours', row.cmmn_use_time); put('closed', row.cmmn_rstde); put('way', row.subway_info);
    put('street', (row.new_address || row.address || '').replace(/^\s*\d{3}-?\d{2,3}\s+/u, '')); put('address', row.post_url.replace(/\?.*$/su, ''));
    places.set(kind + id, place);
  }
  const found = [];
  for (const place of places.values()) {
    const district = districts.get(/(?:^|\s)(\S+구)(?=\s|$)/u.exec(place.street.ko ?? '')?.[1]);
    if (district && place.name.ko && place.name.en && place.name.ja) found.push({ ...place, kind: /보관[소함]|스토리지|러기지/u.test(place.name.ko) ? 'luggage' : place.kind, district });
  }
  return found;
}
