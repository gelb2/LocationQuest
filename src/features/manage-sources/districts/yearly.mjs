// 정본: [가까운 구와 해마다 열리는 축제](../../../../SOURCE-PIPELINE-CANON.md#가까운-구와-해마다-열리는-축제)
// 서울시 문화행사 정보에 두 해 넘게 실린 축제를 찾는다. 다음 날짜는 짐작하지 않고 지난번 날짜만 적는다.
import { alike } from './gather.mjs';
import { eventOf } from './seoul-open.mjs';

const festival = /축제|페스티벌|페스타|문화제|야행/u;
/** 해, 회차, 묶음표 안의 부제를 뗀 축제 이름. */
export const lasting = title => title.replace(/\[[^\]]*\]|\([^)]*\)|(?:제\s*)?\d+\s*회|(?<!\d)20\d\d년?(?!\d)/gu, ' ').replace(/\s+/gu, ' ').trim();
const key = title => lasting(title).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** `live`는 지금 싣는 행사와 취소된 행사다. 올해의 축제가 이미 실려 있으면 뺀다. */
export function yearlyOf(rows, day, live = []) {
  const past = rows.map(eventOf).filter(event => !event.reason && !event.off && event.kind === 'festival' && event.end < day && festival.test(lasting(event.title)) && key(event.title).length >= 4);
  const found = [];
  for (const list of Map.groupBy(past, event => event.district + '/' + key(event.title)).values()) {
    const [last] = list.sort((a, b) => b.start.localeCompare(a.start) || b.end.localeCompare(a.end)), years = new Set(list.map(({ start }) => start.slice(0, 4)));
    // 한 해 안에 열린 것만 남긴다. 그보다 오래되었으면 그사이의 축제가 자료에 없는 것이다.
    if (years.size < 2 || Date.parse(day) - Date.parse(last.start) > 366 * 86_400_000) continue;
    const title = lasting(last.title);
    if (live.some(event => alike(event.title, title) >= 0.75)) continue;
    found.push({ id: 'yearly-' + last.id, district: last.district, title, place: last.place, start: last.start, end: last.end, address: last.address });
  }
  // 다음에 돌아올 차례대로 놓는다.
  const turn = ({ start }) => (start.slice(5) < day.slice(5) ? '1' : '0') + start.slice(5);
  return found.sort((a, b) => turn(a).localeCompare(turn(b)) || a.id.localeCompare(b.id));
}
