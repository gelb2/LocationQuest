// 정본: [서울 전체 행사와 장소](../../../../SOURCE-PIPELINE-CANON.md#서울-전체-행사와-장소)
// 자치구 누리집에서 읽은 행사와 서울시 자료를 합쳐 하나로 만든다. 같은 행사는 한 번만 싣는다.
import { bookingsOf, eventOf, venues } from './seoul-open.mjs';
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
// 큰 축제는 자료마다 다른 구를 적는다. 여러 구를 함께 싣는 곳의 글은 기간까지 같으면 구가 달라도 같은 행사다.
const sameBig = (one, other) => (one.wide || other.wide) && one.start === other.start && one.end === other.end && alike(one.title, other.title) >= 0.75;
// 한강 축제는 공원마다 따로 연다. 공원을 아는 행사끼리는 공원이 같을 때만 같은 행사다.
const same = (one, other) => !one.park && !other.park && sameBig(one, other) || one.district === other.district && (!one.park || !other.park || one.park === other.park) && one.start <= other.end && other.start <= one.end
  && alike(one.title, other.title) >= (one.start === other.start && one.end === other.end ? 0.5 : 0.75);
// 미리 적어 낸 목록(`weak`)은 뒤에 바뀐 날짜를 모른다. 두 달 안에 같은 행사가 다른 원천에 있으면 그쪽 날짜를 쓴다.
const outdated = (one, other) => one.weak && !other.weak && one.district === other.district && Math.abs(Date.parse(one.start) - Date.parse(other.start)) < 62 * 86_400_000 && alike(one.title, other.title) >= 0.75;
const blanks = ['place', 'at', 'fee', 'free', 'hours', 'names', 'links', 'park'];

/** `state`는 collect.mjs가 남긴 것, `rows`는 문화행사 정보, `bookings`는 공공서비스예약의 모든 행, `extra`는 이미 행사 모양으로 바뀐 목록이다. 끝난 행사는 싣지 않고, 취소되거나 미뤄진 행사는 `off`에 따로 둔다. */
export function gather(state, rows, day, { bookings = [], extra = [] } = {}) {
  const where = venues(rows), dropped = {}, events = [], off = [];
  const drop = reason => { dropped[reason] = (dropped[reason] ?? 0) + 1; };
  for (const { id: district, sources } of config.districts) for (const source of sources) {
    for (const [id, row] of Object.entries(state.sources?.[source.id]?.rows ?? {})) {
      if (!row.start || row.end < day) continue;
      const { title, kind, start, end, place, fee, free, hours, address, ref } = row;
      (row.off ? off : events).push({ ...(row.off && { off: row.off }), id: source.id + '-' + id, district, title, kind, start, end, place, at: place && where(district, place), fee, free, hours, address, by: source.by, refs: ref && [ref] });
    }
  }
  const wide = config.citywide.flatMap(source => Object.entries(state.sources?.[source.id]?.rows ?? {}).filter(([, row]) => row.start && row.end >= day)
    .map(([id, { title, kind, start, end, place, fee, free, hours, address, district, names, links, off, ref }]) => ({ id: source.id + '-' + id, district, title, kind, start, end, place, at: place && where(district, place), fee, free, hours, address, names, links, by: source.by, wide: true, refs: ref && [ref], ...(off && { off }) })));
  // 여러 글이 한 행사가 되면 그 글을 모두 남긴다.
  const join = (one, other) => { if (other.refs) one.refs = [...one.refs ?? [], ...other.refs]; };
  const open = [...wide, ...bookingsOf(bookings, day, drop), ...extra.map(event => ({ ...event, at: event.at ?? (event.place && where(event.district, event.place)) }))];
  for (const event of [...rows.filter(row => row.end_date && row.end_date + 9 * 3_600_000 >= Date.parse(day)).map(eventOf), ...open]) {
    if (event.reason) { drop(event.reason); continue; }
    if (event.end < day) continue;
    if (event.off) { off.push(event); continue; }
    // 예약 묶음끼리는 코스가 다른 것이라 이름이 비슷해도 묶지 않는다.
    const twin = events.find(other => !(event.rolling && other.rolling) && same(event, other));
    if (!twin && events.some(other => outdated(event, other))) { drop('다른 원천의 날짜를 씀'); continue; }
    if (!twin) { events.push(event); continue; }
    // 서울시 자료에만 있는 좌표와 빈칸을 채운다. 자치구 누리집의 값은 덮지 않는다.
    for (const key of blanks) twin[key] ??= event[key];
    join(twin, event);
    drop('같은 행사');
  }
  // 한쪽이 취소를 알리면 다른 쪽에 남은 같은 행사도 뺀다.
  const called = [];
  for (const event of off) { const twin = called.find(other => same(other, event)); if (twin) join(twin, event); else called.push(event); }
  const alive = events.filter(event => {
    const gone = called.find(other => same(other, event)) ?? off.find(other => same(other, event));
    if (gone) { join(gone, event); drop('취소되거나 미뤄짐'); }
    return !gone;
  });
  const order = config.districts.map(({ id }) => id);
  for (const list of [alive, called]) list.sort((a, b) => order.indexOf(a.district) - order.indexOf(b.district) || a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
  const clean = list => list.map(({ weak: _, ...event }) => JSON.parse(JSON.stringify(event)));
  return { events: clean(alive), off: clean(called), dropped };
}
