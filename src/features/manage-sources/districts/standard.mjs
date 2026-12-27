// 정본: [박물관과 전통시장, 궁의 여는 시간](../../../../SOURCE-PIPELINE-CANON.md#박물관과-전통시장-궁의-여는-시간)
// 공공데이터포털 전국 표준데이터를 화면의 내려받기 단추와 같은 요청으로 받아, 관광 자료에 없는 박물관과 전통시장을 더한다.
import { createHash } from 'node:crypto';
import { bare } from './addresses.mjs';
import { kindOf, titleOf } from './facts.mjs';
import { closedOf, hoursSaid } from './opening.mjs';
import { spotOf } from './seoul-open.mjs';
import config from './sources.json' with { type: 'json' };

const agent = 'Mozilla/5.0 (compatible; seoul-events-reader/1.0)', site = 'https://www.data.go.kr/download/', perPage = 10_000, twoYears = 731 * 86_400_000;
const districts = new Map(config.districts.map(({ id, ko }) => [ko, id])), nap = ms => new Promise(done => setTimeout(done, ms));

/** 표준데이터의 서울 행. 전화번호 칸은 받자마자 버린다. */
export async function standard(id, least, { get = fetch, sleep = nap } = {}) {
  const ask = async address => {
    const answer = await get(site + address, { headers: { 'user-agent': agent }, signal: AbortSignal.timeout(180_000) });
    if (!answer.ok) throw new Error(`${id} HTTP ${answer.status}`);
    await sleep(1500);
    return answer.json();
  };
  const { tableVO: table, columnList, columList = columnList, totalCount } = await ask(`columList.json?pk=${id}&ext=CSV`), names = new Map(columList.map(({ columCode, columNm }) => [columCode, columNm])), rows = [];
  for (let page = 1; (page - 1) * perPage < Number(totalCount); page++) {
    const answer = await ask('standard.json?' + new URLSearchParams([['publicDataPk', id], ...table.colNmList.map(name => ['colNmList', name]), ['totalCount', totalCount], ['svcTableNm', table.svcTableNm], ['perPage', perPage], ['page', page]]));
    const found = Array.isArray(answer) ? answer : Object.values(answer).find(Array.isArray) ?? [];
    if (!found.length) break;
    for (const row of found) rows.push(Object.fromEntries(Object.entries(row).flatMap(([key, value]) => { const name = names.get(key); return name && !name.includes('전화') && value !== null && value !== '' ? [[name, value]] : []; })));
  }
  const seoul = rows.filter(row => /^서울/u.test(row.소재지도로명주소 ?? row.소재지지번주소 ?? ''));
  if (seoul.length < least) throw new Error(`${id} 서울 행 ${seoul.length}개, 적어도 ${least}개여야 한다`);
  return seoul;
}

/** 두 원천이 다르게 부르는 같은 곳. */
const called = { '삼성미술관 Leeum': '리움 미술관', 춘원당한방박물관: '춘원당 한의약박물관' };
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 111_000, (a[1] - b[1]) * 88_000);
const pairs = text => new Set(Array.from({ length: text.length - 1 }, (_, i) => text.slice(i, i + 2)));
/** 같은 곳인지. 이름이 같거나, 400m 안에서 이름이 거의 같거나 `…관`으로 끝나는 이름을 낱말째 품어야 한다. */
export function samePlace(one, other) {
  const [a, b] = [one, other].map(({ name }) => bare(called[name.ko] ?? name.ko));
  if (one.district !== other.district || !a || !b) return false;
  if (a === b) return true;
  // 전통시장은 `평화시장`과 `신평화시장`처럼 한 자만 다른 곳이 나란히 있다.
  if ([one, other].some(({ kind }) => kind === 'market')) return false;
  if (!one.at || !other.at || metres(one.at, other.at) > 400) return false;
  const [short, long] = a.length < b.length ? [a, b] : [b, a], [x, y] = [pairs(a), pairs(b)], last = bare((long === a ? one : other).name.ko.trim().split(/\s+/u).at(-1));
  return short.length >= 5 && short.endsWith('관') && (long.startsWith(short) || last === short) || 2 * [...x].filter(pair => y.has(pair)).length / (x.size + y.size) >= 0.75;
}

const homepage = said => { const text = said?.trim(); if (!text || /\s/u.test(text)) return undefined; try { const { href, hostname } = new URL(/^https?:/u.test(text) ? text : 'http://' + text); return hostname.includes('.') ? href : undefined; } catch { return undefined; } };
/** 이름 뒤의 `(11월~2월)`. 그 달이 아니면 false. */
const inSeason = (name, month) => { const found = /\((\d+)월\s*~\s*(\d+)월\)$/u.exec(name); if (!found) return true; const [from, to] = found.slice(1).map(Number); return from <= to ? month >= from && month <= to : month >= from || month <= to; };
function placeOf(row, name, kind, source, more) {
  const street = (row.소재지도로명주소 ?? row.소재지지번주소).replace(/\s+/gu, ' ').trim(), district = districts.get(/\s([가-힣]+구)(?=\s)/u.exec(street)?.[1]);
  const plain = name.replace(/\s*\(\d+월\s*~\s*\d+월\)$/u, '').trim(), id = createHash('sha256').update(district + '/' + bare(plain)).digest('hex').slice(0, 10);
  return district && { id: `${kind}-${id}`, kind, district, by: source, name: { ko: plain }, hours: {}, closed: {}, way: {}, address: {}, street: { ko: street }, lot: row.소재지지번주소, at: spotOf(row.위도, row.경도), spot: 'source', told: row.데이터기준일자 ?? '', ...more };
}

const clock = said => /^([01]?\d|2[0-4]):[0-5]\d$/u.test(said ?? '') && said !== '00:00' ? said.padStart(5, '0') : undefined;
/** 박물관·미술관(15017323). 기준일이 두 해 넘은 행은 문을 닫은 곳이 섞여 있어 쓰지 않는다. */
export function hallsOf(rows, day) {
  return rows.filter(row => row.시설명 && Date.parse(day) - Date.parse(row.데이터기준일자) < twoYears && !/휴관\s*중/u.test(row.휴관정보 ?? '') && inSeason(row.시설명, Number(day.slice(5, 7)))).map(row => {
    const [open, close, hOpen, hClose] = [row.평일관람시작시각, row.평일관람종료시각, row.공휴일관람시작시각, row.공휴일관람종료시각].map(clock), closed = closedOf(row.휴관정보), holiday = hOpen && hClose && !/공휴일/u.test(closed.ko ?? '') && `${hOpen}–${hClose}`;
    const fee = Number(row.어른관람료), more = row.관람료기타정보 ?? '', link = homepage(row.운영홈페이지);
    // 0원은 무료와 `전시마다 다름`이 섞여 있어, 무료라고 적은 곳만 무료다.
    return placeOf(row, row.시설명, 'culture', 'data.go.kr/15017323', { hours: open && close && open < close ? hoursSaid({ open, close, holiday: holiday !== `${open}–${close}` ? holiday : undefined }) : {}, closed, fee: fee > 0 ? fee : /^무료/u.test(more) ? 0 : undefined, address: link ? { ko: link, en: link } : {} });
  }).filter(Boolean);
}
/** 전통시장(15012894). 여는 시각은 원본에 없고, 이름 뒤의 `(개명)`과 `(건물형)`은 관리용 표시다. */
export const marketsOf = rows => rows.filter(row => row.시장명).map(row => placeOf(row, row.시장명.replace(/\((?:개명|건물형)\)|㈜/gu, '').trim(), 'market', 'data.go.kr/15012894')).filter(Boolean);

/** 서울의 기관이 다른 도시에서 여는 행사의 자리. 예음헌은 남원에 있다. */
const elsewhere = /남원|진도|예음헌|^(?:부산|대구|대전|인천|울산|세종|제주|전주|경주|강릉)/u;
const guOf = row => districts.get(/\s([가-힣]+구)(?=\s|$)/u.exec(row.소재지도로명주소 ?? row.소재지지번주소 ?? '')?.[1]);
/** 거의 모든 행에 같은 시각을 적은 구. 빈칸을 채운 값이라 쓰지 않는다. */
const filled = rows => new Set([...Map.groupBy(rows, guOf)].filter(([, list]) => list.length >= 5 && Math.max(...[...Map.groupBy(list, row => row.행사시작시각 + row.행사종료시각).values()].map(({ length }) => length)) / list.length >= 0.8).map(([district]) => district));
/**
 * 문화축제(15013104)와 공연행사(15013106)를 행사 모양으로 바꾼다.
 * 전시가 아닌데 45일 넘게 적힌 행은 한 철의 사업을 통째로 적은 것이라 여는 날을 알 수 없어 싣지 않는다.
 */
export function showsOf(id, rows, day, drop = () => {}) {
  const same = filled(rows), found = [], festival = id === '15013104', page = `https://www.data.go.kr/data/${id}/standard.do`;
  for (const row of rows) {
    const [start, end] = festival ? [row.축제시작일자, row.축제종료일자] : [row.행사시작일자, row.행사종료일자], title = titleOf((festival ? row.축제명 : row.행사명) ?? ''), place = (festival ? row.개최장소 : row.장소)?.replace(/\s+/gu, ' ').trim() || undefined, district = guOf(row);
    if (!title || !district || !/^\d{4}-\d\d-\d\d$/u.test(start) || !(end >= start) || end < day) continue;
    const read = kindOf(title, festival ? 'festival' : 'event'), kind = read && /특별전|기획전/u.test(title) ? 'exhibition' : read;
    if (elsewhere.test(place ?? '')) { drop('표준데이터: 서울 밖'); continue; }
    if (!kind) { drop('표준데이터: 방문객이 갈 행사가 아님'); continue; }
    if (Date.parse(end) - Date.parse(start) > (kind === 'exhibition' ? 300 : 45) * 86_400_000) { drop('표준데이터: 여는 날을 모름'); continue; }
    const [open, close] = [clock(row.행사시작시각), clock(row.행사종료시각)], external = createHash('sha256').update([district, title, start].join('/')).digest('hex').slice(0, 10);
    found.push({ id: `std-${external}`, refs: [{ source: 'std-' + id, external }], district, title, kind, start, end, place, at: spotOf(row.위도, row.경도), free: /^무료/u.test(row.요금정보 ?? '') ? true : /^유료/u.test(row.요금정보 ?? '') ? false : undefined, hours: !same.has(district) && open && close && open < close ? `${open}~${close}` : undefined, address: homepage(row.홈페이지주소) ?? page, by: '전국 문화축제·공연행사 표준데이터', weak: true });
  }
  return found;
}

/** 관광 자료에 없는 곳만 더한다. 이미 있는 곳은 빈칸만 채운다. 표준데이터끼리 겹치면 기준일이 새 것을 쓴다. */
export function withStandard(places, more) {
  const all = places.map(place => ({ ...place }));
  for (const { told, ...place } of [...more].sort((a, b) => b.told.localeCompare(a.told))) {
    const twin = all.find(one => samePlace(place, one));
    if (!twin) { all.push(place); continue; }
    for (const key of ['hours', 'closed']) if (!Object.keys(twin[key]).length) twin[key] = place[key];
    twin.fee ??= place.fee;
    // 원본에 적힌 좌표가 주소로 찾은 자리보다 앞선다.
    if (place.at && twin.spot !== 'source') Object.assign(twin, { at: place.at, spot: 'source' });
  }
  return all;
}
