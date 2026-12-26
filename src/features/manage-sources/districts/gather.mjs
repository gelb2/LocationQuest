// 정본: [서울 전체 행사와 장소](../../../../SOURCE-PIPELINE-CANON.md#서울-전체-행사와-장소)
// 자치구 누리집에서 읽은 행사와 서울시 자료를 합쳐 하나로 만든다. 같은 행사는 한 번만 싣는다.
import { venues, eventOf } from './seoul-open.mjs';
import config from './sources.json' with { type: 'json' };

const bare = title => title.toLowerCase().replace(/20\d\d년?|제?\s*\d+\s*회|[^\p{L}\p{N}]/gu, '');
/** 두 제목의 두 글자 조각이 겹치는 비율. */
export function alike(one, other) {
  const [a, b] = [bare(one), bare(other)];
  if (!a || !b) return 0;
  if (Math.min(a.length, b.length) >= 5 && (a.includes(b) || b.includes(a))) return 1;
  const pairs = text => new Set(Array.from({ length: text.length - 1 }, (_, i) => text.slice(i, i + 2))), x = pairs(a), y = pairs(b);
  return 2 * [...x].filter(pair => y.has(pair)).length / (x.size + y.size || 1);
}
const same = (one, other) => one.district === other.district && one.start <= other.end && other.start <= one.end
  && alike(one.title, other.title) >= (one.start === other.start && one.end === other.end ? 0.5 : 0.75);

/** `state`는 collect.mjs가 남긴 것, `rows`는 문화행사 정보의 모든 행이다. 끝난 행사는 싣지 않는다. */
export function gather(state, rows, day) {
  const where = venues(rows), dropped = {}, events = [];
  const drop = reason => { dropped[reason] = (dropped[reason] ?? 0) + 1; };
  for (const { id: district, sources } of config.districts) for (const source of sources) {
    for (const [id, row] of Object.entries(state.sources?.[source.id]?.rows ?? {})) {
      if (!row.start || row.end < day) continue;
      const { title, kind, start, end, place, fee, free, hours, address } = row;
      events.push({ id: source.id + '-' + id, district, title, kind, start, end, place, at: place && where(district, place), fee, free, hours, address, by: source.by });
    }
  }
  for (const row of rows) {
    if (!row.end_date || row.end_date + 9 * 3_600_000 < Date.parse(day)) continue;
    const event = eventOf(row);
    if (event.reason) { drop(event.reason); continue; }
    if (event.end < day) continue;
    const twin = events.find(other => same(event, other));
    if (!twin) { events.push(event); continue; }
    // 서울시 자료에만 있는 좌표와 빈칸을 채운다. 자치구 누리집의 값은 덮지 않는다.
    for (const key of ['place', 'at', 'fee', 'free', 'hours']) twin[key] ??= event[key];
    drop('같은 행사');
  }
  const order = config.districts.map(({ id }) => id);
  events.sort((a, b) => order.indexOf(a.district) - order.indexOf(b.district) || a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
  return { events: events.map(event => JSON.parse(JSON.stringify(event))), dropped };
}
