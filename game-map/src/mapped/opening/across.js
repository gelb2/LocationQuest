// 정본: [2D 지도와 핀](../../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// 2D 지도에서 다른 도시의 핀을 고른 뒤 그 도시 3D 둘러보기로 넘어갈 때의 주소와 첫 진입 장소 복원.
import { writeNear } from './near-pin.js';
import { mapModeAddress } from '../mode-address.js';

/** 둘러보기 첫 진입에서 한 번 읽고 주소에서 지울 장소 번호. */
export const arrivalQuery = 'pick';

const syntheticIds = new Set(['self', 'mission']);
const staleKeys = ['run', 'spot', 'name', 'kind', 'tiles', arrivalQuery];

const isId = value => typeof value === 'string' && value.length > 0 && value.trim() === value;

const validFrom = (from, city) => Boolean(
  from && typeof from === 'object' &&
  isId(city) && from.city === city &&
  isId(from.region) && isId(from.id) && !syntheticIds.has(from.id),
);

const isRealPlace = place => Boolean(
  place && typeof place === 'object' &&
  isId(place.id) && !syntheticIds.has(place.id) &&
  Array.isArray(place.point) && !place.live && !place.done && !place.unnamed,
);

/** 2D 지도를 끌어 다른 도시로 간 뒤 그 도시의 3D 둘러보기를 여는 주소.
 * `from` 이 목적 도시와 일치하고 유효하면 원래 핀의 `from.region` 과 `from.id` 를 쓰고,
 * 앞 주소의 옛 선택과 `run` 등 다른 도시에서 끌려온 선택은 지운다. */
export function acrossAddress(current, city, region, center, from, pin) {
  const picked = validFrom(from, city);
  const query = new URLSearchParams(mapModeAddress(current, city, picked ? from.region : region, false, center));
  for (const key of staleKeys) query.delete(key);
  if (!center) query.delete('at');
  if (picked) query.set(arrivalQuery, from.id);
  writeNear(query, city, pin);
  return '?' + query;
}

/** 둘러보기 첫 진입에서 주소의 선택 장소와 정확히 일치하는 실제 장소의 인덱스를 고른다.
 * `query` 는 변형하지 않으며, 도시·구역·장소 ID가 모두 정확히 일치하는 실제 장소만 고른다. 없으면 `-1` 이다. */
export function arrivalIndex(query, city, region, landmarks, expected = '3d') {
  if (!(query instanceof URLSearchParams) || !isId(city) || !isId(region) || !Array.isArray(landmarks)) return -1;
  const view = query.get('view');
  if (query.has('battle') || query.has('operation') || view !== expected) return -1;
  if (query.get('city') !== city || query.get('region') !== region) return -1;
  const id = query.get(arrivalQuery);
  if (!isId(id) || syntheticIds.has(id)) return -1;
  return landmarks.findIndex(place => isRealPlace(place) && place.id === id);
}
