// 정본: [자치구 소식 가공](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-가공)
// 받은 목록과 상세에서 사실을 읽고, 보관한 판본으로 그날 실을 행사를 만든다.
import { calledOff, coreOf, factsOf, freeOf, kindAt, kindOf, titleOf } from './facts.mjs';
import { listed, listedJson, plain, wholeTitle } from './page.mjs';
import { printOf } from './rules.mjs';
import config from './sources.json' with { type: 'json' };

const known = facts => Object.fromEntries(Object.entries(facts).filter(([, value]) => value !== undefined));
const compact = text => text.replace(/[^\p{L}\p{N}]/gu, '');
const holds = (text, title) => compact(text).includes(compact(title.replace(/\s*(?:…|\.\.\.).*$/u, '')).slice(0, 24));
const word = title => /취소/u.test(title) ? 'cancelled' : 'postponed';

/** 그날 읽을 원천. 해와 달을 채우고, 외국어 목록은 따로 읽는 원천으로 편다. */
export function sourcesOf(day, only = []) {
  const [year, month] = day.split('-');
  return [...config.districts, { id: 'citywide', sources: config.citywide }].filter(({ id }) => !only.length || only.includes(id)).flatMap(gu => gu.sources).flatMap(source => spread(source, year, month));
}
export function spread(source, year, month) {
  const since = source.list.includes('{month}') ? `${year}-${month}-01` : source.list.includes('{year}') ? `${year}-01-01` : '';
  const main = { ...source, since, list: source.list.replaceAll('{year}', year).replaceAll('{month}', month) };
  return [main, ...Object.entries(source.names ?? {}).map(([tongue, [list, link]]) => ({ id: `${source.id}.${tongue}`, by: source.by, list, link, title: source.title, skip: source.skip, has: source.has, naming: true }))];
}

/** 목록 한 쪽의 글. */
export const readList = (source, text) => (source.json ? listedJson : listed)(text, source).filter(row => row.title && !(source.naming && /[가-힣]/u.test(row.title)))
  .map(({ id, address, title, text: around, fee }) => ({ id, address, title, data: known({ title, address, text: around, fee }) }));

/** 상세를 읽을 글. 채용과 합격자 발표처럼 방문객과 상관없는 글은 이름과 전화번호가 들어 있어 받지 않는다. */
export const wantsDetail = (source, title) => source.detail !== false && !source.naming && Boolean(kindOf(titleOf(title), source.kind));

/** 상세 글에서 본문만 남긴다. 제목이 처음 나온 뒤부터가 본문이다. */
function body(html, title) {
  const text = plain(html).replaceAll('\n', ' '), key = title.replace(/\s*(?:…|\.\.\.).*$/u, '').slice(0, 24);
  const at = key ? text.lastIndexOf(key, text.length * 0.8) : -1, first = key ? text.indexOf(key, 400) : -1;
  const from = first >= 0 ? first : at;
  return from < 0 ? '' : text.slice(from, from + 6000);
}

const districts = new Map(config.districts.map(({ id, ko }) => [ko, id]));
/** 여러 구를 함께 싣는 목록에서 행사가 열리는 구. 서울 밖이면 비운다. */
export function guOf(gu, said, text) {
  if (typeof gu === 'object') return Object.entries(gu).find(([name]) => said.includes(name))?.[1];
  if (gu !== 'address') return gu;
  const shape = '서울(?:특별시|시)?\\s+([가-힣]+구)(?![가-힣])', own = new RegExp(`(?:주소|개최지역)\\s*(?:\\d{5}\\s*)?${shape}`, 'u');
  return districts.get((own.exec(text) ?? new RegExp(shape, 'u').exec(text))?.[1]);
}

/** 상세 한 장의 사실. 제목이 없는 화면은 그 글이 아니라 null이다. */
export function readDetail(source, item, html) {
  const text = plain(html), { title, text: around = '' } = item.list;
  if (!holds(text, titleOf(title))) return null;
  const more = body(html, title), said = text.split(/(?:이전|다음)\s*(?:글|게시물)/u)[0].split('\n').find(line => line.length < 160 && calledOff(line) && holds(line, titleOf(title)));
  const facts = factsOf(more);
  return { data: known({ title: wholeTitle(html, title), ...facts, called: said && word(said), district: source.gu === 'address' ? guOf('address', '', `${around} ${more}`) : undefined }), print: printOf({ text: more }) };
}

/** 여러 구를 함께 싣는 곳의 사실을 다듬는다. 요일마다 다른 여는 시간은 어느 요일인지 모르면 틀린 안내가 되어 비운다. */
function wideFacts({ hours, district: told, ...facts }, source, list, title) {
  if (!facts.start) return facts;
  let { place, fee } = facts;
  // `서울시 중구`는 자리가 아니라 구 이름이다.
  if (/^서울(?:특별시|시)?\s+[가-힣]+구$/u.test(place ?? '')) place = undefined;
  if (source.prefix && !place?.startsWith(source.prefix)) place = [source.prefix, place].filter(Boolean).join(' ');
  const district = told ?? guOf(source.gu, `${place} ${title}`, list.text ?? '');
  if (!district) return { reason: '서울 밖이거나 구를 모름' };
  fee = list.fee ?? fee;
  // 중간에서 잘린 요금 글은 뜻이 달라질 수 있어 쓰지 않는다.
  if (!fee || !/\d|무료|유료/u.test(fee) || fee.length > 80 || fee.split('(').length !== fee.split(')').length) fee = undefined;
  if (/^0\s*원?$/u.test(fee ?? '') || /^무료(?!.*(?:원|유료|별도))/u.test(fee ?? '')) fee = '무료';
  const spans = hours?.split(', ').filter(one => one.includes('~')) ?? [];
  return { ...facts, hours: spans.length > 1 ? undefined : hours, place, fee, free: freeOf(fee), district, kind: kindAt(title, place, kindOf(title, source.kind)) };
}

/** 보관한 판본 하나를 행사로 바꾼다. 제목에 취소가 붙은 글은 붙기 앞의 판본에서 날짜를 읽는다. */
export function factOf(source, item) {
  const list = calledOff(item.list.title) ? item.earlier().find(one => !calledOff(one.title)) : item.list;
  if (!list) return { title: titleOf(item.list.title), address: item.url, reason: '취소되거나 미뤄짐' };
  if (list.carried && !item.detail) return { ...list.carried, address: item.url };
  let title = titleOf(list.title), facts = factsOf(list.text ?? '', source.bare);
  const kind = kindOf(title, source.kind);
  if (!kind) return { title, address: item.url, reason: '방문객이 갈 행사가 아님' };
  if (item.detail) {
    const { title: whole, called, ...read } = item.detail;
    // 목록의 기간은 등록일이 아니라 이름표가 붙은 값이라 상세보다 앞선다.
    facts = facts.start ? { ...read, ...known(facts) } : { ...known(facts), ...read };
    if (facts.start) delete facts.reason;
    title = titleOf(whole);
    if (!kindOf(title, source.kind)) return { title, address: item.url, reason: '방문객이 갈 행사가 아님' };
  }
  // 요일로 알아낸 해는 5, 6년 전과 겹친다. 첫 쪽에 실린 적이 없는 옛 글이면 믿지 않는다.
  if (facts.guessed && !item.front) facts = { reason: '해를 알 수 없음' };
  delete facts.guessed;
  if (source.gu) facts = wideFacts(facts, source, list, title);
  else if (source.prefix && facts.place) facts.place = `${source.prefix} ${facts.place}`;
  return { title, kind, address: item.url, ...known(facts) };
}

/** 취소와 연기를 알리는 글을 원래 글과 잇는다. 바뀐 것만 준다. */
export function marksOf(source, items) {
  // 목록은 새 글이 위다. 취소 글보다 위에 있는 같은 이름의 글은 다시 연다고 알리는 글이라 취소로 보지 않는다.
  const order = item => item.position ?? Infinity;
  const notices = items.filter(item => item.position !== null && calledOff(item.title)).map(item => ({ at: item.position, core: coreOf(item.title), title: item.title })).filter(({ core }) => core.length >= 4);
  return items.flatMap(item => {
    const { start, end } = factOf(source, item), own = calledOff(item.title) ? word(item.title) : item.detail?.called;
    const notice = own ? undefined : notices.find(one => one.at < order(item) && one.core === coreOf(item.title));
    // 취소 글이 목록에서 밀려난 뒤에도 날짜가 그대로면 취소된 행사다.
    const kept = item.off_by === 'notice' && item.off_start === (start ?? null) && item.off_end === (end ?? null) ? item.off : undefined;
    const off = own ?? (notice ? word(notice.title) : kept), offBy = off && (own ? 'title' : 'notice');
    return (off ?? null) === item.off && (offBy ?? null) === item.off_by ? [] : [{ id: item.id, off, offBy, start, end }];
  });
}

/** 원천 하나에서 그날 실을 수 있는 행사. 원본 번호마다 하나다. */
export function rowsOf(store, source, day) {
  const names = Object.keys(source.names ?? {}).map(tongue => [tongue, new Map(store.itemsOf(`${source.id}.${tongue}`).map(item => [item.external_id, item]))]);
  return Object.fromEntries(store.itemsOf(source.id).filter(item => !item.gone).flatMap(item => {
    const row = factOf(source, item);
    if (!row.start || row.end < day) return [];
    const said = names.map(([tongue, list]) => [tongue, list.get(item.external_id)]).filter(([, one]) => one);
    return [[item.external_id, { ...row, ref: known({ source: source.id, external: item.external_id, item: item.id, version: item.version_id, detail: item.detail_id ?? undefined }), ...(item.off && { off: item.off }), ...(said.length && { names: Object.fromEntries(said.map(([tongue, one]) => [tongue, one.title])), links: Object.fromEntries(said.map(([tongue, one]) => [tongue, one.url])) }) }]];
  }));
}
