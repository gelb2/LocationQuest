// 정본: [2D 지도와 핀](../../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// 서울 2D·3D 둘러보기 전환에서 주변 행사·장소 핀 선택을 주소로 옮기고 한 번만 복원한다.

const nearKeys = { event: 'nearEvent', place: 'nearPlace', district: 'nearDistrict' };
const isId = value => typeof value === 'string' && value.length > 0 && value.trim() === value;
const isDistrict = value => typeof value === 'string' && /^[a-z][a-z-]*$/.test(value);

const canNear = (query, city) => {
  const view = query.get('view');
  return city === 'seoul' && query.get('city') === 'seoul' &&
    (view === '2d' || view === '3d') &&
    !query.has('battle') && !query.has('operation') && !query.has('pick');
};

/** 전환 주소에 주변 핀 하나를 기록하고 이전 행사·주변 핀 키를 정리한다. */
export function writeNear(query, city, pin) {
  if (!(query instanceof URLSearchParams)) return;
  query.delete('event');
  query.delete(nearKeys.event);
  query.delete(nearKeys.place);
  query.delete(nearKeys.district);
  if (!canNear(query, city) || !pin || typeof pin !== 'object') return;
  const key = pin.kind === 'event' ? nearKeys.event : pin.kind === 'place' ? nearKeys.place : '';
  if (key && isId(pin.id)) {
    query.set(key, pin.id);
    if (isDistrict(pin.district)) query.set(nearKeys.district, pin.district);
  }
}

/** 현재 보기에 맞는 주변 핀을 한 번만 꺼내고 두 주변 핀 키는 성패와 무관하게 지운다. */
export function takeNear(query, city, next) {
  if (!(query instanceof URLSearchParams)) return undefined;
  const events = query.getAll(nearKeys.event), places = query.getAll(nearKeys.place), districts = query.getAll(nearKeys.district);
  query.delete(nearKeys.event);
  query.delete(nearKeys.place);
  query.delete(nearKeys.district);
  if (!canNear(query, city) || query.get('view') !== next) return undefined;
  if (events.length + places.length !== 1 || districts.length > 1) return undefined;
  if (districts.length === 1 && !isDistrict(districts[0])) return undefined;
  const kind = events.length ? 'event' : 'place', id = events[0] ?? places[0];
  if (!isId(id)) return undefined;
  return districts.length ? { kind, id, district: districts[0] } : { kind, id };
}
