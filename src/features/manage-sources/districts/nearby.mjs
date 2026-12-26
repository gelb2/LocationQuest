// 정본: [가까운 구와 해마다 열리는 축제](../../../../SOURCE-PIPELINE-CANON.md#가까운-구와-해마다-열리는-축제)
// 행사가 적은 구에는 가까운 구의 행사를 함께 싣는다. 가까운지는 구의 가운데에서 여는 자리까지의 거리로 정한다.
import { alike } from './gather.mjs';
import { districtIds } from './words.mjs';

/** 이보다 행사가 적은 구에만 싣는다. */
export const few = 8;
const reach = 7000, most = 6, perDistrict = 3, perPlace = 2;
const metres = ([a, b], [c, d]) => Math.hypot((a - c) * 111_000, (b - d) * 88_000);
const middle = list => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** 구마다 알려진 자리들의 가운데. */
export function centresOf(spots) {
  const all = Map.groupBy(spots.filter(({ at }) => at), ({ district }) => district);
  return Object.fromEntries([...all].map(([id, list]) => [id, [middle(list.map(({ at }) => at[0])), middle(list.map(({ at }) => at[1]))]]));
}

/** 구 하나에 함께 실을 가까운 구의 행사. 같은 구와 같은 자리의 행사만 늘어서지 않게 한다. */
export function nearTo(id, events, centres) {
  if (!centres[id] || events.filter(({ district }) => district === id).length >= few) return [];
  const found = [], count = (key, value) => found.filter(event => event[key] === value).length;
  const sorted = events.filter(event => event.district !== id && districtIds.includes(event.district) && event.at && !event.rolling).map(event => ({ event, far: metres(centres[id], event.at) }))
    .filter(({ far }) => far <= reach).sort((a, b) => a.far - b.far || a.event.end.localeCompare(b.event.end) || a.event.id.localeCompare(b.event.id));
  for (const { event } of sorted) if (found.length < most && count('district', event.district) < perDistrict && count('place', event.place) < perPlace && !found.some(one => alike(one.title, event.title) >= 0.75)) found.push(event);
  return found;
}
