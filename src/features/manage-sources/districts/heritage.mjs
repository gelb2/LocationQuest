// 정본: [국가유산청과 표준데이터의 행사](../../../../SOURCE-PIPELINE-CANON.md#국가유산청과-표준데이터의-행사)
// 국가유산청의 달마다 나오는 행사 목록에서 방문객이 갈 수 있는 서울의 행사를 고른다. 원본은 여는 날마다 한 행이다.
import { createHash } from 'node:crypto';
import { factsOf, kindOf, titleOf } from './facts.mjs';
import config from './sources.json' with { type: 'json' };

export const list = 'https://www.khs.go.kr/cha/openapi/selectEventListOpenapi.do';
const agent = 'Mozilla/5.0 (compatible; seoul-events-reader/1.0)', districts = new Map(config.districts.map(({ id, ko }) => [ko, id])), nap = ms => new Promise(done => setTimeout(done, ms));
const keep = { id: 'seqNo', site: 'siteCode', title: 'subTitle', start: 'sDate', end: 'eDate', place: 'subDesc', link: 'subPath', who: 'subDesc_2', fee: 'subDesc_3', city: 'sido', gu: 'gugun', when: 'subDate' };
const dayOf = text => /^20\d{6}$/u.test(text) ? `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}` : undefined;

/** 한 달치 목록의 서울 행. 연락처와 소개 글은 남기지 않는다. */
export function readMonth(xml) {
  if (!/<result>/u.test(xml) || !/<\/result>\s*$/u.test(xml)) throw new Error('국가유산청 목록이 끊겼거나 모양이 바뀜');
  return [...xml.matchAll(/<item>(.*?)<\/item>/gsu)].map(([, item]) => Object.fromEntries(Object.entries(keep).map(([key, name]) => [key, new RegExp(`<${name}><!\\[CDATA\\[(.*?)\\]\\]></${name}>`, 'su').exec(item)?.[1].replace(/\s+/gu, ' ').trim() ?? '']))).filter(row => row.city.startsWith('서울') && districts.has(row.gu) && dayOf(row.start) && dayOf(row.end));
}
/** 이달과 다음 달. */
export async function heritage(day, { get = fetch, sleep = nap } = {}) {
  const rows = [], months = [], [year, month] = day.split('-').map(Number);
  for (const [y, m] of [[year, month], month === 12 ? [year + 1, 1] : [year, month + 1]]) {
    if (months.push(m) > 1) await sleep(1500);
    const answer = await get(`${list}?searchYear=${y}&searchMonth=${m}`, { headers: { 'user-agent': agent }, signal: AbortSignal.timeout(180_000) });
    if (!answer.ok) throw new Error('국가유산청 HTTP ' + answer.status);
    rows.push(...readMonth(await answer.text()));
  }
  return rows;
}

const linkOf = said => { const text = said.replace(/^(?!https?:)/u, 'http://'); return URL.canParse(text) && new URL(text).hostname.includes('.') && !/\s/u.test(text) ? new URL(text).href : 'https://www.khs.go.kr/'; };
const next = day => new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10);
/** 누구나 갈 수 있는 것만 남기고, 같은 이름은 오늘 이후 가장 가까운 날부터 이어지는 날까지를 한 행사로 만든다. */
export function heritageOf(rows, day, drop = () => {}) {
  const found = [];
  for (const [key, all] of Map.groupBy(rows, row => row.gu + '/' + titleOf(row.title))) {
    // 야행은 날짜를 고쳐 새로 올리면서 옛 행을 지우지 않는다. 가장 나중에 올린 것만 쓴다.
    const newest = Math.max(...all.map(({ id }) => Number(id))), used = all[0].site === '01' ? all.filter(({ id }) => Number(id) === newest) : all;
    const title = key.slice(key.indexOf('/') + 1).replace(/^\(대표 프로그램\)\s*/u, ''), kind = kindOf(title, 'event'), live = used.filter(row => dayOf(row.end) >= day).sort((a, b) => a.start.localeCompare(b.start) || Number(b.id) - Number(a.id)), [first] = live;
    if (!first) continue;
    if (!kind || /양성/u.test(title)) { drop('국가유산청: 방문객이 갈 행사가 아님'); continue; }
    if (first.who && (!/누구나|제한\s*없음|일반|성인|외국인/u.test(first.who) || /지역\s*주민/u.test(first.who))) { drop('국가유산청: 이용 대상이 정해짐'); continue; }
    let end = dayOf(first.end);
    for (const row of live) if (dayOf(row.start) <= next(end) && dayOf(row.end) > end) end = dayOf(row.end);
    // 날마다 시각이 다르면 어느 시각이 그날 것인지 알 수 없다.
    const { hours } = factsOf('시간: ' + first.when.replace(/(?<![\d:.])(\d{1,2})\s*~\s*(\d{1,2})\s*시(?!\s*\d)/gu, '$1:00~$2:00')), { free } = factsOf('요금: ' + first.fee), fee = /\(([^)]*)\)/u.exec(first.fee)?.[1].replace(/(\d+)\s*천\s*원/u, (_, count) => `${count},000원`);
    found.push({ id: 'heritage-' + createHash('sha256').update(key + first.start).digest('hex').slice(0, 10), refs: [{ source: 'heritage', external: first.id }], district: districts.get(first.gu), title, kind, start: dayOf(first.start), end, place: first.place || undefined, fee: free === false ? fee : undefined, free, hours: hours?.includes(',') ? undefined : hours, address: linkOf(first.link), by: '국가유산청 행사 목록', weak: true });
  }
  return found;
}
