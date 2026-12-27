// 정본: [메모리와 끊김](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 운영 화면에서 더하거나 고친 코스의 출발지와 앞길 조각. 배포할 때 구운 묶음 목록(tools/pack-flight.mjs)은 저장소의 길과 장소만 안다.
import { isOwn } from '../../../../src/shared/argos-course/own.mjs';
import { defaults, planIds } from '../../../../src/shared/argos-course/contract.mjs';
import { launchTiles } from '../../world-real/launch-files.js';
import { battleAhead } from '../../world-real/tile-stream.js';
import { courseReady } from '../argos-course.js';
import { argosPlans } from '../argos-plans.js';
import { operationFrame } from '../operation.js';
import { operationStops, stopToRoad } from '../operation-plan.js';
import { roadSession } from '../road-session.js';

/** 처음 `reach` 미터를 달리는 동안 들를 수 있는 앞쪽 갈 곳. 길은 곧은 거리보다 짧지 않으므로 그보다 먼 첫 장소까지면 된다. */
function leading(stops, { at: [x, z] }, reach) {
  const last = stops.findIndex(({ at, radiusM }) => Math.hypot(at[0] - x, at[1] - z) - radiusM > reach);
  return last < 0 ? stops : stops.slice(0, last + 1);
}

/** 구워 둔 목록에 없는 출발: 새 장소에서 떠나는 길과, 저장소의 길과 앞쪽이 다른 길. 같은 앞길은 한 번만 준다. */
export function newDepartures(argos, reach) {
  const byId = new Map(argos.candidates.map(place => [place.id, place])), baked = planIds.map(id => defaults.plans[id].map(stop => byId.get(stop)));
  // 갈 곳을 비운 것은 직접 짜는 길의 처음이다.
  const openings = (plans, from) => new Map([...plans, []].map(stops => leading(operationStops(stops, from, argos), from, reach)).map(stops => [stops.map(({ id }) => id).join(), stops]));
  return argos.candidates.map(from => {
    const known = isOwn(from.id) ? new Map() : openings(baked, from);
    return { from, plans: [...openings(argos.plans.map(({ stops }) => stops), from)].filter(([name]) => !known.has(name)).map(([, stops]) => stops) };
  }).filter(({ plans }) => plans.length);
}

/** 그 출발마다 전투를 열 때 쓰는 조각. 더하거나 고친 코스가 없으면 비어 있고 도로망도 읽지 않는다. */
export async function courseTiles(index, base, signal) {
  await courseReady();
  const departures = newDepartures(argosPlans(operationFrame(index)), index.grid.size * battleAhead), found = [];
  if (!departures.length) return [];
  const roads = roadSession(base), region = Object.keys(index.regions)[0];
  try {
    for (const { from, plans } of departures) {
      signal?.throwIfAborted();
      const { snapped, routes } = await roads.request({ from: from.at, plans: plans.map(stops => stops.map(stopToRoad)) });
      for (const origin of [from.at, snapped]) found.push(...launchTiles(index, region, { origin, defaults: { snapped, routes } }));
    }
  } finally { roads.close(); }
  return [...new Set(found)];
}
