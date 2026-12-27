// 정본: [행사와 장소의 표](../../../../SOURCE-PIPELINE-CANON.md#행사와-장소의-표)
// 글과 서울시 자료에서 뽑은 행사와 장소를 표에 쌓는다. 화면과 지도 파일은 이 표를 읽어 만든다.
import { printOf } from './rules.mjs';
import { districtIds, tongues } from './words.mjs';

const json = value => value === undefined ? null : JSON.stringify(value), given = Object.entries;
const known = row => Object.fromEntries(given(row).filter(([, value]) => value !== undefined && value !== null));
const put = (table, columns, fixed) => `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')}) ON CONFLICT (id) DO UPDATE SET ${columns.filter(name => !fixed.includes(name)).map(name => `${name} = excluded.${name}`).join(', ')}`;

/** 한 행을 적는다. 내용이 바뀌었을 때만 판본을 덧붙인다. */
function save(store, table, id, content, row, day, more = {}) {
  const at = new Date(store.now()).toISOString(), hash = printOf(content), old = store.get(`SELECT content_hash, version, updated_at FROM ${table}s WHERE id = ?`, id), changed = old?.content_hash !== hash;
  const whole = { id, ...row, content_hash: hash, version: (old?.version ?? 0) + (changed ? 1 : 0), first_day: day, last_day: day, updated_at: changed ? at : old.updated_at };
  store.run(put(table + 's', Object.keys(whole), ['id', 'first_day']), ...Object.values(whole).map(value => value ?? null));
  if (changed) { const version = { [table + '_id']: id, number: whole.version, content_hash: hash, data: JSON.stringify(content), ...more, day, created_at: at }; store.run(`INSERT INTO ${table}_versions (${Object.keys(version).join(', ')}) VALUES (${Object.keys(version).map(() => '?').join(', ')})`, ...Object.values(version)); }
  return !old ? 'new' : changed ? 'changed' : 'same';
}
/** 오늘 없는 행의 상태. 기간이 지났으면 끝난 것이고, 아니면 원천에서 없어졌거나 다른 행사에 합쳐진 것이다. */
const leave = (store, table, ids, state = `'gone'`) => store.run(`UPDATE ${table} SET state = ${state} WHERE state NOT IN ('ended', 'gone') AND id NOT IN (SELECT value FROM json_each(?))`, JSON.stringify(ids));

/** `refs`는 그 행사가 나온 글이다. 누리집의 글은 items의 번호와 판본까지, 서울시 표는 표 이름과 행 번호까지 안다. */
export function saveEvents(store, events, off, day) {
  return store.atomic(() => {
    const count = { new: 0, changed: 0, same: 0 };
    for (const { refs = [], before, id, ...event } of [...events, ...off]) {
      const { title, kind, start, end, hours, place, at, fee, free, district, address, by, wide, names, links } = event;
      count[save(store, 'event', id, event, { title, kind, start_day: start, end_day: end, hours, place, lat: at?.[0], lon: at?.[1], fee, free: free === undefined ? undefined : +free, district, address, publisher: json(by), wide: +Boolean(wide), names: json(names), links: json(links), state: event.off ?? 'open', before_start: before?.start, before_end: before?.end }, day, { sources: JSON.stringify(refs) })]++;
      for (const { source, external, item, version, detail } of refs) store.run(`INSERT INTO event_sources (event_id, source_id, external_id, item_id, version_id, detail_version_id, first_day, last_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (event_id, source_id, external_id) DO UPDATE SET item_id = excluded.item_id, version_id = excluded.version_id, detail_version_id = excluded.detail_version_id, last_day = excluded.last_day`, id, source, external, item ?? null, version ?? null, detail ?? null, day, day);
    }
    leave(store, 'events', [...events, ...off].map(({ id }) => id), `CASE WHEN end_day < '${day}' THEN 'ended' ELSE 'gone' END`);
    return count;
  });
}
const order = (a, b) => districtIds.indexOf(a.district) - districtIds.indexOf(b.district) || a.start.localeCompare(b.start) || a.id.localeCompare(b.id);
/** 지금 실을 행사. 취소되거나 미뤄진 것은 `off`에 따로 준다. */
export function readEvents(store) {
  const all = store.all(`SELECT * FROM events WHERE state IN ('open', 'cancelled', 'postponed')`).map(row => known({
    off: row.state === 'open' ? undefined : row.state, id: row.id, district: row.district, title: row.title, kind: row.kind, start: row.start_day, end: row.end_day, place: row.place, at: row.lat === null ? undefined : [row.lat, row.lon], fee: row.fee, free: row.free === null ? undefined : Boolean(row.free), hours: row.hours, address: row.address,
    names: JSON.parse(row.names), links: JSON.parse(row.links), by: JSON.parse(row.publisher), wide: row.wide ? true : undefined, before: row.before_start ? { start: row.before_start, end: row.before_end } : undefined })).sort(order);
  return { events: all.filter(event => !event.off), off: all.filter(event => event.off) };
}

const words = ['name', 'hours', 'closed', 'way', 'street', 'address'];
/** 좌표가 없는 장소의 자리를 찾는다. `book`은 addresses.mjs의 주소록. 없거나 찾지 못하면 앞서 찾은 자리를 그대로 둔다. */
export const located = (store, places, book) => places.map(place => {
  if (place.at) return place;
  const { spot: _, ...rest } = place, found = book?.find(place.name.ko, place.street.ko, place.lot), old = found ? undefined : store.get('SELECT lat, lon, spot_by FROM places WHERE id = ?', place.id);
  return found ? { ...rest, at: found.at, spot: found.by } : old?.lat ? { ...rest, at: [old.lat, old.lon], spot: old.spot_by } : rest;
});
/** 오늘 본 장소를 적는다. */
export function savePlaces(store, places, day) {
  return store.atomic(() => {
    const count = { new: 0, changed: 0, same: 0 };
    for (const { id, kind, district, lot, by, at, spot, fee, ...place } of places) {
      const content = { kind, district, lot, by, at, fee, ...place };
      count[save(store, 'place', id, content, { kind, district, ...Object.fromEntries(tongues.map(tongue => ['name_' + tongue, place.name[tongue]])), lat: at?.[0], lon: at?.[1], spot_by: spot, fee, ...Object.fromEntries(words.slice(1).map(word => [word === 'address' ? 'links' : word, json(place[word])])), lot, source: by, state: 'open' }, day)]++;
    }
    leave(store, 'places', places.map(({ id }) => id));
    return count;
  });
}
/** `fee`는 어른 관람료(원)이고 0은 무료다. 외국어 이름이 없는 곳은 화면이 번역 기억에서 찾는다. */
export const readPlaces = store => store.all(`SELECT * FROM places WHERE state = 'open' ORDER BY rowid`).map(row => known({
  id: row.id, kind: row.kind, district: row.district, name: known(Object.fromEntries(tongues.map(tongue => [tongue, row['name_' + tongue]]))), at: row.lat === null ? undefined : [row.lat, row.lon],
  hours: JSON.parse(row.hours), closed: JSON.parse(row.closed), way: JSON.parse(row.way), fee: row.fee, street: JSON.parse(row.street), address: JSON.parse(row.links), by: row.source }));
