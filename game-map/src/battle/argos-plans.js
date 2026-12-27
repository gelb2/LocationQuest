// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import places from './argos-places.json' with { type: 'json' };
import rules from './argos/rules.json' with { type: 'json' };
import { course } from './argos-course.js';
import { euljiro, sillim } from './argos-order.js';
import { hongdae, hongdaeFirst, partner } from '../../../src/shared/argos-course/order.mjs';

const park = 'han_river_park', sinchon = 'sinchon_yonsei_univ';
const names = { [euljiro]: '을지로3가', [hongdae]: '홍대입구', [park]: '한강공원', [sinchon]: '신촌', anam_korea_univ: '안암', hoegi_kyunghee_univ: '회기', magok_district: '마곡' };
const scanTimes = new Map(rules.places.map(place => [place.id, place.scanDurationMs]));
const plans = [['short', '짧은 길'], ['middle', '중간 길'], ['long', '긴 길']];

export const finalColor = '#75e0d2';

export function argosPlans(frame) {
  const candidates = places.map(({ coords, ...place }) => ({
    ...place, name: names[place.id] ?? place.name, scanDurationMs: scanTimes.get(place.id),
    at: frame.point(coords.lng, coords.lat), final: place.id === sillim,
  }));
  const byId = new Map(candidates.map(place => [place.id, place]));
  return {
    candidates, final: byId.get(sillim),
    plans: plans.map(([id, label]) => ({ id, label, stops: course.plans[id].map(stop => byId.get(stop)) })),
  };
}

/** 갈 곳의 차례. 같은 곳은 한 번만 들르고 홍대입구 바로 다음은 대흥동, 마지막은 신림동이다. `passed` 는 홍대입구를 이미 마친 때다. */
export function withFinal(stops, { candidates, final }, passed) {
  const order = [], ids = new Set();
  for (const stop of stops) {
    if (stop.id === final.id || ids.has(stop.id)) continue;
    order.push(stop);
    if (stop.id) ids.add(stop.id);
  }
  return [...hongdaeFirst(order, id => candidates.find(place => place.id === id), passed), final];
}

export const sameStop = (a, b) => a.id || b.id ? a.id === b.id : a.at[0] === b.at[0] && a.at[1] === b.at[1];
export const sameStops = (a, b) => a.length === b.length && a.every((stop, i) => sameStop(stop, b[i]));

/** 한 곳을 빼거나(`to` 가 음수) 옮긴다. 홍대입구와 대흥동은 함께 빠지고, 옮긴 것이 짝의 자리도 정한다. */
export function editStops(stops, from, to, at) {
  if (!stops[from] || stops[from].final) return stops;
  const order = stops.slice(), [stop] = order.splice(from, 1);
  if (to >= 0) order.splice(Math.min(to, order.length - 1), 0, stop);
  else if (at) order.splice(from, 0, { at, name: '' });
  const mate = partner(stop.id);
  return mate ? order.filter(item => item.id !== mate) : order;
}

export function nextPlan(plans, visits, previous) {
  let best, score = -1;
  const start = plans.findIndex(plan => plan.id === previous);
  for (let i = 1; i <= plans.length; i++) {
    const plan = plans[(start + i) % plans.length];
    const missed = plan.stops.filter(stop => !visits[stop.id]).length;
    if (missed > score) { best = plan; score = missed; }
  }
  return best;
}

export function autoPlan(plans, { count, visits, lastPlan }) {
  return count ? nextPlan(plans, visits, lastPlan) : plans.find(plan => plan.id === course.autoPlan);
}

export const routeDistance = metres => (metres / 1000).toFixed(1) + 'km';
