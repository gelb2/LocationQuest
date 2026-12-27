// 정본: [박물관과 전통시장, 궁의 여는 시간](../../../../SOURCE-PIPELINE-CANON.md#박물관과-전통시장-궁의-여는-시간)
// 궁능유적본부의 관람시간 화면 한 장에서 궁과 왕릉의 달마다 다른 여는 시간을 읽는다. 관광 자료보다 이 값을 앞세운다.
import { closedText, hoursSaid } from './opening.mjs';
import { plain } from './page.mjs';

export const address = 'https://royal.khs.go.kr/ROYAL/contents/R702000000.do';
/** 관광 자료의 이름과 이 화면에서 그곳을 적은 말. */
const known = { 경복궁: '경복궁', 창덕궁: '창덕궁', 창경궁: '창경궁', 덕수궁: '덕수궁', 종묘: '종묘', '숭례문(남대문)': '숭례문', '태릉, 강릉': '태릉', 헌인릉: '헌릉', '선정릉(선릉)': '선릉과', 정릉: '서울 정릉', 의릉: '의릉', '영휘원 숭인원(홍릉)': '영휘원' };
const monthsOf = said => [...said.matchAll(/(\d+)월\s*(?:~\s*(\d+)월)?/gu)].flatMap(([, from, to = from]) => { const [a, b] = [Number(from), Number(to)]; return a <= b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [...Array.from({ length: 13 - a }, (_, i) => a + i), ...Array.from({ length: b }, (_, i) => i + 1)]; });

/** 화면의 표를 `{ name, months, open, close, last }`로 읽는다. 앞 칸의 이름은 다음 이름이 나올 때까지 이어진다. */
export function readRoyal(html) {
  const text = html.replace(/<!--.*?-->/gsu, ' '), from = text.search(/일반관람시간 안내 테이블/u), to = text.search(/특별관람시간 안내 테이블/u), rows = [];
  const shut = /월요일 (창덕궁[^※]*?) 화요일 (경복궁[^※]*?) ※/u.exec(plain(text).replace(/\s+/gu, ' '));
  if (!shut || from < 0 || to < from) throw new Error('궁능 관람시간 화면의 모양이 바뀜');
  let names = [], months = [];
  for (const [, cell] of text.slice(from, to).matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gsu)) {
    const said = plain(cell).replace(/\s+/gu, ' ').trim(), time = /^(\d\d:\d\d)\s*~\s*(\d\d:\d\d)(?:\s*\(입장\s*마감\s*(\d\d:\d\d))?/u.exec(said);
    if (time) for (const name of names) rows.push({ name, months, open: time[1], close: time[2], ...(time[3] && { last: time[3] }) });
    else if (/^\d+월[\d월~,\s]*$/u.test(said)) months = monthsOf(said);
    // 율곡로 쪽 문만 여는 시간과 궁 안 전시관의 시간은 궁의 시간이 아니다.
    else if (/^(?:창경궁\(율곡로|전시관|석조전|돈덕전|중명전|칠궁|사직단|조선왕릉$|영월)/u.test(said)) names = [];
    else { const found = Object.entries(known).filter(([, word]) => said.includes(word)).map(([name]) => name); if (found.length || /릉(?:\s|$)/u.test(said)) names = found; }
  }
  return rows.map(row => ({ ...row, shut: shut[2].includes(known[row.name]) ? 2 : 1 }));
}

/** 그달의 시간과 쉬는 날로 바꾼다. */
export const withRoyal = (places, rows, day) => places.map(place => {
  const now = rows.filter(({ name, months }) => name === place.name.ko.trim() && months.includes(Number(day.slice(5, 7))));
  return now.length !== 1 ? place : { ...place, hours: hoursSaid({ ...now[0], tour: now[0].name === '종묘' }), closed: closedText({ days: [now[0].shut], next: true }) };
});
