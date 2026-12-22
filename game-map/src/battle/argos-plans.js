// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import places from './argos-places.json' with { type: 'json' };
import rules from './argos/rules.json' with { type: 'json' };
import long from './argos-long.json' with { type: 'json' };
import { euljiro, sillim } from './argos-order.js';

const hongdae = 'hongdae_daeheung', park = 'han_river_park', sinchon = 'sinchon_yonsei_univ';
const names = { [euljiro]: '을지로3가', [hongdae]: '홍대·대흥', [park]: '한강공원', [sinchon]: '신촌', anam_korea_univ: '안암', hoegi_kyunghee_univ: '회기', magok_district: '마곡' };
const scanTimes = new Map(rules.places.map(place => [place.id, place.scanDurationMs]));
const plans = [
  ['short', '짧은 길', [euljiro, hongdae, sillim]],
  ['middle', '중간 길', [euljiro, sinchon, hongdae, park, sillim]],
  ['long', '긴 길', long],
];

export const finalColor = '#75e0d2';

export function argosPlans(frame) {
  const candidates = places.map(({ coords, ...place }) => ({
    ...place, name: names[place.id] ?? place.name, scanDurationMs: scanTimes.get(place.id),
    at: frame.point(coords.lng, coords.lat), final: place.id === sillim,
  }));
  const byId = new Map(candidates.map(place => [place.id, place]));
  return {
    candidates, final: byId.get(sillim),
    plans: plans.map(([id, label, order]) => ({ id, label, stops: order.map(stop => byId.get(stop)) })),
  };
}

export function withFinal(stops, final) {
  const order = [], ids = new Set();
  for (const stop of stops) {
    if (stop.id === final.id || ids.has(stop.id)) continue;
    order.push(stop);
    if (stop.id) ids.add(stop.id);
  }
  order.push(final);
  return order;
}

export const sameStop = (a, b) => a.id || b.id ? a.id === b.id : a.at[0] === b.at[0] && a.at[1] === b.at[1];
export const sameStops = (a, b) => a.length === b.length && a.every((stop, i) => sameStop(stop, b[i]));

export function continueRoute(order, visited, { x, z }, yaw) {
  const remaining = order.filter(stop => stop.final || !visited(stop));
  const east = Math.sin(yaw), south = Math.cos(yaw);
  let first = remaining.length - 1, nearest = Infinity;
  for (let i = 0; i < remaining.length - 1; i++) {
    const { at: [a, b] } = remaining[i], dx = a - x, dz = b - z;
    if (dx * east + dz * south < 0) continue;
    const distance = dx * dx + dz * dz;
    if (distance < nearest) { first = i; nearest = distance; }
  }
  return remaining.slice(first);
}

export function editStops(stops, from, to, at) {
  if (!stops[from] || stops[from].final) return stops;
  const order = stops.slice(), [stop] = order.splice(from, 1);
  if (to >= 0) order.splice(Math.min(to, order.length - 1), 0, stop);
  else if (at) order.splice(from, 0, { at, name: '' });
  return order;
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
  return count ? nextPlan(plans, visits, lastPlan) : plans[1];
}

export const routeDistance = metres => (metres / 1000).toFixed(1) + 'km';
